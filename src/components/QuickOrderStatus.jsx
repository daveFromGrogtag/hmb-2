import React, { useEffect, useState } from 'react';
import AuthGate from './AuthGate';
import { QUICK_ORDER_STATUSES } from '../lib/constants';
import { saveOrder, subscribeOrder } from '../lib/data';
import { formatDueDate } from '../lib/orderCalendar';

const base = import.meta.env.BASE_URL;
const label = status => status ? status.charAt(0).toUpperCase() + status.slice(1) : 'Unknown';

function StatusPanel({ id }) {
  const [order, setOrder] = useState(undefined);
  const [offline, setOffline] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [saving, setSaving] = useState('');
  const [saveError, setSaveError] = useState(false);

  useEffect(() => subscribeOrder(id, (next, metadata) => {
    setOrder(next);
    setOffline(metadata.fromCache);
  }, () => setLoadError(true)), [id]);

  if (loadError) return <p role="alert">Unable to load the order. Refresh to try again.</p>;
  if (order === undefined) return <p role="status">Loading order…</p>;
  if (!order && offline) return <p role="status">Waiting for a connection to load this order…</p>;
  if (!order) return <p role="alert">Order not found.</p>;

  const customer = order.billing?.company || order.billing?.contact || order.shipping?.company;

  async function changeStatus(status) {
    if (saving || offline || status === order.status || !QUICK_ORDER_STATUSES.includes(status)) return;
    setSaving(status);
    setSaveError(false);
    try {
      await saveOrder(id, { status });
    } catch {
      setSaveError(true);
    } finally {
      setSaving('');
    }
  }

  return <>
    <header>
      <h1>Order #{order.orderNumber}</h1>
      <a href={`${base}orders/edit/?id=${encodeURIComponent(id)}`}>Edit order</a>
    </header>
    {order.clientReference1 && <strong>{order.clientReference1}</strong>}
    <p className="quick-order-info">
      {[customer, order.dueDate && `Due ${formatDueDate(order.dueDate)}`].filter(Boolean).join(' · ')}
    </p>
    <div className="quick-current" role="status" aria-atomic="true">
      {offline ? 'Last known status' : 'Current status'}
      <strong>{label(order.status)}</strong>
      {saving && <span>Saving {label(saving)}…</span>}
      {offline && <span>Waiting for a connection…</span>}
    </div>
    <h2 id="change-status">Change status</h2>
    {saveError && <p className="error" role="alert">Status could not be saved. Tap a status to try again.</p>}
    <div className="quick-options" role="group" aria-labelledby="change-status">
      {QUICK_ORDER_STATUSES.map(status => (
        <button type="button" key={status} aria-pressed={status === order.status}
          disabled={!!saving || offline || status === order.status}
          onClick={() => changeStatus(status)}>
          {status === order.status && <span aria-hidden="true">✓ </span>}
          {label(status)}
        </button>
      ))}
    </div>
  </>;
}

export default function QuickOrderStatus() {
  const id = new URLSearchParams(location.search).get('id');
  return <AuthGate>
    <main className="quick-order">
      {id && !id.includes('/') ? <StatusPanel id={id} /> : <p role="alert">Missing or invalid order ID.</p>}
    </main>
  </AuthGate>;
}
