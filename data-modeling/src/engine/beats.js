/* beats.js — play a step's diagram as a short sequence of "beats".

   A step used to be one still picture. A beat is one moment of the operation
   the step explains — "read page 7 → miss → fetch from disk → pin" is four
   beats. Each beat focuses part of the diagram (everything else dims), runs a
   few effects (a message flying between nodes, a page sweep, a lock, a crash…)
   and shows a caption; the matching sentence of the narrative lights up.

   Authoring (in a lesson's step data):
     beats: [
       { say: 'The query asks for page 7.', show: ['Executor'], para: 0,
         fx: [{ fly: ['Executor', 'Buffer Pool'], kind: 'read', label: 'get p7' }] },
       { say: 'Not cached: a miss.', show: ['Buffer Pool'], fx: [{ tag: ['Buffer Pool', 'MISS'], tone: 'bad' }] },
     ]

   Targets are named by what the learner sees: an entity card's table name
   ("orders"), a row ("orders.customer_id"), a graph node's name, a chip's or
   caption's text (substring), "#key" for data-key, or "item:2" for the third
   thing on the stage. Steps without authored beats get automatic ones built from their
   "what changed" list (see autoBeats).

   Effects: fly · sweep · pulse · tag · lock · unlock · cross · split · grow · draw,
   plus STATE effects that change the drawing for the rest of the step (and
   are undone/replayed exactly when the learner jumps between beats):
   crash · fill (a ghost slot becomes real) · ghost · relabel [t, 'text'] ·
   tint [t, 'green'|'amber'|'rose'|'lilac'|'blue'|'slate'].
   `fly` takes `side: 'left'|'right'|'up'|'down'` to choose which way it arcs.
   Any effect takes `at: ms` to start later within its beat.
   All SVG/CSS, honour prefers-reduced-motion. */

import { REDUCED } from './motion.js';

const NS = 'http://www.w3.org/2000/svg';
const TINTS = ['green', 'amber', 'rose', 'lilac', 'blue', 'slate'];
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[m]));
const sleep = (ms, alive) => new Promise(r => setTimeout(r, ms)).then(() => alive());
const norm = s => String(s || '').replace(/\s+/g, ' ').trim().toLowerCase();
const strip = html => String(html || '').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ').trim();

/* ── target resolution (Data Modeling vocabulary) ──────────────────────────
   Every scene here is one flat stage (g.sc-stage / ns- / gr- / tm-) whose
   children are the things a learner sees: entity cards, documents, graph
   nodes, timeline spans, chips, bands, captions, connectors. A thing is named
   by its title text (a card's table name, a node's name, a chip's text). Rows
   inside an entity card are targets too: "orders.customer_id" or just
   "customer_id" when it names a row. */
const TITLE_SEL = 'text.sc-ename, text.ns-title, text.tm-title, text.gr-node__name, text.sc-chip__t, text.ns-chipt, text.ns-pillt, '
  + 'text.gr-chip__t, text.tm-chipt, text.tm-pillt, text.sc-band__t, text.ns-bandt, text.gr-band__t, text.tm-bandt, text.tm-spant, '
  + 'text.gr-elabel, text.gr-prop__t, text.gr-term__t, text.ns-binlabel, text.ns-kv-kt, text.tm-stept, text.tm-logt';
const ROW_SEL = 'g.sc-row, g.ns-item';
const stageOf = svg => svg.querySelector('[class$="-stage"]') || svg;
export function things(svg) {
  const st = stageOf(svg);
  return [...st.children].filter(n => n.tagName !== 'defs' && norm(n.textContent));
}
function nameOf(el) {
  if (el.tagName === 'text') return norm(el.textContent);
  const t = el.querySelector(TITLE_SEL);
  return t ? norm(t.textContent).replace(/^:/, '') : '';
}
function rowName(r) {
  const t = r.querySelector('text.sc-rowname, text.ns-itemt, text.ns-key');
  return t ? norm(t.textContent).replace(/:$/, '') : '';
}
export function resolve(svg, spec) {
  if (!svg || spec == null) return [];
  if (Array.isArray(spec)) return [...new Set(spec.flatMap(s => resolve(svg, s)))];
  if (spec instanceof Element) return [spec];
  const s = String(spec).trim();
  if (s.startsWith('#')) return [...svg.querySelectorAll(`[data-key="${CSS.escape(s.slice(1))}"]`)];
  const all = things(svg);
  const m = /^item:(\d+)$/.exec(s);
  if (m) return all[+m[1]] ? [all[+m[1]]] : [];
  const q = norm(s).replace(/^:/, '');
  // card.row
  const dot = q.indexOf('.');
  if (dot > 0) {
    const card = q.slice(0, dot), row = q.slice(dot + 1);
    const rows = all.filter(el => nameOf(el) === card).flatMap(el => [...el.querySelectorAll(ROW_SEL)]).filter(r => rowName(r) === row);
    if (rows.length) return rows;
  }
  let hit = all.filter(el => nameOf(el) === q);
  if (hit.length) return hit;
  const rows = [...stageOf(svg).querySelectorAll(ROW_SEL)].filter(r => rowName(r) === q);
  if (rows.length) return rows;
  hit = all.filter(el => nameOf(el) && nameOf(el).includes(q));
  if (hit.length) return hit;
  return all.filter(el => norm(el.textContent).includes(q));
}

/* the stage child that contains el (what we dim / undim) */
function layerItem(el, svg) {
  const st = stageOf(svg);
  let n = el;
  while (n && n.parentNode && n.parentNode !== st && n.parentNode !== svg) n = n.parentNode;
  return n;
}

/* centre + box of an element in the svg's user units, honouring declutter nudges */
function box(el) {
  let b; try { b = el.getBBox(); } catch { return null; }
  let x = b.x, y = b.y;
  for (let n = el; n && n.tagName && n.tagName.toLowerCase() !== 'svg'; n = n.parentNode) {
    if (n.dataset && n.dataset.nx) { x += +n.dataset.nx; y += +n.dataset.ny; }
    const t = n.transform && n.transform.baseVal && n.transform.baseVal.consolidate && n.transform.baseVal.consolidate();
    if (t) { x += t.matrix.e; y += t.matrix.f; }
  }
  return { x, y, w: b.width, h: b.height, cx: x + b.width / 2, cy: y + b.height / 2 };
}

/* Data Modeling shapes keep their own CSS entrance animation (cards rise,
   edges draw). A class-based effect animation would replace it and, when
   removed, replay it — so one-shot effects run through the Web Animations API
   on the individual `scale`/`translate` properties, which compose with it. */
function bump(el, kind) {
  if (REDUCED || !el.animate) return;
  el.style.transformBox = 'fill-box'; el.style.transformOrigin = 'center';
  if (kind === 'shake') el.animate([{ translate: '0 0' }, { translate: '-4px 0' }, { translate: '4px 0' }, { translate: '-4px 0' }, { translate: '4px 0' }, { translate: '0 0' }], { duration: 550, easing: 'ease' });
  else if (kind === 'flash') el.animate([{ filter: 'none' }, { filter: 'drop-shadow(0 0 12px var(--red)) brightness(1.1)', offset: .25 }, { filter: 'grayscale(1) opacity(.42)' }], { duration: 1000, easing: 'ease' });
  else el.animate([{ scale: '.72' }, { scale: '1' }], { duration: 550, easing: 'cubic-bezier(.2,1.5,.4,1)' });
}

/* ── effects ───────────────────────────────────────────────────────────── */
function fxEl(layer, tag, attrs, cls) {
  const e = document.createElementNS(NS, tag);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  if (cls) e.setAttribute('class', cls);
  layer.appendChild(e);
  return e;
}
function pillSvg(cx, cy, text, tone) {
  const w = Math.max(44, text.length * 7.4 + 22), h = 24;
  return `<g class="fx-tag fx-tag--${tone || 'info'}"><rect x="${cx - w / 2}" y="${cy - h / 2}" width="${w}" height="${h}" rx="12"/>`
    + `<text x="${cx}" y="${cy + 4.3}" text-anchor="middle">${esc(text)}</text></g>`;
}

const FX = {
  /* a token flies from A to B along a gentle arc (a message, a page, a row) */
  async fly(ctx, a) {
    const [from, to] = a.fly; const A = ctx.at(from), B = ctx.at(to);
    if (!A || !B) return;
    const dx = B.cx - A.cx, dy = B.cy - A.cy, dist = Math.hypot(dx, dy) || 1;
    const lift = a.lift != null ? a.lift : Math.min(60, dist * 0.22);
    // arc perpendicular to the flight; by default bow upward, or leftward for
    // near-vertical flights so the token doesn't plough through a column
    let nx = -dy / dist, ny = dx / dist;                 // a unit normal
    const want = a.side || (Math.abs(dy) > Math.abs(dx) * 1.5 ? 'left' : 'up');
    const flip = { up: ny > 0, down: ny < 0, left: nx > 0, right: nx < 0 }[want];
    if (flip) { nx = -nx; ny = -ny; }
    const mx = (A.cx + B.cx) / 2 + nx * lift, my = (A.cy + B.cy) / 2 + ny * lift;
    const path = fxEl(ctx.layer, 'path', { d: `M${A.cx} ${A.cy} Q${mx} ${my} ${B.cx} ${B.cy}` }, 'fx-trail fx-trail--' + (a.kind || 'read'));
    const len = path.getTotalLength();
    path.style.strokeDasharray = `${len}`; path.style.strokeDashoffset = `${len}`;
    const g = document.createElementNS(NS, 'g'); g.setAttribute('class', 'fx-token fx-token--' + (a.kind || 'read'));
    g.innerHTML = `<circle r="${a.size || 7}"/>` + (a.label ? pillSvg(0, -20, a.label, a.tone) : '');
    ctx.layer.appendChild(g);
    const dur = ctx.ms(a.dur || Math.max(650, Math.min(1500, dist * 2.6)));
    if (REDUCED) { g.setAttribute('transform', `translate(${B.cx} ${B.cy})`); path.style.strokeDashoffset = '0'; return; }
    const t0 = performance.now();
    await new Promise(res => {
      const frame = now => {
        if (!ctx.alive()) return res();
        if (ctx.paused()) { ctx.onResume(() => requestAnimationFrame(frame)); return; }
        const p = Math.min(1, (now - t0 - ctx.pausedFor()) / dur), e = p < .5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
        const pt = path.getPointAtLength(len * e);
        g.setAttribute('transform', `translate(${pt.x.toFixed(1)} ${pt.y.toFixed(1)})`);
        path.style.strokeDashoffset = `${len * (1 - e)}`;
        if (p < 1) requestAnimationFrame(frame); else res();
      };
      requestAnimationFrame(frame);
    });
    if (a.stay === false) { g.remove(); path.remove(); }
    // the dot stays where it landed; its label has said its piece and would
    // otherwise sit over the row text it landed on
    else { path.classList.add('is-done'); g.classList.add('is-landed'); g.querySelectorAll('.fx-tag').forEach(t => t.remove()); }
  },
  /* light targets one after another — a page scan, a log replay */
  async sweep(ctx, a) {
    const els = resolve(ctx.svg, a.sweep);
    const each = ctx.ms(a.each || 260);
    for (const el of els) {
      if (!ctx.alive()) return;
      ctx.focus(el); el.classList.add('fx-scan');
      if (!REDUCED) await ctx.wait(each);
      el.classList.remove('fx-scan'); el.classList.add('fx-scanned');
    }
  },
  /* a ring bursts from a target — "this one" */
  async pulse(ctx, a) {
    for (const el of resolve(ctx.svg, a.pulse)) {
      const b = ctx.boxOf(el); if (!b) continue;
      el.classList.add('fx-pulse');
      fxEl(ctx.layer, 'ellipse', { cx: b.cx, cy: b.cy, rx: Math.max(18, b.w / 2), ry: Math.max(12, b.h / 2) }, 'fx-ring' + (a.tone ? ' fx-ring--' + a.tone : ''));
    }
  },
  /* a short pill pops next to a target: "MISS", "dirty", "v2". It goes above
     (or below, with `below`), else wherever is free of labels and in view. */
  async tag(ctx, a) {
    const [t, text] = a.tag;
    const w = Math.max(44, String(text).length * 7.4 + 22), h = 24;
    for (const el of resolve(ctx.svg, t).slice(0, a.all ? 99 : 1)) {
      const b = ctx.boxOf(el); if (!b) continue;
      const above = [b.cx, b.y - 14], below = [b.cx, b.y + b.h + 16];
      const cands = (a.below ? [below, above] : [above, below]).concat([
        [b.x + b.w + w / 2 + 8, b.cy], [b.x - w / 2 - 8, b.cy],
        [b.cx, b.y - 42], [b.cx, b.y + b.h + 44], [b.x + b.w + w / 2 + 8, b.y], [b.x - w / 2 - 8, b.y],
      ]).map(([x, y]) => [x + (a.dx || 0), y + (a.dy || 0)]);
      const [x, y] = ctx.freeSpot(cands, w, h);
      ctx.layer.insertAdjacentHTML('beforeend', pillSvg(x, y, text, a.tone));
    }
  },
  /* a padlock appears on a target (a row/page/key lock or latch) */
  async lock(ctx, a) {
    for (const el of resolve(ctx.svg, a.lock)) {
      const b = ctx.boxOf(el); if (!b) continue;
      const x = b.x + b.w - 6, y = b.y + 4;
      // position on an outer <g>; the pop-in animation owns the inner one's transform
      ctx.layer.insertAdjacentHTML('beforeend', `<g class="fx-badge" transform="translate(${x} ${y})"><g class="fx-lock${a.tone ? ' fx-lock--' + a.tone : ''}">`
        + `<circle r="13"/><svg x="-8" y="-8" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>`
        + (a.label ? `<text x="18" y="4.5">${esc(a.label)}</text>` : '') + `</g></g>`);
    }
  },
  /* an open padlock: a lock or latch is released */
  async unlock(ctx, a) {
    for (const el of resolve(ctx.svg, a.unlock)) {
      const b = ctx.boxOf(el); if (!b) continue;
      const x = b.x + b.w - 6, y = b.y + 4;
      ctx.layer.insertAdjacentHTML('beforeend', `<g class="fx-badge" transform="translate(${x} ${y})"><g class="fx-lock fx-lock--open">`
        + `<circle r="13"/><svg x="-8" y="-8" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 7.6-1.7"/></svg>`
        + (a.label ? `<text x="18" y="4.5">${esc(a.label)}</text>` : '') + `</g></g>`);
    }
  },
  /* strike a target out — rejected, rolled back, invalid */
  async cross(ctx, a) {
    for (const el of resolve(ctx.svg, a.cross)) {
      const b = ctx.boxOf(el); if (!b) continue;
      const p = 4;
      fxEl(ctx.layer, 'path', { d: `M${b.x + p} ${b.y + p} L${b.x + b.w - p} ${b.y + b.h - p} M${b.x + b.w - p} ${b.y + p} L${b.x + p} ${b.y + b.h - p}`, pathLength: 1 }, 'fx-cross');
    }
  },
  /* a node crashes: red flash, then it goes grey */
  async crash(ctx, a) {
    for (const el of resolve(ctx.svg, a.crash)) {
      if (!el.classList.contains('fx-crash')) { el.classList.add('fx-crash'); ctx.undo(() => el.classList.remove('fx-crash')); if (!ctx.quiet) bump(el, 'flash'); }
      if (ctx.quiet) continue;
      const b = ctx.boxOf(el);
      if (b) ctx.layer.insertAdjacentHTML('beforeend', `<g class="fx-badge" transform="translate(${b.cx} ${b.y - 4})"><g class="fx-bolt"><svg x="-11" y="-11" width="22" height="22" viewBox="0 0 24 24" fill="currentColor" stroke="none"><path d="M13 2 4 14h7l-1 8 9-12h-7l1-8Z"/></svg></g></g>`);
    }
  },
  /* a node is full and splits: it shudders and a seam opens down the middle */
  async split(ctx, a) {
    for (const el of resolve(ctx.svg, a.split)) {
      bump(el, 'shake');
      const b = ctx.boxOf(el); if (!b) continue;
      fxEl(ctx.layer, 'path', { d: `M${b.cx} ${b.y - 8} L${b.cx} ${b.y + b.h + 8}`, pathLength: 1 }, 'fx-seam');
    }
  },
  /* a target swells in — something new was created/appended */
  async grow(ctx, a) {
    for (const el of resolve(ctx.svg, a.grow)) bump(el, 'grow');
  },
  /* STATE: a ghost (placeholder) shape becomes real — a slot gets filled */
  async fill(ctx, a) {
    for (const el of resolve(ctx.svg, a.fill)) {
      if (!el.classList.contains('is-ghost')) continue;
      el.classList.remove('is-ghost'); ctx.undo(() => el.classList.add('is-ghost'));
      if (!ctx.quiet) bump(el, 'grow');
    }
  },
  /* STATE: a shape fades to a ghost — evicted, deleted, emptied */
  async ghost(ctx, a) {
    for (const el of resolve(ctx.svg, a.ghost)) {
      if (el.classList.contains('is-ghost')) continue;
      el.classList.add('is-ghost'); ctx.undo(() => el.classList.remove('is-ghost'));
    }
  },
  /* STATE: change what a cube, pill or caption says ("bit 1" → "bit 0", "dirty" → "clean") */
  async relabel(ctx, a) {
    const [t, text] = a.relabel;
    for (const el of resolve(ctx.svg, t).slice(0, 1)) {
      let node = null;
      if (el.tagName === 'text') node = el;
      else node = el.querySelector(TITLE_SEL + ', text.sc-rowname, text.ns-itemt, text.ns-key');
      if (!node) continue;
      const tn = [...node.childNodes].find(n => n.nodeType === 3) || node;
      const before = tn.textContent;
      tn.textContent = text;
      ctx.undo(() => { tn.textContent = before; });
      if (!ctx.quiet) { node.classList.remove('fx-relabel'); void node.getBBox; node.classList.add('fx-relabel'); }
    }
  },
  /* STATE: recolour a card/node/chip with another tone (a row turns stale, a node turns leader) */
  async tint(ctx, a) {
    const [t, mat] = a.tint; if (!TINTS.includes(mat)) return;
    for (const el of resolve(ctx.svg, t)) {
      const cls = 'fx-tint--' + mat;
      if (el.classList.contains(cls)) continue;
      const prev = [...el.classList].filter(c => c.startsWith('fx-tint--'));
      prev.forEach(c => el.classList.remove(c)); el.classList.add('fx-tint', cls);
      ctx.undo(() => { el.classList.remove('fx-tint', cls); prev.forEach(c => el.classList.add(c)); });
      if (!ctx.quiet) bump(el, 'grow');
    }
  },
  /* draw an arrow between two targets (a pointer, a dependency) */
  async draw(ctx, a) {
    const [from, to] = a.draw;
    const ea = resolve(ctx.svg, from)[0], eb = resolve(ctx.svg, to)[0];
    const A = ea && ctx.boxOf(ea), B = eb && ctx.boxOf(eb);
    if (!A || !B) return;
    // run edge to edge: leave each box where the centre-to-centre line exits it
    const exit = (bx, ux, uy) => {
      const tx = ux ? (bx.w / 2) / Math.abs(ux) : Infinity, ty = uy ? (bx.h / 2) / Math.abs(uy) : Infinity;
      return Math.min(tx, ty) * 0.92;
    };
    const dx = B.cx - A.cx, dy = B.cy - A.cy, L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L;
    const ta = exit(A, ux, uy), tb = exit(B, ux, uy);
    if (ta + tb >= L - 8) return;
    const x1 = A.cx + ux * ta, y1 = A.cy + uy * ta, x2 = B.cx - ux * (tb + 4), y2 = B.cy - uy * (tb + 4);
    fxEl(ctx.layer, 'path', { d: `M${x1} ${y1} L${x2} ${y2}`, pathLength: 1, 'marker-end': 'url(#fx-arrowhead)' }, 'fx-arrow' + (a.tone ? ' fx-arrow--' + a.tone : ''));
  },
};
export const FX_NAMES = Object.keys(FX);

/* ── automatic beats for steps nobody has scripted yet ──────────────────── */
const STOP = new Set('the a an of to in on and or is are be by for as at it its into from with one per not no all any each this that than then up out new + - ~ → ↑ ↓ ×'.split(' '));
const words = s => norm(strip(s)).replace(/[^a-z0-9#=<>.\s-]/g, ' ').split(/\s+/).filter(w => w.length > 1 && !STOP.has(w));

function labelledThings(svg) {
  return things(svg).filter(el => nameOf(el) && !isCap(el));
}
function textOf(el) { return nameOf(el) + ' ' + norm(el.textContent); }
const isCap = el => /(^|\s)\w+-cap(\s|$)/.test(el.getAttribute('class') || '');
const cap1 = t => t.charAt(0).toUpperCase() + t.slice(1);
/* a sentence describing one stage thing, for automatic beats */
function describe(el) {
  const T = n => (n ? n.textContent.replace(/\s+/g, ' ').trim() : '');
  const card = el.querySelector('text.sc-ename, text.ns-title, text.tm-title');
  if (card) {
    const rows = [...el.querySelectorAll('g.sc-row text.sc-rowname, g.ns-item text.ns-itemt, text.ns-key')].map(r => T(r).replace(/:$/, '')).filter(Boolean);
    const name = T(card);
    if (!rows.length) return name;
    return `${name}: ${rows.slice(0, 4).join(', ')}${rows.length > 4 ? ` and ${rows.length - 4} more` : ''}`;
  }
  const node = el.querySelector('text.gr-node__name');
  if (node) { const lab = T(el.querySelector('text.gr-node__label')); return lab && lab.toLowerCase() !== T(node).toLowerCase() ? `${T(node)} (${lab})` : T(node); }
  const texts = [...el.querySelectorAll('text')].map(T).filter(Boolean);
  return texts.slice(0, 2).join(' — ');
}
const isMain = el => !!el.querySelector('text.sc-ename, text.ns-title, text.tm-title, text.gr-node__name, text.tm-spant, text.ns-binlabel, text.ns-kv-kt');

export function autoBeats(step, svg) {
  const items = labelledThings(svg);
  const beats = [];
  const changes = (step.changes || []).filter(Boolean);
  if (changes.length) {
    for (const c of changes) {
      const w = new Set(words(c));
      const show = items.filter(el => words(textOf(el)).some(x => w.has(x) || [...w].some(y => y.length > 3 && (x.startsWith(y) || y.startsWith(x)))));
      beats.push({ say: strip(c).replace(/^[+~\-↑↓×]\s*/, ''), show: show.slice(0, 6), mark: c.trim()[0] });
    }
  } else {
    // no change list: walk the diagram's named parts in reading order
    // the main shapes in reading order (rows of the drawing, left to right), then the chips
    const order = (a, b) => { const A = box(a), B = box(b); if (!A || !B) return 0; return Math.abs(A.cy - B.cy) > 40 ? A.cy - B.cy : A.cx - B.cx; };
    const main = items.filter(isMain).sort(order).slice(0, 4);
    const rest = items.filter(el => !isMain(el)).sort(order).slice(0, main.length ? 2 : 4);
    for (const el of [...main, ...rest]) {
      const t = describe(el);
      if (t) beats.push({ say: cap1(t), show: [el] });
    }
  }
  if (step.callout && step.callout.text) beats.push({ say: strip(step.callout.text), show: [], kind: 'callout' });
  // each beat with something to point at gets a pulse so the eye lands there
  beats.forEach(b => { if (b.show && b.show.length) b.fx = [{ pulse: b.show.slice(0, 3) }, ...(b.mark === '+' ? [{ grow: b.show.slice(0, 3) }] : [])]; });
  return beats.filter(b => b.say);
}

/* ── the player ────────────────────────────────────────────────────────── */
export function createBeatPlayer({ svg, beats, speed = 1, paras = [], onChange, autoplay = true }) {
  const layer = document.createElementNS(NS, 'g');
  layer.setAttribute('class', 'fx-layer');
  layer.innerHTML = '<defs><marker id="fx-arrowhead" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--accent)"/></marker></defs>';
  svg.appendChild(layer);
  let pending = false;   // autoplay scheduled, waiting for the entrance animation
  let idx = -1, token = 0, playing = false, paused = false, pausedAt = 0, pausedTotal = 0, resumeQ = [], spd = speed;
  const nBeats = beats.length;

  const journal = [];               // undo functions for STATE effects, in order
  const resetState = () => { while (journal.length) { try { journal.pop()(); } catch {} } };
  const replayState = upto => {      // re-apply STATE effects of beats [0, upto) instantly
    const q = Object.assign(Object.create(ctx), { quiet: true });
    for (let k = 0; k < upto; k++) (beats[k].fx || []).forEach(f => {
      for (const n of ['crash', 'fill', 'ghost', 'relabel', 'tint']) if (f[n]) FX[n](q, f).catch(() => {});
    });
  };
  const ctx = {
    svg, layer, quiet: false,
    undo: fn => journal.push(fn),
    ms: v => v / spd,
    alive: () => true,
    paused: () => paused,
    pausedFor: () => pausedTotal,
    onResume: fn => resumeQ.push(fn),
    at: spec => { const el = resolve(svg, spec)[0]; if (!el) return null; const b = ctx.boxOf(el);
      return b; },
    boxOf: el => box(el),
    /* first candidate centre whose w×h box clears every label and earlier
       tag and sits inside the visible frame; else the first candidate */
    freeSpot(cands, w, h) {
      const vb = svg.viewBox.baseVal;
      const obst = [...svg.querySelectorAll('text, .fx-layer .fx-tag rect, rect[class$="-chip"], rect[class$="-pill"], rect[class$="-card"], circle.gr-node')]
        .filter(n => !n.closest('defs') && !(n.tagName === 'text' && n.closest('.fx-tag')))
        .map(n => box(n)).filter(Boolean);
      const ok = ([x, y]) => {
        const r = { x: x - w / 2, y: y - h / 2, w, h };
        if (vb && vb.width && (r.x < vb.x + 4 || r.y < vb.y + 4 || r.x + r.w > vb.x + vb.width - 4 || r.y + r.h > vb.y + vb.height - 4)) return false;
        return !obst.some(o => r.x < o.x + o.w + 3 && o.x < r.x + r.w + 3 && r.y < o.y + o.h + 3 && o.y < r.y + r.h + 3);
      };
      return cands.find(ok) || cands[0];
    },
    focus: el => { const it = layerItem(el, svg); if (it && it.classList) it.classList.add('is-beat-focus'); },
    wait: ms => new Promise(r => {
      let left = ms, t = performance.now();
      const tick = () => {
        if (paused) { resumeQ.push(() => { t = performance.now(); setTimeout(tick, 16); }); return; }
        const now = performance.now(); left -= now - t; t = now;
        if (left <= 0) r(); else setTimeout(tick, Math.min(left, 60));
      };
      setTimeout(tick, 16);
    }),
  };

  function clearBeat() {
    layer.querySelectorAll('.fx-tag, .fx-ring, .fx-cross, .fx-seam, .fx-arrow, .fx-badge').forEach(n => { if (!n.closest('.fx-keep')) n.remove(); });
    layer.querySelectorAll('.fx-token, .fx-trail').forEach(n => n.remove());
    svg.querySelectorAll('.is-beat-focus, .fx-pulse, .fx-scan, .fx-scanned, .fx-shake, .fx-grow').forEach(n => n.classList.remove('is-beat-focus', 'fx-pulse', 'fx-scan', 'fx-scanned', 'fx-shake', 'fx-grow'));
  }

  async function run(i, myToken) {
    const b = beats[i];
    const alive = () => myToken === token;
    ctx.alive = alive;
    clearBeat();   // a crashed node stays crashed for the rest of the step
    const show = resolve(svg, b.show || []);
    svg.classList.toggle('beat-dim', show.length > 0);
    show.forEach(el => ctx.focus(el));
    // narrative sync
    paras.forEach((p, k) => p.classList.toggle('is-speaking', k === (b.para != null ? b.para : paraFor(i))));
    onChange && onChange(i, b);
    // effects run together; `at: ms` delays one so a beat can be sequenced
    // (the token lands, THEN the result appears)
    const fx = (b.fx || []).map(f => {
      const k = Object.keys(f).find(n => FX[n]);
      if (!k) return null;
      const go = () => alive() ? FX[k](ctx, f).catch(() => {}) : null;
      return f.at && !REDUCED ? ctx.wait(ctx.ms(f.at)).then(go) : go();
    }).filter(Boolean);
    const hold = ctx.ms(b.dur || Math.max(1700, Math.min(4200, 900 + (b.say || '').length * 38)));
    await Promise.all([Promise.all(fx), ctx.wait(REDUCED ? 0 : hold)]);
    return alive();
  }
  function paraFor(i) {
    if (!paras.length) return -1;
    return Math.min(paras.length - 1, Math.floor(i * paras.length / Math.max(1, nBeats)));
  }

  async function loop(from) {
    const my = ++token;
    if (from === 0) resetState();   // a fresh run starts from the drawing as authored
    playing = true;
    for (let i = from; i < nBeats; i++) {
      idx = i;
      const ok = await run(i, my);
      if (!ok) return;
      if (!playing) return;
    }
    if (my !== token) return;
    playing = false; idx = nBeats;   // finished: Play now starts over
    finish();
  }
  function finish() {
    clearBeat();
    svg.classList.remove('beat-dim');
    svg.querySelectorAll('.is-beat-focus').forEach(n => n.classList.remove('is-beat-focus'));
    paras.forEach(p => p.classList.remove('is-speaking'));
    onChange && onChange(nBeats, null);
  }

  const api = {
    get index() { return idx; }, get count() { return nBeats; }, get playing() { return pending || (playing && !paused); },
    play() {
      if (paused) { paused = false; pausedTotal += performance.now() - pausedAt; const q = resumeQ; resumeQ = []; q.forEach(f => f()); onChange && onChange(idx, beats[idx]); return; }
      loop(idx >= nBeats || idx < 0 ? 0 : idx);
    },
    pause() { if (!playing || paused) return; paused = true; pausedAt = performance.now(); onChange && onChange(idx, beats[idx]); },
    toggle() { (playing && !paused) ? api.pause() : api.play(); },
    goto(i) {
      pending = false;
      i = Math.max(0, Math.min(nBeats - 1, i));
      // jumping around: rebuild exactly the state the earlier beats left behind
      resetState(); replayState(i);
      paused = false; resumeQ = []; playing = false; token++;
      idx = i; const my = ++token; ctx.alive = () => my === token;
      run(i, my);   // show this beat, then hold (manual stepping)
    },
    next() { if (idx >= nBeats - 1) { token++; playing = false; paused = false; idx = nBeats; finish(); return; } api.goto(idx + 1); },
    prev() { api.goto(Math.max(0, idx - 1)); },
    restart() { paused = false; resumeQ = []; idx = -1; resetState(); loop(0); },
    setSpeed(s) { spd = s; },
    destroy() { pending = false; token++; playing = false; paused = false; resumeQ = []; clearBeat(); resetState(); layer.remove(); },
  };
  if (nBeats) {
    // wait for the scene's own entrance (cards rise, edges draw) to land
    let end = 0;
    svg.getAnimations({ subtree: true }).forEach(an => { try { const t = an.effect.getComputedTiming(); if (isFinite(t.endTime)) end = Math.max(end, t.endTime); } catch {} });
    const settle = REDUCED ? 0 : Math.min(1800, Math.max(500, end + 150));
    const my = token;
    pending = autoplay && !REDUCED;
    setTimeout(() => {
      pending = false;
      if (my !== token) return;   // destroyed / navigated before we began
      svg.querySelectorAll('.is-enter').forEach(n => { n.classList.remove('is-enter'); n.style.animationDelay = ''; });
      if (autoplay && !REDUCED) loop(0); else api.goto(0);
    }, settle);
  }
  return api;
}
