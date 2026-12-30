/* booking-inventory-scene.js — "Bookings & Inventory" on the flat schema canvas
   (engine/schema2d.js), borrowing the time axis and validity spans of
   engine/time2d.js for the views where a stay is a range on a calendar.

   One story throughout: Harbor Inn, room 101. cara holds B1 [Mar 10, Mar 12);
   ada books B2 [Mar 14, Mar 16); ben races her for [Mar 15, Mar 17) (B3);
   later cara books B4 [Mar 16, Mar 18). Counted inventory: 5 deluxe rooms on
   Mar 14, 4 already booked.

   Views: 'naive', 'race', 'nights', 'exclude', 'holds', 'counter', 'locking',
   'odds', 'recap'. Unknown → recap. */

import { tableCard, connector, chip, band, caption, schema2dDefs, canvas, esc, VW, VH } from '../engine/schema2d.js';
import { timeDefs, timeAxis, validitySpan, cursor } from '../engine/time2d.js';

const SLUG = 'booking-inventory';

/* schema2d's assemble, plus time2d's defs so axis/spans render on this stage */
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

/* give one row/label (found by its exact text) a data-key so beats can use '#key' */
function keyText(svg, text, key) {
  return svg.replace(`>${esc(text)}</text>`, ` data-key="${key}">${esc(text)}</text>`);
}

/* calendar axis Mar 13 … Mar 19 */
const AX_X = 110, AX_W = 840, AX_Y = 470;
const DAYS = ['Mar 13', 'Mar 14', 'Mar 15', 'Mar 16', 'Mar 17', 'Mar 18', 'Mar 19'];
const dayAxis = (delay) => timeAxis(AX_X, AX_Y, AX_W, { ticks: DAYS, label: 'nights →', delay });
const dx = (ax, d) => ax.tx((d - 13) / 6);

export function renderBookingInventoryScene(snap) {
  const view = snap.view || 'recap';
  let body = '';

  /* ── naive: one bookings table, check then insert ──────────────────────── */
  if (view === 'naive') {
    const b = tableCard(50, 60, { name: 'bookings', icon: 'database', tone: 'accent', w: 300, delay: 0,
      cols: [
        { name: 'id', type: 'bigint', key: true },
        { name: 'room_id', type: 'int', fk: true },
        { name: 'check_in', type: 'date' },
        { name: 'check_out', type: 'date' },
        { name: 'guest', type: 'text' },
      ] });
    const rows = tableCard(50, 330, { name: 'room 101', icon: 'listOrdered', tone: 'slate', w: 300, delay: 0.3,
      cols: [{ name: 'B1 · cara', type: 'Mar 10 → Mar 12' }] });
    body += b.svg + rows.svg;
    body += chip(700, 110, '① SELECT stays overlapping Mar 14–16', { icon: 'search', iconVar: '--accent', w: 360, delay: 0.6 });
    body += chip(700, 190, '② none found → INSERT B2', { icon: 'bolt', iconVar: '--amber', w: 360, delay: 0.8 });
    body += connector({ x: 520, y: 110, side: 'left' }, { x: 520, y: 190, side: 'left' }, { bow: 40, delay: 0.9 }).svg;
    body += chip(700, 300, 'overlap: check_in < :out AND check_out > :in', { icon: 'target', iconVar: '--violet', w: 390, delay: 1.0 });
    body += caption(VW / 2, 540, 'The obvious design: look for an overlapping stay, and if there is none, insert. Correct for one user at a time.', { delay: 1.3 });
    return assemble({ aria: 'A bookings table and the check-then-insert algorithm', body, note: snap.note });
  }

  /* ── race: two transactions both see the room free ─────────────────────── */
  if (view === 'race') {
    body += band(30, 40, 980, 120, 'T1 · ada wants Mar 14–16', { delay: 0 });
    body += band(30, 180, 980, 120, 'T2 · ben wants Mar 15–17', { delay: 0.1 });
    body += chip(260, 115, 'T1: SELECT → none', { icon: 'search', iconVar: '--accent', w: 190, delay: 0.4 });
    body += chip(620, 115, 'T1: INSERT B2', { icon: 'bolt', iconVar: '--amber', w: 170, delay: 0.8 });
    body += chip(420, 255, 'T2: SELECT → none', { icon: 'search', iconVar: '--accent', w: 190, delay: 0.6 });
    body += chip(800, 255, 'T2: INSERT B3', { icon: 'bolt', iconVar: '--amber', w: 170, delay: 1.0 });
    const t = tableCard(300, 340, { name: 'bookings', icon: 'database', tone: 'rose', w: 440, delay: 1.1,
      cols: [
        { name: 'B1 · cara · 101', type: 'Mar 10 → Mar 12' },
        { name: 'B2 · ada · 101', type: 'Mar 14 → Mar 16', hot: true },
        { name: 'B3 · ben · 101', type: 'Mar 15 → Mar 17', hot: true },
      ] });
    body += t.svg;
    body += caption(VW / 2, 545, 'Both SELECTs run before either INSERT commits, so both see no overlap. Room 101 is now sold twice for the night of Mar 15.', { delay: 1.5 });
    return assemble({ aria: 'Two transactions racing: both check, both insert', body, note: snap.note });
  }

  /* ── nights: one row per room-night, primary key blocks the second claim ─ */
  if (view === 'nights') {
    const schema = tableCard(40, 60, { name: 'room_nights', icon: 'grid', tone: 'accent', w: 290, delay: 0,
      cols: [
        { name: 'room_id', type: 'int', key: true },
        { name: 'night', type: 'date', key: true },
        { name: 'booking_id', type: 'bigint', fk: true },
      ] });
    const claimed = tableCard(390, 60, { name: 'claimed nights', icon: 'listOrdered', tone: 'green', w: 260, delay: 0.3,
      cols: [
        { name: '101 · Mar 14', type: 'B2' },
        { name: '101 · Mar 15', type: 'B2' },
      ] });
    const ben = tableCard(720, 60, { name: 'ben: INSERT', icon: 'bolt', tone: 'rose', w: 270, delay: 0.6,
      cols: [
        { name: '101 · Mar 15', type: 'B3' },
        { name: '101 · Mar 16', type: 'B3' },
      ] });
    body += schema.svg + claimed.svg + ben.svg;
    body += chip(schema.cx, schema.bottom + 40, 'PRIMARY KEY (room_id, night)', { icon: 'key', iconVar: '--amber', w: 270, delay: 0.9 });
    body += chip(ben.cx, ben.bottom + 40, 'unique_violation → ROLLBACK', { icon: 'alert', iconVar: '--red', w: 260, delay: 1.1 });
    body += chip(claimed.cx, 340, 'a stay of N nights = N rows, one transaction', { icon: 'layers', iconVar: '--violet', w: 380, delay: 1.2 });
    body += caption(VW / 2, 520, 'The database, not the application, refuses the second claim on Mar 15. Ben’s whole transaction rolls back, Mar 16 included.', { delay: 1.4 });
    return assemble({ aria: 'A room-night inventory table with a primary key per night', body, note: snap.note });
  }

  /* ── exclude: daterange + exclusion constraint on a calendar ───────────── */
  if (view === 'exclude') {
    const b = tableCard(40, 40, { name: 'bookings', icon: 'database', tone: 'accent', w: 300, delay: 0,
      cols: [
        { name: 'id', type: 'bigint', key: true },
        { name: 'room_id', type: 'int', fk: true },
        { name: 'stay', type: 'daterange', hot: true },
      ] });
    body += b.svg;
    body += chip(690, 70, 'EXCLUDE USING gist (room_id WITH =, stay WITH &&)', { icon: 'lock', iconVar: '--accent', w: 450, delay: 0.4 });
    body += chip(690, 120, 'btree_gist supplies = for room_id', { icon: 'key', iconVar: '--amber', w: 300, delay: 0.6 });
    body += chip(690, 170, 'half-open [in, out): checkout day is free', { icon: 'check', iconVar: '--green', w: 360, delay: 0.7 });
    const ax = dayAxis(0.5); body += ax.svg;
    body += validitySpan(dx(ax, 14), dx(ax, 16), 400, { label: 'ada · B2', sub: '[14, 16)', tone: 'green', delay: 0.8 }).svg;
    body += validitySpan(dx(ax, 16), dx(ax, 18), 400, { label: 'cara · B4', sub: '[16, 18)', tone: 'accent', delay: 1.0 }).svg;
    body += validitySpan(dx(ax, 15), dx(ax, 17), 320, { label: 'ben · B3', sub: 'overlaps', tone: 'rose', delay: 1.2 }).svg;
    body += chip(150, 360, 'room 101', { icon: 'home', iconVar: '--ink-2', w: 110, delay: 0.5 });
    body += caption(VW / 2, 540, 'Postgres rejects any two rows with the same room_id whose ranges overlap. ada and cara touch on Mar 16 and both fit; ben overlaps ada.', { delay: 1.5 });
    return assemble({ aria: 'An exclusion constraint rejecting overlapping date ranges', body, note: snap.note });
  }

  /* ── holds: status machine with expiry, plus idempotency key ───────────── */
  if (view === 'holds') {
    const b = tableCard(40, 50, { name: 'bookings', icon: 'database', tone: 'accent', w: 330, delay: 0,
      cols: [
        { name: 'id', type: 'bigint', key: true },
        { name: 'stay', type: 'daterange' },
        { name: 'status', type: 'text', hot: true },
        { name: 'held_until', type: 'timestamptz', hot: true },
        { name: 'idem_key', type: 'text', hot: true },
      ] });
    body += b.svg;
    const H = { x: 500, y: 130 }, C = { x: 860, y: 130 }, E = { x: 860, y: 240 };
    body += connector({ x: H.x + 65, y: H.y, side: 'right' }, { x: C.x - 85, y: C.y, side: 'left' }, { label: 'paid', delay: 0.7 }).svg;
    body += connector({ x: H.x + 65, y: H.y, side: 'right' }, { x: E.x - 85, y: E.y, side: 'left' }, { label: 'timer ran out', delay: 0.8 }).svg;
    body += chip(H.x, H.y, 'held', { icon: 'clock', iconVar: '--amber', w: 130, delay: 0.4 });
    body += chip(C.x, C.y, 'confirmed', { icon: 'check', iconVar: '--green', w: 170, delay: 0.5 });
    body += chip(E.x, E.y, 'expired', { icon: 'trash', iconVar: '--red', w: 170, delay: 0.6 });
    body += chip(H.x, 72, 'held_until = now() + 10 min', { icon: 'clock', iconVar: '--ink-2', w: 250, delay: 0.9 });
    body += chip(700, 330, 'POST /bookings  Idempotency-Key: k-81', { icon: 'bolt', iconVar: '--accent', w: 370, delay: 1.0 });
    body += chip(700, 380, 'timeout → retry with k-81', { icon: 'replay', iconVar: '--amber', w: 370, delay: 1.1 });
    body += chip(700, 430, 'UNIQUE (idem_key) → same hold B2', { icon: 'key', iconVar: '--green', w: 370, delay: 1.2 });
    body += caption(VW / 2, 545, 'A hold reserves the room while the guest pays, and expires on its own. A retried request carries the same key and finds the same hold.', { delay: 1.4 });
    return assemble({ aria: 'Booking status with hold expiry, and an idempotency key', body, note: snap.note });
  }

  /* ── counter: counted inventory, atomic conditional increment ──────────── */
  if (view === 'counter') {
    const s = tableCard(40, 50, { name: 'inventory', icon: 'grid', tone: 'accent', w: 320, delay: 0,
      cols: [
        { name: 'room_type', type: 'text', key: true },
        { name: 'night', type: 'date', key: true },
        { name: 'total', type: 'int' },
        { name: 'booked', type: 'int', hot: true },
      ] });
    let rows = tableCard(40, 300, { name: 'deluxe rows', icon: 'listOrdered', tone: 'slate', w: 320, delay: 0.3,
      cols: [
        { name: 'Mar 14 · 4 of 5 booked', type: '' },
        { name: 'Mar 15 · 2 of 5 booked', type: '' },
      ] }).svg;
    rows = keyText(rows, 'Mar 14 · 4 of 5 booked', 'inv14');
    body += s.svg + rows;
    body += chip(540, 110, 'request A', { icon: 'app', iconVar: '--green', w: 140, delay: 0.5 });
    body += chip(540, 200, 'request B', { icon: 'app', iconVar: '--green', w: 140, delay: 0.6 });
    body += chip(820, 110, 'A: 1 row → 5 of 5', { icon: 'check', iconVar: '--green', w: 220, delay: 0.8 });
    body += chip(820, 200, 'B: 0 rows → sold out', { icon: 'lock', iconVar: '--red', w: 220, delay: 0.9 });
    body += chip(690, 300, 'UPDATE … SET booked = booked + 1', { icon: 'bolt', iconVar: '--amber', w: 330, delay: 1.0 });
    body += chip(690, 345, 'WHERE … AND booked < total', { icon: 'target', iconVar: '--accent', w: 330, delay: 1.1 });
    body += chip(690, 390, 'CHECK (booked <= total)', { icon: 'key', iconVar: '--violet', w: 330, delay: 1.2 });
    body += caption(VW / 2, 545, 'Rooms of a type, seats in a section, units of stock: one counter row per item and night. The test and the change are one statement.', { delay: 1.4 });
    return assemble({ aria: 'Counted inventory with an atomic conditional increment', body, note: snap.note });
  }

  /* ── locking: pessimistic vs optimistic vs conditional ─────────────────── */
  if (view === 'locking') {
    const cols = [
      { t: 'pessimistic', s: 'SELECT … FOR UPDATE', c: ['lock the row, then decide', 'others wait in line', 'fits: multi-row rules'] },
      { t: 'optimistic', s: 'version column', c: ['UPDATE … WHERE version = 7', '0 rows → reload, retry', 'fits: rare conflicts'] },
      { t: 'conditional', s: 'one atomic UPDATE', c: ['WHERE booked < total', 'no read, no retry loop', 'fits: counters, seats'] },
    ];
    const W = 312, G = 22, X0 = (VW - (W * 3 + G * 2)) / 2;
    cols.forEach((c, i) => {
      const x = X0 + i * (W + G);
      body += band(x, 50, W, 340, c.t, { sub: c.s, delay: i * 0.12 });
      c.c.forEach((t, j) => {
        const v = j === 1 ? '--amber' : j === 2 ? '--green' : '--accent';
        const ic = j === 1 ? 'clock' : j === 2 ? 'target' : 'lock';
        body += chip(x + W / 2, 150 + j * 76, t, { icon: ic, iconVar: v, w: 270, delay: 0.4 + i * 0.12 + j * 0.06 });
      });
    });
    body += chip(VW / 2, 440, 'seat maps: FOR UPDATE SKIP LOCKED picks any free seat', { icon: 'grid', iconVar: '--violet', w: 470, delay: 1.3 });
    body += caption(VW / 2, 520, 'All three are correct. They differ in who waits, who retries, and how a hot row behaves under load.', { delay: 1.5 });
    return assemble({ aria: 'Pessimistic, optimistic and conditional concurrency control', body, note: snap.note });
  }

  /* ── odds: the race window on a millisecond axis ───────────────────────── */
  if (view === 'odds') {
    const ax = timeAxis(110, 400, 840, { ticks: ['0 ms', '25', '50', '75', '100'], label: 'time →', delay: 0.2 });
    body += ax.svg;
    body += validitySpan(ax.tx(0), ax.tx(0.5), 330, { label: 'ada: SELECT … INSERT', sub: '50 ms', tone: 'amber', delay: 0.5 }).svg;
    body += cursor(ax.tx(0.3), 260, 410, { label: 'ben checks', tone: 'rose', delay: 1.0 });
    body += chip(VW / 2, 90, '20 requests/s for the same room-night', { icon: 'bolt', iconVar: '--accent', w: 360, delay: 0.3 });
    body += chip(VW / 2, 140, 'P(another arrives in 50 ms) = 1 − e^(−20 × 0.05) ≈ 63%', { icon: 'gauge', iconVar: '--red', w: 480, delay: 0.7 });
    body += caption(VW / 2, 520, 'Check-then-insert is only safe if nobody else arrives inside your window. For a hot room-night or seat, somebody usually does.', { delay: 1.4 });
    return assemble({ aria: 'The race window of check-then-insert on a time axis', body, note: snap.note });
  }

  /* ── recap ─────────────────────────────────────────────────────────────── */
  const b = tableCard(40, 60, { name: 'bookings', icon: 'database', tone: 'accent', w: 300, delay: 0,
    cols: [
      { name: 'room_id', type: 'int', fk: true },
      { name: 'stay', type: 'daterange', hot: true },
      { name: 'status', type: 'text' },
      { name: 'held_until', type: 'timestamptz' },
      { name: 'idem_key', type: 'text' },
    ] });
  const n = tableCard(370, 60, { name: 'room_nights', icon: 'grid', tone: 'green', w: 300, delay: 0.2,
    cols: [
      { name: 'room_id', type: 'int', key: true },
      { name: 'night', type: 'date', key: true },
      { name: 'booking_id', type: 'bigint', fk: true },
    ] });
  const inv = tableCard(700, 60, { name: 'inventory', icon: 'grid', tone: 'violet', w: 300, delay: 0.4,
    cols: [
      { name: 'room_type', type: 'text', key: true },
      { name: 'night', type: 'date', key: true },
      { name: 'total', type: 'int' },
      { name: 'booked', type: 'int' },
    ] });
  body += b.svg + n.svg + inv.svg;
  body += chip(b.cx, 330, 'EXCLUDE overlapping ranges', { icon: 'lock', iconVar: '--accent', w: 270, delay: 0.8 });
  body += chip(n.cx, 330, 'PK per room-night', { icon: 'key', iconVar: '--green', w: 270, delay: 0.9 });
  body += chip(inv.cx, 330, 'booked < total, atomically', { icon: 'target', iconVar: '--violet', w: 270, delay: 1.0 });
  body += chip(VW / 2, 400, 'holds expire · requests carry an idempotency key', { icon: 'clock', iconVar: '--amber', w: 430, delay: 1.2 });
  body += caption(VW / 2, 520, 'Let a constraint or one atomic statement decide who wins. Application checks alone lose races.', { delay: 1.4 });
  return assemble({ aria: 'Recap of the booking and inventory models', body, note: snap.note });
}
