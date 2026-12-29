import React, { useEffect, useMemo, useState } from 'react';
import Layout from './Layout';
import { purchaseOrderBilling } from '../lib/customerAddress';
import { createOrderWithLineItems, subscribeCustomers, subscribeOrders } from '../lib/data';
import { money } from '../lib/money';
import { formatPostalCode } from '../lib/addressFormat';
import { MAX_PO_PDF_FILES, readPurchaseOrderPdf } from '../lib/poPdf';

const base = import.meta.env.BASE_URL;

function addressText(address) {
  const locality = [address.city, [address.state, formatPostalCode(address.postalCode, address.country)].filter(Boolean).join(' ')].filter(Boolean).join(', ');
  return [address.company, address.address1, address.address2, locality].filter(Boolean).join(' · ');
}

export default function PurchaseOrderImport() {
  const [existingOrders, setExistingOrders] = useState([]);
  const [customers, setCustomers] = useState(null);
  const [customerError, setCustomerError] = useState(false);
  const [preview, setPreview] = useState([]);
  const [selected, setSelected] = useState(new Set());
  const [reading, setReading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [results, setResults] = useState([]);

  useEffect(() => {
    const stopOrders = subscribeOrders(setExistingOrders, () => {});
    const stopCustomers = subscribeCustomers(setCustomers, () => setCustomerError(true));
    return () => { stopOrders(); stopCustomers(); };
  }, []);

  const billTo = customers && !customerError ? purchaseOrderBilling(customers) : null;
  const existingPoNumbers = useMemo(
    () => new Set(existingOrders.map(order => String(order.clientReference1 || '').trim()).filter(Boolean)),
    [existingOrders],
  );
  const importable = preview.filter(po => selected.has(po.key) && !existingPoNumbers.has(po.poNumber));

  async function chooseFiles(event) {
    const files = [...event.target.files];
    event.target.value = '';
    if (!files.length) return;
    setError('');
    setResults([]);
    setPreview([]);
    setSelected(new Set());
    if (files.length > MAX_PO_PDF_FILES) {
      setError(`Choose up to ${MAX_PO_PDF_FILES} PDF files at once.`);
      return;
    }
    setReading(true);
    try {
      const parsed = [];
      for (const file of files) {
        if (!file.name.toLowerCase().endsWith('.pdf')) throw new Error(`${file.name} is not a PDF file.`);
        parsed.push(...await readPurchaseOrderPdf(file));
      }
      const seen = new Set();
      for (const po of parsed) {
        if (seen.has(po.poNumber)) throw new Error(`PO ${po.poNumber} appears more than once in the selected PDFs.`);
        seen.add(po.poNumber);
      }
      setPreview(parsed);
      setSelected(new Set(parsed.filter(po => !existingPoNumbers.has(po.poNumber)).map(po => po.key)));
    } catch (error) {
      setError(error.message || 'Unable to read the selected PDF.');
    } finally {
      setReading(false);
    }
  }

  function toggle(key) {
    setSelected(current => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  async function createOrders() {
    if (!billTo || !importable.length || saving) return;
    setSaving(true);
    setError('');
    const created = [];
    try {
      for (const po of importable) {
        const order = { ...po.order, ...billTo };
        const result = await createOrderWithLineItems(order, po.items);
        created.push({ ...result, poNumber: po.poNumber });
        setResults([...created]);
      }
      setSelected(new Set());
    } catch (error) {
      const suffix = created.length ? ` ${created.length} order${created.length === 1 ? ' was' : 's were'} created before the error.` : '';
      setError(`Unable to finish creating orders.${suffix} ${error.message || 'Check your connection and try again.'}`);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Layout>
      <div className="page-heading">
        <div>
          <h1>TS Import</h1>
          <p>Upload purchase-order PDFs, review the extracted data, then create an order and its line items for each PO.</p>
        </div>
      </div>

      <section className="card po-upload">
        <h2>Choose PDFs</h2>
        {customerError ? (
          <p className="error" role="alert">Unable to load the TECHSTYLES customer. Reload the page to try again.</p>
        ) : !customers ? (
          <p role="status">Loading TECHSTYLES billing details…</p>
        ) : !billTo ? (
          <p className="error" role="alert">
            To create orders, make sure there is exactly one TECHSTYLES profile in <a href={`${base}customers/`}>Customers</a>.
          </p>
        ) : (
          <p>All imported POs bill to <strong>{billTo.billing.company}</strong> and ship to the address on each PO.</p>
        )}
        <p className="block">You can select one PDF, a multi-page PDF, or up to {MAX_PO_PDF_FILES} PDF files. Nothing is saved until you select Create Orders.</p>
        <label>
          Purchase-order PDF files
          <input type="file" accept=".pdf,application/pdf" multiple onChange={chooseFiles} disabled={reading || saving} />
        </label>
        {reading && <p role="status">Reading and validating purchase orders…</p>}
        {error && <p className="error" role="alert">{error}</p>}
      </section>

      {results.length > 0 && (
        <section className="card import-results" aria-live="polite">
          <h2>Created Orders</h2>
          <ul>
            {results.map(result => (
              <li key={result.id}>
                PO {result.poNumber}: <a href={`${base}orders/edit/?id=${result.id}`}>Order #{result.orderNumber}</a>
              </li>
            ))}
          </ul>
        </section>
      )}

      {preview.length > 0 && (
        <>
          <div className="section-heading po-review-heading">
            <div>
              <h2>Review</h2>
              <p className="block">{importable.length} of {preview.length} purchase order{preview.length === 1 ? '' : 's'} selected</p>
            </div>
            <button type="button" onClick={createOrders} disabled={!billTo || !importable.length || saving}>
              {saving ? 'Creating Orders…' : `Create ${importable.length} Order${importable.length === 1 ? '' : 's'}`}
            </button>
          </div>
          {preview.map(po => {
            const duplicate = existingPoNumbers.has(po.poNumber);
            return (
              <section className={`card po-preview${duplicate ? ' duplicate' : ''}`} key={po.key}>
                <div className="section-heading">
                  <label className="po-select">
                    <input type="checkbox" checked={selected.has(po.key) && !duplicate} disabled={duplicate || saving} onChange={() => toggle(po.key)} />
                    <span>PO {po.poNumber}</span>
                  </label>
                  <span className="status">
                    {po.sourceName} · {po.endPageNumber > po.pageNumber
                      ? `pages ${po.pageNumber}–${po.endPageNumber}` : `page ${po.pageNumber}`}
                  </span>
                </div>
                {duplicate && <p className="error" role="status">This PO already exists and will not be imported again.</p>}
                <dl className="po-facts">
                  <div><dt>Sales order</dt><dd>{po.salesOrder || '—'}</dd></div>
                  <div><dt>PO date</dt><dd>{po.poDate || '—'}</dd></div>
                  <div><dt>Due</dt><dd>{po.order.dueDate || '—'}</dd></div>
                  <div><dt>Ship via</dt><dd>{po.order.shippingMethod || '—'}</dd></div>
                  <div className="wide"><dt>Bill to</dt><dd>{billTo ? addressText(billTo.billing) : 'TECHSTYLES'}</dd></div>
                  <div className="wide"><dt>Ship to</dt><dd>{addressText(po.order.shipping)}</dd></div>
                  {po.order.notes && <div className="wide"><dt>Notes</dt><dd className="pre-wrap">{po.order.notes}</dd></div>}
                </dl>
                <div className="table-wrap">
                  <table>
                    <thead><tr><th>Item</th><th>Description</th><th>Item notes</th><th>Quantity</th><th>Each</th><th>Extended</th></tr></thead>
                    <tbody>
                      {po.items.map((item, index) => (
                        <tr key={`${item.name}:${index}`}>
                          <td>{item.name}</td><td>{item.description || '—'}</td>
                          <td className="pre-wrap">{item.notes || '—'}</td><td>{item.quantity}</td>
                          <td>{money(item.costPer)}</td><td>{money(item.totalCost)}</td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot><tr><th colSpan="5">PO total</th><th>{money(po.sourceTotal)}</th></tr></tfoot>
                  </table>
                </div>
              </section>
            );
          })}
        </>
      )}
    </Layout>
  );
}
