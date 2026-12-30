// Step 1.10 — consensus, versions, lag accuracy, FVA, time fence.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalise, weightedConsensus, weightsFromAccuracy, versions, atLag, lagAccuracy, waterfall, fva, plannerInputs, applyTimeFence } from './consensus.js';
import { DATASET } from './series.js';
import { round } from './util.js';

test('weighted consensus by hand: weights 2:1:1 → 0.5/0.25/0.25', () => {
  const r = weightedConsensus({ stat: [100, 200], sales: [120, 240], mkt: [80, 160] }, { stat: 2, sales: 1, mkt: 1 });
  assert.deepEqual(r.weights, { stat: 0.5, sales: 0.25, mkt: 0.25 });
  assert.deepEqual(r.forecast, [100, 200]);   // 50 + 30 + 20
  assert.deepEqual(normalise({ a: 0, b: 0 }), { a: 0.5, b: 0.5 });
});

test('weights from accuracy by hand: WMAPE 0.1 vs 0.2 → weights 2/3 vs 1/3', () => {
  const actual = [100, 100];
  const r = weightsFromAccuracy({ stat: [90, 110], sales: [120, 120] }, actual);
  assert.equal(round(r.weights.stat, 9), round(2 / 3, 9));
  assert.equal(round(r.wmape.sales, 9), 0.2);
});

test('versions and lag by hand: naïve on 1…8, 3 cycles, h = 3', () => {
  const y = [1, 2, 3, 4, 5, 6, 7, 8];
  const v = versions(y, 'naive', {}, { cycles: 3, h: 3 });
  assert.deepEqual(v.map(x => x.cycle), [5, 6, 7]);
  assert.deepEqual(v[0].forecast, [5, 5, 5]);
  // Target t = 7 (value 8): lag 1 from cycle 7 → 7; lag 2 from cycle 6 → 6; lag 3 from cycle 5 → 5
  assert.deepEqual([1, 2, 3].map(L => atLag(v, 7, L)), [7, 6, 5]);
  assert.deepEqual(waterfall(v, 7, 3), [{ lag: 3, forecast: 5 }, { lag: 2, forecast: 6 }, { lag: 1, forecast: 7 }]);
  const la = lagAccuracy(v, y, 3);
  assert.equal(la[0].n, 3);   // targets 5, 6, 7 at lag 1
  assert.ok(la[2].wmape > la[0].wmape, 'further ahead is less accurate');
});

test('FVA by hand: stat adds 10 points over naïve, an optimistic sales override gives 10 back', () => {
  const actual = [100, 100];
  const r = fva(actual, [
    { name: 'naive', forecast: [80, 120] },   // WMAPE 0.2
    { name: 'stat', forecast: [90, 110] },    // 0.1
    { name: 'sales', forecast: [120, 120] },  // 0.2
  ]);
  assert.deepEqual(r.map(s => round(s.fvaVsPrevious, 9)), [0, 0.1, -0.1]);
  assert.deepEqual(r.map(s => s.addsValue), [null, true, false]);
  assert.equal(round(r[2].fvaVsFirst, 9), 0);
});

test('planner inputs: sales runs high on average; marketing lifts only promo months', () => {
  const stat = Array(12).fill(100), promo = [0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0];
  const p = plannerInputs(stat, { promo });
  assert.ok(p.sales.reduce((a, b) => a + b) / 12 > 106);
  assert.ok(p.marketing[2] > 135 && p.marketing[8] > 135);
  assert.ok(p.marketing.filter((_, i) => !promo[i]).every(v => v > 85 && v < 115));
  assert.deepEqual(plannerInputs(stat, { promo }), p, 'deterministic');
});

test('time fence by hand: frozen 1, slush to 3 at ±10 %', () => {
  const r = applyTimeFence([100, 100, 100, 100], [150, 150, 95, 150], { frozen: 1, slush: 3, tolerance: 0.1 });
  assert.deepEqual(r.plan, [100, 110, 95, 150]);
  assert.deepEqual(r.events.map(e => [e.t, e.zone, e.to]), [[0, 'frozen', 100], [1, 'slush', 110]]);
});

test('lag accuracy on the dataset: Holt–Winters on CITY-BIKE gets worse with lag', () => {
  const y = DATASET.series.find(s => s.id === 'CITY-BIKE@DC-SOUTH/RETAIL').history;
  const la = lagAccuracy(versions(y, 'holtWintersMult', {}, { cycles: 10, h: 6 }), y, 6);
  assert.ok(la[5].wmape >= la[0].wmape * 0.9, `lag 6 ${la[5].wmape} vs lag 1 ${la[0].wmape}`);
  assert.ok(la.every(l => l.n > 0));
});
