/* content/split-brain.js — the "Split-Brain" lesson, as DATA. Same shape as the
   other db-scale lessons: each step is { chapter, short, title, body[], callout,
   changes?, metrics, scene }. `scene` is a view-snapshot consumed by
   db/split-brain-scene.js. */

export const splitBrainLesson = {
  id: 'split-brain',
  title: 'Split-Brain',
  group: 'Distributed Systems',
  summary: 'The catastrophe quorum and fencing exist to prevent: a partition leaves both sides thinking they are in charge, each electing a leader and accepting writes — until the truth has forked in two.',
  minutes: 9,
  level: 'intermediate',
  metrics: ['nodes2', 'conflicts', 'availability', 'votes'],
  legend: ['read', 'write'],
  goals: [
    { text: 'How a partition breeds two leaders at once', step: 0 },
    { text: 'Why two brains corrupt a shared resource', step: 1 },
    { text: 'Quorum: only a majority may elect a leader', step: 2 },
    { text: 'Fencing tokens reject a stale leader’s writes', step: 3 },
    { text: 'The availability price of one guaranteed brain', step: 4 },
  ],

  check: {
    q: `Old leader (epoch 7) wakes from a 10-second GC pause, unaware that a new leader (epoch 8) has already written to the shared storage. It sends a write. What stops corruption?`,
    answer: 3,
    options: [
      { text: `Quorum: the old leader cannot win votes from a majority`, why: `Quorum stops a second leader from being elected, but this node is not campaigning; it is simply writing as if it still leads.` },
      { text: `A longer election timeout that would have avoided failover`, why: `It only trades split-brain risk for slower failover when a leader really dies; the lesson says you cannot tune your way out.` },
      { text: `Storage keeps whichever write has the newest wall-clock time`, why: `The stale write was sent just now, so it would carry a newer timestamp and win. Wall-clock ordering lets the old leader clobber data.` },
      { text: `Storage has seen epoch 8, so it rejects the epoch-7 write`, why: `Right. That is fencing: the resource remembers the highest token and refuses anything lower, even though the old leader never noticed it lost.` },
    ],
  },

  steps: [
    { // 0 — PROBLEM
      chapter: 'problem', short: 'Two leaders',
      title: 'A partition, and suddenly two leaders',
      body: [
        `A healthy cluster has one <span class="term">leader</span> taking writes and followers trailing it. Now the network splits. The followers on the far side can no longer see the leader’s heartbeats, so they do the only sensible thing: they assume it died and <b>elect a new leader of their own</b>.`,
        `But the old leader never actually failed — it is alive and well on its side of the break, still happily accepting writes. The cluster now has <b>two leaders at once</b>, each certain it is the one in charge.`,
      ],
      callout: { kind: 'warn', text: 'A partition can hide a healthy leader rather than kill it. If the other side reacts by electing its own, you get two leaders — both live, both convinced they are sole ruler.' },
      aside: [
        { kind: 'practice', text: `The classic trigger isn't even a partition — it's a <b>GC pause</b>. A leader freezes for several seconds mid-collection, followers time out its lease and elect a new one, then the old leader wakes up still believing it leads. Kyle Kingsbury's Jepsen reports document this failure in system after system.` },
        { kind: 'gotcha', text: `Lengthening the election timeout to avoid this just trades one problem for another: a longer timeout means slower failover when a leader <em>really</em> dies. You cannot tune your way out — you need fencing (step&nbsp;4) so a resurrected leader is harmless regardless of timing.` },
      ],
      metrics: { nodes2: 5, conflicts: 0, availability: 100, votes: 1 },
      scene: { view: 'problem', note: 'The split hides the leader; the far side elects its own — now there are two.' },
    },
    { // 1 — PROBLEM (consequence)
      chapter: 'problem', short: 'Divergence',
      title: 'Two brains, two truths — and corruption',
      body: [
        `With two leaders live, each accepts its own writes. One side sets <span class="term">balance = 90</span>, the other sets <span class="term">balance = 40</span>, and neither knows the other exists. The single source of truth has <b>forked into two</b>, and they will not agree.`,
        `It gets worse when both control the <b>same resource</b> — two primaries writing one shared disk, or two owners of one IP. Their writes interleave and the data is left <span class="term">corrupt</span>, not merely stale. When the partition heals, there is no clean way to reconcile the two histories.`,
      ],
      callout: { kind: 'warn', text: 'Split-brain is worse than downtime: two leaders writing the same data interleave into corruption. A healed partition then leaves two irreconcilable versions of the truth.' },
      aside: [
        { kind: 'practice', text: `The sharpest real-world case is two nodes mounting one shared block device or claiming one virtual IP: both write the same filesystem and leave it corrupt. This is why HA clustering stacks (Pacemaker/Corosync) treat fencing as mandatory, not optional, for shared-storage resources.` },
        { kind: 'gotcha', text: `For a single value a human can sometimes reconcile 90 vs 40, but corruption at the <em>block</em> level — interleaved writes to a B-tree or WAL — is often unrecoverable. The database may not even detect it until a later read hits the mangled page.` },
      ],
      changes: ['+ side A commits balance = 90', '+ side B commits balance = 40', '✗ shared state corrupted'],
      metrics: { nodes2: 5, conflicts: 7, availability: 100, votes: 2 },
      scene: { view: 'diverge', note: 'Each leader writes its own value — the truth has split in two.' },
    },
    { // 2 — SOLUTION
      chapter: 'solution', short: 'Quorum',
      title: 'Only a majority may crown a leader',
      body: [
        `The first defence is <span class="term">quorum</span>: a side may elect a leader or accept writes <b>only</b> if it holds a strict majority of nodes — <code>⌈N/2⌉+1</code>. Because two majorities of the same cluster always overlap, at most one side can ever hold one.`,
        `Split a 5-node cluster 3–2 and only the <b>3-side</b> can form a quorum; the 2-side cannot elect anyone and must step down. The minority can never grow a second brain. For even clusters a <span class="term">witness</span> (tiebreaker) node keeps the count odd.`,
      ],
      callout: { kind: 'insight', text: 'Require a majority to lead. Two majorities must share a node, so only one side can ever satisfy the rule — the minority is structurally unable to form a second leader.' },
      aside: [
        { kind: 'practice', text: `This is exactly what <b>Raft</b> and <b>Paxos</b> enforce: a leader needs votes from a majority to be elected and a majority to commit each entry. It's also why quorum systems are nearly always sized <b>odd</b> — 3, 5, 7 — so a clean split always has a strict majority on one side.` },
        { kind: 'gotcha', text: `Adding a node to an even cluster can <em>lower</em> fault tolerance: both 3 and 4 nodes tolerate only 1 failure, but 4 nodes have more ways to fail. Going 3→5 raises tolerance to 2; going 3→4 does not — which is why you add nodes in pairs or use a lightweight <b>witness</b>.` },
      ],
      changes: ['+ quorum = ⌈3/2⌉+1 = majority to lead', '~ 3-side holds quorum, acts', '− 2-side has no quorum, stands down'],
      metrics: { nodes2: 5, conflicts: 0, availability: 60, votes: 3 },
      scene: { view: 'quorum', note: 'Only the majority side reaches quorum; the minority cannot elect anyone.' },
    },
    { // 3 — HOW IT WORKS
      chapter: 'technique', short: 'Fencing',
      title: 'Fencing tokens shut out a stale leader',
      body: [
        `Quorum stops a second leader from forming, but what about the <em>old</em> leader that was deposed while isolated — still trying to write? <span class="term">Fencing</span> handles it. Every leadership term carries a monotonically increasing <span class="term">fencing token</span> (an epoch number).`,
        `Every write stamps its token, and the storage layer <b>remembers the highest it has seen</b> and rejects anything lower. When the new leader writes with epoch&nbsp;8, the storage advances; the stale leader’s epoch&nbsp;7 writes are now <b>refused at the door</b>. For hardware, <span class="term">STONITH</span> simply powers the old node off.`,
      ],
      callout: { kind: 'tip', text: 'A monotonic fencing token on every write lets the resource itself reject a stale leader: once it has served epoch 8, any epoch-7 write is refused. The old brain is fenced out even if it never noticed it lost.' },
      aside: [
        { kind: 'practice', text: `Real epoch numbers: <b>ZooKeeper</b>'s <code>zxid</code> and <b>Raft</b>'s <em>term</em> are exactly these monotonic tokens, carried on every write so stale leaders are rejected. Martin Kleppmann's critique of distributed locks (the "how to do distributed locking" post) argues a lock is <em>unsafe</em> without a fencing token the resource checks.` },
        { kind: 'gotcha', text: `Fencing only works if the <b>resource</b> honours the token — a dumb NFS mount or a legacy disk that ignores it cannot be fenced by software, which is why hardware <span class="term">STONITH</span> (power the old node off via its BMC/PDU) still exists as the last-resort fence.` },
      ],
      changes: ['+ each term gets an epoch token', '+ storage keeps the highest epoch seen', '− lower-epoch writes rejected'],
      metrics: { nodes2: 5, conflicts: 0, availability: 80, votes: 3 },
      scene: { view: 'fencing', note: 'The resource remembers epoch 8 and refuses the stale leader’s epoch 7.' },
    },
    { // 4 — TRADE-OFF
      chapter: 'tradeoff', short: 'The price',
      title: 'One guaranteed brain has a price',
      body: [
        `Guaranteeing a single brain is not free. <b>Quorum</b> sacrifices the minority’s availability on purpose: the 2-side goes read-only rather than risk a fork — you have chosen consistency over availability (the CP corner of CAP). <b>Fencing</b> needs cooperation from the resource; a dumb disk that ignores tokens cannot be fenced.`,
        `The other path is to stay <span class="term">AP</span>: let both sides keep writing and <b>reconcile later</b> with conflict resolution (version vectors, CRDTs, last-write-wins). You keep full availability but inherit every merge conflict split-brain created. There is no free lunch — pick where you pay.`,
      ],
      callout: { kind: 'warn', text: 'Preventing split-brain costs the minority’s availability (CP); tolerating it costs you conflict resolution after the fact (AP). Fencing only works if the protected resource honours the token.' },
      aside: [
        { kind: 'practice', text: `The split runs along product lines: <b>etcd</b>/<b>ZooKeeper</b>/<b>CockroachDB</b> choose CP and take the minority offline, while <b>Cassandra</b>/<b>Riak</b> choose AP and merge conflicts later. A cluster that needs quorum also can't run reliably across two datacenters alone — you want a third site (or a witness) to break ties.` },
        { kind: 'gotcha', text: `Quorum costs write latency even when nothing fails: every commit must reach a majority, so a geo-distributed CP cluster pays a cross-region round-trip on each write. AP avoids that round-trip but hands you every merge conflict — there is no option that is both strongly consistent and globally fast.` },
      ],
      metrics: { nodes2: 5, conflicts: 3, availability: 60, votes: 3 },
      scene: { view: 'tradeoff', note: 'CP halts the minority for safety; AP stays up but must merge the conflicts.' },
    },
    { // 5 — RECAP
      chapter: 'recap', short: 'Recap',
      title: 'Two brains, or one — never both',
      body: [
        `Split-brain is the failure every consensus system is built to avoid: a partition that leaves two leaders writing divergent, conflicting — sometimes corrupt — state. The cure is to make a second brain <b>impossible</b>, not merely unlikely.`,
        `<span class="term">Quorum</span> ensures only a majority can ever lead, and <span class="term">fencing tokens</span> ensure a deposed leader’s late writes are refused. Keep N odd, add a witness when it is even, and this is exactly the guarantee that <b>leader election</b>, <b>Raft</b> and <b>Paxos</b> deliver.`,
      ],
      callout: { kind: 'insight', text: 'Prevent split-brain by construction: quorum makes a second leader impossible, fencing makes a stale leader harmless. One brain, always — the bedrock of consensus.' },
      aside: [
        { kind: 'practice', text: `In production you rarely build this yourself — you delegate leadership to a dedicated coordinator: <b>ZooKeeper</b> (used by Kafka's older controller, HBase), <b>etcd</b> (Kubernetes), or Raft embedded in the database (CockroachDB, Consul). Reusing a proven quorum service beats hand-rolling election.` },
        { kind: 'gotcha', text: `Quorum and fencing stop two <em>honest</em> leaders, not a lying one: both assume crash-stop nodes. A Byzantine leader that forges a higher epoch or votes dishonestly defeats them — closing that gap needs BFT consensus (<code>3f+1</code> nodes), which almost no mainstream database runs.` },
      ],
      metrics: { nodes2: 5, conflicts: 0, availability: 100, votes: 3 },
      scene: { view: 'recap', note: 'Quorum plus fencing — one authoritative brain, even through a partition.' },
    },
  ],
};
