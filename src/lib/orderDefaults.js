import { EMPTY_ADDRESS } from './constants.js';

export function emptyOrder() {
  return {
    status: 'open', clientReference1: '', clientReference2: '', customerId: '',
    billing: { ...EMPTY_ADDRESS }, shipping: { ...EMPTY_ADDRESS },
    shippingMethod: '', shippingCost: 0, trackingNumber: '', dueDate: '', fob: '',
    notes: '', shopNotes: '', taxRate: 0, markupPct: 0, discountPct: 0,
  };
}
