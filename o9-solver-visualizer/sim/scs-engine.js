// ─────────────────────────────────────────────────────────────────────────────
// o9 SCS Mini-Engine  (sim/scs-engine.js)
//
// A dependency-free ES module — importable in the browser (Solver Playground,
// Scenario Lab, Worked Examples, RCA Clinic) AND in Node (`node --test`). It
// models the DOCUMENTED o9 Supply Chain Solver heuristic: a priority-ranked,
// order-by-order (OBO) backward traversal, in three phases (JIT → Build-Ahead →
// Build-Late), honouring hard constraints and relaxing soft ones per the
// Objective Rank List. Output schemas mirror the real CATMPN `Out_Fact_*` grain.
//
// This is a teaching SIMULATION of the model, not o9's actual solver binary.
// See sim/PRESERVATION.md for the real-vs-simulated honesty ledger.
//
// STATUS: IMPLEMENTED. The pure helpers and the ScsSolver.solve() pipeline are
// both real and unit-tested against hand-worked plans (sim/scs-engine.test.mjs).
// Every decision is also written to plan.trace, a step-by-step event log that
// the Solver Replay and the visual modules play back.
// ─────────────────────────────────────────────────────────────────────────────

// ── Deterministic PRNG (mulberry32) ─────────────────────────────────────────
// Seeded so reset() reproduces the exact same sequence → byte-identical replays.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ── Pure helpers (IMPLEMENTED + tested) ──────────────────────────────────────

// Net requirement = demand not covered by on-hand, plus safety-stock top-up.
// Floored at zero (never a negative requirement).
export function netRequirement(demand, boh = 0, ss = 0) {
  return Math.max(0, (demand || 0) - (boh || 0) + (ss || 0));
}

// Lot-size rounding: raise to minimum, then ceil to the order multiple, then
// cap at max (a max of 0/undefined means uncapped). Mirrors real
// Minimum_Order_Quantity / Order_Quantity_Multiple handling.
export function roundToLot(qty, { min = 0, mult = 1, max = Infinity } = {}) {
  let q = Math.max(qty || 0, min || 0);
  if (q <= 0) return 0;
  if (mult && mult > 1) q = Math.ceil(q / mult) * mult;
  const cap = !max || max <= 0 ? Infinity : max;
  return Math.min(q, cap);
}

// Demand sort: Priority → Fair-Share Priority → Due Date → Quantity → key.
// STABLE (tie-break on original index). Per the SCS wiki (High Level Overview →
// Algorithm): lower numeric priority = more urgent; lower fair-share number first;
// earlier due date first; then — on a tie — LOWER QUANTITY is planned first
// ("demands are sorted in increasing order of the demand quantity i.e., lower
// quantity is planned first"); finally the ascending Key on the remaining Demand
// Node Components. Returns a new array.
export function sortDemands(demands = []) {
  const n = (v, d) => (v === undefined || v === null ? d : v);
  return demands
    .map((d, i) => ({ d, i }))
    .sort((a, b) => {
      const A = a.d, B = b.d;
      return (
        n(A.priority, 1e9) - n(B.priority, 1e9) ||
        n(A.fairShare, 1e9) - n(B.fairShare, 1e9) ||
        String(n(A.dueDate, "")).localeCompare(String(n(B.dueDate, ""))) ||
        n(A.qty, 0) - n(B.qty, 0) ||
        String(n(A.key, "")).localeCompare(String(n(B.key, ""))) ||
        a.i - b.i
      );
    })
    .map((x) => x.d);
}

// Backward lead-time offset: step back `leadTime` WORKING days from dueDay over
// a calendar of working-day indices. `calendar` is an ascending array of valid
// (working) day numbers. Returns the start day, or the calendar's first day if
// the offset runs off the front (a LeadTimePlanBeforeCurrent condition).
export function offsetByLeadTime(dueDay, calendar = [], leadTime = 0) {
  if (!calendar.length) return dueDay - leadTime;
  let idx = calendar.indexOf(dueDay);
  if (idx === -1) {
    // snap to the nearest working day <= dueDay
    for (let i = calendar.length - 1; i >= 0; i--) {
      if (calendar[i] <= dueDay) { idx = i; break; }
    }
    if (idx === -1) idx = 0;
  }
  const target = idx - (leadTime || 0);
  return target < 0 ? calendar[0] : calendar[target];
}

// ── The solver pipeline ──────────────────────────────────────────────────────
//
// Network contract (see sim/networks.js):
//   calendar  : ascending working-day numbers
//   nodes     : materials { id, label, boh, receipts:[{day,qty}], ss, ssPriority }
//   lanes     : sources that create a material —
//               { id, type:'make'|'move'|'buy', output, inputs:[{item,qtyPer}],
//                 leadTime, resource, capPer, yield, lot:{min,mult,max},
//                 split (0..1), priority }
//               (move = one input, the upstream material; buy = no inputs,
//                an unconstrained external supplier)
//   resources : { id, label, capacity: number | { [day]: number } }
//   demands   : { id, item, qty, dueDay, priority, fairShare, key }
//   config    : { bal, bll, ssInterleave }
//               bal = Build-Ahead Limit (working days), bll = Build-Late Limit
//
// Teaching simplifications (also listed in sim/PRESERVATION.md): capacity is
// consumed in the activity's start bucket; one supplier lane is unconstrained;
// ORL relaxation is fixed to the default order (Band, Lot, ActivityMarker, Late),
// so lateness is the first soft constraint given up and lot sizes are kept.

const DIAGNOSTIC = new Set(['leadtime-fail', 'capacity-limit', 'no-source', 'component-short']);

export const PROBLEM = {
  MATERIAL: 'MaterialShort',
  CAPACITY: 'CapacityShort',
  LEADTIME: 'LeadTimePlanBeforeCurrent',
};

// The canonical empty Plan shape.
export function emptyPlan() {
  return {
    flow: [],        // planned orders: make / move / buy, with start and end day
    inventory: [],   // projected on-hand per material per day (BOH → EOH)
    delivery: [],    // per demand: on-time / late / short, weighted lateness
    pegging: [],     // supply → demand links, multi-level (depth 0 = the demand itself)
    rca: [],         // short / late demands: Problem Type + Suggested Available Date
    capacity: [],    // per resource per day: capacity vs used
    excess: [],      // supply left over at horizon end above safety stock
    trace: [],       // ordered decision log, for step-through replay
    meta: { solved: false, phases: ['JIT', 'BUILD_AHEAD', 'BUILD_LATE'], demandOrder: [], kpi: null },
  };
}

const clone = (o) => (typeof structuredClone === 'function' ? structuredClone(o) : JSON.parse(JSON.stringify(o)));

export class ScsSolver {
  constructor({ network = null, config = {}, seed = 1 } = {}) {
    this.network = network;
    this.config = config;
    this.seed = seed >>> 0;
    this.reset();
  }

  // Rebuild RNG + plan so replays are byte-identical.
  reset() {
    this.rng = mulberry32(this.seed);
    this.plan = emptyPlan();
    return this;
  }

  // The pipeline:
  //   1 demand sort (customer demands, then safety stock unless interleaved)
  //   2 per demand, order-by-order: JIT → Build-Ahead → Build-Late
  //   3 at each node: consume existing supply FIFO, then source the net requirement
  //   4 sourcing split across alternates, falling back by priority
  //   5 constraints: lead-time offset, lot size, yield, capacity, BOM components
  //   6 FIFO pegging at every level, RCA for anything late or short
  //   7 outputs: inventory projection, capacity load, excess, KPIs
  solve() {
    this.reset();
    const net = this.network || {};
    const cfg = { bal: 0, bll: 0, ssInterleave: false, ...(net.config || {}), ...(this.config || {}) };
    const cal = [...(net.calendar || [])].sort((a, b) => a - b);
    const plan = this.plan;
    if (!cal.length || !(net.demands || []).length) { plan.meta.solved = true; plan.meta.kpi = kpis([]); return plan; }

    const items = Object.fromEntries((net.nodes || []).map((n) => [n.id, n]));
    const sourcesFor = {};
    for (const l of net.lanes || []) (sourcesFor[l.output] ||= []).push(l);
    for (const k in sourcesFor) sourcesFor[k].sort((a, b) => (a.priority ?? 99) - (b.priority ?? 99) || String(a.id).localeCompare(String(b.id)));
    const resources = Object.fromEntries((net.resources || []).map((r) => [r.id, r]));

    // Mutable planning state. Everything inside `st` is rolled back when a
    // tentative attempt has to be retried with a smaller quantity.
    let st = { supplies: {}, capUsed: {}, flows: [], pegs: [], trace: [], seq: 0 };
    const idxOf = (day) => { let r = -1; for (let i = 0; i < cal.length; i++) if (cal[i] <= day) r = i; else break; return r; };
    const ev = (type, data) => st.trace.push({ ...data, step: st.trace.length, type });
    const addSupply = (item, day, qty, type, ref, extra = {}) => {
      const s = { id: `S${++st.seq}`, item, day, qty, left: qty, type, ref, ...extra };
      (st.supplies[item] ||= []).push(s);
      return s;
    };
    for (const n of net.nodes || []) {
      if (n.boh > 0) addSupply(n.id, cal[0], n.boh, 'onhand', 'BOH');
      for (const r of n.receipts || []) addSupply(n.id, r.day, r.qty, 'receipt', r.id || 'ER');
    }
    const capOf = (rid, day) => {
      const c = resources[rid]?.capacity;
      return typeof c === 'number' ? c : (c && c[day]) ?? Infinity;
    };
    const capLeft = (rid, day) => capOf(rid, day) - ((st.capUsed[rid] || {})[day] || 0);

    // FIFO consume of existing supply available on or before `day`.
    const consume = (item, qty, day, ctx) => {
      if (qty <= 0) return 0;
      const pool = (st.supplies[item] || []).filter((s) => s.left > 0 && s.day <= day)
        .sort((a, b) => a.day - b.day || Number(a.id.slice(1)) - Number(b.id.slice(1)));
      let got = 0;
      for (const s of pool) {
        if (got >= qty) break;
        const take = Math.min(s.left, qty - got);
        s.left -= take; got += take;
        const needDay = ctx.depth === 0 && ctx.pegDay != null ? ctx.pegDay : day;
        st.pegs.push({ demand: ctx.demand.id, depth: ctx.depth, item, supplyId: s.id, supplyType: s.type, supplyRef: s.ref, supplyDay: s.day, needDay, qty: take });
        ev('consume', { demand: ctx.demand.id, depth: ctx.depth, item, day, needDay, qty: take, supplyId: s.id, supplyType: s.type, supplyRef: s.ref, supplyDay: s.day });
      }
      return got;
    };

    const lotFloor = (q, lot = {}) => {
      const mult = lot.mult > 1 ? lot.mult : 1;
      let r = Math.floor(q / mult) * mult;
      if (lot.max > 0) r = Math.min(r, lot.max);
      return r < (lot.min || 0) ? 0 : r;
    };

    // Plan one source to deliver up to `qty` of its output, completing on `endDay`.
    // Returns the usable output created (may exceed qty because of lot rounding;
    // the extra stays as supply for later demands).
    const planSource = (src, qty, endDay, ctx) => {
      const endIdx = idxOf(endDay);
      const lt = src.leadTime || 0;
      const startIdx = endIdx - lt;
      if (endIdx < 0 || startIdx < 0) {
        ctx.reasons.push({ type: PROBLEM.LEADTIME, at: src.id, item: src.output, day: endDay, phase: ctx.phase });
        ev('leadtime-fail', { demand: ctx.demand.id, depth: ctx.depth, source: src.id, item: src.output, endDay, leadTime: lt });
        return 0;
      }
      const startDay = cal[startIdx];
      const yld = src.yield > 0 ? src.yield : 1;
      const needIn = Math.ceil(qty / yld - 1e-9);
      let order = roundToLot(needIn, src.lot || {});
      ev('size', { demand: ctx.demand.id, depth: ctx.depth, source: src.id, item: src.output, need: qty, yield: yld, input: needIn, order, lot: src.lot || null, startDay, endDay });
      if (src.resource) {
        const per = src.capPer || 1;
        const maxByCap = Math.floor(capLeft(src.resource, startDay) / per + 1e-9);
        if (maxByCap < order) {
          ctx.reasons.push({ type: PROBLEM.CAPACITY, at: src.resource, item: src.output, day: startDay, phase: ctx.phase });
          const capped = lotFloor(maxByCap, src.lot || {});
          ev('capacity-limit', { demand: ctx.demand.id, depth: ctx.depth, source: src.id, resource: src.resource, day: startDay, wanted: order, available: maxByCap, order: capped });
          order = capped;
        }
      }
      if (order <= 0) return 0;

      // Explode components; if any comes back short, roll back and retry smaller.
      const inputs = src.inputs || [];
      for (let guard = 0; guard < 25 && inputs.length; guard++) {
        const snap = clone(st);
        let feasible = order;
        for (const inp of inputs) {
          const need = Math.ceil(order * (inp.qtyPer || 1) - 1e-9);
          const got = request(inp.item, need, startDay, { ...ctx, depth: ctx.depth + 1 });
          feasible = Math.min(feasible, Math.floor(got / (inp.qtyPer || 1) + 1e-9));
        }
        if (feasible >= order) break;
        // Roll back the attempt, but keep its failure diagnostics in the trace so
        // the reason behind a shortfall is never lost.
        const lost = st.trace.slice(snap.trace.length).filter((e) => DIAGNOSTIC.has(e.type));
        st = snap;
        for (const e of lost) ev(e.type, { ...e, rolledBack: true });
        const smaller = lotFloor(feasible, src.lot || {});
        ev('component-short', { demand: ctx.demand.id, depth: ctx.depth, source: src.id, wanted: order, feasible, retry: smaller });
        if (smaller <= 0) return 0;
        order = smaller;
      }

      if (src.resource) {
        const per = src.capPer || 1;
        const u = (st.capUsed[src.resource] ||= {});
        u[startDay] = (u[startDay] || 0) + order * per;
      }
      const out = Math.floor(order * yld + 1e-9);
      const s = addSupply(src.output, endDay, out, src.type, src.id, { demand: ctx.demand.id });
      st.flows.push({ id: s.id, source: src.id, type: src.type, item: src.output, qty: order, out, startDay, endDay, resource: src.resource || null, demand: ctx.demand.id, phase: ctx.phase });
      ev('plan', { demand: ctx.demand.id, depth: ctx.depth, phase: ctx.phase, supplyId: s.id, source: src.id, laneType: src.type, item: src.output, qty: order, out, startDay, endDay, resource: src.resource || null, load: src.resource ? order * (src.capPer || 1) : 0, excess: Math.max(0, out - qty) });
      return out;
    };

    // Satisfy `qty` of `item` by `day`: existing supply first, then sources.
    const request = (item, qty, day, ctx) => {
      if (qty <= 0) return 0;
      ev('request', { demand: ctx.demand.id, depth: ctx.depth, item, qty, day, phase: ctx.phase });
      let got = consume(item, qty, day, ctx);
      let rem = qty - got;
      if (rem <= 0) return got;
      ev('net', { demand: ctx.demand.id, depth: ctx.depth, item, day, gross: qty, fromStock: got, net: rem });
      const srcs = sourcesFor[item] || [];
      if (!srcs.length) {
        ctx.reasons.push({ type: PROBLEM.MATERIAL, at: item, item, day, phase: ctx.phase });
        ev('no-source', { demand: ctx.demand.id, depth: ctx.depth, item, day, short: rem });
        return got;
      }
      // Split by percentage (largest remainder), or all to the top-priority source.
      const splitSum = srcs.reduce((a, s) => a + (s.split || 0), 0);
      let alloc;
      if (splitSum > 0) {
        const raw = srcs.map((s) => (rem * (s.split || 0)) / splitSum);
        alloc = raw.map(Math.floor);
        let left = rem - alloc.reduce((a, b) => a + b, 0);
        raw.map((r, i) => [r - Math.floor(r), i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]).forEach(([, i]) => { if (left > 0) { alloc[i]++; left--; } });
      } else {
        alloc = srcs.map((_, i) => (i === 0 ? rem : 0));
      }
      ev('split', { demand: ctx.demand.id, depth: ctx.depth, item, day, net: rem, alloc: srcs.map((s, i) => ({ source: s.id, qty: alloc[i], split: s.split || 0 })) });
      srcs.forEach((s, i) => { if (alloc[i] > 0) planSource(s, alloc[i], day, ctx); });
      const got2 = consume(item, rem, day, ctx);
      rem -= got2; got += got2;
      // Fallback: give any shortfall to alternates in priority order.
      for (const s of srcs) {
        if (rem <= 0) break;
        ev('fallback', { demand: ctx.demand.id, depth: ctx.depth, item, day, source: s.id, qty: rem });
        planSource(s, rem, day, ctx);
        const g = consume(item, rem, day, ctx);
        rem -= g; got += g;
      }
      return got;
    };

    // 1 · Demand sort. Safety stock becomes a demand at the end of the horizon,
    // planned after customer demand unless SS interleaves by priority.
    const cust = (net.demands || []).map((d) => ({ ...d, kind: 'customer' }));
    const ss = (net.nodes || []).filter((n) => n.ss > 0).map((n) => ({
      id: `SS:${n.id}`, key: `SS:${n.id}`, item: n.id, qty: n.ss, dueDay: cal[cal.length - 1],
      priority: cfg.ssInterleave ? (n.ssPriority ?? 99) : undefined, kind: 'safety-stock',
    }));
    const keyed = (arr) => arr.map((d) => ({ ...d, key: d.key ?? d.id, dueDate: String(d.dueDay).padStart(6, '0') }));
    const order = cfg.ssInterleave ? sortDemands(keyed([...cust, ...ss])) : [...sortDemands(keyed(cust)), ...sortDemands(keyed(ss))];
    plan.meta.demandOrder = order.map((d) => d.id);
    ev('sort', { order: order.map((d) => ({ id: d.id, item: d.item, qty: d.qty, dueDay: d.dueDay, priority: d.priority ?? null, kind: d.kind })) });

    // 2 · Order-by-order.
    for (const d of order) {
      const reasons = [];
      const ctx = { demand: d, depth: 0, reasons, phase: 'JIT', pegDay: null };
      ev('demand-start', { demand: d.id, item: d.item, qty: d.qty, dueDay: d.dueDay, kind: d.kind });
      const dueIdx = Math.max(0, idxOf(d.dueDay));
      const due = cal[dueIdx];
      let onTime = 0, late = 0, lateWeighted = 0, lastLateDay = null;
      ctx.pegDay = due;
      ev('phase', { demand: d.id, phase: 'JIT', day: due });
      onTime += request(d.item, d.qty, due, ctx);
      for (let k = 1; k <= cfg.bal && onTime < d.qty && dueIdx - k >= 0; k++) {
        ctx.phase = 'BUILD_AHEAD';
        ev('phase', { demand: d.id, phase: 'BUILD_AHEAD', day: cal[dueIdx - k], offset: -k });
        // Supply built ahead is completed earlier and carried; it still pegs at the due day.
        onTime += request(d.item, d.qty - onTime, cal[dueIdx - k], ctx);
      }
      for (let k = 1; k <= cfg.bll && onTime + late < d.qty && dueIdx + k < cal.length; k++) {
        ctx.phase = 'BUILD_LATE';
        ctx.pegDay = cal[dueIdx + k];
        ev('phase', { demand: d.id, phase: 'BUILD_LATE', day: cal[dueIdx + k], offset: k });
        const g = request(d.item, d.qty - onTime - late, cal[dueIdx + k], ctx);
        if (g > 0) { late += g; lateWeighted += g * k; lastLateDay = cal[dueIdx + k]; }
      }
      const short = d.qty - onTime - late;
      plan.delivery.push({ demand: d.id, item: d.item, kind: d.kind, qty: d.qty, dueDay: d.dueDay, onTime, late, short, lateDays: late ? +(lateWeighted / late).toFixed(2) : 0 });
      if (late > 0 || short > 0) {
        const cause = reasons.find((r) => r.phase === 'JIT') || reasons[0] || { type: PROBLEM.MATERIAL, at: d.item, day: due };
        const row = { demand: d.id, item: d.item, qtyLate: late, qtyShort: short, problemType: cause.type, at: cause.at, day: cause.day, suggestedDate: lastLateDay, causes: dedupe(reasons) };
        plan.rca.push(row);
        ev('rca', { demand: d.id, ...row });
      }
      ev('demand-end', { demand: d.id, onTime, late, short });
    }

    // 7 · Outputs.
    plan.flow = st.flows;
    plan.pegging = st.pegs;
    plan.trace = st.trace;
    for (const n of net.nodes || []) {
      const arrivals = {}, used = {};
      for (const s of st.supplies[n.id] || []) arrivals[s.day] = (arrivals[s.day] || 0) + s.qty;
      // Stock pegged to a safety-stock demand is held, not consumed.
      for (const p of st.pegs) if (p.item === n.id && !(p.depth === 0 && String(p.demand).startsWith('SS:'))) used[p.needDay] = (used[p.needDay] || 0) + p.qty;
      let eoh = 0;
      for (const day of cal) {
        const boh = eoh;
        eoh = boh + (arrivals[day] || 0) - (used[day] || 0);
        plan.inventory.push({ item: n.id, day, boh, receipts: arrivals[day] || 0, consumed: used[day] || 0, eoh, ss: n.ss || 0 });
      }
      // Supply that arrives after the horizon's last day (shouldn't happen) is ignored.
      const left = (st.supplies[n.id] || []).reduce((a, s) => a + s.left, 0);
      if (left > 0) plan.excess.push({ item: n.id, qty: left });
    }
    for (const rid of Object.keys(resources)) {
      for (const day of cal) {
        const cap = capOf(rid, day);
        plan.capacity.push({ resource: rid, day, capacity: Number.isFinite(cap) ? cap : null, used: (st.capUsed[rid] || {})[day] || 0 });
      }
    }
    plan.meta.kpi = kpis(plan.delivery.filter((x) => x.kind === 'customer'));
    plan.meta.solved = true;
    return plan;
  }

  // Stable, serialisable snapshot for determinism tests.
  snapshot() {
    return JSON.parse(JSON.stringify(this.plan));
  }
}

function dedupe(reasons) {
  const seen = new Set();
  return reasons.filter((r) => { const k = `${r.type}|${r.at}`; if (seen.has(k)) return false; seen.add(k); return true; })
    .map(({ type, at, day, phase }) => ({ type, at, day, phase }));
}

function kpis(rows) {
  const total = rows.reduce((a, r) => a + r.qty, 0);
  const onTime = rows.reduce((a, r) => a + r.onTime, 0);
  const late = rows.reduce((a, r) => a + r.late, 0);
  const short = rows.reduce((a, r) => a + r.short, 0);
  const pct = (x) => (total ? +((100 * x) / total).toFixed(1) : 100);
  return { demandQty: total, onTime, late, short, onTimePct: pct(onTime), fillPct: pct(onTime + late) };
}

// Convenience: solve a network in one call.
export function solveNetwork(network, config = {}) {
  return new ScsSolver({ network, config }).solve();
}

export default ScsSolver;
