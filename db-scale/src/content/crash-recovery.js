/* content/crash-recovery.js — the "Crash Recovery" lesson, as DATA.
   Same shape as content/dbms.js: each step is { chapter, short, title, body[],
   callout, changes?, metrics, scene }. `scene` is a view-snapshot consumed by
   db/crash-recovery-scene.js. Assumes the reader already knows the WAL. */

import { fmt } from '../db/learn-cards.js';

/* redo replay speed: an order-of-magnitude figure for single-threaded replay. */
const REDO_MBS = 100;
const MB = 1024 * 1024;
/* worst case: the crash lands just before the next checkpoint */
const walBytes = (everyMin, rateMBs) => everyMin * 60 * rateMBs * MB;
const redoMs = (everyMin, rateMBs) => everyMin * 60 * rateMBs / REDO_MBS * 1000;

export const crashRecoveryLesson = {
  id: 'crash-recovery',
  title: 'Crash Recovery',
  group: 'Transactions & Concurrency',
  summary: 'After the power dies mid-flight, the on-disk files are a mess — some committed work missing, some uncommitted work already written. ARIES turns the WAL into a recipe for the one correct state.',
  minutes: 12,
  level: 'intermediate',
  metrics: ['recoveryT', 'lsn', 'txns', 'commits'],
  legend: ['read', 'write'],
  goals: [
    { text: 'Why a crash leaves the data files in an inconsistent mix', step: 0 },
    { text: 'ARIES: recover using only the WAL and the last checkpoint', step: 1 },
    { text: 'Analyze — rebuild who was in-flight and which pages were dirty', step: 2 },
    { text: 'Redo — repeat history forward to the instant of the crash', step: 3 },
    { text: 'Undo — roll back everything that never committed', step: 4 },
    { text: 'How the checkpoint interval sets restart time', step: 5 },
  ],

  check: {
    q: `After a crash took 20 minutes to recover, a team cuts the checkpoint interval from 30 minutes to 2 minutes. What did they actually change?`,
    answer: 0,
    options: [
      { text: 'Faster restarts, paid for with more background page writes', why: 'Right. Redo now starts at most 2 minutes back in the log, so restarts are short; in exchange dirty pages are flushed far more often.' },
      { text: 'Fewer committed transactions are lost in a crash', why: 'None were being lost before. Every commit was already forced to the WAL, and Redo replays it whatever the interval.' },
      { text: 'Nothing: recovery always replays the whole WAL from the start', why: 'The checkpoint is exactly what lets Redo skip the old log: it starts from the checkpoint, not from the beginning of time.' },
      { text: 'They can now turn off fsync at commit, since checkpoints save the data', why: 'Checkpoints only flush pages periodically. Without the commit-time log flush, anything since the last flush is lost in a crash.' },
    ],
  },

  steps: [
    { // 0 — PROBLEM
      chapter: 'problem', short: 'The crash',
      title: 'The power dies mid-flight',
      body: [
        `The server loses power. In RAM, the buffer pool held a jumble of modified pages; on disk, the data files are frozen in whatever half-written state they happened to be in. Two things are now wrong at once.`,
        `A committed transaction's changes may <b>never have reached disk</b> — the buffer pool was flushed lazily, so a promise we made is missing. Meanwhile an <em>uncommitted</em> transaction's dirty pages may <b>already be on disk</b> — because the pool evicted them early. Too little of the good, too much of the bad.`,
      ],
      callout: { kind: 'warn', text: 'A crash leaves the heap files neither at the last commit nor at the crash instant — but a torn mixture of both. You cannot trust a single page on its own.' },
      aside: [
        { kind: 'practice', text: `PostgreSQL defends against <em>torn pages</em> (a block half-written when power drops) with <code>full_page_writes</code>: the first change to a page after a checkpoint logs the entire page image to the WAL, so redo can restore it whole.` },
        { kind: 'gotcha', text: `This mess is the price of a <b>steal&nbsp;+&nbsp;no-force</b> buffer policy: the pool may flush uncommitted pages (steal) and need not flush committed ones at commit (no-force). Steal is why Undo exists; no-force is why Redo exists.` },
      ],
      metrics: { recoveryT: 0, lsn: 48200, txns: 5, commits: 3 },
      beats: [
        { say: 'Before the crash, the buffer pool in RAM holds a jumble of modified pages, flushed lazily.', show: ['Buffer pool'], para: 0,
          fx: [{ pulse: 'Buffer pool' }, { tag: ['Buffer pool', 'dirty pages'], tone: 'warn', below: true }] },
        { say: 'The power dies. Everything in RAM is gone in an instant.', show: ['Buffer pool', 'POWER LOST'], para: 0,
          fx: [{ crash: 'Buffer pool' }, { pulse: 'POWER LOST', tone: 'bad' }] },
        { say: 'The data files on disk are frozen in whatever half-written state they happened to be in.', show: ['#h0', '#h1', '#h2', '#h3', 'TORN STATE'], para: 0,
          fx: [{ sweep: ['#h0', '#h1', '#h2', '#h3'], each: 380 }] },
        { say: 'P2 holds a committed change that was never flushed. A promise we made is missing.', show: ['#h1', 'P2'], para: 1,
          fx: [{ pulse: '#h1', tone: 'bad' }, { tag: ['#h1', 'committed · missing'], tone: 'bad', below: true }] },
        { say: 'P3 holds an uncommitted change the pool evicted early. Work that never committed is on disk.', show: ['#h2', 'P3'], para: 1,
          fx: [{ pulse: '#h2', tone: 'bad' }, { tag: ['#h2', 'uncommitted · on disk'], tone: 'bad', below: true }] },
        { say: 'Only the WAL survives whole: every change, in order, back to the last checkpoint.', show: ['#r0', '#r1', '#r2', '#r3', '#r4', '#r5', '#r6', 'Write-Ahead Log', 'complete & ordered'], para: 1,
          fx: [{ sweep: ['#r0', '#r1', '#r2', '#r3', '#r4', '#r5', '#r6'], each: 240 }] },
      ],
      scene: { view: 'crash', note: 'Power lost. Heap pages torn — some stale, some too-new. The WAL survives intact.' },
    },
    { // 1 — SOLUTION
      chapter: 'solution', short: 'ARIES',
      title: 'The log already knows everything',
      body: [
        `Here is the payoff of write-ahead logging: <em>every</em> change was recorded in the WAL <b>before</b> the page itself was allowed to reach disk. The log is the one complete, ordered truth that survived.`,
        `<span class="term">ARIES</span> recovers in three passes over that log, starting from the last <b>checkpoint</b> (a known-good marker): <b>Analyze</b> figures out the situation, <b>Redo</b> rebuilds the crash instant, and <b>Undo</b> removes the unfinished work.`,
      ],
      callout: { kind: 'insight', text: 'Analyze → Redo → Undo. The data files are untrusted; the WAL + last checkpoint are the inputs; a consistent database is the output.' },
      aside: [
        { kind: 'practice', text: `ARIES comes from IBM research (Mohan et&nbsp;al., 1992) and underlies DB2; its core rule is <b>WAL</b> — a change's log record reaches stable storage before its dirty page does, and all of a transaction's log is flushed before its commit returns.` },
        { kind: 'gotcha', text: `The log survives a crash only because <code>fsync</code> actually forced it to disk; a lying disk cache or a misconfigured <code>fsync</code>/<code>wal_sync_method</code> breaks the one assumption the whole recipe rests on.` },
      ],
      changes: ['+ start from last checkpoint', '+ Analyze pass', '+ Redo pass', '+ Undo pass'],
      metrics: { recoveryT: 0, lsn: 48200, txns: 5, commits: 3 },
      beats: [
        { say: 'Every change reached the WAL before its page could reach disk, so the log is the one complete truth.', show: ['Write-Ahead Log'], para: 0,
          fx: [{ pulse: 'Write-Ahead Log', tone: 'good' }, { tag: ['Write-Ahead Log', 'complete · ordered'], tone: 'good', below: true }] },
        { say: 'Recovery starts from the last checkpoint, a known-good marker in the log.', show: ['#ck', 'last checkpoint'], para: 1,
          fx: [{ pulse: '#ck' }] },
        { say: 'Analyze reads the log to work out the situation: who was running, which pages were dirty.', show: ['Write-Ahead Log', 'Analyze'], para: 1,
          fx: [{ fly: ['Write-Ahead Log', 'Analyze'], kind: 'read', label: 'scan' }] },
        { say: 'Redo then rebuilds the exact state at the instant of the crash.', show: ['Analyze', 'Redo'], para: 1,
          fx: [{ fly: ['Analyze', 'Redo'], kind: 'write' }, { pulse: 'Redo' }] },
        { say: 'Undo removes the unfinished work. Out comes one consistent database.', show: ['Redo', 'Undo'], para: 1,
          fx: [{ fly: ['Redo', 'Undo'], kind: 'write' }, { tag: ['Undo', 'consistent'], tone: 'good' }] },
      ],
      scene: { view: 'aries', note: 'Three passes over the WAL turn torn files back into the one correct state.' },
    },
    { // 2 — HOW IT WORKS
      chapter: 'technique', short: 'Analyze',
      title: 'Analyze — reconstruct the moment of the crash',
      body: [
        `The first pass scans the WAL <b>forward</b> from the last checkpoint. It rebuilds two tables: the <b>transaction table</b> (who was still running, and the last thing each did) and the <b>dirty-page table</b> (which pages had unflushed changes, and from which log position).`,
        `Nothing is modified yet. Analyze just answers two questions: where does Redo need to start, and which transactions will Undo have to roll back?`,
      ],
      callout: { kind: 'tip', text: 'Analyze is a dry read of the log. Out of it fall the winners (committed) and the losers (in-flight) — and the earliest dirty page, which bounds the Redo scan.' },
      aside: [
        { kind: 'practice', text: `ARIES uses <em>fuzzy</em> checkpoints: rather than quiescing the system, a checkpoint just snapshots the current transaction and dirty-page tables into the log, so Analyze starts there instead of scanning the WAL from the beginning of time.` },
        { kind: 'gotcha', text: `The dirty-page table's <code>recLSN</code> — the oldest unflushed change per page — is what bounds where Redo begins; set it too late and you silently skip real changes, too early and you needlessly re-scan gigabytes of log.` },
      ],
      changes: ['+ transaction table', '+ dirty-page table', '~ no writes yet'],
      metrics: { recoveryT: 1, lsn: 48200, txns: 5, commits: 3 },
      beats: [
        { say: 'Analyze begins at the last checkpoint and reads the log forward.', show: ['#r0', 'CKPT', 'scan forward'], para: 0,
          fx: [{ pulse: '#r0' }, { tag: ['#r0', 'start'], tone: 'info' }] },
        { say: 'Every update record names a transaction and a page: T1 to P1, T2 to P2, T3 to P3, T4 to P4.', show: ['#r0', '#r1', '#r2', '#r3', '#r4', '#r5', '#r6'], para: 0,
          fx: [{ sweep: ['#r1', '#r2', '#r3', '#r4', '#r5', '#r6'], each: 320 }] },
        { say: 'Each page touched since the checkpoint goes into the dirty-page table: P1 to P4.', show: ['#r1', '#r2', '#r4', '#r6', 'dirty pages'], para: 0,
          fx: [{ pulse: 'dirty pages' }, { fly: ['#r6', 'dirty pages'], kind: 'read', label: 'P1–P4' }] },
        { say: 'T1 and T2 have commit records. They are winners.', show: ['#r3', '#r5', 'T1 ✓', 'T2 ✓'], para: 0,
          fx: [{ pulse: ['#r3', '#r5'], tone: 'good' }, { tag: ['#r5', 'winners'], tone: 'good' }] },
        { say: 'T3 and T4 never committed. The transaction table marks them as losers for Undo.', show: ['#r4', '#r6', 'txn table'], para: 1,
          fx: [{ tag: ['#r6', 'loser'], tone: 'bad' }, { tag: ['#r4', 'loser'], tone: 'bad' }, { pulse: 'txn table' }] },
        { say: 'Nothing has been written yet. Analyze only answers where Redo starts and what Undo must reverse.', show: ['#h0', '#h1', '#h2', '#h3', 'no writes yet'], para: 1,
          fx: [{ tag: ['#h3', 'untouched'], tone: 'info' }] },
      ],
      scene: { view: 'analyze', note: 'Scan forward from the checkpoint: 2 txns in-flight, 4 pages dirty.' },
    },
    { // 3 — HOW IT WORKS
      chapter: 'technique', short: 'Redo',
      title: 'Redo — repeat history, all of it',
      body: [
        `The Redo pass replays <b>every</b> logged change forward onto the pages — committed or not. This sounds reckless, but it is the ARIES trick: <span class="term">repeat history</span> first, so the database exactly matches the instant of the crash, uncommitted dirt and all.`,
        `Each page records the log position (<b>LSN</b>) of its last applied change, so Redo skips anything already on disk and is safely re-runnable if recovery itself crashes.`,
      ],
      callout: { kind: 'insight', text: 'Redo brings back the committed work that never flushed. Replaying uncommitted changes too is fine — Undo is about to erase exactly those.' },
      aside: [
        { kind: 'practice', text: `Each page carries a <b>pageLSN</b> in its header (PostgreSQL stores it as <code>pd_lsn</code>); Redo applies a log record only when its LSN is greater than the page's, which is exactly what makes replay idempotent and safely restartable.` },
        { kind: 'gotcha', text: `ARIES logs changes <em>physiologically</em> — physical across pages, logical within one (e.g. "insert this tuple, compacting the page") — so a logged operation must redo deterministically; anything non-deterministic can't be replayed from such a record.` },
      ],
      changes: ['+ replay WAL → heap pages', '+ committed work restored', '~ page LSN guards idempotency'],
      metrics: { recoveryT: 3, lsn: 48200, txns: 5, commits: 3 },
      beats: [
        { say: 'Redo replays every logged change forward, committed or not: it repeats history.', show: ['#r0', '#r1', '#r2', '#r3', '#r4', '#r5', '#r6', 'repeat history'], para: 0,
          fx: [{ sweep: ['#r1', '#r2', '#r3', '#r4', '#r5', '#r6'], each: 260 }] },
        { say: 'T1→P1: the page LSN shows this change already reached disk, so Redo skips it.', show: ['#r1', '#h0'], para: 1,
          fx: [{ fly: ['#r1', '#h0'], kind: 'read' }, { tag: ['#h0', 'skip · on disk'], tone: 'info' }] },
        { say: 'T2→P2 was committed but never flushed. Redo writes it back: the missing promise is kept.', show: ['#r2', '#h1'], para: 0,
          fx: [{ fly: ['#r2', '#h1'], kind: 'write' }, { tag: ['#h1', 'restored'], tone: 'good' }] },
        { say: 'T4→P4 never committed, yet Redo replays it too. Undo is about to erase it.', show: ['#r6', '#h3'], para: 0,
          fx: [{ fly: ['#r6', '#h3'], kind: 'write' }, { tag: ['#h3', 'loser, replayed'], tone: 'warn' }] },
        { say: 'The heap now matches the crash instant exactly, uncommitted dirt and all.', show: ['#h0', '#h1', '#h2', '#h3', 'crash instant'], para: 0,
          fx: [{ pulse: 'crash instant' }] },
      ],
      scene: { view: 'redo', note: 'Replay forward: the heap now matches the crash instant exactly.' },
    },
    { // 4 — HOW IT WORKS
      chapter: 'technique', short: 'Undo',
      title: 'Undo — erase the unfinished work',
      body: [
        `Now the database is at the crash instant — which still contains the half-done changes of transactions that never committed. The Undo pass walks the log <b>backward</b>, reversing each action of every loser transaction until they vanish.`,
        `Crucially, each undo is <em>itself</em> logged as a <b>compensation log record</b> (CLR). So if the machine crashes <em>during</em> recovery, the next recovery picks up exactly where this one stopped — undo never doubles back.`,
      ],
      callout: { kind: 'tip', text: 'Winners keep their changes; losers are rolled back. CLRs make Undo idempotent — recovery can crash and restart any number of times and still land in one place.' },
      aside: [
        { kind: 'practice', text: `A CLR stores an <code>UndoNxtLSN</code> pointing at the next record still to be undone, so Undo follows that chain and never re-reverses an action it already compensated — even across repeated recovery crashes.` },
        { kind: 'gotcha', text: `Undo cost scales with how much uncommitted work existed at the crash: one huge in-flight transaction rolled back at restart can make recovery take far longer than the crash-free commit ever would have.` },
      ],
      changes: ['- roll back in-flight txns', '+ CLRs logged for each undo', '✓ atomicity restored'],
      metrics: { recoveryT: 4, lsn: 48730, txns: 3, commits: 3 },
      beats: [
        { say: 'The losers T3 and T4 never committed. Their changes must vanish.', show: ['#r4', '#r6', 'T3→P3', 'T4→P4'], para: 0,
          fx: [{ pulse: ['#r4', '#r6'], tone: 'bad' }] },
        { say: 'Undo walks the log backward, from the newest record toward the checkpoint.', show: ['#r6', '#r5', '#r4', 'walk backward'], para: 0,
          fx: [{ sweep: ['#r6', '#r5', '#r4'], each: 500 }] },
        { say: 'It reverses T4 on P4, and logs that undo as a compensation record, CLR T4.', show: ['#r6', '#h3', '#r7'], para: 1,
          fx: [{ fly: ['#r6', '#h3'], kind: 'bad' }, { grow: '#r7' }] },
        { say: 'Then it reverses T3 on P3, and logs CLR T3.', show: ['#r4', '#h2', '#r8'], para: 1,
          fx: [{ fly: ['#r4', '#h2'], kind: 'bad' }, { grow: '#r8' }] },
        { say: 'If recovery itself crashes now, the CLRs show what is already undone, so it never doubles back.', show: ['#r7', '#r8', 'logged as a CLR'], para: 1,
          fx: [{ tag: ['#r8', 'CLR'], tone: 'info' }, { pulse: ['#r7', '#r8'] }] },
        { say: 'The winners T1 and T2 keep their changes. Only committed work remains.', show: ['#h0', '#h1', '#h2', '#h3', 'winners untouched'], para: 0,
          fx: [{ tag: ['#h1', 'T2 kept'], tone: 'good' }, { tag: ['#h0', 'T1 kept'], tone: 'good' }] },
      ],
      scene: { view: 'undo', note: 'Walk backward: 2 unfinished txns reversed. Only committed work remains.' },
    },
    { // 5 — IN NUMBERS
      chapter: 'numbers', short: 'In numbers',
      title: 'How the checkpoint interval sets recovery time',
      body: [
        `Recovery starts at the last checkpoint, so the work it faces is all the WAL written since then. Crash just before the next checkpoint and that is the whole interval's worth of log: <b>interval × WAL write rate</b>, and Redo must get through every byte of it before the database opens.`,
        `Checkpoint more often and that stretch shrinks, but each checkpoint has to flush every dirty page, and a page changed again afterwards is written again at the next one. Drag the sliders: restart time follows the interval almost linearly, and the committed data at risk stays at zero.`,
      ],
      callout: { kind: 'insight', text: 'The checkpoint interval is a restart-time dial, paid for in background write I/O. Postgres checkpoints every <code>checkpoint_timeout</code> (default 5 min) or when <code>max_wal_size</code> (default 1 GB) of WAL has built up, whichever comes first.' },
      calc: {
        title: 'Checkpoint interval → WAL to replay → restart time',
        intro: `Assumes Redo replays about <b>${REDO_MBS}&nbsp;MB</b> of WAL per second, a typical order of magnitude for single-threaded replay on an SSD; your hardware will differ, but the proportions hold. Figures are the worst case: a crash just before the next checkpoint.`,
        inputs: [
          { id: 'every', label: 'Checkpoint every', min: 1, max: 60, value: 5, unit: 'min' },
          { id: 'rate', label: 'WAL written', min: 1, max: 200, value: 10, log: true, step: 1, unit: 'MB/s' },
        ],
        outputs: [
          { label: 'WAL to replay', value: v => walBytes(v.every, v.rate), fmt: fmt.bytes, hint: 'everything since the last checkpoint' },
          { label: 'Restart time', value: v => redoMs(v.every, v.rate), fmt: fmt.time, tone: (v, ms) => ms > 600000 ? 'bad' : ms > 60000 ? 'warn' : 'good', hint: 'Redo has to finish first' },
          { label: 'Checkpoints per hour', value: v => 60 / v.every, fmt: n => fmt.dec(n, 1), hint: 'each flushes every dirty page' },
          { label: 'Committed data lost', value: () => 'none', tone: () => 'good', hint: 'at every setting' },
        ],
        bars: {
          title: 'Worst-case restart time at this write rate',
          log: true, fmt: fmt.time,
          items: v => [...new Set([1, 5, 15, 30, 60, v.every])].sort((a, b) => a - b).map(m => ({
            label: `every ${m} min${m === v.every ? ' · yours' : ''}`,
            value: redoMs(m, v.rate),
            tone: m === v.every ? 'warn' : undefined,
          })),
        },
        note: v => `Checkpointing every <b>${v.every}&nbsp;min</b> while writing <b>${v.rate}&nbsp;MB/s</b> of WAL leaves up to <b>${fmt.bytes(walBytes(v.every, v.rate))}</b> to replay: about <b>${fmt.time(redoMs(v.every, v.rate))}</b> before the database opens (half that on average). Committed work lost: <b>none</b>, at any interval; what the interval buys is restart time, paid for with <b>${fmt.dec(60 / v.every, 1)}</b> checkpoint${v.every === 60 ? '' : 's'} an hour, each flushing every dirty page.`,
      },
      beats: [
        { say: 'Recovery begins at the last checkpoint. Nothing before it needs replaying.', show: ['#r0', 'CKPT', 'scan forward'], para: 0,
          fx: [{ pulse: '#r0' }, { tag: ['#r0', 'start here'], tone: 'info' }] },
        { say: 'Everything logged after it must be read and redone. A longer interval means more records here.', show: ['#r0', '#r1', '#r2', '#r3', '#r4', '#r5', '#r6'], para: 0,
          fx: [{ sweep: ['#r1', '#r2', '#r3', '#r4', '#r5', '#r6'], each: 260 }, { tag: ['#r6', 'crash'], tone: 'bad' }] },
        { say: 'A checkpoint shortens that stretch by flushing the dirty pages, and that flushing is the I/O you pay each time.', show: ['#h0', '#h1', '#h2', '#h3'], para: 1,
          fx: [{ sweep: ['#h0', '#h1', '#h2', '#h3'], each: 300 }, { tag: ['#h3', 'flushed each checkpoint'], tone: 'warn', below: true }] },
        { say: 'Try the sliders below: restart time tracks the interval, and committed data lost stays at none.', show: ['#r0', 'CKPT'], para: 1 },
      ],
      metrics: { recoveryT: 4, lsn: 48730, txns: 3, commits: 3 },
      scene: { view: 'analyze', note: 'Recovery reads the log from the last checkpoint to the crash.' },
    },
    { // 6 — MISCONCEPTION
      chapter: 'myth', short: 'Misconception',
      title: '“More frequent checkpoints lose less data”',
      myth: {
        wrong: 'A checkpoint is a save point: anything committed since the last checkpoint is lost in a crash, so checkpoint often to lose less.',
        right: 'Committed work is never lost, whatever the interval. Every commit was already durable in the WAL; a checkpoint only moves the point where Redo starts, so it shortens recovery.',
        why: 'Durability comes from forcing the log at commit. The checkpoint flushes dirty pages and records a safe starting LSN, so older log is no longer needed for redo. Change the interval and you change restart time and background I/O, not what survives.',
      },
      body: [
        `The word "checkpoint" sounds like a video-game save, and that picture is wrong here. T2 committed after the checkpoint in this log, and Redo brings its change back all the same, because its records were fsynced before its commit returned.`,
        `What a checkpoint actually buys is a shorter log to replay. Set it too far apart and restarts get slow; too close and the server spends its I/O flushing pages. Neither choice decides whether a committed transaction survives.`,
      ],
      callout: { kind: 'warn', text: 'If committed work disappears after a crash, the culprit is a broken durability setting (<code>fsync = off</code>, a lying disk cache, asynchronous commit), not the checkpoint interval.' },
      beats: [
        { say: 'The myth: everything after the checkpoint is lost when the power dies.', show: ['#r0', '#r2', 'CKPT', 'T2→P2'], para: 0,
          fx: [{ tag: ['#r0', 'checkpoint'], tone: 'info' }, { cross: '#r2' }] },
        { say: 'In fact T2 committed after the checkpoint, and its records were forced to the log first.', show: ['#r2', '#r5', 'T2 ✓'], para: 0,
          fx: [{ pulse: ['#r2', '#r5'], tone: 'good' }, { tag: ['#r5', 'durable at commit'], tone: 'good' }] },
        { say: 'Redo replays it onto P2. The committed change is back, checkpoint or not.', show: ['#r2', '#h1', 'repeat history'], para: 0,
          fx: [{ fly: ['#r2', '#h1'], kind: 'write' }, { tag: ['#h1', 'restored'], tone: 'good' }] },
        { say: 'What the checkpoint changed is only where Redo starts, and so how long the restart takes.', show: ['#r0', 'CKPT'], para: 1,
          fx: [{ pulse: '#r0' }, { tag: ['#r0', 'redo starts here'], tone: 'info' }] },
      ],
      metrics: { recoveryT: 4, lsn: 48730, txns: 3, commits: 3 },
      scene: { view: 'redo', note: 'Work committed after the checkpoint is replayed, not lost.' },
    },
    { // 7 — RECAP
      chapter: 'recap', short: 'Recap',
      title: 'A log becomes a guarantee',
      body: [
        `Analyze → Redo → Undo. The recipe never trusts a data page; it trusts only the durable WAL and the last checkpoint, and from them it reconstructs the single state the database is <em>allowed</em> to be in: exactly the committed transactions, and nothing else.`,
        `This is what makes the D and the A of ACID real across a power cut. The checkpoint bounds how much log Redo must replay — which is the whole reason the next lesson exists.`,
      ],
      callout: { kind: 'insight', text: 'After any crash — even a crash mid-recovery — ARIES lands on one consistent state: every committed change present, every uncommitted change gone. Durability and atomicity, restored.' },
      aside: [
        { kind: 'practice', text: `PostgreSQL's restart recovery is effectively <b>redo-only</b>: because MVCC keeps uncommitted row versions invisible via <code>xmin</code>/<code>xmax</code>, there is no undo pass — aborted work is simply never seen, and VACUUM reclaims it later.` },
        { kind: 'gotcha', text: `MySQL's InnoDB is closer to textbook ARIES: it keeps a separate <b>undo log</b> and rolls back uncommitted transactions on restart — the very same undo log that also serves its MVCC consistent reads.` },
      ],
      metrics: { recoveryT: 4, lsn: 48730, txns: 3, commits: 3 },
      beats: [
        { say: 'Recovery never trusts a data page. Its only inputs are the WAL and the last checkpoint.', show: ['#r0', '#r1', '#r2', '#r3', '#r4', '#r5', '#r6', 'Write-Ahead Log'], para: 0,
          fx: [{ sweep: ['#r0', '#r1', '#r2', '#r3', '#r4', '#r5', '#r6'], each: 220 }] },
        { say: 'Analyze, Redo, Undo: out comes exactly the committed work, nothing more, nothing less.', show: ['#h0', '#h1', '#h2', '#h3', 'exactly the committed'], para: 0,
          fx: [{ pulse: ['#h0', '#h1', '#h2', '#h3'], tone: 'good' }] },
        { say: 'That makes durability and atomicity real across a power cut.', show: ['committed present', 'uncommitted gone', 'crash-safe recovery'], para: 1,
          fx: [{ sweep: ['committed present', 'uncommitted gone', 'crash-safe recovery'], each: 500 }] },
        { say: 'The checkpoint bounds how much log Redo must replay. That is the next lesson.', show: ['#r0', 'CKPT'], para: 1,
          fx: [{ pulse: '#r0' }, { tag: ['#r0', 'bounds redo'], tone: 'info' }] },
      ],
      scene: { view: 'recap', note: 'Torn files in, one consistent database out — the committed work, exactly.' },
    },
  ],
};
