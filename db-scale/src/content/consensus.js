/* content/consensus.js — the "Consensus" lesson, as DATA. Same shape as the
   other db-scale lessons: each step is { chapter, short, title, body[],
   callout, changes?, metrics, scene }. `scene` is a view-snapshot consumed by
   db/consensus-scene.js. */

export const consensusLesson = {
  id: 'consensus',
  title: 'Consensus',
  group: 'Distributed Systems',
  summary: 'How a group of unreliable, equal nodes agree on one value — and all learn the same one — even when messages are lost and machines crash. The problem beneath leader election, atomic commit and replicated logs.',
  minutes: 9,
  level: 'advanced',
  metrics: ['nodes2', 'votes', 'term', 'availability'],
  legend: ['read', 'write'],
  goals: [
    { text: 'Why independent nodes struggle to pick one value', step: 0 },
    { text: 'Consensus = agreement + validity + termination', step: 1 },
    { text: 'A majority quorum makes a decision final and safe', step: 2 },
    { text: 'FLP: async + crashes means no guaranteed termination', step: 3 },
    { text: 'Majority-only progress costs latency but survives splits', step: 4 },
  ],

  check: {
    q: `A 5-node Raft cluster loses 3 nodes to crashes. The remaining 2 are healthy and can talk to each other. What happens to new writes?`,
    answer: 0,
    options: [
      { text: `They stop: quorum is 3 of the 5 configured nodes`, why: `Right. A majority is counted over the configured members, not the live ones. Two healthy nodes cannot form a quorum, so the cluster correctly makes no progress.` },
      { text: `They continue: 2 of the 2 live nodes is a majority`, why: `If quorum were counted over live nodes, both halves of a partition could each believe they had a majority and decide different values.` },
      { text: `They continue and are reconciled once the others return`, why: `Accept-and-reconcile is an AP design. Consensus never risks two decisions: it would rather pause than diverge.` },
      { text: `They resume once a randomized election timeout picks a leader`, why: `Randomized timeouts help elections finish, but a leader still needs majority votes. Timeouts buy liveness, never a way around the quorum rule.` },
    ],
  },

  steps: [
    { // 0 — PROBLEM
      chapter: 'problem', short: 'One value',
      title: 'Everyone must choose the same thing',
      body: [
        `A cluster of equal nodes each receives a proposal — “the new leader is N3”, “the next log entry is <code>x=7</code>”. They must all <b>decide the same value</b>, and once decided it can never be taken back. Sounds easy, until you remember the network: messages arrive late, out of order, or <span class="term">not at all</span>, and any node can crash mid-sentence.`,
        `You already saw two-phase commit freeze when the coordinator died, and three-phase commit still break under a partition. Neither is <span class="term">partition-safe</span>. So how does a group reach a decision that is guaranteed to be unique — with no single machine it depends on?`,
      ],
      callout: { kind: 'warn', text: 'With lost messages and crashing nodes, “just take a vote” is not enough: two nodes can each believe a different value won. Consensus is the problem of deciding one value, safely, anyway.' },
      aside: [
        { kind: 'practice', text: `This is why production coordinators like <b>etcd</b> and <b>ZooKeeper</b> never decide by a bare count: etcd runs Raft and ZooKeeper runs ZAB, and both require a <b>majority</b> (<code>N/2&nbsp;+&nbsp;1</code>) to accept before anything is "decided".` },
        { kind: 'gotcha', text: `A lost acknowledgement, not a wrong vote, is the usual culprit: a node can accept a value and crash before anyone learns it did, so the protocol must assume any message may vanish — never that silence means "no".` },
      ],
      metrics: { nodes2: 5, votes: 0, term: 1, availability: 100 },
      scene: { view: 'problem', note: 'Five peers, three different proposals, a lossy network — who decides, and how do all agree?' },
    },
    { // 1 — SOLUTION
      chapter: 'solution', short: 'Define it',
      title: 'A consensus protocol with three guarantees',
      body: [
        `A <span class="term">consensus protocol</span> is a set of rules every node follows that provably delivers three properties. <b>Agreement</b>: no two nodes ever decide different values. <b>Validity</b>: the value decided was actually proposed by someone — it isn’t invented. <b>Termination</b>: non-faulty nodes eventually decide.`,
        `The first two are <span class="term">safety</span> (nothing bad ever happens); the third is <span class="term">liveness</span> (something good eventually happens). A correct protocol never sacrifices safety — it would rather pause than let two values win.`,
      ],
      callout: { kind: 'insight', text: 'Consensus = Agreement + Validity + Termination. Agreement and validity are safety and must hold always; termination is liveness and may be delayed when the network misbehaves.' },
      aside: [
        { kind: 'practice', text: `These map onto real guarantees: Raft's <em>committed</em> flag and etcd's linearizable reads are agreement plus validity, while the election timeout that forces a new leader is how the system finally gets <em>termination</em>.` },
        { kind: 'gotcha', text: `Safety over liveness is not academic: during a leader election an etcd or Consul cluster will <b>reject writes</b> for a few hundred milliseconds rather than risk two leaders — it would rather pause than diverge.` },
      ],
      changes: ['+ rule everyone follows', '✓ agreement · validity · termination', '~ safety outranks liveness'],
      metrics: { nodes2: 5, votes: 0, term: 1, availability: 100 },
      scene: { view: 'define', note: 'The three promises every consensus protocol must keep — safety first.' },
    },
    { // 2 — HOW IT WORKS
      chapter: 'technique', short: 'Majority',
      title: 'Decide by majority, and overlap makes it final',
      body: [
        `The engine of safety is the <span class="term">quorum</span>: a value is decided only once a <b>majority</b> of nodes accept it. Because any two majorities of the same cluster must share at least one node, a second, different value can never also gather a majority — that shared node refuses it.`,
        `So one decision, and only one, can ever stick. And because a majority survives any <em>minority</em> of crashes, a decided value lives on even if some nodes die right after accepting it. Majority acceptance is both the safety rule and the durability rule.`,
      ],
      callout: { kind: 'insight', text: 'A value is decided when a majority accepts it. Overlapping majorities make two different decisions impossible, and a surviving majority keeps the decision durable through minority failures.' },
      aside: [
        { kind: 'practice', text: `This is why consensus clusters are almost always an <b>odd</b> size (3, 5, 7): 5 nodes need a quorum of 3 and tolerate 2 failures, but a 6-node cluster <em>also</em> needs 4 for quorum and still tolerates only 2 — the extra node buys no resilience and adds latency.` },
        { kind: 'gotcha', text: `Quorum is a majority of the <em>configured</em> members, not the live ones. If 3 of 5 nodes are down, the surviving 2 cannot form a quorum and the cluster stops accepting writes — two healthy machines, no progress.` },
      ],
      changes: ['+ accept needs a majority', '✓ overlap blocks a rival value', '✓ decision survives minority crashes'],
      metrics: { nodes2: 5, votes: 3, term: 2, availability: 100 },
      scene: { view: 'majority', note: 'Three of five accept x=7 — a majority. No rival value can also reach three.' },
    },
    { // 3 — HOW IT WORKS
      chapter: 'technique', short: 'FLP',
      title: 'The catch: you cannot guarantee it always finishes',
      body: [
        `There is a famous limit — the <span class="term">FLP result</span>. In a fully asynchronous network (no bound on message delay) where even one node may crash, <b>no deterministic protocol can guarantee termination</b>. A node can never tell “crashed” apart from “just slow”, so it may wait forever for the vote that settles things.`,
        `Real systems dodge this without breaking safety: they add <span class="term">timeouts</span> and a little <span class="term">randomness</span> (random election delays) so that, in practice, the cluster stops dithering and decides. Safety is never at risk — only how long liveness takes.`,
      ],
      callout: { kind: 'warn', text: 'FLP: in a purely async network with crashes, no protocol can promise it always terminates. Practical protocols add timeouts and randomness to make progress likely — never trading away agreement to do it.' },
      aside: [
        { kind: 'practice', text: `Raft's dodge is a <b>randomized election timeout</b> — the paper uses <code>150–300ms</code> — so candidates rarely time out at the same instant and split-vote stalemates resolve in a round or two.` },
        { kind: 'gotcha', text: `A node genuinely cannot tell "crashed" from "slow", which is why aggressive failure detectors cause <em>false</em> elections under load: a long GC pause or a slow disk can make a healthy leader look dead and trigger a needless failover.` },
      ],
      metrics: { nodes2: 5, votes: 2, term: 3, availability: 100 },
      scene: { view: 'flp', note: 'Is N4 crashed or just slow? Unanswerable — so termination needs timeouts, not pure logic.' },
    },
    { // 4 — TRADE-OFF
      chapter: 'tradeoff', short: 'Price',
      title: 'Majority-only progress: the CP tax',
      body: [
        `Consensus is unavoidably <span class="term">CP</span>. When a partition splits the cluster, only the side with a majority can decide; the minority side must <b>stop</b> accepting writes rather than risk a second decision. You trade the minority’s availability for a rock-solid guarantee of agreement.`,
        `It also costs <span class="term">round-trips</span>: every decision needs a proposer to reach and hear back from a majority, so latency rises with cluster size and distance. That is why consensus clusters stay small (3, 5, 7) and why not every write goes through them — but when you truly need one answer, it is the only partition-safe way to get it.`,
      ],
      callout: { kind: 'tip', text: 'Consensus favours consistency over availability (CP): the minority halts during a split, and each decision pays extra round-trips. Keep clusters small and route only decisions that must be unique through it.' },
      aside: [
        { kind: 'practice', text: `This is CAP's <b>CP</b> corner in production: during a partition an etcd or CockroachDB minority returns errors rather than stale data, whereas an AP store like Cassandra or Dynamo keeps serving both sides and reconciles later.` },
        { kind: 'gotcha', text: `Round-trips dominate geo-distributed clusters: every commit must reach a majority, so spreading 5 nodes across continents adds tens of milliseconds of WAN latency to <em>each</em> decision — a big reason Spanner leans on tight clock bounds and regional placement.` },
      ],
      changes: ['− minority halts on a split', '+ extra round-trips per decision', '✓ still the only partition-safe agreement'],
      metrics: { nodes2: 5, votes: 3, term: 4, availability: 60 },
      scene: { view: 'partition', note: 'Split 3–2: the majority decides, the minority halts. Consistency bought with availability.' },
    },
    { // 5 — RECAP
      chapter: 'recap', short: 'Recap',
      title: 'The foundation everything agreement rests on',
      body: [
        `Consensus takes a crowd of unreliable equals and makes them act as one reliable decider: majority acceptance gives agreement and durability, safety always outranks liveness, and timeouts tame the FLP limit in practice.`,
        `<b>Paxos</b> and <b>Raft</b> are the famous implementations — both commit a value once a majority accepts it, with Raft trading some of Paxos’s generality for being understandable (that’s next). Underneath, <span class="term">leader election</span>, <span class="term">replicated state machines</span> and <span class="term">distributed locks</span> all reduce to this one problem.`,
      ],
      callout: { kind: 'insight', text: 'Agree by majority, never break safety, lean on timeouts for liveness — that is consensus. Paxos and Raft implement it, and leader election, replicated logs and distributed locks all reduce to it.' },
      aside: [
        { kind: 'practice', text: `The two canonical families split by goal: <b>Paxos / Multi-Paxos</b> powers Google's Chubby and Spanner, while <b>Raft</b> — designed for understandability — powers etcd, Consul, CockroachDB and TiKV.` },
        { kind: 'gotcha', text: `Both commit at a majority, but neither makes reads correct for free: a naive "read from the leader" can return stale data after a silent leadership change, which is why systems add leases or quorum reads (etcd's linearizable-read option).` },
      ],
      metrics: { nodes2: 5, votes: 3, term: 4, availability: 100 },
      scene: { view: 'recap', note: 'One agreed value across the cluster — the backbone of coordinated distributed systems.' },
    },
  ],
};
