/* content/conformed-dimensions.js — the "Conformed Dimensions" lesson, as DATA.
   Same shape as content/third-normal-form.js. A conformed dimension is one
   dimension — same keys, same attributes, same meaning — shared across many
   fact tables, and it is what makes drill-across (comparing processes) possible.
   Rendered by db/conformed-dimensions-scene.js. */

export const conformedDimensionsLesson = {
  id: 'conformed-dimensions',
  title: 'Conformed Dimensions',
  group: 'Dimensional Modeling',
  summary: 'A conformed dimension is one dimension — same keys, attributes and meaning — shared across many fact tables. It is the backbone of an integrated warehouse and what lets you drill across to compare one process with another.',
  minutes: 8,
  level: 'advanced',
  metrics: ['dimensions', 'facts', 'tables', 'integrity'],
  legend: [],
  goals: [
    { text: 'Two data marts each measure a different process', step: 0 },
    { text: 'Private per-mart dimensions turn marts into silos', step: 1 },
    { text: 'Conforming means one shared dimension, identical everywhere', step: 2 },
    { text: 'Both fact tables point at the same central dimension', step: 3 },
    { text: 'Drill-across compares processes through the shared keys', step: 4 },
    { text: 'Conformed dimensions are the warehouse bus', step: 5 },
  ],

  check: {
    q: `The sales fact uses a daily <code>dim_date</code>. A new forecast fact is monthly. You want “forecast vs actual by month” as a drill-across. Which approach keeps the two marts conformed?`,
    answer: 3,
    options: [
      { text: `Give the forecast mart its own month table, with its own keys and labels like “Quarter 1”.`, why: `That is a private dimension, which makes a silo. Its keys and values won’t line up with <code>dim_date</code>, so the comparison fails or quietly mismatches.` },
      { text: `Join <code>fact_forecast</code> directly to <code>fact_sales</code> on month and sum both measures.`, why: `Joining raw facts fans out: each forecast row matches every sales row in its month, inflating the sums. Aggregate each fact first, then join.` },
      { text: `Spread each forecast evenly across days so it can use <code>dim_date</code> at day grain.`, why: `Conforming does not require the same grain. Inventing daily forecast rows fabricates numbers the business never produced.` },
      { text: `Use a <code>dim_month</code> whose rows and attributes exactly match the month columns of <code>dim_date</code>.`, why: `Right. A shrunken rollup dimension conforms when every shared attribute has the same name, definition and values. Aggregate each fact to month, then join on the shared keys.` },
    ],
  },

  steps: [
    { // 0 — SETUP · two marts
      chapter: 'setup', short: 'Two marts',
      title: 'Two processes, two fact tables',
      body: [
        `A real warehouse measures many business processes, each with its own fact table — often built by different teams at different times. Here are two: a <b>Sales</b> mart with <code>fact_sales</code>, and an <b>Inventory</b> mart with <code>fact_inventory</code>. One measures units sold; the other measures units on hand.`,
        `The obvious business question spans both: “for each product, on each day, how do sales compare to what we had in stock?” To answer it you must line up the two facts <b>by the same product and the same day</b>. Whether you <em>can</em> depends entirely on how their dimensions were built.`,
      ],
      callout: { kind: 'insight', text: 'The interesting questions live between fact tables, not inside one. Comparing sales to inventory means joining two processes on what they share.' },
      aside: [
        { kind: 'practice', text: `This is <span class="term">drill-across</span>, and BI tools do it natively: Tableau <b>data blending</b> links a primary and secondary source on their shared dimensions, and Power BI relates two fact tables through one shared dimension in the model. Both depend on the keys actually matching.` },
        { kind: 'gotcha', text: `Don't answer it by joining <code>fact_sales</code> to <code>fact_inventory</code> directly — a row-to-row join on <code>product_key</code>, <code>date_key</code> fans out to the <em>product</em> of the matching rows and every summed measure is inflated. Aggregate each fact first, then join.` },
      ],
      metrics: { dimensions: 2, facts: 2, tables: 4, integrity: 'low' },
      scene: { view: 'two-marts', note: 'A Sales mart and an Inventory mart — two fact tables measuring two processes that the business wants to compare.' },
    },
    { // 1 — PROBLEM · silos
      chapter: 'problem', short: 'Silos',
      title: 'Private dimensions make silos',
      body: [
        `Suppose each team built its own date dimension. Sales has <code>dim_date_sales</code> keyed <code>1…N</code> from its first sale; Inventory has <code>dim_date_inv</code> keyed independently. The keys do not match, the attributes may be spelled differently (“Q1” vs “Quarter 1”), and the same calendar day has two different surrogate keys.`,
        `Now the cross-process question is <b>unanswerable</b>. You cannot join <code>fact_sales</code> to <code>fact_inventory</code> on date, because <code>date_key = 42</code> means one day in one mart and a different day in the other. Each mart is a <span class="term">silo</span> — internally consistent, mutually incomparable. The warehouse has data but no integration.`,
      ],
      callout: { kind: 'warn', text: 'Two private copies of “the same” dimension cannot be joined. Divergent keys and attributes quietly turn independent marts into islands.' },
      aside: [
        { kind: 'practice', text: `A real symptom in Snowflake or BigQuery: two <code>dim_date</code> copies where <code>date_key = 20240101</code> exists in both but points at different rows, so a join silently returns <b>wrong</b> rows instead of erroring. Silos fail quietly, which is why they survive.` },
        { kind: 'gotcha', text: `Divergence is rarely just the key — "Q1" vs "Quarter 1", <code>Mon</code> vs <code>Monday</code>, fiscal vs calendar year all break a <code>GROUP BY</code> across marts even when the surrogate keys happen to line up. Conform the <em>attribute values</em>, not only the key.` },
      ],
      changes: ['! dim_date_sales and dim_date_inv keyed independently', '! fact_sales ⋈ fact_inventory on date is impossible'],
      metrics: { dimensions: 2, facts: 2, tables: 4, integrity: 'broken' },
      scene: { view: 'silo', note: 'Each mart owns a private date dimension with its own keys — the two fact tables cannot be joined on day.' },
    },
    { // 2 — TECHNIQUE · conform
      chapter: 'technique', short: 'Conform',
      title: 'Conform: one dimension, everywhere',
      body: [
        `The fix is to <b>conform</b> the dimension: build <code>dim_date</code> <em>once</em>, with one set of surrogate keys and one set of attribute definitions, and have <b>both</b> fact tables reference it. A <span class="term">conformed dimension</span> means the same keys, the same columns, and the same meaning in every mart that uses it.`,
        `Conforming does not require two dimensions to be identical in every column — they also conform when one is a <b>shrunken subset</b> of the other and they <b>agree on every shared attribute's name, definition and values</b>. A monthly-grain mart may use a conformed <code>dim_month</code> that rolls up the daily <code>dim_date</code>; as long as the overlapping values match exactly, they conform.`,
      ],
      callout: { kind: 'tip', text: 'Conforming is a contract: one authoritative dimension, defined once, that every fact table agrees to speak. Build it before the marts, not after.' },
      aside: [
        { kind: 'practice', text: `The subset case has a name: a <span class="term">shrunken rollup dimension</span>. A monthly-grain forecast fact uses <code>dim_month</code> whose rows and attributes are exactly the month-level columns of the daily <code>dim_date</code> — same values, fewer rows — so the two still drill across.` },
        { kind: 'gotcha', text: `Conforming is an <em>organizational</em> agreement as much as a technical one: the hard part is getting Sales and Inventory teams to agree on one definition of "customer" or "region". Kimball negotiates the bus matrix up front because retrofitting it means rebuilding every mart that diverged.` },
      ],
      changes: ['+ dim_date defined once — single keys & attributes', '~ both facts repointed at the shared dim_date'],
      metrics: { dimensions: 1, facts: 2, tables: 3, integrity: 'high' },
      scene: { view: 'conform', note: 'Two private date dimensions collapsed into one authoritative dim_date — same keys, same attributes, one definition.' },
    },
    { // 3 — SOLUTION · shared
      chapter: 'solution', short: 'Shared center',
      title: 'Both facts point at the same dimension',
      body: [
        `With the dimension conformed, the picture simplifies dramatically: <code>dim_date</code> and <code>dim_product</code> sit at the <b>center</b>, and both <code>fact_sales</code> and <code>fact_inventory</code> point at the <em>same</em> rows. A single <code>date_key</code> now means the same calendar day to both facts; a single <code>product_key</code> means the same item.`,
        `This shared center is what turns a pile of marts into an <b>integrated warehouse</b>. The dimensions are the shared reference data — the common language — and each fact table is a different sentence spoken in it. Add a <code>fact_returns</code> tomorrow and, if it conforms to the same dimensions, it joins the family for free.`,
      ],
      callout: { kind: 'insight', text: 'Conformed dimensions are the shared spine. Facts come and go around them, but the dimensions are the stable, common vocabulary that ties everything together.' },
      aside: [
        { kind: 'practice', text: `Add a <code>fact_returns</code> that reuses the same <code>dim_date</code> and <code>dim_product</code> keys and it drills across to sales for free — return rate by product by month is one aggregate per fact plus a join. That reuse is the entire payoff of conforming.` },
        { kind: 'gotcha', text: `A shared dimension is a shared dependency: changing <code>dim_product</code> (renaming a category, restructuring the hierarchy) now ripples to every fact that joins it. The spine is stable by design, so schema changes to a conformed dimension need coordination across all its marts.` },
      ],
      metrics: { dimensions: 2, facts: 2, tables: 4, integrity: 'high' },
      scene: { view: 'shared', note: 'dim_date and dim_product shared at the center — fact_sales and fact_inventory both reference the same dimension rows.' },
    },
    { // 4 — TECHNIQUE · drill-across
      chapter: 'technique', short: 'Drill across',
      title: 'Drill across: compare through shared keys',
      body: [
        `The payoff is <span class="term">drill-across</span>: comparing measures from <em>different</em> fact tables, aligned on their conformed dimensions. You do <b>not</b> join two billion-row fact tables directly. Instead you aggregate each one separately to the common grain — units sold by product by day, units on hand by product by day — then line the two result sets up on <code>product_key</code> and <code>date_key</code>.`,
        `Because both aggregates are grouped by the <em>same</em> conformed keys, the alignment is exact and cheap. Now “sell-through rate = sales ÷ on-hand, per product per day” is a trivial final join of two small, pre-grouped results. Every cross-process KPI in the business — sales vs. returns, plan vs. actual, forecast vs. shipped — is a drill-across over conformed dimensions.`,
      ],
      callout: { kind: 'tip', text: 'Drill-across = aggregate each fact to the shared grain, then join the small results on the conformed keys. Never join raw fact to raw fact.' },
      aside: [
        { kind: 'tryit', text: `Write it as two grouped CTEs joined on the conformed keys:&nbsp;<code>WITH s AS (SELECT product_key, date_key, SUM(units) sold FROM fact_sales GROUP BY 1,2), i AS (SELECT product_key, date_key, SUM(on_hand) oh FROM fact_inventory GROUP BY 1,2) SELECT s.product_key, s.date_key, sold*1.0/oh AS sell_through FROM s JOIN i USING(product_key, date_key)</code>.` },
        { kind: 'gotcha', text: `Skip the pre-aggregation and join the raw facts and you hit the <b>fan trap</b>: each sale row matches every inventory snapshot for that product-day, multiplying row counts and inflating <code>SUM(units)</code>. Grouping each fact to the common grain first is what makes the join safe.` },
      ],
      changes: ['+ each fact aggregated to product · day', '~ results joined on the conformed keys'],
      metrics: { dimensions: 2, facts: 2, tables: 4, integrity: 'high' },
      scene: { view: 'drill-across', note: 'Aggregate each fact to product·day on the shared keys, then join the small results — sell-through across two processes.' },
    },
    { // 5 — RECAP
      chapter: 'recap', short: 'Summary',
      title: 'Conformed dimensions are the bus',
      body: [
        `A conformed dimension is <b>one</b> dimension — identical keys, attributes and meaning, or a shrunken rollup that matches them — <b>shared across fact tables and marts</b>. It is what makes a warehouse integrated rather than a drawer of incompatible marts, and it is the precondition for <b>drill-across</b>: comparing any process to any other through the keys they hold in common.`,
        `Kimball calls the catalog of these shared dimensions the <span class="term">bus matrix</span> — the enterprise’s agreed, reusable dimensions laid against its business processes. Conform the dimensions first and every new fact table plugs straight into the bus; skip it, and you are left with silos that can never be compared.`,
      ],
      callout: { kind: 'insight', text: 'Build the dimensions once, share them everywhere. Conformed dimensions are the common spine that lets separate marts answer one question together.' },
      aside: [
        { kind: 'practice', text: `The <span class="term">bus matrix</span> is a literal grid — business processes down the rows (Sales, Inventory, Returns), conformed dimensions across the columns (Date, Product, Store), an X where a process uses a dimension. It doubles as the build backlog: each row is a process — one or more fact tables — to deliver.` },
        { kind: 'gotcha', text: `Conformed dimensions are what separate a true Kimball warehouse from a pile of <em>independent data marts</em> — the architecture Inmon criticized. Without the shared bus each mart answers its own questions but none can be compared, and the integration can't be bolted on afterward.` },
      ],
      metrics: { dimensions: 2, facts: 2, tables: 4, integrity: 'high' },
      scene: { view: 'recap', note: 'Shared dim_date and dim_product — the bus that lets fact_sales and fact_inventory be compared by day and product.' },
    },
  ],
};
