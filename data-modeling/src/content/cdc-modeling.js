/* content/cdc-modeling.js — "Change Data Capture Modeling" as DATA. Its scene lives
   on the evolution canvas (engine/time2d.js): the database's change log as an
   append-only stream of I/U/D events that flow from a source to downstream targets. */

export const cdcModelingLesson = {
  id: 'cdc-modeling',
  title: 'Change Data Capture Modeling',
  group: 'Evolution, Time & Scale',
  summary: 'Change Data Capture turns a database’s own transaction log into a stream of row-level insert/update/delete events. Downstream systems consume that ordered feed to stay in sync, instead of re-scanning the whole source on a schedule.',
  minutes: 8,
  level: 'advanced',
  metrics: ['events', 'lag', 'offset'],
  legend: [],
  goals: [
    { text: 'Downstream copies (warehouse, cache, search) must track a changing source', step: 0 },
    { text: 'Polling the whole table is heavy, slow, and misses intermediate changes', step: 1 },
    { text: 'The transaction log already records every change as an ordered event', step: 2 },
    { text: 'CDC streams those insert/update/delete events to each consumer', step: 3 },
    { text: 'You must model ordering, deletes as tombstones, and schema drift', step: 4 },
    { text: 'Read the log, not the table: an ordered change feed keeps targets in sync', step: 5 },
  ],

  check: {
    q: `A job polls <code>WHERE updated_at &gt; :last</code> every 15 minutes to sync orders into a search index. Orders that were hard-deleted keep showing up in search. Why, and what would log-based CDC change?`,
    answer: 2,
    options: [
      { text: `The interval is too long; polling every minute would catch the deletes.`, why: `A deleted row is no longer there to be returned, however often you poll. Polling more often only shortens the lag for rows that still exist.` },
      { text: `<code>updated_at</code> has no index, so the poll silently skips some changed rows.`, why: `A missing index makes the poll slow, not incomplete. Deleted rows are missed because they are gone from the table.` },
      { text: `Deleted rows never match the poll; CDC reads each delete from the log as an event.`, why: `Right. Polling samples current state, so deletes leave no trace in it. The transaction log records every delete, and the consumer applies the tombstone.` },
      { text: `The index applies changes out of order; topics should be partitioned by primary key.`, why: `Ordering is a concern for a CDC stream. This job only ever receives rows that still exist, so the deletes are missing, not out of order.` },
    ],
  },

  steps: [
    { // 0 SETUP
      chapter: 'setup', short: 'Keeping copies in sync',
      title: 'Downstream systems must follow a changing source',
      body: [
        `A row in the OLTP <code>orders</code> table rarely lives alone. The same data is needed in a <b>warehouse</b> for analytics, a <b>cache</b> for fast reads, a <b>search index</b> for lookup. Each is a <span class="term">derived copy</span> that must reflect changes to the source — ideally within seconds, not a day later.`,
        `The modeling question is: <em>how does a change to <code>orders</code> reach all those copies?</em> The source is mutating continuously under transactions; the copies need a faithful, timely view. Getting this wrong means dashboards, caches and search drift out of agreement with the system of record.`,
      ],
      callout: { kind: 'insight', text: 'Most data is copied several times over. The hard part is keeping every derived copy consistent with a source that never stops changing.' },
      aside: [
        { kind: 'practice', text: `These derived copies are the real sinks of a CDC pipeline: <span class="term">Debezium</span> → <span class="term">Kafka</span> → <code>Snowflake</code>, <code>Elasticsearch</code>, or a Redis cache via <span class="term">Kafka&nbsp;Connect</span>. One source log fans out to many connectors.` },
        { kind: 'gotcha', text: `Every derived copy is <b>eventually consistent</b> with the source — a read against the cache or warehouse can lag the OLTP row by the pipeline's end-to-end latency. Fine for analytics; wrong for <em>read-your-writes</em>, where the user expects their own change back instantly.` },
      ],
      metrics: { events: 0, lag: 0, offset: 0 },
      scene: { view: 'source', note: 'One OLTP source feeds several derived copies — warehouse, cache, search — each of which must track its changes.' },
    },
    { // 1 PROBLEM
      chapter: 'problem', short: 'Polling is lossy',
      title: 'Re-scanning on a schedule is heavy and lossy',
      body: [
        `The naive sync is <b>polling</b>: every N minutes, query the source for rows changed since last time (<code>WHERE updated_at &gt; :last</code>) and re-apply them. It is simple but has three faults. It is <b>heavy</b> — a full or large scan of a hot table on every cycle. It is <b>laggy</b> — changes wait up to a whole interval to propagate.`,
        `Worst, it is <b>lossy</b>: between two polls a row can change several times, and polling sees only the <em>final</em> state. The intermediate values — and crucially, any <b>deletes</b> (a deleted row simply vanishes from the query, so the copy never learns to remove it) — are missed entirely. Polling samples the state; it does not capture the changes.`,
      ],
      callout: { kind: 'warn', text: 'Polling reads the current state on a timer. It misses every intermediate change between polls, and deleted rows silently never arrive.' },
      aside: [
        { kind: 'practice', text: `<span class="term">Fivetran</span> and <span class="term">Airbyte</span> incremental connectors often poll with a cursor (<code>updated_at</code> or a sequence). Easy to set up, but they inherit exactly these faults — missed intermediate states and invisible hard deletes — unless configured for log-based CDC.` },
        { kind: 'gotcha', text: `<code>WHERE updated_at &gt; :last</code> misses any row whose <code>updated_at</code> isn't bumped (raw SQL, bulk loads) and <b>every hard <code>DELETE</code></b>. Soft-delete flags patch the delete problem, but only if <em>every</em> writer cooperates — one that doesn't reopens the hole.` },
      ],
      metrics: { events: 0, lag: 900, offset: 0 },
      scene: { view: 'polling', note: 'Polling re-scans the source each interval and sees only the latest value — intermediate changes and deletes are lost.' },
    },
    { // 2 TECHNIQUE — the log
      chapter: 'technique', short: 'The log already has it',
      title: 'The transaction log is an ordered change stream',
      body: [
        `The database is <b>already</b> recording every change. Its write-ahead / transaction log (Postgres WAL, MySQL binlog) is an <span class="term">append-only</span>, totally-ordered record of every insert, update and delete, written before the change is acknowledged — that is how the database itself recovers after a crash.`,
        `Change Data Capture reads <em>that log</em>. Each entry becomes a structured event: an operation (<code>I</code>/<code>U</code>/<code>D</code>), the primary key, the new values (and often the old ones), and a <b>log position</b> (<code>offset</code> / LSN) that gives a global order. No scanning, no <code>updated_at</code> column, nothing missed — the log is a complete, ordered history of the table by construction.`,
      ],
      callout: { kind: 'insight', text: 'CDC does not query the table — it tails the write-ahead log the database already keeps. Every change is there, in order, including deletes.' },
      aside: [
        { kind: 'practice', text: `Debezium reads the Postgres WAL through <em>logical replication</em> — a replication slot plus an output plugin like <code>pgoutput</code> — and the MySQL binlog in <code>ROW</code> mode. No <code>updated_at</code> column, no scan load on the table itself.` },
        { kind: 'gotcha', text: `A Postgres replication slot <b>pins WAL</b> until the consumer acks it. If Debezium is down, WAL piles up and can fill the disk — monitor <code>pg_replication_slots</code> lag and never leave an abandoned slot behind, or the source database stalls.` },
      ],
      metrics: { events: 5, lag: 50, offset: 5 },
      scene: { view: 'log', note: 'The transaction log as an append-only feed of I/U/D events, each with a primary key and a monotonic log offset.' },
    },
    { // 3 TECHNIQUE — the stream
      chapter: 'technique', short: 'Stream to consumers',
      title: 'Stream the change events to every consumer',
      body: [
        `A CDC connector (Debezium is the common one) tails the log and publishes each change as a message, usually onto a log-structured broker like Kafka. Every consumer — warehouse, cache, search — <b>subscribes to the same ordered stream</b> and applies events in offset order, each tracking its own position so it can resume exactly where it left off.`,
        `This flips the sync model. Instead of each target pulling the whole table, the source <b>pushes a feed of deltas</b>; a target applies only what actually changed, in the order it happened, within seconds. The same stream fans out to any number of consumers without adding load to the source database beyond a single log reader.`,
      ],
      callout: { kind: 'tip', text: 'One log reader, many subscribers. Each consumer replays the ordered event stream from its own offset and applies only the deltas.' },
      aside: [
        { kind: 'practice', text: `Debezium publishes one Kafka topic per table; each message is keyed by primary key and carries <code>before</code>/<code>after</code> images plus an <code>op</code> of <code>c</code>/<code>u</code>/<code>d</code>/<code>r</code>. Consumers track offsets, so a restarted sink resumes exactly where it stopped.` },
        { kind: 'tryit', text: `Add Kafka Connect's <code>ExtractNewRecordState</code> SMT to flatten Debezium's envelope down to just the row — and a null-value <em>tombstone</em> for deletes. Most sink connectors expect that flattened shape rather than the full change envelope.` },
      ],
      metrics: { events: 5, lag: 50, offset: 5 },
      scene: { view: 'stream', note: 'The CDC connector tails the log and streams I/U/D events to each consumer, which applies them in offset order.' },
    },
    { // 4 TRADEOFF
      chapter: 'tradeoff', short: 'What you must model',
      title: 'Ordering, tombstones, and schema drift',
      body: [
        `CDC moves work from scanning to <b>event modeling</b>, and three things need deliberate design. <b>Ordering</b>: events must be applied per key in log order, or a stale update overwrites a newer one — brokers preserve order only within a partition, so you usually partition by primary key. <b>Deletes</b>: a delete becomes a <span class="term">tombstone</span> event the consumer must honour, not an absence it has to infer.`,
        `<b>Schema drift</b>: when the source table changes shape (the earlier migration lessons), the event schema changes with it, and every consumer must keep reading both old and new — which is exactly why CDC pipelines lean on a <b>schema registry</b> and compatibility rules. Handle those and the feed is faithful; ignore them and the copies corrupt subtly over time.`,
      ],
      callout: { kind: 'warn', text: 'A change stream is only as good as its contracts: per-key ordering, explicit delete tombstones, and a compatible evolving event schema.' },
      aside: [
        { kind: 'practice', text: `Partition Kafka topics by primary key so all events for one row stay ordered on one partition. Debezium emits a null-value <span class="term">tombstone</span> on delete, which Kafka <em>log compaction</em> then uses to drop that key from the topic entirely.` },
        { kind: 'gotcha', text: `Schema drift is the silent killer — wire up <span class="term">Confluent Schema Registry</span> with <code>FULL</code> compatibility — <code>FORWARD</code> is what stops a new column breaking old consumers, <code>BACKWARD</code> what lets new consumers replay old events. An unregistered breaking change corrupts sinks one event at a time, with no error at the source.` },
      ],
      metrics: { events: 6, lag: 50, offset: 6 },
      scene: { view: 'concerns', note: 'The three things a CDC model must get right: per-key ordering, deletes as tombstones, and an evolving event schema.' },
    },
    { // 5 RECAP
      chapter: 'recap', short: 'Read the log',
      title: 'Capture changes, don’t re-read state',
      body: [
        `Change Data Capture reframes synchronization: stop <b>polling the table for its current state</b> and start <b>consuming the log of what changed</b>. The database's own transaction log is an ordered, complete, append-only record of every insert, update and delete; CDC turns it into a stream of events that downstream copies replay to stay in sync within seconds.`,
        `Model it as a stream, not a snapshot: events carry an operation, a key, values and an <code>offset</code>; consumers track their position, apply deltas in order, and honour tombstones. It ties this whole section together — append-only logs, schema evolution and compatibility, temporal history — into the pattern that keeps a fleet of derived stores faithful to one system of record.`,
      ],
      callout: { kind: 'insight', text: 'Read the log, not the table. An ordered, append-only change feed — with ordering, tombstones and schema compatibility handled — keeps every copy in sync.' },
      aside: [
        { kind: 'practice', text: `The full stack is <span class="term">Debezium</span> (capture) → <span class="term">Kafka</span> (ordered, replayable transport) → Kafka Connect sinks (apply). <span class="term">Snowflake Streams</span> and Tasks, or a <span class="term">Flink</span> job, can also do the downstream apply with exactly-once semantics.` },
        { kind: 'gotcha', text: `Log-based CDC adds real operational surface — replication slots, a broker, a schema registry, connectors to run and monitor. For a low-volume table, a nightly <code>MERGE</code> from a snapshot is often cheaper to own than the whole pipeline.` },
      ],
      metrics: { events: 6, lag: 50, offset: 6 },
      scene: { view: 'recap', note: 'The CDC model: an append-only log of row changes, streamed in order to every derived copy.' },
    },
  ],
};
