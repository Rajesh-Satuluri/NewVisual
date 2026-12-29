/* content/buffer-pool-replacement.js — "Buffer Pool Replacement" lesson, as DATA.
   Same shape as content/dbms.js: each step is { chapter, short, title, body[],
   callout, changes?, metrics, scene }. `scene` is a view-snapshot consumed by
   db/buffer-pool-replacement-scene.js. */

import { fmt } from '../db/learn-cards.js';

/* Sequential flooding, worst case: a one-pass scan of S pages through a full
   pool of B frames whose hot set (H pages) was used more recently than the
   other B − H, and is not touched while the scan runs. Plain LRU evicts the
   cold pages first, then the hot ones; a scan ring (PostgreSQL: 256 KB = 32
   pages) takes at most RING frames and then recycles its own. */
const RING = 32, PAGE = 8192, REREAD_MS = 0.1;   // re-read: ~100 µs random SSD read
const hotOf = v => Math.round(v.pool * v.hot / 100);
const lostWith = (v, used) => Math.min(hotOf(v), Math.max(0, used - (v.pool - hotOf(v))));
const lruLost = v => lostWith(v, v.scan);
const ringLost = v => lostWith(v, Math.min(v.scan, RING));
const pagesFmt = n => `${fmt.big(n)} pages · ${fmt.bytes(n * PAGE)}`;

export const bufferPoolReplacementLesson = {
  id: 'buffer-pool-replacement',
  title: 'Buffer Pool Replacement',
  group: 'Storage Engine',
  summary: 'The buffer pool is full and a new page needs a frame — so which resident page do you throw out? The eviction policy is the whole ballgame for hit rate.',
  minutes: 12,
  level: 'intermediate',
  metrics: ['hitRate', 'evictions', 'pages', 'memory'],
  legend: ['read', 'write'],
  goals: [
    { text: 'Why a full pool forces an eviction decision on every miss', step: 0 },
    { text: 'LRU: evict the least-recently-used page', step: 1 },
    { text: 'Clock / second-chance: LRU’s cost without LRU’s bookkeeping', step: 2 },
    { text: 'Sequential flooding — the attack that breaks plain LRU', step: 3 },
    { text: 'Scan-resistant policies that protect the hot working set', step: 4 },
    { text: 'How big a scan it takes to wipe out the hot set', step: 5 },
  ],

  check: {
    q: `A 1&nbsp;GB buffer pool holds a 400&nbsp;MB hot set that daytime queries hit constantly. Every night a report scans a 50&nbsp;GB table once, through plain LRU. What happens to the hot set, and what actually prevents it?`,
    answer: 2,
    options: [
      { text: 'Nothing happens: the scan pages are new, so LRU evicts them first', why: 'LRU ranks by recency, and a page just read by the scan is the most recent of all. It is the hot pages, untouched during the scan, that drift to the cold end.' },
      { text: 'The hot set is flushed, and doubling the pool to 2 GB stops it', why: 'A 50 GB scan is far bigger than a 2 GB pool too. With plain LRU, any scan larger than the pool’s spare frames still pushes the hot set out.' },
      { text: 'The hot set is flushed; a small scan ring stops it', why: 'Right. Under LRU the 50 GB of use-once pages evict everything. A scan ring (or midpoint / probation insertion) lets the scan recycle a few frames and leaves the hot set alone.' },
      { text: 'The hot set is flushed; switching from LRU to Clock stops it', why: 'Clock is an approximation of LRU: each scan page gets its reference bit set, so the hand clears and evicts the hot pages just the same.' },
    ],
  },

  steps: [
    { // 0 — PROBLEM
      chapter: 'problem', short: 'Pool full',
      title: 'The pool is full. Something must go.',
      body: [
        `Every frame in the buffer pool holds a page. Now a query asks for page <code>42</code>, which isn’t resident — a <span class="term">buffer miss</span>. To read it from disk you need a free frame, and there are none.`,
        `So before the newcomer can load, the pool must <b>evict</b> a victim: pick a resident page, write it back if it’s dirty, and free its frame. The only question is <em>which</em> page — and that single choice decides how often you hit RAM versus the disk.`,
      ],
      callout: { kind: 'warn', text: 'A miss on a full pool is never just a read — it is an eviction plus a read. Choose the victim badly and you evict the page you need next.' },
      aside: [
        { kind: 'practice', text: `A page can't be evicted while it is <b>pinned</b> — in active use by a running operation — so real buffer managers keep a pin/reference count per frame and only ever consider unpinned frames as victims.` },
        { kind: 'gotcha', text: `Evicting a <em>dirty</em> victim means writing it back first, and the WAL rule forbids that until the page's log records are on disk — so an eviction can stall on a log flush before its frame is even free.` },
      ],
      metrics: { hitRate: 50, evictions: 0, pages: 8, memory: 64 },
      beats: [
        { say: 'A query asks for page 42. It is not resident: a buffer miss.', show: ['p42', 'needs a frame'], para: 0,
          fx: [{ pulse: 'p42', tone: 'bad' }] },
        { say: 'Reading it from disk needs a free frame, but all eight frames already hold pages.', show: ['p3', 'p9', 'p1', 'p7', 'p5', 'p2', 'p8', 'p4', 'BUFFER POOL · RAM'], para: 0,
          fx: [{ sweep: ['p3', 'p9', 'p1', 'p7', 'p5', 'p2', 'p8', 'p4'], each: 170 }, { tag: ['p42', 'no free frame'], tone: 'bad', below: true }] },
        { say: 'So the pool must evict a victim first: pick a resident page, write it back if dirty, free its frame.', show: ['p3', 'p9', 'p1', 'p7', 'p5', 'p2', 'p8', 'p4', 'POOL FULL'], para: 1,
          fx: [{ pulse: ['p3', 'p9', 'p1', 'p7', 'p5', 'p2', 'p8', 'p4'], tone: 'warn' }] },
        { say: 'Only then can page 42 be read in. Which page goes decides how often reads hit RAM instead of disk.', show: ['p42', 'p3', 'p9', 'p1', 'p7', 'p5', 'p2', 'p8', 'p4'], para: 1,
          fx: [{ fly: ['p42', 'p3'], kind: 'read', label: 'p42' }, { tag: ['p42', 'which victim?'], tone: 'warn', below: true }] },
      ],
      scene: { view: 'full', note: '8 of 8 frames occupied — page 42 arrives with nowhere to land.' },
    },
    { // 1 — SOLUTION
      chapter: 'solution', short: 'LRU',
      title: 'LRU: throw out the coldest page',
      body: [
        `The classic answer is <span class="term">LRU</span> — Least Recently Used. Order the frames by last touch: the page you used most recently sits at the <b>hot</b> end, the one untouched longest at the <b>cold</b> end.`,
        `On a miss, evict the page at the cold end and insert the newcomer at the hot end. Every access moves its page back to the front. The bet is simple and usually right: a page used recently will be used again soon.`,
      ],
      callout: { kind: 'insight', text: 'LRU approximates “keep what the workload actually touches.” It exploits temporal locality — the backbone assumption of every cache.' },
      aside: [
        { kind: 'practice', text: `Textbook linked-list LRU is rare inside real engines because moving a frame to the list head on <em>every</em> access needs a latch that becomes a contention point; PostgreSQL instead runs a clock sweep over its shared buffers.` },
        { kind: 'gotcha', text: `LRU is provably <em>pessimal</em> for a loop larger than the pool: repeatedly scanning N+1 pages through N frames evicts exactly the page you're about to reuse, driving the hit rate to 0%.` },
      ],
      changes: ['+ recency order per frame', '~ evict the cold end', '+ insert at the hot end'],
      metrics: { hitRate: 78, evictions: 1, pages: 8, memory: 64 },
      beats: [
        { say: 'LRU keeps the frames in recency order: most recently used at the hot end, untouched longest at the cold end.', show: ['#q1', '#q2', '#q3', '#q4', '#q5', 'HOT · most recent', 'COLD · least recent'], para: 0,
          fx: [{ sweep: ['#q1', '#q2', '#q3', '#q4', '#q5'], each: 260 }] },
        { say: 'Page 42 misses. The victim is the page at the cold end: p2, untouched the longest.', show: ['#new', '#q5', 'COLD · least recent'], para: 1,
          fx: [{ pulse: '#new', tone: 'bad' }, { pulse: '#q5', tone: 'bad' }, { tag: ['#q5', 'least recent'], tone: 'bad' }] },
        { say: 'p2 is evicted out of the cold end and written back to disk, freeing its frame.', show: ['#q5', '#disk', 'written back'], para: 1,
          fx: [{ fly: ['#q5', '#disk'], kind: 'flush', label: 'p2' }, { cross: '#q5' }] },
        { say: 'p42 is read in and enters at the hot end, as the most recently used page.', show: ['#new', '#q0', 'HOT · most recent'], para: 1,
          fx: [{ fly: ['#new', '#q0'], kind: 'read', label: 'p42' }, { grow: '#q0' }] },
        { say: 'Every later access moves its page back to the hot end. The bet: a page used recently will be used again soon.', show: ['#q0', '#q1', '#q2', '#q3', '#q4', 'HOT · most recent'], para: 1,
          fx: [{ sweep: ['#q4', '#q3', '#q2', '#q1', '#q0'], each: 220 }, { tag: ['#q0', 'stays hot'], tone: 'good' }] },
      ],
      scene: { view: 'lru', note: 'Evict the least-recently-used frame; the newcomer enters hot.' },
    },
    { // 2 — TECHNIQUE
      chapter: 'technique', short: 'Clock',
      title: 'Clock: LRU on the cheap',
      body: [
        `True LRU means moving a frame to the head of a list on <em>every single access</em> — too much bookkeeping for a hot pool. <span class="term">Clock</span> (second-chance) approximates it with one <b>reference bit</b> per frame.`,
        `A hand sweeps the frames in a ring. When a page is used, its bit is set to <code>1</code>. On eviction the hand advances: a frame with bit <code>1</code> gets a second chance — clear it to <code>0</code> and move on; the first frame it finds already at <code>0</code> is the victim.`,
      ],
      callout: { kind: 'tip', text: 'Clock gives near-LRU quality for the price of one bit and a moving pointer. It is what real buffer pools actually run.' },
      aside: [
        { kind: 'practice', text: `PostgreSQL's buffer manager is a clock variant with a small <em>usage count</em> rather than a single bit: each access bumps the count, and the sweeping hand decrements it, so hotter pages survive several sweeps before eviction.` },
        { kind: 'tryit', text: `The <code>pg_buffercache</code> extension exposes per-frame state: <code>SELECT usagecount, count(*) FROM pg_buffercache GROUP BY 1 ORDER BY 1;</code> shows how the sweep's usage counts are distributed right now.` },
      ],
      changes: ['+ one reference bit / frame', '~ set bit on access', '+ sweep: clear 1→0, evict first 0'],
      metrics: { hitRate: 76, evictions: 2, pages: 8, memory: 64 },
      beats: [
        { say: 'No list to reshuffle: each frame just carries one reference bit, set to 1 whenever its page is used.', show: ['bit 1', 'p3', 'p1', 'p5', 'CLOCK · one reference bit'], para: 0,
          fx: [{ pulse: ['p3', 'p1', 'p5'], tone: 'good' }] },
        { say: 'Page 42 misses and needs a frame. The hand sweeps the ring, starting at p3.', show: ['#new', 'hand', 'p3'], para: 1,
          fx: [{ pulse: '#new', tone: 'bad' }, { draw: ['hand', 'p3'] }] },
        { say: 'p3 has bit 1, so it gets a second chance: clear its bit to 0 and move on.', show: ['p3', 'hand'], para: 1,
          fx: [{ tag: ['p3', 'bit 1 → 0'], tone: 'good' }, { pulse: 'p3', tone: 'good' }] },
        { say: 'p9 already has bit 0: it is the first frame found at 0, so it is the victim.', show: ['p9', 'hand'], para: 1,
          fx: [{ draw: ['hand', 'p9'], tone: 'bad' }, { cross: 'p9' }] },
        { say: 'p42 takes p9’s frame with its bit set to 1. Near-LRU quality for one bit and a moving pointer.', show: ['#new', 'p9', 'hand'], para: 1,
          fx: [{ fly: ['#new', 'p9'], kind: 'read', label: 'p42' }, { grow: 'p9' }, { tag: ['p9', 'p42 · bit 1'], tone: 'good' }] },
      ],
      scene: { view: 'clock', note: 'The hand clears set bits (second chance) and evicts the first bit-0 frame.' },
    },
    { // 3 — PROBLEM
      chapter: 'problem', short: 'Flooding',
      title: 'Sequential flooding breaks LRU',
      body: [
        `Now run one big table scan. It streams thousands of pages through the pool, each touched <em>exactly once</em> and never again. But to plain LRU every one of them looks “most recently used,” so each scan page marches to the hot end and shoves the real working set out the cold end.`,
        `When the scan ends, the hot pages your other queries needed are gone — evicted by data that will never be read again. Hit rate collapses. This is <span class="term">sequential flooding</span>.`,
      ],
      callout: { kind: 'warn', text: 'A one-pass scan is poison for LRU: use-once pages evict use-many pages. Recency lies when a page’s first touch is also its last.' },
      aside: [
        { kind: 'practice', text: `PostgreSQL defuses this with <b>ring buffers</b>: large sequential scans, <code>COPY</code>, and VACUUM confine themselves to a small fixed-size ring of buffers instead of the whole pool, so a big scan can't flush the shared working set.` },
        { kind: 'gotcha', text: `The same trap bites any plain-LRU cache in front of a full scan — the OS page cache and app-level caches included — which is why "add more cache" alone rarely fixes a scan-heavy workload.` },
      ],
      changes: ['+ large sequential scan', '~ one-use pages flood the hot end', '− working set evicted'],
      metrics: { hitRate: 31, evictions: 7, pages: 8, memory: 64 },
      beats: [
        { say: 'A big table scan starts streaming pages through the pool, each touched exactly once.', show: ['scan', 's1', 's2', 's3', 's4', 's5'], para: 0,
          fx: [{ fly: ['scan', 's1'], kind: 'read', label: 'scan page' }, { sweep: ['s1', 's2', 's3', 's4', 's5'], each: 260 }] },
        { say: 'To plain LRU each scan page looks most recently used, so every one lands at the hot end.', show: ['s1', 's2', 's3', 's4', 's5', 'POOL · flooded'], para: 0,
          fx: [{ tag: ['s1', 'most recent'], tone: 'warn' }, { pulse: ['s1', 's2', 's3', 's4', 's5'], tone: 'warn' }] },
        { say: 'That shoves the real working set, p7 and p1, out of the cold end.', show: ['s5', 'p7', 'p1'], para: 0,
          fx: [{ fly: ['s5', 'p7'], kind: 'bad', label: 'p7' }, { fly: ['s5', 'p1'], kind: 'bad', label: 'p1' }] },
        { say: 'The scan ends. Other queries ask for p7 and p1 again: both miss and must be re-read from disk.', show: ['p7', 'p1', 'working set evicted'], para: 1,
          fx: [{ tag: ['p7', 'MISS'], tone: 'bad' }, { tag: ['p1', 'MISS'], tone: 'bad' }] },
        { say: 'Meanwhile the pool is full of pages nobody will read again. Hit rate collapses: sequential flooding.', show: ['s1', 's2', 's3', 's4', 's5', 'POOL · flooded'], para: 1,
          fx: [{ pulse: ['s1', 's2', 's3', 's4', 's5'], tone: 'bad' }, { tag: ['s3', 'never reused'], tone: 'bad', below: true }] },
      ],
      scene: { view: 'flooding', note: 'Use-once scan pages flood in and evict the pages real queries need.' },
    },
    { // 4 — SOLUTION
      chapter: 'solution', short: 'Scan-resistant',
      title: 'Protect the pages that earn it',
      body: [
        `The fix is to stop trusting a <em>single</em> touch. <span class="term">LRU-K</span> remembers the time of each page’s K-th most recent access (K=2 is common): a page needs to be referenced twice before it’s treated as hot, so a one-pass scan page never displaces a genuinely frequent page.`,
        `Real systems layer this — a probation queue for newcomers, a protected queue for pages touched again (2Q, ARC, LRU-K). Scan pages pass through probation and leave; the hot working set stays resident.`,
      ],
      callout: { kind: 'insight', text: 'Frequency beats raw recency: require a second reference before promotion, and sequential floods lose their power to evict your hot set.' },
      aside: [
        { kind: 'practice', text: `MySQL's InnoDB splits its LRU list into <b>young</b> and <b>old</b> sublists with <em>midpoint insertion</em>: a freshly read page enters the old sublist and is only promoted to young if touched again after a short time window, so one-pass scan pages age out of the old end without ever disturbing the hot set.` },
        { kind: 'tryit', text: `<code>SHOW ENGINE INNODB STATUS\\G</code> reports the buffer-pool hit rate and the young/old sublist activity live, so you can watch a big scan's effect on the LRU as it runs.` },
      ],
      changes: ['+ track the K-th-last access', '~ one-touch pages stay on probation', '+ hot set protected'],
      metrics: { hitRate: 74, evictions: 3, pages: 8, memory: 64 },
      beats: [
        { say: 'Stop trusting a single touch. Every page’s first reference lands in probation.', show: ['#pb0', '#pb1', '#pb2', '#pb3', 'PROBATION · first touch'], para: 0,
          fx: [{ sweep: ['#pb0', '#pb1', '#pb2', '#pb3'], each: 260 }] },
        { say: 'p2 is referenced a second time. Now it counts as hot.', show: ['#pb0', '2nd touch → promote'], para: 0,
          fx: [{ pulse: '#pb0', tone: 'good' }, { tag: ['#pb0', '2nd touch'], tone: 'good' }] },
        { say: 'So p2 is promoted into the protected queue, alongside the hot pages.', show: ['#pb0', '#pr3', 'PROTECTED · touched ≥ 2×', '2nd touch → promote'], para: 1,
          fx: [{ fly: ['#pb0', '#pr3'], kind: 'read', label: 'p2' }, { grow: '#pr3' }] },
        { say: 'Scan pages s1 and s2 are never touched again. They age out of probation and leave.', show: ['#pb2', '#pb3', '#disk', 'scan pages leave'], para: 1,
          fx: [{ fly: ['#pb2', '#disk'], kind: 'write', label: 's1' }, { fly: ['#pb3', '#disk'], kind: 'write', label: 's2' }] },
        { say: 'The protected hot set is never displaced by the scan. Frequency beats raw recency.', show: ['#pr0', '#pr1', '#pr2', '#pr3', 'PROTECTED · touched ≥ 2×'], para: 1,
          fx: [{ sweep: ['#pr0', '#pr1', '#pr2', '#pr3'], each: 200 }, { lock: '#pr0', label: 'safe', tone: 'good' }] },
      ],
      scene: { view: 'lru-k', note: 'A second reference promotes a page; one-touch scan pages bounce off probation.' },
    },
    { // 5 — IN NUMBERS
      chapter: 'numbers', short: 'In numbers',
      title: 'How big a scan it takes',
      body: [
        `Under plain LRU each scan page enters as the most recent, and each miss evicts from the cold end. The pool's spare, non-hot frames go first; after that every further scan page costs one hot page. So the hot pages lost are <code>min(hot, max(0, scan − (pool − hot)))</code>: zero for a small scan, all of them once the scan is bigger than the pool.`,
        `A scan ring changes the input to that formula: the scan may only take a few frames (32 here) and then recycles its own, so even a huge scan never reaches the hot set. Try growing the pool: unless it outgrows the table, LRU still loses everything.`,
      ],
      callout: { kind: 'insight', text: 'With plain LRU the damage depends on scan size versus spare frames, not on how valuable the hot pages are. Tables are routinely bigger than RAM, so one scan is enough.' },
      calc: {
        title: 'One table scan through the pool: hot pages lost',
        intro: `8&nbsp;KB pages. The hot pages are assumed untouched while the scan runs (a nightly report, say). The ring is PostgreSQL's <b>256&nbsp;KB</b> scan ring (32 pages); a lost page costs a random SSD read of about <b>100&nbsp;µs</b> to bring back.`,
        inputs: [
          { id: 'pool', label: 'Buffer pool', min: 1000, max: 1000000, value: 131072, log: true, step: 1, fmt: pagesFmt },
          { id: 'hot', label: 'Hot set, share of the pool', min: 10, max: 90, step: 5, value: 40, unit: '%' },
          { id: 'scan', label: 'Table scanned once', min: 1000, max: 100000000, value: 1250000, log: true, step: 1, fmt: pagesFmt },
        ],
        outputs: [
          { label: 'Hot pages lost · plain LRU', value: v => lruLost(v), fmt: fmt.big, tone: v => lruLost(v) > 0 ? 'bad' : 'good', hint: 'of the hot set' },
          { label: 'Hot pages lost · scan ring', value: v => ringLost(v), fmt: fmt.big, tone: v => ringLost(v) > 0 ? 'warn' : 'good' },
          { label: 'Hot-set hit rate just after · LRU', value: v => 1 - lruLost(v) / hotOf(v), fmt: n => fmt.pct(n, 0), tone: (v, n) => n < 0.5 ? 'bad' : n < 1 ? 'warn' : 'good' },
          { label: 'Re-reading the lost pages', value: v => lruLost(v) * REREAD_MS, fmt: fmt.time, hint: 'random reads, one by one' },
        ],
        bars: {
          title: 'Hot pages still in the pool after the scan',
          fmt: fmt.big,
          items: v => [
            { label: 'Before the scan', value: hotOf(v) },
            { label: 'After · plain LRU', value: hotOf(v) - lruLost(v), tone: 'bad' },
            { label: 'After · scan ring', value: hotOf(v) - ringLost(v), tone: 'good' },
          ],
        },
        note: v => {
          const H = hotOf(v), spare = v.pool - H, L = lruLost(v);
          if (L === 0) return `The scan (${fmt.big(v.scan)} pages) fits in the pool's ${fmt.big(spare)} spare frames, so even plain LRU keeps all ${fmt.big(H)} hot pages. Scan a table bigger than that to see flooding.`;
          return `Scanning <b>${fmt.bytes(v.scan * PAGE)}</b> through plain LRU evicts <b>${fmt.big(L)}</b> of the ${fmt.big(H)} hot pages${L === H ? ' (all of them)' : ''}, and winning them back costs about <b>${fmt.time(L * REREAD_MS)}</b> of random reads. The 32-page ring loses <b>${fmt.big(ringLost(v))}</b>.`;
        },
      },
      beats: [
        { say: 'Under plain LRU every scan page enters at the hot end, as the most recently used.', show: ['#new', '#q0', 'HOT · most recent'], para: 0,
          fx: [{ fly: ['#new', '#q0'], kind: 'read', label: 'scan page' }, { tag: ['#q0', 'most recent'], tone: 'warn' }] },
        { say: 'Each one pushes the coldest page out. At first those are the pool’s spare pages, not the hot ones.', show: ['#q5', '#disk', 'COLD · least recent'], para: 0,
          fx: [{ fly: ['#q5', '#disk'], kind: 'flush', label: 'evict' }, { cross: '#q5' }] },
        { say: 'Once the scan outnumbers the spare frames, the hot pages reach the cold end and are evicted too.', show: ['#q1', '#q2', '#q3', '#q4', '#q5', 'COLD · least recent'], para: 0,
          fx: [{ sweep: ['#q1', '#q2', '#q3', '#q4', '#q5'], each: 220 }, { tag: ['#q4', 'hot · next out'], tone: 'bad' }] },
        { say: 'A scan ring keeps the scan in a few recycled frames, so the cold end never reaches the hot set.', show: ['#q0', '#q1', '#q2', 'HOT · most recent'], para: 1,
          fx: [{ pulse: ['#q1', '#q2'], tone: 'good' }, { tag: ['#q1', 'kept'], tone: 'good', below: true }] },
      ],
      metrics: { hitRate: 74, evictions: 3, pages: 8, memory: 64 },
      scene: { view: 'lru', note: 'Scan pages enter hot; the cold end feeds evictions, spare pages first, then the hot set.' },
    },
    { // 6 — MISCONCEPTION
      chapter: 'myth', short: 'Misconception',
      title: '“A bigger pool protects you from big scans”',
      myth: {
        wrong: 'Give the buffer pool enough memory and a full table scan can no longer flush the hot pages.',
        right: 'With plain LRU, any scan larger than the pool’s spare frames evicts the hot set, and tables are routinely bigger than RAM. What protects the hot set is a policy change: a scan ring, or probation / midpoint insertion.',
        why: 'LRU ranks pages only by when they were last touched, and a scan touches every page it reads. More memory only raises the threshold; the first table larger than that threshold floods the pool all the same.',
      },
      body: [
        `Adding memory is the usual first fix for a cache problem, and here it seems to help: a scan that used to flood the pool now fits beside the hot set. Until the next, larger table.`,
        `The scan wins whenever it reads more pages than the pool has spare frames, so the pool would have to outgrow your biggest table. Real engines fix the policy instead: PostgreSQL gives big scans a small ring, and InnoDB inserts new pages at a midpoint so one touch never makes a page "young".`,
      ],
      callout: { kind: 'warn', text: 'More RAM raises the bar a scan has to clear; it does not change who wins once it clears it. Scan resistance is a property of the policy, not the size.' },
      beats: [
        { say: 'The myth: with a big enough pool, p7 and p1 stay safe while the scan passes through.', show: ['p7', 'p1', 'scan'], para: 0,
          fx: [{ pulse: ['p7', 'p1'], tone: 'good' }, { tag: ['p7', 'safe?'], tone: 'warn' }] },
        { say: 'But the scan reads more pages than any pool holds, and to LRU each one is the most recent.', show: ['scan', 's1', 's2', 's3', 's4', 's5', 'POOL · flooded'], para: 1,
          fx: [{ sweep: ['s1', 's2', 's3', 's4', 's5'], each: 200 }, { tag: ['s5', 'most recent'], tone: 'warn' }] },
        { say: 'So once the spare frames are used up, p7 and p1 are pushed out, however large the pool was.', show: ['s5', 'p7', 'p1', 'working set evicted'], para: 1,
          fx: [{ fly: ['s5', 'p7'], kind: 'bad', label: 'p7' }, { cross: 'p7' }, { cross: 'p1' }] },
      ],
      metrics: { hitRate: 74, evictions: 3, pages: 8, memory: 64 },
      scene: { view: 'flooding', note: 'However big the pool, a scan bigger than its spare frames floods it under LRU.' },
    },
    { // 7 — RECAP
      chapter: 'recap', short: 'Recap',
      title: 'Pick a victim, keep the hot set',
      body: [
        `Replacement policy is a spectrum of guesses about the future. <b>LRU</b> bets on recency; <b>Clock</b> delivers almost the same guess for the cost of one bit; <b>LRU-K / 2Q / ARC</b> add frequency so a scan can’t wreck the pool.`,
        `All of them chase one goal: when a frame must be freed, give up the page least likely to be needed next — and keep the hottest working set resident so most reads never touch the disk.`,
      ],
      callout: { kind: 'insight', text: 'Recency → Clock (cheap) → scan-resistance (LRU-K/2Q/ARC). The whole art is evicting the page you’ll miss least.' },
      aside: [
        { kind: 'practice', text: `The ceiling every policy is measured against is <b>Bélády's optimal (MIN)</b> — evict the page whose next use is furthest in the future; it needs knowledge of the future, so it's unimplementable, but it bounds the best hit rate achievable.` },
        { kind: 'gotcha', text: `Giving FIFO more frames can <em>lower</em> its hit rate — <b>Bélády's anomaly</b> — but stack algorithms like LRU are provably immune: a bigger pool can never hurt them.` },
      ],
      metrics: { hitRate: 81, evictions: 3, pages: 8, memory: 64 },
      beats: [
        { say: 'LRU bets on recency: evict the page untouched the longest.', show: ['LRU', 'evict the coldest'], para: 0,
          fx: [{ pulse: 'LRU' }] },
        { say: 'Clock makes almost the same guess for the cost of one reference bit per frame.', show: ['Clock', 'one bit, near-LRU'], para: 0,
          fx: [{ pulse: 'Clock' }] },
        { say: 'LRU-K, 2Q and ARC add frequency, so a one-pass scan cannot wreck the pool.', show: ['LRU-K', 'scan-resistant'], para: 0,
          fx: [{ pulse: 'LRU-K' }, { lock: 'LRU-K', label: 'hot set', tone: 'good' }] },
        { say: 'All chase one goal: give up the page least likely to be needed next, and keep the hot working set in RAM.', show: ['LRU', 'Clock', 'LRU-K', 'keep the hottest working set'], para: 1,
          fx: [{ pulse: 'keep the hottest working set', tone: 'good' }] },
      ],
      scene: { view: 'recap', note: 'LRU · Clock · LRU-K — three ways to keep the working set in RAM.' },
    },
  ],
};
