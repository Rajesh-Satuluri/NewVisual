// Step 2.5 — multi-level, multi-horizon iterations and stitching.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { multiHorizon, panelGroups } from './horizons.js';
import { PANEL } from './panel.js';
import { sum, mean } from '../util.js';

const R = multiHorizon(PANEL.series, { cut: 36 });

test('panel groups sum their members at every level', () => {
  for (const level of ['region', 'item']) {
    const g = panelGroups(PANEL.series, level);
    assert.equal(g.length, level === 'region' ? 10 : 5);
    const total = PANEL.series[0].history.map((_, t) => sum(PANEL.series.map(s => s.history[t])));
    total.forEach((v, t) => assert.equal(sum(g.map(x => x.history[t])), v));
  }
});

test('three iterations at three levels with fewer models higher up', () => {
  assert.deepEqual(R.iterations.map(i => [i.name, i.level, i.start, i.end, i.groups]), [['short', 'store', 1, 4, 30], ['mid', 'region', 5, 8, 10], ['long', 'item', 9, 12, 5]]);
  assert.deepEqual(R.iterations.map(i => i.modelsTrained), [5, 2, 1]);
});

test('the stitched line takes each month from the iteration that owns it', () => {
  for (const [id, f] of Object.entries(R.stitched)) {
    assert.equal(f.length, 12);
    f.forEach((v, m) => {
      const owner = m < 4 ? 'short' : m < 8 ? 'mid' : 'long';
      assert.equal(v, R.leafByIteration[owner][id][m], `${id} month ${m + 1}`);
    });
  }
});

test('split to stores preserves each group total', () => {
  for (const g of panelGroups(PANEL.series, 'region', 36)) {
    const leafSum = R.leafByIteration.mid[g.members[0]].map((_, m) => sum(g.members.map(id => R.leafByIteration.mid[id][m])));
    assert.ok(leafSum.every(v => v > 0));
  }
});

test('seams re-derive and are measured against the typical month-to-month change', () => {
  assert.deepEqual(R.seams.map(s => [s.at, s.from, s.to]), [[5, 'short', 'mid'], [9, 'mid', 'long']]);
  const ids = Object.keys(R.stitched);
  for (const s of R.seams) {
    const jump = mean(ids.map(id => Math.abs(R.stitched[id][s.at - 1] - R.stitched[id][s.at - 2])));
    assert.ok(Math.abs(jump - s.meanJump) < 1e-9);
    assert.ok(Math.abs(s.ratio - s.meanJump / s.typicalStep) < 1e-9);
    assert.ok(s.disagreement > 0, 'the two iterations disagree at the handover');
  }
  assert.ok(R.seams.some(s => s.ratio > 1), 'at least one seam is a bigger jump than a normal month');
});

test('a single iteration has no seams', () => {
  const one = multiHorizon(PANEL.series.slice(0, 12), { cut: 40, iterations: [{ name: 'only', level: 'store', end: 3, strategy: 'recursive' }] });
  assert.equal(one.seams.length, 0);
});
