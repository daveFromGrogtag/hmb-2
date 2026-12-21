import React from 'react';
export default function AddressFields({ value, onChange }) {
  const set = (k,v)=>onChange({...value,[k]:v});
  return <div className="form-grid address-grid">
    <label>Company<input value={value.company||''} onChange={e=>set('company',e.target.value)}/></label>
    <label>Contact<input value={value.contact||''} onChange={e=>set('contact',e.target.value)}/></label>
    <label className="span-2">Address 1<input value={value.address1||''} onChange={e=>set('address1',e.target.value)}/></label>
    <label className="span-2">Address 2<input value={value.address2||''} onChange={e=>set('address2',e.target.value)}/></label>
    <label>City<input value={value.city||''} onChange={e=>set('city',e.target.value)}/></label>
    <label>State<input value={value.state||''} onChange={e=>set('state',e.target.value)}/></label>
    <label>Postal Code<input value={value.postalCode||''} onChange={e=>set('postalCode',e.target.value)}/></label>
    <label>Country<input value={value.country||''} onChange={e=>set('country',e.target.value)}/></label>
    <label>Email<input value={value.email||''} onChange={e=>set('email',e.target.value)}/></label>
    <label>Phone<input value={value.phone||''} onChange={e=>set('phone',e.target.value)}/></label>
  </div>;
}
