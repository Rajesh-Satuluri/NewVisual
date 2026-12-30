// Group 1 (DP Foundations) — every number a module quotes is checked against
// the engine, and every pure simulation the canvases run is tested.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getRun } from '../../modules/dp/shared.js';
import { versions, atLag, applyTimeFence } from './consensus.js';
import { wmape } from './accuracy.js';
import * as wdp from '../../modules/dp/what-is-dp.js';
import * as dt from '../../modules/dp/demand-types.js';
import * as prc from '../../modules/dp/process.js';
import * as pvf from '../../modules/dp/planning-vs-forecasting.js';
import * as sns from '../../modules/dp/sensing-shaping.js';
import * as mbe from '../../modules/dp/aggregate-mbe.js';
import { QUIZ, SELF_EXPLAIN } from '../../data/dp/g1.js';

const IDS = ['dp-what-is-dp', 'dp-demand-types', 'dp-process', 'dp-planning-vs-forecasting', 'dp-sensing-shaping', 'dp-aggregate-mbe'];
const close = (a, b, eps = 1e-9) => Math.abs(a - b) <= eps * Math.max(1, Math.abs(a), Math.abs(b));

test('g1: every module has ≥3 IQs, 3 quiz questions and self-explain', () => {
  for (const m of [wdp, dt, prc, pvf, sns, mbe]) {
    assert.ok(m.IQ.length >= 3);
    for (const q of m.IQ) assert.ok(q.q && q.a && q.tip);
    assert.equal(typeof m.mount, 'function');
  }
  for (const id of IDS) {
    assert.equal(QUIZ[id].length, 3, id);
    for (const q of QUIZ[id]) { assert.equal(q.options.length, 4); assert.ok(q.answer >= 0 && q.answer < 4); assert.ok(q.explanation); }
    assert.ok(SELF_EXPLAIN[id].length >= 1);
  }
});

test('dp-what-is-dp: lag-1 forecasts use only prior history', () => {
  const run = getRun();
  const L = wdp.lag1('HELMET@DC-NORTH');
  const g = run.groups.find(x => x.key === 'HELMET@DC-NORTH');
  assert.equal(L.forecast.length, wdp.WINDOW);
  assert.equal(L.model, g.winner.name);
  const vers = versions(g.cleansed, g.winner.name, {}, { cycles: 12, h: 1 });
  assert.ok(close(L.forecast[5], atLag(vers, run.history - 12 + 5, 1)));
  assert.deepEqual(L.actual, g.history.slice(run.history - 12));
});

test('dp-what-is-dp: ripple arithmetic and bias claims', () => {
  // hand-checkable case: perfect forecast, no shortage, stock stays at SS
  const r = wdp.ripple([100, 100, 100], [100, 100, 100], { bias: 0, ssPct: 0.2 });
  assert.equal(r.fillRate, 1);
  assert.ok(r.rows.every(x => close(x.stock, 20)));
  // under-forecast by more than SS → shortage
  const d = wdp.ripple([100, 100], [100, 100], { bias: -0.3, ssPct: 0.2 });
  assert.ok(close(d.rows[0].lost, 10));       // 20 + 70 available vs 100
  const f = wdp.FACTS();
  assert.equal(f.helmet0.lost, 0);                               // unbiased HELMET: no stock-outs
  assert.ok(f.helmetUp.avgStock > f.helmet0.avgStock * 1.5);     // +20% → much more stock
  assert.ok(f.helmetDown.lost > 0 && f.helmetDown.fillRate < f.helmet0.fillRate);
  assert.ok(f.cityDown.lost > f.helmetDown.lost);
  // "almost all of them in the summer peak" (Apr–Sep of Y3)
  const c = wdp.ripple(wdp.lag1('CITY-BIKE@DC-NORTH').actual, wdp.lag1('CITY-BIKE@DC-NORTH').forecast, { bias: -0.2, ssPct: 0.2 });
  const summer = c.rows.slice(3, 9).reduce((s, x) => s + x.lost, 0);
  assert.ok(summer / c.lost > 0.75);
  assert.ok(f.helmetLag1Wmape > 0 && f.helmetLag1Wmape < 0.15);
});

test('dp-demand-types: BOM explosion and the forecast-a-component claims', () => {
  const top = { 'CITY-BIKE': [10], 'SPARE-WHEEL': [3], 'E-BIKE': [5], 'E-KIT': [2] };
  const r = dt.explode(top);
  assert.equal(r.WHEEL[0], 2 * 10 + 2 * 5 + 3);
  assert.equal(r.MOTOR[0], 5 + 2);
  assert.equal(r.TYRE[0], r.WHEEL[0]);
  assert.equal(dt.explode(top, dt.BOM, { WHEEL: [100] }).RIM[0], 100);   // children follow an override
  const f = dt.FACTS();
  assert.ok(close(f.wheel12, 2 * f.city12 + 2 * f.ebike12 + f.spare12));
  assert.ok(close(f.motor12, f.ebike12 + f.ekit12));
  assert.ok(f.wheelGapUplift30 > f.wheelGapNoUplift);              // forecast WHEEL drifts when the plan moves
  assert.ok(f.tyreFollowsWheel);
  const base = dt.planFor({});
  for (const n of dt.COMPONENTS) assert.ok(base.gaps[n] < 1e-9);  // all calculated → consistent
});

test('dp-process: cycle numbers come from the engine and the time fence', () => {
  const run = getRun();
  const g = run.groups.find(x => x.key === 'KIDS-BIKE@DC-NORTH');
  const c = prc.cycle('KIDS-BIKE@DC-NORTH');
  const s = a => a.slice(0, prc.NEAR).reduce((x, y) => x + y, 0);
  assert.ok(close(c.stat, s(g.forecast)));
  assert.ok(close(c.consensus, 0.5 * c.stat + 0.25 * c.sales + 0.25 * c.marketing));
  assert.ok(c.sales > c.stat);                                         // sales optimism
  assert.ok(close(c.plan[0], c.previousPlan[0]));                      // month 1 frozen
  assert.deepEqual(c.plan, applyTimeFence(c.previousPlan, c.consensusPlan, { frozen: 1, slush: 3, tolerance: 0.1 }).plan);
  assert.ok(close(c.wheels, 2 * c.consensus));
  assert.equal(prc.cycle('HELMET@DC-NORTH').wheels, null);
  const all = prc.cycle('KIDS-BIKE@DC-NORTH', { statWeight: 1 });
  assert.ok(close(all.consensus, all.stat));
  const f = prc.FACTS();
  assert.equal(f.helmetCorrections, 1);
  assert.ok(f.helmetCorrection.from > 2 * f.helmetCorrection.to);     // the ×3 keying error
  assert.equal(f.helmetCorrection.label, run.labels[20]);
  assert.equal(prc.STEPS.length, 6);
});

test('dp-planning-vs-forecasting: layers add up; marketing lift sits in promo months', () => {
  const p = pvf.layerPlan([100, 100, 100], [110, 120, 100], [100, 150, 100], { adopt: 0.5, useMarketing: true, trade: { month: 0, lift: 0.3 } });
  assert.deepEqual(p.planner, [5, 10, 0]);
  assert.deepEqual(p.marketing, [0, 50, 0]);
  assert.ok(close(p.trade[0], 30) && close(p.trade[1], -10));
  assert.ok(close(p.totals.final, 300 + 15 + 50 + 20));
  const f = pvf.FACTS();
  assert.deepEqual(f.promoIdx, [3, 9]);
  for (const l of f.promoLift) assert.ok(l > 0.3);
  assert.ok(f.nonPromoLiftMax < 0.1);
  assert.ok(close(f.plannerFull, 2 * f.plannerHalf));
  assert.ok(f.plannerHalf > 0);                                        // sales runs high
  assert.ok(close(f.finalTotal, f.statTotal + f.plannerHalf + f.marketingTotal));
  assert.ok(close(f.tradeJun.net, f.tradeJun.up * (1 - pvf.PULL_FORWARD)));
});

test('dp-sensing-shaping: sensing fixes a real signal, chases noise when over-sensitive, leaves long range alone', () => {
  const s = sns.sense([100, 100, 100, 100, 100], [120, 120, 120, 100, 100], { observed: 3, sensitivity: 1, tau: 1 });
  assert.ok(close(s.ratio, 0.2));
  assert.ok(close(s.correction[3], 0.2) && close(s.correction[4], 0.2 * Math.exp(-1)));
  assert.equal(s.sensed[0], null);
  assert.ok(close(sns.shapeLift(0.1), 0.9 ** -1.5));
  const wb = sns.weeklyBase(Array(12).fill(52));
  assert.ok(close(wb[0], 12) && wb.length === sns.WEEKS);
  const f = sns.FACTS();
  assert.ok(f.heat.ratio > 0);
  assert.ok(f.heat.nearSensed < f.heat.nearPlan);                     // real signal → better
  assert.ok(f.nervous.nearSensed > f.nervous.nearPlan);               // noise + high sensitivity → worse
  assert.ok(f.heat.farMaxShift < 0.01);                               // long range stays put
  assert.ok(Math.abs(f.heat.farSensed - f.heat.farPlan) < 0.005);
  // deterministic
  const m = getRun().groups.find(g => g.key === 'CITY-BIKE@DC-NORTH').forecast;
  assert.deepEqual(sns.simulate(m, {}).truth, sns.simulate(m, {}).truth);
  // shaping raises both demand and plan in the window, nowhere else
  const a = sns.simulate(m, { discount: 0 }), b = sns.simulate(m, { discount: 0.2 });
  assert.ok(b.truth[sns.SHAPE_WINDOW[0]] > a.truth[sns.SHAPE_WINDOW[0]]);
  assert.ok(close(b.truth[5], a.truth[5]));
});

test('dp-aggregate-mbe: error grid, exception rules and aggregate strategies', () => {
  const run = getRun();
  const grid = mbe.errorGrid();
  assert.equal(grid.length, 13);
  const h = grid.find(r => r.id === 'HELMET@DC-NORTH/RETAIL');
  const L = wdp.lag1('HELMET@DC-NORTH');
  const share = run.leaves['HELMET@DC-NORTH/RETAIL'].share;
  assert.ok(close(h.forecast[4], L.forecast[4] * share));
  assert.ok(close(h.scaled[4], (h.forecast[4] - h.actual[4]) / h.meanA));
  const f = mbe.FACTS();
  assert.equal(f.rows, 13);
  assert.ok(f.cells < 156 && f.cells > 140);                          // a few months had no lag-1 forecast
  assert.ok(f.f50.count <= f.f25.count);
  assert.ok(f.ab25.count < f.f25.count);                              // A/B rule drops the intermittent part
  const sw = grid.findIndex(r => r.item === 'SPARE-WHEEL');
  assert.ok(mbe.flag(grid, 'cell', 0.25).flags[sw].filter(Boolean).length >= 10);
  assert.ok(f.pareto20 > 0.2);                                        // error is concentrated
  // the captured share is consistent with the Pareto curve: the worst k cells capture at least as much
  const p = mbe.pareto(grid);
  assert.ok(p[f.f25.count - 1].y >= f.f25.captured - 1e-9);
  // strategies
  const P = f.plans;
  assert.ok(P.chase.avgStock < 1e-9 && P.chase.open < 1e-9);
  assert.ok(P.level.changes < 1e-9);
  assert.ok(P.mixed.changes < P.chase.changes && P.mixed.avgStock < P.level.avgStock);
  assert.ok(P.mixed.cost < P.chase.cost && P.mixed.cost < P.level.cost);   // "with these costs the cheapest is mixed"
  for (const s of ['chase', 'level', 'mixed']) {
    assert.ok(Math.min(...P[s].stock) > -1e-6);                       // no shortage
    const d = mbe.cityDemand();
    assert.ok(close(P[s].production.reduce((a, b) => a + b, 0), d.reduce((a, b) => a + b, 0), 1e-6));
  }
  assert.ok(wmape(h.actual, h.forecast) < 0.2);
});
