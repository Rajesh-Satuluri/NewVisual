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

test('SES (α = 0.5) by hand: levels 10, 11, 11, 12, 13, 12.5', () => {
  const m = fitModel('ses', Y, { alpha: 0.5 }, 2);
  assert.deepEqual(m.state.level, [10, 11, 11, 12, 13, 12.5]);
  assert.deepEqual(m.fitted, [null, 10, 11, 11, 12, 13]);
  assert.deepEqual(m.forecast, [12.5, 12.5]);
  // Weights α(1−α)^i: 0.5, 0.25, 0.125 …
  assert.deepEqual(m.state.weights.slice(0, 3), [0.5, 0.25, 0.125]);
});

test('Holt (α = β = 0.5) by hand on 10, 12, 11, 13', () => {
  const m = fitModel('holt', [10, 12, 11, 13], { alpha: 0.5, beta: 0.5 }, 2);
  assert.deepEqual(m.fitted, [null, 12, 14, 13.75]);
  assert.deepEqual(m.state.level, [10, 12, 12.5, 13.375]);
  assert.deepEqual(m.state.trend, [2, 2, 1.25, 1.0625]);
  assert.deepEqual(m.forecast, [14.4375, 15.5]);
});

test('Holt follows a perfect line exactly', () => {
  assert.deepEqual(fitModel('holt', [10, 12, 14, 16], { alpha: 0.5, beta: 0.5 }, 2).forecast, [18, 20]);
});

test('Holt–Winters additive (m = 2, α = β = γ = 0.5) by hand', () => {
  const y = [10, 20, 12, 22, 14, 24];
  const m = fitModel('holtWinters', y, { alpha: 0.5, beta: 0.5, gamma: 0.5, m: 2 }, 2);
  assert.deepEqual(m.fitted, [null, null, 11, 22.75, 13.6875, 24.546875]);
  assert.deepEqual(m.state.season, [-5, 5, -4.75, 4.8125, -4.671875, 4.67578125]);
  assert.deepEqual(m.forecast, [15.79296875, 26.14453125]);
});

test('Holt–Winters multiplicative reproduces an exact multiplicative pattern', () => {
  const y = [50, 150, 50, 150, 50, 150, 50, 150];
  const m = fitModel('holtWintersMult', y, { alpha: 0.4, beta: 0.2, gamma: 0.3, m: 2 }, 4);
  const near = a => a.map(v => round(v, 9));
  assert.deepEqual(near(m.fitted.slice(2)), [50, 150, 50, 150, 50, 150]);
  assert.deepEqual(near(m.forecast), [50, 150, 50, 150]);
  assert.deepEqual(m.state.season.slice(0, 2), [0.5, 1.5]);
});

test('Croston (α = 0.5) by hand on 0, 0, 6, 0, 4, 0, 0, 8', () => {
  const m = fitModel('croston', [0, 0, 6, 0, 4, 0, 0, 8], { alpha: 0.5 }, 1);
  assert.deepEqual(m.fitted, [null, null, null, 2, 2, 2, 2, 2]);
  assert.deepEqual(m.state.sizes, [6, 5, 6.5]);
  assert.deepEqual(m.state.intervals, [3, 2.5, 2.75]);
  assert.equal(round(m.forecast[0], 6), round(6.5 / 2.75, 6));
});

test('smoothing on the dataset: Holt–Winters captures CITY-BIKE seasonality, SES cannot', async () => {
  const { DATASET } = await import('./series.js');
  const y = DATASET.series.find(s => s.id === 'CITY-BIKE@DC-NORTH/RETAIL').history;
  const hw = fitModel('holtWinters', y, {}, 12).forecast, flat = fitModel('ses', y, {}, 12).forecast;
  assert.ok(hw[6] > 2 * hw[0], 'July forecast well above January');
  assert.equal(new Set(flat).size, 1, 'SES forecast is flat');
});
