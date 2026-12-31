/* sql-practice-joins-scene.js — "SQL Practice: Joins & Aggregates", on the flat
   schema canvas (engine/schema2d.js). Every view draws the same small shop
   (customers, orders, order_items, products, refunds, orders_raw) as result
   GRIDS with the real sample rows the step's task runs on, plus the SQL card
   that fixes the trap. Grids and SQL cards come from sql-window-patterns-scene.

   Grid rows carry data-keys, so beats address them as '#key'.

   Views: 'warmup', 'leftjoin', 'antijoin', 'having', 'counts', 'fanout',
   'pivot', 'selfjoin', 'dedupe', 'interview', 'recap'. Unknown → recap. */

import { chip, caption, assemble, VW } from '../engine/schema2d.js';
import { grid, sqlCard } from './sql-window-patterns-scene.js';

/* the shop's orders, shared by several views */
const ORDERS = [
  ['101', 'Ana', '2026-03-02 09:15', 'paid', '64'],
  ['102', 'Ana', '2026-03-02 17:40', 'paid', '64'],
  ['103', 'Ben', '2026-03-03 11:05', 'paid', '32'],
  ['104', 'Ben', '2026-03-05 10:00', 'cancelled', '45'],
  ['105', 'Caro', '2026-03-07 18:40', 'paid', '80'],
  ['106', 'Dev', '2026-03-08 08:30', 'paid', '37'],
  ['107', 'Eli', '2026-03-09 13:20', 'paid', '36'],
  ['108', 'Fay', '2026-03-10 16:00', 'pending', '32'],
  ['109', 'NULL', '2026-03-11 12:00', 'paid', '25'],
];
const CUST = [
  ['1', 'Ana', 'Lisbon', ''], ['2', 'Ben', 'Porto', '1 (Ana)'], ['3', 'Caro', 'Lisbon', '1 (Ana)'], ['4', 'Dev', 'Madrid', '2 (Ben)'],
  ['5', 'Eli', 'Porto', ''], ['6', 'Fay', 'Madrid', '3 (Caro)'], ['7', 'Gus', 'Lisbon', ''], ['8', 'Hal', 'Porto', '5 (Eli)'],
];
const tone = s => s === 'cancelled' ? 'rose' : s === 'pending' ? 'amber' : null;

export function renderSqlPracticeJoinsScene(snap) {
  const view = snap.view || 'recap';
  let body = '';
  const done = (aria) => assemble({ slug: 'sql-practice-joins', aria, body, note: snap.note });

  /* ── warmup: the shop, and a half-open date range ──────────────────────── */
  if (view === 'warmup') {
    body += grid(24, 70, { name: 'orders', icon: 'grid', tone: 'accent',
      cols: [{ h: 'order_id', w: 76 }, { h: 'customer', w: 76 }, { h: 'ordered_at', w: 150 }, { h: 'status', w: 90 }, { h: 'amount', w: 64, end: true }],
      rows: ORDERS.map(r => ({ c: r, key: 'o' + r[0], hot: r[0] === '105', bg: r[0] > '105' ? 'slate' : null, em: r[0] === '105' ? [2] : [] })) }).svg;
    body += sqlCard(552, 70, { name: 'first week of March', w: 458, delay: 0.3, lines: [
      'SELECT order_id, ordered_at FROM orders', "WHERE ordered_at >= '2026-03-01'", "  AND ordered_at <  '2026-03-08'"] }).svg;
    body += grid(552, 222, { name: 'the shop', icon: 'database', tone: 'violet', delay: 0.5,
      cols: [{ h: 'table', w: 120 }, { h: 'rows', w: 54, end: true }, { h: 'one row per', w: 250 }],
      rows: [
        { c: ['customers', '8', 'customer (Gus, Hal never buy)'], key: 't-cust' },
        { c: ['orders', '9', 'order (109 is a guest)'], key: 't-ord' },
        { c: ['order_items', '15', 'order × product'], key: 't-items' },
        { c: ['products', '6', 'product (gift card: no category)'], key: 't-prod' },
        { c: ['refunds', '4', 'refund (101 has two)'], key: 't-ref' },
        { c: ['orders_raw', '10', 'loaded copy (106 twice)'], key: 't-raw' },
      ] }).svg;
    body += chip(270, 446, "BETWEEN … AND '2026-03-07' stops at 00:00", { icon: 'alert', iconVar: '--red', w: 400, delay: 0.9 });
    body += chip(270, 490, 'half-open: ≥ first day, < the day after', { icon: 'check', iconVar: '--green', w: 360, delay: 1.0 });
    body += caption(VW / 2, 562, 'SQLite dialect: timestamps are TEXT, so ‘2026-03-07 18:40’ sorts after ‘2026-03-07’ and BETWEEN drops order 105.', { delay: 1.3 });
    return done('The shop dataset and a half-open date range');
  }

  /* ── leftjoin: keep every customer; the paid filter belongs in ON ─────── */
  if (view === 'leftjoin') {
    body += grid(24, 70, { name: 'customers', icon: 'app', tone: 'accent',
      cols: [{ h: 'name', w: 64 }, { h: 'city', w: 76 }],
      rows: CUST.map(r => ({ c: [r[1], r[2]], key: 'c-' + r[1], hot: ['Fay', 'Gus', 'Hal'].includes(r[1]) })) }).svg;
    body += grid(212, 70, { name: 'orders', icon: 'grid', tone: 'violet', delay: 0.2,
      cols: [{ h: 'order_id', w: 76 }, { h: 'customer', w: 74 }, { h: 'status', w: 90 }, { h: 'amount', w: 64, end: true }],
      rows: ORDERS.map(r => ({ c: [r[0], r[1], r[3], r[4]], key: 'o' + r[0], bg: tone(r[3]) })) }).svg;
    body += grid(552, 70, { name: 'paid per customer', icon: 'check', tone: 'green', delay: 0.5,
      cols: [{ h: 'name', w: 64 }, { h: 'paid_orders', w: 104, end: true }, { h: 'paid_revenue', w: 116, end: true }],
      rows: [['Ana', '2', '128'], ['Ben', '1', '32'], ['Caro', '1', '80'], ['Dev', '1', '37'], ['Eli', '1', '36'], ['Fay', '0', '0'], ['Gus', '0', '0'], ['Hal', '0', '0']]
        .map(r => ({ c: r, key: 'r-' + r[0], em: r[1] === '0' ? [1, 2] : [], bg: r[1] === '0' ? 'green' : null })) }).svg;
    body += sqlCard(552, 400, { name: 'condition in ON', w: 458, delay: 0.7, lines: [
      'FROM customers c LEFT JOIN orders o', '  ON o.customer_id = c.customer_id', " AND o.status = 'paid'"] }).svg;
    body += chip(270, 446, "WHERE o.status = 'paid' drops Fay, Gus, Hal", { icon: 'alert', iconVar: '--red', w: 400, delay: 0.9 });
    body += chip(270, 490, 'COUNT(o.order_id) → 0 · COALESCE(SUM, 0)', { icon: 'check', iconVar: '--green', w: 380, delay: 1.0 });
    body += caption(VW / 2, 570, 'A filter on the outer table’s partner belongs in ON: in WHERE it throws away the NULL rows the LEFT JOIN kept.', { delay: 1.3 });
    return done('LEFT JOIN with the filter in ON keeps customers with no paid orders');
  }

  /* ── antijoin: NOT IN meets a NULL; NOT EXISTS does not care ─────────── */
  if (view === 'antijoin') {
    body += grid(24, 70, { name: 'customers', icon: 'app', tone: 'accent',
      cols: [{ h: 'id', w: 40 }, { h: 'name', w: 70 }],
      rows: CUST.map(r => ({ c: [r[0], r[1]], key: 'c-' + r[1], hot: ['Fay', 'Gus', 'Hal'].includes(r[1]) })) }).svg;
    body += grid(188, 70, { name: 'paid orders', icon: 'grid', tone: 'violet', delay: 0.2,
      cols: [{ h: 'order_id', w: 80 }, { h: 'customer_id', w: 106, end: true }],
      rows: ORDERS.filter(r => r[3] === 'paid').map(r => {
        const id = { Ana: '1', Ben: '2', Caro: '3', Dev: '4', Eli: '5' }[r[1]] || 'NULL';
        return { c: [r[0], id], key: 'p' + r[0], bg: id === 'NULL' ? 'rose' : null, em: id === 'NULL' ? [1] : [] };
      }) }).svg;
    body += sqlCard(436, 70, { name: 'NOT IN', w: 574, tone: 'rose', delay: 0.4, lines: [
      'WHERE customer_id NOT IN (', "  SELECT customer_id FROM orders WHERE status = 'paid')"] }).svg;
    body += sqlCard(436, 200, { name: 'NOT EXISTS', w: 574, tone: 'green', delay: 0.6, lines: [
      'WHERE NOT EXISTS (', '  SELECT 1 FROM orders o', '  WHERE o.customer_id = c.customer_id', "    AND o.status = 'paid')"] }).svg;
    body += grid(436, 372, { name: 'never paid', icon: 'check', tone: 'green', delay: 0.8,
      cols: [{ h: 'id', w: 40 }, { h: 'name', w: 80 }],
      rows: [['6', 'Fay'], ['7', 'Gus'], ['8', 'Hal']].map(r => ({ c: r, key: 'n-' + r[1] })) }).svg;
    body += chip(800, 410, 'NOT IN (…, NULL) → 0 rows', { icon: 'alert', iconVar: '--red', w: 260, delay: 1.0 });
    body += chip(800, 455, 'NOT EXISTS → 3 rows', { icon: 'check', iconVar: '--green', w: 210, delay: 1.1 });
    body += chip(800, 500, 'or LEFT JOIN … IS NULL', { icon: 'merge', iconVar: '--accent', w: 230, delay: 1.2 });
    body += caption(VW / 2, 572, 'Guest order 109 has customer_id NULL. “6 <> NULL” is UNKNOWN, so NOT IN can never be TRUE for anyone.', { delay: 1.3 });
    return done('NOT IN returns nothing when the list holds a NULL; NOT EXISTS finds Fay, Gus and Hal');
  }

  /* ── having: WHERE filters rows, HAVING filters groups ────────────────── */
  if (view === 'having') {
    const rows = ORDERS.filter(r => r[1] !== 'NULL' && r[1] !== 'Fay');
    body += grid(24, 70, { name: 'orders by customer', icon: 'grid', tone: 'accent',
      cols: [{ h: 'name', w: 64 }, { h: 'order_id', w: 76 }, { h: 'status', w: 96 }, { h: 'amount', w: 70, end: true }],
      rows: rows.map((r, i) => ({ c: [r[1], r[0], r[3], r[4]], key: 'o' + r[0], bg: tone(r[3]), sep: i > 0 && rows[i - 1][1] !== r[1] })) }).svg;
    body += sqlCard(380, 70, { name: 'big spenders', w: 630, delay: 0.3, lines: [
      'SELECT c.name, SUM(o.amount) AS paid_revenue', 'FROM customers c JOIN orders o', '  ON o.customer_id = c.customer_id',
      "WHERE o.status = 'paid'", 'GROUP BY c.customer_id, c.name', 'HAVING SUM(o.amount) >= 75', 'ORDER BY paid_revenue DESC'] }).svg;
    body += grid(380, 316, { name: 'paid_revenue ≥ 75', icon: 'check', tone: 'green', delay: 0.6,
      cols: [{ h: 'name', w: 80 }, { h: 'paid_revenue', w: 120, end: true }],
      rows: [{ c: ['Ana', '128'], key: 'h-Ana' }, { c: ['Caro', '80'], key: 'h-Caro' }] }).svg;
    body += chip(820, 350, 'WHERE amount >= 75 → only Caro', { icon: 'alert', iconVar: '--red', w: 300, delay: 0.9 });
    body += chip(820, 395, 'no status filter → Ben 77 sneaks in', { icon: 'alert', iconVar: '--amber', w: 330, delay: 1.0 });
    body += chip(820, 440, 'HAVING tests the group total', { icon: 'check', iconVar: '--green', w: 270, delay: 1.1 });
    body += caption(VW / 2, 540, 'WHERE runs on rows before grouping; HAVING runs on each group after it. Ana’s two 64s only pass together.', { delay: 1.3 });
    return done('WHERE filters rows, HAVING filters groups');
  }

  /* ── counts: COUNT(*) vs COUNT(col) vs COUNT(DISTINCT) after a LEFT JOIN ─ */
  if (view === 'counts') {
    const J = [['Lisbon', 'Ana', '101'], ['Lisbon', 'Ana', '102'], ['Lisbon', 'Caro', '105'], ['Lisbon', 'Gus', 'NULL'],
      ['Madrid', 'Dev', '106'], ['Madrid', 'Fay', 'NULL'], ['Porto', 'Ben', '103'], ['Porto', 'Eli', '107'], ['Porto', 'Hal', 'NULL']];
    body += grid(24, 70, { name: 'customers ⟕ paid orders', icon: 'merge', tone: 'accent',
      cols: [{ h: 'city', w: 80 }, { h: 'name', w: 64 }, { h: 'order_id', w: 96, end: true }],
      rows: J.map((r, i) => ({ c: r, key: 'j' + i, sep: i > 0 && J[i - 1][0] !== r[0], bg: r[2] === 'NULL' ? 'amber' : null, em: r[2] === 'NULL' ? [2] : [] })) }).svg;
    body += grid(310, 70, { name: 'Lisbon, four ways', icon: 'listOrdered', tone: 'violet', delay: 0.3,
      cols: [{ h: 'expression', w: 290 }, { h: 'Lisbon', w: 70, end: true }],
      rows: [
        { c: ['COUNT(*)', '4'], key: 'k-star', em: [1] },
        { c: ['COUNT(o.order_id)', '3'], key: 'k-col', em: [1] },
        { c: ['COUNT(DISTINCT c.customer_id)', '3'], key: 'k-dc', em: [1] },
        { c: ['COUNT(DISTINCT o.customer_id)', '2'], key: 'k-do', em: [1] },
      ] }).svg;
    body += grid(310, 290, { name: 'per city', icon: 'check', tone: 'green', delay: 0.6,
      cols: [{ h: 'city', w: 80 }, { h: 'customers', w: 96, end: true }, { h: 'buyers', w: 76, end: true }, { h: 'paid_orders', w: 106, end: true }],
      rows: [['Lisbon', '3', '2', '3'], ['Madrid', '2', '1', '1'], ['Porto', '3', '2', '2']].map(r => ({ c: r, key: 'pc-' + r[0] })) }).svg;
    body += chip(870, 110, "COUNT(*) counts Gus's NULL row", { icon: 'alert', iconVar: '--red', w: 290, delay: 0.9 });
    body += chip(870, 155, 'COUNT(col) skips NULLs', { icon: 'listOrdered', iconVar: '--accent', w: 230, delay: 1.0 });
    body += chip(870, 200, 'DISTINCT: people, not rows', { icon: 'check', iconVar: '--green', w: 250, delay: 1.1 });
    body += caption(VW / 2, 545, 'Four COUNTs over the same four Lisbon rows give 4, 3, 3 and 2. Decide what you are counting, then pick the one that counts it.', { delay: 1.3 });
    return done('COUNT(*), COUNT(column) and COUNT(DISTINCT) over a LEFT JOIN');
  }

  /* ── fanout: joining to a child table repeats the parent's amount ──────── */
  if (view === 'fanout') {
    body += grid(24, 70, { name: 'Ana’s paid orders', icon: 'grid', tone: 'accent',
      cols: [{ h: 'order_id', w: 80 }, { h: 'amount', w: 70, end: true }],
      rows: [{ c: ['101', '64'], key: 'a101' }, { c: ['102', '64'], key: 'a102' }] }).svg;
    body += grid(24, 226, { name: 'orders ⋈ order_items', icon: 'merge', tone: 'rose', delay: 0.3,
      cols: [{ h: 'order_id', w: 76 }, { h: 'amount', w: 70, end: true }, { h: 'product', w: 100 }, { h: 'qty', w: 46, end: true }],
      rows: [['101', '64', 'Notebook', '2'], ['101', '64', 'Lamp', '1'], ['102', '64', 'Mug', '1'], ['102', '64', 'Notebook', '1'], ['102', '64', 'Teapot', '1']]
        .map((r, i) => ({ c: r, key: 'f' + i, em: [1], sep: i === 2 })) }).svg;
    body += sqlCard(380, 70, { name: 'aggregate, then join', w: 630, delay: 0.5, lines: [
      'WITH per_order AS (', '  SELECT order_id, SUM(qty) AS units', '  FROM order_items GROUP BY order_id)',
      'SELECT c.name, SUM(o.amount), SUM(p.units)', 'FROM orders o JOIN per_order p ON …'] }).svg;
    body += grid(380, 270, { name: 'one row per order', icon: 'check', tone: 'green', delay: 0.7,
      cols: [{ h: 'order_id', w: 80 }, { h: 'amount', w: 70, end: true }, { h: 'units', w: 60, end: true }],
      rows: [{ c: ['101', '64', '3'], key: 'g101' }, { c: ['102', '64', '3'], key: 'g102' }] }).svg;
    body += chip(830, 300, 'naive: 5 × 64 = 320', { icon: 'alert', iconVar: '--red', w: 220, delay: 0.9 });
    body += chip(830, 345, 'per order first: 128', { icon: 'check', iconVar: '--green', w: 220, delay: 1.0 });
    body += chip(830, 390, 'SUM(DISTINCT amount) → 64', { icon: 'alert', iconVar: '--amber', w: 260, delay: 1.1 });
    body += caption(VW / 2, 540, 'A one-to-many join copies the order’s amount onto every item row. Bring the child to the parent’s grain before joining.', { delay: 1.3 });
    return done('Fan-out: joining orders to items repeats the order amount');
  }

  /* ── pivot: conditional aggregation ───────────────────────────────────── */
  if (view === 'pivot') {
    const rows = ORDERS.filter(r => r[1] !== 'NULL');
    body += grid(24, 70, { name: 'orders (long)', icon: 'grid', tone: 'accent',
      cols: [{ h: 'name', w: 64 }, { h: 'order_id', w: 76 }, { h: 'status', w: 96 }],
      rows: rows.map(r => ({ c: [r[1], r[0], r[3]], key: 'o' + r[0], bg: tone(r[3]) })) }).svg;
    body += sqlCard(316, 70, { name: 'pivot by status', w: 694, delay: 0.3, lines: [
      'SELECT c.name,', "  SUM(CASE WHEN status = 'paid' THEN 1 ELSE 0 END) AS paid,",
      "  COUNT(*) FILTER (WHERE status = 'cancelled') AS cancelled,", "  COUNT(CASE WHEN status = 'pending' THEN 1 END) AS pending",
      'FROM customers c JOIN orders o ON …', 'GROUP BY c.customer_id, c.name'] }).svg;
    body += grid(316, 288, { name: 'one row per customer', icon: 'check', tone: 'green', delay: 0.6,
      cols: [{ h: 'name', w: 64 }, { h: 'paid', w: 60, end: true }, { h: 'cancelled', w: 96, end: true }, { h: 'pending', w: 86, end: true }],
      rows: [['Ana', '2', '0', '0'], ['Ben', '1', '1', '0'], ['Caro', '1', '0', '0'], ['Dev', '1', '0', '0'], ['Eli', '1', '0', '0'], ['Fay', '0', '0', '1']]
        .map(r => ({ c: r, key: 'pv-' + r[0] })) }).svg;
    body += chip(836, 320, 'COUNT(… ELSE 0 END) counts all', { icon: 'alert', iconVar: '--red', w: 300, delay: 0.9 });
    body += chip(836, 365, 'SUM(… ELSE 0) or COUNT(… END)', { icon: 'check', iconVar: '--green', w: 300, delay: 1.0 });
    body += chip(836, 410, 'FILTER: SQLite, Postgres', { icon: 'database', iconVar: '--accent', w: 240, delay: 1.1 });
    return done('Conditional aggregation pivots statuses into columns');
  }

  /* ── selfjoin: a table joined to itself through referred_by ───────────── */
  if (view === 'selfjoin') {
    body += grid(24, 70, { name: 'customers', icon: 'app', tone: 'accent',
      cols: [{ h: 'id', w: 36 }, { h: 'name', w: 64 }, { h: 'referred_by', w: 110 }],
      rows: CUST.map(r => ({ c: [r[0], r[1], r[3] || 'NULL'], key: 'c-' + r[1] })) }).svg;
    body += sqlCard(298, 70, { name: 'referrals', w: 404, delay: 0.3, lines: [
      'SELECT c.name, COUNT(r.customer_id)', 'FROM customers c', 'LEFT JOIN customers r', '  ON r.referred_by = c.customer_id', 'GROUP BY c.customer_id, c.name'] }).svg;
    body += grid(740, 70, { name: 'referrals per customer', icon: 'check', tone: 'green', delay: 0.6,
      cols: [{ h: 'name', w: 64 }, { h: 'referrals', w: 92, end: true }],
      rows: [['Ana', '2'], ['Ben', '1'], ['Caro', '1'], ['Dev', '0'], ['Eli', '1'], ['Fay', '0'], ['Gus', '0'], ['Hal', '0']]
        .map(r => ({ c: r, key: 'rf-' + r[0], em: [1], bg: r[1] === '0' ? 'green' : null })) }).svg;
    body += chip(500, 300, 'c = the referrer · r = who they referred', { icon: 'merge', iconVar: '--accent', w: 370, delay: 0.9 });
    body += chip(500, 345, 'inner join: Dev, Fay, Gus, Hal vanish', { icon: 'alert', iconVar: '--red', w: 350, delay: 1.0 });
    body += chip(500, 390, 'ON c.referred_by = r.id: wrong direction', { icon: 'alert', iconVar: '--amber', w: 370, delay: 1.1 });
    body += caption(VW / 2, 500, 'One table, two aliases. The ON clause decides which side is the referrer; LEFT JOIN keeps the zeros.', { delay: 1.3 });
    return done('A self-join through referred_by counts referrals');
  }

  /* ── dedupe: a landing table loaded twice ─────────────────────────────── */
  if (view === 'dedupe') {
    const raw = ORDERS.map(r => [r[0], r[3], r[4], '03-12 02:00']);
    raw.splice(6, 0, ['106', 'paid', '37', '03-12 02:05']);
    body += grid(24, 70, { name: 'orders_raw', icon: 'grid', tone: 'accent',
      cols: [{ h: 'order_id', w: 76 }, { h: 'status', w: 90 }, { h: 'amount', w: 64, end: true }, { h: 'loaded_at', w: 120 }],
      rows: raw.map((r, i) => ({ c: r, key: 'w' + i, hot: r[0] === '106', bg: r[1] !== 'paid' ? 'slate' : null })) }).svg;
    body += sqlCard(420, 70, { name: 'keep one row per order', w: 590, delay: 0.3, lines: [
      'WITH ranked AS (', '  SELECT *, ROW_NUMBER() OVER (', '    PARTITION BY order_id', '    ORDER BY loaded_at DESC) AS rn',
      '  FROM orders_raw)', 'SELECT … FROM ranked WHERE rn = 1'] }).svg;
    body += grid(420, 290, { name: 'paid revenue per day', icon: 'check', tone: 'green', delay: 0.6,
      cols: [{ h: 'day', w: 112 }, { h: 'revenue', w: 84, end: true }],
      rows: [['2026-03-02', '128'], ['2026-03-03', '32'], ['2026-03-07', '80'], ['2026-03-08', '37'], ['2026-03-09', '36'], ['2026-03-11', '25']]
        .map(r => ({ c: r, key: 'd' + r[0].slice(8), em: [1] })) }).svg;
    body += chip(830, 320, 'plain SUM → 8 Mar = 74', { icon: 'alert', iconVar: '--red', w: 240, delay: 0.9 });
    body += chip(830, 365, 'SUM(DISTINCT) → 2 Mar = 64', { icon: 'alert', iconVar: '--red', w: 270, delay: 1.0 });
    body += chip(830, 410, 'DISTINCT * keeps both', { icon: 'alert', iconVar: '--amber', w: 220, delay: 1.1 });
    body += chip(830, 455, 'dedupe by key, then sum', { icon: 'check', iconVar: '--green', w: 240, delay: 1.2 });
    return done('Deduplicating a landing table with ROW_NUMBER before summing');
  }

  /* ── interview: revenue by category, then net of refunds ──────────────── */
  if (view === 'interview') {
    body += grid(24, 70, { name: 'products', icon: 'grid', tone: 'accent',
      cols: [{ h: 'name', w: 90 }, { h: 'category', w: 104 }, { h: 'price', w: 56, end: true }],
      rows: [['Notebook', 'Stationery', '12'], ['Pen', 'Stationery', '3'], ['Mug', 'Kitchen', '20'], ['Teapot', 'Kitchen', '32'], ['Gift card', 'NULL', '25'], ['Lamp', 'Home', '40']]
        .map(r => ({ c: r, key: 'pr-' + r[0].replace(' ', ''), bg: r[1] === 'NULL' ? 'amber' : null, em: r[1] === 'NULL' ? [1] : [] })) }).svg;
    body += grid(330, 70, { name: 'revenue by category', icon: 'check', tone: 'green', delay: 0.3,
      cols: [{ h: 'category', w: 124 }, { h: 'revenue', w: 80, end: true }, { h: 'buyers', w: 70, end: true }],
      rows: [['Kitchen', '124', '3'], ['Stationery', '84', '3'], ['Home', '80', '2'], ['Uncategorized', '50', '1']]
        .map(r => ({ c: r, key: 'rc-' + r[0], em: [1] })) }).svg;
    body += grid(666, 70, { name: 'refunds', icon: 'scroll', tone: 'rose', delay: 0.5,
      cols: [{ h: 'id', w: 36 }, { h: 'order_id', w: 80 }, { h: 'amount', w: 70, end: true }],
      rows: [['1', '101', '12'], ['2', '101', '12'], ['3', '105', '20'], ['4', '106', '25']].map(r => ({ c: r, key: 'rf' + r[0], hot: r[1] === '101' })) }).svg;
    body += sqlCard(24, 350, { name: 'the moves', w: 600, delay: 0.7, lines: [
      "COALESCE(p.category, 'Uncategorized')", 'SUM(i.qty * i.unit_price)', 'COUNT(DISTINCT o.customer_id)', 'refunds: SUM per order_id, then LEFT JOIN'] }).svg;
    body += grid(666, 350, { name: 'net per customer', icon: 'scale', tone: 'green', delay: 0.9,
      cols: [{ h: 'name', w: 60 }, { h: 'gross', w: 66, end: true }, { h: 'refunded', w: 90, end: true }, { h: 'net', w: 56, end: true }],
      rows: [['Ana', '128', '24', '104'], ['Ben', '32', '0', '32'], ['Caro', '80', '20', '60'], ['Dev', '37', '25', '12'], ['Eli', '36', '0', '36']]
        .map(r => ({ c: r, key: 'nt-' + r[0], em: [3] })) }).svg;
    return done('An interview question: paid revenue by category, then net revenue after refunds');
  }

  /* ── recap: trap → symptom → fix ──────────────────────────────────────── */
  body += grid(36, 70, { name: 'trap → fix', icon: 'book', tone: 'accent',
    cols: [{ h: 'trap', w: 190 }, { h: 'symptom', w: 330 }, { h: 'fix', w: 420 }],
    rows: [
      { c: ['BETWEEN on timestamps', 'the last day is missing', '>= start AND < day after'], key: 'x-date' },
      { c: ['filter in WHERE', 'LEFT JOIN acts like INNER', 'move the condition into ON'], key: 'x-on' },
      { c: ['NOT IN + NULL', 'zero rows, no error', 'NOT EXISTS or LEFT JOIN … IS NULL'], key: 'x-notin' },
      { c: ['COUNT(*) after LEFT JOIN', 'zeros become 1', 'COUNT(child_col) / COUNT(DISTINCT …)'], key: 'x-count' },
      { c: ['fan-out', 'totals multiply', 'aggregate the child per key, then join'], key: 'x-fan' },
      { c: ['COUNT(CASE … ELSE 0)', 'every column = row count', 'SUM(… ELSE 0) or FILTER (WHERE …)'], key: 'x-case' },
      { c: ['duplicate loads', 'one day too high', 'ROW_NUMBER() per key, keep rn = 1'], key: 'x-dup' },
      { c: ['NULL group key', 'a blank / NULL row', "COALESCE(col, 'Uncategorized')"], key: 'x-null' },
    ] }).svg;
  body += chip(VW / 2, 436, 'state the grain of every table and of the answer', { icon: 'grid', iconVar: '--accent', w: 420, delay: 1.0 });
  body += chip(VW / 2, 482, 'check the row count after every join', { icon: 'listOrdered', iconVar: '--green', w: 340, delay: 1.1 });
  body += caption(VW / 2, 552, 'Eight traps, two habits: know the grain, and count rows before you sum them.', { delay: 1.3 });
  return done('A cheat sheet of join and aggregate traps');
}
