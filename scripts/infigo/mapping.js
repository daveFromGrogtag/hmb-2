import { LINE_ITEM_DEFAULTS } from '../../src/lib/lineItemDefaults.js';
import { calculateOrderTotals, roundMoney } from '../../src/lib/money.js';
import { isHttpsThumbnail } from '../../src/lib/thumbnailSize.js';

const text = value => String(value ?? '').trim();
const normalized = value => text(value).toLowerCase();
// Resolve the press before matching modes and qualities.
const pressOptions = { printMode: 'Print mode', printQuality: 'Print quality' };
const optionTypes = ['press', 'substrate', 'laminate', 'cutter', ...Object.keys(pressOptions)];

export function validateRules(rules) {
  if (!Array.isArray(rules)) throw new Error('Expected an array of production rules.');
  rules.forEach((rule, index) => {
    const { site, skuSuffix, skuContains, attribute, set, ...unknown } = rule;
    if (Object.keys(unknown).length || !(skuSuffix || skuContains || attribute) ||
        [site, skuSuffix, skuContains].some(v => v !== undefined && (typeof v !== 'string' || !v.trim())) ||
        (attribute !== undefined && (!text(attribute?.name) || !text(attribute?.content))) ||
        !set || !Object.keys(set).length ||
        Object.entries(set).some(([field, value]) => optionTypes.includes(field)
          ? typeof value !== 'string' || !value.trim()
          : !['width', 'height'].includes(field) || !Number.isFinite(value) || value <= 0)) {
      throw new Error(`Invalid production rule #${index + 1}.`);
    }
  });
}

function attributes(line, name) {
  return (line.ProductAttributes ?? [])
    .filter(a => normalized(a.Name) === normalized(name))
    .flatMap(a => (a.Values ?? []).map(v => text(v.Content))).filter(Boolean);
}

function production(line, site, rules, config, warnings) {
  const sku = normalized(line.Sku);
  const settings = {};
  for (const rule of rules) {
    const attr = rule.attribute;
    if (rule.site && rule.site !== site) continue;
    if (rule.skuSuffix && !sku.endsWith(normalized(rule.skuSuffix))) continue;
    if (rule.skuContains && !sku.includes(normalized(rule.skuContains))) continue;
    if (attr && !attributes(line, attr.name).some(v => normalized(v) === normalized(attr.content))) continue;
    Object.assign(settings, rule.set);
  }

  const fields = {};
  for (const type of optionTypes) {
    if (!settings[type]) {
      if (type === 'press' || type === 'substrate') warnings.push(`No ${type} mapping`);
      continue;
    }
    const named = config.filter(o => o.type === type && normalized(o.name) === normalized(settings[type]));
    const label = pressOptions[type] ?? type;
    const found = pressOptions[type] && fields.pressId
      ? named.filter(option => !option.pressIds?.length || option.pressIds.includes(fields.pressId))
      : named;
    if (named.length && !found.length) {
      warnings.push(`${label} "${settings[type]}" is incompatible with "${settings.press}"`);
      continue;
    }
    if (found.length === 1) fields[type + 'Id'] = found[0].id;
    else warnings.push(`Expected one ${label.toLowerCase()} named "${settings[type]}" in Production Setup`);
  }
  for (const dim of ['width', 'height']) {
    const value = settings[dim] ?? Number(attributes(line, 'Catfish_ME_' + dim)[0]);
    if (Number.isFinite(value) && value > 0) fields[dim] = value;
    else warnings.push(`Missing ${dim}`);
  }
  return fields;
}

function address(a, fallbackEmail = '') {
  return {
    company: text(a?.CompanyName), contact: [a?.FirstName, a?.LastName].map(text).filter(Boolean).join(' '),
    address1: text(a?.AddressLine1), address2: text(a?.AddressLine2), city: text(a?.Town),
    state: text(a?.StateProvince), postalCode: text(a?.ZipPostalCode), country: text(a?.Country),
    phone: text(a?.Telephone), email: text(a?.Email || fallbackEmail),
  };
}

function amount(value) {
  if (!text(value) || !Number.isFinite(Number(value))) throw new Error('Missing or invalid Infigo price.');
  return Number(value);
}

function mapLine(line, site, rules, config, warnings) {
  const quantity = Number(line.Quantity);
  if (!Number.isSafeInteger(quantity) || quantity < 1) throw new Error(`Invalid quantity on line ${line.Id}.`);
  const issues = [];
  const fields = production(line, site, rules, config, issues);
  const sku = text(line.Sku);
  const total = line.SubTotalPriceExclTax ?? line.SubTotalPriceInclTax;
  const unit = line.UnitPriceExclTax ?? line.UnitPriceInclTax ?? line.Price;
  const totalCost = roundMoney(total == null ? amount(unit) * quantity : amount(total));
  const thumbnail = text(line.ThumbnailUrls?.[0]);
  if (thumbnail && !isHttpsThumbnail(thumbnail)) issues.push('Invalid HTTPS thumbnail URL');
  const options = attributes(line, 'Options');
  const shopNotes = [
    `Infigo line ${line.Id} · SKU ${sku || '(missing)'}`,
    options.length && `Options: ${options.join(', ')}`,
    ...issues,
  ].filter(Boolean).join('\n');
  for (const issue of issues) warnings.push(`${sku || line.Id}: ${issue}`);
  return {
    ...LINE_ITEM_DEFAULTS.print, ...fields, name: text(line.Name) || sku || `Line ${line.Id}`,
    sku, quantity, description: text(line.CustomName), notes: text(line.Notes), shopNotes,
    thumbnail: isHttpsThumbnail(thumbnail) ? thumbnail : null, totalCost,
    costPer: unit == null || amount(unit) === 0 ? totalCost / quantity : amount(unit),
  };
}

export function mapOrder(site, detail, lines, rules, config) {
  const warnings = [];
  const items = lines.filter(l => !l.IsCancelled).map(l => mapLine(l, site.id, rules, config, warnings));
  if (!items.length) throw new Error('No active order lines.');
  const subtotal = roundMoney(items.reduce((sum, item) => sum + item.totalCost, 0));
  const discount = roundMoney(amount(detail.OrderSubTotalDiscountExclTax ?? 0) + amount(detail.OrderDiscount ?? 0));
  const tax = amount(detail.OrderTax ?? detail.Tax ?? 0);
  const net = roundMoney(subtotal - discount);
  const order = {
    status: 'open', customerId: '', clientReference1: `Infigo ${site.id} #${detail.Id}`,
    clientReference2: text(detail.PurchaseOrderNumber), billing: address(detail.BillingAddress, detail.CustomerEmail),
    shipping: address(detail.ShippingAddress), shippingMethod: text(detail.ActualShippingMethod || detail.ShippingType),
    shippingCost: roundMoney(amount(detail.OrderShippingExclTax ?? detail.ShippingCost ?? 0)),
    trackingNumber: text(detail.TrackingNumber), dueDate: text(detail.DispatchBy || detail.DeliverBy).slice(0, 10),
    fob: '', notes: '', markupPct: 0, discountPct: subtotal ? 100 * discount / subtotal : 0,
    taxRate: net > 0 ? 100 * tax / net : 0,
    infigo: {
      site: site.id, origin: site.origin, orderId: detail.Id, guid: text(detail.OrderGuid),
      orderDate: text(detail.OrderDate), pendingSite: site.id,
    },
  };
  const { grandTotal } = calculateOrderTotals(order, items);
  if (detail.OrderTotal != null) {
    order.infigo.originalTotal = roundMoney(amount(detail.OrderTotal));
    order.infigoAdjustment = roundMoney(order.infigo.originalTotal - grandTotal);
    if (order.infigoAdjustment) {
      warnings.push(`Review pricing. Infigo total ${order.infigo.originalTotal}, calculated total ${grandTotal}. Applied ${order.infigoAdjustment} adjustment.`);
    }
  }
  if (detail.CustomerCurrencyCode && detail.CustomerCurrencyCode !== 'USD') {
    throw new Error('Only USD orders are supported by the job manager.');
  }
  order.shopNotes = [
    detail.OrderDate && `Ordered ${detail.OrderDate}`, detail.DeliverBy && `Deliver by ${detail.DeliverBy}`,
    ...warnings,
  ].filter(Boolean).join('\n');
  return { order, items, warnings };
}
