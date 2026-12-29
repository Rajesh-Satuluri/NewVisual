/* content/buffer-pool.js — the "Buffer Pool" lesson, as DATA.
   Same shape as content/dbms.js: each step is { chapter, short, title, body[],
   callout, changes?, metrics, scene }. `scene` is a view-snapshot consumed by
   db/buffer-pool-scene.js. Rendered through the shared course shell. */

import { fmt } from '../db/learn-cards.js';

/* typical single-read latencies, in ms (order of magnitude): a RAM page access
   vs. the disk read a miss adds on top of it. */
const RAM_MS = 0.0001;   // ~100 ns
const DISK = {
  hdd:  { name: 'spinning disk', ms: 10 },     // ~10 ms
  ssd:  { name: 'SSD',           ms: 0.1 },    // ~100 µs
};
const avgMs = (hitPct, diskMs) => RAM_MS + (1 - hitPct / 100) * diskMs;

export const bufferPoolLesson = {
  id: 'buffer-pool',
  title: 'Buffer Pool',
  group: 'Storage Engine',
  summary: 'The in-RAM cache of disk pages that sits between the storage engine and the disk — the single reason a database can answer most reads without ever touching a platter.',
  minutes: 12,
  level: 'intermediate',
  metrics: ['hitRate', 'pages', 'memory', 'ioOps'],
  legend: ['read', 'write'],
  goals: [
    { text: 'Why a disk read is a catastrophe next to a RAM read', step: 0 },
    { text: 'The buffer pool: fixed RAM frames holding copies of disk pages', step: 1 },
    { text: 'The page table that finds a cached page in O(1)', step: 2 },
    { text: 'Cache hit vs miss — the two paths a read can take', step: 3 },
    { text: 'Pinned and dirty frames: what must not be evicted yet', step: 4 },
    { text: 'What the hit rate does to average read latency', step: 5 },
  ],

  check: {
    q: `A buffer pool serves <b>99%</b> of page reads from RAM (about 100&nbsp;ns each). The other 1% miss and go to a spinning disk (about 10&nbsp;ms each). Roughly what does an average page read cost?`,
    answer: 0,
    options: [
      { text: 'About 100 µs, around 1,000× a RAM read', why: 'Right. 0.01 × 10 ms = 100 µs, plus a negligible 100 ns. The rare misses make up almost all of the average.' },
      { text: 'About 100 ns: a 99% hit rate means RAM speed', why: 'That ignores what the misses cost. Each one is 100,000× a hit, so one in a hundred adds 100 µs to the average read.' },
      { text: 'About 200 ns: the misses roughly double the cost', why: 'That treats a miss as costing about the same as a hit. A disk read is five orders of magnitude slower, so the 1% weighs far more.' },
      { text: 'About 10 ms, because the disk read dominates every request', why: 'Only 1 read in 100 goes to disk. The other 99 finish in nanoseconds, so the average is one hundredth of a disk read.' },
    ],
  },

  steps: [
    { // 0 — PROBLEM
      chapter: 'problem', short: 'The gap',
      title: 'Disk is a different universe from RAM',
      body: [
        `The storage engine keeps its data in <span class="term">pages</span> on disk. The trouble is physics: reading a page from RAM takes about 100 nanoseconds, while reading one from a spinning disk takes about 10 milliseconds — roughly <b>100,000× slower</b>.`,
        `If every query read its pages straight off the disk, the database would spend almost all of its time waiting. One uncached lookup can stall a request longer than thousands of in-memory ones combined. Something has to stand in the gap.`,
      ],
      callout: { kind: 'warn', text: 'A single disk page read can cost as much as 100,000 RAM reads. Touch the disk on every query and your database crawls.' },
      aside: [
        { kind: 'practice', text: `The gap drives sizing: InnoDB's buffer pool is typically set to ~70–80% of RAM, and a well-tuned OLTP system runs at a 99%+ hit rate. The handful of misses that remain are what your p99 latency is actually made of.` },
        { kind: 'gotcha', text: `The "100,000×" is a spinning disk; on NVMe it's more like ~1,000× (100&nbsp;ns vs ~100&nbsp;µs). The pool still matters enormously — not because disk is catastrophic, but because even fast SSD I/O plus syscall overhead dwarfs a RAM pointer dereference.` },
      ],
      metrics: { hitRate: 0, pages: 0, memory: 0, ioOps: 1 },
      beats: [
        { say: 'Reading a page from RAM takes about 100 nanoseconds.', show: ['RAM'], para: 0,
          fx: [{ pulse: 'RAM', tone: 'good' }, { tag: ['RAM', 'fast'], tone: 'good' }] },
        { say: 'Reading the same page from a spinning disk takes about 10 milliseconds.', show: ['RAM', 'Disk', 'THE LATENCY CHASM'], para: 0,
          fx: [{ fly: ['RAM', 'Disk'], kind: 'read', label: 'read page', dur: 2400 }] },
        { say: 'That is roughly 100,000 times slower: two different universes.', show: ['RAM', 'Disk', '100,000× slower'], para: 0,
          fx: [{ pulse: '100,000× slower', tone: 'bad' }, { tag: ['Disk', 'waiting…'], tone: 'bad' }] },
        { say: 'While one uncached read waits on the disk, RAM could have served thousands of others.', show: ['RAM', 'one uncached read'], para: 1,
          fx: [{ pulse: 'RAM' }, { tag: ['RAM', '× thousands'], tone: 'info' }] },
        { say: 'Read every page straight off the disk and the database spends its life waiting. Something has to stand in the gap.', show: ['THE LATENCY CHASM', 'RAM', 'Disk'], para: 1,
          fx: [{ pulse: 'Disk', tone: 'bad' }] },
      ],
      scene: { view: 'gap', note: 'RAM in nanoseconds, disk in milliseconds — a 100,000× chasm.' },
    },
    { // 1 — SOLUTION
      chapter: 'solution', short: 'The pool',
      title: 'A pool of RAM frames caching pages',
      body: [
        `The <span class="term">buffer pool</span> is a big slab of RAM carved into fixed-size <b>frames</b>, each exactly one page wide. When the engine needs a page, it copies that page from disk into a free frame — and leaves it there.`,
        `The next time anyone asks for that page, it is already in RAM: no disk trip at all. Hot pages — the ones queries hit again and again — simply stay resident, so the vast majority of reads are served from memory.`,
      ],
      callout: { kind: 'insight', text: 'The buffer pool is a cache of disk pages in RAM. Read a page once, serve it from memory forever after — until something evicts it.' },
      aside: [
        { kind: 'practice', text: `A frame is one on-disk page wide — 16&nbsp;KB in InnoDB, 8&nbsp;KB in Postgres. Big pools are split into <em>instances</em> (<code>innodb_buffer_pool_instances</code>) so concurrent threads don't all contend on one pool's latch.` },
        { kind: 'gotcha', text: `A page in a frame isn't the same bytes as on disk — it carries in-memory bookkeeping (latch, LSN, pin count, pointers). So "buffer pool size" caches somewhat less data than the raw number suggests; each frame holds the page <em>plus</em> its header.` },
      ],
      changes: ['+ fixed RAM frames', '+ pages copied in on first read', '+ hot pages stay resident'],
      metrics: { hitRate: 62, pages: 6, memory: 64, ioOps: 6 },
      beats: [
        { say: 'The buffer pool is RAM carved into fixed frames, each exactly one page wide. Six hold pages; two are free.', show: ['BUFFER POOL · RAM', '#f0', '#f1', '#f2', '#f3', '#f4', '#f5', '#f6', '#f7', 'eight fixed frames'], para: 0,
          fx: [{ sweep: ['#f0', '#f1', '#f2', '#f3', '#f4', '#f5', '#f6', '#f7'], each: 160 }] },
        { say: 'A query asks for page 88. No frame holds it yet.', show: ['Query', 'BUFFER POOL · RAM'], para: 0,
          fx: [{ fly: ['Query', '#f0'], kind: 'read', label: 'get p88' }, { tag: ['Query', 'not cached'], tone: 'warn' }] },
        { say: 'So the engine copies page 88 up from disk into a free frame.', show: ['#disk', '#f4', 'pages on disk'], para: 0,
          fx: [{ fly: ['#disk', '#f4'], kind: 'read', label: 'p88' }, { grow: '#f4' }] },
        { say: 'And leaves it there. The next request for page 88 is served from RAM: no disk trip at all.', show: ['Query', '#f4'], para: 1,
          fx: [{ fly: ['#f4', 'Query'], kind: 'read', label: 'p88' }, { tag: ['Query', 'HIT'], tone: 'good' }] },
        { say: 'Hot pages that queries hit again and again stay resident, so most reads never touch the disk.', show: ['#f0', '#f1', '#f2', '#f3', '#f4', '#f5', '#f6', 'BUFFER POOL · RAM'], para: 1,
          fx: [{ pulse: ['#f0', '#f2', '#f5'], tone: 'good' }, { tag: ['#disk', 'idle'], tone: 'good', below: true }] },
      ],
      scene: { view: 'pool', note: 'Eight frames in RAM, each caching one page copied up from disk.' },
    },
    { // 2 — HOW IT WORKS
      chapter: 'technique', short: 'Page table',
      title: 'The page table finds a page instantly',
      body: [
        `To serve a page from the pool, the engine first has to know <em>whether</em> it is cached and <em>where</em>. That is the job of the <span class="term">page table</span>: a hash map from <code>page_id</code> to the frame number holding it.`,
        `A lookup is O(1). Present in the table → it is a <b>hit</b>, return that frame. Absent → it is a <b>miss</b>, go fetch it from disk. The page table is the pool's index into itself.`,
      ],
      callout: { kind: 'tip', text: 'page_id → frame number, in a hash map. The page table turns "is this page cached?" into a single constant-time lookup.' },
      aside: [
        { kind: 'practice', text: `That hash map is itself a concurrency hotspot — every page access touches it, so engines shard it with many latches (InnoDB's page-hash, Postgres's buffer-mapping lock partitions). Contention here surfaces as "buffer mapping" wait events under heavy load.` },
        { kind: 'gotcha', text: `The page table maps page_id → frame, but finding a <em>free</em> frame on a miss is a separate problem — the eviction policy (LRU and friends). The hash map tells you <em>if</em> a page is cached; it never tells you which page to throw out.` },
      ],
      changes: ['+ page table: page_id → frame', '~ O(1) hit/miss decision'],
      metrics: { hitRate: 74, pages: 8, memory: 64, ioOps: 8 },
      beats: [
        { say: 'A request for page 42 arrives. Is it cached, and if so, in which frame?', show: ['PAGE TABLE', 'page 42'], para: 0,
          fx: [{ pulse: 'page 42' }] },
        { say: 'The page table is a hash map: hash(42) jumps straight to its entry. No scanning.', show: ['page 42', 'frame 3'], para: 0,
          fx: [{ tag: ['page 42', 'hash(42)'], tone: 'info' }, { pulse: 'frame 3' }] },
        { say: 'The entry says frame 3. That is a hit: return the page from that frame in RAM.', show: ['page 42', 'frame 3', '#f3'], para: 1,
          fx: [{ fly: ['frame 3', '#f3'], kind: 'read', label: 'p42' }, { tag: ['#f3', 'HIT'], tone: 'good' }] },
        { say: 'Page 88 has no entry. That is a miss: the page must be fetched from disk.', show: ['page 88', '—'], para: 1,
          fx: [{ cross: '—' }, { tag: ['page 88', 'MISS'], tone: 'bad' }] },
        { say: 'Either way the answer took one constant-time lookup, however many frames the pool has.', show: ['PAGE TABLE', 'O(1) hash lookup'], para: 1,
          fx: [{ pulse: 'PAGE TABLE', tone: 'good' }] },
      ],
      scene: { view: 'pagetable', note: 'page_id 42 → frame 3: one hash lookup decides hit or miss.' },
    },
    { // 3 — HOW IT WORKS
      chapter: 'technique', short: 'Hit vs miss',
      title: 'Two paths: served from RAM, or fetched from disk',
      body: [
        `A <span class="term">hit</span> is the happy path: the page table points at a frame, the engine reads it straight from RAM and returns — nanoseconds, no I/O.`,
        `A <span class="term">miss</span> is the long way round: find a free frame (or evict one to make room), issue a disk read to load the page into it, record it in the page table, <em>then</em> return. Every miss is a disk trip; the whole point of the pool is to make misses rare.`,
      ],
      callout: { kind: 'insight', text: 'Hit = RAM, done. Miss = evict, disk read, fill frame, record, then done. The hit rate is the headline number for the whole storage engine.' },
      aside: [
        { kind: 'practice', text: `Hit rate is the headline tuning metric: Postgres exposes it via <code>pg_statio_user_tables</code> (blks_hit vs _read), InnoDB via <code>Innodb_buffer_pool_read_requests</code> vs <code>_reads</code> in <code>SHOW STATUS</code>. Below ~99% on an OLTP box usually means the pool is too small.` },
        { kind: 'gotcha', text: `A high hit rate isn't automatically good — a full table scan can post a great ratio while trashing the cache for everyone else. Hit rate measures the pool, not whether your queries should be touching that many pages in the first place.` },
      ],
      metrics: { hitRate: 91, pages: 9, memory: 64, ioOps: 11 },
      beats: [
        { say: 'Hit: the page table points at a resident frame.', show: ['Query', 'frame resident', 'HIT · from RAM'], para: 0,
          fx: [{ fly: ['Query', 'frame resident'], kind: 'read', label: 'p42' }, { tag: ['frame resident', 'HIT'], tone: 'good' }] },
        { say: 'The engine reads it straight from RAM and returns. Nanoseconds, no I/O.', show: ['Query', 'frame resident'], para: 0,
          fx: [{ fly: ['frame resident', 'Query'], kind: 'read', label: 'p42' }, { tag: ['Query', '~100 ns'], tone: 'good' }] },
        { say: 'Miss: first find a free frame, or evict a page to make one.', show: ['Query', 'frame free', 'MISS · evict'], para: 1,
          fx: [{ fly: ['Query', 'frame free'], kind: 'bad', label: 'p88' }, { tag: ['frame free', 'MISS'], tone: 'bad' }] },
        { say: 'Then issue a disk read to load the page into that frame.', show: ['#disk', 'frame free', 'disk fetch'], para: 1,
          fx: [{ fly: ['#disk', 'frame free'], kind: 'read', label: 'p88', dur: 1800 }, { tag: ['#disk', '~10 ms'], tone: 'warn', below: true }] },
        { say: 'Record it in the page table, then return. Every miss is a disk trip, so the pool exists to make misses rare.', show: ['Query', 'frame free'], para: 1,
          fx: [{ fly: ['frame free', 'Query'], kind: 'read', label: 'p88' }, { tag: ['frame free', 'recorded'], tone: 'info' }] },
      ],
      scene: { view: 'hitmiss', note: 'A hit short-circuits in RAM; a miss pays for a full disk fetch.' },
    },
    { // 4 — TRADE-OFF
      chapter: 'tradeoff', short: 'Pin & dirty',
      title: 'Pinned and dirty frames can’t just vanish',
      body: [
        `Frames are not freely interchangeable. A frame is <span class="term">pinned</span> while someone is actively reading or writing its page — eviction is forbidden until the last user unpins it, or the page could be pulled out from under a live query.`,
        `A frame is <span class="term">dirty</span> once its page has been modified in RAM but not yet written back. Before a dirty frame can be reused, the pool must flush it to disk, or that change is lost. Pin says "not yet"; dirty says "write me first."`,
      ],
      callout: { kind: 'warn', text: 'Never evict a pinned frame — a live reader depends on it. Never discard a dirty frame — flush it to disk first, or you lose the write.' },
      aside: [
        { kind: 'practice', text: `Dirty pages aren't flushed only on eviction — a background flusher (InnoDB's page cleaner, Postgres's background writer and checkpointer) writes them out steadily, so a miss rarely waits on a flush first. The rate is tuned with <code>innodb_io_capacity</code>.` },
        { kind: 'gotcha', text: `Flushing every dirty page at a checkpoint would stall the disk, so engines spread it out — but too many dirty pages (<code>innodb_max_dirty_pages_pct</code>, default 90%) forces aggressive flushing and a latency spike. The dirty-page budget is a real knob, not an internal detail.` },
      ],
      changes: ['+ pin count per frame', '+ dirty bit per frame', '~ dirty frames flush before reuse'],
      metrics: { hitRate: 93, pages: 9, memory: 64, ioOps: 13 },
      beats: [
        { say: 'A query is reading the page in this frame, so the frame is pinned.', show: ['#f1', 'PINNED · in use'], para: 0,
          fx: [{ lock: '#f1', label: 'pin 1' }] },
        { say: 'If the pool needs a frame now, this one is off-limits until its last user unpins it.', show: ['#f1', 'PINNED · in use'], para: 0,
          fx: [{ cross: '#f1' }, { tag: ['#f1', 'not yet'], tone: 'warn' }] },
        { say: 'This frame’s page was modified in RAM but not yet written back: it is dirty.', show: ['#f4', 'DIRTY · modified'], para: 1,
          fx: [{ pulse: '#f4', tone: 'warn' }, { tag: ['#f4', 'RAM ≠ disk'], tone: 'warn' }] },
        { say: 'Before its frame can be reused, the pool flushes the dirty page to disk.', show: ['#f4', '#disk', 'write dirty page back'], para: 1,
          fx: [{ fly: ['#f4', '#disk'], kind: 'flush', label: 'write back' }] },
        { say: 'Now the disk copy matches and the frame is clean and safe to reuse. Pin says “not yet”; dirty says “write me first”.', show: ['#f4', '#disk'], para: 1,
          fx: [{ tag: ['#f4', 'clean'], tone: 'good' }, { pulse: '#f4', tone: 'good' }] },
      ],
      scene: { view: 'dirty', note: 'One frame pinned (in use), one dirty (must flush before reuse).' },
    },
    { // 5 — IN NUMBERS
      chapter: 'numbers', short: 'In numbers',
      title: 'What the hit rate is worth',
      body: [
        `Every read pays the RAM access; a miss also pays a disk read. So the average read costs <code>RAM + (1 − hit rate) × disk</code>. Because a disk read is a thousand to a hundred thousand times a RAM read, that second term is almost always the whole story.`,
        `Push the hit rate from 99% to 99.9% and watch the average fall about tenfold: you removed nine misses in every ten. Then switch to the spinning disk, where every remaining miss costs 100× more again.`,
      ],
      callout: { kind: 'insight', text: 'Think in misses, not hits: going from 99% to 99.9% cuts the misses, and with them the average read, about tenfold. That is why the last fraction of a percent is worth so much RAM.' },
      calc: {
        title: 'Hit rate → average cost of a page read',
        intro: `Typical figures: a page in RAM takes about <b>100&nbsp;ns</b>, a page read from an SSD about <b>100&nbsp;µs</b>, from a spinning disk about <b>10&nbsp;ms</b>.`,
        inputs: [
          { id: 'hit', label: 'Buffer-pool hit rate', min: 80, max: 100, step: 0.1, value: 99, fmt: v => `${fmt.dec(v, 1)}%` },
          { id: 'dev', label: 'Misses go to', value: 'ssd', options: [
            { label: 'SSD · 100 µs', value: 'ssd' }, { label: 'Spinning disk · 10 ms', value: 'hdd' } ] },
        ],
        outputs: [
          { label: 'Average page read', value: v => avgMs(v.hit, DISK[v.dev].ms), fmt: fmt.time,
            tone: v => avgMs(v.hit, DISK[v.dev].ms) / RAM_MS < 3 ? 'good' : avgMs(v.hit, DISK[v.dev].ms) / RAM_MS < 100 ? 'warn' : 'bad' },
          { label: 'Slower than pure RAM', value: v => avgMs(v.hit, DISK[v.dev].ms) / RAM_MS, fmt: n => `${fmt.dec(n, n < 10 ? 1 : 0)}×` },
          { label: 'Time spent on misses', value: v => (1 - v.hit / 100) * DISK[v.dev].ms / avgMs(v.hit, DISK[v.dev].ms), fmt: n => fmt.pct(n), hint: 'share of all read time' },
          { label: 'Disk reads per 1,000 page reads', value: v => (100 - v.hit) * 10, fmt: n => fmt.dec(n, 1) },
        ],
        bars: {
          title: 'Average page read at different hit rates',
          log: true, fmt: fmt.time,
          items: v => [
            { label: `Your pool · ${fmt.dec(v.hit, 1)}%`, value: avgMs(v.hit, DISK[v.dev].ms), tone: 'warn' },
            { label: 'Every read a hit', value: RAM_MS, tone: 'good' },
            { label: '99.9% hits', value: avgMs(99.9, DISK[v.dev].ms), tone: 'good' },
            { label: '99% hits', value: avgMs(99, DISK[v.dev].ms) },
            { label: '90% hits', value: avgMs(90, DISK[v.dev].ms), tone: 'bad' },
            { label: 'Every read a miss', value: RAM_MS + DISK[v.dev].ms, tone: 'bad' },
          ],
        },
        note: v => {
          const d = DISK[v.dev], a = avgMs(v.hit, d.ms), share = (1 - v.hit / 100) * d.ms / a;
          return v.hit >= 100
            ? `With every read a hit the pool runs at RAM speed, <b>${fmt.time(a)}</b> a read. Any miss at all changes that.`
            : `At <b>${fmt.dec(v.hit, 1)}%</b> hits with misses going to the ${d.name}, an average read costs <b>${fmt.time(a)}</b>, <b>${fmt.dec(a / RAM_MS, a / RAM_MS < 10 ? 1 : 0)}×</b> a RAM read, and <b>${fmt.pct(share)}</b> of that time is the ${fmt.dec(100 - v.hit, 1)}% of reads that missed.`;
        },
      },
      beats: [
        { say: 'A hit costs one RAM read: about 100 nanoseconds.', show: ['Query', 'frame resident', 'HIT · from RAM'], para: 0,
          fx: [{ fly: ['frame resident', 'Query'], kind: 'read', label: 'p42' }, { tag: ['Query', '~100 ns'], tone: 'good' }] },
        { say: 'A miss adds a disk read on top: a thousand times longer on an SSD, a hundred thousand on a spinning disk.', show: ['#disk', 'frame free', 'MISS · evict + disk read'], para: 0,
          fx: [{ fly: ['#disk', 'frame free'], kind: 'read', label: 'p88', dur: 1800 }, { tag: ['#disk', '100 µs – 10 ms'], tone: 'warn', below: true }] },
        { say: 'Average = RAM + miss rate × disk. Even one miss in a hundred dominates that sum.', show: ['HIT · from RAM', 'MISS · evict + disk read'], para: 1,
          fx: [{ pulse: 'MISS · evict + disk read', tone: 'bad' }] },
      ],
      metrics: { hitRate: 93, pages: 9, memory: 64, ioOps: 13 },
      scene: { view: 'hitmiss', note: 'Every read pays for RAM; only a miss pays for the disk, and that is where the time goes.' },
    },
    { // 6 — MISCONCEPTION
      chapter: 'myth', short: 'Misconception',
      title: '“A 99% hit rate means RAM speed”',
      myth: {
        wrong: 'If 99% of reads are served from the buffer pool, the database runs at memory speed.',
        right: 'With misses going to disk, the 1% that miss set the average: at 99% hits on a spinning disk an average read costs about 100 µs, a thousand times a RAM read.',
        why: 'A miss costs 1,000× (SSD) to 100,000× (spinning disk) a hit, so the miss rate multiplied by the disk latency outweighs everything else. The hit rate looks almost perfect while the misses take nearly all the time.',
      },
      body: [
        `A hit rate of 99% sounds like a cache that has basically won. But averages are weighted by time, not by count, and a single miss to a spinning disk takes as long as a hundred thousand hits.`,
        `So 99% hits means about 100&nbsp;µs per read on average, and 99.9% means about 10&nbsp;µs. Each extra "9" is a tenfold win. That is why tuning guides chase the last fraction of a percent, and why a pool that is slightly too small hurts far more than its hit rate suggests.`,
      ],
      callout: { kind: 'warn', text: 'Judge a buffer pool by its miss rate times the disk latency, not by how close the hit rate looks to 100%.' },
      beats: [
        { say: 'The myth: with a hit rate this high, reads run at RAM speed.', show: ['hit rate 96%', 'RAM speed', 'BUFFER POOL'], para: 0,
          fx: [{ pulse: 'hit rate 96%', tone: 'good' }, { cross: 'RAM speed' }] },
        { say: 'But every miss still pays a full disk read: about 10 ms on a spinning disk, 100,000 RAM reads.', show: ['#disk', '#f7', 'miss → disk'], para: 1,
          fx: [{ fly: ['#disk', '#f7'], kind: 'read', label: 'miss', dur: 1800 }, { tag: ['#disk', '~10 ms'], tone: 'bad', below: true }] },
        { say: '4 misses in 100 × 10 ms = 400 µs per read on average: about 4,000 RAM reads, nearly all of it misses.', show: ['hit rate 96%', '#disk', 'miss → disk'], para: 1,
          fx: [{ pulse: '#disk', tone: 'bad' }, { tag: ['hit rate 96%', '≈ 400 µs / read'], tone: 'bad' }] },
      ],
      metrics: { hitRate: 93, pages: 9, memory: 64, ioOps: 13 },
      scene: { view: 'recap', note: 'A high hit rate still leaves the misses in charge of the average.' },
    },
    { // 7 — RECAP
      chapter: 'recap', short: 'Recap',
      title: 'Most reads never reach the disk',
      body: [
        `The buffer pool is the storage engine's working memory: fixed frames caching disk pages, a page table that locates any cached page in O(1), and per-frame pin counts and dirty bits that keep eviction safe.`,
        `Together they turn a 100,000× penalty into a rounding error — when the hit rate is high, the disk barely moves. How the pool chooses <em>which</em> frame to evict when it runs out is the next lesson: buffer pool replacement.`,
      ],
      callout: { kind: 'insight', text: 'Frames · page table · pin & dirty. Hits are served from RAM; every miss pays a disk read, and even a few misses dominate the average.' },
      aside: [
        { kind: 'practice', text: `This frames + page-table + pin/dirty design is in InnoDB, PostgreSQL, Oracle, SQL Server and RocksDB's block cache — the canonical "database caching" interview topic, and the direct reason the first thing to check on a slow database is its buffer-pool hit rate.` },
        { kind: 'tryit', text: `In MySQL, <code>SHOW ENGINE INNODB STATUS</code>'s BUFFER POOL section shows frames, dirty pages, hit rate and pending reads live; in Postgres, the <code>pg_buffercache</code> extension lists every page currently resident, by relation.` },
      ],
      metrics: { hitRate: 96, pages: 9, memory: 64, ioOps: 13 },
      beats: [
        { say: 'Fixed frames in RAM, each caching one disk page.', show: ['BUFFER POOL', '#f0', '#f1', '#f2', '#f3', '#f4', '#f5', '#f6', '#f7'], para: 0,
          fx: [{ sweep: ['#f0', '#f1', '#f2', '#f3', '#f4', '#f5', '#f6', '#f7'], each: 140 }] },
        { say: 'A page table finds any cached page in O(1); pin counts and dirty bits keep eviction safe.', show: ['BUFFER POOL', 'page table · pin counts'], para: 0,
          fx: [{ pulse: 'BUFFER POOL' }] },
        { say: 'With a 96% hit rate almost every read is a RAM hit, but the 4% that miss each pay a full disk read.', show: ['hit rate 96%', 'RAM speed', 'BUFFER POOL'], para: 1,
          fx: [{ pulse: ['hit rate 96%', 'RAM speed'], tone: 'good' }] },
        { say: 'Only the rare miss falls through to disk.', show: ['#disk', '#f7', 'miss → disk', 'disk barely moves'], para: 1,
          fx: [{ fly: ['#disk', '#f7'], kind: 'read', label: 'miss' }] },
        { say: 'When the pool is full, which frame should a miss evict? That is the next lesson.', show: ['BUFFER POOL', '#f7'], para: 1,
          fx: [{ tag: ['#f7', 'evict whom?'], tone: 'warn', below: true }] },
      ],
      scene: { view: 'recap', note: 'Frames, page table, safety bits — the disk barely moves.' },
    },
  ],
};
