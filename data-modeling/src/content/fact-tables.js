/* content/fact-tables.js — the "Fact Tables" lesson, as DATA.
   Same shape as content/third-normal-form.js: each step is { chapter, short,
   title, body[], callout, changes?, metrics, scene }. `scene` is a view-snapshot
   consumed by db/fact-tables-scene.js and rendered through the shared course
   shell.

   A close-up on the center of the star: what a fact table holds (measures + FKs
   at one grain), how its measures behave under aggregation (additive /
   semi-additive / non-additive), and why it is tall and narrow. */

export const factTablesLesson = {
  id: 'fact-tables',
  title: 'Fact Tables',
  group: 'Dimensional Modeling',
  summary: 'A fact table stores numeric measures plus foreign keys to dimensions, at one declared grain, and nothing descriptive. Its measures are additive, semi-additive, or non-additive — and that governs how you may aggregate them.',
  minutes: 8,
  level: 'intermediate',
  metrics: ['facts', 'dimensions', 'grain', 'rows'],
  legend: [],
  goals: [
    { text: 'A fact table holds measures plus foreign keys, nothing descriptive', step: 0 },
    { text: 'The grain is the one thing a fact row represents', step: 1 },
    { text: 'Measures are numeric facts you aggregate', step: 2 },
    { text: 'Additivity governs which dimensions a measure may sum over', step: 3 },
    { text: 'Facts are tall and narrow; dimensions short and wide', step: 4 },
    { text: 'Measures + FKs at one grain — the fact table', step: 5 },
  ],

  check: {
    q: `<code>fact_sales</code> stores <code>margin_pct</code> on every line. A dashboard shows a region’s margin as <code>AVG(margin_pct)</code>: a $10 line at 50% and a $1,000 line at 10% give 30%. What should the tile show?`,
    answer: 3,
    options: [
      { text: `60%, because the region total should be <code>SUM(margin_pct)</code> over its lines.`, why: `<code>margin_pct</code> is non-additive. Adding percentages produces a number with no meaning at all.` },
      { text: `30%, because averaging is the safe way to aggregate a percentage.`, why: `<code>AVG</code> weights every row equally regardless of size, so the $10 line counts as much as the $1,000 line. Averaging a ratio is the silent dashboard bug the lesson warns about.` },
      { text: `10%, because the largest line’s margin stands for the whole region.`, why: `The big line pulls the true figure close to 10%, but discarding the other lines is not a rule. Re-derive the ratio from its additive parts instead.` },
      { text: `About 10.4%: <code>SUM(margin) / SUM(revenue)</code> = $105 / $1,010.`, why: `Right. Ratios are non-additive, so you re-derive them from additive components: sum the margin amounts, sum the revenue, then divide.` },
    ],
  },

  steps: [
    { // 0 — SETUP / anatomy
      chapter: 'setup', short: 'Anatomy',
      title: 'Two main kinds of column, nothing descriptive',
      body: [
        `A fact table has a strict anatomy. Every column is either a <b>foreign key</b> to a dimension — <code>date_key</code>, <code>product_key</code>, <code>store_key</code> — or a numeric <b>measure</b> — <code>quantity</code>, <code>revenue</code>, <code>discount</code>. The only sanctioned extras are a <span class="term">degenerate dimension</span> — an identifier like <code>order_number</code> with no dimension table of its own — and audit/lineage columns such as <code>load_batch_id</code>. No product name, no customer city, no status text; all description lives in the dimensions the foreign keys point to.`,
        `This discipline is what keeps a fact table lean enough to hold billions of rows. The foreign keys say <em>which</em> dimension members an event involved; the measures say <em>how much</em>. Together they turn one real-world event — a sale, a shipment, a click — into one tight numeric row.`,
      ],
      callout: { kind: 'insight', text: 'Fact columns are essentially foreign keys (context) and measures (quantity), plus the odd degenerate dimension like order_number and audit columns. Anything descriptive belongs in a dimension, never in the fact.' },
      aside: [
        { kind: 'practice', text: `The discipline is checkable: <code>fact_sales</code> holds <code>date_key</code>, <code>product_key</code>, <code>store_key</code> (FKs) and <code>quantity</code>, <code>revenue</code> (measures) — no <code>product_name</code>, no <code>store_city</code>. Description lives in the dimension the key points at, stored once, not repeated across billions of fact rows.` },
        { kind: 'gotcha', text: `The tempting violation is "just add the product name to skip a join." On a 2B-row fact that's 2B copies of a string that lives once in <code>dim_product</code> — bloating the table you scan in bulk to avoid one indexed join you'd barely notice. Keep text in the dimension.` },
      ],
      metrics: { facts: 1, dimensions: 3, grain: 'sale line', rows: 2000000000 },
      beats: [
        { say: 'Almost every column in fact_sales is one of two kinds.', show: ['fact_sales'], para: 0,
          fx: [{ pulse: 'fact_sales' }] },
        { say: 'Foreign keys: date_key, product_key, store_key. They say which dimension members the event involved.', show: ['fact_sales', 'foreign keys'], para: 0,
          fx: [{ sweep: ['fact_sales.date_key', 'fact_sales.product_key', 'fact_sales.store_key'] }, { pulse: 'foreign keys', at: 900 }] },
        { say: 'Measures: quantity, revenue, discount, cost. They say how much.', show: ['fact_sales', 'measures'], para: 0,
          fx: [{ sweep: ['fact_sales.quantity', 'fact_sales.revenue', 'fact_sales.discount_amount', 'fact_sales.cost'] }, { pulse: 'measures', at: 1100 }] },
        { say: 'Beyond a degenerate key like order_number and audit columns, there is nothing else: no product name, no customer city, no status text. Description lives in the dimensions.', show: ['fact_sales', 'nothing descriptive'], para: 0,
          fx: [{ tag: ['fact_sales', 'no text columns'], tone: 'bad' }] },
        { say: 'That discipline turns one real-world sale into one tight numeric row, lean enough for billions of them.', show: ['fact_sales'], para: 1,
          fx: [{ sweep: ['fact_sales.date_key', 'fact_sales.product_key', 'fact_sales.store_key', 'fact_sales.quantity', 'fact_sales.revenue', 'fact_sales.discount_amount', 'fact_sales.cost'] }, { tag: ['fact_sales', 'one sale → one row'], tone: 'good', at: 1300 }] },
      ],
      scene: { view: 'anatomy', note: 'fact_sales: foreign-key columns (context) and measure columns (quantity) — nothing descriptive.' },
    },
    { // 1 — SETUP / grain
      chapter: 'setup', short: 'The grain',
      title: 'Declare the grain before anything else',
      body: [
        `The first decision in any fact table is its <span class="term">grain</span>: the precise event that one row represents. "One line on one sales receipt." That single sentence fixes everything — which foreign keys you need (every dimension that describes a line item) and which measures make sense (quantity and revenue <em>for that line</em>).`,
        `Mixing grains is the classic fact-table disaster. If some rows are per-line and others are per-order totals, every <code>SUM</code> double-counts and no measure can be trusted. So you declare the grain first, in words, and then admit only measures and keys that are true at exactly that grain. The grain is the contract the whole table honors.`,
      ],
      callout: { kind: 'warn', text: 'Declare the grain as one English sentence before you add a single column. Every row must mean the same thing, or every aggregate lies.' },
      aside: [
        { kind: 'practice', text: `Declare it as one English sentence before adding a column: "one line on one sales receipt." That fixes the FKs (every dimension true of a line) and the measures (<code>quantity</code>, <code>revenue</code> for that line). Kimball makes grain declaration step one for exactly this reason.` },
        { kind: 'gotcha', text: `Mixing grains is the classic disaster: if some rows are per-line and others per-order totals, every <code>SUM(revenue)</code> double-counts and no aggregate is trustworthy. One table, one grain — never fold an order-level subtotal row into a line-grain fact.` },
      ],
      changes: ['+ grain: "one line on one sales receipt"', '! never mix per-line and per-order rows'],
      metrics: { facts: 1, dimensions: 3, grain: 'sale line', rows: 2000000000 },
      beats: [
        { say: 'Before any column, declare the grain: one line on one sales receipt.', show: ['grain: one line on one receipt'], para: 0,
          fx: [{ pulse: 'grain: one line on one receipt' }] },
        { say: 'The grain picks the keys: every dimension that describes a line item.', show: ['grain: one line on one receipt', 'fact_sales'], para: 0,
          fx: [{ fly: ['grain: one line on one receipt', 'fact_sales.date_key'], kind: 'read', stay: false }, { sweep: ['fact_sales.date_key', 'fact_sales.product_key', 'fact_sales.store_key'], at: 600 }] },
        { say: 'And the measures: quantity and revenue for that one line.', show: ['fact_sales'], para: 0,
          fx: [{ sweep: ['fact_sales.quantity', 'fact_sales.revenue'] }, { tag: ['fact_sales.revenue', 'per line'], tone: 'good', at: 600 }] },
        { say: 'Slip a per-order total in beside the lines and every SUM counts those lines twice.', show: ['fact_sales', 'grain: one line on one receipt'], para: 1,
          fx: [{ fly: ['grain: one line on one receipt', 'fact_sales.revenue'], kind: 'bad', label: 'order total', side: 'right', stay: false }, { tag: ['fact_sales.revenue', 'counted twice'], tone: 'bad', at: 900 }] },
        { say: 'So the grain is the contract: only keys and measures true at exactly that grain get in.', show: ['grain: one line on one receipt', 'fact_sales'], para: 1,
          fx: [{ lock: 'fact_sales', label: 'one grain' }, { pulse: 'grain: one line on one receipt', at: 300 }] },
      ],
      scene: { view: 'grain', note: 'Grain = one line on one receipt. It fixes which keys and which measures the fact table may hold.' },
    },
    { // 2 — TECHNIQUE / measures
      chapter: 'technique', short: 'Measures',
      title: 'Measures are the numbers you aggregate',
      body: [
        `The <span class="term">measures</span> are the reason the table exists — the numeric facts you will sum, average and count across millions of rows. <code>quantity</code>, <code>revenue</code>, <code>discount_amount</code>, <code>cost</code>. Most are continuously valued and additive, which is what makes them ideal to store at a fine grain and roll up later.`,
        `A good measure is <b>numeric</b> and <b>consistent with the grain</b>. Store the atomic value — revenue <em>per line</em> — and let queries aggregate upward; never pre-compute a total you could derive, because a stored subtotal is just another grain waiting to double-count. The finer the grain, the more questions the same measures can answer.`,
      ],
      callout: { kind: 'tip', text: 'Store measures at the finest grain you can and let the query aggregate. A pre-summed measure locks you into one rollup and invites double-counting.' },
      aside: [
        { kind: 'tryit', text: `Store atomic, aggregate at read: keep <code>revenue</code> per line and let the query roll up — <code>SELECT product_key, SUM(revenue) FROM fact_sales GROUP BY product_key</code>. The finer the stored grain, the more questions the same measures answer.` },
        { kind: 'gotcha', text: `Never pre-compute a total you could derive: a stored <code>order_total</code> sitting on a line-grain row is a second grain hiding in the table, and it double-counts the moment someone sums it alongside the line measures. A stored subtotal is a grain mismatch waiting to happen.` },
      ],
      changes: ['+ quantity, revenue, discount_amount, cost', '~ atomic per-line values, aggregated at query time'],
      metrics: { facts: 1, dimensions: 3, grain: 'sale line', rows: 2000000000 },
      beats: [
        { say: 'The measures are why the table exists: the numbers you sum, average and count across millions of rows.', show: ['fact_sales', 'numeric · aggregable'], para: 0,
          fx: [{ sweep: ['fact_sales.quantity', 'fact_sales.revenue', 'fact_sales.discount_amount', 'fact_sales.cost'] }, { pulse: 'numeric · aggregable', at: 1100 }] },
        { say: 'Most are continuously valued and additive, ideal to store at a fine grain and roll up later.', show: ['fact_sales'], para: 0,
          fx: [{ tag: ['fact_sales.quantity', 'additive'], tone: 'good' }] },
        { say: 'Store the atomic value: revenue per line, as it happened.', show: ['fact_sales'], para: 1,
          fx: [{ pulse: 'fact_sales.revenue' }, { tag: ['fact_sales.revenue', 'per line'], tone: 'good', at: 300 }] },
        { say: 'Totals are derived at query time. A stored subtotal would just be another grain waiting to double-count.', show: ['fact_sales'], para: 1,
          fx: [{ fly: ['fact_sales.revenue', 'numeric · aggregable'], kind: 'flush', label: 'SUM', stay: false }, { tag: ['fact_sales', 'aggregate at query time'], tone: 'info', at: 800 }] },
      ],
      scene: { view: 'measures', note: 'Measures: quantity, revenue, discount, cost — numeric, stored per line, summed at query time.' },
    },
    { // 3 — TECHNIQUE / additivity
      chapter: 'technique', short: 'Additivity',
      title: 'Additive, semi-additive, non-additive',
      body: [
        `Not every measure may be summed across every dimension. <b>Additive</b> measures — <code>revenue</code>, <code>quantity</code> — can be summed across <em>all</em> dimensions, including time; this is the easy, common case. <b>Semi-additive</b> measures sum across some dimensions but <em>not</em> time: an account <code>balance</code> or <code>inventory_on_hand</code> can be added across accounts or warehouses, but summing yesterday's and today's balance is nonsense — you average or take the latest instead.`,
        `<b>Non-additive</b> measures must never be summed at all: ratios and percentages like <code>margin_pct</code> or <code>unit_price</code>. Averaging a set of percentages isn't even correct — you must re-derive them from their additive components (sum the margin, sum the revenue, then divide). Tagging each measure's additivity is how you stop a dashboard from confidently summing a column that can't be summed.`,
      ],
      callout: { kind: 'insight', text: 'Additive: sum across everything. Semi-additive: sum across all but time. Non-additive: never sum — re-derive from additive parts.' },
      aside: [
        { kind: 'practice', text: `Tag each measure: <code>revenue</code>, <code>quantity</code> → additive (sum across all dimensions, time included); <code>balance</code>, <code>inventory_on_hand</code> → semi-additive (sum across accounts/warehouses, not time); <code>margin_pct</code>, <code>unit_price</code> → non-additive (re-derive from additive parts).` },
        { kind: 'gotcha', text: `Non-additive ratios can't even be averaged correctly — <code>AVG(margin_pct)</code> weights every row equally regardless of size. Re-derive from components: <code>SUM(margin) / SUM(revenue)</code>. Storing a ratio and then summing or averaging it is one of the most common silently-wrong dashboard bugs.` },
      ],
      changes: ['+ revenue → additive', '+ balance → semi-additive (not over time)', '! margin_pct → non-additive'],
      metrics: { facts: 1, dimensions: 3, grain: 'sale line', rows: 2000000000 },
      beats: [
        { say: 'Revenue is additive: sum it across any dimension, time included.', show: ['revenue — additive', 'additive'], para: 0,
          fx: [{ pulse: 'additive', tone: 'good' }, { tag: ['revenue — additive', 'SUM anywhere'], tone: 'good', at: 300 }] },
        { say: 'A balance is semi-additive: add accounts on one day, fine. Add the same balance over days, wrong.', show: ['balance — semi-additive', 'semi'], para: 0,
          fx: [{ tag: ['balance — semi-additive', 'SUM accounts ✓'], tone: 'good' }, { tag: ['semi', 'SUM days ✗'], tone: 'bad', at: 900 }] },
        { say: 'margin_pct is non-additive: summing percentages gives nonsense.', show: ['margin_pct — non-additive', 'non'], para: 1,
          fx: [{ pulse: 'non', tone: 'bad' }, { tag: ['margin_pct — non-additive', 'never SUM'], tone: 'bad', at: 300 }] },
        { say: 'Re-derive it instead: sum the margin, sum the revenue, then divide.', show: ['revenue — additive', 'margin_pct — non-additive'], para: 1,
          fx: [{ fly: ['revenue — additive', 'margin_pct — non-additive'], kind: 'flush', label: 'Σ revenue', side: 'left', stay: false }, { tag: ['margin_pct — non-additive', 'Σ margin ÷ Σ revenue'], tone: 'good', at: 900 }] },
        { say: 'Tag each measure\'s additivity, so no dashboard confidently sums the wrong column.', show: ['additive', 'semi', 'non'], para: 1,
          fx: [{ sweep: ['additive', 'semi', 'non'] }] },
      ],
      scene: { view: 'additivity', note: 'Each measure tagged: additive (sum anywhere), semi-additive (not over time), non-additive (never sum).' },
    },
    { // 4 — TRADEOFF / shape
      chapter: 'tradeoff', short: 'Tall & narrow',
      title: 'Facts are tall and narrow; dimensions short and wide',
      body: [
        `The two table types have opposite shapes, and it is not an accident. A <b>fact table is tall and narrow</b>: a handful of key and measure columns, but one row per event — billions of them. A <b>dimension is short and wide</b>: usually far fewer rows than the fact — often thousands, though a customer dimension can reach millions — but dozens of descriptive columns. The fact is where the volume lives; the dimension is where the vocabulary lives.`,
        `This shape drives the physics of the warehouse. Facts are partitioned by date and scanned in bulk, so they stay skinny to keep each scanned row cheap. Dimensions are usually small enough to cache in memory, so they can afford to be wide and redundant. Knowing which table you are looking at from its silhouette alone is a sign you have internalized the model.`,
      ],
      callout: { kind: 'tip', text: 'If a table is growing to billions of rows it is a fact; if it is wide with descriptive text and stays small, it is a dimension. The shapes are diagnostic.' },
      aside: [
        { kind: 'practice', text: `The silhouette is diagnostic: a fact is tall and narrow (a few key + measure columns, billions of rows), a dimension short and wide (dozens of descriptive columns, usually thousands of rows — at most millions for something like customers). Warehouses partition facts by date and scan them in bulk, so skinny rows keep each scan cheap.` },
        { kind: 'gotcha', text: `Widening a fact "for convenience" fights its physics: every extra column is multiplied by billions of rows and scanned on every query. Dimensions are small enough to sit in memory, so width is cheap there and expensive in the fact — put the columns where the rows are few.` },
      ],
      metrics: { facts: 1, dimensions: 3, grain: 'sale line', rows: 2000000000 },
      beats: [
        { say: 'The fact table is tall and narrow: a handful of key and measure columns, one row per event.', show: ['fact_sales', 'tall · narrow'], para: 0,
          fx: [{ sweep: ['fact_sales.date_key', 'fact_sales.product_key', 'fact_sales.store_key', 'fact_sales.quantity', 'fact_sales.revenue', 'fact_sales.discount_amount', 'fact_sales.cost'] }, { pulse: 'tall · narrow', at: 1300 }] },
        { say: 'A dimension is short and wide: far fewer rows than the fact, dozens of descriptive columns.', show: ['dim_product', 'short · wide'], para: 0,
          fx: [{ sweep: ['dim_product.product_key', 'dim_product.name · category · brand', 'dim_product.department · supplier · size'] }, { pulse: 'short · wide', at: 800 }] },
        { say: 'The fact holds the volume and points at the dimension, which holds the vocabulary.', show: ['fact_sales', 'dim_product'], para: 0,
          fx: [{ fly: ['fact_sales.product_key', 'dim_product.product_key'], kind: 'read', label: 'N : 1', stay: false }] },
        { say: 'Facts are partitioned by date and scanned in bulk, so they stay skinny.', show: ['fact_sales'], para: 1,
          fx: [{ tag: ['fact_sales', 'partitioned by date'], tone: 'info' }] },
        { say: 'Dimensions are small enough to sit in memory, so they can afford to be wide and redundant.', show: ['dim_product'], para: 1,
          fx: [{ tag: ['dim_product', 'fits in memory'], tone: 'good' }] },
      ],
      scene: { view: 'shape', note: 'Fact: few columns, billions of rows. Dimension: many columns, few rows. Opposite silhouettes.' },
    },
    { // 5 — RECAP
      chapter: 'recap', short: 'Summary',
      title: 'Measures and keys, at one grain',
      body: [
        `A fact table is the measurable core of the star: numeric <span class="term">measures</span> plus a <b>foreign key</b> per dimension, at one declared <span class="term">grain</span>, and nothing descriptive. Fix the grain in a sentence first; admit only keys and measures true at that grain; tag each measure additive, semi-additive or non-additive so aggregations stay honest.`,
        `Keep it tall and narrow and let the dimensions carry the width. That is the whole discipline — and with the <b>star schema</b>, its <b>dimensions</b>, and the <b>snowflake</b> variation, you now have the full vocabulary of dimensional modeling: the shapes a warehouse uses to turn recorded events into answered questions.`,
      ],
      callout: { kind: 'insight', text: 'A fact table: measures + foreign keys, one grain, nothing descriptive, tall and narrow. Everything else about it follows from that.' },
      aside: [
        { kind: 'practice', text: `The whole discipline in one row: measures + one FK per dimension, at a grain fixed in a sentence, nothing descriptive, tall and narrow. Everything else — additivity rules, partitioning, which joins are cheap — follows from those choices, which is why grain comes first.` },
        { kind: 'gotcha', text: `A fact table that's acquired descriptive text columns or mixed grains has stopped being a clean fact — <code>SUM</code>s get untrustworthy and scans get expensive. The two-column-kinds rule (FKs and measures, plus degenerate keys and audit columns) is what keeps the star queryable at billions of rows.` },
      ],
      metrics: { facts: 1, dimensions: 3, grain: 'sale line', rows: 2000000000 },
      beats: [
        { say: 'One declared grain: one sale line.', show: ['grain: one sale line', 'fact_sales'], para: 0,
          fx: [{ pulse: 'grain: one sale line' }] },
        { say: 'A foreign key for each dimension.', show: ['FKs', 'fact_sales'], para: 0,
          fx: [{ sweep: ['fact_sales.date_key', 'fact_sales.product_key', 'fact_sales.store_key'] }, { pulse: 'FKs', at: 900 }] },
        { say: 'Numeric measures, each tagged additive, semi-additive or non-additive.', show: ['measures', 'fact_sales'], para: 0,
          fx: [{ sweep: ['fact_sales.quantity', 'fact_sales.revenue', 'fact_sales.discount_amount', 'fact_sales.cost'] }, { tag: ['fact_sales.revenue', 'additive'], tone: 'good', at: 1100 }] },
        { say: 'Nothing descriptive: keep it tall and narrow and let the dimensions carry the width.', show: ['fact_sales'], para: 1,
          fx: [{ tag: ['fact_sales', 'tall · narrow'], tone: 'info' }] },
      ],
      scene: { view: 'recap', note: 'fact_sales — measures + FKs at the sale-line grain, tall and narrow at the heart of the star.' },
    },
  ],
};
