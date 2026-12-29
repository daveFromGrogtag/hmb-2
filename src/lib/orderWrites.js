import { collection, doc, serverTimestamp } from 'firebase/firestore';
import { calculateOrderTotals } from './money.js';
import { normalizeOrderAddresses } from './addressFormat.js';

export async function reserveOrderNumber(transaction, db) {
  const ref = doc(db, 'counters', 'orders');
  const snap = await transaction.get(ref);
  const next = (snap.exists() ? Number(snap.data().current || 0) : 0) + 1;
  transaction.set(ref, { current: next }, { merge: true });
  return next;
}

export function newOrderData(order, orderNumber) {
  return {
    ...normalizeOrderAddresses(order),
    orderNumber,
    lineItemCount: 0,
    subtotal: 0,
    grandTotal: 0,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

export function writeOrderWithItems(writer, ref, orderNumber, order, items) {
  const totals = calculateOrderTotals(order, items);
  const timestamp = serverTimestamp();
  writer.set(ref, {
    ...newOrderData(order, orderNumber),
    lineItemCount: items.length,
    subtotal: totals.subtotal,
    grandTotal: totals.grandTotal,
  });
  const lineItems = collection(ref, 'lineItems');
  items.forEach(item => writer.set(doc(lineItems), { ...item, createdAt: timestamp, updatedAt: timestamp }));
}
