// Step 1.3 — segmentation, checked by hand and on the dataset.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { linearTrend, acf, intermittency, demandClass, abc, profile, segment } from './segmentation.js';
import { DATASET } from './series.js';

test('linear trend by hand: y = 2 + 3t is recovered exactly', () => {
  const r = linearTrend([2, 5, 8, 11, 14]);
  assert.equal(r.intercept, 2); assert.equal(r.slope, 3);
  assert.equal(r.tStat, Infinity); // perfect fit, zero residual error
});

test('acf by hand: an alternating series has acf(1) = −0.9 (n = 10)', () => {
  const y = [1, -1, 1, -1, 1, -1, 1, -1, 1, -1];
  assert.ok(Math.abs(acf(y, 1) - (-0.9)) < 1e-12);
  assert.ok(Math.abs(acf(y, 2) - 0.8) < 1e-12);
});

test('intermittency by hand: 12 months, 4 non-zero → ADI = 3; sizes 10,10,10,10 → CV² = 0', () => {
  const r = intermittency([0, 10, 0, 0, 10, 0, 0, 10, 0, 0, 10, 0]);
  assert.equal(r.adi, 3); assert.equal(r.cv2, 0); assert.equal(r.nonZero, 4);
  assert.equal(demandClass(r), 'intermittent');
  assert.equal(demandClass({ adi: 1, cv2: 0.1 }), 'smooth');
  assert.equal(demandClass({ adi: 1, cv2: 0.8 }), 'erratic');
  assert.equal(demandClass({ adi: 2, cv2: 0.8 }), 'lumpy');
});

test('ABC by hand: volumes 50/30/15/5 → A, A, B, C (share before 0, .5, .8, .95)', () => {
  const r = abc([{ id: 'a', volume: 50 }, { id: 'b', volume: 30 }, { id: 'c', volume: 15 }, { id: 'd', volume: 5 }]);
  assert.deepEqual(['a', 'b', 'c', 'd'].map(k => r[k].cls), ['A', 'A', 'B', 'C']);
  assert.equal(r.c.shareBefore, 0.8);
});

test('new-product leading zeros are ignored: profile starts at first sale', () => {
  const p = profile([0, 0, 0, 0, 5, 6, 7, 8]);
  assert.equal(p.activeMonths, 4); assert.equal(p.lifecycle, 'npi'); assert.equal(p.demandClass, 'smooth');
});

test('dataset: each archetype lands in its expected segment', () => {
  const seg = Object.fromEntries(segment(DATASET.series).map(r => [r.id, r]));
  const of = item => DATASET.series.filter(s => s.item === item).map(s => seg[s.id]);
  for (const r of of('CITY-BIKE')) assert.ok(r.seasonality.flag, r.id + ' seasonal');
  for (const r of of('E-BIKE')) { assert.equal(r.trend.direction, 'up', r.id); assert.ok(!r.seasonality.flag, r.id); }
  for (const r of of('KIDS-BIKE')) assert.ok(!r.seasonality.flag && !r.trend.flag, r.id + ' — promo lifts are not seasonality');
  for (const r of of('HELMET')) assert.equal(r.key.split(' ').slice(1).join(' '), 'smooth', r.id);
  for (const r of of('SPARE-WHEEL')) { assert.equal(r.demandClass, 'intermittent', r.id); assert.equal(r.variability, 'Z'); assert.equal(r.abc, 'C'); }
  for (const r of of('E-KIT')) { assert.equal(r.lifecycle, 'npi', r.id); assert.equal(r.seasonality.testable, false, 'one year cannot show a yearly cycle'); }
});
