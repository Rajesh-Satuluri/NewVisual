/* content/physical-plan.js — the "Physical Plan" lesson, as DATA.
   Same shape as content/dbms.js: each step is { chapter, short, title, body[],
   callout, changes?, metrics, scene }. `scene` is a view-snapshot consumed by
   db/physical-plan-scene.js. Rendered through the shared course shell. */

export const physicalPlanLesson = {
  id: 'physical-plan',
  title: 'Physical Plan',
  group: 'Query Engine',
  summary: 'The logical plan made runnable: every logical operator is assigned a concrete algorithm, turning the query into a tree of executable iterators the engine can actually run.',
  minutes: 9,
  level: 'intermediate',
  metrics: ['ops', 'cost', 'pages'],
  legend: ['read', 'write'],
  goals: [
    { text: 'Each logical operator is assigned a physical algorithm', step: 0 },
    { text: 'Table leaves become Seq Scans or Index Scans', step: 1 },
    { text: 'A join becomes Hash / Nested-Loop / Merge Join', step: 2 },
    { text: 'The plan is a tree of iterators that pull rows up', step: 3 },
    { text: 'Every operator is annotated with an estimated cost', step: 4 },
  ],

  check: {
    q: `<code>SELECT * FROM orders LIMIT 10</code> runs as a Seq Scan over a 50-million-row table, yet it returns almost instantly. Why?`,
    answer: 3,
    options: [
      { text: `The planner quietly swapped the Seq Scan for an Index Scan`, why: `The plan says Seq Scan, and with no WHERE clause there is nothing for an index to narrow down. The speed comes from somewhere else.` },
      { text: `The whole table happened to be cached in the buffer pool`, why: `Even from RAM, reading 50 million rows takes real time. The point is that most of them are never read at all.` },
      { text: `The scan reads every row, but LIMIT returns only ten of them`, why: `If the scan read everything first, it would not be instant. Rows are pulled on demand, so the rest are never fetched.` },
      { text: `The root stops pulling after ten rows, so the scan stops`, why: `Right. In the pull-based iterator model, rows are produced only on demand. Once LIMIT has ten, nothing pulls the scan again.` },
    ],
  },

  steps: [
    { // 0
      chapter: 'technique', short: 'Logical → physical',
      title: 'Give every operator an algorithm',
      body: [
        `The <span class="term">logical plan</span> says <em>what</em> result you want — join these, filter those, project that. It never says <em>how</em>. The <span class="term">physical plan</span> fills in the “how”: it walks the logical tree and assigns each node a concrete <b>algorithm</b>.`,
        `A logical <code>σ</code> becomes a filter operator; a logical <code>⋈</code> becomes a specific join algorithm; a table leaf becomes a specific way of reading the bytes. The shape is the same tree — now every node is runnable.`,
      ],
      callout: { kind: 'insight', text: 'Logical plan = what. Physical plan = how. Same tree, but each operator now names the exact algorithm the executor will run.' },
      aside: [
        { kind: 'tryit', text: `<code>EXPLAIN SELECT name FROM users JOIN orders ON users.id = orders.user_id;</code> prints the physical plan directly — node types like <code>Hash Join</code> and <code>Seq Scan</code>, each with a <code>cost=..</code> estimate the planner used to pick it.` },
        { kind: 'gotcha', text: `The physical tree is not always the same <em>shape</em> as the logical one: the planner may insert nodes with no logical counterpart — a <code>Sort</code> to feed a merge join, a <code>Materialize</code>, or <code>Gather</code> for parallel workers.` },
      ],
      metrics: { ops: 4, cost: 420, pages: 0 },
      scene: { view: 'convert', note: 'The logical tree on the left is rewritten into a runnable physical tree on the right.' },
    },
    { // 1
      chapter: 'technique', short: 'Access methods',
      title: 'How to read each table',
      body: [
        `The leaves of the plan are tables, and the first physical choice is the <span class="term">access method</span> — how to pull rows off disk. The two basics: a <b>Sequential Scan</b> reads every page of the table in order, and an <b>Index Scan</b> descends an index to fetch only the pages that can match.`,
        `Here <code>users</code> is read with a Seq Scan and <code>orders</code> with an Index Scan on <code>user_id</code>. Which is cheaper depends on how many rows actually qualify — the next lessons measure exactly that.`,
      ],
      callout: { kind: 'tip', text: 'Every table leaf resolves to an access method: Seq Scan (read it all) or Index Scan (jump to the matches). The optimizer picks per table, per query.' },
      aside: [
        { kind: 'practice', text: `PostgreSQL has more than two: beyond <code>Seq Scan</code> and <code>Index Scan</code> it can choose an <code>Index Only Scan</code> (answered entirely from the index) or a <code>Bitmap Heap Scan</code> that batches matching pages to read them in physical order.` },
        { kind: 'gotcha', text: `An index is not automatically a win. Past roughly a few percent of the table matching, a <code>Seq Scan</code> beats an <code>Index Scan</code> because random single-row fetches cost more than one sequential sweep — which is why the planner weighs selectivity, not just "is there an index".` },
      ],
      metrics: { ops: 4, cost: 300, pages: 0 },
      scene: { view: 'access', note: 'Each table leaf becomes a concrete scan: sequential or index.' },
    },
    { // 2
      chapter: 'technique', short: 'Join algorithms',
      title: 'How to combine two inputs',
      body: [
        `A logical join only states the condition (<code>users.id = orders.user_id</code>). The physical plan must pick an <span class="term">algorithm</span>. <b>Hash Join</b> builds a hash table on one side and probes it with the other — great for equality joins. <b>Nested-Loop Join</b> scans the inner side for every outer row — fine when one side is tiny. <b>Merge Join</b> walks two already-sorted inputs in lockstep.`,
        `Each has a different cost curve, so the choice is query-specific. For this join the planner picks a <b>Hash Join</b>.`,
      ],
      callout: { kind: 'insight', text: 'One logical ⋈ → three candidate physical operators. Hash, Nested-Loop and Merge Join each win in a different regime; cost decides.' },
      aside: [
        { kind: 'practice', text: `The regimes are concrete: <b>Nested-Loop</b> wins when the outer side is tiny and the inner has an index; <b>Hash Join</b> for large unsorted equality joins; <b>Merge Join</b> when both inputs already arrive sorted on the key, as from an index scan or a prior sort.` },
        { kind: 'gotcha', text: `A classic blow-up is a Nested-Loop chosen on a <em>bad row estimate</em>: the planner thought the outer side had 5 rows, it really has 5&nbsp;million, and the inner scan now runs millions of times. <code>EXPLAIN ANALYZE</code>'s estimated-vs-actual rows is where you catch it.` },
      ],
      metrics: { ops: 4, cost: 260, pages: 0 },
      scene: { view: 'join', note: 'The logical join resolves to one of three join algorithms.' },
    },
    { // 3
      chapter: 'technique', short: 'Iterators',
      title: 'A tree of pull-based iterators',
      body: [
        `The physical plan is executed as a tree of <span class="term">iterators</span>. Each operator exposes the same tiny interface — <code>open</code>, <code>next</code>, <code>close</code> — and pulls rows from its children one at a time. This is the classic <b>Volcano</b> (iterator) model.`,
        `The root is asked for a row; it asks its child, which asks <em>its</em> child, all the way down to the scans. Rows flow <b>up</b> the tree on demand, so the engine never has to materialize the whole intermediate result at once.`,
      ],
      callout: { kind: 'tip', text: 'open / next / close on every operator. The root pulls; each node pulls from its children. Rows stream up the tree, one at a time.' },
      aside: [
        { kind: 'practice', text: `The pull model is why <code>LIMIT 10</code> can return almost instantly over a huge table: the root stops calling <code>next</code> after ten rows, so the scans below it never read the rest — execution is demand-driven, not eager.` },
        { kind: 'gotcha', text: `One-row-at-a-time has a CPU cost: a <code>next()</code> call per row per operator adds up, so modern engines like DuckDB and Spark switch to <span class="term">vectorized</span> (batch) or compiled execution to amortize that per-row overhead.` },
      ],
      metrics: { ops: 5, cost: 260, pages: 4 },
      scene: { view: 'iterators', note: 'Each operator pulls rows from its children — rows stream up the tree.' },
    },
    { // 4
      chapter: 'technique', short: 'Cost',
      title: 'Annotate every node with a cost',
      body: [
        `Before it commits, the planner tags each physical operator with an <span class="term">estimated cost</span> — a number blending the disk pages it will read and the CPU it will burn. A node’s cost includes the cost of its children, so the <b>root’s cost is the whole plan’s cost</b>.`,
        `These numbers are how two candidate plans get compared. Change an access method or a join algorithm and the costs shift — which is exactly the lever query optimization pulls in the next lessons.`,
      ],
      callout: { kind: 'insight', text: 'Cost rolls up the tree: each operator’s estimate includes its children, so the root carries the total. That single number is what the optimizer minimizes.' },
      aside: [
        { kind: 'practice', text: `PostgreSQL's cost is in abstract page-fetch units, tuned by planner constants: <code>seq_page_cost</code> defaults to 1.0 and <code>random_page_cost</code> to 4.0 — the 4&times; gap is the model's assumption that random I/O is far dearer than sequential.` },
        { kind: 'gotcha', text: `<code>EXPLAIN</code> shows a two-number cost like <code>cost=0.00..431.00</code>: the first is the <em>startup</em> cost before the first row, the second the total. A plan can have a higher total but lower startup — which is exactly what a <code>LIMIT</code> query prefers.` },
      ],
      metrics: { ops: 5, cost: 260, pages: 12 },
      scene: { view: 'cost', note: 'Each operator carries an estimated cost; the root’s cost is the plan’s cost.' },
    },
    { // 5
      chapter: 'recap', short: 'Recap',
      title: 'The plan the executor runs',
      body: [
        `The physical plan is the end of planning and the start of execution. It is a concrete, cost-annotated tree of iterators: scans at the leaves, join and filter and project algorithms above, a single root that yields the answer.`,
        `Everything downstream — the executor, <code>EXPLAIN ANALYZE</code>, parallelism — operates on this tree. Everything upstream — optimization, cost-based search — exists to choose a <em>good</em> one.`,
      ],
      callout: { kind: 'insight', text: 'Scans → joins → filter → project, each an iterator with a cost. The physical plan is literally what runs; the optimizer’s whole job is to pick a cheap one.' },
      aside: [
        { kind: 'tryit', text: `For the machine-readable form, run <code>EXPLAIN (VERBOSE, FORMAT JSON) &lt;query&gt;</code>: every node, its chosen algorithm, output columns and cost come back as nested JSON — handy for feeding a plan into tooling instead of eyeballing text.` },
        { kind: 'gotcha', text: `Planning the perfect physical plan isn't free, so for repeated queries PostgreSQL can cache one: a prepared statement may switch to a reusable <em>generic plan</em> after about five executions (tunable via <code>plan_cache_mode</code>), trading a possibly-better custom plan for skipping the search.` },
      ],
      metrics: { ops: 5, cost: 260, pages: 12 },
      scene: { view: 'recap', note: 'A runnable, cost-annotated tree of iterators — ready for the executor.' },
    },
  ],
};
