import React, { useId, useState } from 'react';
import AddressFields from './AddressFields';
import EditorDialog from './EditorDialog';
import { EMPTY_ADDRESS } from '../lib/constants';

function addressFromCustomer(customer) {
  return {
    ...EMPTY_ADDRESS,
    ...customer.address,
    company: customer.name || customer.address?.company || '',
    contact: customer.contact || customer.address?.contact || '',
    email: customer.email || customer.address?.email || '',
    phone: customer.phone || customer.address?.phone || '',
  };
}

function CustomerPicker({ customers, value = '', onChoose }) {
  return (
    <select
      aria-label="Fill address from customer"
      value={value}
      onChange={event => {
        const customer = customers.find(entry => entry.id === event.target.value);
        if (customer) onChoose(customer);
      }}
    >
      <option value="">Fill from customer…</option>
      {customers.map(customer => <option key={customer.id} value={customer.id}>{customer.name}</option>)}
    </select>
  );
}

function AddressSummary({ address, title, onEdit }) {
  const { company, contact, address1, address2, city, state, postalCode, country, email, phone } = address || {};
  const region = [state, postalCode].filter(Boolean).join(' ');
  const locality = [city, region].filter(Boolean).join(', ');
  const lines = [
    [company, contact].filter(Boolean).join(' · '),
    address1,
    address2,
    locality,
    (address1 || address2 || locality || country !== EMPTY_ADDRESS.country) && country,
    [email, phone].filter(Boolean).join(' · '),
  ].filter(Boolean);

  return (
    <section className="card">
      <div className="section-heading">
        <h2>{title}</h2>
        <button type="button" className="button secondary small" aria-label={`Edit ${title.toLowerCase()} address`} onClick={onEdit}>Edit</button>
      </div>
      {lines.length ? (
        <address className="customer-address">
          {lines.map((line, index) => <div key={index}>{line}</div>)}
        </address>
      ) : <p className="block">No address on file.</p>}
    </section>
  );
}

function AddressEditor({ title, address, billing, customers, onApply, onCancel }) {
  const titleId = useId();
  const [draft, setDraft] = useState(() => ({ ...(address || EMPTY_ADDRESS) }));
  const [customerId, setCustomerId] = useState(undefined);

  function fillFromCustomer(customer) {
    setDraft(addressFromCustomer(customer));
    setCustomerId(customer.id);
  }

  function copyBilling() {
    setDraft({ ...(billing || EMPTY_ADDRESS) });
    setCustomerId(undefined);
  }

  return (
    <EditorDialog titleId={titleId} onCancel={onCancel}>
      <form onSubmit={event => {
        event.preventDefault();
        onApply(draft, customerId);
      }}>
        <div className="section-heading">
          <h3 id={titleId}>Edit {title} Address</h3>
          <CustomerPicker customers={customers} onChoose={fillFromCustomer} />
          {title === 'Shipping' && (
            <button type="button" className="secondary small" onClick={copyBilling}>Same as billing</button>
          )}
        </div>
        <AddressFields value={draft} onChange={setDraft} />
        <div className="actions">
          <button type="submit">Apply Address</button>
          <button type="button" className="secondary" onClick={onCancel}>Cancel</button>
        </div>
      </form>
    </EditorDialog>
  );
}

export default function OrderAddresses({ order, customers, setOrder, isNew }) {
  const [editing, setEditing] = useState(null);

  function updateAddress(type, address, customerId) {
    setOrder(current => ({ ...current, [type]: address, customerId: customerId ?? current.customerId }));
  }

  function fillAddress(type, customer) {
    updateAddress(type, addressFromCustomer(customer), customer.id);
  }

  if (isNew) {
    return (
      <div className="two-col">
        <section className="card">
          <div className="section-heading">
            <h2>Billing</h2>
            <CustomerPicker customers={customers} value={order.customerId || ''} onChoose={customer => fillAddress('billing', customer)} />
          </div>
          <AddressFields value={order.billing || EMPTY_ADDRESS} onChange={address => updateAddress('billing', address)} />
        </section>
        <section className="card">
          <div className="section-heading">
            <h2>Shipping</h2>
            <div>
              <button type="button" className="small secondary" onClick={() => updateAddress('shipping', { ...order.billing })}>Same as billing</button>
              <CustomerPicker customers={customers} onChoose={customer => fillAddress('shipping', customer)} />
            </div>
          </div>
          <AddressFields value={order.shipping || EMPTY_ADDRESS} onChange={address => updateAddress('shipping', address)} />
        </section>
      </div>
    );
  }

  return (
    <>
      <div className="two-col">
        <AddressSummary title="Billing" address={order.billing} onEdit={() => setEditing('billing')} />
        <AddressSummary title="Shipping" address={order.shipping} onEdit={() => setEditing('shipping')} />
      </div>
      {editing && (
        <AddressEditor
          title={editing === 'billing' ? 'Billing' : 'Shipping'}
          address={order[editing]}
          billing={order.billing}
          customers={customers}
          onApply={(address, customerId) => {
            updateAddress(editing, address, customerId);
            setEditing(null);
          }}
          onCancel={() => setEditing(null)}
        />
      )}
    </>
  );
}
