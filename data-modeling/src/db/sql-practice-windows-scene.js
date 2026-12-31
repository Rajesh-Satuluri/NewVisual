/* sql-practice-windows-scene.js — "SQL Practice: Window Functions", on the flat
   schema canvas. Reuses the result GRID, SQL card and sliding frame of the
   theory lesson's scene (sql-window-patterns-scene.js), drawn on the practice
   dataset: users u1–u5, 23 events, 13 payments (total 405, Mar 1–10).

   Every grid row has a data-key, so beats address it as '#key'; SQL card lines
   are rows too ('running total.rows unbounded preceding)').

   Views: 'share', 'latest', 'topn', 'running', 'spine', 'lag', 'sessions',
   'islands', 'lastvalue', 'interview', 'recap'. Unknown → recap. */

import { chip, caption, assemble, VW } from '../engine/schema2d.js';
import { grid, sqlCard, slidingFrame } from './sql-window-patterns-scene.js';

/* the 13 payments: id, user, paid_at, amount */
const PAY = [
  [1, 'u1', 'Mar 1', 20], [2, 'u2', 'Mar 1', 50], [3, 'u1', 'Mar 2', 20], [4, 'u3', 'Mar 2', 35],
  [5, 'u2', 'Mar 3', 50], [6, 'u4', 'Mar 3', 15], [7, 'u1', 'Mar 4', 40], [8, 'u3', 'Mar 5', 60],
  [9, 'u2', 'Mar 6', 25], [10, 'u4', 'Mar 8', 30], [11, 'u1', 'Mar 8', 10], [12, 'u3', 'Mar 9', 45],
  [13, 'u2', 'Mar 10', 5],
];
const TOTAL = 405;

export function renderSqlPracticeWindowsScene(snap) {
  const view = snap.view || 'recap';
  let body = '';
  const done = (aria) => assemble({ slug: 'sql-practice-windows', aria, body, note: snap.note });

  /* ── share: SUM(amount) OVER () puts the grand total on every row ─────── */
  if (view === 'share') {
    body += grid(24, 56, { name: 'payments', icon: 'grid', tone: 'accent',
      cols: [{ h: 'id', w: 44 }, { h: 'user', w: 54 }, { h: 'paid_at', w: 90 }, { h: 'amount', w: 80, end: true }, { h: 'pct_of_total', w: 110, end: true }],
      rows: PAY.map(([id, u, d, a]) => ({ c: [String(id), u, d, String(a), (Math.round(1000 * a / TOTAL) / 10).toFixed(1)], key: 'p' + id, em: id === 8 ? [4] : [] })) }).svg;
    body += sqlCard(470, 56, { name: 'share of total', w: 540, delay: 0.3, lines: [
      'SELECT payment_id, amount,', '  ROUND(100.0 * amount', '    / SUM(amount) OVER (), 1) AS pct_of_total', 'FROM payments'] }).svg;
    body += chip(740, 250, 'OVER () = one window: all 13 rows', { icon: 'layers', iconVar: '--accent', w: 320, delay: 0.8 });
    body += chip(740, 298, 'SUM(amount) OVER () = 405 on every row', { icon: 'scale', iconVar: '--green', w: 350, delay: 0.9 });
    body += chip(740, 346, '100 * 20 / 405 = 4 (integer division)', { icon: 'alert', iconVar: '--red', w: 350, delay: 1.0 });
    body += chip(740, 394, '100.0 * 20 / 405 = 4.94 → 4.9', { icon: 'check', iconVar: '--green', w: 300, delay: 1.1 });
    body += caption(VW / 2, 570, 'A window with an empty OVER () sees the whole result, so each payment can be divided by the total without a join.', { delay: 1.3 });
    return done('Each payment divided by the grand total computed by a window');
  }

  /* ── latest: ROW_NUMBER with a tie-breaker, u3's four events ──────────── */
  if (view === 'latest') {
    body += grid(24, 70, { name: 'events · u3', icon: 'grid', tone: 'accent',
      cols: [{ h: 'event_id', w: 76 }, { h: 'event_ts', w: 150 }, { h: 'type', w: 64 }, { h: 'rn', w: 50, end: true }],
      rows: [
        { c: ['16', 'Mar 4 18:00', 'view', '1'], key: 'e16', em: [3], bg: 'green' },
        { c: ['15', 'Mar 4 18:00', 'view', '2'], key: 'e15' },
        { c: ['17', 'Mar 3 12:30', 'open', '3'], key: 'e17' },
        { c: ['14', 'Mar 2 12:00', 'open', '4'], key: 'e14' },
      ] }).svg;
    body += sqlCard(556, 70, { name: 'latest event', w: 460, delay: 0.3, lines: [
      'SELECT user_id, event_id, event_ts, event_type', 'FROM (SELECT *, ROW_NUMBER() OVER (', '    PARTITION BY user_id',
      '    ORDER BY event_ts DESC, event_id DESC) AS rn', '  FROM events)', 'WHERE rn = 1'] }).svg;
    body += grid(580, 300, { name: 'latest per user', icon: 'check', tone: 'green', delay: 0.7,
      cols: [{ h: 'user', w: 60 }, { h: 'event_id', w: 90, end: true }, { h: 'event_ts', w: 150 }, { h: 'type', w: 80 }],
      rows: [
        { c: ['u1', '7', 'Mar 6 07:45', 'open'], key: 'l-u1' },
        { c: ['u2', '13', 'Mar 4 09:00', 'open'], key: 'l-u2' },
        { c: ['u3', '16', 'Mar 4 18:00', 'view'], key: 'l-u3', hot: true },
        { c: ['u4', '22', 'Mar 7 00:10', 'view'], key: 'l-u4' },
        { c: ['u5', '23', 'Mar 3 14:00', 'open'], key: 'l-u5' },
      ] }).svg;
    body += chip(212, 312, 'MAX(event_ts) join → 15 and 16', { icon: 'alert', iconVar: '--red', w: 300, delay: 1.0 });
    body += chip(212, 360, 'ORDER BY event_id DESC → 17', { icon: 'alert', iconVar: '--red', w: 290, delay: 1.1 });
    body += chip(212, 408, 'tie-breaker → exactly one: 16', { icon: 'check', iconVar: '--green', w: 290, delay: 1.2 });
    body += caption(VW / 2, 570, 'u3’s last event was loaded twice and event 17 arrived late: order by time, break the tie by id, keep rn = 1.', { delay: 1.4 });
    return done('ROW_NUMBER picks one latest event per user despite a duplicate and a late event');
  }

  /* ── topn: three numberings on u1 and u2's payments ───────────────────── */
  if (view === 'topn') {
    const R = [
      ['u1', '7', '40', '1', '1', '1'], ['u1', '1', '20', '2', '2', '2'], ['u1', '3', '20', '3', '2', '2'], ['u1', '11', '10', '4', '4', '3'],
      ['u2', '2', '50', '1', '1', '1'], ['u2', '5', '50', '2', '1', '1'], ['u2', '9', '25', '3', '3', '2'], ['u2', '13', '5', '4', '4', '3'],
    ];
    body += grid(24, 70, { name: 'payments · u1, u2', icon: 'grid', tone: 'accent',
      cols: [{ h: 'user', w: 50 }, { h: 'id', w: 40, end: true }, { h: 'amount', w: 74, end: true }, { h: 'ROW_NUMBER', w: 110, end: true }, { h: 'RANK', w: 64, end: true }, { h: 'DENSE_RANK', w: 110, end: true }],
      rows: R.map((r, i) => ({ c: r, key: 't' + r[1], sep: i === 4, hot: r[1] === '9', em: [5] })) }).svg;
    body += sqlCard(540, 70, { name: 'top two amounts', w: 470, delay: 0.3, lines: [
      'SELECT user_id, payment_id, amount FROM (', '  SELECT *, DENSE_RANK() OVER (', '    PARTITION BY user_id',
      '    ORDER BY amount DESC) AS r', '  FROM payments)', 'WHERE r <= 2'] }).svg;
    body += chip(775, 312, 'ROW_NUMBER ≤ 2 → 8 rows', { icon: 'listOrdered', iconVar: '--accent', w: 260, delay: 0.8 });
    body += chip(775, 360, 'RANK ≤ 2 → 9 rows, u2 loses 25', { icon: 'alert', iconVar: '--red', w: 300, delay: 0.9 });
    body += chip(775, 408, 'DENSE_RANK ≤ 2 → 10 rows', { icon: 'check', iconVar: '--green', w: 260, delay: 1.0 });
    body += caption(VW / 2, 470, 'u2 paid 50 twice: RANK jumps from 1 to 3, so “rank ≤ 2” never reaches the second-highest amount, 25.', { delay: 1.2 });
    return done('ROW_NUMBER, RANK and DENSE_RANK on payments with tied amounts');
  }

  /* ── running: default RANGE frame vs ROWS on the Mar 1 tie ────────────── */
  if (view === 'running') {
    const R = [[1, 'Mar 1', 20, 70, 20], [2, 'Mar 1', 50, 70, 70], [3, 'Mar 2', 20, 125, 90], [4, 'Mar 2', 35, 125, 125],
      [5, 'Mar 3', 50, 190, 175], [6, 'Mar 3', 15, 190, 190], [7, 'Mar 4', 40, 230, 230]];
    const g = grid(24, 70, { name: 'payments, Mar 1–4', icon: 'grid', tone: 'accent',
      cols: [{ h: 'id', w: 40 }, { h: 'paid_at', w: 90 }, { h: 'amount', w: 74, end: true }, { h: 'default frame', w: 124, end: true }, { h: 'ROWS', w: 80, end: true }],
      rows: R.map(([id, d, a, rg, rw], i) => ({ c: [String(id), d, String(a), String(rg), String(rw)], key: 'r' + id, hot: i < 2, em: i < 2 ? [3, 4] : [] })),
      extra: gg => slidingFrame(gg, 2, 2, R.map((_, i) => [0, i]), { key: 'frame', tone: 'green' }) });
    body += g.svg;
    body += chip(g.cx, g.bottom + 30, 'the ROWS frame grows one row at a time', { icon: 'bolt', iconVar: '--green', w: 330, delay: 1.0 });
    body += sqlCard(620, 70, { name: 'running total', w: 396, delay: 0.3, lines: [
      'SUM(amount) OVER (ORDER BY paid_at)', '-- default: RANGE … CURRENT ROW (peers in)',
      'SUM(amount) OVER (ORDER BY paid_at, payment_id', '  ROWS UNBOUNDED PRECEDING)'] }).svg;
    body += chip(818, 266, 'Mar 1: peers → both rows show 70', { icon: 'alert', iconVar: '--red', w: 320, delay: 0.8 });
    body += chip(818, 314, 'ROWS + unique order → 20, then 70', { icon: 'check', iconVar: '--green', w: 320, delay: 0.9 });
    body += chip(818, 362, 'GROUPS frame: peers again', { icon: 'layers', iconVar: '--amber', w: 260, delay: 1.0 });
    body += caption(VW / 2, 520, 'Four days have two payments each. The default frame adds a day’s payments together; ROWS adds them one at a time.', { delay: 1.3 });
    return done('A running total with the default RANGE frame versus a ROWS frame');
  }

  /* ── spine: daily revenue on a date spine, 7-day moving average ────────── */
  if (view === 'spine') {
    const D = [[1, 70, '70.00'], [2, 55, '62.50'], [3, 65, '63.33'], [4, 40, '57.50'], [5, 60, '58.00'], [6, 25, '52.50'],
      [7, 0, '45.00'], [8, 40, '40.71'], [9, 45, '39.29'], [10, 5, '30.71']];
    const g = grid(24, 60, { name: 'daily (on the spine)', icon: 'clock', tone: 'accent',
      cols: [{ h: 'day', w: 84 }, { h: 'revenue', w: 90, end: true }, { h: 'avg_7d', w: 90, end: true }],
      rows: D.map(([d, r, a]) => ({ c: ['Mar ' + d, String(r), a], key: 'd' + d, ghost: d === 7, bg: d === 7 ? 'amber' : null, em: d === 8 ? [2] : [] })),
      extra: gg => slidingFrame(gg, 1, 1, D.map((_, i) => [Math.max(0, i - 6), i]), { key: 'frame' }) });
    body += g.svg;
    body += sqlCard(470, 60, { name: 'moving average', w: 545, delay: 0.3, lines: [
      'WITH RECURSIVE days(day) AS (', "  SELECT '2026-03-01' UNION ALL", "  SELECT date(day, '+1 day') FROM days", "  WHERE day < '2026-03-10'),",
      'daily AS (SELECT d.day, COALESCE(SUM(p.amount), 0) AS revenue', '  FROM days d LEFT JOIN payments p ON p.paid_at = d.day',
      '  GROUP BY d.day)', 'SELECT day, revenue, ROUND(AVG(revenue) OVER (ORDER BY day', '  ROWS BETWEEN 6 PRECEDING AND CURRENT ROW), 2)', 'FROM daily'] }).svg;
    body += chip(742, 392, 'Mar 8: (55+65+40+60+25+0+40) / 7 = 40.71', { icon: 'scale', iconVar: '--green', w: 390, delay: 0.9 });
    body += chip(742, 440, 'no spine → no Mar 7 row, Mar 8 reaches Mar 1', { icon: 'alert', iconVar: '--red', w: 400, delay: 1.0 });
    body += chip(742, 488, 'RANGE 6 PRECEDING on TEXT → wrong, no error', { icon: 'alert', iconVar: '--red', w: 400, delay: 1.1 });
    body += caption(VW / 2, 570, 'A recursive CTE makes one row per calendar day, so “6 rows back” really is “6 days back”, and Mar 7 counts as 0.', { delay: 1.3 });
    return done('A date spine fills the missing day before a 7-day moving average');
  }

  /* ── lag: days since the previous active day ───────────────────────────── */
  if (view === 'lag') {
    const R = [['u1', 'Mar 1', 'NULL', 'NULL'], ['u1', 'Mar 2', 'Mar 1', '1'], ['u1', 'Mar 3', 'Mar 2', '1'], ['u1', 'Mar 5', 'Mar 3', '2'], ['u1', 'Mar 6', 'Mar 5', '1'],
      ['u4', 'Mar 1', 'NULL', 'NULL'], ['u4', 'Mar 5', 'Mar 1', '4'], ['u4', 'Mar 6', 'Mar 5', '1'], ['u4', 'Mar 7', 'Mar 6', '1']];
    body += grid(24, 64, { name: 'active days', icon: 'clock', tone: 'accent',
      cols: [{ h: 'user', w: 50 }, { h: 'day', w: 84 }, { h: 'prev_day', w: 90 }, { h: 'days_since', w: 100, end: true }],
      rows: R.map((r, i) => ({ c: r, key: 'a-' + r[0] + '-' + r[1].replace('Mar ', ''), sep: i === 5, em: [3], hot: r[3] === '4' })) }).svg;
    body += sqlCard(520, 64, { name: 'days since previous', w: 490, delay: 0.3, lines: [
      'WITH active AS (', '  SELECT DISTINCT user_id, date(event_ts) AS day', '  FROM events)', 'SELECT user_id, day,',
      '  julianday(day) - julianday(LAG(day) OVER (', '    PARTITION BY user_id ORDER BY day)) AS days_since_prev', 'FROM active'] }).svg;
    body += grid(520, 316, { name: 'events · u1, Mar 1 (raw)', icon: 'grid', tone: 'rose', delay: 0.6,
      cols: [{ h: 'event_id', w: 76 }, { h: 'event_ts', w: 120 }, { h: 'LAG gap', w: 90, end: true }],
      rows: [{ c: ['1', 'Mar 1 09:00', 'NULL'], key: 'raw1' }, { c: ['2', 'Mar 1 09:10', '0'], key: 'raw2', em: [2] }, { c: ['3', 'Mar 1 11:00', '0'], key: 'raw3', em: [2] }] }).svg;
    body += chip(935, 360, '23 events → 16 days', { icon: 'merge', iconVar: '--green', w: 190, delay: 1.0 });
    body += chip(935, 408, 'raw: 0-day gaps', { icon: 'alert', iconVar: '--red', w: 170, delay: 1.1 });
    body += caption(VW / 2, 560, 'Reduce to one row per user per day first; then LAG reads the previous active day, and the first day gets NULL.', { delay: 1.3 });
    return done('LAG over distinct active days gives the days since the previous visit');
  }

  /* ── sessions: gap > 30 min starts a session; running SUM numbers them ── */
  if (view === 'sessions') {
    const R = [
      ['8', 'u2', 'Mar 1 10:00', '—', '1', '1'], ['9', 'u2', 'Mar 1 10:00', '0', '0', '1'], ['10', 'u2', 'Mar 1 10:30', '30', '0', '1'],
      ['11', 'u2', 'Mar 1 10:45', '15', '0', '1'], ['12', 'u2', 'Mar 2 22:00', '2115', '1', '2'], ['13', 'u2', 'Mar 4 09:00', '2100', '1', '3'],
      ['18', 'u4', 'Mar 1 15:00', '—', '1', '1'], ['19', 'u4', 'Mar 1 15:20', '20', '0', '1'], ['20', 'u4', 'Mar 5 15:00', '5740', '1', '2'],
      ['21', 'u4', 'Mar 6 23:50', '1970', '1', '3'], ['22', 'u4', 'Mar 7 00:10', '20', '0', '3'],
    ];
    body += grid(24, 60, { name: 'events · u2, u4', icon: 'grid', tone: 'accent',
      cols: [{ h: 'id', w: 40 }, { h: 'user', w: 46 }, { h: 'event_ts', w: 120 }, { h: 'gap_min', w: 84, end: true }, { h: 'is_new', w: 70, end: true }, { h: 'session', w: 84, end: true }],
      rows: R.map((r, i) => ({ c: r, key: 's' + r[0], sep: i === 6, hot: r[0] === '10' || r[0] === '22', em: r[4] === '1' ? [4] : [] })) }).svg;
    body += sqlCard(520, 60, { name: 'sessionize', w: 490, delay: 0.3, lines: [
      'CASE WHEN LAG(event_ts) OVER w IS NULL', '  OR unixepoch(event_ts)', '   - unixepoch(LAG(event_ts) OVER w) > 1800',
      '  THEN 1 ELSE 0 END AS is_new', 'SUM(is_new) OVER (PARTITION BY user_id', '  ORDER BY event_ts ROWS UNBOUNDED PRECEDING)'] }).svg;
    body += chip(765, 300, 'u2: gap = 30 min, not > 30 → same session', { icon: 'check', iconVar: '--green', w: 390, delay: 0.8 });
    body += chip(765, 348, '>= 1800 splits it: 17 sessions, not 16', { icon: 'alert', iconVar: '--red', w: 360, delay: 0.9 });
    body += chip(765, 396, 'julianday × 1440 gives 30.0000002', { icon: 'alert', iconVar: '--red', w: 330, delay: 1.0 });
    body += chip(765, 444, 'u4 crosses midnight: one session', { icon: 'clock', iconVar: '--accent', w: 310, delay: 1.1 });
    body += caption(VW / 2, 570, 'Flag a row that starts a session, then a running SUM of the flags numbers the sessions inside each user.', { delay: 1.3 });
    return done('Sessionization with LAG, a 30-minute gap flag and a running sum');
  }

  /* ── islands: julianday(day) − ROW_NUMBER is constant inside a streak ─── */
  if (view === 'islands') {
    const R = [['u1', 'Mar 1', '1', 'Feb 28', 'green'], ['u1', 'Mar 2', '2', 'Feb 28', 'green'], ['u1', 'Mar 3', '3', 'Feb 28', 'green'],
      ['u1', 'Mar 5', '4', 'Mar 1', 'violet'], ['u1', 'Mar 6', '5', 'Mar 1', 'violet'],
      ['u4', 'Mar 1', '1', 'Feb 28', 'amber'], ['u4', 'Mar 5', '2', 'Mar 3', 'accent'], ['u4', 'Mar 6', '3', 'Mar 3', 'accent'], ['u4', 'Mar 7', '4', 'Mar 3', 'accent']];
    body += grid(24, 64, { name: 'active days · u1, u4', icon: 'clock', tone: 'accent',
      cols: [{ h: 'user', w: 50 }, { h: 'day', w: 76 }, { h: 'rn', w: 44, end: true }, { h: 'day − rn', w: 100, end: true }],
      rows: R.map((r, i) => ({ c: r.slice(0, 4), key: 'i-' + r[0] + '-' + r[1].replace('Mar ', ''), bg: r[4], sep: i === 5, em: [3] })) }).svg;
    body += sqlCard(470, 64, { name: 'streaks', w: 545, delay: 0.3, lines: [
      'WITH active AS (SELECT DISTINCT user_id,', '    date(event_ts) AS day FROM events),', 'g AS (SELECT user_id, day, julianday(day)',
      '    - ROW_NUMBER() OVER (PARTITION BY user_id', '      ORDER BY day) AS grp FROM active)',
      'SELECT user_id, MIN(day), MAX(day), COUNT(*) AS days', 'FROM g GROUP BY user_id, grp'] }).svg;
    body += grid(470, 316, { name: 'one row per streak', icon: 'layers', tone: 'green', delay: 0.7,
      cols: [{ h: 'user', w: 56 }, { h: 'streak_start', w: 110 }, { h: 'streak_end', w: 100 }, { h: 'days', w: 56, end: true }],
      rows: [
        { c: ['u1', 'Mar 1', 'Mar 3', '3'], key: 'k-u1a', bg: 'green' }, { c: ['u1', 'Mar 5', 'Mar 6', '2'], key: 'k-u1b', bg: 'violet' },
        { c: ['u4', 'Mar 1', 'Mar 1', '1'], key: 'k-u4a', bg: 'amber' }, { c: ['u4', 'Mar 5', 'Mar 7', '3'], key: 'k-u4b', bg: 'accent' },
      ] }).svg;
    body += chip(930, 360, '8 streaks, 5 users', { icon: 'target', iconVar: '--green', w: 180, delay: 1.0 });
    body += chip(930, 408, 'raw events break runs', { icon: 'alert', iconVar: '--red', w: 196, delay: 1.1 });
    body += caption(VW / 2, 566, 'Inside a streak the day and the row number rise together, so day − rn stays the same: that constant is the streak’s id.', { delay: 1.3 });
    return done('Gaps and islands: login streaks as one row each');
  }

  /* ── lastvalue: the default frame stops at the current row ─────────────── */
  if (view === 'lastvalue') {
    const R = [['Mar 1', '20', '20', '20', '10'], ['Mar 2', '20', '20', '20', '10'], ['Mar 4', '40', '20', '40', '10'], ['Mar 8', '10', '20', '10', '10']];
    const g = grid(24, 80, { name: 'payments · u1', icon: 'grid', tone: 'accent',
      cols: [{ h: 'paid_at', w: 86 }, { h: 'amount', w: 80, end: true }, { h: 'FIRST_VALUE', w: 116, end: true }, { h: 'LAST (default)', w: 136, end: true }, { h: 'LAST (full)', w: 110, end: true }],
      rows: R.map((r, i) => ({ c: r, key: 'v' + i, em: [3] })),
      extra: gg => slidingFrame(gg, 1, 1, R.map((_, i) => [0, i]), { key: 'frame', tone: 'rose' }) });
    body += g.svg;
    body += sqlCard(24, 310, { name: 'first and last', w: 552, delay: 0.3, lines: [
      'SELECT DISTINCT user_id,', '  FIRST_VALUE(amount) OVER w AS first_amount', '  LAST_VALUE(amount) OVER w AS last_amount',
      'FROM payments WINDOW w AS (PARTITION BY user_id', '  ORDER BY paid_at, payment_id ROWS BETWEEN', '  UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING)'] }).svg;
    body += chip(862, 120, 'default frame ends at the current row', { icon: 'alert', iconVar: '--red', w: 316, delay: 0.8 });
    body += chip(862, 168, 'LAST (default) = this row’s amount', { icon: 'alert', iconVar: '--red', w: 320, delay: 0.9 });
    body += chip(862, 216, 'DISTINCT still leaves u1 with 3 rows', { icon: 'listOrdered', iconVar: '--amber', w: 316, delay: 1.0 });
    body += chip(862, 344, 'full frame → 20 and 10, one row', { icon: 'check', iconVar: '--green', w: 300, delay: 1.1 });
    body += chip(862, 392, 'or FIRST_VALUE over ORDER BY … DESC', { icon: 'check', iconVar: '--green', w: 316, delay: 1.2 });
    body += caption(VW / 2, 566, 'With ORDER BY, the frame runs from the first row to the current one, so LAST_VALUE only ever sees as far as itself.', { delay: 1.4 });
    return done('LAST_VALUE with the default frame returns the current row');
  }

  /* ── interview: top spender per country + share; first → second payment ─ */
  if (view === 'interview') {
    body += grid(24, 64, { name: 'spend per user', icon: 'grid', tone: 'accent',
      cols: [{ h: 'country', w: 70 }, { h: 'user', w: 50 }, { h: 'total', w: 64, end: true }, { h: 'rk', w: 44, end: true }, { h: 'country_total', w: 120, end: true }, { h: 'pct', w: 66, end: true }],
      rows: [
        { c: ['US', 'u2', '130', '1', '220', '59.1'], key: 'c-u2', bg: 'green', em: [5] },
        { c: ['US', 'u1', '90', '2', '220', '40.9'], key: 'c-u1' },
        { c: ['DE', 'u3', '140', '1', '185', '75.7'], key: 'c-u3', bg: 'green', em: [5], sep: true },
        { c: ['DE', 'u4', '45', '2', '185', '24.3'], key: 'c-u4' },
      ] }).svg;
    body += sqlCard(24, 290, { name: 'top spender per country', w: 452, delay: 0.3, lines: [
      'WITH t AS (SELECT u.country, p.user_id,', '    SUM(p.amount) AS total FROM payments p', '    JOIN users u ON u.user_id = p.user_id',
      '    GROUP BY u.country, p.user_id)', 'SELECT *, RANK() OVER (PARTITION BY country', '    ORDER BY total DESC) AS rk,', '  SUM(total) OVER (PARTITION BY country)'] }).svg;
    body += grid(650, 64, { name: 'first → second payment', icon: 'clock', tone: 'violet', delay: 0.6,
      cols: [{ h: 'user', w: 56 }, { h: 'first', w: 84 }, { h: 'second', w: 84 }, { h: 'days', w: 64, end: true }],
      rows: [
        { c: ['u1', 'Mar 1', 'Mar 2', '1'], key: 'f-u1' }, { c: ['u2', 'Mar 1', 'Mar 3', '2'], key: 'f-u2' },
        { c: ['u3', 'Mar 2', 'Mar 5', '3'], key: 'f-u3' }, { c: ['u4', 'Mar 3', 'Mar 8', '5'], key: 'f-u4' },
      ] }).svg;
    body += chip(810, 304, 'share of the country: 130 / 220, not / 405', { icon: 'scale', iconVar: '--accent', w: 390, delay: 0.9 });
    body += chip(810, 352, 'rn = 1 and rn = 2, not MIN and MAX', { icon: 'listOrdered', iconVar: '--violet', w: 340, delay: 1.0 });
    body += chip(810, 400, 'u5 never paid → no row', { icon: 'alert', iconVar: '--amber', w: 230, delay: 1.1 });
    body += caption(VW / 2, 566, 'Interview questions stack the patterns: aggregate to the grain first, then window over the aggregates.', { delay: 1.3 });
    return done('Two interview questions: top spender per country and days to second payment');
  }

  /* ── recap: pattern → trap cheat sheet ─────────────────────────────────── */
  body += grid(84, 56, { name: 'what each task tested', icon: 'book', tone: 'accent',
    cols: [{ h: 'pattern', w: 180 }, { h: 'window', w: 330 }, { h: 'the trap', w: 360 }],
    rows: [
      { c: ['share of total', 'SUM(amount) OVER ()', 'integer division'], key: 'x-share' },
      { c: ['latest per user', 'ROW_NUMBER … = 1', 'tied timestamps, late event'], key: 'x-latest' },
      { c: ['top 2 amounts', 'DENSE_RANK ≤ 2', 'RANK skips after a tie'], key: 'x-top' },
      { c: ['running total', 'ROWS UNBOUNDED PRECEDING', 'default RANGE adds peers'], key: 'x-run' },
      { c: ['7-day average', 'date spine + ROWS 6 PRECEDING', 'missing day, RANGE on TEXT'], key: 'x-avg' },
      { c: ['days since last', 'LAG over distinct days', 'several events per day'], key: 'x-lag' },
      { c: ['sessions', 'LAG flag + running SUM', '> vs >=, float minutes'], key: 'x-sess' },
      { c: ['streaks', 'julianday(day) − ROW_NUMBER', 'raw events, not days'], key: 'x-isl' },
      { c: ['first / last', 'LAST_VALUE + full frame', 'default frame stops here'], key: 'x-last' },
    ] }).svg;
  body += chip(VW / 2, 450, 'grain first, then the window', { icon: 'layers', iconVar: '--accent', w: 280, delay: 1.0 });
  body += chip(VW / 2, 498, 'unique ORDER BY → deterministic answer', { icon: 'check', iconVar: '--green', w: 360, delay: 1.1 });
  body += caption(VW / 2, 566, 'Every task was one window plus one trap: ties, gaps, peers, frames and the grain of the rows going in.', { delay: 1.3 });
  return done('A cheat sheet of the window patterns practised and their traps');
}
