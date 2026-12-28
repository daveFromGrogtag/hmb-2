import React, { useEffect, useState } from 'react';
import Layout from './Layout';
import LineItemThumbnail from './LineItemThumbnail';
import { OPEN_LINE_ITEM_STATUSES } from '../lib/constants';
import { subscribeOrdersWithLineItems } from '../lib/data';

const base = import.meta.env.BASE_URL;
const excludedOrderStatuses = new Set(['shipped', 'cancelled', 'closed']);

export default function OpenLineItemList() {
  return <Layout><OpenLineItems /></Layout>;
}

function OpenLineItems() {
  const [groups, setGroups] = useState(null);
  const [loadError, setLoadError] = useState(false);

  useEffect(() => subscribeOrdersWithLineItems(
    setGroups,
    () => setLoadError(true),
    order => !excludedOrderStatuses.has(order.status),
  ), []);

  const rows = (groups ?? []).flatMap(({ order, items }) => (
    items
      .filter(item => OPEN_LINE_ITEM_STATUSES.has(item.status))
      .map(item => ({ order, item }))
  )).sort((a, b) => (
    (a.order.dueDate || '9999').localeCompare(b.order.dueDate || '9999')
    || (b.order.orderNumber || 0) - (a.order.orderNumber || 0)
  ));
  const incomplete = groups?.some(group => group.failed);

  return (
    <>
      <div className="page-heading">
        <div>
          <h1>Orders by Line Item</h1>
          {groups && <p>{rows.length} open line {rows.length === 1 ? 'item' : 'items'}</p>}
        </div>
      </div>
      {loadError && <p className="error" role="alert">Unable to load orders. Reload the page to try again.</p>}
      {incomplete && <p className="error" role="alert">Some line items could not be loaded. Reload the page to try again.</p>}
      {!groups && !loadError && <p>Loading line items…</p>}
      {groups && !rows.length && !incomplete && !loadError && <p>No open line items.</p>}
      {rows.length > 0 && (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Line Item</th><th>Type</th><th>Item Status</th><th>Quantity / Hours</th>
                <th>Order</th><th>Order Status</th><th>Customer</th><th>Due</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ order, item }) => (
                <tr key={`${order.id}/${item.id}`}>
                  <td>
                    <div className="line-item-display">
                      <LineItemThumbnail src={item.thumbnail} />
                      <div><strong>{item.name}</strong>{item.description && <small className="block">{item.description}</small>}</div>
                    </div>
                  </td>
                  <td>{item.type}</td>
                  <td><span className="status">{item.status}</span></td>
                  <td>{item.type === 'service' && item.hours != null ? `${item.hours} hr` : item.quantity ?? '—'}</td>
                  <td><a href={`${base}orders/edit/?id=${encodeURIComponent(order.id)}`}>#{order.orderNumber}</a></td>
                  <td>{order.status || '—'}</td>
                  <td>{order.billing?.company || order.billing?.contact || '—'}</td>
                  <td>{order.dueDate || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
