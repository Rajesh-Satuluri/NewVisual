/* content/buffer-pool.js — the "Buffer Pool" lesson, as DATA.
   Same shape as content/dbms.js: each step is { chapter, short, title, body[],
   callout, changes?, metrics, scene }. `scene` is a view-snapshot consumed by
   db/buffer-pool-scene.js. Rendered through the shared course shell. */

export const bufferPoolLesson = {
  id: 'buffer-pool',
  title: 'Buffer Pool',
  group: 'Storage Engine',
  summary: 'The in-RAM cache of disk pages that sits between the storage engine and the disk — the single reason a database can answer most reads without ever touching a platter.',
  minutes: 9,
  level: 'intermediate',
  metrics: ['hitRate', 'pages', 'memory', 'ioOps'],
  legend: ['read', 'write'],
  goals: [
    { text: 'Why a disk read is a catastrophe next to a RAM read', step: 0 },
    { text: 'The buffer pool: fixed RAM frames holding copies of disk pages', step: 1 },
    { text: 'The page table that finds a cached page in O(1)', step: 2 },
    { text: 'Cache hit vs miss — the two paths a read can take', step: 3 },
    { text: 'Pinned and dirty frames: what must not be evicted yet', step: 4 },
  ],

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
      scene: { view: 'dirty', note: 'One frame pinned (in use), one dirty (must flush before reuse).' },
    },
    { // 5 — RECAP
      chapter: 'recap', short: 'Recap',
      title: 'Most reads never reach the disk',
      body: [
        `The buffer pool is the storage engine's working memory: fixed frames caching disk pages, a page table that locates any cached page in O(1), and per-frame pin counts and dirty bits that keep eviction safe.`,
        `Together they turn a 100,000× penalty into a rounding error — when the hit rate is high, the disk barely moves. How the pool chooses <em>which</em> frame to evict when it runs out is the next lesson: buffer pool replacement.`,
      ],
      callout: { kind: 'insight', text: 'Frames · page table · pin & dirty. A high hit rate means the database runs at RAM speed and only falls to disk on a miss.' },
      aside: [
        { kind: 'practice', text: `This frames + page-table + pin/dirty design is in InnoDB, PostgreSQL, Oracle, SQL Server and RocksDB's block cache — the canonical "database caching" interview topic, and the direct reason the first thing to check on a slow database is its buffer-pool hit rate.` },
        { kind: 'tryit', text: `In MySQL, <code>SHOW ENGINE INNODB STATUS</code>'s BUFFER POOL section shows frames, dirty pages, hit rate and pending reads live; in Postgres, the <code>pg_buffercache</code> extension lists every page currently resident, by relation.` },
      ],
      metrics: { hitRate: 96, pages: 9, memory: 64, ioOps: 13 },
      scene: { view: 'recap', note: 'Frames, page table, safety bits — the disk barely moves.' },
    },
  ],
};
