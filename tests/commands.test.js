import assert from 'node:assert/strict';
import test from 'node:test';
import { filterCommands, orderCommands, pages, quickStatusUrl, ticketUrl } from '../src/lib/commands.js';
import { QUICK_ORDER_STATUSES } from '../src/lib/constants.js';

const first = { id: 'a', orderNumber: 123, billing: { company: 'North Shop' }, status: 'production' };
const second = {
  id: 'b&2', orderNumber: 124, billing: { contact: 'Robin' }, clientReference1: 'PO 47', status: 'open',
};

test('quick status offers the six shop floor actions including shipped', () => {
  assert.deepEqual(QUICK_ORDER_STATUSES, ['open', 'pending', 'out on proof', 'prepress', 'production', 'shipped']);
});

test('ticket status links preserve order IDs and use a phone-accessible host', () => {
  const site = 'https://shop.example';
  const id = 'order #2+a&b';
  const url = new URL(quickStatusUrl(id, site));
  assert.equal(url.pathname, '/orders/status/');
  assert.equal(url.searchParams.get('id'), id);
  assert.equal(quickStatusUrl(id, 'http://localhost:4321', site), url.href);
  assert.equal(quickStatusUrl(id, 'http://127.0.0.1:4321', site), url.href);
  assert.equal(quickStatusUrl(second.id, 'http://192.168.1.2:4321', site), 'http://192.168.1.2:4321/orders/status/?id=b%262');
});

test('page commands support partial and multi-word queries without changing their sidebar order', () => {
  assert.deepEqual(filterCommands(pages, '  '), pages);
  assert.deepEqual(filterCommands(pages, '  CalEn  ord ').map(c => c.label), ['Order Calendar']);
  assert.deepEqual(filterCommands(pages, 'import').map(c => c.label), ['TS Import', 'Cositas Import', 'HF Importer']);
  assert.deepEqual(filterCommands(pages, 'nonexistent'), []);
});

test('list actions ask for an order and run only on the chosen target', () => {
  const calls = [];
  const commands = orderCommands({ orders: [first, second], duplicate: order => calls.push(order.id) });
  const choices = filterCommands(commands, 'duplicate')[0].choices();
  assert.deepEqual(calls, []);
  assert.equal(filterCommands(choices, 'north #123')[0].id, first.id);
  filterCommands(choices, '47 robin')[0].run();
  assert.deepEqual(calls, [second.id]);
  assert.deepEqual(orderCommands({ orders: [] })[0].choices(), []);
});

test('editor actions target the current order, hide unavailable actions and link to both ticket layouts', () => {
  const calls = [];
  const commands = orderCommands({ order: second, addItem: order => calls.push(order.id) });
  filterCommands(commands, 'add item')[0].run();
  assert.deepEqual(calls, [second.id]);
  assert.deepEqual(filterCommands(commands, 'duplicate'), []);
  assert.deepEqual(filterCommands(commands, 'print').map(c => c.label), ['Print Tickets', 'Print Condensed Tickets']);
  assert.equal(ticketUrl(second.id), '/print/order/?id=b%262');
  assert.equal(ticketUrl(second.id, true), '/print/order/?id=b%262&layout=condensed');
});

test('Add Line Item from the list links directly to the selected editor action', t => {
  const destinations = [];
  globalThis.location = { assign: href => destinations.push(href) };
  t.after(() => { delete globalThis.location; });
  const actions = orderCommands({ orders: [second] });
  filterCommands(actions, 'add line')[0].choices()[0].run();
  assert.deepEqual(destinations, ['/orders/edit/?id=b%262&action=add-line-item']);
});
