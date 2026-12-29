/* content/checkpoints.js — the "Checkpoints" lesson, as DATA.
   Same shape as content/dbms.js. `scene` is a view-snapshot consumed by
   db/checkpoints-scene.js. */

export const checkpointsLesson = {
  id: 'checkpoints',
  title: 'Checkpoints',
  group: 'Transactions & Concurrency',
  summary: 'The periodic "disk is caught up to here" mark that keeps crash recovery fast and the write-ahead log from growing forever.',
  minutes: 8,
  level: 'intermediate',
  metrics: ['lsn', 'recoveryT', 'ioOps', 'ckpts'],
  legend: ['read', 'write'],
  goals: [
    { text: 'Why a log with no checkpoint makes recovery unbounded', step: 0 },
    { text: 'A checkpoint: flush dirty pages, record a known-good LSN', step: 1 },
    { text: 'Recovery replays only the tail, not the whole log', step: 2 },
    { text: 'Old log segments can be recycled once persisted', step: 3 },
    { text: 'Tuning checkpoint frequency against I/O cost', step: 4 },
  ],

  check: {
    q: `Server A has been up for three weeks and server B for three hours. Both checkpoint every 5 minutes under a similar write load, and both crash. How do their recovery times compare?`,
    answer: 3,
    options: [
      { text: `A takes far longer, since it must replay three weeks of log`, why: `That is life without checkpoints. Replay starts at the last checkpoint, so uptime no longer sets recovery time.` },
      { text: `A is faster, since more of its pages are already safely on disk`, why: `After a checkpoint both servers have everything before the mark on disk. Total uptime gives A no head start.` },
      { text: `Neither replays any log, as checkpoints keep everything on disk`, why: `Changes made after the last checkpoint exist only in the log, so the tail still has to be replayed.` },
      { text: `About the same: each replays only the log since its last checkpoint`, why: `Right. Recovery covers the window since the last checkpoint, bounded by the checkpoint interval rather than by how long the server ran.` },
    ],
  },

  steps: [
    { // 0 — PROBLEM
      chapter: 'problem', short: 'Endless replay',
      title: 'A log that only ever grows',
      body: [
        `The write-ahead log makes every change durable: append the change to the log, and a crash can always be <span class="term">replayed</span> back into the data pages. But notice what "replayed" means with nothing else in place — recovery must start at the <em>very first</em> log record and walk the whole thing.`,
        `A database that has been up for weeks has a log of millions of records. The longer it runs, the longer a restart takes, and the log file never stops growing. Durability is fine; <b>bounded</b> recovery is the missing piece.`,
      ],
      callout: { kind: 'warn', text: 'With no checkpoint, recovery time and log size both grow without limit — they are tied to uptime, not to the work still in flight.' },
      aside: [
        { kind: 'practice', text: `This is why crash recovery and log-replay time are a headline operational metric: an engine that only replayed from log start would make a busy server take longer and longer to restart the longer it stayed up — exactly backwards from what operators need.` },
        { kind: 'gotcha', text: `The log also pins disk: nothing before the replay start can be deleted, so a server with no checkpoint mechanism would never be able to trim old <code>WAL</code> segments and would eventually fill its disk.` },
      ],
      metrics: { lsn: 4120, recoveryT: 180, ioOps: 0, ckpts: 0 },
      scene: { view: 'growing', note: 'No checkpoint: a crash replays the log from LSN 0.' },
    },
    { // 1 — SOLUTION
      chapter: 'solution', short: 'Checkpoint',
      title: 'Draw a "caught up to here" line',
      body: [
        `A <span class="term">checkpoint</span> is a periodic housekeeping pass. The database flushes every <b>dirty</b> page in the buffer pool out to disk, then writes a special CHECKPOINT record into the log at the current <span class="term">LSN</span> (log sequence number).`,
        `That record is a promise: everything the log describes up to this point is already safely in the data files. The disk and the log agree at this exact line.`,
      ],
      callout: { kind: 'insight', text: 'A checkpoint persists all dirty pages and stamps the log with an LSN where disk state and log state are known to match.' },
      aside: [
        { kind: 'practice', text: `In Postgres a checkpoint doesn't trust the OS to have flushed: after writing dirty buffers it issues <code>fsync</code> on the data files, then records the checkpoint's <b>redo</b> LSN (where replay must start) in the control file, not just the WAL.` },
        { kind: 'tryit', text: `You can force one by hand: <code>CHECKPOINT;</code> in <code>psql</code> flushes all dirty buffers immediately — handy right before taking a cold backup or benchmarking recovery.` },
      ],
      changes: ['+ flush all dirty pages', '+ write CHECKPOINT record', '~ disk caught up to LSN'],
      metrics: { lsn: 5120, recoveryT: 180, ioOps: 640, ckpts: 1 },
      scene: { view: 'checkpoint', note: 'Flush dirty pages, then stamp the log at LSN 5120.' },
    },
    { // 2 — HOW IT WORKS
      chapter: 'technique', short: 'Bounded recovery',
      title: 'Recover from the last mark',
      body: [
        `Now a crash is cheap. Recovery opens the log, jumps to the <em>last</em> checkpoint record, and replays only what came after it — the tail. Everything before the mark is already on disk, so replaying it would be wasted work.`,
        `Recovery time no longer depends on how long the server has been running. It depends only on how much happened since the last checkpoint — a small, roughly constant window.`,
      ],
      callout: { kind: 'tip', text: 'Recovery = replay the log from the last checkpoint to the end. The replay window is bounded by checkpoint interval, not uptime.' },
      aside: [
        { kind: 'practice', text: `Replay starts at the checkpoint's <em>redo</em> point, which can sit earlier in the log than the CHECKPOINT record itself — a spread-out "fuzzy" checkpoint keeps logging while it flushes, so recovery must cover every change that was still in flight when the flush began.` },
        { kind: 'gotcha', text: `Only <b>committed</b> work survives. Redo replays the tail to rebuild every page, then uncommitted transactions are rolled back — a crash mid-transaction leaves no partial row, because the commit record never made it to the log.` },
      ],
      metrics: { lsn: 5890, recoveryT: 6, ioOps: 640, ckpts: 1 },
      scene: { view: 'bounded', note: 'Replay the window from the checkpoint to the log end — nothing earlier.' },
    },
    { // 3 — HOW IT WORKS
      chapter: 'technique', short: 'Recycle',
      title: 'Throw away what you no longer need',
      body: [
        `The checkpoint also frees space. Any log segment that lies entirely <em>before</em> the checkpoint can never be needed for crash recovery again — its changes are all on disk. Once any archival copy is made, those segments are recycled or deleted.`,
        `So the log behaves like a sliding tape: it grows at the head as writes arrive and is trimmed at the tail as checkpoints advance, keeping total log size bounded.`,
      ],
      callout: { kind: 'insight', text: 'Segments older than the last checkpoint are recoverable-irrelevant — recycling them is what keeps the WAL from filling the disk.' },
      aside: [
        { kind: 'practice', text: `"No longer needed" has more claimants than recovery. Postgres will <em>not</em> recycle a segment still required by a replication slot, by <code>archive_command</code>, or by <code>wal_keep_size</code> — so a stuck replica can make <code>pg_wal/</code> grow unbounded even with frequent checkpoints.` },
        { kind: 'gotcha', text: `Rather than delete and re-create files, Postgres renames spent segments forward for reuse and keeps roughly a checkpoint's worth on hand, so free disk space doesn't visibly shrink and grow with every recycle.` },
      ],
      changes: ['+ recycle pre-checkpoint segments', '~ log size bounded', '− no unbounded growth'],
      metrics: { lsn: 5890, recoveryT: 6, ioOps: 640, ckpts: 1 },
      scene: { view: 'trim', note: 'Segments before the mark are freed; the log stays a bounded window.' },
    },
    { // 4 — TRADE-OFF
      chapter: 'tradeoff', short: 'Frequency',
      title: 'How often is often enough?',
      body: [
        `Checkpoints are not free: flushing every dirty page is a burst of write I/O that competes with live transactions. So frequency is a dial. Check in <b>often</b> and recovery is near-instant, but the server pays a steady drumbeat of flush storms.`,
        `Check in <b>rarely</b> and steady-state throughput is smooth, but a crash means a long replay and the log grows large between marks. Real systems spread the flush out (a slow, "fuzzy" checkpoint) to soften the spikes.`,
      ],
      callout: { kind: 'tip', text: 'Frequent checkpoints buy short recovery with ongoing I/O; rare checkpoints buy smooth writes with a long worst-case restart.' },
      aside: [
        { kind: 'practice', text: `Postgres exposes the dial as <code>max_wal_size</code> and <code>checkpoint_timeout</code> — a checkpoint fires when either the log grows past the size bound or the timer elapses, whichever comes first. <code>checkpoint_completion_target</code> then spreads the flush across most of that interval to avoid an I/O spike.` },
        { kind: 'gotcha', text: `Very frequent checkpoints quietly inflate the WAL itself: Postgres writes a <b>full-page image</b> the first time a page is touched after each checkpoint, so shortening the interval multiplies those full-page writes and can hurt throughput more than the flush does.` },
      ],
      metrics: { lsn: 7400, recoveryT: 6, ioOps: 3200, ckpts: 6 },
      scene: { view: 'tradeoff', note: 'Checkpoint often vs rarely — recovery time traded against write I/O.' },
    },
    { // 5 — RECAP
      chapter: 'recap', short: 'Recap',
      title: 'A reference point that bounds everything',
      body: [
        `A checkpoint is one small act with two big payoffs: by persisting all dirty pages and stamping a known-good LSN, it bounds <b>recovery time</b> (replay only the tail) and bounds <b>log size</b> (recycle everything older).`,
        `It is the hinge between the write-ahead log and crash recovery — the thing that turns "durable" into "durable <em>and</em> restartable in seconds." The only knob is how often to do it, weighed against flush I/O.`,
      ],
      callout: { kind: 'insight', text: 'Checkpoint = flush + mark. It converts an ever-growing log and an uptime-length replay into a bounded window you can tune.' },
      aside: [
        { kind: 'practice', text: `The same hinge shows up across engines under different names: Postgres and the classic ARIES algorithm call it a checkpoint, MySQL's <code>InnoDB</code> advances a "checkpoint LSN" against its redo log, and SQL Server runs recurring checkpoints to bound its recovery interval — all solving the identical bounded-recovery problem.` },
        { kind: 'tryit', text: `Watch one happen: set <code>log_checkpoints = on</code> in Postgres and the server log reports each checkpoint with how many buffers it wrote and how long the write and sync phases took — the clearest signal of whether your interval is too aggressive.` },
      ],
      metrics: { lsn: 7400, recoveryT: 6, ioOps: 3200, ckpts: 6 },
      scene: { view: 'recap', note: 'One periodic reference point bounds both recovery time and log size.' },
    },
  ],
};
