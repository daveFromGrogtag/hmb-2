import { EMPTY_ADDRESS } from './constants.js';

export function addressFromCustomer(customer) {
  return {
    ...EMPTY_ADDRESS,
    ...customer.address,
    company: customer.name || customer.address?.company || '',
    contact: customer.contact || customer.address?.contact || '',
    email: customer.email || customer.address?.email || '',
    phone: customer.phone || customer.address?.phone || '',
  };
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
