// deriveState() must rebuild exactly the engine's own outputs when replayed to
// the last trace step, and be monotone (never "un-plan") as the step advances.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { solveNetwork } from './scs-engine.js';
import NETWORKS from './networks.js';
import { deriveState, layoutNetwork, describeEvent } from '../components/plan-viz.js';

for (const net of Object.values(NETWORKS)) {
  test(`deriveState at the final step matches the plan — ${net.id}`, () => {
    const plan = solveNetwork(net);
    const s = deriveState(net, plan);
    assert.equal(s.flows.length, plan.flow.length);
    assert.equal(s.pegs.length, plan.pegging.length);
    for (const row of plan.inventory) {
      const r = s.inv[row.item].find((x) => x.day === row.day);
      assert.equal(r.eoh, row.eoh, `${row.item} d${row.day}`);
    }
    for (const c of plan.capacity) assert.equal((s.capUsed[c.resource] || {})[c.day] || 0, c.used, `${c.resource} d${c.day}`);
    assert.equal(Object.keys(s.delivery).length, plan.delivery.length);
    assert.equal(s.rca.length, plan.rca.length);
  });
}

test('deriveState is monotone in the step and every event has a description', () => {
  const net = NETWORKS.worked;
  const plan = solveNetwork(net);
  let prev = -1;
  for (let i = 0; i < plan.trace.length; i += 7) {
    const s = deriveState(net, plan, i);
    assert.ok(s.flows.length >= prev);
    prev = s.flows.length;
  }
  for (const e of plan.trace) {
    const d = describeEvent(e);
    assert.ok(d && d !== e.type && !d.includes('undefined'), `${e.type}: ${d}`);
  }
});

test('layoutNetwork puts demanded items on the right and inputs further left', () => {
  const { pos } = layoutNetwork(NETWORKS.worked);
  assert.equal(pos['FG-A@DC'].x, 1);
  assert.ok(pos.STEEL.x < pos.FRAME.x && pos.FRAME.x < pos['FG-A@PL'].x);
});
