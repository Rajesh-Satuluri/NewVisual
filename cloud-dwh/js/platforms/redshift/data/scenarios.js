/* ============================================================
   Redshift — scenario banks for the practice/interview labs.
   Registered into the shared ScenarioEngine under distinct rs-*
   areas so they never collide with Snowflake's scenarios.
   Content is authentic and aligned with AWS documentation.
   ============================================================ */
(function () {
  'use strict';
  const viz = (window.CDWH = window.CDWH || {});
  const SE = viz.ScenarioEngine;
  if (!SE) return;

  /* ── investigation: Troubleshooting ─────────────────────── */
  SE.register('rs-troubleshooting', [
    {
      id: 'rs-ts-disk-full', area: 'rs-troubleshooting', category: 'Storage', difficulty: 'intermediate',
      title: 'Queries fail with "Disk Full" during a big join',
      symptom: 'A nightly join between two large tables started failing with disk-full errors on a cluster that used to have plenty of headroom.',
      steps: [
        { prompt: 'What do you check first?', choices: [
            { text: 'Immediately add nodes (resize up)', correct: false, why: 'Resizing before diagnosis is guessing and costs money. Disk-full during a join is usually intermediate spill from a bad plan, not raw capacity.' },
            { text: 'Check SVL_QUERY_SUMMARY / the plan for large intermediate results and redistribution', correct: true, why: 'System views show steps that spill and whether rows are being redistributed (DS_DIST_BOTH). That pinpoints the cause before you spend on hardware.' },
            { text: 'Run VACUUM', correct: false, why: 'VACUUM reclaims deleted-row space; it does not fix an intermediate spill caused by redistribution during a join.' } ],
          evidence: 'The step detail shows a hash join redistributing both sides (DS_DIST_BOTH) and producing a huge intermediate set.',
          insight: 'Disk-full during joins is usually intermediate spill from redistribution, not table size.',
          wrongAssumption: 'That disk-full always means "add storage/nodes".' },
        { prompt: 'Both tables redistribute on the join. What fixes it?', choices: [
            { text: 'Distribute both tables on the join key (or DISTSTYLE ALL the small one)', correct: true, why: 'Co-locating join partners on the same slice (DS_DIST_NONE) eliminates redistribution and the intermediate spill. Small dimensions can be ALL.' },
            { text: 'Add a sort key on an unrelated column', correct: false, why: 'Sort keys help scan pruning, not join redistribution.' },
            { text: 'Disable result caching', correct: false, why: 'Unrelated to spill.' } ],
          evidence: 'After setting DISTKEY on the shared join column, EXPLAIN shows DS_DIST_NONE and the join no longer spills.',
          insight: 'Co-located joins (matching DISTKEY) avoid network redistribution and the spill that follows.',
          wrongAssumption: 'That sort keys influence join data movement.' },
      ],
      rootCause: 'The two tables were distributed differently, so the join redistributed both sides across the network, creating a large intermediate result that spilled to disk.',
      resolution: 'Distribute both large tables on the join key (DISTSTYLE KEY / DISTKEY), or replicate the small dimension with DISTSTYLE ALL. Confirm EXPLAIN shows DS_DIST_NONE.',
      prevention: 'Design distribution keys around your biggest joins; review EXPLAIN for DS_DIST_BOTH in code review; keep statistics fresh with ANALYZE so the planner estimates correctly.',
      interviewAnswer: 'Disk-full during a join is almost always intermediate spill from redistribution, not raw capacity. I would read the plan/SVL views, see DS_DIST_BOTH, and fix it by distributing both tables on the join key (or ALL for the small side) so the join co-locates and stops spilling — rather than resizing the cluster.' },
    {
      id: 'rs-ts-slow-after-load', area: 'rs-troubleshooting', category: 'Performance', difficulty: 'intermediate',
      title: 'A fast query gets slow after heavy loads/deletes',
      symptom: 'A dashboard query degraded over a week of frequent COPY loads and deletes, even though data volume barely changed.',
      steps: [
        { prompt: 'Likely cause?', choices: [
            { text: 'Unsorted rows and dead space from deletes weaken zone-map pruning', correct: true, why: 'New rows land unsorted and deleted rows linger until vacuumed, so per-block min/max ranges widen and fewer blocks can be skipped.' },
            { text: 'The leader node is overloaded', correct: false, why: 'Nothing indicates leader contention; the regression tracks load/delete activity.' },
            { text: 'Result cache is full', correct: false, why: 'The cache does not degrade scan efficiency.' } ],
          evidence: 'SVV_TABLE_INFO shows high unsorted % and stale stats on the table.',
          insight: 'Load order and dead rows directly affect zone-map effectiveness.',
          wrongAssumption: 'That Redshift keeps tables perfectly sorted automatically in all cases.' },
      ],
      rootCause: 'Frequent loads left rows unsorted and deletes left dead space, so zone maps pruned fewer blocks and the planner used stale statistics.',
      resolution: 'Run VACUUM (FULL or SORT ONLY) to restore sort order and reclaim space, and ANALYZE to refresh statistics. Rely on auto-maintenance plus scheduled runs after big batches.',
      prevention: 'Load pre-sorted by the sort key where possible, batch deletes, and let auto-vacuum/auto-analyze run — supplement with manual VACUUM/ANALYZE after large operations.',
      interviewAnswer: 'Frequent loads and deletes leave rows unsorted and dead space behind, so zone maps prune fewer 1 MB blocks and stats go stale. I would confirm with SVV_TABLE_INFO, then VACUUM to restore sort order and ANALYZE to refresh stats — and load pre-sorted going forward.' },
  ]);

  /* ── investigation: Redshift + Data Engineering ─────────── */
  SE.register('rs-de', [
    {
      id: 'rs-de-copy-slow', area: 'rs-de', category: 'Ingestion', difficulty: 'intermediate',
      title: 'COPY from S3 is far slower than expected',
      symptom: 'A nightly COPY of a large dataset from S3 takes hours and only seems to use part of the cluster.',
      steps: [
        { prompt: 'The data is one giant gzip file. Why is COPY slow?', choices: [
            { text: 'A single file cannot be split across slices, so only one slice loads it', correct: true, why: 'COPY parallelizes by file across slices. One file = one slice doing the work while the rest idle.' },
            { text: 'gzip is unsupported', correct: false, why: 'gzip is supported; the problem is file count, not compression.' },
            { text: 'The table needs an index', correct: false, why: 'Redshift has no user indexes; that is not the issue.' } ],
          evidence: 'Load metrics show one slice saturated and the others idle.',
          insight: 'COPY parallelism scales with the number of files, ideally a multiple of the total slice count.',
          wrongAssumption: 'That one big file loads as fast as many small ones.' },
      ],
      rootCause: 'The source was a single large file, so COPY could not distribute the load across slices.',
      resolution: 'Split the input into multiple files (ideally a multiple of the slice count), keep them similarly sized, and COPY the prefix so all slices load in parallel.',
      prevention: 'Produce slice-aligned, evenly sized, compressed files from upstream; use columnar formats (Parquet) where possible.',
      interviewAnswer: 'COPY parallelizes by file across slices, so a single big file pins the load to one slice. I would split the source into many evenly sized files — ideally a multiple of the slice count — and COPY the prefix so every slice loads in parallel.' },
  ]);

  /* ── decision: Query Optimization ───────────────────────── */
  SE.register('rs-query-opt', [
    {
      id: 'rs-qo-fulltablescan', area: 'rs-query-opt', category: 'Pruning', difficulty: 'intermediate',
      title: 'A date-filtered query scans the whole table', tag: '🔎 Optimize',
      scenario: 'SELECT ... WHERE watch_date >= current_date - 7 scans every block even though it needs one week of a multi-year table.',
      question: 'Best first fix?',
      choices: [
        { text: 'Add more nodes', correct: false },
        { text: 'Make watch_date the sort key so zone maps can skip old blocks', correct: true },
        { text: 'Switch to DISTSTYLE ALL', correct: false } ],
      rationale: {
        fit: 'The filter is a range on a date column. If the table is sorted on that column, each 1 MB block holds a tight date range and zone maps skip everything outside the last 7 days.',
        alternatives: [
          { name: 'Add nodes', why: 'Scans the same data faster and costs more — it does not reduce blocks read.' },
          { name: 'DISTSTYLE ALL', why: 'Replication is about join locality, not range-scan pruning.' } ],
        performance: 'A sort key on the filter column turns a full scan into a tiny block range.',
        cost: 'Sorting is a one-time/maintenance cost; the per-query savings recur forever.',
        tradeoffs: 'Pick the sort key to match your dominant range filter; maintain with VACUUM.',
        whenAltApplies: 'More nodes help only when the workload is genuinely compute/concurrency-bound.' },
      interviewAnswer: 'A range filter scanning everything is a pruning problem. I would sort the table on watch_date so zone maps skip blocks outside the window — not add nodes, which just scans the same blocks faster.' },
    {
      id: 'rs-qo-redistribution', area: 'rs-query-opt', category: 'Joins', difficulty: 'advanced',
      title: 'EXPLAIN shows DS_DIST_BOTH on the main join', tag: '🔎 Optimize',
      scenario: 'A fact-to-dimension join redistributes both sides every run, dominating query time.',
      question: 'Most effective change?',
      choices: [
        { text: 'Co-locate the join: DISTKEY both on the join column (or ALL the dimension)', correct: true },
        { text: 'Add an interleaved sort key', correct: false },
        { text: 'Enable concurrency scaling', correct: false } ],
      rationale: {
        fit: 'DS_DIST_BOTH means neither side is co-located. Distributing both on the join key (DS_DIST_NONE) — or replicating the small dimension with ALL — removes the network shuffle.',
        alternatives: [
          { name: 'Interleaved sort key', why: 'Affects scan pruning, not join redistribution.' },
          { name: 'Concurrency scaling', why: 'Adds capacity for many queries; it does not fix one query\'s shuffle.' } ],
        performance: 'Co-located joins avoid moving data across the network — often the single biggest win.',
        cost: 'Free beyond a redesign of distribution; no extra compute.',
        tradeoffs: 'A table has one DISTKEY — optimize it for the dominant/largest join.',
        whenAltApplies: 'Concurrency scaling is right when many queries queue, not for one slow join.' },
      interviewAnswer: 'DS_DIST_BOTH means the join is not co-located. I would distribute both tables on the join key (or ALL the small dimension) to get DS_DIST_NONE and eliminate the network shuffle, which usually dominates the runtime.' },
  ]);

  /* ── decision: Cost ─────────────────────────────────────── */
  SE.register('rs-cost', [
    {
      id: 'rs-co-spiky', area: 'rs-cost', category: 'Sizing', difficulty: 'intermediate',
      title: 'Unpredictable, spiky analytics workload', tag: '💰 Cost decision',
      scenario: 'A team runs heavy analytics for a few hours a day and nothing overnight. A fixed provisioned cluster sits idle most of the time.',
      question: 'Most cost-effective choice?',
      choices: [
        { text: 'Keep a large provisioned cluster running 24/7', correct: false },
        { text: 'Use Redshift Serverless (pay per second while active)', correct: true },
        { text: 'Use the smallest provisioned cluster and never resize', correct: false } ],
      rationale: {
        fit: 'Spiky, intermittent workloads fit Serverless: capacity auto-scales and you pay per-second only while queries run, with nothing charged when idle.',
        alternatives: [
          { name: '24/7 provisioned', why: 'Pays for compute during long idle periods.' },
          { name: 'Tiny fixed cluster', why: 'Cheap but too slow during the daily spike.' } ],
        performance: 'Serverless scales up for the spike and down after.',
        cost: 'Per-second billing on active RPU-hours only; no idle compute charge.',
        tradeoffs: 'For steady, predictable load, provisioned RA3 (optionally reserved) can be cheaper.',
        whenAltApplies: 'Choose provisioned when utilization is high and predictable.' },
      interviewAnswer: 'A spiky, mostly-idle workload is the textbook case for Serverless: it auto-scales for the daily spike and bills per second only while active, so you stop paying for idle compute. Steady high utilization would favor provisioned RA3 with reserved pricing instead.' },
    {
      id: 'rs-co-concurrency', area: 'rs-cost', category: 'Concurrency', difficulty: 'intermediate',
      title: '200 users at 9am, fast queries but long queues', tag: '💰 Cost decision',
      scenario: 'Each query is quick, but at peak everyone waits in a queue on the provisioned cluster.',
      question: 'Best fix?',
      choices: [
        { text: 'Resize the cluster to a much larger node count permanently', correct: false },
        { text: 'Turn on concurrency scaling for the queue', correct: true },
        { text: 'Rewrite every query', correct: false } ],
      rationale: {
        fit: 'The bottleneck is concurrency, not per-query speed. Concurrency scaling adds transient clusters during the burst and removes them after — and daily free credits often cover it.',
        alternatives: [
          { name: 'Permanent big cluster', why: 'Pays for peak capacity all day for a short burst.' },
          { name: 'Rewrite queries', why: 'Queries are already fast; the issue is queueing.' } ],
        performance: 'Extra clusters clear the queue during the spike.',
        cost: 'Free credits accrue daily; only overflow beyond credits is billed per second.',
        tradeoffs: 'Mostly benefits read queries; not for temp-table workloads.',
        whenAltApplies: 'Permanent resize makes sense only if the cluster is consistently saturated.' },
      interviewAnswer: 'Fast queries but long queues is a concurrency problem, so I would enable concurrency scaling on the queue — transient clusters absorb the 9am burst and go away after, with daily free credits often covering it. A permanent larger cluster would pay for peak capacity all day.' },
  ]);

  /* ── decision: Feature Decisions ────────────────────────── */
  SE.register('rs-decisions', [
    {
      id: 'rs-dec-spectrum-vs-copy', area: 'rs-decisions', category: 'Architecture', difficulty: 'intermediate',
      title: 'Query 5 years of cold history occasionally', tag: '⚖️ Decision',
      scenario: 'Analysts rarely query 5 years of raw event history already sitting in S3 as Parquet; hot data is the last 90 days.',
      question: 'How should the cold history be accessed?',
      choices: [
        { text: 'COPY all 5 years into Redshift', correct: false },
        { text: 'Query it in place with Redshift Spectrum external tables', correct: true },
        { text: 'Export it to CSV first', correct: false } ],
      rationale: {
        fit: 'Rarely queried cold data in S3 is ideal for Spectrum: no loading or storage duplication, billed only for data scanned, and it joins with hot local tables.',
        alternatives: [
          { name: 'COPY everything', why: 'Pays to store/maintain rarely used data in the warehouse.' },
          { name: 'Export to CSV', why: 'Adds a slow, lossy hop; Parquet is already query-ready.' } ],
        performance: 'Partition + columnar Parquet keep Spectrum scans small.',
        cost: 'Pay per TB scanned, not to store it twice.',
        tradeoffs: 'Hot, frequently joined data still belongs local for best speed.',
        whenAltApplies: 'Load into Redshift when data becomes hot and frequently queried.' },
      interviewAnswer: 'Cold, rarely queried history already in S3 is a Spectrum case: query it in place via external tables, pay only for data scanned, and join it with hot local tables — rather than paying to COPY and store 5 years you seldom touch.' },
  ]);

  /* ── sql: SQL scenarios ─────────────────────────────────── */
  SE.register('rs-sql', [
    {
      id: 'rs-sql-dedup', area: 'rs-sql', category: 'Deduplication', difficulty: 'intermediate',
      title: 'Keep the latest row per key',
      scenario: 'A staging table has duplicate rows per user_id from an at-least-once source. Keep only the latest by updated_at.',
      steps: [
        { q: 'Write SQL to keep the latest row per user_id.',
          sql: "SELECT *\nFROM staging_users\nQUALIFY ROW_NUMBER() OVER (PARTITION BY user_id\n                          ORDER BY updated_at DESC) = 1;",
          a: 'Redshift supports QUALIFY (since 2023), so you can filter on ROW_NUMBER() directly — no subquery needed. The older form (wrap ROW_NUMBER() in a subquery, then WHERE rn = 1) still works and was required on pre-2023 clusters.' },
        { q: 'How do you load it idempotently into the clean table?',
          sql: "MERGE INTO users_clean AS t\nUSING stg_latest AS s   -- the deduped staging rows from step 1\n  ON t.user_id = s.user_id\nWHEN MATCHED THEN\n  UPDATE SET email = s.email, updated_at = s.updated_at\nWHEN NOT MATCHED THEN\n  INSERT (user_id, email, updated_at)\n  VALUES (s.user_id, s.email, s.updated_at);",
          a: 'Redshift\'s native MERGE (GA 2023) is the idiomatic upsert — one statement: matched rows update, unmatched rows insert, idempotent on re-run. The equivalent older pattern is a staging table + DELETE-then-INSERT inside a transaction, still valid on pre-MERGE clusters.' },
      ] },
    {
      id: 'rs-sql-topn', area: 'rs-sql', category: 'Windowing', difficulty: 'intermediate',
      title: 'Top 3 titles per country by minutes',
      scenario: 'Rank titles within each country and keep the top 3 by total minutes watched.',
      steps: [
        { q: 'Write the ranking query.',
          sql: "SELECT country, title_id, SUM(minutes) AS total_minutes\nFROM watch_events\nGROUP BY country, title_id\nQUALIFY RANK() OVER (PARTITION BY country\n                     ORDER BY SUM(minutes) DESC) <= 3;",
          a: 'Aggregate per (country, title), then rank within each country by the aggregate. With QUALIFY (supported since 2023) you keep the top 3 in one statement — no outer subquery needed.' },
      ] },
  ]);

  /* ── traps: Interview traps ─────────────────────────────── */
  (function () {
    const mk = (id, category, difficulty, title, myth, whyWrong, correct, interviewSafe) =>
      ({ id, area: 'rs-traps', category, difficulty, title, myth, whyWrong, correct, interviewSafe });
    SE.register('rs-traps', [
      mk('rs-tr-indexes', 'Architecture', 'beginner', 'Redshift uses B-tree indexes',
        'You speed up Redshift queries by adding indexes like in PostgreSQL.',
        'Although Redshift speaks PostgreSQL, it has no user B-tree indexes. People map OLTP habits onto an MPP columnar engine.',
        'Redshift skips data using zone maps (per-1 MB-block min/max) plus sort keys and distribution keys — not indexes.',
        '"Redshift has no indexes — performance comes from sort keys driving zone-map block-skipping and distribution keys avoiding redistribution."'),
      mk('rs-tr-bignode', 'Performance', 'intermediate', 'More nodes always = faster',
        'Adding nodes always makes a slow query faster.',
        'It assumes every slow query is compute-bound. Often it is poor pruning or join redistribution.',
        'More nodes add parallelism/capacity, but a full-table scan or DS_DIST_BOTH join just runs the same inefficiency faster. Diagnose the plan first.',
        '"More nodes help compute/concurrency-bound work, but if the plan shows a full scan or redistribution, I fix sort/dist keys first — nodes just scan the same data faster."'),
      mk('rs-tr-sortall', 'Modeling', 'intermediate', 'Sort key = index on any column',
        'A sort key works like an index, so filtering any sort column is fast.',
        'Compound sort keys only prune well on a leading prefix; a filter on a non-leading column alone helps little.',
        'Use compound sort keys matching your dominant filter prefix; use interleaved (≤8 cols) only when queries filter varied secondary columns — and maintain it with VACUUM REINDEX.',
        '"Compound sort keys prune on a prefix; for varied secondary filters I\'d consider interleaved, knowing it needs VACUUM REINDEX."'),
      mk('rs-tr-vacuum', 'Maintenance', 'beginner', 'VACUUM and ANALYZE are the same',
        'VACUUM and ANALYZE do roughly the same housekeeping.',
        'They solve different problems and are often conflated.',
        'VACUUM reclaims deleted space and restores sort order; ANALYZE refreshes the planner statistics. You usually need both after big changes.',
        '"VACUUM reclaims space and re-sorts; ANALYZE refreshes stats for the planner — different jobs, both needed after large loads/deletes."'),
      mk('rs-tr-serverless-free', 'Cost', 'beginner', 'Serverless is always cheaper',
        'Redshift Serverless is always cheaper than provisioned.',
        'It ignores utilization. Serverless shines for spiky/idle workloads, not steady high load.',
        'Serverless bills per second while active (great for intermittent use). Steady, high-utilization workloads are often cheaper on provisioned RA3 with reserved pricing.',
        '"Serverless wins for spiky, idle-heavy workloads; steady high utilization is usually cheaper on reserved provisioned RA3."'),
    ]);
  })();

  /* ── chain: Follow-up chains ────────────────────────────── */
  SE.register('rs-chains', [
    {
      id: 'rs-ch-dist', area: 'rs-chains', category: 'Architecture', difficulty: 'intermediate',
      title: 'Distribution → joins → skew',
      intro: 'The interviewer starts simple and drills into how distribution governs join performance.',
      steps: [
        { q: 'What does a table\'s distribution style control?', a: 'Which slice stores each row. KEY places by a column hash, EVEN spreads round-robin, ALL replicates to every node, and AUTO lets Redshift choose and adapt as the table grows.' },
        { q: 'Why does it matter for joins?', a: 'If two tables share a DISTKEY on the join column, matching rows are co-located on the same slice and the join needs no data movement (DS_DIST_NONE). Otherwise Redshift redistributes rows across the network (DS_DIST_BOTH), which is expensive.' },
        { q: 'How do you spot a redistribution problem?', a: 'EXPLAIN shows DS_DIST_BOTH or DS_DIST_INNER/OUTER on the join, and system views show large intermediate results or spill.' },
        { q: 'What is distribution skew and why is it bad?', a: 'When a KEY column\'s values are uneven, one slice holds disproportionately many rows and becomes the bottleneck for the whole query, since steps finish only when the slowest slice does.' },
        { q: 'How do you choose a good DISTKEY?', a: 'Pick the column used in the largest/most frequent join, with high cardinality and even distribution. Replicate small dimensions with ALL; use AUTO/EVEN when no single join key dominates.' },
      ] },
  ]);

  /* ── chain: Architecture failure walkthrough ────────────── */
  SE.register('rs-failure', [
    {
      id: 'rs-fail-skew', area: 'rs-failure', category: 'Failure Modes', difficulty: 'advanced',
      title: 'One slice at 100%, the rest idle',
      intro: 'Walk through how a distribution choice can make a cluster behave as if it were tiny.',
      steps: [
        { q: 'Symptom: a query is slow and monitoring shows one slice pinned at 100% while others idle. What is happening?', a: 'Distribution skew — the DISTKEY column is lopsided, so one slice holds most of the rows and does most of the work. The query can only finish when that slice does.' },
        { q: 'Why does MPP make this especially damaging?', a: 'MPP performance depends on balanced parallelism; a single hot slice removes the parallelism advantage, so a large cluster performs like a single node for that query.' },
        { q: 'How do you confirm it?', a: 'Check per-slice row counts (e.g. SVV_TABLE_INFO skew metrics / system tables) — a high skew ratio on the table confirms uneven distribution.' },
        { q: 'How do you remediate?', a: 'Re-distribute on a higher-cardinality, evenly spread column, or use EVEN/AUTO if no good join key exists; replicate small dimensions with ALL.' },
        { q: 'How do you prevent recurrence?', a: 'Review distribution during data modeling, monitor skew on large tables, and prefer AUTO distribution when unsure so Redshift adapts.' },
      ] },
  ]);

  /* ── chain: E2E case study ──────────────────────────────── */
  SE.register('rs-case', [
    {
      id: 'rs-case-netflix', area: 'rs-case', category: 'Case Study', difficulty: 'advanced',
      title: 'Design Netflix-style playback analytics on Redshift',
      intro: 'A full end-to-end case: from raw events to fast dashboards, defended step by step.',
      steps: [
        { q: 'Events arrive continuously in S3 as Parquet. How do you ingest?', a: 'Batch with COPY from S3 into staging, splitting files to a multiple of the slice count for parallelism; for very cold history, leave it in S3 and read via Spectrum instead of loading.' },
        { q: 'How do you model the fact table for performance?', a: 'Distribute the large fact (watch_events) on the main join key (e.g. user_id or title_id), sort on the dominant range filter (watch_date), and replicate small dimensions with DISTSTYLE ALL.' },
        { q: 'Dashboards re-run the same heavy aggregates all morning. How do you keep them fast?', a: 'Create materialized views for the common aggregates with AUTO REFRESH; result caching serves identical repeats instantly; concurrency scaling absorbs the 9am burst.' },
        { q: 'Finance (another account) needs read access to curated tables. How?', a: 'Publish a datashare from the producer; Finance queries it live and read-only with their own compute — no copies, no ETL, isolated from the producer.' },
        { q: 'How do you govern access and cost?', a: 'IAM role for S3/Glue access, database RBAC with least-privilege roles (column/row-level where needed), Lake Formation for lake permissions, and right-sized compute (RA3 reserved for steady load, Serverless for spiky teams).' },
      ] },
  ]);

  /* ── chain: Cert → interview bridge ─────────────────────── */
  SE.register('rs-cert-interview', [
    {
      id: 'rs-ci-storage', area: 'rs-cert-interview', category: 'Storage', difficulty: 'intermediate',
      title: 'From "columnar + zone maps" to the interview',
      intro: 'Turn a certification fact into an interview-quality explanation with follow-ups.',
      steps: [
        { q: 'Cert fact: how does Redshift store data physically?', a: 'Column-by-column in 1 MB immutable blocks, with per-block min/max metadata (zone maps).' },
        { q: 'Interview turn: why does that make analytics fast?', a: 'Queries read only the referenced columns, and zone maps let range-restricted predicates skip blocks that cannot match — far less I/O than a row store.' },
        { q: 'Follow-up: how do you make zone maps more effective?', a: 'Sort the table on the dominant filter column so each block holds a tight value range, maximizing skipping; maintain with VACUUM.' },
        { q: 'Follow-up: what if filters vary across many columns?', a: 'Consider an interleaved sort key (up to 8 columns, equal weight), accepting that it needs VACUUM REINDEX as it skews.' },
      ] },
  ]);

  /* ── tiered: bad → good → senior ────────────────────────── */
  SE.register('rs-answers', [
    {
      id: 'rs-ans-slow', area: 'rs-answers', category: 'Performance', difficulty: 'intermediate',
      title: 'Optimizing a slow Redshift query',
      question: 'How do you optimize a slow Redshift query?',
      bad: 'Add more nodes.',
      good: 'Look at EXPLAIN and the system views to find the bottleneck, then fix that specific thing.',
      senior: 'I diagnose before acting. I read EXPLAIN and SVL/SVV views for four signals: pruning (is it scanning far more blocks than needed → sort key / sorted load), join redistribution (DS_DIST_BOTH → co-locate on the join key or ALL the small dimension), spill (intermediate results spilling → fix join grain/distribution, or add memory), and concurrency (queue time → concurrency scaling). Only if a correct plan is genuinely compute-bound do I add capacity.',
      why: 'The senior answer leads with a diagnostic method and maps each symptom to a specific lever, explicitly rejecting a blind resize.',
      sec30: 'Read EXPLAIN/system views, find the bottleneck — pruning, redistribution, spill, or concurrency — and fix that, not resize blindly.',
      sec90: 'Diagnose first: pruning problems → sort key/sorted load; DS_DIST_BOTH joins → co-locate on the join key or ALL the dimension; spill → fix grain/distribution; queueing → concurrency scaling. Resize only a correct-but-compute-bound plan.',
      min3: 'Query tuning in Redshift is diagnosis before action. I open EXPLAIN and the SVL/SVV views and read four things. Pruning: if a range filter scans most blocks, the table is not sorted on that column, so I set the sort key or load sorted. Join distribution: DS_DIST_BOTH means the join is not co-located, so I distribute both tables on the join key or replicate the small dimension with ALL. Spill: large intermediate results spilling usually mean a redistribution or grain problem, which I fix rather than masking with hardware. Concurrency: high queue time means I enable concurrency scaling. Only a correct plan that is truly compute-bound justifies more nodes, because resizing an inefficient query just runs the inefficiency faster and costs more.' },
  ]);

  /* ── design: System design simulators ───────────────────── */
  SE.register('rs-design', [
    {
      id: 'rs-design-platform', area: 'rs-design', category: 'Platform', difficulty: 'advanced',
      title: 'Design a Redshift analytics platform for streaming + BI',
      requirements: 'Clickstream/playback events land in S3 as Parquet; analysts need daily/near-daily dashboards; a separate team needs read access; keep BI responsive during loads and control cost.',
      steps: [
        { prompt: 'How do you store hot vs cold data?', choices: [
            { text: 'Load hot (90 days) into RA3; keep cold history in S3 and read via Spectrum', correct: true, why: 'Hot data local for speed, cold data in S3 queried in place — pay to store once and scan cold data only when needed.' },
            { text: 'COPY all history into Redshift', correct: false, why: 'Pays to store and maintain rarely used data.' },
            { text: 'Keep everything in S3 and always use Spectrum', correct: false, why: 'Hot, frequently joined data is faster and cheaper local.' } ],
          insight: 'Tier storage: hot in RA3/RMS, cold in S3 via Spectrum.' },
        { prompt: 'How do you model the big fact table?', choices: [
            { text: 'DISTKEY on the main join column, SORTKEY on watch_date, ALL for small dims', correct: true, why: 'Co-locates the dominant join, enables zone-map pruning on the date filter, and avoids redistributing small dimensions.' },
            { text: 'EVEN distribution, no sort key', correct: false, why: 'Balanced load but joins redistribute and range filters scan everything.' },
            { text: 'DISTSTYLE ALL on the fact', correct: false, why: 'Replicating a huge fact to every node is wasteful and slow.' } ],
          insight: 'Distribute for the biggest join, sort for the dominant filter, replicate small dims.' },
        { prompt: 'How do you keep BI responsive during ingestion and bursts?', choices: [
            { text: 'Separate WLM queues + concurrency scaling; materialized views + result cache for dashboards', correct: true, why: 'Queues isolate ETL from BI, concurrency scaling absorbs bursts, and MVs/result cache cut repeated work.' },
            { text: 'One queue for everything', correct: false, why: 'ETL and BI contend, so dashboards wait behind loads.' },
            { text: 'Throttle analysts at peak', correct: false, why: 'Degrades the experience instead of isolating workloads.' } ],
          insight: 'Isolate with WLM, absorb bursts with concurrency scaling, precompute with MVs.' },
      ],
      architecture: 'S3 (Parquet) → COPY hot 90 days into RA3; cold history via Spectrum. Fact DISTKEY on join column, SORTKEY on watch_date, dims ALL. WLM queues isolate ETL vs BI; concurrency scaling for bursts; materialized views + result cache for dashboards. Cross-team access via a datashare.',
      tradeoffs: 'RA3 reserved for steady load vs Serverless for spiky teams; MV refresh cost vs dashboard speed; Spectrum scan cost vs local storage cost.',
      failureModes: 'Distribution skew on the fact, DS_DIST_BOTH joins, MV refresh falling behind, and Spectrum scanning unpartitioned data — partition the lake and monitor skew.',
      cost: 'Reserved RA3 for the steady core, Serverless for bursty teams, concurrency-scaling credits for peaks, and partitioned Parquet to minimize Spectrum bytes scanned.' },
  ]);

  /* ── design: RBAC design lab ────────────────────────────── */
  SE.register('rs-rbac', [
    {
      id: 'rs-rbac-model', area: 'rs-rbac', category: 'Security', difficulty: 'intermediate',
      title: 'Model least-privilege access for three teams',
      requirements: 'Analysts (read curated marts), engineers (build/load), and an external finance account (read two tables). Enforce least privilege and keep it maintainable.',
      steps: [
        { prompt: 'How do you structure in-database access?', choices: [
            { text: 'Create database roles per persona and GRANT roles to users', correct: true, why: 'RBAC roles bundle privileges so you manage access by persona, not per user — maintainable and auditable.' },
            { text: 'Grant privileges directly to each user', correct: false, why: 'Per-user grants sprawl and drift; roles are the maintainable unit.' },
            { text: 'Give everyone superuser', correct: false, why: 'Violates least privilege.' } ],
          insight: 'Roles per persona, granted to users; hierarchies for shared baseline privileges.' },
        { prompt: 'Analysts must not see a PII column. How?', choices: [
            { text: 'Column-level GRANT (exclude the PII column) or a masking view', correct: true, why: 'Column-level security / restricted views expose only permitted columns.' },
            { text: 'Tell analysts not to select it', correct: false, why: 'Not enforcement.' },
            { text: 'Drop the column', correct: false, why: 'Other roles legitimately need it.' } ],
          insight: 'Use column-level grants / row-level security for fine-grained control.' },
        { prompt: 'How does the external finance account get read access to two tables?', choices: [
            { text: 'A datashare scoped to those two tables (cross-account)', correct: true, why: 'Datashares give live, read-only, cross-account access to exactly the objects you add — no copies.' },
            { text: 'Email them a CSV extract', correct: false, why: 'Stale, ungoverned, and insecure.' },
            { text: 'Give them a login to your cluster', correct: false, why: 'Over-broad and breaks isolation.' } ],
          insight: 'Datashares scope cross-account access to specific objects, read-only.' },
      ],
      architecture: 'Database roles: analyst (SELECT on marts, minus PII columns), engineer (load/DDL on raw/staging), plus a cross-account datashare exposing exactly two tables to finance. IAM role authorizes S3/Glue for loads.',
      tradeoffs: 'Role granularity vs simplicity; column/row-level security adds management overhead but is required for PII.',
      failureModes: 'Privilege creep, over-broad roles, and PII exposure via forgotten columns — audit grants regularly.',
      cost: 'RBAC itself is free; the cost is governance discipline. Datashares avoid duplicate storage.' },
  ]);

  /* ── design: Data loading lab ───────────────────────────── */
  SE.register('rs-loading', [
    {
      id: 'rs-load-strategy', area: 'rs-loading', category: 'Ingestion', difficulty: 'intermediate',
      title: 'Design a high-throughput ingestion strategy',
      requirements: 'Hundreds of GB of daily Parquet in S3 must load fast and reliably, with the warehouse staying query-able, and occasional live operational lookups needed.',
      steps: [
        { prompt: 'How do you make COPY fast?', choices: [
            { text: 'Split into many evenly sized files (multiple of slice count) and COPY the prefix', correct: true, why: 'COPY parallelizes by file across slices; slice-aligned, even files maximize parallel throughput.' },
            { text: 'COPY one giant file', correct: false, why: 'One file pins the load to a single slice.' },
            { text: 'INSERT row by row', correct: false, why: 'Row-by-row INSERT is dramatically slower than bulk COPY.' } ],
          insight: 'COPY throughput scales with the number of evenly sized, slice-aligned files.' },
        { prompt: 'How do you apply upserts idempotently?', choices: [
            { text: 'Load to a staging table, then MERGE into the target (or DELETE-then-INSERT in a transaction)', correct: true, why: 'Native MERGE (GA 2023) is the idiomatic upsert; the staging + DELETE-then-INSERT transaction is the equivalent older pattern. Both converge to the same state on every run.' },
            { text: 'DELETE the whole table and reload each time', correct: false, why: 'Wasteful and disrupts queries.' },
            { text: 'Trust the source to never duplicate', correct: false, why: 'At-least-once sources duplicate; design for idempotency.' } ],
          insight: 'Staging + MERGE (or DELETE/INSERT) gives idempotent upserts.' },
        { prompt: 'Occasional live lookups against the operational DB — how?', choices: [
            { text: 'Federated query to Aurora/RDS PostgreSQL/MySQL', correct: true, why: 'Reads live rows directly with predicate pushdown — no ETL for small, fresh lookups.' },
            { text: 'Replicate the whole OLTP DB nightly', correct: false, why: 'Heavy and stale for occasional lookups.' },
            { text: 'Query production OLTP from BI directly', correct: false, why: 'Risks the operational system and bypasses the warehouse.' } ],
          insight: 'Federated query blends live operational data without ETL.' },
      ],
      architecture: 'S3 Parquet → split files → COPY to staging → MERGE into targets (or transactional DELETE/INSERT). Automatic compression on first COPY. Federated query for occasional live lookups. Loads run on their own WLM queue so BI stays responsive.',
      tradeoffs: 'Batch COPY throughput vs freshness; federated pushdown is great for small lookups but not bulk.',
      failureModes: 'Single-file loads (no parallelism), non-idempotent loads creating duplicates, and loads starving BI — isolate with queues.',
      cost: 'Bulk COPY is efficient; keep files compressed/columnar, and size the load queue to avoid over-provisioning.' },
  ]);

  /* ============================================================
     DENSIFICATION — additional high-quality scenarios bringing each
     core practice area up to 6–8 items. Registered via the same
     SE.register(area, [...]) which concatenates onto the banks above.
     ============================================================ */

  /* ── investigation: Troubleshooting (more) ──────────────── */
  SE.register('rs-troubleshooting', [
    {
      id: 'rs-ts-queue-wait', area: 'rs-troubleshooting', category: 'Concurrency', difficulty: 'intermediate',
      title: 'Fast queries, but everyone waits at 9am',
      symptom: 'Individual queries run in seconds in isolation, but during the morning peak users report dashboards hanging for minutes.',
      steps: [
        { prompt: 'Where do you look first?', choices: [
            { text: 'Compare queue time vs execution time in STL_WLM_QUERY / SYS_QUERY_HISTORY', correct: true, why: 'If total_queue_time dwarfs total_exec_time, queries are waiting for a WLM slot, not running slowly — a concurrency problem.' },
            { text: 'Rewrite the slowest query', correct: false, why: 'The queries are already fast; the time is spent waiting, not executing.' },
            { text: 'Run VACUUM on every table', correct: false, why: 'Maintenance does not address slot contention during a burst.' } ],
          evidence: 'STL_WLM_QUERY shows avg queue time of tens of seconds while exec time is sub-second during the 9am window.',
          insight: 'Queue time ≫ execution time is the signature of a concurrency bottleneck.',
          wrongAssumption: 'That slow dashboards always mean slow SQL.' },
        { prompt: 'What is the right fix?', choices: [
            { text: 'Enable concurrency scaling (and/or Auto WLM) for the BI queue', correct: true, why: 'Transient clusters absorb the burst and go away after; daily free credits often cover it. Auto WLM manages memory/slots dynamically.' },
            { text: 'Permanently resize to a much larger cluster', correct: false, why: 'Pays for peak capacity all day for a short burst; per-query speed is not the problem.' },
            { text: 'Disable result caching', correct: false, why: 'Result caching reduces load; disabling it makes queuing worse.' } ],
          evidence: 'After enabling concurrency scaling, queue time at peak drops toward zero as overflow routes to transient clusters.',
          insight: 'Scale OUT (concurrency scaling) for concurrency; scale UP only for a single compute-bound query.',
          wrongAssumption: 'That a bigger node helps queued workloads.' },
      ],
      rootCause: 'At peak, concurrent queries exceeded the WLM slots, so they queued; each query was fast but waited for a slot.',
      resolution: 'Enable concurrency scaling on the BI queue (and prefer Auto WLM), so transient clusters absorb the burst; keep result caching on.',
      prevention: 'Isolate ETL from BI in separate queues, right-size slot counts, and monitor queue time in SYS_QUERY_HISTORY so bursts are caught early.',
      interviewAnswer: 'Fast queries with long waits is a concurrency problem, not a query problem. I confirm it by comparing queue time to execution time in STL_WLM_QUERY, then enable concurrency scaling (and Auto WLM) so the 9am burst routes to transient clusters — rather than resizing the whole cluster for a short peak.' },
    {
      id: 'rs-ts-missing-stats', area: 'rs-troubleshooting', category: 'Planner', difficulty: 'intermediate',
      title: 'A good query suddenly picks a terrible plan',
      symptom: 'A report that always ran fine started choosing a nested-loop join and running for an hour after a big data load.',
      steps: [
        { prompt: 'First diagnostic?', choices: [
            { text: 'Check STL_ALERT_EVENT_LOG and SVV_TABLE_INFO.stats_off for missing/stale statistics', correct: true, why: 'The planner relies on statistics; after a large load, stale stats cause bad cardinality estimates and poor plans (even nested loops).' },
            { text: 'Add more nodes', correct: false, why: 'A bad plan runs the same inefficiency faster; it does not correct the estimate.' },
            { text: 'Rebuild the table with a new DISTKEY', correct: false, why: 'Premature — the plan regression tracks the load, pointing at stats, not distribution.' } ],
          evidence: 'STL_ALERT_EVENT_LOG shows "missing query planner statistics"; SVV_TABLE_INFO shows high stats_off on the newly loaded table.',
          insight: 'Stale statistics after a big load are a top cause of sudden plan regressions.',
          wrongAssumption: 'That a plan that was good yesterday stays good regardless of data changes.' },
      ],
      rootCause: 'A large COPY left the table statistics stale, so the planner mis-estimated cardinalities and chose a nested-loop join.',
      resolution: 'Run ANALYZE on the affected tables to refresh statistics; confirm the plan reverts to a hash join via EXPLAIN.',
      prevention: 'Let auto-analyze run, and run ANALYZE explicitly right after large loads/deletes; monitor stats_off in SVV_TABLE_INFO.',
      interviewAnswer: 'A sudden plan regression after a load is usually stale statistics. STL_ALERT_EVENT_LOG often says "missing statistics" and SVV_TABLE_INFO.stats_off confirms it — I run ANALYZE so the planner estimates correctly, rather than resizing, and I ANALYZE after big loads going forward.' },
    {
      id: 'rs-ts-nested-loop', area: 'rs-troubleshooting', category: 'Joins', difficulty: 'advanced',
      title: 'EXPLAIN shows a Nested Loop and the query never finishes',
      symptom: 'A new join query pins CPU and effectively never returns; EXPLAIN shows a Nested Loop Join.',
      steps: [
        { prompt: 'What does a Nested Loop usually indicate here?', choices: [
            { text: 'A missing or non-equi join predicate producing a near-Cartesian join', correct: true, why: 'Redshift falls back to a nested loop when there is no usable equijoin condition, multiplying both sides — almost always a bug.' },
            { text: 'The cluster is too small', correct: false, why: 'A near-Cartesian join explodes rows regardless of size.' },
            { text: 'Zone maps are disabled', correct: false, why: 'Nested loop is about join predicates, not pruning.' } ],
          evidence: 'STL_ALERT_EVENT_LOG flags "Nested Loop Join in the query plan"; the ON clause is missing or uses a range/inequality only.',
          insight: 'Nested loops mean no equijoin predicate — fix the join, do not tune hardware.',
          wrongAssumption: 'That every slow join is a sizing or distribution problem.' },
      ],
      rootCause: 'The join lacked a valid equijoin predicate (or accidentally cross-joined), so the planner used a nested loop that multiplied the row counts.',
      resolution: 'Add the correct equijoin ON condition; verify EXPLAIN switches to a hash join. If a non-equi join is genuinely required, constrain it heavily and reconsider the grain.',
      prevention: 'Review EXPLAIN for Nested Loop on new joins; watch STL_ALERT_EVENT_LOG; test join cardinality before shipping.',
      interviewAnswer: 'A Nested Loop in EXPLAIN almost always means a missing equijoin predicate — a near-Cartesian join. Redshift even flags it in STL_ALERT_EVENT_LOG. I fix the ON clause so it becomes a hash join, rather than blaming cluster size, because more nodes just explode the rows faster.' },
    {
      id: 'rs-ts-commit-queue', area: 'rs-troubleshooting', category: 'Concurrency', difficulty: 'advanced',
      title: 'Loads back up behind a commit queue',
      symptom: 'Many small, frequent COPY/INSERT transactions are each waiting a long time even though the cluster looks under-utilized.',
      steps: [
        { prompt: 'What is likely happening?', choices: [
            { text: 'Commit-queue contention — the serialized commit stage is the bottleneck for many tiny transactions', correct: true, why: 'Redshift serializes commits; a flood of small transactions queues at commit even when CPU is idle. STL_COMMIT_STATS shows the wait.' },
            { text: 'The disk is full', correct: false, why: 'Nothing indicates spill or capacity; the symptom is per-transaction wait.' },
            { text: 'The sort keys are wrong', correct: false, why: 'Sort keys affect scans, not commit serialization.' } ],
          evidence: 'STL_COMMIT_STATS shows high queue length and commit wait while CPU utilization is low.',
          insight: 'Redshift is built for big batch writes; many tiny commits serialize and starve each other.',
          wrongAssumption: 'That Redshift handles high-frequency small writes like an OLTP database.' },
      ],
      rootCause: 'A high rate of small write transactions created commit-queue contention, since Redshift serializes commits and is optimized for bulk writes.',
      resolution: 'Batch writes: stage into temp/staging tables and apply fewer, larger COPY/MERGE operations; reduce commit frequency.',
      prevention: 'Design ingestion around bulk COPY and set-based MERGE rather than row-by-row/high-frequency commits; use streaming ingestion for true low-latency needs.',
      interviewAnswer: 'Lots of tiny transactions waiting while CPU is idle points at commit-queue contention — Redshift serializes commits and is built for big batches. STL_COMMIT_STATS confirms it. I batch writes into fewer, larger COPY/MERGE operations instead of many small commits.' },
    {
      id: 'rs-ts-spectrum-slow', area: 'rs-troubleshooting', category: 'Spectrum', difficulty: 'intermediate',
      title: 'A Spectrum query scans far more than expected',
      symptom: 'A query over an external (Spectrum) table is slow and the bytes-scanned cost is huge even for a narrow date filter.',
      steps: [
        { prompt: 'Most likely cause?', choices: [
            { text: 'The external data is not partitioned (or the filter is not on a partition column), so Spectrum scans everything', correct: true, why: 'Spectrum prunes by partition; without partitions matching the filter, it reads all files and bills for all bytes scanned.' },
            { text: 'The local cluster is too small', correct: false, why: 'Spectrum scan work runs in the Spectrum layer; node count is not the bottleneck here.' },
            { text: 'Result caching is off', correct: false, why: 'Caching would not change a first-run full scan of S3.' } ],
          evidence: 'SVL_S3QUERY_SUMMARY shows s3_scanned_bytes ≈ the whole dataset; the data is flat Parquet with no partitions.',
          insight: 'Spectrum cost and speed depend on partition pruning and columnar format.',
          wrongAssumption: 'That Spectrum automatically reads only the rows you filter on.' },
      ],
      rootCause: 'The external table was unpartitioned (or filtered on a non-partition column), so Spectrum scanned the entire dataset and billed all bytes.',
      resolution: 'Partition the S3 data (e.g. by date) and register partitions so filters prune; keep files columnar (Parquet) and reasonably sized.',
      prevention: 'Lay out the lake partitioned by common filter columns, use Parquet, and check SVL_S3QUERY_SUMMARY for bytes scanned.',
      interviewAnswer: 'Spectrum scanning everything means no partition pruning — the data is unpartitioned or the filter is not on a partition column. I partition the S3 data (e.g. by date) in columnar Parquet so Spectrum prunes partitions and scans far fewer bytes, which fixes both speed and cost.' },
  ]);

  /* ── decision: Query Optimization (more) ────────────────── */
  SE.register('rs-query-opt', [
    {
      id: 'rs-qo-bcast', area: 'rs-query-opt', category: 'Joins', difficulty: 'advanced',
      title: 'EXPLAIN shows DS_BCAST_INNER on a large table', tag: '🔎 Optimize',
      scenario: 'A join broadcasts a multi-hundred-million-row table to every node (DS_BCAST_INNER), dominating runtime.',
      question: 'Best fix?',
      choices: [
        { text: 'Distribute both tables on the join key so the join co-locates (DS_DIST_NONE)', correct: true },
        { text: 'Leave it — broadcast is always cheap', correct: false },
        { text: 'Add an interleaved sort key', correct: false } ],
      rationale: {
        fit: 'Broadcast replicates the inner table to every node — fine for a small dimension, disastrous for a large table. Distributing both tables on the join key makes the join local (DS_DIST_NONE) and removes the broadcast.',
        alternatives: [
          { name: 'Leave broadcast', why: 'Broadcasting a large table copies it N times across the network — the opposite of cheap.' },
          { name: 'Interleaved sort key', why: 'Affects scan pruning, not join data movement.' } ],
        performance: 'Co-located joins avoid replicating a big table across the cluster.',
        cost: 'No extra compute — just a distribution redesign.',
        tradeoffs: 'A table has one DISTKEY; optimize it for the dominant/largest join.',
        whenAltApplies: 'Broadcast (DS_BCAST_INNER) is fine when the inner table is small — that is exactly what DISTSTYLE ALL formalizes.' },
      interviewAnswer: 'DS_BCAST_INNER on a large table means Redshift is copying it to every node. I distribute both tables on the join key so the join co-locates to DS_DIST_NONE. Broadcast is only acceptable for small dimensions — which is what DISTSTYLE ALL is for.' },
    {
      id: 'rs-qo-select-star', area: 'rs-query-opt', category: 'Pruning', difficulty: 'beginner',
      title: 'SELECT * on a very wide table is slow', tag: '🔎 Optimize',
      scenario: 'A dashboard runs SELECT * on a 200-column table but uses only 6 columns; it is slow and I/O-heavy.',
      question: 'Most effective change?',
      choices: [
        { text: 'Select only the needed columns so the columnar store reads fewer column blocks', correct: true },
        { text: 'Add more nodes', correct: false },
        { text: 'Switch the table to DISTSTYLE ALL', correct: false } ],
      rationale: {
        fit: 'Redshift is columnar: it only reads blocks for referenced columns. SELECT * forces it to read all 200 columns’ blocks; projecting 6 columns cuts I/O proportionally.',
        alternatives: [
          { name: 'Add nodes', why: 'Reads the same column blocks faster and costs more.' },
          { name: 'DISTSTYLE ALL', why: 'Replication is about join locality, not projection.' } ],
        performance: 'Projecting only needed columns is often a large I/O reduction on wide tables.',
        cost: 'Free — a query change.',
        tradeoffs: 'None meaningful; avoid SELECT * in analytics generally.',
        whenAltApplies: 'More nodes help only when a correct, narrow query is genuinely compute-bound.' },
      interviewAnswer: 'On a columnar store, SELECT * reads every column’s blocks. I project just the columns the dashboard needs, so Redshift reads a fraction of the I/O — far cheaper than adding nodes to read columns nobody uses.' },
    {
      id: 'rs-qo-mv', area: 'rs-query-opt', category: 'Materialization', difficulty: 'intermediate',
      title: 'The same heavy aggregate runs all morning', tag: '🔎 Optimize',
      scenario: 'Dozens of dashboards re-compute the same expensive GROUP BY aggregate every refresh throughout the morning.',
      question: 'Best lever?',
      choices: [
        { text: 'Create a materialized view (AUTO REFRESH) for the aggregate', correct: true },
        { text: 'Rely on result caching alone', correct: false },
        { text: 'Add an interleaved sort key', correct: false } ],
      rationale: {
        fit: 'A repeated, expensive aggregate is the textbook materialized-view case: precompute once, refresh incrementally/automatically, and let many dashboards read the small MV. Redshift can even auto-rewrite queries to use it.',
        alternatives: [
          { name: 'Result cache only', why: 'Caches identical queries, but different filters/params miss and recompute; it does not precompute the heavy aggregate.' },
          { name: 'Interleaved sort key', why: 'Helps scans, not repeated aggregation.' } ],
        performance: 'Dashboards read a tiny precomputed result instead of re-aggregating the fact.',
        cost: 'MV refresh cost is amortized across many reads; AUTO REFRESH keeps it fresh.',
        tradeoffs: 'Refresh cost vs read savings; incremental refresh needs an MV-friendly query.',
        whenAltApplies: 'Result caching is enough when the exact same query repeats with no parameter variation.' },
      interviewAnswer: 'A heavy aggregate recomputed all morning should be a materialized view with AUTO REFRESH — precompute once, refresh incrementally, and let dashboards read the small result (Redshift can auto-rewrite to it). Result caching only helps byte-identical repeats, so it is not enough for varied filters.' },
    {
      id: 'rs-qo-predicate-func', area: 'rs-query-opt', category: 'Pruning', difficulty: 'advanced',
      title: 'A function on the filter column kills pruning', tag: '🔎 Optimize',
      scenario: 'WHERE DATE_TRUNC(\'day\', event_ts) = \'2026-11-18\' scans the whole table even though event_ts is the sort key.',
      question: 'Best fix?',
      choices: [
        { text: 'Rewrite as a range on the raw column: event_ts >= \'2026-11-18\' AND event_ts < \'2026-11-19\'', correct: true },
        { text: 'Add more nodes', correct: false },
        { text: 'Change the DISTKEY', correct: false } ],
      rationale: {
        fit: 'Wrapping the sort column in a function hides it from zone-map pruning — Redshift cannot use per-block min/max on a transformed value. A sargable range on the raw column lets zone maps skip blocks.',
        alternatives: [
          { name: 'Add nodes', why: 'Scans the same blocks faster.' },
          { name: 'Change DISTKEY', why: 'Distribution is about joins, not this range-scan pruning.' } ],
        performance: 'A sargable predicate on the sort column turns a full scan into a tight block range.',
        cost: 'Free — a query rewrite.',
        tradeoffs: 'Keep predicates sargable; avoid func(col) on filter/sort columns.',
        whenAltApplies: 'If you truly must transform the column, a precomputed/derived sorted column is the fallback.' },
      interviewAnswer: 'Wrapping the sort column in DATE_TRUNC defeats zone-map pruning, so it scans everything. I rewrite it as a sargable range on the raw column (>= start AND < next day), which lets zone maps skip blocks — no hardware change needed.' },
    {
      id: 'rs-qo-sortkey-choice', area: 'rs-query-opt', category: 'Modeling', difficulty: 'intermediate',
      title: 'Choosing compound vs interleaved sort key', tag: '🔎 Optimize',
      scenario: 'A large table is filtered almost always by event_date, but occasionally by one of several other columns.',
      question: 'Which sort key?',
      choices: [
        { text: 'Compound sort key led by event_date (the dominant filter)', correct: true },
        { text: 'Interleaved sort key across all columns', correct: false },
        { text: 'No sort key; rely on DISTKEY', correct: false } ],
      rationale: {
        fit: 'A single dominant range filter is the compound-sort-key case: lead with event_date so zone maps prune tightly for the common query. Compound keys prune best on a leading prefix.',
        alternatives: [
          { name: 'Interleaved', why: 'Equal-weights up to 8 columns — good only when filters vary widely across columns, and it needs VACUUM REINDEX as it skews.' },
          { name: 'No sort key', why: 'Loses zone-map pruning for the dominant date filter.' } ],
        performance: 'Compound-leading date gives the common query excellent block skipping.',
        cost: 'Maintain sort order with VACUUM; interleaved adds REINDEX overhead.',
        tradeoffs: 'Compound favors a known dominant prefix; interleaved favors unpredictable multi-column filtering.',
        whenAltApplies: 'Choose interleaved only when queries genuinely filter many different columns with no dominant one.' },
      interviewAnswer: 'With one dominant date filter I use a compound sort key led by event_date, because compound keys prune best on a leading prefix. Interleaved is for when filters vary across many columns with no clear leader — and it costs VACUUM REINDEX, so I only reach for it then.' },
  ]);

  /* ── decision: Cost (more) ──────────────────────────────── */
  SE.register('rs-cost', [
    {
      id: 'rs-co-spectrum-vs-copy', area: 'rs-cost', category: 'Storage', difficulty: 'intermediate',
      title: 'Years of cold history: load it or leave it in S3?', tag: '💰 Cost decision',
      scenario: 'Five years of raw events sit in S3 as Parquet; they are queried a few times a quarter. Hot data is the last 90 days.',
      question: 'Cheapest sound approach?',
      choices: [
        { text: 'Leave cold history in S3 and query via Spectrum; keep only hot 90 days in RA3', correct: true },
        { text: 'COPY all five years into Redshift for convenience', correct: false },
        { text: 'Delete the history to save money', correct: false } ],
      rationale: {
        fit: 'Rarely queried cold data belongs in S3, read via Spectrum (pay per TB scanned), while hot data stays in RA3. You store it once and pay to scan only when queried.',
        alternatives: [
          { name: 'COPY everything', why: 'Pays to store and maintain five years of rarely used data in the warehouse.' },
          { name: 'Delete history', why: 'Loses data you still need a few times a quarter — not a cost strategy.' } ],
        performance: 'Partitioned Parquet keeps Spectrum scans small for the occasional query.',
        cost: 'Per-TB-scanned beats storing five years twice; concurrency unaffected.',
        tradeoffs: 'Hot, frequently joined data still belongs local.',
        whenAltApplies: 'Load into RA3 when a dataset becomes hot and frequently queried.' },
      interviewAnswer: 'Cold, rarely queried history is a Spectrum case: keep hot 90 days in RA3 and read five years of partitioned Parquet in place via Spectrum, paying per TB scanned instead of storing it twice. I would not COPY it all in just for convenience, and deleting it is not a cost strategy.' },
    {
      id: 'rs-co-pause-resume', area: 'rs-cost', category: 'Sizing', difficulty: 'beginner',
      title: 'A dev cluster runs 24/7 but is used office hours only', tag: '💰 Cost decision',
      scenario: 'A provisioned dev/test cluster is only used ~9 hours on weekdays, yet it runs all night and all weekend.',
      question: 'Cheapest sound option?',
      choices: [
        { text: 'Pause the cluster off-hours (or move dev to Serverless)', correct: true },
        { text: 'Keep it running so it is always ready', correct: false },
        { text: 'Buy a reserved instance for it', correct: false } ],
      rationale: {
        fit: 'A provisioned cluster can be paused when idle — you stop paying for compute while keeping storage, and resume in minutes. Serverless is an even cleaner fit for intermittent dev usage (pay per second active).',
        alternatives: [
          { name: 'Always on', why: 'Pays for compute ~15 idle hours a day plus weekends.' },
          { name: 'Reserved instance', why: 'Reserved pricing rewards steady 24/7 use — the opposite of an idle dev box.' } ],
        performance: 'Pause/resume is fast; Serverless auto-scales for the occasional dev query.',
        cost: 'No compute charge while paused/idle; storage persists.',
        tradeoffs: 'A brief resume delay vs large idle savings.',
        whenAltApplies: 'Reserved pricing wins for steady, predictable production load, not a part-time dev cluster.' },
      interviewAnswer: 'An idle-most-of-the-time dev cluster should be paused off-hours — you stop paying for compute and keep storage, resuming in minutes — or just moved to Serverless so it bills per second of use. Reserved pricing is for steady 24/7 production, which is the opposite of a part-time dev box.' },
    {
      id: 'rs-co-ra3-reserved', area: 'rs-cost', category: 'Sizing', difficulty: 'intermediate',
      title: 'Steady, predictable 24/7 production load', tag: '💰 Cost decision',
      scenario: 'A production warehouse runs a steady, high-utilization workload around the clock with predictable sizing.',
      question: 'Most cost-effective choice?',
      choices: [
        { text: 'Provisioned RA3 with reserved-instance pricing', correct: true },
        { text: 'Serverless, because it is always cheaper', correct: false },
        { text: 'On-demand provisioned with no commitment', correct: false } ],
      rationale: {
        fit: 'Steady, predictable, high utilization is exactly where reserved RA3 wins: a 1- or 3-year commitment heavily discounts compute you are using anyway.',
        alternatives: [
          { name: 'Serverless', why: 'Great for spiky/idle workloads, but per-second billing on steady 24/7 load can exceed reserved provisioned.' },
          { name: 'On-demand', why: 'No commitment means no discount on predictable, always-on usage.' } ],
        performance: 'RA3 decouples compute from storage; size compute to the steady load.',
        cost: 'Reserved pricing discounts committed, predictable compute.',
        tradeoffs: 'A multi-year commitment; less flexible than Serverless for variable load.',
        whenAltApplies: 'Serverless wins for spiky, intermittent, or unpredictable workloads.' },
      interviewAnswer: 'Steady, predictable, high utilization is the reserved-RA3 case: commit for 1–3 years and discount compute you are running anyway. Serverless is not automatically cheaper — it shines for spiky, idle-heavy workloads, whereas constant 24/7 load is usually cheapest on reserved provisioned.' },
    {
      id: 'rs-co-cs-credits', area: 'rs-cost', category: 'Concurrency', difficulty: 'advanced',
      title: 'Concurrency scaling bill is climbing', tag: '💰 Cost decision',
      scenario: 'Concurrency scaling fixed the morning queues, but the overflow usage now regularly exceeds the free daily credits.',
      question: 'Best cost control?',
      choices: [
        { text: 'Cap concurrency-scaling usage and reduce peak demand (MVs, result cache, WLM limits) so most bursts fit within free credits', correct: true },
        { text: 'Disable concurrency scaling entirely', correct: false },
        { text: 'Permanently resize to peak capacity', correct: false } ],
      rationale: {
        fit: 'Redshift grants ~1 free hour of concurrency scaling credits per active day. If you routinely overflow, reduce the peak (precompute with MVs, lean on result cache, tune WLM) and set a usage limit, keeping most bursts inside the free tier.',
        alternatives: [
          { name: 'Disable it', why: 'Brings back the morning queues you just fixed.' },
          { name: 'Permanent peak resize', why: 'Pays for peak capacity all day for a short burst — usually pricier than bounded overflow.' } ],
        performance: 'MVs and result cache cut the work that triggers overflow in the first place.',
        cost: 'Usage limits + free daily credits bound the spend; overflow beyond credits is per-second.',
        tradeoffs: 'A usage cap may re-queue extreme bursts; tune the cap to the SLA.',
        whenAltApplies: 'A permanent resize makes sense only if the cluster is consistently saturated, not briefly bursty.' },
      interviewAnswer: 'Concurrency scaling includes ~1 free hour of credits per active day, so climbing cost means I am overflowing it. I reduce the peak that triggers overflow — materialized views, result caching, WLM limits — and set a usage cap so most bursts fit the free tier, rather than disabling scaling or paying for peak capacity all day.' },
  ]);

  /* ── decision: Feature Decisions (more) ─────────────────── */
  SE.register('rs-decisions', [
    {
      id: 'rs-dec-zero-etl', area: 'rs-decisions', category: 'Ingestion', difficulty: 'intermediate',
      title: 'Keep Redshift in sync with an Aurora OLTP DB', tag: '⚖️ Decision',
      scenario: 'Analysts need near-current operational data from an Aurora PostgreSQL database in Redshift, and nobody wants to build/maintain a CDC pipeline.',
      question: 'Best approach?',
      choices: [
        { text: 'Use a Zero-ETL integration from Aurora to Redshift', correct: true },
        { text: 'Write a nightly full-table dump and COPY', correct: false },
        { text: 'Query Aurora directly from BI tools', correct: false } ],
      rationale: {
        fit: 'Zero-ETL replicates Aurora changes into Redshift continuously with no pipeline to build or maintain — near-real-time analytics on operational data.',
        alternatives: [
          { name: 'Nightly full dump', why: 'Stale (up to a day) and heavy; reloads unchanged data.' },
          { name: 'Query Aurora from BI', why: 'Loads the OLTP system and lacks warehouse performance.' } ],
        performance: 'Changes land continuously; analytics run on Redshift, not on the OLTP box.',
        cost: 'No ETL code to run/maintain; avoids full reloads.',
        tradeoffs: 'Scoped to supported sources (Aurora/RDS); not a general-purpose ETL tool.',
        whenAltApplies: 'A custom pipeline/federated query fits when the source is unsupported or needs heavy transformation in flight.' },
      interviewAnswer: 'Keeping Redshift current with Aurora without owning a CDC pipeline is the Zero-ETL case — it replicates changes continuously for near-real-time analytics. A nightly dump is stale and heavy, and querying Aurora directly from BI loads the operational system.' },
    {
      id: 'rs-dec-streaming', area: 'rs-decisions', category: 'Ingestion', difficulty: 'intermediate',
      title: 'Seconds-fresh clickstream into Redshift', tag: '⚖️ Decision',
      scenario: 'Events flow through Kinesis and the business wants dashboards fresh within seconds, not the minutes a batch COPY cadence gives.',
      question: 'Best ingestion method?',
      choices: [
        { text: 'Streaming ingestion: a materialized view over the Kinesis/MSK stream', correct: true },
        { text: 'Micro-batch COPY every few minutes', correct: false },
        { text: 'Row-by-row INSERT from a consumer app', correct: false } ],
      rationale: {
        fit: 'Redshift streaming ingestion pulls directly from Kinesis/MSK into a materialized view with very low latency — no S3 staging, seconds-fresh.',
        alternatives: [
          { name: 'Micro-batch COPY', why: 'Minutes of latency and S3 staging overhead; misses the seconds SLA.' },
          { name: 'Row INSERT', why: 'High-frequency small writes cause commit contention and are slow.' } ],
        performance: 'Direct stream-to-MV ingestion with second-scale freshness.',
        cost: 'Avoids S3 staging; refresh cost scales with volume.',
        tradeoffs: 'Tied to streaming sources; batch is still better for huge historical loads.',
        whenAltApplies: 'Bulk COPY wins for large batch backfills where seconds-freshness is not required.' },
      interviewAnswer: 'A seconds-fresh SLA from Kinesis is the streaming-ingestion case: a materialized view over the stream lands data in seconds without S3 staging. Micro-batch COPY is minutes-latent, and row-by-row INSERT causes commit contention.' },
    {
      id: 'rs-dec-datashare', area: 'rs-decisions', category: 'Sharing', difficulty: 'intermediate',
      title: 'Give another team live read access without copies', tag: '⚖️ Decision',
      scenario: 'A separate team (and a separate AWS account) needs read-only access to a few curated tables, always current, without duplicating data.',
      question: 'Best mechanism?',
      choices: [
        { text: 'A Redshift datashare scoped to those tables', correct: true },
        { text: 'Scheduled UNLOAD to S3 and let them COPY it', correct: false },
        { text: 'Give them a login to the producer cluster', correct: false } ],
      rationale: {
        fit: 'Datashares give live, read-only, cross-account access to exactly the objects you add — no copies, consumer uses its own compute, isolated from the producer.',
        alternatives: [
          { name: 'UNLOAD + COPY', why: 'Creates stale duplicates and an ETL job to maintain.' },
          { name: 'Shared login', why: 'Over-broad access and breaks workload isolation.' } ],
        performance: 'Consumer queries with its own compute; producer is unaffected.',
        cost: 'No duplicate storage; no ETL to run.',
        tradeoffs: 'Read-only and scoped to Redshift (RA3/Serverless) consumers.',
        whenAltApplies: 'UNLOAD to S3 fits when the consumer is outside Redshift or needs a point-in-time extract.' },
      interviewAnswer: 'Live, read-only, cross-account access to specific tables with no copies is the datashare case: the consumer queries current data with its own compute, isolated from us. UNLOAD/COPY creates stale duplicates and a job to maintain, and a shared login is over-broad.' },
    {
      id: 'rs-dec-super', area: 'rs-decisions', category: 'Modeling', difficulty: 'intermediate',
      title: 'Store and query semi-structured JSON events', tag: '⚖️ Decision',
      scenario: 'Event payloads are nested JSON with a flexible, evolving schema, but analysts still need to query specific attributes efficiently.',
      question: 'Best Redshift-native approach?',
      choices: [
        { text: 'Load into a SUPER column and query with PartiQL (shred hot attributes into columns)', correct: true },
        { text: 'Store the whole JSON as one VARCHAR and parse at query time', correct: false },
        { text: 'Flatten everything into hundreds of fixed columns up front', correct: false } ],
      rationale: {
        fit: 'SUPER stores semi-structured data natively and PartiQL queries nested paths; you can materialize frequently filtered attributes into typed columns for pruning while keeping flexibility.',
        alternatives: [
          { name: 'VARCHAR + parse', why: 'String-parsing JSON every query is slow and error-prone.' },
          { name: 'Flatten to hundreds of columns', why: 'Rigid against an evolving schema and wasteful for sparse fields.' } ],
        performance: 'Shredding hot attributes into columns restores zone-map pruning; SUPER keeps the rest flexible.',
        cost: 'Avoids reprocessing on every schema change.',
        tradeoffs: 'Deeply nested PartiQL access is slower than native columns — hence shredding the hot paths.',
        whenAltApplies: 'A fully fixed, stable schema is better modeled as plain typed columns.' },
      interviewAnswer: 'Nested, evolving JSON is the SUPER + PartiQL case: store it natively and query nested paths, while shredding the frequently filtered attributes into typed columns so they prune. Parsing a VARCHAR each query is slow, and flattening to hundreds of fixed columns is brittle against schema change.' },
    {
      id: 'rs-dec-federated', area: 'rs-decisions', category: 'Integration', difficulty: 'intermediate',
      title: 'Occasional live lookup against operational Postgres', tag: '⚖️ Decision',
      scenario: 'A few dashboards need a handful of always-current rows from an operational RDS PostgreSQL DB, joined to warehouse data — rarely and in small volume.',
      question: 'Best approach?',
      choices: [
        { text: 'Federated query to the RDS/Aurora PostgreSQL database', correct: true },
        { text: 'Replicate the entire OLTP DB nightly', correct: false },
        { text: 'Cache a stale CSV copy', correct: false } ],
      rationale: {
        fit: 'Federated query reads live rows directly from RDS/Aurora with predicate pushdown — ideal for small, fresh lookups joined to warehouse data, with no ETL.',
        alternatives: [
          { name: 'Full nightly replication', why: 'Heavy and stale for a handful of occasional rows.' },
          { name: 'Stale CSV', why: 'Not current, defeating the "always-current" requirement.' } ],
        performance: 'Pushdown keeps the remote scan small; great for small lookups, not bulk.',
        cost: 'No pipeline or duplicate storage for occasional use.',
        tradeoffs: 'Not for bulk extraction — that is COPY/Zero-ETL territory.',
        whenAltApplies: 'Bulk or continuous sync → COPY or a Zero-ETL integration instead.' },
      interviewAnswer: 'Small, always-current lookups joined to warehouse data are the federated-query case: read live rows from RDS/Aurora with predicate pushdown, no ETL. Full nightly replication is heavy and stale for a few rows, and a CSV cache is not current. For bulk/continuous sync I would use COPY or Zero-ETL instead.' },
  ]);

  /* ── chain: Architecture failure walkthroughs (more) ────── */
  SE.register('rs-failure', [
    {
      id: 'rs-fail-single-file', area: 'rs-failure', category: 'Failure Modes', difficulty: 'intermediate',
      title: 'One giant COPY file bottlenecks the whole load',
      intro: 'Walk through how a single design choice in file layout wastes an entire MPP cluster.',
      steps: [
        { q: 'Symptom: a COPY runs for hours and monitoring shows one slice busy while the rest idle. What is happening?', a: 'The source is a single large file. COPY parallelizes by file across slices, so one file is loaded by one slice while every other slice sits idle — the cluster behaves like a single node for the load.' },
        { q: 'Why does the MPP design make this so wasteful?', a: 'Throughput in MPP comes from many slices working in parallel. A single input file removes that parallelism entirely for the load step, so adding nodes does nothing.' },
        { q: 'How do you confirm it?', a: 'Load/step metrics show one slice saturated and the rest idle; the file count for the COPY prefix is 1 (or far fewer than the slice count).' },
        { q: 'How do you remediate?', a: 'Split the input into many evenly sized files — ideally a multiple of the total slice count — and COPY the prefix so all slices load in parallel.' },
        { q: 'How do you prevent recurrence?', a: 'Make upstream produce slice-aligned, evenly sized, compressed/columnar files (Parquet); never emit a single monolithic file for a big load.' },
      ] },
    {
      id: 'rs-fail-copy-tolerant', area: 'rs-failure', category: 'Failure Modes', difficulty: 'intermediate',
      title: 'A tolerant COPY silently under-loads for days',
      intro: 'How MAXERROR tolerance turns a data-quality issue into a silent, cascading reporting error.',
      steps: [
        { q: 'Symptom: revenue numbers look slightly low but every load "succeeded". What could be wrong?', a: 'COPY was run with a non-zero MAXERROR, so it tolerated bad rows and still returned success — quietly dropping a fraction of rows each night.' },
        { q: 'Why is this especially dangerous?', a: 'Nothing fails, so no alert fires; the under-load compounds over days and only surfaces when a human notices the totals are off, by which time many reports are wrong.' },
        { q: 'How do you find the dropped rows?', a: 'STL_LOAD_ERRORS shows the offending file, line, value and reason; SYS_LOAD_HISTORY shows loaded vs error counts per load.' },
        { q: 'How do you remediate?', a: 'Fix the file spec/format causing the rejects, reload idempotently (staging + MERGE), and set MAXERROR 0 in prod so a bad file fails loudly.' },
        { q: 'How do you prevent recurrence?', a: 'MAXERROR 0 in prod, plus a source-vs-target row-count reconciliation and an alert on STL_LOAD_ERRORS / error_count > 0.' },
      ] },
    {
      id: 'rs-fail-all-everywhere', area: 'rs-failure', category: 'Failure Modes', difficulty: 'advanced',
      title: 'DISTSTYLE ALL on a huge table blows up storage and writes',
      intro: 'How over-using replication (meant for small dims) cascades into storage and load pain.',
      steps: [
        { q: 'Symptom: after setting a large fact to DISTSTYLE ALL, storage ballooned and loads got much slower. Why?', a: 'ALL replicates the entire table to every node. For a small dimension that is cheap; for a large fact it multiplies storage by the node count and makes every write replicate everywhere.' },
        { q: 'What was the original good intention, and where did it go wrong?', a: 'ALL eliminates redistribution for joins against small dimensions. The mistake is applying that logic to a big table, where the replication cost dwarfs the join savings.' },
        { q: 'How do you confirm the impact?', a: 'SVV_TABLE_INFO shows the table size multiplied across nodes; load times rise because each COPY/insert writes N copies.' },
        { q: 'How do you remediate?', a: 'Change the large fact to DISTKEY on its dominant join column (or EVEN/AUTO), and reserve DISTSTYLE ALL for genuinely small dimensions.' },
        { q: 'How do you prevent recurrence?', a: 'Rule of thumb: ALL only for small, slowly changing dimensions; KEY/AUTO for large facts. Let Automatic Table Optimization choose when unsure.' },
      ] },
    {
      id: 'rs-fail-no-wlm-isolation', area: 'rs-failure', category: 'Failure Modes', difficulty: 'intermediate',
      title: 'ETL and BI share one queue; dashboards stall during loads',
      intro: 'How missing workload isolation cascades a batch load into a BI outage.',
      steps: [
        { q: 'Symptom: every night during the big load, dashboards time out. Why?', a: 'ETL and BI run in the same WLM queue, so a heavy load consumes the slots/memory and BI queries queue behind it.' },
        { q: 'Why is this an architecture problem, not a query problem?', a: 'The BI queries are fine; they are starved of resources by an unrelated workload sharing the same queue — a resource-isolation failure.' },
        { q: 'How do you confirm it?', a: 'STL_WLM_QUERY shows BI queries with high queue time during the load window, in the same service class as the ETL.' },
        { q: 'How do you remediate?', a: 'Separate WLM queues for ETL vs BI (or Auto WLM), give BI its own slots, and enable concurrency scaling so bursts do not contend.' },
        { q: 'How do you prevent recurrence?', a: 'Design workload isolation from the start: distinct queues per workload, QMRs to abort runaways, and concurrency scaling for peaks.' },
      ] },
    {
      id: 'rs-fail-unvacuumed', area: 'rs-failure', category: 'Failure Modes', difficulty: 'intermediate',
      title: 'Never vacuuming lets a hot table rot',
      intro: 'How skipping maintenance slowly cascades into cluster-wide slowness.',
      steps: [
        { q: 'Symptom: a heavily updated table gets steadily slower over weeks with little data growth. Why?', a: 'Frequent inserts land unsorted and deletes/updates leave dead rows; without VACUUM the unsorted % climbs and zone-map pruning degrades, so scans read more blocks.' },
        { q: 'How does stale ANALYZE compound it?', a: 'As the data shape changes, stale statistics make the planner mis-estimate and pick worse plans — slowness on top of weaker pruning.' },
        { q: 'How do you confirm it?', a: 'SVV_TABLE_INFO shows high unsorted and high stats_off on the table.' },
        { q: 'How do you remediate?', a: 'VACUUM (FULL or SORT ONLY) to restore sort order and reclaim space, then ANALYZE to refresh stats; verify unsorted/stats_off drop.' },
        { q: 'How do you prevent recurrence?', a: 'Rely on auto-vacuum/auto-analyze and ATO, and run targeted VACUUM/ANALYZE right after large batch operations rather than waiting.' },
      ] },
  ]);

  /* ── investigation: Data Engineering (more) ─────────────── */
  SE.register('rs-de', [
    {
      id: 'rs-de-copy-idempotent', area: 'rs-de', category: 'Ingestion', difficulty: 'intermediate',
      title: 'A re-run of a failed load duplicates rows',
      symptom: 'An ingestion job failed halfway, was re-run, and now the target table has duplicate rows.',
      steps: [
        { prompt: 'Why did the re-run duplicate data?', choices: [
            { text: 'The load appended directly to the target with no dedup/merge, so re-running re-inserted rows', correct: true, why: 'Unlike some engines, a plain COPY/INSERT into the target is not idempotent; re-running appends again. Idempotency must be designed in.' },
            { text: 'Redshift lost the previous rows', correct: false, why: 'Nothing was lost; rows were added twice.' },
            { text: 'The sort key caused duplication', correct: false, why: 'Sort keys do not create rows.' } ],
          evidence: 'The job COPYs straight into the target table and has no staging/MERGE step.',
          insight: 'Idempotency in Redshift comes from staging + MERGE (or transactional DELETE/INSERT), not from COPY alone.',
          wrongAssumption: 'That re-running a load is automatically safe.' },
        { prompt: 'How do you make it idempotent?', choices: [
            { text: 'COPY to a staging table, dedup to latest per key, then MERGE into the target', correct: true, why: 'Staging + MERGE converges to the same state every run: matched rows update, unmatched insert — safe to re-run.' },
            { text: 'Add MAXERROR', correct: false, why: 'MAXERROR tolerates bad rows; it does not prevent duplicates.' },
            { text: 'Truncate and fully reload every time', correct: false, why: 'Works but is wasteful and disruptive for incremental loads.' } ],
          evidence: 'After switching to staging + MERGE, re-running the job leaves the row count unchanged.',
          insight: 'Design loads so re-running is a no-op; that is what idempotency means.',
          wrongAssumption: 'That you can bolt on idempotency with error tolerance.' },
      ],
      rootCause: 'The pipeline appended directly to the target, so a re-run after partial failure inserted the same rows again.',
      resolution: 'Load to a staging table, dedup to the latest row per key, and MERGE into the target (or DELETE-then-INSERT in a transaction) so re-runs converge.',
      prevention: 'Make every load idempotent by design (staging + MERGE), key the merge on the business key, and guard with reconciliation.',
      interviewAnswer: 'A re-run duplicating rows means the load is not idempotent — it appends straight to the target. I load to a staging table, dedup to the latest row per key, and MERGE into the target, so re-running after a failure converges to the same state instead of adding rows again.' },
    {
      id: 'rs-de-staging-merge', area: 'rs-de', category: 'Modeling', difficulty: 'intermediate',
      title: 'Applying CDC upserts without row-by-row updates',
      symptom: 'A change feed drives thousands of individual UPDATE/INSERT statements, and the apply step is painfully slow.',
      steps: [
        { prompt: 'Why is row-by-row apply slow in Redshift?', choices: [
            { text: 'Redshift is set-based/MPP and columnar — single-row DML and frequent commits are inefficient', correct: true, why: 'Redshift excels at bulk, set-based operations; thousands of tiny statements cause commit contention and poor throughput.' },
            { text: 'Redshift cannot do UPDATE', correct: false, why: 'It can; the problem is granularity and commit frequency.' },
            { text: 'The table lacks an index', correct: false, why: 'Redshift has no user indexes; that is not the cause.' } ],
          evidence: 'STL_COMMIT_STATS shows heavy commit queuing from the many small transactions.',
          insight: 'Batch set-based MERGE beats row-by-row DML on an MPP columnar engine.',
          wrongAssumption: 'That OLTP-style per-row upserts translate well to Redshift.' },
        { prompt: 'Better pattern?', choices: [
            { text: 'Land the whole batch in staging, dedup to latest per key, then one set-based MERGE', correct: true, why: 'A single MERGE applies all changes at once as a set operation — far fewer commits, far more throughput.' },
            { text: 'Wrap each UPDATE in its own transaction', correct: false, why: 'More commits, worse contention.' },
            { text: 'Disable ANALYZE', correct: false, why: 'Unrelated and harmful.' } ],
          evidence: 'Switching to one MERGE per batch collapses runtime and commit waits.',
          insight: 'One big set operation ≫ thousands of small ones in Redshift.',
          wrongAssumption: 'That more, smaller transactions are safer or faster.' },
      ],
      rootCause: 'The apply step used thousands of single-row statements, causing commit contention and poor MPP throughput.',
      resolution: 'Batch the change feed into a staging table, dedup to the latest per key, and apply one set-based MERGE per batch.',
      prevention: 'Always apply CDC/upserts set-based (staging + MERGE); reserve streaming ingestion for true low-latency needs.',
      interviewAnswer: 'Row-by-row upserts are slow because Redshift is a set-based MPP columnar engine and tiny commits contend. I land the batch in staging, dedup to the latest per key, and run a single set-based MERGE — one big operation instead of thousands of small ones.' },
    {
      id: 'rs-de-federated-lookup', area: 'rs-de', category: 'Integration', difficulty: 'intermediate',
      title: 'Enriching a load from a live operational table',
      symptom: 'A pipeline needs a few current reference values from an operational Postgres DB during each run, and the team is tempted to replicate the whole DB.',
      steps: [
        { prompt: 'Lightest correct approach for a small, fresh lookup?', choices: [
            { text: 'Federated query to the RDS/Aurora PostgreSQL DB with predicate pushdown', correct: true, why: 'Federated query reads the live rows directly and pushes the filter down, so only the needed rows move — no ETL, always current.' },
            { text: 'Replicate the entire operational DB nightly', correct: false, why: 'Heavy and stale for a handful of reference rows.' },
            { text: 'Hard-code the values', correct: false, why: 'Breaks the moment the reference data changes.' } ],
          evidence: 'The lookup is small, needs to be current, and is read occasionally — ideal for pushdown.',
          insight: 'Federated query blends live operational data without building a pipeline.',
          wrongAssumption: 'That any cross-system need requires full replication.' },
      ],
      rootCause: 'The need was a small, always-current lookup, which does not justify replicating an entire operational database.',
      resolution: 'Use a federated query to read the live reference rows with predicate pushdown, joining them into the load.',
      prevention: 'Match the tool to the shape: federated for small live lookups, COPY/Zero-ETL for bulk/continuous sync.',
      interviewAnswer: 'A small, always-current lookup is the federated-query case: read the live rows from RDS/Aurora with predicate pushdown and join them in — no pipeline, no staleness. Replicating the whole OLTP DB for a few reference rows is overkill.' },
    {
      id: 'rs-de-streaming-ingest', area: 'rs-de', category: 'Ingestion', difficulty: 'advanced',
      title: 'Batch COPY cadence misses a seconds-fresh SLA',
      symptom: 'Events come through Kinesis and the business now needs dashboards fresh within seconds, but the pipeline COPYs from S3 every few minutes.',
      steps: [
        { prompt: 'Why can the current design not meet seconds-freshness?', choices: [
            { text: 'Batch COPY has inherent latency: events must land in S3 and wait for the next COPY cycle', correct: true, why: 'The S3-staging + periodic-COPY pattern is minutes-latent by construction; it cannot deliver seconds-fresh data.' },
            { text: 'COPY is broken', correct: false, why: 'COPY is fine for batch; it is simply the wrong latency tool here.' },
            { text: 'The cluster is too small', correct: false, why: 'Latency comes from the cadence, not compute.' } ],
          evidence: 'The freshness gap matches the COPY interval, not query time.',
          insight: 'Freshness SLA drives ingestion choice: batch for minutes+, streaming for seconds.',
          wrongAssumption: 'That tuning batch COPY can reach seconds-level freshness.' },
        { prompt: 'Right change?', choices: [
            { text: 'Use Redshift streaming ingestion: a materialized view directly over the Kinesis/MSK stream', correct: true, why: 'Streaming ingestion pulls from the stream into an MV with second-scale latency, no S3 staging.' },
            { text: 'Shorten the COPY interval to 10 seconds', correct: false, why: 'Tiny frequent COPYs add overhead/commit pressure and still lag.' },
            { text: 'Row-by-row INSERT from a consumer', correct: false, why: 'Commit contention and poor throughput.' } ],
          evidence: 'After moving to streaming ingestion, freshness drops to seconds.',
          insight: 'Stream-to-MV ingestion is the native low-latency path.',
          wrongAssumption: 'That micro-batching is equivalent to streaming.' },
      ],
      rootCause: 'The pipeline used S3 staging with periodic COPY, which is minutes-latent and cannot meet a seconds-fresh SLA.',
      resolution: 'Adopt Redshift streaming ingestion — a materialized view over the Kinesis/MSK stream — for second-scale freshness without S3 staging.',
      prevention: 'Pick ingestion by SLA: streaming for seconds, batch COPY for minutes+/large backfills; do not try to micro-batch your way to streaming latency.',
      interviewAnswer: 'A seconds SLA cannot be met by S3-staged periodic COPY — that is minutes-latent by design. I switch to streaming ingestion with a materialized view over the Kinesis stream for second-scale freshness, rather than shrinking the COPY interval or inserting row-by-row.' },
    {
      id: 'rs-de-spectrum-elt', area: 'rs-de', category: 'Architecture', difficulty: 'advanced',
      title: 'Transforming only a slice of a huge S3 dataset',
      symptom: 'A transform needs one month out of years of raw Parquet in S3, and the current job COPYs everything in first, then filters.',
      steps: [
        { prompt: 'Why is COPY-everything-then-filter wasteful?', choices: [
            { text: 'It loads years of data into the warehouse just to use one month', correct: true, why: 'You pay to move and store data you immediately discard; the filter should happen before/at the scan.' },
            { text: 'COPY cannot filter', correct: false, why: 'The issue is loading far more than needed, not COPY mechanics.' },
            { text: 'Parquet is unsupported', correct: false, why: 'Parquet is fully supported.' } ],
          evidence: 'The job loads the full dataset, then WHERE-filters to one partition.',
          insight: 'Push the filter to the source: read only the partitions you need.',
          wrongAssumption: 'That everything must be loaded before it can be transformed.' },
        { prompt: 'Better pattern?', choices: [
            { text: 'Query the needed partitions in place via Spectrum, then INSERT the transformed slice', correct: true, why: 'Spectrum reads only the relevant partitions (partition pruning), so you transform just the month you need and load only the result.' },
            { text: 'COPY everything to a bigger cluster', correct: false, why: 'Still loads data you discard.' },
            { text: 'UNLOAD then re-COPY', correct: false, why: 'Extra hops with no benefit.' } ],
          evidence: 'Using Spectrum with a partitioned predicate scans one month, not years.',
          insight: 'Spectrum lets you filter at the lake and only load the transformed slice.',
          wrongAssumption: 'That loading is a prerequisite to filtering.' },
      ],
      rootCause: 'The job loaded the entire S3 dataset before filtering to a single month, paying to move and store data it discarded.',
      resolution: 'Use Spectrum to read only the needed partitions in place (partition pruning), transform, and INSERT just the resulting slice into Redshift.',
      prevention: 'Filter at the source: partition the lake, read selectively via Spectrum, and load only what you keep.',
      interviewAnswer: 'Loading years of data to use one month is backwards. I read just the needed partitions in place via Spectrum — partition pruning scans one month, not years — transform, and load only the resulting slice. The filter belongs at the lake, not after a full COPY.' },
  ]);

  /* ── sql: SQL scenarios (more; 3 with runnable playground) ─ */
  SE.register('rs-sql', [
    {
      id: 'rs-sql-scd2', area: 'rs-sql', category: 'SCD2', difficulty: 'advanced',
      title: 'Build an SCD Type 2 dimension',
      scenario: 'Version a dimension so each change keeps history with valid_from / valid_to and a current flag — correctly and idempotently.',
      steps: [
        { q: 'Why can’t you do SCD2 correctly in a single MERGE?', a: 'SCD2 needs two things for a changed key: close the current row (set valid_to, is_current = false) AND insert a new version. A single MERGE updates OR inserts per matched key, not both for the same key, so you split it into an expire step and an insert step.' },
        { q: 'Write the expire-then-insert apply (idiomatic Redshift).',
          sql: "-- 1) expire the current row where the tracked columns changed\nUPDATE dim_customer t\nSET    valid_to = s.change_ts, is_current = FALSE\nFROM   stg_latest s          -- staging deduped to latest per key\nWHERE  t.customer_id = s.customer_id\n  AND  t.is_current\n  AND  t.row_hash <> s.row_hash;\n\n-- 2) insert the new version for new or changed keys\nINSERT INTO dim_customer (customer_id, tier, valid_from, valid_to, is_current, row_hash)\nSELECT s.customer_id, s.tier, s.change_ts, NULL, TRUE, s.row_hash\nFROM   stg_latest s\nLEFT   JOIN dim_customer t\n       ON t.customer_id = s.customer_id AND t.is_current\nWHERE  t.customer_id IS NULL OR t.row_hash <> s.row_hash;",
          a: 'A row_hash over the tracked columns skips no-op changes. Dedup staging to the latest row per key first, or the apply is non-deterministic. The classic bug is ending with two is_current = TRUE rows per key — assert exactly one as a data-quality test.' },
      ] },
    {
      id: 'rs-sql-dedup-run', area: 'rs-sql', category: 'Deduplication', difficulty: 'intermediate',
      title: 'Keep the latest row per key (runnable)',
      scenario: 'A staging table has duplicate rows per user_id from an at-least-once source. Keep only the latest by updated_at. Try it live, then see the idiomatic Redshift form.',
      steps: [
        { q: 'Write a query that returns one row per user_id — the latest by updated_at.',
          run: {
            setup:
              "CREATE TABLE stg_users (user_id INTEGER, email TEXT, updated_at TEXT);\n" +
              "INSERT INTO stg_users VALUES\n" +
              " (1,'a@x.com','2026-01-01'),(1,'a2@x.com','2026-03-01'),\n" +
              " (2,'b@x.com','2026-02-01'),\n" +
              " (3,'c@x.com','2026-01-15'),(3,'c2@x.com','2026-02-20'),(3,'c3@x.com','2026-04-02');",
            task: 'Return one row per user_id — the one with the latest updated_at. Columns: user_id, email, updated_at.',
            starter:
              "SELECT user_id, email, updated_at\nFROM (\n  SELECT *,\n    ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY updated_at DESC) AS rn\n  FROM stg_users\n)\n-- keep only the latest\n;",
            solution:
              "SELECT user_id, email, updated_at FROM (\n  SELECT *, ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY updated_at DESC) AS rn\n  FROM stg_users\n) WHERE rn = 1;",
            note: 'This engine is SQLite, which has no QUALIFY — so you wrap ROW_NUMBER() in a subquery and filter rn = 1. Redshift supports QUALIFY (since 2023), which is exactly what the subquery compiles to.',
            hint: 'The inner query already numbers rows newest-first per user_id. Filter the outer query to rn = 1.',
          },
          sql: "SELECT *\nFROM stg_users\nQUALIFY ROW_NUMBER() OVER (PARTITION BY user_id\n                          ORDER BY updated_at DESC) = 1;",
          a: 'In Redshift you write this with QUALIFY (GA 2023) — no subquery needed. The subquery + WHERE rn = 1 form you ran here is the portable equivalent and was required on pre-2023 clusters.' },
      ] },
    {
      id: 'rs-sql-running-total', area: 'rs-sql', category: 'Windowing', difficulty: 'intermediate',
      title: 'Running total per account (runnable)',
      scenario: 'Compute a running total of amount per account ordered by date. Run it live, then confirm the Redshift form.',
      steps: [
        { q: 'Return account_id, txn_date and a running total of amount per account, ordered by date.',
          run: {
            setup:
              "CREATE TABLE txns (account_id INTEGER, txn_date TEXT, amount REAL);\n" +
              "INSERT INTO txns VALUES\n" +
              " (1,'2026-01-01',100),(1,'2026-01-05',50),(1,'2026-01-09',25),\n" +
              " (2,'2026-01-02',200),(2,'2026-01-06',40);",
            task: 'Return account_id, txn_date, and running_total (cumulative sum of amount per account ordered by txn_date). Row order matters: account_id, then txn_date.',
            ordered: true,
            starter:
              "SELECT account_id, txn_date,\n  SUM(amount) OVER (PARTITION BY account_id ORDER BY txn_date) AS running_total\nFROM txns\n-- order the output deterministically\n;",
            solution:
              "SELECT account_id, txn_date,\n  SUM(amount) OVER (PARTITION BY account_id ORDER BY txn_date) AS running_total\nFROM txns\nORDER BY account_id, txn_date;",
            note: 'Window functions (SUM() OVER (...)) work the same in SQLite and Redshift. The default frame with ORDER BY is a running (cumulative) sum.',
            hint: 'PARTITION BY account_id, ORDER BY txn_date inside the window, and an outer ORDER BY for deterministic output.',
          },
          sql: "SELECT account_id, txn_date,\n  SUM(amount) OVER (PARTITION BY account_id ORDER BY txn_date\n                   ROWS UNBOUNDED PRECEDING) AS running_total\nFROM txns\nORDER BY account_id, txn_date;",
          a: 'Redshift runs the identical window function. Spelling the frame as ROWS UNBOUNDED PRECEDING is explicit about the running-sum behavior; the default range frame with ORDER BY is cumulative too.' },
      ] },
    {
      id: 'rs-sql-gaps', area: 'rs-sql', category: 'Windowing', difficulty: 'advanced',
      title: 'Find gaps between events per user (runnable)',
      scenario: 'For each user, find the number of days between consecutive events using LAG(). Run it live, then see the Redshift form.',
      steps: [
        { q: 'Return user_id, event_date, and days_since_prev (days since that user’s previous event; NULL for the first).',
          run: {
            setup:
              "CREATE TABLE events (user_id INTEGER, event_date TEXT);\n" +
              "INSERT INTO events VALUES\n" +
              " (1,'2026-01-01'),(1,'2026-01-04'),(1,'2026-01-10'),\n" +
              " (2,'2026-02-01'),(2,'2026-02-02');",
            task: 'Return user_id, event_date, and days_since_prev = julianday(event_date) - julianday(previous event_date) per user, NULL for the first event. Order by user_id, event_date.',
            ordered: true,
            starter:
              "SELECT user_id, event_date,\n  julianday(event_date) - julianday(\n    LAG(event_date) OVER (PARTITION BY user_id ORDER BY event_date)\n  ) AS days_since_prev\nFROM events\n-- order the output\n;",
            solution:
              "SELECT user_id, event_date,\n  julianday(event_date) - julianday(\n    LAG(event_date) OVER (PARTITION BY user_id ORDER BY event_date)\n  ) AS days_since_prev\nFROM events\nORDER BY user_id, event_date;",
            note: 'SQLite has no DATEDIFF, so this uses julianday() to get day differences. The LAG() window logic is identical to Redshift.',
            hint: 'LAG(event_date) OVER (PARTITION BY user_id ORDER BY event_date) gives the previous event; subtract to get the gap.',
          },
          sql: "SELECT user_id, event_date,\n  DATEDIFF(day,\n    LAG(event_date) OVER (PARTITION BY user_id ORDER BY event_date),\n    event_date) AS days_since_prev\nFROM events\nORDER BY user_id, event_date;",
          a: 'Redshift uses DATEDIFF(day, prev, current) with LAG() for the previous row — the window logic is identical; only the date-difference function differs from SQLite’s julianday().' },
      ] },
    {
      id: 'rs-sql-upsert', area: 'rs-sql', category: 'Upsert', difficulty: 'intermediate',
      title: 'Idempotent upsert into a clean table',
      scenario: 'Apply deduped staging rows into a clean table so re-running is safe (no duplicates).',
      steps: [
        { q: 'Write the idiomatic Redshift upsert.',
          sql: "MERGE INTO users_clean AS t\nUSING stg_latest AS s         -- staging, deduped to latest per user_id\n  ON t.user_id = s.user_id\nWHEN MATCHED THEN\n  UPDATE SET email = s.email, updated_at = s.updated_at\nWHEN NOT MATCHED THEN\n  INSERT (user_id, email, updated_at)\n  VALUES (s.user_id, s.email, s.updated_at);",
          a: 'Native MERGE (GA 2023) is the idiomatic, idempotent upsert: matched keys update, unmatched insert, same result on every re-run. Dedup staging to one row per key first, or the match is non-deterministic.' },
        { q: 'What is the pre-MERGE equivalent that still works everywhere?',
          sql: "BEGIN;\nDELETE FROM users_clean\nUSING stg_latest s\nWHERE  users_clean.user_id = s.user_id;\n\nINSERT INTO users_clean (user_id, email, updated_at)\nSELECT user_id, email, updated_at FROM stg_latest;\nCOMMIT;",
          a: 'The transactional DELETE-then-INSERT converges to the same state as MERGE and runs on pre-2023 clusters. Keep it in one transaction so readers never see a half-applied state.' },
      ] },
  ]);

  /* ── sql: SQL scenarios (even more; 4 additional runnable playgrounds) ─
     Brings the number of rs-sql scenarios carrying a runnable step.run to
     seven. Each runnable spec executes in the sql.js/SQLite engine (no
     QUALIFY/MERGE/DATEDIFF in the runnable form — subquery+ROW_NUMBER,
     julianday, DELETE+INSERT), then reveals the idiomatic Redshift form. */
  SE.register('rs-sql', [
    {
      id: 'rs-sql-topn-run', area: 'rs-sql', category: 'Top-N', difficulty: 'intermediate',
      title: 'Top 3 titles per country (runnable)',
      scenario: 'Rank titles within each country and keep the top 3 by total minutes watched. Run it live, then see the idiomatic Redshift QUALIFY form.',
      steps: [
        { q: 'Return the top 3 titles per country by total minutes.',
          run: {
            setup:
              "CREATE TABLE watch_events (country TEXT, title_id INTEGER, minutes INTEGER);\n" +
              "INSERT INTO watch_events VALUES\n" +
              " ('US',10,500),('US',10,300),('US',11,600),('US',12,250),('US',13,900),('US',14,120),\n" +
              " ('GB',10,200),('GB',20,800),('GB',21,450),('GB',22,150);",
            task: 'For each country return the top 3 title_id by total minutes. Columns: country, title_id, total_minutes. Order by country, then total_minutes DESC, then title_id.',
            ordered: true,
            starter:
              "WITH agg AS (\n" +
              "  SELECT country, title_id, SUM(minutes) AS total_minutes\n" +
              "  FROM watch_events\n" +
              "  GROUP BY country, title_id\n" +
              ")\n" +
              "SELECT country, title_id, total_minutes\nFROM (\n" +
              "  SELECT country, title_id, total_minutes,\n" +
              "    ROW_NUMBER() OVER (PARTITION BY country ORDER BY total_minutes DESC, title_id) AS rn\n" +
              "  FROM agg\n" +
              ")\n-- keep the top 3 per country\n;",
            solution:
              "WITH agg AS (\n" +
              "  SELECT country, title_id, SUM(minutes) AS total_minutes\n" +
              "  FROM watch_events\n" +
              "  GROUP BY country, title_id\n" +
              ")\n" +
              "SELECT country, title_id, total_minutes FROM (\n" +
              "  SELECT country, title_id, total_minutes,\n" +
              "    ROW_NUMBER() OVER (PARTITION BY country ORDER BY total_minutes DESC, title_id) AS rn\n" +
              "  FROM agg\n" +
              ") WHERE rn <= 3\n" +
              "ORDER BY country, total_minutes DESC, title_id;",
            note: 'This engine is SQLite, which has no QUALIFY — so you aggregate first, number rows per country newest-first, then filter rn <= 3. Redshift supports QUALIFY (since 2023), which compiles to exactly this.',
            hint: 'Aggregate to (country, title_id, total_minutes) first, then ROW_NUMBER() OVER (PARTITION BY country ORDER BY total_minutes DESC) and keep rn <= 3.',
          },
          sql: "SELECT country, title_id, SUM(minutes) AS total_minutes\nFROM watch_events\nGROUP BY country, title_id\nQUALIFY RANK() OVER (PARTITION BY country\n                    ORDER BY SUM(minutes) DESC) <= 3\nORDER BY country, total_minutes DESC, title_id;",
          a: 'In Redshift you keep the top-N in one statement with QUALIFY (GA 2023) — no outer subquery. Use RANK() if ties should share a rank (may return >3 rows on ties) or ROW_NUMBER() for exactly 3. The subquery + WHERE rn <= 3 form you ran here is the portable equivalent.' },
      ] },
    {
      id: 'rs-sql-upsert-run', area: 'rs-sql', category: 'Upsert', difficulty: 'intermediate',
      title: 'Idempotent upsert into a clean table (runnable)',
      scenario: 'Apply deduped staging rows into a clean table so re-running is safe (no duplicates). Run the portable DELETE+INSERT form live, then see the native Redshift MERGE.',
      steps: [
        { q: 'Upsert stg_latest into users_clean, then return the final table state.',
          run: {
            setup:
              "CREATE TABLE users_clean (user_id INTEGER, email TEXT, updated_at TEXT);\n" +
              "INSERT INTO users_clean VALUES\n" +
              " (1,'old1@x.com','2026-01-01'),(2,'keep2@x.com','2026-01-02');\n" +
              "CREATE TABLE stg_latest (user_id INTEGER, email TEXT, updated_at TEXT);\n" +
              "INSERT INTO stg_latest VALUES\n" +
              " (1,'new1@x.com','2026-03-01'),(3,'new3@x.com','2026-02-15');",
            task: 'Upsert stg_latest into users_clean (update matched user_ids, insert new ones), then SELECT the final users_clean as user_id, email, updated_at ordered by user_id. User 1 should be updated, user 2 unchanged, user 3 inserted.',
            ordered: true,
            starter:
              "-- Portable upsert: delete the keys we're about to (re)insert, then insert\n" +
              "DELETE FROM users_clean\nWHERE user_id IN (SELECT user_id FROM stg_latest);\n\n" +
              "INSERT INTO users_clean (user_id, email, updated_at)\nSELECT user_id, email, updated_at FROM stg_latest;\n\n" +
              "-- show the final state\nSELECT user_id, email, updated_at FROM users_clean ORDER BY user_id;",
            solution:
              "DELETE FROM users_clean\nWHERE user_id IN (SELECT user_id FROM stg_latest);\n" +
              "INSERT INTO users_clean (user_id, email, updated_at)\nSELECT user_id, email, updated_at FROM stg_latest;\n" +
              "SELECT user_id, email, updated_at FROM users_clean ORDER BY user_id;",
            note: 'This engine is SQLite — the portable DELETE-then-INSERT is the pre-MERGE Redshift pattern (wrap it in a transaction in production). Re-running it is idempotent: the DELETE clears the keys before re-inserting, so the row count never grows.',
            hint: 'DELETE the user_ids present in stg_latest, INSERT all of stg_latest, then SELECT the table ordered by user_id. The final SELECT is what gets checked.',
          },
          sql: "MERGE INTO users_clean AS t\nUSING stg_latest AS s        -- staging, deduped to latest per user_id\n  ON t.user_id = s.user_id\nWHEN MATCHED THEN\n  UPDATE SET email = s.email, updated_at = s.updated_at\nWHEN NOT MATCHED THEN\n  INSERT (user_id, email, updated_at)\n  VALUES (s.user_id, s.email, s.updated_at);",
          a: 'Native MERGE (GA 2023) is the idiomatic, idempotent upsert: matched keys update, unmatched insert, same result on every re-run. The transactional DELETE-then-INSERT you ran here converges to the same state and runs on pre-2023 clusters. Dedup staging to one row per key first, or the match is non-deterministic.' },
      ] },
    {
      id: 'rs-sql-sessionize-run', area: 'rs-sql', category: 'Sessionization', difficulty: 'advanced',
      title: 'Sessionize events by inactivity gap (runnable)',
      scenario: 'Group each user\'s events into sessions, starting a new session after >30 minutes of inactivity. Run the live SQLite form, then see the Redshift DATEDIFF form.',
      steps: [
        { q: 'Assign a per-user session sequence number, new session when the gap exceeds 30 minutes.',
          run: {
            setup:
              "CREATE TABLE events (user_id INTEGER, event_ts TEXT);\n" +
              "INSERT INTO events VALUES\n" +
              " (1,'2026-01-01 10:00:00'),(1,'2026-01-01 10:10:00'),\n" +
              " (1,'2026-01-01 10:50:00'),(1,'2026-01-01 11:00:00'),\n" +
              " (2,'2026-01-01 09:00:00'),(2,'2026-01-01 09:05:00');",
            task: 'Return user_id, event_ts, and session_seq — a 1-based session number per user that increments whenever the gap from the previous event exceeds 30 minutes (the first event starts session 1). Order by user_id, event_ts.',
            ordered: true,
            starter:
              "SELECT user_id, event_ts,\n" +
              "  SUM(is_new) OVER (PARTITION BY user_id ORDER BY event_ts\n" +
              "                    ROWS UNBOUNDED PRECEDING) AS session_seq\n" +
              "FROM (\n" +
              "  SELECT user_id, event_ts,\n" +
              "    CASE WHEN (julianday(event_ts) - julianday(\n" +
              "           LAG(event_ts) OVER (PARTITION BY user_id ORDER BY event_ts))) * 24 * 60 > 30\n" +
              "         OR LAG(event_ts) OVER (PARTITION BY user_id ORDER BY event_ts) IS NULL\n" +
              "      THEN 1 ELSE 0 END AS is_new\n" +
              "  FROM events\n" +
              ")\n-- order the output\n;",
            solution:
              "SELECT user_id, event_ts,\n" +
              "  SUM(is_new) OVER (PARTITION BY user_id ORDER BY event_ts ROWS UNBOUNDED PRECEDING) AS session_seq\n" +
              "FROM (\n" +
              "  SELECT user_id, event_ts,\n" +
              "    CASE WHEN (julianday(event_ts) - julianday(\n" +
              "           LAG(event_ts) OVER (PARTITION BY user_id ORDER BY event_ts))) * 24 * 60 > 30\n" +
              "         OR LAG(event_ts) OVER (PARTITION BY user_id ORDER BY event_ts) IS NULL\n" +
              "      THEN 1 ELSE 0 END AS is_new\n" +
              "  FROM events\n" +
              ")\nORDER BY user_id, event_ts;",
            note: 'SQLite has no DATEDIFF, so this computes the gap with julianday()*24*60 (minutes). The pattern — flag a new session, then a running SUM of that flag — is identical in Redshift; only the date-diff function changes.',
            hint: 'Inner query: flag is_new = 1 when the LAG gap > 30 min or there is no previous row. Outer query: a running SUM of is_new per user is the session number.',
          },
          sql: "SELECT user_id, event_ts,\n" +
            "  SUM(CASE WHEN DATEDIFF(minute,\n" +
            "        LAG(event_ts) OVER (PARTITION BY user_id ORDER BY event_ts), event_ts) > 30\n" +
            "       OR LAG(event_ts) OVER (PARTITION BY user_id ORDER BY event_ts) IS NULL\n" +
            "      THEN 1 ELSE 0 END)\n" +
            "    OVER (PARTITION BY user_id ORDER BY event_ts ROWS UNBOUNDED PRECEDING) AS session_seq\n" +
            "FROM events\nORDER BY user_id, event_ts;",
          a: 'Redshift uses DATEDIFF(minute, prev, current) for the gap; the two-step idea — LAG to measure inactivity, flag a new session, then a running SUM of the flag — is identical. This is the standard sessionization pattern.' },
      ] },
    {
      id: 'rs-sql-islands-run', area: 'rs-sql', category: 'Gaps & Islands', difficulty: 'advanced',
      title: 'Consecutive-day streaks per user (runnable)',
      scenario: 'Collapse consecutive active days into streaks (islands) using the date-minus-row-number trick. Run it live, then see the Redshift form.',
      steps: [
        { q: 'For each user, return each streak of consecutive active days: start, end and length.',
          run: {
            setup:
              "CREATE TABLE activity (user_id INTEGER, activity_date TEXT);\n" +
              "INSERT INTO activity VALUES\n" +
              " (1,'2026-01-01'),(1,'2026-01-02'),(1,'2026-01-03'),\n" +
              " (1,'2026-01-05'),(1,'2026-01-06'),\n" +
              " (2,'2026-02-10'),(2,'2026-02-12'),(2,'2026-02-13');",
            task: 'Return one row per streak of consecutive calendar days per user: user_id, streak_start (MIN date), streak_end (MAX date), streak_len (count of days). Order by user_id, streak_start.',
            ordered: true,
            starter:
              "SELECT user_id,\n" +
              "  MIN(activity_date) AS streak_start,\n" +
              "  MAX(activity_date) AS streak_end,\n" +
              "  COUNT(*) AS streak_len\n" +
              "FROM (\n" +
              "  SELECT user_id, activity_date,\n" +
              "    julianday(activity_date)\n" +
              "      - ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY activity_date) AS grp\n" +
              "  FROM activity\n" +
              ")\n-- group each streak and order the output\n;",
            solution:
              "SELECT user_id,\n" +
              "  MIN(activity_date) AS streak_start,\n" +
              "  MAX(activity_date) AS streak_end,\n" +
              "  COUNT(*) AS streak_len\n" +
              "FROM (\n" +
              "  SELECT user_id, activity_date,\n" +
              "    julianday(activity_date)\n" +
              "      - ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY activity_date) AS grp\n" +
              "  FROM activity\n" +
              ")\nGROUP BY user_id, grp\nORDER BY user_id, streak_start;",
            note: 'The gaps-and-islands trick: for consecutive dates, (date − row_number) is constant, so it becomes the streak key. SQLite needs julianday() to subtract an integer from a date; Redshift subtracts the integer from a DATE directly.',
            hint: 'Inner query: grp = julianday(activity_date) − ROW_NUMBER() per user. Consecutive days share the same grp. Then GROUP BY user_id, grp.',
          },
          sql: "SELECT user_id,\n" +
            "  MIN(activity_date) AS streak_start,\n" +
            "  MAX(activity_date) AS streak_end,\n" +
            "  COUNT(*) AS streak_len\n" +
            "FROM (\n" +
            "  SELECT user_id, activity_date,\n" +
            "    activity_date - ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY activity_date) AS grp\n" +
            "  FROM activity\n" +
            ")\nGROUP BY user_id, grp\nORDER BY user_id, streak_start;",
          a: 'In Redshift, DATE − INTEGER returns a DATE, so activity_date − ROW_NUMBER() is the island key directly (no julianday). Consecutive days collapse into one group; GROUP BY the key to get each streak\'s start, end and length.' },
      ] },
  ]);

  /* ── traps: Interview traps (more) ──────────────────────── */
  (function () {
    const mk = (id, category, difficulty, title, myth, whyWrong, correct, interviewSafe) =>
      ({ id, area: 'rs-traps', category, difficulty, title, myth, whyWrong, correct, interviewSafe });
    SE.register('rs-traps', [
      mk('rs-tr-copy-anyfile', 'Ingestion', 'intermediate', 'One big file loads as fast as many',
        'A single large COPY file loads just as fast as splitting it up.',
        'It ignores that COPY parallelizes by file across slices, so one file uses one slice.',
        'COPY throughput scales with the number of evenly sized files, ideally a multiple of the total slice count; one file pins the load to a single slice while the rest idle.',
        '"COPY parallelizes by file, so I split inputs into many even files — a multiple of the slice count — so every slice loads in parallel."'),
      mk('rs-tr-spectrum-free', 'Spectrum', 'intermediate', 'Spectrum only reads what you filter',
        'Redshift Spectrum automatically scans only the rows your WHERE clause needs.',
        'It assumes pruning is automatic; Spectrum prunes by partition, not by arbitrary predicate.',
        'Spectrum prunes by partition and columnar format. Unpartitioned data (or a filter not on a partition column) makes it scan everything and bill all bytes — partition the lake and use Parquet.',
        '"Spectrum cost depends on partition pruning — I partition the S3 data by common filters and use Parquet so it scans fewer bytes, not the whole dataset."'),
      mk('rs-tr-merge-scd2', 'Modeling', 'advanced', 'One MERGE does SCD2',
        'A single MERGE statement implements an SCD Type 2 dimension.',
        'It conflates upsert with history-versioning; SCD2 must both close the old row and open a new one for the same key.',
        'SCD2 needs two operations per changed key: expire the current row (valid_to, is_current = false) and insert the new version. A single MERGE updates or inserts per key, not both — so you split it, after deduping to latest per key.',
        '"SCD2 is an expire-then-insert, not a single MERGE — I close the current row and insert the new version, deduping staging to the latest per key first."'),
    ]);
  })();

  /* ── decision reused for Snowflake+DE area already above ── */
})();
