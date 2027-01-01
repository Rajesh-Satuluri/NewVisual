// iq-supply.test.mjs — every engine number quoted in the rewritten Supply
// interview answers (IQ-STANDARD.md) is checked against the solver here, group
// by group. If the engine or the worked network changes and an answer goes
// stale, this fails.
import { test } from 'node:test';
import assert from 'node:assert/strict';

globalThis.window ??= globalThis;
globalThis.document ??= { addEventListener() {}, querySelector() { return null; }, createElement() { return { style: {} }; } };
globalThis.localStorage ??= { getItem() { return null; }, setItem() {}, removeItem() {} };

const { solveNetwork } = await import('./scs-engine.js');
const { WORKED } = await import('./networks.js');
const mod = async id => (await import(`../modules/${id}.js`)).IQ.map(x => x.a).join(' ');
const quotes = (text, phrases) => { for (const p of phrases) assert.ok(text.includes(p), `answer should contain "${p}"`); };

const plan = solveNetwork(WORKED);
const del = id => plan.delivery.find(d => d.demand === id);
const rca = id => plan.rca.find(r => r.demand === id);
const lane = id => WORKED.lanes.find(l => l.id === id);
const variant = edit => { const w = structuredClone(WORKED); edit(w); return solveNetwork(w); };
const dv = (p, id) => p.delivery.find(d => d.demand === id);

test('worked-network facts the answers rely on', () => {
  assert.deepEqual(plan.meta.demandOrder.filter(d => !d.startsWith('SS:')), ['D1', 'D4', 'D2', 'D3', 'D5']);
  assert.deepEqual([plan.meta.kpi.demandQty, plan.meta.kpi.onTime, plan.meta.kpi.late, plan.meta.kpi.short], [280, 190, 10, 80]);
  assert.deepEqual(WORKED.config, { bal: 2, bll: 3 });
  const d1 = del('D1'); assert.deepEqual([d1.qty, d1.onTime, d1.dueDay], [80, 80, 9]);
  const d3 = del('D3'); assert.deepEqual([d3.qty, d3.dueDay, d3.onTime, d3.late, d3.lateDays, d3.short], [70, 10, 60, 10, 1, 0]);
  const d4 = del('D4'); assert.deepEqual([d4.dueDay, d4.short], [3, 30]);
  const d5 = del('D5'); assert.deepEqual([d5.qty, d5.short], [60, 50]);
  const r3 = rca('D3');
  assert.equal(r3.problemType, 'CapacityShort'); assert.equal(r3.at, 'LINE-1'); assert.equal(r3.day, 7); assert.equal(r3.suggestedDate, 11);
  const ahead = r3.causes.filter(c => c.phase === 'BUILD_AHEAD').map(c => c.type + '@' + c.at);
  assert.deepEqual(ahead.sort(), ['LeadTimePlanBeforeCurrent@BUY-S2', 'MaterialShort@WHEEL']);
  assert.equal(rca('D4').problemType, 'LeadTimePlanBeforeCurrent');
  assert.equal(rca('D5').problemType, 'MaterialShort'); assert.equal(rca('D5').at, 'WHEEL');
  const line = plan.capacity.filter(c => c.resource === 'LINE-1');
  assert.ok(line.every(c => c.capacity === 60));
  assert.deepEqual(line.filter(c => c.used === c.capacity).map(c => c.day), [6, 7]);
  assert.equal(WORKED.nodes.find(n => n.id === 'FG-A@DC').boh, 30);
  assert.equal(WORKED.nodes.find(n => n.id === 'FG-A@DC').ss, undefined);
  // D4 and D2 tie on priority; due date decides
  const D = id => WORKED.demands.find(d => d.id === id);
  assert.equal(D('D4').priority, D('D2').priority); assert.ok(D('D4').dueDay < D('D2').dueDay);
  assert.deepEqual([D('D1').priority, D('D3').priority, D('D5').priority], [1, 3, 4]);
  // lead times and BOM used in the lead-time-offset and BOM answers
  assert.deepEqual(['MOVE-A', 'ASSY-A', 'WELD-F', 'BUY-S1'].map(l => lane(l).leadTime), [2, 1, 2, 2]);
  assert.deepEqual(lane('ASSY-A').inputs.map(i => `${i.qtyPer} ${i.item}`), ['1 FRAME', '1 WHEEL']);
  assert.deepEqual(lane('WELD-F').inputs.map(i => `${i.qtyPer} ${i.item}`), ['2 STEEL']);
  assert.equal(lane('ASSY-A').resource, 'LINE-1'); assert.equal(lane('WELD-F').resource, 'WELD');
  const d1p = plan.pegging.filter(p => p.demand === 'D1');
  assert.equal(d1p.find(p => p.supplyRef === 'MOVE-A').supplyDay, 9);
  assert.equal(d1p.find(p => p.supplyRef === 'ASSY-A').supplyDay, 7);
  assert.equal(d1p.find(p => p.supplyRef === 'WELD-F').supplyDay, 6);
  assert.ok(d1p.filter(p => p.supplyRef === 'BUY-S1').every(p => p.supplyDay === 4));
});

test('what-if claims in the answers', () => {
  // unlimited capacity + unlimited wheels → only D4 still fails (lead time)
  const unc = variant(w => { w.resources.forEach(r => (r.capacity = 1e6)); w.nodes.find(n => n.id === 'WHEEL').boh = 1e6; });
  assert.deepEqual(unc.delivery.filter(d => d.short || d.late).map(d => d.demand), ['D4']);
  assert.equal(unc.rca[0].problemType, 'LeadTimePlanBeforeCurrent');
  // BLL 0 → D3's late 10 become short
  const b0 = variant(w => { w.config.bll = 0; });
  assert.deepEqual([dv(b0, 'D3').late, dv(b0, 'D3').short], [0, 10]);
  // D5 at priority 1 → planned second, fully on time; D3 goes 40 short
  const p1 = variant(w => { w.demands.find(d => d.id === 'D5').priority = 1; });
  assert.equal(p1.meta.demandOrder[1], 'D5');
  assert.equal(dv(p1, 'D5').onTime, 60); assert.equal(dv(p1, 'D3').short, 40);
});

test('A1 Foundations answers quote the engine correctly', async () => {
  quotes(await mod('why-planning'), ['60 units a day', 'days 6 and 7', '10 arrive one day late', 'CapacityShort at LINE-1', 'D1, D4, D2, D3, D5', '50 of its 60 units go short', 'MaterialShort at WHEEL', '190 of 280 units are on time', '10 are late and 80 are short', 'rush order D4 (due day 3)']);
  quotes(await mod('planning-language'), ['max(0, 80 − 30 + 0) = <strong>50</strong>', '30 units come from stock and 50', '<td>2 days</td><td>day 9</td><td>day 7</td>', '<td>1 day</td><td>day 7</td><td>day 6</td>', '<td>2 days</td><td>day 6</td><td>day 4</td>', '<td>2 days</td><td>day 4</td><td>day 2</td>', 'LeadTimePlanBeforeCurrent', '1 frame + 1 wheel set', '2 steel tubes', '50 assembled on day 7']);
  quotes(await mod('sc-basics'), ['190 of 280 units on time, 10 late and 80 short', '30 from stock and asks the plant for 50 by day 7', 'DC on day 9']);
  quotes(await mod('what-is-solver'), ['D5 goes 50 units short']);
  quotes(await mod('obo-heuristic'), ['D4 is due on day 3 and D2 on day 9', 'D1, D4, D2, D3, D5', 'BAL 2 days, BLL 3 days', '70 units on day 10', 'CapacityShort at LINE-1', '10 arrive one day late</strong>, on day 11']);
  quotes(await mod('demand-sorting'), ['D4 is due day 3 and D2 day 9', 'D1, D4, D2, D3, D5', '50 of its 60 units go short', 'MaterialShort at WHEEL', 'D3 goes <strong>40 units short</strong>']);
  quotes(await mod('three-phases'), ['70 units, due day 10, BAL 2, BLL 3', 'CapacityShort at LINE-1', '10 units arrive on day 11', '60 on time, 10 late, none short', 'With a BLL of 0', '3-day BLL']);
});

test('A2 Network & Data Model answers quote the engine correctly', async () => {
  // nodes and lanes named in the answers exist, with the stated BOM / capacity
  const ids = WORKED.nodes.map(n => n.id);
  for (const n of ['FG-A@DC', 'FG-A@PL', 'FRAME', 'WHEEL', 'STEEL']) assert.ok(ids.includes(n), n);
  for (const l of ['MOVE-A', 'ASSY-A', 'WELD-F', 'BUY-S1', 'BUY-S2']) assert.ok(lane(l), l);
  assert.equal(lane('ASSY-A').output, 'FG-A@PL'); assert.equal(lane('ASSY-A').capPer, 1);
  assert.equal(WORKED.resources.find(r => r.id === 'LINE-1').capacity, 60);
  assert.deepEqual([WORKED.calendar[0], WORKED.calendar.at(-1)], [1, 15]);
  // D4: due day 3, MOVE-B (2) + ASSY-B (1) → the chain would have to start before day 1
  assert.ok(3 - lane('MOVE-B').leadTime - lane('ASSY-B').leadTime < WORKED.calendar[0]);
  quotes(await mod('nodes-graphs'), ['MOVE-A (plant → DC), ASSY-A (assemble), WELD-F (weld frames), BUY-S1 and BUY-S2', 'consumes 1 frame and 1 wheel set per bike', 'uses 1 unit of the assembly line LINE-1 per bike, and LINE-1 has 60 per day']);
  quotes(await mod('planning-horizon'), ['days 1–15, current = day 1', 'D4 is due on day 3', 'LeadTimePlanBeforeCurrent']);
  quotes(await mod('network-types'), ['bought from two suppliers']);
});

test('authenticity pass: replacement examples quote the engine correctly', async () => {
  assert.equal(rca('D4').at, 'ASSY-B');
  quotes(await mod('why-planning'), ['give D5 priority 1 and it is fully on time, while D3 goes 40 units short instead']);
  quotes(await mod('what-is-solver'), ['Give D5 priority 1 and it is fully on time, while D3 goes 40 units short instead']);
  quotes(await mod('nodes-graphs'), ['MaterialShort at WHEEL', 'resource LINE-1 (CapacityShort)', 'activity ASSY-B (a lead-time cause)']);
});
