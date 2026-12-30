/* dimension-tables-scene.js — the "Dimension Tables" scene, on the flat schema
   CANVAS (engine/schema2d.js). The hero is a wide, denormalized dimension card
   keyed by a surrogate, plus the star join from a lean fact to that dimension
   and a date-hierarchy drill.

   Input: a view-snapshot { view, note }.
   Output: { svg, layer, rail, flows, note } (shell contract).

   Views: 'anatomy', 'attributes', 'surrogate', 'unknown', 'inferred',
   'hierarchy', 'outrigger', 'slice', 'recap'.
   Any unknown view falls through to the 'recap' path. */

import { tableCard, connector, chip, band, caption, assemble, VW } from '../engine/schema2d.js';

const DIM_CUSTOMER = [
  { name: 'customer_key', type: 'int', key: true },
  { name: 'customer_id', type: 'text' },
  { name: 'full_name', type: 'text' },
  { name: 'city', type: 'text' },
  { name: 'state', type: 'text' },
  { name: 'country', type: 'text' },
  { name: 'segment', type: 'text' },
];
const DIM_PRODUCT = [
  { name: 'product_key', type: 'int', key: true },
  { name: 'sku', type: 'text' },
  { name: 'product_name', type: 'text' },
  { name: 'brand', type: 'text' },
  { name: 'category', type: 'text' },
  { name: 'department', type: 'text' },
];
const DIM_DATE = [
  { name: 'date_key', type: 'int', key: true },
  { name: 'full_date', type: 'date' },
  { name: 'month', type: 'text' },
  { name: 'quarter', type: 'text' },
  { name: 'year', type: 'int' },
  { name: 'fiscal_quarter', type: 'text' },
  { name: 'fiscal_year', type: 'int' },
  { name: 'is_holiday', type: 'bool' },
  { name: 'day_of_week', type: 'text' },
];
const FACT_SALES = [
  { name: 'sale_id', type: 'bigint', key: true },
  { name: 'customer_key', type: 'int', fk: true },
  { name: 'product_key', type: 'int', fk: true },
  { name: 'quantity', type: 'int' },
  { name: 'net_amount', type: 'decimal' },
];

/* give a card row a data-key so beats can address it as '#key' even after a
   relabel changes the row's text */
function keyRow(svg, rowText, key) {
  const at = svg.indexOf(`>${rowText}</text>`);
  if (at < 0) return svg;
  const g = svg.lastIndexOf('<g class="sc-row"', at);
  return g < 0 ? svg : `${svg.slice(0, g)}<g data-key="${key}" class="sc-row"${svg.slice(g + '<g class="sc-row"'.length)}`;
}

export function renderDimensionTablesScene(snap, opts = {}) {
  const view = snap.view || 'recap';
  let body = '';

  /* ── single wide-dimension views: anatomy / attributes / surrogate ───────── */
  if (view === 'anatomy' || view === 'attributes' || view === 'surrogate') {
    const isProduct = view === 'attributes';
    const base = isProduct ? DIM_PRODUCT : DIM_CUSTOMER;
    const name = isProduct ? 'dim_product' : 'dim_customer';
    const cols = base.map((c, i) => ({
      ...c,
      hot: (view === 'attributes' && i >= 3) || (view === 'surrogate' && i === 0),
    }));
    const w = 300, x = 300, y = 120;
    const card = tableCard(x, y, { name, icon: 'folder', tone: 'green', cols, w });
    body += card.svg;

    if (view === 'anatomy') {
      body += chip(card.cx, y - 30, 'dimension — the who / what / where', { icon: 'folder', iconVar: '--green', w: 300, delay: 0.5 });
      body += caption(card.cx, card.bottom + 38, 'Few rows, many descriptive attributes — the context every fact borrows.', { delay: 0.85 });
    } else if (view === 'attributes') {
      body += chip(card.right + 128, card.rowCy(4), 'wide & denormalized', { icon: 'layers', iconVar: '--green', w: 210, delay: 0.7 });
      body += connector(
        { x: card.right, y: card.rowCy(4), side: 'right' },
        { x: card.right + 18, y: card.rowCy(4), side: 'left' },
        { delay: 0.6, ghost: true }).svg;
      body += caption(card.cx, card.bottom + 38, 'brand → category → department flattened in — no join to read a label.', { delay: 0.9 });
    } else {
      body += chip(card.right + 132, card.rowCy(0), 'surrogate PK — warehouse-minted', { icon: 'key', iconVar: '--amber', w: 290, delay: 0.6 });
      body += chip(card.right + 132, card.rowCy(1), 'natural key — just an attribute', { icon: 'merge', iconVar: '--accent', w: 270, delay: 0.8 });
      body += connector({ x: card.right, y: card.rowCy(0), side: 'right' }, { x: card.right + 18, y: card.rowCy(0), side: 'left' }, { delay: 0.5, ghost: true }).svg;
      body += connector({ x: card.right, y: card.rowCy(1), side: 'right' }, { x: card.right + 18, y: card.rowCy(1), side: 'left' }, { delay: 0.7, ghost: true }).svg;
      body += caption(card.cx, card.bottom + 38, 'Facts point at customer_key — source renumbering never reaches them.', { delay: 1.0 });
    }
    return assemble({ slug: 'dimension-tables', aria: 'A wide dimension table keyed by a surrogate', body, note: snap.note });
  }

  /* ── unknown: −1 / −2 member rows keep fact FKs NOT NULL ─────────────────── */
  if (view === 'unknown') {
    const fact = tableCard(80, 190, { name: 'fact_sales', icon: 'database', tone: 'accent', w: 300,
      cols: [
        { name: 'sale_id', type: 'bigint', key: true },
        { name: 'customer_key', type: 'int NOT NULL', fk: true, hot: true },
        { name: 'promo_key', type: 'int NOT NULL', fk: true },
        { name: 'net_amount', type: 'decimal' },
      ] });
    const dim = tableCard(600, 170, { name: 'dim_customer', icon: 'folder', tone: 'green', w: 370, delay: 0.3,
      cols: [
        { name: 'customer_key = 101', type: 'Ada Lovelace' },
        { name: 'customer_key = -1', type: 'Unknown', hot: true },
        { name: 'customer_key = -2', type: 'Not applicable', hot: true },
      ] });
    body += fact.svg + dim.svg;
    body += connector({ x: fact.right, y: fact.rowCy(1), side: 'right' }, { x: dim.left, y: dim.rowCy(1), side: 'left' }, { from: 'many', to: 'one', delay: 0.8 }).svg;
    body += chip(fact.cx, fact.top - 30, 'every FK NOT NULL', { icon: 'check', iconVar: '--green', w: 196, delay: 0.6 });
    body += chip(fact.cx, fact.bottom + 36, 'NULL key → row lost in JOIN', { icon: 'alert', iconVar: '--red', w: 250, delay: 0.9 });
    body += caption(VW / 2, 500, 'A sale with no known customer points at −1 "Unknown", so it survives every join and totals reconcile.', { delay: 1.2 });
    return assemble({ slug: 'dimension-tables', aria: 'Unknown and not-applicable dimension member rows', body, note: snap.note });
  }

  /* ── inferred: a late-arriving dimension gets a placeholder row ──────────── */
  if (view === 'inferred') {
    const stg = tableCard(60, 220, { name: 'stg_sale', icon: 'download', tone: 'amber', w: 260,
      cols: [
        { name: 'customer_id = C-981', type: 'text', hot: true },
        { name: 'sale_date = 2024-07-05', type: 'date' },
        { name: 'amount = 80.00', type: 'dec' },
      ] });
    const dim = tableCard(560, 160, { name: 'dim_customer', icon: 'folder', tone: 'amber', w: 390, delay: 0.3,
      cols: [
        { name: 'customer_key = 2001', type: 'int', key: true },
        { name: 'customer_id = C-981', type: 'text' },
        { name: 'full_name = (inferred)', type: 'text' },
        { name: 'segment = (inferred)', type: 'text' },
        { name: 'is_inferred = true', type: 'bool', hot: true },
      ] });
    let dsvg = keyRow(dim.svg, 'full_name = (inferred)', 'inf-name');
    dsvg = keyRow(dsvg, 'segment = (inferred)', 'inf-seg');
    dsvg = keyRow(dsvg, 'is_inferred = true', 'inf-flag');
    body += stg.svg + dsvg;
    body += connector({ x: stg.right, y: stg.rowCy(0), side: 'right' }, { x: dim.left, y: dim.rowCy(1), side: 'left' }, { label: 'insert inferred row', delay: 0.8 }).svg;
    body += chip(stg.cx, stg.top - 30, 'not in dim_customer yet', { icon: 'alert', iconVar: '--amber', w: 230, delay: 0.5 });
    body += chip(dim.cx, dim.bottom + 40, 'CRM record arrives later', { icon: 'clock', iconVar: '--accent', w: 230, delay: 1.0 });
    body += caption(VW / 2, 520, 'Insert a placeholder keyed by the natural key, load the fact against it, overwrite it when the real row lands.', { delay: 1.3 });
    return assemble({ slug: 'dimension-tables', aria: 'An inferred dimension member for a late-arriving dimension row', body, note: snap.note });
  }

  /* ── outrigger: dimension → dimension, plus a mini-dimension ─────────────── */
  if (view === 'outrigger') {
    const fact = tableCard(50, 230, { name: 'fact_sales', icon: 'database', tone: 'accent', w: 230,
      cols: [
        { name: 'customer_key', type: 'int', fk: true },
        { name: 'profile_key', type: 'int', fk: true },
        { name: 'net_amount', type: 'decimal' },
      ] });
    const cust = tableCard(400, 60, { name: 'dim_customer', icon: 'folder', tone: 'green', w: 310, delay: 0.2,
      cols: [
        { name: 'customer_key', type: 'int', key: true },
        { name: 'customer_id', type: 'text' },
        { name: 'full_name', type: 'text' },
        { name: 'first_purchase_date_key', type: 'int', fk: true, hot: true },
      ] });
    const dd = tableCard(800, 90, { name: 'dim_date', icon: 'clock', tone: 'violet', w: 200, delay: 0.4,
      cols: [
        { name: 'date_key', type: 'int', key: true },
        { name: 'full_date', type: 'date' },
        { name: 'fiscal_year', type: 'int' },
      ] });
    const prof = tableCard(400, 320, { name: 'dim_profile', icon: 'layers', tone: 'amber', w: 310, delay: 0.5,
      cols: [
        { name: 'profile_key', type: 'int', key: true },
        { name: 'age_band', type: '35-44' },
        { name: 'income_band', type: '60-80k' },
        { name: 'credit_tier', type: 'B' },
      ] });
    body += fact.svg + cust.svg + dd.svg + prof.svg;
    body += connector({ x: fact.right, y: fact.rowCy(0), side: 'right' }, { x: cust.left, y: cust.rowCy(0), side: 'left' }, { from: 'many', to: 'one', delay: 0.7 }).svg;
    body += connector({ x: fact.right, y: fact.rowCy(1), side: 'right' }, { x: prof.left, y: prof.rowCy(0), side: 'left' }, { from: 'many', to: 'one', delay: 0.8 }).svg;
    body += connector({ x: cust.right, y: cust.rowCy(3), side: 'right' }, { x: dd.left, y: dd.rowCy(0), side: 'left' }, { from: 'many', to: 'one', delay: 0.9 }).svg;
    body += chip(dd.cx, dd.bottom + 32, 'outrigger', { icon: 'merge', iconVar: '--violet', w: 120, delay: 1.0 });
    body += chip(870, prof.rowCy(2), 'mini-dimension · ≤ 400 rows', { icon: 'layers', iconVar: '--amber', w: 246, delay: 1.1 });
    body += caption(VW / 2, 550, 'dim_customer borrows dim_date through an outrigger key; volatile bands live in the small dim_profile.', { delay: 1.3 });
    return assemble({ slug: 'dimension-tables', aria: 'An outrigger dimension and a mini-dimension', body, note: snap.note });
  }

  /* ── hierarchy view: dim_date with a drill-up chain + time-of-day dim ────── */
  if (view === 'hierarchy') {
    const w = 260, x = 90, y = 100;
    const card = tableCard(x, y, { name: 'dim_date', icon: 'clock', tone: 'violet', cols: DIM_DATE.map((c, i) => ({ ...c, hot: i >= 5 && i <= 7 })), w });
    body += card.svg;
    const levels = ['full_date', 'month', 'quarter', 'year'];
    const lx = 490, lgap = 92;
    let prev = null;
    levels.forEach((lv, i) => {
      const cy = y + 40 + i * lgap;
      const c = chip(lx, cy, lv, { icon: 'chevron', iconVar: '--violet', w: 170, delay: 0.7 + i * 0.18 });
      body += c;
      if (prev) {
        body += connector({ x: lx, y: prev + 13, side: 'right' }, { x: lx, y: cy - 13, side: 'right' }, { from: 'many', to: 'one', delay: 0.8 + i * 0.18, ghost: true }).svg;
      }
      prev = cy;
    });
    body += connector(
      { x: card.right, y: card.rowCy(1), side: 'right' },
      { x: lx - 85, y: y + 40, side: 'left' },
      { delay: 1.0, ghost: true }).svg;
    const tod = tableCard(700, 140, { name: 'dim_time_of_day', icon: 'clock', tone: 'slate', w: 280, delay: 0.6,
      cols: [
        { name: 'time_key', type: 'int', key: true },
        { name: 'hour', type: '0-23' },
        { name: 'minute', type: '0-59' },
        { name: 'day_part', type: 'text' },
      ] });
    body += tod.svg;
    body += chip(tod.cx, tod.top - 30, '1,440 rows · separate', { icon: 'layers', iconVar: '--ink-2', w: 200, delay: 1.0 });
    body += chip(tod.cx, tod.bottom + 40, 'date keys in one declared time zone', { icon: 'globe', iconVar: '--accent', w: 290, delay: 1.2 });
    body += caption(VW / 2, 560, 'Day rolls up to month, quarter, year as columns; fiscal and holiday columns ride along; time of day is its own dimension.', { delay: 1.5 });
    return assemble({ slug: 'dimension-tables', aria: 'A date dimension with its hierarchy as columns, plus a time-of-day dimension', body, note: snap.note });
  }

  /* ── slice / recap: lean fact joined to a wide dimension ─────────────────── */
  const fact = tableCard(130, 190, { name: 'fact_sales', icon: 'database', tone: 'accent', cols: FACT_SALES, w: 250 });
  const dim = tableCard(620, 150, { name: 'dim_customer', icon: 'folder', tone: 'green', cols: DIM_CUSTOMER, w: 270 });
  body += fact.svg + dim.svg;
  body += connector(
    { x: fact.right, y: fact.rowCy(1), side: 'right' },
    { x: dim.left, y: dim.rowCy(0), side: 'left' },
    { from: 'many', to: 'one', label: 'N : 1', delay: 0.8 }).svg;

  if (view === 'recap') {
    const checks = ['surrogate key', 'wide', 'few rows', 'readable'];
    const gap = 210, startX = VW / 2 - (checks.length - 1) * gap / 2;
    checks.forEach((t, i) => { body += chip(startX + i * gap, 530, t, { icon: 'check', iconVar: '--green', w: 174, delay: 1.1 + i * 0.1 }); });
    body += caption(VW / 2, 572, 'Lean fact, wide readable dimension — joined on the surrogate key.', { delay: 1.5 });
  } else {
    body += chip(dim.cx, dim.bottom + 34, 'GROUP BY segment, city…', { icon: 'sliders', iconVar: '--green', w: 250, delay: 1.1 });
    body += caption(VW / 2, 560, 'The fact supplies the SUM; dim_customer attributes supply every filter, group-by and label.', { delay: 1.4 });
  }
  return assemble({ slug: 'dimension-tables', aria: 'A lean fact joined to a wide dimension', body, note: snap.note });
}
