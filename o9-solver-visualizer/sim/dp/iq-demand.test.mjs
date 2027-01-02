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

test('B3 dp-model-types: best-fit winners and short history', async () => {
  const f = (await load('model-types')).FACTS();
  assert.deepEqual(f.winners, {
    'CITY-BIKE@DC-NORTH': 'seasonalNaive', 'CITY-BIKE@DC-SOUTH': 'holtWintersMult', 'E-BIKE@DC-NORTH': 'arima', 'E-BIKE@DC-SOUTH': 'holt',
    'KIDS-BIKE@DC-NORTH': 'causal', 'KIDS-BIKE@DC-SOUTH': 'causal', 'HELMET@DC-NORTH': 'movingAverage', 'HELMET@DC-SOUTH': 'movingAverage',
    'SPARE-WHEEL@DC-NORTH': 'ses', 'E-KIT@DC-NORTH': 'naive', 'E-KIT@DC-SOUTH': 'naive' });
  assert.deepEqual([f.prelaunch, f.ekitMonths], ['qualitative', 12]);
  const hw = (await load('holt-winters')).FACTS(), o = (await load('outliers')).FACTS();
  assert.equal(hw.minLength, 26);
  assert.deepEqual([r(o.hwRawSep, 1), r(o.hwCleanSep, 1), o.bestCleanK, o.bestRawK], [178.5, 132.7, 12, 6]);
  const a = await answers('model-types');
  quotes(a, ['<strong>12</strong> months of history', '<strong>12</strong> active months', 'requires 26 months', '178.5 instead of 132.7', 'from 12 months to 6']);
});

test('B3 dp-naive: baseline, bias on a trend, window choice', async () => {
  const f = (await load('naive')).FACTS();
  assert.deepEqual([f.beatNaive, f.scored, f.naiveWins], [9, 11, ['E-KIT@DC-NORTH', 'E-KIT@DC-SOUTH']]);
  assert.deepEqual([pc(f.helmetNaiveBacktest), f.helmetWinner, pc(f.helmetWinnerBacktest)], [10.4, 'movingAverage', 6.9]);
  assert.deepEqual([pc(f.ebikeNaiveBias), pc(f.ebikeMa3Bias)], [-2.9, -5.8]);
  assert.deepEqual([r(f.helmetMa12Mad, 1), r(f.helmetNaiveMad12, 1), f.wmaExample], [6.5, 8.1, 117]);
  quotes(await answers('naive'), ['<strong>9 of 11</strong>', '<strong>10.4%</strong>', '<strong>6.9%</strong>', '<strong>−2.9%</strong>', '<strong>−5.8%</strong>', '= 117</code>', 'MAD of <strong>6.5</strong>', '<strong>8.1</strong> for naïve']);
});

test('B3 dp-ses: weights, alpha choice and the trend gap', async () => {
  const f = (await load('ses')).FACTS();
  assert.deepEqual(f.weight01.map(v => r(v, 3)), [0.1, 0.09, 0.081]);
  assert.deepEqual(f.weight08.map(v => r(v, 3)), [0.8, 0.16, 0.032]);
  assert.deepEqual([pc(f.helmetLow), pc(f.helmetHigh), f.helmetBestAlpha], [7.1, 11.7, 0.1]);
  assert.deepEqual([pc(f.ebikeLow), pc(f.ebikeHigh), f.ebikeBestAlpha], [25.2, 8.5, 0.6]);
  assert.deepEqual([f.ebikeLast, r(f.ebikeForecast01, 1)], [116, 97.5]);
  quotes(await answers('ses'), ['<td>0.10</td><td>0.09</td><td>0.081</td>', '<td>0.80</td><td>0.16</td><td>0.032</td>', '<td>7.1%</td><td>11.7%</td><td>0.1</td>', '<td>25.2%</td><td>8.5%</td><td>0.6</td>', '<strong>116</strong>', '<strong>97.5</strong>']);
});

test('B3 dp-holt-winters: indices, additive vs multiplicative, minimum history', async () => {
  const f = (await load('holt-winters')).FACTS();
  assert.deepEqual([f.bestMult.alpha, f.bestMult.beta, f.bestMult.gamma], [0.1, 0.05, 0.1]);
  assert.deepEqual([r(f.southJulMult, 2), r(f.southJanMult, 2), f.trueJul, f.trueJan, r(f.southJulAdd)], [1.52, 0.51, 1.5, 0.55, 73]);
  assert.deepEqual([pc(f.north.ses), pc(f.north.holt), pc(f.north.add), pc(f.north.mult), pc(f.north.snaive)], [26.8, 29.4, 11.2, 9.5, 8.0]);
  assert.deepEqual([pc(f.south.holt), pc(f.south.add), pc(f.south.mult), pc(f.south.snaive)], [31.9, 8.7, 4.6, 9.6]);
  assert.equal(f.minLength, 26);
  quotes(await answers('holt-winters'), ['α = <strong>0.1</strong>, β = <strong>0.05</strong>, γ = <strong>0.1</strong>', '<strong>1.52</strong>', '<strong>0.51</strong>', 'July +73', '<td>26.8%</td>', '<td>29.4%</td><td>31.9%</td>', '<td>11.2%</td><td>8.7%</td>', '<td>9.5%</td><td>4.6%</td>', '<td>8.0%</td><td>9.6%</td>', '<strong>26</strong> months']);
});

test('B3 dp-arima: stationarity checks and differencing', async () => {
  const f = (await load('arima')).FACTS();
  assert.deepEqual([f.ebikeWinner, f.ebikeWinnerParams], ['arima', { p: 2, d: 1 }]);
  assert.deepEqual([r(f.ebike[0].meanShift, 2), r(f.ebikeDiffMean, 2), r(f.ebikeSlope, 2)], [1.66, 2.29, 2.28]);
  assert.deepEqual(f.ebike.map(x => r(x.acf1, 2)), [0.85, -0.55, -0.71]);
  assert.deepEqual(f.helmet.map(x => r(x.acf1, 2)), [0.03, -0.39, -0.56]);
  assert.deepEqual([pc(f.ebikeHo.d0), pc(f.ebikeHo.d1), pc(f.ebikeHo.d2)], [8.4, 7.4, 16.1]);
  assert.deepEqual([pc(f.helmetHo.d0), pc(f.helmetHo.d1), pc(f.helmetHo.d2)], [7.3, 10.3, 51.8]);
  assert.equal(r(f.cityAcf12[1], 2), 0.55);
  quotes(await answers('arima'), ['<strong>p = 2, d = 1</strong>', '<strong>1.66</strong>', '<strong>2.29</strong>', '<strong>2.28</strong>', '<td>0.85</td><td>−0.55</td><td>−0.71</td><td>8.4%</td><td>7.4%</td><td>16.1%</td>', '<td>0.03</td><td>−0.39</td><td>−0.56</td><td>7.3%</td><td>10.3%</td><td>51.8%</td>', '<strong>0.55</strong>']);
});

test('B3 dp-causal: leading indicator, drivers and collinearity', async () => {
  const f = (await load('causal')).FACTS();
  assert.deepEqual([f.kidsWinner, pc(f.kidsCausal), pc(f.kidsSes), f.kidsModelDrivers], ['causal', 9.2, 22.7, ['promo', 'holiday', 'price']]);
  assert.deepEqual([f.indicatorBestLag, r(f.indicatorR0, 2), r(f.indicatorBestR, 2), r(f.indicatorR2Zero, 2), r(f.indicatorR2Best, 2)], [2, 0.40, 0.97, 0.16, 0.94]);
  assert.deepEqual([f.preDropped, f.fullDropped, r(f.prePromoLift, 1), r(f.promoLift, 1), r(f.promoT, 1), r(f.priceCoef, 2), r(f.promoR6, 2)], [['price'], [], 55.6, 43.1, 3.2, -0.74, 0.48]);
  quotes(await answers('causal'), ['<strong>9.2%</strong>', '<strong>22.7%</strong>', '<td>0.40</td><td>0.16</td>', '<td>0.97</td><td>0.94</td>', '<strong>55.6</strong>', '<strong>43.1</strong> units (t = 3.2)', '<strong>−0.74</strong>', '<strong>0.48</strong>']);
});

test('B3 dp-qualitative: Delphi vs open meeting, sales-force correction', async () => {
  const f = (await load('qualitative')).FACTS();
  assert.deepEqual([f.startMedian, pc(f.startSpread, 0), f.delphiFinalMedian, pc(f.delphiFinalSpread, 0), f.delphiRounds], [4900, 30, 4900, 3, 2]);
  assert.deepEqual([f.seniorStart, n0(f.meetingFinalMedian)], [7500, '7,495']);
  assert.deepEqual([n0(f.sfcRaw), n0(f.sfcAdjusted), pc(f.sfcCorrection)], ['2,260', '2,016', -10.8]);
  assert.equal(750 / 1.25, 600);
  quotes(await answers('qualitative'), ['<td>4,900</td><td>30%</td>', '<td>4,900</td><td>3% (below 10% from round 2)</td>', 'started at 7,500)</td><td>7,495</td>', '<strong>600</strong>', '<strong>2,260</strong>', '<strong>2,016</strong>', '<strong>−10.8%</strong>']);
});

test('B4 dp-accuracy: MAPE vs WMAPE, bias, zeros, course arithmetic', async () => {
  const f = (await load('accuracy')).FACTS();
  assert.deepEqual([pc(f.small.mape), pc(f.small.wmape), pc(f.tinyShare, 0)], [47.4, 6.7, 92]);
  assert.deepEqual([pc(f.bias.wmape), pc(f.bias.bias), r(f.bias.trackingSignal, 1)], [9.8, 9.8, 8.0]);
  assert.deepEqual([pc(f.bal.wmape), pc(f.bal.bias)], [5.1, 0.2]);
  assert.deepEqual([f.zero.mapeSkipped, pc(f.zero.mape), pc(f.zero.wmape)], [2, 16.4, 26.8]);
  // the course's worked numbers
  assert.equal((9 + 8 + 9 + 23) / 4, 12.25);
  assert.equal(r((8.91 + 6.90 + 10.34 + 10.85) / 4, 2), 9.25);
  assert.equal(r(228 / 4458 * 100, 2), 5.11);
  quotes(await answers('accuracy'), ['<strong>9.25%</strong>', '228 ÷ 4,458 = <strong>5.11%</strong>', '<strong>47.4%</strong>', '<strong>6.7%</strong>', '<strong>92%</strong>', 'WMAPE is <strong>9.8%</strong>', 'bias is <strong>+9.8%</strong>', '<strong>8.0</strong>', 'WMAPE is 5.1% and bias only +0.2%', '49 ÷ 4 = <strong>12.25</strong>', 'skips <strong>2</strong>', '<strong>16.4%</strong>', '<strong>26.8%</strong>']);
});

test('B4 dp-backtesting: in vs out of sample, origins, lag', async () => {
  const f = (await load('backtesting')).FACTS();
  assert.deepEqual([pc(f.hwIn), pc(f.hwOut), pc(f.naiveIn), pc(f.naiveOut)], [8.5, 10.9, 19.3, 41.4]);
  assert.deepEqual([f.helmetN, pc(f.helmetSpread.min), pc(f.helmetSpread.max), pc(f.helmetRo)], [12, 1.8, 7.7, 4.7]);
  assert.deepEqual([f.hwMinCut, f.roCityN, pc(f.roCity), pc(f.roNaive)], [26, 5, 10.2, 41.9]);
  assert.deepEqual([pc(f.cityLag1), pc(f.cityLag6)], [8.2, 14.1]);
  quotes(await answers('backtesting'), ['<td>8.5% (in-sample)</td><td>10.9%</td>', '<td>19.3% (one step ahead)</td><td>41.4%</td>', '<strong>12</strong> cut-offs', '<strong>1.8%</strong>', '<strong>7.7%</strong>', '<strong>4.7%</strong>', '<strong>8.2%</strong>', '<strong>14.1%</strong>', '<strong>26</strong> months', '<strong>5</strong> origins', '<strong>10.2%</strong>', '<strong>41.9%</strong>']);
});

test('B4 dp-best-fit: winners, ensemble, reasonability, stability', async () => {
  const m = await load('best-fit'), f = m.FACTS();
  assert.deepEqual([f.groups, f.families, f.cityWinner, pc(f.cityScore), pc(f.cityNaive)], [11, 8, 'Seasonal naïve', 7.8, 27.9]);
  assert.deepEqual(f.ensBeats, ['SPARE-WHEEL@DC-NORTH', 'E-KIT@DC-SOUTH']);
  assert.equal(m.REASONABLE, 0.3);
  assert.deepEqual([f.flagged, pc(f.flaggedVolShare)], [['E-BIKE@DC-SOUTH', 'E-KIT@DC-NORTH', 'E-KIT@DC-SOUTH'], 9.9]);
  assert.deepEqual([f.changed.length, f.comparable], [3, 9]);
  quotes(await answers('best-fit'), ['<strong>11</strong> series', '<strong>8</strong> different', '<strong>7.8%</strong>', '<strong>27.9%</strong>', '<strong>2 of 11</strong>', 'beyond ±30%', '<strong>3</strong> series are flagged', '<strong>9.9%</strong>', '<strong>3 of 9</strong>']);
});

test('B4 dp-lag-accuracy: decay by lag and pairs per lag', async () => {
  const f = (await load('lag-accuracy')).FACTS();
  assert.deepEqual([pc(f.kit1), pc(f.kit6), pc(f.city1), pc(f.city6)], [10.9, 37.0, 7.1, 7.2]);
  assert.deepEqual([pc(f.portfolio1), pc(f.portfolio6), f.worseAt6.length, f.smoothN], [7.0, 8.2, 8, 10]);
  assert.deepEqual(f.nByLag, [12, 11, 10, 9, 8, 7]);
  quotes(await answers('lag-accuracy'), ['<td>10.9%</td><td>37.0%</td>', '<td>7.1%</td><td>7.2%</td>', '<td>7.0%</td><td>8.2%</td>', '<strong>8 of 10</strong>', '<strong>12, 11, 10, 9, 8 and 7</strong>']);
});

test('B4 dp-fva: step-by-step value added', async () => {
  const f = (await load('fva')).FACTS();
  assert.deepEqual([f.n, f.window.from, f.window.to, f.window.weights], [11, 'Jan Y3', 'Dec Y3', { stat: 0.5, sales: 0.25, marketing: 0.25 }]);
  assert.deepEqual([pc(f.pNaive), pc(f.pStat), pc(f.pCons), pc(f.statVsNaive)], [17.0, 8.0, 8.5, 8.9]);
  assert.deepEqual([pc(f.consVsStat, 2), f.consBetter.length, pc(f.cityNCons), pc(f.cityNStat)], [-0.44, 5, 5.9, 7.1]);
  assert.deepEqual([pc(f.salesVsStat), f.salesWorse.length, pc(f.mktVsStat), pc(f.kidsStat), pc(f.kidsMkt), pc(f.noSalesVsStat, 2)], [-5.5, 10, -1.8, 7.8, 12.2, -0.52]);
  quotes(await answers('fva'), ['<td>17.0%</td>', '<td>8.0%</td><td>+8.9 pts vs naïve</td>', '<td>8.5%</td><td>−0.44 pts vs stat</td>', '<strong>−0.44</strong>', '<strong>5</strong> of 11', '5.9% against 7.1%', '<strong>−5.5</strong>', '<strong>10 of 11</strong>', '<strong>−1.8</strong>', '7.8% → 12.2%', '<strong>−0.52</strong>', 'from <strong>7.8%</strong> to <strong>12.2%</strong>']);
});

test('B5 dp-top-down-bottom-up: approaches scored at every level', async () => {
  const f = (await load('top-down-bottom-up')).FACTS(), A = f.all;
  const row = a => ['total', 'item', 'item-location', 'leaf'].map(l => pc(A[a][l].wmape));
  assert.deepEqual(row('topdown'), [5.1, 27.0, 27.3, 27.6]);
  assert.deepEqual(row('middle'), [2.5, 9.7, 11.4, 13.2]);
  assert.deepEqual(row('bottomup'), [3.5, 10.3, 12.1, 13.3]);
  assert.deepEqual([pc(A.hybrid.total.wmape), pc(A.hybrid.item.wmape), f.hybridTotalEqualsTopdown], [5.1, 10.8, true]);
  assert.deepEqual([f.bestTotal, f.bestItem, f.bestItemLoc, f.bestLeaf], ['middle', 'middle', 'middle', 'middle']);
  assert.ok(f.perCut.some(c => c.bestTotal === 'bottomup'));
  assert.deepEqual([r(f.tdItemRatio, 1), pc(f.cityTD), pc(f.cityBU), pc(f.helmetTD), pc(f.helmetBU), pc(f.maxGap), f.months], [2.6, 27.1, 9.7, 23.2, 5.1, 9.1, 12]);
  quotes(await answers('top-down-bottom-up'), ['<strong>27.0%</strong>', '<strong>10.3%</strong>', '<strong>2.6×</strong>', '27.1% against 9.7%', '<td>5.1%</td><td>27.0%</td><td>27.3%</td><td>27.6%</td>', '<td>2.5%</td><td>9.7%</td><td>11.4%</td><td>13.2%</td>', '<td>3.5%</td><td>10.3%</td><td>12.1%</td><td>13.3%</td>', '(<strong>5.1%</strong>)', '(<strong>10.8%</strong>)', '<strong>9.1%</strong>', 'scores <strong>5.1%</strong>', 'scores <strong>2.5%</strong>', 'bottom-up <strong>3.5%</strong>', '23.2% against 5.1%']);
});

test('B5 dp-disaggregation: mix windows, profiles and the course mix arithmetic', async () => {
  const f = (await load('disaggregation')).FACTS(), w = f.worked;
  assert.deepEqual([pc(f.onlineShare3, 0), pc(f.onlineShare12, 0), pc(f.onlineShareAll, 0), f.cityBest, pc(f.cityErr3), pc(f.cityErr36)], [25, 21, 19, 3, 6.6, 10.4]);
  assert.deepEqual([pc(f.helmetErr1), pc(f.helmetErr36), f.helmetBest, f.partsBest, pc(f.partsSeas1)], [6.8, 4.9, 30, 1, 59.6]);
  assert.deepEqual([pc(f.cityFlat12, 0), pc(f.cityJanSeas, 0), pc(f.cityJulSeas, 0), pc(f.bikesSeas1), pc(f.bikesBestFlat)], [49, 39, 63, 11.3, 17.7]);
  assert.deepEqual([pc(f.cityRecGap), pc(w.all.C), pc(w.last2.C)], [5.1, 23.8, 27.5]);
  // the course's mix example: weekly shares weighted 0.1/0.2/0.3/0.4 reproduce its 0.252 / 0.496
  const mix = kids => kids.map((k, i) => [0.1, 0.2, 0.3, 0.4][i] * k / [10, 11, 12, 13][i]).reduce((a, b) => a + b, 0);
  assert.deepEqual([r(mix([3, 3, 3, 3]), 3), r(mix([4, 5, 6, 7]), 3)], [0.252, 0.496]);
  assert.deepEqual([r(14 * 0.252, 3), r(14 * 0.496, 3)], [3.528, 6.944]);
  quotes(await answers('disaggregation'), ['<strong>0.252</strong>', '<strong>0.496</strong>', '<strong>3.528</strong>', '<strong>6.944</strong>', 'up to <strong>5.1%</strong>', '25% of CITY-BIKE over the last 3 months, 21% over 12, 19% over 36', '6.6% error vs 10.4% at 36', '6.8% error with 1 month, 4.9% with 36', '30-month window', 'worst (59.6%)', '49% every month', '39% in January, 63% in July (11.3% error vs 17.7% flat)', '(<strong>23.8%</strong>)', '(<strong>27.5%</strong>)']);
});

test('B5 dp-consensus: weights, bias and out-of-sample blends', async () => {
  const f = (await load('consensus')).FACTS(), W = f.worked;
  assert.deepEqual([W.err, W.inv], [{ stat: 0.08, sales: 0.16, marketing: 0.1 }, { stat: 12.5, sales: 6.25, marketing: 10 }]);
  assert.deepEqual([pc(W.weights.stat), pc(W.weights.sales), pc(W.weights.marketing)], [43.5, 21.7, 34.8]);
  assert.deepEqual([pc(f.oos.default.raw), pc(f.oos.default.debiased), pc(f.oos.learned.raw), pc(f.oos.learned.debiased), pc(f.oos.stat.raw), pc(f.oos.stat.debiased)], [10.3, 10.0, 10.4, 10.3, 9.5, 9.6]);
  assert.deepEqual([f.statBeatsDefault, f.n, f.defaultW], [7, 11, { stat: 0.5, sales: 0.25, marketing: 0.25 }]);
  assert.deepEqual([pc(f.streamBias.sales), f.salesHigh, pc(f.streamErr.sales), pc(f.streamErr.stat), pc(f.streamBias.marketing), pc(f.kidsMktBias)], [10.6, 11, 13.5, 8.0, 2.0, 7.9]);
  quotes(await answers('consensus'), ['<strong>10.3%</strong>', '<strong>9.5%</strong>', '<strong>7 of 11</strong>', '<td>8%</td><td>12.5</td><td>43.5%</td>', '<td>16%</td><td>6.25</td><td>21.7%</td>', '<td>10%</td><td>10</td><td>34.8%</td>', '<td>10.3%</td><td>10.0%</td>', '<td>10.4%</td><td>10.3%</td>', '<td>9.5%</td><td>9.6%</td>', '<strong>+10.6%</strong>', '<strong>11 of 11</strong>', '<strong>13.5%</strong>', '<strong>8.0%</strong>', '(+2.0%)', '<strong>+7.9%</strong>']);
});

// ── B6: ML Forecasting (the ML panel engine) ────────────────────────────────
const { runML } = await import('../dp-ml.js');
const { PANEL } = await import('./ml/panel.js');

test('B6 dp-ml-basics: overfitting by depth and the Bayesian update', async () => {
  const f = (await load('ml-basics')).FACTS();
  assert.deepEqual([f.trainRows, f.testRows], [715, 360]);
  assert.deepEqual(f.trainOff.map(v => pc(v)), [12.2, 8.5, 4.5, 1.7, 0.4, 0.1]);
  assert.deepEqual(f.testOff.map(v => pc(v)), [15.7, 14.5, 14.5, 16.0, 15.6, 16.4]);
  assert.deepEqual([f.bestDepth, f.deep.bestRound, pc(f.deepOn.test)], [2, 18, 15.3]);
  assert.deepEqual(f.bayes.map(b => [r(b.mean, 1), r(b.sd, 1)]), [[53.4, 9.4], [54.0, 7.4], [55.1, 6.3]]);
  quotes(await answers('ml-basics'), ['715 training rows', '360 test rows', '<td>12.2%</td><td>8.5%</td><td>4.5%</td><td>1.7%</td><td>0.4%</td><td>0.1%</td>', '<td>15.7%</td><td>14.5%</td><td>14.5%</td><td>16.0%</td><td>15.6%</td><td>16.4%</td>', '<strong>18</strong> boosting', '<strong>15.3%</strong>', '<td>53.4</td><td>9.4</td>', '<td>54.0</td><td>7.4</td>', '<td>55.1</td><td>6.3</td>', '150 for weekly, 64 for monthly', '50 weekly, 20 monthly']);
});

test('B6 dp-deep-learning: learning rates and the RNN state', async () => {
  const f = (await load('deep-learning')).FACTS();
  assert.deepEqual([f.params, r(f.good.start, 3), r(f.good.train, 4), r(f.good.test, 4), r(f.slow.train, 3), f.wildDiverged], [37, 0.414, 0.0121, 0.0131, 0.021, true]);
  assert.deepEqual([f.long.bestTestEpoch, r(f.long.bestTest, 4)], [2600, 0.0128]);
  assert.deepEqual(f.rnn.map(x => r(x.h, 3)), [0.664, 0.624, -0.088]);
  assert.equal(r(Math.tanh(-0.4), 2), -0.38);
  quotes(await answers('deep-learning'), ['37 parameters', 'from 0.414 to 0.0121; test loss 0.0131', 'Still at 0.021', 'epoch <strong>2,600</strong> (0.0128)', '<strong>0.664</strong>', '<strong>0.624</strong>', '<strong>−0.088</strong>', 'tanh(−0.4) ≈ −0.38']);
});

test('B6 dp-cml-drivers: driver value, encodings and per-market drivers', async () => {
  const f = (await load('cml-drivers')).FACTS();
  assert.deepEqual([pc(f.all), pc(f.noPromo), pc(f.none), pc(f.flag), pc(f.tri)], [14.0, 15.5, 18.1, 13.6, 13.7]);
  assert.deepEqual([f.promoActual, r(f.promoWith, 1), r(f.promoWithout, 1)], [86, 59.1, 46.7]);
  assert.deepEqual([f.southStep, r(f.southShort, 1), r(f.southLong, 1)], [5, 42.2, 54.7]);
  assert.deepEqual(f.southLog.map(l => [l.driver, l.action]), [['price', 'excluded'], ['promo', 'neutral-beyond']]);
  quotes(await answers('cml-drivers'), ['all drivers <strong>14.0%</strong>', '<strong>15.5%</strong>', '<strong>18.1%</strong>', '(actual 86)', '<strong>59.1</strong>', '<strong>46.7</strong>', 'single flag scores <strong>13.6%</strong>, one-hot <strong>14.0%</strong>, triangular <strong>13.7%</strong>', '<strong>42.2</strong>', '<strong>54.7</strong>', 'lags 1, 2, 3 and 12', 'lags 6, 7, 8 and 12']);
  const st = (await load('cml-strategy')).FACTS();
  assert.deepEqual([st.lags1, st.lags6, st.lags13], [[1, 2, 3, 12], [6, 7, 8, 12], [13, 14, 15, 24]]);
});

test('B6 dp-cml-objective: zero mass, negatives and trained objectives', async () => {
  const m = await load('cml-objective');
  const runs = Object.fromEntries(m.OBJ.map(o => [o.key, runML(PANEL, m.ML_CFG(o.key))]));
  const f = m.FACTS(m.objectiveSummary(runs));
  assert.deepEqual([r(f.spareMean, 2), pc(f.spareZeros, 0), pc(f.spareNormalNeg, 0), pc(f.helmetNormalNeg, 2), pc(f.spareTweedieZero, 0), pc(f.spareTweedieZero11, 0)], [0.88, 44, 10, 0.37, 27, 49]);
  assert.deepEqual([pc(f.overall.tweedie), pc(f.overall.regression), pc(f.overall.poisson), f.bestOverall], [15.1, 15.6, 13.9, 'poisson']);
  assert.deepEqual([pc(f.spare.tweedie), pc(f.spare.regression), pc(f.spare.poisson)], [76.5, 82.1, 78.2]);
  quotes(await answers('cml-objective'), ['<td>15.1%</td><td>76.5%</td>', '<td>15.6%</td><td>82.1%</td>', '<td>13.9%</td><td>78.2%</td>', '44% of months are zero', '<strong>27%</strong>', '<strong>49%</strong>', 'mean 0.88 units a month, 44% zeros', '<strong>10%</strong>', '<strong>0.37%</strong>', '<strong>82.1%</strong> with regression against <strong>76.5%</strong>']);
});

test('B6 dp-cml-strategy: direct vs recursive vs hybrid', async () => {
  const f = (await load('cml-strategy')).FACTS();
  assert.deepEqual([pc(f.direct), pc(f.recursive), pc(f.hybrid), pc(f.fed)], [13.8, 15.1, 13.4, 15.3]);
  assert.deepEqual(f.models, { direct: 6, recursive: 1, hybrid: 3 });
  assert.deepEqual([f.step1Same, f.recWorseSteps, pc(f.recStepLast), pc(f.dirStepLast), pc(f.driftMax)], [true, 5, 18.5, 17.4, 6.1]);
  quotes(await answers('cml-strategy'), ['direct <strong>13.8%</strong> WMAPE with <strong>6</strong>', 'recursive <strong>15.1%</strong> with <strong>1</strong>', '<strong>13.4%</strong> with <strong>3</strong>', 'at <strong>5</strong> of steps 2–6', '<strong>18.5%</strong> against <strong>17.4%</strong>', '<strong>6.1%</strong>', '15.3% against 15.1%', 'up to 40% faster', '24 months mid term and 36 planning months']);
});

test('B6 dp-cml-slicing: backtest by slicing and the size-based score', async () => {
  const f = (await load('cml-slicing')).FACTS(), e = f.example;
  assert.deepEqual([pc(f.global), pc(f.sliced.item), pc(f.sliced.region), pc(f.sliced.store)], [15.1, 13.7, 16.5, 19.0]);
  assert.deepEqual([pc(f.gain.item), pc(f.gain.region), pc(f.gain.store)], [1.5, -1.4, -3.8]);
  assert.deepEqual([pc(f.kidsGlobal), pc(f.kidsSliced), pc(f.spareSliced), pc(f.spareGlobal), r(f.storeScore, 3)], [17.4, 11.0, 79.5, 73.4, 0.037]);
  assert.deepEqual([e.sizes, r(e.medianBalance, 2), r(e.iqrScore, 2), r(e.shapePenalty, 2), r(e.imbalancePenalty, 2), r(e.sliceCountPenalty, 2)], [[18, 6, 3, 2, 1], 0.5, 0.67, 3.84, 3.6, 0.17]);
  assert.equal(f.docTie, true);
  quotes(await answers('cml-slicing'), ['<td>1</td><td>15.1%</td>', '<td>5</td><td>13.7%</td><td>−1.5 pts</td>', '<td>2</td><td>16.5%</td><td>+1.4 pts</td>', '<td>6</td><td>19.0%</td><td>+3.8 pts</td>', '17.4% to 11.0%', '<strong>79.5%</strong> against <strong>73.4%</strong>', '= <strong>0.5</strong>', '<strong>0.67</strong>', '<strong>3.84</strong>', '= <strong>3.6</strong>', '= <strong>0.17</strong>', '<strong>0.037</strong>', 'exceeds 45,000']);
});

test('B6 dp-multi-level: iterations and seams', async () => {
  const f = (await load('multi-level')).FACTS();
  assert.deepEqual(f.iterations.map(i => [i.name, i.level, i.start, i.end, i.strategy, i.models]), [['short', 'store', 1, 4, 'direct', 5], ['mid', 'region', 5, 8, 'hybrid', 2], ['long', 'item', 9, 12, 'recursive', 1]]);
  assert.deepEqual([pc(f.byIteration.short), pc(f.byIteration.mid), pc(f.byIteration.long), pc(f.wmape), f.totalModels], [15.6, 17.3, 18.9, 17.3, 8]);
  assert.deepEqual(f.seams.map(s => [s.at, r(s.jump, 1), r(s.typical, 1), r(s.disagreement, 1), r(s.ratio, 2)]), [[5, 5.1, 5.8, 4.4, 0.88], [9, 6.3, 5.8, 1.3, 1.09]]);
  quotes(await answers('multi-level'), ['<td>1–4</td><td>Store</td><td>Direct</td><td>5</td><td>15.6%</td>', '<td>5–8</td><td>Region</td><td>Hybrid</td><td>2</td><td>17.3%</td>', '<td>9–12</td><td>Item</td><td>Recursive</td><td>1</td><td>18.9%</td>', '<strong>8</strong> models', '<strong>17.3%</strong>', '<td>5.1</td><td>5.8</td><td>4.4</td>', '<td>6.3</td><td>5.8</td><td>1.3</td>', '0.88× and 1.09×', '200,000', 'up to 50%']);
});

test('B6 dp-explainability: SHAP vs stepwise and importance', async () => {
  const f = (await load('explainability')).FACTS(runML(PANEL, { focus: 'KIDS-BIKE@N1' }));
  assert.deepEqual([f.objective, f.shapAddsUp, f.stepwiseAddsUp], ['tweedie', true, true]);
  assert.deepEqual([r(f.promoPred, 1), r(f.promoBase, 1), r(f.promoShap, 1), r(f.promoBaseline, 1), r(f.promoStepwise, 1)], [63.0, 47.1, 12.5, 46.6, 16.4]);
  const q = f.quietShapPromo.map(v => r(v, 1));
  assert.ok(Math.max(...q) <= -2.2 && Math.min(...q) >= -2.8 && f.quietStepwisePromo.every(v => v === 0));
  assert.deepEqual([f.gainTop, f.splitTop, f.topFeatureGain, f.topFeatureSplit, pc(f.priceGain), pc(f.promoGain), f.order], ['Seasonality', 'Recent history', 'lag_12', 'lag_1', 17.8, 8.3, ['Price', 'Promo', 'Holiday']]);
  quotes(await answers('explainability'), ['<strong>63.0</strong>', 'base <strong>47.1</strong>', '<strong>+12.5</strong>', 'about −2.2 to −2.8', 'baseline <strong>46.6</strong>', '<strong>+16.4</strong>', '<strong>Seasonality</strong> (top feature lag_12)', '<strong>Recent history</strong> (top feature lag_1)', '<strong>17.8%</strong>', '<strong>8.3%</strong>', 'Price, Promo, Holiday', 'not available for backtests']);
});

test('B7 dp-capability-map: the capability list', async () => {
  const f = (await load('capability-map')).FACTS();
  assert.deepEqual([f.capabilities, f.largest, f.byBlock.stat, f.documented, f.documentedBlocks], [92, 'Basic ML / Stat Forecasting', 25, 11, ['ML Advanced Forecasting']]);
  const n = (await load('npi-promo')).FACTS();
  assert.deepEqual([n.engineWinner, n.engineForecast, n.lastActual], ['naive', 42, 42]);
  const c = (await load('collab-exceptions')).FACTS();
  assert.deepEqual([c.total, c.series, c.top.key, c.top.type], [20, 11, 'E-BIKE@DC-SOUTH', 'reasonability']);
  quotes(await answers('capability-map'), ['<strong>92</strong> capabilities', '<strong>25</strong>', '<strong>11</strong> are documented', 'flat at its last month (42)', '20 exceptions on 11 series', 'R2024.03', 'R2024.09']);
});

test('B7 dp-data-foundation: realignment, assortment and the iteration trace', async () => {
  const f = (await load('data-foundation')).FACTS();
  assert.deepEqual([f.northBefore, f.southBefore, f.northAfter, f.realignLastSouth, f.groups, f.realignGroups, f.assortmentGroups], [95, 42, 137, 0, 11, 10, 10]);
  assert.deepEqual([f.events, f.eventTypes, f.counts.cleanse, f.counts.backtest, f.counts['best-fit']], [135, 15, 3, 48, 11]);
  assert.deepEqual([f.status.leaves, f.status.months, f.status.lateStart.length], [13, 36, 3]);
  assert.ok(f.cleanses.some(c => c.group === 'HELMET@DC-NORTH' && c.from === 405 && c.to === 133));
  quotes(await answers('data-foundation'), ['from <strong>95</strong> to <strong>137</strong> (95 + 42)', '<strong>10</strong> series instead of 11', '<strong>135</strong> events of <strong>15</strong> types', '13 leaves, 36 months', 'SPARE-WHEEL from Nov Y1', 'corrects <strong>3</strong> points', 'from 405 to 133', '<strong>48</strong> candidate backtests', '<strong>11</strong> best-fit']);
});

test('B7 dp-npi-promo: like-item launch, naive bias, promotion lift, deals', async () => {
  const m = await load('npi-promo'), f = m.FACTS();
  assert.equal(m.TARGET, 'E-KIT@DC-SOUTH');
  assert.equal(f.launchLabel, 'Jan Y3');
  assert.deepEqual([pc(f.like3.ekit.wmape), pc(f.like3.city.wmape), pc(f.like3.ebike.wmape), pc(f.naive3.wmape), pc(f.like3.helmet.wmape), pc(f.launchEstimate50.wmape, 0)], [10.4, 27.2, 31.4, 41.7, 52.9, 69]);
  assert.deepEqual([pc(f.naive3.bias), pc(f.naive6.wmape), pc(f.naive6.bias)], [-41.7, 20.4, -20.4]);
  assert.deepEqual([r(f.promoCoef, 1), r(f.priceCoef, 2), f.promoMonths, f.liftAt.map(v => r(v, 1)), r(f.liftTotal), n0(f.baseTotal), r(f.deeperLift)], [47.9, -0.65, ['Apr Y4', 'Oct Y4'], [60.8, 60.8], 122, '1,005', 147]);
  assert.deepEqual(f.deal, [0, 72, 180, 36, 0, 0]);
  assert.equal(f.deal.reduce((a, b) => a + b, 0), 288);
  quotes(await answers('npi-promo'), ['<td>10.4%</td>', '<td>27.2%</td>', '<td>31.4%</td>', '<td>41.7%</td>', '<td>52.9%</td>', '<strong>69%</strong> too high', '<td>41.7%</td><td>−41.7%</td>', '<td>20.4%</td><td>−20.4%</td>', '(<strong>42</strong>)', '<strong>+47.9</strong>', '<strong>−0.65</strong>', '<strong>60.8</strong>', '<strong>122</strong>', '<strong>1,005</strong>', '<strong>147</strong>', '80 × 0.9 = 72', '300 × 0.6 = 180', '120 × 0.3 = 36', '<strong>288</strong>']);
});

test('B7 dp-collab-exceptions: rules, tracking signals, triangulation', async () => {
  const f = (await load('collab-exceptions')).FACTS();
  assert.deepEqual([f.total, f.seriesWith, f.series, f.strict, f.loose, pc(f.pareto, 0), pc(f.ebikeReason, 0)], [20, 11, 11, 0, 23, 61, 41]);
  assert.deepEqual([r(f.cityTs, 1), r(f.ekitTs, 1), r(f.helmetTs, 1)], [-7.6, -7.2, 0.6]);
  assert.deepEqual([f.tri.buildUp, f.tri.lastInv, r(f.tri.lastCover, 1), r(f.tri.avgOut), pc(f.tri.fcstVsOut, 0)], [196, 496, 4.9, 101, 36]);
  quotes(await answers('collab-exceptions'), ['<strong>20</strong> exceptions on all <strong>11</strong>', 'raise <strong>0</strong>', 'raises <strong>23</strong>', '<strong>61%</strong>', '<strong>+41%</strong>', '<td>−7.6</td>', '<td>−7.2</td>', '<td>0.6</td>', '<strong>196</strong>', '<strong>496</strong>', '<strong>4.9</strong>', '<strong>101</strong>', '<strong>36%</strong>']);
});

test('B8 dp-dsi: peak gap, cost profiles and allocation', async () => {
  const f = (await load('dsi')).FACTS(), b = f.best;
  assert.deepEqual([n0(f.annualD), n0(f.annualC), f.shortMonths, f.peakLabel, n0(f.peakDemand), n0(f.capacity), pc(f.peakOver, 0)], ['10,180', '10,180', 7, 'Jul Y4', '1,029', '848', 21]);
  assert.deepEqual([b.storable.shape, b.storable.overtime, b.storable.buildAhead, n0(b.storable.cost)], [0, 0.1, 6, '7,666']);
  assert.deepEqual([b.costly.shape, b.costly.overtime, b.costly.buildAhead, n0(b.costly.cost)], [0.25, 0.2, 0, '8,841']);
  assert.deepEqual([b.scarce.shape, b.scarce.overtime, b.scarce.buildAhead, n0(b.scarce.cost), r(b.scarce.short)], [0.5, 0, 6, '13,359', 116]);
  assert.deepEqual([pc(f.noAllocKey), pc(f.allocKey, 0), pc(f.allocOther)], [92.5, 100, 87.5]);
  quotes(await answers('dsi'), ['<strong>10,180</strong>', '<strong>7</strong> months', '<strong>1,029</strong> against <strong>848</strong> (+21%)', 'No shaping, overtime +10%, build 6 months ahead', 'Shape 25%, overtime +20%, no build-ahead', 'Shape 50%, no overtime, build 6 months ahead', '<strong>92.5%</strong> to <strong>100%</strong>', '<strong>87.5%</strong>', '<strong>7,666</strong>', '<strong>8,841</strong>', '<strong>13,359</strong> (still 116 short)']);
});

test('B8 dp-market-intel: signal-by-signal FVA', async () => {
  const f = (await load('market-intel')).FACTS();
  assert.deepEqual(['customer', 'pos', 'social', 'promo', 'sales'].map(k => [pc(f.total[k]), f.helped[k]]), [[2.8, 11], [1.1, 8], [-2.0, 4], [-1.8, 3], [-5.5, 1]]);
  assert.deepEqual([pc(f.kidsStat), pc(f.kidsPromo), pc(f.kidsCustomerPos), f.kidsWinner], [7.8, 12.2, 5.6, 'causal']);
  quotes(await answers('market-intel'), ['<td>+2.8 pts</td><td>11 of 11</td>', '<td>+1.1 pts</td><td>8 of 11</td>', '<td>−2.0 pts</td><td>4 of 11</td>', '<td>−1.8 pts</td><td>3 of 11</td>', '<td>−5.5 pts</td><td>1 of 11</td>', '<strong>7.8%</strong>', '<strong>12.2%</strong>', '<strong>5.6%</strong>', '<strong>+2.8</strong> points', 'all <strong>11</strong> series']);
});

test('B8 dp-rolling-forecast: horizon and measured accuracy', async () => {
  const f = (await load('rolling-forecast')).FACTS();
  assert.deepEqual([f.lastVisStatic, f.lastVisRolling, f.rollingEnd, pc(f.kidsRolling), pc(f.kidsStatic), pc(f.ebikeStatic), pc(f.ebikeRolling)], [1, 12, 'Nov Y4', 7.3, 10.9, 5.5, 6.4]);
  assert.deepEqual([f.rollingWins.length, f.all.length], [1, 4]);
  quotes(await answers('rolling-forecast'), ['<strong>1</strong> month of view', '<strong>12</strong>, out to Nov Y4', '<strong>7.3%</strong>', '<strong>10.9%</strong>', '(<strong>5.5%</strong> against <strong>6.4%</strong>)', '<strong>1</strong> of the <strong>4</strong>', '42%']);
});

test('B8 dp-time-fence: zones and capacity ratios', async () => {
  const m = await load('time-fence'), f = m.FACTS();
  assert.deepEqual(m.POLICY, { frozen: 2, slush: 5, tolerance: 0.1 });
  assert.deepEqual([r(f.prev0, 1), r(f.prev0 * 1.3, 1), r(f.frozenPlan, 1)], [104.7, 136.2, 104.7]);
  assert.deepEqual([r(f.prev3, 1), r(f.prev3 * 1.3, 1), r(f.slushPlan, 1)], [225.8, 293.5, 248.3]);
  assert.deepEqual([r(f.prev7, 1), r(f.prev7 * 1.3, 1), r(f.liquidPlan, 1)], [277.0, 360.1, 360.1]);
  assert.deepEqual([f.engineDefaultZone, r(f.engineDefaultMonth1, 1), pc(f.utilisation), pc(f.efficiency, 0)], ['slush', 120.2, 76.5, 90]);
  quotes(await answers('time-fence'), ['<td>104.7</td><td>136.2</td><td>104.7 (rejected)</td>', '<td>225.8</td><td>293.5</td><td>248.3 (capped at +10%)</td>', '<td>277.0</td><td>360.1</td><td>360.1 (accepted)</td>', '<strong>120.2</strong>', '= <strong>76.5%</strong>', '= <strong>90%</strong>']);
});

test('B8 dp-to-supply: forecast → supply plan → response', async () => {
  const f = (await load('to-supply')).FACTS();
  const row = k => [f[k].F.A, f[k].net.A, f[k].F.B, f[k].net.B, f[k].kpi.onTimePct, f[k].kpi.short, f[k].types];
  assert.deepEqual(row('stat'), [171, 91, 93, 23, 88.3, 31, ['MaterialShort']]);
  assert.deepEqual(row('consensus'), [175, 95, 97, 27, 87.1, 35, ['MaterialShort']]);
  assert.deepEqual(row('upside'), [210, 130, 117, 47, 70.3, 80, ['CapacityShort', 'MaterialShort']]);
  assert.equal(f.upside.kpi.late, 17);
  assert.deepEqual([f.monthLabel, f.peakLabel, f.peak.F.A, f.peak.kpi.onTimePct, f.peak.kpi.short, f.peak.types, f.quiet.types], ['Mar Y4', 'Jul Y4', 339, 47.5, 199, ['CapacityShort'], []]);
  assert.deepEqual([f.d4.problemType, f.d4.at, f.d4.qtyShort], ['LeadTimePlanBeforeCurrent', 'ASSY-B', 30]);
  quotes(await answers('to-supply'), ['<strong>171</strong> units of Bike A and <strong>93</strong>', '171 − 80 = <strong>91</strong>', '93 − 70 = <strong>23</strong>', '<strong>87.1%</strong> on time, <strong>35</strong> units short', 'at ASSY-B', 'sends 339 units', '<strong>47.5%</strong>', '<strong>199</strong> short', '<td>171 → 91</td><td>93 → 23</td><td>88.3%</td><td>31</td>', '<td>175 → 95</td><td>97 → 27</td><td>87.1%</td><td>35</td>', '<td>210 → 130</td><td>117 → 47</td><td>70.3%</td><td>80</td>', '<strong>17</strong> units late']);
});

test('B9 cross-module answers: every quoted number still matches its engine', async () => {
  const { IQ_CROSS } = await import('../../data/dp/iq-cross.js');
  const X = i => IQ_CROSS[i - 1].a;
  const F = async id => (await load(id)).FACTS();
  const df = await F('data-foundation'), drv = await F('cml-drivers'), ce = await F('collab-exceptions'), fva = await F('fva');
  const ts = await F('to-supply'), acc = await F('accuracy'), hc = await F('horizon-cycle'), hw = await F('holt-winters');
  const seg = await F('segmentation'), jd = await F('judgment'), cons = await F('consensus'), bt = await F('backtesting');
  const bf = await F('best-fit'), tdb = await F('top-down-bottom-up'), dis = await F('disaggregation'), mbe = await F('aggregate-mbe');
  const ses = await F('ses'), tf = await F('time-fence'), st = await F('cml-strategy');
  const m = await load('cml-objective');
  const obj = m.FACTS(m.objectiveSummary(Object.fromEntries(m.OBJ.map(o => [o.key, runML(PANEL, m.ML_CFG(o.key))]))));
  const ex = (await load('explainability')).FACTS(runML(PANEL, { focus: 'KIDS-BIKE@N1' }));
  // X01
  assert.deepEqual([df.events, df.counts.cleanse, df.counts.backtest, df.counts['best-fit']], [135, 3, 48, 11]);
  quotes(X(1), ['<strong>135</strong> events', '<strong>3</strong> points', '405 → 133', '<strong>48</strong>', '<strong>11</strong> choices']);
  // X02
  assert.deepEqual([pc(drv.none), pc(drv.all)], [18.1, 14.0]);
  quotes(X(2), ['<strong>18.1%</strong>', '<strong>14.0%</strong>']);
  // X03
  assert.deepEqual([r(ce.cityTs, 1), pc(fva.kidsStat), pc(fva.kidsMkt)], [-7.6, 7.8, 12.2]);
  quotes(X(3), ['<strong>−7.6</strong>', '<strong>7.8%</strong>', '<strong>12.2%</strong>']);
  // X04
  assert.deepEqual([ts.stat.F.A, ts.stat.net.A, ts.consensus.kpi.onTimePct, ts.consensus.kpi.short], [171, 91, 87.1, 35]);
  quotes(X(4), ['<strong>171</strong>', '<strong>91</strong>', '87.1% on time, 35 units short']);
  // X05
  assert.deepEqual([pc(acc.small.mape), pc(acc.small.wmape), pc(acc.bias.wmape), pc(acc.bias.bias), pc(hc.cityLag1), pc(hc.cityLag6)], [47.4, 6.7, 9.8, 9.8, 5.1, 6.8]);
  quotes(X(5), ['<strong>47.4%</strong>', '<strong>6.7%</strong>', '<strong>9.8%</strong>', '<strong>+9.8%</strong>', '<strong>5.1%</strong>', '<strong>6.8%</strong>']);
  // X06
  assert.equal(hw.minLength, 26);
  quotes(X(6), ['<strong>26</strong> months']);
  // X07
  assert.deepEqual([r(seg.spareAdi, 2), r(seg.spareCv2, 2), pc(obj.spare.tweedie), pc(obj.spare.regression)], [2.36, 0.11, 76.5, 82.1]);
  quotes(X(7), ['<strong>25 of 36</strong>', 'ADI <strong>2.36</strong>', 'CV² <strong>0.11</strong>', '<strong>76.5%</strong>', '<strong>82.1%</strong>']);
  // X08
  assert.deepEqual([pc(jd.helmStat), pc(jd.helmUp10), jd.helmUp10Hurt, jd.helmUp10Hurt + jd.helmUp10Helped, pc(cons.streamBias.sales)], [6.2, 10.7, 9, 12, 10.6]);
  quotes(X(8), ['<strong>6.2%</strong>', '<strong>10.7%</strong>', '<strong>9</strong> of 12', '<strong>+10.6%</strong>']);
  // X10
  assert.deepEqual([r(ex.promoPred, 1), r(ex.promoShap, 1), r(ex.promoBase, 1), r(ex.promoStepwise, 1), r(ex.promoBaseline, 1)], [63.0, 12.5, 47.1, 16.4, 46.6]);
  quotes(X(10), ['forecast 63.0', '<strong>+12.5</strong> on a base of 47.1', '<strong>+16.4</strong> on a baseline of 46.6']);
  // X11
  assert.deepEqual([st.lags1, st.lags6, r(drv.southShort, 1), r(drv.southLong, 1)], [[1, 2, 3, 12], [6, 7, 8, 12], 42.2, 54.7]);
  quotes(X(11), ['lags 1, 2, 3 and 12', 'lags 6, 7, 8 and 12', '<strong>42.2</strong>', '<strong>54.7</strong>']);
  // X12
  assert.deepEqual([pc(bt.helmetSpread.min), pc(bt.helmetSpread.max), bf.changed.length, bf.comparable], [1.8, 7.7, 3, 9]);
  quotes(X(12), ['<strong>1.8%</strong>', '<strong>7.7%</strong>', '<strong>3 of 9</strong>']);
  // X13
  assert.deepEqual([hc.ebikeDecVersions, r(hc.ebikeDecLag6, 1), hc.ebikeDecActual, r(hc.ebikeDecLag1, 1)], [6, 96.7, 96, 106.8]);
  quotes(X(13), ['<strong>6</strong> times', '(96.7)', '(96)', '(106.8)']);
  // X14
  assert.deepEqual([pc(tdb.all.topdown.item.wmape), pc(tdb.all.bottomup.item.wmape), pc(tdb.all.middle.item.wmape), pc(dis.cityErr3), pc(dis.cityErr36)], [27.0, 10.3, 9.7, 6.6, 10.4]);
  quotes(X(14), ['<strong>27.0%</strong>', '<strong>10.3%</strong>', '<strong>9.7%</strong>', '<strong>6.6%</strong>', '<strong>10.4%</strong>']);
  // X16
  assert.deepEqual([df.northBefore, df.northAfter], [95, 137]);
  quotes(X(16), ['<strong>95</strong> to <strong>137</strong>']);
  // X17
  assert.deepEqual([ce.total, pc(ce.pareto, 0), pc(mbe.pareto20, 0)], [20, 61, 43]);
  quotes(X(17), ['<strong>20</strong> exceptions', '<strong>61%</strong>', '<strong>43%</strong>']);
  // X19
  assert.deepEqual([pc(ses.helmetHigh), pc(ses.helmetLow), r(tf.prev3, 1), r(tf.slushPlan, 1)], [11.7, 7.1, 225.8, 248.3]);
  quotes(X(19), ['<strong>11.7%</strong>', '<strong>7.1%</strong>', '<strong>3 of 9</strong>', '(225.8 → 248.3)']);
  // X21
  assert.deepEqual([ex.topFeatureSplit, ex.topFeatureGain, pc(ex.promoGain)], ['lag_1', 'lag_12', 8.3]);
  quotes(X(21), ['<strong>lag_1</strong>', '<strong>lag_12</strong>', '<strong>8.3%</strong>', '<strong>+16.4</strong>']);
  // X22
  assert.deepEqual([ts.d4.problemType, ts.d4.at, ts.peak.kpi.onTimePct, ts.peak.types], ['LeadTimePlanBeforeCurrent', 'ASSY-B', 47.5, ['CapacityShort']]);
  quotes(X(22), ['at ASSY-B', '<strong>47.5%</strong>']);
});

test('D dp-ml-basics: supervised vs unsupervised example uses the module panel sizes', async () => {
  const m = await load('ml-basics'), f = m.FACTS();
  assert.deepEqual([f.trainRows, f.testRows, f.features], [715, 360, 17]);
  const q = m.IQ.filter(x => x.q.startsWith('What is the difference between supervised and unsupervised'));
  assert.equal(q.length, 1);
  quotes(q[0].a, ['715 training rows', '360 test rows', '17 features', 'general practice, not from the course']);
});
