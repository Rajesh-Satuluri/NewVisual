// Step 1.6 — correlation, regression, causal model and ARIMA(p, d, 0).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pearson, crossCorrelation, ols, difference, stationarity, arFit, arima } from './regression.js';
import { fitModel } from './models.js';
import { DATASET, HISTORY, HORIZON, PROMO_MONTHS } from './series.js';
import { round } from './util.js';

test('pearson by hand', () => {
  assert.equal(pearson([1, 2, 3], [2, 4, 6]), 1);
  assert.equal(pearson([1, 2, 3], [6, 4, 2]), -1);
  assert.equal(round(pearson([1, 2, 3, 4], [1, 3, 2, 4]), 4), 0.8);
});

test('cross-correlation finds a 2-period leading indicator', () => {
  const x = [1, 5, 2, 8, 3, 9, 4, 7, 2, 6, 1, 5];
  const y = [0, 0, ...x.slice(0, 10)];            // y copies x two periods later
  const r = crossCorrelation(x, y, 4);
  assert.equal(r.bestLag, 2); assert.equal(round(r.bestR, 9), 1);
});

test('OLS recovers y = 3 + 2·x1 − x2 exactly with R² = 1', () => {
  const X = [[1, 2], [2, 1], [3, 5], [4, 3], [5, 8], [6, 2]];
  const y = X.map(([a, b]) => 3 + 2 * a - b);
  const r = ols(X, y, ['x1', 'x2']);
  assert.deepEqual(r.beta.map(v => round(v, 9)), [3, 2, -1]);
  assert.equal(round(r.r2, 9), 1);
  assert.deepEqual(r.coef.map(c => c.name), ['intercept', 'x1', 'x2']);
});

test('OLS by hand with noise: slope 0.7, intercept 1.5 on (1,2) (2,3) (3,4) (4,4.5) (5,5)?', () => {
  // x̄ = 3, ȳ = 3.7, Sxy = 7.5? -> compute: Σ(x−3)(y−3.7) = (−2)(−1.7)+(−1)(−.7)+0+(1)(.8)+(2)(1.3) = 3.4+.7+.8+2.6 = 7.5; Sxx = 10
  const r = ols([[1], [2], [3], [4], [5]], [2, 3, 4, 4.5, 5]);
  assert.equal(round(r.beta[1], 9), 0.75); assert.equal(round(r.beta[0], 9), 1.45);
});

test('causal model on KIDS-BIKE: promo lifts demand, price lowers it, and the forecast knows future promos', () => {
  const s = DATASET.series.find(x => x.id === 'KIDS-BIKE@DC-NORTH/RETAIL');
  const m = fitModel('causal', s.history, { drivers: { promo: s.drivers.promo, price: s.drivers.price, holiday: s.drivers.holiday } }, HORIZON);
  const c = Object.fromEntries(m.state.regression.coef.map(k => [k.name, k.value]));
  assert.ok(c.promo > 20, 'promo coefficient ' + c.promo);
  assert.ok(c.holiday > 10, 'holiday coefficient ' + c.holiday);
  assert.ok(m.state.regression.r2 > 0.6, 'R² ' + m.state.regression.r2);
  const promoH = [...PROMO_MONTHS].filter(t => t >= HISTORY).map(t => t - HISTORY);
  const plain = m.forecast.filter((_, i) => !promoH.includes(i) && (HISTORY + i) % 12 !== 11);
  for (const i of promoH) assert.ok(m.forecast[i] > Math.max(...plain), `promo month ${i} beats every plain month`);
  assert.throws(() => fitModel('causal', s.history, { drivers: { promo: s.drivers.promo.slice(0, HISTORY) } }, HORIZON), /horizon/);
});

test('differencing by hand and stationarity hints', () => {
  assert.deepEqual(difference([1, 4, 9, 16, 25], 1), [3, 5, 7, 9]);
  assert.deepEqual(difference([1, 4, 9, 16, 25], 2), [2, 2, 2]);
  const e = DATASET.series.find(x => x.id === 'E-BIKE@DC-NORTH/RETAIL').history;
  assert.equal(stationarity(e).likelyStationary, false, 'trending series is not stationary');
  assert.equal(stationarity(difference(e, 1)).likelyStationary, true, 'its first difference is');
});

test('AR(1) recovers φ = 0.5 on a halving series; ARIMA(1,1,0) integrates the differences back', () => {
  const a = arFit([16, 8, 4, 2, 1], 1);
  assert.equal(round(a.c, 9), 0); assert.equal(round(a.phi[0], 9), 0.5);
  const m = arima([0, 16, 24, 28, 30, 31], { p: 1, d: 1 }, 2);   // differences 16, 8, 4, 2, 1
  assert.deepEqual(m.forecast.map(v => round(v, 9)), [31.5, 31.75]);
  assert.deepEqual(m.fitted.map(v => (v == null ? v : round(v, 9))), [null, null, 24, 28, 30, 31]);
});

test('causal model drops a constant driver and a perfectly collinear one, and reports both', () => {
  const y = [10, 30, 11, 31, 12, 32, 13, 33, 14, 34];
  const promo = [0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1];
  const price = promo.map(p => 199 - 20 * p);      // exact function of promo
  const flat = promo.map(() => 5);
  const m = fitModel('causal', y, { drivers: { promo, price, flat } }, 2);
  assert.deepEqual(m.state.dropped.map(d => d.name), ['flat', 'price']);
  assert.match(m.state.dropped[1].reason, /collinear/);
  assert.ok(m.forecast[1] - m.forecast[0] > 15, 'promo effect still learned');
});
