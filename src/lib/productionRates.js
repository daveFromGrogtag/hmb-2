export function materialArea({ length, lengthUnit, width, widthUnit }) {
  const lengthInches = Number(length) * (lengthUnit === 'ft' ? 12 : 1);
  const widthInches = Number(width) * (widthUnit === 'ft' ? 12 : 1);
  const area = lengthInches * widthInches;
  return lengthInches > 0 && widthInches > 0 && Number.isFinite(area) && area > 0 ? area : null;
}

export function ratesPerSquareInch(area, cost, minutes) {
  if (!Number.isFinite(area) || area <= 0) return null;
  const rates = {};
  for (const [field, total] of [['costPerSquareInch', cost], ['timePerSquareInch', minutes]]) {
    if (total === '') continue;
    const rate = Number(total) / area;
    if (!Number.isFinite(rate) || rate < 0) return null;
    rates[field] = rate;
  }
  return Object.keys(rates).length ? rates : null;
}
