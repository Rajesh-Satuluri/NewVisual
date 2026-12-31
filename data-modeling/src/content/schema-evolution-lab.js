/* content/schema-evolution-lab.js — the "Schema Evolution Lab" lesson, as DATA.
   Same shape as content/scd-lab.js: each step is { chapter, short, title, body[],
   callout, changes?, metrics, scene }. `scene` is a view-snapshot consumed by
   db/schema-evolution-lab-scene.js. A STEPPED lab — one fixed snapshot per step —
   rendered through the shared course shell.

   One concrete change — splitting a single `name` column on a LIVE `users` table
   into `first_name` / `last_name` — is walked through the expand/contract pattern,
   so you watch the schema reach v2 with ZERO downtime while the running app never
   meets a shape it cannot handle. */

export const schemaEvolutionLesson = {
  id: 'schema-evolution-lab',
  title: 'Schema Evolution Lab',
  group: 'Interactive Labs',
  summary: 'Split a single name column into first_name / last_name on a live users table without ever taking the app down. The naive rename breaks running traffic; expand/contract reaches v2 with zero downtime and compatibility held at every phase.',
  minutes: 10,
  level: 'intermediate',
  metrics: ['schemaVer', 'compat', 'phases', 'downtime'],
  legend: [],
  goals: [
    { text: 'A live table has a shape the running app depends on right now', step: 0 },
    { text: 'A rename-in-place drops and adds at once — one side meets a missing column', step: 1 },
    { text: 'Expand, dual-write, backfill, switch reads, contract: one rename as safe, reversible phases', step: 2 },
    { text: 'Dual-write first, then backfill: both shapes stay live and both app generations correct', step: 3 },
    { text: 'Only after reads and writes move off name does a later deploy drop it', step: 4 },
    { text: 'Tell a backward-compatible change from one that needs expand/contract', step: 5 },
    { text: 'Additive first, destructive last — v2 arrives with zero downtime', step: 6 },
  ],

  check: {
    q: `During the dual-write window, the new app writes both <code>name</code> and <code>first_name</code>/<code>last_name</code>. Why does it keep <em>reading</em> <code>name</code> for now?`,
    answer: 1,
    options: [
      { text: `Because the split columns are NOT NULL, so reading them fails until the backfill finishes.`, why: `The split columns are added as nullable. Reading a nullable column never fails; it just returns NULL.` },
      { text: `Older rows, and rows last written by old instances, have missing or stale split columns.`, why: `Right. Reads move to the new columns only after no old instance writes <code>name</code> alone and the backfill that follows has finished.` },
      { text: `Because reading the new columns would break old instances that are still running.`, why: `What one instance reads does not affect another. Old instances are safe because <code>name</code> still exists.` },
      { text: `Because the backfill copies from the split columns into <code>name</code>.`, why: `The backfill runs the other way: it copies existing <code>name</code> values into the new split columns.` },
    ],
  },

  steps: [
    { // 0 — SETUP
      chapter: 'setup', short: 'v1 schema',
      title: 'A live table at v1',
      body: [
        `Here is the table every running app has: <code>users</code> at <b>v1</b>, with a single <code>name</code> column that the application reads and writes on every request. We want to <b>split</b> it into <code>first_name</code> and <code>last_name</code> — a trivial change on paper, but <code>users</code> is <em>live</em>, serving traffic the whole time we touch it.`,
        `The constraint that makes this hard is simple: the database and the deployed code never switch <em>at the same instant</em>. For a window, some app instances run the old shape and some the new. A <span class="term">schema migration</span> is safe only if every shape the table passes through is one that <b>both</b> generations of running code can still handle.`,
      ],
      callout: { kind: 'insight', text: 'A migration is not a before and an after — it is the sequence of shapes the table holds while live traffic keeps flowing. Each one must keep the app correct.' },
      metrics: { schemaVer: 'v1', compat: 'ok', phases: 0, downtime: 0 },
      scene: { view: 'v1', note: 'users at v1 — a single name column the running app reads and writes on every request.' },
    },
    { // 1 — PROBLEM
      chapter: 'problem', short: 'Naive rename',
      title: 'The naive split breaks traffic',
      body: [
        `The obvious move is to do it in one deploy: <code>DROP</code> the <code>name</code> column and <code>ADD</code> <code>first_name</code> / <code>last_name</code> in a single migration. But the app deploy and the schema change land at <em>different</em> moments, so for a window one side is ahead of the other.`,
        `Whichever switches second meets a shape that is not there. An old instance still running <code>SELECT name</code> errors the moment the column is gone; a new instance writing <code>first_name</code> errors until the column exists. There is no ordering that avoids it — the drop and the add in one step force a <b>coordinated flip</b>, and a coordinated flip means <span class="term">downtime</span>.`,
      ],
      callout: { kind: 'warn', text: 'Dropping and adding in the same deploy forces app and database to switch together. They cannot — so one side reads or writes a column that does not exist, and the app goes down.' },
      changes: ['− name DROP (in place)', '+ first_name ADD', '+ last_name ADD', '! old app: SELECT name → error', '! new app: writes a missing column'],
      metrics: { schemaVer: 'v2?', compat: 'broken', phases: 1, downtime: 1 },
      scene: { view: 'naive', note: 'Drop name + add first_name/last_name in one deploy — whichever side switches second hits a missing column.' },
    },
    { // 2 — TECHNIQUE (phases)
      chapter: 'technique', short: 'Phases',
      title: 'Expand/contract: one rename, five phases',
      body: [
        `The fix is to never let the add and the drop ship together. <span class="term">Expand/contract</span> turns the rename into a sequence of independent, reversible deploys: <b>Expand</b> adds the new columns, <b>Dual-write</b> makes every write keep old and new in sync, <b>Backfill</b> copies the rows written before that, <b>Migrate reads</b> cuts the app over once a check proves the copy is complete, and <b>Contract</b> finally drops <code>name</code>.`,
        `The order of the middle two matters. Dual-write goes first so that, from the moment the backfill starts, <em>every</em> new write already fills the split columns. Backfill first and any row inserted or updated between the backfill and the last old instance going away is missed or left with stale split values, which nobody notices until reads switch over.`,
        `The design trick is that the additive phase and the destructive phase are pushed to <b>opposite ends</b> of the track. Between them the table carries <em>both</em> shapes at once, so at no single step does live code face a column it cannot handle. More deploys, but every one of them is safe for all the code still running when it ships.`,
      ],
      callout: { kind: 'tip', text: 'Expand before you contract, and dual-write before you backfill. Additive changes ship first and alone; the destructive drop ships last and alone; everything compatible happens in between.' },
      changes: ['+ Expand — add first_name / last_name', '~ Dual-write — every write fills all three', '~ Backfill — copy name into rows written before', '~ Migrate reads — switch once verified', '− Contract — drop name last'],
      metrics: { schemaVer: 'v1', compat: 'ok', phases: 5, downtime: 0 },
      task: {
        kind: 'order', title: 'Order the rollout',
        prompt: 'Put the deploys for the <code>name</code> → <code>first_name</code> / <code>last_name</code> split in a safe order. Each line is a separate release.',
        items: [
          { text: '<b>Expand:</b> <code>ALTER TABLE users ADD COLUMN first_name text, ADD COLUMN last_name text</code> (nullable)', why: 'Nothing can write the new columns before they exist, and a nullable add breaks no running code.' },
          { text: '<b>Dual-write:</b> deploy app code that writes <code>name</code> and the split columns on every insert and update; wait until no old instance is left', why: 'Dual-write must be fully rolled out before the backfill, or rows written in between are missed or go stale.' },
          { text: '<b>Backfill:</b> fill the split columns for older rows in batches, <code>WHERE first_name IS NULL</code>', why: 'The backfill runs once every write already maintains the new columns, so it only has to catch up the rows written before.' },
          { text: '<b>Verify:</b> no row has <code>name IS NOT NULL AND first_name IS NULL</code>, and a sample of rows matches', why: 'Prove the copy is complete before anything depends on it.' },
          { text: '<b>Migrate reads:</b> deploy code that reads <code>first_name</code> / <code>last_name</code>', why: 'Reads move only after the new columns are complete for every row.' },
          { text: '<b>Stop writing <code>name</code>:</b> deploy code that no longer writes the old column', why: 'Once nothing reads name, the writes to it can go. They must be gone before the drop, or inserts that name the column fail.' },
          { text: '<b>Contract:</b> <code>ALTER TABLE users DROP COLUMN name</code>', why: 'The destructive change is last and alone, when no code reads or writes name.' },
        ],
        explain: 'Expand → dual-write → backfill → verify → switch reads → stop the old writes → contract. The classic slip is backfilling before dual-write is everywhere: rows written in that gap keep NULL or stale split columns.',
      },
      scene: { view: 'phases', note: 'The five-phase expand to contract track: add and drop are pushed to opposite ends, and dual-write starts before the backfill.' },
    },
    { // 3 — TECHNIQUE (dual-write, then backfill)
      chapter: 'technique', short: 'Dual-write',
      title: 'Dual-write, then backfill',
      body: [
        `In the middle of the rollout the table is at <b>v1+</b>: <code>name</code> is <em>kept</em>, and <code>first_name</code> / <code>last_name</code> exist as nullable columns. The old app keeps reading and writing <code>name</code>; the new app <b>dual-writes</b> (it writes <code>name</code> <em>and</em> the split columns on every change) but keeps <em>reading</em> <code>name</code> for now, because rows written before, or last touched by an old instance, still have empty or stale split columns.`,
        `Once no old instance is left, every write keeps all three columns in step, and only the older rows lag. Now the <span class="term">backfill</span> runs: a batched <code>UPDATE … WHERE first_name IS NULL</code> that derives the split from <code>name</code>. The <code>WHERE</code> clause matters twice: it makes the job safe to re-run, and it leaves alone the rows the dual-write already filled, where a user may have typed a first and last name that a naive split would get wrong.`,
        `Because every instance still reads <code>name</code>, both generations of code are correct <b>at the same time</b>. The window stays open as long as it needs to. When the backfill is done and a check finds no row with <code>name</code> set and <code>first_name</code> missing, reads can shift to the split columns. Nothing is coordinated to a single instant, so nothing goes down.`,
      ],
      callout: { kind: 'insight', text: 'Dual-write first, so the backfill chases a fixed set of old rows instead of a moving target. With old and new columns both maintained, the old app and the new app can run side by side for as long as the rollout takes.' },
      changes: ['~ name kept · read & written by app v1', '+ app v2 dual-writes all three columns', '+ backfill older rows WHERE first_name IS NULL', '? reads move once no row is left unfilled'],
      metrics: { schemaVer: 'v1+', compat: 'both', phases: 5, downtime: 0 },
      task: {
        kind: 'sql', title: 'Write the backfill',
        prompt: `Dual-write is live everywhere, so rows 3 and 6 already have their split columns (row 6 was typed in by the user). Write the backfill for the rest (SQLite dialect): split <code>name</code> at its <b>first</b> space into <code>first_name</code> and <code>last_name</code>. A one-word name goes into <code>first_name</code> with <code>last_name</code> left NULL; a NULL <code>name</code> stays NULL. Do not touch rows that already have a <code>first_name</code>. End your script with <code>SELECT id, first_name, last_name FROM users ORDER BY id;</code>`,
        setup: `CREATE TABLE users (id INTEGER PRIMARY KEY, email TEXT, name TEXT, first_name TEXT, last_name TEXT);
INSERT INTO users VALUES
 (1, 'ada@example.com',   'Ada Lovelace',      NULL, NULL),
 (2, 'cher@example.com',  'Cher',              NULL, NULL),
 (3, 'linus@example.com', 'Linus Torvalds',    'Linus', 'Torvalds'),
 (4, 'mae@example.com',   'Mary Ann Evans',    NULL, NULL),
 (5, 'anon@example.com',  NULL,                NULL, NULL),
 (6, 'ursula@example.com','Ursula K. Le Guin', 'Ursula', 'Le Guin'),
 (7, 'grace@example.com', 'Grace Hopper',      NULL, NULL);`,
        tables: ['users'],
        starter: `UPDATE users
SET first_name = name
WHERE first_name IS NULL;

SELECT id, first_name, last_name FROM users ORDER BY id;`,
        solution: `UPDATE users
SET first_name = CASE WHEN instr(name, ' ') > 0
                      THEN substr(name, 1, instr(name, ' ') - 1)
                      ELSE name END,
    last_name  = CASE WHEN instr(name, ' ') > 0
                      THEN substr(name, instr(name, ' ') + 1) END
WHERE first_name IS NULL AND name IS NOT NULL;

SELECT id, first_name, last_name FROM users ORDER BY id;`,
        ordered: true,
        hints: [
          '<code>instr(name, \' \')</code> gives the position of the first space (0 if there is none); <code>substr(s, start, length)</code> cuts the pieces.',
          'Wrap each piece in <code>CASE WHEN instr(name, \' \') > 0 THEN … ELSE … END</code>, or <code>Cher</code> ends up with an empty first name.',
          'Keep <code>WHERE first_name IS NULL</code>: without it row 6 is overwritten with <code>last_name = \'K. Le Guin\'</code>.',
        ],
        explain: 'Two traps: a one-word name has no space, so a bare <code>substr</code>/<code>instr</code> split gives an empty string; and an unguarded UPDATE overwrites rows the dual-write already filled with better data. <code>WHERE first_name IS NULL</code> also makes the batch safe to re-run.',
      },
      scene: { view: 'dualwrite', note: 'Transition at v1+: name kept, app v2 dual-writes, then a backfill fills the older rows; both app generations stay correct.' },
    },
    { // 4 — TRADEOFF (contract)
      chapter: 'tradeoff', short: 'Contract',
      title: 'Contract: drop name, last and alone',
      body: [
        `Once every app instance reads <code>first_name</code> / <code>last_name</code>, and a later deploy has stopped writing <code>name</code>, the old column is dead weight. <b>Contract</b> is the destructive phase: a separate deploy that drops <code>name</code> and takes the table to <b>v2</b>. It is isolated on purpose: nothing else ships with it.`,
        `This is the real cost of the pattern: the schema is <em>messier for a while</em> (three columns where you wanted two) and the rename takes several deploys instead of one. The trade is deliberate: you pay in extra releases and a wider transition window to buy <b>zero downtime</b>. Because no reader or writer touches <code>name</code> at contract time, the drop breaks no one.`,
      ],
      callout: { kind: 'warn', text: 'Contract is safe only because it is last. Drop the old column before reads and writes have moved off it and you are back to the naive break; the ordering is the whole guarantee.' },
      changes: ['~ reads fully on first_name / last_name', '− name DROP (later, isolated deploy)', '+ users reaches v2', '! more deploys, wider window — the price of zero downtime'],
      metrics: { schemaVer: 'v2', compat: 'ok', phases: 5, downtime: 0 },
      task: {
        kind: 'pick', title: 'Before you drop',
        prompt: 'The contract deploy is queued: <code>ALTER TABLE users DROP COLUMN name</code>. Which of these must be true before it runs?',
        options: [
          { text: 'No query reads <code>name</code> any more: the query logs over a full business cycle show none', ok: true, why: 'A forgotten reader (a monthly report, an admin page) fails the moment the column is gone.' },
          { text: 'No deployed code writes <code>name</code>: every instance runs the release that stopped writing it', ok: true, why: 'An INSERT that still names the column errors after the drop, so the writes must go first.' },
          { text: 'A check finds no row with <code>name IS NOT NULL AND first_name IS NULL</code>', ok: true, why: 'This proves the backfill finished; dropping name before that loses the only copy of those names.' },
          { text: 'Downstream consumers (ETL jobs, CDC pipelines, views, reports) no longer reference <code>name</code>', ok: true, why: 'Things outside the app read the table too; a view or a pipeline on the column breaks just like app code.' },
          { text: 'The backfill job has been started', ok: false, why: 'Started is not finished. The drop has to wait until the backfill is done and verified.' },
          { text: 'A maintenance window is booked so the app can go offline for the drop', ok: false, why: 'The point of expand/contract is that the drop breaks no one, so no downtime is needed.' },
          { text: '<code>first_name</code> has been made <code>NOT NULL</code>', ok: false, why: 'Not needed for the drop, and wrong here: a NULL name stays NULL in first_name, so the constraint would fail.' },
        ],
        explain: 'Nothing reads it, nothing writes it, every row is migrated, and nothing outside the app depends on it. Then the drop is a non-event.',
      },
      scene: { view: 'contract', note: 'Contract: with no reader or writer on name, a later deploy drops it — users reaches v2 with zero downtime.' },
    },
    { // 5 — INSIGHT (what is backward compatible)
      chapter: 'insight', short: 'Safe changes',
      title: 'Which changes can ship on their own',
      body: [
        `Not every schema change needs the full five-phase track. The question to ask of any change is: <b>will the code that is running right now keep working against the new shape?</b> If yes, the change is <span class="term">backward compatible</span> and can ship on its own, ahead of the code that uses it. If no, it has to be split into expand and contract.`,
        `In this lab the split's own pieces fall on both sides. Adding <code>first_name</code> and <code>last_name</code> as nullable columns is safe: old code never mentions them. Dropping <code>name</code>, renaming it in place, or making <code>first_name</code> <code>NOT NULL</code> before every row and every writer fills it are not: each one breaks a query or an insert some running instance still sends.`,
        `Engines add their own fine print. In Postgres 11 and later, <code>ADD COLUMN … DEFAULT 'x'</code> with a constant default is a metadata-only change, while adding a <code>NOT NULL</code> column without a default fails on a table that has rows. <code>CREATE INDEX CONCURRENTLY</code> builds an index without blocking writes. The compatibility test is about running code; the engine notes are about locks and rewrites.`,
      ],
      callout: { kind: 'insight', text: 'Additive and optional is safe: new tables, nullable columns, constant defaults, wider types, indexes built concurrently. Anything that removes, renames, narrows or newly requires a value breaks some running code.' },
      changes: ['+ ADD first_name (nullable) · safe', '+ ADD last_name (nullable) · safe', '! DROP name while v1 runs · breaks', '! RENAME name in place · breaks'],
      metrics: { schemaVer: 'v2', compat: 'ok', phases: 5, downtime: 0 },
      beats: [
        { say: 'One question sorts every schema change: does the code running right now still work against the new shape?', show: ['the test'], para: 0,
          fx: [{ pulse: 'the test' }, { tag: ['the test', 'running code'], tone: 'info' }] },
        { say: 'Adding first_name and last_name as nullable columns is safe: old code never mentions them.', show: ['Ships on its own', 'ADD first_name', 'ADD last_name'], para: 1,
          fx: [{ sweep: ['ADD first_name', 'ADD last_name'] }, { tag: ['ADD last_name', 'safe'], tone: 'good', at: 700 }] },
        { say: 'Dropping or renaming name breaks every old instance that still selects it.', show: ['Needs expand/contract', 'DROP name', 'RENAME name'], para: 1,
          fx: [{ cross: 'DROP name' }, { cross: 'RENAME name', at: 500 }, { tag: ['RENAME name', 'breaks v1'], tone: 'bad', at: 900 }] },
        { say: 'NOT NULL before the backfill and the last old writer are done breaks inserts that leave it empty.', show: ['Needs expand/contract', 'SET first_name NOT NULL'], para: 1,
          fx: [{ pulse: 'SET first_name NOT NULL', tone: 'bad' }, { tag: ['SET first_name NOT NULL', 'too early'], tone: 'warn' }] },
        { say: 'Safe changes ship any time. Breaking ones go through expand and contract.', show: ['Ships on its own', 'Needs expand/contract'], para: 2,
          fx: [{ tint: ['Ships on its own', 'green'] }, { tint: ['Needs expand/contract', 'rose'], at: 400 }] },
      ],
      task: {
        kind: 'pick', title: 'Safe in one deploy?',
        prompt: 'Your app runs on Postgres 15 with several versions of the code live during a rollout. Which of these changes can ship on their own, ahead of any code change, without breaking the running app?',
        options: [
          { text: 'Add a nullable column <code>users.nickname</code>', ok: true, why: 'Old code never mentions it; its INSERTs leave it NULL.' },
          { text: 'Create a new table <code>user_settings</code>', ok: true, why: 'Nothing running references it yet, so nothing can break.' },
          { text: '<code>ALTER COLUMN email TYPE varchar(320)</code>, widening it from <code>varchar(255)</code>', ok: true, why: 'Every value the old code writes still fits, and Postgres widens a varchar limit without rewriting the table.' },
          { text: '<code>CREATE INDEX CONCURRENTLY</code> on <code>users(email)</code>', ok: true, why: 'Queries are unchanged and the concurrent build does not block writes.' },
          { text: 'Rename <code>users.email</code> to <code>users.email_address</code>', ok: false, why: 'Every running query that says email fails at once. A rename is the naive split in miniature.' },
          { text: 'Add <code>users.country</code> as <code>NOT NULL</code> with no default', ok: false, why: 'Postgres rejects it on a table with rows, and even on an empty table the old code’s INSERTs, which do not set country, would fail.' },
          { text: 'Narrow <code>users.bio</code> from <code>text</code> to <code>varchar(100)</code>', ok: false, why: 'Existing long values block the change, and old code that writes longer bios starts failing.' },
        ],
        explain: 'Backward compatible means the running code keeps working: additions that are optional, wider types, new indexes. Renames, removals, narrower types and new required values each need expand/contract.',
      },
      scene: { view: 'compat', note: 'The compatibility test: additive, optional changes ship on their own; removing, renaming or requiring breaks running code.' },
    },
    { // 6 — RECAP
      chapter: 'recap', short: 'Zero downtime',
      title: 'Additive first, destructive last',
      body: [
        `One rename, walked safely: <b>v1</b> had a single <code>name</code>; <b>v2</b> has <code>first_name</code> / <code>last_name</code>; and between them the table never held a shape the running app could not handle. The naive one-deploy split forces a coordinated flip and takes the app down; expand/contract spreads the change across phases so compatibility holds the whole way.`,
        `The shape generalizes to every live change that is not backward compatible: rename, split, retype, move a foreign key. Each reduces to the same track: <b>expand</b> additively, <b>transition</b> behind both versions (dual-write first, then backfill and verify), <b>contract</b> the old shape last. You trade more deploys and a temporarily messier schema for a migration that breaks no one.`,
      ],
      callout: { kind: 'insight', text: 'Backward-compatible changes can ship any time; destructive changes ship last and alone. Keep the add and the drop at opposite ends and any evolution runs with zero downtime.' },
      metrics: { schemaVer: 'v2', compat: 'ok', phases: 5, downtime: 0 },
      scene: { view: 'recap', note: 'The naive rename vs expand/contract against the same split — v2 reached with compatibility held and zero downtime.' },
    },
  ],
};
