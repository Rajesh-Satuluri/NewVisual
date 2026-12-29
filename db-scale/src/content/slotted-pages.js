/* content/slotted-pages.js — the "Slotted Pages" lesson, as DATA.
   Same shape as content/dbms.js: each step is { chapter, short, title, body[],
   callout, changes?, metrics, scene }. `scene` is a view-snapshot consumed by
   db/slotted-pages-scene.js. Rendered through the shared course shell. */

import { fmt } from '../db/learn-cards.js';

/* PostgreSQL's page bookkeeping: a 24-byte page header and one 4-byte slot
   (line pointer) per row. Alignment padding is ignored. */
const SP_HDR = 24, SP_SLOT = 4;
const spRows = (page, rec) => Math.max(0, Math.floor((page - SP_HDR) / (rec + SP_SLOT)));
const spUnused = (page, rec) => page - SP_HDR - spRows(page, rec) * (rec + SP_SLOT);

export const slottedPagesLesson = {
  id: 'slotted-pages',
  title: 'Slotted Pages',
  group: 'Storage Engine',
  summary: 'How a page stores variable-length records without the layout falling apart — a slot directory that lets records move while their row ids stay fixed.',
  minutes: 12,
  level: 'intermediate',
  metrics: ['slots', 'fillFactor', 'pages', 'rows'],
  legend: ['read', 'write'],
  goals: [
    { text: 'Why variable-length records break a naïve page layout', step: 0 },
    { text: 'The slotted page: header, slot directory, records, free space', step: 1 },
    { text: 'Indirection — a row id names a slot, not a byte offset', step: 2 },
    { text: 'Deleting a record frees its slot without shifting others', step: 3 },
    { text: 'In-page compaction reclaims holes, row ids unchanged', step: 4 },
    { text: 'How many rows fit in a page, and what the slots cost', step: 5 },
  ],

  check: {
    q: `An index entry points at row <code>(page 7, slot 3)</code>. Page 7 is then compacted, and the record behind slot 3 slides 200 bytes toward the end of the page. What has to change for the index to keep finding the row?`,
    answer: 1,
    options: [
      { text: 'The index entry must be rewritten with the record’s new byte offset', why: 'The index never stored a byte offset: it stores (page, slot). Offsets live only inside the page, in the slot directory.' },
      { text: 'Nothing in the index: only the offset stored in slot 3 is updated', why: 'Right. Compaction rewrites the offsets inside the slots, never the slot numbers, so (page 7, slot 3) still leads to the row.' },
      { text: 'The row gets a new slot number, so the index has to be re-pointed', why: 'Slot numbers are exactly what compaction preserves. Renumbering them would break every pointer to the page, which is the problem slots solve.' },
      { text: 'Nothing, because a record can never move once an index points at it', why: 'Records move all the time inside a page (updates, compaction). Indirection through the slot is what makes moving them safe.' },
    ],
  },

  steps: [
    { // 0 — PROBLEM
      chapter: 'problem', short: 'Holes',
      title: 'Variable-length records leave holes',
      body: [
        `Rows are not all the same size — a name can be 4 characters or 40. If you simply pack records back-to-back in a page and address each one by its <em>byte offset</em>, the layout is fragile.`,
        `Delete a record in the middle and you leave a <span class="term">hole</span>. The next insert may not fit it. Slide the later records down to close the gap and every offset you handed out is now <b>wrong</b> — every pointer to those rows is broken.`,
      ],
      callout: { kind: 'warn', text: 'Addressing records by raw byte offset means you can never move one. Delete and insert churn turns the page into unusable swiss cheese.' },
      aside: [
        { kind: 'practice', text: `This is exactly why no production engine hands out raw offsets. PostgreSQL's <code>ctid</code>, for instance, is <em>(block, item&nbsp;number)</em> — an index into a directory — never a byte position, so the engine stays free to rearrange a page's bytes.` },
        { kind: 'gotcha', text: `Variable-length columns are the usual culprit: a <code>VARCHAR</code> or <code>TEXT</code> updated from "Al" to "Alexandra" no longer fits its old spot, forcing a move that any offset-based pointer could not survive.` },
      ],
      metrics: { slots: 5, fillFactor: 72, pages: 1, rows: 4 },
      beats: [
        { say: 'Records of different sizes sit back to back. Each one is named by its byte offset: r0 at 0, r2 at 248, r3 at 330.', show: ['#r0', '#r2', '#r3'], para: 0,
          fx: [{ sweep: ['#r0', '#r2', '#r3'] }] },
        { say: 'Outside the page, a pointer to r3 remembers only “byte 330”.', show: ['row → byte 330', '#r3'], para: 0,
          fx: [{ draw: ['row → byte 330', '#r3'] }] },
        { say: 'The record at byte 106 was deleted. It left a 128-byte hole.', show: ['#hole'], para: 1,
          fx: [{ pulse: '#hole', tone: 'bad' }, { tag: ['#hole', 'hole · 128 B'], tone: 'warn', below: true }] },
        { say: 'The next insert is 160 bytes. It does not fit in the hole.', show: ['#new', '#hole'], para: 1,
          fx: [{ fly: ['#new', '#hole'], kind: 'bad', label: '160 B' }, { tag: ['#new', 'too big'], tone: 'bad' }] },
        { say: 'Slide r2 and r3 left to close the gap? Then r3 no longer starts at byte 330.', show: ['#r2', '#r3', '#hole'], para: 1,
          fx: [{ fly: ['#r3', '#hole'], kind: 'write', label: '← slide' }] },
        { say: 'Every offset already handed out is now wrong. With raw offsets, records can never move.', show: ['row → byte 330', 'RECORDS CAN NEVER MOVE'], para: 1,
          fx: [{ cross: 'row → byte 330' }, { tag: ['row → byte 330', 'stale'], tone: 'bad' }] },
      ],
      scene: { view: 'problem', note: 'Delete leaves a hole; the next insert will not fit it.' },
    },
    { // 1 — SOLUTION
      chapter: 'solution', short: 'Layout',
      title: 'A header, a slot array, and records from the back',
      body: [
        `The <span class="term">slotted page</span> splits the page into four zones. A small <b>header</b> sits at the very top. A <b>slot directory</b> grows <em>downward</em> from the header. The <b>records</b> themselves grow <em>upward</em> from the bottom of the page. Between them sits the <b>free space</b>.`,
        `New record? Write its bytes just above the previous one, and add a slot at the end of the directory. The two ends grow toward each other and the page is full when they meet.`,
      ],
      callout: { kind: 'insight', text: 'Slots grow down from the top, records grow up from the bottom, free space shrinks in the middle. One page, two cursors.' },
      aside: [
        { kind: 'practice', text: `PostgreSQL implements this precisely: its slot directory is an array of 4-byte line pointers (<code>ItemIdData</code>) growing down from the header, tuples growing up from the end, and the header's <code>pd_lower</code>/<code>pd_upper</code> are the two cursors marking the free space between them.` },
        { kind: 'gotcha', text: `The page is "full" when the two cursors meet — which can happen with plenty of total free space elsewhere in the file. A page that is locally full still forces the insert onto a different page.` },
      ],
      changes: ['+ header', '+ slot directory (grows down)', '+ records (grow up)', '+ free space between'],
      metrics: { slots: 5, fillFactor: 78, pages: 1, rows: 5 },
      beats: [
        { say: 'A slotted page has four zones. First, a small header at the start of the page.', show: ['#hdr'], para: 0,
          fx: [{ pulse: '#hdr' }, { tag: ['#hdr', 'header'] }] },
        { say: 'Next comes the slot directory: one small entry per record, growing toward the middle.', show: ['#s0', '#s1', '#s2', '#s3', '#s4', 'slot directory'], para: 0,
          fx: [{ sweep: ['#s0', '#s1', '#s2', '#s3', '#s4'] }] },
        { say: 'The records are written from the far end of the page and grow back toward the slots.', show: ['#r0', '#r1', '#r2', '#r3', '#r4', 'records'], para: 0,
          fx: [{ sweep: ['#r0', '#r1', '#r2', '#r3', '#r4'] }] },
        { say: 'Everything between the two is free space.', show: ['free space'], para: 0,
          fx: [{ pulse: 'free space', tone: 'good' }] },
        { say: 'A new record goes just past the last one, and one new slot is added to the directory.', show: ['#r5', '#s5', 'next insert'], para: 1,
          fx: [{ grow: ['#r5', '#s5'] }, { draw: ['#s5', '#r5'], tone: 'good' }] },
        { say: 'The two ends grow toward each other. When they meet, the page is full.', show: ['#s5', '#r5', 'free space', 'the ends meet'], para: 1,
          fx: [{ pulse: 'free space', tone: 'warn' }] },
      ],
      scene: { view: 'layout', note: 'Four zones: header, slot directory, free space, records.' },
    },
    { // 2 — HOW IT WORKS
      chapter: 'technique', short: 'Indirection',
      title: 'A row id names a slot, not a byte',
      body: [
        `The trick is one level of <span class="term">indirection</span>. A row is addressed as <code>(page, slot#)</code> — never as a raw offset. Each slot holds the record's current <b>offset and length</b> inside the page.`,
        `To read row <code>slot 2</code>, you look up slot 2 in the directory, follow its offset to the record. Because the row id is the <em>slot number</em>, the record's bytes can live anywhere in the page — and move — without the row id ever changing.`,
      ],
      callout: { kind: 'tip', text: 'row id → slot → record. The slot is a stable handle; the bytes behind it are free to move. That indirection is the whole point.' },
      aside: [
        { kind: 'practice', text: `Each Postgres line pointer packs the offset <em>and</em> the length into its 4 bytes (15-bit offset, 15-bit length, 2 status bits) — enough to locate and bound any tuple within an 8&nbsp;KB page.` },
        { kind: 'gotcha', text: `The indirection stays <em>within</em> one page. Pointing a row across pages needs a second hop — Postgres uses a special redirect line pointer for HOT update chains, and a tuple too big for a page is pushed out-of-line into TOAST storage.` },
      ],
      changes: ['~ row id = (page, slot#)', '+ slot stores offset + length', '+ record is movable'],
      metrics: { slots: 5, fillFactor: 78, pages: 1, rows: 5 },
      beats: [
        { say: 'A row is addressed as (page, slot 2). Not by a byte offset.', show: ['row id = (page, slot 2)'], para: 0,
          fx: [{ pulse: 'row id = (page, slot 2)' }] },
        { say: 'To read it, look up slot 2 in the slot directory.', show: ['row id = (page, slot 2)', '#s2'], para: 1,
          fx: [{ fly: ['row id = (page, slot 2)', '#s2'], kind: 'read' }] },
        { say: 'Slot 2 holds the record’s current offset and length inside the page.', show: ['#s2', 'offset + length'], para: 0,
          fx: [{ pulse: '#s2' }, { draw: ['#s2', '#r2'] }] },
        { say: 'Follow that offset to the record’s bytes: r2.', show: ['#s2', '#r2'], para: 1,
          fx: [{ fly: ['#s2', '#r2'], kind: 'read', label: 'offset' }, { pulse: '#r2' }] },
        { say: 'If r2 moves, only the offset stored in slot 2 changes. The row id stays (page, slot 2).', show: ['#s2', '#r2'], para: 1,
          fx: [{ tag: ['#s2', 'stable id'], tone: 'good' }, { tag: ['#r2', 'free to move'], tone: 'good', below: true }] },
      ],
      scene: { view: 'indirection', note: 'row id → slot (offset+len) → record bytes.' },
    },
    { // 3 — HOW IT WORKS
      chapter: 'technique', short: 'Delete',
      title: 'Delete just frees a slot',
      body: [
        `Deleting a record is cheap. You mark its <b>slot</b> as free — a tombstone — and leave the bytes where they are for now. No records move, so no other row id changes.`,
        `The page now has a reclaimable hole, which is why <span class="term">fill factor</span> drops: live bytes over page size. The space is not lost, only stranded until the page is compacted.`,
      ],
      callout: { kind: 'insight', text: 'A delete touches one slot, not the record area. Other rows keep their ids. The cost is a temporary hole and a lower fill factor.' },
      aside: [
        { kind: 'practice', text: `In Postgres a DELETE does not even free the slot immediately — MVCC marks the tuple with the deleting transaction's <code>xmax</code> and leaves it so concurrent snapshots can still read it. Only later does the line pointer flip to the dead state.` },
        { kind: 'gotcha', text: `Those dead tuples accumulate as <b>bloat</b>: a table of heavily updated/deleted rows can hold far more pages than live data needs until <code>VACUUM</code> runs. This is the classic cause of a Postgres table growing on disk while its row count holds steady.` },
      ],
      changes: ['~ slot 2 marked free', '+ hole left in record area', '- fill factor drops'],
      metrics: { slots: 5, fillFactor: 61, pages: 1, rows: 4 },
      beats: [
        { say: 'Delete the row in slot 2.', show: ['#s2'], para: 0,
          fx: [{ pulse: '#s2', tone: 'bad' }] },
        { say: 'Slot 2 is marked free, like a tombstone. That one change is the delete.', show: ['#s2', 'slot 2 freed'], para: 0,
          fx: [{ tag: ['#s2', 'free'], tone: 'bad' }] },
        { say: 'Its bytes stay where they were. Nothing slides, so no other record moves.', show: ['#hole', '#r3', '#r4'], para: 0,
          fx: [{ tag: ['#hole', 'left in place'], tone: 'warn', below: true }] },
        { say: 'Every other row keeps its id: slots 0, 1, 3 and 4 still point at the same bytes.', show: ['#s0', '#s1', '#s3', '#s4', '#r0', '#r1', '#r3', '#r4'], para: 0,
          fx: [{ sweep: ['#s0', '#s1', '#s3', '#s4'] }] },
        { say: 'The dead bytes still take space, so fill factor drops until the page is compacted.', show: ['#hole'], para: 1,
          fx: [{ pulse: '#hole', tone: 'warn' }, { tag: ['#hole', 'stranded'], tone: 'warn' }] },
      ],
      scene: { view: 'delete', note: 'Slot 2 freed; its bytes become a hole, other ids untouched.' },
    },
    { // 4 — SOLUTION
      chapter: 'solution', short: 'Compact',
      title: 'Compaction slides records, not ids',
      body: [
        `When holes add up, the page is <span class="term">compacted</span> in place: live records slide together toward the bottom, closing every gap and pushing free space back into one contiguous block.`,
        `Crucially, only the <b>slot directory</b> is rewritten — each surviving slot gets the record's new offset. The <em>slot numbers</em> — the row ids every index and pointer uses — do not change at all. Fill factor recovers.`,
      ],
      callout: { kind: 'tip', text: 'Compaction rewrites offsets inside slots, never slot numbers. External row ids survive untouched while bytes are rearranged.' },
      aside: [
        { kind: 'practice', text: `Postgres does this both in a lightweight <b>page prune</b> (triggered opportunistically during reads) and in full <code>VACUUM</code>: dead tuples' space is reclaimed and live tuples slide together, but their line-pointer indexes — the slot numbers indexes point at — are preserved.` },
        { kind: 'gotcha', text: `Ordinary <code>VACUUM</code> compacts <em>within</em> pages but rarely shrinks the file, since moving tuples across pages would change their <code>ctid</code> and break index entries. Returning space to the OS needs <code>VACUUM&nbsp;FULL</code>, which rewrites the whole table and takes an exclusive lock.` },
      ],
      changes: ['~ records slid together', '~ slot offsets rewritten', '+ free space reclaimed', '+ fill factor recovers'],
      metrics: { slots: 4, fillFactor: 82, pages: 1, rows: 4 },
      beats: [
        { say: 'Holes have added up, so the page is compacted in place.', show: ['#r0', '#r1', '#r3', '#r4'], para: 0,
          fx: [{ sweep: ['#r0', '#r1', '#r3', '#r4'] }] },
        { say: 'r3 and r4 slide toward the end of the page, closing the gap r2 left.', show: ['#r1', '#r3', '#r4'], para: 0,
          fx: [{ tag: ['#r3', 'slid →'], tone: 'info' }, { tag: ['#r4', 'slid →'], tone: 'info', below: true }] },
        { say: 'The free space is one unbroken gap again, running from the last slot to the first record.', show: ['free space'], para: 0,
          fx: [{ pulse: 'free space', tone: 'good' }] },
        { say: 'Only the slot directory is rewritten: slots 3 and 4 get their records’ new offsets.', show: ['#r3', '#r4', '#s3', '#s4'], para: 1,
          fx: [{ fly: ['#r3', '#s3'], kind: 'write', label: 'new offset' }, { fly: ['#r4', '#s4'], kind: 'write' }] },
        { say: 'The slot numbers stay the same, so every index entry naming (page, slot 3) still works.', show: ['#s3', '#s4', 'slot #s unchanged'], para: 1,
          fx: [{ tag: ['#s3', 'same id'], tone: 'good' }, { tag: ['#s4', 'same id'], tone: 'good', below: true }] },
      ],
      scene: { view: 'compact', note: 'Records slide together; slot offsets updated, ids unchanged.' },
    },
    { // 5 — IN NUMBERS
      chapter: 'numbers', short: 'In numbers',
      title: 'How many rows fit in a page',
      body: [
        `A page does not hold <em>page size ÷ record size</em> rows. Before any record lands, the header takes its fixed bytes, and every row then costs its own bytes <b>plus</b> one slot in the directory. So the rows that fit are <code>⌊(page − header) ÷ (record + slot)⌋</code>, and whatever is left over is too small for one more row.`,
        `Drag the record size down: with tiny rows the slots become a real share of the page, because each one is a fixed 4 bytes whatever the row holds. With wide rows the slots are negligible, but the unusable tail can grow to nearly a whole record.`,
      ],
      callout: { kind: 'insight', text: 'Per-row bookkeeping is fixed, so it hurts narrow rows most. That is one reason very narrow tables (a few integer columns) take more disk than their raw data suggests.' },
      calc: {
        title: 'Rows per page, and what the bookkeeping costs',
        intro: `Sizes follow PostgreSQL: a <b>24-byte</b> page header and a <b>4-byte</b> slot per row. The record size includes the row's own header (23 bytes in Postgres); alignment padding is ignored.`,
        inputs: [
          { id: 'rec', label: 'Record size (incl. row header)', min: 8, max: 4000, value: 100, log: true, step: 1, unit: 'B' },
          { id: 'page', label: 'Page size', value: 8192, options: [
            { label: '4 KB', value: 4096 }, { label: '8 KB', value: 8192 }, { label: '16 KB', value: 16384 } ] },
        ],
        outputs: [
          { label: 'Rows per page', value: v => spRows(v.page, v.rec), fmt: fmt.int, tone: () => 'good', hint: '(page − hdr) ÷ (record + slot)' },
          { label: 'Slot directory', value: v => spRows(v.page, v.rec) * SP_SLOT, fmt: n => `${fmt.int(n)} B`, hint: '4 bytes per row' },
          { label: 'Bookkeeping share', value: v => (SP_HDR + spRows(v.page, v.rec) * SP_SLOT) / v.page, fmt: n => fmt.pct(n), tone: (v, n) => n > 0.1 ? 'warn' : null, hint: 'header + slots' },
          { label: 'Unusable tail', value: v => spUnused(v.page, v.rec), fmt: n => `${fmt.int(n)} B`, hint: 'too small for one more row' },
        ],
        bars: {
          title: 'Where the page’s bytes go',
          fmt: n => `${fmt.int(n)} B`,
          items: v => [
            { label: 'Header', value: SP_HDR, tone: 'warn' },
            { label: 'Slot directory', value: spRows(v.page, v.rec) * SP_SLOT, tone: 'warn' },
            { label: 'Records', value: spRows(v.page, v.rec) * v.rec, tone: 'good' },
            { label: 'Unused tail', value: spUnused(v.page, v.rec), tone: 'bad' },
          ],
        },
        note: v => {
          const r = spRows(v.page, v.rec), b = (SP_HDR + r * SP_SLOT) / v.page;
          return `A <b>${fmt.int(v.page / 1024)}&nbsp;KB</b> page holds <b>${fmt.int(r)}</b> records of ${fmt.int(v.rec)}&nbsp;bytes. Header and slots take <b>${fmt.pct(b)}</b> of it, and <b>${fmt.int(spUnused(v.page, v.rec))}&nbsp;bytes</b> are left over, too few for another row.`;
        },
      },
      beats: [
        { say: 'Every page spends a fixed 24 bytes on its header, whatever it holds.', show: ['#hdr'], para: 0,
          fx: [{ pulse: '#hdr' }, { tag: ['#hdr', '24 B'], tone: 'info' }] },
        { say: 'Each row then costs its own bytes plus one 4-byte slot in the directory.', show: ['#s0', '#r0', 'slot directory'], para: 0,
          fx: [{ draw: ['#s0', '#r0'] }, { tag: ['#s0', '4 B'], tone: 'warn' }] },
        { say: 'Rows keep fitting until the two ends meet: (page − header) ÷ (record + slot).', show: ['#s0', '#s1', '#s2', '#s3', '#s4', '#r0', '#r1', '#r2', '#r3', '#r4', 'free space'], para: 0,
          fx: [{ sweep: ['#s0', '#s1', '#s2', '#s3', '#s4'], each: 160 }, { pulse: 'free space', tone: 'warn' }] },
        { say: 'Shrink the rows and the fixed 4-byte slots become a bigger share of the page.', show: ['#s0', '#s1', '#s2', '#s3', '#s4', 'slot directory'], para: 1,
          fx: [{ pulse: ['#s0', '#s1', '#s2', '#s3', '#s4'], tone: 'warn' }] },
      ],
      metrics: { slots: 4, fillFactor: 82, pages: 1, rows: 4 },
      scene: { view: 'layout', note: 'Header + one slot per row + the rows themselves: that is what fills a page.' },
    },
    { // 6 — MISCONCEPTION
      chapter: 'myth', short: 'Misconception',
      title: '“Deleting rows makes the table smaller”',
      myth: {
        wrong: 'A DELETE gives the row’s bytes back, so the table shrinks on disk right away.',
        right: 'A delete only marks the row’s slot dead. The bytes stay as a hole until the page is compacted, and even then the file usually keeps its pages: they are reused by later inserts, not returned to the operating system.',
        why: 'Moving rows out of a page, or shrinking the file, would change row ids that indexes hold. So space is reclaimed <em>inside</em> each page (pruning, VACUUM) and only a full table rewrite such as <code>VACUUM FULL</code> hands it back.',
      },
      body: [
        `It feels natural that deleting half the rows should halve the table. But the delete you saw earlier touches one slot and nothing else: the record's bytes are still in the page, now a hole that no query can see.`,
        `Compaction later slides the live records together, so new inserts can reuse that space. The page itself, and the file it lives in, stays the same size. That is why a table can sit at the same size on disk after a large DELETE.`,
      ],
      callout: { kind: 'warn', text: 'DELETE makes space reusable, not smaller. Expect the file to stay the same size until a rewrite (VACUUM FULL, OPTIMIZE TABLE, a table copy) packs it.' },
      beats: [
        { say: 'Row 2 is deleted. The myth: its bytes go straight back, and the table shrinks.', show: ['#s2', '#hole'], para: 0,
          fx: [{ pulse: '#s2', tone: 'bad' }, { tag: ['#hole', 'given back?'], tone: 'bad', below: true }] },
        { say: 'In reality one thing changed: slot 2 is marked dead.', show: ['#s2', 'slot 2 freed'], para: 0,
          fx: [{ tag: ['#s2', 'dead'], tone: 'bad' }] },
        { say: 'The record’s bytes are still in the page, a hole waiting for compaction.', show: ['#hole', '#r3', '#r4'], para: 1,
          fx: [{ pulse: '#hole', tone: 'warn' }, { tag: ['#hole', 'still here'], tone: 'warn', below: true }] },
        { say: 'After compaction the space is reusable by new rows, but the page is still 8 KB and the file keeps its size.', show: ['one page · 8 KB', '#hole'], para: 1,
          fx: [{ tag: ['one page · 8 KB', 'same size'], tone: 'info' }] },
      ],
      metrics: { slots: 5, fillFactor: 61, pages: 1, rows: 4 },
      scene: { view: 'delete', note: 'A delete marks one slot dead; the bytes stay in the page.' },
    },
    { // 7 — RECAP
      chapter: 'recap', short: 'Recap',
      title: 'Movable records, stable ids',
      body: [
        `A slotted page is the standard on-disk record layout: a header, a slot directory growing down, records growing up, and free space in between. The indirection through slots buys the one thing fixed offsets could never give you — the freedom to <b>move, delete and compact</b> records while the row ids the rest of the system holds stay rock-stable.`,
        `This is why a heap file, a B+Tree leaf, and most table pages all use the slotted layout underneath.`,
      ],
      callout: { kind: 'insight', text: 'Header · slot directory · free space · records. Address by slot, store offset+length, compact freely. Stable ids over movable bytes.' },
      aside: [
        { kind: 'practice', text: `The same slotted layout backs B+Tree pages too: an index leaf stores its keys as variable-length entries addressed through an in-page slot array, which is how it keeps keys in sorted order by rearranging slot pointers instead of moving the key bytes.` },
        { kind: 'gotcha', text: `InnoDB takes a different route to the same goal — records sit in the page in heap-insert order but are chained in <em>key</em> order by a per-record "next" pointer, with only a <b>sparse</b> page directory (one slot per few records) for binary search, not Postgres's dense slot-per-tuple array. The movable-record principle is universal; the directory details are not.` },
      ],
      metrics: { slots: 4, fillFactor: 82, pages: 1, rows: 4 },
      beats: [
        { say: 'Header: a small fixed block at the start of the page.', show: ['#hdr', 'header'], para: 0,
          fx: [{ pulse: '#hdr' }] },
        { say: 'Slot directory: one stable entry per row, growing toward the middle.', show: ['#s0', '#s1', '#s2', '#s3', '#s4', 'slot directory'], para: 0,
          fx: [{ sweep: ['#s0', '#s1', '#s2', '#s3', '#s4'] }] },
        { say: 'Records grow from the far end. The free space sits between the two.', show: ['#r0', '#r1', '#r2', '#r3', '#r4', 'records', 'free space'], para: 0,
          fx: [{ sweep: ['#r4', '#r3', '#r2', '#r1', '#r0'] }] },
        { say: 'Row id → slot → record. The slot is the stable handle; the bytes behind it can move, be deleted, be compacted.', show: ['#s2', '#r2'], para: 0,
          fx: [{ fly: ['#s2', '#r2'], kind: 'read', label: 'offset' }, { tag: ['#s2', 'stable'], tone: 'good' }] },
        { say: 'Heap pages, B+ tree leaves and most table pages use this same layout underneath.', show: ['one page · 8 KB'], para: 1,
          fx: [{ pulse: 'one page · 8 KB' }] },
      ],
      scene: { view: 'recap', note: 'The slotted page — one layout behind heaps, leaves and tables.' },
    },
  ],
};
