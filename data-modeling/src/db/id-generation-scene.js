/* id-generation-scene.js — the "ID Generation" scene, on the flat schema
   canvas (engine/schema2d.js). Who mints a primary key, and what its bits
   do to an index, a shard map and a public URL.

   Input: a view-snapshot { view, note }.
   Output: { svg, layer, rail, flows, note } (shell contract).

   Views: 'sequence', 'shards', 'uuid4', 'timeordered', 'snowflake',
   'hotspot', 'public', 'capacity', 'recap'. Unknown views fall through to
   'recap'. */

import { tableCard, chip, band, caption, assemble, esc, VW } from '../engine/schema2d.js';

const SLUG = 'id-generation';
const TONE = { accent: '--accent', amber: '--amber', green: '--green', violet: '--violet', rose: '--red', slate: '--ink-2' };

/* one field of an id's bit layout: a tinted box, its name, and its width in bits.
   Each segment is its own stage child, so a beat can name it ('timestamp'). */
function seg(x, y, w, label, bits, tone, delay) {
  const tv = TONE[tone] || TONE.slate, h = 54, cx = x + w / 2;
  return `<g class="sc-pop" style="animation-delay:${delay}s">`
    + `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="10" fill="color-mix(in srgb, var(${tv}) 16%, var(--surface))" stroke="var(${tv})" stroke-width="1.4"/>`
    + `<text class="sc-chip__t" x="${cx}" y="${y + 23}" text-anchor="middle">${esc(label)}</text>`
    + `<text class="sc-rowtype" x="${cx}" y="${y + 42}" text-anchor="middle">${esc(bits)}</text></g>`;
}
/* lay out segments left to right from x with a fixed gap */
function bitBar(x, y, segs, delay = 0.1) {
  let s = '', cx = x;
  segs.forEach((g, i) => { s += seg(cx, y, g.w, g.label, g.bits, g.tone, delay + i * 0.12); cx += g.w + 8; });
  return s;
}
/* mark rows of a card as ghosts (placeholders a beat can `fill`) */
function ghostRows(card, idxs) {
  let i = -1;
  card.svg = card.svg.replace(/<g class="sc-row"/g, m => { i++; return idxs.includes(i) ? '<g class="sc-row is-ghost"' : m; });
  return card;
}

const SNOWFLAKE = [
  { label: 'sign', bits: '1 bit', w: 80, tone: 'slate' },
  { label: 'timestamp', bits: '41 bits · ms since epoch', w: 440, tone: 'accent' },
  { label: 'machine id', bits: '10 bits', w: 170, tone: 'violet' },
  { label: 'sequence', bits: '12 bits', w: 180, tone: 'amber' },
];

export function renderIdGenerationScene(snap) {
  const view = snap.view || 'recap';
  let body = '';
  const done = (aria) => assemble({ slug: SLUG, aria, body, note: snap.note });

  /* ── sequence: one database hands out 1001, 1002, 1003 … ──────────────── */
  if (view === 'sequence') {
    body += chip(150, 190, 'app server 1', { icon: 'server', iconVar: '--ink-2', w: 150, delay: 0 });
    body += chip(150, 260, 'app server 2', { icon: 'server', iconVar: '--ink-2', w: 150, delay: 0.05 });
    body += chip(150, 330, 'app server 3', { icon: 'server', iconVar: '--ink-2', w: 150, delay: 0.1 });
    const orders = ghostRows(tableCard(380, 150, { name: 'orders', icon: 'database', tone: 'accent', w: 290, delay: 0.15,
      cols: [
        { name: '1001', type: 'Ada · $40.00', key: true },
        { name: '1002', type: 'Ben · $15.00', key: true },
        { name: '1003', type: 'Cy · $72.50', key: true },
        { name: '1004', type: 'next insert', key: true },
      ] }), [3]);
    body += orders.svg;
    body += chip(860, 200, 'orders_id_seq', { icon: 'listOrdered', iconVar: '--amber', w: 190, delay: 0.5 });
    body += chip(860, 262, 'nextval() → 1004', { icon: 'bolt', iconVar: '--amber', w: 190, delay: 0.6 });
    body += chip(525, orders.bottom + 40, 'B-tree: appends at the right edge', { icon: 'layers', iconVar: '--green', w: 290, delay: 0.8 });
    body += caption(VW / 2, 470, 'One database, one counter: ids are small, unique and in insert order.', { delay: 1.0 });
    return done('A single database sequence minting order ids');
  }

  /* ── shards: two sequences collide; a URL gives the count away ───────── */
  if (view === 'shards') {
    const a = tableCard(80, 120, { name: 'orders_shard_a', icon: 'database', tone: 'accent', w: 280, delay: 0,
      cols: [{ name: '1001', type: 'Ada · $40.00', key: true }, { name: '1002', type: 'Ben · $15.00', key: true }] });
    const b = tableCard(680, 120, { name: 'orders_shard_b', icon: 'database', tone: 'violet', w: 280, delay: 0.1,
      cols: [{ name: '1001', type: 'Dev · $9.99', key: true }, { name: '1002', type: 'Eve · $64.00', key: true }] });
    body += a.svg + b.svg;
    body += chip(520, 170, 'merge into one table', { icon: 'merge', iconVar: '--ink-2', w: 200, delay: 0.4 });
    body += chip(520, 330, 'central ticket server', { icon: 'server', iconVar: '--amber', w: 210, delay: 0.5 });
    body += chip(300, 420, 'GET /orders/1002', { icon: 'globe', iconVar: '--accent', w: 190, delay: 0.7 });
    body += chip(700, 420, 'try 1003, 1004 …', { icon: 'search', iconVar: '--red', w: 180, delay: 0.8 });
    body += caption(VW / 2, 500, 'Per-shard counters collide; one shared counter is a bottleneck; small ids are easy to guess.', { delay: 1.0 });
    return done('Two shards with their own sequences mint the same ids');
  }

  /* ── uuid4: random ids scatter over every leaf of the index ──────────── */
  if (view === 'uuid4') {
    const orders = tableCard(50, 130, { name: 'orders', icon: 'database', tone: 'accent', w: 360, delay: 0,
      cols: [
        { name: '9f1c2e47-…', type: 'Ada · 09:00:01', key: true },
        { name: '3b7a90d2-…', type: 'Ben · 09:00:02', key: true },
        { name: 'e04d6b11-…', type: 'Cy · 09:00:02', key: true },
        { name: '51c8f3a0-…', type: 'Dev · 09:00:03', key: true },
      ] });
    body += orders.svg;
    body += chip(745, 140, 'B-tree index on id', { icon: 'layers', iconVar: '--ink-2', w: 200, delay: 0.3 });
    body += chip(560, 210, 'leaf 00–3f', { w: 112, delay: 0.4 });
    body += chip(684, 210, 'leaf 40–7f', { w: 112, delay: 0.45 });
    body += chip(808, 210, 'leaf 80–bf', { w: 112, delay: 0.5 });
    body += chip(932, 210, 'leaf c0–ff', { w: 112, delay: 0.55 });
    body += chip(745, 300, 'every leaf stays hot in memory', { icon: 'alert', iconVar: '--amber', w: 290, delay: 0.7 });
    body += chip(745, 360, '16 bytes vs 8 for a bigint', { icon: 'scale', iconVar: '--ink-2', w: 260, delay: 0.8 });
    body += caption(VW / 2, 470, 'Random UUIDs need no coordination, but each insert lands on a random leaf page.', { delay: 1.0 });
    return done('Random UUIDv4 keys scatter inserts across B-tree leaves');
  }

  /* ── timeordered: UUIDv7 and ULID bit layouts ─────────────────────────── */
  if (view === 'timeordered') {
    body += chip(170, 110, 'UUIDv7 · RFC 9562', { icon: 'key', iconVar: '--accent', w: 200, delay: 0 });
    body += bitBar(68, 140, [
      { label: 'unix_ts_ms', bits: '48 bits', w: 330, tone: 'accent' },
      { label: 'ver', bits: '4 bits', w: 70, tone: 'slate' },
      { label: 'rand_a', bits: '12 bits', w: 120, tone: 'violet' },
      { label: 'var', bits: '2 bits', w: 70, tone: 'slate' },
      { label: 'rand_b', bits: '62 bits', w: 282, tone: 'violet' },
    ], 0.1);
    body += chip(170, 260, 'ULID · 26 chars', { icon: 'key', iconVar: '--green', w: 180, delay: 0.6 });
    body += bitBar(68, 290, [
      { label: 'timestamp', bits: '48 bits · ms', w: 330, tone: 'green' },
      { label: 'randomness', bits: '80 bits', w: 566, tone: 'violet' },
    ], 0.7);
    body += chip(240, 420, 'minted on any node', { icon: 'server', iconVar: '--ink-2', w: 200, delay: 1.0 });
    body += chip(520, 420, 'sorts by creation time', { icon: 'clock', iconVar: '--accent', w: 220, delay: 1.1 });
    body += chip(800, 420, 'appends at the right edge', { icon: 'layers', iconVar: '--green', w: 240, delay: 1.2 });
    body += caption(VW / 2, 500, 'A millisecond timestamp first, randomness after: unique without coordination, ordered like a sequence.', { delay: 1.4 });
    return done('UUIDv7 and ULID bit layouts: timestamp prefix, random suffix');
  }

  /* ── snowflake: 64 bits = time + machine + sequence ───────────────────── */
  if (view === 'snowflake') {
    body += chip(180, 110, 'Snowflake id · 64 bits', { icon: 'key', iconVar: '--accent', w: 230, delay: 0 });
    body += bitBar(70, 140, SNOWFLAKE, 0.1);
    const dec = tableCard(80, 250, { name: 'one id, decoded', icon: 'search', tone: 'accent', w: 400, delay: 0.6,
      cols: [
        { name: 'ms since epoch', type: 'when it was minted' },
        { name: 'worker', type: '7 of 1,024' },
        { name: 'seq', type: '0 … 4,095 in this ms' },
      ] });
    const same = tableCard(560, 250, { name: 'worker 7, one millisecond', icon: 'server', tone: 'amber', w: 400, delay: 0.8,
      cols: [
        { name: '(t, 7, 0)', type: 'first id' },
        { name: '(t, 7, 1)', type: 'second id' },
        { name: '(t, 7, 4095)', type: 'last; then wait 1 ms' },
      ] });
    body += dec.svg + same.svg;
    body += chip(VW / 2, 450, 'fits a BIGINT · half a UUID', { icon: 'scale', iconVar: '--green', w: 270, delay: 1.1 });
    body += caption(VW / 2, 510, 'Time in the high bits keeps ids sorted; the machine id keeps workers apart; the sequence counts within a ms.', { delay: 1.3 });
    return done('A Snowflake id: sign, 41-bit timestamp, 10-bit machine id, 12-bit sequence');
  }

  /* ── hotspot: time-ordered keys vs range and hash partitioning ────────── */
  if (view === 'hotspot') {
    body += band(40, 80, 450, 400, 'Range-partitioned', { sub: 'HBase · Bigtable · Spanner', delay: 0 });
    body += band(550, 80, 450, 400, 'Hash-partitioned', { sub: 'DynamoDB · Cassandra', delay: 0.05 });
    body += chip(265, 170, 'range 1 · 2024 ids', { icon: 'database', iconVar: '--ink-2', w: 220, delay: 0.2 });
    body += chip(265, 230, 'range 2 · 2025 ids', { icon: 'database', iconVar: '--ink-2', w: 220, delay: 0.25 });
    body += chip(265, 290, 'range 3 · newest ids', { icon: 'database', iconVar: '--red', w: 220, delay: 0.3 });
    body += chip(265, 410, 'new time-ordered ids', { icon: 'clock', iconVar: '--accent', w: 220, delay: 0.5 });
    body += chip(685, 190, 'p0', { icon: 'database', iconVar: '--ink-2', w: 110, delay: 0.35 });
    body += chip(865, 190, 'p1', { icon: 'database', iconVar: '--ink-2', w: 110, delay: 0.4 });
    body += chip(685, 270, 'p2', { icon: 'database', iconVar: '--ink-2', w: 110, delay: 0.45 });
    body += chip(865, 270, 'p3', { icon: 'database', iconVar: '--ink-2', w: 110, delay: 0.5 });
    body += chip(775, 410, 'hash(id) picks the partition', { icon: 'merge', iconVar: '--accent', w: 270, delay: 0.6 });
    body += caption(VW / 2, 530, 'Sorted ids pile into the newest range; a hash spreads the same ids evenly.', { delay: 0.9 });
    return done('Time-ordered keys create a moving hot spot in range partitioning, not in hash partitioning');
  }

  /* ── public: internal id vs opaque public id ──────────────────────────── */
  if (view === 'public') {
    const orders = tableCard(80, 140, { name: 'orders', icon: 'database', tone: 'accent', w: 380, delay: 0,
      cols: [
        { name: 'id', type: 'bigint · internal PK', key: true },
        { name: 'public_id', type: 'text · UNIQUE', hot: true },
        { name: 'customer_id', type: 'bigint', fk: true },
        { name: 'total', type: 'numeric(12,2)' },
      ] });
    body += orders.svg;
    body += chip(760, 160, 'GET /orders/1002', { icon: 'globe', iconVar: '--red', w: 210, delay: 0.4 });
    body += chip(760, 230, 'GET /orders/ord_7Hq2Xk9P', { icon: 'globe', iconVar: '--green', w: 270, delay: 0.5 });
    body += chip(760, 310, 'joins use id · 8 bytes', { icon: 'merge', iconVar: '--ink-2', w: 230, delay: 0.6 });
    body += chip(760, 370, 'still check: may this caller see it?', { icon: 'lock', iconVar: '--amber', w: 320, delay: 0.7 });
    body += caption(VW / 2, 480, 'Keep the compact id for joins; show the world only an opaque public id.', { delay: 0.9 });
    return done('An internal bigint id next to an opaque public id');
  }

  /* ── capacity: the Snowflake arithmetic ───────────────────────────────── */
  if (view === 'capacity') {
    body += chip(180, 110, 'Snowflake id · 64 bits', { icon: 'key', iconVar: '--accent', w: 230, delay: 0 });
    body += bitBar(70, 140, SNOWFLAKE, 0.1);
    body += chip(270, 290, '2^12 = 4,096 ids / ms', { icon: 'bolt', iconVar: '--amber', w: 230, delay: 0.6 });
    body += chip(520, 290, '2^10 = 1,024 workers', { icon: 'server', iconVar: '--violet', w: 220, delay: 0.7 });
    body += chip(780, 290, '2^41 ms ≈ 69.7 years', { icon: 'clock', iconVar: '--accent', w: 230, delay: 0.8 });
    body += chip(VW / 2, 370, 'Twitter epoch Nov 2010 → runs out ≈ 2080', { icon: 'alert', iconVar: '--green', w: 380, delay: 1.0 });
    body += caption(VW / 2, 460, 'Every bit you give one field is taken from another: rate, workers and lifetime trade off.', { delay: 1.2 });
    return done('Snowflake capacity: ids per millisecond, workers, and years of timestamp');
  }

  /* ── recap ─────────────────────────────────────────────────────────────── */
  const card = tableCard(240, 110, { name: 'pick an id scheme', icon: 'key', tone: 'accent', w: 560, delay: 0,
    cols: [
      { name: 'auto-increment', type: '64 bits · sorted · one DB' },
      { name: 'UUIDv4', type: '128 bits · random · no coord.' },
      { name: 'UUIDv7 / ULID', type: '128 bits · sorted · no coord.' },
      { name: 'Snowflake', type: '64 bits · sorted · worker ids' },
      { name: 'public_id', type: 'opaque · API only' },
    ] });
  body += card.svg;
  body += chip(330, card.bottom + 44, 'B-tree: prefer sorted', { icon: 'layers', iconVar: '--green', w: 220, delay: 0.6 });
  body += chip(710, card.bottom + 44, 'range shards: avoid sorted', { icon: 'alert', iconVar: '--amber', w: 260, delay: 0.7 });
  body += caption(VW / 2, card.bottom + 110, 'Choose by who mints, how it sorts, where it is stored and who gets to see it.', { delay: 0.9 });
  return done('ID schemes compared');
}
