import assert from 'node:assert/strict';
import test from 'node:test';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { parseCositasPackingSlipPage } from '../src/lib/cositasPackingSlip.js';
import { itemsWithThumbnails } from '../src/lib/cositasThumbnails.js';

// A small, self-contained slip with two distinct image objects. The page has
// an offset crop box and rotation, and the content paints the bottom image first.
function samplePdf(images) {
  const text = (x, y, value) => `BT /F 10 Tf ${x} ${y} Td (${value}) Tj ET`;
  const body = [
    text(25, 405, 'Cosita Backdrops'), text(210, 405, 'Order #1203'),
    text(25, 350, 'Items'), text(230, 350, 'Quantity'),
    text(75, 320, 'Product - First'), text(75, 308, '2 x 3'), text(230, 315, '1 of 1'),
    text(75, 255, 'Second'), text(75, 243, '3 x 4'), text(230, 250, '2 of 2'),
    text(75, 190, 'Wrapped'), text(75, 178, 'title'), text(75, 166, '2 x 3'), text(230, 175, '1 of 1'),
    ...images,
  ].join('\n');
  const image = color => `<< /Type /XObject /Subtype /Image /Width 1 /Height 1 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /ASCIIHexDecode /Length 7 >>\nstream\n${color}>\nendstream`;
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [10 20 300 450] /Rotate 90 /Resources << /Font << /F 4 0 R >> /XObject << /Red 5 0 R /Blue 6 0 R >> >> /Contents 7 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    image('ff0000'), image('0000ff'),
    `<< /Length ${body.length} >>\nstream\n${body}\nendstream`,
  ];
  let pdf = '%PDF-1.4\n';
  let xref = 'xref\n0 8\n0000000000 65535 f \n';
  objects.forEach((object, index) => {
    xref += String(pdf.length).padStart(10, '0') + ' 00000 n \n';
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
  });
  return new TextEncoder().encode(pdf + xref + 'trailer\n<< /Size 8 /Root 1 0 R >>\nstartxref\n' + pdf.length + '\n%%EOF');
}

async function renderSlip(t, images) {
  const task = getDocument({ data: samplePdf(images), useSystemFonts: true });
  t.after(() => task.destroy());
  const pdf = await task.promise;
  const page = await pdf.getPage(1);
  const { items } = await page.getTextContent();
  const slip = parseCositasPackingSlipPage(items, 1);
  assert.deepEqual(slip.items.map(item => item.name), ['First', 'Second', 'Wrapped title']);
  const canvases = [];
  const enriched = await itemsWithThumbnails(page, slip, () => {
    const canvas = pdf.canvasFactory.create(1, 1).canvas;
    canvases.push(canvas);
    return canvas;
  });
  assert.deepEqual(enriched.map(({ thumbnail, ...item }) => item), slip.items);
  return { thumbnails: enriched.map(item => item.thumbnail ?? null), crops: canvases.slice(1) };
}

test('Cosita thumbnails follow product positions, skipping the logo and a missing middle image', async t => {
  const { thumbnails, crops } = await renderSlip(t, [
    'q 40 0 0 40 25 155 cm /Blue Do Q',
    'q 40 0 0 20 25 365 cm /Blue Do Q',
    'q 40 0 0 30 25 295 cm /Red Do Q',
  ]);
  assert.match(thumbnails[0], /^data:image\/png;base64,/);
  assert.equal(thumbnails[1], null);
  assert.match(thumbnails[2], /^data:image\/png;base64,/);
  assert.deepEqual(crops.map(c => [c.width, c.height]), [[100, 75], [100, 100]]);
  const pixel = c => [...c.getContext('2d').getImageData(50, 50, 1, 1).data];
  assert.deepEqual(pixel(crops[0]), [255, 0, 0, 255]);
  assert.deepEqual(pixel(crops[1]), [0, 0, 255, 255]);
});

test('Cosita import leaves ambiguous images and unrelated graphics out of the order', async t => {
  const { thumbnails } = await renderSlip(t, [
    'q 18 0 0 18 25 304 cm /Red Do Q',
    'q 18 0 0 18 48 304 cm /Blue Do Q',
    'q 40 0 0 40 170 230 cm /Red Do Q',
    'q 40 0 0 110 25 150 cm /Blue Do Q',
  ]);
  assert.deepEqual(thumbnails, [null, null, null]);
});

test('shipping labels are ignored before rendering', () => {
  assert.equal(parseCositasPackingSlipPage([{ str: 'USPS', transform: [1, 0, 0, 1, 25, 350] }], 1), null);
});
