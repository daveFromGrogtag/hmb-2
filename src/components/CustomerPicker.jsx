import React, { useId, useLayoutEffect, useRef, useState } from 'react';
import { filterCustomerOptions } from '../lib/customerAddress';

export default function CustomerPicker({ title, options, customerId, address, onChoose }) {
  const listId = useId();
  const input = useRef(null);
  const [query, setQuery] = useState(null);
  const [active, setActive] = useState(0);
  const open = query !== null;
  const matches = open ? filterCustomerOptions(options, query) : [];
  const index = active < matches.length ? active : 0;
  const activeId = matches.length ? `${listId}-${index}` : undefined;
  const linked = customerId ? options.filter(option => option.customer.id === customerId) : [];
  const selected = linked.find(({ contact }) =>
    ['contact', 'email', 'phone'].every(field => (contact[field] || '') === (address[field] || ''))
  ) ?? linked[0];

  useLayoutEffect(() => {
    if (activeId) document.getElementById(activeId)?.scrollIntoView({ block: 'nearest' });
    if (!open && input.current === document.activeElement) input.current.select();
  }, [activeId, query]);

  function search(text) {
    setQuery(text);
    setActive(0);
  }

  function choose(option) {
    if (!option) return;
    onChoose(option.customer, option.contact);
    setQuery(null);
  }

  function onKeyDown(event) {
    if (event.nativeEvent.isComposing) return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (!open) return search('');
      const step = event.key === 'ArrowDown' ? 1 : -1;
      if (matches.length) setActive((index + step + matches.length) % matches.length);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      if (open) choose(matches[index]);
      else search('');
    } else if (open && event.key === 'Escape') {
      event.preventDefault();
      setQuery(null);
    }
  }

  return <div className="customer-picker">
    <input ref={input} role="combobox" autoComplete="off" aria-label={`Fill ${title.toLowerCase()} address from customer or contact`}
      aria-autocomplete="list" aria-expanded={open} aria-controls={open ? listId : undefined}
      aria-activedescendant={activeId} placeholder="Fill from customer…"
      value={query ?? selected?.label ?? ''}
      onFocus={event => event.target.select()} onClick={() => { if (!open) search(''); }}
      onChange={event => search(event.target.value)} onKeyDown={onKeyDown} onBlur={() => setQuery(null)} />
    {open && <div className="customer-options">
      <ul id={listId} role="listbox" aria-label="Customers and contacts">
        {matches.map((option, i) => (
          <li key={option.key} id={`${listId}-${i}`} role="option" aria-selected={i === index}
            onMouseDown={event => event.preventDefault()} onClick={() => choose(option)}>
            {option.label}
            {option.detail && <small>{option.detail}</small>}
          </li>
        ))}
      </ul>
      {!matches.length && <p role="status">No matching customers or contacts.</p>}
    </div>}
  </div>;
}
