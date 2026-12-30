import assert from 'node:assert/strict';
import test from 'node:test';
import {
  formatPhone, formatPostalCode, normalizeOrderAddresses, normalizePostalCode, phoneDigits, phoneLink,
} from '../src/lib/addressFormat.js';
import { addressFromCustomer, customerFromAddress, customerRecord, newContact } from '../src/lib/customerAddress.js';
import { newOrderData } from '../src/lib/orderWrites.js';
import { emptyOrder } from '../src/lib/orderDefaults.js';

test('phone numbers display ten digits followed by every extension digit', () => {
  assert.equal(formatPhone('5035550100'), '(503) 555-0100');
  assert.equal(formatPhone('503.555.0100 x007'), '(503) 555-0100 007');
  assert.equal(formatPhone('(503) 555-0100 ext. 8'), '(503) 555-0100 8');
  assert.equal(formatPhone('50355501001234'), '(503) 555-0100 1234');
  assert.equal(phoneDigits('(503) 555-0100 007'), '5035550100007');
  assert.equal(phoneLink('(503) 555-0100 007'), 'tel:5035550100;ext=007');
  assert.equal(phoneLink('503.555.0100'), 'tel:5035550100');
  assert.equal(formatPhone('503-55'), '50355');
  assert.equal(formatPhone(null), '');
});

test('ZIP codes keep leading zeros and use a hyphen only for ZIP+4', () => {
  assert.equal(normalizePostalCode(' 01234-0056 ', 'US'), '012340056');
  assert.equal(formatPostalCode('012340056', 'United States'), '01234-0056');
  assert.equal(formatPostalCode('01234-0056', 'U.S.A.'), '01234-0056');
  assert.equal(formatPostalCode('01234'), '01234');
  assert.equal(formatPostalCode(null), '');
  assert.equal(normalizePostalCode('K1A 0B1', 'CA'), 'K1A0B1');
  assert.equal(formatPostalCode('k1a0b1', 'Canada'), 'K1A 0B1');
  assert.equal(formatPostalCode('SW1A 1AA', 'UK'), 'SW1A 1AA');
  assert.equal(normalizePostalCode('100-0001', 'Japan'), '100-0001');
});

const billing = { company: 'Shop', phone: '(503) 555-0100 x012', postalCode: '01234-0001', country: 'US' };
const shipping = { phone: '503.555.0123', postalCode: '00234 5678', country: 'USA' };

test('new and edited orders store clean addresses and status changes do not replace addresses', () => {
  const order = { billing, shipping, status: 'open' };
  for (const data of [newOrderData(order, 12), normalizeOrderAddresses(order)]) {
    assert.deepEqual(data.billing, { ...billing, phone: '5035550100012', postalCode: '012340001' });
    assert.deepEqual(data.shipping, { ...shipping, phone: '5035550123', postalCode: '002345678' });
  }
  assert.equal(order.billing.postalCode, '01234-0001');
  assert.deepEqual(normalizeOrderAddresses({ status: 'closed' }), { status: 'closed' });
});

test('approver details belong to the order and stay separate from billing and shipping', () => {
  const order = emptyOrder();
  assert.deepEqual(order.approverContact, { name: '', phone: '', email: '' });
  order.approverContact = { name: 'Sam Lee', phone: '5035550199', email: 'sam@example.com' };
  const created = newOrderData({ ...order, billing, shipping }, 12);
  assert.deepEqual(created.approverContact, order.approverContact);
  const edited = normalizeOrderAddresses({ ...created, approverContact: { ...order.approverContact, phone: '' } });
  assert.equal(edited.approverContact.phone, '');
  assert.deepEqual(edited.billing, created.billing);
  assert.deepEqual(edited.shipping, created.shipping);
});

test('customer writes normalize every contact, the primary fields and autofill from older records', () => {
  const draft = customerFromAddress(billing);
  draft.contacts.push({ ...newContact(shipping), notes: 'Call (503) 555-0777' });
  const saved = customerRecord(draft);
  assert.equal(saved.phone, '5035550100012');
  assert.equal(saved.address.phone, saved.phone);
  assert.equal(saved.address.postalCode, '012340001');
  assert.deepEqual(saved.contacts.map(c => [c.phone, c.postalCode]), [
    ['5035550100012', '012340001'], ['5035550123', '002345678'],
  ]);
  assert.equal(saved.contacts[1].notes, 'Call (503) 555-0777');
  assert.equal(addressFromCustomer({ name: 'Shop', address: billing }).phone, saved.phone);
});
