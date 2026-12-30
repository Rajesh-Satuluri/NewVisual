// Playground page dp-bridge (Demand → Supply Bridge) — the edit functions are
// pure, the page's KPIs are exactly solveNetwork output, the page builds on the
// to-supply module's mapping, and every guided experiment's "why" claim holds
// against the Demand and Supply engines.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as br from '../../modules/dp/bridge.js';
import * as ts from '../../modules/dp/to-supply.js';
import { getRun } from '../../modules/dp/shared.js';
import { solveNetwork } from '../scs-engine.js';

const run = getRun();
const M = ts.DEFAULT_MONTH, APR = M + 1;
const close = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} ≉ ${b}`);

test('edit functions are pure and do what they say', () => {
  const s0 = br.initialState();
  const snap = JSON.stringify(s0);
  const s1 = br.setScale(s0, 90), s2 = br.setPromo(s0, 'A', 2, 20), s3 = br.addUnits(s0, 'B', 4, 30), s4 = br.toggleMonth(s0, 5);
  assert.equal(JSON.stringify(s0), snap, 'input state untouched');
  assert.equal(s1.scale, 90); assert.equal(s2.promo.A[2], 20); assert.equal(s3.add.B[4], 30); assert.deepEqual(s4.months, [M, 5].sort((a, b) => a - b));
  assert.equal(br.isEdited(s0), false); assert.ok(br.isEdited(s1) && br.isEdited(s2) && br.isEdited(s3)); assert.equal(br.isEdited(s4), false);
  // promo 0 / add back to zero remove the edit
  assert.deepEqual(br.setPromo(s2, 'A', 2, 0).promo.A, {});
  assert.deepEqual(br.addUnits(s3, 'B', 4, -30).add.B, {});
  // at least one month stays selected
  assert.deepEqual(br.toggleMonth(s0, M).months, [M]);
  assert.deepEqual(br.toggleMonth(s4, 5).months, [M]);

  const base = br.baseUnits(run);
  // unedited = the module's consensus in Supply units, untouched
  assert.deepEqual(br.editForecast(base, s0), { A: base.A, B: base.B });
  const u = ts.supplyUnits(run);
  assert.deepEqual(base.A, u.A.consensus); assert.deepEqual(base.B, u.B.consensus);
  // scale, promo, add
  const e1 = br.editForecast(base, s1);
  base.A.forEach((v, i) => close(e1.A[i], v * 0.9)); base.B.forEach((v, i) => close(e1.B[i], v * 0.9));
  const e2 = br.editForecast(base, s2);
  close(e2.A[2], base.A[2] * 1.2); assert.equal(e2.A[3], base.A[3]); assert.deepEqual(e2.B, base.B);
  const e3 = br.editForecast(base, s3);
  close(e3.B[4], base.B[4] + 30);
  // floored at zero
  assert.equal(br.editForecast(base, br.addUnits(s0, 'A', 0, -9999)).A[0], 0);
  // shift preserves the total and is clamped to what the month holds
  const sh = br.shiftUnits(s0, 'A', 3, 1, 60, br.editForecast(base, s0));
  const e4 = br.editForecast(base, sh);
  close(e4.A.reduce((a, b) => a + b, 0), base.A.reduce((a, b) => a + b, 0), 1e-6);
  close(e4.A[3], base.A[3] - 60, 1e-9); close(e4.A[1], base.A[1] + 60, 1e-9);
  const big = br.shiftUnits(s0, 'B', 0, 1, 1e6, br.editForecast(base, s0));
  assert.equal(big.add.B[0], -Math.floor(base.B[0]));
  assert.deepEqual(br.shiftUnits(s0, 'A', 2, 2, 10), s0);
});

test('the page builds on the to-supply mapping: unedited send = the module\'s solve', () => {
  for (const m of [0, M, APR, 6, 11]) {
    const r = br.sendToSupply({ ...br.initialState(), months: [m] }, run);
    const mod = ts.solveBridge(m, 'consensus', run);
    assert.deepEqual(r.months[0].F, mod.F);
    assert.deepEqual(r.months[0].records, mod.records);
    assert.deepEqual(r.kpi, mod.kpi);
    assert.deepEqual(r.months[0].item, mod.item);
  }
});

test('KPIs on the page equal solveNetwork output (single and multi-month)', () => {
  const s = br.toggleMonth(br.toggleMonth(br.setPromo(br.setScale(br.initialState(), 110), 'A', M, 15), APR), 7);
  const r = br.sendToSupply(s, run);
  assert.deepEqual(r.months.map(x => x.month), [M, APR, 7]);
  const fresh = r.months.map(mr => solveNetwork(mr.network).meta.kpi);
  r.months.forEach((mr, i) => assert.deepEqual(mr.kpi, fresh[i]));
  // the aggregate is computed the engine's way: one plan gives exactly its own KPIs
  assert.deepEqual(br.aggregateKpi([fresh[0]]), fresh[0]);
  const sum = f => fresh.reduce((a, k) => a + k[f], 0);
  assert.equal(r.kpi.demandQty, sum('demandQty')); assert.equal(r.kpi.onTime, sum('onTime'));
  assert.equal(r.kpi.late, sum('late')); assert.equal(r.kpi.short, sum('short'));
  assert.equal(r.kpi.onTimePct, +((100 * sum('onTime')) / sum('demandQty')).toFixed(1));
  // edited forecast reaches the records: Bike A forecast in the network = rounded edited value
  assert.equal(r.months[0].F.A, Math.round(br.editForecast(br.baseUnits(run), s).A[M]));
  // demand qty per month = orders + net forecast records
  for (const mr of r.months) assert.equal(mr.kpi.demandQty, mr.network.demands.reduce((a, d) => a + d.qty, 0));
});

test('experiment: promo +20% on Bike A', () => {
  const f = br.runExperiment('promo', run).facts;
  assert.ok(f.uplift > 0);
  assert.ok(f.short - f.shortBase > f.uplift, 'short rises by more than the uplift');
  assert.ok(f.ot < f.otBase);
  assert.ok(f.aOnTime < f.aOnTimeBase, 'Bike A ships fewer units on time');
  assert.equal(f.fa1.problemType, 'CapacityShort'); assert.equal(f.fa1.at, 'LINE-1'); assert.ok(f.fa1.qtyLate > 0);
  assert.equal(f.fa2.problemType, 'MaterialShort'); assert.equal(f.fa2.at, 'WHEEL');
  assert.deepEqual(f.baseCauses, ['MaterialShort@WHEEL']);
  assert.equal(f.causes.length, 2, 'two constraints bind');
  const order = br.runExperiment('promo', run).res.months[0].plan.meta.demandOrder;
  assert.ok(order.indexOf('FA-1') < order.indexOf('FA-2'), 'FA-1 is planned before FA-2');
});

test('experiment: cut the forecast 10%', () => {
  const f = br.runExperiment('cut', run).facts;
  assert.equal(f.forecastShortLate, 0, 'every forecast record on time');
  assert.equal(f.d4.problemType, 'LeadTimePlanBeforeCurrent');
  assert.equal(f.d4Short, 30); assert.equal(f.short, f.d4Short, 'D4 is the only short demand');
  assert.ok(f.ot > f.otBase && f.ot - f.otBase < 1, 'on time rises by less than a point');
  assert.ok(f.demand < f.demandBase);
  // "no forecast edit can fix it": D4 is short in every month at 70% and 130% of the forecast
  for (const sc of [70, 130]) for (let m = 0; m < 12; m++) {
    const r = br.sendToSupply({ ...br.setScale(br.initialState(), sc), months: [m] }, run).months[0];
    const d4 = r.plan.delivery.find(d => d.demand === 'D4');
    assert.equal(d4.short, 30);
  }
  assert.equal(ts.MAP.B.orders.includes('D4'), true);
});

test('experiment: also send April', () => {
  const x = br.runExperiment('apr', run), f = x.facts;
  assert.deepEqual(x.res.months.map(m => m.month), [M, APR]);
  assert.deepEqual(f.aprCauses, ['CapacityShort@LINE-1']);
  assert.deepEqual(f.marCauses, ['MaterialShort@WHEEL']);
  assert.equal(f.short, f.marShort + f.aprShort);
  assert.ok(f.ot < f.otBase);
  assert.ok(f.aprLate > 0 && f.aprShort > 0);
});

test('experiment: Bike B deal +40', () => {
  const f = br.runExperiment('dealB', run).facts;
  assert.equal(f.fb1.qty, f.fb1Base + 40);
  assert.ok(f.fa1First, 'FA-1 planned before FB-1');
  const recs = br.runExperiment('dealB', run).res.months[0].records;
  assert.equal(recs.find(r => r.id === 'FA-1').priority, recs.find(r => r.id === 'FB-1').priority);
  assert.equal(recs.find(r => r.id === 'FA-1').dueDay, 10); assert.equal(recs.find(r => r.id === 'FB-1').dueDay, 11);
  assert.ok(f.fb1.late > 0); assert.equal(f.fb1Rca.problemType, 'CapacityShort'); assert.equal(f.fb1Rca.at, 'LINE-1');
  assert.deepEqual(f.a, f.aBase, 'Bike A unchanged');
  assert.equal(f.short, f.shortBase);
});

test('experiments: each changes one thing, why texts render with numbers, FACTS', () => {
  for (const e of br.EXPERIMENTS) {
    const s0 = br.initialState(), s = e.apply(s0);
    const diffs = (s.scale !== 100) + Object.keys(s.promo.A).length + Object.keys(s.promo.B).length + Object.keys(s.add.A).length + Object.keys(s.add.B).length + (s.months.length - 1);
    assert.equal(diffs, 1, `${e.id} changes one thing`);
    const t = e.why(br.runExperiment(e.id, run).facts);
    assert.ok(!/undefined|NaN/.test(t), t);
  }
  const f = br.FACTS(run);
  assert.equal(f.monthLabel, run.labels[run.history + M]);
  assert.deepEqual(f.base, f.module);
  close(f.scaleA, ts.supplyUnits(run).A.scale); close(f.scaleB, ts.supplyUnits(run).B.scale);
  assert.equal(f.splitA, ts.SPLIT_A);
  assert.deepEqual(Object.keys(f.experiments), br.EXPERIMENTS.map(e => e.id));
});
