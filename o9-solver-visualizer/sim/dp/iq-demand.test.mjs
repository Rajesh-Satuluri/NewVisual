// iq-demand.test.mjs — every engine number quoted in the rewritten Demand
// interview answers (IQ-STANDARD.md) is checked against the engine here,
// group by group. If the engine or the dataset changes and an answer goes
// stale, this fails.
import { test } from 'node:test';
import assert from 'node:assert/strict';

globalThis.window ??= globalThis;
globalThis.document ??= { addEventListener() {}, querySelector() { return null; }, createElement() { return { style: {}, getContext() { return null; } }; } };
globalThis.localStorage ??= { getItem() { return null; }, setItem() {}, removeItem() {} };

const load = id => import(`../../modules/dp/${id}.js`);
const answers = async id => (await load(id)).IQ.map(x => x.a).join(' ');
const quotes = (text, phrases) => { for (const p of phrases) assert.ok(text.includes(p), `answer should contain "${p}"`); };
const r = (v, d = 0) => Number(v.toFixed(d));
const pc = (v, d = 1) => r(v * 100, d);
const n0 = v => Math.round(v).toLocaleString('en-US');

test('B1 dp-what-is-dp: HELMET bias ripple', async () => {
  const f = (await load('what-is-dp')).FACTS();
  assert.deepEqual([r(f.helmet0.avgStock, 1), f.helmet0.lost, f.helmet0.stockoutMonths], [26.9, 0, 0]);
  assert.deepEqual([r(f.helmetUp.avgStock, 1), f.helmetUp.lost, f.helmetUp.stockoutMonths], [53.5, 0, 0]);
  assert.deepEqual([r(f.helmetDown.avgStock, 1), r(f.helmetDown.lost, 1), pc(f.helmetDown.fillRate), f.helmetDown.stockoutMonths], [4.3, 47.2, 97.0, 6]);
  quotes(await answers('what-is-dp'), ['<td>26.9</td>', '<td>53.5</td>', '<td>4.3</td>', '47.2 (fill rate 97.0%)']);
});

test('B1 dp-demand-types: BOM explosion and the component-forecast gap', async () => {
  const f = (await load('demand-types')).FACTS();
  assert.deepEqual([n0(f.city12), n0(f.ebike12), n0(f.spare12), n0(f.wheel12)], ['4,459', '3,046', '61', '15,071']);
  assert.deepEqual([n0(f.ekit12), n0(f.motor12)], ['1,644', '4,690']);
  assert.ok(Math.abs(2 * f.city12 + 2 * f.ebike12 + f.spare12 - f.wheel12) < 1e-6);
  assert.match(f.wheelModel, /Holt–Winters/);
  assert.deepEqual([pc(f.wheelGapNoUplift), pc(f.wheelGapUplift30)], [10.3, 20.0]);
  quotes(await answers('demand-types'), ['2 × 4,459 + 2 × 3,046 + 61 = <strong>15,071', '3,046 + 1,644 = <strong>4,690', '<strong>10.3%</strong>', '<strong>20.0%</strong>']);
});

test('B1 dp-process: HELMET correction and the KIDS-BIKE consensus', async () => {
  const f = (await load('process')).FACTS(), k = f.kids;
  assert.deepEqual([f.helmetCorrection.label, f.helmetCorrection.from, f.helmetCorrection.to], ['Sep Y2', 405, 133]);
  assert.equal(k.model, 'Causal regression');
  assert.deepEqual([r(k.stat), r(k.sales), r(k.marketing), r(k.consensus), r(k.released)], [385, 431, 443, 411, 409]);
  assert.deepEqual(k.weights, { stat: 0.5, sales: 0.25, marketing: 0.25 });
  assert.equal(pc(k.sales / k.stat - 1), 11.7);
  assert.equal(k.fenceEvents.length, 1);
  const e = k.fenceEvents[0];
  assert.deepEqual([e.t, e.zone, r(e.asked, 1), r(e.to, 1)], [0, 'frozen', 82.7, 81.0]);
  quotes(await answers('process'), ['<strong>405</strong>', '<strong>133</strong>', '431 (+11.7%)', 'asked for 82.7', '81.0 was kept', '= <strong>411</strong>']);
});

test('B1 dp-planning-vs-forecasting: layers and the June trade promotion', async () => {
  const f = (await load('planning-vs-forecasting')).FACTS(), t = f.tradeJun;
  assert.deepEqual([n0(f.statTotal), n0(f.plannerHalf), n0(f.marketingTotal), n0(f.finalTotal)], ['1,126', '61', '137', '1,324']);
  assert.deepEqual(f.promoLabels, ['Apr Y4', 'Oct Y4']);
  assert.deepEqual([pc(f.promoLift[0], 0), pc(f.promoLift[1], 0), pc(f.nonPromoLiftMax, 0)], [42, 47, 6]);
  assert.deepEqual([r(t.stat, 1), r(t.up, 1), r(t.dip, 1), r(t.net, 1)], [81.5, 24.4, -8.1, 16.3]);
  quotes(await answers('planning-vs-forecasting'), ['<strong>1,126</strong>', '<strong>+61</strong>', '<strong>+137</strong>', '<strong>1,324</strong>', '<strong>42%</strong>', '<strong>47%</strong>', '<strong>6%</strong>', '81.5', '<strong>+24.4</strong>', '<strong>−8.1</strong>', '<strong>16.3</strong>']);
});

test('B1 dp-sensing-shaping: heatwave, false signal and discount lift', async () => {
  const f = (await load('sensing-shaping')).FACTS();
  assert.equal(pc(f.heat.ratio), 12.5);
  assert.equal(pc(f.heat.correction[3], 0), 10);
  assert.equal(r(f.halfLife3, 1), 2.1);
  assert.deepEqual([pc(f.heat.nearPlan), pc(f.heat.nearSensed), pc(f.heat.farPlan), pc(f.heat.farSensed)], [26.2, 21.5, 6.1, 6.1]);
  assert.deepEqual([pc(f.nervous.ratio, 0), pc(f.nervous.nearPlan), pc(f.nervous.nearSensed)], [-8, 3.6, 8.0]);
  assert.deepEqual([pc(f.lift10), pc(f.lift20)], [17.1, 39.8]);
  assert.deepEqual([pc(0.9 * (1 + f.lift10) - 1), pc(0.8 * (1 + f.lift20) - 1)], [5.4, 11.8]);
  quotes(await answers('sensing-shaping'), ['<strong>12.5%</strong>', '= <strong>10%</strong>', 'about 2.1 weeks', '<strong>26.2%</strong>', '<strong>21.5%</strong>', '6.1% before and after', 'surprise of about −8%', '<strong>3.6%</strong>', '<strong>8.0%</strong>', '+17.1%', '+39.8%', '= +5.4%', '= +11.8%']);
});

test('B1 dp-aggregate-mbe: strategies and exception rules', async () => {
  const f = (await load('aggregate-mbe')).FACTS(), P = f.plans;
  assert.deepEqual([r(f.demandAvg), r(f.demandLow), r(f.demandPeak)], [372, 187, 572]);
  assert.deepEqual([r(P.chase.changes), r(P.chase.avgStock), n0(P.chase.cost)], [733, 0, '2,932']);
  assert.deepEqual([r(P.level.changes), r(P.level.avgStock), n0(P.level.cost)], [0, 322, '3,865']);
  assert.deepEqual([r(P.mixed.changes), r(P.mixed.avgStock), n0(P.mixed.cost)], [395, 93, '2,692']);
  assert.ok(P.mixed.cost < P.chase.cost && P.chase.cost < P.level.cost);
  assert.deepEqual([f.rows, f.cells], [13, 148]);
  assert.deepEqual([f.f25.count, pc(f.f25.captured, 0)], [14, 15]);
  assert.deepEqual([f.f50.count, pc(f.f50.captured, 0)], [12, 11]);
  assert.deepEqual([f.ab25.count, pc(f.ab25.captured, 0)], [1, 2]);
  assert.deepEqual([f.bias.count, pc(f.bias.captured, 0)], [56, 39]);
  assert.equal(pc(f.pareto20, 0), 43);
  assert.ok(f.biasRows.includes('CITY-BIKE@DC-NORTH/RETAIL') && f.biasRows.includes('CITY-BIKE@DC-NORTH/ONLINE'));
  quotes(await answers('aggregate-mbe'), ['148 cell-months', 'averages 372', 'from 187', '572 at the summer peak', '<td>733</td>', '<td>2,932</td>', '<td>322</td>', '<td>3,865</td>', '<td>395</td>', '<td>93</td>', '<td>2,692</td>', '<td>14</td><td>15%</td>', '<td>56</td><td>39%</td>', '<strong>43%</strong>']);
});

test('B2 dp-horizon-cycle: horizon, versions and lag accuracy', async () => {
  const f = (await load('horizon-cycle')).FACTS();
  assert.deepEqual([f.horizonDefault, f.m2Versions], [4, 21]);
  assert.deepEqual([pc(f.cityLag1), pc(f.cityLag6), pc(f.ebikeLag1), pc(f.ebikeLag6)], [5.1, 6.8, 8.4, 5.3]);
  assert.deepEqual([f.ebikeDecVersions, r(f.ebikeDecRange, 1), r(f.ebikeDecLag6, 1), r(f.ebikeDecLag1, 1), f.ebikeDecActual], [6, 14.9, 96.7, 106.8, 96]);
  quotes(await answers('horizon-cycle'), ['<strong>4-month</strong>', '<strong>5.1%</strong>', '<strong>6.8%</strong>', '<strong>14.9</strong>', '<strong>96.7</strong>', '<strong>106.8</strong>', '<strong>96</strong>', '<strong>5.3%</strong>', '<strong>8.4%</strong>', '<strong>21</strong> times']);
});

test('B2 dp-granularity: accuracy ladder by level', async () => {
  const f = (await load('granularity')).FACTS();
  const L = ['total', 'family', 'item', 'item-location', 'leaf'];
  assert.deepEqual(L.map(l => f.counts[l]), [1, 2, 6, 11, 13]);
  assert.deepEqual(L.map(l => r(f.cov[l], 2)), [0.20, 0.25, 0.33, 0.34, 0.34]);
  assert.deepEqual(L.map(l => pc(f.ladder[l])), [5.8, 5.4, 7.5, 9.1, 9.6]);
  assert.deepEqual([pc(f.southOnline), pc(f.southRetail), f.statLevel], [11.4, 5.9, 'item-location']);
  quotes(await answers('granularity'), ['<td>0.20</td><td>5.8%</td>', '<td>0.25</td><td>5.4%</td>', '<td>0.33</td><td>7.5%</td>', '<td>0.34</td><td>9.1%</td>', '<td>0.34</td><td>9.6%</td>', '<strong>11.4%</strong>', '<strong>5.9%</strong>', 'Item × location (11 series)']);
});

test('B2 dp-demand-function: determinants and nested fits', async () => {
  const f = (await load('demand-function')).FACTS();
  assert.deepEqual([pc(f.priceUp10), pc(f.incomeUp10), pc(f.substituteUp10), pc(f.complementUp10), pc(f.tastesUp10, 0), pc(f.coloursUp10, 0)], [-13.3, 7.9, 5.9, -1.9, 10, 0]);
  assert.equal(n0(f.priceAt449), '1,172');
  assert.equal(r(f.priceAt449 * 449 / 1000), 526);
  assert.deepEqual([r(f.r2k1, 3), r(f.r2k2, 3), r(f.r2k3, 3), r(f.r2k7, 3), r(f.r2k8, 3)], [0.922, 0.947, 0.955, 0.984, 0.984]);
  assert.equal(f.bestAdjK, 6);
  assert.deepEqual([r(f.adjK6, 4), r(f.adjK7, 4), r(f.coloursT, 2), r(f.complementT, 2)], [0.9818, 0.9815, -0.18, -0.63]);
  quotes(await answers('demand-function'), ['<strong>1,172</strong>', '<strong>€526k</strong>', '<td>−13.3%</td>', '<td>+7.9%</td>', '<td>+5.9%</td>', '<td>−1.9%</td>', '<td>+10%</td>', '<strong>0.922</strong>', '<strong>0.947</strong>', '<strong>0.955</strong>', '<strong>0.984</strong>', 'peaks at 6', 't = <strong>−0.18</strong>', 't = <strong>−0.63</strong>', '0.9818 to 0.9815']);
});

test('B2 dp-data-exploration: robust vs sensitive statistics, shapes', async () => {
  const f = (await load('data-exploration')).FACTS();
  assert.deepEqual([r(f.helmRawMean, 1), r(f.helmCleanMean, 1), r(f.helmRawSd, 1), r(f.helmCleanSd, 1), r(f.helmRawMedian, 1), r(f.helmCleanMedian, 1)], [139.6, 132.0, 46.2, 7.8, 134.5, 133.5]);
  assert.equal(r(f.helmRawMean - f.helmCleanMean, 1), 7.6);
  assert.equal(Math.round(f.helmRawSd / f.helmCleanSd), 6);
  assert.deepEqual([f.helmFlagged, r(f.helmFenceHi, 1)], [[20], 152.4]);
  assert.deepEqual([f.cityPeakMonth, r(f.cityPeakIndex, 2)], [6, 1.53]);
  assert.deepEqual([f.spareZeros, f.spareN, pc(f.top3Share, 0)], [25, 36, 50]);
  quotes(await answers('data-exploration'), ['<strong>152.4</strong>', '<strong>1.53×</strong>', '<strong>25 of 36</strong>', '<strong>50%</strong>', '<td>139.6</td><td>132.0</td>', '<td>46.2</td><td>7.8</td>', '<td>134.5</td><td>133.5</td>', 'about 7.6 units']);
});

test('B2 dp-outliers: detectors, corrections and what a spike does to models', async () => {
  const f = (await load('outliers')).FACTS();
  assert.deepEqual(f.helmChange, [{ t: 20, from: 405, to: 133 }]);
  assert.deepEqual(f.kidsChange, [{ t: 1, from: 95, to: 73 }]);
  assert.deepEqual([f.kidsWithoutFlags, f.kidsIqrFlags, f.kidsPromoMonths.length], [[15], [3, 15, 27, 33], 6]);
  assert.ok(!f.kidsPromoMonths.includes(1));
  assert.deepEqual([r(f.hwRawSep, 1), r(f.hwCleanSep, 1), n0(f.hwRawTotal), n0(f.hwCleanTotal), f.bestRawK, f.bestCleanK], [178.5, 132.7, '1,887', '1,637', 6, 12]);
  quotes(await answers('outliers'), ['<td>178.5</td><td>132.7</td>', '<td>1,887</td><td>1,637</td>', '<td>6 months</td><td>12 months</td>', '<strong>4 of the 6</strong>', 'corrects 95 to 73', '<strong>405</strong>', '<strong>133</strong>', '<strong>Apr Y2</strong>']);
});

test('B2 dp-correlation-regression: r values and the regression table', async () => {
  const f = (await load('correlation-regression')).FACTS();
  assert.deepEqual([r(f.kidsR, 2), r(f.cityR, 2), r(f.helmetR, 2), r(f.trendR, 2), r(f.kidsOutlierR, 2), r(f.kidsSlope, 2)], [-0.87, 0.98, 0.06, 0.97, -0.28, -2.54]);
  const [i, p, x] = f.rows;
  assert.deepEqual([f.n, f.dof, r(i.tCrit, 2)], [36, 33, 2.03]);
  assert.deepEqual([r(i.value, 2), r(i.se, 2), r(i.t, 2), r(i.lo, 2), r(i.hi, 2)], [585.58, 41.86, 13.99, 500.42, 670.74]);
  assert.deepEqual([r(p.value, 3), r(p.se, 3), r(p.t, 2), r(p.lo, 2), r(p.hi, 2)], [-2.582, 0.216, -11.97, -3.02, -2.14]);
  assert.deepEqual([r(x.value, 3), r(x.se, 3), r(x.t, 2), r(x.p, 3), r(x.lo, 2), r(x.hi, 2)], [21.937, 6.504, 3.37, 0.002, 8.70, 35.17]);
  assert.ok(i.p < 0.001 && p.p < 0.001);
  assert.deepEqual([r(f.multiR2, 3), r(f.multiAdj, 3), r(f.simpleR2, 3)], [0.820, 0.809, 0.758]);
  const h = f.helmetRow;
  assert.deepEqual([r(h.value, 3), r(h.t, 2), r(h.p, 3), r(h.lo, 3), r(h.hi, 3)], [0.018, 0.33, 0.745, -0.092, 0.127]);
  quotes(await answers('correlation-regression'), ['<td>−0.87</td>', '<td>0.98</td>', '<td>0.06</td>', '<td>0.97</td>', 'to <strong>−0.28</strong>', '<td>−2.582</td><td>0.216</td><td>−11.97</td>', '<td>+21.937</td><td>6.504</td><td>3.37</td>', '<strong>0.820</strong>', '<strong>0.809</strong>', '<td>585.58</td><td>41.86</td><td>13.99</td>', '[500.42, 670.74]', '[−3.02, −2.14]', '<td>0.002</td><td>[8.70, 35.17]</td>', 'coef 0.018, t = 0.33, p = 0.745', '[−0.092, 0.127]', '<td>0.758</td>', '−2.54 on its own', '36 − 3 = 33', 't<sub>crit</sub> = 2.03']);
});

test('B2 dp-segmentation: classes, demand-class numbers and cut sensitivity', async () => {
  const f = (await load('segmentation')).FACTS();
  const { DEFAULT_CUTS } = await load('segmentation');
  assert.deepEqual(DEFAULT_CUTS, { a: 0.8, b: 0.95, x: 0.5, y: 1.0, adi: 1.32, cv2: 0.49 });
  assert.deepEqual([f.nA, f.nB, f.nC, pc(f.aShare, 0), f.nSeasonal, f.nTrend, f.nNpi, f.nIntermittent, f.distinctRules], [6, 2, 3, 81, 2, 4, 2, 1, 6]);
  assert.deepEqual([r(f.spareAdi, 2), r(f.spareCv2, 2), f.spareClass, f.spareMetric, r(f.maxOtherAdi, 2)], [2.36, 0.11, 'intermittent', 'cumulative', 1]);
  assert.deepEqual([r(f.cityCov, 2), r(f.helmCov, 2), f.xAt03], [0.33, 0.06, 4]);
  quotes(await answers('segmentation'), ['A 6, B 2, C 3', '<strong>81%</strong>', '<strong>6</strong> distinct', 'ADI <strong>2.36</strong>', 'CV² <strong>0.11</strong>', 'ADI <strong>1.00</strong>', 'CoV <strong>0.33</strong>', '<strong>0.06</strong> is pure noise', 'only <strong>4</strong> series']);
});

test('B2 dp-judgment: override and consensus accuracy', async () => {
  const f = (await load('judgment')).FACTS();
  assert.deepEqual(f.window, ['Jan Y3', 'Dec Y3']);
  assert.deepEqual([pc(f.helmStat), pc(f.helmUp10), pc(f.helmUp10Bias), f.helmUp10Hurt, f.helmUp10Helped], [6.2, 10.7, 10.3, 9, 3]);
  assert.deepEqual([pc(f.kidsNaive), pc(f.kidsStat), pc(f.kidsSales), pc(f.kidsMarketing), pc(f.kidsCons)], [36.0, 7.8, 9.9, 12.2, 6.2]);
  assert.deepEqual([pc(f.kidsSalesBias), pc(f.kidsSouthCons), pc(f.kidsSouthStat)], [8.3, 11.7, 8.5]);
  quotes(await answers('judgment'), ['<strong>6.2%</strong>', '<strong>10.7%</strong>', '<strong>+10.3%</strong>', '<strong>9</strong> months', '<strong>3</strong>', '<td>36.0%</td>', '<td>7.8%</td>', 'bias +8.3%)</td><td>9.9%</td>', '<td>12.2%</td>', '<td>6.2%</td>', '<strong>11.7%</strong>', '<strong>8.5%</strong>']);
});
