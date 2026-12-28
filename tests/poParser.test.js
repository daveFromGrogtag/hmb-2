import assert from 'node:assert/strict';
import test from 'node:test';
import { parsePurchaseOrderPage, parsePurchaseOrderPages } from '../src/lib/poParser.js';
import { purchaseOrderBilling } from '../src/lib/customerAddress.js';

// PDF.js gives each text fragment its own position, even on the same line.
function row(y, cells) {
  return Object.entries(cells).map(([x, text]) => ({
    str: String(text), transform: [1, 0, 0, 1, Number(x), y],
  }));
}

function page(po, number, ...lines) {
  return [
    ...row(756, { 400: 'PURCHASE ORDER' }),
    ...row(735, { 442: 'Page#', 479: number }),
    ...row(723, { 439: 'Order#', 479: po }),
    ...(number === 1 ? [
      ...row(674, { 410: 'Sales Order#', 479: 'T12345' }),
      ...row(628, { 338: 'Ship To:' }),
      ...row(614, { 338: 'Example Co.' }),
      ...row(543, { 22: 'Ship Date', 107: 'Expected On', 230: 'Terms', 352: 'Ship Via', 475: 'Phone' }),
      ...row(528, { 22: '1/2/2026', 107: '1/5/2026', 352: 'Ground' }),
    ] : []),
    ...row(number === 1 ? 514 : 667, { 110: 'Description', 470: 'Total', 510: 'Price', 554: 'Extended' }),
    ...lines.flat(),
  ];
}

const product = y => row(y, { 22: 'S3X5', 256: 100, 475: 100, 514: '0.64', 570: '64.00' });
const footer = (quantity, total) => row(100, { 22: 'Additional Notes:', 428: 'Total', 467: quantity, 566: total });

test('imported orders bill TECHSTYLES even when the ship-to company is a saved customer', () => {
  const recipient = { id: 'store', name: 'Example Co.' };
  const payer = {
    id: 'payer', name: 'TECHSTYLES', contact: 'Accounts Payable',
    address: { address1: '100 Billing St', city: 'Oakland', email: 'billing@example.com' },
  };
  const po = parsePurchaseOrderPage(page('120', 1, product(501), footer(100, '64.00')), 'example.pdf', 1);
  const order = { ...po.order, ...purchaseOrderBilling([recipient, payer]) };
  assert.equal(order.customerId, payer.id);
  assert.equal(order.billing.company, payer.name);
  assert.equal(order.billing.contact, payer.contact);
  assert.equal(order.billing.address1, payer.address.address1);
  assert.equal(order.billing.email, payer.address.email);
  assert.equal(order.shipping.company, recipient.name);
  assert.equal(order.shipping.address1, '');
});

test('PO billing requires a unique TECHSTYLES customer', () => {
  const payer = { id: 'payer', name: 'Techstyles' };
  assert.equal(purchaseOrderBilling([payer]).customerId, payer.id);
  assert.equal(purchaseOrderBilling([{ id: 'store', name: 'Techstyles Outlet' }]), null);
  assert.equal(purchaseOrderBilling([payer, { id: 'other', name: 'TECHSTYLES' }]), null);
});

test('joins item notes across pages and uses the final totals even on a page without items', () => {
  const pages = [
    page('123', 1, product(48), row(39, { 22: 'T12345-A' })),
    page('123', 2, row(654, { 22: 'UPC 012345678901', 113: '$10.00' }), row(644, { 22: 'BKG IVO' }),
      product(627), row(618, { 22: 'T12345-B' }), product(580), row(571, { 22: 'T12345-A' }),
      row(560, { 22: '012345678902' })),
    page('123', 3, footer(300, '192.00'), row(89, { 22: 'Order-level note' })),
  ];
  const orders = parsePurchaseOrderPages(pages, 'example.pdf');
  assert.equal(orders.length, 1);
  const [po] = orders;
  assert.equal(po.endPageNumber, 3);
  assert.equal(po.order.shipping.company, 'Example Co.');
  assert.equal(po.order.dueDate, '2026-01-05');
  assert.equal(po.order.notes, 'Order-level note');
  assert.equal(po.sourceTotal, 192);
  assert.deepEqual(po.items.map(item => [item.name, item.notes]), [
    ['T12345-A', 'UPC 012345678901 $10.00\nBKG IVO'],
    ['T12345-B', ''],
    ['T12345-A', '012345678902'],
  ]);
});

test('keeps alternate SKU and retail price in notes without changing the PO price', () => {
  const text = 'SKU 123456 UPC 012345678901 $9.95';
  const single = page('124', 1, product(501), row(492, { 22: 'T12345-C' }), row(482, { 22: text }), footer(100, '64.00'));
  const { items } = parsePurchaseOrderPage(single, 'example.pdf', 1);
  assert.equal(items[0].notes, text);
  assert.equal(items[0].description, 'S3X5');
  assert.equal(items[0].costPer, 0.64);
  assert.equal(items[0].totalCost, 64);
});

test('keeps distinct POs in one PDF separate and accepts a quantity in the OS column alone', () => {
  const pages = [
    page('125', 1, product(501), row(492, { 22: 'T12345-D' }), footer(100, '64.00')),
    page('126', 1, row(501, { 22: 'MDF', 256: '1,000', 514: '1.25', 559: '1,250.00' }),
      row(492, { 22: 'T12345-E' }), footer('1,000', '1,250.00')),
  ];
  const orders = parsePurchaseOrderPages(pages, 'batch.pdf');
  assert.deepEqual(orders.map(po => [po.poNumber, po.pageNumber, po.items.length, po.sourceTotal]),
    [['125', 1, 1, 64], ['126', 2, 1, 1250]]);
});

test('rejects incomplete sequences, different continuation POs and mismatched totals', () => {
  const first = page('127', 1, product(501), row(492, { 22: 'T12345-F' }));
  const parse = (...rest) => parsePurchaseOrderPages([first, ...rest], 'example.pdf');
  assert.throws(() => parse(), /final page/);
  assert.throws(() => parse(page('127', 3, footer(100, '64.00'))), /continuation/);
  assert.throws(() => parse(page('128', 2, footer(100, '64.00'))), /continuation/);
  assert.throws(() => parse(page('127', 2, footer(200, '64.00'))), /units/);
  assert.throws(() => parse(page('127', 2, footer(100, '65.00'))), /PDF total/);
});
