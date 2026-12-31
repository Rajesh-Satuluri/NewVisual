/* scd-lab-scene.js — the "Slowly-Changing Dimension Lab" scene, on the flat
   schema CANVAS (engine/schema2d.js) — the same animated vocabulary the SCD
   lessons use. One running scenario: customer 42 moves East → West, and a 2023
   fact_sales row either keeps or loses the East it was booked under as each SCD
   strategy is applied.

   Motion is CSS, keyed off a fresh mount each step: cards rise in, rows slide
   in, foreign-key connectors self-draw, chips pop. One snapshot per step.

   Input: a view-snapshot { view, note }.
   Output: { svg, layer, rail, flows, note } (shell contract).

   Views: 'setup', 'change', 'type1', 'type2', 'asof', 'audit', 'type3', 'recap'.
   Any unknown view falls through to the 'recap' path. */

import { tableCard, connector, chip, band, caption, assemble, VW } from '../engine/schema2d.js';
import { grid, sqlCard } from './sql-window-patterns-scene.js';

/* sample rows for the 'asof' view — the same data as the as-of SQL task */
const DIM_ASOF = [
  ['1', '42', 'East', '2022-01-01', '2024-06-30'], ['2', '42', 'West', '2024-07-01', '9999-12-31'],
  ['3', '7', 'North', '2022-01-01', '2024-03-31'], ['4', '7', 'East', '2024-04-01', '9999-12-31'],
  ['5', '9', 'West', '2022-01-01', '9999-12-31'],
];
const SALES = [
  ['1', '42', '2023-05-14', '120', 'East'], ['2', '42', '2024-06-30', '80', 'East'], ['3', '42', '2024-07-01', '50', 'West'],
  ['4', '7', '2024-03-31', '40', 'North'], ['5', '7', '2024-04-01', '60', 'East'], ['6', '7', '2024-09-10', '30', 'East'],
  ['7', '9', '2024-02-02', '25', 'West'], ['8', '42', '2025-01-15', '70', 'West'],
];
/* the 'audit' view — every version, in (customer_id, effective_from) order,
   with LEAD(effective_from) beside it; the same data as the audit SQL task */
const HIST = [
  ['7', '4', '2022-01-01', '2024-03-31', '2024-04-15', 'gap'], ['7', '5', '2024-04-15', '9999-12-31', '—'],
  ['9', '6', '2022-01-01', '2024-09-30', '2024-09-01', 'overlap'], ['9', '7', '2024-09-01', '2024-12-31', '2025-01-01'],
  ['9', '8', '2025-01-01', '2025-06-30', '—'],
  ['11', '10', '2021-01-01', '2023-04-30', '2023-05-01'], ['11', '9', '2023-05-01', '2024-12-31', '2025-01-01'],
  ['11', '11', '2025-01-01', '9999-12-31', '—'],
  ['42', '1', '2022-01-01', '2024-06-30', '2024-07-01'], ['42', '2', '2024-07-01', '2025-02-28', '2025-03-01'],
  ['42', '3', '2025-03-01', '9999-12-31', '—'],
];

/* the fact — points at the dimension by surrogate key; booked in 2023 (East) */
const FACT = [
  { name: 'sale_id', type: 'int', key: true },
  { name: 'customer_sk', type: 'int', fk: true },
  { name: 'amount', type: 'money' },
  { name: 'sold_at', type: '2023-05' },
];

export function renderScdLabScene(snap, opts = {}) {
  const view = snap.view || 'recap';
  let body = '';

  /* ── setup: a 2023 fact points at the East version of customer 42 ──────── */
  if (view === 'setup') {
    const dim = tableCard(110, 190, {
      name: 'dim_customer', icon: 'app', tone: 'accent', w: 300,
      cols: [
        { name: 'customer_sk = 1', type: 'int', key: true },
        { name: 'customer_id = 42', type: 'int' },
        { name: 'region = East', type: 'text', hot: true },
        { name: 'city', type: 'text' },
      ],
    });
    const fact = tableCard(640, 210, { name: 'fact_sales', icon: 'listOrdered', tone: 'violet', cols: FACT, w: 290, delay: 0.3 });
    body += dim.svg + fact.svg;
    body += connector(
      { x: fact.left, y: fact.rowCy(1), side: 'left' },
      { x: dim.right, y: dim.rowCy(0), side: 'right' },
      { from: 'many', to: 'one', label: 'N : 1', delay: 0.9 }).svg;
    body += chip(dim.cx, dim.top - 26, 'as booked · 2023', { icon: 'clock', iconVar: '--accent', w: 190, delay: 1.2 });
    body += caption(VW / 2, 560, 'The 2023 sale points at the customer row by surrogate key — the row that said East when the sale happened.', { delay: 1.4 });
    return assemble({ slug: 'scd-lab', aria: 'A 2023 fact pointing at the East version of a customer dimension', body, note: snap.note });
  }

  /* ── change: the source moves customer 42 East → West; overwrite or version? */
  if (view === 'change') {
    const dim = tableCard(360, 180, {
      name: 'dim_customer', icon: 'app', tone: 'amber', w: 320,
      cols: [
        { name: 'customer_sk = 1', type: 'int', key: true },
        { name: 'customer_id = 42', type: 'int' },
        { name: 'region = East', type: 'text', hot: true },
        { name: 'city', type: 'text' },
      ],
    });
    body += dim.svg;
    // incoming source change pointing at the region row
    body += connector(
      { x: dim.left - 150, y: dim.rowCy(2), side: 'right' },
      { x: dim.left, y: dim.rowCy(2), side: 'left' },
      { delay: 0.7, ghost: true }).svg;
    body += chip(dim.left - 130, dim.rowCy(2), 'source → West', { icon: 'bolt', iconVar: '--amber', w: 170, delay: 0.5 });
    // the fork
    body += chip(dim.cx - 110, dim.bottom + 44, 'overwrite?', { icon: 'alert', iconVar: '--red', w: 150, delay: 1.0 });
    body += chip(dim.cx + 110, dim.bottom + 44, 'keep a version?', { icon: 'layers', iconVar: '--accent', w: 186, delay: 1.15 });
    body += caption(dim.cx, dim.bottom + 92, 'Same customer_id, a changed attribute. Overwrite for current truth, or keep the old value so past facts still read East?', { delay: 1.4 });
    return assemble({ slug: 'scd-lab', aria: 'The source changes customer 42 region from East to West', body, note: snap.note });
  }

  /* ── type1: overwrite in place — the 2023 fact silently re-reads as West ── */
  if (view === 'type1') {
    const dim = tableCard(110, 200, {
      name: 'dim_customer', icon: 'app', tone: 'rose', w: 300,
      cols: [
        { name: 'customer_sk = 1', type: 'int', key: true },
        { name: 'customer_id = 42', type: 'int' },
        { name: 'region = West', type: 'text', hot: true },
        { name: 'city', type: 'text' },
      ],
    });
    const fact = tableCard(640, 220, { name: 'fact_sales', icon: 'listOrdered', tone: 'violet', cols: FACT, w: 290, delay: 0.3 });
    body += dim.svg + fact.svg;
    body += connector(
      { x: fact.left, y: fact.rowCy(1), side: 'left' },
      { x: dim.right, y: dim.rowCy(0), side: 'right' },
      { from: 'many', to: 'one', delay: 0.9 }).svg;
    body += chip(dim.cx, dim.top - 26, 'overwrite in place', { icon: 'alert', iconVar: '--red', w: 200, delay: 0.6 });
    body += chip(fact.cx, fact.bottom + 40, '2023 sale now reads West', { icon: 'alert', iconVar: '--red', w: 252, delay: 1.2 });
    body += caption(VW / 2, 560, 'Type 1 overwrites the row. The sale booked under East silently re-attributes to West — last year’s totals change, with no trace.', { delay: 1.4 });
    return assemble({ slug: 'scd-lab', aria: 'Type 1 overwrite — the past fact re-reads under the new region', body, note: snap.note });
  }

  /* ── type2: two dated versions; old fact keeps v1 (East), new facts → v2 ── */
  if (view === 'type2') {
    const v1 = tableCard(90, 130, {
      name: 'dim_customer · v1', icon: 'app', tone: 'slate', w: 350,
      cols: [
        { name: 'customer_sk = 1', type: 'int', key: true },
        { name: 'customer_id = 42', type: 'int' },
        { name: 'region = East', type: 'text', hot: true },
        { name: 'effective_to', type: '2024-06-30' },
        { name: 'is_current', type: 'false' },
      ],
    });
    const v2 = tableCard(600, 150, {
      name: 'dim_customer · v2', icon: 'app', tone: 'accent', w: 350, delay: 0.35,
      cols: [
        { name: 'customer_sk = 2', type: 'int', key: true },
        { name: 'customer_id = 42', type: 'int' },
        { name: 'region = West', type: 'text', hot: true },
        { name: 'effective_to', type: '9999-12-31' },
        { name: 'is_current', type: 'true' },
      ],
    });
    body += v1.svg + v2.svg;
    body += connector(
      { x: v1.right, y: v1.rowCy(1), side: 'right' },
      { x: v2.left, y: v2.rowCy(1), side: 'left' },
      { label: 'same customer_id', delay: 0.95 }).svg;
    body += chip(v1.cx, v1.bottom + 40, '2023 sale → v1 · East', { icon: 'clock', iconVar: '--ink-2', w: 236, delay: 1.2 });
    body += chip(v2.cx, v2.bottom + 40, 'new sales → v2 · West', { icon: 'check', iconVar: '--green', w: 234, delay: 1.35 });
    body += caption(VW / 2, 560, 'Type 2 closes v1 and inserts v2. A change is an INSERT, so the 2023 fact never moves — it keeps the East version it was sold under.', { delay: 1.5 });
    return assemble({ slug: 'scd-lab', aria: 'Type 2 — two dated versions, old fact keeps the East version', body, note: snap.note });
  }

  /* ── asof: facts carry customer_id + date; join the version valid that day ─ */
  if (view === 'asof') {
    const dim = grid(24, 70, {
      name: 'dim_customer', icon: 'app', tone: 'accent',
      cols: [{ h: 'sk', w: 34 }, { h: 'cust', w: 46 }, { h: 'region', w: 64 }, { h: 'from', w: 92 }, { h: 'to', w: 90 }],
      rows: DIM_ASOF.map((r, i) => ({ key: 'd' + (i + 1), c: r, hot: i < 2 })),
    });
    const fact = grid(392, 70, {
      name: 'fact_sales', icon: 'listOrdered', tone: 'violet', delay: 0.3,
      cols: [{ h: 'sale', w: 42 }, { h: 'cust', w: 44 }, { h: 'sale_date', w: 96 }, { h: 'amount', w: 64, end: true }, { h: 'as-of region', w: 104 }],
      rows: SALES.map((r, i) => ({ key: 's' + (i + 1), c: r.map((v, j) => j === 4 ? { t: v, bg: v === 'East' ? 'accent' : v === 'West' ? 'amber' : 'violet' } : v), hot: i === 1 || i === 2 })),
    });
    const res = grid(818, 70, {
      name: 'revenue by region', icon: 'target', tone: 'green', delay: 0.8,
      cols: [{ h: 'region', w: 84 }, { h: 'revenue', w: 104, end: true }],
      rows: [['East', '290'], ['North', '40'], ['West', '145']].map(r => ({ key: 'r-' + r[0].toLowerCase(), c: r })),
    });
    body += dim.svg + fact.svg + res.svg;
    body += chip(dim.cx, dim.bottom + 40, 'sale_date BETWEEN from AND to', { icon: 'clock', iconVar: '--accent', w: 290, delay: 1.0 });
    body += chip(dim.cx, dim.bottom + 88, 'is_current join: every sale → today', { icon: 'alert', iconVar: '--red', w: 320, delay: 1.2 });
    body += caption(VW / 2, 566, 'Each sale joins the version whose window contains its date: sale 2 (2024-06-30) is East, sale 3 the next day is West.', { delay: 1.5 });
    return assemble({ slug: 'scd-lab', aria: 'An as-of join matching each sale to the dimension version valid on its date', body, note: snap.note });
  }

  /* ── audit: LEAD(effective_from) per customer exposes gaps and overlaps ── */
  if (view === 'audit') {
    const g = grid(24, 64, {
      name: 'dim_customer history', icon: 'layers', tone: 'accent',
      cols: [{ h: 'cust', w: 46 }, { h: 'sk', w: 38 }, { h: 'from', w: 96 }, { h: 'to', w: 96 }, { h: 'next_from', w: 100 }],
      rows: HIST.map((r, i) => ({
        key: 'a' + r[1], c: r.slice(0, 5).map((v, j) => j === 4 && r[5] ? { t: v, bg: 'rose' } : v),
        sep: i > 0 && HIST[i - 1][0] !== r[0],
      })),
    });
    body += g.svg;
    const q = sqlCard(530, 64, { name: 'version audit', w: 484, delay: 0.4, lines: [
      'LEAD(effective_from) OVER (',
      '  PARTITION BY customer_id',
      '  ORDER BY effective_from) AS next_from',
      '…',
      "WHERE next_from <> date(effective_to, '+1 day')",
    ] });
    body += q.svg;
    body += chip(q.cx, q.bottom + 44, 'gap: 7 · Apr 1–14 uncovered', { icon: 'alert', iconVar: '--red', w: 290, delay: 1.1 });
    body += chip(q.cx, q.bottom + 92, 'overlap: 9 · Sep in two rows', { icon: 'alert', iconVar: '--red', w: 290, delay: 1.25 });
    body += chip(q.cx, q.bottom + 140, 'last version: no next row', { icon: 'check', iconVar: '--green', w: 290, delay: 1.4 });
    body += caption(VW / 2, 566, 'Within each customer, in date order, the next version must start the day after this one ends.', { delay: 1.6 });
    return assemble({ slug: 'scd-lab', aria: 'A version history with LEAD of the next start date, flagging a gap and an overlap', body, note: snap.note });
  }

  /* ── type3: one row, current + prior region column ─────────────────────── */
  if (view === 'type3') {
    const dim = tableCard(320, 150, {
      name: 'dim_customer', icon: 'app', tone: 'violet', w: 400,
      cols: [
        { name: 'customer_id = 42', type: 'int', key: true },
        { name: 'name', type: 'text' },
        { name: 'current_region = West', type: 'text', hot: true },
        { name: 'prior_region = East', type: 'text', hot: true },
        { name: 'effective_date', type: '2024-07-01' },
      ],
    });
    body += dim.svg;
    body += chip(dim.cx, dim.top - 26, 'one prior value', { icon: 'merge', iconVar: '--violet', w: 180, delay: 0.5 });
    body += connector(
      { x: dim.right, y: dim.rowCy(2), side: 'right' },
      { x: dim.right, y: dim.rowCy(3), side: 'right' },
      { delay: 0.8, ghost: true }).svg;
    body += chip(dim.right + 150, dim.rowCy(2) + 16, 'value shifts down', { icon: 'chevron', iconVar: '--violet', w: 206, delay: 1.0 });
    body += caption(dim.cx, dim.bottom + 48, 'Type 3 keeps one row and one prior value. Cheap and no row growth — but a second move overwrites East, and no fact can point at a dated version.', { delay: 1.3 });
    return assemble({ slug: 'scd-lab', aria: 'Type 3 — a current and a single prior-value column', body, note: snap.note });
  }

  /* ── recap: the strategies against the same change ─────────────────────── */
  const STRATS = [
    { nf: 'Type 0', label: 'retain original', sub: 'the first value is kept and changes are ignored — region would stay East forever', ic: 'lock', iv: '--ink-2' },
    { nf: 'Type 1', label: 'overwrite', sub: 'current value only — the 2023 sale re-reads as West, history lost', ic: 'bolt', iv: '--red' },
    { nf: 'Type 2', label: 'new dated version', sub: 'surrogate key + validity window — the 2023 sale keeps East forever', ic: 'layers', iv: '--accent' },
    { nf: 'Type 3', label: 'previous-value column', sub: 'current + one prior value in a row — a single lookback, no per-date', ic: 'merge', iv: '--violet' },
    { nf: 'Type 6', label: 'versions + current column', sub: 'Type 2 rows plus current_region on every version — East as-was, West as-is', ic: 'split', iv: '--green' },
  ];
  const top = 62, h = 80, gap = 16;
  STRATS.forEach((t, k) => {
    const y = top + k * (h + gap);
    const d = k * 0.18;
    body += band(90, y, VW - 320, h, `${t.nf} — ${t.label}`, { sub: t.sub, delay: d });
    body += chip(VW - 170, y + h / 2, t.nf, { icon: t.ic, iconVar: t.iv, w: 124, delay: d + 0.25 });
  });
  body += caption(VW / 2, 560, 'Choose per attribute by the history your reports must tell: overwrite, version, or remember one step.', { delay: 0.9 });
  return assemble({ slug: 'scd-lab', aria: 'The three SCD strategies compared against one change', body, note: snap.note });
}
