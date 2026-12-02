/* content/b-plus-tree-root-split.js — the "B+ Tree Split" lesson, as DATA.
   Same shape as content/dbms.js: each step is { chapter, short, title, body[],
   callout, changes?, metrics, scene }. `scene` is a view-snapshot consumed by
   db/b-plus-tree-root-split-scene.js. Rendered through the shared course shell.

   Focus: the CASCADING split that propagates up a B+ tree and — when it reaches
   a full root — splits the root and grows the tree by one level. A root split is
   the only event that ever increases a B+ tree's height. */

export const bPlusTreeRootSplitLesson = {
  id: 'b-plus-tree-root-split',
  title: 'B+ Tree Split',
  group: 'Storage Engine',
  summary: 'How a single insert can ripple all the way up a B+ tree — and why splitting the root is the one and only way the tree ever gets taller.',
  minutes: 10,
  level: 'advanced',
  metrics: ['height', 'splits', 'pages', 'fanout'],
  legend: ['read', 'write'],
  goals: [
    { text: 'Why an insert into a full path cannot simply be absorbed', step: 0 },
    { text: 'A leaf split copies its separator key up to the parent', step: 1 },
    { text: 'When the parent is also full, the split must cascade upward', step: 2 },
    { text: 'An internal split moves its middle key up — it is not copied', step: 3 },
    { text: 'Splitting the root mints a new root and adds a level', step: 4 },
  ],

  steps: [
    { // 0 — PROBLEM
      chapter: 'problem', short: 'Full path',
      title: 'An insert with nowhere to go',
      body: [
        `We are inserting key <code>49</code> into a B+ tree. It belongs in one particular leaf — but that leaf is already <span class="term">full</span>. Worse, so is its parent, and so is the <b>root</b> above that. Every node on the path from root to leaf is packed.`,
        `A B+ tree node is a fixed-size page: once its keys fill the page, nothing more fits. When the whole path is full, the tree cannot absorb the new key by shuffling a few bytes. Something structural has to give.`,
      ],
      callout: { kind: 'warn', text: 'A node is a page of fixed capacity. When every node on the insert path is full, the insert cannot be done in place — the tree must reshape itself.' },
      aside: [
        { kind: 'practice', text: `A fully-full path is rarer than it sounds because engines leave slack: Postgres btree leaves default to <code>fillfactor = 90</code>, so most inserts find room and never trigger a split at all. The cascade shown here is the worst case, not the common one.` },
        { kind: 'gotcha', text: `Because an insert might reshape the whole path, concurrent engines can't just latch the leaf. They either latch-couple down the tree or, like InnoDB, escalate to an index-level latch for structural changes — which is why split-heavy workloads serialize more than plain inserts.` },
      ],
      metrics: { height: 3, splits: 0, pages: 7, fanout: 4 },
      scene: { view: 'full-path', note: 'Insert 49 — but the leaf, its parent, and the root are all full.' },
    },
    { // 1 — TECHNIQUE
      chapter: 'technique', short: 'Leaf split',
      title: 'The leaf splits and copies a key up',
      body: [
        `The overflowing leaf splits into two half-full leaves, and the new key lands in whichever half it belongs to. The two leaves stay chained together, so range scans are unaffected.`,
        `To tell the two leaves apart, the parent needs a divider. The first key of the <em>right</em> leaf is <b>copied</b> up into the parent as a separator. “Copied”, not moved: the key still physically lives in the leaf — a B+ tree keeps every real key down in the leaves.`,
      ],
      callout: { kind: 'insight', text: 'Leaf split: one full leaf becomes two half-full leaves, and the right leaf’s first key is COPIED up as a separator. The key stays in the leaf too.' },
      aside: [
        { kind: 'practice', text: `The 50/50 leaf split shown here is the default, but for append-only keys it is wasteful. InnoDB splits an increasing-key page roughly <b>15/16</b> full instead of in half, so a monotonic <code>AUTO_INCREMENT</code> index stays densely packed as it grows rightward.` },
        { kind: 'tryit', text: `Provoke a cascade yourself: create a tiny index, insert strictly increasing keys, and watch the height step up via <code>pgstatindex</code>'s <code>tree_level</code> in Postgres — it climbs exactly at the inserts that split a full root.` },
      ],
      changes: ['+ leaf splits into two', '~ new key placed in a half', '+ separator key copied up'],
      metrics: { height: 3, splits: 1, pages: 8, fanout: 4 },
      scene: { view: 'leaf-split', note: 'The full leaf splits; its separator key is copied up to the parent.' },
    },
    { // 2 — PROBLEM
      chapter: 'problem', short: 'Parent full',
      title: 'But the parent has no room either',
      body: [
        `The separator has to be inserted into the parent — an internal node. But in our tree that parent is <span class="term">already full</span>. The push-up that fixed the leaf has just moved the overflow up one level.`,
        `This is the key insight about splits: they are <b>recursive</b>. A split at one level can force a split at the level above it. The problem walks upward, parent by parent, until it finds a node with free space — or runs out of tree.`,
      ],
      callout: { kind: 'warn', text: 'Inserting the separator overflows the parent. A split does not stop at one node — it can cascade up the tree, level by level.' },
      aside: [
        { kind: 'gotcha', text: `This recursion is why a single <code>INSERT</code> can be surprisingly expensive: one row can rewrite a leaf, its parent, a grandparent, and the root — several page writes, all logged to the <span class="term">WAL</span> — even though logically you only added one key.` },
        { kind: 'practice', text: `Engines bound the blast radius with latch coupling (crabbing): hold a parent's latch only until the child is known "safe" (not full), then release it. A full child keeps the parent latched, because the split may still need to modify it.` },
      ],
      metrics: { height: 3, splits: 1, pages: 8, fanout: 4 },
      scene: { view: 'parent-full', note: 'The separator overflows the parent — the split cascades upward.' },
    },
    { // 3 — TECHNIQUE
      chapter: 'technique', short: 'Internal split',
      title: 'An internal node splits — and moves its middle key up',
      body: [
        `The full internal node splits into two internal nodes. But here the rule is different from a leaf. The <b>middle</b> key does not stay — it <span class="term">moves</span> up into the grandparent to separate the two new halves.`,
        `That difference matters. Leaves hold the real data, so a separator is <em>copied</em> and the key is kept below. Internal nodes hold only routing keys, so the promoted key <em>moves</em> and is removed from both halves — there is no reason to keep a duplicate in a signpost.`,
      ],
      callout: { kind: 'tip', text: 'Internal split: the middle key MOVES up (removed from both halves). Compare leaf split, where the separator is COPIED up and kept.' },
      aside: [
        { kind: 'practice', text: `The copy-vs-move distinction is exactly what separates a B+ tree from a classic <b>B-tree</b>: a B-tree stores data in internal nodes too, so it always moves keys up. B+ trees keep all data in leaves (better range scans), so only internal separators move — leaf separators are copied.` },
        { kind: 'gotcha', text: `Promoting the middle key means an internal split, unlike a leaf split, removes a key from circulation at that level. Get the copy/move rule backwards and you either lose a routing key or duplicate real data — a classic B+ tree implementation bug.` },
      ],
      changes: ['+ internal node splits in two', '~ middle key promoted upward', '− middle key removed from halves'],
      metrics: { height: 3, splits: 2, pages: 9, fanout: 4 },
      scene: { view: 'internal-split', note: 'Internal split: the middle key moves up — it is not copied.' },
    },
    { // 4 — SOLUTION
      chapter: 'solution', short: 'Root split',
      title: 'The root splits — and the tree grows a level',
      body: [
        `The cascade reaches the top. The <b>root</b> itself is full, so it splits in two — and now there is no parent to receive the promoted middle key. So the tree creates one: a <span class="term">brand-new root</span> with a single separator and two children, sitting above everything that was there before.`,
        `This is the whole point. A root split is the <em>only</em> operation that increases a B+ tree's <b>height</b>. The tree grew from three levels to four — and it grew at the <b>top</b>, not the bottom. Every leaf is still exactly the same distance from the root, so the tree stays perfectly balanced.`,
      ],
      callout: { kind: 'insight', text: 'Splitting the root mints a new root above the old one. This is the sole way a B+ tree gets taller — and because it grows at the top, every leaf stays equidistant from the root.' },
      aside: [
        { kind: 'practice', text: `Growing at the top is what keeps real indexes shallow: with a fanout of a few hundred, a B+ tree holds ~100 rows at height 1, ~10,000 at height 2, and millions by height 3–4. Doubling the data adds a level only very occasionally — so lookups stay a handful of page reads.` },
        { kind: 'gotcha', text: `The new root is a structural change that must be <span class="term">WAL</span>-logged atomically with the splits beneath it. If a crash lands mid-cascade, recovery replays the whole operation from the log — a B+ tree is never left with a dangling, half-grown root on disk.` },
      ],
      changes: ['+ root splits in two', '+ a new root is created above', '~ height 3 → 4, still balanced'],
      metrics: { height: 4, splits: 3, pages: 11, fanout: 4 },
      scene: { view: 'root-split', note: 'A new root is born above the old one — the tree gains a level.' },
    },
    { // 5 — RECAP
      chapter: 'recap', short: 'Recap',
      title: 'Why B+ trees grow from the top',
      body: [
        `Put the rules together. An insert that overflows a leaf triggers a split; the split cascades upward only as far as the first node with free space. A <b>leaf</b> split <em>copies</em> its separator up; an <b>internal</b> split <em>moves</em> its middle key up; a <b>root</b> split creates a new root and adds a level.`,
        `Because new levels are only ever added at the very top, all leaves move down together and remain at equal depth. That is how a B+ tree guarantees the same short, balanced path to every row — no matter how many inserts it absorbs.`,
      ],
      callout: { kind: 'insight', text: 'Copy up at leaves · move up at internals · split the root to add a level. Growth happens at the top, so the tree is always balanced.' },
      aside: [
        { kind: 'gotcha', text: `"Grows only at the top" is why a B+ tree never needs a global rebuild to stay balanced — but it can still get <em>fragmented</em>. Deletes and random-key inserts leave sparse, out-of-order leaves, and only <code>REINDEX</code> restores the compact on-disk layout.` },
        { kind: 'tryit', text: `Contrast key shapes end-to-end: build one index on a sequential <code>bigint</code> and one on a random <code>uuid</code> v4 over the same rows, then compare sizes with <code>\\di+</code> in psql — the random index is larger and often taller from all the extra splits.` },
      ],
      metrics: { height: 4, splits: 3, pages: 11, fanout: 4 },
      scene: { view: 'recap', note: 'Splits cascade up; only a root split adds height; every leaf stays equidistant.' },
    },
  ],
};
