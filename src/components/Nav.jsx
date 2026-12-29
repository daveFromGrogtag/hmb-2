import React, { useState } from 'react';
import { THEME_STORAGE_KEY } from '../lib/theme';

const base = import.meta.env.BASE_URL;

export default function Nav() {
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
      <div className="sidebar-links">
        <a href={base}>Orders</a>
        <a href={`${base}orders/calendar/`}>Order Calendar</a>
        <a href={`${base}orders/new/`}>New Order</a>
        <a href={`${base}estimator/`}>Estimator</a>
        <a href={`${base}orders/line-items/`}>Orders by Line Item</a>
        <a href={`${base}orders/import-po/`}>TS Import</a>
        <a href={`${base}cositas/`}>Cositas Import</a>
        <a href={`${base}invoices/`}>Group Invoice</a>
        <a href={`${base}customers/`}>Customers</a>
        <a href={`${base}settings/`}>Production Setup</a>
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
