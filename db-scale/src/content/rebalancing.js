/* content/rebalancing.js — the "Rebalancing" lesson, as DATA. Same shape as the
   other db-scale lessons: each step is { chapter, short, title, body[], callout,
   changes?, metrics, scene }. `scene` is a view-snapshot consumed by
   db/rebalancing-scene.js. */

export const rebalancingLesson = {
  id: 'rebalancing',
  title: 'Rebalancing',
  group: 'Distributed Systems',
  summary: 'How a cluster keeps load even as it grows, shrinks, or skews — by moving as little data as possible between nodes instead of reshuffling everything.',
  minutes: 8,
  level: 'intermediate',
  metrics: ['nodes2', 'keyspace', 'skew', 'availability'],
  legend: ['read', 'write'],
  goals: [
    { text: 'Why clusters drift out of balance', step: 0 },
    { text: 'The goal: minimal data movement', step: 1 },
    { text: 'Many fixed partitions make moves cheap', step: 2 },
    { text: 'Split and merge partitions as data grows', step: 3 },
    { text: 'Why rebalancing is throttled, not instant', step: 4 },
  ],

  check: {
    q: `A store uses 256 fixed partitions spread over 4 nodes. A 5th node joins. What moves?`,
    answer: 3,
    options: [
      { text: `About three-quarters of the keys, since the node count changed`, why: `That is the hash-mod-N failure. With a fixed partition layer, keys never re-hash when nodes change.` },
      { text: `Nothing until partitions grow past their split threshold`, why: `Splitting on size is dynamic partitioning. Fixed partitioning rebalances by reassigning existing partitions straight away.` },
      { text: `A slice of every partition, so the new node gets a bit of each`, why: `Rebalancing moves whole partitions; no partition is cut up and no key changes which partition it lives in.` },
      { text: `About 51 whole partitions, roughly a fifth of the data`, why: `Right. Keys stay in their partitions; the cluster hands whole partitions to the newcomer until each node holds about 256/5, moving only ~1/N of the data.` },
    ],
  },

  steps: [
    { // 0 — PROBLEM
      chapter: 'problem', short: 'Drift',
      title: 'Clusters do not stay balanced',
      body: [
        `A cluster starts with data spread evenly across its nodes. Then reality intrudes: you <b>add a node</b> to handle growth, a node <b>crashes</b> and its share must go somewhere, or one partition quietly grows <span class="term">hot</span> while others stay cold.`,
        `Any of these leaves the load <span class="term">skewed</span> — a few nodes sweat while the rest idle. The whole point of a distributed store was to share the work, and skew quietly throws that away.`,
      ],
      callout: { kind: 'warn', text: 'Adding a node, losing a node, or uneven key popularity all tilt the cluster. Left alone, a skewed cluster wastes most of its capacity.' },
      aside: [
        { kind: 'practice', text: `Managed stores watch for exactly this: DynamoDB's <b>adaptive capacity</b> and automatic <span class="term">split-for-heat</span> detect a skewed partition and redistribute it, instead of letting one node run hot while sibling partitions idle.` },
        { kind: 'gotcha', text: `Skew isn't always about node count — it's often a bad <b>partition key</b>. A key like <code>status</code> with three values, or a date that funnels all of today's writes to one partition, produces permanent skew no rebalance can cure without reshaping the key.` },
      ],
      metrics: { nodes2: 3, keyspace: 0, skew: 48, availability: 100 },
      scene: { view: 'drift', note: 'Three nodes, wildly uneven stacks — the load has drifted out of balance.' },
    },
    { // 1 — PROBLEM (naive fix is worse)
      chapter: 'problem', short: 'mod N',
      title: 'The naive fix reshuffles everything',
      body: [
        `The obvious scheme is <code>node = hash(key) mod N</code>. It spreads keys evenly — until <b>N changes</b>. Go from 3 nodes to 4 and the modulus changes for <em>almost every key</em>, so nearly the entire dataset has to move at once.`,
        `That is a storm of network traffic and disk writes for what should have been a small change. Balancing by re-hashing the world is a cure worse than the disease.`,
      ],
      callout: { kind: 'warn', text: 'With hash-mod-N, changing N remaps almost all keys — adding one node can move ~100% of the data. Rebalancing must not depend on N this way.' },
      aside: [
        { kind: 'practice', text: `Concretely, going 3→4 nodes keeps only keys where <code>hash % 3 == hash % 4</code> — a small fraction — so roughly three-quarters of the dataset migrates at once. This is the exact failure consistent hashing and fixed partitions were invented to avoid.` },
        { kind: 'gotcha', text: `Mod-N is fine where N never changes: Kafka uses <code>hash % numPartitions</code>, but partition count is pinned at topic creation. Increasing it later reshuffles key→partition mapping and breaks the per-key ordering guarantee.` },
      ],
      changes: ['+ 1 node joins (N: 3 → 4)', '~ modulus changes for nearly every key', '− ~100% of keys must move'],
      metrics: { nodes2: 4, keyspace: 92, skew: 40, availability: 100 },
      scene: { view: 'naive', note: 'One node joins, and mod-N forces almost the whole keyspace to migrate.' },
    },
    { // 2 — SOLUTION
      chapter: 'solution', short: 'Minimal move',
      title: 'Move only what you must',
      body: [
        `Good rebalancing has one rule: <b>restore balance by moving the least data possible</b>. When a node joins a cluster of N, each existing node should give up only about <code>1/(N+1)</code> of its keys — just enough to fill the newcomer.`,
        `The trick is a layer of <span class="term">partitions</span> between keys and nodes. Keys map to a fixed partition; partitions map to nodes. Rebalancing then <em>reassigns whole partitions</em> without touching which key lives in which partition.`,
      ],
      callout: { kind: 'insight', text: 'Put a stable partition layer between keys and nodes. To rebalance you reassign partitions, not keys — so adding a node moves only ~1/N of the data.' },
      aside: [
        { kind: 'practice', text: `This indirection is everywhere: Elasticsearch maps a document to a shard, then shards to nodes; Kafka maps keys to partitions, then partitions to brokers. Moving a shard or partition never re-hashes the keys inside it.` },
        { kind: 'gotcha', text: `The partition layer only decouples <em>placement</em> — it doesn't let a single over-full partition shrink. If one partition grows huge, you still need split/merge (next step); reassignment alone just moves the bloated partition to a different node.` },
      ],
      changes: ['+ partition layer: key → partition → node', '~ reassign partitions, never remap keys', '− only ~1/N of data moves'],
      metrics: { nodes2: 4, keyspace: 25, skew: 8, availability: 100 },
      scene: { view: 'minimal', note: 'A new node pulls one partition from each peer — about a quarter of the data, no more.' },
    },
    { // 3 — HOW IT WORKS
      chapter: 'technique', short: 'Fixed vs dynamic',
      title: 'Fixed partitions, or split on growth',
      body: [
        `Two schemes dominate. <b>Fixed partitioning</b> carves the keyspace into many more partitions than nodes — say 256 partitions on 4 nodes. Each node holds a bundle of partitions; to rebalance you just hand a few whole partitions to the new node.`,
        `<b>Dynamic partitioning</b> instead <span class="term">splits</span> a partition in two once it grows past a size threshold, and <span class="term">merges</span> small ones — so the number of partitions tracks the data volume. Either way, consistent-hashing with virtual nodes achieves the same minimal-movement effect.`,
      ],
      callout: { kind: 'tip', text: 'Fixed: many small partitions, reassign in bundles. Dynamic: split/merge partitions by size. Both move whole partitions, keeping data movement proportional to the change.' },
      aside: [
        { kind: 'practice', text: `<b>Riak</b> and <b>Elasticsearch</b> are fixed-partition: you choose shard count at creation and it never changes. <b>HBase</b> and <b>MongoDB</b> are dynamic — they split a region/chunk once it crosses a size threshold and the balancer spreads the pieces.` },
        { kind: 'gotcha', text: `Fixed partitioning's catch is picking the count up front: too few and you can't spread across future nodes; too many and each partition carries per-partition overhead. Elasticsearch's long-standing advice is to keep shards in the tens-of-GB range, not tiny.` },
      ],
      metrics: { nodes2: 4, keyspace: 25, skew: 6, availability: 100 },
      scene: { view: 'schemes', note: 'Many fixed partitions reassigned in bundles — or split and merged as data grows.' },
    },
    { // 4 — TRADE-OFF
      chapter: 'tradeoff', short: 'Throttle it',
      title: 'Rebalancing competes with live traffic',
      body: [
        `Moving partitions is not free: it floods the network and hammers disks on both the source and destination nodes — <em>at the same time those nodes are serving real queries</em>. Rebalance too aggressively and you can tip a busy cluster into overload.`,
        `So production systems rebalance <b>gradually and throttled</b>, a few partitions at a time, and many keep a <span class="term">human in the loop</span> to approve big moves. Fully automatic rebalancing can cascade: a move adds load, which trips a failure detector, which triggers another move.`,
      ],
      callout: { kind: 'warn', text: 'Rebalancing steals network and I/O from live traffic. Throttle it and often gate it on a human — automatic rebalancing under load can cascade into more rebalancing.' },
      aside: [
        { kind: 'practice', text: `Real systems expose throttles for exactly this: Elasticsearch caps recovery with <code>cluster.routing.allocation.node_concurrent_recoveries</code> and <code>indices.recovery.max_bytes_per_sec</code>, and Cassandra bounds rebuilds with <code>nodetool setstreamthroughput</code>.` },
        { kind: 'gotcha', text: `Fully automatic rebalancing plus an aggressive failure detector is a known footgun: a slow node gets marked dead, its data is streamed elsewhere, the extra load slows <em>more</em> nodes, and the cluster rebalances itself into a meltdown — which is why big moves often stay human-gated.` },
      ],
      changes: ['+ throttle: a few partitions at a time', '+ optional human approval for large moves', '~ data stays available throughout'],
      metrics: { nodes2: 4, keyspace: 25, skew: 5, availability: 99 },
      scene: { view: 'throttle', note: 'Partitions trickle across while queries keep flowing — movement paced against live load.' },
    },
    { // 5 — RECAP
      chapter: 'recap', short: 'Recap',
      title: 'Even load, minimal movement, no downtime',
      body: [
        `Rebalancing keeps a cluster's work evenly shared as it grows, shrinks, and skews. The winning idea is indirection: a stable partition layer lets you move <em>whole partitions</em> instead of re-hashing every key, so a change touches only ~1/N of the data.`,
        `Do it gradually, keep serving traffic throughout, and — for the big moves — let a human say go. Even load, minimal movement, and no downtime: that is a cluster that scales without flinching.`,
      ],
      callout: { kind: 'insight', text: 'Partitions decouple keys from nodes, so rebalancing moves ~1/N of the data, gradually and online. Even load without a full reshuffle is the whole game.' },
      aside: [
        { kind: 'practice', text: `The same minimal-movement goal underlies both main schemes you'll meet in the wild: consistent hashing with virtual nodes (Cassandra, Dynamo) and fixed partition bundles (Riak, Elasticsearch) — different mechanics, identical ~1/N promise.` },
        { kind: 'gotcha', text: `"Online" rebalancing still shifts which node owns a key mid-flight, so clients need a routing layer that tolerates a key having temporarily moved — stale routing caches produce a burst of misdirected requests right after a rebalance.` },
      ],
      metrics: { nodes2: 4, keyspace: 25, skew: 5, availability: 100 },
      scene: { view: 'recap', note: 'Balanced stacks across every node — achieved by moving as little as possible.' },
    },
  ],
};
