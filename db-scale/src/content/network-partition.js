/* content/network-partition.js — the "Network Partition" lesson, as DATA. Same
   shape as the other db-scale lessons: each step is { chapter, short, title,
   body[], callout, changes?, metrics, scene }. `scene` is a view-snapshot
   consumed by db/network-partition-scene.js. */

export const networkPartitionLesson = {
  id: 'network-partition',
  title: 'Network Partition',
  group: 'Distributed Systems',
  summary: 'When the network splits a cluster into islands that cannot talk — though every node is alive. It is indistinguishable from a slow link or a dead peer, and it forces the hardest choice in distributed systems.',
  minutes: 9,
  level: 'intermediate',
  metrics: ['nodes2', 'availability', 'partitions', 'suspected'],
  legend: ['read', 'write'],
  goals: [
    { text: 'A partition cuts the cluster yet leaves every node healthy', step: 0 },
    { text: 'You cannot tell a partition from a slow or crashed peer', step: 1 },
    { text: 'CP: only the majority acts, the minority refuses writes', step: 2 },
    { text: 'AP: both sides serve and reconcile later', step: 3 },
    { text: 'During a partition you must pick consistency or availability', step: 4 },
  ],

  check: {
    q: `Node A has heard nothing from node B for 5 seconds; its messages go unanswered. What can A correctly conclude?`,
    answer: 2,
    options: [
      { text: `B has crashed, so its data should be re-replicated elsewhere`, why: `B could just as easily be alive behind a partition, or paused by GC. Acting as if it were dead is how a second leader gets elected.` },
      { text: `The link is partitioned, so B is still up and serving clients`, why: `B might really have crashed. A cannot tell a partition apart from a dead peer, so this is a guess as well.` },
      { text: `Nothing certain: crash, partition and slowness look identical`, why: `Right. All three mean “I sent a message and heard nothing back”. Any action A takes on a timeout is a guess that might be wrong.` },
      { text: `Waiting another 30 seconds will reveal which case it is`, why: `On an asynchronous network no timeout is long enough to be certain; waiting longer only makes A slower to react.` },
    ],
  },

  steps: [
    { // 0 — PROBLEM
      chapter: 'problem', short: 'The split',
      title: 'The network cuts the cluster in two',
      body: [
        `A switch dies, a cable is pulled, a cloud zone loses its link. Suddenly the cluster is torn into two groups that <b>cannot reach each other</b> — yet every node is perfectly healthy, still running, still answering clients that happen to reach it.`,
        `This is a <span class="term">network partition</span>: not a crash, not a slowdown, but a <em>split</em>. Each island believes it is the whole world. The danger is that both keep accepting work while blind to the other.`,
      ],
      callout: { kind: 'warn', text: 'A partition leaves nodes alive but unable to communicate. Each side can keep serving clients while completely unaware the other side even exists.' },
      aside: [
        { kind: 'practice', text: `Partitions are concrete operational events, not theory: a 2011 AWS EC2 outage was triggered when a routine network change shifted traffic onto a lower-capacity link, isolating a slice of the fleet. Bad config pushes and switch firmware bugs cause more partitions than cut cables do.` },
        { kind: 'gotcha', text: `A partition need not be a full cut — <em>asymmetric</em> and <em>partial</em> partitions are common, where A reaches B but B cannot reach A, or only certain ports are blocked. These break detectors that assume connectivity is symmetric and all-or-nothing.` },
      ],
      metrics: { nodes2: 5, availability: 100, partitions: 1, suspected: 0 },
      scene: { view: 'split', note: 'One switch fails and the cluster becomes two islands — both still alive.' },
    },
    { // 1 — PROBLEM
      chapter: 'problem', short: 'Looks like what?',
      title: 'A partition looks exactly like a dead peer',
      body: [
        `Here is the cruel part. From one node's point of view, a partitioned peer and a <b>crashed</b> peer and a merely <b>slow</b> peer are <em>identical</em>: all three just mean “I sent a message and heard nothing back.”`,
        `You cannot wait forever to be sure, and you cannot know the difference. So a node must <span class="term">guess</span> — and whatever it guesses, it may be wrong, which is why partition handling is so hard.`,
      ],
      callout: { kind: 'insight', text: 'Silence is ambiguous: a partition, a crash and a slow network are indistinguishable from the outside. Every timeout is a guess that might be wrong.' },
      aside: [
        { kind: 'practice', text: `A long JVM stop-the-world GC pause produces the same silence as a partition — the node is alive but frozen for seconds. Kyle Kingsbury's Jepsen analyses repeatedly show systems mistaking a GC-paused leader for a dead one and electing a second, exactly as a partition would.` },
        { kind: 'gotcha', text: `You cannot fix the ambiguity by waiting longer — that only converts "might be partitioned" into "definitely slow to react." On an asynchronous network there is no timeout long enough to be certain and short enough to be useful; the guess is unavoidable.` },
      ],
      metrics: { nodes2: 5, availability: 100, partitions: 1, suspected: 2 },
      scene: { view: 'ambiguous', note: 'No reply could mean crashed, slow, or partitioned — the sender cannot tell.' },
    },
    { // 2 — HOW IT WORKS
      chapter: 'technique', short: 'CP side',
      title: 'Consistency first: only the majority acts',
      body: [
        `One answer is to pick <span class="term">consistency</span>. Require a quorum — a majority — for every write. During a split, only the side holding more than half the nodes can reach quorum, so <b>only it keeps writing</b>. The minority side detects it is outnumbered and <b>refuses writes</b>, staying read-only.`,
        `There is at most one majority, so there is at most one source of truth. No two sides ever diverge. The cost: the minority is <em>unavailable</em> for writes until the partition heals.`,
      ],
      callout: { kind: 'tip', text: 'A CP system lets only the majority side accept writes; the minority halts. One truth is preserved, but the minority goes dark until the network recovers.' },
      aside: [
        { kind: 'practice', text: `This is how <b>etcd</b> and <b>ZooKeeper</b> behave: both are quorum-based (Raft and Zab), so on a 3-of-5 split only the 3-side keeps committing and the 2-side rejects writes. Kubernetes stores all cluster state in etcd precisely to get this single-source-of-truth guarantee.` },
        { kind: 'gotcha', text: `"Majority" is counted over the <em>configured</em> cluster, not the reachable nodes — a 2-node minority knows it's a minority only because it knows N=5. This is why safely changing cluster membership needs a special joint-consensus step; get it wrong and two "majorities" can form.` },
      ],
      changes: ['+ majority side keeps writing', '− minority side refuses writes', '✓ no divergence possible'],
      metrics: { nodes2: 5, availability: 60, partitions: 1, suspected: 2 },
      scene: { view: 'cp', note: 'Three-node majority keeps serving; the two-node minority goes read-only.' },
    },
    { // 3 — HOW IT WORKS
      chapter: 'technique', short: 'AP side',
      title: 'Availability first: both sides keep serving',
      body: [
        `The other answer is to pick <span class="term">availability</span>. Let <b>both</b> sides keep accepting reads and writes, even while partitioned. No client is ever told “no” — every island stays up.`,
        `The price is that the two sides <span class="term">diverge</span>: they accept conflicting writes and must <b>reconcile later</b>, once they can talk again, using version vectors, last-writer-wins, or merge logic. You traded a clean single truth for always-on service.`,
      ],
      callout: { kind: 'warn', text: 'An AP system keeps both sides writable during a partition, so they diverge and must be reconciled afterward — risking lost updates or a split-brain if reconciliation is sloppy.' },
      aside: [
        { kind: 'practice', text: `<b>Dynamo-style</b> stores (Cassandra, Riak) are the canonical AP designs: both sides take writes and reconcile with version vectors or last-write-wins. Amazon's original shopping cart famously chose AP — a cart that's always writable, even if a deleted item occasionally resurrects on merge.` },
        { kind: 'gotcha', text: `Last-write-wins silently <b>loses data</b>: of two concurrent writes it keeps one by timestamp and discards the other, and clock skew can even keep the <em>older</em> value. CRDTs or version vectors preserve both sides for a real merge — LWW only looks clean because it throws conflicts away.` },
      ],
      changes: ['+ both sides keep writing', '~ versions diverge across the split', '+ reconcile when the partition heals'],
      metrics: { nodes2: 5, availability: 100, partitions: 1, suspected: 0 },
      scene: { view: 'ap', note: 'Both islands keep writing — divergence now, reconciliation later.' },
    },
    { // 4 — TRADE-OFF
      chapter: 'tradeoff', short: 'Pick one',
      title: 'During a partition, you must choose',
      body: [
        `This is the heart of the <span class="term">CAP theorem</span>. Partitions are not optional — on a real network they <b>will</b> happen. And while one is happening, you cannot have both perfect consistency <em>and</em> full availability. You get to keep one.`,
        `Fencing and quorums (CP) stop split-brain but take the minority offline. Serving everywhere (AP) stays up but risks divergence. The right call depends on the data: a bank balance wants CP; a shopping cart or “like” counter is happy with AP.`,
      ],
      callout: { kind: 'insight', text: 'CAP: when partitioned, choose consistency (halt the minority) or availability (let both sides diverge). You cannot have both — pick per the data’s needs.' },
      aside: [
        { kind: 'practice', text: `The choice is often <em>per-table</em>, not per-system: <b>Cassandra</b> lets you set consistency per query, so the same cluster can serve a "like" counter at <code>ONE</code> (AP-leaning) and a balance at <code>QUORUM</code> (CP-leaning). Pick the level at the operation, matched to the data.` },
        { kind: 'gotcha', text: `CAP only governs behaviour <em>during</em> a partition — the richer model is PACELC (Abadi): <b>E</b>lse, when there is no partition, you still trade <b>L</b>atency against <b>C</b>onsistency. A system can be CP yet still choose low latency over strong consistency in normal operation.` },
      ],
      metrics: { nodes2: 5, availability: 80, partitions: 1, suspected: 1 },
      scene: { view: 'cap', note: 'The fork in the road: CP halts the minority, AP keeps both sides live.' },
    },
    { // 5 — RECAP
      chapter: 'recap', short: 'Recap',
      title: 'Design the behavior before the split happens',
      body: [
        `Partitions are a fact of distributed life, not an edge case. The question is never “will the network split?” but “what happens <em>when</em> it does?” — and that behavior must be chosen deliberately, long before the cable is pulled.`,
        `Choose CP and you must handle minority downtime; choose AP and you must handle reconciliation. Either way the next problems are the same two: a <b>split-brain</b> if you choose wrong, and <b>recovery</b> once the partition finally heals.`,
      ],
      callout: { kind: 'insight', text: 'Partitions are inevitable. Decide up front whether each piece of data favors consistency or availability — then build the healing and anti-split-brain path to match.' },
      aside: [
        { kind: 'tryit', text: `Test your choice instead of assuming it: <b>Jepsen</b> and the <code>comcast</code> / Linux <code>tc netem</code> tools let you inject a partition between nodes on a laptop (<code>iptables -A INPUT -s &lt;peer&gt; -j DROP</code> is the crudest version) and watch whether your cluster halts, diverges, or corrupts.` },
        { kind: 'gotcha', text: `The dangerous state is the <em>heal</em>, not the split: reconciliation code runs rarely, so it's the least-tested path and where silent data loss hides. Design and test the merge/recovery logic as carefully as the steady state — partitions end as abruptly as they begin.` },
      ],
      metrics: { nodes2: 5, availability: 100, partitions: 0, suspected: 0 },
      scene: { view: 'recap', note: 'One cluster, healed — because its partition behavior was designed in advance.' },
    },
  ],
};
