import {
  addDoc, collection, deleteDoc, doc, getCountFromServer, getDoc, getDocs, getDocsFromServer, onSnapshot,
  orderBy, query, runTransaction, serverTimestamp, setDoc, updateDoc, where, writeBatch
} from 'firebase/firestore';
import { newOrderData, reserveOrderNumber, writeOrderWithItems } from './orderWrites';
import { normalizeOrderAddresses } from './addressFormat';
import { auth, db } from './firebase';
import { onAuthStateChanged } from 'firebase/auth';
import { MAX_CSV_LINE_ITEMS } from './constants';
import { calculateOrderTotals } from './money';


function waitForAuth() {
  if (auth.currentUser) return Promise.resolve(auth.currentUser);
  return new Promise((resolve) => {
    const stop = onAuthStateChanged(auth, user => {
      if (user) { stop(); resolve(user); }
    });
  });
}

function authSnapshot(start) {
  let stopSnapshot = () => {};
  let stopped = false;
  const begin = () => {
    if (stopped) return;
    stopSnapshot();
    stopSnapshot = start();
  };
  let stopAuth = () => {};
  if (auth.currentUser) begin();
  else stopAuth = onAuthStateChanged(auth, user => { if (user) { stopAuth(); begin(); } });
  return () => { stopped = true; stopAuth(); stopSnapshot(); };
}

export const collections = {
  orders: collection(db, 'orders'),
  customers: collection(db, 'customers'),
  config: collection(db, 'configOptions'),
};

export function subscribeOrders(callback, onError) {
  return authSnapshot(() => onSnapshot(query(collections.orders, orderBy('orderNumber', 'desc')), snap => {
    callback(snap.docs.map(d => ({ ...d.data(), id: d.id })));
  }, onError));
}

export function subscribeOrder(id, callback, onError) {
  return authSnapshot(() => onSnapshot(doc(collections.orders, id), { includeMetadataChanges: true }, snap => {
    // Keep the last confirmed status visible while a write is pending.
    if (snap.metadata.hasPendingWrites) return;
    callback(snap.exists() ? { ...snap.data(), id: snap.id } : null, snap.metadata);
  }, onError));
}

export function subscribeCustomers(callback, onError) {
  return authSnapshot(() => onSnapshot(query(collections.customers, orderBy('name')), snap => {
    callback(snap.docs.map(d => ({ ...d.data(), id: d.id })));
  }, onError));
}

export function subscribeCustomer(id, callback, onError) {
  return authSnapshot(() => onSnapshot(doc(collections.customers, id), snap => {
    callback(snap.exists() ? { ...snap.data(), id: snap.id } : null);
  }, onError));
}

export function subscribeCustomerOrders(customerId, callback, onError) {
  const matchingOrders = query(collections.orders, where('customerId', '==', customerId));
  return authSnapshot(() => onSnapshot(matchingOrders, snap => {
    const orders = snap.docs.map(d => ({ ...d.data(), id: d.id }));
    callback(orders.sort((a, b) => (b.orderNumber || 0) - (a.orderNumber || 0)));
  }, onError));
}

// Keep a fixed set of orders while the user reviews, prints and closes the invoice.
export async function getShippedOrdersForInvoice(customerId) {
  const orders = await getDocsFromServer(query(collections.orders,
    where('customerId', '==', customerId), where('status', '==', 'shipped')));
  const groups = await Promise.all(orders.docs.map(async snapshot => {
    const order = { ...snapshot.data(), id: snapshot.id };
    const lines = await getDocsFromServer(orderLineItems(order.id));
    const items = lines.docs.map(line => {
      const { thumbnail, ...item } = line.data();
      return { ...item, id: line.id };
    });
    return { order, items, totals: calculateOrderTotals(order, items) };
  }));
  return groups.sort((a, b) => a.order.orderNumber - b.order.orderNumber);
}

export async function closeInvoicedOrders(customerId, orders) {
  if (!customerId || !orders.length) throw new Error('Select orders to close.');
  return runTransaction(db, async transaction => {
    const snapshots = await Promise.all(orders.map(order => transaction.get(doc(collections.orders, order.id))));
    snapshots.forEach((snapshot, index) => {
      const current = snapshot.data();
      const order = orders[index];
      if (current?.customerId !== customerId || current.status !== 'shipped' ||
          !current.updatedAt?.isEqual(order.updatedAt)) {
        throw new Error(`Order #${order.orderNumber} changed. Refresh and review the invoice before closing.`);
      }
    });
    for (const snapshot of snapshots) {
      transaction.update(snapshot.ref, { status: 'closed', updatedAt: serverTimestamp() });
    }
  });
}

export function subscribeCustomerNotes(customerId, callback, onError) {
  const notes = collection(db, 'customers', customerId, 'notes');
  return authSnapshot(() => onSnapshot(query(notes, orderBy('createdAt', 'desc')), snap => {
    callback(snap.docs.map(d => ({ ...d.data(), id: d.id })));
  }, onError));
}

export async function addCustomerNote(customerId, text) {
  const noteText = text.trim();
  if (!noteText || noteText.length > 4000) throw new Error('Enter a note between 1 and 4,000 characters.');

  const user = auth.currentUser;
  if (!user) throw new Error('Sign in to add a note.');
  const { claims } = await user.getIdTokenResult();
  await addDoc(collection(db, 'customers', customerId, 'notes'), {
    text: noteText,
    authorId: user.uid,
    authorName: claims.name || claims.email || user.uid,
    createdAt: serverTimestamp(),
  });
}

export function subscribeConfig(callback, onError) {
  return authSnapshot(() => onSnapshot(query(collections.config, orderBy('name')), snap => callback(snap.docs.map(d => ({ id: d.id, ...d.data() }))), onError));
}

export async function nextOrderNumber() {
  return runTransaction(db, transaction => reserveOrderNumber(transaction, db));
}

export async function createOrder(order) {
  const orderNumber = await nextOrderNumber();
  const ref = await addDoc(collections.orders, newOrderData(order, orderNumber));
  return ref.id;
}

export async function createOrderWithLineItems(order, items) {
  if (!items.length || items.length > MAX_CSV_LINE_ITEMS) throw new Error('Invalid line item import size.');
  const orderNumber = await nextOrderNumber();
  const ref = doc(collections.orders);
  const batch = writeBatch(db);
  writeOrderWithItems(batch, ref, orderNumber, order, items);
  await batch.commit();
  return { id: ref.id, orderNumber };
}

export const MAX_UNIQUE_ORDER_ITEMS = MAX_CSV_LINE_ITEMS - 1;

export async function createUniqueOrderWithLineItems(id, items, makeOrder) {
  if (!items.length || items.length > MAX_UNIQUE_ORDER_ITEMS) throw new Error('Invalid line item import size.');
  const ref = doc(collections.orders, id);
  return runTransaction(db, async transaction => {
    const existing = await transaction.get(ref);
    if (existing.exists()) return { id, orderNumber: existing.data().orderNumber, alreadyExists: true };
    const orderNumber = await reserveOrderNumber(transaction, db);
    writeOrderWithItems(transaction, ref, orderNumber, makeOrder(orderNumber), items);
    return { id, orderNumber, alreadyExists: false };
  });
}

export async function getOrder(id) {
  await waitForAuth();
  const snap = await getDoc(doc(db, 'orders', id));
  return snap.exists() ? { id: snap.id, ...snap.data() } : null;
}

function orderLineItems(orderId) {
  return collection(db, 'orders', orderId, 'lineItems');
}

export async function getOrderLineItemCount(orderId) {
  const snapshot = await getCountFromServer(orderLineItems(orderId));
  return snapshot.data().count;
}

export function subscribeLineItems(orderId, callback, onError, options = {}) {
  return authSnapshot(() => onSnapshot(orderLineItems(orderId), options, snap => {
    callback(snap.docs.map(d => {
      const item = d.data();
      // Older fulfillment and service items have no saved status.
      return { ...item, id: d.id, status: item.status || 'open' };
    }), snap.metadata);
  }, onError));
}

export function subscribeOrdersWithLineItems(callback, onError, includeOrder = () => true) {
  const subscriptions = new Map();
  const pending = new Set();
  let orders = [];

  function publish() {
    if (pending.size > 0 || subscriptions.size < orders.length) return;
    callback(orders.map(order => {
      const { items, failed } = subscriptions.get(order.id);
      return { order, items, failed };
    }));
  }

  const stopOrders = subscribeOrders(nextOrders => {
    orders = nextOrders.filter(includeOrder);
    const orderIds = new Set(orders.map(order => order.id));
    for (const [id, subscription] of subscriptions) {
      if (orderIds.has(id)) continue;
      subscription.stop();
      subscriptions.delete(id);
      pending.delete(id);
    }

    for (const id of orderIds) {
      if (subscriptions.has(id)) continue;
      pending.add(id);
      const subscription = { items: [], failed: false };
      subscriptions.set(id, subscription);
      subscription.stop = subscribeLineItems(id, items => {
        subscription.items = items;
        pending.delete(id);
        publish();
      }, () => {
        subscription.failed = true;
        pending.delete(id);
        publish();
      });
    }
    publish();
  }, onError);

  return () => {
    stopOrders();
    for (const subscription of subscriptions.values()) subscription.stop();
  };
}

export async function saveOrder(id, values) {
  const { lineItemCount, subtotal, grandTotal, infigo, ...fields } = values;
  await updateDoc(doc(db, 'orders', id), { ...normalizeOrderAddresses(fields), updatedAt: serverTimestamp() });
}

export async function addLineItem(orderId, item) {
  const [ref] = await addLineItems(orderId, [item]);
  return ref;
}

export async function addLineItems(orderId, items) {
  if (!items.length || items.length > MAX_CSV_LINE_ITEMS) throw new Error('Invalid line item import size.');

  const order = doc(collections.orders, orderId);
  const lineItems = collection(order, 'lineItems');
  const timestamp = serverTimestamp();
  const batch = writeBatch(db);
  batch.update(order, { updatedAt: timestamp });
  const refs = items.map(item => {
    const ref = doc(lineItems);
    batch.set(ref, { ...item, createdAt: timestamp, updatedAt: timestamp });
    return ref;
  });
  await batch.commit();
  return refs;
}

export async function saveLineItem(orderId, itemId, item) {
  // Advance the invoice version even when an edit leaves the order total unchanged.
  const batch = writeBatch(db);
  batch.update(doc(orderLineItems(orderId), itemId), { ...item, updatedAt: serverTimestamp() });
  batch.update(doc(collections.orders, orderId), { updatedAt: serverTimestamp() });
  await batch.commit();
}

export async function removeLineItem(orderId, itemId) {
  const batch = writeBatch(db);
  batch.delete(doc(orderLineItems(orderId), itemId));
  batch.update(doc(collections.orders, orderId), { updatedAt: serverTimestamp() });
  await batch.commit();
}

export async function duplicateLineItem(orderId, item) {
  const { id, createdAt, updatedAt, ...copy } = item;
  return addLineItem(orderId, { ...copy, name: `${copy.name} (Copy)` });
}

export async function syncOrderSummary(orderId, totals, lineItemCount) {
  await updateDoc(doc(db, 'orders', orderId), {
    lineItemCount,
    subtotal: totals.subtotal,
    grandTotal: totals.grandTotal,
    updatedAt: serverTimestamp(),
  });
}

export async function duplicateOrder(sourceOrder, items) {
  const { id, orderNumber, createdAt, updatedAt, infigo, infigoAdjustment, ...copy } = sourceOrder;
  if (!items) {
    const snap = await getDocsFromServer(collection(db, 'orders', id, 'lineItems'));
    items = snap.docs.map(item => item.data());
  }

  const order = { ...copy, status: 'open', trackingNumber: '', clientReference1: '', clientReference2: '' };
  const totals = calculateOrderTotals(order, items);
  const ref = doc(collections.orders);
  const batch = writeBatch(db);
  batch.set(ref, {
    ...newOrderData(order, await nextOrderNumber()),
    lineItemCount: items.length,
    subtotal: totals.subtotal,
    grandTotal: totals.grandTotal,
  });
  items.forEach(item => {
    const { id: itemId, createdAt: ic, updatedAt: iu, ...itemCopy } = item;
    batch.set(doc(collection(ref, 'lineItems')), { ...itemCopy, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
  });
  await batch.commit();
  return ref.id;
}

export async function deleteOrder(orderId) {
  const items = await getDocs(collection(db, 'orders', orderId, 'lineItems'));
  const batch = writeBatch(db);
  items.forEach(x => batch.delete(x.ref));
  batch.delete(doc(db, 'orders', orderId));
  await batch.commit();
}

export async function saveCustomer(id, customer, expectedUpdatedAt) {
  const data = { ...customer, updatedAt: serverTimestamp() };
  if (!id) return addDoc(collections.customers, { ...data, createdAt: serverTimestamp() });
  const ref = doc(collections.customers, id);
  return runTransaction(db, async transaction => {
    const current = await transaction.get(ref);
    const updatedAt = current.data()?.updatedAt;
    const unchanged = updatedAt ? updatedAt.isEqual(expectedUpdatedAt) : !expectedUpdatedAt;
    if (!current.exists() || !unchanged) {
      throw new Error('This customer changed. Reopen the customer before editing contacts.');
    }
    transaction.update(ref, data);
    return ref;
  });
}

export async function deleteCustomer(id) { return deleteDoc(doc(db, 'customers', id)); }

export async function saveConfigOption(id, option) {
  const data = { ...option, updatedAt: serverTimestamp() };
  if (id) return updateDoc(doc(db, 'configOptions', id), data);
  return addDoc(collections.config, { ...data, createdAt: serverTimestamp() });
}

export async function deleteConfigOption(id) { return deleteDoc(doc(db, 'configOptions', id)); }

export async function getShopSettings() {
  await waitForAuth();
  const snap = await getDoc(doc(db, 'settings', 'shop'));
  return snap.exists() ? snap.data() : { laborRatePerHour: 75 };
}

export async function saveShopSettings(values) {
  return setDoc(doc(db, 'settings', 'shop'), { ...values, updatedAt: serverTimestamp() }, { merge: true });
}
