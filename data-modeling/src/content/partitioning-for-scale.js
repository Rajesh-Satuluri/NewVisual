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

  steps: [
    { // 0 PROBLEM
      chapter: 'problem', short: 'One giant table',
      title: 'A monolithic table slows as it grows',
      body: [
        `An <code>orders</code> table that worked fine at a million rows becomes a problem at a billion. Every query that is not perfectly indexed drifts toward a <b>full table scan</b>, and maintenance — <code>VACUUM</code>, reindex, deleting old data — locks or churns the <em>entire</em> table at once.`,
        `The size itself is the enemy: a single physical structure that only grows means both reads and housekeeping get slower every month. The modeling question is: <em>how do you keep work proportional to the data you actually touch, not to the whole history you have accumulated?</em>`,
      ],
      callout: { kind: 'warn', text: 'A single ever-growing table makes every unindexed query a full scan and every maintenance job touch all the data. Size alone is the bottleneck.' },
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
      metrics: { partitions: 12, rows: 83000000, latency: 110 },
      scene: { view: 'strategies', note: 'Three strategies: range by date, hash for even spread, list by discrete values — each matching a different access pattern.' },
    },
    { // 4 TRADEOFF / TECHNIQUE — retention
      chapter: 'tradeoff', short: 'Instant retention',
      title: 'Dropping an old partition is O(1) retention',
      body: [
        `Range partitioning gives a second win: <b>retention becomes instant</b>. Expiring January's data is not a <code>DELETE ... WHERE</code> that scans and rewrites millions of rows, holding locks and generating churn — it is a single <b>DROP PARTITION</b> that unlinks the whole physical slice in constant time.`,
        `This is where partitioning earns its keep operationally. The main caution is choosing the key well: partition on the axis you query and retain by, keep partitions neither too few (no pruning benefit) nor too many (planner overhead), and remember this is still <em>one node</em> — spreading across machines is <b>sharding</b>, the next step up in scale.`,
      ],
      callout: { kind: 'insight', text: 'Dropping an old range partition reclaims a whole slice in O(1) — no scan, no mass delete, no lock storm. Retention becomes a metadata operation.' },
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
      metrics: { partitions: 12, rows: 1000000000, latency: 110 },
      scene: { view: 'recap', note: 'The partitioning model: split by key, prune on filter, drop old partitions — work proportional to data touched.' },
    },
  ],
};
