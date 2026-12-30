// Step 1.9 — hierarchy, mix % and reconciliation.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { aggregate, mix, topDown, bottomUp, reconcile, childrenOf } from './hierarchy.js';
import { DATASET } from './series.js';
import { sum, round } from './util.js';

const A = { id: 'A', history: [10, 10, 20, 20] }, B = { id: 'B', history: [30, 30, 20, 20] };

test('mix % by hand: all history 60/160 = 0.375; last 2 periods 40/80 = 0.5', () => {
  assert.deepEqual(mix([A, B]), { A: 0.375, B: 0.625 });
  assert.deepEqual(mix([A, B], 2), { A: 0.5, B: 0.5 });
  assert.deepEqual(mix([{ id: 'x', history: [0, 0] }, { id: 'y', history: [0, 0] }]), { x: 0.5, y: 0.5 }, 'no volume → equal split');
});

test('top-down by hand, and bottom-up sums back to the parent', () => {
  const td = topDown([100, 200], { A: 0.375, B: 0.625 });
  assert.deepEqual(td, { A: [37.5, 75], B: [62.5, 125] });
  assert.deepEqual(bottomUp(td), [100, 200]);
});

test('reconcile by hand: parent 100, children 30 + 50 → scaled ×1.25 to 37.5 + 62.5', () => {
  assert.deepEqual(reconcile([100], { a: [30], b: [50] }), { a: [37.5], b: [62.5] });
  assert.deepEqual(reconcile([10], { a: [0], b: [0] }), { a: [5], b: [5] });
});

test('aggregate: every level sums to the same total, and members partition the leaves', () => {
  const total = aggregate(DATASET.series, 'total')[0].history;
  for (const level of ['family', 'item', 'item-location', 'leaf']) {
    const groups = aggregate(DATASET.series, level);
    const summed = total.map((_, t) => sum(groups.map(g => g.history[t])));
    assert.deepEqual(summed, total, level);
    assert.equal(groups.flatMap(g => g.members).length, DATASET.series.length, level);
  }
  assert.equal(aggregate(DATASET.series, 'item').length, 6);
  assert.equal(aggregate(DATASET.series, 'family').length, 2);
});

test('the mix window matters: CITY-BIKE online share is higher over the last 12 months than over 36', () => {
  const kids = childrenOf(DATASET.series, 'item', 'CITY-BIKE', 'leaf');
  const online = m => sum(Object.entries(m).filter(([id]) => id.includes('ONLINE')).map(([, v]) => v));
  assert.ok(online(mix(kids, 12)) > online(mix(kids, 'all')) + 0.03);
  for (const w of [12, 'all']) assert.equal(round(sum(Object.values(mix(kids, w))), 12), 1);
});
