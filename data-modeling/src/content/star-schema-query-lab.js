/* content/star-schema-query-lab.js — the "Star-Schema Query Lab" lesson, as DATA.
   Same shape as content/scd-lab.js: each step is { chapter, short, title,
   body[], callout, changes?, metrics, scene }. `scene` is a view-snapshot
   consumed by db/star-schema-query-lab-scene.js. A STEPPED lab — one fixed
   snapshot per step — rendered through the shared course shell (engine schema2d).

   One running question — "revenue by product category, by month, for the West
   region" — is answered against a star schema: pick the dimensions it touches,
   filter and group through them, and read the small grouped result. */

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
    { text: 'The star answers it in shallow joins because the dimensions are flat', step: 5 },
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
    { // 5 — RECAP
      chapter: 'recap', short: 'Why stars',
      title: 'Why the star answered fast',
      body: [
        `One question, start to finish: decompose it into measure, group-by keys and filters; map each column to the one flat dimension that owns it; light only the touched dimensions; join one hop to each; filter on the dimension, aggregate on the fact; read the small grouped result. <code>dim_customer</code> never moved, because the question never asked about a customer.`,
        `That is the bargain a star schema makes for analytics. It accepts redundant, denormalized dimensions so that any business question is a shallow, predictable set of N:1 joins — easy to write, easy for the planner, fast to run. Normalize when you must protect write integrity; build a star when the job is to <em>answer questions like this one</em>, again and again.`,
      ],
      callout: { kind: 'insight', text: 'Decompose, map to dimensions, join one hop each. The star\'s flat dimensions turn every analytical question into a few shallow joins — that predictability is why warehouses are stars.' },
      metrics: { dimensions: 4, facts: 1, joins: 3, queries: 1 },
      scene: { view: 'recap', note: 'The star answered the question in three shallow joins — flat dimensions make analytical reads predictable.' },
    },
  ],
};
