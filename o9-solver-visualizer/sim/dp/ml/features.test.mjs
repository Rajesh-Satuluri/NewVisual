// Step 2.1 — features: lags by step, windows, calendar, drivers, encodings.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lagsFor, featureRow, designMatrix, encodeCategorical, bucketOf, DEFAULT_SPEC } from './features.js';
import { DATASET } from '../series.js';

const y = Array.from({ length: 30 }, (_, t) => 100 + t);   // y_t = 100 + t, easy to check

test('a step-h model only sees lags of h or more', () => {
  assert.deepEqual(lagsFor(1), [1, 2, 3, 12]);
  assert.deepEqual(lagsFor(6), [6, 7, 8, 12]);
  assert.deepEqual(lagsFor(13), [13, 14, 15, 24]);
  for (const h of [1, 3, 6, 12]) assert.ok(lagsFor(h).every(k => k >= h));
});

test('feature row by hand (t = 20, h = 1)', () => {
  const r = featureRow(y, 20, 1, {}, { ...DEFAULT_SPEC, drivers: [], categorical: null });
  assert.equal(r.lag_1, 119); assert.equal(r.lag_12, 108);
  assert.equal(r.window_3_lag_1_mean, 118);      // mean(117, 118, 119)
  assert.equal(r.window_6_lag_1_mean, 116.5);    // mean(114 … 119)
  assert.equal(r.month_of_year, 9); assert.equal(r.trend, 20);
});

test('feature row by hand (t = 20, h = 6): windows end at lag 6, nothing newer leaks in', () => {
  const r = featureRow(y, 20, 6, {}, { ...DEFAULT_SPEC, drivers: [], categorical: null });
  assert.equal(r.lag_6, 114); assert.equal(r.window_3_lag_6_mean, 113);   // mean(112, 113, 114)
  assert.ok(!('lag_1' in r));
  assert.ok(Math.max(...Object.entries(r).filter(([k]) => k.startsWith('lag_') || k.startsWith('window_')).map(([, v]) => v)) <= 114);
});

test('not enough history → null; design matrix starts at the first valid t', () => {
  assert.equal(featureRow(y, 5, 1), null);
  const dm = designMatrix(y, 1, {}, { ...DEFAULT_SPEC, drivers: [], categorical: null });
  assert.equal(dm.rows[0].t, 12);                // lag_12 needs t ≥ 12
  assert.equal(dm.rows.length, 18);
  assert.deepEqual(dm.names.slice(0, 4), ['lag_1', 'lag_2', 'lag_3', 'lag_12']);
  assert.equal(dm.rows[0].y, 112);
});

test('encodings: flag, one-hot with lead/lag, triangular', () => {
  const ht = ['NONE', 'EASTER', 'NONE', 'NONE', 'CHRISTMAS', 'NONE'];
  assert.deepEqual(encodeCategorical(ht, 1, { encoding: 'flag' }), { is_holiday: 1 });
  const oh = encodeCategorical(ht, 3, { encoding: 'onehot', leadLag: 1 });
  assert.equal(oh.holiday_CHRISTMAS, 0); assert.equal(oh.holiday_CHRISTMAS_lead1, 1); assert.equal(oh.holiday_EASTER_lag1, 0);
  assert.equal(encodeCategorical(ht, 2, { encoding: 'onehot', leadLag: 1 }).holiday_EASTER_lag1, 1);
  const tri = t => encodeCategorical(ht, t, { encoding: 'triangular', leadLag: 1 }).holiday_CHRISTMAS_tri;
  assert.deepEqual([2, 3, 4, 5].map(tri), [0, 0.5, 1, 0.5]);
});

test('dataset: KIDS-BIKE rows carry promo, price and separate Christmas / Easter columns', () => {
  const s = DATASET.series.find(x => x.id === 'KIDS-BIKE@DC-NORTH/RETAIL');
  const dm = designMatrix(s.history, 1, s.drivers);
  for (const n of ['promo', 'price', 'holiday_CHRISTMAS', 'holiday_EASTER', 'holiday_CHRISTMAS_lead1']) assert.ok(dm.names.includes(n), n);
  assert.ok(!dm.names.includes('is_holiday'));
});

test('feature buckets', () => {
  assert.equal(bucketOf('month_of_year'), 'Seasonality'); assert.equal(bucketOf('lag_12'), 'Seasonality');
  assert.equal(bucketOf('lag_1'), 'Recent history'); assert.equal(bucketOf('window_3_lag_1_mean'), 'Recent history');
  assert.equal(bucketOf('holiday_CHRISTMAS_lead1'), 'Holiday'); assert.equal(bucketOf('trend'), 'Trend');
});
