import test from 'node:test';
import assert from 'node:assert/strict';
import { hfSetup, makeHfOrder, parseHfCsv } from '../src/lib/hfImport.js';
import { calculateOrderTotals } from '../src/lib/money.js';

const customers = [{
  id: 'hf-billing', name: 'Royal Prints HF',
  contacts: [{ contact: 'Alex', address1: '1 Main St', notes: 'Private' }, { contact: 'Sam' }],
}];
const config = [
  { type: 'press', id: 'arizona', name: 'Canon Arizona' },
  { type: 'printMode', id: 'cmyk', name: 'CMYK Arizona', pressIds: ['arizona'] },
  { type: 'printQuality', id: 'matte', name: 'Production Matte A', pressIds: ['arizona'] },
  { type: 'printQuality', id: 'other', name: 'Production Matte A', pressIds: ['colorado'] },
  { type: 'cutter', id: 'laser', name: 'Laser' },
  { type: 'substrate', id: 'white', name: 'Acrylic White 3/16' },
];
const header = 'Order,Flags,Item Name,Item Type,Quantity,Thumbnail URL,Total';
const thumbnail = 'https://cdn.shopify.com/item.png?v=123';
const csv = [
  header,
  `#101,"Print, then pack","Hello, World",Standard,2,${thumbnail},$90`,
  '#102,"Line one\nLine two",Other,Standard,1,,$15',
  '#101,"Print, then pack",Sign,Jumbo,3,,$90',
  '#101,Add a label,Sign,Jumbo,3,,$90',
].join('\n');

test('HF groups nonconsecutive rows, preserves repeated items and stores each distinct flag once', () => {
  const groups = parseHfCsv(csv);
  assert.deepEqual(groups.map(g => [g.jobName, g.notes, g.items.length]), [
    ['#101', 'Print, then pack\nAdd a label', 3], ['#102', 'Line one\nLine two', 1],
  ]);
  assert.equal(parseHfCsv(csv.replace('Flags', 'Flag'))[0].id, groups[0].id);
  assert.notEqual(groups[0].id, groups[1].id);
  assert.equal(parseHfCsv(csv.replaceAll('#101', 'HF/101'))[0].id.includes('/'), false);
});

test('HF fills primary billing, resolves compatible setup IDs and creates correctly sized print items', () => {
  const [group] = parseHfCsv(csv);
  const { order, items } = makeHfOrder(group, hfSetup(customers, config));
  assert.equal(order.clientReference1, '#101');
  assert.equal(order.notes, 'Print, then pack\nAdd a label');
  assert.equal(order.billingCustomerId, 'hf-billing');
  assert.equal(order.customerId, 'hf-billing');
  assert.equal(order.billing.company, 'Royal Prints HF');
  assert.equal(order.billing.contact, 'Alex');
  assert.equal(order.billing.address1, '1 Main St');
  assert.equal(order.billing.notes, undefined);
  assert.equal(order.shipping.address1, '');
  assert.deepEqual(items.map(i => [i.name, i.description, i.width, i.height, i.quantity, i.thumbnail]), [
    ['Hello, World', 'Standard', 24, 24, 2, thumbnail],
    ['Sign', 'Jumbo', 30, 30, 3, null],
    ['Sign', 'Jumbo', 30, 30, 3, null],
  ]);
  for (const i of items) {
    assert.deepEqual([i.type, i.status], ['print', 'open']);
    assert.deepEqual([i.pressId, i.printModeId, i.printQualityId, i.cutterId, i.substrateId],
      ['arizona', 'cmyk', 'matte', 'laser', 'white']);
  }
});

test('HF uses fixed unit prices and quantity regardless of CSV prices and totals', () => {
  const [group] = parseHfCsv([
    header + ',Price',
    '#103,,Small sign,Standard,2,,$999,$200',
    '#103,,Large sign,Jumbo,3,,$999,$1',
  ].join('\n'));
  const { order, items } = makeHfOrder(group, hfSetup(customers, config));
  assert.deepEqual(items.map(item => [item.costPer, item.totalCost]), [[24, 48], [30, 90]]);
  assert.equal(calculateOrderTotals(order, items).grandTotal, 138);
});

test('HF refuses missing, incompatible or ambiguous setup and duplicate customers', () => {
  const [group] = parseHfCsv(csv);
  const build = (contacts, options) => makeHfOrder(group, hfSetup(contacts, options));
  assert.throws(() => build([], config), /Royal Prints HF/);
  assert.throws(() => build([...customers, { name: ' royal prints  HF ' }], config), /Found 2/);
  assert.throws(() => build(customers, config.filter(o => o.id !== 'matte')), /Production Matte A/);
  assert.throws(() => build(customers, [...config, config[4]]), /Laser/);
  assert.throws(() => build(customers, config.slice(0, -1)), /Acrylic White/);
});

test('HF reports invalid rows before creating any orders', () => {
  assert.throws(() => parseHfCsv(header), /no line items/);
  assert.throws(() => parseHfCsv(csv.replace('Flags', 'Comment')), /Flag/);
  assert.throws(() => parseHfCsv(csv.replace('Jumbo', 'Small')), /row 4.*Item Type/);
  assert.throws(() => parseHfCsv(csv.replace('Standard,2', 'Standard,1.5')), /Quantity/);
  assert.throws(() => parseHfCsv(csv.replace('#101', '')), /Order and Item Name/);
  assert.throws(() => parseHfCsv(csv.replace(thumbnail, 'javascript:alert(1)')), /HTTPS/);
});
