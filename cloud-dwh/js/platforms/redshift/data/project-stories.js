/* ============================================================
   Project Stories (STAR) — Redshift. Turn the hands-on projects
   into spoken, first-person interview narratives: résumé bullet ->
   30s -> 2-min -> senior deep-dive, anchored with concrete numbers,
   plus the speakable reference architecture and follow-up landmines.

   Numbers are ILLUSTRATIVE templates to adapt to your real work.
   Rendered by CDWH.InterviewModule. Exposes:
     window.CDWH.P.redshift.projectStories
   ============================================================ */
(function () {
  'use strict';
  const P = (window.CDWH = window.CDWH || {}).P.redshift;
  const sql = (text, label) => ({ text: text, lang: 'sql', label: label });

  P.projectStories = {
    hero: {
      eyebrow: 'Interview · Masterclass',
      title: 'Project Stories (STAR)',
      subtitle: 'The difference between "I know Redshift" and "I built this." Three end-to-end projects turned into first-person narratives you can speak — Situation, Task, Action, Result — with a résumé-bullet → 30-second → 2-minute → senior-deep-dive ladder, anchored by concrete numbers, and the follow-up landmines an interviewer will drop.',
    },

    tabs: [
      /* ---------------- Tab 1: how to tell it ---------------- */
      {
        label: '🧭 How to tell it',
        kind: 'blocks',
        blocks: [
          { t: 'callout', tag: '⚠️ Honesty first', html: 'These are **worked-example templates** built from the hands-on projects in this app, and **every metric in them is ILLUSTRATIVE**. Adapt them to work *you actually did* and swap in *your real numbers*. Never claim a project you did not build or a number you cannot defend — a good interviewer unravels a fabricated story in two follow-ups. Use these to learn the *shape* of a credible answer, not to recite figures.' },
          { t: 'callout', tag: '🎤 What an interviewer is actually testing', html: 'Not "do you know the feature" — they know you can read docs. They are testing whether you made *decisions*: why this distribution key, what broke, what you measured, what you’d change. Decisions + numbers + a failure you fixed = "this person operated it."' },
          {
            t: 'card', icon: '🪜', title: 'The answer ladder', tag: 'structure every story',
            body: ['Have four depths ready for every project and let the interviewer pull you down the ladder. Start shallow; go deep only when they probe.'],
            points: [
              '**Résumé bullet** — one line, outcome-first, with a number. The hook.',
              '**30 seconds** — Situation + what you built + the headline result. Your default opener.',
              '**2 minutes** — the full STAR: the problem, your key decisions, the result with metrics.',
              '**Senior deep-dive** — the trade-offs, the thing that broke, what you monitored, what you’d do differently. This is where offers are won.',
            ],
            interview: 'Candidates who dump the 2-minute version on "tell me about yourself" bury the signal. Lead with the 30-second hook and let them ask for depth — it shows judgement.',
          },
          {
            t: 'card', icon: '🔢', title: 'The numbers that make it believable', tag: 'anchor everything (ILLUSTRATIVE)',
            body: ['Vague stories sound studied; specific ones sound lived. Keep a few *real* numbers per project in your head — and remember the figures printed in these templates are placeholders.'],
            points: [
              'Volume: rows/day, file sizes, table sizes (e.g. "~40M event rows/day, ~250 MB Parquet files").',
              'Shape: node type/count or RPU, distribution/sort keys and why.',
              'Freshness/SLA: "15-minute freshness target", "hourly batch COPY", "streaming ingestion".',
              'Before/after: "runtime 22 min → 3 min after fixing DS_DIST_BOTH", "cost down ~35% moving cold data to Spectrum".',
            ],
            gotchas: ['Do not invent precise numbers you cannot defend — if pressed "how did you measure that?" you must have an answer (SYS_QUERY_HISTORY, SVV_TABLE_INFO, the bill).'],
            interview: 'A number you can explain the *source* of ("I pulled it from SYS_QUERY_HISTORY") beats a rounder, bigger number you cannot.',
          },
          {
            t: 'card', icon: '🧩', title: 'STAR, tuned for data engineering', tag: 'the template',
            body: ['Situation = the business problem and constraints. Task = what you specifically owned. Action = the design decisions and how you built it. Result = the measured outcome, plus what you learned.'],
            points: [
              'Spend most of the time on **Action** (decisions) and **Result** (numbers) — that is the signal.',
              'Always include one "and then it broke / we found an issue, here is how I handled it" — resilience is what seniors are hired for.',
            ],
            interview: 'End a story on a result and a reflection ("if I rebuilt it today I’d use a materialized view with AUTO REFRESH for the silver aggregates") — it shows you keep thinking after shipping.',
          },
        ],
      },

      /* ---------------- Tab 2: reference architecture ---------------- */
      {
        label: '🏛️ Reference architecture',
        kind: 'blocks',
        blocks: [
          { t: 'callout', tag: '🏛️ One architecture you can draw on a whiteboard', html: 'Most "design a Redshift analytics platform" questions want this shape: S3 as the lake, COPY into RA3, Spectrum for cold history, and workload isolation for BI. Learn to draw and narrate it end-to-end; every project below is an instance of it.' },
          {
            t: 'chain',
            nodes: [
              { role: 'SOURCE', icon: '🗃️', name: 'Source systems', one: 'OLTP, SaaS, events', what: 'Aurora/RDS, APIs, Kinesis/Kafka, files landing in S3.' },
              { role: 'LAND', icon: '📥', name: 'S3 → RAW', one: 'bronze', what: 'Parquet in S3; COPY (split files) or streaming ingestion into untouched staging tables.' },
              { role: 'CLEAN', icon: '🧼', name: 'STAGING', one: 'silver', what: 'Typed, deduped, conformed. MERGE/upsert from staging; dbt models.' },
              { role: 'MODEL', icon: '⭐', name: 'MARTS', one: 'gold', what: 'Dimensional star; DISTKEY the big fact, SORTKEY the date filter, ALL the small dims.' },
              { role: 'SERVE', icon: '📊', name: 'BI / share', one: 'consume', what: 'Dashboards (MVs + result cache), datashares to other accounts, Spectrum for cold history.' },
            ],
          },
          {
            t: 'card', icon: '🗂️', title: 'Hot vs cold — the Redshift-native tiering', tag: 'narrate the lake + warehouse',
            body: ['The signature Redshift design decision is tiering storage: keep hot data in RA3 managed storage for speed, and leave cold history in S3 queried in place via Spectrum — one copy, scanned only when needed.'],
            points: [
              'RAW/staging = load-once landing you can replay from (immutable).',
              'Hot marts in RA3 managed storage — RA3 decouples compute from storage so you size compute independently.',
              'Cold history (years of raw events) stays as partitioned Parquet in S3, read through Spectrum external tables and joined to hot local tables.',
            ],
            interview: 'Being able to say *why* you tier — "we only kept 90 hot days local and read 5 years of cold history via Spectrum, paying per TB scanned instead of storing it twice" — is the senior framing.',
          },
          {
            t: 'card', icon: '🎛️', title: 'Ingestion & orchestration', tag: 'how it runs',
            body: ['Name your options and when each fits: bulk COPY from S3 (split files for parallelism), streaming ingestion from Kinesis/Kafka for low latency, Zero-ETL from Aurora for CDC without pipelines, and dbt/Airflow/Step Functions for scheduling.'],
            points: [
              'Bulk batch → COPY the S3 prefix, files split to a multiple of the slice count.',
              'Low latency → streaming ingestion (materialized view over a Kinesis/MSK stream).',
              'Operational CDC with no pipeline to maintain → Zero-ETL integration from Aurora/RDS.',
              'SQL transforms with tests/lineage → dbt (runs the SQL in Redshift); cross-system scheduling → Airflow / Step Functions.',
            ],
            interview: 'The trap question is "COPY or streaming?" — answer by latency and shape: COPY for big batch throughput, streaming ingestion when you need seconds-fresh data, Zero-ETL when the source is Aurora and you don’t want to own a CDC pipeline.',
          },
          {
            t: 'card', icon: '🌱', title: 'Environments, git & CI/CD', tag: 'the strongest "we operated this" tell',
            body: ['Dev/test/prod separation, git-backed SQL/dbt, and a deploy pipeline are what most "studied-only" candidates cannot speak to. Snapshots (and the data APIs) are the Redshift-native way to stand up a realistic dev environment.'],
            points: [
              'Restore a snapshot (or a table-level restore) into a dev cluster to develop/test against real-shaped data.',
              'SQL/dbt models in git; CI runs dbt build + tests on each PR; merge deploys to prod.',
              'Use the Data API / Query Editor v2 for scripted, credential-free automation in CI.',
            ],
            code: sql(
`-- stand up dev from a prod snapshot (console/CLI), then test dbt against it.
-- restore a single table in place without a full cluster restore:
RESTORE TABLE analytics.fact_watch_dev
FROM 'rs-snapshot-2026-11-18'
DATABASE 'analytics' SCHEMA 'analytics' TABLE 'fact_watch';`, 'Snapshot-based dev/test'),
            interview: 'Dropping "we restored a recent snapshot into a dev cluster and gated merges on dbt tests in CI" is one of the clearest signals you have shipped in a real team.',
          },
          {
            t: 'card', icon: '✅', title: 'Data quality & monitoring', tag: 'trust the data',
            body: ['Tests and reconciliation turn "it ran" into "it is correct". Pair dbt tests (or custom checks) with source-vs-target reconciliation and load-error monitoring.'],
            points: [
              'dbt tests: unique, not_null, relationships, accepted-values — run in CI and on every build.',
              'Reconciliation: compare source vs target counts after each load; fail loudly on a mismatch.',
              'Load health: COPY with MAXERROR 0 in prod and alert on STL_LOAD_ERRORS / SYS_LOAD_HISTORY (see the Observability module).',
            ],
            interview: 'Saying "I COPY with MAXERROR 0 and reconcile loaded_rows against the source count, failing the run on any gap" shows you have been burned by silent under-loading — which only happens if you have run pipelines.',
          },
        ],
      },

      /* ---------------- Tab 3: Story 1 ---------------- */
      {
        label: '📦 Story 1 · Batch DW',
        kind: 'blocks',
        blocks: [
          { t: 'callout', tag: '📦 Archetype: S3 batch ingestion → star schema on RA3', html: 'The "I built our first real warehouse on Redshift" story. Maps to the *DW from Raw Files* project. **All numbers below are ILLUSTRATIVE** — adapt the specifics to your own build.' },
          {
            t: 'story',
            title: 'S3 Parquet → dimensional warehouse on RA3',
            stack: 'COPY · RA3 · DISTKEY/SORTKEY · MERGE',
            oneLiner: 'Stood up a streaming-media analytics company’s first Redshift warehouse: S3 Parquet drops → COPY into RA3 → staging → a playback star feeding BI.',
            resumeBullet: 'Built an Amazon Redshift (RA3) warehouse ingesting ~40M playback events/day from S3, cutting analyst reporting latency from next-day to ~15 minutes. (ILLUSTRATIVE numbers.)',
            situation: 'A streaming-media company had playback/title/user data landing as hourly Parquet drops in S3, with analysts stitching it in notebooks — numbers were a day late and often disagreed.',
            task: 'I owned the ingestion + modeling layer: load the files reliably, model a playback star, and give the business a trustworthy same-day view on RA3.',
            actions: [
              'Used an IAM role (no keys in SQL) and COPY from the S3 prefix, splitting input into many evenly sized files — a multiple of the slice count — so every slice loaded in parallel.',
              'Loaded into immutable RAW/staging tables with `MAXERROR 0` in prod so a malformed file fails loudly instead of under-loading.',
              'Modeled a line-grain `fact_watch` with `DISTKEY` on the dominant join column and `SORTKEY` on `watch_date`; replicated small `dim_title`/`dim_user` with `DISTSTYLE ALL`.',
              'Applied incremental upserts with a staging table + native `MERGE` (idempotent on re-run).',
              'Right-sized by reading EXPLAIN and SVL_QUERY_SUMMARY — fixed a DS_DIST_BOTH join that was spilling before touching node count.',
            ],
            results: [
              'Analyst reporting went from next-day to a ~15-minute freshness SLA. (ILLUSTRATIVE.)',
              'A reconciliation check (source rows vs loaded_rows) catches partial loads before they reach dashboards.',
              'Idempotent re-runs: replaying an hour’s files does not duplicate rows (staging + keyed MERGE).',
            ],
            numbers: [
              ['Volume', '~40M events/day, ~250 MB Parquet/file (ILLUSTRATIVE)'],
              ['Shape', 'fact DISTKEY on join col, SORTKEY watch_date, dims ALL'],
              ['Freshness', 'next-day → ~15 min (ILLUSTRATIVE)'],
              ['Load safety', 'MAXERROR 0 + row-count reconciliation'],
            ],
            code: sql(
`COPY analytics.stg_watch
FROM 's3://lake/raw/watch/dt=2026-11-18/'
IAM_ROLE 'arn:aws:iam::123:role/redshift-copy'
FORMAT AS PARQUET
MAXERROR 0;                      -- fail loudly in prod

-- reconcile before publishing
SELECT (SELECT COUNT(*) FROM analytics.stg_watch)                 AS loaded,
       (SELECT SUM(loaded_rows) FROM sys_load_history
        WHERE table_name='stg_watch'
          AND start_time >= DATEADD('hour',-1,GETDATE()))         AS reported;`, 'Parallel COPY + reconcile'),
            thirty: 'I built a streaming-media company’s first Redshift warehouse — hourly S3 Parquet drops loaded with split-file COPY into RA3, cleaned in staging, modeled as a playback star with a DISTKEY on the join column and a SORTKEY on watch_date, and kept fresh with a MERGE upsert. Reporting went from next-day to about 15-minute freshness. (Figures illustrative.)',
            two: 'The company had playback data landing as hourly Parquet files in S3 and analysts reconciling it by hand — a day late and inconsistent. I owned ingestion and modeling on RA3. I used an IAM role so no credentials lived in SQL, and COPYed the S3 prefix with the input split into many evenly sized files (a multiple of the slice count) so every slice loaded in parallel. I loaded into immutable staging with MAXERROR 0 so a bad file fails loudly, then built a line-grain fact_watch distributed on the dominant join key and sorted on watch_date, with small dimensions replicated DISTSTYLE ALL. I applied incremental upserts with a staging table plus native MERGE, and added a loaded-rows reconciliation so partial loads never reach dashboards. I right-sized from the plan — EXPLAIN showed a DS_DIST_BOTH join spilling, which I fixed with matching DISTKEYs before adding any nodes. Result: a ~15-minute freshness SLA instead of next-day, with idempotent re-runs. (Numbers illustrative.)',
            senior: 'The key decisions: split-file COPY for parallelism; DISTKEY/SORTKEY chosen for the dominant join and date filter; DISTSTYLE ALL for the small dims; MAXERROR 0 over a tolerant load because silent under-loading had already burned the team. What broke early: a timestamp-format drift in one feed was rejecting ~2% of rows under a tolerant MAXERROR — I found it in STL_LOAD_ERRORS, fixed the file spec, and set MAXERROR 0 in prod. If I rebuilt it today I’d add a materialized view with AUTO REFRESH for the heaviest dashboard aggregate and let Automatic Table Optimization manage the keys where I was unsure.',
            landmines: [
              '"How do you know you didn’t drop rows?" → STL_LOAD_ERRORS / SYS_LOAD_HISTORY error counts + source/target reconciliation.',
              '"Why was COPY slow at first?" → one big file pins the load to one slice; split into many even files, a multiple of the slice count.',
              '"How is it idempotent?" → staging + keyed MERGE; a blind append or re-COPY would duplicate.',
              '"Why those keys?" → DISTKEY on the dominant join avoids DS_DIST_BOTH; SORTKEY on watch_date drives zone-map pruning for the date filter.',
            ],
          },
        ],
      },

      /* ---------------- Tab 4: Story 2 ---------------- */
      {
        label: '🔀 Story 2 · Skew fix',
        kind: 'blocks',
        blocks: [
          { t: 'callout', tag: '🔀 Archetype: diagnose + fix distribution skew', html: 'The "I understand MPP physics" story. Maps to the *Query Optimization / Failure* labs. This is where Redshift-specific depth shows. **Numbers are ILLUSTRATIVE.**' },
          {
            t: 'story',
            title: 'Kill distribution skew on the central fact',
            stack: 'MPP · DISTKEY redesign · EXPLAIN · SVV_TABLE_INFO',
            oneLiner: 'Turned a cluster that behaved like a single node — one slice pinned at 100% — back into a balanced MPP system by redesigning the fact table’s distribution key.',
            resumeBullet: 'Diagnosed and fixed distribution skew on a 2B-row Redshift fact table, cutting the core dashboard query from ~22 min to ~3 min with no change to node count. (ILLUSTRATIVE numbers.)',
            situation: 'The central playback fact had been distributed on a low-cardinality column (device_type), so one slice held most of the rows. Monitoring showed one slice pinned at 100% while the rest idled, and the morning dashboards timed out.',
            task: 'Find why a large cluster performed like a single node and remediate it without just throwing hardware at the problem.',
            actions: [
              'Confirmed skew in SVV_TABLE_INFO — a high `skew_rows` ratio on the fact and a hot slice in the per-slice row counts.',
              'Read EXPLAIN on the dashboard query: the fact→dimension join showed DS_DIST_BOTH and a disk-based (spilling) hash step.',
              'Re-distributed the fact on a high-cardinality, evenly spread join column (user_id), and set matching DISTKEYs so the join co-located (DS_DIST_NONE).',
              'Replicated the small dimensions with DISTSTYLE ALL to remove their redistribution entirely.',
              'VACUUM + ANALYZE after the rebuild, then verified skew_rows ≈ 1.0 and the plan showed no spill.',
            ],
            results: [
              'Core dashboard query dropped from ~22 min to ~3 min — same node count. (ILLUSTRATIVE.)',
              'The spilling hash step disappeared; the join went DS_DIST_BOTH → DS_DIST_NONE.',
              'Per-slice work balanced, restoring the MPP parallelism advantage.',
            ],
            numbers: [
              ['Table', '~2B rows, skew_rows 6.x → ~1.0 (ILLUSTRATIVE)'],
              ['Plan', 'DS_DIST_BOTH + disk-based hash → DS_DIST_NONE, no spill'],
              ['Runtime', '~22 min → ~3 min, no resize (ILLUSTRATIVE)'],
              ['Keys', 'fact DISTKEY user_id; small dims DISTSTYLE ALL'],
            ],
            code: sql(
`-- confirm the skew
SELECT "table", ROUND(skew_rows,2) AS skew, unsorted, stats_off, tbl_rows
FROM   svv_table_info WHERE "table" = 'fact_watch';

-- rebuild with an even, high-cardinality DISTKEY matching the join
CREATE TABLE analytics.fact_watch_new
  DISTKEY (user_id)
  SORTKEY (watch_date)
AS SELECT * FROM analytics.fact_watch;
-- (swap in place, then) VACUUM + ANALYZE and re-check EXPLAIN for DS_DIST_NONE.`, 'Diagnose skew, rebuild DISTKEY'),
            thirty: 'A 2-billion-row fact had been distributed on a low-cardinality column, so one slice held most rows and the cluster behaved like a single node. I confirmed it with SVV_TABLE_INFO skew, saw DS_DIST_BOTH plus a spill in EXPLAIN, and re-distributed the fact on an even high-cardinality join key with the dims replicated ALL. The dashboard went from about 22 minutes to 3 with no resize. (Numbers illustrative.)',
            two: 'Our morning dashboards were timing out, and monitoring showed one slice pinned at 100% while the rest idled — the classic MPP skew symptom. I confirmed it in SVV_TABLE_INFO: the fact’s skew_rows was far above 1.0 because it had been distributed on device_type, a low-cardinality column. EXPLAIN on the dashboard query showed the fact→dimension join as DS_DIST_BOTH with a disk-based hash step, so it was both skewed and redistributing. I re-distributed the fact on user_id — high cardinality and evenly spread — and set matching DISTKEYs so the join co-located to DS_DIST_NONE, then replicated the small dimensions DISTSTYLE ALL. After a VACUUM and ANALYZE I verified skew_rows near 1.0 and no spill in the plan. The query dropped from ~22 minutes to ~3 with the same node count, because the fix restored balanced parallelism instead of buying more of it. (Figures illustrative.)',
            senior: 'The physics: MPP throughput is gated by the slowest slice, so a lopsided DISTKEY turns an N-node cluster into effectively one node for that table. Two things were compounding — skew (one hot slice) and redistribution (DS_DIST_BOTH), and the spill was a symptom of both. I chose user_id because it’s the dominant join key AND evenly distributed; a table has only one DISTKEY, so you optimize it for the biggest join. The guardrail I added: monitor skew_rows on large tables, and where no single join key dominates, let Automatic Table Optimization / AUTO distribution adapt rather than guessing. If user_id had been skewed too, EVEN distribution plus ALL dims would have been the safer default.',
            landmines: [
              '"Why not just add nodes?" → skew means one slice does the work; more nodes don’t help until distribution is balanced.',
              '"How did you confirm skew vs a slow query?" → SVV_TABLE_INFO.skew_rows + a hot slice; EXPLAIN DS_DIST_BOTH; is_diskbased step.',
              '"Why user_id?" → high cardinality, even spread, and it’s the dominant join key — a table has one DISTKEY.',
              '"What if the join key is also skewed?" → EVEN/AUTO distribution and DISTSTYLE ALL for small dims, accepting some redistribution.',
            ],
          },
        ],
      },

      /* ---------------- Tab 5: Story 3 ---------------- */
      {
        label: '⚡ Story 3 · Tiering + sharing',
        kind: 'blocks',
        blocks: [
          { t: 'callout', tag: '⚡ Archetype: Spectrum tiering + datashare, cost-aware', html: 'The "I built low-cost, well-isolated" story. Combines Spectrum cold tiering, concurrency scaling, and a cross-account datashare. **Numbers are ILLUSTRATIVE** — adapt to your real work.' },
          {
            t: 'story',
            title: 'Hot RA3 + cold Spectrum, shared to finance',
            stack: 'Spectrum · concurrency scaling · datashare · WLM',
            oneLiner: 'Cut warehouse storage and keep BI responsive by tiering 5 years of cold history into S3/Spectrum, absorbing the 9am burst with concurrency scaling, and sharing curated tables to finance with a datashare — no copies.',
            resumeBullet: 'Tiered 5 years of cold event history to S3 + Redshift Spectrum (hot 90 days on RA3), cut warehouse storage ~35%, and served another AWS account via a read-only datashare with zero ETL. (ILLUSTRATIVE numbers.)',
            situation: 'The warehouse was storing years of rarely queried raw history on expensive local storage, dashboards slowed every morning under concurrent load, and a separate finance AWS account kept asking for CSV extracts of curated tables.',
            task: 'Reduce storage cost, keep BI fast during bursts, and give finance governed read access — without duplicating data or standing up new pipelines.',
            actions: [
              'Kept the hot 90 days in RA3 managed storage; moved cold history to partitioned Parquet in S3 and exposed it via Spectrum external tables, joinable to hot local tables.',
              'Enabled concurrency scaling on the BI queue so the 9am burst is absorbed by transient clusters (daily free credits often cover it).',
              'Isolated ETL from BI with separate WLM queues so loads never starve dashboards.',
              'Added materialized views (AUTO REFRESH) for the heaviest repeated aggregates; result caching serves identical repeats instantly.',
              'Published a datashare of exactly the curated tables to the finance account — live, read-only, their own compute, no copies.',
            ],
            results: [
              'Warehouse storage down ~35% by not storing cold history twice. (ILLUSTRATIVE.)',
              'Morning dashboard queue waits effectively eliminated during the burst.',
              'Finance queries curated data live with no ETL and no CSV hand-offs.',
            ],
            numbers: [
              ['Tiering', 'hot 90 days RA3; 5 yrs cold via Spectrum (ILLUSTRATIVE)'],
              ['Storage', '~35% lower warehouse storage (ILLUSTRATIVE)'],
              ['Bursts', 'concurrency scaling on the BI queue'],
              ['Sharing', 'cross-account datashare, read-only, no copies'],
            ],
            code: sql(
`-- cold history in place via Spectrum, joined to hot local data
SELECT h.title_id, SUM(h.minutes) AS mins
FROM   analytics.fact_watch h                    -- hot, local (RA3)
JOIN   spectrum.watch_archive a                  -- cold, S3 Parquet
       ON a.title_id = h.title_id
WHERE  a.dt >= '2021-01-01'
GROUP  BY h.title_id;

-- cross-account read-only share (producer side)
CREATE DATASHARE finance_share;
ALTER  DATASHARE finance_share ADD SCHEMA analytics;
ALTER  DATASHARE finance_share ADD TABLE analytics.dim_title, analytics.fact_watch;`, 'Spectrum tiering + datashare'),
            thirty: 'I tiered storage: hot 90 days on RA3, five years of cold history as partitioned Parquet in S3 read through Spectrum and joined to hot tables. I absorbed the morning burst with concurrency scaling, isolated ETL from BI with WLM queues, and shared curated tables to the finance account with a read-only datashare — no copies. Warehouse storage dropped about 35%. (Numbers illustrative.)',
            two: 'We were paying to store years of rarely queried history on local warehouse storage, dashboards slowed every morning, and finance kept asking for CSV extracts. I kept only the hot 90 days in RA3 managed storage and moved cold history to partitioned Parquet in S3, exposed via Spectrum external tables so analysts could still join it to hot local data — we pay per TB scanned instead of storing it twice. I enabled concurrency scaling on the BI queue so the 9am burst goes to transient clusters, with daily free credits often covering it, and isolated ETL onto its own WLM queue so loads don’t starve dashboards. For the repeated heavy aggregates I added materialized views with AUTO REFRESH, and result caching handles identical repeats. Finally I replaced the CSV hand-offs with a cross-account datashare of exactly the curated tables — finance queries them live and read-only with their own compute. Net: ~35% less warehouse storage, no morning queueing, and governed sharing with zero ETL. (Figures illustrative.)',
            senior: 'The cost and isolation wins people miss: Spectrum only pays off if the S3 data is partitioned and columnar — unpartitioned Parquet makes Spectrum scan everything, so partition pruning is the whole game. Concurrency scaling mainly helps read queries and has daily free credits, so it beats a permanent resize for a short burst. The datashare gives live read-only access without copies and keeps the consumer’s compute isolated from ours. The trade-off I’d flag: Spectrum is for cold, infrequently joined data — anything hot and frequently joined belongs local, because remote scan latency and per-TB cost add up fast if you over-use it.',
            landmines: [
              '"When does Spectrum lose to loading?" → hot, frequently joined data is faster/cheaper local; Spectrum is for cold, rarely queried history.',
              '"What makes Spectrum cheap?" → partitioned, columnar Parquet so it prunes partitions and scans fewer TB; unpartitioned data scans everything.',
              '"Why concurrency scaling over a bigger cluster?" → it absorbs a short burst with free daily credits; a permanent resize pays for peak all day.',
              '"Why a datashare over an extract?" → live, read-only, isolated compute, no stale copies or ungoverned CSVs.',
            ],
          },
        ],
      },

      /* ---------------- Tab 6: Q&A ---------------- */
      {
        label: '💬 Interview Q&A',
        kind: 'qa',
        editKey: 'rs-stories',
        groups: [
          {
            group: 'Telling the story',
            items: [
              { q: '"Tell me about a data pipeline you built on Redshift."', a: 'Lead with the 30-second hook: the business problem, what you built (S3 → COPY → RA3 → staging → marts, how it’s orchestrated), and the headline result with a number. Then let them pull you deeper. Spend your time on decisions (why these distribution/sort keys) and results (measured outcomes), and include one thing that broke and how you handled it.', difficulty: 'core' },
              { q: 'How do you make a project answer sound hands-on, not studied?', a: 'Decisions + numbers + a failure. Name the choices (DISTKEY on the join key, MAXERROR 0, split-file COPY) and why, anchor with real numbers whose source you can explain (SYS_QUERY_HISTORY, SVV_TABLE_INFO, the bill), and tell one incident you diagnosed and fixed with the system views.', difficulty: 'intermediate' },
              { q: 'What if they ask about something you didn’t do?', a: 'Be honest — say what you did and didn’t own, then show you understand the part you didn’t do. Fabricating unravels under follow-ups; demonstrating sound judgement about the gap is itself a good signal. (And never recite the illustrative numbers from a template as if they were yours.)', difficulty: 'core' },
            ],
          },
          {
            group: 'Architecture decisions',
            items: [
              { q: 'Why keep hot data in RA3 but cold history in Spectrum?', a: 'RA3 managed storage is fast and decouples compute from storage, but storing years of rarely queried data there is wasteful. Cold history as partitioned Parquet in S3, read via Spectrum, is paid per TB scanned and still joins to hot local tables — one copy, scanned only when needed. Hot, frequently joined data stays local for speed.', difficulty: 'core' },
              { q: 'COPY, streaming ingestion, or Zero-ETL?', a: 'By latency and source. Bulk batch → COPY the S3 prefix with split files for parallelism. Seconds-fresh data → streaming ingestion (a materialized view over Kinesis/MSK). Operational CDC from Aurora/RDS with no pipeline to maintain → a Zero-ETL integration.', difficulty: 'intermediate' },
              { q: 'How do you run dev/test/prod on Redshift?', a: 'Restore a recent snapshot (or a specific table) into a dev cluster to develop and run dbt tests against real-shaped data. Keep SQL/dbt in git; CI runs dbt build + tests on each PR; merge deploys to prod. Use the Data API / Query Editor v2 for credential-free automation.', difficulty: 'advanced' },
            ],
          },
          {
            group: 'Correctness & operations',
            items: [
              { q: 'How do you guarantee you didn’t silently drop rows on load?', a: 'Use MAXERROR 0 in prod so a bad file fails instead of under-loading, check STL_LOAD_ERRORS / SYS_LOAD_HISTORY for rejected rows, and reconcile source vs loaded_rows before publishing. A tolerant MAXERROR can under-load for days unnoticed.', difficulty: 'core' },
              { q: 'How is your incremental load idempotent?', a: 'Load to a staging table, then native MERGE into the target (matched → update, unmatched → insert), deduped to the latest row per key first. The older equivalent is a transactional DELETE-then-INSERT. A blind append or re-COPY of the same files would duplicate.', difficulty: 'intermediate' },
              { q: 'Tell me about a time a Redshift pipeline / query broke.', a: 'Good template (adapt with your own numbers): the morning dashboard timed out; SVV_TABLE_INFO showed high skew_rows on the fact and EXPLAIN showed DS_DIST_BOTH with a disk-based hash. The fact was distributed on a low-cardinality column. I re-distributed on the even, high-cardinality join key with dims DISTSTYLE ALL, VACUUM/ANALYZE, verified DS_DIST_NONE and no spill — runtime fell sharply with no resize. Shows diagnosis + a durable fix.', difficulty: 'advanced' },
            ],
          },
        ],
      },
    ],
  };
})();
