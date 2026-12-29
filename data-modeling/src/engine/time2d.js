/* time2d.js — the Evolution, Time & Scale visual vocabulary.

   Sections 02–05 draw a schema as it is at one instant: relational tables,
   NoSQL documents, graph networks. Section 06 is about how a model CHANGES —
   across versions, across time, across scale. So this engine draws the fourth
   dimension explicitly:

     • a schema MORPHS version to version — added columns slide in green,
       dropped columns strike out red (the migration diff)
     • a rollout walks a PHASE TRACK — expand → backfill → dual-write → contract,
       lighting up stage by stage
     • facts accumulate in an APPEND-ONLY LOG — immutable event cards drop onto a
       growing stack; the old ones are locked, never mutated
     • rows live over a span of time — VALIDITY BARS grow along a time axis while
       an AS-OF cursor sweeps across to pick the version in force
     • data refines through PIPELINE LANES (bronze → silver → gold) and change
       feeds carry I/U/D TOKENS that travel the pipe (CDC)

   Motion is CSS, keyed off a fresh mount each step. Everything returns plain SVG
   strings the scene assembles; coordinates live in a 0 0 1040 600 viewBox; colors
   come from the shared theme tokens so light/dark just work. The shell contract
   (assemble → { svg, layer, rail, flows, note }) matches schema2d / nosql2d /
   graph2d, so these scenes drop into the same course shell. */

import { icon } from './icons.js';

export const VW = 1040, VH = 600;
export const esc = (s) => String(s == null ? '' : s).replace(/[&<>]/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[m]));

const TONE = { slate: '--ink-2', accent: '--accent', amber: '--amber', green: '--green', violet: '--violet', rose: '--red', bronze: '--amber', gold: '--amber' };
const toneVar = (t) => TONE[t] || TONE.accent;
/* a row/token state → its theme color */
const STATE_VAR = { add: '--green', drop: '--red', rename: '--amber', keep: '--ink-2', insert: '--green', update: '--amber', delete: '--red', event: '--accent' };

/* ── defs: dot grid, shadow, glow, arrowheads, and all animation CSS ───────────── */
export function timeDefs() {
  return `<defs>
    <pattern id="tm-dots" width="26" height="26" patternUnits="userSpaceOnUse">
      <circle cx="1.5" cy="1.5" r="1.5" class="tm-dot"/>
    </pattern>
    <filter id="tm-shadow" x="-20%" y="-20%" width="140%" height="170%">
      <feDropShadow dx="0" dy="5" stdDeviation="8" flood-color="var(--shadow, rgba(16,24,40,.14))" flood-opacity="1"/>
    </filter>
    <filter id="tm-glow" x="-60%" y="-60%" width="220%" height="220%">
      <feDropShadow dx="0" dy="0" stdDeviation="7" flood-color="var(--accent, #1f9d72)" flood-opacity="0.85"/>
    </filter>
    <marker id="tm-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7.5" markerHeight="7.5" orient="auto-start-reverse">
      <path d="M1 1 L9 5 L1 9" class="tm-arrowhead"/>
    </marker>
    <marker id="tm-arrow-hot" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse">
      <path d="M1 1 L9 5 L1 9" class="tm-arrowhead tm-arrowhead--hot"/>
    </marker>
    <style>
      .tm-dot { fill: var(--line-2, #d6dae1); opacity: .5; }
      .tm-card { fill: var(--surface, #fff); stroke: var(--line, #e3e6ea); stroke-width: 1.2; }
      .tm-head { stroke: none; }
      .tm-stripe { stroke: none; }
      .tm-title { fill: var(--ink, #15202b); font: 700 14.5px var(--sans, system-ui); }
      .tm-sub { fill: var(--ink-2, #6b7682); font: 500 11.5px var(--sans, system-ui); }
      .tm-k { fill: var(--ink, #15202b); font: 600 12.5px var(--mono, ui-monospace); }
      .tm-v { fill: var(--ink-2, #6b7682); font: 500 12.5px var(--mono, ui-monospace); }
      .tm-k--strike, .tm-v--strike { text-decoration: line-through; }
      .tm-badge { font: 700 11px var(--mono, ui-monospace); }
      .tm-mark { font: 700 13px var(--mono, ui-monospace); }
      .tm-step { fill: var(--surface, #fff); stroke: var(--line, #e3e6ea); stroke-width: 1.3; }
      .tm-step--active { stroke: var(--accent, #1f9d72); stroke-width: 2.2; }
      .tm-step--done { stroke: color-mix(in srgb, var(--green) 55%, var(--line)); }
      .tm-stept { fill: var(--ink, #15202b); font: 700 12.5px var(--sans, system-ui); }
      .tm-steps { fill: var(--ink-2, #6b7682); font: 500 10.5px var(--sans, system-ui); }
      .tm-conn { fill: none; stroke: var(--ink-2, #8a94a0); stroke-width: 2; }
      .tm-conn--hot { stroke: var(--accent, #1f9d72); stroke-width: 2.6; }
      .tm-conn--ghost { stroke-dasharray: 5 5; }
      .tm-arrowhead { fill: none; stroke: var(--ink-2, #8a94a0); stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
      .tm-arrowhead--hot { stroke: var(--accent, #1f9d72); }
      .tm-axis { stroke: var(--line-2, #c4cad2); stroke-width: 1.6; }
      .tm-tick { stroke: var(--line-2, #c4cad2); stroke-width: 1.2; }
      .tm-tickt { fill: var(--ink-2, #6b7682); font: 500 11px var(--mono, ui-monospace); }
      .tm-axist { fill: var(--ink-2, #6b7682); font: 600 11.5px var(--sans, system-ui); letter-spacing: .03em; }
      .tm-span { stroke-width: 1.3; }
      .tm-spant { fill: var(--ink, #15202b); font: 600 11.5px var(--mono, ui-monospace); }
      .tm-cursor { stroke: var(--accent, #1f9d72); stroke-width: 2; stroke-dasharray: 4 4; }
      .tm-logt { fill: var(--ink, #15202b); font: 600 12px var(--mono, ui-monospace); }
      .tm-logts { fill: var(--ink-2, #8a94a0); font: 500 11px var(--mono, ui-monospace); }
      .tm-token { stroke: none; }
      .tm-tokent { font: 700 11px var(--mono, ui-monospace); }
      .tm-chip { fill: var(--surface, #fff); stroke: var(--line, #e3e6ea); stroke-width: 1.2; }
      .tm-chipt { fill: var(--ink, #15202b); font: 700 12px var(--sans, system-ui); }
      .tm-cap { fill: var(--ink-2, #6b7682); font: 500 13px var(--sans, system-ui); }
      .tm-band { fill: color-mix(in srgb, var(--accent) 4%, var(--surface)); stroke: var(--line, #e3e6ea); stroke-width: 1.2; stroke-dasharray: 2 5; }
      .tm-bandt { fill: var(--ink, #15202b); font: 700 13px var(--sans, system-ui); letter-spacing: .04em; text-transform: uppercase; }
      .tm-bands { fill: var(--ink-2, #6b7682); font: 500 12px var(--sans, system-ui); }
      .tm-pillt { font: 700 10.5px var(--sans, system-ui); }

      .tm-rise  { opacity: 0; animation: tm-rise .36s cubic-bezier(.2,.7,.3,1) forwards; }
      .tm-drop  { opacity: 0; animation: tm-drop .38s cubic-bezier(.25,.9,.3,1) forwards; }
      .tm-pop   { opacity: 0; transform-box: fill-box; transform-origin: center; animation: tm-pop .36s cubic-bezier(.2,1.5,.4,1) forwards; }
      .tm-fade  { opacity: 0; animation: tm-fade .36s ease forwards; }
      .tm-unfold{ opacity: 0; animation: tm-unfold .3s cubic-bezier(.2,.7,.3,1) forwards; }
      .tm-slide { opacity: 0; animation: tm-slide .36s cubic-bezier(.2,.8,.3,1) forwards; }
      .tm-growx { opacity: 0; transform-box: fill-box; transform-origin: left center; animation: tm-growx .42s cubic-bezier(.2,.7,.3,1) forwards; }
      .tm-drawn { stroke-dasharray: 1600; stroke-dashoffset: 1600; animation: tm-draw .55s ease forwards; }
      .tm-sweep { opacity: 0; animation: tm-sweep .7s cubic-bezier(.3,.6,.4,1) forwards; }
      .tm-pulse { animation: tm-pulse 1.5s ease-in-out infinite; }
      .tm-travel{ opacity: 0; visibility: hidden; animation: tm-travel 1.9s cubic-bezier(.4,.1,.5,1) forwards; }
      @keyframes tm-rise { from { opacity: 0; transform: translateY(14px); } to { opacity: 1; transform: none; } }
      @keyframes tm-drop { from { opacity: 0; transform: translateY(-16px); } to { opacity: 1; transform: none; } }
      @keyframes tm-pop { 0% { opacity: 0; transform: scale(.5); } 100% { opacity: 1; transform: scale(1); } }
      @keyframes tm-fade { to { opacity: 1; } }
      @keyframes tm-unfold { from { opacity: 0; transform: translateY(-7px); } to { opacity: 1; transform: none; } }
      @keyframes tm-slide { from { opacity: 0; transform: translateX(26px); } to { opacity: 1; transform: none; } }
      @keyframes tm-growx { from { opacity: 0; transform: scaleX(.02); } to { opacity: 1; transform: scaleX(1); } }
      @keyframes tm-draw { to { stroke-dashoffset: 0; } }
      @keyframes tm-sweep { 0% { opacity: 0; transform: translateX(-34px); } 30% { opacity: 1; } 100% { opacity: 1; transform: none; } }
      @keyframes tm-pulse { 0%,100% { filter: none; } 50% { filter: url(#tm-glow); } }
      @keyframes tm-travel { 0% { opacity: 0; offset-distance: 0%; visibility: visible; } 12% { opacity: 1; } 88% { opacity: 1; visibility: visible; } 100% { opacity: 0; offset-distance: 100%; visibility: hidden; } }
      @media (prefers-reduced-motion: reduce) {
        .tm-rise, .tm-drop, .tm-pop, .tm-fade, .tm-unfold, .tm-slide, .tm-growx, .tm-sweep { animation: none; opacity: 1; transform: none; }
        .tm-drawn { animation: none; stroke-dashoffset: 0; }
        .tm-pulse, .tm-travel { animation: none; }
      }
    </style>
  </defs>`;
}

export function canvas() {
  return `<rect x="0" y="0" width="${VW}" height="${VH}" fill="url(#tm-dots)"/>`;
}

function glyph(name, x, y, size, varName) {
  const raw = icon(name) || '';
  return raw.replace('<svg', `<svg x="${x}" y="${y}" width="${size}" height="${size}" style="color:var(${varName})"`);
}
/* rounded-top rect path (top corners rounded, bottom square) */
function roundedTop(x, y, w, h, r) {
  return `M${x} ${y + h} V${y + r} a${r} ${r} 0 0 1 ${r} ${-r} H${x + w - r} a${r} ${r} 0 0 1 ${r} ${r} V${y + h} Z`;
}
function pillRaw(x, y, w, h, text, tone) {
  const tv = toneVar(tone);
  let s = `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${h / 2}" fill="color-mix(in srgb, var(${tv}) 20%, var(--surface))"/>`;
  s += `<text class="tm-pillt" x="${x + w / 2}" y="${y + h / 2 + 3.5}" text-anchor="middle" style="fill:var(${tv})">${esc(text)}</text>`;
  return s;
}

/* ── a BOX: the workhorse card — a titled schema / table / vault node / lane ─────
   opts: { title, sub, icon, tone, w, delay, badge, badgeTone, hot, kind,
           rows: [ { k, v, state } ] }
   rows render key/value lines; state ∈ keep|add|drop|rename tints the row:
     add    → green bg, "+" mark, SLIDES in from the right  (new column)
     drop   → red bg,   "−" mark, struck through            (dropped column)
     rename → amber bg, "~" mark (use v: '→ new_name')       (renamed column)
   badge = a small pill top-right (e.g. a version 'v2'). kind is advisory only.
   returns { svg, x, y, w, h, cx, cy, left, right, top, bottom, headCy,
             rowCy(i), rowAnchor(i, side) }. APPEND WITH .svg */
export function box(x, y, opts = {}) {
  const rows = opts.rows || [];
  const HEAD = (opts.title || opts.sub) ? 42 : 10, ROW = 27, PADV = 9;
  const w = opts.w || 268;
  const tv = toneVar(opts.tone);
  const h = opts.h || (HEAD + PADV + rows.length * ROW + PADV);
  const delay = opts.delay || 0;

  // pulse on the inner card rect, not on the tm-rise group (see validitySpan note).
  let s = `<g class="tm-rise" style="animation-delay:${delay}s">`;
  s += `<rect class="tm-card${opts.hot ? ' tm-pulse' : ''}" x="${x}" y="${y}" width="${w}" height="${h}" rx="13" filter="url(#tm-shadow)"${opts.hot ? ' style="stroke:var(--accent);stroke-width:1.8"' : ''}/>`;
  s += `<rect x="${x}" y="${y}" width="5" height="${h}" rx="2.5" fill="var(${tv})"/>`;
  if (opts.title || opts.sub) {
    s += `<path class="tm-head" d="${roundedTop(x, y, w, HEAD, 13)}" fill="color-mix(in srgb, var(${tv}) 12%, var(--surface))"/>`;
    s += `<rect x="${x}" y="${y}" width="5" height="${HEAD}" rx="2.5" fill="var(${tv})"/>`;
    if (opts.icon) s += glyph(opts.icon, x + 15, y + (opts.sub ? 11 : HEAD / 2 - 8), 17, tv);
    const tx = x + (opts.icon ? 40 : 15);
    s += `<text class="tm-title" x="${tx}" y="${y + (opts.sub ? 20 : HEAD / 2 + 5)}">${esc(opts.title || '')}</text>`;
    if (opts.sub) s += `<text class="tm-sub" x="${tx}" y="${y + 34}">${esc(opts.sub)}</text>`;
    if (opts.badge) { const bw = Math.max(34, String(opts.badge).length * 7.5 + 14); s += pillRaw(x + w - bw - 12, y + 11, bw, 20, opts.badge, opts.badgeTone || 'accent'); }
  }

  const rowCy = (i) => y + HEAD + PADV + i * ROW + ROW / 2;
  rows.forEach((r, i) => {
    const cy = rowCy(i);
    const st = r.state || 'keep';
    const sv = STATE_VAR[st] || '--ink-2';
    const d = (delay + 0.2 + i * 0.07).toFixed(2);
    const anim = st === 'add' ? 'tm-slide' : 'tm-unfold';
    const struck = st === 'drop' ? '--strike' : '';
    s += `<g class="${anim}" style="animation-delay:${d}s">`;
    if (st !== 'keep') s += `<rect x="${x + 8}" y="${cy - ROW / 2 + 2}" width="${w - 16}" height="${ROW - 4}" rx="6" fill="color-mix(in srgb, var(${sv}) 13%, transparent)"/>`;
    const mark = st === 'add' ? '+' : st === 'drop' ? '−' : st === 'rename' ? '~' : '';
    if (mark) s += `<text class="tm-mark" x="${x + 17}" y="${cy + 4.5}" style="fill:var(${sv})">${mark}</text>`;
    const kx = x + (mark ? 32 : 17);
    if (r.k != null) s += `<text class="tm-k${struck}" x="${kx}" y="${cy + 4.5}"${st === 'drop' ? ' style="fill:var(--ink-2)"' : ''}>${esc(r.k)}</text>`;
    if (r.v != null) s += `<text class="tm-v${struck}" x="${x + w - 14}" y="${cy + 4.5}" text-anchor="end"${st !== 'keep' ? ` style="fill:var(${sv})"` : ''}>${esc(r.v)}</text>`;
    s += `</g>`;
  });
  s += `</g>`;
  return {
    svg: s, x, y, w, h, cx: x + w / 2, cy: y + h / 2,
    left: x, right: x + w, top: y, bottom: y + h, headCy: y + HEAD / 2,
    rowCy, rowAnchor: (i, side) => ({ x: side === 'left' ? x : x + w, y: rowCy(i), side: side || 'right' }),
  };
}

/* ── a PHASE TRACK: a left→right sequence of stages with connectors ─────────────
   opts: { steps: [ { label, sub, state } ], delay }  state ∈ done|active|todo.
   active → accent ring + pulse glow; done → green-ish ring + check.
   returns { svg, cy, stepCx(i) }. APPEND WITH .svg */
export function track(x, y, w, opts = {}) {
  const steps = opts.steps || [];
  const n = steps.length || 1;
  const gap = 26, sw = (w - gap * (n - 1)) / n, sh = opts.h || 66;
  const delay = opts.delay || 0;
  const cy = y + sh / 2;
  const stepX = (i) => x + i * (sw + gap);
  const stepCx = (i) => stepX(i) + sw / 2;
  let s = '';
  // connectors first (under)
  for (let i = 0; i < n - 1; i++) {
    const x1 = stepX(i) + sw, x2 = stepX(i + 1);
    const hot = steps[i].state === 'done' || steps[i].state === 'active';
    s += `<path class="tm-conn tm-drawn${hot ? ' tm-conn--hot' : ''}" d="M${x1} ${cy} L${x2 - 3} ${cy}" marker-end="url(#${hot ? 'tm-arrow-hot' : 'tm-arrow'})" style="animation-delay:${(delay + 0.3 + i * 0.12)}s"/>`;
  }
  steps.forEach((st, i) => {
    const sx = stepX(i), state = st.state || 'todo';
    const d = (delay + i * 0.14).toFixed(2);
    const cls = state === 'active' ? 'tm-step tm-step--active tm-pulse' : state === 'done' ? 'tm-step tm-step--done' : 'tm-step';
    s += `<g class="tm-pop" style="animation-delay:${d}s">`;
    s += `<rect class="${cls}" x="${sx}" y="${y}" width="${sw}" height="${sh}" rx="12" filter="url(#tm-shadow)"/>`;
    if (state === 'done') s += glyph('check', sx + sw - 24, y + 9, 15, '--green');
    else if (state === 'active') s += `<circle cx="${sx + sw - 16}" cy="${y + 16}" r="4.5" fill="var(--accent)"/>`;
    s += `<text class="tm-stept" x="${sx + sw / 2}" y="${cy + (st.sub ? -2 : 5)}" text-anchor="middle">${esc(st.label)}</text>`;
    if (st.sub) s += `<text class="tm-steps" x="${sx + sw / 2}" y="${cy + 15}" text-anchor="middle">${esc(st.sub)}</text>`;
    s += `</g>`;
  });
  return { svg: s, cy, stepCx, stepX, sw, sh };
}

/* ── an APPEND-ONLY LOG: immutable event cards stacking top→bottom ──────────────
   opts: { title, icon, tone, w, delay, events: [ { t, label, kind, locked, isNew } ] }
   kind ∈ insert|update|delete|event colors the left spine + tag.
   locked → a small lock mark (the event is immutable). isNew → it DROPS in last.
   returns { svg, x, y, w, h, cx, cy, left, right, top, bottom, slotCy(i) }.
   APPEND WITH .svg */
export function logStack(x, y, opts = {}) {
  const evs = opts.events || [];
  const HEAD = opts.title ? 36 : 6, SLOT = 34, PAD = 9;
  const w = opts.w || 330;
  const tv = toneVar(opts.tone);
  const h = HEAD + PAD + evs.length * SLOT + PAD + 16;
  const delay = opts.delay || 0;
  let s = `<g class="tm-rise" style="animation-delay:${delay}s">`;
  s += `<rect class="tm-card" x="${x}" y="${y}" width="${w}" height="${h}" rx="13" filter="url(#tm-shadow)"/>`;
  if (opts.title) {
    s += `<path class="tm-head" d="${roundedTop(x, y, w, HEAD, 13)}" fill="color-mix(in srgb, var(${tv}) 12%, var(--surface))"/>`;
    s += glyph(opts.icon || 'scroll', x + 13, y + HEAD / 2 - 8, 16, tv);
    s += `<text class="tm-title" x="${x + 36}" y="${y + HEAD / 2 + 5}" style="font-size:13px">${esc(opts.title)}</text>`;
  }
  const slotCy = (i) => y + HEAD + PAD + i * SLOT + SLOT / 2;
  evs.forEach((e, i) => {
    const iy = y + HEAD + PAD + i * SLOT, cy = slotCy(i);
    const kv = STATE_VAR[e.kind] || '--accent';
    const d = (delay + (e.isNew ? 0.5 + i * 0.02 : 0.18 + i * 0.07)).toFixed(2);
    s += `<g class="${e.isNew ? 'tm-drop' : 'tm-unfold'}" style="animation-delay:${d}s">`;
    s += `<rect x="${x + 9}" y="${iy + 2}" width="${w - 18}" height="${SLOT - 5}" rx="7" fill="var(--surface)" stroke="color-mix(in srgb, var(${kv}) 40%, var(--line))" stroke-width="1.1"/>`;
    s += `<rect x="${x + 9}" y="${iy + 2}" width="4.5" height="${SLOT - 5}" rx="2" fill="var(${kv})"/>`;
    if (e.t != null) s += `<text class="tm-logts" x="${x + 22}" y="${cy + 4}">${esc(e.t)}</text>`;
    const lx = x + 22 + (e.t != null ? String(e.t).length * 6.6 + 12 : 0);
    s += `<text class="tm-logt" x="${lx}" y="${cy + 4}">${esc(e.label || '')}</text>`;
    if (e.kind) s += pillRaw(x + w - 70, cy - 9, 56, 18, e.kind, e.kind === 'insert' ? 'green' : e.kind === 'delete' ? 'rose' : e.kind === 'update' ? 'amber' : 'accent');
    if (e.locked) s += glyph('key', x + w - 94, cy - 8, 14, '--ink-2');
    s += `</g>`;
  });
  s += `<text class="tm-logts tm-fade" x="${x + w / 2}" y="${y + h - 6}" text-anchor="middle" style="animation-delay:${(delay + 0.6)}s">▽ append-only · never updated in place</text>`;
  s += `</g>`;
  return { svg: s, x, y, w, h, cx: x + w / 2, cy: y + h / 2, left: x, right: x + w, top: y, bottom: y + h, slotCy };
}

/* ── a TIME AXIS: a horizontal line of ticks for validity bars to sit on ────────
   opts: { ticks: [labels], label, delay }.  Returns a frame object with helpers.
   returns { svg, x0, x1, y, w, tx(frac), rowY(i), APPEND WITH .svg } */
export function timeAxis(x, y, w, opts = {}) {
  const ticks = opts.ticks || [];
  const delay = opts.delay || 0;
  let s = `<g class="tm-fade" style="animation-delay:${delay}s">`;
  s += `<line class="tm-axis" x1="${x}" y1="${y}" x2="${x + w}" y2="${y}" marker-end="url(#tm-arrow)"/>`;
  const n = ticks.length;
  ticks.forEach((t, i) => {
    const tx = n > 1 ? x + (w - 18) * (i / (n - 1)) : x;
    s += `<line class="tm-tick" x1="${tx}" y1="${y - 5}" x2="${tx}" y2="${y + 5}"/>`;
    s += `<text class="tm-tickt" x="${tx}" y="${y + 19}" text-anchor="middle">${esc(t)}</text>`;
  });
  if (opts.label) s += `<text class="tm-axist" x="${x + w}" y="${y - 10}" text-anchor="end">${esc(opts.label)}</text>`;
  s += `</g>`;
  return {
    svg: s, x0: x, x1: x + w, y, w,
    tx: (frac) => x + (w - 18) * frac,
    rowY: (i) => y - 24 - i * 34,
  };
}

/* ── a VALIDITY SPAN: a horizontal bar covering [x0..x1] at a row, grown L→R ─────
   opts: { label, sub, tone, current, delay, open }  open → right edge fades (∞).
   current → accent fill + pulse + a ▸ marker. returns { svg, cx, cy, left, right }.
   APPEND WITH .svg */
export function validitySpan(x0, x1, cy, opts = {}) {
  const h = 24, y = cy - h / 2;
  const w = Math.max(10, x1 - x0);
  const tv = current(opts) ? '--accent' : toneVar(opts.tone);
  const delay = opts.delay || 0;
  const cur = current(opts);
  // NOTE: pulse goes on the inner rect, never on the tm-growx group — both use the
  // `animation` shorthand, so stacking them would cancel growx's opacity fade-in.
  let s = `<g class="tm-growx" style="animation-delay:${delay}s">`;
  s += `<rect class="tm-span${cur ? ' tm-pulse' : ''}" x="${x0}" y="${y}" width="${w}" height="${h}" rx="7" fill="color-mix(in srgb, var(${tv}) ${cur ? 22 : 13}%, var(--surface))" stroke="color-mix(in srgb, var(${tv}) 55%, var(--line))"/>`;
  if (opts.open) { s += `<path d="M${x1 - 14} ${y + 3} L${x1 - 2} ${cy} L${x1 - 14} ${y + h - 3}" fill="none" stroke="var(${tv})" stroke-width="1.6" stroke-linecap="round"/>`; }
  if (opts.label) s += `<text class="tm-spant" x="${x0 + 11}" y="${cy + 4}">${esc(opts.label)}</text>`;
  if (opts.sub) s += `<text class="tm-spant" x="${x1 - 14}" y="${cy + 4}" text-anchor="end" style="fill:var(--ink-2);font-weight:500">${esc(opts.sub)}</text>`;
  s += `</g>`;
  return { svg: s, cx: (x0 + x1) / 2, cy, left: x0, right: x1, top: y, bottom: y + h };
}
function current(o) { return !!o.current; }

/* ── an AS-OF CURSOR: a vertical dashed line that sweeps in to mark a query time ─
   cursor(cx, yTop, yBot, { label, delay, tone }) → STRING (append directly). */
export function cursor(cx, yTop, yBot, opts = {}) {
  const delay = opts.delay || 0;
  const tv = toneVar(opts.tone);
  let s = `<g class="tm-sweep" style="animation-delay:${delay}s">`;
  s += `<line class="tm-cursor" x1="${cx}" y1="${yTop}" x2="${cx}" y2="${yBot}" style="stroke:var(${tv})"/>`;
  s += `<path d="M${cx - 6} ${yTop - 2} L${cx + 6} ${yTop - 2} L${cx} ${yTop + 7} Z" fill="var(${tv})"/>`;
  if (opts.label) { const bw = Math.max(44, String(opts.label).length * 6.6 + 16); s += pillRaw(cx - bw / 2, yTop - 24, bw, 19, opts.label, opts.tone || 'accent'); }
  s += `</g>`;
  return s;
}

/* ── a CONNECTOR: an elbow/curve arrow with optional flowing I/U/D tokens ───────
   connector(a, b, { label, tone, delay, dashed, hot, tokens })
   a, b = anchors {x|cx, y|cy, side?}. tokens = [ { kind } ] small labelled dots
   that TRAVEL the pipe (CDC / medallion flow). returns { svg, mid, d }.
   APPEND WITH .svg */
export function connector(a, b, opts = {}) {
  const ax = a.cx ?? a.x, ay = a.cy ?? a.y, bx = b.cx ?? b.x, by = b.cy ?? b.y;
  const dx = Math.max(28, Math.abs(bx - ax) * 0.42);
  // an anchor with no side faces the other end: a sideless b used to default to
  // 'right', so every left-to-right link hooked back into a loop at its arrow
  const aSide = a.side || (bx < ax ? 'left' : 'right');
  const bSide = b.side || (bx < ax ? 'right' : 'left');
  const ax2 = ax + (aSide === 'left' ? -dx : dx);
  const bx2 = bx + (bSide === 'left' ? -dx : dx);
  const d = `M${ax} ${ay} C${ax2} ${ay} ${bx2} ${by} ${bx} ${by}`;
  const delay = opts.delay || 0;
  const cls = `tm-conn tm-drawn${opts.hot ? ' tm-conn--hot' : ''}${opts.dashed ? ' tm-conn--ghost' : ''}`;
  let s = `<path class="${cls}" d="${d}" marker-end="url(#${opts.hot ? 'tm-arrow-hot' : 'tm-arrow'})" style="animation-delay:${delay}s"/>`;
  const mx = (ax + bx) / 2, my = (ay + by) / 2;
  (opts.tokens || []).forEach((tok, i) => {
    const kv = STATE_VAR[tok.kind] || '--accent';
    const dd = (delay + 0.5 + i * 0.32).toFixed(2);
    s += `<g class="tm-travel" style="offset-path:path('${d}');animation-delay:${dd}s">`;
    s += `<rect x="-9" y="-9" width="18" height="18" rx="5" fill="color-mix(in srgb, var(${kv}) 85%, var(--surface))"/>`;
    s += `<text class="tm-tokent" x="0" y="4" text-anchor="middle" style="fill:var(--surface)">${esc(tok.kind ? tok.kind[0].toUpperCase() : '•')}</text>`;
    s += `</g>`;
  });
  let mid = null;
  if (opts.label) { s += chip(mx, my, opts.label, { delay: delay + 0.4, iconVar: opts.tone ? toneVar(opts.tone) : '--accent' }); mid = { x: mx, y: my }; }
  return { svg: s, d, mid };
}

/* ── shared helpers (chip / band / caption / tag) — same look as sibling engines ─ */
export function chip(cx, cy, text, opts = {}) {
  const padX = 11, iconW = opts.icon ? 18 : 0;
  const w = opts.w || Math.max(44, text.length * 7.2 + iconW + padX * 2);
  const h = 26, x = cx - w / 2, y = cy - h / 2;
  const delay = opts.delay || 0;
  let s = `<g class="tm-pop" style="animation-delay:${delay}s">`;
  s += `<rect class="tm-chip" x="${x}" y="${y}" width="${w}" height="${h}" rx="13" filter="url(#tm-shadow)"/>`;
  if (opts.icon) s += glyph(opts.icon, x + padX, cy - 8, 16, opts.iconVar || '--accent');
  s += `<text class="tm-chipt" x="${x + padX + iconW}" y="${cy + 4.5}">${esc(text)}</text>`;
  s += `</g>`;
  return s;
}
export function tag(cx, cy, text, opts = {}) {
  const w = opts.w || Math.max(34, text.length * 7.4 + 18), h = 20;
  const delay = opts.delay || 0;
  return `<g class="tm-pop" style="animation-delay:${delay}s">${pillRaw(cx - w / 2, cy - h / 2, w, h, text, opts.tone || 'accent')}</g>`;
}
export function band(x, y, w, h, label, opts = {}) {
  const delay = opts.delay || 0;
  let s = `<g class="tm-fade" style="animation-delay:${delay}s">`;
  s += `<rect class="tm-band" x="${x}" y="${y}" width="${w}" height="${h}" rx="14"/>`;
  s += `<text class="tm-bandt" x="${x + 18}" y="${y + 24}">${esc(label)}</text>`;
  if (opts.sub) s += `<text class="tm-bands" x="${x + 18}" y="${y + 42}">${esc(opts.sub)}</text>`;
  s += `</g>`;
  return s;
}
export function caption(cx, y, text, opts = {}) {
  const delay = opts.delay || 0;
  return `<text class="tm-cap tm-fade" x="${cx}" y="${y}" text-anchor="middle" style="animation-delay:${delay}s">${esc(text)}</text>`;
}

/* assemble the final SVG. Returns the shell contract { svg, layer, rail, flows, note }. */
export function assemble({ slug, aria, body, note }) {
  const svgStr = `
  <svg class="scene scene--${slug}" viewBox="0 0 ${VW} ${VH}" preserveAspectRatio="xMidYMin meet" role="img" aria-label="${esc(aria || '')}">
    ${timeDefs()}
    ${canvas()}
    <g class="tm-stage">${body}</g>
    <g class="flow-layer"></g>
  </svg>`;
  const wrap = document.createElement('div');
  wrap.innerHTML = svgStr;
  const svg = wrap.querySelector('svg');
  return { svg, layer: svg.querySelector('.flow-layer'), rail: () => null, flows: [], note: note || '' };
}
