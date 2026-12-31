/* content/star-schema-query-lab.js — the "Star-Schema Query Lab" lesson, as DATA.
   Same shape as content/scd-lab.js: each step is { chapter, short, title,
   body[], callout, changes?, metrics, scene }. `scene` is a view-snapshot
   consumed by db/star-schema-query-lab-scene.js. A STEPPED lab — one fixed
   snapshot per step — rendered through the shared course shell (engine schema2d).

   One running question — "revenue by product category, by month, for the West
   region" — is answered against a star schema: pick the dimensions it touches,
   filter and group through them, and read the small grouped result. */

/* ── hands-on data (SQLite) — the same star, small enough to eyeball ──────────
   West totals reproduce the result scene: Electronics Jan $42,100 / Feb $39,700,
   Apparel Jan $18,500 / Feb $21,300. Boston (East) rows are the missing-filter
   trap; Portland is the second West store (filtering on one store_key misses it). */
const DIMS = `CREATE TABLE dim_date (date_key INTEGER PRIMARY KEY, full_date TEXT, month TEXT);
INSERT INTO dim_date VALUES
 (20240105,'2024-01-05','2024-01'), (20240118,'2024-01-18','2024-01'),
 (20240203,'2024-02-03','2024-02'), (20240221,'2024-02-21','2024-02'),
 (20240307,'2024-03-07','2024-03'), (20240322,'2024-03-22','2024-03');
CREATE TABLE dim_product (product_key INTEGER PRIMARY KEY, name TEXT, category TEXT, brand TEXT);
INSERT INTO dim_product VALUES
 (1,'Laptop','Electronics','Nimbus'), (2,'Headphones','Electronics','Echo'), (3,'Monitor','Electronics','Nimbus'),
 (4,'Jacket','Apparel','Northline'), (5,'Sneakers','Apparel','Stride'), (6,'Scarf','Apparel','Northline');
CREATE TABLE dim_customer (customer_key INTEGER PRIMARY KEY, segment TEXT);
INSERT INTO dim_customer VALUES (1,'Consumer'), (2,'Enterprise'), (3,'Consumer');
CREATE TABLE dim_store (store_key INTEGER PRIMARY KEY, city TEXT, region TEXT);
INSERT INTO dim_store VALUES (1,'Seattle','West'), (2,'Portland','West'), (3,'Boston','East');
`;
const SALES_JF = `CREATE TABLE fact_sales (date_key INT, product_key INT, customer_key INT, store_key INT, revenue INT);
INSERT INTO fact_sales VALUES
 (20240105,1,1,1,24000), (20240118,2,2,2,18100), (20240105,4,3,1,11000), (20240118,5,1,2,7500),
 (20240203,1,2,2,26500), (20240221,2,1,1,4000), (20240221,3,3,1,9200), (20240203,4,1,1,12800), (20240221,5,2,1,8500),
 (20240105,1,2,3,31000), (20240203,4,1,3,9900), (20240118,6,3,3,40000);
`;
const SALES_MAR = `INSERT INTO fact_sales VALUES
 (20240307,1,1,1,25000), (20240322,2,2,2,9100), (20240307,3,1,2,22000),
 (20240307,4,3,1,6000), (20240322,5,1,2,7000), (20240322,6,2,1,2900), (20240322,3,2,3,5000);
`;
const RETURNS = `CREATE TABLE fact_returns (date_key INT, product_key INT, store_key INT, refund INT);
INSERT INTO fact_returns VALUES
 (20240203,1,1,1200), (20240221,2,2,300), (20240118,4,1,400), (20240221,4,2,250), (20240203,1,3,2000);
`;
const STAR_TABLES = ['fact_sales', 'dim_date', 'dim_product', 'dim_store', 'dim_customer'];

export const starSchemaQueryLesson = {
  id: 'star-schema-query-lab',
  title: 'Star-Schema Query Lab',
  group: 'Interactive Labs',
  summary: 'Answer one real business question — revenue by product category, by month, for the West region — against a star schema. Watch which dimensions the question lights up and how one join hop to each turns filters and group-bys into a small grouped result.',
  minutes: 10,
  level: 'intermediate',
  metrics: ['dimensions', 'facts', 'joins', 'queries'],
  legend: [],
  goals: [
    { text: 'A star is one central fact table ringed by denormalized dimensions', step: 0 },
    { text: 'A business question names its filters, its groupings, and its measure', step: 1 },
    { text: 'Map each clause to a dimension — the question picks the dims it touches', step: 2 },
    { text: 'One join hop to each touched dim carries the filters and group-by keys', step: 3 },
    { text: 'The result is a small grouped table — category × month, summed revenue', step: 4 },
    { text: 'Two facts meet only after each is aggregated to a shared grain — no fan-out', step: 5 },
    { text: 'Window functions over the grouped result: month-over-month and top-N per group', step: 6 },
    { text: 'The star answers it in shallow joins because the dimensions are flat', step: 7 },
  ],

  check: {
    q: `The business now asks for “revenue by customer segment, for stores in the West region, in Q1 2024”. Which dimensions does the query join to <code>fact_sales</code>?`,
    answer: 0,
    options: [
      { text: `<code>dim_customer</code>, <code>dim_store</code> and <code>dim_date</code>; <code>dim_product</code> is not touched.`, why: `Right. Segment lives on <code>dim_customer</code>, region on <code>dim_store</code> and the quarter on <code>dim_date</code>. The question mentions no product attribute.` },
      { text: `All four, because every fact row carries a key to every dimension.`, why: `Having a key is not a reason to join. Only the dimensions that hold a filter or group-by column are on the join list.` },
      { text: `<code>dim_customer</code> and <code>dim_store</code>; the Q1 filter is applied on <code>fact_sales</code> itself.`, why: `The fact is narrow: measures and foreign keys. Month and quarter are descriptive attributes on <code>dim_date</code>, so the date filter needs that join.` },
      { text: `<code>dim_customer</code>, <code>dim_store</code>, <code>dim_date</code>, and a region lookup table reached through <code>dim_store</code>.`, why: `A star keeps dimensions flat: region sits directly on <code>dim_store</code>. Chained lookup tables are what the star avoids.` },
    ],
  },

  steps: [
    { // 0 — SETUP
      chapter: 'setup', short: 'The star',
      title: 'A fact ringed by dimensions',
      body: [
        `Here is the warehouse shape every analytical query lands on: a central <code>fact_sales</code> table — narrow, tall, just measures and one foreign key per dimension — surrounded by four <span class="term">dimension</span> tables: <code>dim_date</code>, <code>dim_product</code>, <code>dim_customer</code>, <code>dim_store</code>. Each fact row joins to each dimension by a single <b>N:1</b> crow's-foot spoke.`,
        `The dimensions are deliberately <span class="term">denormalized</span> — a product's category, department and brand all sit flat in one <code>dim_product</code> row rather than in a chain of lookup tables. That flatness is the whole point: it means any slice of the facts is <b>one join hop</b> away from any descriptive attribute. The star is the stage; now we bring it a question.`,
      ],
      callout: { kind: 'insight', text: 'A star trades redundancy for shallow joins: one fact, flat dimensions, one N:1 hop each. Every descriptive attribute is exactly one join from the measures.' },
      metrics: { dimensions: 4, facts: 1, joins: 0, queries: 0 },
      task: {
        kind: 'sort', title: 'Fact or dimension?',
        prompt: 'A new sales feed arrives with these columns. Where does each one go in the star?',
        buckets: ['Measure on the fact', 'Foreign key on the fact', 'Dimension attribute'],
        items: [
          { text: '<code>revenue</code>', bucket: 0, why: 'A number you SUM per sale: a measure, stored on the fact row.' },
          { text: '<code>quantity</code>', bucket: 0, why: 'Additive per line item, so it is a measure on the fact.' },
          { text: '<code>discount_amount</code>', bucket: 0, why: 'Recorded per sale and summed in reports: a measure on the fact.' },
          { text: '<code>product_key</code>', bucket: 1, why: 'The fact carries one surrogate key per dimension; this one points at dim_product.' },
          { text: '<code>store_key</code>', bucket: 1, why: 'The spoke to dim_store: a foreign key on the fact.' },
          { text: '<code>category</code>', bucket: 2, why: 'Describes the product, so it sits flat on dim_product.' },
          { text: '<code>brand</code>', bucket: 2, why: 'Another product description: a dim_product column, not a fact column.' },
          { text: '<code>region</code>', bucket: 2, why: 'Describes the store, so it lives on dim_store.' },
          { text: '<code>month</code>', bucket: 2, why: 'A calendar attribute on dim_date; the fact only holds date_key.' },
        ],
        explain: 'Measures and keys on the fact, descriptions on the dimensions. That split is what keeps the fact narrow and every attribute one join away.',
      },
      scene: { view: 'star', note: 'fact_sales at center; dim_date, dim_product, dim_customer, dim_store around it, one N:1 spoke each.' },
    },
    { // 1 — PROBLEM
      chapter: 'problem', short: 'The question',
      title: 'A business question arrives',
      body: [
        `The question from the business is concrete: <b>"revenue by product category, by month, for the West region."</b> Read it like a query spec and it has three distinct parts. A <span class="term">measure</span> to aggregate — <code>revenue</code>. Two <span class="term">group-by</span> keys — product <b>category</b> and <b>month</b>. And one <span class="term">filter</span> — region = <b>West</b>.`,
        `None of those columns live on <code>fact_sales</code> except <code>revenue</code>. <em>category</em>, <em>month</em> and <em>region</em> are all descriptive attributes — they live on dimensions. So answering the question is really a matter of deciding <b>which dimensions it touches</b>, and how each clause reaches through its dimension back to the fact rows.`,
      ],
      callout: { kind: 'tip', text: 'Every business question decomposes the same way: one measure, some group-by keys, some filters. The measure is on the fact; the keys and filters live on dimensions.' },
      changes: ['? measure: SUM(revenue)  — on fact_sales', '? group by: category  — dim_product', '? group by: month  — dim_date', '? filter: region = West  — dim_store'],
      metrics: { dimensions: 4, facts: 1, joins: 0, queries: 1 },
      scene: { view: 'question', note: 'Decompose the question: measure revenue, group by category + month, filter region = West.' },
    },
    { // 2 — TECHNIQUE: pick the dims
      chapter: 'technique', short: 'Pick dims',
      title: 'Pick the dimensions it touches',
      body: [
        `Now map each clause to a dimension and light up only the ones the question needs. <b>Group by category</b> → <code>dim_product</code>. <b>Group by month</b> → <code>dim_date</code>. <b>Filter region = West</b> → <code>dim_store</code>. Three of the four dimensions are touched; <code>dim_customer</code> is <em>not</em> — nothing in the question mentions a customer attribute, so that spoke stays dark.`,
        `This is the star's great convenience: the question itself tells you exactly which tables to join. You do not walk a normalized chain guessing at paths — each clause points straight at the one flat dimension that owns its column. The set of lit dimensions <b>is</b> the join list for the query.`,
      ],
      callout: { kind: 'insight', text: 'The touched dimensions are the join list. Each filter or group-by column lives on exactly one flat dimension, so the question names its own joins — untouched dims stay out.' },
      changes: ['+ touch dim_product  (group by category)', '+ touch dim_date  (group by month)', '+ touch dim_store  (filter region = West)', '~ dim_customer not touched — left out'],
      metrics: { dimensions: 3, facts: 1, joins: 0, queries: 1 },
      task: {
        kind: 'pick', title: 'Pick the join list',
        prompt: 'A second question: <b>“units sold by brand and month, for Enterprise customers, across all regions.”</b> Which tables does the query join to <code>fact_sales</code>? (<code>brand</code> sits on <code>dim_product</code>, <code>segment</code> on <code>dim_customer</code>.)',
        options: [
          { text: '<code>dim_product</code>', ok: true, why: 'brand is a group-by key and lives on dim_product.' },
          { text: '<code>dim_date</code>', ok: true, why: 'month is a group-by key and lives on dim_date.' },
          { text: '<code>dim_customer</code>', ok: true, why: 'segment = Enterprise is a filter on dim_customer.' },
          { text: '<code>dim_store</code>', ok: false, why: '“All regions” means no region filter and no region group-by, so dim_store is not needed.' },
          { text: 'A <code>brand</code> lookup table reached through <code>dim_product</code>', ok: false, why: 'The star keeps brand flat on dim_product; there is no chain of lookups to walk.' },
        ],
        explain: 'Three joins: product for brand, date for month, customer for the segment filter. dim_store stays dark because nothing in the question mentions a store attribute.',
      },
      scene: { view: 'pick', note: 'Light the three touched dims — product, date, store; dim_customer stays dark.' },
    },
    { // 3 — TECHNIQUE: join + filter + group
      chapter: 'technique', short: 'Join & group',
      title: 'Join, filter, group-by',
      body: [
        `Wire it up. The query joins <code>fact_sales</code> to each touched dimension across its N:1 spoke — <b>three joins</b>, each one hop deep. Through <code>dim_store</code> it applies the filter <code>WHERE region = 'West'</code>, cutting the fact rows down to western sales. Through <code>dim_product</code> and <code>dim_date</code> it reads the <code>category</code> and <code>month</code> labels for the surviving rows.`,
        `Then it aggregates: <code>SUM(revenue) GROUP BY category, month</code>. The filter happens on the <em>dimension</em> side but prunes the <em>fact</em> rows; the group-by keys come from dimensions but the summed measure comes from the fact. Three shallow joins, one filter, one aggregation — and every column the question asked for is within one hop of the facts.`,
      ],
      callout: { kind: 'insight', text: 'Filter on the dimension, aggregate on the fact. The crow\'s-foot spokes carry the group-by keys in and the filter predicate out — all joins one hop deep.' },
      changes: ['~ JOIN fact_sales → dim_store · dim_product · dim_date', '+ WHERE dim_store.region = \'West\'', '+ SUM(revenue) GROUP BY category, month'],
      metrics: { dimensions: 3, facts: 1, joins: 3, queries: 1 },
      task: {
        kind: 'sql', title: 'Answer the question',
        prompt: `Write the query against this star (SQLite dialect). Return <b>one row per category and month for the West region</b>, with columns <code>category</code>, <code>month</code> (as stored, e.g. <code>2024-01</code>) and <code>revenue</code> (the sum). Any row order. Your totals should match the result on the next step.`,
        setup: DIMS + SALES_JF,
        tables: STAR_TABLES,
        starter: `-- revenue by category and month, West only
SELECT *
FROM fact_sales f
LIMIT 5;`,
        solution: `SELECT p.category, d.month, SUM(f.revenue) AS revenue
FROM fact_sales f
JOIN dim_store   s ON s.store_key   = f.store_key
JOIN dim_product p ON p.product_key = f.product_key
JOIN dim_date    d ON d.date_key    = f.date_key
WHERE s.region = 'West'
GROUP BY p.category, d.month;`,
        hints: [
          'Three joins from <code>fact_sales</code>: <code>dim_store</code> for the filter, <code>dim_product</code> and <code>dim_date</code> for the group-by keys.',
          'Filter on the dimension (<code>WHERE s.region = \'West\'</code>), not on a store key: there are two West stores.',
          'Group by <code>p.category, d.month</code>, not by product name, and <code>SUM(f.revenue)</code>.',
        ],
        explain: 'Filter on the dimension, aggregate on the fact. Forgetting the region filter pulls in Boston’s sales; filtering on one <code>store_key</code> drops Portland; grouping by product gives one row per product instead of per category.',
      },
      scene: { view: 'query', note: 'Three N:1 joins light up; filter region=West on dim_store, group by category + month.' },
    },
    { // 4 — TRADEOFF / result
      chapter: 'tradeoff', short: 'The result',
      title: 'A small grouped result',
      body: [
        `Out comes a compact grouped table: one row per <b>category × month</b>, each with its summed <code>revenue</code>, all already filtered to the West. Electronics in Jan, Apparel in Jan, Electronics in Feb, and so on — exactly the shape the business asked for, nothing wider.`,
        `Why did the star make this easy? Because the dimensions are <span class="term">flat</span>. In a fully normalized model, <em>category</em> might sit three lookup tables away from the product, and <em>region</em> two tables away from the store — the query would chain six or seven joins and the planner would work harder on every run. The star paid for that up front with <b>redundancy</b>, and here it collects: three one-hop joins instead of a deep normalized walk.`,
      ],
      callout: { kind: 'tip', text: 'The star stores category, region and month redundantly flat so this question needs three shallow joins — not the deep chain a normalized schema would force on every analytical read.' },
      changes: ['+ result: category × month → SUM(revenue), West only', '~ star: 3 one-hop joins', '! normalized: 6+ joins down lookup chains'],
      metrics: { dimensions: 3, facts: 1, joins: 3, queries: 1 },
      scene: { view: 'result', note: 'Grouped result: category × month with summed revenue, filtered to West — three shallow joins.' },
    },
    { // 5 — PROBLEM: a second fact, the fan-out trap
      chapter: 'problem', short: 'Fan-out',
      title: 'A second fact: the fan-out trap',
      body: [
        `The business follows up: <b>"net revenue by category for the West: sales minus returns."</b> Returns are a second fact table, <code>fact_returns</code>, at its own grain: one row per returned item, with <code>date_key</code>, <code>product_key</code>, <code>store_key</code> and a <code>refund</code>. It shares the same <span class="term">conformed dimensions</span> as <code>fact_sales</code>, so "category" and "West" mean the same thing on both.`,
        `The tempting query joins <code>fact_sales</code> to <code>fact_returns</code> on <code>product_key</code> and sums both. That join is many-to-many. The Jacket has two West sales ($11,000 and $12,800) and two West returns ($400 and $250), so the join makes 2 × 2 = 4 rows and every sale and every return is counted twice: Jacket sales come out at <b>$47,600</b> instead of $23,800. This is <span class="term">fan-out</span>, and SQL gives no warning.`,
        `The fix is to <b>drill across</b>: aggregate each fact on its own to the grain the question asks for (category here), then join the two small results on that grain. With one row per category on each side, the join cannot multiply anything. Use a <code>LEFT JOIN</code> with <code>COALESCE(returns, 0)</code> so a category with sales but no returns keeps its row.`,
      ],
      callout: { kind: 'warn', text: 'Never join two fact tables row to row. Aggregate each to the shared grain on conformed dimensions, then join the small results; otherwise each side is counted once per matching row on the other.' },
      changes: ['+ fact_returns (one row per returned item)', '! sales ⋈ returns on product_key: 2 × 2 = 4 rows', '~ aggregate each fact by category, then join'],
      metrics: { dimensions: 2, facts: 2, joins: 4, queries: 2 },
      beats: [
        { say: 'A second fact arrives: fact_returns, one row per returned item, on the same product and store dimensions.', show: ['fact_returns · Jacket, West', 'fact_sales · Jacket, West'], para: 0,
          fx: [{ grow: 'fact_returns · Jacket, West' }, { tag: ['fact_returns · Jacket, West', 'own grain'], tone: 'info', at: 500 }] },
        { say: 'Join the facts on product_key: each of the two Jacket sales meets each of the two returns.', show: ['fact_sales · Jacket, West', 'fact_returns · Jacket, West', 'JOIN ON product_key'], para: 1,
          fx: [{ fly: ['#fs1', '#j1'], kind: 'read', label: '11,000' }, { fly: ['#fs1', '#j2'], kind: 'read', label: '11,000', at: 300 }, { fly: ['#fs2', '#j3'], kind: 'read', label: '12,800', at: 600 }, { fly: ['#fs2', '#j4'], kind: 'read', label: '12,800', at: 900 }] },
        { say: 'Four rows, so every sale is summed twice: $47,600 instead of $23,800.', show: ['JOIN ON product_key', 'SUM(revenue) = 47,600'], para: 1,
          fx: [{ sweep: ['#j1', '#j2', '#j3', '#j4'] }, { pulse: 'SUM(revenue) = 47,600', tone: 'bad', at: 900 }, { cross: 'SUM(revenue) = 47,600', at: 1300 }] },
        { say: 'Drill across instead: aggregate each fact to one row per category first.', show: ['sales by category', 'returns by category', 'aggregate each, then join'], para: 2,
          fx: [{ pulse: 'aggregate each, then join' }, { sweep: ['#sa', '#se', '#ra', '#re'], at: 400 }] },
        { say: 'One row per category on each side, so the join cannot multiply: Apparel nets $39,150, Electronics $80,300.', show: ['sales by category', 'returns by category', 'net revenue · West'], para: 2,
          fx: [{ fly: ['#sa', '#na'], kind: 'write', label: '39,800' }, { fly: ['#ra', '#na'], kind: 'bad', label: '−650', at: 400 }, { fly: ['#se', '#ne'], kind: 'write', label: '81,800', at: 800 }, { fly: ['#re', '#ne'], kind: 'bad', label: '−1,500', at: 1200 }, { tag: ['net revenue · West', 'right'], tone: 'good', at: 1700 }] },
      ],
      task: {
        kind: 'sql', title: 'Net revenue without fan-out',
        prompt: `Sales minus returns for the West region (SQLite dialect). Return <b>one row per category</b> with columns <code>category</code>, <code>sales</code>, <code>returns</code> and <code>net</code> (sales − returns). Use the store on each fact row for the region. Any row order.`,
        setup: DIMS + SALES_JF + RETURNS,
        tables: ['fact_sales', 'fact_returns', 'dim_product', 'dim_store'],
        starter: `SELECT p.category,
       SUM(f.revenue) AS sales,
       SUM(r.refund)  AS returns,
       SUM(f.revenue) - SUM(r.refund) AS net
FROM fact_sales f
JOIN fact_returns r ON r.product_key = f.product_key
JOIN dim_product  p ON p.product_key = f.product_key
JOIN dim_store    s ON s.store_key   = f.store_key
WHERE s.region = 'West'
GROUP BY p.category;`,
        solution: `WITH s AS (
  SELECT p.category, SUM(f.revenue) AS sales
  FROM fact_sales f
  JOIN dim_product p ON p.product_key = f.product_key
  JOIN dim_store  st ON st.store_key  = f.store_key
  WHERE st.region = 'West'
  GROUP BY p.category
), r AS (
  SELECT p.category, SUM(x.refund) AS returns
  FROM fact_returns x
  JOIN dim_product p ON p.product_key = x.product_key
  JOIN dim_store  st ON st.store_key  = x.store_key
  WHERE st.region = 'West'
  GROUP BY p.category
)
SELECT s.category, s.sales, COALESCE(r.returns, 0) AS returns,
       s.sales - COALESCE(r.returns, 0) AS net
FROM s LEFT JOIN r ON r.category = s.category;`,
        hints: [
          'Run the starter and compare Apparel’s sales with step 3: 18,500 + 21,300 = 39,800. The fact-to-fact join inflates it.',
          'Aggregate each fact on its own in a CTE: one for sales by category, one for returns by category, each filtered to West through its own store.',
          'Join the two CTEs on <code>category</code> with a <code>LEFT JOIN</code> and <code>COALESCE(returns, 0)</code>.',
        ],
        explain: 'The starter joins two facts row to row: every Laptop sale meets every Laptop return (including Boston’s), every Jacket sale meets both Jacket returns, and Sneakers, with no returns, drop out of the inner join. Aggregating each fact to the category grain first makes the join one-to-one.',
      },
      scene: { view: 'fanout', note: 'fact_sales ⋈ fact_returns on product_key makes 2 × 2 rows; aggregating each fact by category first gives the right net.' },
    },
    { // 6 — TECHNIQUE: window functions on the grouped result
      chapter: 'technique', short: 'Windows',
      title: 'Window functions on the result',
      body: [
        `With March loaded, two classic follow-ups arrive. <b>Month over month:</b> how did each category's West revenue change from the previous month? Aggregate to category × month first, then <code>LAG(revenue) OVER (PARTITION BY category ORDER BY month)</code> reads the previous row <em>of the same category</em>. Electronics goes $42,100 → $39,700 → $56,100; Apparel $18,500 → $21,300 → $15,900.`,
        `<code>PARTITION BY</code> is the trap. Leave it out and the window runs across categories, so Electronics' January would "change" from Apparel's March. The first month of each category has no previous row, so <code>LAG</code> returns <code>NULL</code>; that is the honest answer, not something to <code>COALESCE</code> to 0.`,
        `<b>Top-N per group:</b> the two best-selling West products in each category for the quarter. Rank inside each category with <code>ROW_NUMBER() OVER (PARTITION BY category ORDER BY revenue DESC, name)</code> and keep rank ≤ 2. Headphones and Monitor tie at $31,200; <code>RANK()</code> would give both rank 2 and return three Electronics rows, so the tie-break column decides. A window function cannot appear in <code>WHERE</code>, so rank in a CTE and filter outside it.`,
      ],
      callout: { kind: 'tip', text: 'GROUP BY to the grain first, then window over the small result. PARTITION BY keeps each comparison inside its group; an explicit tie-break makes top-N deterministic.' },
      changes: ['+ LAG(revenue) OVER (PARTITION BY category ORDER BY month)', '+ ROW_NUMBER() … ORDER BY revenue DESC, name', '! no PARTITION BY → compares across categories'],
      metrics: { dimensions: 3, facts: 1, joins: 3, queries: 2 },
      beats: [
        { say: 'Aggregate first: one row per category and month, West only, now with March.', show: ['month over month · West'], para: 0,
          fx: [{ sweep: ['#e1', '#e2', '#e3', '#a1', '#a2', '#a3'] }] },
        { say: 'LAG reads the previous month of the same category: Electronics fell 2,400 in February, then rose 16,400.', show: ['month over month · West', 'LAG(revenue) OVER'], para: 0,
          fx: [{ fly: ['#e1', '#e2'], kind: 'read', label: '42,100', side: 'left' }, { fly: ['#e2', '#e3'], kind: 'read', label: '39,700', side: 'left', at: 700 }, { pulse: 'LAG(revenue) OVER', at: 1200 }] },
        { say: 'January has no earlier month in its partition, so prev and change are NULL.', show: ['#e1', '#a1', 'no previous month'], para: 1,
          fx: [{ pulse: ['#e1', '#a1'], tone: 'warn' }, { tag: ['#a1', 'NULL'], tone: 'warn', at: 500 }] },
        { say: 'Top-N per group: number the products inside each category by revenue.', show: ['top products · Q1 West', 'ROW_NUMBER()'], para: 2,
          fx: [{ sweep: ['#t1', '#t2', '#t3'] }, { sweep: ['#t4', '#t5', '#t6'], at: 900 }] },
        { say: 'Headphones and Monitor tie at 31,200. The name tie-break keeps Headphones; rank 3 is cut.', show: ['top products · Q1 West', 'tie at 31,200'], para: 2,
          fx: [{ pulse: ['#t2', '#t3'], tone: 'warn' }, { cross: '#t3', at: 700 }, { ghost: '#t3', at: 1100 }, { ghost: '#t6', at: 1100 }] },
      ],
      task: [
        {
          kind: 'sql', title: 'Month over month',
          prompt: `West revenue by category and month, with the previous month's revenue beside it (SQLite dialect). Columns: <code>category</code>, <code>month</code>, <code>revenue</code>, <code>prev_revenue</code> (NULL for a category's first month) and <code>change</code> (revenue − prev_revenue). Any row order.`,
          setup: DIMS + SALES_JF + SALES_MAR,
          tables: STAR_TABLES,
          starter: `WITH monthly AS (
  SELECT p.category, d.month, SUM(f.revenue) AS revenue
  FROM fact_sales f
  JOIN dim_product p ON p.product_key = f.product_key
  JOIN dim_date    d ON d.date_key    = f.date_key
  JOIN dim_store   s ON s.store_key   = f.store_key
  WHERE s.region = 'West'
  GROUP BY p.category, d.month
)
SELECT category, month, revenue
FROM monthly;`,
          solution: `WITH monthly AS (
  SELECT p.category, d.month, SUM(f.revenue) AS revenue
  FROM fact_sales f
  JOIN dim_product p ON p.product_key = f.product_key
  JOIN dim_date    d ON d.date_key    = f.date_key
  JOIN dim_store   s ON s.store_key   = f.store_key
  WHERE s.region = 'West'
  GROUP BY p.category, d.month
)
SELECT category, month, revenue,
       LAG(revenue) OVER (PARTITION BY category ORDER BY month) AS prev_revenue,
       revenue - LAG(revenue) OVER (PARTITION BY category ORDER BY month) AS change
FROM monthly;`,
          hints: [
            'The starter already builds the monthly totals; add two columns on top of <code>monthly</code>.',
            '<code>LAG(revenue) OVER (… ORDER BY month)</code> reads the row before. Which rows count as "before" depends on the partition.',
            'Add <code>PARTITION BY category</code>, or Electronics January is compared with Apparel March.',
          ],
          explain: 'LAG needs PARTITION BY category so each category is compared only with itself; the first month of each partition correctly comes back NULL.',
        },
        {
          kind: 'sql', title: 'Top two per category',
          prompt: `The two best-selling products in each category by West revenue over the whole quarter (SQLite dialect). Columns: <code>category</code>, <code>product</code> (the product name), <code>revenue</code>. If two products tie, keep the one whose name sorts first. Any row order.`,
          setup: DIMS + SALES_JF + SALES_MAR,
          tables: STAR_TABLES,
          starter: `SELECT p.category, p.name AS product, SUM(f.revenue) AS revenue
FROM fact_sales f
JOIN dim_product p ON p.product_key = f.product_key
JOIN dim_store   s ON s.store_key   = f.store_key
WHERE s.region = 'West'
GROUP BY p.category, p.name
ORDER BY revenue DESC
LIMIT 2;`,
          solution: `WITH totals AS (
  SELECT p.category, p.name AS product, SUM(f.revenue) AS revenue
  FROM fact_sales f
  JOIN dim_product p ON p.product_key = f.product_key
  JOIN dim_store   s ON s.store_key   = f.store_key
  WHERE s.region = 'West'
  GROUP BY p.category, p.name
), ranked AS (
  SELECT *, ROW_NUMBER() OVER (PARTITION BY category
                               ORDER BY revenue DESC, product) AS rn
  FROM totals
)
SELECT category, product, revenue
FROM ranked
WHERE rn <= 2;`,
          hints: [
            '<code>LIMIT 2</code> keeps two rows overall, not two per category. You need a rank that restarts in each category.',
            '<code>ROW_NUMBER() OVER (PARTITION BY category ORDER BY revenue DESC, product)</code> in a CTE, then <code>WHERE rn &lt;= 2</code> outside it.',
            'Check Electronics: Headphones and Monitor both have 31,200. <code>RANK()</code> keeps both; the name tie-break keeps one.',
          ],
          explain: 'Top-N per group is ROW_NUMBER partitioned by the group, filtered in an outer query. The tie at 31,200 is the trap: RANK or DENSE_RANK return three Electronics rows, and without the West filter Boston’s $40,000 Scarf sale tops Apparel.',
        },
      ],
      scene: { view: 'window', note: 'LAG within each category for month over month; ROW_NUMBER with a name tie-break for the top two per category.' },
    },
    { // 7 — RECAP
      chapter: 'recap', short: 'Why stars',
      title: 'Why the star answered fast',
      body: [
        `One question, start to finish: decompose it into measure, group-by keys and filters; map each column to the one flat dimension that owns it; light only the touched dimensions; join one hop to each; filter on the dimension, aggregate on the fact; read the small grouped result. <code>dim_customer</code> never moved, because the question never asked about a customer. Bring in a second fact and you aggregate each to the shared grain before joining; compare rows and you put a window over the grouped result.`,
        `That is the bargain a star schema makes for analytics. It accepts redundant, denormalized dimensions so that any business question is a shallow, predictable set of N:1 joins — easy to write, easy for the planner, fast to run. Normalize when you must protect write integrity; build a star when the job is to <em>answer questions like this one</em>, again and again.`,
      ],
      callout: { kind: 'insight', text: 'Decompose, map to dimensions, join one hop each. The star\'s flat dimensions turn every analytical question into a few shallow joins — that predictability is why warehouses are stars.' },
      metrics: { dimensions: 4, facts: 1, joins: 3, queries: 1 },
      scene: { view: 'recap', note: 'The star answered the question in three shallow joins — flat dimensions make analytical reads predictable.' },
    },
  ],
};
