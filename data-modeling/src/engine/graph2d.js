/* graph2d.js — the Graph & Semantic-model visual vocabulary.

   Relational modeling hides relationships inside foreign-key columns; graph
   modeling makes them FIRST-CLASS — typed, directed, property-bearing edges you
   TRAVERSE rather than join. So this engine draws a real 2-D network: circular
   nodes (vertices) with type labels, directed labelled edges, property boxes, RDF
   triples, and — the hero — a TRAVERSAL that walks the graph hop by hop.

   Motion is CSS, keyed off a fresh mount each step:
     • nodes POP / settle in like dropped pins
     • edges DRAW themselves from source to target, arrowhead landing last
     • a TRAVERSAL pulse travels ALONG a path, lighting each node as it passes
     • duplicate nodes MERGE / pull together (entity resolution)

   Everything returns plain SVG strings the scene assembles. viewBox 0 0 1040 600.
   Colors come from the shared theme tokens, so light/dark just work. The shell
   contract (assemble → { svg, layer, rail, flows, note }) matches schema2d /
   nosql2d, so these scenes drop into the same course shell. */

import { icon } from './icons.js';

export const VW = 1040, VH = 600;
export const esc = (s) => String(s == null ? '' : s).replace(/[&<>]/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[m]));

const TONE = { slate: '--ink-2', accent: '--accent', amber: '--amber', green: '--green', violet: '--violet', rose: '--red' };
const toneVar = (t) => TONE[t] || TONE.accent;

/* ── defs: dot grid, glow, arrowheads, and all animation CSS ──────────────────── */
export function graphDefs() {
  return `<defs>
    <pattern id="gr-dots" width="26" height="26" patternUnits="userSpaceOnUse">
      <circle cx="1.5" cy="1.5" r="1.5" class="gr-dot"/>
    </pattern>
    <filter id="gr-shadow" x="-40%" y="-40%" width="180%" height="180%">
      <feDropShadow dx="0" dy="4" stdDeviation="6" flood-color="var(--shadow, rgba(16,24,40,.16))" flood-opacity="1"/>
    </filter>
    <filter id="gr-glow" x="-70%" y="-70%" width="240%" height="240%">
      <feDropShadow dx="0" dy="0" stdDeviation="7" flood-color="var(--accent, #1f9d72)" flood-opacity="0.85"/>
    </filter>
    <marker id="gr-arrow" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="7.5" markerHeight="7.5" orient="auto-start-reverse">
      <path d="M1 1 L9 5 L1 9" class="gr-arrowhead"/>
    </marker>
    <marker id="gr-arrow-hot" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse">
      <path d="M1 1 L9 5 L1 9" class="gr-arrowhead gr-arrowhead--hot"/>
    </marker>
    <style>
      .gr-dot { fill: var(--line-2, #d6dae1); opacity: .5; }
      .gr-node { stroke-width: 2.2; }
      .gr-node__label { font: 700 12.5px var(--sans, system-ui); }
      .gr-node__name { fill: var(--ink, #15202b); font: 600 13px var(--sans, system-ui); }
      .gr-node__sub { fill: var(--ink-2, #6b7682); font: 500 11px var(--sans, system-ui); }
      .gr-edge { fill: none; stroke: var(--ink-2, #8a94a0); stroke-width: 2; }
      .gr-edge--hot { stroke: var(--accent, #1f9d72); stroke-width: 3; }
      .gr-edge--ghost { stroke-dasharray: 5 5; }
      .gr-arrowhead { fill: none; stroke: var(--ink-2, #8a94a0); stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
      .gr-arrowhead--hot { stroke: var(--accent, #1f9d72); }
      .gr-elabel { fill: var(--ink-2, #55606b); font: 600 11px var(--mono, ui-monospace); }
      .gr-elabel__bg { fill: var(--surface, #fff); opacity: .92; }
      .gr-path { fill: none; stroke: var(--accent, #1f9d72); stroke-width: 7; stroke-linecap: round; stroke-linejoin: round; opacity: .32; }
      .gr-travel { fill: var(--accent, #1f9d72); filter: url(#gr-glow); }
      .gr-prop { fill: var(--surface, #fff); stroke: var(--line, #e3e6ea); stroke-width: 1.1; }
      .gr-prop__k { fill: var(--ink, #15202b); font: 600 11.5px var(--mono, ui-monospace); }
      .gr-prop__v { fill: var(--accent, #1f9d72); font: 500 11.5px var(--mono, ui-monospace); }
      .gr-prop__t { fill: var(--ink-2, #6b7682); font: 700 10px var(--sans, system-ui); letter-spacing: .05em; text-transform: uppercase; }
      .gr-term { fill: var(--surface, #fff); stroke: var(--line, #e3e6ea); stroke-width: 1.3; }
      .gr-term__t { fill: var(--ink, #15202b); font: 600 12.5px var(--mono, ui-monospace); }
      .gr-chip { fill: var(--surface, #fff); stroke: var(--line, #e3e6ea); stroke-width: 1.2; }
      .gr-chip__t { fill: var(--ink, #15202b); font: 700 12px var(--sans, system-ui); }
      .gr-cap { fill: var(--ink-2, #6b7682); font: 500 13px var(--sans, system-ui); }
      .gr-band { fill: color-mix(in srgb, var(--accent) 4%, var(--surface)); stroke: var(--line, #e3e6ea); stroke-width: 1.2; stroke-dasharray: 2 5; }
      .gr-band__t { fill: var(--ink, #15202b); font: 700 13px var(--sans, system-ui); letter-spacing: .04em; text-transform: uppercase; }
      .gr-band__s { fill: var(--ink-2, #6b7682); font: 500 12px var(--sans, system-ui); }

      .gr-pop   { opacity: 0; transform-box: fill-box; transform-origin: center; animation: gr-pop .36s cubic-bezier(.2,1.5,.5,1) forwards; }
      .gr-fade  { opacity: 0; animation: gr-fade .36s ease forwards; }
      .gr-drawn { stroke-dasharray: 2000; stroke-dashoffset: 2000; animation: gr-draw .5s ease forwards; }
      .gr-pulse { animation: gr-pulse 1.4s ease-in-out infinite; }
      .gr-travel-dot { opacity: 0; animation: gr-travel-move 1.8s cubic-bezier(.4,.1,.5,1) forwards; }
      .gr-merge-l { animation: gr-merge-l 1.4s cubic-bezier(.5,.1,.4,1) forwards; }
      .gr-merge-r { animation: gr-merge-r 1.4s cubic-bezier(.5,.1,.4,1) forwards; }
      @keyframes gr-pop { 0% { opacity: 0; transform: scale(.4); } 100% { opacity: 1; transform: scale(1); } }
      @keyframes gr-fade { to { opacity: 1; } }
      @keyframes gr-draw { to { stroke-dashoffset: 0; } }
      @keyframes gr-pulse { 0%,100% { filter: none; } 50% { filter: url(#gr-glow); } }
      @keyframes gr-travel-move { 0% { opacity: 0; offset-distance: 0%; } 10% { opacity: 1; } 90% { opacity: 1; } 100% { opacity: 0; offset-distance: 100%; } }
      @keyframes gr-merge-l { 0% { opacity:.5; } 70%,100% { transform: translateX(var(--mdx,60px)); opacity:.15; } }
      @keyframes gr-merge-r { 0% { opacity:.5; } 70%,100% { transform: translateX(calc(-1 * var(--mdx,60px))); opacity:.15; } }
      @media (prefers-reduced-motion: reduce) {
        .gr-pop, .gr-fade { animation: none; opacity: 1; transform: none; }
        .gr-drawn { animation: none; stroke-dashoffset: 0; }
        .gr-pulse, .gr-travel-dot, .gr-merge-l, .gr-merge-r { animation: none; }
      }
    </style>
  </defs>`;
}

export function canvas() {
  return `<rect x="0" y="0" width="${VW}" height="${VH}" fill="url(#gr-dots)"/>`;
}

function glyph(name, x, y, size, varName) {
  const raw = icon(name) || '';
  return raw.replace('<svg', `<svg x="${x}" y="${y}" width="${size}" height="${size}" style="color:var(${varName})"`);
}

/* ── a NODE (vertex): a tone-tinted circle with a :Type label and a name ───────
   node(cx, cy, { label, name, sub, tone, r, delay, hot, icon })
   label = the node type shown inside the circle (e.g. 'Person'); name = caption
   under the circle; sub = a smaller second caption line. hot → accent ring + glow.
   returns { svg, cx, cy, r, top, bottom, left, right } (cx/cy/r let edge() trim). */
export function node(cx, cy, opts = {}) {
  const r = opts.r || 36;
  const tv = toneVar(opts.tone);
  const delay = opts.delay || 0;
  let s = `<g class="gr-pop" style="animation-delay:${delay}s">`;
  const ring = opts.hot ? 'var(--accent)' : `var(${tv})`;
  s += `<circle class="gr-node${opts.hot ? ' gr-pulse' : ''}" cx="${cx}" cy="${cy}" r="${r}" fill="color-mix(in srgb, var(${tv}) 16%, var(--surface))" stroke="${ring}" filter="url(#gr-shadow)"/>`;
  if (opts.icon) s += glyph(opts.icon, cx - 9, cy - 20, 18, tv);
  if (opts.label) s += `<text class="gr-node__label" x="${cx}" y="${cy + (opts.icon ? 14 : 4)}" text-anchor="middle" style="fill:var(${tv})">${esc(opts.label)}</text>`;
  if (opts.name) s += `<text class="gr-node__name" x="${cx}" y="${cy + r + 18}" text-anchor="middle">${esc(opts.name)}</text>`;
  if (opts.sub) s += `<text class="gr-node__sub" x="${cx}" y="${cy + r + 33}" text-anchor="middle">${esc(opts.sub)}</text>`;
  s += `</g>`;
  return { svg: s, cx, cy, r, top: cy - r, bottom: cy + r, left: cx - r, right: cx + r };
}

/* ── a directed, labelled EDGE (relationship) between two nodes ────────────────
   edge(a, b, { label, tone, delay, curve, dashed, hot })
   a, b = node anchors { cx, cy, r }. The line is trimmed to each circle's rim,
   draws itself, and lands an arrowhead at b. curve bows the line (px perpendicular
   offset) — use for reciprocal edges or to avoid overlaps. returns { svg, mid }. */
export function edge(a, b, opts = {}) {
  const acx = a.cx ?? a.x, acy = a.cy ?? a.y, bcx = b.cx ?? b.x, bcy = b.cy ?? b.y;
  const dx = bcx - acx, dy = bcy - acy;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len, uy = dy / len;
  const ra = (a.r || 36), rb = (b.r || 36);
  const sx = acx + ux * ra, sy = acy + uy * ra;
  const ex = bcx - ux * (rb + 3), ey = bcy - uy * (rb + 3);
  const curve = opts.curve || 0;
  const mx = (sx + ex) / 2, my = (sy + ey) / 2;
  const px = -uy, py = ux;                 // unit perpendicular
  const cxp = mx + px * curve, cyp = my + py * curve;
  const d = curve ? `M${sx} ${sy} Q${cxp} ${cyp} ${ex} ${ey}` : `M${sx} ${sy} L${ex} ${ey}`;
  const delay = opts.delay || 0;
  const cls = `gr-edge gr-drawn${opts.hot ? ' gr-edge--hot' : ''}${opts.dashed ? ' gr-edge--ghost' : ''}`;
  const marker = opts.hot ? 'gr-arrow-hot' : 'gr-arrow';
  let s = `<path class="${cls}" d="${d}" marker-end="url(#${marker})" style="animation-delay:${delay}s"/>`;
  // label at the (possibly bowed) midpoint
  const lx = curve ? (0.25 * sx + 0.5 * cxp + 0.25 * ex) : mx;
  const ly = curve ? (0.25 * sy + 0.5 * cyp + 0.25 * ey) : my;
  if (opts.label) {
    const w = esc(opts.label).length * 6.6 + 14;
    s += `<g class="gr-fade" style="animation-delay:${(delay + 0.22)}s">`;
    s += `<rect class="gr-elabel__bg" x="${lx - w / 2}" y="${ly - 9}" width="${w}" height="18" rx="5"/>`;
    s += `<text class="gr-elabel" x="${lx}" y="${ly + 4}" text-anchor="middle">${esc(opts.label)}</text>`;
    s += `</g>`;
  }
  return { svg: s, mid: { x: lx, y: ly } };
}

/* ── a TRAVERSAL: a glowing route that walks the graph, with a traveling pulse ──
   traversal(points, { delay, label })  points = [{cx,cy}, …] node centers in walk
   order. Draws a thick translucent accent route (progressively) plus a glowing dot
   that travels its full length via offset-path. Pulse the visited nodes by passing
   them hot:true. returns { svg, d }. */
export function traversal(points, opts = {}) {
  if (!points || points.length < 2) return { svg: '', d: '' };
  const px = (p) => p.cx ?? p.x, py = (p) => p.cy ?? p.y;
  let d = `M${px(points[0])} ${py(points[0])}`;
  for (let i = 1; i < points.length; i++) d += ` L${px(points[i])} ${py(points[i])}`;
  const delay = opts.delay || 0;
  let s = `<path class="gr-path gr-drawn" d="${d}" style="animation-delay:${delay}s"/>`;
  // a glowing dot traveling the whole path
  s += `<circle class="gr-travel-dot" r="6" cx="0" cy="0" fill="var(--accent)" style="offset-path:path('${d}');animation-delay:${(delay + 0.12)}s"/>`;
  if (opts.label) {
    const p0 = points[0], p1 = points[1];
    const lx = (p0.cx + p1.cx) / 2, ly = (p0.cy + p1.cy) / 2 - 22;
    s += chip(lx, ly, opts.label, { icon: 'target', iconVar: '--accent', delay: delay + 0.3 });
  }
  return { svg: s, d };
}

/* ── a PROPERTY box: a small {key: value} card for a node's / edge's properties ─
   propBox(x, y, { title, rows:[{k,v}], tone, w, delay }) returns { svg, w, h, … } */
export function propBox(x, y, opts = {}) {
  const rows = opts.rows || [];
  const HEAD = opts.title ? 20 : 6, ROW = 20, PAD = 8;
  const w = opts.w || 170;
  const h = HEAD + PAD + rows.length * ROW + PAD - 4;
  const delay = opts.delay || 0;
  const tv = toneVar(opts.tone);
  let s = `<g class="gr-fade" style="animation-delay:${delay}s">`;
  s += `<rect class="gr-prop" x="${x}" y="${y}" width="${w}" height="${h}" rx="9" filter="url(#gr-shadow)"/>`;
  if (opts.title) s += `<text class="gr-prop__t" x="${x + 11}" y="${y + 15}" style="fill:var(${tv})">${esc(opts.title)}</text>`;
  rows.forEach((r, i) => {
    const ry = y + HEAD + PAD + i * ROW + 4;
    s += `<text class="gr-prop__k" x="${x + 11}" y="${ry}">${esc(r.k)}:</text>`;
    s += `<text class="gr-prop__v" x="${x + w - 11}" y="${ry}" text-anchor="end">${esc(r.v)}</text>`;
  });
  s += `</g>`;
  return { svg: s, x, y, w, h, left: x, right: x + w, top: y, bottom: y + h, cx: x + w / 2, cy: y + h / 2 };
}

/* ── a TERM box: a rounded box for an RDF literal / IRI term ───────────────────
   termBox(cx, cy, text, { tone, w, delay, literal }) returns anchors like a node. */
export function termBox(cx, cy, text, opts = {}) {
  const w = opts.w || Math.max(80, esc(text).length * 8 + 24), h = 34;
  const x = cx - w / 2, y = cy - h / 2;
  const tv = toneVar(opts.tone);
  const delay = opts.delay || 0;
  const rx = opts.literal ? 6 : 17;    // literals square-ish, resources rounded
  let s = `<g class="gr-pop" style="animation-delay:${delay}s">`;
  s += `<rect class="gr-term" x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" filter="url(#gr-shadow)" style="stroke:color-mix(in srgb, var(${tv}) 45%, var(--line))"/>`;
  s += `<text class="gr-term__t" x="${cx}" y="${cy + 4.5}" text-anchor="middle">${esc(text)}</text>`;
  s += `</g>`;
  // approximate as a node anchor so edge() can connect to its rim
  return { svg: s, cx, cy, r: w / 2, w, h, top: y, bottom: y + h, left: x, right: x + w };
}

/* ── shared helpers (chip / band / caption) — same look as the sibling engines ── */
export function chip(cx, cy, text, opts = {}) {
  const padX = 11, iconW = opts.icon ? 18 : 0;
  const w = opts.w || Math.max(44, text.length * 7.2 + iconW + padX * 2);
  const h = 26, x = cx - w / 2, y = cy - h / 2;
  const delay = opts.delay || 0;
  let s = `<g class="gr-pop" style="animation-delay:${delay}s">`;
  s += `<rect class="gr-chip" x="${x}" y="${y}" width="${w}" height="${h}" rx="13" filter="url(#gr-shadow)"/>`;
  if (opts.icon) s += glyph(opts.icon, x + padX, cy - 8, 16, opts.iconVar || '--accent');
  s += `<text class="gr-chip__t" x="${x + padX + iconW}" y="${cy + 4.5}">${esc(text)}</text>`;
  s += `</g>`;
  return s;
}
export function band(x, y, w, h, label, opts = {}) {
  const delay = opts.delay || 0;
  let s = `<g class="gr-fade" style="animation-delay:${delay}s">`;
  s += `<rect class="gr-band" x="${x}" y="${y}" width="${w}" height="${h}" rx="14"/>`;
  s += `<text class="gr-band__t" x="${x + 18}" y="${y + 24}">${esc(label)}</text>`;
  if (opts.sub) s += `<text class="gr-band__s" x="${x + 18}" y="${y + 42}">${esc(opts.sub)}</text>`;
  s += `</g>`;
  return s;
}
export function caption(cx, y, text, opts = {}) {
  const delay = opts.delay || 0;
  return `<text class="gr-cap gr-fade" x="${cx}" y="${y}" text-anchor="middle" style="animation-delay:${delay}s">${esc(text)}</text>`;
}

/* assemble the final SVG. Edges first, then the traversal route, then nodes on top,
   so nodes sit above the lines. The scene passes body already in that order; this
   just wraps it. Returns { svg, layer, rail, flows, note }. */
export function assemble({ slug, aria, body, note }) {
  const svgStr = `
  <svg class="scene scene--${slug}" viewBox="0 0 ${VW} ${VH}" preserveAspectRatio="xMidYMin meet" role="img" aria-label="${esc(aria || '')}">
    ${graphDefs()}
    ${canvas()}
    <g class="gr-stage">${body}</g>
    <g class="flow-layer"></g>
  </svg>`;
  const wrap = document.createElement('div');
  wrap.innerHTML = svgStr;
  const svg = wrap.querySelector('svg');
  return { svg, layer: svg.querySelector('.flow-layer'), rail: () => null, flows: [], note: note || '' };
}
