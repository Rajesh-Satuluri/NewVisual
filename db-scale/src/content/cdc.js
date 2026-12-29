/* content/cdc.js — the "Change Data Capture" lesson, as DATA. Same shape as the
   other db-scale lessons: each step is { chapter, short, title, body[], callout,
   changes?, metrics, scene }. `scene` is a view-snapshot consumed by
   db/cdc-scene.js. */

export const cdcLesson = {
  id: 'cdc',
  title: 'CDC',
  group: 'Data-Intensive (DDIA)',
  summary: 'Turn a database’s committed writes into an ordered stream of change events — by tapping the same replication log that already records every change — and feed every downstream system from it.',
  minutes: 9,
  level: 'intermediate',
  metrics: ['events', 'lag', 'freshness', 'offset'],
  legend: ['read', 'write'],
  goals: [
    { text: 'Why dual-writing to a DB and a search index goes wrong', step: 0 },
    { text: 'Capture change at the source: the replication log / WAL', step: 1 },
    { text: 'A connector decodes each commit into a change event', step: 2 },
    { text: 'One ordered log fans out to every derived system', step: 3 },
    { text: 'The cost: pipeline lag, and why consumers must be idempotent', step: 4 },
  ],

  check: {
    q: `A team keeps a search index in sync by polling <code>updated_at</code> every minute. They switch to CDC on the database’s WAL. Which problem does that fix?`,
    answer: 2,
    options: [
      { text: `The index no longer lags behind the database at all`, why: `CDC is still asynchronous: changes are captured and applied after commit, so the index remains eventually consistent.` },
      { text: `Consumers no longer need to handle duplicate events`, why: `Connectors are at-least-once and can re-emit events after a restart, so consumers still have to apply changes idempotently.` },
      { text: `Deleted rows now reach the index instead of lingering there`, why: `Right. A deleted row has no <code>updated_at</code> to poll, but the delete is in the WAL, so CDC captures it like any other change.` },
      { text: `Events now carry the business intent, such as “withdrew 20”`, why: `CDC captures row changes (100 → 80), not intent. For business events you emit them explicitly, for example with an outbox.` },
    ],
  },

  steps: [
    { // 0 — PROBLEM
      chapter: 'problem', short: 'Dual writes',
      title: 'Writing to two systems at once is a race',
      body: [
        `Your orders live in a SQL database, but you also want them in a <span class="term">search index</span> and a <span class="term">cache</span>. The obvious fix — have the app write to all three — is a trap. The two writes are <b>not one transaction</b>: the database commit can succeed while the index write fails, or they can land in a different order on different nodes.`,
        `Worse, the app often doesn’t know <em>every</em> path that changes a row — a batch job, an admin tool, a stored procedure. Polling an <code>updated_at</code> column instead misses <b>deletes</b> entirely and always lags behind.`,
      ],
      callout: { kind: 'warn', text: 'Dual writes have no shared transaction: systems drift out of sync, and deletes and out-of-band writes are silently missed.' },
      aside: [
        { kind: 'practice', text: `The <code>updated_at</code> polling workaround is common and broken: it cannot see a row that was <code>DELETE</code>d (the row is simply gone), and its poll interval sets a hard floor on freshness.` },
        { kind: 'gotcha', text: `Dual-writing app code rarely covers <em>every</em> write path — a nightly batch job, a DBA's manual <code>UPDATE</code>, a trigger — so the index drifts from the table in ways no one notices until a user complains.` },
      ],
      metrics: { events: 0, lag: 0, freshness: 0, offset: 0 },
      scene: { view: 'dualwrite', note: 'The app writes the DB and the index separately — one can fail or reorder.' },
    },
    { // 1 — SOLUTION
      chapter: 'solution', short: 'Tap the log',
      title: 'Capture change where it is already recorded',
      body: [
        `Every durable database already keeps an authoritative, ordered record of every committed change: its <span class="term">write-ahead log</span> (the WAL, or MySQL’s binlog). It is the exact stream the database’s own <b>replicas</b> follow to stay in sync.`,
        `Change Data Capture says: don’t ask the application to re-report its writes — <b>read the log</b>. Whatever committed, in the order it committed, is right there. Nothing can slip past it, because a change that isn’t in the log never happened.`,
      ],
      callout: { kind: 'insight', text: 'The replication log is the single source of truth for “what changed, in what order.” CDC taps that log instead of trusting the app to tell every consumer.' },
      aside: [
        { kind: 'practice', text: `In <code>Postgres</code> this means enabling logical decoding: set <code>wal_level = logical</code> and read the stream with an output plugin like <code>pgoutput</code> or <code>wal2json</code>; in MySQL it is the row-format <code>binlog</code>.` },
        { kind: 'gotcha', text: `For <code>UPDATE</code>/<code>DELETE</code> to carry the old row's key, Postgres needs <code>REPLICA IDENTITY</code> set (default is the primary key; <code>FULL</code> logs the whole old row). Miss this and change events lack the key needed to apply them.` },
      ],
      changes: ['+ read the WAL / binlog', '~ no app changes needed', '+ captures inserts, updates AND deletes'],
      metrics: { events: 0, lag: 0, freshness: 0, offset: 0 },
      scene: { view: 'tap', note: 'The WAL already records every commit — CDC reads from it.' },
    },
    { // 2 — HOW IT WORKS
      chapter: 'technique', short: 'Decode',
      title: 'A connector decodes commits into events',
      body: [
        `A CDC <span class="term">connector</span> (Debezium is the common one) tails the log and decodes each committed row change into a structured <span class="term">change event</span>: <code>{op: insert|update|delete, before, after, lsn}</code>. It publishes these to an <b>event log</b> in commit order.`,
        `To catch up data that was written <em>before</em> CDC started, the connector first takes an initial <span class="term">snapshot</span> of existing rows, then switches to tailing the live log from that point — so consumers see the whole history, then every new change.`,
      ],
      callout: { kind: 'tip', text: 'Snapshot the current rows once to bootstrap, then tail the log forever. The log offset / LSN marks progress so a consumer can resume exactly where it stopped.' },
      aside: [
        { kind: 'practice', text: `<code>Debezium</code> is the de facto connector: it runs on <code>Kafka Connect</code>, takes an initial consistent snapshot, then streams changes whose <code>before</code>/<code>after</code> payloads carry the row images and the source LSN.` },
        { kind: 'gotcha', text: `The initial snapshot of a large table can take hours and hold resources; Debezium added <b>incremental snapshotting</b> (signal-based, chunked) precisely so you can bootstrap without one long blocking read.` },
      ],
      changes: ['+ snapshot existing rows', '+ decode each commit → change event', '+ publish in commit order'],
      metrics: { events: 1240, lag: 120, freshness: 180, offset: 1240 },
      scene: { view: 'decode', note: 'The connector turns WAL records into ordered change events.' },
    },
    { // 3 — HOW IT WORKS
      chapter: 'technique', short: 'Fan out',
      title: 'One stream feeds every derived system',
      body: [
        `Now the change stream is a <b>product</b>, not a point-to-point hack. The search index, the cache, a data warehouse, an analytics job — each subscribes to the same ordered log and applies events at its own pace, tracking its own <span class="term">offset</span>.`,
        `Add a new consumer tomorrow and it can replay from the start to build its view, then join live. Every derived system is now a deterministic function of the <b>one</b> log, so they can’t silently disagree.`,
      ],
      callout: { kind: 'insight', text: 'A single ordered change log lets many downstream systems stay consistent derivatives of the database — each reading at its own offset, each replayable.' },
      aside: [
        { kind: 'practice', text: `Each consumer is a Kafka consumer group tracking its own committed offset, so the search indexer can be hours behind for a backfill while the cache updater stays at the head — same topic, independent progress.` },
        { kind: 'tryit', text: `A schema registry keeps the fan-out sane: with Avro/Protobuf and <code>Confluent</code>'s 5-byte wire prefix (magic byte + schema id), every consumer can decode events and evolve schemas compatibly instead of parsing raw JSON.` },
      ],
      changes: ['+ search, cache, warehouse all subscribe', '~ each tracks its own offset', '+ new consumers replay from offset 0'],
      metrics: { events: 1240, lag: 140, freshness: 220, offset: 1240 },
      scene: { view: 'fanout', note: 'The event log fans out to every derived system, each at its own offset.' },
    },
    { // 4 — TRADE-OFF
      chapter: 'tradeoff', short: 'Lag & idempotency',
      title: 'Asynchronous means lag — and replays',
      body: [
        `CDC is asynchronous: a change is captured, published and applied after the commit, so derived systems are <b>eventually</b> consistent, trailing the database by a <span class="term">freshness</span> delay. Fine for a search index, not for “read your own write” on the same screen.`,
        `Because the connector can restart and <b>re-deliver</b> events (at-least-once), and because a replay re-reads old offsets, consumers must be <span class="term">idempotent</span> — applying the same change twice must equal applying it once. Schema changes in the source need handling too.`,
      ],
      callout: { kind: 'warn', text: 'Derived data trails the source by the pipeline’s lag, and events can be re-delivered — so every consumer must apply changes idempotently.' },
      aside: [
        { kind: 'gotcha', text: `Debezium is <b>at-least-once</b> by default: after a connector restart it can re-emit the last events before its offset commit, so a consumer that blindly <code>INSERT</code>s will duplicate rows — upsert by primary key instead.` },
        { kind: 'practice', text: `Watch the pipeline with the connector's own metric — Debezium exposes <code>MilliSecondsBehindSource</code> — which tells you how far behind the live database capture has fallen, separate from how far consumers trail Kafka.` },
      ],
      metrics: { events: 1310, lag: 350, freshness: 500, offset: 1310 },
      scene: { view: 'tradeoff', note: 'Events arrive late and may repeat — consumers absorb both.' },
    },
    { // 5 — RECAP
      chapter: 'recap', short: 'Recap',
      title: 'Tap the log, stream the change',
      body: [
        `Change Data Capture reframes a database’s writes as an <b>ordered event stream</b>: tap the WAL, decode each commit, publish to a log, and let every downstream system derive its own view from it — losslessly, in order, deletes included.`,
        `It is the practical bridge from a running OLTP database into the event-log world of <b>stream processing</b>, materialized views and data integration — the backbone of keeping many systems in sync without dual writes.`,
      ],
      callout: { kind: 'insight', text: 'CDC = tap the replication log → ordered change stream → feed all derived systems. One source of truth, many consistent views.' },
      aside: [
        { kind: 'practice', text: `This is the on-ramp to the whole derived-data world: <code>Postgres</code>/MySQL → <code>Debezium</code> → <code>Kafka</code> → stream processors and warehouses, each consuming the one ordered change log instead of dual-writing.` },
        { kind: 'gotcha', text: `CDC captures <em>row</em> changes, not application intent: the log shows a balance went 100→80, not "withdrew 20". Where consumers need the business event, emit it explicitly (the <b>outbox pattern</b>) rather than reverse-engineering it from before/after images.` },
      ],
      metrics: { events: 1310, lag: 150, freshness: 200, offset: 1310 },
      scene: { view: 'recap', note: 'One log of changes, many systems kept in sync.' },
    },
  ],
};
