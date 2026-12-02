/* content/modeling-glossary.js — the "Data Modeling Glossary" review lesson, as
   DATA. Same shape as content/scd-lab.js: each step is { chapter, short, title,
   body[], callout, changes?, metrics, scene }. `scene` is a view-snapshot
   consumed by db/modeling-glossary-scene.js.

   A Mastery & Review reference page: the course vocabulary in six grouped steps —
   relational core, keys & integrity, normalization, dimensional, NoSQL/graph and
   evolution. A pure reference, so `metrics` is [] at the lesson level and every
   step carries `metrics: {}` — the HUD shows no stat tiles. */

export const modelingGlossaryLesson = {
  id: 'modeling-glossary',
  title: 'Data Modeling Glossary',
  group: 'Mastery & Review',
  summary: 'The vocabulary of the whole course, grouped for recall — relational core, keys and integrity, normalization, dimensional, NoSQL and graph, and evolution. Each step is one themed group of term-to-definition rows, kept to a short line each.',
  minutes: 8,
  level: 'intermediate',
  metrics: [],
  legend: [],
  goals: [
    { text: 'Relational core: entity, attribute, tuple, relation, key', step: 0 },
    { text: 'Keys & integrity: PK, FK, surrogate, natural, referential integrity', step: 1 },
    { text: 'Normalization: dependency, partial/transitive, anomaly, normal form', step: 2 },
    { text: 'Dimensional: fact, dimension, grain, conformed, SCD', step: 3 },
    { text: 'NoSQL / graph: document, partition key, item collection, node, edge', step: 4 },
    { text: 'Evolution: migration, expand/contract, temporal, bitemporal, CDC', step: 5 },
  ],

  steps: [
    { // 0 — RELATIONAL CORE
      chapter: 'setup', short: 'Relational',
      title: 'Relational core',
      body: [
        `The relational model has a precise vocabulary. An <span class="term">entity</span> is a thing you model (a customer, an order); an <span class="term">attribute</span> is a property of it (a name, a date). A <span class="term">relation</span> is a table — a set of rows over a fixed set of typed columns; a <span class="term">tuple</span> is one row of that relation.`,
        `A <span class="term">key</span> is a set of attributes that uniquely identifies a tuple. These five words underpin everything else: normalization reasons about attributes and keys, dimensional modelling about entities and relationships, and even NoSQL borrows the same nouns before it rearranges them.`,
      ],
      callout: { kind: 'insight', text: 'Entity, attribute, relation, tuple, key. A table is a relation, a row is a tuple — the formal names behind the everyday ones.' },
      changes: ['entity — a thing modelled (customer, order)', 'attribute — a property of an entity', 'relation = table · tuple = row · key = unique identifier'],
      metrics: {},
      scene: { view: 'relational', note: 'Relational core group: entity, attribute, relation, tuple, key as term rows.' },
    },
    { // 1 — KEYS & INTEGRITY
      chapter: 'technique', short: 'Keys',
      title: 'Keys & integrity',
      body: [
        `A <span class="term">primary key</span> (PK) is the chosen unique identifier of a row; a <span class="term">foreign key</span> (FK) is a column that references a PK in another table, encoding a relationship. A <span class="term">surrogate key</span> is a meaningless minted value (an auto-id); a <span class="term">natural key</span> is a real-world identifier (an email, an ISBN).`,
        `<span class="term">Referential integrity</span> is the guarantee that every foreign key points at a row that actually exists — the database refuses an orphan. Together these terms describe <em>identity</em> (who a row is) and <em>linkage</em> (how rows connect), which is most of what a schema encodes.`,
      ],
      callout: { kind: 'tip', text: 'PK names a row, FK links to one, referential integrity promises the link is never dangling. Surrogate vs natural is just how the PK is sourced.' },
      changes: ['PK — the chosen unique identifier of a row', 'FK — references a PK elsewhere (a relationship)', 'referential integrity — every FK points at a real row'],
      metrics: {},
      scene: { view: 'keys', note: 'Keys & integrity group: PK, FK, surrogate, natural, referential integrity.' },
    },
    { // 2 — NORMALIZATION
      chapter: 'technique', short: 'Normalization',
      title: 'Normalization vocabulary',
      body: [
        `A <span class="term">functional dependency</span> is "X determines Y" — given a value of X, Y is fixed. A <span class="term">partial dependency</span> is a non-key column depending on only part of a composite key; a <span class="term">transitive dependency</span> is a non-key column depending on another non-key column. Normalization is the business of removing both.`,
        `An <span class="term">anomaly</span> is what redundancy causes — an update, insert or delete that leaves the data inconsistent. A <span class="term">normal form</span> (1NF, 2NF, 3NF, BCNF) is a rung that forbids one class of dependency, and so removes one class of anomaly.`,
      ],
      callout: { kind: 'insight', text: 'Functional dependency is the atom; partial and transitive are the two bad kinds; anomalies are the symptom; normal forms are the cure.' },
      changes: ['functional dependency — X determines Y', 'partial / transitive dependency — the two to remove', 'anomaly — update/insert/delete inconsistency · normal form — a rung'],
      metrics: {},
      scene: { view: 'normalization', note: 'Normalization group: functional / partial / transitive dependency, anomaly, normal form.' },
    },
    { // 3 — DIMENSIONAL
      chapter: 'technique', short: 'Dimensional',
      title: 'Dimensional vocabulary',
      body: [
        `A <span class="term">fact</span> is a row of measurements about a business event; a <span class="term">dimension</span> is the descriptive context you slice facts by. The <span class="term">grain</span> is what exactly one fact row represents — the first and most important declaration in a star schema.`,
        `A <span class="term">conformed</span> dimension is one shared, identical definition reused across many facts and marts (so reports agree). A <span class="term">slowly-changing dimension</span> (SCD) is a dimension whose attributes change over time, handled by a Type 1 / 2 / 3 strategy that decides how much history to keep.`,
      ],
      callout: { kind: 'tip', text: 'Fact = measures, dimension = context, grain = one row\'s meaning, conformed = one shared definition, SCD = how a dimension remembers change.' },
      changes: ['fact — measured event · dimension — context to slice by', 'grain — what one fact row means', 'conformed — one shared definition · SCD — dimension that changes over time'],
      metrics: {},
      scene: { view: 'dimensional', note: 'Dimensional group: fact, dimension, grain, conformed, SCD.' },
    },
    { // 4 — NOSQL / GRAPH
      chapter: 'technique', short: 'NoSQL',
      title: 'NoSQL & graph vocabulary',
      body: [
        `A <span class="term">document</span> is a self-contained nested record (JSON) that embeds what is read together. A <span class="term">partition key</span> chooses which physical partition an item lives on; an <span class="term">item collection</span> is the set of items sharing a partition key, fetched together in one query — the heart of single-table design.`,
        `Graph models use different nouns: a <span class="term">node</span> (a vertex) is an entity, an <span class="term">edge</span> is a relationship between two nodes, and a <span class="term">triple</span> is the subject–predicate–object unit of an RDF graph. Where relational stores relationships as foreign keys, a graph stores them as first-class edges.`,
      ],
      callout: { kind: 'insight', text: 'Document and partition key belong to aggregate stores; node, edge and triple to graphs. Both trade joins for a shape matched to the query.' },
      changes: ['document — nested self-contained record', 'partition key — placement · item collection — items sharing it', 'node — entity · edge — relationship · triple — subject/predicate/object'],
      metrics: {},
      scene: { view: 'nosql', note: 'NoSQL/graph group: document, partition key, item collection, node, edge, triple.' },
    },
    { // 5 — EVOLUTION (recap fallback)
      chapter: 'recap', short: 'Evolution',
      title: 'Evolution & scale vocabulary',
      body: [
        `A <span class="term">migration</span> is a versioned change to a schema; <span class="term">expand/contract</span> is the safe pattern for one — add the new shape, backfill and dual-write, then remove the old — so no deploy ever breaks a running app. These words describe how a schema changes <em>without downtime</em>.`,
        `<span class="term">Temporal</span> data tracks when a fact was true in the world (valid time); <span class="term">bitemporal</span> tracks that <em>and</em> when the database recorded it (transaction time). <span class="term">CDC</span> (change data capture) streams every row change out of a source so downstream systems stay in sync. Together they are the vocabulary of data that moves and remembers.`,
      ],
      callout: { kind: 'insight', text: 'Migration + expand/contract = change without downtime. Temporal and bitemporal = remembering time. CDC = propagating change downstream.' },
      changes: ['migration — versioned schema change', 'expand/contract — add, backfill, dual-write, remove', 'temporal / bitemporal — valid vs transaction time · CDC — stream row changes'],
      metrics: {},
      scene: { view: 'evolution', note: 'Evolution group: migration, expand/contract, temporal, bitemporal, CDC.' },
    },
  ],
};
