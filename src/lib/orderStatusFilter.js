import { OPEN_ORDER_STATUSES } from './constants.js';

export const OPEN_STATUS_FILTER = 'open-statuses';

export function matchesOrderStatus(status, filter) {
  if (filter === OPEN_STATUS_FILTER) return OPEN_ORDER_STATUSES.has(status);
  return !filter || status === filter;
}
