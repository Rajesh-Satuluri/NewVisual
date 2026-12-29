/* content/quorum.js — the "Quorum" lesson, as DATA. Same shape as the other
   db-scale lessons: each step is { chapter, short, title, body[], callout,
   changes?, metrics, scene }. `scene` is a view-snapshot consumed by
   db/quorum-scene.js. */

import { fmt } from '../db/learn-cards.js';

const qMaj = n => Math.floor(n / 2) + 1;

export const quorumLesson = {
  id: 'quorum',
  title: 'Quorum',
  group: 'Distributed Systems',
  summary: 'How a cluster agrees without a central boss: require a majority for every decision, and lean on the fact that any two majorities must overlap.',
  minutes: 11,
  level: 'intermediate',
  metrics: ['nodes2', 'votes', 'availability', 'latency'],
  legend: ['read', 'write'],
  goals: [
    { text: 'Why a lone node must never decide alone', step: 0 },
    { text: 'A quorum is a majority: ⌊N/2⌋+1', step: 1 },
    { text: 'Any two majorities always intersect', step: 2 },
    { text: 'A partition lets only the majority side act', step: 3 },
    { text: 'Why odd cluster sizes beat even ones', step: 4 },
    { text: 'Overlap 2Q − N and failures N − Q: why the majority is the sweet spot', step: 5 },
  ],

  check: {
    q: `A 5-node cluster is tuned to decide once any 2 nodes agree, to cut latency. Then a partition splits it 3 | 2. What can go wrong?`,
    answer: 3,
    options: [
      { text: 'Nothing: every decision is still stored on two nodes', why: 'Two copies make a decision durable, but that is not the problem. The question is whether two different decisions can both be made.' },
      { text: 'The two-node side stalls while the three-node side carries on', why: 'That is what a majority quorum of 3 would do. With Q = 2 the two-node side has enough votes and keeps deciding.' },
      { text: 'Fewer failures are tolerated than with a majority', why: 'The opposite: with Q = 2, three of five nodes can fail. Lowering Q buys availability; what it gives up is safety.' },
      { text: 'Both sides decide, and they can conflict', why: 'Right. 2Q = 4 is not more than N = 5, so two quorums can be disjoint: each side of the split gathers 2 votes and commits on its own.' },
    ],
  },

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
      beats: [
        { say: 'Two peers, no boss. A network split cuts them off from each other.', show: ['node A', 'node B', 'network split'], para: 0,
          fx: [{ pulse: 'network split', tone: 'bad' }] },
        { say: 'On the left, node A acts first and marks the order PAID.', show: ['node A', 'order = PAID'], para: 1,
          fx: [{ fly: ['order = PAID', 'node A'], kind: 'write', label: 'PAID' }] },
        { say: 'On the right, node B marks the same order CANCELLED.', show: ['node B', 'order = CANCELLED'], para: 1,
          fx: [{ fly: ['order = CANCELLED', 'node B'], kind: 'bad', label: 'CANCELLED' }] },
        { say: 'Each tells its side it won. Nothing can reach the other side to object.', show: ['node A', 'node B'], para: 1,
          fx: [{ fly: ['node A', 'node B'], kind: 'bad', label: 'PAID?' }, { tag: ['node B', 'never arrives'], tone: 'bad' }] },
        { say: 'Two opposite decisions, both committed: split-brain. No rule says which one is real.', show: ['BOTH THINK THEY WON', 'no rule says'], para: 1,
          fx: [{ pulse: ['node A', 'node B'], tone: 'bad' }] },
      ],
      scene: { view: 'why', note: 'Two peers, a split network, two opposite decisions — and no referee.' },
    },
    { // 1 — SOLUTION
      chapter: 'solution', short: 'Majority',
      title: 'Require a majority — a quorum',
      body: [
        `The rule: no decision counts until a <span class="term">quorum</span> of nodes agrees, where a quorum is a strict majority — <code>⌊N/2⌋+1</code>. For five nodes, that is three.`,
        `Now a single node, or any minority, simply <b>cannot</b> commit anything. To make a change you must round up more than half the cluster, so the decision is never one machine’s private opinion.`,
      ],
      callout: { kind: 'insight', text: 'A quorum is a majority: ⌊N/2⌋+1. Require one for every decision and, at most, only one group can ever hold it at a time.' },
      aside: [
        { kind: 'practice', text: `A 3-node ensemble needs 2 to agree, a 5-node ensemble needs 3. In Cassandra you pick this per query: <code>QUORUM</code> on an <code>RF=3</code> table waits for 2 of the 3 replicas, giving strong consistency when combined with quorum writes.` },
        { kind: 'gotcha', text: `More nodes does <em>not</em> mean faster writes. Every commit must reach a majority, so a 7-node cluster pays higher write latency than a 3-node one — you add nodes for fault tolerance, not throughput.` },
      ],
      changes: ['+ quorum rule: majority to act', '~ minorities can no longer commit', '+ 3 of 5 = a quorum'],
      metrics: { nodes2: 5, votes: 3, availability: 100, latency: 30 },
      beats: [
        { say: 'The rule: nothing counts until a quorum agrees. For 5 nodes that is ⌊5/2⌋+1 = 3.', show: ['quorum = '], para: 0,
          fx: [{ pulse: 'quorum = ' }] },
        { say: 'The proposer sends its proposal to the nodes and waits for votes.', show: ['proposer', 'N1', 'N2', 'N3'], para: 0,
          fx: [{ fly: ['proposer', 'N1'], kind: 'write', label: 'propose' }, { fly: ['proposer', 'N2'], kind: 'write' }, { fly: ['proposer', 'N3'], kind: 'write' }] },
        { say: 'N1, N2 and N3 vote yes. Three of five is a majority, so the proposal passes.', show: ['proposer', 'N1', 'N2', 'N3'], para: 1,
          fx: [{ fly: ['N1', 'proposer'], kind: 'flush', label: 'yes' }, { fly: ['N2', 'proposer'], kind: 'flush' }, { fly: ['N3', 'proposer'], kind: 'flush' }, { tag: ['proposer', '3 / 5 ✓'], tone: 'good', below: true }] },
        { say: 'N4 and N5 on their own hold only 2 votes. 2 is less than 3, so they cannot commit anything.', show: ['N4', 'N5'], para: 1,
          fx: [{ tag: ['N4', '2 < 3'], tone: 'bad' }, { pulse: ['N4', 'N5'], tone: 'bad' }] },
        { say: 'A decision is never one machine’s private opinion: it needs more than half the cluster.', show: ['a proposal passes', 'quorum = '], para: 1,
          fx: [{ pulse: 'a proposal passes' }] },
      ],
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
      beats: [
        { say: 'Majority A is N1, N2 and N3. It approves a value.', show: ['N1', 'N2', 'N3', 'majority A'], para: 0,
          fx: [{ sweep: ['N1', 'N2', 'N3'], each: 380 }, { pulse: 'majority A' }] },
        { say: 'Majority B is N3, N4 and N5.', show: ['N3', 'N4', 'N5', 'majority B'], para: 0,
          fx: [{ sweep: ['N3', 'N4', 'N5'], each: 380 }, { pulse: 'majority B' }] },
        { say: '3 + 3 = 6 seats, but only 5 nodes. The two majorities must share at least one: N3.', show: ['N3', 'shared node'], para: 0,
          fx: [{ pulse: 'N3' }, { tag: ['N3', '3 + 3 > 5'], tone: 'info' }] },
        { say: 'N3 remembers it already agreed with A, so a contradictory proposal through B is refused at N3.', show: ['N3', 'N4', 'N5'], para: 1,
          fx: [{ fly: ['N4', 'N3'], kind: 'bad', label: 'contradict A?' }, { tag: ['N3', 'refused'], tone: 'bad', below: true }] },
        { say: 'Overlap is what turns “a majority” into the single source of truth.', show: ['two majorities can never'], para: 1,
          fx: [{ pulse: 'N3', tone: 'good' }] },
      ],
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
      beats: [
        { say: 'A partition cuts the five nodes into a group of three and a group of two.', show: ['partition'], para: 0,
          fx: [{ pulse: 'partition', tone: 'bad' }] },
        { say: 'A write reaches N1, which forwards it to N2 and N3 on its side.', show: ['N1', 'N2', 'N3'], para: 0,
          fx: [{ fly: ['N1', 'N2'], kind: 'write', label: 'write' }, { fly: ['N1', 'N3'], kind: 'write' }] },
        { say: 'Three acks out of five is a quorum, so the three-side commits and keeps serving.', show: ['N1', 'N2', 'N3', 'MAJORITY'], para: 0,
          fx: [{ fly: ['N3', 'N1'], kind: 'flush', label: 'ack' }, { fly: ['N2', 'N1'], kind: 'flush' }, { tag: ['N1', '3 / 5 ✓'], tone: 'good' }] },
        { say: 'A write on the other side reaches N4 and N5 only: 2 of 5, no quorum. It is refused.', show: ['N4', 'N5', 'MINORITY'], para: 0,
          fx: [{ fly: ['N4', 'N5'], kind: 'bad', label: 'write' }, { tag: ['N4', 'refused · 2/5'], tone: 'bad' }] },
        { say: 'The minority can still serve reads of what it already knows, but it invents no new decisions.', show: ['N4', 'N5'], para: 1,
          fx: [{ tag: ['N5', 'old reads only'], tone: 'warn' }] },
        { say: 'Only one side can ever hold a majority, so there is only ever one truth.', show: ['only one side can hold'], para: 1,
          fx: [{ pulse: ['N1', 'N2', 'N3'], tone: 'good' }] },
      ],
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
      beats: [
        { say: 'Six nodes. A majority of six is ⌊6/2⌋+1 = 4.', show: ['N1', 'N2', 'N3', 'N4', 'N5', 'N6'], para: 0,
          fx: [{ sweep: ['N1', 'N2', 'N3', 'N4', 'N5', 'N6'], each: 220 }] },
        { say: 'The network splits cleanly down the middle: three and three.', show: ['even split'], para: 0,
          fx: [{ pulse: 'even split', tone: 'bad' }] },
        { say: 'The left side has 3. 3 is less than 4, so it cannot act.', show: ['N1', 'N2', 'N3'], para: 0,
          fx: [{ tag: ['N2', '3 < 4'], tone: 'bad' }] },
        { say: 'The right side also has 3. It cannot act either.', show: ['N4', 'N5', 'N6'], para: 0,
          fx: [{ tag: ['N5', '3 < 4'], tone: 'bad' }] },
        { say: 'Neither side holds a majority, so the whole cluster stops: a deadlock.', show: ['TIE'], para: 0,
          fx: [{ pulse: ['N1', 'N2', 'N3', 'N4', 'N5', 'N6'], tone: 'bad' }] },
        { say: 'Five nodes can only split 3–2, and the 3 always wins. Run 3, 5 or 7 nodes.', show: ['odd N avoids ties'], para: 1,
          fx: [{ pulse: 'odd N avoids ties', tone: 'good' }] },
      ],
      scene: { view: 'even', note: 'Six nodes, split 3–3: no majority, no progress. Prefer odd N.' },
    },
    { // 5 — IN NUMBERS
      chapter: 'numbers', short: 'In numbers',
      title: 'Choosing the quorum size',
      body: [
        `Call the quorum size <code>Q</code>. Two quorums together claim <code>2Q</code> seats among <code>N</code> nodes, so they must share at least <code>2Q − N</code> of them. If that is zero or less (<code>2Q ≤ N</code>), two groups with no node in common can both decide: split-brain is possible.`,
        `A bigger Q is safer, but every node in it must answer, so only <code>N − Q</code> nodes may be down. The majority <code>⌊N/2⌋+1</code> is the smallest Q with a guaranteed overlap, and therefore the one that tolerates the most failures. Slide Q below and above it.`,
      ],
      callout: { kind: 'insight', text: 'Overlap = 2Q − N must be at least 1 for safety; failures tolerated = N − Q. The majority is exactly where both are as good as they can be together.' },
      calc: {
        title: 'Quorum size vs. safety and availability',
        intro: `Q is counted against the <b>configured</b> cluster of N nodes. Any Q ≤ N is allowed here, even unsafe ones, so you can see what goes wrong.`,
        inputs: [
          { id: 'n', label: 'Nodes in the cluster (N)', min: 1, max: 9, value: 5, step: 1 },
          { id: 'q', label: 'Votes needed to decide (Q)', min: 1, max: 9, value: 3, step: 1 },
        ],
        outputs: [
          { label: 'Majority for this N', value: v => qMaj(v.n), fmt: fmt.int, hint: '⌊N/2⌋+1' },
          { label: 'Two quorums share', value: v => v.q > v.n ? 'Q > N' : (2 * v.q - v.n > 0 ? `${2 * v.q - v.n} node${2 * v.q - v.n === 1 ? '' : 's'}` : 'nothing'),
            hint: '2Q − N', tone: v => v.q > v.n ? 'warn' : 2 * v.q > v.n ? 'good' : 'bad' },
          { label: 'Split-brain possible?', value: v => v.q > v.n ? 'No' : 2 * v.q <= v.n ? 'Yes' : 'No', hint: 'when 2Q ≤ N',
            tone: v => v.q > v.n ? null : 2 * v.q <= v.n ? 'bad' : 'good' },
          { label: 'Nodes that can fail', value: v => v.q > v.n ? 'none: never decides' : fmt.int(v.n - v.q), hint: 'N − Q',
            tone: v => v.q > v.n || v.n - v.q === 0 ? 'warn' : null },
        ],
        bars: {
          title: 'Nodes that can fail, for each quorum size Q',
          fmt: n => `${fmt.int(n)} can fail`,
          items: v => Array.from({ length: v.n }, (_, i) => i + 1).map(k => ({
            label: `Q = ${k}${k === v.q ? ' ◀' : ''}`, value: v.n - k,
            tone: 2 * k <= v.n ? 'bad' : k === qMaj(v.n) ? 'good' : 'warn',
            note: 2 * k <= v.n ? 'split-brain' : k === qMaj(v.n) ? 'majority' : 'safe',
          })),
        },
        note: v => {
          if (v.q > v.n) return `A quorum of <b>${v.q}</b> cannot be reached with only <b>${v.n}</b> node${v.n === 1 ? '' : 's'}: the cluster could never decide anything.`;
          const o = 2 * v.q - v.n, m = qMaj(v.n);
          if (o <= 0) return `With N = ${v.n} and Q = ${v.q}, two quorums need share no node (2Q − N = ${o}), so both sides of a partition can decide: <b>split-brain</b>. Raise Q to at least ${m}.`;
          return `With N = ${v.n} and Q = ${v.q}, any two quorums share at least <b>${o}</b> node${o === 1 ? '' : 's'}, so decisions never conflict, and up to <b>${v.n - v.q}</b> node${v.n - v.q === 1 ? '' : 's'} can be down.${v.q > m ? ` The majority, Q = ${m}, would be just as safe and survive ${v.q - m} more failure${v.q - m === 1 ? '' : 's'}.` : ''}`;
        },
      },
      metrics: { nodes2: 5, votes: 3, availability: 100, latency: 30 },
      beats: [
        { say: 'N = 5, Q = 3: two quorums claim 3 + 3 = 6 seats among only 5 nodes.', show: ['N1', 'N2', 'N3', 'N4', 'N5', 'majority A', 'majority B'], para: 0,
          fx: [{ sweep: ['N1', 'N2', 'N3'], each: 300 }, { sweep: ['N3', 'N4', 'N5'], each: 300, at: 1000 }] },
        { say: 'So they must share at least 2Q − N = 1 node: here, N3.', show: ['N3', 'shared node'], para: 0,
          fx: [{ pulse: 'N3', tone: 'good' }, { tag: ['N3', '2·3 − 5 = 1'], tone: 'good' }] },
        { say: 'Drop Q to 2 and {N1, N2} and {N4, N5} are both quorums with nothing in common: split-brain.', show: ['N1', 'N2', 'N4', 'N5'], para: 0,
          fx: [{ tag: ['N1', 'Q = 2'], tone: 'bad' }, { tag: ['N5', 'Q = 2'], tone: 'bad' }, { pulse: ['N1', 'N2', 'N4', 'N5'], tone: 'bad' }] },
        { say: 'With Q = 3, any two nodes can be down and three are still left to decide.', show: ['N1', 'N2', 'N3'], para: 1,
          fx: [{ tag: ['N2', 'N − Q = 2 can fail'], tone: 'info' }] },
      ],
      scene: { view: 'intersect', note: 'Q = 3 of 5: any two quorums share at least one node.' },
    },
    { // 6 — MISCONCEPTION
      chapter: 'myth', short: 'Misconception',
      title: '“A quorum is a majority of the nodes still alive”',
      myth: {
        wrong: 'When nodes fail, the cluster just needs a majority of the nodes it can still reach.',
        right: 'A quorum is a majority of the <b>configured</b> membership. With 5 members you need 3, no matter how many you can currently see.',
        why: 'A node cannot tell a crashed peer from one on the other side of a partition. If each side counted only the nodes it can reach, both sides of a split would find a “majority” and both would decide.',
      },
      body: [
        `It sounds like sensible self-healing: two nodes died, so three is the new cluster and two of them should be enough. The trouble is that “died” and “unreachable” look exactly the same from inside a node.`,
        `Split five nodes 3 | 2. Counting reachable nodes, the three-side needs 2 and the two-side also needs 2, so both commit. Shrinking the membership is possible, but only as a deliberate reconfiguration that itself goes through a quorum of the old configuration.`,
      ],
      callout: { kind: 'warn', text: 'Never compute the quorum from the nodes you can see. Count against the configured membership, and change membership only through consensus.' },
      metrics: { nodes2: 5, votes: 3, availability: 60, latency: 45 },
      beats: [
        { say: 'The myth: count the majority among the nodes you can still reach.', show: ['N4', 'N5', 'MINORITY'], para: 0,
          fx: [{ tag: ['N4', 'I see 2 nodes'], tone: 'warn' }] },
        { say: 'N4 and N5 see only each other. Two of two looks like a majority, so they commit.', show: ['N4', 'N5'], para: 1,
          fx: [{ fly: ['N4', 'N5'], kind: 'bad', label: 'write' }, { tag: ['N5', '2 of 2?'], tone: 'bad' }] },
        { say: 'The other side commits too, with no node in common: two “quorums”, split-brain.', show: ['N1', 'N2', 'N3', 'N4', 'N5'], para: 1,
          fx: [{ pulse: ['N1', 'N2', 'N3'], tone: 'warn' }, { cross: ['N4', 'N5'] }] },
        { say: 'Counted against the configured five, only the side with 3 of 5 may decide.', show: ['N1', 'N2', 'N3', 'MAJORITY'], para: 1,
          fx: [{ tag: ['N1', '3 / 5 ✓'], tone: 'good' }, { tag: ['N4', '2 / 5 ✗'], tone: 'bad' }] },
      ],
      scene: { view: 'partition', note: 'Counting only reachable nodes would let both sides “win”.' },
    },
    { // 7 — RECAP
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
      beats: [
        { say: 'Require a majority for every decision: 3 of 5.', show: ['N1', 'N2', 'N3', 'majority to act'], para: 0,
          fx: [{ sweep: ['N1', 'N2', 'N3'], each: 320 }] },
        { say: 'Any other majority, such as N3, N4, N5, overlaps the first, so the cluster never contradicts itself.', show: ['N3', 'N4', 'N5', 'majorities always overlap'], para: 0,
          fx: [{ sweep: ['N3', 'N4', 'N5'], each: 320 }, { pulse: 'N3' }] },
        { say: 'Crash two nodes and the remaining three still form a quorum.', show: ['N1', 'N2', 'N3', 'N4', 'N5'], para: 0,
          fx: [{ crash: ['N4', 'N5'] }, { tag: ['N2', 'still 3 / 5'], tone: 'good' }] },
        { say: 'Leader election, Raft, Paxos and replicated writes all commit by this rule. Keep N odd.', show: ['prefer odd N', 'one quorum'], para: 1,
          fx: [{ pulse: 'prefer odd N' }] },
      ],
      scene: { view: 'recap', note: 'One quorum, one truth — the foundation for agreement at scale.' },
    },
  ],
};
