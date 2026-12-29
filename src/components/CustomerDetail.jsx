import React, { useEffect, useState } from 'react';
import Layout from './Layout';
import CustomerEditor from './CustomerEditor';
import { customerContacts } from '../lib/customerAddress';
import { formatPhone, formatPostalCode, phoneLink } from '../lib/addressFormat';
import { addCustomerNote, subscribeCustomer, subscribeCustomerNotes, subscribeCustomerOrders } from '../lib/data';
import { money } from '../lib/money';

const base = import.meta.env.BASE_URL;
const noteDate = new Intl.DateTimeFormat('en-US', {
  year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: '2-digit',
});

export default function CustomerDetail() {
  const id = new URLSearchParams(window.location.search).get('id');
  return (
    <Layout>
      {id && !id.includes('/') ? (
        <CustomerProfile customerId={id} />
      ) : (
        <p>Choose a customer from the <a href={`${base}customers/`}>customer list</a>.</p>
      )}
    </Layout>
  );
}

function CustomerProfile({ customerId }) {
  const [editor, setEditor] = useState(null);
  const [customer, setCustomer] = useState(undefined);
  const [error, setError] = useState('');

  useEffect(() => subscribeCustomer(customerId, setCustomer, () => {
    setError('Unable to load this customer.');
  }), [customerId]);

  return (
    <>
      <a href={`${base}customers/`}>Back to customers</a>
      {error ? <p className="error" role="alert">{error}</p> : customer === undefined ? (
        <p>Loading customer…</p>
      ) : customer === null ? (
        <p>Customer not found.</p>
      ) : (
        <>
          <div className="page-heading">
            <div>
              <h1>{customer.name}</h1>
              <p>{[customer.contact, customer.email, formatPhone(customer.phone)].filter(Boolean).join(' · ')}</p>
            </div>
            <a className="button" href={`${base}invoices/?customerId=${encodeURIComponent(customerId)}`}>Group Invoice</a>
          </div>
          <ContactDirectory customer={customer} onEdit={initialContact => setEditor({ customer, initialContact })}
            onAdd={() => setEditor({ customer, addContact: true })} />
          {editor && <CustomerEditor {...editor} onSaved={() => setEditor(null)} onCancel={() => setEditor(null)} />}
          <div className="customer-activity">
            <CustomerOrders customerId={customerId} />
            <CustomerNotes customerId={customerId} profileNotes={customer.notes} />
          </div>
        </>
      )}
    </>
  );
}

function ContactDirectory({ customer, onEdit, onAdd }) {
  const contacts = customerContacts(customer);
  return <section className="card">
    <div className="section-heading">
      <h2>Contacts ({contacts.length})</h2>
      <button className="secondary small" onClick={onAdd}>Add Contact</button>
    </div>
    <div className="contact-directory">
      {contacts.map((entry, index) => {
        const region = [entry.state, formatPostalCode(entry.postalCode, entry.country)].filter(Boolean).join(' ');
        const locality = [entry.city, region].filter(Boolean).join(', ');
        const hasAddress = entry.address1 || entry.address2 || locality;
        return <article key={index}>
          <div className="section-heading">
            <h3>{entry.contact || customer.name}</h3>
            {index === 0 && <span className="status">Primary</span>}
          </div>
          {entry.jobTitle && <small className="block">{entry.jobTitle}</small>}
          {entry.email && <div><a href={'mailto:' + entry.email}>{entry.email}</a></div>}
          {entry.phone && <div><a href={phoneLink(entry.phone)}>{formatPhone(entry.phone)}</a></div>}
          <address className="customer-address">
            {entry.company && entry.company !== customer.name && <div>{entry.company}</div>}
            {entry.address1 && <div>{entry.address1}</div>}
            {entry.address2 && <div>{entry.address2}</div>}
            {locality && <div>{locality}</div>}
            {(hasAddress || entry.country !== 'US') && <div>{entry.country}</div>}
          </address>
          {entry.notes && <p className="customer-note-text">{entry.notes}</p>}
          <button type="button" className="link-button" onClick={() => onEdit(index)}>Edit Contact</button>
        </article>;
      })}
    </div>
  </section>;
}

function CustomerOrders({ customerId }) {
  const [orders, setOrders] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => subscribeCustomerOrders(customerId, setOrders, () => {
    setError('Unable to load this customer’s orders.');
  }), [customerId]);

  return (
    <section className="card">
      <h2>Order History</h2>
      {error ? <p className="error" role="alert">{error}</p> : orders === null ? (
        <p>Loading orders…</p>
      ) : orders.length === 0 ? (
        <p>No orders linked to this customer yet.</p>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr><th>Order</th><th>Status</th><th>Reference</th><th>Due</th><th>Total</th></tr>
            </thead>
            <tbody>
              {orders.map(order => (
                <tr key={order.id}>
                  <td><a href={`${base}orders/edit/?id=${encodeURIComponent(order.id)}`}>#{order.orderNumber}</a></td>
                  <td><span className="status">{order.status}</span></td>
                  <td>{order.clientReference1 || '—'}</td>
                  <td>{order.dueDate || '—'}</td>
                  <td>{money(order.grandTotal)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function CustomerNotes({ customerId, profileNotes }) {
  const [notes, setNotes] = useState(null);
  const [draft, setDraft] = useState('');
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [saveError, setSaveError] = useState('');

  useEffect(() => subscribeCustomerNotes(customerId, setNotes, error => {
    setLoadError(error.code === 'permission-denied'
      ? 'Firestore denied access to customer notes. Check that the latest Firestore rules are published.'
      : 'Unable to load customer notes.');
  }), [customerId]);

  async function submitNote(event) {
    event.preventDefault();
    if (saving || !draft.trim()) return;
    setSaving(true);
    setSaveError('');
    try {
      await addCustomerNote(customerId, draft);
      setDraft('');
    } catch (error) {
      setSaveError(error.code === 'permission-denied'
        ? 'Firestore denied permission to save your note. Check that the latest Firestore rules are published.'
        : 'Unable to save your note. Please try again.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="card">
      <h2>Customer Notes</h2>
      {profileNotes && <p className="customer-note-text"><strong>Profile notes</strong><br />{profileNotes}</p>}
      <form className="customer-note-form" onSubmit={submitNote}>
        <label>
          New note
          <textarea value={draft} onChange={event => setDraft(event.target.value)} required maxLength={4000} disabled={saving} />
        </label>
        <button type="submit" disabled={saving || !draft.trim()}>{saving ? 'Saving…' : 'Add Note'}</button>
        {saveError && <p className="error" role="alert">{saveError}</p>}
      </form>
      {loadError ? <p className="error" role="alert">{loadError}</p> : notes === null ? (
        <p>Loading notes…</p>
      ) : notes.length === 0 ? (
        <p>No timestamped notes yet.</p>
      ) : (
        <ul className="customer-notes">
          {notes.map(note => {
            const date = note.createdAt?.toDate();
            return (
              <li key={note.id}>
                <p className="customer-note-text">{note.text}</p>
                <small className="block">
                  {note.authorName} · {date ? <time dateTime={date.toISOString()}>{noteDate.format(date)}</time> : 'Saving…'}
                </small>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
