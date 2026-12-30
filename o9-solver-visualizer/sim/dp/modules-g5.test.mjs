// Group 5 (Hierarchy & Consensus) — every number or claim a module's prose
// makes is checked against the engine, and helpers that rebuild an engine
// step must reproduce the engine's own output.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as td from '../../modules/dp/top-down-bottom-up.js';
import * as dg from '../../modules/dp/disaggregation.js';
import * as cs from '../../modules/dp/consensus.js';
import { getRun, getDataset } from '../../modules/dp/shared.js';
import { runForecast } from '../dp-engine.js';
import { aggregate, LEVEL_ORDER } from './hierarchy.js';
import { QUIZ, SELF_EXPLAIN } from '../../data/dp/g5.js';

const close = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} ≉ ${b}`);
const IDS = ['dp-top-down-bottom-up', 'dp-disaggregation', 'dp-consensus'];

test('group 5: quiz and self-explain shapes', () => {
  for (const id of IDS) {
    assert.ok(QUIZ[id].length >= 3, id);
    for (const q of QUIZ[id]) { assert.equal(q.options.length, 4); assert.ok(q.answer >= 0 && q.answer < 4); assert.ok(q.explanation.length > 40); }
    assert.ok(SELF_EXPLAIN[id].length >= 1, id);
  }
  for (const m of [td, dg, cs]) assert.ok(m.IQ.length >= 3);
});

// ── Top-down · bottom-up · hybrid ──────────────────────────────────────────
test('dp-top-down-bottom-up: hold-out runs are honest engine runs on cut histories', () => {
  const ds = getDataset();
  for (const cut of td.ORIGINS) {
    const t = td.truncate(ds, cut);
    assert.equal(t.history, cut); assert.equal(t.horizon, ds.history - cut);
    assert.ok(t.series.every(s => s.history.length === cut));
    // the forecast covers exactly the hold-out months, at every approach, and leaves sum to the total
    for (const a of td.APPROACH_ORDER) {
      const lf = td.leafForecasts(a, cut);
      assert.equal(Object.keys(lf).length, ds.series.length);
      for (const f of Object.values(lf)) assert.equal(f.length, ds.history - cut);
    }
  }
  // the top-down approach is the engine run at total split to leaves by its 12-month mix
  const run = td.holdoutRun('total', 32);
  assert.equal(run.groups.length, 1);
  const lf = td.leafForecasts('topdown', 32);
  const sum = Object.values(lf).reduce((s, f) => s + f[0], 0);
  close(sum, run.groups[0].forecast[0], 1e-6);
  // hybrid: total level from top-down, bottom-up shape
  const hy = td.leafForecasts('hybrid', 32), bu = td.leafForecasts('bottomup', 32);
  close(Object.values(hy).reduce((s, f) => s + f[1], 0), run.groups[0].forecast[1], 1e-6);
  const id1 = 'HELMET@DC-NORTH/RETAIL', id2 = 'CITY-BIKE@DC-NORTH/RETAIL';
  close(hy[id1][0] / hy[id2][0], bu[id1][0] / bu[id2][0], 1e-9);
});

test('dp-top-down-bottom-up: the claims in the prose hold', () => {
  const f = td.FACTS();
  assert.equal(f.months, 5 + 4 + 3);
  const A = f.all;
  // top-down collapses below the top; ratio quoted with one decimal
  assert.ok(f.tdItemRatio > 2, `ratio ${f.tdItemRatio}`);
  assert.ok(A.topdown.item.wmape > 2 * A.topdown.total.wmape);
  assert.ok(f.cityTD > f.cityBU && f.helmetTD > f.helmetBU);
  // not monotone: summed pieces beat forecasting the total directly (IQ: "bottom-up and middle-out totals beat the direct total")
  assert.ok(A.middle.total.wmape < A.topdown.total.wmape);
  assert.ok(A.bottomup.total.wmape < A.topdown.total.wmape);
  assert.notEqual(f.bestTotal, 'topdown');
  // IQ: middle-out best or near-best at item level and below
  for (const l of ['item', 'item-location', 'leaf']) {
    const best = Math.min(...td.APPROACH_ORDER.map(a => A[a][l].wmape));
    assert.ok(A.middle[l].wmape <= best + 0.01, l);
  }
  // hybrid equals top-down at the total; below, it sits close to bottom-up
  assert.ok(f.hybridTotalEqualsTopdown);
  assert.ok(Math.abs(A.hybrid.item.wmape - A.bottomup.item.wmape) < 0.02);
  assert.ok(A.hybrid.item.wmape < A.topdown.item.wmape / 2);
  // explainer: the winner can change from one origin to the next
  assert.ok(new Set(f.perCut.map(p => p.bestTotal)).size > 1);
  // the ladder's diagonal for total equals top-down's total score
  close(f.ladder.total.total, A.topdown.total.wmape);
  close(f.ladder['item-location'].item, A.middle.item.wmape);
  assert.ok(f.maxGap > 0 && f.maxGap < 0.2);
});

test('dp-top-down-bottom-up: check and balance flags months beyond tolerance', () => {
  const cb = td.checkBalance(32, 0.05);
  assert.equal(cb.gap.length, 4);
  cb.gap.forEach((g, i) => close(g, (cb.bu[i] - cb.td[i]) / cb.td[i]));
  assert.deepEqual(cb.flagged, cb.gap.map((g, i) => (Math.abs(g) > 0.05 ? i : -1)).filter(i => i >= 0));
  assert.equal(td.checkBalance(32, 1).flagged.length, 0);
  const actual = aggregate(getDataset().series, 'total')[0].history.slice(32);
  assert.deepEqual(cb.actual, actual);
});

// ── Mix % & disaggregation ─────────────────────────────────────────────────
test('dp-disaggregation: split reproduces the engine\'s own disaggregation', () => {
  const run = getRun();
  const p = dg.PARENTS[0];                       // CITY-BIKE @ DC-NORTH → channels, the engine's own split
  const s = dg.split(p, 'flat', run.config.mixWindow);
  for (const id of Object.keys(s.forecasts)) s.forecasts[id].forEach((v, i) => close(v, run.leaves[id].forecast[i]));
  // and a different window reproduces the engine run with that mixWindow
  const run3 = runForecast(getDataset(), { mixWindow: 3 });
  const s3 = dg.split(p, 'flat', 3);
  for (const id of Object.keys(s3.forecasts)) s3.forecasts[id].forEach((v, i) => close(v, run3.leaves[id].forecast[i]));
  // the window shifts every child forecast, never the parent
  const a = dg.split(dg.PARENTS[1], 'flat', 3), b = dg.split(dg.PARENTS[1], 'flat', 36);
  for (let i = 0; i < a.parent.length; i++) close(Object.values(a.forecasts).reduce((t, f) => t + f[i], 0), a.parent[i], 1e-6);
  assert.ok(Object.keys(a.forecasts).every(id => Math.abs(a.forecasts[id][0] - b.forecasts[id][0]) > 1e-6));
});

test('dp-disaggregation: profiles, reconciliation and the worked example', () => {
  const w = dg.workedExample();
  close(w.all.C, 96 / 404); close(w.last2.C, 56 / 204);
  close(w.split2.C[0], 120 * 56 / 204);
  // seasonal profile varies by month; flat does not
  const bikes = dg.split(dg.PARENTS.find(p => p.key === 'BIKES'), 'seasonal-1');
  assert.notEqual(bikes.shares[0]['CITY-BIKE'], bikes.shares[6]['CITY-BIKE']);
  for (const sh of bikes.shares) close(Object.values(sh).reduce((a, b) => a + b, 0), 1);
  // reconciliation keeps child ratios and matches the parent
  const r = dg.reconciled(dg.PARENTS[1]);
  const ids = Object.keys(r.forecasts);
  r.parent.forEach((v, i) => close(ids.reduce((s, id) => s + r.forecasts[id][i], 0), v, 1e-6));
  close(r.forecasts[ids[0]][2] / r.forecasts[ids[1]][2], r.own[ids[0]][2] / r.own[ids[1]][2]);
  // mixError isolates the mix: a perfect profile (one child) has zero error
  const one = [{ id: 'X', history: getDataset().series[0].history }];
  close(dg.mixError(one, 'flat', 12), 0);
});

test('dp-disaggregation: the window claims in the prose hold', () => {
  const f = dg.FACTS();
  // CITY-BIKE: online share rising → short window best (quiz: "around three months")
  assert.ok(f.onlineShare3 > f.onlineShare12 && f.onlineShare12 > f.onlineShareAll);
  assert.ok(f.cityBest >= 2 && f.cityBest <= 6, `city best ${f.cityBest}`);
  assert.ok(f.curves['item-location|CITY-BIKE@DC-NORTH'].best >= 2 && f.curves['item-location|CITY-BIKE@DC-NORTH'].best <= 6);
  assert.ok(f.cityErr36 > f.cityErr3);
  // HELMET: stable → long window best, falls almost to full history
  assert.ok(f.helmetBest >= 24); assert.ok(f.helmetErr36 < f.helmetErr1);
  // PARTS: launch inside → shortest window best; same month LY worst
  assert.equal(f.partsBest, 1);
  assert.ok(f.partsSeas1 > Math.max(...f.curves['family|PARTS'].flat));
  // BIKES: seasonal profile beats every flat window
  assert.ok(f.bikesSeas1 < f.bikesBestFlat);
  assert.ok(f.cityJulSeas > f.cityFlat12 && f.cityJanSeas < f.cityFlat12);
  assert.ok(f.cityRecGap > 0.01);
});

// ── Weighted consensus ─────────────────────────────────────────────────────
test('dp-consensus: the canvas uses the engine\'s inputs and reproduces its consensus', () => {
  const run = getRun(), f = cs.FACTS(run);
  assert.ok(f.reproduces);
  // track record = the engine's FVA window
  for (const g of run.groups.filter(x => x.fva)) {
    const tr = cs.trackOf(g, run);
    close(cs.streamStats(tr).stat.wmape, g.fva.find(s => s.name === 'stat').wmape);
    close(cs.streamStats(tr).sales.wmape, g.fva.find(s => s.name === 'sales').wmape);
  }
  // halves and bias factors
  const tr = cs.trackOf(run.groups.find(g => g.key === 'CITY-BIKE@DC-SOUTH'), run);
  const { h, learn, test: tst } = cs.halves(tr);
  assert.equal(learn.actual.length + tst.actual.length, tr.actual.length); assert.equal(learn.actual.length, h);
  const fac = cs.debiasFactors(learn);
  const corrected = cs.applyFactors(cs.STREAMS.reduce((o, s) => ({ ...o, [s]: learn[s] }), {}), fac);
  close(cs.streamStats({ actual: learn.actual, ...corrected }).sales.bias, 0, 1e-9);
});

test('dp-consensus: worked example and the claims in the prose hold', () => {
  const f = cs.FACTS();
  close(f.worked.weights.stat, 12.5 / 28.75); close(f.worked.weights.sales, 6.25 / 28.75); close(f.worked.weights.marketing, 10 / 28.75);
  // stream biases
  assert.ok(Math.abs(f.streamBias.stat) < 0.02);
  assert.ok(f.streamBias.sales > 0.08); assert.equal(f.salesHigh, f.n);
  assert.ok(f.kidsMktBias > 0.05 && f.kidsStatBias < f.kidsMktBias);
  // stat only wins out of sample; on most series
  for (const k of ['default', 'equal', 'learned']) { assert.ok(f.oos.stat.raw < f.oos[k].raw, k); assert.ok(f.oos.stat.raw < f.oos[k].debiased, k); }
  assert.ok(f.statBeatsDefault > f.n / 2);
  // track-record weights do not beat stat; bias correction helps the blends
  assert.ok(f.oos.learned.raw > f.oos.stat.raw);
  assert.ok(f.oos.default.debiased < f.oos.default.raw);
  assert.ok(f.oos.equal.debiased < f.oos.equal.raw);
  assert.ok(f.oos.learned.debiased < f.oos.learned.raw);
  // horizon: the consensus commits more than stat, less than sales
  assert.ok(f.horizonUplift > 0 && f.horizonUplift < f.salesUplift);
  assert.equal(f.testMonths, 6);
});

test('dp-consensus: explainer example — CITY-BIKE @ DC-SOUTH', () => {
  const run = getRun(), tr = cs.trackOf(run.groups.find(g => g.key === 'CITY-BIKE@DC-SOUTH'), run);
  const st = cs.streamStats(tr);
  assert.ok(st.sales.bias > st.marketing.bias && st.sales.bias > Math.abs(st.stat.bias));
  const dw = run.config.consensusWeights;
  assert.ok(cs.outOfSample(tr, dw, { debias: true }).wmape < cs.outOfSample(tr, dw).wmape);
  assert.ok(cs.outOfSample(tr, { stat: 0, sales: 1, marketing: 0 }).wmape > cs.outOfSample(tr, dw).wmape);
});
