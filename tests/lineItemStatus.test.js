import assert from 'node:assert/strict';
import test from 'node:test';
import { LINE_ITEM_TYPES, LINE_ITEM_STATUSES } from '../src/lib/constants.js';
import { parseLineItemsCsv } from '../src/lib/lineItemCsv.js';
import { LINE_ITEM_DEFAULTS } from '../src/lib/lineItemDefaults.js';

for (const type of LINE_ITEM_TYPES) {
  test(`${type} items default to open and accept the shared CSV statuses`, () => {
    assert.equal(LINE_ITEM_DEFAULTS[type].status, 'open');
    const parse = status => parseLineItemsCsv(`type,name,status\n${type},Example,${status}`)[0];
    assert.equal(parse('').status, 'open');
    for (const status of LINE_ITEM_STATUSES) {
      assert.equal(parse(status.toUpperCase()).status, status);
    }
    assert.throws(() => parse('invalid'), /status must be one of/);
  });
}
