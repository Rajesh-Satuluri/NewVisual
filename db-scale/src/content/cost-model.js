/* content/cost-model.js — the "Cost Model" lesson, as DATA.
   Same shape as content/dbms.js: each step is { chapter, short, title, body[],
   callout, changes?, metrics, scene }. `scene` is a view-snapshot consumed by
   db/cost-model-scene.js. Rendered through the shared course shell. */

export const costModelLesson = {
  id: 'cost-model',
  title: 'Cost Model',
  group: 'Query Engine',
  summary: 'How the optimizer turns a whole plan into one comparable number — a weighted sum of I/O and CPU, driven by estimated row counts.',
  minutes: 9,
  level: 'advanced',
  metrics: ['cost', 'pages', 'rows'],
  legend: ['read', 'write'],
  goals: [
    { text: 'Why every plan is reduced to a single scalar cost', step: 0 },
    { text: 'I/O cost: pages read, sequential vs random', step: 1 },
    { text: 'CPU cost: rows processed per operator', step: 2 },
    { text: 'How node costs combine and roll up to the root', step: 3 },
    { text: 'Why row estimates drive — and distort — the whole cost', step: 4 },
  ],

  check: {
    q: `Both inputs to a join are under-estimated by 10×. Roughly how far off is the join’s own row estimate likely to be?`,
    answer: 2,
    options: [
      { text: `About 10×, the same as its worst input`, why: `Errors do not stop at the size of the largest input error. The join combines both, so they compound.` },
      { text: `About 20×, the two errors added together`, why: `Join errors multiply rather than add, which is why the deeper the join tree, the worse the estimates get.` },
      { text: `About 100×, because the two errors multiply`, why: `Right. The join’s output depends on both inputs, so two 10× under-estimates can compound into roughly 100× at the join.` },
      { text: `Correct, because the join recomputes rows from its own statistics`, why: `A join’s estimate is built from its inputs’ estimates. It inherits their errors rather than correcting them.` },
    ],
  },

  steps: [
    { // 0 — WHY
      chapter: 'technique', short: 'One number',
      title: 'Why reduce a plan to one number',
      body: [
        `The optimizer may hold dozens of valid plans for a single query. To choose, it needs to <em>compare</em> them — and you can only compare numbers. So every plan is boiled down to a single scalar: its <span class="term">estimated cost</span>.`,
        `Cost is an abstract, unit-less currency. It doesn't predict milliseconds; it just has to <b>rank</b> plans so the cheapest estimate usually is the fastest in practice.`,
      ],
      callout: { kind: 'insight', text: 'Cost exists to rank plans, not to predict wall-clock time. A good model orders plans correctly even when its absolute numbers are off.' },
      aside: [
        { kind: 'practice', text: `PostgreSQL prints this scalar as a <code>startup..total</code> pair on every node, e.g. <code>cost=0.00..458.00</code> — the planner compares the second number. The scale is anchored by <code>seq_page_cost&nbsp;=&nbsp;1.0</code>, so cost is "page-reads-equivalent," not seconds.` },
        { kind: 'gotcha', text: `Because the unit is abstract, you <b>cannot</b> convert cost to milliseconds or compare costs across two servers with different <code>*_cost</code> settings — a cost of 1200 on an SSD-tuned box means different work than 1200 on a default one.` },
      ],
      metrics: { cost: 0, pages: 0, rows: 0 },
      scene: { view: 'why', note: 'Every candidate plan collapses to one comparable number.' },
    },
    { // 1 — I/O
      chapter: 'technique', short: 'I/O cost',
      title: 'I/O cost: counting pages',
      body: [
        `The dominant term is almost always disk I/O. The model estimates how many <span class="term">pages</span> each operator reads and multiplies by a per-page weight.`,
        `Crucially, not all reads are equal: a <b>sequential</b> scan streams pages in order (cheap), while <b>random</b> access — an index chasing scattered rows — pays a much higher per-page weight.`,
      ],
      callout: { kind: 'tip', text: 'io_cost = pages × page_weight. Sequential pages are weighted far below random ones — which is why a scan can beat an index.' },
      aside: [
        { kind: 'practice', text: `PostgreSQL's defaults are <code>seq_page_cost&nbsp;=&nbsp;1.0</code> and <code>random_page_cost&nbsp;=&nbsp;4.0</code> — random reads modelled as 4× sequential, a ratio tuned for spinning disks. On SSDs this over-penalizes index scans, so it is routinely lowered to <code>1.1</code>.` },
        { kind: 'tryit', text: `Watch the model flip plans: <code>SET random_page_cost = 1.1;</code> then re-run <code>EXPLAIN</code> on a selective query and an <span class="term">index scan</span> often replaces the sequential scan the default chose. <code>RESET random_page_cost;</code> to undo.` },
      ],
      changes: ['+ pages read × page weight', '~ sequential cheaper than random'],
      metrics: { cost: 120, pages: 240, rows: 0 },
      scene: { view: 'io', note: 'Pages read drive the I/O term; sequential beats random.' },
    },
    { // 2 — CPU
      chapter: 'technique', short: 'CPU cost',
      title: 'CPU cost: counting rows',
      body: [
        `On top of I/O, every operator burns CPU per row it touches: comparing a predicate, hashing a key, copying a projected column. The model multiplies estimated <span class="term">rows</span> by a per-row weight.`,
        `A hash join that probes 1.4M rows, or a filter evaluated on every scanned row, adds CPU cost proportional to those row counts.`,
      ],
      callout: { kind: 'tip', text: 'cpu_cost = rows × row_weight. Operators that touch more rows cost more CPU, independent of how many pages they read.' },
      aside: [
        { kind: 'practice', text: `PostgreSQL splits this into <code>cpu_tuple_cost&nbsp;=&nbsp;0.01</code> per row and <code>cpu_operator_cost&nbsp;=&nbsp;0.0025</code> per predicate/function call — both two orders of magnitude below <code>seq_page_cost</code>, which is why I/O usually dominates the total.` },
        { kind: 'gotcha', text: `The planner costs a function call at the cheap default <code>cpu_operator_cost</code>. A heavy PL/pgSQL or regex function is badly under-counted, so it may get evaluated far more often than ideal — mark it with <code>CREATE FUNCTION ... COST 1000</code> to tell the planner the truth.` },
      ],
      changes: ['+ rows processed × row weight'],
      metrics: { cost: 180, pages: 240, rows: 1400 },
      scene: { view: 'cpu', note: 'Each operator adds CPU cost for every row it processes.' },
    },
    { // 3 — COMBINE
      chapter: 'technique', short: 'Combine',
      title: 'Combine and roll up the tree',
      body: [
        `Each node's cost is its own I/O + CPU <b>plus the cost of its children</b>. The executor pulls rows up the tree, so cost accumulates the same way: leaves first, then joins, then the final projection.`,
        `The number attached to the <b>root</b> is the plan's total cost — the one figure the optimizer compares against every rival plan.`,
      ],
      callout: { kind: 'insight', text: 'Plan cost is recursive: cost(node) = io(node) + cpu(node) + Σ cost(children). The root holds the grand total.' },
      aside: [
        { kind: 'practice', text: `In <code>EXPLAIN</code> each node's printed cost <b>already includes</b> its children, so a leaf scan's total is folded into the join's total above it — subtract child from parent to see a node's own contribution.` },
        { kind: 'gotcha', text: `The <em>startup</em> half of the pair matters under <code>LIMIT</code>: a plan with high startup cost but cheap per-row output (already sorted) can beat a low-startup plan when only a few rows are fetched, so the planner picks differently once a <code>LIMIT</code> is added.` },
      ],
      changes: ['+ child costs roll into parents', '+ root = total plan cost'],
      metrics: { cost: 260, pages: 240, rows: 1400 },
      scene: { view: 'combine', note: 'Leaf → join → filter → project: costs sum to the root.' },
    },
    { // 4 — CARDINALITY
      chapter: 'technique', short: 'Cardinality',
      title: 'Row estimates drive everything',
      body: [
        `Both terms hinge on one guess: how many rows each operator emits — its <span class="term">cardinality</span>. Get a leaf's row estimate wrong and every node above it inherits the error.`,
        `A single under-estimate low in the tree can make a disastrous plan look cheap. This is why bad statistics are the number-one cause of a slow query: the cost model faithfully computes the wrong answer.`,
      ],
      callout: { kind: 'warn', text: 'Estimate errors compound upward. A 10× mistake at a leaf can become a 1000× mistake at the root — and the optimizer trusts it completely.' },
      aside: [
        { kind: 'practice', text: `<code>EXPLAIN (ANALYZE)</code> prints <code>rows=</code> (estimated) next to <code>actual rows=</code> on every node. The estimated/actual <b>ratio</b> is the single best diagnostic — a node off by 100× is where the plan went wrong.` },
        { kind: 'gotcha', text: `Join errors multiply, not add: if each of two join inputs is under-estimated 10×, the join output can be off ~100×, so misestimation gets <em>worse</em> the deeper the join tree. Correlated columns are a common culprit — <code>CREATE STATISTICS</code> can fix those.` },
      ],
      changes: ['~ every node depends on row estimates', '- errors compound up the tree'],
      metrics: { cost: 9000, pages: 240, rows: 1400 },
      scene: { view: 'cardinality', note: 'A bad row estimate low in the tree distorts the whole cost.' },
    },
    { // 5 — RECAP
      chapter: 'recap', short: 'Recap',
      title: 'cost = f(I/O, CPU, rows)',
      body: [
        `A cost model is a deliberately simple formula — pages weighted for I/O, rows weighted for CPU, summed up the tree — whose only job is to <b>order plans correctly</b>.`,
        `It is only as good as its row estimates, which is why the next lessons on statistics and estimation matter so much: better inputs, better plans.`,
      ],
      callout: { kind: 'insight', text: 'Durable takeaway: cost = I/O + CPU, weighted by estimated rows, rolled up to the root. Good stats in, good plans out.' },
      aside: [
        { kind: 'practice', text: `Don't guess which query to inspect: the <code>pg_stat_statements</code> extension aggregates total and mean execution time per normalized query, so you point <code>EXPLAIN</code> at the shape that actually hurts.` },
        { kind: 'gotcha', text: `Retuning the cost constants is a blunt global knob: lowering <code>random_page_cost</code> to rescue one query nudges <em>every</em> query toward index scans, some of which then thrash the buffer cache. Prefer fixing the stats or adding an index over moving the constants.` },
      ],
      metrics: { cost: 260, pages: 240, rows: 1400 },
      scene: { view: 'recap', note: 'One number per plan — only as trustworthy as its estimates.' },
    },
  ],
};
