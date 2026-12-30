/* content/aggregate-tables.js — the "Aggregate Tables" lesson, as DATA. Same shape
   as content/third-normal-form.js. `scene` is a view-snapshot consumed by
   db/aggregate-tables-scene.js.

   A dimensional-modeling performance lesson: a pre-summarized fact table at a
   coarser grain, stored alongside the base fact, that the query layer transparently
   routes to (aggregate navigation) — trading storage and maintenance for read speed. */

export const aggregateTablesLesson = {
  id: 'aggregate-tables',
  title: 'Aggregate Tables',
  group: 'Dimensional Modeling',
  summary: 'An aggregate table is a pre-summarized fact table at a coarser grain, stored beside the base fact. Queries that match the coarser grain hit the tiny aggregate instead of scanning billions of base rows — routed transparently by aggregate navigation.',
  minutes: 7,
  level: 'intermediate',
  metrics: ['facts', 'grain', 'scanRows', 'rows'],
  legend: [],
  goals: [
    { text: 'The base fact is at the finest grain — and enormous', step: 0 },
    { text: 'Coarse-grained questions still scan every fine row', step: 1 },
    { text: 'Pre-summarize to a coarser grain in an aggregate fact', step: 2 },
    { text: 'Aggregate navigation routes queries to the best table', step: 3 },
    { text: 'The aggregate must be refreshed to stay consistent', step: 4 },
    { text: 'Trade storage and maintenance for a huge read speedup', step: 5 },
  ],

  steps: [
    { // 0 — SETUP
      chapter: 'setup', short: 'Base grain',
      title: 'The base fact is at the finest grain',
      body: [
        `A dimensional model’s <span class="term">base fact table</span> is declared at the finest grain the business measures. The truly <span class="term">atomic grain</span> is the individual sales line item; here <code>fct_sales</code> is kept one level up, at one row per <b>product, per store, per day</b> — already a daily summary of those lines, but the finest grain this warehouse stores. Fine grain is exactly what you want for flexibility: any coarser question can be answered by rolling these rows up.`,
        `The price of that flexibility is size. A chain with 50,000 products across 1,000 stores over three years is already measured in the <b>billions</b> of rows. The base fact is the source of truth, and it is correctly enormous.`,
      ],
      callout: { kind: 'insight', text: 'The base fact is kept at the finest grain on purpose — it can answer any coarser question, but it is billions of rows tall.' },
      aside: [
        { kind: 'practice', text: `Columnar warehouses — BigQuery, Snowflake, Redshift — are built to hold exactly this: a fact at atomic grain, partitioned by date and clustered by a high-cardinality key so a single-day query prunes to one partition. The atomic grain stays affordable to store; it is the full-width <em>rollup</em> that hurts.` },
        { kind: 'gotcha', text: `Partitioning speeds up queries that filter on the partition key, but a rollup like "all-time sales by category" spans every partition and still reads the whole table. Partitioning is not a substitute for an aggregate — it narrows <em>which</em> rows you scan, not how many a broad rollup must sum.` },
      ],
      metrics: { facts: 1, grain: 'day', scanRows: '1.8B', rows: '1.8B' },
      scene: { view: 'base', note: 'fct_sales — one row per product, per store, per day. The finest grain stored, and billions of rows.' },
    },
    { // 1 — PROBLEM
      chapter: 'problem', short: 'Full scan',
      title: 'Coarse questions still scan every base row',
      body: [
        `Most dashboards don’t ask atomic questions. “Monthly sales by category” is coarse — it wants a few hundred numbers. But with only the base fact available, the engine must scan all <b>1.8 billion</b> daily, per-product, per-store rows and sum them down to those few hundred totals.`,
        `Every refresh of that dashboard pays the full-scan cost again. The answer is tiny; the work to produce it is vast; and the same rollup is recomputed over and over because the shape of the question never changes.`,
      ],
      callout: { kind: 'warn', text: 'Scanning billions of fine-grained rows to return a few hundred monthly totals — the same expensive rollup, recomputed on every query.' },
      aside: [
        { kind: 'practice', text: `On usage-priced engines this is money, not just time: BigQuery bills by <b>bytes scanned</b>, so a dashboard that full-scans the fact table charges for the whole scan on every refresh. Pre-aggregating the dominant rollup cuts the bytes read — and therefore the bill — by orders of magnitude.` },
        { kind: 'gotcha', text: `A columnar store softens this but doesn't remove it: it reads only the few columns the query touches, so the scan is cheaper than a row store's — but still grows with the number of rows. Fewer columns, same billions of rows; the rollup work is still linear in the fact's size.` },
      ],
      changes: ['~ query wants monthly × category', '! engine scans all 1.8B daily × product × store rows'],
      metrics: { facts: 1, grain: 'day', scanRows: '1.8B', rows: '1.8B' },
      scene: { view: 'rollup', note: 'A monthly-by-category query scans all 1.8B base rows to return a few hundred totals.' },
    },
    { // 2 — TECHNIQUE
      chapter: 'technique', short: 'Pre-summarize',
      title: 'Build a coarser-grained aggregate',
      body: [
        `Pre-compute the rollup once and store it. <code>agg_sales_month</code> is a second fact table at a <b>coarser grain</b> — one row per <b>category, per month</b> — holding the summed measures. The same facts, pre-aggregated: daily becomes monthly, product becomes category.`,
        `The size collapse is the whole point. Those 1.8 billion base rows reduce to perhaps <b>40,000</b> category-month rows — tens of thousands instead of billions. The aggregate sits <em>alongside</em> the base fact, not instead of it; the base rows remain the source of truth for anything finer.`,
      ],
      callout: { kind: 'tip', text: 'An aggregate is the same facts summed to a coarser grain — billions of fine-grained rows become tens of thousands.' },
      aside: [
        { kind: 'practice', text: `Build it as an incremental <code>dbt</code> model, or a database materialized view: <code>CREATE MATERIALIZED VIEW agg_sales_month AS SELECT category_key, month_key, SUM(amount) AS amount, SUM(qty) AS qty FROM fct_sales JOIN … GROUP BY 1, 2;</code>. The grain is whatever columns you <code>GROUP BY</code>.` },
        { kind: 'gotcha', text: `Only <b>additive</b> measures pre-aggregate safely. <code>SUM</code> and <code>COUNT</code> roll up; an <em>average</em> does not — store <code>SUM</code> and <code>COUNT</code> and divide at read time instead. <code>COUNT(DISTINCT customer)</code> is worse: it cannot be summed across months at all without a sketch like HyperLogLog, or you'll overcount shared members.` },
      ],
      changes: ['+ agg_sales_month (category × month, summed)', '~ 1.8B base rows → ~40K aggregate rows'],
      metrics: { facts: 2, grain: 'month', scanRows: '40K', rows: '40K' },
      scene: { view: 'aggregate', note: 'agg_sales_month — category × month, pre-summed. ~40K rows beside the 1.8B base.' },
    },
    { // 3 — TECHNIQUE (navigation)
      chapter: 'technique', short: 'Navigation',
      title: 'The query layer routes to the best table',
      body: [
        `Users should never have to know the aggregate exists. <span class="term">Aggregate navigation</span> is a layer — in the BI tool, the semantic model, or the database’s own materialized-view rewriter — that inspects each incoming query and transparently redirects it to the smallest table that can answer it.`,
        `A monthly-by-category query gets rewritten to hit <code>agg_sales_month</code> and scans 40,000 rows; a query that drills to a single day falls through to the base <code>fct_sales</code>. Same SQL from the user’s perspective, radically different work. Done well, the aggregate is <b>invisible</b> and the dashboard just feels fast.`,
      ],
      callout: { kind: 'insight', text: 'Aggregate navigation picks the smallest table that answers each query — the user writes one query, the engine chooses the grain.' },
      aside: [
        { kind: 'practice', text: `BI tools call this <span class="term">aggregate awareness</span>: Looker's <code>aggregate_table</code> in LookML, MicroStrategy's aggregate tables, and at the database layer Oracle and Postgres materialized-view <em>query rewrite</em>. The analyst writes against the base model; the layer silently redirects matching queries to the smallest table that fits.` },
        { kind: 'gotcha', text: `Rewrite is exact, not fuzzy. If a query's grain, filters or measures don't line up with the aggregate's definition, it falls through to the base fact — no error, just the slow path. A dashboard "mysteriously slow again" is often one added column that no longer matches any aggregate.` },
      ],
      changes: ['+ navigation layer rewrites queries to the coarsest matching table', '~ monthly → agg (40K) · daily → base (1.8B)'],
      metrics: { facts: 2, grain: 'month', scanRows: '40K', rows: '40K' },
      scene: { view: 'navigation', note: 'The navigator routes coarse queries to the aggregate, fine ones to the base — transparently.' },
    },
    { // 4 — TRADEOFF
      chapter: 'tradeoff', short: 'Keep it fresh',
      title: 'Storage and freshness are the price',
      body: [
        `Aggregates are not free. Each one costs <b>storage</b> and, more importantly, <b>maintenance</b>: every time the base fact gains new rows, the aggregate must be refreshed to match, or it silently returns stale totals. A monthly aggregate that missed yesterday’s load reports the wrong month-to-date.`,
        `So aggregates are a deliberate, bounded investment — you build a <em>few</em> aggregates for the query shapes that actually dominate your workload, not one for every conceivable rollup. Storage is cheap; the real discipline is the refresh pipeline that keeps each aggregate consistent with its base.`,
      ],
      callout: { kind: 'warn', text: 'An unrefreshed aggregate is a fast wrong answer. Every aggregate you build is a table you must keep consistent with the base.' },
      aside: [
        { kind: 'practice', text: `Let the platform own the refresh where it can: Snowflake materialized views and BigQuery materialized views refresh automatically as the base changes, and <code>dbt</code> incremental models rebuild only the new partitions on each run. The discipline is choosing cadence — real-time auto-refresh versus a nightly batch — per aggregate.` },
        { kind: 'gotcha', text: `Resist one aggregate per possible rollup — the combinations explode. Five dimensions give you dozens of candidate grains, each a table to store and refresh. Build the <em>few</em> that match query shapes dominating real usage; an aggregate no query routes to is pure maintenance cost.` },
      ],
      metrics: { facts: 2, grain: 'month', scanRows: '40K', rows: '40K' },
      scene: { view: 'tradeoff', note: 'Storage + a refresh pipeline buy read speed — an unrefreshed aggregate drifts from the base.' },
    },
    { // 5 — RECAP
      chapter: 'recap', short: 'Summary',
      title: 'Pre-summarized, consistent, invisible',
      body: [
        `An aggregate table is a pre-summarized fact table at a coarser grain, stored beside the base fact. Queries that match the coarse grain hit the tiny aggregate instead of scanning billions of base rows — routed automatically by aggregate navigation, and kept consistent by a refresh pipeline.`,
        `The trade is explicit: a little storage and real maintenance discipline bought in exchange for order-of-magnitude faster reads on the query shapes that matter. Build a few, navigate to them transparently, and keep them fresh — and the whole warehouse feels fast without anyone changing a single query.`,
      ],
      callout: { kind: 'insight', text: 'Pre-summarize the dominant rollups, route to them invisibly, refresh them faithfully — billions scanned become thousands.' },
      aside: [
        { kind: 'practice', text: `Aggregate navigation is a named pillar of Kimball's dimensional method: aggregates must be stored as their own fact tables, invisible to users, and reachable only through a navigation layer — never referenced directly in reports, so the base and aggregate can never disagree about what a report "really" queried.` },
        { kind: 'tryit', text: `Prove the win: run the monthly-by-category query against the base <code>fct_sales</code>, then against <code>agg_sales_month</code>, and compare rows scanned and total time (on BigQuery, bytes billed). The ratio — plus the aggregate's refresh lag — is the entire trade in two numbers.` },
      ],
      metrics: { facts: 2, grain: 'month', scanRows: '40K', rows: '40K' },
      scene: { view: 'recap', note: 'Base fact + aggregate, chosen by the navigator — 40K rows scanned instead of 1.8B.' },
    },
  ],
};
