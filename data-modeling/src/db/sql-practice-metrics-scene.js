/* sql-practice-metrics-scene.js — the "SQL Practice: Product Metrics" scene,
   on the flat schema CANVAS (engine/schema2d.js).

   One small product ("Docly", a docs app) whose tables the learner queries in
   every task: users (u1–u9), events (29 raw rows → 27 clean), orders (10),
   assignments (A/B test) and dim_user (SCD2 plan history). Every number drawn
   here is what the step's reference query returns on that data (data as of
   31 Mar 2026).

   Views: 'dedupe', 'dau', 'stickiness', 'retention', 'funnel', 'growth',
   'abtest', 'scd', 'arpu', 'summary', 'recap'. Unknown views fall through to
   'recap'. */

import { chip, caption, assemble, esc, VW } from '../engine/schema2d.js';

const SLUG = 'sql-practice-metrics';
const MONO = 'var(--mono, ui-monospace)', SANS = 'var(--sans, system-ui)';

/* ── small drawing helpers ───────────────────────────────────────────────── */
const d2 = v => (v || 0).toFixed(2);
function txt(x, y, text, o = {}) {
  const fill = o.fill || (o.muted ? 'var(--ink-2, #6b7682)' : 'var(--ink, #15202b)');
  const font = `${o.weight || (o.muted ? 600 : 500)} ${o.size || 12}px ${o.mono ? MONO : SANS}`;
  return `<text x="${x}" y="${y}" text-anchor="${o.anchor || 'start'}" style="fill:${fill};font:${font}">${esc(text)}</text>`;
}
/* a free label, its own stage thing (addressable by #key) */
function label(x, y, text, o = {}) {
  const k = o.key ? ` data-key="${o.key}"` : '';
  return `<g class="sc-fade"${k} style="animation-delay:${d2(o.delay)}s">${txt(x, y, text, o)}</g>`;
}
/* a tinted box with centred text (one or two lines) */
function box(x, y, w, h, text, o = {}) {
  const fill = o.tone ? `color-mix(in srgb, var(${o.tone}) ${o.pct || 18}%, var(--surface))` : 'var(--surface)';
  const stroke = o.tone ? `color-mix(in srgb, var(${o.tone}) 50%, var(--line))` : 'var(--line)';
  let s = `<g class="sc-pop"${o.key ? ` data-key="${o.key}"` : ''} style="animation-delay:${d2(o.delay)}s">`;
  s += `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="9" fill="${o.dashed ? 'none' : fill}" stroke="${stroke}" stroke-width="1.3"${o.dashed ? ' stroke-dasharray="5 4"' : ''}/>`;
  const lines = Array.isArray(text) ? text : [text];
  const lh = 16, top = y + h / 2 - ((lines.length - 1) * lh) / 2 + 4.5;
  lines.forEach((t, i) => { if (t) s += `<text class="sc-chip__t" x="${x + w / 2}" y="${top + i * lh}" text-anchor="middle"${i && o.sub ? ` style="fill:var(--ink-2);font:500 11.5px ${SANS}"` : ''}>${esc(t)}</text>`; });
  return s + `</g>`;
}
/* a small data table: title, column heads, rows of cells. Each row is a
   <g data-key> so beats can pulse / tag / cross it. */
function dtable(x, y, o) {
  const rh = o.rowH || 24, pad = 12;
  const w = o.cols.reduce((a, c) => a + c.w, 0) + pad * 2;
  const h = 58 + o.rows.length * rh + 6;
  const tv = `var(--${o.tone || 'accent'})`;
  let s = `<g class="sc-rise"${o.key ? ` data-key="${o.key}"` : ''} style="animation-delay:${d2(o.delay)}s">`;
  s += `<rect class="sc-card" x="${x}" y="${y}" width="${w}" height="${h}" rx="12" filter="url(#sc-shadow)"/>`;
  s += `<rect x="${x}" y="${y}" width="${w}" height="4" rx="2" fill="${tv}"/>`;
  s += `<text class="sc-ename" x="${x + pad}" y="${y + 25}" style="font-size:14px">${esc(o.name)}</text>`;
  let cx = x + pad;
  o.cols.forEach(c => { s += txt(c.right ? cx + c.w - 6 : cx, y + 49, c.t, { muted: true, size: 11, anchor: c.right ? 'end' : 'start' }); cx += c.w; });
  s += `<line class="sc-div" x1="${x + 8}" y1="${y + 56}" x2="${x + w - 8}" y2="${y + 56}"/>`;
  o.rows.forEach((r, i) => {
    const ry = y + 58 + i * rh;
    s += `<g${r.key ? ` data-key="${r.key}"` : ''}>`;
    if (r.tone) s += `<rect x="${x + 4}" y="${ry}" width="${w - 8}" height="${rh - 2}" rx="5" fill="color-mix(in srgb, var(${r.tone}) 16%, transparent)"/>`;
    let px = x + pad;
    r.c.forEach((v, j) => {
      const c = o.cols[j];
      s += txt(c.right ? px + c.w - 6 : px, ry + rh / 2 + 3.5, v, { mono: true, size: 12, anchor: c.right ? 'end' : 'start', fill: r.dim ? 'var(--ink-2)' : undefined });
      px += c.w;
    });
    if (r.strike) s += `<line x1="${x + 8}" y1="${ry + rh / 2 - 1}" x2="${x + w - 8}" y2="${ry + rh / 2 - 1}" stroke="var(--red)" stroke-width="1.6"/>`;
    s += `</g>`;
  });
  return { svg: s + `</g>`, x, y, w, h, right: x + w, bottom: y + h, rowY: i => y + 58 + i * rh + rh / 2 };
}
/* an arrow between two points (data flow) */
function arrow(x1, y1, x2, y2, o = {}) {
  const k = o.key ? ` data-key="${o.key}"` : '';
  const a = Math.atan2(y2 - y1, x2 - x1), L = 9;
  const p1 = `${x2 - L * Math.cos(a - 0.45)},${y2 - L * Math.sin(a - 0.45)}`, p2 = `${x2 - L * Math.cos(a + 0.45)},${y2 - L * Math.sin(a + 0.45)}`;
  return `<g class="sc-fade"${k} style="animation-delay:${d2(o.delay)}s"><line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="var(--ink-2)" stroke-width="1.8"${o.dashed ? ' stroke-dasharray="5 4"' : ''}/><polygon points="${x2},${y2} ${p1} ${p2}" fill="var(--ink-2)"/></g>`;
}
const keyed = (svg, key) => svg.replace('<g ', `<g data-key="${key}" `);

/* ── the shared dataset (as drawn) ───────────────────────────────────────── */
const USERS = [['u1', '01-05'], ['u2', '01-05'], ['u3', '01-05'], ['u4', '02-02'], ['u5', '02-02'], ['u6', '02-16'], ['u7', '03-02'], ['u8', '03-02'], ['u9', '03-27']];

export function renderSqlPracticeMetricsScene(snap) {
  const view = snap.view || 'recap';
  let body = '';
  const done = (aria) => assemble({ slug: SLUG, aria, body, note: snap.note });

  /* ── dedupe: raw event log → clean log ─────────────────────────────────── */
  if (view === 'dedupe') {
    const ev = dtable(30, 40, { name: 'events (raw, 29 rows)', key: 'tbl-events', tone: 'amber', delay: 0,
      cols: [{ t: 'event_id', w: 66 }, { t: 'user_id', w: 60 }, { t: 'event_ts (2026)', w: 112 }, { t: 'event_name', w: 108 }],
      rows: [
        { c: ['e09', 'u4', '02-02 10:00', 'view_template'] },
        { c: ['e10', 'u5', '02-02 13:00', 'view_template'] },
        { c: ['e11', 'u4', '02-03 08:15', 'create_doc'], key: 'ev-e11' },
        { c: ['e11', 'u4', '02-03 08:15', 'create_doc'], key: 'ev-dup', tone: '--red' },
        { c: ['e12', 'u4', '02-09 21:00', 'app_open'] },
        { c: ['…', '', '', ''], dim: true },
        { c: ['e17', 'u7', '03-01 23:50', 'app_open'], key: 'ev-early', tone: '--red' },
        { c: ['e18', 'u8', '03-02 09:00', 'view_template'] },
        { c: ['e19', 'u8', '03-02 09:10', 'create_doc'] },
        { c: ['e20', 'u1', '03-03 12:00', 'app_open'] },
      ] });
    const us = dtable(430, 40, { name: 'users', key: 'tbl-users', tone: 'green', delay: 0.2,
      cols: [{ t: 'user_id', w: 62 }, { t: 'signup_date', w: 92 }],
      rows: USERS.map(([u, d]) => ({ c: [u, '2026-' + d], key: 'usr-' + u, tone: u === 'u7' ? '--amber' : null })) });
    const res = dtable(700, 40, { name: 'clean events per user', key: 'tbl-clean', tone: 'accent', delay: 0.5,
      cols: [{ t: 'user_id', w: 90 }, { t: 'events', w: 70, right: true }],
      rows: [['u1', 6], ['u2', 3], ['u3', 3], ['u4', 4], ['u5', 3], ['u6', 1], ['u7', 2], ['u8', 3], ['u9', 2]].map(([u, n]) =>
        ({ c: [u, String(n)], key: 'cl-' + u, tone: (u === 'u4' || u === 'u7') ? '--green' : null })) });
    body += ev.svg + us.svg + res.svg;
    body += arrow(ev.right + 6, 200, us.x - 8, 200, { delay: 0.6 });
    body += arrow(us.right + 6, 200, res.x - 8, 200, { delay: 0.7 });
    body += keyed(chip(250, 430, 'ROW_NUMBER() OVER (PARTITION BY event_id) = 1', { icon: 'layers', iconVar: '--accent', w: 400, delay: 0.9 }), 'fix-dup');
    body += keyed(chip(250, 472, 'date(event_ts) >= signup_date', { icon: 'clock', iconVar: '--amber', w: 280, delay: 1.0 }), 'fix-early');
    body += keyed(chip(850, 412, '29 raw rows → 27 clean', { icon: 'check', iconVar: '--green', w: 230, delay: 1.1 }), 'rows-note');
    body += caption(VW / 2, 560, 'Clean once, at the bottom: every metric after this reads the deduplicated, post-signup log.', { delay: 1.3 });
    return done('Raw event log with a duplicate delivery and a pre-signup event, cleaned into one row per real event');
  }

  /* ── dau: a daily calendar with zero days, and Monday weeks ─────────────── */
  if (view === 'dau') {
    const DAYS = [['03-02', 'Mon', 1], ['03-03', 'Tue', 2], ['03-04', 'Wed', 0], ['03-05', 'Thu', 1], ['03-06', 'Fri', 1], ['03-07', 'Sat', 0], ['03-08', 'Sun', 1]];
    const X0 = 70, CW = 82, BASE = 330, U = 90;
    body += label(X0, 52, 'DAU, week of Mon 2 Mar (calendar spine LEFT JOIN events)', { weight: 700, size: 13, key: 'dau-title' });
    DAYS.forEach(([d, wd, n], i) => {
      const x = X0 + i * CW;
      const hgt = n ? n * U : 34;
      body += box(x, BASE - hgt, CW - 16, hgt, n ? String(n) : '0', { tone: n ? '--accent' : null, pct: 26, dashed: !n, key: 'day-' + d, delay: 0.2 + i * 0.07 });
      body += label(x + (CW - 16) / 2, BASE + 22, d, { anchor: 'middle', mono: true, delay: 0.2 + i * 0.07 });
      body += label(x + (CW - 16) / 2, BASE + 40, wd, { anchor: 'middle', muted: true, size: 11, delay: 0.2 + i * 0.07 });
    });
    body += keyed(chip(X0 + 2.5 * CW, 410, 'zero days exist only if you generate them', { icon: 'alert', iconVar: '--amber', w: 360, delay: 0.9 }), 'zero-note');
    body += keyed(chip(X0 + 2.5 * CW, 452, 'COUNT(DISTINCT user_id), not COUNT(*)', { icon: 'app', iconVar: '--accent', w: 330, delay: 1.0 }), 'distinct-note');
    const wk = dtable(690, 40, { name: 'WAU by Monday week', key: 'tbl-wau', tone: 'violet', delay: 0.5,
      cols: [{ t: 'week_start', w: 120 }, { t: 'wau', w: 70, right: true }],
      rows: [['2026-01-05', 3], ['2026-01-12', 1], ['2026-02-02', 2], ['2026-02-09', 3], ['2026-02-16', 2], ['2026-03-02', 6], ['2026-03-09', 2], ['2026-03-23', 1]]
        .map(([w, n]) => ({ c: [w, String(n)], key: 'wk-' + w.slice(5), tone: w === '2026-03-02' ? '--violet' : null })) });
    body += wk.svg;
    body += keyed(chip(wk.x + wk.w / 2, 344, "date(d, '-6 day', 'weekday 1')", { icon: 'clock', iconVar: '--violet', w: 270, delay: 1.1 }), 'wk-good');
    body += keyed(chip(wk.x + wk.w / 2, 386, "date(d, 'weekday 1', '-7 day')", { icon: 'alert', iconVar: '--red', w: 270, delay: 1.2 }), 'wk-bad');
    body += label(wk.x + wk.w / 2, 420, 'wrong on Mondays: 03-02 → 02-23', { anchor: 'middle', muted: true, key: 'wk-bad-note', delay: 1.3 });
    body += caption(VW / 2, 560, 'A day nobody visited is a row with 0, not a missing row; a week starts on the Monday on or before the day.', { delay: 1.4 });
    return done('Daily active users for one week including two zero days, and weekly actives keyed by Monday');
  }

  /* ── stickiness: DAU / MAU per month ───────────────────────────────────── */
  if (view === 'stickiness') {
    const M = [
      { m: 'Jan 2026', k: 'jan', mau: 3, ud: 6, days: 31, avg: '0.19', pct: '6.5%' },
      { m: 'Feb 2026', k: 'feb', mau: 5, ud: 8, days: 28, avg: '0.29', pct: '5.7%' },
      { m: 'Mar 2026', k: 'mar', mau: 7, ud: 10, days: 31, avg: '0.32', pct: '4.6%' },
    ];
    M.forEach((r, i) => {
      const t = dtable(40 + i * 330, 50, { name: r.m, key: 'mo-' + r.k, tone: 'accent', delay: 0.1 + i * 0.15,
        cols: [{ t: 'measure', w: 170 }, { t: 'value', w: 90, right: true }],
        rows: [
          { c: ['MAU (distinct users)', String(r.mau)], key: `mau-${r.k}` },
          { c: ['user-days', String(r.ud)], key: `ud-${r.k}` },
          { c: ['days in month', String(r.days)], key: `days-${r.k}` },
          { c: ['avg DAU = ud / days', r.avg], key: `avg-${r.k}` },
          { c: ['DAU / MAU', r.pct], key: `pct-${r.k}`, tone: '--accent' },
        ] });
      body += t.svg;
    });
    body += keyed(chip(VW / 2, 300, 'user-day = one DISTINCT (user, day) pair', { icon: 'grid', iconVar: '--accent', w: 360, delay: 0.7 }), 'ud-note');
    body += box(150, 340, 330, 70, ['÷ every calendar day', 'Jan: 6 / 31 / 3 = 6.5%'], { tone: '--green', pct: 14, sub: true, key: 'right-way', delay: 0.9 });
    body += box(560, 340, 330, 70, ['÷ only days with activity', 'Jan: 6 / 3 / 3 = 66.7%'], { tone: '--red', pct: 12, sub: true, key: 'wrong-way', delay: 1.0 });
    body += keyed(chip(VW / 2, 450, 'more users, lower stickiness: new users visit once', { icon: 'app', iconVar: '--violet', w: 420, delay: 1.2 }), 'trend-note');
    body += caption(VW / 2, 560, 'Stickiness = average DAU ÷ MAU: of the people who use you in a month, what share is here on a typical day.', { delay: 1.3 });
    return done('DAU over MAU per month, with the average over every calendar day');
  }

  /* ── retention: D1 / D7 by daily cohort ────────────────────────────────── */
  if (view === 'retention') {
    const R = [
      { c: '2026-01-05', n: 3, d1: '66.7%', d7: '33.3%', who: 'u1 u2 u3' },
      { c: '2026-02-02', n: 2, d1: '50.0%', d7: '50.0%', who: 'u4 u5' },
      { c: '2026-02-16', n: 1, d1: '0.0%', d7: '0.0%', who: 'u6' },
      { c: '2026-03-02', n: 2, d1: '50.0%', d7: '100.0%', who: 'u7 u8' },
      { c: '2026-03-27', n: 1, d1: '—', d7: 'no day 7 yet', who: 'u9', imm: true },
    ];
    const X = [60, 250, 380, 510, 660], Y0 = 110, RH = 62;
    ['cohort (signup day)', 'size', 'D1', 'D7', 'users'].forEach((t, j) => { body += label(X[j] + (j === 0 ? 0 : 0), 84, t, { weight: 700, size: 13, delay: 0.1 }); });
    R.forEach((r, i) => {
      const y = Y0 + i * RH, k = r.c.slice(5);
      body += box(X[0], y, 170, 46, r.c, { tone: r.imm ? null : '--violet', pct: 14, dashed: r.imm, key: 'coh-' + k, delay: 0.2 + i * 0.08 });
      body += box(X[1], y, 100, 46, String(r.n), { key: 'size-' + k, delay: 0.25 + i * 0.08 });
      body += box(X[2], y, 110, 46, r.d1, { tone: r.imm ? null : '--accent', pct: r.imm ? 0 : 10 + parseFloat(r.d1) * 0.3, dashed: r.imm, key: 'd1-' + k, delay: 0.3 + i * 0.08 });
      body += box(X[3], y, 130, 46, r.d7, { tone: r.imm ? null : '--accent', pct: r.imm ? 0 : 10 + parseFloat(r.d7) * 0.3, dashed: r.imm, key: 'd7-' + k, delay: 0.35 + i * 0.08 });
      body += label(X[4], y + 28, r.who, { mono: true, key: 'who-' + k, delay: 0.4 + i * 0.08 });
    });
    body += keyed(chip(880, 150, 'day N = signup + N days', { icon: 'clock', iconVar: '--accent', w: 220, delay: 1.0 }), 'dayn-note');
    body += keyed(chip(880, 230, 'LEFT JOIN keeps u6', { icon: 'merge', iconVar: '--green', w: 200, delay: 1.1 }), 'left-note');
    body += keyed(chip(880, 360, 'immature: 03-27 + 7 > 03-31', { icon: 'alert', iconVar: '--amber', w: 250, delay: 1.2 }), 'imm-note');
    body += caption(VW / 2, 560, 'Denominator = everyone in the cohort; numerator = DISTINCT users active exactly on day N; drop cohorts too young to have a day N.', { delay: 1.4 });
    return done('Daily signup cohorts with D1 and D7 retention; the youngest cohort is excluded as immature');
  }

  /* ── funnel: ordered, windowed steps ───────────────────────────────────── */
  if (view === 'funnel') {
    const F = [
      { s: 'view_template', n: 5, who: 'u1 u3 u4 u5 u8', w: 440 },
      { s: 'create_doc (after view, ≤ 7 days)', n: 3, who: 'u1 u4 u8', w: 300 },
      { s: 'share_doc (after create, ≤ 7 days of view)', n: 2, who: 'u1 u8', w: 200 },
    ];
    const CX = 300;
    F.forEach((f, i) => {
      const y = 70 + i * 120;
      body += box(CX - f.w / 2, y, f.w, 64, [`${f.n} users`, f.who], { tone: '--accent', pct: 14 + i * 8, sub: true, key: 'fs-' + i, delay: 0.2 + i * 0.15 });
      body += label(CX, y + 86, f.s, { anchor: 'middle', mono: true, size: 12, key: 'fsl-' + i, delay: 0.3 + i * 0.15 });
    });
    body += box(620, 70, 360, 58, ['u3: create 15:00, view 15:20', 'created before viewing → not step 2'], { tone: '--red', pct: 10, sub: true, key: 'out-u3', delay: 0.9 });
    body += box(620, 150, 360, 58, ['u5: view 02-02, create 02-14', '12 days later → outside the window'], { tone: '--red', pct: 10, sub: true, key: 'out-u5', delay: 1.0 });
    body += box(620, 230, 360, 58, ['u2: create_doc, never viewed', 'never entered the funnel'], { tone: '--amber', pct: 10, sub: true, key: 'out-u2', delay: 1.1 });
    body += box(620, 310, 360, 58, ['u4: created, never shared', 'stops at step 2'], { pct: 0, sub: true, key: 'out-u4', delay: 1.2 });
    body += keyed(chip(800, 420, 'naive "who did each event": 5 → 6 → 2', { icon: 'alert', iconVar: '--red', w: 330, delay: 1.3 }), 'naive-note');
    body += caption(VW / 2, 560, 'A funnel step counts only if it happens after the previous step and inside the window: 5 → 3 → 2.', { delay: 1.4 });
    return done('A three-step funnel narrowing from 5 to 3 to 2 users, with the users who drop out and why');
  }

  /* ── growth: new / retained / resurrected / churned by month ───────────── */
  if (view === 'growth') {
    const G = {
      u1: ['new', 'retained', 'retained'], u2: ['new', 'retained', 'churned'], u3: ['new', 'churned', 'resurrected'],
      u4: ['', 'new', 'retained'], u5: ['', 'new', 'retained'], u6: ['', 'new', 'churned'],
      u7: ['', '', 'new'], u8: ['', '', 'new'], u9: ['', '', 'new'],
    };
    const TONE = { new: '--green', retained: '--accent', resurrected: '--violet', churned: '--red' };
    const X0 = 110, CW = 120, Y0 = 70, RH = 42;
    ['Jan', 'Feb', 'Mar'].forEach((m, j) => { body += label(X0 + j * CW + (CW - 10) / 2, Y0 - 14, m, { anchor: 'middle', weight: 700, size: 13, key: 'gm-' + m, delay: 0.1 }); });
    Object.entries(G).forEach(([u, st], i) => {
      const y = Y0 + i * RH;
      body += label(X0 - 20, y + 22, u, { anchor: 'end', mono: true, key: 'gu-' + u, delay: 0.15 + i * 0.05 });
      st.forEach((s, j) => {
        if (s) body += box(X0 + j * CW, y, CW - 10, RH - 8, s, { tone: TONE[s], pct: s === 'churned' ? 10 : 22, dashed: s === 'churned', key: `g-${u}-${j}`, delay: 0.2 + i * 0.05 + j * 0.05 });
      });
    });
    const res = dtable(520, 70, { name: 'growth accounting', key: 'tbl-growth', tone: 'green', delay: 0.6,
      cols: [{ t: 'month', w: 80 }, { t: 'new', w: 56, right: true }, { t: 'retained', w: 80, right: true }, { t: 'resurrected', w: 104, right: true }, { t: 'churned', w: 76, right: true }],
      rows: [['2026-01', 3, 0, 0, 0], ['2026-02', 3, 2, 0, 1], ['2026-03', 3, 3, 1, 2]].map(r => ({ c: r.map(String), key: 'gr-' + r[0].slice(5) })) });
    body += res.svg;
    body += keyed(chip(res.x + res.w / 2, 290, 'active(m) = new + retained + resurrected', { icon: 'check', iconVar: '--green', w: 360, delay: 1.0 }), 'ident-note');
    body += keyed(chip(res.x + res.w / 2, 332, 'Mar: 3 + 3 + 1 = 7 = MAU', { icon: 'app', iconVar: '--accent', w: 250, delay: 1.1 }), 'ident-mar');
    body += keyed(chip(res.x + res.w / 2, 374, 'churned(m) = active m−1, not active m', { icon: 'alert', iconVar: '--red', w: 330, delay: 1.2 }), 'churn-note');
    body += caption(VW / 2, 560, 'Every active user is exactly one of new, retained or resurrected; churned users are counted in the month they go missing.', { delay: 1.4 });
    return done('Monthly user states for u1 to u9 and the growth accounting table they add up to');
  }

  /* ── abtest: assignment hygiene, then conversion ───────────────────────── */
  if (view === 'abtest') {
    const as = dtable(40, 40, { name: 'assignments', key: 'tbl-assign', tone: 'violet', delay: 0,
      cols: [{ t: 'user_id', w: 70 }, { t: 'variant', w: 100 }, { t: 'assigned_at', w: 100 }],
      rows: [
        { c: ['u2', 'treatment', '2026-02-01'], key: 'as-u2a', tone: '--amber' },
        { c: ['u3', 'control', '2026-02-01'] },
        { c: ['u4', 'control', '2026-02-02'] },
        { c: ['u5', 'treatment', '2026-02-02'] },
        { c: ['u2', 'treatment', '2026-02-05'], key: 'as-u2b', tone: '--amber' },
        { c: ['u6', 'control', '2026-02-16'] },
        { c: ['u7', 'treatment', '2026-03-02'] },
        { c: ['u8', 'control', '2026-03-02'], key: 'as-u8a', tone: '--red' },
        { c: ['u8', 'treatment', '2026-03-04'], key: 'as-u8b', tone: '--red' },
      ] });
    body += as.svg;
    body += keyed(chip(as.x + as.w / 2, 370, 'u2: logged twice, same arm → keep', { icon: 'check', iconVar: '--amber', w: 300, delay: 0.8 }), 'u2-note');
    body += keyed(chip(as.x + as.w / 2, 412, 'u8: saw both arms → exclude', { icon: 'alert', iconVar: '--red', w: 270, delay: 0.9 }), 'u8-note');
    const res = dtable(520, 40, { name: 'conversion by variant', key: 'tbl-conv', tone: 'green', delay: 0.5,
      cols: [{ t: 'variant', w: 100 }, { t: 'users', w: 60, right: true }, { t: 'converters', w: 96, right: true }, { t: 'conv_pct', w: 84, right: true }],
      rows: [{ c: ['control', '3', '1', '33.3'], key: 'cv-control' }, { c: ['treatment', '3', '1', '33.3'], key: 'cv-treat' }] });
    body += res.svg;
    body += keyed(chip(res.x + res.w / 2, 200, 'HAVING COUNT(DISTINCT variant) > 1', { icon: 'split', iconVar: '--violet', w: 320, delay: 1.0 }), 'distinct-variant');
    body += keyed(chip(res.x + res.w / 2, 242, 'order_date >= assigned_at', { icon: 'clock', iconVar: '--accent', w: 240, delay: 1.1 }), 'after-assign');
    body += box(res.x, 280, res.w, 64, ['orders from any date (wrong)', 'treatment 2 / 3: u2 bought in January'], { tone: '--red', pct: 10, sub: true, key: 'conv-wrong', delay: 1.2 });
    body += caption(VW / 2, 560, 'Check the assignment log before reading results: one unit, one arm, conversions only after exposure.', { delay: 1.4 });
    return done('Assignment log with a harmless duplicate and a contaminated user, and conversion by variant');
  }

  /* ── scd: revenue by the plan the user had at purchase ─────────────────── */
  if (view === 'scd') {
    const X0 = 150, X1 = 900, D0 = Date.UTC(2026, 0, 5), D1 = Date.UTC(2026, 3, 1);
    const px = (m, d) => X0 + (Date.UTC(2026, m - 1, d) - D0) / (D1 - D0) * (X1 - X0);
    const TONE = { basic: '--accent', pro: '--violet', free: '--ink-2' };
    const L = [
      { u: 'u1', spans: [['basic', 1, 5, 3, 1], ['pro', 3, 1, 4, 1]], orders: [[1, 6, 9], [3, 3, 120], [3, 20, 30], [3, 29, 9]] },
      { u: 'u3', spans: [['basic', 1, 5, 3, 15], ['free', 3, 15, 4, 1]], orders: [[3, 6, 18]] },
      { u: 'u5', spans: [['basic', 2, 2, 3, 15], ['pro', 3, 15, 4, 1]], orders: [[2, 14, 12], [3, 15, 24]] },
    ];
    [['Jan', 1, 5], ['Feb', 2, 1], ['Mar', 3, 1], ['Apr', 4, 1]].forEach(([t, m, d]) => {
      body += label(px(m, d), 58, t === 'Jan' ? 'Jan 5' : `${t} 1`, { anchor: 'middle', muted: true, delay: 0.1 });
    });
    L.forEach((r, i) => {
      const y = 90 + i * 100;
      body += label(X0 - 24, y + 24, r.u, { anchor: 'end', mono: true, weight: 700, delay: 0.15 + i * 0.1 });
      r.spans.forEach(([p, m1, d1, m2, d2v], j) => {
        const x1 = px(m1, d1), x2 = px(m2, d2v);
        body += box(x1 + 1, y, x2 - x1 - 2, 36, p, { tone: TONE[p], pct: 18, key: `sp-${r.u}-${j}`, delay: 0.2 + i * 0.1 + j * 0.05 });
      });
      r.orders.forEach(([m, d, a], j) => {
        const x = px(m, d);
        body += `<g class="sc-pop" data-key="or-${r.u}-${j}" style="animation-delay:${d2(0.6 + i * 0.1 + j * 0.05)}s"><circle cx="${x}" cy="${y + 54}" r="6" fill="var(--amber)"/>${txt(x, y + 76, a, { anchor: 'middle', mono: true, size: 11.5 })}</g>`;
      });
    });
    body += keyed(chip(310, 420, 'o.order_date >= valid_from AND o.order_date < valid_to', { icon: 'clock', iconVar: '--accent', w: 450, delay: 1.0 }), 'halfopen');
    body += box(70, 450, 250, 70, ['as of purchase', 'basic 39 · pro 264'], { tone: '--green', pct: 14, sub: true, key: 'res-asof', delay: 1.1 });
    body += box(380, 450, 250, 70, ['current plan (wrong)', 'free 18 · pro 285'], { tone: '--red', pct: 10, sub: true, key: 'res-current', delay: 1.2 });
    body += box(690, 450, 280, 70, ['BETWEEN (wrong)', 'basic 63 · pro 264 — u5 twice'], { tone: '--red', pct: 10, sub: true, key: 'res-between', delay: 1.3 });
    body += caption(VW / 2, 570, 'Join each order to the version valid on its date; valid_to is exclusive, so a change-day order matches exactly one row.', { delay: 1.4 });
    return done('Plan history timelines for u1, u3 and u5 with their orders, and revenue by plan at purchase time');
  }

  /* ── arpu: mean, median, per user ──────────────────────────────────────── */
  if (view === 'arpu') {
    const X0 = 90, X1 = 950, px = v => X0 + v / 125 * (X1 - X0), Y = 200;
    body += label(X0, 60, 'March orders (6): 9, 18, 24, 30, 48, 120  ·  revenue 249', { weight: 700, size: 13, key: 'mar-orders', delay: 0.1 });
    body += `<g class="sc-fade" data-key="axis" style="animation-delay:.15s"><line x1="${X0}" y1="${Y}" x2="${X1}" y2="${Y}" stroke="var(--line-2)" stroke-width="2"/>`;
    [0, 25, 50, 75, 100, 125].forEach(v => { body += `<line x1="${px(v)}" y1="${Y - 5}" x2="${px(v)}" y2="${Y + 5}" stroke="var(--line-2)" stroke-width="2"/>` + txt(px(v), Y + 24, v, { anchor: 'middle', muted: true, size: 11 }); });
    body += `</g>`;
    [9, 18, 24, 30, 48, 120].forEach((v, i) => {
      body += `<g class="sc-pop" data-key="ord-${v}" style="animation-delay:${d2(0.3 + i * 0.07)}s"><circle cx="${px(v)}" cy="${Y - 30}" r="9" fill="var(--amber)"/>${txt(px(v), Y - 48, v, { anchor: 'middle', mono: true, size: 12, weight: 700 })}</g>`;
    });
    body += `<g class="sc-fade" data-key="median" style="animation-delay:.9s"><line x1="${px(27)}" y1="${Y + 34}" x2="${px(27)}" y2="${Y + 70}" stroke="var(--green)" stroke-width="2.4"/>${txt(px(27), Y + 88, 'median 27', { anchor: 'middle', weight: 700 })}</g>`;
    body += `<g class="sc-fade" data-key="mean" style="animation-delay:1.0s"><line x1="${px(41.5)}" y1="${Y + 34}" x2="${px(41.5)}" y2="${Y + 70}" stroke="var(--violet)" stroke-width="2.4"/>${txt(px(41.5) + 6, Y + 88, 'mean 41.5', { anchor: 'start', weight: 700, fill: 'var(--violet)' })}</g>`;
    body += keyed(chip(px(105), Y + 60, 'one whale pulls the mean', { icon: 'alert', iconVar: '--amber', w: 230, delay: 1.1 }), 'whale-note');
    body += box(90, 370, 260, 72, ['ARPU = 249 ÷ 7 MAU', '35.57 per active user'], { tone: '--green', pct: 14, sub: true, key: 'arpu', delay: 1.2 });
    body += box(390, 370, 260, 72, ['ARPPU = 249 ÷ 4 payers', '62.25 per paying user'], { tone: '--violet', pct: 12, sub: true, key: 'arppu', delay: 1.3 });
    body += box(690, 370, 260, 72, ['median, SQLite dialect', 'ROW_NUMBER + COUNT(*) OVER ()'], { tone: '--accent', pct: 12, sub: true, key: 'median-how', delay: 1.4 });
    body += caption(VW / 2, 540, 'Name the denominator (active users or payers) and report the median beside the mean.', { delay: 1.5 });
    return done('March order values on a number line with median 27 and mean 41.5, and ARPU versus ARPPU');
  }

  /* ── summary: pre-aggregate, then join (no fan-out) ────────────────────── */
  if (view === 'summary') {
    body += box(40, 70, 230, 64, ['users', 'one row per user (9)'], { tone: '--green', pct: 16, sub: true, key: 'src-users', delay: 0.1 });
    body += box(40, 170, 230, 64, ['rev CTE: SUM by user', 'one row per buyer (5)'], { tone: '--amber', pct: 16, sub: true, key: 'src-rev', delay: 0.2 });
    body += box(40, 270, 230, 64, ['act CTE: DISTINCT user', 'one row per active user (7)'], { tone: '--accent', pct: 16, sub: true, key: 'src-act', delay: 0.3 });
    body += arrow(278, 102, 360, 190, { delay: 0.5 });
    body += arrow(278, 202, 360, 202, { delay: 0.55 });
    body += arrow(278, 302, 360, 214, { delay: 0.6 });
    body += box(366, 168, 150, 68, ['LEFT JOIN', '1 : 1 : 1'], { tone: '--violet', pct: 14, sub: true, key: 'join-box', delay: 0.7 });
    body += arrow(522, 202, 560, 202, { delay: 0.8 });
    const res = dtable(566, 120, { name: 'by signup month', key: 'tbl-summary', tone: 'green', delay: 0.8, rowH: 26,
      cols: [{ t: 'month', w: 70 }, { t: 'users', w: 50, right: true }, { t: 'buyers', w: 58, right: true }, { t: 'revenue', w: 70, right: true }, { t: 'per user', w: 70, right: true }, { t: 'Mar act %', w: 84, right: true }],
      rows: [['2026-01', '3', '3', '219', '73.0', '66.7'], ['2026-02', '3', '1', '36', '12.0', '66.7'], ['2026-03', '3', '1', '48', '16.0', '100.0']].map(r => ({ c: r, key: 'sm-' + r[0].slice(5) })) });
    body += res.svg;
    body += box(120, 400, 380, 70, ['orders ⋈ events directly (wrong)', 'u8: 48 × 3 March events → Mar revenue 144'], { tone: '--red', pct: 10, sub: true, key: 'fanout', delay: 1.1 });
    body += keyed(chip(760, 435, 'aggregate to the join key first', { icon: 'layers', iconVar: '--green', w: 280, delay: 1.2 }), 'agg-first');
    body += caption(VW / 2, 560, 'Two one-to-many tables joined to the same user multiply each other; collapse each to one row per user before joining.', { delay: 1.4 });
    return done('Pre-aggregated CTEs joined one-to-one into a signup-month summary, with the fan-out it avoids');
  }

  /* ── recap: trap → fix ─────────────────────────────────────────────────── */
  const RC = [
    ['duplicate deliveries', 'ROW_NUMBER() … = 1'],
    ['missing zero days', 'calendar spine + LEFT JOIN'],
    ['events, not users', 'COUNT(DISTINCT user_id)'],
    ['young cohorts as 0%', 'only mature cohorts'],
    ['steps out of order', 'ts after previous step + window'],
    ['new counted as resurrected', 'first_month = this month'],
    ['user in both arms', 'COUNT(DISTINCT variant) > 1'],
    ['current plan for old orders', 'as-of join, valid_to exclusive'],
    ['mean hides the skew', 'median via ROW_NUMBER'],
    ['join fan-out', 'aggregate before joining'],
  ];
  RC.forEach(([t, f], i) => {
    const col = i % 2, row = Math.floor(i / 2);
    const x = 24 + col * 506, y = 40 + row * 96;
    body += box(x, y, 222, 66, t, { tone: '--red', pct: 10, key: 'trap-' + i, delay: 0.1 + i * 0.06 });
    body += arrow(x + 228, y + 33, x + 256, y + 33, { delay: 0.2 + i * 0.06 });
    body += box(x + 262, y, 230, 66, f, { tone: '--green', pct: 14, key: 'fix-' + i, delay: 0.25 + i * 0.06 });
  });
  body += caption(VW / 2, 540, 'Ten traps, ten fixes: each one is a query that runs fine and returns a wrong number.', { delay: 1.0 });
  return done('Ten metric-SQL traps with their fixes');
}
