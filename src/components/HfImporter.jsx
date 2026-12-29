import React, { useEffect, useState } from 'react';
import Layout from './Layout';
import LineItemThumbnail from './LineItemThumbnail';
import { createUniqueOrderWithLineItems, MAX_UNIQUE_ORDER_ITEMS, subscribeConfig, subscribeCustomers } from '../lib/data';
import { HF_CUSTOMER, HF_ITEMS, HF_PRODUCTION, hfSetup, makeHfOrder, parseHfCsv } from '../lib/hfImport';
import { money } from '../lib/money';

const base = import.meta.env.BASE_URL;

export default function HfImporter() {
  const [customers, setCustomers] = useState(null);
  const [config, setConfig] = useState(null);
  const [loadError, setLoadError] = useState(false);
  const [groups, setGroups] = useState([]);
  const [selected, setSelected] = useState(new Set());
  const [results, setResults] = useState({});
  const [reading, setReading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const failed = () => setLoadError(true);
    const stopCustomers = subscribeCustomers(setCustomers, failed);
    const stopConfig = subscribeConfig(setConfig, failed);
    return () => { stopCustomers(); stopConfig(); };
  }, []);

  const setup = customers && config && !loadError ? hfSetup(customers, config) : null;
  const pending = groups.filter(group => selected.has(group.id) && !results[group.id]);
  const ready = setup && !setup.errors.length && pending.length > 0 && !saving;

  async function chooseFile(event) {
    const [file] = event.target.files;
    event.target.value = '';
    if (!file) return;
    setReading(true);
    setGroups([]);
    setResults({});
    setError('');
    try {
      const parsed = parseHfCsv(await file.text());
      const oversized = parsed.find(group => group.items.length > MAX_UNIQUE_ORDER_ITEMS);
      if (oversized) throw new Error(`Order ${oversized.jobName} exceeds the ${MAX_UNIQUE_ORDER_ITEMS}-item limit per order.`);
      setGroups(parsed);
      setSelected(new Set(parsed.map(group => group.id)));
    } catch (err) {
      setError(err.message || 'Unable to read this CSV.');
    } finally {
      setReading(false);
    }
  }

  function toggle(id) {
    setSelected(current => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function createOrders() {
    if (!ready) return;
    setSaving(true);
    setError('');
    try {
      for (const group of pending) {
        const { order, items } = makeHfOrder(group, setup);
        const result = await createUniqueOrderWithLineItems(group.id, items, () => order);
        setResults(current => ({ ...current, [group.id]: result }));
      }
    } catch (err) {
      setError(`Could not finish importing. ${err.message} Retry to continue with the remaining orders.`);
    } finally {
      setSaving(false);
    }
  }

  return <Layout>
    <div className="page-heading">
      <div>
        <h1>HF Importer</h1>
        <p>Upload a Shopify CSV and review the orders before creating them.</p>
      </div>
    </div>
    <section className="card po-upload">
      <label>Shopify orders CSV
        <input type="file" accept=".csv,text/csv" disabled={reading || saving} onChange={chooseFile} />
      </label>
      <dl className="po-facts">
        <div className="wide"><dt>Bill to</dt><dd>{HF_CUSTOMER}</dd></div>
        {HF_ITEMS.map(({ name, size, costPer }) => (
          <div key={name}><dt>{name} · {size} × {size} in</dt><dd>{money(costPer)} each</dd></div>
        ))}
        <div className="wide"><dt>Press, mode and quality</dt>
          <dd>{HF_PRODUCTION.press} · {HF_PRODUCTION.printMode} · {HF_PRODUCTION.printQuality}</dd></div>
        <div className="wide"><dt>Cutter and substrate</dt><dd>{HF_PRODUCTION.cutter} · {HF_PRODUCTION.substrate}</dd></div>
      </dl>
      <small className="block">CSV prices are ignored. Shipping and due dates are left blank. Previously imported HF orders are skipped.</small>
      {loadError ? <p className="error" role="alert">Unable to load customers or production settings. Reload to retry.</p>
        : !setup ? <p role="status">Loading billing and production settings…</p>
        : setup.errors.length > 0 && <div role="alert">
          <ul className="error">{setup.errors.map(message => <li key={message}>{message}</li>)}</ul>
          Check <a href={`${base}customers/`}>Customers</a> and <a href={`${base}settings/`}>Production Setup</a> before creating orders.
        </div>}
      {reading && <p role="status">Reading orders…</p>}
      {error && <p role="alert" className="error">{error}</p>}
    </section>

    {groups.length > 0 && <>
      <div className="section-heading po-review-heading">
        <div>
          <h2>Review orders</h2>
          <p className="block" aria-live="polite">{pending.length} of {groups.length} selected · {groups.reduce((sum, group) => sum + group.items.length, 0)} line items in file</p>
        </div>
        <button type="button" disabled={!ready} onClick={createOrders}>
          {saving ? 'Creating orders…' : `Create ${pending.length} Order${pending.length === 1 ? '' : 's'}`}
        </button>
      </div>
      {groups.map(group => {
        const result = results[group.id];
        return <section className="card po-preview" key={group.id}>
          <label className="po-select">
            <input type="checkbox" checked={selected.has(group.id) && !result}
              disabled={saving || !!result} onChange={() => toggle(group.id)} />
            Job Name {group.jobName}
          </label>
          {result && <p role="status">
            {result.alreadyExists ? 'Already imported as ' : 'Created '}
            <a href={`${base}orders/edit/?id=${encodeURIComponent(result.id)}`}>Order #{result.orderNumber}</a>
          </p>}
          {group.notes && <details className="hf-notes">
            <summary>Order notes</summary>
            <p className="pre-wrap">{group.notes}</p>
          </details>}
          <div className="table-wrap">
            <table>
              <thead><tr><th>Item</th><th>Description</th><th>Size (in)</th><th>Quantity</th><th>Unit price</th><th>Line total</th></tr></thead>
              <tbody>{group.items.map((item, index) => (
                <tr key={index}>
                  <td><div className="line-item-display">
                    <LineItemThumbnail src={item.thumbnail} />
                    <div>{item.name}{!item.thumbnail && <small className="block">No thumbnail</small>}</div>
                  </div></td>
                  <td>{item.description}</td>
                  <td>{item.width} × {item.height}</td>
                  <td>{item.quantity}</td>
                  <td>{money(item.costPer)}</td>
                  <td>{money(item.totalCost)}</td>
                </tr>
              ))}</tbody>
              <tfoot><tr><th colSpan="5">Order total</th><td>{money(group.items.reduce((sum, item) => sum + item.totalCost, 0))}</td></tr></tfoot>
            </table>
          </div>
        </section>;
      })}
    </>}
  </Layout>;
}
