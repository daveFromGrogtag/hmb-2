const COMPLETE_STATUS = 40;

export function storefront(site, key, request = fetch) {
  const authorization = 'Basic ' + Buffer.from(key + ':').toString('base64');
  async function call(path, method = 'GET') {
    const response = await request(site.origin + '/services/api/' + path, {
      method, headers: { Authorization: authorization, Accept: 'application/json' },
      redirect: 'error', signal: AbortSignal.timeout(30000),
    });
    const endpoint = path.split('?')[0];
    if (!response.ok) throw new Error(`${method} ${endpoint} returned HTTP ${response.status}.`);
    const body = await response.text();
    if (method === 'POST' && /^(ok|success|true)?$/i.test(body.trim())) return;
    let data;
    try { data = JSON.parse(body); }
    catch { throw new Error(`${method} ${endpoint} returned invalid JSON.`); }
    if (data === false || data?.Success === false || data?.success === false || data?.Error || data?.error ||
        (method === 'POST' && typeof data === 'string' && !/^(ok|success|true)$/i.test(data.trim()))) {
      throw new Error(`${method} ${endpoint} reported failure.`);
    }
    return data;
  }

  return {
    async openIds() {
      const ids = await call('order/list?filterByStatus=20');
      if (!Array.isArray(ids) || ids.some(id => !Number.isSafeInteger(id) || id <= 0)) {
        throw new Error('Invalid open order list.');
      }
      return [...new Set(ids)];
    },
    async detail(id) {
      const order = await call('order/detail/' + id);
      if (order?.Id !== id || !order.OrderGuid?.trim()) throw new Error('Unexpected order identity.');
      return order;
    },
    async lines(detail) {
      const ids = detail.OrderLineItems;
      if (!Array.isArray(ids) || !ids.length || ids.some(id => typeof id !== 'string' || !/^[\w-]+$/.test(id))
          || new Set(ids).size !== ids.length) throw new Error('Invalid or repeated order line ID.');
      const lines = [];
      for (const id of ids) {
        const line = await call('orderlineitem/get/' + id);
        if (line?.Id !== id || line.OrderId !== detail.Id) throw new Error(`Unexpected identity for line ${id}.`);
        lines.push(line);
      }
      return lines;
    },
    setTracking: (id, tracking) => call(`order/settrackingnumber/${id}?trackingNumber=${encodeURIComponent(tracking)}`, 'POST'),
    setStatus: (id, status) => call(`order/orderstatus/${id}?newStatus=${status}`, 'POST'),
  };
}

// A previous run may have reached Infigo even if the response never reached us.
export async function completeOrder(api, order, apply) {
  const { orderId, guid } = order.infigo;
  const tracking = order.trackingNumber.trim();
  const remote = await api.detail(orderId);
  if (remote.OrderGuid.trim() !== guid) throw new Error('Storefront order GUID changed.');
  if (![20, 30, COMPLETE_STATUS].includes(remote.Status)) throw new Error(`Unexpected remote status ${remote.Status}.`);
  const existing = remote.TrackingNumber?.trim();
  if (existing && existing !== tracking) throw new Error('Tracking differs in Infigo. Review before retrying.');
  if (remote.Status === COMPLETE_STATUS) {
    if (!existing) throw new Error('Already complete in Infigo without tracking. Review manually.');
    return 'already complete in Infigo';
  }
  if (!apply) return remote.Status === 30 ? 'would finish shipped order' : 'would send tracking, ship and complete';
  if (!existing) await api.setTracking(orderId, tracking);
  if (remote.Status === 20) await api.setStatus(orderId, 30);
  await api.setStatus(orderId, COMPLETE_STATUS);
  return 'completed in Infigo';
}
