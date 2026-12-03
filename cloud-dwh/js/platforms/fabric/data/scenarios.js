/* ============================================================
   Fabric — scenario banks for the practice/interview labs.
   Registered under distinct fb-* areas (no collision with other
   platforms). Authentic and aligned with Microsoft Learn.
   ============================================================ */
(function () {
  'use strict';
  const viz = (window.CDWH = window.CDWH || {});
  const SE = viz.ScenarioEngine;
  if (!SE) return;

  /* investigation: Troubleshooting */
  SE.register('fb-troubleshooting', [
    {
      id: 'fb-ts-stale-endpoint', area: 'fb-troubleshooting', category: 'Metadata', difficulty: 'intermediate',
      title: 'New Lakehouse tables don\'t show in the SQL endpoint',
      symptom: 'A Spark notebook wrote new Delta tables to a Lakehouse, but they are missing (or stale) when queried from the SQL analytics endpoint and Direct Lake reports.',
      steps: [
        { prompt: 'What is the most likely cause?', choices: [
            { text: 'The SQL endpoint metadata hasn\'t synced the new Delta tables yet', correct: true, why: 'The read-only SQL endpoint maintains its own metadata over the Lakehouse; after Spark writes, there can be a short sync delay (or it needs a refresh) before new tables/columns appear.' },
            { text: 'OneLake lost the data', correct: false, why: 'The Delta files exist in OneLake; this is a metadata-visibility issue, not data loss.' },
            { text: 'You must COPY the data into the endpoint', correct: false, why: 'The endpoint reads Delta in place — there is nothing to copy.' } ],
          evidence: 'The tables are visible in the Lakehouse (Spark) view but not yet in the SQL endpoint object list.',
          insight: 'The SQL analytics endpoint is a read-only projection with its own metadata sync.',
          wrongAssumption: 'That Spark writes are instantly visible to every surface.' },
        { prompt: 'How do you resolve and prevent it?', choices: [
            { text: 'Refresh the SQL endpoint metadata (and only expose Delta tables)', correct: true, why: 'Refreshing the endpoint metadata surfaces the new Delta tables; remember only Delta tables appear (not raw parquet/csv).' },
            { text: 'Recreate the Lakehouse', correct: false, why: 'Destructive and unnecessary.' },
            { text: 'Switch the report to Import', correct: false, why: 'Masks the issue and gives up Direct Lake freshness.' } ],
          evidence: 'After a metadata refresh, the tables appear and Direct Lake reports update.',
          insight: 'Only Delta tables (not loose files) surface in the SQL endpoint.',
          wrongAssumption: 'That CSV/Parquet files appear automatically in the SQL endpoint.' },
      ],
      rootCause: 'The SQL analytics endpoint had not yet synced metadata for the newly written Delta tables, so they were invisible to T-SQL and Direct Lake.',
      resolution: 'Refresh the SQL endpoint metadata; ensure outputs are Delta tables (not raw files), which are what the endpoint exposes.',
      prevention: 'Write Delta tables (not loose files) for anything that must be queryable; account for endpoint metadata sync in orchestration ordering.',
      interviewAnswer: 'The SQL analytics endpoint is a read-only projection over the Lakehouse with its own metadata, and only Delta tables appear in it. New Spark-written tables can lag until the endpoint syncs; I refresh its metadata and make sure outputs are Delta tables — I would not switch to Import and lose Direct Lake freshness.' },
  ]);

  /* investigation: Fabric + Data Eng */
  SE.register('fb-de', [
    {
      id: 'fb-de-dq-fallback', area: 'fb-de', category: 'BI', difficulty: 'advanced',
      title: 'Direct Lake report suddenly slows down',
      symptom: 'A Direct Lake report that was fast starts responding slowly after the underlying table grew substantially.',
      steps: [
        { prompt: 'What likely happened?', choices: [
            { text: 'The model exceeded capacity guardrails and fell back to DirectQuery', correct: true, why: 'Direct Lake guardrails (rows, Parquet files, model size) scale with the SKU; exceeding them triggers DirectQuery fallback, which is slower.' },
            { text: 'OneLake went offline', correct: false, why: 'Nothing indicates an outage; behavior tracks data growth.' },
            { text: 'The semantic model was deleted', correct: false, why: 'The report still works, just slower — consistent with fallback.' } ],
          evidence: 'Capacity metrics show DirectQuery fallback on the model after the row/file counts crossed the SKU guardrail.',
          insight: 'Direct Lake silently falls back to DirectQuery when guardrails are exceeded.',
          wrongAssumption: 'That Direct Lake performance is independent of capacity size.' },
      ],
      rootCause: 'Table growth pushed the model past the Direct Lake guardrails for the current F-SKU, causing DirectQuery fallback and slower queries.',
      resolution: 'Reduce model footprint (V-Order/compaction, partition, trim columns) or move to a larger capacity so the guardrails rise (row, Parquet-file and model-size limits all scale with the SKU).',
      prevention: 'Monitor capacity metrics for fallback, keep files compacted/V-Ordered, and size the SKU to the model.',
      interviewAnswer: 'Direct Lake has per-SKU guardrails; when a growing table exceeds them it falls back to DirectQuery, which is slower. I would confirm fallback in the capacity metrics, then either shrink the model (compaction, V-Order, fewer columns, partitioning) or move to a larger SKU where the guardrails lift.' },
  ]);

  /* chain: Architecture failure */
  SE.register('fb-failure', [
    {
      id: 'fb-fail-throttle', area: 'fb-failure', category: 'Capacity', difficulty: 'advanced',
      title: 'Everything slows when one big job runs',
      intro: 'Trace how a shared capacity can make unrelated workloads slow at the same time.',
      steps: [
        { q: 'Symptom: reports, pipelines, and a Spark job all slow down together. Why?', a: 'All Fabric workloads draw from one shared capacity (CUs). A heavy Spark/ETL job can consume most of the capacity, so unrelated workloads contend for what\'s left.' },
        { q: 'Why doesn\'t Fabric just fail the extra work?', a: 'Fabric smooths usage and can throttle rather than hard-fail; bursting lets short spikes finish faster, but sustained overuse leads to throttling across the capacity.' },
        { q: 'How do you confirm it?', a: 'The Fabric Capacity Metrics app shows CU consumption by item and any throttling/overage, pinpointing the workload consuming the capacity.' },
        { q: 'How do you remediate?', a: 'Scale the capacity up (or to a separate capacity for that workload), schedule the heavy job off-peak, or optimize it; isolate critical BI on its own capacity if needed.' },
        { q: 'How do you prevent recurrence?', a: 'Monitor the Capacity Metrics app, separate noisy workloads onto their own capacities, and right-size the F-SKU to peak concurrent demand.' },
      ] },
  ]);

  /* decision: Performance optimization */
  SE.register('fb-perf-opt', [
    {
      id: 'fb-po-directlake', area: 'fb-perf-opt', category: 'BI', difficulty: 'intermediate',
      title: 'Make a Power BI report fast and fresh', tag: '🔎 Optimize',
      scenario: 'A report on a large OneLake table must be both fast and always current, without a refresh schedule.',
      question: 'Best approach?',
      choices: [
        { text: 'Import mode with hourly refresh', correct: false },
        { text: 'Direct Lake with V-Ordered, compacted Delta', correct: true },
        { text: 'DirectQuery to the source', correct: false } ],
      rationale: {
        fit: 'Direct Lake reads Delta in OneLake directly — import-like speed and DirectQuery-like freshness with no copy. V-Order + compaction keep the Parquet reads fast and inside guardrails.',
        alternatives: [
          { name: 'Import + refresh', why: 'Duplicates data and is only as fresh as the last refresh.' },
          { name: 'DirectQuery', why: 'Always fresh but slower per query than Direct Lake.' } ],
        performance: 'V-Ordered, compacted Delta maximizes Direct Lake speed.',
        cost: 'No refresh compute or duplicate storage.',
        tradeoffs: 'Needs a Fabric capacity; watch guardrails or it falls back to DirectQuery.',
        whenAltApplies: 'Import can still suit tiny, rarely changing models on non-capacity licenses.' },
      interviewAnswer: 'Direct Lake gives fast + fresh with no copy, so I\'d use it, keeping the Delta V-Ordered and compacted to stay within guardrails. Import duplicates and goes stale between refreshes; DirectQuery is fresh but slower.' },
  ]);

  /* decision: Cost */
  SE.register('fb-cost', [
    {
      id: 'fb-co-sku', area: 'fb-cost', category: 'Capacity', difficulty: 'intermediate',
      title: 'Spiky workload on an idle capacity', tag: '💰 Cost decision',
      scenario: 'Heavy processing runs a few hours a day; the capacity sits mostly idle otherwise, and finance wants lower cost.',
      question: 'Best cost lever?',
      choices: [
        { text: 'Keep a large capacity running 24/7', correct: false },
        { text: 'Pause/resume the capacity (and rely on bursting/smoothing) or right-size the F-SKU', correct: true },
        { text: 'Move everything to Import mode', correct: false } ],
      rationale: {
        fit: 'Fabric capacities can be paused when idle and resumed when needed, and bursting/smoothing absorb short spikes — so you size for typical load, not peak, and stop paying while paused.',
        alternatives: [
          { name: '24/7 large capacity', why: 'Pays for peak capacity around the clock.' },
          { name: 'All Import', why: 'Shifts the problem; refreshes still consume capacity and duplicate data.' } ],
        performance: 'Bursting still finishes spikes quickly.',
        cost: 'Pause = no charge while idle; right-sizing avoids overpaying.',
        tradeoffs: 'Paused capacity means content is unavailable; schedule around it.',
        whenAltApplies: 'Steady, high utilization justifies a larger always-on SKU.' },
      interviewAnswer: 'For a spiky, mostly-idle workload I\'d right-size the F-SKU and pause the capacity when idle, letting bursting/smoothing handle short peaks — rather than paying for a large capacity 24/7.' },
  ]);

  /* decision: Feature decisions */
  SE.register('fb-decisions', [
    {
      id: 'fb-dec-wh-vs-lh', area: 'fb-decisions', category: 'Architecture', difficulty: 'intermediate',
      title: 'Team needs T-SQL writes + transactions', tag: '⚖️ Decision',
      scenario: 'A SQL-centric team needs full read/write T-SQL with multi-table transactions over structured data.',
      question: 'Which Fabric item?',
      choices: [
        { text: 'Lakehouse (SQL analytics endpoint)', correct: false },
        { text: 'Warehouse', correct: true },
        { text: 'A Power BI dataset only', correct: false } ],
      rationale: {
        fit: 'The Warehouse offers full T-SQL read/write and multi-table transactions; the Lakehouse SQL endpoint is read-only. Both share OneLake Delta storage.',
        alternatives: [
          { name: 'Lakehouse endpoint', why: 'Read-only — cannot do the required writes/transactions.' },
          { name: 'Power BI dataset', why: 'A model, not a transactional store.' } ],
        performance: 'Both share the same engine/storage; choice is about capability.',
        cost: 'Same capacity model.',
        tradeoffs: 'Use a Lakehouse alongside for Spark/unstructured needs.',
        whenAltApplies: 'Choose the Lakehouse when the team is Spark-first or needs unstructured data.' },
      interviewAnswer: 'Full T-SQL read/write with multi-table transactions means a Warehouse; the Lakehouse SQL endpoint is read-only. They share OneLake storage, so you can still pair a Lakehouse for Spark/unstructured work.' },
  ]);

  /* sql */
  SE.register('fb-sql', [
    {
      id: 'fb-sql-dedup', area: 'fb-sql', category: 'Deduplication', difficulty: 'intermediate',
      title: 'Keep the latest row per key (T-SQL)',
      scenario: 'A staging table in the Warehouse has duplicates per user_id; keep only the latest by updated_at.',
      steps: [
        { q: 'Write T-SQL to keep the latest row per user_id.',
          sql: "SELECT user_id, plan, updated_at\nFROM (\n  SELECT *,\n         ROW_NUMBER() OVER (PARTITION BY user_id\n                            ORDER BY updated_at DESC) AS rn\n  FROM stg_users\n) t\nWHERE rn = 1;",
          a: 'Fabric Warehouse is T-SQL (no QUALIFY), so wrap ROW_NUMBER() in a derived table and filter rn = 1.' },
        { q: 'How do you upsert into the clean table?',
          sql: "WITH stg_latest AS (   -- the deduped staging rows from step 1\n  SELECT user_id, plan, updated_at\n  FROM (\n    SELECT *,\n           ROW_NUMBER() OVER (PARTITION BY user_id\n                              ORDER BY updated_at DESC) AS rn\n    FROM stg_users\n  ) d\n  WHERE rn = 1\n)\nMERGE dbo.users_clean AS tgt\nUSING stg_latest AS src\n  ON tgt.user_id = src.user_id\nWHEN MATCHED AND src.updated_at > tgt.updated_at\n  THEN UPDATE SET tgt.plan = src.plan, tgt.updated_at = src.updated_at\nWHEN NOT MATCHED THEN\n  INSERT (user_id, plan, updated_at)\n  VALUES (src.user_id, src.plan, src.updated_at);",
          a: 'The Warehouse supports T-SQL MERGE, giving an idempotent upsert that converges on every run. Here stg_latest is the deduped staging set (a CTE) so the statement is self-contained.' },
      ] },
  ]);

  /* traps */
  (function () {
    const mk = (id, category, difficulty, title, myth, whyWrong, correct, interviewSafe) =>
      ({ id, area: 'fb-traps', category, difficulty, title, myth, whyWrong, correct, interviewSafe });
    SE.register('fb-traps', [
      mk('fb-tr-copy', 'Architecture', 'beginner', 'Warehouse and Lakehouse keep separate copies',
        'Using both a Warehouse and a Lakehouse means duplicating data.',
        'It assumes each engine has its own store, like older stacks.',
        'Both store Delta in the same OneLake and share the SQL engine — one copy, two development experiences (T-SQL vs Spark).',
        '"They share OneLake storage and the SQL engine — it\'s one copy of Delta, just two front doors (T-SQL vs Spark)."'),
      mk('fb-tr-dl-free', 'BI', 'intermediate', 'Direct Lake works on any license',
        'Direct Lake is just a Power BI setting you can use anywhere.',
        'It ignores that Direct Lake needs a Fabric capacity and has guardrails.',
        'Direct Lake requires a Fabric capacity; guardrails scale with the SKU and queries fall back to DirectQuery if exceeded.',
        '"Direct Lake needs a Fabric capacity, and it falls back to DirectQuery past the SKU guardrails — so capacity sizing matters."'),
      mk('fb-tr-endpoint-write', 'Warehouse', 'beginner', 'You can write via the SQL endpoint',
        'The Lakehouse SQL analytics endpoint supports inserts/updates.',
        'It conflates the read-only endpoint with the Warehouse.',
        'The SQL analytics endpoint is read-only (SELECT/views). For writes and transactions use a Warehouse.',
        '"The Lakehouse SQL endpoint is read-only; for writes and multi-table transactions I use a Warehouse."'),
      mk('fb-tr-mask', 'Security', 'intermediate', 'Masking fully protects sensitive data',
        'Dynamic data masking is enough to secure PII.',
        'Masking only changes how values display in results.',
        'Masking hides values in query results but not stored data, and users with UNMASK see originals — layer it with CLS/RLS.',
        '"Masking changes result display, not storage, and UNMASK reveals originals — so I pair it with column- and row-level security."'),
      mk('fb-tr-shortcut-copy', 'OneLake', 'beginner', 'Shortcuts copy data in',
        'Creating a shortcut imports the external data into OneLake.',
        'A shortcut is a reference, not a copy.',
        'Shortcuts virtualize external data (S3/ADLS/GCS/OneLake) by reference — queried in place, no duplication.',
        '"Shortcuts are pointers — they virtualize external data in place with no copy, so no extra storage or drift."'),
    ]);
  })();

  /* chain: follow-up chains */
  SE.register('fb-chains', [
    {
      id: 'fb-ch-onelake', area: 'fb-chains', category: 'Architecture', difficulty: 'intermediate',
      title: 'OneLake → one copy → Direct Lake',
      intro: 'From storage foundations up to how BI stays fast and fresh.',
      steps: [
        { q: 'What is OneLake?', a: 'A single, tenant-wide logical lake on ADLS Gen2 — one per tenant — where all Fabric items store data as open Delta/Parquet.' },
        { q: 'Why does "one copy" matter?', a: 'Spark, T-SQL, and Power BI all read the same Delta files, so there\'s no copying/ETL between engines and no drift.' },
        { q: 'How does Power BI read it without importing?', a: 'Direct Lake loads Delta columns from OneLake directly into the engine on demand — import speed, DirectQuery freshness, no duplicate copy.' },
        { q: 'What keeps those reads fast?', a: 'V-Order (write-time Parquet optimization) plus file compaction, and staying within the capacity guardrails.' },
        { q: 'What happens if the model exceeds guardrails?', a: 'Direct Lake falls back to DirectQuery (slower). You reduce the model footprint or move to a larger SKU where guardrails lift.' },
      ] },
  ]);

  /* chain: case study */
  SE.register('fb-case', [
    {
      id: 'fb-case-netflix', area: 'fb-case', category: 'Case Study', difficulty: 'advanced',
      title: 'Design Netflix-style analytics on Fabric (illustrative)',
      intro: 'An end-to-end case on Fabric — raw events to governed, fast dashboards. (Illustrative; Netflix is not a Fabric customer.)',
      steps: [
        { q: 'Events stream in and some data lives in S3 already. How do you land it in Fabric?', a: 'Ingest streams/batches with Data Factory pipelines into a Lakehouse (Bronze); for existing S3 data, create a shortcut so it appears in OneLake without copying.' },
        { q: 'How do you organize transformations?', a: 'Medallion: Bronze (raw) → Silver (cleaned/conformed via notebooks or Dataflows Gen2) → Gold (curated star-schema marts) — all Delta in OneLake.' },
        { q: 'Operational CRM is in Azure SQL. How do you include it?', a: 'Mirror it into OneLake (near-real-time Delta via CDC), then join it with warehouse/lake data using cross-database queries.' },
        { q: 'How do dashboards stay fast and fresh?', a: 'Build a semantic model on the Gold layer bound via Direct Lake; keep Delta V-Ordered/compacted and size the capacity so it stays within guardrails.' },
        { q: 'How do you govern and promote it?', a: 'RLS/CLS/masking on sensitive data, Purview for catalog/lineage/labels, workspaces grouped under a domain, and Git + deployment pipelines (Dev→Test→Prod) for ALM.' },
      ] },
  ]);

  /* chain: cert → interview */
  SE.register('fb-cert-interview', [
    {
      id: 'fb-ci-directlake', area: 'fb-cert-interview', category: 'BI', difficulty: 'intermediate',
      title: 'From "Direct Lake" to the interview',
      intro: 'Turn a cert fact into an interview-quality explanation with follow-ups.',
      steps: [
        { q: 'Cert fact: what are Power BI\'s storage modes in Fabric?', a: 'Import, DirectQuery, and Direct Lake.' },
        { q: 'Interview turn: why is Direct Lake special?', a: 'It reads Delta in OneLake directly into the engine — import speed with DirectQuery freshness and no duplicate copy or scheduled refresh.' },
        { q: 'Follow-up: what are its requirements/limits?', a: 'It needs a Fabric capacity; guardrails (rows, files, model size) scale with the SKU, and it falls back to DirectQuery when exceeded. The model must be in the same region as its data.' },
        { q: 'Follow-up: how do you keep it performing?', a: 'V-Order and compact the Delta, trim columns/partition, and right-size the SKU so you stay within guardrails.' },
      ] },
  ]);

  /* tiered: bad→good→senior */
  SE.register('fb-answers', [
    {
      id: 'fb-ans-wh-lh', area: 'fb-answers', category: 'Architecture', difficulty: 'intermediate',
      title: 'Warehouse vs Lakehouse',
      question: 'What\'s the difference between a Fabric Warehouse and a Lakehouse?',
      bad: 'One is for SQL and one is for Spark.',
      good: 'Both store Delta in OneLake and share the SQL engine; the Warehouse is T-SQL read/write with transactions, the Lakehouse is Spark-first with a read-only SQL endpoint.',
      senior: 'They sit on the same OneLake Delta storage and share the SQL engine, so it\'s one copy of data with two experiences. The Warehouse is the T-SQL experience with full read/write and multi-table transactions over structured data; the Lakehouse is Spark/notebook-first, handles structured and unstructured data, and exposes an auto-generated read-only SQL analytics endpoint. I pick based on the team\'s skills and whether I need transactional writes (Warehouse) or Spark/unstructured processing (Lakehouse) — and I often use both together.',
      why: 'The senior answer stresses the shared storage/engine (one copy), names the concrete capability differences (transactions, read-only endpoint, data types), and gives a selection heuristic.',
      sec30: 'Same OneLake Delta storage and SQL engine; Warehouse = T-SQL read/write + transactions, Lakehouse = Spark-first with a read-only SQL endpoint.',
      sec90: 'Both store Delta in OneLake and share the engine — one copy, two front doors. Warehouse: full T-SQL, read/write, multi-table transactions, structured data. Lakehouse: Spark/notebooks, structured + unstructured, read-only SQL analytics endpoint. Choose by team skillset and whether you need transactional writes vs Spark processing; you can use both.',
      min3: 'In Fabric the Warehouse and Lakehouse are two experiences over the same foundation: both persist data as Delta in OneLake and share the same SQL engine, so there is a single copy of data rather than duplicated stores. The Warehouse is the T-SQL experience — full read and write, multi-table ACID transactions, best for structured, SQL-centric teams and classic data-warehouse patterns. The Lakehouse is Spark-first — notebooks, both structured and unstructured data, and an automatically generated SQL analytics endpoint that is read-only. Because they share storage, a common pattern is to engineer data in the Lakehouse with Spark (medallion Bronze/Silver), then serve it through a Warehouse or straight to Direct Lake semantic models. I choose based on team skills and whether transactional writes or Spark/unstructured processing dominates — and frequently combine both.',
    },
  ]);

  /* design: system design */
  SE.register('fb-design', [
    {
      id: 'fb-design-platform', area: 'fb-design', category: 'Platform', difficulty: 'advanced',
      title: 'Design a Fabric analytics platform',
      requirements: 'Streaming + batch sources (some already in S3, an operational Azure SQL DB), near-real-time dashboards, strong governance, and controlled cost.',
      steps: [
        { prompt: 'How do you bring the varied sources into Fabric?', choices: [
            { text: 'Pipelines for ingest, shortcuts for existing S3, mirroring for the operational DB', correct: true, why: 'Pipelines ingest streams/batches; shortcuts expose S3 with no copy; mirroring replicates the operational DB as Delta in near real time.' },
            { text: 'COPY everything into one Warehouse', correct: false, why: 'Duplicates data and ignores Fabric\'s no-copy options (shortcuts/mirroring).' },
            { text: 'Rebuild sources inside Fabric', correct: false, why: 'Unnecessary and costly.' } ],
          insight: 'Match the mechanism to the source: pipelines (ingest), shortcuts (reference), mirroring (replicate).' },
        { prompt: 'How do you structure transformation?', choices: [
            { text: 'Medallion (Bronze→Silver→Gold) as Delta in OneLake', correct: true, why: 'Progressive refinement gives reliable, governed, business-ready Gold marts.' },
            { text: 'One giant table', correct: false, why: 'No separation of raw vs curated; hard to govern.' },
            { text: 'Transform only in Power BI', correct: false, why: 'Pushes heavy transforms into BI; doesn\'t scale.' } ],
          insight: 'Medallion layers raw → cleaned → business-ready.' },
        { prompt: 'How do you serve fast, fresh, governed BI?', choices: [
            { text: 'Direct Lake semantic model on Gold + RLS/CLS + Purview', correct: true, why: 'Direct Lake gives fast+fresh BI; RLS/CLS/masking secure it; Purview governs catalog/lineage/labels.' },
            { text: 'Import mode nightly refresh', correct: false, why: 'Stale between refreshes and duplicates data.' },
            { text: 'Give everyone admin', correct: false, why: 'Violates least privilege.' } ],
          insight: 'Direct Lake + fine-grained security + Purview governance.' },
      ],
      architecture: 'Pipelines ingest → Lakehouse Bronze; shortcuts expose S3; mirroring replicates Azure SQL. Medallion Bronze→Silver→Gold (Delta in OneLake). Gold feeds a Direct Lake semantic model. Workspaces grouped under a domain; RLS/CLS/masking + Purview; Git + deployment pipelines for ALM; right-sized F-SKU with pause/resume.',
      tradeoffs: 'Direct Lake guardrails vs model size; single shared capacity vs isolating noisy workloads; mirroring freshness vs source load.',
      failureModes: 'Direct Lake fallback to DirectQuery, capacity throttling from a heavy job, and SQL endpoint metadata lag — monitor the Capacity Metrics app.',
      cost: 'Right-size the F-SKU, pause when idle, rely on bursting/smoothing, and keep Delta compacted/V-Ordered to stay within guardrails.' },
  ]);

  /* design: security design */
  SE.register('fb-security', [
    {
      id: 'fb-sec-model', area: 'fb-security', category: 'Security', difficulty: 'intermediate',
      title: 'Secure a Fabric warehouse for mixed audiences',
      requirements: 'Analysts (no PII), regional managers (only their region), and external auditors (read two tables). Enforce least privilege.',
      steps: [
        { prompt: 'Regional managers must see only their rows. How?', choices: [
            { text: 'Row-level security (security predicate by region)', correct: true, why: 'RLS filters rows per user identity/role transparently on every query.' },
            { text: 'Separate copies per region', correct: false, why: 'Duplicates data and drifts.' },
            { text: 'Ask them to filter manually', correct: false, why: 'Not enforcement.' } ],
          insight: 'RLS = which rows, enforced automatically.' },
        { prompt: 'Analysts must not see PII columns, but values should still partly show for support staff. How?', choices: [
            { text: 'Column-level security to block PII; dynamic data masking for partial display', correct: true, why: 'CLS blocks columns entirely; masking shows partial values (UNMASK reveals originals) — layer them.' },
            { text: 'Dynamic data masking alone', correct: false, why: 'Masking isn\'t full protection; users could still infer or UNMASK.' },
            { text: 'Drop the PII columns', correct: false, why: 'Other roles need them.' } ],
          insight: 'Combine CLS (hide) + masking (obscure) — masking alone is insufficient.' },
        { prompt: 'External auditors need read access to two tables only. How?', choices: [
            { text: 'Grant least-privilege read on those tables (and govern with Purview)', correct: true, why: 'Scope access to exactly what\'s needed; Purview labels/lineage support audit.' },
            { text: 'Make them workspace Admins', correct: false, why: 'Massively over-privileged.' },
            { text: 'Email CSV extracts', correct: false, why: 'Ungoverned and stale.' } ],
          insight: 'Least-privilege grants + Purview governance for auditability.' },
      ],
      architecture: 'RLS by region, CLS to block PII, dynamic data masking for partial display (UNMASK for support), least-privilege grants for auditors, and Purview for classification/labels/lineage. OneLake security + workspace roles underpin it.',
      tradeoffs: 'Masking convenience vs true protection (pair with CLS/RLS); granularity vs management overhead.',
      failureModes: 'Relying on masking alone, privilege creep, and forgotten PII columns — audit grants and labels regularly.',
      cost: 'Security features add governance effort, not compute cost.' },
  ]);

  /* design: data loading */
  SE.register('fb-loading', [
    {
      id: 'fb-load-strategy', area: 'fb-loading', category: 'Ingestion', difficulty: 'intermediate',
      title: 'Design ingestion for mixed sources',
      requirements: 'Daily batch files, a streaming feed, existing S3 data, and an operational database — minimize copies and keep BI fresh.',
      steps: [
        { prompt: 'Existing data already sits in Amazon S3. Best way to use it?', choices: [
            { text: 'Create a shortcut to S3 (no copy)', correct: true, why: 'Shortcuts virtualize S3 into OneLake without copying — query in place.' },
            { text: 'Nightly copy job from S3', correct: false, why: 'Duplicates storage and adds latency/cost.' },
            { text: 'Export to CSV and re-import', correct: false, why: 'Slow and lossy.' } ],
          insight: 'Use shortcuts for data that already lives elsewhere.' },
        { prompt: 'The operational Azure SQL DB must be analyzable with low latency. How?', choices: [
            { text: 'Mirror it into OneLake (near-real-time Delta)', correct: true, why: 'Mirroring replicates via CDC with no pipelines and no CU cost for sync.' },
            { text: 'Query production directly from BI', correct: false, why: 'Risks the operational system.' },
            { text: 'Nightly full export', correct: false, why: 'Stale and heavy.' } ],
          insight: 'Mirroring gives fresh operational data without ETL.' },
        { prompt: 'Batch + streaming files need transformation into curated tables. How?', choices: [
            { text: 'Pipelines + Dataflows Gen2/notebooks into a medallion Lakehouse', correct: true, why: 'Pipelines orchestrate; dataflows/notebooks transform Bronze→Silver→Gold as Delta.' },
            { text: 'Transform in Power BI only', correct: false, why: 'Doesn\'t scale and recomputes per report.' },
            { text: 'Load raw straight to Gold', correct: false, why: 'Skips cleaning/conforming.' } ],
          insight: 'Pipelines orchestrate; dataflows/notebooks do the medallion transforms.' },
      ],
      architecture: 'Shortcuts for S3, mirroring for the operational DB, pipelines + Dataflows Gen2/notebooks for batch/stream into a medallion Lakehouse (Delta in OneLake), Gold served via Direct Lake.',
      tradeoffs: 'No-copy (shortcut/mirror) vs materialized (COPY-like) performance; dataflow low-code vs notebook flexibility.',
      failureModes: 'Over-copying data, SQL endpoint metadata lag, and mirroring source load — monitor and order orchestration correctly.',
      cost: 'Prefer no-copy options (shortcuts/mirroring) to avoid duplicate storage; mirroring sync doesn\'t consume CUs.' },
  ]);

  /* mock: chain across topics */
  SE.register('fb-mock', [
    {
      id: 'fb-mock-1', area: 'fb-mock', category: 'Mock', difficulty: 'intermediate',
      title: 'Fabric mock interview (rapid round)',
      intro: 'A rapid mixed round across OneLake, storage, BI, and governance. Answer each, then reveal a strong response.',
      steps: [
        { q: 'What is OneLake and why does it matter?', a: 'One tenant-wide logical lake on ADLS Gen2 storing everything as open Delta. It means one copy of data for all engines (Spark, T-SQL, Direct Lake) — no copying or drift.' },
        { q: 'Warehouse vs Lakehouse?', a: 'Same OneLake Delta storage and SQL engine; Warehouse is T-SQL read/write with transactions, Lakehouse is Spark-first with a read-only SQL endpoint.' },
        { q: 'How does Power BI stay fast and fresh?', a: 'Direct Lake reads Delta in OneLake directly — import speed, DirectQuery freshness, no copy — with V-Order keeping reads fast and guardrails tied to the SKU.' },
        { q: 'How do you bring in S3 data and an operational DB?', a: 'Shortcut the S3 data (no copy) and mirror the operational DB into OneLake as near-real-time Delta; then join via cross-database queries.' },
        { q: 'How is compute bought and shared?', a: 'A capacity (F-SKU) measured in CUs, shared by all workloads, with bursting/smoothing and pause/resume to control cost.' },
        { q: 'How do you secure and govern it?', a: 'RLS/CLS/dynamic data masking on the warehouse, Purview for catalog/lineage/sensitivity labels, workspaces under domains, and Git + deployment pipelines for ALM.' },
      ] },
  ]);

  /* ============================================================
     DENSIFICATION — additional Fabric-accurate scenarios.
     Registered against the same fb-* areas (ScenarioEngine
     concatenates), so these append to the banks above.
     ============================================================ */

  /* ---- investigation: Troubleshooting (more) ---- */
  SE.register('fb-troubleshooting', [
    {
      id: 'fb-ts-throttle', area: 'fb-troubleshooting', category: 'Capacity', difficulty: 'advanced',
      title: 'Reports and pipelines slow down mid-afternoon',
      symptom: 'Every workload on a shared capacity — Power BI, a Warehouse load, a Spark job — gets slow at the same time each afternoon, then recovers later.',
      steps: [
        { prompt: 'What is the most likely cause?', choices: [
            { text: 'The capacity is overloaded and Fabric is throttling it', correct: true, why: 'When sustained demand exceeds the F-SKU, Fabric carries the overage forward (smoothing) and, once the debt is large enough, throttles — first delaying interactive requests, then rejecting them.' },
            { text: 'A network outage in the region', correct: false, why: 'An outage would fail requests outright, not slow everything in a daily pattern tied to load.' },
            { text: 'Power BI licensing expired', correct: false, why: 'A licensing lapse blocks access; it does not produce a recurring load-driven slowdown.' } ],
          evidence: 'The Capacity Metrics app shows CU usage above 100% with carryforward/overage accumulating during the slow window.',
          insight: 'Fabric smooths usage over time and throttles sustained overloads rather than hard-failing immediately.',
          wrongAssumption: 'That a spike instantly fails — smoothing hides short bursts and defers the pain.' },
        { prompt: 'How do you confirm which item is responsible?', choices: [
            { text: 'Use the Capacity Metrics app to rank items by CU and find the overage drivers', correct: true, why: 'The app attributes CU consumption per item and per operation and shows throttling/overage, so you can name the heavy job.' },
            { text: 'Guess from the report that feels slowest', correct: false, why: 'The slow report is a victim of contention, not necessarily the cause.' },
            { text: 'Restart the capacity', correct: false, why: 'Does not diagnose anything and interrupts everyone.' } ],
          evidence: 'The app shows a background Spark/warehouse job consuming the bulk of CUs during the window.',
          insight: 'Interactive requests and background operations are smoothed differently; the metrics app separates them.',
          wrongAssumption: 'That the loudest symptom points at the root cause.' },
        { prompt: 'How do you resolve and prevent it?', choices: [
            { text: 'Reschedule/optimize the heavy job, scale the SKU, or isolate it on its own capacity', correct: true, why: 'Move the batch off-peak or optimize it, right-size the F-SKU to peak concurrent demand, or put noisy workloads on a separate capacity so BI is protected.' },
            { text: 'Switch all reports to Import mode', correct: false, why: 'Refreshes still consume CUs and it does not address the overload driver.' },
            { text: 'Delete the Spark job', correct: false, why: 'Destroys needed work rather than scheduling or sizing it.' } ],
          evidence: 'After moving the batch off-peak and right-sizing, CU usage stays under the limit and throttling clears.',
          insight: 'Autoscale/scaling, scheduling, and workload isolation are the levers for capacity contention.',
          wrongAssumption: 'That you must always scale up — often rescheduling or isolating is enough.' },
      ],
      rootCause: 'Sustained demand exceeded the capacity; Fabric smoothed then throttled, so all shared workloads slowed together during the overload window.',
      resolution: 'Identify the CU driver in the Capacity Metrics app, then reschedule/optimize it, scale the F-SKU, or isolate it on a separate capacity.',
      prevention: 'Monitor the metrics app, size the SKU to peak concurrent demand, schedule heavy batches off-peak, and isolate noisy workloads from critical BI.',
      interviewAnswer: 'Fabric capacities are shared and use smoothing — short bursts are absorbed, but sustained overload accumulates carryforward and then throttles, first delaying then rejecting requests. I confirm it in the Capacity Metrics app, find the item driving CUs, and fix it by rescheduling or optimizing the heavy job, right-sizing the SKU, or isolating noisy workloads so critical BI is protected.' },
    {
      id: 'fb-ts-dl-fallback', area: 'fb-troubleshooting', category: 'BI', difficulty: 'advanced',
      title: 'A Direct Lake report is unexpectedly slow and shows DirectQuery',
      symptom: 'A semantic model set to Direct Lake is answering some visuals slowly, and diagnostics show queries running in DirectQuery rather than Direct Lake.',
      steps: [
        { prompt: 'Why would a Direct Lake model run in DirectQuery?', choices: [
            { text: 'It exceeded a Direct Lake guardrail (or used an unsupported construct) and fell back', correct: true, why: 'Direct Lake has per-SKU guardrails (row counts, Parquet file counts, model size) and some model features it cannot serve; exceeding them or hitting an unsupported case triggers transparent DirectQuery fallback.' },
            { text: 'Direct Lake was disabled tenant-wide', correct: false, why: 'Then it would not use Direct Lake at all; here it falls back per query.' },
            { text: 'OneLake storage is corrupt', correct: false, why: 'Corruption would error, not silently downgrade to DirectQuery.' } ],
          evidence: 'Performance Analyzer / capacity diagnostics label the slow queries as DirectQuery; the table recently grew past the SKU guardrail.',
          insight: 'Direct Lake fallback is silent and per-query — the model keeps working, just slower.',
          wrongAssumption: 'That Direct Lake performance is fixed regardless of data size or SKU.' },
        { prompt: 'How do you bring it back to Direct Lake?', choices: [
            { text: 'Shrink the model footprint or move to a larger SKU where guardrails lift', correct: true, why: 'Compact/V-Order the Delta, trim unused columns, partition, or move to a bigger F-SKU (the row, Parquet-file and model-size guardrails all scale up with the SKU) so the model stays within guardrails.' },
            { text: 'Rebuild every visual', correct: false, why: 'Does not address the guardrail that caused fallback.' },
            { text: 'Convert the model to Import', correct: false, why: 'Gives up freshness and duplicates data; it is a workaround, not a fix.' } ],
          evidence: 'After compaction/column trimming (or a larger SKU), diagnostics show queries served by Direct Lake again.',
          insight: 'Keeping Delta compacted and V-Ordered and sizing the SKU keeps you inside the guardrails.',
          wrongAssumption: 'That Import is the only remedy for a slow Direct Lake model.' },
      ],
      rootCause: 'The model crossed a Direct Lake guardrail for its F-SKU, so Fabric transparently fell back to DirectQuery for affected queries.',
      resolution: 'Reduce the model footprint (compaction, V-Order, fewer columns, partitioning) or move to a larger SKU; verify queries return to Direct Lake in diagnostics.',
      prevention: 'Monitor for fallback, keep Delta compacted/V-Ordered, trim the model, and size the SKU to the model.',
      interviewAnswer: 'Direct Lake falls back to DirectQuery, per query and silently, when a model exceeds its per-SKU guardrails or hits an unsupported case. I confirm the fallback in diagnostics, then shrink the model (compaction, V-Order, fewer columns, partitioning) or move to a larger SKU so the guardrails lift — I avoid switching to Import, which loses freshness.' },
    {
      id: 'fb-ts-refresh-fail', area: 'fb-troubleshooting', category: 'Pipelines', difficulty: 'intermediate',
      title: 'A scheduled refresh/pipeline starts failing intermittently',
      symptom: 'A Dataflow Gen2 / pipeline refresh that normally succeeds now fails on some runs with timeouts or capacity-related errors, and succeeds when re-run later.',
      steps: [
        { prompt: 'What should you check first?', choices: [
            { text: 'Whether the failures line up with capacity throttling/overload windows', correct: true, why: 'Intermittent, time-correlated failures on a shared capacity often mean the operation was delayed or rejected because the capacity was overloaded.' },
            { text: 'Immediately rewrite all the transformations', correct: false, why: 'Premature — the logic works on successful runs; the pattern points at contention.' },
            { text: 'Assume the source system is down', correct: false, why: 'Possible, but a source outage usually fails consistently, not intermittently by time of day.' } ],
          evidence: 'The Monitoring hub shows failures clustered in the same busy window; the Capacity Metrics app shows overload then.',
          insight: 'On shared capacity, background operations can be delayed or rejected under sustained overload.',
          wrongAssumption: 'That an intermittent failure is always a code/data bug.' },
        { prompt: 'How do you make it reliable?', choices: [
            { text: 'Reschedule off the busy window and/or scale/isolate capacity; add retries', correct: true, why: 'Move the refresh out of the overload window, right-size or isolate capacity, and configure retries so transient contention does not fail the run.' },
            { text: 'Set the schedule to every minute', correct: false, why: 'More frequent runs add load and make contention worse.' },
            { text: 'Disable monitoring so you stop seeing errors', correct: false, why: 'Hides the problem instead of fixing it.' } ],
          evidence: 'After rescheduling off-peak and adding retries, the refresh succeeds consistently.',
          insight: 'Scheduling, sizing/isolation, and retries together harden pipelines on shared capacity.',
          wrongAssumption: 'That you can always brute-force reliability without addressing capacity.' },
      ],
      rootCause: 'The refresh ran during capacity overload, so the background operation was delayed/rejected on the failing runs.',
      resolution: 'Use the Monitoring hub to confirm the pattern, reschedule off-peak, right-size or isolate capacity, and add retries.',
      prevention: 'Schedule heavy refreshes off-peak, monitor capacity, and build retry/idempotency into pipelines.',
      interviewAnswer: 'Intermittent refresh failures that cluster by time of day usually mean capacity contention, not a code bug. I correlate failures in the Monitoring hub with the Capacity Metrics app, then reschedule the refresh off the overload window, right-size or isolate the capacity, and add retries with idempotent writes so transient throttling does not break the run.' },
    {
      id: 'fb-ts-interactive-reject', area: 'fb-troubleshooting', category: 'Capacity', difficulty: 'advanced',
      title: 'Users get errors opening reports, but background jobs still run',
      symptom: 'Interactive report operations start returning errors while scheduled background jobs continue — the capacity seems "half down".',
      steps: [
        { prompt: 'Why would interactive requests fail while background work continues?', choices: [
            { text: 'Throttling applies in stages; heavy overload delays then rejects interactive requests first', correct: true, why: 'Fabric throttling escalates with the size of the carryforward debt: interactive delay, then interactive rejection, and only under severe sustained overload does background work get rejected too — so interactive users feel it first.' },
            { text: 'Reports and jobs run on different capacities automatically', correct: false, why: 'They share the same capacity unless you explicitly isolate them.' },
            { text: 'Power BI service is globally down', correct: false, why: 'A global outage would not spare background jobs on the same capacity.' } ],
          evidence: 'The Capacity Metrics app shows a large accumulated overage; the throttling stage has reached interactive rejection.',
          insight: 'Throttling is tiered — interactive requests are protected last, so they are the first to be delayed/rejected.',
          wrongAssumption: 'That throttling is all-or-nothing across the whole capacity.' },
        { prompt: 'Fastest way to restore interactive service?', choices: [
            { text: 'Reduce load (pause/scale down heavy jobs) or scale up/autoscale so the overage drains', correct: true, why: 'Cutting the sustained draw (or adding capacity) lets smoothing work off the carryforward, after which throttling lifts.' },
            { text: 'Tell users to keep retrying', correct: false, why: 'Adds load and does not drain the overage.' },
            { text: 'Delete the semantic models', correct: false, why: 'Destructive and unnecessary.' } ],
          evidence: 'After pausing the heavy batch (or scaling up), the overage drains and interactive requests recover.',
          insight: 'Draining the carryforward — by cutting load or adding CUs — clears throttling.',
          wrongAssumption: 'That throttling clears instantly once load drops — it takes time to work off the debt.' },
      ],
      rootCause: 'Sustained overload drove the capacity into a throttling stage that delays/rejects interactive requests before background ones.',
      resolution: 'Cut the heavy draw or add capacity (scale/autoscale) so smoothing drains the accumulated overage and throttling lifts.',
      prevention: 'Size to peak concurrent demand, isolate noisy workloads, and alert on rising carryforward before it reaches rejection.',
      interviewAnswer: 'Fabric throttling is tiered by how much overage has built up: interactive requests are delayed, then rejected, before background jobs are touched — so users feel it first while batches keep running. I drain the overage by cutting the heavy draw or scaling up, then prevent recurrence by right-sizing, isolating noisy workloads, and alerting on carryforward.' },
    {
      id: 'fb-ts-endpoint-cols', area: 'fb-troubleshooting', category: 'Metadata', difficulty: 'intermediate',
      title: 'New columns from Spark are missing in the SQL endpoint',
      symptom: 'A notebook added columns to an existing Delta table, but the SQL analytics endpoint and a downstream view still show the old schema.',
      steps: [
        { prompt: 'What is happening?', choices: [
            { text: 'The endpoint has not synced the updated Delta schema yet', correct: true, why: 'The read-only SQL analytics endpoint keeps its own metadata over the Lakehouse; schema changes can lag until it syncs or is refreshed.' },
            { text: 'Spark wrote to the wrong lakehouse', correct: false, why: 'The table itself updated in the Lakehouse view — only the endpoint lags.' },
            { text: 'The columns need to be COPYed into the endpoint', correct: false, why: 'The endpoint reads Delta in place; nothing is copied.' } ],
          evidence: 'The Lakehouse (Spark) view shows the new columns; the SQL endpoint object does not yet.',
          insight: 'The SQL endpoint is a projection with its own metadata sync — DDL from Spark can lag there.',
          wrongAssumption: 'That schema changes are instantly visible to every surface.' },
        { prompt: 'How do you resolve and prevent it?', choices: [
            { text: 'Refresh the endpoint metadata and order orchestration to account for sync', correct: true, why: 'Refreshing surfaces the new schema; downstream steps that depend on it should run after the sync.' },
            { text: 'Drop and recreate the table', correct: false, why: 'Destructive and unnecessary.' },
            { text: 'Rebuild the whole Lakehouse', correct: false, why: 'Massive overkill for a metadata sync.' } ],
          evidence: 'After a metadata refresh, the endpoint and downstream views see the new columns.',
          insight: 'Treat endpoint sync as a step in orchestration, not an instantaneous guarantee.' ,
          wrongAssumption: 'That downstream T-SQL can read new columns the instant Spark writes them.' },
      ],
      rootCause: 'The SQL analytics endpoint had not synced the Delta schema change, so downstream T-SQL saw the old schema.',
      resolution: 'Refresh the endpoint metadata and sequence dependent steps after the sync.',
      prevention: 'Account for endpoint metadata sync in orchestration ordering; refresh before downstream reads.',
      interviewAnswer: 'The SQL analytics endpoint is a read-only projection with its own metadata, so Spark schema changes can lag there. I refresh the endpoint metadata and order orchestration so anything reading the new schema runs after the sync, rather than assuming writes are instantly visible everywhere.' },
    {
      id: 'fb-ts-smallfiles', area: 'fb-troubleshooting', category: 'Storage', difficulty: 'intermediate',
      title: 'A Delta table gets slower the more micro-batches you write',
      symptom: 'Frequent small streaming/micro-batch writes to a Delta table make reads progressively slower over time.',
      steps: [
        { prompt: 'What is the likely cause?', choices: [
            { text: 'The small-file problem — many tiny Parquet files hurt scan efficiency', correct: true, why: 'Each micro-batch writes small Parquet files; thousands of them mean more metadata and I/O per scan, degrading reads and pushing Direct Lake toward guardrails.' },
            { text: 'Delta cannot handle streaming writes', correct: false, why: 'Delta handles frequent writes fine; the issue is file layout, not capability.' },
            { text: 'The table should be CSV instead', correct: false, why: 'CSV is worse for analytics and loses Delta features.' } ],
          evidence: 'The table directory has a very large number of small Parquet files relative to its size.',
          insight: 'Analytics engines prefer fewer, larger, columnar files; many small files are an anti-pattern.',
          wrongAssumption: 'That write frequency is free — layout debt accumulates.' },
        { prompt: 'How do you fix and prevent it?', choices: [
            { text: 'Compact/OPTIMIZE the Delta files (with V-Order) and schedule maintenance', correct: true, why: 'Compaction coalesces small files into larger V-Ordered ones; scheduled maintenance keeps layout healthy as writes continue.' },
            { text: 'Delete old data to shrink the table', correct: false, why: 'Loses data and does not fix file layout.' },
            { text: 'Query less often', correct: false, why: 'Treats the symptom, not the layout problem.' } ],
          evidence: 'After compaction, file count drops sharply and read/Direct Lake performance recovers.',
          insight: 'Compaction + V-Order is routine Delta maintenance for frequently-written tables.',
          wrongAssumption: 'That you never need maintenance on a managed lakehouse table.' },
      ],
      rootCause: 'Frequent small writes produced many tiny Parquet files, degrading scan efficiency and Direct Lake performance.',
      resolution: 'Compact/OPTIMIZE the Delta table with V-Order and schedule ongoing maintenance.',
      prevention: 'Batch writes where possible and run regular table maintenance (compaction + V-Order).',
      interviewAnswer: 'Frequent micro-batch writes create the small-file problem — thousands of tiny Parquet files that slow scans and push Direct Lake toward its guardrails. I compact the table with V-Order and schedule regular maintenance, and batch writes where I can, so the layout stays read-efficient.' },
  ]);

  /* ---- decision: Performance optimization (more) ---- */
  SE.register('fb-perf-opt', [
    {
      id: 'fb-po-vorder', area: 'fb-perf-opt', category: 'Storage', difficulty: 'intermediate',
      title: 'Speed up scans on a large analytics table', tag: '🔎 Optimize',
      scenario: 'A large Delta table is scanned constantly by Direct Lake and T-SQL; reads feel heavier than the data size suggests.',
      question: 'Best first optimization?',
      choices: [
        { text: 'Add more columns to “help” the engine', correct: false },
        { text: 'V-Order + compaction on the Delta table', correct: true },
        { text: 'Switch the report to Import', correct: false } ],
      rationale: {
        fit: 'V-Order is a write-time Parquet optimization that improves read/compression for the Fabric engines; combined with compacting small files, it makes scans and Direct Lake loads materially faster without changing data.',
        alternatives: [
          { name: 'More columns', why: 'Wider rows read more, not less — the opposite of what you want.' },
          { name: 'Import mode', why: 'Masks the layout problem and gives up freshness.' } ],
        performance: 'Fewer, larger, V-Ordered files mean faster scans and column loads.',
        cost: 'Maintenance CU is small vs the ongoing read savings; keeps you within Direct Lake guardrails.',
        tradeoffs: 'V-Order adds a little write cost; schedule compaction so it does not clash with peak load.',
        whenAltApplies: 'If the table is tiny and rarely read, maintenance may not be worth scheduling.' },
      interviewAnswer: 'I\'d V-Order and compact the Delta first — it is the write-time layout optimization the Fabric engines read fastest, and fewer larger files keep Direct Lake inside its guardrails. Adding columns or flipping to Import does not fix the underlying file layout.' },
    {
      id: 'fb-po-storagemode', area: 'fb-perf-opt', category: 'BI', difficulty: 'advanced',
      title: 'Choose a storage mode for a mixed report', tag: '🔎 Optimize',
      scenario: 'A report needs near-real-time freshness on a large OneLake fact table, plus a small rarely-changing lookup dimension.',
      question: 'Best storage-mode strategy?',
      choices: [
        { text: 'Direct Lake for the large fresh fact; Import the tiny static dimension', correct: true },
        { text: 'DirectQuery everything to the source', correct: false },
        { text: 'Import everything on an hourly refresh', correct: false } ],
      rationale: {
        fit: 'Direct Lake gives import-like speed with no-copy freshness for the big fact; a tiny static dimension is cheap to Import and avoids unnecessary reads. Match the mode to each table.',
        alternatives: [
          { name: 'DirectQuery all', why: 'Always fresh but slower per query than Direct Lake.' },
          { name: 'Import all', why: 'Duplicates the large fact and goes stale between refreshes.' } ],
        performance: 'Direct Lake on the fact keeps big scans fast and fresh; Import on the tiny dim is negligible.',
        cost: 'No refresh/duplicate cost on the large table.',
        tradeoffs: 'Mixed-mode models have rules; watch Direct Lake guardrails and keep Delta compacted.',
        whenAltApplies: 'If everything is small and static, plain Import is simplest.' },
      interviewAnswer: 'I match the mode to the table: Direct Lake for the large fact that must be fast and fresh, and Import for the tiny static dimension since copying it is trivial. DirectQuery-everything is slower and Import-everything duplicates the big table and goes stale.' },
    {
      id: 'fb-po-partition', area: 'fb-perf-opt', category: 'Storage', difficulty: 'advanced',
      title: 'Queries always filter by date but scan the whole table', tag: '🔎 Optimize',
      scenario: 'A huge events table is almost always filtered by event date, yet queries scan far more than the date range needs.',
      question: 'Best lever?',
      choices: [
        { text: 'Partition the Delta table by date and keep files compacted/V-Ordered', correct: true },
        { text: 'Add an index on every column', correct: false },
        { text: 'Split into one table per customer', correct: false } ],
      rationale: {
        fit: 'Partitioning by the common filter (date) lets the engine prune partitions so date-ranged queries read only relevant files; compaction/V-Order keep each partition read-efficient.',
        alternatives: [
          { name: 'Index everything', why: 'Lakehouse Delta is not a B-tree OLTP store; layout/pruning is the lever, not many indexes.' },
          { name: 'Table per customer', why: 'Explodes object count and maintenance; wrong partition key.' } ],
        performance: 'Partition pruning cuts scan volume for the dominant query pattern.',
        cost: 'Less data scanned = fewer CUs and better Direct Lake headroom.',
        tradeoffs: 'Over-partitioning (too-fine keys) recreates the small-file problem — partition on a sensibly coarse key like date.',
        whenAltApplies: 'If queries do not share a dominant filter, partitioning helps less; focus on compaction/V-Order.' },
      interviewAnswer: 'When one filter dominates — here, date — I partition the Delta table on it so the engine prunes to just the relevant files, and I keep partitions compacted and V-Ordered. I avoid over-fine partition keys, which bring back the small-file problem, and I do not treat a lakehouse like an OLTP store needing many indexes.' },
    {
      id: 'fb-po-capacity-tune', area: 'fb-perf-opt', category: 'Capacity', difficulty: 'intermediate',
      title: 'BI is fast alone but slow when the nightly batch overlaps', tag: '🔎 Optimize',
      scenario: 'Interactive reports are fine most of the day but degrade whenever a heavy Spark/warehouse batch runs on the same capacity.',
      question: 'Best structural fix?',
      choices: [
        { text: 'Isolate the batch (separate capacity or off-peak schedule)', correct: true },
        { text: 'Make every report Import mode', correct: false },
        { text: 'Lower the report refresh frequency to zero', correct: false } ],
      rationale: {
        fit: 'The contention is capacity-level: a heavy background job competes with interactive BI. Isolating it onto its own capacity, or moving it off-peak, protects interactive performance.',
        alternatives: [
          { name: 'Import everything', why: 'Refreshes still draw CUs and can collide with the batch.' },
          { name: 'No refresh', why: 'Breaks freshness and still shares capacity for queries.' } ],
        performance: 'Separating workloads removes the contention that smoothing/throttling otherwise spreads to BI.',
        cost: 'A second capacity costs more; off-peak scheduling is free — try scheduling first.',
        tradeoffs: 'More capacities = more to manage; balance isolation against cost.',
        whenAltApplies: 'If load is light, right-sizing one capacity may suffice without isolation.' },
      interviewAnswer: 'This is capacity contention, so I fix it structurally: schedule the heavy batch off-peak first, and if that is not enough, isolate it on its own capacity so interactive BI is protected. Flipping reports to Import does not help because refreshes still consume the same CUs.' },
    {
      id: 'fb-po-dl-vs-dq', area: 'fb-perf-opt', category: 'BI', difficulty: 'intermediate',
      title: 'Freshness matters but the model is near a guardrail', tag: '🔎 Optimize',
      scenario: 'A model needs high freshness, but it is close to the Direct Lake guardrail for its SKU and sometimes falls back to DirectQuery.',
      question: 'Best approach to keep it fast?',
      choices: [
        { text: 'Trim/compact the model to stay in Direct Lake (or size up the SKU)', correct: true },
        { text: 'Accept constant DirectQuery fallback', correct: false },
        { text: 'Move to Import and refresh every 5 minutes', correct: false } ],
      rationale: {
        fit: 'Direct Lake is the fast+fresh option; staying inside the guardrail (fewer columns, compaction/V-Order, partitioning) or moving to a larger SKU keeps queries in Direct Lake instead of the slower DirectQuery path.',
        alternatives: [
          { name: 'Accept fallback', why: 'DirectQuery is slower per query; you give up the Direct Lake benefit.' },
          { name: 'Import + 5-min refresh', why: 'Heavy refresh churn and still stale between runs.' } ],
        performance: 'Staying in Direct Lake preserves import-like speed.',
        cost: 'Model trimming is cheap; sizing up costs more but lifts guardrails.',
        tradeoffs: 'There is a point where a bigger SKU is the right answer vs endlessly trimming.',
        whenAltApplies: 'A small static model may be fine on Import.' },
      interviewAnswer: 'I keep it in Direct Lake by trimming and compacting the model — fewer columns, V-Order, partitioning — or by moving to a larger SKU where the guardrails lift. Accepting constant DirectQuery fallback or churning Import refreshes both give up the fast-and-fresh property Direct Lake exists to provide.' },
  ]);

  /* ---- decision: Cost (more) ---- */
  SE.register('fb-cost', [
    {
      id: 'fb-co-rightsize', area: 'fb-cost', category: 'Capacity', difficulty: 'intermediate',
      title: 'Pick an F-SKU for a new workload', tag: '💰 Cost decision',
      scenario: 'A new team needs a capacity. Usage is uncertain but expected to be moderate with occasional spikes.',
      question: 'Best sizing strategy?',
      choices: [
        { text: 'Start modest, rely on bursting/smoothing, and scale from metrics', correct: true },
        { text: 'Buy the largest F-SKU to be safe', correct: false },
        { text: 'Buy the smallest and never change it', correct: false } ],
      rationale: {
        fit: 'Bursting/smoothing absorb short spikes, so you size to typical load and use the Capacity Metrics app to scale up only if sustained overload appears — avoiding both overpay and chronic throttling.',
        alternatives: [
          { name: 'Largest SKU', why: 'Pays for peak you rarely use.' },
          { name: 'Smallest forever', why: 'Risks sustained throttling as usage grows.' } ],
        performance: 'Bursting still finishes spikes quickly on a right-sized SKU.',
        cost: 'Right-sizing from real metrics minimizes spend.',
        tradeoffs: 'Requires monitoring and willingness to adjust.',
        whenAltApplies: 'A known steady-high workload can justify a larger always-on SKU up front.' },
      interviewAnswer: 'I size to typical load, not peak, because bursting and smoothing absorb short spikes, then I watch the Capacity Metrics app and scale up only if sustained overload shows. Buying the biggest SKU wastes money; buying the smallest and never revisiting risks chronic throttling.' },
    {
      id: 'fb-co-pause', area: 'fb-cost', category: 'Capacity', difficulty: 'beginner',
      title: 'A dev/test capacity sits idle nights and weekends', tag: '💰 Cost decision',
      scenario: 'A non-production capacity is only used during business hours but is billed continuously.',
      question: 'Best cost lever?',
      choices: [
        { text: 'Pause the capacity when idle and resume on schedule', correct: true },
        { text: 'Keep it running 24/7 just in case', correct: false },
        { text: 'Delete and recreate it daily', correct: false } ],
      rationale: {
        fit: 'Fabric capacities can be paused (no compute charge while paused) and resumed; automating pause overnight/weekends removes idle spend for a predictable schedule.',
        alternatives: [
          { name: '24/7', why: 'Pays for compute nobody uses off-hours.' },
          { name: 'Delete/recreate', why: 'Error-prone and loses capacity settings; pause is the built-in mechanism.' } ],
        performance: 'No performance impact during business hours.',
        cost: 'Pausing eliminates off-hours compute charges.',
        tradeoffs: 'Paused content is unavailable — fine for dev/test, schedule around it.',
        whenAltApplies: 'Production BI that must always be available should not be paused.' },
      interviewAnswer: 'For a dev/test capacity with clear idle windows, I pause it off-hours and resume on a schedule — pausing stops the compute charge, and automating it removes idle spend. I would not do that to always-on production, but non-prod is a clean win.' },
    {
      id: 'fb-co-autoscale', area: 'fb-cost', category: 'Capacity', difficulty: 'advanced',
      title: 'Occasional big spikes cause throttling on a right-sized SKU', tag: '💰 Cost decision',
      scenario: 'A capacity is correctly sized for normal load but a few unpredictable spikes per month cause throttling, and permanently upsizing is expensive.',
      question: 'Best option?',
      choices: [
        { text: 'Use autoscale / scale up for the spike, then back down', correct: true },
        { text: 'Permanently buy a much larger SKU', correct: false },
        { text: 'Let it throttle every time', correct: false } ],
        rationale: {
        fit: 'Scaling the capacity up for the spike window (or autoscaling where available) handles the overload without paying for a large SKU all month; you return to the baseline size afterward.',
        alternatives: [
          { name: 'Permanent upsize', why: 'Pays peak pricing continuously for rare spikes.' },
          { name: 'Always throttle', why: 'Degrades user experience during every spike.' } ],
        performance: 'Extra CUs during the spike prevent throttling when it matters.',
        cost: 'You pay more only for the spike window, not all month.',
        tradeoffs: 'Requires detecting spikes and adjusting (automation helps); smoothing still applies.',
        whenAltApplies: 'If spikes are frequent and large, a permanently larger SKU may be simpler.' },
      interviewAnswer: 'For rare, unpredictable spikes I scale the capacity up (or autoscale) just for the spike window and drop back after, so I pay peak pricing only when needed rather than all month. Permanently upsizing wastes money on rare events, and letting it throttle every time hurts users.' },
    {
      id: 'fb-co-nocopy', area: 'fb-cost', category: 'Storage', difficulty: 'intermediate',
      title: 'Teams keep copying the same source data into Fabric', tag: '💰 Cost decision',
      scenario: 'Several workspaces each copy the same S3/ADLS dataset into OneLake, duplicating storage and ingestion cost.',
      question: 'Best cost/governance lever?',
      choices: [
        { text: 'Use OneLake shortcuts to reference the data once, no copy', correct: true },
        { text: 'Keep copying but compress harder', correct: false },
        { text: 'Email extracts between teams', correct: false } ],
      rationale: {
        fit: 'Shortcuts virtualize external (or other-workspace) data by reference, so it is queried in place with no duplicate storage and no repeated ingestion cost — and everyone sees one source of truth.',
        alternatives: [
          { name: 'Copy + compress', why: 'Still duplicates and drifts; compression only trims the symptom.' },
          { name: 'Email extracts', why: 'Ungoverned, stale, and insecure.' } ],
        performance: 'Queried in place; pair with caching/compaction as needed.',
        cost: 'Eliminates duplicate storage and repeated copy jobs.',
        tradeoffs: 'Reference means availability/perf depends on the source; mirror if you need a managed local copy with CDC.',
        whenAltApplies: 'When you need a governed, consistently-fast local copy with change capture, mirroring may beat a raw shortcut.' },
      interviewAnswer: 'I replace the duplicate copies with OneLake shortcuts so the data is referenced once and queried in place — no duplicate storage, no repeated ingestion, one source of truth. If a team needs a managed local copy with change capture I would consider mirroring instead, but copying the same source repeatedly is pure waste.' },
  ]);

  /* ---- chain: Architecture failure (more) ---- */
  SE.register('fb-failure', [
    {
      id: 'fb-fail-undersized', area: 'fb-failure', category: 'Capacity', difficulty: 'advanced',
      title: 'Undersized capacity cascades into report timeouts',
      intro: 'Follow one sizing decision as it cascades from smoothing to throttling to failed reports.',
      steps: [
        { q: 'Symptom: a new workload is added to an already-busy capacity. What happens first?', a: 'Nothing obvious at first — Fabric smooths the extra demand, carrying short overages forward, so early spikes are absorbed and hidden.' },
        { q: 'The workload grows. What is the next stage?', a: 'Sustained demand exceeds the F-SKU, so carryforward (overage) accumulates faster than it drains, and the capacity enters throttling.' },
        { q: 'Who feels it first?', a: 'Interactive requests — reports and ad-hoc queries are delayed, then rejected, before background jobs, because throttling is tiered to protect background work last.' },
        { q: 'What do users experience?', a: 'Reports that open slowly, then error out, while scheduled jobs still appear to run — the "half-down" capacity.' },
        { q: 'How do you break the cascade?', a: 'Drain the overage by cutting the heavy draw or adding CUs (scale/autoscale), then prevent recurrence: right-size to peak concurrent demand, schedule batches off-peak, isolate noisy workloads, and alert on rising carryforward before it reaches rejection.' },
      ] },
    {
      id: 'fb-fail-smallfiles', area: 'fb-failure', category: 'Storage', difficulty: 'intermediate',
      title: 'Streaming writes slowly degrade the whole model',
      intro: 'Trace how unmanaged small files turn a fast Direct Lake model into a slow one.',
      steps: [
        { q: 'A table receives frequent micro-batch writes. What accumulates?', a: 'Many small Parquet files — each micro-batch writes a little data, so file count grows far faster than data size.' },
        { q: 'Why does that hurt reads?', a: 'More files mean more metadata and I/O per scan; the columnar engines are optimized for fewer, larger files, so scans slow down.' },
        { q: 'How does it reach Power BI?', a: 'Direct Lake loads Delta columns from those files; a bloated file count pushes the model toward its per-SKU guardrails and can trigger DirectQuery fallback.' },
        { q: 'What does the user see?', a: 'A report that used to be instant gets progressively slower, sometimes dropping into slower DirectQuery behavior.' },
        { q: 'How do you fix and prevent it?', a: 'Compact/OPTIMIZE the Delta with V-Order to coalesce files, schedule regular maintenance, and batch writes where possible so layout debt does not accumulate again.' },
      ] },
    {
      id: 'fb-fail-overcopy', area: 'fb-failure', category: 'Architecture', difficulty: 'intermediate',
      title: 'Over-copying data snowballs into drift and cost',
      intro: 'See how choosing copies over references compounds into inconsistency and spend.',
      steps: [
        { q: 'Each team copies the same source into its own workspace. First consequence?', a: 'Duplicate storage and repeated ingestion jobs — the same bytes paid for many times, and more CUs burned on redundant copy work.' },
        { q: 'The source changes. What happens to the copies?', a: 'They drift — each copy is only as fresh as its last job, so teams now disagree on "the numbers".' },
        { q: 'How does this hit governance?', a: 'There is no single source of truth; lineage and access control fragment across many copies, making audits and PII controls harder.' },
        { q: 'How should it have been built?', a: 'OneLake shortcuts to reference the data once (query in place, no copy), or mirroring when a managed local copy with CDC is needed — one governed copy instead of many.' },
        { q: 'What is the prevention principle?', a: 'Prefer no-copy (shortcuts/mirroring) by default; only materialize when there is a concrete performance or isolation reason, and keep one authoritative source.' },
      ] },
    {
      id: 'fb-fail-dq-fallback', area: 'fb-failure', category: 'BI', difficulty: 'advanced',
      title: 'A growing table quietly turns fast BI into slow BI',
      intro: 'Follow unmanaged growth as it crosses a guardrail and degrades reports silently.',
      steps: [
        { q: 'A Direct Lake model is fast. What changes over months?', a: 'The underlying table grows — more rows, more columns, more files — steadily approaching the Direct Lake guardrails for its SKU.' },
        { q: 'What happens at the guardrail?', a: 'Affected queries transparently fall back to DirectQuery, which is slower per query; nothing errors, so it is easy to miss.' },
        { q: 'Why is it hard to notice?', a: 'The report still works and no failure is raised — only latency rises, and only for some visuals.' },
        { q: 'How do you detect it?', a: 'Capacity/model diagnostics (and Performance Analyzer) show queries served by DirectQuery instead of Direct Lake; the Capacity Metrics app shows the growth.' },
        { q: 'How do you remediate and prevent?', a: 'Shrink the model (compaction, V-Order, fewer columns, partitioning) or move to a larger SKU, and add monitoring/alerts on fallback so growth is caught before users feel it.' },
      ] },
  ]);

  /* ---- investigation: Fabric + Data Eng (more) ---- */
  SE.register('fb-de', [
    {
      id: 'fb-de-pipe-vs-df', area: 'fb-de', category: 'Ingestion', difficulty: 'intermediate',
      title: 'A low-code transform in a pipeline is slow and hard to scale',
      symptom: 'A team built heavy row-by-row transformations inside a Data Factory pipeline activity and it is slow and brittle as volume grows.',
      steps: [
        { prompt: 'What is the right tool split here?', choices: [
            { text: 'Pipelines orchestrate; use Dataflows Gen2 or notebooks for the transformation', correct: true, why: 'Data Factory pipelines are for orchestration/movement; Dataflows Gen2 (Power Query, low-code) or Spark notebooks are the transformation engines. Heavy transforms belong in a dataflow or notebook, invoked by the pipeline.' },
            { text: 'Put all logic in one giant pipeline expression', correct: false, why: 'Pipelines are not a transformation engine; complex logic there does not scale.' },
            { text: 'Do the transforms in Power BI', correct: false, why: 'Pushes heavy compute into BI and recomputes per report.' } ],
          evidence: 'The slow step is complex transformation logic crammed into pipeline activities rather than a dataflow/notebook.',
          insight: 'Pipelines = orchestrate/move; Dataflows Gen2/notebooks = transform.',
          wrongAssumption: 'That pipelines are a general-purpose transformation engine.' },
        { prompt: 'Dataflow Gen2 or notebook for the transform?', choices: [
            { text: 'Dataflow Gen2 for low-code/citizen-dev; notebooks for complex/large-scale Spark logic', correct: true, why: 'Dataflows Gen2 suit Power Query-style, low-code transforms and reuse; notebooks suit complex, large-scale, or code-first Spark transformations. Choose by complexity and team skills.' },
            { text: 'Always notebooks', correct: false, why: 'Overkill for simple low-code transforms a dataflow handles well.' },
            { text: 'Always dataflows', correct: false, why: 'Dataflows are less suited to very large-scale or highly custom Spark logic.' } ],
          evidence: 'The transform is complex and high-volume, favoring a Spark notebook orchestrated by the pipeline.',
          insight: 'Match the transform engine to complexity, scale, and team skills.',
          wrongAssumption: 'That one transform tool fits every job.' },
      ],
      rootCause: 'Transformation logic was placed in the orchestration layer (pipeline activities) instead of a transformation engine.',
      resolution: 'Keep the pipeline for orchestration and move transforms into Dataflows Gen2 (low-code) or Spark notebooks (complex/large-scale).',
      prevention: 'Design with the separation of concerns: pipelines orchestrate; dataflows/notebooks transform.',
      interviewAnswer: 'In Fabric, Data Factory pipelines orchestrate and move data, while Dataflows Gen2 and Spark notebooks do the transformation. I keep heavy logic out of pipeline activities, using Dataflows Gen2 for low-code reusable transforms and notebooks for complex, large-scale Spark work, with the pipeline just scheduling and wiring them together.' },
    {
      id: 'fb-de-shortcut-vs-copy', area: 'fb-de', category: 'Ingestion', difficulty: 'intermediate',
      title: 'Existing S3 data: shortcut or copy it in?',
      symptom: 'A team wants to use a large dataset already sitting in Amazon S3 and is about to build a nightly copy job into OneLake.',
      steps: [
        { prompt: 'What is usually the better default?', choices: [
            { text: 'Create a OneLake shortcut to S3 — reference, no copy', correct: true, why: 'A shortcut virtualizes the S3 data into OneLake so it is queried in place; no duplicate storage, no copy job, no drift, and it appears as if it were in OneLake.' },
            { text: 'Nightly full copy into OneLake', correct: false, why: 'Duplicates storage and adds latency, cost, and a drift window.' },
            { text: 'Export to CSV then import', correct: false, why: 'Slow, lossy, and even more copies.' } ],
          evidence: 'The data already lives in S3 and does not need Fabric-managed storage or CDC.',
          insight: 'Shortcuts are for data that already lives elsewhere and can be read in place.',
          wrongAssumption: 'That data must be physically copied into OneLake to be used.' },
        { prompt: 'When would you NOT just shortcut it?', choices: [
            { text: 'When you need a managed local copy, CDC freshness, or isolation from source availability/perf', correct: true, why: 'If you need near-real-time change capture or to decouple from the source\'s availability/performance, mirroring or a materialized copy can be the right call instead of a raw reference.' },
            { text: 'Never — always shortcut', correct: false, why: 'Shortcuts inherit the source\'s availability/perf and are not CDC.' },
            { text: 'Only if the data is small', correct: false, why: 'Size is not the deciding factor; freshness/isolation/governance needs are.' } ],
          evidence: 'A requirement for near-real-time operational data or source isolation would push toward mirroring/materialization.',
          insight: 'Shortcut for reference; mirror/materialize when you need managed freshness or isolation.',
          wrongAssumption: 'That shortcuts are always the answer regardless of freshness/isolation needs.' },
      ],
      rootCause: 'A copy job was planned for data that could be referenced in place.',
      resolution: 'Use a OneLake shortcut for the S3 data; reserve mirroring/materialization for cases needing CDC or source isolation.',
      prevention: 'Default to no-copy (shortcuts) and copy only with a concrete reason.',
      interviewAnswer: 'If the data already lives in S3 and I just need to analyze it, I use a OneLake shortcut so it is referenced and queried in place — no duplicate storage, no copy job, no drift. I would only copy or mirror instead when I need managed CDC freshness or to isolate from the source\'s availability and performance.' },
    {
      id: 'fb-de-mirroring', area: 'fb-de', category: 'Ingestion', difficulty: 'advanced',
      title: 'Operational database must be analyzable with low latency',
      symptom: 'An operational database (e.g. Azure SQL) needs to be joined with lake data for near-real-time analytics without hammering production.',
      steps: [
        { prompt: 'Best mechanism to bring it in?', choices: [
            { text: 'Mirror it into OneLake (CDC-based, near-real-time Delta)', correct: true, why: 'Mirroring replicates the source into OneLake as Delta using change data capture, giving near-real-time analytical copies without building pipelines and without querying production directly for every report.' },
            { text: 'Point Power BI DirectQuery at production', correct: false, why: 'Puts analytical load on the operational system and risks its performance.' },
            { text: 'Nightly full export', correct: false, why: 'Stale and heavy on the source.' } ],
          evidence: 'The requirement is low-latency analytics over operational data without impacting production.',
          insight: 'Mirroring = CDC replication into OneLake as Delta, low-touch and near-real-time.',
          wrongAssumption: 'That you must choose between stale batch exports and hammering production.' },
        { prompt: 'How do you then query it with lake data?', choices: [
            { text: 'Join the mirrored Delta with warehouse/lakehouse data (e.g. cross-database queries)', correct: true, why: 'Once mirrored as Delta in OneLake, it is first-class data you can join with other items, including cross-database queries in the Warehouse.' },
            { text: 'Copy it again into the warehouse', correct: false, why: 'Redundant — it is already queryable Delta in OneLake.' },
            { text: 'Export both to CSV and join offline', correct: false, why: 'Defeats the near-real-time goal.' } ],
          evidence: 'The mirrored tables appear as Delta in OneLake alongside lake/warehouse data.',
          insight: 'Mirrored data is normal OneLake Delta — query and join it in place.',
          wrongAssumption: 'That mirrored data needs another copy to be usable.' },
      ],
      rootCause: 'The team needed near-real-time operational data for analytics without impacting the source or building heavy pipelines.',
      resolution: 'Mirror the operational database into OneLake (CDC → Delta) and join it with lake/warehouse data in place.',
      prevention: 'Use mirroring for operational sources that need low-latency analytical copies; avoid DirectQuery-on-production and nightly full exports.',
      interviewAnswer: 'For near-real-time analytics over an operational database I mirror it into OneLake — mirroring uses CDC to replicate the source as Delta without building pipelines and without putting analytical load on production. Once it lands as Delta I join it with lake and warehouse data in place, including cross-database queries, rather than copying it again.' },
    {
      id: 'fb-de-medallion', area: 'fb-de', category: 'Modeling', difficulty: 'intermediate',
      title: 'Raw data is being transformed straight into dashboards',
      symptom: 'A team loads raw source data and builds reports directly on it; quality issues and reprocessing pain keep surfacing.',
      steps: [
        { prompt: 'What structure fixes this?', choices: [
            { text: 'A medallion architecture: Bronze (raw) → Silver (cleaned/conformed) → Gold (curated marts)', correct: true, why: 'Medallion separates immutable raw landing (Bronze), cleaned/conformed data (Silver), and business-ready marts (Gold), all Delta in OneLake — making failures replayable and logic testable.' },
            { text: 'One big table everyone queries', correct: false, why: 'No separation of raw vs curated; impossible to govern or replay.' },
            { text: 'Transform only inside Power BI', correct: false, why: 'Pushes heavy transforms into BI and recomputes per report.' } ],
          evidence: 'Reports read directly from raw with no cleaned/curated layer in between.',
          insight: 'Layering raw → cleaned → business-ready makes pipelines reliable and governable.',
          wrongAssumption: 'That you can skip layers and still keep data trustworthy.' },
        { prompt: 'How do you serve Gold to BI fast and fresh?', choices: [
            { text: 'Direct Lake semantic model over the Gold Delta tables', correct: true, why: 'Gold marts as V-Ordered/compacted Delta feed a Direct Lake semantic model for import-like speed with no-copy freshness.' },
            { text: 'Import the Gold tables hourly', correct: false, why: 'Duplicates and goes stale between refreshes.' },
            { text: 'DirectQuery straight to Bronze', correct: false, why: 'Skips the curated layer and is slow.' } ],
          evidence: 'Gold is clean, modeled, and compacted — ideal for a Direct Lake model.',
          insight: 'Gold + Direct Lake is the standard fast/fresh serving pattern.',
          wrongAssumption: 'That BI should read raw or import curated data on a schedule.' },
      ],
      rootCause: 'There was no layered refinement, so raw data quality issues flowed straight into reports and reprocessing was painful.',
      resolution: 'Adopt medallion Bronze→Silver→Gold as Delta in OneLake and serve Gold via a Direct Lake semantic model.',
      prevention: 'Keep raw immutable for replay, clean/conform in Silver, model Gold marts, and serve Gold with Direct Lake.',
      interviewAnswer: 'I restructure into a medallion architecture — immutable Bronze raw, cleaned and conformed Silver, curated Gold marts, all Delta in OneLake — so failures are replayable and logic is testable. Then I serve the Gold layer through a Direct Lake semantic model, keeping its Delta compacted and V-Ordered for fast, fresh dashboards without copying data.' },
  ]);

  /* ---- decision: Feature decisions (more) ---- */
  SE.register('fb-decisions', [
    {
      id: 'fb-dec-wh-lh-kql', area: 'fb-decisions', category: 'Architecture', difficulty: 'advanced',
      title: 'High-volume telemetry with time-series queries', tag: '⚖️ Decision',
      scenario: 'A workload is high-volume append-only telemetry/logs queried with time-series and ad-hoc exploration patterns.',
      question: 'Which Fabric store fits best?',
      choices: [
        { text: 'An Eventhouse / KQL Database (Real-Time Intelligence)', correct: true },
        { text: 'A Warehouse for everything', correct: false },
        { text: 'A Lakehouse only', correct: false } ],
      rationale: {
        fit: 'Real-Time Intelligence (Eventhouse/KQL) is purpose-built for high-volume, append-heavy telemetry and fast time-series/log analytics with KQL; it complements, not replaces, the Warehouse/Lakehouse.',
        alternatives: [
          { name: 'Warehouse only', why: 'Great for structured T-SQL/transactions, but not the sweet spot for massive log/time-series exploration.' },
          { name: 'Lakehouse only', why: 'Fine for batch/Spark, but KQL is stronger for interactive time-series on streaming telemetry.' } ],
        performance: 'KQL engine is optimized for time-series and log search at scale.',
        cost: 'Same capacity model; choose by workload fit.',
        tradeoffs: 'More item types to manage; data can still land in OneLake for cross-use.',
        whenAltApplies: 'If the data is modest and SQL-centric, a Warehouse/Lakehouse is simpler.' },
      interviewAnswer: 'For high-volume append-only telemetry with time-series and log-search patterns I\'d use Real-Time Intelligence — an Eventhouse/KQL database — because it is built for that workload. The Warehouse and Lakehouse are better for structured T-SQL and Spark batch; Fabric lets me use the right engine per workload while data stays in OneLake.' },
    {
      id: 'fb-dec-shortcut-mirror', area: 'fb-decisions', category: 'Ingestion', difficulty: 'intermediate',
      title: 'Reference external data vs replicate operational data', tag: '⚖️ Decision',
      scenario: 'You must expose an existing ADLS dataset AND bring an operational DB in for near-real-time analytics.',
      question: 'Best pairing of mechanisms?',
      choices: [
        { text: 'Shortcut the ADLS data; mirror the operational DB', correct: true },
        { text: 'Copy both on a nightly schedule', correct: false },
        { text: 'DirectQuery both from BI', correct: false } ],
      rationale: {
        fit: 'Shortcuts reference data that already lives elsewhere (no copy); mirroring replicates an operational source via CDC into OneLake as near-real-time Delta. Each mechanism matches its source.',
        alternatives: [
          { name: 'Nightly copy both', why: 'Duplicates storage and is stale; ignores no-copy and CDC options.' },
          { name: 'DirectQuery both', why: 'Loads the operational source and is slower for analytics.' } ],
        performance: 'Mirrored Delta is fast/fresh; shortcuts query in place.',
        cost: 'No duplicate storage for the shortcut; mirroring avoids hand-built pipelines.',
        tradeoffs: 'Shortcut availability tracks the source; mirroring adds a managed replica.',
        whenAltApplies: 'Materialize/copy only when you need an isolated, transformed snapshot.' },
      interviewAnswer: 'I match the mechanism to the source: a OneLake shortcut for the ADLS data that already exists elsewhere, so it is referenced with no copy, and mirroring for the operational database so CDC keeps a near-real-time Delta copy in OneLake without hand-built pipelines or hammering production.' },
    {
      id: 'fb-dec-directlake-mode', area: 'fb-decisions', category: 'BI', difficulty: 'intermediate',
      title: 'Choose a semantic model storage mode', tag: '⚖️ Decision',
      scenario: 'A semantic model on curated Gold data must be fast and current for many concurrent users.',
      question: 'Default storage mode?',
      choices: [
        { text: 'Direct Lake on the Gold Delta (within guardrails)', correct: true },
        { text: 'DirectQuery to the source', correct: false },
        { text: 'Import with frequent refresh', correct: false } ],
      rationale: {
        fit: 'Direct Lake reads Gold Delta from OneLake directly — import-like speed with DirectQuery-like freshness and no copy — ideal for curated marts, provided you stay within the SKU guardrails.',
        alternatives: [
          { name: 'DirectQuery', why: 'Fresh but slower per query, especially under concurrency.' },
          { name: 'Import + refresh', why: 'Duplicates data and is stale between refreshes.' } ],
        performance: 'Fast scans on V-Ordered/compacted Gold Delta.',
        cost: 'No refresh compute or duplicate storage.',
        tradeoffs: 'Needs a Fabric capacity; watch guardrails to avoid DirectQuery fallback.',
        whenAltApplies: 'A tiny static model can be a simple Import; a very large model near guardrails may need a bigger SKU.' },
      interviewAnswer: 'For a curated Gold model that must be fast and current under concurrency, Direct Lake is my default — it reads the Delta directly for import-like speed and no-copy freshness. I keep the Gold Delta compacted and V-Ordered and size the SKU so I stay inside the guardrails and avoid DirectQuery fallback.' },
    {
      id: 'fb-dec-git-deploy', area: 'fb-decisions', category: 'ALM', difficulty: 'intermediate',
      title: 'Promote changes safely across environments', tag: '⚖️ Decision',
      scenario: 'A team edits content directly in a single production workspace and keeps breaking things.',
      question: 'Best ALM approach?',
      choices: [
        { text: 'Git integration + deployment pipelines (Dev→Test→Prod)', correct: true },
        { text: 'Keep editing prod carefully', correct: false },
        { text: 'Manually export/import items between workspaces', correct: false } ],
      rationale: {
        fit: 'Fabric supports Git integration for version control of items and deployment pipelines to promote across Dev→Test→Prod with rules, giving reviewable, repeatable releases instead of live prod edits.',
        alternatives: [
          { name: 'Edit prod carefully', why: 'No review, no rollback, one mistake hits users.' },
          { name: 'Manual export/import', why: 'Error-prone and unversioned.' } ],
        performance: 'ALM is about safety/repeatability, not query speed.',
        cost: 'Process discipline, minimal extra compute.',
        tradeoffs: 'Some setup and discipline required.',
        whenAltApplies: 'A tiny solo/sandbox project may not need the full pipeline.' },
      interviewAnswer: 'I stop editing production directly and put items under Git integration for version control, then use deployment pipelines to promote Dev→Test→Prod with deployment rules. That gives reviewable, repeatable, rollback-able releases instead of risky live edits.' },
    {
      id: 'fb-dec-copilot', area: 'fb-decisions', category: 'Governance', difficulty: 'beginner',
      title: 'Where does Copilot fit, and what gates it?', tag: '⚖️ Decision',
      scenario: 'A team wants to use Copilot in Fabric to speed up development and analysis.',
      question: 'What is the realistic framing?',
      choices: [
        { text: 'Copilot assists (code/DAX/narratives) but needs sufficient capacity and respects security/governance', correct: true },
        { text: 'Copilot replaces data engineers entirely', correct: false },
        { text: 'Copilot works on any license with no capacity requirement', correct: false } ],
      rationale: {
        fit: 'Copilot accelerates authoring (notebooks, DAX, SQL, report narratives) but requires an adequate Fabric capacity and operates within the tenant\'s security, permissions, and governance — it is an assistant, not a replacement.',
        alternatives: [
          { name: 'Replaces engineers', why: 'It accelerates, it does not own design, correctness, or operations.' },
          { name: 'No capacity needed', why: 'Copilot has capacity requirements and consumes CUs.' } ],
        performance: 'Speeds authoring; outputs still need review.',
        cost: 'Consumes capacity; factor it into sizing.',
        tradeoffs: 'Must validate generated code/queries; governance still applies.',
        whenAltApplies: 'Low-capacity or tightly-restricted tenants may limit Copilot availability.' },
      interviewAnswer: 'I position Copilot as an authoring accelerator — it helps write notebook code, DAX, SQL, and report narratives — but it needs a sufficient Fabric capacity, consumes CUs, and works within the tenant\'s security and governance. I still review its output; it speeds up work rather than replacing engineering judgement.' },
  ]);

  /* ---- sql: Fabric Warehouse T-SQL (more; 3 runnable) ---- */
  SE.register('fb-sql', [
    {
      id: 'fb-sql-latest-state', area: 'fb-sql', category: 'Windowing', difficulty: 'intermediate',
      title: 'Latest status per order (runnable)',
      scenario: 'An order_events table logs many status changes per order; report the current status (latest event) for each order.',
      steps: [
        { q: 'Return one row per order with its latest status.',
          run: {
            title: 'Latest status per order',
            setup:
"CREATE TABLE order_events (order_id INTEGER, status TEXT, event_ts TEXT);\n" +
"INSERT INTO order_events VALUES\n" +
" (1,'created','2024-01-01 10:00'),(1,'paid','2024-01-01 10:05'),(1,'shipped','2024-01-02 09:00'),\n" +
" (2,'created','2024-01-01 11:00'),(2,'cancelled','2024-01-01 12:00'),\n" +
" (3,'created','2024-01-03 08:00'),(3,'paid','2024-01-03 08:10');",
            task: 'Return order_id and its latest status (by event_ts), one row per order.',
            starter: '-- Use ROW_NUMBER() OVER (PARTITION BY ... ORDER BY ... DESC)\nSELECT ...',
            solution:
"SELECT order_id, status\nFROM (\n  SELECT order_id, status,\n         ROW_NUMBER() OVER (PARTITION BY order_id ORDER BY event_ts DESC) AS rn\n  FROM order_events\n) t\nWHERE rn = 1;",
            note: 'Fabric Warehouse is T-SQL and does not support QUALIFY, so you wrap ROW_NUMBER() in a derived table and filter rn = 1. (This runnable engine is generic SQL; the pattern is identical.)',
          },
          a: 'Rank events per order by event_ts DESC with ROW_NUMBER(), then keep rn = 1. In Fabric Warehouse T-SQL there is no QUALIFY, so the derived-table form is the idiomatic way.' },
      ] },
    {
      id: 'fb-sql-gaps', area: 'fb-sql', category: 'Windowing', difficulty: 'advanced',
      title: 'Daily revenue with running total (runnable)',
      scenario: 'Compute daily revenue and a running (cumulative) total over dates.',
      steps: [
        { q: 'Return each day\'s revenue and the running total up to that day.',
          run: {
            title: 'Running total of daily revenue',
            setup:
"CREATE TABLE sales (sale_date TEXT, amount INTEGER);\n" +
"INSERT INTO sales VALUES\n" +
" ('2024-01-01',100),('2024-01-01',50),\n" +
" ('2024-01-02',200),\n" +
" ('2024-01-03',75),('2024-01-03',25);",
            task: 'Return sale_date, that day\'s total revenue, and the cumulative running total ordered by date.',
            starter: '-- GROUP BY the date, then SUM(...) OVER (ORDER BY ...)\nSELECT ...',
            solution:
"SELECT sale_date,\n       SUM(amount) AS day_revenue,\n       SUM(SUM(amount)) OVER (ORDER BY sale_date\n             ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) AS running_total\nFROM sales\nGROUP BY sale_date\nORDER BY sale_date;",
            ordered: true,
            note: 'Standard windowed aggregate; the same SUM() OVER (ORDER BY ...) syntax works in Fabric Warehouse T-SQL.',
          },
          a: 'Aggregate per day with GROUP BY, then apply a windowed SUM over the per-day totals ordered by date for the running total. The nested SUM(SUM(...)) OVER (...) is the idiomatic way to run a window over a grouped aggregate.' },
      ] },
    {
      id: 'fb-sql-dedup-run', area: 'fb-sql', category: 'Deduplication', difficulty: 'intermediate',
      title: 'Deduplicate to the latest row per key (runnable)',
      scenario: 'A staging table has duplicate rows per user_id; keep only the most recent by updated_at.',
      steps: [
        { q: 'Return one row per user_id — the latest by updated_at.',
          run: {
            title: 'Keep latest row per user',
            setup:
"CREATE TABLE stg_users (user_id INTEGER, plan TEXT, updated_at TEXT);\n" +
"INSERT INTO stg_users VALUES\n" +
" (1,'free','2024-01-01'),(1,'pro','2024-02-01'),\n" +
" (2,'free','2024-01-15'),\n" +
" (3,'pro','2024-01-10'),(3,'free','2024-03-01'),(3,'pro','2024-02-01');",
            task: 'Return user_id, plan, updated_at for the latest row per user_id.',
            starter: '-- ROW_NUMBER() partitioned by user_id, newest first\nSELECT ...',
            solution:
"SELECT user_id, plan, updated_at\nFROM (\n  SELECT user_id, plan, updated_at,\n         ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY updated_at DESC) AS rn\n  FROM stg_users\n) t\nWHERE rn = 1;",
            note: 'This deduped set is exactly what you would feed into a T-SQL MERGE upsert in the Fabric Warehouse (shown in the next scenario). No QUALIFY in T-SQL, so use the derived table.',
          },
          a: 'Partition by user_id, order by updated_at DESC, keep rn = 1. This deduped result is the clean source for an idempotent MERGE upsert.' },
      ] },
    {
      id: 'fb-sql-merge', area: 'fb-sql', category: 'Upsert', difficulty: 'advanced',
      title: 'Idempotent MERGE upsert (T-SQL pattern)',
      scenario: 'Upsert the deduped staging rows into a clean dimension in the Fabric Warehouse so re-runs converge.',
      steps: [
        { q: 'Write the T-SQL MERGE that upserts latest-per-key into users_clean.',
          sql:
"WITH stg_latest AS (\n  SELECT user_id, plan, updated_at\n  FROM (\n    SELECT user_id, plan, updated_at,\n           ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY updated_at DESC) AS rn\n    FROM stg_users\n  ) d\n  WHERE rn = 1\n)\nMERGE dbo.users_clean AS tgt\nUSING stg_latest AS src\n  ON tgt.user_id = src.user_id\nWHEN MATCHED AND src.updated_at > tgt.updated_at\n  THEN UPDATE SET tgt.plan = src.plan, tgt.updated_at = src.updated_at\nWHEN NOT MATCHED THEN\n  INSERT (user_id, plan, updated_at)\n  VALUES (src.user_id, src.plan, src.updated_at);",
          a: 'The Fabric Warehouse supports T-SQL MERGE, giving an idempotent upsert: dedup the source to latest-per-key first (a MERGE on duplicate keys is non-deterministic), then update when the source is newer and insert when missing. (MERGE is not run here because the bundled playground is a generic SQL engine; the dedup step is the runnable one.)' },
        { q: 'Why dedup before the MERGE?',
          a: 'MERGE requires at most one source row per target key; if the staging set has duplicates per user_id, the MERGE is non-deterministic (or errors). Deduping to latest-per-key makes it correct and repeatable.' },
      ] },
    {
      id: 'fb-sql-ctas', area: 'fb-sql', category: 'T-SQL', difficulty: 'intermediate',
      title: 'Build a Gold mart with CTAS and understand the limits',
      scenario: 'Materialize a curated aggregate table in the Fabric Warehouse, and know what T-SQL constructs are not supported.',
      steps: [
        { q: 'Create a Gold aggregate table from Silver with CTAS.',
          sql:
"CREATE TABLE dbo.gold_daily_sales AS\nSELECT CAST(order_ts AS DATE) AS sales_date,\n       region,\n       COUNT(*)      AS orders,\n       SUM(amount)   AS revenue\nFROM dbo.silver_orders\nGROUP BY CAST(order_ts AS DATE), region;",
          a: 'CTAS (CREATE TABLE AS SELECT) materializes a Gold mart from Silver. It writes Delta in OneLake like any Warehouse table.' },
        { q: 'What T-SQL surface limitations should you keep in mind in the Warehouse?',
          a: 'The Fabric Warehouse is T-SQL but not full SQL Server: notably no QUALIFY (use a derived table with ROW_NUMBER), and some T-SQL features/constraints differ or are unsupported (e.g. certain constraint enforcement, identity/sequence behaviors, and some data types). It stores Delta in OneLake and shares the engine with the Lakehouse SQL endpoint, which is read-only. Prefer standard set-based T-SQL and verify feature support in docs rather than assuming full parity.' },
      ] },
    {
      id: 'fb-sql-topn', area: 'fb-sql', category: 'Windowing', difficulty: 'intermediate',
      title: 'Top-N per group (runnable)',
      scenario: 'Return the top 2 products by revenue within each category — the classic top-N-per-group.',
      steps: [
        { q: 'Return the top 2 products (by revenue) per category.',
          run: {
            title: 'Top 2 products per category',
            setup:
"CREATE TABLE product_sales (category TEXT, product TEXT, revenue INTEGER);\n" +
"INSERT INTO product_sales VALUES\n" +
" ('Electronics','Earbuds',500),('Electronics','Hub',300),('Electronics','Keyboard',450),\n" +
" ('Home','Lamp',200),('Home','Thermostat',350),('Home','Plug',150);",
            task: 'Return category, product, revenue for the top 2 products by revenue in each category. Order by category, then revenue DESC.',
            starter: '-- ROW_NUMBER() partitioned by category, revenue DESC; keep rn <= 2\nSELECT ...',
            solution:
"SELECT category, product, revenue\nFROM (\n  SELECT category, product, revenue,\n         ROW_NUMBER() OVER (PARTITION BY category ORDER BY revenue DESC) AS rn\n  FROM product_sales\n) t\nWHERE rn <= 2\nORDER BY category, revenue DESC;",
            ordered: true,
            note: 'This runnable engine is generic SQLite. Fabric Warehouse T-SQL is identical except it has no QUALIFY, so you keep the derived-table + WHERE rn <= 2 form (you cannot write QUALIFY rn <= 2).',
          },
          a: 'Rank within each category with ROW_NUMBER() OVER (PARTITION BY category ORDER BY revenue DESC), then keep rn <= 2 in an outer query. In Fabric Warehouse T-SQL there is no QUALIFY, so the derived-table form is the idiomatic top-N-per-group.' },
      ] },
    {
      id: 'fb-sql-islands', area: 'fb-sql', category: 'Windowing', difficulty: 'advanced',
      title: 'Gaps and islands: consecutive-day streaks (runnable)',
      scenario: 'Each user has login dates; find each run of consecutive days (an "island") with its start, end, and length.',
      steps: [
        { q: 'Return each consecutive-day login streak per user.',
          run: {
            title: 'Consecutive login streaks',
            setup:
"CREATE TABLE logins (user_id INTEGER, login_date TEXT);\n" +
"INSERT INTO logins VALUES\n" +
" (1,'2024-01-01'),(1,'2024-01-02'),(1,'2024-01-03'),(1,'2024-01-05'),(1,'2024-01-06'),\n" +
" (2,'2024-01-01'),(2,'2024-01-03');",
            task: 'For each user, return one row per consecutive-day streak: user_id, streak_start (MIN date), streak_end (MAX date), days (count). Order by user_id, streak_start.',
            starter: '-- Trick: (day number) minus ROW_NUMBER() is constant within a consecutive run\nSELECT ...',
            solution:
"SELECT user_id,\n       MIN(login_date) AS streak_start,\n       MAX(login_date) AS streak_end,\n       COUNT(*) AS days\nFROM (\n  SELECT user_id, login_date,\n         CAST(julianday(login_date) AS INTEGER)\n           - ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY login_date) AS grp\n  FROM logins\n) t\nGROUP BY user_id, grp\nORDER BY user_id, streak_start;",
            ordered: true,
            note: 'This runnable engine is generic SQLite, so it uses julianday() for the day number. In Fabric Warehouse T-SQL you would use DATEDIFF(day, 0, login_date) - ROW_NUMBER() OVER (...) — same gaps-and-islands trick, and still no QUALIFY.',
          },
          a: 'The gaps-and-islands trick: within a run of consecutive days, (day number) - (row number ordered by date) is constant, so you group by that difference. Each group is one island; MIN/MAX/COUNT give its start, end and length. In Fabric use DATEDIFF(day, 0, date) for the day number.' },
      ] },
    {
      id: 'fb-sql-upsert-run', area: 'fb-sql', category: 'Upsert', difficulty: 'advanced',
      title: 'Compute the merged (upsert) state (runnable)',
      scenario: 'Given a target dimension and an incoming staging batch, compute the state AFTER an upsert where the source wins for matched keys and new keys are inserted.',
      steps: [
        { q: 'Return the merged state: source rows for matched/new keys, plus unchanged target rows.',
          run: {
            title: 'Merged state after upsert',
            setup:
"CREATE TABLE dim_users (user_id INTEGER, plan TEXT, updated_at TEXT);\n" +
"INSERT INTO dim_users VALUES\n" +
" (1,'free','2024-01-01'),(2,'pro','2024-01-01'),(3,'free','2024-01-01');\n" +
"CREATE TABLE stg_users (user_id INTEGER, plan TEXT, updated_at TEXT);\n" +
"INSERT INTO stg_users VALUES\n" +
" (1,'pro','2024-02-01'),(3,'free','2024-02-01'),(4,'pro','2024-02-01');",
            task: 'Return user_id, plan, updated_at as it would look AFTER upserting stg_users into dim_users (source wins for matched keys; new keys inserted; untouched target rows kept). Order by user_id.',
            starter: '-- Source rows UNION ALL target rows whose key is not in the source\nSELECT ...',
            solution:
"SELECT user_id, plan, updated_at FROM stg_users\nUNION ALL\nSELECT user_id, plan, updated_at FROM dim_users\nWHERE user_id NOT IN (SELECT user_id FROM stg_users)\nORDER BY user_id;",
            ordered: true,
            note: 'The bundled playground is a generic SQLite engine with no MERGE, so this computes the post-upsert state with UNION ALL + an anti-join. In the Fabric Warehouse you would do this directly with T-SQL MERGE (see the reveal) — Fabric supports MERGE.',
          },
          a: 'Portably, the merged state = all source rows UNION ALL the target rows whose key is not in the source. In the Fabric Warehouse you write this as a single T-SQL MERGE: WHEN MATCHED THEN UPDATE, WHEN NOT MATCHED THEN INSERT. Dedup the source to one row per key first, or the MERGE is non-deterministic.' },
        { q: 'What is the equivalent Fabric Warehouse T-SQL?',
          sql:
"MERGE dbo.dim_users AS tgt\nUSING stg_users AS src\n  ON tgt.user_id = src.user_id\nWHEN MATCHED AND src.updated_at >= tgt.updated_at\n  THEN UPDATE SET tgt.plan = src.plan, tgt.updated_at = src.updated_at\nWHEN NOT MATCHED THEN\n  INSERT (user_id, plan, updated_at)\n  VALUES (src.user_id, src.plan, src.updated_at);",
          a: 'Fabric Warehouse supports T-SQL MERGE for an idempotent upsert. Ensure the source has at most one row per key (dedup first), since a MERGE against duplicate keys is non-deterministic.' },
      ] },
    {
      id: 'fb-sql-lag', area: 'fb-sql', category: 'Windowing', difficulty: 'intermediate',
      title: 'Day-over-day change with LAG (runnable)',
      scenario: 'Compute daily revenue and the change versus the previous day.',
      steps: [
        { q: 'Return each day\'s revenue and the day-over-day change.',
          run: {
            title: 'Day-over-day change',
            setup:
"CREATE TABLE sales (sale_date TEXT, amount INTEGER);\n" +
"INSERT INTO sales VALUES\n" +
" ('2024-01-01',100),('2024-01-01',50),\n" +
" ('2024-01-02',200),\n" +
" ('2024-01-03',120);",
            task: 'Return sale_date, day_rev (that day\'s total), and dod_change (day_rev minus the previous day\'s day_rev; NULL for the first day). Order by sale_date.',
            starter: '-- GROUP BY the date, then LAG(day_rev) OVER (ORDER BY sale_date)\nSELECT ...',
            solution:
"SELECT sale_date, day_rev,\n       day_rev - LAG(day_rev) OVER (ORDER BY sale_date) AS dod_change\nFROM (\n  SELECT sale_date, SUM(amount) AS day_rev\n  FROM sales\n  GROUP BY sale_date\n) t\nORDER BY sale_date;",
            ordered: true,
            note: 'LAG() OVER (ORDER BY ...) works the same in Fabric Warehouse T-SQL; the runnable engine is generic SQLite.',
          },
          a: 'Aggregate to per-day totals first, then LAG(day_rev) OVER (ORDER BY sale_date) gives the previous day\'s value; subtract for the day-over-day delta (NULL on the first day). Identical syntax in Fabric Warehouse T-SQL.' },
      ] },
  ]);

  /* ---- traps: more Fabric misconceptions ---- */
  (function () {
    const mk = (id, category, difficulty, title, myth, whyWrong, correct, interviewSafe) =>
      ({ id, area: 'fb-traps', category, difficulty, title, myth, whyWrong, correct, interviewSafe });
    SE.register('fb-traps', [
      mk('fb-tr-throttle-fail', 'Capacity', 'intermediate', 'Overloading a capacity fails instantly',
        'If you exceed your capacity, requests just fail right away.',
        'It ignores smoothing and the staged nature of throttling.',
        'Fabric smooths usage over time and carries overage forward; only sustained overload leads to throttling, which first delays, then rejects interactive requests, before affecting background work.',
        '"Fabric smooths usage and throttles in stages — short spikes are absorbed, sustained overload delays then rejects interactive requests first, so it is not an instant hard fail."'),
      mk('fb-tr-mirror-copy', 'Ingestion', 'intermediate', 'Mirroring and shortcuts are the same thing',
        'Mirroring and shortcuts both just reference external data.',
        'It conflates a reference (shortcut) with a CDC replica (mirroring).',
        'A shortcut references data in place with no copy; mirroring replicates a source into OneLake as near-real-time Delta via CDC — a managed copy, not a pointer.',
        '"A shortcut is a no-copy pointer to data that lives elsewhere; mirroring is a CDC replica that lands the source in OneLake as near-real-time Delta — different tools for different needs."'),
      mk('fb-tr-vorder-free', 'Performance', 'intermediate', 'V-Order makes any table fast automatically',
        'Turn on V-Order and performance is handled.',
        'It ignores small files, model size, and guardrails.',
        'V-Order is a write-time Parquet optimization that helps reads, but you still need compaction (small-file problem), sensible partitioning, and to stay within Direct Lake guardrails.',
        '"V-Order helps reads, but it is not magic — I still compact small files, partition sensibly, and size the SKU so the model stays within Direct Lake guardrails."'),
      mk('fb-tr-f64-free', 'Capacity', 'beginner', 'Any Fabric capacity lets free users view content',
        'As long as there is a capacity, Free/Pro users can consume Power BI content.',
        'It overlooks the F64 threshold for free-viewer consumption.',
        'Broad free-viewer consumption of Power BI content requires an F64-or-higher capacity (the P1 equivalent); smaller capacities do not grant it.',
        '"Free users can consume Power BI content when it is on an F64-or-higher capacity (the P1 equivalent) — smaller SKUs do not unlock that."'),
      mk('fb-tr-onelake-many', 'OneLake', 'beginner', 'Each workspace has its own data lake',
        'Every workspace gets a separate storage lake.',
        'It misses that OneLake is one logical lake per tenant.',
        'OneLake is a single, tenant-wide logical lake; workspaces organize items within it, but there is one lake, enabling one-copy sharing across engines.',
        '"OneLake is one logical lake for the whole tenant — workspaces organize items inside it, which is what makes one-copy data across Spark, T-SQL, and Direct Lake possible."'),
    ]);
  })();
})();
