import React, { useEffect, useState } from 'react';
import Layout from './Layout';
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
              <p>{[customer.contact, customer.email, customer.phone].filter(Boolean).join(' · ')}</p>
            </div>
            <a className="button" href={`${base}invoices/?customerId=${encodeURIComponent(customerId)}`}>Group Invoice</a>
          </div>
          <CustomerAddress address={customer.address} />
          <div className="customer-activity">
            <CustomerOrders customerId={customerId} />
            <CustomerNotes customerId={customerId} profileNotes={customer.notes} />
          </div>
        </>
      )}
    </>
  );
}

function CustomerAddress({ address }) {
  const {
    company, contact, address1, address2, city, state, postalCode, country, email, phone,
  } = address || {};
  const region = [state, postalCode].filter(Boolean).join(' ');
  const locality = [city, region].filter(Boolean).join(', ');
  const hasAddress = Boolean(address1 || address2 || locality);

  return (
    <section className="card">
      <h2>Address</h2>
      {hasAddress ? (
        <address className="customer-address">
          {company && <div>{company}</div>}
          {contact && <div>{contact}</div>}
          {address1 && <div>{address1}</div>}
          {address2 && <div>{address2}</div>}
          {locality && <div>{locality}</div>}
          {country && <div>{country}</div>}
          {email && <div>{email}</div>}
          {phone && <div>{phone}</div>}
        </address>
      ) : <p>No address on file.</p>}
    </section>
  );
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
