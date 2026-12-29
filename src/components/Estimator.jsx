import React, { useEffect, useState } from 'react';
import Layout from './Layout';
import { FinishingTags, PrintDimensions, PrintOptions, ProofSelect } from './PrintFields';
import { createOrderWithLineItems, getShopSettings, subscribeConfig } from '../lib/data';
import { quotePrintItem } from '../lib/estimator';
import { LINE_ITEM_DEFAULTS } from '../lib/lineItemDefaults';
import { money } from '../lib/money';

function PriceSummary({ quote, laborRate, markup, setMarkup, saving }) {
  const estimate = quote?.estimate;
  return <>
    <h2>Price with markup</h2>
    <div aria-live="polite" aria-atomic="true">
      <strong className="quote-total">{quote ? money(quote.totals.afterMarkup) : '—'}</strong>
      {quote && <span>{money(quote.pricePerItem)} each · {money(quote.pricePerSquareFoot)} / ft²</span>}
    </div>
    <label className="quote-markup">Markup %
      <input type="number" min="0" step="0.01" placeholder="0" value={markup}
        disabled={saving} onChange={event => setMarkup(event.target.value)} />
    </label>
    {Number(markup) < 0
      ? <p className="error" role="alert">Enter a markup of 0% or more.</p>
      : !estimate && <p>Enter the width, height and quantity to see the estimate.</p>}
    {estimate && <>
      <dl className="quote-breakdown">
        <div><dt>Area with bleed</dt><dd>{estimate.totalArea.toFixed(2)} in²</dd></div>
        <div><dt>Machine &amp; materials</dt><dd>{money(estimate.materialAndMachineCost)}</dd></div>
        <div><dt>Production time</dt><dd>{estimate.totalMinutes.toFixed(1)} min</dd></div>
        <div><dt>Labor at {money(laborRate)}/hr</dt><dd>{money(estimate.laborCost)}</dd></div>
        <div><dt>Base cost</dt><dd>{money(quote.totals.subtotal)}</dd></div>
        <div><dt>Markup ({quote.order.markupPct}%)</dt><dd>{money(quote.totals.markup)}</dd></div>
      </dl>
      {estimate.totalCost === 0 && <p className="error">This item totals $0.00. Check the selected options and rates in Production Setup.</p>}
    </>}
    <small className="block">Before discounts, tax and shipping.</small>
  </>;
}

function EstimateForm({ config, laborRate, reset }) {
  const [value, setValue] = useState(LINE_ITEM_DEFAULTS.print);
  const [markup, setMarkup] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const quote = quotePrintItem(value, config, laborRate, markup);

  async function createOrder(event) {
    if (saving || !quote || !event.currentTarget.form.reportValidity()) return;
    setSaving(true);
    setError('');
    try {
      const { id } = await createOrderWithLineItems(quote.order, [quote.item]);
      location.href = `${import.meta.env.BASE_URL}orders/edit/?id=${encodeURIComponent(id)}`;
    } catch {
      setSaving(false);
      setError('Could not create the order. Your estimate is still here. Please try again.');
    }
  }

  return <>
    <div className="page-heading">
      <div><h1>Estimator</h1><p>Quote a print item as you choose its size and production options.</p></div>
      <button className="secondary" type="button" disabled={saving} onClick={reset}>Reset estimate</button>
    </div>
    <form className="quote-layout" onSubmit={event => event.preventDefault()}>
      <fieldset className="card quote-inputs" disabled={saving}>
        <legend>Print item</legend>
        <div className="form-grid">
          <label className="span-2">Item name (optional)
            <input placeholder={quote?.item.name || 'e.g. Window decals'} value={value.name}
              onChange={event => setValue({ ...value, name: event.target.value })} />
          </label>
          <PrintDimensions value={value} setValue={setValue} required />
        </div>
        <h2>Production</h2>
        <div className="form-grid">
          <PrintOptions value={value} setValue={setValue} config={config} />
          <ProofSelect value={value} setValue={setValue} />
        </div>
        <FinishingTags value={value} setValue={setValue} config={config} />
      </fieldset>
      <aside className="card quote-summary">
        <PriceSummary quote={quote} laborRate={laborRate} markup={markup} setMarkup={setMarkup} saving={saving} />
        <button type="button" onClick={createOrder} disabled={!quote || saving}>
          {saving ? 'Creating order…' : 'Create Order'}
        </button>
        <small className="block">Creates an open order with this item. Add customer and delivery details in the order editor.</small>
        {error && <p role="alert" className="error">{error}</p>}
      </aside>
    </form>
  </>;
}

function EstimatorContent() {
  const [config, setConfig] = useState(null);
  const [laborRate, setLaborRate] = useState(null);
  const [loadError, setLoadError] = useState(false);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    const failed = () => setLoadError(true);
    getShopSettings().then(settings => setLaborRate(Number(settings.laborRatePerHour || 75)), failed);
    return subscribeConfig(setConfig, failed);
  }, []);

  if (loadError) return <p className="error" role="alert">Unable to load production rates. Refresh to try again.</p>;
  if (!config || laborRate === null) return <p role="status">Loading production rates…</p>;
  return <EstimateForm key={revision} config={config} laborRate={laborRate} reset={() => setRevision(revision + 1)} />;
}

export default function Estimator() {
  return <Layout><EstimatorContent /></Layout>;
}
