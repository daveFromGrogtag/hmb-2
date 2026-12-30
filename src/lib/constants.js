export const ORDER_STATUSES = [
  'open', 'pending', 'out on proof', 'prepress', 'production',
  'shipped', 'cancelled', 'on hold', 'closed'
];

export const QUICK_ORDER_STATUSES = ORDER_STATUSES.filter(status =>
  !['cancelled', 'on hold', 'closed'].includes(status)
);

export const OPEN_ORDER_STATUSES = new Set(['open', 'pending', 'out on proof', 'prepress', 'production']);
export const FINAL_ORDER_STATUSES = new Set(['shipped', 'cancelled', 'closed']);
export const OPEN_LINE_ITEM_STATUSES = new Set(['open', 'in production']);

export const LINE_ITEM_STATUSES = ['open', 'in production', 'shipped', 'closed', 'cancelled'];
export const LINE_ITEM_TYPES = ['print', 'fulfillment', 'service'];
export const MAX_CSV_LINE_ITEMS = 499;
export const SQUARE_INCHES_PER_SQUARE_FOOT = 144;
export const PROOF_TYPES = ['PDF Proof', 'Hard Proof'];
export const CONFIG_TYPES = [
  'press', 'printMode', 'printQuality', 'cutter', 'substrate', 'laminate', 'finishingTag'
];

export const CONFIG_LABELS = {
  press: 'Presses',
  printMode: 'Print Modes',
  printQuality: 'Print Qualities',
  cutter: 'Cutters',
  substrate: 'Substrates',
  laminate: 'Laminates',
  finishingTag: 'Finishing Tags',
};

export const EMPTY_ADDRESS = {
  company: '', contact: '', address1: '', address2: '', city: '', state: '', postalCode: '', country: 'US',
  email: '', phone: ''
};
