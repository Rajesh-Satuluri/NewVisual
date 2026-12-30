/* content/dimension-tables.js — the "Dimension Tables" lesson, as DATA.
   Same shape as content/third-normal-form.js. Dimensions are the context half
   of a star: wide, denormalized, few rows, a surrogate key, and the verbose
   descriptive attributes every filter, group-by and label draws from.
   Rendered by db/dimension-tables-scene.js. Also: unknown / not-applicable
   member rows, inferred members for late-arriving dimensions, date-dimension
   specifics, outriggers and mini-dimensions. */

import { fmt } from '../db/learn-cards.js';

/* a small SQL block sized for the rail (asides render HTML) */
const sql = (code) => `<pre style="white-space:pre-wrap;margin:6px 0 0;padding:8px 10px;background:var(--surface);border-radius:6px;font:11px/1.45 var(--mono)"><code style="background:none;padding:0;font:inherit">${code}</code></pre>`;

export const dimensionTablesLesson = {
  id: 'dimension-tables',
  title: 'Dimension Tables',
  group: 'Dimensional Modeling',
  summary: 'Dimensions give facts their context — the who, what, where and when. They are wide and denormalized, keyed by a surrogate, and packed with the readable attributes every filter and group-by uses — plus the production details: Unknown / N/A member rows so fact keys are never NULL, inferred members for late dimensions, a proper date dimension, outriggers and mini-dimensions.',
  minutes: 12,
  level: 'intermediate',
  metrics: ['dimensions', 'attributes', 'cardinality', 'rows'],
  legend: [],
  goals: [
    { text: 'A dimension supplies the descriptive context facts lack', step: 0 },
    { text: 'Dimensions are wide and denormalized — many attributes, few rows', step: 1 },
    { text: 'A surrogate key, not the natural key, identifies each row', step: 2 },
    { text: 'Unknown (−1) and N/A (−2) member rows keep fact foreign keys NOT NULL', step: 3 },
    { text: 'A late-arriving dimension gets an inferred member, updated when the real row arrives', step: 4 },
    { text: 'Hierarchies live as columns; a date dimension adds fiscal, holiday and time-zone detail', step: 5 },
    { text: 'Outriggers link a dimension to another; mini-dimensions tame large, fast-changing ones', step: 6 },
    { text: 'Attributes are the by in every group-by and filter', step: 7 },
    { text: 'Good dimensions trade storage for readable, verbose labels', step: 8 },
  ],

  check: {
    q: `A sale for customer C-981 arrives before the CRM feed creates that customer, so the load inserts an inferred member: <code>customer_key = 2001</code>, attributes “(inferred)”, <code>is_inferred = true</code>. The next day the CRM record arrives. <code>dim_customer</code> is Type 2. What should the dimension load do?`,
    answer: 2,
    options: [
      { text: `Treat it as a change: expire row 2001 and insert a new version with the CRM values.`, why: `That is the trap the lesson warns about. The sale already loaded stays attached to the “(inferred)” row forever, because the placeholder has been turned into history.` },
      { text: `Delete row 2001, then reload the sale against a freshly minted key for C-981.`, why: `Needless churn. Facts already point at 2001, and the right fix leaves them untouched, so no fact has to be reloaded.` },
      { text: `Overwrite row 2001 in place with the CRM values and clear <code>is_inferred</code>.`, why: `Right. The placeholder was never a real version, so it gets a Type 1 overwrite even for Type 2 columns. Facts already point at 2001, so nothing else changes.` },
      { text: `Remap the sale to the −1 Unknown member, because its customer row was incomplete.`, why: `That throws away the link to C-981, which is the reason the inferred member exists. “Unknown” is for facts whose customer can’t be identified at all.` },
    ],
  },

  steps: [
    { // 0 — SETUP · anatomy
      chapter: 'setup', short: 'Context for facts',
      title: 'A dimension is the context around a fact',
      body: [
        `A fact table measures <em>what happened</em> — a sale of 3 units for $59. On its own that is almost meaningless; it has keys and numbers but no words. A <span class="term">dimension table</span> supplies the words: the <b>who, what, where, when and how</b>. <code>dim_customer</code> here turns a bare <code>customer_key</code> into a name, a city, a segment, a signup cohort.`,
        `Facts point at dimensions through foreign keys, and a dimension is shared by every fact that references it. The fact stays lean — keys and measures only — while all the descriptive richness lives once, in the dimension, ready to label and group any fact that joins to it.`,
      ],
      callout: { kind: 'insight', text: 'Facts are the measurements; dimensions are the vocabulary. Every label on a report, every filter in a slice, comes from a dimension, not a fact.' },
      aside: [
        { kind: 'practice', text: `In a star schema this is one hop: <code>fact_sales JOIN dim_customer ON fact_sales.customer_key = dim_customer.customer_key</code>, then every label (<code>name</code>, <code>city</code>, <code>segment</code>) comes from the dimension. The fact never stores a name, only the key.` },
        { kind: 'gotcha', text: `Descriptive text creeping into the fact ("just add customer_city to save a join") is how a fact table bloats. Keep description in the dimension: the fact has billions of rows, the dimension millions, so the text should live where there are fewer copies of it.` },
      ],
      metrics: { dimensions: 1, attributes: 7, cardinality: '2M', rows: '2M' },
      beats: [
        { say: 'A fact alone is keys and numbers. dim_customer turns a bare customer_key into words.', show: ['dim_customer'], para: 0,
          fx: [{ pulse: 'dim_customer.customer_key' }, { sweep: ['dim_customer.full_name', 'dim_customer.city', 'dim_customer.segment'], each: 400, at: 400 }] },
        { say: 'It supplies the who, what and where that the fact lacks.', show: ['dim_customer', 'dimension — the who / what / where'], para: 0,
          fx: [{ pulse: 'dimension — the who / what / where' }] },
        { say: 'Every fact that references customer_key shares this one row of description.', show: ['dim_customer'], para: 1,
          fx: [{ pulse: 'dim_customer.customer_key', tone: 'good' }] },
        { say: 'The fact stays lean; all the descriptive richness lives here, once.', show: [], para: 1,
          fx: [{ sweep: ['dim_customer.state', 'dim_customer.country'], each: 400 }] },
      ],
      scene: { view: 'anatomy', note: 'dim_customer — a surrogate key plus the descriptive attributes that give every sale its who and where.' },
    },
    { // 1 — TECHNIQUE · wide
      chapter: 'technique', short: 'Wide & flat',
      title: 'Wide, denormalized, and not many rows',
      body: [
        `Dimensions break the normalization habit on purpose. Where an OLTP schema would scatter customer, city, state and country across four joined tables, a dimension <b>flattens them into one wide table</b> — <span class="term">denormalized</span> by design. A real <code>dim_customer</code> or <code>dim_product</code> may run to dozens of columns.`,
        `This is affordable because dimensions have <b>few rows relative to facts</b>: millions of customers against billions of sales. Widening a 2M-row table to collapse joins is a cheap trade that makes the far larger fact table trivially easy to query — no six-way join to read a product’s category name.`,
      ],
      callout: { kind: 'tip', text: 'Denormalize the small table to simplify the big one. A wide dimension spends a little storage to erase joins from every fact query.' },
      aside: [
        { kind: 'practice', text: `A real <code>dim_product</code> runs to dozens of columns — SKU, name, brand, category, department, color, size, package type — all denormalized flat. Columnar warehouses (Snowflake, BigQuery) make this cheap: wide, low-row-count tables compress well and scan fast.` },
        { kind: 'gotcha', text: `The denormalization reintroduces the update anomalies you'd avoid in 3NF: rename a category and you rewrite every product row that carries it. That's acceptable because dimensions are small and ETL-maintained, but it's a real write the pipeline owns — the trade for join-free reads.` },
      ],
      changes: ['+ city, state, country flattened into one table', '~ joins collapsed — read any attribute without a hop'],
      metrics: { dimensions: 1, attributes: 9, cardinality: '2M', rows: '2M' },
      beats: [
        { say: 'Where an OLTP schema would split brand, category and department into joined tables, the dimension flattens them in.', show: ['dim_product', 'wide & denormalized'], para: 0,
          fx: [{ sweep: ['dim_product.brand', 'dim_product.category', 'dim_product.department'], each: 400 }, { pulse: 'wide & denormalized', at: 1200 }] },
        { say: 'Reading a product\'s category is now a column read, not a join.', show: ['dim_product'], para: 0,
          fx: [{ pulse: 'dim_product.category', tone: 'good' }] },
        { say: 'Few rows against billions of sales: widening the small table is a cheap trade.', show: ['dim_product'], para: 1,
          fx: [{ pulse: 'dim_product.product_key' }] },
      ],
      scene: { view: 'attributes', note: 'dim_product — a wide, denormalized table: brand, category, department all flattened in, no joins to read a label.' },
    },
    { // 2 — TECHNIQUE · surrogate
      chapter: 'technique', short: 'Surrogate key',
      title: 'A surrogate key, not the business key',
      body: [
        `The primary key of a dimension is a <span class="term">surrogate key</span> — a meaningless integer the warehouse mints (<code>customer_key</code>), <em>not</em> the natural business key (<code>customer_id</code> from the source system). The natural key is kept as an ordinary attribute, but the facts point at the surrogate.`,
        `Why the extra key? It <b>decouples the warehouse from source systems</b>: if a source renumbers its IDs or two merged systems collide on <code>customer_id</code>, the facts never notice. It is also what makes <b>slowly changing dimensions</b> possible — a new surrogate row can capture a customer’s old and new state while the natural key stays the same. Surrogates are compact integers too, so fact-table foreign keys and joins stay small and fast.`,
      ],
      callout: { kind: 'insight', text: 'The surrogate key is identity the warehouse controls; the natural key is identity the source controls. Point facts at the one you own.' },
      aside: [
        { kind: 'practice', text: `Mint the surrogate with a warehouse identity column — Postgres <code>GENERATED ALWAYS AS IDENTITY</code>, or an auto-increment — and keep <code>customer_id</code> (the source natural key) as a plain attribute. Facts carry the compact integer <code>customer_key</code>, so joins stay narrow and fast.` },
        { kind: 'gotcha', text: `Surrogate keys are the <em>precondition</em> for SCD Type 2: when a customer moves city you insert a new row with a new <code>customer_key</code> and the same <code>customer_id</code>, so old facts keep pointing at the old row. Use the natural key as the fact FK and you lose the ability to version history at all.` },
      ],
      changes: ['+ customer_key — warehouse-minted surrogate PK', '~ customer_id kept as a plain natural-key attribute'],
      metrics: { dimensions: 1, attributes: 9, cardinality: '2M', rows: '2M' },
      beats: [
        { say: 'customer_key is a meaningless integer the warehouse mints: the primary key facts point at.', show: ['dim_customer', 'surrogate PK — warehouse-minted'], para: 0,
          fx: [{ pulse: 'dim_customer.customer_key' }, { pulse: 'surrogate PK — warehouse-minted', at: 400 }] },
        { say: 'customer_id from the source system is kept, but only as an ordinary attribute.', show: ['dim_customer', 'natural key — just an attribute'], para: 0,
          fx: [{ pulse: 'dim_customer.customer_id' }, { pulse: 'natural key — just an attribute', at: 400 }] },
        { say: 'If a source renumbers its IDs or two systems collide, facts keyed on customer_key never notice.', show: ['dim_customer'], para: 1,
          fx: [{ lock: 'dim_customer.customer_key', label: 'stable' }] },
        { say: 'And a new surrogate per version is what makes slowly changing dimensions possible.', show: [], para: 1,
          fx: [{ pulse: 'surrogate PK — warehouse-minted', tone: 'good' }] },
      ],
      scene: { view: 'surrogate', note: 'customer_key (surrogate PK) identifies the row; customer_id (natural key) is just another attribute.' },
    },
    { // 3 — MYTH · unknown / not-applicable members
      chapter: 'myth', short: 'Unknown members',
      title: 'Unknown and N/A members: fact keys are never NULL',
      myth: {
        wrong: 'When a sale has no known customer, leave its customer_key NULL.',
        right: 'Point it at a special dimension row — customer_key −1 "Unknown" or −2 "Not applicable" — so every fact foreign key is NOT NULL.',
        why: 'An inner join drops NULL-keyed facts, so a report grouped by customer totals less than the same report grouped by store. A member row keeps every fact in every join and labels the gap honestly.',
      },
      body: [
        `Some facts have no value for a dimension. A cash sale with no loyalty card has an <em>unknown</em> customer; a sale with no promotion has a promotion that is <em>not applicable</em>. Leave <code>customer_key</code> NULL and <code>fact_sales JOIN dim_customer</code> silently drops the sale: revenue by segment no longer adds up to total revenue, and nobody is told why.`,
        `The dimensional fix is to seed every dimension with <span class="term">special member rows</span>: <code>customer_key = -1</code> labelled "Unknown" and <code>-2</code> labelled "Not applicable" (some teams add <code>-3</code> "Not yet known" for late data). The load maps a missing key to the right member, so every fact foreign key is <b>NOT NULL</b>, every join keeps every row, and the report shows an honest "Unknown" bucket that reconciles to the grand total.`,
      ],
      callout: { kind: 'warn', text: 'A NULL foreign key in a fact is a row that disappears from every inner join. Map it to −1 / −2 and declare the column NOT NULL.' },
      aside: [
        { kind: 'tryit', text: `Seed the members once, then default missing lookups to them:` + sql(`INSERT INTO dim_customer
  (customer_key, customer_id, full_name, segment)
VALUES (-1, 'UNKNOWN', 'Unknown', 'Unknown'),
       (-2, 'N/A', 'Not applicable', 'Not applicable');

-- in the fact load
SELECT COALESCE(d.customer_key, -1) AS customer_key, ...
FROM stg_sale s
LEFT JOIN dim_customer d ON d.customer_id = s.customer_id;`) + `If the surrogate is an identity column, insert the members with explicit keys (Postgres needs <code>OVERRIDING SYSTEM VALUE</code> for <code>GENERATED ALWAYS</code>).` },
        { kind: 'gotcha', text: `Keep the two meanings apart: "Unknown" means a value exists but we don't have it (a data-quality gap worth chasing); "Not applicable" means no value can exist (a sale with no promotion). Lumping both into −1 hides real data-quality problems inside a legitimate business case.` },
      ],
      changes: ['+ dim_customer rows −1 "Unknown", −2 "Not applicable"', '~ fact customer_key NOT NULL — missing maps to −1'],
      metrics: { dimensions: 1, attributes: 7, cardinality: '2M', rows: '2M' },
      beats: [
        { say: 'A cash sale comes in with no loyalty card: we don\'t know the customer.', show: ['fact_sales'], para: 0,
          fx: [{ pulse: 'fact_sales.customer_key', tone: 'warn' }] },
        { say: 'Leave customer_key NULL and an inner join to dim_customer drops the sale: segment totals come up short.', show: ['fact_sales', 'NULL key → row lost in JOIN'], para: 0,
          fx: [{ pulse: 'NULL key → row lost in JOIN', tone: 'bad' }, { cross: 'NULL key → row lost in JOIN', at: 600 }] },
        { say: 'Instead, seed dim_customer with special rows: −1 Unknown and −2 Not applicable.', show: ['dim_customer'], para: 1,
          fx: [{ sweep: ['dim_customer.customer_key = -1', 'dim_customer.customer_key = -2'], each: 500 }] },
        { say: 'The sale points at −1, so it survives every join and appears as "Unknown".', show: ['fact_sales', 'dim_customer'], para: 1,
          fx: [{ fly: ['fact_sales.customer_key', 'dim_customer.customer_key = -1'], kind: 'write', label: '-1', stay: false }, { pulse: 'dim_customer.customer_key = -1', tone: 'good', at: 900 }] },
        { say: 'Every fact foreign key can now be NOT NULL, and every report reconciles to the grand total.', show: ['fact_sales', 'every FK NOT NULL'], para: 1,
          fx: [{ pulse: 'every FK NOT NULL', tone: 'good' }] },
      ],
      scene: { view: 'unknown', note: 'dim_customer carries −1 Unknown and −2 Not applicable rows, so fact_sales.customer_key is never NULL.' },
    },
    { // 4 — TECHNIQUE · inferred member (late-arriving dimension)
      chapter: 'technique', short: 'Inferred members',
      title: 'Late-arriving dimensions: insert an inferred member',
      body: [
        `Sometimes the fact beats its dimension: a sale for customer <code>C-981</code> arrives today, but the CRM feed that creates the customer row runs tomorrow. Dropping the sale loses revenue; mapping it to −1 "Unknown" loses the link to C-981 for good unless you reprocess. The standard answer is an <span class="term">inferred member</span>.`,
        `Insert a placeholder row with just the natural key — <code>customer_key = 2001</code>, <code>customer_id = 'C-981'</code>, other attributes "(inferred)" — and flag it <code>is_inferred = true</code>. The sale gets key 2001 immediately. When the real CRM record arrives, <b>overwrite the placeholder in place</b> and clear the flag. This is a Type-1 update even for Type-2 columns: the placeholder was never a real version, so it must not become history. Facts already point at 2001, so nothing else changes.`,
      ],
      callout: { kind: 'tip', text: 'Fact first, dimension later: insert an inferred member keyed by the natural key, load the fact against it, and overwrite the placeholder when the real row arrives.' },
      aside: [
        { kind: 'practice', text: `The inferred-member step runs <em>before</em> the fact load: insert any natural keys in staging that the dimension lacks, then do the normal key lookup.` + sql(`INSERT INTO dim_customer
  (customer_id, full_name, segment, is_inferred)
SELECT DISTINCT s.customer_id,
       '(inferred)', '(inferred)', TRUE
FROM stg_sale s
WHERE NOT EXISTS (SELECT 1 FROM dim_customer d
                  WHERE d.customer_id = s.customer_id);`) },
        { kind: 'gotcha', text: `The dimension load must recognise inferred rows: if it treats the CRM record as a normal change, its SCD-2 logic will expire the placeholder and insert a "new version" — and every fact already loaded stays attached to the "(inferred)" row forever. Check <code>is_inferred</code> first and overwrite instead.` },
      ],
      changes: ['+ inferred row: customer_key 2001, customer_id C-981, is_inferred', '~ real CRM row overwrites the placeholder (Type 1), flag cleared'],
      metrics: { dimensions: 1, attributes: 7, cardinality: '2M', rows: '2M' },
      beats: [
        { say: 'A sale for customer C-981 arrives, but dim_customer has no row for them yet.', show: ['stg_sale', 'not in dim_customer yet'], para: 0,
          fx: [{ ghost: 'dim_customer' }, { pulse: 'stg_sale.customer_id = C-981', tone: 'warn' }, { pulse: 'not in dim_customer yet', at: 400 }] },
        { say: 'Insert an inferred member: a new surrogate key with just the natural key, flagged is_inferred.', show: ['stg_sale', 'dim_customer', 'insert inferred row'], para: 1,
          fx: [{ fill: 'dim_customer' }, { fly: ['stg_sale.customer_id = C-981', 'dim_customer.customer_id = C-981'], kind: 'write', label: 'C-981', stay: false }, { pulse: '#inf-flag', at: 900 }] },
        { say: 'The sale gets customer_key 2001 at once. No revenue is dropped or parked under Unknown.', show: ['stg_sale', 'dim_customer'], para: 1,
          fx: [{ fly: ['dim_customer.customer_key = 2001', 'stg_sale.amount = 80.00'], kind: 'read', label: '2001', side: 'down', stay: false }] },
        { say: 'Next day the CRM record arrives: overwrite the placeholder in place and clear the flag.', show: ['dim_customer', 'CRM record arrives later'], para: 1,
          fx: [{ fly: ['CRM record arrives later', 'dim_customer'], kind: 'write', label: 'Grace Hopper', side: 'right', stay: false }, { relabel: ['#inf-name', 'full_name = Grace Hopper'], at: 900 }, { relabel: ['#inf-seg', 'segment = Premium'], at: 1100 }, { relabel: ['#inf-flag', 'is_inferred = false'], at: 1300 }] },
        { say: 'Same key, no new version: the placeholder was never real history, and every loaded fact is already right.', show: ['dim_customer'], para: 1,
          fx: [{ tint: ['dim_customer', 'green'] }, { pulse: 'dim_customer.customer_key = 2001', tone: 'good', at: 300 }] },
      ],
      scene: { view: 'inferred', note: 'A sale for C-981 arrives first: insert an inferred dim_customer row (2001), load the sale, overwrite the row when the CRM record lands.' },
    },
    { // 5 — TECHNIQUE · hierarchy
      chapter: 'technique', short: 'Hierarchy inside',
      title: 'Hierarchies live inside the dimension',
      body: [
        `A <span class="term">hierarchy</span> — day → month → quarter → year, or product → brand → category → department — does <b>not</b> become a chain of joined tables. In dimensional design every level is just <b>another column in the same dimension row</b>. <code>dim_date</code> carries <code>full_date</code>, <code>month</code>, <code>quarter</code> and <code>year</code> all together.`,
        `That lets a user <b>drill up and down a hierarchy with no joins</b>: group by <code>month</code>, then by <code>quarter</code>, then by <code>year</code>, all from one table. The redundancy (every day in March repeats “Q1”, “2024”) is deliberate and harmless — the dimension is small, and the payoff is roll-ups that are a single <code>GROUP BY</code> away.`,
        `A production <code>dim_date</code> carries much more than the calendar: <code>fiscal_quarter</code> and <code>fiscal_year</code> for a business whose year doesn't start in January, <code>is_holiday</code> (per country if you trade in several), <code>day_of_week</code>, <code>is_weekend</code>. Time of day goes in a <b>separate</b> <code>dim_time_of_day</code> (1,440 minute rows: hour, minute, day part) — merging it into the date dimension would mean 525,600 rows per year. And decide the <b>time zone</b>: derive date keys in one declared zone (UTC or the company's reporting zone), and add a local-date key only if local-day reporting matters.`,
      ],
      callout: { kind: 'tip', text: 'A hierarchy is columns, not tables. Storing every level in each row makes drill-down a group-by instead of a join.' },
      aside: [
        { kind: 'tryit', text: `Drill up the stored hierarchy with no join: <code>SELECT quarter, SUM(net_amount) FROM fact_sales JOIN dim_date USING(date_key) GROUP BY quarter</code>, then swap <code>quarter</code> for <code>year</code>. Both levels are columns on the same <code>dim_date</code> row.` },
        { kind: 'gotcha', text: `Normalizing the hierarchy into <code>dim_month → dim_quarter → dim_year</code> turns a star into a <span class="term">snowflake</span> and re-introduces the joins dimensions exist to avoid. The repeated "Q1"/"2024" per day is deliberate redundancy — harmless on a few-thousand-row calendar, worth it for join-free drill-down.` },
        { kind: 'practice', text: `Time zones bite at midnight: a sale at 23:30 in New York on 31 March is 03:30 UTC on 1 April, so it lands in a different day, month and quarter depending on the zone you derive <code>date_key</code> in. Store the event timestamp in UTC, derive <code>date_key</code> in one documented zone, and the "March revenue" figure is stable.` },
      ],
      metrics: { dimensions: 2, attributes: 9, cardinality: '3.6K', rows: '3.6K' },
      beats: [
        { say: 'Day, month, quarter and year are all columns of one dim_date row.', show: ['dim_date'], para: 0,
          fx: [{ sweep: ['dim_date.full_date', 'dim_date.month', 'dim_date.quarter', 'dim_date.year'], each: 350 }] },
        { say: 'Drilling up is a GROUP BY on a different column: no join.', show: ['full_date', 'month', 'quarter', 'year'], para: 1,
          fx: [{ sweep: ['full_date', 'month', 'quarter', 'year'], each: 400 }] },
        { say: 'A production date dimension adds fiscal periods and holiday flags.', show: ['dim_date'], para: 2,
          fx: [{ sweep: ['dim_date.fiscal_quarter', 'dim_date.fiscal_year', 'dim_date.is_holiday'], each: 400 }] },
        { say: 'Time of day lives in its own 1,440-row dimension, not multiplied into dim_date.', show: ['dim_time_of_day', '1,440 rows · separate'], para: 2,
          fx: [{ pulse: 'dim_time_of_day' }, { pulse: '1,440 rows · separate', at: 400 }] },
        { say: 'Derive date keys in one declared time zone, or late-evening sales land on different days.', show: ['dim_time_of_day', 'date keys in one declared time zone'], para: 2,
          fx: [{ pulse: 'date keys in one declared time zone', tone: 'warn' }] },
      ],
      scene: { view: 'hierarchy', note: 'dim_date — day → month → quarter → year as columns, plus fiscal and holiday columns; time of day lives in its own dim_time_of_day.' },
    },
    { // 6 — TECHNIQUE · outriggers and mini-dimensions
      chapter: 'technique', short: 'Outriggers & mini-dims',
      title: 'Outriggers and mini-dimensions',
      body: [
        `An <span class="term">outrigger</span> is a dimension that references <em>another</em> dimension. <code>dim_customer.first_purchase_date_key</code> points at <code>dim_date</code>, so the customer's first purchase can be sliced by fiscal quarter or holiday without copying a dozen date columns into the customer row. Kimball allows outriggers in moderation; use many and the star becomes a snowflake, with the extra joins that brings.`,
        `The opposite problem is a <b>very large dimension whose attributes change fast</b>. Fifty million customers whose age band, income band and credit tier are re-scored monthly would add millions of Type-2 rows a month. Split those volatile attributes into a <span class="term">mini-dimension</span>, <code>dim_profile</code>, with one row per <em>combination</em> of band values — a few hundred rows at most — and give the fact a <code>profile_key</code>. <code>dim_customer</code> stays stable, and each sale still records the profile true when it happened (SCD Type 4; add a <code>current_profile_key</code> on the customer for Type 5).`,
      ],
      callout: { kind: 'insight', text: 'Outrigger: a dimension borrowing another dimension through a key. Mini-dimension: volatile bands pulled out of a huge dimension into a tiny one the fact references directly.' },
      calc: {
        title: 'Type-2 growth vs a mini-dimension',
        intro: `Versioning fast-changing bands inside <code>dim_customer</code> adds a row per change; a mini-dimension adds none.`,
        inputs: [
          { id: 'cust', label: 'Customers (millions)', min: 1, max: 100, value: 50, step: 1 },
          { id: 'chg', label: 'Band changes per customer per year', min: 0, max: 12, value: 2, step: 1 },
          { id: 'yrs', label: 'Years of history', min: 1, max: 10, value: 5, step: 1 },
        ],
        outputs: [
          { label: 'dim_customer rows, bands as Type 2', value: v => v.cust * 1e6 * (1 + v.chg * v.yrs), fmt: fmt.big, tone: () => 'bad', hint: 'one extra version per change' },
          { label: 'dim_customer rows, bands split out', value: v => v.cust * 1e6, fmt: fmt.big, tone: () => 'good', hint: 'one row per customer (if nothing else is Type 2)' },
          { label: 'dim_profile rows', value: () => 10 * 8 * 5, fmt: fmt.int, hint: '10 age × 8 income × 5 credit bands, at most' },
        ],
        note: v => `With ${fmt.int(v.cust)}M customers changing bands ${v.chg}× a year for ${v.yrs} years, Type 2 grows the customer dimension to <b>${fmt.big(v.cust * 1e6 * (1 + v.chg * v.yrs))}</b> rows; the mini-dimension keeps it at <b>${fmt.big(v.cust * 1e6)}</b> plus a 400-row <code>dim_profile</code>.`,
      },
      aside: [
        { kind: 'practice', text: `A good outrigger is low-cardinality reference data used by one dimension — a date (first purchase, account open), a geography, a bank's ratings table. If business users would filter facts by it directly, make it a dimension of the fact instead.` },
        { kind: 'gotcha', text: `Band the mini-dimension's attributes (age 35–44, not 37) or it isn't mini: raw ages × raw incomes recreates millions of combinations. And the fact only records a profile when a fact happens — "current profile" needs the Type-5 outrigger key on <code>dim_customer</code>.` },
      ],
      changes: ['+ outrigger: dim_customer.first_purchase_date_key → dim_date', '+ mini-dimension dim_profile; fact gets profile_key'],
      metrics: { dimensions: 4, attributes: 9, cardinality: '50M', rows: '50M' },
      beats: [
        { say: 'An outrigger: dim_customer.first_purchase_date_key points at dim_date, another dimension.', show: ['dim_customer', 'dim_date', 'outrigger'], para: 0,
          fx: [{ fly: ['dim_customer.first_purchase_date_key', 'dim_date.date_key'], kind: 'read', stay: false }, { pulse: 'outrigger', at: 900 }] },
        { say: 'The customer\'s first purchase can now be sliced by any date attribute without copying date columns.', show: ['dim_date'], para: 0,
          fx: [{ sweep: ['dim_date.full_date', 'dim_date.fiscal_year'], each: 400 }] },
        { say: 'Fast-changing bands in a 50M-row dimension would add millions of Type-2 versions a month.', show: ['dim_customer'], para: 1,
          fx: [{ tag: ['dim_customer', '50M rows'], tone: 'warn' }] },
        { say: 'Move them into a mini-dimension: dim_profile, one row per combination of bands.', show: ['dim_profile', 'mini-dimension · ≤ 400 rows'], para: 1,
          fx: [{ sweep: ['dim_profile.age_band', 'dim_profile.income_band', 'dim_profile.credit_tier'], each: 350 }, { pulse: 'mini-dimension · ≤ 400 rows', tone: 'good', at: 1000 }] },
        { say: 'The fact carries profile_key beside customer_key, so each sale records the profile true at the time.', show: ['fact_sales', 'dim_profile', 'dim_customer'], para: 1,
          fx: [{ fly: ['fact_sales.profile_key', 'dim_profile.profile_key'], kind: 'read', stay: false }, { fly: ['fact_sales.customer_key', 'dim_customer.customer_key'], kind: 'read', stay: false, at: 400 }] },
      ],
      scene: { view: 'outrigger', note: 'dim_customer → dim_date is an outrigger; dim_profile is a mini-dimension the fact references alongside dim_customer.' },
    },
    { // 7 — TRADEOFF · slice
      chapter: 'tradeoff', short: 'Slice & group',
      title: 'Attributes are the by in every query',
      body: [
        `Everything a dimension is for shows up in one query shape: <code>SELECT SUM(net_amount) … GROUP BY</code> <b>a dimension attribute</b>. Facts supply the <code>SUM</code>; dimensions supply every <code>WHERE</code>, every <code>GROUP BY</code>, every column label. “Revenue by <em>region</em> for the <em>premium</em> segment last <em>quarter</em>” is three dimension attributes wrapped around one fact measure.`,
        `This is why dimension attributes must be <b>rich and plentiful</b>: each one is a way to slice. The cost is modest write-time complexity — the ETL must look up each surrogate and maintain the wide rows — but that is paid once, in the pipeline, so that every read stays a clean star join.`,
      ],
      callout: { kind: 'insight', text: 'Count your report’s GROUP BYs and filters: every one is a dimension attribute. More good attributes means more questions answerable with no schema change.' },
      aside: [
        { kind: 'tryit', text: `Every filter and group-by is a dimension attribute: <code>SELECT region, SUM(net_amount) FROM fact_sales JOIN dim_customer USING(customer_key) WHERE segment = 'premium' GROUP BY region</code>. The fact supplies the <code>SUM</code>; <code>region</code> and <code>segment</code> are dimension columns.` },
        { kind: 'gotcha', text: `More attributes means more questions answerable with no schema change — which is why Kimball argues for verbose, spelled-out values (<code>category = 'Outdoor Furniture'</code>, not <code>cat = 7</code>). A cryptic code forces a lookup the dimension was supposed to eliminate.` },
      ],
      metrics: { dimensions: 2, attributes: 9, cardinality: '2M', rows: '2M' },
      beats: [
        { say: 'fact_sales supplies the measure: SUM(net_amount).', show: ['fact_sales'], para: 0,
          fx: [{ pulse: 'fact_sales.net_amount' }] },
        { say: 'It joins to dim_customer on customer_key.', show: ['fact_sales', 'dim_customer', 'N : 1'], para: 0,
          fx: [{ fly: ['fact_sales.customer_key', 'dim_customer.customer_key'], kind: 'read', stay: false }] },
        { say: 'dim_customer supplies every filter, group-by and label: segment, city, country.', show: ['dim_customer', 'GROUP BY segment, city…'], para: 0,
          fx: [{ sweep: ['dim_customer.segment', 'dim_customer.city', 'dim_customer.country'], each: 350 }, { pulse: 'GROUP BY segment, city…', at: 1100 }] },
        { say: 'Each extra attribute is one more way to slice, with no schema change.', show: [], para: 1,
          fx: [{ pulse: 'dim_customer', tone: 'good' }] },
      ],
      scene: { view: 'slice', note: 'fact_sales joins dim_customer on customer_key — the attributes drive the filters, group-bys and labels.' },
    },
    { // 8 — RECAP
      chapter: 'recap', short: 'Summary',
      title: 'Wide, keyed, and readable',
      body: [
        `A dimension is the descriptive half of the star: <b>wide and denormalized</b>, with <b>relatively few rows</b>, a <b>surrogate primary key</b> the warehouse owns, and <b>verbose, readable attributes</b> — real words, not cryptic codes — that serve as the filters, group-bys and labels of every query. Hierarchies ride along as extra columns so drill-down never needs a join. In production it also has <b>−1 Unknown / −2 N/A rows</b> so fact keys are never NULL, <b>inferred members</b> for facts that arrive before their dimension row, a <b>date dimension</b> with fiscal, holiday and time-zone rules, and a <b>mini-dimension</b> for attributes that change too fast to version.`,
        `Build dimensions for the reader: spell out <code>category = 'Outdoor Furniture'</code>, not <code>cat = 7</code>. The storage is cheap and the clarity compounds. Next come the <b>grain</b> that pins down a fact row and the <b>conformed dimensions</b> that let one <code>dim_date</code> serve many facts at once.`,
      ],
      callout: { kind: 'insight', text: 'Surrogate key, few rows, many rich attributes. A dimension is a dictionary the facts look words up in — make the words readable.' },
      aside: [
        { kind: 'practice', text: `The dimension checklist: surrogate PK the warehouse owns, few rows, many verbose attributes, hierarchies as columns, denormalized flat. A well-built <code>dim_date</code> is reused by every fact in the warehouse — the first conformed dimension most teams build.` },
        { kind: 'gotcha', text: `"Readable" is a design requirement, not a nicety: BI tools (Tableau, Power BI, Looker) surface the attribute values straight onto axes and legends, so <code>cat = 7</code> ships to the end user as-is. Spell the labels out in the dimension and every report inherits them.` },
      ],
      metrics: { dimensions: 2, attributes: 9, cardinality: '2M', rows: '2M' },
      beats: [
        { say: 'Lean fact, wide dimension, joined on the surrogate key.', show: ['fact_sales', 'dim_customer', 'N : 1'], para: 0,
          fx: [{ fly: ['fact_sales.customer_key', 'dim_customer.customer_key'], kind: 'read', stay: false }] },
        { say: 'Surrogate key, wide, few rows, readable.', show: ['surrogate key', 'wide', 'few rows', 'readable'], para: 0,
          fx: [{ sweep: ['surrogate key', 'wide', 'few rows', 'readable'], each: 350 }] },
        { say: 'Plus the production details: −1 / −2 members, inferred rows, a real date dimension, mini-dimensions.', show: ['dim_customer'], para: 0,
          fx: [{ pulse: 'dim_customer.customer_key', tone: 'good' }] },
        { say: 'Spell labels out: whatever the dimension says reaches every report as-is.', show: [], para: 1,
          fx: [{ pulse: 'readable', tone: 'good' }] },
      ],
      scene: { view: 'recap', note: 'fact_sales → dim_customer on the surrogate key — lean fact, wide readable dimension, star joined.' },
    },
  ],
};
