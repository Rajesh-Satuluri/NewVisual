/* active-users-cumulative-scene.js — the "DAU / MAU & Cumulative Tables"
   scene, on the flat schema CANVAS (engine/schema2d.js).

   Hero visuals: the user × day activity GRID (users 101–104 over Mon 2 – Sun 8
   March 2026), the cumulative snapshot drawn as per-user BIT STRIPS (newest
   day first), the daily FULL OUTER JOIN build, the date spine fixing a
   ROWS window, and the chain of daily snapshots.

   One consistent story (the same numbers as the lesson text):
     101 active 2, 3, 4, 6, 8 Mar   → L7 = 5
     102 active 2, 5, 8 Mar         → L7 = 3   (also 20 and 24 Feb)
     103 active 3, 4 Mar            → L7 = 2
     104 active 7, 8 Mar            → L7 = 2
   DAU per day 2 · 2 · 2 · 1 · 1 · 1 · 3 → Σ 12, but WAU = 4.

   Views: 'grid', 'myth', 'snapshot', 'build', 'metrics', 'spine', 'chain',
   'numbers', 'recap'. Unknown views fall through to 'recap'. */

import { tableCard, connector, chip, caption, assemble, esc, VW } from '../engine/schema2d.js';

const SLUG = 'active-users-cumulative';

/* ── shared data ─────────────────────────────────────────────────────────── */
const DAYS = [2, 3, 4, 5, 6, 7, 8];
const DOW = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const USERS = ['101', '102', '103', '104'];
export const ACTIVE = { 101: [2, 3, 4, 6, 8], 102: [2, 5, 8], 103: [3, 4], 104: [7, 8] };
const dau = d => USERS.filter(u => ACTIVE[u].includes(d)).length;          // 2 2 2 1 1 1 3
/* 7-bit view of the 28-bit map: newest day first (left = snapshot day) */
const bits = (u, snap) => { let s = ''; for (let d = snap; d > snap - 7; d--) s += ACTIVE[u].includes(d) ? '1' : '0'; return s; };
export const BITS7 = Object.fromEntries(USERS.map(u => [u, bits(u, 7)]));   // 7 Mar snapshot
export const BITS8 = Object.fromEntries(USERS.map(u => [u, bits(u, 8)]));   // 8 Mar snapshot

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

/* ── the activity grid (grid / myth) ─────────────────────────────────────── */
const GX0 = 130, GCW = 62, GG = 6, GY0 = 132, GRH = 42, GRG = 8;
const gx = i => GX0 + i * (GCW + GG);
function grid(o = {}) {
  let s = '';
  DAYS.forEach((d, i) => {
    s += label(gx(i) + GCW / 2, GY0 - 30, DOW[i], { delay: 0.05 + i * 0.03 });
    s += label(gx(i) + GCW / 2, GY0 - 12, `${d} Mar`, { strong: true, key: `day-${d}`, delay: 0.05 + i * 0.03 });
  });
  USERS.forEach((u, r) => {
    const y = GY0 + r * (GRH + GRG);
    s += label(GX0 - 16, y + GRH / 2 + 5, u, { strong: true, anchor: 'end', key: `user-${u}`, delay: 0.15 + r * 0.05 });
    DAYS.forEach((d, i) => {
      const on = ACTIVE[u].includes(d);
      s += on
        ? cell(gx(i), y, GCW, GRH, '', { tone: '--accent', pct: 55, key: `a-${u}-${d}`, delay: 0.25 + (r + i) * 0.03 })
        : cell(gx(i), y, GCW, GRH, '', { dashed: true, key: `a-${u}-${d}`, delay: 0.25 + (r + i) * 0.03 });
    });
  });
  const dy = GY0 + 4 * (GRH + GRG) + 8;
  s += label(GX0 - 16, dy + 24, 'DAU', { strong: true, anchor: 'end', key: 'dau-label', delay: 0.6 });
  DAYS.forEach((d, i) => { s += cell(gx(i), dy, GCW, 36, String(dau(d)), { tone: '--amber', pct: 22, key: `dau-${d}`, delay: 0.65 + i * 0.04 }); });
  if (o.l7) {
    const lx = gx(7) + 18;
    s += label(lx + 30, GY0 - 12, 'L7', { strong: true, key: 'l7-head', delay: 0.9 });
    USERS.forEach((u, r) => {
      const y = GY0 + r * (GRH + GRG);
      s += cell(lx, y, 60, GRH, String(ACTIVE[u].length), { tone: '--violet', pct: 20, key: `l7-${u}`, delay: 0.95 + r * 0.05 });
    });
  }
  return s;
}

export function renderActiveUsersCumulativeScene(snap) {
  const view = snap.view || 'recap';
  let body = '';
  const done = (aria) => assemble({ slug: SLUG, aria, body, note: snap.note });

  /* ── grid: one row per user per active day ─────────────────────────────── */
  if (view === 'grid') {
    body += grid();
    const t = tableCard(680, 96, { name: 'user_activity_daily', icon: 'clock', tone: 'accent', w: 320, delay: 0.3,
      cols: [
        { name: 'activity_date', type: 'date', key: true },
        { name: 'user_id', type: 'int64', key: true },
        { name: 'events', type: 'int64' },
        { name: 'sessions', type: 'int64' },
      ] });
    body += t.svg;
    body += chip(t.cx, t.bottom + 34, '12 rows this week: one per active user-day', { icon: 'listOrdered', iconVar: '--accent', w: 320, delay: 1.0 });
    body += connector({ x: t.left, y: t.rowCy(1), side: 'left' }, { x: gx(6) + GCW + 2, y: GY0 + GRH / 2, side: 'right' }, { delay: 0.9 }).svg;
    body += chip(400, 440, 'DAU = COUNT(DISTINCT user_id) for one day', { icon: 'search', iconVar: '--amber', w: 340, delay: 1.2 });
    body += caption(VW / 2, 540, 'Four users over one week, 2–8 March 2026. A filled cell is a row in user_activity_daily.', { delay: 1.4 });
    return done('User by day activity grid with daily active users');
  }

  /* ── myth: summing DAU counts user-days, not users ─────────────────────── */
  if (view === 'myth') {
    body += grid({ l7: true });
    body += chip(840, 160, 'Σ DAU = 12', { icon: 'alert', iconVar: '--red', w: 150, delay: 1.2 });
    body += chip(840, 210, 'WAU = 4 distinct users', { icon: 'check', iconVar: '--green', w: 220, delay: 1.3 });
    body += chip(840, 260, 'Σ L7 = 12 user-days', { icon: 'scale', iconVar: '--violet', w: 200, delay: 1.4 });
    body += chip(840, 330, '12 ÷ 4 = 3 active days per user', { icon: 'gauge', iconVar: '--amber', w: 270, delay: 1.5 });
    body += caption(VW / 2, 470, 'Each user is counted once per day they were active. The sum of DAU is user-days, not users.', { delay: 1.7 });
    return done('The sum of daily active users compared with weekly active users');
  }

  /* ── snapshot: the cumulative table, one bitmap per user ───────────────── */
  if (view === 'snapshot') {
    const t = tableCard(40, 110, { name: 'users_cumulated', icon: 'layers', tone: 'violet', w: 340, delay: 0,
      cols: [
        { name: 'user_id', type: 'int64', key: true },
        { name: 'snapshot_date', type: 'date', key: true },
        { name: 'activity_bits', type: 'int64 · 28 bits', hot: true },
        { name: 'first_active_date', type: 'date' },
        { name: 'last_active_date', type: 'date' },
      ] });
    body += t.svg;
    const BX = 560, BW = 44, BG = 4, BY = 160, BRH = 44;
    body += label(BX + 3.5 * (BW + BG) - BG / 2, BY - 50, 'snapshot_date = 8 Mar · newest day first', { strong: true, key: 'snap-head', delay: 0.4 });
    for (let k = 0; k < 7; k++) body += label(BX + k * (BW + BG) + BW / 2, BY - 16, `${8 - k}`, { key: `bh-${k}`, delay: 0.45 + k * 0.03 });
    USERS.forEach((u, r) => {
      const y = BY + r * (BRH + 8);
      body += label(BX - 16, y + BRH / 2 + 5, u, { strong: true, anchor: 'end', key: `su-${u}`, delay: 0.5 + r * 0.06 });
      BITS8[u].split('').forEach((b, k) => {
        body += cell(BX + k * (BW + BG), y, BW, BRH, b, b === '1' ? { tone: '--violet', pct: 32, key: `b-${u}-${k}`, delay: 0.6 + (r + k) * 0.03 } : { dashed: true, key: `b-${u}-${k}`, delay: 0.6 + (r + k) * 0.03 });
      });
      body += label(BX + 7 * (BW + BG) + 8, y + BRH / 2 + 5, '…', { anchor: 'start', delay: 0.9 });
    });
    body += connector({ x: t.right, y: t.rowCy(2), side: 'right' }, { x: BX - 46, y: BY + 2 * (BRH + 8) - 4, side: 'left' }, { delay: 0.8 }).svg;
    body += chip(730, 400, '+ 21 older bits, down to 9 Feb', { icon: 'clock', iconVar: '--ink-2', w: 260, delay: 1.1 });
    body += chip(t.cx, t.bottom + 34, 'one row per user per snapshot_date', { icon: 'grid', iconVar: '--violet', w: 290, delay: 1.2 });
    body += caption(VW / 2, 540, 'Each row folds a user’s last 28 days into one integer: bit 27 is the snapshot day, bit 0 is 27 days earlier.', { delay: 1.4 });
    return done('The cumulative users table with one activity bitmap per user');
  }

  /* ── build: yesterday FULL OUTER JOIN today → new snapshot ─────────────── */
  if (view === 'build') {
    const y = tableCard(40, 70, { name: 'snapshot 7 Mar', icon: 'layers', tone: 'violet', w: 260, delay: 0,
      cols: USERS.map(u => ({ name: u, type: BITS7[u], key: true })) });
    const t = tableCard(40, 320, { name: 'activity 8 Mar', icon: 'clock', tone: 'accent', w: 260, delay: 0.15,
      cols: USERS.filter(u => ACTIVE[u].includes(8)).map(u => ({ name: u, type: 'active', fk: true })) });
    const n = tableCard(730, 150, { name: 'snapshot 8 Mar', icon: 'layers', tone: 'green', w: 270, delay: 0.4,
      cols: USERS.map(u => ({ name: u, type: BITS8[u], key: true, hot: u === '103' })) });
    body += y.svg + t.svg + n.svg;
    body += connector({ x: y.right, y: y.rowCy(1.5), side: 'right' }, { x: n.left, y: n.rowCy(0.5), side: 'left' }, { label: 'shift right 1', delay: 0.8 }).svg;
    body += connector({ x: t.right, y: t.rowCy(1), side: 'right' }, { x: n.left, y: n.rowCy(3), side: 'left' }, { label: 'set bit 27', delay: 0.9 }).svg;
    body += chip(515, 270, 'FULL OUTER JOIN ON user_id', { icon: 'merge', iconVar: '--accent', w: 250, delay: 1.1 });
    body += chip(865, 380, '103: only yesterday → bit 0 today', { icon: 'clock', iconVar: '--amber', w: 290, delay: 1.3 });
    body += chip(865, 424, 'a new user: only today → 1000000', { icon: 'next', iconVar: '--green', w: 290, delay: 1.4 });
    body += caption(VW / 2, 540, 'new bits = (yesterday’s bits >> 1) | (active today << 27). Reads one snapshot and one day, never the whole window.', { delay: 1.6 });
    return done('Building the 8 March snapshot from the 7 March snapshot and 8 March activity');
  }

  /* ── metrics: L1 / L7 / L28 and DAU / WAU / MAU from one scan ──────────── */
  if (view === 'metrics') {
    const s = tableCard(30, 100, { name: 'snapshot 8 Mar', icon: 'layers', tone: 'green', w: 270, delay: 0,
      cols: USERS.map(u => ({ name: u, type: `${BITS8[u]} · L7 ${ACTIVE[u].length}`, key: true })) });
    const f = tableCard(345, 120, { name: 'per row', icon: 'search', tone: 'accent', w: 300, delay: 0.2,
      cols: [
        { name: 'L1', type: 'bits >> 27' },
        { name: 'L7', type: 'BIT_COUNT(bits >> 21)' },
        { name: 'L28', type: 'BIT_COUNT(bits)' },
      ] });
    const m = tableCard(690, 80, { name: 'metrics 8 Mar', icon: 'gauge', tone: 'amber', w: 320, delay: 0.4,
      cols: [
        { name: 'DAU', type: 'COUNTIF(L1 = 1) = 3' },
        { name: 'WAU', type: 'COUNTIF(L7 > 0) = 4' },
        { name: 'MAU', type: 'COUNTIF(L28 > 0) = 4' },
        { name: 'DAU / MAU', type: '3 ÷ 4 = 75%', hot: true },
        { name: 'mean L7', type: '12 ÷ 4 = 3 days' },
      ] });
    body += s.svg + f.svg + m.svg;
    body += connector({ x: s.right, y: s.rowCy(1.5), side: 'right' }, { x: f.left, y: f.rowCy(1), side: 'left' }, { delay: 0.8 }).svg;
    body += connector({ x: f.right, y: f.rowCy(1), side: 'right' }, { x: m.left, y: m.rowCy(2), side: 'left' }, { delay: 0.9 }).svg;
    body += chip(487, 330, 'one partition, one pass, any window ≤ 28', { icon: 'zap', iconVar: '--accent', w: 320, delay: 1.2 });
    body += chip(s.cx, s.bottom + 34, '4 rows read, not 12 + history', { icon: 'check', iconVar: '--green', w: 250, delay: 1.3 });
    body += caption(VW / 2, 540, 'L7 is how many of the last 7 days a user was active. DAU, WAU, MAU and stickiness are counts over those columns.', { delay: 1.5 });
    return done('Deriving L1, L7, L28 and active-user metrics from one snapshot');
  }

  /* ── spine: ROWS counts rows, RANGE counts days; a spine makes them agree ─ */
  if (view === 'spine') {
    const sp = tableCard(40, 80, { name: 'user 102 · sparse', icon: 'clock', tone: 'accent', w: 260, delay: 0,
      cols: [
        { name: '20 Feb', type: 'active' },
        { name: '24 Feb', type: 'active' },
        { name: '2 Mar', type: 'active' },
        { name: '5 Mar', type: 'active' },
        { name: '8 Mar', type: 'active', hot: true },
      ] });
    const dn = tableCard(730, 80, { name: 'spine ⟕ user 102', icon: 'grid', tone: 'green', w: 270, delay: 0.3,
      cols: DAYS.map(d => ({ name: `${d} Mar`, type: ACTIVE['102'].includes(d) ? '1' : '0', hot: d === 8 })) });
    body += sp.svg + dn.svg;
    body += chip(170, 380, 'ROWS 6 PRECEDING → 5 rows', { icon: 'alert', iconVar: '--red', w: 240, delay: 0.9 });
    body += chip(170, 424, 'RANGE 6 days → 3', { icon: 'check', iconVar: '--green', w: 180, delay: 1.0 });
    body += chip(515, 160, 'GENERATE_DATE_ARRAY(2 Mar, 8 Mar)', { icon: 'clock', iconVar: '--green', w: 290, delay: 1.1 });
    body += connector({ x: sp.right, y: sp.rowCy(3), side: 'right' }, { x: dn.left, y: dn.rowCy(3), side: 'left' }, { label: 'LEFT JOIN onto every date', delay: 1.2 }).svg;
    body += chip(dn.cx, dn.bottom + 34, 'dense: 7 rows = 7 days → 3', { icon: 'check', iconVar: '--green', w: 240, delay: 1.4 });
    body += caption(VW / 2, 540, 'On a sparse table a ROWS frame counts the last 7 active rows, which may span weeks. Count days, or make the days dense.', { delay: 1.6 });
    return done('A ROWS window over sparse rows versus a RANGE window and a date spine');
  }

  /* ── chain: every snapshot depends on the one before ───────────────────── */
  if (view === 'chain') {
    const X = [40, 290, 540, 790], W = 210;
    [5, 6, 7, 8].forEach((d, i) => {
      body += cell(X[i], 150, W, 64, `snapshot ${d} Mar`, { tone: '--violet', pct: 18, key: `snap-${d}`, delay: 0.1 + i * 0.12 });
      body += cell(X[i] + 30, 300, W - 60, 44, `activity ${d} Mar`, { tone: '--accent', pct: 14, key: `act-${d}`, delay: 0.3 + i * 0.12 });
      body += `<g class="sc-fade" style="animation-delay:${(0.5 + i * 0.1).toFixed(2)}s"><line x1="${X[i] + W / 2}" y1="300" x2="${X[i] + W / 2}" y2="218" stroke="var(--accent)" stroke-width="2.2"/></g>`;
      if (i < 3) body += `<g class="sc-fade" style="animation-delay:${(0.6 + i * 0.1).toFixed(2)}s"><line x1="${X[i] + W + 4}" y1="182" x2="${X[i + 1] - 6}" y2="182" stroke="var(--violet)" stroke-width="2.4"/><path d="M${X[i + 1] - 12} 176 L${X[i + 1] - 4} 182 L${X[i + 1] - 12} 188" fill="none" stroke="var(--violet)" stroke-width="2.4"/></g>`;
    });
    body += chip(255, 420, 'backfill: one day after another', { icon: 'listOrdered', iconVar: '--amber', w: 270, delay: 1.1 });
    body += chip(255, 464, 'a bug on 6 Mar rides every later day', { icon: 'alert', iconVar: '--red', w: 300, delay: 1.2 });
    body += chip(760, 420, 'late event for 6 Mar → rebuild 6, 7, 8', { icon: 'replay', iconVar: '--amber', w: 320, delay: 1.3 });
    body += chip(760, 464, 'rows = everyone with a bit still set', { icon: 'layers', iconVar: '--violet', w: 300, delay: 1.4 });
    body += caption(VW / 2, 540, 'Cheap to read, but each snapshot is built from the one before it: the chain is the price.', { delay: 1.6 });
    return done('A chain of daily snapshots, each built from the previous one');
  }

  /* ── numbers: rows read per daily refresh ──────────────────────────────── */
  if (view === 'numbers') {
    const items = [
      { t: 'naive L7 · re-read 7 days', v: 70, key: 'bar-7', tone: '--amber' },
      { t: 'naive L28 · re-read 28 days', v: 280, key: 'bar-28', tone: '--amber' },
      { t: 'naive L90 · re-read 90 days', v: 900, key: 'bar-90', tone: '--red' },
      { t: 'cumulative · snapshot + today', v: 40, key: 'bar-cum', tone: '--green' },
    ];
    const X0 = 330, MAXW = 560, Y0 = 120, RH = 64;
    items.forEach((it, i) => {
      const y = Y0 + i * RH;
      body += label(X0 - 16, y + 22, it.t, { anchor: 'end', strong: true, key: `lab-${it.key}`, delay: 0.1 + i * 0.08 });
      body += cell(X0, y, Math.max(30, (it.v / 900) * MAXW), 34, '', { tone: it.tone, pct: 45, key: it.key, delay: 0.3 + i * 0.1, rx: 6 });
      body += label(X0 + Math.max(30, (it.v / 900) * MAXW) + 12, y + 22, `${it.v} M rows`, { anchor: 'start', key: `val-${it.key}`, delay: 0.5 + i * 0.1 });
    });
    body += chip(520, 410, '10 M DAU · 30 M users in the snapshot', { icon: 'sliders', iconVar: '--accent', w: 320, delay: 1.0 });
    body += caption(VW / 2, 470, 'The naive job’s cost grows with the window; the cumulative job reads the same two inputs every day.', { delay: 1.2 });
    return done('Rows read per day by naive window scans and by the cumulative table');
  }

  /* ── recap / default: the pipeline ─────────────────────────────────────── */
  const a = tableCard(30, 120, { name: 'user_activity_daily', icon: 'clock', tone: 'accent', w: 280, delay: 0,
    cols: [
      { name: 'activity_date', type: 'date', key: true },
      { name: 'user_id', type: 'int64', key: true },
      { name: 'events', type: 'int64' },
    ] });
  const c = tableCard(380, 100, { name: 'users_cumulated', icon: 'layers', tone: 'violet', w: 290, delay: 0.2,
    cols: [
      { name: 'snapshot_date', type: 'date', key: true },
      { name: 'user_id', type: 'int64', key: true },
      { name: 'activity_bits', type: '28 bits', hot: true },
      { name: 'last_active_date', type: 'date' },
    ] });
  const m = tableCard(740, 120, { name: 'agg_active_users', icon: 'gauge', tone: 'amber', w: 270, delay: 0.4,
    cols: [
      { name: 'date', type: 'spine', key: true },
      { name: 'dau · wau · mau', type: 'int64' },
      { name: 'dau_over_mau', type: 'float64' },
    ] });
  body += a.svg + c.svg + m.svg;
  body += connector({ x: a.right, y: a.rowCy(1), side: 'right' }, { x: c.left, y: c.rowCy(1), side: 'left' }, { delay: 0.8 }).svg;
  body += connector({ x: c.right, y: c.rowCy(2), side: 'right' }, { x: m.left, y: m.rowCy(1), side: 'left' }, { delay: 0.9 }).svg;
  body += chip(c.cx, c.bottom + 36, 'yesterday ⟗ today, once a day', { icon: 'replay', iconVar: '--violet', w: 260, delay: 1.1 });
  body += chip(a.cx, a.bottom + 36, 'grain: user × active day', { icon: 'grid', iconVar: '--accent', w: 220, delay: 1.2 });
  body += chip(m.cx, m.bottom + 36, 'one row per date, zeros kept', { icon: 'clock', iconVar: '--amber', w: 250, delay: 1.3 });
  body += caption(VW / 2, 540, 'Activity at user × day, folded daily into a 28-day bitmap per user; every active-user metric is one scan of one snapshot.', { delay: 1.5 });
  return done('The active-users pipeline: activity, cumulative snapshot, metrics');
}
