/* content/sort-merge-join.js — the "Sort-Merge Join" lesson, as DATA.
   Same shape as content/dbms.js: each step is { chapter, short, title, body[],
   callout, changes?, metrics, scene }. `scene` is a view-snapshot consumed by
   db/sort-merge-join-scene.js. Rendered through the shared course shell. */

export const sortMergeJoinLesson = {
  id: 'sort-merge-join',
  title: 'Sort-Merge Join',
  group: 'Query Engine',
  summary: 'Join two relations by first sorting both on the join key, then walking them in lockstep with a pair of cursors — a single linear pass once they are ordered.',
  minutes: 9,
  level: 'intermediate',
  metrics: ['rows', 'memory', 'latency'],
  legend: ['read', 'write'],
  goals: [
    { text: 'The two phases: sort both inputs, then merge', step: 0 },
    { text: 'How the sort phase works (and spills)', step: 1 },
    { text: 'The lockstep merge that emits matches', step: 2 },
    { text: 'Why pre-sorted inputs make it nearly free', step: 3 },
    { text: 'When sort-merge is the right join', step: 4 },
  ],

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
      scene: { view: 'when', note: 'Range joins and sorted output favour sort-merge; small unsorted equi-joins favour hashing.' },
    },
    { // 5 — RECAP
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
      scene: { view: 'recap', note: 'Sort-merge join: an up-front sort buys a linear merge.' },
    },
  ],
};
