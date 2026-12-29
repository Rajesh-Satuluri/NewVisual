// Integrity tests for the canonical networks. Run: node --test sim/networks.test.mjs
// Asserts the shape contract every preset must honour, so the engine and the
// visual pages can depend on it. Plan behaviour is tested in solver.test.mjs.
import { test } from "node:test";
import assert from "node:assert/strict";
import NETWORKS, { WORKED, DISTRIBUTION, MANUFACTURING, PROCUREMENT } from "./networks.js";

const ALL = [WORKED, DISTRIBUTION, MANUFACTURING, PROCUREMENT];

test("registry exposes the canonical presets by id", () => {
  assert.deepEqual(Object.keys(NETWORKS).sort(), ["distribution", "manufacturing", "procurement", "worked"]);
});

test("every preset honours the network shape contract", () => {
  for (const net of ALL) {
    assert.equal(typeof net.id, "string");
    assert.equal(typeof net.title, "string");
    for (const k of ["nodes", "lanes", "demands", "calendar"]) {
      assert.ok(Array.isArray(net[k]), net.id + "." + k + " is an array");
    }
    assert.equal(typeof net.config, "object");
  }
});

test("preset ids match their registry keys", () => {
  for (const [key, net] of Object.entries(NETWORKS)) assert.equal(net.id, key);
});

test("every lane, demand and resource reference resolves", () => {
  for (const net of ALL) {
    const items = new Set(net.nodes.map((n) => n.id));
    const res = new Set((net.resources || []).map((r) => r.id));
    for (const l of net.lanes) {
      assert.ok(items.has(l.output), `${net.id}/${l.id} output`);
      for (const i of l.inputs || []) assert.ok(items.has(i.item), `${net.id}/${l.id} input ${i.item}`);
      if (l.resource) assert.ok(res.has(l.resource), `${net.id}/${l.id} resource`);
    }
    for (const d of net.demands) {
      assert.ok(items.has(d.item), `${net.id}/${d.id} item`);
      assert.ok(net.calendar.includes(d.dueDay), `${net.id}/${d.id} due day in calendar`);
    }
  }
});
