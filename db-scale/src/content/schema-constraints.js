/* content/schema-constraints.js — the "Schema & Constraints" lesson, as DATA.
   Same shape as content/dbms.js: each step is { chapter, short, title, body[],
   callout, changes?, metrics, scene }. `scene` is a view-snapshot consumed by
   db/schema-constraints-scene.js. Rendered through the shared course shell. */

export const schemaConstraintsLesson = {
  id: 'schema-constraints',
  title: 'Schema & Constraints',
  group: 'Foundations',
  summary: 'The schema declares each column’s name and type, and constraints are rules the database itself enforces — so invalid data can never land in the first place.',
  minutes: 8,
  level: 'beginner',
  metrics: ['tables', 'columns', 'constraints', 'integrity'],
  legend: ['read', 'write'],
  goals: [
    { text: 'A schema fixes the columns and types every row must match', step: 0 },
    { text: 'Domain &amp; NOT NULL constraints reject malformed values', step: 1 },
    { text: 'A primary key guarantees uniqueness and identity', step: 2 },
    { text: 'A foreign key enforces referential integrity across tables', step: 3 },
    { text: 'CHECK and UNIQUE encode your business rules', step: 4 },
  ],

  check: {
    q: `A table has a nullable <code>age</code> column with <code>CHECK (age &gt;= 0)</code>. A row arrives with <code>age</code> NULL. What happens?`,
    answer: 0,
    options: [
      { text: `It is accepted: the check is unknown, not false`, why: `Right. NULL &gt;= 0 evaluates to unknown, and a CHECK only rejects a row when its test is false. Only NOT NULL forbids the absence.` },
      { text: `It is rejected, because NULL is not greater than or equal to 0`, why: `That treats NULL as a value. It is “unknown”, so the comparison is unknown too, and a CHECK lets unknown through.` },
      { text: `It is rejected, because a column with a CHECK is NOT NULL`, why: `A CHECK and NOT NULL are separate constraints. Declaring one does not imply the other.` },
      { text: `It is accepted, but age is stored as 0 to satisfy the check`, why: `Constraints never rewrite your data. They only accept or refuse the row exactly as it was written.` },
    ],
  },

  steps: [
    { // 0 — THE CONTRACT
      chapter: 'technique', short: 'The contract',
      title: 'The schema is the contract',
      body: [
        `Before a single row exists, you declare a <span class="term">schema</span>: the list of columns and the <b>type</b> of each one. For a users table that might be <code>id INT, name TEXT, email TEXT</code>.`,
        `From then on the database holds every write to that shape. A row with the wrong columns, or a number where text belongs, is not stored and quietly fixed later — it is <em>refused at the door</em>. The schema is a promise the data can always be trusted to keep.`,
      ],
      callout: { kind: 'insight', text: 'A schema is a contract enforced on every write. Data that doesn’t fit the declared shape never enters the table.' },
      aside: [
        { kind: 'practice', text: `The schema itself lives in the database's system catalogs. In PostgreSQL the columns are rows in <code>pg_attribute</code> and the table in <code>pg_class</code>; in <code>psql</code>, <code>\\d users</code> prints the whole declared shape back to you.` },
        { kind: 'gotcha', text: `Changing the contract later can be expensive. Adding a column with a constant default is instant in PostgreSQL 11+ (a metadata-only change), but adding one with a <em>volatile</em> default, or a <code>CHECK</code> that must validate existing rows, still rewrites or full-scans the table — plan those migrations for off-peak.` },
      ],
      metrics: { tables: 1, columns: 3, constraints: 0, integrity: 88 },
      scene: { view: 'schema', note: 'One table, three typed columns — the shape every row must match.' },
    },
    { // 1 — DOMAIN / NOT NULL
      chapter: 'technique', short: 'NOT NULL',
      title: 'Types and NOT NULL draw the lines',
      body: [
        `The simplest constraints guard a single column. A <b>type</b> says <em>what kind</em> of value is allowed; <code>NOT NULL</code> says a value must be present at all.`,
        `Try to insert a user with no <code>email</code>, or the text <code>"twelve"</code> into an <code>INT</code> column, and the write is rejected before it touches storage. These are called <span class="term">domain constraints</span> — they fence each column to its legal set of values.`,
      ],
      callout: { kind: 'tip', text: 'Type + NOT NULL = domain constraints. They keep each column inside the set of values it is allowed to hold.' },
      aside: [
        { kind: 'gotcha', text: `<code>NULL</code> is "unknown", not a value, and it slips through more than you expect. A <code>CHECK (age &gt;= 0)</code> <em>passes</em> when age is NULL (the test evaluates to unknown, not false), and a plain <code>UNIQUE</code> column permits many NULL rows — only <code>NOT NULL</code> actually forbids the absence.` },
        { kind: 'practice', text: `PostgreSQL lets you name a reusable domain: <code>CREATE DOMAIN email AS text CHECK (VALUE ~ '@');</code> packages a type plus its constraint, so every column declared <code>email</code> inherits the same rule — one definition instead of a repeated per-column <code>CHECK</code>.` },
      ],
      changes: ['+ NOT NULL on email', '+ type checks per column', '~ malformed rows bounced'],
      metrics: { tables: 1, columns: 3, constraints: 2, integrity: 91 },
      scene: { view: 'domain', note: 'A row with a null email is turned away at the column boundary.' },
    },
    { // 2 — PRIMARY KEY
      chapter: 'technique', short: 'Primary key',
      title: 'A primary key gives each row an identity',
      body: [
        `Pick a column (or set of columns) whose value is <b>unique</b> for every row and never missing — that is the <span class="term">primary key</span>. For users it is almost always <code>id</code>.`,
        `The database now refuses any second row with an <code>id</code> that already exists. Every row has exactly one identity, and anything that wants to point at a user can do so by that key alone.`,
      ],
      callout: { kind: 'insight', text: 'PRIMARY KEY = unique + not null + the row’s identity. Duplicate keys are impossible by construction.' },
      aside: [
        { kind: 'practice', text: `The uniqueness isn't checked by scanning — declaring a <code>PRIMARY KEY</code> makes PostgreSQL build a unique <b>B-tree index</b> behind it, so each insert does one index probe and lookups by <code>id</code> are fast. The key and the index that enforces it are the same object.` },
        { kind: 'tryit', text: `Confirm it: after creating the table, <code>\\d users</code> in psql lists <code>Indexes: "users_pkey" PRIMARY KEY, btree (id)</code> — the auto-created index that guarantees the key.` },
      ],
      changes: ['+ PRIMARY KEY (id)', '~ duplicate id rejected', '+ stable row identity'],
      metrics: { tables: 1, columns: 3, constraints: 3, integrity: 94 },
      scene: { view: 'pk', note: 'A second row with id = 7 collides with the key and is refused.' },
    },
    { // 3 — FOREIGN KEY
      chapter: 'technique', short: 'Foreign key',
      title: 'A foreign key links tables honestly',
      body: [
        `An <code>orders</code> table stores a <code>user_id</code> that must match some real row in <code>users</code>. Declare it a <span class="term">foreign key</span> and the database enforces that link on every write.`,
        `Insert an order for a user that does not exist — an <em>orphan</em> — and it is rejected. Delete a user that still has orders and the database stops you (or cascades the cleanup). This is <span class="term">referential integrity</span>: the references between tables can never dangle.`,
      ],
      callout: { kind: 'tip', text: 'A FOREIGN KEY ties a column to another table’s key. Orphaned references simply cannot exist.' },
      aside: [
        { kind: 'gotcha', text: `PostgreSQL enforces a foreign key with internal <b>constraint triggers</b>, and it does <em>not</em> auto-create an index on the child column. Without one, every parent <code>DELETE</code> or <code>ON DELETE CASCADE</code> sequentially scans the whole child table to find references — so index your FK columns yourself.` },
        { kind: 'practice', text: `The delete behaviour is a choice, and the default is the strict one. <code>ON DELETE RESTRICT</code>/<code>NO ACTION</code> blocks deleting a parent that still has children; <code>ON DELETE CASCADE</code> deletes the children with it; <code>SET NULL</code> orphans them deliberately by nulling the reference. Pick deliberately — CASCADE can erase far more than you meant.` },
      ],
      changes: ['+ orders.user_id → users.id', '~ orphan orders rejected', '+ referential integrity'],
      metrics: { tables: 2, columns: 6, constraints: 4, integrity: 97 },
      scene: { view: 'fk', note: 'orders.user_id must point at a real user — an orphan order is blocked.' },
    },
    { // 4 — CHECK / UNIQUE
      chapter: 'technique', short: 'CHECK · UNIQUE',
      title: 'CHECK and UNIQUE encode your rules',
      body: [
        `Beyond keys, you can teach the database your own invariants. <code>CHECK (age &gt;= 0)</code> forbids a negative age; <code>UNIQUE (email)</code> forbids two users sharing an address even though neither is the primary key.`,
        `Each rule you move into the schema is a rule <em>every</em> application gets for free, forever — no app can forget it, and no bug can slip a bad row past it.`,
      ],
      callout: { kind: 'insight', text: 'CHECK and UNIQUE push business rules into the data layer, where they hold for every writer at once.' },
      aside: [
        { kind: 'practice', text: `UNIQUE and foreign keys can be <b>deferred</b> to commit time: <code>UNIQUE (email) DEFERRABLE INITIALLY DEFERRED</code> lets a transaction temporarily hold two equal values mid-way — e.g. swapping two rows' emails — and only checks once at <code>COMMIT</code>. (A plain <code>CHECK</code> can't be deferred in PostgreSQL; it fires per-row immediately.)` },
        { kind: 'gotcha', text: `A <code>CHECK</code> sees only the row being written — no subqueries, no other tables, no "is this the only active admin" rules. Cross-row or cross-table invariants need a trigger or an <code>EXCLUDE</code> constraint instead; <code>CHECK</code> can't express them.` },
      ],
      changes: ['+ CHECK (age >= 0)', '+ UNIQUE (email)', '~ rule-breaking rows bounced'],
      metrics: { tables: 2, columns: 6, constraints: 6, integrity: 100 },
      scene: { view: 'check', note: 'A row that breaks a CHECK or UNIQUE rule never reaches the table.' },
    },
    { // 5 — RECAP
      chapter: 'recap', short: 'Recap',
      title: 'Integrity, guaranteed by the database',
      body: [
        `Stack them up — types, <code>NOT NULL</code>, primary keys, foreign keys, <code>CHECK</code>, <code>UNIQUE</code> — and the schema becomes a wall of rules the database checks on every single write.`,
        `The payoff is enormous: correctness stops being something each application re-implements and starts being a property of the data itself. Write the rule once, in the schema, and the database guards it for all time.`,
      ],
      callout: { kind: 'insight', text: 'Constraints move correctness out of every app and into the database — declared once, enforced on every write.' },
      aside: [
        { kind: 'tryit', text: `List every rule guarding a table: <code>SELECT conname, contype FROM pg_constraint WHERE conrelid = 'users'::regclass;</code> — <code>contype</code> decodes as <code>p</code> primary key, <code>f</code> foreign key, <code>u</code> unique, <code>c</code> check, <code>n</code> not-null.` },
        { kind: 'practice', text: `Guarantees aren't free on the write path: each foreign-key insert costs an index lookup in the parent, and every <code>CHECK</code>/<code>UNIQUE</code> runs per row. High-throughput bulk loads sometimes drop constraints, load, then re-add them with a one-time <code>VALIDATE</code> pass — trading always-on enforcement for speed, deliberately and temporarily.` },
      ],
      metrics: { tables: 2, columns: 6, constraints: 6, integrity: 100 },
      scene: { view: 'recap', note: 'Six rules, one gatekeeper — bad data has nowhere to enter.' },
    },
  ],
};
