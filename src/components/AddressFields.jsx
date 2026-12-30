import React, { useState } from 'react';
import { formatPhone, formatPostalCode, normalizePostalCode, phoneDigits } from '../lib/addressFormat';

function FormattedInput({ value, format, normalize, onChange, type = 'text' }) {
  // Keep mid-field edits and international postal-code spaces intact until blur.
  const [draft, setDraft] = useState(null);
  function edit(event) {
    const { value: text, selectionStart } = event.target;
    const editingMiddle = selectionStart !== text.length || draft !== null;
    if (editingMiddle || /\s$/.test(text)) setDraft(text);
    onChange(normalize(text));
  }
  return <input type={type} value={draft ?? format(value)} onChange={edit} onBlur={() => setDraft(null)} />;
}

export function PhoneInput({ value, onChange }) {
  return <FormattedInput type="tel" value={value} format={formatPhone} normalize={phoneDigits} onChange={onChange} />;
}

export default function AddressFields({ value, onChange, directory = false }) {
  const set = (k,v)=>onChange({...value,[k]:v});
  return <div className="form-grid address-grid">
    <label>{directory ? 'Company on address' : 'Company'}<input value={value.company||''} onChange={e=>set('company',e.target.value)}/></label>
    <label>{directory ? 'Contact name' : 'Contact'}<input value={value.contact||''} onChange={e=>set('contact',e.target.value)}/></label>
    {directory && <label className="span-2">Job title<input value={value.jobTitle||''} onChange={e=>set('jobTitle',e.target.value)}/></label>}
    <label className="span-2">Address 1<input value={value.address1||''} onChange={e=>set('address1',e.target.value)}/></label>
    <label className="span-2">Address 2<input value={value.address2||''} onChange={e=>set('address2',e.target.value)}/></label>
    <label>City<input value={value.city||''} onChange={e=>set('city',e.target.value)}/></label>
    <label>State<input value={value.state||''} onChange={e=>set('state',e.target.value)}/></label>
    <label>Postal Code<FormattedInput value={value.postalCode}
      format={code => formatPostalCode(code, value.country)} normalize={code => normalizePostalCode(code, value.country)}
      onChange={code => set('postalCode', code)} /></label>
    <label>Country<input value={value.country||''} onChange={e=>set('country',e.target.value)}/></label>
    <label>Email<input value={value.email||''} onChange={e=>set('email',e.target.value)}/></label>
    <label>Phone<PhoneInput value={value.phone} onChange={phone => set('phone', phone)} /></label>
    {directory && <label className="span-2">Contact notes<textarea value={value.notes||''} onChange={e=>set('notes',e.target.value)}/></label>}
  </div>;
}
