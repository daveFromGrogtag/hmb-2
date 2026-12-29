import { EMPTY_ADDRESS } from './constants.js';
import { formatPhone, normalizeAddress, phoneDigits } from './addressFormat.js';

const normalizedName = name => (name || '').trim().replace(/\s+/g, ' ').toLowerCase();

export function findDuplicateCustomer(customers, name, editingId) {
  const target = normalizedName(name);
  if (!target) return undefined;
  return customers.find(customer => customer.id !== editingId && normalizedName(customer.name) === target);
}

// Only postal and contact fields belong on orders. Directory notes stay private.
function addressFields(source) {
  return Object.fromEntries(Object.entries(EMPTY_ADDRESS).map(([key, fallback]) =>
    [key, source?.[key] ?? fallback]));
}

export function newContact(address) {
  return { ...addressFields(address), jobTitle: '', notes: '' };
}

// The first contact is always primary. Older profiles stored a single contact
// across both the customer record and its address.
export function customerContacts(customer) {
  if (customer.contacts?.length) return customer.contacts;
  const address = newContact(customer.address);
  const primary = {
    ...address,
    contact: customer.contact || customer.address?.contact || '',
    email: customer.email || customer.address?.email || '',
    phone: customer.phone || customer.address?.phone || '',
  };
  if (address.contact && primary.contact.toLowerCase() !== address.contact.toLowerCase()) {
    return [primary, address];
  }
  return [primary];
}

export function customerFromAddress(address) {
  const primary = newContact(address);
  return { name: primary.company || primary.contact, notes: '', contacts: [primary] };
}

export function customerOptions(customers) {
  return customers.flatMap(customer => customerContacts(customer).map((contact, index) => {
    const name = customer.name || contact.company || contact.contact || contact.email || 'Unnamed customer';
    const phone = formatPhone(contact.phone);
    const person = contact.contact || contact.email || phone || `Contact ${index + 1}`;
    const label = index === 0 ? name : `${name} - ${person}`;
    const detail = [index === 0 && contact.contact, contact.email, phone, contact.city]
      .filter(value => value && (index === 0 || value !== person)).join(' · ');
    return {
      key: `${customer.id}:${index}`, customer, contact, label, detail,
      search: normalizedName([label, detail, phoneDigits(contact.phone)].join(' ')),
    };
  }));
}

export function filterCustomerOptions(options, query) {
  const terms = normalizedName(query).split(' ');
  return options.filter(option => terms.every(term => option.search.includes(term)));
}

export function addressFromCustomer(customer, contact = customerContacts(customer)[0]) {
  const address = addressFields(contact);
  const name = customer.name || '';
  if (!customer.contacts?.length) address.company = name || address.company;
  else if (!address.company && name !== address.contact) address.company = name;
  return normalizeAddress(address);
}

export function customerRecord({ name, notes, contacts }) {
  if (!name.trim() || !contacts?.length) throw new Error('A customer name and primary contact are required.');
  const customer = { name: name.trim(), notes: notes || '', contacts: contacts.map(normalizeAddress) };
  // Keep the existing fields in sync for invoices and imports.
  const address = addressFromCustomer(customer);
  const { contact, email, phone } = address;
  return { ...customer, contact, email, phone, address };
}

export function makePrimary(contacts, index) {
  return [contacts[index], ...contacts.filter((_, i) => i !== index)];
}

export function applyOrderAddress(order, type, address, customerId) {
  const next = { ...order, [type]: address };
  if (customerId === undefined) return next;
  // Existing orders use customerId for billing, history and group invoicing.
  next.billingCustomerId = type === 'billing' ? customerId : order.billingCustomerId ?? order.customerId ?? '';
  next.shippingCustomerId = type === 'shipping' ? customerId : order.shippingCustomerId || '';
  next.customerId = next.billingCustomerId || next.shippingCustomerId;
  return next;
}

export function purchaseOrderBilling(customers) {
  const matches = customers.filter(customer => {
    const name = customer.name || customer.address?.company || '';
    return name.toUpperCase().replace(/[^A-Z0-9]/g, '') === 'TECHSTYLES';
  });
  if (matches.length !== 1) return null;
  const [customer] = matches;
  return { customerId: customer.id, billing: addressFromCustomer(customer) };
}
