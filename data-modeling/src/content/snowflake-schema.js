/* content/snowflake-schema.js — the "Snowflake Schema" lesson, as DATA.
   Same shape as content/third-normal-form.js: each step is { chapter, short,
   title, body[], callout, changes?, metrics, scene }. `scene` is a view-snapshot
   consumed by db/snowflake-schema-scene.js and rendered through the shared
   course shell.

   The variation on the star: normalize a dimension into sub-dimensions so it
   branches into a chain. Saves storage and removes redundancy, but costs more
   joins — the star/snowflake tradeoff. */

export const snowflakeSchemaLesson = {
  id: 'snowflake-schema',
  title: 'Snowflake Schema',
  group: 'Dimensional Modeling',
  summary: 'A snowflake schema normalizes a star dimension into sub-dimensions, so one wide dimension branches into a chain. It removes redundancy and saves storage, at the cost of more joins and more complexity.',
  minutes: 8,
  level: 'intermediate',
  metrics: ['dimensions', 'joins', 'redundancy', 'tables'],
  legend: [],
  goals: [
    { text: 'A star dimension is wide and repeats its hierarchy', step: 0 },
    { text: 'The repetition is redundant across many rows', step: 1 },
    { text: 'Snowflaking normalizes the hierarchy into sub-dimensions', step: 2 },
    { text: 'The dimension becomes a branching chain of joins', step: 3 },
    { text: 'The tradeoff: integrity and storage vs query simplicity', step: 4 },
    { text: 'Snowflake one branch when it is large, shared or refreshed separately (an outrigger)', step: 5 },
    { text: 'Most Kimball practitioners keep the star', step: 6 },
  ],

  check: {
    q: `<code>dim_customer</code> is a Type 2 dimension that also carries 40 census columns per postcode (<code>median_income</code> and so on), refreshed once a year. Why does the lesson suggest moving just this branch into a <code>dim_geography</code> outrigger?`,
    answer: 1,
    options: [
      { text: `Because the census strings repeat on every customer row and waste warehouse storage.`, why: `Storage is the weak argument: on a columnar warehouse repeated strings are dictionary-encoded, and dimensions are tiny next to the fact. Something else makes this branch worth splitting.` },
      { text: `Because each yearly refresh would otherwise create a new version of every customer.`, why: `Right. With the census columns inside a Type 2 <code>dim_customer</code>, a refresh changes every row and versions every customer. In an outrigger the census changes in one table, and customers only version on real customer changes.` },
      { text: `Because the foreign keys will then guarantee every postcode resolves to a real region.`, why: `Warehouses like Redshift and BigQuery usually declare foreign keys without enforcing them, so integrity still rests on the ETL. That is not the decisive reason here.` },
      { text: `Because a snowflaked branch turns “revenue by region” into a one-hop query.`, why: `Backwards: snowflaking adds hops, and the flat star is the one-hop design. The outrigger costs an extra join, which is why hot attributes like region are often copied back into <code>dim_customer</code>.` },
    ],
  },

  steps: [
    { // 0 — SETUP / the star dimension
      chapter: 'setup', short: 'A wide dimension',
      title: 'The star dimension, flattened',
      body: [
        `Start from a textbook star dimension. <code>dim_product</code> flattens a whole hierarchy into one wide row: the product's <code>name</code>, its <code>category</code>, and the <code>department</code> that category belongs to. A product is in a category; a category is in a department. In the star, all three levels sit side by side in every product row.`,
        `That flatness is exactly what makes the star easy to query — "group by department" is one column, no join. But look closely at the repetition: hundreds of products share the category "Running Shoes", and every one of them re-states "Footwear" as the department. The hierarchy is <em>denormalized</em>.`,
      ],
      callout: { kind: 'insight', text: 'A star dimension stores the full hierarchy on every row. Convenient to read — but the parent levels (category, department) repeat across thousands of products.' },
      aside: [
        { kind: 'practice', text: `Flatness is why "revenue by department" is trivial on a star: <code>SELECT department, SUM(amount) FROM fact_sales JOIN dim_product USING (product_key) GROUP&nbsp;BY department</code> — one join hop, no chain. The whole hierarchy sits in <code>dim_product</code>, so the roll-up column is right there.` },
        { kind: 'gotcha', text: `On a columnar warehouse (<span class="term">Redshift</span>, <span class="term">BigQuery</span>, <span class="term">Snowflake</span>), that repeated "Footwear" string is dictionary/RLE-encoded — stored once in the column dictionary regardless of how many product rows repeat it. So the "wasted storage" argument for normalizing is far weaker than a row-store intuition suggests.` },
      ],
      metrics: { dimensions: 1, joins: 1, redundancy: 72, tables: 1 },
      scene: { view: 'star-dim', note: 'dim_product flattens product → category → department into one wide, denormalized row.' },
    },
    { // 1 — PROBLEM / redundancy
      chapter: 'problem', short: 'Redundant levels',
      title: 'The hierarchy repeats across every row',
      body: [
        `Because the parent levels live on each product row, they are stored thousands of times over. The department name "Footwear" is physically repeated for every product under it. For a short string that is cheap; for a dimension with long descriptive attributes at the upper levels — a category description, a department manager, a region profile — the waste adds up.`,
        `There is a subtler cost too: <span class="term">integrity</span>. If "Footwear" is spelled "Footware" on even one row, your "by department" rollup silently splits into two groups. Nothing enforces that the repeated parent values agree. The star accepts this because the warehouse is rebuilt from a clean source — but it is real redundancy.`,
      ],
      callout: { kind: 'warn', text: 'Repeating a parent level on every child row wastes storage and risks disagreement — one mistyped department name quietly fractures a rollup.' },
      aside: [
        { kind: 'gotcha', text: `The real cost isn't bytes, it's integrity: spell "Footwear" as "Footware" on one product row and <code>GROUP BY department</code> splits one group into two, under-counting the real department with no error raised. Nothing in a flat dimension forces the repeated parent values to agree.` },
        { kind: 'practice', text: `Stars survive this because the warehouse is rebuilt from a clean source each load — the ETL derives <code>department</code> from a single lookup, so the repetition is generated consistently rather than hand-typed. The redundancy is real but controlled upstream, not at the point of storage.` },
      ],
      changes: ['~ category / department repeated per product', '! parent values can disagree across rows'],
      metrics: { dimensions: 1, joins: 1, redundancy: 84, tables: 1 },
      scene: { view: 'star-dim', note: 'department repeats on every product row — storage waste and a risk of disagreement.' },
    },
    { // 2 — TECHNIQUE / snowflake it
      chapter: 'technique', short: 'Normalize it',
      title: 'Snowflake: normalize the hierarchy out',
      body: [
        `<span class="term">Snowflaking</span> applies normalization to a dimension. Pull each level of the hierarchy into its own sub-dimension: <code>dim_product</code> keeps <code>product_key</code>, <code>name</code> and a foreign key to <code>dim_category</code>; <code>dim_category</code> keeps the category and a foreign key to <code>dim_department</code>; <code>dim_department</code> holds each department once.`,
        `Now "Footwear" is stored in exactly one place — one row in <code>dim_department</code>. Every category points to it; every product points to a category. The redundancy is gone and the hierarchy is enforced by foreign keys. The single fat dimension has become a short <b>chain</b> of normalized tables branching off the fact.`,
      ],
      callout: { kind: 'tip', text: 'Snowflaking is just 3NF applied to a dimension: split each hierarchy level into its own table, linked by foreign keys, so each parent value is stored once.' },
      aside: [
        { kind: 'practice', text: `Now "Footwear" lives in exactly one <code>dim_department</code> row, and a foreign key from <code>dim_category</code> enforces that every category resolves to a real department. Renaming the department is a one-row <code>UPDATE</code> instead of a bulk rewrite across every product — the integrity trade the star gave up.` },
        { kind: 'gotcha', text: `Warehouses like <span class="term">Redshift</span> and <span class="term">BigQuery</span> generally don't enforce foreign keys — they're declared but not checked. So the "integrity enforced by FKs" benefit often rests on the ETL, not the engine; the structure documents the intent more than it guarantees it.` },
      ],
      changes: ['+ dim_category(category_key, department_key FK)', '+ dim_department(department_key) — one row per department'],
      metrics: { dimensions: 3, joins: 2, redundancy: 6, tables: 3 },
      scene: { view: 'snowflake', note: 'dim_product → dim_category → dim_department — the hierarchy normalized into sub-dimensions.' },
    },
    { // 3 — TECHNIQUE / the chain
      chapter: 'technique', short: 'A join chain',
      title: 'The dimension becomes a branching chain',
      body: [
        `The name is literal: normalize several dimensions and the diagram grows branches off each point of the star, like a snowflake's arms. But those branches have a cost at query time. To report revenue "by department" you can no longer touch one table — you must join <code>fact_sales → dim_product → dim_category → dim_department</code>, three hops deep.`,
        `Every extra level is another join the query planner must resolve and another table the analyst must know about. The clean one-hop property of the star is gone; the model is more faithful to the data's structure but harder to query and harder to read. You traded join simplicity for normalization.`,
      ],
      callout: { kind: 'insight', text: 'A snowflake replaces one fact-to-dimension hop with a chain of hops. Each normalized level is another join the query — and the analyst — must navigate.' },
      aside: [
        { kind: 'tryit', text: `The same "by department" roll-up is now three hops: <code>SELECT d.department, SUM(f.amount) FROM fact_sales f JOIN dim_product p USING(product_key) JOIN dim_category c USING(category_key) JOIN dim_department d USING(department_key) GROUP&nbsp;BY d.department</code> — versus one join on the star.` },
        { kind: 'gotcha', text: `The hidden cost is the semantic layer: in <span class="term">Power BI</span> or <span class="term">Tableau</span>, a self-service user now has to know that "department" lives two tables away from the product they started on. The chain that's tidy on an ER diagram is friction for every analyst who builds a report.` },
      ],
      changes: ['~ one hop becomes fact → product → category → department', '! BI tools and analysts navigate the chain'],
      metrics: { dimensions: 3, joins: 3, redundancy: 6, tables: 3 },
      scene: { view: 'chain', note: 'A "by department" query now joins through three tables — the chain the snowflake creates.' },
    },
    { // 4 — TRADEOFF
      chapter: 'tradeoff', short: 'Star vs snowflake',
      title: 'The tradeoff: storage vs simplicity',
      body: [
        `The two shapes make opposite bets on the same dimension. The <b>star</b> denormalizes it — wide, redundant, but one join hop and instantly readable. The <b>snowflake</b> normalizes it — compact, non-redundant, integrity enforced, but a chain of joins and a more complex model. Neither is "wrong"; they optimize for different things.`,
        `In practice the storage the snowflake saves is usually trivial — dimensions are tiny next to the fact table, which holds billions of rows and isn't touched either way. What you lose is query simplicity and BI-tool friendliness, which analysts feel every day. So the saving is small and the cost is constant.`,
      ],
      callout: { kind: 'tip', text: 'Snowflaking saves storage on tables that are already small, and costs join simplicity on queries you run constantly. The math rarely favors it.' },
      aside: [
        { kind: 'practice', text: `The scale gap is the whole argument: dimensions are megabytes while the fact table is the billions-of-rows, terabyte-scale object — and the fact isn't touched either way. Normalizing a dimension to save storage optimizes the part of the schema that was never the problem.` },
        { kind: 'gotcha', text: `There's a genuine exception: a truly large or volatile hierarchy — millions of rows in a level, or one that changes often — can justify snowflaking that <em>one</em> branch, so updates hit a single table. "Keep the star" is the default, not an absolute.` },
      ],
      metrics: { dimensions: 3, joins: 3, redundancy: 6, tables: 3 },
      scene: { view: 'tradeoff', note: 'Star: wide, redundant, one hop. Snowflake: normalized, compact, many hops. Opposite bets.' },
    },
    { // 5 — TECHNIQUE / when snowflaking is justified
      chapter: 'technique', short: 'Outriggers',
      title: 'When snowflaking earns its place',
      body: [
        `Snowflaking is justified when a branch is <b>large, shared and changes on its own schedule</b>. Take geography: one row per postcode, each with region and census attributes such as <code>median_income</code>, used by both <code>dim_customer</code> and <code>dim_store</code>. Kimball calls this an <span class="term">outrigger</span>: a secondary dimension that a dimension, not the fact, points to. One <code>dim_geography</code> table is loaded once and shared, instead of copying its columns into two dimensions.`,
        `The strongest reason is history. If <code>dim_customer</code> is Type 2 and holds the census columns, a yearly census refresh changes every customer row and creates a new version of every customer. In an outrigger the census changes in one table and <code>dim_customer</code> keeps its versions for real customer changes. Small, stable hierarchies like product → category → department still stay flat.`,
      ],
      callout: { kind: 'tip', text: 'Snowflake one branch when it is large, reused by several dimensions, or refreshed on a different cadence. Otherwise flatten.' },
      aside: [
        { kind: 'practice', text: `A common hybrid: keep the outrigger, and also copy the one or two attributes analysts filter on constantly (say <code>region</code>) into <code>dim_customer</code>. Hot attributes stay one hop away; the long tail of census columns lives once in <code>dim_geography</code>.` },
        { kind: 'gotcha', text: `Kimball allows outriggers sparingly: one level, a few per model. A chain of outriggers off outriggers is just a snowflake again, with all the join cost this lesson warned about.` },
      ],
      changes: ['+ dim_geography outrigger, shared by dim_customer and dim_store', '~ census refresh touches one table, not every customer version'],
      metrics: { dimensions: 3, joins: 2, redundancy: 10, tables: 4 },
      beats: [
        { say: 'Both dim_customer and dim_store need geography: postcode, region, census figures.', show: ['dim_customer', 'dim_store'], para: 0,
          fx: [{ pulse: ['dim_customer.geo_key', 'dim_store.geo_key'] }] },
        { say: 'Instead of copying those columns twice, both point to one shared outrigger, dim_geography.', show: ['dim_customer', 'dim_store', 'dim_geography', 'outrigger · shared · refreshed yearly'], para: 0,
          fx: [{ draw: ['dim_customer.geo_key', 'dim_geography.geo_key'] }, { draw: ['dim_store.geo_key', 'dim_geography.geo_key'], at: 400 }, { pulse: 'outrigger · shared · refreshed yearly', at: 900 }] },
        { say: 'The fact still points only at dim_customer and dim_store; the outrigger is one hop further out.', show: ['fact_sales', 'dim_customer', 'dim_store', 'dim_geography'], para: 0,
          fx: [{ fly: ['fact_sales.customer_key', 'dim_customer.customer_key'], kind: 'read', stay: false }, { fly: ['dim_customer.geo_key', 'dim_geography.geo_key'], kind: 'read', stay: false, at: 700 }] },
        { say: 'A yearly census refresh changes one table, so Type 2 dim_customer gets no new versions from it.', show: ['dim_geography', 'dim_customer'], para: 1,
          fx: [{ pulse: 'dim_geography.median_income', tone: 'warn' }, { tag: ['dim_geography', 'census refresh'], tone: 'info', below: true, at: 300 }, { tag: ['dim_customer', 'no new versions'], tone: 'good', at: 800 }] },
        { say: 'Small, stable hierarchies like product, category and department stay flat.', show: ['product → category → department: keep flat'], para: 1,
          fx: [{ pulse: 'product → category → department: keep flat', tone: 'good' }] },
      ],
      scene: { view: 'outrigger', note: 'dim_geography is a shared outrigger: large, reused by two dimensions, refreshed on its own schedule.' },
    },
    { // 6 — RECAP
      chapter: 'recap', short: 'Summary',
      title: 'Prefer the star; snowflake with care',
      body: [
        `Snowflaking normalizes a star dimension into a chain of sub-dimensions — <code>product → category → department</code> — removing the repeated parent levels at the cost of extra joins. It buys storage savings and referential integrity on the dimension, and gives up the star's defining one-hop simplicity.`,
        `Because the storage saved is negligible and the complexity added is constant, most Kimball-school practitioners <b>keep the star</b> and denormalize dimensions fully, reserving snowflaking for a genuinely large, shared or separately refreshed branch, such as a geography <b>outrigger</b>. When in doubt, flatten: readability is the reason the warehouse exists.`,
      ],
      callout: { kind: 'insight', text: 'Snowflake = normalize a dimension into a chain. It trades simple joins for integrity and storage — a trade most star schemas decline.' },
      aside: [
        { kind: 'practice', text: `This is the heart of the Kimball-vs-Inmon split: Kimball's dimensional school denormalizes dimensions into a flat star for query simplicity, while Inmon's enterprise approach keeps a normalized 3NF core. Snowflaking is the dimensional model leaning, selectively, toward the Inmon end.` },
        { kind: 'tryit', text: `Decide it with a concrete check on a candidate dimension: how many rows is the biggest hierarchy level, and how often does it change? A few thousand stable rows&nbsp;→ keep the star. Millions of rows or frequent churn in one level&nbsp;→ consider snowflaking just that branch.` },
      ],
      metrics: { dimensions: 3, joins: 3, redundancy: 6, tables: 3 },
      scene: { view: 'recap', note: 'Snowflake normalizes dimensions into chains — most practitioners prefer the flatter star.' },
    },
  ],
};
