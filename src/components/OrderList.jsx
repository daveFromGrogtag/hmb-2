import React, { useEffect, useMemo, useState } from 'react';
import Layout from './Layout';
import OrderActionIcon from './OrderActionIcon';
import OrderDueDate, { useLocalDay } from './OrderDueDate';
import TicketLinks from './TicketLinks';
import { duplicateOrder, getOrderLineItemCount, saveOrder, subscribeOrders } from '../lib/data';
import { ORDER_STATUSES } from '../lib/constants';
import { formatDueDate } from '../lib/orderCalendar';
import { matchesOrderStatus, OPEN_STATUS_FILTER } from '../lib/orderStatusFilter';
import { money } from '../lib/money';
import { orderCommands } from '../lib/commands';
const base = import.meta.env.BASE_URL;

function OrderItemCount({ orderId, revision }) {
  const [count, setCount] = useState(undefined);

  useEffect(() => {
    let active = true;
    getOrderLineItemCount(orderId).then(
      value => { if (active) setCount(value); },
      () => { if (active) setCount(null); },
    );
    return () => { active = false; };
  }, [orderId, revision]);

  if (count === undefined) return <span aria-label="Loading item count">…</span>;
  if (count === null) return <span aria-label="Item count unavailable" title="Item count unavailable">—</span>;
  return count;
}

export default function OrderList() {
  const today = useLocalDay();
  const [orders, setOrders] = useState([]);
  const [filter, setFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState(OPEN_STATUS_FILTER);
  const [sort, setSort] = useState('due-asc');
  const [savingStatus, setSavingStatus] = useState({});
  const [duplicatingOrderId, setDuplicatingOrderId] = useState(null);
  useEffect(() => subscribeOrders(setOrders), []);

  async function changeStatus(orderId, nextStatus) {
    setSavingStatus(current => ({ ...current, [orderId]: true }));
    try {
      await saveOrder(orderId, { status: nextStatus });
    } catch (error) {
      alert(`Unable to change order status: ${error.message}`);
    } finally {
      setSavingStatus(current => {
        const next = { ...current };
        delete next[orderId];
        return next;
      });
    }
  }

  async function duplicateFromList(order) {
    setDuplicatingOrderId(order.id);
    try {
      const newId = await duplicateOrder(order);
      location.href = `${base}orders/edit/?id=${newId}`;
    } catch (error) {
      setDuplicatingOrderId(null);
      alert(`Unable to duplicate order: ${error.message}`);
    }
  }

  const shown = useMemo(() => {
    const search = filter.toLowerCase();
    const matching = orders.filter(order => {
      return matchesOrderStatus(order.status, statusFilter) &&
        (!search || formatDueDate(order.dueDate).includes(search) || JSON.stringify(order).toLowerCase().includes(search));
    });
    return matching.sort((a,b) => {
      if (sort === 'order-asc') return (a.orderNumber||0)-(b.orderNumber||0);
      if (sort === 'due-asc') return String(a.dueDate||'9999').localeCompare(String(b.dueDate||'9999'));
      if (sort === 'total-desc') return Number(b.grandTotal||0)-Number(a.grandTotal||0);
      return (b.orderNumber||0)-(a.orderNumber||0);
    });
  }, [orders, filter, statusFilter, sort]);

  const commands = orderCommands({ orders: shown, duplicate: duplicatingOrderId ? null : duplicateFromList });
  return <Layout commands={commands}><div className="page-heading"><div><h1>Orders</h1><p>{shown.length} shown / {orders.length} total</p></div>
    <div className="actions">
      <a className="button secondary" href={`${base}orders/calendar/`}>Calendar</a>
      <a className="button" href={`${base}orders/new/`}>New Order</a>
    </div>
  </div>
    <div className="toolbar">
      <input placeholder="Filter orders…" value={filter} onChange={event => setFilter(event.target.value)} />
      <select aria-label="Filter by status" value={statusFilter} onChange={event => setStatusFilter(event.target.value)}>
        <option value={OPEN_STATUS_FILTER}>Open Statuses</option>
        <option value="">All statuses</option>
        {ORDER_STATUSES.map(status => <option key={status} value={status}>{status}</option>)}
      </select>
      <select value={sort} onChange={event => setSort(event.target.value)}>
        <option value="order-desc">Newest order</option>
        <option value="order-asc">Oldest order</option>
        <option value="due-asc">Due date</option>
        <option value="total-desc">Highest total</option>
      </select>
    </div>
    <div className="table-wrap">
      <table>
        <thead>
          <tr><th>Order</th><th>Customer</th><th>Job Name</th><th>Due Date</th><th>Items</th><th>Price</th><th>Status</th><th>Actions</th></tr>
        </thead>
        <tbody>
          {shown.map(order => (
            <tr key={order.id}>
              <td>#{order.orderNumber}</td>
              <td>{order.billing?.company || order.billing?.contact || '—'}</td>
              <td>{order.clientReference1 || '—'}</td>
              <td><OrderDueDate order={order} today={today} /></td>
              <td><OrderItemCount orderId={order.id} revision={order.updatedAt?.valueOf()} /></td>
              <td>{money(order.grandTotal)}</td>
              <td>
                <select
                  value={order.status}
                  disabled={savingStatus[order.id]}
                  aria-label={`Status for order ${order.orderNumber}`}
                  onChange={event => changeStatus(order.id, event.target.value)}
                >
                  {ORDER_STATUSES.map(status => <option key={status}>{status}</option>)}
                </select>
              </td>
              <td>
                <div className="order-actions" role="group" aria-label={`Actions for order ${order.orderNumber}`}>
                  <a className="button secondary" aria-label="Edit" href={`${base}orders/edit/?id=${encodeURIComponent(order.id)}`}>
                    <OrderActionIcon name="edit" />
                  </a>
                  <TicketLinks orderId={order.id} icons />
                  <button
                    type="button"
                    className="secondary"
                    aria-label={duplicatingOrderId === order.id ? 'Duplicating…' : 'Duplicate'}
                    disabled={duplicatingOrderId !== null}
                    onClick={() => duplicateFromList(order)}
                  >
                    <OrderActionIcon name={duplicatingOrderId === order.id ? 'pending' : 'duplicate'} />
                  </button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  </Layout>;
}
