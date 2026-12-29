// Pipeline-behaviour tests for ScsSolver.solve(). Run: node --test sim/
// Every expected number below is worked out by hand in the comment beside it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import ScsSolver, { solveNetwork, PROBLEM } from './scs-engine.js';
import NETWORKS, { WORKED } from './networks.js';

const days = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const one = (over = {}) => ({
  calendar: days(1, 10),
  nodes: [{ id: 'X', boh: 30 }],
  lanes: [{ id: 'BUY', type: 'buy', output: 'X', inputs: [], leadTime: 2, lot: { mult: 25 } }],
  resources: [],
  demands: [{ id: 'D', item: 'X', qty: 100, dueDay: 5, priority: 1 }],
  config: { bal: 0, bll: 0 },
  ...over,
});
const del = (p, id) => p.delivery.find((d) => d.demand === id);

test('net → lot → offset: 100 due d5, 30 on hand, lot ×25, LT 2', () => {
  // net 70 → lot 75 (5 excess) → order placed d3, arrives d5.
  const p = solveNetwork(one());
  assert.deepEqual(p.flow.map((f) => [f.source, f.qty, f.startDay, f.endDay]), [['BUY', 75, 3, 5]]);
  assert.equal(del(p, 'D').onTime, 100);
  assert.deepEqual(p.excess, [{ item: 'X', qty: 5 }]);
  // Pegging: 30 from on-hand, 70 from the new buy, both to D at depth 0.
  assert.deepEqual(p.pegging.map((x) => [x.supplyType, x.qty]), [['onhand', 30], ['buy', 70]]);
});

test('lead time that runs off the front → late with LeadTimePlanBeforeCurrent', () => {
  // Due d2 (index 1) with LT 3: start index −2 → infeasible. Build-late d3 (−1) fails,
  // d4 (index 3 − 3 = 0, i.e. start d1) succeeds → all 70 net late by 2 days.
  const p = solveNetwork(one({ demands: [{ id: 'D', item: 'X', qty: 100, dueDay: 2 }], lanes: [{ id: 'BUY', type: 'buy', output: 'X', inputs: [], leadTime: 3 }], config: { bal: 0, bll: 3 } }));
  const d = del(p, 'D');
  assert.deepEqual([d.onTime, d.late, d.short, d.lateDays], [30, 70, 0, 2]);
  assert.equal(p.rca[0].problemType, PROBLEM.LEADTIME);
  assert.equal(p.rca[0].suggestedDate, 4);
});

test('capacity: 80 on a 50/day line → 50 JIT + 30 built ahead; without BAL → 30 short CapacityShort', () => {
  const net = (bal) => ({
    calendar: days(1, 10),
    nodes: [{ id: 'FG' }],
    lanes: [{ id: 'MAKE', type: 'make', output: 'FG', inputs: [], leadTime: 0, resource: 'R', capPer: 1 }],
    resources: [{ id: 'R', capacity: 50 }],
    demands: [{ id: 'D', item: 'FG', qty: 80, dueDay: 5 }],
    config: { bal, bll: 0 },
  });
  const a = solveNetwork(net(1));
  assert.deepEqual(a.flow.map((f) => [f.qty, f.endDay, f.phase]), [[50, 5, 'JIT'], [30, 4, 'BUILD_AHEAD']]);
  assert.equal(del(a, 'D').onTime, 80);
  // Built-ahead supply is carried: on-hand at end of d4 is 30, consumed on d5.
  const inv4 = a.inventory.find((r) => r.item === 'FG' && r.day === 4);
  assert.equal(inv4.eoh, 30);
  const b = solveNetwork(net(0));
  assert.deepEqual([del(b, 'D').onTime, del(b, 'D').short], [50, 30]);
  assert.equal(b.rca[0].problemType, PROBLEM.CAPACITY);
  assert.equal(b.capacity.find((c) => c.day === 5).used, 50);
});

test('no source and too little on hand → MaterialShort', () => {
  const p = solveNetwork(one({ lanes: [], nodes: [{ id: 'X', boh: 40 }], demands: [{ id: 'D', item: 'X', qty: 60, dueDay: 5 }] }));
  assert.deepEqual([del(p, 'D').onTime, del(p, 'D').short], [40, 20]);
  assert.equal(p.rca[0].problemType, PROBLEM.MATERIAL);
});

test('order-by-order: the higher-priority demand takes scarce stock, even if listed later', () => {
  const p = solveNetwork(one({
    lanes: [], nodes: [{ id: 'X', boh: 50 }],
    demands: [{ id: 'LOW', item: 'X', qty: 40, dueDay: 5, priority: 2 }, { id: 'HIGH', item: 'X', qty: 40, dueDay: 6, priority: 1 }],
  }));
  assert.deepEqual(p.meta.demandOrder, ['HIGH', 'LOW']);
  assert.equal(del(p, 'HIGH').onTime, 40);
  assert.deepEqual([del(p, 'LOW').onTime, del(p, 'LOW').short], [10, 30]);
});

test('sourcing split 60/40 with largest-remainder rounding, fallback when one source cannot deliver', () => {
  const lanes = (lt2) => [
    { id: 'S1', type: 'buy', output: 'X', inputs: [], leadTime: 1, split: 0.6, priority: 1 },
    { id: 'S2', type: 'buy', output: 'X', inputs: [], leadTime: lt2, split: 0.4, priority: 2 },
  ];
  const p = solveNetwork(one({ nodes: [{ id: 'X' }], lanes: lanes(2), demands: [{ id: 'D', item: 'X', qty: 101, dueDay: 5 }] }));
  assert.deepEqual(p.flow.map((f) => [f.source, f.qty]), [['S1', 61], ['S2', 40]]); // 60.6/40.4 → 61/40
  // S2 lead time 9 runs off the front → its 40 falls back to S1.
  const q = solveNetwork(one({ nodes: [{ id: 'X' }], lanes: lanes(9), demands: [{ id: 'D', item: 'X', qty: 100, dueDay: 5 }] }));
  assert.deepEqual(q.flow.map((f) => [f.source, f.qty]), [['S1', 60], ['S1', 40]]);
  assert.equal(del(q, 'D').onTime, 100);
});

test('BOM + yield: 40 FG from a 0.8-yield step needing 2 RM each → 50 started, 100 RM', () => {
  const p = solveNetwork({
    calendar: days(1, 10),
    nodes: [{ id: 'FG' }, { id: 'RM' }],
    lanes: [
      { id: 'MAKE', type: 'make', output: 'FG', inputs: [{ item: 'RM', qtyPer: 2 }], leadTime: 1, yield: 0.8 },
      { id: 'BUY', type: 'buy', output: 'RM', inputs: [], leadTime: 2 },
    ],
    resources: [],
    demands: [{ id: 'D', item: 'FG', qty: 40, dueDay: 8 }],
    config: {},
  });
  const make = p.flow.find((f) => f.source === 'MAKE');
  assert.deepEqual([make.qty, make.out, make.startDay], [50, 40, 7]);
  const buy = p.flow.find((f) => f.source === 'BUY');
  assert.deepEqual([buy.qty, buy.startDay, buy.endDay], [100, 5, 7]);
  // Multi-level pegging: depth 0 links FG→D, depth 1 links RM→D.
  assert.deepEqual([...new Set(p.pegging.map((x) => x.depth))].sort(), [0, 1]);
});

test('component short → the parent order is rolled back and resized to what the components allow', () => {
  // Need 50 FG; component C has only 30 on hand and no source → make 30, short 20.
  const p = solveNetwork({
    calendar: days(1, 10),
    nodes: [{ id: 'FG' }, { id: 'C', boh: 30 }],
    lanes: [{ id: 'MAKE', type: 'make', output: 'FG', inputs: [{ item: 'C', qtyPer: 1 }], leadTime: 1, resource: 'R', capPer: 1 }],
    resources: [{ id: 'R', capacity: 100 }],
    demands: [{ id: 'D', item: 'FG', qty: 50, dueDay: 5 }],
    config: {},
  });
  assert.deepEqual(p.flow.map((f) => f.qty), [30]);
  assert.equal(p.capacity.find((c) => c.day === 4).used, 30); // capacity only for what was really made
  assert.equal(del(p, 'D').short, 20);
  assert.ok(p.trace.some((e) => e.type === 'component-short'));
});

test('safety stock is planned after customer demand by default, and by priority when interleaved', () => {
  const base = one({ lanes: [], nodes: [{ id: 'X', boh: 50, ss: 20, ssPriority: 1 }], demands: [{ id: 'D', item: 'X', qty: 50, dueDay: 5, priority: 5 }] });
  const a = solveNetwork(base);
  assert.deepEqual(a.meta.demandOrder, ['D', 'SS:X']);
  assert.equal(del(a, 'D').onTime, 50);
  const b = solveNetwork({ ...base, config: { ssInterleave: true } });
  assert.deepEqual(b.meta.demandOrder, ['SS:X', 'D']);
  assert.equal(del(b, 'D').short, 20);
});

test('conservation: every demand is fully accounted for in every network', () => {
  for (const net of Object.values(NETWORKS)) {
    const p = solveNetwork(net);
    assert.equal(p.meta.solved, true, net.id);
    for (const d of p.delivery) assert.equal(d.onTime + d.late + d.short, d.qty, `${net.id}/${d.demand}`);
    // Depth-0 pegs sum to what was delivered.
    for (const d of p.delivery) {
      const pegged = p.pegging.filter((x) => x.demand === d.demand && x.depth === 0).reduce((a, x) => a + x.qty, 0);
      assert.equal(pegged, d.onTime + d.late, `${net.id}/${d.demand} pegged`);
    }
    // Projected inventory never goes negative and capacity is never exceeded.
    for (const r of p.inventory) assert.ok(r.eoh >= 0, `${net.id} ${r.item} d${r.day}`);
    for (const c of p.capacity) if (c.capacity != null) assert.ok(c.used <= c.capacity, `${net.id} ${c.resource} d${c.day}`);
  }
});

test('worked example shows on-time, build-ahead, late and short with three RCA types', () => {
  const p = solveNetwork(WORKED);
  const types = new Set(p.rca.map((r) => r.problemType));
  assert.deepEqual([...types].sort(), [PROBLEM.CAPACITY, PROBLEM.LEADTIME, PROBLEM.MATERIAL].sort());
  assert.ok(p.flow.some((f) => f.phase === 'BUILD_AHEAD'));
  assert.ok(p.delivery.some((d) => d.late > 0));
  assert.ok(p.delivery.some((d) => d.short > 0));
  assert.ok(p.trace.length > 50);
});

test('determinism: the worked example solves byte-identically twice', () => {
  const a = new ScsSolver({ network: WORKED }); a.solve();
  const b = new ScsSolver({ network: WORKED }); b.solve();
  assert.deepEqual(a.snapshot(), b.snapshot());
});

test('What-If Lab: every guided experiment does what its description says', async () => {
  const { EXPERIMENTS } = await import('../modules/what-if.js');
  const run = (label) => {
    const n = JSON.parse(JSON.stringify(WORKED));
    EXPERIMENTS.worked.find((e) => e.label === label).apply(n);
    const p = solveNetwork(n);
    return { d: (id) => p.delivery.find((x) => x.demand === id), r: (id) => p.rca.find((x) => x.demand === id), order: p.meta.demandOrder };
  };
  let x = run('LINE-1 +20 capacity/day');
  assert.deepEqual([x.d('D3').onTime, x.d('D3').late], [70, 0]); assert.equal(x.r('D5').problemType, PROBLEM.MATERIAL);
  x = run('Raise D5 to priority 1');
  assert.equal(x.order[1], 'D5'); assert.equal(x.d('D5').onTime, 60); assert.ok(x.d('D3').short > 0);
  x = run('Wheel receipt +40');
  assert.equal(x.d('D5').onTime, 60); assert.ok(x.d('D3').late > 0);
  x = run('Build-Late Limit 0');
  assert.deepEqual([x.d('D3').late, x.d('D3').short], [0, 10]); assert.equal(x.d('D5').onTime, 30);
  x = run('Build-Ahead Limit 0');
  assert.equal(x.d('D2').late, 30);
  x = run('MOVE-B lead time 1');
  assert.equal(x.d('D4').short, 30); assert.equal(x.r('D4').at, 'WELD-F');
});

test('a rolled-back attempt keeps its failure events, so every RCA has a matching event in the trace', () => {
  const MATCH = { CapacityShort: 'capacity-limit', LeadTimePlanBeforeCurrent: 'leadtime-fail', MaterialShort: 'no-source' };
  for (const net of Object.values(NETWORKS)) {
    const p = solveNetwork(net);
    for (const r of p.rca) {
      assert.ok(p.trace.some((e) => e.demand === r.demand && e.type === MATCH[r.problemType]), `${net.id}/${r.demand} ${r.problemType}`);
    }
  }
});
