/* content/modeling-cheat-sheet.js — the "Data Modeling Cheat Sheet" review
   lesson, as DATA. Same shape as content/scd-lab.js: each step is
   { chapter, short, title, body[], callout, changes?, metrics, scene }. `scene`
   is a view-snapshot consumed by db/modeling-cheat-sheet-scene.js.

   A Mastery & Review reference page: six themed one-glance cards — keys,
   normalization, relationships, dimensional, NoSQL and a pick-the-model decision.
   This is a pure reference, so `metrics` is [] at the lesson level and every step
   carries `metrics: {}` — the HUD shows no stat tiles. */

export const modelingCheatSheetLesson = {
  id: 'modeling-cheat-sheet',
  title: 'Data Modeling Cheat Sheet',
  group: 'Mastery & Review',
  summary: 'The whole course on six reference cards — keys, normalization, relationships, dimensional modeling, NoSQL, and a decision for picking the model. One dense card per step, built for a glance back rather than a first read.',
  minutes: 8,
  level: 'intermediate',
  metrics: [],
  legend: [],
  goals: [
    { text: 'Keys: natural vs surrogate vs composite, and when to reach for each', step: 0 },
    { text: 'Normalization: the 1NF → BCNF rungs as one-liners', step: 1 },
    { text: 'Relationships: 1:1 / 1:N / M:N and how crow\'s feet read them', step: 2 },
    { text: 'Dimensional: fact, dimension, grain and the SCD types', step: 3 },
    { text: 'NoSQL: access-pattern-first and single-table design', step: 4 },
    { text: 'Pick the model: OLTP vs OLAP, normalize vs denormalize', step: 5 },
  ],

  steps: [
    { // 0 — KEYS
      chapter: 'setup', short: 'Keys',
      title: 'Keys at a glance',
      body: [
        `A <span class="term">key</span> uniquely identifies a row. A <b>natural key</b> is a real-world identifier (an email, an ISBN); a <b>surrogate key</b> is a meaningless value the database mints (an auto-increment or UUID); a <b>composite key</b> is two or more columns that are unique only together, like <code>(order_id, product_id)</code>.`,
        `Rule of thumb: <b>surrogate</b> keys for stability (natural identifiers change and leak business meaning), <b>natural</b> keys as a <em>unique constraint</em> to keep real-world uniqueness enforced, and <b>composite</b> keys where a row only exists as the pairing of two others — the classic junction-table key.`,
      ],
      callout: { kind: 'tip', text: 'Surrogate for the primary key, natural as a unique constraint beside it. You get a stable join target and real-world uniqueness both.' },
      changes: ['natural — real-world id (email, ISBN); can change', 'surrogate — minted, stable, meaningless (auto-id, UUID)', 'composite — unique only together (order_id, product_id)'],
      metrics: {},
      scene: { view: 'keys', note: 'Keys card: natural vs surrogate vs composite, with when-to-use one-liners.' },
    },
    { // 1 — NORMALIZATION
      chapter: 'technique', short: 'Normalization',
      title: 'Normal forms in one line each',
      body: [
        `The <span class="term">normal forms</span> are a ladder, each removing one kind of duplication. <b>1NF</b>: atomic cells, no repeating groups, a key per row. <b>2NF</b>: no non-key column depends on only <em>part</em> of a composite key. <b>3NF</b>: no non-key column depends on another non-key column (no transitive dependencies).`,
        `<b>BCNF</b> tightens 3NF: every determinant must be a candidate key. The mnemonic for 3NF is the fast recall: each non-key attribute depends on <b>the key, the whole key, and nothing but the key</b> — 1NF gives the key, 2NF the whole key, 3NF nothing but the key.`,
      ],
      callout: { kind: 'insight', text: 'The key, the whole key, and nothing but the key. Normalize for correctness; denormalize, deliberately, only when read speed demands it.' },
      changes: ['1NF — atomic cells, no repeating groups, a key', '2NF — no partial dependency on a composite key', '3NF — no transitive dependency · BCNF — every determinant a key'],
      metrics: {},
      scene: { view: 'normalize', note: 'Normalization card: 1NF → 2NF → 3NF → BCNF as a one-line rung stack.' },
    },
    { // 2 — RELATIONSHIPS
      chapter: 'technique', short: 'Relationships',
      title: 'Cardinality and crow\'s feet',
      body: [
        `Three relationship shapes cover almost everything. <b>1:1</b> — each row on each side matches at most one on the other (often a table split for optional or sensitive columns). <b>1:N</b> — one parent, many children; the child carries a <span class="term">foreign key</span> to the parent. <b>M:N</b> — many-to-many, which a relational schema cannot store directly.`,
        `An <b>M:N</b> is resolved with a <span class="term">junction table</span> holding a foreign key to each side (its composite key). In <span class="term">crow's-foot</span> notation, a single bar reads "one", the splayed foot reads "many", and a circle reads "optional (zero)" — so a bar-to-foot line is a 1:N.`,
      ],
      callout: { kind: 'tip', text: 'Every M:N is really two 1:N relationships through a junction table. If a pairing has its own attributes (a quantity, a role), that is where they live.' },
      changes: ['1:1 — split table; FK + unique on the child', '1:N — child holds the FK to the parent', 'M:N — junction table with a FK to each side'],
      metrics: {},
      scene: { view: 'relationships', note: 'Relationships card: 1:1 / 1:N / M:N with crow\'s-foot connectors and the junction fix.' },
    },
    { // 3 — DIMENSIONAL
      chapter: 'technique', short: 'Dimensional',
      title: 'Facts, dimensions, grain, SCD',
      body: [
        `A <span class="term">fact</span> table records measurements of a business process — typically one row per event, holding numeric <b>measures</b> and foreign keys out to dimensions. A <span class="term">dimension</span> holds the descriptive context you slice by (customer, date, product). The <span class="term">grain</span> is the single most important choice: exactly what one fact row means.`,
        `When a dimension attribute changes, the <span class="term">SCD</span> type decides what happens to history. <b>Type 1</b> overwrites in place (history lost). <b>Type 2</b> adds a new dated version with a surrogate key (full history). <b>Type 3</b> keeps one prior value in a column (a single lookback).`,
      ],
      callout: { kind: 'insight', text: 'Declare the grain first — "one row per order line" — before any measure or dimension. Everything downstream depends on getting that one sentence right.' },
      changes: ['fact — measures + FKs, one row per event', 'dimension — descriptive context to slice by', 'SCD: 1 overwrite · 2 new version · 3 prior-value column'],
      metrics: {},
      scene: { view: 'dimensional', note: 'Dimensional card: fact/dim/grain plus the three SCD types as chips.' },
    },
    { // 4 — NOSQL
      chapter: 'technique', short: 'NoSQL',
      title: 'Access-pattern-first design',
      body: [
        `NoSQL inverts the relational order. Instead of modelling entities and joining later, you list the <span class="term">access patterns</span> first — the exact queries the app will run — and design the data so each one is a single, cheap lookup. There are no server-side joins to lean on at scale, so the shape of the data <em>is</em> the shape of the queries.`,
        `In a document store you <b>embed</b> what you read together and <b>reference</b> what you read apart. In a key-value / document store like DynamoDB, <span class="term">single-table design</span> packs several entity types into one table, chosen by a <b>partition key</b> and sorted by a <b>sort key</b>, so related items form one contiguous <em>item collection</em> fetched in a single query.`,
      ],
      callout: { kind: 'warn', text: 'If you cannot list your access patterns, you cannot model for NoSQL. The queries come first; the schema is their shadow, not the other way round.' },
      changes: ['access patterns first — model the queries, not the entities', 'embed what you read together; reference what you read apart', 'single-table — partition key + sort key = one item collection'],
      metrics: {},
      scene: { view: 'nosql', note: 'NoSQL card: access-pattern-first, embed vs reference, single-table partition/sort keys.' },
    },
    { // 5 — RECAP / PICK
      chapter: 'recap', short: 'Pick',
      title: 'Pick the model',
      body: [
        `The last card is the decision that frames all the others: what is this data <em>for</em>? <b>OLTP</b> — transactional systems running the business — want normalized, write-safe schemas with integrity enforced by keys. <b>OLAP</b> — analytical systems reporting on it — want denormalized, read-fast shapes like star schemas.`,
        `So: <b>normalize</b> for correctness in the system of record, and <b>denormalize deliberately</b> — a star, an embedded document, a materialized view — where reads dominate and the join cost bites. The model is never "right" in the abstract; it is right <em>for a workload</em>. Name the workload, and the rest of this cheat sheet tells you how.`,
      ],
      callout: { kind: 'insight', text: 'OLTP normalizes for safe writes; OLAP denormalizes for fast reads. Pick the shape by the workload, then let the other cards fill in the details.' },
      changes: ['OLTP — normalized, integrity-first, write-safe', 'OLAP — denormalized, read-fast (star, document, view)', 'normalize for correctness; denormalize on purpose for reads'],
      metrics: {},
      scene: { view: 'recap', note: 'Pick-the-model card: OLTP vs OLAP, normalize vs denormalize as the framing decision.' },
    },
  ],
};
