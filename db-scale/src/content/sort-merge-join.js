/* content/sort-merge-join.js — the "Sort-Merge Join" lesson, as DATA.
   Same shape as content/dbms.js: each step is { chapter, short, title, body[],
   callout, changes?, metrics, scene }. `scene` is a view-snapshot consumed by
   db/sort-merge-join-scene.js. Rendered through the shared course shell. */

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

const SMJ_R = 1000; /* users, pages: fixed in this lesson's calculator */

export const sortMergeJoinLesson = {
  id: 'sort-merge-join',
  title: 'Sort-Merge Join',
  group: 'Query Engine',
  summary: 'Join two relations by first sorting both on the join key, then walking them in lockstep with a pair of cursors — a single linear pass once they are ordered.',
  minutes: 12,
  level: 'intermediate',
  metrics: ['rows', 'memory', 'latency'],
  legend: ['read', 'write'],
  goals: [
    { text: 'The two phases: sort both inputs, then merge', step: 0 },
    { text: 'How the sort phase works (and spills)', step: 1 },
    { text: 'The lockstep merge that emits matches', step: 2 },
    { text: 'Why pre-sorted inputs make it nearly free', step: 3 },
    { text: 'When sort-merge is the right join', step: 4 },
    { text: 'Count sort passes and page I/O against hash and nested loop', step: 5 },
  ],

  check: {
    q: `A merge join needs orders (10,000 pages) sorted on user_id, and the sort gets 101 pages of memory. How does the sort proceed?`,
    answer: 3,
    options: [
      { text: 'It cannot: the table must fit in memory to be sorted', why: 'External merge sort exists exactly for this. Memory limits the size of each sorted run, not the size of the table.' },
      { text: 'Two runs at a time, over about seven merge passes', why: 'A two-way merge wastes the memory: with 101 buffers it can merge 100 runs at once, so seven passes collapse into one.' },
      { text: 'The planner must fall back to a hash join instead', why: 'Nothing forces a fallback: sorting works at any size. The planner may still prefer hashing on cost, but that is a choice, not a limit.' },
      { text: 'Write 100 sorted runs, then merge them in one pass', why: 'Right. Pass 0 sorts 101-page chunks into 100 runs; one merge pass reads all 100 at once (one buffer each, plus one for output). Two passes, each reading and writing the table: 40,000 I/Os.' },
    ],
  },

  steps: [
    { // 0 — IDEA
      chapter: 'technique', short: 'Sort then merge',
      title: 'Two phases: sort, then merge',
      body: [
        `A <span class="term">sort-merge join</span> answers <code>users ⋈ orders ON users.id = orders.user_id</code> in two stages. First it <b>sorts</b> both inputs on the join key. Then it <b>merges</b> them — sweeping through both in one pass, like zipping two ordered lists together.`,
        `The insight: once two lists are sorted on the same key, finding every match takes a <em>single linear scan</em>, not a nested search. All the cost moves into the sort.`,
      ],
      callout: { kind: 'insight', text: 'Sort-merge trades an up-front sort for a cheap, linear merge. If the inputs are already sorted, you keep the merge and pay almost nothing.' },
      aside: [
        { kind: 'practice', text: `In a Postgres plan this appears as a <code>Merge Join</code> node, typically over two <code>Sort</code> nodes — or over <code>Index Scan</code> nodes when an index already supplies the order, which is the case the optimizer most prefers.` },
        { kind: 'gotcha', text: `Both sides must be sorted on the <em>same</em> key with the same ordering and collation. A merge join on a text key can silently require a re-sort if the two inputs were ordered under different collations.` },
      ],
      metrics: { rows: 2000, memory: 0, latency: 120 },
      beats: [
        { say: 'Join users to orders on id = user_id. Neither input arrives in key order.', show: ['#ur3', '#ur1', '#ur4', '#ur2', '#or1', '#or2', '#or3', '#or4'], para: 0,
          fx: [{ sweep: ['#ur3', '#ur1', '#ur4', '#ur2'] }, { tag: ['#ur3', 'unsorted'], tone: 'warn' }] },
        { say: 'Phase 1: sort both inputs on the join key.', show: ['#ur3', '#ur1', '#ur4', '#ur2', '#or1', '#or2', '#or3', '#or4', '1 · sort'], para: 0,
          fx: [{ pulse: '1 · sort' }, { sweep: ['#or1', '#or2', '#or3', '#or4'] }] },
        { say: 'Phase 2: zip the two ordered lists together in one sweep, like merging two sorted decks of cards.', show: ['#op', '2 · merge', '#ur1', '#or3'], para: 0,
          fx: [{ fly: ['#ur1', '#op'], kind: 'read', label: '1' }, { fly: ['#or3', '#op'], kind: 'read', label: '1' }, { pulse: '2 · merge' }] },
        { say: 'Once both sides are sorted, every match is found in one linear scan. Nearly all the cost moves into the sort.', show: ['#op', '1 · sort', '2 · merge'], para: 1,
          fx: [{ tag: ['#op', 'linear'], tone: 'good' }, { pulse: '1 · sort', tone: 'warn' }] },
      ],
      scene: { view: 'idea', note: 'Both inputs unsorted — they must be ordered before they can be merged.' },
    },
    { // 1 — SORT PHASE
      chapter: 'technique', short: 'Sort phase',
      title: 'Order both inputs on the key',
      body: [
        `Each input is sorted by the join key. A small relation sorts in memory; a large one is split into sorted <span class="term">runs</span> that spill to disk and are merged back — an external sort.`,
        `This is the expensive half: sorting is <code>O(n log n)</code>, and big inputs pay extra I/O when runs spill. Everything after this is linear.`,
      ],
      callout: { kind: 'tip', text: 'The sort dominates the cost. Watch memory climb as sort buffers fill; when they overflow, sorted runs spill to disk and are merged in passes.' },
      aside: [
        { kind: 'practice', text: `Postgres governs each sort with the same <code>work_mem</code> that bounds hash tables. Under it, <code>EXPLAIN ANALYZE</code> reports a fast <em>quicksort</em> in memory; over it, an <em>external merge</em> sort with a <code>Disk:</code> figure showing the spill.` },
        { kind: 'tryit', text: `Compare <code>SET work_mem = '4MB'</code> against a larger value on a sort-heavy merge join and watch the <code>Sort Method</code> line flip from <code>external merge&nbsp;Disk</code> to <code>quicksort&nbsp;Memory</code> — a direct read on the spill threshold.` },
      ],
      changes: ['+ sort users by id', '+ sort orders by user_id', '~ large runs spill to disk'],
      metrics: { rows: 2000, memory: 64, latency: 90 },
      beats: [
        { say: 'users is small, so it sorts in memory: 3 · 1 · 4 · 2 becomes 1 · 2 · 3 · 4.', show: ['#ur3', '#ur1', '#ur4', '#ur2', '#us1', '#us2', '#us3', '#us4', 'in memory'], para: 0,
          fx: [{ fly: ['#ur1', '#us1'], kind: 'write', label: '1' }, { fly: ['#ur2', '#us2'], kind: 'write', label: '2' }, { sweep: ['#us1', '#us2', '#us3', '#us4'], each: 380 }] },
        { say: 'orders is too big for the sort buffer. It is cut into chunks; each chunk is sorted and written to disk as a run.', show: ['#or1', '#or2', '#or3', '#or4', '#run0', '#run1', 'disk · sorted runs'], para: 0,
          fx: [{ fly: ['#or1', '#run0'], kind: 'write' }, { fly: ['#or2', '#run0'], kind: 'write' }, { fly: ['#or3', '#run1'], kind: 'write' }, { fly: ['#or4', '#run1'], kind: 'write' }] },
        { say: 'The runs are merged back by always taking the smaller head: 1, then 2, 2, 4.', show: ['#run0', '#run1', '#os0', '#os1', '#os2', '#os3'], para: 0,
          fx: [{ fly: ['#run1', '#os0'], kind: 'read', label: '1' }, { sweep: ['#os0', '#os1', '#os2', '#os3'], each: 420 }] },
        { say: 'Sorting costs O(n log n), and spilled runs add a disk write and a read back. This is the expensive half.', show: ['#run0', '#run1', 'O(n log n)'], para: 1,
          fx: [{ tag: ['#run1', 'extra I/O'], tone: 'warn', below: true }, { pulse: 'O(n log n)', tone: 'warn' }] },
        { say: 'Both sides are now in key order. Everything after this is linear.', show: ['#us1', '#us2', '#us3', '#us4', '#os0', '#os1', '#os2', '#os3'], para: 1,
          fx: [{ pulse: ['#us1', '#us2', '#us3', '#us4', '#os0', '#os1', '#os2', '#os3'], tone: 'good' }] },
      ],
      scene: { view: 'sort', note: 'Each side is sorted on the join key; oversized runs spill to disk.' },
    },
    { // 2 — MERGE PHASE
      chapter: 'technique', short: 'Merge phase',
      title: 'Walk both sides in lockstep',
      body: [
        `Two cursors start at the top of each sorted input. Compare the keys: if they are <b>equal</b>, emit the matched row and advance; if they differ, advance the cursor on the <em>smaller</em> key. Repeat to the end.`,
        `Because both sides only ever move forward, every row is read exactly once — the merge is <code>O(n + m)</code>, no matter how large the inputs.`,
      ],
      callout: { kind: 'insight', text: 'Advance the smaller key. Equal keys produce a match. Two forward-only cursors means one linear pass — that is the whole merge.' },
      aside: [
        { kind: 'gotcha', text: `The forward-only rule breaks on duplicate keys: when both sides have several rows with the same value, the merge must <em>rewind</em> the inner cursor to re-pair against each outer duplicate. Heavy duplication on the join key erodes the clean linear cost.` },
        { kind: 'practice', text: `Unlike hash join, merge join streams output <em>already sorted</em> on the join key. If an <code>ORDER BY</code> or a downstream merge needs that order, the sort is free — the single biggest reason the planner reaches for sort-merge over hashing.` },
      ],
      changes: ['+ two cursors advance forward', '+ equal keys → emit match', '~ linear single pass'],
      metrics: { rows: 2000, memory: 64, latency: 40 },
      beats: [
        { say: 'Two cursors start at the top: id 1 and o3 → 1. The keys are equal, so emit 1 · o3.', show: ['#us1', '#os0', '#cmp', '#m0'], para: 0,
          fx: [{ fly: ['#us1', '#cmp'], kind: 'read', label: '1' }, { fly: ['#os0', '#cmp'], kind: 'read', label: '1' }, { grow: '#m0' }] },
        { say: 'The next order wants user 2. 1 is smaller than 2, so the users cursor steps forward to id 2.', show: ['#us1', '#us2', '#os1', '#cmp'], para: 0,
          fx: [{ tag: ['#us1', '1 < 2 · advance'], tone: 'warn', dx: -130 }, { sweep: ['#us1', '#us2'], each: 600 }] },
        { say: '2 = 2: emit 2 · o2. The next order also wants user 2, so emit 2 · o4 too.', show: ['#us2', '#os1', '#os2', '#m1', '#m2'], para: 0,
          fx: [{ fly: ['#os1', '#us2'], kind: 'read', label: '2' }, { sweep: ['#os1', '#os2'], each: 600 }, { grow: ['#m1', '#m2'] }] },
        { say: 'The orders cursor moves on to 4. Users 2 and 3 are smaller, so that cursor walks past id 3, which has no orders.', show: ['#us2', '#us3', '#us4', '#os3'], para: 0,
          fx: [{ sweep: ['#us3', '#us4'], each: 600 }, { tag: ['#us3', 'no match'], tone: 'warn', dx: -110 }] },
        { say: '4 = 4: emit 4 · o1. Neither cursor ever moved back, so each row was read once: O(n + m).', show: ['#us4', '#os3', '#cmp', '#m0', '#m1', '#m2', '#m3'], para: 1,
          fx: [{ fly: ['#us4', '#cmp'], kind: 'read', label: '4' }, { fly: ['#os3', '#cmp'], kind: 'read', label: '4' }, { grow: '#m3' }, { tag: ['#cmp', 'O(n + m)'], tone: 'good' }] },
      ],
      scene: { view: 'merge', note: 'Cursors advance in lockstep; equal keys emit a joined row.' },
    },
    { // 3 — PRE-SORTED
      chapter: 'technique', short: 'Already sorted',
      title: 'Skip the sort when input is ordered',
      body: [
        `The sort phase is optional. If an input already arrives sorted on the join key — say it is read through a <span class="term">B+Tree index</span> on <code>user_id</code>, or it is the sorted output of an earlier operator — the engine skips sorting that side entirely.`,
        `With both sides pre-sorted, a sort-merge join collapses to just the linear merge: one of the cheapest joins possible.`,
      ],
      callout: { kind: 'tip', text: 'An index that already orders rows on the join key turns sort-merge into merge-only. This is why the optimizer loves indexes that match join and ORDER BY keys.' },
      aside: [
        { kind: 'practice', text: `A B+Tree index returns rows in key order for free, so an <code>Index Scan</code> feeding a <code>Merge Join</code> skips that side's sort. On a clustered/index-organized table the rows are physically ordered too, making the ordered scan cheaper still.` },
        { kind: 'gotcha', text: `The saving vanishes if the scan can't actually read in order — e.g. a <code>Bitmap Index Scan</code>, which Postgres uses for less selective predicates, returns rows in <em>page</em> order, not key order, forcing the sort back on.` },
      ],
      metrics: { rows: 2000, memory: 8, latency: 18 },
      beats: [
        { say: 'The sort phase is optional. Here users is read through its primary-key index.', show: ['#uidx', '#ul0', '#ul1', '#us1'], para: 0,
          fx: [{ sweep: ['#uidx', '#ul0', '#ul1'], each: 380 }, { fly: ['#ul0', '#us1'], kind: 'read' }] },
        { say: 'Walking the index leaves left to right returns ids already in order: 1, 2, 3, 4.', show: ['#ul0', '#ul1', '#us1', '#us2', '#us3', '#us4'], para: 0,
          fx: [{ sweep: ['#us1', '#us2', '#us3', '#us4'], each: 380 }, { tag: ['#us1', 'in order'], tone: 'good' }] },
        { say: 'orders comes through an index on user_id, so it arrives sorted by user_id too.', show: ['#oidx', '#ol0', '#ol1', '#os0', '#os1', '#os2', '#os3'], para: 0,
          fx: [{ sweep: ['#oidx', '#ol0', '#ol1'], each: 380 }, { fly: ['#ol0', '#os0'], kind: 'read' }] },
        { say: 'With both sides already ordered, nothing has to be sorted at all.', show: ['sort phase', '#us1', '#us2', '#us3', '#us4', '#os0', '#os1', '#os2', '#os3'], para: 1,
          fx: [{ cross: 'sort phase' }, { tag: ['sort phase', 'skipped'], tone: 'good', below: true }] },
        { say: 'Only the linear merge is left: one of the cheapest joins possible.', show: ['#op', '#us1', '#os0', 'merge only'], para: 1,
          fx: [{ fly: ['#us1', '#op'], kind: 'read' }, { fly: ['#os0', '#op'], kind: 'read' }, { pulse: '#op', tone: 'good' }] },
      ],
      scene: { view: 'presorted', note: 'An index delivers one side pre-sorted — no sort needed, straight to merge.' },
    },
    { // 4 — WHEN IT WINS
      chapter: 'tradeoff', short: 'When it wins',
      title: 'Where sort-merge shines',
      body: [
        `Sort-merge is the join of choice when inputs are <b>large</b>, when either side is <b>already sorted</b>, when the join is a <b>range</b> condition (hash join can't do <code>&lt;</code> or <code>&gt;</code>), or when the query's <code>ORDER BY</code> needs sorted output anyway — the sort does double duty.`,
        `Its weakness is the opposite case: two small, unsorted inputs, where a hash join skips the sort entirely and wins.`,
      ],
      callout: { kind: 'insight', text: 'Sort-merge: big inputs, pre-sorted data, range joins, or sorted output required. Hash join: unsorted equi-joins that fit in memory.' },
      aside: [
        { kind: 'practice', text: `MySQL's InnoDB has no standalone sort-merge join operator — it leans on index-ordered nested loops and (since 8.0) hash join instead. Sort-merge as a first-class plan is most associated with PostgreSQL, Oracle and SQL Server.` },
        { kind: 'gotcha', text: `Sort-merge handles a <em>range</em> merge far more naturally than hash join, but a pure band/inequality join can still force the inner side to be re-scanned across the overlapping range, so it is not automatically linear for non-equijoins.` },
      ],
      metrics: { rows: 2000, memory: 64, latency: 40 },
      beats: [
        { say: 'Range joins: a hash join cannot answer a.x < b.y, but sorted input can.', show: ['range join', '#by', '#ax1', '#ax3', '#ax5'], para: 0,
          fx: [{ pulse: '#by' }] },
        { say: 'With a.x sorted, every x below 4 sits in one prefix: read 1, then 3…', show: ['#ax1', '#ax3', '#by'], para: 0,
          fx: [{ sweep: ['#ax1', '#ax3'], each: 600 }, { tag: ['#ax3', '3 < 4 ✓'], tone: 'good' }] },
        { say: '…and stop at 5. No later row can match, so the scan ends there.', show: ['#ax5', '#by'], para: 0,
          fx: [{ cross: '#ax5' }, { tag: ['#ax5', 'stop'], tone: 'bad', below: true }] },
        { say: 'Sorted order also pays off for large inputs, pre-sorted data, and an ORDER BY on the join key.', show: ['large inputs', 'pre-sorted data', 'range joins', 'ORDER BY on the key'], para: 0,
          fx: [{ sweep: ['large inputs', 'pre-sorted data', 'range joins', 'ORDER BY on the key'], each: 450 }] },
        { say: 'The exception: two small, unsorted inputs on an equality. A hash join skips the sort and wins.', show: ['#hx0', '#hx1', 'the exception', 'small + unsorted'], para: 1,
          fx: [{ pulse: ['#hx0', '#hx1'] }, { tag: ['#hx1', 'hash join'], tone: 'info', below: true }] },
      ],
      scene: { view: 'when', note: 'Range joins and sorted output favour sort-merge; small unsorted equi-joins favour hashing.' },
    },
    { // 5 — IN NUMBERS
      chapter: 'numbers', short: 'In numbers',
      title: 'Counting sort passes',
      body: [
        `An external sort over N pages with B pages of memory first writes sorted runs of B pages, then merges up to B&nbsp;−&nbsp;1 runs per pass. Every pass reads and writes the whole table, so sorting costs <b>2N × passes</b>, with passes = 1&nbsp;+&nbsp;⌈log<sub>B−1</sub>(N/B)⌉. The merge join then reads both sorted inputs once more: <b>+ R&nbsp;+&nbsp;S</b>.`,
        `Because the merge fan-in is B&nbsp;−&nbsp;1, the pass count grows with the <em>logarithm</em> of the table size: two passes sort about B² pages. Drag orders up by 100× and watch the passes barely move; then mark the inputs as already sorted and watch the sort cost vanish.`,
      ],
      callout: { kind: 'insight', text: 'Sorting is a few sequential passes, not a memory requirement. And an input that is already in key order costs nothing to sort.' },
      calc: {
        title: 'users ⋈ orders: sort-merge page I/O',
        intro: `Pages are <b>8&nbsp;KB</b>; users is fixed at <b>1,000</b> pages; B is the sort memory in pages (512 pages = 4&nbsp;MB). Sort runs are written out and read back by the merge; real engines often fuse the last merge pass into the join and save one more pass. Same model as the hash-join and nested-loop lessons.`,
        inputs: [
          { id: 's', label: 'orders (S), pages', min: 10, max: 1000000, value: 10000, log: true, step: 1 },
          { id: 'b', label: 'Memory (B), pages', min: 3, max: 100000, value: 512, log: true, step: 1 },
          { id: 'sorted', label: 'Already in join-key order', value: 'none', options: [
            { label: 'Neither', value: 'none' }, { label: 'orders', value: 'orders' }, { label: 'Both', value: 'both' } ] },
        ],
        outputs: [
          { label: 'Sort-merge join', value: v => JOIN_IO.sortMerge(SMJ_R, v.s, v.b, v.sorted), fmt: ioFmt,
            tone: v => (cheapest(SMJ_R, v.s, v.b, v.sorted).io >= JOIN_IO.sortMerge(SMJ_R, v.s, v.b, v.sorted) ? 'good' : 'warn'), hint: 'sorts + merge, page I/Os' },
          { label: 'Passes to sort orders', value: v => (v.sorted === 'none' ? JOIN_IO.sortPasses(v.s, v.b) : 0), fmt: fmt.int,
            hint: 'each reads + writes all of orders' },
          { label: 'Hash join', value: v => JOIN_IO.hash(SMJ_R, v.s, v.b), fmt: ioFmt },
          { label: 'Block nested loop', value: v => JOIN_IO.blockNL(SMJ_R, v.s, v.b), fmt: ioFmt },
        ],
        bars: {
          title: 'Page I/Os for each algorithm',
          log: true, fmt: ioFmt,
          items: v => [
            { label: 'Sort-merge join', value: JOIN_IO.sortMerge(SMJ_R, v.s, v.b, v.sorted), tone: 'good' },
            { label: 'Hash join', value: JOIN_IO.hash(SMJ_R, v.s, v.b), tone: 'warn' },
            { label: 'Block nested loop', value: JOIN_IO.blockNL(SMJ_R, v.s, v.b), tone: 'warn' },
          ],
        },
        note: v => {
          const smj = JOIN_IO.sortMerge(SMJ_R, v.s, v.b, v.sorted), best = cheapest(SMJ_R, v.s, v.b, v.sorted);
          const head = v.sorted === 'both'
            ? `Both inputs arrive sorted, so only the merge is left: <b>${ioFmt(smj)}</b> I/Os, one read of each table.`
            : v.sorted === 'orders'
              ? `orders arrives sorted, so only users (${fmt.int(SMJ_R)} pages) is sorted: <b>${ioFmt(smj)}</b> I/Os in all.`
              : `Sorting ${pagesBytes(v.s)} of orders with ${pagesBytes(v.b)} of memory takes <b>${JOIN_IO.sortPasses(v.s, v.b)}</b> pass${JOIN_IO.sortPasses(v.s, v.b) > 1 ? 'es' : ''}; the whole join costs <b>${ioFmt(smj)}</b> I/Os.`;
          const alt = Math.min(JOIN_IO.hash(SMJ_R, v.s, v.b), JOIN_IO.blockNL(SMJ_R, v.s, v.b));
          const tail = best.io < smj ? ` Here <b>${best.name}</b> would be cheaper at <b>${ioFmt(best.io)}</b>.`
            : alt === smj ? ` That ties the cheapest alternative.` : ` That is the cheapest of the three here.`;
          return head + tail;
        },
      },
      beats: [
        { say: 'Pass 0 cuts orders into chunks the size of memory, sorts each one and writes it out as a run.', show: ['#or1', '#or2', '#or3', '#or4', '#run0', '#run1', 'split + sort runs', 'disk · sorted runs'], para: 0,
          fx: [{ fly: ['#or1', '#run0'], kind: 'write' }, { fly: ['#or3', '#run1'], kind: 'write' }, { tag: ['#run0', 'B pages per run'], tone: 'info' }] },
        { say: 'Each later pass merges up to B − 1 runs at once, so even huge tables need only a few passes.', show: ['#run0', '#run1', '#os0', '#os1', '#os2', '#os3', 'merge runs'], para: 1,
          fx: [{ fly: ['#run1', '#os0'], kind: 'read', label: '1' }, { sweep: ['#os0', '#os1', '#os2', '#os3'], each: 380 }, { tag: ['#os3', 'B − 1 runs per pass'], tone: 'good', below: true }] },
        { say: 'Every pass reads and writes the whole table, 2N each. Then the merge join reads both sorted sides once more.', show: ['#us1', '#us2', '#us3', '#us4', '#os0', '#os1', '#os2', '#os3', 'sort: O(n log n)'], para: 0,
          fx: [{ pulse: 'sort: O(n log n)', tone: 'warn' }, { tag: ['#us1', '+ R + S to merge'], tone: 'info' }] },
      ],
      metrics: { rows: 2000, memory: 64, latency: 40 },
      scene: { view: 'sort', note: 'Runs the size of memory, merged B − 1 at a time: a few passes sort any table.' },
    },
    { // 6 — MISCONCEPTION
      chapter: 'myth', short: 'Misconception',
      title: '“Both tables have to fit in memory to be sorted”',
      myth: {
        wrong: 'A sort-merge join has to sort both tables in memory, so it only works when they fit in RAM.',
        right: 'External merge sort handles any size with a fixed memory budget. With B pages it writes sorted runs of B pages and merges B − 1 of them per pass; two passes sort about B² pages, so 4 MB of sort memory covers roughly 2 GB.',
        why: 'Memory bounds the size of each run and how many runs one pass can merge, not the size of the table. A bigger table only adds passes, and passes grow logarithmically.',
      },
      body: [
        `The belief comes from the in-memory sort algorithms everyone learns first: quicksort needs the whole array at hand. Databases sort differently, in sequential passes over disk.`,
        `With 512 pages (4&nbsp;MB), pass 0 turns a 1.5&nbsp;GB table into about 380 sorted runs, and one merge pass combines them all. The cost is a couple of sequential read-and-write sweeps, not a memory failure. Postgres reports exactly this as <code>Sort Method: external merge</code>.`,
      ],
      callout: { kind: 'warn', text: 'Too little sort memory makes a merge join slower (more passes), never impossible. Each doubling of the table adds far less than a doubling of the cost.' },
      beats: [
        { say: 'The myth: a table must fit in RAM before it can be sorted.', show: ['#or1', '#or2', '#or3', '#or4', 'in memory'], para: 0,
          fx: [{ tag: ['#or1', 'too big for RAM?'], tone: 'bad' }, { cross: 'in memory' }] },
        { say: 'Instead it sorts memory-sized chunks and writes each one to disk as a sorted run.', show: ['#or1', '#or2', '#or3', '#or4', '#run0', '#run1', 'disk · sorted runs'], para: 1,
          fx: [{ fly: ['#or2', '#run0'], kind: 'write' }, { fly: ['#or4', '#run1'], kind: 'write' }] },
        { say: 'Then it merges the runs by always taking the smallest head. Memory only holds one page per run.', show: ['#run0', '#run1', '#os0', '#os1', '#os2', '#os3', 'merge runs'], para: 1,
          fx: [{ fly: ['#run1', '#os0'], kind: 'read', label: '1' }, { sweep: ['#os0', '#os1', '#os2', '#os3'], each: 380 }, { tag: ['#run1', '1 page per run in RAM'], tone: 'good', below: true }] },
      ],
      metrics: { rows: 2000, memory: 64, latency: 40 },
      scene: { view: 'sort', note: 'A table far bigger than memory is sorted in runs, then merged.' },
    },
    { // 7 — RECAP
      chapter: 'recap', short: 'Recap',
      title: 'Sort once, merge linearly',
      body: [
        `A sort-merge join pays an up-front <code>O(n log n)</code> sort on each input, then zips them together in a single <code>O(n + m)</code> pass. Pre-sorted inputs skip the expensive half and leave only the cheap merge.`,
        `It is one of three core join algorithms — alongside nested-loop and hash join — and the optimizer's cost model picks between them per query.`,
      ],
      callout: { kind: 'insight', text: 'Cost = sort(each side) + linear merge. Remove the sort (via an index or an earlier sort) and sort-merge becomes nearly free.' },
      aside: [
        { kind: 'tryit', text: `To see the three join algorithms compete on one query in Postgres, toggle <code>enable_hashjoin</code>, <code>enable_mergejoin</code> and <code>enable_nestloop</code> off one at a time and read the <code>EXPLAIN ANALYZE</code> cost each forces — the quickest way to feel the cost model's trade-offs.` },
        { kind: 'practice', text: `Sort-merge's up-front, blocking sort means a bad plan wastes the most work: it can sort both large inputs fully before emitting a single row, so a mis-estimated merge join hurts more than a mis-estimated nested loop that fails fast.` },
      ],
      metrics: { rows: 2000, memory: 64, latency: 40 },
      beats: [
        { say: 'Sort phase: O(n log n) per input, unless an index or an earlier operator already ordered it.', show: ['#us1', '#us2', '#us3', '#us4', '#os0', '#os1', '#os2', '#os3', 'O(n log n)'], para: 0,
          fx: [{ sweep: ['#us1', '#us2', '#us3', '#us4'] }, { pulse: 'O(n log n)' }] },
        { say: 'Merge phase: two forward-only cursors compare keys and emit each match.', show: ['#us1', '#os0', '#cmp', '#m0'], para: 0,
          fx: [{ fly: ['#us1', '#cmp'], kind: 'read' }, { fly: ['#os0', '#cmp'], kind: 'read' }, { grow: '#m0' }] },
        { say: 'One pass to the end, every row read once: O(n + m).', show: ['#m0', '#m1', '#m2', '#m3', 'O(n + m)'], para: 0,
          fx: [{ grow: ['#m0', '#m1', '#m2', '#m3'] }, { pulse: 'O(n + m)', tone: 'good' }] },
        { say: 'Sort-merge is one of three core joins. The optimizer weighs it against nested loop and hash join for each query.', show: ['sort once'], para: 1,
          fx: [{ pulse: 'sort once' }] },
      ],
      scene: { view: 'recap', note: 'Sort-merge join: an up-front sort buys a linear merge.' },
    },
  ],
};
