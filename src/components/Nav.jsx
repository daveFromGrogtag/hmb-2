import React, { useState } from 'react';
import { THEME_STORAGE_KEY } from '../lib/theme';
import CommandMenu from './CommandMenu';
import { pages } from '../lib/commands';

export default function Nav({ commands }) {
  const [theme, setTheme] = useState(() => document.documentElement.dataset.theme ?? 'light');

  function changeTheme(event) {
    const next = event.target.value;
    document.documentElement.dataset.theme = next;
    setTheme(next);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // The chosen theme still applies to the current page.
    }
  }

  return (
    <nav className="sidebar" aria-label="Main navigation">
      <div className="sidebar-title"><span className="hmb">HMB</span><br/>Print Order Manager</div>
      <CommandMenu commands={commands} />
      <div className="sidebar-links">
        {pages.map(({ label, href }) => <a key={href} href={href}>{label}</a>)}
      </div>
      <label className="theme-control">
        Theme
        <select value={theme} onChange={changeTheme}>
          <option value="light">Light</option>
          <option value="dark">Dark</option>
        </select>
      </label>
    </nav>
  );
}
