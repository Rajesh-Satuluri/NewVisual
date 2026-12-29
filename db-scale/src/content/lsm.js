/* content/lsm.js — the LSM-Tree lesson, as DATA.
   Each step: { chapter, short, title, body[], callout, metrics, scene }
   `scene` is a snapshot-shaped object (see lsm-scene.js) OR { lab:true } for the
   live kernel lab. Content is adapted from the db-lab deep-dive (ShopKart story),
   re-packaged into the Designed-to-Scale narrative arc. */

import { fmt } from '../db/learn-cards.js';

/* leveled-compaction model for the "In numbers" step (RocksDB defaults:
   max_bytes_for_level_base = 256 MB, level multiplier T). Levels below L0 =
   the smallest L with 256 MB · T^(L-1) ≥ data. */
const BASE_MB = 256;
const GB = 1024 * 1024 * 1024;
const lsmLevels = (T, gb) => 1 + Math.max(0, Math.ceil(Math.log(gb * 1024 / BASE_MB) / Math.log(T) - 1e-9));

const K = (key, value, tomb = false) => ({ key, value, tomb });
const SS = (id, level, entries) => ({
  id, level, entries, min: entries[0].key, max: entries[entries.length - 1].key, bloom: entries.map(e => e.key),
});
const mem = (...pairs) => Object.fromEntries(pairs.map(([k, v, t]) => [k, { value: t ? null : v, tomb: !!t }]));

export const lsmLesson = {
  id: 'lsm-tree',
  title: 'LSM-Tree',
  group: 'Storage Engine',
  summary: 'How write-optimized stores turn random writes into sequential ones — and what that costs on reads.',
  minutes: 15,
  level: 'intermediate',
  metrics: ['memtable', 'sstables', 'readAmp', 'writeAmp'],
  legend: ['write', 'flush', 'compact', 'read'],
  goals: [
    { text: 'Why in-place updates punish write-heavy workloads', step: 0 },
    { text: 'The write path: WAL + MemTable', step: 1 },
    { text: 'Flushing a MemTable into an immutable SSTable', step: 2 },
    { text: 'Read amplification across stacked SSTables', step: 4 },
    { text: 'Compaction, and the write/space amplification it costs', step: 5 },
    { text: 'How size ratio and data size set the amplifications', step: 7 },
  ],

  check: {
    q: `A cleanup job deletes 30% of the rows in a RocksDB-backed table. An hour later the disk is slightly <em>fuller</em> than before. What explains it?`,
    answer: 3,
    options: [
      { text: 'The deletes failed and must be retried after a restart', why: 'The deletes succeeded: reads already return "not found" for those keys. The space is simply not reclaimed yet.' },
      { text: 'The deleted rows were copied to the WAL so they can be undone', why: 'The WAL holds the delete records, not copies of the rows, and it is trimmed after each flush. It is not where the space went.' },
      { text: 'The filesystem has not returned the freed blocks yet', why: 'Nothing was freed for the filesystem to return: the SSTables holding the old values have not been rewritten at all.' },
      { text: 'Deletes wrote tombstones; old values wait for compaction', why: 'Right. SSTables are immutable, so the deletes added tombstones while the old values still sit in older files until compaction merges them away.' },
    ],
  },

  steps: [
    { // 0 — PROBLEM
      chapter: 'problem', short: 'Random writes',
      title: 'In-place updates thrash the disk',
      body: [
        `ShopKart's clickstream pours in millions of writes a minute. A classic B+Tree index updates data <em>in place</em>: find the page, read it, modify it, write it back — a <span class="term">random</span> disk write per update.`,
        `Random I/O is the slowest thing a disk does. Under a write-heavy load, the index becomes the bottleneck. We need writes that are <b>sequential</b>.`,
      ],
      callout: { kind: 'warn', text: 'Every in-place update is a read-modify-write of a page — random I/O that collapses under write-heavy load.' },
      aside: [
        { kind: 'practice', text: `A B-tree rewrites a whole page for a one-row change — 16&nbsp;KB in InnoDB, 8&nbsp;KB in PostgreSQL — and if the page isn't cached, first reads it back in. Under random keys the cache misses, so each update becomes a disk read <em>and</em> a disk write.` },
        { kind: 'gotcha', text: `Random 4&nbsp;KB writes run far slower than sequential ones — a few times slower on an SSD, 100×+ on a spinning disk once seek time dominates. That gap is exactly why write-heavy OLTP on a B-tree becomes IOPS-bound.` },
      ],
      metrics: { memtable: 0, sstables: 0, readAmp: 0, writeAmp: 0 },
      beats: [
        { say: 'Clickstream writes pour in. A B+Tree must put each one into the page that holds its key.', show: ['Client', 'B+Tree index'], para: 0,
          fx: [{ pulse: 'Client' }] },
        { say: 'Update one: find the page, read it, modify it, write it back, right where it sits.', show: ['Client', '#pg8'], para: 0,
          fx: [{ fly: ['Client', '#pg8'], kind: 'write', label: 'k=42' }, { tag: ['#pg8', 'read-modify-write'], tone: 'warn' }] },
        { say: 'The next updates hit unrelated keys, so they land on pages scattered all over the disk.', show: ['Client', '#pg2', '#pg15', '#pg5'], para: 0,
          fx: [{ fly: ['Client', '#pg2'], kind: 'write', label: 'k=7' }, { fly: ['Client', '#pg15'], kind: 'write', label: 'k=88' }, { fly: ['Client', '#pg5'], kind: 'write', label: 'k=60' }] },
        { say: 'Every one is a random disk write, the slowest thing a disk does. Under heavy writes the index is the bottleneck.', show: ['#pg2', '#pg5', '#pg8', '#pg15', 'each update'], para: 1,
          fx: [{ sweep: ['#pg8', '#pg2', '#pg15', '#pg5'], each: 300 }, { tag: ['#pg15', 'random I/O'], tone: 'bad', below: true }] },
        { say: 'What we want instead: writes that land one after another, sequentially.', show: ['#seq0', '#seq1', '#seq2', '#seq3', '#seq4', '#seq5', '#seq6', 'sequential appends'], para: 1,
          fx: [{ sweep: ['#seq0', '#seq1', '#seq2', '#seq3', '#seq4', '#seq5', '#seq6'], each: 180 }] },
      ],
      scene: { view: 'inplace', mem: {}, wal: 0, levels: [[]], note: 'In-place updates scatter every write across the disk.' },
    },
    { // 1 — SOLUTION
      chapter: 'solution', short: 'WAL + MemTable',
      title: 'Append to a log, remember in RAM',
      body: [
        `An LSM-Tree makes every write cheap: append one record to a <span class="term">WAL</span> (durability), then insert into the <span class="term">MemTable</span> — a sorted in-memory structure. No page lookup, no random write.`,
        `The WAL append is sequential; the MemTable keeps keys sorted so it can later be written out as one sorted file.`,
      ],
      callout: { kind: 'insight', text: 'A write = one sequential WAL append + one in-memory insert. That is why LSM ingest throughput is enormous.' },
      aside: [
        { kind: 'practice', text: `RocksDB's MemTable is a <em>skip list</em> by default — concurrent and lock-friendly, so many writers insert at once. The WAL append and that insert are the only work per write, which is how RocksDB and Cassandra sustain hundreds of thousands of writes/sec per node.` },
        { kind: 'tryit', text: `<code>db_bench --benchmarks=fillrandom</code> in RocksDB measures this write path; run <code>fillseq</code> next and watch throughput jump — proof that the MemTable's job is to absorb <em>unordered</em> keys and hand back a sorted file.` },
      ],
      changes: ['+ WAL append per write', '+ MemTable insert'],
      metrics: { memtable: 3, sstables: 0, readAmp: 0, writeAmp: 1.0 },
      beats: [
        { say: 'PUT 12=100 arrives. First, one record is appended to the WAL, for durability.', show: ['Client', 'WAL'], para: 0,
          fx: [{ fly: ['Client', 'WAL'], kind: 'write', label: 'PUT 12' }] },
        { say: 'Then the key goes into the MemTable, a sorted structure in RAM. No page lookup, no random write.', show: ['Client', 'MemTable'], para: 0,
          fx: [{ fly: ['Client', 'MemTable'], kind: 'write', label: '12' }] },
        { say: 'PUT 42=7 and PUT 88=3 take the same two steps.', show: ['Client', 'MemTable', 'WAL'], para: 0,
          fx: [{ fly: ['Client', 'WAL'], kind: 'write', label: '42 · 88' }, { fly: ['Client', 'MemTable'], kind: 'write', label: '42 · 88' }] },
        { say: 'The WAL only ever grows at its end: three records, written sequentially.', show: ['WAL', 'APPEND-ONLY'], para: 1,
          fx: [{ tag: ['WAL', '3 appends'], tone: 'good' }] },
        { say: 'The MemTable keeps 12, 42, 88 in key order, ready to be written out as one sorted file.', show: ['MemTable'], para: 1,
          fx: [{ pulse: 'MemTable' }, { tag: ['MemTable', 'sorted'], tone: 'good' }] },
      ],
      scene: { mem: mem([12, 100], [42, 7], [88, 3]), wal: 3, levels: [[]], note: 'PUT 12=100, 42=7, 88=3 → WAL + MemTable.' },
    },
    { // 2 — TECHNIQUE
      chapter: 'technique', short: 'Flush → L0',
      title: 'A full MemTable flushes to an SSTable',
      body: [
        `When the MemTable hits its size limit, it is flushed: written out, already sorted, as an immutable <span class="term">SSTable</span> at level 0. The WAL for that MemTable can then be discarded.`,
        `SSTables are never modified. New data always arrives as <em>new</em> files — that immutability is what keeps writes sequential.`,
      ],
      callout: { kind: 'tip', text: 'An SSTable (Sorted String Table) is a sorted, immutable file of key→value entries. Flushing is one big sequential write.' },
      aside: [
        { kind: 'practice', text: `RocksDB flushes when the MemTable reaches <code>write_buffer_size</code> (64&nbsp;MB by default). It freezes that MemTable as immutable and switches writes to a fresh one, so the flush runs in the background and never blocks ingest.` },
        { kind: 'gotcha', text: `The WAL can't be deleted until <em>every</em> MemTable it covers has flushed — and one WAL can back several column families. A single stalled flush keeps old WAL files (and their disk) around far longer than you'd expect.` },
      ],
      changes: ['~ MemTable → SSTable #1 at L0', '~ WAL cleared'],
      metrics: { memtable: 0, sstables: 1, readAmp: 1, writeAmp: 1.0 },
      beats: [
        { say: 'The MemTable reaches its size limit, so it is flushed to disk.', show: ['MemTable', 'L0'], para: 0,
          fx: [{ fly: ['MemTable', '#sst1'], kind: 'flush', label: '12 · 42 · 88' }] },
        { say: 'Its keys are already sorted, so the flush is one sequential write: SSTable #1 at level 0.', show: ['#sst1', '12–88', 'L0'], para: 0,
          fx: [{ grow: '#sst1' }, { tag: ['#sst1', '1 sequential write'], tone: 'good' }] },
        { say: 'Those writes are now safe on disk, so the WAL that covered them is discarded.', show: ['WAL'], para: 0,
          fx: [{ tag: ['WAL', 'cleared'], tone: 'info' }] },
        { say: 'An SSTable is never modified. New data always arrives as a new file.', show: ['#sst1', 'sorted files'], para: 1,
          fx: [{ pulse: '#sst1' }, { tag: ['#sst1', 'immutable'], tone: 'info', below: true }] },
        { say: 'The empty MemTable is ready for the next writes.', show: ['MemTable', 'Client'], para: 1,
          fx: [{ fly: ['Client', 'MemTable'], kind: 'write', label: 'PUT' }] },
      ],
      scene: { mem: {}, wal: 0, levels: [[SS(1, 0, [K(12, 100), K(42, 7), K(88, 3)])]], note: 'Flushed MemTable → SSTable #1 (L0).' },
    },
    { // 3 — TECHNIQUE
      chapter: 'technique', short: 'L0 stacks',
      title: 'More flushes stack up at L0',
      body: [
        `Keep writing and you keep flushing. L0 accumulates several SSTables whose key ranges <b>overlap</b> — the same key can exist in more than one of them, newest wins.`,
        `Each SSTable is cheap to produce, but they are piling up.`,
      ],
      callout: { kind: 'insight', text: 'At L0, SSTables overlap: a key may appear in several, so a read cannot stop at the first table it checks.' },
      aside: [
        { kind: 'gotcha', text: `L0 is the <em>only</em> level whose SSTables overlap in key range. RocksDB starts compacting it at <code>level0_file_num_compaction_trigger</code> (4 files); let it reach the slowdown trigger (20) and writes are throttled, the stop trigger (36) and they stall completely.` },
        { kind: 'practice', text: `This is the source of RocksDB "write stalls": ingest filled L0 faster than compaction could drain it. The stall counters in the <code>LOG</code> file are the standard first thing to check when write latency spikes.` },
      ],
      changes: ['+ SSTable #2, #3 at L0'],
      metrics: { memtable: 1, sstables: 3, readAmp: 3, writeAmp: 1.0 },
      beats: [
        { say: 'Writes keep coming, and each full MemTable is flushed as a new file: SSTable #2.', show: ['MemTable', '#sst2', 'L0'], para: 0,
          fx: [{ fly: ['MemTable', '#sst2'], kind: 'flush', label: '7 · 42 · 60' }, { grow: '#sst2' }] },
        { say: 'Then SSTable #3. All three sit side by side at L0.', show: ['MemTable', '#sst3', 'L0'], para: 0,
          fx: [{ fly: ['MemTable', '#sst3'], kind: 'flush', label: '12 · 99' }, { grow: '#sst3' }] },
        { say: 'Their key ranges overlap: key 42 is in #1 (value 7) and in #2 (value 70).', show: ['#sst1', '#sst2', '12–88', '7–60'], para: 0,
          fx: [{ tag: ['#sst1', '42 = 7'], tone: 'info', below: true }, { tag: ['#sst2', '42 = 70'], tone: 'info', below: true }] },
        { say: 'When a key appears twice, the newest file wins: 42 is 70, and 12 is 101 from #3.', show: ['#sst2', '#sst3'], para: 0,
          fx: [{ pulse: ['#sst2', '#sst3'], tone: 'good' }, { tag: ['#sst3', 'newest wins'], tone: 'good' }] },
        { say: 'Each flush was cheap, but the files are piling up, and a new MemTable is already filling.', show: ['#sst1', '#sst2', '#sst3', 'MemTable'], para: 1,
          fx: [{ sweep: ['#sst1', '#sst2', '#sst3'], each: 300 }, { tag: ['MemTable', '51'], tone: 'info' }] },
      ],
      scene: {
        mem: mem([51, 9]), wal: 1,
        levels: [[SS(1, 0, [K(12, 100), K(42, 7), K(88, 3)]), SS(2, 0, [K(7, 1), K(42, 70), K(60, 5)]), SS(3, 0, [K(12, 101), K(99, 2)])]],
        note: '3 SSTables at L0 with overlapping ranges.',
      },
    },
    { // 4 — PROBLEM
      chapter: 'problem', short: 'Read amp',
      title: 'Reads must probe every overlapping table',
      body: [
        `To GET key 42, the store checks the MemTable, then <em>every</em> L0 SSTable whose range covers 42, newest first, until it finds the key. More SSTables ⇒ more probes per read — <span class="term">read amplification</span>.`,
        `Bloom filters skip tables that definitely lack the key, but overlapping L0 tables still force real work.`,
      ],
      callout: { kind: 'warn', text: 'Write-optimization has a price: a read may touch many files. Read amplification grows with the number of SSTables.' },
      aside: [
        { kind: 'practice', text: `A point read checks every overlapping L0 file, but only <em>one</em> file per deeper level (L1+ are non-overlapping). A Bloom filter skips files that can't hold the key — about 10 bits per key buys a ~1% false-positive rate, cutting most of the L0 cost.` },
        { kind: 'gotcha', text: `Bloom filters help point lookups, not range scans — you can't ask a filter about a whole range, so a scan must open every candidate file. Range-heavy workloads pay the full read amplification.` },
      ],
      metrics: { memtable: 1, sstables: 3, readAmp: 3, writeAmp: 1.0 },
      beats: [
        { say: 'GET 42. The MemTable is checked first. It only holds 51: a miss.', show: ['Client', 'MemTable'], para: 0,
          fx: [{ fly: ['Client', 'MemTable'], kind: 'read', label: '42?' }, { tag: ['MemTable', 'miss'], tone: 'bad' }] },
        { say: 'Then L0, newest first. SSTable #3 covers 12–99, so it must be checked: another miss.', show: ['MemTable', '#sst3', '12–99'], para: 0,
          fx: [{ fly: ['MemTable', '#sst3'], kind: 'read', label: '42?' }, { tag: ['#sst3', 'miss'], tone: 'bad' }] },
        { say: 'SSTable #2 covers 7–60. Here it is: 42 = 70.', show: ['MemTable', '#sst2', '7–60'], para: 0,
          fx: [{ fly: ['MemTable', '#sst2'], kind: 'read', label: '42?' }, { tag: ['#sst2', 'hit · 42 = 70'], tone: 'good', below: true }] },
        { say: 'SSTable #1 also holds 42, but an older value. A newer one was found, so the read stops.', show: ['#sst1', '12–88'], para: 0,
          fx: [{ tag: ['#sst1', 'older 42 = 7'], tone: 'info', below: true }] },
        { say: 'One key, three lookups. More SSTables mean more probes per read: read amplification.', show: ['MemTable', '#sst3', '#sst2'], para: 0,
          fx: [{ sweep: ['MemTable', '#sst3', '#sst2'], each: 400 }] },
        { say: 'A Bloom filter could have skipped #3, which lacks 42. Tables that might hold the key still cost a real probe.', show: ['#sst3', '#sst2', '#sst1'], para: 1,
          fx: [{ cross: '#sst3' }, { pulse: ['#sst2', '#sst1'], tone: 'warn' }] },
      ],
      scene: {
        mem: mem([51, 9]), wal: 1, hiKey: 42,
        levels: [[SS(1, 0, [K(12, 100), K(42, 7), K(88, 3)]), SS(2, 0, [K(7, 1), K(42, 70), K(60, 5)]), SS(3, 0, [K(12, 101), K(99, 2)])]],
        note: 'GET 42 probes MemTable + two L0 tables.',
      },
      probe: [3, 2],
    },
    { // 5 — SOLUTION / TECHNIQUE
      chapter: 'technique', short: 'Compaction',
      title: 'Compaction merges tables downward',
      body: [
        `<span class="term">Compaction</span> merge-sorts the overlapping L0 tables into a single, non-overlapping run at L1, keeping only the newest value per key and <b>dropping tombstones</b> (deletions).`,
        `Now most keys live in one sorted place: reads probe far fewer files.`,
      ],
      callout: { kind: 'insight', text: 'Compaction trades background write work for cheaper reads and reclaimed space — the core LSM balancing act.' },
      aside: [
        { kind: 'practice', text: `RocksDB offers two strategies: <em>leveled</em> (default — low space amp, each level ~10× the last) and <em>universal/tiered</em> (low write amp, higher space amp). Cassandra calls them LCS and STCS. The choice <em>is</em> the write-amp vs space-amp dial.` },
        { kind: 'gotcha', text: `Compaction competes with live traffic for disk and CPU, bounded by <code>max_background_jobs</code>. Too few and L0 backs up (read amp, then stalls); too many and compaction steals IOPS from the very reads it's meant to speed up.` },
      ],
      changes: ['~ L0 #1,#2,#3 → one L1 run', '- tombstones dropped', '~ Read amp 3 → 1'],
      metrics: { memtable: 1, sstables: 1, readAmp: 1, writeAmp: 2.0 },
      beats: [
        { say: 'Compaction takes the overlapping L0 tables #1, #2 and #3 as input.', show: ['#sst1', '#sst2', '#sst3', 'L0'], para: 0,
          fx: [{ sweep: ['#sst1', '#sst2', '#sst3'], each: 350 }] },
        { say: 'It merge-sorts them into one run at L1: SSTable #4.', show: ['#sst1', '#sst2', '#sst3', '#sst4'], para: 0,
          fx: [{ fly: ['#sst1', '#sst4'], kind: 'compact' }, { fly: ['#sst2', '#sst4'], kind: 'compact' }, { fly: ['#sst3', '#sst4'], kind: 'compact' }, { grow: '#sst4' }] },
        { say: 'Only the newest value per key is kept: 42 = 70 and 12 = 101. Tombstones would be dropped here too.', show: ['#sst4', '7–99'], para: 0,
          fx: [{ tag: ['#sst4', '7 12 42 60 88 99'], tone: 'good' }] },
        { say: 'Each key now lives in one sorted place, so GET 42 needs a single table: read amp 3 → 1.', show: ['Client', '#sst4'], para: 1,
          fx: [{ fly: ['Client', '#sst4'], kind: 'read', label: '42?' }, { tag: ['#sst4', 'one probe'], tone: 'good', below: true }] },
      ],
      scene: {
        mem: mem([51, 9]), wal: 1, pulse: 'compact', compacted: [{ id: 1 }, { id: 2 }, { id: 3 }],
        levels: [[], [SS(4, 1, [K(7, 1), K(12, 101), K(42, 70), K(60, 5), K(88, 3), K(99, 2)])]],
        note: 'Compacted L0 → one sorted L1 run.',
      },
    },
    { // 6 — TRADEOFF
      chapter: 'tradeoff', short: 'The costs',
      title: 'Write & space amplification',
      body: [
        `Nothing is free. Every key is rewritten each time it is compacted to a deeper level — <span class="term">write amplification</span>. And until compaction runs, old versions and tombstones linger — <span class="term">space amplification</span>.`,
        `Tuning an LSM store is choosing where on the write-amp / read-amp / space-amp triangle you want to sit.`,
      ],
      callout: { kind: 'warn', text: 'Write amp ↑ with compaction; read amp ↑ without it; space amp ↑ while dead versions wait. You trade among the three — you do not escape them.' },
      aside: [
        { kind: 'practice', text: `Leveled compaction's write amp is roughly level-count × fanout — often 10–30× in practice. It's the main reason flash wears faster under a write-heavy RocksDB than under a B-tree doing the same <em>logical</em> writes.` },
        { kind: 'gotcha', text: `The <em>RUM conjecture</em> formalizes the trap: you can optimize for any two of Read, Update, and Memory (space) amplification, never all three at once. LSM tuning is just choosing which two you care about.` },
      ],
      metrics: { memtable: 1, sstables: 1, readAmp: 1, writeAmp: 2.0 },
      beats: [
        { say: 'Follow key 42. It was written once into the WAL and the MemTable…', show: ['Client', 'WAL', 'MemTable'], para: 0,
          fx: [{ fly: ['Client', 'WAL'], kind: 'write', label: '42' }] },
        { say: '…written again when its MemTable was flushed into an L0 file…', show: ['MemTable', '#empty0'], para: 0,
          fx: [{ fly: ['MemTable', '#empty0'], kind: 'flush', label: '42' }] },
        { say: '…and written again when compaction merged it into L1. Every compaction rewrites it: write amplification.', show: ['#empty0', '#sst4', 'write amp'], para: 0,
          fx: [{ fly: ['#empty0', '#sst4'], kind: 'compact', label: '42' }, { pulse: 'write amp', tone: 'bad' }] },
        { say: 'Until that compaction ran, both 42 = 7 and 42 = 70 sat on disk: space amplification.', show: ['#empty0', 'space amp'], para: 0,
          fx: [{ pulse: 'space amp', tone: 'bad' }] },
        { say: 'Compact less and reads probe more files. Tuning picks a point among the three costs.', show: ['write amp', 'read amp', 'space amp'], para: 1,
          fx: [{ sweep: ['write amp', 'read amp', 'space amp'], each: 500 }] },
      ],
      scene: {
        mem: mem([51, 9]), wal: 1,
        levels: [[], [SS(4, 1, [K(7, 1), K(12, 101), K(42, 70), K(60, 5), K(88, 3), K(99, 2)])]],
        amps: true,
        note: 'One run at L1 — but it took rewrites to get here.',
      },
    },
    { // 7 — IN NUMBERS
      chapter: 'numbers', short: 'In numbers',
      title: 'Size ratio, levels and the three amplifications',
      body: [
        `In <span class="term">leveled compaction</span> each level is <b>T</b> times bigger than the one above it, so the data settles into <b>L = 1 + ⌈log<sub>T</sub>(data ÷ L1 size)⌉</b> levels below L0. Every time a key moves down a level it is merged with up to T times its own bytes of the next level, so it can be rewritten about <b>T × L</b> times. A lookup probes at most one file per level, so about <b>L</b> files.`,
        `That is the dial. A small T means many thin levels: cheap merges but more files per read. A big T means few fat levels: fewer probes, but each merge rewrites more. Drag T and the data size and watch write amplification bottom out at a small ratio while the level count climbs.`,
      ],
      callout: { kind: 'insight', text: 'Data size only adds levels logarithmically; the size ratio T sets the price of each one. RocksDB defaults to T = 10 with a 256 MB L1, a middle point that keeps levels few and space overhead near 11%.' },
      calc: {
        title: 'Leveled LSM: size ratio × data size',
        intro: `Model: leveled compaction as in RocksDB, with a <b>${BASE_MB}&nbsp;MB</b> L1 and each deeper level <b>T×</b> larger. Write amplification is the upper bound <b>T × L</b>; measured values often land nearer half that. L0 files and the MemTable add a few probes on top.`,
        inputs: [
          { id: 'T', label: 'Size ratio T', min: 2, max: 20, value: 10, unit: '×' },
          { id: 'gb', label: 'Data size', min: 1, max: 102400, value: 100, log: true, step: 1, fmt: gb => fmt.bytes(gb * GB) },
        ],
        outputs: [
          { label: 'Levels below L0', value: v => lsmLevels(v.T, v.gb), fmt: fmt.int, hint: `L1 = ${BASE_MB} MB, each next ×T` },
          { label: 'Write amplification', value: v => v.T * lsmLevels(v.T, v.gb), fmt: n => `≤ ${fmt.int(n)}×`, tone: (v, n) => n > 60 ? 'bad' : n > 30 ? 'warn' : null, hint: 'up to T rewrites per level' },
          { label: 'Files probed per lookup', value: v => lsmLevels(v.T, v.gb), fmt: fmt.int, tone: (v, n) => n > 8 ? 'warn' : null, hint: 'one per level · Bloom filters make it ≈ 1 disk read' },
          { label: 'Space amplification', value: v => 1 + 1 / (v.T - 1), fmt: n => `≤ ${fmt.dec(n, 2)}×`, hint: 'upper levels hold ≈ 1/(T−1) of the data' },
        ],
        bars: {
          title: 'Write amplification for each size ratio at this data size',
          fmt: n => `≤ ${fmt.int(n)}×`,
          items: v => [...new Set([2, 4, 10, 20, v.T])].sort((a, b) => a - b).map(t => ({
            label: `T = ${t}${t === v.T ? ' · yours' : ''}`,
            value: t * lsmLevels(t, v.gb),
            note: `${lsmLevels(t, v.gb)} levels`,
            tone: t === v.T ? 'warn' : undefined,
          })),
        },
        note: v => {
          const L = lsmLevels(v.T, v.gb);
          return `<b>${fmt.bytes(v.gb * GB)}</b> with a size ratio of <b>${v.T}</b> settles into <b>${L}</b> level${L === 1 ? '' : 's'} below L0. A key may be rewritten up to <b>${fmt.int(v.T * L)}×</b> on its way down, a lookup probes up to <b>${L}</b> file${L === 1 ? '' : 's'} (about one disk read with Bloom filters), and stale versions cost at most <b>${fmt.pct(1 / (v.T - 1), 0)}</b> extra space.`;
        },
      },
      beats: [
        { say: 'Data flows down: MemTable, L0, then levels that each hold T times more than the one above.', show: ['MemTable', 'L0', 'L1', '#sst4'], para: 0,
          fx: [{ fly: ['MemTable', '#sst4'], kind: 'compact', label: '×T per level' }] },
        { say: 'Every level a key moves through rewrites it, up to T times: write amplification ≈ T × L.', show: ['#sst4', 'write amp'], para: 0,
          fx: [{ pulse: 'write amp', tone: 'bad' }, { tag: ['#sst4', 'rewritten per level'], tone: 'warn', below: true }] },
        { say: 'A lookup checks at most one file per level, so read amplification grows with L; Bloom filters skip most of them.', show: ['Client', '#sst4', 'read amp'], para: 0,
          fx: [{ fly: ['Client', '#sst4'], kind: 'read', label: 'GET' }, { pulse: 'read amp' }] },
        { say: 'Stale versions wait in the upper levels, a fraction 1/(T−1) of the data at most. Try T in the calculator below.', show: ['space amp'], para: 1,
          fx: [{ pulse: 'space amp', tone: 'warn' }] },
      ],
      metrics: { memtable: 1, sstables: 1, readAmp: 1, writeAmp: 2.0 },
      scene: {
        mem: mem([51, 9]), wal: 1,
        levels: [[], [SS(4, 1, [K(7, 1), K(12, 101), K(42, 70), K(60, 5), K(88, 3), K(99, 2)])]],
        amps: true,
        note: 'Every level costs a rewrite on the way down and a probe on the way up.',
      },
    },
    { // 8 — MISCONCEPTION
      chapter: 'myth', short: 'Misconception',
      title: '“A delete frees space right away”',
      myth: {
        wrong: 'DELETE removes the key from disk, so the space it used comes back immediately.',
        right: 'A delete is one more write: a small tombstone saying "42 is gone". The old value stays in its SSTable, and both take up space until compaction merges the tombstone down onto it.',
        why: 'SSTables are immutable, so nothing can be erased inside one. Reads see the newer tombstone first and report "not found"; only a compaction that rewrites the file holding the old value can drop the pair, and a tombstone can only vanish once no older copy is left below it.',
      },
      body: [
        `In a B+Tree a delete edits the page in place. An LSM store cannot: the old value lives in a file that is never modified. So <code>DEL 42</code> travels the normal write path, through the WAL and MemTable into a new SSTable, as a <span class="term">tombstone</span>.`,
        `Right after a mass delete, disk usage therefore goes <em>up</em>, not down. The space comes back only as compaction works through the levels, which is why Cassandra keeps tombstones for <code>gc_grace_seconds</code> (10 days by default) and why delete-heavy workloads need compaction headroom.`,
      ],
      callout: { kind: 'warn', text: 'Deleting data in an LSM store costs a write now and frees space later. Lots of tombstones also slow reads and range scans, which must step over them until compaction clears them.' },
      beats: [
        { say: 'The myth: DEL 42 reaches into the file that holds 42 and erases it.', show: ['Client', '#sst4'], para: 0,
          fx: [{ fly: ['Client', '#sst4'], kind: 'bad', label: 'DEL 42' }, { cross: '#sst4' }] },
        { say: 'It cannot: SSTables are never modified. The delete is a new record, a tombstone, written like any PUT and flushed into #5.', show: ['Client', '#sst5', 'L0'], para: 0,
          fx: [{ tag: ['#sst5', 'tombstone ⌀42'], tone: 'warn', below: true }] },
        { say: 'The old value 42 = 70 still sits in #4. For now the deleted key takes more space than before.', show: ['#sst4', '#sst5'], para: 1,
          fx: [{ pulse: ['#sst4', '#sst5'], tone: 'bad' }, { tag: ['#sst4', '42 = 70 still here'], tone: 'bad', below: true }] },
        { say: 'Only when compaction merges #5 down into #4 are the value and the tombstone both dropped. Then the space returns.', show: ['#sst5', '#sst4'], para: 1,
          fx: [{ fly: ['#sst5', '#sst4'], kind: 'compact' }, { tag: ['#sst4', 'space freed'], tone: 'good' }] },
      ],
      metrics: { memtable: 1, sstables: 1, readAmp: 1, writeAmp: 2.0 },
      scene: {
        mem: {}, wal: 0,
        levels: [[SS(5, 0, [K(42, null, true), K(51, 9)])], [SS(4, 1, [K(7, 1), K(12, 101), K(42, 70), K(60, 5), K(88, 3), K(99, 2)])]],
        note: 'DEL 42 wrote a tombstone; the old 42 = 70 still takes space in L1.',
      },
    },
    { // 9 — RECAP
      chapter: 'recap', short: 'Recap',
      title: 'LSM-Tree in one breath',
      body: [
        `Writes: <b>WAL append + MemTable insert</b> → flush to an immutable L0 SSTable. Reads: probe MemTable → L0 → deeper levels (Bloom filters prune). Background <b>compaction</b> merges tables, drops tombstones, and tames read & space amplification at the cost of write amplification.`,
        `This is the engine behind RocksDB, Cassandra, LevelDB, ScyllaDB and HBase — write-optimized stores for ingest-heavy workloads.`,
      ],
      callout: { kind: 'tip', text: 'B+Tree = read-optimized, update in place. LSM = write-optimized, append + compact. Pick by workload.' },
      aside: [
        { kind: 'practice', text: `This design ships in RocksDB (and its embeds — TiKV, CockroachDB's Pebble, MyRocks, Kafka Streams), Cassandra, ScyllaDB, HBase and LevelDB. "Append + compact, trade write-amp for sequential writes" is the one-line LSM pitch in an interview.` },
        { kind: 'tryit', text: `In any RocksDB data directory, <code>OPTIONS</code> shows the compaction style and triggers, and <code>LOG</code> streams every flush and compaction with exact byte counts — the whole lifecycle you just watched, on real data.` },
      ],
      metrics: { memtable: 1, sstables: 1, readAmp: 1, writeAmp: 2.0 },
      beats: [
        { say: 'Writes: one sequential WAL append plus one MemTable insert.', show: ['Client', 'WAL', 'MemTable'], para: 0,
          fx: [{ fly: ['Client', 'WAL'], kind: 'write', label: 'PUT' }, { fly: ['Client', 'MemTable'], kind: 'write', label: 'PUT' }] },
        { say: 'A full MemTable flushes to an immutable SSTable at L0.', show: ['MemTable', 'L0'], para: 0,
          fx: [{ fly: ['MemTable', 'L0'], kind: 'flush' }] },
        { say: 'Background compaction merges tables downward into one sorted run, dropping old versions and tombstones.', show: ['L0', '#deep', 'sorted files'], para: 0,
          fx: [{ fly: ['L0', '#deep'], kind: 'compact' }, { grow: '#deep' }] },
        { say: 'Reads probe the MemTable, then L0, then deeper levels, with Bloom filters pruning files.', show: ['Client', 'MemTable', '#deep'], para: 0,
          fx: [{ fly: ['Client', 'MemTable'], kind: 'read', label: 'GET' }, { fly: ['MemTable', '#deep'], kind: 'read', label: 'GET' }] },
        { say: 'This write-optimized design powers RocksDB, Cassandra, LevelDB, ScyllaDB and HBase.', show: ['MemTable', 'WAL', '#deep', 'sorted files'], para: 1,
          fx: [{ pulse: ['WAL', 'MemTable', '#deep'] }] },
      ],
      scene: {
        mem: mem([51, 9]), wal: 1,
        levels: [[], [SS(4, 1, [K(7, 1), K(12, 101), K(42, 70), K(60, 5), K(88, 3), K(99, 2)])]],
        note: 'The whole write path, start to finish.',
      },
    },
    { // 10 — LIVE LAB
      chapter: 'technique', short: '⚡ Live lab',
      title: 'Drive a real LSM-Tree',
      body: [
        `Everything above was the <em>same</em> renderer fed hand-authored states. Now it is fed a real, deterministic LSM kernel — the one from db-lab, unit-tested, invariant-checked. Put keys, delete them, force flushes and compactions, and watch its true state.`,
      ],
      callout: { kind: 'insight', text: 'Guided scenes and this live lab share one renderer. That is the superset: narrative polish over a runnable engine.' },
      metrics: null,
      scene: { lab: true },
    },
  ],
};
