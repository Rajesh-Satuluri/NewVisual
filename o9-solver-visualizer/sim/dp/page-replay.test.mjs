// Phase 6 page dp-replay — frames come from the engine trace, the final frame
// equals the engine's final forecast, key moments exist and their claims hold,
// and every number the page's static text quotes (FACTS) matches the engine.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import * as rp from '../../modules/dp/replay.js';
import { EVENT_TYPES } from '../dp-engine.js';
import { OUTLIER, DATASET } from './series.js';
import { DEMAND_CLASS_CUTS } from './segmentation.js';
import { applyTimeFence } from './consensus.js';
import { POLICY } from '../../modules/dp/time-fence.js';

const close = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} ≉ ${b}`);
const R = rp.replayRun('default'), S = rp.replayRun('short');
const step = (e, n) => e.steps.find(s => s.name === n);

test('frames are the trace: one per event, in engine order; a filter keeps the series plus global events', () => {
  for (const { run } of [R, S]) {
    const f = rp.framesFor(run);
    assert.equal(f.length, run.trace.length);
    f.forEach((i, k) => { assert.equal(i, k); assert.equal(run.trace[i].step, k + 1); });
    for (const g of run.groups) {
      const fg = rp.framesFor(run, g.key);
      const expect = run.trace.filter(e => !e.group || e.group === g.key).length;
      assert.equal(fg.length, expect, g.key);
      assert.ok(fg.every((v, i) => i === 0 || v > fg[i - 1]));
      assert.ok(fg.every(i => !run.trace[i].group || run.trace[i].group === g.key));
    }
    // every event type maps to exactly one stage, and stages never go backwards within a series
    for (const e of run.trace) assert.ok(rp.stageOf(e), e.type);
    for (const t of EVENT_TYPES) assert.ok(rp.STAGES.some(s => s.types.includes(t)), t);
    for (const g of run.groups) {
      const si = rp.framesFor(run, g.key).map(i => rp.stageIndex(rp.stageOf(run.trace[i])));
      assert.ok(si.every((v, i) => i === 0 || v >= si[i - 1]), `${g.key} stage order`);
    }
  }
});

test('state is folded from the trace; the final frame equals the engine result', () => {
  for (const { run } of [R, S]) {
    const st = rp.deriveState(run, run.trace.length - 1);
    assert.equal(st.stage, 'rollup');
    assert.ok(st.end && st.rollup);
    for (const g of run.groups) {
      const gs = rp.groupState(st, g.key);
      assert.equal(gs.forecast.values.length, run.horizon);
      gs.forecast.values.forEach((v, t) => close(v, g.forecast[t], 0.006));
      assert.deepEqual(rp.cleansedFromTrace(g, gs), g.cleansed, g.key);
      close(gs.consensus.total, g.consensus.reduce((a, b) => a + b, 0), 0.006);
      if (g.winner) assert.equal(gs.bestFit.winner, g.winner.name); else assert.equal(gs.bestFit.fallback, 'naive');
      assert.equal(gs.backtests.length, g.ranking.length);
      if (g.members.length > 1) Object.entries(gs.disaggregate.shares).forEach(([id, s]) => close(s, run.leaves[id].share, 1e-4));
    }
    close(st.rollup.total, run.levels.total[0].forecast.reduce((a, b) => a + b, 0), 0.006);
    // the start frame knows nothing yet
    const s0 = rp.deriveState(run, 0);
    assert.equal(Object.keys(s0.groups).length, 0);
    assert.equal(s0.stage, 'setup');
  }
});

test('focus follows the event, then the filter, then the last series seen', () => {
  const { run } = R;
  const i = run.trace.findIndex(e => e.type === 'cleanse' && e.group.startsWith('HELMET'));
  assert.equal(rp.focusOf(run, rp.deriveState(run, i)), run.trace[i].group);
  assert.equal(rp.focusOf(run, rp.deriveState(run, 0), 'E-BIKE@DC-SOUTH'), 'E-BIKE@DC-SOUTH');
  assert.equal(rp.focusOf(run, rp.deriveState(run, 0)), run.groups[0].key);
  const last = run.trace.length - 1;
  assert.equal(rp.focusOf(run, rp.deriveState(run, last)), [...run.trace].reverse().find(e => e.group).group);
});

test('the backtest overlay reproduces every traced score', () => {
  for (const { run } of [R, S]) {
    for (const e of run.trace.filter(x => x.type === 'backtest')) {
      const bt = rp.backtestRuns(run, e.group, e.model);
      if (e.eligible === false) { assert.equal(bt, null, `${e.group} ${e.model}`); continue; }
      close(bt.score[e.metric], e.score, 1e-4);
      assert.deepEqual(bt.runs.map(r => r.cut), e.origins);
    }
  }
});

test('key moments exist and their claims hold', () => {
  const M = rp.keyMoments(R), by = Object.fromEntries(M.map(m => [m.id, m]));
  const { run } = R, tr = run.trace;
  for (const m of M) {
    const e = tr[m.idx];
    assert.equal(e.step, m.step); assert.equal(e.type, m.type); assert.equal(e.group || null, m.group);
    assert.ok(m.links.length >= 1);
    for (const l of m.links) assert.ok(existsSync(new URL(`../../modules/dp/${l.href.slice(4)}.js`, import.meta.url)), l.href);
  }
  for (const id of ['outlier-big', 'outlier-edge', 'intermittent', 'simple-wins', 'clear-winner', 'npi-backtest', 'split', 'stat-destroys', 'sales-destroys', 'consensus-adds', 'consensus-destroys', 'time-fence']) assert.ok(by[id], id);
  assert.ok(!by.fallback, 'no fallback on the default data');
  // outliers: HELMET Sep Y2 is the injected ×3 keying error; KIDS-BIKE Feb Y1 is an edge flag, not injected
  assert.equal(by['outlier-big'].group, 'HELMET@DC-NORTH'); assert.equal(tr[by['outlier-big'].idx].label, 'Sep Y2');
  assert.equal(by['outlier-big'].claim.t, OUTLIER.t); assert.ok(by['outlier-big'].claim.from / by['outlier-big'].claim.to > 2.5);
  assert.equal(by['outlier-edge'].group, 'KIDS-BIKE@DC-NORTH'); assert.equal(tr[by['outlier-edge'].idx].label, 'Feb Y1');
  assert.notEqual(OUTLIER.item, 'KIDS-BIKE'); assert.ok(by['outlier-edge'].claim.t < 6, 'band one-sided: fewer than 6 earlier months');
  const kidsG = run.groups.find(g => g.key === 'KIDS-BIKE@DC-NORTH');
  assert.ok(!kidsG.drivers.promo[1] && !kidsG.drivers.holiday[1], 'not a promo or holiday month');
  // intermittent
  const im = by.intermittent;
  assert.equal(im.group, 'SPARE-WHEEL@DC-NORTH'); assert.equal(tr[im.idx].type, 'cleanse-skip');
  assert.ok(im.claim.adi > DEMAND_CLASS_CUTS.adi); assert.equal(im.claim.metric, 'cumulative'); assert.ok(im.claim.candidates.includes('croston'));
  // simple beats complex
  assert.equal(by['simple-wins'].group, 'CITY-BIKE@DC-NORTH'); assert.equal(by['simple-wins'].claim.winner, 'seasonalNaive');
  assert.ok(by['simple-wins'].claim.score < by['simple-wins'].claim.loserScore);
  assert.equal(run.groups.find(g => g.key === 'CITY-BIKE@DC-NORTH').chosen, 'seasonalNaive');
  // clear winner = widest margin over the runner-up
  const cw = by['clear-winner'];
  assert.equal(cw.claim.winner, 'causal'); assert.equal(cw.group, 'KIDS-BIKE@DC-NORTH');
  for (const g of run.groups.filter(x => x.winner && x.rule.metric === 'wmape')) {
    const ok = g.ranking.filter(r => r.eligible);
    if (ok.length > 1) assert.ok(ok[1].score - ok[0].score <= cw.claim.runnerScore - cw.claim.score + 1e-12, g.key);
  }
  // NPI backtest origins sit inside the product's own short life
  assert.ok(by['npi-backtest'].group.startsWith('E-KIT')); assert.ok(Math.max(...by['npi-backtest'].claim.origins) < 12);
  // split
  close(Object.values(by.split.claim.shares).reduce((a, b) => a + b, 0), 1, 1e-3);
  // stat worse than naive on the intermittent part
  assert.equal(by['stat-destroys'].group, 'SPARE-WHEEL@DC-NORTH'); assert.ok(by['stat-destroys'].claim.stat > by['stat-destroys'].claim.naive);
  assert.equal(run.groups.find(g => g.key === 'SPARE-WHEEL@DC-NORTH').rule.metric, 'cumulative');
  // sales: the worst touch in the run
  const sd = by['sales-destroys'], fv = tr.filter(e => e.type === 'fva');
  assert.ok(sd.claim.sales > sd.claim.stat);
  for (const e of fv) assert.ok(step(e, 'sales').wmape - step(e, 'stat').wmape <= sd.claim.sales - sd.claim.stat + 1e-12);
  // consensus vs stat: best adds, worst destroys
  assert.ok(by['consensus-adds'].claim.consensus < by['consensus-adds'].claim.stat);
  assert.ok(by['consensus-destroys'].claim.consensus > by['consensus-destroys'].claim.stat);
  // time fence: recomputed from the engine's horizons with the time-fence module's policy
  const tf = by['time-fence'], g = run.groups.find(x => x.key === tf.group);
  assert.deepEqual(tf.claim.events, applyTimeFence(g.forecast, g.consensus, POLICY).events);
  assert.ok(tf.claim.events.length > 0 && tf.claim.events.every(x => x.t < POLICY.slush));
  assert.equal(tr[tf.idx].type, 'consensus');
});

test('short-history run: the naïve fallback appears in the trace and as a key moment', () => {
  const tr = S.run.trace;
  const fb = tr.filter(e => e.type === 'best-fit' && e.fallback);
  assert.deepEqual(fb.map(e => e.group).sort(), ['E-KIT@DC-NORTH', 'E-KIT@DC-SOUTH']);
  const m = rp.keyMoments(S).find(x => x.id === 'fallback');
  assert.ok(m); assert.equal(tr[m.idx].fallback, 'naive');
  for (const e of fb) {
    const bts = tr.filter(b => b.type === 'backtest' && b.group === e.group);
    assert.ok(bts.length && bts.every(b => b.eligible === false));
    const f = tr.find(x => x.type === 'forecast' && x.group === e.group);
    assert.equal(f.model, 'naive (fallback)');
  }
  assert.equal(R.run.trace.filter(e => e.type === 'best-fit' && e.fallback).length, 0);
  assert.equal(rp.datasetFor('short').series[0].history.length, rp.SHORT_MONTHS);
  assert.equal(rp.datasetFor('default'), DATASET);
});

test('narration covers every event without throwing and quotes the event’s numbers', () => {
  for (const r of [R, S]) for (const e of r.run.trace) { const x = rp.explain(e, r); assert.ok(x.head && x.html.length > 30, e.type); }
  const { run } = R;
  const cl = run.trace.find(e => e.type === 'cleanse' && e.group === 'HELMET@DC-NORTH');
  const x = rp.explain(cl, R).html;
  assert.ok(x.includes(String(cl.from)) && x.includes(String(cl.to)) && x.includes('not a promo or holiday month'));
  const bf = run.trace.find(e => e.type === 'best-fit' && e.group === 'KIDS-BIKE@DC-NORTH');
  assert.ok(rp.explain(bf, R).html.includes('9.2%'));
  close(bf.score, 0.0917, 1e-9);
});

test('FACTS: every number the static text quotes', () => {
  const f = rp.FACTS(), { run, ds } = R;
  assert.equal(f.events, run.trace.length); assert.equal(f.events, 135);
  assert.equal(f.groups, run.groups.length); assert.equal(f.leaves, ds.series.length);
  assert.equal(f.cleanses, 3); assert.equal(f.backtests, run.trace.filter(e => e.type === 'backtest').length);
  assert.equal(f.fallbacks, 0);
  assert.equal(f.kitActiveMonths, 12);
  assert.equal(f.shortKitMonths, rp.SHORT_MONTHS - 24);
  assert.equal(f.shortFallbacks.length, 2);
  close(f.consensusVsStat, run.kpi.consensusVsStat);
  assert.ok(f.consensusVsStat < 0, 'consensus slightly worse than stat overall (volume-weighted)');
  close(run.trace.at(-1).consensusVsStat, Math.round(f.consensusVsStat * 1e4) / 1e4);
  assert.equal(f.moments, rp.keyMoments(R).length);
  assert.ok(POLICY.frozen === 2 && POLICY.slush === 5 && POLICY.tolerance === 0.1);
});
