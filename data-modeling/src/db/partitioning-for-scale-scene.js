/* partitioning-for-scale-scene.js — "Partitioning for Scale" on the evolution
   canvas (engine/time2d.js). One large table splits into many small physical
   partitions; a filtered query prunes to one; range/hash/list strategies; and
   DROP PARTITION as instant retention.

   Views: 'problem', 'split', 'prune', 'strategies', 'retention', 'recap'. Unknown → recap. */

import { box, connector, chip, tag, band, caption, assemble, VW, VH } from '../engine/time2d.js';

const MONTHS = ['2024_01', '2024_02', '2024_03', '2024_04'];

export function renderPartitioningForScaleScene(snap, opts = {}) {
  const view = snap.view || 'recap';
  let body = '';

  /* ── problem: one giant monolithic table ───────────────────────────────── */
  if (view === 'problem') {
    body += box(380, 150, {
      title: 'orders', sub: 'one monolithic table', icon: 'database', tone: 'rose', w: 280, badge: '1B rows', badgeTone: 'rose', delay: 0.3,
      rows: [{ k: 'query', v: 'full scan' }, { k: 'VACUUM', v: 'whole table' }, { k: 'delete old', v: 'lock storm' }, { k: 'growth', v: 'only up' }],
    }).svg;
    body += chip(210, 230, 'scans slow every month', { icon: 'alert', iconVar: '--red', w: 260, delay: 1.1 });
    body += chip(840, 320, 'maintenance churns all', { icon: 'alert', iconVar: '--amber', w: 270, delay: 1.3 });
    body += chip(VW / 2, 110, 'size itself is the bottleneck', { icon: 'gauge', iconVar: '--red', w: 300, delay: 0.3 });
    body += caption(VW / 2, 540, 'A single ever-growing table makes every unindexed query a full scan and every maintenance job touch all the data — reads and housekeeping slow as it grows.', { delay: 1.7 });
    return assemble({ slug: 'partitioning-for-scale', aria: 'One monolithic table that slows as it grows', body, note: snap.note });
  }

  /* ── split: big box splits into partitions ─────────────────────────────── */
  if (view === 'split') {
    body += box(90, 230, { title: 'orders', sub: 'one logical table', icon: 'database', tone: 'accent', w: 190, badge: 'by month', delay: 0.3 }).svg;
    MONTHS.forEach((m, i) => {
      body += box(430 + i * 150, 190, { title: 'orders_' + m, sub: 'partition', icon: 'grid', tone: 'violet', w: 140, delay: 0.9 + i * 0.15 }).svg;
      body += connector({ x: 280, y: 290 }, { x: 430 + i * 150, y: 230 }, { tone: 'accent', hot: true, delay: 1.3 + i * 0.12 }).svg;
    });
    body += chip(VW / 2, 120, 'one table → many physical slices', { icon: 'merge', iconVar: '--accent', w: 320, delay: 1.9 });
    body += chip(VW / 2, 410, 'partition key = order_date (month)', { icon: 'key', iconVar: '--violet', w: 330, delay: 2.1 });
    body += caption(VW / 2, 540, 'Partitioning keeps one logical table but stores it as many smaller physical partitions split by a key. The app still sees orders; the engine routes rows underneath.', { delay: 2.3 });
    return assemble({ slug: 'partitioning-for-scale', aria: 'The big table splitting into monthly partitions', body, note: snap.note });
  }

  /* ── prune: query touches only one partition ───────────────────────────── */
  if (view === 'prune') {
    body += box(70, 230, { title: 'query', sub: "WHERE order_date in Feb", icon: 'search', tone: 'accent', w: 210, delay: 0.3,
      rows: [{ k: 'filter', v: '2024-02' }] }).svg;
    MONTHS.forEach((m, i) => {
      const hot = m === '2024_02';
      body += box(300 + i * 172, 190, { title: 'p_' + m, sub: hot ? 'scanned' : 'pruned', icon: 'grid', tone: hot ? 'green' : 'slate', w: 150, delay: 0.8 + i * 0.12, hot }).svg;
      body += connector({ x: 280, y: 290 }, { x: 300 + i * 172, y: 230 }, { tone: hot ? 'green' : 'slate', hot, dashed: !hot, delay: 1.3 + i * 0.1, tokens: hot ? [{ kind: 'event' }] : [] }).svg;
    });
    body += chip(VW / 2, 120, 'scans 1 of 4 partitions', { icon: 'check', iconVar: '--green', w: 260, delay: 2.0 });
    body += chip(VW / 2, 410, 'other partitions skipped entirely', { icon: 'bolt', iconVar: '--accent', w: 320, delay: 2.2 });
    body += caption(VW / 2, 540, 'Partition pruning: the planner proves only orders_2024_02 can match the filter and skips every other slice. Work tracks the data you query, not the whole history.', { delay: 2.4 });
    return assemble({ slug: 'partitioning-for-scale', aria: 'A filtered query pruned to a single partition', body, note: snap.note });
  }

  /* ── strategies: range / hash / list ───────────────────────────────────── */
  if (view === 'strategies') {
    body += band(60, 150, 300, 260, 'Range', { sub: 'ordered key · by date', delay: 0.3 });
    body += band(372, 150, 300, 260, 'Hash', { sub: 'even spread · N buckets', delay: 0.5 });
    body += band(684, 150, 300, 260, 'List', { sub: 'discrete values', delay: 0.7 });
    body += chip(210, 240, 'orders by month', { icon: 'clock', iconVar: '--accent', w: 220, delay: 1.1 });
    body += chip(210, 300, 'great for pruning', { icon: 'check', iconVar: '--green', w: 220, delay: 1.3 });
    body += chip(210, 360, 'cheap drop-old', { icon: 'check', iconVar: '--green', w: 200, delay: 1.5 });
    body += chip(522, 240, 'hash(user_id) % 8', { icon: 'grid', iconVar: '--violet', w: 220, delay: 1.3 });
    body += chip(522, 300, 'no hot spots', { icon: 'check', iconVar: '--green', w: 190, delay: 1.5 });
    body += chip(522, 360, 'pruning harder', { icon: 'alert', iconVar: '--amber', w: 200, delay: 1.7 });
    body += chip(834, 240, 'by region / tenant', { icon: 'globe', iconVar: '--amber', w: 220, delay: 1.5 });
    body += chip(834, 300, 'known groups', { icon: 'check', iconVar: '--green', w: 190, delay: 1.7 });
    body += chip(834, 360, 'filter by value', { icon: 'check', iconVar: '--green', w: 200, delay: 1.9 });
    body += caption(VW / 2, 460, 'The strategy follows the access pattern: pick the key you most often filter or retain by, and the engine prunes and maintains along exactly that axis.', { delay: 2.1 });
    return assemble({ slug: 'partitioning-for-scale', aria: 'Range, hash and list partitioning strategies', body, note: snap.note });
  }

  /* ── retention: drop the oldest partition ──────────────────────────────── */
  if (view === 'retention') {
    body += box(90, 230, { title: 'orders_2024_01', sub: 'oldest · expired', icon: 'trash', tone: 'rose', w: 200, badge: 'drop', badgeTone: 'rose', delay: 0.3,
      rows: [{ k: 'Jan data', v: 'unlinked', state: 'drop' }] }).svg;
    ['2024_02', '2024_03', '2024_04'].forEach((m, i) => {
      body += box(430 + i * 160, 200, { title: 'orders_' + m, sub: 'retained', icon: 'grid', tone: 'green', w: 150, delay: 0.9 + i * 0.15 }).svg;
    });
    body += connector({ x: 290, y: 270 }, { x: 430, y: 255 }, { label: 'keep', tone: 'green', delay: 1.6 }).svg;
    body += chip(VW / 2, 120, 'DROP PARTITION = O(1)', { icon: 'bolt', iconVar: '--green', w: 280, delay: 2.0 });
    body += chip(190, 360, 'no scan · no lock storm', { icon: 'check', iconVar: '--green', w: 250, delay: 2.2 });
    body += caption(VW / 2, 540, 'Expiring old data is not a DELETE that scans and rewrites millions of rows — it is a single DROP PARTITION that unlinks a whole physical slice in constant time.', { delay: 2.4 });
    return assemble({ slug: 'partitioning-for-scale', aria: 'Dropping the oldest partition for instant retention', body, note: snap.note });
  }

  /* ── recap ─────────────────────────────────────────────────────────────── */
  body += box(90, 230, { title: 'orders', sub: 'one logical table', icon: 'database', tone: 'accent', w: 180, delay: 0.3 }).svg;
  MONTHS.forEach((m, i) => {
    body += box(400 + i * 150, 200, { title: 'orders_' + m, sub: 'partition', icon: 'grid', tone: i === 1 ? 'green' : 'violet', w: 140, delay: 0.8 + i * 0.12, hot: i === 1 }).svg;
    body += connector({ x: 270, y: 290 }, { x: 400 + i * 150, y: 240 }, { tone: i === 1 ? 'green' : 'slate', hot: i === 1, dashed: i !== 1, delay: 1.2 + i * 0.1 }).svg;
  });
  body += tag(500, 400, 'prune', { tone: 'green', w: 90, delay: 1.8 });
  body += tag(700, 400, 'drop old', { tone: 'rose', w: 110, delay: 1.9 });
  body += chip(VW / 2, 120, 'split · prune · drop', { icon: 'listOrdered', iconVar: '--accent', w: 260, delay: 2.0 });
  body += caption(VW / 2, 490, 'Partition by how you query and retain: pruning keeps reads fast and DROP PARTITION keeps retention instant, so a table that only grows stays fast anyway.', { delay: 2.2 });
  return assemble({ slug: 'partitioning-for-scale', aria: 'Recap of partitioning for scale', body, note: snap.note });
}
