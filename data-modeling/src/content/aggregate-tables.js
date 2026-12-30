/* content/aggregate-tables.js — the "Aggregate Tables" lesson, as DATA. Same shape
   as content/third-normal-form.js. `scene` is a view-snapshot consumed by
   db/aggregate-tables-scene.js.

   A dimensional-modeling performance lesson: a pre-summarized fact table at a
   coarser grain, stored alongside the base fact, that the query layer transparently
   routes to (aggregate navigation) — trading storage and maintenance for read speed. */

import { fmt } from '../db/learn-cards.js';

export const aggregateTablesLesson = {
  id: 'aggregate-tables',
  title: 'Aggregate Tables',
  group: 'Dimensional Modeling',
  summary: 'An aggregate table is a pre-summarized fact table at a coarser grain, stored beside the base fact. Queries that match the coarser grain hit the tiny aggregate instead of scanning billions of base rows — routed transparently by aggregate navigation. Aggregates join shrunken dimensions at their grain, and distinct counts need mergeable intermediates such as HyperLogLog sketches.',
  minutes: 11,
  level: 'intermediate',
  metrics: ['facts', 'grain', 'scanRows', 'rows'],
  legend: [],
  goals: [
    { text: 'The base fact is at the finest grain — and enormous', step: 0 },
    { text: 'Coarse-grained questions still scan every fine row', step: 1 },
    { text: 'Pre-summarize to a coarser grain in an aggregate fact', step: 2 },
    { text: 'Aggregates join shrunken, conformed dimensions at their own grain', step: 3 },
    { text: 'Aggregate navigation routes queries to the best table', step: 4 },
    { text: 'The aggregate must be refreshed to stay consistent', step: 5 },
    { text: 'Distinct counts (DAU, MAU) cannot be summed across days', step: 6 },
    { text: 'Store mergeable intermediates: user-days, activity records, HLL sketches', step: 7 },
    { text: 'Trade storage and maintenance for a huge read speedup', step: 8 },
  ],

  check: {
    q: `An aggregate stores daily active users (DAU) as one number per day. A PM adds up 30 days of DAU to report monthly active users (MAU). What is wrong, and what should the aggregate store?`,
    answer: 1,
    options: [
      { text: `Nothing: counts are additive, so daily counts roll up to monthly ones like sums do.`, why: `<code>COUNT(*)</code> is additive, but <code>COUNT(DISTINCT user)</code> is not: a user active on several days is counted once per day.` },
      { text: `It overcounts repeat users; store mergeable data such as daily HLL sketches.`, why: `Right. The sum is too large by the average active days per user. Distinct counts aggregate only through user-days, a per-user activity record, or sketches that merge.` },
      { text: `It undercounts slightly; storing <code>APPROX_COUNT_DISTINCT</code> per day fixes it.`, why: `The error is an overcount, and <code>APPROX_COUNT_DISTINCT</code> returns a plain number, which is no more mergeable than an exact count.` },
      { text: `It is fine on average; use average DAU × 30 to smooth out weekends.`, why: `Average DAU × 30 is the same sum. It still counts a loyal user once for every day they were active.` },
    ],
  },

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
    { // 3 — TECHNIQUE / shrunken dimensions
      chapter: 'technique', short: 'Shrunken dims',
      title: 'An aggregate needs dimensions at its own grain',
      body: [
        `<code>agg_sales_month</code> has no <code>product_key</code> and no <code>date_key</code>: those were summed away. So it cannot join <code>dim_product</code> or <code>dim_date</code>. It joins <span class="term">shrunken dimensions</span> instead: <code>dim_category</code>, one row per category, and <code>dim_month</code>, one row per month. Each is a subset of a base dimension's rows and columns, kept at the aggregate's grain.`,
        `Shrunken does not mean redesigned. <code>dim_category.category</code> must hold exactly the same names as <code>dim_product.category</code>, or a report that compares the aggregate with the base fact will not line up. That is what makes it a <span class="term">conformed</span> dimension. Only attributes that have one value per category can come along: <code>department</code> can, <code>brand</code> cannot, because one category holds many brands.`,
      ],
      callout: { kind: 'insight', text: 'An aggregate at category × month joins dim_category and dim_month: shrunken, conformed copies of the base dimensions, holding only attributes valid at that grain.' },
      aside: [
        { kind: 'practice', text: `Derive the shrunken dimension from the base one so it can never disagree: <code>SELECT DISTINCT category, department FROM dim_product</code>, with a stable <code>category_key</code> kept by the load (do not renumber keys on every rebuild, or the aggregate's foreign keys break).` },
        { kind: 'gotcha', text: `If one category maps to two departments in <code>dim_product</code>, the <code>DISTINCT</code> returns two rows for it and the "one row per category" grain is broken. Test the shrunken dimension's key for uniqueness like any other dimension.` },
      ],
      changes: ['+ dim_category (category, department): shrunken dim_product', '+ dim_month (month, quarter, year): shrunken dim_date'],
      metrics: { facts: 2, grain: 'month', scanRows: '40K', rows: '40K' },
      beats: [
        { say: 'agg_sales_month has category_key and month_key, but no product_key or date_key.', show: ['agg_sales_month', 'no product_key · no date_key'], para: 0,
          fx: [{ sweep: ['agg_sales_month.month_key', 'agg_sales_month.category_key'] }, { pulse: 'no product_key · no date_key', tone: 'warn', at: 700 }] },
        { say: 'So it joins dim_category: one row per category, a shrunken copy of dim_product.', show: ['agg_sales_month', 'dim_category', 'shrunken dim_product'], para: 0,
          fx: [{ fly: ['agg_sales_month.category_key', 'dim_category.category_key'], kind: 'read', label: 'join', stay: false }, { pulse: 'shrunken dim_product', at: 800 }] },
        { say: 'And dim_month: one row per month, a shrunken copy of dim_date.', show: ['agg_sales_month', 'dim_month', 'shrunken dim_date'], para: 0,
          fx: [{ fly: ['agg_sales_month.month_key', 'dim_month.month_key'], kind: 'read', label: 'join', stay: false }, { pulse: 'shrunken dim_date', at: 800 }] },
        { say: 'Category names must match dim_product exactly, so aggregate and base reports line up.', show: ['dim_category'], para: 1,
          fx: [{ tag: ['dim_category', 'conformed'], tone: 'good' }] },
        { say: 'department has one value per category and comes along; brand does not, so it stays out.', show: ['dim_category', 'brand: not at this grain'], para: 1,
          fx: [{ pulse: 'dim_category.department', tone: 'good' }, { cross: 'brand: not at this grain', at: 500 }] },
      ],
      scene: { view: 'shrunken', note: 'agg_sales_month joins dim_month and dim_category: shrunken, conformed dimensions at its grain.' },
    },
    { // 4 — TECHNIQUE (navigation)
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
    { // 5 — TRADEOFF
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
    { // 6 — NUMBERS / distinct counts are not additive
      chapter: 'numbers', short: 'DAU ≠ MAU',
      title: 'Distinct counts do not add up',
      body: [
        `Some measures cannot be pre-summed at all. Store <b>daily active users</b> (DAU) as one number per day and try to get <b>monthly active users</b> (MAU) by adding them: a user active on three days is counted three times. In the picture, three days of DAU sum to 7, but only 4 different people were active.`,
        `The overcount is exactly the average number of active days per user. If a typical monthly user shows up on 10 days, summed DAU is ten times the true MAU. The more loyal your users, the more wrong the sum. That is why <code>COUNT(DISTINCT user)</code> is <span class="term">non-additive</span>: neither days nor any other grain can be summed into a coarser one.`,
      ],
      callout: { kind: 'warn', text: 'Never derive WAU or MAU by summing daily distinct counts. The sum is too large by a factor equal to the average active days per user.' },
      calc: {
        title: 'Summed daily DAU vs true MAU (30-day month)',
        intro: 'Assume the same DAU every day. Each active user counts once in MAU, but once per active day in the summed DAU.',
        inputs: [
          { id: 'dau', label: 'Daily active users', min: 1000, max: 1000000, value: 10000, log: true, step: 100 },
          { id: 'days', label: 'Avg active days per monthly user', min: 1, max: 30, value: 6, step: 1 },
        ],
        outputs: [
          { label: 'Sum of 30 daily DAUs', value: v => v.dau * 30, fmt: fmt.big, tone: () => 'bad', hint: 'what adding the daily rows gives' },
          { label: 'True MAU', value: v => v.dau * 30 / v.days, fmt: fmt.big, tone: () => 'good', hint: 'distinct users in the month' },
          { label: 'Overcount', value: v => v.days, fmt: n => `${fmt.dec(n, 0)}×` },
          { label: 'Stickiness (DAU / MAU)', value: v => v.days / 30, fmt: n => fmt.pct(n, 0) },
        ],
        bars: {
          title: 'Monthly users, two ways',
          fmt: fmt.big,
          items: v => [
            { label: 'Summed daily DAU', value: v.dau * 30, tone: 'bad' },
            { label: 'True MAU', value: v.dau * 30 / v.days, tone: 'good' },
          ],
        },
        note: v => v.days === 1
          ? `With every user active on only one day there is no overlap, and the sum happens to be right. Any return visit breaks it.`
          : `Users return on <b>${v.days}</b> days a month on average, so summing daily DAU reports <b>${fmt.big(v.dau * 30)}</b> monthly users when there are only <b>${fmt.big(v.dau * 30 / v.days)}</b>: <b>${v.days}×</b> too many.`,
      },
      metrics: { facts: 2, grain: 'day', scanRows: '30', rows: '30' },
      beats: [
        { say: 'Three days of activity: DAU is 3 on Monday, 2 on Tuesday, 2 on Wednesday.', show: ['Mon · DAU 3', 'Tue · DAU 2', 'Wed · DAU 2'], para: 0,
          fx: [{ sweep: ['Mon · DAU 3', 'Tue · DAU 2', 'Wed · DAU 2'], each: 350 }] },
        { say: 'Adding the daily counts gives 7.', show: ['Mon · DAU 3', 'Tue · DAU 2', 'Wed · DAU 2', 'SUM of daily DAU = 7'], para: 0,
          fx: [{ fly: ['Mon · DAU 3', 'SUM of daily DAU = 7'], kind: 'write', label: '3', stay: false }, { fly: ['Tue · DAU 2', 'SUM of daily DAU = 7'], kind: 'write', label: '2', stay: false, at: 300 }, { fly: ['Wed · DAU 2', 'SUM of daily DAU = 7'], kind: 'write', label: '2', stay: false, at: 600 }, { pulse: 'SUM of daily DAU = 7', tone: 'bad', at: 1300 }] },
        { say: 'But user 1 was active on all three days, and was counted three times.', show: ['Mon · DAU 3', 'Tue · DAU 2', 'Wed · DAU 2'], para: 0,
          fx: [{ sweep: ['Mon · DAU 3.user 1', 'Tue · DAU 2.user 1', 'Wed · DAU 2.user 1'], each: 300 }, { tag: ['Tue · DAU 2', 'user 1 × 3'], tone: 'bad', at: 1000 }] },
        { say: 'Only 4 different people were active: users 1, 2, 3 and 4.', show: ['distinct users = 4'], para: 0,
          fx: [{ pulse: 'distinct users = 4', tone: 'good' }] },
        { say: 'Distinct counts are not additive. Try the sliders: the overcount equals average active days per user.', show: ['COUNT(DISTINCT) is not additive', 'SUM of daily DAU = 7', 'distinct users = 4'], para: 1,
          fx: [{ pulse: 'COUNT(DISTINCT) is not additive', tone: 'warn' }, { cross: 'SUM of daily DAU = 7', at: 500 }] },
      ],
      scene: { view: 'distinct', note: 'Summed daily DAU = 7, but only 4 distinct users: user 1 is counted once per active day.' },
    },
    { // 7 — TECHNIQUE / mergeable alternatives
      chapter: 'technique', short: 'Mergeable counts',
      title: 'Store something that can be combined',
      body: [
        `The fix is to store something that <em>can</em> be combined, not a finished count. Option one: <b>recompute from the atomic activity</b>, a <code>daily_user_activity</code> table with one row per user per active day; MAU is a <code>COUNT(DISTINCT user_key)</code> over 30 days. Exact, and far smaller than raw events, but it still scans every user-day.`,
        `Option two: a <b>per-user activity record</b>, one row per user holding the dates they were active (an array, or a 30-bit bitmap), updated each day by merging today's activity into yesterday's row. DAU, WAU and MAU all come from one scan of one row per user, exactly. Option three: an <span class="term">approximate sketch</span>. A HyperLogLog sketch per day has a small fixed size (kilobytes, however many users), and sketches <b>merge</b>: combine 30 daily sketches and estimate MAU within a percent or two.`,
      ],
      callout: { kind: 'tip', text: 'Distinct counts aggregate only through mergeable intermediates: the atomic user-days, a per-user activity record, or HyperLogLog sketches. Store those, not bare counts.' },
      aside: [
        { kind: 'practice', text: `BigQuery: build <code>SELECT date_key, HLL_COUNT.INIT(user_id) AS users_hll FROM events GROUP BY date_key</code>, then MAU is <code>SELECT HLL_COUNT.MERGE(users_hll) FROM agg_daily_sketch WHERE date_key BETWEEN …</code>. Snowflake has <code>HLL_ACCUMULATE</code>, <code>HLL_COMBINE</code> and <code>HLL_ESTIMATE</code>. <code>APPROX_COUNT_DISTINCT</code> alone gives a number, which is no more mergeable than an exact count.` },
        { kind: 'gotcha', text: `Sketches are for dashboards and trends, not billing or anything audited: the error is small but nonzero, and a sketch cannot list <em>which</em> users were active. When an exact answer matters, keep the user-day or per-user table.` },
      ],
      changes: ['+ daily_user_activity: exact, one row per user-day', '+ user_days_active: one row per user, dates active', '+ agg_daily_sketch: one HLL sketch per day, mergeable'],
      metrics: { facts: 3, grain: 'day', scanRows: '30 sketches', rows: '30' },
      beats: [
        { say: 'Option one: keep one row per user per active day, and count distinct users over the window.', show: ['daily_user_activity', 'one row per user per day', 'exact · scans user-days'], para: 0,
          fx: [{ sweep: ['daily_user_activity.date_key', 'daily_user_activity.user_key'] }, { pulse: 'exact · scans user-days', at: 700 }] },
        { say: 'Option two: one row per user, holding the dates they were active, merged with today each day.', show: ['user_days_active', 'one row per user'], para: 1,
          fx: [{ fly: ['daily_user_activity', 'user_days_active.dates_active'], kind: 'write', label: 'today', stay: false }, { tag: ['user_days_active', 'updated daily'], tone: 'info', at: 900 }] },
        { say: 'From that one row per user, DAU, WAU and MAU are all exact.', show: ['user_days_active', 'exact · DAU, WAU, MAU'], para: 1,
          fx: [{ pulse: 'exact · DAU, WAU, MAU', tone: 'good' }] },
        { say: 'Option three: one HyperLogLog sketch per day, kilobytes in size however many users were active.', show: ['agg_daily_sketch', 'one small sketch per day'], para: 1,
          fx: [{ pulse: 'agg_daily_sketch.users_hll' }, { pulse: 'one small sketch per day', at: 400 }] },
        { say: 'Sketches merge: combine 30 daily sketches and estimate MAU within a percent or two.', show: ['agg_daily_sketch', 'approximate · mergeable', 'MERGE 30 sketches → MAU'], para: 1,
          fx: [{ fly: ['agg_daily_sketch.users_hll', 'MERGE 30 sketches → MAU'], kind: 'compact', label: 'MERGE', side: 'right', stay: false }, { pulse: 'MERGE 30 sketches → MAU', tone: 'good', at: 900 }] },
      ],
      scene: { view: 'sketch', note: 'User-days, a per-user activity record, or mergeable HLL sketches: three ways to answer MAU.' },
    },
    { // 8 — RECAP
      chapter: 'recap', short: 'Summary',
      title: 'Pre-summarized, consistent, invisible',
      body: [
        `An aggregate table is a pre-summarized fact table at a coarser grain, stored beside the base fact. Queries that match the coarse grain hit the tiny aggregate instead of scanning billions of base rows — routed automatically by aggregate navigation, joined to <b>shrunken dimensions</b> at its own grain, and kept consistent by a refresh pipeline. Only additive measures pre-sum: distinct counts such as MAU need a mergeable intermediate (user-days, a per-user activity record, or HyperLogLog sketches).`,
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
