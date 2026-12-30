/* materialized-aggregates-scene.js — "Materialized Aggregates" on the NoSQL canvas
   (engine/nosql2d.js). The hero contrast: a partition stacked with raw LIKE events
   (scanned at read time) versus one maintained counter item read in O(1).

   Input: a view-snapshot { view, note }.
   Views: 'want-total', 'scanproblem', 'maintain', 'fastread', 'drift', 'sharded',
   'idempotent', 'recap'.
   Unknown → recap. */

import { partition, kvStore, docCard, itemRow, accessList, sweep, arrow, chip, tag, caption, assemble, VW } from '../engine/nosql2d.js';

/* give the n-th `<g class="CLS">` group in an svg string a data-key, so lesson
   beats can address one line / row / item as '#key' */
function keyed(svg, cls, keys) {
  let i = 0;
  return svg.replace(new RegExp(`<g class="${cls}"[^>]*>`, 'g'), m => { const k = keys[i++]; return k ? m.replace(/>$/, ` data-key="${k}">`) : m; });
}

/* the raw LIKE items piling up in post#9's partition */
const RAW_LIKES = [
  { t: 'LIKE · user#11', tone: 'violet' },
  { t: 'LIKE · user#27', tone: 'violet' },
  { t: 'LIKE · user#34', tone: 'violet' },
  { t: 'LIKE · user#52', tone: 'violet' },
  { t: 'LIKE · user#61', tone: 'violet' },
  { t: '… millions more', tone: 'rose', hot: true },
];

export function renderMaterializedAggregatesScene(snap, opts = {}) {
  const view = snap.view || 'recap';
  let body = '';

  /* ── setup: the read asks for one number ───────────────────────────────── */
  if (view === 'want-total') {
    const al = accessList(90, 170, {
      title: 'Access pattern', icon: 'target', tone: 'accent', w: 360, delay: 0.3,
      patterns: [
        { t: 'show like count for post#9', done: false, hot: true },
        { t: '… on every feed render', done: false },
      ],
    });
    body += al.svg;
    const part = partition(590, 150, {
      label: 'PK = POST#9', sub: 'raw truth', tone: 'violet', w: 320, delay: 0.6,
      items: RAW_LIKES,
    });
    body += part.svg;
    body += arrow({ x: al.right, y: al.bottom - 40, side: 'right' }, { x: part.left, y: part.headCy + 20, side: 'left' }, { label: 'how many?', delay: 1.2 }).svg;
    body += caption(VW / 2, 520, 'The feed wants one number — the like count — out of one LIKE item per user who liked the post.', { delay: 1.5 });
    return assemble({ slug: 'materialized-aggregates', aria: 'A read asking for a count over a partition of raw items', body, note: snap.note });
  }

  /* ── problem: COUNT(*) scans the whole partition ───────────────────────── */
  if (view === 'scanproblem') {
    const part = partition(360, 120, {
      label: 'PK = POST#9', sub: 'scan to count', tone: 'rose', w: 320, delay: 0.3, hot: true,
      items: RAW_LIKES,
    });
    body += part.svg;
    const sweepTop = part.slotCy(0) - 16;
    body += sweep(372, sweepTop, 296, part.bottom - sweepTop - 10, { delay: 1.0 });
    body += chip(part.cx, part.top - 22, 'COUNT(*) — read every item', { icon: 'search', iconVar: '--red', w: 282, delay: 1.3 });
    body += chip(part.right + 150, part.slotCy(5), 'unbounded read cost', { icon: 'alert', iconVar: '--red', w: 216, delay: 1.5 });
    body += caption(VW / 2, part.bottom + 40, 'No aggregate-on-read at scale: the count scans the whole partition — millions of items, on every render.', { delay: 1.7 });
    return assemble({ slug: 'materialized-aggregates', aria: 'Counting by scanning the whole partition', body, note: snap.note });
  }

  /* ── maintain: a write stores the fact AND increments the counter ──────── */
  if (view === 'maintain') {
    const part = partition(80, 150, {
      label: 'PK = POST#9', sub: 'raw events', tone: 'violet', w: 300, delay: 0.3,
      items: [
        { t: 'LIKE · user#11', tone: 'violet' },
        { t: 'LIKE · user#27', tone: 'violet' },
        { t: 'LIKE · user#88  (new)', tone: 'accent', hot: true },
      ],
    });
    body += part.svg;
    const sum = kvStore(640, 190, {
      title: 'POST#9 / META', icon: 'layers', tone: 'accent', w: 320, delay: 0.6,
      rows: [{ k: 'likes_count', v: '8  →  9', hot: true }],
    });
    body += sum.svg;
    body += chip(VW / 2, 110, 'one write · two updates', { icon: 'wal', iconVar: '--accent', w: 240, delay: 0.3 });
    body += arrow({ x: part.right, y: part.slotCy(2), side: 'right' }, { x: sum.left, y: sum.rowCy(0), side: 'left' }, { label: '+= 1', delay: 1.2 }).svg;
    body += caption(VW / 2, 470, 'The like writes the raw item and atomically increments the maintained counter — write amplification, paid once per event.', { delay: 1.6 });
    return assemble({ slug: 'materialized-aggregates', aria: 'A write storing the raw fact and incrementing the aggregate', body, note: snap.note });
  }

  /* ── fastread: the read is one point lookup of the summary item ────────── */
  if (view === 'fastread') {
    const al = accessList(90, 190, {
      title: 'Access pattern', icon: 'target', tone: 'accent', w: 340, delay: 0.3,
      patterns: [{ t: 'GET POST#9 / META', done: true }],
    });
    body += al.svg;
    const sum = kvStore(600, 180, {
      title: 'POST#9 / META', icon: 'layers', tone: 'accent', w: 340, delay: 0.5,
      rows: [{ k: 'likes_count', v: '9', hot: true }],
    });
    body += sum.svg;
    body += arrow({ x: al.right, y: al.rowCy ? al.rowCy(0) : al.bottom - 30, side: 'right' }, { x: sum.left, y: sum.rowCy(0), side: 'left' }, { label: 'O(1)', delay: 1.1 }).svg;
    body += chip(sum.cx, sum.top - 24, 'one item read', { icon: 'bolt', iconVar: '--green', w: 180, delay: 1.4 });
    body += caption(VW / 2, 470, 'The read is a single point lookup of likes_count — O(1), whether the post has nine likes or nine million.', { delay: 1.6 });
    return assemble({ slug: 'materialized-aggregates', aria: 'Reading the materialized counter in one lookup', body, note: snap.note });
  }

  /* ── drift: the counter disagrees with the raw truth ───────────────────── */
  if (view === 'drift') {
    const part = partition(80, 140, {
      label: 'PK = POST#9', sub: 'ground truth', tone: 'violet', w: 300, delay: 0.3,
      items: [
        { t: 'LIKE · user#11', tone: 'violet' },
        { t: 'LIKE · user#27', tone: 'violet' },
        { t: '… 9 items total', tone: 'green' },
      ],
    });
    body += part.svg;
    const sum = kvStore(640, 170, {
      title: 'POST#9 / META', icon: 'layers', tone: 'rose', w: 320, delay: 0.6,
      rows: [{ k: 'likes_count', v: '7  (drifted)', hot: true }],
    });
    body += sum.svg;
    body += chip(sum.cx, sum.top - 24, 'lost update → drift', { icon: 'alert', iconVar: '--red', w: 220, delay: 1.2 });
    body += arrow({ x: part.right, y: part.slotCy(2), side: 'right' }, { x: sum.left, y: sum.rowCy(0), side: 'left' }, { label: 'reconcile', delay: 1.4, ghost: true }).svg;
    body += caption(VW / 2, 480, 'The counter says 7 but the items total 9: atomic increments prevent races, periodic reconciliation heals the drift.', { delay: 1.7 });
    return assemble({ slug: 'materialized-aggregates', aria: 'A drifted counter reconciled against the raw items', body, note: snap.note });
  }

  /* ── sharded: one hot counter split into N sub-counters ────────────────── */
  if (view === 'sharded') {
    body += chip(210, 112, 'viral post · 50,000 likes/s', { icon: 'bolt', iconVar: '--red', w: 250, delay: 0.2 });
    const one = kvStore(60, 150, { title: 'POST#9 / META', icon: 'layers', tone: 'rose', w: 300, keyW: 150, delay: 0.3, rows: [{ k: 'likes_count', v: '9', hot: true }] });
    body += keyed(one.svg, 'ns-drop', ['one-row']);
    body += chip(210, 268, 'one key = one partition', { icon: 'alert', iconVar: '--red', w: 220, delay: 0.8 });
    const SH = [['POST#9#0', '3'], ['POST#9#1', '2'], ['POST#9#2', '2'], ['POST#9#3', '2']];
    const cards = SH.map(([t, n], i) => kvStore(480 + (i % 2) * 260, 130 + Math.floor(i / 2) * 120, { title: t, icon: 'layers', tone: 'accent', w: 240, keyW: 110, delay: 0.6 + i * 0.12, rows: [{ k: 'likes', v: n }] }));
    cards.forEach((c, i) => { body += keyed(c.svg, 'ns-drop', [`sh-${i}`]); });
    body += arrow({ x: one.right, y: one.rowCy(0), side: 'right' }, { x: cards[0].left, y: cards[0].rowCy(0), side: 'left' }, { label: 'split ×N', delay: 1.1 }).svg;
    body += chip(740, 390, 'read: get all N, sum = 9', { icon: 'search', iconVar: '--green', w: 240, delay: 1.3 });
    body += caption(VW / 2, 470, 'Each like adds 1 to a random shard, so N partitions share the writes; the read fetches all N and sums them.', { delay: 1.6 });
    return assemble({ slug: 'materialized-aggregates', aria: 'A hot counter split into N sharded sub-counters', body, note: snap.note });
  }

  /* ── idempotent: the like item gates the increment ─────────────────────── */
  if (view === 'idempotent') {
    const tx = docCard(50, 130, { name: 'TransactWriteItems', icon: 'wal', tone: 'accent', w: 480, delay: 0.3, lines: [
      { k: 'Put', v: 'PK=POST#9 · SK=LIKE#user#88' },
      { k: 'if', v: 'attribute_not_exists(PK)', depth: 1 },
      { k: 'Update', v: 'POST#9 / META · ADD likes_count :1' },
      { v: '// new like → both apply; repeat → neither' },
    ] });
    body += keyed(tx.svg, 'ns-unfold', ['tx-put', 'tx-if', 'tx-add', 'tx-note']);
    const part = partition(620, 120, { label: 'PK = POST#9', sub: 'one item per like', tone: 'violet', w: 360, delay: 0.5, items: [
      { t: 'SK=LIKE#user#11', tone: 'violet' },
      { t: 'SK=LIKE#user#27', tone: 'violet' },
      { t: 'SK=LIKE#user#88   (new)', tone: 'accent', hot: true },
    ] });
    body += keyed(part.svg, 'ns-drop', ['lk-11', 'lk-27', 'lk-88']);
    const sum = kvStore(620, 290, { title: 'POST#9 / META', icon: 'layers', tone: 'accent', w: 360, keyW: 210, delay: 0.7, rows: [{ k: 'likes_count = 8', v: '+1 once', hot: true }] });
    body += keyed(sum.svg, 'ns-drop', ['cnt']);
    body += chip(290, 345, 'client retry · same like again', { icon: 'replay', iconVar: '--red', w: 270, delay: 1.1 });
    body += chip(290, 405, 'or: recount LIKE items async', { icon: 'merge', iconVar: '--green', w: 260, delay: 1.3 });
    body += caption(VW / 2, 470, 'The like item is the idempotency key: a retried like fails its condition, so the counter is never bumped twice.', { delay: 1.6 });
    return assemble({ slug: 'materialized-aggregates', aria: 'A conditional like item gating the counter increment in one transaction', body, note: snap.note });
  }

  /* ── recap: raw events + one maintained summary item ───────────────────── */
  const part = partition(80, 150, {
    label: 'PK = POST#9', sub: 'raw events', tone: 'violet', w: 300, delay: 0.3,
    items: [
      { t: 'LIKE · user#11', tone: 'violet' },
      { t: 'LIKE · user#27', tone: 'violet' },
      { t: 'LIKE · user#88', tone: 'violet' },
    ],
  });
  body += part.svg;
  const sum = kvStore(640, 190, {
    title: 'POST#9 / META', icon: 'layers', tone: 'accent', w: 320, delay: 0.6,
    rows: [{ k: 'likes_count', v: '9', hot: true }],
  });
  body += sum.svg;
  body += tag(sum.cx, sum.top - 24, 'materialized aggregate', { tone: 'violet', delay: 1.2 });
  body += arrow({ x: part.right, y: part.slotCy(1), side: 'right' }, { x: sum.left, y: sum.rowCy(0), side: 'left' }, { label: 'maintain on write', delay: 1.0 }).svg;
  body += chip(VW / 2, 470, 'write: O(n) events · read: O(1)', { icon: 'bolt', iconVar: '--green', w: 300, delay: 1.5 });
  body += caption(VW / 2, 510, 'Precompute on write what SQL would GROUP BY on read — every read then serves the finished number in O(1).', { delay: 1.7 });
  return assemble({ slug: 'materialized-aggregates', aria: 'Raw events beside one maintained summary item', body, note: snap.note });
}
