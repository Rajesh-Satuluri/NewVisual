/* content/normal-forms-reference.js — the "Normal Forms Reference" review page,
   as DATA. Same shape as every lesson: each step is { chapter, short, title,
   body[], callout, changes?, metrics, scene }. `scene` is a view-snapshot
   consumed by db/normal-forms-reference-scene.js, drawn on the flat schema
   canvas (engine/schema2d.js).

   A Mastery & Review page: the normal-form ladder as a quick reference —
   UNF → 1NF → 2NF → 3NF → BCNF, one rung per step, each stating its rule and
   showing the offending vs fixed shape, then a stacked recap. */

export const normalFormsReferenceLesson = {
  id: 'normal-forms-reference',
  title: 'Normal Forms Reference',
  group: 'Mastery & Review',
  summary: 'The normal-form ladder as a reference card: one rung per step from unnormalized up to BCNF, each stating its rule and showing the shape it forbids beside the shape it requires, ending in the "key, whole key, nothing but the key" summary.',
  minutes: 8,
  level: 'intermediate',
  metrics: ['normalForm', 'redundancy', 'anomalies', 'duplication'],
  legend: [],
  goals: [
    { text: 'UNF: repeating groups and multi-valued cells — the starting mess', step: 0 },
    { text: '1NF: atomic cells, no repeating groups, a key per row', step: 1 },
    { text: '2NF: no non-key column depends on only part of the key', step: 2 },
    { text: '3NF: no non-key column depends on another non-key column', step: 3 },
    { text: 'BCNF: every determinant is a candidate key', step: 4 },
    { text: 'The key, the whole key, and nothing but the key', step: 5 },
  ],

  steps: [
    { // 0 — UNF
      chapter: 'setup', short: 'UNF',
      title: 'Unnormalized form',
      body: [
        `The bottom of the ladder is <span class="term">unnormalized form</span> — a table that breaks the first rule before we even start. A single <code>orders</code> cell holds a <em>list</em> of products, or the row has <code>product1</code>, <code>product2</code>, <code>product3</code> columns: a <b>repeating group</b>.`,
        `You cannot reliably query, index or constrain a value packed inside another value. UNF is not a form you aim for — it is the raw shape data arrives in, and the one every later rung is defined against.`,
      ],
      callout: { kind: 'warn', text: 'If a cell holds a list, or columns are numbered to repeat, you are below 1NF. Nothing else can be reasoned about until each cell holds one value.' },
      metrics: { normalForm: 'UNF', redundancy: 90, anomalies: 3, duplication: 14 },
      scene: { view: 'unf', note: 'UNF: an orders table with a multi-valued products cell and numbered repeating columns.' },
    },
    { // 1 — 1NF
      chapter: 'technique', short: '1NF',
      title: 'First normal form',
      body: [
        `<span class="term">First normal form</span> is the floor: <b>every cell holds exactly one atomic value</b>, there are <b>no repeating groups</b>, and every row is addressable by a <b>key</b>. The multi-valued cell becomes one row per value; the numbered columns collapse into rows.`,
        `1NF buys you nothing about redundancy on its own — the same facts may still repeat down the table — but it makes the rest possible. Only once each cell is a single value under a stable key can you reason about which column depends on which.`,
      ],
      callout: { kind: 'tip', text: 'One value per cell, no repeating groups, a key on every row. 1NF is the precondition for every form above it — the ground they all stand on.' },
      metrics: { normalForm: '1NF', redundancy: 72, anomalies: 3, duplication: 11 },
      scene: { view: '1nf', note: '1NF: the repeating group is flattened to one atomic value per cell, a key per row.' },
    },
    { // 2 — 2NF
      chapter: 'technique', short: '2NF',
      title: 'Second normal form',
      body: [
        `<span class="term">Second normal form</span> targets composite keys. With a key like <code>(order_id, product_id)</code>, a <b>partial dependency</b> is any non-key column that depends on only <em>part</em> of it — <code>product_name</code> and <code>price</code> depend on <code>product_id</code> alone.`,
        `2NF removes partial dependencies: lift those columns into the table of the thing they actually describe. <code>products(product_id, name, price)</code> splits out, and the order line keeps just a <b>foreign key</b>. A product now exists on its own, and its price is stored once.`,
      ],
      callout: { kind: 'insight', text: '2NF: no non-key column may depend on only part of a composite key. If every candidate key is a single column, a 1NF table is already in 2NF.' },
      metrics: { normalForm: '2NF', redundancy: 45, anomalies: 2, duplication: 6 },
      scene: { view: '2nf', note: '2NF: product facts that depended on part of the key split into their own table, joined by a foreign key.' },
    },
    { // 3 — 3NF
      chapter: 'technique', short: '3NF',
      title: 'Third normal form',
      body: [
        `<span class="term">Third normal form</span> targets chains through non-key columns. A <b>transitive dependency</b> is when a non-key column depends on <em>another non-key column</em>: <code>customer_email</code> depends on <code>customer_id</code>, which is itself not the key — key → <code>customer_id</code> → email.`,
        `3NF removes it: the customer facts move into <code>customers(customer_id, name, email)</code>, and the order keeps a foreign key. Now every non-key column depends on the key directly, and each fact — product, customer, order line — lives in exactly one table.`,
      ],
      callout: { kind: 'insight', text: '3NF: no non-key column may depend on another non-key column. Chase every such chain out into its own table and reference it by key.' },
      metrics: { normalForm: '3NF', redundancy: 12, anomalies: 1, duplication: 2 },
      scene: { view: '3nf', note: '3NF: customer facts that depended on a non-key column split out — three clean tables joined by keys.' },
    },
    { // 4 — BCNF
      chapter: 'technique', short: 'BCNF',
      title: 'Boyce-Codd normal form',
      body: [
        `<span class="term">Boyce-Codd normal form</span> is the strict form of 3NF. The rule is one line: <b>every determinant must be a candidate key</b> — if column <em>X</em> determines column <em>Y</em>, then <em>X</em> must be able to serve as a key.`,
        `3NF has a rare loophole: a non-key column can determine part of a candidate key, and the table passes 3NF while still carrying an anomaly. BCNF closes it by demanding that <em>anything</em> which determines another column is itself a key. Most 3NF tables are already BCNF; the ones that are not have overlapping candidate keys.`,
      ],
      callout: { kind: 'tip', text: 'BCNF: every determinant is a candidate key. It only differs from 3NF when a table has multiple overlapping candidate keys — otherwise 3NF already gives it to you.' },
      metrics: { normalForm: 'BCNF', redundancy: 3, anomalies: 0, duplication: 0 },
      scene: { view: 'bcnf', note: 'BCNF: a 3NF table with an overlapping candidate key split so every determinant is itself a key.' },
    },
    { // 5 — RECAP
      chapter: 'recap', short: 'The ladder',
      title: 'Key, whole key, nothing but the key',
      body: [
        `The whole ladder compresses into one mnemonic: every non-key attribute depends on <b>the key, the whole key, and nothing but the key</b>. 1NF gives you <em>the key</em>; 2NF the <em>whole</em> key (no partial dependencies); 3NF <em>nothing but</em> the key (no transitive dependencies); BCNF makes "the key" mean <em>every</em> determinant.`,
        `Read as a stack, the rungs are a checklist you can run on any table in seconds. Each rung removes one named kind of duplication, and each costs one more join to reassemble. Normalize up for correctness; step back down, deliberately, only when reads demand it.`,
      ],
      callout: { kind: 'insight', text: 'One ladder, five rungs, one mnemonic. The key, the whole key, nothing but the key — and every determinant a key at the top.' },
      metrics: { normalForm: 'BCNF', redundancy: 3, anomalies: 0, duplication: 0 },
      scene: { view: 'recap', note: 'All five rungs stacked UNF→BCNF, each with its rule — the full reference at a glance.' },
    },
  ],
};
