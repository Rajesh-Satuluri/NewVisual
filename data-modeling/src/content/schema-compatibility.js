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
    { text: 'Some changes are safe both ways (add optional, add default); others break one or both directions', step: 3 },
    { text: 'A compatibility matrix shows which writer/reader version pairs can coexist', step: 4 },
    { text: 'Full compatibility — both directions — lets producer and consumer evolve freely', step: 5 },
  ],

  check: {
    q: `A Kafka subject uses the default BACKWARD mode. Producers will upgrade first and drop the field <code>coupon_code</code>, which existing consumers still require. The registry accepts the change. What happens during the rollout?`,
    answer: 2,
    options: [
      { text: `Nothing breaks: the registry accepted the change, so it must be compatible.`, why: `It is compatible in the BACKWARD direction only, meaning new readers can read old data. The direction this rollout needs was never checked.` },
      { text: `New consumers fail on old records that still contain the <code>coupon_code</code> field.`, why: `A new reader simply ignores the field it no longer asks for. New reader with old data is exactly the direction BACKWARD guarantees.` },
      { text: `Old consumers fail on new records that lack <code>coupon_code</code>; this rollout needed FORWARD.`, why: `Right. BACKWARD allows deletes because new readers stop asking for the field. Old readers reading new data is forward compatibility, which this change breaks.` },
      { text: `Both directions fail, because deleting any field always breaks both old and new readers.`, why: `Deleting a field is allowed under BACKWARD, so new readers are fine. Only the old-reader direction breaks.` },
    ],
  },

  steps: [
    { // 0 SETUP
      chapter: 'setup', short: 'Writer and reader drift',
      title: 'A producer and a consumer at different versions',
      body: [
        `Data outlives the code that wrote it. A <span class="term">producer</span> serializes a record under the schema it knows; a <span class="term">consumer</span> reads that record later, under the schema <em>it</em> knows — and the two are almost never on the same version at the same time. In a rollout, some services run <code>v1</code> while others already run <code>v2</code>.`,
        `So the real question of schema evolution is not "is the new schema nicer?" but "can a <code>v2</code> reader still parse a <code>v1</code> record, and can a <code>v1</code> reader still parse a <code>v2</code> record?" <span class="term">Compatibility</span> is the property that answers yes. Without it, every schema change is a coordinated, all-at-once flip — exactly what we are trying to avoid.`,
      ],
      callout: { kind: 'insight', text: 'Producer and consumer drift apart in version during any rollout. Compatibility is what lets the newer and older side keep exchanging data across that gap.' },
      aside: [
        { kind: 'practice', text: `This is the everyday reality of a <b>Kafka</b> topic: messages written by a <code>v1</code> producer sit in the log for days, and a consumer group midway through a rolling upgrade has some instances on <code>v1</code> and some on <code>v2</code> reading them at once. There is no instant where "everyone is on the new schema" — the gap is the normal state, not an edge case.` },
        { kind: 'gotcha', text: `Plain <b>JSON</b> with hand-written parsers has no compatibility model at all — "it worked in the test" is the only guarantee, and an unexpected field or a changed type surfaces as a runtime error on real traffic. The whole point of <b>Avro</b>, <b>Protobuf</b> or <b>JSON Schema</b> is turning "we were careful" into a rule a tool can check.` },
      ],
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
      aside: [
        { kind: 'practice', text: `In <b>Avro</b> this is literal: add a field with a <code>"default"</code> and the new reader can read old records — it supplies the default where the old data has nothing. <code>{ "name": "full_name", "type": "string", "default": "" }</code> is backward-compatible; drop the <code>default</code> and the registry rejects it, because old records give the reader no value to use.` },
        { kind: 'gotcha', text: `<b>Confluent Schema Registry</b>'s default mode is <code>BACKWARD</code> — and it checks only the <em>previous</em> version, not the whole history. So each step can be backward-compatible while <code>v1</code> and <code>v3</code> are not; if old producers must coexist with far-newer readers, you want <code>BACKWARD_TRANSITIVE</code>, which checks against every prior version.` },
      ],
      metrics: { compat: 'backward', breaking: 0, versions: 2 },
      scene: { view: 'backward', note: 'A v2 reader parses a v1 record: the field it added is optional, so the missing value falls back to a default.' },
    },
    { // 2 TECHNIQUE — forward
      chapter: 'technique', short: 'Forward',
      title: 'Forward-compatible: old reader, new data',
      body: [
        `<span class="term">Forward compatibility</span> is the mirror image: an <b>old reader can read new data</b> — a <code>v1</code> consumer correctly parses a record a <code>v2</code> producer wrote. You need this direction when the writer upgrades first, which is common: producers often ship ahead of the fleet of consumers reading from them.`,
        `The key move is that the old reader must <b>ignore fields it does not recognize</b>. When <code>v2</code> adds a <code>full_name</code> field, a well-built <code>v1</code> reader skips it and keeps working on the fields it knows. Protobuf goes further and <em>retains</em> unknown fields (proto3 since 3.5), so they survive a re-serialize; Avro instead resolves the writer's schema against the reader's and drops the fields the reader doesn't know. What breaks forward compatibility is removing a field the old reader still requires (with no default to fall back on), or renaming it in a format that matches fields by name.`,
      ],
      callout: { kind: 'insight', text: 'Forward compatibility rests on readers ignoring unknown fields. The old consumer skips what v2 added and still reads everything it needs.' },
      aside: [
        { kind: 'practice', text: `<b>Protobuf</b> is built for this: a field is identified by its <em>tag number</em>, not its name, and a decoder stashes any tag it doesn't recognize in "unknown fields" rather than failing. A <code>v1</code> reader parsing a <code>v2</code> message simply keeps the new field as unknown bytes — and even re-serializes them intact — so the added field survives a round-trip through old code.` },
        { kind: 'gotcha', text: `Because the identity is the number, never <em>reuse</em> a Protobuf tag: delete a field and you must <code>reserved 5;</code> that number, or a future field reusing <code>5</code> will be silently misread as the old one by any reader still on the old schema. Renaming a Protobuf field is safe (the number is unchanged); renumbering it is a breaking change in disguise.` },
      ],
      metrics: { compat: 'forward', breaking: 0, versions: 2 },
      scene: { view: 'forward', note: 'A v1 reader parses a v2 record and skips the added field it does not recognize, reading the rest.' },
    },
    { // 3 TRADEOFF — safe vs breaking rules
      chapter: 'tradeoff', short: 'Safe vs breaking',
      title: 'Which changes are safe, which break',
      body: [
        `The two directions reduce to a short rulebook. <b>Safe both ways</b>: add an <em>optional</em> field, add a field with a <em>default</em>, add an enum value carefully, widen a type that still fits. <b>Breaking in at least one direction</b>: <em>drop</em> a field old readers still require (breaks forward — <code>BACKWARD</code> alone allows deletes, since new readers simply stop asking for it), add a field with <em>no default</em> or make one newly required (breaks backward), or <em>change its type</em>.`,
        `The pattern underneath is simple — breaking changes are the ones that leave one side expecting a shape the other will not provide. A <em>rename</em> depends on the format: in schemaless JSON it is a drop plus an add and breaks both directions; Protobuf identifies fields by tag number, so a rename is wire-safe (only its JSON encoding notices); Avro matches by name, so a rename is safe only with an <code>aliases</code> entry on the reader schema. This is why the safe migration from the previous lessons is strictly additive: additive changes are the ones that stay compatible.`,
      ],
      callout: { kind: 'warn', text: 'Dropping a field old readers need breaks forward; adding one with no default breaks backward; retyping usually breaks both; a rename breaks unless the format matches by number (Protobuf) or you add an alias (Avro). If one side still expects a shape the other no longer provides, it is breaking.' },
      aside: [
        { kind: 'practice', text: `The directions are mirror rules: <code>BACKWARD</code> (new reader, old data) lets you <em>delete fields</em> and <em>add optional ones</em>; <code>FORWARD</code> (old reader, new data) lets you <em>add fields</em> and <em>delete optional ones</em>; <code>FULL</code> is the intersection — effectively only add-or-remove <em>optional</em> fields with defaults. Pick the mode from who upgrades first, not by habit.` },
        { kind: 'gotcha', text: `A <b>type change</b> that looks widening can still break a format. Avro's <em>type promotion</em> allows <code>int → long → float → double</code> in one direction only, so a reader schema can promote but a producer narrowing <code>long → int</code> is incompatible. And an Avro <em>rename</em> is safe <em>only</em> if you add an <code>"aliases"</code> entry pointing at the old name — otherwise it's a drop-plus-add that breaks both directions.` },
      ],
      metrics: { compat: 'mixed', breaking: 3, versions: 2 },
      scene: { view: 'rules', note: 'Two columns: changes SAFE both ways (add optional, add default) versus changes that BREAK a direction (drop a needed field, rename by name, retype, newly required).' },
    },
    { // 4 TECHNIQUE — the matrix
      chapter: 'technique', short: 'The matrix',
      title: 'A writer-version × reader-version matrix',
      body: [
        `Put it on a grid: writer version down one side, reader version across the top, each cell asking "can this reader parse this writer's data?" The diagonal is always fine. A <b>backward-compatible</b> change fills in the cell where a newer reader meets older data; a <b>forward-compatible</b> change fills in the cell where an older reader meets newer data.`,
        `When both off-diagonal cells are green, the change is <span class="term">fully compatible</span> and any mix of <code>v1</code>/<code>v2</code> producers and consumers can run together — the rollout order does not matter. A red cell marks a pairing you must prevent: it tells you the upgrade has to be coordinated, or the change redone additively until the cell turns green.`,
      ],
      callout: { kind: 'insight', text: 'The compatibility matrix makes the rollout concrete: every green cell is a producer/consumer pairing that can coexist, so you can deploy in any order.' },
      aside: [
        { kind: 'practice', text: `Full compatibility is what lets you drop the rollout-order rule entirely: with <code>FULL</code> on the subject, both off-diagonal cells are green, so a <code>v2</code> producer can ship before or after the consumers upgrade and the log stays readable either way. That is the standard setting for a shared <b>Kafka</b> topic many independent teams both write and read.` },
        { kind: 'gotcha', text: `The matrix only reasons about <em>serialization</em> shape. A change can be structurally compatible — a new optional <code>status</code> field the old reader ignores — yet <b>semantically</b> breaking if the producer now relies on it to mean "cancelled." Green cells prove the bytes parse, not that the two sides still agree on what the data <em>means</em>.` },
      ],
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
      aside: [
        { kind: 'tryit', text: `Check a change before you ship it, not after. Confluent exposes a dry-run endpoint — <code>POST /compatibility/subjects/&lt;subject&gt;/versions/latest</code> with the candidate schema returns <code>{ "is_compatible": true/false }</code> against the subject's policy. Wire that into CI and a breaking schema fails the build instead of the consumer.` },
        { kind: 'gotcha', text: `"Breaking changes are forbidden" is the wrong lesson — they're staged, not banned. When you genuinely must drop or retype, do it as a new subject/topic version (<code>orders-v2</code>) with the old one kept alive until every consumer migrates. Compatibility buys independent evolution; a deliberate, announced version bump is how you make a truly incompatible change safely.` },
      ],
      metrics: { compat: 'full', breaking: 0, versions: 2 },
      scene: { view: 'recap', note: 'Backward vs forward as the two guarantees, with a full-compatibility check joining a producer and consumer.' },
    },
  ],
};
