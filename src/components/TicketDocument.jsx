import React from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { money } from '../lib/money';
import { formatPrintSquareFeet } from '../lib/estimator';
import { formatPhone, formatPostalCode } from '../lib/addressFormat';
import { formatDueDate } from '../lib/orderCalendar';
import LineItemThumbnail from './LineItemThumbnail';

function printSize(item) {
  return item.width || item.height ? `${item.width || '—'} × ${item.height || '—'} in` : '—';
}

function approverDetails(contact) {
  return [contact?.name, formatPhone(contact?.phone), contact?.email].filter(Boolean).join(' · ');
}

function TicketFields({ fields, columns = false }) {
  return <dl className={columns ? 'ticket-fields columns' : 'ticket-fields'}>
    {fields.map(([label, value]) => (
      <div key={label}><dt>{label}</dt><dd>{value === '' || value == null ? '—' : value}</dd></div>
    ))}
  </dl>;
}

function OrderCover({ order, items, statusUrl }) {
  const instructions = [
    ['Packaging and handling', order.packagingNotes],
    ['Order notes', order.notes],
    ['Shop notes', order.shopNotes],
  ].filter(([, value]) => value);

  return <section className="order-cover page">
    <header>
      <div>
        <div className="ticket-label">Job Ticket · Order Cover</div>
        <h1>Order #{order.orderNumber}</h1>
        {order.clientReference1 && <h2>{order.clientReference1}</h2>}
      </div>
      <div className="cover-due">
        <div className="ticket-label">Due date</div>
        <strong>{formatDueDate(order.dueDate)}</strong>
        <div>Status: {order.status || '—'}</div>
      </div>
      <a className="cover-status-link" href={statusUrl} aria-label={`Update status for order ${order.orderNumber}`}>
        <QRCodeSVG value={statusUrl} size={120} level="M" marginSize={4} aria-hidden="true" />
        Scan to update status
      </a>
    </header>
    <div className="address-pair">
      <div><h3>Bill To</h3><Address a={order.billing} includeContact /></div>
      <div><h3>Ship To</h3><Address a={order.shipping} includeContact /></div>
    </div>
    <h3>Order Details</h3>
    <TicketFields columns fields={[
      ['Client reference', order.clientReference2], ['FOB', order.fob],
      ['Shipping method', order.shippingMethod], ['Tracking number', order.trackingNumber],
    ]} />
    <TicketFields fields={[['Approver', approverDetails(order.approverContact)]]} />
    <h3>Line Items ({items.length})</h3>
    <table>
      <thead>
        <tr>
          <th>#</th><th>Item · Order #{order.orderNumber}</th><th>Type</th>
          <th>Size / SKU</th><th>Qty / Hours</th><th>Total sq ft</th><th>Status</th>
        </tr>
      </thead>
      <tbody>
        {items.map((item, index) => (
          <tr key={item.id}>
            <td>{index + 1}</td>
            <td>{item.name}</td>
            <td>{item.type}</td>
            <td>{item.type === 'print' ? printSize(item) : item.sku || '—'}</td>
            <td>{item.type === 'service' ? `${item.hours ?? '—'} hr` : item.quantity ?? '—'}</td>
            <td>{formatPrintSquareFeet(item)}</td>
            <td>{item.status || '—'}</td>
          </tr>
        ))}
        {!items.length && <tr><td colSpan={7}>No line items</td></tr>}
      </tbody>
    </table>
    {instructions.length > 0 && <>
      <h3>Order Instructions</h3>
      <TicketFields fields={instructions} />
    </>}
  </section>;
}

function ProductionSpecs({ item, names, approver }) {
  const finishing = [
    ...(item.finishingTagIds || []).map(id => names[id]),
    ...(item.customFinishingTags || []),
  ].filter(Boolean).join(', ');

  return <>
    <h3>Print and Media Specs</h3>
    <TicketFields columns fields={[
      ['Size', `${printSize(item)} · ${item.bleed || 0} in bleed`], ['Quantity', item.quantity],
      ['Total sq ft', formatPrintSquareFeet(item)], ['Press', names[item.pressId] || 'None'],
      ['Print mode', names[item.printModeId] || 'None'], ['Print quality', names[item.printQualityId] || 'None'],
      ['Substrate', names[item.substrateId] || 'None'], ['Laminate', names[item.laminateId] || 'None'],
    ]} />
    <h3>Finishing and Hardware</h3>
    <TicketFields fields={[
      ['Cutter', names[item.cutterId] || 'None'], ['Finishing tags', finishing || 'None'],
    ]} />
    <h3>Proofing</h3>
    <TicketFields fields={[['Proof type', item.proof], ['Approver', approverDetails(approver)]]} />
  </>;
}

function JobTicket({ order, item, index, count, names, condensed }) {
  return <section className={condensed ? 'ticket' : 'ticket page'}>
    <header>
      <div>
        <h1>Job Ticket · Order #{order.orderNumber} · Line {index + 1} of {count}</h1>
        <h2>{item.name}</h2>
        <div>
          <strong>Due {formatDueDate(order.dueDate)}</strong> · Order status: {order.status || '—'} · Type: {item.type} · Line status: {item.status || '—'}
        </div>
        {item.description && <p>{item.description}</p>}
      </div>
      <LineItemThumbnail src={item.thumbnail} alt={item.name} />
    </header>
    {item.type === 'print' && <ProductionSpecs item={item} names={names} approver={order.approverContact} />}
    {item.type === 'fulfillment' && <>
      <h3>Fulfillment Details</h3>
      <TicketFields fields={[['SKU', item.sku], ['Quantity', item.quantity], ['Location', item.location]]} />
    </>}
    {item.type === 'service' && <>
      <h3>Service Details</h3>
      <TicketFields fields={[['Hours', item.hours], ['Hourly cost', money(item.hourlyCost)]]} />
    </>}
    <h3>Notes</h3>
    <TicketFields fields={[['Item notes', item.notes], ['Shop notes', item.shopNotes]]} />
  </section>;
}

function Address({ a = {}, includeContact = false }) {
  const region = [a.state, formatPostalCode(a.postalCode, a.country)].filter(Boolean).join(' ');
  const lines = [
    a.company, a.contact, a.address1, a.address2,
    [a.city, region].filter(Boolean).join(', '), a.country,
    includeContact && formatPhone(a.phone), includeContact && a.email,
  ].filter(Boolean);
  return <p className="ticket-address">{lines.join('\n') || '—'}</p>;
}

function PackingSlip({ order, items }) {
  return <section className="packing page">
    <header>
      <h1>Packing Slip — Order #{order.orderNumber}</h1>
      <div>Due {order.dueDate || '—'}</div>
    </header>
    <div className="address-pair">
      <div><h3>Bill To</h3><Address a={order.billing} /></div>
      <div><h3>Ship To</h3><Address a={order.shipping} /></div>
    </div>
    <table>
      <thead><tr><th>Item</th><th>SKU / Type</th><th>Qty</th></tr></thead>
      <tbody>{items.map(item => (
        <tr key={item.id}>
          <td>{item.name}</td><td>{item.sku || item.type}</td>
          <td>{item.type === 'service' ? item.hours : item.quantity}</td>
        </tr>
      ))}</tbody>
    </table>
    <div className="packing-confirmation">
      <p><strong>Order #{order.orderNumber}</strong> · Shipping: {order.shippingMethod || '—'} {order.trackingNumber ? ` · Tracking: ${order.trackingNumber}` : ''}</p>
      <div className="signature"><span>Received by / Signature</span><span>Date</span></div>
    </div>
  </section>;
}

export default function TicketDocument({ order, items, config, condensed, statusUrl }) {
  const names = Object.fromEntries(config.map(option => [option.id, option.name]));
  const tickets = items.map((item, index) => (
    <JobTicket key={item.id} order={order} item={item} index={index} count={items.length}
      names={names} condensed={condensed} />
  ));
  return <main className="print-root">
    <OrderCover order={order} items={items} statusUrl={statusUrl} />
    {condensed && tickets.length > 0 ? <div className="condensed page">{tickets}</div> : tickets}
    <PackingSlip order={order} items={items} />
  </main>;
}
