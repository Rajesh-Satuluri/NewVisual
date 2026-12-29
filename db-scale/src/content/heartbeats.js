/* content/heartbeats.js — "Heartbeats", as DATA. Same shape as content/dbms.js:
   each step is { chapter, short, title, body[], callout, changes?, metrics,
   scene }. `scene` is a view-snapshot consumed by db/heartbeats-scene.js. */

export const heartbeatsLesson = {
  id: 'heartbeats',
  title: 'Heartbeats',
  group: 'Distributed Systems',
  summary: 'The simplest thing a node can say is “I’m still here.” Periodic heartbeats turn liveness into a signal a failure detector can watch — and the way you send them decides whether your cluster scales or drowns in pings.',
  minutes: 8,
  level: 'intermediate',
  metrics: ['nodes2', 'rtt', 'suspected', 'messages'],
  legend: ['read', 'write'],
  goals: [
    { text: 'A heartbeat + a timeout is the basic liveness signal', step: 0 },
    { text: 'The interval knob trades detection speed against traffic', step: 1 },
    { text: 'All-to-all heartbeating is O(N²) and will not scale', step: 2 },
    { text: 'Gossip / SWIM spreads liveness in O(N) messages', step: 3 },
    { text: 'Indirect probes kill false positives from lost packets', step: 4 },
  ],

  check: {
    q: `In a SWIM-style cluster, node A’s direct ping to node C times out once. What does A do before declaring C failed?`,
    answer: 2,
    options: [
      { text: `Nothing: it marks C dead at once and gossips the news`, why: `One missed beat is weak evidence: packets drop and GC pauses happen. Declaring death on it alone causes needless evictions.` },
      { text: `It asks every node in the cluster to ping C, to be certain`, why: `Asking everyone brings back O(N²) traffic, and even that would not be certain. SWIM asks only a few peers.` },
      { text: `It asks a few random peers to ping C on its behalf`, why: `Right. That is the indirect probe (ping-req): if any peer reaches C, C is alive and A just lost a packet, so no eviction happens.` },
      { text: `It re-pings C itself several times, since only its own view counts`, why: `Retrying over the same path cannot tell a bad A–C link from a dead C. The point of SWIM is a second opinion from other peers.` },
    ],
  },

  steps: [
    { // 0 — SOLUTION
      chapter: 'solution', short: 'I’m alive',
      title: 'A beat, and a timer that watches it',
      body: [
        `A node can’t announce its own death — a dead node sends nothing. So we flip it around: every healthy node sends a small <span class="term">heartbeat</span> (“I’m alive”) on a fixed interval, and a monitor keeps a timer that it <b>resets</b> on every beat.`,
        `As long as beats keep arriving, the timer never fires. Go <em>silent</em> for longer than the timeout and the monitor stops trusting you — you’re marked <span class="term">suspect</span>. Liveness has become something you can measure.`,
      ],
      callout: { kind: 'insight', text: 'A heartbeat proves life only by its presence. Absence is the signal: no beat within the timeout → suspicion.' },
      aside: [
        { kind: 'practice', text: `This maps directly to real config pairs: <b>Raft</b> leaders send an empty <code>AppendEntries</code> as a heartbeat (<b>etcd</b> every 100&nbsp;ms), and <b>ZooKeeper</b> clients ping within their session; miss enough and the session expires. The beat is the liveness proof, the timeout is the verdict.` },
        { kind: 'gotcha', text: `A heartbeat usually travels a <em>different</em> path than real work, so it can keep arriving while the data path is dead — the control plane says "alive" while the storage layer is wedged. That false-green is the gray-failure trap; health checks that exercise the real path catch it, bare pings don't.` },
      ],
      metrics: { nodes2: 2, rtt: 5, suspected: 0, messages: 1 },
      scene: { view: 'ping', note: 'One beat per interval resets the monitor’s timer; silence past the timeout raises suspicion.' },
    },
    { // 1 — TRADEOFF
      chapter: 'tradeoff', short: 'Interval',
      title: 'How often should it beat?',
      body: [
        `The interval (and the timeout built on it) is a dial. <b>Frequent</b> beats with a short timeout notice a death almost immediately — but every node, every interval, forever, is extra traffic.`,
        `<b>Sparse</b> beats with a long timeout barely cost anything, but a crashed node can sit undetected for seconds. Worse, a short timeout risks calling a merely-slow node dead. There is no free setting — only the one that fits your latency budget.`,
      ],
      callout: { kind: 'tip', text: 'Timeout ≈ how long you’ll tolerate a dead node going unnoticed. Shorter detects faster but flaps more; longer is calm but slow.' },
      aside: [
        { kind: 'practice', text: `Common rule of thumb: set the timeout to several missed intervals, not one. <b>etcd</b> defaults to a 100&nbsp;ms heartbeat and 1000&nbsp;ms election timeout — ten beats — so a single lost packet or a brief GC blip never triggers an election on its own.` },
        { kind: 'gotcha', text: `The right interval depends on where the nodes sit: etcd's docs warn that cross-datacenter deployments need a <em>longer</em> election timeout because RTT is higher, and that a too-tight timeout on a WAN causes constant leader churn. Tune it to your network's real p99, not a textbook default.` },
      ],
      changes: ['~ shorter timeout → faster detection', '~ longer interval → less traffic', '− too short → false alarms'],
      metrics: { nodes2: 2, rtt: 5, suspected: 0, messages: 10 },
      scene: { view: 'interval', note: 'Frequent beats detect failure fast but flood the network; sparse beats are cheap but slow.' },
    },
    { // 2 — PROBLEM
      chapter: 'problem', short: 'All-to-all',
      title: 'Everyone pinging everyone',
      body: [
        `The obvious design — have every node heartbeat every other node — quietly explodes. With N nodes that’s <b>N × (N−1)</b> messages per round: 5 nodes send 20, 100 nodes send 9,900, and it grows with the <span class="term">square</span> of the cluster.`,
        `Double the cluster and you quadruple the chatter. A big enough cluster spends its network budget just telling itself it’s alive.`,
      ],
      callout: { kind: 'warn', text: 'All-to-all heartbeating is O(N²). It’s fine for a handful of nodes and a disaster for a hundred.' },
      aside: [
        { kind: 'practice', text: `This is why a central coordinator doesn't scale either: pointing every node at one <b>ZooKeeper</b>/<b>etcd</b> ensemble makes it the bottleneck and the single point of failure, so quorum services are usually kept to 3–5 members and large clusters push membership to gossip instead.` },
        { kind: 'gotcha', text: `The square shows up fast: 100 nodes already send 9,900 messages per round, and 1,000 nodes send ~999,000. At that size a non-trivial slice of the cluster's network budget goes to nodes merely telling each other they're alive — detection work crowding out real work.` },
      ],
      metrics: { nodes2: 5, rtt: 8, suspected: 0, messages: 20 },
      scene: { view: 'alltoall', note: 'Every node pings every other: N×(N−1) messages — O(N²), it does not scale.' },
    },
    { // 3 — SOLUTION
      chapter: 'solution', short: 'Gossip',
      title: 'Gossip: ping a few, tell a few',
      body: [
        `Scalable detectors (SWIM, gossip protocols) drop the mesh. Each node pings only a <b>few random peers</b> per round and piggybacks what it has heard about everyone else. Membership and liveness spread <span class="term">epidemically</span> — like rumour — reaching the whole cluster in a logarithmic number of rounds.`,
        `The cost per node is now <b>constant</b>, so total traffic is O(N), not O(N²). The same information propagates; nobody has to talk to everybody.`,
      ],
      callout: { kind: 'insight', text: 'Gossip trades instant, direct knowledge for cheap, eventually-complete knowledge — and that trade is what lets membership scale.' },
      aside: [
        { kind: 'practice', text: `SWIM (Das, Gupta & Motivala, 2002) is the protocol behind <b>HashiCorp Serf/Consul</b> (the <b>memberlist</b> library) and <b>Cassandra</b>'s gossip. Each node gossips to a small fixed fan-out per round, so per-node cost stays constant and total traffic grows as O(N), not O(N²).` },
        { kind: 'gotcha', text: `Gossip is eventually consistent, so its membership view <em>lags</em> reality by a few rounds — fine for failure detection, dangerous for anything needing a single agreed answer. That's why clusters run gossip for liveness but a separate quorum service (Raft/Paxos) for leader election and config.` },
      ],
      changes: ['+ ping a few random peers', '+ piggyback membership updates', '~ O(N²) → O(N) messages'],
      metrics: { nodes2: 5, rtt: 8, suspected: 0, messages: 5 },
      scene: { view: 'gossip', note: 'Each node pings a few random peers and gossips what it knows — O(N) and scalable.' },
    },
    { // 4 — TECHNIQUE
      chapter: 'technique', short: 'Indirect',
      title: 'Ask a friend before you bury it',
      body: [
        `A single missed beat is weak evidence — packets drop, GC pauses happen. Before declaring a silent node dead, SWIM uses an <span class="term">indirect probe</span>: node A asks a few other peers to ping the silent node C on its behalf.`,
        `If <em>any</em> of them reaches C, then C is alive and A simply lost a packet — no eviction, no flapping. Only when the direct ping <b>and</b> the indirect probes all fail does C get marked as failed.`,
      ],
      callout: { kind: 'tip', text: 'One lost heartbeat is a maybe, not a death. Indirect probes turn a shaky single data point into a cluster-wide second opinion.' },
      aside: [
        { kind: 'practice', text: `This is SWIM's <code>ping-req</code>: when A's direct ping to C times out, A asks <b>k</b> random peers (k≈3 in memberlist) to ping C on its behalf. Any single success clears the suspicion, which sharply cuts false positives from one-off packet loss.` },
        { kind: 'gotcha', text: `Indirect probing still doesn't make the verdict certain — it reduces false positives, not eliminates them. SWIM pairs it with a <em>suspicion</em> sub-protocol: a node is marked <code>suspect</code> and gossiped first, giving it a window to refute before it's declared <code>dead</code>.` },
      ],
      changes: ['+ A can’t reach C → ask B to probe C', '+ any success → C is alive', '− fewer false positives'],
      metrics: { nodes2: 5, rtt: 12, suspected: 0, messages: 7 },
      scene: { view: 'indirect', note: 'A can’t reach C, so it asks B to probe C — a reply means a lost packet, not a death.' },
    },
    { // 5 — RECAP
      chapter: 'recap', short: 'Recap',
      title: 'Liveness, cheaply and honestly',
      body: [
        `Heartbeats turn “is it alive?” into a signal a <span class="term">failure detector</span> can act on: beat on an interval, suspect on silence past a timeout.`,
        `Tune the interval to your tolerance for undetected death; use <b>gossip</b> so the traffic stays O(N) as the cluster grows; and use <b>indirect probes</b> so a lost packet never gets a healthy node evicted. Detection that is fast, scalable, and not trigger-happy.`,
      ],
      callout: { kind: 'insight', text: 'Beat · time out · gossip · probe indirectly. The four moves that make liveness both scalable and trustworthy.' },
      aside: [
        { kind: 'practice', text: `All four ship together in real stacks: <b>Consul</b> and <b>Serf</b> run SWIM (gossip + indirect probes) for membership, while reserving a <b>Raft</b> quorum for the decisions that need one answer. Liveness detection and consensus are deliberately separate layers.` },
        { kind: 'gotcha', text: `Heartbeats detect <em>liveness</em>, never <em>correctness</em> — a node that beats perfectly can still be returning wrong answers (a Byzantine or gray failure). Heartbeating tells you a node is reachable, not that it's healthy; catching bad answers needs checksums and voting, not pings.` },
      ],
      metrics: { nodes2: 5, rtt: 10, suspected: 0, messages: 5 },
      scene: { view: 'recap', note: 'Interval + gossip + indirect probes = fast, scalable, false-alarm-resistant detection.' },
    },
  ],
};
