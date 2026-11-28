/* content/schema-compatibility.js — "Backward / Forward Compatibility" as DATA.
   Its scene lives on the evolution canvas (engine/time2d.js): a producer box and a
   consumer box at different versions, connected, with the rules that keep a schema
   change safe between a writer and a reader who upgrade at different times. */

export const schemaCompatibilityLesson = {
  id: 'schema-compatibility',
  title: 'Backward / Forward Compatibility',
  group: 'Evolution, Time & Scale',
  summary: 'A schema change is safe only when a producer and a consumer at different versions can still exchange data. Backward compatibility lets a new reader read old data; forward compatibility lets an old reader read new data; together they let the two sides evolve independently.',
  minutes: 7,
  level: 'advanced',
  metrics: ['compat', 'breaking', 'versions'],
  legend: [],
  goals: [
    { text: 'A producer writes data and a consumer reads it, each at its own version', step: 0 },
    { text: 'Backward-compatible: a new reader can still read data written at the old version', step: 1 },
    { text: 'Forward-compatible: an old reader can read new data by ignoring unknown fields', step: 2 },
    { text: 'Some changes are safe (add optional, add default); others break required fields', step: 3 },
    { text: 'A compatibility matrix shows which writer/reader version pairs can coexist', step: 4 },
    { text: 'Full compatibility — both directions — lets producer and consumer evolve freely', step: 5 },
  ],

  steps: [
    { // 0 SETUP
      chapter: 'setup', short: 'Writer and reader drift',
      title: 'A producer and a consumer at different versions',
      body: [
        `Data outlives the code that wrote it. A <span class="term">producer</span> serializes a record under the schema it knows; a <span class="term">consumer</span> reads that record later, under the schema <em>it</em> knows — and the two are almost never on the same version at the same time. In a rollout, some services run <code>v1</code> while others already run <code>v2</code>.`,
        `So the real question of schema evolution is not "is the new schema nicer?" but "can a <code>v2</code> reader still parse a <code>v1</code> record, and can a <code>v1</code> reader still parse a <code>v2</code> record?" <span class="term">Compatibility</span> is the property that answers yes. Without it, every schema change is a coordinated, all-at-once flip — exactly what we are trying to avoid.`,
      ],
      callout: { kind: 'insight', text: 'Producer and consumer drift apart in version during any rollout. Compatibility is what lets the newer and older side keep exchanging data across that gap.' },
      metrics: { compat: 'none?', breaking: 0, versions: 2 },
      scene: { view: 'setup', note: 'A producer at v2 and a consumer at v1, connected — they drift in version and still have to exchange data.' },
    },
    { // 1 TECHNIQUE — backward
      chapter: 'technique', short: 'Backward',
      title: 'Backward-compatible: new reader, old data',
      body: [
        `<span class="term">Backward compatibility</span> means a <b>new reader can read old data</b> — a <code>v2</code> consumer correctly parses a record a <code>v1</code> producer wrote. This is the direction you need when you upgrade the reader first, or when old records still sit in a log, a topic, or a table long after the writer moved on.`,
        `The safe moves are additive from the reader's point of view: <b>add an optional field</b> (old records simply lack it, so the reader uses a default), or <b>add an enum value the reader already tolerates</b>. What breaks backward compatibility is <em>requiring</em> something old data never had — a new required field with no default makes every old record unreadable.`,
      ],
      callout: { kind: 'tip', text: 'Backward-compatible changes add optional fields with defaults. The new reader fills the gap old data left; nothing it needs is missing.' },
      metrics: { compat: 'backward', breaking: 0, versions: 2 },
      scene: { view: 'backward', note: 'A v2 reader parses a v1 record: the field it added is optional, so the missing value falls back to a default.' },
    },
    { // 2 TECHNIQUE — forward
      chapter: 'technique', short: 'Forward',
      title: 'Forward-compatible: old reader, new data',
      body: [
        `<span class="term">Forward compatibility</span> is the mirror image: an <b>old reader can read new data</b> — a <code>v1</code> consumer correctly parses a record a <code>v2</code> producer wrote. You need this direction when the writer upgrades first, which is common: producers often ship ahead of the fleet of consumers reading from them.`,
        `The key move is that the old reader must <b>ignore fields it does not recognize</b>. When <code>v2</code> adds a <code>full_name</code> field, a well-built <code>v1</code> reader skips it and keeps working on the fields it knows. Formats like Protobuf and Avro preserve unknown fields on purpose. What breaks forward compatibility is removing or renaming a field the old reader still expects.`,
      ],
      callout: { kind: 'insight', text: 'Forward compatibility rests on readers ignoring unknown fields. The old consumer skips what v2 added and still reads everything it needs.' },
      metrics: { compat: 'forward', breaking: 0, versions: 2 },
      scene: { view: 'forward', note: 'A v1 reader parses a v2 record and skips the added field it does not recognize, reading the rest.' },
    },
    { // 3 TRADEOFF — safe vs breaking rules
      chapter: 'tradeoff', short: 'Safe vs breaking',
      title: 'Which changes are safe, which break',
      body: [
        `The two directions reduce to a short rulebook. <b>Safe</b> changes keep both sides working: add an <em>optional</em> field, add a field with a <em>default</em>, add an enum value carefully, widen a type that still fits. <b>Breaking</b> changes do not: <em>drop</em> a required field, <em>rename</em> a field, <em>change its type</em>, or make a field newly required.`,
        `The pattern underneath is simple — breaking changes are the ones that leave one side expecting a shape the other will not provide. A rename is just a drop plus an add, so it breaks both directions at once. This is why the safe migration from the previous lessons is strictly additive: additive changes are the ones that stay compatible.`,
      ],
      callout: { kind: 'warn', text: 'Dropping a required field, renaming, or retyping breaks compatibility. If a change removes or reshapes something one side still expects, it is breaking.' },
      metrics: { compat: 'mixed', breaking: 3, versions: 2 },
      scene: { view: 'rules', note: 'Two columns: SAFE changes (add optional, add default) versus BREAKING changes (drop required, rename, retype).' },
    },
    { // 4 TECHNIQUE — the matrix
      chapter: 'technique', short: 'The matrix',
      title: 'A writer-version × reader-version matrix',
      body: [
        `Put it on a grid: writer version down one side, reader version across the top, each cell asking "can this reader parse this writer's data?" The diagonal is always fine. A <b>backward-compatible</b> change fills in the cell where a newer reader meets older data; a <b>forward-compatible</b> change fills in the cell where an older reader meets newer data.`,
        `When both off-diagonal cells are green, the change is <span class="term">fully compatible</span> and any mix of <code>v1</code>/<code>v2</code> producers and consumers can run together — the rollout order does not matter. A red cell marks a pairing you must prevent: it tells you the upgrade has to be coordinated, or the change redone additively until the cell turns green.`,
      ],
      callout: { kind: 'insight', text: 'The compatibility matrix makes the rollout concrete: every green cell is a producer/consumer pairing that can coexist, so you can deploy in any order.' },
      metrics: { compat: 'full', breaking: 0, versions: 2 },
      scene: { view: 'matrix', note: 'A 2×2 grid of writer × reader versions — green where the pairing parses, red where it breaks.' },
    },
    { // 5 RECAP
      chapter: 'recap', short: 'Full compatibility',
      title: 'Both directions let both sides evolve freely',
      body: [
        `<span class="term">Backward</span> lets a new reader read old data; <span class="term">forward</span> lets an old reader read new data; <span class="term">full</span> is both at once. Full compatibility is the goal because it removes all coordination: producers and consumers upgrade in any order, old records stay readable forever, and new records are readable by services that have not caught up yet.`,
        `You get there by keeping every change additive and optional — exactly the expand side of expand/contract. Breaking changes are not forbidden, but they must be staged behind a compatible transition and a version bump, never shipped as a surprise. The next lesson gives each version an identity and a registry that <em>enforces</em> these rules automatically.`,
      ],
      callout: { kind: 'insight', text: 'Full compatibility — backward and forward — means version order never matters. Keep changes additive and optional and the two sides evolve independently.' },
      metrics: { compat: 'full', breaking: 0, versions: 2 },
      scene: { view: 'recap', note: 'Backward vs forward as the two guarantees, with a full-compatibility check joining a producer and consumer.' },
    },
  ],
};
