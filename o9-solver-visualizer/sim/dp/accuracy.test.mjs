// Step 1.7 — accuracy metrics by hand.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scorecard, mape, wmape, pairs } from './accuracy.js';
import { round } from './util.js';

const A = [100, 50, 10, 40], F = [90, 60, 20, 40];   // errors −10, +10, +10, 0

test('scorecard by hand', () => {
  const s = scorecard(A, F);
  assert.equal(s.n, 4);
  assert.equal(s.mad, 7.5);                     // 30 / 4
  assert.equal(round(s.mape, 9), 0.325);        // (0.1 + 0.2 + 1.0 + 0) / 4
  assert.equal(s.wmape, 0.15);                  // 30 / 200
  assert.equal(s.bias, 0.05);                   // +10 / 200 → over-forecast
  assert.equal(round(s.trackingSignal, 4), 1.3333); // 10 / 7.5
  assert.equal(round(s.rmse, 4), round(Math.sqrt(300 / 4), 4));
  assert.equal(s.accuracy, 0.85);
});

test('the MAPE trap: one small item dominates MAPE but barely moves WMAPE', () => {
  // The 10-unit period contributes 1.0 of the 1.3 MAPE sum, but only 10 of 30 error units.
  assert.ok(mape(A, F).value > 2 * wmape(A, F));
});

test('zero actuals: MAPE skips them and says so; WMAPE still counts their error', () => {
  const r = mape([0, 10], [5, 10]);
  assert.equal(r.value, 0); assert.equal(r.skipped, 1);
  assert.equal(wmape([0, 10], [5, 10]), 0.5);
});

test('null entries (e.g. fitted values before start-up) are skipped', () => {
  assert.deepEqual(pairs([1, 2, 3], [null, 2, 4]).map(p => p.t), [1, 2]);
  assert.equal(scorecard([1, 2, 3], [null, 2, 4]).n, 2);
});

test('bias sign: forecasting high is positive, low is negative', () => {
  assert.ok(scorecard([10, 10], [12, 12]).bias > 0);
  assert.ok(scorecard([10, 10], [8, 8]).bias < 0);
});
