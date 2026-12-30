// Step 2.6 — slicing and the slice recommender.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { seasonalProfile, promoResponse, adjustedEta2, recommendSlices, globalVsSliced } from './slicing.js';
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
