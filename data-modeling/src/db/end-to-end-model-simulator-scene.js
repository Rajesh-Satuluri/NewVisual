/* end-to-end-model-simulator-scene.js — the "End-to-End Model Simulator" scene,
   on the flat schema CANVAS (engine/schema2d.js). One blog domain — authors write
   posts, posts have tags — is carried from idea to physical schema through the
   three modelling levels: conceptual bubbles, logical tables with keys, the M:N
   resolved into a post_tags join table, the physical schema with types and
   indexes, a validation pass, and the finished model read back. A level band
   labels the current level. Motion is CSS, keyed off a fresh mount each step:
   cards rise in, rows slide in, connectors self-draw, chips pop.

   Input: a view-snapshot { view, note }.
   Output: { svg, layer, rail, flows, note } (shell contract).

   Views: 'conceptual', 'logical', 'resolve', 'physical', 'validate', 'homepage', 'recap'.
   'homepage' draws sample-row grids (grid()/sqlCard() from the SQL Patterns scene);
   grid rows carry data-keys so beats address them as '#key'.
   Any unknown view falls through to the 'recap' path. */

import { tableCard, connector, chip, band, caption, assemble, VW } from '../engine/schema2d.js';
import { grid, sqlCard } from './sql-window-patterns-scene.js';

/* logical-level columns — abstract types, primary & foreign keys */
const AUTHOR_COLS = [
  { name: 'author_id', type: 'int', key: true },
  { name: 'name', type: 'text' },
  { name: 'bio', type: 'text' },
];
const POST_COLS = [
  { name: 'post_id', type: 'int', key: true },
  { name: 'author_id', type: 'int', fk: true },
  { name: 'title', type: 'text' },
  { name: 'body', type: 'text' },
];
const TAG_COLS = [
  { name: 'tag_id', type: 'int', key: true },
  { name: 'label', type: 'text' },
];
const POSTTAGS_COLS = [
  { name: 'post_id', type: 'int', key: true, fk: true },
  { name: 'tag_id', type: 'int', key: true, fk: true },
];

/* physical-level columns — concrete engine types */
const PHYS_AUTHOR_COLS = [
  { name: 'author_id', type: 'bigint', key: true },
  { name: 'name', type: 'varchar(80)' },
  { name: 'bio', type: 'text' },
];
const PHYS_POST_COLS = [
  { name: 'post_id', type: 'bigint', key: true },
  { name: 'author_id', type: 'bigint', fk: true },
  { name: 'title', type: 'varchar(200)' },
  { name: 'body', type: 'text' },
];
const PHYS_TAG_COLS = [
  { name: 'tag_id', type: 'bigint', key: true },
  { name: 'label', type: 'varchar(40)' },
];
const PHYS_POSTTAGS_COLS = [
  { name: 'post_id', type: 'bigint', key: true, fk: true },
  { name: 'tag_id', type: 'bigint', key: true, fk: true },
];

export function renderEndToEndModelSimulatorScene(snap, opts = {}) {
  const view = snap.view || 'recap';
  let body = '';

  /* ── conceptual: three header-only bubbles, named relationships ─────────── */
  if (view === 'conceptual') {
    body += band(60, 90, VW - 120, 60, 'Conceptual', { sub: 'entities & relationships — no attributes, keys or technology', delay: 0 });
    const author = tableCard(90, 250, { name: 'Author', icon: 'app', tone: 'accent', cols: [], w: 240, delay: 0.2 });
    const post = tableCard(400, 250, { name: 'Post', icon: 'scroll', tone: 'violet', cols: [], w: 240, delay: 0.35 });
    const tag = tableCard(710, 250, { name: 'Tag', icon: 'target', tone: 'amber', cols: [], w: 240, delay: 0.5 });
    body += author.svg + post.svg + tag.svg;
    body += connector(
      { x: author.right, y: author.headCy, side: 'right' },
      { x: post.left, y: post.headCy, side: 'left' },
      { label: 'writes', delay: 0.7 }).svg;
    body += connector(
      { x: post.right, y: post.headCy, side: 'right' },
      { x: tag.left, y: tag.headCy, side: 'left' },
      { label: 'tagged-with', delay: 0.85 }).svg;
    body += caption(VW / 2, author.bottom + 56, 'The idea as bubbles: authors write posts, posts are tagged. The shape a stakeholder signs off — no keys, no storage.', { delay: 1.2 });
    return assemble({ slug: 'end-to-end-model-simulator', aria: 'The conceptual model: Author, Post and Tag as bubbles', body, note: snap.note });
  }

  /* ── logical: tables with keys; Author 1:N Post, Post M:N Tag ───────────── */
  if (view === 'logical') {
    body += band(60, 60, VW - 120, 60, 'Logical', { sub: 'tables, attributes & keys — still engine-independent', delay: 0 });
    const author = tableCard(80, 200, { name: 'Author', icon: 'app', tone: 'accent', cols: AUTHOR_COLS, w: 240, delay: 0.2 });
    const post = tableCard(400, 190, { name: 'Post', icon: 'scroll', tone: 'violet', cols: POST_COLS, w: 240, delay: 0.3 });
    const tag = tableCard(720, 210, { name: 'Tag', icon: 'target', tone: 'amber', cols: TAG_COLS, w: 240, delay: 0.4 });
    body += author.svg + post.svg + tag.svg;
    body += connector(
      { x: author.right, y: author.rowCy(0), side: 'right' },
      { x: post.left, y: post.rowCy(1), side: 'left' },
      { from: 'one', to: 'many', label: '1 : N', delay: 0.8 }).svg;
    body += connector(
      { x: post.right, y: post.rowCy(0), side: 'right' },
      { x: tag.left, y: tag.rowCy(0), side: 'left' },
      { from: 'many', to: 'many', label: 'M : N', delay: 0.95 }).svg;
    body += chip(post.cx + 155, post.top - 26, 'M:N — no FK home', { icon: 'alert', iconVar: '--red', w: 198, delay: 1.4 });
    body += caption(VW / 2, 548, 'Author writes Post is a clean 1:N foreign key. Post tagged-with Tag is a genuine M:N — no single side to carry the key.', { delay: 1.6 });
    return assemble({ slug: 'end-to-end-model-simulator', aria: 'The logical model: three tables, a 1:N and an unresolved M:N', body, note: snap.note });
  }

  /* ── resolve: post_tags junction splits the M:N into two 1:N links ──────── */
  if (view === 'resolve') {
    body += band(60, 50, VW - 120, 56, 'Logical · normalized', { sub: 'M:N resolved into a junction table — model now at 3NF', delay: 0 });
    const post = tableCard(90, 180, { name: 'Post', icon: 'scroll', tone: 'violet', cols: POST_COLS, w: 240, delay: 0.2 });
    const join = tableCard(400, 220, { name: 'post_tags', icon: 'merge', tone: 'green', cols: POSTTAGS_COLS, w: 240, delay: 0.5 });
    const tag = tableCard(720, 200, { name: 'Tag', icon: 'target', tone: 'amber', cols: TAG_COLS, w: 240, delay: 0.3 });
    body += post.svg + join.svg + tag.svg;
    body += connector(
      { x: post.right, y: post.rowCy(0), side: 'right' },
      { x: join.left, y: join.rowCy(0), side: 'left' },
      { from: 'one', to: 'many', label: '1 : N', delay: 0.95 }).svg;
    body += connector(
      { x: tag.left, y: tag.rowCy(0), side: 'left' },
      { x: join.right, y: join.rowCy(1), side: 'right' },
      { from: 'one', to: 'many', label: '1 : N', delay: 1.1 }).svg;
    body += chip(join.cx, join.top - 26, 'composite PK', { icon: 'key', iconVar: '--amber', w: 170, delay: 1.5 });
    body += chip(VW / 2, join.bottom + 40, '3NF ✔', { icon: 'check', iconVar: '--green', w: 96, delay: 1.7 });
    body += caption(VW / 2, join.bottom + 84, 'post_tags holds (post_id, tag_id) as a composite key — the M:N becomes two 1:N links and no fact is duplicated.', { delay: 1.9 });
    return assemble({ slug: 'end-to-end-model-simulator', aria: 'The post_tags junction table resolving the many-to-many at 3NF', body, note: snap.note });
  }

  /* ── physical: concrete types, FK constraints, indexes ─────────────────── */
  if (view === 'physical') {
    body += band(60, 46, VW - 120, 54, 'Physical', { sub: 'concrete types, FK constraints & indexes for one engine', delay: 0 });
    const author = tableCard(70, 160, { name: 'author', icon: 'database', tone: 'accent', cols: PHYS_AUTHOR_COLS, w: 250, delay: 0.2 });
    const post = tableCard(400, 150, { name: 'post', icon: 'database', tone: 'violet', cols: PHYS_POST_COLS, w: 250, delay: 0.3 });
    const tag = tableCard(730, 170, { name: 'tag', icon: 'database', tone: 'amber', cols: PHYS_TAG_COLS, w: 240, delay: 0.4 });
    const join = tableCard(400, 380, { name: 'post_tags', icon: 'merge', tone: 'green', cols: PHYS_POSTTAGS_COLS, w: 250, delay: 0.55 });
    body += author.svg + post.svg + tag.svg + join.svg;
    body += connector(
      { x: author.right, y: author.rowCy(0), side: 'right' },
      { x: post.left, y: post.rowCy(1), side: 'left' },
      { from: 'one', to: 'many', label: '1 : N', delay: 0.85 }).svg;
    body += connector(
      { x: post.left, y: post.rowCy(0), side: 'left' },
      { x: join.left, y: join.rowCy(0), side: 'left' },
      { from: 'one', to: 'many', delay: 1.0 }).svg;
    body += connector(
      { x: tag.left, y: tag.rowCy(0), side: 'left' },
      { x: join.right, y: join.rowCy(1), side: 'right' },
      { from: 'one', to: 'many', delay: 1.1 }).svg;
    body += chip(author.cx, author.bottom + 34, 'idx post.author_id', { icon: 'search', iconVar: '--accent', w: 210, delay: 1.3 });
    body += chip(author.cx, author.bottom + 72, 'idx post_tags.tag_id', { icon: 'search', iconVar: '--green', w: 224, delay: 1.45 });
    body += caption(VW / 2, join.bottom + 40, 'bigint · varchar · text, FK constraints declared, and indexes on the foreign keys — the only level that mentions bytes.', { delay: 1.7 });
    return assemble({ slug: 'end-to-end-model-simulator', aria: 'The physical schema with concrete types, constraints and indexes', body, note: snap.note });
  }

  /* ── validate: the checks that prove the model holds ───────────────────── */
  if (view === 'validate') {
    body += band(60, 60, VW - 120, 60, 'Validate', { sub: 'every FK resolves · 3NF holds · cardinalities match the brief', delay: 0 });
    const CHECKS = [
      { nf: 'FK', label: 'post.author_id → author.author_id', sub: 'the many side points at a live primary key — no orphan posts', ic: 'merge', iv: '--accent' },
      { nf: 'FK', label: 'post_tags → post, tag', sub: 'both columns of the composite key resolve — no dangling pairs', ic: 'merge', iv: '--green' },
      { nf: '3NF', label: 'every table in third normal form', sub: 'the key, the whole key, and nothing but the key — no fact repeated', ic: 'layers', iv: '--violet' },
      { nf: 'N:M', label: 'cardinalities match the requirements', sub: 'Author 1:N Post · Post M:N Tag as two 1:N links', ic: 'scale', iv: '--amber' },
    ];
    const top = 150, h = 78, gap = 14;
    CHECKS.forEach((c, k) => {
      const y = top + k * (h + gap);
      const d = k * 0.16;
      body += band(90, y, VW - 320, h, c.label, { sub: c.sub, delay: d });
      body += chip(VW - 175, y + h / 2, c.nf + ' ✔', { icon: 'check', iconVar: '--green', w: 128, delay: d + 0.25 });
    });
    body += caption(VW / 2, 548, 'Trace every key and every normal-form clause back to the brief — an unresolved FK or partial dependency is a production bug.', { delay: 0.9 });
    return assemble({ slug: 'end-to-end-model-simulator', aria: 'The validation pass over the finished model', body, note: snap.note });
  }

  /* ── homepage: the app's main read, written against the model ─────────── */
  if (view === 'homepage') {
    const q = sqlCard(24, 70, { name: 'home page query', w: 470, delay: 0.1, lines: [
      'SELECT p.title, a.name,', '       COUNT(pt.tag_id) AS tag_count', 'FROM post p', 'JOIN author a USING (author_id)',
      'LEFT JOIN post_tags pt USING (post_id)', "WHERE p.status = 'published'", 'GROUP BY p.post_id', 'ORDER BY p.published_at DESC', 'LIMIT 3'] });
    body += q.svg;
    const posts = grid(530, 70, { name: 'post', icon: 'scroll', tone: 'violet', delay: 0.4,
      cols: [{ h: 'title', w: 170 }, { h: 'status', w: 100 }, { h: 'published', w: 80, end: true }],
      rows: [
        { c: ['Launch notes', 'scheduled', 'Apr 15'], key: 'p5' },
        { c: ['Indexes that matter', 'published', 'Mar 18'], key: 'p4' },
        { c: ['Why 3NF', 'published', 'Mar 14'], key: 'p6' },
        { c: ['Keys 101', 'published', 'Mar 10'], key: 'p2' },
        { c: ['Modeling M:N', 'published', 'Mar 1'], key: 'p1' },
        { c: ['Draft ideas', 'draft', '—'], key: 'p3' },
      ] });
    const home = grid(530, 346, { name: 'home page', icon: 'check', tone: 'green', delay: 0.8,
      cols: [{ h: 'title', w: 170 }, { h: 'author', w: 90 }, { h: 'tag_count', w: 90, end: true }],
      rows: [
        { c: ['Indexes that matter', 'Ada', '0'], key: 'h1' },
        { c: ['Why 3NF', 'Ben', '3'], key: 'h2' },
        { c: ['Keys 101', 'Ben', '2'], key: 'h3' },
      ] });
    body += posts.svg + home.svg;
    body += chip(q.cx, q.bottom + 34, 'scheduled post: future date → filter on status', { icon: 'alert', iconVar: '--amber', w: 400, delay: 1.1 });
    body += chip(q.cx, q.bottom + 76, 'LEFT JOIN + COUNT(tag_id): untagged → 0', { icon: 'merge', iconVar: '--accent', w: 400, delay: 1.25 });
    body += chip(q.cx, q.bottom + 118, 'index (status, published_at)', { icon: 'search', iconVar: '--green', w: 290, delay: 1.4 });
    body += caption(VW / 2, 572, 'Every join follows a relationship the model drew; every trap is a cardinality or a state it modelled.', { delay: 1.6 });
    return assemble({ slug: 'end-to-end-model-simulator', aria: 'The home-page query written against the physical blog model', body, note: snap.note });
  }

  /* ── recap: the finished physical model read back ──────────────────────── */
  body += band(60, 50, VW - 120, 54, 'Physical · complete', { sub: 'one idea carried through three levels — 4 tables, 3 relations, 3NF', delay: 0 });
  const author = tableCard(70, 160, { name: 'author', icon: 'app', tone: 'accent', cols: PHYS_AUTHOR_COLS, w: 250, delay: 0.2 });
  const post = tableCard(400, 150, { name: 'post', icon: 'scroll', tone: 'violet', cols: PHYS_POST_COLS, w: 250, delay: 0.3 });
  const tag = tableCard(730, 170, { name: 'tag', icon: 'target', tone: 'amber', cols: PHYS_TAG_COLS, w: 240, delay: 0.4 });
  const join = tableCard(400, 380, { name: 'post_tags', icon: 'merge', tone: 'green', cols: PHYS_POSTTAGS_COLS, w: 250, delay: 0.55 });
  body += author.svg + post.svg + tag.svg + join.svg;
  body += connector(
    { x: author.right, y: author.rowCy(0), side: 'right' },
    { x: post.left, y: post.rowCy(1), side: 'left' },
    { from: 'one', to: 'many', label: '1 : N', delay: 0.85 }).svg;
  body += connector(
    { x: post.left, y: post.rowCy(0), side: 'left' },
    { x: join.left, y: join.rowCy(0), side: 'left' },
    { from: 'one', to: 'many', delay: 1.0 }).svg;
  body += connector(
    { x: tag.left, y: tag.rowCy(0), side: 'left' },
    { x: join.right, y: join.rowCy(1), side: 'right' },
    { from: 'one', to: 'many', delay: 1.1 }).svg;
  body += caption(VW / 2, join.bottom + 40, 'Idea to schema, intact: conceptual bubbles became four typed tables through the post_tags junction, every link counted and 3NF throughout.', { delay: 1.5 });
  return assemble({ slug: 'end-to-end-model-simulator', aria: 'The finished physical blog model: author, post, tag and the post_tags junction', body, note: snap.note });
}
