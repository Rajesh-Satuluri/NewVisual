// Step 2.6 — slicing and the slice recommender.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { seasonalProfile, promoResponse, adjustedEta2, recommendSlices, globalVsSliced, sliceScoreComponents, sliceSizes, minMaxRescale, compositeScore, documentedSliceRanking, IMBALANCE_BOOST_ABOVE } from './slicing.js';
import { PANEL } from './panel.js';
import { round } from '../util.js';

test('adjusted η² by hand', () => {
  assert.equal(adjustedEta2([1, 1, 3, 3], ['a', 'a', 'b', 'b']), 1);                    // groups explain everything
  assert.equal(round(adjustedEta2([1, 2, 3, 4], ['a', 'b', 'a', 'b']), 9), -0.2);       // η² 0.2, adjusted 1 − 0.8·3/2
  assert.equal(adjustedEta2([1, 2, 3], ['a', 'a', 'a']), 0);
});

test('seasonal profile and promo response by hand', () => {
  assert.deepEqual(seasonalProfile([1, 3, 1, 3], 2), [0.5, 1.5]);
  const s = { history: [10, 10, 20, 10, 10, 30, 10], drivers: { promo: [0, 0, 1, 0, 0, 1, 0], holiday: [0, 0, 0, 0, 0, 0, 0] } };
  assert.equal(promoResponse(s), 2.5);   // median(20/10, 30/10)
  assert.equal(promoResponse({ ...s, drivers: { ...s.drivers, promo: s.drivers.promo.map(() => 0) } }), null);
});

test('recommender: a ranked list with supporting statistics; item leads (items respond differently to promos)', () => {
  const r = recommendSlices(PANEL.series);
  assert.deepEqual(r.map(x => x.attr), ['item', 'region', 'store']);
  assert.ok(r[0].promoResponseExplained > 0.3, 'items respond differently to promotions');
  assert.ok(r[2].score < 0.1, 'stores within a region behave alike');
  for (const x of r) for (const k of ['slices', 'minSeriesPerSlice', 'seasonalityExplained', 'promoResponseExplained', 'score']) assert.ok(k in x, k);
  // A minimum slice size the stores cannot meet makes them ineligible.
  const strict = recommendSlices(PANEL.series, ['region', 'store'], { minSeriesPerSlice: 6 });
  assert.equal(strict.find(x => x.attr === 'store').eligible, false);
  assert.match(strict.find(x => x.attr === 'store').note, /too little/);
});

test('validation agrees with the recommender: slicing by item beats the global model; by store it loses (too little data per slice)', () => {
  const item = globalVsSliced(PANEL.series, 'item');
  const store = globalVsSliced(PANEL.series, 'store');
  assert.ok(item.sliced.wmape < item.global.wmape, `item ${item.sliced.wmape} vs global ${item.global.wmape}`);
  assert.ok(store.sliced.wmape > store.global.wmape, `store ${store.sliced.wmape} vs global ${store.global.wmape}`);
  assert.deepEqual(item.models, { global: 1, sliced: 5 });
  assert.deepEqual(Object.keys(store.sliced.bySlice), ['N1', 'N2', 'N3', 'S1', 'S2', 'S3']);
});

test('documented Slice Recommender components by hand (Guide formulas)', () => {
  // Sizes 18, 6, 3, 2, 1 (30 intersections): mean 6, median 3, Q1 2, Q3 6, max 18.
  const c = sliceScoreComponents([18, 6, 3, 2, 1]);
  assert.equal(c.medianBalance, 0.5);
  assert.equal(round(c.iqrScore, 6), round(4 / 6, 6));
  assert.equal(round(c.imbalancePenalty, 6), round(18 / 30 + 18 / 6, 6));
  assert.equal(round(c.sliceCountPenalty, 6), round(5 / 30, 6));
  assert.equal(round(c.shapePenalty, 6), round(0.7 * c.skew + 0.3 * c.kurt + 3, 6));
  assert.ok(c.skew > 1, 'one big slice → right-skewed sizes');
  // Equal slices: balance 1, no spread, no shape beyond max/mean = 1.
  const e = sliceScoreComponents([6, 6, 6, 6, 6]);
  assert.deepEqual([e.medianBalance, e.iqrScore, e.skew, e.kurt, e.shapePenalty], [1, 0, 0, 0, 1]);
  // The ×2 boost applies only to max / mean and only above 45,000.
  const big = sliceScoreComponents([50000, 10000, 10000]), small = sliceScoreComponents([5, 1, 1]);
  assert.equal(IMBALANCE_BOOST_ABOVE, 45000);
  assert.equal(round(big.imbalancePenalty, 6), round(50000 / 70000 + 2 * 50000 / (70000 / 3), 6));
  assert.equal(round(small.imbalancePenalty, 6), round(5 / 7 + 5 / (7 / 3), 6));
});

test('MinMax rescale to 1–99 and the documented ranking on the balanced panel', () => {
  assert.deepEqual(minMaxRescale([-3, -2, -1]), [1, 50, 99]);
  assert.deepEqual(minMaxRescale([2, 2]), [1, 1]);
  assert.deepEqual(sliceSizes(PANEL.series, ['region', 'item']), Array(10).fill(3));
  const r = documentedSliceRanking(PANEL.series);
  const by = Object.fromEntries(r.map(x => [x.label, x]));
  // Every slicing of this panel is perfectly balanced, so only max/total and slices/intersections differ.
  for (const x of r) { assert.equal(x.medianBalance, 1); assert.equal(x.iqrScore, 0); assert.equal(x.skew, 0); }
  assert.equal(round(by.item.composite, 9), round(by.store.composite, 9), 'item and store tie under equal weights');
  assert.equal(r[0].label, 'item'); assert.equal(r.at(-1).label, 'store × item');
  assert.equal(by.item.scaled, 99); assert.equal(by['store × item'].scaled, 1);
  assert.ok(by.region.scaled < by['region × item'].scaled, 'one dominant half-panel slice is penalised more than ten small slices');
  assert.equal(compositeScore(by.region), by.region.composite);
});
