import test from 'node:test';
import assert from 'node:assert/strict';
import { buildOrderCalendar, shiftMonth } from '../src/lib/orderCalendar.js';
import { ORDER_STATUSES } from '../src/lib/constants.js';
import { matchesOrderStatus, OPEN_STATUS_FILTER } from '../src/lib/orderStatusFilter.js';

function order(id, createdAt, dueDate, status = 'open') {
  return { id, createdAt, dueDate, status };
}

const days = calendar => calendar.weeks.flatMap(week => week.days).filter(Boolean);

test('Open Statuses limits the calendar, day counts and undated orders while other filters remain available', () => {
  const orders = ORDER_STATUSES.map(status => order(status, '2026-12-01', '2026-12-01', status));
  orders.push(order('active', null, '', 'production'), order('held', null, '', 'on hold'));
  const calendarFor = filter => buildOrderCalendar('2026-12', orders.filter(o => matchesOrderStatus(o.status, filter)));
  const open = calendarFor(OPEN_STATUS_FILTER);
  assert.deepEqual(days(open)[0].entries.map(entry => entry.order.status),
    ['open', 'pending', 'out on proof', 'prepress', 'production']);
  assert.equal(open.orderCount, 5);
  assert.equal(open.dueCount, 5);
  assert.deepEqual(open.unscheduled.map(entry => entry.order.id), ['active']);
  assert.equal(calendarFor('').orderCount, ORDER_STATUSES.length);
  assert.deepEqual(days(calendarFor('on hold'))[0].entries.map(entry => entry.order.status), ['on hold']);
});

test('ranges include both endpoints and split at Sundays and month boundaries', () => {
  const orders = [order('a', '2026-12-25', '2027-01-03', 'closed')];
  const december = buildOrderCalendar('2026-12', orders);
  assert.equal(december.orderCount, 1);
  assert.equal(december.dueCount, 0);
  assert.deepEqual(december.weeks.flatMap(w => w.segments).map(s => [s.column, s.span, s.before, s.after]), [
    [5, 2, false, true], [0, 5, true, true],
  ]);
  const january = buildOrderCalendar(shiftMonth('2026-12', 1), orders);
  assert.equal(january.dueCount, 1);
  assert.deepEqual(days(january).filter(d => d.entries.length).map(d => d.day), [1, 2, 3]);
  assert.equal(shiftMonth('2027-01', -1), '2026-12');
  assert.equal(buildOrderCalendar('2027-02', orders).orderCount, 0);
});

test('overlapping, same-day and month-long orders appear regardless of status', () => {
  const calendar = buildOrderCalendar('2024-02', [
    order('a', '2024-01-28', '2024-03-02', 'shipped'),
    order('b', { toDate: () => new Date(2024, 1, 29, 23, 59) }, '2024-02-29', 'cancelled'),
    order('c', '2024-02-27', '2024-02-29', 'on hold'),
  ]);
  assert.equal(days(calendar).length, 29);
  assert.equal(calendar.orderCount, 3);
  assert.equal(calendar.dueCount, 2);
  assert.deepEqual(days(calendar).at(-1).entries.map(entry => entry.order.id), ['a', 'b', 'c']);
  assert.equal(days(calendar).filter(day => day.entries.length).length, 29);
});

test('missing and reversed dates do not create artificial ranges', () => {
  const calendar = buildOrderCalendar('2026-03', [
    order('a', '2026-03-08', ''),
    order('b', null, '2026-03-09'),
    order('c', null, '2026-02-30'),
    order('d', '2026-03-28', '2026-03-01'),
  ]);
  assert.deepEqual(days(calendar).filter(d => d.entries.length).map(d => d.day), [1, 8, 9, 28]);
  assert.equal(calendar.orderCount, 3);
  assert.equal(calendar.dueCount, 2);
  assert.equal(calendar.unscheduled[0].order.id, 'c');
});

test('all months have complete weeks with no duplicated days or out-of-bounds segments', () => {
  for (let i = 0; i < 24; i++) {
    const month = shiftMonth('2024-01', i);
    const calendar = buildOrderCalendar(month, [order('a', '2023-12-01', '2026-01-01')]);
    const length = new Date(2024, i + 1, 0).getDate();
    assert.deepEqual(days(calendar).map(d => d.day), Array.from({ length }, (_, j) => j + 1));
    for (const week of calendar.weeks) {
      assert.equal(week.days.length, 7);
      assert.equal(week.segments.length, 1);
      const [segment] = week.segments;
      assert.equal(segment.span, week.days.filter(Boolean).length);
      assert.ok(segment.column + segment.span <= 7);
    }
  }
});
