/* aggregate-tables-scene.js — the "Aggregate Tables" scene, on the flat schema
   CANVAS (engine/schema2d.js). The hero visual is the base fact (huge, fine grain)
   rolling up into a small aggregate fact (coarse grain), with a navigator chip that
   routes each query to the smallest table that answers it.

   Input: a view-snapshot { view, note }.
   Output: { svg, layer, rail, flows, note } (shell contract).

   Views: 'base', 'rollup', 'aggregate', 'shrunken', 'navigation', 'tradeoff',
   'distinct', 'sketch', 'recap'.
   Any unknown view falls through to the 'recap' path. */

import { tableCard, connector, chip, band, caption, assemble, VW, VH } from '../engine/schema2d.js';

/* base fact: one row per product, store, day */
const BASE = [
  { name: 'date_key', type: 'int', fk: true },
  { name: 'product_key', type: 'int', fk: true },
  { name: 'store_key', type: 'int', fk: true },
  { name: 'units', type: 'int' },
  { name: 'revenue', type: 'decimal' },
];
/* aggregate fact: one row per category, month */
const AGG = [
  { name: 'month_key', type: 'int', fk: true },
  { name: 'category_key', type: 'int', fk: true },
  { name: 'units', type: 'int' },
  { name: 'revenue', type: 'decimal' },
];

export function renderAggregateTablesScene(snap, opts = {}) {
  const view = snap.view || 'recap';
  let body = '';

  /* ── base fact alone ───────────────────────────────────────────────────── */
  if (view === 'base') {
    const card = tableCard(395, 170, { name: 'fct_sales', icon: 'database', tone: 'accent', cols: BASE, w: 250 });
    body += card.svg;
    body += chip(card.cx, card.top - 30, 'grain: product × store × day', { icon: 'grid', iconVar: '--accent', w: 280, delay: 0.5 });
    body += chip(card.right + 140, card.cy, '≈ 1.8B rows', { icon: 'layers', iconVar: '--amber', w: 170, delay: 0.8 });
    body += caption(card.cx, card.bottom + 44, 'The base fact is at the finest grain — flexible enough to answer anything, and correctly enormous.', { delay: 1.1 });
    return assemble({ slug: 'aggregate-tables', aria: 'The base fact table at its finest stored grain', body, note: snap.note });
  }

  /* ── problem: full scan of the base for a coarse query ─────────────────── */
  if (view === 'rollup') {
    const card = tableCard(130, 180, { name: 'fct_sales', icon: 'database', tone: 'rose', cols: BASE.map(c => ({ ...c, hot: true })), w: 250 });
    body += card.svg;
    const q = tableCard(680, 230, { name: 'monthly × category', icon: 'search', tone: 'slate', cols: [{ name: 'few hundred totals', ghost: true }], w: 250 });
    body += q.svg;
    body += connector(
      { x: card.right, y: card.cy, side: 'right' },
      { x: q.left, y: q.rowCy(0), side: 'left' },
      { from: 'many', to: 'one', label: 'scan 1.8B', delay: 0.8 }).svg;
    body += chip(card.cx, card.top - 30, 'FULL SCAN', { icon: 'alert', iconVar: '--red', w: 150, delay: 1.2 });
    body += caption(VW / 2, 540, 'A coarse question scans all 1.8B base rows to return a few hundred totals — on every refresh.', { delay: 1.3 });
    return assemble({ slug: 'aggregate-tables', aria: 'A coarse query scanning the entire base fact', body, note: snap.note });
  }

  /* ── shrunken: the aggregate joins dimensions at its own grain ─────────── */
  if (view === 'shrunken') {
    const month = tableCard(40, 200, { name: 'dim_month', icon: 'clock', tone: 'violet', w: 220, delay: 0.3,
      cols: [
        { name: 'month_key', type: 'int', key: true },
        { name: 'month', type: 'text' },
        { name: 'quarter', type: 'text' },
        { name: 'year', type: 'int' },
      ] });
    const agg = tableCard(395, 200, { name: 'agg_sales_month', icon: 'layers', tone: 'green', cols: AGG, w: 250, delay: 0 });
    const cat = tableCard(780, 200, { name: 'dim_category', icon: 'folder', tone: 'amber', w: 230, delay: 0.4,
      cols: [
        { name: 'category_key', type: 'int', key: true },
        { name: 'category', type: 'text' },
        { name: 'department', type: 'text' },
      ] });
    body += month.svg + agg.svg + cat.svg;
    body += connector({ x: agg.left, y: agg.rowCy(0), side: 'left' }, { x: month.right, y: month.rowCy(0), side: 'right' },
      { from: 'many', to: 'one', label: 'N : 1', delay: 0.8 }).svg;
    body += connector({ x: agg.right, y: agg.rowCy(1), side: 'right' }, { x: cat.left, y: cat.rowCy(0), side: 'left' },
      { from: 'many', to: 'one', label: 'N : 1', delay: 0.9 }).svg;
    body += chip(month.cx, month.top - 34, 'shrunken dim_date', { icon: 'layers', iconVar: '--violet', w: 200, delay: 1.0 });
    body += chip(cat.cx, cat.top - 34, 'shrunken dim_product', { icon: 'layers', iconVar: '--amber', w: 220, delay: 1.1 });
    body += chip(cat.cx, cat.bottom + 40, 'brand: not at this grain', { icon: 'alert', iconVar: '--red', w: 230, delay: 1.2 });
    body += chip(agg.cx, agg.bottom + 40, 'no product_key · no date_key', { icon: 'alert', iconVar: '--amber', w: 270, delay: 1.25 });
    body += caption(VW / 2, 530, 'The aggregate joins dimensions at its own grain: subsets of dim_date and dim_product, with the same names and values.', { delay: 1.4 });
    return assemble({ slug: 'aggregate-tables', aria: 'An aggregate fact joined to shrunken dimensions', body, note: snap.note });
  }

  /* ── distinct: daily active users do not add up to monthly ─────────────── */
  if (view === 'distinct') {
    const days = [
      ['Mon · DAU 3', ['user 1', 'user 2', 'user 3']],
      ['Tue · DAU 2', ['user 1', 'user 2']],
      ['Wed · DAU 2', ['user 1', 'user 4']],
    ];
    days.forEach(([name, users], i) => {
      const c = tableCard(50 + i * 215, 170, { name, icon: 'clock', tone: 'accent', w: 190, delay: i * 0.15,
        cols: users.map(u => ({ name: u, type: '', hot: u === 'user 1' })) });
      body += c.svg;
    });
    body += chip(860, 210, 'SUM of daily DAU = 7', { icon: 'alert', iconVar: '--red', w: 240, delay: 0.9 });
    body += chip(860, 270, 'distinct users = 4', { icon: 'check', iconVar: '--green', w: 220, delay: 1.1 });
    body += chip(VW / 2, 420, 'COUNT(DISTINCT) is not additive', { icon: 'alert', iconVar: '--amber', w: 300, delay: 1.3 });
    body += caption(VW / 2, 480, 'user 1 is active on all three days: summing daily counts counts them three times.', { delay: 1.5 });
    return assemble({ slug: 'aggregate-tables', aria: 'Daily active users summed versus distinct users over the period', body, note: snap.note });
  }

  /* ── sketch: three ways to answer MAU from stored data ─────────────────── */
  if (view === 'sketch') {
    const a = tableCard(30, 150, { name: 'daily_user_activity', icon: 'database', tone: 'accent', w: 300, delay: 0,
      cols: [
        { name: 'date_key', type: 'int', fk: true },
        { name: 'user_key', type: 'int', fk: true },
      ] });
    const b = tableCard(370, 150, { name: 'user_days_active', icon: 'app', tone: 'violet', w: 300, delay: 0.2,
      cols: [
        { name: 'user_key', type: 'int', key: true },
        { name: 'dates_active', type: 'ARRAY<DATE>' },
      ] });
    const c = tableCard(710, 150, { name: 'agg_daily_sketch', icon: 'layers', tone: 'green', w: 300, delay: 0.4,
      cols: [
        { name: 'date_key', type: 'int', fk: true },
        { name: 'users_hll', type: 'HLL sketch', hot: true },
      ] });
    body += a.svg + b.svg + c.svg;
    body += chip(a.cx, a.top - 30, 'one row per user per day', { icon: 'grid', iconVar: '--accent', w: 240, delay: 0.6 });
    body += chip(b.cx, b.top - 30, 'one row per user', { icon: 'app', iconVar: '--violet', w: 190, delay: 0.7 });
    body += chip(c.cx, c.top - 30, 'one small sketch per day', { icon: 'layers', iconVar: '--green', w: 250, delay: 0.8 });
    body += chip(a.cx, a.bottom + 36, 'exact · scans user-days', { icon: 'check', iconVar: '--accent', w: 230, delay: 1.0 });
    body += chip(b.cx, b.bottom + 36, 'exact · DAU, WAU, MAU', { icon: 'check', iconVar: '--violet', w: 230, delay: 1.1 });
    body += chip(c.cx, c.bottom + 36, 'approximate · mergeable', { icon: 'merge', iconVar: '--green', w: 240, delay: 1.2 });
    body += chip(c.cx, c.bottom + 96, 'MERGE 30 sketches → MAU', { icon: 'scale', iconVar: '--green', w: 250, delay: 1.4 });
    body += caption(VW / 2, 520, 'Store what can be combined: user-days, a per-user activity record, or a mergeable sketch. Never a bare count.', { delay: 1.6 });
    return assemble({ slug: 'aggregate-tables', aria: 'Three stored shapes that can answer monthly distinct users', body, note: snap.note });
  }

  /* ── base rolls up into the aggregate: aggregate / navigation / tradeoff / recap ── */
  const base = tableCard(110, 140, { name: 'fct_sales', icon: 'database', tone: 'accent', cols: BASE, w: 250 });
  const agg = tableCard(680, 180, { name: 'agg_sales_month', icon: 'layers', tone: 'green', cols: AGG, w: 250 });
  body += base.svg + agg.svg;
  body += chip(base.cx, base.top - 28, '1.8B rows', { icon: 'layers', iconVar: '--amber', w: 140, delay: 0.5 });
  body += chip(agg.cx, agg.top - 28, '~40K rows', { icon: 'check', iconVar: '--green', w: 140, delay: 0.7 });
  body += connector(
    { x: base.right, y: base.rowCy(3), side: 'right' },
    { x: agg.left, y: agg.rowCy(2), side: 'left' },
    { from: 'many', to: 'one', label: 'SUM rollup', delay: 0.9 }).svg;

  if (view === 'navigation' || view === 'recap') {
    body += chip(VW / 2, 470, 'aggregate navigator', { icon: 'sliders', iconVar: '--violet', w: 240, delay: 1.2 });
    body += connector(
      { x: agg.cx - 80, y: 458, side: 'left' },
      { x: agg.cx, y: agg.bottom, side: 'left' },
      { delay: 1.3, ghost: true }).svg;
    body += caption(VW / 2, 540, view === 'recap'
      ? 'The navigator picks the smallest table per query — monthly to the 40K aggregate, daily to the 1.8B base.'
      : 'Coarse queries route to the aggregate (40K), fine drill-downs fall through to the base (1.8B) — transparently.', { delay: 1.5 });
  } else if (view === 'tradeoff') {
    body += chip(VW / 2, 470, 'refresh on every base load', { icon: 'clock', iconVar: '--amber', w: 290, delay: 1.2 });
    body += caption(VW / 2, 540, 'The aggregate must be refreshed with the base — an unrefreshed aggregate is a fast wrong answer.', { delay: 1.4 });
  } else {
    // 'aggregate'
    body += caption(VW / 2, 500, 'Same facts, coarser grain — daily→monthly, product→category. The aggregate sits beside the base, not instead of it.', { delay: 1.2 });
  }
  return assemble({ slug: 'aggregate-tables', aria: 'Base fact rolling up into a small aggregate fact', body, note: snap.note });
}
