/* content/database-files.js — the "Database Files" lesson, as DATA.
   Same shape as content/dbms.js: each step is { chapter, short, title, body[],
   callout, changes?, metrics, scene }. `scene` is a view-snapshot consumed by
   db/database-files-scene.js. Rendered through the shared course shell. */

import { fmt } from '../db/learn-cards.js';

/* typical per-device figures (order of magnitude, single request at a time):
   a random page read pays positioning latency; a sequential run pays it once
   and then streams at the device's bandwidth. */
const DEV = {
  hdd:  { name: 'HDD 7,200 rpm', randMs: 10,   seqMBs: 160 },
  sata: { name: 'SATA SSD',      randMs: 0.1,  seqMBs: 520 },
  nvme: { name: 'NVMe SSD',      randMs: 0.08, seqMBs: 3000 },
};
const PAGE_KB = 8;
const seqMs = (d, pages) => d.randMs + pages * (PAGE_KB / 1024) / d.seqMBs * 1000;
const randMs = (d, pages) => pages * (d.randMs + (PAGE_KB / 1024) / d.seqMBs * 1000);

export const databaseFilesLesson = {
  id: 'database-files',
  title: 'Database Files',
  group: 'Storage Engine',
  summary: 'Where a table actually lives: how a DBMS lays rows out on disk as files, pages and records — the unit of allocation, the unit of I/O, and the unit of data.',
  minutes: 11,
  level: 'beginner',
  metrics: ['tables', 'pages', 'rows', 'throughput'],
  legend: ['read', 'write'],
  goals: [
    { text: 'A table is physically just one (or more) files on disk', step: 0 },
    { text: 'The File → Page → Record hierarchy', step: 1 },
    { text: 'How files are organised: heap, sorted, hashed', step: 2 },
    { text: 'Segments & extents — grouping related pages', step: 3 },
    { text: 'Files grow by extents, not row-by-row', step: 4 },
  ],

  check: {
    q: `A report scans 10,000 pages of a table stored on a spinning disk. Which layout finishes fastest?`,
    answer: 1,
    options: [
      { text: 'Pages scattered wherever there was free space', why: 'Each scattered page costs its own seek, about 10 ms on a disk: 10,000 pages is around 100 seconds.' },
      { text: 'Pages allocated in a few large contiguous extents', why: 'Right. The disk positions once per extent and then streams: the same 10,000 pages take well under a second.' },
      { text: 'It makes no difference: only the number of pages matters', why: 'The page count sets how much data moves, but the layout decides how many positioning delays you pay, and that dominates on a disk.' },
      { text: 'Read the table one row at a time to save memory', why: 'Disks never move single rows: every read moves at least a whole page, so row-at-a-time only adds requests.' },
    ],
  },

  steps: [
    { // 0 — PROBLEM
      chapter: 'problem', short: 'Where it lives',
      title: 'Where does a table actually live?',
      body: [
        `You write <code>CREATE TABLE users (…)</code> and insert a million rows. But <em>where</em> are those rows? A table is a logical idea; on the machine it has to become <span class="term">bytes on a disk</span>, sitting inside an ordinary operating-system file.`,
        `The storage engine owns that file. Open <code>users.dat</code> and you do not find rows neatly printed — you find a long sequence of fixed-size <b>pages</b>, each packed with records. The file <em>is</em> the table's physical home.`,
      ],
      callout: { kind: 'insight', text: 'A table maps to one or more files on disk. Everything the storage engine does is bookkeeping over the bytes inside those files.' },
      aside: [
        { kind: 'tryit', text: `See it for real in Postgres: <code>SHOW data_directory;</code> prints the cluster's root folder, and <code>SELECT pg_relation_filepath('users');</code> gives the exact path of a table's heap file relative to it.` },
        { kind: 'practice', text: `Under that root, <code>base/</code> holds one subdirectory <em>per database</em>, named by the database's <b>OID</b>, and each table's heap is a file named by its <code>relfilenode</code> — not by the table name you typed.` },
      ],
      metrics: { tables: 1, pages: 8, rows: 240, throughput: 60 },
      beats: [
        { say: 'CREATE TABLE users, then a million INSERTs. The rows have to physically live somewhere.', show: ['users.dat'], para: 0,
          fx: [{ pulse: 'users.dat' }] },
        { say: 'On disk the table is an ordinary operating-system file: users.dat.', show: ['users.dat', 'one file on disk'], para: 1,
          fx: [{ tag: ['users.dat', 'just a file'], tone: 'info', below: true }] },
        { say: 'Open it and there are no neat rows, just a sequence of fixed-size pages, one after another.', show: ['cube:7', 'cube:6', 'cube:5', 'cube:4', 'cube:3', 'cube:2', 'cube:1', 'cube:0', 'a sequence of pages'], para: 1,
          fx: [{ sweep: ['cube:7', 'cube:6', 'cube:5', 'cube:4', 'cube:3', 'cube:2', 'cube:1', 'cube:0'], each: 220 }] },
        { say: 'Each page is packed with records. 8 pages × 30 rows = the 240 rows of this table.', show: ['cube:7', '8 fixed-size pages'], para: 1,
          fx: [{ tag: ['cube:7', '≈ 30 rows / page'], tone: 'good' }] },
      ],
      scene: { view: 'heap', note: 'One table → one data file → a stack of fixed-size pages.' },
    },
    { // 1 — SOLUTION
      chapter: 'solution', short: 'Hierarchy',
      title: 'File → Page → Record',
      body: [
        `The engine never reads a single row from disk. It reads a whole <span class="term">page</span> — a fixed block, typically 4–16&nbsp;KB — because disks and the OS move data in blocks, not bytes.`,
        `So there are three nested units. A <b>file</b> is the unit of <em>allocation</em> (the OS hands out space here). A <b>page</b> is the unit of <em>I/O</em> (what crosses the disk boundary). A <b>record</b> is the unit of <em>data</em> (one row, living inside a page).`,
      ],
      callout: { kind: 'tip', text: 'File = unit of allocation · Page = unit of I/O · Record = unit of data. Keep these three straight and storage engines make sense.' },
      aside: [
        { kind: 'practice', text: `Postgres uses an <b>8&nbsp;KB</b> page by default (<code>BLCKSZ</code> = 8192); SQL Server and Oracle default to 8&nbsp;KB too, while MySQL's <code>InnoDB</code> uses <b>16&nbsp;KB</b>. The page is the smallest thing any of them reads or writes.` },
        { kind: 'gotcha', text: `A heap file isn't one endless file. Postgres caps each at <b>1&nbsp;GB</b> and spills into numbered segments on disk (<code>12345</code>, <code>12345.1</code>, <code>12345.2</code>, …), so one logical table can be many files.` },
      ],
      changes: ['+ file holds many pages', '+ page holds many records', '~ I/O is per-page, never per-row'],
      metrics: { tables: 1, pages: 8, rows: 240, throughput: 80 },
      beats: [
        { say: 'The file is the unit of allocation: the operating system hands out disk space here.', show: ['File', 'unit of allocation'], para: 1,
          fx: [{ pulse: 'File' }] },
        { say: 'The engine never reads a single row from disk. It reads a whole page, 4 to 16 KB at a time.', show: ['File', 'cube:1', 'Page · 4–16 KB'], para: 0,
          fx: [{ fly: ['File', 'cube:1'], kind: 'read', label: '1 page' }] },
        { say: 'The page is the unit of I/O: exactly what crosses the disk boundary on every read and write.', show: ['cube:1', 'unit of I/O'], para: 1,
          fx: [{ pulse: 'cube:1' }, { tag: ['cube:1', 'unit of I/O'], tone: 'info' }] },
        { say: 'Inside the page sit the records, the rows themselves: the unit of data.', show: ['record 1', 'record 2', 'record 3', 'record 4', 'unit of data'], para: 1,
          fx: [{ sweep: ['record 1', 'record 2', 'record 3', 'record 4'] }] },
      ],
      scene: { view: 'hierarchy', note: 'Zoom in: the file contains pages; each page contains records.' },
    },
    { // 2 — HOW IT WORKS
      chapter: 'technique', short: 'Organisation',
      title: 'Three ways to arrange a file',
      body: [
        `How are records placed inside the file? A <b>heap file</b> just appends rows wherever there is room — fast to write, but any lookup means scanning everything. A <b>sorted file</b> keeps records ordered by a key, so lookups can binary-search, but every insert must find its slot.`,
        `A <b>hashed file</b> sends each key through a hash function to a bucket, giving near-constant point lookups at the cost of range scans. Each layout trades write cost against the kind of read it makes cheap.`,
      ],
      callout: { kind: 'insight', text: 'Heap: cheap writes, costly scans. Sorted: cheap ranges, costly inserts. Hashed: cheap point lookups, no ranges. The access pattern picks the file.' },
      aside: [
        { kind: 'practice', text: `Postgres tables are <em>always</em> heap files — it has no clustered storage, so <code>CLUSTER</code> only reorders rows once and they drift apart again. MySQL's <code>InnoDB</code> is the opposite: every table is physically a B+tree sorted by its primary key, so the "sorted file" is the default there.` },
        { kind: 'gotcha', text: `The "hashed file" shows up as a hash <em>index</em> (<code>CREATE INDEX … USING hash</code>), not a table layout. In Postgres those were crash-unsafe and not replicated until version&nbsp;10 made them WAL-logged.` },
      ],
      changes: ['+ heap · sorted · hashed layouts', '~ each optimises a different read'],
      metrics: { tables: 3, pages: 24, rows: 720, throughput: 80 },
      beats: [
        { say: 'Same rows, three ways to lay them out in the file. A heap file appends each row wherever there is room.', show: ['Heap', 'append anywhere', 'cube:0', 'cube:1', 'cube:2', 'cube:3'], para: 0,
          fx: [{ pulse: 'Heap' }] },
        { say: 'Writes are cheap, but finding one row means scanning every page.', show: ['cube:0', 'cube:1', 'cube:2', 'cube:3', 'cheap writes · full scans'], para: 0,
          fx: [{ sweep: ['cube:3', 'cube:2', 'cube:1', 'cube:0'], each: 240 }] },
        { say: 'A sorted file keeps rows in key order: lookups binary-search, but every insert must find its exact slot.', show: ['Sorted', 'cube:4', 'cube:5', 'cube:6', 'cube:7', 'binary search · costly inserts'], para: 0,
          fx: [{ sweep: ['cube:5', 'cube:6'], each: 420 }, { tag: ['Sorted', 'log₂ n probes'], tone: 'good', below: true }] },
        { say: 'A hashed file sends each key through a hash function straight to its bucket.', show: ['Hashed', 'bucket by hash', 'cube:9'], para: 1,
          fx: [{ fly: ['Hashed', 'cube:9'], kind: 'read', label: 'hash(k)' }] },
        { say: 'One hop for a point lookup, but a range query gets no help: neighbouring keys land in random buckets.', show: ['cube:8', 'cube:9', 'cube:10', 'cube:11', 'point lookups · no ranges'], para: 1,
          fx: [{ pulse: 'cube:9', tone: 'good' }, { tag: ['cube:11', 'no ranges'], tone: 'bad', below: true }] },
      ],
      scene: { view: 'organization', note: 'Same rows, three physical layouts — each cheap for a different query.' },
    },
    { // 3 — HOW IT WORKS
      chapter: 'technique', short: 'Segments',
      title: 'Segments & extents',
      body: [
        `A real table is rarely one flat run of pages. The engine groups pages into <span class="term">segments</span> by purpose: a <b>data segment</b> for the rows, an <b>index segment</b> for the lookup structures, an <b>overflow segment</b> for rows that no longer fit where they started.`,
        `And it does not allocate a page at a time — it grabs an <span class="term">extent</span>: a run of contiguous pages. Contiguity is the whole point, because adjacent pages can be read in one fast sequential sweep instead of scattered seeks.`,
      ],
      callout: { kind: 'tip', text: 'Segments group pages by role; extents are the contiguous chunks the engine allocates. Contiguity is what makes big reads fast.' },
      aside: [
        { kind: 'practice', text: `"Segment" and "extent" are Oracle's actual storage vocabulary. SQL Server pins down the extent concretely: an <b>extent is 8 contiguous 8&nbsp;KB pages = 64&nbsp;KB</b>, the unit it hands out once a small object outgrows a single-page allocation.` },
        { kind: 'gotcha', text: `Postgres doesn't expose extents to you; instead it keeps a <b>free space map</b> (the <code>_fsm</code> fork beside each heap) so an <code>INSERT</code> can reuse gaps left by deleted rows rather than always extending the file.` },
      ],
      changes: ['+ data / index / overflow segments', '+ extent = contiguous page run'],
      metrics: { tables: 3, pages: 48, rows: 1440, throughput: 110 },
      beats: [
        { say: 'A real table is not one flat run of pages. The engine groups its pages into segments by purpose.', show: ['users · one table', 'Data segment', 'Index segment', 'Overflow segment'], para: 0,
          fx: [{ pulse: ['Data segment', 'Index segment', 'Overflow segment'] }] },
        { say: 'The data segment holds the rows themselves.', show: ['Data segment', '#d0', '#d1', '#d2', '#d3', '#d4', '#d5', '#d6', '#d7'], para: 0,
          fx: [{ grow: ['#d0', '#d1', '#d2', '#d3', '#d4', '#d5', '#d6', '#d7'] }] },
        { say: 'The index segment holds the lookup structures, such as B+ tree pages.', show: ['Index segment', '#i0', '#i1', '#i2', '#i3'], para: 0,
          fx: [{ grow: ['#i0', '#i1', '#i2', '#i3'] }] },
        { say: 'The overflow segment catches rows that no longer fit where they started. Two of its pages are still empty.', show: ['Overflow segment', '#o0', '#o1', '#o2', '#o3'], para: 0,
          fx: [{ tag: ['#o3', 'empty'], tone: 'warn' }] },
        { say: 'Space is never handed out a page at a time. It comes in extents: runs of contiguous pages, here 4 per extent.', show: ['#d0', '#d1', '#d2', '#d3', 'extent 1 · 4 pages'], para: 1,
          fx: [{ tag: ['#d1', '4 pages, side by side'], tone: 'info' }] },
        { say: 'Because an extent’s pages sit next to each other on disk, one sequential sweep reads them all: no seeking between pages.', show: ['#d0', '#d1', '#d2', '#d3', '#d4', '#d5', '#d6', '#d7', 'one sequential sweep'], para: 1,
          fx: [{ sweep: ['#d0', '#d1', '#d2', '#d3', '#d4', '#d5', '#d6', '#d7'], each: 200 }, { fly: ['#d0', '#d7'], kind: 'read', label: 'sequential read', lift: 0 }] },
      ],
      scene: { view: 'segments', note: 'One table splits into data, index and overflow segments.' },
    },
    { // 4 — TRADE-OFF
      chapter: 'tradeoff', short: 'Growth',
      title: 'Files grow by extents, not rows',
      body: [
        `When the data segment fills, the engine does not stretch the file one row at a time — it appends a whole new <span class="term">extent</span> at the end. Growing in big contiguous chunks keeps pages that belong together physically together.`,
        `The trade-off: an extent is allocated before it is full, so a freshly grown file carries some slack space. That wasted tail is the price of keeping reads sequential — and sequential reads are worth it, as the throughput climbing on the right shows.`,
      ],
      callout: { kind: 'warn', text: 'Extent-at-a-time growth wastes a little space at the tail in exchange for contiguity. Trading space for sequential I/O is a bet storage engines make everywhere.' },
      aside: [
        { kind: 'practice', text: `A row still has to fit in one 8&nbsp;KB page, so Postgres pushes any oversized field value — text, <code>jsonb</code>, bytea beyond about <b>2&nbsp;KB</b> — out to a side <span class="term">TOAST</span> table, compressing or chunking it there so the main heap tuple stays small.` },
        { kind: 'gotcha', text: `Postgres actually extends a heap <b>8&nbsp;KB at a time</b>, not in big extents, so many sessions inserting at once can contend on the relation-extension lock — a real hot spot on write-heavy tables.` },
      ],
      changes: ['+ append new extents on growth', '~ slack space for contiguity', '↑ sequential throughput'],
      metrics: { tables: 3, pages: 72, rows: 2160, throughput: 180 },
      beats: [
        { say: 'The data segment’s two extents are full: every page is in use.', show: ['#g0', '#g1', '#g2', '#g3', '#g4', '#g5', '#g6', '#g7', 'extent 1 · full', 'extent 2 · full'], para: 0,
          fx: [{ sweep: ['#g0', '#g1', '#g2', '#g3', '#g4', '#g5', '#g6', '#g7'], each: 150 }] },
        { say: 'An INSERT arrives and there is no free page left.', show: ['INSERT · no free page'], para: 0,
          fx: [{ pulse: 'INSERT · no free page', tone: 'bad' }] },
        { say: 'The engine does not stretch the file by one row. It appends a whole new extent of 4 contiguous pages at the end.', show: ['#g8', '#g9', '#g10', '#g11', 'extent 3 · new', 'grows by extents'], para: 0,
          fx: [{ grow: ['#g8', '#g9', '#g10', '#g11'] }, { tag: ['#g9', '+ 4 pages'], tone: 'good' }] },
        { say: 'The new row lands in the first page of the new extent.', show: ['#g8', 'INSERT · no free page'], para: 0,
          fx: [{ fly: ['INSERT · no free page', '#g8'], kind: 'write', label: 'row' }] },
        { say: 'The other three pages are allocated but empty for now: that slack is the price of growing in big chunks.', show: ['#g9', '#g10', '#g11', 'slack: allocated', 'some slack at the tail'], para: 1,
          fx: [{ tag: ['#g10', 'slack'], tone: 'warn' }] },
        { say: 'What it buys: all twelve pages stay contiguous, so a full read is still one fast sequential sweep.', show: ['#g0', '#g1', '#g2', '#g3', '#g4', '#g5', '#g6', '#g7', '#g8', '#g9', '#g10', '#g11', 'pages stay contiguous'], para: 1,
          fx: [{ sweep: ['#g0', '#g1', '#g2', '#g3', '#g4', '#g5', '#g6', '#g7', '#g8', '#g9', '#g10', '#g11'], each: 120 }] },
      ],
      scene: { view: 'growth', note: 'The file grows by appending contiguous extents at the end.' },
    },
    { // 5 — IN NUMBERS
      chapter: 'numbers', short: 'In numbers',
      title: 'What contiguity is worth',
      body: [
        `Every random page read pays a positioning cost before a single byte moves: on a spinning disk the head must seek and wait for the sector to come round (around <b>10&nbsp;ms</b>); on an SSD the controller still has to look the page up (around <b>0.1&nbsp;ms</b>).`,
        `A contiguous extent pays that cost <em>once</em>, then streams pages at the device's full bandwidth. Drag the sliders: the more pages a query touches, the bigger the gap between a scattered layout and an extent-based one.`,
      ],
      callout: { kind: 'insight', text: 'Sequential I/O turns N positioning delays into one. That is the whole economic case for extents, and later for LSM-trees and append-only logs.' },
      calc: {
        title: 'Reading N pages: scattered vs. one contiguous run',
        intro: `Figures are typical single-request latencies for an <b>8&nbsp;KB</b> page; real devices vary, but the ratios hold.`,
        inputs: [
          { id: 'pages', label: 'Pages the query reads', min: 1, max: 100000, value: 1000, log: true, step: 1 },
          { id: 'dev', label: 'Device', value: 'hdd', options: [
            { label: 'HDD', value: 'hdd' }, { label: 'SATA SSD', value: 'sata' }, { label: 'NVMe SSD', value: 'nvme' } ] },
        ],
        outputs: [
          { label: 'Scattered pages', value: v => randMs(DEV[v.dev], v.pages), fmt: fmt.time, tone: () => 'bad', hint: 'one positioning delay per page' },
          { label: 'Contiguous extents', value: v => seqMs(DEV[v.dev], v.pages), fmt: fmt.time, tone: () => 'good', hint: 'one delay, then streaming' },
          { label: 'Speed-up', value: v => randMs(DEV[v.dev], v.pages) / seqMs(DEV[v.dev], v.pages), fmt: n => `${fmt.dec(n, n < 10 ? 1 : 0)}×` },
          { label: 'Data read', value: v => v.pages * PAGE_KB * 1024, fmt: fmt.bytes },
        ],
        bars: {
          title: 'Time to read the pages on each device',
          log: true, fmt: fmt.time,
          items: v => [
            { label: 'HDD · scattered', value: randMs(DEV.hdd, v.pages), tone: 'bad' },
            { label: 'HDD · contiguous', value: seqMs(DEV.hdd, v.pages), tone: 'good' },
            { label: 'SATA SSD · scattered', value: randMs(DEV.sata, v.pages), tone: 'warn' },
            { label: 'SATA SSD · contiguous', value: seqMs(DEV.sata, v.pages), tone: 'good' },
            { label: 'NVMe · scattered', value: randMs(DEV.nvme, v.pages), tone: 'warn' },
            { label: 'NVMe · contiguous', value: seqMs(DEV.nvme, v.pages), tone: 'good' },
          ],
        },
        note: v => {
          const d = DEV[v.dev], r = randMs(d, v.pages), q = seqMs(d, v.pages);
          return `On the <b>${d.name}</b>, ${fmt.int(v.pages)} scattered pages take <b>${fmt.time(r)}</b>; laid out in extents they take <b>${fmt.time(q)}</b>, about <b>${fmt.dec(r / q, r / q < 10 ? 1 : 0)}×</b> faster.`;
        },
      },
      beats: [
        { say: 'A scattered layout: every page lives somewhere different, so every read starts with a seek.', show: ['#d0', '#d3', '#d5', '#d7'], para: 0,
          fx: [{ pulse: ['#d0', '#d3', '#d5', '#d7'], tone: 'bad' }, { tag: ['#d5', '~10 ms each on HDD'], tone: 'bad' }] },
        { say: 'An extent pays the positioning cost once, then streams page after page at full bandwidth.', show: ['#d0', '#d1', '#d2', '#d3', '#d4', '#d5', '#d6', '#d7', 'one sequential sweep'], para: 1,
          fx: [{ sweep: ['#d0', '#d1', '#d2', '#d3', '#d4', '#d5', '#d6', '#d7'], each: 140 }] },
        { say: 'Try the sliders below: on a hard disk the gap reaches hundreds of times; even on SSDs it stays large.', show: ['one sequential sweep'], para: 1 },
      ],
      metrics: { tables: 3, pages: 72, rows: 2160, throughput: 180 },
      scene: { view: 'segments', note: 'Scattered reads pay a seek per page; an extent pays it once.' },
    },
    { // 6 — MISCONCEPTION
      chapter: 'myth', short: 'Misconception',
      title: '“SSDs made layout irrelevant”',
      myth: {
        wrong: 'On an SSD there is no seek, so it no longer matters where a table’s pages sit.',
        right: 'Random reads got about 100× cheaper, but sequential reads still win by a wide margin, so storage engines still allocate in extents and write in long runs.',
        why: 'Each request still carries fixed overhead (lookup in the drive’s mapping table, a round trip through the I/O stack). Big contiguous reads amortise it; the OS and the drive can also read ahead when they see a sequential pattern.',
      },
      body: [
        `It is tempting to think flash erased the whole problem. It did shrink it: a random 8&nbsp;KB read fell from about 10&nbsp;ms on a disk to about 0.1&nbsp;ms on an SSD.`,
        `But one request at a time, an SSD still streams a contiguous range several times faster than it serves the same pages scattered. That is why engines built for flash (RocksDB, InnoDB on NVMe) still group pages and write sequentially.`,
      ],
      callout: { kind: 'warn', text: 'Faster random I/O moved the line, it did not remove it. Contiguous allocation still buys throughput on every kind of storage.' },
      beats: [
        { say: 'The myth: on flash, scattered pages cost the same as contiguous ones.', show: ['#d0', '#d3', '#d5', '#d7'], para: 0,
          fx: [{ cross: 'one sequential sweep' }] },
        { say: 'In reality each read is still a separate request with its own overhead…', show: ['#d0', '#d3', '#d5', '#d7'], para: 1,
          fx: [{ pulse: ['#d0', '#d3', '#d5', '#d7'], tone: 'warn' }] },
        { say: '…while a contiguous run is one request the drive can stream and read ahead.', show: ['#d0', '#d1', '#d2', '#d3', '#d4', '#d5', '#d6', '#d7', 'one sequential sweep'], para: 1,
          fx: [{ sweep: ['#d0', '#d1', '#d2', '#d3', '#d4', '#d5', '#d6', '#d7'], each: 120 }, { tag: ['#d6', 'still several × faster'], tone: 'good' }] },
      ],
      metrics: { tables: 3, pages: 72, rows: 2160, throughput: 180 },
      scene: { view: 'segments', note: 'Even on flash, a contiguous run beats scattered pages.' },
    },
    { // 7 — RECAP
      chapter: 'recap', short: 'Recap',
      title: 'Bytes, all the way down',
      body: [
        `A table is a logical name for a pile of bytes the storage engine manages inside files. Those files are carved into fixed-size <b>pages</b> — the unit every disk read and write moves — and each page is packed with <b>records</b>, the rows themselves.`,
        `From here the course zooms in one level at a time: what a <em>page</em> looks like inside, how <em>records</em> are encoded, and how clever page layouts and trees make finding a row fast. It all sits on top of this one idea: a table is files, files are pages, pages are records.`,
      ],
      callout: { kind: 'insight', text: 'File = allocation · Page = I/O · Record = data. Every storage structure in this module is built on those three units.' },
      aside: [
        { kind: 'tryit', text: `Point a table's files at a different disk with a <b>tablespace</b>: <code>CREATE TABLESPACE fast LOCATION '/mnt/ssd';</code> then <code>CREATE TABLE t (…) TABLESPACE fast;</code> — a clean way to put hot tables on faster storage. List them with <code>SELECT spcname FROM pg_tablespace;</code>` },
        { kind: 'practice', text: `All of this bookkeeping lives under one directory you can actually open — the one <code>SHOW data_directory;</code> reports — where <code>base/</code>, <code>pg_wal/</code> and the rest are just ordinary files and folders on the host filesystem.` },
      ],
      metrics: { tables: 3, pages: 72, rows: 2160, throughput: 180 },
      beats: [
        { say: 'The file is the unit of allocation.', show: ['File', 'unit of allocation'], para: 0, fx: [{ pulse: 'File' }] },
        { say: 'The page is the unit of I/O: every disk read and write moves whole pages.', show: ['File', 'cube:1', 'Page · unit of I/O'], para: 0,
          fx: [{ fly: ['File', 'cube:1'], kind: 'read', label: 'page' }] },
        { say: 'The record is the unit of data: one row, living inside a page.', show: ['cube:1', 'Record', 'unit of data'], para: 0,
          fx: [{ fly: ['cube:1', 'Record'], kind: 'read', label: 'row' }] },
        { say: 'Next, the course zooms in one level at a time: what a page looks like inside, and how records are encoded.', show: [], para: 1 },
      ],
      scene: { view: 'recap', note: 'File → Page → Record: the foundation of the storage engine.' },
    },
  ],
};
