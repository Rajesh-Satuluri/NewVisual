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
