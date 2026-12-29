import React, { useEffect, useState } from 'react';
import Layout from './Layout';
import CustomerEditor from './CustomerEditor';
import { customerContacts } from '../lib/customerAddress';
import { formatPhone } from '../lib/addressFormat';
import { deleteCustomer, subscribeCustomers } from '../lib/data';

const base = import.meta.env.BASE_URL;

export default function Customers() {
  const [list, setList] = useState(null);
  const [editor, setEditor] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => subscribeCustomers(setList, () => setError('Could not load customers. Refresh to try again.')), []);

  async function remove(customer) {
    if (!confirm(`Delete ${customer.name} and its contact directory?`)) return;
    try {
      await deleteCustomer(customer.id);
    } catch {
      setError('Could not delete the customer. Try again.');
    }
  }

  const addCustomer = () => setEditor({});
  return <Layout commands={[{ label: 'New Customer', run: addCustomer }]}>
    <div className="page-heading">
      <div><h1>Customers</h1><p>Select a customer to view contacts, order history and notes.</p></div>
      <button onClick={addCustomer}>New Customer</button>
    </div>
    {error && <p className="error" role="alert">{error}</p>}
    {!list && !error && <p role="status">Loading customers…</p>}
    {list && <section className="card table-wrap">
      <table>
        <thead><tr><th>Customer</th><th>Primary contact</th><th>Email</th><th>Phone</th><th>Contacts</th><th>Actions</th></tr></thead>
        <tbody>
          {list.map(customer => {
            const contacts = customerContacts(customer);
            const primary = contacts[0];
            return <tr key={customer.id}>
              <td><a href={`${base}customers/detail/?id=${encodeURIComponent(customer.id)}`}>{customer.name}</a></td>
              <td>{primary.contact || '—'}{primary.jobTitle && <small className="block">{primary.jobTitle}</small>}</td>
              <td>{primary.email || '—'}</td>
              <td>{formatPhone(primary.phone) || '—'}</td>
              <td>{contacts.length}</td>
              <td className="row-actions">
                <button className="link-button" onClick={() => setEditor({ customer })}>Edit</button>
                <button className="link-button danger-text" onClick={() => remove(customer)}>Delete</button>
              </td>
            </tr>;
          })}
        </tbody>
      </table>
      {!list.length && <p>No saved customers yet.</p>}
    </section>}
    {editor && <CustomerEditor customer={editor.customer} onSaved={() => setEditor(null)} onCancel={() => setEditor(null)} />}
  </Layout>;
}
