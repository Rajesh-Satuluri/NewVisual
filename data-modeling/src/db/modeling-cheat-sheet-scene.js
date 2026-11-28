/* modeling-cheat-sheet-scene.js — the "Data Modeling Cheat Sheet" review scene,
   on the flat schema CANVAS (engine/schema2d.js). A Mastery & Review reference:
   six themed cards, one per step — keys, normalization, relationships,
   dimensional, NoSQL and pick-the-model — each a dense band framed with chips
   (and a small tableCard where a shape helps the reading).

   Motion is CSS, keyed off a fresh mount each step: bands fade in, chips pop,
   cards rise in, connectors self-draw. One fixed snapshot per step.

   Input: a view-snapshot { view, note }.
   Output: { svg, layer, rail, flows, note } (shell contract).

   Views: 'keys', 'normalize', 'relationships', 'dimensional', 'nosql', 'recap'.
   Any unknown view falls through to the 'recap' path. */

import { tableCard, connector, chip, band, caption, assemble, VW } from '../engine/schema2d.js';

/* a titled reference card: a band frame with a stack of one-liner chips */
function refCard(x, y, w, title, sub, rows, delay, iv) {
  const h = 70 + rows.length * 56;
  let s = band(x, y, w, h, title, { sub, delay });
  rows.forEach((r, i) => {
    s += chip(x + w / 2, y + 74 + i * 56, r, { icon: iv[i] ? iv[i].ic : 'chevron', iconVar: iv[i] ? iv[i].v : '--accent', w: w - 44, delay: delay + 0.3 + i * 0.12 });
  });
  return s;
}

export function renderModelingCheatSheetScene(snap, opts = {}) {
  const view = snap.view || 'recap';
  let body = '';

  /* ── keys: natural vs surrogate vs composite ───────────────────────────── */
  if (view === 'keys') {
    body += refCard(100, 120, 500, 'Keys', 'identify a row uniquely', [
      'natural — real-world id (email, ISBN)',
      'surrogate — minted, stable, meaningless',
      'composite — unique only together',
    ], 0.2, [{ ic: 'globe', v: '--amber' }, { ic: 'key', v: '--accent' }, { ic: 'merge', v: '--violet' }]);
    const junc = tableCard(660, 150, {
      name: 'order_items', icon: 'grid', tone: 'violet', w: 290,
      cols: [
        { name: 'order_id', type: 'int', key: true },
        { name: 'product_id', type: 'int', key: true },
        { name: 'qty', type: 'int' },
      ],
    });
    body += junc.svg;
    body += chip(junc.cx, junc.bottom + 40, 'composite PK = both keys', { icon: 'key', iconVar: '--amber', w: 250, delay: 1.3 });
    body += caption(VW / 2, 560, 'Surrogate for a stable primary key, natural as a unique constraint beside it, composite where a row exists only as the pairing of two others.', { delay: 1.6 });
    return assemble({ slug: 'modeling-cheat-sheet', aria: 'Keys reference card: natural, surrogate and composite', body, note: snap.note });
  }

  /* ── normalize: the normal-form rungs, one line each ───────────────────── */
  if (view === 'normalize') {
    const rungs = [
      { t: '1NF', s: 'atomic cells · no repeating groups · a key' },
      { t: '2NF', s: 'no partial dependency on a composite key' },
      { t: '3NF', s: 'no transitive dependency (non-key → non-key)' },
      { t: 'BCNF', s: 'every determinant is a candidate key' },
    ];
    rungs.forEach((r, i) => {
      const y = 120 + i * 80;
      body += band(120, y, 620, 64, r.t, { sub: r.s, delay: 0.2 + i * 0.15 });
      body += chip(840, y + 32, r.t, { icon: 'check', iconVar: '--green', w: 110, delay: 0.5 + i * 0.15 });
    });
    body += caption(VW / 2, 560, 'The key, the whole key, and nothing but the key — 1NF gives the key, 2NF the whole key, 3NF nothing but the key, BCNF tightens the last rung.', { delay: 1.1 });
    return assemble({ slug: 'modeling-cheat-sheet', aria: 'Normalization reference card: 1NF through BCNF', body, note: snap.note });
  }

  /* ── relationships: 1:1 / 1:N / M:N with crow's-foot connectors ────────── */
  if (view === 'relationships') {
    const defs = [
      { y: 130, label: '1 : 1', sub: 'split table · FK + unique', from: 'one', to: 'one', iv: '--accent' },
      { y: 250, label: '1 : N', sub: 'child holds the FK', from: 'one', to: 'many', iv: '--green' },
      { y: 370, label: 'M : N', sub: 'junction table, FK each side', from: 'many', to: 'many', iv: '--violet' },
    ];
    defs.forEach((d, i) => {
      const a = tableCard(130, d.y, { name: 'A', icon: 'app', tone: 'slate', w: 120, delay: 0.2 + i * 0.12, cols: [{ name: 'id', type: 'pk', key: true }] });
      const b = tableCard(500, d.y, { name: 'B', icon: 'app', tone: 'slate', w: 120, delay: 0.25 + i * 0.12, cols: [{ name: 'id', type: 'pk', key: true }] });
      body += a.svg + b.svg;
      body += connector(
        { x: a.right, y: a.rowCy(0), side: 'right' },
        { x: b.left, y: b.rowCy(0), side: 'left' },
        { from: d.from, to: d.to, delay: 0.7 + i * 0.12 }).svg;
      body += chip(760, d.y + 37, d.label, { icon: 'merge', iconVar: d.iv, w: 100, delay: 0.9 + i * 0.12 });
      body += chip(900, d.y + 37, d.sub, { icon: 'chevron', iconVar: '--ink-2', w: 0, delay: 1.0 + i * 0.12 });
    });
    body += caption(VW / 2, 560, 'A bar reads "one", the splayed foot reads "many". Every M:N is two 1:N relationships through a junction table that owns the pairing.', { delay: 1.5 });
    return assemble({ slug: 'modeling-cheat-sheet', aria: 'Relationships reference card: 1:1, 1:N and M:N with crow\'s feet', body, note: snap.note });
  }

  /* ── dimensional: fact / dim / grain + the SCD types ───────────────────── */
  if (view === 'dimensional') {
    const fact = tableCard(90, 160, {
      name: 'fact_sales', icon: 'listOrdered', tone: 'amber', w: 250,
      cols: [
        { name: 'date_key', type: 'fk', fk: true },
        { name: 'customer_key', type: 'fk', fk: true },
        { name: 'amount', type: 'measure', hot: true },
      ],
    });
    const dim = tableCard(430, 170, {
      name: 'dim_customer', icon: 'app', tone: 'accent', w: 230, delay: 0.3,
      cols: [{ name: 'customer_key', type: 'pk', key: true }, { name: 'region', type: 'text' }],
    });
    body += fact.svg + dim.svg;
    body += connector(
      { x: fact.right, y: fact.rowCy(1), side: 'right' },
      { x: dim.left, y: dim.rowCy(0), side: 'left' },
      { from: 'many', to: 'one', delay: 0.9 }).svg;
    body += chip(fact.cx, fact.top - 26, 'grain = one row per sale', { icon: 'target', iconVar: '--amber', w: 250, delay: 1.1 });
    body += band(740, 150, 230, 240, 'SCD types', { sub: 'when a dim attribute changes', delay: 0.6 });
    [
      { t: 'Type 1 · overwrite', iv: '--red' },
      { t: 'Type 2 · new version', iv: '--green' },
      { t: 'Type 3 · prior column', iv: '--violet' },
    ].forEach((r, i) => {
      body += chip(855, 230 + i * 52, r.t, { icon: 'layers', iconVar: r.iv, w: 210, delay: 1.2 + i * 0.12 });
    });
    body += caption(VW / 2, 540, 'Fact = measures plus keys, dimension = context to slice by, grain = what one fact row means. SCD type decides how a changed attribute treats history.', { delay: 1.7 });
    return assemble({ slug: 'modeling-cheat-sheet', aria: 'Dimensional reference card: fact, dimension, grain and SCD types', body, note: snap.note });
  }

  /* ── nosql: access-pattern-first + single-table design ─────────────────── */
  if (view === 'nosql') {
    body += refCard(90, 120, 470, 'NoSQL', 'access-pattern-first', [
      'list the queries first',
      'embed what you read together',
      'reference what you read apart',
    ], 0.2, [{ ic: 'search', v: '--accent' }, { ic: 'merge', v: '--green' }, { ic: 'file', v: '--violet' }]);
    const tbl = tableCard(620, 160, {
      name: 'single-table', icon: 'database', tone: 'violet', w: 340,
      cols: [
        { name: 'PK (partition key)', type: 'CUST#42', key: true },
        { name: 'SK (sort key)', type: 'ORDER#1', hot: true },
        { name: 'SK (sort key)', type: 'ORDER#2', hot: true },
        { name: 'type', type: 'Order' },
      ],
    });
    body += tbl.svg;
    body += chip(tbl.cx, tbl.bottom + 40, 'one item collection, one query', { icon: 'bolt', iconVar: '--violet', w: 290, delay: 1.3 });
    body += caption(VW / 2, 560, 'The queries come first; the schema is their shadow. Single-table packs entities under a partition key, sorted by a sort key, so related items fetch in one read.', { delay: 1.6 });
    return assemble({ slug: 'modeling-cheat-sheet', aria: 'NoSQL reference card: access-pattern-first and single-table design', body, note: snap.note });
  }

  /* ── recap / pick: OLTP vs OLAP, normalize vs denormalize ──────────────── */
  body += band(70, 140, 420, 280, 'OLTP', { sub: 'run the business · writes', delay: 0.2 });
  body += band(550, 140, 420, 280, 'OLAP', { sub: 'report on it · reads', delay: 0.4 });
  [
    { x: 280, y: 215, t: 'normalized schema', ic: 'check', iv: '--green' },
    { x: 280, y: 275, t: 'integrity by keys', ic: 'key', iv: '--amber' },
    { x: 280, y: 335, t: 'write-safe', ic: 'check', iv: '--green' },
  ].forEach(c => { body += chip(c.x, c.y, c.t, { icon: c.ic, iconVar: c.iv, w: 250, delay: 0.8 }); });
  [
    { x: 760, y: 215, t: 'denormalized shapes', ic: 'check', iv: '--green' },
    { x: 760, y: 275, t: 'star · document · view', ic: 'grid', iv: '--accent' },
    { x: 760, y: 335, t: 'read-fast', ic: 'bolt', iv: '--violet' },
  ].forEach(c => { body += chip(c.x, c.y, c.t, { icon: c.ic, iconVar: c.iv, w: 250, delay: 1.0 }); });
  body += caption(VW / 2, 480, 'Normalize for correctness in the system of record; denormalize deliberately where reads dominate. Name the workload, and the rest of the cheat sheet follows.', { delay: 1.5 });
  return assemble({ slug: 'modeling-cheat-sheet', aria: 'Pick-the-model reference card: OLTP versus OLAP', body, note: snap.note });
}
