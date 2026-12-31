/* star-schema-query-lab-scene.js — the "Star-Schema Query Lab" scene, on the flat
   schema CANVAS (engine/schema2d.js). One running question — "revenue by product
   category, by month, for the West region" — is answered against a star: the
   touched dimensions light up, three N:1 joins carry filters and group-by keys,
   and a small grouped result comes out.

   Motion is CSS, keyed off a fresh mount each step: cards rise in, FK connectors
   self-draw, chips pop. One snapshot per step.

   Input: a view-snapshot { view, note }.
   Output: { svg, layer, rail, flows, note } (shell contract).

   Views: 'star', 'question', 'pick', 'query', 'result', 'fanout', 'window', 'recap'.
   'fanout' and 'window' draw sample-row grids (grid() from the SQL Patterns scene);
   their rows carry data-keys so beats address them as '#key'.
   Any unknown view falls through to the 'recap' path. */

import { tableCard, connector, chip, band, caption, assemble, VW } from '../engine/schema2d.js';
import { grid } from './sql-window-patterns-scene.js';

/* the central fact: measures + one FK per dimension, at the line-item grain */
const FACT = [
  { name: 'date_key', type: 'int', fk: true },
  { name: 'product_key', type: 'int', fk: true },
  { name: 'customer_key', type: 'int', fk: true },
  { name: 'store_key', type: 'int', fk: true },
  { name: 'revenue', type: 'numeric' },
];
const DIM_DATE = [
  { name: 'date_key', type: 'int', key: true },
  { name: 'month', type: 'text' },
];
const DIM_PRODUCT = [
  { name: 'product_key', type: 'int', key: true },
  { name: 'name', type: 'text' },
  { name: 'category', type: 'text' },
];
const DIM_CUSTOMER = [
  { name: 'customer_key', type: 'int', key: true },
  { name: 'segment', type: 'text' },
];
const DIM_STORE = [
  { name: 'store_key', type: 'int', key: true },
  { name: 'region', type: 'text' },
];

/* draw the centered star. opts: { touched, hot } where touched/hot name the dims
   that should be lit (filter/group) — e.g. { product:true, date:true, store:true }.
   Returns the anchors so a view can annotate specific spokes. */
function drawStar(opts = {}) {
  const t = opts.touched || {};
  const prodCols = DIM_PRODUCT.map(c => c.name === 'category' && t.product ? { ...c, hot: true } : c);
  const dateCols = DIM_DATE.map(c => c.name === 'month' && t.date ? { ...c, hot: true } : c);
  const storeCols = DIM_STORE.map(c => c.name === 'region' && t.store ? { ...c, hot: true } : c);

  let body = '';
  const fact = tableCard(405, 180, { name: 'fact_sales', icon: 'database', tone: 'accent', cols: FACT, w: 230, delay: 0 });
  const date = tableCard(410, 40, { name: 'dim_date', icon: 'clock', tone: t.date ? 'accent' : 'violet', cols: dateCols, w: 220, delay: 0.25 });
  const store = tableCard(410, 424, { name: 'dim_store', icon: 'globe', tone: t.store ? 'accent' : 'rose', cols: storeCols, w: 220, delay: 0.3 });
  const customer = tableCard(40, 212, { name: 'dim_customer', icon: 'app', tone: 'green', cols: DIM_CUSTOMER, w: 220, delay: 0.35 });
  const product = tableCard(790, 212, { name: 'dim_product', icon: 'folder', tone: t.product ? 'accent' : 'amber', cols: prodCols, w: 220, delay: 0.4 });
  body += fact.svg + date.svg + store.svg + customer.svg + product.svg;

  // four N:1 spokes, fact (many) → dimension (one); untouched ones ghosted when touched set given
  const ghostUnless = (lit) => (opts.dim ? { ghost: !lit } : {});
  body += connector({ x: fact.cx, y: fact.top, side: 'left' }, { x: date.cx, y: date.bottom, side: 'left' }, { from: 'many', to: 'one', delay: 0.8, ...ghostUnless(t.date) }).svg;
  body += connector({ x: fact.cx, y: fact.bottom, side: 'left' }, { x: store.cx, y: store.top, side: 'left' }, { from: 'many', to: 'one', delay: 0.9, ...ghostUnless(t.store) }).svg;
  body += connector({ x: fact.left, y: fact.rowCy(2), side: 'left' }, { x: customer.right, y: customer.rowCy(0), side: 'right' }, { from: 'many', to: 'one', delay: 1.0, ...ghostUnless(t.customer) }).svg;
  body += connector({ x: fact.right, y: fact.rowCy(1), side: 'right' }, { x: product.left, y: product.rowCy(0), side: 'left' }, { from: 'many', to: 'one', delay: 1.1, ...ghostUnless(t.product) }).svg;

  return { body, fact, date, store, customer, product };
}

export function renderStarSchemaQueryLabScene(snap, opts = {}) {
  const view = snap.view || 'recap';
  let body = '';

  /* ── star: the full star, nothing lit yet ──────────────────────────────── */
  if (view === 'star') {
    const r = drawStar();
    body = r.body;
    body += chip(VW / 2, 560, 'one fact · four dimensions · one N:1 hop each', { icon: 'target', iconVar: '--accent', w: 404, delay: 1.4 });
    return assemble({ slug: 'star-schema-query-lab', aria: 'A star schema: one fact ringed by four denormalized dimensions', body, note: snap.note });
  }

  /* ── question: decompose the business question into clauses ─────────────── */
  if (view === 'question') {
    body += band(240, 120, 560, 120, 'The question', { sub: 'revenue by product category, by month, for the West region', delay: 0.3 });
    const clauses = [
      { t: 'SUM(revenue)', ic: 'gauge', iv: '--green', sub: 'measure → fact_sales' },
      { t: 'group by category', ic: 'folder', iv: '--amber', sub: 'key → dim_product' },
      { t: 'group by month', ic: 'clock', iv: '--violet', sub: 'key → dim_date' },
      { t: 'region = West', ic: 'globe', iv: '--accent', sub: 'filter → dim_store' },
    ];
    clauses.forEach((c, i) => {
      const y = 320 + i * 52;
      body += chip(360, y, c.t, { icon: c.ic, iconVar: c.iv, w: 240, delay: 0.7 + i * 0.15 });
      body += caption(640, y + 4, c.sub, { delay: 0.85 + i * 0.15 });
    });
    body += caption(VW / 2, 560, 'One measure, two group-by keys, one filter — and only revenue lives on the fact; the rest are dimension attributes.', { delay: 1.5 });
    return assemble({ slug: 'star-schema-query-lab', aria: 'Decomposing the business question into measure, group-by keys and a filter', body, note: snap.note });
  }

  /* ── pick: light the three touched dims; dim_customer stays dark ────────── */
  if (view === 'pick') {
    const r = drawStar({ touched: { product: true, date: true, store: true }, dim: true });
    body = r.body;
    body += chip(r.product.cx, r.product.top - 26, 'group by category', { icon: 'folder', iconVar: '--amber', w: 220, delay: 1.3 });
    body += chip(r.date.cx, r.date.top - 26, 'group by month', { icon: 'clock', iconVar: '--violet', w: 196, delay: 1.4 });
    body += chip(r.store.left - 140, r.store.rowCy(1), 'filter region = West', { icon: 'globe', iconVar: '--accent', w: 232, delay: 1.5 });
    body += chip(r.customer.cx, r.customer.top - 26, 'not touched', { icon: 'alert', iconVar: '--ink-2', w: 160, delay: 1.6 });
    body += caption(VW / 2, 560, 'The question names its own joins: three dimensions lit, dim_customer dark — the touched set is the join list.', { delay: 1.8 });
    return assemble({ slug: 'star-schema-query-lab', aria: 'Three touched dimensions lit, dim_customer left dark', body, note: snap.note });
  }

  /* ── query: the three joins wired, filter + group-by applied ────────────── */
  if (view === 'query') {
    const r = drawStar({ touched: { product: true, date: true, store: true }, dim: true });
    body = r.body;
    body += chip(r.store.left - 140, r.store.rowCy(1), "WHERE region = 'West'", { icon: 'search', iconVar: '--accent', w: 244, delay: 1.3 });
    body += chip(VW / 2, 566, 'SUM(revenue)  GROUP BY category, month  ·  3 joins', { icon: 'bolt', iconVar: '--green', w: 460, delay: 1.5 });
    return assemble({ slug: 'star-schema-query-lab', aria: 'Three one-hop joins carrying the filter and group-by keys', body, note: snap.note });
  }

  /* ── result: the small grouped output table ────────────────────────────── */
  if (view === 'result') {
    const res = tableCard(340, 130, {
      name: 'result · West region', icon: 'grid', tone: 'green', w: 360, delay: 0.3,
      cols: [
        { name: 'category = Electronics · Jan', type: '$42,100' },
        { name: 'category = Apparel · Jan', type: '$18,500' },
        { name: 'category = Electronics · Feb', type: '$39,700' },
        { name: 'category = Apparel · Feb', type: '$21,300' },
      ],
    });
    body += res.svg;
    body += chip(res.cx, res.top - 26, 'category × month → SUM(revenue)', { icon: 'check', iconVar: '--green', w: 330, delay: 1.0 });
    body += chip(res.cx, res.bottom + 40, 'star: 3 shallow joins · normalized: 6+', { icon: 'scale', iconVar: '--accent', w: 360, delay: 1.3 });
    body += caption(VW / 2, res.bottom + 92, 'One row per category × month, filtered to West — flat dimensions made it three one-hop joins instead of a deep normalized walk.', { delay: 1.5 });
    return assemble({ slug: 'star-schema-query-lab', aria: 'The small grouped result table of the analytical query', body, note: snap.note });
  }

  /* ── fanout: two facts joined row to row multiply; aggregate first ──────── */
  if (view === 'fanout') {
    const fs = grid(28, 84, { name: 'fact_sales · Jacket, West', icon: 'database', tone: 'accent', delay: 0.1,
      cols: [{ h: 'date', w: 96 }, { h: 'revenue', w: 136, end: true }],
      rows: [{ c: ['Jan 5', '11,000'], key: 'fs1' }, { c: ['Feb 3', '12,800'], key: 'fs2' }] });
    const fr = grid(28, 268, { name: 'fact_returns · Jacket, West', icon: 'database', tone: 'rose', delay: 0.3,
      cols: [{ h: 'date', w: 96 }, { h: 'refund', w: 136, end: true }],
      rows: [{ c: ['Jan 18', '400'], key: 'fr1' }, { c: ['Feb 21', '250'], key: 'fr2' }] });
    const jn = grid(318, 130, { name: 'JOIN ON product_key', icon: 'merge', tone: 'amber', delay: 0.6,
      cols: [{ h: 'revenue', w: 90, end: true }, { h: 'refund', w: 80, end: true }],
      rows: [{ c: ['11,000', '400'], key: 'j1' }, { c: ['11,000', '250'], key: 'j2' }, { c: ['12,800', '400'], key: 'j3' }, { c: ['12,800', '250'], key: 'j4' }] });
    body += fs.svg + fr.svg + jn.svg;
    body += chip(jn.cx, 96, 'join first: 2 × 2 = 4 rows', { icon: 'alert', iconVar: '--red', w: 236, delay: 0.9 });
    body += chip(jn.cx, jn.bottom + 30, 'SUM(revenue) = 47,600', { icon: 'alert', iconVar: '--red', w: 230, delay: 1.1 });
    const sc = grid(578, 84, { name: 'sales by category', icon: 'layers', tone: 'accent', delay: 1.3,
      cols: [{ h: 'category', w: 110 }, { h: 'sales', w: 80, end: true }],
      rows: [{ c: ['Apparel', '39,800'], key: 'sa' }, { c: ['Electronics', '81,800'], key: 'se' }] });
    const rc = grid(578, 268, { name: 'returns by category', icon: 'layers', tone: 'rose', delay: 1.45,
      cols: [{ h: 'category', w: 110 }, { h: 'returns', w: 80, end: true }],
      rows: [{ c: ['Apparel', '650'], key: 'ra' }, { c: ['Electronics', '1,500'], key: 're' }] });
    const net = grid(812, 176, { name: 'net revenue · West', icon: 'check', tone: 'green', delay: 1.6,
      cols: [{ h: 'category', w: 110 }, { h: 'net', w: 80, end: true }],
      rows: [{ c: ['Apparel', '39,150'], key: 'na' }, { c: ['Electronics', '80,300'], key: 'ne' }] });
    body += sc.svg + rc.svg + net.svg;
    body += chip(sc.cx + 120, 446, 'aggregate each, then join', { icon: 'check', iconVar: '--green', w: 250, delay: 1.8 });
    body += caption(VW / 2, 540, 'Two facts joined row to row multiply each other. Aggregate each to one row per category, then join: nothing is counted twice.', { delay: 2.0 });
    return assemble({ slug: 'star-schema-query-lab', aria: 'Joining two fact tables fans out; aggregating each first gives the right totals', body, note: snap.note });
  }

  /* ── window: LAG month over month, ROW_NUMBER top two per category ─────── */
  if (view === 'window') {
    const mom = grid(20, 70, { name: 'month over month · West', icon: 'clock', tone: 'accent', delay: 0.1,
      cols: [{ h: 'category', w: 104 }, { h: 'month', w: 76 }, { h: 'revenue', w: 78, end: true }, { h: 'prev', w: 78, end: true }, { h: 'change', w: 78, end: true }],
      rows: [
        { c: ['Electronics', 'Jan', '42,100', 'NULL', 'NULL'], key: 'e1' },
        { c: ['Electronics', 'Feb', '39,700', '42,100', '−2,400'], key: 'e2' },
        { c: ['Electronics', 'Mar', '56,100', '39,700', '+16,400'], key: 'e3' },
        { c: ['Apparel', 'Jan', '18,500', 'NULL', 'NULL'], key: 'a1', sep: true },
        { c: ['Apparel', 'Feb', '21,300', '18,500', '+2,800'], key: 'a2' },
        { c: ['Apparel', 'Mar', '15,900', '21,300', '−5,400'], key: 'a3' },
      ] });
    const top = grid(578, 70, { name: 'top products · Q1 West', icon: 'listOrdered', tone: 'violet', delay: 0.4,
      cols: [{ h: 'category', w: 104 }, { h: 'product', w: 104 }, { h: 'revenue', w: 84, end: true }, { h: 'rn', w: 120, end: true }],
      rows: [
        { c: ['Electronics', 'Laptop', '75,500', '1'], key: 't1' },
        { c: ['Electronics', 'Headphones', '31,200', '2'], key: 't2' },
        { c: ['Electronics', 'Monitor', '31,200', '3'], key: 't3' },
        { c: ['Apparel', 'Jacket', '29,800', '1'], key: 't4', sep: true },
        { c: ['Apparel', 'Sneakers', '23,000', '2'], key: 't5' },
        { c: ['Apparel', 'Scarf', '2,900', '3'], key: 't6' },
      ] });
    body += mom.svg + top.svg;
    body += chip(mom.cx, mom.bottom + 34, 'LAG(revenue) OVER (PARTITION BY category ORDER BY month)', { icon: 'clock', iconVar: '--accent', w: 470, delay: 0.9 });
    body += chip(mom.cx, mom.bottom + 76, 'no previous month → NULL', { icon: 'alert', iconVar: '--amber', w: 250, delay: 1.1 });
    body += chip(top.cx, top.bottom + 34, 'ROW_NUMBER() … ORDER BY revenue DESC, name', { icon: 'listOrdered', iconVar: '--violet', w: 400, delay: 1.0 });
    body += chip(top.cx, top.bottom + 76, 'tie at 31,200 → name decides', { icon: 'scale', iconVar: '--amber', w: 270, delay: 1.2 });
    body += caption(VW / 2, 560, 'Group to the grain first, then window over the small result: PARTITION BY keeps each comparison inside its category.', { delay: 1.5 });
    return assemble({ slug: 'star-schema-query-lab', aria: 'Window functions over the grouped result: month over month and top two per category', body, note: snap.note });
  }

  /* ── recap: the method, one line per idea ──────────────────────────────── */
  const IDEAS = [
    { label: 'Decompose the question', sub: 'measure on the fact; group-by keys and filters on dimensions', ic: 'target', iv: '--accent' },
    { label: 'Light the touched dims', sub: 'each clause maps to one flat dimension — the join list', ic: 'folder', iv: '--amber' },
    { label: 'One hop, then aggregate', sub: 'filter on the dimension, SUM on the fact — three shallow joins', ic: 'bolt', iv: '--green' },
  ];
  const top = 120, h = 100, gap = 22;
  IDEAS.forEach((t, k) => {
    const y = top + k * (h + gap);
    const d = k * 0.18;
    body += band(90, y, VW - 320, h, t.label, { sub: t.sub, delay: d });
    body += chip(VW - 170, y + h / 2, 'step ' + (k + 1), { icon: t.ic, iconVar: t.iv, w: 120, delay: d + 0.25 });
  });
  body += caption(VW / 2, 560, 'Flat dimensions turn every analytical question into a few predictable N:1 joins — that is why warehouses are stars.', { delay: 0.9 });
  return assemble({ slug: 'star-schema-query-lab', aria: 'Recap: the star answers questions in a few shallow joins', body, note: snap.note });
}
