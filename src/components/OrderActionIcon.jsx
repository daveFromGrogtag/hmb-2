import React from 'react';

const paths = {
  edit: 'M4 16 16.5 3.5a2.83 2.83 0 0 1 4 4L8 20l-5 1 1-5Z M14.5 5.5l4 4',
  print: 'M6 8V3h12v5 M6 17H2v-7a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v7h-4 M6 14h12v7H6z M18 11h.5',
  condensed: 'M6 8V3h12v5 M4 17H2v-7a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v7h-2 M4 14h16v7H4z M12 14v7 M18 11h.5',
  duplicate: 'M9 9h12v12H9z M5 15H3V3h12v2',
  delete: 'M3 6h18 M9 6V3h6v3 M5 6l1 14a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1l1-14 M10 10v7 M14 10v7',
  pending: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0 M12 7v5l3 2',
};

export default function OrderActionIcon({ name }) {
  return (
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d={paths[name]} />
    </svg>
  );
}
