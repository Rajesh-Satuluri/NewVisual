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

  steps: [
    { // 0 SETUP
      chapter: 'setup', short: 'A live schema',
      title: 'The schema is in use while you change it',
      body: [
        `A <span class="term">schema migration</span> is a change to the shape of stored data — add a column, rename one, split a table — applied to a database that a <b>running application is still reading and writing</b>. Here is the <code>users</code> table at <code>v1</code>: <code>id</code>, <code>email</code>, <code>name</code>, <code>created_at</code>.`,
        `Unlike a fresh schema, you cannot just "declare" the new version. Old code and new code coexist during a deploy; a row written a second ago must still be readable. The whole discipline of migration is changing the shape <em>underneath live traffic</em> without a moment where some version of the code sees a shape it does not understand.`,
      ],
      callout: { kind: 'insight', text: 'A migration is a schema change applied to data that is being read and written the whole time — correctness has to hold at every instant of the rollout.' },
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
      metrics: { schemaVer: 'v2', columns: 4, breaking: 0, downtime: '0 s' },
      scene: { view: 'recap', note: 'The safe shape of every migration: expand additively, migrate behind it, contract last — all phases green.' },
    },
  ],
};
