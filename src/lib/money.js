export const money = (value) => new Intl.NumberFormat('en-US', {
  style: 'currency', currency: 'USD'
}).format(Number(value || 0));

export const roundMoney = (value) => Math.round((Number(value || 0) + Number.EPSILON) * 100) / 100;

export function calculateOrderTotals(order, items) {
  const subtotal = roundMoney(items.reduce((sum, item) => sum + Number(item.totalCost || 0), 0));
  const markup = roundMoney(subtotal * (Number(order.markupPct || 0) / 100));
  const afterMarkup = roundMoney(subtotal + markup);
  const discount = roundMoney(afterMarkup * (Number(order.discountPct || 0) / 100));
  const afterDiscount = roundMoney(afterMarkup - discount);
  const taxableSubtotal = roundMoney(items.filter(i => i.taxable).reduce((s, i) => s + Number(i.totalCost || 0), 0));
  const taxableShare = subtotal > 0 ? taxableSubtotal / subtotal : 0;
  const taxableAfterAdjustments = roundMoney(afterDiscount * taxableShare);
  const tax = roundMoney(taxableAfterAdjustments * (Number(order.taxRate || 0) / 100));
  const shipping = roundMoney(order.shippingCost || 0);
  const adjustment = roundMoney(order.infigoAdjustment);
  const totalBeforeShipping = roundMoney(afterDiscount + tax + adjustment);
  const grandTotal = roundMoney(totalBeforeShipping + shipping);
  return { subtotal, markup, afterMarkup, discount, afterDiscount, taxableSubtotal, tax, adjustment, shipping, totalBeforeShipping, grandTotal };
}
