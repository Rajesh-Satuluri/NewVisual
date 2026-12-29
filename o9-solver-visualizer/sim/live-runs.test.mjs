// Every number quoted in a data/live-runs.js caption is checked here against a
// real solve, so the captions can't drift from what the engine does.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { solveNetwork, PROBLEM } from './scs-engine.js';
import NETWORKS from './networks.js';
import { LIVE_RUNS } from '../data/live-runs.js';
import { MODULES } from '../components/nav.js';

const P = Object.fromEntries(Object.entries(NETWORKS).map(([k, n]) => [k, solveNetwork(n)]));
const ev = (net, f) => P[net].trace.filter(f);
const flow = (net, f) => P[net].flow.filter(f);
const inv = (net, item, day) => P[net].inventory.find((r) => r.item === item && r.day === day);

test('every live-run config points at a real module, network, demand, item and has key moments', () => {
  const ids = new Set(MODULES.map((m) => m.id));
  for (const [mid, c] of Object.entries(LIVE_RUNS)) {
    assert.ok(ids.has(mid), mid);
    const net = NETWORKS[c.network];
    assert.ok(net, `${mid} network`);
    assert.ok(['gantt', 'inventory', 'capacity', 'pegging', 'log'].includes(c.view), `${mid} view`);
    if (c.item) assert.ok(net.nodes.some((n) => n.id === c.item), `${mid} item`);
    if (c.focus) assert.ok(P[c.network].meta.demandOrder.includes(c.focus), `${mid} focus`);
    assert.ok(P[c.network].trace.some((e) => c.types.includes(e.type) && (!c.focus || e.demand === c.focus)), `${mid} key moments`);
  }
});

test('demand-sorting / obo-heuristic captions', () => {
  assert.deepEqual(P.worked.meta.demandOrder, ['D1', 'D4', 'D2', 'D3', 'D5', 'SS:FG-B@DC']);
  const used = (item, type) => ev('worked', (e) => e.type === 'consume' && e.demand === 'D1' && e.item === item && e.supplyType === type).reduce((a, e) => a + e.qty, 0);
  assert.deepEqual([used('FG-A@DC', 'onhand'), used('FRAME', 'onhand'), used('WHEEL', 'onhand')], [30, 20, 50]);
});

test('three-phases caption', () => {
  const mb = (phase) => flow('worked', (f) => f.demand === 'D2' && f.source === 'MOVE-B' && f.phase === phase);
  assert.equal(mb('JIT').reduce((a, f) => a + f.qty, 0), 10);
  assert.deepEqual(mb('BUILD_AHEAD').map((f) => [f.qty, f.endDay]), [[30, 8]]);
  const d3 = P.worked.rca.find((r) => r.demand === 'D3');
  assert.deepEqual([d3.qtyLate, d3.suggestedDate], [10, 11]);
});

test('sourcing-logic / lot-sizing captions', () => {
  const splits = ev('procurement', (e) => e.type === 'split').map((e) => e.alloc.map((a) => a.qty));
  assert.deepEqual(splits, [[28, 12], [112, 48]]);
  assert.ok(ev('procurement', (e) => e.type === 'leadtime-fail' && e.source === 'SUP-B' && e.demand === 'P2').length);
  assert.equal(P.procurement.delivery.find((d) => d.demand === 'P2').short, 0);
  const sizes = ev('procurement', (e) => e.type === 'size').map((e) => [e.source, e.need, e.order]);
  assert.deepEqual(sizes, [['SUP-A', 28, 100], ['SUP-A', 112, 112], ['SUP-B', 48, 50]]);
  assert.deepEqual(P.procurement.excess, [{ item: 'RM', qty: 2 }]);
});

test('pegging / excess-cleanup captions', () => {
  const d1 = P.worked.pegging.filter((p) => p.demand === 'D1' && p.depth === 0).map((p) => [p.supplyRef, p.qty]);
  assert.deepEqual(d1, [['BOH', 30], ['MOVE-A', 50]]);
  assert.equal(P.worked.excess.find((e) => e.item === 'STEEL').qty, 66);
});

test('capacity / yield captions', () => {
  const cl = ev('manufacturing', (e) => e.type === 'capacity-limit' && e.demand === 'M1')[0];
  assert.deepEqual([cl.day, cl.wanted, cl.available], [7, 50, 40]);
  assert.deepEqual(flow('manufacturing', (f) => f.demand === 'M1' && f.source === 'MAKE-FG' && f.phase === 'BUILD_AHEAD').map((f) => [f.qty, f.startDay]), [[10, 6]]);
  assert.deepEqual(flow('manufacturing', (f) => f.demand === 'M2' && f.source === 'MAKE-FG').map((f) => f.startDay), [6, 5]);
  const sub = flow('manufacturing', (f) => f.demand === 'M1' && f.source === 'MAKE-SUB' && f.phase === 'JIT')[0];
  assert.deepEqual([sub.qty, sub.out], [50, 40]);
  assert.equal(flow('manufacturing', (f) => f.demand === 'M1' && f.source === 'BUY-RM' && f.phase === 'JIT')[0].qty, 100);
});

test('safety-stock / inventory captions', () => {
  assert.equal(P.distribution.meta.demandOrder.at(-1), 'SS:STORE');
  assert.equal(inv('distribution', 'STORE', 14).eoh, 10);
  assert.deepEqual([inv('worked', 'FG-B@DC', 8).eoh, inv('worked', 'FG-B@DC', 9).eoh, inv('worked', 'FG-B@DC', 15).eoh], [30, 0, 10]);
});

test('rca caption', () => {
  const r = P.worked.rca.find((x) => x.demand === 'D3');
  assert.deepEqual([r.problemType, r.at, r.suggestedDate, r.qtyLate], [PROBLEM.CAPACITY, 'LINE-1', 11, 10]);
  assert.ok(ev('worked', (e) => e.type === 'capacity-limit' && e.demand === 'D3' && e.day === 7 && e.wanted === 70 && e.available === 60).length);
});
