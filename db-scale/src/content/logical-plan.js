/* content/logical-plan.js — the "Logical Plan" lesson, as DATA.
   Same shape as content/dbms.js: each step is { chapter, short, title, body[],
   callout, changes?, metrics, scene }. `scene` is a view-snapshot consumed by
   db/logical-plan-scene.js. Rendered through the shared course shell. */

export const logicalPlanLesson = {
  id: 'logical-plan',
  title: 'Logical Plan',
  group: 'Query Engine',
  summary: 'Once the query is parsed and validated, the engine turns the bound AST into a relational-algebra tree — a precise statement of what result is wanted that still says nothing about how to compute it.',
  minutes: 8,
  level: 'intermediate',
  metrics: ['ops', 'nodes', 'rows'],
  legend: ['read', 'write'],
  goals: [
    { text: 'How a bound AST becomes a relational-algebra tree', step: 0 },
    { text: 'The operator nodes σ, π, ⋈ and their table leaves', step: 1 },
    { text: 'Why the logical plan is declarative — <em>what</em>, not <em>how</em>', step: 2 },
    { text: 'Equivalent plans: many tree shapes, one answer', step: 3 },
    { text: 'Why no access method or join algorithm is chosen yet', step: 4 },
  ],

  check: {
    q: `A colleague looks at the logical plan <code>users ⋈ orders</code> and asks whether the join will be a hash join. What does the logical plan tell you?`,
    answer: 1,
    options: [
      { text: `Yes: an equality condition always becomes a hash join`, why: `Hash join is often a good fit for equality, but choosing it is the physical planner’s job, made later on cost.` },
      { text: `Nothing yet: it states the result, not the algorithm`, why: `Right. A logical plan is declarative: ⋈ names a relation to produce, and the join algorithm is left open for the physical plan.` },
      { text: `It is a nested-loop join until the optimizer replaces it`, why: `There is no default algorithm hiding in a logical ⋈. No access method or join algorithm has been chosen at this stage.` },
      { text: `It is a merge join, because JOIN … ON maps to merge join`, why: `SQL syntax does not dictate the algorithm. The same JOIN can become a hash, merge or nested-loop join depending on cost.` },
    ],
  },

  steps: [
    { // 0 — AST → algebra
      chapter: 'technique', short: 'AST → algebra',
      title: 'From a validated tree to an algebra tree',
      body: [
        `The analyzer handed us an <span class="term">AST</span> whose every name is resolved and type-checked. The planner now rewrites it into a <span class="term">logical plan</span>: a tree of <b>relational-algebra operators</b>.`,
        `Each SQL idea maps to an operator — a join clause becomes <code>⋈</code>, a <code>WHERE</code> becomes a selection <code>σ</code>, a <code>SELECT</code> list becomes a projection <code>π</code>. The messy, keyword-laden AST collapses into a handful of clean nodes.`,
      ],
      callout: { kind: 'insight', text: 'The logical plan is relational algebra: a small, exact set of operators that take relations in and give a relation out — so they compose into a tree.' },
      aside: [
        { kind: 'practice', text: `Spark's Catalyst makes this stage visible: <code>df.explain(true)</code> prints the <em>Parsed</em>, <em>Analyzed</em>, <em>Optimized Logical Plan</em> and only then the physical plan, so you can watch the algebra tree before any execution strategy is chosen.` },
        { kind: 'gotcha', text: `The mapping from SQL to operators is not always one clause, one node: <code>GROUP BY</code> plus aggregates, <code>DISTINCT</code>, and window functions each expand into their own operators, so a short query can produce more algebra nodes than it has clauses.` },
      ],
      changes: ['+ relational-algebra tree', '~ AST nodes → operator nodes', '- SQL keywords & punctuation'],
      metrics: { ops: 0, nodes: 9, rows: 142 },
      scene: { view: 'convert', note: 'The bound AST on the left is rewritten into the algebra tree on the right.' },
    },
    { // 1 — operators
      chapter: 'technique', short: 'Operators',
      title: 'Three operators, two table leaves',
      body: [
        `Read the tree bottom-up. The <b>leaves</b> are the base tables, <code>users</code> and <code>orders</code>. Above them, <code>⋈</code> <b>joins</b> the two relations on <code>users.id = orders.user_id</code>.`,
        `The selection <code>σ</code> keeps only rows where <code>total > 100</code>, and the projection <code>π</code> keeps only the <code>name</code> column. The result of each operator feeds straight into the one above it.`,
      ],
      callout: { kind: 'tip', text: 'σ selects rows · π projects columns · ⋈ joins relations. Every node consumes relations and produces a relation — that closure is what lets them stack.' },
      aside: [
        { kind: 'practice', text: `That "relation in, relation out" closure is the same property that makes SQL subqueries and CTEs composable: a derived table is just another operator subtree you can plug in wherever a relation is expected.` },
        { kind: 'gotcha', text: `Textbook relational algebra works on <em>sets</em>, but SQL tables are <b>multisets</b> (bags) that keep duplicates. That is why <code>UNION</code> dedupes but <code>UNION&nbsp;ALL</code> doesn't — real logical plans carry bag semantics the pure algebra glosses over.` },
      ],
      changes: ['+ ⋈ join leaves', '+ σ selection', '+ π projection'],
      metrics: { ops: 3, nodes: 5, rows: 142 },
      scene: { view: 'operators', note: 'A tree of σ, π and ⋈ over the users and orders leaves.' },
    },
    { // 2 — declarative
      chapter: 'technique', short: 'What, not how',
      title: 'The logical plan is declarative',
      body: [
        `Notice what the tree does <em>not</em> say. It does not say whether <code>users</code> is read by a sequential scan or an index. It does not say whether <code>⋈</code> is a hash join, a nested-loop join, or a merge join.`,
        `A logical plan describes the <b>result</b>, not the procedure. It is still algebra: a specification of <em>what</em> relation to produce, leaving every <em>how</em> decision to the next stage.`,
      ],
      callout: { kind: 'insight', text: 'Logical = declarative. The plan pins down the answer and nothing else, which is exactly why the optimizer has room to be clever.' },
      aside: [
        { kind: 'practice', text: `This "what, not how" separation is the whole reason SQL is portable: the same logical plan can be executed by a row store, a column store, or a distributed engine, each choosing wildly different physical operators for the identical algebra.` },
        { kind: 'gotcha', text: `Declarative is not <em>order-free</em> for outer joins: an inner <code>⋈</code> is commutative and associative, but a <code>LEFT&nbsp;JOIN</code> is not, so the logical plan must still pin down the outer-join structure even while leaving every algorithm open.` },
      ],
      metrics: { ops: 3, nodes: 5, rows: 142 },
      scene: { view: 'declarative', note: 'Same tree — a statement of what, with every how still open.' },
    },
    { // 3 — equivalences
      chapter: 'technique', short: 'Equivalent trees',
      title: 'Many trees, one answer',
      body: [
        `Because the operators obey algebraic laws, the same query has <b>many equivalent logical plans</b>. You can push the selection <code>σ</code> <em>below</em> the join so rows are filtered <em>before</em> they are joined, and the final result is identical.`,
        `These rewrites can change the cost by orders of magnitude while leaving the answer untouched. Filtering early here cuts the rows entering the join from 142 down to 38.`,
      ],
      callout: { kind: 'tip', text: 'Equivalence rules (predicate pushdown, projection pushdown, join reordering) rewrite the tree without changing its result. This freedom is the optimizer’s whole playground.' },
      aside: [
        { kind: 'practice', text: `Pushing <code>σ</code> below the join is <span class="term">predicate pushdown</span>, and it reaches outside the engine too: in Spark or Presto over Parquet the pushed filter lets the scanner skip whole row groups by their min/max stats instead of reading them.` },
        { kind: 'gotcha', text: `Pushdown is only legal when the predicate references just one side. A filter on the null-extended side of a <code>LEFT&nbsp;JOIN</code>, applied before the join, silently drops rows the outer join was meant to keep — a different answer, not a faster one.` },
      ],
      changes: ['~ push σ below ⋈', '= same result', '- rows into the join'],
      metrics: { ops: 3, nodes: 5, rows: 38 },
      scene: { view: 'equiv', note: 'Push σ down: filter first, join fewer rows — identical answer.' },
    },
    { // 4 — no algorithms yet
      chapter: 'technique', short: 'No algorithms',
      title: 'Still no access methods chosen',
      body: [
        `The leaves say <code>users</code> and <code>orders</code> — not <em>seq-scan users</em> or <em>index-scan orders</em>. The join says <code>⋈</code> — not <em>hash join</em>. Nothing about <em>how</em> to touch the data has been decided.`,
        `That is deliberate. Turning each logical operator into a concrete algorithm is the job of the <span class="term">physical plan</span>, the very next lesson. The logical plan is the shared starting point every physical plan is built from.`,
      ],
      callout: { kind: 'warn', text: 'A logical plan is not runnable. It names relations and operators, never files, scans or iterators. The executor cannot run it until the physical plan fills those in.' },
      aside: [
        { kind: 'tryit', text: `See the split in PostgreSQL: the logical idea "read <code>orders</code>" has no algorithm, but <code>EXPLAIN SELECT * FROM orders WHERE user_id = 5;</code> shows the physical choice the next stage made — a <code>Seq Scan</code> or an <code>Index Scan</code>.` },
        { kind: 'gotcha', text: `One logical <code>⋈</code> is not one physical operator: it will become a <em>hash</em>, <em>merge</em>, or <em>nested-loop</em> join depending on sizes and available indexes. The logical plan deliberately leaves that undecided so the cost model can pick.` },
      ],
      metrics: { ops: 3, nodes: 5, rows: 38 },
      scene: { view: 'noalgo', note: 'Leaves are tables, not methods — the "how" comes next.' },
    },
    { // 5 — recap
      chapter: 'recap', short: 'Recap',
      title: 'The optimizer’s clay',
      body: [
        `The logical plan is the query expressed as pure relational algebra: a compact tree of <code>σ</code>, <code>π</code> and <code>⋈</code> over table leaves, saying exactly what result is wanted and nothing about how to get it.`,
        `Because many equivalent trees produce that same result, the logical plan is the <b>clay</b> the optimizer reshapes — pushing predicates down, reordering joins — before handing a chosen shape to the physical planner.`,
      ],
      callout: { kind: 'insight', text: 'Parse → bind → logical plan. You now hold an algebra tree: declarative, equivalence-rich, and ready for the optimizer to reshape and the physical planner to make runnable.' },
      aside: [
        { kind: 'practice', text: `Frameworks differ on how far they push this stage: Spark Catalyst runs a dedicated logical-optimization phase of rule batches before physical planning, whereas PostgreSQL blends logical rewrites and cost-based physical planning more tightly in one planner.` },
        { kind: 'gotcha', text: `The optimizer can only reshape what the SQL leaves open: a correlated subquery it fails to decorrelate into a join, or a view that blocks pushdown, can pin the logical plan to a slow shape no amount of search budget will fix.` },
      ],
      metrics: { ops: 3, nodes: 5, rows: 38 },
      scene: { view: 'recap', note: 'A clean algebra tree — ready for the optimizer.' },
    },
  ],
};
