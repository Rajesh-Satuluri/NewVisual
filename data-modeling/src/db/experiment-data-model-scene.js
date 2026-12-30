/* experiment-data-model-scene.js — the "A/B Experiment Data" scene, on the
   flat schema CANVAS (engine/schema2d.js).

   Hero visuals: the five experiment tables; an assigned-vs-exposed grid with
   the ITT and triggered populations; a per-user timeline where only orders
   after first exposure count; the hash → bucket bar; the per-user-day metric
   table rolled up to the user and the variant; log vs derive; the SRM bars;
   and the lift-by-day chart behind the peeking / novelty myth.

   One consistent story (the same values as the lesson text): experiment
   checkout_v2, unit user_id, salt "ckv2", 50/50, starts Mon 2 Mar 2026.
     201 control   bucket 17  assigned 3 Mar 09:58  exposed 3 Mar 10:02  order 3 Mar 10:05 $40
     202 treatment bucket 63  assigned 3 Mar 10:55  exposed 3 Mar 11:00  order 3 Mar 11:04 $55
     203 treatment bucket 88  assigned 3 Mar 12:30  never exposed
     204 control   bucket 42  order 1 Mar $30 (before the start)  assigned 4 Mar 14:10  exposed 4 Mar 14:20
   At scale: 400,000 assigned (200,180 / 199,820), 100,000 exposed
   (control 49,400 / treatment 50,600 → χ² 14.4, p ≈ 1.5e-4).

   Views: 'schema', 'itt', 'after', 'hash', 'unitday', 'logderive', 'srm',
   'myth', 'recap'. Unknown views fall through to 'recap'. */

import { tableCard, connector, chip, band, caption, assemble, esc, VW } from '../engine/schema2d.js';

const SLUG = 'experiment-data-model';

/* ── shared data ─────────────────────────────────────────────────────────── */
export const UNITS = [
  { u: '201', v: 'control', bucket: 17, assigned: '3 Mar 09:58', exposed: '3 Mar 10:02', outcome: 'order $40' },
  { u: '202', v: 'treatment', bucket: 63, assigned: '3 Mar 10:55', exposed: '3 Mar 11:00', outcome: 'order $55' },
  { u: '204', v: 'control', bucket: 42, assigned: '4 Mar 14:10', exposed: '4 Mar 14:20', outcome: 'no order' },
  { u: '203', v: 'treatment', bucket: 88, assigned: '3 Mar 12:30', exposed: 'never', outcome: '—' },
];
/* treatment − control lift by days since first exposure (illustrative) */
const LIFT = [8.0, 6.1, 4.9, 4.0, 3.4, 3.0, 2.7, 2.5, 2.3, 2.2, 2.1, 2.0, 2.0, 2.0];

/* ── small drawing helpers ───────────────────────────────────────────────── */
function cell(x, y, w, h, text, o = {}) {
  const fill = o.tone ? `color-mix(in srgb, var(${o.tone}) ${o.pct || 20}%, var(--surface))` : 'var(--surface)';
  const stroke = o.dashed ? 'var(--line-2, #c4cad2)' : (o.tone ? `color-mix(in srgb, var(${o.tone}) 45%, var(--line))` : 'var(--line)');
  let s = `<g class="sc-pop"${o.key ? ` data-key="${o.key}"` : ''} style="animation-delay:${(o.delay || 0).toFixed(2)}s">`;
  s += `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${o.rx || 8}" fill="${o.dashed ? 'none' : fill}" stroke="${stroke}" stroke-width="1.2"${o.dashed ? ' stroke-dasharray="4 4"' : ''}/>`;
  if (text) s += `<text class="sc-chip__t" x="${x + w / 2}" y="${y + h / 2 + 4.5}" text-anchor="middle">${esc(text)}</text>`;
  return s + `</g>`;
}
function label(x, y, text, o = {}) {
  const anchor = o.anchor || 'middle';
  const fill = o.strong ? 'var(--ink, #15202b)' : 'var(--ink-2, #6b7682)';
  const font = o.strong ? '700 13px var(--sans, system-ui)' : '600 12px var(--sans, system-ui)';
  return `<text class="sc-fade"${o.key ? ` data-key="${o.key}"` : ''} x="${x}" y="${y}" text-anchor="${anchor}" style="animation-delay:${(o.delay || 0).toFixed(2)}s;fill:${fill};font:${font}">${esc(text)}</text>`;
}
const keyed = (svg, key) => svg.replace('<g ', `<g data-key="${key}" `);
/* an outline (population bracket) */
function outline(x, y, w, h, tone, key, delay, dash) {
  return `<g class="sc-fade" data-key="${key}" style="animation-delay:${delay}s"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="12" fill="color-mix(in srgb, var(${tone}) 6%, transparent)" stroke="var(${tone})" stroke-width="1.8"${dash ? ' stroke-dasharray="6 5"' : ''}/></g>`;
}

/* ── the five tables (schema / recap) ───────────────────────────────────── */
function schema(hot) {
  const ex = tableCard(30, 70, { name: 'experiments', icon: 'sliders', tone: 'slate', w: 260, delay: 0,
    cols: [
      { name: 'exp_id', type: 'string', key: true },
      { name: 'unit_type', type: 'user_id' },
      { name: 'salt', type: 'string' },
      { name: 'start_date', type: 'date' },
    ] });
  const va = tableCard(30, 320, { name: 'variants', icon: 'split', tone: 'violet', w: 260, delay: 0.1,
    cols: [
      { name: 'exp_id', type: 'string', fk: true },
      { name: 'variant', type: 'string', key: true },
      { name: 'weight', type: 'int · 50 / 50' },
    ] });
  const as = tableCard(395, 70, { name: 'assignments', icon: 'target', tone: 'accent', w: 270, delay: 0.25,
    cols: [
      { name: 'exp_id', type: 'string', fk: true },
      { name: 'user_id', type: 'int64', key: true },
      { name: 'variant', type: 'string', hot: hot === 'variant' },
      { name: 'assigned_at', type: 'timestamp' },
    ] });
  const xp = tableCard(395, 320, { name: 'exposures', icon: 'search', tone: 'green', w: 270, delay: 0.4,
    cols: [
      { name: 'exp_id', type: 'string', fk: true },
      { name: 'user_id', type: 'int64', key: true },
      { name: 'variant', type: 'string', hot: hot === 'variant' },
      { name: 'first_exposed_at', type: 'timestamp', hot: hot === 'exposure' },
    ] });
  const or = tableCard(770, 170, { name: 'orders', icon: 'listOrdered', tone: 'amber', w: 240, delay: 0.55,
    cols: [
      { name: 'order_id', type: 'int64', key: true },
      { name: 'user_id', type: 'int64', fk: true },
      { name: 'ts', type: 'timestamp' },
      { name: 'amount', type: 'numeric' },
    ] });
  let s = ex.svg + va.svg + as.svg + xp.svg + or.svg;
  s += connector({ x: ex.right, y: ex.rowCy(0), side: 'right' }, { x: as.left, y: as.rowCy(0), side: 'left' }, { from: 'one', to: 'many', delay: 0.8 }).svg;
  s += connector({ x: va.right, y: va.rowCy(1), side: 'right' }, { x: as.left, y: as.rowCy(2), side: 'left' }, { from: 'one', to: 'many', delay: 0.9 }).svg;
  s += connector({ x: as.right, y: as.rowCy(1), side: 'right' }, { x: xp.right, y: xp.rowCy(1), side: 'right' }, { bow: 60, label: '0 or 1 per unit', delay: 1.0 }).svg;
  s += connector({ x: xp.right, y: xp.rowCy(3), side: 'right' }, { x: or.left, y: or.rowCy(1), side: 'left' }, { label: 'by user_id', delay: 1.1 }).svg;
  return { s, ex, va, as, xp, or };
}

export function renderExperimentDataModelScene(snap) {
  const view = snap.view || 'recap';
  let body = '';
  const done = (aria) => assemble({ slug: SLUG, aria, body, note: snap.note });

  /* ── schema: the five tables ──────────────────────────────────────────── */
  if (view === 'schema') {
    const m = schema();
    body += m.s;
    body += chip(m.va.cx, m.va.bottom + 34, 'config: what was planned', { icon: 'sliders', iconVar: '--ink-2', w: 230, delay: 1.3 });
    body += chip(m.xp.cx, m.xp.bottom + 34, 'logs: what each unit got and saw', { icon: 'scroll', iconVar: '--green', w: 280, delay: 1.4 });
    body += chip(m.or.cx, m.or.bottom + 34, 'outcomes: ordinary product data', { icon: 'listOrdered', iconVar: '--amber', w: 270, delay: 1.5 });
    body += caption(VW / 2, 560, 'Two config tables, two log tables, and the metric events the experiment is judged on.', { delay: 1.7 });
    return done('The experiment tables: experiments, variants, assignments, exposures and orders');
  }

  /* ── itt: assigned vs exposed populations ─────────────────────────────── */
  if (view === 'itt') {
    const COLS = [
      { k: 'user', t: 'user', x: 120, w: 80 },
      { k: 'v', t: 'variant', x: 210, w: 120 },
      { k: 'as', t: 'assigned', x: 340, w: 130 },
      { k: 'ex', t: 'first exposed', x: 480, w: 140 },
      { k: 'out', t: 'after exposure', x: 630, w: 150 },
    ];
    const Y0 = 132, RH = 42, RG = 8;
    COLS.forEach((c, i) => { body += label(c.x + c.w / 2, Y0 - 24, c.t, { strong: true, key: `h-${c.k}`, delay: 0.05 + i * 0.04 }); });
    body += outline(100, Y0 - 8, 700, 4 * (RH + RG) + 8, '--accent', 'pop-itt', 0.9, true);
    body += outline(106, Y0 - 4, 688, 3 * (RH + RG) - 0, '--violet', 'pop-trig', 1.0, false);
    UNITS.forEach((r, i) => {
      const y = Y0 + i * (RH + RG);
      const tone = r.v === 'control' ? '--accent' : '--violet';
      body += cell(COLS[0].x, y, COLS[0].w, RH, r.u, { key: `u-${r.u}`, delay: 0.2 + i * 0.06 });
      body += cell(COLS[1].x, y, COLS[1].w, RH, r.v, { tone, pct: 18, key: `v-${r.u}`, delay: 0.25 + i * 0.06 });
      body += cell(COLS[2].x, y, COLS[2].w, RH, r.assigned, { key: `as-${r.u}`, delay: 0.3 + i * 0.06 });
      body += r.exposed === 'never'
        ? cell(COLS[3].x, y, COLS[3].w, RH, 'never', { dashed: true, key: `ex-${r.u}`, delay: 0.35 + i * 0.06 })
        : cell(COLS[3].x, y, COLS[3].w, RH, r.exposed, { tone: '--green', pct: 16, key: `ex-${r.u}`, delay: 0.35 + i * 0.06 });
      body += cell(COLS[4].x, y, COLS[4].w, RH, r.outcome, r.outcome.startsWith('order') ? { tone: '--amber', pct: 22, key: `out-${r.u}`, delay: 0.4 + i * 0.06 } : { dashed: true, key: `out-${r.u}`, delay: 0.4 + i * 0.06 });
    });
    body += chip(915, Y0 + 70, 'triggered: 3 exposed', { icon: 'search', iconVar: '--violet', w: 200, delay: 1.2 });
    body += chip(915, Y0 + 170, 'ITT: all 4 assigned', { icon: 'target', iconVar: '--accent', w: 190, delay: 1.3 });
    body += chip(300, 400, 'ITT: 1 in 4 reach checkout → effect diluted', { icon: 'alert', iconVar: '--amber', w: 360, delay: 1.5 });
    body += chip(740, 400, 'triggered: control must log “would have seen”', { icon: 'scroll', iconVar: '--violet', w: 370, delay: 1.6 });
    body += caption(VW / 2, 470, 'Intent-to-treat analyses everyone who was randomized; a triggered analysis keeps only units that reached the change.', { delay: 1.8 });
    return done('Assigned and exposed users with the intent-to-treat and triggered populations');
  }

  /* ── after: only orders after first exposure count ────────────────────── */
  if (view === 'after') {
    const X0 = 170, DW = 150;                     // 1 Mar at X0 … 6 Mar at X0 + 5·DW
    const tx = (day, hh = 0, mm = 0) => X0 + (day - 1 + (hh + mm / 60) / 24) * DW;
    const XE = X0 + 5 * DW;
    for (let d = 1; d <= 6; d++) body += label(X0 + (d - 1) * DW, 108, `${d} Mar`, { strong: d === 2, key: `t-${d}`, delay: 0.05 + d * 0.03 });
    body += `<g class="sc-fade" data-key="start" style="animation-delay:.3s"><line x1="${tx(2)}" y1="120" x2="${tx(2)}" y2="420" stroke="var(--ink-2)" stroke-width="1.6" stroke-dasharray="5 5"/></g>`;
    body += chip(tx(2), 440, 'experiment starts', { icon: 'play', iconVar: '--ink-2', w: 170, delay: 0.4 });
    const rows = [
      { u: '201', y: 160, ex: tx(3, 10, 2), or: tx(3, 10, 5) + 40, amt: '$40' },
      { u: '202', y: 230, ex: tx(3, 11, 0), or: tx(3, 11, 4) + 40, amt: '$55' },
      { u: '204', y: 300, ex: tx(4, 14, 20), or: tx(1, 9, 15), amt: '$30', pre: true },
      { u: '203', y: 370, ex: null, as: tx(3, 12, 30) },
    ];
    rows.forEach((r, i) => {
      const d = 0.4 + i * 0.12;
      body += label(X0 - 40, r.y + 5, r.u, { strong: true, anchor: 'end', key: `row-${r.u}`, delay: d });
      body += `<g class="sc-fade" style="animation-delay:${d}s"><line class="sc-div" x1="${X0 - 20}" y1="${r.y}" x2="${XE + 20}" y2="${r.y}"/></g>`;
      if (r.ex != null) {
        body += `<g class="sc-fade" data-key="win-${r.u}" style="animation-delay:${(d + 0.3).toFixed(2)}s"><rect x="${r.ex}" y="${r.y - 18}" width="${XE + 20 - r.ex}" height="36" rx="8" fill="color-mix(in srgb, var(--green) 12%, transparent)" stroke="color-mix(in srgb, var(--green) 50%, var(--line))"/></g>`;
        body += `<g class="sc-pop" data-key="x-${r.u}" style="animation-delay:${(d + 0.4).toFixed(2)}s"><path d="M${r.ex} ${r.y - 11} L${r.ex + 11} ${r.y} L${r.ex} ${r.y + 11} L${r.ex - 11} ${r.y} Z" fill="var(--violet)"/></g>`;
        body += `<g class="sc-pop" data-key="o-${r.u}" style="animation-delay:${(d + 0.5).toFixed(2)}s"><circle cx="${r.or}" cy="${r.y}" r="9" fill="var(--amber)"/></g>`;
        body += label(r.or + (r.pre ? 0 : 16), r.y - 16, r.amt, { anchor: r.pre ? 'middle' : 'start', strong: true, key: `amt-${r.u}`, delay: d + 0.55 });
      } else {
        body += `<g class="sc-pop" data-key="as-${r.u}" style="animation-delay:${(d + 0.4).toFixed(2)}s"><circle cx="${r.as}" cy="${r.y}" r="7" fill="none" stroke="var(--ink-2)" stroke-width="2"/></g>`;
        body += label(r.as + 16, r.y + 5, 'assigned, never exposed', { anchor: 'start', key: 'never-203', delay: d + 0.5 });
      }
    });
    body += label(X0 - 60, 72, '◆ exposure · ● order · shaded = counted window', { anchor: 'start', key: 'legend', delay: 0.2 });
    body += chip(330, 500, 'naive: every order of an assigned user', { icon: 'alert', iconVar: '--red', w: 320, delay: 1.4 });
    body += chip(760, 500, 'AND o.ts >= e.first_exposed_at', { icon: 'check', iconVar: '--green', w: 280, delay: 1.5 });
    body += caption(VW / 2, 560, 'A metric belongs to the experiment only from the unit’s first exposure onward: the shaded window.', { delay: 1.7 });
    return done('Per-user timeline: only orders after first exposure are counted');
  }

  /* ── hash: deterministic bucketing ────────────────────────────────────── */
  if (view === 'hash') {
    body += chip(190, 110, "CONCAT('ckv2:', '201')", { icon: 'key', iconVar: '--amber', w: 220, delay: 0.1 });
    body += chip(470, 110, 'FARM_FINGERPRINT', { icon: 'zap', iconVar: '--accent', w: 190, delay: 0.25 });
    body += chip(770, 110, 'MOD(ABS(h), 100) = 17', { icon: 'grid', iconVar: '--violet', w: 220, delay: 0.4 });
    body += `<g class="sc-fade" style="animation-delay:.5s"><path d="M302 110 H372 M366 104 L374 110 L366 116 M566 110 H656 M650 104 L658 110 L650 116" fill="none" stroke="var(--ink-2)" stroke-width="2"/></g>`;
    const BX = 140, BW = 760, BY = 280, BH = 52;
    const bx = b => BX + (b + 0.5) * (BW / 100);
    body += cell(BX, BY, BW / 2, BH, 'control · buckets 0–49', { tone: '--accent', pct: 20, key: 'half-control', delay: 0.6, rx: 6 });
    body += cell(BX + BW / 2, BY, BW / 2, BH, 'treatment · buckets 50–99', { tone: '--violet', pct: 20, key: 'half-treatment', delay: 0.7, rx: 6 });
    body += label(BX, BY + BH + 20, '0', { delay: 0.8 }) + label(BX + BW, BY + BH + 20, '99', { delay: 0.8 });
    UNITS.forEach((r, i) => {
      const x = bx(r.bucket);
      body += `<g class="sc-fade" style="animation-delay:${(0.9 + i * 0.1).toFixed(2)}s"><line x1="${x}" y1="${BY - 22}" x2="${x}" y2="${BY}" stroke="var(--ink-2)" stroke-width="2"/></g>`;
      body += cell(x - 30, BY - 58, 60, 34, `${r.u}`, { tone: r.v === 'control' ? '--accent' : '--violet', pct: 30, key: `pin-${r.u}`, delay: 0.9 + i * 0.1 });
      body += label(x, BY - 70, `bucket ${r.bucket}`, { key: `bk-${r.u}`, delay: 0.95 + i * 0.1 });
    });
    body += chip(300, 420, 'same user + same salt → same bucket, always', { icon: 'lock', iconVar: '--amber', w: 350, delay: 1.3 });
    body += chip(750, 420, 'new salt per experiment', { icon: 'replay', iconVar: '--accent', w: 220, delay: 1.4 });
    body += chip(520, 464, 'hash input = unit of randomization (user_id)', { icon: 'target', iconVar: '--violet', w: 350, delay: 1.5 });
    body += caption(VW / 2, 540, 'No lookup table and no coin flip at request time: the bucket is a pure function of salt and unit id.', { delay: 1.7 });
    return done('Deterministic hash assignment of users to buckets and variants');
  }

  /* ── unitday: per-unit-day facts → per user → per variant ─────────────── */
  if (view === 'unitday') {
    const f = tableCard(30, 70, { name: 'fct_exp_user_day', icon: 'clock', tone: 'green', w: 320, delay: 0,
      cols: [
        { name: 'exp_id', type: 'string', key: true },
        { name: 'user_id', type: 'int64', key: true },
        { name: 'date', type: 'date', key: true },
        { name: 'variant', type: 'string' },
        { name: 'days_since_exposure', type: 'int64' },
        { name: 'orders', type: 'int64' },
        { name: 'revenue', type: 'numeric' },
        { name: 'checkout_errors', type: 'int64', hot: true },
      ] });
    const u = tableCard(410, 110, { name: 'per user', icon: 'app', tone: 'accent', w: 260, delay: 0.3,
      cols: [
        { name: '201', type: 'control · 1 order' },
        { name: '202', type: 'treatment · 1 order' },
        { name: '204', type: 'control · 0 orders' },
      ] });
    const v = tableCard(740, 110, { name: 'per variant', icon: 'split', tone: 'violet', w: 270, delay: 0.5,
      cols: [
        { name: 'control', type: '2 users · 0.5 / user' },
        { name: 'treatment', type: '1 user · 1.0 / user' },
        { name: 'guardrail', type: 'errors / user', hot: true },
      ] });
    body += f.svg + u.svg + v.svg;
    body += connector({ x: f.right, y: f.rowCy(1), side: 'right' }, { x: u.left, y: u.rowCy(1), side: 'left' }, { label: 'SUM per user', delay: 0.8 }).svg;
    body += connector({ x: u.right, y: u.rowCy(1), side: 'right' }, { x: v.left, y: v.rowCy(1), side: 'left' }, { label: 'mean, var', delay: 0.9 }).svg;
    body += chip(675, 330, 'analysis unit = randomization unit = user', { icon: 'target', iconVar: '--accent', w: 340, delay: 1.2 });
    body += chip(675, 374, 'orders per session? sessions are not independent', { icon: 'alert', iconVar: '--amber', w: 380, delay: 1.3 });
    body += chip(675, 418, 'guardrails ride in the same table', { icon: 'check', iconVar: '--green', w: 280, delay: 1.4 });
    body += caption(VW / 2, 540, 'One row per exposed user per day keeps every metric additive: sum to the user, then compare users across variants.', { delay: 1.6 });
    return done('Per-user-day metric table aggregated to users and variants');
  }

  /* ── logderive: log the assignment, don’t re-derive it ────────────────── */
  if (view === 'logderive') {
    body += band(30, 80, 470, 360, 'Derive in SQL', { sub: 're-run the hash over every user', delay: 0 });
    body += band(540, 80, 470, 360, 'Log the decision', { sub: 'the SDK writes what it served', delay: 0.1 });
    const L = [
      ['d-ramp', 'ramp 10% → 50% moves the cut-off'],
      ['d-allow', 'QA allowlist forced into treatment'],
      ['d-target', 'targeting: only app version ≥ 5.2'],
      ['d-id', 'SDK hashed device_id, SQL hashes user_id'],
    ];
    L.forEach(([k, t], i) => { body += cell(60, 150 + i * 62, 410, 46, t, { tone: '--red', pct: 10, key: k, delay: 0.3 + i * 0.1 }); });
    const R = [
      ['l-assign', 'assignments: variant + assigned_at, as served'],
      ['l-expose', 'exposures: first time the variant rendered'],
      ['l-join', 'analysis joins on (exp_id, user_id)'],
      ['l-audit', 'audit: re-derive anyway, alert on mismatch'],
    ];
    R.forEach(([k, t], i) => { body += cell(570, 150 + i * 62, 410, 46, t, { tone: '--green', pct: 12, key: k, delay: 0.5 + i * 0.1 }); });
    body += caption(VW / 2, 500, 'The hash is how the variant was chosen; the log is what actually happened. Analyse the log.', { delay: 1.4 });
    return done('Deriving the variant in SQL versus logging assignments and exposures');
  }

  /* ── srm: sample ratio mismatch ───────────────────────────────────────── */
  if (view === 'srm') {
    const X0 = 270, SC = 560 / 52000;               // px per unit
    const bars = [
      { k: 'bar-c', t: 'control · exposed', n: 49400, tone: '--accent' },
      { k: 'bar-t', t: 'treatment · exposed', n: 50600, tone: '--violet' },
    ];
    bars.forEach((b, i) => {
      const y = 130 + i * 70;
      body += label(X0 - 16, y + 25, b.t, { anchor: 'end', strong: true, key: `lab-${b.k}`, delay: 0.1 + i * 0.1 });
      body += cell(X0, y, b.n * SC, 40, '', { tone: b.tone, pct: 40, key: b.k, delay: 0.3 + i * 0.1, rx: 6 });
      body += label(X0 + b.n * SC + 12, y + 25, b.n.toLocaleString('en-US'), { anchor: 'start', strong: true, key: `val-${b.k}`, delay: 0.5 + i * 0.1 });
    });
    const ex = X0 + 50000 * SC;
    body += `<g class="sc-fade" data-key="expected" style="animation-delay:.8s"><line x1="${ex}" y1="112" x2="${ex}" y2="${130 + 70 + 58}" stroke="var(--ink)" stroke-width="2" stroke-dasharray="6 4"/></g>`;
    body += label(ex, 290, 'expected 50,000 each', { strong: true, key: 'exp-lab', delay: 0.9 });
    body += chip(300, 350, 'χ² = 2 × 600² ÷ 50,000 = 14.4', { icon: 'scale', iconVar: '--accent', w: 270, delay: 1.1 });
    body += chip(300, 394, 'p ≈ 0.00015 < 0.001 → SRM', { icon: 'alert', iconVar: '--red', w: 250, delay: 1.2 });
    body += chip(750, 350, 'assignments 200,180 / 199,820 · p = 0.57', { icon: 'check', iconVar: '--green', w: 340, delay: 1.3 });
    body += chip(750, 394, '→ the exposure logging is asymmetric', { icon: 'search', iconVar: '--amber', w: 310, delay: 1.4 });
    body += caption(VW / 2, 470, 'A 50.6 / 49.4 split looks balanced to the eye. At 100,000 units it is far outside chance: stop and debug.', { delay: 1.6 });
    return done('Sample ratio mismatch between control and treatment exposure counts');
  }

  /* ── myth: peeking and novelty ────────────────────────────────────────── */
  if (view === 'myth') {
    const X0 = 140, BW = 46, G = 12, BASE = 390, PX = 30;
    body += `<g class="sc-fade" style="animation-delay:.1s"><line class="sc-div" x1="${X0 - 10}" y1="${BASE}" x2="${X0 + LIFT.length * (BW + G)}" y2="${BASE}"/></g>`;
    body += label(X0 - 10, 110, 'lift in orders / user, treatment vs control, by days since first exposure', { anchor: 'start', strong: true, key: 'chart-title', delay: 0.1 });
    LIFT.forEach((l, d) => {
      const x = X0 + d * (BW + G), h = l * PX;
      body += cell(x, BASE - h, BW, h, '', { tone: d < 4 ? '--amber' : '--accent', pct: 45, key: `lift-${d}`, delay: 0.2 + d * 0.05, rx: 5 });
      body += label(x + BW / 2, BASE + 20, String(d), { key: `d-${d}`, delay: 0.2 + d * 0.05 });
    });
    body += label(X0 + BW / 2, BASE - 8.0 * PX - 12, '+8%', { strong: true, key: 'lab-8', delay: 0.9 });
    body += label(X0 + 12.5 * (BW + G) + BW / 2, BASE - 2.0 * PX - 12, '≈ +2%', { strong: true, key: 'lab-2', delay: 1.0 });
    body += chip(300, 460, 'day 3 peek: p < 0.05 → ship?', { icon: 'alert', iconVar: '--red', w: 260, delay: 1.2 });
    body += chip(720, 460, '14 daily peeks: ~21% false positives', { icon: 'gauge', iconVar: '--amber', w: 310, delay: 1.3 });
    body += caption(VW / 2, 530, 'Early lift often includes novelty; daily peeking turns a 5% error rate into about 21%. Fix the duration up front.', { delay: 1.5 });
    return done('Lift by days since exposure, decaying from a novelty spike');
  }

  /* ── recap / default ──────────────────────────────────────────────────── */
  const as = tableCard(30, 70, { name: 'assignments', icon: 'target', tone: 'accent', w: 250, delay: 0,
    cols: [{ name: 'user_id · variant', type: 'logged' }, { name: 'assigned_at', type: 'ITT' }] });
  const xp = tableCard(30, 220, { name: 'exposures', icon: 'search', tone: 'green', w: 250, delay: 0.1,
    cols: [{ name: 'user_id · variant', type: 'logged' }, { name: 'first_exposed_at', type: 'trigger' }] });
  const or = tableCard(30, 370, { name: 'orders', icon: 'listOrdered', tone: 'amber', w: 250, delay: 0.2,
    cols: [{ name: 'user_id · ts', type: 'events' }, { name: 'amount', type: 'numeric' }] });
  const f = tableCard(395, 180, { name: 'fct_exp_user_day', icon: 'clock', tone: 'green', w: 270, delay: 0.4,
    cols: [
      { name: 'exp_id · user_id · date', type: 'key', key: true },
      { name: 'variant', type: 'from log' },
      { name: 'orders · revenue', type: 'goal' },
      { name: 'checkout_errors', type: 'guardrail' },
    ] });
  const sc = tableCard(750, 190, { name: 'scorecard', icon: 'gauge', tone: 'violet', w: 260, delay: 0.6,
    cols: [
      { name: 'SRM check', type: 'p > 0.001' },
      { name: 'goal metric', type: 'Δ, CI' },
      { name: 'guardrails', type: 'no harm' },
    ] });
  body += as.svg + xp.svg + or.svg + f.svg + sc.svg;
  body += connector({ x: as.right, y: as.rowCy(0.5), side: 'right' }, { x: f.left, y: f.rowCy(1), side: 'left' }, { delay: 0.8 }).svg;
  body += connector({ x: xp.right, y: xp.rowCy(0.5), side: 'right' }, { x: f.left, y: f.rowCy(1.5), side: 'left' }, { delay: 0.85 }).svg;
  body += connector({ x: or.right, y: or.rowCy(0.5), side: 'right' }, { x: f.left, y: f.rowCy(2.5), side: 'left' }, { label: 'ts ≥ exposure', delay: 0.9 }).svg;
  body += connector({ x: f.right, y: f.rowCy(1.5), side: 'right' }, { x: sc.left, y: sc.rowCy(1), side: 'left' }, { label: 'per user', delay: 1.0 }).svg;
  body += caption(VW / 2, 560, 'Log assignment and exposure, count outcomes after exposure, aggregate per randomized unit, and check the ratio first.', { delay: 1.4 });
  return done('From experiment logs to a per-user-day table and a scorecard');
}
