import { randomUUID } from 'node:crypto';
import {
  collection, doc, getDocFromServer, getDocsFromServer, query, runTransaction, serverTimestamp, where,
} from 'firebase/firestore';
import { MAX_CSV_LINE_ITEMS } from '../../src/lib/constants.js';
import { reserveOrderNumber, writeOrderWithItems } from '../../src/lib/orderWrites.js';

// Three writes besides the items: order, number counter and import receipt.
export const MAX_ITEMS = MAX_CSV_LINE_ITEMS - 2;
export const orderKey = (site, id) => `infigo-${site}-${id}`;

export const completionStatus = order => ['shipped', 'closed'].includes(order?.status);

export async function writeImport(transaction, db, key, order, items) {
  if (!items.length || items.length > MAX_ITEMS) throw new Error('Invalid import size.');
  const receipt = doc(db, 'settings', key);
  const ref = doc(db, 'orders', key);
  if ((await transaction.get(receipt)).exists() || (await transaction.get(ref)).exists()) return null;
  const orderNumber = await reserveOrderNumber(transaction, db);
  writeOrderWithItems(transaction, ref, orderNumber, order, items);
  // Keep the receipt even when the local order is deleted.
  transaction.set(receipt, { orderNumber, importedAt: serverTimestamp() });
  return orderNumber;
}

export function orderStore(db, transact = runTransaction) {
  return {
    async options() {
      const snapshot = await getDocsFromServer(collection(db, 'configOptions'));
      return snapshot.docs.map(d => ({ ...d.data(), id: d.id }));
    },
    async imported(key) {
      return (await getDocFromServer(doc(db, 'settings', key))).exists();
    },
    create(key, order, items) {
      return transact(db, tx => writeImport(tx, db, key, order, items));
    },
    async pending(site) {
      const snapshot = await getDocsFromServer(query(collection(db, 'orders'), where('infigo.pendingSite', '==', site)));
      return snapshot.docs.map(d => ({ ...d.data(), id: d.id }));
    },
    async withClaim(order, send) {
      const receipt = doc(db, 'settings', order.id);
      const ref = doc(db, 'orders', order.id);
      const token = randomUUID();

      // Firestore can retry the transaction. Never make HTTP calls inside it.
      await transact(db, async tx => {
        const current = (await tx.get(ref)).data();
        const state = (await tx.get(receipt)).data();
        if (!state || state.orderNumber !== order.orderNumber || state.completedAt ||
            !current?.updatedAt?.isEqual(order.updatedAt) || !completionStatus(current) ||
            !current.trackingNumber?.trim() || current.trackingNumber !== order.trackingNumber) {
          throw new Error('Order changed. Run again to refresh.');
        }
        if (state.claimUntil > Date.now()) throw new Error('Another sync is running. Retry in five minutes.');
        tx.update(receipt, { token, claimUntil: Date.now() + 300000 });
      });

      let sent = false;
      try {
        const result = await send();
        sent = true;
        return result;
      } finally {
        await transact(db, async tx => {
          if ((await tx.get(receipt)).data()?.token !== token) throw new Error('Sync claim expired. Review order.');
          tx.update(receipt, {
            token: null, claimUntil: 0,
            ...(sent && { completedAt: serverTimestamp() }),
          });
          if (sent) tx.update(ref, {
            'infigo.pendingSite': null, 'infigo.completedAt': serverTimestamp(),
            'infigo.sentTracking': order.trackingNumber.trim(), updatedAt: serverTimestamp(),
          });
        });
      }
    },
  };
}
