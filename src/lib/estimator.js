import { SQUARE_INCHES_PER_SQUARE_FOOT } from './constants.js';
import { calculateOrderTotals, roundMoney } from './money.js';
import { emptyOrder } from './orderDefaults.js';

export function quotePrintItem(input, config, laborRatePerHour, markup = 0) {
  const width = Number(input.width);
  const height = Number(input.height);
  const bleed = Number(input.bleed || 0);
  const quantity = Number(input.quantity);
  const markupPct = Number(markup);
  if (![width, height, bleed].every(Number.isFinite) || width <= 0 || height <= 0 || bleed < 0 ||
      !Number.isFinite(markupPct) || markupPct < 0 ||
      !Number.isSafeInteger(quantity) || quantity < 1) return null;

  const item = {
    ...input, width, height, bleed, quantity,
    name: input.name.trim() || `${width} × ${height} in print`,
  };
  const estimate = estimatePrintItem(item, config, laborRatePerHour);
  if (!Object.values(estimate).every(Number.isFinite)) return null;
  // Keep the original cost on the line. The order applies markup once, on the subtotal.
  const line = { ...item, costPer: estimate.costPer, totalCost: estimate.totalCost };
  const order = { ...emptyOrder(), markupPct };
  const totals = calculateOrderTotals(order, [line]);
  if (!Number.isFinite(totals.afterMarkup)) return null;
  const pricePerItem = roundMoney(totals.afterMarkup / quantity);
  const pricePerSquareFoot = totals.markup
    ? roundMoney(totals.afterMarkup / (estimate.totalArea / SQUARE_INCHES_PER_SQUARE_FOOT))
    : estimate.costPerSquareFoot;
  return { estimate, item: line, order, totals, pricePerItem, pricePerSquareFoot };
}

function printArea(item) {
  const width = Number(item.width || 0);
  const height = Number(item.height || 0);
  const bleed = Number(item.bleed || 0);
  const qty = Math.max(1, Number(item.quantity || 1));
  const areaEach = Math.max(0, (width + bleed * 2) * (height + bleed * 2));
  return { areaEach, qty, totalArea: areaEach * qty };
}

export function printSquareFeet(item) {
  if (item.type !== 'print' || !(item.width > 0 && item.height > 0 && item.quantity > 0) || item.bleed < 0) return null;
  const { totalArea } = printArea(item);
  return Number.isFinite(totalArea) ? totalArea / SQUARE_INCHES_PER_SQUARE_FOOT : null;
}

const areaFormat = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function formatPrintSquareFeet(item) {
  const area = printSquareFeet(item);
  if (area === null) return '—';
  return area < 0.01 ? '<0.01' : areaFormat.format(area);
}

export function estimatePrintItem(item, config, laborRatePerHour = 75) {
  const { areaEach, qty, totalArea } = printArea(item);

  const selectedIds = [
    item.pressId, item.printModeId, item.printQualityId, item.cutterId,
    item.substrateId, item.laminateId, ...(item.finishingTagIds || [])
  ].filter(Boolean);
  const selected = config.filter(x => selectedIds.includes(x.id));

  const materialAndMachineCost = selected.reduce((sum, x) => sum + Number(x.costPerSquareInch || 0) * totalArea, 0);
  const totalMinutes = selected.reduce((sum, x) => sum + Number(x.timePerSquareInch || 0) * totalArea, 0);
  const laborCost = (totalMinutes / 60) * Number(laborRatePerHour || 0);
  const estimatedCost = materialAndMachineCost + laborCost;
  const totalCost = roundMoney(estimatedCost);
  const costPer = roundMoney(totalCost / qty);
  const costPerSquareFoot = totalArea > 0
    ? roundMoney(estimatedCost / (totalArea / SQUARE_INCHES_PER_SQUARE_FOOT))
    : null;
  return {
    areaEach, totalArea, materialAndMachineCost: roundMoney(materialAndMachineCost), totalMinutes,
    laborCost: roundMoney(laborCost), totalCost, costPer, costPerSquareFoot,
  };
}
