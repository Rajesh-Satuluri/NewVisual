/* normalization-lab-scene.js — the "Normalization Lab" scene, on the flat schema
   CANVAS (engine/schema2d.js) — the same animated vocabulary every other
   normalization lesson uses (1NF / 2NF / 3NF / denormalization). The lab walks
   one wide, redundant `orders` table through a decomposition: the copied
   customer & product facts are flagged, the three anomalies are named on the
   table, then the table splits — products out at 2NF, customers out at 3NF —
   into three clean cards joined by foreign keys.

   Motion is CSS, keyed off a fresh mount each step: cards rise in, rows slide
   in, connectors self-draw, chips pop. One fixed snapshot per step.

   Input: a view-snapshot { view, note }.
   Output: { svg, layer, rail, flows, note } (shell contract).

   Views: 'unnormalized', 'anomalies', '1nf', '2nf', '3nf', 'recap'.
   Any unknown view falls through to the 'recap' path. */

import { tableCard, connector, chip, band, caption, assemble, VW } from '../engine/schema2d.js';

/* the wide orders table — one row carries the whole order, so the customer and
   product facts (rows 1-4) are copied onto every line. */
const WIDE = [
  { name: 'order_id', type: 'int', key: true },
  { name: 'customer_name', type: 'text' },
  { name: 'customer_email', type: 'text' },
  { name: 'product_name', type: 'text' },
  { name: 'price', type: 'money' },
  { name: 'qty', type: 'int' },
];

/* 2NF — product facts lifted into their own table, orders keeps a FK */
const ORDERS_2NF = [
  { name: 'order_id', type: 'int', key: true },
  { name: 'customer_name', type: 'text' },
  { name: 'customer_email', type: 'text' },
  { name: 'product_id', type: 'int', fk: true },
  { name: 'qty', type: 'int' },
];
const PRODUCTS = [
  { name: 'product_id', type: 'int', key: true },
  { name: 'name', type: 'text' },
  { name: 'price', type: 'money' },
];

/* 3NF — customer facts lifted out too; orders is just its own facts + two keys */
const CUSTOMERS = [
  { name: 'customer_id', type: 'int', key: true },
  { name: 'name', type: 'text' },
  { name: 'email', type: 'text' },
];
const ORDERS_3NF = [
  { name: 'order_id', type: 'int', key: true },
  { name: 'customer_id', type: 'int', fk: true },
  { name: 'product_id', type: 'int', fk: true },
  { name: 'qty', type: 'int' },
];

export function renderNormalizationLabScene(snap, opts = {}) {
  const view = snap.view || 'recap';
  let body = '';

  /* ── single wide-table views: unnormalized / anomalies / 1nf ───────────── */
  if (view === 'unnormalized' || view === 'anomalies' || view === '1nf') {
    const x = 330, y = 140, w = 320;
    const clean = view === '1nf';
    // the four copied facts glow until 1NF settles them
    const cols = WIDE.map((c, i) => ({ ...c, hot: !clean && i >= 1 && i <= 4 }));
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
        { txt: 'DELETE: loses customer',  y: 180, row: 1 },
        { txt: 'UPDATE: email in 3 rows', y: 262, row: 2 },
        { txt: 'INSERT: needs an order',  y: 344, row: 3 },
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

  /* ── 2NF: orders (left) + products (right), joined by a foreign key ─────── */
  if (view === '2nf') {
    const orders = tableCard(190, 170, {
      name: 'orders', icon: 'listOrdered', tone: 'accent',
      // customer facts still ride along — flag them for the next step
      cols: ORDERS_2NF.map((c, i) => ({ ...c, hot: i === 1 || i === 2 })),
      w: 290,
    });
    const products = tableCard(650, 196, { name: 'products', icon: 'grid', tone: 'green', cols: PRODUCTS, w: 250 });
    body += orders.svg + products.svg;

    // many order lines → one product, carried by the foreign key
    body += connector(
      { x: orders.right, y: orders.rowCy(3), side: 'right' },
      { x: products.left, y: products.rowCy(0), side: 'left' },
      { from: 'many', to: 'one', label: 'N : 1', delay: 0.9 }).svg;

    body += chip(products.cx, products.top - 26, 'split out: stored once', { icon: 'check', iconVar: '--green', w: 220, delay: 1.4 });
    body += caption(VW / 2, 536, 'Second normal form: product_name & price depend on product_id alone, so they move into their own table — orders keeps just a foreign key.', { delay: 1.1 });

    return assemble({ slug: 'normalization-lab', aria: 'orders and products split by a foreign key', body, note: snap.note });
  }

  /* ── 3NF / recap: three clean cards — customers · orders · products ─────── */
  const customers = tableCard(70, 182, { name: 'customers', icon: 'app', tone: 'green', cols: CUSTOMERS, w: 258 });
  const orders = tableCard(392, 170, { name: 'orders', icon: 'listOrdered', tone: 'accent', cols: ORDERS_3NF, w: 256 });
  const products = tableCard(712, 182, { name: 'products', icon: 'grid', tone: 'violet', cols: PRODUCTS, w: 258 });
  body += customers.svg + orders.svg + products.svg;

  // orders.customer_id → customers.customer_id  (left)
  body += connector(
    { x: orders.left, y: orders.rowCy(1), side: 'left' },
    { x: customers.right, y: customers.rowCy(0), side: 'right' },
    { from: 'many', to: 'one', delay: 0.9 }).svg;

  // orders.product_id → products.product_id  (right)
  body += connector(
    { x: orders.right, y: orders.rowCy(2), side: 'right' },
    { x: products.left, y: products.rowCy(0), side: 'left' },
    { from: 'many', to: 'one', delay: 1.05 }).svg;

  if (view === 'recap') {
    const checks = ['atomic', 'whole key', 'no transitive'];
    const gap = 210, startX = VW / 2 - (checks.length - 1) * gap / 2;
    checks.forEach((t, i) => { body += chip(startX + i * gap, 486, t, { icon: 'check', iconVar: '--green', w: 176, delay: 1.3 + i * 0.14 }); });
    body += caption(VW / 2, 540, 'The key, the whole key, and nothing but the key — each fact now lives in exactly one place, and the anomalies are gone.', { delay: 1.8 });
  } else {
    body += chip(VW / 2, 486, 'three clean tables', { icon: 'merge', iconVar: '--accent', w: 210, delay: 1.3 });
    body += caption(VW / 2, 540, 'Third normal form: customer facts depend on customer_id (a non-key), so they split out too — orders is now its own facts plus two keys.', { delay: 1.6 });
  }

  return assemble({ slug: 'normalization-lab', aria: 'customers, orders and products as three clean tables joined by foreign keys', body, note: snap.note });
}
