/* content/scd-lab.js — the "Slowly-Changing Dimension Lab" lesson, as DATA.
   Same shape as content/normalization-lab.js: each step is { chapter, short,
   title, body[], callout, changes?, metrics, scene }. `scene` is a view-snapshot
   consumed by db/scd-lab-scene.js. A STEPPED lab — one fixed snapshot per step —
   rendered through the shared course shell.

   One concrete change — customer 42 moves from the East region to the West —
   is walked through each slowly-changing-dimension strategy, so you watch the
   same event either erase or preserve the history that the fact table depends on. */

export const scdLabLesson = {
  id: 'scd-lab',
  title: 'Slowly-Changing Dimension Lab',
  group: 'Interactive Labs',
  summary: 'Watch one customer move from East to West, and apply each slowly-changing-dimension strategy to the same change — seeing exactly when a past sale keeps its history and when it is silently rewritten.',
  minutes: 18,
  level: 'intermediate',
  metrics: ['scdVersions', 'dimensions', 'history', 'redundancy'],
  legend: [],
  goals: [
    { text: 'Facts are booked against the dimension row as it stood at the time', step: 0 },
    { text: 'An attribute changes — overwrite the row, or keep the old value too?', step: 1 },
    { text: 'Type 1 overwrites in place — past facts silently re-attribute', step: 2 },
    { text: 'Type 2 adds a dated version — each fact keeps the version it was sold under', step: 3 },
    { text: 'Join facts to the version valid on the sale date — an as-of join', step: 4 },
    { text: 'Audit the validity windows for gaps and overlaps with LEAD', step: 5 },
    { text: 'Type 3 stores one prior value in a column — cheap, but a single lookback', step: 6 },
    { text: 'Match the SCD type (0, 1, 2, 3 or 6) to how much history each attribute deserves', step: 7 },
  ],

  check: {
    q: `<code>dim_customer</code> tracks region as Type 3 (<code>current_region</code>, <code>prior_region</code>). Customer 42 was East when a 2023 sale was booked, moved to West in 2024 and to North in 2025. What can a report now say about that sale’s region?`,
    answer: 1,
    options: [
      { text: `East, because the sale’s surrogate key still points at the East version.`, why: `That is how Type 2 works. Type 3 keeps one row per customer, so there is no East version for the sale to point at.` },
      { text: `East is lost: the second move pushed it out of <code>prior_region</code>.`, why: `Right. Type 3 has room for exactly one previous value. It answers “before vs after”, not “as of any date”.` },
      { text: `West, because <code>prior_region</code> holds the value at the time of the sale.`, why: `<code>prior_region</code> holds the value just before the latest change, whenever that was. It is not tied to any fact’s date.` },
      { text: `East, because Type 3 shifts each older value into a new column.`, why: `Type 3 adds one previous-value column, not a column per change. A second change overwrites the first previous value.` },
    ],
  },

  steps: [
    { // 0 — SETUP
      chapter: 'setup', short: 'The link',
      title: 'A fact points at a dimension',
      body: [
        `Here is the setup every warehouse has: a <code>fact_sales</code> row records one sale, and it points at <code>dim_customer</code> through a <span class="term">surrogate key</span> — not the business <code>customer_id</code>, but a key the warehouse mints for each row of the dimension. Our sale was booked in <b>2023</b>, when customer 42 lived in the <b>East</b> region, so the fact points at the dimension row that said <em>East</em>.`,
        `That link is the whole point of a dimension: a report can slice <code>fact_sales</code> <b>by region</b> because every sale carries a key into <code>dim_customer</code>. The quiet assumption is that the row it points at still describes the customer <em>as they were when the sale happened</em>. A <span class="term">slowly-changing dimension</span> is what happens when that assumption is tested.`,
      ],
      callout: { kind: 'insight', text: 'A fact is a photograph of a moment. It points at the dimension row that was true then — so what you do to that row later decides what the old photograph shows.' },
      metrics: { scdVersions: 1, dimensions: 1, history: 1, redundancy: 0 },
      scene: { view: 'setup', note: 'fact_sales (2023) → dim_customer via surrogate key; customer 42 is in the East region.' },
    },
    { // 1 — PROBLEM
      chapter: 'problem', short: 'The change',
      title: 'An attribute changes',
      body: [
        `On 1 July 2024 the source system tells us customer 42 has <b>moved to the West region</b>. Same <code>customer_id</code> — it is the same person — but one attribute, <code>region</code>, now has a new value. The natural key did not change; a descriptive column did. This is the defining shape of a slowly-changing dimension.`,
        `Now the fork: what do we do to <code>dim_customer</code>? We can <b>overwrite</b> the region in place so the table always shows the current truth, or we can <b>keep the old value too</b> so that 2023 sale can still see the East it was booked under. The rest of this lab applies the three classic answers to this one change.`,
      ],
      callout: { kind: 'warn', text: 'The question is never "is the new value right?" — it is "does anything still need the old value?" A fact booked under the old value is exactly that something.' },
      changes: ['~ source: customer 42 region East → West', '? overwrite in place — always current', '? keep a version — preserve the past'],
      metrics: { scdVersions: 1, dimensions: 1, history: 1, redundancy: 0 },
      scene: { view: 'change', note: 'The source changes customer 42 region East → West. Overwrite, or version?' },
    },
    { // 2 — TYPE 1
      chapter: 'technique', short: 'Type 1',
      title: 'Type 1: overwrite in place',
      body: [
        `The simplest answer is <span class="term">Type 1</span>: just <code>UPDATE</code> the row. <code>region</code> becomes <em>West</em>, the row count never grows, and every report now reads the current region. For attributes where history genuinely does not matter — a corrected spelling, a fixed typo — this is exactly right.`,
        `But look at the 2023 sale. It still points at the same row, and that row now says <b>West</b>. The sale that happened while the customer was in the East is <em>silently re-attributed</em> to the West — last year's regional totals change today, with no record that they did. Type 1 does not just drop history; it <b>rewrites the past</b>.`,
      ],
      callout: { kind: 'warn', text: 'Type 1 keeps only the current truth. Any fact booked under the old value now reports under the new one — a reporting bug that looks exactly like clean data.' },
      changes: ['~ dim_customer.region = West (in place)', '! 2023 sale now reports as West', '− East value gone — no history kept'],
      metrics: { scdVersions: 1, dimensions: 1, history: 1, redundancy: 0 },
      scene: { view: 'type1', note: 'Type 1: region overwritten to West. The 2023 fact silently re-reads as West — history lost.' },
      task: {
        kind: 'pick', title: 'Which published numbers move?',
        prompt: `Last year’s finance pack reported 2023 sales by region. After the Type 1 overwrite, finance re-runs the same 2023 queries. Which figures come out <b>different</b> from the published ones?`,
        options: [
          { text: `2023 sales for the East region`, ok: true, why: `Customer 42’s 2023 sale now joins to a row that says West, so East loses it.` },
          { text: `2023 sales for the West region`, ok: true, why: `West gains a sale that happened while the customer was in the East.` },
          { text: `Total 2023 sales across all regions`, ok: false, why: `The sale still exists and still counts once; only its region label moved. The grand total is unchanged.` },
          { text: `The number of sales in 2023`, ok: false, why: `No fact row was added or removed. Type 1 changes the dimension, not the fact table.` },
          { text: `Customer 42’s lifetime spend`, ok: false, why: `Grouping by customer, not region, is unaffected: the customer key and the amounts are the same.` },
        ],
        explain: `Type 1 moves facts <b>between</b> groups of the changed attribute; totals that do not group by it stay put. That is why the bug is hard to spot: the grand total still reconciles.`,
      },
    },
    { // 3 — TYPE 2
      chapter: 'technique', short: 'Type 2',
      title: 'Type 2: a new dated version',
      body: [
        `<span class="term">Type 2</span> keeps the past. Instead of overwriting, we <b>close</b> the old row — set its <code>effective_to</code> to the day <em>before</em> the change (<code>2024-06-30</code>) and <code>is_current</code> to false — and <b>insert a new row</b> with a fresh surrogate key, the new region, <code>effective_from = 2024-07-01</code>, an open <code>effective_to</code> (<code>9999-12-31</code>), and <code>is_current = true</code>. One natural key, two rows, each with its own inclusive validity window — no day falls in both.`,
        `Now the linkage does the work. The 2023 sale still points at surrogate key <b>1</b> — the <em>East</em> version — so it keeps reporting as East forever. Sales from 1 July 2024 on are booked against surrogate key <b>2</b>, the West version. Each fact permanently remembers the customer <em>as they were when it happened</em>, and an as-of query can always reconstruct the truth of any date.`,
      ],
      callout: { kind: 'insight', text: 'Type 2 is the warehouse default for history. A change is an INSERT, never an UPDATE of the fact-bearing value — so no past fact ever moves.' },
      changes: ['~ v1 closed: effective_to = 2024-06-30, is_current = false', '+ v2 inserted: new surrogate key, region West, is_current = true', '~ 2023 sale → v1 (East) · new sales → v2 (West)'],
      metrics: { scdVersions: 2, dimensions: 1, history: 2, redundancy: 1 },
      scene: { view: 'type2', note: 'Type 2: v1 closed, v2 inserted. Old fact keeps the East version; new facts get West.' },
      task: {
        kind: 'order', title: 'Run the Type 2 load',
        prompt: `The nightly job receives “customer 42, region West, from 2024-07-01”. Put the steps of the Type 2 load in the order the job runs them.`,
        items: [
          { text: `Stage the incoming source rows (customer 42 → West, change date 2024-07-01)`, why: `Land the change first, so the job compares against a stable snapshot.` },
          { text: `Find the current dimension row for each natural key (<code>customer_id = 42 AND is_current</code>)`, why: `Only the open version can be superseded.` },
          { text: `Compare the tracked attributes: region East ≠ West, so a new version is needed`, why: `If nothing tracked changed, the job stops here for that customer: no new version.` },
          { text: `In one transaction: close v1 (<code>effective_to = 2024-06-30</code>, <code>is_current = false</code>) and insert v2 (new <code>customer_sk</code>, West, from 2024-07-01)`, why: `Together, so no reader ever sees zero or two current rows.` },
          { text: `Load the day’s facts, looking up the <code>customer_sk</code> of the version valid on each sale date`, why: `Facts come last: they need the new version to exist before they can point at it.` },
        ],
        explain: `Dimensions load before facts, and the close and the insert go together. Engines with <code>MERGE</code> (Snowflake, BigQuery, Databricks, SQL Server) often do the close-and-insert in one statement by merging the change twice: once to update the old row, once to insert the new one.`,
      },
    },
    { // 4 — AS-OF JOIN
      chapter: 'technique', short: 'As-of join',
      title: 'The as-of join: the version valid on the day',
      body: [
        `The surrogate key is not always there. Facts arrive late, a fact table gets rebuilt from raw orders, or a source only knows <code>customer_id</code>. Then you find the right version yourself with an <span class="term">as-of join</span>: match the natural key <b>and</b> the date, <code>f.sale_date BETWEEN d.effective_from AND d.effective_to</code>. The same lookup is how the nightly load picks <code>customer_sk</code> for each new fact.`,
        `The convention decides the operator. This lab closes a version the day <em>before</em> the next one starts, so both ends are <b>inclusive</b> and <code>BETWEEN</code> is right: a sale on 2024-06-30 belongs to East, one on 2024-07-01 to West. Many teams instead store <code>effective_to</code> as the next version’s start (exclusive) and join with <code>&gt;= from AND &lt; to</code>. Mixing the two loses or double-counts every sale on a change day.`,
        `The tempting shortcut is <code>JOIN … ON d.customer_id = f.customer_id AND d.is_current</code>. It always finds exactly one row, so the totals reconcile, but it is Type 1 by accident: every past sale reports under today’s region.`,
      ],
      callout: { kind: 'warn', text: 'Know your validity convention before you write the join: inclusive end → BETWEEN; exclusive end → >= from AND < to. The wrong one silently drops or doubles change-day facts.' },
      changes: ['+ JOIN on customer_id AND sale_date BETWEEN effective_from AND effective_to', '! is_current join = today’s region for every sale'],
      metrics: { scdVersions: 2, dimensions: 1, history: 2, redundancy: 1 },
      aside: [
        { kind: 'gotcha', text: `In SQLite and in most warehouses, dates stored as <code>'YYYY-MM-DD'</code> text compare correctly as strings, but a timestamp like <code>'2024-06-30 14:00'</code> is greater than <code>'2024-06-30'</code>. If facts carry timestamps and <code>effective_to</code> is a date, compare <code>date(f.sold_at)</code>, or the last day’s afternoon falls out of the window.` },
        { kind: 'interview', text: `“Revenue by the customer’s region at the time of purchase” is the classic SCD2 interview question. Interviewers look for the date condition in the join, a stated inclusive/exclusive convention, and a sanity check that every fact matched exactly one version (row count before and after the join).` },
      ],
      beats: [
        { say: 'These sales carry only customer_id and a date, so the region has to be looked up as of that date.', show: ['fact_sales'], para: 0,
          fx: [{ sweep: ['#s1', '#s2', '#s3', '#s4', '#s5', '#s6', '#s7', '#s8'] }] },
        { say: 'Customer 42 has two versions: East up to 2024-06-30, West from 2024-07-01. The join must pick by date.', show: ['dim_customer', 'sale_date BETWEEN from AND to'], para: 0,
          fx: [{ sweep: ['#d1', '#d2'] }, { pulse: 'sale_date BETWEEN from AND to', at: 900 }] },
        { say: 'Sale 2 falls on 2024-06-30, the last day of the East version. Both ends are inclusive, so it books to East.', show: ['dim_customer', 'fact_sales'], para: 1,
          fx: [{ fly: ['#d1', '#s2'], kind: 'read', label: 'East' }, { pulse: '#s2', at: 700 }] },
        { say: 'Sale 3, one day later, picks up the West version.', show: ['dim_customer', 'fact_sales'], para: 1,
          fx: [{ fly: ['#d2', '#s3'], kind: 'read', label: 'West' }, { pulse: '#s3', at: 700 }] },
        { say: 'Join on is_current instead and every sale of 42 reads West: 200 of East sales move to West.', show: ['dim_customer', 'is_current join: every sale → today'], para: 2,
          fx: [{ pulse: 'is_current join: every sale → today' }, { cross: 'is_current join: every sale → today', at: 600 }] },
        { say: 'Grouped by the as-of region: East 290, North 40, West 145.', show: ['fact_sales', 'revenue by region'], para: 1,
          fx: [{ fly: ['fact_sales', 'revenue by region'], kind: 'compact', label: 'GROUP BY' }, { sweep: ['#r-east', '#r-north', '#r-west'], at: 700 }] },
      ],
      scene: { view: 'asof', note: 'An as-of join: each sale matches the version whose validity window contains its date.' },
      task: {
        kind: 'sql', title: 'Revenue by region at the time of sale',
        prompt: `<code>fact_sales</code> carries only the natural key <code>customer_id</code> and the <code>sale_date</code>. <code>dim_customer</code> is Type 2 with <b>inclusive</b> <code>effective_from</code> / <code>effective_to</code> (open versions end 9999-12-31). Report revenue by the region the customer was in <b>on the day of each sale</b>: one row per region, columns <code>region</code>, <code>revenue</code>, ordered by <code>region</code>. SQLite dialect; dates are <code>'YYYY-MM-DD'</code> text.`,
        setup: `CREATE TABLE dim_customer (customer_sk INTEGER PRIMARY KEY, customer_id INT, region TEXT, effective_from TEXT, effective_to TEXT, is_current INT);
INSERT INTO dim_customer VALUES
(1,42,'East','2022-01-01','2024-06-30',0),
(2,42,'West','2024-07-01','9999-12-31',1),
(3,7,'North','2022-01-01','2024-03-31',0),
(4,7,'East','2024-04-01','9999-12-31',1),
(5,9,'West','2022-01-01','9999-12-31',1);
CREATE TABLE fact_sales (sale_id INTEGER PRIMARY KEY, customer_id INT, sale_date TEXT, amount INT);
INSERT INTO fact_sales VALUES
(1,42,'2023-05-14',120),(2,42,'2024-06-30',80),(3,42,'2024-07-01',50),(4,7,'2024-03-31',40),
(5,7,'2024-04-01',60),(6,7,'2024-09-10',30),(7,9,'2024-02-02',25),(8,42,'2025-01-15',70);`,
        tables: ['dim_customer', 'fact_sales'],
        starter: `SELECT d.region, SUM(f.amount) AS revenue
FROM fact_sales f
JOIN dim_customer d
  ON d.customer_id = f.customer_id
 AND d.is_current = 1
GROUP BY d.region
ORDER BY d.region;`,
        solution: `SELECT d.region, SUM(f.amount) AS revenue
FROM fact_sales f
JOIN dim_customer d
  ON d.customer_id = f.customer_id
 AND f.sale_date BETWEEN d.effective_from AND d.effective_to
GROUP BY d.region
ORDER BY d.region;`,
        ordered: true,
        hints: [
          `The starter uses today’s version for every sale, so North disappears entirely. Replace <code>is_current</code> with a condition on the sale date.`,
          `The version that applies is the one whose window contains <code>f.sale_date</code>: from ≤ sale_date ≤ to.`,
          `Both ends are inclusive here: <code>f.sale_date BETWEEN d.effective_from AND d.effective_to</code>. With <code>&lt; d.effective_to</code> the sales on 2024-06-30 and 2024-03-31 fall through.`,
        ],
        explain: `East 290, North 40, West 145. The <code>is_current</code> join gives East 130 / West 345 (history rewritten); a strict <code>&lt; effective_to</code> drops the two change-day sales (East 210, no North); joining on <code>customer_id</code> alone fans each sale out to every version. An as-of join must match <b>exactly one</b> version per fact.`,
      },
    },
    { // 5 — AUDIT
      chapter: 'insight', short: 'Audit',
      title: 'Audit the history: gaps and overlaps',
      body: [
        `An as-of join is only as good as the windows it joins against. For each customer, the versions must <span class="term">tile time</span>: no day covered twice (an <b>overlap</b>, which makes a fact match two versions and double-count) and no day missing (a <b>gap</b>, which makes the fact match nothing and vanish from an inner join). Bad backfills, two loads racing, or a hand-edited <code>effective_to</code> all produce them.`,
        `The audit is one window function. <code>LEAD(effective_from) OVER (PARTITION BY customer_id ORDER BY effective_from)</code> puts the next version’s start on each row. With inclusive ends, a clean history has <code>next_from = date(effective_to, '+1 day')</code>; anything later is a gap, anything earlier an overlap. The last version has no next row, and that is fine.`,
        `Two details matter. <code>PARTITION BY customer_id</code>, or one customer’s last row is compared with the next customer’s first. And <code>ORDER BY effective_from</code>, not by the surrogate key: a version backfilled later gets a <em>higher</em> key for an <em>earlier</em> period.`,
      ],
      callout: { kind: 'tip', text: 'Run the gap-and-overlap audit as a data test after every SCD2 load (dbt, Great Expectations, a scheduled query). It is cheap, and it catches the bugs that as-of joins otherwise hide.' },
      changes: ['+ LEAD(effective_from) per customer', '! gap: next_from > effective_to + 1 day', '! overlap: next_from ≤ effective_to'],
      metrics: { scdVersions: 3, dimensions: 1, history: 11, redundancy: 1 },
      aside: [
        { kind: 'practice', text: `Pair the audit with a uniqueness test: at most one row per <code>customer_id</code> with <code>is_current = true</code>. dbt’s snapshot feature maintains <code>dbt_valid_from</code> / <code>dbt_valid_to</code> with an <em>exclusive</em> end (the current row has a NULL <code>dbt_valid_to</code>), so there the clean condition is <code>next_from = valid_to</code>.` },
      ],
      beats: [
        { say: 'A clean history tiles time: customer 42’s next version starts the day after the previous one ends.', show: ['dim_customer history'], para: 0,
          fx: [{ sweep: ['#a1', '#a2', '#a3'] }, { tag: ['#a3', 'clean'], tone: 'good', at: 1100 }] },
        { say: 'LEAD puts the next version’s start on each row, within one customer, in date order.', show: ['dim_customer history', 'version audit'], para: 1,
          fx: [{ pulse: 'version audit.PARTITION BY customer_id' }, { pulse: 'version audit.ORDER BY effective_from) AS next_from', at: 500 }] },
        { say: 'Customer 7: version 4 ends 2024-03-31 but the next starts 04-15. Two weeks have no version: a gap.', show: ['dim_customer history', 'gap: 7 · Apr 1–14 uncovered'], para: 1,
          fx: [{ pulse: '#a4' }, { tag: ['#a4', 'gap'], tone: 'bad', at: 500 }, { pulse: 'gap: 7 · Apr 1–14 uncovered', at: 900 }] },
        { say: 'Customer 9: version 6 runs to 09-30 but version 7 starts 09-01, so September has two versions: an overlap.', show: ['dim_customer history', 'overlap: 9 · Sep in two rows'], para: 1,
          fx: [{ pulse: '#a6' }, { tag: ['#a6', 'overlap'], tone: 'bad', at: 500 }, { pulse: 'overlap: 9 · Sep in two rows', at: 900 }] },
        { say: 'Customer 11’s backfilled version 10 has the higher key but the earliest dates. Ordered by date, its history is clean.', show: ['dim_customer history'], para: 2,
          fx: [{ sweep: ['#a10', '#a9', '#a11'] }, { tag: ['#a10', 'sk 10 · earliest'], tone: 'warn', at: 1000 }] },
      ],
      scene: { view: 'audit', note: 'LEAD(effective_from) per customer exposes a gap (customer 7) and an overlap (customer 9).' },
      task: {
        kind: 'sql', title: 'Find gaps and overlaps',
        prompt: `<code>dim_customer</code> is Type 2 with <b>inclusive</b> windows, so each version should end the day before the next one starts. List every version whose <b>next version</b> (same customer, next by <code>effective_from</code>) does not start exactly the day after it ends. Columns <code>customer_id</code>, <code>customer_sk</code>, <code>effective_to</code>, <code>next_from</code>, <code>problem</code> (<code>'gap'</code> or <code>'overlap'</code>), ordered by <code>customer_id</code>, <code>customer_sk</code>. A customer’s last version is not a problem.`,
        setup: `CREATE TABLE dim_customer (customer_sk INTEGER PRIMARY KEY, customer_id INT, region TEXT, effective_from TEXT, effective_to TEXT);
INSERT INTO dim_customer VALUES
(1,42,'East','2022-01-01','2024-06-30'),
(2,42,'West','2024-07-01','2025-02-28'),
(3,42,'North','2025-03-01','9999-12-31'),
(4,7,'North','2022-01-01','2024-03-31'),
(5,7,'East','2024-04-15','9999-12-31'),
(6,9,'West','2022-01-01','2024-09-30'),
(7,9,'South','2024-09-01','2024-12-31'),
(8,9,'East','2025-01-01','2025-06-30'),
(9,11,'South','2023-05-01','2024-12-31'),
(10,11,'North','2021-01-01','2023-04-30'),
(11,11,'West','2025-01-01','9999-12-31');`,
        tables: ['dim_customer'],
        starter: `SELECT customer_id, customer_sk, effective_to,
       LEAD(effective_from) OVER (ORDER BY customer_sk) AS next_from
FROM dim_customer;`,
        solution: `WITH v AS (
  SELECT customer_id, customer_sk, effective_to,
         LEAD(effective_from) OVER (
           PARTITION BY customer_id ORDER BY effective_from) AS next_from
  FROM dim_customer
)
SELECT customer_id, customer_sk, effective_to, next_from,
       CASE WHEN next_from > date(effective_to, '+1 day')
            THEN 'gap' ELSE 'overlap' END AS problem
FROM v
WHERE next_from <> date(effective_to, '+1 day')
ORDER BY customer_id, customer_sk;`,
        ordered: true,
        hints: [
          `Compute <code>next_from</code> with <code>LEAD(effective_from) OVER (PARTITION BY customer_id ORDER BY effective_from)</code>, in a CTE, then filter in the outer query (a window result cannot go in its own WHERE).`,
          `With inclusive ends the clean case is <code>next_from = date(effective_to, '+1 day')</code>. Keep the rows where it is not; the last version’s <code>next_from</code> is NULL, and <code>NULL &lt;&gt; …</code> is not true, so it drops out by itself.`,
          `Label with <code>CASE WHEN next_from &gt; date(effective_to, '+1 day') THEN 'gap' ELSE 'overlap' END</code>. Order the window by <code>effective_from</code>, not by <code>customer_sk</code>: customer 11’s version 10 was backfilled.`,
        ],
        explain: `Two problems: customer 7 (version 4, gap: 2024-04-01 to 04-14 uncovered) and customer 9 (version 6, overlap: September 2024 in two versions). Without <code>PARTITION BY</code>, customer 9’s last version is compared with customer 11’s first; ordering by <code>customer_sk</code> flags customer 11’s clean but backfilled history; and comparing <code>next_from</code> with <code>effective_to</code> itself flags every clean change.`,
      },
    },
    { // 6 — TYPE 3
      chapter: 'tradeoff', short: 'Type 3',
      title: 'Type 3: a previous-value column',
      body: [
        `Between "forget everything" and "remember every version" sits <span class="term">Type 3</span>: keep <b>one</b> row, but add a <code>prior_region</code> column beside <code>current_region</code>. When the region changes, the old value slides into <code>prior_region</code> and the new one takes <code>current_region</code>. No new rows, no surrogate-key churn — you can ask "where are they now, and where were they just before?"`,
        `The limits are built in. There is room for exactly <b>one</b> previous value, so a second move overwrites the first — a third region is gone. And because there is still only one row per customer, a fact cannot point at "the version valid in 2023"; Type 3 answers <em>"before vs after"</em>, not <em>"as of any date"</em>. It is a cheap, deliberate middle ground, not full history.`,
      ],
      callout: { kind: 'tip', text: 'Type 3 buys one step of history for the price of one column. Reach for it when "current and previous" is genuinely all anyone asks of an attribute.' },
      changes: ['+ prior_region = East (new column)', '~ current_region = West', '! only one prior value — no per-date lookup'],
      metrics: { scdVersions: 1, dimensions: 1, history: 1, redundancy: 1 },
      scene: { view: 'type3', note: 'Type 3: one row, current_region = West and prior_region = East. One lookback, no row growth.' },
    },
    { // 7 — RECAP
      chapter: 'recap', short: 'The choice',
      title: 'Match the type to the attribute',
      body: [
        `Three answers to one change, and none is "best" in the abstract — each trades history for simplicity differently. <b>Type 1</b> keeps only today and rewrites the past; use it where history is noise. <b>Type 2</b> keeps every dated version and never moves a fact; it is the default when a report must reconstruct the past. <b>Type 3</b> keeps exactly one prior value in a column; use it when "current and previous" is the whole question.`,
        `Two more names complete the set you will hear in interviews. <b>Type 0</b> keeps the original value forever and ignores changes: a signup date, the first acquisition channel. <b>Type 6</b> (1 + 2 + 3) is Type 2 rows plus a <code>current_region</code> column that is overwritten on <em>every</em> version of the customer, so one join gives both the region at the time of the sale and the region today.`,
        `The decision is per <em>attribute</em>, not per table: a customer's <code>region</code> might be Type 2 while their corrected <code>name</code> is Type 1, all in one <code>dim_customer</code>. Ask of each column, "when this changes, does any fact still need what it used to be?" — and let that answer, not habit, pick the type.`,
      ],
      callout: { kind: 'insight', text: 'Type 1 overwrites, Type 2 versions, Type 3 remembers one step. The fact table is the client that decides — choose by the history your reports must be able to tell.' },
      metrics: { scdVersions: 2, dimensions: 1, history: 2, redundancy: 1 },
      scene: { view: 'recap', note: 'Types 0, 1, 2, 3 and 6 compared against the same East→West change and its 2023 fact.' },
      task: {
        kind: 'sort', title: 'Pick the type per attribute',
        prompt: `For each requirement, choose the <b>simplest</b> SCD type that meets it.`,
        buckets: ['Type 0', 'Type 1', 'Type 2', 'Type 3', 'Type 6'],
        items: [
          { text: `The customer’s original signup date: once recorded it must never change, whatever the source sends`, bucket: 0, why: `Type 0 retains the original value and ignores updates.` },
          { text: `A misspelled customer name is corrected in the CRM`, bucket: 1, why: `A correction is not history; nobody needs the typo back. Overwrite.` },
          { text: `Sales must be reported under the region the customer was in on the day of each sale`, bucket: 2, why: `Facts need the version valid at the time: dated versions and an as-of (or surrogate-key) join.` },
          { text: `After one sales reorganisation, analysts compare “old territory” and “new territory” side by side`, bucket: 3, why: `Exactly one prior value, used as a column next to the current one. Type 3 is built for this.` },
          { text: `Finance wants every sales report to show both the region at the time of sale and the customer’s current region`, bucket: 4, why: `Type 6: Type 2 versions for the as-was region, plus a current-value column overwritten on all versions for the as-is region.` },
          { text: `The email address used only for today’s marketing sends`, bucket: 1, why: `Only the current value is ever used, and no fact depends on the old one. Overwrite.` },
          { text: `A product’s category, when revenue by category must not change for past periods after a recategorisation`, bucket: 2, why: `Past facts must keep the category they were sold under, at any date. That needs dated versions.` },
        ],
        explain: `Ask of each attribute what a report needs. The first value forever → 0; only today’s value → 1; every past value, by date → 2; just the previous one → 3; both as-was and as-is on the same report → 6.`,
      },
    },
  ],
};
