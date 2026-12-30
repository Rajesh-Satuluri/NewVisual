/* content/fact-table-types.js — the "Transaction · Periodic · Accumulating"
   lesson, as DATA. Same shape as content/third-normal-form.js: each step is
   { chapter, short, title, body[], callout, changes?, metrics, scene }.

   Kimball's three fact-table grains. A fact table can measure a business
   process in exactly one of three ways, and the choice decides how rows are
   inserted, whether they are ever updated, and which measures you may safely
   add up. Also: timespan (effective-dated) facts, late-arriving facts, and
   corrections as reversal rows. Rendered by db/fact-table-types-scene.js. */

/* a small SQL block sized for the rail (asides render HTML) */
const sql = (code) => `<pre style="white-space:pre-wrap;margin:6px 0 0;padding:8px 10px;background:var(--surface);border-radius:6px;font:11px/1.45 var(--mono)"><code style="background:none;padding:0;font:inherit">${code}</code></pre>`;

export const factTableTypesLesson = {
  id: 'fact-table-types',
  title: 'Transaction · Periodic · Accumulating',
  group: 'Dimensional Modeling',
  summary: 'Every fact table is one of three grains — transaction, periodic snapshot, or accumulating snapshot — plus the effective-dated timespan variant. The grain decides how rows are written, whether they are updated, and which measures are safe to sum; late-arriving facts and corrections test whether your loads respect history.',
  minutes: 13,
  level: 'intermediate',
  metrics: ['facts', 'grain', 'rows', 'fks'],
  legend: [],
  goals: [
    { text: 'A transaction fact stores one immutable row per discrete event', step: 0 },
    { text: 'A periodic snapshot samples state at a regular interval', step: 1 },
    { text: 'An accumulating snapshot has one updatable row per process instance', step: 2 },
    { text: 'The three grains differ in write pattern, not just in shape', step: 3 },
    { text: 'A timespan fact stores one row per state with effective dates', step: 4 },
    { text: 'The grain decides which measures are additive, semi-, or non-additive', step: 5 },
    { text: 'A late-arriving fact joins the dimension version effective at the event date', step: 6 },
    { text: 'Correct facts by appending reversal rows, not by updating in place', step: 7 },
    { text: 'Pick the grain from the question the business is asking', step: 8 },
  ],

  check: {
    q: `A sale made on 2024-06-20 by customer 42 is loaded on 2024-07-05. On 1 July the customer moved: <code>dim_customer</code> has v1 (East, to 2024-06-30) and v2 (West, current). The load looks up “the current row for customer 42”. What happens?`,
    answer: 0,
    options: [
      { text: `The June sale is booked to the West, a region the customer was not in yet.`, why: `Right. An <code>is_current</code> lookup stamps the sale with v2. A late fact must join the version effective on the event date (<code>sale_date BETWEEN effective_from AND effective_to</code>), which gives v1, East.` },
      { text: `The load fails, because the sale date is outside the current row’s effective dates.`, why: `A plain <code>is_current</code> lookup never compares dates. It succeeds silently, which is exactly why the misattribution goes unnoticed.` },
      { text: `The sale is booked to the East, because the fact keeps its own sale date.`, why: `The sale date lives in <code>date_key</code>, but the region comes from whichever customer version the fact’s key points at, and the lookup chose v2.` },
      { text: `The sale is mapped to the −1 Unknown member until June is reprocessed.`, why: `Unknown is for facts whose customer can’t be found. Customer 42 exists, so the lookup does find a row: the wrong version.` },
    ],
  },

  steps: [
    { // 0 — SETUP · transaction
      chapter: 'setup', short: 'One row per event',
      title: 'The transaction fact: a row per discrete event',
      body: [
        `The <span class="term">transaction fact table</span> is the workhorse grain: it records <b>one row for each discrete event</b> as it happens — a single sale line, a payment, a click. <code>fact_sales</code> here is keyed by a surrogate <code>sale_id</code>, carries foreign keys to the product, store and date dimensions, and measures <code>quantity</code> and <code>net_amount</code>.`,
        `This is the <em>finest</em> grain a process can have, and its defining property is that rows are <b>inserted once and never updated</b>. Nothing about a completed sale line changes after the fact. Because every atomic event is preserved, you can roll these facts up any way a dimension allows — by day, by store, by category — without ever having pre-decided the answer.`,
      ],
      callout: { kind: 'insight', text: 'A transaction fact is an append-only ledger of events. Immutable rows at the finest grain give you the most analytic freedom you will ever have.' },
      aside: [
        { kind: 'practice', text: `This is the grain you reach for first and most often — an append-only event ledger that scales to billions because nothing is ever revisited. In Snowflake or BigQuery it's an <code>INSERT</code>-only table, partitioned by <code>date_key</code>, rolled up with plain <code>GROUP BY</code>.` },
        { kind: 'gotcha', text: `Finest grain means most rows: one row per sale <em>line</em>, not per order, so <code>fact_sales</code> is your biggest table. The payoff is total analytic freedom — any rollup a dimension allows — so don't pre-aggregate it away to save space, or you lose questions you haven't thought of yet.` },
      ],
      metrics: { facts: 2, grain: 'event', rows: '120M', fks: 3 },
      beats: [
        { say: 'Each sale line becomes exactly one row in fact_sales.', show: ['fact_sales', 'grain: one row per event'], para: 0,
          fx: [{ pulse: 'grain: one row per event' }] },
        { say: 'A surrogate sale_id, then foreign keys to the date, product and store dimensions…', show: ['fact_sales'], para: 0,
          fx: [{ sweep: ['fact_sales.sale_id', 'fact_sales.date_key', 'fact_sales.product_key', 'fact_sales.store_key'], each: 350 }] },
        { say: '…and the measures: quantity and net_amount.', show: ['fact_sales'], para: 0,
          fx: [{ pulse: ['fact_sales.quantity', 'fact_sales.net_amount'], tone: 'good' }] },
        { say: 'Rows are inserted once and never updated: an append-only ledger of events.', show: ['fact_sales'], para: 1,
          fx: [{ lock: 'fact_sales', label: 'immutable' }] },
        { say: 'Every atomic event is kept, so any rollup a dimension allows is still possible later.', show: [], para: 1,
          fx: [{ pulse: 'fact_sales.date_key' }, { pulse: 'fact_sales.store_key', at: 400 }] },
      ],
      scene: { view: 'transaction', note: 'fact_sales — one immutable row per sale line, keyed by sale_id, measures quantity and net_amount.' },
    },
    { // 1 — TECHNIQUE · periodic
      chapter: 'technique', short: 'Snapshot per period',
      title: 'The periodic snapshot: state sampled on a clock',
      body: [
        `Some questions are not about events but about <em>state</em> — “what was every account’s balance at the close of each day?” You cannot answer that from transactions cheaply: you would re-sum an entire ledger per account per day. The <span class="term">periodic snapshot</span> instead stores <b>one row per entity per regular period</b>. <code>fact_account_daily</code> has a row for each <code>account_key</code> on each <code>snapshot_date</code>, holding the <code>balance</code> as sampled at that instant.`,
        `Rows are still inserted and not updated, but they are dense and predictable: if you have 2M accounts, you add 2M rows every single day whether or not anything happened to each account. The snapshot trades the event detail away for a cheap, uniform answer to “what was the state at period N”.`,
      ],
      callout: { kind: 'insight', text: 'A periodic snapshot samples the world on a clock, not on an event. One row per entity per period, regular as a heartbeat — present even for a day of no activity.' },
      aside: [
        { kind: 'tryit', text: `Don't re-derive daily balances from transactions — that re-sums the whole ledger per account per day. A periodic snapshot stores the answer once: <code>fact_account_daily(account_key, snapshot_date, balance)</code>, one row per account per day, read directly.` },
        { kind: 'gotcha', text: `Snapshots are dense whether or not anything happened: 2M accounts × 365 days = 730M rows a year, dormant accounts included. That predictable bulk is the trade — you pay storage for a cheap, uniform "state at period N" instead of re-aggregating events every time.` },
      ],
      changes: ['+ snapshot_date — the period being sampled', '~ one row per account every period, event or not'],
      metrics: { facts: 2, grain: 'day', rows: '730M', fks: 2 },
      beats: [
        { say: 'The question is about state: every account\'s balance at the close of each day.', show: ['fact_account_daily'], para: 0,
          fx: [{ pulse: 'fact_account_daily.balance' }] },
        { say: 'So the table stores one row per account per snapshot_date.', show: ['fact_account_daily', 'grain: one row per account per day'], para: 0,
          fx: [{ sweep: ['fact_account_daily.snapshot_date', 'fact_account_daily.account_key'], each: 400 }, { pulse: 'grain: one row per account per day', at: 800 }] },
        { say: 'A row arrives for every account every day, active or not: 2M accounts means 2M rows a day.', show: ['fact_account_daily'], para: 1,
          fx: [{ tag: ['fact_account_daily', '+2M rows / day'], tone: 'warn' }] },
        { say: 'Event detail is traded away for a cheap, uniform answer to "what was the state at period N?".', show: [], para: 1,
          fx: [{ pulse: 'fact_account_daily.balance', tone: 'good' }] },
      ],
      scene: { view: 'periodic', note: 'fact_account_daily — one row per account per day, carrying the balance sampled at period close.' },
    },
    { // 2 — TECHNIQUE · accumulating
      chapter: 'technique', short: 'Row per process',
      title: 'The accumulating snapshot: one updatable row per process',
      body: [
        `The third grain tracks a <em>process with milestones</em> — an order that is placed, then shipped, then delivered. The <span class="term">accumulating snapshot</span> stores <b>one row per process instance</b> and carries <b>several date foreign keys</b>, one per milestone: <code>order_date_key</code>, <code>ship_date_key</code>, <code>deliver_date_key</code>.`,
        `Here the rule inverts: this row <b>is updated</b> as the process advances. It is born when the order is placed, with the later date keys pointing at an “unknown/future” member; each milestone fills in its key and refreshes the lag measures — <code>order_to_ship_days</code>, <code>ship_to_deliver_days</code>. One row walks the whole pipeline, so you can ask “how long does the average order sit between shipped and delivered?” directly. All three date keys point at the <em>same</em> <code>dim_date</code>: it plays three roles — a <span class="term">role-playing dimension</span>, usually exposed as views named <code>order_date</code>, <code>ship_date</code> and <code>deliver_date</code> so each role gets its own column names.`,
      ],
      callout: { kind: 'tip', text: 'An accumulating snapshot is a mutable row that follows one process to completion. Multiple date FKs plus lag columns turn a pipeline into a single, measurable line.' },
      aside: [
        { kind: 'practice', text: `The accumulating snapshot is the only grain that <code>UPDATE</code>s rows in place: one row per order, with <code>order_date_key</code>, <code>ship_date_key</code>, <code>deliver_date_key</code> starting at an "unknown/future" member and filled in as each milestone completes, refreshing <code>ship_to_deliver_days</code> as it goes.` },
        { kind: 'gotcha', text: `In-place updates fight columnar warehouses: Redshift and BigQuery are built for append, so a high-churn accumulating snapshot of millions of open processes can be costly to <code>UPDATE</code> repeatedly. It's the right grain for pipeline lag; the update churn scales with the number of <em>open</em> processes, while completed rows sit untouched.` },
      ],
      changes: ['+ order_date / ship_date / deliver_date FKs', '~ all three → one dim_date, playing three roles', '! row UPDATED in place as milestones complete'],
      metrics: { facts: 2, grain: 'process', rows: '40M', fks: 3 },
      beats: [
        { say: 'One row per order, born when the order is placed.', show: ['fact_order_pipeline', 'grain: one row per order'], para: 0,
          fx: [{ pulse: 'grain: one row per order' }, { pulse: 'fact_order_pipeline.order_id', at: 400 }] },
        { say: 'Each milestone has its own date key: ordered, shipped, delivered.', show: ['fact_order_pipeline'], para: 0,
          fx: [{ sweep: ['fact_order_pipeline.order_date_key', 'fact_order_pipeline.ship_date_key', 'fact_order_pipeline.deliver_date_key'], each: 400 }] },
        { say: 'When the order ships, the same row is updated: ship_date_key fills in and order_to_ship_days is refreshed.', show: ['fact_order_pipeline', 'UPDATED as it advances'], para: 1,
          fx: [{ fly: ['UPDATED as it advances', 'fact_order_pipeline.ship_date_key'], kind: 'write', label: 'shipped', side: 'left', stay: false }, { pulse: 'fact_order_pipeline.order_to_ship_days', at: 900 }] },
        { say: 'All three date keys point at one dim_date, which plays three roles.', show: ['fact_order_pipeline', 'dim_date', 'role-playing: 3 date roles'], para: 1,
          fx: [{ fly: ['fact_order_pipeline.order_date_key', 'dim_date.date_key'], kind: 'read', stay: false }, { fly: ['fact_order_pipeline.deliver_date_key', 'dim_date.date_key'], kind: 'read', stay: false, at: 300 }, { pulse: 'role-playing: 3 date roles', at: 900 }] },
        { say: 'One row walks the whole pipeline, so the lag between milestones is just a column.', show: ['fact_order_pipeline'], para: 1,
          fx: [{ pulse: 'fact_order_pipeline.ship_to_deliver_days', tone: 'good' }] },
      ],
      scene: { view: 'accumulating', note: 'fact_order_pipeline — one row per order, multiple date FKs updated as it ships and delivers; lag measured in place.' },
    },
    { // 3 — TECHNIQUE · compare
      chapter: 'technique', short: 'Three side by side',
      title: 'Three grains, three write patterns',
      body: [
        `Lined up, the three are easy to tell apart by <b>how rows behave over time</b>, not by how they look at rest. <span class="term">Transaction</span>: insert one row per event, never touch it again. <span class="term">Periodic</span>: insert one dense row per entity per period, never touch it again. <span class="term">Accumulating</span>: insert one row per process, then <em>update</em> it repeatedly until the process ends.`,
        `The accumulating grain is the only one that re-writes rows, which is exactly why it is the one you reach for when the measure you care about is the <b>lag between milestones</b>. The other two are append-only and scale to billions of rows precisely because nothing is ever revisited.`,
      ],
      callout: { kind: 'insight', text: 'Shape alone will not tell you the grain — ask whether a row, once written, is ever updated. Only the accumulating snapshot says yes.' },
      aside: [
        { kind: 'practice', text: `The tell is behavior over time, not shape at rest: <b>transaction</b> inserts once and never touches the row; <b>periodic</b> inserts one dense row per entity per period and never touches it; <b>accumulating</b> inserts once then updates until the process ends. Only the third re-writes rows.` },
        { kind: 'gotcha', text: `Two tables can look identical at rest and be different grains — a date FK plus measures describes all three. Ask "once written, is this row ever updated?"; if you can't answer, you haven't actually declared the grain, and your <code>SUM</code>s may be double-counting.` },
      ],
      metrics: { facts: 2, grain: '3 types', rows: '890M', fks: 3 },
      beats: [
        { say: 'Transaction: insert one row per event and never touch it again.', show: ['Transaction', 'sale_id, date, store…', 'never updated', 'event grain'], para: 0,
          fx: [{ pulse: 'never updated', tone: 'good' }] },
        { say: 'Periodic: insert one dense row per entity per period, also never updated.', show: ['Periodic', 'snapshot_date, acct…', 'dense, regular', 'period grain'], para: 0,
          fx: [{ pulse: 'dense, regular' }] },
        { say: 'Accumulating: insert one row per process, then update it until the process ends.', show: ['Accumulating', 'order, ship, deliver…', 'INSERT then UPDATE', 'tracks milestone lag', 'process grain'], para: 0,
          fx: [{ pulse: 'INSERT then UPDATE', tone: 'warn' }] },
        { say: 'Ask "once written, is this row ever updated?" Only the accumulating snapshot says yes.', show: [], para: 1,
          fx: [{ pulse: 'INSERT only', tone: 'good' }, { pulse: 'INSERT then UPDATE', tone: 'warn', at: 500 }] },
      ],
      scene: { view: 'compare', note: 'Transaction · Periodic · Accumulating — distinguished by write pattern: insert-only, insert-only, or insert-then-update.' },
    },
    { // 4 — TECHNIQUE · timespan
      chapter: 'technique', short: 'Timespan facts',
      title: 'The timespan fact: one row per state, with effective dates',
      body: [
        `A daily snapshot stores a row per account per day even when nothing changed — account 7's balance of 500 is written nine times before it moves. A <span class="term">timespan fact</span> (also called an <em>effective-dated</em> fact) stores <b>one row per state</b> instead, with the window it was true: <code>balance = 500</code> from <code>2024-03-01</code> to <code>2024-03-09</code>, then <code>balance = 650</code> from <code>2024-03-10</code> to <code>9999-12-31</code>.`,
        `It uses the same convention as a Type-2 dimension: <code>effective_to</code> is the day before the next change, so "balance on 2024-03-05" is <code>WHERE DATE '2024-03-05' BETWEEN effective_from AND effective_to</code>. Two rows replace 31 for the month. The cost moves to the write: a change must close the open row and insert the next one, like an SCD 2 load. Use it when state changes rarely and you need "as of any instant"; use a periodic snapshot when changes are frequent or reports always read period ends.`,
      ],
      callout: { kind: 'insight', text: 'Periodic snapshot = a row per period, changed or not. Timespan fact = a row per state, with effective_from / effective_to. Same "state at time t" question, far fewer rows when change is rare.' },
      aside: [
        { kind: 'tryit', text: `Month-end balances from the timespan fact, one per account:` + sql(`SELECT f.account_key, f.balance
FROM fact_balance_span f
WHERE DATE '2024-03-31'
      BETWEEN f.effective_from AND f.effective_to;`) + `The same query works for any date — no row has to exist for that day.` },
        { kind: 'gotcha', text: `Spans must not overlap or leave gaps per account, or an as-of query returns two balances or none. Enforce it in the load (close the open row in the same transaction as the insert); Postgres can enforce no overlap with an exclusion constraint on <code>daterange(effective_from, effective_to, '[]')</code>.` },
      ],
      changes: ['+ effective_from / effective_to on each fact row', '~ one row per state change, not per period'],
      metrics: { facts: 2, grain: 'state span', rows: '2 / mo', fks: 1 },
      beats: [
        { say: 'The daily snapshot writes account 7\'s balance every day, even while it stays 500.', show: ['fact_account_daily', '31 rows / month'], para: 0,
          fx: [{ sweep: ['fact_account_daily.Mar 01', 'fact_account_daily.Mar 02', 'fact_account_daily.… 7 more days', 'fact_account_daily.Mar 10', 'fact_account_daily.… 21 more days'], each: 300 }, { pulse: '31 rows / month', tone: 'warn', at: 1500 }] },
        { say: 'A timespan fact writes one row per state: 500 from 2024-03-01 to 2024-03-09.', show: ['fact_balance_span'], para: 0,
          fx: [{ pulse: 'fact_balance_span.balance = 500' }] },
        { say: 'When the balance changes on 03-10, that row closes the day before and a new open row starts, to 9999-12-31.', show: ['fact_balance_span', '2 rows / month'], para: 1,
          fx: [{ grow: 'fact_balance_span.balance = 650' }, { pulse: '2 rows / month', tone: 'good', at: 600 }] },
        { say: 'Any as-of question is a BETWEEN on the window: on 2024-03-05 the balance was 500.', show: ['fact_balance_span', 'as of 03-05 → BETWEEN'], para: 1,
          fx: [{ fly: ['as of 03-05 → BETWEEN', 'fact_balance_span.balance = 500'], kind: 'read', label: '03-05', side: 'up', stay: false }] },
      ],
      scene: { view: 'timespan', note: 'Account 7 in March: 31 daily snapshot rows, or 2 timespan rows with effective_from / effective_to.' },
    },
    { // 5 — TRADEOFF · additivity
      chapter: 'tradeoff', short: 'Additivity',
      title: 'The grain decides what you may add up',
      body: [
        `Each grain carries an <span class="term">additivity</span> contract. A transaction measure like <code>net_amount</code> is <b>fully additive</b> — sum it across any and every dimension and the total is meaningful. A periodic snapshot’s <code>balance</code> is <b>semi-additive</b>: you may add balances across accounts, but <em>never</em> across time, because summing Monday’s and Tuesday’s balance is nonsense — you want the latest, or an average.`,
        `The accumulating snapshot’s lag measures, like “days to ship”, are actually <b>additive</b>: <code>SUM(days_to_ship)</code> is meaningful, and an average is that sum divided by a count of orders. What is <b>non-additive</b> is a ratio or percentage — an on-time rate, a margin percent — which you must re-derive from its additive parts rather than add up. Getting this wrong produces reports that are confidently, invisibly false. The grain is therefore not a storage detail — it tells every downstream query which aggregations are legal.`,
      ],
      callout: { kind: 'warn', text: 'Summing a semi-additive balance across time is the classic silent error. The grain, not the column type, tells you which SUM is a lie.' },
      aside: [
        { kind: 'practice', text: `Additivity follows from grain. Transaction <code>net_amount</code>: fully additive, sum across any dimension including time. Periodic <code>balance</code>: semi-additive — <code>SUM</code> across accounts, but across time use <code>AVG</code> or the latest. Accumulating lags like <code>days_to_ship</code>: additive — sum them, then divide by <code>COUNT(*)</code> for the average. Ratios like an on-time rate: non-additive — re-derive, never sum.` },
        { kind: 'gotcha', text: `Summing a semi-additive balance across time is the classic silent error: <code>SUM(balance)</code> over a month in Tableau or Power BI returns a huge, meaningless number with no error. BI tools default to <code>SUM</code>, so you must set balance's time aggregation to average or last-value yourself.` },
      ],
      metrics: { facts: 2, grain: 'additivity', rows: '890M', fks: 3 },
      beats: [
        { say: 'net_amount is fully additive: sum it across any dimension, time included.', show: ['Additive — sum across anything', 'SUM ✓'], para: 0,
          fx: [{ pulse: 'SUM ✓', tone: 'good' }] },
        { say: 'A balance is semi-additive: add it across accounts, but never across days. Use the latest or an average.', show: ['Semi-additive — not across time', 'avg over time'], para: 0,
          fx: [{ pulse: 'avg over time', tone: 'warn' }] },
        { say: 'Lags like days_to_ship are additive too: sum them, then divide by the count of orders.', show: ['Additive — sum across anything', 'SUM ✓'], para: 1,
          fx: [{ pulse: 'Additive — sum across anything' }] },
        { say: 'Ratios such as an on-time rate are non-additive: re-derive them from their additive parts.', show: ['Non-additive — never summed', 'no SUM'], para: 1,
          fx: [{ pulse: 'no SUM', tone: 'bad' }] },
      ],
      scene: { view: 'additivity', note: 'Additive · semi-additive · non-additive — the grain, not the data type, says which measures you may safely sum.' },
    },
    { // 6 — TECHNIQUE · late-arriving facts
      chapter: 'technique', short: 'Late-arriving facts',
      title: 'Late-arriving facts: join the version that was true then',
      body: [
        `Facts don't always arrive on time: a store's sales upload fails for two weeks, a partner sends last month's orders today. Here a sale made on <code>2024-06-20</code> is loaded on <code>2024-07-05</code>. Meanwhile customer 42 moved: <code>dim_customer</code> now has v1 (East, to <code>2024-06-30</code>) and v2 (West, current).`,
        `The usual surrogate-key lookup — "the current row for customer 42" — would stamp the sale with v2 and book a June sale in the <b>West</b>, where the customer wasn't yet. A late-arriving fact must look up the version <b>effective at the event date</b>: <code>sale_date BETWEEN effective_from AND effective_to</code>, which gives v1, <code>customer_sk = 1</code>. Then rebuild any snapshot or aggregate that already covers that past period.`,
      ],
      callout: { kind: 'warn', text: 'Look up dimension keys by the event date, not the load date. "is_current" is only right for facts that arrive the day they happen.' },
      aside: [
        { kind: 'tryit', text: `A point-in-time key lookup that is safe for on-time and late facts alike:` + sql(`INSERT INTO fact_sales (customer_sk, date_key, amount)
SELECT d.customer_sk, s.date_key, s.amount
FROM stg_sale s
JOIN dim_customer d
  ON d.customer_id = s.customer_id
 AND s.sale_date BETWEEN d.effective_from
                     AND d.effective_to;`) + `Use it for every load and late data needs no special path.` },
        { kind: 'gotcha', text: `Late facts land in <em>old</em> partitions. Incremental aggregates, month-end snapshots and anything already published for June must be recomputed, so pipelines usually reprocess a trailing window (say the last 7–30 days) rather than only "today". And if customer 42 isn't in the dimension at all yet, that's a late-arriving <em>dimension</em>: insert an inferred member row and fix it up later.` },
      ],
      changes: ['+ sale 2024-06-20, loaded 2024-07-05', '~ key lookup by sale_date BETWEEN effective_from AND effective_to → sk 1', '! is_current lookup would give sk 2 (West) — wrong'],
      metrics: { facts: 2, grain: 'event', rows: '120M', fks: 3 },
      beats: [
        { say: 'A sale from 2024-06-20 arrives late, loaded on 2024-07-05.', show: ['stg_sale'], para: 0,
          fx: [{ pulse: 'stg_sale.sale_date = 2024-06-20' }, { pulse: 'stg_sale.loaded_on = 2024-07-05', tone: 'warn', at: 500 }] },
        { say: 'Meanwhile customer 42 moved: v1 East closed on 2024-06-30, v2 West is current.', show: ['dim_customer · v1', 'dim_customer · v2'], para: 0,
          fx: [{ pulse: 'dim_customer · v1.effective_to = 2024-06-30' }, { pulse: 'dim_customer · v2.is_current = true', at: 500 }] },
        { say: 'The usual "current row" lookup would pick v2 and book a June sale in the West.', show: ['stg_sale', 'dim_customer · v2', 'is_current → sk 2'], para: 1,
          fx: [{ fly: ['stg_sale.customer_id = 42', 'dim_customer · v2.customer_sk = 2'], kind: 'bad', label: 'sk 2', stay: false }, { cross: 'is_current → sk 2', at: 900 }] },
        { say: 'Look up by the event date instead: 2024-06-20 falls in v1\'s window, so the sale gets customer_sk 1.', show: ['stg_sale', 'dim_customer · v1', 'BETWEEN → sk 1'], para: 1,
          fx: [{ fly: ['stg_sale.sale_date = 2024-06-20', 'dim_customer · v1.customer_sk = 1'], kind: 'read', label: 'sk 1', stay: false }, { pulse: 'BETWEEN → sk 1', tone: 'good', at: 900 }] },
        { say: 'Then rebuild anything that already summarised June: the late row changed a past period.', show: [], para: 1,
          fx: [{ pulse: 'stg_sale.sale_date = 2024-06-20', tone: 'warn' }] },
      ],
      scene: { view: 'late', note: 'A June sale loaded in July: the key lookup must use the sale date (→ v1, East), not is_current (→ v2, West).' },
    },
    { // 7 — TRADEOFF · corrections as reversals
      chapter: 'tradeoff', short: 'Reversal rows',
      title: 'Corrections: append a reversal, don\'t update in place',
      body: [
        `Sale 1001 was loaded with <code>net_amount = 120.00</code>; three days later the source says it should have been <code>102.00</code>. The tempting fix is <code>UPDATE fact_sales SET net_amount = 102 …</code>. The ledger fix is to <b>append</b> two rows: a <span class="term">reversal</span> of <code>−120.00</code> and the corrected <code>+102.00</code> (or a single <span class="term">adjustment</span> row of <code>−18.00</code>). <code>SUM(net_amount)</code> for sale 1001 is 102 either way.`,
        `Append-only is preferred for good reasons. <b>Reproducibility</b>: with a <code>loaded_at</code> column, last week's report can be re-run exactly as it was published. <b>Audit</b>: the correction is visible, not silent. <b>Cost</b>: columnar warehouses and lake tables store data in immutable files, so an update rewrites whole files or micro-partitions, while an insert just adds one. <b>Downstream</b>: incremental aggregates and change feeds simply add the new rows' deltas. The price: a sale is now several rows, so counts need care.`,
      ],
      callout: { kind: 'tip', text: 'Treat a transaction fact as a ledger: never edit a posted line, post a reversal. SUM stays right, history stays reproducible, and loads stay insert-only.' },
      aside: [
        { kind: 'practice', text: `Give each row its own key (<code>fact_row_id</code>) and keep <code>sale_id</code> as a degenerate dimension, plus <code>row_type</code> ('original' / 'reversal' / 'correction') and <code>loaded_at</code>. "As reported on 2024-06-03" is then <code>WHERE loaded_at &lt; DATE '2024-06-04'</code> — the corrected rows simply aren't there yet.` },
        { kind: 'gotcha', text: `<code>COUNT(*)</code> now counts ledger lines, not sales: sale 1001 is three rows. Count sales with <code>COUNT(DISTINCT sale_id)</code> (and decide how a fully reversed sale should count). Measures stay additive; it's the row count that stopped meaning "number of events".` },
      ],
      changes: ['+ reversal row: sale 1001 · −120.00', '+ correction row: sale 1001 · +102.00', '! no UPDATE of the posted row'],
      metrics: { facts: 2, grain: 'event', rows: '120M', fks: 3 },
      beats: [
        { say: 'Sale 1001 was posted at 120.00, but the true amount is 102.00.', show: ['fact_sales'], para: 0,
          fx: [{ pulse: 'fact_sales.sale 1001 · +120.00' }] },
        { say: 'Updating the posted row in place would hide that last week\'s reports said 120.', show: ['UPDATE … SET net_amount = 102'], para: 0,
          fx: [{ cross: 'UPDATE … SET net_amount = 102' }] },
        { say: 'Instead append a reversal of −120.00 that cancels the original line…', show: ['fact_sales'], para: 0,
          fx: [{ grow: 'fact_sales.sale 1001 · −120.00' }, { fly: ['fact_sales.sale 1001 · −120.00', 'fact_sales.sale 1001 · +120.00'], kind: 'write', label: '−120', side: 'left', stay: false, at: 400 }] },
        { say: '…and a correction of +102.00. The SUM for sale 1001 is now 102.', show: ['fact_sales', 'SUM = 102.00'], para: 0,
          fx: [{ grow: 'fact_sales.sale 1001 · +102.00' }, { pulse: 'SUM = 102.00', tone: 'good', at: 500 }] },
        { say: 'Inserts only: reproducible reports, a visible audit trail, and no file rewrites in a columnar store.', show: ['fact_sales', 'append-only ledger'], para: 1,
          fx: [{ pulse: 'append-only ledger', tone: 'good' }, { sweep: ['fact_sales.sale 1001 · +120.00', 'fact_sales.sale 1001 · −120.00', 'fact_sales.sale 1001 · +102.00'], at: 400 }] },
      ],
      scene: { view: 'reversal', note: 'Sale 1001 corrected from 120 to 102 by appending a reversal and a correction — the posted row is never updated.' },
    },
    { // 8 — RECAP
      chapter: 'recap', short: 'Summary',
      title: 'Choose the grain from the question',
      body: [
        `Three grains, chosen by the question the business asks. “What happened, and when?” → a <b>transaction</b> fact, append-only at the event grain. “What was the state at the end of each period?” → a <b>periodic snapshot</b>, one dense row per entity per period. “How long does this process take, and where does it stall?” → an <b>accumulating snapshot</b>, one row per instance updated through its milestones. “What was the state at any instant?” with rare changes → a <b>timespan</b> fact with effective dates.`,
        `Match the grain to the measure, respect each one’s additivity, load late facts against the dimension version that was true at the event date, and correct mistakes with reversal rows rather than <code>UPDATE</code>s — and the fact table answers its questions cheaply, honestly and reproducibly. The next lessons build the other half of the star — the <b>dimensions</b> these facts point at, and the discipline of <b>declaring the grain</b> before you choose either.`,
      ],
      callout: { kind: 'insight', text: 'Transaction for events, periodic for state, accumulating for pipelines. The question picks the grain; the grain picks everything else.' },
      aside: [
        { kind: 'practice', text: `Pick from the question: "what happened, when?" → transaction; "what was the state each period?" → periodic snapshot; "how long does this process take, where does it stall?" → accumulating snapshot. The question fixes the grain, and the grain fixes write pattern and additivity.` },
        { kind: 'gotcha', text: `The three aren't exclusive — a mature warehouse often has all three for one process: a transaction fact of order lines, a daily periodic snapshot of open orders, and an accumulating snapshot of the order pipeline. They answer different questions; don't force one grain to do all three.` },
      ],
      metrics: { facts: 2, grain: '3 types', rows: '890M', fks: 3 },
      beats: [
        { say: '"What happened, and when?" A transaction fact, append-only at the event grain.', show: ['Transaction'], para: 0,
          fx: [{ pulse: 'Transaction', tone: 'good' }] },
        { say: '"What was the state at the end of each period?" A periodic snapshot.', show: ['Periodic'], para: 0,
          fx: [{ pulse: 'Periodic', tone: 'good' }] },
        { say: '"How long does this process take?" An accumulating snapshot, updated through its milestones.', show: ['Accumulating'], para: 0,
          fx: [{ pulse: 'Accumulating', tone: 'good' }] },
        { say: 'Load late facts by event date and correct with reversal rows: the facts stay honest and reproducible.', show: [], para: 1,
          fx: [{ pulse: 'INSERT only', tone: 'good' }] },
      ],
      scene: { view: 'recap', note: 'Transaction · Periodic · Accumulating — one process, three possible fact grains, each answering a different question.' },
    },
  ],
};
