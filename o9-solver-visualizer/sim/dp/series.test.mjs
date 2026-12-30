// Step 1.1 — the illustrative dataset. Run: node --test sim/dp/series.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeDataset, DATASET, HISTORY, HORIZON, LABELS, ITEMS, OUTLIER, NPI_LAUNCH, PROMO_MONTHS } from './series.js';
import { mean, sum } from './util.js';

const byItem = (ds, item) => ds.series.filter(s => s.item === item);
const itemTotal = (ds, item) => byItem(ds, item).reduce((acc, s) => acc.map((v, t) => v + s.history[t]), Array(HISTORY).fill(0));

test('same seed gives the identical dataset; a different seed differs', () => {
  assert.deepEqual(makeDataset(7), makeDataset(7));
  assert.notDeepEqual(makeDataset(7).series[0].history, makeDataset(8).series[0].history);
});

test('shape: 13 leaves, 36 months of history, drivers cover history + horizon', () => {
  assert.equal(DATASET.series.length, 13);
  assert.equal(LABELS.length, HISTORY + HORIZON);
  assert.equal(LABELS[0], 'Jan Y1'); assert.equal(LABELS[47], 'Dec Y4');
  for (const s of DATASET.series) {
    assert.equal(s.history.length, HISTORY, s.id);
    assert.ok(s.history.every(v => Number.isInteger(v) && v >= 0), s.id + ' non-negative integers');
    for (const d of Object.values(s.drivers)) assert.equal(d.length, HISTORY + HORIZON, s.id);
  }
  assert.equal(new Set(DATASET.series.map(s => s.id)).size, 13, 'ids unique');
  assert.deepEqual([...new Set(DATASET.series.map(s => s.item))].sort(), ITEMS.map(i => i.item).sort());
});

test('seasonal: CITY-BIKE summer months beat winter months every year', () => {
  const y = itemTotal(DATASET, 'CITY-BIKE');
  for (let yr = 0; yr < 3; yr++) {
    const summer = mean(y.slice(yr * 12 + 5, yr * 12 + 8)), winter = mean(y.slice(yr * 12, yr * 12 + 2));
    assert.ok(summer > 2 * winter, `year ${yr + 1}: ${summer} vs ${winter}`);
  }
});

test('trend: E-BIKE year 3 is well above year 1', () => {
  const y = itemTotal(DATASET, 'E-BIKE');
  assert.ok(sum(y.slice(24, 36)) > 1.8 * sum(y.slice(0, 12)));
});

test('promo: KIDS-BIKE promo months average clearly above non-promo months', () => {
  const y = itemTotal(DATASET, 'KIDS-BIKE');
  const promo = [], base = [];
  y.forEach((v, t) => (PROMO_MONTHS.has(t) ? promo : t % 12 === 11 ? [] : base).push(v));
  assert.ok(mean(promo) > 1.4 * mean(base), `${mean(promo)} vs ${mean(base)}`);
});

test('stable: HELMET has exactly one injected outlier, about 3× its neighbours', () => {
  const y = itemTotal(DATASET, OUTLIER.item);
  const others = y.filter((_, t) => t !== OUTLIER.t);
  assert.ok(y[OUTLIER.t] > 2.4 * mean(others));
  assert.ok(Math.max(...others) < 1.4 * mean(others), 'no other spikes');
});

test('intermittent: SPARE-WHEEL is zero in at least half the months', () => {
  const y = byItem(DATASET, 'SPARE-WHEEL')[0].history;
  assert.ok(y.filter(v => v === 0).length >= 18);
  assert.ok(y.some(v => v > 0));
});

test('new product: E-KIT sells nothing before launch, something after', () => {
  for (const s of byItem(DATASET, 'E-KIT')) {
    assert.ok(s.history.slice(0, NPI_LAUNCH).every(v => v === 0), s.id);
    assert.equal(s.firstSale, NPI_LAUNCH, s.id);
  }
});

test('hierarchy shares drift: CITY-BIKE online share grows from year 1 to year 3', () => {
  const online = DATASET.series.filter(s => s.item === 'CITY-BIKE' && s.channel === 'ONLINE');
  const tot = itemTotal(DATASET, 'CITY-BIKE');
  const share = (a, b) => sum(online.flatMap(s => s.history.slice(a, b))) / sum(tot.slice(a, b));
  assert.ok(share(24, 36) > share(0, 12) + 0.06);
});
