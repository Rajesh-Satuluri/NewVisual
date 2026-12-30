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
    { text: 'Expand/contract turns one rename into a sequence of safe, reversible phases', step: 2 },
    { text: 'During dual-write both shapes are live, so both app generations stay correct', step: 3 },
    { text: 'Only after reads move off name does a later deploy drop it', step: 4 },
    { text: 'Additive first, destructive last — v2 arrives with zero downtime', step: 5 },
  ],

  check: {
    q: `During the dual-write window, the new app writes both <code>name</code> and <code>first_name</code>/<code>last_name</code>. Why does it keep <em>reading</em> <code>name</code> for now?`,
    answer: 1,
    options: [
      { text: `Because the split columns are NOT NULL, so reading them fails until the backfill finishes.`, why: `The split columns are added as nullable. Reading a nullable column never fails; it just returns NULL.` },
      { text: `Rows last written by old instances, which write only <code>name</code>, have stale split columns.`, why: `Right. Reads move to the new columns only after no old instance writes <code>name</code> alone and the backfill has finished.` },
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
        `The fix is to never let the add and the drop ship together. <span class="term">Expand/contract</span> turns the rename into a sequence of independent, reversible deploys: <b>Expand</b> adds the new columns, <b>Backfill</b> copies existing rows, <b>Dual-write</b> keeps old and new in sync, <b>Migrate reads</b> cuts the app over, and <b>Contract</b> finally drops <code>name</code>.`,
        `The design trick is that the additive phase and the destructive phase are pushed to <b>opposite ends</b> of the track. Between them the table carries <em>both</em> shapes at once, so at no single step does live code face a column it cannot handle. More deploys, but every one of them is safe for all the code still running when it ships.`,
      ],
      callout: { kind: 'tip', text: 'Expand before you contract. Additive changes ship first and alone; the destructive drop ships last and alone; everything compatible happens in between.' },
      changes: ['+ Expand — add first_name / last_name', '~ Backfill — copy name into the split columns', '~ Dual-write — keep all three in sync', '~ Migrate reads — switch to the new columns', '− Contract — drop name last'],
      metrics: { schemaVer: 'v1', compat: 'ok', phases: 5, downtime: 0 },
      scene: { view: 'phases', note: 'The five-phase expand to contract track: add and drop are pushed to opposite ends so no single deploy breaks.' },
    },
    { // 3 — TECHNIQUE (dual-write)
      chapter: 'technique', short: 'Dual-write',
      title: 'The dual-write window',
      body: [
        `In the middle of the rollout the table is at <b>v1+</b>: <code>name</code> is <em>kept</em>, and <code>first_name</code> / <code>last_name</code> are added as nullable columns, backfilled from the existing <code>name</code>. The old app keeps reading and writing <code>name</code>; the new app <b>dual-writes</b> — it writes <code>name</code> <em>and</em> the split columns on every change — but keeps <em>reading</em> <code>name</code> for now, because rows last touched by an old instance still have stale split columns.`,
        `Because every instance still reads <code>name</code>, both generations of code are correct <b>at the same time</b>. The window stays open as long as it needs to: deploy the new app gradually until no old instance writes <code>name</code> alone, let the backfill finish, and only then shift reads to the split columns. Nothing is coordinated to a single instant, so nothing goes down.`,
      ],
      callout: { kind: 'insight', text: 'Dual-write is what makes the transition safe: with old and new columns both maintained, the old app and the new app can run side by side for as long as the rollout takes.' },
      changes: ['~ name kept · read & written by app v1', '+ first_name / last_name backfilled from name', '+ app v2 dual-writes all three columns', '? window open until every reader moves on'],
      metrics: { schemaVer: 'v1+', compat: 'both', phases: 5, downtime: 0 },
      scene: { view: 'dualwrite', note: 'Transition at v1+: name kept, split columns backfilled, app v2 dual-writes — both app generations stay correct.' },
    },
    { // 4 — TRADEOFF (contract)
      chapter: 'tradeoff', short: 'Contract',
      title: 'Contract: drop name, last and alone',
      body: [
        `Once every app instance reads <code>first_name</code> / <code>last_name</code> and nothing selects <code>name</code> any more, the old column is dead weight. <b>Contract</b> is the destructive phase: a later, separate deploy that drops <code>name</code> and takes the table to <b>v2</b>. It is isolated on purpose — nothing else ships with it.`,
        `This is the real cost of the pattern: the schema is <em>messier for a while</em> — three columns where you wanted two — and the rename takes several deploys instead of one. The trade is deliberate: you pay in extra releases and a wider transition window to buy <b>zero downtime</b>. Because no reader or writer touches <code>name</code> at contract time, the drop breaks no one.`,
      ],
      callout: { kind: 'warn', text: 'Contract is safe only because it is last. Drop the old column before reads have moved off it and you are back to the naive break — the ordering is the whole guarantee.' },
      changes: ['~ reads fully on first_name / last_name', '− name DROP (later, isolated deploy)', '+ users reaches v2', '! more deploys, wider window — the price of zero downtime'],
      metrics: { schemaVer: 'v2', compat: 'ok', phases: 5, downtime: 0 },
      scene: { view: 'contract', note: 'Contract: with no reader on name, a later deploy drops it — users reaches v2 with zero downtime.' },
    },
    { // 5 — RECAP
      chapter: 'recap', short: 'Zero downtime',
      title: 'Additive first, destructive last',
      body: [
        `One rename, walked safely: <b>v1</b> had a single <code>name</code>; <b>v2</b> has <code>first_name</code> / <code>last_name</code>; and between them the table never held a shape the running app could not handle. The naive one-deploy split forces a coordinated flip and takes the app down; expand/contract spreads the change across phases so compatibility holds the whole way.`,
        `The shape generalizes to every live change — add a column, rename, split, retype, move a foreign key. Each reduces to the same track: <b>expand</b> additively, <b>transition</b> behind both versions with backfill and dual-write, <b>contract</b> the old shape last. You trade more deploys and a temporarily messier schema for a migration that breaks no one.`,
      ],
      callout: { kind: 'insight', text: 'Backward-compatible changes can ship any time; destructive changes ship last and alone. Keep the add and the drop at opposite ends and any evolution runs with zero downtime.' },
      metrics: { schemaVer: 'v2', compat: 'ok', phases: 5, downtime: 0 },
      scene: { view: 'recap', note: 'The naive rename vs expand/contract against the same split — v2 reached with compatibility held and zero downtime.' },
    },
  ],
};
