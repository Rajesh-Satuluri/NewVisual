/* case-ecommerce-orders-scene.js — "Case: E-commerce Orders", on the flat
   schema canvas (engine/schema2d.js), reusing the result GRID and SQL card
   from sql-window-patterns-scene.js.

   One story (the same values as the lesson text; amounts before tax/shipping):
     O1001 Ada  3 Mar USD  L1 TEE-RED-M 2 × $20.00 · L2 BTL-1L 1 × $15.00 = $55.00
                           ships as S1 (L1) and S2 (L2)
     O1002 Ben  3 Mar USD  L3 HOOD-M 1 × $45.00 · L4 BTL-1L 1 × $15.00 = $60.00
                           ships as S3; hoodie returned → R1 refund $45.00 on 6 Mar
     O1003 Ada  4 Mar USD  L5 TEE-BLU-L 1 × $18.00 (flash price; list now $20.00)
     O1004 Cleo 4 Mar EUR  L6 BTL-1L 2 × €14.00 = €28.00 × 1.08 = $30.24
   GMV 3 Mar $115.00 (net $70.00) · 4 Mar $48.24 · joined to shipments: $170.00.
   Repeat rate Mar 1–7: Ada 2 orders, Ben 1, Cleo 1 → 1 of 3; by lines 2 of 3.

   Views: 'prompt', 'entities', 'oltp', 'star', 'gmv', 'repeat', 'flash',
   'market', 'drill', 'recap'. Unknown → recap. */

import { tableCard, connector, chip, band, caption, assemble, VW } from '../engine/schema2d.js';
import { grid, sqlCard } from './sql-window-patterns-scene.js';

const SLUG = 'case-ecommerce-orders';

/* a vertical connector between two stacked cards (top card's bottom edge →
   lower card's top edge), same look and markers as schema2d's connector */
function vconn(x, y1, y2, o = {}) {
  const dy = Math.max(16, (y2 - y1) * 0.5);
  const d = `M${x} ${y1} C${x} ${y1 + dy} ${x} ${y2 - dy} ${x} ${y2}`;
  const markers = `${o.from ? `marker-start="url(#sc-${o.from})"` : ''} ${o.to ? `marker-end="url(#sc-${o.to})"` : ''}`;
  return `<path class="sc-conn sc-drawn" d="${d}" ${markers} style="animation-delay:${o.delay || 0}s"/>`;
}

export function renderCaseEcommerceOrdersScene(snap) {
  const view = snap.view || 'recap';
  let body = '';
  const done = (aria) => assemble({ slug: SLUG, aria, body, note: snap.note });

  /* ── prompt: the question and the clarifying round ───────────────────── */
  if (view === 'prompt') {
    body += band(30, 22, 980, 92, 'the prompt', { sub: '“Design the data model for an online store like Amazon or Shopify. Then write SQL for daily GMV and net revenue.”', delay: 0 });
    const g = grid(59, 134, { name: 'clarify first', icon: 'search', tone: 'accent', delay: 0.3,
      cols: [{ h: 'you ask', w: 330 }, { h: 'we agree', w: 570 }],
      rows: [
        { c: ['Scale?', '2 M orders a day, 5× peaks on sale days'], key: 'q-scale' },
        { c: ['Who sells?', 'first-party only, for now'], key: 'q-sellers' },
        { c: ['Which decisions?', 'finance: GMV, net revenue · growth: repeat rate'], key: 'q-decisions' },
        { c: ['Currencies?', 'many; report USD at the rate on the order date'], key: 'q-currency' },
        { c: ['Freshness?', 'checkout real-time · dashboards hourly'], key: 'q-fresh' },
        { c: ['Returns?', 'per line, and refunds can come weeks later'], key: 'q-returns' },
      ] });
    body += g.svg;
    body += chip(290, 440, 'GMV = Σ qty × unit price paid', { icon: 'scale', iconVar: '--accent', w: 400, delay: 1.0 });
    body += chip(750, 440, 'excludes tax and shipping, before refunds', { icon: 'sliders', iconVar: '--amber', w: 400, delay: 1.1 });
    body += caption(VW / 2, 545, 'Five minutes of questions fix the scale, the sellers, the currencies and what “revenue” means before anything is drawn.', { delay: 1.3 });
    return done('The interview prompt and the clarifying questions with agreed assumptions');
  }

  /* ── entities: nouns, cardinality, access patterns ───────────────────── */
  if (view === 'entities') {
    const W = 220;
    const cu = tableCard(40, 40, { name: 'customers', icon: 'app', tone: 'slate', w: W, delay: 0, cols: [{ name: 'Ada · Ben · Cleo' }] });
    const pr = tableCard(40, 200, { name: 'products', icon: 'folder', tone: 'slate', w: W, delay: 0.1, cols: [{ name: 'Trail Tee' }] });
    const sk = tableCard(40, 360, { name: 'skus', icon: 'grid', tone: 'violet', w: W, delay: 0.2, cols: [{ name: 'TEE-RED-M · $20' }] });
    const or = tableCard(410, 40, { name: 'orders', icon: 'scroll', tone: 'accent', w: W, delay: 0.3, cols: [{ name: 'O1001 · Ada · 3 Mar' }] });
    const ol = tableCard(410, 200, { name: 'order_lines', icon: 'listOrdered', tone: 'accent', w: W, delay: 0.4, cols: [{ name: 'L1 · 2 × $20.00' }] });
    const rf = tableCard(410, 360, { name: 'refunds', icon: 'replay', tone: 'rose', w: W, delay: 0.5, cols: [{ name: 'R1 · L3 · $45.00' }] });
    const pa = tableCard(790, 40, { name: 'payments', icon: 'bolt', tone: 'green', w: W, delay: 0.6, cols: [{ name: 'P1 · $55.00' }] });
    const sh = tableCard(790, 200, { name: 'shipments', icon: 'download', tone: 'amber', w: W, delay: 0.7, cols: [{ name: 'S1, S2 for O1001' }] });
    body += cu.svg + pr.svg + sk.svg + or.svg + ol.svg + rf.svg + pa.svg + sh.svg;
    body += connector({ x: cu.right, y: cu.rowCy(0), side: 'right' }, { x: or.left, y: or.rowCy(0), side: 'left' }, { from: 'one', to: 'many', delay: 0.9 }).svg;
    body += connector({ x: or.right, y: or.headCy, side: 'right' }, { x: pa.left, y: pa.headCy, side: 'left' }, { from: 'one', to: 'many', delay: 1.0 }).svg;
    body += connector({ x: or.right, y: or.rowCy(0), side: 'right' }, { x: sh.left, y: sh.headCy, side: 'left' }, { from: 'one', to: 'many', delay: 1.05 }).svg;
    body += vconn(or.cx, or.bottom, ol.top, { from: 'one', to: 'many', delay: 1.1 });
    body += vconn(ol.cx, ol.bottom, rf.top, { from: 'one', to: 'many', delay: 1.15 });
    body += vconn(pr.cx, pr.bottom, sk.top, { from: 'one', to: 'many', delay: 1.2 });
    body += connector({ x: sk.right, y: sk.rowCy(0), side: 'right' }, { x: ol.left, y: ol.rowCy(0), side: 'left' }, { from: 'one', to: 'many', delay: 1.25 }).svg;
    body += connector({ x: ol.right, y: ol.rowCy(0), side: 'right' }, { x: sh.left, y: sh.rowCy(0), side: 'left' }, { from: 'many', to: 'many', label: 'N : M', delay: 1.3 }).svg;
    body += chip(280, 470, 'write · place order: lines + payment, one transaction', { icon: 'bolt', iconVar: '--amber', w: 440, delay: 1.5 });
    body += chip(760, 470, 'read · order page by order_id', { icon: 'search', iconVar: '--accent', w: 440, delay: 1.6 });
    body += chip(280, 512, 'read · a customer’s orders, newest first', { icon: 'search', iconVar: '--accent', w: 440, delay: 1.7 });
    body += chip(760, 512, 'analytics · GMV and net revenue by day', { icon: 'gauge', iconVar: '--violet', w: 440, delay: 1.8 });
    body += caption(VW / 2, 565, 'An order has many lines, payments and shipments; a shipment can carry lines from one order in any split.', { delay: 2.0 });
    return done('The core e-commerce entities with cardinalities and the access patterns');
  }

  /* ── oltp: the transactional tables ──────────────────────────────────── */
  if (view === 'oltp') {
    const or = tableCard(30, 40, { name: 'orders', icon: 'scroll', tone: 'accent', w: 300, delay: 0,
      cols: [
        { name: 'order_id', type: 'bigint', key: true },
        { name: 'customer_id', type: 'bigint', fk: true },
        { name: 'status', type: 'text', hot: true },
        { name: 'currency', type: 'char(3)' },
        { name: 'fx_to_usd', type: 'numeric' },
        { name: 'placed_at', type: 'timestamptz' },
      ] });
    const ol = tableCard(370, 40, { name: 'order_lines', icon: 'listOrdered', tone: 'accent', w: 310, delay: 0.2,
      cols: [
        { name: 'order_id', type: 'bigint', key: true },
        { name: 'line_no', type: 'smallint', key: true },
        { name: 'sku_id', type: 'text', fk: true },
        { name: 'qty', type: 'int' },
        { name: 'unit_price_minor', type: 'bigint', hot: true },
      ] });
    const sk = tableCard(720, 40, { name: 'skus', icon: 'grid', tone: 'violet', w: 290, delay: 0.4,
      cols: [
        { name: 'sku_id', type: 'text', key: true },
        { name: 'product_id', type: 'bigint', fk: true },
        { name: 'list_price_minor', type: 'bigint' },
        { name: 'on_hand', type: 'int' },
      ] });
    const si = tableCard(720, 250, { name: 'shipment_items', icon: 'download', tone: 'amber', w: 290, delay: 0.6,
      cols: [
        { name: 'shipment_id', type: 'bigint', key: true },
        { name: 'order_id, line_no', type: 'fk', fk: true },
        { name: 'qty', type: 'int' },
      ] });
    body += or.svg + ol.svg + sk.svg + si.svg;
    body += connector({ x: or.right, y: or.rowCy(0), side: 'right' }, { x: ol.left, y: ol.rowCy(0), side: 'left' }, { from: 'one', to: 'many', delay: 0.8 }).svg;
    body += connector({ x: sk.left, y: sk.rowCy(0), side: 'left' }, { x: ol.right, y: ol.rowCy(2), side: 'right' }, { from: 'one', to: 'many', delay: 0.9 }).svg;
    body += connector({ x: ol.right, y: ol.rowCy(1), side: 'right' }, { x: si.left, y: si.rowCy(1), side: 'left' }, { from: 'one', to: 'many', delay: 1.0 }).svg;
    body += chip(330, 312, 'unit_price_minor copied at checkout, never looked up', { icon: 'lock', iconVar: '--accent', w: 480, delay: 1.2 });
    body += chip(330, 356, 'status: placed → paid → shipped → delivered | cancelled', { icon: 'listOrdered', iconVar: '--amber', w: 480, delay: 1.3 });
    body += chip(330, 400, 'PK (order_id, line_no) · CHECK (qty > 0)', { icon: 'key', iconVar: '--amber', w: 480, delay: 1.4 });
    body += chip(330, 444, 'INDEX orders (customer_id, placed_at DESC)', { icon: 'search', iconVar: '--violet', w: 480, delay: 1.5 });
    body += chip(865, 430, 'O1003 paid $18.00 · list now $20.00', { icon: 'alert', iconVar: '--red', w: 300, delay: 1.6 });
    body += caption(VW / 2, 545, 'The line keeps the price that was paid. The SKU’s list price can change tomorrow without rewriting history.', { delay: 1.8 });
    return done('The OLTP tables orders, order_lines, skus and shipment_items');
  }

  /* ── star: order-line facts, refunds and dimensions ──────────────────── */
  if (view === 'star') {
    const dd = tableCard(30, 40, { name: 'dim_date', icon: 'clock', tone: 'slate', w: 290, delay: 0,
      cols: [
        { name: 'date', type: 'date', key: true },
        { name: 'iso_week', type: 'int' },
        { name: 'month', type: 'int' },
        { name: 'is_holiday', type: 'bool' },
      ] });
    const dc = tableCard(30, 270, { name: 'dim_customer', icon: 'app', tone: 'slate', w: 290, delay: 0.1,
      cols: [
        { name: 'customer_key', type: 'bigint', key: true },
        { name: 'customer_id', type: 'bigint' },
        { name: 'country', type: 'text' },
        { name: 'first_order_date', type: 'date' },
      ] });
    const f = tableCard(370, 40, { name: 'fct_order_lines', icon: 'listOrdered', tone: 'accent', w: 300, delay: 0.3,
      cols: [
        { name: 'order_date', type: 'date', fk: true },
        { name: 'order_id', type: 'bigint' },
        { name: 'line_no', type: 'smallint' },
        { name: 'customer_key', type: 'bigint', fk: true },
        { name: 'product_key', type: 'bigint', fk: true },
        { name: 'qty', type: 'int' },
        { name: 'gross_usd', type: 'numeric', hot: true },
      ] });
    const dp = tableCard(720, 40, { name: 'dim_product', icon: 'folder', tone: 'violet', w: 290, delay: 0.5,
      cols: [
        { name: 'product_key', type: 'bigint', key: true },
        { name: 'sku_id', type: 'text' },
        { name: 'category', type: 'text' },
        { name: 'valid_from', type: 'date' },
        { name: 'valid_to', type: 'date' },
      ] });
    const rf = tableCard(720, 290, { name: 'fct_refunds', icon: 'replay', tone: 'rose', w: 290, delay: 0.7,
      cols: [
        { name: 'refund_date', type: 'date', fk: true },
        { name: 'order_id', type: 'bigint' },
        { name: 'line_no', type: 'smallint' },
        { name: 'refund_usd', type: 'numeric', hot: true },
      ] });
    body += dd.svg + dc.svg + f.svg + dp.svg + rf.svg;
    body += connector({ x: dd.right, y: dd.rowCy(0), side: 'right' }, { x: f.left, y: f.rowCy(0), side: 'left' }, { from: 'one', to: 'many', delay: 0.9 }).svg;
    body += connector({ x: dc.right, y: dc.rowCy(0), side: 'right' }, { x: f.left, y: f.rowCy(3), side: 'left' }, { from: 'one', to: 'many', delay: 1.0 }).svg;
    body += connector({ x: dp.left, y: dp.rowCy(0), side: 'left' }, { x: f.right, y: f.rowCy(4), side: 'right' }, { from: 'one', to: 'many', delay: 1.1 }).svg;
    body += connector({ x: f.right, y: f.rowCy(6), side: 'right' }, { x: rf.left, y: rf.rowCy(0), side: 'left' }, { delay: 1.2 }).svg;
    body += chip(520, 345, 'grain: one row per order line', { icon: 'target', iconVar: '--accent', w: 320, delay: 1.3 });
    body += chip(520, 390, 'transaction facts, append-only', { icon: 'scroll', iconVar: '--accent', w: 320, delay: 1.4 });
    body += chip(520, 435, 'partition by order_date', { icon: 'layers', iconVar: '--violet', w: 320, delay: 1.5 });
    body += chip(520, 480, 'cluster by customer_key', { icon: 'grid', iconVar: '--violet', w: 320, delay: 1.6 });
    body += chip(175, 480, 'dim_product: SCD2 on category', { icon: 'layers', iconVar: '--amber', w: 290, delay: 1.7 });
    body += chip(865, 495, 'refunds: own date, own grain', { icon: 'replay', iconVar: '--red', w: 290, delay: 1.8 });
    body += caption(VW / 2, 555, 'Sales and refunds are two transaction facts that share the conformed dimensions and join on (order_id, line_no).', { delay: 2.0 });
    return done('A star schema: fct_order_lines and fct_refunds with date, customer and product dimensions');
  }

  /* ── gmv: daily GMV and net revenue, and the shipments trap ──────────── */
  if (view === 'gmv') {
    body += sqlCard(30, 40, { name: 'daily GMV and net', w: 470, delay: 0, lines: [
      'SELECT f.order_date,',
      '  SUM(f.gross_usd) AS gmv,',
      '  SUM(f.gross_usd',
      '    - COALESCE(r.refund_usd, 0)) AS net',
      'FROM fct_order_lines f',
      'LEFT JOIN (',
      '  SELECT order_id, line_no,',
      '    SUM(refund_usd) AS refund_usd',
      '  FROM fct_refunds',
      '  GROUP BY order_id, line_no) r',
      '  USING (order_id, line_no)',
      'GROUP BY f.order_date',
      'ORDER BY f.order_date;',
    ] }).svg;
    body += grid(560, 40, { name: 'result', icon: 'grid', tone: 'green', delay: 0.6,
      cols: [{ h: 'order_date', w: 150 }, { h: 'gmv', w: 130, end: true }, { h: 'net', w: 130, end: true }],
      rows: [
        { c: ['2026-03-03', { t: '115.00', key: 'gmv-03' }, { t: '70.00', key: 'net-03' }], key: 'r-03' },
        { c: ['2026-03-04', { t: '48.24', key: 'gmv-04' }, { t: '48.24', key: 'net-04' }], key: 'r-04' },
      ] }).svg;
    body += grid(560, 210, { name: 'joined to shipments', icon: 'alert', tone: 'rose', delay: 0.9,
      cols: [{ h: 'order', w: 120 }, { h: 'shipment', w: 140 }, { h: 'total', w: 150, end: true }],
      rows: [
        { c: ['O1001', 'S1', '55.00'], key: 'j-s1' },
        { c: ['O1001', 'S2', '55.00'], key: 'j-s2', hot: true },
        { c: ['O1002', 'S3', '60.00'], key: 'j-s3' },
        { c: ['Σ 3 Mar', '', { t: '170.00', key: 'j-sum' }], key: 'j-tot', sep: true, em: [2] },
      ] }).svg;
    body += chip(785, 450, 'aggregate at the line grain, then join', { icon: 'check', iconVar: '--green', w: 400, delay: 1.2 });
    body += chip(785, 494, 'O1004: €28.00 × 1.08 = $30.24', { icon: 'globe', iconVar: '--amber', w: 400, delay: 1.3 });
    body += caption(VW / 2, 555, 'Refunds are pre-summed to the line so a line refunded twice is still counted once. Joining shipments repeats O1001.', { delay: 1.5 });
    return done('The daily GMV and net revenue query with its result, and the shipments double count');
  }

  /* ── repeat: repeat-purchase rate ────────────────────────────────────── */
  if (view === 'repeat') {
    body += sqlCard(30, 40, { name: 'repeat-purchase rate', w: 470, delay: 0, lines: [
      'WITH per_cust AS (',
      '  SELECT customer_key,',
      '    COUNT(DISTINCT order_id) AS orders',
      '  FROM fct_order_lines',
      "  WHERE order_date BETWEEN '2026-03-01'",
      "                       AND '2026-03-07'",
      '  GROUP BY customer_key',
      ')',
      'SELECT AVG(CASE WHEN orders >= 2',
      '      THEN 1.0 ELSE 0 END) AS repeat_rate',
      'FROM per_cust;',
    ] }).svg;
    body += grid(560, 40, { name: 'per_cust', icon: 'app', tone: 'accent', delay: 0.6,
      cols: [{ h: 'customer', w: 120 }, { h: 'lines', w: 80, end: true }, { h: 'orders', w: 90, end: true }, { h: 'repeat?', w: 110, end: true }],
      rows: [
        { c: ['Ada', '3', { t: '2', key: 'o-ada' }, { t: 'yes', key: 'rep-ada' }], key: 'pc-ada' },
        { c: ['Ben', { t: '2', key: 'l-ben' }, '1', { t: 'no', key: 'rep-ben' }], key: 'pc-ben' },
        { c: ['Cleo', '1', '1', { t: 'no', key: 'rep-cleo' }], key: 'pc-cleo' },
      ] }).svg;
    body += chip(770, 250, 'repeat rate = 1 of 3 = 33.3%', { icon: 'check', iconVar: '--green', w: 420, delay: 1.0 });
    body += chip(770, 300, 'COUNT(*) counts lines: Ben has 2 → 66.7%', { icon: 'alert', iconVar: '--red', w: 420, delay: 1.1 });
    body += chip(770, 350, 'SCD2 customer? group by the durable customer_id', { icon: 'key', iconVar: '--amber', w: 420, delay: 1.2 });
    body += chip(770, 400, 'say it: do fully refunded orders count?', { icon: 'sliders', iconVar: '--violet', w: 420, delay: 1.3 });
    body += caption(VW / 2, 545, 'Count orders, not lines, per customer, then average a 0/1 flag. Ada ordered twice; Ben and Cleo once.', { delay: 1.5 });
    return done('The repeat-purchase rate query with per-customer order counts');
  }

  /* ── flash: one hot inventory row vs bucketed stock ──────────────────── */
  if (view === 'flash') {
    body += band(30, 26, 470, 330, 'one hot row', { sub: 'every checkout waits for the same row lock', delay: 0 });
    body += band(540, 26, 470, 330, 'stock in buckets', { sub: '20 rows × 500 units, pick one at random', delay: 0.1 });
    body += tableCard(60, 96, { name: 'skus', icon: 'grid', tone: 'rose', w: 410, delay: 0.3,
      cols: [{ name: 'TEE-RED-M', type: 'on_hand 10,000', hot: true }] }).svg;
    body += chip(265, 214, 'UPDATE skus SET on_hand = on_hand − 1', { icon: 'bolt', iconVar: '--amber', w: 410, delay: 0.5 });
    body += chip(265, 256, 'WHERE sku_id = … AND on_hand >= 1', { icon: 'lock', iconVar: '--amber', w: 410, delay: 0.6 });
    body += chip(265, 314, '5 ms per lock → at most 200 a second', { icon: 'alert', iconVar: '--red', w: 410, delay: 0.7 });
    body += tableCard(570, 96, { name: 'sku_stock', icon: 'layers', tone: 'green', w: 410, delay: 0.5,
      cols: [
        { name: 'TEE-RED-M · bucket 0', type: '500' },
        { name: 'TEE-RED-M · bucket 1', type: '500' },
        { name: 'TEE-RED-M · bucket 2', type: '500' },
        { name: '… bucket 19', type: '500' },
      ] }).svg;
    body += chip(775, 314, '20 buckets → up to 4,000 a second', { icon: 'check', iconVar: '--green', w: 410, delay: 0.9 });
    body += chip(VW / 2, 400, 'empty bucket? try the next one · stock = SUM over buckets', { icon: 'replay', iconVar: '--accent', w: 560, delay: 1.1 });
    body += chip(VW / 2, 444, 'or reserve in memory (Redis DECR) and write orders behind it', { icon: 'zap', iconVar: '--violet', w: 560, delay: 1.2 });
    body += chip(VW / 2, 488, 'the warehouse model does not change: one fact row per line', { icon: 'listOrdered', iconVar: '--ink-2', w: 560, delay: 1.3 });
    body += caption(VW / 2, 550, 'Flash sale: 10,000 tees, 3,000 checkouts a second. One row sells 200 a second; twenty rows sell all 3,000.', { delay: 1.5 });
    return done('A flash sale: one hot inventory row versus stock split into buckets');
  }

  /* ── market: third-party sellers split an order ──────────────────────── */
  if (view === 'market') {
    const se = tableCard(40, 40, { name: 'sellers', icon: 'home', tone: 'violet', w: 280, delay: 0,
      cols: [
        { name: 'seller_id', type: 'bigint', key: true },
        { name: 'name', type: 'text' },
        { name: 'take_rate', type: 'numeric' },
      ] });
    const so = tableCard(380, 40, { name: 'seller_orders', icon: 'scroll', tone: 'violet', w: 300, delay: 0.2,
      cols: [
        { name: 'seller_order_id', type: 'bigint', key: true },
        { name: 'order_id', type: 'bigint', fk: true },
        { name: 'seller_id', type: 'bigint', fk: true },
        { name: 'status', type: 'text' },
      ] });
    const ol = tableCard(740, 40, { name: 'order_lines', icon: 'listOrdered', tone: 'accent', w: 270, delay: 0.4,
      cols: [
        { name: 'order_id', type: 'bigint', key: true },
        { name: 'line_no', type: 'smallint', key: true },
        { name: 'seller_order_id', type: 'bigint', fk: true, hot: true },
        { name: 'unit_price_minor', type: 'bigint' },
      ] });
    body += se.svg + so.svg + ol.svg;
    body += connector({ x: se.right, y: se.rowCy(0), side: 'right' }, { x: so.left, y: so.rowCy(2), side: 'left' }, { from: 'one', to: 'many', delay: 0.7 }).svg;
    body += connector({ x: so.right, y: so.rowCy(0), side: 'right' }, { x: ol.left, y: ol.rowCy(2), side: 'left' }, { from: 'one', to: 'many', delay: 0.8 }).svg;
    body += grid(40, 260, { name: 'O1001, split by seller', icon: 'split', tone: 'accent', delay: 1.0,
      cols: [{ h: 'seller order', w: 120 }, { h: 'seller', w: 120 }, { h: 'lines', w: 120 }, { h: 'GMV', w: 90, end: true }, { h: 'ours', w: 90, end: true }],
      rows: [
        { c: ['SO-1', 'NorthPeak', 'L1 · 2 tees', '40.00', { t: '6.00', key: 'ours-1' }], key: 'so-1' },
        { c: ['SO-2', 'first party', 'L2 · bottle', '15.00', { t: '15.00', key: 'ours-2' }], key: 'so-2' },
        { c: ['O1001', '', '', { t: '55.00', key: 'gmv-tot' }, { t: '21.00', key: 'ours-tot' }], key: 'so-tot', sep: true, em: [3, 4] },
      ] }).svg;
    body += chip(840, 300, 'GMV $55.00: what the buyer paid', { icon: 'scale', iconVar: '--accent', w: 330, delay: 1.3 });
    body += chip(840, 345, 'our revenue $21.00 = $15 + 15% × $40', { icon: 'gauge', iconVar: '--green', w: 330, delay: 1.4 });
    body += chip(840, 390, 'each seller ships and refunds its part', { icon: 'download', iconVar: '--amber', w: 330, delay: 1.5 });
    body += chip(840, 435, 'facts gain seller_key and take_rate', { icon: 'listOrdered', iconVar: '--violet', w: 330, delay: 1.6 });
    body += caption(VW / 2, 545, 'A marketplace inserts the seller order between the order and its lines. GMV and our revenue stop being the same number.', { delay: 1.8 });
    return done('Marketplace change: sellers and seller orders split one customer order');
  }

  /* ── drill: the follow-up round (quiz step) ──────────────────────────── */
  if (view === 'drill') {
    body += band(30, 26, 980, 92, 'follow-up round', { sub: 'the interviewer pushes on the model you drew', delay: 0 });
    const probes = [
      ['one of the two tees in L1 comes back', 'replay', '--red'],
      ['GMV in EUR as well as USD: which rate?', 'globe', '--amber'],
      ['why not compute GMV from payments?', 'bolt', '--green'],
      ['last week’s net revenue moved: a bug?', 'alert', '--violet'],
    ];
    probes.forEach(([t, ic, v], i) => {
      body += chip(VW / 2, 170 + i * 56, t, { icon: ic, iconVar: v, w: 520, delay: 0.3 + i * 0.12 });
    });
    body += caption(VW / 2, 460, 'Each answer points back at a table you drew: the line grain, the stored rate, the refund facts.', { delay: 1.0 });
    return done('Interviewer follow-up questions on the e-commerce model');
  }

  /* ── recap: rubric ───────────────────────────────────────────────────── */
  body += band(30, 26, 475, 300, 'strong answer', { sub: 'what the interviewer writes down', delay: 0 });
  body += band(535, 26, 475, 300, 'weak answer', { sub: 'what costs the round', delay: 0.1 });
  const good = ['asks what “revenue” means first', 'order-line grain, price stored on the line', 'refunds as their own facts', 'names the double-count and the fix'];
  const bad = ['jumps to tables without questions', 'orders table with a total, no lines', 'GMV joined through shipments', 'sums EUR and USD together'];
  good.forEach((t, i) => { body += chip(267, 120 + i * 50, t, { icon: 'check', iconVar: '--green', w: 420, delay: 0.3 + i * 0.1 }); });
  bad.forEach((t, i) => { body += chip(772, 120 + i * 50, t, { icon: 'alert', iconVar: '--red', w: 420, delay: 0.4 + i * 0.1 }); });
  body += chip(VW / 2, 380, '3 Mar: GMV $115.00 · net $70.00 · repeat rate 33.3%', { icon: 'scale', iconVar: '--accent', w: 520, delay: 1.0 });
  body += chip(VW / 2, 425, 'flash sale: split the hot row · marketplace: add seller orders', { icon: 'layers', iconVar: '--violet', w: 520, delay: 1.1 });
  body += caption(VW / 2, 520, 'Grain first, prices captured, refunds separate, currencies converted once: the rest is SQL.', { delay: 1.3 });
  return done('Rubric: strong and weak signals for the e-commerce case');
}
