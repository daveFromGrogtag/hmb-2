import React from 'react';

export function ticketUrl(id, condensed = false) {
  return `${import.meta.env.BASE_URL}print/order/?id=${encodeURIComponent(id)}${condensed ? '&layout=condensed' : ''}`;
}

export default function TicketLinks({ orderId, small = false }) {
  const className = small ? 'button secondary small' : 'button secondary';
  return <>
    <a className={className} href={ticketUrl(orderId)} target="_blank" rel="noreferrer">
      {small ? 'Print' : 'Print Tickets'}
    </a>{' '}
    <a className={className} href={ticketUrl(orderId, true)} target="_blank" rel="noreferrer">
      {small ? 'Print Condensed' : 'Print Condensed Tickets'}
    </a>
  </>;
}
