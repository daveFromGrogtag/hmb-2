import assert from 'node:assert/strict';
import test from 'node:test';
import {
  addressFromCustomer, applyOrderAddress, customerContacts, customerFromAddress,
  customerOptions, customerRecord, filterCustomerOptions, findDuplicateCustomer, makePrimary, newContact, purchaseOrderBilling,
} from '../src/lib/customerAddress.js';
import { emptyOrder } from '../src/lib/orderDefaults.js';
import { EMPTY_ADDRESS } from '../src/lib/constants.js';

test('duplicate name warnings ignore capitalization and spacing, blank names and the record being edited', () => {
  const original = { id: 'a', name: 'Example Shop' };
  const other = { id: 'b', name: 'Example Shop' };
  assert.equal(findDuplicateCustomer([original], '  EXAMPLE   shop  '), original);
  assert.equal(findDuplicateCustomer([original], 'Example Shop', 'a'), undefined);
  assert.equal(findDuplicateCustomer([original, other], 'Example Shop', 'a'), other);
  assert.equal(findDuplicateCustomer([original], 'Example'), undefined);
  assert.equal(findDuplicateCustomer([{ id: 'c', name: '' }], ' '), undefined);
});

const billing = {
  ...EMPTY_ADDRESS, company: 'Techstyles', contact: 'Robin', email: 'robin@example.com',
  phone: '5550101', address1: '100 First Ave', city: 'Portland', state: 'OR', postalCode: '97201',
};
const shipping = {
  ...EMPTY_ADDRESS, company: 'Example Store', contact: 'Morgan', phone: '5550102',
  email: 'morgan@example.com', address1: '25 Second Ave', address2: 'Unit 12', city: 'Corvallis',
};

test('an address can become a customer and autofill without copying unrelated order data', () => {
  for (const address of [billing, shipping, { ...shipping, company: '' }]) {
    const draft = customerFromAddress({ ...address, id: 'address-only', notes: 'order only' });
    const saved = customerRecord(draft);
    assert.equal(saved.name, address.company || address.contact);
    assert.deepEqual(addressFromCustomer(saved), address);
    assert.equal(saved.contacts.length, 1);
    assert.equal(saved.contacts[0].notes, '');
    assert.equal(saved.contacts[0].id, undefined);
  }
});

test('a primary change keeps both directory entries and updates order and invoice defaults only', () => {
  const original = customerFromAddress(billing);
  const second = { ...newContact({ ...shipping, company: '' }), jobTitle: 'Buyer', notes: 'Call mornings' };
  original.contacts.push(second);
  const first = customerRecord(original);
  const priorOrder = addressFromCustomer(first);
  const contacts = makePrimary(first.contacts, 1);
  const saved = customerRecord({ ...first, contacts, notes: 'Customer note' });
  assert.equal(saved.contacts[0].notes, 'Call mornings');
  assert.equal(saved.contacts[0].jobTitle, 'Buyer');
  assert.deepEqual(saved.contacts[1], original.contacts[0]);
  assert.equal(saved.notes, 'Customer note');
  assert.deepEqual(priorOrder, billing);
  assert.equal(first.contacts[0].contact, 'Robin');
  assert.equal(saved.contact, 'Morgan');
  assert.equal(saved.email, shipping.email);
  assert.equal(saved.phone, shipping.phone);
  assert.deepEqual(saved.address, { ...shipping, company: billing.company });
  assert.deepEqual(purchaseOrderBilling([{ ...saved, id: 'payer' }]).billing, saved.address);
  assert.deepEqual(addressFromCustomer(saved), saved.address);
});

test('legacy customers use existing contact fields and preserve a different address contact when edited', () => {
  const customer = { name: 'Techstyles', contact: 'Sam', email: 'sam@example.com', address: billing };
  const contacts = customerContacts(customer);
  assert.deepEqual(contacts.map(person => person.contact), ['Sam', 'Robin']);
  assert.equal(addressFromCustomer(customer).email, 'sam@example.com');
  assert.equal(addressFromCustomer(customer).phone, billing.phone);
  assert.deepEqual(customerRecord({ ...customer, contacts }).contacts[1], newContact(billing));
  assert.equal(customerContacts({ name: 'Company only' }).length, 1);
  assert.equal(customerContacts({ name: 'Techstyles', contact: 'Robin', address: billing }).length, 1);
});

test('customer search finds primary and secondary contacts and fills the selected address only', () => {
  const customer = { id: 'shop', name: 'GROGTAG', contacts: [
    newContact(billing),
    { ...newContact(shipping), contact: 'Todd Fulton', company: '', jobTitle: 'Manager', notes: 'Private' },
  ] };
  const choices = customerOptions([customer]);
  assert.deepEqual(choices.map(c => c.label), ['GROGTAG', 'GROGTAG - Todd Fulton']);
  assert.equal(filterCustomerOptions(choices, 'robin')[0], choices[0]);
  assert.deepEqual(addressFromCustomer(customer, choices[0].contact), billing);
  const [match] = filterCustomerOptions(choices, ' fUlToN   grog ');
  assert.equal(match, choices[1]);
  assert.equal(filterCustomerOptions(choices, 'morgan@')[0], match);
  assert.deepEqual(filterCustomerOptions(choices, 'Private'), []);
  const address = addressFromCustomer(match.customer, match.contact);
  assert.deepEqual(address, { ...shipping, contact: 'Todd Fulton', company: 'GROGTAG' });
  assert.equal(applyOrderAddress(emptyOrder(), 'billing', address, match.customer.id).customerId, 'shop');
});

test('customers with the same name and contacts without names remain selectable', () => {
  const choices = customerOptions([
    { id: 'a', name: 'Shop', contacts: [newContact(billing), newContact({ email: 'mail@example.com' }), newContact({ phone: '5551234567' })] },
    { id: 'b', name: 'Shop', contact: 'Legacy' },
  ]);
  assert.equal(new Set(choices.map(c => c.key)).size, 4);
  assert.equal(filterCustomerOptions(choices, 'legacy')[0].customer.id, 'b');
  assert.equal(choices[1].label, 'Shop - mail@example.com');
  assert.equal(filterCustomerOptions(choices, '5551234567')[0].label, 'Shop - (555) 123-4567');
});

test('billing remains the invoice customer when shipping is filled first or last', () => {
  const order = emptyOrder();
  const shippingFirst = applyOrderAddress(order, 'shipping', shipping, 'recipient');
  assert.equal(shippingFirst.customerId, 'recipient');
  assert.equal(shippingFirst.billingCustomerId, '');
  const both = applyOrderAddress(shippingFirst, 'billing', billing, 'payer');
  assert.equal(both.customerId, 'payer');
  assert.equal(both.shippingCustomerId, 'recipient');
  assert.equal(both.billingCustomerId, 'payer');
  const oldOrder = { ...order, billing, customerId: 'payer' };
  assert.deepEqual(applyOrderAddress(oldOrder, 'shipping', shipping, 'recipient'), both);
  const manual = applyOrderAddress(both, 'shipping', { ...shipping, city: 'Salem' });
  assert.equal(manual.customerId, 'payer');
  assert.equal(manual.shippingCustomerId, 'recipient');
  assert.deepEqual(manual.billing, billing);
  assert.equal(order.customerId, '');
});
