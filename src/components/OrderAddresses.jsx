import React, { useId, useState } from 'react';
import AddressFields from './AddressFields';
import CustomerEditor from './CustomerEditor';
import EditorDialog from './EditorDialog';
import { EMPTY_ADDRESS } from '../lib/constants';
import { addressFromCustomer, applyOrderAddress } from '../lib/customerAddress';
import { formatPhone, formatPostalCode } from '../lib/addressFormat';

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

function NewCustomerButton({ title, onClick }) {
  return <button type="button" className="secondary small" aria-label={`New customer from ${title.toLowerCase()} address`} onClick={onClick}>
    New Customer
  </button>;
}

function AddressSummary({ address, title, onEdit, onCreate }) {
  const { company, contact, address1, address2, city, state, postalCode, country, email, phone } = address || {};
  const region = [state, formatPostalCode(postalCode, country)].filter(Boolean).join(' ');
  const locality = [city, region].filter(Boolean).join(', ');
  const lines = [
    [company, contact].filter(Boolean).join(' · '),
    address1,
    address2,
    locality,
    (address1 || address2 || locality || country !== EMPTY_ADDRESS.country) && country,
    [email, formatPhone(phone)].filter(Boolean).join(' · '),
  ].filter(Boolean);

  return (
    <section className="card">
      <div className="section-heading address-heading">
        <h2>{title}</h2>
        <div className="actions">
          <NewCustomerButton title={title} onClick={onCreate} />
          <button type="button" className="button secondary small" aria-label={`Edit ${title.toLowerCase()} address`} onClick={onEdit}>Edit</button>
        </div>
      </div>
      {lines.length ? (
        <address className="customer-address">
          {lines.map((line, index) => <div key={index}>{line}</div>)}
        </address>
      ) : <p className="block">No address on file.</p>}
    </section>
  );
}

function AddressEditor({ title, address, billing, billingCustomerId, customers, onApply, onCancel, onCreate }) {
  const titleId = useId();
  const [draft, setDraft] = useState(() => ({ ...(address || EMPTY_ADDRESS) }));
  const [customerId, setCustomerId] = useState(undefined);

  function fillFromCustomer(customer) {
    setDraft(addressFromCustomer(customer));
    setCustomerId(customer.id);
  }

  function copyBilling() {
    setDraft({ ...(billing || EMPTY_ADDRESS) });
    setCustomerId(billingCustomerId);
  }

  return (
    <EditorDialog titleId={titleId} onCancel={onCancel}>
      <form onSubmit={event => {
        event.preventDefault();
        onApply(draft, customerId);
      }}>
        <div className="section-heading address-heading">
          <h3 id={titleId}>Edit {title} Address</h3>
          <CustomerPicker customers={customers} onChoose={fillFromCustomer} />
          <NewCustomerButton title={title} onClick={() => onCreate(draft)} />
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
  const [creating, setCreating] = useState(null);
  const billingId = order.billingCustomerId ?? order.customerId ?? '';

  function updateAddress(type, address, customerId) {
    setOrder(current => applyOrderAddress(current, type, address, customerId));
  }

  function fillAddress(type, customer) {
    updateAddress(type, addressFromCustomer(customer), customer.id);
  }

  return <>
    <div className="two-col">
      {['billing', 'shipping'].map(type => {
        const title = type === 'billing' ? 'Billing' : 'Shipping';
        const address = order[type] || EMPTY_ADDRESS;
        const create = () => setCreating({ type, address });
        if (!isNew) return (
          <AddressSummary key={type} title={title} address={address} onEdit={() => setEditing(type)} onCreate={create} />
        );
        return <section className="card" key={type}>
          <div className="section-heading address-heading">
            <h2>{title}</h2>
            <div className="actions">
              <NewCustomerButton title={title} onClick={create} />
              {type === 'shipping' && <button type="button" className="small secondary"
                onClick={() => updateAddress(type, { ...order.billing }, billingId)}>Same as billing</button>}
            </div>
          </div>
          <div className="address-heading">
            <CustomerPicker customers={customers} value={type === 'billing' ? billingId : order.shippingCustomerId || ''}
              onChoose={customer => fillAddress(type, customer)} />
          </div>
          <AddressFields value={address} onChange={next => updateAddress(type, next)} />
        </section>;
      })}
    </div>
    {editing && <AddressEditor
      title={editing === 'billing' ? 'Billing' : 'Shipping'}
      address={order[editing]}
      billing={order.billing}
      billingCustomerId={billingId}
      customers={customers}
      onApply={(address, customerId) => {
        updateAddress(editing, address, customerId);
        setEditing(null);
      }}
      onCreate={address => setCreating({ type: editing, address })}
      onCancel={() => setEditing(null)}
    />}
    {creating && <CustomerEditor
      address={creating.address}
      useFor={creating.type}
      onSaved={customer => {
        fillAddress(creating.type, customer);
        setCreating(null);
        setEditing(null);
      }}
      onCancel={() => setCreating(null)}
    />}
  </>;
}
