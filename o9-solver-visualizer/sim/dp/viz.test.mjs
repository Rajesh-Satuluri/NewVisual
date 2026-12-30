// Phase 3 — the shared DP chart components (components/dp-viz.js).
// Charts are pure (ctx, box, data) → geometry, so they run in Node against a
// recording mock context: these tests check the axis maths, that every chart
// draws real engine output without throwing, and the hit-testing geometry.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  niceTicks, linear, fmt, pct, drawLineChart, drawBars, drawGroupedBars, drawScatter,
  drawWaterfall, drawTree, drawHeatGrid, drawStack, drawLegend, clear,
} from '../../components/dp-viz.js';
import { runForecast } from '../dp-engine.js';
import { DATASET } from './series.js';

function mockCtx(w = 820, h = 340) {
  const calls = [];
  const rec = name => (...a) => { calls.push([name, ...a]); };
  const ctx = new Proxy({ canvas: { width: w, height: h }, calls }, {
    get(t, k) {
      if (k in t) return t[k];
      if (k === 'measureText') return s => ({ width: String(s).length * 5 });
      return rec(k);
    },
    set(t, k, v) { t[k] = v; return true; },
  });
  return ctx;
}
const BOX = { x: 60, y: 30, w: 720, h: 250 };
const count = (ctx, name) => ctx.calls.filter(c => c[0] === name).length;

test('niceTicks gives round steps that cover the range', () => {
  assert.deepEqual(niceTicks(0, 100, 5).ticks, [0, 20, 40, 60, 80, 100]);
  const t = niceTicks(3, 97, 4);
  assert.equal(t.step, 25);
  assert.ok(t.lo <= 3 && t.hi >= 97);
  assert.deepEqual(niceTicks(-0.12, 0.3, 4).ticks.map(v => +v.toFixed(2)), [-0.2, 0, 0.2, 0.4]);
  const flat = niceTicks(50, 50);
  assert.ok(flat.lo < 50 && flat.hi > 50);
  assert.deepEqual(niceTicks(NaN, 1).ticks.length, 5);
});

test('linear scale maps and inverts', () => {
  const s = linear(0, 10, 100, 200);
  assert.equal(s(5), 150);
  assert.equal(s.invert(175), 7.5);
  assert.equal(linear(3, 3, 0, 10)(3), 0);
});

test('number formatting', () => {
  assert.equal(fmt(1234), '1.2k');
  assert.equal(fmt(45678), '46k');
  assert.equal(fmt(2.5, 1), '2.5');
  assert.equal(fmt(null), '—');
  assert.equal(pct(0.0951), "9.5%");
});

test('line chart draws a real engine forecast and hit-tests periods', () => {
  const r = runForecast(DATASET);
  const g = r.groups.find(x => x.key === 'CITY-BIKE@DC-NORTH');
  const ctx = mockCtx();
  clear(ctx);
  const geo = drawLineChart(ctx, BOX, {
    labels: r.labels,
    series: [
      { values: g.history, label: 'Actual' },
      { values: g.fitted, dash: [4, 3] },
      { values: g.forecast, from: r.history },
    ],
    windows: [{ from: 30, to: 35, label: 'backtest' }],
    bands: [{ lo: g.forecast.map(v => v * 0.9), hi: g.forecast.map(v => v * 1.1), from: r.history }],
    markers: [{ t: 5, v: g.history[5], label: 'x' }],
    vlines: [{ t: r.history, between: true }],
    cursor: 10,
  });
  assert.equal(geo.n, 48);
  assert.ok(count(ctx, 'stroke') > 5);
  assert.equal(geo.tAt(geo.xOf(17)), 17);
  assert.equal(geo.tAt(-999), 0);
  assert.equal(geo.tAt(99999), 47);
  assert.ok(geo.lo <= Math.min(...g.history) && geo.hi >= Math.max(...g.history, ...g.forecast));
});

test('bars are signed from zero and hit-test by slot', () => {
  const ctx = mockCtx();
  const geo = drawBars(ctx, BOX, { labels: ['a', 'b', 'c', 'd'], values: [0.1, -0.05, 0.2, null] });
  assert.equal(geo.barAt(BOX.x + 1), 0);
  assert.equal(geo.barAt(BOX.x + BOX.w - 1), 3);
  assert.equal(geo.barAt(BOX.x - 5), -1);
  assert.equal(count(ctx, 'fillRect'), 3);       // null bar skipped
  assert.ok(geo.yOf(-0.05) > geo.yOf(0));        // negative bars hang below zero
});

test('grouped bars, stack and heat grid draw and hit-test', () => {
  const ctx = mockCtx();
  drawGroupedBars(ctx, BOX, { labels: ['L1', 'L2'], groups: [{ values: [0.1, 0.2] }, { values: [0.15, null] }] });
  assert.equal(count(ctx, 'fillRect'), 3);
  const s = drawStack(mockCtx(), BOX, { labels: ['a', 'b'], layers: [{ values: [3, 4] }, { values: [-1, 2] }], total: [2, 6] });
  assert.ok(s.yOf(6) < s.yOf(0));
  const h = drawHeatGrid(mockCtx(), BOX, { rows: ['r1', 'r2'], cols: ['c1', 'c2', 'c3'], values: [[1, 2, 3], [4, 5, 6]] });
  assert.deepEqual(h.cellAt(BOX.x + 90 + 1, BOX.y + 16 + 1), { r: 0, c: 0 });
  assert.equal(h.cellAt(0, 0), null);
});

test('scatter finds the nearest point and draws cut lines', () => {
  const ctx = mockCtx();
  const pts = [{ x: 1, y: 0.2, label: 'A' }, { x: 2, y: 0.8 }];
  const geo = drawScatter(ctx, BOX, { points: pts, cutsX: [1.32], cutsY: [0.49], line: { a: 0, b: 0.3 } });
  assert.equal(geo.nearest(geo.xOf(2), geo.yOf(0.8)), 1);
  assert.equal(geo.nearest(0, 0), -1);
});

test('waterfall: delta mode ends at the sum, level mode follows the levels', () => {
  const d = drawWaterfall(mockCtx(), BOX, { base: { label: 'base', value: 100 }, steps: [{ label: 'promo', value: 30 }, { label: 'price', value: -10 }], total: { label: 'forecast' } });
  assert.equal(d.bars.at(-1).to, 120);
  assert.equal(d.bars[2].delta, -10);
  const l = drawWaterfall(mockCtx(), BOX, { mode: 'level', goodWhen: 'down', base: { label: 'naïve', value: 0.28 }, steps: [{ label: 'stat', value: 0.09 }, { label: 'sales', value: 0.11 }] });
  assert.equal(l.bars[1].to, 0.09);
  assert.ok(Math.abs(l.bars[2].delta - 0.02) < 1e-12);
});

test('tree centres parents over children', () => {
  const root = { label: 'Total', value: 300, children: [
    { label: 'A', value: 200, share: 2 / 3, children: [{ label: 'A1', value: 120 }, { label: 'A2', value: 80 }] },
    { label: 'B', value: 100, share: 1 / 3 },
  ] };
  const geo = drawTree(mockCtx(), BOX, root);
  const [a, b] = root.children;
  assert.equal(geo.pos.get(a), (geo.pos.get(a.children[0]) + geo.pos.get(a.children[1])) / 2);
  assert.equal(geo.pos.get(root), (geo.pos.get(a) + geo.pos.get(b)) / 2);
});

test('legend advances along the row', () => {
  const end = drawLegend(mockCtx(), 10, 10, [{ label: 'Actual', color: '#fff' }, { label: 'Band', color: '#0ff', kind: 'box' }]);
  assert.ok(end > 10 + 2 * 19);
});
