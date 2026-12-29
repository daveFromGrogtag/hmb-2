import { thumbnailDimensions } from './thumbnailSize.js';

// PDF.js records three normalized corners per image in canvas coordinates.
// The packing slip parser uses PDF coordinates, where Y increases upwards.
function imageBoxes(page, canvas, viewport) {
  const coords = page.imageCoordinates ?? [];
  const boxes = [];
  for (let i = 0; i + 5 < coords.length; i += 6) {
    const [x1, y1, x2, y2, x3, y3] = coords.subarray(i, i + 6);
    const x4 = x2 + x3 - x1;
    const y4 = y2 + y3 - y1;
    const x = Math.max(0, Math.round(Math.min(x1, x2, x3, x4) * canvas.width));
    const y = Math.max(0, Math.round(Math.min(y1, y2, y3, y4) * canvas.height));
    const endX = Math.min(canvas.width, Math.round(Math.max(x1, x2, x3, x4) * canvas.width));
    const endY = Math.min(canvas.height, Math.round(Math.max(y1, y2, y3, y4) * canvas.height));
    const [left, top] = viewport.convertToPdfPoint(x, y);
    const [right, bottom] = viewport.convertToPdfPoint(endX, endY);
    if (right - left < 6 || top - bottom < 6) continue;
    boxes.push({ x, y, width: endX - x, height: endY - y, right, top, bottom });
  }
  return boxes;
}

function cropThumbnail(canvas, box, createCanvas) {
  const output = createCanvas();
  const { width, height } = thumbnailDimensions(box.width, box.height);
  output.width = width;
  output.height = height;
  const ctx = output.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(canvas, box.x, box.y, box.width, box.height, 0, 0, width, height);
  return output.toDataURL('image/png');
}

export async function itemsWithThumbnails(page, { items, imageRows }, createCanvas = () => document.createElement('canvas')) {
  const original = page.getViewport({ scale: 1, rotation: 0 });
  const scale = Math.min(4, 2500 / Math.max(original.width, original.height));
  const viewport = page.getViewport({ scale, rotation: 0 });
  const canvas = createCanvas();
  canvas.width = Math.ceil(viewport.width);
  canvas.height = Math.ceil(viewport.height);
  try {
    await page.render({ canvas, viewport, recordImages: true }).promise;
    const matches = new Map(imageRows.map(row => [row, []]));
    for (const box of imageBoxes(page, canvas, viewport)) {
      // Only accept an image beside a single product, even if the PDF drew
      // images out of order or omitted the thumbnail for a middle row.
      const candidates = imageRows.filter(row =>
        box.right <= row.left + 2 && box.bottom <= row.top + 2 && box.top >= row.bottom);
      if (candidates.length === 1) matches.get(candidates[0]).push(box);
    }
    return items.map((item, index) => {
      const boxes = matches.get(imageRows[index]);
      if (boxes.length !== 1) return item;
      return { ...item, thumbnail: cropThumbnail(canvas, boxes[0], createCanvas) };
    });
  } finally {
    canvas.width = canvas.height = 0;
  }
}
