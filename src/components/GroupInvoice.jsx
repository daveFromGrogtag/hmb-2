import React, { useEffect, useState } from 'react';
import Layout from './Layout';
import { closeInvoicedOrders, getShippedOrdersForInvoice, subscribeCustomers } from '../lib/data';
import { downloadInvoice, invoiceLine, invoiceTotals } from '../lib/invoice';
import { money } from '../lib/money';
import { formatPostalCode } from '../lib/addressFormat';

export default function GroupInvoice() {
  return <Layout><InvoicePage /></Layout>;
}

function InvoicePage() {
  const [customers, setCustomers] = useState(null);
  const [customerId, setCustomerId] = useState(() => new URLSearchParams(location.search).get('customerId') || '');
  const [loadError, setLoadError] = useState(false);
  const [closing, setClosing] = useState(false);
  const [revision, setRevision] = useState(0);
  const customer = customers?.find(entry => entry.id === customerId);

  useEffect(() => subscribeCustomers(setCustomers, () => setLoadError(true)), []);

  function chooseCustomer(id) {
    setCustomerId(id);
    const url = new URL(location.href);
    if (id) url.searchParams.set('customerId', id);
    else url.searchParams.delete('customerId');
    history.replaceState(null, '', url);
  }

  return (
    <div className="invoice-page">
      <div className="page-heading no-print">
        <div>
          <h1>Group Invoice</h1>
          <p>Choose a customer, then check the shipped orders to include.</p>
        </div>
      </div>
      {loadError ? <p className="error" role="alert">Unable to load customers. Reload the page to try again.</p> : (
        <>
          <div className="card invoice-picker no-print">
            <label>Customer
              <select value={customer?.id || ''} disabled={!customers?.length || closing}
                onChange={event => chooseCustomer(event.target.value)}>
                <option value="">{!customers ? 'Loading customers…' : customers.length ? 'Choose a customer' : 'No customers found'}</option>
                {customers?.map(entry => <option key={entry.id} value={entry.id}>{entry.name}</option>)}
              </select>
            </label>
            {customer && <button className="secondary" disabled={closing} onClick={() => setRevision(revision + 1)}>Refresh orders</button>}
          </div>
          {customer && <CustomerInvoice key={`${customer.id}:${revision}`} customer={customer} closing={closing} setClosing={setClosing} />}
        </>
      )}
    </div>
  );
}

function CustomerInvoice({ customer, closing, setClosing }) {
  const [groups, setGroups] = useState(null);
  const [selected, setSelected] = useState(new Set());
  const [error, setError] = useState('');
  const [completed, setCompleted] = useState(null);
  const [date] = useState(() => new Date().toLocaleDateString('sv-SE'));

  useEffect(() => {
    let active = true;
    getShippedOrdersForInvoice(customer.id).then(result => {
      if (!active) return;
      setSelected(new Set(result.map(group => group.order.id)));
      setGroups(result);
    }).catch(() => {
      if (active) setError('Unable to load all shipped orders and line items. Refresh orders to try again.');
    });
    return () => { active = false; };
  }, [customer.id]);

  if (!groups) return error ? <p className="error" role="alert">{error}</p> : <p>Loading shipped orders and line items…</p>;
  if (!groups.length) return <p>No shipped orders for {customer.name}.</p>;

  const included = groups.filter(({ order }) => selected.has(order.id));
  const invoice = completed || { customer, date, groups: included, totals: invoiceTotals(included) };
  const count = included.length;
  const orderCount = `${count} ${count === 1 ? 'order' : 'orders'}`;

  function toggle(id) {
    const next = new Set(selected);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelected(next);
  }

  async function closeOrders() {
    if (closing || completed || !count) return;
    if (!window.confirm(`Have you invoiced ${customer.name} for ${money(invoice.totals.grandTotal)}?\n\nMark the ${orderCount} on this invoice as closed?`)) return;
    setClosing(true);
    setError('');
    try {
      await closeInvoicedOrders(customer.id, included.map(group => group.order));
      setCompleted(invoice);
    } catch (err) {
      setError(err.code ? 'Unable to close orders. Refresh orders to check their status and try again.' : err.message);
    } finally {
      setClosing(false);
    }
  }

  return (
    <>
      {completed ? (
        <p className="no-print" role="status">Closed {orderCount}. You can still print or download this invoice. Refresh orders to start another.</p>
      ) : (
        <section className="card no-print">
          <div className="section-heading">
            <h2>Shipped orders</h2>
            <button className="link-button" disabled={closing} onClick={() =>
              setSelected(count === groups.length ? new Set() : new Set(groups.map(group => group.order.id)))
            }>{count === groups.length ? 'Clear all' : 'Select all'}</button>
          </div>
          <div className="table-wrap">
            <table>
              <thead><tr><th>Include</th><th>Job Name / Client Reference</th><th>Tracking</th><th>Items</th><th>Total</th></tr></thead>
              <tbody>
                {groups.map(({ order, items, totals }) => (
                  <tr key={order.id}>
                    <td><label className="invoice-check">
                      <input type="checkbox" checked={selected.has(order.id)} disabled={closing} onChange={() => toggle(order.id)} />
                      #{order.orderNumber}
                    </label></td>
                    <td>{references(order) || '—'}</td>
                    <td>{order.trackingNumber || '—'}</td>
                    <td>{items.length}</td>
                    <td>{money(totals.grandTotal)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
      <div className="invoice-actions section-heading no-print">
        <strong aria-live="polite">{orderCount} · {money(invoice.totals.grandTotal)}</strong>
        <div className="actions">
          <button disabled={!count || closing} onClick={() => window.print()}>Print invoice</button>
          <button className="secondary" disabled={!count || closing} onClick={() => downloadInvoice(invoice)}>Download CSV</button>
          {!completed && <button className="secondary" disabled={!count || closing} onClick={closeOrders}>
            {closing ? 'Closing…' : 'Mark selected as closed'}
          </button>}
        </div>
      </div>
      {error && <p className="error no-print" role="alert">{error}</p>}
      {count ? <InvoicePreview invoice={invoice} /> : <p>Select at least one order to create an invoice.</p>}
    </>
  );
}

function references(order) {
  return [order.clientReference1, order.clientReference2].filter(Boolean).join(' · ');
}

function InvoicePreview({ invoice }) {
  const { customer, date, groups, totals } = invoice;
  const address = customer.address || {};
  const locality = [address.city, [address.state, formatPostalCode(address.postalCode, address.country)].filter(Boolean).join(' ')].filter(Boolean).join(', ');
  return (
    <article className="card invoice">
      <header className="section-heading">
        <h2>HMB · Invoice</h2>
        <time dateTime={date}>{date}</time>
      </header>
      <address className="customer-address">
        <strong>Bill to {customer.name}</strong>
        <div>{customer.contact || address.contact}</div>
        <div>{address.address1}</div>
        <div>{address.address2}</div>
        <div>{[locality, locality && address.country].filter(Boolean).join(', ')}</div>
        <div>{customer.email || address.email}</div>
      </address>
      {groups.map(group => <InvoiceOrder key={group.order.id} group={group} />)}
      <div className="totals">
        <div><span>Subtotal</span><strong>{money(totals.subtotal)}</strong></div>
        <div><span>Markup</span><strong>{money(totals.markup)}</strong></div>
        <div><span>Discount</span><strong>{money(-totals.discount || 0)}</strong></div>
        <div><span>Tax</span><strong>{money(totals.tax)}</strong></div>
        {totals.adjustment != null && <div><span>Infigo adjustment</span><strong>{money(totals.adjustment)}</strong></div>}
        <div><span>Shipping</span><strong>{money(totals.shipping)}</strong></div>
        <div className="grand"><strong>Invoice total</strong><strong>{money(totals.grandTotal)}</strong></div>
      </div>
    </article>
  );
}

function InvoiceOrder({ group }) {
  const { order, items, totals } = group;
  const shipping = [order.shippingMethod, order.trackingNumber].filter(Boolean).join(' · ');
  return (
    <section className="invoice-order">
      <header>
        <h3>Order #{order.orderNumber} {references(order) && <small>· {references(order)}</small>}</h3>
        {shipping && <small>{shipping}</small>}
      </header>
      <div className="table-wrap">
        <table aria-label={`Order #${order.orderNumber} line items`}>
          <thead><tr><th>Item</th><th>Qty / Hours</th><th>Rate</th><th>Taxable</th><th>Amount</th></tr></thead>
          <tbody>
            {items.map(item => {
              const { quantity, unit, rate, size } = invoiceLine(item);
              return (
                <tr key={item.id}>
                  <td>
                    <strong>{item.name}</strong>
                    <small className="block">{[item.type, item.sku, size].filter(Boolean).join(' · ')}</small>
                    {item.description && <span className="block pre-wrap">{item.description}</span>}
                  </td>
                  <td>{quantity} {unit}</td><td>{money(rate)}</td>
                  <td>{item.taxable ? 'Yes' : 'No'}</td><td>{money(item.totalCost)}</td>
                </tr>
              );
            })}
            {!items.length && <tr><td colSpan="5">No line items</td></tr>}
          </tbody>
        </table>
      </div>
      <div className="invoice-order-total">
        <span>Subtotal {money(totals.subtotal)}</span>
        {totals.markup !== 0 && <span>Markup {money(totals.markup)}</span>}
        {totals.discount !== 0 && <span>Discount {money(-totals.discount)}</span>}
        {totals.tax !== 0 && <span>Tax {money(totals.tax)}</span>}
        {!!totals.adjustment && <span>Infigo adjustment {money(totals.adjustment)}</span>}
        {totals.shipping !== 0 && <span>Shipping {money(totals.shipping)}</span>}
        <strong>Order total {money(totals.grandTotal)}</strong>
      </div>
    </section>
  );
}
