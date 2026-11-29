/* content/quorum.js — the "Quorum" lesson, as DATA. Same shape as the other
   db-scale lessons: each step is { chapter, short, title, body[], callout,
   changes?, metrics, scene }. `scene` is a view-snapshot consumed by
   db/quorum-scene.js. */

export const quorumLesson = {
  id: 'quorum',
  title: 'Quorum',
  group: 'Distributed Systems',
  summary: 'How a cluster agrees without a central boss: require a majority for every decision, and lean on the fact that any two majorities must overlap.',
  minutes: 8,
  level: 'intermediate',
  metrics: ['nodes2', 'votes', 'availability', 'latency'],
  legend: ['read', 'write'],
  goals: [
    { text: 'Why a lone node must never decide alone', step: 0 },
    { text: 'A quorum is a majority: ⌈N/2⌉+1', step: 1 },
    { text: 'Any two majorities always intersect', step: 2 },
    { text: 'A partition lets only the majority side act', step: 3 },
    { text: 'Why odd cluster sizes beat even ones', step: 4 },
  ],

  steps: [
    { // 0 — PROBLEM
      chapter: 'problem', short: 'Who decides?',
      title: 'If anyone can decide, nobody agrees',
      body: [
        `A cluster has no boss — every node is a peer. So who gets to say a value is <em>committed</em>? If the answer is “whoever acts first,” you have a problem: let the network split the cluster in two, and each half can happily decide something <b>different</b>.`,
        `One side marks an order <span class="term">paid</span>, the other marks it <span class="term">cancelled</span> — and both think they won. This is <span class="term">split-brain</span>, and it comes straight from letting a minority act on its own.`,
      ],
      callout: { kind: 'warn', text: 'If any node (or small group) can decide alone, a network split lets two halves commit opposite things. Agreement needs a rule that only one group can ever satisfy.' },
      aside: [
        { kind: 'practice', text: `This is exactly why coordination services like <b>ZooKeeper</b>, <b>etcd</b> and <b>Consul</b> exist: applications offload "who decides" to a quorum-based ensemble rather than trusting any single process to be authoritative.` },
        { kind: 'gotcha', text: `Split-brain is not just theory — a mis-configured two-datacenter cluster with no tie-breaker can genuinely accept conflicting writes on both sides during a link failure, which is why operators add a lightweight <span class="term">witness</span> or arbiter node.` },
      ],
      metrics: { nodes2: 5, votes: 1, availability: 100, latency: 20 },
      scene: { view: 'why', note: 'Two peers, a split network, two opposite decisions — and no referee.' },
    },
    { // 1 — SOLUTION
      chapter: 'solution', short: 'Majority',
      title: 'Require a majority — a quorum',
      body: [
        `The rule: no decision counts until a <span class="term">quorum</span> of nodes agrees, where a quorum is a strict majority — <code>⌈N/2⌉+1</code>. For five nodes, that is three.`,
        `Now a single node, or any minority, simply <b>cannot</b> commit anything. To make a change you must round up more than half the cluster, so the decision is never one machine’s private opinion.`,
      ],
      callout: { kind: 'insight', text: 'A quorum is a majority: ⌈N/2⌉+1. Require one for every decision and, at most, only one group can ever hold it at a time.' },
      aside: [
        { kind: 'practice', text: `A 3-node ensemble needs 2 to agree, a 5-node ensemble needs 3. In Cassandra you pick this per query: <code>QUORUM</code> on an <code>RF=3</code> table waits for 2 of the 3 replicas, giving strong consistency when combined with quorum writes.` },
        { kind: 'gotcha', text: `More nodes does <em>not</em> mean faster writes. Every commit must reach a majority, so a 7-node cluster pays higher write latency than a 3-node one — you add nodes for fault tolerance, not throughput.` },
      ],
      changes: ['+ quorum rule: majority to act', '~ minorities can no longer commit', '+ 3 of 5 = a quorum'],
      metrics: { nodes2: 5, votes: 3, availability: 100, latency: 30 },
      scene: { view: 'majority', note: 'Three of five form a quorum — a proposal needs their votes to pass.' },
    },
    { // 2 — HOW IT WORKS
      chapter: 'technique', short: 'Intersection',
      title: 'Any two majorities must overlap',
      body: [
        `Here is the magic that makes quorums <em>safe</em>, not just democratic. Pick any two majorities of the same cluster. Because each holds more than half the nodes, they <b>cannot be disjoint</b> — there is always at least one node in both.`,
        `That shared node remembers what it already agreed to, so two majorities can never approve contradictory decisions. Overlap turns “a majority” into “the single source of truth.”`,
      ],
      callout: { kind: 'insight', text: 'Any two majorities of N share at least one node. That guaranteed overlap is what makes two contradictory decisions impossible.' },
      aside: [
        { kind: 'practice', text: `This overlap property is the exact same principle behind <b>R + W &gt; N</b> in Dynamo-style quorum reads/writes: forcing the read set and write set to intersect guarantees a read sees the latest write.` },
        { kind: 'gotcha', text: `The overlap only protects decisions made under the <em>same</em> membership view. If two halves disagree about who the members even are (a botched reconfiguration), their "majorities" can be computed against different Ns and fail to overlap — which is why membership changes themselves go through consensus.` },
      ],
      metrics: { nodes2: 5, votes: 3, availability: 100, latency: 30 },
      scene: { view: 'intersect', note: 'Majority A and majority B must share a node — it holds the line.' },
    },
    { // 3 — HOW IT WORKS
      chapter: 'technique', short: 'Partition',
      title: 'Under a split, only the majority acts',
      body: [
        `Now cut the five-node cluster into a group of three and a group of two. The <b>three-side</b> still has a quorum, so it keeps serving writes. The <b>two-side</b> cannot reach three, so it must <span class="term">stop</span> — it refuses writes rather than risk diverging.`,
        `The minority stays available for reads of what it already knows, but it will not invent new decisions. There is only ever one majority, so there is only ever one truth.`,
      ],
      callout: { kind: 'tip', text: 'During a partition only the side holding a majority may act; the minority halts. You trade the minority’s availability for a guarantee of consistency.' },
      aside: [
        { kind: 'practice', text: `This is the <b>CP</b> corner of the CAP theorem in action: etcd and ZooKeeper deliberately choose to reject writes on the minority side rather than risk divergence. The minority nodes typically return an error until they can rejoin a majority.` },
        { kind: 'gotcha', text: `A stale leader on the minority side can still <em>think</em> it is leader for a moment. Consensus protocols handle this with lease timeouts and term/epoch numbers, so its writes are refused once a new majority elects a fresh leader.` },
      ],
      changes: ['+ majority side keeps writing', '− minority side halts writes', '✓ no split-brain possible'],
      metrics: { nodes2: 5, votes: 3, availability: 60, latency: 45 },
      scene: { view: 'partition', note: 'Three can act, two must wait — the split produces no contradiction.' },
    },
    { // 4 — TRADE-OFF
      chapter: 'tradeoff', short: 'Odd N',
      title: 'Why clusters prefer odd numbers',
      body: [
        `If a majority is the goal, an <b>even</b> cluster has a nasty failure: six nodes can split cleanly into <span class="term">three and three</span>. Neither side is a majority, so <em>neither</em> can act — the whole cluster deadlocks.`,
        `Five nodes can only split 3–2, and the 3 always wins. In fact a 6-node cluster tolerates the same single-node failures as a 5-node one, at higher cost — so real systems run <b>3, 5, or 7</b> nodes, never even counts.`,
      ],
      callout: { kind: 'warn', text: 'An even N can split into two equal halves with no majority — a deadlock. Odd sizes avoid ties and tolerate the same failures more cheaply.' },
      aside: [
        { kind: 'practice', text: `The <b>etcd</b> and <b>ZooKeeper</b> operational guides both recommend ensembles of 3, 5, or 7. A 5-node cluster tolerates 2 failures; a 6-node cluster <em>also</em> tolerates only 2, so the extra machine buys nothing but cost.` },
        { kind: 'gotcha', text: `Because of this, you never add a single node to an even-looking plan to "be safe." Going from 3 to 4 nodes actually <em>lowers</em> resilience against a clean split while raising quorum size — jump straight from 3 to 5.` },
      ],
      metrics: { nodes2: 6, votes: 3, availability: 0, latency: 999 },
      scene: { view: 'even', note: 'Six nodes, split 3–3: no majority, no progress. Prefer odd N.' },
    },
    { // 5 — RECAP
      chapter: 'recap', short: 'Recap',
      title: 'Majorities that overlap act as one',
      body: [
        `A quorum turns a crowd of equal peers into a single decision-maker: require a majority, and because majorities always intersect, the cluster can never contradict itself — even across crashes and partitions.`,
        `This one idea sits underneath nearly everything that follows — <b>leader election</b>, <b>consensus</b> (Raft, Paxos) and <b>replicated writes</b> all commit by quorum. Keep N odd and let the majority speak.`,
      ],
      callout: { kind: 'insight', text: 'Intersecting majorities let many nodes act as one — the backbone of consensus, leader election and replicated writes. Prefer odd N.' },
      aside: [
        { kind: 'practice', text: `<b>Raft</b> (etcd, Consul, CockroachDB, TiKV) and <b>Paxos</b> (Google Chubby, Spanner) both commit a log entry only once a majority has persisted it — the same quorum rule, dressed in leader election and log replication.` },
        { kind: 'tryit', text: `Watch it live: run a 3-node cluster with <code>etcd</code>, then <code>kill</code> one node. Writes keep succeeding (2 of 3 is a majority). Kill a second and writes block immediately — the surviving node cannot form a quorum.` },
      ],
      metrics: { nodes2: 5, votes: 3, availability: 100, latency: 35 },
      scene: { view: 'recap', note: 'One quorum, one truth — the foundation for agreement at scale.' },
    },
  ],
};
