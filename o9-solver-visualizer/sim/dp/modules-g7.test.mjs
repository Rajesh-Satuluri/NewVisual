// Group 7 (o9 DP Platform) — every number a module quotes is checked against
// the engine, and the pure functions behind each canvas are tested.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as cmap from '../../modules/dp/capability-map.js';
import * as dpf from '../../modules/dp/data-foundation.js';
import * as npi from '../../modules/dp/npi-promo.js';
import * as exc from '../../modules/dp/collab-exceptions.js';
import { QUIZ, SELF_EXPLAIN } from '../../data/dp/g7.js';
import { DP_MODULES } from '../../components/dp-curriculum.js';
import { runForecast, EVENT_TYPES } from '../dp-engine.js';
import { DATASET, NPI_LAUNCH } from './series.js';
import { bias } from './accuracy.js';
import { lag1 } from '../../modules/dp/what-is-dp.js';

const IDS = ['dp-capability-map', 'dp-data-foundation', 'dp-npi-promo', 'dp-collab-exceptions'];
const close = (a, b, tol) => assert.ok(Math.abs(a - b) <= tol, `${a} ≉ ${b}`);

test('dp-capability-map: the map mirrors the Guide’s contents and links only to real modules', () => {
  const f = cmap.FACTS();
  assert.equal(f.blocks, 13);                       // process blocks in the Guide's capability list
  assert.equal(f.refSections, 4);                   // infrastructure, settings, benchmarks, old methods
  assert.deepEqual(f.documentedBlocks, ['ML Advanced Forecasting']);   // "only CML is documented in depth"
  assert.equal(f.byBlock.stat, 25);
  assert.equal(f.byBlock.cdp, 16);
  assert.equal(f.byBlock.npi, 3);
  assert.equal(f.largest, 'Basic ML / Stat Forecasting');
  assert.ok(f.taught > f.capabilities / 2 && f.taught < f.capabilities);
  const ids = new Set(DP_MODULES.map(m => m.id));
  for (const id of f.links) assert.ok(ids.has(id), `link to unknown module ${id}`);
  // the lanes cover every block; boxes do not overlap within a lane
  const boxes = cmap.layout();
  assert.equal(boxes.length, cmap.BLOCKS.length);
  for (const a of boxes) for (const b of boxes) if (a !== b && a.y === b.y) assert.ok(a.x + a.w <= b.x || b.x + b.w <= a.x);
  // engine read-outs quote the live run
  assert.equal(f.cleanse, 3);
  assert.equal(f.backtests, 48);
  assert.equal(f.npiWinner, 'naive');
  assert.match(cmap.engineNote('cleanse'), /^3 months corrected, 1 intermittent/);
  for (const b of cmap.BLOCKS) for (const c of b.caps) if (c.engine) assert.ok(cmap.engineNote(c.engine).length > 10, c.n);
});

test('dp-data-foundation: the replay grid is the engine trace, and master-data changes re-shape the iteration', () => {
  const f = dpf.FACTS();
  assert.equal(f.eventTypes, EVENT_TYPES.length);
  assert.equal(f.events, 135);
  assert.equal(f.groups, 11);
  assert.equal(f.counts.cleanse, 3); assert.equal(f.counts['cleanse-skip'], 1); assert.equal(f.counts.disaggregate, 2);
  assert.deepEqual(f.cleanses.map(c => c.group), ['KIDS-BIKE@DC-NORTH', 'HELMET@DC-NORTH', 'HELMET@DC-SOUTH']);
  assert.ok(f.zscoreCleanses !== f.cleanses.length);              // "the detector changes the cleanse column"
  assert.equal(f.itemLevelGroups, 6); assert.equal(f.leafLevelGroups, 13);
  // realignment: one fewer series, two leaves, naïve carries the combined level
  assert.equal(f.realignGroups, 10); assert.equal(f.northMembersAfter, 2);
  close(f.northAfter, f.northBefore + f.southBefore, 1e-9);
  assert.equal(f.realignLastSouth, 0);
  assert.equal(f.assortmentGroups, 10);
  const asst = dpf.runFor('item-location', 'rolling', 'assortment');
  assert.equal(asst.trace.filter(e => e.type === 'cleanse-skip').length, 0);   // "the skip event disappears"
  assert.equal(f.status.lateStart.length, 3);
  assert.ok(f.status.driverCoverage);
  // grid: every non-global event lands in exactly one cell; cells never complete before the stage to their left
  const run = runForecast(DATASET);
  const G = dpf.grid(run);
  const inCells = G.rows.flatMap(r => r.cells.flatMap(c => c.events));
  const perGroup = run.trace.filter(e => !dpf.GLOBAL.includes(e.type));
  assert.equal(inCells.length, perGroup.length);
  for (const r of G.rows) for (let j = 1; j < r.cells.length; j++) {
    if (r.cells[j].events.length && r.cells[j - 1].events.length) assert.ok(r.cells[j].first > r.cells[j - 1].done, `${r.key} ${r.cells[j].type}`);
  }
  for (const e of run.trace) assert.ok(dpf.describe(e).length > 10);
  // realignHistory moves volume without creating it
  const rh = dpf.realignHistory(DATASET.series, 'E-KIT', 'DC-SOUTH', 'DC-NORTH', 0.5);
  const tot = DATASET.series.filter(s => s.item === 'E-KIT').reduce((a, s) => a + s.history.reduce((x, y) => x + y, 0), 0);
  close(rh.from.reduce((a, b) => a + b, 0) + rh.to.reduce((a, b) => a + b, 0), tot, 1e-9);
});

test('dp-npi-promo: like-item beats the engine’s naïve on the launch ramp; the promo lift is the engine’s causal model', () => {
  const f = npi.FACTS();
  assert.equal(f.launch, NPI_LAUNCH); assert.equal(f.launchLabel, 'Jan Y3');
  assert.equal(f.engineWinner, 'naive');
  assert.equal(f.engineForecast, f.lastActual);                       // flat at the last month
  // "after 3 months, like-item from the same kit beats naïve by a wide margin"
  assert.ok(f.like3.ekit.wmape < f.naive3.wmape / 2);
  assert.ok(f.naive3.bias < -0.35 && f.naive3.bias > -0.45);          // quiz: "about −40%"
  // the analog is the decision: the kit's own curve is best, a flat accessory is worse than naïve
  for (const k of ['ebike', 'city', 'helmet']) assert.ok(f.like3.ekit.wmape < f.like3[k].wmape, k);
  assert.ok(f.like3.helmet.wmape > f.naive3.wmape);
  assert.ok(f.like3.ebike.bias < 0);                                  // "shallower, so it under-forecasts"
  assert.ok(f.launchEstimate50.bias > 0);                             // "the plan is optimistic"
  // promotion: reproducing the engine's own forecast, and the lift
  assert.ok(f.engineMatches < 1e-6);
  assert.deepEqual(f.promoMonths, ['Apr Y4', 'Oct Y4']);
  assert.deepEqual(f.dropped, []);
  close(f.promoCoef, 48, 1);                                          // quiz: "+48 units"
  close(f.priceCoef, -0.6, 0.06);                                     // quiz: "−0.6 units per $"
  close(f.liftAt[0], f.promoCoef - 20 * f.priceCoef, 1e-6);           // lift = promo coef + price effect
  assert.equal(f.noPromoLift, 0);
  assert.ok(f.deeperLift > f.liftTotal);
  close(f.withTotal, f.baseTotal + f.liftTotal, 1e-6);
  assert.deepEqual(f.deal, [0, 72, 180, 36, 0, 0]);
  // pure functions
  const prof = npi.analogProfile('ekit-north');
  close(prof.reduce((a, b) => a + b, 0) / prof.length, 1, 1e-12);
  const act = npi.launchActuals();
  const li = npi.likeItem(prof, { k: 3, actual: act, rescale: true });
  close(li.forecast.slice(0, 3).reduce((a, b) => a + b, 0), act.slice(0, 3).reduce((a, b) => a + b, 0), 1e-9);
  assert.equal(npi.likeItem(prof, { k: 3, estimate: 50, rescale: false, actual: act }).scale, 50);
  assert.equal(npi.naiveAt(act, 1), null);
  assert.deepEqual(npi.naiveAt(act, 4).slice(4), Array(8).fill(act[3]));
});

test('dp-collab-exceptions: the inbox is built from the engine’s results and ranked by impact', () => {
  const f = exc.FACTS();
  assert.equal(f.total, 20);
  assert.equal(f.seriesWith, 11);
  assert.deepEqual([...f.byType.bias].sort(), ['CITY-BIKE@DC-NORTH', 'E-KIT@DC-NORTH', 'E-KIT@DC-SOUTH', 'KIDS-BIKE@DC-NORTH']);
  assert.ok(f.byType.reasonability.includes('E-BIKE@DC-SOUTH'));
  assert.deepEqual([...f.byType.compare].sort(), ['KIDS-BIKE@DC-NORTH', 'KIDS-BIKE@DC-SOUTH']);
  assert.ok(f.ekitTs < -4 && f.cityTs < -4 && Math.abs(f.helmetTs) < 1);
  // quiz: "TS −7.6 with only a 4.5% bias" for CITY-BIKE @ DC-NORTH
  close(f.cityTs, -7.6, 0.05);
  const L = lag1('CITY-BIKE@DC-NORTH');
  close(bias(L.actual, L.forecast), -0.045, 0.002);
  assert.ok(f.ebikeReason > 0.25);
  assert.ok(f.kidsGap > 0.05);
  assert.equal(f.strict, 0); assert.ok(f.loose > f.total);
  assert.ok(f.pareto > 0.5);
  const list = exc.buildExceptions();
  for (let i = 1; i < list.length; i++) assert.ok(list[i - 1].impact >= list[i].impact);   // ranked
  assert.equal(list.at(-1).key, 'SPARE-WHEEL@DC-NORTH');               // "the spare part sits at the bottom"
  for (const e of list) assert.ok(e.action.length > 20);
  assert.match(list.find(e => e.key === 'E-KIT@DC-SOUTH' && e.type === 'bias').action, /launch curve/);
  // triangulation identity: Δ inventory = sell-in − sell-out
  assert.equal(f.tri.buildUp, 196); assert.equal(f.tri.lastInv, exc.EDI_EXAMPLE.startInv + 196);
  close(f.tri.fcstVsOut, 0.36, 0.005);
  assert.equal(exc.paretoShare([]), 0);
});

test('group 7: quizzes and self-explain prompts are well-formed', () => {
  for (const id of IDS) {
    assert.ok(QUIZ[id] && QUIZ[id].length >= 3, id);
    for (const q of QUIZ[id]) { assert.equal(q.options.length, 4); assert.ok(q.answer >= 0 && q.answer < 4); assert.ok(q.explanation.length > 40); }
    assert.ok(SELF_EXPLAIN[id] && SELF_EXPLAIN[id].length >= 1, id);
  }
  for (const m of [cmap, dpf, npi, exc]) assert.ok(m.IQ.length >= 3);
});
