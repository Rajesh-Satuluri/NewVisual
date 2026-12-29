/* content/eventual-consistency.js — the "Eventual Consistency" lesson, as DATA.
   Same shape as the other db-scale lessons: each step is { chapter, short,
   title, body[], callout, changes?, metrics, scene }. `scene` is a
   view-snapshot consumed by db/eventual-consistency-scene.js. */

export const eventualConsistencyLesson = {
  id: 'eventual-consistency',
  title: 'Eventual Consistency',
  group: 'Distributed Systems',
  summary: 'Replicas accept writes immediately and sync in the background, so they briefly disagree — but given no new writes, every copy converges to the same value.',
  minutes: 8,
  level: 'intermediate',
  metrics: ['replicas', 'staleness', 'conflicts', 'availability'],
  legend: ['read', 'write'],
  goals: [
    { text: 'Why async replication lets replicas disagree', step: 0 },
    { text: 'The promise: convergence once writes stop', step: 1 },
    { text: 'Background propagation spreads every write', step: 2 },
    { text: 'Last-write-wins resolves conflicting copies', step: 3 },
    { text: 'The trade: always available, sometimes stale', step: 4 },
  ],

  check: {
    q: `Client 1 writes <code>x = 1</code> through replica B, whose clock runs 300 ms fast. 100 ms later, client 2 writes <code>x = 2</code> through replica A. The store uses last-write-wins. Once replication settles, what does every replica hold?`,
    answer: 3,
    options: [
      { text: `Nothing settled: they disagree until an operator picks one`, why: `Last-write-wins is deterministic, so every replica resolves the conflict the same way on its own. Convergence is the one thing eventual consistency does promise.` },
      { text: `Both values side by side, for the app to merge later`, why: `That is Riak-style siblings with version vectors. Last-write-wins keeps one value and silently discards the other.` },
      { text: `<code>x = 2</code>, because it was really the newer write`, why: `LWW compares timestamps, not real time. B’s fast clock stamped the older write later, so the real-time order is lost.` },
      { text: `<code>x = 1</code>, because it carries the higher timestamp`, why: `Right. All replicas converge, but onto the older write: clock skew let it outrank the newer one. Agreement is guaranteed; being the value the user wanted is not.` },
    ],
  },

  steps: [
    { // 0 — PROBLEM
      chapter: 'problem', short: 'Stale reads',
      title: 'Replicas can read different values',
      body: [
        `A write lands on one replica and returns <b>success</b> immediately — it does not wait for the others. The update then travels to the rest <em>in the background</em>. For a short window, the copies disagree.`,
        `A client that reads replica&nbsp;B right after writing to replica&nbsp;A sees the <span class="term">old</span> value. Nothing is broken — the write just has not arrived yet. This is the price of not blocking on every replica.`,
      ],
      callout: { kind: 'warn', text: 'With asynchronous replication a read can land on a replica that has not yet received the latest write, so it returns a stale value. The copies are temporarily out of sync.' },
      aside: [
        { kind: 'practice', text: `This is the Dynamo lineage by default: a Cassandra write at <code>CL=ONE</code> returns as soon as one replica stores it, and a plain DynamoDB <code>GetItem</code> is eventually consistent (and half the read cost of a strong read). Speed comes from <em>not</em> waiting on the rest.` },
        { kind: 'gotcha', text: `The classic symptom is read-your-own-writes failing: a user posts a comment, the refresh hits a replica that hasn&apos;t received it, and the comment "vanishes" for a few seconds. Nothing is broken — the write just hasn&apos;t landed there yet.` },
      ],
      metrics: { replicas: 3, staleness: 240, conflicts: 0, availability: 100 },
      scene: { view: 'diverge', note: 'One replica has v2, two still hold v1 — reads disagree for a moment.' },
    },
    { // 1 — SOLUTION
      chapter: 'solution', short: 'Converge',
      title: 'The promise: they all catch up',
      body: [
        `Eventual consistency makes one guarantee: <b>if writes stop, every replica eventually holds the same value</b>. There is no permanent disagreement — only a lag while updates propagate.`,
        `“Eventual” is a promise about the <em>end state</em>, not the timing. It may take milliseconds or seconds, but the replicas are always converging toward agreement, never drifting apart.`,
      ],
      callout: { kind: 'insight', text: 'Eventual consistency guarantees convergence: stop writing, and after the propagation delay every replica returns the same value. It bounds the destination, not the delay.' },
      aside: [
        { kind: 'practice', text: `The term was popularised by Amazon&apos;s Werner Vogels, and in real systems the convergence is <em>driven</em>, not hoped for: <b>read repair</b>, background <b>anti-entropy</b>, and <b>hinted handoff</b> (replaying writes to a node that was down) are the machinery that actually closes the gap.` },
        { kind: 'gotcha', text: `Convergence only holds if the conflict-resolution rule is deterministic and order-independent. Last-write-wins with <em>unsynchronised</em> clocks can converge every replica onto the wrong value — agreement, but on the write that happened to carry the higher timestamp.` },
      ],
      changes: ['+ write accepted on one replica', '~ others still catching up', '→ all heading to v2'],
      metrics: { replicas: 3, staleness: 120, conflicts: 0, availability: 100 },
      scene: { view: 'converge', note: 'Updates fan out; given no new writes, all three settle on v2.' },
    },
    { // 2 — HOW IT WORKS
      chapter: 'technique', short: 'Propagate',
      title: 'Writes gossip to every replica',
      body: [
        `How does catch-up happen? Each write is <b>propagated</b> in the background: the receiving replica forwards it to its peers, which forward it on, until every copy has applied it. Replicas also periodically compare state to fill any gaps.`,
        `Because propagation is asynchronous, the <span class="term">staleness window</span> shrinks as the write spreads. The more replicas have it, the fewer reads can see the old value.`,
      ],
      callout: { kind: 'tip', text: 'Background propagation (and periodic anti-entropy sync) carries each write to every replica. The staleness window is just how long that spread takes.' },
      aside: [
        { kind: 'practice', text: `Cassandra uses a <span class="term">gossip</span> protocol so every node learns the cluster&apos;s membership and state by periodically swapping information with a few peers — the same epidemic style of spread the "gossip" name describes.` },
        { kind: 'gotcha', text: `Keep two things separate: a write&apos;s coordinator pushes it to the key&apos;s replicas directly, while <b>hinted handoff</b> covers the case where one of those replicas is <em>down</em> — the coordinator stashes a hint and replays it when the node returns. Gossip spreads membership, not the row data itself.` },
      ],
      metrics: { replicas: 3, staleness: 40, conflicts: 0, availability: 100 },
      scene: { view: 'propagate', note: 'v2 hops replica → replica until the whole set has it.' },
    },
    { // 3 — HOW IT WORKS
      chapter: 'technique', short: 'Resolve',
      title: 'When two writes race, pick a winner',
      body: [
        `What if two clients write <em>different</em> values to <em>different</em> replicas at once? Now the copies genuinely <b>conflict</b> — there is no single “latest” yet. The system must resolve it deterministically so every replica lands on the same answer.`,
        `The simplest rule is <span class="term">last-write-wins</span>: tag each write with a timestamp (or version), and the highest one wins everywhere. Richer systems merge with version vectors or CRDTs, but the goal is identical — one agreed value.`,
      ],
      callout: { kind: 'insight', text: 'Concurrent writes create conflicts. A deterministic rule — last-write-wins by timestamp, or a merge via version vectors / CRDTs — makes every replica resolve to the same value.' },
      aside: [
        { kind: 'practice', text: `Cassandra resolves at the <em>cell</em> level by last-write-wins on a per-column timestamp. Riak instead tracks causality with version vectors and, if it can&apos;t decide, returns <span class="term">siblings</span> for the application to merge — pushing the choice to where the meaning lives.` },
        { kind: 'gotcha', text: `LWW is only as trustworthy as the clocks behind it. A few hundred milliseconds of clock skew between nodes can let an <em>older</em> write carry the higher timestamp and silently overwrite a newer one — a real, hard-to-debug source of data loss.` },
      ],
      changes: ['+ two writes race', '~ conflict detected', '✓ last-write-wins picks v2'],
      metrics: { replicas: 3, staleness: 60, conflicts: 1, availability: 100 },
      scene: { view: 'resolve', note: 'vA and vB collide; the later timestamp wins on every replica.' },
    },
    { // 4 — TRADE-OFF
      chapter: 'tradeoff', short: 'Trade',
      title: 'Always up, sometimes behind',
      body: [
        `The payoff is big: because no write waits for the whole cluster, the system stays <b>fast and available</b> even when replicas are slow or a network link drops. Every replica can serve reads and accept writes on its own.`,
        `The cost is <span class="term">stale reads</span>. For a shopping cart or a “likes” count that is fine; for a bank balance it is not. Use eventual consistency where <em>availability</em> matters more than reading the very latest value.`,
      ],
      callout: { kind: 'warn', text: 'Eventual consistency buys high availability and low latency by allowing temporary staleness. Great for carts, counters and feeds — wrong for anything needing a single up-to-the-instant truth.' },
      aside: [
        { kind: 'practice', text: `Amazon&apos;s original Dynamo backed the shopping cart precisely because "add to cart" must never fail, even during failures — it stays writable and reconciles divergent carts afterward. Availability was worth more than always reading the exact latest cart.` },
        { kind: 'gotcha', text: `That same cart exposes the sharp edge: merging divergent replicas with an "add wins" rule can <b>resurrect a deleted item</b> — the classic eventual-consistency anomaly from the Dynamo paper. Convergence guarantees agreement, not that the agreed value is what the user wanted.` },
      ],
      metrics: { replicas: 3, staleness: 180, conflicts: 0, availability: 100 },
      scene: { view: 'tradeoff', note: 'Partition one replica: it still serves, just a little behind.' },
    },
    { // 5 — RECAP
      chapter: 'recap', short: 'Recap',
      title: 'Disagree now, agree soon',
      body: [
        `Eventual consistency trades instant agreement for availability: replicas accept writes without waiting, diverge briefly, then converge as updates propagate and conflicts resolve. The guarantee is the destination, not the schedule.`,
        `It underpins Dynamo-style stores, DNS and shopping carts the world over. Next come its relatives — <b>read repair</b> and <b>anti-entropy</b>, the mechanics that actually drive replicas back together.`,
      ],
      callout: { kind: 'insight', text: 'Accept writes anywhere, sync in the background, resolve conflicts deterministically — and every replica ends up agreeing. Availability now, consistency soon.' },
      aside: [
        { kind: 'practice', text: `This model traces to Amazon&apos;s 2007 Dynamo paper and now underpins Cassandra, Riak and DynamoDB, as well as DNS — whose updates propagate only as cached records expire by their TTL. "Eventually consistent" is the default state of much of the internet.` },
        { kind: 'gotcha', text: `"Eventually" has no built-in time bound and plain eventual gives no monotonic-read guarantee, so two successive reads can still appear to go backwards. If users need read-your-writes, layer session guarantees on top — don&apos;t assume eventual provides them.` },
      ],
      metrics: { replicas: 3, staleness: 0, conflicts: 0, availability: 100 },
      scene: { view: 'recap', note: 'All replicas converged on v2 — one value, eventually.' },
    },
  ],
};
