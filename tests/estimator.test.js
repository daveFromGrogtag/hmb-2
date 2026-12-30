import assert from 'node:assert/strict';
import test from 'node:test';
import { estimatePrintItem, formatPrintSquareFeet, printSquareFeet, quotePrintItem } from '../src/lib/estimator.js';
import { LINE_ITEM_DEFAULTS } from '../src/lib/lineItemDefaults.js';
import { calculateOrderTotals } from '../src/lib/money.js';

const config = [
  { id: 'press', costPerSquareInch: 0.005, timePerSquareInch: 0.01 },
  { id: 'material', costPerSquareInch: 0.025 },
  { id: 'cut', timePerSquareInch: 0.003 },
  { id: 'unused', costPerSquareInch: 2 },
];
const input = {
  ...LINE_ITEM_DEFAULTS.print, name: '  Window decals  ', width: '11.5', height: '17.5', bleed: '0.25',
  quantity: '7', pressId: 'press', substrateId: 'material', finishingTagIds: ['cut'],
  customFinishingTags: ['Bundle'], proof: 'Hard Proof', totalCost: 999,
};

test('print square footage includes all copies and bleed on each edge', () => {
  assert.equal(printSquareFeet(input), 10.5);
  assert.equal(printSquareFeet({ ...input, width: 24, height: 36, bleed: '', quantity: 3 }), 18);
  assert.equal(printSquareFeet({ ...input, width: 1, height: 1, bleed: 0, quantity: 1 }), 1 / 144);
});

test('orders and tickets show the same rounded area, including very small prints', () => {
  assert.equal(formatPrintSquareFeet(input), '10.50');
  assert.equal(formatPrintSquareFeet({ ...input, width: 1, height: 1, bleed: 0, quantity: 1 }), '<0.01');
  assert.equal(formatPrintSquareFeet({ ...input, type: 'service' }), '—');
  assert.equal(formatPrintSquareFeet({ ...input, width: '' }), '—');
});

test('only print items with usable dimensions and quantity have square footage', () => {
  for (const change of [
    { type: 'service' }, { type: 'fulfillment' }, { width: '' }, { height: 0 },
    { quantity: 0 }, { bleed: -1 }, { width: Infinity },
  ]) assert.equal(printSquareFeet({ ...input, ...change }), null);
});

test('standalone quote uses the line item engine, preserving production choices and the rounded total', () => {
  const { item, estimate, order, totals, pricePerItem, pricePerSquareFoot } = quotePrintItem(input, config, 90);
  assert.deepEqual(estimate, estimatePrintItem(input, config, 90));
  assert.equal(estimate.totalArea, 12 * 18 * 7);
  assert.equal(estimate.materialAndMachineCost, 45.36);
  assert.equal(estimate.laborCost, 29.48);
  assert.deepEqual(item, {
    ...input, name: 'Window decals', width: 11.5, height: 17.5, quantity: 7, bleed: 0.25,
    costPer: 10.69, totalCost: 74.84,
  });
  assert.equal(order.status, 'open');
  assert.equal(order.markupPct, 0);
  assert.equal(totals.afterMarkup, estimate.totalCost);
  assert.equal(pricePerItem, estimate.costPer);
  assert.equal(pricePerSquareFoot, estimate.costPerSquareFoot);
  assert.equal(calculateOrderTotals(order, [item]).grandTotal, 74.84);
  assert.equal(input.totalCost, 999);
});

test('markup changes selling prices and carries through to the order exactly once', () => {
  const { order, item, totals, pricePerItem, pricePerSquareFoot } = quotePrintItem(input, config, 90, '12.5');
  assert.equal(order.markupPct, 12.5);
  assert.equal(item.totalCost, 74.84);
  assert.equal(item.costPer, 10.69);
  assert.equal(totals.markup, 9.36);
  assert.equal(totals.afterMarkup, 84.2);
  assert.equal(pricePerItem, 12.03);
  assert.equal(pricePerSquareFoot, 8.02);
  assert.equal(calculateOrderTotals(order, [item]).grandTotal, totals.afterMarkup);
});

test('clearing markup restores the base price and invalid percentages prevent conversion', () => {
  assert.equal(quotePrintItem(input, config, 90, '').totals.markup, 0);
  for (const markup of [-1, 'invalid', Infinity]) {
    assert.equal(quotePrintItem(input, config, 90, markup), null);
  }
});

test('changing specs recalculates the estimate and unnamed items use their size', () => {
  const { item } = quotePrintItem({ ...input, name: ' ', quantity: 2, bleed: '', finishingTagIds: [] }, config, 60);
  assert.equal(item.name, '11.5 × 17.5 in print');
  assert.equal(item.totalCost, 16.1);
  assert.equal(item.costPer, 8.05);
});

test('incomplete and invalid inputs do not produce a convertible quote', () => {
  for (const change of [
    { width: '' }, { height: 0 }, { bleed: -1 }, { width: Infinity },
    { quantity: '' }, { quantity: '1.5' }, { quantity: -1 },
  ]) {
    assert.equal(quotePrintItem({ ...input, ...change }, config, 75), null);
  }
});
