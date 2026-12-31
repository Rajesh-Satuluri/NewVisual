// Group 2 (Framing the Forecast) — every number a module quotes is checked
// against the engine, and every exported simulation is tested, so a change to
// the engine that breaks a caption fails here.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getRun } from '../../modules/dp/shared.js';
import * as hz from '../../modules/dp/horizon-cycle.js';
import * as gr from '../../modules/dp/granularity.js';
import * as df from '../../modules/dp/demand-function.js';
import * as de from '../../modules/dp/data-exploration.js';
import * as ol from '../../modules/dp/outliers.js';
import * as cr from '../../modules/dp/correlation-regression.js';
import * as sg from '../../modules/dp/segmentation.js';
import * as jd from '../../modules/dp/judgment.js';
import { QUIZ, SELF_EXPLAIN } from '../../data/dp/g2.js';
import { atLag } from './consensus.js';

const IDS = ['dp-horizon-cycle', 'dp-granularity', 'dp-demand-function', 'dp-data-exploration', 'dp-outliers', 'dp-correlation-regression', 'dp-segmentation', 'dp-judgment'];
const MODS = [hz, gr, df, de, ol, cr, sg, jd];

test('group 2: every module exports mount, ≥3 IQ, and its quiz / self-explain', () => {
  MODS.forEach((m, i) => {
    assert.equal(typeof m.mount, 'function', IDS[i]);
    assert.ok(m.IQ.length >= 3 && m.IQ.every(q => q.q && q.a && q.tip), IDS[i]);
    assert.equal(typeof m.FACTS, 'function', IDS[i]);
  });
  for (const id of IDS) {
    assert.ok(QUIZ[id]?.length >= 3, id);
    for (const q of QUIZ[id]) { assert.equal(q.options.length, 4); assert.ok(q.answer >= 0 && q.answer < 4 && q.explanation); }
    assert.ok(SELF_EXPLAIN[id]?.length >= 1, id);
  }
});

test('dp-horizon-cycle: horizon rule, version counts and lag facts', () => {
  assert.equal(hz.horizonNeeded(hz.activities(4)), 4);            // longest activity lead time
  assert.equal(hz.horizonNeeded(hz.activities(0.5)), 1);          // assembly then dominates
  assert.equal(hz.versionsPerTarget(21, 1), 21);                  // M2: 21-day horizon, daily cycle
  assert.equal(hz.versionsPerTarget(6, 1), 6);
  assert.equal(hz.versionsPerTarget(6, 3), 2);
  assert.deepEqual(hz.cycleWindow(1, 21), { made: 1, from: 1, to: 21 });
  const f = hz.FACTS();
  assert.equal(f.m2Versions, 21);
  assert.equal(f.horizonDefault, 4);
  assert.ok(f.cityLag6 > f.cityLag1);                             // "far-out forecasts are worse" on CITY-BIKE S
  assert.ok(f.ebikeLag6 < f.ebikeLag1);                           // the counter-example on E-BIKE N
  assert.equal(f.ebikeDecVersions, 6);                            // monthly cycle, h = 6 → 6 versions
  assert.ok(Math.abs(f.ebikeDecLag1 - f.ebikeDecActual) > Math.abs(f.ebikeDecLag6 - f.ebikeDecActual)); // "newest not automatically best"
  // every version for Dec Y3 is a real atLag lookup
  const s = hz.seriesVersions('E-BIKE@DC-SOUTH', 6);
  assert.equal(atLag(s.vers, getRun().history - 1, 1), f.ebikeDecLag1);
});

test('dp-granularity: noise grows as the grain gets lower', () => {
  const f = gr.FACTS();
  assert.deepEqual(f.counts, { total: 1, family: 2, item: 6, 'item-location': 11, leaf: 13 });
  assert.ok(f.ladder.leaf > f.ladder['item-location'] && f.ladder['item-location'] > f.ladder.item && f.ladder.item > f.ladder.total);
  assert.ok(f.ladder.family < f.ladder.total);                    // "not strictly monotone"
  const c = f.cov; assert.ok(c.total < c.family && c.family < c.item && c.item < c['item-location'] && c['item-location'] < c.leaf);
  assert.ok(f.southOnline > f.southRetail);                       // small leaf is noisier
  assert.equal(f.statLevel, 'item-location');
  assert.equal(gr.runAt('item-location'), getRun());
  assert.equal(gr.shortKey('CITY-BIKE@DC-NORTH/RETAIL', 13), 'CB·N·R');
});

test('dp-demand-function: the simulation behaves as the prose says', () => {
  assert.ok(Math.abs(df.demand(df.BASE) - df.Q0) < 1e-9);         // base state → base demand
  assert.ok(df.demand({ ...df.BASE, price: 449 }) > df.Q0);         // price down → demand up
  assert.ok(Math.abs(df.curveShift({ ...df.BASE, price: 449 })) < 1e-12);   // movement along the curve
  assert.ok(df.curveShift({ ...df.BASE, substitute: 600 }) > 0);   // substitute dearer → shift out
  assert.ok(df.curveShift({ ...df.BASE, complement: 55 }) < 0);    // complement dearer → shift in
  const f = df.FACTS();
  assert.ok(Math.abs(f.priceUp10 - (1.1 ** -1.5 - 1)) < 1e-12);
  assert.equal(f.coloursUp10, 0);
  assert.ok(Math.abs(f.julyVsAvg - 0.5) < 1e-12);                // BIKE_SEASON[6] = 1.5
  assert.ok(Math.abs(f.priceAt449 - 1000 * (449 / 499) ** -1.5) < 1e-9);
  assert.ok(f.r2k2 > f.r2k1 && f.r2k3 > f.r2k2);
  assert.ok(f.r2k8 >= f.r2k7);                                    // R² never falls
  assert.equal(f.bestAdjK, 6);                                    // adjusted R² peaks with six
  assert.ok(f.adjK8 < f.adjK6);
  assert.ok(Math.abs(f.coloursT) < 2 && Math.abs(f.complementT) < 2);
  assert.ok(Math.abs(f.priceCoefFull + 1.5) < 0.1);               // recovers the true elasticity
  assert.deepEqual(df.simulateHistory(), df.simulateHistory());   // deterministic
});

test('dp-data-exploration: helpers and quoted statistics', () => {
  const h = de.histogram([1, 2, 2, 3, 10], 3);
  assert.equal(h.reduce((s, b) => s + b.count, 0), 5);
  assert.equal(h[2].count, 1);                                    // the max lands in the last bin
  const sub = de.subseries([1, 2, 3, 4, 5, 6], 3);
  assert.deepEqual(sub[0].values, [1, 4]); assert.equal(sub[2].mean, 4.5);
  const f = de.FACTS();
  assert.ok(f.helmRawMean > f.helmCleanMean + 5);
  assert.ok(f.helmRawSd > 4 * f.helmCleanSd);                     // "inflates the SD several-fold"
  assert.ok(Math.abs(f.helmRawMedian - f.helmCleanMedian) < 2);   // median barely moves
  assert.deepEqual(f.helmFlagged, [20]);                          // Sep Y2
  assert.equal(f.cityPeakMonth, 6);                               // July
  assert.ok(f.spareZeros > f.spareN / 2);
  assert.equal(f.aCount, 6);
  assert.ok(f.top3Share > 0.45 && f.top3Share < 0.55);
});

test('dp-outliers: default pipeline reproduces the engine; quoted effects hold', () => {
  const f = ol.FACTS();
  assert.deepEqual(f.helmChange, f.engineHelmChanges);
  assert.deepEqual(f.helmChange, [{ t: 20, from: 405, to: 133 }]);   // HELMET Sep Y2, the injected ×3 error
  assert.deepEqual(f.kidsChange, f.engineKidsChanges);
  assert.deepEqual(f.kidsChange, [{ t: 1, from: 95, to: 73 }]);      // KIDS-BIKE Feb Y1
  assert.deepEqual(f.kidsWithoutFlags, [15]);                         // unprotected: a promo month is flagged
  assert.ok(f.kidsPromoMonths.includes(15));
  assert.ok(f.kidsIqrFlags.every(t => f.kidsPromoMonths.includes(t)) && f.kidsIqrFlags.length < f.kidsPromoMonths.length);
  assert.deepEqual(f.helmZFlags, [20]);
  assert.ok(f.hwRawSep > f.hwCleanSep * 1.2);                     // HW learns a September peak
  assert.ok(f.hwRawTotal > f.hwCleanTotal);
  assert.notEqual(f.bestRawK, f.bestCleanK);                      // tuning moved by the spike
  // dragging a spike into a quiet month is flagged by the rolling band
  const g = getRun().groups.find(x => x.key === 'HELMET@DC-NORTH');
  const y = [...g.cleansed]; y[29] *= 3;
  assert.ok(ol.detectAndCorrect(y, { skip: ol.knownCauses(g, 36) }).changes.some(c => c.t === 29));
});

test('dp-correlation-regression: r, slope and the regression output', () => {
  const f = cr.FACTS();
  assert.ok(f.kidsR < -0.8 && f.cityR > 0.95 && Math.abs(f.helmetR) < 0.2 && f.trendR > 0.9);
  assert.ok(f.kidsSlope < -2 && f.kidsSlope > -3);                // "about two and a half bikes per euro"
  assert.ok(Math.abs(f.multiPrice.t) > 10 && f.multiXmas.t > 2);
  assert.ok(f.multiR2 > f.simpleR2 && f.multiAdj > f.simpleR2);
  assert.ok(Math.abs(f.kidsOutlierR) < Math.abs(f.kidsR) - 0.3);  // one extreme point swings r
  const p = cr.fitPoints([{ x: 0, y: 1 }, { x: 1, y: 3 }, { x: 2, y: 5 }]);
  assert.ok(Math.abs(p.b - 2) < 1e-9 && Math.abs(p.a - 1) < 1e-9 && Math.abs(p.r - 1) < 1e-9);
  assert.equal(cr.fitPoints([{ x: 1, y: 1 }, { x: 1, y: 2 }]), null);
  assert.equal(cr.strength(-0.87), 'strong');
});

test('dp-segmentation: default cuts reproduce the engine; quoted counts hold', () => {
  const f = sg.FACTS();
  assert.ok(f.matchesEngineAbc && f.matchesEngineXyz && f.matchesEngineClass);
  assert.equal(f.nA + f.nB + f.nC, 11);
  assert.equal(f.nIntermittent, 1);
  assert.equal(f.spareClass, 'intermittent'); assert.equal(f.spareMetric, 'cumulative');
  assert.equal(f.maxOtherAdi, 1);
  assert.ok(f.aShare >= 0.8);
  assert.ok(f.xAt03 < 11 - 1);                                    // lowering the X cut splits the set
  // dragging the ADI cut to 1.0 turns every regular series intermittent
  const rows = sg.classify(getRun(), { ...sg.DEFAULT_CUTS, adi: 1.0 });
  assert.ok(rows.every(r => r.demandClass === 'intermittent' || r.demandClass === 'lumpy'));
  assert.equal(sg.treatment('A', 'X').startsWith('Automate'), true);
});

test('dp-judgment: the FVA window is the engine\'s; quoted effects hold', () => {
  const f = jd.FACTS();
  assert.ok(Math.abs(f.kidsStat - f.engineKidsStat) < 1e-12);
  assert.ok(Math.abs(f.kidsSales - f.engineKidsSales) < 1e-12);
  assert.ok(Math.abs(f.kidsCons - f.engineKidsCons) < 1e-12);
  assert.ok(f.kidsSales > f.kidsStat && f.kidsSalesBias > 0);     // optimism hurts
  assert.ok(f.kidsMarketing > f.kidsStat);                        // double-counted promo lift
  assert.ok(f.kidsCons < f.kidsStat);                             // blend helps at NORTH …
  assert.ok(f.kidsSouthCons > f.kidsSouthStat);                   // … and hurts at SOUTH
  assert.ok(f.helmUp10 > f.helmStat && f.helmUp10Bias > 0);       // blanket +10% hurts
  assert.ok(f.kidsNaive > f.kidsStat);
  assert.ok(f.helmUp10Hurt > f.helmUp10Helped);                   // "most months get worse"
  assert.ok(f.kidsPromo20 < f.kidsStat);                          // +20% in promo months happens to help (hindsight)
  const W = jd.fvaWindow('HELMET@DC-NORTH');
  assert.deepEqual(jd.applyOverrides([10, 20], { blanket: 0.1, months: { 1: 5 } }), [11, 5]);
  const s = jd.score(W, W.stat);
  assert.equal(s.helped + s.hurt, 0); assert.ok(Math.abs(s.fvaVsStat) < 1e-12);
});

test('dp-correlation-regression: Student-t helpers match published tables', () => {
  const near = (a, b, tol) => assert.ok(Math.abs(a - b) < tol, `${a} vs ${b}`);
  near(cr.pTwoSided(2.0, 30), 0.0546, 5e-4);          // two-sided p for t = 2, 30 dof
  near(cr.tQuantile(0.975, 30), 2.042, 1e-3);         // t-table critical values
  near(cr.tQuantile(0.975, 10), 2.228, 1e-3);
  near(cr.tQuantile(0.95, 5), 2.015, 1e-3);
  near(cr.tCdf(-1, 5), 0.1816, 1e-3);
  near(cr.pTwoSided(1.959964, 1e7), 0.05, 1e-4);      // → normal for large dof
  near(cr.tCdf(0, 7), 0.5, 1e-12);
  near(cr.tQuantile(0.025, 30), -cr.tQuantile(0.975, 30), 1e-9);
  near(cr.betaInc(0.5, 2, 2), 0.5, 1e-12);
});

test('dp-correlation-regression: p-values and 95 % intervals in the output table', () => {
  const f = cr.FACTS();
  assert.equal(f.n, 36); assert.equal(f.dof, 33);                       // "36 months … leaves 33"
  const [, price, xmas] = f.rows;
  assert.ok(price.value < -2.5 && price.value > -2.7);                  // "about −2.6 bikes per euro"
  assert.ok(xmas.value > 21 && xmas.value < 23);                        // "roughly +22 in December"
  for (const r of f.rows) {
    near2(r.lo, r.value - r.tCrit * r.se); near2(r.hi, r.value + r.tCrit * r.se);
    assert.equal(r.lo > 0 || r.hi < 0, r.p < 0.05);                     // CI excludes 0 ⇔ p < 0.05
  }
  assert.ok(price.p < 0.001 && xmas.p < 0.05 && xmas.lo > 0);
  const h = f.helmetRow;                                                // the crossing-zero example
  assert.ok(h.lo < 0 && h.hi > 0 && h.p > 0.05);
  assert.ok(Math.abs(f.tCrit10 - 2.228) < 1e-3);
  function near2(a, b) { assert.ok(Math.abs(a - b) < 1e-9); }
});

test('dp-judgment: newsvendor critical ratio worked example', () => {
  assert.equal(jd.criticalRatio(2, 1), 2 / 3);
  assert.ok(Math.abs(jd.normInv(0.975) - 1.95996) < 1e-4);
  assert.ok(Math.abs(jd.normInv(0.01) + 2.32635) < 1e-4);
  const n = jd.newsvendor(jd.BAKERY);
  assert.equal(n.cu, 2); assert.equal(n.co, 1);
  assert.ok(Math.abs(n.z - 0.4307) < 1e-3);
  assert.equal(Math.round(n.qty), 109);                                 // "bake ≈ 109 loaves"
  const even = jd.newsvendor({ ...jd.BAKERY, cost: 1.5 });               // Cu = Co → order the mean
  assert.ok(Math.abs(even.qty - jd.BAKERY.mean) < 1e-6);
  assert.ok(jd.newsvendor({ ...jd.BAKERY, cost: 2 }).qty < jd.BAKERY.mean);
});

test('dp-data-exploration: KDE and the small-multiples facts', () => {
  const { grid, bw } = de.kde([1, 2, 3, 4, 10]);
  let area = 0; for (let i = 1; i < grid.length; i++) area += (grid[i].x - grid[i - 1].x) * (grid[i].d + grid[i - 1].d) / 2;
  assert.ok(Math.abs(area - 1) < 0.01 && bw > 0);
  const fixed = de.kde([0], { bw: 1, lo: 0, hi: 0, points: 2 });
  assert.ok(Math.abs(fixed.grid[0].d - 1 / Math.sqrt(2 * Math.PI)) < 1e-12);
  const f = de.FACTS();
  const cov = f.facetCov;
  assert.ok(cov['CITY-BIKE@DC-NORTH'] > 0.25 && cov['HELMET@DC-NORTH'] < 0.1);   // "spread wide" vs "tight"
  assert.ok(cov['SPARE-WHEEL@DC-NORTH'] > 1);                                     // piled at zero
  assert.ok(f.helmBw > 0);
});
