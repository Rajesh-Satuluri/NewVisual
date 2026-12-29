/* content/b-plus-tree-root-split.js — the "B+ Tree Split" lesson, as DATA.
   Same shape as content/dbms.js: each step is { chapter, short, title, body[],
   callout, changes?, metrics, scene }. `scene` is a view-snapshot consumed by
   db/b-plus-tree-root-split-scene.js. Rendered through the shared course shell.

   Focus: the CASCADING split that propagates up a B+ tree and — when it reaches
   a full root — splits the root and grows the tree by one level. A root split is
   the only event that ever increases a B+ tree's height. */

import { fmt } from '../db/learn-cards.js';

/* levels needed for `rows` keys when every page (leaf or internal) holds
   `fan` entries: a tree of h levels addresses fan^h rows, so h is the
   smallest power that reaches `rows`. Counted by loop, not log(), so exact
   powers never round the wrong way. */
const levels = (rows, fan) => { let h = 1, cap = fan; while (cap < rows) { cap *= fan; h++; } return h; };
const reach = (fan, h) => Math.pow(fan, h);

export const bPlusTreeRootSplitLesson = {
  id: 'b-plus-tree-root-split',
  title: 'B+ Tree Split',
  group: 'Storage Engine',
  summary: 'How a single insert can ripple all the way up a B+ tree — and why splitting the root is the one and only way the tree ever gets taller.',
  minutes: 12,
  level: 'advanced',
  metrics: ['height', 'splits', 'pages', 'fanout'],
  legend: ['read', 'write'],
  goals: [
    { text: 'Why an insert into a full path cannot simply be absorbed', step: 0 },
    { text: 'A leaf split copies its separator key up to the parent', step: 1 },
    { text: 'When the parent is also full, the split must cascade upward', step: 2 },
    { text: 'An internal split moves its middle key up — it is not copied', step: 3 },
    { text: 'Splitting the root mints a new root and adds a level', step: 4 },
    { text: 'Height grows with the logarithm of the row count', step: 5 },
  ],

  check: {
    q: `An index holds 50 million rows in 3 levels. One insert triggers a cascade that splits the root. Afterwards, how many page reads does a lookup of an old key, far from where the insert happened, take?`,
    answer: 0,
    options: [
      { text: '4: every leaf is now one level deeper',
        why: 'Right. The new level appears above the old root, so the path from the root to every leaf grows by one at once, including leaves the insert never touched.' },
      { text: '3: only the path the insert travelled got longer, and the rest of the tree is unchanged',
        why: 'There is a single root above everything. Once it is new, every search starts there, so every path is one page longer, not just the one that split.' },
      { text: '3: the new level was added underneath the leaf that split, where the new key went',
        why: 'B+ trees never grow at the bottom. Splits only add siblings and push keys up; the extra level is the new root at the top.' },
      { text: '5: the leaf split and the root split each added a level, and a cascade adds one per node',
        why: 'Leaf and internal splits only widen a level. Only the root split adds height, and it adds exactly one level however long the cascade was.' },
    ],
  },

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
      beats: [
        { say: 'Insert 49. Like any insert, it starts as a search at the root: 49 falls between 30 and 60.', show: ['30·60·80', 'insert 49'], para: 0,
          fx: [{ pulse: '30·60·80' }, { tag: ['30·60·80', '30 ≤ 49 < 60'] }] },
        { say: 'Follow that pointer down to the parent 38 · 44 · 50. There, 49 falls between 44 and 50.', show: ['30·60·80', '38·44·50'], para: 0,
          fx: [{ fly: ['30·60·80', '38·44·50'], kind: 'read', label: '49' }] },
        { say: 'One more step down reaches the leaf 44 · 46 · 48, the only place 49 can go.', show: ['38·44·50', '44·46·48'], para: 0,
          fx: [{ fly: ['38·44·50', '44·46·48'], kind: 'read', label: '49' }] },
        { say: 'That leaf already holds three keys in three slots. It is full.', show: ['44·46·48', 'leaf · FULL'], para: 0,
          fx: [{ tag: ['44·46·48', 'FULL · 3/3'], tone: 'bad' }, { pulse: '44·46·48', tone: 'bad' }] },
        { say: 'So is its parent, and so is the root. Every node on the path is packed.', show: ['44·46·48', '38·44·50', '30·60·80', 'root · FULL', 'parent · FULL', 'leaf · FULL'], para: 0,
          fx: [{ sweep: ['44·46·48', '38·44·50', '30·60·80'] }] },
        { say: 'A node is a fixed-size page and cannot stretch. Something structural has to give.', show: ['insert 49', '44·46·48'], para: 1,
          fx: [{ pulse: 'insert 49', tone: 'bad' }] },
      ],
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
      beats: [
        { say: 'Four keys, 44 · 46 · 48 · 49, cannot fit in three slots, so the leaf splits in two.', show: ['44·46', '48·49'], para: 0,
          fx: [{ split: '44·46' }] },
        { say: 'The lower half, 44 · 46, stays in the original page.', show: ['44·46'], para: 0,
          fx: [{ tag: ['44·46', 'old page'] }, { grow: '44·46' }] },
        { say: '48 and the new key 49 go to a fresh right leaf. Each half is half full.', show: ['insert 49', '48·49'], para: 0,
          fx: [{ fly: ['insert 49', '48·49'], kind: 'write', label: '49' }, { grow: '48·49' }] },
        { say: 'The two leaves stay chained left to right, so range scans still walk them in order.', show: ['44·46', '48·49', 'still chained'], para: 0,
          fx: [{ draw: ['44·46', '48·49'], tone: 'good' }] },
        { say: 'The right leaf’s first key, 48, is copied up to the parent as the separator.', show: ['48·49', '38·44·50', 'copied up', 'parent must take 48'], para: 1,
          fx: [{ fly: ['48·49', '38·44·50'], kind: 'write', label: '48' }] },
        { say: 'Copied, not moved: 48 still lives in the leaf, because a B+ tree keeps every real key in a leaf.', show: ['48·49', 'separator COPIED'], para: 1,
          fx: [{ tag: ['48·49', '48 still here'], tone: 'good' }, { pulse: '48·49', tone: 'good' }] },
      ],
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
      beats: [
        { say: 'The separator 48 now has to go into the parent, an internal node.', show: ['48·49', '38 · 44 · 50', 'separator 48'], para: 0,
          fx: [{ fly: ['48·49', '38 · 44 · 50'], kind: 'write', label: '48' }] },
        { say: 'But the parent already holds 38 · 44 · 50. All three slots are used.', show: ['38 · 44 · 50'], para: 0,
          fx: [{ tag: ['38 · 44 · 50', 'FULL · 3/3'], tone: 'bad' }, { pulse: '38 · 44 · 50', tone: 'bad' }] },
        { say: 'In sorted order it would need four: 38 · 44 · 48 · 50.', show: ['#k38', '#k44', '#k48', '#k50', 'sorted, the parent needs'], para: 0,
          fx: [{ sweep: ['#k38', '#k44', '#k48', '#k50'] }] },
        { say: 'There is no fourth slot. The overflow has moved up one level.', show: ['#k48', 'NO FREE SLOT'], para: 0,
          fx: [{ pulse: '#k48', tone: 'bad' }, { tag: ['#k48', 'no slot'], tone: 'bad', below: true }] },
        { say: 'Splits are recursive: this parent must split too, and the problem keeps climbing until a node has room.', show: ['38 · 44 · 50', 'NO FREE SLOT', 'force a split at the level above'], para: 1,
          fx: [{ pulse: 'force a split at the level above', tone: 'warn' }] },
      ],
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
      beats: [
        { say: 'The parent now holds four keys, 38 · 44 · 48 · 50: one too many. It splits.', show: ['38·44·48·50'], para: 0,
          fx: [{ pulse: '38·44·48·50', tone: 'bad' }, { split: '38·44·48·50' }] },
        { say: 'Keys below the middle go to a left node (38). Keys above go to a right node (48 · 50).', show: ['38·44·48·50', '38', '48 · 50'], para: 0,
          fx: [{ fly: ['38·44·48·50', '38'], kind: 'write', label: '38' }, { fly: ['38·44·48·50', '48 · 50'], kind: 'write', label: '48 · 50' }, { grow: ['38', '48 · 50'] }] },
        { say: 'The middle key, 44, moves up into the grandparent to separate the two halves.', show: ['38·44·48·50', '30·60·80', '44  moves up'], para: 0,
          fx: [{ fly: ['38·44·48·50', '30·60·80'], kind: 'write', label: '44' }] },
        { say: 'Moved, not copied: 44 is in neither half. Left holds keys below 44, right holds keys above.', show: ['38', '48 · 50', 'keys < 44', 'keys > 44'], para: 1,
          fx: [{ tag: ['38', 'no 44'], tone: 'info', below: true }, { tag: ['48 · 50', 'no 44'], tone: 'info', below: true }] },
        { say: 'Internal nodes hold only routing keys, so a duplicate would be useless. Leaves copy; internal nodes move.', show: ['30·60·80', 'MOVES up'], para: 1,
          fx: [{ pulse: '30·60·80' }] },
      ],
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
      beats: [
        { say: '44 arrives at the root, 30 · 60 · 80, which was already full. Now it holds four keys.', show: ['30·44·60·80'], para: 0,
          fx: [{ tag: ['30·44·60·80', 'FULL + 1'], tone: 'bad', below: true }, { pulse: '30·44·60·80', tone: 'bad' }] },
        { say: 'The root splits like any internal node: 30 · 44 to the left, 80 to the right.', show: ['30·44·60·80', '30 · 44', '80'], para: 0,
          fx: [{ split: '30·44·60·80' }, { fly: ['30·44·60·80', '30 · 44'], kind: 'write', label: '30 · 44' }, { fly: ['30·44·60·80', '80'], kind: 'write', label: '80' }] },
        { say: 'Its middle key, 60, has no parent to go to. So the tree creates a brand-new root to hold it.', show: ['30·44·60·80', '60', 'NEW ROOT'], para: 0,
          fx: [{ fly: ['30·44·60·80', '60'], kind: 'write', label: '60' }, { grow: '60' }] },
        { say: 'The new root has one key and two children: the two halves of the old root.', show: ['60', '30 · 44', '80'], para: 0,
          fx: [{ draw: ['60', '30 · 44'], tone: 'good' }, { draw: ['60', '80'], tone: 'good' }] },
        { say: 'The tree grew from three levels to four, and it grew at the top.', show: ['60', 'height 3 → 4'], para: 1,
          fx: [{ pulse: 'height 3 → 4' }, { tag: ['60', '+1 level'], tone: 'good' }] },
        { say: 'Every leaf moved down together, so all of them are still the same distance from the root.', show: ['#lf0', '#lf1', '#lf2', '#lf3', '#lf4', '#lf5', '#lf6', '#lf7', 'every leaf still at the same depth'], para: 1,
          fx: [{ sweep: ['#lf0', '#lf1', '#lf2', '#lf3', '#lf4', '#lf5', '#lf6', '#lf7'] }] },
      ],
      scene: { view: 'root-split', note: 'A new root is born above the old one — the tree gains a level.' },
    },
    { // 5 — IN NUMBERS
      chapter: 'numbers', short: 'In numbers',
      title: 'How rarely the root splits',
      body: [
        `Each level multiplies what the tree can address by its <span class="term">fanout</span>, the number of children a page holds. With fanout <i>F</i>, a tree of <i>h</i> levels reaches <i>F</i><sup><i>h</i></sup> rows, so height is the smallest <i>h</i> with <i>F</i><sup><i>h</i></sup> ≥ rows: it grows with the <b>logarithm</b> of the data.`,
        `That is why root splits are rare. After one, the data has to grow by a factor of <i>F</i> before the next. Push the row count up and watch the height barely move; drop the fanout (wide keys, small pages) and watch it climb.`,
      ],
      callout: { kind: 'insight', text: 'Height ≈ log_F(rows). With hundreds of entries per page, three or four levels cover billions of rows, and each extra level costs one page read per lookup.' },
      calc: {
        title: 'Tree height from row count and fanout',
        intro: `Fanout is the number of entries a page actually holds (capacity × fill). A few hundred is typical for an 8&nbsp;KB page of small keys; wide or text keys push it down.`,
        inputs: [
          { id: 'rows', label: 'Rows in the index', min: 1000, max: 10000000000, value: 20000000, log: true, step: 1 },
          { id: 'fan', label: 'Fanout (entries per page)', min: 16, max: 1000, value: 300, log: true, step: 1 },
        ],
        outputs: [
          { label: 'Tree height', value: v => levels(v.rows, v.fan), fmt: n => `${n} levels`, hint: '= page reads per lookup' },
          { label: 'Leaf pages', value: v => Math.ceil(v.rows / v.fan), fmt: fmt.big },
          { label: 'Rows before the next root split', value: v => reach(v.fan, levels(v.rows, v.fan)) - v.rows, fmt: fmt.big,
            tone: v => reach(v.fan, levels(v.rows, v.fan)) / v.rows < 1.5 ? 'warn' : 'good', hint: 'then height + 1' },
          { label: 'Growth needed first', value: v => reach(v.fan, levels(v.rows, v.fan)) / v.rows, fmt: n => `${fmt.dec(n, n < 10 ? 1 : 0)}×` },
        ],
        bars: {
          title: 'Rows each height can hold, against your table',
          log: true, fmt: fmt.big,
          items: v => {
            const h = levels(v.rows, v.fan), out = [];
            for (let k = Math.max(1, h - 2); k <= h + 1; k++)
              out.push({ label: `${k} level${k > 1 ? 's' : ''}`, value: reach(v.fan, k), tone: k === h ? 'good' : k > h ? 'warn' : null });
            out.push({ label: 'your rows', value: v.rows, tone: 'violet' });
            return out;
          },
        },
        note: v => {
          const h = levels(v.rows, v.fan), cap = reach(v.fan, h);
          return `${fmt.big(v.rows)} rows at fanout ${fmt.int(v.fan)} need <b>${h} levels</b>, so a lookup reads ${h} pages. The root splits again only after about <b>${fmt.big(cap - v.rows)}</b> more rows (${fmt.dec(cap / v.rows, cap / v.rows < 10 ? 1 : 0)}× the data), and then every leaf moves one level deeper together.`;
        },
      },
      beats: [
        { say: 'Each level multiplies the reach by the fanout: one root, then F children, then F² grandchildren, and so on.', show: ['60', '30 · 44', '80'], para: 0,
          fx: [{ draw: ['60', '30 · 44'], tone: 'good' }, { draw: ['60', '80'], tone: 'good' }] },
        { say: 'Height rises only when the root itself splits, which happens after the data has grown by a factor of the fanout.', show: ['60', 'NEW ROOT', 'height 3 → 4'], para: 1,
          fx: [{ pulse: 'height 3 → 4' }, { tag: ['60', '× fanout reach'], tone: 'good' }] },
        { say: 'With hundreds of entries per page, three or four levels cover billions of rows. Try the sliders below.', show: ['#lf0', '#lf1', '#lf2', '#lf3', '#lf4', '#lf5', '#lf6', '#lf7'], para: 1,
          fx: [{ sweep: ['#lf0', '#lf1', '#lf2', '#lf3', '#lf4', '#lf5', '#lf6', '#lf7'], each: 120 }] },
      ],
      metrics: { height: 4, splits: 3, pages: 11, fanout: 4 },
      scene: { view: 'root-split', note: 'Each root split multiplies the tree’s reach by the fanout.' },
    },
    { // 6 — MISCONCEPTION
      chapter: 'myth', short: 'Misconception',
      title: '“The tree grows at the bottom”',
      myth: {
        wrong: 'When leaves fill up, the tree hangs new nodes beneath them, so the newest data sits deepest.',
        right: 'A B+ tree only gets taller at the top: a root split creates a new root, and every leaf stays at the same depth.',
        why: 'Splits only add a sibling beside a node and push one key up to its parent. The single place a new level can appear is above the old root, so every root-to-leaf path lengthens by exactly one at the same moment.',
      },
      body: [
        `The picture most people carry is a binary search tree, which really does grow downward: each new key hangs a fresh node under a leaf, and a bad insert order makes one branch far deeper than the rest.`,
        `A B+ tree never does that. A full node splits sideways into two, the overflow climbs to the parent, and only a split of the root itself adds height. That is why every lookup in a B+ tree costs the same number of page reads.`,
      ],
      callout: { kind: 'warn', text: 'Binary search trees grow at the leaves and can go lopsided. B+ trees grow at the root, so all leaves are always at the same depth.' },
      beats: [
        { say: 'The myth: when a leaf fills, a new level grows beneath it, the way a binary search tree grows.', show: ['#lf3'], para: 0,
          fx: [{ tag: ['#lf3', 'new level below?'], tone: 'bad', below: true }, { cross: '#lf3' }] },
        { say: 'That would leave some leaves deeper than others, and lookups would cost different numbers of page reads.', show: ['#lf0', '#lf1', '#lf2', '#lf3'], para: 0,
          fx: [{ pulse: '#lf3', tone: 'bad' }] },
        { say: 'In reality splits only widen a level and push a key up. The only new level ever created is a new root.', show: ['60', 'root split: +1 level'], para: 1,
          fx: [{ grow: '60' }, { pulse: 'root split: +1 level', tone: 'good' }] },
        { say: 'So every leaf moves down together, and all of them stay the same distance from the root.', show: ['#lf0', '#lf1', '#lf2', '#lf3', 'all leaves equidistant', 'B+ trees grow at the top'], para: 1,
          fx: [{ sweep: ['#lf0', '#lf1', '#lf2', '#lf3'] }] },
      ],
      metrics: { height: 4, splits: 3, pages: 11, fanout: 4 },
      scene: { view: 'recap', note: 'New levels appear only at the top; every leaf stays equidistant.' },
    },
    { // 7 — RECAP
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
      beats: [
        { say: 'Leaf split: two half-full leaves, and the right leaf’s first key is copied up. It stays in the leaf too.', show: ['leaf split: COPY', '#lf0', '#lf1'], para: 0,
          fx: [{ pulse: 'leaf split: COPY' }] },
        { say: 'Internal split: the middle key moves up and is removed from both halves.', show: ['internal split: MOVE', '30·44', '80'], para: 0,
          fx: [{ pulse: 'internal split: MOVE' }] },
        { say: 'Root split: there is no parent, so a new root is created and the tree gains a level.', show: ['root split: +1 level', '60'], para: 0,
          fx: [{ pulse: 'root split: +1 level' }, { grow: '60' }] },
        { say: 'A cascade climbs only until it meets a node with a free slot. Most inserts never split at all.', show: ['splits cascade only as needed'], para: 0,
          fx: [{ pulse: 'splits cascade only as needed' }] },
        { say: 'New levels appear only at the top, so every leaf stays at the same depth.', show: ['#lf0', '#lf1', '#lf2', '#lf3', 'all leaves equidistant', 'grow at the top'], para: 1,
          fx: [{ sweep: ['#lf0', '#lf1', '#lf2', '#lf3'] }] },
      ],
      scene: { view: 'recap', note: 'Splits cascade up; only a root split adds height; every leaf stays equidistant.' },
    },
  ],
};
