/* content/hash-join.js — the "Join Algorithms / Hash Join" lesson, as DATA.
   Same shape as content/dbms.js: each step is { chapter, short, title, body[],
   callout, changes?, metrics, scene }. `scene` is a view-snapshot consumed by
   db/hash-join-scene.js. Rendered through the shared course shell. */

import { fmt } from '../db/learn-cards.js';

/* Shared page-I/O cost model: identical in hash-join.js, sort-merge-join.js and
   nested-loop-join.js, so the three lessons' calculators always agree.
   Pages are 8 KB; r and s are table sizes in pages, b is memory in pages (b ≥ 3).
   The smaller table is always the outer / build side. Costs count page reads and
   writes and ignore writing the final result (the same for every algorithm). */
const JOIN_IO = {
  /* page-at-a-time nested loop: one full scan of the inner per outer page */
  pageNL: (r, s) => { const m = Math.min(r, s); return m + m * Math.max(r, s); },
  /* block nested loop: b − 2 outer pages per block, one inner scan per block */
  blockNL: (r, s, b) => { const m = Math.min(r, s); return m + Math.ceil(m / (b - 2)) * Math.max(r, s); },
  /* grace hash: partition (b − 1 ways) until each build partition fits in b − 2 pages */
  hashPasses: (r, s, b) => { let m = Math.min(r, s), p = 0; while (m > b - 2) { m = Math.ceil(m / (b - 1)); p++; } return p; },
  hash: (r, s, b) => (2 * JOIN_IO.hashPasses(r, s, b) + 1) * (r + s),
  /* external merge sort: pass 0 writes runs of b pages, each later pass merges b − 1 runs */
  sortPasses: (n, b) => { let runs = Math.ceil(n / b), p = 1; while (runs > 1) { runs = Math.ceil(runs / (b - 1)); p++; } return p; },
  sort: (n, b) => 2 * n * JOIN_IO.sortPasses(n, b),
  /* sorted: 'none' | 'orders' (s is already in key order) | 'both' */
  sortMerge: (r, s, b, sorted = 'none') =>
    (sorted === 'both' ? 0 : JOIN_IO.sort(r, b)) + (sorted === 'none' ? JOIN_IO.sort(s, b) : 0) + r + s,
};
const ioFmt = n => fmt.big(n);
const pagesBytes = p => fmt.bytes(p * 8 * 1024);
/* the cheapest of the three plans, for the live sentence */
const cheapest = (r, s, b, sorted = 'none') => [
  { name: 'block nested loop', io: JOIN_IO.blockNL(r, s, b) },
  { name: 'hash join', io: JOIN_IO.hash(r, s, b) },
  { name: 'sort-merge join', io: JOIN_IO.sortMerge(r, s, b, sorted) },
].reduce((a, c) => (c.io < a.io ? c : a));

export const hashJoinLesson = {
  id: 'hash-join',
  title: 'Join Algorithms',
  group: 'Query Engine',
  summary: 'The hash join — build a hash table on the smaller input, then probe it with the larger — the fastest way to join two big, unsorted tables on an equality.',
  minutes: 12,
  level: 'intermediate',
  metrics: ['rows', 'memory', 'latency'],
  legend: ['read', 'write'],
  goals: [
    { text: 'A join runs in two phases: build, then probe', step: 0 },
    { text: 'The build phase hashes the smaller input into buckets', step: 1 },
    { text: 'The probe phase looks each row up in O(1)', step: 2 },
    { text: 'The hash table must fit in memory — or it spills', step: 3 },
    { text: 'When a hash join wins, and when it cannot be used', step: 4 },
    { text: 'Count the page I/O: hash vs. nested loop vs. sort-merge', step: 5 },
  ],

  check: {
    q: `Postgres plans a Hash Join of users (2 GB) and orders (40 GB) on users.id = orders.user_id, but work_mem is only 64 MB. What does the join do?`,
    answer: 1,
    options: [
      { text: 'Fails with an out-of-memory error', why: 'Hash joins are built for this case: when the build side exceeds work_mem they split the work into batches on disk instead of failing.' },
      { text: 'Splits both sides into hash partitions on disk', why: 'Right. A key always hashes to the same partition number on both sides, so each users partition only has to meet its orders partition. The price is writing and re-reading both inputs once: about 3 × (R + S) page I/Os.' },
      { text: 'Builds on orders instead, since probes are streamed', why: 'Swapping makes it worse: the build side is the one that has to fit in memory, and orders is 20 × bigger. The smaller input always builds.' },
      { text: 'Builds the whole table and lets the OS page it out', why: 'Engines cap each hash table at work_mem precisely to avoid random paging; they spill in organised batches that are written and read sequentially.' },
    ],
  },

  steps: [
    { // 0 — IDEA
      chapter: 'technique', short: 'Build & probe',
      title: 'Two phases: build, then probe',
      body: [
        `A <span class="term">hash join</span> answers <code>users ⋈ orders ON users.id = orders.user_id</code> by splitting the work in two. First it <b>builds</b> a hash table from one input; then it <b>probes</b> that table with the other, one row at a time.`,
        `The trick is that a hash table turns "does a matching row exist?" from a scan into a single <span class="term">O(1)</span> lookup. Do that once per probe row and the whole join finishes in roughly one pass over each side.`,
      ],
      callout: { kind: 'insight', text: 'Build a hash table on the small side, probe it with the big side. Two passes total — that is the entire algorithm.' },
      aside: [
        { kind: 'practice', text: `In PostgreSQL an <code>EXPLAIN</code> plan shows this as a <code>Hash Join</code> node sitting over a separate <code>Hash</code> node — the <code>Hash</code> node is the build side, and the relation beneath it is the one the planner judged smaller.` },
        { kind: 'gotcha', text: `MySQL had no hash join at all until version <b>8.0.18</b> (2019); before that an equi-join with no usable index degraded to a block nested-loop, which is why older MySQL plans look so different from Postgres for the same query.` },
      ],
      metrics: { rows: 0, memory: 0, latency: 0 },
      beats: [
        { say: 'Join users to orders on users.id = orders.user_id. The smaller input, users, will build; orders will probe.', show: ['#u1', '#u2', '#u3', '#u4', '#o1', '#o2', '#o3', '#o4', '#o5'], para: 0,
          fx: [{ tag: ['#u1', 'build side'], tone: 'info' }, { tag: ['#o1', 'probe side'], tone: 'info' }] },
        { say: 'Phase 1, build: read every users row once and drop it into the bucket its id hashes to.', show: ['#u1', '#u2', '#u3', '#u4', '#e1', '#e2', '#e3', '#e4', '#b0', '#b1', '#b2', 'h(id)'], para: 0,
          fx: [{ sweep: ['#u1', '#u2', '#u3', '#u4'] }, { fly: ['#u1', '#e1'], kind: 'write', label: 'id 1' }] },
        { say: 'The whole small side now sits in memory, organised by join key.', show: ['#e1', '#e2', '#e3', '#e4', '#b0', '#b1', '#b2', 'hash table · in memory'], para: 0,
          fx: [{ pulse: ['#b0', '#b1', '#b2'] }] },
        { say: 'Phase 2, probe: o2 wants user 4. Hash 4, go straight to bucket b1, find id 4. One lookup, no scan.', show: ['#o2', '#b1', '#e1', '#e4'], para: 1,
          fx: [{ fly: ['#o2', '#b1'], kind: 'read', label: 'h(4) = 1' }, { tag: ['#e4', 'match'], tone: 'good' }] },
        { say: 'Each match is emitted as it is found. One pass over each side and the join is done.', show: ['#j0', '#j1', '#j2', '#j3', 'joined rows'], para: 1,
          fx: [{ fly: ['#e4', '#j1'], kind: 'flush' }, { grow: ['#j0', '#j1', '#j2', '#j3'] }] },
      ],
      scene: { view: 'phases', note: 'One side builds the table; the other probes it.' },
    },
    { // 1 — BUILD
      chapter: 'technique', short: 'Build phase',
      title: 'Build a hash table on the small side',
      body: [
        `The planner picks the <b>smaller</b> relation as the <span class="term">build</span> side — here <code>users</code>. It reads every build row and hashes it by the join key (<code>users.id</code>) into a bucket.`,
        `Rows that hash to the same bucket chain together. When the build finishes, the entire small relation lives in memory, indexed by join key and ready to answer lookups.`,
      ],
      callout: { kind: 'tip', text: 'Hash the join key → drop the row in that bucket. Collisions just chain within a bucket; the lookup is still near-constant.' },
      aside: [
        { kind: 'practice', text: `Postgres sizes the build hash table against <code>work_mem</code> — the per-operation memory budget, not a global pool. A plan with many hash joins can allocate several multiples of <code>work_mem</code> at once, so raising it globally is riskier than it looks.` },
        { kind: 'gotcha', text: `The planner picks the build side from its <em>row-count estimate</em>, not the true size. A stale estimate (run <code>ANALYZE</code>) can put the larger relation on the build side and blow the memory budget.` },
      ],
      changes: ['+ read the build (small) relation', '+ hash each row by join key', '+ hash table in memory'],
      metrics: { rows: 10000, memory: 4, latency: 30 },
      beats: [
        { say: 'The planner puts the smaller input, users, on the build side and reads it row by row.', show: ['#u1', '#u2', '#u3', '#u4', 'users · build'], para: 0,
          fx: [{ sweep: ['#u1', '#u2', '#u3', '#u4'] }, { tag: ['#u1', 'smaller → build'], tone: 'info' }] },
        { say: 'id 1 hashes to 1 mod 3 = 1, so the row goes into bucket b1.', show: ['#u1', '#b1', '#e1', 'h(id)'], para: 0,
          fx: [{ fly: ['#u1', '#e1'], kind: 'write', label: 'h = 1' }, { grow: '#e1' }] },
        { say: 'id 2 hashes to b2 and id 3 to b0. Each row lands in exactly one bucket.', show: ['#u2', '#u3', '#b2', '#b0', '#e2', '#e3'], para: 0,
          fx: [{ fly: ['#u2', '#e2'], kind: 'write', label: 'h = 2' }, { fly: ['#u3', '#e3'], kind: 'write', label: 'h = 0' }, { grow: ['#e2', '#e3'] }] },
        { say: 'id 4 also hashes to 1. Bucket b1 already holds id 1, so 4 is chained behind it.', show: ['#u4', '#b1', '#e1', '#e4'], para: 1,
          fx: [{ fly: ['#u4', '#e4'], kind: 'write', label: 'h = 1' }, { grow: '#e4' }, { tag: ['#e4', 'chained'], tone: 'warn' }] },
        { say: 'Build done: all of users is in memory, indexed by id, ready to answer lookups.', show: ['#b0', '#b1', '#b2', '#e1', '#e2', '#e3', '#e4', 'hash table · in memory', 'build: every'], para: 1,
          fx: [{ pulse: ['#b0', '#b1', '#b2'], tone: 'good' }] },
      ],
      scene: { view: 'build', note: 'Each users row is hashed into a bucket.' },
    },
    { // 2 — PROBE
      chapter: 'technique', short: 'Probe phase',
      title: 'Probe it with the big side',
      body: [
        `Now the engine streams the <b>larger</b> relation — <code>orders</code> — straight through. Each order row is hashed by <code>orders.user_id</code> and the matching bucket is checked in <span class="term">O(1)</span>.`,
        `A hit emits the joined row immediately; a miss is dropped. The big side never has to be stored — it flows through once and is gone, which is why hash join scales to inputs far larger than memory on the probe side.`,
      ],
      callout: { kind: 'insight', text: 'Probe rows stream through once. Build side is in RAM; probe side is unbounded. Matches are emitted on the fly.' },
      aside: [
        { kind: 'practice', text: `Because the probe side streams and never blocks, a hash join can begin emitting rows as soon as the build completes — but <em>not before</em>. The build is a pipeline breaker: the first result waits for the entire small side to be hashed.` },
        { kind: 'tryit', text: `Run <code>EXPLAIN (ANALYZE, BUFFERS) SELECT ...</code> on a hash-joined query and read the <code>Hash Join</code> node's actual rows against its estimate — a large gap there is the usual root cause of a join plan gone wrong.` },
      ],
      changes: ['+ stream the probe (big) relation', '~ hash + lookup each row', '+ emit matches immediately'],
      metrics: { rows: 142000, memory: 4, latency: 90 },
      beats: [
        { say: 'Now stream orders, the big side. o1 wants user 2: h(2) = 2, so only bucket b2 is checked.', show: ['#o1', '#b2', '#e2'], para: 0,
          fx: [{ fly: ['#o1', '#b2'], kind: 'read', label: 'h(2) = 2' }] },
        { say: 'b2 holds id 2: a match. The joined row 2 · o1 is emitted immediately.', show: ['#e2', '#j0'], para: 1,
          fx: [{ pulse: '#e2', tone: 'good' }, { fly: ['#e2', '#j0'], kind: 'flush' }, { grow: '#j0' }] },
        { say: 'o2 wants user 4: bucket b1. Walk its short chain, 1 then 4, and emit 4 · o2.', show: ['#o2', '#b1', '#e1', '#e4', '#j1'], para: 0,
          fx: [{ fly: ['#o2', '#b1'], kind: 'read', label: 'h(4) = 1' }, { sweep: ['#e1', '#e4'], each: 500 }, { grow: '#j1' }] },
        { say: 'o3 wants user 5: h(5) = 2, but b2 holds only id 2. A miss, so the row is dropped.', show: ['#o3', '#b2', '#e2'], para: 1,
          fx: [{ fly: ['#o3', '#b2'], kind: 'bad', label: 'h(5) = 2' }, { tag: ['#o3', 'MISS'], tone: 'bad' }, { cross: '#o3' }] },
        { say: 'o4 and o5 hit b1 and b2 the same way. Each order is read once and never stored.', show: ['#o4', '#o5', '#e1', '#e2', '#j2', '#j3', 'probe rows stream'], para: 1,
          fx: [{ fly: ['#o4', '#e1'], kind: 'read' }, { fly: ['#o5', '#e2'], kind: 'read' }, { grow: ['#j2', '#j3'] }] },
      ],
      scene: { view: 'probe', note: 'Each orders row looks up its bucket in O(1).' },
    },
    { // 3 — MEMORY
      chapter: 'tradeoff', short: 'Memory',
      title: 'The hash table has to fit in RAM',
      body: [
        `The whole speed story assumes the build side's hash table <em>fits in memory</em>. If the small relation is still too big, the table overflows.`,
        `The fix is <span class="term">grace hash join</span>: partition both inputs by hash into buckets small enough to fit, spilling partitions to disk, then join each partition in memory one at a time. It costs extra I/O but never blows up RAM.`,
      ],
      callout: { kind: 'warn', text: 'Too many build rows → the hash table spills to disk (grace hash join). Correct, but you pay for the extra reads and writes.' },
      aside: [
        { kind: 'practice', text: `In Postgres a spilling hash join shows up in <code>EXPLAIN ANALYZE</code> as extra <em>batches</em> (<code>Batches: 4</code> rather than <code>1</code>) plus a non-zero <code>Disk Usage</code> line — the tell-tale that <code>work_mem</code> was too small for this join.` },
        { kind: 'gotcha', text: `A badly under-estimated build side can trigger <em>hash table resizing</em> mid-build, multiplying batches at runtime. The fix is rarely more <code>work_mem</code> — it is fresh statistics so the planner picks the genuinely smaller side.` },
      ],
      changes: ['~ build side exceeds memory', '+ partition & spill to disk', '~ join partition-by-partition'],
      metrics: { rows: 142000, memory: 512, latency: 160 },
      beats: [
        { say: 'If users is too big for work_mem, its hash table cannot fit in RAM.', show: ['#ht', 'RAM · work_mem', '#u1', '#u2', '#u3', '#u4'], para: 0,
          fx: [{ pulse: '#ht', tone: 'bad' }, { tag: ['#ht', 'over budget'], tone: 'bad' }] },
        { say: 'Grace hash join: first split users by h(id) into partitions on disk.', show: ['#u1', '#u2', '#u3', '#u4', '#up0', '#up1', '#up2', 'disk · partitions'], para: 1,
          fx: [{ fly: ['#u3', '#up0'], kind: 'write' }, { fly: ['#u1', '#up1'], kind: 'write' }, { fly: ['#u4', '#up1'], kind: 'write' }, { fly: ['#u2', '#up2'], kind: 'write' }] },
        { say: 'Split orders with the same hash, so matching rows always land in partitions with the same number.', show: ['#o1', '#o2', '#o3', '#o4', '#o5', '#op0', '#op1', '#op2'], para: 1,
          fx: [{ fly: ['#o2', '#op1'], kind: 'write' }, { fly: ['#o4', '#op1'], kind: 'write' }, { fly: ['#o1', '#op2'], kind: 'write' }, { fly: ['#o3', '#op2'], kind: 'write' }, { fly: ['#o5', '#op2'], kind: 'write' }] },
        { say: 'Join one pair at a time: build a small table from U·p1, then probe it with O·p1.', show: ['#up1', '#op1', '#ht'], para: 1,
          fx: [{ fly: ['#up1', '#ht'], kind: 'read' }, { fly: ['#op1', '#ht'], kind: 'read', dur: 1400 }, { tag: ['#ht', 'fits'], tone: 'good' }] },
        { say: 'Then p0, then p2. RAM never overflows, but every row was written to disk and read back once more.', show: ['#up0', '#op0', '#up2', '#op2', '#ht', 'partition & spill'], para: 1,
          fx: [{ sweep: ['#up0', '#op0', '#up2', '#op2'], each: 450 }, { tag: ['#op2', 'extra I/O'], tone: 'warn', below: true }] },
      ],
      scene: { view: 'memory', note: 'When the table overflows RAM, partitions spill to disk.' },
    },
    { // 4 — WHEN
      chapter: 'tradeoff', short: 'When it wins',
      title: 'Best for big, unsorted equi-joins',
      body: [
        `Hash join is the workhorse for large tables joined on an <b>equality</b>: no sorting, no indexes, just two near-linear passes. It crushes nested-loop join once both inputs are big.`,
        `Its one hard limit: hashing only answers <code>=</code>. A <span class="term">range join</span> like <code>a.x &lt; b.y</code> has no single bucket to probe, so the optimizer falls back to a sort-merge or nested-loop plan instead.`,
      ],
      callout: { kind: 'tip', text: 'Equi-join on big unsorted inputs → hash join. Range or inequality join → it cannot help; use sort-merge or nested loop.' },
      aside: [
        { kind: 'practice', text: `Hash join also produces output in no particular order. If the query has an <code>ORDER BY</code> on the join key, the optimizer may still choose sort-merge so the sort does double duty rather than sorting the hash output afterward.` },
        { kind: 'gotcha', text: `A composite predicate like <code>a.id = b.id AND a.ts &lt; b.ts</code> can still hash on the equality part and filter the inequality during probe — but a join with <em>only</em> an inequality has no hashable key and the plan falls back entirely.` },
      ],
      metrics: { rows: 142000, memory: 4, latency: 90 },
      beats: [
        { say: 'Hash join is the workhorse for big equality joins: no sort, no index, two near-linear passes.', show: ['ON users.id', 'big, unsorted'], para: 0,
          fx: [{ pulse: 'big, unsorted', tone: 'good' }] },
        { say: 'An equality names one key. o2 wants user 4, and h(4) points at exactly one bucket.', show: ['#qe', '#eb1', 'ON users.id'], para: 1,
          fx: [{ fly: ['#qe', '#eb1'], kind: 'read', label: 'h(4) = 1' }, { tag: ['#eb1', '1 lookup'], tone: 'good', below: true }] },
        { say: 'A range asks for every a.x below 7. Those values hash all over, so no single bucket holds the answer.', show: ['#qr', '#rb0', '#rb1', '#rb2', 'ON a.x'], para: 1,
          fx: [{ sweep: ['#rb0', '#rb1', '#rb2'], each: 400 }, { tag: ['#qr', 'which bucket?'], tone: 'warn' }] },
        { say: 'Hashing cannot answer < or >, so the optimizer falls back to sort-merge or nested loop.', show: ['#qr', 'fall back'], para: 1,
          fx: [{ cross: '#qr' }, { pulse: 'fall back' }] },
      ],
      scene: { view: 'when', note: 'Great for equi-joins; useless for range joins.' },
    },
    { // 5 — IN NUMBERS
      chapter: 'numbers', short: 'In numbers',
      title: 'Counting the page I/O',
      body: [
        `Joins on big tables are priced in <b>page I/Os</b>. If the build side fits in memory, a hash join reads each table once: <b>R&nbsp;+&nbsp;S</b>. If it does not, grace hash join first partitions both tables to disk (read and write every page: 2(R&nbsp;+&nbsp;S)), then reads each partition pair back to join it: <b>3(R&nbsp;+&nbsp;S)</b> in total. One partitioning pass is enough while the build side is under about B² pages.`,
        `The calculator prices the same join three ways. Shrink memory and block nested loop explodes while hash join barely moves; grow memory until users fits and the two tie. The interesting zone is in between, where users is a little larger than memory and block nested loop can still win.`,
      ],
      callout: { kind: 'insight', text: 'Hash join costs 3(R + S) almost regardless of memory, so it is the safe choice for big tables. It is not automatically the cheapest one.' },
      calc: {
        title: 'users ⋈ orders: page I/O by join algorithm',
        intro: `Pages are <b>8&nbsp;KB</b>; B is the join's memory in pages (512 pages = 4&nbsp;MB). Grace hash join without the hybrid trick; sort runs are written out and read back by the merge. The same model is used in the nested-loop and sort-merge lessons.`,
        inputs: [
          { id: 'r', label: 'users (R), pages', min: 10, max: 1000000, value: 1000, log: true, step: 1 },
          { id: 's', label: 'orders (S), pages', min: 10, max: 1000000, value: 10000, log: true, step: 1 },
          { id: 'b', label: 'Memory (B), pages', min: 3, max: 100000, value: 512, log: true, step: 1 },
        ],
        outputs: [
          { label: 'Hash join', value: v => JOIN_IO.hash(v.r, v.s, v.b), fmt: ioFmt,
            tone: v => (cheapest(v.r, v.s, v.b).io >= JOIN_IO.hash(v.r, v.s, v.b) ? 'good' : 'warn'), hint: 'page reads + writes' },
          { label: 'Partitioning passes', value: v => JOIN_IO.hashPasses(v.r, v.s, v.b), fmt: fmt.int,
            hint: 'each one writes and re-reads R + S' },
          { label: 'Block nested loop', value: v => JOIN_IO.blockNL(v.r, v.s, v.b), fmt: ioFmt },
          { label: 'Sort-merge join', value: v => JOIN_IO.sortMerge(v.r, v.s, v.b), fmt: ioFmt },
        ],
        bars: {
          title: 'Page I/Os for each algorithm',
          log: true, fmt: ioFmt,
          items: v => [
            { label: 'Hash join', value: JOIN_IO.hash(v.r, v.s, v.b), tone: 'good' },
            { label: 'Block nested loop', value: JOIN_IO.blockNL(v.r, v.s, v.b), tone: 'warn' },
            { label: 'Sort-merge join', value: JOIN_IO.sortMerge(v.r, v.s, v.b), tone: 'warn' },
          ],
        },
        note: v => {
          const m = Math.min(v.r, v.s), p = JOIN_IO.hashPasses(v.r, v.s, v.b), h = JOIN_IO.hash(v.r, v.s, v.b);
          const head = p === 0
            ? `The build side (${fmt.int(m)} pages) fits in memory, so the hash join reads each table once: <b>${ioFmt(h)}</b> I/Os.`
            : `The build side (${fmt.int(m)} pages, ${pagesBytes(m)}) is bigger than memory, so grace hash makes <b>${p}</b> partitioning pass${p > 1 ? 'es' : ''}: <b>${ioFmt(h)}</b> I/Os.`;
          const others = [{ name: 'block nested loop', io: JOIN_IO.blockNL(v.r, v.s, v.b) }, { name: 'sort-merge join', io: JOIN_IO.sortMerge(v.r, v.s, v.b) }];
          const alt = others.reduce((a, c) => (c.io < a.io ? c : a));
          const tail = alt.io > h ? ` It is the cheapest of the three here.`
            : alt.io === h ? ` Here <b>${alt.name}</b> ties it.`
            : ` Here <b>${alt.name}</b> is cheaper at <b>${ioFmt(alt.io)}</b>.`;
          return head + tail;
        },
      },
      beats: [
        { say: 'If users fits in the memory budget, the hash table is built once and orders streams past it: R + S page reads.', show: ['#ht', 'RAM · work_mem', '#u1', '#u2', '#u3', '#u4'], para: 0,
          fx: [{ pulse: '#ht', tone: 'good' }, { tag: ['#ht', 'fits: R + S'], tone: 'good' }] },
        { say: 'When it does not fit, both tables are partitioned to disk: every page read once and written once, 2(R + S).', show: ['#u1', '#u2', '#u3', '#u4', '#o1', '#o2', '#o3', '#o4', '#o5', '#up0', '#up1', '#up2', '#op0', '#op1', '#op2', 'disk · partitions'], para: 0,
          fx: [{ fly: ['#u1', '#up1'], kind: 'write' }, { fly: ['#o2', '#op1'], kind: 'write' }, { fly: ['#o1', '#op2'], kind: 'write' }, { tag: ['#op2', '2(R + S)'], tone: 'warn', below: true }] },
        { say: 'Each partition pair is then read back and joined in memory: one more R + S, so 3(R + S) in all.', show: ['#up1', '#op1', '#ht', 'partition & spill'], para: 0,
          fx: [{ fly: ['#up1', '#ht'], kind: 'read' }, { fly: ['#op1', '#ht'], kind: 'read' }, { tag: ['#ht', '+ (R + S)'], tone: 'info' }] },
        { say: 'Move the sliders: hash join stays near 3(R + S) while block nested loop swings by orders of magnitude.', show: ['partition & spill'], para: 1 },
      ],
      metrics: { rows: 142000, memory: 4, latency: 90 },
      scene: { view: 'memory', note: 'Fits in memory: R + S. Spills: partition, then join pair by pair, 3(R + S).' },
    },
    { // 6 — MISCONCEPTION
      chapter: 'myth', short: 'Misconception',
      title: '“Hash join is always the fastest join”',
      myth: {
        wrong: 'Hash join is the fastest join algorithm, so a good planner should pick it for every large join.',
        right: 'It is the best default for big, unsorted equality joins, not a universal winner. An index nested loop (small outer), a merge join (pre-sorted inputs) or a block nested loop (small side nearly fits in memory) can do less I/O, and a range join cannot be hashed at all.',
        why: 'A hash join always reads both inputs in full, and writes and re-reads them once more when the build side spills. A plan that touches only the matching rows, or needs no extra pass, does less I/O.',
      },
      body: [
        `Hash join earns its reputation on the classic analytics shape: two large tables, no useful index, no particular order. There it is linear and predictable.`,
        `But "linear" still means reading every page of both tables. Fetching the orders of ten users through an index reads a few dozen pages; a hash join reads all 11,000. That is why optimizers price every plan instead of preferring one algorithm.`,
      ],
      callout: { kind: 'warn', text: 'Hash join is the safe default for big unsorted equi-joins, not a universal winner. Selective, pre-sorted and non-equality joins usually go to another plan.' },
      beats: [
        { say: 'The myth: whatever the query, hash join is the winner.', show: ['big, unsorted', 'ON users.id'], para: 0,
          fx: [{ tag: ['big, unsorted', 'always?'], tone: 'warn', below: true }] },
        { say: 'Even on its home ground it reads every page of both inputs: build all of users, probe with all of orders.', show: ['#qe', '#eb0', '#eb1', '#eb2', 'ON users.id'], para: 1,
          fx: [{ fly: ['#qe', '#eb1'], kind: 'read' }, { tag: ['#eb1', 'reads both tables in full'], tone: 'warn', below: true }] },
        { say: 'And a range predicate gives it no key to hash at all.', show: ['#qr', '#rb0', '#rb1', '#rb2', 'ON a.x'], para: 1,
          fx: [{ sweep: ['#rb0', '#rb1', '#rb2'], each: 350 }, { cross: '#qr' }] },
        { say: 'So the optimizer prices every plan; index nested loop and merge join win whenever they can skip work.', show: ['fall back'], para: 1,
          fx: [{ pulse: 'fall back', tone: 'good' }] },
      ],
      metrics: { rows: 142000, memory: 4, latency: 90 },
      scene: { view: 'when', note: 'Great for big unsorted equi-joins; not the answer to every join.' },
    },
    { // 7 — RECAP
      chapter: 'recap', short: 'Recap',
      title: 'O(N + M) for equi-joins',
      body: [
        `Build once, probe once: a hash join touches each input roughly a single time, giving <span class="term">O(N + M)</span> — dramatically better than the O(N·M) of a naive nested loop.`,
        `The price is memory for the build table (and spill I/O when it does not fit) and the restriction to equality predicates. Within those bounds, it is usually the cheapest join the optimizer can pick.`,
      ],
      callout: { kind: 'insight', text: 'One build pass + one probe pass = O(N + M). Pay with RAM and an equi-join-only restriction.' },
      aside: [
        { kind: 'practice', text: `The O(N&nbsp;+&nbsp;M) figure is the <em>in-memory</em> case. Once the build spills, each batch of both sides is read and written to disk, so a grace hash join on huge inputs is closer to linear in I/O than in comparisons — still far better than O(N·M).` },
        { kind: 'tryit', text: `To force the comparison in Postgres, run a join with <code>SET enable_hashjoin = off</code> and then on, reading <code>EXPLAIN ANALYZE</code> timings each way — the clearest way to see why the planner preferred the hash join.` },
      ],
      metrics: { rows: 142000, memory: 4, latency: 90 },
      beats: [
        { say: 'Build: read users once and hash every row into the table.', show: ['#u1', '#u2', '#u3', '#u4', '#e1', '#e2', '#e3', '#e4', '#b0', '#b1', '#b2'], para: 0,
          fx: [{ sweep: ['#u1', '#u2', '#u3', '#u4'] }] },
        { say: 'Probe: stream orders once, one bucket lookup per row.', show: ['#o1', '#o2', '#o3', '#o4', '#o5', '#b0', '#b1', '#b2'], para: 0,
          fx: [{ sweep: ['#o1', '#o2', '#o3', '#o4', '#o5'] }] },
        { say: 'Matches flow out as they are found: about N + M rows read, not N × M comparisons.', show: ['#j0', '#j1', '#j2', '#j3', 'O(N + M)'], para: 0,
          fx: [{ grow: ['#j0', '#j1', '#j2', '#j3'] }, { pulse: 'O(N + M)', tone: 'good' }] },
        { say: 'The price: memory for the build table, spill I/O when it does not fit, and equality joins only.', show: ['hash table · in memory', '#e1', '#e2', '#e3', '#e4', '#b0', '#b1', '#b2'], para: 1,
          fx: [{ tag: ['#b1', 'needs RAM'], tone: 'warn' }] },
      ],
      scene: { view: 'recap', note: 'Build → table → probe → matches. Linear in both inputs.' },
    },
  ],
};
