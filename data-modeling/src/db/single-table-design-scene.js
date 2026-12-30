/* single-table-design-scene.js — "Single-Table Design" on the NoSQL canvas
   (engine/nosql2d.js). The hero is an item collection: heterogeneous items sharing
   a partition key, sorted by sort key, swept by one query in a single read.

   Input: a view-snapshot { view, note }.
   Views: 'items', 'nojoin', 'collection', 'query', 'adjacency', 'txwrite', 'tradeoff', 'recap'.
   Unknown → recap. */

import { itemRow, partition, kvStore, docCard, accessList, sweep, arrow, chip, tag, caption, assemble, VW } from '../engine/nosql2d.js';

/* the heterogeneous items of one table (items view) */
const TABLE_ITEMS = [
  { pk: 'USER#42', sk: 'PROFILE', type: 'User', tone: 'accent', cells: ['name=Ada', 'tier=gold'] },
  { pk: 'USER#42', sk: 'ORDER#1001', type: 'Order', tone: 'violet', cells: ['total=$80', 'status=shipped'] },
  { pk: 'USER#42', sk: 'ORDER#1002', type: 'Order', tone: 'violet', cells: ['total=$20', 'status=new'] },
  { pk: 'PROD#A1', sk: 'PROFILE', type: 'Product', tone: 'green', cells: ['name=Widget', 'price=$40'] },
];

/* give the n-th `<g class="CLS">` group in an svg string a data-key, so lesson
   beats can address one line / row / item as '#key' */
function keyed(svg, cls, keys, hit) {
  let i = 0;
  return svg.replace(new RegExp(`<g class="${cls}"[^>]*>`, 'g'), m => {
    const j = i++, k = keys[j];
    return k ? m.replace(/>$/, ` data-key="${k}">`) + (hit ? hit(j) : '') : m;
  });
}
/* an invisible box spanning a card's full width (a hair wider) at row j, so a
   beat's pulse rings the whole row and its tag lands beside the card */
const rowHit = (card, cyOf, h) => j => `<rect x="${card.x - 5}" y="${cyOf(j) - h / 2}" width="${card.w + 10}" height="${h}" fill="none"/>`;

export function renderSingleTableDesignScene(snap, opts = {}) {
  const view = snap.view || 'recap';
  let body = '';

  /* ── problem: three relational tables + joins ──────────────────────────── */
  if (view === 'nojoin') {
    const users = kvStore(80, 180, { title: 'users', icon: 'grid', tone: 'slate', w: 240, rows: [{ k: 'user_id', v: '42' }, { k: 'name', v: 'Ada' }] });
    const orders = kvStore(400, 165, { title: 'orders', icon: 'grid', tone: 'slate', w: 240, rows: [{ k: 'order_id', v: '1001' }, { k: 'user_id', v: '42' }] });
    const items = kvStore(720, 180, { title: 'order_items', icon: 'grid', tone: 'slate', w: 240, rows: [{ k: 'order_id', v: '1001' }, { k: 'sku', v: 'A1' }] });
    body += keyed(users.svg, 'ns-drop', ['u-uid', 'u-name'], rowHit(users, users.rowCy, 28)) + keyed(orders.svg, 'ns-drop', ['o-oid', 'o-uid'], rowHit(orders, orders.rowCy, 28)) + keyed(items.svg, 'ns-drop', ['i-oid', 'i-sku'], rowHit(items, items.rowCy, 28));
    body += arrow({ x: users.right, y: users.rowCy(0), side: 'right' }, { x: orders.left, y: orders.rowCy(1), side: 'left' }, { label: 'join', delay: 0.9 }).svg;
    body += arrow({ x: orders.right, y: orders.rowCy(0), side: 'right' }, { x: items.left, y: items.rowCy(0), side: 'left' }, { label: 'join', delay: 1.1 }).svg;
    body += chip(VW / 2, 110, 'no join operator in NoSQL', { icon: 'alert', iconVar: '--red', w: 260, delay: 1.4 });
    body += caption(VW / 2, 470, 'The relational read joins three tables — exactly the distributed scatter a scalable store refuses to do.', { delay: 1.6 });
    return assemble({ slug: 'single-table-design', aria: 'Three relational tables joined at read time', body, note: snap.note });
  }

  /* ── items: the one heterogeneous table ────────────────────────────────── */
  if (view === 'items') {
    body += chip(VW / 2, 92, 'one table · AppData', { icon: 'database', delay: 0.3 });
    const IT_KEYS = ['it-user', 'it-o1', 'it-o2', 'it-prod'];
    TABLE_ITEMS.forEach((it, i) => { body += keyed(itemRow(200, 150 + i * 52, { ...it, w: 640, delay: 0.3 + i * 0.12 }).svg, 'ns-drop', [IT_KEYS[i]]); });
    body += caption(VW / 2, 420, 'Users, orders and a product in one table — told apart only by overloaded PK and SK values.', { delay: 1.1 });
    return assemble({ slug: 'single-table-design', aria: 'One table holding heterogeneous item types', body, note: snap.note });
  }

  /* ── adjacency: many-to-many as edge items + an inverted GSI ───────────── */
  if (view === 'adjacency') {
    body += chip(250, 100, 'base table · PK / SK', { icon: 'database', iconVar: '--accent', w: 200, delay: 0.2 });
    body += chip(790, 100, 'GSI1 · inverted: PK ↔ SK', { icon: 'layers', iconVar: '--violet', w: 236, delay: 0.5 });
    const u42 = partition(60, 130, { label: 'PK = USER#42', sub: 'base · Ada', tone: 'accent', w: 380, delay: 0.3, items: [
      { t: 'SK=PROFILE     · name=Ada', tone: 'accent' },
      { t: 'SK=GROUP#db    · role=admin', tone: 'violet' },
      { t: 'SK=GROUP#ml    · role=member', tone: 'violet' },
    ] });
    const u7 = partition(60, 290, { label: 'PK = USER#7', sub: 'base · Bob', tone: 'accent', w: 380, delay: 0.45, items: [
      { t: 'SK=GROUP#db    · role=member', tone: 'violet' },
    ] });
    const gdb = partition(600, 130, { label: 'PK = GROUP#db', sub: 'GSI1 · members', tone: 'violet', w: 380, delay: 0.7, items: [
      { t: 'SK=USER#42     · role=admin', tone: 'accent' },
      { t: 'SK=USER#7      · role=member', tone: 'accent' },
    ] });
    const gml = partition(600, 262, { label: 'PK = GROUP#ml', sub: 'GSI1 · members', tone: 'violet', w: 380, delay: 0.85, items: [
      { t: 'SK=USER#42     · role=member', tone: 'accent' },
    ] });
    body += keyed(u42.svg, 'ns-drop', ['a-prof', 'a-db', 'a-ml']) + keyed(u7.svg, 'ns-drop', ['b-db']);
    body += keyed(gdb.svg, 'ns-drop', ['g-db-42', 'g-db-7']) + keyed(gml.svg, 'ns-drop', ['g-ml-42']);
    body += arrow({ x: u42.right, y: u42.slotCy(1), side: 'right' }, { x: gdb.left, y: gdb.slotCy(0), side: 'left' }, { label: 'keys swapped', delay: 1.2 }).svg;
    body += chip(250, 418, 'groups of USER#42 → base Query', { icon: 'search', iconVar: '--accent', w: 290, delay: 1.4 });
    body += chip(790, 418, 'members of GROUP#db → GSI1 Query', { icon: 'search', iconVar: '--violet', w: 310, delay: 1.5 });
    body += caption(VW / 2, 480, 'One item per membership edge; the inverted index serves the reverse direction. Many-to-many in two Queries, no join.', { delay: 1.7 });
    return assemble({ slug: 'single-table-design', aria: 'A many-to-many adjacency list with an inverted global secondary index', body, note: snap.note });
  }

  /* ── txwrite: conditional puts, a transaction, an optimistic lock ──────── */
  if (view === 'txwrite') {
    body += chip(295, 92, 'all-or-nothing · ≤ 100 items · 2× WCU', { icon: 'lock', iconVar: '--accent', w: 330, delay: 0.2 });
    const tx = docCard(60, 120, { name: 'TransactWriteItems', icon: 'wal', tone: 'accent', w: 470, delay: 0.3, lines: [
      { k: 'Put', v: 'PK=USER#42 · SK=PROFILE' },
      { k: 'if', v: 'attribute_not_exists(PK)', depth: 1 },
      { k: 'Put', v: 'PK=EMAIL#ada@ex.com · SK=EMAIL' },
      { k: 'if', v: 'attribute_not_exists(PK)', depth: 1 },
      { v: '// every condition holds, or nothing is written' },
    ] });
    body += keyed(tx.svg, 'ns-unfold', ['tx-0', 'tx-1', 'tx-2', 'tx-3', 'tx-4']);
    const em = partition(640, 130, { label: 'PK = EMAIL#ada@ex.com', sub: 'uniqueness item', tone: 'green', w: 340, delay: 0.7, items: [
      { t: 'SK=EMAIL  · owner=USER#42', tone: 'green' },
    ] });
    body += keyed(em.svg, 'ns-drop', ['em-0']);
    body += chip(810, 262, 'signup USER#77 · same email', { icon: 'alert', iconVar: '--red', w: 250, delay: 1.0 });
    const lk = kvStore(60, 350, { title: 'optimistic lock · USER#42', icon: 'lock', tone: 'violet', w: 470, keyW: 150, delay: 0.9, rows: [
      { k: 'version = 3', v: 'name=Ada · tier=gold' },
      { k: 'update if', v: 'version = :expected (3)', hot: true },
    ] });
    body += keyed(lk.svg, 'ns-drop', ['lk-v', 'lk-c'], rowHit(lk, lk.rowCy, 28));
    body += chip(810, 409, 'stale version → re-read, retry', { icon: 'alert', iconVar: '--amber', w: 270, delay: 1.3 });
    body += caption(VW / 2, 522, 'Conditions make writes safe: create-once, unique email via a second item, and a version check against lost updates.', { delay: 1.6 });
    return assemble({ slug: 'single-table-design', aria: 'Conditional writes, a transaction and an optimistic lock', body, note: snap.note });
  }

  /* ── collection / query / recap: the item collection in one partition ──── */
  if (view === 'collection' || view === 'query' || view === 'recap') {
    const part = partition(360, 120, {
      label: 'PK = USER#42', sub: 'one partition', tone: 'accent', w: 320, delay: 0.3,
      items: [
        { t: 'SK=PROFILE      · Ada, gold', tone: 'accent' },
        { t: 'SK=ORDER#1001   · $80 shipped', tone: 'violet' },
        { t: 'SK=ORDER#1002   · $20 new', tone: 'violet' },
      ],
    });
    body += keyed(part.svg, 'ns-drop', ['c-profile', 'c-o1', 'c-o2']);
    if (view === 'collection') {
      body += chip(part.right + 130, part.slotCy(0), 'sorted by SK', { icon: 'layers', iconVar: '--accent', w: 164, delay: 1.0 });
      body += tag(part.cx, part.top - 22, 'item collection', { tone: 'violet', delay: 1.2 });
      body += caption(VW / 2, part.bottom + 40, 'Profile and both orders share PK=USER#42 — stored contiguously, sorted by sort key.', { delay: 1.4 });
    } else {
      const sweepTop = part.slotCy(0) - 17;
      body += sweep(372, sweepTop, 296, part.bottom - sweepTop - 10, { delay: 1.1 });
      body += chip(part.cx, part.top - 22, 'Query  PK = USER#42', { icon: 'search', iconVar: '--accent', w: 230, delay: 1.45 });
      const msg = view === 'recap' ? 'one read · zero joins · 3 items' : 'one read, zero joins';
      body += chip(VW / 2, part.bottom + 28, msg, { icon: 'bolt', iconVar: '--green', w: 300, delay: 1.5 });
      body += caption(VW / 2, part.bottom + 68, 'A single query sweeps the whole collection — the join, pre-computed by the choice of partition key.', { delay: 1.7 });
    }
    return assemble({ slug: 'single-table-design', aria: 'An item collection swept by one query', body, note: snap.note });
  }

  /* ── tradeoff: known patterns fast, unplanned ones expensive ───────────── */
  const al = accessList(90, 150, {
    title: 'Access patterns — fixed up front', tone: 'accent', w: 380, delay: 0.3,
    patterns: [
      { t: 'get user + orders  (PK=USER#42)', done: true },
      { t: 'get product by id  (PK=PROD#A1)', done: true },
      { t: 'get order by id    (SK=ORDER#…)', done: true },
      { t: 'orders by status   — not planned', done: false, hot: true },
    ],
  });
  body += keyed(al.svg, 'ns-unfold', ['ap-0', 'ap-1', 'ap-2', 'ap-3'], rowHit(al, al.rowCy, 26));
  const part = partition(560, 150, {
    label: 'encoded keys', sub: 'opaque', tone: 'rose', w: 300, delay: 0.5,
    items: [{ t: 'USER#42 / ORDER#1001', tone: 'slate' }, { t: 'needs a data dictionary', tone: 'rose', hot: true }],
  });
  body += keyed(part.svg, 'ns-drop', ['k-0', 'k-1']);
  body += chip(710, 360, 'new pattern → index or migration', { icon: 'alert', iconVar: '--amber', w: 300, delay: 1.3 });
  body += caption(VW / 2, 500, 'Known patterns are instant; a query the key design never anticipated needs a secondary index or a key migration.', { delay: 1.6 });
  return assemble({ slug: 'single-table-design', aria: 'The rigidity tradeoff of single-table design', body, note: snap.note });
}
