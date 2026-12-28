import Papa from 'papaparse';
import { LINE_ITEM_STATUSES, LINE_ITEM_TYPES, MAX_CSV_LINE_ITEMS, PROOF_TYPES } from './constants.js';
import { LINE_ITEM_DEFAULTS } from './lineItemDefaults.js';
import { roundMoney } from './money.js';

const commonColumns = ['type', 'name', 'description', 'status', 'taxable', 'totalCost'];
const typeColumns = {
  print: ['quantity', 'costPer', 'width', 'height', 'bleed', 'proof', 'notes', 'shopNotes'],
  fulfillment: ['quantity', 'costPer', 'sku', 'location'],
  service: ['hours', 'hourlyCost'],
};
const normalizeHeader = header => header.trim().toLowerCase().replace(/[\s_-]+/g, '');
const columns = new Map([...commonColumns, ...Object.values(typeColumns).flat()].map(name => [normalizeHeader(name), name]));
const decimal = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i;

function numberField(row, field, { min = -Infinity, integer = false } = {}) {
  const value = row[field];
  if (!value) return undefined;
  const number = Number(value);
  if (!decimal.test(value) || !Number.isFinite(number) || number < min || (integer && !Number.isSafeInteger(number))) {
    const minimum = min === -Infinity ? '' : ` of at least ${min}`;
    throw new Error(`${field} must be ${integer ? 'a whole number' : 'a number'}${minimum}.`);
  }
  return number;
}

function choiceField(row, field, options, fallback) {
  if (!row[field]) return fallback;
  const choice = options.find(option => option.toLowerCase() === row[field].toLowerCase());
  if (!choice) throw new Error(`${field} must be one of ${options.join(', ')}.`);
  return choice;
}

function taxableField(value) {
  if (!value || ['yes', 'true', '1'].includes(value.toLowerCase())) return true;
  if (['no', 'false', '0'].includes(value.toLowerCase())) return false;
  throw new Error('taxable must be yes or no.');
}

function makeItem(row) {
  const type = choiceField(row, 'type', LINE_ITEM_TYPES, 'print');
  if (!row.name) throw new Error('name is required.');
  for (const [field, value] of Object.entries(row)) {
    if (!value) continue;
    if (value.length > 10_000) throw new Error(`${field} exceeds 10,000 characters.`);
    if (!commonColumns.includes(field) && !typeColumns[type].includes(field)) {
      throw new Error(`${field} does not apply to ${type} items. Leave it blank.`);
    }
  }

  const item = {
    ...LINE_ITEM_DEFAULTS[type],
    name: row.name,
    description: row.description || '',
    status: choiceField(row, 'status', LINE_ITEM_STATUSES, LINE_ITEM_DEFAULTS[type].status),
    taxable: taxableField(row.taxable),
  };
  const service = type === 'service';
  const amountField = service ? 'hours' : 'quantity';
  const priceField = service ? 'hourlyCost' : 'costPer';
  const amount = numberField(row, amountField, service ? { min: 0 } : { min: 1, integer: true }) ?? item[amountField];
  if (amount === 0) throw new Error('hours must be greater than zero.');
  const unitPrice = numberField(row, priceField);
  const enteredTotal = numberField(row, 'totalCost');
  const total = roundMoney(enteredTotal ?? amount * (unitPrice ?? 0));
  if (!Number.isFinite(total) || Math.abs(total) > Number.MAX_SAFE_INTEGER / 100) {
    throw new Error('totalCost is too large.');
  }
  if (unitPrice !== undefined && enteredTotal !== undefined && roundMoney(amount * unitPrice) !== total) {
    throw new Error(`totalCost does not match ${amountField} × ${priceField}. Leave one price blank or correct the total.`);
  }

  item[amountField] = amount;
  item.costPer = unitPrice ?? total / amount;
  item.totalCost = total;
  if (service) item.hourlyCost = item.costPer;
  if (type === 'fulfillment') {
    item.sku = row.sku || '';
    item.location = row.location || '';
  }
  if (type === 'print') {
    item.width = numberField(row, 'width', { min: 0 }) ?? item.width;
    item.height = numberField(row, 'height', { min: 0 }) ?? item.height;
    item.bleed = numberField(row, 'bleed', { min: 0 }) ?? item.bleed;
    item.proof = choiceField(row, 'proof', PROOF_TYPES, item.proof);
    item.notes = row.notes || '';
    item.shopNotes = row.shopNotes || '';
  }
  return item;
}

export function parseLineItemsCsv(text) {
  const { data, errors } = Papa.parse(text, { delimiter: ',' });
  if (errors.length) {
    const { row, message } = errors[0];
    throw new Error(Number.isInteger(row) ? `CSV row ${row + 1}: ${message}` : message);
  }
  const rows = data.map((cells, index) => ({ cells: cells.map(cell => cell.trim()), number: index + 1 }))
    .filter(row => row.cells.some(Boolean));
  if (!rows.length) throw new Error('The CSV is empty.');

  const header = rows.shift().cells.map(label => {
    const column = columns.get(normalizeHeader(label));
    if (!column) throw new Error(label ? `Unknown column "${label}". Use the example CSV headers.` : 'Every column needs a header.');
    return column;
  });
  if (!header.includes('name')) throw new Error('The CSV must include a name column.');
  if (new Set(header).size !== header.length) throw new Error('Each column header must be unique.');
  if (!rows.length) throw new Error('The CSV has a header but no line items.');
  if (rows.length > MAX_CSV_LINE_ITEMS) throw new Error(`Import up to ${MAX_CSV_LINE_ITEMS} items per CSV.`);

  return rows.map(({ cells, number }) => {
    try {
      if (cells.length > header.length) throw new Error('This row has more fields than the header.');
      return makeItem(Object.fromEntries(header.map((key, index) => [key, cells[index] ?? ''])));
    } catch (error) {
      throw new Error(`CSV row ${number}: ${error.message}`);
    }
  });
}
