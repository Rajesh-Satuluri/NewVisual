/* content/raft-concepts.js — the "Raft Concepts" lesson, as DATA. Same shape as
   the other db-scale lessons: each step is { chapter, short, title, body[],
   callout, changes?, metrics, scene }. `scene` is a view-snapshot consumed by
   db/raft-concepts-scene.js.

   This is the VOCABULARY lesson: the handful of building blocks — states,
   terms, the replicated log, strong leadership, and the safety rules — that
   make Raft understandable. The sibling raft-consensus lesson walks the full
   protocol; here we name the parts. */

export const raftConceptsLesson = {
  id: 'raft-concepts',
  title: 'Raft Concepts',
  group: 'Distributed Systems',
  summary: 'The vocabulary that makes consensus understandable: three node states, a term clock, one replicated log, and two small safety rules — the parts Raft is built from.',
  minutes: 8,
  level: 'intermediate',
  metrics: ['nodes2', 'term', 'votes', 'messages'],
  legend: ['read', 'write'],
  goals: [
    { text: 'Why consensus feels impossibly subtle to reason about', step: 0 },
    { text: 'Every node is a follower, candidate, or leader', step: 1 },
    { text: 'A term is a logical clock — one leader per term', step: 2 },
    { text: 'One replicated log; an entry commits at a majority', step: 3 },
    { text: 'Strong leadership trades throughput for clarity', step: 4 },
  ],

  check: {
    q: `Leader L of term 4 is cut off with a minority; the majority elects a new leader in term 5. When the partition heals, L sends an AppendEntries stamped term 4 to a follower. What happens?`,
    answer: 1,
    options: [
      { text: `The follower accepts it, since L became leader first`, why: `Seniority means nothing in Raft. A term-4 message is stale once the follower has seen term 5.` },
      { text: `It is rejected; L sees the higher term and steps down`, why: `Right. Every message carries its sender’s term and a higher term always wins, so L learns it is stale and drops back to follower.` },
      { text: `The two leaders merge their logs by entry timestamp`, why: `Raft never merges logs. The current leader’s log is authoritative, and conflicting uncommitted entries are overwritten.` },
      { text: `A fresh election in term 6 decides between the two leaders`, why: `No election is needed: at most one leader exists per term, and the term-5 leader already outranks the term-4 one.` },
    ],
  },

  steps: [
    { // 0 — PROBLEM
      chapter: 'problem', short: 'Hard to reason',
      title: 'Consensus is notoriously hard to think about',
      body: [
        `A handful of machines must agree on one history of events, even while messages drop, nodes crash, and clocks drift. The classic algorithm for this — <span class="term">Paxos</span> — is correct, but famous for being almost impossible to understand or implement from the paper alone.`,
        `The trouble is that everything happens at once: who is in charge, what order events go in, and what counts as “decided” all tangle together. Without names for the moving parts, you cannot hold the problem in your head.`,
      ],
      callout: { kind: 'warn', text: 'Consensus is subtle because leadership, ordering, and commitment are all entangled. Paxos is correct but famously hard to follow — which is exactly the gap Raft set out to close.' },
      aside: [
        { kind: 'practice', text: `The understandability gap is real history: Paxos shipped inside Google's <b>Chubby</b> lock service, and its engineers famously reported that the published algorithm was so far from a working system that building it revealed numerous gaps the paper never addressed.` },
        { kind: 'gotcha', text: `<b>Multi-Paxos</b> — the practical, log-replicating version everyone actually wants — is barely sketched in the original paper, which is a large part of why implementers found it so slippery.` },
      ],
      metrics: { nodes2: 5, term: 0, votes: 0, messages: 0 },
      scene: { view: 'problem', note: 'Five peers, no agreed order, no vocabulary to pin the problem down.' },
    },
    { // 1 — SOLUTION
      chapter: 'solution', short: 'Three states',
      title: 'Raft decomposes it into a few named parts',
      body: [
        `Raft’s whole trick is <b>understandability</b>: break consensus into separate sub-problems — <span class="term">leader election</span>, <span class="term">log replication</span>, and <span class="term">safety</span> — each with its own small set of rules.`,
        `The first building block is the node <b>state</b>. At any moment every node is exactly one of three: a <span class="term">follower</span> (passive, obeys the leader), a <span class="term">candidate</span> (campaigning for votes), or the <span class="term">leader</span> (the single node that handles all client writes). Timeouts drive the transitions between them.`,
      ],
      callout: { kind: 'insight', text: 'Every node is a follower, a candidate, or a leader. A follower that hears nothing times out and becomes a candidate; a candidate that wins a majority becomes the leader.' },
      aside: [
        { kind: 'practice', text: `These states are literally an enum in real code: etcd's Raft library tracks <code>StateFollower</code>, <code>StateCandidate</code> and <code>StateLeader</code> (plus a <code>StatePreCandidate</code> for the optional pre-vote optimization).` },
        { kind: 'gotcha', text: `A node is in exactly one state at a time, but it can flip fast: a follower that misses a few heartbeats becomes a candidate, and a candidate that sees a higher term drops straight back to follower without ever leading.` },
      ],
      changes: ['+ states: follower · candidate · leader', '+ decomposed: election + replication + safety', '~ timeouts drive every transition'],
      metrics: { nodes2: 5, term: 1, votes: 0, messages: 0 },
      scene: { view: 'states', note: 'Three states, one cycle: follower → candidate → leader, and back on failure.' },
    },
    { // 2 — HOW IT WORKS
      chapter: 'technique', short: 'Terms',
      title: 'A term is a logical clock',
      body: [
        `Raft divides time into <span class="term">terms</span> — numbered <code>1, 2, 3, …</code> and only ever increasing. A term begins with an election; the winner serves as leader for the rest of that term. Terms are a <b>logical clock</b>, not a wall clock: they count elections, not seconds.`,
        `The rule that makes them powerful: <b>at most one leader per term</b>. Every message carries its sender’s term, so a node that sees a higher term immediately knows it is stale, steps down to follower, and catches up. Old leaders can never overwrite newer ones.`,
      ],
      callout: { kind: 'insight', text: 'A term is a monotonic counter bumped on each election. At most one leader exists per term, and a higher term always wins — so stale leaders quietly step down.' },
      aside: [
        { kind: 'practice', text: `The term is persisted to disk (<code>currentTerm</code>) <em>before</em> a node votes, so a crash-restart cannot vote twice in the same term — skipping that <code>fsync</code> is a classic Raft bug that breaks the single-leader guarantee.` },
        { kind: 'gotcha', text: `Terms are a logical clock, not a timestamp: a cluster on a flaky network can burn through dozens of terms in seconds as candidates repeatedly time out and bump the counter without anyone winning.` },
      ],
      changes: ['+ term counter (logical clock)', '+ rule: ≤ 1 leader per term', '~ higher term → stale node steps down'],
      metrics: { nodes2: 5, term: 2, votes: 3, messages: 4 },
      scene: { view: 'terms', note: 'Terms climb 1 → 2 → 3; each election bumps the clock and crowns one leader.' },
    },
    { // 3 — HOW IT WORKS
      chapter: 'technique', short: 'The log',
      title: 'One replicated log, committed by majority',
      body: [
        `The heart of Raft is the <span class="term">replicated log</span>: an ordered list of commands that every node stores. Only the leader appends; it then streams each new entry to followers (an <code>AppendEntries</code> RPC) so their logs become byte-for-byte copies in the same order.`,
        `An entry is <span class="term">committed</span> the moment it is safely stored on a <b>majority</b> of nodes — ⌈N/2⌉+1. Once committed, it is applied to the state machine and can never be lost: any future leader is guaranteed to already have it. Each entry is tagged with the term it was created in, which is how nodes spot and repair divergence.`,
      ],
      callout: { kind: 'insight', text: 'The leader owns the only log that matters; followers copy it in order. An entry commits once a majority holds it, and a committed entry is permanent — the single source of truth.' },
      aside: [
        { kind: 'practice', text: `<code>AppendEntries</code> with zero entries <em>is</em> the heartbeat — Raft reuses the same RPC to both replicate and to assert "I'm still leader," so an idle leader still pings followers every heartbeat interval (often tens of milliseconds).` },
        { kind: 'gotcha', text: `A leader may only count a <em>previous</em> term's entry as committed by committing an entry from its <b>own</b> term on top — the subtle rule in the Raft paper that stops a new leader from wrongly committing a stale predecessor's half-replicated entry.` },
      ],
      changes: ['+ replicated log (ordered commands)', '+ leader appends → AppendEntries → followers', '✓ entry committed at a majority = durable'],
      metrics: { nodes2: 5, term: 2, votes: 3, messages: 8 },
      scene: { view: 'log', note: 'Leader appends #4; followers copy in order; #1–#3 already held by a majority.' },
    },
    { // 4 — TRADE-OFF
      chapter: 'tradeoff', short: 'Strong leader',
      title: 'Strong leadership: simple, but a bottleneck',
      body: [
        `Routing <b>every</b> write through a single leader is what keeps Raft easy to reason about — there is one authority on order, so there is never a conflict to merge. But it has a cost: the leader is a <span class="term">throughput bottleneck</span> and a single point of coordination.`,
        `Worse, when the leader crashes the cluster <b>cannot serve writes</b> until a follower times out, wins an election, and takes over — a brief <span class="term">failover gap</span> of a few hundred milliseconds. Safety is preserved by two rules: a candidate needs a majority <i>and</i> an at-least-as-up-to-date log, so a node missing committed entries can never win.`,
      ],
      callout: { kind: 'warn', text: 'The single leader is a bottleneck and a failover gap: on its crash, writes pause until a new election completes. Strong leadership buys clarity at the price of peak throughput.' },
      aside: [
        { kind: 'practice', text: `<b>Multi-raft</b> is the standard escape hatch: CockroachDB and TiKV shard data into thousands of <em>ranges</em>, each its own Raft group with its own leader, so leadership and write throughput spread across the whole cluster instead of one node.` },
        { kind: 'gotcha', text: `The failover gap is bounded by the election timeout, so tuning cuts both ways: lower it for faster recovery and you risk spurious elections from transient slowness; raise it for stability and a real crash costs more downtime.` },
      ],
      changes: ['− single leader caps write throughput', '− leader crash → short failover gap', '✓ up-to-date-log rule keeps elections safe'],
      metrics: { nodes2: 5, term: 3, votes: 3, messages: 6 },
      scene: { view: 'tradeoff', note: 'Leader crashes; writes stall; a follower with the fullest log must win next.' },
    },
    { // 5 — RECAP
      chapter: 'recap', short: 'Recap',
      title: 'A small vocabulary that runs the internet',
      body: [
        `That is the whole kit: three <b>states</b>, a <b>term</b> clock with one leader each, a single <b>replicated log</b> committed by <b>majority</b>, and two safety rules. Name those parts and the once-impenetrable problem of consensus becomes something you can actually follow.`,
        `These exact concepts power the systems coordinating much of modern infrastructure — <b>etcd</b> (and therefore Kubernetes), <b>Consul</b>, <b>CockroachDB</b>, and <b>TiKV</b> all run Raft underneath. Learn the vocabulary once and every one of them reads the same.`,
      ],
      callout: { kind: 'insight', text: 'States + terms + one replicated log + majority commit + safety rules = Raft. The same five ideas underpin etcd, Consul, CockroachDB, and TiKV.' },
      aside: [
        { kind: 'practice', text: `etcd is the load-bearing example: it stores all of a Kubernetes cluster's state, so every <code>kubectl apply</code> ultimately becomes a Raft commit — if etcd loses quorum, the control plane stops accepting changes.` },
        { kind: 'gotcha', text: `"Runs Raft" hides real divergence: ZooKeeper predates Raft and uses <b>ZAB</b> instead, and Paxos variants differ again — so the vocabulary transfers but the wire protocols and exact guarantees do not.` },
      ],
      metrics: { nodes2: 5, term: 3, votes: 3, messages: 8 },
      scene: { view: 'recap', note: 'One leader, one log, one agreed order — the building blocks, assembled.' },
    },
  ],
};
