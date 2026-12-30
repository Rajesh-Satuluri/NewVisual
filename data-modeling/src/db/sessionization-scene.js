/* sessionization-scene.js — "Sessionization" on the flat schema canvas
   (engine/schema2d.js), plus a small hand-drawn TIMELINE vocabulary: event dots on
   a time lane, gap labels between them, session bands around runs of events.

   Running example (photo-sharing app): user 101's stitched events on Mon 2 Mar
   08:02 app_opened · 08:10 photo_liked · 08:21 photo_uploaded · 09:10 app_opened ·
   09:21 comment_posted · 23:50 app_opened · 00:05 (Tue) photo_liked.
   Gaps: 8, 11, 49, 11, 869 (14 h 29), 15 minutes. 30-min rule → 3 sessions.

   Views: 'stream', 'gaps', 'gaprule', 'lag', 'runsum', 'sessions', 'late',
   'streaming', 'recap'. Unknown → recap. */

import { tableCard, connector, chip, caption, assemble, VW, esc } from '../engine/schema2d.js';

const SLUG = 'sessionization';

/* ── the events ───────────────────────────────────────────────────────────── */
const EV = [
  { t: '08:02', m: 482, name: 'app_opened' },
  { t: '08:10', m: 490, name: 'photo_liked' },
  { t: '08:21', m: 501, name: 'photo_uploaded' },
  { t: '09:10', m: 550, name: 'app_opened' },
  { t: '09:21', m: 561, name: 'comment_posted' },
  { t: '23:50', m: 1430, name: 'app_opened' },
  { t: '00:05', m: 1445, name: 'photo_liked' },
];
const GAPS = ['8 min', '11 min', '49 min', '11 min', '14 h 29', '15 min'];

/* broken time axis: morning 07:55–09:30 on the left, 23:40–00:15 on the right */
const LANE_Y = 280;
function xOf(m) {
  if (m < 1000) return 80 + (m - 475) * (560 / 95);
  return 730 + (m - 1420) * (250 / 35);
}

/* ── timeline vocabulary (hand-drawn, theme vars only) ────────────────────── */
function lane(delay = 0) {
  let s = `<g class="sc-fade" style="animation-delay:${delay}s">`;
  s += `<line x1="60" y1="${LANE_Y}" x2="664" y2="${LANE_Y}" stroke="var(--line-2)" stroke-width="2"/>`;
  s += `<line x1="706" y1="${LANE_Y}" x2="1000" y2="${LANE_Y}" stroke="var(--line-2)" stroke-width="2"/>`;
  s += `<path d="M668 ${LANE_Y + 9} l8 -18 M690 ${LANE_Y + 9} l8 -18" stroke="var(--ink-2)" stroke-width="1.6"/>`;
  s += `<text class="sc-rowtype" x="60" y="${LANE_Y - 92}">user 101 · Mon 2 Mar</text>`;
  s += `</g>`;
  return s;
}
function midnight(delay = 0) {
  const x = xOf(1440);
  return `<g class="sc-fade" style="animation-delay:${delay}s"><line x1="${x}" y1="${LANE_Y - 70}" x2="${x}" y2="${LANE_Y + 20}" stroke="var(--violet)" stroke-width="1.6" stroke-dasharray="4 4"/>`
    + `<text class="sc-rowtype" x="${x}" y="${LANE_Y - 78}" text-anchor="middle">midnight</text></g>`;
}
/* an event dot with its time under it. opts: { key, ghost, tone, label } */
function dot(x, t, opts = {}) {
  const tv = opts.tone || '--accent';
  let s = `<g class="sc-pop${opts.ghost ? ' is-ghost' : ''}" data-key="${opts.key || ''}" style="animation-delay:${opts.delay || 0}s">`;
  s += `<circle cx="${x}" cy="${LANE_Y}" r="9" fill="var(${tv})" stroke="var(--surface)" stroke-width="2.5"/>`;
  s += `<text class="sc-rowtype" x="${x}" y="${LANE_Y + 34}" text-anchor="middle">${esc(opts.label || t)}</text>`;
  s += `</g>`;
  return s;
}
/* a gap label under the lane between two dots */
function gap(x0, x1, text, opts = {}) {
  const cx = (x0 + x1) / 2, y = LANE_Y + (opts.dy || 64);
  const hot = opts.hot;
  let s = `<g class="sc-fade${opts.ghost ? ' is-ghost' : ''}" data-key="${opts.key || ''}" style="animation-delay:${opts.delay || 0}s">`;
  s += `<path d="M${x0 + 12} ${y - 16} V${y - 10} H${x1 - 12} V${y - 16}" fill="none" stroke="var(${hot ? '--red' : '--line-2'})" stroke-width="1.4"/>`;
  s += `<text class="sc-rowtype" x="${cx}" y="${y + 6}" text-anchor="middle"${hot ? ' style="fill:var(--red);font-weight:700"' : ''}>${esc(text)}</text>`;
  s += `</g>`;
  return s;
}
/* a session band around a run of dots, with its label above */
function band(x0, x1, label, opts = {}) {
  const tv = opts.tone || '--accent';
  const y = opts.y || LANE_Y - 26, h = opts.h || 52;
  let s = `<g class="sc-fade${opts.ghost ? ' is-ghost' : ''}" data-key="${opts.key || ''}" style="animation-delay:${opts.delay || 0}s">`;
  s += `<rect x="${x0 - 22}" y="${y}" width="${x1 - x0 + 44}" height="${h}" rx="14" fill="color-mix(in srgb, var(${tv}) 12%, transparent)" stroke="color-mix(in srgb, var(${tv}) 60%, var(--line))" stroke-width="1.5"/>`;
  s += `<text class="sc-chip__t" x="${(x0 + x1) / 2}" y="${opts.labelY || y - 12}" text-anchor="middle">${esc(label)}</text>`;
  s += `</g>`;
  return s;
}
function dots(opts = {}) {
  return EV.map((e, i) => dot(xOf(e.m), e.t, { key: `e${i + 1}`, delay: 0.2 + i * 0.12, ...opts })).join('');
}
function gaps(opts = {}) {
  let s = '';
  for (let i = 0; i < GAPS.length; i++) {
    const hot = opts.flag && [2, 4].includes(i);
    s += gap(xOf(EV[i].m), xOf(EV[i + 1].m), hot ? `${GAPS[i]} > 30` : GAPS[i], { key: `g${i + 1}`, hot, delay: 0.9 + i * 0.1 });
  }
  return s;
}
function sessionBands(delay = 1.2) {
  return band(xOf(482), xOf(501), 's1 · 19 min', { key: 's1', delay })
    + band(xOf(550), xOf(561), 's2 · 11 min', { key: 's2', delay: delay + 0.15, tone: '--green' })
    + band(xOf(1430), xOf(1445), 's3 · 15 min', { key: 's3', delay: delay + 0.3, tone: '--violet' });
}

/* event rows used by the LAG / running-SUM tables */
const ROWS = EV.map(e => `${e.t} ${e.name}`);

export function renderSessionizationScene(snap) {
  const view = snap.view || 'recap';
  let body = '';

  /* ── stream: just the dots ─────────────────────────────────────────────── */
  if (view === 'stream') {
    body += lane(0) + midnight(0.6) + dots();
    body += chip(VW / 2, 110, 'fact_events · no session column', { icon: 'database', iconVar: '--accent', w: 300, delay: 1.0 });
    body += caption(VW / 2, 470, 'Seven events from one user, one day. Nothing in the data says where one visit ends and the next begins.', { delay: 1.3 });
    return assemble({ slug: SLUG, aria: 'A user’s events on a time line with no session boundaries', body, note: snap.note });
  }

  /* ── gaps: time between consecutive events ─────────────────────────────── */
  if (view === 'gaps') {
    body += lane(0) + midnight(0.6) + dots() + gaps();
    body += chip(300, 110, 'no logout event', { icon: 'alert', iconVar: '--amber', w: 170, delay: 1.2 });
    body += chip(640, 110, 'app just backgrounded', { icon: 'alert', iconVar: '--amber', w: 230, delay: 1.3 });
    body += caption(VW / 2, 470, 'All we have is time between events: short gaps inside a visit, long gaps between visits.', { delay: 1.5 });
    return assemble({ slug: SLUG, aria: 'Gaps between consecutive events', body, note: snap.note });
  }

  /* ── gaprule: the 30-minute rule cuts the stream into sessions ─────────── */
  if (view === 'gaprule') {
    body += lane(0) + midnight(0.6) + sessionBands(1.0) + dots() + gaps({ flag: true });
    body += chip(VW / 2, 110, 'new session when gap > 30 min', { icon: 'clock', iconVar: '--accent', w: 290, delay: 0.4 });
    body += caption(VW / 2, 470, 'Two gaps exceed 30 minutes, so seven events become three sessions.', { delay: 1.6 });
    return assemble({ slug: SLUG, aria: 'The inactivity-gap rule splitting events into three sessions', body, note: snap.note });
  }

  /* ── lag / runsum: the window-function table ───────────────────────────── */
  if (view === 'lag' || view === 'runsum') {
    const sum = view === 'runsum';
    const lagT = ['gap — · new 1', '8m · new 0', '11m · new 0', '49m · new 1', '11m · new 0', '869m · new 1', '15m · new 0'];
    const sumT = ['1 → seq 1', '0 → seq 1', '0 → seq 1', '1 → seq 2', '0 → seq 2', '1 → seq 3', '0 → seq 3'];
    const t = tableCard(40, 96, { name: sum ? 'is_new → session_seq' : 'events + LAG', icon: 'listOrdered', tone: sum ? 'green' : 'accent', w: 430, delay: 0,
      cols: ROWS.map((r, i) => ({ name: r, type: sum ? sumT[i] : lagT[i], hot: [0, 3, 5].includes(i) })) });
    body += t.svg;
    const q = tableCard(560, 120, { name: 'window query', icon: 'search', tone: 'slate', w: 440, delay: 0.5,
      cols: sum ? [
        { name: 'SUM(is_new) OVER (', type: '' },
        { name: '  PARTITION BY user_id', type: '' },
        { name: '  ORDER BY event_ts', type: '' },
        { name: '  ROWS UNBOUNDED PRECEDING)', type: '' },
      ] : [
        { name: 'LAG(event_ts) OVER (', type: '' },
        { name: '  PARTITION BY user_id', type: '' },
        { name: '  ORDER BY event_ts)', type: 'prev_ts' },
        { name: 'is_new = gap > 30 min', type: 'or first' },
      ] });
    body += q.svg;
    body += connector({ x: q.left, y: q.rowCy(sum ? 0 : 3), side: 'left' }, { x: t.right, y: t.rowCy(3), side: 'right' }, { delay: 0.9 }).svg;
    body += chip(q.cx, q.bottom + 40, sum ? 'running total of 1s = session number' : 'one pass, no self-join', { icon: sum ? 'listOrdered' : 'bolt', iconVar: sum ? '--green' : '--accent', w: sum ? 330 : 230, delay: 1.1 });
    body += caption(VW / 2, 540, sum
      ? 'Each 1 starts a new session; a running SUM of the flags numbers every event with its session.'
      : 'LAG fetches the previous event’s time for the same user; a gap over 30 minutes (or no previous event) flags a new session.', { delay: 1.3 });
    return assemble({ slug: SLUG, aria: sum ? 'A running sum of new-session flags numbering sessions' : 'LAG computing the gap to the previous event', body, note: snap.note });
  }

  /* ── sessions: GROUP BY into one row per session ───────────────────────── */
  if (view === 'sessions') {
    const ev = tableCard(30, 110, { name: 'sequenced events', icon: 'listOrdered', tone: 'green', w: 300, delay: 0,
      cols: ROWS.map((r, i) => ({ name: r, type: `seq ${[1, 1, 1, 2, 2, 3, 3][i]}` })) });
    const s = tableCard(470, 150, { name: 'sessions', icon: 'clock', tone: 'accent', w: 540, delay: 0.5,
      cols: [
        { name: 'session_id', type: 'start · end · events · duration', key: true },
        { name: '101-1', type: '08:02 · 08:21 · 3 · 19 min' },
        { name: '101-2', type: '09:10 · 09:21 · 2 · 11 min' },
        { name: '101-3', type: '23:50 · 00:05 · 2 · 15 min' },
      ] });
    body += ev.svg + s.svg;
    body += connector({ x: ev.right, y: ev.rowCy(3), side: 'right' }, { x: s.left, y: s.rowCy(2), side: 'left' }, { label: 'GROUP BY user, seq', delay: 0.9 }).svg;
    body += chip(s.cx, s.bottom + 40, 'MIN · MAX · COUNT(*) per session', { icon: 'gauge', iconVar: '--accent', w: 320, delay: 1.1 });
    body += chip(s.cx, s.top - 40, 'grain: one row per session', { icon: 'target', iconVar: '--violet', w: 260, delay: 1.2 });
    body += caption(VW / 2, 540, 'Seven event rows collapse into three session rows: a new fact table at a coarser grain.', { delay: 1.4 });
    return assemble({ slug: SLUG, aria: 'Grouping sequenced events into a sessions table', body, note: snap.note });
  }

  /* ── late: an offline event at 08:45 merges two sessions ───────────────── */
  if (view === 'late') {
    const X = m => 90 + (m - 475) * (860 / 95);
    const am = EV.slice(0, 5);
    body += `<g class="sc-fade"><line x1="60" y1="${LANE_Y}" x2="1000" y2="${LANE_Y}" stroke="var(--line-2)" stroke-width="2"/>`
      + `<text class="sc-rowtype" x="60" y="${LANE_Y - 92}">user 101 · Mon 2 Mar · morning</text></g>`;
    body += band(X(482), X(501), 's1 · 08:02–08:21', { key: 's1', delay: 0.6 });
    body += band(X(550), X(561), 's2 · 09:10–09:21', { key: 's2', delay: 0.75, tone: '--green' });
    body += am.map((e, i) => dot(X(e.m), e.t, { key: `e${i + 1}`, delay: 0.2 + i * 0.12 })).join('');
    body += dot(X(525), '08:45', { key: 'late', ghost: true, tone: '--amber', label: '08:45 late', delay: 0.9 });
    body += gap(X(501), X(525), '24 min', { key: 'g-a', ghost: true, dy: 70, delay: 1.0 });
    body += gap(X(525), X(550), '25 min', { key: 'g-b', ghost: true, dy: 70, delay: 1.1 });
    body += band(X(482), X(561), 'merged · 08:02–09:21 · 6 events', { key: 'merged', ghost: true, tone: '--amber', y: LANE_Y + 104, h: 30, labelY: LANE_Y + 124, delay: 1.2 });
    body += chip(VW / 2, 110, 'photo_liked at 08:45, sent offline, arrives Tue 07:30', { icon: 'download', iconVar: '--amber', w: 470, delay: 0.4 });
    body += caption(VW / 2, 500, 'Both new gaps are under 30 minutes, so the late event joins s1 and s2 into one session. Yesterday’s sessions must be rebuilt.', { delay: 1.5 });
    return assemble({ slug: SLUG, aria: 'A late event merging two sessions into one', body, note: snap.note });
  }

  /* ── streaming: session windows that close on a watermark ──────────────── */
  if (view === 'streaming') {
    const X = m => 90 + (m - 475) * (860 / 95);
    body += `<g class="sc-fade"><line x1="60" y1="${LANE_Y}" x2="1000" y2="${LANE_Y}" stroke="var(--line-2)" stroke-width="2"/>`
      + `<text class="sc-rowtype" x="60" y="${LANE_Y - 92}">event time →</text></g>`;
    body += band(X(482), X(531), 'window 1 · closed', { key: 'w1', delay: 0.6 });
    body += band(X(550), X(561), 'window 2 · open', { key: 'w2', delay: 0.8, tone: '--green' });
    body += EV.slice(0, 5).map((e, i) => dot(X(e.m), e.t, { key: `e${i + 1}`, delay: 0.2 + i * 0.12 })).join('');
    const wx = X(571);
    body += `<g class="sc-fade" data-key="wm" style="animation-delay:1.0s"><line x1="${wx}" y1="${LANE_Y - 60}" x2="${wx}" y2="${LANE_Y + 50}" stroke="var(--violet)" stroke-width="2" stroke-dasharray="5 4"/>`
      + `<text class="sc-rowtype" x="${wx}" y="${LANE_Y + 70}" text-anchor="middle">watermark 09:31</text></g>`;
    body += gap(X(501), X(531), '+30 min gap', { key: 'g-end', dy: 64, delay: 1.1 });
    body += chip(280, 110, 'Flink: EventTimeSessionWindows.withGap', { icon: 'bolt', iconVar: '--accent', w: 360, delay: 1.2 });
    body += chip(760, 110, 'Spark: session_window(ts, "30 minutes")', { icon: 'bolt', iconVar: '--amber', w: 360, delay: 1.3 });
    body += caption(VW / 2, 470, 'A window closes once the watermark passes its last event plus the gap. Window 2 stays open: a new event could still extend it.', { delay: 1.5 });
    return assemble({ slug: SLUG, aria: 'Streaming session windows closing on a watermark', body, note: snap.note });
  }

  /* ── recap: the timeline plus the sessions table ───────────────────────── */
  body += lane(0) + midnight(0.4) + sessionBands(0.8) + dots();
  body += chip(250, 110, 'LAG → gap flag → running SUM', { icon: 'listOrdered', iconVar: '--accent', w: 300, delay: 1.0 });
  body += chip(720, 110, 'sessions: one row per visit', { icon: 'clock', iconVar: '--green', w: 280, delay: 1.1 });
  body += caption(VW / 2, 400, 'Seven events, two gaps over 30 minutes, three sessions: s1 at 08:02, s2 at 09:10, s3 across midnight.', { delay: 1.3 });
  body += caption(VW / 2, 430, 'Sessionize per user over a window wider than one day, and rebuild when late events arrive.', { delay: 1.4 });
  return assemble({ slug: SLUG, aria: 'User 101’s events grouped into three sessions', body, note: snap.note });
}
