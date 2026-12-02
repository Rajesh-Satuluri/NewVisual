/* star-schema-query-lab-scene.js — the "Star-Schema Query Lab" scene, on the flat
   schema CANVAS (engine/schema2d.js). One running question — "revenue by product
   category, by month, for the West region" — is answered against a star: the
   touched dimensions light up, three N:1 joins carry filters and group-by keys,
   and a small grouped result comes out.

   Motion is CSS, keyed off a fresh mount each step: cards rise in, FK connectors
   self-draw, chips pop. One snapshot per step.

   Input: a view-snapshot { view, note }.
   Output: { svg, layer, rail, flows, note } (shell contract).

   Views: 'star', 'question', 'pick', 'query', 'result', 'recap'.
   Any unknown view falls through to the 'recap' path. */

import { tableCard, connector, chip, band, caption, assemble, VW } from '../engine/schema2d.js';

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
