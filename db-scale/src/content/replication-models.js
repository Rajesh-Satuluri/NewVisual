/* content/replication-models.js — the "Replication Models" lesson, as DATA.
   Same shape as the other db-scale lessons: each step is { chapter, short,
   title, body[], callout, changes?, metrics, scene }. `scene` is a
   view-snapshot consumed by db/replication-models-scene.js.

   A DDIA ch.5 survey: the three ways to keep copies of data in sync —
   single-leader, multi-leader, leaderless — and how to choose between them. */

export const replicationModelsLesson = {
  id: 'replication-models',
  title: 'Replication Models',
  group: 'Data-Intensive (DDIA)',
  summary: 'Three ways to keep copies of your data in sync — single-leader, multi-leader, and leaderless — and how the choice of who may accept a write decides everything else.',
  minutes: 9,
  level: 'intermediate',
  metrics: ['replicas', 'lag', 'conflicts', 'availability'],
  legend: ['read', 'write'],
  goals: [
    { text: 'Why one copy is never enough', step: 0 },
    { text: 'Every model answers one question: who may write?', step: 1 },
    { text: 'Single-leader: one writer, many followers', step: 2 },
    { text: 'Multi-leader: many writers, so conflicts', step: 3 },
    { text: 'Leaderless: write to many, read from many', step: 4 },
  ],

  check: {
    q: `An app has users in Europe and the US. Each region must write locally and keep writing if the transatlantic link drops, and the same records can be edited in both. Which model fits, and what must the team accept?`,
    answer: 0,
    options: [
      { text: `Multi-leader, accepting that concurrent edits must be resolved`, why: `Right. A leader per region gives local writes that survive the link going down, and the price is conflict resolution when both sides edit the same row.` },
      { text: `Single-leader in Europe, with followers in the US`, why: `US writes would cross the Atlantic to the one leader and stop entirely when the link drops, which breaks both requirements.` },
      { text: `Single-leader with synchronous followers in both regions`, why: `Synchronous replication makes every write wait for remote copies, so a dropped link would stall writes rather than keep them local.` },
      { text: `Leaderless with R + W > N, which removes conflicts entirely`, why: `Quorum overlap is not linearizability: sloppy quorums and concurrent writes still produce conflicts that need version vectors to reconcile.` },
    ],
  },

  steps: [
    { // 0 — PROBLEM
      chapter: 'problem', short: 'One copy',
      title: 'A single copy has no safety net',
      body: [
        `Keep your data on one machine and two things are permanently true: if that machine dies, the data is <b>gone</b> until it comes back, and every read in the world must queue at that one disk. There is no fault tolerance and no way to scale reads.`,
        `The fix sounds easy — keep <span class="term">N copies</span> on N machines. The hard part is the word <em>copies</em>: the moment two machines can both change the data, you have to decide whose change wins. Replication is less about copying and more about <b>who is allowed to write</b>.`,
      ],
      callout: { kind: 'warn', text: 'One copy means no failover and no read scaling. Keeping many copies is easy; keeping them in agreement is the whole problem.' },
      aside: [
        { kind: 'practice', text: `Even managed single-node setups quietly add a replica for exactly this reason: Amazon RDS Multi-AZ keeps a standby copy whose only job is failover, and read replicas exist to drain read load off the primary.` },
        { kind: 'gotcha', text: `Replication is not a backup. It faithfully copies a bad <code>DELETE</code> or a logical corruption to every replica within milliseconds — you still need point-in-time snapshots to recover from mistakes, not just from hardware death.` },
      ],
      metrics: { replicas: 1, lag: 0, conflicts: 0, availability: 90 },
      scene: { view: 'single', note: 'One copy, one point of failure — every read and write funnels through it.' },
    },
    { // 1 — SOLUTION
      chapter: 'solution', short: 'Who writes?',
      title: 'Pick a model by who may accept a write',
      body: [
        `Every replication design is really an answer to one question: <b>which replicas may accept a write?</b> There are exactly three answers, and each one picks a different spot on the consistency-versus-availability spectrum.`,
        `<span class="term">Single-leader</span>: only one replica writes. <span class="term">Multi-leader</span>: a few replicas write. <span class="term">Leaderless</span>: any replica writes. Fewer writers means simpler, more consistent, but more fragile; more writers means available and local, but you must reconcile conflicts.`,
      ],
      callout: { kind: 'insight', text: 'The three models — single-leader, multi-leader, leaderless — differ only in how many replicas may accept writes. Everything else follows from that.' },
      aside: [
        { kind: 'practice', text: `You can place real systems on this one axis: PostgreSQL and MySQL are single-leader, CouchDB and MySQL's circular setups are multi-leader, and Cassandra, Riak and DynamoDB are leaderless. The write model is the first thing to identify about any datastore.` },
        { kind: 'gotcha', text: `The axis is about <em>write</em> acceptance, not reads. A single-leader system still serves reads from every follower — "single-leader" never means "single copy," and conflating them leads people to under-provision read capacity.` },
      ],
      changes: ['+ single-leader: 1 writer', '+ multi-leader: a few writers', '+ leaderless: any writer'],
      metrics: { replicas: 3, lag: 10, conflicts: 0, availability: 99 },
      scene: { view: 'overview', note: 'Three topologies, one axis: how many replicas are allowed to accept a write.' },
    },
    { // 2 — HOW IT WORKS
      chapter: 'technique', short: 'Single-leader',
      title: 'Single-leader: one writer, many followers',
      body: [
        `One replica is the <span class="term">leader</span>; every write goes to it. The leader applies the change, then streams it to its <span class="term">followers</span>, who replay it in order. Reads can be served by any replica, so reads scale out freely.`,
        `Because a single node orders every write, there are <b>no write conflicts</b> — ever. That simplicity is why it is the default in Postgres, MySQL and most relational systems. The cost: the leader is a bottleneck for writes, and if it dies you must <span class="term">fail over</span> to a follower before writing can resume.`,
      ],
      callout: { kind: 'tip', text: 'Single-leader gives conflict-free writes and simple reasoning — at the price of a write bottleneck and a failover gap when the leader dies.' },
      aside: [
        { kind: 'practice', text: `The stream the leader ships is a real artifact you can tap: Postgres streams its WAL, MySQL streams the binlog, and tools like Debezium read that same log to feed Kafka — <em>change data capture</em> turns the replication feed into an event pipeline.` },
        { kind: 'gotcha', text: `With <em>asynchronous</em> followers, failover can lose data: if the leader dies before a committed write reached the new leader, that write is gone. Promoting a lagging replica is also why you can briefly read stale data right after a failover.` },
      ],
      changes: ['+ 1 leader takes all writes', '+ followers replay the stream', '✓ no write conflicts, ever'],
      metrics: { replicas: 3, lag: 12, conflicts: 0, availability: 99 },
      scene: { view: 'single-leader', note: 'All writes hit one leader; followers replay the log and serve reads.' },
    },
    { // 3 — HOW IT WORKS
      chapter: 'technique', short: 'Multi-leader',
      title: 'Multi-leader: many writers, so conflicts',
      body: [
        `Put a leader in each datacenter and let clients write to their nearest one. Writes are now <b>fast and local</b>, and a whole region can go offline without blocking writes elsewhere — great for geo-distributed apps and offline-capable clients.`,
        `But two leaders can accept conflicting writes to the <em>same</em> row before they hear about each other. That <span class="term">write conflict</span> has no single right answer, so the system must resolve it — last-write-wins, version vectors, or custom merge logic. You bought availability and locality with the hard currency of conflict resolution.`,
      ],
      callout: { kind: 'warn', text: 'Multiple leaders accept writes independently, so concurrent edits to the same key collide. Conflict resolution becomes unavoidable — and never free.' },
      aside: [
        { kind: 'practice', text: `The cleanest escape from manual conflict resolution is to use data types that <em>cannot</em> conflict — <b>CRDTs</b> (conflict-free replicated data types). Riak ships CRDT counters, sets and maps, and collaborative editors like Google Docs rely on the same idea so two offline edits always merge.` },
        { kind: 'gotcha', text: `The common default, <em>last-write-wins</em>, resolves conflicts by silently discarding data — and it leans on wall-clock timestamps, which skew between nodes. DDIA flags LWW as a data-loss hazard, not a safe default.` },
      ],
      changes: ['+ a leader per region', '~ writes go local & fast', '− conflicts must be resolved'],
      metrics: { replicas: 4, lag: 40, conflicts: 3, availability: 99 },
      scene: { view: 'multi-leader', note: 'Two leaders accept writes in parallel — the same key diverges and must be merged.' },
    },
    { // 4 — HOW IT WORKS
      chapter: 'technique', short: 'Leaderless',
      title: 'Leaderless: write to many, read from many',
      body: [
        `Drop the idea of a leader entirely. The client (or a coordinator) sends each write to <b>several</b> replicas and reads from <b>several</b> replicas. If the write set and read set overlap — a <span class="term">quorum</span> — a read is guaranteed to see the latest write.`,
        `Stale replicas are healed on the fly by <span class="term">read-repair</span> and in the background by <span class="term">anti-entropy</span>. This Dynamo-style design shrugs off node failures and keeps serving through partitions, but the price is weaker, <em>eventual</em> consistency and more work on every read.`,
      ],
      callout: { kind: 'insight', text: 'Leaderless replication reaches a quorum of replicas on every read and write. It stays available under failure, trading away the clean consistency of a single writer.' },
      aside: [
        { kind: 'practice', text: `Cassandra exposes the quorum as a per-query knob: with <code>N=3</code>, writing and reading at <code>QUORUM</code> (W=R=2) gives <code>R+W&gt;N</code> and so read-your-writes, while dropping a read to <code>ONE</code> trades freshness for lower latency on the same data.` },
        { kind: 'gotcha', text: `<code>R+W&gt;N</code> is not linearizability. Dynamo-style <em>sloppy quorums</em> accept writes on substitute nodes during a partition (hinted handoff), so the read and write sets may not actually overlap — concurrent writes still need version vectors to reconcile.` },
      ],
      changes: ['+ write to W replicas', '+ read from R replicas', '+ read-repair heals stale copies'],
      metrics: { replicas: 5, lag: 25, conflicts: 1, availability: 100 },
      scene: { view: 'leaderless', note: 'No leader: writes fan out to a quorum, reads gather from a quorum, overlap guarantees freshness.' },
    },
    { // 5 — RECAP
      chapter: 'recap', short: 'Recap',
      title: 'Choose by who you trust to write',
      body: [
        `Three models, one dial — <b>how many replicas may write</b>. Single-leader for the strongest, simplest consistency when one write bottleneck is fine. Multi-leader when regions must write independently and you can stomach conflict resolution. Leaderless when availability under failure matters more than clean ordering.`,
        `Cutting across all three is a second choice — <span class="term">synchronous</span> replication (wait for copies, safer, slower) versus <span class="term">asynchronous</span> (don't wait, faster, risk loss). Pick the topology for your writers, then pick the timing for your durability.`,
      ],
      callout: { kind: 'insight', text: 'Match the model to the workload: single-leader for simple consistency, multi-leader for geo-local writes, leaderless for availability. Then choose sync vs async for durability.' },
      aside: [
        { kind: 'practice', text: `The sync/async dial is tunable per system: Postgres <code>synchronous_commit</code> plus <code>synchronous_standby_names</code> can block a commit until a named standby acks, and MySQL offers semi-synchronous replication — one synchronous replica for durability, the rest async for speed.` },
        { kind: 'gotcha', text: `Fully synchronous to <em>every</em> replica is a trap: one slow or dead replica stalls all writes. The usual compromise is to require just one synchronous follower, so you survive a single failure without losing data and without hostage-taking the whole cluster.` },
      ],
      metrics: { replicas: 3, lag: 10, conflicts: 0, availability: 99 },
      scene: { view: 'recap', note: 'One axis, three homes — the whole design space of replication on a single line.' },
    },
  ],
};
