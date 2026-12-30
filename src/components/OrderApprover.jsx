import React, { useId, useState } from 'react';
import { PhoneInput } from './AddressFields';
import EditorDialog from './EditorDialog';
import { formatPhone } from '../lib/addressFormat';

export default function OrderApprover({ contact, onApply }) {
  const titleId = useId();
  const [draft, setDraft] = useState(null);
  const summary = [contact?.name, formatPhone(contact?.phone), contact?.email].filter(Boolean).join(' · ');
  const cancel = () => setDraft(null);

  function change(field, value) {
    setDraft(current => ({ ...current, [field]: value }));
  }

  function apply(event) {
    event.preventDefault();
    onApply(draft);
    setDraft(null);
  }

  return <>
    <section className="card approver-summary" aria-labelledby="approver-heading">
      <h2 id="approver-heading">Approver Contact</h2>
      <span>{summary || 'No approver on file.'}</span>
      <button type="button" className="secondary small" aria-label="Edit approver contact"
        aria-haspopup="dialog" onClick={() => setDraft({ ...contact })}>Edit</button>
    </section>
    {draft && (
      <EditorDialog titleId={titleId} onCancel={cancel}>
        <form onSubmit={apply}>
          <div className="section-heading">
            <h3 id={titleId}>Edit Approver Contact</h3>
          </div>
          <div className="form-grid">
            <label className="span-2">Name<input value={draft.name ?? ''} onChange={e => change('name', e.target.value)} /></label>
            <label>Phone<PhoneInput value={draft.phone} onChange={phone => change('phone', phone)} /></label>
            <label>Email<input type="email" value={draft.email ?? ''} onChange={e => change('email', e.target.value)} /></label>
          </div>
          <div className="actions">
            <button type="submit">Apply Contact</button>
            <button type="button" className="secondary" onClick={cancel}>Cancel</button>
          </div>
        </form>
      </EditorDialog>
    )}
  </>;
}
