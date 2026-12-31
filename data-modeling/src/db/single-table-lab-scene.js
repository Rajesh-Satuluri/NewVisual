/* single-table-lab-scene.js — the "Single-Table Design Lab" scene, on the NoSQL
   canvas (engine/nosql2d.js). One running scenario: an e-commerce app moves from
   three normalized relational tables to ONE DynamoDB-style table, and a user plus
   all their orders come back in a single read over an item collection.

   Motion is CSS, keyed off a fresh mount each step: cards rise in, items drop and
   settle, a query sweep reveals the collection, routing arrows self-draw.

   Input: a view-snapshot { view, note }.
   Output: { svg, layer, rail, flows, note } (shell contract).

   Views: 'relational', 'patterns', 'table', 'query', 'tradeoff', 'patternmap', 'recap'.
   Any unknown view falls through to the 'recap' path. */

import { itemRow, kvStore, partition, accessList, sweep, arrow, chip, tag, band, caption, assemble, VW } from '../engine/nosql2d.js';

/* the heterogeneous items of the single table (table view) */
const TABLE_ITEMS = [
  { pk: 'USER#42', sk: 'ORDER#1001', type: 'Order', tone: 'violet', cells: ['total=$80', 'status=shipped'] },
  { pk: 'USER#42', sk: 'ORDER#1002', type: 'Order', tone: 'violet', cells: ['total=$20', 'status=new'] },
  { pk: 'USER#42', sk: 'PROFILE', type: 'User', tone: 'accent', cells: ['name=Ada', 'tier=gold'] },
  { pk: 'PROD#A1', sk: 'PROFILE', type: 'Product', tone: 'green', cells: ['name=Widget', 'price=$40'] },
];

export function renderSingleTableLabScene(snap, opts = {}) {
  const view = snap.view || 'recap';
  let body = '';

  /* ── relational: three normalized tables joined on every read ──────────── */
  if (view === 'relational') {
    const users = kvStore(80, 190, { title: 'users', icon: 'grid', tone: 'slate', w: 250, delay: 0.3, rows: [{ k: 'user_id', v: '42' }, { k: 'name', v: 'Ada' }] });
    const orders = kvStore(395, 175, { title: 'orders', icon: 'grid', tone: 'slate', w: 250, delay: 0.5, rows: [{ k: 'order_id', v: '1001' }, { k: 'user_id', v: '42' }] });
    const items = kvStore(710, 190, { title: 'order_items', icon: 'grid', tone: 'slate', w: 250, delay: 0.7, rows: [{ k: 'order_id', v: '1001' }, { k: 'sku', v: 'A1' }] });
    body += users.svg + orders.svg + items.svg;
    body += arrow({ x: users.right, y: users.rowCy(0), side: 'right' }, { x: orders.left, y: orders.rowCy(1), side: 'left' }, { label: 'join', delay: 1.0 }).svg;
    body += arrow({ x: orders.right, y: orders.rowCy(0), side: 'right' }, { x: items.left, y: items.rowCy(0), side: 'left' }, { label: 'join', delay: 1.2 }).svg;
    body += chip(VW / 2, 110, 'no join operator in NoSQL', { icon: 'alert', iconVar: '--red', w: 272, delay: 1.5 });
    body += caption(VW / 2, 470, 'The relational read joins three tables — exactly the distributed scatter a scalable key-value store refuses to do.', { delay: 1.7 });
    return assemble({ slug: 'single-table-lab', aria: 'Three normalized relational tables joined on every read', body, note: snap.note });
  }

  /* ── patterns: the access patterns the app actually runs ───────────────── */
  if (view === 'patterns') {
    const al = accessList(90, 150, {
      title: 'Access patterns — the spec', tone: 'accent', w: 420, delay: 0.3,
      patterns: [
        { t: 'get user + all their orders', hot: true },
        { t: 'get one order by id' },
        { t: 'get a product by id' },
      ],
    });
    body += al.svg;
    const band1 = band(560, 160, 390, 150, 'Query-first', { sub: 'the queries are the specification, not the entities', delay: 0.6 });
    body += band1;
    body += chip(755, 250, 'design to these reads', { icon: 'target', iconVar: '--accent', w: 238, delay: 1.1 });
    body += tag(755, 300, '3 patterns', { tone: 'violet', delay: 1.3 });
    body += caption(VW / 2, 470, 'List every read the app runs first. That short list, not the normalized entities, is the contract the one table must satisfy.', { delay: 1.5 });
    return assemble({ slug: 'single-table-lab', aria: 'The access patterns the app runs, driving the model', body, note: snap.note });
  }

  /* ── table: one heterogeneous table, overloaded composite keys ─────────── */
  if (view === 'table') {
    body += chip(VW / 2, 92, 'one table · AppData', { icon: 'database', delay: 0.3 });
    TABLE_ITEMS.forEach((it, i) => { body += itemRow(200, 150 + i * 52, { ...it, w: 640, delay: 0.4 + i * 0.13 }).svg; });
    body += chip(VW / 2, 400, 'User · Order · Product share one key-space', { icon: 'layers', iconVar: '--violet', w: 388, delay: 1.2 });
    body += caption(VW / 2, 450, 'Heterogeneous items told apart by overloaded PK and SK values — and a user and their orders share PK = USER#42.', { delay: 1.4 });
    return assemble({ slug: 'single-table-lab', aria: 'One heterogeneous table with overloaded composite keys', body, note: snap.note });
  }

  /* ── query: one Query sweeps the item collection in a single read ──────── */
  if (view === 'query') {
    const part = partition(360, 120, {
      label: 'PK = USER#42', sub: 'item collection', tone: 'accent', w: 320, delay: 0.3,
      items: [
        { t: 'SK=ORDER#1001   · $80 shipped', tone: 'violet' },
        { t: 'SK=ORDER#1002   · $20 new', tone: 'violet' },
        { t: 'SK=PROFILE      · Ada, gold', tone: 'accent' },
      ],
    });
    body += part.svg;
    const sweepTop = part.slotCy(0) - 17;
    body += sweep(372, sweepTop, 296, part.bottom - sweepTop - 10, { delay: 1.1 });
    body += chip(part.cx, part.top - 22, 'Query  PK = USER#42', { icon: 'search', iconVar: '--accent', w: 230, delay: 1.45 });
    body += chip(part.right + 140, part.slotCy(1), 'one read · zero joins', { icon: 'bolt', iconVar: '--green', w: 236, delay: 1.3 });
    body += caption(VW / 2, part.bottom + 40, 'A single query sweeps the contiguous SK run — user and both orders come back together, the join pre-computed by the partition key.', { delay: 1.6 });
    return assemble({ slug: 'single-table-lab', aria: 'A single query sweeping an item collection in one read', body, note: snap.note });
  }

  /* ── tradeoff: planned patterns fast, unplanned ones expensive ─────────── */
  if (view === 'tradeoff') {
    const al = accessList(90, 150, {
      title: 'Access patterns', tone: 'accent', w: 380, delay: 0.3,
      patterns: [
        { t: 'get user + orders  (PK=USER#42)', done: true },
        { t: 'get product by id  (PK=PROD#A1)', done: true },
        { t: 'orders by status   — not planned', done: false, hot: true },
      ],
    });
    body += al.svg;
    const part = partition(560, 150, {
      label: 'encoded keys', sub: 'opaque', tone: 'rose', w: 300, delay: 0.5,
      items: [{ t: 'USER#42 / ORDER#1001', tone: 'slate' }, { t: 'needs a data dictionary', tone: 'rose', hot: true }],
    });
    body += part.svg;
    body += chip(710, 360, 'new pattern → index or migration', { icon: 'alert', iconVar: '--amber', w: 300, delay: 1.3 });
    body += caption(VW / 2, 500, 'Planned patterns are instant; a query the key design never anticipated needs a secondary index or a key migration.', { delay: 1.6 });
    return assemble({ slug: 'single-table-lab', aria: 'The rigidity tradeoff of single-table design', body, note: snap.note });
  }

  /* ── patternmap: every access pattern → the one request that serves it ── */
  if (view === 'patternmap') {
    const map = kvStore(80, 112, {
      title: 'pattern → one request', icon: 'target', tone: 'accent', w: 790, keyW: 300, delay: 0.3,
      rows: [
        { k: 'user + all orders', v: 'Query  PK=USER#42' },
        { k: 'orders, newest first', v: 'Query  PK=USER#42 · ORDER# · desc' },
        { k: 'product by id', v: 'GetItem  PK=PROD#A1, SK=PROFILE' },
        { k: 'order by id alone', v: 'Query  GSI1PK=ORDER#1001' },
        { k: 'orders by status', v: 'Query  GSI2PK=STATUS#new' },
      ],
    });
    body += map.svg;
    body += tag(map.right + 44, map.rowCy(3), 'GSI1', { tone: 'violet', delay: 1.2 });
    body += tag(map.right + 44, map.rowCy(4), 'GSI2', { tone: 'violet', delay: 1.3 });
    body += chip(300, map.bottom + 44, 'base table: 3 of 5', { icon: 'database', iconVar: '--accent', w: 210, delay: 1.5 });
    body += chip(620, map.bottom + 44, 'no Scan anywhere', { icon: 'check', iconVar: '--green', w: 200, delay: 1.7 });
    body += caption(VW / 2, map.bottom + 110, 'Walk every pattern on sample items: each one is a single Query or GetItem, on the table or on an index.', { delay: 1.9 });
    return assemble({ slug: 'single-table-lab', aria: 'Every access pattern mapped to the one request that serves it', body, note: snap.note });
  }

  /* ── recap: the method, one line per idea ──────────────────────────────── */
  const IDEAS = [
    { label: 'List the access patterns', sub: 'the queries are the spec — not the normalized entities', ic: 'target', iv: '--accent' },
    { label: 'One table, overloaded keys', sub: 'composite PK/SK hold User, Order, Product in one key-space', ic: 'layers', iv: '--violet' },
    { label: 'One read per planned pattern', sub: 'shared partition key co-locates the rows a query sweeps', ic: 'bolt', iv: '--green' },
  ];
  const top = 120, h = 100, gap = 22;
  IDEAS.forEach((t, k) => {
    const y = top + k * (h + gap);
    const d = k * 0.18;
    body += band(90, y, VW - 320, h, t.label, { sub: t.sub, delay: d });
    body += chip(VW - 170, y + h / 2, 'step ' + (k + 1), { icon: t.ic, iconVar: t.iv, w: 120, delay: d + 0.25 });
  });
  body += caption(VW / 2, 560, 'Model to the queries you committed to: one-read speed for planned patterns, traded against cheap flexibility for everything else.', { delay: 0.9 });
  return assemble({ slug: 'single-table-lab', aria: 'Recap of the single-table design method', body, note: snap.note });
}
