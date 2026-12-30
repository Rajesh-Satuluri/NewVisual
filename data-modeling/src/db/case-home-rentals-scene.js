/* case-home-rentals-scene.js — "Case: Home-Rental Marketplace" on the flat
   schema canvas (engine/schema2d.js).

   One story throughout (the same values as the lesson text):
     host Maya owns L10 "Alfama loft" (Lisbon) and L11; Rui owns L12 (Porto).
     L10, April 2027 (Apr 1 is a Thursday):
       B0 dev   Mar 30 → Apr 3   (2 April nights: Apr 1, 2)
       B1 ada   Apr 5 → Apr 9    (4 nights)
       B2 ben   Apr 12 → Apr 15  (3 nights)
       blocked  Apr 16 → Apr 20  (4 nights, owner use)
       B3 cara  Apr 22 → Apr 29  (7 nights)
     → 16 booked, 4 blocked, 10 open; occupancy 16 / 26 = 61.5 %
       (by check-in month: 14 / 30 = 46.7 %). L11 9 / 30 = 30.0 %, L12 21 / 28 = 75.0 %.
     Search cohort Thu Apr 1 (Lisbon time): ada 3 searches, ben 2, cara 1,
     eli 1, fay 1 = 8 searches, 5 searchers; viewed 4; requested within 7
     days 3 (ada, ben, eli); confirmed 2 (ada Apr 1, ben Apr 3) → 40 %.
     cara booked B3 on Apr 9 (outside the window); eli was declined.
     dim_listing L10: 501 (instant off, flexible) → Apr 10; 502 (instant on,
     flexible) Apr 10 → Apr 18; 503 (instant on, strict) from Apr 18.

   Views: 'prompt', 'entities', 'oltp', 'star', 'occupancy', 'funnel',
   'scale', 'change', 'quiz', 'recap'. Unknown → recap. */

import { tableCard, connector, chip, band, caption, assemble, esc, VW } from '../engine/schema2d.js';

const SLUG = 'case-home-rentals';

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

/* ── April 2027 for L10: night → state ───────────────────────────────────── */
const NIGHT = {};
for (let d = 1; d <= 30; d++) NIGHT[d] = 'open';
[1, 2].forEach(d => { NIGHT[d] = 'B0'; });
[5, 6, 7, 8].forEach(d => { NIGHT[d] = 'B1'; });
[12, 13, 14].forEach(d => { NIGHT[d] = 'B2'; });
[16, 17, 18, 19].forEach(d => { NIGHT[d] = 'blocked'; });
[22, 23, 24, 25, 26, 27, 28].forEach(d => { NIGHT[d] = 'B3'; });
const TONE_OF = { B0: '--violet', B1: '--accent', B2: '--green', B3: '--amber', blocked: '--red' };

export function renderCaseHomeRentalsScene(snap) {
  const view = snap.view || 'recap';
  let body = '';
  const done = (aria) => assemble({ slug: SLUG, aria, body, note: snap.note });

  /* ── prompt: clarifying questions and agreed assumptions ───────────────── */
  if (view === 'prompt') {
    body += chip(VW / 2, 44, '“Design the data model for an Airbnb-style home-rental marketplace.”', { icon: 'app', iconVar: '--accent', w: 600, delay: 0 });
    body += band(30, 84, 480, 400, 'Ask first', { sub: 'clarifying questions', delay: 0.2 });
    body += band(530, 84, 480, 400, 'Agreed', { sub: 'assumptions to say out loud', delay: 0.3 });
    const Q = [
      'Surfaces? search, listing page, booking, host',
      'Scale? listings, searches and bookings a day',
      'Decisions? pricing, ranking, host quality',
      'Freshness? search live, metrics daily',
      'History? attributes as they were at the time',
    ];
    const A = [
      'priced per night, set by the host',
      '8 M listings, 12-month calendar',
      'a night is never sold twice',
      'reporting day = market local date',
      'two-sided reviews after checkout',
    ];
    const ICQ = ['app', 'scale', 'target', 'clock', 'layers'];
    const ICA = ['scale', 'grid', 'lock', 'globe', 'check'];
    Q.forEach((t, i) => { body += chip(270, 170 + i * 62, t, { icon: ICQ[i], iconVar: '--accent', w: 420, delay: 0.4 + i * 0.1 }); });
    A.forEach((t, i) => { body += chip(770, 170 + i * 62, t, { icon: ICA[i], iconVar: '--green', w: 360, delay: 0.9 + i * 0.1 }); });
    body += caption(VW / 2, 545, 'Five questions buy you a scoped problem. Write the answers down: every later table and metric depends on them.', { delay: 1.5 });
    return done('The interview prompt, clarifying questions and agreed assumptions');
  }

  /* ── entities: nouns, cardinality, access patterns ─────────────────────── */
  if (view === 'entities') {
    const us = tableCard(40, 50, { name: 'users', icon: 'app', tone: 'slate', w: 220, delay: 0,
      cols: [{ name: 'user_id', type: 'PK', key: true }, { name: 'as host', type: 'role' }, { name: 'as guest', type: 'role' }] });
    const li = tableCard(400, 50, { name: 'listings', icon: 'home', tone: 'accent', w: 240, delay: 0.15,
      cols: [{ name: 'listing_id', type: 'PK', key: true }, { name: 'host_id', type: 'FK', fk: true }, { name: 'city', type: 'Lisbon' }] });
    const ca = tableCard(760, 50, { name: 'calendar nights', icon: 'grid', tone: 'violet', w: 250, delay: 0.3,
      cols: [{ name: 'listing_id', type: 'FK', fk: true }, { name: 'night', type: 'date', key: true }, { name: 'status', type: 'open…' }] });
    const rv = tableCard(40, 270, { name: 'reviews', icon: 'check', tone: 'green', w: 220, delay: 0.45,
      cols: [{ name: 'booking_id', type: 'FK', fk: true }, { name: 'author role', type: 'g / h' }, { name: 'rating', type: '1–5' }] });
    const bk = tableCard(400, 270, { name: 'bookings', icon: 'database', tone: 'amber', w: 240, delay: 0.6,
      cols: [{ name: 'booking_id', type: 'PK', key: true }, { name: 'guest_id', type: 'FK', fk: true }, { name: 'listing_id', type: 'FK', fk: true }, { name: 'stay', type: '[in, out)' }] });
    const se = tableCard(760, 270, { name: 'search events', icon: 'search', tone: 'slate', w: 250, delay: 0.75,
      cols: [{ name: 'user_id', type: 'id' }, { name: 'event_ts', type: 'UTC' }, { name: 'market, dates', type: 'query' }] });
    body += us.svg + li.svg + ca.svg + rv.svg + bk.svg + se.svg;
    body += connector({ x: us.right, y: us.rowCy(1), side: 'right' }, { x: li.left, y: li.rowCy(1), side: 'left' }, { from: 'one', to: 'many', label: 'hosts 1:N', delay: 0.9 }).svg;
    body += connector({ x: li.right, y: li.rowCy(0), side: 'right' }, { x: ca.left, y: ca.rowCy(0), side: 'left' }, { from: 'one', to: 'many', label: '1:N', delay: 1.0 }).svg;
    body += connector({ x: us.right, y: us.rowCy(2), side: 'right' }, { x: bk.left, y: bk.rowCy(1), side: 'left' }, { from: 'one', to: 'many', label: 'books 1:N', delay: 1.1 }).svg;
    body += connector({ x: bk.left, y: bk.rowCy(0), side: 'left' }, { x: rv.right, y: rv.rowCy(0), side: 'right' }, { from: 'one', to: 'many', label: '0..2', delay: 1.2 }).svg;
    body += connector({ x: bk.right, y: bk.rowCy(3), side: 'right' }, { x: ca.left, y: ca.rowCy(2), side: 'left' }, { from: 'one', to: 'many', label: 'claims', delay: 1.3 }).svg;
    body += chip(290, 478, 'search: city + dates + guests → free listings', { icon: 'search', iconVar: '--accent', w: 410, delay: 1.4 });
    body += chip(750, 478, 'book: claim every night, atomically', { icon: 'lock', iconVar: '--red', w: 360, delay: 1.5 });
    body += chip(290, 516, 'host: upcoming stays per listing', { icon: 'home', iconVar: '--green', w: 410, delay: 1.6 });
    body += chip(750, 516, 'analytics: occupancy, conversion', { icon: 'gauge', iconVar: '--violet', w: 360, delay: 1.7 });
    body += caption(VW / 2, 572, 'Six nouns, five relationships, four access patterns. Search reads dominate; booking writes must be exact.', { delay: 1.9 });
    return done('Core entities, cardinality and access patterns of a rental marketplace');
  }

  /* ── oltp: the transactional tables ────────────────────────────────────── */
  if (view === 'oltp') {
    const li = tableCard(30, 36, { name: 'listings', icon: 'home', tone: 'accent', w: 290, delay: 0,
      cols: [
        { name: 'listing_id', type: 'bigint', key: true },
        { name: 'host_id', type: 'bigint', fk: true },
        { name: 'city', type: 'text' },
        { name: 'max_guests', type: 'int' },
        { name: 'instant_book', type: 'bool' },
      ] });
    const us = tableCard(30, 290, { name: 'users', icon: 'app', tone: 'slate', w: 290, delay: 0.15,
      cols: [
        { name: 'user_id', type: 'bigint', key: true },
        { name: 'name', type: 'text' },
        { name: 'country', type: 'char(2)' },
      ] });
    const ca = tableCard(375, 36, { name: 'listing_calendar', icon: 'grid', tone: 'violet', w: 300, delay: 0.3,
      cols: [
        { name: 'listing_id', type: 'bigint', key: true },
        { name: 'night', type: 'date', key: true },
        { name: 'status', type: 'text', hot: true },
        { name: 'price_cents', type: 'int' },
        { name: 'booking_id', type: 'bigint', fk: true },
      ] });
    const rv = tableCard(375, 290, { name: 'reviews', icon: 'check', tone: 'green', w: 300, delay: 0.45,
      cols: [
        { name: 'review_id', type: 'bigint', key: true },
        { name: 'booking_id', type: 'bigint', fk: true },
        { name: 'author_role', type: 'guest|host', hot: true },
        { name: 'rating', type: 'smallint' },
      ] });
    const bk = tableCard(730, 36, { name: 'bookings', icon: 'database', tone: 'amber', w: 290, delay: 0.6,
      cols: [
        { name: 'booking_id', type: 'bigint', key: true },
        { name: 'listing_id', type: 'bigint', fk: true },
        { name: 'guest_id', type: 'bigint', fk: true },
        { name: 'check_in', type: 'date' },
        { name: 'check_out', type: 'date' },
        { name: 'status', type: 'text', hot: true },
        { name: 'total_cents', type: 'bigint' },
      ] });
    body += li.svg + us.svg + ca.svg + rv.svg + bk.svg;
    body += connector({ x: li.right, y: li.rowCy(0), side: 'right' }, { x: ca.left, y: ca.rowCy(0), side: 'left' }, { from: 'one', to: 'many', delay: 0.8 }).svg;
    body += connector({ x: ca.right, y: ca.rowCy(4), side: 'right' }, { x: bk.left, y: bk.rowCy(0), side: 'left' }, { from: 'many', to: 'one', delay: 0.9 }).svg;
    body += connector({ x: rv.right, y: rv.rowCy(1), side: 'right' }, { x: bk.left, y: bk.rowCy(0), side: 'left' }, { from: 'many', to: 'one', delay: 1.0 }).svg;
    body += chip(875, 350, 'requested → confirmed | declined', { icon: 'listOrdered', iconVar: '--amber', w: 290, delay: 1.1 });
    body += chip(875, 390, 'confirmed → cancelled', { icon: 'trash', iconVar: '--red', w: 290, delay: 1.15 });
    body += chip(175, 500, 'PK (listing_id, night)', { icon: 'key', iconVar: '--amber', w: 250, delay: 1.2 });
    body += chip(525, 500, 'UNIQUE (booking_id, author_role)', { icon: 'key', iconVar: '--green', w: 300, delay: 1.3 });
    body += chip(875, 500, 'money: integer cents + currency', { icon: 'scale', iconVar: '--violet', w: 290, delay: 1.4 });
    body += caption(VW / 2, 560, 'The calendar row per listing-night carries status and price; its primary key is what makes a double booking impossible.', { delay: 1.6 });
    return done('The OLTP tables of the rental marketplace');
  }

  /* ── star: facts at declared grains + SCD2 dim_listing ─────────────────── */
  if (view === 'star') {
    const dl = tableCard(30, 36, { name: 'dim_listing', icon: 'folder', tone: 'violet', w: 280, delay: 0,
      cols: [
        { name: 'listing_key', type: 'surrogate', key: true },
        { name: 'listing_id', type: 'natural' },
        { name: 'instant_book', type: 'bool', hot: true },
        { name: 'valid_from', type: 'date' },
        { name: 'valid_to', type: 'date' },
      ] });
    const fn = tableCard(370, 36, { name: 'fct_listing_night', icon: 'grid', tone: 'accent', w: 300, delay: 0.2,
      cols: [
        { name: 'listing_key', type: 'FK', fk: true },
        { name: 'night', type: 'date', key: true },
        { name: 'status', type: 'text' },
        { name: 'price_cents', type: 'int' },
        { name: 'booking_id', type: 'degenerate' },
      ] });
    const dd = tableCard(730, 36, { name: 'dim_date', icon: 'clock', tone: 'slate', w: 280, delay: 0.35,
      cols: [
        { name: 'date', type: 'date', key: true },
        { name: 'month', type: 'date' },
        { name: 'is_weekend', type: 'bool' },
      ] });
    const ver = tableCard(30, 300, { name: 'L10 versions', icon: 'layers', tone: 'violet', w: 280, delay: 0.5,
      cols: [
        { name: '501 · instant off', type: '→ Apr 10' },
        { name: '502 · instant on', type: 'Apr 10 → ∞', hot: true },
      ] });
    const fb = tableCard(370, 300, { name: 'fct_booking', icon: 'database', tone: 'amber', w: 300, delay: 0.65,
      cols: [
        { name: 'booking_id', type: 'bigint', key: true },
        { name: 'listing_key', type: 'FK', fk: true },
        { name: 'guest_id', type: 'bigint' },
        { name: 'requested_at', type: 'ts' },
        { name: 'confirmed_at', type: 'ts' },
        { name: 'cancelled_at', type: 'ts' },
      ] });
    const fs = tableCard(730, 236, { name: 'fct_search', icon: 'search', tone: 'slate', w: 280, delay: 0.8,
      cols: [
        { name: 'event_id', type: 'string', key: true },
        { name: 'user_id', type: 'bigint' },
        { name: 'event_ts', type: 'UTC' },
        { name: 'market', type: 'text' },
        { name: 'search_date_local', type: 'date' },
      ] });
    body += dl.svg + fn.svg + dd.svg + ver.svg + fb.svg + fs.svg;
    body += connector({ x: dl.right, y: dl.rowCy(0), side: 'right' }, { x: fn.left, y: fn.rowCy(0), side: 'left' }, { from: 'one', to: 'many', delay: 1.0 }).svg;
    body += connector({ x: fn.right, y: fn.rowCy(1), side: 'right' }, { x: dd.left, y: dd.rowCy(0), side: 'left' }, { from: 'many', to: 'one', delay: 1.1 }).svg;
    body += connector({ x: fb.left, y: fb.rowCy(1), side: 'left' }, { x: dl.right, y: dl.rowCy(0), side: 'right' }, { from: 'many', to: 'one', delay: 1.2 }).svg;
    body += chip(170, 460, 'SCD2: a new key per change', { icon: 'layers', iconVar: '--violet', w: 260, delay: 1.3 });
    body += chip(870, 475, 'partition by date', { icon: 'grid', iconVar: '--accent', w: 260, delay: 1.4 });
    body += chip(870, 512, 'cluster by listing_key', { icon: 'listOrdered', iconVar: '--accent', w: 260, delay: 1.5 });
    body += caption(VW / 2, 560, 'Three facts, three grains: listing × night (snapshot), booking (accumulating), search event (transaction).', { delay: 1.7 });
    return done('The analytics star: listing-night, booking and search facts with an SCD2 listing dimension');
  }

  /* ── occupancy: L10's April calendar and the per-listing result ────────── */
  if (view === 'occupancy') {
    const CX = 40, CY = 92, CW = 52, CH = 40, G = 4;
    ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].forEach((d, i) => {
      body += label(CX + i * (CW + G) + CW / 2, CY - 12, d, { delay: 0.05 });
    });
    body += label(CX, CY - 36, 'L10 · April 2027 (nights)', { strong: true, anchor: 'start', key: 'cal-title', delay: 0 });
    for (let d = 1; d <= 30; d++) {
      const idx = d + 2; // Apr 1 is a Thursday (column 3)
      const col = idx % 7, row = Math.floor(idx / 7);
      const st = NIGHT[d];
      const x = CX + col * (CW + G), y = CY + row * (CH + G);
      const dl = 0.1 + d * 0.02;
      body += st === 'open'
        ? cell(x, y, CW, CH, String(d), { dashed: true, key: `n-${d}`, delay: dl })
        : cell(x, y, CW, CH, String(d), { tone: TONE_OF[st], pct: st === 'blocked' ? 22 : 30, key: `n-${d}`, delay: dl });
    }
    body += chip(110, 345, 'booked 16', { icon: 'check', iconVar: '--accent', w: 130, delay: 0.9 });
    body += chip(250, 345, 'blocked 4', { icon: 'lock', iconVar: '--red', w: 120, delay: 1.0 });
    body += chip(375, 345, 'open 10', { icon: 'grid', iconVar: '--ink-2', w: 110, delay: 1.1 });
    body += chip(234, 400, 'occupancy = booked ÷ (nights − blocked)', { icon: 'gauge', iconVar: '--violet', w: 380, delay: 1.2 });
    const st = tableCard(480, 40, { name: 'L10 stays', icon: 'listOrdered', tone: 'slate', w: 530, delay: 0.3,
      cols: [
        { name: 'B0 · dev', type: 'Mar 30 → Apr 3 · 2 April nights', hot: true },
        { name: 'B1 · ada', type: 'Apr 5 → Apr 9 · 4' },
        { name: 'B2 · ben', type: 'Apr 12 → Apr 15 · 3' },
        { name: 'blocked', type: 'Apr 16 → Apr 20 · 4' },
        { name: 'B3 · cara', type: 'Apr 22 → Apr 29 · 7' },
      ] });
    const rs = tableCard(480, 270, { name: 'occupancy · April 2027', icon: 'gauge', tone: 'accent', w: 530, delay: 0.6,
      cols: [
        { name: 'L10', type: '16 / 26 = 61.5%', hot: true },
        { name: 'L11', type: '9 / 30 = 30.0%' },
        { name: 'L12', type: '21 / 28 = 75.0%' },
      ] });
    body += st.svg + rs.svg;
    body += chip(745, 450, 'by check-in month: 14 / 30 = 46.7%', { icon: 'alert', iconVar: '--red', w: 360, delay: 1.4 });
    body += caption(VW / 2, 545, 'Count nights, not bookings: one row per listing-night puts B0’s two April nights in April and keeps blocked nights out of the denominator.', { delay: 1.6 });
    return done('L10 April calendar with booked, blocked and open nights, and occupancy per listing');
  }

  /* ── funnel: search → view → request → confirmed booking ───────────────── */
  if (view === 'funnel') {
    const STEPS = [
      { t: 'searched · 5 · ada ben cara eli fay', w: 540, tone: '--accent', key: 'f-search' },
      { t: 'viewed a listing · 4 · ada ben cara eli', w: 440, tone: '--violet', key: 'f-view' },
      { t: 'requested ≤ 7 days · 3 · ada ben eli', w: 340, tone: '--amber', key: 'f-req' },
      { t: 'confirmed · 2 · ada ben', w: 240, tone: '--green', key: 'f-conf' },
    ];
    body += label(330, 50, 'Searchers in Lisbon on Thu Apr 1 (local date)', { strong: true, key: 'f-title', delay: 0 });
    STEPS.forEach((s, i) => { body += cell(330 - s.w / 2, 72 + i * 70, s.w, 54, s.t, { tone: s.tone, pct: 22, key: s.key, delay: 0.2 + i * 0.2, rx: 10 }); });
    const se = tableCard(680, 40, { name: 'searches · Apr 1', icon: 'search', tone: 'slate', w: 330, delay: 0.3,
      cols: [
        { name: 'ada', type: '3 searches' },
        { name: 'ben', type: '2 searches' },
        { name: 'cara', type: '1 search' },
        { name: 'eli', type: '1 search' },
        { name: 'fay', type: '1 search' },
      ] });
    body += se.svg;
    body += chip(845, 290, 'cara books Apr 9: day 8, outside', { icon: 'clock', iconVar: '--amber', w: 330, delay: 1.1 });
    body += chip(845, 330, 'eli: request declined by the host', { icon: 'alert', iconVar: '--red', w: 330, delay: 1.2 });
    body += chip(330, 400, '2 bookers ÷ 5 searchers = 40%', { icon: 'check', iconVar: '--green', w: 330, delay: 1.3 });
    body += chip(330, 445, '2 bookings ÷ 8 searches = 25%', { icon: 'alert', iconVar: '--red', w: 330, delay: 1.4 });
    body += chip(845, 400, 'LEFT JOIN keeps non-bookers', { icon: 'merge', iconVar: '--accent', w: 330, delay: 1.5 });
    body += chip(845, 445, 'Apr 1 cohort is final on Apr 8', { icon: 'clock', iconVar: '--violet', w: 330, delay: 1.6 });
    body += caption(VW / 2, 545, 'The unit is the searcher, the window is 7 days from the first search, and only confirmed bookings count.', { delay: 1.8 });
    return done('Search-to-book funnel for the Apr 1 search cohort');
  }

  /* ── scale: the availability calendar at 8 M listings ──────────────────── */
  if (view === 'scale') {
    body += chip(VW / 2, 46, '8 M listings × 365 nights = 2.92 B listing-night rows', { icon: 'grid', iconVar: '--accent', w: 470, delay: 0 });
    body += chip(VW / 2, 92, 'a full copy every day: 2.92 B rows a day, ≈ 1.07 T a year', { icon: 'alert', iconVar: '--red', w: 500, delay: 0.2 });
    body += chip(VW / 2, 138, 'one bit per night: 365 bits ≈ 46 B per listing, ≈ 368 MB in all', { icon: 'bolt', iconVar: '--green', w: 540, delay: 0.4 });
    const ol = tableCard(30, 190, { name: 'OLTP calendar', icon: 'database', tone: 'amber', w: 310, delay: 0.6,
      cols: [
        { name: 'shard by listing_id', type: '' },
        { name: 'rows only for exceptions', type: '' },
        { name: 'PK (listing_id, night)', type: '' },
      ] });
    const si = tableCard(365, 190, { name: 'search index', icon: 'search', tone: 'accent', w: 310, delay: 0.8,
      cols: [
        { name: 'city, guests, price', type: '' },
        { name: '365-bit availability', type: '' },
        { name: 'updated from CDC', type: '' },
      ] });
    const wh = tableCard(700, 190, { name: 'warehouse', icon: 'layers', tone: 'violet', w: 310, delay: 1.0,
      cols: [
        { name: 'past nights, final state', type: '' },
        { name: '+ 8 M rows a day', type: '' },
        { name: 'weekly on-the-books copy', type: '' },
      ] });
    body += ol.svg + si.svg + wh.svg;
    body += connector({ x: ol.right, y: ol.rowCy(1), side: 'right' }, { x: si.left, y: si.rowCy(2), side: 'left' }, { label: 'CDC', delay: 1.2 }).svg;
    body += connector({ x: si.right, y: si.rowCy(0), side: 'right' }, { x: wh.left, y: wh.rowCy(0), side: 'left' }, { ghost: true, delay: 1.3 }).svg;
    body += chip(VW / 2, 400, 'the index can be stale: re-check nights in OLTP when booking', { icon: 'lock', iconVar: '--red', w: 520, delay: 1.4 });
    body += caption(VW / 2, 540, 'The calendar is the biggest table in the system. Store less of it, index it for search, and never snapshot all of it daily.', { delay: 1.6 });
    return done('The availability calendar at scale: OLTP, search index and warehouse');
  }

  /* ── change: cancellation policies, versioned ──────────────────────────── */
  if (view === 'change') {
    const cp = tableCard(20, 40, { name: 'cancellation_policies', icon: 'scroll', tone: 'green', w: 300, delay: 0,
      cols: [
        { name: 'policy_id', type: 'bigint', key: true },
        { name: 'name', type: 'text' },
        { name: 'version', type: 'int' },
        { name: 'refund_rule', type: 'jsonb' },
      ] });
    const pr = tableCard(20, 270, { name: 'policy rows', icon: 'listOrdered', tone: 'slate', w: 300, delay: 0.2,
      cols: [
        { name: 'P1 · flexible v3', type: '100% ≥ 1 day' },
        { name: 'P3 · strict v2', type: '50% ≥ 7 days' },
      ] });
    const bk = tableCard(345, 40, { name: 'bookings', icon: 'database', tone: 'amber', w: 300, delay: 0.35,
      cols: [
        { name: 'booking_id', type: 'bigint', key: true },
        { name: 'listing_id', type: 'bigint', fk: true },
        { name: 'policy_id', type: 'bigint', fk: true, hot: true },
        { name: 'status', type: 'text' },
      ] });
    const br = tableCard(345, 270, { name: 'L10 bookings', icon: 'listOrdered', tone: 'slate', w: 300, delay: 0.5,
      cols: [
        { name: 'B3 · cara · Apr 9', type: 'P1' },
        { name: 'B6 · gus · Apr 20', type: 'P3' },
      ] });
    const dv = tableCard(670, 40, { name: 'dim_listing · L10', icon: 'layers', tone: 'violet', w: 350, delay: 0.65,
      cols: [
        { name: '501 · off · flexible', type: '→ Apr 10' },
        { name: '502 · on · flexible', type: 'Apr 10 → 18' },
        { name: '503 · on · strict', type: 'Apr 18 → ∞', hot: true },
      ] });
    body += cp.svg + pr.svg + bk.svg + br.svg + dv.svg;
    body += connector({ x: bk.left, y: bk.rowCy(2), side: 'left' }, { x: cp.right, y: cp.rowCy(0), side: 'right' }, { from: 'many', to: 'one', delay: 0.9 }).svg;
    body += chip(845, 290, 'experiences: time slot × seats', { icon: 'grid', iconVar: '--accent', w: 330, delay: 1.0 });
    body += chip(845, 330, '→ counted inventory, same bookings', { icon: 'merge', iconVar: '--accent', w: 330, delay: 1.1 });
    body += chip(VW / 2, 440, 'refund = rule of the policy on the booking, never the listing’s current one', { icon: 'lock', iconVar: '--amber', w: 600, delay: 1.2 });
    body += chip(VW / 2, 485, 'cancellation rate by policy: fct_booking → policy_id', { icon: 'gauge', iconVar: '--violet', w: 460, delay: 1.3 });
    body += caption(VW / 2, 555, 'Maya moves L10 from flexible to strict on Apr 18. cara keeps flexible terms; gus, booking later, gets strict.', { delay: 1.5 });
    return done('A new requirement: versioned cancellation policies referenced by each booking');
  }

  /* ── quiz: what the follow-ups probe ───────────────────────────────────── */
  if (view === 'quiz') {
    const T = [
      { t: 'Denominator', s: 'blocked nights are not for sale', c: '16 / 26, not 16 / 30', ic: 'gauge', v: '--violet' },
      { t: 'Month boundary', s: 'count nights, not check-ins', c: 'B0: 2 nights in March, 2 in April', ic: 'grid', v: '--accent' },
      { t: 'History', s: 'join on the key valid at the event', c: 'bookings before Apr 10 → 501', ic: 'layers', v: '--amber' },
      { t: 'Open window', s: 'a cohort is final after 7 days', c: 'Apr 1 cohort final on Apr 8', ic: 'clock', v: '--green' },
    ];
    T.forEach((q, i) => {
      const x = 40 + (i % 2) * 500, y = 40 + Math.floor(i / 2) * 230;
      body += band(x, y, 460, 200, q.t, { sub: q.s, delay: i * 0.15 });
      body += chip(x + 230, y + 130, q.c, { icon: q.ic, iconVar: q.v, w: 380, delay: 0.4 + i * 0.15 });
    });
    body += caption(VW / 2, 545, 'Follow-up questions probe the same four places where marketplace metrics go wrong.', { delay: 1.2 });
    return done('The four areas interview follow-ups probe');
  }

  /* ── recap: rubric ─────────────────────────────────────────────────────── */
  body += band(30, 30, 480, 320, 'Strong answer', { sub: 'what the interviewer writes down', delay: 0 });
  body += band(530, 30, 480, 320, 'Weak answer', { sub: 'what costs the round', delay: 0.1 });
  const S = ['clarifies scale, surfaces, freshness first', 'calendar row per listing-night, PK', 'declares each fact’s grain and type', 'SCD2 listing, metrics in nights'];
  const W = ['jumps to tables without questions', 'availability = “no overlapping booking”', 'occupancy from bookings by check-in', 'joins history to the current listing'];
  S.forEach((t, i) => { body += chip(270, 120 + i * 56, t, { icon: 'check', iconVar: '--green', w: 410, delay: 0.3 + i * 0.1 }); });
  W.forEach((t, i) => { body += chip(770, 120 + i * 56, t, { icon: 'alert', iconVar: '--red', w: 410, delay: 0.5 + i * 0.1 }); });
  body += label(VW / 2, 392, 'Three mistakes candidates make on this prompt', { strong: true, key: 'mistakes', delay: 0.9 });
  body += chip(VW / 2, 425, '① blocked nights left in the occupancy denominator', { icon: 'alert', iconVar: '--amber', w: 470, delay: 1.0 });
  body += chip(VW / 2, 465, '② conversion counted per search event, not per searcher', { icon: 'alert', iconVar: '--amber', w: 470, delay: 1.1 });
  body += chip(VW / 2, 505, '③ the whole forward calendar snapshotted every day', { icon: 'alert', iconVar: '--amber', w: 470, delay: 1.2 });
  body += caption(VW / 2, 560, 'Clarify → entities → OLTP with the right key → facts at a grain → metrics with exact definitions → scale → change.', { delay: 1.4 });
  return done('Rubric: strong versus weak answers and common mistakes');
}
