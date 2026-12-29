/* content/parallel-query.js — the "Parallel Query" lesson, as DATA.
   Same shape as content/dbms.js: each step is { chapter, short, title, body[],
   callout, changes?, metrics, scene }. `scene` is a view-snapshot consumed by
   db/parallel-query-scene.js. Rendered through the shared course shell. */

export const parallelQueryLesson = {
  id: 'parallel-query',
  title: 'Parallel Query',
  group: 'Query Engine',
  summary: 'Split one query across several worker processes so many CPU cores attack the data at once — and learn why the speed-up is never quite linear.',
  minutes: 9,
  level: 'advanced',
  metrics: ['workers', 'rows', 'latency'],
  legend: ['read', 'write'],
  goals: [
    { text: 'Why one query can be split across worker processes', step: 0 },
    { text: 'Parallel scan: each worker takes a slice of the pages', step: 1 },
    { text: 'Gather: merging the workers’ partial streams', step: 2 },
    { text: 'Partial aggregation — pre-aggregate, then combine', step: 3 },
    { text: 'Why speed-up is sublinear (Amdahl, skew, coordination)', step: 4 },
  ],

  check: {
    q: `A parallel plan for <code>SELECT COUNT(*) FROM orders WHERE total &gt; 100</code> sends every matching row up through the Gather and counts them in the leader. It is barely faster than serial. What fixes it?`,
    answer: 3,
    options: [
      { text: `Launch more workers so the scan finishes sooner`, why: `The bottleneck is the serial leader counting millions of rows above the Gather. More workers only send it rows faster.` },
      { text: `Use Gather Merge so the rows arrive in sorted order`, why: `Gather Merge preserves sort order, which a count does not need. The same millions of rows still cross the seam.` },
      { text: `Turn off leader participation so the leader only gathers`, why: `That frees the leader from scanning, but it still has to receive and count every matching row on its own.` },
      { text: `Count per worker below the Gather, then sum the partials`, why: `Right. Partial aggregation below the Gather sends a few partial counts across the seam instead of millions of rows.` },
    ],
  },

  steps: [
    { // 0 — IDEA
      chapter: 'technique', short: 'Split work',
      title: 'One query, many workers',
      body: [
        `A single big query — <code>SELECT COUNT(*) FROM orders WHERE total &gt; 100</code> over millions of rows — doesn’t have to run on one CPU core. The planner can mark part of the plan <span class="term">parallel</span> and hand copies of it to several <b>worker</b> processes.`,
        `One <em>leader</em> coordinates; each worker runs the same operator on a different chunk of the data. The clock time to answer drops roughly in proportion to how many workers you can keep busy.`,
      ],
      callout: { kind: 'insight', text: 'Parallelism trades extra CPU cores and coordination for lower wall-clock latency on a single large query.' },
      aside: [
        { kind: 'practice', text: `PostgreSQL caps the workers under one <code>Gather</code> at <code>max_parallel_workers_per_gather</code> (default 2), drawn from the server-wide pools <code>max_parallel_workers</code> (default 8) and <code>max_worker_processes</code> (default 8).` },
        { kind: 'gotcha', text: `Not every plan parallelizes: a table below <code>min_parallel_table_scan_size</code> (default 8&nbsp;MB), or a query calling a function marked <code>PARALLEL UNSAFE</code>, runs serially no matter how many cores are free.` },
      ],
      metrics: { workers: 3, rows: 4000000, latency: 900 },
      scene: { view: 'idea', note: 'One query, handed to three workers under a leader.' },
    },
    { // 1 — PARALLEL SCAN
      chapter: 'technique', short: 'Parallel scan',
      title: 'Each worker scans a slice',
      body: [
        `The simplest thing to parallelise is the scan. The table’s pages are divided into disjoint <span class="term">slices</span>, and each worker sequentially scans only its own slice — reading, filtering (<code>total &gt; 100</code>), and emitting matching rows.`,
        `No page is read twice, and the workers never touch each other’s data, so no locking is needed between them. Three workers scan a third of the table each, so the scan finishes in roughly a third of the time.`,
      ],
      callout: { kind: 'tip', text: 'A parallel sequential scan partitions pages across workers. Disjoint slices → no coordination while scanning.' },
      aside: [
        { kind: 'practice', text: `PostgreSQL's <code>Parallel Seq Scan</code> doesn't pre-cut fixed slices: workers pull page blocks from a shared atomic counter on demand, so a worker that finishes its block grabs the next — this dynamic hand-out is what keeps slices from skewing.` },
        { kind: 'gotcha', text: `Unless <code>parallel_leader_participation</code> is off, the leader also scans between coordinating, so it's effectively workers&nbsp;+&nbsp;1 readers — handy to remember when you reason about why launching 2 workers doesn't third the time.` },
      ],
      changes: ['+ pages split into N disjoint slices', '~ each worker scans one slice', '− scan wall-time ÷ N'],
      metrics: { workers: 3, rows: 4000000, latency: 340 },
      scene: { view: 'scan', note: 'Eight pages, three workers — a slice each.' },
    },
    { // 2 — GATHER
      chapter: 'technique', short: 'Gather',
      title: 'Gather the partial streams',
      body: [
        `Each worker produces a <em>partial</em> result stream. A <span class="term">Gather</span> node sits at the top of the parallel part of the plan and merges those streams back into one, which the leader returns to the client.`,
        `Above the Gather the plan is serial again; below it, it is parallel. Where that boundary sits — how much work happens below the Gather — decides how much the query actually benefits.`,
      ],
      callout: { kind: 'insight', text: 'Gather is the seam between the parallel region (below) and the serial region (above). Push expensive work below it.' },
      aside: [
        { kind: 'practice', text: `PostgreSQL has two seams: <code>Gather</code> (rows in any order) and <code>Gather Merge</code> (preserves each worker's sort order). <code>EXPLAIN</code> also prints <code>Workers Planned</code> vs <code>Workers Launched</code>, which differ when the pool is already busy.` },
        { kind: 'gotcha', text: `The <code>Gather</code> itself runs serially in the leader. If little work sits below it, funnelling every row up through the Gather can make the parallel plan <em>slower</em> than the plain serial one.` },
      ],
      changes: ['+ Gather node merges worker streams', '~ parallel below · serial above'],
      metrics: { workers: 3, rows: 4000000, latency: 340 },
      scene: { view: 'gather', note: 'Three partial streams merge at the Gather.' },
    },
    { // 3 — PARTIAL AGGREGATION
      chapter: 'technique', short: 'Partial agg',
      title: 'Pre-aggregate, then combine',
      body: [
        `For an aggregate like <code>COUNT(*)</code> you don’t want every matching row to cross the Gather — that would make the leader the bottleneck. Instead each worker does a <span class="term">partial aggregation</span>: it counts its own slice and emits a single partial count.`,
        `The leader then runs a tiny <b>finalise</b> step that just sums the three partials. A few rows cross the Gather instead of millions — the whole point of pushing aggregation below it.`,
      ],
      callout: { kind: 'tip', text: 'Partial aggregate below Gather, finalise above it. N partial results cross the seam instead of N million rows.' },
      aside: [
        { kind: 'practice', text: `In <code>EXPLAIN</code> this shows up as a <code>Partial Aggregate</code> below the <code>Gather</code> and a <code>Finalize Aggregate</code> above it — the exact plan shape PostgreSQL builds for a parallel <code>COUNT</code> or <code>SUM</code>.` },
        { kind: 'gotcha', text: `An aggregate needs a <em>combine</em> function to split this way. <code>SUM</code>, <code>COUNT</code>, <code>MIN</code>, <code>MAX</code> have one; <code>COUNT(DISTINCT …)</code> does not, because distinctness needs all values together, so it tends to block the parallel plan.` },
      ],
      changes: ['+ each worker emits a partial COUNT', '+ leader finalises (sums partials)', '− rows crossing Gather: millions → 3'],
      metrics: { workers: 3, rows: 3, latency: 310 },
      scene: { view: 'partial', note: 'Each worker counts its slice; the leader sums three partials.' },
    },
    { // 4 — LIMITS
      chapter: 'tradeoff', short: 'Limits',
      title: 'Why it is never N× faster',
      body: [
        `Doubling the workers does not halve the time. The <b>serial part</b> of the query (planning, the finalise step, returning rows) can’t be sped up — <span class="term">Amdahl’s law</span> caps the gain. Starting and coordinating workers costs time too.`,
        `Worst of all is <span class="term">skew</span>: if one worker’s slice happens to hold most of the matching rows, everyone else finishes early and waits for it. The query is only as fast as its slowest worker.`,
      ],
      callout: { kind: 'warn', text: 'Speed-up is sublinear: serial sections (Amdahl), startup and coordination overhead, and data skew all cap it.' },
      aside: [
        { kind: 'practice', text: `PostgreSQL's dynamic block hand-out tames skew in the <em>scan</em>, but skew later still bites: if one group dominates a parallel hash join, that worker runs long while the rest idle, and the query waits on its slowest worker.` },
        { kind: 'gotcha', text: `More workers isn't monotonically faster. Past the point where the serial <code>Gather</code> or memory bandwidth saturates, each extra worker adds startup and coordination cost for no wall-clock gain.` },
      ],
      metrics: { workers: 4, rows: 4000000, latency: 300 },
      scene: { view: 'limits', note: 'A skewed slice leaves one worker doing most of the work.' },
    },
    { // 5 — RECAP
      chapter: 'recap', short: 'Recap',
      title: 'More cores, less wall-time',
      body: [
        `Parallel query splits a plan below a <b>Gather</b>: workers scan disjoint slices, optionally <b>pre-aggregate</b>, and the leader merges and finalises. It turns spare CPU cores into lower latency for one heavy query.`,
        `Use it for big scans, joins and aggregates; expect sublinear speed-up, and watch for skew. Next the module turns to the <span class="term">statistics</span> and <span class="term">cost model</span> that let the optimiser decide when parallelism — and every other choice — is worth it.`,
      ],
      callout: { kind: 'insight', text: 'Split below Gather, combine above it. Great for large scans/joins/aggregates; always sublinear, never free.' },
      aside: [
        { kind: 'practice', text: `For analytic workloads raise <code>max_parallel_workers_per_gather</code> above the default 2 (say 4); the conservative default suits mixed OLTP where you don't want one report starving many small transactions of cores.` },
        { kind: 'gotcha', text: `Each worker gets its own <code>work_mem</code>, so a parallel plan with a hash or sort can use several times the memory of the serial version — a parallel <code>GROUP BY</code> with <code>work_mem = 64MB</code> across 4 workers can reserve 256&nbsp;MB.` },
      ],
      metrics: { workers: 3, rows: 4000000, latency: 320 },
      scene: { view: 'recap', note: 'Table → workers → Gather → one answer.' },
    },
  ],
};
