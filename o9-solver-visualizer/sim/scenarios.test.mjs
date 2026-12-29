import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scenario, whereOptions } from './scenarios.js';

test('scenarios are deterministic, varied, and always have a root cause to explain', () => {
  const seen = new Set();
  for (let i = 0; i < 40; i++) {
    const a = scenario(i), b = scenario(i);
    assert.deepEqual(a.changes, b.changes, `s${i} deterministic`);
    assert.deepEqual(a.plan.rca, b.plan.rca);
    assert.ok(a.plan.rca.length >= 1, `s${i} has RCA`);
    assert.ok(a.changes.length >= 2 && !a.changes.includes('(base plan)'), `s${i} perturbed`);
    for (const d of a.plan.delivery) assert.equal(d.onTime + d.late + d.short, d.qty);
    seen.add(a.plan.rca.map((r) => `${r.demand}:${r.problemType}@${r.at}`).join('|'));
  }
  assert.ok(seen.size >= 15, `only ${seen.size} distinct RCA patterns`);
});

test('where-options contain the right answer once, plus three distinct distractors', () => {
  for (let i = 0; i < 40; i++) {
    const s = scenario(i);
    for (const row of s.plan.rca) {
      const o = whereOptions(s.network, row);
      assert.equal(o.length, 4);
      assert.equal(new Set(o).size, 4);
      assert.equal(o.filter((x) => x === row.at).length, 1);
    }
  }
});
