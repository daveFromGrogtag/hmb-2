import Papa from 'papaparse';
import { roundMoney } from './money.js';

export function invoiceTotals(groups) {
  // Each order has its own tax rate and adjustments, already rounded to cents.
  const sum = key => roundMoney(groups.reduce((total, group) => total + group.totals[key], 0));
  return {
    subtotal: sum('subtotal'), markup: sum('markup'), discount: sum('discount'),
    ...(groups.some(g => g.totals.adjustment) && { adjustment: sum('adjustment') }),
    tax: sum('tax'), shipping: sum('shipping'), grandTotal: sum('grandTotal'),
  };
}

export function invoiceLine(item) {
  const service = item.type === 'service';
  return {
    quantity: service ? item.hours : item.quantity,
    unit: service ? 'hr' : 'each',
    rate: Number((service ? item.hourlyCost : item.costPer) || 0),
    size: item.type === 'print' && item.width && item.height ? `${item.width} × ${item.height} in` : '',
  };
}

function summaryColumns(totals) {
  return {
    Subtotal: totals.subtotal, Markup: totals.markup, Discount: -totals.discount,
    ...(totals.adjustment != null && { 'Infigo adjustment': totals.adjustment }),
    Tax: totals.tax, Shipping: totals.shipping, Total: totals.grandTotal,
  };
}

export function invoiceCsv({ customer, date, groups, totals }) {
  const header = { Customer: customer.name, 'Invoice date': date };
  const rows = [];
  for (const { order, items, totals: orderTotals } of groups) {
    const info = {
      ...header, Order: order.orderNumber, 'Job Name': order.clientReference1,
      'Client Reference': order.clientReference2, 'Shipping method': order.shippingMethod,
      Tracking: order.trackingNumber,
    };
    for (const item of items) {
      const { quantity, unit, rate, size } = invoiceLine(item);
      rows.push({
        ...info, Row: 'Line item', Type: item.type, Item: item.name, Description: item.description,
        SKU: item.sku, Size: size, Quantity: quantity, Unit: unit, Rate: rate,
        Taxable: item.taxable ? 'Yes' : 'No', Amount: roundMoney(item.totalCost),
      });
    }
    rows.push({ ...info, Row: 'Order total', ...summaryColumns(orderTotals) });
  }
  rows.push({ ...header, Row: 'Invoice total', ...summaryColumns(totals) });
  return Papa.unparse(rows, {
    columns: [
      ...Object.keys(header), 'Row', 'Order', 'Job Name', 'Client Reference', 'Shipping method', 'Tracking',
      'Type', 'Item', 'Description', 'SKU', 'Size', 'Quantity', 'Unit', 'Rate', 'Taxable', 'Amount',
      ...Object.keys(summaryColumns(totals)),
    ],
    escapeFormulae: /^[\t\r\n]|^\s*[=+@-]/,
  });
}

export function downloadInvoice(invoice) {
  const blob = new Blob(['\uFEFF', invoiceCsv(invoice)], { type: 'text/csv;charset=utf-8' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  const customer = invoice.customer.name.replace(/[^a-z0-9]+/gi, '-');
  link.download = `invoice-${customer}-${invoice.date}.csv`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
