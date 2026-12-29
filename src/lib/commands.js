const base = import.meta.env?.BASE_URL ?? '/';

export const pages = [
  ['Orders', ''],
  ['Order Calendar', 'orders/calendar/'],
  ['New Order', 'orders/new/'],
  ['Estimator', 'estimator/'],
  ['Orders by Line Item', 'orders/line-items/'],
  ['TS Import', 'orders/import-po/'],
  ['Cositas Import', 'cositas/'],
  ['HF Importer', 'orders/import-hf/'],
  ['Group Invoice', 'invoices/'],
  ['Customers', 'customers/'],
  ['Production Setup', 'settings/'],
].map(([label, path]) => ({ label, href: base + path }));

export function filterCommands(commands, query) {
  const terms = query.trim().toLowerCase().split(/\s+/);
  return commands.filter(command => {
    const text = [command.label, command.detail, command.keywords].join(' ').toLowerCase();
    return terms.every(term => text.includes(term));
  });
}

export function ticketUrl(id, condensed = false) {
  return `${base}print/order/?id=${encodeURIComponent(id)}${condensed ? '&layout=condensed' : ''}`;
}

function orderChoice(order, action) {
  const { billing, shipping, clientReference1, clientReference2 } = order;
  const customer = billing?.company || billing?.contact || shipping?.company;
  return {
    id: order.id,
    label: [`#${order.orderNumber}`, customer].filter(Boolean).join(' · '),
    detail: [clientReference1, clientReference2, order.status].filter(Boolean).join(' · '),
    keywords: [billing?.contact, shipping?.company, shipping?.contact].join(' '),
    run: () => action(order),
  };
}

// On the list, resolve the target from the currently filtered orders. In the
// editor, run the same actions against the order already open.
export function orderCommands({ orders, order, addItem, duplicate }) {
  const editUrl = target => `${base}orders/edit/?id=${encodeURIComponent(target.id)}`;
  const actions = [
    ...(orders ? [{ label: 'Edit Order', run: target => location.assign(editUrl(target)) }] : []),
    { label: 'Add Line Item', run: addItem ?? (target => location.assign(editUrl(target) + '&action=add-line-item')) },
    { label: 'Print Tickets', run: target => window.open(ticketUrl(target.id), '_blank', 'noopener,noreferrer') },
    { label: 'Print Condensed Tickets', run: target => window.open(ticketUrl(target.id, true), '_blank', 'noopener,noreferrer') },
    ...(duplicate ? [{ label: 'Duplicate Order', run: duplicate }] : []),
  ];
  return actions.map(({ label, run }) => orders
    ? { label, choices: () => orders.map(target => orderChoice(target, run)) }
    : { label, detail: `#${order.orderNumber}`, run: () => run(order) });
}
