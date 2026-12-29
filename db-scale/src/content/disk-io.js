/* content/disk-io.js — the "Disk I/O" lesson, as DATA.
   Same shape as content/dbms.js: each step is { chapter, short, title, body[],
   callout, changes?, metrics, scene }. `scene` is a view-snapshot consumed by
   db/disk-io-scene.js. Rendered through the shared course shell. */

export const diskIoLesson = {
  id: 'disk-io',
  title: 'Disk I/O',
  group: 'Storage Engine',
  summary: 'Why reading a byte from disk costs a million times more than reading it from RAM — the mechanical and electronic physics that every storage structure is quietly designed around.',
  minutes: 9,
  level: 'intermediate',
  metrics: ['ioOps', 'latency', 'throughput', 'seeks'],
  legend: ['read', 'write'],
  goals: [
    { text: 'The latency wall between RAM and disk', step: 0 },
    { text: 'Inside an HDD: seek, rotate, transfer', step: 1 },
    { text: 'Inside an SSD: flash pages and erase blocks', step: 2 },
    { text: 'The true cost of a single I/O', step: 3 },
    { text: 'Write amplification and why SSDs wear out', step: 4 },
  ],

  check: {
    q: `An app updates the same 1 KB row on an SSD thousands of times a day. Why does the drive wear out faster than 1 KB per update would suggest?`,
    answer: 2,
    options: [
      { text: `The head must seek to the row on every update, wearing the platter`, why: `An SSD has no head, arm or platter: nothing moves, which is exactly why its random reads are so fast.` },
      { text: `Flash cells survive only a limited number of reads, and each update reads the row`, why: `The limited budget is erase cycles, not reads. Reading a page does not consume the cell’s life the way erasing a block does.` },
      { text: `Flash cannot overwrite in place, so a small change can force a block erase`, why: `Right. That is write amplification: a tiny logical write becomes a multi-MB erase-and-rewrite, and every erase spends one of the block’s limited cycles.` },
      { text: `Random writes are slow on flash, so the controller retries each one several times`, why: `Speed and wear are separate issues. The extra physical writes come from erase-before-rewrite, not from retries.` },
    ],
  },

  steps: [
    { // 0 — PROBLEM
      chapter: 'problem', short: 'Latency wall',
      title: 'The wall between RAM and disk',
      body: [
        `A CPU adds two numbers in under a nanosecond. Fetching a byte from RAM takes about a hundred nanoseconds. Fetching that same byte from a spinning disk takes <b>ten milliseconds</b> — roughly <span class="term">a hundred thousand times longer</span>.`,
        `Scaled to human time, if a RAM access felt like a sip of coffee, a disk access would be a two-week vacation. While the disk arm crawls to the data, the CPU could have run millions of instructions. This gap is the single most important fact in storage engineering.`,
      ],
      callout: { kind: 'warn', text: 'One disk I/O wastes millions of CPU cycles. A database is fast not because the CPU is fast, but because it avoids disk I/O wherever it possibly can.' },
      aside: [
        { kind: 'practice', text: `The classic "latency numbers" ladder: L1 cache ≈ 1&nbsp;ns, main memory ≈ 100&nbsp;ns, an SSD random read ≈ 100&nbsp;µs, and an HDD seek ≈ 10&nbsp;ms. Each step down is roughly a 100–1000× jump in cost.` },
        { kind: 'gotcha', text: `Even an SSD, 100× faster than a spinning disk, is still ~1000× slower than RAM — so "we moved to flash" shrinks the wall but never removes it. Avoiding the trip entirely, by caching the page, still wins by orders of magnitude.` },
      ],
      metrics: { ioOps: 1, latency: 10, throughput: 0, seeks: 1 },
      scene: { view: 'bottleneck', note: 'Nanoseconds in silicon, milliseconds on disk — a hundred-thousand-fold cliff.' },
    },
    { // 1 — HOW IT WORKS
      chapter: 'technique', short: 'Inside an HDD',
      title: 'A spinning disk, measured in moving parts',
      body: [
        `A hard drive stores bits as magnetic marks on a platter that spins thousands of times a minute. To read one, a mechanical arm must physically swing the head to the right <span class="term">track</span> — that is <b>seek time</b>. Then it waits for the platter to rotate the right <span class="term">sector</span> under the head — <b>rotational delay</b>. Only then does the <b>transfer</b> begin.`,
        `Seek and rotation are mechanical, so they dominate: a random read spends almost all its time moving metal into position, and almost none actually reading.`,
      ],
      callout: { kind: 'insight', text: 'HDD cost = seek + rotational delay + transfer. The first two are mechanical motion — which is exactly why random access on a HDD is so brutally slow.' },
      aside: [
        { kind: 'practice', text: `Rotational delay follows straight from RPM: a <b>7200&nbsp;RPM</b> drive turns once every 8.3&nbsp;ms, so the average wait for the right sector to arrive is half that, ≈&nbsp;<b>4.2&nbsp;ms</b> — before any bytes are read.` },
        { kind: 'gotcha', text: `This caps random throughput brutally: a 7200&nbsp;RPM drive sustains only ~<b>100–200 random IOPS</b>, versus hundreds of MB/s sequential. The 1000× gap between the two is why HDD-era databases obsess over turning random access into sequential scans.` },
      ],
      changes: ['+ seek: arm → track', '+ rotate: platter → sector', '+ transfer: read bytes'],
      metrics: { ioOps: 1, latency: 10, throughput: 120, seeks: 1 },
      scene: { view: 'hdd', note: 'Arm seeks to the track, platter rotates to the sector, then bytes flow.' },
    },
    { // 2 — HOW IT WORKS
      chapter: 'technique', short: 'Inside an SSD',
      title: 'Flash: fast, but with its own rules',
      body: [
        `A solid-state drive has no moving parts. Data lives in <span class="term">flash cells</span>, grouped into <b>pages</b> (the unit you read and write, a few KB) which are grouped into <b>erase blocks</b> (the unit you can erase, a few MB). Many flash chips sit on parallel <b>channels</b>, so the controller reads several at once.`,
        `With no arm to move, a random read is nearly as fast as a sequential one — microseconds, not milliseconds. That single property reshapes everything a storage engine is allowed to assume.`,
      ],
      callout: { kind: 'tip', text: 'SSD random reads are ~100× faster than HDD because nothing moves. Read in pages, erase in blocks, spread across parallel channels.' },
      aside: [
        { kind: 'practice', text: `The read/erase size mismatch is real and large: flash pages are a few KB (commonly <b>4–16&nbsp;KB</b>) while an erase block bundles hundreds of them into the <b>megabyte</b> range. You can read or program a single page, but erasing is all-or-nothing per block.` },
        { kind: 'gotcha', text: `The parallel channels mean sheer <em>queue depth</em> matters: a single-threaded synchronous read uses one channel and sees a fraction of the drive's rated IOPS. NVMe exposes deep command queues precisely so many requests fly in parallel across chips.` },
      ],
      changes: ['+ flash pages (read unit)', '+ erase blocks (erase unit)', '+ parallel channels'],
      metrics: { ioOps: 1, latency: 1, throughput: 550, seeks: 0 },
      scene: { view: 'ssd', note: 'No moving parts — flash pages in erase blocks, read in parallel across channels.' },
    },
    { // 3 — HOW IT WORKS
      chapter: 'technique', short: 'Anatomy of an I/O',
      title: 'What one read actually costs',
      body: [
        `Stack the costs and the contrast is stark. On a HDD, one random read is <b>seek (~4 ms) + rotation (~4 ms) + transfer (~0.1 ms)</b> — the data movement is a rounding error next to the mechanical wait.`,
        `On an SSD, there is no seek and no rotation: the cost is essentially just <b>transfer plus a little controller overhead</b>, well under a tenth of a millisecond. Same byte, two completely different bills.`,
      ],
      callout: { kind: 'insight', text: 'On a HDD, positioning dwarfs transfer. On an SSD, positioning is free — so the whole cost model, and the data structures built on it, change.' },
      aside: [
        { kind: 'practice', text: `Put it in IOPS: an HDD manages ~<b>100–200</b> random reads per second, while a consumer NVMe SSD does hundreds of thousands — a <b>1000×</b> gap. The byte is the same; the bill is set almost entirely by positioning.` },
        { kind: 'gotcha', text: `Because SSD positioning is free, the old B-tree instinct of "minimise the depth of the tree to minimise seeks" loses force — which is part of why flash-era designs like LSM-trees happily trade more reads for cheaper, sequential writes.` },
      ],
      changes: ['HDD: 8 ms positioning', 'SSD: ~0.05 ms, no positioning', '~ latency collapses'],
      metrics: { ioOps: 1, latency: 8, throughput: 550, seeks: 1 },
      scene: { view: 'cost', note: 'HDD pays seek + rotate + transfer; the SSD pays transfer alone.' },
    },
    { // 4 — TRADE-OFF
      chapter: 'tradeoff', short: 'Write amplification',
      title: 'Why SSDs wear out',
      body: [
        `SSDs have a catch: a flash page cannot be overwritten in place. To change even one byte, the controller must <span class="term">read</span> the surrounding data, <span class="term">erase</span> the whole block, and <span class="term">rewrite</span> everything back. A tiny logical write becomes a large physical one — <b>write amplification</b>.`,
        `Worse, each erase block tolerates only so many erase cycles before it dies, so amplification literally shortens the drive's life. This is why append-only designs like LSM-trees, which turn random writes into big sequential ones, are so kind to flash.`,
      ],
      callout: { kind: 'warn', text: 'A 1 KB logical write can trigger a multi-MB erase-and-rewrite. Write amplification burns throughput and wears the flash — minimise and batch your writes.' },
      aside: [
        { kind: 'practice', text: `This is why flash cells are rated in finite program/erase cycles, and why denser cells store more per cell but endure fewer writes: SLC lasts far longer than the TLC/QLC cells in cheap consumer drives. Controllers spread the damage with <b>wear levelling</b> and keep spare capacity (<b>over-provisioning</b>) to absorb rewrites.` },
        { kind: 'gotcha', text: `<code>TRIM</code> matters here: without it the SSD does not know a deleted block is free, so it faithfully copies dead data during garbage collection — inflating write amplification. The filesystem must tell the drive what is no longer in use.` },
      ],
      changes: ['small write → full-block rewrite', '+ wear per erase cycle', '~ sequential writes win'],
      metrics: { ioOps: 6, latency: 3, throughput: 90, seeks: 0 },
      scene: { view: 'amplification', note: 'One small logical write forces a read–erase–rewrite of an entire block.' },
    },
    { // 5 — RECAP
      chapter: 'recap', short: 'Recap',
      title: 'The constraint everything is built around',
      body: [
        `Two devices, two cost shapes. A <b>HDD</b> pays seek + rotation + transfer, so it loves big sequential reads and hates random ones. An <b>SSD</b> reads randomly for almost free but erases in whole blocks, so it rewards batched, sequential writes and punishes tiny scattered ones.`,
        `Every structure ahead — pages, buffer pools, B-trees, LSM-trees — exists to turn the access pattern the application wants into the access pattern the disk is good at. Disk I/O is the bottleneck the whole storage engine is engineered around.`,
      ],
      callout: { kind: 'insight', text: 'HDD: sequential good, random bad. SSD: random reads cheap, writes erase whole blocks. Shape your I/O to the device and the database flies.' },
      aside: [
        { kind: 'practice', text: `The device shapes the whole design choice: B-trees were built for seek-bound HDDs, updating pages in place to keep reads shallow, while LSM-trees (<code>RocksDB</code>, Cassandra) batch random writes into sequential flushes to suit flash — the same data, two engines, because the disk underneath is different.` },
        { kind: 'tryit', text: `See the gap on your own machine: <code>fio --name=randread --rw=randread --bs=4k --size=1G --numjobs=1</code> versus <code>--rw=read</code> (sequential). On an SSD the two are close; on an HDD sequential can be 100× the random throughput.` },
      ],
      metrics: { ioOps: 1, latency: 1, throughput: 550, seeks: 0 },
      scene: { view: 'recap', note: 'Match the access pattern to the device — the one rule beneath every storage structure.' },
    },
  ],
};
