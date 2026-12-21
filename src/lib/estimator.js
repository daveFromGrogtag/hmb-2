import { SQUARE_INCHES_PER_SQUARE_FOOT } from './constants.js';
import { roundMoney } from './money.js';

export function estimatePrintItem(item, config, laborRatePerHour = 75) {
  const width = Number(item.width || 0);
  const height = Number(item.height || 0);
  const bleed = Number(item.bleed || 0);
  const qty = Math.max(1, Number(item.quantity || 1));
  const areaEach = Math.max(0, (width + bleed * 2) * (height + bleed * 2));
  const totalArea = areaEach * qty;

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
