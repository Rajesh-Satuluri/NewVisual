/* content/lakehouse-table-formats.js — "Lakehouse Table Formats", as DATA.
   Why a folder of Parquet files is not a table (no atomic commit, listing,
   small files), and how Apache Iceberg, Delta Lake and Apache Hudi make it
   one: a metadata layer that names the files of each version, commits by an
   atomic pointer swap or log entry, snapshots and time travel, copy-on-write
   vs merge-on-read for row-level changes, hidden partitioning and partition
   evolution (Iceberg), and the upkeep: compaction and snapshot expiry.

   One running example: an `events` table partitioned by event date. Mar 5 is
   two 256 MB files, Mar 6 is 1,200 files of 2 MB from one over-parallel job,
   Mar 7 is written as three files.
   Drawn by db/lakehouse-table-formats-scene.js. */

import { fmt } from '../db/learn-cards.js';

const ROWS_PER_MB = 1024;            // ~1 KB rows
const touched = v => v.lay === 'c'
  ? Math.min(v.F, Math.ceil(v.U / (v.S * ROWS_PER_MB)))
  : v.F * (1 - Math.pow(1 - 1 / v.F, v.U));
const MB = 1024 * 1024;
const cowBytes = v => touched(v) * v.S * MB;
const morBytes = v => v.U * 1024;

export const lakehouseTableFormatsLesson = {
  id: 'lakehouse-table-formats',
  title: 'Lakehouse Table Formats',
  group: 'Product Analytics Modeling',
  summary: 'A folder of Parquet files has no atomic commit, must be listed to be read, and fills up with small files. Table formats (Apache Iceberg, Delta Lake, Apache Hudi) add a metadata layer that names exactly which files make up each version of the table. A commit swaps one pointer or adds one log entry, so readers see whole versions, old versions stay readable (time travel), and rows can be updated by rewriting files (copy-on-write) or by recording deletes to merge at read time (merge-on-read). The price is upkeep: compaction and snapshot expiry.',
  minutes: 15,
  level: 'intermediate',
  metrics: ['snapshots', 'dataFiles', 'filesRewritten', 'deleteFiles'],
  legend: [],
  goals: [
    { text: 'Why a folder of files is a fragile table: listing and small files', step: 0 },
    { text: 'No atomic commit: what readers see when a writer crashes', step: 1 },
    { text: 'The metadata layer: Iceberg tree, Delta log, Hudi timeline', step: 2 },
    { text: 'Commit by swapping one pointer; snapshots and time travel', step: 3 },
    { text: 'Row-level changes: copy-on-write vs merge-on-read', step: 4 },
    { text: 'What changing rows costs, in bytes', step: 5 },
    { text: 'Hidden partitioning and partition evolution (Iceberg)', step: 6 },
    { text: 'Upkeep: compaction and snapshot expiry', step: 7 },
  ],

  check: {
    q: `A nightly job runs <code>DELETE FROM events WHERE user_id IN (…)</code> for about 1,000 users who asked to be erased. Their rows are scattered across a 10,000-file Iceberg table with the default copy-on-write deletes, and each run rewrites hundreds of GB. What is the best fix?`,
    answer: 2,
    options: [
      { text: 'Partition the table by user_id, so each user’s rows sit in one partition', why: 'Millions of users means millions of tiny partitions: the small-file problem at its worst, and every query by date now reads all of them.' },
      { text: 'Expire old snapshots right after the delete, so less data is rewritten', why: 'Expiry deletes files no snapshot needs any more. It frees storage afterwards but does not change how many files the delete has to rewrite.' },
      { text: 'Switch deletes to merge-on-read, and compact and expire snapshots on a schedule', why: 'Right. A merge-on-read delete records row positions instead of rewriting about 950 files; compaction and expiry later remove the rows physically.' },
      { text: 'Issue the deletes one user at a time, so each commit rewrites fewer files', why: 'Each commit still rewrites every file it touches, and a file holding two of the users is rewritten twice. More commits, the same or more bytes.' },
    ],
  },

  steps: [
    { // 0 — SETUP / a folder of files
      chapter: 'setup', short: 'Folder',
      title: 'A table used to be a folder',
      body: [
        `In a classic data lake a "table" is a directory in object storage: <code>s3://lake/events/</code>, one sub-folder per partition (<code>event_date=2025-03-05/</code>), Parquet files inside. The Hive metastore remembers the table's location and its partitions, but <b>not its files</b>. Whatever files sit under the prefix when a query starts are the table.`,
        `So every query plan begins by <b>listing</b>. Object stores list slowly and in pages: S3's ListObjectsV2 returns at most 1,000 keys per call, so a table with a few hundred thousand files spends seconds to minutes just finding them, before reading a byte. And nothing knows a file's row count or min/max values until it is opened.`,
        `Then the <span class="term">small-file problem</span>. One job wrote Mar 6 with 1,200 parallel tasks, so Mar 6 is 1,200 files of 2 MB instead of ten of 256 MB. Each file costs a request, a footer read and scheduling overhead, so the same 2.4 GB reads many times slower than it should.`,
      ],
      callout: { kind: 'insight', text: 'A Hive-style table is a naming convention: the files under a prefix. Finding them means listing, and nothing tracks which files belong together.' },
      aside: [
        { kind: 'practice', text: `Small files usually come from parallelism, not data volume: many tasks each writing a sliver of every partition, or a stream committing every few seconds. In Spark, repartition by the partition column before the write (<code>df.repartition("event_date")</code>) so each partition gets a few large files.` },
        { kind: 'gotcha', text: `Before December 2020, S3 listings were only eventually consistent and could miss a file that had just been written. S3 is strongly consistent now, but a listing still cannot tell a finished file from one that a running or crashed job left behind.` },
      ],
      metrics: { snapshots: 'none', dataFiles: 1202, filesRewritten: 0, deleteFiles: 0 },
      beats: [
        { say: 'The table is a folder: one sub-folder per event date, Parquet files inside.', show: ['s3://lake/events/'], para: 0,
          fx: [{ sweep: ['#dir5', '#f5a', '#f5b', '#dir6', '#f6a', '#f6b', '#f6more'] }] },
        { say: 'The metastore knows the location and the partitions, but not which files exist.', show: ['Hive metastore'], para: 0,
          fx: [{ sweep: ['#hm-table', '#hm-loc', '#hm-parts'] }, { pulse: '#hm-files', tone: 'bad', at: 1000 }] },
        { say: 'So a query starts by listing the prefix, at most 1,000 keys per call.', show: ['s3://lake/events/', 'to plan a query: LIST the prefix', 'S3 LIST returns'], para: 1,
          fx: [{ pulse: 'to plan a query: LIST the prefix' }, { sweep: ['#dir5', '#dir6'], at: 400 }, { pulse: 'S3 LIST returns', at: 1100 }] },
        { say: 'Mar 6 is 1,200 files of 2 MB: every one costs a request and a footer read.', show: ['s3://lake/events/', '1,200 files × 2 MB'], para: 2,
          fx: [{ pulse: ['#f6a', '#f6b', '#f6more'], tone: 'warn' }, { tag: ['#f6more', 'small files'], tone: 'warn', at: 500 }, { pulse: '1,200 files × 2 MB', at: 900 }] },
      ],
      scene: { view: 'folder', note: 'A table as a folder of Parquet files; the metastore tracks partitions, not files. Mar 6 is 1,200 small files.' },
    },

    { // 1 — PROBLEM / no atomic commit
      chapter: 'problem', short: 'No commit',
      title: 'No atomic commit',
      body: [
        `A job appends Mar 7 as three files. It writes <code>part-000</code> at t1 and <code>part-001</code> at t2, then its executor dies. <code>part-002</code> is never written. There is no commit step to skip: the two files are simply there, and to every reader they <em>are</em> Mar 7.`,
        `A dashboard querying during the write sees nothing at t0, one file at t1, two at t2, and after the crash it sees two of three files for good. An overwrite is worse: delete the old files, then write the new ones, and in between the partition is empty. Two jobs writing the same partition at once silently interleave; nothing detects the conflict.`,
        `Spark's classic file committer writes to temporary paths and renames them at the end, but on object stores a "rename" is a copy plus a delete, file by file, so even the end of the job is not one atomic step. What is missing is one place that says "the table is now exactly these files".`,
      ],
      callout: { kind: 'warn', text: 'Files become visible one at a time, so readers can see half a write, and a crash leaves it there. Overwrites open a window with no data at all.' },
      aside: [
        { kind: 'gotcha', text: `The "fix" teams reach for is a <code>_SUCCESS</code> marker file plus a convention that readers check it. It works until a tool that does not know the convention reads the folder, or a retry writes into a folder whose old <code>_SUCCESS</code> is still there.` },
        { kind: 'interview', text: `"Why not just Parquet on S3?" A strong answer lists concrete failures: partial reads during writes, no isolation between concurrent writers, no row-level update or delete short of rewriting partitions, listing-bound planning, and schema changes nobody enforces. Then: a table format fixes them with metadata, not new storage.` },
      ],
      metrics: { snapshots: 'none', dataFiles: 1204, filesRewritten: 0, deleteFiles: 0 },
      beats: [
        { say: 'The writer appends Mar 7 as three files, one after another.', show: ['writer: append Mar 7'], para: 0,
          fx: [{ sweep: ['#w1', '#w2'] }] },
        { say: 'At t3 the executor dies. part-002 is never written.', show: ['writer: append Mar 7'], para: 0,
          fx: [{ crash: '#w3' }, { pulse: '#w4', tone: 'bad', at: 600 }] },
        { say: 'A reader listing at t1 or t2 sees a partial Mar 7.', show: ['writer: append Mar 7', 'reader: Mar 7 query'], para: 1,
          fx: [{ fly: ['#w1', '#r1'], kind: 'read', label: '1 file' }, { fly: ['#w2', '#r2'], kind: 'read', label: '2 files', at: 600 }, { tag: ['#r2', 'partial'], tone: 'warn', at: 1300 }] },
        { say: 'After the crash, two of three files are Mar 7 forever.', show: ['reader: Mar 7 query', 'no atomic commit'], para: 1,
          fx: [{ pulse: '#r3', tone: 'bad' }, { pulse: 'no atomic commit', tone: 'bad', at: 500 }] },
        { say: 'Overwrites leave a window with no data, and concurrent writers are not detected.', show: ['overwrite = delete, then write', 'two writers: nothing detects the conflict'], para: 1,
          fx: [{ pulse: 'overwrite = delete, then write' }, { pulse: 'two writers: nothing detects the conflict', at: 500 }] },
      ],
      scene: { view: 'crash', note: 'The writer dies after two of three files; readers see a partial Mar 7, and keep seeing it.' },
    },

    { // 2 — SOLUTION / metadata over files
      chapter: 'solution', short: 'Metadata',
      title: 'A table format: metadata over the files',
      body: [
        `A <span class="term">table format</span> keeps the data files (still Parquet) and adds metadata that <b>lists them explicitly</b>, version by version. In <b>Apache Iceberg</b> the catalog points to the current <code>metadata.json</code> (schema, partition spec, the list of snapshots); each snapshot has a <b>manifest list</b>; each manifest lists data files with per-file statistics (row count, column min/max, null counts).`,
        `<b>Delta Lake</b> keeps a transaction log in <code>_delta_log/</code>: numbered JSON files, one per commit, each with <code>add</code> and <code>remove</code> actions for data files, and a Parquet checkpoint every 10 commits by default so readers do not replay the whole log. <b>Apache Hudi</b> keeps a timeline of instants (commits, delta commits, compactions, cleans) in <code>.hoodie/</code>, plus a metadata table that indexes the files.`,
        `Either way, planning a query reads the metadata instead of listing storage, and the statistics let it skip files whose min/max cannot match the filter. The table is now "exactly the files the current version names", regardless of what else lies in the folder.`,
      ],
      callout: { kind: 'insight', text: 'Same Parquet files, plus metadata that names the files of each version and their statistics. The folder no longer defines the table; the metadata does.' },
      aside: [
        { kind: 'practice', text: `Iceberg exposes its metadata as tables you can query: <code>SELECT file_path, record_count FROM db.events.files</code>, or <code>db.events.snapshots</code> and <code>db.events.manifests</code>. Delta has <code>DESCRIBE HISTORY events</code> and <code>DESCRIBE DETAIL events</code>. They are the first place to look when a table gets slow.` },
        { kind: 'interview', text: `"Iceberg vs Delta vs Hudi?" A strong answer starts with what they share (metadata layer, atomic commits, snapshots, row-level changes), then the differences that matter: Iceberg's engine-neutral spec, hidden partitioning and partition evolution; Delta's log and its depth in Spark and Databricks; Hudi's origins in upserts and incremental pulls from streams.` },
      ],
      metrics: { snapshots: 3, dataFiles: 1205, filesRewritten: 0, deleteFiles: 0 },
      beats: [
        { say: 'The catalog holds one pointer: db.events → v3.metadata.json.', show: ['catalog'], para: 0,
          fx: [{ pulse: '#cat' }, { draw: ['catalog', 'v3.metadata.json'], at: 400 }] },
        { say: 'The metadata file holds the schema, the partition spec and the snapshots; v3 is current.', show: ['catalog', 'v3.metadata.json'], para: 0,
          fx: [{ sweep: ['#md-schema', '#md-spec', '#md-snaps', '#md-cur'] }] },
        { say: 'v3’s manifest list points to manifests; each manifest lists data files with their stats.', show: ['v3.metadata.json', 'manifest list', 'manifest m3'], para: 0,
          fx: [{ fly: ['#md-cur', '#ml1'], kind: 'read', label: 'v3' }, { fly: ['#ml3', '#mf0'], kind: 'read', label: 'm3', at: 700 }, { sweep: ['#mf0', '#mf1', '#mf2'], at: 1300 }] },
        { say: 'Delta Lake records the same facts as a log: one JSON file per commit, add and remove actions.', show: ['_delta_log/ (Delta Lake)'], para: 1,
          fx: [{ sweep: ['#dl0', '#dl1', '#dl2'] }, { pulse: '#dlc', at: 1100 }] },
        { say: 'Hudi keeps a timeline of instants in .hoodie/.', show: ['.hoodie/ (Apache Hudi)'], para: 1,
          fx: [{ sweep: ['#hu0', '#hu1', '#hu2'] }] },
        { say: 'Planning reads metadata, not a LIST, and per-file stats skip files that cannot match.', show: ['files listed, not LISTed', 'stats let a scan skip files', 'manifest m3'], para: 2,
          fx: [{ pulse: 'files listed, not LISTed', tone: 'good' }, { pulse: 'stats let a scan skip files', at: 500 }] },
      ],
      scene: { view: 'layers', note: 'Iceberg: catalog → metadata.json → manifest list → manifests → files. Delta: a numbered log. Hudi: a timeline.' },
    },

    { // 3 — TECHNIQUE / atomic commit, snapshots, time travel
      chapter: 'technique', short: 'Commit',
      title: 'Commit = swap one pointer; every commit is a snapshot',
      body: [
        `A writer first writes its new data files and new metadata (manifests, manifest list, <code>v4.metadata.json</code>), all invisible. Then it <b>commits</b> by asking the catalog to swap the pointer from v3 to v4, <em>only if it still says v3</em>: an atomic compare-and-swap. Readers follow the pointer, so they see v3 or v4, never half of v4. If the job dies before the swap, the files it wrote are orphans that no version references.`,
        `Concurrency is <span class="term">optimistic</span>. Writers A and B both start from v3. A swaps first. B's swap fails because the pointer now says v4, so B re-reads v4, checks that A's changes do not conflict with its own (two appends never do), rebuilds its metadata on top, and commits v5. Delta does the same with its log: a commit is creating <code>000…004.json</code>, which must not already exist; the loser checks for conflicts and tries <code>…005.json</code>.`,
        `Every commit leaves a <span class="term">snapshot</span>, and old snapshots stay readable: <b>time travel</b>. Delta: <code>SELECT * FROM events VERSION AS OF 3</code> or <code>TIMESTAMP AS OF '2025-03-07 12:00'</code>. Iceberg in Spark: <code>VERSION AS OF &lt;snapshot_id&gt;</code> or a timestamp. A bad write is undone by rolling back: <code>RESTORE TABLE events TO VERSION AS OF 3</code> (Delta), <code>CALL cat.system.rollback_to_snapshot('db.events', &lt;id&gt;)</code> (Iceberg).`,
      ],
      callout: { kind: 'insight', text: 'A commit is one atomic step: a pointer swap (Iceberg) or a new log entry (Delta). Losers re-read and retry. Each commit is a snapshot you can query later.' },
      aside: [
        { kind: 'gotcha', text: `The atomic step needs support from somewhere. Iceberg relies on the catalog (Hive metastore, Glue, a JDBC database, a REST catalog such as Polaris, or Nessie) for its compare-and-swap. Delta needs put-if-absent from storage; on S3, multi-cluster writers historically needed a DynamoDB-backed LogStore for it.` },
        { kind: 'interview', text: `"Two jobs write the same table at once: what happens?" A strong answer: optimistic concurrency. Both prepare, one commits, the other detects that the base moved, re-validates and retries. Appends do not conflict; two jobs rewriting the same files do, and one of them fails with a conflict error rather than corrupting data.` },
      ],
      changes: ['+ v4 (writer A), + v5 (writer B, retried on v4)', '~ catalog pointer v3 → v4 → v5'],
      metrics: { snapshots: 5, dataFiles: 1207, filesRewritten: 0, deleteFiles: 0 },
      beats: [
        { say: 'The table is whatever the catalog pointer names: v3 now.', show: ['catalog', 'snapshots'], para: 0,
          fx: [{ pulse: '#ptr' }, { sweep: ['#s1', '#s2', '#s3'], at: 400 }] },
        { say: 'Writer A commits first: the pointer swaps from v3 to v4 in one step.', show: ['catalog', 'two writers, one pointer', 'snapshots', 'commit = one atomic pointer swap'], para: 0,
          fx: [{ fly: ['#wA', '#ptr'], kind: 'write', label: 'v3 → v4' }, { relabel: ['#ptr', 'v4.metadata.json'], at: 800 }, { fill: '#s4', at: 900 }, { lock: '#cat', label: 'CAS', tone: 'good', at: 900 }] },
        { say: 'Writer B also expected v3. Its swap fails: the pointer already says v4.', show: ['catalog', 'two writers, one pointer'], para: 1,
          fx: [{ fly: ['#wB', '#ptr'], kind: 'bad', label: 'v3 → v4?' }, { cross: '#wB', at: 800 }] },
        { say: 'B re-reads v4, finds no conflict (both are appends), and commits v5.', show: ['catalog', 'two writers, one pointer', 'snapshots', 'lost the race → re-read, retry'], para: 1,
          fx: [{ fill: '#wB2' }, { fly: ['#wB2', '#ptr'], kind: 'write', label: 'v4 → v5', at: 400 }, { relabel: ['#ptr', 'v5.metadata.json'], at: 1200 }, { fill: '#s5', at: 1300 }] },
        { say: 'Every commit is a snapshot, and older ones stay readable: time travel.', show: ['snapshots', 'time travel (Spark SQL)', 'every commit is a snapshot'], para: 2,
          fx: [{ pulse: 'time travel (spark sql).select * from events version as of 3;' }, { fly: ['time travel (Spark SQL)', '#s3'], kind: 'read', label: 'as of v3', at: 500 }] },
      ],
      scene: { view: 'commit', note: 'Writers A and B race; A swaps v3 → v4, B fails, retries on v4 and commits v5. Every version stays queryable.' },
    },

    { // 4 — TECHNIQUE / copy-on-write vs merge-on-read
      chapter: 'technique', short: 'COW vs MOR',
      title: 'Changing rows: copy-on-write or merge-on-read',
      body: [
        `Parquet files are immutable, so how do you delete one row? User u3 asks to be erased: <code>DELETE FROM events WHERE user_id = 'u3'</code>. Their event e103 sits at position 2 of <code>part-001</code>, a 256 MB file of about 262 thousand rows.`,
        `<span class="term">Copy-on-write</span> (COW) rewrites the file: read all 262 K rows, write a new file without e103, and commit a snapshot that removes the old file and adds the new one. Reads stay as fast as ever, but changing one row cost 256 MB of writing. <span class="term">Merge-on-read</span> (MOR) leaves <code>part-001</code> alone and commits a tiny <b>delete file</b> saying "part-001, position 2". Every reader of <code>part-001</code> must now apply it, until compaction rewrites the file with the delete folded in. An UPDATE is a delete plus an insert of the new row version.`,
        `Each format offers both. Iceberg: the table properties <code>write.delete.mode</code>, <code>write.update.mode</code> and <code>write.merge.mode</code> choose <code>copy-on-write</code> (the default) or <code>merge-on-read</code>, which writes position or equality delete files in format v2, deletion vectors in v3. Delta Lake: rewrites by default; with <b>deletion vectors</b> enabled it marks deleted rows in a small bitmap file. Hudi: a table is created as <code>COPY_ON_WRITE</code> or <code>MERGE_ON_READ</code>, the latter writing changes to log files that compaction merges into base files.`,
      ],
      callout: { kind: 'tip', text: 'Copy-on-write: pay at write time, read plain files. Merge-on-read: write a few bytes, pay on every read until compaction. Frequent small changes favour MOR; read-heavy tables with rare batch changes favour COW.' },
      aside: [
        { kind: 'practice', text: `On Iceberg with Spark: <code>ALTER TABLE events SET TBLPROPERTIES ('write.delete.mode'='merge-on-read', 'write.update.mode'='merge-on-read', 'write.merge.mode'='merge-on-read')</code>. On Delta: <code>ALTER TABLE events SET TBLPROPERTIES ('delta.enableDeletionVectors' = true)</code>.` },
        { kind: 'gotcha', text: `A merge-on-read delete is logical: the row is still in <code>part-001</code> on disk, and in every older snapshot. For GDPR erasure you also need compaction to rewrite the file and snapshot expiry (Iceberg) or VACUUM (Delta) to delete the old one.` },
      ],
      changes: ['COW: - part-001, + new file without e103 (256 MB written)', 'MOR: + delete file (part-001, position 2)'],
      metrics: { snapshots: 5, dataFiles: 1207, filesRewritten: 1, deleteFiles: 1 },
      beats: [
        { say: 'u3’s event e103 sits at position 2 of part-001, a 256 MB file.', show: ['part-001 · 256 MB', 'GDPR delete'], para: 0,
          fx: [{ pulse: 'gdpr delete.where user_id = \'u3\';' }, { pulse: '#src-e103', tone: 'bad', at: 500 }, { tag: ['#src-e103', 'pos 2'], tone: 'bad', at: 800 }] },
        { say: 'Copy-on-write rewrites the whole file without e103: 256 MB to remove one row.', show: ['part-001 · 256 MB', 'COW: new file', 'rewrites all 256 MB'], para: 1,
          fx: [{ fly: ['part-001 · 256 MB', 'COW: new file'], kind: 'write', label: '262 K rows' }, { fill: ['#cow-e101', '#cow-e102', '#cow-e104', '#cow-more'], at: 800 }, { pulse: 'rewrites all 256 MB', tone: 'warn', at: 1200 }] },
        { say: 'Merge-on-read leaves the file alone and writes a delete file: part-001, position 2.', show: ['part-001 · 256 MB', 'MOR: delete file', 'writes a few bytes'], para: 1,
          fx: [{ fly: ['#src-e103', '#del'], kind: 'write', label: 'pos 2' }, { fill: '#del', at: 800 }, { pulse: 'writes a few bytes', tone: 'good', at: 1100 }] },
        { say: 'Every read of part-001 now subtracts row 2, until compaction folds it in.', show: ['part-001 · 256 MB', 'MOR: delete file', 'reader: part-001 minus row 2'], para: 1,
          fx: [{ ghost: '#src-e103' }, { pulse: 'reader: part-001 minus row 2', at: 400 }] },
        { say: 'Each format offers both modes, under different names.', show: ['who does what'], para: 2,
          fx: [{ sweep: ['#eng-ice', '#eng-delta', '#eng-hudi'] }] },
      ],
      scene: { view: 'cowmor', note: 'Deleting e103: copy-on-write rewrites part-001; merge-on-read writes a delete file that readers apply.' },
    },

    { // 5 — NUMBERS / the cost of changing rows
      chapter: 'numbers', short: 'Cost',
      title: 'What changing rows costs',
      body: [
        `Copy-on-write cost follows the number of <b>files touched</b>, not rows changed. Take 10,000 files of 256 MB and ~1 KB rows. One changed row rewrites one file: 256 MB. A thousand changed rows that sit together (recent events, one partition) still touch one file. A thousand rows spread at random touch about <b>952 files</b>, 10,000 × (1 − (1 − 1/10,000)<sup>1,000</sup>), so COW rewrites about <b>238 GB</b>. Merge-on-read writes roughly the changed rows themselves: about 1 MB.`,
        `MOR is not free; it moves the cost. Until compaction, every scan of those 952 files also reads their delete information and filters rows, and the more deletes pile up, the slower reads get. So the usual design: MOR for frequent, scattered changes (CDC upserts, GDPR deletes), with scheduled compaction; COW for tables that change rarely, in bulk, and are read constantly.`,
      ],
      callout: { kind: 'insight', text: 'COW bytes = files touched × file size. Scattered changes touch almost one file per row, so MOR writes kilobytes where COW writes hundreds of gigabytes.' },
      aside: [
        { kind: 'tryit', text: `Set 1,000 rows and switch from scattered to clustered: COW drops from about 238 GB to 256 MB. That is why sorting or clustering a table by the key you update or delete by (user_id for erasure) pays off even with copy-on-write.` },
      ],
      calc: {
        title: 'Copy-on-write vs merge-on-read: bytes written per change',
        intro: 'A table of equal-size Parquet files with ~1 KB rows. Copy-on-write rewrites every file that holds a changed row; merge-on-read writes about the changed rows.',
        inputs: [
          { id: 'U', label: 'Rows changed in one commit', min: 1, max: 1000000, step: 1, value: 1000, log: true, fmt: v => fmt.big(v) },
          { id: 'F', label: 'Data files in the table', min: 100, max: 100000, step: 100, value: 10000, log: true, fmt: v => fmt.big(v) },
          { id: 'S', label: 'File size', min: 32, max: 1024, step: 32, value: 256, unit: 'MB' },
          { id: 'lay', label: 'Changed rows are', value: 's', options: [{ label: 'scattered', value: 's' }, { label: 'clustered', value: 'c' }] },
        ],
        outputs: [
          { label: 'Files touched', value: v => touched(v), fmt: n => fmt.int(n) },
          { label: 'Copy-on-write rewrites', value: cowBytes, fmt: n => fmt.bytes(n), tone: v => cowBytes(v) > 1024 * 1024 * MB ? 'bad' : 'warn' },
          { label: 'Merge-on-read writes (≈)', value: morBytes, fmt: n => fmt.bytes(n), tone: () => 'good' },
        ],
        note: v => `Changing <b>${fmt.big(v.U)}</b> ${v.lay === 'c' ? 'clustered' : 'scattered'} rows touches <b>${fmt.int(touched(v))}</b> files: copy-on-write rewrites <b>${fmt.bytes(cowBytes(v))}</b>, merge-on-read writes about <b>${fmt.bytes(morBytes(v))}</b> and leaves ${fmt.int(touched(v))} files for readers to merge until compaction.`,
      },
      metrics: { snapshots: 5, dataFiles: 10000, filesRewritten: 952, deleteFiles: '≤ 952' },
      beats: [
        { say: 'One changed row: copy-on-write rewrites a whole 256 MB file; MOR writes about 1 KB.', show: ['changing rows · 10,000 files of 256 MB'], para: 0,
          fx: [{ pulse: '#n1' }] },
        { say: 'A thousand rows that sit together still touch one file.', show: ['changing rows · 10,000 files of 256 MB'], para: 0,
          fx: [{ pulse: '#n2', tone: 'good' }] },
        { say: 'Spread at random, the same thousand rows touch 952 files: 238 GB rewritten.', show: ['changing rows · 10,000 files of 256 MB', 'COW cost follows files touched'], para: 0,
          fx: [{ pulse: '#n3', tone: 'bad' }, { pulse: 'COW cost follows files touched', at: 600 }] },
        { say: 'At 100,000 scattered rows, every file is rewritten: 2.4 TB.', show: ['changing rows · 10,000 files of 256 MB'], para: 0,
          fx: [{ pulse: '#n4', tone: 'bad' }] },
        { say: 'Merge-on-read writes little, but every read pays until compaction.', show: ['MOR moves the cost to every read until compaction'], para: 1,
          fx: [{ pulse: 'MOR moves the cost to every read until compaction', tone: 'warn' }] },
      ],
      scene: { view: 'numbers', note: 'Copy-on-write bytes follow files touched: 1,000 scattered rows rewrite about 238 GB; merge-on-read writes about 1 MB.' },
    },

    { // 6 — TECHNIQUE / hidden partitioning, partition evolution
      chapter: 'technique', short: 'Partitions',
      title: 'Hidden partitioning and partition evolution',
      body: [
        `Hive-style partitioning makes the partition a real column: <code>event_date</code> beside <code>event_ts</code>. Writers must fill it correctly, and readers must filter <em>it</em>: an analyst who writes <code>WHERE event_ts &gt;= '2025-03-07'</code> without the matching <code>event_date</code> filter reads every partition.`,
        `<b>Iceberg</b> partitions by a <b>transform</b> of a column: <code>PARTITIONED BY (days(event_ts))</code>. The partition value is derived and recorded in the manifests, so there is no extra column to fill or forget. A filter on <code>event_ts</code> is mapped to days and prunes files. This is <span class="term">hidden partitioning</span>. Transforms include <code>years</code>, <code>months</code>, <code>days</code>, <code>hours</code>, <code>bucket(n, col)</code> and <code>truncate(w, col)</code>.`,
        `Because the spec lives in metadata, it can <b>evolve</b>: traffic grew, so from Mar 8 partition by hour. <code>ALTER TABLE … DROP PARTITION FIELD days(event_ts)</code> then <code>ADD PARTITION FIELD hours(event_ts)</code> is a metadata-only change. Old files keep spec 0, new files use spec 1, and queries plan across both. Delta has no hidden partitioning; a generated column (<code>event_date DATE GENERATED ALWAYS AS (CAST(event_ts AS DATE))</code>) gets close, and <b>liquid clustering</b> (<code>CLUSTER BY</code>) lets the layout keys change without rewriting existing data.`,
      ],
      callout: { kind: 'insight', text: 'Iceberg derives the partition from a column with a transform, so queries filter the real column and still prune, and the spec can change without rewriting old files.' },
      aside: [
        { kind: 'gotcha', text: `Partition evolution does not reorganise old data. Files written under <code>days()</code> stay daily, so a filter on one hour still reads the whole day for dates before the change. Rewrite old partitions with <code>rewrite_data_files</code> only if those queries matter.` },
        { kind: 'interview', text: `Interviewers who know Iceberg ask "what is hidden partitioning, and why does it matter?" A strong answer: the partition is a transform of a column, recorded in metadata, so users cannot forget the partition filter or write a wrong value, and the layout can change as data grows without breaking queries.` },
      ],
      changes: ['~ partition spec: days(event_ts) → hours(event_ts) from Mar 8 (metadata only)'],
      metrics: { snapshots: 5, dataFiles: 1207, filesRewritten: 0, deleteFiles: 0 },
      beats: [
        { say: 'Hive-style: event_date is a real column, and the analyst filters only event_ts.', show: ['Hive-style partitions'], para: 0,
          fx: [{ pulse: 'hive-style partitions.select … where event_ts >= \'2025-03-07\';' }, { tag: ['Hive-style partitions', 'full scan'], tone: 'bad', at: 600 }] },
        { say: 'Iceberg partitions by days(event_ts): the same filter prunes to Mar 7 onward.', show: ['Iceberg hidden partitioning'], para: 1,
          fx: [{ pulse: 'iceberg hidden partitioning.using iceberg partitioned by (days(event_ts));' }, { pulse: 'iceberg hidden partitioning.-- iceberg maps the filter to days: pruned', tone: 'good', at: 600 }] },
        { say: 'Traffic grows: from Mar 8 the table partitions by hour, a metadata-only change.', show: ['evolve the spec', 'partition specs'], para: 2,
          fx: [{ pulse: 'evolve the spec.alter table events add partition field hours(event_ts);' }, { fill: '#spec1', at: 500 }, { tag: ['#spec1', 'new'], tone: 'good', at: 800 }] },
        { say: 'Old files keep spec 0; nothing is rewritten, and queries plan across both specs.', show: ['partition specs', 'no rewrite of old files'], para: 2,
          fx: [{ pulse: '#spec0' }, { pulse: 'no rewrite of old files', tone: 'good', at: 500 }] },
        { say: 'Delta’s closest tools: generated partition columns and liquid clustering.', show: ['Delta: generated columns, liquid clustering'], para: 2,
          fx: [{ pulse: 'Delta: generated columns, liquid clustering' }] },
      ],
      scene: { view: 'hidden', note: 'Hive-style partitions need an explicit filter on the partition column; Iceberg prunes from event_ts and can change its spec.' },
    },

    { // 7 — TRADEOFF / compaction and snapshot expiry
      chapter: 'tradeoff', short: 'Upkeep',
      title: 'The upkeep: compaction and snapshot expiry',
      body: [
        `A table format does not remove the small files; it makes fixing them safe. <span class="term">Compaction</span> reads Mar 6's 1,200 files of 2 MB and writes 10 files (nine of 256 MB, one of 96 MB), committed as a new snapshot v6 with operation <code>replace</code>. Readers switch over atomically. Iceberg: <code>rewrite_data_files</code>; Delta: <code>OPTIMIZE</code>; Hudi: compaction and clustering services. Compaction also folds merge-on-read deletes into new files.`,
        `But nothing was deleted from storage: v1–v5 still reference the 1,200 old files, and time travel to v5 must keep working. Storage only shrinks when old snapshots are <b>expired</b>. Iceberg's <code>expire_snapshots</code> drops snapshots older than a cutoff and deletes files no remaining snapshot references; Delta's <code>VACUUM</code> deletes files that the log removed longer ago than the retention (7 days by default). After expiring everything before v6, the 1,200 small files are gone, and so is time travel to v1–v5.`,
        `So retention is a trade-off with three sides: longer retention means more time travel and safer rollbacks, but more storage, and deleted personal data lingering in old files. Pick it deliberately, and schedule compaction, expiry and orphan-file cleanup (Iceberg <code>remove_orphan_files</code>) like any other job.`,
      ],
      callout: { kind: 'warn', text: 'Compaction rewrites; expiry deletes. Until snapshots are expired, every rewrite and delete keeps the old files on storage, and they are still readable by time travel.' },
      aside: [
        { kind: 'gotcha', text: `Do not VACUUM a Delta table with a retention shorter than your longest-running query or stream: a reader still on an old version will find its files gone. Delta refuses retention below 7 days unless you disable <code>spark.databricks.delta.retentionDurationCheck.enabled</code>, and that check exists for a reason.` },
        { kind: 'practice', text: `Streaming writers commit every few seconds, so a streaming table gathers thousands of snapshots and small files a day. Run compaction on a schedule (often hourly for hot partitions), expire snapshots daily, and target file sizes in the hundreds of MB (Iceberg's default target is 512 MB).` },
      ],
      changes: ['+ v6 replace: 1,200 small files → 10 files', '- snapshots v1–v5 expired; 1,200 files deleted from storage'],
      metrics: { snapshots: 1, dataFiles: 17, filesRewritten: 1200, deleteFiles: 0 },
      beats: [
        { say: 'Mar 6 holds 1,200 files of 2 MB, and v2 added them.', show: ['Mar 6, before', 'snapshots'], para: 0,
          fx: [{ sweep: ['#sm0', '#sm1', '#smm'] }, { pulse: '#x2', at: 900 }] },
        { say: 'Compaction rewrites them as 10 files and commits v6, a replace.', show: ['Mar 6, before', 'Mar 6, after', 'snapshots', 'compaction: 1,200 → 10 files'], para: 0,
          fx: [{ fly: ['#smm', '#cp0'], kind: 'compact', label: '2.4 GB' }, { fill: ['#cp0', '#cp9'], at: 800 }, { fill: '#x6', at: 1000 }, { pulse: 'compaction: 1,200 → 10 files', tone: 'good', at: 1200 }] },
        { say: 'The old files stay on storage: snapshots v1–v5 still point to them.', show: ['snapshots', 'Mar 6, before', 'v1–v5 still need the old files'], para: 1,
          fx: [{ sweep: ['#x2', '#x3', '#x4', '#x5'] }, { pulse: 'v1–v5 still need the old files', tone: 'warn', at: 1000 }] },
        { say: 'Expire snapshots older than Mar 9: v1–v5 go, and the 1,200 files nobody references are deleted.', show: ['snapshots', 'Mar 6, before', 'maintenance', 'expire → unreferenced files deleted'], para: 1,
          fx: [{ pulse: 'maintenance.call cat.system.expire_snapshots(table => \'db.events\',' }, { ghost: ['#x1', '#x2', '#x3', '#x4', '#x5'], at: 400 }, { ghost: ['#sm0', '#sm1', '#smm'], at: 900 }] },
        { say: 'Time travel now starts at v6: retention trades history against storage.', show: ['snapshots', 'time travel now starts at v6'], para: 2,
          fx: [{ pulse: '#x6', tone: 'good' }, { pulse: 'time travel now starts at v6', at: 500 }] },
      ],
      scene: { view: 'maintain', note: 'Compaction turns 1,200 small files into 10 (snapshot v6); expiring v1–v5 deletes the old files and ends time travel before v6.' },
    },

    { // 8 — RECAP
      chapter: 'recap', short: 'Recap',
      title: 'Three formats, one idea',
      body: [
        `A folder of files fails as a table: no atomic commit, listing-bound planning, small files, no safe row changes. <b>Iceberg</b>, <b>Delta Lake</b> and <b>Hudi</b> keep the Parquet files and add metadata that names the files of each version. A commit is one atomic step (a pointer swap or a log entry) with optimistic retries, every commit is a snapshot you can time-travel to, and row changes are copy-on-write or merge-on-read. Iceberg adds hidden partitioning and partition evolution.`,
        `The bill comes as upkeep: compaction to fix small files and fold in deletes, snapshot expiry or VACUUM to free storage and actually remove deleted rows. Choose formats by engines and features, choose COW or MOR by the change pattern, and choose retention on purpose.`,
      ],
      callout: { kind: 'insight', text: 'Files plus metadata that names them is a table. Atomic commits, snapshots and row-level changes follow; compaction and expiry are the rent.' },
      aside: [
        { kind: 'interview', text: `A 60-second answer interviewers like: "A table format is a metadata layer over Parquet. Commits swap one pointer, so readers get snapshot isolation and time travel. Updates are copy-on-write or merge-on-read with delete files. Iceberg adds hidden partitioning and spec evolution. You operate it with compaction and snapshot expiry, and pick retention for time travel, cost and erasure."` },
        { kind: 'tryit', text: `In the calculator, find the number of scattered changed rows at which copy-on-write rewrites every file of a 1,000-file table. Then explain why a nightly GDPR delete on a table clustered by date behaves like the scattered case.` },
      ],
      metrics: { snapshots: 1, dataFiles: 17, filesRewritten: 0, deleteFiles: 0 },
      beats: [
        { say: 'Metadata: Iceberg’s tree, Delta’s log, Hudi’s timeline.', show: ['table formats cheat sheet'], para: 0,
          fx: [{ pulse: '#r-meta' }] },
        { say: 'One atomic commit each, and snapshots you can travel back to.', show: ['table formats cheat sheet'], para: 0,
          fx: [{ sweep: ['#r-commit', '#r-tt'] }] },
        { say: 'Row changes: copy-on-write or merge-on-read in all three.', show: ['table formats cheat sheet'], para: 0,
          fx: [{ pulse: '#r-rows' }] },
        { say: 'Partitioning differs most: Iceberg hides and evolves it.', show: ['table formats cheat sheet'], para: 0,
          fx: [{ pulse: '#r-part' }] },
        { say: 'And the rent: compaction and expiry.', show: ['table formats cheat sheet', 'files + metadata that names them = a table'], para: 1,
          fx: [{ pulse: '#r-upkeep' }, { pulse: 'files + metadata that names them = a table', tone: 'good', at: 500 }] },
      ],
      scene: { view: 'recap', note: 'Iceberg, Delta Lake and Hudi compared on metadata, commits, time travel, row changes, partitioning and upkeep.' },
    },
  ],
};
