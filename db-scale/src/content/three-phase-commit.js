/* content/three-phase-commit.js — the "Three-Phase Commit" lesson, as DATA.
   Same shape as the other db-scale lessons: each step is { chapter, short,
   title, body[], callout, changes?, metrics, scene }. `scene` is a
   view-snapshot consumed by db/three-phase-commit-scene.js. */

export const threePhaseCommitLesson = {
  id: 'three-phase-commit',
  title: 'Three-Phase Commit',
  group: 'Distributed Systems',
  summary: 'Why two-phase commit blocks when the coordinator dies, and how an extra "pre-commit" round makes the protocol non-blocking under crashes — though still not under partitions.',
  minutes: 9,
  level: 'advanced',
  metrics: ['messages', 'latency', 'availability', 'nodes2'],
  legend: ['read', 'write'],
  goals: [
    { text: 'Why 2PC blocks when the coordinator crashes', step: 0 },
    { text: 'Add a pre-commit phase so no one commits alone', step: 1 },
    { text: 'The three rounds: can-commit, pre-commit, do-commit', step: 2 },
    { text: 'A recovery node can finish or abort safely', step: 3 },
    { text: 'Why 3PC still fails under a network partition', step: 4 },
  ],

  check: {
    q: `Under 3PC, the coordinator dies just as a network split occurs. Participants on side X had received pre-commit; those on side Y had not. Each side runs recovery alone. What is the outcome?`,
    answer: 3,
    options: [
      { text: `Both sides commit: after pre-commit, commit is the only outcome`, why: `Side Y never saw pre-commit and cannot reach anyone who did, so from its view no one could have committed.` },
      { text: `Both sides block, holding locks, until the coordinator returns`, why: `Blocking is 2PC’s failure. 3PC uses timeouts and survivor recovery precisely so participants do not wait for the coordinator.` },
      { text: `Both sides abort, since the coordinator is no longer there`, why: `Side X saw pre-commit, so its recovery correctly concludes the decision was commit and finishes it.` },
      { text: `X commits while Y times out and aborts: the halves disagree`, why: `Right. 3PC assumes crashes, not partitions. Each side infers a different outcome, which is why partition-safe commit needs majority-based consensus.` },
    ],
  },

  steps: [
    { // 0 — PROBLEM
      chapter: 'problem', short: 'Blocked',
      title: 'Two-phase commit can get stuck',
      body: [
        `In <span class="term">two-phase commit</span>, a coordinator asks every participant to <b>prepare</b>, collects their yes votes, then broadcasts <b>commit</b>. It works — until the coordinator <span class="term">crashes</span> at the worst moment: right after everyone voted yes, but before the decision is sent.`,
        `Now each participant is stuck. It voted yes, so it may not abort unilaterally; but it never heard “commit,” so it may not commit either. It just <b>waits</b> — holding locks, blocking other transactions — until the coordinator returns. That is 2PC’s fatal flaw: it <em>blocks</em>.`,
      ],
      callout: { kind: 'warn', text: 'If the 2PC coordinator dies after the votes but before the decision, participants are stranded: they cannot safely commit or abort, so they block and hold locks indefinitely.' },
      aside: [
        { kind: 'tryit', text: `Reproduce the stuck state in Postgres: <code>PREPARE TRANSACTION 'demo'</code>, then disconnect the client — the row stays in <code>pg_prepared_xacts</code> holding its locks until someone issues <code>COMMIT PREPARED</code> or <code>ROLLBACK PREPARED</code>.` },
        { kind: 'gotcha', text: `The participants can't safely abort on their own: a YES vote means the coordinator might already have decided commit, so unilateral abort risks tearing atomicity — blocking is the <em>correct</em> behaviour for 2PC, just a costly one.` },
      ],
      metrics: { messages: 4, latency: 999, availability: 0, nodes2: 4 },
      scene: { view: 'block', note: 'Coordinator crashed mid-decision — participants voted yes and are now frozen.' },
    },
    { // 1 — SOLUTION
      chapter: 'solution', short: 'Pre-commit',
      title: 'Insert a pre-commit phase',
      body: [
        `Three-phase commit fixes the block by adding a round <em>between</em> the vote and the commit. After everyone votes yes, the coordinator sends <span class="term">pre-commit</span>: “prepare to commit — the decision <b>will</b> be commit.” Each participant acknowledges.`,
        `The point is subtle but powerful: once any participant has seen pre-commit, the whole cluster knows the outcome can only be <b>commit</b>, never abort. No one is ever left guessing which way the decision went.`,
      ],
      callout: { kind: 'insight', text: 'The pre-commit round publishes the decision before anyone acts on it. After it, commit is the only possible outcome — so a survivor can always finish the job.' },
      aside: [
        { kind: 'practice', text: `3PC comes from Dale Skeen's early-1980s work on non-blocking commit; the core idea — publish the decision before executing it — reappears in Raft, where an entry is "committed" (known) before it is "applied" (executed).` },
        { kind: 'gotcha', text: `The guarantee holds only under a <em>synchronous, fail-stop</em> model: it assumes bounded message delay so a timeout reliably means "crashed." Drop that assumption and the recovery logic can misfire — the weakness the last step exploits.` },
      ],
      changes: ['+ new phase between vote and commit', '~ pre-commit announces the outcome early', '✓ no participant commits while abort is still possible'],
      metrics: { messages: 6, latency: 120, availability: 100, nodes2: 4 },
      scene: { view: 'phases', note: 'Three rounds: can-commit, pre-commit, do-commit — each a clean broadcast and ack.' },
    },
    { // 2 — HOW IT WORKS
      chapter: 'technique', short: 'Three rounds',
      title: 'Can-commit, pre-commit, do-commit',
      body: [
        `<b>Phase 1 — can-commit?</b> The coordinator asks each participant whether it <em>could</em> commit. Everyone replies yes or no, exactly like 2PC’s vote.`,
        `<b>Phase 2 — pre-commit.</b> If all said yes, the coordinator broadcasts pre-commit and waits for acks. Now every node knows the outcome is commit. <b>Phase 3 — do-commit.</b> The coordinator says commit; participants commit and release locks. Three clean rounds, each a broadcast and an acknowledgement.`,
      ],
      callout: { kind: 'tip', text: 'Phase 1 gathers consent, phase 2 broadcasts the decision, phase 3 executes it. The middle phase is the whole trick — it separates "decided" from "done".' },
      aside: [
        { kind: 'practice', text: `The extra round is pure latency: 3PC needs three round trips to every participant where 2PC needs two, so on the happy path it's roughly 50% more messages and wall-clock time per transaction.` },
        { kind: 'gotcha', text: `Each phase must be durably logged, not just sent: a participant that acks pre-commit has to remember it across a crash, or recovery can't rely on "someone saw pre-commit" still being true after reboots.` },
      ],
      metrics: { messages: 6, latency: 150, availability: 100, nodes2: 4 },
      scene: { view: 'walk', note: 'Follow one transaction down all three phases — vote, pre-commit, commit.' },
    },
    { // 3 — HOW IT WORKS
      chapter: 'technique', short: 'Recovery',
      title: 'A survivor can decide safely',
      body: [
        `Now crash the coordinator again. A <span class="term">recovery node</span> takes over and polls the survivors. If <b>any</b> participant reached pre-commit, the recovery node knows the decision was commit, so it finishes the commit everywhere.`,
        `If <b>none</b> reached pre-commit, no one could have committed, so it is safe to <b>abort</b>. Either way a timeout resolves the transaction without waiting for the dead coordinator — the protocol is <span class="term">non-blocking</span> under node crashes.`,
      ],
      callout: { kind: 'insight', text: 'Because pre-commit is visible before any commit, a survivor can always infer the outcome: saw pre-commit → finish commit; saw none → abort. No indefinite blocking.' },
      aside: [
        { kind: 'practice', text: `This "ask the survivors, then infer" move is the ancestor of how a new Raft leader reconstructs state: it reads the surviving logs and completes any entry a majority already holds, discarding the rest.` },
        { kind: 'gotcha', text: `Recovery is only safe if the recovery node can reach <em>all</em> survivors — which is exactly the assumption a network partition breaks, setting up 3PC's real failure in the next step.` },
      ],
      changes: ['+ recovery node polls survivors', '✓ saw pre-commit → commit', '✓ saw none → abort', '− no indefinite wait on a dead coordinator'],
      metrics: { messages: 8, latency: 180, availability: 100, nodes2: 4 },
      scene: { view: 'recover', note: 'Coordinator dies; a survivor polls the rest and finishes the decision.' },
    },
    { // 4 — TRADE-OFF
      chapter: 'tradeoff', short: 'Partitions',
      title: 'The extra round — and the partition gap',
      body: [
        `Non-blocking isn’t free. The pre-commit round is a whole extra network round trip, so 3PC is <b>slower</b> and sends more messages than 2PC on the happy path — latency you pay on every single transaction.`,
        `Worse, 3PC’s safety assumes crashes, not <span class="term">partitions</span>. Split the cluster and one side can see pre-commit and commit while the isolated side times out and aborts — the two halves <b>diverge</b>. That is why real systems reach for <b>consensus</b> (Paxos, Raft) instead: it stays correct even when the network splits.`,
      ],
      callout: { kind: 'warn', text: '3PC adds a round trip of latency and still breaks under network partitions: a split can let two halves decide differently. Partition-safe commit needs consensus, not 3PC.' },
      aside: [
        { kind: 'practice', text: `This is why production systems skipped 3PC and went to <b>consensus</b>: Paxos and Raft keep a single agreed decision even under partition by requiring a <em>majority</em>, so the minority side can never independently commit.` },
        { kind: 'gotcha', text: `3PC's split failure is concrete: one partition sees pre-commit and commits, while the other times out and, assuming a crash, aborts — the two halves now permanently disagree, the exact outcome atomic commit was meant to prevent.` },
      ],
      metrics: { messages: 9, latency: 260, availability: 50, nodes2: 4 },
      scene: { view: 'partition', note: 'A split: one side commits, the other aborts — 3PC cannot prevent it.' },
    },
    { // 5 — RECAP
      chapter: 'recap', short: 'Recap',
      title: 'Non-blocking, but not partition-proof',
      body: [
        `Three-phase commit buys one real thing over 2PC: it never leaves participants stranded when the <b>coordinator</b> crashes, because the pre-commit round makes the outcome recoverable by any survivor.`,
        `But it costs an extra round trip and still fails under <b>network partitions</b> — so in practice it was a stepping stone. The lessons it taught (announce the decision before acting; let survivors finish it) live on inside <b>Raft</b> and <b>Paxos</b>, which solve commit <em>and</em> partitions together.`,
      ],
      callout: { kind: 'insight', text: '3PC = non-blocking under crashes via a pre-commit round, but not partition-safe. Its ideas survive in Raft/Paxos, which handle both — the reason consensus won.' },
      aside: [
        { kind: 'practice', text: `The lineage is direct: 3PC's "announce before acting" became Raft's commit-then-apply, and its "survivors finish the job" became leader recovery — Raft and Paxos simply add a majority quorum to also survive partitions.` },
        { kind: 'gotcha', text: `3PC is rarely deployed as such; it's taught as the conceptual bridge. Real non-blocking, partition-safe commit in systems like <b>Spanner</b> is 2PC layered <em>on top of</em> Paxos groups, not 3PC.` },
      ],
      metrics: { messages: 6, latency: 150, availability: 100, nodes2: 4 },
      scene: { view: 'recap', note: 'Pre-commit beats blocking; consensus beats partitions — the path from 2PC to Raft.' },
    },
  ],
};
