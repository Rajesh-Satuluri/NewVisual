/* content/hash-join.js — the "Join Algorithms / Hash Join" lesson, as DATA.
   Same shape as content/dbms.js: each step is { chapter, short, title, body[],
   callout, changes?, metrics, scene }. `scene` is a view-snapshot consumed by
   db/hash-join-scene.js. Rendered through the shared course shell. */

export const hashJoinLesson = {
  id: 'hash-join',
  title: 'Join Algorithms',
  group: 'Query Engine',
  summary: 'The hash join — build a hash table on the smaller input, then probe it with the larger — the fastest way to join two big, unsorted tables on an equality.',
  minutes: 9,
  level: 'intermediate',
  metrics: ['rows', 'memory', 'latency'],
  legend: ['read', 'write'],
  goals: [
    { text: 'A join runs in two phases: build, then probe', step: 0 },
    { text: 'The build phase hashes the smaller input into buckets', step: 1 },
    { text: 'The probe phase looks each row up in O(1)', step: 2 },
    { text: 'The hash table must fit in memory — or it spills', step: 3 },
    { text: 'When a hash join wins, and when it cannot be used', step: 4 },
  ],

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
      scene: { view: 'when', note: 'Great for equi-joins; useless for range joins.' },
    },
    { // 5 — RECAP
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
      scene: { view: 'recap', note: 'Build → table → probe → matches. Linear in both inputs.' },
    },
  ],
};
