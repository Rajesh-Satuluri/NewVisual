/* star-schema-scene.js — the "Star Schema" scene, on the flat schema CANVAS
   (engine/schema2d.js). The hero visual is the STAR itself: a central fact
   table with four denormalized dimension cards around it (top/bottom/left/
   right), each joined by a single N:1 crow's-foot spoke. Built fresh on the
   schema2d engine (no iso3d).

   Input: a view-snapshot { view, note }.
   Output: { svg, layer, rail, flows, note } (shell contract).

   Views: 'fact', 'star', 'dimensions', 'query', 'denorm', 'obt', 'nested',
   'constraints', 'recap'.
   Any unknown view falls through to the 'recap' path. */

import { tableCard, connector, chip, band, caption, assemble, VW, VH } from '../engine/schema2d.js';

/* the central fact: measures + one FK per dimension, at the line-item grain */
const FACT = [
  { name: 'date_key', type: 'int', fk: true },
  { name: 'customer_key', type: 'int', fk: true },
  { name: 'product_key', type: 'int', fk: true },
  { name: 'store_key', type: 'int', fk: true },
  { name: 'quantity', type: 'int' },
  { name: 'revenue', type: 'numeric' },
];
const DIM_DATE = [
  { name: 'date_key', type: 'int', key: true },
  { name: 'month', type: 'text' },
];
const DIM_STORE = [
  { name: 'store_key', type: 'int', key: true },
  { name: 'region', type: 'text' },
];
const DIM_CUSTOMER = [
  { name: 'customer_key', type: 'int', key: true },
  { name: 'name', type: 'text' },
  { name: 'city', type: 'text' },
  { name: 'segment', type: 'text' },
];
const DIM_PRODUCT = [
  { name: 'product_key', type: 'int', key: true },
  { name: 'name', type: 'text' },
  { name: 'category', type: 'text' },
];
/* the flattened product dimension — a whole hierarchy in one wide row */
const DIM_PRODUCT_WIDE = [
  { name: 'product_key', type: 'int', key: true },
  { name: 'name', type: 'text' },
  { name: 'category', type: 'text', hot: true },
  { name: 'department', type: 'text', hot: true },
  { name: 'brand', type: 'text', hot: true },
  { name: 'supplier', type: 'text' },
];

/* draw the full centered star. opts: { labelAll, productWide } */
function drawStar(opts = {}) {
  let body = '';
  const fact = tableCard(405, 180, { name: 'fact_sales', icon: 'database', tone: 'accent', cols: FACT, w: 230, delay: 0 });
  const date = tableCard(410, 40, { name: 'dim_date', icon: 'clock', tone: 'violet', cols: DIM_DATE, w: 220, delay: 0.25 });
  const store = tableCard(410, 432, { name: 'dim_store', icon: 'globe', tone: 'rose', cols: DIM_STORE, w: 220, delay: 0.3 });
  const customer = tableCard(40, 212, { name: 'dim_customer', icon: 'app', tone: 'green', cols: DIM_CUSTOMER, w: 220, delay: 0.35 });
  const product = tableCard(790, 220, { name: 'dim_product', icon: 'folder', tone: 'amber', cols: opts.productWide ? DIM_PRODUCT_WIDE : DIM_PRODUCT, w: 220, delay: 0.4 });
  body += fact.svg + date.svg + store.svg + customer.svg + product.svg;

  // four N:1 spokes, fact (many) → dimension (one)
  body += connector({ x: fact.cx, y: fact.top, side: 'left' }, { x: date.cx, y: date.bottom, side: 'left' }, { from: 'many', to: 'one', delay: 0.8 }).svg;
  body += connector({ x: fact.cx, y: fact.bottom, side: 'left' }, { x: store.cx, y: store.top, side: 'left' }, { from: 'many', to: 'one', delay: 0.9 }).svg;
  body += connector({ x: fact.left, y: fact.rowCy(1), side: 'left' }, { x: customer.right, y: customer.rowCy(0), side: 'right' }, { from: 'many', to: 'one', label: 'N : 1', delay: 1.0 }).svg;
  body += connector({ x: fact.right, y: fact.rowCy(2), side: 'right' }, { x: product.left, y: product.rowCy(0), side: 'left' }, { from: 'many', to: 'one', label: 'N : 1', delay: 1.1 }).svg;

  return { body, fact, date, store, customer, product };
}

export function renderStarSchemaScene(snap, opts = {}) {
  const view = snap.view || 'recap';
  let body = '';

  /* ── fact: the central table alone ─────────────────────────────────────── */
  if (view === 'fact') {
    const fact = tableCard(395, 180, { name: 'fact_sales', icon: 'database', tone: 'accent', cols: FACT, w: 250, delay: 0 });
    body += fact.svg;
    body += chip(fact.left - 150, fact.rowCy(1.5), 'foreign keys', { icon: 'merge', iconVar: '--accent', w: 160, delay: 0.9 });
    body += chip(fact.right + 150, fact.rowCy(4.5), 'measures', { icon: 'gauge', iconVar: '--green', w: 146, delay: 1.0 });
    body += chip(fact.cx, fact.bottom + 44, 'grain: one line item', { icon: 'grid', iconVar: '--violet', w: 220, delay: 1.2 });
    body += caption(VW / 2, fact.bottom + 92, 'A fact row is measures plus one foreign key per dimension — narrow, tall, nothing descriptive.', { delay: 1.4 });
    return assemble({ slug: 'star-schema', aria: 'The central fact table', body, note: snap.note });
  }

  /* ── dimensions: the star with dim_product flattened wide ──────────────── */
  if (view === 'dimensions') {
    const r = drawStar({ productWide: true });
    body = r.body;
    body += chip(r.product.cx, r.product.bottom + 34, 'flattened hierarchy', { icon: 'layers', iconVar: '--amber', w: 210, delay: 1.3 });
    return assemble({ slug: 'star-schema', aria: 'A star with a wide denormalized product dimension', body, note: snap.note });
  }

  /* ── query: the star, two dims lit for a slice-and-dice ────────────────── */
  if (view === 'query') {
    const r = drawStar();
    body = r.body;
    body += chip(VW / 2, 560, 'SUM(revenue)  GROUP BY category, month', { icon: 'search', iconVar: '--accent', w: 420, delay: 1.4 });
    return assemble({ slug: 'star-schema', aria: 'A star-schema analytical query, one join hop to each dimension', body, note: snap.note });
  }

  /* ── obt: the star as governed core, a pre-joined One Big Table derived from it ── */
  if (view === 'obt') {
    body += band(30, 70, 420, 400, 'Star — governed core', { sub: 'one copy of each attribute', delay: 0 });
    const fact = tableCard(140, 190, { name: 'fact_sales', icon: 'database', tone: 'accent', w: 200, delay: 0.1,
      cols: [
        { name: 'date_key', type: 'int', fk: true },
        { name: 'customer_key', type: 'int', fk: true },
        { name: 'product_key', type: 'int', fk: true },
        { name: 'revenue', type: 'numeric' },
      ] });
    body += fact.svg;
    body += chip(240, 148, 'dim_date', { icon: 'clock', iconVar: '--violet', w: 120, delay: 0.3 });
    body += chip(240, fact.bottom + 34, 'dim_customer', { icon: 'app', iconVar: '--green', w: 150, delay: 0.35 });
    body += chip(240, fact.bottom + 70, 'dim_product', { icon: 'folder', iconVar: '--amber', w: 140, delay: 0.4 });
    const obt = tableCard(610, 92, { name: 'obt_sales', icon: 'layers', tone: 'violet', w: 330, delay: 0.5,
      cols: [
        { name: 'month', type: 'text' },
        { name: 'customer_name', type: 'text' },
        { name: 'customer_city', type: 'text', hot: true },
        { name: 'product_name', type: 'text' },
        { name: 'category', type: 'text', hot: true },
        { name: 'quantity', type: 'int' },
        { name: 'revenue', type: 'numeric' },
      ] });
    body += obt.svg;
    body += connector({ x: fact.right, y: fact.rowCy(1.5), side: 'right' }, { x: obt.left, y: obt.rowCy(3), side: 'left' },
      { label: 'pre-join → mart', delay: 0.9 }).svg;
    body += chip(obt.cx, obt.bottom + 30, 'no joins · one table for BI', { icon: 'check', iconVar: '--green', w: 260, delay: 1.1 });
    body += chip(obt.cx, obt.bottom + 70, 'attributes copied into every row', { icon: 'alert', iconVar: '--amber', w: 300, delay: 1.2 });
    body += caption(VW / 2, 540, 'Keep the star as the governed core; derive wide, join-free tables from it as disposable marts.', { delay: 1.4 });
    return assemble({ slug: 'star-schema', aria: 'A One Big Table derived from a star schema', body, note: snap.note });
  }

  /* ── nested: order lines stored inside the order row (ARRAY<STRUCT>) ───── */
  if (view === 'nested') {
    const orders = tableCard(70, 130, { name: 'orders', icon: 'database', tone: 'accent', w: 320, delay: 0,
      cols: [
        { name: 'order_id', type: 'int', key: true },
        { name: 'order_date', type: 'date' },
        { name: 'shipping_fee', type: 'numeric' },
        { name: 'lines', type: 'ARRAY<STRUCT>', hot: true },
        { name: '↳ product_key', type: 'int', ghost: false },
        { name: '↳ quantity', type: 'int' },
        { name: '↳ revenue', type: 'numeric' },
      ] });
    const flat = tableCard(650, 162, { name: 'unnested lines', icon: 'grid', tone: 'amber', w: 300, delay: 0.4,
      cols: [
        { name: 'order_id', type: 'int', fk: true },
        { name: 'product_key', type: 'int', fk: true },
        { name: 'quantity', type: 'int' },
        { name: 'revenue', type: 'numeric' },
        { name: 'shipping_fee', type: 'repeated', hot: true },
      ] });
    body += orders.svg + flat.svg;
    body += connector({ x: orders.right, y: orders.rowCy(3), side: 'right' }, { x: flat.left, y: flat.rowCy(1), side: 'left' },
      { from: 'one', to: 'many', label: 'UNNEST · FLATTEN', delay: 0.8 }).svg;
    body += chip(orders.cx, orders.top - 30, 'one row per order', { icon: 'layers', iconVar: '--accent', w: 200, delay: 1.0 });
    body += chip(flat.cx, flat.top - 30, 'one row per line, per query', { icon: 'merge', iconVar: '--amber', w: 270, delay: 1.1 });
    body += caption(VW / 2, 470, 'Nested lines skip the header-to-line join, but every line-level question explodes the array first.', { delay: 1.3 });
    return assemble({ slug: 'star-schema', aria: 'Order lines nested inside an order row, and the UNNEST that flattens them', body, note: snap.note });
  }

  /* ── constraints: declared PK/FK the warehouse does not enforce ────────── */
  if (view === 'constraints') {
    const fact = tableCard(90, 160, { name: 'fact_sales', icon: 'database', tone: 'accent', w: 280, delay: 0,
      cols: [
        { name: 'sale 1 → key 42', type: 'FK', fk: true },
        { name: 'sale 2 → key 43', type: 'FK', fk: true },
        { name: 'sale 3 → key 99', type: 'FK', fk: true, hot: true },
      ] });
    const dim = tableCard(650, 144, { name: 'dim_customer', icon: 'app', tone: 'green', w: 290, delay: 0.3,
      cols: [
        { name: 'key 42 · Leeds', type: 'PK', key: true },
        { name: 'key 42 · York', type: 'PK', key: true, hot: true },
        { name: 'key 43 · Hull', type: 'PK', key: true },
      ] });
    body += fact.svg + dim.svg;
    body += connector({ x: fact.right, y: fact.rowCy(1), side: 'right' }, { x: dim.left, y: dim.rowCy(1), side: 'left' },
      { from: 'many', to: 'one', label: 'FK · NOT ENFORCED', delay: 0.7 }).svg;
    body += chip(VW / 2, 380, 'load succeeds: duplicate PK + orphan FK', { icon: 'alert', iconVar: '--red', w: 360, delay: 1.0 });
    body += chip(VW / 2, 430, 'pipeline tests: unique · not_null · relationships', { icon: 'check', iconVar: '--green', w: 420, delay: 1.2 });
    body += caption(VW / 2, 500, 'Warehouse PK/FK constraints are metadata: the checks that keep the star honest live in the pipeline.', { delay: 1.4 });
    return assemble({ slug: 'star-schema', aria: 'Declared but unenforced primary and foreign keys', body, note: snap.note });
  }

  /* ── star / denorm / recap: the full centered star ─────────────────────── */
  const r = drawStar();
  body = r.body;
  if (view === 'denorm') {
    body += chip(VW / 2, 560, 'redundancy → simple joins · fast slicing · intuitive', { icon: 'check', iconVar: '--green', w: 440, delay: 1.4 });
  } else if (view === 'recap') {
    body += chip(VW / 2, 560, 'one fact · four dimensions · one N:1 hop each', { icon: 'target', iconVar: '--accent', w: 388, delay: 1.4 });
  }
  return assemble({ slug: 'star-schema', aria: 'A star schema: one fact table surrounded by four dimensions', body, note: snap.note });
}
