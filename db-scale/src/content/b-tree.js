/* content/b-tree.js — the "B-Tree" lesson, as DATA.
   Same shape as content/lsm.js and content/dbms.js: each step is
   { chapter, short, title, body[], callout, changes?, metrics, scene }.
   `scene` is a view-snapshot consumed by db/b-tree-scene.js. */

export const bTreeLesson = {
  id: 'b-tree',
  title: 'B-Tree',
  group: 'Storage Engine',
  summary: 'The disk-oriented search tree behind almost every database index: fat nodes, enormous fan-out, and a tree so shallow any row is a handful of page reads away.',
  minutes: 10,
  level: 'intermediate',
  metrics: ['fanout', 'height', 'pages', 'seeks'],
  legend: ['read', 'write'],
  goals: [
    { text: 'Why a binary tree is a disaster on disk: too tall', step: 0 },
    { text: 'The fix — one fat node per page, with hundreds of keys', step: 1 },
    { text: 'High fan-out makes the whole tree only 3–4 levels deep', step: 2 },
    { text: 'A lookup descends the tree in a few page reads', step: 3 },
    { text: 'Always balanced, always sorted — point lookups and ranges', step: 4 },
  ],

  check: {
    q: `A table grows from 10 million to 100 million rows. Its B-Tree index has a fan-out of about 256. Roughly what happens to the cost of a point lookup?`,
    answer: 0,
    options: [
      { text: `It grows by at most one level, so at most one more page read`, why: `Right. Height grows like log base 256 of the row count, so 10× the rows adds at most one level: the lookup stays a handful of page reads.` },
      { text: `It costs about 10× as many page reads, one per extra slice of rows`, why: `That is linear thinking. Each level multiplies coverage by the fan-out, so cost tracks tree height, not row count.` },
      { text: `It needs about three more page reads, since log₂(10) ≈ 3.3`, why: `That is the binary-tree arithmetic. With hundreds of children per node, the base of the logarithm is the fan-out, not 2.` },
      { text: `The tree must be rebuilt with a wider fan-out before lookups stay fast`, why: `Fan-out is set by page and key size, not by row count, and the tree rebalances itself through splits as it grows.` },
    ],
  },

  steps: [
    { // 0 — PROBLEM
      chapter: 'problem', short: 'Too tall',
      title: 'A binary tree is too tall for disk',
      body: [
        `A balanced <span class="term">binary search tree</span> is lovely in memory: each node holds one key and two children, and a lookup halves the search at every step. For a million rows that is about 20 steps; for a billion, about 30.`,
        `But a database index lives on <b>disk</b>, and every node you visit is a <em>separate</em> place on the platter — one random <span class="term">seek</span>. Thirty seeks to find one row, at ~10&nbsp;ms each, is a third of a second. The tree's great height is the whole problem.`,
      ],
      callout: { kind: 'warn', text: 'One key per node means a deep tree, and depth on disk means one random seek per level. Binary trees do not belong on spinning platters.' },
      aside: [
        { kind: 'practice', text: `Real indexes confirm the math: a PostgreSQL B-tree over millions of rows is typically only 3–4 levels deep, so a cold lookup is a handful of 8&nbsp;KB page reads. The binary-tree "~30 seeks" is exactly why no production index is a plain BST on disk.` },
        { kind: 'gotcha', text: `The seek cost is a disk property, not a tree one — on an SSD a random read is ~100&nbsp;µs, not ~10&nbsp;ms, so a deep tree hurts less. But even on flash, fewer page reads means fewer cache misses and less I/O, so high fan-out still wins.` },
      ],
      metrics: { fanout: 2, height: 20, pages: 20, seeks: 20 },
      scene: { view: 'binary', note: 'One key per node → ~20 levels → ~20 random seeks for a single row.' },
    },
    { // 1 — SOLUTION
      chapter: 'solution', short: 'Fat node',
      title: 'Make each node a whole page',
      body: [
        `The disk doesn't read one key at a time — it reads a whole <span class="term">page</span> (say 8&nbsp;KB) in one go. So stop wasting it. A <span class="term">B-Tree</span> node fills an entire page with <b>many</b> sorted keys and <b>many</b> child pointers — not two, but hundreds.`,
        `The number of children a node can hold is its <span class="term">fan-out</span>. With 8&nbsp;KB pages and small keys, fan-out is easily 256 or more. Each disk read you pay for now does hundreds of times more work.`,
      ],
      callout: { kind: 'insight', text: 'A B-Tree node is one page. Pack it with hundreds of keys and pointers so a single seek branches hundreds of ways, not two.' },
      aside: [
        { kind: 'practice', text: `Page size is fixed by the engine: PostgreSQL and Oracle use 8&nbsp;KB, InnoDB 16&nbsp;KB, SQLite defaults to 4&nbsp;KB. Fan-out ≈ page size ÷ (key + pointer), so bigger pages or narrower keys buy a wider, shallower tree.` },
        { kind: 'gotcha', text: `Fan-out collapses when keys are large — a B-tree on a long text column or a wide composite key fits far fewer entries per page, so it grows more levels and more I/O. It's a concrete reason to index a narrow column or a surrogate id, not a fat one.` },
      ],
      changes: ['~ node = one full page', '+ hundreds of keys per node', '+ fan-out 2 → 256'],
      metrics: { fanout: 256, height: 3, pages: 3, seeks: 3 },
      scene: { view: 'node', keys: 9, note: 'One page = one node holding hundreds of sorted keys and child pointers.' },
    },
    { // 2 — HOW IT WORKS
      chapter: 'technique', short: 'Shallow',
      title: 'Huge fan-out ⇒ a shallow tree',
      body: [
        `Stack these fat nodes and the arithmetic flips in your favour. A root with fan-out 256 points at 256 children; those point at 256² ≈ 65&nbsp;000 nodes; one more level reaches 256³ ≈ <b>16 million</b>.`,
        `So three levels of nodes index millions of rows. The tree is enormously <b>wide</b> and barely <b>tall</b> — a root, a thin layer of internal nodes, and the leaves that hold the data. Height grows like log<sub>256</sub>(rows), which almost never moves.`,
      ],
      callout: { kind: 'tip', text: 'Root → internal → leaf. Fan-out of a few hundred means 3–4 levels cover from thousands to billions of rows.' },
      aside: [
        { kind: 'practice', text: `Because the tree is shallow <em>and</em> hot, the top levels stay pinned in the buffer pool — the root and usually the whole internal level remain cached. In practice only the leaf read hits disk, so a lookup is closer to <em>one</em> I/O than three.` },
        { kind: 'gotcha', text: `This is why "number of levels" is rarely the bottleneck beginners expect. A B-tree index's real cost is keeping leaves warm in cache and the write cost of node splits — not its 3-vs-4 height.` },
      ],
      changes: ['+ root · internal · leaf levels', '~ height stays 3–4', '+ millions of rows indexed'],
      metrics: { fanout: 256, height: 3, pages: 3, seeks: 3 },
      scene: { view: 'tree', note: 'Three levels — root, internal, leaves — index millions of rows.' },
    },
    { // 3 — HOW IT WORKS
      chapter: 'technique', short: 'Descend',
      title: 'A lookup is a short descent',
      body: [
        `To find a key, start at the root and compare: the sorted keys split the space into ranges, and each range points at one child. Follow that pointer, read that page, compare again, descend. You reach the leaf holding your row in as many reads as the tree is tall.`,
        `That's <b>3 or 4 page reads</b> for a row among millions — versus thirty seeks for the binary tree. Same idea (halve the search), vastly fewer trips to disk, because each step branches hundreds of ways.`,
      ],
      callout: { kind: 'insight', text: 'Seeks ≈ tree height. A few hundred-way branches collapse a 30-seek binary descent into 3–4 page reads.' },
      aside: [
        { kind: 'practice', text: `Within each page the engine binary-searches the sorted keys, so the descent is O(log fan-out) per level in CPU but O(height) in I/O. The comparisons are negligible next to even one page fault — which is why the whole design optimizes page reads above all.` },
        { kind: 'gotcha', text: `What databases actually ship is a <em>B+Tree</em>: all values live in the leaves, internal nodes hold only separator keys. That packs internal nodes tighter (higher fan-out) and lets a range scan walk linked leaves without re-descending. The plain B-tree here is the teaching form.` },
      ],
      changes: ['+ root → internal → leaf path', '~ 3 page reads, not 30 seeks'],
      metrics: { fanout: 256, height: 3, pages: 3, seeks: 3 },
      scene: { view: 'search', target: '42', note: 'Pick the child by key range, read its page, repeat — three reads to the row.' },
    },
    { // 4 — TRADE-OFF
      chapter: 'tradeoff', short: 'Balanced',
      title: 'Always balanced, always sorted',
      body: [
        `A B-Tree keeps every leaf at the <b>same depth</b> — it is self-balancing, splitting and merging nodes on insert and delete so it never grows a long skinny branch. And because keys stay <span class="term">sorted</span> within and across nodes, it serves both <em>point lookups</em> and <em>range scans</em> (<code>WHERE age BETWEEN 20 AND 30</code>) from the same structure.`,
        `The cost is bookkeeping on writes and some wasted space in half-full pages — but height grows only logarithmically, so ten times the rows adds <b>at most one</b> level.`,
      ],
      callout: { kind: 'tip', text: 'Balanced + sorted = predictable reads and free range scans. 10× the rows costs you one more level, not ten.' },
      aside: [
        { kind: 'practice', text: `Inserts fill pages to a <em>fill factor</em> (Postgres defaults to 90% for B-trees), leaving slack; a full page <em>splits</em> in two. Random-key inserts — like a UUIDv4 primary key — trigger splits all over the tree, fragmentation a monotonic key (<code>bigserial</code>) avoids.` },
        { kind: 'gotcha', text: `InnoDB makes the primary key the <em>clustered</em> index, so the table rows live in its leaves. A random UUID PK scatters row inserts across the entire tree — the well-known reason to prefer an auto-increment or time-ordered <code>UUIDv7</code> key in MySQL.` },
      ],
      changes: ['+ all leaves at equal depth', '+ range scans for free', '~ 10× rows → +1 level'],
      metrics: { fanout: 256, height: 4, pages: 4, seeks: 4 },
      scene: { view: 'balance', note: 'All leaves share one depth; 10× the rows lifts the height by just one.' },
    },
    { // 5 — RECAP
      chapter: 'recap', short: 'Recap',
      title: 'The workhorse index',
      body: [
        `The B-Tree earns its place with one trick repeated: make each node a full page, pack it with hundreds of keys, and the tree turns broad and shallow. Any row is three or four page reads away, balance is automatic, and sorted order gives range scans for nothing.`,
        `This is the default index in Postgres, MySQL, SQLite and nearly everyone else. The next lessons sharpen it into the <b>B+Tree</b> — linked leaves and even better scans — and walk through search, insert, delete and split.`,
      ],
      callout: { kind: 'insight', text: 'Node = page · huge fan-out · shallow balanced sorted tree ⇒ any row in a handful of reads. The index every database reaches for first.' },
      aside: [
        { kind: 'practice', text: `The B+Tree is the default index in PostgreSQL, MySQL/InnoDB, SQLite, Oracle and SQL Server — the main alternative to the LSM-tree. "B-tree = read-optimized, update in place; LSM = write-optimized, append and compact" is the trade every storage-engine interview circles back to.` },
        { kind: 'tryit', text: `In Postgres, the <code>pageinspect</code> extension's <code>bt_metap()</code> and <code>bt_page_stats()</code> report a real index's height, fan-out and fill level; <code>CREATE INDEX … WITH (fillfactor=…)</code> lets you watch split behavior shift.` },
      ],
      metrics: { fanout: 256, height: 4, pages: 4, seeks: 4 },
      scene: { view: 'recap', note: 'Fat nodes, huge fan-out, a handful of reads to any row — the default index.' },
    },
  ],
};
