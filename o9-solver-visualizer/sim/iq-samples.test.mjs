// iq-samples.test.mjs — every number quoted in the rewritten interview answers
// (IQ-STANDARD.md) must come from the engines. If an engine changes and an
// answer goes stale, this fails.
import { test } from 'node:test';
import assert from 'node:assert/strict';

globalThis.window ??= globalThis;
globalThis.document ??= { addEventListener() {}, querySelector() { return null; }, createElement() { return { style: {} }; } };
globalThis.localStorage ??= { getItem() { return null; }, setItem() {}, removeItem() {} };

const { solveNetwork } = await import('./scs-engine.js');
const { WORKED } = await import('./networks.js');
const pegging = await import('../modules/pegging.js');
const holt = await import('../modules/dp/holt.js');

const text = iq => iq.map(x => x.a).join(' ');
const pct1 = x => (x * 100).toFixed(1) + '%';

test('pegging answers: D1 pegs, shared steel purchase and leftovers match the engine', () => {
  const plan = solveNetwork(WORKED);
  const d1 = WORKED.demands.find(d => d.id === 'D1');
  assert.equal(d1.qty, 80); assert.equal(d1.dueDay, 9);
  const top = plan.pegging.filter(p => p.demand === 'D1' && p.depth === 0);
  assert.equal(top.find(p => p.supplyType === 'onhand').qty, 30);
  const mv = top.find(p => p.supplyType === 'move');
  assert.equal(mv.qty, 50); assert.equal(mv.supplyDay, 9);
  const d1all = plan.pegging.filter(p => p.demand === 'D1');
  const assy = d1all.find(p => p.supplyRef === 'ASSY-A');
  assert.equal(assy.supplyDay, 7); assert.equal(assy.qty, 50);
  assert.equal(d1all.find(p => p.item === 'WHEEL' && p.supplyType === 'onhand').qty, 50);
  assert.equal(d1all.find(p => p.item === 'FRAME' && p.supplyType === 'onhand').qty, 20);
  const weld = d1all.find(p => p.item === 'FRAME' && p.supplyType === 'make');
  assert.equal(weld.qty, 30); assert.equal(weld.supplyDay, 6);
  assert.ok(d1all.filter(p => p.item === 'STEEL').every(p => p.supplyType === 'buy' && p.supplyDay === 4));
  // one steel purchase on day 4 split 18 / 24 / 8 across D1, D2, D3
  const day4buys = [...new Set(plan.pegging.filter(p => p.item === 'STEEL' && p.supplyDay === 4).map(p => p.supplyId))];
  const split = day4buys.map(id => plan.pegging.filter(p => p.supplyId === id).map(p => `${p.demand}:${p.qty}`).join(','));
  assert.ok(split.includes('D1:18,D2:24,D3:8'), split.join(' | '));
  const ex = Object.fromEntries(plan.excess.map(e => [e.item, e.qty]));
  assert.equal(ex.STEEL, 66); assert.equal(ex.WHEEL, 10);
  const t = text(pegging.IQ);
  for (const s of ['30 units from on-hand stock', '50 moved from the plant', '18 units to D1, 24 to D2 and 8 to D3', '66 units of steel and 10 wheels']) assert.ok(t.includes(s), s);
});

test('holt answers: quoted errors, biases, searched parameters and hand update match the engine', () => {
  const f = holt.FACTS();
  const t = text(holt.IQ);
  const expect = [
    pct1(f.ebikeSes.wmape), pct1(f.ebikeSes.bias).replace('-', '−'), pct1(f.ebikeHolt.wmape), '+' + pct1(f.ebikeHolt.bias),
    pct1(f.helmetSes.wmape), '+' + pct1(f.helmetSes.bias), '+' + pct1(f.helmetHolt.bias),
    `from ${pct1(f.helmetHolt.wmape)} to ${pct1(f.helmetHolt08.wmape)}`,
    `α = ${f.ebikeBest.alpha} and β = ${f.ebikeBest.beta}`,
    `level of ${f.ebikeLevel.toFixed(1)}`, `trend of ${f.ebikeTrend.toFixed(2)}`, `about ${Math.round(f.ebikeF12)}`,
  ];
  for (const s of expect) assert.ok(t.includes(s), `answer should quote "${s}"`);
  assert.deepEqual(expect.slice(0, 4), ['13.8%', '−11.7%', '7.3%', '+0.5%']); // table values, as written
  const s = holt.holtStep({ level: 100, trend: 5, actual: 112, alpha: 0.3, beta: 0.2 });
  assert.equal(s.forecast, 105); assert.ok(Math.abs(s.level - 107.1) < 1e-9);
  assert.ok(Math.abs(s.trend - 5.42) < 1e-9); assert.ok(Math.abs(s.next - 112.52) < 1e-9);
  for (const v of ['<strong>105</strong>', '<strong>107.1</strong>', '<strong>5.42</strong>', '<strong>112.52</strong>']) assert.ok(t.includes(v), v);
});
