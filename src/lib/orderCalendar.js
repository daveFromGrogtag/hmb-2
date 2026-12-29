import { FINAL_ORDER_STATUSES } from './constants.js';

const pad = number => String(number).padStart(2, '0');

// Firestore stores creation as an instant. Due dates are already local calendar days.
export function localDay(date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function formatDueDate(value) {
  return value ? String(value).replace(/^(\d{4})-(\d{2})-(\d{2})$/, '$2/$3/$1') : '—';
}

function dayKey(value) {
  const date = value?.toDate?.() ?? value;
  if (date instanceof Date && Number.isFinite(date.getTime())) return localDay(date);
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return '';
  return localDay(new Date(`${date}T12:00:00`)) === date ? date : '';
}

function dueStatus(status, due, today) {
  if (FINAL_ORDER_STATUSES.has(status) || !due || due > today) return null;
  return due === today ? 'today' : 'overdue';
}

export function dueDateBadge(order, today) {
  return dueStatus(order.status, dayKey(order.dueDate), today);
}

export function shiftMonth(month, offset) {
  const [year, number] = month.split('-').map(Number);
  return localDay(new Date(year, number - 1 + offset, 1)).slice(0, 7);
}

export function buildOrderCalendar(month, orders, { dueOnly = false, today = localDay(new Date()) } = {}) {
  const [year, number] = month.split('-').map(Number);
  const firstWeekday = new Date(year, number - 1, 1).getDay();
  const length = new Date(year, number, 0).getDate();
  const weeks = Array.from({ length: Math.ceil((firstWeekday + length) / 7) }, (_, week) => ({
    days: Array.from({ length: 7 }, (_, column) => {
      const day = week * 7 + column - firstWeekday + 1;
      return day < 1 || day > length ? null : { day, date: `${month}-${pad(day)}`, entries: [] };
    }),
    segments: [],
  }));

  const unscheduled = [];
  const visible = new Set();
  let dueCount = 0;

  function addRange(entry, start, end) {
    if (end < `${month}-01` || start > `${month}-${pad(length)}`) return;
    visible.add(entry.order.id);
    const first = start.startsWith(month) ? Number(start.slice(-2)) : 1;
    const last = end.startsWith(month) ? Number(end.slice(-2)) : length;
    // Split at week boundaries, keeping both the creation and due days inclusive.
    for (let day = first; day <= last;) {
      const index = firstWeekday + day - 1;
      const week = weeks[Math.floor(index / 7)];
      const column = index % 7;
      const span = Math.min(7 - column, last - day + 1);
      const from = week.days[column].date;
      const to = week.days[column + span - 1].date;
      week.segments.push({ entry, column, span, from, to, before: start < from, after: end > to });
      for (let i = column; i < column + span; i++) week.days[i].entries.push(entry);
      day += span;
    }
  }

  for (const order of orders) {
    const created = dayKey(order.createdAt);
    const due = dayKey(order.dueDate);
    const entry = { order, created, due, urgency: dueStatus(order.status, due, today) };
    if (due.startsWith(month)) dueCount++;
    if (!due && (dueOnly || !created)) {
      unscheduled.push(entry);
    } else if (dueOnly) {
      addRange(entry, due, due);
    } else if (created && due && due < created) {
      // Historical imports can be created after their original deadline.
      addRange(entry, due, due);
      addRange(entry, created, created);
    } else {
      addRange(entry, created || due, due || created);
    }
  }
  for (const week of weeks) {
    week.segments.sort((a, b) => a.column - b.column || b.span - a.span);
  }
  return { weeks, unscheduled, orderCount: visible.size, dueCount };
}
