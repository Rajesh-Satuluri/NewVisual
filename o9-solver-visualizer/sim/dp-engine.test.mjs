// Step 1.11 — the forecast pipeline: golden results, invariants, and a check
// that every number in the trace re-derives from the building blocks.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runForecast, DEFAULT_CONFIG, EVENT_TYPES } from './dp-engine.js';
import { DATASET } from './dp/series.js';
import { rollingOrigin } from './dp/backtest.js';
import { mix } from './dp/hierarchy.js';
import { fva } from './dp/consensus.js';
import { sum, round } from './dp/util.js';

const PLAN = runForecast(DATASET);
const G = Object.fromEntries(PLAN.groups.map(g => [g.key, g]));
const close = (a, b, eps = 1e-6) => Math.abs(a - b) < eps;

test('deterministic: two runs give identical plans', () => {
  assert.deepEqual(runForecast(DATASET).trace, PLAN.trace);
});

test('golden: segments and chosen models per group', () => {
  assert.equal(PLAN.groups.length, 11);
  const want = {
    'CITY-BIKE@DC-NORTH': ['seasonal', ['seasonalNaive', 'holtWinters', 'holtWintersMult']],
    'CITY-BIKE@DC-SOUTH': ['seasonal', ['seasonalNaive', 'holtWinters', 'holtWintersMult']],
    'E-BIKE@DC-NORTH': ['trend↑', ['holt', 'arima']],
    'E-BIKE@DC-SOUTH': ['trend↑', ['holt', 'arima']],
    'KIDS-BIKE@DC-NORTH': ['smooth', ['causal']],
    'KIDS-BIKE@DC-SOUTH': ['smooth', ['causal']],
    'HELMET@DC-NORTH': ['smooth', ['movingAverage', 'ses', 'arima']],
    'SPARE-WHEEL@DC-NORTH': ['intermittent', ['ses', 'croston', 'movingAverage']],
    'E-KIT@DC-NORTH': ['NPI', ['naive', 'ses', 'movingAverage', 'holt']],
  };
  for (const [k, [tag, models]] of Object.entries(want)) {
    assert.ok(G[k].segment.includes(tag), `${k}: ${G[k].segment}`);
    assert.ok(models.includes(G[k].chosen), `${k}: ${G[k].chosen}`);
  }
});

test('golden: cleansing fixes the injected HELMET error, keeps promos, skips intermittent', () => {
  const cl = PLAN.trace.filter(e => e.type === 'cleanse');
  for (const loc of ['DC-NORTH', 'DC-SOUTH']) assert.ok(cl.some(e => e.group === `HELMET@${loc}` && e.t === 20 && e.to < e.from / 2));
  const kidsPromo = new Set(DATASET.series.find(s => s.item === 'KIDS-BIKE').drivers.promo.map((p, t) => (p ? t : -1)).filter(t => t >= 0));
  assert.ok(!cl.some(e => e.group.startsWith('KIDS-BIKE') && kidsPromo.has(e.t)), 'no promo month corrected');
  assert.ok(PLAN.trace.some(e => e.type === 'cleanse-skip' && e.group === 'SPARE-WHEEL@DC-NORTH'));
  for (const g of PLAN.groups) for (const c of g.changes) assert.equal(g.cleansed[c.t], c.to);
});

test('invariant: leaf forecasts sum to their group, and every level sums to the same total', () => {
  for (const g of PLAN.groups) {
    const leafSum = g.forecast.map((_, t) => sum(g.members.map(id => PLAN.leaves[id].forecast[t])));
    leafSum.forEach((v, t) => assert.ok(close(v, g.forecast[t]), g.key));
    assert.ok(close(sum(g.members.map(id => PLAN.leaves[id].share)), 1), g.key + ' shares');
  }
  const total = PLAN.levels.total[0].forecast;
  for (const level of ['family', 'item', 'item-location', 'leaf']) {
    total.forEach((v, t) => assert.ok(close(v, sum(PLAN.levels[level].map(x => x.forecast[t]))), level));
  }
  assert.ok(PLAN.groups.every(g => g.forecast.length === 12 && g.forecast.every(v => v >= 0)));
});

test('trace re-derives: backtest scores, best-fit winner, disaggregation shares and FVA', () => {
  for (const e of PLAN.trace.filter(x => x.type === 'backtest' && x.eligible !== false && x.group.startsWith('E-BIKE'))) {
    const g = G[e.group];
    const bt = rollingOrigin(g.cleansed.slice(g.offset), e.model, g.fixedFor[e.model] || {}, PLAN.config.backtest);
    assert.equal(round(bt.score[e.metric]), e.score, `${e.group} ${e.model}`);
  }
  for (const e of PLAN.trace.filter(x => x.type === 'best-fit')) {
    const scores = PLAN.trace.filter(x => x.type === 'backtest' && x.group === e.group && x.eligible !== false).map(x => x.score);
    assert.equal(e.score, Math.min(...scores), e.group);
  }
  for (const e of PLAN.trace.filter(x => x.type === 'disaggregate')) {
    const g = G[e.group];
    const shares = mix(g.members.map(id => ({ id, history: DATASET.series.find(s => s.id === id).history })), e.window);
    for (const [id, v] of Object.entries(e.shares)) assert.equal(round(shares[id]), v);
  }
  for (const e of PLAN.trace.filter(x => x.type === 'fva')) {
    const g = G[e.group];
    e.steps.forEach((s, i) => { assert.equal(s.wmape, round(g.fva[i].wmape)); if (i) assert.equal(s.addsValue, g.fva[i].wmape < g.fva[i - 1].wmape); });
  }
});

test('trace shape: known event types, steps numbered 1…n, starts and ends', () => {
  assert.deepEqual(PLAN.trace.map(e => e.step), PLAN.trace.map((_, i) => i + 1));
  assert.ok(PLAN.trace.every(e => EVENT_TYPES.includes(e.type)));
  assert.equal(PLAN.trace[0].type, 'start'); assert.equal(PLAN.trace.at(-1).type, 'end');
  for (const g of PLAN.groups) assert.ok(PLAN.trace.some(e => e.type === 'segment' && e.group === g.key));
});

test('teaching outcomes: stat beats naïve on average; the optimistic sales input destroys value', () => {
  assert.ok(PLAN.kpi.statVsNaive > 0.05, String(PLAN.kpi.statVsNaive));
  const salesLosses = PLAN.groups.filter(g => g.fva && g.fva[2].fvaVsPrevious < 0).length;
  assert.ok(salesLosses >= 7, `sales hurt accuracy in ${salesLosses} groups`);
  assert.ok(PLAN.groups.filter(g => g.lagAccuracy).every(g => g.lagAccuracy.length === 6));
});

test('config: forecasting at leaf level needs no split; a different mix window changes the split', () => {
  const leaf = runForecast(DATASET, { forecastLevel: 'leaf' });
  assert.equal(leaf.groups.length, 13);
  assert.equal(leaf.trace.filter(e => e.type === 'disaggregate').length, 0);
  const all = runForecast(DATASET, { mixWindow: 'all' });
  const id = 'CITY-BIKE@DC-NORTH/ONLINE';
  assert.ok(all.leaves[id].share < PLAN.leaves[id].share, 'online share is smaller over the whole history');
  const item = runForecast(DATASET, { forecastLevel: 'item' });
  assert.equal(item.groups.length, 6);
});

test('consensus: horizon consensus is the weighted sum of stat, sales and marketing', () => {
  for (const g of PLAN.groups) {
    const w = DEFAULT_CONFIG.consensusWeights;
    g.consensus.forEach((v, t) => assert.ok(close(v, w.stat * g.forecast[t] + w.sales * g.inputs.sales[t] + w.marketing * g.inputs.marketing[t]), g.key));
  }
  const acc = runForecast(DATASET, { consensusWeights: 'accuracy' });
  const e = acc.trace.find(x => x.type === 'consensus' && x.group === 'KIDS-BIKE@DC-NORTH');
  assert.ok(e.weights.sales < e.weights.stat, 'the biased sales stream earns less weight');
});

test('short history: a series with no backtestable candidate falls back to naïve instead of crashing', async () => {
  const { DATASET } = await import('./dp/series.js');
  const cut = { ...DATASET, series: DATASET.series.map(s => ({ ...s, history: s.history.slice(0, 28) })) };
  const r = runForecast(cut);
  const kit = r.groups.filter(g => g.key.startsWith('E-KIT'));
  assert.ok(kit.length && kit.every(g => g.fallback === 'naive' && g.winner === null && g.forecast.length === r.horizon));
  assert.ok(r.trace.some(e => e.type === 'best-fit' && e.fallback === 'naive'));
  assert.ok(Number.isFinite(r.kpi.backtestWmape));
});
