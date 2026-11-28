/* content/semantic-layer.js — "Semantic / Metrics Layer", as DATA. The governed
   layer between raw tables and every consumer that defines entities, dimensions and
   metrics ONCE — so "revenue" means the same thing in the BI tool, the notebook and
   the AI. Its scene lives on the graph canvas (engine/graph2d.js). */

export const semanticLayerLesson = {
  id: 'semantic-layer',
  title: 'Semantic / Metrics Layer',
  group: 'Graph & Semantic Models',
  summary: 'A semantic layer sits between raw tables and every consumer, defining entities, dimensions and metrics once, centrally. Every tool queries that shared definition instead of writing its own SQL, so a metric like revenue means the same thing everywhere.',
  minutes: 8,
  level: 'intermediate',
  metrics: ['entities', 'vertices', 'edges', 'matches'],
  legend: [],
  goals: [
    { text: 'Without a shared layer, every tool writes its own SQL for a metric', step: 0 },
    { text: 'A semantic layer sits between raw tables and the consumers', step: 1 },
    { text: 'It defines entities, dimensions and metrics once, centrally', step: 2 },
    { text: 'Every consumer pulls the same definition — one source, many readers', step: 3 },
    { text: 'Central definitions give governance, lineage and versioning', step: 4 },
    { text: 'Define the metric once so it means the same thing everywhere', step: 5 },
  ],

  steps: [
    { // 0 PROBLEM — chaos
      chapter: 'problem', short: 'Metric drift',
      title: 'Every tool invents its own "revenue"',
      body: [
        `Point three tools at the same warehouse and ask each for <code>revenue</code>. The BI dashboard writes <code>SUM(amount)</code>; the notebook writes <code>SUM(amount) WHERE status='paid'</code>; the AI agent joins in refunds. Three teams, three queries, <b>three different numbers</b> — and nobody can say which is right.`,
        `This is <span class="term">metric drift</span>, the tax of letting every consumer write its own SQL against raw tables. The definition of a business concept lives <em>nowhere</em> — it is re-implemented, slightly differently, in every tool. "Active users" means one thing in the board deck and another in the growth model.`,
      ],
      callout: { kind: 'warn', text: 'When each tool writes its own SQL, the metric is defined everywhere and agreed nowhere. "Revenue" quietly means three different things.' },
      metrics: { entities: 3, vertices: 6, edges: 6, matches: 0 },
      scene: { view: 'chaos', note: 'Three consumers each writing their own SQL against raw tables — and getting three different numbers for revenue.' },
    },
    { // 1 TECHNIQUE — the layer
      chapter: 'technique', short: 'A layer between',
      title: 'Insert a governed layer in the middle',
      body: [
        `The fix is a <span class="term">semantic layer</span> — dbt's Semantic Layer, LookML, Cube — a governed tier that sits <b>between the raw tables and every consumer</b>. Raw tables stay at the bottom; the BI tool, notebook and AI sit at the top; and nothing queries the tables directly any more. Every request goes <em>through</em> the layer.`,
        `The layer is where business meaning lives. It knows that <code>orders</code> and <code>payments</code> are physical tables, how they join, and what the business concepts built on them are. Consumers stop asking "which table and what SQL?" and start asking for a named metric.`,
      ],
      callout: { kind: 'insight', text: 'The semantic layer is a tier between storage and tools. Consumers query concepts; the layer translates them into SQL over the real tables.' },
      metrics: { entities: 3, vertices: 6, edges: 6, matches: 0 },
      scene: { view: 'layer', note: 'Raw tables at the bottom, consumers at the top, and one governed semantic layer standing between them.' },
    },
    { // 2 TECHNIQUE — definitions
      chapter: 'technique', short: 'Define once',
      title: 'Entities, dimensions and metrics',
      body: [
        `Inside the layer you define three things, <b>once</b>. <span class="term">Entities</span> map a business object to a table (<code>Customer → users</code>). <span class="term">Dimensions</span> are the attributes you slice by (<code>region</code>, <code>plan</code>, <code>month</code>). <span class="term">Metrics</span> are the measures: <code>revenue = SUM(amount) WHERE status='paid'</code>, <code>active_users = COUNT(DISTINCT user_id)</code>.`,
        `The metric definition also encodes the <b>join paths</b> — how to get from <code>orders</code> to <code>customers</code> to <code>region</code> — so a consumer can ask for "revenue by region" without knowing the physical schema. The business logic is written down <em>in one place</em>, in a declarative model, not scattered across a hundred SQL files.`,
      ],
      callout: { kind: 'tip', text: 'Entity = object↦table. Dimension = a slice-by attribute. Metric = a named formula. All defined centrally, with their join paths.' },
      metrics: { entities: 3, vertices: 4, edges: 4, matches: 0 },
      scene: { view: 'definitions', note: 'The layer defines entities, dimensions and metrics — revenue = SUM(amount) WHERE status=paid — once and declaratively.' },
    },
    { // 3 SOLUTION — consumers
      chapter: 'solution', short: 'One definition',
      title: 'One definition, many consumers',
      body: [
        `Now every consumer pulls the <b>same definition</b>. The BI dashboard, the notebook and the AI agent all ask the layer for <code>revenue</code>, and all three get the identical formula compiled to SQL against the identical tables. One source of truth fans out to many readers; the number is the same in the board deck, the Jupyter cell and the chatbot answer.`,
        `This is the structural win: meaning is <b>defined once and consumed everywhere</b>. Add a new tool and it inherits every metric for free. Fix a metric and the fix reaches every consumer at once — because they were never holding their own copy of the logic to begin with.`,
      ],
      callout: { kind: 'insight', text: 'Define once, consume everywhere. Every tool reads the same metric, so a dashboard, a notebook and an AI agree by construction.' },
      metrics: { entities: 3, vertices: 6, edges: 6, matches: 3 },
      scene: { view: 'consumers', note: 'BI, notebook and AI all pull the identical revenue definition from the layer — three consumers, one source of truth.' },
    },
    { // 4 TRADEOFF/TECHNIQUE — governance
      chapter: 'tradeoff', short: 'Governance',
      title: 'Governance, lineage and versioning',
      body: [
        `Because the definitions live in one declarative model, they become <b>governable</b>. The metric is version-controlled and reviewed like code; you can trace its <span class="term">lineage</span> down to the exact columns it reads, see which dashboards depend on it, and change it deliberately with a pull request instead of discovering a silent drift in a meeting.`,
        `The cost is real: the layer is infrastructure to build, model and keep in sync with the warehouse, and a badly-modelled layer centralises <em>wrong</em> definitions just as efficiently as right ones. The trade is worth it exactly when many consumers must agree on the same numbers — which, as the AI tier multiplies query-writers, is almost everywhere now.`,
      ],
      callout: { kind: 'warn', text: 'A semantic layer is governed infrastructure: versioned, lineage-traced, reviewable. It centralises the right definitions — and the wrong ones, so model it with care.' },
      metrics: { entities: 3, vertices: 6, edges: 6, matches: 3 },
      scene: { view: 'governance', note: 'One governed definition — versioned, lineage-traced, reviewed — feeding every consumer from a single trusted source.' },
    },
    { // 5 RECAP
      chapter: 'recap', short: 'Define it once',
      title: 'One definition between data and decisions',
      body: [
        `Raw tables hold the facts; a <b>semantic layer</b> holds their <em>meaning</em>. It maps entities to tables, names the dimensions you slice by, and defines each metric as a single declarative formula with its join paths — then every BI tool, notebook and AI queries that layer instead of the tables, so "revenue" and "active users" mean one thing across the whole organisation.`,
        `It kills metric drift by construction and makes meaning governable: versioned, lineage-traced, fixed in one place. The next step up is the knowledge graph, which does for <em>relationships</em> what the semantic layer does for <em>metrics</em> — a shared, queryable model of what everything means.`,
      ],
      callout: { kind: 'tip', text: 'Define entities, dimensions and metrics once in a governed layer; let every consumer read them. One source of truth, many agreeing readers.' },
      metrics: { entities: 3, vertices: 6, edges: 6, matches: 3 },
      scene: { view: 'recap', note: 'The semantic layer: raw tables below, governed definitions in the middle, agreeing consumers above.' },
    },
  ],
};
