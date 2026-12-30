// Step 1.8 — parameter search, backtesting and best fit.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { optimize, holdout, rollingOrigin, candidatesFor, bestFit, inSampleMse } from './backtest.js';
import { fitModel } from './models.js';
import { profile } from './segmentation.js';
import { cleanse } from './outliers.js';
import { DATASET } from './series.js';
import { round } from './util.js';

test('in-sample MSE by hand: naïve on 1, 3, 2 → errors 2, −1 → MSE 2.5', () => {
  assert.equal(inSampleMse([1, 3, 2], fitModel('naive', [1, 3, 2]).fitted), 2.5);
});

test('parameter search: noisy flat series → small α; a level shift → large α', () => {
  const noisy = [100, 112, 90, 108, 93, 110, 91, 107, 95, 109, 92, 106];
  const shift = [10, 10, 11, 10, 10, 50, 51, 50, 50, 51, 50, 50];
  assert.ok(optimize('ses', noisy).params.alpha <= 0.2);
  assert.ok(optimize('ses', shift).params.alpha >= 0.8);
  assert.equal(optimize('ses', noisy).tried, 9);
});

test('holdout by hand: naïve on 1…10, h = 2 → forecasts 8, 8 vs 9, 10 → WMAPE 3/19', () => {
  const r = holdout([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 'naive', {}, 2);
  assert.deepEqual(r.forecast, [8, 8]); assert.deepEqual(r.actual, [9, 10]);
  assert.equal(r.score.wmape, 3 / 19);
});

test('rolling origin by hand: naïve on 1…8, 2 origins, h = 2', () => {
  // cut 5: train 1..5 → 5,5 vs 6,7 ; cut 6: train 1..6 → 6,6 vs 7,8
  const r = rollingOrigin([1, 2, 3, 4, 5, 6, 7, 8], 'naive', {}, { origins: 2, h: 2 });
  assert.deepEqual(r.runs.map(x => x.cut), [5, 6]);
  assert.deepEqual(r.runs.map(x => x.forecast), [[5, 5], [6, 6]]);
  assert.equal(r.score.wmape, (1 + 2 + 1 + 2) / (6 + 7 + 7 + 8));
  assert.deepEqual(r.byLag.map(l => round(l.wmape, 6)), [round(2 / 13, 6), round(4 / 15, 6)]);   // lag 2 is worse
  assert.equal(r.score.cumulative, (3 + 3) / (13 + 15));
});

test('rules by segment', () => {
  const seasonal = candidatesFor({ lifecycle: 'mature', demandClass: 'smooth', seasonality: { flag: true }, trend: { flag: false } });
  assert.ok(seasonal.candidates.includes('holtWinters') && !seasonal.candidates.includes('croston'));
  const inter = candidatesFor({ lifecycle: 'mature', demandClass: 'intermittent', seasonality: { flag: false }, trend: { flag: false } });
  assert.ok(inter.candidates.includes('croston') && !inter.candidates.includes('holtWinters'));
  assert.equal(inter.metric, 'cumulative');
  assert.ok(candidatesFor({ lifecycle: 'mature', demandClass: 'smooth', seasonality: { flag: false }, trend: { flag: false } }, { hasDrivers: true }).candidates.includes('causal'));
  for (const c of [seasonal, inter]) assert.ok(c.candidates.includes('naive'), 'naïve always present as the baseline');
});

// Run best fit the way the pipeline will: cleanse, profile, rule, fit.
function runSeries(id) {
  const s = DATASET.series.find(x => x.id === id);
  const y0 = s.archetype === 'intermittent' ? s.history : cleanse(s.history).corrected;
  const p = profile(y0);
  const y = p.lifecycle === 'npi' ? y0.slice(s.firstSale) : y0;
  const rule = candidatesFor(p, { hasDrivers: s.drivers.promo.some(v => v) });
  return bestFit(y, rule.candidates, { metric: rule.metric, fixedFor: { causal: { drivers: { promo: s.drivers.promo, price: s.drivers.price, holiday: s.drivers.holiday } } } });
}

test('dataset: the winning model family matches each archetype and beats naïve', () => {
  const expect = {
    'CITY-BIKE@DC-SOUTH/RETAIL': ['holtWinters', 'holtWintersMult', 'seasonalNaive'],
    'E-BIKE@DC-NORTH/RETAIL': ['holt', 'arima'],
    'KIDS-BIKE@DC-NORTH/RETAIL': ['causal'],
    'HELMET@DC-NORTH/RETAIL': ['ses', 'movingAverage', 'arima'],
  };
  for (const [id, fams] of Object.entries(expect)) {
    const r = runSeries(id);
    assert.ok(fams.includes(r.winner.name), `${id}: ${r.winner.name}`);
    const naive = r.ranking.find(x => x.name === 'naive');
    assert.ok(r.winner.score < naive.score, `${id} beats naïve`);
    assert.equal(r.forecast.length, 12);
  }
});

test('dataset: intermittent SPARE-WHEEL is scored on cumulative error, so forecasting zero does not win', () => {
  const r = runSeries('SPARE-WHEEL@DC-NORTH/RETAIL');
  assert.equal(r.metric, 'cumulative');
  assert.notEqual(r.winner.name, 'naive');
  assert.ok(r.forecast[0] > 0);
  // Under plain WMAPE the zero forecast would have looked best — the trap.
  const naive = r.ranking.find(x => x.name === 'naive');
  assert.ok(naive.wmape <= Math.min(...r.ranking.filter(x => x.eligible).map(x => x.wmape)));
});

test('ensemble averages the top three, and "auto" uses it only when it backtests better', () => {
  const r = runSeries('E-KIT@DC-SOUTH/RETAIL');
  assert.equal(r.ensemble.members.length, 3);
  const s = DATASET.series.find(x => x.id === 'E-KIT@DC-SOUTH/RETAIL');
  const y = s.history.slice(s.firstSale);
  const auto = bestFit(y, ['naive', 'movingAverage', 'ses', 'holt'], { selection: 'auto' });
  assert.equal(auto.chosen, auto.ensemble.score < auto.winner.score ? 'ensemble' : auto.winner.name);
});
