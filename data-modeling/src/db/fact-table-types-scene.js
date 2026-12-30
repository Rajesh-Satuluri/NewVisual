/* fact-table-types-scene.js — the "Transaction · Periodic · Accumulating" scene,
   on the flat schema CANVAS (engine/schema2d.js). The hero is the contrast of
   three fact-table GRAINS: a single fact card per grain (transaction / periodic /
   accumulating), then a three-band comparison of their write patterns and an
   additivity stack.

   Input: a view-snapshot { view, note }.
   Output: { svg, layer, rail, flows, note } (shell contract).

   Views: 'transaction', 'periodic', 'accumulating', 'compare', 'timespan',
   'additivity', 'late', 'reversal', 'recap'. Any unknown view falls through to the 'recap' path. */

import { tableCard, connector, chip, band, caption, assemble, VW } from '../engine/schema2d.js';

const TRANSACTION = [
  { name: 'sale_id', type: 'bigint', key: true },
  { name: 'date_key', type: 'int', fk: true },
  { name: 'product_key', type: 'int', fk: true },
  { name: 'store_key', type: 'int', fk: true },
  { name: 'quantity', type: 'int' },
  { name: 'net_amount', type: 'decimal' },
];
const PERIODIC = [
  { name: 'snapshot_date', type: 'date', key: true },
  { name: 'account_key', type: 'int', fk: true },
  { name: 'balance', type: 'decimal' },
  { name: 'interest_accrued', type: 'decimal' },
  { name: 'status', type: 'text' },
];
const ACCUMULATING = [
  { name: 'order_id', type: 'bigint', key: true },
  { name: 'order_date_key', type: 'int', fk: true },
  { name: 'ship_date_key', type: 'int', fk: true },
  { name: 'deliver_date_key', type: 'int', fk: true },
  { name: 'order_to_ship_days', type: 'int' },
  { name: 'ship_to_deliver_days', type: 'int' },
];

/* a single hero fact card, centered, with a tag chip above and a caption below */
function singleFact(name, icon, tone, cols, tag, tagVar, cap) {
  let body = '';
  const w = 300, x = VW / 2 - w / 2, y = 128;
  const card = tableCard(x, y, { name, icon, tone, cols, w });
  body += card.svg;
  body += chip(card.cx, y - 30, tag, { icon: 'grid', iconVar: tagVar, w: tag.length * 7.6 + 46, delay: 0.5 });
  body += caption(card.cx, card.bottom + 40, cap, { delay: 0.85 });
  return body;
}

export function renderFactTableTypesScene(snap, opts = {}) {
  const view = snap.view || 'recap';
  let body = '';

  if (view === 'transaction') {
    body += singleFact('fact_sales', 'database', 'accent', TRANSACTION,
      'grain: one row per event', '--accent',
      'Inserted once, never updated — the finest grain, rolls up any way a dimension allows.');
    return assemble({ slug: 'fact-table-types', aria: 'A transaction fact table at event grain', body, note: snap.note });
  }

  if (view === 'periodic') {
    const cols = PERIODIC.map((c, i) => ({ ...c, hot: i === 2 }));
    body += singleFact('fact_account_daily', 'clock', 'violet', cols,
      'grain: one row per account per day', '--violet',
      'State sampled on a clock — one dense row per entity per period, balance semi-additive across time.');
    return assemble({ slug: 'fact-table-types', aria: 'A periodic snapshot fact table', body, note: snap.note });
  }

  if (view === 'accumulating') {
    const cols = ACCUMULATING.map((c, i) => ({ ...c, hot: i >= 1 && i <= 3 }));
    const card = tableCard(90, 120, { name: 'fact_order_pipeline', icon: 'listOrdered', tone: 'green', cols, w: 310 });
    const dd = tableCard(680, 170, { name: 'dim_date', icon: 'clock', tone: 'violet', w: 250, delay: 0.3,
      cols: [
        { name: 'date_key', type: 'int', key: true },
        { name: 'full_date', type: 'date' },
        { name: 'month', type: 'text' },
        { name: 'year', type: 'int' },
      ] });
    body += card.svg + dd.svg;
    [1, 2, 3].forEach((r, k) => {
      body += connector({ x: card.right, y: card.rowCy(r), side: 'right' }, { x: dd.left, y: dd.rowCy(0), side: 'left' }, { from: 'many', to: 'one', delay: 0.7 + k * 0.12 }).svg;
    });
    body += chip(card.cx, card.top - 30, 'grain: one row per order', { icon: 'grid', iconVar: '--green', w: 220, delay: 0.5 });
    body += chip(dd.cx, dd.top - 30, 'role-playing: 3 date roles', { icon: 'layers', iconVar: '--violet', w: 236, delay: 1.0 });
    body += chip(card.cx, card.bottom + 34, 'UPDATED as it advances', { icon: 'bolt', iconVar: '--amber', w: 220, delay: 0.75 });
    body += caption(VW / 2, 470, 'Three date FKs fill in as the order ships and delivers — all three point at one dim_date, playing three roles.', { delay: 1.2 });
    return assemble({ slug: 'fact-table-types', aria: 'An accumulating snapshot fact table with role-playing date keys', body, note: snap.note });
  }

  /* ── timespan: a row per period vs a row per state ───────────────────────── */
  if (view === 'timespan') {
    const daily = tableCard(60, 150, { name: 'fact_account_daily', icon: 'clock', tone: 'slate', w: 360,
      cols: [
        { name: 'Mar 01', type: 'balance 500' },
        { name: 'Mar 02', type: 'balance 500' },
        { name: '… 7 more days', type: 'balance 500' },
        { name: 'Mar 10', type: 'balance 650', hot: true },
        { name: '… 21 more days', type: 'balance 650' },
      ] });
    const span = tableCard(500, 150, { name: 'fact_balance_span', icon: 'layers', tone: 'accent', w: 480, delay: 0.3,
      cols: [
        { name: 'balance = 500', type: '2024-03-01 → 2024-03-09' },
        { name: 'balance = 650', type: '2024-03-10 → 9999-12-31', hot: true },
      ] });
    body += daily.svg + span.svg;
    body += chip(daily.cx, daily.top - 30, '31 rows / month', { icon: 'alert', iconVar: '--amber', w: 170, delay: 0.6 });
    body += chip(span.cx, span.top - 30, '2 rows / month', { icon: 'check', iconVar: '--green', w: 160, delay: 0.8 });
    body += chip(span.cx, span.bottom + 50, 'as of 03-05 → BETWEEN', { icon: 'search', iconVar: '--accent', w: 222, delay: 1.0 });
    body += caption(VW / 2, 440, 'Account 7 in March: one row per day, or one row per state with effective_from → effective_to.', { delay: 1.2 });
    return assemble({ slug: 'fact-table-types', aria: 'A periodic snapshot beside an effective-dated timespan fact', body, note: snap.note });
  }

  /* ── late: a late-arriving fact looks up the version effective at the event ─ */
  if (view === 'late') {
    const stg = tableCard(50, 200, { name: 'stg_sale', icon: 'download', tone: 'amber', w: 280,
      cols: [
        { name: 'sale_date = 2024-06-20', type: 'date', hot: true },
        { name: 'customer_id = 42', type: 'int' },
        { name: 'loaded_on = 2024-07-05', type: 'date' },
        { name: 'amount = 80.00', type: 'dec' },
      ] });
    const v1 = tableCard(600, 36, { name: 'dim_customer · v1', icon: 'app', tone: 'accent', w: 380, delay: 0.2,
      cols: [
        { name: 'customer_sk = 1', type: 'int', key: true },
        { name: 'region = East', type: 'text', hot: true },
        { name: 'effective_from = 2019-02-01', type: 'date' },
        { name: 'effective_to = 2024-06-30', type: 'date' },
        { name: 'is_current = false', type: 'bool' },
      ] });
    const v2 = tableCard(600, 290, { name: 'dim_customer · v2', icon: 'app', tone: 'slate', w: 380, delay: 0.4,
      cols: [
        { name: 'customer_sk = 2', type: 'int', key: true },
        { name: 'region = West', type: 'text' },
        { name: 'effective_from = 2024-07-01', type: 'date' },
        { name: 'effective_to = 9999-12-31', type: 'date' },
        { name: 'is_current = true', type: 'bool' },
      ] });
    body += stg.svg + v1.svg + v2.svg;
    body += connector({ x: stg.right, y: stg.rowCy(0), side: 'right' }, { x: v1.left, y: v1.rowCy(0), side: 'left' }, { label: 'BETWEEN → sk 1', delay: 0.8 }).svg;
    body += connector({ x: stg.right, y: stg.rowCy(1), side: 'right' }, { x: v2.left, y: v2.rowCy(0), side: 'left' }, { label: 'is_current → sk 2', delay: 1.0, ghost: true }).svg;
    body += caption(VW / 2, 560, 'A June sale loaded in July joins the version whose window holds 2024-06-20 — v1, East — not the current row.', { delay: 1.3 });
    return assemble({ slug: 'fact-table-types', aria: 'A late-arriving fact looking up the dimension version at its event date', body, note: snap.note });
  }

  /* ── reversal: corrections appended, not updated ─────────────────────────── */
  if (view === 'reversal') {
    const card = tableCard(100, 160, { name: 'fact_sales', icon: 'database', tone: 'accent', w: 430,
      cols: [
        { name: 'sale 1001 · +120.00', type: 'original · 06-02' },
        { name: 'sale 1001 · −120.00', type: 'reversal · 06-05', hot: true },
        { name: 'sale 1001 · +102.00', type: 'correction · 06-05', hot: true },
      ] });
    body += card.svg;
    body += chip(card.cx, card.top - 30, 'append-only ledger', { icon: 'listOrdered', iconVar: '--green', w: 200, delay: 0.5 });
    body += chip(card.cx, card.bottom + 34, 'SUM = 102.00', { icon: 'check', iconVar: '--green', w: 150, delay: 0.9 });
    body += chip(800, card.rowCy(0), 'UPDATE … SET net_amount = 102', { icon: 'alert', iconVar: '--red', w: 290, delay: 0.7 });
    body += caption(VW / 2, 440, 'A correction is new rows: a reversal cancels the posted line, a correction posts the right amount.', { delay: 1.2 });
    return assemble({ slug: 'fact-table-types', aria: 'A fact correction made with reversal and correction rows', body, note: snap.note });
  }

  /* ── compare / recap: three grains as side-by-side column bands ──────────── */
  if (view === 'compare' || view === 'recap') {
    const recap = view === 'recap';
    const cols = [
      { label: 'Transaction', sub: 'one row per event', tone: '--accent',
        rows: ['sale_id, date, store…', 'INSERT only', 'never updated'], tag: 'event grain' },
      { label: 'Periodic', sub: 'one row per period', tone: '--violet',
        rows: ['snapshot_date, acct…', 'INSERT only', 'dense, regular'], tag: 'period grain' },
      { label: 'Accumulating', sub: 'one row per process', tone: '--amber',
        rows: ['order, ship, deliver…', 'INSERT then UPDATE', 'tracks milestone lag'], tag: 'process grain' },
    ];
    const bw = 300, gap = 20, total = cols.length * bw + (cols.length - 1) * gap;
    const startX = (VW - total) / 2;
    const by = 92, bh = 392;
    cols.forEach((c, i) => {
      const bx = startX + i * (bw + gap);
      const d = i * 0.18;
      body += band(bx, by, bw, bh, c.label, { sub: c.sub, delay: d });
      c.rows.forEach((r, k) => {
        body += chip(bx + bw / 2, by + 112 + k * 56, r, { w: bw - 44, delay: d + 0.25 + k * 0.1 });
      });
      body += chip(bx + bw / 2, by + bh - 34,
        recap ? c.label : c.tag,
        { icon: recap ? 'check' : 'layers', iconVar: recap ? '--green' : c.tone, w: bw - 90, delay: d + 0.6 });
    });
    body += caption(VW / 2, by + bh + 42,
      recap ? 'One process, three possible fact grains — the business question picks which one you build.'
            : 'Tell them apart by the write pattern, not the shape — only accumulating ever updates a row.',
      { delay: 1.1 });
    return assemble({ slug: 'fact-table-types', aria: 'Three fact-table grains compared', body, note: snap.note });
  }

  /* ── additivity: full-width stack of three bands ─────────────────────────── */
  const RULES = [
    { y: 70, label: 'Additive — sum across anything', sub: 'net_amount, quantity, lags like days_to_ship — every SUM is meaningful', tone: 'accent', tag: 'SUM ✓' },
    { y: 236, label: 'Semi-additive — not across time', sub: 'balance, inventory_on_hand (periodic) — add across accounts, never across days', tone: 'amber', tag: 'avg over time' },
    { y: 402, label: 'Non-additive — never summed', sub: 'ratios & percentages like on_time_pct — re-derive from additive parts', tone: 'rose', tag: 'no SUM' },
  ];
  RULES.forEach((r, k) => {
    const d = k * 0.22;
    body += band(90, r.y, VW - 180, 128, r.label, { sub: r.sub, delay: d });
    body += chip(VW - 190, r.y + 64, r.tag,
      { icon: r.tone === 'accent' ? 'check' : 'alert', iconVar: r.tone === 'accent' ? '--green' : r.tone === 'amber' ? '--amber' : '--red', w: 148, delay: d + 0.25 });
  });
  body += caption(VW / 2, 560, 'The grain — not the column type — decides which aggregation is legal.', { delay: 1.0 });
  return assemble({ slug: 'fact-table-types', aria: 'Additive, semi-additive and non-additive measures', body, note: snap.note });
}
