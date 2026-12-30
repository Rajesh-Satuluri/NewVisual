// Group 8 (Demand–Supply Integration) — every number or claim a module's
// prose makes is checked against the engines (Demand and Supply), and the
// pure simulations the modules export are tested directly.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as dsi from '../../modules/dp/dsi.js';
import * as mi from '../../modules/dp/market-intel.js';
import * as rf from '../../modules/dp/rolling-forecast.js';
import * as tf from '../../modules/dp/time-fence.js';
import * as ts from '../../modules/dp/to-supply.js';
import { getRun } from '../../modules/dp/shared.js';
import { fvaInputs } from '../../modules/dp/fva.js';
import { applyTimeFence } from './consensus.js';
import { solveNetwork } from '../scs-engine.js';
import { WORKED } from '../networks.js';
import { QUIZ, SELF_EXPLAIN } from '../../data/dp/g8.js';

const close = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} ≉ ${b}`);
const IDS = ['dp-dsi', 'dp-market-intel', 'dp-rolling-forecast', 'dp-time-fence', 'dp-to-supply'];

test('group 8: quiz and self-explain shapes', () => {
  for (const id of IDS) {
    assert.ok(QUIZ[id].length >= 3, id);
    for (const q of QUIZ[id]) { assert.equal(q.options.length, 4); assert.ok(q.answer >= 0 && q.answer < 4); assert.ok(q.explanation.length > 40); }
    assert.ok(SELF_EXPLAIN[id].length >= 1, id);
  }
  for (const m of [dsi, mi, rf, tf, ts]) assert.ok(m.IQ.length >= 3);
});

test('dp-dsi: the balancing simulation and the quoted numbers', () => {
  const f = dsi.FACTS();
  close(f.annualD, f.annualC, 1e-6);                         // "supply equals demand over the year"
  assert.ok(f.shortMonths >= 5 && f.gap > 0);               // "and yet the summer months are short"
  assert.equal(f.peakLabel, 'Jul Y4');
  assert.ok(f.ba3Short > 0 && f.ba3Short < f.gap);          // build ahead closes part of it
  assert.equal(f.allocKey, 1); assert.ok(f.allocOther < f.noAllocKey);   // allocation protects key accounts, others pay
  close(f.noAllocKey, f.fillNone);                          // pro rata: key service = overall fill
  // "it depends": each cost profile picks a different mix
  const mixes = Object.values(f.best).map(b => `${b.shape}|${b.overtime}|${b.buildAhead}`);
  assert.equal(new Set(mixes).size, 3);
  assert.ok(f.best.storable.buildAhead > 0 && f.best.costly.buildAhead === 0);   // self-explain claim
  // pure function: conservation and lever effects
  const { demand, capacity } = dsi.dsiInputs();
  for (const lev of [{}, { shape: 0.5 }, { overtime: 0.2 }, { buildAhead: 3 }, { shape: 1, overtime: 0.3, buildAhead: 6, allocate: true }]) {
    const r = dsi.balance(demand, capacity, lev);
    close(r.demand.reduce((a, b) => a + b, 0), f.annualD, 1e-6);                  // shaping moves, never removes, demand
    r.demand.forEach((d, t) => close(r.regular[t] + r.overtime[t] + r.fromStock[t] + r.short[t], d, 1e-6));
    close(r.aheadUnits, r.fromStock.reduce((a, b) => a + b, 0), 1e-6);
    r.regular.forEach((x, t) => assert.ok(x + r.ahead[t] <= capacity[t] + 1e-6));   // never above base capacity
  }
  const a = dsi.balance([10, 30], [20, 20], { buildAhead: 1 });
  assert.deepEqual(a.short, [0, 0]); assert.deepEqual(a.ahead, [10, 0]); assert.equal(a.unitMonths, 10);
  const b = dsi.balance([10, 30], [20, 20], { allocate: true, keyShare: 0.5 });
  assert.equal(b.shortUnits, 10); assert.equal(b.keyService, 1);
});

test('dp-market-intel: signals, FVA and double counting', () => {
  const f = mi.FACTS();
  assert.equal(f.n, 11);
  assert.equal(f.kidsWinner, 'causal');
  assert.ok(f.kidsPromo > f.kidsStat);                      // promo lift double-counts on the causal model
  assert.ok(f.kidsCustomerPos < f.kidsStat);                // genuinely new information helps
  assert.equal(f.helped.customer, f.n);                     // "helps on every series"
  assert.ok(f.helped.pos > f.n / 2 && f.helped.pos < f.n);  // "sell-through on most"
  assert.ok(f.helped.social > 0 && f.helped.social < f.n / 2);   // "helps on some, hurts on others"
  assert.ok(f.total.customer > 0 && f.total.pos > 0);
  assert.ok(f.total.sales < 0 && f.total.promo < 0 && f.total.social < 0);
  assert.deepEqual(f.promoMonthsInWindow, ['Apr Y3', 'Oct Y3']);
  // the promo / sales signals reproduce the engine's planner inputs exactly
  const run = getRun();
  const g = run.groups.find(x => x.key === 'HELMET@DC-NORTH');
  const x = fvaInputs(g);
  const s = mi.applySignals(x, ['sales'], run.groups.indexOf(g)).steps[1].forecast;
  x.sales.forEach((v, i) => close(s[i], v, 1e-9));
  // deterministic
  const r1 = mi.applySignals(x, ['customer', 'social'], 3), r2 = mi.applySignals(x, ['customer', 'social'], 3);
  assert.deepEqual(r1.steps.at(-1).forecast, r2.steps.at(-1).forecast);
});

test('dp-rolling-forecast: horizon and accuracy claims', () => {
  const f = rf.FACTS();
  assert.equal(f.lastLabel, 'Dec Y3'); assert.equal(f.lastVisStatic, 1); assert.equal(f.lastVisRolling, 12);
  assert.equal(f.rollingEnd, 'Nov Y4');
  assert.ok(f.kidsRolling < f.kidsStatic);                  // rolling wins on the promo-driven default
  assert.ok(f.ebikeStatic < f.ebikeRolling);                // ...but not on E-BIKE ("measure it")
  close(f.cityRolling, f.cityStatic);                       // seasonal naïve: identical
  assert.equal(f.cityModel, 'seasonalNaive');
  assert.deepEqual(f.rollingWins, ['KIDS-BIKE@DC-NORTH']);
  const r = rf.rollingVsStatic('KIDS-BIKE@DC-NORTH');
  assert.equal(r.cycles.length, 12);
  r.cycles.forEach((c, m) => { assert.equal(c.visStatic, 12 - m); assert.equal(c.rolling.length, 12); });
  close(r.cycles[0].errRolling, r.cycles[0].errStatic);     // in January both are the same forecast
});

test('dp-time-fence: applyTimeFence behaves as the prose says', () => {
  const f = tf.FACTS();
  close(f.frozenPlan, f.prev0); assert.equal(f.frozenEvent.zone, 'frozen');
  close(f.slushPlan, f.prev3 * 1.1, 1e-9); assert.equal(f.slushEvent.zone, 'slush');
  close(f.liquidPlan, f.prev7 * 1.3, 1e-9); assert.equal(f.liquidEvents, 0);
  assert.equal(f.engineDefaultZone, 'slush'); close(f.engineDefaultMonth1, getRun().groups.find(g => g.key === 'CITY-BIKE@DC-NORTH').consensus[1] * 1.1, 1e-9);
  close(f.utilisation, 0.765); close(f.efficiency, 0.9);
  // quiz arithmetic
  const q = applyTimeFence([100, 100, 100, 200, 100], tf.propose([100, 100, 100, 200, 100], 3, 0.3), tf.POLICY);
  close(q.plan[3], 220, 1e-9);
  // summary: asked = accepted + blocked in every zone; rest-of-horizon change splits across zones
  const prev = getRun().groups.find(g => g.key === 'CITY-BIKE@DC-NORTH').consensus;
  const prop = tf.propose(prev, 0, 0.3, 12), res = applyTimeFence(prev, prop, tf.POLICY);
  const sm = tf.summary(prev, prop, res.plan, tf.POLICY);
  for (const z of tf.ZONES) close(sm[z].asked, sm[z].accepted + sm[z].blocked, 1e-9);
  assert.equal(sm.frozen.accepted, 0); assert.ok(sm.slush.blocked > 0); assert.equal(sm.liquid.blocked, 0);
  assert.equal(tf.zoneOf(1, tf.POLICY), 'frozen'); assert.equal(tf.zoneOf(2, tf.POLICY), 'slush'); assert.equal(tf.zoneOf(5, tf.POLICY), 'liquid');
});

test('dp-to-supply: the bridge, the solve and the scenario story', () => {
  const f = ts.FACTS();
  close(f.avgStatA, 210, 1e-9); close(f.avgStatB, 100, 1e-9);   // calibration as documented
  // forecast consumption and record split
  const b = ts.bridge(ts.DEFAULT_MONTH, 'consensus');
  assert.equal(b.net.A, Math.max(0, b.F.A - 80)); assert.equal(b.net.B, Math.max(0, b.F.B - 70));
  assert.equal(b.records.filter(r => r.item === 'FG-A@DC').reduce((a, r) => a + r.qty, 0), b.net.A);
  assert.equal(b.F.A, 175); assert.equal(b.net.A, 95);           // quiz numbers
  assert.deepEqual(b.network.demands.slice(0, 3).map(d => d.id), ['D1', 'D2', 'D4']);
  assert.equal(WORKED.demands.length, 5);                        // the shared network is not mutated
  // the plan is the Supply engine's own output
  const p = solveNetwork(b.network);
  assert.deepEqual(p.meta.kpi, ts.solveBridge(ts.DEFAULT_MONTH, 'consensus').kpi);
  // story: upside tips the tipping month; stat and consensus only material-short there
  assert.ok(f.upside.kpi.short > f.consensus.kpi.short && f.consensus.kpi.short >= f.stat.kpi.short);
  assert.deepEqual(f.consensus.types, ['MaterialShort']);
  assert.ok(f.upside.types.includes('CapacityShort'));
  assert.equal(f.d4.problemType, 'LeadTimePlanBeforeCurrent');
  assert.equal(f.peakLabel, 'Jul Y4'); assert.ok(f.peak.types.includes('CapacityShort'));
  assert.deepEqual(f.quiet.types, []);                            // quiet month: forecast records on time
  assert.ok(f.peak.kpi.short > f.upside.kpi.short);
});
