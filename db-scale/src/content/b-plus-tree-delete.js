/* content/b-plus-tree-delete.js — the "B+ Tree Delete" lesson, as DATA.
   Same shape as content/dbms.js: each step is { chapter, short, title, body[],
   callout, changes?, metrics, scene }. `scene` is a view-snapshot consumed by
   db/b-plus-tree-delete-scene.js. */

import { fmt } from '../db/learn-cards.js';

/* lazy reclamation, Postgres-style: no borrow/merge on delete; VACUUM can
   only unlink a leaf once it is COMPLETELY empty, and the index file never
   shrinks until a rebuild. A leaf starts with PER keys (≈ 75% of CAP). */
const CAP = 400, PER = 300, PAGE_BYTES = 8192;
const before = v => Math.ceil(v.rows / PER);
const live = v => v.rows * (1 - v.del / 100);
const linkedScattered = v => Math.max(1, Math.round(before(v) * (1 - Math.pow(v.del / 100, PER))));
const linkedRange = v => Math.max(1, before(v) - Math.floor(v.rows * (v.del / 100) / PER));
const linked = v => v.pat === 'range' ? linkedRange(v) : linkedScattered(v);
const compact = v => Math.max(1, Math.ceil(live(v) / PER));
const fill = v => live(v) / (linked(v) * CAP);

export const bPlusTreeDeleteLesson = {
  id: 'b-plus-tree-delete',
  title: 'B+ Tree Delete',
  group: 'Storage Engine',
  summary: 'Removing a key is the easy part — keeping the tree balanced is the real work. How a B+ tree borrows from a neighbour or merges two nodes when a leaf runs too empty.',
  minutes: 12,
  level: 'advanced',
  metrics: ['height', 'fillFactor', 'pages', 'fanout'],
  legend: ['read', 'write'],
  goals: [
    { text: 'Delete begins with the same root-to-leaf search', step: 0 },
    { text: 'If the leaf stays at least half full, just remove the key', step: 1 },
    { text: 'Dropping below the minimum fill is an underflow', step: 2 },
    { text: 'Borrow a key from a sibling that has one to spare', step: 3 },
    { text: 'Otherwise merge two nodes and pull the separator down', step: 4 },
    { text: 'Engines that skip merging leave deleted space behind until a rebuild', step: 5 },
  ],

  check: {
    q: `A <code>logs</code> table has an index on <code>created_at</code> holding 100 million rows. A nightly job deletes the oldest 90%. The engine never merges leaves on delete (like Postgres). After <code>VACUUM</code>, what is true of the index?`,
    answer: 3,
    options: [
      { text: 'It has shrunk on disk to about a tenth of its old size, because the deleted entries are gone',
        why: 'VACUUM removes the entries and recycles the pages inside the file, but a B-tree index file does not give space back to the OS until it is rebuilt.' },
      { text: 'Every leaf is now about 10% full, so a scan of the remaining rows reads ten times too many pages',
        why: 'That is what scattered deletes do. A delete by date removes a contiguous key range, which empties whole leaves instead of thinning all of them.' },
      { text: 'Leaves were merged on the fly and the tree lost levels, so lookups now read fewer pages',
        why: 'The question says the engine never merges on delete, and even Postgres keeps the old height until a rebuild, so lookups cost the same.' },
      { text: 'Whole leaves emptied and were recycled, but the file kept its size',
        why: 'Right. A range delete empties entire leaves; VACUUM unlinks them so scans skip them and reuses them for new keys, yet the file stays the same size until REINDEX.' },
    ],
  },

  steps: [
    { // 0 — PROBLEM
      chapter: 'problem', short: 'Find it',
      title: 'Deletion starts as a search',
      body: [
        `Every key lives in a <b>leaf</b> of a B+ tree, so a delete begins exactly like a lookup: descend from the root, following separator keys down to the one leaf that could hold the target. Here we remove <code>37</code>, which lives in the leaf <code>[30, 37]</code>.`,
        `The removal itself is trivial — strike the key from the leaf. The danger is what it leaves behind: a B+ tree promises every node (except the root) is at least <span class="term">half full</span>, and that every leaf sits at the <em>same</em> depth. Delete carelessly and you break both.`,
      ],
      callout: { kind: 'insight', text: 'Keys only ever live in leaves, so a delete always targets a leaf. The hard part is repairing the balance invariant afterwards.' },
      aside: [
        { kind: 'practice', text: `In practice a SQL <code>DELETE</code> in Postgres doesn't immediately remove the index entry at all — it only marks the row dead (MVCC), and the index tuple lingers until <span class="term">VACUUM</span> cleans it up. The crisp "strike the key" shown here is the storage-engine view, not the transaction's.` },
        { kind: 'gotcha', text: `Deletes take the same root-to-leaf latches as inserts. Under concurrency the engine uses <b>latch coupling</b> (crabbing) — hold the child latch before releasing the parent — so a concurrent reader never sees a half-updated path.` },
      ],
      metrics: { height: 3, fillFactor: 72, pages: 3, fanout: 4 },
      beats: [
        { say: 'Delete 37. Keys live only in leaves, so the delete starts as a search from the root.', show: ['11 · 30 · 42', 'delete key 37'], para: 0,
          fx: [{ pulse: '11 · 30 · 42' }, { tag: ['11 · 30 · 42', '30 ≤ 37 < 42'] }] },
        { say: '37 falls between the separators 30 and 42, so follow that pointer down.', show: ['11 · 30 · 42', '30 · 37'], para: 0,
          fx: [{ fly: ['11 · 30 · 42', '30 · 37'], kind: 'read', label: '37' }] },
        { say: 'The leaf 30 · 37 is the only place 37 can be. Found it.', show: ['30 · 37', 'target leaf'], para: 0,
          fx: [{ pulse: '30 · 37' }, { tag: ['30 · 37', 'found 37'], tone: 'good' }] },
        { say: 'Removing it is trivial. The danger is the rule: every leaf must keep at least 2 keys.', show: ['3 · 5', '11 · 14 · 19', '30 · 37', '42 · 55 · 66', 'min 2 keys'], para: 1,
          fx: [{ sweep: ['3 · 5', '11 · 14 · 19', '30 · 37', '42 · 55 · 66'] }] },
        { say: 'And every leaf must stay at the same depth. A careless delete breaks both.', show: ['30 · 37', 'same depth'], para: 1,
          fx: [{ tag: ['30 · 37', 'only 2 keys'], tone: 'warn' }] },
      ],
      scene: { view: 'find', note: 'Descend root → leaf to locate the key marked for removal.' },
    },
    { // 1 — SOLUTION
      chapter: 'solution', short: 'Simple delete',
      title: 'When the leaf stays healthy',
      body: [
        `Take an easier case first: delete <code>19</code> from the leaf <code>[11, 14, 19]</code>. After removal the leaf is <code>[11, 14]</code> — still at or above the minimum fill. Nothing else has to change.`,
        `Even if the removed value also appears as a <b>separator</b> higher up, that copy is only a <em>router</em>: it still steers searches to the correct side, so it can be left in place. A delete that keeps every node half full is the common, cheap path.`,
      ],
      callout: { kind: 'tip', text: 'If the leaf is still ≥ half full after removal, you are done. Separator copies above are routers — they need not match a live key.' },
      aside: [
        { kind: 'practice', text: `Real-world B+ trees lean on exactly this cheap path. PostgreSQL's btree does <em>not</em> rebalance on delete at all: it removes the entry and leaves the page as-is, accepting sparse leaves rather than paying for borrow/merge on every deletion.` },
        { kind: 'tryit', text: `See the sparse leaves pile up: delete a big range of rows from an indexed column, then compare the on-disk index size before and after with <code>\\di+</code> in psql — it won't shrink until you <code>REINDEX INDEX CONCURRENTLY your_idx;</code>.` },
      ],
      changes: ['− key 19 removed from leaf', '~ leaf still ≥ min fill', '= no restructuring'],
      metrics: { height: 3, fillFactor: 70, pages: 1, fanout: 4 },
      beats: [
        { say: 'An easier case first: delete 19 from the leaf 11 · 14 · 19.', show: ['11 · 14 · 19', 'before'], para: 0,
          fx: [{ pulse: '11 · 14 · 19' }] },
        { say: 'Strike 19 from the leaf. Two keys remain: 11 · 14.', show: ['11 · 14 · 19', '11 · 14', 'remove 19'], para: 0,
          fx: [{ fly: ['11 · 14 · 19', '11 · 14'], kind: 'write', label: '−19' }, { grow: '11 · 14' }] },
        { say: 'Two keys is still at the minimum, so the leaf is legal. Nothing else changes.', show: ['11 · 14', 'still ≥ min'], para: 0,
          fx: [{ tag: ['11 · 14', '2 keys ≥ min'], tone: 'good' }] },
        { say: 'A separator copy in the parent would only be a router. It can stay even after its key is gone.', show: ['11 · 30 · 42'], para: 1,
          fx: [{ pulse: '11 · 30 · 42' }, { tag: ['11 · 30 · 42', 'untouched'], tone: 'good' }] },
        { say: 'One leaf rewritten, no restructuring. This is the common, cheap path.', show: ['11 · 14', 'NO RESTRUCTURING'], para: 1,
          fx: [{ pulse: '11 · 14', tone: 'good' }] },
      ],
      scene: { view: 'simple', note: 'Leaf stays at least half full — remove the key in place and stop.' },
    },
    { // 2 — PROBLEM
      chapter: 'problem', short: 'Underflow',
      title: 'Falling below the minimum',
      body: [
        `Now the hard case. Delete <code>37</code> from <code>[30, 37]</code> and the leaf becomes <code>[30]</code> — a single key, <b>below</b> the minimum fill for this order. That is an <span class="term">underflow</span>.`,
        `An under-full node wastes space, and left unchecked the tree degrades toward a thin, deep, unbalanced shape — the very thing the B+ tree exists to prevent. The node cannot simply stay as it is; the structure has to borrow or merge to restore the invariant.`,
      ],
      callout: { kind: 'warn', text: 'A leaf with fewer than ⌈order/2⌉ keys violates the B+ invariant. Underflow must be repaired before the operation completes.' },
      aside: [
        { kind: 'gotcha', text: `The "repair underflow immediately" rule is textbook, but many production engines skip it. Because Postgres never merges on delete, a table that is bulk-deleted can leave an index full of near-empty leaves — <span class="term">index bloat</span> that keeps the old on-disk size until a <code>REINDEX</code>.` },
        { kind: 'practice', text: `⌈order/2⌉ is the theoretical minimum; real engines pick a byte threshold instead. InnoDB will try to merge a page when its fill drops below <code>MERGE_THRESHOLD</code>, which defaults to <b>50%</b> and is settable per index.` },
      ],
      changes: ['− key 37 removed', '! leaf now below min fill', '→ must rebalance'],
      metrics: { height: 3, fillFactor: 40, pages: 1, fanout: 4 },
      beats: [
        { say: 'Now the hard case: delete 37 from the leaf 30 · 37.', show: ['30 · 37', 'before'], para: 0,
          fx: [{ pulse: '30 · 37' }] },
        { say: '37 is struck out and only 30 is left.', show: ['30 · 37', '30', 'remove 37'], para: 0,
          fx: [{ fly: ['30 · 37', '30'], kind: 'bad', label: '−37' }] },
        { say: 'One key is below the minimum of two. The leaf has underflowed.', show: ['30', 'under-full', '1 key'], para: 0,
          fx: [{ tag: ['30', '1 / 2 min'], tone: 'bad', below: true }, { pulse: '30', tone: 'bad' }] },
        { say: 'Left alone, under-full nodes waste pages and let the tree drift thin and deep.', show: ['30', 'BELOW MINIMUM FILL'], para: 1,
          fx: [{ pulse: 'BELOW MINIMUM FILL', tone: 'warn' }] },
        { say: 'So before the delete completes, the tree must borrow a key or merge two nodes.', show: ['30', '11 · 30 · 42'], para: 1,
          fx: [{ draw: ['11 · 30 · 42', '30'], tone: 'warn' }] },
      ],
      scene: { view: 'underflow', note: 'One key left — the leaf is under-full and breaks the invariant.' },
    },
    { // 3 — TECHNIQUE
      chapter: 'technique', short: 'Borrow',
      title: 'Borrow from a richer sibling',
      body: [
        `First choice: <b>redistribution</b>. If an immediate sibling has more than the minimum, the under-full leaf can <span class="term">borrow</span> one of its keys. The left sibling <code>[11, 14, 19]</code> has three — it can spare <code>19</code>.`,
        `Move <code>19</code> across into the under-full leaf, then <b>update the parent's separator</b> so it still marks the boundary between the two leaves. Both leaves are now legal, and the fix touched just three nodes — no merging, no change in height.`,
      ],
      callout: { kind: 'insight', text: 'Borrowing rebalances two siblings and rewrites one separator. It is the cheapest repair and leaves tree height untouched.' },
      aside: [
        { kind: 'practice', text: `Borrowing (redistribution) touches three pages — two leaves and the parent — so every structural change is logged to the <span class="term">WAL</span> as well, which is why a delete that rebalances costs more I/O than one that doesn't.` },
        { kind: 'gotcha', text: `Borrow vs merge is a genuine trade-off: redistribution keeps both pages comfortably filled but does more pointer rewriting, while lazy strategies (don't rebalance, just let pages empty) cost nothing now and pay later in bloat and a periodic <code>REINDEX</code>.` },
      ],
      changes: ['→ borrow key 19 from left sibling', '~ parent separator updated', '+ both leaves ≥ min fill'],
      metrics: { height: 3, fillFactor: 60, pages: 3, fanout: 4 },
      beats: [
        { say: 'Before: the leaf holds only 30, but its left sibling has three keys, one more than the minimum.', show: ['#leaf-before', '#sib-before', 'before'], para: 0,
          fx: [{ tag: ['#leaf-before', 'under-full'], tone: 'bad' }, { tag: ['#sib-before', '1 to spare'], tone: 'good' }] },
        { say: 'Borrow its largest key, 19, and move it across into the under-full leaf.', show: ['#sib-before', '#leaf-after', 'move 19 across'], para: 1,
          fx: [{ fly: ['#sib-before', '#leaf-after'], kind: 'write', label: '19' }, { grow: '#leaf-after' }] },
        { say: 'After: 11 · 14 and 19 · 30. Both leaves are at or above the minimum.', show: ['#sib-after', '#leaf-after', 'after'], para: 1,
          fx: [{ sweep: ['#sib-after', '#leaf-after'] }, { tag: ['#leaf-after', '≥ min'], tone: 'good' }] },
        { say: 'The parent’s separator must still mark the boundary, so 30 becomes 19.', show: ['11 · 19 · 42', 'separator 30 → 19', '#leaf-after'], para: 1,
          fx: [{ fly: ['#leaf-after', '11 · 19 · 42'], kind: 'write', label: '19' }, { pulse: '11 · 19 · 42' }] },
        { say: 'Three nodes touched, no merge, and the tree height is unchanged.', show: ['11 · 19 · 42', '#sib-after', '#leaf-after', 'HEIGHT UNCHANGED'], para: 1,
          fx: [{ pulse: 'HEIGHT UNCHANGED', tone: 'good' }] },
      ],
      scene: { view: 'borrow', note: 'Sibling has a key to spare — move it over and fix the separator.' },
    },
    { // 4 — TECHNIQUE
      chapter: 'technique', short: 'Merge',
      title: 'Merge when nobody can spare',
      body: [
        `If <em>no</em> neighbour has a key to spare — each sibling sits exactly at the minimum — borrowing is impossible. Instead the under-full leaf is <span class="term">merged</span> with a sibling into a single node, and the now-redundant <b>separator in the parent is pulled down</b> and discarded.`,
        `Merging removes a key from the parent, which can push the <em>parent</em> below its minimum — so the same borrow-or-merge repair may cascade upward. If it reaches the root and empties it, the tree's <b>height shrinks by one</b>: the mirror image of a root split.`,
      ],
      callout: { kind: 'tip', text: 'Merge = coalesce two nodes + drop the parent separator. Underflow can propagate up the tree, and a merge at the root lowers the height.' },
      aside: [
        { kind: 'practice', text: `A merge that cascades to the root and empties it is the exact mirror of a root split — the one event that <em>lowers</em> height. In real systems it is rare: engines that avoid aggressive merging (Postgres) almost never shrink an index's height until you rebuild it.` },
        { kind: 'tryit', text: `Inspect the tree's height directly in Postgres: <code>SELECT tree_level, index_size FROM pgstatindex('your_idx');</code> (from the <code>pgstattuple</code> extension) — delete most of the table and watch the level hold steady until a <code>REINDEX</code>.` },
      ],
      changes: ['→ merge leaf with sibling', '− parent separator removed', '↑ underflow may cascade', '~ height can drop by 1'],
      metrics: { height: 2, fillFactor: 75, pages: 3, fanout: 4 },
      beats: [
        { say: 'Now suppose the sibling is 11 · 14: exactly at the minimum. It has nothing to lend.', show: ['11 · 14', '30', 'cannot spare'], para: 0,
          fx: [{ tag: ['11 · 14', 'no spare'], tone: 'warn' }, { pulse: '30', tone: 'bad' }] },
        { say: 'So the two leaves merge into one node: 11 · 14 · 30.', show: ['11 · 14', '30', '11 · 14 · 30', 'one merged leaf'], para: 0,
          fx: [{ fly: ['30', '11 · 14 · 30'], kind: 'write', label: '30' }, { fly: ['11 · 14', '11 · 14 · 30'], kind: 'write', label: '11 · 14' }, { grow: '11 · 14 · 30' }] },
        { say: 'The separator 30 no longer divides anything, so it is pulled out of the parent and discarded.', show: ['11 · 42', 'separator 30 dropped'], para: 0,
          fx: [{ fly: ['11 · 42', 'separator 30 dropped'], kind: 'bad', label: '30' }, { tag: ['separator 30 dropped', 'discarded'], tone: 'bad', below: true }] },
        { say: 'The parent lost a key. If it falls below its minimum, it must borrow or merge in turn.', show: ['11 · 42', 'CASCADE UP'], para: 1,
          fx: [{ tag: ['11 · 42', 'check fill'], tone: 'warn' }, { pulse: '11 · 42', tone: 'warn' }] },
        { say: 'If the cascade empties the root, the tree loses a level: the mirror image of a root split.', show: ['11 · 42', 'HEIGHT CAN DROP'], para: 1,
          fx: [{ pulse: 'HEIGHT CAN DROP', tone: 'warn' }] },
      ],
      scene: { view: 'merge', note: 'No spare keys — coalesce two leaves and drop the separator; height can fall.' },
    },
    { // 5 — IN NUMBERS
      chapter: 'numbers', short: 'In numbers',
      title: 'What lazy deletes leave behind',
      body: [
        `Borrow and merge keep every page at least half full, but they cost extra page writes and locks on every delete. Many engines skip them. Postgres removes the key and leaves the page alone; <code>VACUUM</code> can unlink a leaf only once it is <b>completely empty</b>, and even then the index file does not shrink.`,
        `So the shape of a bulk delete decides the damage. Deleting a <b>key range</b> (old dates, old IDs) empties whole leaves, which get recycled. Deleting <b>scattered</b> rows thins every leaf a little and empties almost none, so scans keep reading the same number of pages for far fewer keys. Try both.`,
      ],
      callout: { kind: 'insight', text: 'Without merging, an index only gives back pages that are completely empty. Scattered deletes leave a sparse index that a REINDEX has to compact.' },
      calc: {
        title: 'Bulk delete in an engine that never merges',
        intro: `Assumes leaves that hold up to <b>400</b> keys in an <b>8&nbsp;KB</b> page and start about <b>75%</b> full (300 keys), typical for a <code>bigint</code> index after random inserts.`,
        inputs: [
          { id: 'rows', label: 'Rows in the index', min: 10000, max: 1000000000, value: 10000000, log: true, step: 1 },
          { id: 'del', label: 'Rows deleted', min: 0, max: 99, value: 80, step: 1, unit: '%' },
          { id: 'pat', label: 'Which rows', value: 'scattered', options: [
            { label: 'Scattered', value: 'scattered' }, { label: 'A key range', value: 'range' } ] },
        ],
        outputs: [
          { label: 'Leaf pages a scan reads', value: linked, fmt: fmt.big, hint: 'leaves still linked in the tree' },
          { label: 'Average leaf fill', value: fill, fmt: n => fmt.pct(n, n < 0.1 ? 1 : 0),
            tone: v => fill(v) >= 0.5 ? 'good' : fill(v) >= 0.25 ? 'warn' : 'bad' },
          { label: 'Pages scanned vs. rebuilt', value: v => linked(v) / compact(v), fmt: n => `${fmt.dec(n, n < 10 ? 1 : 0)}×`,
            tone: v => linked(v) / compact(v) > 2 ? 'bad' : null, hint: 'compared with REINDEX' },
          { label: 'Index file on disk', value: v => before(v) * PAGE_BYTES, fmt: fmt.bytes, hint: 'unchanged until REINDEX' },
        ],
        bars: {
          title: 'Leaf pages a full index scan reads',
          fmt: fmt.big,
          items: v => [
            { label: 'Before the delete', value: before(v) },
            { label: 'Scattered delete', value: linkedScattered(v), tone: 'bad' },
            { label: 'Range delete', value: linkedRange(v), tone: 'warn' },
            { label: 'After REINDEX', value: compact(v), tone: 'good' },
          ],
        },
        note: v => {
          const r = linked(v) / compact(v);
          return v.pat === 'range'
            ? `Deleting a range of <b>${v.del}%</b> empties whole leaves: scans read <b>${fmt.big(linked(v))}</b> pages at ${fmt.pct(fill(v), 0)} fill, close to a rebuilt index, but the file stays <b>${fmt.bytes(before(v) * PAGE_BYTES)}</b> until REINDEX.`
            : `Deleting <b>${v.del}%</b> of rows at random leaves almost every leaf in place: scans still read <b>${fmt.big(linked(v))}</b> pages, each only <b>${fmt.pct(fill(v), fill(v) < 0.1 ? 1 : 0)}</b> full, about <b>${fmt.dec(r, r < 10 ? 1 : 0)}×</b> what a rebuilt index would read.`;
        },
      },
      beats: [
        { say: 'Textbook delete repairs this at once: one key left, so borrow or merge right away.', show: ['30', 'BELOW MINIMUM FILL'], para: 0,
          fx: [{ tag: ['30', 'under-full'], tone: 'warn', below: true }] },
        { say: 'A lazy engine leaves it: the nearly empty leaf stays linked, and every scan still reads it.', show: ['11 · 30 · 42', '30'], para: 0,
          fx: [{ fly: ['11 · 30 · 42', '30'], kind: 'read', label: 'scan' }, { pulse: '30', tone: 'warn' }] },
        { say: 'Only a completely empty leaf can be unlinked. Delete rows scattered across the tree and almost none empty out: try it below.', show: ['30'], para: 1,
          fx: [{ tag: ['30', 'still 1 page'], tone: 'bad' }] },
      ],
      metrics: { height: 2, fillFactor: 75, pages: 3, fanout: 4 },
      scene: { view: 'underflow', note: 'A lazy engine leaves the under-full leaf in place, and scans keep reading it.' },
    },
    { // 6 — MISCONCEPTION
      chapter: 'myth', short: 'Misconception',
      title: '“A deleted key’s separator must go too”',
      myth: {
        wrong: 'If you delete a key that also appears as a separator in an internal node, that separator has to be removed or replaced.',
        right: 'Separators only route searches. A stale separator still divides the key space correctly, so the delete rewrites only the leaf.',
        why: 'A separator s promises “smaller keys go left, keys of s or more go right”. Deleting s from its leaf does not break that promise for any key that remains, so the router stays valid until a split or merge rebuilds the nodes around it.',
      },
      body: [
        `It feels like bookkeeping hygiene: the root says <code>42</code>, there is no <code>42</code> any more, so the root must be wrong. In a classic B-tree that instinct is right, because there the internal key <em>is</em> the data.`,
        `In a B+ tree an internal key is a signpost, not a record. <code>42</code> still sends every key of 42 or more to the right leaf, and a future insert of <code>42</code> would land there too. Fixing it would only add a write to the root on every such delete.`,
      ],
      callout: { kind: 'warn', text: 'Separators need to divide the key space, not to match live keys. Leave them alone on delete; only splits and merges rewrite them.' },
      beats: [
        { say: 'Delete 42. It lives in the leaf 42 · 55 · 66, and the root also uses 42 as a separator.', show: ['11 · 19 · 42', '42 · 55 · 66'], para: 0,
          fx: [{ tag: ['11 · 19 · 42', 'separator 42'], tone: 'info' }, { pulse: '42 · 55 · 66' }] },
        { say: 'The myth: the root’s 42 must be removed too, or searches will go astray.', show: ['11 · 19 · 42'], para: 0,
          fx: [{ cross: '11 · 19 · 42' }] },
        { say: 'But 42 only routes: anything of 42 or more goes right. A search for 55 still lands in the right leaf.', show: ['11 · 19 · 42', '42 · 55 · 66'], para: 1,
          fx: [{ fly: ['11 · 19 · 42', '42 · 55 · 66'], kind: 'read', label: '55' }] },
        { say: 'So only the leaf is rewritten, to 55 · 66. The stale separator stays, and the tree is still correct.', show: ['42 · 55 · 66', 'remove key in leaf'], para: 1,
          fx: [{ tag: ['42 · 55 · 66', '→ 55 · 66'], tone: 'good' }, { pulse: '11 · 19 · 42', tone: 'good' }] },
      ],
      metrics: { height: 2, fillFactor: 75, pages: 3, fanout: 4 },
      scene: { view: 'recap', note: 'The separator 42 keeps routing correctly after 42 itself is deleted.' },
    },
    { // 7 — RECAP
      chapter: 'recap', short: 'Recap',
      title: 'Delete, then rebalance',
      body: [
        `The whole algorithm: <b>search</b> to the leaf, <b>remove</b> the key, and if that causes an underflow, <b>borrow</b> from a sibling when one can spare a key, otherwise <b>merge</b> two nodes and drop a separator — repeating up the tree as needed.`,
        `Because every repair is local and bounded by the height, a delete costs <code>O(log n)</code> page writes, all leaves stay at the same depth, and no node is ever left wastefully empty. The B+ tree heals itself after every removal.`,
      ],
      callout: { kind: 'insight', text: 'Remove → (borrow | merge) → maybe cascade. Balanced, same-depth leaves, half-full nodes — preserved on every delete in O(log n).' },
      aside: [
        { kind: 'gotcha', text: `<code>O(log n)</code> is the algorithm's guarantee, but the engine may choose not to spend it. The lesson's borrow/merge is the "keep it tidy" strategy; Postgres's btree picks the opposite default — never rebalance on delete — and relies on <code>VACUUM</code> plus occasional <code>REINDEX</code> to recover space.` },
        { kind: 'practice', text: `Every borrow and merge is a structural change written to the <span class="term">WAL</span> before the page itself, so crash recovery can replay it. That same durability log is what physical replicas stream to stay byte-for-byte identical to the primary.` },
      ],
      metrics: { height: 3, fillFactor: 71, pages: 3, fanout: 4 },
      beats: [
        { say: 'Search down to the leaf and remove the key. If the leaf stays at or above the minimum, stop.', show: ['remove key in leaf', '11 · 19 · 42'], para: 0,
          fx: [{ pulse: 'remove key in leaf' }] },
        { say: 'Underflow? Borrow a key from a sibling that can spare one, and fix the separator.', show: ['borrow from a sibling', '11 · 14', '19 · 30'], para: 0,
          fx: [{ pulse: 'borrow from a sibling' }, { fly: ['11 · 14', '19 · 30'], kind: 'write', label: '19' }] },
        { say: 'No spare key anywhere? Merge two nodes and drop the separator between them.', show: ['else merge'], para: 0,
          fx: [{ pulse: 'else merge' }] },
        { say: 'Repeat up the tree while parents underflow. Each repair is local.', show: ['rebalance up the tree', '11 · 19 · 42'], para: 0,
          fx: [{ pulse: 'rebalance up the tree' }] },
        { say: 'Result: O(log n) page writes, every leaf at the same depth, every node at least half full.', show: ['3 · 5', '11 · 14', '19 · 30', '42 · 55 · 66', 'balanced'], para: 1,
          fx: [{ sweep: ['3 · 5', '11 · 14', '19 · 30', '42 · 55 · 66'] }] },
      ],
      scene: { view: 'recap', note: 'Remove the key, borrow or merge to rebalance — the tree stays balanced.' },
    },
  ],
};
