/* content/concept-map.js — the "Course Concept Map" review page, as DATA.
   Same shape as every lesson: each step is { chapter, short, title, body[],
   callout, changes?, metrics, scene }. `scene` is a view-snapshot consumed by
   db/concept-map-scene.js, drawn on the graph canvas (engine/graph2d.js).

   A Mastery & Review page: the WHOLE course laid out as one concept graph —
   five clusters (Relational, Normalization, Dimensional, NoSQL/Graph,
   Evolution/Scale) built out cluster by cluster, then wired into one web. */

export const conceptMapLesson = {
  id: 'concept-map',
  title: 'Course Concept Map',
  group: 'Mastery & Review',
  summary: 'Step back and see the whole course as one connected graph: five big clusters of ideas, each with its own children, wired together by the relationships that tie relational, dimensional, NoSQL and evolution thinking into a single map.',
  minutes: 8,
  level: 'intermediate',
  metrics: ['vertices', 'edges', 'classes', 'depth'],
  legend: [],
  goals: [
    { text: 'The course is five clusters around one idea: model the data', step: 0 },
    { text: 'Relational & normalization: entities, keys, and the normal forms', step: 1 },
    { text: 'Dimensional: facts, dimensions, grain, and slowly-changing history', step: 2 },
    { text: 'NoSQL & graph: documents, access patterns, nodes and edges', step: 3 },
    { text: 'Cross-links tie it together: normalize ↔ denormalize, OLTP ↔ OLAP', step: 4 },
    { text: 'One web — read any idea by the relationships that reach it', step: 5 },
  ],

  steps: [
    { // 0 — SETUP: the five hubs around the center
      chapter: 'setup', short: 'Five clusters',
      title: 'The whole course, one graph',
      body: [
        `Every topic in this course answers one question — <b>how should this data be shaped?</b> Put that question in the middle and the course falls into <b>five clusters</b> around it: <span class="term">Relational</span>, <span class="term">Normalization</span>, <span class="term">Dimensional</span>, <span class="term">NoSQL &amp; Graph</span>, and <span class="term">Evolution &amp; Scale</span>.`,
        `None of them stands alone. Normalization is a discipline <em>on</em> the relational model; dimensional modeling is what you reach for when relational reads get slow; NoSQL trades joins for access patterns; evolution is how any of these shapes changes over time. We will grow each cluster, then draw the edges that connect them.`,
      ],
      callout: { kind: 'insight', text: 'A concept map is not a list — it is a graph. The value is in the edges: which idea leads to which, and why you would ever cross from one cluster to the next.' },
      metrics: { vertices: 6, edges: 5, classes: 5, depth: 1 },
      scene: { view: 'center', note: 'One central question with five cluster hubs around it: relational, normalization, dimensional, NoSQL/graph, evolution/scale.' },
    },
    { // 1 — RELATIONAL + NORMALIZATION
      chapter: 'solution', short: 'Relational',
      title: 'Relational & normalization',
      body: [
        `The <span class="term">Relational</span> cluster is the foundation: <b>entities</b> become tables, attributes become typed columns, and <b>keys</b> — primary and foreign — are how rows find each other. An ER diagram with crow's-foot cardinality is just this cluster drawn out.`,
        `<span class="term">Normalization</span> hangs directly off it. The <b>normal forms</b> (1NF → 2NF → 3NF → BCNF) each remove one kind of duplication, killing the update, insert and delete <b>anomalies</b> that redundancy breeds. Key, whole key, nothing but the key — that is this cluster in one line.`,
      ],
      callout: { kind: 'tip', text: 'Relational gives you the pieces — tables, keys, relationships. Normalization gives you the discipline — one fact, one place. They are two halves of one idea.' },
      metrics: { vertices: 11, edges: 11, classes: 5, depth: 2 },
      scene: { view: 'relational', note: 'The relational and normalization clusters expanded: entities, keys, ER model; normal forms, anomalies, dependencies.' },
    },
    { // 2 — DIMENSIONAL
      chapter: 'technique', short: 'Dimensional',
      title: 'Dimensional modeling',
      body: [
        `The <span class="term">Dimensional</span> cluster is what you build when the question turns from "record this" to "analyze this". A <b>fact</b> table holds the measurements at a chosen <span class="term">grain</span>; <b>dimension</b> tables hold the descriptive context you slice by — a star schema.`,
        `Its hardest child is <b>slowly-changing dimensions</b>: when a dimension attribute changes, do you overwrite it (Type 1), keep a dated version (Type 2), or stash one prior value (Type 3)? That choice decides whether a past fact keeps the truth it was booked under.`,
      ],
      callout: { kind: 'insight', text: 'Dimensional modeling is deliberate denormalization for reads. Facts, dimensions, grain and SCD type are the four words that describe almost any warehouse table.' },
      metrics: { vertices: 15, edges: 16, classes: 5, depth: 2 },
      scene: { view: 'dimensional', note: 'The dimensional cluster: fact and dimension nodes, grain and SCD children, joined by labelled edges.' },
    },
    { // 3 — NOSQL / GRAPH
      chapter: 'technique', short: 'NoSQL',
      title: 'NoSQL & graph',
      body: [
        `The <span class="term">NoSQL &amp; Graph</span> cluster drops the relational promise of joins in exchange for scale and shape. <b>Document</b> stores nest related data in one record; key-value and wide-column stores model around a <span class="term">partition key</span> and the <b>access patterns</b> you know up front — single-table design, not third normal form.`,
        `<b>Graph</b> models go the other way: relationships become first-class, typed <b>edges</b> between <b>nodes</b> that you <em>traverse</em> rather than join. Same data, a different center of gravity — here the relationship is the thing you store, not a foreign key you reconstruct.`,
      ],
      callout: { kind: 'tip', text: 'NoSQL asks "what queries will I run?" before "what is the data?". You denormalize toward the read, and the access pattern — not the entity — drives the shape.' },
      metrics: { vertices: 19, edges: 21, classes: 5, depth: 2 },
      scene: { view: 'nosql', note: 'The NoSQL/graph cluster: document and access-pattern nodes plus nodes/edges/traversal children.' },
    },
    { // 4 — LINKS (cross-cluster)
      chapter: 'technique', short: 'Cross-links',
      title: 'The links between clusters',
      body: [
        `The clusters are not islands — the richest edges run <em>between</em> them. <b>Normalize ↔ denormalize</b> ties the relational and dimensional worlds: you normalize for correct writes, then deliberately denormalize for fast reads. <b>OLTP ↔ OLAP</b> is the same tension named by workload.`,
        `<span class="term">Evolution &amp; Scale</span> sits across all of them: expand/contract migrations, temporal and bitemporal history, CDC and partitioning apply whether the model is relational, dimensional or document. Draw these cross-links and the five clusters become one connected web.`,
      ],
      callout: { kind: 'insight', text: 'The exam question is rarely "which model?" — it is "which trade-off, for which workload?". The cross-links are where that judgement lives.' },
      metrics: { vertices: 21, edges: 28, classes: 5, depth: 3 },
      scene: { view: 'links', note: 'The full web with cross-cluster edges: normalize↔denormalize, OLTP↔OLAP, and evolution spanning every cluster.' },
    },
    { // 5 — RECAP
      chapter: 'recap', short: 'One web',
      title: 'Read the map any way',
      body: [
        `That is the course in one picture: five clusters, their children, and the edges that connect them. Read it outward from the center — <em>what shape, for what question?</em> — or inward from any idea by the relationships that reach it.`,
        `A good modeler carries this map, not a checklist. Faced with a new problem you do not recall a rule; you place the problem on the graph, follow the edges to the trade-off it raises, and pick the shape that workload deserves. Everything after this is practice on that map.`,
      ],
      callout: { kind: 'insight', text: 'One connected web: relational and normalization for correct writes, dimensional and NoSQL for fast reads, evolution across them all. Model by the edges, not the rules.' },
      metrics: { vertices: 21, edges: 30, classes: 5, depth: 3 },
      scene: { view: 'recap', note: 'The complete concept map — five clusters wired into one web, read from the center outward.' },
    },
  ],
};
