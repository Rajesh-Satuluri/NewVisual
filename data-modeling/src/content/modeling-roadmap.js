/* content/modeling-roadmap.js — the "Modeling Roadmap" review page, as DATA.
   Same shape as every lesson: each step is { chapter, short, title, body[],
   callout, changes?, metrics, scene }. `scene` is a view-snapshot consumed by
   db/modeling-roadmap-scene.js, drawn on the evolution canvas (engine/time2d.js).

   A Mastery & Review page: the learning journey as a left→right phase track —
   Foundations → ER & Relational → Normalization → Dimensional → NoSQL & Graph →
   Evolution & Scale — each step lighting and expanding the next stage. */

export const modelingRoadmapLesson = {
  id: 'modeling-roadmap',
  title: 'Modeling Roadmap',
  group: 'Mastery & Review',
  summary: 'Trace the whole course as one left-to-right journey: six phases from first principles to evolution at scale, each lighting the next stage of the track and naming exactly what you can do once you have reached it.',
  minutes: 8,
  level: 'intermediate',
  metrics: ['phases', 'entities', 'tables'],
  legend: [],
  goals: [
    { text: 'Foundations: data vs information, entities, attributes, abstraction', step: 0 },
    { text: 'ER & Relational: entities become tables joined by keys', step: 1 },
    { text: 'Normalization: split redundancy out until each fact lives once', step: 2 },
    { text: 'Dimensional: reshape into facts and dimensions for fast reads', step: 3 },
    { text: 'NoSQL & Graph: model around access patterns and relationships', step: 4 },
    { text: 'Evolution & Scale: change the model safely over time', step: 5 },
  ],

  steps: [
    { // 0 — FOUNDATIONS
      chapter: 'setup', short: 'Foundations',
      title: 'Phase 1 — Foundations',
      body: [
        `The journey starts before any table. <span class="term">Foundations</span> is learning to see <b>entities</b> (the things worth recording), their <b>attributes</b>, and the relationships between them — and to tell raw <em>data</em> from the <em>information</em> a model is meant to serve.`,
        `This is the abstraction phase: deciding what to represent and what to ignore. Get it wrong here and no later cleverness saves you. Everything downstream — tables, normal forms, stars, documents — is a way of writing down the entities you name now.`,
      ],
      callout: { kind: 'insight', text: 'A data model is a deliberate simplification. The first skill is not SQL — it is choosing which entities and attributes actually matter for the question at hand.' },
      metrics: { phases: 1, entities: 2, tables: 1 },
      scene: { view: 'foundations', note: 'Stage 1 of 6 lit: Foundations — entities, attributes, abstraction. The rest of the track still ahead.' },
    },
    { // 1 — ER & RELATIONAL
      chapter: 'solution', short: 'Relational',
      title: 'Phase 2 — ER & Relational',
      body: [
        `Next the entities become a <span class="term">relational schema</span>. Each entity is a table of typed columns; each relationship is carried by a <b>key</b> — a primary key to identify a row, a <b>foreign key</b> to point at another. Crow's-foot cardinality (1:1, 1:N, M:N) names how many relate to how many.`,
        `This is where a sketch becomes something a database can enforce. Referential integrity, nullability and uniqueness constraints turn your ER diagram into rules the engine keeps for you — the model now has teeth.`,
      ],
      callout: { kind: 'tip', text: 'An ER diagram and a relational schema are the same picture at two altitudes. Keys are the whole trick: they are how rows in different tables find each other.' },
      metrics: { phases: 2, entities: 4, tables: 4 },
      scene: { view: 'relational', note: 'Stage 2 lit: ER & Relational — entities become tables joined by primary and foreign keys.' },
    },
    { // 2 — NORMALIZATION
      chapter: 'technique', short: 'Normalize',
      title: 'Phase 3 — Normalization',
      body: [
        `With tables in place, <span class="term">normalization</span> cleans them. Walking 1NF → 2NF → 3NF → BCNF, you split out every column that depends on something other than the whole key, until each fact is stored in <b>exactly one place</b>.`,
        `The payoff is correctness: the update, insert and delete <b>anomalies</b> that redundancy breeds simply cannot occur when a fact lives once. The cost is joins — and knowing when that cost is worth paying is what the next phases are about.`,
      ],
      callout: { kind: 'insight', text: 'Normalize for correct writes: the key, the whole key, and nothing but the key. More tables, fewer ways to be wrong.' },
      metrics: { phases: 3, entities: 5, tables: 7 },
      scene: { view: 'normalize', note: 'Stage 3 lit: Normalization — redundancy split out across more tables so each fact lives once.' },
    },
    { // 3 — DIMENSIONAL
      chapter: 'technique', short: 'Dimensional',
      title: 'Phase 4 — Dimensional',
      body: [
        `When reads dominate — analytics, dashboards, "sum this by that" — a fully normalized schema joins too much. <span class="term">Dimensional</span> modeling reshapes it: a central <b>fact</b> table of measurements at a chosen <span class="term">grain</span>, surrounded by wide <b>dimension</b> tables you slice by. A star schema.`,
        `This is deliberate denormalization. You trade the write-time purity of 3NF for read-time speed, and you manage the history that denormalization endangers with <b>slowly-changing-dimension</b> strategies. OLTP shaped for writes; OLAP shaped for reads.`,
      ],
      callout: { kind: 'tip', text: 'Dimensional is normalization run in reverse, on purpose. Facts and dimensions, chosen by grain, make the questions a warehouse must answer cheap to ask.' },
      metrics: { phases: 4, entities: 6, tables: 10 },
      scene: { view: 'dimensional', note: 'Stage 4 lit: Dimensional — a fact table and its dimensions, reshaped for fast analytical reads.' },
    },
    { // 4 — NOSQL & GRAPH
      chapter: 'technique', short: 'NoSQL',
      title: 'Phase 5 — NoSQL & Graph',
      body: [
        `Some workloads leave the relational model behind. <span class="term">NoSQL</span> stores model around the <b>access patterns</b> you know up front: documents nest related data in one record, wide-column stores key everything on a <b>partition key</b>, single-table design denormalizes toward the read.`,
        `<b>Graph</b> models go the other direction and make the relationship first-class — typed <b>edges</b> between <b>nodes</b> you traverse rather than join. The question shifts from "what is the data?" to "what will I ask of it?", and the shape follows the query.`,
      ],
      callout: { kind: 'insight', text: 'NoSQL asks the queries first. You give up ad-hoc joins and general flexibility to buy scale and predictable, pattern-shaped reads.' },
      metrics: { phases: 5, entities: 7, tables: 12 },
      scene: { view: 'nosql', note: 'Stage 5 lit: NoSQL & Graph — modeling around access patterns and first-class relationships.' },
    },
    { // 5 — EVOLUTION & SCALE / RECAP
      chapter: 'recap', short: 'Evolution',
      title: 'Phase 6 — Evolution & Scale',
      body: [
        `No model stays still. <span class="term">Evolution &amp; Scale</span> is the last phase and the one that never ends: <b>expand/contract</b> migrations change shape with zero downtime, <b>temporal</b> and bitemporal designs keep history, CDC feeds data out, and partitioning and sharding carry it past one machine.`,
        `Look back along the track and the whole roadmap is visible at once — foundations, relational, normalization, dimensional, NoSQL, evolution. You do not walk it once; you revisit stages as a system's needs change. That fluent back-and-forth across the phases is mastery.`,
      ],
      callout: { kind: 'insight', text: 'The roadmap is a loop, not a line. A mature system lives in several phases at once, and evolving safely between them is the skill the whole course was building.' },
      metrics: { phases: 6, entities: 8, tables: 14 },
      scene: { view: 'recap', note: 'All six stages lit: the full roadmap from Foundations through Evolution & Scale, walked end to end.' },
    },
  ],
};
