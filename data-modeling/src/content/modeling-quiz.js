/* content/modeling-quiz.js — the "Modeling Quiz" lesson, as DATA.
   Same shape as content/normalization-lab.js: each step is { chapter, short,
   title, body[], callout, changes?, metrics, scene }. `scene` is a view-snapshot
   consumed by db/modeling-quiz-scene.js.

   A Mastery & Review page: six self-check questions, one per step, spanning the
   whole course — normalization, keys, dimensional grain, SCD type, NoSQL access
   pattern, and schema evolution. Each step poses a question, shows three options,
   and lights the correct one green with a one-line why. No stat tiles. */

export const modelingQuizLesson = {
  id: 'modeling-quiz',
  title: 'Modeling Quiz',
  group: 'Mastery & Review',
  summary: 'Six quick self-checks spanning the whole course — normalization, keys, dimensional grain, slowly-changing dimensions, NoSQL access patterns, and schema evolution. Read the question, pick A/B/C, then see the answer lit green with the reason.',
  minutes: 8,
  level: 'intermediate',
  metrics: [],
  legend: [],
  goals: [
    { text: 'Name the dependency that 3NF removes — and why', step: 0 },
    { text: 'Choose a surrogate key over a natural key for the right reason', step: 1 },
    { text: 'Read the grain of a fact table from one row', step: 2 },
    { text: 'Pick the SCD type that preserves history for a report', step: 3 },
    { text: 'Design a NoSQL table from the access pattern, not the entities', step: 4 },
    { text: 'Evolve a schema without breaking live readers', step: 5 },
  ],

  steps: [
    { // 0 — normalization
      chapter: 'setup', short: 'Q1 · 3NF',
      title: 'Q1 — Which dependency does 3NF remove?',
      body: [
        `<b>Question.</b> A wide <code>orders</code> table stores <code>customer_email</code> on every row, and the email depends on <code>customer_id</code> — itself a non-key column. Which normal form is violated, and by what kind of dependency? <b>A)</b> 2NF, partial dependency. <b>B)</b> 3NF, transitive dependency. <b>C)</b> 1NF, repeating group.`,
        `The chain is <code>order_id → customer_id → customer_email</code>: a non-key column depends on another non-key column. That is a <span class="term">transitive dependency</span>, and removing it is exactly what <span class="term">third normal form</span> demands — lift the customer facts into their own table and reference them by key.`,
      ],
      callout: { kind: 'insight', text: 'Answer B. A partial dependency (2NF) is on part of a composite key; a transitive dependency (3NF) is on another non-key column. Email depends on customer_id, so this is 3NF.' },
      metrics: {},
      scene: { view: 'q1', note: 'Q1 — a non-key depends on another non-key: a transitive dependency, removed by 3NF.' },
    },
    { // 1 — keys
      chapter: 'technique', short: 'Q2 · keys',
      title: 'Q2 — Why pick a surrogate key?',
      body: [
        `<b>Question.</b> A customer dimension could be keyed by the business <code>email</code> (natural) or by a warehouse-minted <code>customer_sk</code> (surrogate). Why does a warehouse usually choose the surrogate? <b>A)</b> It is shorter to type. <b>B)</b> It is stable and lets one business key have many dated versions. <b>C)</b> It enforces uniqueness the natural key cannot.`,
        `A <span class="term">surrogate key</span> is owned by the warehouse, so it never changes when the business value does — and because it is per <em>row</em>, one business key can own several dated versions (the whole basis of a Type 2 SCD). A natural key would collapse those versions into one.`,
      ],
      callout: { kind: 'insight', text: 'Answer B. Surrogates are chosen for stability and versioning, not brevity. A unique natural key is already unique — the surrogate buys independence from business change.' },
      metrics: {},
      scene: { view: 'q2', note: 'Q2 — the surrogate key is stable and lets one business key carry many dated versions.' },
    },
    { // 2 — dimensional grain
      chapter: 'technique', short: 'Q3 · grain',
      title: 'Q3 — What is the grain here?',
      body: [
        `<b>Question.</b> A <code>fact_sales</code> row holds <code>order_id</code>, <code>product_id</code>, <code>qty</code>, and <code>line_amount</code>. What is the <span class="term">grain</span> of this fact table? <b>A)</b> One row per order. <b>B)</b> One row per product. <b>C)</b> One row per order line (order × product).`,
        `The grain is the single most important decision in a star schema: it is <em>what one row means</em>. Because each row carries both <code>order_id</code> and <code>product_id</code> plus a per-line <code>qty</code>, one row is one <b>order line</b> — an order of three products makes three rows, and every measure must be true at that level.`,
      ],
      callout: { kind: 'insight', text: 'Answer C. Grain = what one row represents. Both order_id and product_id present with a line quantity means the grain is one order line, finer than one row per order.' },
      metrics: {},
      scene: { view: 'q3', note: 'Q3 — both order and product keys plus a line quantity: the grain is one order line.' },
    },
    { // 3 — SCD type
      chapter: 'technique', short: 'Q4 · SCD',
      title: 'Q4 — Which SCD type keeps history?',
      body: [
        `<b>Question.</b> A customer moves from the East region to the West, and last year's sales must still report under East. Which <span class="term">slowly-changing-dimension</span> strategy do you use? <b>A)</b> Type 1 — overwrite the region in place. <b>B)</b> Type 2 — close the old row and insert a new dated version. <b>C)</b> Type 3 — add a <code>prior_region</code> column.`,
        `Only <span class="term">Type 2</span> lets a past fact keep the value it was booked under: the old row is closed, a new row with a fresh surrogate key is inserted, and the 2023 sale still points at the East version forever. Type 1 rewrites the past; Type 3 keeps just one prior value and cannot answer "as of any date".`,
      ],
      callout: { kind: 'insight', text: 'Answer B. Type 2 versions by INSERT, so no past fact ever moves. Type 1 overwrites and re-attributes history; Type 3 stores one lookback, not a per-date reconstruction.' },
      metrics: {},
      scene: { view: 'q4', note: 'Q4 — Type 2 versions the row so the 2023 fact keeps the East it was sold under.' },
    },
    { // 4 — NoSQL access pattern
      chapter: 'technique', short: 'Q5 · NoSQL',
      title: 'Q5 — How do you model in NoSQL?',
      body: [
        `<b>Question.</b> You are designing a single-table DynamoDB model for "get an order and all its items in one query". What drives the table design? <b>A)</b> The entities and their third-normal-form shape. <b>B)</b> The access patterns — the exact queries the app will run. <b>C)</b> Alphabetical ordering of attributes.`,
        `Relational design starts from entities and normalizes; <span class="term">NoSQL</span> inverts this — you start from the <span class="term">access patterns</span> and shape the keys so each query is one lookup. An order and its items share a partition key so they form one <em>item collection</em>, read in a single request. Modeling the entities first would scatter them.`,
      ],
      callout: { kind: 'insight', text: 'Answer B. NoSQL is access-pattern-first: the queries come before the schema. Normalized entities optimise writes and joins — the opposite of a single-table read model.' },
      metrics: {},
      scene: { view: 'q5', note: 'Q5 — NoSQL is access-pattern-first: shape keys so each known query is one lookup.' },
    },
    { // 5 — evolution / recap
      chapter: 'recap', short: 'Q6 · evolve',
      title: 'Q6 — How do you add a NOT NULL column safely?',
      body: [
        `<b>Question.</b> A live service needs a new <code>status</code> column that must end up <code>NOT NULL</code>, and each existing row's value must be derived from other data — no constant default is correct. Readers and writers are deployed continuously. What is the safe sequence? <b>A)</b> Add the column <code>NOT NULL</code> in one migration. <b>B)</b> Expand: add it nullable, deploy code that writes it, backfill existing rows, then contract to <code>NOT NULL</code>. <b>C)</b> Drop and recreate the table.`,
        `The <span class="term">expand/contract</span> pattern keeps old and new code compatible at every moment: <b>expand</b> adds a nullable column old code simply ignores, you ship the code that writes it, backfill the existing rows, then <b>contract</b> adds the constraint once no nulls remain. Option A can't work here: on a populated table <code>ADD COLUMN … NOT NULL</code> with no default fails outright, and a placeholder default silently stores wrong values. (Where a constant default <em>is</em> correct, Postgres 11+ makes <code>ADD COLUMN … NOT NULL DEFAULT 'x'</code> a fast metadata-only change. Tightening an existing column with <code>SET NOT NULL</code> instead scans the whole table to validate — on big tables, add and <code>VALIDATE</code> a <code>CHECK (status IS NOT NULL) NOT VALID</code> first.)`,
      ],
      callout: { kind: 'insight', text: 'Answer B. Expand then contract: every intermediate state is readable and writable by both old and new code. A one-step NOT NULL fails on populated rows without a default, and a constant default is wrong when values must be backfilled.' },
      metrics: {},
      scene: { view: 'q6', note: 'Q6 — expand/contract: add nullable, deploy writers, backfill, then tighten to NOT NULL.' },
    },
  ],
};
