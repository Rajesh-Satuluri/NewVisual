/* content/modern-data-systems.js — the "Modern Data Systems" capstone lesson,
   as DATA. Same shape as the other db-scale lessons: each step is
   { chapter, short, title, body[], callout, changes?, metrics, scene }.
   `scene` is a view-snapshot consumed by db/modern-data-systems-scene.js. */

export const modernDataSystemsLesson = {
  id: 'modern-data-systems',
  title: 'Modern Data Systems',
  group: 'Data-Intensive (DDIA)',
  summary: 'No single database does everything. Real systems compose specialized engines — OLTP, logs, batch, stream, OLAP, search, cache — around an event-log backbone that keeps them in sync.',
  minutes: 9,
  level: 'advanced',
  metrics: ['throughput', 'latency', 'availability', 'freshness'],
  legend: ['read', 'write'],
  goals: [
    { text: 'Why no one database can serve every workload', step: 0 },
    { text: 'The layered reference architecture', step: 1 },
    { text: 'An event log as the integration backbone', step: 2 },
    { text: 'Batch vs stream processing side by side', step: 3 },
    { text: 'The complexity cost of composing systems', step: 4 },
  ],

  check: {
    q: `Postgres is the source of truth, Debezium streams its changes into Kafka, and both Elasticsearch and Redis consume them. The search consumer falls 20 minutes behind. What happens?`,
    answer: 3,
    options: [
      { text: `Checkout writes to Postgres slow down until search catches up`, why: `The log decouples producers from consumers: the source commits at its own pace whatever a downstream store is doing.` },
      { text: `Kafka drops the events search has not read yet, so the index must be rebuilt`, why: `The log is durable and replayable: unread events wait in it, and nothing is dropped because one consumer is slow.` },
      { text: `Redis also falls 20 minutes behind, since all consumers share one position in the log`, why: `Each consumer reads at its own offset, so the cache keeps up even while the search indexer lags.` },
      { text: `Search shows results up to 20 minutes stale, then catches up from its offset`, why: `Right. Derived stores are eventually consistent with the source: a lagging consumer serves stale data silently and catches up from where it left off.` },
    ],
  },

  steps: [
    { // 0 — PROBLEM
      chapter: 'problem', short: 'No silver bullet',
      title: 'One database can’t do everything',
      body: [
        `A real product needs fast point writes (checkout), huge analytical scans (dashboards), full-text <span class="term">search</span>, a low-latency <span class="term">cache</span>, and streaming features — all at once. No single engine is best at all of these: an OLTP row store is terrible at column scans, a warehouse is terrible at single-row updates.`,
        `So teams reach for several specialized systems. The danger is wiring them together ad-hoc — each app dual-writing to the database <em>and</em> the cache <em>and</em> the search index — until nobody knows which copy is correct.`,
      ],
      callout: { kind: 'warn', text: 'Dual-writing the same change into many stores from application code drifts out of sync the first time one write fails. You need one source of truth and a disciplined way to derive the rest.' },
      aside: [
        { kind: 'practice', text: `The engines really are specialized: an OLTP row store (Postgres, MySQL) reads whole rows by primary key fast, while a column store (<span class="term">ClickHouse</span>, BigQuery) reads a few columns across billions of rows fast. Neither is "better" — they're built for opposite access patterns.` },
        { kind: 'gotcha', text: `Dual writes have no transaction spanning the stores: there is no atomic commit across Postgres and Elasticsearch, so a crash between the two writes leaves them inconsistent with no automatic rollback. This is the exact failure CDC-from-one-log is designed to remove.` },
      ],
      metrics: { throughput: 5, latency: 120, availability: 95, freshness: 900 },
      scene: { view: 'tangle', note: 'One app dual-writing to five stores — a tangle with no single source of truth.' },
    },
    { // 1 — SOLUTION
      chapter: 'solution', short: 'Layered stack',
      title: 'A layered reference architecture',
      body: [
        `Instead of a mesh, arrange the pieces into <b>layers</b>, each doing one job well. <span class="term">Ingestion</span> captures writes at the OLTP store and emits change events. A durable <span class="term">log backbone</span> transports them. <span class="term">Processing</span> (batch and stream) reshapes the data. <span class="term">Serving</span> stores — OLAP, search, cache, materialized views — are each <em>derived</em> from the log.`,
        `Every serving store is a <b>consumer</b> of the same ordered stream of changes, so they all trace back to one source of truth. This is the shape of the “modern data stack.”`,
      ],
      callout: { kind: 'insight', text: 'Separate the write path from the read paths. Writes land once, in the source of truth; every other store is derived from the change stream, never written directly by apps.' },
      aside: [
        { kind: 'practice', text: `This is the "modern data stack" in the wild: writes land in Postgres, a CDC tool (<span class="term">Debezium</span>, Fivetran) streams changes into Kafka, dbt or Spark reshapes them, and they land in <span class="term">Snowflake</span> for analytics and Elasticsearch for search — all derived, none dual-written.` },
        { kind: 'gotcha', text: `One-way flow is a discipline, not a guardrail the tools enforce. Nothing stops a developer from writing straight to the cache or search index "just this once" — and that single back-channel reintroduces the drift the architecture was meant to kill.` },
      ],
      changes: ['+ ingestion → log → processing → serving', '+ one source of truth', '~ serving stores become derived views'],
      metrics: { throughput: 40, latency: 40, availability: 99, freshness: 300 },
      scene: { view: 'layers', note: 'Four layers: ingest, log backbone, process, serve — data flows one way.' },
    },
    { // 2 — HOW IT WORKS
      chapter: 'technique', short: 'Log backbone',
      title: 'The event log ties it all together',
      body: [
        `At the centre sits a durable, ordered, replayable <span class="term">event log</span> (think Kafka). The OLTP database’s <span class="term">CDC</span> feed appends every committed change as an event. Downstream, each system subscribes and keeps its own copy up to date at its own pace.`,
        `Because the log is replayable, adding a brand-new store — a new search index, a new warehouse — just means replaying history into it. No app code changes; no risky dual-write. The log is the integration point.`,
      ],
      callout: { kind: 'insight', text: 'An ordered, replayable log decouples producers from consumers. New derived stores bootstrap by replaying the log; a lagging consumer simply catches up from its offset.' },
      aside: [
        { kind: 'practice', text: `CDC reads the database's own replication log, not the tables: <span class="term">Debezium</span> tails the MySQL binlog or the Postgres WAL, so it captures every committed change in commit order with no polling and no load on the application queries.` },
        { kind: 'gotcha', text: `The log backbone centralizes risk too — it is now a critical dependency every store leans on. You must run Kafka replicated across brokers and watch <b>consumer lag</b> per store, because a backed-up consumer means that serving store is silently serving stale data.` },
      ],
      changes: ['+ CDC appends every change to the log', '+ consumers read at independent offsets', '+ replay bootstraps any new store'],
      metrics: { throughput: 120, latency: 25, availability: 99, freshness: 120 },
      scene: { view: 'backbone', note: 'CDC feeds the log; OLAP, search and cache each consume at their own offset.' },
    },
    { // 3 — HOW IT WORKS
      chapter: 'technique', short: 'Batch & stream',
      title: 'Batch for depth, stream for speed',
      body: [
        `Two processing styles read the same data. <span class="term">Batch</span> jobs run over large bounded snapshots — nightly reprocessing, model training, backfills — maximizing <b>throughput</b> and allowing full recomputation. <span class="term">Stream</span> jobs run continuously over the live log — maximizing <b>freshness</b> for real-time features and alerts.`,
        `Both derive outputs from the same source of truth, so a streaming result and a batch result of the same metric agree. Pick batch when correctness-by-recompute matters, stream when latency matters — often you run both.`,
      ],
      callout: { kind: 'tip', text: 'Batch and stream are not rivals: batch gives cheap, exact, replayable recomputation; stream gives low latency. Deriving both from one log keeps their answers consistent.' },
      aside: [
        { kind: 'practice', text: `The <b>Kappa architecture</b> pushes this further: run <em>only</em> streaming code, and do a "batch" recompute by replaying the retained log through the same streaming job — one codebase instead of the Lambda architecture's duplicated batch and speed layers.` },
        { kind: 'gotcha', text: `"Their answers agree" holds only if both paths use <span class="term">event time</span> and the same windowing. A streaming job keyed on processing time and a batch job keyed on event time will disagree on counts near window boundaries, and reconciling them is genuinely hard.` },
      ],
      metrics: { throughput: 200, latency: 15, availability: 99, freshness: 60 },
      scene: { view: 'process', note: 'The same log feeds a high-throughput batch job and a low-latency stream job.' },
    },
    { // 4 — TRADE-OFF
      chapter: 'tradeoff', short: 'Complexity',
      title: 'Power, paid for in complexity',
      body: [
        `Composing specialized systems buys flexibility and scale — but every box is one more thing to deploy, monitor, secure and keep schema-compatible. Derived stores are <b>eventually consistent</b> with the source, so a reader may briefly see stale search results or a lagging cache.`,
        `The discipline: keep only the systems the requirements justify, make data <em>immutable and replayable</em> so mistakes are recoverable, and treat every derived store as disposable — rebuildable from the log. Simplicity is a feature.`,
      ],
      callout: { kind: 'warn', text: 'More systems means more failure modes, more lag between stores, and harder governance. Add an engine only when a real workload needs it; keep the architecture as small as the problem allows.' },
      aside: [
        { kind: 'practice', text: `Schema compatibility is the quiet tax: a <span class="term">schema registry</span> (Avro/Protobuf) enforces that a producer's change stays readable by every downstream consumer, so one team renaming a field can't silently break the search indexer three systems away.` },
        { kind: 'gotcha', text: `"Treat every derived store as disposable" only works if you actually test the rebuild. A view that has never been rebuilt from the log — because retention expired, or the replay job rotted — is not disposable; it's a single point of failure you only discover during an outage.` },
      ],
      changes: ['+ flexibility, scale, right tool per job', '− operational & governance complexity', '~ derived stores lag the source'],
      metrics: { throughput: 200, latency: 15, availability: 97, freshness: 200 },
      scene: { view: 'cost', note: 'Each added engine adds power — and a new box to run and a new place to lag.' },
    },
    { // 5 — RECAP
      chapter: 'recap', short: 'Recap',
      title: 'Compose around a source of truth',
      body: [
        `Modern data systems don’t pick one database — they <b>compose</b> many, each best at one job, around a replayable event-log backbone. Writes land once in the source of truth; OLAP, search, cache and materialized views are all derived from the same change stream.`,
        `Every concept in this course snaps in here: storage engines back each store, WAL and replication make them durable, partitioning and quorums make them scale and survive failure, and CDC + logs stitch them together. That’s how data systems are built at scale.`,
      ],
      callout: { kind: 'insight', text: 'Separate write and read paths, derive everything from an ordered log, favor immutability and replay, and design for failure and scale. The whole course assembles into this picture.' },
      aside: [
        { kind: 'practice', text: `Real systems rarely build all of this bespoke — they lean on managed pieces: <span class="term">Kafka</span> (or Confluent Cloud) for the backbone, <span class="term">Flink</span> or Spark for processing, Snowflake/ClickHouse for OLAP, Elasticsearch for search, Redis for cache. The architecture is a pattern for wiring them, not a product.` },
        { kind: 'gotcha', text: `The composed architecture is the right answer at scale, but it is over-engineering for most apps. A single Postgres happily serves OLTP, JSONB documents, full-text search and even queue-like workloads for a long time — reach for the log backbone when one box genuinely can't keep up, not before.` },
      ],
      metrics: { throughput: 180, latency: 20, availability: 99, freshness: 100 },
      scene: { view: 'recap', note: 'One source of truth, a log backbone, many derived serving stores — composed, not monolithic.' },
    },
  ],
};
