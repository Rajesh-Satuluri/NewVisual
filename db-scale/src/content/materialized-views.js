/* content/materialized-views.js — the "Materialized Views" lesson, as DATA.
   Same shape as the other db-scale lessons: each step is { chapter, short,
   title, body[], callout, changes?, metrics, scene }. `scene` is a
   view-snapshot consumed by db/materialized-views-scene.js. */

export const materializedViewsLesson = {
  id: 'materialized-views',
  title: 'Materialized Views',
  group: 'Data-Intensive (DDIA)',
  summary: 'Precompute an expensive query once and store its result like a table, so reads are instant — then keep it current by full refresh or by incrementally applying each source change.',
  minutes: 8,
  level: 'intermediate',
  metrics: ['latency', 'freshness', 'throughput', 'events'],
  legend: ['read', 'write'],
  goals: [
    { text: 'Why a plain view re-pays the query cost on every read', step: 0 },
    { text: 'Materialize: compute once, store the result on disk', step: 1 },
    { text: 'Reads hit the stored result directly — milliseconds, not seconds', step: 2 },
    { text: 'Keep it fresh: full refresh vs incremental maintenance', step: 3 },
    { text: 'The trade: storage + write-time work buys fast reads', step: 4 },
  ],

  check: {
    q: `A Postgres materialized view behind the finance dashboard is rebuilt by a nightly <code>REFRESH</code> job. Last night the job failed silently. What do this morning's dashboard readers get?`,
    answer: 2,
    options: [
      { text: `An error, because the view knows its last refresh failed`, why: `Nothing on the read side checks refresh health: the view just serves whatever rows it stored last, with no error.` },
      { text: `Fresh numbers, because Postgres applies each order to the view as it happens`, why: `That is incremental maintenance, which Postgres materialized views do not do: they change only on REFRESH.` },
      { text: `Yesterday's numbers, served normally and with no warning`, why: `Right. The view is a stored snapshot that is only as correct as its last refresh, so a skipped refresh silently serves stale data.` },
      { text: `Fresh numbers, because a stale view falls back to querying the base tables`, why: `A materialized view never re-reads the base tables on a read: that is exactly the work it exists to avoid.` },
    ],
  },

  steps: [
    { // 0 — PROBLEM
      chapter: 'problem', short: 'Slow dashboard',
      title: 'A plain view re-runs the query every time',
      body: [
        `Your dashboard shows “revenue by region.” Behind it is a query that <b>joins</b> orders to customers and <b>aggregates</b> millions of rows. On every page load it runs again from scratch — seconds of CPU and I/O for a number that barely changes.`,
        `A regular <span class="term">VIEW</span> doesn't help: it's just a saved query, expanded and re-executed on each read. The work is real, and you pay it <em>per request</em>.`,
      ],
      callout: { kind: 'warn', text: 'A plain view is only a named query. Every read re-scans, re-joins and re-aggregates the base tables — the cost repeats on each request.' },
      aside: [
        { kind: 'practice', text: `In <code>Postgres</code> a <code>CREATE VIEW</code> is pure syntactic sugar: the planner inlines its definition into every query that references it, so a dashboard hitting a many-way-join view pays that join on each load.` },
        { kind: 'gotcha', text: `Don't confuse a view with an index. A view stores no data and speeds nothing up on its own; only a materialized view (or the right indexes on the base tables) changes the work actually done per read.` },
      ],
      metrics: { latency: 2400, freshness: 0, throughput: 20, events: 0 },
      scene: { view: 'slowquery', note: 'Each read drags the full join-and-aggregate across millions of base rows.' },
    },
    { // 1 — SOLUTION
      chapter: 'solution', short: 'Materialize',
      title: 'Compute once, store the result',
      body: [
        `A <span class="term">materialized view</span> runs that expensive query <b>once</b> and saves its output to disk as real, queryable rows — a small summary table that lives alongside your data.`,
        `Now the heavy join and aggregate happen a single time, not on every visit. The dashboard's thousands of rows collapse into a handful of precomputed totals, ready to serve.`,
      ],
      callout: { kind: 'insight', text: 'Materializing turns a repeated computation into stored data: pay the query cost once at build time, not on every read.' },
      aside: [
        { kind: 'tryit', text: `In Postgres: <code>CREATE MATERIALIZED VIEW revenue_by_region AS SELECT region, sum(total) FROM orders GROUP BY region;</code> runs the aggregate once and writes the result rows to disk as a real relation.` },
        { kind: 'practice', text: `Warehouses lean on this hard — <code>BigQuery</code> and <code>Snowflake</code> both offer materialized views that pre-aggregate huge fact tables, so a dashboard scans a small rollup instead of billions of raw rows.` },
      ],
      changes: ['+ run the join + aggregate once', '+ store the result on disk', '~ a small summary table, not millions of rows'],
      metrics: { latency: 2400, freshness: 50, throughput: 60, events: 0 },
      scene: { view: 'materialize', note: 'The costly query is evaluated once; its result is written out as a compact stored table.' },
    },
    { // 2 — HOW IT WORKS
      chapter: 'technique', short: 'Fast reads',
      title: 'Reads hit the stored result directly',
      body: [
        `A query against the materialized view no longer touches the base tables at all — it reads the precomputed rows, like reading any small table. Milliseconds, not seconds.`,
        `Unlike an in-memory cache, this result is <b>durable</b> and <b>queryable</b>: you can filter it, index it, join it. It's a first-class dataset derived from your source.`,
      ],
      callout: { kind: 'tip', text: 'A materialized view is like a cache that is durable and queryable — reads scan a small stored result instead of recomputing from the base tables.' },
      aside: [
        { kind: 'tryit', text: `Because it's a real table, you can index it: <code>CREATE UNIQUE INDEX ON revenue_by_region (region);</code> — something you cannot do to a plain view or a <code>Redis</code> cache entry.` },
        { kind: 'practice', text: `Unlike a <code>Redis</code> cache, the result survives a restart and supports arbitrary SQL — filter, join, aggregate further — so it is a derived <em>dataset</em>, not just a key-value shortcut you must warm back up.` },
      ],
      metrics: { latency: 8, freshness: 50, throughput: 9000, events: 0 },
      scene: { view: 'fastread', note: 'Many readers hit the compact stored result; the base tables sit untouched.' },
    },
    { // 3 — HOW IT WORKS
      chapter: 'technique', short: 'Keep it fresh',
      title: 'Full refresh vs incremental maintenance',
      body: [
        `The catch: the stored result goes <span class="term">stale</span> as the source changes. Two ways to keep it current. <b>Full refresh</b> recomputes the whole view on a schedule — simple, but stale between runs and expensive to rebuild.`,
        `<b>Incremental maintenance</b> treats each source insert/update/delete as an <span class="term">event</span> and applies just that delta to the view — like a stream processor maintaining a running total. Always fresh, far less work per change.`,
      ],
      callout: { kind: 'insight', text: 'A materialized view is derived data maintained from the source’s change stream. Full refresh rebuilds periodically; incremental maintenance applies each change as it arrives.' },
      aside: [
        { kind: 'gotcha', text: `Postgres is the cautionary case: its <code>MATERIALIZED VIEW</code> is <b>snapshot-on-REFRESH only</b> and does <em>not</em> maintain itself incrementally. <code>REFRESH MATERIALIZED VIEW</code> recomputes the whole thing, and without <code>CONCURRENTLY</code> it locks the view against reads while it runs.` },
        { kind: 'practice', text: `True incremental maintenance comes from other systems: <code>Oracle</code> fast-refresh materialized views, and streaming engines like <code>Materialize</code> and <code>ksqlDB</code> that update the result per source change rather than rebuilding.` },
      ],
      changes: ['+ full refresh: recompute on a schedule', '+ incremental: apply each change event', '~ freshness vs rebuild cost'],
      metrics: { latency: 8, freshness: 200, throughput: 9000, events: 1 },
      scene: { view: 'refresh', note: 'Source changes stream in as events; the view updates in place instead of rebuilding.' },
    },
    { // 4 — TRADE-OFF
      chapter: 'tradeoff', short: 'The cost',
      title: 'Fast reads, paid for at write time',
      body: [
        `Materialized views are a classic <b>space-and-write for time</b> trade. You spend extra storage for the stored result, and extra work on every write (or every refresh) to keep it in sync.`,
        `And there's a <span class="term">staleness window</span>: unless you maintain it incrementally, readers see data as old as the last refresh. Materialize the queries that are read far more than they're written — not the ones that churn constantly.`,
      ],
      callout: { kind: 'warn', text: 'You trade storage and write/refresh cost for read speed, and accept a staleness window. Best for read-heavy, slowly-changing results — not write-churned data.' },
      aside: [
        { kind: 'practice', text: `The decision rule is the read/write ratio: materialize a "revenue by region" rollup read thousands of times per write, not a per-row status that changes on every order — there the maintenance cost would swamp the read savings.` },
        { kind: 'gotcha', text: `<code>REFRESH MATERIALIZED VIEW CONCURRENTLY</code> keeps the view readable during a refresh, but it requires a unique index on the view and does <em>more</em> total work than a plain refresh — a latency-vs-throughput trade, not a free lunch.` },
      ],
      metrics: { latency: 8, freshness: 200, throughput: 9000, events: 1 },
      scene: { view: 'tradeoff', note: 'Read cost plummets; storage and write/maintenance cost rise to pay for it.' },
    },
    { // 5 — RECAP
      chapter: 'recap', short: 'Recap',
      title: 'Precomputed reads, maintained from change',
      body: [
        `A materialized view precomputes an expensive query and stores the answer, so reads are instant. It stays correct by being maintained from the source's stream of changes — on a schedule, or event by event.`,
        `This is the heart of <b>derived data</b>: the same idea powers search indexes, caches, data warehouses and read-optimized replicas. Pick a refresh strategy to set where you sit on the freshness-versus-cost line.`,
      ],
      callout: { kind: 'insight', text: 'Materialize to trade storage + maintenance cost for fast reads; the refresh strategy (full vs incremental) sets the freshness/cost balance. The pattern behind indexes, caches and warehouses.' },
      aside: [
        { kind: 'practice', text: `Pick the strategy by freshness need: a nightly <code>REFRESH</code> for a finance report that only needs to be a day fresh, an incremental engine like <code>Materialize</code> for a view that must track the source within seconds.` },
        { kind: 'gotcha', text: `A materialized view is derived data, so the derived-data caveats apply: it is only as correct as its last refresh, and a failed or skipped refresh job silently serves stale numbers with no error on the read side.` },
      ],
      metrics: { latency: 8, freshness: 60, throughput: 9000, events: 1 },
      scene: { view: 'recap', note: 'Compute once, read many — a derived result kept current from the source.' },
    },
  ],
};
