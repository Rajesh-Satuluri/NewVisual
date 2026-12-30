/* content/schema-migration.js — "Schema Migration Patterns" as DATA. Its scene
   lives on the evolution canvas (engine/time2d.js): a schema that morphs version
   to version — added columns slide in green, dropped columns strike out red — and
   a phase track that walks the safe rollout. */

export const schemaMigrationLesson = {
  id: 'schema-migration',
  title: 'Schema Migration Patterns',
  group: 'Evolution, Time & Scale',
  summary: 'A live schema has to change without breaking the running application. The safe pattern is additive and multi-step: expand the schema, backfill, switch, then contract — never a destructive change in a single deploy.',
  minutes: 8,
  level: 'advanced',
  metrics: ['schemaVer', 'columns', 'breaking', 'downtime'],
  legend: [],
  goals: [
    { text: 'A migration changes a schema that live code is still reading and writing', step: 0 },
    { text: 'A destructive in-place change breaks whichever side deploys second', step: 1 },
    { text: 'Make it additive first: add the new column alongside the old one', step: 2 },
    { text: 'Roll out in phases: expand → backfill → dual-write → switch → contract', step: 3 },
    { text: 'The cost is coordination and time, bought in exchange for zero downtime', step: 4 },
    { text: 'Never drop or rename in the same deploy that starts using the new shape', step: 5 },
  ],

  check: {
    q: `The first step of renaming <code>name</code> is <code>ALTER TABLE users ADD COLUMN full_name text NOT NULL</code>, shipped while the old app is still serving traffic. What goes wrong?`,
    answer: 0,
    options: [
      { text: `Old rows have no value, so the <code>ALTER</code> fails or locks the table, and old inserts start failing.`, why: `Right. NOT NULL undoes the safety of an additive change. Add the column nullable, backfill it, and enforce NOT NULL later as a separate step.` },
      { text: `Nothing: adding a column is additive, and additive changes are always safe to ship first.`, why: `Additive is safe only when the new column is nullable. A NOT NULL column demands a value from every existing row and every old insert.` },
      { text: `Only the new app is affected, because it is the only code that knows about <code>full_name</code>.`, why: `The old app is hit hardest: its inserts do not mention <code>full_name</code>, so they now violate the NOT NULL rule.` },
      { text: `The backfill just runs more slowly, because every row has to be checked against the constraint.`, why: `The problem comes before any backfill. The <code>ALTER</code> itself fails or locks the table, and old writes start failing at once.` },
    ],
  },

  steps: [
    { // 0 SETUP
      chapter: 'setup', short: 'A live schema',
      title: 'The schema is in use while you change it',
      body: [
        `A <span class="term">schema migration</span> is a change to the shape of stored data — add a column, rename one, split a table — applied to a database that a <b>running application is still reading and writing</b>. Here is the <code>users</code> table at <code>v1</code>: <code>id</code>, <code>email</code>, <code>name</code>, <code>created_at</code>.`,
        `Unlike a fresh schema, you cannot just "declare" the new version. Old code and new code coexist during a deploy; a row written a second ago must still be readable. The whole discipline of migration is changing the shape <em>underneath live traffic</em> without a moment where some version of the code sees a shape it does not understand.`,
      ],
      callout: { kind: 'insight', text: 'A migration is a schema change applied to data that is being read and written the whole time — correctness has to hold at every instant of the rollout.' },
      aside: [
        { kind: 'practice', text: `Migrations are version-controlled, not hand-run SQL. <b>Flyway</b> applies ordered <code>V1__init.sql</code>, <code>V2__add_full_name.sql</code> files and records each in a <code>flyway_schema_history</code> table so it runs once and in order; <b>Liquibase</b> (changesets) and <b>Alembic</b> (Python <code>upgrade()</code>/<code>downgrade()</code> revisions) do the same. The schema's shape becomes a committed, replayable history.` },
        { kind: 'gotcha', text: `The migration runner guarantees <em>order</em>, not <em>safety</em>. Flyway will happily apply a <code>DROP COLUMN</code> that takes the app down — it just records that it did. Tooling solves "did this run exactly once"; it does nothing for "is this change safe under live traffic," which is the whole rest of this lesson.` },
      ],
      metrics: { schemaVer: 'v1', columns: 4, breaking: 0, downtime: '0 s' },
      scene: { view: 'v1', note: 'The users table at v1 — the schema the running application currently reads and writes.' },
    },
    { // 1 PROBLEM
      chapter: 'problem', short: 'The naive change',
      title: 'A destructive change breaks the other side',
      body: [
        `Say the goal is to rename <code>name</code> to <code>full_name</code>. The tempting move is one migration that <b>drops <code>name</code> and adds <code>full_name</code></b> in a single deploy. But deploys are not atomic across app + database: for a window, the old app code is still running against the new schema (or vice-versa).`,
        `Whichever side goes second loses. If the column is dropped before the old app stops reading it, every <code>SELECT name</code> errors or returns <code>NULL</code>. If the new app ships first, it writes <code>full_name</code> into a column that does not exist yet. A rename-in-place is a <span class="term">breaking change</span> dressed up as a rename.`,
      ],
      callout: { kind: 'warn', text: 'Drop-and-add in one step assumes app and database switch at the same instant. They never do — the laggard reads or writes a column that is not there.' },
      aside: [
        { kind: 'practice', text: `Deploys are rolling by design — Kubernetes replaces pods a few at a time, blue/green runs both versions briefly — precisely so there is no all-at-once flip to roll back from. That overlap window is a feature for availability and exactly what makes a one-step <code>DROP … ; ADD …</code> unsafe: old and new app code provably run against the same database at once.` },
        { kind: 'gotcha', text: `The hazard isn't only reads. A new <code>DROP COLUMN name</code> on a large table takes a lock that can block writes, and in some engines <em>rewrites the whole table</em>; meanwhile the still-running old code's <code>INSERT</code>s reference the dropped column and error out. One "quick" destructive migration can stall traffic and fail the in-flight writes at the same time.` },
      ],
      metrics: { schemaVer: 'v1→v2?', columns: 4, breaking: 2, downtime: 'outage' },
      scene: { view: 'naive', note: 'Dropping name and adding full_name at once — whichever of app/database deploys second reads or writes a missing column.' },
    },
    { // 2 TECHNIQUE — additive
      chapter: 'technique', short: 'Make it additive',
      title: 'Add the new column alongside the old',
      body: [
        `The fix is to make the first step <b>purely additive</b>: add <code>full_name</code> as a new, nullable column and <b>leave <code>name</code> exactly where it is</b>. Nothing that reads <code>name</code> breaks, because <code>name</code> is untouched; nothing that reads <code>full_name</code> breaks either, because the column now exists (just empty for old rows).`,
        `This is the key insight behind every safe migration: a change that <em>only adds</em> is backward-compatible by construction. Old code ignores the new column; new code can start populating it. The schema temporarily carries <b>both</b> shapes so that both generations of code are simultaneously correct.`,
      ],
      callout: { kind: 'tip', text: 'An additive change (new nullable column, new table) never breaks existing readers or writers — so it is always safe to deploy first, on its own.' },
      aside: [
        { kind: 'practice', text: `Keep the additive step genuinely cheap: add the column <b>nullable with no default</b>. In modern <b>Postgres</b> adding a nullable column (or, since v11, one with a constant default) is a fast metadata-only change that takes a brief lock, not a full table rewrite — so <code>ALTER TABLE users ADD COLUMN full_name text</code> returns instantly even on a huge table.` },
        { kind: 'gotcha', text: `A <code>NOT NULL</code> on the new column undoes all of this: it forces every existing row to have a value <em>now</em>, so the add either fails or rewrites the table under a long lock — and old code inserting without the column breaks. Add it nullable, backfill, enforce <code>NOT NULL</code> as a separate later step (via a <code>NOT VALID</code> check constraint you <code>VALIDATE</code> afterward) once the data is clean.` },
      ],
      metrics: { schemaVer: 'v1+', columns: 5, breaking: 0, downtime: '0 s' },
      scene: { view: 'expand', note: 'full_name added as a nullable column beside name — both shapes coexist, so old and new code are both correct.' },
    },
    { // 3 TECHNIQUE — the phases
      chapter: 'technique', short: 'Roll out in phases',
      title: 'Expand → backfill → dual-write → switch → contract',
      body: [
        `The full pattern sequences several independent deploys, each safe on its own. <b>Expand</b>: add <code>full_name</code> (done above). <b>Backfill</b>: copy <code>name</code> into <code>full_name</code> for existing rows, in batches. <b>Dual-write</b>: ship app code that writes <em>both</em> columns, so they stay in sync.`,
        `<b>Migrate reads</b>: once <code>full_name</code> is fully populated and kept current, switch readers over to it and verify. <b>Contract</b>: only now, in a <em>later</em> deploy, drop <code>name</code>. Each arrow between phases is a separate, independently reversible release — at no single step does any live code face a shape it cannot handle.`,
      ],
      callout: { kind: 'insight', text: 'The migration is a pipeline of small safe deploys, not one big switch. Expand and contract are separated by backfill, dual-write and a read cutover.' },
      aside: [
        { kind: 'practice', text: `Backfill in <b>batches</b>, never one statement: a single <code>UPDATE users SET full_name = name</code> over millions of rows holds locks and bloats the WAL. Loop in chunks of a few thousand by primary-key range, committing each, so the job is pausable and never blocks live writes. Dedicated tools (gh-ost, pt-online-schema-change) exist precisely to automate this for MySQL.` },
        { kind: 'gotcha', text: `<b>Dual-write</b> is a real correctness trap: once app code writes both <code>name</code> and <code>full_name</code>, any row created <em>during</em> the backfill is already current, while older rows are not — so the backfill must skip or not clobber already-populated rows (<code>WHERE full_name IS NULL</code>). Get the ordering wrong and dual-writes and the batch job race, leaving stale values behind.` },
      ],
      metrics: { schemaVer: 'v1→v2', columns: 5, breaking: 0, downtime: '0 s' },
      scene: { view: 'phases', note: 'Five independent phases — expand, backfill, dual-write, migrate reads, contract — each a separate reversible deploy.' },
    },
    { // 4 TRADEOFF
      chapter: 'tradeoff', short: 'Time for safety',
      title: 'Zero downtime, bought with coordination',
      body: [
        `The price of this safety is <b>time and coordination</b>. A one-line rename becomes five deploys spread over hours or days, a backfill job, a window where the table carries a redundant column, and application code that must tolerate both shapes until the contract step lands.`,
        `That is almost always the right trade. The alternative — a destructive single-step change — buys brevity with a <b>maintenance outage</b> (take the app down, migrate, bring it back) or a real risk of errors and data loss under live traffic. For anything user-facing, you pay the coordination cost to keep <code>downtime</code> at zero.`,
      ],
      callout: { kind: 'warn', text: 'Expand/contract trades a short script for a multi-day choreography. You accept the extra steps precisely to avoid the outage the short script would require.' },
      aside: [
        { kind: 'practice', text: `The reversibility is the dividend you bought. Because each phase is additive and independent, a problem at any step rolls back by redeploying the previous app version — the schema still carries both shapes, so nothing has to be undone <em>in the database</em> until the final contract. That's why zero-downtime shops accept five deploys: each one has a cheap exit.` },
        { kind: 'gotcha', text: `The common shortcut — "we'll take a 2-minute maintenance window, it's simpler" — stops being 2 minutes the moment the destructive <code>ALTER</code> rewrites a large table or a lock queues behind a long-running transaction. A planned short outage routinely becomes an unplanned long one; expand/contract's extra steps are the price of a <em>bounded</em> cost instead of an open-ended one.` },
      ],
      metrics: { schemaVer: 'v2', columns: 4, breaking: 0, downtime: '0 s' },
      scene: { view: 'contract', note: 'After the read cutover, the final contract deploy drops name — reaching v2 with zero downtime across the whole rollout.' },
    },
    { // 5 RECAP
      chapter: 'recap', short: 'Expand then contract',
      title: 'Separate the add from the drop',
      body: [
        `Every safe schema migration rests on one rule: <b>never make a destructive change in the same deploy that starts depending on the new shape</b>. Split it in two. First <span class="term">expand</span> — add the new column/table, additive and backward-compatible — and let app code migrate to it behind backfill and dual-write.`,
        `Only once nothing reads the old shape do you <span class="term">contract</span> — drop it, in a later release. The schema tolerates both versions in between, which is exactly what lets the rollout proceed with no coordinated flip and no downtime. The next lessons formalize this as the expand/contract pattern and the compatibility rules that make it provable.`,
      ],
      callout: { kind: 'insight', text: 'Expand before you contract. Additive first, destructive last, with backfill and a read cutover in between — and the rename never breaks anyone.' },
      aside: [
        { kind: 'practice', text: `This is literally the <span class="term">expand/contract</span> (a.k.a. parallel-change) pattern named by Martin Fowler, and it generalizes past column renames: splitting a table, moving a column to another service, changing a column's type — all become "add the new shape, migrate behind it, remove the old shape later." One discipline covers every structural change to a live database.` },
        { kind: 'gotcha', text: `Teams reliably <em>skip the contract</em>: the old <code>name</code> column lives on forever because dropping it feels risky and nobody owns the cleanup. The result is schema cruft — dead columns, stale dual-writes still firing — that confuses the next engineer. Track the contract step as its own ticket, or expand/contract quietly becomes expand-only.` },
      ],
      metrics: { schemaVer: 'v2', columns: 4, breaking: 0, downtime: '0 s' },
      scene: { view: 'recap', note: 'The safe shape of every migration: expand additively, migrate behind it, contract last — all phases green.' },
    },
  ],
};
