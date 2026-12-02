/* mock-modeling-interview-scene.js — the "Mock Modeling Interview" scene, on the
   flat schema CANVAS (engine/schema2d.js). A Mastery & Review page played as a
   live mock: one running scenario — model an online bookstore — with the schema
   growing card by card. Clarify the prompt (band, no tables), place the three
   entity cards, add keys and read cardinality (an FK connector + an M:N badge),
   resolve the M:N into an order_items junction, then add a reporting star.

   Motion is CSS, keyed off a fresh mount each step: cards rise in, rows slide in,
   connectors self-draw, chips pop. One snapshot per step.

   Input: a view-snapshot { view, note }.
   Output: { svg, layer, rail, flows, note } (shell contract).

   Views: 'prompt', 'entities', 'relate', 'normalize', 'reporting', 'recap'.
   Any unknown view falls through to the 'recap' path. */

import { tableCard, connector, chip, band, caption, assemble, VW } from '../engine/schema2d.js';

/* the growing column sets for the three core entities */
const CUSTOMER_PLAIN = [
  { name: 'name', type: 'text' },
  { name: 'email', type: 'text' },
];
const CUSTOMER_KEYED = [
  { name: 'customer_id', type: 'int', key: true },
  { name: 'name', type: 'text' },
  { name: 'email', type: 'text' },
];
const BOOK_PLAIN = [
  { name: 'title', type: 'text' },
  { name: 'author', type: 'text' },
  { name: 'price', type: 'money' },
];
const BOOK_KEYED = [
  { name: 'book_id', type: 'int', key: true },
  { name: 'title', type: 'text' },
  { name: 'author', type: 'text' },
  { name: 'price', type: 'money' },
];
const ORDER_PLAIN = [
  { name: 'placed_at', type: 'timestamp' },
  { name: 'status', type: 'text' },
];
const ORDER_KEYED = [
  { name: 'order_id', type: 'int', key: true },
  { name: 'customer_id', type: 'int', fk: true },
  { name: 'placed_at', type: 'timestamp' },
  { name: 'status', type: 'text' },
];
const ORDER_ITEMS = [
  { name: 'order_id', type: 'int', key: true, fk: true },
  { name: 'book_id', type: 'int', key: true, fk: true },
  { name: 'quantity', type: 'int' },
  { name: 'unit_price', type: 'money', hot: true },
];

export function renderMockModelingInterviewScene(snap, opts = {}) {
  const view = snap.view || 'recap';
  let body = '';

  /* ── prompt: just the interviewer's ask, no tables yet ─────────────────── */
  if (view === 'prompt') {
    body += band(150, 170, VW - 300, 120, 'The interviewer asks', {
      sub: '“Design the data model for an online bookstore.”', delay: 0.1,
    });
    body += chip(VW / 2 - 180, 360, 'physical + digital?', { icon: 'search', iconVar: '--ink-2', w: 230, delay: 0.5 });
    body += chip(VW / 2 + 90, 360, 'one order, many books?', { icon: 'search', iconVar: '--ink-2', w: 270, delay: 0.66 });
    body += chip(VW / 2, 420, 'OLTP, not reporting — for now', { icon: 'check', iconVar: '--green', w: 300, delay: 0.9 });
    body += caption(VW / 2, 520, 'The first move is to clarify scope, not to draw. Bound the problem out loud before a single table goes on the board.', { delay: 1.1 });
    return assemble({ slug: 'mock-modeling-interview', aria: 'The bookstore prompt and scope-clarifying questions', body, note: snap.note });
  }

  /* ── entities: three plain cards, no keys or links yet ─────────────────── */
  if (view === 'entities') {
    const cust = tableCard(80, 200, { name: 'Customer', icon: 'app', tone: 'accent', cols: CUSTOMER_PLAIN, w: 250 });
    const book = tableCard(400, 190, { name: 'Book', icon: 'book', tone: 'violet', cols: BOOK_PLAIN, w: 250, delay: 0.25 });
    const order = tableCard(720, 200, { name: 'Order', icon: 'listOrdered', tone: 'amber', cols: ORDER_PLAIN, w: 250, delay: 0.5 });
    body += cust.svg + book.svg + order.svg;
    body += chip(VW / 2, 120, 'three core entities', { icon: 'grid', iconVar: '--accent', w: 220, delay: 0.9 });
    body += caption(VW / 2, 520, 'The nouns with independent identity: Customer, Book, Order. “Buys” and “contains” are relationships — drawn next.', { delay: 1.1 });
    return assemble({ slug: 'mock-modeling-interview', aria: 'Three entity cards: Customer, Book, Order', body, note: snap.note });
  }

  /* ── relate: keys added; Customer 1:N Order FK; Order <-> Book flagged M:N ─ */
  if (view === 'relate') {
    const cust = tableCard(70, 180, { name: 'Customer', icon: 'app', tone: 'accent', cols: CUSTOMER_KEYED, w: 250 });
    const order = tableCard(400, 170, { name: 'Order', icon: 'listOrdered', tone: 'amber', cols: ORDER_KEYED, w: 250, delay: 0.3 });
    const book = tableCard(730, 190, { name: 'Book', icon: 'book', tone: 'violet', cols: BOOK_KEYED, w: 250, delay: 0.5 });
    body += cust.svg + order.svg + book.svg;
    // Customer 1:N Order — a clean FK
    body += connector(
      { x: order.left, y: order.rowCy(1), side: 'left' },
      { x: cust.right, y: cust.rowCy(0), side: 'right' },
      { from: 'many', to: 'one', label: '1 : N', delay: 0.9 }).svg;
    // Order <-> Book — ghost, flagged many-to-many
    body += connector(
      { x: order.right, y: order.rowCy(0), side: 'right' },
      { x: book.left, y: book.rowCy(0), side: 'left' },
      { from: 'many', to: 'many', delay: 1.1, ghost: true }).svg;
    body += chip((order.right + book.left) / 2, order.top - 24, 'M : N — resolve me', { icon: 'alert', iconVar: '--red', w: 216, delay: 1.5 });
    body += caption(VW / 2, 548, 'Customer 1:N Order rides a foreign key. Order ↔ Book is many-to-many — no single FK can carry it, so flag it now.', { delay: 1.7 });
    return assemble({ slug: 'mock-modeling-interview', aria: 'Keys added, Customer 1:N Order, Order to Book flagged as many-to-many', body, note: snap.note });
  }

  /* ── normalize: order_items junction resolves the M:N into two 1:N ─────── */
  if (view === 'normalize') {
    const order = tableCard(70, 180, { name: 'Order', icon: 'listOrdered', tone: 'amber', cols: ORDER_KEYED, w: 240 });
    const items = tableCard(400, 190, { name: 'order_items', icon: 'merge', tone: 'green', cols: ORDER_ITEMS, w: 250, delay: 0.35 });
    const book = tableCard(730, 180, { name: 'Book', icon: 'book', tone: 'violet', cols: BOOK_KEYED, w: 250, delay: 0.5 });
    body += order.svg + items.svg + book.svg;
    // Order 1:N order_items
    body += connector(
      { x: items.left, y: items.rowCy(0), side: 'left' },
      { x: order.right, y: order.rowCy(0), side: 'right' },
      { from: 'many', to: 'one', label: '1 : N', delay: 0.95 }).svg;
    // Book 1:N order_items
    body += connector(
      { x: items.right, y: items.rowCy(1), side: 'right' },
      { x: book.left, y: book.rowCy(0), side: 'left' },
      { from: 'many', to: 'one', label: '1 : N', delay: 1.1 }).svg;
    body += chip(items.cx, items.top - 24, 'junction — M:N resolved', { icon: 'check', iconVar: '--green', w: 252, delay: 1.5 });
    body += caption(VW / 2, 548, 'order_items keyed by (order_id, book_id) turns one M:N into two 1:N — and holds the price as sold. The model is now 3NF.', { delay: 1.7 });
    return assemble({ slug: 'mock-modeling-interview', aria: 'order_items junction table resolving the many-to-many into two one-to-many', body, note: snap.note });
  }

  /* ── reporting: a star fed from the OLTP tables ────────────────────────── */
  if (view === 'reporting') {
    const fact = tableCard(395, 200, {
      name: 'fact_sales', icon: 'listOrdered', tone: 'accent', w: 250, delay: 0.3,
      cols: [
        { name: 'book_sk', type: 'int', fk: true },
        { name: 'customer_sk', type: 'int', fk: true },
        { name: 'date_sk', type: 'int', fk: true },
        { name: 'quantity', type: 'int', hot: true },
        { name: 'line_amount', type: 'money', hot: true },
      ],
    });
    const dimBook = tableCard(70, 130, { name: 'dim_book', icon: 'book', tone: 'violet', w: 230, cols: [{ name: 'book_sk', type: 'int', key: true }, { name: 'title', type: 'text' }, { name: 'genre', type: 'text' }] });
    const dimCust = tableCard(760, 130, { name: 'dim_customer', icon: 'app', tone: 'green', w: 230, delay: 0.5, cols: [{ name: 'customer_sk', type: 'int', key: true }, { name: 'name', type: 'text' }, { name: 'region', type: 'text' }] });
    const dimDate = tableCard(395, 410, { name: 'dim_date', icon: 'clock', tone: 'amber', w: 250, delay: 0.7, cols: [{ name: 'date_sk', type: 'int', key: true }, { name: 'month', type: 'text' }] });
    body += dimBook.svg + dimCust.svg + fact.svg + dimDate.svg;
    body += connector({ x: fact.left, y: fact.rowCy(0), side: 'left' }, { x: dimBook.right, y: dimBook.rowCy(0), side: 'right' }, { from: 'many', to: 'one', delay: 1.0 }).svg;
    body += connector({ x: fact.right, y: fact.rowCy(1), side: 'right' }, { x: dimCust.left, y: dimCust.rowCy(0), side: 'left' }, { from: 'many', to: 'one', delay: 1.15 }).svg;
    body += connector({ x: fact.cx, y: fact.bottom, side: 'right' }, { x: dimDate.cx, y: dimDate.top, side: 'left' }, { from: 'many', to: 'one', delay: 1.3 }).svg;
    body += caption(VW / 2, 560, 'For analytics, a reporting star — fact_sales surrounded by conformed dimensions — is fed from the OLTP tables. Reads served without touching 3NF.', { delay: 1.5 });
    return assemble({ slug: 'mock-modeling-interview', aria: 'A reporting star with fact_sales and conformed dimensions', body, note: snap.note });
  }

  /* ── recap: the finished OLTP schema + the method as a check-list ───────── */
  const cust = tableCard(60, 300, { name: 'Customer', icon: 'app', tone: 'accent', w: 210, cols: [{ name: 'customer_id', type: 'int', key: true }, { name: 'email', type: 'text' }] });
  const order = tableCard(315, 300, { name: 'Order', icon: 'listOrdered', tone: 'amber', w: 210, delay: 0.2, cols: [{ name: 'order_id', type: 'int', key: true }, { name: 'customer_id', type: 'int', fk: true }] });
  const items = tableCard(570, 290, { name: 'order_items', icon: 'merge', tone: 'green', w: 210, delay: 0.35, cols: [{ name: 'order_id', type: 'int', key: true, fk: true }, { name: 'book_id', type: 'int', key: true, fk: true }, { name: 'qty', type: 'int' }] });
  const book = tableCard(825, 300, { name: 'Book', icon: 'book', tone: 'violet', w: 200, delay: 0.5, cols: [{ name: 'book_id', type: 'int', key: true }, { name: 'price', type: 'money' }] });
  body += cust.svg + order.svg + items.svg + book.svg;
  body += connector({ x: order.left, y: order.rowCy(1), side: 'left' }, { x: cust.right, y: cust.rowCy(0), side: 'right' }, { from: 'many', to: 'one', delay: 0.9 }).svg;
  body += connector({ x: items.left, y: items.rowCy(0), side: 'left' }, { x: order.right, y: order.rowCy(0), side: 'right' }, { from: 'many', to: 'one', delay: 1.0 }).svg;
  body += connector({ x: items.right, y: items.rowCy(1), side: 'right' }, { x: book.left, y: book.rowCy(0), side: 'left' }, { from: 'many', to: 'one', delay: 1.1 }).svg;

  const moves = ['scope', 'entities', 'keys', 'normalize', 'reads'];
  const gap = 180, startX = VW / 2 - (moves.length - 1) * gap / 2;
  moves.forEach((t, i) => { body += chip(startX + i * gap, 150, t, { icon: 'check', iconVar: '--green', w: 150, delay: 1.3 + i * 0.12 }); });
  body += caption(VW / 2, 548, 'Scope → entities → keys & cardinality → normalize → serve reads. The method travels to any prompt.', { delay: 1.9 });
  return assemble({ slug: 'mock-modeling-interview', aria: 'The finished bookstore schema and the five-move method', body, note: snap.note });
}
