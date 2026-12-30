/* content/expand-contract.js — "Expand / Contract Migration" as DATA. Its scene
   lives on the evolution canvas (engine/time2d.js): a schema morphs across an
   expand phase (additive, backward-compatible), a transition window where old and
   new shapes coexist and the app dual-writes, and a contract phase that removes the
   old shape later. The named, reusable generalization of schema migration. */

export const expandContractLesson = {
  id: 'expand-contract',
  title: 'Expand / Contract Migration',
  group: 'Evolution, Time & Scale',
  summary: 'Any change to a live schema — add, rename, split, retype — can be made with zero downtime by splitting it into two phases separated in time. Expand makes only additive, backward-compatible changes; later, once nothing uses the old shape, contract removes it.',
  minutes: 7,
  level: 'advanced',
  metrics: ['schemaVer', 'phases', 'breaking', 'downtime'],
  legend: [],
  goals: [
    { text: 'Any single destructive deploy risks breaking whichever side switches second', step: 0 },
    { text: 'Expand first: make only additive, backward-compatible changes', step: 1 },
    { text: 'A transition window lets old and new shapes coexist while the app dual-writes', step: 2 },
    { text: 'Contract last: drop the old shape in a later deploy, once nothing reads it', step: 3 },
    { text: 'The pattern is one named track — expand, transition, contract — for any change', step: 4 },
    { text: 'Expand/contract generalizes to add, rename, split and retype, not just columns', step: 5 },
  ],

  check: {
    q: `Release N adds the code that reads <code>full_name</code>. The backfill has finished, so the team also puts <code>DROP COLUMN name</code> into release N, which rolls out pod by pod. Is that safe?`,
    answer: 1,
    options: [
      { text: `Yes: the backfill has copied every value, so dropping <code>name</code> loses no data.`, why: `The data is safe, but the code is not. During the rollout, pods still on release N−1 read and write <code>name</code> and fail once it is gone.` },
      { text: `No: old pods still use <code>name</code> mid-rollout; drop it in a later release.`, why: `Right. Never contract in the deploy that starts using the new shape. The drop ships alone, later, once nothing reads or writes the old column.` },
      { text: `No, but only because <code>DROP COLUMN</code> rewrites a large table under a long lock.`, why: `Dropping a column is fast. The danger is code that still uses the column, which applies whatever the table’s size.` },
      { text: `Yes, as long as a trigger copies <code>name</code> into <code>full_name</code> during the rollout.`, why: `A trigger keeps the new column in sync while both exist. It cannot help old code that reads <code>name</code> after the column has been dropped.` },
    ],
  },

  steps: [
    { // 0 PROBLEM
      chapter: 'problem', short: 'One destructive deploy',
      title: 'A single destructive deploy breaks something',
      body: [
        `Every schema evolves — you add a field, rename one, split a table, change a type. The tempting move is one deploy that reshapes the data in place: <b>drop the old, add the new, flip the code, all at once</b>. Here that single deploy tries to drop <code>name</code> and add <code>full_name</code> while switching reads over in the same release.`,
        `But a deploy is never atomic across the application and the database. For a window, old code runs against the new shape, or new code runs against the old one. Whichever side switches second reads or writes a column that is not there — a <span class="term">breaking change</span> that surfaces as errors, nulls, or a maintenance outage while you take the system down to migrate.`,
      ],
      callout: { kind: 'warn', text: 'A destructive in-place change assumes app and database flip at the same instant. They never do — the laggard faces a shape it does not understand.' },
      aside: [
        { kind: 'practice', text: `This is why a <code>remove_column</code> in the same deploy as the code change is dangerous under a rolling deploy — a new pod booting against the old schema (or an old pod against the new) crashes. Tools like Rails' <code>strong_migrations</code> flag exactly this.` },
        { kind: 'gotcha', text: `The trade-off: a single destructive migration is one PR, one deploy. Expand/contract is <b>three</b> deploys plus a backfill — only worth the extra coordination when the table is live and downtime is genuinely unacceptable.` },
      ],
      metrics: { schemaVer: 'v1→v2?', phases: 1, breaking: 2, downtime: 'outage' },
      scene: { view: 'problem', note: 'One deploy drops the old and adds the new at once — whichever side switches second hits a missing column.' },
    },
    { // 1 TECHNIQUE — expand
      chapter: 'technique', short: 'Expand',
      title: 'Expand: additive, backward-compatible changes only',
      body: [
        `The pattern splits that one risky change into two phases separated in time. The first is <span class="term">expand</span>: make <b>only additive changes</b> that no existing reader or writer can notice. Add <code>full_name</code> as a new nullable column and <b>leave <code>name</code> exactly where it is</b>.`,
        `An additive change is backward-compatible <em>by construction</em>. Old code keeps reading <code>name</code> and never sees the new column; new code can begin populating <code>full_name</code>. Because nothing is removed or reshaped, the expand deploy is always safe to ship first, on its own, with zero coordination and zero downtime.`,
      ],
      callout: { kind: 'tip', text: 'Expand only adds — a new nullable column, a new table, a new optional field. Nothing breaks, so it can always deploy first and independently.' },
      aside: [
        { kind: 'practice', text: `Adding a nullable column is safe, but in older Postgres, adding one with a non-null default <em>rewrote the whole table</em> under an <code>ACCESS EXCLUSIVE</code> lock. Postgres 11+ makes a constant default metadata-only — still, add nullable, then backfill.` },
        { kind: 'gotcha', text: `"Additive" has sharp edges — adding a <code>UNIQUE</code> or <code>NOT NULL</code> constraint, or an index <em>without</em> <code>CREATE INDEX CONCURRENTLY</code>, takes a blocking lock. Expand has to be additive <b>and</b> non-blocking, not just additive.` },
      ],
      metrics: { schemaVer: 'v1+', phases: 1, breaking: 0, downtime: '0 s' },
      scene: { view: 'expand', note: 'Expand adds full_name beside name — purely additive, so every existing reader and writer stays correct.' },
    },
    { // 2 TECHNIQUE — transition
      chapter: 'technique', short: 'Transition',
      title: 'The transition window: both shapes coexist',
      body: [
        `Between expand and contract sits a <span class="term">transition window</span> where the schema carries <b>both</b> shapes at once. The application is upgraded to <b>dual-write</b> — every write lands in both <code>name</code> and <code>full_name</code> — and to <b>dual-read</b> with a fallback, so a read works whether a row was written before or after the change.`,
        `This window is what buys zero downtime. Old instances and new instances run side by side, each correct against the shape it knows, while a backfill job copies existing <code>name</code> values into <code>full_name</code>. The window stays open until the new shape is fully populated and every reader has moved onto it.`,
      ],
      callout: { kind: 'insight', text: 'In the transition window both shapes are live and the app dual-writes. Old and new code are simultaneously correct, so instances can roll over at their own pace.' },
      aside: [
        { kind: 'practice', text: `Dual-write is usually app-level, but a <code>BEFORE INSERT/UPDATE</code> trigger copying <code>name→full_name</code> catches writers you don't control. Backfill in batches (an <code>UPDATE ... WHERE id BETWEEN</code> loop) rather than one giant locking transaction.` },
        { kind: 'gotcha', text: `Backfilling millions of rows in a single <code>UPDATE</code> holds locks and bloats the WAL. <b>Chunk it, throttle it, make it resumable</b> — the backfill, not the DDL, is where transition windows actually go wrong in production.` },
      ],
      metrics: { schemaVer: 'v1+↔v2', phases: 2, breaking: 0, downtime: '0 s' },
      scene: { view: 'transition', note: 'Two app versions read and write the same table; dual-write keeps name and full_name in sync across the window.' },
    },
    { // 3 TECHNIQUE — contract
      chapter: 'technique', short: 'Contract',
      title: 'Contract: remove the old shape, later',
      body: [
        `Only once <b>nothing reads or writes the old shape</b> do you enter the <span class="term">contract</span> phase. In a separate, later deploy — hours or days after expand — drop <code>name</code>. By now every instance writes only <code>full_name</code> and every reader has cut over, so removing the old column is invisible to live traffic.`,
        `Contract is destructive, which is exactly why it is pushed to the very end and isolated in its own release. Separating the drop from the add in time is the whole trick: the add can never break a reader because the old shape is still there, and the drop can never break a reader because no one is using the old shape any more.`,
      ],
      callout: { kind: 'warn', text: 'Never contract in the deploy that starts using the new shape. Drop the old column only in a later release, after reads and writes have fully moved off it.' },
      aside: [
        { kind: 'tryit', text: `The contract deploy is tiny — <code>ALTER TABLE users DROP COLUMN name;</code> — but ship it only after a release where logs confirm <b>zero</b> reads or writes hit <code>name</code>. Gate the drop on that evidence, not on a guess.` },
        { kind: 'gotcha', text: `Dropping a column is fast, but dropping one still referenced by a <em>view</em>, a trigger, or a cached query plan errors or breaks silently. Grep the whole codebase and the database catalog before the contract deploy.` },
      ],
      metrics: { schemaVer: 'v2', phases: 3, breaking: 0, downtime: '0 s' },
      scene: { view: 'contract', note: 'A later deploy drops name once nothing uses it — reaching v2 with no coordinated flip and no downtime.' },
    },
    { // 4 RECAP-ish / the named track
      chapter: 'tradeoff', short: 'One named track',
      title: 'Expand → Transition → Contract, every time',
      body: [
        `Named as a pattern, every safe evolution walks the same three-stage track: <b>Expand</b> (additive deploy) → <b>Transition</b> (backfill, dual-write, migrate reads) → <b>Contract</b> (drop the old, later). Each arrow is an independent, reversible release; at no single step does any live instance face a shape it cannot handle.`,
        `The cost is real: one line of DDL becomes several deploys, a backfill job, and a window where the table carries a redundant shape and the code tolerates both. That coordination is the price of keeping <code>downtime</code> at zero — almost always the right trade for anything user-facing, where the alternative is an outage or data loss under live traffic.`,
      ],
      callout: { kind: 'insight', text: 'Expand/contract is a fixed choreography: additive first, destructive last, a transition of backfill and dual-write between. More deploys, zero downtime.' },
      aside: [
        { kind: 'practice', text: `This is the "parallel change" refactoring, and online-schema-change tools — <code>gh-ost</code>, <code>pt-online-schema-change</code> for MySQL — automate the same shadow-table-plus-backfill choreography for changes a plain <code>ALTER</code> would lock.` },
        { kind: 'gotcha', text: `The transition window carries a redundant shape and dual-write code that must be cleaned up. Skip the contract and you accumulate dead columns and permanent dual-write cruft — the pattern only pays off if you actually <b>finish</b> it.` },
      ],
      metrics: { schemaVer: 'v2', phases: 3, breaking: 0, downtime: '0 s' },
      scene: { view: 'track', note: 'The reusable track — expand, then transition work, then contract — each stage its own reversible deploy.' },
    },
    { // 5 RECAP
      chapter: 'recap', short: 'Any schema change',
      title: 'One pattern for add, rename, split, retype',
      body: [
        `The power of expand/contract is that it is <b>change-agnostic</b>. A rename becomes add-new + dual-write + drop-old. A split becomes add-the-two-new-tables + backfill + drop-the-one-old. A type change becomes add-a-new-typed-column + convert + drop-old. Every destructive edit is rewritten as an additive expand, a transition, and a deferred contract.`,
        `So you never reach for a one-shot destructive migration again. You ask instead: what is the additive expand, how long is the transition, and when is it safe to contract? The next lessons give the rules that make "safe to contract" provable — backward and forward compatibility between a writer and a reader.`,
      ],
      callout: { kind: 'insight', text: 'Add, rename, split, retype — all reduce to the same shape: expand additively, transition behind both versions, contract the old last.' },
      aside: [
        { kind: 'practice', text: `The same expand/contract shape governs API and event-schema evolution — add the new field, migrate consumers, remove the old — which is why schema registries enforce <code>FORWARD</code>/<code>BACKWARD</code> compatibility between a writer and a reader.` },
        { kind: 'gotcha', text: `A rename done as drop+add in one step is the textbook outage. Always decompose: add <code>full_name</code>, dual-write, backfill, cut reads over, <b>then</b> drop <code>name</code> in a later release — never collapse it back into one deploy.` },
      ],
      metrics: { schemaVer: 'v2', phases: 3, breaking: 0, downtime: '0 s' },
      scene: { view: 'recap', note: 'Expand vs Contract as the two halves of every safe change, with the full track done below.' },
    },
  ],
};
