import React, { useEffect, useState } from 'react';
import AuthGate from './AuthGate';
import TicketDocument from './TicketDocument';
import CommandMenu from './CommandMenu';
import { quickStatusUrl, ticketUrl } from '../lib/commands';
import { getOrder, subscribeConfig, subscribeLineItems } from '../lib/data';

function PrintPreview() {
  const params = new URLSearchParams(location.search);
  const id = params.get('id');
  const condensed = params.get('layout') === 'condensed';
  const [order, setOrder] = useState(null);
  const [items, setItems] = useState(null);
  const [config, setConfig] = useState(null);
  const [error, setError] = useState('');
  const [printing, setPrinting] = useState(false);

  useEffect(() => {
    if (!id) return;
    const failed = () => setError('Unable to load the job tickets. Refresh to try again.');
    getOrder(id).then(value => value ? setOrder(value) : setError('Order not found.'), failed);
    const stopItems = subscribeLineItems(id, setItems, failed);
    const stopConfig = subscribeConfig(setConfig, failed);
    return () => { stopItems(); stopConfig(); };
  }, [id]);

  async function print() {
    setPrinting(true);
    try {
      const images = Array.from(document.querySelectorAll('.ticket img'));
      await Promise.allSettled(images.map(image => image.decode()));
      window.print();
    } finally {
      setPrinting(false);
    }
  }

  if (!id || error) return <p role="alert">{error || 'Missing order ID.'}</p>;
  if (!order || !items || !config) return <p>Loading job tickets…</p>;
  return <>
    <div className="print-controls no-print">
      <CommandMenu commands={printing ? [] : [{ label: condensed ? 'Print Condensed Tickets' : 'Print Tickets', run: print }]} />
      <a className="button secondary" href={ticketUrl(id, !condensed)}>
        {condensed ? 'View Full Tickets' : 'View Condensed Tickets'}
      </a>
      <button onClick={print} disabled={printing}>
        {printing ? 'Preparing…' : condensed ? 'Print Condensed Tickets' : 'Print Tickets'}
      </button>
    </div>
    <TicketDocument order={order} items={items} config={config} condensed={condensed}
      statusUrl={quickStatusUrl(id, location.origin)} />
  </>;
}

export default function PrintOrder() {
  return <AuthGate><PrintPreview /></AuthGate>;
}
