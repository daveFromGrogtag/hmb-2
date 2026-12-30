import { EMPTY_ADDRESS } from './constants.js';

export function emptyOrder() {
  return {
    status: 'open', clientReference1: '', clientReference2: '', customerId: '',
    billing: { ...EMPTY_ADDRESS }, shipping: { ...EMPTY_ADDRESS },
    approverContact: { name: '', phone: '', email: '' },
    shippingMethod: '', shippingCost: 0, trackingNumber: '', packagingNotes: '', dueDate: '', fob: '',
    notes: '', shopNotes: '', taxRate: 0, markupPct: 0, discountPct: 0,
  };
}
