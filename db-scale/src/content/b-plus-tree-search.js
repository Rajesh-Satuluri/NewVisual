/* content/b-plus-tree-search.js — the "B+ Tree Search" lesson, as DATA.
   Same shape as content/dbms.js: each step is { chapter, short, title, body[],
   callout, changes?, metrics, scene }. `scene` is a view-snapshot consumed by
   db/b-plus-tree-search-scene.js. */

export const bPlusTreeSearchLesson = {
  id: 'b-plus-tree-search',
  title: 'B+ Tree Search',
  group: 'Storage Engine',
  summary: 'How a B+ tree answers a query — a point lookup walks one root-to-leaf path, and a range scan descends once then walks the linked leaves. Both stay fast no matter how big the table grows.',
  minutes: 9,
  level: 'intermediate',
  metrics: ['height', 'seeks', 'pages', 'rows'],
  legend: ['read', 'write'],
  goals: [
    { text: 'Why scanning every leaf is hopeless at scale', step: 0 },
    { text: 'Binary-search the separators at the root to pick a child', step: 1 },
    { text: 'Repeat down each internal level until a leaf', step: 2 },
    { text: 'A point lookup costs about one read per tree level', step: 3 },
    { text: 'A range scan descends once, then walks the leaf chain', step: 4 },
  ],

  check: {
    q: `The root of a B+ tree has separator keys 30 and 60, splitting the keys into three ranges. A query looks for <code>id = 60</code>. What does the root do?`,
    answer: 1,
    options: [
      { text: `Follows the middle child, which covers 30 to 60`, why: `The middle range is [30, 60): it starts at 30 but stops just before 60, so 60 belongs to the next range.` },
      { text: `Follows the right child, which covers 60 and above`, why: `Right. Each separator starts a range, so 60 falls in [60, …). The root routes to that child, and the search ends in a leaf.` },
      { text: `Returns the row, because the key 60 is stored in the root`, why: `Internal nodes store keys only, no rows. A separator is a signpost; the row is always reached in a leaf.` },
      { text: `Searches all three children, because 60 sits on a boundary`, why: `One comparison picks exactly one child: the boundary rule (key ≥ separator goes right) removes any ambiguity.` },
    ],
  },

  steps: [
    { // 0 — PROBLEM
      chapter: 'problem', short: 'The target',
      title: 'Find one row among millions',
      body: [
        `Here is a B+ tree index on <code>id</code>: a shallow <b>root</b>, a layer of <b>internal</b> nodes holding only separator keys, and a bottom layer of <b>leaves</b> that hold every key in sorted order, chained left to right.`,
        `The query is <code>WHERE id = 42</code>. The slow way is to read leaf after leaf until 42 turns up — that is <span class="term">O(n)</span>, millions of page reads. The tree exists so we never have to.`,
      ],
      callout: { kind: 'warn', text: 'A full leaf scan is linear in table size. On a billion-row table that is a non-starter — the whole point of the index is to avoid it.' },
      aside: [
        { kind: 'practice', text: `This linear fallback is exactly the <span class="term">Seq Scan</span> Postgres shows in <code>EXPLAIN</code> when no usable index exists: every heap page read, start to finish. On a table of millions of <code>8&nbsp;KB</code> pages that is gigabytes of I/O for one row.` },
        { kind: 'gotcha', text: `A sequential scan isn't always the villain — the planner deliberately picks it when a query matches a <em>large fraction</em> of rows, because streaming pages in order beats millions of random index-guided jumps. The index wins on <b>selective</b> lookups like <code>id = 42</code>.` },
      ],
      metrics: { height: 3, seeks: 0, pages: 0, rows: 2000000 },
      scene: { view: 'tree', note: 'A 3-level B+ tree. We want id = 42, hidden in one leaf.' },
    },
    { // 1 — TECHNIQUE
      chapter: 'technique', short: 'At the root',
      title: 'Start at the root, pick a child',
      body: [
        `Read the root page — the first and only node at the top. Its separator keys are <code>30</code> and <code>60</code>, splitting the key space into three ranges. Binary-search them: <code>42</code> falls in <code>[30, 60)</code>, so we follow the <b>middle</b> child pointer.`,
        `That is one page read, and it has already eliminated two-thirds of the tree.`,
      ],
      callout: { kind: 'tip', text: 'Internal nodes store keys only, no rows. Their sole job is to route you to the right child in one comparison.' },
      aside: [
        { kind: 'practice', text: `"Binary-search the separators" is literal: with hundreds of keys on a page, scanning them one by one would waste the fan-out. A binary search inside the node is <code>O(log&nbsp;b)</code> comparisons in memory — cheap next to the one disk read that fetched the page.` },
        { kind: 'gotcha', text: `The root page is read on <em>every</em> query, so databases keep it hot in the buffer cache (Postgres's <code>shared_buffers</code>). In practice the top one or two levels almost never touch disk — the real cost of a lookup is the leaf read at the bottom.` },
      ],
      changes: ['read root page', '42 ∈ [30, 60) → middle child'],
      metrics: { height: 3, seeks: 1, pages: 1, rows: 2000000 },
      scene: { view: 'root', note: 'Binary-search the root separators → middle child.' },
    },
    { // 2 — TECHNIQUE
      chapter: 'technique', short: 'Descend',
      title: 'Repeat at the internal level',
      body: [
        `Follow the pointer and read the internal node. Same move: its separators are <code>42</code> and <code>54</code>, and <code>42 ≥ 42</code>, so we take the pointer toward the leaf that covers keys from 42 up.`,
        `Each level we descend is exactly <b>one more page read</b>, and each read narrows the search by the tree's <span class="term">fan-out</span> — hundreds of keys per node — so the number of levels stays tiny.`,
      ],
      callout: { kind: 'insight', text: 'High fan-out means a 3–4 level tree indexes millions to billions of rows. Height, not row count, sets the cost.' },
      aside: [
        { kind: 'practice', text: `The cost is <code>O(log_b&nbsp;n)</code> — logarithm in the <b>fan-out base b</b>, not base 2. With <code>b ≈ 300</code>, going from a million rows to a billion adds just <em>one</em> level, so a 10× or 1000× bigger table barely changes lookup time.` },
        { kind: 'tryit', text: `Confirm a lookup really is a handful of reads: <code>EXPLAIN (ANALYZE, BUFFERS) SELECT * FROM t WHERE id = 42;</code> — the <code>Buffers: shared hit=…</code> line counts the pages touched, which tracks the tree's height, not the table's size.` },
      ],
      changes: ['read internal page', '42 ≥ 42 → right pointer', 'seeks = 2'],
      metrics: { height: 3, seeks: 2, pages: 2, rows: 2000000 },
      scene: { view: 'descend', note: 'One more comparison selects the leaf.' },
    },
    { // 3 — TECHNIQUE
      chapter: 'technique', short: 'The leaf',
      title: 'Reach the leaf, read the row',
      body: [
        `The pointer lands on a <b>leaf</b> page. Binary-search inside it, find <code>42</code>, and follow its row pointer to the actual tuple. Done — in <b>three page reads</b> on a tree that could index millions of rows.`,
        `That is the whole promise of the index: a point lookup costs about one read per level, i.e. <code>O(log n)</code> with a huge base, instead of a linear scan.`,
      ],
      callout: { kind: 'insight', text: '3 seeks versus millions. The depth of the tree — not the size of the table — is what you pay.' },
      aside: [
        { kind: 'practice', text: `What the leaf holds depends on the engine. In InnoDB's <span class="term">clustered index</span> the primary-key leaf <em>is</em> the full row — no extra hop. In Postgres the leaf holds a <code>ctid</code> pointer into the heap, so there is a second read to fetch the tuple itself.` },
        { kind: 'gotcha', text: `That heap hop is why a <b>secondary</b> index can cost a double lookup: InnoDB's secondary leaf stores the <em>primary key</em>, so matching a secondary index then re-descends the clustered tree to reach the row — unless every needed column is in the index (a covering index).` },
      ],
      changes: ['read leaf page', 'find id = 42 → row pointer', 'seeks = height = 3'],
      metrics: { height: 3, seeks: 3, pages: 3, rows: 1 },
      scene: { view: 'leaf', note: 'Found id = 42 in the leaf — 3 reads, not millions.' },
    },
    { // 4 — TECHNIQUE
      chapter: 'technique', short: 'Range scan',
      title: 'Ranges walk the leaf chain',
      body: [
        `Now <code>WHERE id BETWEEN 42 AND 60</code>. Descend once, exactly as before, to the leaf holding the first matching key. Then — because every leaf is <b>linked to its right sibling</b> — just walk the chain, emitting rows, until a key exceeds 60.`,
        `No re-descending the tree for each row. One <code>O(log n)</code> descent plus a cheap sequential sweep of adjacent leaves.`,
      ],
      callout: { kind: 'tip', text: 'The linked leaf chain is exactly why it is a B+ tree, not a plain B-tree: range and ORDER BY scans become sequential leaf walks.' },
      aside: [
        { kind: 'practice', text: `This is why <code>WHERE id BETWEEN 42 AND 60</code> and <code>ORDER BY id LIMIT 10</code> show up as a single <code>Index Scan</code> in <code>EXPLAIN</code>: one descent, then a bounded sibling walk. Add a <code>Sort</code> node and you know the query asked for an order the chain can't supply.` },
        { kind: 'tryit', text: `If the query needs only indexed columns, Postgres can skip the heap entirely — <code>EXPLAIN</code> then reports an <code>Index Only Scan</code>, reading nothing but the linked leaves. Great for <code>SELECT count(*)</code> or key-only ranges.` },
      ],
      changes: ['descend once to first leaf', 'walk siblings → 42, 48, 54, 60', 'stop at 72 > 60'],
      metrics: { height: 3, seeks: 3, pages: 5, rows: 14 },
      scene: { view: 'range', note: 'Descend once, then stream the linked leaves until past 60.' },
    },
    { // 5 — RECAP
      chapter: 'recap', short: 'Recap',
      title: 'Two queries, one shallow tree',
      body: [
        `A <b>point lookup</b> is a single root-to-leaf path: roughly one page read per level, a handful of reads total. A <b>range scan</b> is one descent followed by a walk along the sorted, linked leaves.`,
        `Because internal nodes are pure routers and leaves are sorted and chained, the B+ tree serves equality, range and ordered reads — all while the tree stays only a few levels deep.`,
      ],
      callout: { kind: 'insight', text: 'Point = descend. Range = descend once + walk. Both ride the same shallow, sorted structure — that is why B+ trees are the default database index.' },
      aside: [
        { kind: 'practice', text: `Because every query shape here rides the same structure, <code>CREATE INDEX</code> in PostgreSQL, MySQL/InnoDB and SQLite defaults to a B+ tree — <code>SELECT amname FROM pg_am;</code> lists it as <code>btree</code>, the one access method that covers equality, range and ordered reads at once.` },
        { kind: 'gotcha', text: `Fast reads are paid for on writes: an <code>INSERT</code> must find the right leaf and, if it is full, <b>split</b> it — occasionally rippling splits up the tree. Index maintenance is why a table with many indexes writes slower, and why bulk loads often drop indexes and rebuild them after.` },
      ],
      metrics: { height: 3, seeks: 3, pages: 5, rows: 14 },
      scene: { view: 'recap', note: 'One structure, two fast access patterns.' },
    },
  ],
};
