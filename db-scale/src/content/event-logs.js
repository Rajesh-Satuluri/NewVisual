/* content/event-logs.js — the "Event Logs" lesson, as DATA. Each step is
   { chapter, short, title, body[], callout, changes?, metrics, scene }.
   `scene` is a view-snapshot consumed by db/event-logs-scene.js. */

export const eventLogsLesson = {
  id: 'event-logs',
  title: 'Event Logs',
  group: 'Data-Intensive (DDIA)',
  summary: 'Why an immutable, append-only log of events — read by offset — beats a disposable queue: it gives you replay, many independent consumers, and a single source of truth.',
  minutes: 9,
  level: 'intermediate',
  metrics: ['offset', 'events', 'partitions', 'lag'],
  legend: ['read', 'write'],
  goals: [
    { text: 'Why a queue that deletes on consume is limiting', step: 0 },
    { text: 'An append-only log addresses events by offset', step: 1 },
    { text: 'Partitions scale the log; order holds within one', step: 2 },
    { text: 'Each consumer group reads at its own offset', step: 3 },
    { text: 'The log as source of truth — state is derived', step: 4 },
  ],

  check: {
    q: `The billing consumer group is at offset 9,000 on an orders log. A new analytics consumer group starts reading from offset 0. What happens to billing?`,
    answer: 0,
    options: [
      { text: `Nothing: each group tracks its own offset in the log`, why: `Right. Reading does not consume, so groups are independent: analytics replays history while billing carries on from 9,000.` },
      { text: `Billing is rewound and re-receives events from offset 0`, why: `Offsets are per consumer group. A new group starting at 0 does not move anyone else’s position.` },
      { text: `Analytics can only see events after 9,000; the rest are gone`, why: `That is queue thinking. A log keeps events for its retention period, so earlier offsets are still there to replay.` },
      { text: `The two groups split the partitions between them`, why: `Partitions are divided among members of one group. Different groups each receive the full stream.` },
    ],
  },

  steps: [
    { // 0 — PROBLEM
      chapter: 'problem', short: 'Queue',
      title: 'A queue forgets the moment you read',
      body: [
        `The classic message queue is simple: a producer puts a message in, a consumer takes it out, and once it is <span class="term">acknowledged</span> the broker <b>deletes</b> it. That works until you need the message twice.`,
        `Want to add a second consumer — say analytics alongside billing? Too late, the events are gone. Shipped a bug and need to reprocess last week? Also gone. A queue keeps <em>no history</em>, so every event is a one-time, one-reader affair.`,
      ],
      callout: { kind: 'warn', text: 'Consume-and-delete means no replay, no reprocessing, and no way to add a new consumer after the fact. The event’s history is thrown away as soon as it is read.' },
      aside: [
        { kind: 'practice', text: `This is the model of traditional brokers like <span class="term">RabbitMQ</span> or classic JMS queues: once a message is acked it leaves the queue. Great for task dispatch where each job is handled exactly once, but useless when two independent teams want the same stream.` },
        { kind: 'gotcha', text: `Fan-out via multiple queues doesn't rescue the model — the producer must know <em>at publish time</em> every consumer that will ever care. Add an analytics team next quarter and the events it needed are already deleted.` },
      ],
      metrics: { offset: 0, events: 0, partitions: 1, lag: 0 },
      scene: { view: 'queue', note: 'A message is read once, acked, and deleted — its history is gone.' },
    },
    { // 1 — SOLUTION
      chapter: 'solution', short: 'The log',
      title: 'Keep an append-only log of events',
      body: [
        `Flip the model: instead of removing events, <b>never remove them</b>. Model data as an immutable, ordered <span class="term">log</span> — producers only ever <em>append</em> to the end, and every event is stamped with a monotonically increasing <span class="term">offset</span>.`,
        `Reading no longer destroys anything. A consumer simply remembers “I am at offset N” and reads forward. The log is the record of <em>what happened</em>, in the order it happened — a replayable history rather than a disposable inbox.`,
      ],
      callout: { kind: 'insight', text: 'An append-only log + per-reader offsets decouples writing from reading: nothing is overwritten or deleted, so any reader can start anywhere and move at its own pace.' },
      aside: [
        { kind: 'practice', text: `Append-only is also why logs are fast: writes are sequential disk I/O, which even on spinning disks hugely outruns the random I/O of in-place updates — <span class="term">Kafka</span> leans on this plus the OS page cache to hit very high throughput per broker.` },
        { kind: 'gotcha', text: `The offset is per-partition, not global, and it is the <em>consumer's</em> responsibility to commit it. Commit the offset before you've actually processed the event and a crash loses it; commit after and a crash reprocesses it — which is why idempotency shows up later.` },
      ],
      changes: ['+ append-only: events are immutable', '+ each event gets a monotonic offset', '~ readers track a position, not a mailbox'],
      metrics: { offset: 8, events: 9, partitions: 1, lag: 0 },
      scene: { view: 'log', note: 'Producers append to the head; each event keeps a permanent offset.' },
    },
    { // 2 — TECHNIQUE
      chapter: 'technique', short: 'Partitions',
      title: 'Partition the log to scale it out',
      body: [
        `One log on one machine caps your throughput and storage. So split it into <span class="term">partitions</span>, each an independent append-only log on its own node. A key is hashed to pick a partition, and the total write rate is the sum across all of them.`,
        `The catch: ordering is guaranteed <b>only within a partition</b>. Events that must stay ordered relative to each other — all events for one user, say — should share a partition key so they land in the same log.`,
      ],
      callout: { kind: 'tip', text: 'Partitioning multiplies throughput, but order is per-partition only. Route events that must stay ordered to the same partition by choosing the key deliberately.' },
      aside: [
        { kind: 'practice', text: `Kafka hashes the message key to pick a partition (<code>hash(key) % numPartitions</code> by default), so all events sharing a key land in order on one partition. Null-key messages are spread across partitions instead, maximizing throughput but discarding order.` },
        { kind: 'gotcha', text: `Partition count is hard to change after the fact: increasing partitions on a keyed topic re-routes existing keys to new partitions, breaking the ordering guarantee for events already in flight. Size partitions for peak throughput up front.` },
      ],
      changes: ['+ log split into N partitions', '+ hash(key) → partition', '~ global order traded for scale'],
      metrics: { offset: 100, events: 300, partitions: 3, lag: 0 },
      scene: { view: 'partitions', note: 'Each partition is its own ordered log; the producer fans events by key.' },
    },
    { // 3 — TECHNIQUE
      chapter: 'technique', short: 'Consumers',
      title: 'Many consumers, each at its own offset',
      body: [
        `Because reading does not consume, any number of <span class="term">consumer groups</span> can read the same log at once, each tracking its own offset. Billing can sit near the head while analytics trails behind — neither affects the other.`,
        `Retention keeps events around for days, so a lagging consumer can catch up, and a brand-new one can <span class="term">replay</span> from offset 0 to rebuild from scratch. The only rule: handle re-delivery <em>idempotently</em>, since a replay re-reads events you have seen.`,
      ],
      callout: { kind: 'insight', text: 'Independent offsets turn one log into a broadcast: add consumers freely, let them lag, and replay from any point. Consumers must be idempotent because replays repeat events.' },
      aside: [
        { kind: 'practice', text: `Within one <b>consumer group</b> Kafka assigns each partition to exactly one member, so the group scales out by adding consumers up to the partition count — beyond that, extra consumers sit idle. Different groups each get the full stream independently.` },
        { kind: 'gotcha', text: `When a group member joins or dies, Kafka triggers a <b>rebalance</b>: partitions are reassigned and, briefly, consumption pauses group-wide. Frequent rebalances (from long processing pauses tripping the session timeout) can quietly tank throughput.` },
      ],
      changes: ['+ many groups, independent offsets', '+ retention enables replay', '~ consumers must be idempotent'],
      metrics: { offset: 9, events: 10, partitions: 1, lag: 5 },
      scene: { view: 'consumers', note: 'Group A is caught up; group B lags and can still replay old events.' },
    },
    { // 4 — TRADE-OFF
      chapter: 'tradeoff', short: 'Source of truth',
      title: 'The log is the truth; state is derived',
      body: [
        `Push the idea to its conclusion (event <span class="term">sourcing</span>): the log of events becomes the <b>source of truth</b>, and the current state — a database table, a search index, a cache — is just a <span class="term">derived view</span> you build by replaying the log.`,
        `That buys a lot: replay to rebuild a corrupted view, fan the same log out to many downstream systems, and keep a complete audit trail of <em>why</em> state changed. The cost: storage grows, ordering is only per-partition, and every consumer must tolerate replays.`,
      ],
      callout: { kind: 'tip', text: 'Treat the log as primary and every store as a derived, rebuildable view. You trade extra storage and idempotency discipline for replay, fan-out and auditability.' },
      aside: [
        { kind: 'practice', text: `To keep an event-sourced log from growing forever, Kafka offers <b>log compaction</b>: for a keyed topic it retains at least the latest value per key, so current state is always rebuildable from offset 0 while superseded events for a key are eventually garbage-collected.` },
        { kind: 'gotcha', text: `A pure event-sourced log is append-only, which collides with regulations like <span class="term">GDPR</span>'s right to erasure — you can't just delete one person's events. Teams handle it with crypto-shredding (delete the key that decrypts their records) rather than editing history.` },
      ],
      metrics: { offset: 5, events: 6, partitions: 1, lag: 0 },
      scene: { view: 'source', note: 'A derived view is rebuilt by replaying the log — the log stays authoritative.' },
    },
    { // 5 — RECAP
      chapter: 'recap', short: 'Recap',
      title: 'An append-only log, read by offset',
      body: [
        `Swap the disposable queue for an immutable, append-only log and the whole picture changes: events are permanent, addressed by offset, partitioned for scale, and read by any number of consumers at their own pace.`,
        `This is the backbone of log-based brokers like Kafka and of event-sourced systems. It feeds directly into the next ideas — <b>change data capture</b>, <b>derived data</b> and <b>stream processing</b> all ride on top of an event log.`,
      ],
      callout: { kind: 'insight', text: 'Append-only log + per-consumer offsets = replay, fan-out and a single source of truth — the foundation for CDC, derived data and stream processing.' },
      aside: [
        { kind: 'practice', text: `Kafka isn't the only shape of this idea: <span class="term">Amazon Kinesis</span>, <span class="term">Apache Pulsar</span> and <span class="term">Redpanda</span> all expose the same partitioned, offset-addressed, replayable log — the concept outlives any one broker.` },
        { kind: 'tryit', text: `See offsets for real with the Kafka CLI: <code>kafka-console-consumer --topic orders --from-beginning --bootstrap-server localhost:9092</code> replays the whole topic, while dropping <code>--from-beginning</code> reads only new events from the current end.` },
      ],
      metrics: { offset: 7, events: 8, partitions: 1, lag: 0 },
      scene: { view: 'recap', note: 'One immutable log, many offsets — replay, fan-out, and one source of truth.' },
    },
  ],
};
