/* content/partitioning-for-scale.js — "Partitioning for Scale" as DATA. Splitting
   one large table into many smaller physical partitions so queries and maintenance
   stay fast as data grows: range, hash and list strategies, pruning, and retention. */

export const partitioningForScaleLesson = {
  id: 'partitioning-for-scale',
  title: 'Partitioning for Scale',
  group: 'Evolution, Time & Scale',
  summary: 'Partitioning splits one large logical table into many smaller physical partitions so queries and maintenance stay fast as data grows. A query with a matching filter scans only the relevant partitions (pruning), and dropping an old partition reclaims a whole slice of data instantly.',
  minutes: 7,
  level: 'advanced',
  metrics: ['partitions', 'rows', 'latency'],
  legend: [],
  goals: [
    { text: 'One monolithic table slows down as its row count climbs', step: 0 },
    { text: 'Split it into smaller physical partitions by a partition key', step: 1 },
    { text: 'Partition pruning lets a filtered query scan only matching partitions', step: 2 },
    { text: 'Range, hash and list strategies suit different access patterns', step: 3 },
    { text: 'Dropping an old partition is instant retention — no mass delete', step: 4 },
    { text: 'Partition by how you query and retain, so work shrinks as data grows', step: 5 },
  ],

  check: {
    q: `<code>orders</code> is range-partitioned by month on <code>order_date</code>. A dashboard query filters <code>WHERE date_trunc('month', order_date) = '2024-02-01'</code>, and <code>EXPLAIN</code> lists every child partition. Why?`,
    answer: 3,
    options: [
      { text: `There are too many monthly partitions for the planner to prune.`, why: `Monthly partitions are the lesson’s recommended size for year-scale data. Too many partitions slow planning; they do not switch pruning off.` },
      { text: `Range partitioning cannot prune on dates; hash partitioning on <code>order_date</code> would.`, why: `It is the other way round. Range is built for date pruning, while hash scatters dates across every partition and can prune nothing on a range.` },
      { text: `The primary key does not include <code>order_date</code>, so the planner cannot use it.`, why: `That rule is about enforcing uniqueness across partitions. It has nothing to do with whether a filter can prune.` },
      { text: `The function on the key hides it from the planner, so nothing can be pruned.`, why: `Right. Keep <code>order_date</code> bare on one side of the comparison, for example <code>order_date &gt;= '2024-02-01' AND order_date &lt; '2024-03-01'</code>, and the planner can prune to one partition.` },
    ],
  },

  steps: [
    { // 0 PROBLEM
      chapter: 'problem', short: 'One giant table',
      title: 'A monolithic table slows as it grows',
      body: [
        `An <code>orders</code> table that worked fine at a million rows becomes a problem at a billion. Every query that is not perfectly indexed drifts toward a <b>full table scan</b>, and maintenance — <code>VACUUM</code>, reindex, deleting old data — locks or churns the <em>entire</em> table at once.`,
        `The size itself is the enemy: a single physical structure that only grows means both reads and housekeeping get slower every month. The modeling question is: <em>how do you keep work proportional to the data you actually touch, not to the whole history you have accumulated?</em>`,
      ],
      callout: { kind: 'warn', text: 'A single ever-growing table makes every unindexed query a full scan and every maintenance job touch all the data. Size alone is the bottleneck.' },
      aside: [
        { kind: 'practice', text: `The pain is concrete in <b>Postgres</b>: <code>VACUUM</code> and <code>CREATE INDEX</code> on a billion-row table run for hours and bloat the b-tree, and a <code>DELETE</code> of old rows leaves dead tuples the next <code>VACUUM</code> must still crawl. Partitioning turns each of those whole-table jobs into one-partition jobs you can run independently.` },
        { kind: 'gotcha', text: `Reach for partitioning only once <b>size</b> is the proven problem. Below a few tens of millions of rows a good index usually beats partitioning, and partitioning a small table just adds planner overhead and more objects to manage. "The table feels big" is not the same as a measured scan on a key you actually filter by.` },
      ],
      metrics: { partitions: 1, rows: 1000000000, latency: 9000 },
      scene: { view: 'problem', note: 'One monolithic table: full scans and whole-table maintenance get slower as the row count climbs.' },
    },
    { // 1 TECHNIQUE — split
      chapter: 'technique', short: 'Split by a key',
      title: 'Split into smaller physical partitions',
      body: [
        `<span class="term">Partitioning</span> keeps one logical table but stores it as many smaller <b>physical partitions</b>, divided by a <span class="term">partition key</span>. A natural choice for <code>orders</code> is the order month: <code>orders_2024_01</code>, <code>orders_2024_02</code>, and so on — each partition a separate, independently managed physical unit.`,
        `Queries and writes still address the one logical <code>orders</code> table; the engine routes rows to the right partition underneath. Nothing about the application's model changes — the win is purely physical: instead of one enormous structure you now have many small, independently scannable and maintainable slices.`,
      ],
      callout: { kind: 'tip', text: 'One logical table, many physical partitions split by a key (e.g. month). The app still sees one table; the engine routes rows underneath.' },
      aside: [
        { kind: 'tryit', text: `Postgres declarative partitioning spells the split out directly: <code>CREATE TABLE orders (…) PARTITION BY RANGE (order_date);</code> then <code>CREATE TABLE orders_2024_01 PARTITION OF orders FOR VALUES FROM ('2024-01-01') TO ('2024-02-01');</code> per month. The parent <code>orders</code> holds no rows itself — it routes every insert to the matching child.` },
        { kind: 'gotcha', text: `The partition key must be part of the table's <b>primary key / unique constraint</b> — Postgres cannot enforce uniqueness across partitions it would have to scan them all to check. So a <code>UNIQUE(id)</code> on a table partitioned by <code>order_date</code> is rejected; you get <code>UNIQUE(id, order_date)</code> instead. Plan the key around this before you split.` },
      ],
      metrics: { partitions: 12, rows: 1000000000, latency: 9000 },
      scene: { view: 'split', note: 'The big table splits into monthly partitions by a partition key — one logical table, many physical slices.' },
    },
    { // 2 TECHNIQUE — pruning
      chapter: 'technique', short: 'Partition pruning',
      title: 'A filtered query scans only matching partitions',
      body: [
        `The payoff is <span class="term">partition pruning</span>. When a query filters on the partition key — <code>WHERE order_date &gt;= '2024-02-01' AND order_date &lt; '2024-03-01'</code> — the planner proves that only <code>orders_2024_02</code> can hold matching rows and <b>skips every other partition entirely</b>.`,
        `A query that would have scanned a billion rows now touches one month's slice. Work becomes proportional to the data you actually query, not to the full history. This is why the partition key should match your most common <em>filter</em> — prune the irrelevant partitions and latency stays flat as the table grows.`,
      ],
      callout: { kind: 'insight', text: 'Partition pruning skips every partition a filter cannot match. A query that filters on the partition key scans one slice, not the whole history.' },
      aside: [
        { kind: 'practice', text: `Confirm pruning actually happened — don't assume it. <code>EXPLAIN</code> on the filtered query should list only the partitions it will touch; if you see every child under an <code>Append</code> node, pruning failed. Postgres also prunes at execution time (<code>EXPLAIN</code> shows "never executed" subplans) when the key value isn't known until runtime, e.g. a parameter.` },
        { kind: 'gotcha', text: `Wrap the partition key in a function and pruning dies: <code>WHERE date_trunc('month', order_date) = …</code> hides the raw column from the planner, so it scans <em>all</em> partitions. Keep the key bare on one side of the comparison — <code>order_date &gt;= '2024-02-01'</code> — for the planner to prune. A non-sargable filter defeats the whole point.` },
      ],
      metrics: { partitions: 12, rows: 83000000, latency: 110 },
      scene: { view: 'prune', note: 'A query filtered to February touches only that one partition; the other eleven are pruned and never scanned.' },
    },
    { // 3 TECHNIQUE — strategies
      chapter: 'technique', short: 'Range, hash, list',
      title: 'Choose the strategy that fits the access pattern',
      body: [
        `Three partitioning strategies suit different needs. <b>Range</b> splits by an ordered key, usually date — ideal for time-series, great for pruning on date filters, and it makes dropping old data trivial. <b>Hash</b> spreads rows evenly across N partitions by a hash of the key — it avoids <em>hot spots</em> when there is no natural range, at the cost of easy pruning.`,
        `<b>List</b> splits by an explicit set of values — region, category, tenant — when the data falls into known discrete groups. The strategy follows the access pattern: pick the key you most often <b>filter or retain by</b>, and the engine prunes and maintains along exactly that axis.`,
      ],
      callout: { kind: 'tip', text: 'Range for ordered keys like date (pruning + cheap drop-old), hash for even spread with no natural range, list for known discrete groups.' },
      aside: [
        { kind: 'practice', text: `Postgres supports all three natively: <code>PARTITION BY RANGE (order_date)</code>, <code>PARTITION BY LIST (region)</code>, and <code>PARTITION BY HASH (customer_id)</code> with each child declared <code>FOR VALUES WITH (MODULUS 8, REMAINDER 0)</code>…. You can even nest them — range by month, then hash by customer within each month — when one axis alone leaves partitions too large.` },
        { kind: 'gotcha', text: `<b>Hash</b> buys even spread by giving up pruning on ranges: a hash of <code>customer_id</code> scatters consecutive dates everywhere, so a <code>WHERE order_date BETWEEN …</code> can prune nothing and <em>every</em> hash partition is scanned. Hash helps point lookups on the hashed key and write-hot-spotting, not the time-range reads range partitioning is built for.` },
      ],
      metrics: { partitions: 12, rows: 83000000, latency: 110 },
      scene: { view: 'strategies', note: 'Three strategies: range by date, hash for even spread, list by discrete values — each matching a different access pattern.' },
    },
    { // 4 TRADEOFF / TECHNIQUE — retention
      chapter: 'tradeoff', short: 'Instant retention',
      title: 'Dropping an old partition is O(1) retention',
      body: [
        `Range partitioning gives a second win: <b>retention becomes instant</b>. Expiring January's data is not a <code>DELETE ... WHERE</code> that scans and rewrites millions of rows, holding locks and generating churn — it is a single <b>DROP PARTITION</b> (in Postgres, <code>DROP TABLE</code> on the child partition) that unlinks the whole physical slice in constant time.`,
        `This is where partitioning earns its keep operationally. The main caution is choosing the key well: partition on the axis you query and retain by, keep partitions neither too few (no pruning benefit) nor too many (planner overhead), and remember this is still <em>one node</em> — spreading across machines is <b>sharding</b>, the next step up in scale.`,
      ],
      callout: { kind: 'insight', text: 'Dropping an old range partition reclaims a whole slice in O(1) — no scan, no mass delete, no lock storm. Retention becomes a metadata operation.' },
      aside: [
        { kind: 'practice', text: `Pair <code>DROP TABLE orders_2023_01</code> (or <code>DETACH PARTITION</code> to archive it first) with a scheduled job — <b>pg_cron</b>, or pg_partman, which both creates next month's partition ahead of time and drops ones past a retention window. The whole "roll the window forward" chore becomes a one-line policy instead of a monthly <code>DELETE</code>.` },
        { kind: 'gotcha', text: `This is still <em>one node</em>. Partitioning makes a single machine's big table manageable; it does nothing for a dataset that outgrows the machine itself — that is <b>sharding</b>, which spreads partitions across hosts and brings cross-shard queries, rebalancing and distributed transactions as its own cost. Don't reach for partitioning expecting it to scale you out.` },
      ],
      metrics: { partitions: 11, rows: 920000000, latency: 110 },
      scene: { view: 'retention', note: 'Expiring old data is a single DROP PARTITION — unlinking a whole slice in constant time, not a mass delete.' },
    },
    { // 5 RECAP
      chapter: 'recap', short: 'Scale the physical model',
      title: 'Keep work proportional to data touched',
      body: [
        `Partitioning splits one logical table into many smaller physical partitions so cost scales with the data you touch, not the data you keep. Split by a <b>partition key</b>; let <b>pruning</b> skip irrelevant partitions on a filtered query; pick <b>range, hash or list</b> to match the access pattern; and use <b>DROP PARTITION</b> for instant retention.`,
        `Partition on the axis you most often filter and retain by, and a table that only grows stays fast anyway. It closes this section's arc on scale: when one physical structure is no longer enough, divide it along the dimension your queries already follow — and when one machine is no longer enough, that is sharding.`,
      ],
      callout: { kind: 'insight', text: 'Partition by how you query and retain. Pruning keeps reads fast and DROP PARTITION keeps retention instant, so growth stops mattering.' },
      aside: [
        { kind: 'practice', text: `The same pattern recurs across engines under different names: <b>Oracle</b> interval partitioning, <b>MySQL</b> <code>PARTITION BY RANGE</code>, and analytics stores like <b>BigQuery</b> (partition by date + <em>cluster</em> by another column) or Hive-style <code>year=/month=/day=</code> directory partitions. Learn the trade once — key chosen for pruning and retention — and it transfers.` },
        { kind: 'gotcha', text: `Over-partitioning is the opposite failure: daily partitions over ten years is ~3,650 children, and the planner must consider them all, inflating plan time and catalog size even when pruning trims the scan. Match partition granularity to your query and retention window — monthly for year-scale retention, not one partition per hour "just in case."` },
      ],
      metrics: { partitions: 12, rows: 1000000000, latency: 110 },
      scene: { view: 'recap', note: 'The partitioning model: split by key, prune on filter, drop old partitions — work proportional to data touched.' },
    },
  ],
};
