import { EMPTY_ADDRESS, MAX_CSV_LINE_ITEMS } from './constants.js';
import { LINE_ITEM_DEFAULTS } from './lineItemDefaults.js';
import { roundMoney } from './money.js';

const clean = value => String(value || '').replace(/\s+/g, ' ').trim();
const normalized = value => clean(value).toLowerCase().replace(/[^a-z0-9]+/g, '');
const numeric = value => {
  const text = clean(value).replace(/[$,]/g, '');
  if (!text) return undefined;
  const number = Number(text);
  return Number.isFinite(number) ? number : undefined;
};

function groupRows(items) {
  const cells = items
    .map(item => ({ text: clean(item.str), x: Number(item.transform?.[4]), y: Number(item.transform?.[5]) }))
    .filter(cell => cell.text && Number.isFinite(cell.x) && Number.isFinite(cell.y))
    .sort((a, b) => b.y - a.y || a.x - b.x);
  const rows = [];
  for (const cell of cells) {
    let row = rows.find(candidate => Math.abs(candidate.y - cell.y) <= 2.25);
    if (!row) {
      row = { y: cell.y, cells: [] };
      rows.push(row);
    }
    row.cells.push(cell);
  }
  return rows
    .map(row => ({ ...row, cells: row.cells.sort((a, b) => a.x - b.x) }))
    .sort((a, b) => b.y - a.y);
}

function findCell(rows, label) {
  const target = normalized(label);
  for (const row of rows) {
    const cell = row.cells.find(candidate => normalized(candidate.text) === target);
    if (cell) return { row, cell };
  }
  return null;
}

function valueBeside(rows, label) {
  const found = findCell(rows, label);
  if (!found) return '';
  return clean(found.row.cells.filter(cell => cell.x > found.cell.x + found.cell.text.length * 2).map(cell => cell.text).join(' '));
}

function valueBelow(rows, label, nextLabel) {
  const found = findCell(rows, label);
  if (!found) return '';
  const next = nextLabel ? findCell(rows, nextLabel) : null;
  const minX = found.cell.x - 3;
  const maxX = next ? next.cell.x - 3 : Infinity;
  const row = rows.find(candidate => candidate.y < found.row.y - 3 && candidate.y > found.row.y - 28);
  if (!row) return '';
  return clean(row.cells.filter(cell => cell.x >= minX && cell.x < maxX).map(cell => cell.text).join(' '));
}

function isoDate(value) {
  const match = clean(value).match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!match) return '';
  const [, month, day, year] = match;
  return `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
}

function parseAddress(lines) {
  const values = lines.map(clean).filter(Boolean);
  const company = values.shift() || '';
  let city = '';
  let state = '';
  let postalCode = '';
  const locality = values.at(-1)?.match(/^(.+?)[,\s]+([A-Z]{2})\s+(\d{5}(?:-\d{4})?)$/i);
  if (locality) {
    values.pop();
    city = clean(locality[1]);
    state = locality[2].toUpperCase();
    postalCode = locality[3];
  }
  return {
    ...EMPTY_ADDRESS,
    company,
    address1: values[0] || '',
    address2: values.slice(1).join(', '),
    city,
    state,
    postalCode,
  };
}

function parseShipTo(rows) {
  const shipTo = findCell(rows, 'Ship To:') || findCell(rows, 'Ship To');
  const shippingHeader = findCell(rows, 'Ship Date');
  if (!shipTo || !shippingHeader) return { ...EMPTY_ADDRESS };
  const lines = rows
    .filter(row => row.y < shipTo.row.y - 3 && row.y > shippingHeader.row.y + 8)
    .map(row => clean(row.cells.filter(cell => cell.x >= shipTo.cell.x - 5).map(cell => cell.text).join(' ')))
    .filter(Boolean);
  return parseAddress(lines);
}

function parseItems(rows, poNumber) {
  const items = [];
  for (const row of rows) {
    const text = clean(row.cells.filter(cell => cell.x < 245).map(cell => cell.text).join(' '));
    if (row.cells.every(cell => cell.x < 245)) {
      const item = items.at(-1);
      if (!item) throw new Error(`PO ${poNumber} has item details without a preceding line item.`);
      // The first detail line is the job name. Preserve subsequent text as printed,
      // including unlabeled UPCs, split price cells and notes spanning a page break.
      if (!item.description && !item.notes && !/^(?:SKU\b|UPC\b|BKG\b|\d{12}\b)/i.test(text)) {
        item.description = item.name;
        item.name = text;
      } else {
        item.notes = [item.notes, text].filter(Boolean).join('\n');
      }
      continue;
    }
    const quantity = numeric(row.cells.find(cell => cell.x >= 430 && cell.x < 505)?.text)
      ?? numeric(row.cells.find(cell => cell.x >= 245 && cell.x < 330)?.text);
    const costPer = numeric(row.cells.find(cell => cell.x >= 505 && cell.x < 552)?.text);
    const extended = numeric(row.cells.find(cell => cell.x >= 552)?.text);
    if (!text || !Number.isSafeInteger(quantity) || quantity < 1 || costPer === undefined || extended === undefined) {
      throw new Error(`PO ${poNumber} has an unreadable line item near "${text}".`);
    }
    items.push({
      ...LINE_ITEM_DEFAULTS.print,
      name: text,
      quantity,
      costPer: roundMoney(costPer),
      totalCost: roundMoney(extended),
    });
  }
  return items;
}

function buildOrder(pages, sourceName) {
  const { rows, poNumber, pageNumber } = pages[0];
  const { rows: lastRows, notesHeading, pageNumber: endPageNumber } = pages.at(-1);
  const pageLabel = pageNumber === endPageNumber ? `page ${pageNumber}` : `pages ${pageNumber}–${endPageNumber}`;
  const poDate = valueBeside(rows, 'PO Date');
  const salesOrder = valueBeside(rows, 'Sales Order#');
  const enteredBy = valueBeside(rows, 'Entered By');
  const terms = valueBelow(rows, 'Terms', 'Ship Via');
  const shipDate = valueBelow(rows, 'Ship Date', 'Expected On');
  const expectedOn = valueBelow(rows, 'Expected On', 'Terms');
  const shippingMethod = valueBelow(rows, 'Ship Via', 'Phone');
  const shipping = parseShipTo(rows);
  const items = parseItems(pages.flatMap(page => page.itemRows), poNumber);
  const additionalNotes = lastRows
    .filter(row => row.y < notesHeading.row.y - 3)
    .map(row => clean(row.cells.filter(cell => cell.x < 410).map(cell => cell.text).join(' ')))
    .filter(Boolean)
    .join('\n');
  const totalRow = lastRows.find(row => row.y <= notesHeading.row.y
    && row.cells.some(cell => normalized(cell.text) === 'total'));
  const sourceTotal = numeric(totalRow?.cells.filter(cell => cell.x >= 540).at(-1)?.text);
  const sourceQuantity = numeric(totalRow?.cells.find(cell => cell.x >= 450 && cell.x < 505)?.text);
  const parsedQuantity = items.reduce((sum, item) => sum + item.quantity, 0);
  if (sourceQuantity !== undefined && sourceQuantity !== parsedQuantity) {
    throw new Error(`PO ${poNumber} has ${parsedQuantity} units, but the PDF total is ${sourceQuantity}.`);
  }

  if (!shipping.company) throw new Error(`PO ${poNumber} does not contain a Ship To company.`);
  if (!items.length) throw new Error(`PO ${poNumber} does not contain any recognized line items.`);
  if (items.length > MAX_CSV_LINE_ITEMS) throw new Error(`PO ${poNumber} has more than ${MAX_CSV_LINE_ITEMS} line items.`);

  const parsedTotal = roundMoney(items.reduce((sum, item) => sum + item.totalCost, 0));
  if (sourceTotal !== undefined && roundMoney(sourceTotal) !== parsedTotal) {
    throw new Error(`PO ${poNumber} line items total $${parsedTotal.toFixed(2)}, but the PDF total is $${sourceTotal.toFixed(2)}.`);
  }

  const shopDetails = [
    `Imported from ${sourceName}, ${pageLabel}.`,
    poDate && `PO date: ${poDate}.`,
    terms && `Terms: ${terms}.`,
    enteredBy && `Entered by: ${enteredBy}.`,
  ].filter(Boolean).join(' ');
  const order = {
    status: 'open',
    clientReference1: poNumber,
    clientReference2: salesOrder,
    billing: { ...shipping },
    shipping: { ...shipping },
    shippingMethod,
    shippingCost: 0,
    trackingNumber: '',
    dueDate: isoDate(expectedOn || shipDate),
    fob: '',
    notes: additionalNotes,
    shopNotes: shopDetails,
    taxRate: 0,
    markupPct: 0,
    discountPct: 0,
    customerId: '',
  };
  return {
    key: `${sourceName}:${pageNumber}:${poNumber}`,
    sourceName,
    pageNumber,
    endPageNumber,
    poNumber,
    poDate,
    salesOrder,
    expectedOn,
    terms,
    sourceTotal: sourceTotal ?? parsedTotal,
    order,
    items,
  };
}

export function parsePurchaseOrderPages(textPages, sourceName, firstPageNumber = 1) {
  const orders = [];
  let pending = [];
  for (const [index, textItems] of textPages.entries()) {
    const pageNumber = firstPageNumber + index;
    const rows = groupRows(textItems);
    const title = rows.slice(0, 5).flatMap(row => row.cells).map(cell => cell.text).join(' ');
    if (!/purchase\s+order/i.test(title)) throw new Error(`Page ${pageNumber} is not a recognized purchase order.`);

    const poNumber = valueBeside(rows, 'Order#');
    if (!poNumber) throw new Error(`Page ${pageNumber} does not contain a PO order number.`);
    const printedPage = numeric(valueBeside(rows, 'Page#'));
    if (pending.length && (poNumber !== pending[0].poNumber || (printedPage !== undefined && printedPage !== pending.length + 1))) {
      throw new Error(`PO ${pending[0].poNumber} is missing a continuation page before PDF page ${pageNumber}.`);
    }
    const heading = findCell(rows, 'Description');
    if (!heading) throw new Error(`PO ${poNumber} is missing the item table on page ${pageNumber}.`);
    const notesHeading = findCell(rows, 'Additional Notes');
    const itemRows = rows.filter(row => row.y < heading.row.y - 3 && (!notesHeading || row.y > notesHeading.row.y + 3));
    pending.push({ rows, poNumber, pageNumber, itemRows, notesHeading });

    // Only the final page carries the PO totals. It may have no items of its own.
    if (notesHeading) {
      orders.push(buildOrder(pending, sourceName));
      pending = [];
    }
  }
  if (pending.length) throw new Error(`PO ${pending[0].poNumber} is missing its final page with totals.`);
  return orders;
}

export function parsePurchaseOrderPage(textItems, sourceName, pageNumber) {
  return parsePurchaseOrderPages([textItems], sourceName, pageNumber)[0];
}
