// dp-viz.js — shared chart components for the Demand Planning side.
//
// Every chart is a pure function (ctx, box, data, opts) → geometry, drawn in
// canvas pixel units on the dark canvas background every module uses
// (#0A0E1A), in both themes, the same convention as components/plan-viz.js.
// Charts return the scales they used, so a module can hit-test the mouse
// against them (hover read-outs, dragging points) without re-deriving layout.
//
// The data always comes from the DP engines (sim/dp-engine.js, sim/dp-ml.js,
// sim/dp/*). Nothing here computes a forecast or a metric.
//
//   niceTicks / linear            axis maths (tested in dp-viz.test.mjs)
//   clear / canvasPoint           background and mouse → canvas coordinates
//   drawLegend                    a row of colour keys
//   drawLineChart                 actuals, cleansed, fitted, forecast, bands,
//                                 shaded windows, point markers, a cursor
//   drawBars                      signed or plain bars (errors, bias, weights)
//   drawGroupedBars               several series per category (lag accuracy…)
//   drawScatter                   points, cut lines, quadrant labels, fit line
//   drawWaterfall                 base → steps → total (SHAP, FVA, stepwise)
//   drawTree                      a hierarchy with values and mix %
//   drawHeatGrid                  a grid of cells coloured by value
//   drawStack                     stacked components over time

export const DPV = {
  bg: '#0A0E1A', panel: '#111827', grid: '#1F2937', axis: '#334155', text: '#E2E8F0', muted: '#8A98AE',
  actual: '#E2E8F0', cleansed: '#38BDF8', fitted: '#A78BFA', forecast: '#0EA5A4', band: '#0EA5A4',
  good: '#10B981', bad: '#F87171', warn: '#FBBF24', accent: '#F472B6', holdout: '#FBBF24', promo: '#FB923C',
};
export const SERIES_COLORS = ['#0EA5A4', '#38BDF8', '#A78BFA', '#F472B6', '#FBBF24', '#34D399', '#FB923C', '#60A5FA', '#E879F9', '#94A3B8'];

// ── Axis maths ──────────────────────────────────────────────────────────────
// "Nice" round tick values covering [min, max] with about n intervals.
export function niceTicks(min, max, n = 5) {
  if (!Number.isFinite(min) || !Number.isFinite(max)) return { lo: 0, hi: 1, step: 0.25, ticks: [0, 0.25, 0.5, 0.75, 1] };
  if (min === max) { const pad = Math.abs(min) * 0.1 || 1; min -= pad; max += pad; }
  const raw = (max - min) / Math.max(1, n);
  const mag = 10 ** Math.floor(Math.log10(raw));
  const norm = raw / mag;
  const step = (norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 2.5 ? 2.5 : norm <= 5 ? 5 : 10) * mag;
  const lo = Math.floor(min / step + 1e-9) * step;
  const hi = Math.ceil(max / step - 1e-9) * step;
  const ticks = [];
  for (let v = lo; v <= hi + step * 1e-6; v += step) ticks.push(Math.round(v / step) * step);
  return { lo, hi, step, ticks };
}

export const linear = (d0, d1, r0, r1) => {
  const k = d1 === d0 ? 0 : (r1 - r0) / (d1 - d0);
  const f = v => r0 + (v - d0) * k;
  f.invert = p => (k === 0 ? d0 : d0 + (p - r0) / k);
  return f;
};

const finite = a => a.filter(v => v != null && Number.isFinite(v));

export function fmt(v, d = 0) {
  if (v == null || !Number.isFinite(v)) return '—';
  const a = Math.abs(v);
  if (a >= 1e6) return (v / 1e6).toFixed(1) + 'M';
  if (a >= 1e4) return (v / 1e3).toFixed(0) + 'k';
  if (a >= 1e3 && d === 0) return (v / 1e3).toFixed(1) + 'k';
  return v.toFixed(d);
}
export const pct = (v, d = 1) => (v == null || !Number.isFinite(v)) ? '—' : (v * 100).toFixed(d) + '%';

// ── Canvas helpers ──────────────────────────────────────────────────────────
export function clear(ctx, w = ctx.canvas.width, h = ctx.canvas.height) {
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = DPV.bg;
  ctx.fillRect(0, 0, w, h);
}

// Mouse event → canvas pixel coordinates (canvases are CSS-scaled to width:100%).
export function canvasPoint(canvas, e) {
  const r = canvas.getBoundingClientRect();
  const sx = canvas.width / (r.width || canvas.width), sy = canvas.height / (r.height || canvas.height);
  return { x: (e.clientX - r.left) * sx, y: (e.clientY - r.top) * sy };
}

export function drawLegend(ctx, x, y, items, { gap = 18, font = '10px system-ui' } = {}) {
  ctx.save();
  ctx.font = font; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  let cx = x;
  for (const it of items) {
    ctx.strokeStyle = it.color; ctx.fillStyle = it.color; ctx.lineWidth = 2;
    if (it.dash) ctx.setLineDash(it.dash);
    if (it.kind === 'box') { ctx.globalAlpha = 0.35; ctx.fillRect(cx, y - 5, 14, 10); ctx.globalAlpha = 1; }
    else if (it.kind === 'dot') { ctx.beginPath(); ctx.arc(cx + 7, y, 4, 0, Math.PI * 2); ctx.fill(); }
    else { ctx.beginPath(); ctx.moveTo(cx, y); ctx.lineTo(cx + 14, y); ctx.stroke(); }
    ctx.setLineDash([]);
    ctx.fillStyle = DPV.muted;
    ctx.fillText(it.label, cx + 19, y);
    cx += 19 + ctx.measureText(it.label).width + gap;
  }
  ctx.restore();
  return cx;
}

function frame(ctx, box, { yLo, yHi, ticks, yFmt = v => fmt(v), yLabel, n, xOf, labels, labelEvery }) {
  const yOf = linear(yLo, yHi, box.y + box.h, box.y);
  ctx.save();
  ctx.font = '9px system-ui'; ctx.textBaseline = 'middle';
  for (const v of ticks) {
    const y = yOf(v);
    ctx.strokeStyle = v === 0 ? DPV.axis : DPV.grid; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(box.x, y); ctx.lineTo(box.x + box.w, y); ctx.stroke();
    ctx.fillStyle = DPV.muted; ctx.textAlign = 'right';
    ctx.fillText(yFmt(v), box.x - 6, y);
  }
  if (labels && n) {
    ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    const every = labelEvery || Math.max(1, Math.ceil(n / Math.max(1, Math.floor(box.w / 46))));
    for (let i = 0; i < n; i += every) { ctx.fillStyle = DPV.muted; ctx.fillText(labels[i] ?? String(i), xOf(i), box.y + box.h + 6); }
  }
  if (yLabel) {
    ctx.save(); ctx.translate(box.x - 40, box.y + box.h / 2); ctx.rotate(-Math.PI / 2);
    ctx.textAlign = 'center'; ctx.fillStyle = DPV.muted; ctx.fillText(yLabel, 0, 0); ctx.restore();
  }
  ctx.restore();
  return yOf;
}

// ── Line chart ──────────────────────────────────────────────────────────────
// data: {
//   labels: [...]                      x-axis labels, one per period
//   series: [{ values, color, label, width, dash, dots, from }]  null = gap
//   bands:  [{ lo:[], hi:[], color, from }]  shaded ranges
//   windows:[{ from, to, color, label }]     shaded x ranges (backtest, horizon)
//   markers:[{ t, v, color, label, shape:'ring'|'dot'|'tri' }]
//   vlines: [{ t, color, label, dash }]
//   cursor: t                           hover cursor index
//   yMin, yMax, yFmt, yLabel
// }
// Returns { xOf, yOf, tAt(px), box }.
export function drawLineChart(ctx, box, data) {
  const labels = data.labels || [];
  const n = Math.max(labels.length, ...(data.series || []).map(s => (s.from || 0) + s.values.length));
  const all = [];
  for (const s of data.series || []) all.push(...finite(s.values));
  for (const b of data.bands || []) all.push(...finite(b.lo), ...finite(b.hi));
  for (const m of data.markers || []) if (Number.isFinite(m.v)) all.push(m.v);
  const lo0 = data.yMin ?? Math.min(0, ...all), hi0 = data.yMax ?? Math.max(1, ...all);
  const { lo, hi, ticks } = niceTicks(lo0, hi0, data.ticks || 5);
  const xOf = linear(0, Math.max(1, n - 1), box.x + 6, box.x + box.w - 6);
  const yOf = frame(ctx, box, { yLo: lo, yHi: hi, ticks, yFmt: data.yFmt, yLabel: data.yLabel, n, xOf, labels, labelEvery: data.labelEvery });
  const half = n > 1 ? (xOf(1) - xOf(0)) / 2 : 6;

  ctx.save();
  for (const w of data.windows || []) {
    const x0 = xOf(w.from) - half, x1 = xOf(w.to) + half;
    ctx.fillStyle = w.color || DPV.holdout; ctx.globalAlpha = w.alpha ?? 0.09;
    ctx.fillRect(x0, box.y, x1 - x0, box.h); ctx.globalAlpha = 1;
    if (w.label) { ctx.fillStyle = w.color || DPV.holdout; ctx.font = 'bold 9px system-ui'; ctx.textAlign = 'left'; ctx.textBaseline = 'top'; ctx.fillText(w.label, x0 + 4, box.y + 3); }
  }
  for (const b of data.bands || []) {
    const f = b.from || 0;
    ctx.beginPath();
    let started = false;
    b.hi.forEach((v, i) => { if (v == null) return; const x = xOf(i + f), y = yOf(v); started ? ctx.lineTo(x, y) : (ctx.moveTo(x, y), started = true); });
    for (let i = b.lo.length - 1; i >= 0; i--) { if (b.lo[i] == null) continue; ctx.lineTo(xOf(i + f), yOf(b.lo[i])); }
    ctx.closePath(); ctx.fillStyle = b.color || DPV.band; ctx.globalAlpha = b.alpha ?? 0.16; ctx.fill(); ctx.globalAlpha = 1;
  }
  for (const v of data.vlines || []) {
    const x = xOf(v.t) - (v.between ? half : 0);
    ctx.strokeStyle = v.color || DPV.muted; ctx.lineWidth = 1; ctx.setLineDash(v.dash || [4, 4]);
    ctx.beginPath(); ctx.moveTo(x, box.y); ctx.lineTo(x, box.y + box.h); ctx.stroke(); ctx.setLineDash([]);
    if (v.label) { ctx.fillStyle = v.color || DPV.muted; ctx.font = '9px system-ui'; ctx.textAlign = 'left'; ctx.textBaseline = 'top'; ctx.fillText(v.label, x + 4, box.y + 14); }
  }
  for (const s of data.series || []) {
    const f = s.from || 0;
    ctx.strokeStyle = s.color || DPV.actual; ctx.lineWidth = s.width || 2; ctx.setLineDash(s.dash || []);
    ctx.beginPath();
    let pen = false;
    s.values.forEach((v, i) => {
      if (v == null || !Number.isFinite(v)) { pen = false; return; }
      const x = xOf(i + f), y = yOf(v);
      pen ? ctx.lineTo(x, y) : ctx.moveTo(x, y); pen = true;
    });
    ctx.stroke(); ctx.setLineDash([]);
    if (s.dots) {
      ctx.fillStyle = s.color || DPV.actual;
      s.values.forEach((v, i) => { if (v == null || !Number.isFinite(v)) return; ctx.beginPath(); ctx.arc(xOf(i + f), yOf(v), s.dotR || 2.2, 0, Math.PI * 2); ctx.fill(); });
    }
  }
  for (const m of data.markers || []) {
    const x = xOf(m.t), y = yOf(m.v);
    ctx.strokeStyle = m.color || DPV.bad; ctx.fillStyle = m.color || DPV.bad; ctx.lineWidth = 2;
    ctx.beginPath();
    if (m.shape === 'dot') { ctx.arc(x, y, 4, 0, Math.PI * 2); ctx.fill(); }
    else if (m.shape === 'tri') { ctx.moveTo(x, y - 6); ctx.lineTo(x - 5, y + 3); ctx.lineTo(x + 5, y + 3); ctx.closePath(); ctx.fill(); }
    else { ctx.arc(x, y, 7, 0, Math.PI * 2); ctx.stroke(); }
    if (m.label) { ctx.font = 'bold 9px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom'; ctx.fillText(m.label, x, y - 9); }
  }
  if (data.cursor != null && data.cursor >= 0 && data.cursor < n) {
    const x = xOf(data.cursor);
    ctx.strokeStyle = 'rgba(226,232,240,0.35)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(x, box.y); ctx.lineTo(x, box.y + box.h); ctx.stroke();
  }
  ctx.restore();
  const tAt = px => Math.max(0, Math.min(n - 1, Math.round(xOf.invert(px))));
  return { xOf, yOf, tAt, box, n, lo, hi };
}

// ── Bars ────────────────────────────────────────────────────────────────────
// data: { labels, values, colors?|colorOf(v,i), yMin, yMax, yFmt, valueFmt, highlight, yLabel }
// Signed values grow from zero. Returns { xOf, yOf, barAt(px), box }.
export function drawBars(ctx, box, data) {
  const vals = data.values || [];
  const n = vals.length;
  const f = finite(vals);
  const lo0 = data.yMin ?? Math.min(0, ...f), hi0 = data.yMax ?? Math.max(0, ...f, 1e-9);
  const { lo, hi, ticks } = niceTicks(lo0, hi0, data.ticks || 4);
  const slot = box.w / Math.max(1, n), bw = Math.min(46, slot * (data.barRatio || 0.62));
  const xOf = i => box.x + slot * i + slot / 2;
  const yOf = frame(ctx, box, { yLo: lo, yHi: hi, ticks, yFmt: data.yFmt, yLabel: data.yLabel });
  const y0 = yOf(Math.max(lo, Math.min(hi, 0)));
  ctx.save();
  ctx.font = '9px system-ui'; ctx.textAlign = 'center';
  vals.forEach((v, i) => {
    const x = xOf(i);
    const c = data.colorOf ? data.colorOf(v, i) : (data.colors?.[i] || SERIES_COLORS[0]);
    if (v != null && Number.isFinite(v)) {
      const y = yOf(v);
      ctx.fillStyle = c; ctx.globalAlpha = data.highlight == null || data.highlight === i ? 0.85 : 0.35;
      ctx.fillRect(x - bw / 2, Math.min(y, y0), bw, Math.max(1, Math.abs(y0 - y)));
      ctx.globalAlpha = 1;
      if (data.valueFmt !== false) {
        ctx.fillStyle = DPV.text; ctx.textBaseline = v >= 0 ? 'bottom' : 'top';
        ctx.fillText((data.valueFmt || fmt)(v), x, v >= 0 ? y - 3 : y + 3);
      }
    }
    ctx.fillStyle = DPV.muted; ctx.textBaseline = 'top';
    const lab = String(data.labels?.[i] ?? i);
    ctx.fillText(lab.length > 14 && slot < 90 ? lab.slice(0, 13) + '…' : lab, x, box.y + box.h + 6);
  });
  ctx.restore();
  const barAt = px => { const i = Math.floor((px - box.x) / slot); return i >= 0 && i < n ? i : -1; };
  return { xOf, yOf, barAt, box, slot };
}

// data: { labels (categories), groups:[{ label, values, color }], yFmt, yMin, yMax }
export function drawGroupedBars(ctx, box, data) {
  const cats = data.labels || [];
  const groups = data.groups || [];
  const f = groups.flatMap(g => finite(g.values));
  const { lo, hi, ticks } = niceTicks(data.yMin ?? Math.min(0, ...f), data.yMax ?? Math.max(1e-9, ...f), data.ticks || 4);
  const yOf = frame(ctx, box, { yLo: lo, yHi: hi, ticks, yFmt: data.yFmt, yLabel: data.yLabel });
  const slot = box.w / Math.max(1, cats.length);
  const inner = slot * 0.72, bw = inner / Math.max(1, groups.length);
  const y0 = yOf(Math.max(lo, Math.min(hi, 0)));
  ctx.save(); ctx.font = '9px system-ui'; ctx.textAlign = 'center';
  cats.forEach((c, i) => {
    const x0 = box.x + slot * i + (slot - inner) / 2;
    groups.forEach((g, j) => {
      const v = g.values[i];
      if (v == null || !Number.isFinite(v)) return;
      const y = yOf(v);
      ctx.fillStyle = g.color || SERIES_COLORS[j % SERIES_COLORS.length]; ctx.globalAlpha = 0.85;
      ctx.fillRect(x0 + j * bw + 1, Math.min(y, y0), bw - 2, Math.max(1, Math.abs(y0 - y)));
      ctx.globalAlpha = 1;
    });
    ctx.fillStyle = DPV.muted; ctx.textBaseline = 'top';
    ctx.fillText(String(c), box.x + slot * i + slot / 2, box.y + box.h + 6);
  });
  ctx.restore();
  return { yOf, box, slot };
}

// ── Scatter ─────────────────────────────────────────────────────────────────
// data: { points:[{ x, y, label, color, r, ring }], xMin,xMax,yMin,yMax, xLabel,yLabel,
//         xFmt,yFmt, cutsX:[], cutsY:[], quadrants:[{ x, y, text, color }], line:{ a, b, color } }
export function drawScatter(ctx, box, data) {
  const pts = data.points || [];
  const xs = finite(pts.map(p => p.x)), ys = finite(pts.map(p => p.y));
  const X = niceTicks(data.xMin ?? Math.min(...xs, 0), data.xMax ?? Math.max(...xs, 1e-9), 5);
  const Y = niceTicks(data.yMin ?? Math.min(...ys, 0), data.yMax ?? Math.max(...ys, 1e-9), 5);
  const xOf = linear(X.lo, X.hi, box.x, box.x + box.w);
  const yOf = frame(ctx, box, { yLo: Y.lo, yHi: Y.hi, ticks: Y.ticks, yFmt: data.yFmt, yLabel: data.yLabel });
  ctx.save();
  ctx.font = '9px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
  for (const v of X.ticks) { ctx.fillStyle = DPV.muted; ctx.fillText((data.xFmt || fmt)(v), xOf(v), box.y + box.h + 6); }
  if (data.xLabel) { ctx.fillText(data.xLabel, box.x + box.w / 2, box.y + box.h + 20); }
  for (const q of data.quadrants || []) {
    ctx.fillStyle = q.color || DPV.muted; ctx.globalAlpha = 0.7; ctx.font = 'bold 10px system-ui';
    ctx.textAlign = q.align || 'center'; ctx.fillText(q.text, xOf(q.x), yOf(q.y)); ctx.globalAlpha = 1;
  }
  ctx.setLineDash([5, 4]); ctx.strokeStyle = DPV.warn; ctx.lineWidth = 1.2;
  for (const c of data.cutsX || []) { const x = xOf(c); ctx.beginPath(); ctx.moveTo(x, box.y); ctx.lineTo(x, box.y + box.h); ctx.stroke(); }
  for (const c of data.cutsY || []) { const y = yOf(c); ctx.beginPath(); ctx.moveTo(box.x, y); ctx.lineTo(box.x + box.w, y); ctx.stroke(); }
  ctx.setLineDash([]);
  if (data.line) {
    const { a, b } = data.line;
    ctx.strokeStyle = data.line.color || DPV.forecast; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(xOf(X.lo), yOf(a + b * X.lo)); ctx.lineTo(xOf(X.hi), yOf(a + b * X.hi)); ctx.stroke();
  }
  ctx.font = '9px system-ui';
  for (const p of pts) {
    if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) continue;
    const x = xOf(Math.min(X.hi, Math.max(X.lo, p.x))), y = yOf(Math.min(Y.hi, Math.max(Y.lo, p.y)));
    ctx.fillStyle = p.color || SERIES_COLORS[0]; ctx.globalAlpha = p.alpha ?? 0.85;
    ctx.beginPath(); ctx.arc(x, y, p.r || 5, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1;
    if (p.ring) { ctx.strokeStyle = DPV.text; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, (p.r || 5) + 3, 0, Math.PI * 2); ctx.stroke(); }
    if (p.label) { ctx.fillStyle = DPV.text; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(p.label, x + (p.r || 5) + 4, y); }
  }
  ctx.restore();
  const nearest = (px, py, max = 14) => {
    let best = -1, bd = max * max;
    pts.forEach((p, i) => { const dx = xOf(p.x) - px, dy = yOf(p.y) - py, d = dx * dx + dy * dy; if (d < bd) { bd = d; best = i; } });
    return best;
  };
  return { xOf, yOf, nearest, box };
}

// ── Waterfall ───────────────────────────────────────────────────────────────
// data: { base:{ label, value }, steps:[{ label, value, color }], total:{ label, value }?,
//         mode: 'delta' (steps are changes) | 'level' (steps are levels, e.g. FVA error),
//         goodWhen: 'up'|'down', valueFmt, yFmt }
export function drawWaterfall(ctx, box, data) {
  const steps = data.steps || [];
  const bars = [];
  let run = data.base.value;
  bars.push({ label: data.base.label, from: 0, to: run, kind: 'base' });
  for (const s of steps) {
    if (data.mode === 'level') { bars.push({ label: s.label, from: run, to: s.value, kind: 'step', color: s.color, delta: s.value - run }); run = s.value; }
    else { bars.push({ label: s.label, from: run, to: run + s.value, kind: 'step', color: s.color, delta: s.value }); run += s.value; }
  }
  if (data.total) bars.push({ label: data.total.label, from: 0, to: data.total.value ?? run, kind: 'total' });
  const all = bars.flatMap(b => [b.from, b.to]);
  const { lo, hi, ticks } = niceTicks(data.yMin ?? Math.min(0, ...all), data.yMax ?? Math.max(...all), 4);
  const yOf = frame(ctx, box, { yLo: lo, yHi: hi, ticks, yFmt: data.yFmt, yLabel: data.yLabel });
  const slot = box.w / bars.length, bw = Math.min(56, slot * 0.6);
  const good = data.goodWhen || 'up';
  ctx.save(); ctx.font = '9px system-ui'; ctx.textAlign = 'center';
  bars.forEach((b, i) => {
    const x = box.x + slot * i + slot / 2;
    const up = b.to >= b.from;
    const c = b.color || (b.kind !== 'step' ? '#64748B' : ((up ? 'up' : 'down') === good ? DPV.good : DPV.bad));
    const y1 = yOf(b.from), y2 = yOf(b.to);
    ctx.fillStyle = c; ctx.globalAlpha = 0.85;
    ctx.fillRect(x - bw / 2, Math.min(y1, y2), bw, Math.max(1, Math.abs(y2 - y1))); ctx.globalAlpha = 1;
    if (i < bars.length - 1 && bars[i + 1].kind === 'step') {
      ctx.strokeStyle = DPV.axis; ctx.setLineDash([2, 2]);
      ctx.beginPath(); ctx.moveTo(x + bw / 2, y2); ctx.lineTo(x + slot - bw / 2, y2); ctx.stroke(); ctx.setLineDash([]);
    }
    const vf = data.valueFmt || fmt;
    ctx.fillStyle = DPV.text; ctx.textBaseline = 'bottom';
    ctx.fillText(b.kind === 'step' ? (b.delta >= 0 ? '+' : '') + vf(b.delta) : vf(b.to), x, Math.min(y1, y2) - 3);
    ctx.fillStyle = DPV.muted; ctx.textBaseline = 'top';
    const lab = String(b.label);
    ctx.fillText(lab.length > 13 && slot < 80 ? lab.slice(0, 12) + '…' : lab, x, box.y + box.h + 6);
  });
  ctx.restore();
  return { yOf, bars, box, slot };
}

// ── Hierarchy tree ──────────────────────────────────────────────────────────
// node: { label, value, share?, color?, children:[...] , highlight? }
// Drawn top-down; each level is a row. Edge labels show mix %.
export function drawTree(ctx, box, root, { valueFmt = v => fmt(v), nodeW = 104, nodeH = 34 } = {}) {
  const rows = [];
  (function walk(n, d) { (rows[d] ||= []).push(n); for (const c of n.children || []) walk(c, d + 1); })(root, 0);
  const pos = new Map();
  // leaves get equal slots; parents centre over their children
  const leaves = []; (function lv(n) { if (!n.children?.length) leaves.push(n); else n.children.forEach(lv); })(root);
  const slot = box.w / Math.max(1, leaves.length);
  leaves.forEach((l, i) => pos.set(l, box.x + slot * i + slot / 2));
  (function place(n) { if (n.children?.length) { n.children.forEach(place); pos.set(n, n.children.reduce((s, c) => s + pos.get(c), 0) / n.children.length); } })(root);
  const rowH = rows.length > 1 ? (box.h - nodeH) / (rows.length - 1) : 0;
  const yAt = d => box.y + d * rowH;
  const w = Math.min(nodeW, slot - 6);
  ctx.save();
  rows.forEach((r, d) => r.forEach(n => {
    for (const c of n.children || []) {
      const x1 = pos.get(n), y1 = yAt(d) + nodeH, x2 = pos.get(c), y2 = yAt(d + 1);
      ctx.strokeStyle = c.highlight ? DPV.forecast : DPV.axis; ctx.lineWidth = c.highlight ? 2 : 1.2;
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.bezierCurveTo(x1, (y1 + y2) / 2, x2, (y1 + y2) / 2, x2, y2); ctx.stroke();
      if (c.share != null) {
        ctx.fillStyle = DPV.warn; ctx.font = 'bold 9px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(pct(c.share, 0), (x1 + x2) / 2, (y1 + y2) / 2);
      }
    }
  }));
  rows.forEach((r, d) => r.forEach(n => {
    const x = pos.get(n) - w / 2, y = yAt(d);
    ctx.fillStyle = DPV.panel; ctx.strokeStyle = n.color || (n.highlight ? DPV.forecast : DPV.axis); ctx.lineWidth = n.highlight ? 2 : 1;
    ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, w, nodeH, 6) : ctx.rect(x, y, w, nodeH); ctx.fill(); ctx.stroke();
    ctx.fillStyle = DPV.text; ctx.font = 'bold 9px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const lab = String(n.label);
    ctx.fillText(lab.length > 16 && w < 100 ? lab.slice(0, 15) + '…' : lab, x + w / 2, y + 11);
    ctx.fillStyle = n.color || DPV.forecast; ctx.font = '10px system-ui';
    ctx.fillText(n.value == null ? '' : valueFmt(n.value), x + w / 2, y + 24);
  }));
  ctx.restore();
  return { pos, yAt, nodeH, w };
}

// ── Heat grid ───────────────────────────────────────────────────────────────
// data: { rows:[label], cols:[label], values:[[...]], colorOf(v,r,c), textOf(v,r,c), highlight:(r,c)=>bool }
export function drawHeatGrid(ctx, box, data) {
  const R = data.rows.length, C = data.cols.length;
  const lw = data.rowLabelW ?? 90, th = data.colLabelH ?? 16;
  const cw = (box.w - lw) / Math.max(1, C), ch = (box.h - th) / Math.max(1, R);
  ctx.save(); ctx.font = '9px system-ui'; ctx.textBaseline = 'middle';
  data.cols.forEach((c, j) => { if (c == null || c === '') return; ctx.fillStyle = DPV.muted; ctx.textAlign = 'center'; ctx.fillText(String(c), box.x + lw + cw * j + cw / 2, box.y + th / 2); });
  data.rows.forEach((r, i) => {
    ctx.fillStyle = DPV.muted; ctx.textAlign = 'right';
    ctx.fillText(String(r), box.x + lw - 6, box.y + th + ch * i + ch / 2);
    data.cols.forEach((_, j) => {
      const v = data.values[i]?.[j];
      const x = box.x + lw + cw * j, y = box.y + th + ch * i;
      ctx.fillStyle = data.colorOf ? data.colorOf(v, i, j) : DPV.grid;
      ctx.fillRect(x + 1, y + 1, cw - 2, ch - 2);
      if (data.highlight && data.highlight(i, j)) { ctx.strokeStyle = DPV.text; ctx.lineWidth = 2; ctx.strokeRect(x + 1.5, y + 1.5, cw - 3, ch - 3); }
      const t = data.textOf ? data.textOf(v, i, j) : '';
      if (t && cw > 22 && ch > 12) { ctx.fillStyle = DPV.text; ctx.textAlign = 'center'; ctx.fillText(t, x + cw / 2, y + ch / 2); }
    });
  });
  ctx.restore();
  const cellAt = (px, py) => {
    const j = Math.floor((px - box.x - lw) / cw), i = Math.floor((py - box.y - th) / ch);
    return i >= 0 && i < R && j >= 0 && j < C ? { r: i, c: j } : null;
  };
  return { cellAt, cw, ch, lw, th };
}

// ── Stacked components over time ───────────────────────────────────────────
// data: { labels, layers:[{ label, values, color }], total?:[] } — positive and
// negative parts stack away from zero separately.
export function drawStack(ctx, box, data) {
  const n = data.labels.length;
  const pos = Array(n).fill(0), neg = Array(n).fill(0);
  const spans = data.layers.map(l => l.values.map((v, i) => {
    const s = v >= 0 ? [pos[i], pos[i] += v] : [neg[i], neg[i] += v];
    return s;
  }));
  const { lo, hi, ticks } = niceTicks(Math.min(0, ...neg, ...(data.total || [])), Math.max(...pos, ...(data.total || []), 1e-9), 5);
  const slot = box.w / Math.max(1, n), bw = slot * 0.7;
  const xOf = i => box.x + slot * i + slot / 2;
  const yOf = frame(ctx, box, { yLo: lo, yHi: hi, ticks, yFmt: data.yFmt, n, xOf, labels: data.labels, labelEvery: data.labelEvery });
  ctx.save();
  data.layers.forEach((l, k) => {
    ctx.fillStyle = l.color || SERIES_COLORS[k % SERIES_COLORS.length]; ctx.globalAlpha = 0.85;
    spans[k].forEach(([a, b], i) => { const y1 = yOf(a), y2 = yOf(b); ctx.fillRect(xOf(i) - bw / 2, Math.min(y1, y2), bw, Math.abs(y2 - y1)); });
  });
  ctx.globalAlpha = 1;
  if (data.total) {
    ctx.strokeStyle = DPV.text; ctx.lineWidth = 2; ctx.beginPath();
    data.total.forEach((v, i) => (i ? ctx.lineTo(xOf(i), yOf(v)) : ctx.moveTo(xOf(i), yOf(v)))); ctx.stroke();
  }
  ctx.restore();
  return { xOf, yOf, box, slot };
}
