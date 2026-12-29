import React from 'react';
import { money } from '../lib/money';
import { formatPostalCode } from '../lib/addressFormat';
import LineItemThumbnail from './LineItemThumbnail';

function ticketFields(item, names) {
  const fields = [['Type', item.type], ['Status', item.status]];
  if (item.type === 'print') {
    const finishing = [
      ...(item.finishingTagIds || []).map(id => names[id]),
      ...(item.customFinishingTags || []),
    ].filter(Boolean).join(', ');
    fields.push(
      ['Size', <>{item.width} × {item.height} in · bleed {item.bleed || 0} in</>],
      ['Quantity', item.quantity],
      ['Press', names[item.pressId] || 'None'],
      ['Print Mode', names[item.printModeId] || 'None'],
      ['Print Quality', names[item.printQualityId] || 'None'],
      ['Substrate', names[item.substrateId] || 'None'],
      ['Laminate', names[item.laminateId] || 'None'],
      ['Cutter', names[item.cutterId] || 'None'],
      ['Proof', item.proof || '—'],
      ['Finishing', finishing || 'None'],
    );
  } else if (item.type === 'fulfillment') {
    fields.push(['SKU', item.sku], ['Quantity', item.quantity], ['Location', item.location || '—']);
  } else if (item.type === 'service') {
    fields.push(['Hours', item.hours], ['Hourly Cost', money(item.hourlyCost)]);
  }
  return fields;
}

function JobTicket({ order, item, index, count, names, condensed }) {
  return <section className={condensed ? 'ticket' : 'ticket page'}>
    <header>
      <div>
        <h1>Job Ticket — Order #{order.orderNumber}</h1>
        <div><strong>Line {index + 1} of {count}</strong> · Due {order.dueDate || '—'} · Order status: {order.status}</div>
        <h2>{item.name}</h2>
        {item.description && <p>{item.description}</p>}
      </div>
      <LineItemThumbnail src={item.thumbnail} alt={item.name} />
    </header>
    <dl className="ticket-grid">
      {ticketFields(item, names).map(([label, value]) => (
        <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
      ))}
      <div className="ticket-note"><dt>Notes</dt><dd>{item.notes || '—'}</dd></div>
      <div className="ticket-note"><dt>SHOP NOTES</dt><dd>{item.shopNotes || '—'}</dd></div>
    </dl>
  </section>;
}

function Address({ a = {} }) {
  return <p>
    {a.company && <>{a.company}<br /></>}
    {a.contact && <>{a.contact}<br /></>}
    {a.address1}<br />
    {a.address2 && <>{a.address2}<br /></>}
    {a.city}, {a.state} {formatPostalCode(a.postalCode, a.country)}<br />{a.country}
  </p>;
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
    <p><strong>Shipping:</strong> {order.shippingMethod || '—'} {order.trackingNumber ? ` · Tracking: ${order.trackingNumber}` : ''}</p>
    <div className="signature"><span>Received by / Signature</span><span>Date</span></div>
  </section>;
}

export default function TicketDocument({ order, items, config, condensed }) {
  const names = Object.fromEntries(config.map(option => [option.id, option.name]));
  const tickets = items.map((item, index) => (
    <JobTicket key={item.id} order={order} item={item} index={index} count={items.length}
      names={names} condensed={condensed} />
  ));
  return <main className="print-root">
    {condensed && tickets.length > 0 ? <div className="condensed page">{tickets}</div> : tickets}
    <PackingSlip order={order} items={items} />
  </main>;
}
