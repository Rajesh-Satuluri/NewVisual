/* content/b-plus-tree-insert.js — the "B+ Tree Insert" lesson, as DATA.
   Same shape as the other lessons: each step is { chapter, short, title,
   body[], callout, changes?, metrics, scene }. `scene` is a view-snapshot
   consumed by db/b-plus-tree-insert-scene.js. */

import { fmt } from '../db/learn-cards.js';

/* average leaf fill after loading keys in a given order (B+ tree folklore,
   well established): random keys with 50/50 splits settle near ln 2 ≈ 69%
   (Yao 1978); ascending keys with a naive 50/50 split strand every left half
   at 50%; engines that detect the rightmost split (Postgres, InnoDB) leave the
   left page full — Postgres to its leaf fillfactor of 90%. */
const PATTERN = {
  seq:   { name: 'ascending keys (rightmost-split aware)', fill: 0.9 },
  rand:  { name: 'random keys', fill: Math.LN2 },
  naive: { name: 'ascending keys with a naive 50/50 split', fill: 0.5 },
};
const PAGE_BYTES = 8192;
const leafPages = (rows, cap, fill) => Math.max(1, Math.ceil(rows / Math.max(1, Math.floor(cap * fill))));

export const bPlusTreeInsertLesson = {
  id: 'b-plus-tree-insert',
  title: 'B+ Tree Insert',
  group: 'Storage Engine',
  summary: 'How a new key finds its place in a B+ tree — and how a full leaf splits in two so the tree stays perfectly balanced, without ever growing taller than it must.',
  minutes: 12,
  level: 'intermediate',
  metrics: ['height', 'splits', 'pages', 'fanout'],
  legend: ['read', 'write'],
  goals: [
    { text: 'Every insert begins with the same search: descend to a leaf', step: 0 },
    { text: 'When the leaf has room, the key just slots into sorted order', step: 1 },
    { text: 'A full leaf cannot grow — it overflows and must split', step: 2 },
    { text: 'Splitting makes two half-full leaves and copies a separator up', step: 3 },
    { text: 'The parent absorbs the separator; the tree stays balanced', step: 4 },
    { text: 'Key order decides how full leaves end up, and so the index size', step: 5 },
  ],

  check: {
    q: `Two Postgres indexes on the same <code>bigint</code> column receive the same 10 million distinct values: one in increasing order, one in random order. The random-order index ends up about 30% larger. Why?`,
    answer: 2,
    options: [
      { text: 'Random order makes the tree taller, and every extra level of internal pages adds to the size of the index',
        why: 'Height grows only with the logarithm of the row count, and internal pages are well under 1% of the index. The extra size is in the leaves.' },
      { text: 'Every random insert stores its key twice, once in its leaf and once more as a separator in the parent',
        why: 'Only a split copies a key up, once per new leaf page, so separators are hundreds of times rarer than leaf entries in both indexes.' },
      { text: 'Random-key splits leave half-empty leaves that refill only partly: about 69% full instead of 90%',
        why: 'Right. Each 50/50 split leaves two half-full pages that random inserts top up only partly (≈ ln 2 on average), while ascending keys fill each left page before moving right. 0.9 / 0.69 ≈ 1.3.' },
      { text: 'Randomly ordered keys cannot be compressed by the engine, so each leaf entry takes more bytes',
        why: 'Both indexes hold the same 8-byte values with the same per-entry overhead; how big an entry is does not depend on the order it arrived in.' },
    ],
  },

  steps: [
    { // 0 — PROBLEM
      chapter: 'problem', short: 'Descend',
      title: 'Every insert starts as a search',
      body: [
        `Inserting into a B+ tree is never a guess about <em>where</em> a key goes — the structure decides. You run the ordinary search: start at the root, follow the child pointer whose key range contains your new key, and keep descending until you reach the one <span class="term">leaf</span> that should hold it.`,
        `Here we want to add <code>24</code>. The search lands on the middle leaf — the only place <code>24</code> belongs in sorted order. But that leaf is already <b>full</b>: three keys in three slots, with nowhere to put a fourth.`,
      ],
      callout: { kind: 'tip', text: 'An insert is a search that ends in a write. The tree, not the caller, chooses the target leaf — that is what keeps every key globally in order.' },
      aside: [
        { kind: 'practice', text: `The descent is cheap because the tree is shallow: with a fanout of a few hundred keys per page, a Postgres or InnoDB index of millions of rows is only 3–4 levels deep, so a lookup touches just 3–4 pages.` },
        { kind: 'tryit', text: `Watch the descent cost in Postgres: <code>EXPLAIN (ANALYZE, BUFFERS) SELECT * FROM t WHERE id = 24;</code> — the <code>Buffers: shared hit</code> count is roughly the number of index pages read on the way down.` },
      ],
      metrics: { height: 2, splits: 0, pages: 2, fanout: 4 },
      beats: [
        { say: 'Insert 24. Like every insert, it starts as a search at the root.', show: ['17 · 33', 'INSERT 24'], para: 0,
          fx: [{ pulse: '17 · 33' }, { tag: ['17 · 33', '17 ≤ 24 < 33'] }] },
        { say: '24 falls between the separators 17 and 33, so follow the middle child pointer down.', show: ['17 · 33', '20 · 26 · 31'], para: 0,
          fx: [{ fly: ['17 · 33', '20 · 26 · 31'], kind: 'read', label: '24' }] },
        { say: 'This leaf is the only place 24 can live and still keep every key in sorted order.', show: ['20 · 26 · 31', 'leaf chain'], para: 1,
          fx: [{ pulse: '20 · 26 · 31' }] },
        { say: 'But the leaf is already full: three keys in three slots.', show: ['20 · 26 · 31', 'target leaf is FULL'], para: 1,
          fx: [{ tag: ['20 · 26 · 31', 'FULL · 3/3'], tone: 'bad' }, { pulse: '20 · 26 · 31', tone: 'bad' }] },
      ],
      scene: { view: 'find', note: 'Descend to the leaf that must hold 24 — and find it already full.' },
    },
    { // 1 — SOLUTION (the easy case)
      chapter: 'solution', short: 'Room to spare',
      title: 'The easy case: the leaf has room',
      body: [
        `Most inserts are uneventful. If the target leaf still has a free slot, the key simply drops into its sorted position and the larger neighbours shift one place to the right inside the page. No pointers move, no parent is touched, nothing splits.`,
        `A leaf that holds up to three keys but currently holds two can absorb <code>24</code> directly, becoming <code>20 · 24 · 26</code>. One page write, and we are done.`,
      ],
      callout: { kind: 'insight', text: 'The common path is cheap: one page read to find the leaf, one page write to store the key. Splits are the exception, not the rule.' },
      aside: [
        { kind: 'gotcha', text: `Leaves are deliberately not packed to 100%. Postgres btree indexes default to <code>fillfactor = 90</code>, leaving ~10% of each leaf free so later inserts slot in without splitting — you can tune it with <code>CREATE INDEX ... WITH (fillfactor = 70)</code>.` },
        { kind: 'practice', text: `The "one page write" isn't really one write: the change is first recorded in the <span class="term">WAL</span> (write-ahead log) and only later flushed to the index page itself, so a crash mid-insert can be replayed.` },
      ],
      changes: ['~ shift neighbours right', '+ key stored in place', '= no split'],
      metrics: { height: 2, splits: 0, pages: 1, fanout: 4 },
      beats: [
        { say: 'The easy case: this leaf holds 20 and 26 and still has one free slot.', show: ['20 · 26 · ·', 'leaf: 1 free slot'], para: 0,
          fx: [{ tag: ['20 · 26 · ·', '1 slot free'], tone: 'good' }] },
        { say: 'In comes 24.', show: ['insert 24', '20 · 26 · ·'], para: 0,
          fx: [{ fly: ['insert 24', '20 · 26 · ·'], kind: 'write', label: '24' }] },
        { say: '26 shifts one place right inside the page and 24 drops into the gap: 20 · 24 · 26.', show: ['20 · 24 · 26'], para: 1,
          fx: [{ fly: ['20 · 26 · ·', '20 · 24 · 26'], kind: 'write' }, { grow: '20 · 24 · 26' }] },
        { say: 'One page read, one page write. No pointers move and nothing splits.', show: ['20 · 24 · 26', 'no split needed'], para: 1,
          fx: [{ tag: ['20 · 24 · 26', '1 read + 1 write'], tone: 'good' }] },
      ],
      scene: { view: 'simple', note: 'A leaf with a free slot just takes the key — neighbours shift right.' },
    },
    { // 2 — PROBLEM (overflow)
      chapter: 'problem', short: 'Overflow',
      title: 'A full page cannot simply grow',
      body: [
        `Back to the hard case. The target leaf already holds <code>20 · 26 · 31</code>, and <code>24</code> belongs right in the middle. Logically there are now four keys — but a leaf <em>is</em> a single fixed-size page, and a page cannot stretch to hold a fourth.`,
        `This is the moment that defines the whole algorithm. We can't overflow onto a neighbour (that would scramble the sorted order), and we can't make the page bigger. The leaf has to be <span class="term">split</span> into two.`,
      ],
      callout: { kind: 'warn', text: 'A leaf is one page of a fixed size. “Insert into a full leaf” has exactly one answer: split it, and push the tree’s shape to adjust.' },
      aside: [
        { kind: 'practice', text: `"Fixed-size page" is a concrete number: a PostgreSQL page is <b>8&nbsp;KB</b> by default and InnoDB's is <b>16&nbsp;KB</b>. A single row wider than fits on one page is pushed off-page (Postgres <span class="term">TOAST</span>), never by stretching the page.` },
        { kind: 'gotcha', text: `A split is not free — it turns one page write into several (two leaves plus the parent) and, under concurrency, must hold latches on all of them at once, so a storm of splits can become a write hotspot.` },
      ],
      metrics: { height: 2, splits: 0, pages: 1, fanout: 4 },
      beats: [
        { say: 'Back to the hard case. A leaf is one fixed-size page with exactly three key slots.', show: ['cube:0', 'leaf holds 3'], para: 0,
          fx: [{ tag: ['cube:0', '3 slots'], below: true }] },
        { say: 'Sorted order puts 24 between 20 and 26, which makes four keys.', show: ['20', '24', '26', '31'], para: 0,
          fx: [{ sweep: ['20', '24', '26', '31'] }] },
        { say: 'There is no fourth slot, and a page cannot stretch.', show: ['24', 'no slot', 'OVERFLOW'], para: 1,
          fx: [{ pulse: '24', tone: 'bad' }, { tag: ['24', 'no room'], tone: 'bad' }] },
        { say: 'Spilling onto a neighbour would break the sort order. The only way out is to split the leaf in two.', show: ['the only way to make room'], para: 1 },
      ],
      scene: { view: 'overflow', note: 'Four keys, three slots — the page overflows and must split.' },
    },
    { // 3 — TECHNIQUE (the split)
      chapter: 'technique', short: 'Split',
      title: 'Split the leaf, copy a separator up',
      body: [
        `Take the four sorted keys <code>20 · 24 · 26 · 31</code> and divide them down the middle into two half-full leaves: <code>20 · 24</code> on the left and <code>26 · 31</code> on the right. Both new leaves stay in the <b>leaf chain</b> — the sibling pointer is re-linked so a range scan still walks left-to-right across them.`,
        `Now the parent needs a way to tell the two apart. We take the first key of the right leaf, <code>26</code>, and <b>copy</b> it up into the parent as a new <span class="term">separator</span>. Note <em>copy</em>, not move: in a B+ tree every real key lives in a leaf, so <code>26</code> remains in the right leaf and also appears upstairs purely as a signpost.`,
      ],
      callout: { kind: 'insight', text: 'Leaf split = two half-full leaves + one separator key copied up. The copy (not move) is the defining difference from a classic B-tree, where the key would move up and leave the leaf.' },
      aside: [
        { kind: 'practice', text: `A naive split is 50/50, but for <em>monotonically increasing</em> keys that wastes half of every page. InnoDB detects sequential inserts and splits roughly <b>15/16</b> full instead, keeping right-growing indexes (e.g. an <code>AUTO_INCREMENT</code> PK) densely packed.` },
        { kind: 'gotcha', text: `Repeated random-key splits leave leaves half-empty and physically out of order on disk — <span class="term">fragmentation</span>. Range scans then touch more pages than the data warrants, and only a rebuild (<code>REINDEX</code>) restores density.` },
      ],
      changes: ['+ split into 2 leaves', '~ re-link leaf chain', '+ separator 26 copied up'],
      metrics: { height: 2, splits: 1, pages: 3, fanout: 4 },
      beats: [
        { say: 'Split the overfull leaf down the middle. 20 and 24 stay in the original page…', show: ['20 · 24', 'left half'], para: 0,
          fx: [{ split: '20 · 24' }, { grow: '20 · 24' }] },
        { say: '…and 26 and 31 move to a brand-new right leaf, so each half is half full.', show: ['20 · 24', '26 · 31', 'right half'], para: 0,
          fx: [{ fly: ['20 · 24', '26 · 31'], kind: 'write', label: '26 · 31' }, { grow: '26 · 31' }] },
        { say: 'The leaf chain is re-linked, left to right, so range scans still walk keys in order.', show: ['20 · 24', '26 · 31'], para: 0,
          fx: [{ draw: ['20 · 24', '26 · 31'], tone: 'good' }] },
        { say: 'The right leaf’s first key, 26, is copied up to the parent as the new separator.', show: ['26 · 31', '17 · 33', 'copy 26 up'], para: 1,
          fx: [{ fly: ['26 · 31', '17 · 33'], kind: 'write', label: '26' }] },
        { say: 'Copied, not moved: 26 still lives in the right leaf, because a B+ tree keeps all data in its leaves.', show: ['26 · 31', '26 is COPIED'], para: 1,
          fx: [{ tag: ['26 · 31', '26 still here'], tone: 'good' }, { pulse: '26 · 31', tone: 'good' }] },
      ],
      scene: { view: 'split', note: 'Four keys become two leaves of two; 26 is copied up as the separator.' },
    },
    { // 4 — TECHNIQUE (parent absorbs)
      chapter: 'technique', short: 'Parent absorbs',
      title: 'The parent takes the separator in',
      body: [
        `The parent gains one entry: the separator <code>26</code> and the pointer to the new right leaf. It had a free slot, so it simply accepts them — <code>17 · 33</code> becomes <code>17 · 26 · 33</code>, now pointing at four leaves instead of three. Crucially, the tree is <b>still two levels tall</b>. A leaf split does not, by itself, make the tree deeper.`,
        `That is the elegance of the design: growth is absorbed sideways, by widening a level, far more often than downward. Only when a split reaches a parent that is <em>also</em> full does the split cascade upward — and if it cascades all the way to a full root, the tree finally gains a level. That root split is its own story.`,
      ],
      callout: { kind: 'tip', text: 'A split pushes one separator up one level. Usually the parent has room and height is unchanged; a cascade to a full root is the only thing that ever makes a B+ tree taller.' },
      aside: [
        { kind: 'gotcha', text: `With a sequential primary key (<code>SERIAL</code>, <code>AUTO_INCREMENT</code>), every insert lands in the <b>rightmost</b> leaf — a single hot page that every writer contends for. It keeps the index compact but can bottleneck insert throughput under high concurrency.` },
        { kind: 'tryit', text: `Compare key shapes in your own schema: a <code>bigint</code> sequence fills the index left-to-right and densely, while a random <code>uuid</code> (v4) primary key scatters inserts across every leaf — causing far more splits and a larger, more fragmented index.` },
      ],
      changes: ['+ parent gains separator + pointer', '= height unchanged', '→ cascades only if parent full'],
      metrics: { height: 2, splits: 1, pages: 3, fanout: 5 },
      beats: [
        { say: 'The parent had a free slot, so it absorbs the separator: 17 · 26 · 33.', show: ['17 · 26 · 33', 'parent gains separator'], para: 0,
          fx: [{ grow: '17 · 26 · 33' }, { tag: ['17 · 26 · 33', '+ 26'], tone: 'good' }] },
        { say: 'It also gains a child pointer to the new right leaf.', show: ['17 · 26 · 33', '26 · 31'], para: 0,
          fx: [{ draw: ['17 · 26 · 33', '26 · 31'], tone: 'good' }] },
        { say: 'Searches now route four ways: below 17, 17 to 26, 26 to 33, and 33 and up.', show: ['5 · 11', '20 · 24', '26 · 31', '40 · 52'], para: 0,
          fx: [{ sweep: ['5 · 11', '20 · 24', '26 · 31', '40 · 52'] }] },
        { say: 'Every leaf is still exactly two levels down. The height did not change.', show: ['still 2 levels', 'height unchanged'], para: 1,
          fx: [{ pulse: 'height unchanged', tone: 'good' }] },
        { say: 'Had the root been full too, it would have split as well. That cascade is the only way a B+ tree grows taller.', show: ['17 · 26 · 33', 'the root had a free slot'], para: 1,
          fx: [{ pulse: '17 · 26 · 33', tone: 'warn' }] },
      ],
      scene: { view: 'parent', note: 'The root absorbs 26 with room to spare — still two levels tall.' },
    },
    { // 5 — IN NUMBERS
      chapter: 'numbers', short: 'In numbers',
      title: 'How full the leaves end up',
      body: [
        `Every leaf split leaves two pages that are only half full. What happens next depends on the <b>order</b> keys arrive in. Random keys top those halves back up only partly: on average a leaf settles near <b>69% full</b> (ln&nbsp;2). Ascending keys always hit the rightmost leaf, so a naive 50/50 split strands every left half at 50%; real engines spot this and leave the left page full (about 90% in Postgres).`,
        `Fill decides how many leaf pages the same rows need, and since each split adds exactly one leaf, how many splits the load performs. Change the key pattern and the row count and watch the page count follow.`,
      ],
      callout: { kind: 'insight', text: 'Fewer, fuller leaves mean a smaller index, fewer splits and fewer pages per range scan. The order you insert in is a storage decision.' },
      calc: {
        title: 'Loading rows into a B+ tree index',
        intro: `Assumes an <b>8&nbsp;KB</b> page holding about <b>400</b> small keys (8-byte key plus row pointer and overhead), as for a <code>bigint</code> index. Fill figures are the standard long-run averages.`,
        inputs: [
          { id: 'rows', label: 'Rows inserted', min: 1000, max: 1000000000, value: 10000000, log: true, step: 1 },
          { id: 'cap', label: 'Keys that fit in a leaf page', min: 20, max: 800, value: 400, step: 10 },
          { id: 'pat', label: 'Key order', value: 'rand', options: [
            { label: 'Ascending', value: 'seq' }, { label: 'Random', value: 'rand' }, { label: 'Ascending, naive split', value: 'naive' } ] },
        ],
        outputs: [
          { label: 'Average leaf fill', value: v => PATTERN[v.pat].fill, fmt: n => fmt.pct(n, 0),
            tone: v => PATTERN[v.pat].fill >= 0.85 ? 'good' : PATTERN[v.pat].fill >= 0.65 ? 'warn' : 'bad', hint: 'keys stored ÷ slots' },
          { label: 'Leaf pages', value: v => leafPages(v.rows, v.cap, PATTERN[v.pat].fill), fmt: fmt.big },
          { label: 'Leaf splits', value: v => leafPages(v.rows, v.cap, PATTERN[v.pat].fill) - 1, fmt: fmt.big, hint: 'one new leaf per split' },
          { label: 'Leaf level on disk', value: v => leafPages(v.rows, v.cap, PATTERN[v.pat].fill) * PAGE_BYTES, fmt: fmt.bytes },
        ],
        bars: {
          title: 'Leaf pages needed for the same rows',
          fmt: fmt.big,
          items: v => [
            { label: 'Ascending · ~90% full', value: leafPages(v.rows, v.cap, PATTERN.seq.fill), tone: 'good' },
            { label: 'Random · ~69% full', value: leafPages(v.rows, v.cap, PATTERN.rand.fill), tone: 'warn' },
            { label: 'Naive split · 50% full', value: leafPages(v.rows, v.cap, PATTERN.naive.fill), tone: 'bad' },
          ],
        },
        note: v => {
          const p = PATTERN[v.pat], n = leafPages(v.rows, v.cap, p.fill), best = leafPages(v.rows, v.cap, PATTERN.seq.fill);
          const extra = n / best - 1;
          return `With <b>${p.name}</b>, leaves end about <b>${fmt.pct(p.fill, 0)}</b> full: ${fmt.big(v.rows)} rows need <b>${fmt.big(n)}</b> leaf pages (${fmt.bytes(n * PAGE_BYTES)}) after <b>${fmt.big(n - 1)}</b> splits` +
            (extra > 0.005 ? `, about <b>${fmt.pct(extra, 0)}</b> more than an ascending load.` : `, the densest of the three.`);
        },
      },
      beats: [
        { say: 'After this split every leaf holds 2 keys in 3 slots: 67% full, right around where random inserts settle on average.', show: ['5 · 11', '20 · 24', '26 · 31', '40 · 52'], para: 0,
          fx: [{ sweep: ['5 · 11', '20 · 24', '26 · 31', '40 · 52'] }, { tag: ['20 · 24', '2 / 3 full'], tone: 'warn' }] },
        { say: 'Each split added exactly one leaf page, so the number of splits is the number of leaves minus one.', show: ['20 · 24', '26 · 31', 'parent gains separator'], para: 1,
          fx: [{ tag: ['26 · 31', '+1 page per split'], tone: 'info' }] },
        { say: 'Fuller leaves mean fewer pages for the same rows. Switch the key order below and compare.', show: ['5 · 11', '20 · 24', '26 · 31', '40 · 52', 'still 2 levels'], para: 1,
          fx: [{ pulse: ['5 · 11', '20 · 24', '26 · 31', '40 · 52'] }] },
      ],
      metrics: { height: 2, splits: 1, pages: 3, fanout: 5 },
      scene: { view: 'parent', note: 'Every leaf here is 2 of 3 slots full; key order sets the long-run fill.' },
    },
    { // 6 — MISCONCEPTION
      chapter: 'myth', short: 'Misconception',
      title: '“A split moves the key up”',
      myth: {
        wrong: 'When a leaf splits, its middle key moves up into the parent and leaves the leaf.',
        right: 'A leaf split copies the separator up: the key stays in the right leaf and the parent only gets a signpost. Only an internal-node split moves its middle key up.',
        why: 'All data lives in the leaves, and range scans walk the leaf chain, so every key must stay there. Internal keys are routers only, so when an internal node splits its middle key can move up without losing anything.',
      },
      body: [
        `The belief comes from the classic <b>B-tree</b>, where every node stores data and a split really does lift the middle key out of the node. Textbook pictures of “promoting the median” make it feel universal.`,
        `In a B+ tree the leaves are the data. If <code>26</code> left its leaf, a range scan along the leaf chain would skip it and the row would vanish from every query that does not pass through the parent. So the leaf keeps <code>26</code> and the parent gets a copy whose only job is routing.`,
      ],
      callout: { kind: 'warn', text: 'Leaf split: copy up, key stays. Internal split: move up, key leaves. Mixing the two either loses data or duplicates a router.' },
      beats: [
        { say: 'The myth: the split lifts 26 out of the leaf and moves it into the parent.', show: ['26 · 31', '17 · 33'], para: 0,
          fx: [{ fly: ['26 · 31', '17 · 33'], kind: 'bad', label: '26 moves?' }, { cross: '26 · 31' }] },
        { say: 'Then a range scan along the leaf chain would go from 24 straight to 31 and never see 26.', show: ['20 · 24', '26 · 31'], para: 1,
          fx: [{ draw: ['20 · 24', '26 · 31'], tone: 'warn' }, { tag: ['26 · 31', 'scan needs 26 here'], tone: 'bad' }] },
        { say: 'What really happens: 26 is copied. The leaf keeps it, and the parent gets a signpost.', show: ['26 · 31', '17 · 33', 'copy 26 up', '26 is COPIED'], para: 1,
          fx: [{ fly: ['26 · 31', '17 · 33'], kind: 'write', label: '26' }, { tag: ['26 · 31', '26 still here'], tone: 'good' }] },
        { say: 'Only an internal-node split moves its middle key, because up there a key was only ever a router.', show: ['17 · 33'], para: 0,
          fx: [{ pulse: '17 · 33' }] },
      ],
      metrics: { height: 2, splits: 1, pages: 3, fanout: 5 },
      scene: { view: 'split', note: 'Leaf split: 26 is copied up and stays in the leaf.' },
    },
    { // 7 — RECAP
      chapter: 'recap', short: 'Recap',
      title: 'Insert, in one breath',
      body: [
        `The whole algorithm: <b>descend</b> to the leaf, <b>insert</b> the key in sorted order; if the leaf is full, <b>split</b> it into two half-full leaves, re-link the chain, and <b>copy</b> the middle separator up into the parent — cascading only if the parent is full too.`,
        `Because splitting always produces two leaves at the same depth, every leaf in the tree stays on the same level. The B+ tree repairs its own balance on the way up from every insert, which is exactly why lookups stay a fixed, tiny number of page reads no matter how much data you pour in.`,
      ],
      callout: { kind: 'insight', text: 'Inserts keep the tree balanced automatically: same-depth leaves in, same-depth leaves out. You never rebalance a B+ tree by hand.' },
      aside: [
        { kind: 'practice', text: `This self-balancing is why ordered, sequential IDs are the usual advice for primary keys. Random <span class="term">UUID v4</span> keys defeat the rightmost-leaf optimization and dirty many pages per insert; <b>UUID v7</b> (time-ordered) was standardized partly to restore sequential, index-friendly inserts.` },
        { kind: 'gotcha', text: `"Always balanced" doesn't mean "always compact": heavy insert/delete churn still leaves pages sparse over time. In Postgres you reclaim that space with <code>REINDEX</code> (or <code>REINDEX CONCURRENTLY</code> to avoid locking out writers).` },
      ],
      metrics: { height: 2, splits: 1, pages: 3, fanout: 5 },
      beats: [
        { say: 'Descend: search from the root to the one leaf the key belongs in.', show: ['descend to the leaf', '17 · 26 · 33', '20 · 24'], para: 0,
          fx: [{ fly: ['17 · 26 · 33', '20 · 24'], kind: 'read', label: '24' }] },
        { say: 'Insert in sorted order. If the leaf has room, that is the whole job.', show: ['insert in sorted order', '20 · 24'], para: 0,
          fx: [{ pulse: '20 · 24' }] },
        { say: 'Full? Split it into two half-full leaves.', show: ['full → split the leaf', '20 · 24', '26 · 31'], para: 0,
          fx: [{ split: '20 · 24' }] },
        { say: 'Copy the right leaf’s first key up as a separator.', show: ['copy separator up', '26 · 31', '17 · 26 · 33'], para: 1,
          fx: [{ fly: ['26 · 31', '17 · 26 · 33'], kind: 'write', label: '26' }] },
        { say: 'Every leaf stays at the same depth: balanced, sorted and chained, with no rebalancing by hand.', show: ['leaves stay same depth', 'every leaf still at the same depth'], para: 1,
          fx: [{ sweep: ['5 · 11', '20 · 24', '26 · 31', '40 · 52'] }] },
      ],
      scene: { view: 'recap', note: 'Descend · insert sorted · split if full · copy separator up — always balanced.' },
    },
  ],
};
