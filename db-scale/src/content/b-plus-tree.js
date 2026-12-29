/* content/b-plus-tree.js — the "B+ Tree" lesson, as DATA.
   Same shape as content/dbms.js: each step is { chapter, short, title, body[],
   callout, changes?, metrics, scene }. `scene` is a view-snapshot consumed by
   db/b-plus-tree-scene.js. Rendered through the shared course shell. */

export const bPlusTreeLesson = {
  id: 'b-plus-tree',
  title: 'B+ Tree',
  group: 'Storage Engine',
  summary: 'The one refinement that turns a B-Tree into the index every relational database actually ships: push all the values down to the leaves and chain the leaves together.',
  minutes: 10,
  level: 'intermediate',
  metrics: ['fanout', 'height', 'pages', 'seeks'],
  legend: ['read', 'write'],
  goals: [
    { text: 'Why a plain B-Tree is clumsy for ordered scans', step: 0 },
    { text: 'The B+ split: keys route, leaves hold the data', step: 1 },
    { text: 'Keys-only internal nodes buy a higher fan-out', step: 2 },
    { text: 'Linked leaves turn a tree into an ordered list', step: 3 },
    { text: 'One descent, then a sequential walk — fast ranges', step: 4 },
  ],

  check: {
    q: `A query runs <code>WHERE age BETWEEN 18 AND 44</code> on a B+ Tree index. Once the first matching key is found, how does the engine reach the rest?`,
    answer: 3,
    options: [
      { text: `It returns to the root and descends again for each next key`, why: `Re-descending per key is the zig-zag a plain B-Tree suffers. The B+ Tree’s linked leaves exist precisely to avoid it.` },
      { text: `It reads the internal nodes, which hold the values for keys in that range`, why: `In a B+ Tree internal nodes are pure routers: they hold separator keys and child pointers, never values.` },
      { text: `It scans every leaf from the leftmost one, keeping ages in range`, why: `That ignores the descent. The tree jumps straight to the first matching leaf, so leaves before 18 are never read.` },
      { text: `It follows each leaf’s sibling pointer until a key passes 44`, why: `Right. One descent finds the first leaf; after that the range is a sequential walk along the linked leaf chain, with no trips back up the tree.` },
    ],
  },

  steps: [
    { // 0 — PROBLEM
      chapter: 'problem', short: 'Scattered values',
      title: 'A B-Tree hides values everywhere',
      body: [
        `The plain B-Tree you just met stores a <b>value next to every key</b> — in the root, in the internal nodes, in the leaves. Point lookups are fast, but two things suffer.`,
        `First, a <span class="term">range scan</span> (<code>WHERE age BETWEEN 18 AND 44</code>) has to zig-zag up and down the tree to visit keys in order. Second, every value sitting in an internal node is payload that <em>isn't</em> a key — so each page holds fewer keys, and the tree is taller than it needs to be.`,
      ],
      callout: { kind: 'warn', text: 'Values in internal nodes steal space from keys (lower fan-out) and force ordered scans to wander the whole tree.' },
      aside: [
        { kind: 'practice', text: `Databases size their tree nodes to the on-disk <span class="term">page</span>: PostgreSQL uses an <code>8&nbsp;KB</code> block, MySQL's <code>InnoDB</code> a <code>16&nbsp;KB</code> page, and SQLite a <code>4&nbsp;KB</code> page by default. A node is one page, so the real question is "how many keys fit in a page?"` },
        { kind: 'gotcha', text: `Fan-out is set by <em>entry size</em>, not just page size. Stuff a wide value beside each key in an internal node and far fewer entries fit per page, so the tree grows taller and every lookup costs an extra disk read — exactly what the B+ split below fixes.` },
      ],
      metrics: { fanout: 128, height: 4, pages: 4, seeks: 4 },
      scene: { view: 'btree-recap', note: 'Plain B-Tree: values live in every node, so ordered scans zig-zag.' },
    },
    { // 1 — SOLUTION
      chapter: 'solution', short: 'Values → leaves',
      title: 'Push every value down to the leaves',
      body: [
        `A <span class="term">B+ Tree</span> makes one clean split of responsibility. <b>Internal nodes become pure routers</b>: they hold only keys (separators) and child pointers — no values at all. <b>Every value lives in a leaf.</b>`,
        `The internal levels are now just a thin index <em>over</em> the leaves. To find a row you still descend from the root, but the data is guaranteed to be at the bottom — the search always ends in a leaf.`,
      ],
      callout: { kind: 'insight', text: 'Internal nodes route; leaves store. All data sits at the same depth, at the bottom of the tree.' },
      aside: [
        { kind: 'practice', text: `InnoDB takes this literally: a table <b>is</b> its primary-key B+ tree (a <span class="term">clustered index</span>), so the full row lives in the leaf. A secondary index is a second B+ tree whose leaves store the <em>primary key</em>, not a row pointer — so a secondary lookup often descends two trees.` },
        { kind: 'gotcha', text: `"All values in leaves" means a logical duplicate: separator keys also appear again down in a leaf. That is deliberate — internal keys are just routing signposts, so they can be the smallest key of a subtree rather than a full copy of the data.` },
      ],
      changes: ['~ internal nodes = keys only', '+ all values moved to leaves', '= uniform leaf depth'],
      metrics: { fanout: 256, height: 3, pages: 3, seeks: 3 },
      scene: { view: 'separation', note: 'Routers on top hold keys only; leaves at the bottom hold every value.' },
    },
    { // 2 — HOW IT WORKS
      chapter: 'technique', short: 'Higher fan-out',
      title: 'Keys-only nodes pack more keys',
      body: [
        `Here is the payoff. Because an internal node no longer carries values, the <em>same</em> fixed-size page can hold far more keys and child pointers — the <span class="term">fan-out</span> roughly doubles.`,
        `Higher fan-out means a shorter tree: with a fan-out of a few hundred, three levels already index tens of millions of rows. The tree gets <b>wider and flatter</b>, so any row is still a handful of page reads away.`,
      ],
      callout: { kind: 'tip', text: 'Same 8 KB page, no payload to carry ⇒ ~2× the keys ⇒ higher fan-out ⇒ a shallower tree.' },
      aside: [
        { kind: 'practice', text: `Do the arithmetic: an <code>8&nbsp;KB</code> Postgres page holding entries of a few dozen bytes fits a <em>few hundred</em> keys. With a fan-out of ~300, three levels index roughly <code>300³ ≈ 27&nbsp;million</code> rows and four levels reach into the <b>billions</b> — which is why real indexes are only 3–4 levels deep.` },
        { kind: 'gotcha', text: `Pages are not packed to 100%. PostgreSQL's B-tree leaves default to a <span class="term">fill factor</span> of <code>90</code> (<code>fillfactor</code>), leaving ~10% free so later inserts can land in place instead of forcing a page split — so effective fan-out is a bit below the theoretical max.` },
      ],
      metrics: { fanout: 256, height: 3, pages: 3, seeks: 3 },
      scene: { view: 'fanout', note: 'Drop the values and a page holds roughly twice the keys.' },
    },
    { // 3 — HOW IT WORKS
      chapter: 'technique', short: 'Linked leaves',
      title: 'Chain the leaves into a list',
      body: [
        `Now the signature B+ move: each leaf keeps a <b>sibling pointer</b> to the next leaf in key order. Read the leaves left to right and you read <em>every</em> row in sorted order, never touching an internal node again.`,
        `The leaf level is, in effect, a sorted linked list of all the data — with the tree sitting on top purely to jump into the right place quickly.`,
      ],
      callout: { kind: 'insight', text: 'Leaves linked left→right = the whole table in sorted order, walkable without re-descending the tree.' },
      aside: [
        { kind: 'practice', text: `PostgreSQL's B-tree leaves are <b>doubly</b> linked — each page records both its left and right sibling — so <code>ORDER BY id DESC</code> can walk the chain backwards just as cheaply as a forward scan, no re-sorting required.` },
        { kind: 'tryit', text: `Watch the chain pay off: <code>EXPLAIN SELECT * FROM t ORDER BY id;</code> on an indexed column shows an <code>Index Scan</code> with no separate <code>Sort</code> node — the rows already come out ordered straight off the linked leaves.` },
      ],
      changes: ['+ sibling pointer per leaf', '= leaves form a sorted list', '+ sequential leaf scan'],
      metrics: { fanout: 256, height: 3, pages: 3, seeks: 3 },
      scene: { view: 'linked', note: 'Sibling pointers turn the leaf level into one ordered chain.' },
    },
    { // 4 — TRADE-OFF
      chapter: 'tradeoff', short: 'Range scans',
      title: 'Descend once, then walk',
      body: [
        `Put it together on a range query. The tree descends <b>once</b> to the first matching leaf — a few page reads — and then simply <span class="term">walks the leaf chain</span> sequentially until the range ends. No bouncing back up the tree, and the walk is sequential I/O, which disks love.`,
        `That is why <code>ORDER BY</code>, <code>BETWEEN</code> and prefix scans are so cheap on a B+ Tree index, while point lookups stay as fast as ever.`,
      ],
      callout: { kind: 'tip', text: 'Range = one descent + a sequential leaf walk. Point lookup = one descent. Both ride the same structure.' },
      aside: [
        { kind: 'practice', text: `The leaf walk is cheap because neighbouring leaves tend to be <em>physically</em> near each other on disk, turning the range into near-sequential I/O. When they drift apart, Postgres's planner can switch to a <span class="term">Bitmap Index Scan</span> that collects leaf matches first, then reads the heap in page order.` },
        { kind: 'gotcha', text: `The walk is only sorted and sequential on the index's <b>own</b> key. <code>WHERE id BETWEEN 10 AND 20 ORDER BY name</code> gets a cheap range on <code>id</code> but still needs a separate sort on <code>name</code> — the chain is sorted by <code>id</code>, nothing else.` },
      ],
      metrics: { fanout: 256, height: 3, pages: 5, seeks: 3 },
      scene: { view: 'range', note: 'One descent to the first leaf, then a sequential walk along the chain.' },
    },
    { // 5 — RECAP
      chapter: 'recap', short: 'Recap',
      title: 'The index every RDBMS ships',
      body: [
        `Three changes, one great index. <b>Keys-only internal nodes</b> raise the fan-out and flatten the tree. <b>All values in the leaves</b> put the data at a uniform depth. <b>Linked leaves</b> make ordered scans a straight walk.`,
        `The result does point lookups <em>and</em> range scans well, stays balanced, and maps cleanly onto disk pages — which is why PostgreSQL, MySQL/InnoDB, SQLite and friends all reach for the B+ Tree by default.`,
      ],
      callout: { kind: 'insight', text: 'Keys route · leaves store · leaves link. Point lookups and ranges, both fast — the default database index.' },
      aside: [
        { kind: 'tryit', text: `See which index types your Postgres ships: <code>SELECT amname FROM pg_am;</code> lists the access methods — <code>btree</code>, <code>hash</code>, <code>gist</code>, <code>gin</code>, <code>spgist</code>, <code>brin</code>. <code>CREATE INDEX</code> defaults to <code>btree</code>, the B+ tree, because it alone serves equality <em>and</em> range <em>and</em> ordering.` },
        { kind: 'gotcha', text: `"Default" isn't "always best." A B+ tree can't accelerate <code>WHERE email LIKE '%@foo.com'</code> (no usable prefix), and for pure equality on huge tables a <code>hash</code> index can be smaller — the B+ tree wins on <em>breadth</em> of query shapes, not on every single one.` },
      ],
      metrics: { fanout: 256, height: 3, pages: 3, seeks: 3 },
      scene: { view: 'recap', note: 'Keys-only routers, all-value leaves, linked for ordered scans.' },
    },
  ],
};
