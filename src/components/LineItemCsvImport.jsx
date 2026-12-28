import React, { useId, useState } from 'react';
import EditorDialog from './EditorDialog';
import { MAX_CSV_LINE_ITEMS } from '../lib/constants';
import { parseLineItemsCsv } from '../lib/lineItemCsv';
import { money } from '../lib/money';

const base = import.meta.env.BASE_URL;
const previewLimit = 5;
const maxFileBytes = 2 * 1024 * 1024;

export default function LineItemCsvImport({ onImport, onCancel }) {
  const titleId = useId();
  const [preview, setPreview] = useState(null);
  const [reading, setReading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  async function chooseFile(event) {
    const [file] = event.target.files;
    event.target.value = '';
    if (!file) return;

    setError('');
    setPreview(null);
    if (file.size > maxFileBytes) {
      setError('Choose a CSV file up to 2 MB.');
      return;
    }
    setReading(true);
    try {
      setPreview({ name: file.name, items: parseLineItemsCsv(await file.text()) });
    } catch (error) {
      setError(error.message);
    } finally {
      setReading(false);
    }
  }

  async function submit(event) {
    event.preventDefault();
    if (!preview || reading || saving) return;
    setSaving(true);
    setError('');
    try {
      await onImport(preview.items);
    } catch {
      setError('Unable to import line items. Check your connection and try again.');
    } finally {
      setSaving(false);
    }
  }

  function cancel() {
    if (!saving) onCancel();
  }

  return (
    <EditorDialog titleId={titleId} onCancel={cancel}>
      <form onSubmit={submit}>
        <h3 id={titleId}>Import Line Items</h3>
        <p><a href={`${base}examples/line-items.csv`} download="line-items-example.csv">Download example CSV</a></p>
        <p>Use one row per item with a name and a type of print, fulfillment, or service. A blank type defaults to print. Leave unused fields blank. Blank prices import as $0.</p>
        <label>
          CSV file (up to {MAX_CSV_LINE_ITEMS} items)
          <input type="file" accept=".csv,text/csv" onChange={chooseFile} disabled={reading || saving} />
        </label>
        {reading && <p role="status">Reading CSV…</p>}
        {error && <p className="error" role="alert">{error}</p>}
        {preview && (
          <>
            <p role="status">{preview.name} · {preview.items.length} ready to import</p>
            <div className="table-wrap">
              <table>
                <thead><tr><th>Name</th><th>Type</th><th>Status</th><th>Qty / Hours</th><th>Total</th></tr></thead>
                <tbody>
                  {preview.items.slice(0, previewLimit).map((item, index) => (
                    <tr key={index}>
                      <td>{item.name}</td>
                      <td>{item.type}</td>
                      <td>{item.status}</td>
                      <td>{item.type === 'service' ? `${item.hours} hr` : item.quantity}</td>
                      <td>{money(item.totalCost)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {preview.items.length > previewLimit && <small className="block">Showing the first {previewLimit} items.</small>}
          </>
        )}
        <div className="actions">
          <button type="submit" disabled={!preview || reading || saving}>{saving ? 'Importing…' : 'Import Line Items'}</button>
          <button type="button" className="secondary" onClick={cancel} disabled={saving}>Cancel</button>
        </div>
      </form>
    </EditorDialog>
  );
}
