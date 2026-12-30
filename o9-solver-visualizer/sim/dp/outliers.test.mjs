// Step 1.2 — outlier detection and correction, checked by hand.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { zScore, iqr, rolling, correct, cleanse } from './outliers.js';
import { DATASET, OUTLIER } from './series.js';

// Hand-worked series: level ~100, one spike of 400 at t=5.
const Y = [100, 104, 98, 102, 96, 400, 101, 99, 103, 97];

test('IQR fences by hand: Q1 = 98.25, Q3 = 102.75, IQR = 4.5 → [91.5, 109.5]', () => {
  const d = iqr(Y);
  assert.equal(d.q1, 98.25); assert.equal(d.q3, 102.75);
  assert.equal(d.lower[0], 91.5); assert.equal(d.upper[0], 109.5);
  assert.deepEqual(d.flags.map((f, t) => f ? t : -1).filter(t => t >= 0), [5]);
});

test('z-score (k=3) misses the spike because the spike inflates the sd (masking)', () => {
  // mean 130, sd ≈ 94.9 → upper band ≈ 414.8 > 400
  const d = zScore(Y);
  assert.equal(d.center[0], 130);
  assert.ok(Math.abs(d.upper[0] - 414.75) < 0.1, String(d.upper[0]));
  assert.equal(d.flags.filter(Boolean).length, 0);
  // At k = 2 it is caught.
  assert.deepEqual(zScore(Y, 2).flags.map((f, t) => f ? t : -1).filter(t => t >= 0), [5]);
});

test('rolling band excludes the point itself, so the spike is flagged and neighbours are not', () => {
  const d = rolling(Y, { half: 3, k: 2.5 });
  // neighbours of t=5: 102,96? → indices 2,3,4,6,7,8 = 98,102,96,101,99,103 → mean 99.833
  assert.ok(Math.abs(d.center[5] - 99.8333) < 1e-3);
  assert.equal(d.flags[5], true);
  // Neighbour windows contain the spike, so they widen and stay unflagged — no false positives.
  assert.deepEqual(d.flags.map((f, t) => f ? t : -1).filter(t => t >= 0), [5]);
});

test('corrections: cap clips to the band, expected uses the centre, interpolate averages neighbours', () => {
  const d = iqr(Y);
  assert.deepEqual(correct(Y, d, 'cap').changes, [{ t: 5, from: 400, to: 110 }]);   // 109.5 → 110
  assert.deepEqual(correct(Y, d, 'expected').changes, [{ t: 5, from: 400, to: 101 }]); // (98.25+102.75)/2 = 100.5 → 101 (round half up)
  assert.deepEqual(correct(Y, d, 'interpolate').changes, [{ t: 5, from: 400, to: 99 }]); // (96+101)/2 = 98.5 → 99
  assert.deepEqual(correct(Y, d, 'cap').corrected.filter((_, t) => t !== 5), Y.filter((_, t) => t !== 5));
});

test('global methods flag genuine seasonal peaks; the rolling band does not', () => {
  const season = [50, 55, 80, 110, 140, 160, 165, 150, 110, 80, 60, 65];
  const y = [...season, ...season.map(v => v + 5)];
  // With a tight global band, summer peaks look "abnormal" …
  assert.ok(zScore(y, 1.2).flags.filter(Boolean).length >= 4);
  // … while the rolling band follows the season and flags nothing.
  assert.equal(rolling(y).flags.filter(Boolean).length, 0);
});

test('on the dataset, the default rolling cleanse finds the injected HELMET error and nothing else', () => {
  for (const s of DATASET.series.filter(s => s.item === OUTLIER.item)) {
    const r = cleanse(s.history, { detector: 'rolling', correction: 'expected' });
    assert.deepEqual(r.changes.map(c => c.t), [OUTLIER.t], s.id);
    assert.ok(r.changes[0].to < r.changes[0].from / 2, s.id);
  }
  // No false alarms on the smooth archetypes.
  for (const s of DATASET.series.filter(s => ['seasonal', 'trend', 'npi'].includes(s.archetype))) {
    assert.equal(rolling(s.history).flags.filter(Boolean).length, 0, s.id);
  }
});

test('promotion lifts look like outliers unless the promo driver marks them as known', () => {
  const kb = DATASET.series.find(s => s.id === 'KIDS-BIKE@DC-NORTH/RETAIL');
  const blind = rolling(kb.history, { half: 4, k: 3 }).flags.map((f, t) => f ? t : -1).filter(t => t >= 0);
  assert.ok(blind.length >= 3 && blind.every(t => kb.drivers.promo[t] === 1), 'flags are the promo months: ' + blind);
  // Promo and Christmas are known causes; once marked, none of those months is flagged.
  const known = kb.drivers.promo.map((p, t) => p || kb.drivers.holiday[t]);
  const aware = rolling(kb.history, { skip: known }).flags.map((f, t) => f ? t : -1).filter(t => t >= 0);
  assert.ok(aware.every(t => !known[t]), 'no known-cause month flagged: ' + aware);
  assert.ok(aware.length < blind.length);
});
