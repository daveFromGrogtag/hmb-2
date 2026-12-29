import { completeOrder } from './api.js';
import { mapOrder } from './mapping.js';
import { MAX_ITEMS, orderKey, completionStatus } from './store.js';

export async function syncSite({ api, site, store, config, rules, mode, apply, log = console.log }) {
  let errors = 0;

  async function attempt(label, action) {
    try {
      const result = await action();
      log(`[${site.id}] ${label} — ${result}`);
    } catch (error) {
      errors++;
      log(`[${site.id}] ${label} — ERROR: ${error.message}`);
    }
  }

  async function importOne(id) {
    const key = orderKey(site.id, id);
    if (await store.imported(key)) return 'already imported';
    const detail = await api.detail(id);
    if (detail.Status !== 20) return 'no longer open';
    if (detail.OrderLineItems?.length > MAX_ITEMS) throw new Error(`Exceeds ${MAX_ITEMS} lines.`);
    const lines = await api.lines(detail);
    const { order, items, warnings } = mapOrder(site, detail, lines, rules, config);
    for (const warning of warnings) log(`[${site.id}] #${id} — REVIEW: ${warning}`);
    if (!apply) {
      const name = id => config.find(option => option.id === id)?.name || '—';
      for (const item of items) {
        log([
          `[${site.id}] #${id}`, `${item.sku} × ${item.quantity}`, `${item.width || '?'} × ${item.height || '?'} in`,
          `press ${name(item.pressId)}`, `print mode ${name(item.printModeId)}`, `print quality ${name(item.printQualityId)}`,
          `cutter ${name(item.cutterId)}`,
          `substrate ${name(item.substrateId)}`, `laminate ${name(item.laminateId)}`,
        ].join(' · '));
      }
      return `would import ${items.length} line(s)`;
    }
    const number = await store.create(key, order, items);
    return number == null ? 'already imported' : `imported as order #${number} (${items.length} lines)`;
  }

  async function finishOne(order) {
    const source = order.infigo;
    if (source.site !== site.id || source.origin !== site.origin || !Number.isSafeInteger(source.orderId) ||
        order.id !== orderKey(site.id, source.orderId)) throw new Error('Storefront identity mismatch.');
    if (!order.trackingNumber?.trim()) throw new Error('Enter tracking and save the order before completing.');
    const send = () => completeOrder(api, order, apply);
    return apply ? store.withClaim(order, send) : send();
  }

  if (mode !== 'complete') {
    await attempt('open orders', async () => {
      const ids = await api.openIds();
      for (const id of ids) await attempt(`#${id}`, () => importOne(id));
      return `${ids.length} listed`;
    });
  }
  if (mode !== 'import') {
    await attempt('outgoing orders', async () => {
      const orders = (await store.pending(site.id)).filter(completionStatus);
      for (const order of orders) await attempt(`local #${order.orderNumber}`, () => finishOne(order));
      return `${orders.length} checked`;
    });
  }
  return errors;
}
