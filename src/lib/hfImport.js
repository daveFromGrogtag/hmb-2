import Papa from 'papaparse';
import { addressFromCustomer, applyOrderAddress } from './customerAddress.js';
import { LINE_ITEM_DEFAULTS } from './lineItemDefaults.js';
import { emptyOrder } from './orderDefaults.js';
import { isHttpsThumbnail } from './thumbnailSize.js';

export const HF_CUSTOMER = 'Royal Prints HF';
export const HF_ITEMS = [
  { name: 'Standard', size: 24, costPer: 24 },
  { name: 'Jumbo', size: 30, costPer: 30 },
];
export const HF_PRODUCTION = {
  press: 'CANON Arizona',
  printMode: 'CMYK Arizona',
  printQuality: 'Production Matte A',
  cutter: 'Laser',
  substrate: 'Acrylic White 3/16',
};

const normalize = value => (value || '').trim().replace(/\s+/g, ' ').toLowerCase();

export function hfSetup(customers, config) {
  const matches = customers.filter(customer => normalize(customer.name) === normalize(HF_CUSTOMER));
  const errors = [];
  if (matches.length !== 1) errors.push(`Expected one customer named ${HF_CUSTOMER}. Found ${matches.length}.`);

  // Resolve the press first, since modes and qualities can be specific to a press.
  const production = {};
  for (const [type, name] of Object.entries(HF_PRODUCTION)) {
    const pressSpecific = type === 'printMode' || type === 'printQuality';
    const options = config.filter(option => option.type === type && normalize(option.name) === normalize(name)
      && (!pressSpecific || !option.pressIds?.length || option.pressIds.includes(production.pressId)));
    if (options.length === 1) production[type + 'Id'] = options[0].id;
    else errors.push(`Expected one “${name}”${pressSpecific ? ' compatible with ' + HF_PRODUCTION.press : ''} in Production Setup. Found ${options.length}.`);
  }
  return { customer: matches[0], production, errors };
}

export function parseHfCsv(text) {
  const { data, errors, meta } = Papa.parse(text, {
    header: true, delimiter: ',', skipEmptyLines: 'greedy',
    transformHeader: header => normalize(header).replace(/^flags$/, 'flag'),
    transform: value => value.trim(),
  });
  if (errors.length) {
    const { row, message } = errors[0];
    throw new Error(Number.isInteger(row) ? `CSV row ${row + 2}: ${message}` : message);
  }
  if (Object.keys(meta.renamedHeaders || {}).length) throw new Error('The CSV contains duplicate column headings.');
  const required = ['Order', 'Flag', 'Item Name', 'Item Type', 'Quantity', 'Thumbnail URL'];
  const missing = required.filter(field => !meta.fields?.includes(normalize(field)));
  if (missing.length) throw new Error(`Missing CSV columns: ${missing.join(', ')}.`);
  if (!data.length) throw new Error('The CSV has no line items.');

  const groups = new Map();
  for (const [index, row] of data.entries()) {
    const jobName = row.order;
    const name = row['item name'];
    const description = row['item type'];
    const quantity = Number(row.quantity);
    const thumbnail = row['thumbnail url'];
    const at = `CSV row ${index + 2}${jobName ? ' (' + jobName + ')' : ''}`;
    if (!jobName || !name) throw new Error(`${at}: Order and Item Name are required.`);
    const product = HF_ITEMS.find(item => normalize(item.name) === normalize(description));
    if (!product) {
      throw new Error(`${at}: Item Type must be Standard or Jumbo. Found “${description}”.`);
    }
    if (!/^\d+$/.test(row.quantity) || !Number.isSafeInteger(quantity) || quantity < 1) {
      throw new Error(`${at}: Quantity must be a positive whole number.`);
    }
    if (thumbnail && !isHttpsThumbnail(thumbnail)) {
      throw new Error(`${at}: Thumbnail URL must be an HTTPS image link or blank.`);
    }

    if (!groups.has(jobName)) groups.set(jobName, { jobName, flags: new Set(), items: [] });
    const group = groups.get(jobName);
    if (row.flag) group.flags.add(row.flag);
    const { size, costPer } = product;
    group.items.push({
      ...LINE_ITEM_DEFAULTS.print, name, description, quantity,
      costPer, totalCost: costPer * quantity,
      width: size, height: size, thumbnail: thumbnail || null,
    });
  }
  return Array.from(groups.values(), ({ jobName, flags, items }) => ({
    id: `hf-shopify-${encodeURIComponent(jobName)}`, jobName, notes: [...flags].join('\n'), items,
  }));
}

export function makeHfOrder(group, setup) {
  if (setup.errors.length) throw new Error(setup.errors.join(' '));
  const { customer, production } = setup;
  const order = applyOrderAddress(emptyOrder(), 'billing', addressFromCustomer(customer), customer.id);
  return {
    order: { ...order, clientReference1: group.jobName, notes: group.notes },
    items: group.items.map(item => ({ ...item, ...production })),
  };
}
