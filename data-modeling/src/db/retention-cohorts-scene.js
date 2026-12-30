/* retention-cohorts-scene.js — the "Retention & Cohorts" scene, on the flat
   schema CANVAS (engine/schema2d.js).

   Hero visuals: a per-user activity timeline (days 0–16) with the three
   retention definitions laid over it as bands; the cohort × week TRIANGLE; and
   the growth-accounting grid (new / retained / resurrected / churned).

   One consistent story: users u1–u4 sign up on Mon 5 Jan 2026 (cohort W1),
   u5 on 13 Jan (W2), u6 on 20 Jan (W3). At production scale the weekly cohorts
   are W1–W5 with 1,000 / 1,200 / 900 / 1,100 / 1,300 users.

   Views: 'cohorts', 'definitions', 'sql', 'triangle', 'growth', 'pitfalls',
   'numbers', 'model', 'recap'. Unknown views fall through to 'recap'. */

import { tableCard, connector, chip, caption, assemble, esc, VW } from '../engine/schema2d.js';

const SLUG = 'retention-cohorts';

/* ── shared data ─────────────────────────────────────────────────────────── */
/* days each of the 5 Jan users was active (day 0 = signup day) */
const DAYS = { u1: [0, 1, 7, 14], u2: [0, 15], u3: [0, 3, 10], u4: [0, 2] };
/* weekly cohorts: size and retention % by week since signup */
export const COHORTS = [
  { w: 'W1', size: 1000, ret: [100, 42, 31, 27, 25] },
  { w: 'W2', size: 1200, ret: [100, 45, 33, 29] },
  { w: 'W3', size: 900, ret: [100, 38, 28] },
  { w: 'W4', size: 1100, ret: [100, 47] },
  { w: 'W5', size: 1300, ret: [100] },
];
/* growth accounting: weeks each user was active, and the state per week */
const GROWTH = [
  { u: 'u1', s: ['new', 'retained', 'retained', 'retained'] },
  { u: 'u2', s: ['new', 'churned', 'resurrected', 'churned'] },
  { u: 'u3', s: ['new', 'retained', 'churned', 'resurrected'] },
  { u: 'u4', s: ['new', 'churned', '', ''] },
  { u: 'u5', s: ['', 'new', 'retained', 'churned'] },
  { u: 'u6', s: ['', '', 'new', 'retained'] },
];
const STATE_TONE = { new: '--green', retained: '--accent', resurrected: '--violet', churned: '--red' };

/* ── small drawing helpers ───────────────────────────────────────────────── */
/* a keyed cell: tinted rounded rect + centred label (a target by its text or #key) */
function cell(x, y, w, h, text, o = {}) {
  const fill = o.tone ? `color-mix(in srgb, var(${o.tone}) ${o.pct || 20}%, var(--surface))` : 'var(--surface)';
  const stroke = o.dashed ? 'var(--line-2, #c4cad2)' : (o.tone ? `color-mix(in srgb, var(${o.tone}) 45%, var(--line))` : 'var(--line)');
  let s = `<g class="sc-pop"${o.key ? ` data-key="${o.key}"` : ''} style="animation-delay:${(o.delay || 0).toFixed(2)}s">`;
  s += `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="8" fill="${o.dashed ? 'none' : fill}" stroke="${stroke}" stroke-width="1.2"${o.dashed ? ' stroke-dasharray="4 4"' : ''}/>`;
  if (text) s += `<text class="sc-chip__t" x="${x + w / 2}" y="${y + h / 2 + 4.5}" text-anchor="middle">${esc(text)}</text>`;
  return s + `</g>`;
}
/* a free label (axis heads, column heads) */
function label(x, y, text, o = {}) {
  const anchor = o.anchor || 'middle';
  const fill = o.strong ? 'var(--ink, #15202b)' : 'var(--ink-2, #6b7682)';
  const font = o.strong ? '700 13px var(--sans, system-ui)' : '600 12px var(--sans, system-ui)';
  return `<text class="sc-fade"${o.key ? ` data-key="${o.key}"` : ''} x="${x}" y="${y}" text-anchor="${anchor}" style="animation-delay:${(o.delay || 0).toFixed(2)}s;fill:${fill};font:${font}">${esc(text)}</text>`;
}
const keyed = (svg, key) => svg.replace('<g ', `<g data-key="${key}" `);

/* ── the cohort triangle (shared by triangle / pitfalls / recap) ─────────── */
const TX0 = 262, TCW = 118, TGAP = 10, TY0 = 140, TRH = 50, TRGAP = 10;
function triangle(o = {}) {
  let s = '';
  for (let k = 0; k < 5; k++) s += label(TX0 + k * (TCW + TGAP) + TCW / 2, TY0 - 16, `week ${k}`, { strong: true, delay: 0.1 + k * 0.05 });
  COHORTS.forEach((c, i) => {
    const y = TY0 + i * (TRH + TRGAP);
    s += keyed(chip(150, y + TRH / 2, `${c.w} · ${c.size.toLocaleString('en-US')} users`, { icon: 'app', iconVar: '--violet', w: 180, delay: 0.2 + i * 0.08 }), `coh-${c.w}`);
    for (let k = 0; k < 5; k++) {
      const x = TX0 + k * (TCW + TGAP);
      const v = c.ret[k];
      const delay = 0.4 + (i + k) * 0.06;
      if (v != null) s += cell(x, y, TCW, TRH, `${v}%`, { tone: '--accent', pct: Math.round(8 + v * 0.32), key: `c-${c.w}-${k}`, delay });
      else s += cell(x, y, TCW, TRH, o.blankText ? (o.blankText(c, k) || '') : '', { dashed: true, key: `c-${c.w}-${k}`, delay });
    }
  });
  return s;
}

export function renderRetentionCohortsScene(snap) {
  const view = snap.view || 'recap';
  let body = '';
  const done = (aria) => assemble({ slug: SLUG, aria, body, note: snap.note });

  /* ── cohorts: users bucketed by signup week ────────────────────────────── */
  if (view === 'cohorts') {
    const users = tableCard(60, 96, { name: 'users', icon: 'app', tone: 'green', w: 300, delay: 0,
      cols: [
        { name: 'u1', type: 'signup 5 Jan' },
        { name: 'u2', type: 'signup 5 Jan' },
        { name: 'u3', type: 'signup 5 Jan' },
        { name: 'u4', type: 'signup 5 Jan' },
        { name: 'u5', type: 'signup 13 Jan' },
        { name: 'u6', type: 'signup 20 Jan' },
      ] });
    const act = tableCard(60, 400, { name: 'daily_active', icon: 'clock', tone: 'accent', w: 300, delay: 0.2,
      cols: [
        { name: 'user_id', type: 'string', fk: true },
        { name: 'activity_date', type: 'date' },
      ] });
    body += users.svg + act.svg;
    const buckets = [
      { t: 'cohort W1 · week of 5 Jan', n: '4 users', y: 150 },
      { t: 'cohort W2 · week of 12 Jan', n: '1 user', y: 260 },
      { t: 'cohort W3 · week of 19 Jan', n: '1 user', y: 370 },
    ];
    buckets.forEach((b, i) => {
      body += cell(600, b.y - 30, 300, 60, b.t, { tone: '--violet', pct: 16, key: `bucket-${i + 1}`, delay: 0.6 + i * 0.15 });
      body += label(750, b.y + 50, b.n, { delay: 0.8 + i * 0.15 });
    });
    body += connector({ x: users.right, y: users.rowCy(1.5), side: 'right' }, { x: 600, y: 150, side: 'left' }, { delay: 0.9 }).svg;
    body += connector({ x: users.right, y: users.rowCy(4), side: 'right' }, { x: 600, y: 260, side: 'left' }, { delay: 1.0 }).svg;
    body += connector({ x: users.right, y: users.rowCy(5), side: 'right' }, { x: 600, y: 370, side: 'left' }, { delay: 1.1 }).svg;
    body += chip(750, 470, 'cohort = fixed at signup, never changes', { icon: 'lock', iconVar: '--amber', w: 330, delay: 1.3 });
    body += caption(VW / 2, 566, 'A cohort is a set of users who started in the same period; activity is measured against that start.', { delay: 1.5 });
    return done('Users grouped into weekly signup cohorts');
  }

  /* ── definitions: one cohort's activity, three retention definitions ───── */
  if (view === 'definitions') {
    const X0 = 150, CW = 44, Y0 = 150, RH = 56;
    const dx = (d) => X0 + d * CW + CW / 2;
    const users = Object.keys(DAYS);
    const top = Y0 - 18, bot = Y0 + users.length * RH - 18;
    // the three windows (drawn first, under the dots)
    body += `<g class="sc-fade" data-key="win-unbounded" style="animation-delay:.9s"><rect x="${X0 + 7 * CW}" y="${top}" width="${10 * CW}" height="${bot - top}" rx="10" fill="color-mix(in srgb, var(--accent) 9%, transparent)" stroke="var(--accent)" stroke-dasharray="5 5"/></g>`;
    body += `<g class="sc-fade" data-key="win-bracket" style="animation-delay:1.0s"><rect x="${X0 + 7 * CW + 3}" y="${top + 4}" width="${7 * CW - 6}" height="${bot - top - 8}" rx="8" fill="color-mix(in srgb, var(--violet) 12%, transparent)" stroke="var(--violet)" stroke-width="1.6"/></g>`;
    body += `<g class="sc-fade" data-key="win-classic" style="animation-delay:1.1s"><rect x="${X0 + 7 * CW + 7}" y="${top + 8}" width="${CW - 14}" height="${bot - top - 16}" rx="6" fill="color-mix(in srgb, var(--amber) 22%, transparent)" stroke="var(--amber)" stroke-width="1.8"/></g>`;
    // day header
    let hdr = `<g data-key="days">` + label(X0 - 20, Y0 - 30, 'day', { anchor: 'end', delay: 0.1 });
    for (let d = 0; d <= 16; d++) hdr += label(dx(d), Y0 - 30, String(d), { strong: d === 7, delay: 0.1 + d * 0.02 });
    body += hdr + `</g>`;
    // window names
    body += label(dx(7), Y0 - 60, 'exactly day 7', { strong: true, key: 'lab-classic', delay: 1.2 });
    body += label(X0 + 13.5 * CW, Y0 - 60, 'day 7 or any later day →', { strong: true, key: 'lab-unbounded', delay: 1.25 });
    body += label(X0 + 10.5 * CW, bot + 26, 'days 7–13 (week 1)', { strong: true, key: 'lab-bracket', delay: 1.3 });
    // user rows
    users.forEach((u, i) => {
      const cy = Y0 + i * RH + RH / 2 - 18;
      body += `<line class="sc-div" x1="${X0}" y1="${cy}" x2="${X0 + 17 * CW}" y2="${cy}"/>`;
      let g = `<g class="sc-pop" data-key="row-${u}" style="animation-delay:${(0.3 + i * 0.1).toFixed(2)}s">`;
      g += `<text class="sc-chip__t" x="${X0 - 20}" y="${cy + 4.5}" text-anchor="end">${u}</text>`;
      DAYS[u].forEach(d => { g += `<circle data-key="dot-${u}-${d}" cx="${dx(d)}" cy="${cy}" r="9" fill="var(--accent)"/>`; });
      g += `</g>`;
      body += g;
    });
    body += label(X0 + 17 * CW + 12, Y0 + 2 * RH + RH / 2 - 14, '+ day 22', { anchor: 'start', delay: 0.6 });
    // results
    const ry = bot + 82;
    body += chip(185, ry, 'classic D7: 1 of 4 = 25%', { icon: 'target', iconVar: '--amber', w: 250, delay: 1.5 });
    body += chip(520, ry, 'bracket week 1: 2 of 4 = 50%', { icon: 'grid', iconVar: '--violet', w: 280, delay: 1.6 });
    body += chip(855, ry, 'unbounded D7: 3 of 4 = 75%', { icon: 'layers', iconVar: '--accent', w: 270, delay: 1.7 });
    body += caption(VW / 2, ry + 52, 'Same four users, same events — three different "D7 retention" numbers.', { delay: 1.9 });
    return done('Activity of the 5 January cohort with three retention windows');
  }

  /* ── sql: cohorts ⋈ daily_active → retention by day_n ──────────────────── */
  if (view === 'sql') {
    const coh = tableCard(40, 70, { name: 'cohorts', icon: 'app', tone: 'green', w: 250, delay: 0,
      cols: [
        { name: 'u1', type: '5 Jan', key: true },
        { name: 'u2', type: '5 Jan', key: true },
        { name: 'u3', type: '5 Jan', key: true },
        { name: 'u4', type: '5 Jan', key: true },
      ] });
    const act = tableCard(40, 300, { name: 'daily_active', icon: 'clock', tone: 'accent', w: 250, delay: 0.15,
      cols: [
        { name: 'u1 · 5 Jan', type: 'day 0', fk: true },
        { name: 'u1 · 6 Jan', type: 'day 1', fk: true },
        { name: 'u1 · 12 Jan', type: 'day 7', fk: true, hot: true },
        { name: 'u3 · 15 Jan', type: 'day 10', fk: true },
      ] });
    const res = tableCard(740, 150, { name: 'cohort_retention', icon: 'grid', tone: 'violet', w: 270, delay: 0.4,
      cols: [
        { name: 'day 0', type: '4 / 4 · 100%' },
        { name: 'day 1', type: '1 / 4 · 25%' },
        { name: 'day 7', type: '1 / 4 · 25%', hot: true },
        { name: 'day 10', type: '1 / 4 · 25%' },
      ] });
    body += coh.svg + act.svg + res.svg;
    body += connector({ x: coh.right, y: coh.rowCy(1.5), side: 'right' }, { x: res.left, y: res.rowCy(0.5), side: 'left' }, { label: 'JOIN USING (user_id)', delay: 0.8 }).svg;
    body += connector({ x: act.right, y: act.rowCy(1.5), side: 'right' }, { x: res.left, y: res.rowCy(2.5), side: 'left' }, { delay: 0.9 }).svg;
    body += chip(515, 300, 'DATE_DIFF(activity_date, cohort_date, DAY)', { icon: 'clock', iconVar: '--accent', w: 340, delay: 1.1 });
    body += chip(515, 372, 'COUNT(DISTINCT user_id) per day_n', { icon: 'search', iconVar: '--accent', w: 300, delay: 1.2 });
    body += chip(res.cx, res.bottom + 34, '÷ cohort size 4, from cohorts', { icon: 'scale', iconVar: '--violet', w: 260, delay: 1.4 });
    body += caption(VW / 2, 566, 'Bucket each activity row by days since the cohort date, count distinct users, divide by cohort size.', { delay: 1.6 });
    return done('Cohort and activity tables joined into retention by day');
  }

  /* ── triangle: cohort × week grid ──────────────────────────────────────── */
  if (view === 'triangle') {
    body += triangle();
    body += chip(185, 480, 'row → one cohort ages', { icon: 'next', iconVar: '--accent', w: 220, delay: 1.4 });
    body += chip(520, 480, 'column → same age, compared', { icon: 'listOrdered', iconVar: '--violet', w: 270, delay: 1.5 });
    body += chip(855, 480, 'diagonal → same calendar week', { icon: 'clock', iconVar: '--amber', w: 280, delay: 1.6 });
    body += caption(VW / 2, 540, 'Younger cohorts have fewer weeks behind them, so the grid is a triangle — the blanks have not happened yet.', { delay: 1.8 });
    return done('The cohort retention triangle');
  }

  /* ── growth: new / retained / resurrected / churned ────────────────────── */
  if (view === 'growth') {
    const X0 = 140, CW = 120, G = 8, Y0 = 118, RH = 40, RG = 8;
    ['W1', 'W2', 'W3', 'W4'].forEach((w, k) => { body += label(X0 + k * (CW + G) + CW / 2, Y0 - 14, w, { strong: true, key: `wk-${w}`, delay: 0.1 + k * 0.05 }); });
    GROWTH.forEach((r, i) => {
      const y = Y0 + i * (RH + RG);
      body += label(X0 - 22, y + RH / 2 + 5, r.u, { strong: true, anchor: 'end', delay: 0.2 + i * 0.06 });
      r.s.forEach((st, k) => {
        const x = X0 + k * (CW + G);
        if (st) body += cell(x, y, CW, RH, st, { tone: STATE_TONE[st], pct: st === 'churned' ? 12 : 22, dashed: false, key: `g-${r.u}-W${k + 1}`, delay: 0.4 + (i + k) * 0.05 });
        else body += cell(x, y, CW, RH, '', { dashed: true, key: `g-${r.u}-W${k + 1}`, delay: 0.4 + (i + k) * 0.05 });
      });
    });
    const t = tableCard(706, 100, { name: 'week W4', icon: 'scale', tone: 'accent', w: 300, delay: 0.9,
      cols: [
        { name: 'active in W3', type: '4' },
        { name: '+ new', type: '0' },
        { name: '+ resurrected', type: '1' },
        { name: '− churned', type: '2' },
        { name: '= active in W4', type: '3', hot: true },
      ] });
    body += t.svg;
    body += chip(t.cx, t.bottom + 36, 'quick ratio (new + res) ÷ churned = 0.5', { icon: 'gauge', iconVar: '--amber', w: 300, delay: 1.3 });
    body += caption(VW / 2, 470, 'Compare each user’s activity this week with last week: every active user is new, retained or resurrected;', { delay: 1.5 });
    body += caption(VW / 2, 492, 'every user active last week but not this week is churned.', { delay: 1.55 });
    return done('Growth accounting grid of user states by week');
  }

  /* ── pitfalls: blanks are "not yet", never 0% ─────────────────────────── */
  if (view === 'pitfalls') {
    body += triangle({ blankText: (c, k) => (c.w === 'W5' && k === 1 ? 'not yet' : '') });
    body += chip(520, 470, 'blanks as 0%: 1,819 ÷ 5,500 = 33.1%', { icon: 'alert', iconVar: '--red', w: 320, delay: 1.4 });
    body += chip(520, 510, 'only cohorts old enough: 1,819 ÷ 4,200 = 43.3%', { icon: 'check', iconVar: '--green', w: 390, delay: 1.6 });
    body += caption(VW / 2, 562, 'Week-1 retention across cohorts: include only cohorts that have reached week 1, weighted by size.', { delay: 1.8 });
    return done('Averaging retention across cohorts with and without immature cohorts');
  }

  /* ── numbers: a flattening curve vs a leaky one ───────────────────────── */
  if (view === 'numbers') {
    const P = { x: 90, y: 110, w: 380, h: 300 };
    const Q = { x: 590, y: 110, w: 380, h: 300 };
    const ret = (k, w1, plat) => (k === 0 ? 1 : plat + (w1 - plat) * Math.pow(0.5, k - 1));
    const axes = (B, xl, yl) => `<g class="sc-fade" style="animation-delay:.1s"><line class="sc-div" x1="${B.x}" y1="${B.y}" x2="${B.x}" y2="${B.y + B.h}"/><line class="sc-div" x1="${B.x}" y1="${B.y + B.h}" x2="${B.x + B.w}" y2="${B.y + B.h}"/></g>`
      + label(B.x + B.w / 2, B.y + B.h + 30, xl, { delay: 0.2 }) + label(B.x, B.y - 18, yl, { anchor: 'start', strong: true, delay: 0.2 });
    body += axes(P, 'weeks since signup (0–12)', 'retention curve');
    body += axes(Q, 'calendar weeks (0–52), 1,000 new users a week', 'weekly active users');
    const curve = (B, f, n, max, tone, key, delay) => {
      const pts = []; for (let k = 0; k <= n; k++) pts.push(`${(B.x + (k / n) * B.w).toFixed(1)},${(B.y + B.h - (f(k) / max) * B.h).toFixed(1)}`);
      return `<g class="sc-fade" data-key="${key}" style="animation-delay:${delay}s"><polyline points="${pts.join(' ')}" fill="none" stroke="var(${tone})" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/></g>`;
    };
    body += curve(P, k => ret(k, 0.4, 0.2), 12, 1, '--accent', 'curve-flat', 0.5);
    body += curve(P, k => ret(k, 0.4, 0), 12, 1, '--red', 'curve-leaky', 0.7);
    const act = (T, plat) => { let s = 0; for (let k = 0; k <= T; k++) s += 1000 * ret(k, 0.4, plat); return s; };
    const maxA = act(52, 0.2) * 1.08;
    body += curve(Q, T => act(T, 0.2), 52, maxA, '--accent', 'act-flat', 0.9);
    body += curve(Q, T => act(T, 0), 52, maxA, '--red', 'act-leaky', 1.1);
    body += chip(330, 214, 'flattens at 20%', { icon: 'check', iconVar: '--green', w: 160, delay: 1.3 });
    body += chip(330, 350, 'decays to 0%', { icon: 'alert', iconVar: '--red', w: 150, delay: 1.4 });
    body += chip(800, 170, 'keeps growing', { icon: 'check', iconVar: '--green', w: 150, delay: 1.5 });
    body += chip(870, 360, 'plateaus near 1,800', { icon: 'alert', iconVar: '--red', w: 190, delay: 1.6 });
    body += caption(VW / 2, 500, 'Both curves keep 40% in week 1. Only the one that flattens turns steady sign-ups into a growing base.', { delay: 1.8 });
    return done('Retention curves and the active users they produce');
  }

  /* ── model: the tables behind retention ───────────────────────────────── */
  if (view === 'model' || view === 'recap') {
    const dim = tableCard(40, 90, { name: 'dim_user', icon: 'app', tone: 'green', w: 270, delay: 0,
      cols: [
        { name: 'user_id', type: 'string', key: true },
        { name: 'signup_date', type: 'date' },
        { name: 'cohort_week', type: 'date', hot: view === 'model' },
        { name: 'platform', type: 'string' },
      ] });
    const fct = tableCard(40, 330, { name: 'fct_user_daily', icon: 'clock', tone: 'accent', w: 270, delay: 0.15,
      cols: [
        { name: 'activity_date', type: 'date', key: true },
        { name: 'user_id', type: 'string', key: true },
        { name: 'events', type: 'int' },
        { name: 'is_core_active', type: 'bool', hot: view === 'model' },
      ] });
    const agg = tableCard(700, 190, { name: 'agg_cohort_retention', icon: 'grid', tone: 'violet', w: 310, delay: 0.4,
      cols: [
        { name: 'cohort_week', type: 'date', key: true },
        { name: 'week_n', type: 'int', key: true },
        { name: 'retained_users', type: 'int' },
        { name: 'cohort_size', type: 'int' },
      ] });
    body += dim.svg + fct.svg + agg.svg;
    body += connector({ x: fct.right, y: fct.rowCy(1), side: 'right' }, { x: dim.right, y: dim.rowCy(0), side: 'right' }, { from: 'many', to: 'one', bow: 70, label: 'N : 1', delay: 0.8 }).svg;
    body += connector({ x: dim.right + 0, y: dim.rowCy(2), side: 'right' }, { x: agg.left, y: agg.rowCy(0.5), side: 'left' }, { delay: 1.0 }).svg;
    body += connector({ x: fct.right, y: fct.rowCy(3), side: 'right' }, { x: agg.left, y: agg.rowCy(2.5), side: 'left' }, { label: 'GROUP BY cohort, week_n', delay: 1.1 }).svg;
    if (view === 'model') {
      body += chip(fct.cx, fct.bottom + 34, 'partitioned by activity_date', { icon: 'layers', iconVar: '--accent', w: 250, delay: 1.3 });
      body += chip(agg.cx, agg.top - 34, 'each new week adds one diagonal', { icon: 'next', iconVar: '--violet', w: 290, delay: 1.4 });
      body += caption(VW / 2, 586, 'Cohort lives on the user; activity lives at user × day; the triangle is a small aggregate rebuilt one diagonal at a time.', { delay: 1.6 });
    } else {
      body += chip(agg.cx, agg.bottom + 36, 'cohort × age → retained ÷ cohort size', { icon: 'target', iconVar: '--violet', w: 320, delay: 1.3 });
      body += caption(VW / 2, 586, 'Define the cohort, define "active", pick the retention window, and divide by the cohort that could have returned.', { delay: 1.5 });
    }
    return done('The tables behind a retention model');
  }

  return done('Retention & Cohorts');
}
