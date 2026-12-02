/* content/nested-loop-join.js — the "Nested Loop Join" lesson, as DATA.
   Same shape as content/dbms.js: each step is { chapter, short, title, body[],
   callout, changes?, metrics, scene }. `scene` is a view-snapshot consumed by
   db/nested-loop-join-scene.js. Rendered through the shared course shell. */

export const nestedLoopJoinLesson = {
  id: 'nested-loop-join',
  title: 'Nested Loop Join',
  group: 'Query Engine',
  summary: 'The simplest join algorithm — for every row of one table, look through the other for rows that match. Always correct, and with the right index, surprisingly fast.',
  minutes: 8,
  level: 'intermediate',
  metrics: ['rows', 'pages', 'latency'],
  legend: ['read', 'write'],
  goals: [
    { text: 'The core idea: for each outer row, scan the inner relation', step: 0 },
    { text: 'Why two nested loops cost |outer| × |inner|', step: 1 },
    { text: 'How an index on the inner side turns a scan into a lookup', step: 2 },
    { text: 'Where the cost really goes — the comparison count', step: 3 },
    { text: 'When a nested loop wins, and when it is a disaster', step: 4 },
  ],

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
      scene: { view: 'when', note: 'Small + indexed: a win. Big + unindexed: a disaster.' },
    },
    { // 5 — RECAP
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
      scene: { view: 'recap', note: 'One matched pair emitted — correct, and here, cheap.' },
    },
  ],
};
