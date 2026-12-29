/* content/sequential-vs-random-io.js — the "Sequential vs Random I/O" lesson,
   as DATA. Same shape as content/dbms.js: each step is { chapter, short, title,
   body[], callout, changes?, metrics, scene }. `scene` is a view-snapshot
   consumed by db/sequential-vs-random-io-scene.js. */

import { fmt } from '../db/learn-cards.js';

/* typical per-device figures (order of magnitude, one request at a time), the
   same ones the Database Files lesson uses: a random page pays a positioning
   delay, then transfers; a page inside a long sequential run only transfers. */
const DEV = {
  hdd:  { name: 'HDD 7,200 rpm', randMs: 10,   seqMBs: 160 },
  sata: { name: 'SATA SSD',      randMs: 0.1,  seqMBs: 520 },
  nvme: { name: 'NVMe SSD',      randMs: 0.08, seqMBs: 3000 },
};
const PAGE_MB = 8 / 1024;                                  // 8 KB pages
const xferMs = d => PAGE_MB / d.seqMBs * 1000;
const pageMs = (d, f) => f * d.randMs + xferMs(d);          // f = random fraction
const mbps = (d, f) => PAGE_MB / pageMs(d, f) * 1000;

export const sequentialVsRandomIoLesson = {
  id: 'sequential-vs-random-io',
  title: 'Sequential vs Random I/O',
  group: 'Storage Engine',
  summary: 'The single most important performance fact about storage: reading 1000 adjacent pages is dramatically faster than reading the same 1000 pages scattered around. Nearly every storage structure is built around it.',
  minutes: 11,
  level: 'intermediate',
  metrics: ['throughput', 'seeks', 'ioOps', 'latency'],
  legend: ['read', 'write'],
  goals: [
    { text: 'Why the same page count can be 100× slower when scattered', step: 0 },
    { text: 'Sequential reads: one sweep, prefetch, near-zero seeking', step: 1 },
    { text: 'Random reads: a seek and a rotation for every page', step: 2 },
    { text: 'The throughput gap, on spinning disks and on SSDs', step: 3 },
    { text: 'How databases design around it — logs, sorted runs, scans', step: 4 },
    { text: 'Why a few random reads cost far more than their share', step: 5 },
  ],

  check: {
    q: `A batch job on a spinning disk reads 8&nbsp;KB pages: <b>99%</b> of them in one long sequential run, <b>1%</b> by random lookups elsewhere on the disk. Compared with reading everything sequentially, roughly how fast is it?`,
    answer: 3,
    options: [
      { text: 'About 99% as fast: 1% random reads cost about 1% of the time', why: 'That counts reads instead of time. A random read costs about 10 ms, roughly 200 times a streamed page, so the 1% weighs far more.' },
      { text: 'About as slow as fully random, since any random read breaks the stream', why: 'The 99% still stream at full bandwidth. Fully random would be around 1 MB/s on a disk; this job is far faster than that.' },
      { text: 'Just as fast, because read-ahead hides the occasional random read', why: 'Read-ahead prefetches the next pages of a sequential run. It cannot guess where a random lookup will land, so each one still pays a seek.' },
      { text: 'About 3× slower: the 1% take twice as long as the 99% together', why: 'Right. Per page: 0.01 × 10 ms = 0.1 ms of seeking versus about 0.05 ms of transfer. Positioning is two thirds of the time.' },
    ],
  },

  steps: [
    { // 0 — PROBLEM
      chapter: 'problem', short: 'Same 1000 pages',
      title: 'Same pages, 100× difference',
      body: [
        `Here is a fact that surprises people: reading a thousand pages is not one price. Read them as one <b>contiguous run</b> — block after adjacent block — and the disk streams them in a single sweep. Read the <em>same</em> thousand pages <b>scattered</b> across the platter, and the disk has to hunt down each one.`,
        `The bytes are identical. The amount of data is identical. Yet the scattered version can be a hundred times slower on a spinning disk. The difference is entirely in the <span class="term">access pattern</span>, not the volume.`,
      ],
      callout: { kind: 'warn', text: 'Throughput is not about how much you read — it is about how the reads are laid out. Scatter is the enemy.' },
      aside: [
        { kind: 'practice', text: `Postgres bakes this gap straight into its query planner: <code>seq_page_cost</code> defaults to <b>1.0</b> and <code>random_page_cost</code> to <b>4.0</b>, literally telling the optimizer that fetching a scattered page costs four times a sequential one.` },
        { kind: 'gotcha', text: `That 4:1 ratio is why the planner sometimes picks a full <b>sequential scan</b> over an index: once a query will touch a large fraction of a table, streaming every page beats thousands of random index-driven page fetches.` },
      ],
      metrics: { throughput: 10, seeks: 1000, ioOps: 1000, latency: 9800 },
      beats: [
        { say: 'Two ways to read the same six pages. Left: side by side on disk. Right: scattered across it.', show: ['SEQUENTIAL · one sweep', 'RANDOM · scattered', '#s0', '#s1', '#s2', '#s3', '#s4', '#s5', '#r0', '#r1', '#r2', '#r3', '#r4', '#r5'], para: 0,
          fx: [{ pulse: ['SEQUENTIAL · one sweep', 'RANDOM · scattered'] }] },
        { say: 'The contiguous run streams block after adjacent block in one sweep.', show: ['SEQUENTIAL · one sweep', '#s0', '#s1', '#s2', '#s3', '#s4', '#s5', 'adjacent blocks'], para: 0,
          fx: [{ sweep: ['#s0', '#s1', '#s2', '#s3', '#s4', '#s5'], each: 130 }, { tag: ['#s0', '1 seek'], tone: 'good' }] },
        { say: 'The scattered pages must each be hunted down: a seek before every single page.', show: ['RANDOM · scattered', '#r0', '#r1', '#r2', '#r3', '#r4', '#r5', 'a seek before every page'], para: 0,
          fx: [{ sweep: ['#r4', '#r0', '#r5', '#r1', '#r3', '#r2'], each: 520 }, { tag: ['#r4', 'seek'], tone: 'bad' }] },
        { say: 'Same bytes, same page count. Yet on a spinning disk the scattered version can be 100× slower.', show: ['#s5', '#r2', 'SEQUENTIAL · one sweep', 'RANDOM · scattered'], para: 1,
          fx: [{ tag: ['#s5', 'fast'], tone: 'good', below: true }, { tag: ['#r2', '~100× slower'], tone: 'bad', below: true }] },
        { say: 'The only difference is the access pattern, not the volume.', show: ['SEQUENTIAL · one sweep', 'RANDOM · scattered'], para: 1,
          fx: [{ pulse: 'RANDOM · scattered', tone: 'bad' }] },
      ],
      scene: { view: 'two', note: 'Left: one contiguous sweep. Right: the same pages scattered — a seek each.' },
    },
    { // 1 — TECHNIQUE: sequential
      chapter: 'technique', short: 'Sequential',
      title: 'Sequential: one sweep, then prefetch',
      body: [
        `In a <span class="term">sequential</span> read the pages sit next to each other on disk. The head parks once at the start and streams straight through — no jumping. Cost is dominated by raw transfer speed, which is what disks are good at.`,
        `Better still, the storage layer notices the pattern and <b>reads ahead</b>: while you process page <code>N</code>, it has already fetched <code>N+1, N+2, …</code> into the buffer pool. By the time you ask, they are waiting in RAM. Seeks stay near zero.`,
      ],
      callout: { kind: 'insight', text: 'Sequential access pays the seek cost once, then rides pure bandwidth. Read-ahead hides the rest.' },
      aside: [
        { kind: 'practice', text: `Read-ahead runs at two layers. The Linux block layer prefetches on detected sequential access (tunable with <code>blockdev --setra</code>), and Postgres rides on top with its own buffer pool and sequential-scan ring — so the next pages are already in RAM when the executor asks.` },
        { kind: 'tryit', text: `Watch it happen: <code>EXPLAIN (ANALYZE, BUFFERS) SELECT * FROM big_table;</code> and read the <code>Seq Scan</code> line — <code>shared read</code> blocks arriving far faster than their count would suggest is read-ahead doing its job.` },
      ],
      changes: ['+ contiguous layout', '+ single seek', '+ prefetch / read-ahead'],
      metrics: { throughput: 520, seeks: 1, ioOps: 8, latency: 2 },
      beats: [
        { say: 'The pages sit next to each other on disk. The head seeks once, to the start of the run.', show: ['head', '#p0', 'single seek at the start'], para: 0,
          fx: [{ fly: ['head', '#p0'], kind: 'read' }, { tag: ['head', 'seek ×1'], tone: 'good', below: true }] },
        { say: 'Then it streams straight through, P0 to P3, with no jumping. Cost is pure transfer speed.', show: ['#p0', '#p1', '#p2', '#p3', 'P0', 'P1', 'P2', 'P3'], para: 0,
          fx: [{ sweep: ['#p0', '#p1', '#p2', '#p3'], each: 280 }] },
        { say: 'The storage layer spots the pattern and reads ahead: P4 to P7 are fetched before anyone asks.', show: ['#p4', '#p5', '#p6', '#p7', 'prefetched', 'RAM'], para: 1,
          fx: [{ sweep: ['#p4', '#p5', '#p6', '#p7'], each: 160 }, { fly: ['#p7', 'RAM'], kind: 'read', label: 'P4–P7' }] },
        { say: 'When the query asks for P4, it is already waiting in the buffer pool. Seeks stay near zero.', show: ['RAM', '#p4', 'prefetched'], para: 1,
          fx: [{ pulse: 'RAM', tone: 'good' }, { tag: ['RAM', 'P4 ready'], tone: 'good', below: true }] },
      ],
      scene: { view: 'sequential', note: 'Adjacent pages streamed in order; the next ones are prefetched.' },
    },
    { // 2 — TECHNIQUE: random
      chapter: 'technique', short: 'Random',
      title: 'Random: a seek for every page',
      body: [
        `Now ask for pages scattered across the disk. Before each one the head must <b>seek</b> to a new track and wait for the platter to <b>rotate</b> the right block under it. Only then does the tiny transfer happen — and then it all repeats for the next page.`,
        `The actual data movement is trivial; the <em>mechanical positioning</em> dominates. Thousands of independent little reads, each paying full latency, add up to a crawl. Even on an SSD — no moving parts — random access still loses to sequential because of request overhead and internal parallelism that streaming exploits.`,
      ],
      callout: { kind: 'warn', text: 'Every random page = seek + rotate + transfer. The transfer is the cheap part. Positioning is where the time goes.' },
      aside: [
        { kind: 'practice', text: `Put numbers on it: a 7200&nbsp;RPM disk averages <b>~4&nbsp;ms</b> of rotational latency plus a <b>~8–10&nbsp;ms</b> seek, so it caps out around <b>~100 random reads per second</b> — while the same drive streams hundreds of MB/s sequentially. That's the whole gap in one ratio.` },
        { kind: 'gotcha', text: `SSDs kill the seek but not the overhead: a random read still pays per-request cost and can't exploit the device's internal parallelism the way a large streaming transfer does. "No moving parts" is not "random is free."` },
      ],
      changes: ['~ scattered layout', '+ seek per page', '+ rotational wait', '− throughput collapses'],
      metrics: { throughput: 6, seeks: 1000, ioOps: 1000, latency: 11200 },
      beats: [
        { say: 'The first wanted page is on another track. The arm must seek there first.', show: ['arm', '#r4'], para: 0,
          fx: [{ fly: ['arm', '#r4'], kind: 'bad' }, { tag: ['#r4', 'seek ~9 ms'], tone: 'bad' }] },
        { say: 'Then it waits for the platter to rotate the right block under the head.', show: ['#r4'], para: 0,
          fx: [{ pulse: '#r4', tone: 'warn' }, { tag: ['#r4', 'rotate ~4 ms'], tone: 'warn', below: true }] },
        { say: 'Only then the tiny transfer happens. The data movement is the cheap part.', show: ['#r4', 'arm'], para: 1,
          fx: [{ fly: ['#r4', 'arm'], kind: 'read', label: '1 page' }] },
        { say: 'And it all repeats for the next page, and the next: seek, rotate, transfer, every time.', show: ['#r0', '#r1', '#r2', '#r3', '#r4', '#r5', '#r6', 'every hop'], para: 0,
          fx: [{ sweep: ['#r0', '#r6', '#r2', '#r5', '#r3', '#r1'], each: 480 }] },
        { say: 'Thousands of reads each paying full positioning cost add up to a crawl. Even an SSD still loses to streaming here.', show: ['SCATTERED · seek + rotate per page', '#r1'], para: 1,
          fx: [{ tag: ['#r1', '~100 reads/s on HDD'], tone: 'bad', below: true }] },
      ],
      scene: { view: 'random', note: 'The arm zig-zags across the platter — a full seek before every page.' },
    },
    { // 3 — TRADEOFF: the numbers
      chapter: 'tradeoff', short: 'The gap',
      title: 'The throughput gap',
      body: [
        `Put the two side by side. On a spinning disk, sequential throughput is well over a hundred MB/s while random throughput — the same 8&nbsp;KB pages, scattered — can fall <b>below 1&nbsp;MB/s</b>. That is the famous gap of 100× and more.`,
        `SSDs shrink the gap but do not close it: with no seek time, random reads are far better than on an HDD, yet sequential still wins — often several times over — because large sequential transfers saturate the device's internal channels. The lesson holds on every medium: <span class="term">lay data out the way you will read it</span>.`,
      ],
      callout: { kind: 'tip', text: 'HDD: sequential ≥ 100× random. SSD: still several× better. The gap shrinks but never disappears.' },
      aside: [
        { kind: 'practice', text: `On SSD-backed Postgres the standard tuning is to lower <code>random_page_cost</code> from 4.0 to around <b>1.1</b> — close to <code>seq_page_cost</code> because there's no seek. Leave it at 4.0 on flash and the planner wrongly shuns perfectly good index scans.` },
        { kind: 'gotcha', text: `Don't drop it all the way to 1.0: even on NVMe, sequential still wins severalfold, and setting random exactly equal to sequential tells the planner a lie that can push it toward index plans that thrash the cache.` },
      ],
      metrics: { throughput: 520, seeks: 1, ioOps: 8, latency: 2 },
      beats: [
        { say: 'Same pages, measured as throughput. Sequential on a spinning disk: hundreds of MB/s.', show: ['#n0', '#n1', '#n2', '#n3', '#n4', '#n5', '#n6', '#n7', '#n8', 'SEQUENTIAL'], para: 0,
          fx: [{ sweep: ['#n0', '#n1', '#n2', '#n3', '#n4', '#n5', '#n6', '#n7', '#n8'], each: 110 }] },
        { say: 'It streams at roughly 160 MB/s.', show: ['≈ 160 MB/s', '#n8', 'SEQUENTIAL'], para: 0,
          fx: [{ pulse: '≈ 160 MB/s', tone: 'good' }] },
        { say: 'Random, the same pages scattered: under 1 MB/s, one 10 ms seek per 8 KB page.', show: ['#rand0', '< 1 MB/s', 'RANDOM'], para: 0,
          fx: [{ pulse: '< 1 MB/s', tone: 'bad' }, { pulse: '#rand0', tone: 'bad' }] },
        { say: 'That is the famous 100×-plus gap on HDDs. SSDs shrink it, but sequential still wins several times over.', show: ['100×+ on HDD', '≈ 160 MB/s', '< 1 MB/s'], para: 1,
          fx: [{ pulse: '100×+ on HDD', tone: 'warn' }] },
        { say: 'The lesson holds on every medium: lay data out the way you will read it.', show: ['#n8', '#rand0', 'SEQUENTIAL', 'RANDOM'], para: 1,
          fx: [{ pulse: '#n8', tone: 'good' }] },
      ],
      scene: { view: 'numbers', note: 'Two throughput bars: sequential towers over random.' },
    },
    { // 4 — SOLUTION: design consequence
      chapter: 'solution', short: 'Design for it',
      title: 'Databases bend over backwards for it',
      body: [
        `Once you internalise the gap, a lot of database design falls out of it. The <b>write-ahead log</b> only ever appends — pure sequential writes. <b>LSM-trees</b> buffer random writes in memory and flush them as big <b>sorted runs</b>, turning random into sequential. Large analytical <b>scans</b> read whole tables in order. Writes are <b>batched</b> so many small changes become one sequential flush.`,
        `Even B-Trees try: they keep leaves reasonably contiguous so a range scan walks them in near-sequential order. The whole field is a long campaign to convert random I/O into sequential I/O.`,
      ],
      callout: { kind: 'insight', text: 'WAL appends · LSM sorted runs · batched writes · ordered scans — every one trades random I/O for sequential.' },
      aside: [
        { kind: 'practice', text: `Postgres added <code>effective_io_concurrency</code> precisely to fight random I/O: on a bitmap heap scan it prefetches many scattered heap pages at once. On SSD you set it high — commonly around <b>200</b> — so the device's internal parallelism hides the per-page latency.` },
        { kind: 'gotcha', text: `LSM-trees (RocksDB, Cassandra) buy sequential writes with <b>read and space amplification</b>: a key can live in several sorted runs, so reads probe multiple files and background <em>compaction</em> constantly rewrites data. The random-to-sequential trade is never free.` },
      ],
      changes: ['+ append-only WAL', '+ sorted runs (LSM)', '+ batched writes', '+ ordered scans'],
      metrics: { throughput: 480, seeks: 3, ioOps: 12, latency: 3 },
      beats: [
        { say: 'The write-ahead log only ever appends: each write lands at the end, purely sequential.', show: ['WAL', '#w0', '#w1', '#w2'], para: 0,
          fx: [{ fly: ['WAL', '#w2'], kind: 'write' }, { tag: ['#w0', 'append only'], tone: 'info', below: true }, { grow: '#w2' }] },
        { say: 'LSM-trees buffer random writes in memory, then flush them as one big sorted run. Batching works the same way.', show: ['Sorted runs', '#l0', '#l1', '#l2'], para: 0,
          fx: [{ fly: ['Sorted runs', '#l2'], kind: 'flush', label: 'sorted run' }, { grow: '#l2' }] },
        { say: 'Large scans, and B-tree range scans over contiguous leaves, read pages in order.', show: ['Ordered scan', '#o0', '#o1', '#o2'], para: 1,
          fx: [{ sweep: ['#o0', '#o1', '#o2'], each: 260 }, { fly: ['#o2', 'Ordered scan'], kind: 'read', label: 'in order' }] },
        { say: 'Each one turns scattered work into one long sequential stream.', show: ['TURNING RANDOM INTO SEQUENTIAL', 'each structure converts', '#w0', '#l0', '#o0'], para: 1,
          fx: [{ sweep: ['#w0', '#l0', '#o0'], each: 300 }, { pulse: 'TURNING RANDOM INTO SEQUENTIAL', tone: 'good' }] },
      ],
      scene: { view: 'design', note: 'Append-only logs, sorted runs, and ordered scans — all sequential-friendly.' },
    },
    { // 5 — IN NUMBERS
      chapter: 'numbers', short: 'In numbers',
      title: 'What a little randomness costs',
      body: [
        `Real workloads are mixed: mostly a scan, plus some lookups elsewhere. If a fraction <code>f</code> of page reads is random, the average page costs <code>f × positioning + transfer</code>, and throughput is the page size divided by that time. Positioning is tiny for a page inside a run and huge for a random one, so the random share of the <em>time</em> is far bigger than its share of the reads.`,
        `Start at 1% random on the HDD: throughput already falls about threefold. Then try the SSDs: positioning is 100× cheaper there, so the same mix costs much less, though it still takes a visible bite out of sequential speed.`,
      ],
      callout: { kind: 'insight', text: 'Throughput follows time, not counts. On a disk one random read costs as much as about 200 streamed pages, so even a small random share sets the pace.' },
      calc: {
        title: 'A mixed workload: effective throughput',
        intro: `8&nbsp;KB pages, one request at a time. Typical figures: positioning about <b>10&nbsp;ms</b> on an HDD, <b>0.1&nbsp;ms</b> on SATA SSD, <b>0.08&nbsp;ms</b> on NVMe; streaming at <b>160</b>, <b>520</b> and <b>3,000&nbsp;MB/s</b>.`,
        inputs: [
          { id: 'rnd', label: 'Reads that are random', min: 0.1, max: 100, value: 1, log: true, step: 0.1, fmt: v => `${fmt.dec(v, 1)}%` },
          { id: 'dev', label: 'Device', value: 'hdd', options: [
            { label: 'HDD', value: 'hdd' }, { label: 'SATA SSD', value: 'sata' }, { label: 'NVMe SSD', value: 'nvme' } ] },
        ],
        outputs: [
          { label: 'Effective throughput', value: v => mbps(DEV[v.dev], v.rnd / 100), fmt: n => `${fmt.dec(n, n < 10 ? 1 : 0)} MB/s`,
            tone: v => mbps(DEV[v.dev], v.rnd / 100) / DEV[v.dev].seqMBs > 0.8 ? 'good' : mbps(DEV[v.dev], v.rnd / 100) / DEV[v.dev].seqMBs > 0.3 ? 'warn' : 'bad' },
          { label: 'Pages per second', value: v => 1000 / pageMs(DEV[v.dev], v.rnd / 100), fmt: fmt.big },
          { label: 'Slower than all-sequential', value: v => pageMs(DEV[v.dev], v.rnd / 100) / xferMs(DEV[v.dev]), fmt: n => `${fmt.dec(n, n < 10 ? 1 : 0)}×` },
          { label: 'Time spent positioning', value: v => (v.rnd / 100) * DEV[v.dev].randMs / pageMs(DEV[v.dev], v.rnd / 100), fmt: n => fmt.pct(n, 0), hint: 'vs. its share of the reads' },
        ],
        bars: {
          title: 'Throughput: all sequential vs. your mix',
          log: true, fmt: n => `${fmt.dec(n, n < 10 ? 1 : 0)} MB/s`,
          items: v => [
            { label: 'HDD · sequential', value: mbps(DEV.hdd, 0), tone: 'good' },
            { label: 'HDD · your mix', value: mbps(DEV.hdd, v.rnd / 100), tone: 'bad' },
            { label: 'SATA SSD · sequential', value: mbps(DEV.sata, 0), tone: 'good' },
            { label: 'SATA SSD · your mix', value: mbps(DEV.sata, v.rnd / 100), tone: 'warn' },
            { label: 'NVMe · sequential', value: mbps(DEV.nvme, 0), tone: 'good' },
            { label: 'NVMe · your mix', value: mbps(DEV.nvme, v.rnd / 100), tone: 'warn' },
          ],
        },
        note: v => {
          const d = DEV[v.dev], f = v.rnd / 100, t = mbps(d, f), share = f * d.randMs / pageMs(d, f);
          return `On the <b>${d.name}</b>, making <b>${fmt.dec(v.rnd, 1)}%</b> of reads random cuts throughput from ${fmt.int(d.seqMBs)} to <b>${fmt.dec(t, t < 10 ? 1 : 0)}&nbsp;MB/s</b>. Positioning takes <b>${fmt.pct(share, 0)}</b> of the time while being ${fmt.dec(v.rnd, 1)}% of the reads.`;
        },
      },
      beats: [
        { say: 'Inside a sequential run a page only pays its transfer: about 0.05 ms on a disk.', show: ['SEQUENTIAL · one sweep', '#s0', '#s1', '#s2', '#s3', '#s4', '#s5'], para: 0,
          fx: [{ sweep: ['#s0', '#s1', '#s2', '#s3', '#s4', '#s5'], each: 120 }, { tag: ['#s5', '~0.05 ms'], tone: 'good', below: true }] },
        { say: 'A random page first pays positioning: about 10 ms, as much as some 200 streamed pages.', show: ['RANDOM · scattered', '#r4', 'a seek before every page'], para: 0,
          fx: [{ pulse: '#r4', tone: 'bad' }, { tag: ['#r4', '~10 ms'], tone: 'bad' }] },
        { say: 'Mix them and the average page costs f × positioning + transfer, so a small random share takes most of the time.', show: ['SEQUENTIAL · one sweep', 'RANDOM · scattered', '#s2', '#r4'], para: 0,
          fx: [{ tag: ['#r4', 'most of the clock'], tone: 'bad', below: true }] },
      ],
      metrics: { throughput: 480, seeks: 3, ioOps: 12, latency: 3 },
      scene: { view: 'two', note: 'Sequential pages pay only transfer; each random one pays positioning first.' },
    },
    { // 6 — MISCONCEPTION
      chapter: 'myth', short: 'Misconception',
      title: '“A few random reads cost only a few percent”',
      myth: {
        wrong: 'If 95% of my reads are sequential, I get about 95% of sequential throughput.',
        right: 'On a spinning disk, 5% random reads make the job about 11× slower than a pure scan: those few reads take over 90% of the time.',
        why: 'Time adds up per read, and the reads are not equal: a random read pays ~10 ms of positioning while a streamed 8 KB page takes ~0.05 ms. The share of time, not the share of reads, decides throughput.',
      },
      body: [
        `It is natural to reason in counts: 95 good reads, 5 bad ones, so a 5% penalty. But each random read on a disk costs as much as about 200 sequential pages, so those 5 reads weigh like a thousand.`,
        `That is why a scan interleaved with index lookups, or a log that has to seek elsewhere now and then, can lose most of its bandwidth. On SSDs the penalty is smaller because positioning is 100× cheaper, but the arithmetic is the same: time, not counts.`,
      ],
      callout: { kind: 'warn', text: 'Estimate I/O cost in time, not in number of reads. A small random fraction can dominate a mostly sequential job.' },
      beats: [
        { say: 'The myth: a handful of scattered reads only costs its share of the count.', show: ['#r4', 'SCATTERED · seek + rotate per page'], para: 0,
          fx: [{ pulse: '#r4', tone: 'warn' }, { tag: ['#r4', 'just 5%?'], tone: 'warn' }] },
        { say: 'But each one means a full seek and rotation, about 10 ms, before its tiny transfer.', show: ['arm', '#r4'], para: 1,
          fx: [{ fly: ['arm', '#r4'], kind: 'bad' }, { tag: ['#r4', '~10 ms'], tone: 'bad', below: true }] },
        { say: 'That is the time of some 200 streamed pages, so the few random reads take most of the clock.', show: ['#r0', '#r1', '#r2', '#r3', '#r4', '#r5', '#r6', 'every hop'], para: 1,
          fx: [{ sweep: ['#r0', '#r6', '#r2', '#r5'], each: 380 }, { tag: ['#r2', 'most of the time'], tone: 'bad' }] },
      ],
      metrics: { throughput: 480, seeks: 3, ioOps: 12, latency: 3 },
      scene: { view: 'random', note: 'Every scattered read pays a full seek; a few of them can own the clock.' },
    },
    { // 7 — RECAP
      chapter: 'recap', short: 'Recap',
      title: 'Lay it out the way you read it',
      body: [
        `Sequential I/O crushes random I/O — by 100× or more on spinning disks, by several× even on SSDs — because positioning, not transfer, is the real cost. The amount of data barely matters; the <b>shape</b> of the access does.`,
        `That one fact explains logs, sorted runs, read-ahead, batching and ordered scans. When you meet a storage structure later in the course, ask: <em>how is it turning random work into sequential work?</em> It almost always is.`,
      ],
      callout: { kind: 'insight', text: 'Positioning dominates transfer. Turn random into sequential and everything gets faster.' },
      aside: [
        { kind: 'tryit', text: `Make the planner show its hand: run a query under <code>EXPLAIN (ANALYZE, BUFFERS)</code>, then <code>SET random_page_cost = 1.1;</code> and run it again — you can watch the same query flip from a sequential scan to an index scan as the random penalty drops.` },
        { kind: 'practice', text: `The question "how is it turning random into sequential?" answers most storage design in one line: B+tree range scans walk near-contiguous leaves, append-only WALs never seek, and columnar formats store each column as one long run — all so the disk gets to stream.` },
      ],
      metrics: { throughput: 520, seeks: 1, ioOps: 8, latency: 2 },
      beats: [
        { say: 'Sequential pays the positioning cost once, then rides pure bandwidth.', show: ['Sequential'], para: 0,
          fx: [{ pulse: 'Sequential', tone: 'good' }] },
        { say: 'Random pays seek and rotation on every page: 100× or more slower on spinning disks, several× even on SSDs.', show: ['Random', 'SEQUENTIAL ≫ RANDOM'], para: 0,
          fx: [{ pulse: 'Random', tone: 'bad' }, { tag: ['Random', 'positioning'], tone: 'bad', below: true }] },
        { say: 'Logs, sorted runs, batching and ordered scans all exist to turn random work into sequential work.', show: ['append logs', 'sorted runs', 'batch writes', 'ordered scans'], para: 1,
          fx: [{ sweep: ['append logs', 'sorted runs', 'batch writes', 'ordered scans'], each: 320 }] },
        { say: 'Meeting a new storage structure? Ask how it turns random work into sequential work.', show: ['Sequential', 'positioning dominates transfer'], para: 1,
          fx: [{ pulse: 'Sequential', tone: 'good' }] },
      ],
      scene: { view: 'recap', note: 'Sequential ≫ random — the fact beneath half of storage design.' },
    },
  ],
};
