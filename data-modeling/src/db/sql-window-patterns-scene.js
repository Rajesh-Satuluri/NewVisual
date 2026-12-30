/* sql-window-patterns-scene.js — "SQL Patterns on the Model", on the flat schema
   canvas (engine/schema2d.js). The hero is a small result GRID: real sample rows
   (user u7's daily minutes) with the window function's output columns beside
   them, so the learner sees rows kept, numbered, ranked, framed and lagged.
   The 'frame' view animates the ROWS frame sliding down the table.

   Every grid row is a `g.sc-row` with a data-key, so beats address it as
   '#key'; SQL cards are rows too ('window query.partition by user_id').

   Views: 'anatomy', 'latest', 'rank', 'frame', 'lag', 'islands', 'selfjoin',
   'myth', 'recap'. Unknown → recap. */

import { chip, caption, assemble, esc, VW } from '../engine/schema2d.js';
import { icon } from '../engine/icons.js';

const HEAD = 42, COLH = 26, ROW = 30, PADL = 14, LINE = 24;
const TONE = { slate: '--ink-2', accent: '--accent', amber: '--amber', green: '--green', violet: '--violet', rose: '--red' };
const tv = t => TONE[t] || TONE.accent;

function glyph(name, x, y, size, varName) {
  return (icon(name) || '').replace('<svg', `<svg x="${x}" y="${y}" width="${size}" height="${size}" style="color:var(${varName})"`);
}
function roundedTop(x, y, w, h, r) {
  return `M${x} ${y + h} V${y + r} a${r} ${r} 0 0 1 ${r} ${-r} H${x + w - r} a${r} ${r} 0 0 1 ${r} ${r} V${y + h} Z`;
}
export function cardShell(x, y, w, h, name, ic, tone, delay) {
  let s = `<rect class="sc-card" x="${x}" y="${y}" width="${w}" height="${h}" rx="13" filter="url(#sc-shadow)"/>`;
  s += `<path class="sc-head" d="${roundedTop(x, y, w, HEAD, 13)}" fill="color-mix(in srgb, var(${tv(tone)}) 15%, var(--surface))"/>`;
  s += `<path class="sc-stripe" d="${roundedTop(x, y, w, 4, 13)}" fill="var(${tv(tone)})"/>`;
  s += glyph(ic || 'grid', x + 14, y + HEAD / 2 - 9, 18, tv(tone));
  s += `<text class="sc-ename" x="${x + 40}" y="${y + HEAD / 2 + 6}">${esc(name)}</text>`;
  return s;
}

/* ── a data GRID: a table card with column headers and sample rows ─────────
   o: { name, icon, tone, delay, cols: [{ h, w, end }], rows: [{ c: [...], key,
        hot, sep, bg, ghost, em: [colIdx] }], extra(g) → svg inside the card }
   A cell is a string or { t, key, bg } (key → data-key on that cell's text, so
   a beat can relabel it; bg → a tinted cell). ghost → the row starts as a
   ghost a beat can `fill`. The first cell is the row's name (beats target
   '#key' when names repeat). Exported for the sibling Product Analytics scenes. */
export function grid(x, y, o) {
  const cols = o.cols, rows = o.rows, delay = o.delay || 0;
  const w = PADL + cols.reduce((a, c) => a + c.w, 0) + 8;
  const h = HEAD + COLH + rows.length * ROW + 6;
  const colX = []; let cx = x + PADL; cols.forEach(c => { colX.push(cx); cx += c.w; });
  const rowTop = i => y + HEAD + COLH + i * ROW;
  const g = { x, y, w, h, left: x, right: x + w, top: y, bottom: y + h, cx: x + w / 2, rowTop, rowCy: i => rowTop(i) + ROW / 2, colX: i => colX[i], colW: i => cols[i].w };
  let s = `<g class="sc-rise" style="animation-delay:${delay}s">`;
  s += cardShell(x, y, w, h, o.name, o.icon, o.tone, delay);
  cols.forEach((c, j) => {
    const tx = c.end ? colX[j] + c.w - 10 : colX[j];
    s += `<text class="sc-rowtype" x="${tx}" y="${y + HEAD + 17}"${c.end ? ' text-anchor="end"' : ''} style="font-weight:700">${esc(c.h)}</text>`;
  });
  s += `<line class="sc-div" x1="${x + 10}" y1="${y + HEAD + COLH - 1}" x2="${x + w - 10}" y2="${y + HEAD + COLH - 1}" style="stroke:var(--line-2)"/>`;
  rows.forEach((r, i) => {
    const top = rowTop(i), mid = top + ROW / 2;
    const d = (delay + 0.12 + i * 0.06).toFixed(2);
    s += `<g class="sc-row${r.ghost ? ' is-ghost' : ''}" style="animation-delay:${d}s"${r.key ? ` data-key="${r.key}"` : ''}>`;
    s += `<rect x="${x + 1.2}" y="${top}" width="${w - 2.4}" height="${ROW}" fill="none"/>`;
    if (r.hot) s += `<rect class="sc-rowhot" x="${x + 1.2}" y="${top}" width="${w - 2.4}" height="${ROW}"/>`;
    if (r.bg) s += `<rect x="${x + 6}" y="${top + 2}" width="${w - 12}" height="${ROW - 4}" rx="6" fill="color-mix(in srgb, var(${tv(r.bg)}) 14%, transparent)"/>`;
    if (i > 0) s += `<line class="sc-div" x1="${x + 12}" y1="${top}" x2="${x + w - 12}" y2="${top}"${r.sep ? ' style="stroke:var(--accent);stroke-width:2"' : ''}/>`;
    r.c.forEach((cell, j) => {
      const c = cols[j];
      const o2 = typeof cell === 'object' && cell ? cell : { t: cell };
      const v = o2.t;
      if (o2.bg) s += `<rect x="${colX[j] - 6}" y="${top + 3}" width="${c.w - 2}" height="${ROW - 6}" rx="6" fill="color-mix(in srgb, var(${tv(o2.bg)}) 18%, transparent)"/>`;
      const tx = c.end ? colX[j] + c.w - 10 : colX[j];
      const em = (r.em || []).includes(j);
      const cls = j === 0 ? 'sc-rowname' : 'sc-rowtype';
      const st = j === 0 ? '' : em ? ' style="fill:var(--ink);font-weight:700"' : '';
      s += `<text class="${cls}" x="${tx}" y="${mid + 5}"${c.end ? ' text-anchor="end"' : ''}${st}${o2.key ? ` data-key="${o2.key}"` : ''}>${esc(v)}</text>`;
    });
    s += `</g>`;
  });
  if (o.extra) s += o.extra(g);
  s += `</g>`;
  g.svg = s;
  return g;
}

/* ── a SQL card: monospace lines, each a targetable row ─────────────────── */
export function sqlCard(x, y, o) {
  const lines = o.lines, delay = o.delay || 0, w = o.w || 420;
  const h = HEAD + lines.length * LINE + 12;
  let s = `<g class="sc-rise" style="animation-delay:${delay}s">`;
  s += cardShell(x, y, w, h, o.name || 'query', 'search', o.tone || 'violet', delay);
  lines.forEach((ln, i) => {
    const ind = ln.length - ln.trimStart().length;
    const cy = y + HEAD + 6 + i * LINE + LINE / 2;
    const d = (delay + 0.15 + i * 0.05).toFixed(2);
    s += `<g class="sc-row" style="animation-delay:${d}s">`;
    s += `<text class="sc-rowname" x="${x + 16 + ind * 7.5}" y="${cy + 4.5}" style="font:500 12.5px var(--mono, ui-monospace)">${esc(ln.trim())}</text>`;
    s += `</g>`;
  });
  s += `</g>`;
  return { svg: s, x, y, w, h, left: x, right: x + w, top: y, bottom: y + h, cx: x + w / 2 };
}

/* a frame outline that slides down a grid column, one row per tick (SMIL) */
export function slidingFrame(g, col0, col1, spans, opts = {}) {
  const x = g.colX(col0) - 6, w = g.colX(col1) + g.colW(col1) - x + 2;
  const ys = spans.map(([a]) => g.rowTop(a) + 2).join(';');
  const hs = spans.map(([a, b]) => (b - a + 1) * ROW - 4).join(';');
  const kt = spans.map((_, i) => (i / spans.length).toFixed(4)).join(';');
  const dur = (spans.length * 1.3).toFixed(1) + 's';
  const col = opts.tone ? `var(${tv(opts.tone)})` : 'var(--accent)';
  return `<rect${opts.key ? ` data-key="${opts.key}"` : ''} x="${x}" y="${g.rowTop(spans[0][0]) + 2}" width="${w}" height="${ROW - 4}" rx="7" fill="color-mix(in srgb, ${col} 10%, transparent)" stroke="${col}" stroke-width="2.2">`
    + `<animate attributeName="y" values="${ys}" keyTimes="${kt}" calcMode="discrete" dur="${dur}" repeatCount="indefinite"/>`
    + `<animate attributeName="height" values="${hs}" keyTimes="${kt}" calcMode="discrete" dur="${dur}" repeatCount="indefinite"/></rect>`;
}

/* ── shared sample data: user u7's daily minutes (Mar 4 has no row) ─────── */
const U7 = [
  ['Mar 1', 30], ['Mar 2', 45], ['Mar 3', 20], ['Mar 5', 50], ['Mar 6', 40], ['Mar 7', 10],
];
const KEY = d => 'd' + d.replace('Mar ', '');

export function renderSqlWindowPatternsScene(snap) {
  const view = snap.view || 'recap';
  let body = '';
  const done = (aria) => assemble({ slug: 'sql-window-patterns', aria, body, note: snap.note });

  /* ── anatomy: a window keeps every row; GROUP BY collapses them ──────── */
  if (view === 'anatomy') {
    const rows = U7.map(([d, m], i) => ({ c: ['u7', d, String(m), '195'], key: 'u7-' + KEY(d), em: [3] }));
    [['Mar 1', 60], ['Mar 2', 50], ['Mar 4', 30]].forEach(([d, m], i) =>
      rows.push({ c: ['u9', d, String(m), '140'], key: 'u9-' + KEY(d), em: [3], sep: i === 0 }));
    const g = grid(24, 78, { name: 'daily_usage', icon: 'grid', tone: 'accent', rows,
      cols: [{ h: 'user_id', w: 64 }, { h: 'day', w: 84 }, { h: 'minutes', w: 90, end: true }, { h: 'user_total', w: 110, end: true }] });
    body += g.svg;
    body += sqlCard(600, 78, { name: 'window query', w: 416, delay: 0.3, lines: [
      'SELECT user_id, day, minutes,', '  SUM(minutes) OVER (', '    PARTITION BY user_id', '  ) AS user_total', 'FROM daily_usage'] }).svg;
    body += grid(600, 290, { name: 'GROUP BY user_id', icon: 'layers', tone: 'amber', delay: 0.6,
      cols: [{ h: 'user_id', w: 100 }, { h: 'SUM(minutes)', w: 140, end: true }],
      rows: [{ c: ['u7', '195'], key: 'g-u7' }, { c: ['u9', '140'], key: 'g-u9' }] }).svg;
    body += chip(731, 456, 'GROUP BY: 2 rows out', { icon: 'merge', iconVar: '--amber', w: 210, delay: 1.0 });
    body += chip(731, 498, 'window: all 9 rows kept', { icon: 'check', iconVar: '--green', w: 220, delay: 1.1 });
    body += caption(VW / 2, 560, 'OVER (PARTITION BY …) computes across a group of rows but hands every input row back, with the result beside it.', { delay: 1.3 });
    return done('A window function keeps all rows while GROUP BY collapses them');
  }

  /* ── latest: ROW_NUMBER … = 1 for latest-row-per-key and dedupe ──────── */
  if (view === 'latest') {
    const g = grid(40, 78, { name: 'plan_history', icon: 'grid', tone: 'accent',
      cols: [{ h: 'user_id', w: 70 }, { h: 'plan', w: 70 }, { h: 'updated_at', w: 110 }, { h: 'rn', w: 50, end: true }],
      rows: [
        { c: ['u7', 'team', 'Mar 2', '1'], key: 'u7-team', em: [3] },
        { c: ['u7', 'pro', 'Feb 10', '2'], key: 'u7-pro' },
        { c: ['u7', 'free', 'Jan 4', '3'], key: 'u7-free' },
        { c: ['u9', 'pro', 'Mar 5', '1'], key: 'u9-pro', em: [3], sep: true },
        { c: ['u9', 'pro', 'Mar 5', '2'], key: 'u9-dup' },
        { c: ['u9', 'free', 'Jan 9', '3'], key: 'u9-free' },
      ] });
    body += g.svg;
    body += sqlCard(560, 78, { name: 'latest plan', w: 450, delay: 0.3, lines: [
      'SELECT user_id, plan, updated_at', 'FROM plan_history', 'QUALIFY ROW_NUMBER() OVER (', '  PARTITION BY user_id',
      '  ORDER BY updated_at DESC, _loaded_at DESC', ') = 1'] }).svg;
    body += grid(560, 320, { name: 'current_plan', icon: 'check', tone: 'green', delay: 0.7,
      cols: [{ h: 'user_id', w: 80 }, { h: 'plan', w: 80 }, { h: 'updated_at', w: 110 }],
      rows: [{ c: ['u7', 'team', 'Mar 2'], key: 'cur-u7' }, { c: ['u9', 'pro', 'Mar 5'], key: 'cur-u9' }] }).svg;
    body += chip(785, 484, 'rn = 1 → one row per user', { icon: 'key', iconVar: '--amber', w: 230, delay: 1.0 });
    body += chip(785, 524, 'Postgres: DISTINCT ON', { icon: 'database', iconVar: '--accent', w: 210, delay: 1.1 });
    body += caption(VW / 2, 575, 'Number the rows inside each key, newest first, and keep rn = 1: the latest version wins and an exact duplicate drops out.', { delay: 1.3 });
    return done('ROW_NUMBER keeps the latest row per user');
  }

  /* ── rank: ROW_NUMBER vs RANK vs DENSE_RANK on a tie ──────────────────── */
  if (view === 'rank') {
    body += grid(40, 100, { name: 'weekly_minutes · US', icon: 'grid', tone: 'accent',
      cols: [{ h: 'user_id', w: 80 }, { h: 'minutes', w: 90, end: true }, { h: 'ROW_NUMBER', w: 120, end: true }, { h: 'RANK', w: 80, end: true }, { h: 'DENSE_RANK', w: 120, end: true }],
      rows: [
        { c: ['u7', '195', '1', '1', '1'], key: 'r-u7' },
        { c: ['u9', '140', '2', '2', '2'], key: 'r-u9', hot: true },
        { c: ['u3', '140', '3', '2', '2'], key: 'r-u3', hot: true },
        { c: ['u5', '90', '4', '4', '3'], key: 'r-u5' },
      ] }).svg;
    body += sqlCard(40, 340, { name: 'top 2 per country', w: 512, delay: 0.4, lines: [
      'QUALIFY RANK() OVER (', '  PARTITION BY country', '  ORDER BY minutes DESC) <= 2'] }).svg;
    body += chip(845, 140, 'top 2 · ROW_NUMBER → 2 rows', { icon: 'listOrdered', iconVar: '--accent', w: 300, delay: 0.8 });
    body += chip(845, 190, 'top 2 · RANK → 3 rows, tie kept', { icon: 'scale', iconVar: '--amber', w: 300, delay: 0.9 });
    body += chip(845, 240, 'top 3 · DENSE_RANK → 4 rows', { icon: 'layers', iconVar: '--violet', w: 300, delay: 1.0 });
    body += chip(845, 300, 'u9 = u3 = 140 minutes', { icon: 'alert', iconVar: '--red', w: 230, delay: 1.1 });
    body += caption(VW / 2, 530, 'Same ORDER BY, three numberings: they agree until two rows tie, and then “top N” means three different things.', { delay: 1.3 });
    return done('ROW_NUMBER, RANK and DENSE_RANK on tied rows');
  }

  /* ── frame: running total + moving averages, a frame sliding down ─────── */
  if (view === 'frame') {
    const run = [30, 75, 95, 145, 185, 195];
    const a3r = ['30.0', '37.5', '31.7', '38.3', '36.7', '33.3'];
    const a3d = ['30.0', '37.5', '31.7', '35.0', '45.0', '33.3'];
    const spans = U7.map((_, i) => [Math.max(0, i - 2), i]);
    const g = grid(24, 90, { name: 'daily_usage · u7', icon: 'grid', tone: 'accent',
      cols: [{ h: 'day', w: 70 }, { h: 'minutes', w: 80, end: true }, { h: 'running', w: 90, end: true }, { h: 'avg_3_rows', w: 105, end: true }, { h: 'avg_3_days', w: 105, end: true }],
      rows: U7.map(([d, m], i) => ({ c: [d, String(m), String(run[i]), a3r[i], a3d[i]], key: KEY(d), em: i === 3 ? [3, 4] : [] })),
      extra: gg => slidingFrame(gg, 1, 1, spans, { key: 'frame' }) + slidingFrame(gg, 3, 3, U7.map((_, i) => [i, i]), { key: 'frame-out', tone: 'amber' }) });
    body += g.svg;
    body += sqlCard(680, 90, { name: 'frames', w: 330, delay: 0.3, lines: [
      'SUM(minutes) OVER (ORDER BY day', '  ROWS UNBOUNDED PRECEDING)', 'AVG(minutes) OVER (ORDER BY day', '  ROWS BETWEEN 2 PRECEDING', '  AND CURRENT ROW)'] }).svg;
    body += chip(845, 300, 'ROWS: the last 3 rows', { icon: 'listOrdered', iconVar: '--accent', w: 230, delay: 0.9 });
    body += chip(845, 350, 'RANGE: the last 3 calendar days', { icon: 'clock', iconVar: '--amber', w: 290, delay: 1.0 });
    body += chip(g.cx, g.bottom + 34, 'the frame slides one row at a time', { icon: 'bolt', iconVar: '--accent', w: 300, delay: 1.1 });
    body += caption(VW / 2, 520, 'Mar 4 has no row, so on Mar 5 “the last 3 rows” reach back to Mar 2 while “the last 3 days” cover only Mar 3–5.', { delay: 1.3 });
    return done('A window frame sliding down daily rows to compute a running total and moving averages');
  }

  /* ── lag: LAG / LEAD for day-over-day change ───────────────────────────── */
  if (view === 'lag') {
    const prev = ['NULL', '30', '45', '20', '50', '40'];
    const chg = ['NULL', '+15', '−25', '+30', '−10', '−30'];
    const gap = ['NULL', '1', '1', '2', '1', '1'];
    body += grid(24, 90, { name: 'daily_usage · u7', icon: 'grid', tone: 'accent',
      cols: [{ h: 'day', w: 70 }, { h: 'minutes', w: 80, end: true }, { h: 'prev', w: 70, end: true }, { h: 'change', w: 80, end: true }, { h: 'days_since', w: 100, end: true }],
      rows: U7.map(([d, m], i) => ({ c: [d, String(m), prev[i], chg[i], gap[i]], key: KEY(d), hot: i === 3, em: i === 3 ? [4] : [] })) }).svg;
    body += sqlCard(640, 90, { name: 'day over day', w: 370, delay: 0.3, lines: [
      'minutes - LAG(minutes) OVER w', '  AS change,', 'day - LAG(day) OVER w AS days_since', 'WINDOW w AS (PARTITION BY user_id', '            ORDER BY day)'] }).svg;
    body += chip(825, 300, 'LAG = previous row, not previous day', { icon: 'alert', iconVar: '--red', w: 330, delay: 0.9 });
    body += chip(825, 350, 'densify with a date spine first', { icon: 'grid', iconVar: '--green', w: 290, delay: 1.0 });
    body += chip(825, 400, 'LEAD(day) = the next visit', { icon: 'next', iconVar: '--accent', w: 250, delay: 1.1 });
    body += caption(VW / 2, 500, 'LAG reads one row back inside the partition. On Mar 5 that row is Mar 3, so “+30” is a two-day change.', { delay: 1.3 });
    return done('LAG and LEAD reading the previous and next row');
  }

  /* ── islands: consecutive-day streaks via day − ROW_NUMBER ─────────────── */
  if (view === 'islands') {
    const grp = ['Feb 28', 'Feb 28', 'Feb 28', 'Mar 1', 'Mar 1', 'Mar 1'];
    body += grid(24, 90, { name: 'logins · u7', icon: 'grid', tone: 'accent',
      cols: [{ h: 'day', w: 80 }, { h: 'rn', w: 60, end: true }, { h: 'day − rn', w: 110, end: true }],
      rows: U7.map(([d], i) => ({ c: [d, String(i + 1), grp[i]], key: KEY(d), bg: i < 3 ? 'green' : 'violet', em: [2] })) }).svg;
    body += sqlCard(420, 90, { name: 'streaks query', w: 590, delay: 0.3, lines: [
      'WITH g AS (', '  SELECT user_id, day, day - (ROW_NUMBER() OVER (', '    PARTITION BY user_id ORDER BY day))::int AS grp',
      '  FROM (SELECT DISTINCT user_id, day FROM logins) d)', 'SELECT user_id, MIN(day) AS start_day,', '  MAX(day) AS end_day, COUNT(*) AS days',
      'FROM g GROUP BY user_id, grp'] }).svg;
    body += grid(420, 340, { name: 'streaks', icon: 'layers', tone: 'green', delay: 0.8,
      cols: [{ h: 'grp', w: 90 }, { h: 'start_day', w: 90 }, { h: 'end_day', w: 90 }, { h: 'days', w: 60, end: true }],
      rows: [{ c: ['Feb 28', 'Mar 1', 'Mar 3', '3'], key: 'isl-1', bg: 'green' }, { c: ['Mar 1', 'Mar 5', 'Mar 7', '3'], key: 'isl-2', bg: 'violet' }] }).svg;
    body += chip(591, 512, 'longest streak: 3 days', { icon: 'target', iconVar: '--green', w: 210, delay: 1.1 });
    body += caption(VW / 2, 565, 'Inside a run of consecutive days, day and row number rise together, so day − rn is constant: that constant names the island.', { delay: 1.3 });
    return done('Gaps and islands: consecutive login streaks');
  }

  /* ── selfjoin: triangle of pairs vs one ordered pass ───────────────────── */
  if (view === 'selfjoin') {
    const x = 40, y = 90, cell = 38, lx = x + 80, ty = y + HEAD + 26;
    const w = 80 + cell * 6 + 16, h = HEAD + 26 + cell * 6 + 12;
    let m = `<g class="sc-rise">` + cardShell(x, y, w, h, 'self-join pairs', 'merge', 'rose', 0);
    U7.forEach(([d], j) => { m += `<text class="sc-rowtype" x="${lx + j * cell + cell / 2}" y="${y + HEAD + 18}" text-anchor="middle" style="font-weight:700">${d.replace('Mar ', '')}</text>`; });
    U7.forEach(([d], i) => {
      m += `<text class="sc-rowtype" x="${x + 16}" y="${ty + i * cell + cell / 2 + 4}">${d}</text>`;
      U7.forEach((_, j) => {
        const on = j <= i;
        m += `<rect x="${lx + j * cell + 3}" y="${ty + i * cell + 3}" width="${cell - 6}" height="${cell - 6}" rx="6" fill="${on ? 'color-mix(in srgb, var(--red) 24%, var(--surface))' : 'none'}" stroke="var(--line-2)" stroke-width="1"/>`;
      });
    });
    m += `</g>`;
    body += m;
    const run = [30, 75, 95, 145, 185, 195];
    const g = grid(430, 90, { name: 'window: one pass', icon: 'bolt', tone: 'green', delay: 0.4,
      cols: [{ h: 'day', w: 80 }, { h: 'minutes', w: 80, end: true }, { h: 'running', w: 100, end: true }],
      rows: U7.map(([d, mm], i) => ({ c: [d, String(mm), String(run[i])], key: KEY(d) })),
      extra: gg => slidingFrame(gg, 0, 2, U7.map((_, i) => [i, i]), { key: 'pass', tone: 'green' }) });
    body += g.svg;
    body += chip(870, 150, 'self-join: n(n+1)/2 rows', { icon: 'alert', iconVar: '--red', w: 230, delay: 0.9 });
    body += chip(870, 200, 'window: n rows, one sort', { icon: 'check', iconVar: '--green', w: 230, delay: 1.0 });
    body += chip(x + w / 2, y + h + 28, '6 rows → 21 pairs', { icon: 'grid', iconVar: '--red', w: 190, delay: 1.1 });
    body += sqlCard(430, 380, { name: 'running total, the old way', w: 570, delay: 0.6, lines: [
      'SELECT a.day, SUM(b.minutes) AS running', 'FROM daily_usage a JOIN daily_usage b', '  ON b.user_id = a.user_id AND b.day <= a.day', 'GROUP BY a.day'] }).svg;
    body += caption(VW / 2, 572, 'The inequality self-join materialises a triangle of pairs; the window sorts once and walks the rows in order.', { delay: 1.3 });
    return done('A self-join triangle of row pairs versus one window pass');
  }

  /* ── myth: the default frame with ORDER BY is RANGE, not ROWS ──────────── */
  if (view === 'myth') {
    body += grid(40, 110, { name: 'sessions · u7', icon: 'grid', tone: 'accent',
      cols: [{ h: 'day', w: 80 }, { h: 'minutes', w: 90, end: true }, { h: 'default frame', w: 150, end: true }, { h: 'ROWS', w: 90, end: true }],
      rows: [
        { c: ['Mar 1', '30', '30', '30'], key: 's1' },
        { c: ['Mar 2', '25', '75', '55'], key: 's2', hot: true, em: [2] },
        { c: ['Mar 2', '20', '75', '75'], key: 's3', hot: true, em: [2] },
        { c: ['Mar 3', '20', '95', '95'], key: 's4' },
      ] }).svg;
    body += sqlCard(600, 110, { name: 'what the default means', w: 410, delay: 0.3, lines: [
      'SUM(minutes) OVER (ORDER BY day)', '-- = RANGE BETWEEN UNBOUNDED', '--   PRECEDING AND CURRENT ROW', 'SUM(minutes) OVER (ORDER BY day,', '  session_id ROWS UNBOUNDED PRECEDING)'] }).svg;
    body += chip(805, 330, 'peers (same day) share one total', { icon: 'alert', iconVar: '--red', w: 310, delay: 0.9 });
    body += chip(805, 380, 'ROWS + unique ORDER BY = true running total', { icon: 'check', iconVar: '--green', w: 390, delay: 1.0 });
    body += caption(VW / 2, 500, 'Two sessions on Mar 2 are peers under ORDER BY day, so the default RANGE frame adds both before showing either.', { delay: 1.3 });
    return done('The default window frame treats ties as peers');
  }

  /* ── recap: a cheat sheet of the patterns ──────────────────────────────── */
  body += grid(60, 90, { name: 'pattern cheat sheet', icon: 'book', tone: 'accent',
    cols: [{ h: 'pattern', w: 200 }, { h: 'window', w: 330 }, { h: 'watch out for', w: 330 }],
    rows: [
      { c: ['latest per key', 'ROW_NUMBER() … = 1', 'tie-break the ORDER BY'], key: 'p-latest' },
      { c: ['top-N per group', 'RANK / DENSE_RANK', 'ties change the row count'], key: 'p-top' },
      { c: ['running total', 'SUM … ROWS UNBOUNDED PRECEDING', 'default frame is RANGE'], key: 'p-run' },
      { c: ['moving average', 'AVG … ROWS n PRECEDING', 'rows ≠ days when dates gap'], key: 'p-avg' },
      { c: ['day-over-day', 'LAG / LEAD', 'previous row, not previous day'], key: 'p-lag' },
      { c: ['streaks', 'day − ROW_NUMBER', 'one row per day first'], key: 'p-isl' },
    ] }).svg;
  body += chip(VW / 2, 400, 'windows keep rows · GROUP BY collapses them', { icon: 'layers', iconVar: '--accent', w: 400, delay: 1.0 });
  body += chip(VW / 2, 450, 'filter a window with QUALIFY or a subquery', { icon: 'search', iconVar: '--violet', w: 390, delay: 1.1 });
  body += caption(VW / 2, 530, 'Six patterns, one mechanism: partition, order, frame, then read the rows around each row.', { delay: 1.3 });
  return done('A cheat sheet of window-function patterns');
}
