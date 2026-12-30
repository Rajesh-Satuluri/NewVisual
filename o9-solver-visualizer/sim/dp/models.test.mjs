// Steps 1.4–1.5 — statistical models, checked against hand-worked tables.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fitModel, eligible, MODELS } from './models.js';
import { round } from './util.js';
const r4 = a => a.map(v => round(v, 4));

const Y = [10, 12, 11, 13, 14, 12];

test('naïve: fitted is the previous value, forecast repeats the last value', () => {
  const m = fitModel('naive', Y, {}, 3);
  assert.deepEqual(m.fitted, [null, 10, 12, 11, 13, 14]);
  assert.deepEqual(m.forecast, [12, 12, 12]);
});

test('seasonal naïve (m = 3): fitted is the value 3 periods back, forecast replays the last season', () => {
  const m = fitModel('seasonalNaive', Y, { m: 3 }, 5);
  assert.deepEqual(m.fitted, [null, null, null, 10, 12, 11]);
  assert.deepEqual(m.forecast, [13, 14, 12, 13, 14]);
});

test('moving average (k = 3) by hand', () => {
  const m = fitModel('movingAverage', Y, { k: 3 }, 2);
  assert.deepEqual(r4(m.fitted.slice(3)), [11, 12, 12.6667]);
  assert.deepEqual(r4(m.forecast), [13, 13]);
});

test('too-short history is refused, and eligible() says so', () => {
  assert.throws(() => fitModel('seasonalNaive', [1, 2, 3], { m: 12 }));
  assert.equal(eligible('seasonalNaive', Array(12).fill(1)), false);
  assert.equal(eligible('seasonalNaive', Array(13).fill(1)), true);
});

test('every registered model has a label, family and default params', () => {
  for (const [k, s] of Object.entries(MODELS)) {
    assert.equal(typeof s.label, 'string', k); assert.equal(typeof s.family, 'string', k); assert.equal(typeof s.params, 'object', k);
  }
});
