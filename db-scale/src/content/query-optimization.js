/* content/query-optimization.js — the "Query Optimization" lesson, as DATA.
   Same shape as content/dbms.js. Rendered through the shared course shell;
   `scene` is a view-snapshot consumed by db/query-optimization-scene.js. */

export const queryOptimizationLesson = {
  id: 'query-optimization',
  title: 'Query Optimization',
  group: 'Query Engine',
  summary: 'The same query can be answered by thousands of equivalent plans whose costs differ by orders of magnitude — optimization is the search for a cheap one that returns the exact same rows.',
  minutes: 9,
  level: 'intermediate',
  metrics: ['plans', 'cost', 'rows'],
  legend: ['read', 'write'],
  goals: [
    { text: 'One query has many equivalent plans with very different cost', step: 0 },
    { text: 'Equivalence rules rewrite a plan without changing its result', step: 1 },
    { text: 'Predicate pushdown filters early, before the expensive join', step: 2 },
    { text: 'Join order dominates cost by keeping intermediates small', step: 3 },
    { text: 'The optimizer searches the plan space for the cheapest plan', step: 4 },
  ],

  check: {
    q: `A query joins A, B and C. Joining A with B first produces a huge intermediate; joining B with C first produces a tiny one. Which should the optimizer pick?`,
    answer: 0,
    options: [
      { text: `<code>A ⋈ (B ⋈ C)</code>, so the running result stays small`, why: `Right. Both orders return the same rows, but you pay for intermediates. Joining the selective pair first keeps every later step cheap.` },
      { text: `<code>(A ⋈ B) ⋈ C</code>, because that is the order the SQL wrote`, why: `The optimizer is free to reorder inner joins: the written order is not binding, and here it is the expensive one.` },
      { text: `Either: both give the same rows, so they cost the same`, why: `Same rows does not mean same work. Join order sets the size of every intermediate, which can change the cost by orders of magnitude.` },
      { text: `Whichever joins the largest tables first, to finish the big work early`, why: `Starting with the biggest pair makes the intermediate explode, and every later join then has to process it.` },
    ],
  },

  steps: [
    { // 0
      chapter: 'technique', short: 'Many plans',
      title: 'One query, thousands of plans',
      body: [
        `The logical plan says <em>what</em> you want. But there are many ways to actually compute it — which table to read first, which join algorithm, where to apply the filter. Each of those choices is a different <span class="term">physical plan</span>, and they all return the <b>same rows</b>.`,
        `What they do <em>not</em> share is cost. For a query like <code>SELECT name FROM users JOIN orders ON users.id = orders.user_id WHERE orders.total &gt; 100</code>, the gap between the best and worst plan is routinely 1000×. The optimizer's whole job is to avoid the bad ones.`,
      ],
      callout: { kind: 'insight', text: 'Every plan the optimizer considers is correct. They differ only in how much work they do to produce the identical answer.' },
      aside: [
        { kind: 'practice', text: `PostgreSQL splits this into stages: <code>EXPLAIN</code> shows the physical plan the planner chose, and the pipeline behind it is parse&nbsp;&rarr; rewrite &rarr; plan/optimize &rarr; execute. The optimizer only runs over the logical tree the first three stages produce.` },
        { kind: 'gotcha', text: `The physical operator matters as much as the shape: the same join can run as a nested loop, a hash join, or a merge join, and a plan that is optimal at one table size flips to a worse operator as the row counts change.` },
      ],
      metrics: { plans: 3, cost: 9000, rows: 142 },
      scene: { view: 'space', note: 'Three equivalent plans — same answer, cost from 9,000 down to 260.' },
    },
    { // 1
      chapter: 'technique', short: 'Rewrite rules',
      title: 'Equivalence rules reshape the plan',
      body: [
        `Optimizers transform plans using <span class="term">equivalence rules</span> — rewrites guaranteed to preserve the result. Selections can move past joins, projections can be pushed toward the leaves, and joins can be reordered or re-associated.`,
        `Because each rule is provably result-preserving, the optimizer can apply them freely, chaining rewrites to walk from the plan you wrote to a far cheaper equivalent.`,
      ],
      callout: { kind: 'tip', text: 'Predicate pushdown · projection pushdown · join reordering — the three rewrites that pay for themselves most often.' },
      aside: [
        { kind: 'practice', text: `Join reordering is only legal for inner joins, which are associative and commutative. An optimizer must preserve the order of <code>LEFT&nbsp;JOIN</code> / <code>FULL&nbsp;JOIN</code>, because reassociating an outer join can change which rows get null-extended — a different result, not just a different cost.` },
        { kind: 'gotcha', text: `A non-sargable predicate blocks these rewrites: wrapping a column in a function, as in <code>WHERE lower(email) = ?</code>, stops the planner using an ordinary index on <code>email</code>. Rewrite the predicate, or build a matching expression index.` },
      ],
      changes: ['+ predicate pushdown', '+ projection pushdown', '+ join reordering'],
      metrics: { plans: 12, cost: 4200, rows: 142 },
      scene: { view: 'rewrite', note: 'A toolbox of result-preserving rewrites the optimizer can apply.' },
    },
    { // 2
      chapter: 'technique', short: 'Pushdown',
      title: 'Push the filter below the join',
      body: [
        `The single biggest win is usually <span class="term">predicate pushdown</span>. Written naively, the plan joins <code>users</code> and <code>orders</code> in full and only then applies <code>total &gt; 100</code> — the join churns through every order.`,
        `Push that <b>σ</b> down onto the <code>orders</code> leaf and you filter <em>before</em> joining. The expensive <b>⋈</b> now sees a fraction of the rows, and the result is byte-for-byte identical.`,
      ],
      callout: { kind: 'insight', text: 'Filter early. Every row you discard before a join is a row the join never has to process.' },
      aside: [
        { kind: 'practice', text: `Pushdown reaches past the engine too: PostgreSQL's foreign-data wrappers and query engines like Spark and Presto push the <code>WHERE</code> to the remote source or file scanner, so a Parquet reader skips row groups instead of shipping them back to be filtered.` },
        { kind: 'gotcha', text: `A predicate cannot always be pushed below an outer join: a filter on the null-extended side of a <code>LEFT&nbsp;JOIN</code>, applied before the join, drops rows that the outer join was meant to keep — so the rule is guarded by join type.` },
      ],
      changes: ['~ σ moved below ⋈', '- rows into the join', '~ same result'],
      metrics: { plans: 12, cost: 1200, rows: 142 },
      scene: { view: 'pushdown', note: 'σ pushed onto the orders leaf — the join sees far fewer rows.' },
    },
    { // 3
      chapter: 'technique', short: 'Join order',
      title: 'Join order decides everything',
      body: [
        `When several tables join, the <em>order</em> you join them in sets the size of every intermediate result — and intermediates are what you pay for. Joining the two most selective tables first keeps the running result tiny; joining a huge pair first explodes it.`,
        `The join order <code>(A ⋈ B) ⋈ C</code> and <code>A ⋈ (B ⋈ C)</code> give the same rows, yet one can be thousands of times cheaper than the other.`,
      ],
      callout: { kind: 'tip', text: 'Keep intermediate results small. A good join order is worth more than any single clever algorithm.' },
      aside: [
        { kind: 'practice', text: `The number of join orders explodes factorially, so optimizers cap the exhaustive search. PostgreSQL switches from dynamic-programming search to the randomized <code>geqo</code> genetic optimizer once a query joins more than <code>geqo_threshold</code> tables (12 by default).` },
        { kind: 'gotcha', text: `You can over-constrain the planner: forcing a literal order with explicit <code>JOIN</code> nesting under <code>join_collapse_limit&nbsp;=&nbsp;1</code>, or with optimizer hints, locks in an order that was good for yesterday's data sizes and bad for today's.` },
      ],
      metrics: { plans: 48, cost: 620, rows: 142 },
      scene: { view: 'joinorder', note: 'Same three tables, two join orders — wildly different intermediate sizes.' },
    },
    { // 4
      chapter: 'technique', short: 'Search',
      title: 'Searching the plan space',
      body: [
        `Rules tell the optimizer which moves are legal; now it must actually <em>choose</em>. It enumerates candidate plans — applying rewrites, trying access methods and join orders — and keeps the cheapest, pruning branches that can't beat the best found so far.`,
        `The space is huge, so optimizers bound it: dynamic programming over join orders, heuristics, and a time budget. The goal is not the theoretically perfect plan but a good one, found fast.`,
      ],
      callout: { kind: 'insight', text: 'Optimization is a search problem: explore equivalent plans, estimate each cost, and commit to the cheapest within budget.' },
      aside: [
        { kind: 'tryit', text: `Compare what the search decided against reality with <code>EXPLAIN (ANALYZE, BUFFERS) &lt;query&gt;</code> in PostgreSQL: it runs the plan and prints estimated vs actual rows for every node, so a wildly wrong estimate — the usual cause of a bad plan — jumps out.` },
        { kind: 'gotcha', text: `Planning is not free. For a trivial query hit thousands of times a second, the search itself can cost more than execution, which is why systems cache plans or use prepared statements to pay that cost once.` },
      ],
      changes: ['+ enumerate candidates', '+ prune by cost', '+ keep the cheapest'],
      metrics: { plans: 180, cost: 260, rows: 142 },
      scene: { view: 'search', note: 'Many candidate plans explored; the cheapest survives.' },
    },
    { // 5
      chapter: 'recap', short: 'Recap',
      title: 'Same answer, a fraction of the work',
      body: [
        `Optimization never changes <em>what</em> a query returns — only how much work it takes. Starting from the plan you wrote, the optimizer applies result-preserving rewrites, reorders joins, and searches for the combination with the lowest estimated cost.`,
        `But "estimated" is doing heavy lifting here: every choice rests on a <b>cost estimate</b>. Where those numbers come from — statistics and cardinality estimation — is the next lesson.`,
      ],
      callout: { kind: 'insight', text: 'Query optimization = correctness-preserving rewrites + a search for minimum estimated cost. Results never change; cost collapses.' },
      aside: [
        { kind: 'practice', text: `Rewrites are only as good as the SQL lets them be: a correlated subquery the planner can't decorrelate into a join, or a view that blocks pushdown, can pin the optimizer to a slow shape no matter how much search budget it has.` },
        { kind: 'gotcha', text: `Every rewrite above assumes the row estimates are right. When they're not, the "cheapest" plan is cheapest only on paper — which is exactly the statistics-and-cardinality problem the next lesson takes on.` },
      ],
      metrics: { plans: 180, cost: 260, rows: 142 },
      scene: { view: 'recap', note: 'The chosen plan: same rows as the naive one, a fraction of the cost.' },
    },
  ],
};
