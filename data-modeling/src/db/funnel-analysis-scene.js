/* funnel-analysis-scene.js — the "Funnel Analysis" scene, on the flat schema
   CANVAS (engine/schema2d.js).

   Hero visuals: funnels drawn as narrowing centred bands; the per-user
   "first time at each step" grid (which is also the accumulating-snapshot
   table); timelines of one user's events for ordering and window rules.

   One consistent story, Monday 2 March 2026, funnel view → add_to_cart →
   checkout → purchase with a 7-day window from the first view:
     u1 view 10:00, search 10:01, add_to_cart 10:02, checkout 10:05, purchase 10:06
     u2 view 11:00, add_to_cart 11:04
     u3 purchase 09:00 (reorder link), view 12:00
     u4 view 13:00, add_to_cart 13:01, checkout 13:03, purchase 11 Mar 08:00
   Ordered + windowed: 4 → 3 → 2 → 1 (25%). Naive counts: 4 / 3 / 2 / 3.

   Views: 'events', 'naive', 'ordered', 'sql', 'ordering', 'snapshot',
   'numbers', 'myth', 'recap'. Unknown views fall through to 'recap'. */

import { tableCard, connector, chip, caption, assemble, esc, VW } from '../engine/schema2d.js';

const SLUG = 'funnel-analysis';
const STEPS = ['view', 'add_to_cart', 'checkout', 'purchase'];

/* a keyed cell: tinted rounded rect + centred label */
function cell(x, y, w, h, text, o = {}) {
  const fill = o.tone ? `color-mix(in srgb, var(${o.tone}) ${o.pct || 20}%, var(--surface))` : 'var(--surface)';
  const stroke = o.tone ? `color-mix(in srgb, var(${o.tone}) 45%, var(--line))` : 'var(--line-2, #c4cad2)';
  let s = `<g class="sc-pop"${o.key ? ` data-key="${o.key}"` : ''} style="animation-delay:${(o.delay || 0).toFixed(2)}s">`;
  s += `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="8" fill="${o.dashed ? 'none' : fill}" stroke="${stroke}" stroke-width="1.2"${o.dashed ? ' stroke-dasharray="4 4"' : ''}/>`;
  if (text) s += `<text class="sc-chip__t" x="${x + w / 2}" y="${y + h / 2 + 4.5}" text-anchor="middle">${esc(text)}</text>`;
  return s + `</g>`;
}
function label(x, y, text, o = {}) {
  const fill = o.strong ? 'var(--ink, #15202b)' : 'var(--ink-2, #6b7682)';
  const font = o.strong ? '700 13px var(--sans, system-ui)' : '600 12px var(--sans, system-ui)';
  return `<text class="sc-fade"${o.key ? ` data-key="${o.key}"` : ''} x="${x}" y="${y}" text-anchor="${o.anchor || 'middle'}" style="animation-delay:${(o.delay || 0).toFixed(2)}s;fill:${fill};font:${font}">${esc(text)}</text>`;
}

/* a funnel as centred narrowing bands. steps: [{ name, n, text, tone? , note? }] */
function funnel(steps, o = {}) {
  const cx = o.cx || 500, maxW = o.maxW || 420, y0 = o.y0 || 110, h = o.h || 50, gap = o.gap || 16;
  const max = o.max || Math.max(...steps.map(s => s.n));
  let s = '';
  steps.forEach((st, i) => {
    const w = Math.max(70, (st.n / max) * maxW), y = y0 + i * (h + gap);
    s += label(cx - maxW / 2 - 18, y + h / 2 + 5, st.name, { anchor: 'end', strong: true, key: `fl-${i}`, delay: 0.1 + i * 0.1 });
    s += cell(cx - w / 2, y, w, h, st.text, { tone: st.tone || '--accent', pct: 30 - i * 4, key: `f-${i}`, delay: 0.2 + i * 0.12 });
    if (st.note) s += label(cx + maxW / 2 + 18, y + h / 2 + 5, st.note, { anchor: 'start', key: `fn-${i}`, delay: 0.6 + i * 0.12 });
  });
  return s;
}

/* the per-user step grid (also the accumulating snapshot). */
const GRID = [
  { u: 'u1', c: ['10:00', '10:02', '10:05', '10:06'] },
  { u: 'u2', c: ['11:00', '11:04', '', ''] },
  { u: 'u3', c: ['12:00', '', '', '09:00 · before view'] },
  { u: 'u4', c: ['13:00', '13:01', '13:03', '11 Mar · too late'] },
];
const COLS = ['viewed_at', 'carted_at', 'checkout_at', 'purchased_at'];
function grid(o = {}) {
  const x0 = o.x0 || 130, uw = o.uw || 70, cw = o.cw || 180, g = 8, y0 = o.y0 || 130, h = 42, rg = 8;
  let s = '';
  COLS.forEach((c, k) => { s += label(x0 + uw + g + k * (cw + g) + cw / 2, y0 - 14, c, { strong: true, key: `h-${k}`, delay: 0.1 + k * 0.05 }); });
  GRID.forEach((r, i) => {
    const y = y0 + i * (h + rg);
    s += label(x0 + uw / 2, y + h / 2 + 5, r.u, { strong: true, key: `u-${r.u}`, delay: 0.2 + i * 0.06 });
    r.c.forEach((v, k) => {
      const x = x0 + uw + g + k * (cw + g);
      const bad = v.includes('before') || v.includes('late');
      if (bad) s += cell(x, y, cw, h, v, { tone: '--red', pct: 12, key: `g-${r.u}-${k}`, delay: 0.4 + (i + k) * 0.05 });
      else if (v) s += cell(x, y, cw, h, v, { tone: '--accent', pct: 20, key: `g-${r.u}-${k}`, delay: 0.4 + (i + k) * 0.05 });
      else s += cell(x, y, cw, h, 'NULL', { dashed: true, key: `g-${r.u}-${k}`, delay: 0.4 + (i + k) * 0.05 });
    });
  });
  if (o.counts) {
    const y = y0 + GRID.length * (h + rg) + 6;
    s += label(x0 + uw / 2, y + h / 2 + 5, 'count', { strong: true, delay: 1.0 });
    [4, 3, 2, 1].forEach((n, k) => { s += cell(x0 + uw + g + k * (cw + g), y, cw, h, `${n} user${n > 1 ? 's' : ''}`, { tone: '--violet', pct: 18, key: `n-${k}`, delay: 1.1 + k * 0.08 }); });
  }
  return s;
}

/* one user's events on a line: evs [{ t: name, at: label, x }] */
function timeline(y, user, evs, keyPrefix, delay = 0) {
  let s = label(110, y + 5, user, { strong: true, key: `${keyPrefix}-user`, delay });
  const xs = evs.map(e => e.x);
  s += `<g class="sc-fade" style="animation-delay:${delay}s"><line class="sc-div" x1="${Math.min(...xs) - 30}" y1="${y}" x2="${Math.max(...xs) + 30}" y2="${y}" stroke-width="2"/></g>`;
  evs.forEach((e, i) => {
    const tone = e.tone || '--accent';
    s += `<g class="sc-pop" data-key="${keyPrefix}-${e.k}" style="animation-delay:${(delay + 0.2 + i * 0.1).toFixed(2)}s">`
      + `<circle cx="${e.x}" cy="${y}" r="9" fill="var(${tone})"/>`
      + `<text class="sc-chip__t" x="${e.x}" y="${y - 18}" text-anchor="middle">${esc(e.t)}</text>`
      + `<text x="${e.x}" y="${y + 28}" text-anchor="middle" style="fill:var(--ink);font:500 12px var(--mono, ui-monospace)">${esc(e.at)}</text></g>`;
  });
  return s;
}

export function renderFunnelAnalysisScene(snap) {
  const view = snap.view || 'recap';
  let body = '';
  const done = (aria) => assemble({ slug: SLUG, aria, body, note: snap.note });

  /* ── events: the raw log and the funnel definition ─────────────────────── */
  if (view === 'events') {
    const ev = tableCard(50, 40, { name: 'events', icon: 'listOrdered', tone: 'accent', w: 320, delay: 0,
      cols: [
        { name: 'u1 · view', type: '2 Mar 10:00' },
        { name: 'u1 · search', type: '10:01' },
        { name: 'u1 · add_to_cart', type: '10:02' },
        { name: 'u1 · checkout', type: '10:05' },
        { name: 'u1 · purchase', type: '10:06' },
        { name: 'u2 · view', type: '2 Mar 11:00' },
        { name: 'u2 · add_to_cart', type: '11:04' },
        { name: 'u3 · purchase', type: '2 Mar 09:00' },
        { name: 'u3 · view', type: '12:00' },
        { name: 'u4 · view', type: '2 Mar 13:00' },
        { name: 'u4 · add_to_cart', type: '13:01' },
        { name: 'u4 · checkout', type: '13:03' },
        { name: 'u4 · purchase', type: '11 Mar 08:00' },
      ] });
    body += ev.svg;
    STEPS.forEach((st, i) => {
      body += cell(600, 80 + i * 86, 260, 50, `step ${i + 1} · ${st}`, { tone: '--violet', pct: 16 + i * 3, key: `s-${i}`, delay: 0.5 + i * 0.12 });
      if (i < 3) body += `<g class="sc-fade" style="animation-delay:${(0.7 + i * 0.12).toFixed(2)}s"><path d="M730 ${136 + i * 86} V${160 + i * 86}" stroke="var(--violet)" stroke-width="2.4" stroke-linecap="round"/></g>`;
    });
    body += chip(730, 450, 'window: 7 days from first view', { icon: 'clock', iconVar: '--amber', w: 290, delay: 1.1 });
    body += chip(730, 496, 'unit: user', { icon: 'app', iconVar: '--accent', w: 130, delay: 1.2 });
    body += caption(VW / 2, 586, 'A funnel is an ordered list of steps, a unit (user or session) and a window — applied to a plain event log.', { delay: 1.4 });
    return done('The raw event log and a four-step funnel definition');
  }

  /* ── naive: independent distinct counts per event ──────────────────────── */
  if (view === 'naive') {
    body += funnel([
      { name: 'view', n: 4, text: '4 users' },
      { name: 'add_to_cart', n: 3, text: '3 users' },
      { name: 'checkout', n: 2, text: '2 users' },
      { name: 'purchase', n: 3, text: '3 users', tone: '--red' },
    ], { y0: 90 });
    body += chip(300, 400, 'u3 bought before viewing', { icon: 'alert', iconVar: '--red', w: 240, delay: 1.2 });
    body += chip(700, 400, 'u4 bought 9 days later', { icon: 'alert', iconVar: '--red', w: 220, delay: 1.3 });
    body += chip(500, 456, 'COUNT(DISTINCT user_id) per event, independently', { icon: 'search', iconVar: '--ink-2', w: 400, delay: 1.5 });
    body += caption(VW / 2, 540, 'Counting each event on its own ignores order and timing: more purchasers than checkouts.', { delay: 1.7 });
    return done('A broken funnel from independent event counts');
  }

  /* ── ordered: first time at each step, after the previous one ──────────── */
  if (view === 'ordered') {
    body += grid({ counts: true });
    body += caption(VW / 2, 450, 'Each cell is the user’s first time at the step, after the previous step and within 7 days of the first view.', { delay: 1.5 });
    body += chip(VW / 2, 500, 'NULL = never reached that step (in order, in time)', { icon: 'check', iconVar: '--green', w: 400, delay: 1.6 });
    return done('Per-user first timestamp at each funnel step');
  }

  /* ── sql: chained MIN(ts) per step ─────────────────────────────────────── */
  if (view === 'sql') {
    const cards = [
      { n: 'first_view', r: [['MIN(ts)', 'viewed_at'], ['event = view', '']] },
      { n: 'first_cart', r: [['MIN(ts)', 'carted_at'], ['ts > viewed_at', ''], ['ts ≤ view + 7d', '']] },
      { n: 'first_checkout', r: [['MIN(ts)', 'checkout_at'], ['ts > carted_at', ''], ['ts ≤ view + 7d', '']] },
      { n: 'first_purchase', r: [['MIN(ts)', 'purchased_at'], ['ts > checkout_at', ''], ['ts ≤ view + 7d', '']] },
    ];
    const made = cards.map((c, i) => tableCard(28 + i * 250, 150, { name: c.n, icon: 'search', tone: i === 0 ? 'accent' : 'violet', w: 232, delay: i * 0.15,
      cols: c.r.map(([a, b], k) => ({ name: a, type: b, hot: k === 1 && i > 0 })) }));
    made.forEach(m => { body += m.svg; });
    for (let i = 0; i < 3; i++) body += connector({ x: made[i].right, y: made[i].rowCy(0), side: 'right' }, { x: made[i + 1].left, y: made[i + 1].rowCy(0), side: 'left' }, { delay: 0.6 + i * 0.1 }).svg;
    [4, 3, 2, 1].forEach((n, i) => { body += chip(made[i].cx, 350, `COUNT(${COLS[i]}) = ${n}`, { icon: 'grid', iconVar: '--violet', w: 220, delay: 1.0 + i * 0.1 }); });
    body += chip(VW / 2, 100, 'each step: LEFT JOIN events, same user, after the previous step', { icon: 'merge', iconVar: '--accent', w: 500, delay: 0.9 });
    body += chip(VW / 2, 420, 'one row per user → conditional COUNTs → 4 · 3 · 2 · 1', { icon: 'target', iconVar: '--green', w: 450, delay: 1.4 });
    body += caption(VW / 2, 490, 'Each step’s MIN is constrained by the previous step’s timestamp — that is what makes the funnel ordered.', { delay: 1.6 });
    return done('Chained first-time-at-step queries');
  }

  /* ── ordering: strict vs loose, and the window ─────────────────────────── */
  if (view === 'ordering') {
    body += timeline(170, 'u1', [
      { t: 'view', at: '10:00', x: 220, k: 'view' },
      { t: 'search', at: '10:01', x: 340, k: 'search', tone: '--ink-2' },
      { t: 'add_to_cart', at: '10:02', x: 460, k: 'cart' },
      { t: 'checkout', at: '10:05', x: 580, k: 'checkout' },
      { t: 'purchase', at: '10:06', x: 700, k: 'purchase' },
    ], 'a', 0);
    body += chip(900, 150, 'loose: reaches purchase', { icon: 'check', iconVar: '--green', w: 220, delay: 1.0 });
    body += chip(900, 192, 'strict: stops at view', { icon: 'alert', iconVar: '--red', w: 200, delay: 1.1 });
    body += `<g class="sc-fade" data-key="window" style="animation-delay:1.2s"><rect x="190" y="320" width="430" height="120" rx="12" fill="color-mix(in srgb, var(--amber) 9%, transparent)" stroke="var(--amber)" stroke-dasharray="5 5"/></g>`;
    body += label(405, 310, '7-day window: 2 Mar 13:00 → 9 Mar 13:00', { strong: true, key: 'window-label', delay: 1.3 });
    body += timeline(390, 'u4', [
      { t: 'view', at: '2 Mar 13:00', x: 240, k: 'view' },
      { t: 'add_to_cart', at: '13:01', x: 370, k: 'cart' },
      { t: 'checkout', at: '13:03', x: 490, k: 'checkout' },
      { t: 'purchase', at: '11 Mar 08:00', x: 720, k: 'purchase', tone: '--red' },
    ], 'b', 0.4);
    body += chip(900, 370, '7-day window: 3 steps', { icon: 'clock', iconVar: '--amber', w: 200, delay: 1.5 });
    body += chip(900, 412, '14-day window: 4 steps', { icon: 'clock', iconVar: '--green', w: 210, delay: 1.6 });
    body += caption(VW / 2, 520, 'Ordering rules and the window are part of the funnel’s definition — change them and the numbers change.', { delay: 1.8 });
    return done('Strict vs loose ordering and the conversion window on two users');
  }

  /* ── snapshot: event fact vs accumulating snapshot ─────────────────────── */
  if (view === 'snapshot') {
    const ev = tableCard(30, 150, { name: 'fct_events', icon: 'listOrdered', tone: 'accent', w: 230, delay: 0,
      cols: [
        { name: 'user_id', type: 'string', fk: true },
        { name: 'event', type: 'string' },
        { name: 'ts', type: 'timestamp' },
      ] });
    body += ev.svg;
    body += chip(ev.cx, ev.top - 34, 'any funnel, any rule', { icon: 'check', iconVar: '--green', w: 200, delay: 0.3 });
    body += chip(ev.cx, ev.bottom + 34, 'scans events per query', { icon: 'alert', iconVar: '--amber', w: 210, delay: 0.4 });
    body += label(650, 104, 'fct_checkout_funnel — one row per user', { strong: true, key: 'snap-title', delay: 0.2 });
    body += grid({ x0: 300, uw: 60, cw: 160, y0: 150 });
    body += connector({ x: ev.right, y: ev.rowCy(1), side: 'right' }, { x: 300, y: 216, side: 'left' }, { delay: 0.8 }).svg;
    body += chip(650, 380, 'rows updated as users advance (MERGE)', { icon: 'flush', iconVar: '--violet', w: 340, delay: 1.2 });
    body += chip(650, 424, 'window + ordering frozen at build time', { icon: 'lock', iconVar: '--amber', w: 340, delay: 1.3 });
    body += caption(VW / 2, 520, 'The event fact keeps every option open; the snapshot answers one funnel fast and must be rebuilt to change it.', { delay: 1.5 });
    return done('An event fact table next to an accumulating snapshot funnel table');
  }

  /* ── numbers: overall = product of step conversions ────────────────────── */
  if (view === 'numbers') {
    body += funnel([
      { name: 'view', n: 4, text: '4 users', note: 'start' },
      { name: 'add_to_cart', n: 3, text: '3 users', note: '× 75%' },
      { name: 'checkout', n: 2, text: '2 users', note: '× 66.7%' },
      { name: 'purchase', n: 1, text: '1 user', note: '× 50%' },
    ], { y0: 80, cx: 470 });
    body += chip(470, 370, '0.75 × 0.667 × 0.5 = 0.25', { icon: 'scale', iconVar: '--violet', w: 250, delay: 1.3 });
    body += chip(470, 414, 'overall conversion: 1 of 4 = 25%', { icon: 'target', iconVar: '--green', w: 300, delay: 1.5 });
    body += caption(VW / 2, 490, 'Step conversions telescope: each numerator is the next denominator, so their product is the overall rate.', { delay: 1.7 });
    return done('Overall conversion as the product of step conversions');
  }

  /* ── myth: daily funnels do not add up ─────────────────────────────────── */
  if (view === 'myth') {
    body += `<g class="sc-fade" data-key="day-mon" style="animation-delay:.1s"><rect x="60" y="90" width="440" height="200" rx="14" fill="color-mix(in srgb, var(--accent) 4%, var(--surface))" stroke="var(--line)" stroke-dasharray="2 5"/></g>`;
    body += `<g class="sc-fade" data-key="day-tue" style="animation-delay:.2s"><rect x="540" y="90" width="440" height="200" rx="14" fill="color-mix(in srgb, var(--violet) 4%, var(--surface))" stroke="var(--line)" stroke-dasharray="2 5"/></g>`;
    body += label(280, 120, 'Mon 2 Mar', { strong: true, key: 'lab-mon', delay: 0.2 });
    body += label(760, 120, 'Tue 3 Mar', { strong: true, key: 'lab-tue', delay: 0.25 });
    body += `<g class="sc-fade" data-key="midnight" style="animation-delay:.3s"><line x1="520" y1="80" x2="520" y2="300" stroke="var(--red)" stroke-width="2" stroke-dasharray="6 5"/></g>`;
    body += timeline(200, 'u5', [
      { t: 'view', at: '23:50', x: 300, k: 'view' },
      { t: 'add_to_cart', at: '23:55', x: 430, k: 'cart' },
      { t: 'checkout', at: '00:05', x: 640, k: 'checkout' },
      { t: 'purchase', at: '00:10', x: 780, k: 'purchase' },
    ], 'm', 0.3);
    body += chip(280, 330, 'Monday funnel: 1 view → 0 purchases', { icon: 'alert', iconVar: '--red', w: 330, delay: 1.0 });
    body += chip(760, 330, 'Tuesday funnel: no view → 0', { icon: 'alert', iconVar: '--red', w: 270, delay: 1.1 });
    body += chip(VW / 2, 400, 'sum of daily funnels: 0 conversions', { icon: 'alert', iconVar: '--red', w: 330, delay: 1.3 });
    body += chip(VW / 2, 446, 'per user, 7-day window: 1 view → 1 purchase', { icon: 'check', iconVar: '--green', w: 390, delay: 1.5 });
    body += caption(VW / 2, 520, 'Midnight is not a property of the journey. Slice by day and conversions that cross it disappear.', { delay: 1.7 });
    return done('A journey that crosses midnight, lost by daily funnels');
  }

  /* ── recap ─────────────────────────────────────────────────────────────── */
  body += funnel([
    { name: 'view', n: 4, text: '4 users', note: 'first view anchors' },
    { name: 'add_to_cart', n: 3, text: '3 users', note: '75% · after view' },
    { name: 'checkout', n: 2, text: '2 users', note: '66.7% · after cart' },
    { name: 'purchase', n: 1, text: '1 user', note: '50% · within 7 days' },
  ], { y0: 80, cx: 440 });
  body += chip(440, 380, 'ordered · windowed · per user · 25% overall', { icon: 'target', iconVar: '--green', w: 380, delay: 1.3 });
  body += caption(VW / 2, 460, 'Steps in order, first time at each, inside the window, per unit — then step rates multiply to the overall rate.', { delay: 1.5 });
  return done('Funnel Analysis summary');
}
