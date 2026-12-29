/* content/range-partitioning.js — the "Range Partitioning" lesson, as DATA.
   Same shape as the other db-scale lessons: each step is { chapter, short,
   title, body[], callout, changes?, metrics, scene }. `scene` is a
   view-snapshot consumed by db/range-partitioning-scene.js. */

export const rangePartitioningLesson = {
  id: 'range-partitioning',
  title: 'Range Partitioning',
  group: 'Distributed Systems',
  summary: 'Split a table by contiguous key ranges so sorted neighbours stay together — range scans stay cheap, but sequential write keys create hotspots.',
  minutes: 8,
  level: 'intermediate',
  metrics: ['partitions', 'skew', 'latency', 'nodes2'],
  legend: ['read', 'write'],
  goals: [
    { text: 'Why hashing scatters a range scan across every node', step: 0 },
    { text: 'Range partitioning keeps adjacent keys on one node', step: 1 },
    { text: 'A routing table maps key ranges to partitions', step: 2 },
    { text: 'Sequential keys pile writes into one hot range', step: 3 },
    { text: 'When ranges win, and how to split a hot one', step: 4 },
  ],

  check: {
    q: `An events table is range-partitioned on <code>created_at</code>, and one partition is pinned at 100% under a steady write stream. The team turns on automatic splitting of large ranges. Does that cure the hotspot?`,
    answer: 0,
    options: [
      { text: `No: all new timestamps still fall into whichever range is newest`, why: `Right. Splitting the newest range just creates a new newest range that takes every write again. The cure is a key with real spread, such as a salted or hashed prefix.` },
      { text: `Yes: splitting the hot range in two halves the write load on it`, why: `Splitting halves a range’s data, not its traffic. With a monotonic key every new write lands in the upper half.` },
      { text: `Yes, once the balancer moves one half to a different node`, why: `Moving the older half relocates data no one is writing to. The half receiving “now” is still the only one taking writes.` },
      { text: `No: range partitions are fixed and cannot be split after creation`, why: `Range boundaries are just data, so they can be split and merged. The problem is the key, not the mechanism.` },
    ],
  },

  steps: [
    { // 0 — PROBLEM
      chapter: 'problem', short: 'Scattered scan',
      title: 'Hashing shreds a range scan',
      body: [
        `Hash partitioning spreads keys evenly, which is great for point lookups — but it <b>destroys order</b>. Keys that are neighbours (<span class="term">2024-01-01</span> … <span class="term">2024-01-07</span>) hash to totally different nodes.`,
        `So a query like “give me last week’s events, sorted” has to fan out to <b>every</b> partition, gather fragments, and re-sort them. The one thing databases do best — walk a sorted range — turns into an all-nodes scatter-gather.`,
      ],
      callout: { kind: 'warn', text: 'Hashing places keys by a random-looking digest, so adjacent keys land on different nodes. Any range or ordered scan must touch every partition.' },
      aside: [
        { kind: 'practice', text: `This is exactly why time-series databases avoid hashing the timestamp: TimescaleDB partitions by time ranges into "chunks" so a "last 7 days" query reads a handful of recent chunks, not the whole hypertable.` },
        { kind: 'gotcha', text: `A hashed scan also loses the free sort: because each partition returns an unordered fragment, the coordinator must re-sort the merged result, adding memory and CPU on top of the fan-out.` },
      ],
      metrics: { partitions: 4, skew: 4, latency: 180, nodes2: 4 },
      scene: { view: 'scatter', note: 'A one-week range — scattered across all four partitions by the hash.' },
    },
    { // 1 — SOLUTION
      chapter: 'solution', short: 'Sorted ranges',
      title: 'Partition by contiguous key ranges',
      body: [
        `Range partitioning keeps keys in <span class="term">sorted order</span> and cuts the keyspace into contiguous slices: <code>A–F</code> on P1, <code>G–M</code> on P2, <code>N–S</code> on P3, <code>T–Z</code> on P4.`,
        `Now adjacent keys live on the <b>same</b> partition, and the partitions themselves are ordered. The sorted neighbourhood that hashing broke apart is preserved end to end.`,
      ],
      callout: { kind: 'insight', text: 'Assign each row to a partition by which contiguous key range it falls in. Order is preserved both inside a partition and across them.' },
      aside: [
        { kind: 'tryit', text: `Declare it in Postgres with <code>PARTITION BY RANGE (created_at)</code>, then one child per month: <code>... FOR VALUES FROM ('2024-01-01') TO ('2024-02-01')</code>. Each child holds one contiguous slice of the sorted keyspace.` },
        { kind: 'gotcha', text: `Range boundaries must be chosen up front and can leave partitions badly uneven — pick <code>A–F</code> / <code>G–M</code> on English names and the common-letter buckets bloat while rare-letter ones stay nearly empty.` },
      ],
      changes: ['+ keyspace cut into sorted ranges', '~ adjacent keys share a partition', '+ partitions kept in key order'],
      metrics: { partitions: 4, skew: 2, latency: 70, nodes2: 4 },
      scene: { view: 'ranges', note: 'The sorted key line cut into four contiguous buckets — order intact.' },
    },
    { // 2 — HOW IT WORKS
      chapter: 'technique', short: 'Routing table',
      title: 'A routing table maps ranges to partitions',
      body: [
        `The cluster keeps a small <span class="term">routing table</span>: a sorted list of range boundaries and the partition that owns each slice. To route a key, binary-search the boundaries — <code>P</code> is found in one step.`,
        `A range scan is where this shines: <code>WHERE k BETWEEN 'G' AND 'P'</code> overlaps only <b>P2 and P3</b>, so the query touches two partitions instead of four, and each returns its slice already sorted.`,
      ],
      callout: { kind: 'tip', text: 'A scan reads only the partitions its range overlaps. Results come back pre-sorted, so merging them is a cheap ordered merge, not a full re-sort.' },
      aside: [
        { kind: 'practice', text: `HBase keeps exactly this routing table: a special <code>hbase:meta</code> table maps row-key ranges to the region servers that own them, and clients cache it so most reads skip straight to the right region.` },
        { kind: 'tryit', text: `Confirm Postgres is pruning: run <code>EXPLAIN</code> on a query with a <code>WHERE</code> on the partition key and check that only the matching child partitions appear in the plan, not every partition.` },
      ],
      changes: ['+ routing table of range boundaries', '~ scan touches only overlapping ranges', '✓ results arrive pre-sorted'],
      metrics: { partitions: 4, skew: 2, latency: 45, nodes2: 4 },
      scene: { view: 'routing', note: 'The G–P scan overlaps only P2 and P3 — two partitions answer, in order.' },
    },
    { // 3 — TRADE-OFF
      chapter: 'tradeoff', short: 'Hotspot',
      title: 'Sequential keys burn one partition',
      body: [
        `Ordered placement has a sharp edge. If the partition key is <b>monotonically increasing</b> — a timestamp, an auto-increment id — then every new row falls into the <span class="term">last</span> range.`,
        `That one partition absorbs <em>all</em> the write traffic while the others sit idle. You picked range partitioning for cheap scans and accidentally built a single-node write bottleneck: a classic <span class="term">hotspot</span>.`,
      ],
      callout: { kind: 'warn', text: 'A monotonic key (time, sequence id) always targets the newest range, so one partition takes every write. Even placement by range does not mean even load.' },
      aside: [
        { kind: 'practice', text: `HBase names this failure "region server hotspotting" and documents three fixes: salting the key with a prefix, hashing it, or reversing it (e.g. reversing a sequential id) so consecutive writes scatter across regions.` },
        { kind: 'gotcha', text: `A UUIDv1 or UUIDv7 key still hotspots, because its leading bytes are timestamp-derived and therefore monotonic — only a fully random key (like UUIDv4) avoids the newest-range pileup under range partitioning.` },
      ],
      metrics: { partitions: 4, skew: 92, latency: 160, nodes2: 4 },
      scene: { view: 'hotspot', note: 'Every write is “now” — the newest range glows hot, the rest stay cold.' },
    },
    { // 4 — HOW IT WORKS
      chapter: 'technique', short: 'Split & merge',
      title: 'Split a hot range, merge cold ones',
      body: [
        `Because boundaries are just data, the cluster can <b>adapt</b>. When a range runs hot, split it at its midpoint into two and move one half to another node — load halves without reshuffling the whole table.`,
        `Cold, sparse ranges can be <span class="term">merged</span> to reclaim partitions. Choosing a key with natural spread (or prefixing a monotonic key) also tames the hotspot before it starts.`,
      ],
      callout: { kind: 'tip', text: 'Range boundaries are mutable: split a hot range and hand off half, merge cold ones. Pick a partition key with spread so writes do not pile onto “now”.' },
      aside: [
        { kind: 'practice', text: `HBase and MongoDB both do this automatically: a region or chunk that grows past a size threshold splits in two and the balancer migrates one half to another server — no full-table rewrite, just a boundary change plus a move.` },
        { kind: 'gotcha', text: `Auto-splitting cures <em>size</em> imbalance, not a monotonic write hotspot: splitting the newest range just creates a new "newest" range that instantly takes all the writes again, so you still need a key with real spread.` },
      ],
      changes: ['+ hot range split in two', '~ half handed to an idle node', '− cold ranges merged away'],
      metrics: { partitions: 5, skew: 18, latency: 60, nodes2: 4 },
      scene: { view: 'split', note: 'The hot range splits; half moves to an idle node and load evens out.' },
    },
    { // 5 — RECAP
      chapter: 'recap', short: 'Recap',
      title: 'Great for scans, careful with keys',
      body: [
        `Range partitioning trades the perfect spread of hashing for <b>locality</b>: ordered keys stay together, so range and time-bucket scans touch only the partitions they need and return sorted.`,
        `The price is write skew on sequential keys — mitigated by key choice and by splitting hot ranges. That tension between <b>even load</b> and <b>cheap scans</b> is exactly what <span class="term">hot partitions</span> and <span class="term">rebalancing</span> tackle next.`,
      ],
      callout: { kind: 'insight', text: 'Range partitioning keeps order for cheap sorted scans; its risk is hotspots on monotonic keys, fixed by better keys and by splitting hot ranges.' },
      aside: [
        { kind: 'practice', text: `Range partitioning on time also makes data lifecycle cheap: in Postgres you can <code>DETACH</code> or <code>DROP</code> an old monthly partition to expire data instantly, instead of running a slow <code>DELETE</code> that scans and vacuums millions of rows.` },
        { kind: 'gotcha', text: `Globally-sorted partitions mean a single bad boundary choice can't be fixed by hashing later — rebalancing is an explicit split/merge/move operation, so the key and initial boundaries deserve real thought before launch.` },
      ],
      metrics: { partitions: 5, skew: 14, latency: 50, nodes2: 4 },
      scene: { view: 'recap', note: 'Sorted ranges give cheap scans — mind the hotspot on sequential keys.' },
    },
  ],
};
