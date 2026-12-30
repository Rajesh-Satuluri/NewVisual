/* data-contracts-quality-scene.js — the "Data Contracts & Quality" scene, on the
   flat schema CANVAS (engine/schema2d.js).

   One running example: the checkout team's Postgres `orders` table feeds the
   warehouse model `fct_orders`, which feeds the revenue dashboard. Views show
   the hidden dependency, the silent dollars→cents break, the contract between
   producer and consumers, the four row tests (each catching one bad sample
   row), dataset tests (freshness lag, a volume dip in a bar chart),
   write-audit-publish, severity routing, the "all green" myth and a recap.

   Sample tables with real rows are drawn by grid() below (same card look as
   tableCard, but several columns and a data-key per row/cell for beats).

   Views: pipeline · break · contract · tests · freshness · wap · severity ·
   myth · recap (unknown views fall through to recap). */

import { tableCard, connector, chip, band, caption, assemble, esc, VW } from '../engine/schema2d.js';
import { icon } from '../engine/icons.js';

const SLUG = 'data-contracts-quality';

/* ── grid: a table card holding sample rows ─────────────────────────────── */
const TONEV = { slate: '--ink-2', accent: '--accent', amber: '--amber', green: '--green', violet: '--violet', rose: '--red' };
const ROWTONE = { bad: '--red', good: '--green', warn: '--amber', new: '--accent' };
function glyph(name, x, y, size, v) {
  return (icon(name) || '').replace('<svg', `<svg x="${x}" y="${y}" width="${size}" height="${size}" style="color:var(${v})"`);
}
function roundedTop(x, y, w, h, r) {
  return `M${x} ${y + h} V${y + r} a${r} ${r} 0 0 1 ${r} ${-r} H${x + w - r} a${r} ${r} 0 0 1 ${r} ${r} V${y + h} Z`;
}
/* o: { name, icon, tone, w, sub, delay, cols:[{h, w, r}], rows:[{ c:[text | {t, key}], key, tone }] } */
function grid(x, y, o) {
  const HEAD = 42, CH = 26, RH = 30, PAD = 16;
  const w = o.w, tv = TONEV[o.tone] || TONEV.slate, rows = o.rows || [], d = o.delay || 0;
  const h = HEAD + CH + rows.length * RH + 6;
  const colX = []; let cx = x + PAD;
  o.cols.forEach(c => { colX.push(cx); cx += c.w; });
  const tx = (j) => (o.cols[j].r ? colX[j] + o.cols[j].w - 10 : colX[j]);
  const anchor = (j) => (o.cols[j].r ? ' text-anchor="end"' : '');
  let s = `<g class="sc-rise" style="animation-delay:${d}s">`;
  s += `<rect class="sc-card" x="${x}" y="${y}" width="${w}" height="${h}" rx="13" filter="url(#sc-shadow)"/>`;
  s += `<path class="sc-head" d="${roundedTop(x, y, w, HEAD, 13)}" fill="color-mix(in srgb, var(${tv}) 15%, var(--surface))"/>`;
  s += `<path class="sc-stripe" d="${roundedTop(x, y, w, 4, 13)}" fill="var(${tv})"/>`;
  s += glyph(o.icon || 'grid', x + 14, y + HEAD / 2 - 9, 18, tv);
  s += `<text class="sc-ename" x="${x + 40}" y="${y + HEAD / 2 + 6}">${esc(o.name)}</text>`;
  if (o.sub) s += `<text class="sc-rowtype" x="${x + w - 14}" y="${y + HEAD / 2 + 5}" text-anchor="end">${esc(o.sub)}</text>`;
  o.cols.forEach((c, j) => { s += `<text class="sc-rowtype" x="${tx(j)}" y="${y + HEAD + 17}"${anchor(j)}>${esc(c.h)}</text>`; });
  s += `<line class="sc-div" x1="${x + 12}" y1="${y + HEAD + CH}" x2="${x + w - 12}" y2="${y + HEAD + CH}"/>`;
  rows.forEach((r, i) => {
    const ry = y + HEAD + CH + i * RH, mid = ry + RH / 2;
    s += `<g class="sc-row"${r.key ? ` data-key="${r.key}"` : ''} style="animation-delay:${(d + 0.15 + i * 0.07).toFixed(2)}s">`;
    s += `<rect x="${x + 5}" y="${ry + 2}" width="${w - 10}" height="${RH - 4}" rx="6" fill="${r.tone ? `color-mix(in srgb, var(${ROWTONE[r.tone]}) 14%, transparent)` : 'transparent'}"/>`;
    if (i > 0) s += `<line class="sc-div" x1="${x + 12}" y1="${ry}" x2="${x + w - 12}" y2="${ry}"/>`;
    r.c.forEach((cell, j) => {
      const t = cell && typeof cell === 'object' ? cell.t : cell;
      const k = cell && typeof cell === 'object' && cell.key ? ` data-key="${cell.key}"` : '';
      s += `<text class="sc-rowname"${k} x="${tx(j)}" y="${mid + 5}"${anchor(j)}>${esc(t)}</text>`;
    });
    s += `</g>`;
  });
  s += `</g>`;
  return { svg: s, x, y, w, h, cx: x + w / 2, cy: y + h / 2, left: x, right: x + w, top: y, bottom: y + h,
    rowCy: (i) => y + HEAD + CH + i * RH + RH / 2 };
}

/* the producer's table and the warehouse model, as schemas */
const ORDERS = [
  { name: 'order_id', type: 'bigint', key: true },
  { name: 'customer_id', type: 'bigint' },
  { name: 'amount', type: 'numeric(10,2)' },
  { name: 'status', type: 'text' },
  { name: 'updated_at', type: 'timestamptz' },
];
const FCT = [
  { name: 'order_id', type: 'bigint', key: true },
  { name: 'customer_id', type: 'bigint', fk: true },
  { name: 'amount_usd', type: 'numeric' },
  { name: 'status', type: 'text' },
  { name: 'order_date', type: 'date' },
];
const FCT_COLS = [{ h: 'order_id', w: 92 }, { h: 'customer_id', w: 110 }, { h: 'status', w: 92 }, { h: 'amount_usd', w: 106, r: true }];

export function renderDataContractsQualityScene(snap) {
  const view = snap.view || 'recap';
  let body = '';
  const done = (aria) => assemble({ slug: SLUG, aria, body, note: snap.note });

  /* ── pipeline: producer → model → consumers, no agreement in between ─── */
  if (view === 'pipeline') {
    body += band(30, 50, 320, 400, 'Producer', { sub: 'checkout team · Postgres' });
    body += band(690, 50, 320, 400, 'Consumers', { sub: 'analytics · finance · ML' });
    const orders = tableCard(50, 130, { name: 'orders', icon: 'database', tone: 'amber', cols: ORDERS, w: 280, delay: 0.1 });
    const fct = tableCard(395, 130, { name: 'fct_orders', icon: 'layers', tone: 'accent', cols: FCT, w: 250, delay: 0.3 });
    body += orders.svg + fct.svg;
    body += connector({ x: orders.right, y: orders.rowCy(2), side: 'right' }, { x: fct.left, y: fct.rowCy(2), side: 'left' }, { delay: 0.7 }).svg;
    const ys = [170, 260, 350];
    const names = ['revenue dashboard', 'finance month-end', 'LTV model'];
    const icons = ['gauge', 'book', 'target'];
    ys.forEach((yy, i) => {
      body += connector({ x: fct.right, y: fct.rowCy(2), side: 'right' }, { x: 760, y: yy, side: 'left' }, { delay: 0.9 + i * 0.1 }).svg;
      body += chip(850, yy, names[i], { icon: icons[i], w: 180, delay: 1.1 + i * 0.1 });
    });
    body += chip(VW / 2, 500, 'nothing written down', { icon: 'alert', iconVar: '--amber', w: 230, delay: 1.4 });
    body += caption(VW / 2, 550, 'Consumers rely on names, types, meaning and arrival time that nobody promised.', { delay: 1.6 });
    return done('The checkout orders table feeding fct_orders and three consumers');
  }

  /* ── break: same column, same type, now holding cents ──────────────────── */
  if (view === 'break') {
    const orders = grid(40, 110, { name: 'orders', icon: 'database', tone: 'amber', w: 380, sub: 'producer', delay: 0.1,
      cols: [{ h: 'order_id', w: 100 }, { h: 'day', w: 80 }, { h: 'amount', w: 168, r: true }],
      rows: [
        { key: 'o1001', c: ['1001', 'Mon', '25.00'] },
        { key: 'o1002', c: ['1002', 'Mon', '40.00'] },
        { key: 'o1101', tone: 'bad', c: ['1101', 'Tue', '2500.00'] },
        { key: 'o1102', tone: 'bad', c: ['1102', 'Tue', '1850.00'] },
      ] });
    body += orders.svg;
    body += chip(orders.cx, orders.bottom + 36, 'checkout v2 writes cents', { icon: 'alert', iconVar: '--red', w: 250, delay: 0.9 });
    const rev = grid(640, 110, { name: 'daily_revenue', icon: 'gauge', tone: 'accent', w: 340, sub: 'dashboard', delay: 0.4,
      cols: [{ h: 'day', w: 120 }, { h: 'revenue_usd', w: 188, r: true }],
      rows: [
        { key: 'revMon', c: ['Mon', '48,200.00'] },
        { key: 'revTue', tone: 'bad', c: ['Tue', '4,815,000.00'] },
      ] });
    body += rev.svg;
    body += connector({ x: orders.right, y: orders.rowCy(1.5), side: 'right' }, { x: rev.left, y: rev.rowCy(0.5), side: 'left' }, { label: 'ELT + dbt', delay: 0.7 }).svg;
    body += chip(rev.cx, rev.bottom + 36, 'every job green', { icon: 'check', iconVar: '--green', w: 180, delay: 1.0 });
    body += caption(VW / 2, 520, 'Same column, same NUMERIC type — only the meaning changed, so nothing failed.', { delay: 1.3 });
    return done('A silent unit change from dollars to cents inflating revenue a hundredfold');
  }

  /* ── contract: the agreement between producer and consumers ──────────── */
  if (view === 'contract') {
    const orders = tableCard(30, 150, { name: 'orders', icon: 'database', tone: 'amber', cols: ORDERS, w: 250, delay: 0.1 });
    const con = tableCard(325, 100, { name: 'data contract · orders', icon: 'scroll', tone: 'violet', w: 390, delay: 0.3, cols: [
      { name: 'schema', type: 'names · types · NOT NULL' },
      { name: 'semantics', type: 'amount = USD dollars' },
      { name: 'values', type: '0 < amount ≤ 1,000' },
      { name: 'freshness SLA', type: 'lag ≤ 1 h' },
      { name: 'owner', type: 'checkout team · on-call' },
      { name: 'version', type: 'v1 · breaking ⇒ v2' },
    ] });
    const fct = tableCard(760, 150, { name: 'fct_orders', icon: 'layers', tone: 'accent', cols: FCT, w: 250, delay: 0.5 });
    body += orders.svg + con.svg + fct.svg;
    body += connector({ x: orders.right, y: orders.rowCy(2), side: 'right' }, { x: con.left, y: con.rowCy(1), side: 'left' }, { delay: 0.8 }).svg;
    body += connector({ x: con.right, y: con.rowCy(1), side: 'right' }, { x: fct.left, y: fct.rowCy(2), side: 'left' }, { delay: 0.9 }).svg;
    body += chip(con.cx, con.bottom + 40, 'PR #482: amount in cents', { icon: 'file', iconVar: '--amber', w: 250, delay: 1.1 });
    body += chip(con.cx, con.bottom + 84, 'producer CI: contract check', { icon: 'check', iconVar: '--violet', w: 270, delay: 1.2 });
    body += caption(VW / 2, 560, 'The producer publishes a versioned promise; its CI refuses changes that break it.', { delay: 1.4 });
    return done('A data contract between the orders producer and the fct_orders consumers');
  }

  /* ── tests: four generic tests, each catching one bad sample row ───────── */
  if (view === 'tests') {
    const fct = grid(30, 80, { name: 'fct_orders', icon: 'layers', tone: 'accent', w: 430, delay: 0.1, cols: FCT_COLS, rows: [
      { key: 'r1', c: ['1001', '7', 'paid', '25.00'] },
      { key: 'r2', c: ['1002', '12', 'paid', '40.00'] },
      { key: 'r3', c: ['1002', '12', 'paid', '40.00'] },
      { key: 'r4', c: ['1003', 'NULL', 'paid', '18.50'] },
      { key: 'r5', c: ['1004', '31', 'PAID', '22.00'] },
      { key: 'r6', c: ['1005', '77', 'paid', '31.00'] },
    ] });
    body += fct.svg;
    const dim = grid(600, 80, { name: 'dim_customer', icon: 'app', tone: 'green', w: 250, delay: 0.3,
      cols: [{ h: 'customer_id', w: 120 }, { h: 'name', w: 100 }],
      rows: [{ key: 'c7', c: ['7', 'Ada'] }, { key: 'c12', c: ['12', 'Ben'] }, { key: 'c31', c: ['31', 'Cleo'] }] });
    body += dim.svg;
    const yml = tableCard(560, 300, { name: 'dbt tests', icon: 'file', tone: 'violet', w: 440, delay: 0.5, cols: [
      { name: 'unique', type: 'order_id' },
      { name: 'not_null', type: 'customer_id' },
      { name: 'accepted_values', type: 'status ∈ placed, paid, refunded' },
      { name: 'relationships', type: 'customer_id → dim_customer' },
    ] });
    body += yml.svg;
    body += caption(VW / 2, 540, 'Each test is a query for bad rows: zero rows back means pass.', { delay: 1.2 });
    return done('fct_orders sample rows with four generic tests');
  }

  /* ── freshness + volume: dataset-level checks ──────────────────────────── */
  if (view === 'freshness') {
    const fr = tableCard(30, 120, { name: 'source freshness', icon: 'clock', tone: 'amber', w: 330, delay: 0.1, cols: [
      { name: 'max(_loaded_at)', type: '09:05' },
      { name: 'now', type: '13:20' },
      { name: 'lag', type: '4 h 15 min', hot: true },
      { name: 'warn_after', type: '1 hour' },
      { name: 'error_after', type: '3 hours' },
    ] });
    body += fr.svg;
    body += chip(fr.cx, fr.bottom + 36, 'stale: error', { icon: 'alert', iconVar: '--red', w: 150, delay: 0.8 });
    // the volume chart
    body += band(400, 60, 610, 430, 'Rows loaded per day', { sub: 'fct_orders · alert outside ±50% of the 7-day mean', delay: 0.2 });
    const days = [['Mon', 2040], ['Tue', 1980], ['Wed', 2110], ['Thu', 2010], ['Fri', 2090], ['Sat', 1950], ['Sun', 620]];
    const base = 430, scale = 0.12, bw = 52, gap = 28, x0 = 450;
    const thrY = base - 1015 * scale;
    body += `<g class="sc-fade" style="animation-delay:0.5s"><line x1="${x0 - 14}" y1="${thrY}" x2="${x0 + 7 * (bw + gap) - gap + 14}" y2="${thrY}" stroke="var(--red)" stroke-width="1.6" stroke-dasharray="6 5"/></g>`;
    days.forEach(([dname, n], i) => {
      const x = x0 + i * (bw + gap), hh = n * scale, bad = n < 1015;
      const fill = bad ? 'color-mix(in srgb, var(--red) 45%, var(--surface))' : 'color-mix(in srgb, var(--accent) 38%, var(--surface))';
      body += `<g class="sc-rise" data-key="${dname.toLowerCase()}" style="animation-delay:${(0.4 + i * 0.08).toFixed(2)}s">`
        + `<rect x="${x}" y="${base - hh}" width="${bw}" height="${hh}" rx="6" fill="${fill}" stroke="var(${bad ? '--red' : '--accent'})" stroke-width="1.2"/>`
        + `<text class="sc-rowname" x="${x + bw / 2}" y="${base - hh - 8}" text-anchor="middle">${n.toLocaleString('en-US')}</text>`
        + `<text class="sc-rowtype" x="${x + bw / 2}" y="${base + 20}" text-anchor="middle">${dname}</text></g>`;
    });
    body += chip(600, 472, 'alert line: 1,015 rows', { icon: 'alert', iconVar: '--red', w: 220, delay: 1.0 });
    body += chip(860, 472, '7-day mean: 2,030', { icon: 'gauge', w: 200, delay: 1.1 });
    body += caption(VW / 2, 560, 'Row tests pass on 620 perfect rows; only a dataset test sees that 1,400 are missing.', { delay: 1.3 });
    return done('A freshness check and a daily row-count chart with one anomalous day');
  }

  /* ── wap: write to staging, audit, publish by swap ─────────────────────── */
  if (view === 'wap') {
    const steps = [['WRITE', 'file', 190], ['AUDIT', 'search', 520], ['PUBLISH', 'check', 850]];
    steps.forEach(([t, ic, x], i) => { body += chip(x, 70, t, { icon: ic, w: 130, delay: 0.1 + i * 0.15 }); });
    body += connector({ x: 255, y: 70, side: 'right' }, { x: 455, y: 70, side: 'left' }, { delay: 0.4 }).svg;
    body += connector({ x: 585, y: 70, side: 'right' }, { x: 785, y: 70, side: 'left' }, { delay: 0.5 }).svg;
    const stg = tableCard(40, 140, { name: 'fct_orders__staging', icon: 'file', tone: 'amber', w: 330, delay: 0.3, cols: [
      { name: 'rows (Sun)', type: '620' },
      { name: 'unique · not_null', type: 'pass' },
      { name: 'relationships', type: 'pass' },
      { name: 'volume vs 7-day', type: '−69%', hot: true },
    ] });
    const prod = tableCard(670, 140, { name: 'fct_orders', icon: 'layers', tone: 'green', w: 330, delay: 0.5, cols: [
      { name: 'rows (Sat)', type: '1,950' },
      { name: 'last publish', type: 'Sat 13:00' },
      { name: 'read by', type: 'dashboard, finance' },
    ] });
    body += stg.svg + prod.svg;
    body += connector({ x: stg.right, y: stg.rowCy(1.5), side: 'right' }, { x: prod.left, y: prod.rowCy(1), side: 'left' }, { label: 'swap if audit passes', delay: 0.9, ghost: true }).svg;
    body += chip(VW / 2, 420, 'ALTER TABLE fct_orders SWAP WITH fct_orders__staging', { icon: 'merge', w: 470, delay: 1.1 });
    body += chip(VW / 2, 470, 'Iceberg: audit branch → fast-forward main', { icon: 'layers', iconVar: '--violet', w: 370, delay: 1.2 });
    body += caption(VW / 2, 540, 'Consumers only ever see audited data — a failed audit leaves yesterday’s good table in place.', { delay: 1.4 });
    return done('Write-audit-publish: a staging table, an audit and an atomic swap');
  }

  /* ── severity: who gets told, and how loudly ───────────────────────────── */
  if (view === 'severity') {
    const g = grid(40, 80, { name: 'tests → severity → routing', icon: 'alert', tone: 'rose', w: 850, delay: 0.1,
      cols: [{ h: 'test', w: 260 }, { h: 'severity', w: 210 }, { h: 'on failure', w: 350 }],
      rows: [
        { key: 's1', c: ['unique(order_id)', 'error', 'block publish · page model owner'] },
        { key: 's2', c: ['amount range 0–1,000', 'error', 'block publish · page model owner'] },
        { key: 's3', c: ['volume vs 7-day mean', 'error', 'block · page checkout on-call'] },
        { key: 's4', c: ['freshness', 'warn 1 h · error 3 h', 'Slack, then page checkout on-call'] },
        { key: 's5', c: ['relationships(customer_id)', 'warn > 0 · error > 10', 'Slack #data-quality'] },
        { key: 's6', c: ['accepted_values(status)', 'warn', 'ticket to checkout team'] },
      ] });
    body += g.svg;
    body += chip(290, 410, 'tier 1: finance, exec metrics', { icon: 'target', iconVar: '--red', w: 290, delay: 0.9 });
    body += chip(750, 410, 'tier 3: exploratory tables', { icon: 'search', w: 270, delay: 1.0 });
    body += caption(290, 448, 'block publish + page', { delay: 1.1 });
    body += caption(750, 448, 'warn only, fix in hours', { delay: 1.15 });
    body += caption(VW / 2, 530, 'Every error-level test is a promise to wake someone. Spend those promises carefully.', { delay: 1.3 });
    return done('A table of tests with their severity and who is paged');
  }

  /* ── myth: all tests green, numbers still wrong ────────────────────────── */
  if (view === 'myth') {
    const tue = grid(30, 100, { name: 'fct_orders · Tue', icon: 'layers', tone: 'accent', w: 400, delay: 0.1,
      cols: [{ h: 'order_id', w: 92 }, { h: 'cust', w: 70 }, { h: 'status', w: 100 }, { h: 'amount_usd', w: 106, r: true }],
      rows: [
        { key: 't1', c: ['1101', '12', 'paid', '2500.00'] },
        { key: 't2', c: ['1102', '7', 'paid', '1850.00'] },
        { key: 't3', c: ['1103', '31', 'refunded', '400.00'] },
      ] });
    body += tue.svg;
    const yml = tableCard(480, 100, { name: 'dbt tests', icon: 'file', tone: 'violet', w: 250, delay: 0.3, cols: [
      { name: 'unique', type: 'pass' },
      { name: 'not_null', type: 'pass' },
      { name: 'accepted_values', type: 'pass' },
      { name: 'relationships', type: 'pass' },
    ] });
    body += yml.svg;
    const val = tableCard(770, 100, { name: 'value tests', icon: 'gauge', tone: 'rose', w: 240, delay: 0.5, cols: [
      { name: 'amount ≤ 1,000', type: '2 rows' },
      { name: 'avg order', type: '×100' },
    ] });
    body += val.svg;
    body += chip(255, 360, 'dashboard: $4.8M on Tuesday', { icon: 'alert', iconVar: '--red', w: 280, delay: 0.9 });
    body += chip(890, 300, 'these would fail', { icon: 'alert', iconVar: '--red', w: 180, delay: 1.0 });
    body += caption(VW / 2, 470, 'Tests prove only what they assert. None of the four asserts what an amount means.', { delay: 1.2 });
    return done('Four green tests over amounts that are a hundred times too large');
  }

  /* ── recap: the layered defence ─────────────────────────────────────────── */
  const cols = [
    ['Produce', 'contract + CI', ['contract v1', 'CI schema check', 'owner on-call']],
    ['Write', 'to staging', ['staging table', 'not read by BI']],
    ['Audit', 'tests run here', ['unique · not_null', 'accepted · relations', 'freshness · volume', 'value ranges']],
    ['Publish', 'atomic swap', ['swap to prod', 'consumers read', 'severity → pager']],
  ];
  cols.forEach(([t, sub, chips], i) => {
    const x = 30 + i * 250;
    body += band(x, 70, 230, 360, t, { sub, delay: 0.1 + i * 0.12 });
    chips.forEach((c, j) => { body += chip(x + 115, 160 + j * 62, c, { w: 196, delay: 0.4 + i * 0.12 + j * 0.06 }); });
  });
  body += caption(VW / 2, 500, 'Promise at the producer, verify before publishing, and route every failure to an owner.', { delay: 1.2 });
  return done('Recap: contract, staging, audit and publish');
}
