import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { deleteApp, initializeApp } from 'firebase/app';
import { getFirestore, Timestamp } from 'firebase/firestore';
import { completeOrder, storefront } from '../scripts/infigo/api.js';
import { mapOrder, validateRules } from '../scripts/infigo/mapping.js';
import { orderKey, orderStore, writeImport } from '../scripts/infigo/store.js';
import { syncSite } from '../scripts/infigo/sync.js';
import { calculateOrderTotals } from '../src/lib/money.js';
import { invoiceCsv, invoiceTotals } from '../src/lib/invoice.js';

const { sites: [site], rules } = JSON.parse(readFileSync(new URL('../infigo.example.json', import.meta.url)));
const config = [
  { type: 'press', name: 'Canon Colorado', id: 'p1' },
  { type: 'substrate', name: 'GT Vinyl', id: 's1' },
  { type: 'substrate', name: 'Repositionable Vinyl', id: 's2' },
  { type: 'laminate', name: 'Soft Touch', id: 'l1' },
];
const detail = {
  Id: 45080, OrderGuid: 'test-guid', Status: 20, OrderLineItems: ['a1'], CustomerCurrencyCode: 'USD',
  BillingAddress: { FirstName: 'Test', LastName: 'Customer' }, ShippingAddress: { Town: 'Portland' },
  ShippingCost: 119.55, OrderTotal: 262.4999, DispatchBy: '2026-12-21', TrackingNumber: '',
  AuthorizationTransactionResult: 'private data',
};
const line = {
  Id: 'a1', OrderId: 45080, Sku: 'live-uploadyourown-grog-basi', Name: 'Label',
  Quantity: 36, Price: 0, UnitPriceExclTax: 4.1097222222, SubTotalPriceExclTax: 147.9499999992,
  ThumbnailUrls: ['https://example.org/first.png', 'https://example.org/second.png'],
};
const map = (changes = {}, options = config) => mapOrder(site, detail, [{ ...line, ...changes }], rules, options);
const key = orderKey(site.id, detail.Id);
const shipped = { ...map().order, status: 'shipped', id: key, orderNumber: 9, trackingNumber: 'A+B & C' };
const log = () => {};

test('maps production defaults, both address types, first thumbnail and the paid total', () => {
  validateRules(rules);
  const { order, items: [item], warnings } = map();
  assert.equal(order.billing.contact, 'Test Customer');
  assert.equal(order.shipping.city, 'Portland');
  assert.equal(order.dueDate, detail.DispatchBy);
  assert.equal(order.status, 'open');
  assert.doesNotMatch(JSON.stringify(order), /private data/);
  assert.equal(item.thumbnail, line.ThumbnailUrls[0]);
  assert.deepEqual([item.width, item.height, item.substrateId, item.pressId], [2.5, 3.5, 's1', 'p1']);
  assert.equal(item.totalCost, 147.95);
  assert.equal(order.infigoAdjustment, -5);
  assert.match(warnings[0], /pricing/);
  const totals = calculateOrderTotals(order, [item]);
  assert.equal(totals.grandTotal, 262.5);
  const groups = [{ order, items: [item], totals }];
  assert.equal(invoiceTotals(groups).adjustment, -5);
  assert.match(invoiceCsv({ customer: {}, groups, totals: invoiceTotals(groups) }), /Infigo adjustment/);
});

test('attribute rules examine all values and change only matching fields', () => {
  const options = Content => map({ ProductAttributes: [{ Name: 'Options', Values: [{ Content: 'Other' }, { Content }] }] }).items[0];
  const vinyl = options('Repositionable Vinyl');
  assert.deepEqual([vinyl.substrateId, vinyl.laminateId], ['s2', '']);
  const soft = options('Soft Touch Estate Label');
  assert.deepEqual([soft.substrateId, soft.laminateId, soft.pressId], ['s1', 'l1', 'p1']);
  assert.throws(() => validateRules([{ skuSuffix: 'x', set: { width: -1 } }]), /rule/);
});

test('optional cutter and print mode match Production Setup names and the final press', () => {
  const extra = { skuSuffix: '-basi', set: { cutter: ' graphtec ', printMode: '4/0' } };
  const modes = [
    { type: 'printMode', name: '4/0', id: 'm1', pressIds: ['p1'] },
    { type: 'printMode', name: '4/0', id: 'm2', pressIds: ['p2'] },
  ];
  const options = [...config, ...modes, { type: 'cutter', name: 'Graphtec', id: 'c1' }];
  validateRules([extra]);
  const { items: [item] } = mapOrder(site, detail, [line], [extra, ...rules], options);
  assert.deepEqual([item.cutterId, item.printModeId], ['c1', 'm1']);
  const unrestricted = { ...modes[0], pressIds: [] };
  const result = mapOrder(site, detail, [line], [...rules, extra], [...config, unrestricted]);
  assert.equal(result.items[0].printModeId, 'm1');
  assert.equal(result.items[0].cutterId, '');
  assert.match(result.items[0].shopNotes, /cutter/);
});

test('incompatible print modes are left blank with a warning and omitted fields stay optional', () => {
  const extra = { skuSuffix: '-basi', set: { printMode: '4/0' } };
  const mode = { type: 'printMode', name: '4/0', id: 'm1', pressIds: ['p2'] };
  const { items: [item], warnings } = mapOrder(site, detail, [line], [...rules, extra], [...config, mode]);
  assert.equal(item.printModeId, '');
  assert.match(warnings.join(' '), /incompatible with "Canon Colorado"/);
  assert.doesNotMatch(map().warnings.join(' '), /cutter|print ?mode/i);
  assert.throws(() => validateRules([{ ...extra, set: { cutter: '' } }]), /rule/);
  assert.throws(() => validateRules([{ ...extra, set: { printMode: 4 } }]), /rule/);
});

test('print quality resolves by name and press and flags incompatible choices', () => {
  const extra = { skuSuffix: '-basi', set: { printQuality: ' high quality ' } };
  const quality = { type: 'printQuality', name: 'High Quality', id: 'q1', pressIds: ['p1'] };
  const other = { ...quality, id: 'q2', pressIds: ['p2'] };
  validateRules([extra]);
  assert.throws(() => validateRules([{ ...extra, set: { printQuality: ' ' } }]), /rule/);
  const result = mapOrder(site, detail, [line], [extra, ...rules], [...config, other, quality]);
  assert.equal(result.items[0].printQualityId, 'q1');
  const incompatible = mapOrder(site, detail, [line], [extra, ...rules], [...config, other]);
  assert.equal(incompatible.items[0].printQualityId, '');
  assert.match(incompatible.items[0].shopNotes, /Print quality .* incompatible with "Canon Colorado"/);
  assert.doesNotMatch(map().warnings.join(' '), /print ?quality/i);
});

test('fallback dimensions, missing or ambiguous configuration and unsafe URLs', () => {
  const { items: [item], warnings } = map({
    Sku: 'x-sxpk', ThumbnailUrls: ['javascript:bad'],
    ProductAttributes: [
      { Name: 'Catfish_ME_Width', Values: [{ Content: '12.62' }] },
      { Name: 'Catfish_ME_Height', Values: [{ Content: '8.25' }] },
    ],
  });
  assert.deepEqual([item.width, item.height, item.thumbnail], [12.62, 8.25, null]);
  assert.match(warnings.join(' '), /No press/);
  assert.equal(map({}, [...config, config[0]]).items[0].pressId, '');
  assert.throws(() => map({ IsCancelled: true }), /active/);
});

test('transaction writes one primary order, lines and receipt and prevents reimport after deletion', async t => {
  const app = initializeApp({ projectId: 'demo-local' });
  t.after(() => deleteApp(app));
  const db = getFirestore(app);
  const entries = new Map([['counters/orders', { current: 8 }]]);
  const tx = {
    get: ref => ({ exists: () => entries.has(ref.path), data: () => entries.get(ref.path) }),
    set: (ref, values) => entries.set(ref.path, values),
  };
  const { order, items } = map();
  const create = () => writeImport(tx, db, key, order, items);
  assert.equal(await create(), 9);
  assert.equal(entries.get('orders/' + key).grandTotal, 262.5);
  assert.equal(entries.get('orders/' + key).lineItemCount, 1);
  assert.equal([...entries.keys()].filter(k => k.startsWith('orders/' + key + '/lineItems/')).length, 1);
  assert.equal(await create(), null);
  entries.delete('orders/' + key);
  assert.equal(await create(), null);
  assert.equal(entries.get('counters/orders').current, 9);
  assert.notEqual(orderKey('another', detail.Id), key);
});

test('a claim excludes other senders, releases on failure, and records a single completion', async t => {
  const app = initializeApp({ projectId: 'demo-local' });
  t.after(() => deleteApp(app));
  const order = { ...shipped, updatedAt: Timestamp.now() };
  const receipt = { orderNumber: order.orderNumber };
  const record = ref => ref.path === 'settings/' + key ? receipt : order;
  const store = orderStore(getFirestore(app), (db, action) => action({
    get: ref => ({ data: () => record(ref) }),
    update: (ref, changes) => Object.assign(record(ref), changes),
  }));
  const claim = send => store.withClaim(order, send);
  await assert.rejects(claim(async () => {
    await assert.rejects(claim(assert.fail), /Another sync/);
    throw new Error('failed POST');
  }), /failed POST/);
  assert.equal(receipt.claimUntil, 0);
  assert.equal(receipt.completedAt, undefined);
  assert.equal(await claim(() => 'sent'), 'sent');
  assert.ok(receipt.completedAt);
  assert.equal(order['infigo.pendingSite'], null);
  assert.equal(order['infigo.sentTracking'], shipped.trackingNumber);
  await assert.rejects(claim(assert.fail), /changed/);
});

function mockApi(reply) {
  const calls = [];
  const api = storefront(site, 'test-key', async (url, options) => {
    const prefix = site.origin + '/services/api/';
    assert.ok(url.startsWith(prefix));
    assert.equal(options.headers.Authorization, 'Basic ' + Buffer.from('test-key:').toString('base64'));
    assert.equal(options.redirect, 'error');
    const path = url.slice(prefix.length);
    calls.push(options.method + ' ' + path);
    return reply(path, options.method);
  });
  return { api, calls };
}

test('preview reads all lines once and never writes, import skips existing orders', async () => {
  const { api, calls } = mockApi(path => {
    if (path.startsWith('order/list')) return Response.json([45080, 45080]);
    if (path === 'order/detail/45080') return Response.json({ ...detail, OrderLineItems: ['a1', 'b2'] });
    return Response.json({ ...line, Id: path.split('/').at(-1) });
  });
  let count = 0;
  const store = { imported: () => count > 0, create: (id, order, items) => {
    assert.equal(id, key);
    assert.equal(items.length, 2);
    return ++count;
  } };
  const run = apply => syncSite({ api, site, store, config, rules, mode: 'import', apply, log });
  assert.equal(await run(false), 0);
  assert.equal(count, 0);
  assert.deepEqual(calls, ['GET order/list?filterByStatus=20', 'GET order/detail/45080',
    'GET orderlineitem/get/a1', 'GET orderlineitem/get/b2']);
  assert.equal(await run(true), 0);
  assert.equal(await run(true), 0);
  assert.equal(count, 1);
  assert.equal(calls.length, 9);
});

test('an invalid line prevents the entire order from being written', async () => {
  const { api } = mockApi(path => {
    if (path.startsWith('order/list')) return Response.json([45080]);
    if (path.startsWith('order/detail')) return Response.json(detail);
    return Response.json({ ...line, OrderId: 99 });
  });
  let writes = 0;
  const store = { imported: () => false, create: () => writes++ };
  assert.equal(await syncSite({ site, api, store, config, rules, mode: 'import', apply: true, log }), 1);
  assert.equal(writes, 0);
});

test('tracking, shipped, complete are sent in order and tracking is encoded', async () => {
  const { api, calls } = mockApi((path, method) => method === 'GET' ? Response.json(detail) : new Response(null, { status: 204 }));
  await completeOrder(api, shipped, true);
  assert.deepEqual(calls, ['GET order/detail/45080', 'POST order/settrackingnumber/45080?trackingNumber=A%2BB%20%26%20C',
    'POST order/orderstatus/45080?newStatus=30', 'POST order/orderstatus/45080?newStatus=40']);
});

test('failed shipment stops completion, retries honor the remote status and tracking', async () => {
  const remote = { ...detail };
  const { api, calls } = mockApi((path, method) => {
    if (method === 'GET') return Response.json(remote);
    if (path.endsWith('=30')) return new Response(null, { status: 503 });
    return Response.json(true);
  });
  await assert.rejects(completeOrder(api, shipped, true), /503/);
  assert.equal(calls.length, 3);
  remote.TrackingNumber = shipped.trackingNumber;
  remote.Status = 30;
  await completeOrder(api, shipped, true);
  assert.equal(calls.length, 5);
  assert.match(calls.at(-1), /newStatus=40/);
  remote.Status = 40;
  await completeOrder(api, shipped, true);
  assert.equal(calls.length, 6);
  remote.TrackingNumber = 'different';
  await assert.rejects(completeOrder(api, shipped, true), /Tracking differs/);
});

test('only original shipped or closed orders with tracking can claim a send, preview never claims', async () => {
  const { api, calls } = mockApi(() => Response.json(detail));
  const claims = [];
  const store = {
    pending: () => [shipped, { ...shipped, status: 'closed' }, { ...shipped, status: 'open' },
      { ...shipped, trackingNumber: ' ' }, { ...shipped, id: 'copy' }],
    withClaim: order => claims.push(order.status),
  };
  const run = apply => syncSite({ site, api, store, config, rules, apply, mode: 'complete', log });
  assert.equal(await run(false), 2);
  assert.deepEqual(claims, []);
  assert.deepEqual(calls, ['GET order/detail/45080', 'GET order/detail/45080']);
  assert.equal(await run(true), 2);
  assert.deepEqual(claims, ['shipped', 'closed']);
});
