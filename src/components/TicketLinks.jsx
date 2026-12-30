import React from 'react';
import { ticketUrl } from '../lib/commands';
import OrderActionIcon from './OrderActionIcon';

export default function TicketLinks({ orderId, icons = false }) {
  return <>
    <a className="button secondary" href={ticketUrl(orderId)} target="_blank" rel="noreferrer"
      aria-label={icons ? 'Print' : undefined}>
      {icons ? <OrderActionIcon name="print" /> : 'Print Tickets'}
    </a>
    <a className="button secondary" href={ticketUrl(orderId, true)} target="_blank" rel="noreferrer"
      aria-label={icons ? 'Print Condensed' : undefined}>
      {icons ? <OrderActionIcon name="condensed" /> : 'Print Condensed Tickets'}
    </a>
  </>;
}
