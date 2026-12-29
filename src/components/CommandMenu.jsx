import React, { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { filterCommands, pages } from '../lib/commands';
import '../styles/commandMenu.css';

export default function CommandMenu({ commands = [] }) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    function shortcut(event) {
      if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 'k' ||
          event.altKey || event.shiftKey || event.isComposing) return;
      event.preventDefault();
      if (event.repeat || (!open && document.querySelector('dialog[open]'))) return;
      setOpen(!open);
    }
    document.addEventListener('keydown', shortcut);
    return () => document.removeEventListener('keydown', shortcut);
  }, [open]);

  return <>
    <button type="button" className="command-trigger" aria-haspopup="dialog"
      aria-keyshortcuts="Control+k Meta+k" onClick={() => setOpen(true)}>
      Commands <kbd>{/Mac|iPhone|iPad/.test(navigator.platform) ? '⌘ K' : 'Ctrl K'}</kbd>
    </button>
    {open && <CommandDialog commands={commands} close={() => setOpen(false)} />}
  </>;
}

function CommandDialog({ commands, close }) {
  const dialog = useRef(null);
  const input = useRef(null);
  const listId = useId();
  const [query, setQuery] = useState('');
  const [action, setAction] = useState('');
  const [selected, setSelected] = useState(null);
  const parent = commands.find(command => command.label === action);
  const options = parent ? parent.choices() : [...commands, ...pages];
  const matches = filterCommands(options, query);
  const keyOf = option => option.id ?? option.label;
  const index = Math.max(0, matches.findIndex(option => keyOf(option) === selected));
  const activeId = matches.length ? `${listId}-${index}` : undefined;

  useLayoutEffect(() => {
    const node = dialog.current;
    node.showModal();
    input.current.focus();
    return () => node.close();
  }, []);

  useLayoutEffect(() => {
    if (activeId) document.getElementById(activeId)?.scrollIntoView({ block: 'nearest' });
  }, [activeId, query, action]);

  function changeAction(label) {
    setAction(label);
    setQuery('');
    setSelected(null);
    input.current.focus();
  }

  function choose(option) {
    if (!option) return;
    if (option.choices) return changeAction(option.label);
    dialog.current.close();
    close();
    if (option.href) location.assign(option.href);
    else option.run();
  }

  function onKeyDown(event) {
    if (event.nativeEvent.isComposing) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      close();
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const step = event.key === 'ArrowDown' ? 1 : -1;
      if (matches.length) setSelected(keyOf(matches[(index + step + matches.length) % matches.length]));
    } else if (event.key === 'Enter') {
      event.preventDefault();
      if (!event.repeat) choose(matches[index]);
    } else if (parent && event.key === 'Backspace' && !query) {
      event.preventDefault();
      changeAction('');
    }
  }

  return <dialog ref={dialog} className="command-dialog" aria-label="Command menu"
    onCancel={close} onClick={event => { if (event.target === event.currentTarget) close(); }}>
    <div className="command-content">
      <div className="command-heading">
        {parent && <button className="link-button" type="button" onClick={() => changeAction('')}>← Back</button>}
        <strong>{parent ? parent.label : 'Commands'}</strong>
        <button type="button" className="command-close" aria-label="Close command menu" onClick={close}>Esc</button>
      </div>
      <input ref={input} role="combobox" aria-expanded="true" aria-controls={listId}
        aria-activedescendant={activeId} aria-autocomplete="list" autoComplete="off"
        aria-label={parent ? 'Choose order' : 'Search commands and pages'}
        placeholder={parent ? 'Order #, customer, job name or client reference' : 'Search commands and pages'}
        value={query} onChange={event => { setQuery(event.target.value); setSelected(null); }} onKeyDown={onKeyDown} />
      <ul role="listbox" id={listId} aria-label={parent ? 'Filtered orders' : 'Commands and pages'}>
        {matches.map((option, i) => (
          <li key={keyOf(option)} id={`${listId}-${i}`} role="option" aria-selected={index === i}
            onMouseDown={event => event.preventDefault()} onClick={() => choose(option)}>
            <div>{option.label}{option.detail && <small>{option.detail}</small>}</div>
            {!parent && <small>{option.href ? 'Page' : option.choices ? 'Choose order ›' : 'Action'}</small>}
          </li>
        ))}
      </ul>
      {!matches.length && <p role="status">{parent ? 'No matching orders in the current list.' : 'No matching commands or pages.'}</p>}
      <footer>↑ ↓ Move · Enter Select · Esc Close</footer>
    </div>
  </dialog>;
}
