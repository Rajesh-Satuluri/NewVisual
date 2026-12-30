/* timezones-timestamps-scene.js — the "Time Zones & Timestamps" scene: schema
   cards from engine/schema2d.js on the same stage as time axes, spans and
   cursors from engine/time2d.js. Two users — Lena in Europe/Berlin and Sam in
   America/New_York — and the 2027 clock changes (New York: Mar 14 and Nov 7;
   Berlin: Mar 28 and Oct 31).

   Input: a view-snapshot { view, note }.
   Output: { svg, layer, rail, flows, note } (shell contract).

   Views: 'instant', 'naive', 'tstz', 'nozone', 'future', 'dst', 'rollup',
   'gap', 'recap'. Unknown views fall through to 'recap'. */

import { tableCard, connector, chip, band, caption, schema2dDefs, canvas, esc, VW, VH } from '../engine/schema2d.js';
import { timeDefs, timeAxis, validitySpan, cursor } from '../engine/time2d.js';

const SLUG = 'timezones-timestamps';

/* schema2d's assemble, plus time2d's defs so axes / spans render on this stage */
function assemble({ aria, body, note }) {
  const svgStr = `
  <svg class="scene scene--${SLUG}" viewBox="0 0 ${VW} ${VH}" preserveAspectRatio="xMidYMin meet" role="img" aria-label="${esc(aria || '')}">
    ${schema2dDefs()}
    ${timeDefs()}
    ${canvas()}
    <g class="sc-stage">${body}</g>
    <g class="flow-layer"></g>
  </svg>`;
  const wrap = document.createElement('div');
  wrap.innerHTML = svgStr;
  const svg = wrap.querySelector('svg');
  return { svg, layer: svg.querySelector('.flow-layer'), rail: () => null, flows: [], note: note || '' };
}

/* wrap a stage item so beats can address it as '#key' */
const keyed = (key, svg) => `<g data-key="${key}">${svg}</g>`;

/* ghost some rows of a schema card (placeholders a beat can `fill`) */
function ghostRows(card, idxs) {
  let i = -1;
  card.svg = card.svg.replace(/<g class="sc-row"/g, m => { i++; return idxs.includes(i) ? '<g class="sc-row is-ghost"' : m; });
  return card;
}

const users = (x, y, w = 330, d = 0, hot = false) => tableCard(x, y, { name: 'users', icon: 'app', tone: 'green', w, delay: d,
  cols: [{ name: 'lena', type: 'Europe/Berlin', hot }, { name: 'sam', type: 'America/New_York', hot }] });

/* day-of-year (2027) → fraction of the year, for the calendar axis */
const DOY = { mar14: 73, mar28: 87, oct31: 304, nov7: 311 };
const yf = (doy) => (doy - 1) / 365;

export function renderTimezonesTimestampsScene(snap) {
  const view = snap.view || 'recap';
  let body = '';
  const done = (aria) => assemble({ aria, body, note: snap.note });

  /* ── instant: one instant, three wall clocks ──────────────────────────── */
  if (view === 'instant') {
    const u = users(40, 40);
    body += u.svg;
    body += chip(730, 70, 'an instant: one point on the timeline', { icon: 'target', iconVar: '--accent', w: 330, delay: 0.3 });
    body += chip(730, 125, 'a wall clock: what a clock there shows', { icon: 'clock', iconVar: '--amber', w: 330, delay: 0.4 });
    const X = 150, W = 800;
    const ny = timeAxis(X, 250, W, { ticks: ['07:00', '08:00', '09:00', '10:00', '11:00'], label: 'America/New_York · UTC−5', delay: 0.5 });
    const ut = timeAxis(X, 350, W, { ticks: ['12:00', '13:00', '14:00', '15:00', '16:00'], label: 'UTC', delay: 0.6 });
    const be = timeAxis(X, 450, W, { ticks: ['13:00', '14:00', '15:00', '16:00', '17:00'], label: 'Europe/Berlin · UTC+1', delay: 0.7 });
    body += keyed('ax-ny', ny.svg) + keyed('ax-utc', ut.svg) + keyed('ax-be', be.svg);
    const cx = ut.tx(2.5 / 4);
    body += cursor(cx, 215, 470, { label: '14:30 UTC · Feb 10, 2027', delay: 1.0 });
    body += chip(cx - 150, 520, 'New York: 09:30 EST', { icon: 'clock', iconVar: '--accent', w: 200, delay: 1.2 });
    body += chip(cx + 90, 520, 'Berlin: 15:30 CET', { icon: 'clock', iconVar: '--green', w: 190, delay: 1.3 });
    body += caption(VW / 2, 570, 'The same instant reads 09:30 in New York, 14:30 in UTC and 15:30 in Berlin.', { delay: 1.5 });
    return done('One instant on a UTC timeline, read as New York and Berlin wall-clock times');
  }

  /* ── naive: timestamp without time zone, written by two servers ───────── */
  if (view === 'naive') {
    const ev = tableCard(40, 40, { name: 'events', icon: 'database', tone: 'accent', w: 330, delay: 0,
      cols: [
        { name: 'id', type: 'bigint', key: true },
        { name: 'user', type: 'text' },
        { name: 'created_at', type: 'timestamp', hot: true },
      ] });
    const rows = tableCard(440, 40, { name: 'event rows', icon: 'listOrdered', tone: 'rose', w: 560, delay: 0.2,
      cols: [
        { name: 'e1 · lena · Berlin server', type: '2027-02-10 14:30' },
        { name: 'e2 · sam · New York server', type: '2027-02-10 09:00' },
        { name: 'e3 · sam · New York server', type: '2027-11-07 01:30' },
      ] });
    body += ev.svg + rows.svg;
    body += chip(720, 230, 'whose 14:30? whose 09:00?', { icon: 'alert', iconVar: '--amber', w: 260, delay: 0.6 });
    body += chip(270, 300, 'really: e1 at 13:30 UTC, e2 at 14:00 UTC', { icon: 'clock', iconVar: '--accent', w: 380, delay: 0.7 });
    body += chip(770, 300, 'ORDER BY created_at → e2, e1 (wrong)', { icon: 'listOrdered', iconVar: '--red', w: 350, delay: 0.8 });
    body += chip(270, 370, '01:30 on Nov 7 happens twice in New York', { icon: 'replay', iconVar: '--amber', w: 380, delay: 0.9 });
    body += chip(770, 370, "'14:30+01'::timestamp → 14:30", { icon: 'trash', iconVar: '--red', w: 300, delay: 1.0 });
    body += caption(VW / 2, 450, 'A timestamp without a zone is a wall-clock reading with no place: it cannot be ordered, compared or converted safely.', { delay: 1.2 });
    return done('Wall-clock timestamps without a zone, written by servers in two cities');
  }

  /* ── tstz: timestamptz converts in, stores UTC, converts out ──────────── */
  if (view === 'tstz') {
    body += chip(170, 90, "e1: '2027-02-10 14:30+01'", { icon: 'download', iconVar: '--green', w: 250, delay: 0 });
    body += chip(170, 170, "e2: '2027-02-10 09:00-05'", { icon: 'download', iconVar: '--accent', w: 250, delay: 0.1 });
    const st = tableCard(370, 60, { name: 'stored: UTC, 8 bytes', icon: 'database', tone: 'accent', w: 300, delay: 0.3,
      cols: [
        { name: 'e1', type: '2027-02-10 13:30 UTC' },
        { name: 'e2', type: '2027-02-10 14:00 UTC' },
      ] });
    body += st.svg;
    body += connector({ x: 295, y: 90, side: 'right' }, { x: st.left, y: st.rowCy(0), side: 'left' }, { delay: 0.5 }).svg;
    body += connector({ x: 295, y: 170, side: 'right' }, { x: st.left, y: st.rowCy(1), side: 'left' }, { delay: 0.6 }).svg;
    const be = tableCard(750, 40, { name: 'TimeZone = Europe/Berlin', icon: 'globe', tone: 'green', w: 270, delay: 0.6,
      cols: [{ name: 'e1', type: '14:30:00+01' }, { name: 'e2', type: '15:00:00+01' }] });
    const ny = tableCard(750, 200, { name: 'TimeZone = New_York', icon: 'globe', tone: 'violet', w: 270, delay: 0.7,
      cols: [{ name: 'e1', type: '08:30:00-05' }, { name: 'e2', type: '09:00:00-05' }] });
    body += be.svg + ny.svg;
    body += connector({ x: st.right, y: st.rowCy(0), side: 'right' }, { x: be.left, y: be.rowCy(0), side: 'left' }, { delay: 0.9 }).svg;
    body += connector({ x: st.right, y: st.rowCy(1), side: 'right' }, { x: ny.left, y: ny.rowCy(1), side: 'left' }, { delay: 1.0 }).svg;
    body += chip(520, 340, 'ORDER BY created_at → e1, e2 (right)', { icon: 'check', iconVar: '--green', w: 340, delay: 1.1 });
    body += chip(270, 410, 'no offset in input → session TimeZone', { icon: 'alert', iconVar: '--amber', w: 340, delay: 1.2 });
    body += chip(770, 410, 'keep servers and sessions on UTC', { icon: 'server', iconVar: '--accent', w: 310, delay: 1.3 });
    body += caption(VW / 2, 490, 'timestamptz converts the input to UTC, stores the instant, and renders it in whatever zone the session asks for.', { delay: 1.5 });
    return done('timestamptz: inputs with offsets become UTC instants, shown in the session time zone');
  }

  /* ── nozone: the zone is not stored ───────────────────────────────────── */
  if (view === 'nozone') {
    body += chip(210, 80, "INSERT '2027-02-10 14:30 Europe/Berlin'", { icon: 'download', iconVar: '--green', w: 360, delay: 0 });
    const st = ghostRows(tableCard(440, 50, { name: 'stored timestamptz', icon: 'database', tone: 'accent', w: 330, delay: 0.2,
      cols: [
        { name: 'instant', type: '2027-02-10 13:30 UTC' },
        { name: 'zone', type: 'not stored' },
      ] }), [1]);
    body += st.svg;
    body += connector({ x: 390, y: 80, side: 'right' }, { x: st.left, y: st.rowCy(0), side: 'left' }, { delay: 0.4 }).svg;
    body += chip(900, 160, 'Europe/Berlin is gone', { icon: 'trash', iconVar: '--red', w: 210, delay: 0.6 });
    const u = tableCard(40, 220, { name: 'users', icon: 'app', tone: 'green', w: 330, delay: 0.5,
      cols: [
        { name: 'id', type: 'bigint', key: true },
        { name: 'tz', type: "text · 'Europe/Berlin'", hot: true },
      ] });
    body += u.svg;
    body += chip(205, 380, 'zone in its own column', { icon: 'check', iconVar: '--green', w: 230, delay: 0.8 });
    body += chip(700, 260, '+01:00 is an offset, not a zone', { icon: 'alert', iconVar: '--amber', w: 300, delay: 0.9 });
    body += chip(700, 315, 'Berlin: +01 in winter, +02 in summer', { icon: 'clock', iconVar: '--amber', w: 340, delay: 1.0 });
    body += chip(700, 370, 'Snowflake TIMESTAMP_TZ keeps an offset only', { icon: 'database', iconVar: '--ink-2', w: 390, delay: 1.1 });
    body += caption(VW / 2, 460, 'timestamptz keeps the instant and drops the zone. If you need the zone, store it — as an IANA name.', { delay: 1.3 });
    return done('timestamptz stores only the UTC instant; the zone needs its own column');
  }

  /* ── future: a 09:00 Berlin meeting next year ─────────────────────────── */
  if (view === 'future') {
    const ok = tableCard(40, 40, { name: 'meetings (local + zone)', icon: 'clock', tone: 'green', w: 430, delay: 0,
      cols: [
        { name: 'm1', type: 'Planning', key: true },
        { name: 'starts_local', type: '2027-11-02 09:00', hot: true },
        { name: 'tz', type: 'Europe/Berlin', hot: true },
      ] });
    const bad = tableCard(570, 40, { name: 'meetings (precomputed)', icon: 'clock', tone: 'rose', w: 430, delay: 0.2,
      cols: [
        { name: 'm1', type: 'Planning', key: true },
        { name: 'starts_at', type: '2027-11-02 08:00 UTC', hot: true },
      ] });
    body += ok.svg + bad.svg;
    body += chip(VW / 2, 250, 'tzdata update: Berlin stays on UTC+2 (hypothetical)', { icon: 'globe', iconVar: '--amber', w: 450, delay: 0.6 });
    body += chip(255, 320, 'recompute → 07:00 UTC = 09:00 Berlin', { icon: 'check', iconVar: '--green', w: 350, delay: 0.8 });
    body += chip(785, 320, 'still 08:00 UTC → shows 10:00 Berlin', { icon: 'alert', iconVar: '--red', w: 350, delay: 0.9 });
    body += chip(255, 380, 'starts_local AT TIME ZONE tz', { icon: 'search', iconVar: '--accent', w: 280, delay: 1.0 });
    body += chip(785, 380, 'RRULE + TZID (iCalendar)', { icon: 'replay', iconVar: '--violet', w: 260, delay: 1.1 });
    body += caption(VW / 2, 460, 'Store what the person meant — 09:00 in Berlin — and turn it into an instant when you need one.', { delay: 1.3 });
    return done('A future meeting stored as local time plus zone, versus a precomputed UTC instant');
  }

  /* ── dst: the hour that never happens and the hour that happens twice ─── */
  if (view === 'dst') {
    const X = 110, W = 840;
    const spring = (y0, labelSet, tone2, chipText, pgText, title, sub, dl) => {
      let s = band(30, y0, 980, 230, title, { sub, delay: dl });
      const ax = timeAxis(X, y0 + 190, W, { ticks: ['23:00', '00:00', '01:00', '02:00', '03:00'], label: 'UTC', delay: dl + 0.1 });
      s += ax.svg;
      for (let i = 0; i < 4; i++) {
        const tone = i < 2 ? 'accent' : tone2;
        s += validitySpan(ax.tx(i / 4) + 4, ax.tx((i + 1) / 4) - 4, y0 + 150, { label: labelSet[i], tone, delay: dl + 0.3 + i * 0.12 }).svg;
      }
      s += chip(ax.tx(2 / 4), y0 + 95, chipText, { icon: 'alert', iconVar: '--red', w: 250, delay: dl + 0.9 });
      s += chip(800, y0 + 30, pgText, { icon: 'database', iconVar: '--accent', w: 290, delay: dl + 1.0 });
      return s;
    };
    body += spring(20, ['00:00 CET', '01:00 CET', '03:00 CEST', '04:00 CEST'], 'amber', '02:00–02:59 never happens',
      "'02:30' → read as 03:30+02", 'Mar 28, 2027 · spring forward', 'Berlin local hours · 23 h day', 0);
    body += spring(270, ['01:00 CEST', '02:00 CEST', '02:00 CET', '03:00 CET'], 'violet', '02:00–02:59 happens twice',
      "'02:30' → read as 02:30+01", 'Oct 31, 2027 · fall back', 'Berlin local hours · 25 h day', 0.4);
    body += caption(VW / 2, 540, 'New York does the same at 02:00 local on Mar 14 and Nov 7 — on different dates from Berlin.', { delay: 1.6 });
    return done('Berlin’s 2027 clock changes: a missing hour in March, a repeated hour in October');
  }

  /* ── rollup: the day boundary depends on the zone ─────────────────────── */
  if (view === 'rollup') {
    const o = tableCard(40, 40, { name: 'orders', icon: 'database', tone: 'accent', w: 420, delay: 0,
      cols: [
        { name: 'o1', type: '2027-03-20 13:00 UTC' },
        { name: 'o2', type: '2027-03-20 23:30 UTC', hot: true },
        { name: 'o3', type: '2027-03-21 02:00 UTC', hot: true },
        { name: 'o4', type: '2027-03-21 15:00 UTC' },
      ] });
    const r = tableCard(560, 40, { name: 'orders per day', icon: 'grid', tone: 'green', w: 440, delay: 0.3,
      cols: [
        { name: 'UTC', type: 'Mar 20: 2 · Mar 21: 2' },
        { name: 'Europe/Berlin', type: 'Mar 20: 1 · Mar 21: 3' },
        { name: 'America/New_York', type: 'Mar 20: 3 · Mar 21: 1' },
      ] });
    body += o.svg + r.svg;
    body += chip(VW / 2, 260, "GROUP BY (created_at AT TIME ZONE 'Europe/Berlin')::date", { icon: 'search', iconVar: '--accent', w: 500, delay: 0.7 });
    body += chip(VW / 2, 315, "BigQuery: DATE(created_at, 'Europe/Berlin')", { icon: 'search', iconVar: '--violet', w: 400, delay: 0.8 });
    body += chip(270, 385, 'a UTC-day rollup cannot be re-cut', { icon: 'alert', iconVar: '--red', w: 320, delay: 0.9 });
    body += chip(770, 385, 'roll up hourly in UTC, then per zone', { icon: 'check', iconVar: '--green', w: 340, delay: 1.0 });
    body += caption(VW / 2, 460, 'o2 is Mar 20 in UTC and New York but Mar 21 in Berlin: "today" depends on whose day it is.', { delay: 1.2 });
    return done('Four orders grouped into days by UTC, Berlin and New York boundaries');
  }

  /* ── gap: offsets through 2027, and the weeks the gap shrinks ─────────── */
  if (view === 'gap') {
    const X = 110, W = 840;
    const ax = timeAxis(X, 330, W, { ticks: ['Jan', 'Mar', 'May', 'Jul', 'Sep', 'Nov', 'Jan'], label: '2027', delay: 0 });
    body += ax.svg;
    const xs = (d) => ax.tx(yf(d));
    body += validitySpan(xs(DOY.mar14), xs(DOY.nov7), 200, { label: 'New York on EDT (UTC−4)', tone: 'violet', delay: 0.3 }).svg;
    body += validitySpan(xs(DOY.mar28), xs(DOY.oct31), 260, { label: 'Berlin on CEST (UTC+2)', tone: 'green', delay: 0.5 }).svg;
    body += chip(xs(DOY.mar14) - 40, 130, 'Mar 14–27: 5 h apart', { icon: 'alert', iconVar: '--amber', w: 210, delay: 0.8 });
    body += chip(xs(DOY.nov7) - 20, 130, 'Oct 31–Nov 6: 5 h apart', { icon: 'alert', iconVar: '--amber', w: 230, delay: 0.9 });
    body += chip(290, 420, '09:00 New York = 15:00 Berlin', { icon: 'clock', iconVar: '--accent', w: 280, delay: 1.1 });
    body += chip(750, 420, 'in the gap weeks = 14:00 Berlin', { icon: 'clock', iconVar: '--amber', w: 300, delay: 1.2 });
    body += caption(VW / 2, 500, 'The offset between two zones is not a constant: store the zone and let the rules give the offset.', { delay: 1.4 });
    return done('New York and Berlin daylight-saving periods in 2027, and the weeks they are 5 hours apart');
  }

  /* ── recap ─────────────────────────────────────────────────────────────── */
  const card = tableCard(190, 60, { name: 'what to store', icon: 'clock', tone: 'accent', w: 660, delay: 0,
    cols: [
      { name: 'something happened', type: 'timestamptz (a UTC instant)' },
      { name: 'whose zone', type: "tz text · IANA name, e.g. 'Europe/Berlin'" },
      { name: 'a future local event', type: 'local timestamp + tz' },
      { name: 'a date or wall-clock rule', type: 'date / time / timestamp' },
      { name: 'a daily report', type: 'day = local date in the reader’s zone' },
      { name: 'servers and sessions', type: 'run in UTC; convert at the edges' },
    ] });
  body += card.svg;
  body += caption(VW / 2, card.bottom + 60, 'Store instants as UTC, keep the zone as a name, and convert to local time only to show or group.', { delay: 0.9 });
  return done('What to store for instants, zones, future events, dates and daily reports');
}
