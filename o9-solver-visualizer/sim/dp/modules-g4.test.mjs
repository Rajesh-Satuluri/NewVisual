// Group 4 (Accuracy & Best Fit) — every number or claim a module's prose
// makes is checked against the engine, and every helper that rebuilds an
// engine step must reproduce the engine's own output exactly.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as acc from '../../modules/dp/accuracy.js';
import * as bt from '../../modules/dp/backtesting.js';
import * as bf from '../../modules/dp/best-fit.js';
import * as lag from '../../modules/dp/lag-accuracy.js';
import * as fv from '../../modules/dp/fva.js';
import { getRun } from '../../modules/dp/shared.js';
import { scorecard } from './accuracy.js';
import { lagAccuracy } from './consensus.js';
import { QUIZ, SELF_EXPLAIN } from '../../data/dp/g4.js';

const close = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} ≉ ${b}`);
const IDS = ['dp-accuracy', 'dp-backtesting', 'dp-best-fit', 'dp-lag-accuracy', 'dp-fva'];

test('group 4: quiz and self-explain shapes', () => {
  for (const id of IDS) {
    assert.ok(QUIZ[id].length >= 3, id);
    for (const q of QUIZ[id]) { assert.equal(q.options.length, 4); assert.ok(q.answer >= 0 && q.answer < 4); assert.ok(q.explanation.length > 40); }
    assert.ok(SELF_EXPLAIN[id].length >= 1, id);
  }
  for (const m of [acc, bt, bf, lag, fv]) assert.ok(m.IQ.length >= 3);
});

test('dp-accuracy: worked example and presets say what the prose says', () => {
  const f = acc.FACTS();
  // worked example: |e| 10,12,5,10; ΣA 240
  close(f.worked.mad, 9.25); close(f.worked.mape, 1.35 / 4); close(f.worked.wmape, 37 / 240); close(f.worked.bias, 17 / 240);
  close(f.worked.trackingSignal, 17 / 9.25);
  // "Two tiny months": MAPE far above WMAPE, the two tiny months produce most of it, < 2% of volume
  assert.ok(f.small.mape > 5 * f.small.wmape);
  assert.ok(f.tinyShare > 0.85);
  const P = acc.PRESETS.small; assert.ok((P.A[2] + P.A[5]) / P.A.reduce((a, b) => a + b) < 0.02);
  // "Always about 10% high": every error positive → bias = WMAPE, TS = n (> 4)
  close(f.bias.bias, f.bias.wmape); close(f.bias.trackingSignal, 8); assert.ok(Math.abs(f.bias.bias - 0.1) < 0.01);
  // zero preset: MAPE skips the two zero months, WMAPE counts them
  assert.equal(f.zero.mapeSkipped, 2); assert.ok(f.zero.wmape > f.zero.mape);
  // balanced preset: MAPE and WMAPE agree when volumes are similar
  assert.ok(Math.abs(f.bal.mape - f.bal.wmape) < 0.01);
  // engine preset: stable mid-volume item → MAPE ≈ WMAPE
  assert.ok(Math.abs(f.engine.mape - f.engine.wmape) < 0.02);
});

test('dp-accuracy: working text and contributions agree with the engine scorecard', () => {
  for (const k of Object.keys(acc.PRESETS)) {
    const { A, F } = acc.PRESETS[k], s = scorecard(A, F), w = acc.working(A, F), c = acc.contributions(A, F);
    close(w.sumAbs / w.n, s.mad); close(w.sumAbs / w.sumA, s.wmape); close(w.sumE / w.sumA, s.bias);
    close(c.reduce((t, x) => t + (x.mape ?? 0), 0), s.mape);
    close(c.reduce((t, x) => t + x.wmape, 0), s.wmape);
  }
});

test('dp-backtesting: train vs test claims', () => {
  const f = bt.FACTS(), run = getRun();
  assert.equal(f.hwMinCut, 26);                          // "two full seasons" (2 × 12 + 2)
  assert.ok(f.hwIn < f.hwOut);                            // in-sample flatters Holt–Winters
  assert.ok(f.naiveOut > 2 * f.naiveIn);                  // one-step fit ≠ 6-step accuracy
  assert.ok(f.roNaive > 3 * f.roCity);                    // HW beats naïve on the seasonal series
  assert.equal(f.roCityN, run.history - 6 - 26 + 1);      // origins limited by the training minimum
  assert.equal(f.helmetN, 12);
  assert.ok(f.helmetSpread.max > 3 * f.helmetSpread.min); // one cut-off is one draw
  assert.ok(f.cityLag6 > f.cityLag1);
  // splitTest refits only on the training window: changing a test month does not change the forecast
  const y = run.groups.find(g => g.key === 'HELMET@DC-NORTH').cleansed.slice();
  const a = bt.splitTest(y, 'ses', 30, 6); y[32] += 500;
  const b = bt.splitTest(y, 'ses', 30, 6);
  assert.deepEqual(a.forecast, b.forecast);
  assert.equal(bt.splitTest(y, 'holtWinters', 20, 6), null);
});

test('dp-best-fit: the tournament reproduces the engine and the prose claims hold', () => {
  const run = getRun(), f = bf.FACTS();
  for (const g of run.groups.filter(x => x.winner)) {
    const t = bf.tournament(g);
    assert.equal(t.winner.name, g.winner.name, g.key);
    close(t.winner.score, g.winner.score);
    if (g.ensemble) close(t.ensemble.score, g.ensemble.score);
    // auto picks the ensemble exactly where it scores better
    const auto = bf.tournament(g, { selection: 'auto' });
    assert.equal(auto.chosen === 'ensemble', !!g.ensemble && g.ensemble.score < g.winner.score, g.key);
  }
  assert.deepEqual(f.ensBeats.sort(), ['E-KIT@DC-SOUTH', 'SPARE-WHEEL@DC-NORTH']);   // "noisy, short or intermittent"
  assert.ok(f.families >= 5);                              // "several different winners"
  assert.ok(f.cityNaive > 3 * f.cityScore);
  assert.equal(f.spareMetric, 'cumulative');
  assert.ok(f.changed.length >= 1 && f.changed.length < f.comparable);   // "on some series a different model wins"
  assert.deepEqual(f.tooShortThen.sort(), ['E-KIT@DC-NORTH', 'E-KIT@DC-SOUTH']);
  assert.ok(f.flagged.length >= 1 && f.flaggedVolShare > 0 && f.flaggedVolShare < 0.5);
});

test('dp-lag-accuracy: rebuilt versions match the engine; lag claims hold', () => {
  const run = getRun(), f = lag.FACTS();
  for (const g of run.groups.filter(x => x.lagAccuracy)) {
    const e = lag.engineVersions(g);
    const la = lagAccuracy(e.vers, e.actual, e.maxLag);
    la.forEach((l, i) => { assert.equal(l.n, g.lagAccuracy[i].n); close(l.wmape, g.lagAccuracy[i].wmape); });
  }
  assert.ok(f.kit6 > 3 * f.kit1);                          // "climbs steeply" on the new e-kit
  assert.ok(f.cityRange < 0.01);                           // CITY-BIKE "barely moves"
  assert.deepEqual(f.nByLag, [12, 11, 10, 9, 8, 7]);       // fewer pairs at longer lags
  assert.ok(f.portfolio6 > f.portfolio1);
  assert.ok(f.worseAt6.length > f.smoothN / 2 && f.worseAt6.length < f.smoothN);   // "usual, but not a law"
  assert.equal(f.cityLastWaterfall, 6);
});

test('dp-fva: rebuilt FVA matches the engine and the honest result holds', () => {
  const run = getRun(), f = fv.FACTS();
  for (const g of run.groups.filter(x => x.fva)) {
    const s = fv.steps(fv.fvaInputs(g), run.config.consensusWeights).rows;
    for (const e of g.fva) close(s.find(r => r.name === e.name).wmape, e.wmape);
  }
  close(f.consVsStat, f.kpiConsVsStat); close(f.statVsNaive, f.kpiStatVsNaive);
  assert.ok(f.consVsStat < 0 && f.consVsStat > -0.01);      // "slightly worse than stat overall"
  assert.ok(f.statVsNaive > 0.05);                          // "the big gain"
  assert.ok(f.salesVsStat < 0); assert.ok(f.salesWorse.length >= 9);   // "red on most series"
  assert.equal(f.kidsWinner, 'causal'); assert.ok(f.kidsMkt > f.kidsStat);   // marketing double-counts the promo
  assert.ok(f.noSalesVsStat < 0);                           // "dropping sales does not rescue it"
  close(f.statOnlyVsStat, 0);
  assert.ok(f.spareStat > f.spareNaive);                    // intermittent: stat loses to naïve on period WMAPE
  assert.ok(f.cityNCons < f.cityNStat);                     // the blend helps on CITY-BIKE @ DC-NORTH
  assert.ok(f.consBetter.length >= 1 && f.consBetter.length < f.n);
});
