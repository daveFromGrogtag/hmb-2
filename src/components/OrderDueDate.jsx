import React, { useEffect, useState } from 'react';
import { dueDateBadge, formatDueDate, localDay } from '../lib/orderCalendar';

// Share one midnight refresh across all rows in a list.
export function useLocalDay() {
  const [today, setToday] = useState(() => localDay(new Date()));
  useEffect(() => {
    let timer;
    function refresh() {
      const now = new Date();
      setToday(localDay(now));
      const midnight = new Date(now).setHours(24, 0, 0, 0);
      timer = setTimeout(refresh, midnight - now.getTime());
    }
    refresh();
    return () => clearTimeout(timer);
  }, []);
  return today;
}

export default function OrderDueDate({ order, today }) {
  const badge = dueDateBadge(order, today);
  return <>
    {formatDueDate(order.dueDate)}
    {badge && <span className={`due-badge ${badge}`}>{badge === 'today' ? 'DUE TODAY' : 'OVERDUE'}</span>}
  </>;
}
