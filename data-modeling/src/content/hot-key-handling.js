/* content/hot-key-handling.js — "Hot Keys & Write Sharding", the classic
   distributed-data failure, as DATA. Its scene lives on the NoSQL canvas:
   partition buckets where one bin goes hot while the others sit idle, then a
   single logical key fanned across N physical shards to spread the load. */

export const hotKeyHandlingLesson = {
  id: 'hot-key-handling',
  title: 'Hot Keys & Write Sharding',
  group: 'NoSQL & Access-Pattern Modeling',
  summary: 'A distributed store only scales when load spreads evenly across partitions; when one partition key draws a disproportionate share of traffic it becomes a hot partition that bottlenecks the whole cluster. Write sharding salts the key across N physical partitions to flatten the skew — at the cost of a scatter-gather read.',
  minutes: 8,
  level: 'advanced',
  metrics: ['skew', 'partitions', 'throughput', 'requests'],
  legend: [],
  goals: [
    { text: 'Capacity scales only when traffic spreads evenly across every partition', step: 0 },
    { text: 'One over-popular key makes a hot partition while the rest sit idle', step: 1 },
    { text: 'Celebrity keys, monotonic keys and low-cardinality flags all cause skew', step: 2 },
    { text: 'Write sharding salts one logical key across N physical partitions', step: 3 },
    { text: 'The cost: reads now scatter-gather across every shard of the key', step: 4 },
    { text: 'Pick high-cardinality, non-monotonic keys; salt or hash the rest', step: 5 },
  ],

  check: {
    q: `You salt a hot key <code>PROD#A1</code> into <code>PROD#A1#0</code> … <code>#9</code>. The app must still fetch individual items by <code>itemId</code>. How should each write choose its suffix?`,
    answer: 1,
    options: [
      { text: `At random, so writes spread as evenly as possible.`, why: `Random spreads writes best, but a later read of one item can’t tell which shard holds it, so it must query all ten.` },
      { text: `<code>hash(itemId) % 10</code>, so the shard can be recomputed at read time.`, why: `Right. A deterministic suffix still spreads writes, and a read by id goes straight to its one shard. Only reads of the whole logical key scatter-gather.` },
      { text: `Round-robin across the shards, tracked by a counter in the app.`, why: `Round-robin spreads writes, but as with random, an item’s shard depends on arrival order, so its id doesn’t tell you where it is.` },
      { text: `Put the suffix in the sort key and keep <code>PROD#A1</code> as the partition key.`, why: `Shards that share a partition key share a partition, so this spreads nothing at all.` },
    ],
  },

  steps: [
    { // 0 SETUP
      chapter: 'setup', short: 'Even spread is the goal',
      title: 'Capacity lives in even distribution',
      body: [
        `A distributed store earns its scale by splitting data across many <span class="term">partitions</span>, each on its own node with its own slice of throughput. The access pattern is <code>write(key)</code> and <code>read(key)</code>, routed by a <b>hash of the partition key</b> to one partition. When the keys are varied, the hash scatters writes evenly, and the cluster's total capacity is the <em>sum</em> of every partition's capacity.`,
        `This is the whole premise: ten partitions at 1,000 writes/sec each give you 10,000 writes/sec — but <b>only if every partition carries roughly the same load</b>. The partition key is not just an address; it is the <b>unit of load balancing</b>, and a healthy key choice keeps the bars level.`,
      ],
      callout: { kind: 'insight', text: 'The partition key is the unit of load balancing. Capacity is the sum of partitions only when load is spread evenly across them.' },
      aside: [
        { kind: 'practice', text: `DynamoDB sizes capacity per partition: roughly <b>3,000</b> read units and <b>1,000</b> write units each, and the table's throughput is their sum — but only if the partition key spreads requests across them. Cassandra's token ring does the same with <code>hash(partition key)</code>.` },
        { kind: 'gotcha', text: `"Add more nodes" doesn't help a skewed key. Capacity is the <em>sum</em> of partitions only when load is even; with one hot key, nine of ten nodes sit idle and the extra hardware buys nothing.` },
      ],
      metrics: { skew: 1.0, partitions: 4, throughput: 4000, requests: 4000 },
      scene: { view: 'even', note: 'Four partitions carrying roughly equal load — the cluster\'s capacity is the sum of all four.' },
    },
    { // 1 PROBLEM (hot partition)
      chapter: 'problem', short: 'One key goes hot',
      title: 'One key goes hot, the rest go idle',
      body: [
        `Now the traffic <b>skews</b>. A single partition key — say <code>celebrity#1</code> or the flag <code>status=active</code> — starts drawing a disproportionate share of every request. Because the hash sends that one key to <b>one partition</b>, every request for it piles onto a single node. That node saturates, throttles, and starts rejecting writes while <em>its neighbours sit nearly idle</em>.`,
        `This is the <span class="term">hot partition</span> (or <b>hot key</b>) failure. The cluster might be provisioned for 10,000 writes/sec, but the hot partition caps at its own ~1,000 — so the effective ceiling collapses to one node's worth. You have ten machines and the throughput of one. Capacity is wasted because load is <b>skewed onto a single partition</b>.`,
      ],
      callout: { kind: 'warn', text: 'A hot partition caps the whole cluster at one node\'s throughput. The idle partitions cannot help — the hash sends every hot-key request to the same place.' },
      aside: [
        { kind: 'practice', text: `This is DynamoDB's classic <span class="term">hot partition</span> throttle: one partition key — a celebrity, <code>status=active</code> — exceeds its ~3,000-RCU slice and requests get a <code>ProvisionedThroughputExceededException</code> while the table as a whole is far under its limit.` },
        { kind: 'gotcha', text: `Adaptive capacity and on-demand mode soften this but don't erase it — a single key genuinely hotter than one partition can serve is still capped, because one key still hashes to one partition. The ceiling is physical, not a provisioning setting.` },
      ],
      changes: ['! all celebrity#1 traffic lands on one partition', '~ that node saturates while others stay idle'],
      metrics: { skew: 8.0, partitions: 4, throughput: 1200, requests: 4000 },
      scene: { view: 'hotspot', note: 'One partition saturated with the celebrity key while the other three sit idle — the cluster is capped at one node.' },
    },
    { // 2 PROBLEM (causes)
      chapter: 'problem', short: 'What makes a key hot',
      title: 'Three ways a key turns hot',
      body: [
        `Hot keys are not random — they come from predictable key-design mistakes. <b>Celebrity / popularity skew</b>: a value that is genuinely more popular than the rest (a trending product, a viral user, one huge tenant) concentrates reads and writes on its partition. <b>Low cardinality</b>: a key like <code>status</code> or <code>country=US</code> has only a handful of distinct values, so only a handful of partitions ever get used — most of the keyspace is dead.`,
        `<b>Monotonic / sequential keys</b> are the subtlest. In a <b>range-partitioned</b> store (HBase, Bigtable, Spanner, range-sharded SQL) an auto-increment id or <code>timestamp</code> key always sorts to the <em>end</em>, so every new write targets the <b>newest partition</b> while older ones go cold — the write frontier is a single hot partition that moves over time. A <b>hash-partitioned</b> store (DynamoDB, Cassandra) scatters consecutive ids across partitions, but hits the same wall when many writes share one coarse key such as <em>today's date</em>. All three share one root cause: the key does not <b>spread</b> traffic.`,
      ],
      callout: { kind: 'tip', text: 'Monotonic keys are the trap in range-partitioned stores: a sequential id or raw timestamp always writes to the newest partition, so the hot spot follows the write frontier. In hash-partitioned stores the same trap is a coarse time key like today\'s date.' },
      aside: [
        { kind: 'practice', text: `All three are key-design smells: a celebrity value (one viral user), a low-cardinality key (<code>country=US</code> uses a handful of partitions), and a monotonic key (an auto-increment id or raw <code>timestamp</code> that, in a range-partitioned store like HBase or Bigtable, always sorts to the newest partition). Hash-partitioned DynamoDB and Cassandra suffer the first two directly, and the third only when many writes share one coarse time key such as <code>date=2024-06-01</code>.` },
        { kind: 'gotcha', text: `The monotonic case is the sneaky one — in a range-partitioned store a <code>timestamp</code> or sequence row key keeps the hot spot <em>moving</em> to whatever partition is newest, so it looks fine in a short test and only melts down under sustained write load.` },
      ],
      changes: ['! celebrity value → popularity skew', '! low-cardinality flag → few partitions used', '! monotonic key → writes chase the newest range partition'],
      metrics: { skew: 8.0, partitions: 4, throughput: 1200, requests: 4000 },
      scene: { view: 'causes', note: 'The three classic causes of a hot key: a celebrity value, a low-cardinality flag and a monotonic/sequential partition key.' },
    },
    { // 3 TECHNIQUE (write sharding)
      chapter: 'technique', short: 'Salt the key',
      title: 'Write sharding splits one key into N',
      body: [
        `The fix is <span class="term">write sharding</span>, also called key salting: take the one logical key and append a <b>shard suffix</b> so it becomes N physical keys. <code>PROD#A1</code> becomes <code>PROD#A1#0</code>, <code>PROD#A1#1</code> … <code>PROD#A1#N</code>. Each write picks a suffix (round-robin, random, or <code>hash(itemId) % N</code>), so the hash now scatters what used to be one hot key across <b>N different partitions</b>.`,
        `The skew flattens: with N shards the hot key's load is divided by N, and each physical partition carries its fair share again. For a monotonic key in a range-partitioned store the same idea appears as <b>hashing or reversing</b> the key — a reversed sequential id (<code>1234 → 4321</code>, <code>1235 → 5321</code>) no longer clusters at the write frontier. You have deliberately traded one tidy key for N spread ones.`,
      ],
      callout: { kind: 'insight', text: 'Salting divides a hot key\'s load by N: PROD#A1#0..N-1 hash to N partitions, so one celebrity key now rides N nodes instead of one.' },
      aside: [
        { kind: 'practice', text: `Write sharding salts the key: <code>PROD#A1</code> becomes <code>PROD#A1#0 … PROD#A1#N-1</code>, each write choosing a suffix by <code>hash(itemId) % N</code>. DynamoDB's own guidance calls this write sharding; the hot key's load is now divided across N partitions.` },
        { kind: 'gotcha', text: `A <em>random</em> suffix spreads writes best but makes a later read of one specific item impossible without knowing its shard. Use a deterministic <code>hash(itemId) % N</code> when you must still fetch items by id; random only when you always read the whole set.` },
      ],
      changes: ['+ append shard suffix: PROD#A1#0 .. PROD#A1#N', '~ write picks suffix via hash(itemId) % N', '+ skew divided by N across N partitions'],
      metrics: { skew: 1.5, partitions: 4, throughput: 3800, requests: 4000 },
      scene: { view: 'shard', note: 'One logical key PROD#A1 salted into N shards that fan out across every partition — the load is divided by N.' },
    },
    { // 4 TRADEOFF (read fan-out)
      chapter: 'tradeoff', short: 'Reads fan out',
      title: 'The price: reads now scatter-gather',
      body: [
        `Sharding is not free. The write spread you gained comes straight out of the <b>read</b> path. To read everything under the logical key <code>PROD#A1</code>, the app can no longer do one lookup — it must query <b>all N shards</b> (<code>PROD#A1#0 … #N-1</code>) and <b>merge</b> the results. One O(1) read became N reads plus a gather, the <span class="term">scatter-gather</span> pattern.`,
        `So N is a tuning dial, not a free win: too small and the key is still warm; too large and every read fans out across more partitions than it needs to. Shard only the keys that are actually hot, size N to the hottest key's load, and remember that <b>single-item reads by id are unaffected</b> — only reads of the <em>whole</em> logical key pay the fan-out tax.`,
      ],
      callout: { kind: 'warn', text: 'Spreading writes scatters reads: reading the whole key means querying all N shards and merging. Shard only the hot keys, and size N deliberately.' },
      aside: [
        { kind: 'practice', text: `Reading the whole logical key now means N queries — <code>PROD#A1#0 … #N-1</code> — merged in the app: the <span class="term">scatter-gather</span>. For a monotonic key in a range-partitioned store the cheaper alternative is to <b>hash or reverse</b> the key instead, which spreads writes without an N-way read.` },
        { kind: 'tryit', text: `Size N to the hottest key, not the table: pick the smallest N where one shard's share of peak load fits under a single partition's ~1,000 write units. Larger N only inflates every scatter-gather read.` },
      ],
      changes: ['! read the logical key → query all N shards + merge', '~ N is a tradeoff: write spread vs read fan-out'],
      metrics: { skew: 1.5, partitions: 4, throughput: 3800, requests: 4000 },
      scene: { view: 'readfanout', note: 'Reading the whole logical key now fans out across every shard and gathers the results — the cost of write sharding.' },
    },
    { // 5 RECAP
      chapter: 'recap', short: 'Spread the load',
      title: 'Choose keys that spread by design',
      body: [
        `Hot partitions are a key-design problem, not a capacity problem — adding nodes never helps when the hash sends everything to one. Start by choosing a <b>high-cardinality, non-monotonic</b> partition key so traffic spreads naturally; never partition on a boolean flag, a low-cardinality enum, a raw sequential id or timestamp in a range-partitioned store, or a coarse time bucket like today's date.`,
        `When a key is unavoidably hot, apply <span class="term">write sharding</span>: salt it into N shards to divide the load, hash or reverse monotonic keys so writes stop chasing the newest partition, and accept the scatter-gather on reads of the whole key. The goal never changes — keep every partition's bar level so the cluster's capacity is the sum of its nodes, not the ceiling of one.`,
      ],
      callout: { kind: 'insight', text: 'High-cardinality, non-monotonic keys spread load for free; salt the few that stay hot and pay the read fan-out. Level bars = full capacity.' },
      aside: [
        { kind: 'practice', text: `The durable fix is upstream: choose a <b>high-cardinality, non-monotonic</b> partition key (a user id, a uuid) so load spreads for free, and reserve salting for the few keys that stay hot despite a good key. Never partition on a boolean or a low-cardinality enum.` },
        { kind: 'gotcha', text: `Write sharding is a cost you keep paying on reads forever, so it's a last resort, not a default. If a better partition key would spread the load naturally, use that — salting a key you didn't need to salt just taxes every read.` },
      ],
      metrics: { skew: 1.2, partitions: 4, throughput: 3900, requests: 4000 },
      scene: { view: 'recap', note: 'The salted key spread across every partition, bars level again — capacity restored to the sum of all nodes.' },
    },
  ],
};
