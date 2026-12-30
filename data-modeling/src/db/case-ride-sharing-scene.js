/* case-ride-sharing-scene.js — the "Case: Ride-Sharing Trips" interview case,
   on the flat schema CANVAS (engine/schema2d.js).

   One consistent story (the same values as the lesson text), Fri 6 Mar 2026,
   local time. San Francisco (city 1, America/Los_Angeles, UTC−8 that day) and
   São Paulo (city 2, America/Sao_Paulo, UTC−3). Drivers: Dev 17, Kai 42 (SF), Luz 88 (SP).
     701 Ana  req 08:00 acc 08:01 Dev  pick 08:06 done 08:30          wait  6
     702 Bo   req 12:00 acc 12:03 Dev  pick 12:10 done 12:46          wait 10
     703 Cy   req 18:30 acc 18:31 Kai  cancelled by rider 18:35   surge 1.2×
     704 Eli  req 21:00 no driver, expired 21:05
     705 Di   req 23:40 acc 23:41 Kai  pick 23:51 done 00:05 (7 Mar) wait 11, surge 1.4× → $25.90
     → SF: 3 / 5 = 60 %, avg wait 9.0 min · SP (706–709): 3 / 4 = 75 %, 6.0 min
   Dev online 07:45–13:45 (360 min): on trip 24 + 36 = 60 → 16.7 %; with en route 72 → 20.0 %.
   Kai’s on-trip 23:51–00:05 splits 9 min (6 Mar) + 5 min (7 Mar).
   Pool (SP, 7 Mar): ride 9001 by Luz: Fe 08:00–08:20, Gil 08:07–08:31 → 31 min on the road.

   Views: 'prompt', 'entities', 'oltp', 'states', 'snapshot', 'completion',
   'utilisation', 'geo', 'pool', 'quiz', 'recap'. Unknown views fall through to 'recap'. */

import { tableCard, connector, chip, band, caption, assemble, esc, VW } from '../engine/schema2d.js';

const SLUG = 'case-ride-sharing';

/* ── small drawing helpers ───────────────────────────────────────────────── */
function cell(x, y, w, h, text, o = {}) {
  const fill = o.tone ? `color-mix(in srgb, var(${o.tone}) ${o.pct || 18}%, var(--surface))` : 'var(--surface)';
  const stroke = o.dashed ? 'var(--line-2, #c4cad2)' : (o.tone ? `color-mix(in srgb, var(${o.tone}) 45%, var(--line))` : 'var(--line)');
  let s = `<g class="sc-pop"${o.key ? ` data-key="${o.key}"` : ''} style="animation-delay:${(o.delay || 0).toFixed(2)}s">`;
  s += `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${o.rx || 8}" fill="${o.dashed ? 'none' : fill}" stroke="${stroke}" stroke-width="1.2"${o.dashed ? ' stroke-dasharray="4 4"' : ''}/>`;
  if (text) {
    const tx = o.left ? x + 14 : x + w / 2;
    s += `<text class="sc-chip__t" x="${tx}" y="${y + h / 2 + 4.5}" text-anchor="${o.left ? 'start' : 'middle'}">${esc(text)}</text>`;
  }
  return s + `</g>`;
}
function label(x, y, text, o = {}) {
  const anchor = o.anchor || 'middle';
  const fill = o.strong ? 'var(--ink, #15202b)' : 'var(--ink-2, #6b7682)';
  const font = o.strong ? '700 13px var(--sans, system-ui)' : '600 12px var(--sans, system-ui)';
  return `<text class="sc-fade"${o.key ? ` data-key="${o.key}"` : ''} x="${x}" y="${y}" text-anchor="${anchor}" style="animation-delay:${(o.delay || 0).toFixed(2)}s;fill:${fill};font:${font}">${esc(text)}</text>`;
}
function arrow(x1, y1, x2, y2, o = {}) {
  const ang = Math.atan2(y2 - y1, x2 - x1), a = 9;
  const h1 = [x2 - a * Math.cos(ang - 0.45), y2 - a * Math.sin(ang - 0.45)].map(n => n.toFixed(1));
  const h2 = [x2 - a * Math.cos(ang + 0.45), y2 - a * Math.sin(ang + 0.45)].map(n => n.toFixed(1));
  const col = o.tone ? `var(${o.tone})` : 'var(--ink-2)';
  return `<g class="sc-fade"${o.key ? ` data-key="${o.key}"` : ''} style="animation-delay:${(o.delay || 0).toFixed(2)}s"><path d="M${x1} ${y1} L${x2} ${y2} M${h1[0]} ${h1[1]} L${x2} ${y2} L${h2[0]} ${h2[1]}" fill="none" stroke="${col}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"${o.dash ? ' stroke-dasharray="5 4"' : ''}/></g>`;
}
/* a plain bar segment on a timeline */
function seg(x, y, w, h, tone, key, delay, pct = 45) {
  return `<g class="sc-pop" data-key="${key}" style="animation-delay:${delay.toFixed(2)}s"><rect x="${x}" y="${y}" width="${Math.max(2, w)}" height="${h}" rx="4" fill="color-mix(in srgb, var(${tone}) ${pct}%, var(--surface))" stroke="color-mix(in srgb, var(${tone}) 60%, var(--line))" stroke-width="1"/></g>`;
}

export function renderCaseRideSharingScene(snap) {
  const view = snap.view || 'recap';
  let body = '';
  const done = (aria) => assemble({ slug: SLUG, aria, body, note: snap.note });

  /* ── prompt ───────────────────────────────────────────────────────────── */
  if (view === 'prompt') {
    body += band(30, 46, 980, 104, 'The prompt', { delay: 0 });
    body += label(50, 104, '“Design the data model for an Uber-style app: riders, drivers, trips. Then give me', { anchor: 'start', strong: true, key: 'prompt-1', delay: 0.1 });
    body += label(50, 128, 'completion rate and average wait time per city per day, and driver utilisation.”', { anchor: 'start', strong: true, key: 'prompt-2', delay: 0.15 });
    body += label(265, 190, 'Clarifying questions', { strong: true, key: 'h-q', delay: 0.2 });
    body += label(775, 190, 'Agreed assumptions', { strong: true, key: 'h-a', delay: 0.2 });
    const QA = [
      ['scale', 'How big? cities, trips per day, drivers online', '~600 cities · 20M trips/day · 1M drivers at peak'],
      ['day', 'Per day in whose time zone?', 'Each city’s local day (its IANA zone)'],
      ['compl', 'Completion out of what: requests or accepted?', 'Completed ÷ all requests, no-driver ones too'],
      ['wait', 'Wait from when to when?', 'Request → pickup, for trips picked up'],
      ['util', 'Utilisation: on-trip time over what?', 'On-trip minutes ÷ online minutes, per driver-day'],
    ];
    QA.forEach(([k, q, a], i) => {
      const y = 206 + i * 54;
      body += cell(40, y, 450, 42, q, { left: true, key: `q-${k}`, delay: 0.3 + i * 0.08 });
      body += arrow(496, y + 21, 544, y + 21, { delay: 0.4 + i * 0.08 });
      body += cell(550, y, 450, 42, a, { left: true, tone: '--green', pct: 12, key: `a-${k}`, delay: 0.45 + i * 0.08 });
    });
    body += chip(VW / 2, 500, 'three metrics, three different denominators: pin each one', { icon: 'scroll', iconVar: '--accent', w: 450, delay: 1.0 });
    body += caption(VW / 2, 556, 'Every word in “per city per day” hides a decision: which day, whose clock, which trips.', { delay: 1.2 });
    return done('The ride-sharing prompt, five clarifying questions and the agreed assumptions');
  }

  /* ── entities ─────────────────────────────────────────────────────────── */
  if (view === 'entities') {
    const ri = tableCard(40, 70, { name: 'riders', icon: 'app', tone: 'accent', w: 240, delay: 0,
      cols: [{ name: 'rider_id', type: 'PK', key: true }, { name: 'home_city_id', type: '→ cities', fk: true }] });
    const dr = tableCard(40, 330, { name: 'drivers', icon: 'app', tone: 'violet', w: 240, delay: 0.1,
      cols: [{ name: 'driver_id', type: 'PK', key: true }, { name: 'vehicle_id', type: 'one active', fk: true }] });
    const tr = tableCard(370, 150, { name: 'trips', icon: 'listOrdered', tone: 'amber', w: 260, delay: 0.2,
      cols: [
        { name: 'trip_id', type: 'PK', key: true },
        { name: 'rider_id', type: 'always', fk: true },
        { name: 'driver_id', type: 'NULL until accepted', fk: true },
        { name: 'city_id', type: '→ cities', fk: true },
        { name: 'status', type: 'state machine', hot: true },
      ] });
    const ci = tableCard(370, 420, { name: 'cities', icon: 'globe', tone: 'green', w: 260, delay: 0.3,
      cols: [{ name: 'city_id', type: 'PK', key: true }, { name: 'tz', type: 'IANA zone' }] });
    body += ri.svg + dr.svg + tr.svg + ci.svg;
    body += connector({ x: ri.right, y: ri.rowCy(0), side: 'right' }, { x: tr.left, y: tr.rowCy(1), side: 'left' }, { from: 'one', to: 'many', label: '1 : N', delay: 0.6 }).svg;
    body += connector({ x: dr.right, y: dr.rowCy(0), side: 'right' }, { x: tr.left, y: tr.rowCy(2), side: 'left' }, { from: 'one', to: 'many', label: '0..1 : N', delay: 0.7 }).svg;
    body += connector({ x: tr.right, y: tr.rowCy(3), side: 'right' }, { x: ci.right, y: ci.rowCy(0), side: 'right' }, { from: 'many', to: 'one', bow: 50, delay: 0.8 }).svg;
    body += label(840, 82, 'Access patterns', { strong: true, key: 'h-ap', delay: 0.4 });
    const AP = [
      ['ap-request', 'W · rider requests a trip', '--amber'],
      ['ap-accept', 'W · exactly one driver accepts', '--amber'],
      ['ap-status', 'W · status changes, GPS every few s', '--amber'],
      ['ap-live', 'R · rider watches trip status, live', '--accent'],
      ['ap-near', 'R · idle drivers near a point', '--accent'],
      ['ap-metric', 'B · city-day metrics, driver-days', '--violet'],
    ];
    AP.forEach(([k, t, tone], i) => { body += cell(680, 100 + i * 70, 330, 40, t, { left: true, tone, pct: 12, key: k, delay: 0.5 + i * 0.07 }); });
    body += caption(VW / 2, 572, 'A trip belongs to one rider always and to one driver only once accepted; the city carries the clock.', { delay: 1.3 });
    return done('Entities riders, drivers, trips and cities with cardinality, and the access patterns');
  }

  /* ── oltp ─────────────────────────────────────────────────────────────── */
  if (view === 'oltp') {
    const ri = tableCard(30, 56, { name: 'riders', icon: 'app', tone: 'accent', w: 270, delay: 0,
      cols: [{ name: 'rider_id', type: 'int64', key: true }, { name: 'home_city_id', type: 'int64', fk: true }] });
    const dr = tableCard(30, 186, { name: 'drivers', icon: 'app', tone: 'violet', w: 270, delay: 0.1,
      cols: [{ name: 'driver_id', type: 'int64', key: true }, { name: 'vehicle_id', type: 'int64', fk: true }, { name: 'city_id', type: 'int64', fk: true }] });
    const ci = tableCard(30, 348, { name: 'cities', icon: 'globe', tone: 'green', w: 270, delay: 0.2,
      cols: [{ name: 'city_id', type: 'int64', key: true }, { name: 'name', type: 'string' }, { name: 'tz', type: 'IANA zone' }] });
    const tr = tableCard(360, 56, { name: 'trips', icon: 'listOrdered', tone: 'amber', w: 310, delay: 0.3,
      cols: [
        { name: 'trip_id', type: 'int64', key: true },
        { name: 'rider_id', type: 'int64', fk: true },
        { name: 'driver_id', type: 'int64 NULL', fk: true },
        { name: 'city_id', type: 'int64', fk: true },
        { name: 'status', type: 'enum', hot: true },
        { name: 'requested_at', type: 'timestamptz' },
        { name: 'accepted_at', type: 'timestamptz' },
        { name: 'picked_up_at', type: 'timestamptz' },
        { name: 'ended_at', type: 'timestamptz' },
        { name: 'surge_multiplier', type: 'numeric(3,2)', hot: true },
        { name: 'quoted_fare', type: 'numeric(10,2)', hot: true },
      ] });
    const ev = tableCard(730, 56, { name: 'trip_events', icon: 'scroll', tone: 'slate', w: 280, delay: 0.45,
      cols: [
        { name: 'trip_id', type: 'int64', key: true },
        { name: 'seq', type: 'int', key: true },
        { name: 'to_status', type: 'enum' },
        { name: 'at', type: 'timestamptz' },
      ] });
    const su = tableCard(730, 290, { name: 'surge_cells', icon: 'gauge', tone: 'rose', w: 280, delay: 0.55,
      cols: [
        { name: 'cell_id', type: 'H3 index', key: true },
        { name: 'window_start', type: 'timestamptz', key: true },
        { name: 'multiplier', type: 'numeric(3,2)' },
      ] });
    body += ri.svg + dr.svg + ci.svg + tr.svg + ev.svg + su.svg;
    body += connector({ x: ri.right, y: ri.rowCy(0), side: 'right' }, { x: tr.left, y: tr.rowCy(1), side: 'left' }, { from: 'one', to: 'many', delay: 0.7 }).svg;
    body += connector({ x: dr.right, y: dr.rowCy(0), side: 'right' }, { x: tr.left, y: tr.rowCy(2), side: 'left' }, { from: 'one', to: 'many', delay: 0.75 }).svg;
    body += connector({ x: ci.right, y: ci.rowCy(0), side: 'right' }, { x: tr.left, y: tr.rowCy(3), side: 'left' }, { from: 'one', to: 'many', delay: 0.8 }).svg;
    body += connector({ x: tr.right, y: tr.rowCy(0), side: 'right' }, { x: ev.left, y: ev.rowCy(0), side: 'left' }, { from: 'one', to: 'many', delay: 0.85 }).svg;
    body += connector({ x: su.left, y: su.rowCy(2), side: 'left' }, { x: tr.right, y: tr.rowCy(9), side: 'right' }, { ghost: true, delay: 0.9 }).svg;
    body += chip(870, 470, 'one active trip per driver', { icon: 'lock', iconVar: '--amber', w: 250, delay: 1.1 });
    body += chip(870, 508, 'price frozen on the trip', { icon: 'scale', iconVar: '--red', w: 250, delay: 1.2 });
    body += caption(VW / 2, 572, 'trips holds the current state; trip_events the history; the surge price is copied, not joined.', { delay: 1.4 });
    return done('OLTP tables riders, drivers, cities, trips, trip_events and surge_cells');
  }

  /* ── states: the trip state machine ───────────────────────────────────── */
  if (view === 'states') {
    const N = [['requested', 40], ['accepted', 290], ['picked_up', 540], ['completed', 790]];
    const Y = 190, W = 180, H = 50;
    N.forEach(([n, x], i) => { body += cell(x, Y, W, H, n, { tone: i === 3 ? '--green' : '--accent', pct: i === 3 ? 18 : 12, key: `s-${n}`, delay: 0.1 + i * 0.12, rx: 25 }); });
    body += cell(330, 340, 180, 50, 'cancelled', { tone: '--red', pct: 12, key: 's-cancelled', delay: 0.6, rx: 25 });
    const LAB = [['accept', 255], ['pick up', 505], ['drop off', 755]];
    LAB.forEach(([t, x], i) => {
      body += arrow(N[i][1] + W + 4, Y + H / 2, N[i + 1][1] - 4, Y + H / 2, { key: `e-${i}`, delay: 0.5 + i * 0.1 });
      body += label(x, Y - 10, t, { key: `el-${i}`, delay: 0.55 + i * 0.1 });
    });
    body += arrow(150, Y + H + 4, 360, 336, { key: 'e-c0', tone: '--red', delay: 0.8 });
    body += arrow(380, Y + H + 4, 430, 336, { key: 'e-c1', tone: '--red', delay: 0.85 });
    body += label(236, 312, 'rider · no driver', { anchor: 'end', key: 'el-c0', delay: 0.9 });
    body += label(452, 292, 'rider · driver', { anchor: 'start', key: 'el-c1', delay: 0.95 });
    body += cell(600, 340, 300, 50, 'after pickup: no cancel, only end', { dashed: true, key: 'no-cancel', delay: 1.0 });
    body += chip(VW / 2, 78, "UPDATE trips SET status = 'accepted', driver_id = 42", { icon: 'lock', iconVar: '--amber', w: 470, delay: 1.1 });
    body += chip(VW / 2, 114, "WHERE trip_id = 703 AND status = 'requested'", { icon: 'check', iconVar: '--green', w: 420, delay: 1.2 });
    body += cell(40, 430, 460, 40, '703 · seq 1 · accepted · 18:31 · driver 42', { left: true, key: 'ev-1', delay: 1.3 });
    body += cell(540, 430, 460, 40, '703 · seq 2 · cancelled · 18:35 · by rider', { left: true, key: 'ev-2', delay: 1.4 });
    body += chip(VW / 2, 500, 'a second driver’s UPDATE matches 0 rows: the offer moves on', { icon: 'alert', iconVar: '--red', w: 470, delay: 1.5 });
    body += caption(VW / 2, 556, 'Five states, five legal moves. The WHERE clause is the guard; trip_events records each move.', { delay: 1.7 });
    return done('The trip state machine with a guarded conditional update and the trip_events log');
  }

  /* ── snapshot: accumulating snapshot fact ─────────────────────────────── */
  if (view === 'snapshot') {
    const C = [
      { k: 'trip', t: 'trip', x: 40, w: 80 },
      { k: 'req', t: 'requested', x: 130, w: 100 },
      { k: 'acc', t: 'accepted', x: 240, w: 100 },
      { k: 'pick', t: 'picked up', x: 350, w: 100 },
      { k: 'end', t: 'ended', x: 460, w: 200 },
      { k: 'wait', t: 'wait', x: 670, w: 80 },
      { k: 'surge', t: 'surge', x: 760, w: 80 },
    ];
    C.forEach((c, i) => { body += label(c.x + c.w / 2, 112, c.t, { strong: true, key: `h-${c.k}`, delay: 0.05 + i * 0.03 }); });
    const R = [
      ['701', '08:00', '08:01', '08:06', 'completed 08:30', '6 min', '1.0×'],
      ['702', '12:00', '12:03', '12:10', 'completed 12:46', '10 min', '1.0×'],
      ['703', '18:30', '18:31', null, 'cancelled 18:35 · rider', null, '1.2×'],
      ['704', '21:00', null, null, 'cancelled 21:05 · no driver', null, '1.0×'],
      ['705', '23:40', '23:41', '23:51', 'completed 00:05 (+1 d)', '11 min', '1.4×'],
    ];
    R.forEach((r, i) => {
      const y = 128 + i * 50, d = 0.2 + i * 0.1;
      C.forEach((c, j) => {
        const v = r[j];
        const key = `${c.k}-${r[0]}`;
        if (v == null) body += cell(c.x, y, c.w, 40, '—', { dashed: true, key, delay: d + j * 0.03 });
        else if (j === 0) body += cell(c.x, y, c.w, 40, v, { tone: '--amber', pct: 16, key, delay: d });
        else if (j === 4) body += cell(c.x, y, c.w, 40, v, { tone: v.startsWith('completed') ? '--green' : '--red', pct: 12, key, delay: d + j * 0.03 });
        else body += cell(c.x, y, c.w, 40, v, { key, delay: d + j * 0.03 });
      });
    });
    body += label(940, 112, 'San Francisco', { strong: true, key: 'h-city', delay: 0.1 });
    body += label(940, 132, '6 Mar, local time', { key: 'h-local', delay: 0.15 });
    body += chip(940, 200, 'one row per trip', { icon: 'target', iconVar: '--amber', w: 160, delay: 1.0 });
    body += chip(940, 240, 'updated in place', { icon: 'replay', iconVar: '--accent', w: 160, delay: 1.1 });
    body += chip(300, 420, 'MERGE on trip_id as each milestone lands', { icon: 'merge', iconVar: '--accent', w: 360, delay: 1.2 });
    body += chip(730, 420, 'wait = picked_up_at − requested_at', { icon: 'clock', iconVar: '--violet', w: 320, delay: 1.3 });
    body += chip(300, 460, 'partition by request_date (local)', { icon: 'layers', iconVar: '--green', w: 300, delay: 1.4 });
    body += chip(730, 460, 'surge and fare frozen at request', { icon: 'scale', iconVar: '--red', w: 300, delay: 1.5 });
    body += caption(VW / 2, 540, 'An accumulating snapshot: one row per trip, a column per milestone, filled in as the trip moves.', { delay: 1.7 });
    return done('fct_trip as an accumulating snapshot: five San Francisco trips with milestone timestamps');
  }

  /* ── completion: local day vs UTC day ─────────────────────────────────── */
  if (view === 'completion') {
    const C = [
      { k: 'trip', t: 'trip', x: 40, w: 70 },
      { k: 'loc', t: 'requested · SF local', x: 120, w: 160 },
      { k: 'utc', t: 'same instant · UTC', x: 290, w: 160 },
      { k: 'out', t: 'outcome', x: 460, w: 180 },
    ];
    C.forEach((c, i) => { body += label(c.x + c.w / 2, 104, c.t, { strong: true, key: `h-${c.k}`, delay: 0.05 + i * 0.03 }); });
    const R = [
      ['701', '6 Mar 08:00', '6 Mar 16:00', 'completed · 6 min', true],
      ['702', '6 Mar 12:00', '6 Mar 20:00', 'completed · 10 min', true],
      ['703', '6 Mar 18:30', '7 Mar 02:30', 'cancelled · rider', false],
      ['704', '6 Mar 21:00', '7 Mar 05:00', 'no driver', false],
      ['705', '6 Mar 23:40', '7 Mar 07:40', 'completed · 11 min', true],
    ];
    R.forEach(([t, l, u, o, ok], i) => {
      const y = 120 + i * 48, d = 0.2 + i * 0.08;
      body += cell(C[0].x, y, C[0].w, 38, t, { tone: '--amber', pct: 16, key: `t-${t}`, delay: d });
      body += cell(C[1].x, y, C[1].w, 38, l, { tone: '--green', pct: 12, key: `l-${t}`, delay: d + 0.03 });
      body += cell(C[2].x, y, C[2].w, 38, u, { tone: u.startsWith('7') ? '--red' : null, pct: 10, key: `u-${t}`, delay: d + 0.06 });
      body += cell(C[3].x, y, C[3].w, 38, o, { tone: ok ? '--green' : '--red', pct: 10, key: `o-${t}`, delay: d + 0.09 });
    });
    body += label(840, 104, 'per city, per local day', { strong: true, key: 'h-res', delay: 0.6 });
    body += cell(680, 122, 330, 42, 'SF · 6 Mar: 3 / 5 = 60% · wait 9.0 min', { tone: '--green', pct: 14, key: 'res-sf', delay: 0.9 });
    body += cell(680, 176, 330, 42, 'São Paulo · 6 Mar: 3 / 4 = 75% · 6.0 min', { tone: '--green', pct: 14, key: 'res-sp', delay: 1.0 });
    body += cell(680, 262, 330, 42, 'UTC 6 Mar holds only 701, 702 of these', { tone: '--red', pct: 10, key: 'res-utc', delay: 1.1 });
    body += chip(300, 420, 'request_date = DATE(requested_at, city tz)', { icon: 'globe', iconVar: '--accent', w: 370, delay: 1.3 });
    body += chip(760, 420, 'AVG skips NULL pickups', { icon: 'clock', iconVar: '--violet', w: 220, delay: 1.4 });
    body += chip(300, 460, 'denominator: every request, 704 included', { icon: 'listOrdered', iconVar: '--amber', w: 350, delay: 1.5 });
    body += chip(760, 460, 'by request day: 705 stays on 6 Mar', { icon: 'check', iconVar: '--green', w: 310, delay: 1.6 });
    body += caption(VW / 2, 540, 'In San Francisco the UTC day starts at 16:00 local: bucket by UTC and every evening moves to tomorrow.', { delay: 1.8 });
    return done('San Francisco trips in local time and UTC, with completion rate and average wait per city per local day');
  }

  /* ── utilisation: driver state intervals ──────────────────────────────── */
  if (view === 'utilisation') {
    const X0 = 140, PXH = 120;                         // 07:30 at X0
    const tx = (h, m = 0) => X0 + (h + m / 60 - 7.5) * PXH;
    for (let h = 8; h <= 13; h++) body += label(tx(h), 104, `${String(h).padStart(2, '0')}:00`, { key: `tk-${h}`, delay: 0.05 + (h - 8) * 0.02 });
    body += label(X0 - 16, 159, 'Dev (17)', { anchor: 'end', strong: true, key: 'row-dev', delay: 0.1 });
    const Y = 136, H = 36;
    const S = [
      ['idle', [7, 45], [8, 1], '--ink-2', 'd-idle-1'],
      ['en_route', [8, 1], [8, 6], '--amber', 'd-er-701'],
      ['on_trip', [8, 6], [8, 30], '--green', 'd-ot-701'],
      ['idle', [8, 30], [12, 3], '--ink-2', 'd-idle-2'],
      ['en_route', [12, 3], [12, 10], '--amber', 'd-er-702'],
      ['on_trip', [12, 10], [12, 46], '--green', 'd-ot-702'],
      ['idle', [12, 46], [13, 45], '--ink-2', 'd-idle-3'],
    ];
    S.forEach(([st, a, b, tone, key], i) => {
      const x1 = tx(a[0], a[1]), x2 = tx(b[0], b[1]);
      body += seg(x1, Y, x2 - x1, H, tone, key, 0.2 + i * 0.06, st === 'idle' ? 14 : 45);
    });
    body += label(tx(8, 18), Y - 10, '701', { strong: true, key: 'lab-701', delay: 0.7 });
    body += label(tx(12, 28), Y - 10, '702', { strong: true, key: 'lab-702', delay: 0.75 });
    body += label(tx(7, 45), Y + H + 20, '07:45 online', { key: 'lab-on', delay: 0.8 });
    body += label(tx(13, 45), Y + H + 20, '13:45 offline', { key: 'lab-off', delay: 0.85 });
    body += cell(40, 230, 225, 42, 'online: 360 min', { key: 'tot-online', delay: 1.0 });
    body += cell(280, 230, 225, 42, 'on trip: 24 + 36 = 60', { tone: '--green', pct: 16, key: 'tot-trip', delay: 1.1 });
    body += cell(520, 230, 225, 42, '60 ÷ 360 = 16.7%', { tone: '--green', pct: 16, key: 'tot-util', delay: 1.2 });
    body += cell(760, 230, 250, 42, 'with en route: 72 ÷ 360 = 20.0%', { tone: '--amber', pct: 14, key: 'tot-eng', delay: 1.3 });

    /* Kai: an interval across local midnight */
    const K0 = 300, KPX = 240;                          // 23:00 at K0
    const kx = (h, m = 0) => K0 + (h + m / 60 - 23) * KPX;
    body += label(K0 - 20, 383, 'Kai (42) · trip 705', { anchor: 'end', strong: true, key: 'row-kai', delay: 1.4 });
    body += label(kx(23), 336, '23:00', { key: 'ktk-0', delay: 1.4 });
    body += label(kx(24), 336, '00:00 · 7 Mar', { strong: true, key: 'ktk-1', delay: 1.4 });
    body += label(kx(25), 336, '01:00', { key: 'ktk-2', delay: 1.4 });
    body += seg(kx(23, 41), 362, kx(23, 51) - kx(23, 41), 36, '--amber', 'k-er', 1.5);
    body += seg(kx(23, 51), 362, kx(24) - kx(23, 51), 36, '--green', 'k-a', 1.55);
    body += seg(kx(24), 362, kx(24, 5) - kx(24), 36, '--green', 'k-b', 1.6);
    body += `<g class="sc-fade" data-key="k-mid" style="animation-delay:1.45s"><line x1="${kx(24)}" y1="346" x2="${kx(24)}" y2="420" stroke="var(--ink-2)" stroke-width="1.6" stroke-dasharray="5 5"/></g>`;
    body += label(kx(23, 50), 438, '9 min → 6 Mar', { strong: true, key: 'k-lab-a', delay: 1.7 });
    body += label(kx(24, 22), 438, '5 min → 7 Mar', { strong: true, key: 'k-lab-b', delay: 1.75 });
    body += chip(240, 490, 'idle', { icon: 'clock', iconVar: '--ink-2', w: 80, delay: 1.8 });
    body += chip(360, 490, 'en route', { icon: 'clock', iconVar: '--amber', w: 110, delay: 1.85 });
    body += chip(490, 490, 'on trip', { icon: 'clock', iconVar: '--green', w: 100, delay: 1.9 });
    body += chip(760, 490, 'clip intervals at local midnight', { icon: 'globe', iconVar: '--accent', w: 290, delay: 1.95 });
    body += caption(VW / 2, 552, 'Utilisation is a ratio of durations: sum the on-trip seconds over the online seconds, per driver and local day.', { delay: 2.1 });
    return done('Driver state intervals: Dev’s day and Kai’s trip split at local midnight');
  }

  /* ── geo: hot city scale ──────────────────────────────────────────────── */
  if (view === 'geo') {
    body += label(220, 76, 'San Francisco · idle drivers per cell, 23:30', { strong: true, key: 'h-grid', delay: 0.05 });
    const G = [
      [2, 3, 5, 4, 2, 1],
      [3, 9, 14, 11, 4, 2],
      [4, 16, 118, 21, 6, 2],
      [2, 6, 12, 8, 3, 1],
    ];
    G.forEach((row, r) => row.forEach((v, c) => {
      const hot = v === 118;
      const pct = hot ? 55 : Math.min(40, 6 + v * 1.4);
      body += cell(40 + c * 62, 96 + r * 62, 56, 56, String(v), { tone: hot ? '--red' : '--amber', pct, key: hot ? 'cell-hot' : `cell-${r}-${c}`, delay: 0.1 + (r * 6 + c) * 0.02 });
    }));
    body += chip(220, 370, 'one event, one cell: the hot key', { icon: 'alert', iconVar: '--red', w: 280, delay: 0.8 });
    body += chip(220, 410, 'split it: a finer H3 resolution', { icon: 'grid', iconVar: '--green', w: 280, delay: 0.9 });
    const L = [
      ['pings', '1M drivers ÷ 4 s = 250,000 location writes/s', null],
      ['by-city', 'keyed by city_id: SF is one hot partition', '--red'],
      ['by-cell', 'live index: in memory, keyed by H3 cell', '--green'],
      ['trips-shard', 'trips sharded by trip_id; city_id a column', '--green'],
      ['wh', 'warehouse: pings by date, clustered by city, cell', '--accent'],
    ];
    L.forEach(([k, t, tone], i) => { body += cell(450, 96 + i * 58, 560, 44, t, { left: true, tone, pct: tone ? 12 : 0, key: k, delay: 0.4 + i * 0.1 }); });
    body += caption(VW / 2, 540, 'Location pings dwarf trips, and they pile up where people are: spread by cell, not by city.', { delay: 1.4 });
    return done('A heat grid of drivers per H3 cell in San Francisco and where each kind of write is stored');
  }

  /* ── pool: one ride, many riders ──────────────────────────────────────── */
  if (view === 'pool') {
    const tr = tableCard(30, 70, { name: 'trips', icon: 'listOrdered', tone: 'amber', w: 290, delay: 0,
      cols: [
        { name: 'trip_id', type: 'int64', key: true },
        { name: 'rider_id', type: 'int64', fk: true },
        { name: 'ride_id', type: 'int64 NULL · new', fk: true, hot: true },
        { name: 'status', type: 'enum' },
        { name: 'fare', type: 'per rider' },
      ] });
    const rd = tableCard(390, 70, { name: 'rides', icon: 'app', tone: 'violet', w: 270, delay: 0.2,
      cols: [
        { name: 'ride_id', type: 'int64', key: true },
        { name: 'driver_id', type: 'int64', fk: true },
        { name: 'started_at', type: 'timestamptz' },
        { name: 'ended_at', type: 'timestamptz' },
      ] });
    const st = tableCard(730, 70, { name: 'ride_stops', icon: 'listOrdered', tone: 'green', w: 280, delay: 0.4,
      cols: [
        { name: '1 · pick up', type: '710 Fe · 08:00' },
        { name: '2 · pick up', type: '711 Gil · 08:07' },
        { name: '3 · drop off', type: '710 Fe · 08:20' },
        { name: '4 · drop off', type: '711 Gil · 08:31' },
      ] });
    body += tr.svg + rd.svg + st.svg;
    body += connector({ x: tr.right, y: tr.rowCy(2), side: 'right' }, { x: rd.left, y: rd.rowCy(0), side: 'left' }, { from: 'many', to: 'one', label: 'N : 1', delay: 0.6 }).svg;
    body += connector({ x: rd.right, y: rd.rowCy(0), side: 'right' }, { x: st.left, y: st.rowCy(0), side: 'left' }, { from: 'one', to: 'many', delay: 0.7 }).svg;
    body += cell(30, 330, 470, 44, 'fct_trip: still one row per rider request', { left: true, tone: '--green', pct: 12, key: 'f-trip', delay: 0.9 });
    body += cell(540, 330, 470, 44, 'fct_ride: one row per vehicle journey (new)', { left: true, tone: '--violet', pct: 14, key: 'f-ride', delay: 1.0 });
    body += cell(30, 390, 470, 44, 'summing rider trips: 20 + 24 = 44 min', { left: true, tone: '--red', pct: 10, key: 'f-double', delay: 1.1 });
    body += cell(540, 390, 470, 44, 'driver on the road: 08:00 → 08:31 = 31 min', { left: true, tone: '--green', pct: 12, key: 'f-once', delay: 1.2 });
    body += chip(VW / 2, 470, 'completion stays per rider; utilisation counts the vehicle once', { icon: 'target', iconVar: '--accent', w: 470, delay: 1.4 });
    body += caption(VW / 2, 540, 'A pooled ride is a new entity between driver and trips: rides 1 : N trips, ordered by ride_stops.', { delay: 1.6 });
    return done('Pooled rides: trips point to a shared ride with ordered stops; two facts at two grains');
  }

  /* ── quiz ─────────────────────────────────────────────────────────────── */
  if (view === 'quiz') {
    body += label(VW / 2, 84, 'Follow-ups the interviewer fires after the SQL', { strong: true, key: 'h-quiz', delay: 0.05 });
    const Q = [
      ['fq-1', 'Two drivers tap Accept at once?', '--amber'],
      ['fq-2', 'Why copy the surge onto the trip?', '--red'],
      ['fq-3', 'Kai’s 23:51–00:05: which day?', '--accent'],
      ['fq-4', 'Pooling pushed utilisation past 100%?', '--violet'],
    ];
    Q.forEach(([k, t, tone], i) => {
      const x = i % 2 ? 540 : 60, y = 120 + Math.floor(i / 2) * 140;
      body += cell(x, y, 440, 100, t, { tone, pct: 14, key: k, delay: 0.2 + i * 0.12, rx: 12 });
    });
    body += chip(VW / 2, 450, 'answer with the tables you drew and the numbers you computed', { icon: 'target', iconVar: '--accent', w: 480, delay: 0.9 });
    body += caption(VW / 2, 530, 'Each follow-up checks one decision: the guard, the frozen price, the local day, the grain.', { delay: 1.1 });
    return done('Four follow-up questions an interviewer asks about the ride-sharing model');
  }

  /* ── recap / default ──────────────────────────────────────────────────── */
  body += band(20, 56, 320, 430, 'OLTP', { sub: 'run the marketplace', delay: 0 });
  body += band(360, 56, 320, 430, 'Warehouse', { sub: 'answer the metrics', delay: 0.1 });
  body += band(700, 56, 320, 430, 'Answers', { sub: '6 March 2026, local days', delay: 0.2 });
  const t = tableCard(40, 120, { name: 'trips', icon: 'listOrdered', tone: 'amber', w: 280, delay: 0.2, cols: [{ name: 'status', type: 'guarded' }, { name: 'surge, fare', type: 'frozen' }] });
  const e = tableCard(40, 250, { name: 'trip_events', icon: 'scroll', tone: 'slate', w: 280, delay: 0.3, cols: [{ name: 'one row per move', type: 'history' }] });
  const c = tableCard(40, 350, { name: 'cities', icon: 'globe', tone: 'green', w: 280, delay: 0.4, cols: [{ name: 'tz', type: 'IANA zone' }] });
  const ft = tableCard(380, 120, { name: 'fct_trip', icon: 'listOrdered', tone: 'amber', w: 280, delay: 0.5, cols: [{ name: 'one row per trip', type: 'grain' }, { name: 'request_date', type: 'local' }] });
  const fs = tableCard(380, 290, { name: 'fct_driver_state', icon: 'clock', tone: 'green', w: 280, delay: 0.6, cols: [{ name: 'one row per interval', type: 'grain' }] });
  body += t.svg + e.svg + c.svg + ft.svg + fs.svg;
  body += connector({ x: t.right, y: t.rowCy(0), side: 'right' }, { x: ft.left, y: ft.rowCy(0), side: 'left' }, { delay: 0.9 }).svg;
  body += connector({ x: e.right, y: e.rowCy(0), side: 'right' }, { x: fs.left, y: fs.rowCy(0), side: 'left' }, { delay: 0.95 }).svg;
  body += cell(720, 120, 280, 44, 'SF: 60% · wait 9.0 min', { tone: '--green', pct: 14, key: 'ans-sf', delay: 1.1 });
  body += cell(720, 180, 280, 44, 'São Paulo: 75% · wait 6.0 min', { tone: '--green', pct: 14, key: 'ans-sp', delay: 1.2 });
  body += cell(720, 240, 280, 44, 'Dev: 16.7% on trip', { tone: '--green', pct: 14, key: 'ans-dev', delay: 1.3 });
  body += cell(720, 320, 280, 44, 'scale: spread by H3 cell', { tone: '--accent', pct: 14, key: 'ans-geo', delay: 1.4 });
  body += cell(720, 380, 280, 44, 'pooling: rides 1 : N trips', { tone: '--violet', pct: 14, key: 'ans-pool', delay: 1.5 });
  body += connector({ x: ft.right, y: ft.rowCy(0), side: 'right' }, { x: 720, y: 142, side: 'left' }, { delay: 1.15 }).svg;
  body += connector({ x: fs.right, y: fs.rowCy(0), side: 'right' }, { x: 720, y: 262, side: 'left' }, { delay: 1.25 }).svg;
  body += caption(VW / 2, 540, 'Guard the state machine, freeze the price, snapshot the lifecycle, and count every day on the city’s own clock.', { delay: 1.7 });
  return done('Recap: OLTP tables, warehouse facts and the computed answers');
}
