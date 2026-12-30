/* mock-modeling-interview-scene.js — the "Mock Modeling Interview" scene, on
   the flat schema CANVAS (engine/schema2d.js). One product throughout, a
   food-delivery app, drawn round by round as the candidate would put it on the
   whiteboard: the clarifying questions and agreed scope; the OLTP schema; the
   status history and idempotent checkout; the accumulating-snapshot star; the
   metric specs with sample output; the NoSQL item collections for live
   tracking; the batched-delivery curveball with its migration; the rubric.

   Dataset: customer 42, restaurant 7 (Austin), order 1001 placed 18:02,
   picked up 18:21, delivered 18:39 (promised 18:40), courier 9.

   Input: a view-snapshot { view, note }.
   Output: { svg, layer, rail, flows, note } (shell contract).

   Views: 'prompt', 'oltp', 'lifecycle', 'analytics', 'metric', 'nosql',
   'curveball', 'rubric'. Unknown views fall back to 'rubric'. */

import { tableCard, connector, chip, band, caption, assemble, VW } from '../engine/schema2d.js';

const L = (c, i) => ({ x: c.left, y: c.rowCy(i), side: 'left' });
const R = (c, i) => ({ x: c.right, y: c.rowCy(i), side: 'right' });

export function renderMockModelingInterviewScene(snap, opts = {}) {
  const view = snap.view || 'rubric';
  let body = '';

  /* ── intro: the prompt, the clarifying questions, the agreed scope ────── */
  if (view === 'prompt') {
    body += band(30, 36, 980, 96, 'Interviewer', { sub: '“We’re a food-delivery app. Design the data model behind it, then metrics and scale.”', delay: 0 });
    body += band(30, 150, 560, 340, 'Clarify', { sub: 'only questions that change a table', delay: 0.2 });
    const qs = ['Actors: customer · restaurant · courier', 'One restaurant per order?', 'Menu prices change?', 'Which order states?', 'Scale: 2 M orders / day', 'Which decisions use it?'];
    qs.forEach((q, i) => { body += chip(310, 220 + i * 45, q, { icon: 'search', iconVar: '--accent', w: 440, delay: 0.4 + i * 0.1 }); });
    body += band(610, 150, 400, 340, 'Agreed scope', { sub: 'written down, pointed at later', delay: 0.5 });
    const sc = [['In: ordering + delivery OLTP', 'check', '--green'], ['In: on-time + repeat metrics', 'check', '--green'], ['In: live tracking at scale', 'check', '--green'], ['Out: payments, menu search', 'alert', '--amber']];
    sc.forEach(([t, ic, iv], i) => { body += chip(810, 230 + i * 56, t, { icon: ic, iconVar: iv, w: 340, delay: 1.0 + i * 0.12 }); });
    body += caption(VW / 2, 540, 'Five minutes, no tables yet: every answer here changes a key, a grain or a scale assumption.', { delay: 1.6 });
    return assemble({ slug: 'mock-modeling-interview', aria: 'The interview prompt, clarifying questions and agreed scope', body, note: snap.note });
  }

  /* ── Round 1: the OLTP schema ─────────────────────────────────────────── */
  if (view === 'oltp') {
    const cust = tableCard(20, 40, { name: 'customers', icon: 'app', tone: 'green', w: 230, delay: 0, cols: [
      { name: 'customer_id', type: 'bigint', key: true },
      { name: 'email', type: 'UNIQUE' },
    ] });
    const ord = tableCard(275, 40, { name: 'orders', icon: 'database', tone: 'accent', w: 245, delay: 0.1, cols: [
      { name: 'order_id', type: 'bigint', key: true },
      { name: 'customer_id', type: 'FK', fk: true },
      { name: 'restaurant_id', type: 'FK', fk: true },
      { name: 'status', type: 'text' },
      { name: 'placed_at', type: 'timestamptz' },
    ] });
    const rest = tableCard(790, 40, { name: 'restaurants', icon: 'home', tone: 'amber', w: 230, delay: 0.2, cols: [
      { name: 'restaurant_id', type: 'bigint', key: true },
      { name: 'city', type: 'text' },
      { name: 'tz', type: 'IANA zone' },
    ] });
    const del = tableCard(20, 320, { name: 'deliveries', icon: 'globe', tone: 'violet', w: 230, delay: 0.3, cols: [
      { name: 'delivery_id', type: 'bigint', key: true },
      { name: 'order_id', type: 'UNIQUE', fk: true },
      { name: 'courier_id', type: 'FK', fk: true },
      { name: 'delivered_at', type: 'timestamptz' },
    ] });
    const items = tableCard(275, 320, { name: 'order_items', icon: 'listOrdered', tone: 'accent', w: 245, delay: 0.4, cols: [
      { name: 'order_id', type: 'PK · FK', key: true },
      { name: 'line_no', type: 'PK', key: true },
      { name: 'item_id', type: 'FK', fk: true },
      { name: 'qty', type: 'int' },
      { name: 'unit_price_cents', type: 'int', hot: true },
    ] });
    const menu = tableCard(545, 320, { name: 'menu_items', icon: 'folder', tone: 'amber', w: 220, delay: 0.5, cols: [
      { name: 'item_id', type: 'bigint', key: true },
      { name: 'restaurant_id', type: 'FK', fk: true },
      { name: 'price_cents', type: 'int' },
    ] });
    body += cust.svg + ord.svg + rest.svg + del.svg + items.svg + menu.svg;
    body += connector(R(cust, 0), L(ord, 1), { from: 'one', to: 'many', delay: 0.8 }).svg;
    body += connector(R(ord, 2), L(rest, 0), { from: 'many', to: 'one', label: 'N : 1', delay: 0.9 }).svg;
    body += connector(L(ord, 0), R(del, 1), { from: 'one', to: 'one', label: '1 : 1', delay: 1.0 }).svg;
    body += connector(R(items, 0), R(ord, 0), { from: 'many', to: 'one', label: '1 : N', bow: 40, delay: 1.1 }).svg;
    body += connector(R(items, 2), L(menu, 0), { from: 'many', to: 'one', delay: 1.2 }).svg;
    body += connector(R(menu, 1), L(rest, 2), { from: 'many', to: 'one', delay: 1.3 }).svg;
    body += chip(905, 230, 'money = integer cents', { icon: 'scale', iconVar: '--green', w: 210, delay: 1.4 });
    body += chip(655, 500, 'price frozen at checkout', { icon: 'lock', iconVar: '--amber', w: 230, delay: 1.5 });
    body += chip(135, 530, 'couriers: 1 : N deliveries', { icon: 'app', iconVar: '--violet', w: 230, delay: 1.6 });
    body += caption(VW / 2, 578, 'Surrogate keys, foreign keys on the many side, and the price paid frozen on the line.', { delay: 1.8 });
    return assemble({ slug: 'mock-modeling-interview', aria: 'Round 1: the transactional schema for a food-delivery app', body, note: snap.note });
  }

  /* ── Round 1 follow-ups: status history and the idempotent checkout ──── */
  if (view === 'lifecycle') {
    const ord = tableCard(40, 50, { name: 'orders', icon: 'database', tone: 'accent', w: 340, delay: 0, cols: [
      { name: 'order_id', type: 'bigint', key: true },
      { name: 'customer_id', type: 'FK', fk: true },
      { name: 'status', type: 'CHECK (states)' },
      { name: 'client_request_id', type: 'UNIQUE w/ cust', hot: true },
    ] });
    const ev = tableCard(470, 50, { name: 'order_status_events', icon: 'scroll', tone: 'green', w: 330, delay: 0.3, cols: [
      { name: '1001 · placed', type: '18:02' },
      { name: '1001 · accepted', type: '18:04' },
      { name: '1001 · picked_up', type: '18:21' },
      { name: '1001 · delivered', type: '18:39' },
    ] });
    body += ord.svg + ev.svg;
    body += connector(R(ord, 0), L(ev, 0), { from: 'one', to: 'many', delay: 0.7 }).svg;
    body += chip(210, 262, 'retry → ON CONFLICT DO NOTHING', { icon: 'replay', iconVar: '--amber', w: 300, delay: 0.9 });
    body += chip(905, 140, 'insert-only history', { icon: 'listOrdered', iconVar: '--green', w: 190, delay: 1.0 });
    body += band(30, 320, 980, 140, 'Order states', { sub: 'CHECK (status IN (…)) · one legal path, one exit', delay: 1.1 });
    const st = ['placed', 'accepted', 'picked_up', 'delivered'];
    const xs = [130, 320, 510, 700];
    st.forEach((s, i) => { body += chip(xs[i], 412, s, { icon: 'check', iconVar: '--green', w: 130, delay: 1.2 + i * 0.1 }); });
    for (let i = 0; i < 3; i++) body += connector({ x: xs[i] + 65, y: 412, side: 'right' }, { x: xs[i + 1] - 65, y: 412, side: 'left' }, { delay: 1.6 + i * 0.1 }).svg;
    body += chip(890, 412, 'cancelled', { icon: 'alert', iconVar: '--red', w: 140, delay: 1.7 });
    body += caption(VW / 2, 530, 'Now in a column, history in an append-only table, and a key that makes checkout safe to repeat.', { delay: 1.9 });
    return assemble({ slug: 'mock-modeling-interview', aria: 'Order status history and an idempotent checkout key', body, note: snap.note });
  }

  /* ── Round 2: the analytics model ─────────────────────────────────────── */
  if (view === 'analytics') {
    const fact = tableCard(370, 110, { name: 'fact_delivery', icon: 'database', tone: 'accent', w: 300, delay: 0, cols: [
      { name: 'order_id', type: 'degenerate' },
      { name: 'customer_key', type: 'FK', fk: true },
      { name: 'restaurant_key', type: 'FK', fk: true },
      { name: 'courier_key', type: 'FK', fk: true },
      { name: 'date_key', type: 'FK', fk: true },
      { name: 'placed_at', type: '18:02', hot: true },
      { name: 'promised_at', type: '18:40', hot: true },
      { name: 'delivered_at', type: '18:39', hot: true },
      { name: 'subtotal_cents', type: '2400' },
    ] });
    const dc = tableCard(40, 70, { name: 'dim_customer', icon: 'app', tone: 'green', w: 260, delay: 0.2, cols: [
      { name: 'customer_key', type: 'PK', key: true },
      { name: 'first_order_date', type: 'date' },
      { name: 'home_city', type: 'text' },
    ] });
    const dd = tableCard(40, 330, { name: 'dim_date', icon: 'clock', tone: 'violet', w: 260, delay: 0.3, cols: [
      { name: 'date_key', type: 'PK', key: true },
      { name: 'week', type: 'date' },
      { name: 'is_weekend', type: 'bool' },
    ] });
    const dr = tableCard(740, 70, { name: 'dim_restaurant', icon: 'home', tone: 'amber', w: 270, delay: 0.4, cols: [
      { name: 'restaurant_key', type: 'PK', key: true },
      { name: 'city', type: 'text' },
      { name: 'cuisine', type: 'Type 2' },
      { name: 'valid_from', type: 'date' },
    ] });
    const dk = tableCard(740, 330, { name: 'dim_courier', icon: 'globe', tone: 'rose', w: 270, delay: 0.5, cols: [
      { name: 'courier_key', type: 'PK', key: true },
      { name: 'vehicle', type: 'text' },
    ] });
    body += fact.svg + dc.svg + dd.svg + dr.svg + dk.svg;
    body += connector(L(fact, 1), R(dc, 0), { from: 'many', to: 'one', delay: 0.8 }).svg;
    body += connector(L(fact, 4), R(dd, 0), { from: 'many', to: 'one', delay: 0.9 }).svg;
    body += connector(R(fact, 2), L(dr, 0), { from: 'many', to: 'one', delay: 1.0 }).svg;
    body += connector(R(fact, 3), L(dk, 0), { from: 'many', to: 'one', delay: 1.1 }).svg;
    body += chip(520, 76, 'grain: one row per order', { icon: 'grid', iconVar: '--violet', w: 240, delay: 1.2 });
    body += chip(520, 476, 'accumulating snapshot', { icon: 'layers', iconVar: '--accent', w: 230, delay: 1.3 });
    body += chip(520, 520, 'partition: order_date (local)', { icon: 'clock', iconVar: '--amber', w: 280, delay: 1.4 });
    body += caption(VW / 2, 575, 'One row per order, filled in as it moves; dimensions one hop away.', { delay: 1.6 });
    return assemble({ slug: 'mock-modeling-interview', aria: 'Round 2: an accumulating-snapshot fact for deliveries', body, note: snap.note });
  }

  /* ── Round 2: the metric definitions and sample output ───────────────── */
  if (view === 'metric') {
    const ot = tableCard(30, 50, { name: 'on_time_rate', icon: 'target', tone: 'accent', w: 320, delay: 0, cols: [
      { name: 'numerator', type: 'delivered ≤ promised' },
      { name: 'denominator', type: 'delivered orders' },
      { name: 'slice', type: 'city × week' },
      { name: 'day', type: 'restaurant local' },
    ] });
    const rp = tableCard(370, 50, { name: 'repeat_28d', icon: 'replay', tone: 'green', w: 320, delay: 0.3, cols: [
      { name: 'numerator', type: 'ordered again < 28 d' },
      { name: 'denominator', type: 'new customers' },
      { name: 'cohort', type: 'first-order week' },
      { name: 'maturity', type: 'cohorts ≥ 28 d old' },
    ] });
    const out = tableCard(710, 50, { name: 'sample output', icon: 'grid', tone: 'violet', w: 300, delay: 0.6, cols: [
      { name: 'on-time · Austin', type: '91.4%' },
      { name: 'on-time · Denver', type: '88.0%' },
      { name: 'repeat · wk May 6', type: '31.7%' },
      { name: 'repeat · wk Jun 3', type: 'immature', ghost: true },
    ] });
    body += ot.svg + rp.svg + out.svg;
    const traps = ['COUNT(DISTINCT) after any fan-out', 'LEFT JOIN keeps non-repeaters', 'exclude immature cohorts', 'recompute rates from counts', 'say the day boundary', 'cancelled: out, and say so'];
    traps.forEach((t, i) => { body += chip(i % 2 ? 770 : 270, 290 + Math.floor(i / 2) * 52, t, { icon: i % 2 ? 'check' : 'alert', iconVar: i % 2 ? '--green' : '--amber', w: 400, delay: 0.9 + i * 0.1 }); });
    body += caption(VW / 2, 480, 'Definition first, then SQL: unit, window, day boundary and denominator, said aloud.', { delay: 1.6 });
    return assemble({ slug: 'mock-modeling-interview', aria: 'Round 2: metric definitions and sample output', body, note: snap.note });
  }

  /* ── Round 3: NoSQL item collections for live tracking ───────────────── */
  if (view === 'nosql') {
    const o = tableCard(30, 50, { name: 'PK = ORDER#1001', icon: 'database', tone: 'accent', w: 310, delay: 0, cols: [
      { name: 'META', type: 'rest 7 · cust 42' },
      { name: 'STATUS#18:02', type: 'placed' },
      { name: 'STATUS#18:21', type: 'picked_up' },
      { name: 'STATUS#18:39', type: 'delivered' },
    ] });
    const c = tableCard(365, 50, { name: 'PK = CUST#42', icon: 'app', tone: 'green', w: 310, delay: 0.2, cols: [
      { name: 'ORDER#2024-05-24T12:40', type: '0987' },
      { name: 'ORDER#2024-06-01T18:02', type: '1001' },
    ] });
    const g = tableCard(700, 50, { name: 'GSI1 · REST#7#OPEN', icon: 'search', tone: 'amber', w: 310, delay: 0.4, cols: [
      { name: 'placed 18:02', type: 'ORDER#1001' },
      { name: 'placed 18:05', type: 'ORDER#1004' },
    ] });
    const k = tableCard(365, 240, { name: 'COURIER#9', icon: 'globe', tone: 'violet', w: 310, delay: 0.6, cols: [
      { name: 'LOC', type: 'overwritten · 5 s' },
      { name: 'HIST#2024-06-01T18', type: 'TTL 24 h' },
    ] });
    body += o.svg + c.svg + g.svg + k.svg;
    body += chip(185, 246, 'pattern 1 · live order', { icon: 'target', iconVar: '--accent', w: 220, delay: 0.9 });
    body += chip(520, 182, 'pattern 2 · my orders', { icon: 'target', iconVar: '--green', w: 210, delay: 1.0 });
    body += chip(855, 182, 'pattern 3 · open orders', { icon: 'target', iconVar: '--amber', w: 220, delay: 1.1 });
    body += chip(520, 372, 'pattern 4 · courier position', { icon: 'target', iconVar: '--violet', w: 260, delay: 1.2 });
    body += chip(520, 430, 'hot: REST#7#OPEN → #0–#3', { icon: 'alert', iconVar: '--red', w: 260, delay: 1.3 });
    body += chip(520, 476, 'fed by CDC from Postgres', { icon: 'merge', iconVar: '--accent', w: 240, delay: 1.4 });
    body += caption(VW / 2, 540, 'Number the access patterns; give each one a key or an index; name the key that goes hot.', { delay: 1.6 });
    return assemble({ slug: 'mock-modeling-interview', aria: 'Round 3: item collections and indexes for live tracking', body, note: snap.note });
  }

  /* ── Round 4: batched deliveries and the migration ───────────────────── */
  if (view === 'curveball') {
    const del = tableCard(30, 60, { name: 'deliveries', icon: 'globe', tone: 'violet', w: 300, delay: 0, cols: [
      { name: 'delivery_id', type: 'bigint', key: true },
      { name: 'order_id', type: 'UNIQUE', fk: true },
      { name: 'trip_id', type: 'new · nullable', fk: true, hot: true },
      { name: 'courier_id', type: 'drop later' },
    ] });
    const trips = tableCard(390, 60, { name: 'trips', icon: 'clock', tone: 'amber', w: 270, delay: 0.3, cols: [
      { name: 'trip_id', type: 'bigint', key: true },
      { name: 'courier_id', type: 'FK', fk: true },
      { name: 'started_at', type: 'timestamptz' },
      { name: 'distance_m', type: 'int' },
    ] });
    const ft = tableCard(720, 60, { name: 'fact_trip', icon: 'database', tone: 'accent', w: 290, delay: 0.5, cols: [
      { name: 'trip_key', type: 'PK', key: true },
      { name: 'courier_key', type: 'FK', fk: true },
      { name: 'orders_carried', type: '1–3' },
      { name: 'distance_m', type: 'trip grain' },
    ] });
    body += del.svg + trips.svg + ft.svg;
    body += connector(R(del, 2), L(trips, 0), { from: 'many', to: 'one', delay: 0.8 }).svg;
    body += chip(865, 262, 'fact_delivery: + trip_id (degenerate)', { icon: 'layers', iconVar: '--violet', w: 290, delay: 1.0 });
    const steps = [['Expand', 'additive only', 'ADD trip_id'], ['Backfill', 'history fits', 'one trip / delivery'], ['Dual-write', 'during rollout', 'apps write both'], ['Switch reads', 'pay reads trips', 'release N+1'], ['Contract', 'a later release', 'DROP courier_id']];
    steps.forEach(([lab, sub, c], i) => {
      const x = 30 + i * 198;
      body += band(x, 310, 186, 140, lab, { sub, delay: 1.1 + i * 0.12 });
      body += chip(x + 93, 410, c, { icon: i === 4 ? 'trash' : 'check', iconVar: i === 4 ? '--red' : '--green', w: 172, delay: 1.3 + i * 0.12 });
    });
    body += caption(VW / 2, 520, 'A new entity, a migration that never breaks a running app, and each measure at its own grain.', { delay: 2.0 });
    return assemble({ slug: 'mock-modeling-interview', aria: 'Round 4: trips, the migration, and a trip-grain fact', body, note: snap.note });
  }

  /* ── rubric (and fallback) ───────────────────────────────────────────── */
  const rows = [
    ['Round 1 · OLTP', 'scope, keys, constraints', 'scope first · UNIQUE · price frozen', 'drew tables before asking'],
    ['Round 2 · analytics + SQL', 'grain, history, definitions', 'grain sentence · denominators stated', 'mixed grains · rate of rates'],
    ['Round 3 · NoSQL & scale', 'patterns, keys, hot keys', 'patterns numbered · hot key named', '“NoSQL scales” and stop'],
    ['Round 4 · change', 'entity, migration, grain', 'new entity + expand/contract', 'redrew the whole model'],
  ];
  body += chip(520, 36, 'strong signal', { icon: 'check', iconVar: '--green', w: 160, delay: 0 });
  body += chip(860, 36, 'weak signal', { icon: 'alert', iconVar: '--red', w: 150, delay: 0.05 });
  rows.forEach(([lab, sub, good, bad], i) => {
    const y = 64 + i * 112;
    body += band(30, y, 980, 100, lab, { sub, delay: 0.1 + i * 0.15 });
    body += chip(520, y + 66, good, { icon: 'check', iconVar: '--green', w: 340, delay: 0.3 + i * 0.15 });
    body += chip(860, y + 66, bad, { icon: 'alert', iconVar: '--red', w: 280, delay: 0.4 + i * 0.15 });
  });
  body += caption(VW / 2, 540, 'Think aloud, name trade-offs before being asked, and check your own work against the scope.', { delay: 1.2 });
  return assemble({ slug: 'mock-modeling-interview', aria: 'The scoring rubric: strong and weak signals per round', body, note: snap.note });
}
