/* content/index-scan.js — "Seq Scan vs Index Scan" lesson, as DATA.
   Same shape as content/dbms.js; rendered through the shared course shell.
   Scene snapshots are consumed by db/index-scan-scene.js. */

export const indexScanLesson = {
  id: 'index-scan',
  title: 'Seq Scan vs Index Scan',
  group: 'Query Engine',
  summary: 'To find the rows a query wants, the engine can read the whole table or jump straight to them through an index — and the right choice depends entirely on how many rows match.',
  minutes: 9,
  level: 'intermediate',
  metrics: ['rows', 'pages', 'latency'],
  legend: ['read', 'write'],
  goals: [
    { text: 'The two access paths: sequential scan vs index scan', step: 0 },
    { text: 'What an index actually is — a sorted key → location map', step: 1 },
    { text: 'How an index scan fetches only the pages it needs', step: 2 },
    { text: 'Selectivity: why an index can be the wrong choice', step: 3 },
    { text: 'How the optimizer picks between them by cost', step: 4 },
  ],

  check: {
    q: `<code>orders</code> has an index on <code>status</code>, and <code>WHERE status = 'paid'</code> matches about 90% of rows. The optimizer picks a Seq Scan. Why?`,
    answer: 3,
    options: [
      { text: `The index must be corrupt or missing statistics`, why: `Nothing is broken. With fresh statistics the optimizer would make exactly this choice for a filter this unselective.` },
      { text: `The optimizer always prefers a Seq Scan for text columns`, why: `Column type is not the deciding factor. The same column would get an Index Scan for a value that matched a handful of rows.` },
      { text: `The index stores only keys, so it cannot return whole rows`, why: `An index scan follows each entry to its heap page to fetch the rest of the row. That is possible here, just slower.` },
      { text: `The index would touch nearly every page, in random order`, why: `Right. With low selectivity the index’s random fetches touch almost the whole table, and one sequential sweep is cheaper.` },
    ],
  },

  steps: [
    { // 0 — two ways in
      chapter: 'technique', short: 'Two ways in',
      title: 'Two ways to reach the same rows',
      body: [
        `Our query filters <code>orders.total &gt; 100</code>. To find those rows the engine has a choice. A <span class="term">sequential scan</span> walks the whole <code>orders</code> table, page by page, and checks every row. An <span class="term">index scan</span> instead jumps through a pre-built index straight to the matching rows.`,
        `Both return exactly the same answer. They differ only in <b>how much they read</b> to get there — and that difference can be a thousandfold.`,
      ],
      callout: { kind: 'insight', text: 'Access path = how a table is read. Same rows out, wildly different work in. Choosing the path is one of the optimizer’s biggest jobs.' },
      aside: [
        { kind: 'practice', text: `PostgreSQL names these paths in <code>EXPLAIN</code>: <code>Seq Scan</code>, <code>Index Scan</code>, <code>Index Only Scan</code>, and <code>Bitmap Heap Scan</code>. Reading the node name tells you which path the planner chose.` },
        { kind: 'gotcha', text: `An index scan isn't automatically fewer page reads: fetching matching rows in <em>index</em> order hits the heap in random order. That's why <code>Bitmap Heap Scan</code> exists — it sorts the matching page locations first to read them sequentially.` },
      ],
      metrics: { rows: 1, pages: 8, latency: 40 },
      scene: { view: 'twoways', note: 'One filter, two ways to answer it: scan everything, or jump via an index.' },
    },
    { // 1 — the index
      chapter: 'technique', short: 'The index',
      title: 'An index is a sorted map',
      body: [
        `An <span class="term">index</span> on <code>orders.total</code> is a separate, <b>sorted</b> structure — usually a B+Tree — that maps each key value to the <em>location</em> of its row (which page it lives on).`,
        `Because it is kept in sorted order, you can descend it like a phone book: a handful of pointer hops takes you from the root to exactly the keys you want, without ever touching the table itself.`,
      ],
      callout: { kind: 'tip', text: 'An index trades space and write cost for order. Sorted keys turn “find the matching rows” from a search of the whole table into a few guided hops.' },
      aside: [
        { kind: 'practice', text: `PostgreSQL's default index type is a B-tree, but it also ships <code>hash</code>, <code>GiST</code>, <code>GIN</code> (for arrays/JSONB/full-text) and <code>BRIN</code> (for huge, naturally-ordered tables) — different sorted or summarized structures for different workloads.` },
        { kind: 'gotcha', text: `The index entry stores only the key and a row location (a <code>ctid</code>/TID in PostgreSQL). To read any <em>other</em> column the engine must still visit the heap page — unless the scan can be satisfied from the index alone.` },
      ],
      metrics: { rows: 1, pages: 8, latency: 40 },
      scene: { view: 'index', note: 'The index: a sorted B+Tree mapping key values to row locations.' },
    },
    { // 2 — index scan
      chapter: 'technique', short: 'Index scan',
      title: 'Fetch only the pages you need',
      body: [
        `An index scan descends the tree to the first matching key, then follows the index to each qualifying row and fetches <b>only those pages</b> from disk. For a selective filter that might be two pages instead of eight — or two out of ten million.`,
        `The table itself is never fully read. Most pages are skipped entirely, so the I/O cost tracks the number of <em>matching</em> rows, not the table’s size.`,
      ],
      callout: { kind: 'insight', text: 'Index scan cost scales with rows matched, not rows stored. That is the whole reason indexes exist.' },
      aside: [
        { kind: 'practice', text: `An <code>Index Only Scan</code> skips the heap entirely when every needed column lives in the index and the page is marked all-visible. A <em>covering</em> index with <code>INCLUDE (col, …)</code> adds extra payload columns precisely to enable this.` },
        { kind: 'gotcha', text: `Index-only scans still fall back to the heap for rows whose page isn't all-visible in the <span class="term">visibility map</span>. Right after heavy writes, before <code>VACUUM</code> runs, <code>Heap Fetches</code> in <code>EXPLAIN ANALYZE</code> jumps and the "index-only" win shrinks.` },
      ],
      changes: ['~ descend index to matching keys', '+ fetch only qualifying pages', '- skip the rest of the table'],
      metrics: { rows: 1, pages: 2, latency: 4 },
      scene: { view: 'indexscan', note: 'Descend the index, fetch two pages, skip the other six.' },
    },
    { // 3 — selectivity
      chapter: 'technique', short: 'Selectivity',
      title: 'When the index is the wrong choice',
      body: [
        `Indexes are not always a win. <span class="term">Selectivity</span> is the fraction of rows a filter keeps. When <em>few</em> rows match, the index’s guided hops crush a full scan. But when <em>most</em> rows match, the index visits nearly every page anyway — in <b>random</b> order, which is far slower than reading the table <b>sequentially</b>.`,
        `Past a crossover point (often around 5–10% of rows) a plain sequential scan actually wins, because sequential I/O is cheap and skipping nothing beats jumping everywhere.`,
      ],
      callout: { kind: 'warn', text: 'Low selectivity (most rows match) favours a seq scan; high selectivity (few rows match) favours an index. An index on a column everyone matches is dead weight.' },
      aside: [
        { kind: 'practice', text: `In PostgreSQL the exact crossover is set by the cost model — <code>random_page_cost</code> (default 4.0) against <code>seq_page_cost</code> (default 1.0) — which is why the "5–10%" rule of thumb shifts once you tune those for SSD storage.` },
        { kind: 'gotcha', text: `For <em>medium</em> selectivity the planner often picks a <code>Bitmap Heap Scan</code>: it collects all matching row locations, sorts them, then reads heap pages in physical order — bridging the gap between a point index scan and a full seq scan.` },
      ],
      metrics: { rows: 1, pages: 2, latency: 4 },
      scene: { view: 'selectivity', note: 'Few rows match → index wins. Most rows match → sequential scan wins.' },
    },
    { // 4 — the optimizer chooses
      chapter: 'technique', short: 'Optimizer picks',
      title: 'The optimizer picks by cost',
      body: [
        `You don’t choose the access path — the optimizer does, per query. Using table statistics it <b>estimates</b> how many rows the filter will keep, then prices both plans: the index scan’s guided page fetches versus the seq scan’s full sweep.`,
        `Whichever estimated cost is lower wins. The same query against the same table can pick an index one day and a scan the next, as the data — and the statistics — change.`,
      ],
      callout: { kind: 'tip', text: 'Give the optimizer good statistics and it routes each query to the cheaper path automatically. Stale statistics are how you end up with an accidental full scan.' },
      aside: [
        { kind: 'tryit', text: `See what the planner weighed: run <code>EXPLAIN</code> for the estimated cost of the chosen path, then <code>SET enable_indexscan = off;</code> and run it again to read off what the seq-scan alternative would have cost.` },
        { kind: 'gotcha', text: `The estimate rides on the row count and histograms that <code>ANALYZE</code> maintains (autovacuum refreshes them periodically). After a bulk load, run <code>ANALYZE</code> yourself — until you do, the planner is costing against the <em>old</em> table.` },
      ],
      metrics: { rows: 1, pages: 2, latency: 4 },
      scene: { view: 'choose', note: 'Estimate both costs, take the cheaper path.' },
    },
    { // 5 — recap
      chapter: 'recap', short: 'Recap',
      title: 'Pay for the index, save on reads',
      body: [
        `A sequential scan is simple and reads everything; an index scan is guided and reads almost nothing — <em>when</em> the filter is selective. An index costs extra space and slows every write that must keep it up to date, in exchange for turning selective reads from table-sized work into a few hops.`,
        `Every access-method decision in the engine is this same trade, and it is why the next lessons dig into how indexes are built, costed, and chosen.`,
      ],
      callout: { kind: 'insight', text: 'Seq scan: cheap per page, reads all. Index scan: cheap per match, needs selectivity. The optimizer trades between them on every query.' },
      aside: [
        { kind: 'practice', text: `Every index adds write amplification: each <code>INSERT</code>, and any <code>UPDATE</code> touching an indexed column, must also maintain the index. That write cost — not just disk space — is the real reason over-indexing hurts write-heavy tables.` },
        { kind: 'gotcha', text: `PostgreSQL's <span class="term">HOT</span> updates can skip index maintenance entirely when no indexed column changes and the new tuple fits on the same page — which is why a lower <code>fillfactor</code> can speed up update-heavy tables.` },
      ],
      metrics: { rows: 1, pages: 2, latency: 4 },
      scene: { view: 'recap', note: 'Index = fast selective reads, paid for in space and write cost.' },
    },
  ],
};
