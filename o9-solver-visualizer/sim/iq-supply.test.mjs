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

test('A3 Solver Inputs answers quote the engine correctly', async () => {
  const wheel = WORKED.nodes.find(n => n.id === 'WHEEL');
  assert.equal(wheel.boh, 100); assert.deepEqual(wheel.receipts, [{ day: 7, qty: 40, id: 'PO-77' }]);
  const inv = d => plan.inventory.find(i => i.item === 'WHEEL' && i.day === d);
  assert.deepEqual([6, 7, 8].map(d => [inv(d).boh, inv(d).receipts, inv(d).consumed, inv(d).eoh]), [[100, 0, 50, 50], [50, 40, 60, 30], [30, 0, 20, 10]]);
  assert.equal(inv(15).eoh, 10);
  const wp = plan.pegging.filter(p => p.item === 'WHEEL');
  assert.equal(wp.filter(p => p.needDay === 6 && p.demand === 'D1').reduce((a, p) => a + p.qty, 0), 50);
  assert.equal(wp.filter(p => p.needDay === 7 && p.demand === 'D3').reduce((a, p) => a + p.qty, 0), 60);
  assert.equal(wp.filter(p => p.needDay === 8 && p.demand === 'D3').reduce((a, p) => a + p.qty, 0), 20);
  quotes(await mod('inventory'), ['BOH of 100 on day 1', 'PO-77, bringing 40 more on day 7', '<td>6</td><td>100</td><td>—</td><td>50 (for D1)</td><td>50</td>', '<td>7</td><td>50</td><td>40 (PO-77)</td><td>60 (for D3)</td><td>30</td>', '<td>8</td><td>30</td><td>—</td><td>20 (for D3)</td><td>10</td>', 'last 10 wheels']);
  quotes(await mod('demand-inputs'), ['D1 is 80 units of Bike A at the DC, due day 9, priority 1', 'D4 (day 3) is planned before D2 (day 9)']);
  assert.equal(lane('BUY-S2').leadTime, 4);
  quotes(await mod('activity-params'), ['<td>BUY-S2</td><td>Buy</td><td>Supplier → Steel</td><td>4 days</td>', '<td>ASSY-A</td><td>Make</td><td>Frame + Wheel → Bike A @ plant</td><td>1 day</td>', 'LeadTimePlanBeforeCurrent at BUY-S2']);
  // unlimited capacity only: D3 fully on time, D5 still short
  const capOnly = variant(w => w.resources.forEach(r => (r.capacity = 1e6)));
  assert.equal(dv(capOnly, 'D3').onTime, 70); assert.ok(dv(capOnly, 'D5').short > 0);
  quotes(await mod('capacity'), ['60 per day and is full on days 6 and 7', '10 of D3\'s 70 units are one day late', 'D3 is fully on time. D5 is still short']);
  // safety stock planned after the customer demands, met in full
  assert.equal(plan.meta.demandOrder.at(-1), 'SS:FG-B@DC'); assert.equal(WORKED.nodes.find(n => n.id === 'FG-B@DC').ss, 10);
  assert.equal(del('SS:FG-B@DC').onTime, 10);
  quotes(await mod('safety-stock'), ['safety stock of 10', 'D1, D4, D2, D3, D5, then the safety stock']);
  // D1 lot/yield chain: 30 frames ← 34 welds (yield 0.9) ← 68 tubes ← two BUY-S1 lots of 50
  const f = plan.flow.filter(x => x.demand === 'D1');
  const weld = f.find(x => x.source === 'WELD-F'); assert.deepEqual([weld.out, weld.qty], [30, 34]); assert.equal(lane('WELD-F').yield, 0.9);
  assert.deepEqual(f.filter(x => x.source === 'BUY-S1').map(x => x.qty), [50, 50]); assert.equal(lane('BUY-S1').lot.mult, 50);
  assert.equal(weld.qty * lane('WELD-F').inputs[0].qtyPer, 68);
  const { roundToLot } = await import('./scs-engine.js');
  assert.equal(roundToLot(100, { min: 50, mult: 12 }), 108);
  quotes(await mod('lot-sizing'), ['34 welds are started', '68 tubes are needed', 'two lots of 50 = 100 tubes', 'D2 (24) and D3 (8)', 'also gives 108']);
});

test('A4 How It Solves answers quote the engine correctly', async () => {
  const [s1, s2] = [lane('BUY-S1'), lane('BUY-S2')];
  assert.deepEqual([s1.priority, s1.split, s1.leadTime, s2.priority, s2.split, s2.leadTime], [1, 0.6, 2, 2, 0.4, 4]);
  const t = plan.trace.filter(x => x.demand === 'D1' && x.depth === 3);
  const split = t.find(x => x.type === 'split');
  assert.equal(split.net, 68); assert.equal(split.day, 4);
  assert.deepEqual(split.alloc.map(a => `${a.source}:${a.qty}`), ['BUY-S1:41', 'BUY-S2:27']);
  assert.ok(t.some(x => x.type === 'leadtime-fail' && x.source === 'BUY-S2'));
  const fb = t.find(x => x.type === 'fallback'); assert.equal(fb.source, 'BUY-S1'); assert.equal(fb.qty, 18);
  assert.deepEqual(t.filter(x => x.type === 'plan').map(x => `${x.source}:${x.qty}`), ['BUY-S1:50', 'BUY-S1:50']);
  quotes(await mod('sourcing-logic'), ['priority 1, 60% share, 2-day lead time', 'priority 2, 40% share, 4-day lead time', '68 tubes on day 4', '41 tubes to supplier 1 and 27 to supplier 2', 'one lot of 50', 'remaining 18 go to supplier 1']);
  const ex = Object.fromEntries(plan.excess.map(e => [e.item, e.qty]));
  assert.deepEqual([ex.STEEL, ex.WHEEL], [66, 10]);
  for (const id of ['STEEL', 'WHEEL']) assert.ok(!WORKED.nodes.find(n => n.id === id).ss);
  quotes(await mod('excess-cleanup'), ['66 steel tubes and 10 wheel sets are left unused', 'neither node has a safety stock', 'does not run a clean-up pass']);
});

test('A5 Outputs & Diagnostics answers quote the engine correctly', async () => {
  const row = id => { const d = del(id); return `<td>${id}</td><td>${d.qty}</td><td>${d.onTime + d.late}</td><td>${d.onTime}</td><td>${d.late}</td><td>${d.short}</td>`; };
  quotes(await mod('solver-outputs'), [row('D1'), row('D3'), row('D4'), row('D5'), 'Weighted Late Quantity is 10 × 1 = 10', 'cumulative lead time 5 days, cumulative yield 0.9, level 3', '4th (D1, D4, D2, D3, D5)']);
  assert.equal(lane('WELD-F').leadTime + lane('ASSY-A').leadTime + lane('MOVE-A').leadTime, 5);
  assert.ok(!lane('ASSY-A').yield && !lane('MOVE-A').yield);
  assert.equal(plan.meta.demandOrder.indexOf('D3'), 3);
  const r = id => rca(id);
  quotes(await mod('rca'), [
    `<td>D3</td><td>${r('D3').problemType}</td><td>${r('D3').at}</td><td>day ${r('D3').day}</td><td>${r('D3').qtyLate} late</td>`,
    `<td>D4</td><td>${r('D4').problemType}</td><td>${r('D4').at}</td><td>day ${r('D4').day}</td><td>${r('D4').qtyShort} short</td>`,
    `<td>D5</td><td>${r('D5').problemType}</td><td>${r('D5').at}</td><td>day ${r('D5').day}</td><td>${r('D5').qtyShort} short</td>`]);
  // the three sanity checks hold on the worked plan
  assert.ok(plan.inventory.every(i => i.eoh >= 0), 'no negative on hand');
  assert.ok(plan.capacity.every(c => c.used <= c.capacity), 'no capacity overload');
  assert.equal(Math.max(...plan.capacity.filter(c => c.resource === 'LINE-1').map(c => c.used)), 60);
  for (const d of plan.delivery) {
    const pegged = plan.pegging.filter(p => p.demand === d.demand && p.depth === 0).reduce((a, p) => a + p.qty, 0);
    assert.equal(pegged, d.onTime + d.late, `Σ pegging = plan for ${d.demand}`);
  }
  quotes(await mod('debug'), ['peaks at exactly its 60 per day on days 6 and 7', '30 from stock plus 50 moved in equals its 80', 'need 68 on day 4 → split 41 / 27', '18 fall back to supplier 1']);
});

test('A6 Invocation answers quote the engine correctly', async () => {
  const capOnly = variant(w => w.resources.forEach(r => (r.capacity = 1e6)));
  assert.equal(dv(capOnly, 'D3').onTime, 70); assert.ok(dv(capOnly, 'D5').short > 0); assert.equal(rca('D5').problemType, 'MaterialShort');
  const unc = variant(w => { w.resources.forEach(r => (r.capacity = 1e6)); w.nodes.find(n => n.id === 'WHEEL').boh = 1e6; });
  assert.deepEqual(unc.delivery.filter(d => d.short || d.late).map(d => d.demand), ['D4']);
  quotes(await mod('invocation'), ['190 of 280 units on time; D3 late, D4 and D5 short', 'D3 becomes fully on time; D5 is still short of wheels', 'everything is on time except D4']);
});

test('A7 Models Supported: engine facts and documented arithmetic quoted in the answers', async () => {
  const weld = plan.flow.find(x => x.demand === 'D1' && x.source === 'WELD-F');
  assert.deepEqual([weld.out, weld.qty], [30, 34]);
  quotes(await mod('yield-time-varying'), ['for 30 frames the engine starts 34 welds', '130 ÷ 0.8 = <strong>162.5</strong>', '162.5 × 4 = <strong>650</strong>']);
  // documented arithmetic, re-computed so a typo in an answer fails
  assert.equal(Math.ceil(124 / 10) * 10, 130); assert.equal(130 / 0.8, 162.5); assert.equal(162.5 * 4, 650);
  assert.equal(Math.ceil(1000 / 0.95 / 100) * 100, 1100); assert.equal(Math.floor(1000 / 0.95), 1052); assert.ok(Math.abs(1100 * 0.95 - 1045) < 1e-9);
  assert.equal(Math.ceil(550 - 150), 400);
  quotes(await mod('lot-based'), ['13 × 10 = <strong>130</strong>', '1000 ÷ 0.95 = 1052 activity units', '<strong>1100</strong>', '1100 × 0.95 = 1045']);
  quotes(await mod('no-carry'), ['550 units of excess', 'consumes 400', '150 units remain']);
  quotes(await mod('special-models'), ['N = 4 − 3 = 1', 'One manufacturing order of 300 units']);
});

// ── Phase D: new questions from the gap review (IQ-GAPS.md) ─────────────────
const qOf = async (id, start) => (await import(`../modules/${id}.js`)).IQ.find(x => x.q.startsWith(start));

test('D debug: the troubleshooting example matches the engine, including D4 with unlimited capacity', async () => {
  assert.deepEqual(plan.meta.demandOrder.slice(0, 5), ['D1', 'D4', 'D2', 'D3', 'D5']);
  const rca = id => plan.rca.find(x => x.demand === id);
  assert.deepEqual([del('D4').short, rca('D4').problemType, rca('D4').at, rca('D4').day], [30, 'LeadTimePlanBeforeCurrent', 'ASSY-B', 1]);
  assert.ok(rca('D4').causes.every(c => c.type === 'LeadTimePlanBeforeCurrent'));
  assert.deepEqual([del('D3').onTime, del('D3').late, del('D3').lateDays, rca('D3').problemType, rca('D3').at, rca('D3').day, rca('D3').suggestedDate], [60, 10, 1, 'CapacityShort', 'LINE-1', 7, 11]);
  assert.deepEqual([del('D5').onTime, del('D5').short, rca('D5').problemType, rca('D5').at, rca('D5').day], [10, 50, 'MaterialShort', 'WHEEL', 9]);
  const line = d => plan.capacity.find(c => c.resource === 'LINE-1' && c.day === d);
  assert.deepEqual([line(6).used, line(7).used, line(6).capacity], [60, 60, 60]);
  const big = structuredClone(WORKED); big.resources.forEach(r => { r.capacity = 1e6; });
  assert.equal(solveNetwork(big).delivery.find(d => d.demand === 'D4').short, 30);
  const q = await qOf('debug', 'A high-priority demand comes out short');
  quotes(q.a, ['LeadTimePlanBeforeCurrent at ASSY-B, day 1', 'CapacityShort at LINE-1, day 7; suggested date day 11', 'MaterialShort at WHEEL, day 9', '10 on time, 50 short', 'stays 30 short even with unlimited capacity']);
});

test('D new Supply questions exist once and keep the wiki example numbers', async () => {
  const cases = [
    ['capacity', 'When the primary resource is full', ['Minimize Inventory Build Ahead At Node', 'Use Bands To Minimize Build Ahead', 'a 50/50 split of 70 became 70 from one DC']],
    ['safety-stock', 'How is a safety-stock target expressed', ['QUANTITY_WOS', '<td>W28–W29</td><td>20</td><td>100</td><td>100</td>', 'WOS For Total Demand']],
    ['lot-sizing', 'Lot sizing is creating excess stock', ['Is Soft Lot Sized', 'Activity Lot Size Fence', '100 (lot-sized to the minimum); 30 left over', 'the 30 left over plus 50 new make the 80']],
    ['special-models', 'How does SCS model product substitution', ['Hard Transitioned Quantity', 'Consumption Edge Group', '<td>200</td><td>0</td><td>0</td>']],
  ];
  for (const [id, start, phrases] of cases) {
    const all = (await import(`../modules/${id}.js`)).IQ.filter(x => x.q.startsWith(start));
    assert.equal(all.length, 1, `${id}: one "${start}" question`);
    quotes(all[0].a, phrases);
  }
});
