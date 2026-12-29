import assert from 'node:assert/strict';
import test from 'node:test';
import Papa from 'papaparse';
import { invoiceCsv, invoiceTotals } from '../src/lib/invoice.js';
import { calculateOrderTotals } from '../src/lib/money.js';

function group(order, items) {
  return { order, items, totals: calculateOrderTotals(order, items) };
}

const first = group({
  orderNumber: 41, clientReference1: 'Store Signs', clientReference2: 'PO-100', markupPct: 10, discountPct: 5,
  taxRate: 8, shippingCost: 4.25, grandTotal: 999, shopNotes: 'Internal only',
}, [
  { type: 'print', name: 'Signs', description: 'Gloss, 2 sides\n12" wide', width: 12, height: 18,
    quantity: 2, costPer: 25, totalCost: '50', taxable: true, shopNotes: 'Internal only' },
  { type: 'service', name: 'Setup', hours: '1.5', hourlyCost: 20, totalCost: 30, taxable: false },
]);
const second = group({ orderNumber: 42, taxRate: 5 }, [
  { type: 'fulfillment', name: '=SUM(A1)', sku: 'ABC', quantity: 3, costPer: 2.5, totalCost: 7.5, taxable: true },
]);

function exportRows(groups) {
  const csv = invoiceCsv({
    customer: { name: 'Alpha, Inc.' }, date: '2026-12-28', groups, totals: invoiceTotals(groups),
  });
  const { data, errors } = Papa.parse(csv, { header: true });
  assert.deepEqual(errors, []);
  assert.doesNotMatch(csv, /Internal only/);
  return data;
}

test('sums per-order adjustments and rounded taxes, ignoring cached order totals', () => {
  assert.deepEqual(invoiceTotals([first, second]), {
    subtotal: 87.5, markup: 8, discount: 4.4, tax: 4.56, shipping: 4.25, grandTotal: 99.91,
  });
  assert.equal(invoiceTotals([first]).grandTotal, 92.03);
  assert.equal(invoiceTotals([]).grandTotal, 0);
});

test('CSV contains only the included orders, with detail and separate summary rows', () => {
  const rows = exportRows([first]);
  assert.deepEqual(rows.map(row => row.Row), ['Line item', 'Line item', 'Order total', 'Invoice total']);
  const [print, service, order, total] = rows;
  assert.equal(print.Customer, 'Alpha, Inc.');
  assert.equal(print['Job Name'], 'Store Signs');
  assert.equal(print['Client Reference'], 'PO-100');
  assert.equal(print.Description, first.items[0].description);
  assert.equal(print.Size, '12 × 18 in');
  assert.equal(print.Amount, '50');
  assert.deepEqual([service.Quantity, service.Unit, service.Rate, service.Taxable], ['1.5', 'hr', '20', 'No']);
  assert.equal(order.Order, '41');
  assert.equal(order.Discount, '-4.4');
  assert.equal(total.Total, '92.03');
});

test('CSV escapes spreadsheet formulas and keeps shipping-only orders', () => {
  const shipping = group({ orderNumber: 43, shippingCost: 10 }, []);
  const [empty, item, order, total] = exportRows([shipping, second]);
  assert.equal(empty.Shipping, '10');
  assert.equal(item.SKU, 'ABC');
  assert.equal(item.Item, "'=SUM(A1)");
  assert.equal(order.Total, '7.88');
  assert.equal(total.Total, '17.88');
});
