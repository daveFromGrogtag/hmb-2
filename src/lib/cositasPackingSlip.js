import { EMPTY_ADDRESS } from './constants.js';
import { LINE_ITEM_DEFAULTS } from './lineItemDefaults.js';

export const INCHES_PER_FOOT = 12;
const STORE_HEADING = /^cosita backdrops$/i;
const ORDER_NUMBER = /^order\s*#\s*(\d+)$/i;
const TITLE_SEPARATOR = /\s+[-–—]\s+/;
const SIZE = /^(?:size:\s*)?([23])\s*['’′]?\s*[x×]\s*([34])\s*['’′]?$/i;
const QUANTITY = /^(\d+)\s+of\s+(\d+)$/i;
const FOOTER = /^thank you for shopping\b/i;
const US_LOCALITY = /^(.+?)[,\s]+([A-Z]{2})\s+(\d{5}(?:-\d{4})?)$/i;
const CANADIAN_LOCALITY = /^(.+?)[,\s]+([A-Z]{2})\s+([A-Z]\d[A-Z]\s?\d[A-Z]\d)$/i;
const PHONE = /^(?:\+|\()?\d[\d\s().-]+$/;
const STREET_START = /^(?:\d|p\.?\s*o\.?\s+box\b)/i;

function textLines(cells) {
  const lines = [];
  for (const cell of [...cells].sort((a, b) => b.y - a.y)) {
    const line = lines.at(-1);
    if (line && line.y - cell.y <= 2) line.cells.push(cell);
    else lines.push({ y: cell.y, cells: [cell] });
  }
  return lines.map(({ y, cells }) => {
    cells.sort((a, b) => a.x - b.x);
    return { x: cells[0].x, y, text: cells.map(cell => cell.text).join(' ') };
  });
}

function parseShipTo(cells, itemsHeading) {
  const heading = cells.find(cell => cell.y > itemsHeading.y && /^ship to:?$/i.test(cell.text));
  if (!heading) return null;
  const billing = cells.find(cell => cell.y > itemsHeading.y && /^bill to:?$/i.test(cell.text));
  const sideBySide = billing && billing.x > heading.x + 8;
  const bottom = billing && !sideBySide && billing.y < heading.y ? billing.y : itemsHeading.y;
  const right = sideBySide ? billing.x - 2 : Infinity;
  const lines = textLines(cells.filter(cell =>
    cell.y < heading.y - 2 && cell.y > bottom && cell.x >= heading.x - 3 && cell.x < right,
  )).map(line => line.text);
  const contact = lines.shift();
  if (!contact || !lines.length) return null;

  const phoneLine = lines.at(-1);
  const phone = PHONE.test(phoneLine) && phoneLine.replace(/\D/g, '').length >= 7 ? lines.pop() : '';
  let country = EMPTY_ADDRESS.country;
  const lastLine = lines.at(-1) || '';
  if (/^united states(?: of america)?$|^u\.?s\.?(?:a\.?)?$/i.test(lastLine)) {
    lines.pop();
  } else if (/^canada$/i.test(lastLine)) {
    lines.pop();
    country = 'CA';
  } else if (lines.length >= 3 && /^[\p{L}\s().'-]+$/u.test(lastLine)) {
    country = lines.pop();
  }

  const localityPattern = country === 'CA' ? CANADIAN_LOCALITY : US_LOCALITY;
  const locality = lines.at(-1)?.match(localityPattern);
  if (locality) lines.pop();
  const company = lines.length > 1 && !STREET_START.test(lines[0]) && STREET_START.test(lines[1]) ? lines.shift() : '';
  return {
    ...EMPTY_ADDRESS,
    contact,
    company,
    address1: lines.shift() || '',
    address2: lines.join(', '),
    city: locality?.[1] || '',
    state: locality?.[2] || '',
    postalCode: locality?.[3] || '',
    country,
    phone,
  };
}

function findItemRows(details) {
  const rows = [];
  let afterPreviousSize = 0;
  for (const [sizeIndex, line] of details.entries()) {
    const size = line.text.match(SIZE);
    if (!size) continue;

    let titleStart = sizeIndex - 1;
    if (titleStart >= afterPreviousSize) {
      // Wrapped titles use the same line spacing as the size beneath them.
      // A larger gap can separate the title from the preceding item's SKU.
      const lineSpacing = details[titleStart].y - line.y;
      while (titleStart > afterPreviousSize
        && details[titleStart - 1].y - details[titleStart].y <= lineSpacing * 1.25) {
        titleStart -= 1;
      }
    }
    const titleLines = details.slice(Math.max(titleStart, afterPreviousSize), sizeIndex);
    rows.push({
      title: titleLines.map(line => line.text).join(' '), size,
      left: titleLines[0]?.x, top: titleLines[0]?.y, bottom: line.y,
    });
    afterPreviousSize = sizeIndex + 1;
  }
  return rows;
}

export function parseCositasPackingSlipPage(textItems, pageNumber) {
  const cells = textItems
    .filter(item => item.str?.trim())
    .map(item => ({ text: item.str.trim().replace(/\s+/g, ' '), x: item.transform[4], y: item.transform[5] }));
  const itemsHeading = cells.find(cell => /^items$/i.test(cell.text));
  const quantityHeading = cells.find(cell => /^quantity$/i.test(cell.text));
  if (!itemsHeading || !quantityHeading || !cells.some(cell => STORE_HEADING.test(cell.text))) return null;

  const orderNumber = cells
    .filter(cell => cell.y > itemsHeading.y)
    .map(cell => cell.text.match(ORDER_NUMBER)?.[1])
    .find(Boolean);
  if (!orderNumber) throw new Error(`Page ${pageNumber} is missing the Shopify order number.`);

  const footer = cells.find(cell => cell.y < itemsHeading.y && (FOOTER.test(cell.text) || STORE_HEADING.test(cell.text)));
  const body = cells.filter(cell => cell.y < itemsHeading.y - 2 && cell.y > (footer?.y ?? -Infinity));
  const quantityColumn = quantityHeading.x - (quantityHeading.x - itemsHeading.x) * 0.1;
  const details = textLines(body.filter(cell => cell.x < quantityColumn));
  const quantities = textLines(body.filter(cell => cell.x >= quantityColumn));
  const rows = findItemRows(details);
  if (!rows.length || quantities.length !== rows.length) {
    throw new Error(`Shopify order #${orderNumber}, page ${pageNumber}, has an unreadable item, size, or quantity.`);
  }

  const items = rows.map(({ title, top, size }, index) => {
    const separator = TITLE_SEPARATOR.exec(title);
    const name = separator ? title.slice(separator.index + separator[0].length).trim() : title;
    // The quantity can sit between the title and variant on thermal slips.
    const count = quantities[index];
    const match = count.text.match(QUANTITY);
    const quantity = Number(match?.[1]);
    const ordered = Number(match?.[2]);
    if (!name || Number(size[2]) !== Number(size[1]) + 1
      || !Number.isSafeInteger(quantity) || quantity < 1 || !Number.isSafeInteger(ordered) || quantity > ordered
      || count.y > top + 2 || (rows[index + 1] && count.y <= rows[index + 1].top + 2)) {
      throw new Error(`Check the name, size, and quantity for item ${index + 1} on Shopify order #${orderNumber}, page ${pageNumber}.`);
    }
    return {
      ...LINE_ITEM_DEFAULTS.print,
      name,
      width: Number(size[1]) * INCHES_PER_FOOT,
      height: Number(size[2]) * INCHES_PER_FOOT,
      quantity,
    };
  });
  // Keep page coordinates separate from the item data written to Firestore.
  const imageRows = rows.map(({ left, top, bottom }, index) => ({
    left, top, bottom: Math.min(bottom, quantities[index].y),
  }));
  return { orderNumber, items, shipping: parseShipTo(cells, itemsHeading), imageRows };
}

export function cositasOrderId(shopifyOrderNumber) {
  return `cositas-shopify-${shopifyOrderNumber}`;
}

function quotePowerShellName(name) {
  // Windows PowerShell passes a native command line to Python.
  const escaped = name.replace(/[`$“”„]/g, '`$&').replace(/(\\*)"/g, '$1$1\\`"');
  const quoted = /\s/.test(name) ? escaped.replace(/\\+$/, '$&$&') : escaped;
  return `"${quoted}"`;
}

export function makeCositasOrder(slip, customer, internalOrderNumber) {
  const { orderNumber, shipping, items } = slip;
  const itemArgs = items.map(({ name, width, height }) =>
    `${quotePowerShellName(name)} ${width / INCHES_PER_FOOT}x${height / INCHES_PER_FOOT}`,
  );
  return {
    status: 'open',
    clientReference1: `#${orderNumber}`,
    clientReference2: '',
    billing: { ...EMPTY_ADDRESS, ...customer?.address, company: 'Cosita' },
    shipping: { ...EMPTY_ADDRESS, ...shipping },
    shippingMethod: '',
    shippingCost: 0,
    trackingNumber: '',
    dueDate: '',
    fob: '',
    notes: '',
    shopNotes: `python cosita.py ${internalOrderNumber}_${orderNumber} ${itemArgs.join(' ')}`,
    taxRate: 0,
    markupPct: 0,
    discountPct: 0,
    customerId: customer?.id || '',
  };
}
