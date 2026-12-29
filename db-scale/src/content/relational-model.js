/* content/relational-model.js — the "Relational Model" lesson, as DATA.
   Same shape as content/dbms.js: each step is { chapter, short, title, body[],
   callout, changes?, metrics, scene }. `scene` is a view-snapshot consumed by
   db/relational-model-scene.js. Rendered through the shared course shell. */

export const relationalModelLesson = {
  id: 'relational-model',
  title: 'Relational Model',
  group: 'Foundations',
  summary: 'Codd’s relational model — data as relations (tables) of tuples (rows) over typed attributes (columns), tied together by keys. The idea underneath every SQL database.',
  minutes: 8,
  level: 'beginner',
  metrics: ['relations', 'rows', 'columns', 'constraints'],
  legend: ['read', 'write'],
  goals: [
    { text: 'A relation is a table: a heading plus a body of rows', step: 0 },
    { text: 'Rows are tuples; columns are typed attributes', step: 1 },
    { text: 'A primary key uniquely identifies every row', step: 2 },
    { text: 'Foreign keys link one relation to another', step: 3 },
    { text: 'A relation is a set — no duplicates, order is irrelevant', step: 4 },
  ],

  check: {
    q: `<code>orders.user_id</code> is a foreign key to <code>users.id</code>. A script inserts an order with <code>user_id = 99</code>, but no user 99 exists. What happens?`,
    answer: 1,
    options: [
      { text: `It is stored, and the order simply never shows up in joins`, why: `That orphan is exactly what a foreign key exists to prevent. The engine checks the reference on every write.` },
      { text: `It is rejected, because the referenced user must exist`, why: `Right. A foreign key enforces referential integrity: a reference to a primary key that does not exist is refused at the door.` },
      { text: `A placeholder user 99 is created so the order has a parent`, why: `The engine never invents rows. Cascading only applies to deletes you choose to cascade, not to filling gaps on insert.` },
      { text: `It is stored, since a foreign key is just a value in a column`, why: `Relationships are plain values, but a declared foreign key adds a promise on top: that value must match an existing key.` },
    ],
  },

  steps: [
    { // 0 — A RELATION
      chapter: 'technique', short: 'A relation',
      title: 'A relation is just a table',
      body: [
        `In 1970 Edgar Codd proposed something radical: stop thinking about pointers and files, and describe data as plain <span class="term">relations</span>. A relation is a table — a <b>heading</b> that names its columns and fixes their types, and a <b>body</b> of rows that hold the data.`,
        `We write the heading as <code>users(id, name, email)</code>. That one line is the whole contract: three attributes, any number of rows, nothing hidden. Everything else in this course is built on this shape.`,
      ],
      callout: { kind: 'insight', text: 'Relation = heading (schema) + body (rows). No navigation, no pointers — just named columns and the rows beneath them.' },
      aside: [
        { kind: 'practice', text: `Codd's 1970 paper was titled <em>"A Relational Model of Data for Large Shared Data Banks"</em>. The heading <code>users(id, name, email)</code> is what you declare to a real engine as <code>CREATE TABLE users (id INT, name TEXT, email TEXT);</code> — the schema half of the relation.` },
        { kind: 'tryit', text: `The heading is inspectable at runtime. In <code>psql</code>, <code>\\d users</code> lists the columns and their types; the ANSI-standard route is <code>SELECT column_name, data_type FROM information_schema.columns WHERE table_name = 'users';</code>.` },
      ],
      metrics: { relations: 1, rows: 4, columns: 3, constraints: 0 },
      scene: { view: 'table', note: 'One relation: users(id, name, email) and four rows beneath it.' },
    },
    { // 1 — TUPLES & ATTRIBUTES
      chapter: 'technique', short: 'Tuples',
      title: 'Rows are tuples, columns are attributes',
      body: [
        `Each row is a <span class="term">tuple</span> — an ordered-by-name bundle of values, one per column. Each column is an <span class="term">attribute</span> drawn from a <b>domain</b>: <code>id</code> is an integer, <code>email</code> is text. A cell holds exactly one atomic value — no lists, no nested tables.`,
        `That atomic, uniform grid is what makes relations easy to reason about and easy for the engine to store, index and query.`,
      ],
      callout: { kind: 'tip', text: 'One row = one tuple. Every cell is a single value of its column’s type. Keep it flat and the algebra stays simple.' },
      aside: [
        { kind: 'practice', text: `"One atomic value per cell" is <span class="term">first normal form</span> (1NF). It's also the rule modern engines bend: a PostgreSQL <code>text[]</code> array or a <code>jsonb</code> column packs many values into one cell, trading strict 1NF for convenience — useful, but it moves that structure outside what joins and foreign keys can see.` },
        { kind: 'gotcha', text: `A cell can also hold <code>NULL</code>, which is not a value but "unknown", and it drags in <b>three-valued logic</b>: <code>NULL = NULL</code> is not true but <em>unknown</em>, so a row with a null <code>email</code> is skipped by both <code>WHERE email = 'x'</code> and <code>WHERE email &lt;&gt; 'x'</code>. Test it with <code>IS NULL</code>, never <code>=</code>.` },
      ],
      changes: ['+ each row is a tuple', '~ each column has a domain/type', '+ atomic cells only'],
      metrics: { relations: 1, rows: 4, columns: 3, constraints: 0 },
      scene: { view: 'tuple', note: 'Highlight one tuple; the columns id · name · email are its attributes.' },
    },
    { // 2 — KEYS
      chapter: 'technique', short: 'Keys',
      title: 'A primary key names each row',
      body: [
        `If a relation is a set of rows, you need a way to point at exactly one. A <span class="term">primary key</span> is the column (or columns) whose value is <b>unique</b> and <b>never null</b> — here, <code>id</code>. No two users may share it.`,
        `The key is the row’s identity. It’s what other tables will reference, and what the engine builds its fastest index on.`,
      ],
      callout: { kind: 'insight', text: 'A primary key is a uniqueness promise: one value, one row, forever. It turns “a pile of rows” into “addressable records.”' },
      aside: [
        { kind: 'practice', text: `Declaring <code>PRIMARY KEY (id)</code> does more than document intent: PostgreSQL automatically builds a <b>unique B-tree index</b> on the key to enforce it, which is also what makes <code>WHERE id = 42</code> a fast index lookup rather than a full scan. "Candidate key" is any column set that <em>could</em> serve this role; the one you pick becomes the primary key.` },
        { kind: 'tryit', text: `Watch the promise bite: insert a row with <code>id = 1</code>, then insert another with <code>id = 1</code> and the engine rejects it — Postgres raises <code>duplicate key value violates unique constraint</code>. A null in the key column is rejected too.` },
      ],
      changes: ['+ PRIMARY KEY (id)', '~ unique · not null', '+ 1 constraint'],
      metrics: { relations: 1, rows: 4, columns: 3, constraints: 1 },
      scene: { view: 'key', note: 'id is the primary key — unique and not null for every row.' },
    },
    { // 3 — RELATIONSHIPS
      chapter: 'technique', short: 'Relationships',
      title: 'Foreign keys link relations',
      body: [
        `Real data is connected: users place orders. Instead of nesting orders inside users, we give <code>orders</code> a column <code>user_id</code> that holds the <b>primary key</b> of the user it belongs to. That reference is a <span class="term">foreign key</span>.`,
        `Relationships become plain data — a value in a column — not a special structure. Follow the key and you’ve joined the two relations; the engine guarantees the referenced user actually exists.`,
      ],
      callout: { kind: 'tip', text: 'Foreign key: orders.user_id → users.id. Relationships are just values pointing at keys. That’s why relations compose so cleanly.' },
      aside: [
        { kind: 'practice', text: `The guarantee is <span class="term">referential integrity</span>, and you tune what happens when a referenced row is deleted: <code>ON DELETE CASCADE</code> removes the orders too, <code>ON DELETE RESTRICT</code> blocks the delete. It isn't automatic everywhere — MySQL enforces foreign keys only on the <code>InnoDB</code> engine; the old <code>MyISAM</code> engine parsed the clause and silently ignored it.` },
        { kind: 'gotcha', text: `Integrity has a write cost: every <code>INSERT</code> into <code>orders</code> must check that the parent <code>users.id</code> exists, and that check wants an index on both sides. On very high-volume, append-heavy tables, teams sometimes drop the constraint and enforce the link in application code to shave that per-write overhead — a real trade-off, not a free lunch.` },
      ],
      changes: ['+ orders relation', '+ FK orders.user_id → users.id', '~ referential integrity enforced'],
      metrics: { relations: 2, rows: 9, columns: 6, constraints: 2 },
      scene: { view: 'fk', note: 'orders.user_id references users.id — a foreign-key link between two relations.' },
    },
    { // 4 — SET SEMANTICS
      chapter: 'technique', short: 'Set semantics',
      title: 'A relation is a set',
      body: [
        `Mathematically a relation is a <span class="term">set</span> of tuples, and sets have two rules that matter: there are <b>no duplicate rows</b>, and the <b>order</b> of rows (and of columns) means nothing. Two tables with the same rows in a different order are the <em>same</em> relation.`,
        `Because the model is set-based, operators that take relations and return relations compose without surprises — the groundwork for relational algebra and SQL.`,
      ],
      callout: { kind: 'insight', text: 'No duplicates, no inherent order. A relation is defined by <em>which</em> tuples it contains, never by how they’re arranged.' },
      aside: [
        { kind: 'gotcha', text: `SQL quietly breaks the pure model here: a table with a primary key has no duplicate rows, but a query result is a <b>bag</b>, not a set — <code>SELECT city FROM users</code> happily returns <code>'NYC'</code> three times. You get true set semantics back only by asking: <code>SELECT DISTINCT city</code>.` },
        { kind: 'tryit', text: `The same split shows up in set operators. <code>UNION</code> removes duplicate rows (set behaviour, and it must sort to do so); <code>UNION ALL</code> keeps every row (bag behaviour) and is noticeably faster because it skips that dedup step. Reach for <code>ALL</code> when you know the inputs don't overlap.` },
      ],
      changes: ['~ duplicate rows collapse', '~ row & column order carry no meaning'],
      metrics: { relations: 2, rows: 9, columns: 6, constraints: 2 },
      scene: { view: 'set', note: 'A duplicate tuple is not a second row — a relation holds each tuple once.' },
    },
    { // 5 — RECAP
      chapter: 'recap', short: 'Why it won',
      title: 'Why the relational model won',
      body: [
        `Codd’s model gave data a <b>simple</b> shape (tables), a <b>precise</b> meaning (sets of typed tuples) and a property no earlier model had: it is <span class="term">closed</span> — every operation on relations returns a relation, so queries compose endlessly.`,
        `That is exactly what the next two lessons exploit: <b>relational algebra</b> is the set of those operations, and <b>SQL</b> is the language that drives them. Hold on to tables, tuples and keys — everything builds on them.`,
      ],
      callout: { kind: 'insight', text: 'Typed · keyed · set-based · closed under operations. Four properties, one foundation for every relational database.' },
      aside: [
        { kind: 'practice', text: `"Closed under operations" is what makes <span class="term">relational algebra</span> compose: select (σ), project (π) and join (⋈) each take relations and return a relation, so the output of one feeds straight into the next — exactly how a SQL query nests a <code>JOIN</code> inside a <code>WHERE</code> inside a subquery.` },
        { kind: 'gotcha', text: `Codd also published a set of rules (numbered 0 through 12) a system must meet to call itself truly relational — and by his own strict reading <em>no</em> mainstream SQL product fully satisfies them, largely because SQL allows duplicate rows and nullable keys. The model is the ideal; shipping databases are pragmatic approximations of it.` },
      ],
      metrics: { relations: 2, rows: 9, columns: 6, constraints: 2 },
      scene: { view: 'recap', note: 'Two linked relations — the shape SQL and relational algebra operate on.' },
    },
  ],
};
