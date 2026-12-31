/* normalization-lab-scene.js — the "Normalization Lab" scene, on the flat schema
   CANVAS (engine/schema2d.js) — the same animated vocabulary every other
   normalization lesson uses (1NF / 2NF / 3NF / denormalization). The lab walks
   one wide, redundant `orders` table through a decomposition: the copied
   customer & product facts are flagged, the three anomalies are named on the
   table, then the table splits — orders / order_items / products at 2NF (partial
   dependencies), customers out at 3NF (transitive) — into four clean cards.

   Motion is CSS, keyed off a fresh mount each step: cards rise in, rows slide
   in, connectors self-draw, chips pop. One fixed snapshot per step.

   Input: a view-snapshot { view, note }.
   Output: { svg, layer, rail, flows, note } (shell contract).

   Views: 'unnormalized', 'anomalies', '1nf', '2nf', '3nf', 'rejoin', 'recap'.
   Any unknown view falls through to the 'recap' path. */

import { tableCard, connector, chip, band, caption, assemble, VW } from '../engine/schema2d.js';
import { grid, sqlCard } from './sql-window-patterns-scene.js';

/* sample rows for the 'rejoin' view — the same eight order lines the SQL
   tasks use (Ana 1001/1002, Ben 1003/1005, Caro 1004). */
const LINES = [
  [1001, 'Ana', 'Pen', '2.50', 3], [1001, 'Ana', 'Notebook', '6.00', 1], [1002, 'Ana', 'Mug', '9.00', 2],
  [1003, 'Ben', 'Pen', '2.50', 10], [1003, 'Ben', 'Mug', '9.00', 1], [1004, 'Caro', 'Notebook', '6.00', 2],
  [1004, 'Caro', 'Pen', '2.50', 1], [1005, 'Ben', 'Pen', '2.50', 4],
];

/* the wide orders table — one row per order LINE, keyed by (order_id, product_id),
   so the customer and product facts (rows 2-6) are copied onto every line. */
const WIDE = [
  { name: 'order_id', type: 'int', key: true },
  { name: 'product_id', type: 'int', key: true },
  { name: 'customer_id', type: 'int' },
  { name: 'customer_name', type: 'text' },
  { name: 'customer_email', type: 'text' },
  { name: 'product_name', type: 'text' },
  { name: 'price', type: 'money' },
  { name: 'qty', type: 'int' },
];

/* 2NF — partial dependencies removed: facts that depend on order_id alone go to
   orders, facts that depend on product_id alone go to products, and only qty
   (which needs the whole key) stays in order_items. */
const ORDERS_2NF = [
  { name: 'order_id', type: 'int', key: true },
  { name: 'customer_id', type: 'int' },
  { name: 'customer_name', type: 'text' },
  { name: 'customer_email', type: 'text' },
];
const ORDER_ITEMS = [
  { name: 'order_id', type: 'int', key: true },
  { name: 'product_id', type: 'int', key: true },
  { name: 'qty', type: 'int' },
];
const PRODUCTS = [
  { name: 'product_id', type: 'int', key: true },
  { name: 'name', type: 'text' },
  { name: 'price', type: 'money' },
];

/* 3NF — the transitive order_id → customer_id → name/email is removed too */
const CUSTOMERS = [
  { name: 'customer_id', type: 'int', key: true },
  { name: 'name', type: 'text' },
  { name: 'email', type: 'text' },
];
const ORDERS_3NF = [
  { name: 'order_id', type: 'int', key: true },
  { name: 'customer_id', type: 'int', fk: true },
];

export function renderNormalizationLabScene(snap, opts = {}) {
  const view = snap.view || 'recap';
  let body = '';

  /* ── single wide-table views: unnormalized / anomalies / 1nf ───────────── */
  if (view === 'unnormalized' || view === 'anomalies' || view === '1nf') {
    const x = 330, y = 120, w = 320;
    const clean = view === '1nf';
    // the copied customer & product facts glow until 1NF settles them
    const cols = WIDE.map((c, i) => ({ ...c, hot: !clean && i >= 2 && i <= 6 }));
    const card = tableCard(x, y, {
      name: 'orders', icon: 'listOrdered',
      tone: view === 'anomalies' ? 'rose' : clean ? 'green' : 'accent',
      cols, w,
    });
    body += card.svg;

    if (view === 'unnormalized') {
      body += chip(card.cx, y - 26, 'one wide table', { icon: 'grid', iconVar: '--accent', w: 160, delay: 0.1 });
      body += caption(card.cx, card.bottom + 44, 'One row tells the whole order — but the same customer & product facts are copied onto every line that mentions them.', { delay: 0.95 });
    } else if (view === '1nf') {
      body += chip(card.right - 40, y - 4, '1NF ✓', { icon: 'check', iconVar: '--green', w: 96, delay: 0.7 });
      body += caption(card.cx, card.bottom + 44, 'First normal form: one atomic value per cell, no repeating groups, a key on every row — the floor the later splits stand on.', { delay: 0.95 });
    } else {
      // three anomaly callouts, fanned out on the right, each pointing at its row
      // ordered top→bottom by target row so the connectors fan without crossing
      const lanes = [
        { txt: 'DELETE: loses customer',  y: 214, row: 3 },
        { txt: 'UPDATE: email in 3 rows', y: 296, row: 4 },
        { txt: 'INSERT: needs an order',  y: 378, row: 5 },
      ];
      lanes.forEach((L, i) => {
        const cx = 855, cw = 232;
        body += connector(
          { x: cx - cw / 2, y: L.y, side: 'left' },
          { x: card.right, y: card.rowCy(L.row), side: 'right' },
          { delay: 0.6 + i * 0.12, ghost: true }).svg;
        body += chip(cx, L.y, L.txt, { icon: 'alert', iconVar: '--red', w: cw, delay: 0.75 + i * 0.12 });
      });
      body += caption(card.cx, card.bottom + 44, 'Redundancy breeds anomalies: a fact stored in many rows, or stored only as a by-product of an order, goes wrong on every update, insert and delete.', { delay: 1.2 });
    }

    return assemble({ slug: 'normalization-lab', aria: 'A wide orders table with repeated customer and product facts', body, note: snap.note });
  }

  /* ── 2NF: orders · order_items · products — partial dependencies removed ── */
  if (view === '2nf') {
    const orders = tableCard(40, 170, {
      name: 'orders', icon: 'listOrdered', tone: 'accent',
      // customer facts still ride along (transitively) — flag them for the next step
      cols: ORDERS_2NF.map((c, i) => ({ ...c, hot: i === 2 || i === 3 })),
      w: 270,
    });
    const items = tableCard(395, 186, { name: 'order_items', icon: 'layers', tone: 'accent', cols: ORDER_ITEMS, w: 250 });
    const products = tableCard(750, 186, { name: 'products', icon: 'grid', tone: 'green', cols: PRODUCTS, w: 250 });
    body += orders.svg + items.svg + products.svg;

    // many lines → one order, and many lines → one product
    body += connector(
      { x: items.left, y: items.rowCy(0), side: 'left' },
      { x: orders.right, y: orders.rowCy(0), side: 'right' },
      { from: 'many', to: 'one', delay: 0.9 }).svg;
    body += connector(
      { x: items.right, y: items.rowCy(1), side: 'right' },
      { x: products.left, y: products.rowCy(0), side: 'left' },
      { from: 'many', to: 'one', delay: 1.0 }).svg;

    body += chip(products.cx, products.top - 26, 'split out: stored once', { icon: 'check', iconVar: '--green', w: 220, delay: 1.4 });
    body += caption(VW / 2, 536, 'Second normal form: product facts depend on product_id alone and customer facts on order_id alone, so each moves to its own table — only qty needs the whole key.', { delay: 1.1 });

    return assemble({ slug: 'normalization-lab', aria: 'orders, order_items and products after removing partial dependencies', body, note: snap.note });
  }

  /* ── rejoin: three inner joins rebuild the wide row, one row per line ──── */
  if (view === 'rejoin') {
    const q = sqlCard(36, 96, { name: 'rebuild query', w: 440, lines: [
      'SELECT oi.order_id, c.name, p.name,',
      '       p.price, oi.qty',
      'FROM order_items oi',
      'JOIN orders o ON o.order_id = oi.order_id',
      'JOIN customers c ON c.customer_id = o.customer_id',
      'JOIN products p ON p.product_id = oi.product_id',
    ] });
    body += q.svg;
    const g = grid(548, 80, {
      name: 'wide row, rebuilt', icon: 'listOrdered', tone: 'green', delay: 0.4,
      cols: [{ h: 'order', w: 72 }, { h: 'customer', w: 92 }, { h: 'product', w: 104 }, { h: 'price', w: 76, end: true }, { h: 'qty', w: 54, end: true }],
      rows: LINES.map((r, i) => ({ key: 'w' + (i + 1), c: r.map(String) })),
    });
    body += g.svg;
    const left = [['Eve: no orders', 'app'], ['Lamp: never ordered', 'grid'], ['1006: no lines', 'listOrdered']];
    left.forEach(([t, ic], i) => { body += chip(q.cx, q.bottom + 52 + i * 46, t, { icon: ic, iconVar: '--ink-2', w: 220, delay: 1.0 + i * 0.12 }); });
    body += chip(g.cx, g.bottom + 34, '8 lines in · 8 rows out', { icon: 'check', iconVar: '--green', w: 230, delay: 1.3 });
    body += caption(VW / 2, 566, 'Inner joins along the foreign keys rebuild one row per order line. Rows with no line stay out; counting orders here needs COUNT(DISTINCT).', { delay: 1.5 });
    return assemble({ slug: 'normalization-lab', aria: 'A three-join query rebuilding the wide order-line rows from the four normalized tables', body, note: snap.note });
  }

  /* ── 3NF / recap: four clean cards — customers · orders · order_items · products ── */
  const customers = tableCard(25, 196, { name: 'customers', icon: 'app', tone: 'green', cols: CUSTOMERS, w: 210 });
  const orders = tableCard(287, 180, { name: 'orders', icon: 'listOrdered', tone: 'accent', cols: ORDERS_3NF, w: 210 });
  const items = tableCard(549, 180, { name: 'order_items', icon: 'layers', tone: 'accent', cols: ORDER_ITEMS, w: 210 });
  const products = tableCard(811, 196, { name: 'products', icon: 'grid', tone: 'violet', cols: PRODUCTS, w: 210 });
  body += customers.svg + orders.svg + items.svg + products.svg;

  // orders.customer_id → customers.customer_id
  body += connector(
    { x: orders.left, y: orders.rowCy(1), side: 'left' },
    { x: customers.right, y: customers.rowCy(0), side: 'right' },
    { from: 'many', to: 'one', delay: 0.9 }).svg;

  // order_items.order_id → orders.order_id
  body += connector(
    { x: items.left, y: items.rowCy(0), side: 'left' },
    { x: orders.right, y: orders.rowCy(0), side: 'right' },
    { from: 'many', to: 'one', delay: 1.0 }).svg;

  // order_items.product_id → products.product_id
  body += connector(
    { x: items.right, y: items.rowCy(1), side: 'right' },
    { x: products.left, y: products.rowCy(0), side: 'left' },
    { from: 'many', to: 'one', delay: 1.05 }).svg;

  if (view === 'recap') {
    const checks = ['atomic', 'whole key', 'no transitive'];
    const gap = 210, startX = VW / 2 - (checks.length - 1) * gap / 2;
    checks.forEach((t, i) => { body += chip(startX + i * gap, 486, t, { icon: 'check', iconVar: '--green', w: 176, delay: 1.3 + i * 0.14 }); });
    body += caption(VW / 2, 540, 'The key, the whole key, and nothing but the key — each fact now lives in exactly one place, and the anomalies are gone.', { delay: 1.8 });
  } else {
    body += chip(VW / 2, 486, 'four clean tables', { icon: 'merge', iconVar: '--accent', w: 210, delay: 1.3 });
    body += caption(VW / 2, 540, 'Third normal form: name & email depend on customer_id, a non-key column of orders (order_id → customer_id → email), so they split out into customers.', { delay: 1.6 });
  }

  return assemble({ slug: 'normalization-lab', aria: 'customers, orders, order_items and products as four clean tables joined by foreign keys', body, note: snap.note });
}
