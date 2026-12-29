import React, { useEffect, useState } from 'react';
import Layout from './Layout';
import LineItemThumbnail from './LineItemThumbnail';
import { formatPhone, formatPostalCode } from '../lib/addressFormat';
import { itemsWithThumbnails } from '../lib/cositasThumbnails';
import { createUniqueOrderWithLineItems, MAX_UNIQUE_ORDER_ITEMS, subscribeCustomers } from '../lib/data';
import { cositasOrderId, INCHES_PER_FOOT, makeCositasOrder, parseCositasPackingSlipPage } from '../lib/cositasPackingSlip';
import { MAX_PDF_FILES, readPdfText } from '../lib/pdfText';

const base = import.meta.env.BASE_URL;

async function readPackingSlips(file) {
  const orders = new Map();
  await readPdfText(file, async (textItems, pageNumber, page) => {
    const slip = parseCositasPackingSlipPage(textItems, pageNumber);
    if (!slip) return;
    const { orderNumber, shipping } = slip;
    const existing = orders.get(orderNumber);
    const existingItems = existing?.items ?? [];
    if (existingItems.length + slip.items.length > MAX_UNIQUE_ORDER_ITEMS) {
      throw new Error(`Order #${orderNumber} exceeds the ${MAX_UNIQUE_ORDER_ITEMS}-item import limit.`);
    }
    let items = slip.items;
    let thumbnailError = existing?.thumbnailError ?? false;
    try {
      items = await itemsWithThumbnails(page, slip);
    } catch {
      thumbnailError = true;
    }
    orders.set(orderNumber, {
      orderNumber,
      items: [...existingItems, ...items],
      shipping: existing?.shipping ?? shipping,
      filename: file.name,
      thumbnailError,
    });
  });
  if (!orders.size) throw new Error('No Cosita packing slip found.');
  return orders;
}

export default function CositasImport() {
  const [customers, setCustomers] = useState(null);
  const [customerError, setCustomerError] = useState('');
  const [slips, setSlips] = useState([]);
  const [selected, setSelected] = useState(new Set());
  const [results, setResults] = useState({});
  const [fileErrors, setFileErrors] = useState([]);
  const [saveError, setSaveError] = useState('');
  const [reading, setReading] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => subscribeCustomers(setCustomers, () => {
    setCustomerError('Could not load customer records. Refresh the page to retry.');
  }), []);

  const pending = slips.filter(slip => selected.has(slip.orderNumber) && !results[slip.orderNumber]);

  async function chooseFiles(event) {
    const files = Array.from(event.target.files);
    event.target.value = '';
    if (!files.length) return;
    setSlips([]);
    setSelected(new Set());
    setResults({});
    setSaveError('');
    setFileErrors([]);
    if (files.length > MAX_PDF_FILES) {
      setFileErrors([`Choose up to ${MAX_PDF_FILES} PDF files at a time.`]);
      return;
    }
    setReading(true);
    const parsed = new Map();
    const errors = [];
    try {
      for (const file of files) {
        try {
          if (!/\.pdf$/i.test(file.name)) throw new Error('Choose a PDF file.');
          for (const [orderNumber, slip] of await readPackingSlips(file)) {
            if (parsed.has(orderNumber)) {
              errors.push(`${file.name} — Using the copy of order #${orderNumber} from ${parsed.get(orderNumber).filename}.`);
            } else {
              parsed.set(orderNumber, slip);
            }
          }
        } catch (error) {
          errors.push(`${file.name} — ${error.message || 'Could not read the PDF.'}`);
        }
      }
      setSlips([...parsed.values()]);
      setSelected(new Set(parsed.keys()));
      setFileErrors(errors);
    } finally {
      setReading(false);
    }
  }

  function toggle(orderNumber) {
    setSelected(previous => {
      const next = new Set(previous);
      if (next.has(orderNumber)) next.delete(orderNumber);
      else next.add(orderNumber);
      return next;
    });
  }

  async function saveOrders() {
    if (!pending.length || !customers || saving || customerError) return;
    setSaving(true);
    setSaveError('');
    const findCustomer = name => customers.find(customer => customer.name?.trim().toLowerCase() === name);
    const customer = findCustomer('cosita') ?? findCustomer('cosita backdrops');
    try {
      for (const slip of pending) {
        const { orderNumber, items } = slip;
        try {
          const result = await createUniqueOrderWithLineItems(
            cositasOrderId(orderNumber), items,
            internalOrderNumber => makeCositasOrder(slip, customer, internalOrderNumber),
          );
          setResults(previous => ({ ...previous, [orderNumber]: result }));
        } catch {
          setSaveError(`Could not save Shopify order #${orderNumber}. Retry to save the remaining selected orders.`);
          break;
        }
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <Layout>
      <div className="page-heading">
        <div>
          <h1>Cositas Import</h1>
          <p>Import Shopify packing slips as print orders for Cosita.</p>
        </div>
      </div>
      <section className="card po-upload">
        <label>
          Shopify packing slip PDFs
          <input type="file" accept=".pdf,application/pdf" multiple onChange={chooseFiles} disabled={reading || saving} />
        </label>
        <small className="block">Shipping label pages are skipped. Review the shipping address and line items before creating orders.</small>
        {reading && <p role="status">Reading packing slips…</p>}
        {fileErrors.length > 0 && (
          <ul className="error" role="alert">
            {fileErrors.map((error, index) => <li key={index}>{error}</li>)}
          </ul>
        )}
      </section>

      {slips.length > 0 && (
        <>
          <div className="section-heading po-review-heading">
            <h2>Review packing slips</h2>
            <button type="button" onClick={saveOrders} disabled={!pending.length || saving || !customers || Boolean(customerError)}>
              {saving ? 'Creating orders…' : `Create ${pending.length} order${pending.length === 1 ? '' : 's'}`}
            </button>
          </div>
          {customerError && <p className="error" role="alert">{customerError}</p>}
          {!customers && !customerError && <p role="status">Loading customer records…</p>}
          {saveError && <p className="error" role="alert">{saveError}</p>}
          {slips.map(({ orderNumber, items, shipping, filename, thumbnailError }) => {
            const result = results[orderNumber];
            return (
              <section className="card" key={orderNumber}>
                <label className="po-select">
                  <input type="checkbox" checked={selected.has(orderNumber) && !result} disabled={saving || Boolean(result)} onChange={() => toggle(orderNumber)} />
                  Shopify order #{orderNumber}
                </label>
                <small className="block">{filename}</small>
                {thumbnailError && <p role="alert">Some thumbnails couldn't be read. You can still import the items and add images in the order editor.</p>}
                {result && (
                  <p role="status">
                    {result.alreadyExists ? 'Already imported as ' : 'Created '}
                    <a href={`${base}orders/edit/?id=${encodeURIComponent(result.id)}`}>Order #{result.orderNumber}</a>
                  </p>
                )}
                <dl className="po-facts">
                  <div className="wide">
                    <dt>Ship to</dt>
                    <dd>
                      {shipping ? [
                        shipping.contact,
                        shipping.company,
                        shipping.address1,
                        shipping.address2,
                        [shipping.city, [shipping.state, formatPostalCode(shipping.postalCode, shipping.country)].filter(Boolean).join(' ')].filter(Boolean).join(', '),
                        shipping.country,
                        formatPhone(shipping.phone),
                      ].filter(Boolean).join(' · ') : 'No shipping address found on the packing slip'}
                    </dd>
                  </div>
                </dl>
                <div className="table-wrap">
                  <table>
                    <thead><tr><th>Item</th><th>Size (ft)</th><th>Quantity</th></tr></thead>
                    <tbody>
                      {items.map((item, index) => (
                        <tr key={index}>
                          <td><div className="line-item-display">
                            <LineItemThumbnail src={item.thumbnail} alt={item.name} />
                            <div>{item.name}{!item.thumbnail && <small className="block">No thumbnail</small>}</div>
                          </div></td>
                          <td>{item.width / INCHES_PER_FOOT} × {item.height / INCHES_PER_FOOT}</td>
                          <td>{item.quantity}</td>
                        </tr>
                      ))}
                    </tbody>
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
