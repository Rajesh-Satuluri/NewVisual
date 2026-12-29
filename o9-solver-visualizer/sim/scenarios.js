// scenarios.js — deterministic "what went wrong?" scenarios for the Explain
// This Plan exercise. Each scenario is the worked example with 2–3 seeded
// perturbations (capacity, lead time, receipts, demand qty, priority, limits),
// solved by the real engine and kept only if at least one demand ends late or
// short — so there is always a root cause to explain.
import { mulberry32, solveNetwork } from './scs-engine.js';
import { WORKED } from './networks.js';

const clone = (o) => JSON.parse(JSON.stringify(o));

const PERTURB = [
  (n, r) => { const res = n.resources[Math.floor(r() * n.resources.length)]; const f = [0.75, 0.83, 1.25, 1.5][Math.floor(r() * 4)]; const v = Math.max(10, Math.round((res.capacity * f) / 10) * 10); const was = res.capacity; res.capacity = v; return `${res.id} capacity ${was} → ${v} per day`; },
  (n, r) => { const l = n.lanes[Math.floor(r() * n.lanes.length)]; const d = r() < 0.6 ? 2 : 1; const was = l.leadTime || 0; l.leadTime = Math.max(0, was + d); return `${l.id} lead time ${was} → ${l.leadTime} days`; },
  (n, r) => { const w = n.nodes.find((x) => x.id === 'WHEEL'); const v = [0, 20, 40, 80][Math.floor(r() * 4)]; const was = w.receipts[0].qty; w.receipts[0].qty = v; return `Wheel receipt PO-77 ${was} → ${v}`; },
  (n, r) => { const d = n.demands[Math.floor(r() * n.demands.length)]; const f = [0.5, 1.25, 1.5][Math.floor(r() * 3)]; const was = d.qty; d.qty = Math.max(10, Math.round((d.qty * f) / 10) * 10); return `${d.id} quantity ${was} → ${d.qty}`; },
  (n, r) => { const d = n.demands[Math.floor(r() * n.demands.length)]; const was = d.priority; d.priority = was === 1 ? 3 : 1; return `${d.id} priority ${was} → ${d.priority}`; },
  (n, r) => { const k = r() < 0.5 ? 'bal' : 'bll'; const was = n.config[k]; n.config[k] = was ? 0 : 2; return `${k === 'bal' ? 'Build-Ahead' : 'Build-Late'} Limit ${was} → ${n.config[k]} days`; },
  (n, r) => { const id = r() < 0.5 ? 'FRAME' : 'FG-A@DC'; const x = n.nodes.find((q) => q.id === id); const was = x.boh || 0; x.boh = was ? 0 : 40; return `${x.id} on hand ${was} → ${x.boh}`; },
];
// Lead-time and material changes appear twice so capacity doesn't dominate the mix.
PERTURB.push(PERTURB[1], PERTURB[2], PERTURB[6]);

// Scenarios start from a calmer copy of the worked example (D4 due d8, so
// its rush lead-time failure isn't in every scenario), then perturb it.
export function scenarioBase() {
  const net = clone(WORKED);
  net.demands.find((d) => d.id === 'D4').dueDay = 8;
  return net;
}
const pattern = (plan) => plan.rca.map((r) => `${r.demand}:${r.problemType}@${r.at}`).join('|');
const BASE_PATTERN = pattern(solveNetwork(scenarioBase()));

// Build scenario number `i` (0-based). Always returns a scenario whose root
// causes differ from the starting plan's, so there is something new to explain.
export function scenario(i) {
  for (let attempt = 0; attempt < 80; attempt++) {
    const r = mulberry32(1000 + i * 97 + attempt * 7919);
    const net = scenarioBase();
    net.id = `scenario-${i}`;
    const k = 2 + Math.floor(r() * 2);
    const used = new Set(), changes = [];
    for (let tries = 0; changes.length < k && tries < 40; tries++) {
      const p = Math.floor(r() * PERTURB.length);
      if (used.has(p)) continue;
      used.add(p);
      const c = PERTURB[p](net, r);
      if (!/(\S+) → \1(\D|$)/.test(c)) changes.push(c); // skip no-op changes like "40 → 40"
    }
    if (changes.length < 2) continue;
    const plan = solveNetwork(net);
    if (plan.rca.length && pattern(plan) !== BASE_PATTERN) return { id: `s${i}`, index: i, network: net, plan, changes };
  }
  const net = scenarioBase();
  return { id: `s${i}`, index: i, network: net, plan: solveNetwork(net), changes: ['(base plan)'] };
}

// The "where" options for a question: the right answer plus distractors of
// the same kind (resource, lane or item) from the network.
export function whereOptions(network, row, r = mulberry32(row.demand.length * 31 + row.at.length)) {
  const pool = row.problemType === 'CapacityShort' ? network.resources.map((x) => x.id)
    : row.problemType === 'MaterialShort' ? network.nodes.map((x) => x.id)
    : network.lanes.map((x) => x.id);
  const others = pool.filter((x) => x !== row.at);
  const extra = [...network.resources.map((x) => x.id), ...network.lanes.map((x) => x.id), ...network.nodes.map((x) => x.id)].filter((x) => x !== row.at && !others.includes(x));
  const pick = [];
  const src = [...others, ...extra];
  while (pick.length < 3 && src.length) pick.push(src.splice(Math.floor(r() * src.length), 1)[0]);
  const opts = [row.at, ...pick];
  for (let i = opts.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [opts[i], opts[j]] = [opts[j], opts[i]]; }
  return opts;
}
