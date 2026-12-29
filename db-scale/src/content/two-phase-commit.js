/* content/two-phase-commit.js — the "Two-Phase Commit" lesson, as DATA.
   Same shape as content/dbms.js: each step is { chapter, short, title, body[],
   callout, changes?, metrics, scene }. `scene` is a view-snapshot consumed by
   db/two-phase-commit-scene.js. Rendered through the shared course shell. */

import { fmt } from '../db/learn-cards.js';

/* typical figures: one forced log write (fsync) and a network round trip */
const FSYNC_MS = 1;
const RTT_MS = { dc: 0.5, az: 2, region: 80 };
/* critical path of one commit: 2 round trips (prepare/vote, decision/ack) and
   3 forced writes in sequence (prepare record, decision record, commit record) */
const tpcMs = v => 2 * RTT_MS[v.net] + 3 * FSYNC_MS;

export const twoPhaseCommitLesson = {
  id: 'two-phase-commit',
  title: 'Two-Phase Commit',
  group: 'Distributed Systems',
  summary: 'How a single transaction commits atomically across several machines — a coordinator, a round of votes, then one global decision — and why a crash mid-way can leave everyone stuck.',
  minutes: 12,
  level: 'intermediate',
  metrics: ['nodes2', 'votes', 'latency', 'availability'],
  legend: ['read', 'write'],
  goals: [
    { text: 'Why nodes deciding independently corrupt a cross-node transaction', step: 0 },
    { text: 'Phase 1 — the coordinator collects a vote from every participant', step: 1 },
    { text: 'Phase 2 — one global COMMIT applied everywhere', step: 2 },
    { text: 'A single NO (or timeout) forces a global ABORT', step: 3 },
    { text: 'The blocking problem: a crashed coordinator freezes participants', step: 4 },
    { text: 'The cost in numbers: 4P messages, 2P+1 forced writes, p^P to commit', step: 5 },
  ],

  check: {
    q: `All three participants voted YES, then the coordinator crashed before sending any decision. A participant's operator asks what that node should do with its prepared transaction right now.`,
    answer: 0,
    options: [
      { text: 'Keep it prepared, locks held, until the decision is known', why: 'Right. Having voted YES it may not decide alone: the coordinator may already have logged COMMIT, or another node may have voted NO. It waits for the coordinator, or for a peer that learned the outcome.' },
      { text: 'Roll it back after a timeout, since nothing was committed yet', why: 'Its YES vote was a promise to honour a COMMIT. If the coordinator logged COMMIT before crashing, the other nodes will commit and this one will have torn the transaction.' },
      { text: 'Commit it, because every participant voted YES', why: 'This node knows only its own vote. Another participant may have voted NO or timed out, in which case the coordinator decided ABORT.' },
      { text: 'Ask the other participants and follow the majority vote', why: '2PC needs every vote to be YES, not most of them, and the other nodes may be just as uninformed. Only a node that saw the decision, or voted NO, can settle it.' },
    ],
  },

  steps: [
    { // 0 — PROBLEM
      chapter: 'problem', short: 'Torn commit',
      title: 'Each node deciding on its own',
      body: [
        `A transaction moves money and must write to three different databases at once. If each node simply commits whenever it finishes, there is no guarantee they all agree: <b>node 2</b> hits a constraint and rolls back while <b>nodes 1 and 3</b> happily commit.`,
        `Now the data is <span class="term">torn</span> — money left one account but never arrived. Across machines there is no shared transaction manager to make the change all-or-nothing. Something has to <em>coordinate</em> the decision.`,
      ],
      callout: { kind: 'warn', text: 'Independent local commits give you no atomicity across nodes. One node aborting while others commit leaves the system permanently inconsistent.' },
      aside: [
        { kind: 'practice', text: `This is the problem the <b>XA</b> standard (and Java's JTA) was built to solve: a global transaction manager coordinating multiple resource managers — databases, message queues — so they commit as one.` },
        { kind: 'gotcha', text: `Microservices hit this by accident: two services each committing to their own database in one logical operation share no transaction, so a failure between them tears state — the usual fix is the <em>saga</em> pattern with compensating actions, not 2PC.` },
      ],
      metrics: { nodes2: 3, votes: 0, latency: 12, availability: 66 },
      beats: [
        { say: 'One transfer has to write to Node 1, Node 2 and Node 3 together.', show: ['Node 1', 'Node 2', 'Node 3'], para: 0,
          fx: [{ pulse: ['Node 1', 'Node 2', 'Node 3'] }] },
        { say: 'Node 1 and Node 3 finish their part and commit on their own.', show: ['Node 1', 'Node 3'], para: 0,
          fx: [{ tag: ['Node 1', 'committed'], tone: 'good' }, { tag: ['Node 3', 'committed'], tone: 'good' }] },
        { say: 'Node 2 hits a constraint and rolls back.', show: ['Node 2', 'ABORT'], para: 0,
          fx: [{ pulse: 'Node 2', tone: 'bad' }, { tag: ['Node 2', 'constraint failed'], tone: 'bad' }] },
        { say: 'Now the data is torn: the money left one account but never arrived in the other.', show: ['Node 1', 'Node 2', 'NO AGREEMENT'], para: 1,
          fx: [{ fly: ['Node 1', 'Node 2'], kind: 'bad', label: '$100' }, { cross: 'Node 2' }] },
        { say: 'No shared transaction manager spans the machines. Something has to coordinate the decision.', show: ['Coordinator', 'each node decides alone'], para: 1,
          fx: [{ pulse: 'Coordinator', tone: 'warn' }, { tag: ['Coordinator', 'missing'], tone: 'warn' }] },
      ],
      scene: { view: 'problem', note: 'Three nodes, three independent decisions — one aborts, the rest commit, data is torn.' },
    },
    { // 1 — TECHNIQUE
      chapter: 'technique', short: 'Prepare',
      title: 'Phase 1 — everyone votes',
      body: [
        `Enter a <span class="term">coordinator</span>. In phase one it asks every participant to <b>PREPARE</b>: do all the work, take the locks, force a prepare record to the log — but do <em>not</em> commit yet. Each node then replies with a single vote, <b>YES</b> (I can commit) or <b>NO</b>.`,
        `A YES is a promise: the node has made itself ready and will honour a later commit even across a restart. Until the coordinator hears from everyone, nothing is final.`,
      ],
      callout: { kind: 'insight', text: 'PREPARE separates “am I able to commit?” from “commit now.” A YES vote is a durable promise the node cannot take back.' },
      aside: [
        { kind: 'practice', text: `In Postgres this phase is a real SQL statement: <code>PREPARE TRANSACTION 'txid'</code> writes a durable prepared record and leaves the transaction in-doubt until a later <code>COMMIT PREPARED</code> or <code>ROLLBACK PREPARED</code>.` },
        { kind: 'gotcha', text: `A prepared transaction keeps holding its locks; Postgres makes you enable it explicitly (<code>max_prepared_transactions</code> defaults to <b>0</b>) precisely because a forgotten prepared txn can block vacuum and lock rows indefinitely.` },
      ],
      changes: ['+ coordinator asks PREPARE', '~ participants lock & log', '+ each votes YES / NO'],
      metrics: { nodes2: 3, votes: 3, latency: 28, availability: 66 },
      beats: [
        { say: 'Phase 1: the coordinator sends PREPARE to every participant.', show: ['Coordinator', 'Node 1', 'Node 2', 'Node 3'], para: 0,
          fx: [{ fly: ['Coordinator', 'Node 1'], kind: 'read', label: 'PREPARE' }, { fly: ['Coordinator', 'Node 2'], kind: 'read' }, { fly: ['Coordinator', 'Node 3'], kind: 'read' }] },
        { say: 'Each participant does all the work and takes its locks, but does not commit.', show: ['Node 1', 'Node 2', 'Node 3'], para: 0,
          fx: [{ lock: ['Node 1', 'Node 2', 'Node 3'] }] },
        { say: 'Each forces a prepare record to its own log, so the promise survives a restart.', show: ['Node 1', 'Node 2', 'Node 3'], para: 1,
          fx: [{ tag: ['Node 1', 'prepare logged'], below: true }, { tag: ['Node 2', 'prepare logged'], below: true }, { tag: ['Node 3', 'prepare logged'], below: true }] },
        { say: 'Then each replies with one vote. All three say YES: I can commit.', show: ['Node 1', 'Node 2', 'Node 3', 'Coordinator', 'coord log'], para: 0,
          fx: [{ fly: ['Node 1', 'Coordinator'], kind: 'flush', label: 'YES' }, { fly: ['Node 2', 'Coordinator'], kind: 'flush' }, { fly: ['Node 3', 'Coordinator'], kind: 'flush', label: 'YES' }] },
        { say: 'A YES cannot be taken back. Still, nothing is final until the coordinator decides.', show: ['Coordinator', 'all prepared'], para: 1,
          fx: [{ tag: ['Coordinator', '3 / 3 YES'], tone: 'good' }, { pulse: 'all prepared' }] },
      ],
      scene: { view: 'prepare', note: 'Coordinator asks PREPARE; all three lock their work and vote YES.' },
    },
    { // 2 — SOLUTION
      chapter: 'solution', short: 'Commit',
      title: 'Phase 2 — one global commit',
      body: [
        `Every vote came back YES, so the coordinator records the decision and broadcasts <b>COMMIT</b>. Only now does each participant make its change durable and release its locks.`,
        `The outcome is decided in <em>one</em> place and applied in all of them. Either the whole transaction is visible everywhere, or — as the next step shows — nowhere.`,
      ],
      callout: { kind: 'tip', text: 'The coordinator’s decision record is the point of no return. Once COMMIT is logged, every participant will eventually apply it, even after a crash.' },
      aside: [
        { kind: 'tryit', text: `On Postgres, <code>SELECT * FROM pg_prepared_xacts;</code> lists every in-doubt prepared transaction with its gid and owner — the exact set a coordinator would resolve with <code>COMMIT PREPARED 'gid';</code>.` },
        { kind: 'gotcha', text: `The decision record must be <code>fsync</code>ed before the coordinator tells anyone, or a crash right after broadcasting COMMIT could come back up having "forgotten" it decided — turning an atomic commit into divergence.` },
      ],
      changes: ['+ coordinator logs COMMIT', '+ all participants apply', '~ locks released'],
      metrics: { nodes2: 3, votes: 3, latency: 41, availability: 100 },
      beats: [
        { say: 'Every vote was YES. The coordinator first writes COMMIT to its own log: the point of no return.', show: ['Coordinator', 'coord log'], para: 0,
          fx: [{ fly: ['Coordinator', 'coord log'], kind: 'flush', label: 'COMMIT' }, { tag: ['coord log', 'decided'], tone: 'good' }] },
        { say: 'Phase 2: it broadcasts COMMIT to every participant.', show: ['Coordinator', 'Node 1', 'Node 2', 'Node 3'], para: 0,
          fx: [{ fly: ['Coordinator', 'Node 1'], kind: 'write', label: 'COMMIT' }, { fly: ['Coordinator', 'Node 2'], kind: 'write' }, { fly: ['Coordinator', 'Node 3'], kind: 'write' }] },
        { say: 'Only now does each node make its change durable.', show: ['Node 1', 'Node 2', 'Node 3', 'applied'], para: 0,
          fx: [{ pulse: ['Node 1', 'Node 2', 'Node 3'], tone: 'good' }] },
        { say: 'And releases the locks it took during prepare.', show: ['Node 1', 'Node 2', 'Node 3'], para: 0,
          fx: [{ tag: ['Node 1', 'unlocked'], tone: 'good' }, { tag: ['Node 2', 'unlocked'], tone: 'good' }, { tag: ['Node 3', 'unlocked'], tone: 'good' }] },
        { say: 'Decided in one place, applied in all: the transaction is visible everywhere.', show: ['Coordinator', 'every node durable'], para: 1,
          fx: [{ pulse: 'every node durable', tone: 'good' }] },
      ],
      scene: { view: 'commit', note: 'All YES → the coordinator broadcasts COMMIT; every node applies the change.' },
    },
    { // 3 — TRADE-OFF
      chapter: 'tradeoff', short: 'Abort',
      title: 'Any NO means everyone aborts',
      body: [
        `Suppose <b>node 2</b> cannot commit — a conflict, a full disk, or just a timeout with no reply. A single NO is enough: the coordinator decides <b>ABORT</b> and tells every participant to roll back.`,
        `This is the price of atomicity. The transaction only commits if <em>all</em> nodes agree; one dissenter discards everyone’s work. Safety wins over throughput, every time.`,
      ],
      callout: { kind: 'warn', text: 'There is no partial success. One NO vote — or one silent, timed-out node — aborts the entire distributed transaction.' },
      aside: [
        { kind: 'practice', text: `A silent, timed-out participant is treated as a NO on purpose — which is why 2PC latency is bounded by the <em>slowest</em> node, and why distributed commit gets slower and more fragile as you add participants.` },
        { kind: 'gotcha', text: `Abort still isn't free: each participant did real work and took locks during prepare, so a late NO means everyone rolls back and retries — the full cost of the round is paid even when nothing commits.` },
      ],
      changes: ['- node 2 votes NO', '~ coordinator decides ABORT', '- all nodes roll back'],
      metrics: { nodes2: 3, votes: 2, latency: 38, availability: 0 },
      beats: [
        { say: 'Same start: the coordinator asks every node to PREPARE.', show: ['Coordinator', 'Node 1', 'Node 2', 'Node 3'], para: 0,
          fx: [{ fly: ['Coordinator', 'Node 1'], kind: 'read', label: 'PREPARE' }, { fly: ['Coordinator', 'Node 2'], kind: 'read' }, { fly: ['Coordinator', 'Node 3'], kind: 'read' }] },
        { say: 'Node 1 and Node 3 vote YES. Node 2 hits a conflict and votes NO.', show: ['Node 1', 'Node 2', 'Node 3', 'Coordinator'], para: 0,
          fx: [{ fly: ['Node 1', 'Coordinator'], kind: 'flush', label: 'YES' }, { fly: ['Node 2', 'Coordinator'], kind: 'bad', label: 'NO' }, { fly: ['Node 3', 'Coordinator'], kind: 'flush' }] },
        { say: 'A single NO is enough. The coordinator logs ABORT.', show: ['Coordinator', 'coord log', 'vote NO'], para: 0,
          fx: [{ fly: ['Coordinator', 'coord log'], kind: 'bad', label: 'ABORT' }, { pulse: 'vote NO', tone: 'bad' }] },
        { say: 'It tells every participant to roll back, including the two that voted YES.', show: ['Coordinator', 'Node 1', 'Node 2', 'Node 3'], para: 0,
          fx: [{ fly: ['Coordinator', 'Node 1'], kind: 'bad', label: 'ABORT' }, { fly: ['Coordinator', 'Node 2'], kind: 'bad' }, { fly: ['Coordinator', 'Node 3'], kind: 'bad' }] },
        { say: 'Their work is discarded. No partial success: one dissenter aborts everyone.', show: ['Node 1', 'Node 3', 'rolled back', 'one NO discards'], para: 1,
          fx: [{ cross: ['Node 1', 'Node 3'] }] },
      ],
      scene: { view: 'abort', note: 'One NO vote forces a global ABORT — every node rolls back.' },
    },
    { // 4 — PROBLEM
      chapter: 'problem', short: 'Blocking',
      title: 'The blocking problem',
      body: [
        `Now the coordinator crashes <em>after</em> collecting all the YES votes but <em>before</em> broadcasting the decision. The participants are stranded: they have voted YES, so they cannot unilaterally abort, but they have no COMMIT either.`,
        `They sit <span class="term">blocked</span> — holding their locks, refusing conflicting work — until the coordinator comes back. This single point of failure is 2PC’s defining weakness.`,
      ],
      callout: { kind: 'warn', text: 'A coordinator failure between the phases freezes every prepared participant. They hold locks indefinitely — the cluster stalls on one machine’s recovery.' },
      aside: [
        { kind: 'practice', text: `This blocking window is why Postgres leaves recovery to an external transaction manager: a crashed coordinator means an operator (or that TM) must manually <code>COMMIT PREPARED</code> / <code>ROLLBACK PREPARED</code> the stuck transactions listed in <code>pg_prepared_xacts</code>.` },
        { kind: 'gotcha', text: `The participants can't just time out and abort: they voted YES, so the coordinator may already have logged COMMIT and told someone else — aborting now would tear atomicity. They are genuinely stuck, not merely impatient.` },
      ],
      changes: ['- coordinator crashes mid-decision', '~ participants stuck prepared', '- locks held, no progress'],
      metrics: { nodes2: 3, votes: 3, latency: 999, availability: 0 },
      beats: [
        { say: 'All three nodes prepared, locked their rows and voted YES.', show: ['Node 1', 'Node 2', 'Node 3', 'Coordinator'], para: 0,
          fx: [{ lock: ['Node 1', 'Node 2', 'Node 3'] }, { fly: ['Node 1', 'Coordinator'], kind: 'flush', label: 'YES' }, { fly: ['Node 2', 'Coordinator'], kind: 'flush' }, { fly: ['Node 3', 'Coordinator'], kind: 'flush' }] },
        { say: 'Then the coordinator crashes, before it sends any decision.', show: ['Coordinator'], para: 0,
          fx: [{ crash: 'Coordinator' }] },
        { say: 'Its log holds no decision, and no COMMIT or ABORT ever reaches the nodes.', show: ['coord log', 'NO DECISION SENT'], para: 0,
          fx: [{ pulse: 'coord log', tone: 'bad' }, { tag: ['coord log', 'empty'], tone: 'bad' }] },
        { say: 'They cannot abort alone: they voted YES, and the coordinator may already have decided COMMIT.', show: ['Node 2'], para: 1,
          fx: [{ tag: ['Node 2', 'can’t abort'], tone: 'bad' }] },
        { say: 'So they wait, holding their locks and blocking conflicting work, until the coordinator returns.', show: ['Node 1', 'Node 2', 'Node 3', 'BLOCKED'], para: 1,
          fx: [{ lock: ['Node 1', 'Node 2', 'Node 3'], tone: 'bad' }, { pulse: 'BLOCKED', tone: 'bad' }] },
      ],
      scene: { view: 'blocking', note: 'Coordinator dies after the votes — participants freeze, locked, waiting for a decision that never comes.' },
    },
    { // 5 — IN NUMBERS
      chapter: 'numbers', short: 'In numbers',
      title: 'What one distributed commit costs',
      body: [
        `Each participant costs four messages: <b>PREPARE</b> out, a vote back, the decision out, an acknowledgement back. It also forces two log writes, its prepare record and its commit record, and the coordinator forces the decision once: <code>2P+1</code> fsyncs in all. That is two network round trips, and the locks taken before PREPARE stay held until the decision arrives.`,
        `Unanimity has its own price. If each participant independently votes YES with probability <code>p</code>, all <code>P</code> of them do so with probability <code>p<sup>P</sup></code>. Push the participant count up, or move the nodes to another region, and watch the cost and the abort rate grow.`,
      ],
      callout: { kind: 'insight', text: 'Messages grow as 4P, forced writes as 2P+1, and the chance of a clean commit shrinks as p^P. Keep distributed transactions small and the participants close together.' },
      calc: {
        title: 'Participants vs. cost of one commit',
        intro: `Typical figures: a forced log write (fsync) of about <b>1&nbsp;ms</b>; round trips of 0.5&nbsp;ms within a datacenter, 2&nbsp;ms across zones and 80&nbsp;ms across regions.`,
        inputs: [
          { id: 'p', label: 'Participants (P)', min: 2, max: 20, value: 3, step: 1 },
          { id: 'net', label: 'Where the participants are', value: 'dc', options: [
            { label: 'Same DC', value: 'dc' }, { label: 'Across zones', value: 'az' }, { label: 'Across regions', value: 'region' } ] },
          { id: 'yes', label: 'Chance each participant votes YES', min: 0.9, max: 1, value: 0.99, step: 0.001, fmt: n => fmt.pct(n, 1) },
        ],
        outputs: [
          { label: 'Messages', value: v => 4 * v.p, fmt: fmt.int, hint: 'prepare, vote, decision, ack' },
          { label: 'Forced log writes', value: v => 2 * v.p + 1, fmt: fmt.int, hint: '2 per participant + 1 decision' },
          { label: 'Protocol time', value: v => tpcMs(v), fmt: fmt.time, hint: '2 round trips + 3 fsyncs', tone: v => tpcMs(v) > 100 ? 'warn' : null },
          { label: 'All vote YES', value: v => Math.pow(v.yes, v.p), fmt: n => fmt.pct(n, 1), hint: 'p^P', tone: (v, n) => n >= 0.95 ? 'good' : n >= 0.8 ? 'warn' : 'bad' },
        ],
        bars: {
          title: 'Chance the commit succeeds, by number of participants',
          fmt: n => fmt.pct(n, 1),
          items: v => [2, 3, 5, 10, 20].map(k => {
            const s = Math.pow(v.yes, k);
            return { label: `${k} participants${k === v.p ? ' ◀' : ''}`, value: s, tone: s >= 0.95 ? 'good' : s >= 0.8 ? 'warn' : 'bad' };
          }),
        },
        note: v => {
          const s = Math.pow(v.yes, v.p);
          return `With <b>${v.p}</b> participants one commit sends <b>${4 * v.p}</b> messages and forces <b>${2 * v.p + 1}</b> log writes, taking at least <b>${fmt.time(tpcMs(v))}</b>, with locks held for nearly all of it. At ${fmt.pct(v.yes, 1)} per participant, all vote YES <b>${fmt.pct(s, 1)}</b> of the time, so about <b>${fmt.pct(1 - s, 1)}</b> of attempts abort.`;
        },
      },
      metrics: { nodes2: 3, votes: 3, latency: 41, availability: 100 },
      beats: [
        { say: 'Round trip one: PREPARE goes out and a vote comes back from each participant.', show: ['Coordinator', 'Node 1', 'Node 2', 'Node 3'], para: 0,
          fx: [{ fly: ['Coordinator', 'Node 1'], kind: 'read', label: 'PREPARE' }, { fly: ['Coordinator', 'Node 2'], kind: 'read' }, { fly: ['Coordinator', 'Node 3'], kind: 'read' },
            { fly: ['Node 1', 'Coordinator'], kind: 'flush', label: 'YES', at: 900 }, { fly: ['Node 2', 'Coordinator'], kind: 'flush', at: 900 }, { fly: ['Node 3', 'Coordinator'], kind: 'flush', at: 900 }] },
        { say: 'Each participant forces its prepare record to disk before it votes: one fsync each.', show: ['Node 1', 'Node 2', 'Node 3'], para: 0,
          fx: [{ tag: ['Node 1', 'fsync'], below: true }, { tag: ['Node 2', 'fsync'], below: true }, { tag: ['Node 3', 'fsync'], below: true }] },
        { say: 'Round trip two, the decision and its ack, doubles it: four messages per participant, locks held throughout.', show: ['Coordinator', 'Node 1', 'Node 2', 'Node 3'], para: 0,
          fx: [{ fly: ['Coordinator', 'Node 1'], kind: 'write', label: 'COMMIT' }, { fly: ['Coordinator', 'Node 2'], kind: 'write' }, { fly: ['Coordinator', 'Node 3'], kind: 'write' },
            { lock: ['Node 1', 'Node 2', 'Node 3'] }] },
        { say: 'And every vote must be YES: at 99% each, three participants all agree about 97% of the time.', show: ['Coordinator', 'all prepared'], para: 1,
          fx: [{ tag: ['Coordinator', '0.99³ ≈ 97%'], tone: 'warn' }] },
      ],
      scene: { view: 'prepare', note: 'Two round trips per commit, and every participant must vote YES.' },
    },
    { // 6 — MISCONCEPTION
      chapter: 'myth', short: 'Misconception',
      title: '“2PC makes the system fault tolerant”',
      myth: {
        wrong: 'Running a transaction through 2PC across several nodes means it survives the failure of any one of them.',
        right: '2PC gives atomicity, not availability. It needs every participant and the coordinator alive; one crash at the wrong moment blocks everyone who voted YES.',
        why: 'Only the coordinator knows the decision once the votes are in. Prepared participants may not commit or abort on their own, so they hold their locks until the coordinator, or someone who learned its decision, comes back.',
      },
      body: [
        `“Distributed” sounds like “redundant”, and 2PC is often listed next to replication and consensus, so it is easy to assume it buys resilience. It does the opposite: every node that takes part is one more machine whose failure can stop the transaction.`,
        `A participant crash before voting aborts the transaction; a coordinator crash after the votes freezes every prepared participant with its locks held. Systems that need both atomicity and availability make the coordinator itself fault tolerant, as Spanner does by running it on a Paxos group.`,
      ],
      callout: { kind: 'warn', text: '2PC adds failure points instead of removing them: it needs all P participants and the coordinator up. Atomicity is what it guarantees, not uptime.' },
      metrics: { nodes2: 3, votes: 3, latency: 999, availability: 0 },
      beats: [
        { say: 'The myth: the work is spread over three nodes and a coordinator, so one crash cannot hurt.', show: ['Coordinator', 'Node 1', 'Node 2', 'Node 3'], para: 0,
          fx: [{ pulse: ['Node 1', 'Node 2', 'Node 3'] }, { tag: ['Node 2', 'survives a crash?'], tone: 'warn' }] },
        { say: 'All three vote YES, then the one machine that knows the decision crashes.', show: ['Coordinator', 'coord log'], para: 1,
          fx: [{ crash: 'Coordinator' }, { tag: ['coord log', 'no decision'], tone: 'bad' }] },
        { say: 'None of the participants can finish or give up: one failure stopped all of them.', show: ['Node 1', 'Node 2', 'Node 3', 'BLOCKED'], para: 1,
          fx: [{ lock: ['Node 1', 'Node 2', 'Node 3'], tone: 'bad' }, { cross: ['Node 1', 'Node 2', 'Node 3'] }] },
        { say: 'Fault tolerance has to come from somewhere else: a replicated coordinator.', show: ['crashed after the votes'], para: 1,
          fx: [{ pulse: 'crashed after the votes', tone: 'bad' }] },
      ],
      scene: { view: 'blocking', note: 'One crashed coordinator, three blocked participants.' },
    },
    { // 7 — RECAP
      chapter: 'recap', short: 'Recap',
      title: 'Atomic across nodes — at a cost',
      body: [
        `Two-phase commit buys genuine cross-node atomicity: <b>prepare</b> gathers a unanimous promise, then <b>commit</b> (or <b>abort</b>) applies one decision everywhere. Every node ends in the same state.`,
        `But the coordinator is a single point of failure that can block participants, and the whole thing stalls if any node is slow. That blocking flaw is exactly why fault-tolerant <span class="term">consensus</span> protocols like Raft and Paxos exist — the subject of later lessons.`,
      ],
      callout: { kind: 'insight', text: 'Prepare → Commit gives all-or-nothing across machines, but a crashed coordinator can block. Consensus protocols replace the single coordinator with a fault-tolerant majority.' },
      aside: [
        { kind: 'practice', text: `The fix is to replace the single coordinator with a replicated one: Google's <b>Spanner</b> runs 2PC <em>across</em> Paxos groups, so the "coordinator" is itself a fault-tolerant majority and a crash no longer blocks.` },
        { kind: 'gotcha', text: `3PC (the next lesson) removes the blocking under crashes but <em>not</em> under partitions, and costs an extra round trip — which is why modern systems jump straight to consensus rather than adopting 3PC.` },
      ],
      metrics: { nodes2: 3, votes: 3, latency: 41, availability: 100 },
      beats: [
        { say: 'Prepare: the coordinator collects a unanimous YES, each one a durable promise.', show: ['Node 1', 'Node 2', 'Node 3', 'Coordinator', 'prepare: unanimous'], para: 0,
          fx: [{ fly: ['Node 1', 'Coordinator'], kind: 'flush', label: 'YES' }, { fly: ['Node 2', 'Coordinator'], kind: 'flush' }, { fly: ['Node 3', 'Coordinator'], kind: 'flush' }] },
        { say: 'Commit: one decision, sent to and applied by every node.', show: ['Coordinator', 'Node 1', 'Node 2', 'Node 3', 'commit: one global'], para: 0,
          fx: [{ fly: ['Coordinator', 'Node 1'], kind: 'write', label: 'COMMIT' }, { fly: ['Coordinator', 'Node 2'], kind: 'write' }, { fly: ['Coordinator', 'Node 3'], kind: 'write' }] },
        { say: 'Every node ends in the same state: atomic across machines.', show: ['Node 1', 'Node 2', 'Node 3', 'atomic across'], para: 0,
          fx: [{ pulse: ['Node 1', 'Node 2', 'Node 3'], tone: 'good' }] },
        { say: 'But the coordinator is a single point of failure: if it dies between phases, everyone blocks.', show: ['Coordinator', 'single point of failure'], para: 1,
          fx: [{ crash: 'Coordinator' }, { pulse: 'single point of failure', tone: 'bad' }] },
        { say: 'Consensus protocols like Raft and Paxos replace that one coordinator with a fault-tolerant majority.', show: [], para: 1 },
      ],
      scene: { view: 'recap', note: 'Prepare then commit = cross-node atomicity; the coordinator remains the weak point.' },
    },
  ],
};
