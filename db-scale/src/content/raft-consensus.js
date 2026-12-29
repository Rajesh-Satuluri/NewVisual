/* content/raft-consensus.js — the "Raft Consensus" lesson, as DATA.
   Same shape as content/dbms.js: each step is { chapter, short, title, body[],
   callout, changes?, metrics, scene }. `scene` is a view-snapshot consumed by
   db/raft-consensus-scene.js. */

import { fmt } from '../db/learn-cards.js';

/* majority of a configured cluster of n nodes, and the failures it survives */
const raftMaj = n => Math.floor(n / 2) + 1;
const raftTol = n => Math.floor((n - 1) / 2);
const raftLive = v => Math.max(0, v.n - v.down);

export const raftConsensusLesson = {
  id: 'raft-consensus',
  title: 'Raft Consensus',
  group: 'Distributed Systems',
  summary: 'How a cluster of unreliable machines agrees on one ordered history — an elected leader, a replicated log, and the quiet power of a majority.',
  minutes: 14,
  level: 'intermediate',
  metrics: ['nodes2', 'term', 'votes', 'availability'],
  legend: ['read', 'write'],
  goals: [
    { text: 'Why independent nodes can’t just decide for themselves', step: 0 },
    { text: 'Leader election: a term, a candidate, a majority of votes', step: 1 },
    { text: 'The replicated log — the leader is the only writer', step: 2 },
    { text: 'Commit means a majority has it, not just the leader', step: 3 },
    { text: 'Under a partition, the minority stalls instead of diverging', step: 4 },
    { text: 'N nodes survive ⌊(N−1)/2⌋ failures; even sizes add nothing', step: 5 },
  ],

  check: {
    q: `A 5-node Raft cluster has already lost two nodes. Then a network fault cuts the leader off from the two remaining followers. What happens to new writes?`,
    answer: 2,
    options: [
      { text: 'The leader keeps committing: it is still the leader of its term', why: 'Being leader is not enough to commit. An entry needs copies on 3 of the 5 configured nodes, and the leader can reach only itself.' },
      { text: 'The two followers elect a new leader and carry on', why: 'They can collect only 2 votes, and a leader of a 5-node cluster needs 3. They time out and retry, but never win.' },
      { text: 'Writes stop until enough nodes return', why: 'Right. Neither side reaches a majority of five: one node on one side, two on the other. No leader can commit and none can be elected.' },
      { text: 'The side with more live nodes takes over', why: 'Two beats one, but the majority is counted against the configured five nodes, not against the survivors. Two of five is not a majority.' },
    ],
  },

  steps: [
    { // 0 — PROBLEM
      chapter: 'problem', short: 'Agree',
      title: 'Five machines, one history',
      body: [
        `Replication copied your data onto many nodes — but now they must agree on the <em>order</em> of operations. If each node accepts writes on its own, their logs drift apart and there is no single truth to read back.`,
        `You can’t just “ask the nodes” either: messages are lost, reordered and delayed, and any node can crash at the worst moment. No single machine can be trusted to decide for everyone.`,
      ],
      callout: { kind: 'warn', text: 'Independent writers diverge. The job of consensus is to make a flock of unreliable nodes behave like one reliable, ordered log.' },
      aside: [
        { kind: 'practice', text: `This is exactly the job etcd does for Kubernetes and Consul does for service discovery: turn many replicas into one agreed, ordered log so every reader sees the same history.` },
        { kind: 'gotcha', text: `Last-write-wins timestamps don't rescue you here: clock skew between machines means two "latest" writes can disagree on which is newer, which is why consensus orders by a logical term&nbsp;+&nbsp;index, not wall-clock time.` },
      ],
      metrics: { nodes2: 5, term: 0, votes: 0, availability: 0 },
      beats: [
        { say: 'Five peers, and each one accepts writes on its own and appends them to its own log.', show: ['node 1', 'node 2', 'node 3', 'node 4', 'node 5'], para: 0,
          fx: [{ pulse: ['node 1', 'node 2', 'node 3', 'node 4', 'node 5'] }] },
        { say: 'Node 1 and node 2 hold the same three commands, but in a different order.', show: ['node 1', 'node 2', '#n1c0', '#n1c1', '#n1c2', '#n2c0', '#n2c1', '#n2c2'], para: 0,
          fx: [{ sweep: ['#n1c0', '#n1c1', '#n1c2', '#n2c0', '#n2c1', '#n2c2'], each: 300 }, { tag: ['node 2', 'different order'], tone: 'bad' }] },
        { say: 'Telling the others does not fix it: a message from node 1 to node 3 is lost on the way.', show: ['node 1', 'node 3'], para: 1,
          fx: [{ fly: ['node 1', 'node 3'], kind: 'bad', label: 'append' }, { tag: ['node 3', 'never arrives'], tone: 'bad' }] },
        { say: 'And any node can crash at the worst moment.', show: ['node 4'], para: 1,
          fx: [{ crash: 'node 4' }, { tag: ['node 4', 'crashed'], tone: 'bad' }] },
        { say: 'No single machine can be trusted to decide the order for everyone.', show: ['who decides the order?', 'FIVE LOGS DRIFTING'], para: 1,
          fx: [{ pulse: 'who decides the order?', tone: 'bad' }] },
      ],
      scene: { view: 'problem', note: 'Five peers, five slightly different logs — and no agreed order.' },
    },
    { // 1 — TECHNIQUE
      chapter: 'technique', short: 'Election',
      title: 'Elect one leader per term',
      body: [
        `Raft gives time a counter called the <span class="term">term</span>. When a node stops hearing from a leader, it times out, becomes a <b>candidate</b>, bumps the term, votes for itself, and sends <code>RequestVote</code> to everyone else.`,
        `Each node votes for at most one candidate per term. Win a <span class="term">majority</span> — here 3 of 5 — and you are the leader for that term. Because two candidates can’t both get a majority, every term has at most one leader.`,
      ],
      callout: { kind: 'insight', text: 'A majority (quorum) is the whole trick: any two majorities of the same cluster must overlap, so they can never crown two leaders in one term.' },
      aside: [
        { kind: 'practice', text: `Raft gives each node a <b>randomized</b> election timeout (the paper suggests <code>150–300ms</code>) so they rarely become candidates at the same instant — without it, split votes could repeat and stall the election.` },
        { kind: 'gotcha', text: `A split vote <em>is</em> possible: if two candidates each grab half the votes, nobody wins that term and everyone waits for the next timeout — progress, not safety, is what's at risk.` },
      ],
      changes: ['+ term 0 → 1', '~ candidate requests votes', '+ 3 / 5 → leader'],
      metrics: { nodes2: 5, term: 1, votes: 3, availability: 0 },
      beats: [
        { say: 'A node stops hearing from a leader, times out and becomes a candidate.', show: ['candidate'], para: 0,
          fx: [{ pulse: 'candidate' }, { tag: ['candidate', 'timeout'], tone: 'warn', below: true }] },
        { say: 'It bumps the term from 0 to 1 and votes for itself: 1 vote of 5.', show: ['candidate', 'bumps term'], para: 0,
          fx: [{ pulse: 'bumps term' }, { tag: ['candidate', 'self-vote · 1/5'], below: true }] },
        { say: 'It sends RequestVote for term 1 to every other node.', show: ['candidate', 'node 2', 'node 3', 'node 4', 'node 5'], para: 0,
          fx: [{ fly: ['candidate', 'node 2'], kind: 'read', label: 'RequestVote' }, { fly: ['candidate', 'node 3'], kind: 'read' },
            { fly: ['candidate', 'node 4'], kind: 'read' }, { fly: ['candidate', 'node 5'], kind: 'read' }] },
        { say: 'Node 2 and node 4 have not voted in term 1 yet, so each grants its one vote.', show: ['candidate', 'node 2', 'node 4'], para: 1,
          fx: [{ fly: ['node 2', 'candidate'], kind: 'flush', label: 'yes' }, { fly: ['node 4', 'candidate'], kind: 'flush', label: 'yes' }] },
        { say: 'Self plus two is 3 of 5, a majority. The candidate is leader for term 1, even before nodes 3 and 5 reply.', show: ['candidate', '3 / 5 votes'], para: 1,
          fx: [{ pulse: 'candidate', tone: 'good' }, { tag: ['3 / 5 votes', 'LEADER · term 1'], tone: 'good', below: true }] },
        { say: 'A rival in term 1 could gather at most 2 votes. Two majorities would need a shared node, and it votes once.', show: ['node 3', 'node 5', 'a majority can crown'], para: 1,
          fx: [{ tag: ['node 3', 'max 2/5'], tone: 'warn', below: true }] },
      ],
      scene: { view: 'election', note: 'A candidate bumps the term and collects a majority of votes.' },
    },
    { // 2 — TECHNIQUE
      chapter: 'technique', short: 'Replicate',
      title: 'One writer, one log',
      body: [
        `Clients send every command to the <b>leader</b>. It appends the command to its own log, then ships the new entries to each follower with <code>AppendEntries</code>. Followers copy them into the <em>same positions, in the same order</em>.`,
        `Only the leader ever appends, so there is exactly one authority for “what comes next.” Followers that fall behind or disagree are made to match the leader’s log, entry by entry.`,
      ],
      callout: { kind: 'tip', text: 'Funnelling all writes through one leader turns “agree on an order” into “copy the leader’s log” — a far simpler problem.' },
      aside: [
        { kind: 'practice', text: `<code>AppendEntries</code> carries the index and term of the entry <em>before</em> the new ones; if a follower's log doesn't match there it rejects, and the leader walks backward until they agree — Raft's log-matching repair in action.` },
        { kind: 'tryit', text: `Watch it live: start a local 3-node etcd cluster from its demo <code>Procfile</code> with <code>goreman start</code>, then <code>etcdctl endpoint status --cluster -w table</code> shows which member is leader and each node's raft index converging.` },
      ],
      changes: ['+ leader appends entry', '→ AppendEntries to followers', '~ followers copy in order'],
      metrics: { nodes2: 5, term: 1, votes: 3, availability: 80 },
      beats: [
        { say: 'A client sends its command to the leader, never to a follower.', show: ['client', 'Leader'], para: 0,
          fx: [{ fly: ['client', 'Leader'], kind: 'write', label: 'SET x=5' }] },
        { say: 'The leader appends it to the end of its own log as entry #5.', show: ['Leader', '#L5'], para: 0,
          fx: [{ fly: ['client', '#L5'], kind: 'write', stay: false }, { grow: '#L5' }, { tag: ['#L5', 'new'], tone: 'warn' }] },
        { say: 'It ships the entries each follower is missing with AppendEntries.', show: ['Leader', 'F1', 'F2', 'F3', 'F4'], para: 0,
          fx: [{ tag: ['Leader', 'AppendEntries ↓'], tone: 'info' }, { fly: ['Leader', 'F1'], kind: 'write', lift: 20 }, { fly: ['Leader', 'F2'], kind: 'write', lift: 20 },
            { fly: ['Leader', 'F3'], kind: 'write', lift: 20 }, { fly: ['Leader', 'F4'], kind: 'write', lift: 20 }] },
        { say: 'Each follower stores the entries in the same positions, in the same order: #5 lands in slot #5.', show: ['#L5', '#f15', '#f35', '#L4', '#f24'], para: 0,
          fx: [{ fly: ['#L5', '#f15'], kind: 'write', label: '#5' }, { fly: ['#L5', '#f35'], kind: 'write' }, { fly: ['#L4', '#f24'], kind: 'write', label: '#4' }] },
        { say: 'F4 fell behind. The leader fills its gap entry by entry: #3, then #4, then #5.', show: ['F4', '#f43', '#f44', '#f45'], para: 1,
          fx: [{ fly: ['#L3', '#f43'], kind: 'write', label: '#3', dur: 900 }, { fly: ['#L4', '#f44'], kind: 'write', dur: 1400 }, { fly: ['#L5', '#f45'], kind: 'write', dur: 1900 },
            { tag: ['F4', 'catching up'], tone: 'warn', below: true }] },
        { say: 'Only the leader ever appends, so there is one answer to “what comes next”.', show: ['Leader', 'only the leader appends'], para: 1,
          fx: [{ pulse: 'Leader' }, { tag: ['Leader', 'sole writer'], tone: 'good' }] },
      ],
      scene: { view: 'log', note: 'The leader appends, then replicates entries to the followers.' },
    },
    { // 3 — SOLUTION
      chapter: 'solution', short: 'Commit',
      title: 'Committed means a majority has it',
      body: [
        `An entry is not safe just because the leader wrote it — the leader might crash next. Raft calls an entry <span class="term">committed</span> only once a <b>majority</b> of nodes have stored it. Then, and only then, the leader applies it to its state machine and tells followers to apply it too.`,
        `Because every future leader must be elected by a majority, and that majority already holds all committed entries, committed history can never be lost or reordered. Reads after commit see the same result everywhere.`,
      ],
      callout: { kind: 'insight', text: 'Durability by quorum: once ⌊N/2⌋+1 nodes hold an entry, no election can produce a leader that lacks it. Commit is permanent.' },
      aside: [
        { kind: 'practice', text: `"Apply" is distinct from "commit": Raft commits by majority, then each node applies entries to its state machine in log order — etcd exposes exactly this split, replicating via Raft and then applying to its MVCC key-value store.` },
        { kind: 'gotcha', text: `A committed entry is durable only if the majority's writes actually reached stable storage: a node that acks before <code>fsync</code> can lose a "committed" entry on a power cut, silently violating the guarantee — correctness depends on honest durability.` },
      ],
      changes: ['+ majority stored entry', '+ entry COMMITTED', '→ applied on every node'],
      metrics: { nodes2: 5, term: 1, votes: 3, availability: 100 },
      beats: [
        { say: 'Count the copies of entry #3: the leader, F1 and F2 hold it.', show: ['#L3', '#f13', '#f23', 'Leader', 'F1', 'F2'], para: 0,
          fx: [{ sweep: ['#L3', '#f13', '#f23'], each: 420 }] },
        { say: 'That is 3 of 5 nodes, a majority, so #3 (and everything before it) is committed.', show: ['#L3', '#f13', '#f23', 'COMMITTED'], para: 0,
          fx: [{ pulse: ['#L3', '#f13', '#f23'], tone: 'good' }, { tag: ['#f23', '3 of 5'], tone: 'good' }] },
        { say: 'Entry #4 is only on the leader and F1: 2 of 5. It is written but not yet committed.', show: ['#L4', '#f14', 'not yet'], para: 0,
          fx: [{ sweep: ['#L4', '#f14'], each: 420 }, { tag: ['#f14', '2 of 5'], tone: 'warn' }] },
        { say: 'Now the leader applies #1–#3 to its state machine, in log order.', show: ['Leader', 'state machine', '#L1', '#L2', '#L3'], para: 0,
          fx: [{ fly: ['#L3', 'state machine'], kind: 'flush', label: 'apply #1–#3' }] },
        { say: 'Its next AppendEntries carries the commit index; each follower applies committed entries as soon as it holds them.', show: ['Leader', 'F1', 'F2', 'F3', 'F4'], para: 0,
          fx: [{ tag: ['Leader', 'commit index = 3'], tone: 'good', dx: -14 }, { fly: ['Leader', 'F1'], kind: 'flush', lift: 20 }, { fly: ['Leader', 'F2'], kind: 'flush', lift: 20 },
            { fly: ['Leader', 'F3'], kind: 'flush', lift: 20 }, { fly: ['Leader', 'F4'], kind: 'flush', lift: 20 }] },
        { say: 'Any future leader needs 3 votes, and any 3 nodes include one holding #3. Committed history cannot be lost.', show: ['Leader', 'F1', 'F2', 'COMMITTED'], para: 1,
          fx: [{ pulse: ['Leader', 'F1', 'F2'], tone: 'good' }, { tag: ['F2', 'in every majority'], tone: 'good' }] },
      ],
      scene: { view: 'commit', note: 'A majority holds the entry → it is committed and applied everywhere.' },
    },
    { // 4 — TRADEOFF
      chapter: 'tradeoff', short: 'Partition',
      title: 'A minority must stand still',
      body: [
        `Split the network and the cluster breaks into two sides. The side with a <b>majority</b> can still elect a leader and commit — it keeps serving. The <span class="term">minority</span> side cannot reach a quorum, so it can neither elect a leader nor commit anything new.`,
        `That stall is deliberate. Raft would rather the minority be <em>unavailable</em> than let it accept writes that would fork history. When the partition heals, the minority rejoins and catches up from the leader.`,
      ],
      callout: { kind: 'warn', text: 'Consensus chooses consistency over availability: on the wrong side of a partition you wait. Safety is never traded for uptime.' },
      aside: [
        { kind: 'practice', text: `This is why an etcd or CockroachDB cluster spread across 3 availability zones survives losing a whole zone: the 2 remaining zones still hold a majority and keep committing, while a lone isolated zone correctly stops.` },
        { kind: 'gotcha', text: `The isolated old leader doesn't know it lost: it keeps trying to replicate but can't reach a majority, so its writes never commit — and when the partition heals it discovers a higher term, steps down, and discards its uncommitted tail.` },
      ],
      changes: ['~ network splits 3 | 2', '+ majority keeps committing', '− minority stalls (no quorum)'],
      metrics: { nodes2: 3, term: 1, votes: 3, availability: 60 },
      beats: [
        { say: 'The network splits: the leader, node 4 and node 5 on one side, nodes 2 and 3 on the other.', show: ['NETWORK PARTITION'], para: 0,
          fx: [{ pulse: 'NETWORK PARTITION', tone: 'bad' }] },
        { say: 'On the majority side the leader keeps replicating to node 4 and node 5.', show: ['leader', 'node 4', 'node 5'], para: 0,
          fx: [{ fly: ['leader', 'node 5'], kind: 'write', label: 'AppendEntries' }, { fly: ['leader', 'node 4'], kind: 'write' }] },
        { say: 'Both acknowledge. With 3 of 5 the leader commits the entry: this side keeps serving.', show: ['leader', 'node 4', 'node 5', 'MAJORITY'], para: 0,
          fx: [{ fly: ['node 5', 'leader'], kind: 'flush', label: 'ack' }, { fly: ['node 4', 'leader'], kind: 'flush' }, { tag: ['leader', 'committed · 3/5'], tone: 'good' }] },
        { say: 'Node 2 hears no leader, times out and asks node 3 for votes. Two votes is not a majority of 5.', show: ['node 2', 'node 3', '2 of 5'], para: 0,
          fx: [{ fly: ['node 2', 'node 3'], kind: 'read', label: 'RequestVote' }, { tag: ['node 2', '2/5 votes'], tone: 'bad' }] },
        { say: 'With no leader and no quorum, the minority refuses new writes instead of forking history.', show: ['node 2', 'node 3', 'MINORITY'], para: 1,
          fx: [{ pulse: 'MINORITY', tone: 'bad' }, { tag: ['node 3', 'write refused'], tone: 'bad' }] },
        { say: 'When the partition heals, nodes 2 and 3 rejoin and catch up from the leader.', show: ['leader', 'node 2', 'node 3'], para: 1,
          fx: [{ fly: ['leader', 'node 2'], kind: 'flush', label: 'catch up' }, { fly: ['leader', 'node 3'], kind: 'flush' }] },
      ],
      scene: { view: 'partition', note: 'Majority side keeps going; the minority stalls rather than diverge.' },
    },
    { // 5 — IN NUMBERS
      chapter: 'numbers', short: 'In numbers',
      title: 'How many failures a cluster survives',
      body: [
        `Every Raft decision needs a majority of the <em>configured</em> cluster: <code>⌊N/2⌋+1</code> nodes. Whatever is left over is your fault budget: a cluster of N nodes keeps electing and committing through <code>⌊(N−1)/2⌋</code> failures, and stops at the next one.`,
        `Drag the cluster size and the number of nodes down. Notice that going from an odd N to the next even N raises the majority by one but leaves the fault budget unchanged: the extra node only adds another copy the leader must send.`,
      ],
      callout: { kind: 'insight', text: 'Failures tolerated = N − majority = ⌊(N−1)/2⌋. Three nodes survive one failure, five survive two, seven survive three; even sizes add nothing.' },
      calc: {
        title: 'Cluster size vs. failures survived',
        intro: `The majority is counted against the <b>configured</b> cluster size N, not against the nodes that happen to be up.`,
        inputs: [
          { id: 'n', label: 'Nodes in the cluster (N)', min: 1, max: 9, value: 5, step: 1 },
          { id: 'down', label: 'Nodes down or cut off', min: 0, max: 9, value: 2, step: 1 },
        ],
        outputs: [
          { label: 'Majority needed', value: v => raftMaj(v.n), fmt: fmt.int, hint: '⌊N/2⌋+1 votes or copies' },
          { label: 'Failures tolerated', value: v => raftTol(v.n), fmt: fmt.int, hint: '⌊(N−1)/2⌋', tone: v => raftTol(v.n) === 0 ? 'warn' : null },
          { label: 'Nodes still up', value: v => raftLive(v), fmt: n => `${fmt.int(n)}`, hint: 'out of N configured' },
          { label: 'Can it commit?', value: v => raftLive(v) >= raftMaj(v.n) ? 'Yes' : 'No, stalls', tone: v => raftLive(v) >= raftMaj(v.n) ? 'good' : 'bad', hint: 'nodes up ≥ majority' },
        ],
        bars: {
          title: 'Failures tolerated by cluster size',
          fmt: n => `${fmt.int(n)} failure${n === 1 ? '' : 's'}`,
          items: v => [1, 2, 3, 4, 5, 6, 7, 8, 9].map(k => ({
            label: `${k} node${k === 1 ? '' : 's'}${k === v.n ? ' ◀' : ''}`, value: raftTol(k),
            tone: k === v.n ? 'good' : (k % 2 === 0 ? 'warn' : null),
            note: k % 2 === 0 ? 'same as ' + (k - 1) : null,
          })),
        },
        note: v => {
          const m = raftMaj(v.n), live = raftLive(v), t = raftTol(v.n);
          const head = `With <b>${v.n}</b> node${v.n === 1 ? '' : 's'} a majority is <b>${m}</b>, so the cluster survives <b>${t}</b> failure${t === 1 ? '' : 's'}.`;
          return live >= m
            ? `${head} ${live} up is enough: it keeps electing and committing.`
            : `${head} Only <b>${live}</b> up is below the majority: no leader can be elected and nothing new commits until nodes return.`;
        },
      },
      metrics: { nodes2: 3, term: 1, votes: 3, availability: 60 },
      beats: [
        { say: 'Five nodes: a majority is ⌊5/2⌋+1 = 3, so the cluster can lose two.', show: ['leader', 'node 4', 'node 5', 'node 2', 'node 3'], para: 0,
          fx: [{ pulse: ['leader', 'node 4', 'node 5', 'node 2', 'node 3'] }] },
        { say: 'Nodes 2 and 3 are cut off. Three are left, exactly a majority, so commits continue.', show: ['leader', 'node 4', 'node 5', 'MAJORITY'], para: 0,
          fx: [{ fly: ['leader', 'node 4'], kind: 'write' }, { fly: ['leader', 'node 5'], kind: 'write' }, { tag: ['leader', '3 up ≥ 3 ✓'], tone: 'good' }] },
        { say: 'Lose one more and only two are up: below the majority, so the cluster stops committing.', show: ['leader', 'node 4', 'node 5'], para: 0,
          fx: [{ crash: 'node 5' }, { tag: ['leader', '2 up < 3'], tone: 'bad' }] },
        { say: 'A sixth node would raise the majority to 4 and still tolerate only two failures.', show: ['leader', 'node 4', 'node 5', 'node 2', 'node 3'], para: 1,
          fx: [{ tag: ['node 4', '6 nodes → still 2'], tone: 'warn' }] },
      ],
      scene: { view: 'partition', note: 'Three of five is still a majority; two of five is not.' },
    },
    { // 6 — MISCONCEPTION
      chapter: 'myth', short: 'Misconception',
      title: '“More nodes means faster writes”',
      myth: {
        wrong: 'Adding nodes to a Raft cluster spreads the write load, so a bigger cluster commits more writes per second.',
        right: 'Every write still goes through the single leader, and each extra node is one more copy the leader must send. Bigger clusters buy fault tolerance, and usually commit a little slower.',
        why: 'Only the leader appends to the log, and an entry commits once a majority has stored it. More nodes means a larger majority to wait for and more <code>AppendEntries</code> traffic out of the leader, never a second writer.',
      },
      body: [
        `It feels like any other cluster: add machines, get more capacity. That holds for read replicas and sharded systems, but inside one Raft group there is exactly one writer, and the followers are copies of it.`,
        `Grow from 3 to 7 nodes and the leader sends 6 copies of every entry instead of 2, then waits for the 3 fastest followers instead of the fastest one. Systems that need more write throughput run <em>many</em> small Raft groups, one per shard, as CockroachDB and TiKV do.`,
      ],
      callout: { kind: 'warn', text: 'Raft scales fault tolerance, not writes. To scale writes, split the data into many Raft groups, each with its own leader.' },
      metrics: { nodes2: 5, term: 1, votes: 3, availability: 100 },
      beats: [
        { say: 'The myth: a write can go to any node, so more nodes share the load.', show: ['client', 'F3'], para: 0,
          fx: [{ fly: ['client', 'F3'], kind: 'bad', label: 'write?' }, { cross: 'F3' }] },
        { say: 'In Raft every write goes to the one leader, however many nodes there are.', show: ['client', 'Leader'], para: 1,
          fx: [{ fly: ['client', 'Leader'], kind: 'write', label: 'SET x=5' }, { tag: ['Leader', 'sole writer'], tone: 'info' }] },
        { say: 'The leader then sends a copy to every follower: each extra node is one more message per write.', show: ['Leader', 'F1', 'F2', 'F3', 'F4'], para: 1,
          fx: [{ fly: ['Leader', 'F1'], kind: 'write', lift: 20 }, { fly: ['Leader', 'F2'], kind: 'write', lift: 20 },
            { fly: ['Leader', 'F3'], kind: 'write', lift: 20 }, { fly: ['Leader', 'F4'], kind: 'write', lift: 20 }, { tag: ['F4', '+1 copy per node'], tone: 'warn', below: true }] },
        { say: 'And it commits only when a majority has stored the entry: the bigger the cluster, the more acks it waits for.', show: ['Leader', 'F1', 'F2'], para: 1,
          fx: [{ fly: ['F1', 'Leader'], kind: 'flush', label: 'ack' }, { fly: ['F2', 'Leader'], kind: 'flush' }, { tag: ['Leader', 'waits for majority'], tone: 'warn', dx: -14 }] },
      ],
      scene: { view: 'log', note: 'One leader writes; every extra follower is one more copy to send.' },
    },
    { // 7 — RECAP
      chapter: 'recap', short: 'Recap',
      title: 'One log, agreed by majority',
      body: [
        `Raft is three moving parts: <b>elect</b> one leader per term by majority vote, <b>replicate</b> the leader’s log to the followers, and <b>commit</b> an entry once a majority holds it. Every node then applies the same commands in the same order.`,
        `The result is a single, fault-tolerant, totally-ordered log — the backbone under replicated databases, config stores and lock services. Lose a minority of nodes and the system keeps its word.`,
      ],
      callout: { kind: 'insight', text: 'Elect · Replicate · Commit. A majority quorum ties them together, surviving any minority of crashes and partitions.' },
      aside: [
        { kind: 'practice', text: `Elect-replicate-commit is the literal structure of production systems: etcd, Consul, CockroachDB and TiKV all run Raft, and a 5-node cluster keeps working through 2 simultaneous node failures.` },
        { kind: 'gotcha', text: `Majority means an <b>odd</b> cluster size pays off: 5 nodes tolerate 2 failures, but 6 nodes <em>also</em> tolerate only 2 while needing a larger quorum — the sixth node adds cost, not resilience.` },
      ],
      metrics: { nodes2: 5, term: 1, votes: 3, availability: 100 },
      beats: [
        { say: 'Elect: one leader per term, chosen by a majority of votes.', show: ['leader'], para: 0,
          fx: [{ pulse: 'leader' }, { tag: ['leader', 'elected · 3/5'], tone: 'good' }] },
        { say: 'Replicate: the leader ships its log to every follower.', show: ['leader', 'node 2', 'node 3', 'node 4', 'node 5'], para: 0,
          fx: [{ fly: ['leader', 'node 2'], kind: 'write' }, { fly: ['leader', 'node 3'], kind: 'write' }, { fly: ['leader', 'node 4'], kind: 'write' }, { fly: ['leader', 'node 5'], kind: 'write' }] },
        { say: 'Commit: once a majority stores an entry, every node applies it in the same order.', show: ['#n1c0', '#n2c0', '#n3c0', '#n4c0', '#n5c0', '#n1c1', '#n2c1', '#n3c1', '#n4c1', '#n5c1', '#n1c2', '#n2c2', '#n3c2', '#n4c2', '#n5c2'], para: 0,
          fx: [{ sweep: ['#n1c0', '#n2c0', '#n3c0', '#n4c0', '#n5c0', '#n1c1', '#n2c1', '#n3c1', '#n4c1', '#n5c1', '#n1c2', '#n2c2', '#n3c2', '#n4c2', '#n5c2'], each: 140 }] },
        { say: 'Lose a minority, say nodes 3 and 4, and the other three still form a majority and keep going.', show: ['leader', 'node 2', 'node 5', 'node 3', 'node 4'], para: 1,
          fx: [{ crash: ['node 3', 'node 4'] }, { tag: ['leader', 'still 3/5'], tone: 'good' }] },
        { say: 'One fault-tolerant, totally ordered log: the backbone of replicated databases.', show: ['one agreed history', 'ELECT · REPLICATE'], para: 1,
          fx: [{ pulse: 'one agreed history', tone: 'good' }] },
      ],
      scene: { view: 'recap', note: 'Identical logs on every node — one agreed history.' },
    },
  ],
};
