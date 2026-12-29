/* content/nested-loop-join.js — the "Nested Loop Join" lesson, as DATA.
   Same shape as content/dbms.js: each step is { chapter, short, title, body[],
   callout, changes?, metrics, scene }. `scene` is a view-snapshot consumed by
   db/nested-loop-join-scene.js. Rendered through the shared course shell. */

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

export const nestedLoopJoinLesson = {
  id: 'nested-loop-join',
  title: 'Nested Loop Join',
  group: 'Query Engine',
  summary: 'The simplest join algorithm — for every row of one table, look through the other for rows that match. Always correct, and with the right index, surprisingly fast.',
  minutes: 11,
  level: 'intermediate',
  metrics: ['rows', 'pages', 'latency'],
  legend: ['read', 'write'],
  goals: [
    { text: 'The core idea: for each outer row, scan the inner relation', step: 0 },
    { text: 'Why two nested loops cost |outer| × |inner|', step: 1 },
    { text: 'How an index on the inner side turns a scan into a lookup', step: 2 },
    { text: 'Where the cost really goes — the comparison count', step: 3 },
    { text: 'When a nested loop wins, and when it is a disaster', step: 4 },
    { text: 'Count page I/O: page vs. block nested loop vs. hash and sort-merge', step: 5 },
  ],

  check: {
    q: `A query looks up 5 users by email (an index finds them) and joins them to orders, 10 million rows with an index on orders.user_id. Which join plan is cheapest?`,
    answer: 0,
    options: [
      { text: 'Index nested loop: one index lookup per user', why: 'Right. Five descents of the user_id index plus the matching order rows: a few dozen page reads, and nothing else in orders is touched.' },
      { text: 'Hash join: hash the 5 users, then scan orders', why: 'The build is tiny, but the probe side has to stream every page of orders, millions of rows, to find a handful of matches.' },
      { text: 'Sort-merge join on user_id after sorting orders', why: 'Sorting (or even just walking) all of orders in user_id order reads the whole table to keep a few rows; the merge cannot skip ahead the way an index lookup can.' },
      { text: 'Block nested loop with a big memory buffer', why: 'All 5 users fit in one block, so orders is scanned once, but once is still every page of a 10-million-row table.' },
    ],
  },

  steps: [
    { // 0 — IDEA
      chapter: 'technique', short: 'The idea',
      title: 'For each outer row, scan the inner',
      body: [
        `A join stitches two tables together on a condition — here <code>users.id = orders.user_id</code>. The <span class="term">nested loop join</span> does the most obvious thing imaginable: take the first row of the <b>outer</b> table, walk every row of the <b>inner</b> table looking for a match, emit the pairs that match, then move to the next outer row.`,
        `No sorting, no hashing, no preparation — just two loops. That simplicity is its superpower: it works for <em>any</em> join condition, not only equality.`,
      ],
      callout: { kind: 'insight', text: 'Outer row → scan the whole inner relation → repeat. The join that always works, whatever the predicate.' },
      aside: [
        { kind: 'practice', text: `Because it imposes no equality requirement, nested loop is the <em>only</em> plan that can serve a pure inequality or cross join — PostgreSQL shows these as a <code>Nested Loop</code> with no join filter condition pushed into an index.` },
        { kind: 'gotcha', text: `A correlated subquery (<code>WHERE EXISTS (SELECT ... WHERE o.user_id = u.id)</code>) often compiles to a nested loop, re-running the inner side per outer row — which is exactly why an index on the inner key matters so much here.` },
      ],
      metrics: { rows: 9, pages: 9, latency: 20 },
      beats: [
        { say: 'Take the first row of the outer table: user id 1.', show: ['#u1', 'users · outer'], para: 0,
          fx: [{ pulse: '#u1' }, { tag: ['#u1', 'outer row'], tone: 'info' }] },
        { say: 'Walk every inner row and compare id 1 with its user_id: 2, 4, 5, 1, 2.', show: ['#u1', '#o1', '#o2', '#o3', '#o4', '#o5'], para: 0,
          fx: [{ sweep: ['#o1', '#o2', '#o3', '#o4', '#o5'], each: 420 }] },
        { say: 'o4 → 1 matches, so the pair 1 · o4 is emitted. The other four comparisons find nothing.', show: ['#u1', '#o4', '#j0'], para: 0,
          fx: [{ tag: ['#o4', 'match'], tone: 'good' }, { fly: ['#o4', '#j0'], kind: 'flush' }, { grow: '#j0' }] },
        { say: 'Then move to id 2 and scan the whole inner table again, this time finding o1 and o5.', show: ['#u2', '#o1', '#o2', '#o3', '#o4', '#o5', '#j1', '#j2'], para: 0,
          fx: [{ pulse: '#u2' }, { sweep: ['#o1', '#o2', '#o3', '#o4', '#o5'], each: 300 }, { grow: ['#j1', '#j2'] }] },
        { say: 'No sorting, no hashing, just a comparison per pair, so any join condition works, not only equality.', show: ['compare u.id', 'for each outer row'], para: 1,
          fx: [{ tag: ['compare u.id', 'any predicate'], tone: 'good' }] },
      ],
      scene: { view: 'idea', note: 'One outer row, matched against every inner row.' },
    },
    { // 1 — LOOPS
      chapter: 'technique', short: 'Two loops',
      title: 'An outer loop around an inner loop',
      body: [
        `Written out, it is literally a loop inside a loop: <code>for each u in users: for each o in orders: if u.id == o.user_id → emit</code>. With <b>N</b> outer rows and <b>M</b> inner rows that is <b>N × M</b> comparisons.`,
        `For a 4-row and a 5-row table that is 20 comparisons — fine. For a million rows on each side it is a <em>trillion</em>. The quadratic blow-up is the whole story of why we need better joins.`,
      ],
      callout: { kind: 'warn', text: 'Cost grows as N × M. Double both inputs and the work quadruples — a naive nested loop over big tables never finishes.' },
      aside: [
        { kind: 'practice', text: `Real engines rarely do the textbook row-at-a-time version on unindexed inputs — Postgres and MySQL use a <em>block</em> nested loop that buffers a chunk of outer rows, cutting the number of inner passes but keeping the same O(N·M) comparison count.` },
        { kind: 'gotcha', text: `The quadratic blow-up is a classic cause of a query that is instant in dev and fatal in production: the plan is chosen on small sample tables, then the inner side grows and the <code>N × M</code> term explodes.` },
      ],
      changes: ['~ inner relation re-scanned for every outer row', '+ N × M comparisons'],
      metrics: { rows: 20, pages: 9, latency: 60 },
      beats: [
        { say: 'Outer loop: id 1. Inner loop: compare it with all 5 orders, one cell per comparison.', show: ['#u1', '#c00', '#c01', '#c02', '#c03', '#c04'], para: 0,
          fx: [{ sweep: ['#c00', '#c01', '#c02', '#c03', '#c04'], each: 380 }] },
        { say: 'Outer loop: id 2. The inner table is scanned again from the top: 5 more comparisons.', show: ['#u2', '#c10', '#c11', '#c12', '#c13', '#c14'], para: 0,
          fx: [{ sweep: ['#c10', '#c11', '#c12', '#c13', '#c14'], each: 380 }] },
        { say: 'ids 3 and 4 do the same. Every cell is one comparison; only the green cells matched.', show: ['#u3', '#u4', '#c20', '#c21', '#c22', '#c23', '#c24', '#c30', '#c31', '#c32', '#c33', '#c34'], para: 0,
          fx: [{ sweep: ['#c20', '#c21', '#c22', '#c23', '#c24', '#c30', '#c31', '#c32', '#c33', '#c34'], each: 200 }] },
        { say: '4 outer rows × 5 inner rows = 20 comparisons: N × M.', show: ['#c00', '#c01', '#c02', '#c03', '#c04', '#c10', '#c11', '#c12', '#c13', '#c14', '#c20', '#c21', '#c22', '#c23', '#c24', '#c30', '#c31', '#c32', '#c33', '#c34', 'N × M comparisons', '4 outer'], para: 1,
          fx: [{ pulse: 'N × M comparisons', tone: 'warn' }, { tag: ['N × M comparisons', '20'], tone: 'warn' }] },
        { say: 'A million rows on each side means a trillion comparisons. That quadratic blow-up is why better joins exist.', show: ['1 million'], para: 1,
          fx: [{ pulse: '1 million', tone: 'bad' }] },
      ],
      scene: { view: 'loops', note: 'Every outer row re-scans the entire inner table.' },
    },
    { // 2 — INDEXED
      chapter: 'technique', short: 'Index the inner',
      title: 'Put an index on the inner side',
      body: [
        `The waste is re-scanning the inner table N times. But if the inner side has an <span class="term">index</span> on the join key, the inner "scan" collapses into a cheap <b>lookup</b>: descend the B-Tree straight to the matching rows.`,
        `This is the <span class="term">index nested loop join</span>, and it is one of the most common plans in practice. Cost drops from <b>N × M</b> to roughly <b>N × log M</b> — for a small outer table driving an indexed inner, it is hard to beat.`,
      ],
      callout: { kind: 'tip', text: 'Index the inner join key and each inner scan becomes a logarithmic lookup. A small outer + indexed inner is the sweet spot.' },
      aside: [
        { kind: 'practice', text: `In an <code>EXPLAIN</code> plan this is a <code>Nested Loop</code> whose inner child is an <code>Index Scan</code> (or <code>Index Only Scan</code>) — the signature of the fast indexed form, as opposed to a <code>Seq Scan</code> inner child, which is the slow quadratic one.` },
        { kind: 'gotcha', text: `The index helps only if the join key's type and collation match exactly. A join across a <code>text</code> and a <code>varchar</code>, or a mismatched collation, can silently prevent the index lookup and drop you back to a full inner scan.` },
      ],
      changes: ['+ index on inner join key', '~ inner scan → index lookup', '- comparisons: N·M → N·log M'],
      metrics: { rows: 8, pages: 3, latency: 12 },
      beats: [
        { say: 'orders now has an index on user_id. The outer loop still starts with id 1…', show: ['#u1', '#root'], para: 0,
          fx: [{ fly: ['#u1', '#root'], kind: 'read', label: 'find 1' }] },
        { say: '…but instead of scanning, it descends the B-tree: from the root to the leaf that holds 1.', show: ['#root', '#l0'], para: 0,
          fx: [{ fly: ['#root', '#l0'], kind: 'read' }, { pulse: '#l0' }] },
        { say: 'The leaf points straight at o4. Fetch it and emit 1 · o4; the other four orders are never read.', show: ['#l0', '#o4', '#j0'], para: 0,
          fx: [{ fly: ['#l0', '#o4'], kind: 'read' }, { grow: '#j0' }] },
        { say: 'id 2 lands on the same leaf and fetches o1 and o5. id 3 finds no entry and moves on.', show: ['#u2', '#u3', '#l0', '#o1', '#o5', '#j1', '#j2'], para: 0,
          fx: [{ fly: ['#l0', '#o1'], kind: 'read' }, { fly: ['#l0', '#o5'], kind: 'read' }, { grow: ['#j1', '#j2'] }, { tag: ['#u3', 'no entry'], tone: 'warn', dx: 115, dy: 34 }] },
        { say: 'About two index steps per outer row instead of five comparisons: N × M becomes N × log M.', show: ['index nested loop', '#root', '#l0', '#l1'], para: 1,
          fx: [{ pulse: 'index nested loop', tone: 'good' }] },
      ],
      scene: { view: 'indexed', note: 'The index turns each inner scan into a direct lookup.' },
    },
    { // 3 — COST
      chapter: 'technique', short: 'Cost',
      title: 'The comparison count is the cost',
      body: [
        `Everything about a nested loop reduces to one number: how many inner probes it does. Plain nested loop: <b>|outer| × |inner|</b>. Indexed: <b>|outer| × log |inner|</b> plus the page fetches for the rows it actually finds.`,
        `That is why the optimizer cares so much about which table is the outer one — you want the <em>smaller</em> table on the outside, driving as few inner probes as possible.`,
      ],
      callout: { kind: 'insight', text: 'Put the smaller relation on the outside: fewer outer rows means fewer inner probes, and the inner probe is what costs.' },
      aside: [
        { kind: 'practice', text: `With an indexed inner, the dominant cost is often not comparisons but random <em>page fetches</em> for the matched rows — which is why Postgres weighs <code>random_page_cost</code> (default <b>4.0</b>, vs <b>1.0</b> for sequential) heavily when deciding whether a nested loop beats a hash join.` },
        { kind: 'gotcha', text: `The optimizer's outer/inner choice rests on its row estimate for the outer side. If it under-estimates outer rows, it picks nested loop and then does <em>far</em> more inner probes than planned — the single most common nested-loop performance trap.` },
      ],
      metrics: { rows: 20, pages: 9, latency: 60 },
      beats: [
        { say: 'Plain nested loop: every outer row probes every inner row. 4 × 5 = 20 probes.', show: ['#p00', '#p01', '#p02', '#p03', '#p04', '#p10', '#p11', '#p12', '#p13', '#p14', '#p20', '#p21', '#p22', '#p23', '#p24', '#p30', '#p31', '#p32', '#p33', '#p34', 'plain:'], para: 0,
          fx: [{ sweep: ['#p00', '#p01', '#p02', '#p03', '#p04', '#p10', '#p11', '#p12', '#p13', '#p14', '#p20', '#p21', '#p22', '#p23', '#p24', '#p30', '#p31', '#p32', '#p33', '#p34'], each: 110 }, { pulse: 'plain:', tone: 'bad' }] },
        { say: 'Indexed: each outer row costs about log M, roughly two index steps. 4 × 2 = 8.', show: ['#x00', '#x01', '#x10', '#x11', '#x20', '#x21', '#x30', '#x31', 'indexed:'], para: 0,
          fx: [{ sweep: ['#x00', '#x01', '#x10', '#x11', '#x20', '#x21', '#x30', '#x31'], each: 220 }, { pulse: 'indexed:', tone: 'good' }] },
        { say: 'Either way, each outer row drives its own probes, so the outer row count multiplies the cost.', show: ['#p00', '#p10', '#p20', '#p30', '#x00', '#x10', '#x20', '#x30'], para: 1,
          fx: [{ sweep: ['#p00', '#p10', '#p20', '#p30'], each: 350 }, { sweep: ['#x00', '#x10', '#x20', '#x30'], each: 350 }] },
        { say: 'So the optimizer puts the smaller table on the outside: fewer outer rows, fewer inner probes.', show: ['smaller table outside'], para: 1,
          fx: [{ pulse: 'smaller table outside', tone: 'good' }] },
      ],
      scene: { view: 'cost', note: 'Plain vs indexed: 20 comparisons versus 8.' },
    },
    { // 4 — WHEN
      chapter: 'tradeoff', short: 'When it wins',
      title: 'Brilliant small, hopeless big',
      body: [
        `A nested loop is the right call when the outer table is small and the inner is indexed — think "fetch the 3 orders for this one user." The engine reaches a handful of rows and stops.`,
        `It is the <em>wrong</em> call for two large tables with no useful index: the N × M blow-up turns a one-second query into an overnight job. There the optimizer reaches for a hash or sort-merge join instead.`,
      ],
      callout: { kind: 'warn', text: 'Great for small-outer + indexed-inner. For two big unindexed tables it is the slowest join there is — and a classic cause of a runaway query.' },
      aside: [
        { kind: 'practice', text: `Nested loop is also the plan that returns the <em>first</em> row soonest — it emits as it goes, needing no build or sort. For a <code>LIMIT 10</code> query over an indexed inner, that early output can beat a hash join even when the hash join's total cost is lower.` },
        { kind: 'tryit', text: `To confirm a runaway nested loop is the culprit, run <code>EXPLAIN ANALYZE</code> and look at the inner node's <code>loops=</code> count: a <code>loops</code> in the millions on a <code>Seq Scan</code> inner is the quadratic blow-up caught in the act.` },
      ],
      metrics: { rows: 8, pages: 3, latency: 12 },
      beats: [
        { say: 'Small outer, indexed inner: one user, id 7, looks itself up in the index on orders.', show: ['#w', '#widx', 'one user'], para: 0,
          fx: [{ fly: ['#w', '#widx'], kind: 'read', label: '7' }] },
        { say: 'The index leads straight to that user’s 3 orders. The engine reads them and stops.', show: ['#widx', '#wo0', '#wo1', '#wo2'], para: 0,
          fx: [{ fly: ['#widx', '#wo0'], kind: 'read' }, { fly: ['#widx', '#wo1'], kind: 'read' }, { fly: ['#widx', '#wo2'], kind: 'read' }, { tag: ['#wo1', '3 rows · done'], tone: 'good', below: true }] },
        { say: 'Two big tables, no index: every row of one is compared with every row of the other.', show: ['#g00', '#g01', '#g02', '#g03', '#g04', '#g05', '#g10', '#g11', '#g12', '#g13', '#g14', '#g15', '#g20', '#g21', '#g22', '#g23', '#g24', '#g25', '#g30', '#g31', '#g32', '#g33', '#g34', '#g35', '#g40', '#g41', '#g42', '#g43', '#g44', '#g45', '#g50', '#g51', '#g52', '#g53', '#g54', '#g55', 'two big tables'], para: 1,
          fx: [{ sweep: ['#g00', '#g01', '#g02', '#g03', '#g04', '#g05', '#g10', '#g11', '#g12', '#g13', '#g14', '#g15', '#g20', '#g21', '#g22', '#g23', '#g24', '#g25', '#g30', '#g31', '#g32', '#g33', '#g34', '#g35', '#g40', '#g41', '#g42', '#g43', '#g44', '#g45', '#g50', '#g51', '#g52', '#g53', '#g54', '#g55'], each: 70 }] },
        { say: 'That N × M blow-up turns a one-second query into an overnight job.', show: ['#g00', '#g01', '#g02', '#g03', '#g04', '#g05', '#g10', '#g11', '#g12', '#g13', '#g14', '#g15', '#g20', '#g21', '#g22', '#g23', '#g24', '#g25', '#g30', '#g31', '#g32', '#g33', '#g34', '#g35', '#g40', '#g41', '#g42', '#g43', '#g44', '#g45', '#g50', '#g51', '#g52', '#g53', '#g54', '#g55', 'a disaster'], para: 1,
          fx: [{ pulse: 'a disaster', tone: 'bad' }, { tag: ['#g05', 'N × M'], tone: 'bad' }] },
        { say: 'There the optimizer reaches for a hash join or sort-merge join instead.', show: ['reach for hash'], para: 1,
          fx: [{ pulse: 'reach for hash' }] },
      ],
      scene: { view: 'when', note: 'Small + indexed: a win. Big + unindexed: a disaster.' },
    },
    { // 5 — IN NUMBERS
      chapter: 'numbers', short: 'In numbers',
      title: 'Counting the inner scans',
      body: [
        `On disk, a nested loop is priced in <b>page I/Os</b>, and what matters is how many times the inner table is scanned. Done one outer page at a time, every page of users triggers a full scan of orders: <b>R&nbsp;+&nbsp;R&nbsp;×&nbsp;S</b>. A <span class="term">block nested loop</span> fills the memory budget with B&nbsp;−&nbsp;2 pages of users and scans orders once per block: <b>R&nbsp;+&nbsp;⌈R&nbsp;/&nbsp;(B&nbsp;−&nbsp;2)⌉&nbsp;×&nbsp;S</b>.`,
        `Give the join enough memory to hold all of users and orders is read just once, as cheap as any join can be. Starve it of memory and the inner scans multiply. Try shrinking B, then growing users, and compare against hash and sort-merge join.`,
      ],
      callout: { kind: 'insight', text: 'A nested loop costs one inner scan per outer block. Memory decides the number of blocks, so memory decides whether it is the best plan or the worst.' },
      calc: {
        title: 'users ⋈ orders: page I/O without an index',
        intro: `Pages are <b>8&nbsp;KB</b>; B is the join's memory in pages (512 pages = 4&nbsp;MB); the smaller table is the outer one. Same model as the hash-join and sort-merge lessons.`,
        inputs: [
          { id: 'r', label: 'users (R), pages', min: 10, max: 1000000, value: 1000, log: true, step: 1 },
          { id: 's', label: 'orders (S), pages', min: 10, max: 1000000, value: 10000, log: true, step: 1 },
          { id: 'b', label: 'Memory (B), pages', min: 3, max: 100000, value: 512, log: true, step: 1 },
        ],
        outputs: [
          { label: 'Block nested loop', value: v => JOIN_IO.blockNL(v.r, v.s, v.b), fmt: ioFmt,
            tone: v => (cheapest(v.r, v.s, v.b).io >= JOIN_IO.blockNL(v.r, v.s, v.b) ? 'good' : 'warn'), hint: 'page reads' },
          { label: 'Scans of the inner', value: v => Math.ceil(Math.min(v.r, v.s) / (v.b - 2)), fmt: fmt.int,
            hint: '⌈outer / (B − 2)⌉' },
          { label: 'Page-at-a-time loop', value: v => JOIN_IO.pageNL(v.r, v.s), fmt: ioFmt, tone: () => 'bad', hint: 'one inner scan per outer page' },
          { label: 'Hash or merge, best', value: v => Math.min(JOIN_IO.hash(v.r, v.s, v.b), JOIN_IO.sortMerge(v.r, v.s, v.b)), fmt: ioFmt },
        ],
        bars: {
          title: 'Page I/Os for each algorithm',
          log: true, fmt: ioFmt,
          items: v => [
            { label: 'Page-at-a-time NLJ', value: JOIN_IO.pageNL(v.r, v.s), tone: 'bad' },
            { label: 'Block nested loop', value: JOIN_IO.blockNL(v.r, v.s, v.b), tone: 'good' },
            { label: 'Hash join', value: JOIN_IO.hash(v.r, v.s, v.b), tone: 'warn' },
            { label: 'Sort-merge join', value: JOIN_IO.sortMerge(v.r, v.s, v.b), tone: 'warn' },
          ],
        },
        note: v => {
          const m = Math.min(v.r, v.s), scans = Math.ceil(m / (v.b - 2)), bnl = JOIN_IO.blockNL(v.r, v.s, v.b), best = cheapest(v.r, v.s, v.b);
          const head = scans === 1
            ? `The outer table (${fmt.int(m)} pages) fits in one block, so the inner is scanned once: <b>${ioFmt(bnl)}</b> I/Os.`
            : `The outer table needs <b>${fmt.int(scans)}</b> blocks, so the inner is scanned ${fmt.int(scans)} times: <b>${ioFmt(bnl)}</b> I/Os, versus <b>${ioFmt(JOIN_IO.pageNL(v.r, v.s))}</b> page at a time.`;
          const tail = best.io < bnl ? ` Here <b>${best.name}</b> is cheaper at <b>${ioFmt(best.io)}</b>.`
            : Math.min(JOIN_IO.hash(v.r, v.s, v.b), JOIN_IO.sortMerge(v.r, v.s, v.b)) === bnl ? ` That ties the best of hash and sort-merge.`
            : ` That beats both hash and sort-merge join.`;
          return head + tail;
        },
      },
      beats: [
        { say: 'Page at a time, every outer page sets off a full scan of the inner table.', show: ['#u1', '#c00', '#c01', '#c02', '#c03', '#c04', 'for u in users'], para: 0,
          fx: [{ sweep: ['#c00', '#c01', '#c02', '#c03', '#c04'], each: 300 }, { tag: ['#u1', '1 inner scan'], tone: 'warn' }] },
        { say: 'A block nested loop loads several outer pages at once and checks them all during a single inner scan.', show: ['#u1', '#u2', '#c00', '#c01', '#c02', '#c03', '#c04', '#c10', '#c11', '#c12', '#c13', '#c14'], para: 0,
          fx: [{ pulse: ['#u1', '#u2'], tone: 'info' }, { tag: ['#u2', 'one block'], tone: 'info' }, { sweep: ['#c00', '#c10', '#c01', '#c11', '#c02', '#c12', '#c03', '#c13', '#c04', '#c14'], each: 160 }] },
        { say: 'Fewer blocks, fewer scans: ⌈R / (B − 2)⌉ of them. If the outer fits in one block, the inner is read just once.', show: ['#u1', '#u2', '#u3', '#u4', 'N × M comparisons'], para: 1,
          fx: [{ tag: ['#u4', '⌈R / (B − 2)⌉ scans'], tone: 'good' }] },
      ],
      metrics: { rows: 8, pages: 3, latency: 12 },
      scene: { view: 'loops', note: 'Each outer block costs one full scan of the inner table.' },
    },
    { // 6 — MISCONCEPTION
      chapter: 'myth', short: 'Misconception',
      title: '“A nested loop is always the bad plan”',
      myth: {
        wrong: 'Seeing Nested Loop in a query plan means the optimizer made a mistake; hash or merge joins are always better.',
        right: 'With a small outer side and an index on the inner join key, an index nested loop is the cheapest join there is: it reads only the matching rows and never scans either table.',
        why: 'Ten outer rows × about 4 page reads each (index descent plus row fetch) is roughly 40 I/Os. A hash or merge join must read both tables in full: 11,000 pages at this lesson’s sizes. The nested loop also returns its first row immediately.',
      },
      body: [
        `The reputation comes from the runaway case: two big tables, no index, and an inner table scanned thousands of times. That plan really is a disaster, and it is the one people remember.`,
        `But most OLTP queries look like "this user's orders". There the outer side is a handful of rows and the inner has an index, so each outer row costs one short B-tree descent. Hash and merge joins cannot compete, because they read every page before they finish.`,
      ],
      callout: { kind: 'warn', text: 'Judge a Nested Loop by its inner side and its loop count: Index Scan with few loops is the best plan; Seq Scan with thousands of loops is the runaway.' },
      beats: [
        { say: 'The myth: a nested loop is always this, every row against every row.', show: ['#g00', '#g11', '#g22', '#g33', '#g44', '#g55', 'two big tables', 'a disaster'], para: 0,
          fx: [{ pulse: 'a disaster', tone: 'bad' }, { tag: ['two big tables', 'always?'], tone: 'warn', below: true }] },
        { say: 'But with a small outer and an index on orders.user_id, each outer row is one short index descent.', show: ['#w', '#widx', 'one user'], para: 1,
          fx: [{ fly: ['#w', '#widx'], kind: 'read', label: 'id 7' }] },
        { say: 'It fetches just the 3 matching orders: a handful of page reads, where a hash join would read every page of both tables.', show: ['#widx', '#wo0', '#wo1', '#wo2', 'a win'], para: 1,
          fx: [{ fly: ['#widx', '#wo0'], kind: 'read' }, { fly: ['#widx', '#wo1'], kind: 'read' }, { fly: ['#widx', '#wo2'], kind: 'read' }, { tag: ['#wo1', '~4 page reads'], tone: 'good', below: true }] },
        { say: 'Only the big, unindexed case needs hash or sort-merge.', show: ['reach for hash'], para: 1,
          fx: [{ pulse: 'reach for hash' }] },
      ],
      metrics: { rows: 8, pages: 3, latency: 12 },
      scene: { view: 'when', note: 'Small outer + indexed inner: the cheapest join there is.' },
    },
    { // 7 — RECAP
      chapter: 'recap', short: 'Recap',
      title: 'Simple, general, often slow',
      body: [
        `The nested loop join is the join of last resort and first choice at once: it handles <em>any</em> predicate and needs no setup, so it is always available — and with an indexed inner it is genuinely optimal for selective, small-outer joins.`,
        `Its weakness, the quadratic cost on large unindexed inputs, is exactly the gap the next two algorithms fill: <b>hash join</b> and <b>sort-merge join</b>.`,
      ],
      callout: { kind: 'insight', text: 'Always correct, no setup, great when indexed and selective. For big equi-joins, hand off to hash or sort-merge.' },
      aside: [
        { kind: 'practice', text: `Because it needs no equality and no memory for a build table, nested loop is every optimizer's guaranteed fallback: when hash join is disabled or impossible and nothing is sorted, this is the plan that still runs — correctly, if slowly.` },
        { kind: 'gotcha', text: `If a genuinely selective query is mysteriously doing a full inner scan, suspect the index is unusable for the predicate — a function on the column (<code>lower(email)</code>), an implicit cast, or a leading-column mismatch on a composite index.` },
      ],
      metrics: { rows: 8, pages: 3, latency: 12 },
      beats: [
        { say: 'Take an outer row, scan the inner, emit the matches, repeat. No setup, any predicate.', show: ['#u1', '#o1', '#o2', '#o3', '#o4', '#o5', 'any predicate'], para: 0,
          fx: [{ sweep: ['#o1', '#o2', '#o3', '#o4', '#o5'], each: 300 }, { pulse: 'any predicate', tone: 'good' }] },
        { say: 'Here id 1 meets o4 → 1, and one matched pair comes out.', show: ['#u1', '#o4', '#j0'], para: 0,
          fx: [{ fly: ['#o4', '#j0'], kind: 'flush' }, { grow: '#j0' }] },
        { say: 'With an index on the inner side and a small, selective outer, it is hard to beat.', show: ['#u1', '#j0'], para: 0,
          fx: [{ tag: ['#u1', 'small + indexed = fast'], tone: 'good' }] },
        { say: 'For big unindexed tables the N × M cost is the gap that hash join and sort-merge join fill.', show: ['big equi-join'], para: 1,
          fx: [{ pulse: 'big equi-join', tone: 'warn' }] },
      ],
      scene: { view: 'recap', note: 'One matched pair emitted — correct, and here, cheap.' },
    },
  ],
};
