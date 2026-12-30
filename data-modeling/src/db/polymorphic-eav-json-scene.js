/* polymorphic-eav-json-scene.js — the "Polymorphism, EAV & JSON" scene, on the
   flat schema canvas (engine/schema2d.js). Comments that can hang off posts or
   photos (posts 12, 15; photos 77, 80), then products whose attributes differ
   by kind (501 T-shirt: red, M; 502 Laptop: 16 GB, M3) — modelled as a
   polymorphic pair, an exclusive arc, a shared supertype, EAV rows, a JSONB
   document with a GIN index, and generated columns.

   Input: a view-snapshot { view, note }.
   Output: { svg, layer, rail, flows, note } (shell contract).

   Views: 'poly', 'nofk', 'arc', 'super', 'eav', 'pivot', 'jsonb',
   'generated', 'recap'. Unknown views fall through to 'recap'. */

import { tableCard, connector, chip, caption, assemble, VW } from '../engine/schema2d.js';

const SLUG = 'polymorphic-eav-json';

/* the UI fonts turn "->" into an arrow ligature; JSON operators must read as typed */
const noLig = (svg) => svg.replace(/class="(sc-rowtype|sc-chip__t|sc-rowname)"/g, 'class="$1" style="font-variant-ligatures:none"');

/* mark rows of a card as ghosts (placeholders a beat can `fill`) */
function ghostRows(card, idxs) {
  let i = -1;
  card.svg = card.svg.replace(/<g class="sc-row"/g, m => { i++; return idxs.includes(i) ? '<g class="sc-row is-ghost"' : m; });
  return card;
}

const posts = (x, y, d = 0.15) => tableCard(x, y, { name: 'posts', icon: 'file', tone: 'accent', w: 330, delay: d,
  cols: [{ name: '12', type: 'Launch notes', key: true }, { name: '15', type: 'Pricing update', key: true }] });
const photos = (x, y, d = 0.25, extra = []) => tableCard(x, y, { name: 'photos', icon: 'grid', tone: 'violet', w: 330, delay: d,
  cols: [{ name: '77', type: 'sunset.jpg', key: true }, { name: '80', type: 'team.jpg', key: true }, ...extra] });

export function renderPolymorphicEavJsonScene(snap) {
  const view = snap.view || 'recap';
  let body = '';
  const done = (aria) => assemble({ slug: SLUG, aria, body: noLig(body), note: snap.note });

  /* ── poly: commentable_type + commentable_id ──────────────────────────── */
  if (view === 'poly') {
    const schema = tableCard(40, 50, { name: 'comments', icon: 'scroll', tone: 'green', w: 400, delay: 0,
      cols: [
        { name: 'id', type: 'bigint', key: true },
        { name: 'commentable_type', type: 'text', hot: true },
        { name: 'commentable_id', type: 'bigint', hot: true },
        { name: 'body', type: 'text' },
      ] });
    const rows = tableCard(40, 270, { name: 'comment rows', icon: 'listOrdered', tone: 'green', w: 400, delay: 0.2,
      cols: [
        { name: '1 · Post · 12', type: 'Nice launch!' },
        { name: '2 · Photo · 77', type: 'Great light' },
        { name: '3 · Photo · 80', type: 'Who is that?' },
      ] });
    const p = posts(660, 60), ph = photos(660, 250);
    body += schema.svg + rows.svg + p.svg + ph.svg;
    body += connector({ x: rows.right, y: rows.rowCy(0), side: 'right' }, { x: p.left, y: p.rowCy(0), side: 'left' }, { ghost: true, delay: 0.7 }).svg;
    body += connector({ x: rows.right, y: rows.rowCy(1), side: 'right' }, { x: ph.left, y: ph.rowCy(0), side: 'left' }, { ghost: true, delay: 0.8 }).svg;
    body += connector({ x: rows.right, y: rows.rowCy(2), side: 'right' }, { x: ph.left, y: ph.rowCy(1), side: 'left' }, { ghost: true, delay: 0.9 }).svg;
    body += chip(825, 420, 'type picks the table', { icon: 'split', iconVar: '--amber', w: 220, delay: 1.0 });
    body += chip(290, 470, 'belongs_to :commentable, polymorphic: true', { icon: 'bolt', iconVar: '--accent', w: 400, delay: 1.1 });
    body += chip(800, 470, 'one comments table for every type', { icon: 'check', iconVar: '--green', w: 320, delay: 1.2 });
    body += caption(VW / 2, 530, 'Two columns point anywhere: a type name says which table, an id says which row.', { delay: 1.4 });
    return done('A polymorphic comments table pointing at posts and photos');
  }

  /* ── nofk: no foreign key, so orphans and typos get in ─────────────────── */
  if (view === 'nofk') {
    const rows = tableCard(40, 60, { name: 'comment rows', icon: 'listOrdered', tone: 'rose', w: 420, delay: 0,
      cols: [
        { name: '1 · Post · 12', type: 'Nice launch!' },
        { name: '2 · Photo · 77', type: 'Great light' },
        { name: '3 · Photo · 80', type: 'Who is that?' },
        { name: '4 · Photo · 99', type: 'Love it', hot: true },
        { name: '5 · Phto · 77', type: 'Wow', hot: true },
      ] });
    const p = posts(660, 40);
    const ph = ghostRows(photos(660, 190, 0.25, [{ name: '99', type: 'deleted', key: true }]), [2]);
    body += rows.svg + p.svg + ph.svg;
    body += connector({ x: rows.right, y: rows.rowCy(3), side: 'right' }, { x: ph.left, y: ph.rowCy(2), side: 'left' }, { ghost: true, delay: 0.7 }).svg;
    body += chip(250, 380, 'no FOREIGN KEY: the target table varies', { icon: 'alert', iconVar: '--red', w: 360, delay: 0.8 });
    body += chip(825, 400, 'DELETE photo 99 → comment 4 orphaned', { icon: 'trash', iconVar: '--red', w: 340, delay: 0.9 });
    body += chip(250, 435, "'Phto' is just a string", { icon: 'alert', iconVar: '--amber', w: 230, delay: 1.0 });
    body += chip(VW / 2, 490, 'feed query: LEFT JOIN posts … LEFT JOIN photos … CASE type', { icon: 'merge', iconVar: '--accent', w: 500, delay: 1.1 });
    body += caption(VW / 2, 545, 'Nothing in the database checks that type and id name a real row: integrity lives only in application code.', { delay: 1.3 });
    return done('Polymorphic rows with no foreign key: an orphan and a typo');
  }

  /* ── arc: one nullable FK per target + CHECK exactly one ───────────────── */
  if (view === 'arc') {
    const schema = tableCard(40, 50, { name: 'comments', icon: 'scroll', tone: 'green', w: 360, delay: 0,
      cols: [
        { name: 'id', type: 'bigint', key: true },
        { name: 'post_id', type: 'bigint NULL', fk: true, hot: true },
        { name: 'photo_id', type: 'bigint NULL', fk: true, hot: true },
        { name: 'body', type: 'text' },
      ] });
    const p = posts(670, 30), ph = photos(670, 180);
    body += schema.svg + p.svg + ph.svg;
    body += connector({ x: schema.right, y: schema.rowCy(1), side: 'right' }, { x: p.left, y: p.rowCy(0), side: 'left' },
      { from: 'many', to: 'one', label: 'FK → posts', delay: 0.6 }).svg;
    body += connector({ x: schema.right, y: schema.rowCy(2), side: 'right' }, { x: ph.left, y: ph.rowCy(0), side: 'left' },
      { from: 'many', to: 'one', label: 'FK → photos', delay: 0.7 }).svg;
    const rows = tableCard(40, 290, { name: 'comment rows', icon: 'listOrdered', tone: 'green', w: 360, delay: 0.4,
      cols: [
        { name: '1 · post_id 12', type: 'photo_id NULL' },
        { name: '2 · photo_id 77', type: 'post_id NULL' },
        { name: '3 · photo_id 80', type: 'post_id NULL' },
      ] });
    body += rows.svg;
    body += chip(745, 340, 'CHECK (num_nonnulls(post_id, photo_id) = 1)', { icon: 'check', iconVar: '--green', w: 410, delay: 0.9 });
    body += chip(745, 395, 'INSERT (4, NULL, NULL) → CHECK fails', { icon: 'alert', iconVar: '--red', w: 340, delay: 1.0 });
    body += chip(745, 450, 'INSERT photo_id 99 → FK fails', { icon: 'lock', iconVar: '--red', w: 290, delay: 1.1 });
    body += chip(220, 485, 'new type = new column', { icon: 'grid', iconVar: '--amber', w: 230, delay: 1.2 });
    body += caption(VW / 2, 545, 'An exclusive arc: one real foreign key per target, and a CHECK that exactly one of them is set.', { delay: 1.4 });
    return done('An exclusive arc: nullable foreign keys plus a CHECK');
  }

  /* ── super: a shared commentables supertype ───────────────────────────── */
  if (view === 'super') {
    const sup = tableCard(370, 40, { name: 'commentables', icon: 'layers', tone: 'amber', w: 300, delay: 0,
      cols: [
        { name: '12', type: 'post', key: true },
        { name: '77', type: 'photo', key: true },
        { name: '80', type: 'photo', key: true },
      ] });
    const p = tableCard(40, 250, { name: 'posts', icon: 'file', tone: 'accent', w: 280, delay: 0.2,
      cols: [{ name: '12', type: 'Launch notes', fk: true }] });
    const ph = tableCard(40, 370, { name: 'photos', icon: 'grid', tone: 'violet', w: 280, delay: 0.3,
      cols: [{ name: '77', type: 'sunset.jpg', fk: true }, { name: '80', type: 'team.jpg', fk: true }] });
    const c = tableCard(720, 250, { name: 'comments', icon: 'scroll', tone: 'green', w: 280, delay: 0.4,
      cols: [
        { name: '1 → 12', type: 'commentable_id', fk: true },
        { name: '2 → 77', type: 'commentable_id', fk: true },
        { name: '3 → 80', type: 'commentable_id', fk: true },
      ] });
    body += sup.svg + p.svg + ph.svg + c.svg;
    body += connector({ x: p.right, y: p.rowCy(0), side: 'right' }, { x: sup.left, y: sup.rowCy(0), side: 'left' }, { to: 'one', delay: 0.6 }).svg;
    body += connector({ x: ph.right, y: ph.rowCy(0), side: 'right' }, { x: sup.left, y: sup.rowCy(1), side: 'left' }, { to: 'one', delay: 0.7 }).svg;
    body += connector({ x: c.left, y: c.rowCy(0), side: 'left' }, { x: sup.right, y: sup.rowCy(0), side: 'right' }, { from: 'many', to: 'one', delay: 0.8 }).svg;
    body += chip(520, 260, 'id PK = FK to commentables', { icon: 'key', iconVar: '--amber', w: 260, delay: 1.0 });
    body += chip(860, 430, 'one FK, any number of types', { icon: 'check', iconVar: '--green', w: 270, delay: 1.1 });
    body += chip(560, 485, 'more: Supertype / Subtype lesson', { icon: 'layers', iconVar: '--ink-2', w: 300, delay: 1.2 });
    body += caption(VW / 2, 545, 'Every commentable thing first gets a row in commentables; comments reference that one table.', { delay: 1.4 });
    return done('A shared supertype table that comments reference with one foreign key');
  }

  /* ── eav: entity-attribute-value rows ─────────────────────────────────── */
  if (view === 'eav') {
    const prod = tableCard(40, 50, { name: 'products', icon: 'database', tone: 'accent', w: 300, delay: 0,
      cols: [{ name: '501', type: 'T-shirt', key: true }, { name: '502', type: 'Laptop', key: true }] });
    const eav = tableCard(430, 50, { name: 'product_attrs', icon: 'listOrdered', tone: 'amber', w: 340, delay: 0.2,
      cols: [
        { name: '501 · color', type: 'red' },
        { name: '501 · size', type: 'M' },
        { name: '502 · ram_gb', type: '16' },
        { name: '502 · cpu', type: 'M3' },
      ] });
    body += prod.svg + eav.svg;
    body += connector({ x: prod.right, y: prod.rowCy(0), side: 'right' }, { x: eav.left, y: eav.rowCy(0), side: 'left' },
      { from: 'one', to: 'many', delay: 0.5 }).svg;
    body += chip(600, 250, 'entity_id · attribute · value text', { icon: 'grid', iconVar: '--amber', w: 320, delay: 0.6 });
    const piv = tableCard(40, 300, { name: 'pivoted back', icon: 'grid', tone: 'slate', w: 420, delay: 0.5,
      cols: [
        { name: '501 · T-shirt', type: 'color red · size M' },
        { name: '502 · Laptop', type: 'ram_gb 16 · cpu M3' },
      ] });
    body += piv.svg;
    body += chip(770, 330, 'red AND size M → 2 joins', { icon: 'merge', iconVar: '--accent', w: 250, delay: 0.8 });
    body += chip(770, 385, "value is text: '16' or 'sixteen'", { icon: 'alert', iconVar: '--red', w: 300, delay: 0.9 });
    body += chip(770, 440, 'no NOT NULL or FK per attribute', { icon: 'alert', iconVar: '--amber', w: 300, delay: 1.0 });
    body += caption(VW / 2, 520, 'EAV turns columns into rows: any attribute fits, but every query has to rebuild the row.', { delay: 1.2 });
    return done('Entity-attribute-value rows for products with different attributes');
  }

  /* ── pivot: what the EAV query costs ──────────────────────────────────── */
  if (view === 'pivot') {
    const q = tableCard(40, 40, { name: 'red T-shirts in size M', icon: 'search', tone: 'accent', w: 500, delay: 0,
      cols: [
        { name: 'FROM products p', type: '' },
        { name: 'JOIN product_attrs c', type: "c.attribute = 'color'", hot: true },
        { name: 'JOIN product_attrs s', type: "s.attribute = 'size'", hot: true },
        { name: 'WHERE', type: "c.value = 'red' AND s.value = 'M'" },
      ] });
    body += q.svg;
    body += chip(800, 70, '1,000,000 products × 20 attributes', { icon: 'database', iconVar: '--accent', w: 320, delay: 0.5 });
    body += chip(800, 125, '= 20,000,000 EAV rows', { icon: 'listOrdered', iconVar: '--amber', w: 240, delay: 0.6 });
    body += chip(800, 180, '≈ 52 B per row → ≈ 1.04 GB heap', { icon: 'layers', iconVar: '--red', w: 320, delay: 0.7 });
    body += chip(290, 260, 'k attributes → k copies of product_attrs', { icon: 'merge', iconVar: '--amber', w: 380, delay: 0.8 });
    body += chip(800, 260, 'JSONB: 1,000,000 rows, one @> test', { icon: 'check', iconVar: '--green', w: 330, delay: 0.9 });
    const piv = tableCard(40, 310, { name: 'pivot: one row per product', icon: 'grid', tone: 'slate', w: 500, delay: 0.6,
      cols: [
        { name: 'color', type: "max(value) FILTER (WHERE attribute = 'color')" },
        { name: 'size', type: "max(value) FILTER (WHERE attribute = 'size')" },
        { name: 'GROUP BY entity_id', type: 'reads all 20 rows of each product' },
      ] });
    body += piv.svg;
    body += caption(VW / 2, 530, 'Each attribute you filter on is another self-join; each row you show is a GROUP BY over 20 rows.', { delay: 1.2 });
    return done('The query and storage cost of EAV');
  }

  /* ── jsonb: one document column + a GIN index ─────────────────────────── */
  if (view === 'jsonb') {
    const prod = tableCard(40, 50, { name: 'products', icon: 'database', tone: 'accent', w: 470, delay: 0,
      cols: [
        { name: '501 · T-shirt', type: '{"color": "red", "size": "M"}' },
        { name: '502 · Laptop', type: '{"ram_gb": 16, "cpu": "M3"}' },
      ] });
    const ops = tableCard(600, 50, { name: 'GIN operator classes', icon: 'search', tone: 'violet', w: 400, delay: 0.3,
      cols: [
        { name: 'jsonb_ops (default)', type: '?  ?|  ?&  @>  @?  @@' },
        { name: 'jsonb_path_ops', type: '@>  @?  @@' },
        { name: 'path_ops index', type: 'smaller, faster @>' },
      ] });
    body += prod.svg + ops.svg;
    body += chip(275, 210, 'CREATE INDEX ON products USING gin (attrs jsonb_path_ops)', { icon: 'key', iconVar: '--amber', w: 490, delay: 0.6 });
    body += chip(275, 265, `WHERE attrs @> '{"color": "red", "size": "M"}'`, { icon: 'search', iconVar: '--accent', w: 410, delay: 0.7 });
    body += chip(800, 265, "attrs ? 'color' needs jsonb_ops", { icon: 'alert', iconVar: '--amber', w: 290, delay: 0.8 });
    body += chip(VW / 2, 340, "attrs->>'brand' = 'Acme' → no GIN: B-tree on the expression", { icon: 'alert', iconVar: '--red', w: 520, delay: 0.9 });
    body += chip(VW / 2, 400, 'one row per product, no joins, JSON types', { icon: 'check', iconVar: '--green', w: 380, delay: 1.0 });
    body += caption(VW / 2, 480, 'A jsonb column holds each product’s own attributes; a GIN index answers containment searches.', { delay: 1.2 });
    return done('A JSONB attributes column with a GIN index');
  }

  /* ── generated: the schema moves into code; pull hot keys back out ────── */
  if (view === 'generated') {
    const prod = tableCard(40, 50, { name: 'products', icon: 'database', tone: 'accent', w: 480, delay: 0,
      cols: [
        { name: 'id', type: 'bigint', key: true },
        { name: 'attrs', type: 'jsonb' },
        { name: 'size text', type: "GENERATED (attrs->>'size')", hot: true },
        { name: 'ram_gb int', type: "GENERATED ((attrs->>'ram_gb')::int)", hot: true },
      ] });
    body += prod.svg;
    body += chip(800, 70, 'v1 app writes {"ram_gb": 16}', { icon: 'bolt', iconVar: '--accent', w: 290, delay: 0.4 });
    body += chip(800, 125, 'v2 app writes {"ramGb": "16GB"}', { icon: 'bolt', iconVar: '--amber', w: 310, delay: 0.5 });
    body += chip(800, 180, 'every reader guesses the shape', { icon: 'alert', iconVar: '--red', w: 300, delay: 0.6 });
    body += chip(280, 270, 'CREATE INDEX ON products (ram_gb)', { icon: 'key', iconVar: '--amber', w: 330, delay: 0.8 });
    body += chip(780, 270, 'INSERT {"ram_gb": "sixteen"} → ERROR', { icon: 'alert', iconVar: '--red', w: 360, delay: 0.9 });
    body += chip(VW / 2, 340, "CHECK (jsonb_typeof(attrs->'ram_gb') = 'number')", { icon: 'check', iconVar: '--green', w: 450, delay: 1.0 });
    body += caption(VW / 2, 420, 'Hot keys become typed, indexed columns; the rest stays flexible, guarded by CHECKs.', { delay: 1.2 });
    return done('Generated columns promote hot JSON keys into typed columns');
  }

  /* ── recap ─────────────────────────────────────────────────────────────── */
  const card = tableCard(190, 60, { name: 'one thing, many shapes', icon: 'layers', tone: 'accent', w: 660, delay: 0,
    cols: [
      { name: 'polymorphic type + id', type: 'simple · no FK, orphans' },
      { name: 'exclusive arc', type: 'real FKs · a column per type' },
      { name: 'shared supertype', type: 'one FK · one extra table' },
      { name: 'EAV', type: 'any attribute · joins, text values' },
      { name: 'JSONB + GIN', type: 'one row · containment search' },
      { name: 'generated columns', type: 'hot keys typed and B-tree indexed' },
    ] });
  body += card.svg;
  body += caption(VW / 2, card.bottom + 60, 'Keep integrity in the database where you can; move only the truly variable part into JSON.', { delay: 0.9 });
  return done('Polymorphic associations, arcs, supertypes, EAV, JSONB and generated columns');
}
