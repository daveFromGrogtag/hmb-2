import React, { useEffect, useMemo, useState } from 'react';
import Layout from './Layout';
import EditorDialog from './EditorDialog';
import { ORDER_STATUSES } from '../lib/constants';
import { matchesOrderStatus, OPEN_STATUS_FILTER } from '../lib/orderStatusFilter';
import { subscribeOrders } from '../lib/data';
import { buildOrderCalendar, localDay, shiftMonth } from '../lib/orderCalendar';

const base = import.meta.env.BASE_URL;
const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const monthLabel = new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric' });
const dateLabel = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
const formatDay = day => dateLabel.format(new Date(`${day}T12:00:00`));
const editUrl = order => `${base}orders/edit/?id=${encodeURIComponent(order.id)}`;

function orderLabel(order) {
  return [`#${order.orderNumber}`, order.billing?.company || order.billing?.contact || order.shipping?.company,
    order.clientReference1].filter(Boolean).join(' · ');
}

function dateRange({ created, due }) {
  return [created && `Created ${formatDay(created)}`, due ? `Due ${formatDay(due)}` : 'No due date'].filter(Boolean).join(' · ');
}

function OrderLinks({ entries }) {
  return (
    <ul className="calendar-orders">
      {entries.map(entry => (
        <li key={entry.order.id}>
          <div>
            <a href={editUrl(entry.order)}>{orderLabel(entry.order)}</a>
            <small className="block">{dateRange(entry)}</small>
          </div>
          <span className="status">{entry.order.status}</span>
        </li>
      ))}
    </ul>
  );
}

function CalendarWeek({ week, today, onSelect }) {
  return (
    <div className="calendar-week">
      <div className="calendar-days">
        {week.days.map((day, column) => {
          if (!day) return <div key={column} className="calendar-blank" />;
          const count = day.entries.length;
          const due = day.entries.filter(entry => entry.due === day.date).length;
          const label = `${formatDay(day.date)}, ${count} ${count === 1 ? 'order' : 'orders'}, ${due} due`;
          return (
            <button key={column} className="calendar-day" type="button"
              aria-current={day.date === today ? 'date' : undefined}
              aria-label={label} title={label} onClick={() => onSelect(day.date)}>
              <time dateTime={day.date}>{day.day}</time>
              {count > 0 && <span className="day-count">{count}{due > 0 && <i className="due-dot" />}</span>}
            </button>
          );
        })}
      </div>
      {week.segments.map(({ entry, column, span, from, to, before, after }) => {
        const { order } = entry;
        const label = `${orderLabel(order)} · ${order.status} · ${dateRange(entry)}`;
        return (
          <a key={`${order.id}-${from}`} href={editUrl(order)} title={label} aria-label={label}
            className="calendar-bar" data-status={order.status} data-before={before} data-after={after}
            style={{ gridColumn: `${column + 1} / span ${span}` }}>
            <span>{orderLabel(order)}</span>
            {to === entry.due && <i className="due-dot" />}
          </a>
        );
      })}
    </div>
  );
}

export default function OrderCalendar() {
  const today = localDay(new Date());
  const [month, setMonth] = useState(() => {
    const value = new URLSearchParams(location.search).get('month');
    return /^\d{4}-(0[1-9]|1[0-2])$/.test(value) ? value : today.slice(0, 7);
  });
  const [orders, setOrders] = useState(null);
  const [loadError, setLoadError] = useState(false);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState(OPEN_STATUS_FILTER);
  const [selectedDate, setSelectedDate] = useState('');

  useEffect(() => subscribeOrders(setOrders, () => setLoadError(true)), []);

  const calendar = useMemo(() => {
    const query = search.trim().toLowerCase();
    const matching = (orders || []).filter(order => {
      if (!matchesOrderStatus(order.status, status)) return false;
      return !query || [orderLabel(order), order.clientReference2, order.shipping?.company]
        .some(value => value?.toLowerCase().includes(query));
    });
    return buildOrderCalendar(month, matching);
  }, [month, orders, status, search]);

  function navigate(next) {
    setMonth(next);
    const url = new URL(location.href);
    url.searchParams.set('month', next);
    history.replaceState(null, '', url);
  }

  const day = selectedDate && calendar.weeks.flatMap(week => week.days).find(day => day?.date === selectedDate);
  const { orderCount, dueCount } = calendar;
  const commands = [
    { label: 'Today', run: () => navigate(today.slice(0, 7)) },
    { label: 'Previous Month', run: () => navigate(shiftMonth(month, -1)) },
    { label: 'Next Month', run: () => navigate(shiftMonth(month, 1)) },
  ];
  return (
    <Layout commands={commands}><div className="order-calendar">
      <div className="page-heading">
        <div>
          <h1>Order Calendar</h1>
          <p>Orders run from creation through their due date. Select a day for details.</p>
        </div>
        <div className="actions calendar-filters">
          <input type="search" placeholder="Order #, customer, job name or client reference" aria-label="Search orders"
            value={search} onChange={event => setSearch(event.target.value)} />
          <select aria-label="Filter by order status" value={status} onChange={event => setStatus(event.target.value)}>
            <option value={OPEN_STATUS_FILTER}>Open Statuses</option>
            <option value="">All statuses</option>
            {ORDER_STATUSES.map(value => <option key={value}>{value}</option>)}
          </select>
        </div>
      </div>
      {loadError ? <p className="error" role="alert">Unable to load orders. Reload the page to try again.</p> :
        !orders ? <p role="status">Loading orders…</p> : (
          <>
            <section className="card calendar-board" aria-labelledby="calendar-title">
              <div className="section-heading calendar-heading">
                <div aria-live="polite">
                  <h2 id="calendar-title">{monthLabel.format(new Date(`${month}-01T12:00:00`))}</h2>
                  <small className="block">{orderCount} {orderCount === 1 ? 'order' : 'orders'} · {dueCount} due this month</small>
                </div>
                <div className="actions">
                  <button className="secondary" aria-label="Previous month" onClick={() => navigate(shiftMonth(month, -1))}>‹</button>
                  <button className="secondary" onClick={() => navigate(today.slice(0, 7))}>Today</button>
                  <button className="secondary" aria-label="Next month" onClick={() => navigate(shiftMonth(month, 1))}>›</button>
                </div>
              </div>
              <div className="calendar-weekdays" aria-hidden="true">
                {weekdays.map(name => <span key={name}>{name}</span>)}
              </div>
              {calendar.weeks.map((week, index) => (
                <CalendarWeek key={index} week={week} today={today} onSelect={setSelectedDate} />
              ))}
              <div className="calendar-legend">
                <span><i className="due-dot" /> Due date</span>
                <span className="calendar-count-key">Numbers show orders per day</span>
                <span className="calendar-key">Active</span>
                <span className="calendar-key" data-status="on hold">On hold</span>
                <span className="calendar-key" data-status="shipped">Shipped / closed</span>
                <span className="calendar-key" data-status="cancelled">Cancelled</span>
              </div>
            </section>
            {calendar.unscheduled.length > 0 && (
              <details className="card">
                <summary>Orders without dates ({calendar.unscheduled.length})</summary>
                <OrderLinks entries={calendar.unscheduled} />
              </details>
            )}
            {day && (
              <EditorDialog titleId="day-title" onCancel={() => setSelectedDate('')}>
                <div className="section-heading">
                  <h2 id="day-title">{formatDay(day.date)}</h2>
                  <button className="secondary small" onClick={() => setSelectedDate('')}>Close</button>
                </div>
                {day.entries.length ? <OrderLinks entries={day.entries} /> : <p>No matching orders on this date.</p>}
              </EditorDialog>
            )}
          </>
        )}
    </div></Layout>
  );
}
