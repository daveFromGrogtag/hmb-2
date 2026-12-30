import assert from 'node:assert/strict';
import test from 'node:test';
import { estimatePrintItem } from '../src/lib/estimator.js';
import { materialArea, ratesPerSquareInch } from '../src/lib/productionRates.js';

test('a roll measured in feet by inches recovers its full cost and time in the estimator', () => {
  const area = materialArea({ length: '150', lengthUnit: 'ft', width: '54', widthUnit: 'in' });
  assert.equal(area, 97200);
  const rates = ratesPerSquareInch(area, '325.50', '75');
  const estimate = estimatePrintItem({ substrateId: 'roll', width: 54, height: 1800 }, [{ id: 'roll', ...rates }]);
  assert.equal(estimate.materialAndMachineCost, 325.5);
  assert.equal(estimate.totalMinutes, 75);
});

test('sheet rates use the full area, including fractional dimensions', () => {
  const area = materialArea({ length: '48.5', lengthUnit: 'in', width: '2', widthUnit: 'ft' });
  assert.equal(area, 1164);
  assert.equal(materialArea({ length: '48.5', lengthUnit: 'in', width: '24', widthUnit: 'in' }), area);
  assert.deepEqual(ratesPerSquareInch(area, '11.64', '5.82'), {
    costPerSquareInch: 0.01, timePerSquareInch: 0.005,
  });
});

test('blank totals leave rates untouched while zero is applied', () => {
  assert.deepEqual(ratesPerSquareInch(144, '1.44', ''), { costPerSquareInch: 0.01 });
  assert.deepEqual(ratesPerSquareInch(144, '', '0'), { timePerSquareInch: 0 });
  assert.equal(ratesPerSquareInch(144, '', ''), null);
});

test('invalid dimensions and totals cannot produce rates', () => {
  for (const length of ['', '0', '-2', 'invalid', Infinity]) {
    const area = materialArea({ length, lengthUnit: 'ft', width: '54', widthUnit: 'in' });
    assert.equal(area, null);
    assert.equal(ratesPerSquareInch(area, '25', '20'), null);
  }
  assert.equal(ratesPerSquareInch(144, '-1', '20'), null);
  assert.equal(ratesPerSquareInch(144, '25', Infinity), null);
});
