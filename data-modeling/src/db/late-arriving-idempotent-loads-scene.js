/* late-arriving-idempotent-loads-scene.js — "Late Data & Idempotent Loads", on
   the flat schema canvas (engine/schema2d.js), reusing the result-grid and SQL
   card helpers of sql-window-patterns-scene.js.

   One running example: five app events e101–e105. e104 (user u4) happens on
   Mar 5 at 18:40 but the phone was offline, so it reaches the warehouse on
   Mar 7 at 08:15. The daily job at 02:00 on Mar 6 reports Mar 5 DAU = 3; the
   truth is 4. Views show the two clocks, the late event, a lookback window
   sliding over the dates, a retried INSERT doubling rows, partition overwrite
   and backfill, MERGE on event_id, an inferred dimension member, the
   lookback trade-off in numbers, and a recap.

   Grid rows carry data-keys (beats address them as '#key').

   Views: clocks · late · lookback · twice · overwrite · merge · inferred ·
   numbers · recap (unknown → recap). */

import { chip, band, caption, assemble, esc, VW } from '../engine/schema2d.js';
import { grid, sqlCard } from './sql-window-patterns-scene.js';

const SLUG = 'late-arriving-idempotent-loads';

/* a horizontal strip of day cells with a lookback frame that slides one day
   per run (SMIL, discrete). cells: labels; spans: [[firstIdx, lastIdx], …] */
function dayStrip(x, y, cells, spans, o = {}) {
  const cw = o.cw || 112, gap = 10, h = 40, d = o.delay || 0;
  let s = `<g class="sc-rise" style="animation-delay:${d}s">`;
  cells.forEach((t, i) => {
    const cx = x + i * (cw + gap);
    s += `<g data-key="day-${i}"><rect x="${cx}" y="${y}" width="${cw}" height="${h}" rx="9" fill="var(--surface)" stroke="var(--line-2)" stroke-width="1.2"/>`;
    s += `<text class="sc-rowname" x="${cx + cw / 2}" y="${y + h / 2 + 5}" text-anchor="middle">${esc(t)}</text></g>`;
  });
  const fx = a => x + a * (cw + gap) - 5;
  const fw = ([a, b]) => (b - a + 1) * cw + (b - a) * gap + 10;
  const xs = spans.map(([a]) => fx(a)).join(';');
  const kt = spans.map((_, i) => (i / spans.length).toFixed(4)).join(';');
  const dur = (spans.length * 1.6).toFixed(1) + 's';
  s += `<rect data-key="window" x="${fx(spans[0][0])}" y="${y - 5}" width="${fw(spans[0])}" height="${h + 10}" rx="12" fill="color-mix(in srgb, var(--accent) 10%, transparent)" stroke="var(--accent)" stroke-width="2.4">`
    + `<animate attributeName="x" values="${xs}" keyTimes="${kt}" calcMode="discrete" dur="${dur}" repeatCount="indefinite"/></rect>`;
  s += `</g>`;
  return s;
}

const EV_COLS = [{ h: 'event_id', w: 84 }, { h: 'user_id', w: 72 }, { h: 'event_date', w: 96 }];

export function renderLateArrivingIdempotentLoadsScene(snap) {
  const view = snap.view || 'recap';
  let body = '';
  const done = (aria) => assemble({ slug: SLUG, aria, body, note: snap.note });

  /* ── clocks: event time vs arrival time ─────────────────────────────── */
  if (view === 'clocks') {
    body += grid(24, 84, { name: 'raw_events', icon: 'grid', tone: 'accent',
      cols: [{ h: 'event_id', w: 80 }, { h: 'user_id', w: 70 }, { h: 'event_time', w: 120 }, { h: 'arrived_at', w: 120 }, { h: 'late by', w: 86, end: true }],
      rows: [
        { c: ['e101', 'u1', 'Mar 5 09:12', 'Mar 5 09:12', '0'], key: 'e101' },
        { c: ['e102', 'u2', 'Mar 5 14:30', 'Mar 5 14:31', '1 min'], key: 'e102' },
        { c: ['e103', 'u3', 'Mar 5 23:58', 'Mar 6 00:03', '5 min'], key: 'e103' },
        { c: ['e104', 'u4', 'Mar 5 18:40', 'Mar 7 08:15', '37 h 35 m'], key: 'e104', bg: 'rose', em: [3, 4] },
        { c: ['e105', 'u1', 'Mar 6 10:05', 'Mar 6 10:05', '0'], key: 'e105' },
      ] }).svg;
    body += grid(690, 84, { name: 'DAU by event date', icon: 'clock', tone: 'green', delay: 0.4,
      cols: [{ h: 'day', w: 80 }, { h: 'dau', w: 60, end: true }, { h: 'users', w: 170 }],
      rows: [{ c: ['Mar 5', '4', 'u1 u2 u3 u4'], key: 'ev-5', em: [1] }, { c: ['Mar 6', '1', 'u1'], key: 'ev-6' }] }).svg;
    body += grid(690, 254, { name: 'DAU by arrival date', icon: 'download', tone: 'amber', delay: 0.6,
      cols: [{ h: 'day', w: 80 }, { h: 'dau', w: 60, end: true }, { h: 'users', w: 170 }],
      rows: [{ c: ['Mar 5', '2', 'u1 u2'], key: 'ar-5' }, { c: ['Mar 6', '2', 'u3 u1'], key: 'ar-6' }, { c: ['Mar 7', '1', 'u4'], key: 'ar-7' }] }).svg;
    body += chip(258, 350, 'event_time: when it happened (the metric)', { icon: 'clock', iconVar: '--green', w: 340, delay: 0.9 });
    body += chip(258, 394, 'arrived_at: when we got it (the load)', { icon: 'download', iconVar: '--amber', w: 320, delay: 1.0 });
    body += caption(VW / 2, 470, 'Every event has two clocks. Metrics are reported by event time; loads only know arrival time.', { delay: 1.3 });
    return done('Event time versus arrival time for five events');
  }

  /* ── late: the Mar 5 DAU is computed before e104 arrives ────────────── */
  if (view === 'late') {
    const bx = [24, 358, 692], bw = 320, cx = bx.map(x => x + bw / 2);
    body += band(bx[0], 64, bw, 232, 'Mar 5', { sub: 'what arrives this day' });
    body += band(bx[1], 64, bw, 232, 'Mar 6', { sub: 'what arrives this day', delay: 0.1 });
    body += band(bx[2], 64, bw, 232, 'Mar 7', { sub: 'what arrives this day', delay: 0.2 });
    body += chip(cx[0], 146, 'e101 · u1 · arrives 09:12', { icon: 'download', iconVar: '--accent', w: 240, delay: 0.3 });
    body += chip(cx[0], 190, 'e102 · u2 · arrives 14:31', { icon: 'download', iconVar: '--accent', w: 240, delay: 0.35 });
    body += chip(cx[1], 146, 'e103 · u3 · arrives 00:03', { icon: 'download', iconVar: '--accent', w: 240, delay: 0.4 });
    body += chip(cx[1], 190, 'daily job 02:00 · DAU Mar 5 = 3', { icon: 'bolt', iconVar: '--amber', w: 270, delay: 0.5 });
    body += chip(cx[1], 234, 'e105 · u1 · arrives 10:05', { icon: 'download', iconVar: '--accent', w: 240, delay: 0.55 });
    body += chip(cx[2], 146, 'e104 · u4 · arrives 08:15', { icon: 'alert', iconVar: '--red', w: 240, delay: 0.6 });
    body += chip(cx[2], 190, 'its event_time: Mar 5 18:40', { icon: 'clock', iconVar: '--red', w: 250, delay: 0.65 });
    body += grid(24, 330, { name: 'dau_daily', icon: 'grid', tone: 'accent', delay: 0.7,
      cols: [{ h: 'day', w: 90 }, { h: 'reported', w: 90, end: true }, { h: 'true', w: 70, end: true }, { h: 'status', w: 180 }],
      rows: [{ c: ['Mar 5', '3', '4', 'missing u4 (e104)'], key: 'dau-5', bg: 'rose', em: [1] }, { c: ['Mar 6', '1', '1', 'complete'], key: 'dau-6' }] }).svg;
    body += chip(800, 370, 'dashboard on Mar 6: 3 users', { icon: 'gauge', iconVar: '--red', w: 260, delay: 1.0 });
    body += chip(800, 414, 'truth: 4 users, 25% under', { icon: 'alert', iconVar: '--amber', w: 250, delay: 1.1 });
    body += chip(800, 458, 'nobody recomputes Mar 5', { icon: 'replay', iconVar: '--ink-2', w: 230, delay: 1.2 });
    body += caption(VW / 2, 540, 'The job closed Mar 5 at 02:00 on Mar 6. An event made on Mar 5 that arrives on Mar 7 is never counted.', { delay: 1.4 });
    return done('A late event misses the daily job and Mar 5 DAU is reported as 3 instead of 4');
  }

  /* ── lookback: each run rebuilds the last 3 event dates ─────────────── */
  if (view === 'lookback') {
    body += grid(24, 78, { name: 'job runs', icon: 'replay', tone: 'accent',
      cols: [{ h: 'run', w: 110 }, { h: 'rebuilds', w: 96 }, { h: 'e104 in raw?', w: 120 }, { h: 'Mar 5 DAU', w: 100, end: true }],
      rows: [
        { c: ['Mar 6 02:00', 'Mar 3–5', 'no', '3'], key: 'run6' },
        { c: ['Mar 7 02:00', 'Mar 4–6', 'not yet', '3'], key: 'run7' },
        { c: ['Mar 8 02:00', 'Mar 5–7', 'yes', '4'], key: 'run8', bg: 'green', em: [3] },
        { c: ['Mar 9 02:00', 'Mar 6–8', '—', '4 · final'], key: 'run9' },
      ] }).svg;
    body += sqlCard(580, 78, { name: 'rebuild the window', w: 430, delay: 0.3, lines: [
      '-- every run: the last 3 event dates', 'SELECT event_date,', '  COUNT(DISTINCT user_id) AS dau', 'FROM raw_events',
      'WHERE event_date >= CURRENT_DATE - 3', '  AND event_date <  CURRENT_DATE', 'GROUP BY event_date'] }).svg;
    body += dayStrip(160, 352, ['Mar 3', 'Mar 4', 'Mar 5', 'Mar 6', 'Mar 7', 'Mar 8'], [[0, 2], [1, 3], [2, 4], [3, 5]], { delay: 0.6 });
    body += chip(190, 444, 'lookback = 3 event dates', { icon: 'clock', iconVar: '--accent', w: 230, delay: 0.9 });
    body += chip(520, 444, 'e104 lands 08:15, after the Mar 7 run', { icon: 'alert', iconVar: '--amber', w: 330, delay: 1.0 });
    body += chip(850, 444, 'Mar 5 final after Mar 8', { icon: 'lock', iconVar: '--green', w: 220, delay: 1.1 });
    body += caption(VW / 2, 520, 'Each run recomputes a window of recent event dates, so a late event is picked up by a later run.', { delay: 1.3 });
    return done('A three-day lookback window slides over the event dates, run by run');
  }

  /* ── twice: a retried INSERT appends every row again ────────────────── */
  if (view === 'twice') {
    const ev = [['e101', 'u1'], ['e102', 'u2'], ['e103', 'u3'], ['e104', 'u4']];
    const rows = ev.map(([e, u]) => ({ c: [e, u, 'Mar 5'], key: 'a-' + e }))
      .concat(ev.map(([e, u], i) => ({ c: [e, u, 'Mar 5'], key: 'b-' + e, bg: 'rose', sep: i === 0 })));
    body += grid(24, 66, { name: 'fct_events · Mar 5', icon: 'grid', tone: 'accent', cols: EV_COLS, rows }).svg;
    body += sqlCard(330, 66, { name: 'daily load (Mar 8 run)', w: 380, delay: 0.3, lines: [
      'INSERT INTO fct_events', 'SELECT event_id, user_id, event_date', 'FROM raw_events', 'WHERE event_date >= CURRENT_DATE - 3'] }).svg;
    body += chip(520, 250, 'timeout → orchestrator retries', { icon: 'replay', iconVar: '--amber', w: 280, delay: 0.7 });
    body += grid(740, 66, { name: 'Mar 5 metrics', icon: 'gauge', tone: 'rose', delay: 0.5,
      cols: [{ h: 'metric', w: 140 }, { h: 'value', w: 64, end: true }, { h: 'true', w: 50, end: true }],
      rows: [{ c: ['COUNT(*) events', '8', '4'], key: 'm-count', bg: 'rose', em: [1] }, { c: ['COUNT(DISTINCT user)', '4', '4'], key: 'm-dau' }] }).svg;
    body += chip(876, 250, 'the DAU hides the duplicates', { icon: 'alert', iconVar: '--red', w: 260, delay: 0.9 });
    body += chip(520, 310, 'INSERT is not idempotent', { icon: 'alert', iconVar: '--red', w: 230, delay: 1.0 });
    body += chip(520, 354, 'lookback + INSERT: re-appends daily', { icon: 'layers', iconVar: '--amber', w: 320, delay: 1.1 });
    body += caption(VW / 2, 470, 'Run the same INSERT twice and every row is there twice. Anything that sums or counts rows is now wrong.', { delay: 1.3 });
    return done('A retried INSERT doubles every Mar 5 row');
  }

  /* ── overwrite: replace whole partitions; backfill = same job ───────── */
  if (view === 'overwrite') {
    body += grid(24, 70, { name: 'event_date = Mar 4', icon: 'lock', tone: 'slate',
      cols: [{ h: 'event_id', w: 100 }, { h: 'user_id', w: 90 }], rows: [{ c: ['e098', 'u2'], key: 'p4-a' }, { c: ['e099', 'u7'], key: 'p4-b' }] }).svg;
    body += grid(24, 248, { name: 'event_date = Mar 5', icon: 'layers', tone: 'accent', delay: 0.2,
      cols: [{ h: 'event_id', w: 100 }, { h: 'user_id', w: 90 }],
      rows: [['e101', 'u1'], ['e102', 'u2'], ['e103', 'u3'], ['e104', 'u4']].map(([e, u]) => ({ c: [e, u], key: 'p5-' + e })) }).svg;
    body += grid(256, 70, { name: 'event_date = Mar 6', icon: 'layers', tone: 'accent', delay: 0.3,
      cols: [{ h: 'event_id', w: 100 }, { h: 'user_id', w: 90 }], rows: [{ c: ['e105', 'u1'], key: 'p6-e105' }] }).svg;
    body += grid(256, 248, { name: 'event_date = Mar 7', icon: 'layers', tone: 'accent', delay: 0.4,
      cols: [{ h: 'event_id', w: 100 }, { h: 'user_id', w: 90 }], rows: [{ c: ['(no rows)', ''], key: 'p7-none' }] }).svg;
    body += sqlCard(490, 70, { name: 'overwrite the window', w: 520, delay: 0.5, lines: [
      'BEGIN;', 'DELETE FROM fct_events', '  WHERE event_date BETWEEN :d - 3 AND :d - 1;', 'INSERT INTO fct_events',
      'SELECT event_id, user_id, event_date FROM raw_events', '  WHERE event_date BETWEEN :d - 3 AND :d - 1', '  QUALIFY ROW_NUMBER() OVER (PARTITION BY event_id',
      '    ORDER BY arrived_at) = 1;', 'COMMIT;'] }).svg;
    body += chip(640, 400, 'run it twice → same 3 partitions', { icon: 'check', iconVar: '--green', w: 290, delay: 0.9 });
    body += chip(640, 444, 'backfill = same job, older :d', { icon: 'replay', iconVar: '--accent', w: 270, delay: 1.0 });
    body += chip(900, 400, 'Mar 4 untouched', { icon: 'lock', iconVar: '--ink-2', w: 160, delay: 1.1 });
    body += chip(900, 444, 'Spark: INSERT OVERWRITE', { icon: 'database', iconVar: '--violet', w: 210, delay: 1.2 });
    body += caption(VW / 2, 520, 'Replace each partition in the window as a whole, in one transaction: a rerun leaves the table exactly as one run would.', { delay: 1.4 });
    return done('Partition overwrite replaces the Mar 5 to Mar 7 partitions atomically');
  }

  /* ── merge: MERGE on event_id inserts only what is new ──────────────── */
  if (view === 'merge') {
    body += grid(24, 70, { name: 'stg_events (batch)', icon: 'download', tone: 'amber',
      cols: [{ h: 'event_id', w: 84 }, { h: 'user_id', w: 70 }, { h: 'arrived_at', w: 110 }],
      rows: [
        { c: ['e103', 'u3', 'Mar 7 08:15'], key: 's-e103' },
        { c: ['e104', 'u4', 'Mar 7 08:15'], key: 's-e104' },
        { c: ['e104', 'u4', 'Mar 7 08:16'], key: 's-e104b', bg: 'rose' },
      ] }).svg;
    body += grid(24, 290, { name: 'fct_events', icon: 'grid', tone: 'accent', delay: 0.3,
      cols: [{ h: 'event_id', w: 84 }, { h: 'user_id', w: 70 }, { h: 'event_date', w: 110 }],
      rows: [
        { c: ['e101', 'u1', 'Mar 5'], key: 't-e101' },
        { c: ['e102', 'u2', 'Mar 5'], key: 't-e102' },
        { c: ['e103', 'u3', 'Mar 5'], key: 't-e103' },
        { c: ['e105', 'u1', 'Mar 6'], key: 't-e105' },
        { c: ['e104', 'u4', 'Mar 5'], key: 't-e104', ghost: true, bg: 'green' },
      ] }).svg;
    body += sqlCard(370, 70, { name: 'merge on event_id', w: 450, delay: 0.5, lines: [
      'MERGE INTO fct_events t', 'USING (SELECT * FROM stg_events', '  QUALIFY ROW_NUMBER() OVER (', '    PARTITION BY event_id', '    ORDER BY arrived_at) = 1) s',
      'ON t.event_id = s.event_id', 'WHEN NOT MATCHED THEN', '  INSERT (event_id, user_id, event_date)', '  VALUES (s.event_id, s.user_id, s.event_date);'] }).svg;
    body += chip(595, 390, 'e103 matched → skipped', { icon: 'check', iconVar: '--green', w: 230, delay: 0.9 });
    body += chip(595, 434, 'e104 not matched → inserted', { icon: 'download', iconVar: '--accent', w: 260, delay: 1.0 });
    body += chip(595, 478, 'dedupe the batch first', { icon: 'alert', iconVar: '--amber', w: 210, delay: 1.1 });
    body += chip(920, 390, 'rerun → 0 rows', { icon: 'replay', iconVar: '--green', w: 160, delay: 1.2 });
    body += caption(VW / 2, 556, 'MERGE keys every row by event_id: a redelivered or retried event finds its match and is not inserted twice.', { delay: 1.4 });
    return done('MERGE on event_id inserts e104 once and skips the redelivered e103');
  }

  /* ── inferred: a late dimension row, briefly ────────────────────────── */
  if (view === 'inferred') {
    body += grid(24, 90, { name: 'fct_events', icon: 'grid', tone: 'accent',
      cols: [{ h: 'event_id', w: 84 }, { h: 'user_id', w: 70 }, { h: 'user_key', w: 84, end: true }],
      rows: [
        { c: ['e101', 'u1', '1'], key: 'f-e101' }, { c: ['e102', 'u2', '2'], key: 'f-e102' },
        { c: ['e103', 'u3', '3'], key: 'f-e103' }, { c: ['e104', 'u4', '4'], key: 'f-e104', em: [2] },
      ] }).svg;
    body += grid(470, 90, { name: 'dim_user', icon: 'app', tone: 'violet', delay: 0.3,
      cols: [{ h: 'user_key', w: 84, end: true }, { h: 'user_id', w: 76 }, { h: 'country', w: 100 }, { h: 'is_inferred', w: 100 }],
      rows: [
        { c: ['1', 'u1', 'US', 'false'], key: 'd-1' }, { c: ['2', 'u2', 'DE', 'false'], key: 'd-2' },
        { c: ['3', 'u3', 'US', 'false'], key: 'd-3' },
        { c: ['4', 'u4', { t: 'unknown', key: 'd4-country' }, { t: 'true', key: 'd4-inf' }], key: 'd-4', ghost: true, bg: 'amber' },
      ] }).svg;
    body += chip(258, 330, 'u4 not in dim_user yet', { icon: 'alert', iconVar: '--amber', w: 220, delay: 0.8 });
    body += chip(700, 330, 'insert a placeholder row', { icon: 'key', iconVar: '--violet', w: 230, delay: 0.9 });
    body += chip(700, 374, 'update it when u4 arrives', { icon: 'replay', iconVar: '--green', w: 230, delay: 1.0 });
    body += caption(VW / 2, 470, 'A late dimension is the mirror case: keep the fact, point it at an inferred member, fill in the member later.', { delay: 1.2 });
    return done('An inferred member row for a user who arrives after his event');
  }

  /* ── numbers: lookback length vs work and completeness ──────────────── */
  if (view === 'numbers') {
    body += grid(204, 90, { name: 'lookback choices · 1 M events/day', icon: 'scale', tone: 'accent',
      cols: [{ h: 'lookback', w: 120 }, { h: 'rows rebuilt / run', w: 190, end: true }, { h: 'late events never counted / day', w: 300, end: true }],
      rows: [
        { c: ['1 day', '1 M', '20,000'], key: 'lb1', bg: 'rose' },
        { c: ['3 days', '3 M', '1,250'], key: 'lb3', em: [2] },
        { c: ['7 days', '7 M', '≈ 5'], key: 'lb7', bg: 'green' },
        { c: ['14 days', '14 M', '≈ 0'], key: 'lb14' },
      ] }).svg;
    body += chip(330, 330, 'work grows linearly with the window', { icon: 'layers', iconVar: '--amber', w: 320, delay: 0.8 });
    body += chip(710, 330, 'misses shrink geometrically', { icon: 'target', iconVar: '--green', w: 260, delay: 0.9 });
    body += chip(VW / 2, 384, 'assumes 2% arrive after the first run, 25% of those a day later still', { icon: 'sliders', iconVar: '--accent', w: 560, delay: 1.0 });
    body += caption(VW / 2, 470, 'Pick the window from the measured arrival lag: a few days usually buys near-complete numbers.', { delay: 1.2 });
    return done('Rows rebuilt and events missed for four lookback lengths');
  }

  /* ── recap ─────────────────────────────────────────────────────────── */
  body += grid(50, 84, { name: 'late data & idempotency cheat sheet', icon: 'book', tone: 'accent',
    cols: [{ h: 'problem', w: 200 }, { h: 'fix', w: 330 }, { h: 'watch out for', w: 400 }],
    rows: [
      { c: ['late events', 'partition by event time + lookback', 'events later than the window'], key: 'c-late' },
      { c: ['retries, reruns', 'overwrite whole partitions', 'DELETE and INSERT on the same window'], key: 'c-over' },
      { c: ['redelivered events', 'MERGE on event_id', 'dedupe the batch; prune the target'], key: 'c-merge' },
      { c: ['backfills', 'same job, date as a parameter', 'no CURRENT_DATE inside the logic'], key: 'c-back' },
      { c: ['late dimensions', 'inferred member, update later', 'flag it: is_inferred'], key: 'c-dim' },
    ] }).svg;
  body += chip(VW / 2, 330, 'idempotent: run once or five times, same table', { icon: 'check', iconVar: '--green', w: 400, delay: 1.0 });
  body += chip(VW / 2, 378, 'numbers for recent days are provisional', { icon: 'clock', iconVar: '--amber', w: 350, delay: 1.1 });
  body += caption(VW / 2, 460, 'Report by event time, rebuild a window, and make every load safe to run again.', { delay: 1.3 });
  return done('A cheat sheet for late data and idempotent loads');
}
