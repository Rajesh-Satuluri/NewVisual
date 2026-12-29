/* content/cap-theorem.js — the "CAP Theorem" lesson, as DATA. Same shape as
   content/dbms.js: each step is { chapter, short, title, body[], callout,
   changes?, metrics, scene }. Rendered through the shared course shell;
   `scene` is consumed by db/cap-theorem-scene.js. */

export const capTheoremLesson = {
  id: 'cap-theorem',
  title: 'CAP Theorem',
  group: 'Distributed Systems',
  summary: 'The rule every distributed database bumps into: when the network splits, you can keep answering or you can stay consistent — not both. Everything else is how gracefully you make that choice.',
  minutes: 9,
  level: 'intermediate',
  metrics: ['nodes2', 'availability', 'latency', 'partitions'],
  legend: ['read', 'write'],
  goals: [
    { text: 'What Consistency, Availability and Partition-tolerance each mean', step: 0 },
    { text: 'Why a partition is a when, not an if', step: 1 },
    { text: 'The CP choice: stay correct, give up the minority', step: 2 },
    { text: 'The AP choice: stay up, let values diverge', step: 3 },
    { text: 'Picking CP or AP per workload', step: 4 },
  ],

  check: {
    q: `A 5-node CP store (using Raft) is split 3 / 2 by a partition. A client connected to a node on the 2-node side tries to write <code>x = 5</code>. What happens?`,
    answer: 2,
    options: [
      { text: `It is accepted, and merged with the other side when the partition heals`, why: `Accepting writes on both sides and reconciling later is the AP stance. A CP store will not let the two sides diverge.` },
      { text: `It is accepted, because the client can still reach a working node`, why: `Reaching a node is not enough in a CP store: a write must be confirmed by a majority, and 2 of 5 is not one.` },
      { text: `It is rejected with an error, while the 3-node side keeps serving`, why: `Right. Only the majority side can confirm writes. The minority turns clients away: availability is given up for them, not for everyone.` },
      { text: `The whole cluster stops taking writes until the partition heals`, why: `That only happens when no side holds a majority. Here the 3-node side still has one and keeps serving.` },
    ],
  },

  steps: [
    { // 0 — the three properties
      chapter: 'technique', short: 'C · A · P',
      title: 'Three properties, one tension',
      body: [
        `Spread a database across machines and three desirable properties start to compete. <span class="term">Consistency</span> (C): every read returns the most recent write — all clients see one agreed value. <span class="term">Availability</span> (A): every request reaches a working node and gets a non-error answer. <span class="term">Partition-tolerance</span> (P): the system keeps running even when the network drops or delays messages between nodes.`,
        `The CAP theorem says a distributed store cannot guarantee all three at the same moment. The catch is subtle — the conflict is invisible until the network misbehaves.`,
      ],
      callout: { kind: 'insight', text: 'C = one truth everyone sees · A = always an answer · P = survives a broken network. CAP is about what happens when these collide.' },
      aside: [
        { kind: 'practice', text: `The sharper modern framing is <b>PACELC</b> (Abadi): <em>if</em> Partitioned, choose A or C; <b>Else</b>, choose <span class="term">Latency</span> or <span class="term">Consistency</span>. By that label Cassandra and Dynamo are <code>PA/EL</code>, while Spanner is <code>PC/EC</code> — consistent even when there is no partition at all.` },
        { kind: 'gotcha', text: `The popular "pick 2 of 3" slogan is misleading. On a real network you can&apos;t give up <b>P</b>, so you are only ever choosing between <b>C</b> and <b>A</b> — and only <em>during</em> a partition. Brewer himself later walked back the 2-of-3 shorthand.` },
      ],
      metrics: { nodes2: 3, availability: 100, latency: 5, partitions: 0 },
      scene: { view: 'three', note: 'Consistency, Availability, Partition-tolerance — you can’t pin all three at once.' },
    },
    { // 1 — the partition
      chapter: 'problem', short: 'Partition',
      title: 'The network splits in two',
      body: [
        `Networks are not reliable. A switch fails, a cable is cut, a data-centre link saturates — and suddenly your cluster is sliced into two groups that each keep running but can no longer hear each other. That is a <span class="term">partition</span>.`,
        `Both halves are alive. Clients can still reach nodes on either side. The only thing lost is the ability of the two halves to agree. In a system spanning machines, P is not a feature you can switch off — it is a condition the world imposes on you.`,
      ],
      callout: { kind: 'warn', text: 'A partition isn’t an exotic failure — it’s a normal Tuesday at scale. You don’t choose whether to tolerate it; you only choose how.' },
      aside: [
        { kind: 'gotcha', text: `A node that is merely <em>slow</em> — a long GC pause, a saturated disk — looks identical to a partitioned one from the outside. The rest of the cluster can&apos;t tell "down" from "unreachable," which is exactly why failure detection is built on timeouts and suspicion, not certainty.` },
        { kind: 'tryit', text: `This is how <span class="term">Jepsen</span> stress-tests real databases: it induces partitions on purpose (for example with <code>iptables</code> DROP rules or <code>tc</code>) while hammering the cluster, then checks whether the responses could have come from a correct system.` },
      ],
      changes: ['+ network split into two halves', '~ each half still serving clients', '− halves can’t reach each other'],
      metrics: { nodes2: 5, availability: 100, latency: 20, partitions: 1 },
      scene: { view: 'partition', note: 'Two halves, both up, newly blind to each other — the moment CAP is about.' },
    },
    { // 2 — CP
      chapter: 'tradeoff', short: 'Choose C',
      title: 'CP: stay correct, lose the minority',
      body: [
        `One answer: refuse to be wrong. The side that can still form a majority keeps serving; the <span class="term">minority</span> side, unable to confirm its writes with the rest, rejects them and returns errors.`,
        `No node ever hands back stale or conflicting data, so <b>Consistency</b> holds — but clients stuck on the minority side are turned away, so <b>Availability</b> is sacrificed for them. This is the <span class="term">CP</span> stance: a correct answer or no answer.`,
      ],
      callout: { kind: 'tip', text: 'CP systems (consensus stores like ZooKeeper, etcd, Spanner) would rather fail a request than return the wrong value.' },
      aside: [
        { kind: 'practice', text: `These stores need a majority quorum to make progress: <code>etcd</code> uses Raft, ZooKeeper uses ZAB. In a 5-node cluster split 3&nbsp;/&nbsp;2, the 3-node side keeps serving and the 2-node minority rejects writes — and if no side holds a majority, the <em>whole</em> cluster stalls.` },
        { kind: 'gotcha', text: `"CP" does not mean the system goes fully dark — only clients on the minority side are turned away. The cost is availability <em>for them</em>, not a cluster-wide outage, unless the partition leaves no majority anywhere.` },
      ],
      changes: ['+ majority stays consistent', '− minority rejects writes', '~ availability drops on the cut-off side'],
      metrics: { nodes2: 5, availability: 60, latency: 40, partitions: 1 },
      scene: { view: 'cp', note: 'Minority refuses writes it can’t confirm — consistent, but unavailable there.' },
    },
    { // 3 — AP
      chapter: 'tradeoff', short: 'Choose A',
      title: 'AP: stay up, let values diverge',
      body: [
        `The other answer: never stop answering. Both halves accept reads and writes independently, so every client gets served — <b>Availability</b> is preserved everywhere.`,
        `The price is that the two sides now hold different values for the same key (<code>x = 1</code> here, <code>x = 2</code> there). <b>Consistency</b> is temporarily given up; once the partition heals, the system must <span class="term">reconcile</span> the conflict (last-write-wins, version vectors, merge). This is the <span class="term">AP</span> stance.`,
      ],
      callout: { kind: 'insight', text: 'AP systems (Dynamo, Cassandra, Riak) keep serving through a split and repair divergence afterward — eventual consistency.' },
      aside: [
        { kind: 'practice', text: `Cassandra at <code>CL=ONE</code> happily serves both sides of a split and reconciles afterward by <span class="term">last-write-wins</span> on the write timestamp. Riak takes conflicts more seriously: it tracks causality with version vectors and can hand the application multiple <em>siblings</em> to merge.` },
        { kind: 'gotcha', text: `Last-write-wins is lossy: when two writes are truly concurrent, the "loser" is silently discarded with no record it ever existed. If both updates mattered, you need version vectors or <span class="term">CRDTs</span>, not a timestamp tiebreaker.` },
      ],
      changes: ['+ every node keeps serving', '~ the two halves diverge', '+ reconcile once the split heals'],
      metrics: { nodes2: 5, availability: 100, latency: 12, partitions: 1 },
      scene: { view: 'ap', note: 'Both sides answer and drift apart — available now, reconciled later.' },
    },
    { // 4 — the choice
      chapter: 'tradeoff', short: 'CP vs AP',
      title: 'Which side of the line?',
      body: [
        `The choice isn’t global or permanent — it’s per system, sometimes per operation. A bank ledger or a lock service leans <span class="term">CP</span>: better to stall than to double-spend. A shopping cart, feed, or metrics pipeline leans <span class="term">AP</span>: better to keep serving and tidy up later.`,
        `Note what’s <em>not</em> on the menu: giving up P. When there’s no partition, a good system delivers both C and A; CAP only forces the trade during the split itself.`,
      ],
      callout: { kind: 'tip', text: 'Ask per use case: is a wrong-but-fast answer worse than no answer? Yes → CP. No → AP.' },
      aside: [
        { kind: 'practice', text: `The choice is often per-<em>request</em>, not per-system. Cassandra lets each query set its own consistency level, and DynamoDB exposes a <code>ConsistentRead</code> flag per read call — so one table serves both strong and eventual reads side by side.` },
        { kind: 'gotcha', text: `Consistency isn&apos;t free even without a partition. In DynamoDB a <b>strongly consistent read costs twice</b> the read capacity of an eventually consistent one — the stronger guarantee literally doubles the billed read units.` },
      ],
      metrics: { nodes2: 5, availability: 80, latency: 25, partitions: 1 },
      scene: { view: 'cptable', note: 'CP refuses rather than be wrong; AP answers rather than go dark.' },
    },
    { // 5 — recap
      chapter: 'recap', short: 'Recap',
      title: 'P is a given; C or A is the dial',
      body: [
        `On a real network, partitions will happen, so <b>P</b> is not negotiable. That turns CAP from “pick two of three” into a sharper statement: <em>when a partition strikes, choose Consistency or Availability.</em>`,
        `Everything downstream — quorums, consensus, eventual consistency, read-repair — is machinery for making that choice safely and healing afterward. The next lessons build exactly that machinery.`,
      ],
      callout: { kind: 'insight', text: 'Partition-tolerance is mandatory; the real design decision is where you sit on the Consistency ⟷ Availability dial during a split.' },
      aside: [
        { kind: 'practice', text: `CP done well still gives you both C and A when the network is healthy. Google <span class="term">Spanner</span> is firmly CP, yet uses synchronized clocks (TrueTime) to offer <em>external consistency</em> globally — it only sacrifices availability during an actual partition, which Google&apos;s network makes rare.` },
        { kind: 'gotcha', text: `The "C" in CAP is <b>linearizability</b> — a specific ordering guarantee about replicas — not the "C" in ACID, which is about preserving invariants within a transaction. They share a letter and nothing else; don&apos;t let the overlap confuse a design discussion.` },
      ],
      metrics: { nodes2: 5, availability: 100, latency: 8, partitions: 0 },
      scene: { view: 'recap', note: 'P is fixed by the network; you tune between C and A when it breaks.' },
    },
  ],
};
