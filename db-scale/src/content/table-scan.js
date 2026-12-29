/* content/table-scan.js — the "Table Scan" lesson, as DATA.
   Same shape as content/dbms.js: each step is { chapter, short, title, body[],
   callout, changes?, metrics, scene }. `scene` is a view-snapshot consumed by
   db/table-scan-scene.js. Rendered through the shared course shell. */

export const tableScanLesson = {
  id: 'table-scan',
  title: 'Table Scan',
  group: 'Query Engine',
  summary: 'The simplest access method of all — read every page of the table, top to bottom, and filter the rows as you go. Sometimes it is exactly the right plan; sometimes it is the worst one.',
  minutes: 8,
  level: 'beginner',
  metrics: ['rows', 'pages', 'latency'],
  legend: ['read', 'write'],
  goals: [
    { text: 'A sequential scan reads the whole table, page by page', step: 0 },
    { text: 'Disk I/O happens in pages, not single rows', step: 1 },
    { text: 'The filter runs <em>after</em> each row is read', step: 2 },
    { text: 'When a full scan is the optimal plan', step: 3 },
    { text: 'When a full scan is disastrously wasteful', step: 4 },
  ],

  check: {
    q: `<code>SELECT * FROM orders WHERE id = 42</code> runs as a Seq Scan over a 10-million-row table with no index on id. How much of the table does it read?`,
    answer: 1,
    options: [
      { text: `Only the page holding id 42, since the filter says where to look`, why: `A scan has no way to know where id 42 lives. Only an index maps a key to its page.` },
      { text: `Every page: each row is read before the filter checks it`, why: `Right. A scan reads first and filters second, so the work is proportional to the table’s size, not to the one row returned.` },
      { text: `Pages until it finds id 42, then it stops early`, why: `Nothing tells the scan that only one row can match, so it keeps going to the last page.` },
      { text: `Only the rows near 42, because the table is kept sorted by id`, why: `A heap table has no order the scan can rely on. Jumping to a key range is what an index is for.` },
    ],
  },

  steps: [
    { // 0 — read everything
      chapter: 'technique', short: 'Read everything',
      title: 'Read the whole table, in order',
      body: [
        `The most basic way to answer <code>WHERE total &gt; 100</code> is to look at <em>every</em> row. A <span class="term">sequential scan</span> (a “seq scan” or full table scan) walks the <code>orders</code> table from its first page to its last, handing every row up to the query.`,
        `There is no cleverness here and nothing to maintain — the engine just reads the table front to back. That simplicity is exactly why every database can always fall back to a scan.`,
      ],
      callout: { kind: 'tip', text: 'A sequential scan is the universal access method: no index required, always available, cost proportional to the size of the table.' },
      aside: [
        { kind: 'practice', text: `PostgreSQL labels this node <code>Seq Scan</code> in <code>EXPLAIN</code>, and it is the fallback whenever no index applies or the statistics say most of the table will be read.` },
        { kind: 'gotcha', text: `A big <code>Seq Scan</code> would evict the whole buffer pool, so PostgreSQL reads large tables through a small <em>ring buffer</em> instead of caching every page — one reason a huge scan doesn't warm the cache the way you might expect.` },
      ],
      metrics: { rows: 2000, pages: 8, latency: 40 },
      scene: { view: 'seq', note: 'The scan sweeps every page of the table, left to right.' },
    },
    { // 1 — pages not rows
      chapter: 'technique', short: 'Pages, not rows',
      title: 'The unit of I/O is a page',
      body: [
        `Disks and SSDs do not hand back one row at a time. Storage is divided into fixed-size <span class="term">pages</span> (commonly 8&nbsp;KB), and the engine reads a <em>whole page</em> into the <b>buffer pool</b>, then iterates the rows packed inside it.`,
        `So the real cost of a scan is the number of <b>pages</b> it touches, not the number of rows. A thousand tiny rows on one page is one read; a thousand fat rows across a thousand pages is a thousand reads.`,
      ],
      callout: { kind: 'insight', text: 'Count pages, not rows. The whole of storage-engine design is about reading fewer pages to answer the same question.' },
      aside: [
        { kind: 'practice', text: `PostgreSQL's default page is 8&nbsp;KB (the compile-time <code>BLCKSZ</code>); MySQL's InnoDB uses 16&nbsp;KB. The engine always reads a whole page, then iterates the tuples packed inside it.` },
        { kind: 'gotcha', text: `Pages read &ne; rows: a bloated table full of dead tuples (updates/deletes not yet reclaimed by <code>VACUUM</code>) reads <em>more</em> pages for the same live rows, so scan cost creeps up until the table is vacuumed.` },
      ],
      metrics: { rows: 2000, pages: 8, latency: 40 },
      scene: { view: 'pages', note: 'Whole pages are read into the buffer pool; rows live inside them.' },
    },
    { // 2 — filter after read
      chapter: 'technique', short: 'Filter after',
      title: 'Every row is read, then filtered',
      body: [
        `The <code>WHERE</code> clause becomes a <span class="term">σ</span> (selection) that runs <em>after</em> a row has already been read off its page. The scan pays the full read cost for every row and only then decides whether to keep it.`,
        `If the predicate matches almost everything, little is wasted. If it matches almost nothing, the engine has read the entire table only to throw nearly all of it away.`,
      ],
      callout: { kind: 'warn', text: 'A scan reads first and filters second. Rows that fail the predicate still cost a read — the filter saves CPU on later operators, not I/O here.' },
      aside: [
        { kind: 'tryit', text: `Run <code>EXPLAIN ANALYZE</code> on a selective <code>WHERE</code> over a big table: the <code>Seq Scan</code> node prints <code>Rows Removed by Filter: N</code> — those are rows read off their page only to be thrown away.` },
        { kind: 'gotcha', text: `Filtering after the read saves no I/O here; the page was already fetched. Only an index, or partition pruning, can avoid reading the page in the first place.` },
      ],
      metrics: { rows: 2000, pages: 8, latency: 44 },
      scene: { view: 'filter', note: 'σ is applied to every row — most are read, then discarded.' },
    },
    { // 3 — when it's fine
      chapter: 'technique', short: 'When it fits',
      title: 'When a scan is the right plan',
      body: [
        `Scanning is not a mistake — often it is <em>optimal</em>. If the table is small, it fits in a handful of pages and an index would only add overhead. If the query touches most of the rows anyway (a report, an aggregate over the whole table), you were going to read every page regardless.`,
        `In those cases a sequential scan is also the <b>fastest</b> plan, because it reads pages in physical order — the cheapest possible disk access pattern.`,
      ],
      callout: { kind: 'tip', text: 'Small table, or a query that reads most of it → a sequential scan wins. Sequential I/O is far cheaper per page than the random I/O an index incurs.' },
      aside: [
        { kind: 'practice', text: `PostgreSQL's planner typically flips to a seq scan once a query is estimated to touch more than roughly 5–10% of the rows, because the random heap I/O an index incurs outweighs a straight sequential sweep.` },
        { kind: 'gotcha', text: `The crossover is driven by <code>seq_page_cost</code> (default 1.0) versus <code>random_page_cost</code> (default 4.0). On SSDs people lower <code>random_page_cost</code> toward 1.1 so index scans win at lower selectivity.` },
      ],
      metrics: { rows: 2000, pages: 8, latency: 38 },
      scene: { view: 'whenok', note: 'Most rows match — reading every page in order is optimal.' },
    },
    { // 4 — when it hurts
      chapter: 'technique', short: 'When it hurts',
      title: 'When a scan is disastrous',
      body: [
        `Now ask for a single customer out of ten million: <code>WHERE id = 42</code>. A sequential scan still reads <em>the entire table</em> — every page, every row — to return one record. The work is proportional to the data size, not the answer size.`,
        `This is the classic “why is my query slow?” — a full scan on a huge, highly selective lookup. It is the problem that indexes exist to solve, which is the very next lesson.`,
      ],
      callout: { kind: 'warn', text: 'Finding a needle by reading the whole haystack. When few rows match a large table, a full scan is the wrong plan — you need an index.' },
      aside: [
        { kind: 'practice', text: `This is the textbook missing-index symptom: a B-tree index on the lookup column turns the <code>Seq Scan</code> into an <code>Index Scan</code> that reads a handful of pages instead of the whole table.` },
        { kind: 'tryit', text: `Try it: <code>EXPLAIN SELECT * FROM orders WHERE id = 42;</code> then <code>CREATE INDEX ON orders(id);</code> and run the <code>EXPLAIN</code> again — the node changes from <code>Seq Scan</code> to <code>Index Scan</code> and the estimated cost collapses.` },
      ],
      metrics: { rows: 10000000, pages: 40000, latency: 9200 },
      scene: { view: 'whenbad', note: 'Forty thousand pages read to return a single row.' },
    },
    { // 5 — recap
      chapter: 'recap', short: 'Recap',
      title: 'Simple, and sometimes right',
      body: [
        `A sequential scan is the engine’s baseline: read every page in order, filter as you go. Its cost is the size of the table, so it shines when you need most of the table and sequential I/O is cheap — and it collapses when you need almost none of it.`,
        `The optimizer’s job is to know which case it is in. To give it a better option for the selective case, the database can build an <b>index</b> — exactly where we go next.`,
      ],
      callout: { kind: 'insight', text: 'Scan cost ∝ table size. Great for big, unselective reads; terrible for needle-in-haystack lookups. The index is the alternative.' },
      aside: [
        { kind: 'practice', text: `The planner's scan-versus-index choice rests on stats that <code>ANALYZE</code> (and autovacuum's analyze) refresh. Stale statistics after a big data load are a classic cause of an accidental full scan.` },
        { kind: 'gotcha', text: `Setting <code>enable_seqscan = off</code> doesn't remove the option — PostgreSQL just adds a large penalty to its cost, so it can still pick a seq scan when no index applies. It's a diagnostic knob, not a hard switch.` },
      ],
      metrics: { rows: 2000, pages: 8, latency: 40 },
      scene: { view: 'recap', note: 'Read it all, filter as you go — the universal fallback plan.' },
    },
  ],
};
