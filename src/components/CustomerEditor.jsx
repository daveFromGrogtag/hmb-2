import React, { useEffect, useId, useState } from 'react';
import AddressFields from './AddressFields';
import EditorDialog from './EditorDialog';
import { customerContacts, customerFromAddress, customerRecord, findDuplicateCustomer, makePrimary, newContact } from '../lib/customerAddress';
import { saveCustomer, subscribeCustomers } from '../lib/data';
import { formatPhone } from '../lib/addressFormat';

const hasContactInfo = entry => [entry.contact, entry.phone, entry.email].some(value => value?.trim());

export default function CustomerEditor({ customer, address, initialContact = 0, addContact, onSaved, onCancel, useFor }) {
  const titleId = useId();
  const warningId = useId();
  const [customers, setCustomers] = useState([]);
  const [checkFailed, setCheckFailed] = useState(false);
  useEffect(() => subscribeCustomers(setCustomers, () => setCheckFailed(true)), []);
  const [draft, setDraft] = useState(() => {
    if (!customer) return customerFromAddress(address);
    const contacts = customerContacts(customer);
    return { name: customer.name, notes: customer.notes || '', contacts: addContact ? [...contacts, newContact()] : contacts };
  });
  const [active, setActive] = useState(addContact ? draft.contacts.length - 1 : initialContact);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const { contacts } = draft;
  const current = contacts[active];
  const duplicate = findDuplicateCustomer(customers, draft.name, customer?.id);

  function updateContacts(next, index) {
    setDraft({ ...draft, contacts: next });
    setActive(index);
    setError('');
  }

  function removeContact() {
    if (active === 0 || !confirm('Remove this contact from the customer directory when you save?')) return;
    updateContacts(contacts.filter((_, i) => i !== active), 0);
  }

  async function submit(event) {
    event.preventDefault();
    if (saving) return;
    const missing = contacts.findIndex((entry, i) => i > 0 && !hasContactInfo(entry));
    if (missing !== -1) {
      setActive(missing);
      setError('Enter a name, phone or email for this contact, or remove it.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const record = customerRecord(draft);
      const ref = await saveCustomer(customer?.id, record, customer?.updatedAt);
      onSaved({ ...record, id: ref.id });
    } catch (err) {
      setSaving(false);
      setError(err.code ? 'Could not save this customer. Check your connection and try again.' : err.message);
    }
  }

  return <EditorDialog titleId={titleId} onCancel={() => !saving && onCancel()}>
    <form className="customer-editor" onSubmit={submit}>
      <div className="section-heading">
        <h2 id={titleId}>{customer ? 'Edit Customer' : 'New Customer'}</h2>
        <button type="button" className="secondary small" onClick={onCancel} disabled={saving}>Cancel</button>
      </div>
      <label>Customer name
        <input required value={draft.name} disabled={saving} aria-describedby={duplicate || checkFailed ? warningId : undefined}
          onChange={e => setDraft({ ...draft, name: e.target.value })} />
      </label>
      {(duplicate || checkFailed) && <p id={warningId} className="customer-name-warning" role="status">
        {duplicate ? <>
          <strong>Another customer has this name.</strong> You can still save, but the two records may be hard to tell apart.{' '}
          <a href={`${import.meta.env.BASE_URL}customers/detail/?id=${encodeURIComponent(duplicate.id)}`} target="_blank" rel="noreferrer">
            View existing customer
          </a>
        </> : 'Could not check for duplicate names. You can still save.'}
      </p>}
      <fieldset disabled={saving}>
        <legend>Contacts ({contacts.length})</legend>
        <div className="contact-selector">
          <select aria-label="Choose contact to edit" value={active} onChange={e => setActive(Number(e.target.value))}>
            {contacts.map((entry, i) => <option key={i} value={i}>
              {entry.contact || entry.email || formatPhone(entry.phone) || `Contact ${i + 1}`}{i === 0 ? ' · Primary' : ''}
            </option>)}
          </select>
          <button type="button" className="secondary small" onClick={() => updateContacts([...contacts, newContact()], contacts.length)}>Add Contact</button>
        </div>
        {active === 0 ? <p className="block">The primary contact fills billing and shipping addresses when you select this customer.</p> :
          <div className="actions">
            <button type="button" className="link-button" disabled={!hasContactInfo(current)}
              onClick={() => updateContacts(makePrimary(contacts, active), 0)}>Make Primary</button>
            <button type="button" className="link-button danger-text" onClick={removeContact}>Remove Contact</button>
          </div>}
        <AddressFields directory value={current} onChange={entry =>
          updateContacts(contacts.map((contact, i) => i === active ? entry : contact), active)} />
      </fieldset>
      <label>Customer notes
        <textarea disabled={saving} value={draft.notes} onChange={e => setDraft({ ...draft, notes: e.target.value })} />
      </label>
      {useFor && <p className="block">This saves the customer now. Save the order to keep the new {useFor} address.</p>}
      {error && <p role="alert" className="error">{error}</p>}
      <div className="actions">
        <button type="submit" disabled={saving || !draft.name.trim()}>
          {saving ? 'Saving…' : useFor ? `Save & Use for ${useFor === 'billing' ? 'Billing' : 'Shipping'}` : 'Save Customer'}
        </button>
      </div>
    </form>
  </EditorDialog>;
}
