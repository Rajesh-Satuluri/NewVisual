/* content/denormalization.js — the "Denormalization Tradeoffs" lesson, as DATA.
   Same shape as the other ER & Relational Design lessons: each step is
   { chapter, short, title, body[], callout, changes?, metrics, scene }. `scene`
   is a view-snapshot consumed by db/denormalization-scene.js and rendered through
   the shared course shell on the flat schema canvas. Denormalization is the
   deliberate reverse of normalization: trade storage and consistency for reads. */

export const denormalizationLesson = {
  id: 'denormalization',
  title: 'Denormalization Tradeoffs',
  group: 'ER & Relational Design',
  summary: 'Deliberately reintroducing redundancy to speed reads — the reverse of normalization — and the narrow conditions under which that trade actually pays.',
  minutes: 8,
  level: 'intermediate',
  metrics: ['redundancy', 'joins', 'normalForm', 'scanRows'],
  legend: [],
  goals: [
    { text: 'A fully normalized schema makes reads pay in joins', step: 0 },
    { text: 'Denormalization precomputes and duplicates to cut those joins', step: 1 },
    { text: 'Summary tables, derived columns and materialized views are the common patterns', step: 2 },
    { text: 'The update anomalies normalization removed come back as your problem', step: 3 },
    { text: 'Denormalize only when reads dominate, after measuring', step: 4 },
    { text: 'It is a deliberate, reversible trade — not a default', step: 5 },
  ],

  check: {
    q: `An order page feels slow, and a developer proposes copying the customer name and product details into <code>orders</code> to skip the joins. What should happen first?`,
    answer: 2,
    options: [
      { text: `Denormalize now: in a normalized schema, joins are always the bottleneck.`, why: `Joins on indexed foreign keys are often cheap. Many “slow because of joins” cases are a missing index or a bad plan.` },
      { text: `Build a materialized view instead, since it refreshes itself and stays consistent.`, why: `A plain Postgres materialized view is a snapshot frozen at the last REFRESH. You own the refresh cadence, and it will not warn you it is stale.` },
      { text: `Measure with EXPLAIN ANALYZE; if a join is the proven bottleneck, copy only that, with a keeper.`, why: `Right. Denormalize only a measured hotspot, and name what keeps every copy in sync. Often the plan shows a missing index, which costs nothing in consistency.` },
      { text: `Make the wide table the source of truth and drop the normalized tables.`, why: `The normalized tables stay the source of truth so copies can always be rebuilt. Dropping them makes the trade irreversible.` },
    ],
  },

  steps: [
    { // 0 — NORMALIZED IS SLOW TO READ
      chapter: 'setup', short: 'Normalized is slow',
      title: 'Clean schemas pay at read time',
      body: [
        `Normalization stores every fact in exactly one place: <code>Customer</code>, <code>Order</code>, <code>OrderLine</code> and <code>Product</code> each hold only what depends on their own key. That is ideal for <em>writing</em> — one update touches one row — and it is why a <span class="term">third normal form</span> schema has almost no <b>redundancy</b>.`,
        `The cost lands on <em>reads</em>. To show one order with its customer name and product details, the database must <span class="term">join</span> four tables back together on every request. Each join widens the rows scanned and the work done. When a page is read thousands of times for every write, that join tax is paid thousands of times too.`,
      ],
      callout: { kind: 'insight', text: 'Normalization optimizes writes; it quietly taxes reads. A perfectly normal schema can still be the wrong shape for a read-heavy workload.' },
      aside: [
        { kind: 'practice', text: `The join tax is measurable — <code>EXPLAIN ANALYZE</code> shows it as hash-join or nested-loop nodes with their own row counts and timing. Capture that number first: if the plan doesn't show joins as the bottleneck, you're about to trade consistency for nothing.` },
        { kind: 'gotcha', text: `Joins on indexed foreign keys are often cheap — the optimizer turns a 4-table join into a few index lookups. Many "slow because of joins" diagnoses are really a missing index or a bad plan; fix those first, since they cost nothing in consistency.` },
      ],
      metrics: { redundancy: 2, joins: 5, normalForm: '3NF', scanRows: 48000 },
      beats: [
        { say: 'Each fact lives in exactly one table: Customer, Order, OrderLine, Product.', show: [], para: 0, fx: [{ sweep: ['Customer', 'Order', 'OrderLine', 'Product'] }] },
        { say: 'That is ideal for writes: changing a customer name touches one row.', show: ['Customer'], para: 0, fx: [{ pulse: 'Customer.name', tone: 'good' }, { tag: ['Customer.name', '1 row'], tone: 'good' }] },
        { say: 'But showing one order means stitching tables back together: Customer joins Order…', show: ['Customer', 'Order'], para: 1, fx: [{ fly: ['Customer.customer_id', 'Order.customer_id'], kind: 'read' }] },
        { say: '…Order joins OrderLine, and Product joins OrderLine.', show: ['Order', 'OrderLine', 'Product'], para: 1, fx: [{ fly: ['Order.order_id', 'OrderLine.order_id'], kind: 'read' }, { fly: ['Product.product_id', 'OrderLine.product_id'], kind: 'read', at: 600 }] },
        { say: 'That join tax is paid on every read, and the page is read thousands of times per write.', show: ['one order view = 3 joins'], para: 1, fx: [{ pulse: 'one order view = 3 joins', tone: 'bad' }, { tag: ['one order view = 3 joins', 'every read'], tone: 'warn' }] },
      ],
      scene: { view: 'normalized', note: 'Four normalized tables — one order view costs several joins to assemble.' },
    },
    { // 1 — PRECOMPUTE & DUPLICATE
      chapter: 'technique', short: 'Precompute',
      title: 'Trade storage for speed',
      body: [
        `<span class="term">Denormalization</span> is the deliberate reverse of normalization: copy a fact back into the table that reads it, so the read no longer has to go and fetch it. Fold the customer name and product details straight into a wide <code>OrderView</code> row and that four-table join collapses into a single sequential read.`,
        `Nothing comes free — the price is <b>redundancy</b>. The same customer name now lives on every one of their order rows, so the schema drops below third normal form and uses more storage. You are spending disk and write effort to buy read speed, on purpose. That is the whole trade in one sentence.`,
      ],
      callout: { kind: 'tip', text: 'Denormalization is redundancy you choose. Copy the fact next to the read, accept the extra storage, and the join disappears.' },
      aside: [
        { kind: 'practice', text: `Document stores make this the default: MongoDB's "extended reference" pattern copies the few customer fields an order actually shows (name, city) into the order doc, avoiding a <code>$lookup</code>. Same trade as a relational wide table — chosen up front.` },
        { kind: 'gotcha', text: `Denormalized width isn't free at read time either — a wide <code>OrderView</code> carrying every product detail means more bytes per row, fewer rows per page, a bigger table to scan. You can denormalize a read into being <em>slower</em> if the duplication bloats the hot path.` },
      ],
      changes: ['+ OrderView wide table', '~ customer + product facts copied in', '~ 3NF → below normal form'],
      metrics: { redundancy: 34, joins: 1, normalForm: '2NF', scanRows: 9000 },
      beats: [
        { say: 'Copy the customer and product facts into the order row: one wide OrderView.', show: ['OrderView', 'facts copied in'], para: 0, fx: [{ sweep: ['OrderView.customer_name', 'OrderView.customer_email', 'OrderView.product_name', 'OrderView.product_price'] }, { pulse: 'facts copied in', at: 900 }] },
        { say: 'The four-table join collapses into a single read of one row.', show: ['OrderView', 'one read · no join'], para: 0, fx: [{ sweep: ['OrderView.order_id', 'OrderView.customer_id', 'OrderView.customer_name', 'OrderView.customer_email', 'OrderView.product_name', 'OrderView.product_price', 'OrderView.qty'], each: 120 }, { pulse: 'one read · no join', tone: 'good', at: 900 }] },
        { say: 'The price is redundancy: the same customer name now sits on every one of their orders.', show: ['OrderView.customer_name'], para: 1, fx: [{ tag: ['OrderView.customer_name', 'copied per order'], tone: 'warn' }] },
        { say: 'The schema drops below 3NF and uses more storage. Disk and write effort buy read speed, on purpose.', show: ['OrderView'], para: 1, fx: [{ tint: ['OrderView', 'amber'] }] },
      ],
      scene: { view: 'denorm', note: 'One wide OrderView folds the joined data together — a single read, no join tangle.' },
    },
    { // 2 — COMMON PATTERNS
      chapter: 'technique', short: 'Patterns',
      title: 'Summary tables, derived columns, materialized views',
      body: [
        `Denormalization has a handful of named shapes. A <span class="term">summary table</span> stores pre-aggregated counts and totals, refreshed on a schedule, so a dashboard reads one small row instead of scanning millions. A <span class="term">derived column</span> stores a computed value — <code>order_total</code> saved once rather than re-summed from the lines on every read.`,
        `A <span class="term">materialized view</span> persists the result of a join or aggregation on disk and refreshes it when told to — on demand or on a schedule, and incrementally only on engines that support it — a cache the database stores for you. The broadest pattern is simply a precomputed <b>wide table</b> that folds related rows into one. Each pattern trades a different amount of staleness and storage for a different amount of read speed.`,
      ],
      callout: { kind: 'insight', text: 'Summary table, derived column, materialized view, wide table — four ways to answer a read without doing the work at read time.' },
      aside: [
        { kind: 'practice', text: `Each pattern is a real feature: Postgres <code>CREATE MATERIALIZED VIEW</code> + <code>REFRESH … CONCURRENTLY</code> (refresh without locking reads), generated columns for derived values, and a scheduled job (<code>pg_cron</code>) for summary tables. You rarely hand-roll these anymore.` },
        { kind: 'gotcha', text: `A plain Postgres materialized view doesn't auto-refresh — it's a snapshot frozen at the last <code>REFRESH</code>, and reading it tells you nothing about how stale it is. Teams get burned expecting live data; you own the cadence, and the view won't warn you it's old.` },
      ],
      changes: ['+ summary / rollup tables', '+ derived (computed) columns', '+ materialized views'],
      metrics: { redundancy: 40, joins: 0, normalForm: '1NF', scanRows: 1200 },
      beats: [
        { say: 'Summary tables store pre-aggregated totals, so a dashboard reads one small row instead of scanning millions.', show: ['Summary / rollup tables', 'pre-aggregated'], para: 0, fx: [{ pulse: 'Summary / rollup tables' }, { tag: ['Summary / rollup tables', 'one small row'], tone: 'good' }] },
        { say: 'Derived columns store a computed value such as order_total once, instead of re-summing on every read.', show: ['Derived columns', 'store order_total'], para: 0, fx: [{ pulse: 'Derived columns' }, { tag: ['Derived columns', 'computed once'], tone: 'good' }] },
        { say: 'Materialized views persist a join result on disk; you refresh it on demand or on a schedule.', show: ['Materialized views', 'a join result'], para: 1, fx: [{ pulse: 'Materialized views' }, { tag: ['Materialized views', 'DB-managed cache'], tone: 'good' }] },
        { say: 'Precomputed wide tables fold related rows into one, so the read skips every join.', show: ['Precomputed wide tables', 'fold related rows'], para: 1, fx: [{ pulse: 'Precomputed wide tables' }, { tag: ['Precomputed wide tables', 'zero joins'], tone: 'good' }] },
        { say: 'Each pattern trades a different amount of staleness and storage for read speed.', show: [], para: 1, fx: [{ sweep: ['Summary / rollup tables', 'Derived columns', 'Materialized views', 'Precomputed wide tables'] }] },
      ],
      scene: { view: 'patterns', note: 'Four denormalization patterns, each precomputing the work a read would otherwise do.' },
    },
    { // 3 — THE COST RETURNS
      chapter: 'tradeoff', short: 'Cost returns',
      title: 'You now own consistency',
      body: [
        `Normalization removed <span class="term">update anomalies</span> by keeping each fact in one place. Denormalize and they come straight back: a customer changes their email and now every order row that copied it is stale until you rewrite all of them. The database no longer guarantees the copies agree — that duty moves to you.`,
        `So every denormalized copy needs a keeper: a trigger, a scheduled refresh, or application code that updates all copies in lockstep. Forget one path and the copies <b>drift</b>, and a drifted copy is worse than a slow join — it is a confidently wrong answer. The read speed is real, but so is the new maintenance you have signed up for.`,
      ],
      callout: { kind: 'warn', text: 'Every duplicated fact is a consistency bug waiting to happen. If you cannot name exactly what keeps the copies in sync, do not denormalize it.' },
      aside: [
        { kind: 'practice', text: `The "keeper" has known forms: a database <code>TRIGGER</code>, an application <em>counter cache</em> (Rails' <code>counter_cache: true</code> maintaining <code>comments_count</code>), or an event handler in a CQRS read model. Each is a named owner for one denormalized fact — exactly what the rule above demands.` },
        { kind: 'gotcha', text: `Triggers keep copies consistent but add write-time cost and hidden coupling — a bulk import firing a per-row trigger can crawl, and the logic is invisible to someone reading the app code. "Use a trigger" solves drift by moving the cost and the surprise to write time.` },
      ],
      changes: ['~ update anomalies return', '+ refresh / trigger to keep copies in sync', '~ drift risk on every copy'],
      metrics: { redundancy: 40, joins: 0, normalForm: '1NF', scanRows: 1200 },
      beats: [
        { say: 'The wide rows repeat the customer and product facts on every order.', show: ['OrderView', 'repeated every row'], para: 0, fx: [{ sweep: ['OrderView.customer_name', 'OrderView.customer_email', 'OrderView.product_name', 'OrderView.product_price'] }, { pulse: 'repeated every row', tone: 'bad', at: 900 }] },
        { say: 'Now a customer changes their email. Each of their orders holds its own copy.', show: ['OrderView.customer_email', 'one customer, 3 orders'], para: 0, fx: [{ fly: ['OrderView.customer_email', 'one customer, 3 orders'], kind: 'write' }] },
        { say: 'Some keeper (a trigger, a refresh or app code) must rewrite every copy: order 1, order 2…', show: ['one customer, 3 orders'], para: 1, fx: [{ relabel: ['#o1', 'order 1 · new email'] }, { relabel: ['#o2', 'order 2 · new email'], at: 600 }] },
        { say: '…but one path was forgotten. Order 3 keeps the old email, and the copies have drifted.', show: ['one customer, 3 orders'], para: 1, fx: [{ pulse: '#o3', tone: 'bad' }, { tag: ['#o3', 'stale'], tone: 'bad' }] },
        { say: 'A drifted copy is a confidently wrong answer. The update anomaly normalization removed is back.', show: ['update anomaly returns', 'one customer, 3 orders'], para: 1, fx: [{ pulse: 'update anomaly returns', tone: 'bad' }, { cross: '#o3' }] },
      ],
      scene: { view: 'cost', note: 'The redundant copies can drift — the update anomalies normalization removed are back.' },
    },
    { // 4 — WHEN TO DO IT
      chapter: 'tradeoff', short: 'When to do it',
      title: 'Read-heavy, measured, controlled',
      body: [
        `Denormalization is a last resort, not a starting point. The signals are specific: reads vastly outnumber writes, a <em>measured</em> join is the proven bottleneck, and the copied facts change rarely. A reporting table read all day and rebuilt nightly is a textbook fit; a hot transactional row rewritten constantly is the opposite.`,
        `Keep it <b>controlled</b>. Denormalize the one query that hurts, not the whole schema, and keep the normalized tables as the source of truth so the copies can always be rebuilt from them. Done that way the change is <em>reversible</em> — drop the wide table and the normal model is still underneath, untouched.`,
      ],
      callout: { kind: 'tip', text: 'Normalize until it hurts, then denormalize until it works — and only the part that hurts. Measure first; never denormalize on a hunch.' },
      aside: [
        { kind: 'practice', text: `The modern form of this rule is CQRS: keep a normalized write model as the source of truth and project it into denormalized read models (even a separate datastore) for the queries that need speed. The normalized side stays authoritative.` },
        { kind: 'gotcha', text: `Premature denormalization is the common mistake — baking a wide table in before any measured bottleneck locks in redundancy and its upkeep for a read cost that may never have mattered. "We might need it fast later" is not a measurement.` },
      ],
      changes: ['~ reads ≫ writes, measured', '~ copied facts change rarely', '~ normalized tables stay the source of truth'],
      metrics: { redundancy: 40, joins: 0, normalForm: '1NF', scanRows: 1200 },
      beats: [
        { say: 'Denormalization is a last resort. The signals that justify it are specific.', show: ['denormalize when…'], para: 0, fx: [{ pulse: 'denormalize when…' }] },
        { say: 'Reads vastly outnumber writes, and a measured join is the proven bottleneck.', show: ['denormalize when…', 'reads ≫ writes', 'join is measured'], para: 0, fx: [{ sweep: ['reads ≫ writes', 'join is measured'] }, { tint: ['reads ≫ writes', 'green'], at: 300 }, { tint: ['join is measured', 'green'], at: 700 }] },
        { say: 'And the copied facts change rarely, like a reporting table rebuilt nightly.', show: ['copied facts rarely change'], para: 0, fx: [{ pulse: 'copied facts rarely change', tone: 'good' }, { tint: ['copied facts rarely change', 'green'] }] },
        { say: 'A hot transactional row rewritten constantly is the opposite case.', show: ['never when writes dominate'], para: 0, fx: [{ pulse: 'never when writes dominate', tone: 'bad' }] },
        { say: 'Keep it controlled: denormalize the one query that hurts and keep the normalized tables as the truth.', show: ['keep it controlled', 'Denormalize only the query'], para: 1, fx: [{ pulse: 'keep it controlled', tone: 'good' }] },
      ],
      scene: { view: 'when', note: 'Denormalize when reads dominate, the join is measured, and the trade stays controlled.' },
    },
    { // 5 — RECAP
      chapter: 'recap', short: 'Summary',
      title: 'A deliberate, reversible trade',
      body: [
        `Denormalization and normalization are not opposites to pick between once — they are two ends of a dial you set per workload. Normalize for correctness and cheap writes; denormalize a measured hotspot for fast reads, knowing you now own the consistency of every copy you made.`,
        `The discipline is to start normalized, keep those tables as the truth, and add redundancy only where reads prove it pays — with a named mechanism keeping the copies honest. Do that and the trade stays <b>reversible</b>: the fast path is a rebuildable layer on top of a model that is still, underneath, correct.`,
      ],
      callout: { kind: 'insight', text: 'Normalized for truth, denormalized for speed — chosen deliberately, kept reversible, and never without something keeping the copies in sync.' },
      aside: [
        { kind: 'practice', text: `The whole dimensional-modeling field is denormalization done deliberately at warehouse scale — a Kimball star schema is a controlled, rebuildable denormalization of a 3NF source, refreshed by ETL. "Reversible layer on a normalized truth" describes both a single materialized view and an entire analytics stack.` },
        { kind: 'tryit', text: `Measure the trade: <code>EXPLAIN ANALYZE</code> the join-heavy query, then the same query against a materialized view of it, and compare total time and rows scanned. The view's win — and its staleness — is the whole trade in two numbers.` },
      ],
      metrics: { redundancy: 40, joins: 0, normalForm: '1NF', scanRows: 1200 },
      beats: [
        { say: 'Start normalized. Those tables stay the source of truth: correct, with cheap writes.', show: ['Normalized'], para: 1, fx: [{ pulse: 'Normalized', tone: 'good' }] },
        { say: 'Drop the wide read layer and nothing is lost…', show: ['OrderView', 'Normalized'], para: 1, fx: [{ ghost: 'OrderView' }] },
        { say: '…because it can be rebuilt from the normalized tables at any time. The trade is reversible.', show: ['Normalized', 'OrderView', '⇄ reversible'], para: 1, fx: [{ fly: ['Normalized', 'OrderView'], kind: 'write', label: 'rebuild' }, { fill: 'OrderView', at: 900 }] },
        { say: 'Deliberate, measured, reversible: a dial you set per workload, not a choice made once.', show: ['deliberate', 'measured', 'reversible'], para: 0, fx: [{ sweep: ['deliberate', 'measured', 'reversible'] }] },
      ],
      scene: { view: 'recap', note: 'Normalized source of truth and a denormalized read layer — a reversible trade.' },
    },
  ],
};
