/* content/strong-consistency.js — the "Strong Consistency" lesson, as DATA.
   Same shape as the other db-scale lessons: each step is
   { chapter, short, title, body[], callout, changes?, metrics, scene }.
   `scene` is a view-snapshot consumed by db/strong-consistency-scene.js. */

export const strongConsistencyLesson = {
  id: 'strong-consistency',
  title: 'Strong Consistency',
  group: 'Distributed Systems',
  summary: 'Make many replicas behave like one copy: every read returns the most recent committed write, and everyone sees the same order of events — linearizability, and the price it charges.',
  minutes: 8,
  level: 'intermediate',
  metrics: ['replicas', 'latency', 'availability', 'staleness'],
  legend: ['read', 'write'],
  goals: [
    { text: 'Why async replicas let two clients disagree', step: 0 },
    { text: 'Linearizability: behave as a single copy', step: 1 },
    { text: 'A write commits only once a quorum acknowledges', step: 2 },
    { text: 'Every read observes the one committed order', step: 3 },
    { text: 'The CAP price: latency, and CP under a partition', step: 4 },
  ],

  check: {
    q: `A 5-replica linearizable store splits 3–2, and the current leader ends up on the 2-node side. A client on that side sends a write. What happens?`,
    answer: 1,
    options: [
      { text: `It is accepted and reconciled with the other side on heal`, why: `Accept-now, reconcile-later is the eventual (AP) approach. A linearizable store cannot let two sides diverge.` },
      { text: `It is refused or stalls: a majority of 3 cannot be reached`, why: `Right. A write commits only once a majority acknowledges it. The 2-node side cannot form one, so it must refuse rather than risk a second timeline: the CP corner.` },
      { text: `It succeeds, because the leader is on that side`, why: `Being leader is not enough: the leader still needs a majority to commit, and a deposed leader that does not know it yet is exactly what lease checks guard against.` },
      { text: `Both sides accept writes; the newest timestamp wins later`, why: `That is last-write-wins under eventual consistency. Linearizability forbids any moment where two readers see two different “latest” values.` },
    ],
  },

  steps: [
    { // 0 — PROBLEM
      chapter: 'problem', short: 'Disagreement',
      title: 'Two clients, two different "latest"',
      body: [
        `Spread data across replicas and let writes propagate <em>lazily</em>, and a nasty thing happens: a client writes <code>x = 2</code> to one replica, but a second client — reading a replica that has not caught up — still sees <code>x = 1</code>.`,
        `Both reads "succeeded." Neither client did anything wrong. Yet they walked away believing <b>different facts about the same key</b>. Without a stronger rule, there is no single answer to "what is the current value?"`,
      ],
      callout: { kind: 'warn', text: 'Under lazy replication a read can land on a stale replica and miss a completed write. Two clients can observe two different "current" values at the same instant.' },
      aside: [
        { kind: 'practice', text: `This is the everyday behaviour of an async read replica — in MySQL or Postgres a <code>SELECT</code> routed to a lagging standby can miss a write the primary already committed. It&apos;s why read-your-writes breaks when an app reads from replicas right after writing to the primary.` },
        { kind: 'gotcha', text: `The danger is that <em>both</em> reads return success, so nothing errors out. The bug surfaces one layer up — two users both "successfully" book the last seat — because neither read ever saw the other&apos;s write.` },
      ],
      metrics: { replicas: 3, latency: 12, availability: 100, staleness: 90 },
      scene: { view: 'skew', note: 'One replica lags — so two clients read two different "latest" values.' },
    },
    { // 1 — SOLUTION
      chapter: 'solution', short: 'One copy',
      title: 'Behave as if there is only one copy',
      body: [
        `<span class="term">Strong consistency</span> — specifically <span class="term">linearizability</span> — makes the whole cluster act like a <b>single</b> copy of the data. Once a write completes, <em>every</em> later read, on any replica, must return that write or something newer.`,
        `There is one agreed order of operations, and all clients see it. The moment your write returns "OK," the old value is gone for good — no reader anywhere can still see it.`,
      ],
      callout: { kind: 'insight', text: 'Linearizability = the system behaves as one copy with a single timeline. After a write returns, every subsequent read everywhere reflects it.' },
      aside: [
        { kind: 'practice', text: `<code>etcd</code> and ZooKeeper give you exactly this per key, which is why Kubernetes stores cluster state in etcd — a read after a write is guaranteed to reflect it. Spanner extends the same idea globally with its TrueTime clock.` },
        { kind: 'gotcha', text: `Linearizability is a <b>single-object</b> guarantee. It makes each key behave like one copy, but says nothing about updating two keys together — for that you still need a transaction, not just a linearizable store.` },
      ],
      changes: ['+ single logical copy', '+ one global order of operations', '~ reads never go backwards in time'],
      metrics: { replicas: 3, latency: 20, availability: 100, staleness: 0 },
      scene: { view: 'single', note: 'Three physical replicas, but they present one logical, always-current copy.' },
    },
    { // 2 — HOW IT WORKS
      chapter: 'technique', short: 'Commit',
      title: 'A write waits for a quorum to agree',
      body: [
        `How do replicas agree? The write is not "done" the instant one node stores it. It is routed through a <span class="term">leader</span> (or a quorum), which replicates it and <b>blocks</b> until a majority has durably acknowledged it.`,
        `Only then does the client hear "OK." Because a majority now holds the new value, no future majority can be formed that still believes the old one — the overlap guarantees the change sticks.`,
      ],
      callout: { kind: 'insight', text: 'A write commits only after a majority acknowledges it. The client blocks until then, which is exactly what buys the single-copy guarantee.' },
      aside: [
        { kind: 'practice', text: `Majority quorums overlap by design: with 5 replicas a Raft cluster tolerates 2 failures (<code>2f+1</code> survives <code>f</code>), because any two majorities of 3 must share at least one node that remembers the latest write. The same overlap is why quorum systems require <span class="term">R&nbsp;+&nbsp;W&nbsp;&gt;&nbsp;N</span>.` },
        { kind: 'gotcha', text: `A majority <em>ack</em> is not automatically a durable commit. Unless each replica fsyncs the write to disk before acknowledging, a correlated power loss across the majority can still lose it — ack speed and durability are a real tuning knob.` },
      ],
      changes: ['+ leader replicates write', '+ wait for majority ack', '✓ commit point is unambiguous'],
      metrics: { replicas: 3, latency: 34, availability: 100, staleness: 0 },
      scene: { view: 'commit', note: 'The write blocks until a majority of replicas acknowledges — then it commits.' },
    },
    { // 3 — HOW IT WORKS
      chapter: 'technique', short: 'Ordered reads',
      title: 'Every read sees the committed order',
      body: [
        `Reads respect the same discipline. A linearizable read returns the latest <b>committed</b> value — it either goes to the leader, or confirms with a quorum that what it is about to return has not been superseded.`,
        `So two reads that happen after a write both see that write; a read that happens before it sees the old value; and no read ever observes operations out of order. The timeline is total, and everyone shares it.`,
      ],
      callout: { kind: 'tip', text: 'Reads also pass through the leader or a quorum, so they return the last committed value and never observe writes out of order.' },
      aside: [
        { kind: 'gotcha', text: `Simply "reading from the leader" is <em>not</em> enough. A leader that was deposed during a partition but doesn&apos;t know it yet can still serve stale data — which is why systems like etcd implement linearizable reads with a <span class="term">ReadIndex</span> or leader-lease check before answering.` },
        { kind: 'practice', text: `Because that check costs a round-trip, many systems offer a cheaper <em>stale read</em> mode that reads a local replica directly — faster, but only sequentially (not linearizably) consistent. You opt into the weaker read when freshness can slip a little.` },
      ],
      metrics: { replicas: 3, latency: 30, availability: 100, staleness: 0 },
      scene: { view: 'order', note: 'Writes and reads fall on one shared timeline — nobody sees the past.' },
    },
    { // 4 — TRADE-OFF
      chapter: 'tradeoff', short: 'CAP price',
      title: 'The bill: latency, and CP under a split',
      body: [
        `Agreement is not free. Every write — and often every read — pays a <b>round trip to a majority</b>, so latency rises and throughput falls compared with reading your nearest replica.`,
        `Worse, under a <span class="term">network partition</span> the minority side cannot reach a majority, so it must <b>refuse</b> requests rather than serve stale data. Strong consistency is the <span class="term">CP</span> corner of CAP: it keeps consistency by giving up availability when the network breaks.`,
      ],
      callout: { kind: 'warn', text: 'Linearizability costs a majority round-trip per operation, and under a partition the minority must reject requests. It chooses consistency over availability — the CP corner of CAP.' },
      aside: [
        { kind: 'practice', text: `The round-trip is cheap within one data centre but brutal across regions, where a cross-continent quorum adds tens to hundreds of milliseconds per write. Spanner even adds a deliberate <b>commit-wait</b> — a few milliseconds to ride out TrueTime&apos;s clock uncertainty — on top of replication.` },
        { kind: 'gotcha', text: `Availability can drop even on the majority side if a leader keeps flapping: while no stable leader holds the lease, writes stall across the <em>whole</em> cluster, not just the minority. CP buys correctness, but a thrashing election is still downtime.` },
      ],
      changes: ['~ every op pays a quorum round-trip', '− minority side rejects requests', '✓ never returns a stale value'],
      metrics: { replicas: 3, latency: 70, availability: 60, staleness: 0 },
      scene: { view: 'partition', note: 'The minority side cannot reach a majority, so it refuses rather than go stale.' },
    },
    { // 5 — RECAP
      chapter: 'recap', short: 'Recap',
      title: 'One copy, one timeline, one price',
      body: [
        `Strong consistency hides replication entirely: clients see a single, always-current copy with one global order of events. It is built on quorum commits — a write is real only when a majority holds it.`,
        `You pay in latency and in availability during partitions. When correctness must be absolute — balances, locks, leader election — that price is worth it. When it is not, <b>eventual consistency</b> trades it away for speed and uptime.`,
      ],
      callout: { kind: 'insight', text: 'Strong consistency = one logical copy on one timeline, paid for with latency and CP behavior under partitions. Reach for it when a stale read would be wrong.' },
      aside: [
        { kind: 'practice', text: `In practice you don&apos;t make the whole system strong — you carve out the parts that must be: balances, inventory counts, distributed locks and leader election typically live in a small consensus store (etcd, ZooKeeper) while the bulk of data stays eventual.` },
        { kind: 'gotcha', text: `Strong consistency only guarantees the database&apos;s view. If your application does read-modify-write as two separate linearizable operations, another client can still slip in between them — you need a transaction or a compare-and-swap, not just strong reads.` },
      ],
      metrics: { replicas: 3, latency: 32, availability: 100, staleness: 0 },
      scene: { view: 'recap', note: 'Many replicas, one truth, one shared order — at the cost of a round trip.' },
    },
  ],
};
