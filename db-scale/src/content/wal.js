/* content/wal.js — the "Write-Ahead Log (WAL)" lesson, as DATA.
   Same shape as content/dbms.js: each step is { chapter, short, title, body[],
   callout, changes?, metrics, scene }. `scene` is a view-snapshot consumed by
   db/wal-scene.js. Rendered through the shared course shell. */

import { fmt } from '../db/learn-cards.js';

/* typical fsync latency of a small log write (order of magnitude). */
const LOGDEV = {
  hdd:  { name: 'HDD 7,200 rpm', fsyncMs: 8 },
  sata: { name: 'SATA SSD', fsyncMs: 1 },
  nvme: { name: 'NVMe SSD with power-loss protection', fsyncMs: 0.05 },
};
/* a lone commit waits for its own flush; in a batch it may first wait for the
   flush already in progress, so up to two flush times. */
const commitWait = (f, batch) => batch === 1 ? `≈ ${fmt.time(f)}` : `${fmt.time(f)} – ${fmt.time(2 * f)}`;

export const walLesson = {
  id: 'wal',
  title: 'Write-Ahead Log (WAL)',
  group: 'Transactions & Concurrency',
  summary: 'The one rule that makes a crash survivable: write the change to a sequential log — and force it to disk — before you ever touch the data page it describes.',
  minutes: 12,
  level: 'intermediate',
  metrics: ['lsn', 'throughput', 'recoveryT', 'ioOps'],
  legend: ['read', 'write'],
  goals: [
    { text: 'Why an in-place page update is unsafe across a crash', step: 0 },
    { text: 'The log: append the change-record first, sequentially', step: 1 },
    { text: 'The write-ahead rule — log is durable before the page moves', step: 2 },
    { text: 'Recovery by replaying the log from start to end', step: 3 },
    { text: 'The cost of writing twice, and why it still wins', step: 4 },
    { text: 'Group commit: how many commits one fsync can carry', step: 5 },
  ],

  check: {
    q: `Your app gets OK back from <code>COMMIT</code>. One second later, before any checkpoint, the server loses power; the changed data page was still dirty in RAM. What does the restarted database show?`,
    answer: 2,
    options: [
      { text: 'The row is missing: the page never reached the data file', why: 'The page did not, but the log record did. COMMIT only returned after that record was fsynced, so recovery has everything it needs.' },
      { text: 'The table is corrupt until someone restores a backup', why: 'Nothing on disk is in doubt: the data file holds the old page intact, and the log says exactly how to bring it forward.' },
      { text: 'The row is there, rebuilt from the log', why: 'Right. The commit record was forced to the log before COMMIT returned, and redo replays it onto the stale page at restart.' },
      { text: 'The row reappears once the next checkpoint has run', why: 'Checkpoints never bring work back. Redo runs during startup, before the server accepts queries, so the row is there from the very first read.' },
    ],
  },

  steps: [
    { // 0 — PROBLEM
      chapter: 'problem', short: 'In-place',
      title: 'A page half-written is a page lost',
      body: [
        `A data page is 8&nbsp;KB; a disk writes in smaller sectors. Overwrite a page <em>in place</em> and lose power halfway, and you are left with a <span class="term">torn page</span> — part new bytes, part old, and no record of which.`,
        `Worse, nothing on disk even says a change was <em>in progress</em>. On restart the database cannot tell a committed change from a corrupt one. The update is simply gone, or poison.`,
      ],
      callout: { kind: 'warn', text: 'Modifying the only copy of a page is a bet against the power supply. A crash mid-write corrupts the page and erases any trace of what you were doing.' },
      aside: [
        { kind: 'practice', text: `PostgreSQL defends against this with <em>full-page writes</em>: the first change to a page after a checkpoint logs the page's entire image to the WAL, so replay can rebuild a torn page from scratch. InnoDB does the same job with its <em>doublewrite buffer</em>.` },
        { kind: 'gotcha', text: `Torn pages exist because an 8&nbsp;KB page spans several device sectors. On hardware with atomic 8&nbsp;KB writes you <em>can</em> disable full-page writes for speed — but guess wrong about that atomicity and recovery corrupts data silently.` },
      ],
      metrics: { lsn: 0, throughput: 40, recoveryT: 0, ioOps: 1 },
      beats: [
        { say: 'The writer updates a row, and overwrites its 8 KB data page in place: the only copy there is.', show: ['Writer', 'Data page', 'overwrite in place'], para: 0,
          fx: [{ fly: ['Writer', 'Data page'], kind: 'write', label: 'page 42' }] },
        { say: 'The disk does not write 8 KB at once. It writes the page sector by sector.', show: ['Data page', '#s0', '#s1', '#s2', '#s3', 'page spans 4 sectors'], para: 0,
          fx: [{ sweep: ['#s0', '#s1'], each: 600 }, { tag: ['#s1', 'new bytes'], tone: 'info' }] },
        { say: 'Halfway through, the power dies. The last two sectors never get written.', show: ['Writer', '#s2', '#s3'], para: 0,
          fx: [{ crash: 'Writer' }, { tag: ['#s3', 'still old'], tone: 'bad' }] },
        { say: 'The result is a torn page: part new bytes, part old, and nothing records which part is which.', show: ['Data page', 'part new, part old'], para: 0,
          fx: [{ pulse: 'Data page', tone: 'bad' }, { tag: ['Data page', 'TORN'], tone: 'bad' }] },
        { say: 'On restart nothing on disk even says a write was in progress. The update is gone, or poison.', show: ['Data page', 'CRASH MID-WRITE'], para: 1,
          fx: [{ cross: 'Data page' }] },
      ],
      scene: { view: 'risk', note: 'One page, overwritten in place — a crash tears it in two.' },
    },
    { // 1 — SOLUTION
      chapter: 'solution', short: 'Log first',
      title: 'Write the intent down first',
      body: [
        `Before changing anything, append a tiny <span class="term">log record</span> describing the change — "page 42, offset 16, old → new" — to an <b>append-only log</b>. Appends are purely sequential, so they are fast and never tear an existing byte.`,
        `Each record gets a monotonically increasing <span class="term">LSN</span> (log sequence number). The log becomes the authoritative history of every change, in order.`,
      ],
      callout: { kind: 'insight', text: 'The log is the source of truth. The data pages are just a cache of what the log already says — rebuildable at any time.' },
      aside: [
        { kind: 'practice', text: `In Postgres the LSN <em>is</em> a byte offset into the WAL stream, so it doubles as a physical address. Every page header stores the LSN of the last change that touched it (<code>pd_lsn</code>) — that's how recovery decides whether a logged change is already reflected in the page.` },
        { kind: 'gotcha', text: `Logging raw "old&nbsp;→&nbsp;new" bytes is simple but bulky; logging "insert row R" is compact but can't be replayed onto a torn page. Real engines use a <em>physiological</em> middle ground — logical within a page, physical about which page — the core idea of ARIES.` },
      ],
      changes: ['+ append-only log', '+ LSN per record', '~ change described before it is applied'],
      metrics: { lsn: 1, throughput: 60, recoveryT: 0, ioOps: 1 },
      beats: [
        { say: 'The writer wants to change page 42: offset 16, old value to new value.', show: ['Writer', 'page 42 · off 16'], para: 0,
          fx: [{ pulse: 'Writer' }] },
        { say: 'Before touching the page, it describes the change in a small log record and appends it to the WAL.', show: ['Writer', 'WAL'], para: 0,
          fx: [{ fly: ['Writer', 'WAL'], kind: 'write', label: 'rec' }] },
        { say: 'The record goes on the end of the log. An append never overwrites an existing byte, so nothing can tear.', show: ['WAL', '#r1', 'LSN 1'], para: 0,
          fx: [{ grow: '#r1' }, { tag: ['#r1', 'appended'], tone: 'good' }] },
        { say: 'Each record gets the next log sequence number. Later changes will take LSN 2, 3 and so on, in order.', show: ['#r1', '#r2', '#r3', 'LSN grows'], para: 1,
          fx: [{ sweep: ['#r1', '#r2', '#r3'] }, { pulse: 'LSN grows' }] },
        { say: 'The heap pages have not been touched yet. The log already holds the full history of the change.', show: ['#p1', '#p2', 'heap not yet touched', 'WAL'], para: 1,
          fx: [{ tag: ['#p2', 'untouched'], tone: 'info', below: false }] },
      ],
      scene: { view: 'wal', note: 'The change is recorded in the log before the heap is touched.' },
    },
    { // 2 — HOW IT WORKS
      chapter: 'technique', short: 'Order',
      title: 'The write-ahead rule',
      body: [
        `The rule has one word that matters: <b>ahead</b>. The log record must be <span class="term">durable</span> — flushed with <code>fsync</code> all the way to the platter — <em>before</em> the dirty data page is allowed to reach disk.`,
        `In the buffer pool the page can change immediately; it just may not be <em>written back</em> until its log record is safe. Log first (1), page later (2). Always.`,
      ],
      callout: { kind: 'tip', text: 'WAL invariant: for every page write, its log record is already on durable storage. Flush the log, then you are free to flush the page.' },
      aside: [
        { kind: 'practice', text: `The buffer manager enforces this by refusing to write a dirty page until the WAL is flushed past that page's LSN — "flush the log to <code>pd_lsn</code>, then the page." Postgres does it in the checkpointer and background writer; InnoDB in its page-cleaner threads.` },
        { kind: 'gotcha', text: `<code>fsync</code> isn't always honored — some disks and filesystems ack before data reaches the platter. Postgres's 2018 "fsyncgate" found Linux could silently drop a failed fsync's error, forcing a redesign: a failed fsync now panics the server rather than risk acking lost data.` },
      ],
      changes: ['+ fsync log before page', '~ page dirtied in RAM now, flushed later', '+ durability point = log fsync'],
      metrics: { lsn: 4, throughput: 120, recoveryT: 0, ioOps: 2 },
      beats: [
        { say: 'The writer changes page 42 in the buffer pool right away. In RAM the page is now dirty.', show: ['Writer', 'Buffer page'], para: 1,
          fx: [{ fly: ['Writer', 'Buffer page'], kind: 'write', label: 'p42' }, { tag: ['Buffer page', 'dirty'], tone: 'warn' }] },
        { say: 'The dirty page may not go to disk yet: its log record is not durable.', show: ['Buffer page', 'Data page'], para: 1,
          fx: [{ tag: ['Data page', 'blocked: log first'], tone: 'bad' }, { pulse: 'Data page', tone: 'bad' }] },
        { say: 'Step 1: the change is appended to the WAL as LSN 4.', show: ['Writer', 'WAL'], para: 0,
          fx: [{ fly: ['Writer', 'WAL'], kind: 'write', label: 'LSN 4' }] },
        { say: 'fsync forces the log all the way to disk. From this moment the change is durable.', show: ['WAL', '1 · log → disk'], para: 0,
          fx: [{ pulse: 'WAL', tone: 'good' }, { tag: ['WAL', 'fsync ✓ durable'], tone: 'good' }] },
        { say: 'Step 2: now the page is allowed to flush, at any later time. Log first, page later. Always.', show: ['Buffer page', 'Data page', '2 · page may flush'], para: 1,
          fx: [{ fly: ['Buffer page', 'Data page'], kind: 'flush', label: 'p42' }, { tag: ['Data page', 'written'], tone: 'good' }] },
      ],
      scene: { view: 'order', note: 'Step 1: log → disk (fsync). Step 2: page may follow.' },
    },
    { // 3 — HOW IT WORKS
      chapter: 'technique', short: 'Replay',
      title: 'Recover by reading the log',
      body: [
        `After a crash the data files may be stale or torn, but the log is intact up to the last fsync. Recovery simply <b>replays</b> it: read records start → end and re-apply each to the pages, rebuilding the exact committed state.`,
        `Anything whose log record never made it to disk was never promised to anyone — so losing it is correct, not a bug. The log draws a clean line between committed and not.`,
      ],
      callout: { kind: 'insight', text: 'Recovery is deterministic: same log, same final state, every time. The database heals itself by re-reading its own history.' },
      aside: [
        { kind: 'practice', text: `ARIES recovery runs three phases — <em>analysis</em> (find dirty pages and live transactions), <em>redo</em> (replay forward to repeat history), then <em>undo</em> (roll back the transactions that never committed). Postgres and InnoDB both descend from this 1992 design.` },
        { kind: 'gotcha', text: `Replaying from the very start would make recovery unbounded, so a <em>checkpoint</em> records a known-good LSN for redo to begin at. Recovery time is set by the checkpoint interval, not the database's age — the direct lever for how fast a crashed node rejoins.` },
      ],
      changes: ['+ replay log start → end', '~ torn pages overwritten by replay', '+ exact committed state restored'],
      metrics: { lsn: 6, throughput: 110, recoveryT: 3, ioOps: 6 },
      beats: [
        { say: 'After a crash the data pages may be stale or torn. Neither can be trusted.', show: ['#p1', '#p2'], para: 0,
          fx: [{ pulse: ['#p1', '#p2'], tone: 'bad' }, { tag: ['#p1', 'torn'], tone: 'bad' }] },
        { say: 'The log is intact up to the last fsync: records LSN 1 to 6 reached disk.', show: ['WAL', '#r1', '#r2', '#r3', '#r4', '#r5', '#r6'], para: 0,
          fx: [{ sweep: ['#r1', '#r2', '#r3', '#r4', '#r5', '#r6'], each: 260 }, { tag: ['#r6', 'last fsync'], tone: 'good' }] },
        { say: 'Recovery reads the records start to end and re-applies each one to its page.', show: ['WAL', '#p1', '#p2', 'replay LSN 1'], para: 0,
          fx: [{ fly: ['WAL', '#p1'], kind: 'read', label: 'LSN 1–3' }, { fly: ['WAL', '#p2'], kind: 'read', label: 'LSN 4–6' }] },
        { say: 'Replay overwrites the torn pages and rebuilds the exact committed state.', show: ['#p1', '#p2', 'torn pages rebuilt'], para: 0,
          fx: [{ tag: ['#p1', 'rebuilt'], tone: 'good' }, { tag: ['#p2', 'rebuilt'], tone: 'good' }] },
        { say: 'LSN 7 never reached disk, so it was never promised to anyone. Losing it is correct.', show: ['#r7', 'LSN 7'], para: 1,
          fx: [{ cross: '#r7' }, { tag: ['#r7', 'not durable'], tone: 'warn' }] },
      ],
      scene: { view: 'replay', note: 'Crash, then replay the log to reconstruct every page.' },
    },
    { // 4 — TRADE-OFF
      chapter: 'tradeoff', short: 'Cost',
      title: 'Every change written twice',
      body: [
        `WAL is not free. Each change is persisted <em>twice</em> — once as a log record, once in the page — and the <code>fsync</code> on commit adds latency you can feel.`,
        `But the two writes are not equal. Log writes are small and <b>sequential</b> (the disk's happy path); page writes are large and <b>random</b>, and can be deferred and batched. You trade a cheap second write for a guarantee you cannot otherwise buy.`,
      ],
      callout: { kind: 'tip', text: 'Write amplification is real, but sequential log I/O is far cheaper than the random page I/O it lets you delay. Durability for the price of an append.' },
      aside: [
        { kind: 'practice', text: `Postgres lets you shape this cost: <code>max_wal_size</code> caps how much WAL accumulates between checkpoints, and <code>checkpoint_completion_target</code> spreads the page flushes out so a checkpoint doesn't hit the disk with one burst of random writes.` },
        { kind: 'gotcha', text: `Full-page writes bloat the WAL right after each checkpoint — a write-heavy Postgres can spend most of its WAL volume on page images, not row changes. Checkpoint too often and you multiply that cost; too rarely and recovery slows. Same dial, both directions hurt.` },
      ],
      metrics: { lsn: 9, throughput: 180, recoveryT: 3, ioOps: 3 },
      beats: [
        { say: 'One commit, first write: a small record appended to the end of the WAL.', show: ['Writer', '#w4', 'WAL · small'], para: 0,
          fx: [{ fly: ['Writer', '#w4'], kind: 'write', label: 'rec' }, { grow: '#w4' }] },
        { say: 'The commit waits for fsync on that record. That wait is latency you can feel.', show: ['#w4', 'fsync wait'], para: 0,
          fx: [{ tag: ['#w4', 'fsync…'], tone: 'warn' }, { pulse: 'fsync wait', tone: 'bad' }] },
        { say: 'Second write: the same change must also reach its data page. Every change is persisted twice.', show: ['Writer', '#d7', 'written twice'], para: 0,
          fx: [{ fly: ['Writer', '#d7'], kind: 'write', label: 'page' }, { pulse: 'written twice', tone: 'bad' }] },
        { say: 'But log writes land end to end on disk: small and sequential, the disk’s happy path.', show: ['#w0', '#w1', '#w2', '#w3', '#w4', 'sequential, cheap'], para: 1,
          fx: [{ sweep: ['#w0', '#w1', '#w2', '#w3', '#w4'], each: 220 }] },
        { say: 'Page writes are large and scattered. They wait in RAM and are flushed later in one batch.', show: ['#d2', '#d7', '#d9', 'dirty pages', 'deferred, batched'], para: 1,
          fx: [{ sweep: ['#d2', '#d7', '#d9'], each: 450 }, { tag: ['#d9', 'batched later'], tone: 'info', below: true }] },
        { say: 'A cheap sequential append buys a durability guarantee you cannot get any other way.', show: ['sequential, cheap', 'deferred, batched'], para: 1,
          fx: [{ pulse: ['+ log writes', '+ page writes'], tone: 'good' }] },
      ],
      scene: { view: 'tradeoff', note: 'Pay one cheap sequential write; buy guaranteed durability.' },
    },
    { // 5 — IN NUMBERS
      chapter: 'numbers', short: 'In numbers',
      title: 'Group commit: many commits per fsync',
      body: [
        `A commit is not durable until <code>fsync</code> on the log returns, and a device can only complete so many of those a second: a spinning disk manages around a hundred. If every commit forces its own fsync, the commit rate can never exceed one per fsync, however many clients are waiting.`,
        `<span class="term">Group commit</span> fixes this: while one fsync is in flight, new commit records pile up in the log buffer, and the next fsync forces them all at once. Drag the batch size: fsyncs per second stay fixed by the device, commits per second grow with the batch, and a single commit may wait for the flush already running.`,
      ],
      callout: { kind: 'insight', text: 'The device fixes how many fsyncs you get per second; group commit decides how many commits ride on each one. Postgres and InnoDB batch automatically; Postgres <code>commit_delay</code> waits a little longer on purpose to grow the batch.' },
      calc: {
        title: 'Commits per second with group commit',
        intro: `Typical fsync latencies for a small log write: about <b>8&nbsp;ms</b> on a 7,200&nbsp;rpm disk, about <b>1&nbsp;ms</b> on a SATA SSD, about <b>50&nbsp;µs</b> on an NVMe drive with power-loss protection. These are ceilings from fsync alone; CPU and log bandwidth cap real systems lower.`,
        inputs: [
          { id: 'batch', label: 'Commits per fsync (batch)', min: 1, max: 128, value: 8, log: true, step: 1 },
          { id: 'dev', label: 'Log device', value: 'hdd', options: [
            { label: 'HDD', value: 'hdd' }, { label: 'SATA SSD', value: 'sata' }, { label: 'NVMe (PLP)', value: 'nvme' } ] },
        ],
        outputs: [
          { label: 'fsyncs per second', value: v => 1000 / LOGDEV[v.dev].fsyncMs, fmt: fmt.big, hint: 'fixed by the device' },
          { label: 'Commits per second', value: v => v.batch * 1000 / LOGDEV[v.dev].fsyncMs, fmt: fmt.big, tone: v => v.batch > 1 ? 'good' : null, hint: 'batch × fsyncs per second' },
          { label: 'One commit waits', value: v => commitWait(LOGDEV[v.dev].fsyncMs, v.batch), tone: v => v.batch > 1 ? 'warn' : null, hint: 'its own flush, plus any flush in progress' },
        ],
        bars: {
          title: 'Commit ceiling on each device (commits per second)',
          log: true, fmt: fmt.big,
          items: v => [
            { label: 'HDD · 1 per fsync', value: 1000 / LOGDEV.hdd.fsyncMs, tone: 'bad' },
            { label: `HDD · ${v.batch} per fsync`, value: v.batch * 1000 / LOGDEV.hdd.fsyncMs, tone: 'good' },
            { label: 'SATA SSD · 1 per fsync', value: 1000 / LOGDEV.sata.fsyncMs, tone: 'warn' },
            { label: `SATA SSD · ${v.batch} per fsync`, value: v.batch * 1000 / LOGDEV.sata.fsyncMs, tone: 'good' },
            { label: 'NVMe · 1 per fsync', value: 1000 / LOGDEV.nvme.fsyncMs, tone: 'warn' },
            { label: `NVMe · ${v.batch} per fsync`, value: v.batch * 1000 / LOGDEV.nvme.fsyncMs, tone: 'good' },
          ],
        },
        note: v => {
          const d = LOGDEV[v.dev], f = d.fsyncMs, n = 1000 / f;
          return `On the <b>${d.name}</b> one fsync takes <b>${fmt.time(f)}</b>, so the log can be forced about <b>${fmt.big(n)}</b> times a second. `
            + (v.batch === 1
              ? `With one commit per fsync, that is also the ceiling on commits.`
              : `Packing <b>${v.batch}</b> commits into each flush lifts the ceiling to <b>${fmt.big(v.batch * n)}</b> commits a second; the price is that a commit arriving mid-flush waits for it, up to <b>${fmt.time(2 * f)}</b> in all.`);
        },
      },
      beats: [
        { say: 'Without batching, every commit appends its record and then waits for its own fsync.', show: ['Writer', '#w4', 'fsync wait'], para: 0,
          fx: [{ fly: ['Writer', '#w4'], kind: 'write', label: 'commit' }, { tag: ['#w4', '1 fsync each'], tone: 'bad' }] },
        { say: 'With group commit, records that arrive while a flush is running queue up behind it…', show: ['#w2', '#w3', '#w4'], para: 1,
          fx: [{ sweep: ['#w2', '#w3', '#w4'], each: 260 }] },
        { say: '…and the next fsync forces them all at once: one flush, many commits.', show: ['#w0', '#w1', '#w2', '#w3', '#w4', 'sequential, cheap'], para: 1,
          fx: [{ pulse: ['#w2', '#w3', '#w4'], tone: 'good' }, { tag: ['#w3', '1 fsync · 3 commits'], tone: 'good' }] },
        { say: 'The device does no more fsyncs than before. Each one simply carries more commits: try the slider below.', show: ['fsync wait'], para: 1 },
      ],
      metrics: { lsn: 9, throughput: 180, recoveryT: 3, ioOps: 3 },
      scene: { view: 'tradeoff', note: 'One fsync can carry many queued commit records.' },
    },
    { // 6 — MISCONCEPTION
      chapter: 'myth', short: 'Misconception',
      title: '“COMMIT means the data page is on disk”',
      myth: {
        wrong: 'When COMMIT returns, the changed rows have been written into the table’s data file.',
        right: 'Only the log is forced: the transaction’s records, up to its commit record, are fsynced. The data page is still dirty in the buffer pool and is written later, by the background writer or a checkpoint.',
        why: 'The write-ahead rule only demands that the log be durable first. If the power fails before the page is written, recovery replays the log record onto the page, so forcing the page at commit would add random I/O and buy nothing.',
      },
      body: [
        `It feels natural that "saved" means the row is in the table file. But writing every changed page at commit would turn each transaction into several random page writes, exactly the cost WAL exists to avoid.`,
        `So the commit waits for one thing: the sequential log flush. The page may reach the data file seconds or minutes later, and if the server crashes first, redo rebuilds it from the log. Durability lives in the log, not in the page.`,
      ],
      callout: { kind: 'warn', text: 'A committed change can be missing from the data files for minutes. That is normal: the log is the durable copy, and the page is a cache of it until the next checkpoint writes it out.' },
      beats: [
        { say: 'The myth: COMMIT returns only after page 42 has been written to the data file.', show: ['Buffer page', 'Data page'], para: 0,
          fx: [{ cross: 'Data page' }] },
        { say: 'What COMMIT really waits for: its log record, appended and forced to disk with fsync.', show: ['Writer', 'WAL', '1 · log → disk'], para: 1,
          fx: [{ fly: ['Writer', 'WAL'], kind: 'write', label: 'commit rec' }, { tag: ['WAL', 'fsync ✓ · COMMIT returns'], tone: 'good' }] },
        { say: 'The page itself stays dirty in RAM, and is flushed later in the background.', show: ['Buffer page', 'Data page', '2 · page may flush'], para: 1,
          fx: [{ tag: ['Buffer page', 'still dirty'], tone: 'warn' }, { tag: ['Data page', 'old version'], tone: 'info' }] },
        { say: 'If the power fails before that flush, redo replays the log record onto the page. Nothing committed is lost.', show: ['WAL', 'Data page'], para: 1,
          fx: [{ fly: ['WAL', 'Data page'], kind: 'read', label: 'redo' }, { tag: ['Data page', 'rebuilt'], tone: 'good' }] },
      ],
      metrics: { lsn: 9, throughput: 180, recoveryT: 3, ioOps: 3 },
      scene: { view: 'order', note: 'COMMIT waits for the log flush (1); the page follows later (2).' },
    },
    { // 7 — RECAP
      chapter: 'recap', short: 'Recap',
      title: 'The log underneath everything',
      body: [
        `WAL is two ideas: an <b>append-only log</b> of every change, and the <b>write-ahead ordering</b> that keeps the log one step in front of the data. Together they give durability and fast, deterministic recovery.`,
        `This single mechanism is the foundation the rest of the course leans on — crash recovery replays it, checkpoints bound it, and replication ships it to other nodes byte-for-byte.`,
      ],
      callout: { kind: 'insight', text: 'Append + write-ahead ordering = durability + replayable history. Checkpoints, recovery and replication are all just ways of using the log.' },
      aside: [
        { kind: 'practice', text: `The same log powers far more than recovery: Postgres streaming replication ships WAL records to replicas byte-for-byte, and logical decoding turns them into a change stream for CDC tools like Debezium. "Everything is the log" is literally true here.` },
        { kind: 'tryit', text: `<code>pg_waldump</code> prints real WAL records — LSN, type, affected page — so you can read the exact history replay would apply. In MySQL, <code>innodb_log_file_size</code> and the redo metrics in <code>SHOW ENGINE INNODB STATUS</code> expose the same machinery.` },
      ],
      metrics: { lsn: 9, throughput: 180, recoveryT: 3, ioOps: 3 },
      beats: [
        { say: 'Idea one: every change is appended to one sequential log.', show: ['WAL', 'LSN grows'], para: 0,
          fx: [{ pulse: 'WAL' }, { tag: ['WAL', 'append-only'], tone: 'info' }] },
        { say: 'Idea two: write-ahead ordering. The log reaches disk before the page it describes.', show: ['WAL', '#p1'], para: 0,
          fx: [{ fly: ['WAL', '#p1'], kind: 'flush', label: 'after log' }] },
        { say: 'So the pages are only a cache of what the log already says, and can be rebuilt from it.', show: ['#p1', '#p2', 'cache of the log'], para: 0,
          fx: [{ pulse: ['#p1', '#p2'] }] },
        { say: 'The same log gives durability, recovery by replay, and replication byte for byte.', show: ['durable', 'fast recovery', 'ships to replicas'], para: 1,
          fx: [{ sweep: ['durable', 'fast recovery', 'ships to replicas'], each: 500 }] },
      ],
      scene: { view: 'recap', note: 'One sequential log: durability, recovery and replication in one.' },
    },
  ],
};
