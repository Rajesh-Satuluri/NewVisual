// plan-viz.js — shared, trace-driven plan visuals.
//
// Everything here is driven by a real ScsSolver plan (sim/scs-engine.js).
// `deriveState(network, plan, step)` rebuilds the plan as it stood after trace
// event `step`, so any visual can be scrubbed through the solve one decision at
// a time. The draw* functions are pure: (ctx, box, …data) → pixels, in canvas
// pixel units, on the dark canvas background every module uses (#0A0E1A).
//
//   deriveState      partial plan at a trace step
//   layoutNetwork    left→right levels for a network's materials
//   drawNetworkFlows network graph with on-hand, planned flows, active lane
//   drawInventory    per-day projected on-hand bars + SS line + receipts
//   drawCapacity     resource × day heatmap of capacity load
//   drawPegging      supply → demand ribbons, width ∝ pegged qty
//   drawGantt        planned orders as bars from start to end day
//   describeEvent    one-line plain-English description of a trace event

import { drawRoundRect, drawArrow } from './canvas-primitives.js';

export const VIZ = {
  bg: '#0A0E1A', panel: '#111827', grid: '#1F2937', text: '#E2E8F0', muted: '#8A98AE',
  supply: '#38BDF8', demand: '#10B981', late: '#FBBF24', short: '#F87171', accent: '#A78BFA', active: '#FF6900',
};
const DEMAND_COLORS = ['#38BDF8', '#A78BFA', '#F472B6', '#34D399', '#FBBF24', '#60A5FA', '#FB923C', '#2DD4BF'];
export function demandColor(id, order = []) {
  const i = Math.max(0, order.indexOf(id));
  return String(id).startsWith('SS:') ? '#94A3B8' : DEMAND_COLORS[i % DEMAND_COLORS.length];
}

// ── State at a trace step ───────────────────────────────────────────────────
export function deriveState(network, plan, step = Infinity) {
  const cal = [...(network.calendar || [])].sort((a, b) => a - b);
  const last = Math.min(step, plan.trace.length - 1);
  const flows = [], pegs = [], delivery = {}, rca = [], capUsed = {};
  let current = null, currentDemand = null, phase = null, order = plan.meta.demandOrder || [];
  for (let i = 0; i <= last; i++) {
    const e = plan.trace[i];
    current = e;
    if (e.type === 'demand-start') { currentDemand = e.demand; phase = 'JIT'; }
    else if (e.type === 'phase') phase = e.phase;
    else if (e.type === 'plan') {
      flows.push(e);
      if (e.resource) { const u = (capUsed[e.resource] ||= {}); u[e.startDay] = (u[e.startDay] || 0) + e.load; }
    } else if (e.type === 'consume') pegs.push(e);
    else if (e.type === 'demand-end') { delivery[e.demand] = e; currentDemand = null; }
    else if (e.type === 'rca') rca.push(e);
  }
  // Projected on-hand per item per day from BOH + receipts + planned output − consumption.
  const inv = {};
  for (const n of network.nodes || []) {
    const arr = {}, used = {};
    if (n.boh > 0) arr[cal[0]] = (arr[cal[0]] || 0) + n.boh;
    for (const r of n.receipts || []) arr[r.day] = (arr[r.day] || 0) + r.qty;
    for (const f of flows) if (f.item === n.id) arr[f.endDay] = (arr[f.endDay] || 0) + f.out;
    for (const p of pegs) if (p.item === n.id && !(p.depth === 0 && String(p.demand).startsWith('SS:'))) used[p.needDay] = (used[p.needDay] || 0) + p.qty;
    let eoh = 0;
    inv[n.id] = cal.map((day) => { const boh = eoh; eoh = boh + (arr[day] || 0) - (used[day] || 0); return { day, boh, receipts: arr[day] || 0, consumed: used[day] || 0, eoh, ss: n.ss || 0 }; });
  }
  return { step: last, total: plan.trace.length, cal, flows, pegs, delivery, rca, capUsed, inv, current, currentDemand, phase, order };
}

// ── Network layout: sinks (demanded items) on the right, raw inputs on the left ──
export function layoutNetwork(network) {
  const level = {};
  const lanesInto = {};
  for (const l of network.lanes || []) (lanesInto[l.output] ||= []).push(l);
  const demanded = new Set((network.demands || []).map((d) => d.item));
  const visit = (id, lv, seen = new Set()) => {
    if (seen.has(id)) return;
    seen.add(id);
    level[id] = Math.max(level[id] ?? 0, lv);
    for (const l of lanesInto[id] || []) for (const inp of l.inputs || []) visit(inp.item, lv + 1, seen);
  };
  for (const id of demanded) visit(id, 0);
  for (const n of network.nodes || []) if (level[n.id] == null) level[n.id] = 0;
  const maxLv = Math.max(0, ...Object.values(level));
  const cols = {};
  for (const n of network.nodes || []) (cols[level[n.id]] ||= []).push(n.id);
  const pos = {};
  for (const [lv, ids] of Object.entries(cols)) {
    ids.forEach((id, i) => { pos[id] = { x: maxLv ? 1 - lv / maxLv : 0.5, y: (i + 1) / (ids.length + 1), level: +lv }; });
  }
  // External suppliers for buy lanes sit one column further left.
  const suppliers = (network.lanes || []).filter((l) => l.type === 'buy');
  return { pos, maxLv, suppliers };
}

// ── Network graph ───────────────────────────────────────────────────────────
// `highlight` (a Set of node / lane / resource ids) outlines the cause of a
// shortfall in red, for RCA drill-down.
export function drawNetworkFlows(ctx, box, network, state, { layout = layoutNetwork(network), day = null, highlight = null } = {}) {
  const hl = (id) => !!highlight && highlight.has(id);
  const { x, y, w, h } = box;
  const padL = layout.suppliers.length ? 130 : 10, padR = 10, nodeW = 104, nodeH = 40;
  const px = (u) => x + padL + nodeW / 2 + u * (w - padL - padR - nodeW);
  const py = (v) => y + v * h;
  const active = state.current || {};
  const onHand = (id) => {
    const rows = state.inv[id] || [];
    const r = day == null ? rows[rows.length - 1] : rows.find((q) => q.day === day);
    return r ? r.eoh : 0;
  };
  const flowQty = {};
  for (const f of state.flows) flowQty[f.source] = (flowQty[f.source] || 0) + f.qty;

  // Lanes (labels are queued and drawn after the nodes so nothing clips them)
  const labels = [];
  for (const l of network.lanes || []) {
    const to = layout.pos[l.output];
    if (!to) continue;
    const isActive = active.source === l.id;
    const used = flowQty[l.id] || 0;
    const color = isActive ? VIZ.active : hl(l.id) ? VIZ.short : used ? VIZ.supply : '#334155';
    const width = isActive || hl(l.id) ? 3 : used ? 2 : 1;
    const buys = (network.lanes || []).filter((q) => q.type === 'buy' && q.output === l.output);
    const bi = buys.indexOf(l), sy = py(to.y) + (bi - (buys.length - 1) / 2) * 34;
    const tx = px(to.x) - nodeW / 2 - 2;
    const froms = l.type === 'buy' ? [{ x: x + 30, yy: sy }] : (l.inputs || []).map((i) => layout.pos[i.item]).filter(Boolean).map((p) => ({ x: px(p.x) + nodeW / 2, yy: py(p.y) }));
    froms.forEach((f, fi) => {
      drawArrow(ctx, f.x, f.yy, tx, py(to.y), color, width);
      if (fi > 0) return; // one label per lane
      // Buy lanes: label beside the supplier box. Other lanes: just left of the target node.
      ctx.font = '600 10px system-ui, sans-serif';
      const label = `${l.id} · LT${l.leadTime || 0}${l.split ? ` · ${Math.round(l.split * 100)}%` : ''}`;
      const lw = Math.max(ctx.measureText(label).width, used ? ctx.measureText(`${used} planned`).width : 0) + 6;
      const lx = l.type === 'buy' ? x + 34 : tx - 8 - lw;
      const ly = l.type === 'buy' ? sy - 14 : py(to.y) - 30;
      labels.push(() => {
        ctx.font = '600 10px system-ui, sans-serif';
        ctx.fillStyle = VIZ.bg; ctx.globalAlpha = 0.85; ctx.fillRect(lx - 2, ly, lw, used ? 26 : 14); ctx.globalAlpha = 1;
        ctx.textAlign = 'left';
        ctx.fillStyle = isActive ? VIZ.active : hl(l.id) ? VIZ.short : VIZ.muted;
        ctx.fillText(label, lx, ly + 10);
        if (used) { ctx.fillStyle = VIZ.supply; ctx.fillText(`${used} planned`, lx, ly + 22); }
      });
    });
    if (l.type === 'buy') {
      drawRoundRect(ctx, x + 2, sy - 12, 28, 24, 6, '#1E293B', isActive ? VIZ.active : '#334155');
      ctx.fillStyle = VIZ.muted; ctx.font = '600 9px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('SUP', x + 16, sy + 3);
    }
  }
  // Nodes
  for (const n of network.nodes || []) {
    const p = layout.pos[n.id];
    if (!p) continue;
    const cx = px(p.x), cy = py(p.y);
    const isActive = active.item === n.id;
    const demanded = (network.demands || []).some((d) => d.item === n.id);
    drawRoundRect(ctx, cx - nodeW / 2, cy - nodeH / 2, nodeW, nodeH, 8, isActive ? '#3B1D0A' : hl(n.id) ? '#3B0F14' : VIZ.panel, isActive ? VIZ.active : hl(n.id) ? VIZ.short : demanded ? VIZ.demand : '#334155');
    ctx.textAlign = 'center'; ctx.fillStyle = VIZ.text; ctx.font = '700 11px system-ui, sans-serif';
    ctx.fillText(n.id, cx, cy - 4);
    ctx.fillStyle = VIZ.muted; ctx.font = '10px system-ui, sans-serif';
    ctx.fillText(`on hand ${onHand(n.id)}`, cx, cy + 11);
  }
  labels.forEach((fn) => fn());
  // Resources legend
  const res = network.resources || [];
  ctx.textAlign = 'left'; ctx.font = '10px system-ui, sans-serif';
  res.forEach((r, i) => {
    const used = Object.values(state.capUsed[r.id] || {}).reduce((a, b) => a + b, 0);
    ctx.fillStyle = active.resource === r.id ? VIZ.active : hl(r.id) ? VIZ.short : VIZ.muted;
    ctx.fillText(`⚙ ${r.id}: ${r.capacity}/day · ${used} used`, x + padL, y + h - 6 - (res.length - 1 - i) * 13);
  });
}

// ── Inventory chart ─────────────────────────────────────────────────────────
export function drawInventory(ctx, box, rows, { title = '', highlightDay = null } = {}) {
  const { x, y, w, h } = box;
  const top = y + 18, bottom = y + h - 16, left = x + 30, right = x + w - 6;
  const max = Math.max(10, ...rows.map((r) => Math.max(r.eoh, r.boh + r.receipts, r.ss)));
  const sy = (v) => bottom - (v / max) * (bottom - top);
  const bw = (right - left) / Math.max(1, rows.length);
  ctx.fillStyle = VIZ.text; ctx.font = '700 11px system-ui, sans-serif'; ctx.textAlign = 'left';
  ctx.fillText(title, x + 2, y + 11);
  ctx.strokeStyle = VIZ.grid; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(left, bottom); ctx.lineTo(right, bottom); ctx.stroke();
  ctx.fillStyle = VIZ.muted; ctx.font = '9px system-ui, sans-serif'; ctx.textAlign = 'right';
  ctx.fillText(String(max), left - 4, top + 4); ctx.fillText('0', left - 4, bottom);
  rows.forEach((r, i) => {
    const bx = left + i * bw + 2;
    const below = r.ss > 0 && r.eoh < r.ss;
    ctx.fillStyle = r.day === highlightDay ? VIZ.active : below ? VIZ.late : VIZ.supply;
    ctx.globalAlpha = 0.85;
    ctx.fillRect(bx, sy(r.eoh), bw - 4, bottom - sy(r.eoh));
    ctx.globalAlpha = 1;
    if (r.receipts) { ctx.fillStyle = VIZ.demand; ctx.font = '9px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillText(`▲${r.receipts}`, bx + (bw - 4) / 2, sy(r.eoh) - 3); }
    if (r.consumed) { ctx.fillStyle = VIZ.short; ctx.font = '9px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillText(`▼${r.consumed}`, bx + (bw - 4) / 2, sy(r.eoh) - (r.receipts ? 13 : 3)); }
    ctx.fillStyle = VIZ.muted; ctx.font = '9px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(`d${r.day}`, bx + (bw - 4) / 2, bottom + 11);
  });
  const ss = rows[0]?.ss || 0;
  if (ss > 0) {
    ctx.setLineDash([4, 3]); ctx.strokeStyle = VIZ.late; ctx.beginPath(); ctx.moveTo(left, sy(ss)); ctx.lineTo(right, sy(ss)); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = VIZ.late; ctx.textAlign = 'left'; ctx.fillText(`SS ${ss}`, left + 2, sy(ss) - 3);
  }
}

// ── Capacity heatmap ────────────────────────────────────────────────────────
export function drawCapacity(ctx, box, cal, resources, capUsed, { highlight = null } = {}) {
  const { x, y, w, h } = box;
  const left = x + 64, top = y + 18;
  const cw = (x + w - left) / Math.max(1, cal.length);
  const rh = Math.min(30, (y + h - top - 12) / Math.max(1, resources.length));
  ctx.fillStyle = VIZ.text; ctx.font = '700 11px system-ui, sans-serif'; ctx.textAlign = 'left';
  ctx.fillText('Capacity load (used / available per day)', x + 2, y + 11);
  resources.forEach((r, ri) => {
    const ry = top + ri * rh;
    ctx.fillStyle = VIZ.muted; ctx.font = '600 10px system-ui, sans-serif'; ctx.textAlign = 'right';
    ctx.fillText(r.id, left - 6, ry + rh / 2 + 4);
    cal.forEach((day, di) => {
      const cap = typeof r.capacity === 'number' ? r.capacity : (r.capacity || {})[day] ?? 0;
      const used = (capUsed[r.id] || {})[day] || 0;
      const u = cap ? used / cap : 0;
      ctx.fillStyle = used === 0 ? '#111827' : u >= 0.999 ? '#B91C1C' : u >= 0.75 ? '#B45309' : '#0E7490';
      ctx.fillRect(left + di * cw + 1, ry + 1, cw - 2, rh - 2);
      if (highlight && highlight.resource === r.id && highlight.day === day) { ctx.strokeStyle = VIZ.active; ctx.lineWidth = 2; ctx.strokeRect(left + di * cw + 1, ry + 1, cw - 2, rh - 2); }
      if (used) { ctx.fillStyle = VIZ.text; ctx.font = '9px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillText(String(used), left + di * cw + cw / 2, ry + rh / 2 + 3); }
    });
  });
  ctx.fillStyle = VIZ.muted; ctx.font = '9px system-ui, sans-serif'; ctx.textAlign = 'center';
  cal.forEach((day, di) => ctx.fillText(`d${day}`, left + di * cw + cw / 2, top + resources.length * rh + 10));
}

// ── Pegging ribbons: supplies (left) → demands (right), depth-0 pegs ─────────
export function drawPegging(ctx, box, pegs, order, { depth = 0, focus = null } = {}) {
  const { x, y, w, h } = box;
  const list = pegs.filter((p) => p.depth === depth);
  const supplyKey = (p) => `${p.supplyType === 'onhand' ? 'On hand' : p.supplyType === 'receipt' ? `Receipt ${p.supplyRef}` : p.supplyRef} · ${p.item} · d${p.supplyDay}`;
  const sup = [...new Set(list.map(supplyKey))];
  const dem = order.filter((id) => list.some((p) => p.demand === id));
  const total = list.reduce((a, p) => a + p.qty, 0) || 1;
  const gap = 6, scale = Math.min(1.6, (h - 24 - gap * Math.max(sup.length, dem.length)) / total);
  ctx.fillStyle = VIZ.text; ctx.font = '700 11px system-ui, sans-serif'; ctx.textAlign = 'left';
  ctx.fillText(depth === 0 ? 'Pegging: which supply met which demand' : `Component pegging (level ${depth})`, x + 2, y + 11);
  const place = (keys, qtyOf) => { let yy = y + 22; const out = {}; for (const k of keys) { const hh = Math.max(3, qtyOf(k) * scale); out[k] = { y: yy, h: hh, used: 0 }; yy += hh + gap; } return out; };
  const S = place(sup, (k) => list.filter((p) => supplyKey(p) === k).reduce((a, p) => a + p.qty, 0));
  const D = place(dem, (k) => list.filter((p) => p.demand === k).reduce((a, p) => a + p.qty, 0));
  const lx = x + 170, rx = x + w - 90;
  for (const p of list) {
    const s = S[supplyKey(p)], d = D[p.demand];
    const hh = p.qty * scale;
    const y1 = s.y + s.used, y2 = d.y + d.used;
    s.used += hh; d.used += hh;
    ctx.globalAlpha = focus && focus !== p.demand ? 0.12 : 0.55;
    ctx.fillStyle = demandColor(p.demand, order);
    ctx.beginPath();
    ctx.moveTo(lx, y1);
    ctx.bezierCurveTo((lx + rx) / 2, y1, (lx + rx) / 2, y2, rx, y2);
    ctx.lineTo(rx, y2 + hh);
    ctx.bezierCurveTo((lx + rx) / 2, y2 + hh, (lx + rx) / 2, y1 + hh, lx, y1 + hh);
    ctx.closePath(); ctx.fill();
    ctx.globalAlpha = 1;
  }
  ctx.font = '10px system-ui, sans-serif';
  for (const k of sup) { const s = S[k]; ctx.fillStyle = VIZ.supply; ctx.fillRect(lx - 6, s.y, 6, s.h); ctx.fillStyle = VIZ.muted; ctx.textAlign = 'right'; ctx.fillText(k, lx - 10, s.y + Math.min(s.h, 14) / 2 + 4); }
  for (const k of dem) { const d = D[k]; ctx.fillStyle = demandColor(k, order); ctx.fillRect(rx, d.y, 6, d.h); ctx.fillStyle = VIZ.text; ctx.textAlign = 'left'; ctx.fillText(`${k} · ${list.filter((p) => p.demand === k).reduce((a, p) => a + p.qty, 0)}`, rx + 10, d.y + Math.min(d.h, 14) / 2 + 4); }
  if (!list.length) { ctx.fillStyle = VIZ.muted; ctx.textAlign = 'center'; ctx.fillText('No pegs yet — step forward.', x + w / 2, y + h / 2); }
}

// ── Gantt of planned orders ─────────────────────────────────────────────────
// Orders on the same lane are packed into the fewest rows that don't overlap.
export function drawGantt(ctx, box, cal, flows, order, { focus = null, lanes: laneOrder = null } = {}) {
  const { x, y, w, h } = box;
  const lanes = laneOrder || [...new Set(flows.map((f) => f.source))];
  const left = x + 64, top = y + 18;
  const cw = (x + w - left) / Math.max(1, cal.length);
  const ci = (day) => Math.max(0, cal.indexOf(day));
  const packed = lanes.map((ln) => {
    const rows = [];
    for (const f of flows.filter((q) => q.source === ln).sort((a, b) => ci(a.startDay) - ci(b.startDay))) {
      let r = rows.findIndex((end) => end < ci(f.startDay));
      if (r === -1) { rows.push(-1); r = rows.length - 1; }
      rows[r] = ci(f.endDay);
      f._row = r;
    }
    return { ln, n: Math.max(1, rows.length) };
  });
  const totalRows = packed.reduce((a, p) => a + p.n, 0);
  const rh = Math.max(6, Math.min(18, (y + h - top - 14) / Math.max(1, totalRows)));
  ctx.fillStyle = VIZ.text; ctx.font = '700 11px system-ui, sans-serif'; ctx.textAlign = 'left';
  ctx.fillText('Planned orders (start → end day)', x + 2, y + 11);
  const bottom = top + totalRows * rh;
  ctx.strokeStyle = VIZ.grid; ctx.lineWidth = 1;
  cal.forEach((day, i) => { ctx.beginPath(); ctx.moveTo(left + i * cw, top); ctx.lineTo(left + i * cw, bottom); ctx.stroke(); });
  let ry = top;
  for (const { ln, n } of packed) {
    ctx.strokeStyle = VIZ.grid; ctx.beginPath(); ctx.moveTo(x, ry); ctx.lineTo(x + w, ry); ctx.stroke();
    ctx.fillStyle = VIZ.muted; ctx.font = '600 10px system-ui, sans-serif'; ctx.textAlign = 'right';
    ctx.fillText(ln, left - 6, ry + (n * rh) / 2 + 4);
    for (const f of flows.filter((q) => q.source === ln)) {
      const x1 = left + ci(f.startDay) * cw, x2 = left + (ci(f.endDay) + 1) * cw;
      const by = ry + f._row * rh;
      ctx.globalAlpha = focus && focus !== f.demand ? 0.2 : 0.92;
      drawRoundRect(ctx, x1 + 2, by + 1.5, Math.max(6, x2 - x1 - 4), rh - 3, 3, demandColor(f.demand, order), null);
      ctx.globalAlpha = 1;
      if (rh >= 12) { ctx.fillStyle = '#0B1220'; ctx.font = '600 9px system-ui, sans-serif'; ctx.textAlign = 'left'; ctx.fillText(`${f.qty} · ${f.demand}`, x1 + 6, by + rh / 2 + 3); }
    }
    ry += n * rh;
  }
  ctx.fillStyle = VIZ.muted; ctx.font = '9px system-ui, sans-serif'; ctx.textAlign = 'center';
  cal.forEach((day, i) => ctx.fillText(`d${day}`, left + i * cw + cw / 2, bottom + 11));
}

// ── Plain-English event description ─────────────────────────────────────────
const PH = { JIT: 'JIT', BUILD_AHEAD: 'Build-Ahead', BUILD_LATE: 'Build-Late' };
export function describeEvent(e) {
  if (!e) return 'Press Step or Play to start the solve.';
  const ind = e.depth ? `${'↳ '.repeat(e.depth)}` : '';
  switch (e.type) {
    case 'sort': return `Sort ${e.order.length} demands: ${e.order.map((d) => d.id).join(' → ')} (priority, fair-share, due date, quantity; safety stock last).`;
    case 'demand-start': return `Plan ${e.demand}: ${e.qty} × ${e.item} due d${e.dueDay}${e.kind === 'safety-stock' ? ' (safety-stock demand)' : ''}.`;
    case 'phase': return `${e.demand} → ${PH[e.phase]} phase: try to have supply ready on d${e.day}${e.offset ? ` (${e.offset > 0 ? '+' : ''}${e.offset} working days)` : ''}.`;
    case 'request': return `${ind}Need ${e.qty} × ${e.item} by d${e.day}.`;
    case 'consume': return `${ind}Use ${e.qty} × ${e.item} from ${e.supplyType === 'onhand' ? 'on-hand' : e.supplyType === 'receipt' ? `expected receipt ${e.supplyRef}` : `planned ${e.supplyRef}`} (available d${e.supplyDay}) — FIFO peg to ${e.demand}.`;
    case 'net': return `${ind}Net requirement for ${e.item}: ${e.gross} needed − ${e.fromStock} from stock = ${e.net} to source.`;
    case 'split': return `${ind}Split ${e.net} across sources: ${e.alloc.map((a) => `${a.source} ${a.qty}${a.split ? ` (${Math.round(a.split * 100)}%)` : ''}`).join(', ')}.`;
    case 'size': return `${ind}${e.source}: need ${e.need}${e.yield < 1 ? ` ÷ yield ${e.yield} = ${e.input}` : ''} → lot-sized to ${e.order}; start d${e.startDay}, ready d${e.endDay}.`;
    case 'capacity-limit': return `${ind}${e.resource} on d${e.day} has room for only ${e.available} (wanted ${e.wanted}) → order cut to ${e.order}.`;
    case 'component-short': return `${ind}${e.source}: components cover only ${e.feasible} of ${e.wanted} → roll back and retry with ${e.retry}.`;
    case 'leadtime-fail': return `${ind}${e.source}: lead time ${e.leadTime} from d${e.endDay} starts before the plan's first day → infeasible.`;
    case 'no-source': return `${ind}${e.item}: no source and ${e.short} still missing → material short.`;
    case 'fallback': return `${ind}Fallback: ask ${e.source} for the remaining ${e.qty} × ${e.item}.`;
    case 'plan': return `${ind}Planned ${e.source}: ${e.qty} × ${e.item}${e.out !== e.qty ? ` (${e.out} after yield)` : ''}, d${e.startDay} → d${e.endDay}${e.excess ? ` (+${e.excess} excess from lot size)` : ''}.`;
    case 'rca': return `RCA ${e.demand}: ${e.qtyShort ? `${e.qtyShort} short` : ''}${e.qtyShort && e.qtyLate ? ', ' : ''}${e.qtyLate ? `${e.qtyLate} late` : ''} — ${e.problemType} at ${e.at}${e.suggestedDate ? `, available d${e.suggestedDate}` : ''}.`;
    case 'demand-end': return `${e.demand} done: ${e.onTime} on time, ${e.late} late, ${e.short} short.`;
    default: return e.type;
  }
}
