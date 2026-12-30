/* lakehouse-table-formats-scene.js — "Lakehouse Table Formats", on the flat
   schema canvas (engine/schema2d.js), reusing the result-grid and SQL card
   helpers of sql-window-patterns-scene.js.

   One running example: an `events` table in object storage, partitioned by
   event date. Mar 5 holds two 256 MB Parquet files; Mar 6 holds 1,200 small
   2 MB files written by one over-parallel job; Mar 7 is written as 3 files.
   Views show the folder and its problems, a writer crashing mid-append, the
   metadata layers (Iceberg tree, Delta log, Hudi timeline), the atomic
   pointer swap with two racing writers plus time travel, copy-on-write vs
   merge-on-read for a GDPR delete, the cost in numbers, hidden partitioning
   and partition evolution, compaction and snapshot expiry, and a recap.

   Grid rows carry data-keys (beats address them as '#key').

   Views: folder · crash · layers · commit · cowmor · numbers · hidden ·
   maintain · recap (unknown → recap). */

import { chip, connector, caption, assemble, VW } from '../engine/schema2d.js';
import { grid, sqlCard } from './sql-window-patterns-scene.js';

const SLUG = 'lakehouse-table-formats';

/* connector from the right edge of grid a (row i) to the left edge of b (row j) */
const link = (a, i, b, j, o = {}) => connector({ x: a.right, y: a.rowCy(i), side: 'right' }, { x: b.left, y: b.rowCy(j), side: 'left' }, { to: 'one', ...o });

export function renderLakehouseTableFormatsScene(snap) {
  const view = snap.view || 'recap';
  let body = '';
  const done = (aria) => assemble({ slug: SLUG, aria, body, note: snap.note });

  /* ── folder: a table is a directory of files ─────────────────────────── */
  if (view === 'folder') {
    body += grid(24, 70, { name: 's3://lake/events/', icon: 'folder', tone: 'accent',
      cols: [{ h: 'path', w: 290 }, { h: 'size', w: 100, end: true }],
      rows: [
        { c: ['event_date=2025-03-05/', ''], key: 'dir5', em: [0] },
        { c: ['↳ part-000.parquet', '256 MB'], key: 'f5a' },
        { c: ['↳ part-001.parquet', '256 MB'], key: 'f5b' },
        { c: ['event_date=2025-03-06/', ''], key: 'dir6', sep: true },
        { c: ['↳ part-00000.parquet', '2 MB'], key: 'f6a', bg: 'amber' },
        { c: ['↳ part-00001.parquet', '2 MB'], key: 'f6b', bg: 'amber' },
        { c: ['↳ … 1,198 more files', '2 MB each'], key: 'f6more', bg: 'amber' },
      ] }).svg;
    body += grid(500, 70, { name: 'Hive metastore', icon: 'database', tone: 'violet', delay: 0.3,
      cols: [{ h: 'knows', w: 110 }, { h: 'value', w: 200 }],
      rows: [
        { c: ['table', 'events'], key: 'hm-table' },
        { c: ['location', 's3://lake/events/'], key: 'hm-loc' },
        { c: ['partitions', 'Mar 5, Mar 6'], key: 'hm-parts' },
        { c: ['files', 'not tracked'], key: 'hm-files', bg: 'rose', em: [1] },
      ] }).svg;
    body += chip(671, 300, 'to plan a query: LIST the prefix', { icon: 'search', iconVar: '--accent', w: 300, delay: 0.8 });
    body += chip(671, 344, 'S3 LIST returns ≤ 1,000 keys per call', { icon: 'listOrdered', iconVar: '--amber', w: 330, delay: 0.9 });
    body += chip(671, 388, '1,200 files × 2 MB: the small-file tax', { icon: 'alert', iconVar: '--red', w: 330, delay: 1.0 });
    body += caption(VW / 2, 470, 'The "table" is a naming convention: whatever files sit under the prefix right now are the table.', { delay: 1.3 });
    return done('A Hive-style table: a folder of Parquet files that the metastore does not track');
  }

  /* ── crash: no atomic commit ─────────────────────────────────────────── */
  if (view === 'crash') {
    body += grid(24, 80, { name: 'writer: append Mar 7', icon: 'download', tone: 'amber',
      cols: [{ h: 'time', w: 60 }, { h: 'action', w: 250 }],
      rows: [
        { c: ['t1', 'write part-000.parquet'], key: 'w1' },
        { c: ['t2', 'write part-001.parquet'], key: 'w2' },
        { c: ['t3', 'executor dies'], key: 'w3', bg: 'rose', em: [1] },
        { c: ['—', 'part-002.parquet never written'], key: 'w4', ghost: true },
      ] }).svg;
    body += grid(430, 80, { name: 'reader: Mar 7 query', icon: 'search', tone: 'accent', delay: 0.3,
      cols: [{ h: 'time', w: 60 }, { h: 'LIST finds', w: 210 }, { h: 'answer', w: 110 }],
      rows: [
        { c: ['t0', 'no files', 'empty'], key: 'r0' },
        { c: ['t1', 'part-000', 'partial'], key: 'r1' },
        { c: ['t2', 'part-000, part-001', 'partial'], key: 'r2' },
        { c: ['after', '2 of 3 files, forever', 'wrong'], key: 'r3', bg: 'rose', em: [2] },
      ] }).svg;
    body += chip(VW / 2, 320, 'no atomic commit: files appear one at a time', { icon: 'alert', iconVar: '--red', w: 390, delay: 0.8 });
    body += chip(VW / 2, 364, 'overwrite = delete, then write: a gap with no data', { icon: 'trash', iconVar: '--amber', w: 420, delay: 0.9 });
    body += chip(VW / 2, 408, 'two writers: nothing detects the conflict', { icon: 'merge', iconVar: '--amber', w: 360, delay: 1.0 });
    body += caption(VW / 2, 480, 'Readers see whatever files exist at the moment they list. A crash leaves half a write behind for good.', { delay: 1.3 });
    return done('A writer crashes after two of three files and readers see a partial table');
  }

  /* ── layers: metadata over the same files ───────────────────────────── */
  if (view === 'layers') {
    const cat = grid(24, 70, { name: 'catalog', icon: 'database', tone: 'violet',
      cols: [{ h: 'table', w: 84 }, { h: 'current', w: 120 }], rows: [{ c: ['db.events', 'v3.metadata.json'], key: 'cat' }] });
    const meta = grid(280, 70, { name: 'v3.metadata.json', icon: 'file', tone: 'accent', delay: 0.15,
      cols: [{ h: 'field', w: 110 }, { h: 'value', w: 100 }],
      rows: [{ c: ['schema', 'id 1'], key: 'md-schema' }, { c: ['partition spec', 'event_date'], key: 'md-spec' },
        { c: ['snapshots', 'v1, v2, v3'], key: 'md-snaps' }, { c: ['current', 'v3'], key: 'md-cur', em: [1] }] });
    const ml = grid(540, 70, { name: 'manifest list', icon: 'listOrdered', tone: 'accent', delay: 0.3,
      cols: [{ h: 'manifest', w: 90 }, { h: 'covers', w: 90 }],
      rows: [{ c: ['m1.avro', 'Mar 5'], key: 'ml1' }, { c: ['m2.avro', 'Mar 6'], key: 'ml2' }, { c: ['m3.avro', 'Mar 7'], key: 'ml3' }] });
    const mf = grid(770, 70, { name: 'manifest m3', icon: 'file', tone: 'accent', delay: 0.45,
      cols: [{ h: 'data file', w: 90 }, { h: 'per-file stats', w: 130 }],
      rows: [{ c: ['part-000', 'rows, min/max'], key: 'mf0' }, { c: ['part-001', 'rows, min/max'], key: 'mf1' }, { c: ['part-002', 'rows, min/max'], key: 'mf2' }] });
    body += cat.svg + meta.svg + ml.svg + mf.svg;
    body += link(cat, 0, meta, 3, { delay: 0.6 });
    body += link(meta, 3, ml, 0, { delay: 0.7 });
    body += link(ml, 2, mf, 0, { delay: 0.8 });
    body += grid(24, 300, { name: '_delta_log/ (Delta Lake)', icon: 'scroll', tone: 'green', delay: 0.6,
      cols: [{ h: 'file', w: 210 }, { h: 'actions', w: 170 }],
      rows: [
        { c: ['000…000.json', 'add Mar 5 files'], key: 'dl0' },
        { c: ['000…001.json', 'add Mar 6 files'], key: 'dl1' },
        { c: ['000…002.json', 'add Mar 7 files'], key: 'dl2' },
        { c: ['…checkpoint.parquet', 'every 10 commits'], key: 'dlc' },
      ] }).svg;
    body += grid(450, 300, { name: '.hoodie/ (Apache Hudi)', icon: 'clock', tone: 'amber', delay: 0.75,
      cols: [{ h: 'instant', w: 130 }, { h: 'action', w: 110 }],
      rows: [{ c: ['Mar 5 02:10', 'commit'], key: 'hu0' }, { c: ['Mar 6 02:10', 'commit'], key: 'hu1' }, { c: ['Mar 7 02:10', 'commit'], key: 'hu2' }] }).svg;
    body += chip(870, 330, 'same Parquet data files', { icon: 'file', iconVar: '--accent', w: 220, delay: 1.0 });
    body += chip(870, 374, 'files listed, not LISTed', { icon: 'check', iconVar: '--green', w: 220, delay: 1.1 });
    body += chip(870, 418, 'stats let a scan skip files', { icon: 'search', iconVar: '--violet', w: 240, delay: 1.2 });
    body += caption(VW / 2, 540, 'A table format adds a metadata layer that names exactly which files make up each version of the table.', { delay: 1.4 });
    return done('Iceberg metadata tree, Delta log and Hudi timeline over the same data files');
  }

  /* ── commit: one pointer swap; snapshots and time travel ────────────── */
  if (view === 'commit') {
    body += grid(24, 70, { name: 'catalog', icon: 'database', tone: 'violet',
      cols: [{ h: 'table', w: 100 }, { h: 'current', w: 160 }],
      rows: [{ c: ['db.events', { t: 'v3.metadata.json', key: 'ptr' }], key: 'cat' }] }).svg;
    body += grid(24, 206, { name: 'two writers, one pointer', icon: 'merge', tone: 'amber', delay: 0.2,
      cols: [{ h: 'writer', w: 70 }, { h: 'base', w: 50 }, { h: 'swap', w: 110 }, { h: 'result', w: 140 }],
      rows: [
        { c: ['A', 'v3', 'v3 → v4', 'committed'], key: 'wA' },
        { c: ['B', 'v3', 'v3 → v4', 'fails: now v4'], key: 'wB' },
        { c: ['B again', 'v4', 'v4 → v5', 'committed'], key: 'wB2', ghost: true },
      ] }).svg;
    body += grid(500, 70, { name: 'snapshots', icon: 'layers', tone: 'accent', delay: 0.3,
      cols: [{ h: 'version', w: 80 }, { h: 'committed', w: 110 }, { h: 'operation', w: 100 }, { h: 'by', w: 110 }],
      rows: [
        { c: ['v1', 'Mar 5 02:10', 'append', 'daily job'], key: 's1' },
        { c: ['v2', 'Mar 6 02:10', 'append', 'daily job'], key: 's2' },
        { c: ['v3', 'Mar 7 02:10', 'append', 'daily job'], key: 's3' },
        { c: ['v4', 'Mar 8 09:00', 'append', 'writer A'], key: 's4', ghost: true },
        { c: ['v5', 'Mar 8 09:01', 'append', 'writer B'], key: 's5', ghost: true },
      ] }).svg;
    body += sqlCard(500, 340, { name: 'time travel (Spark SQL)', w: 510, delay: 0.6, lines: [
      '-- Delta Lake: version number or timestamp', 'SELECT * FROM events VERSION AS OF 3;', "SELECT * FROM events TIMESTAMP AS OF '2025-03-07 12:00';",
      '-- Iceberg: snapshot id or timestamp', 'SELECT * FROM events VERSION AS OF <snapshot_id>;'] }).svg;
    body += chip(235, 404, 'commit = one atomic pointer swap', { icon: 'lock', iconVar: '--green', w: 300, delay: 0.9 });
    body += chip(235, 448, 'lost the race → re-read, retry', { icon: 'replay', iconVar: '--amber', w: 280, delay: 1.0 });
    body += chip(235, 492, 'every commit is a snapshot', { icon: 'layers', iconVar: '--accent', w: 250, delay: 1.1 });
    body += caption(VW / 2, 560, 'Readers follow the pointer, so they see v3 or v4, never half of v4. Older snapshots stay readable.', { delay: 1.3 });
    return done('Two writers race to swap the table pointer; snapshots enable time travel');
  }

  /* ── cowmor: copy-on-write vs merge-on-read for one deleted row ──────── */
  if (view === 'cowmor') {
    const ROWS = [['e101', 'u1'], ['e102', 'u2'], ['e103', 'u3'], ['e104', 'u4']];
    body += grid(24, 60, { name: 'part-001 · 256 MB', icon: 'file', tone: 'accent',
      cols: [{ h: 'event_id', w: 100 }, { h: 'user_id', w: 90 }],
      rows: ROWS.map(([e, u], i) => ({ c: [e, u], key: 'src-' + e, bg: u === 'u3' ? 'rose' : undefined, em: u === 'u3' ? [1] : [] }))
        .concat([{ c: ['… 262 K more', ''], key: 'src-more' }]) }).svg;
    body += sqlCard(24, 300, { name: 'GDPR delete', w: 212, delay: 0.3, lines: ['DELETE FROM events', "WHERE user_id = 'u3';"] }).svg;
    body += grid(330, 60, { name: 'COW: new file', icon: 'file', tone: 'amber', delay: 0.4,
      cols: [{ h: 'event_id', w: 100 }, { h: 'user_id', w: 90 }],
      rows: ROWS.filter(r => r[1] !== 'u3').map(([e, u]) => ({ c: [e, u], key: 'cow-' + e, ghost: true }))
        .concat([{ c: ['… 262 K more', ''], key: 'cow-more', ghost: true }]) }).svg;
    body += grid(610, 60, { name: 'MOR: delete file', icon: 'trash', tone: 'violet', delay: 0.5,
      cols: [{ h: 'data file', w: 110 }, { h: 'position', w: 90, end: true }],
      rows: [{ c: ['part-001', '2'], key: 'del', ghost: true }] }).svg;
    body += chip(720, 210, 'reader: part-001 minus row 2', { icon: 'search', iconVar: '--violet', w: 260, delay: 0.8 });
    body += chip(436, 290, 'rewrites all 256 MB', { icon: 'alert', iconVar: '--amber', w: 200, delay: 0.9 });
    body += chip(720, 254, 'writes a few bytes', { icon: 'bolt', iconVar: '--green', w: 180, delay: 1.0 });
    body += grid(260, 340, { name: 'who does what', icon: 'book', tone: 'slate', delay: 0.7,
      cols: [{ h: 'format', w: 110 }, { h: 'copy-on-write', w: 180 }, { h: 'merge-on-read', w: 330 }],
      rows: [
        { c: ['Iceberg', 'default (Spark)', 'delete files (v2), vectors (v3)'], key: 'eng-ice' },
        { c: ['Delta Lake', 'classic rewrite', 'deletion vectors'], key: 'eng-delta' },
        { c: ['Hudi', 'COPY_ON_WRITE table', 'MERGE_ON_READ: log files'], key: 'eng-hudi' },
      ] }).svg;
    body += caption(VW / 2, 560, 'Copy-on-write pays at write time, merge-on-read pays at read time until compaction folds the deletes in.', { delay: 1.3 });
    return done('Deleting one row: copy-on-write rewrites the file, merge-on-read writes a delete file');
  }

  /* ── numbers: what changing rows costs ──────────────────────────────── */
  if (view === 'numbers') {
    body += grid(209, 90, { name: 'changing rows · 10,000 files of 256 MB', icon: 'scale', tone: 'accent',
      cols: [{ h: 'change', w: 230 }, { h: 'files touched', w: 120, end: true }, { h: 'COW rewrites', w: 130, end: true }, { h: 'MOR writes', w: 120, end: true }],
      rows: [
        { c: ['1 row', '1', '256 MB', '≈ 1 KB'], key: 'n1' },
        { c: ['1,000 rows, clustered', '1', '256 MB', '≈ 1 MB'], key: 'n2' },
        { c: ['1,000 rows, scattered', '952', '238 GB', '≈ 1 MB'], key: 'n3', bg: 'rose', em: [2] },
        { c: ['100,000 rows, scattered', '10,000', '2.4 TB', '≈ 98 MB'], key: 'n4' },
      ] }).svg;
    body += chip(VW / 2, 330, 'COW cost follows files touched, not rows changed', { icon: 'file', iconVar: '--amber', w: 420, delay: 0.9 });
    body += chip(VW / 2, 374, 'MOR moves the cost to every read until compaction', { icon: 'search', iconVar: '--violet', w: 430, delay: 1.0 });
    body += chip(VW / 2, 418, 'assumes ~1 KB rows, updates spread at random', { icon: 'sliders', iconVar: '--accent', w: 390, delay: 1.1 });
    body += caption(VW / 2, 490, 'A thousand scattered updates touch about a thousand files: copy-on-write rewrites every one of them.', { delay: 1.3 });
    return done('Bytes written by copy-on-write and merge-on-read for four kinds of change');
  }

  /* ── hidden: hidden partitioning and partition evolution ────────────── */
  if (view === 'hidden') {
    body += sqlCard(24, 60, { name: 'Hive-style partitions', w: 466, tone: 'rose', lines: [
      'CREATE TABLE events (…, event_ts TIMESTAMP,', '  event_date DATE) PARTITIONED BY (event_date);', '-- the analyst filters the timestamp only:',
      "SELECT … WHERE event_ts >= '2025-03-07';", '-- no event_date filter: every partition read'] }).svg;
    body += sqlCard(520, 60, { name: 'Iceberg hidden partitioning', w: 490, tone: 'green', delay: 0.3, lines: [
      'CREATE TABLE events (…, event_ts TIMESTAMP)', '  USING iceberg PARTITIONED BY (days(event_ts));',
      "SELECT … WHERE event_ts >= '2025-03-07';", '-- Iceberg maps the filter to days: pruned'] }).svg;
    body += grid(24, 282, { name: 'partition specs', icon: 'layers', tone: 'accent', delay: 0.5,
      cols: [{ h: 'spec', w: 80 }, { h: 'transform', w: 150 }, { h: 'files', w: 200 }],
      rows: [
        { c: ['spec 0', 'days(event_ts)', 'written before Mar 8'], key: 'spec0' },
        { c: ['spec 1', 'hours(event_ts)', 'written from Mar 8'], key: 'spec1', ghost: true },
      ] }).svg;
    body += sqlCard(520, 282, { name: 'evolve the spec', w: 490, delay: 0.6, lines: [
      '-- metadata only: old files keep spec 0', 'ALTER TABLE events DROP PARTITION FIELD days(event_ts);', 'ALTER TABLE events ADD PARTITION FIELD hours(event_ts);'] }).svg;
    body += chip(250, 470, 'no rewrite of old files', { icon: 'check', iconVar: '--green', w: 220, delay: 0.9 });
    body += chip(765, 470, 'Delta: generated columns, liquid clustering', { icon: 'database', iconVar: '--accent', w: 380, delay: 1.0 });
    body += caption(VW / 2, 540, 'The partition value is derived from a column, so queries filter the column and still prune, and the rule can change.', { delay: 1.3 });
    return done('Hidden partitioning and partition evolution in Iceberg');
  }

  /* ── maintain: compaction and snapshot expiry ───────────────────────── */
  if (view === 'maintain') {
    body += grid(24, 60, { name: 'Mar 6, before', icon: 'file', tone: 'amber',
      cols: [{ h: 'file', w: 150 }, { h: 'size', w: 90, end: true }],
      rows: [
        { c: ['part-00000', '2 MB'], key: 'sm0' }, { c: ['part-00001', '2 MB'], key: 'sm1' },
        { c: ['… 1,198 more', '2 MB each'], key: 'smm' },
      ] }).svg;
    body += grid(24, 250, { name: 'Mar 6, after', icon: 'file', tone: 'green', delay: 0.2,
      cols: [{ h: 'file', w: 150 }, { h: 'size', w: 90, end: true }],
      rows: [
        { c: ['c-0 … c-8', '256 MB each'], key: 'cp0', ghost: true }, { c: ['c-9', '96 MB'], key: 'cp9', ghost: true },
      ] }).svg;
    body += grid(312, 60, { name: 'snapshots', icon: 'layers', tone: 'accent', delay: 0.3,
      cols: [{ h: 'version', w: 70 }, { h: 'operation', w: 100 }, { h: 'what', w: 160 }],
      rows: [
        { c: ['v1', 'append', 'Mar 5 · 2 files'], key: 'x1' },
        { c: ['v2', 'append', 'Mar 6 · 1,200 files'], key: 'x2' },
        { c: ['v3', 'append', 'Mar 7 · 3 files'], key: 'x3' },
        { c: ['v4', 'append', 'writer A'], key: 'x4' },
        { c: ['v5', 'append', 'writer B'], key: 'x5' },
        { c: ['v6', 'replace', 'compaction'], key: 'x6', ghost: true, bg: 'green' },
      ] }).svg;
    body += chip(855, 100, 'compaction: 1,200 → 10 files', { icon: 'merge', iconVar: '--green', w: 280, delay: 0.8 });
    body += chip(855, 144, 'v1–v5 still need the old files', { icon: 'alert', iconVar: '--amber', w: 280, delay: 0.9 });
    body += chip(855, 188, 'expire → unreferenced files deleted', { icon: 'trash', iconVar: '--red', w: 300, delay: 1.0 });
    body += chip(855, 232, 'time travel now starts at v6', { icon: 'clock', iconVar: '--accent', w: 260, delay: 1.1 });
    body += sqlCard(312, 362, { name: 'maintenance', w: 698, delay: 0.6, lines: [
      '-- Iceberg (Spark procedures)', "CALL cat.system.rewrite_data_files(table => 'db.events');",
      "CALL cat.system.expire_snapshots(table => 'db.events',", "  older_than => TIMESTAMP '2025-03-09 00:00:00');",
      '-- Delta Lake: OPTIMIZE events;  VACUUM events RETAIN 168 HOURS;'] }).svg;
    body += caption(VW / 2, 568, 'Compaction makes reads fast again; expiring snapshots is what finally frees the storage, and ends time travel.', { delay: 1.3 });
    return done('Compaction rewrites small files and snapshot expiry deletes the files no snapshot needs');
  }

  /* ── recap ─────────────────────────────────────────────────────────── */
  body += grid(60, 70, { name: 'table formats cheat sheet', icon: 'book', tone: 'accent',
    cols: [{ h: 'concern', w: 130 }, { h: 'Iceberg', w: 260 }, { h: 'Delta Lake', w: 250 }, { h: 'Hudi', w: 260 }],
    rows: [
      { c: ['metadata', 'metadata.json → manifests', '_delta_log + checkpoints', '.hoodie timeline'], key: 'r-meta' },
      { c: ['commit', 'catalog pointer swap', 'next log file, put-if-absent', 'timeline instant'], key: 'r-commit' },
      { c: ['time travel', 'snapshot id / timestamp', 'version / timestamp', 'instant time'], key: 'r-tt' },
      { c: ['row changes', 'COW or delete files', 'COW or deletion vectors', 'COW or MOR table type'], key: 'r-rows' },
      { c: ['partitioning', 'hidden, evolvable', 'columns, liquid clustering', 'partition path fields'], key: 'r-part' },
      { c: ['upkeep', 'rewrite, expire_snapshots', 'OPTIMIZE, VACUUM', 'compaction, cleaner'], key: 'r-upkeep' },
    ] }).svg;
  body += chip(VW / 2, 360, 'files + metadata that names them = a table', { icon: 'layers', iconVar: '--accent', w: 380, delay: 1.0 });
  body += chip(VW / 2, 406, 'atomic commits, snapshots, row-level changes', { icon: 'lock', iconVar: '--green', w: 390, delay: 1.1 });
  body += caption(VW / 2, 480, 'Three formats, one idea: a commit swaps which list of files is the table.', { delay: 1.3 });
  return done('A cheat sheet comparing Iceberg, Delta Lake and Hudi');
}
