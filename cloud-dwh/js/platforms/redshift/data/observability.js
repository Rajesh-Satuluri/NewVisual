/* ============================================================
   Observability & Diagnosis (Redshift) — content model.
   How you FIND a problem in Amazon Redshift (not just fix a named
   one): where the truth lives (STL/SVL/SVV + SYS_* views), the
   view cookbook, reading an EXPLAIN / query plan, and the
   guardrails that stop problems recurring.

   Rendered by CDWH.InterviewModule. Exposes:
     window.CDWH.P.redshift.observability
   ============================================================ */
(function () {
  'use strict';
  const P = (window.CDWH = window.CDWH || {}).P.redshift;

  const sql = (text, label) => ({ text: text, lang: 'sql', label: label });

  P.observability = {
    hero: {
      eyebrow: 'Operate · Interview Masterclass',
      title: 'Observability & Diagnosis',
      subtitle: 'The skill that separates "I read the docs" from "I ran this in production": knowing where the truth lives in Redshift, writing the query that FINDS the skewed table or the spilling step, and reading an EXPLAIN plan. Every recipe here is a query you can actually run.',
    },

    tabs: [
      /* ---------------- Tab 1: where to look ---------------- */
      {
        label: '🧭 Where to look',
        kind: 'blocks',
        blocks: [
          { t: 'callout', tag: '🧭 Three families of system views', html: 'Redshift exposes its internals through system tables and views. Interviewers probe whether you know **which family answers which question** — and that the newer `SYS_*` views are the forward-looking, provisioned-and-serverless unified surface. Answer that cleanly and you sound like an operator.' },
          {
            t: 'table',
            title: 'STL vs SVL vs SVV vs SYS_*',
            head: ['Family', 'What it is', 'Use it for'],
            rows: [
              ['`STL_*`', 'System **logs** — a historical record persisted from query execution (e.g. `STL_QUERY`, `STL_ALERT_EVENT_LOG`, `STL_WLM_QUERY`, `STL_LOAD_ERRORS`). Retained a few days.', 'What *happened*: a past query, an alert the planner raised, a load error, WLM queue/exec time.'],
              ['`SVL_*`', 'System **views** that join/summarize the logs for convenience (e.g. `SVL_QUERY_REPORT`, `SVL_QUERY_SUMMARY`, `SVL_QUERY_METRICS`).', 'Per-step detail of one query: rows, bytes, and which step spilled (`is_diskbased`).'],
              ['`SVV_*`', 'System views over the current **catalog/state** (e.g. `SVV_TABLE_INFO`, `SVV_DISKUSAGE`, `SVV_EXTERNAL_TABLES`).', 'What *is*: table skew, unsorted %, stats staleness, encoding, size — right now.'],
              ['`SYS_*`', 'The **unified monitoring** views (e.g. `SYS_QUERY_HISTORY`, `SYS_QUERY_DETAIL`, `SYS_LOAD_HISTORY`, `SYS_SERVERLESS_USAGE`). Work on both provisioned and Serverless.', 'The modern default for history + detail; the only query surface on Serverless (no cluster STL access).'],
            ],
            note: 'The one-liner that lands: *"STL is the raw log, SVL summarizes it, SVV is current catalog state, and SYS_* is the newer unified layer that also works on Serverless — so on Serverless I reach for SYS_QUERY_HISTORY, not STL_QUERY."*',
          },
          {
            t: 'table',
            title: 'Which view answers which question',
            head: ['The question', 'Where to look', 'Key columns'],
            rows: [
              ['Is a table skewed / unsorted / missing stats?', '`SVV_TABLE_INFO`', '`skew_rows`, `unsorted`, `stats_off`, `tbl_rows`, `size`'],
              ['Did the planner flag a problem on my query?', '`STL_ALERT_EVENT_LOG`', '`event`, `solution`, `query`'],
              ['Which step of my query spilled to disk?', '`SVL_QUERY_REPORT`, `SVL_QUERY_SUMMARY`', '`is_diskbased`, `rows`, `bytes`, `label`'],
              ['Did my query wait in a WLM queue?', '`STL_WLM_QUERY`, `SYS_QUERY_HISTORY`', '`total_queue_time`, `total_exec_time`, `queue_time`'],
              ['How long did a query run and what did it cost?', '`SYS_QUERY_HISTORY`', '`elapsed_time`, `execution_time`, `queue_time`, `status`'],
              ['Did a COPY skip or reject rows?', '`STL_LOAD_ERRORS`, `SYS_LOAD_HISTORY`', '`err_reason`, `line_number`, `loaded_rows`, `error_count`'],
              ['Where is disk / storage being used?', '`SVV_DISKUSAGE`, `SVV_TABLE_INFO`', '`size`, `tbl_rows`, `pct_used`'],
              ['Did concurrency scaling kick in?', '`SVCS_*` / `SYS_QUERY_HISTORY`', '`concurrency_scaling_status`'],
            ],
          },
          { t: 'callout', tag: '🔑 The query-id habit', html: 'Almost every deep dive starts with a **query id**. Find the slow query in `SYS_QUERY_HISTORY` (or `STL_QUERY`), grab its `query_id`, then pivot into `SVL_QUERY_REPORT` / `STL_ALERT_EVENT_LOG` / the `EXPLAIN` for that exact statement. Candidates who narrate "first I get the query_id, then I join the per-step views on it" sound like they have actually debugged a cluster.' },
        ],
      },

      /* ---------------- Tab 2: find the problem ---------------- */
      {
        label: '🔎 Find the problem',
        kind: 'blocks',
        blocks: [
          { t: 'callout', tag: '📘 Recipes, not theory', html: 'Each card is a diagnostic you run. Interviewers love "walk me through how you’d *find* X" — these are the answers. Swap in your real table and schema names.' },
          {
            t: 'card', icon: '📐', title: 'Find skewed, unsorted & un-analyzed tables', tag: 'the first query I run',
            when: 'a cluster feels slow and you want one view that flags the worst-modeled tables.',
            body: ['`SVV_TABLE_INFO` is the single most useful health view in Redshift — one row per table with skew, unsorted %, stats staleness and size.'],
            points: [
              '`skew_rows` near 1.0 is balanced; a high value means one slice holds disproportionately many rows (bad DISTKEY).',
              '`unsorted` is the % of rows out of sort-key order — high values weaken zone-map pruning and call for VACUUM.',
              '`stats_off` > ~10 means ANALYZE is overdue, so the planner is estimating on stale statistics.',
            ],
            gotchas: ['A table can look fine on size but still be slow because `unsorted` is high or `stats_off` is large — always read all three columns, not just size.'],
            code: sql(
`-- The health scan: worst-modeled large tables first
SELECT "table",
       size              AS mb,
       tbl_rows          AS rows,
       ROUND(skew_rows, 2) AS skew,     -- >> 1.0 = distribution skew
       unsorted          AS pct_unsorted,
       stats_off         AS pct_stats_stale
FROM   svv_table_info
WHERE  tbl_rows > 1000000
ORDER  BY skew_rows DESC, unsorted DESC
LIMIT  20;`, 'SVV_TABLE_INFO health scan'),
            interview: 'Naming `SVV_TABLE_INFO` and the exact columns (`skew_rows`, `unsorted`, `stats_off`) unprompted is a strong tell — it is the view every experienced Redshift operator opens first.',
          },
          {
            t: 'card', icon: '🚨', title: 'Find what the planner already flagged', tag: 'performance',
            when: 'a query is slow and you want Redshift to tell you *why* in plain English.',
            body: ['`STL_ALERT_EVENT_LOG` records problems the planner noticed at runtime — missing statistics, a nested-loop join, very selective filters, and large distributions — each with a suggested solution.'],
            points: [
              '"Missing query planner statistics" → run ANALYZE.',
              '"Nested Loop Join in the query plan" → usually a missing/incorrect join predicate (near-Cartesian).',
              '"Distributed a large number of rows across the network" → a redistribution (DS_DIST_BOTH) problem; fix distribution keys.',
            ],
            gotchas: ['STL_* logs are retained only a few days — pull the alert soon after the slow run, or reproduce it.'],
            code: sql(
`SELECT query, trim(event) AS event, trim(solution) AS solution
FROM   stl_alert_event_log
WHERE  query = 123456            -- the slow query_id
ORDER  BY event_time;

-- or: the most common alerts cluster-wide, last 2 days
SELECT trim(event) AS event, COUNT(*) AS n
FROM   stl_alert_event_log
WHERE  event_time >= DATEADD('day', -2, GETDATE())
GROUP  BY 1 ORDER BY n DESC;`, 'STL_ALERT_EVENT_LOG'),
            interview: 'The senior move is to say "Redshift usually tells you the problem itself — I check STL_ALERT_EVENT_LOG for missing-stats, nested-loop, and broadcast alerts before I even open the plan."',
          },
          {
            t: 'card', icon: '💧', title: 'Find the step that spilled to disk', tag: 'performance',
            when: 'a query is slow and you need to prove whether it is spilling intermediate results.',
            body: ['`SVL_QUERY_REPORT` and `SVL_QUERY_SUMMARY` break a query into steps; `is_diskbased = t` on a step means that hash/sort/aggregate spilled from memory to disk.'],
            points: [
              'A disk-based hash or sort step is the classic cause of "disk full during a join" and of sudden slowdowns.',
              'Spill usually means too little memory per slice for the step (small WLM slot) *or* an exploding join grain producing a huge intermediate set.',
            ],
            gotchas: ['A bigger cluster does not fix a spill caused by a join explosion (rows out ≫ rows in) — it just spills more slowly. Fix the grain/distribution first.'],
            code: sql(
`SELECT query, step, trim(label) AS step_label,
       is_diskbased,            -- 't' = this step spilled to disk
       rows, bytes
FROM   svl_query_summary
WHERE  query = 123456
ORDER  BY step;`, 'SVL_QUERY_SUMMARY — find the spill'),
            interview: 'Know the fix branches: a memory-bound sort/aggregate spill → more memory (a bigger WLM slot / fewer concurrent slots or a larger node); a spill from a join explosion → fix the join grain or co-locate the join — a bigger cluster just masks it.',
          },
          {
            t: 'card', icon: '🚦', title: 'Find WLM queue waits (concurrency)', tag: 'performance',
            when: 'dashboards are slow at 9am but each query is fast in isolation.',
            body: ['Queue time is a concurrency problem, not a query problem. `STL_WLM_QUERY` and `SYS_QUERY_HISTORY` separate time spent *waiting* in the queue from time spent *executing*.'],
            points: ['`total_queue_time` ≫ `total_exec_time` means queries are waiting for a WLM slot, not running slowly.', 'The fix is concurrency scaling (transient clusters) and/or WLM queue redesign — not a bigger per-query node.'],
            gotchas: ['Enabling Auto WLM and concurrency scaling is usually better than hand-tuning many static queues; too many narrow queues can starve work.'],
            code: sql(
`SELECT w.service_class,
       COUNT(*)                                   AS queries,
       ROUND(AVG(w.total_queue_time)/1000000.0,2) AS avg_queue_s,
       ROUND(AVG(w.total_exec_time) /1000000.0,2) AS avg_exec_s
FROM   stl_wlm_query w
WHERE  w.service_class > 4          -- user queues
  AND  w.total_queue_time > 0
GROUP  BY w.service_class
ORDER  BY avg_queue_s DESC;`, 'STL_WLM_QUERY — queue vs exec time'),
            interview: 'The crisp distinction: "slow *one* query → fix the plan or give it more memory; slow *because many* queries queue → concurrency scaling / WLM, not a bigger node." WLM time columns are in microseconds — divide by 1e6 for seconds.',
          },
          {
            t: 'card', icon: '📥', title: 'Find rejected / skipped COPY rows', tag: 'loading',
            when: 'a load "succeeded" but downstream numbers are too low.',
            body: ['With `MAXERROR` set, COPY tolerates some bad rows and still succeeds. `STL_LOAD_ERRORS` and `SYS_LOAD_HISTORY` are where the dropped rows live.'],
            points: ['`STL_LOAD_ERRORS` gives the offending file, line number, raw value and reason; `SYS_LOAD_HISTORY` gives loaded vs rejected counts per load.'],
            gotchas: ['A COPY that silently tolerated errors under MAXERROR can under-load for days before anyone notices — prefer MAXERROR 0 in prod so a bad file fails loudly.'],
            code: sql(
`SELECT trim(filename) AS file,
       line_number, colname, trim(err_reason) AS reason,
       trim(raw_field_value) AS bad_value
FROM   stl_load_errors
WHERE  starttime >= DATEADD('day', -1, GETDATE())
ORDER  BY starttime DESC
LIMIT  50;`, 'STL_LOAD_ERRORS — rejected rows'),
            interview: 'This is a great "tell me about a time it broke" seed: silent under-load → found the rejects in STL_LOAD_ERRORS → set MAXERROR 0 in prod so a malformed file fails instead of quietly dropping rows.',
          },
          {
            t: 'card', icon: '📜', title: 'Find the expensive / long-running queries', tag: 'cost + performance',
            when: 'you need the worst queries over a window, on provisioned OR Serverless.',
            body: ['`SYS_QUERY_HISTORY` is the unified history view — one row per query with elapsed, execution and queue time, and status, on both provisioned and Serverless.'],
            points: ['Order by `elapsed_time` for the slowest; compare `queue_time` vs `execution_time` to tell queueing from genuine slowness.'],
            gotchas: ['On Serverless you cannot read the old STL_* cluster logs — SYS_* is your query surface, so learn it as the default.'],
            code: sql(
`SELECT query_id, user_id,
       ROUND(elapsed_time  /1000000.0,1) AS elapsed_s,
       ROUND(execution_time/1000000.0,1) AS exec_s,
       ROUND(queue_time    /1000000.0,1) AS queue_s,
       status, LEFT(query_text, 80) AS qry
FROM   sys_query_history
WHERE  start_time >= DATEADD('day', -1, GETDATE())
ORDER  BY elapsed_time DESC
LIMIT  20;`, 'SYS_QUERY_HISTORY — worst queries'),
            interview: 'Mentioning SYS_QUERY_HISTORY as "the view that works the same on provisioned and Serverless" signals you have used current Redshift, not just the decade-old STL tutorials.',
          },
        ],
      },

      /* ---------------- Tab 3: reading the plan ---------------- */
      {
        label: '🧪 Reading the plan',
        kind: 'blocks',
        blocks: [
          { t: 'callout', tag: '🧪 The single clearest "have you operated this" question', html: '*"Walk me through how you’d diagnose a slow query."* The answer is **EXPLAIN** plus the per-step views. Read the plan bottom-up (scans at the leaves), and watch the data-distribution labels on joins — they are where most Redshift time goes.' },
          {
            t: 'card', icon: '🌳', title: 'What EXPLAIN shows', tag: 'read the distribution labels',
            body: ['EXPLAIN prints the operator tree with a relative cost and, crucially, a **data-movement label** on every join. Those labels tell you whether the join is co-located or shuffling data across the network.'],
            points: [
              '**DS_DIST_NONE** — both sides already co-located on the join key. The goal.',
              '**DS_DIST_INNER / DS_DIST_OUTER** — one side is redistributed to match the other.',
              '**DS_DIST_BOTH** — both sides redistributed across the network. Expensive; usually the thing to fix.',
              '**DS_BCAST_INNER** — the inner table is broadcast to every node (fine for a small dimension, bad for a big one).',
              '**Nested Loop** — no join condition / non-equijoin; near-Cartesian and almost always a bug.',
            ],
            code: sql(
`EXPLAIN
SELECT f.*, d.name
FROM   fact_watch f
JOIN   dim_title  d ON d.title_id = f.title_id
WHERE  f.watch_date >= DATEADD('day', -7, GETDATE());
-- look at the join line: DS_DIST_NONE (good) vs DS_DIST_BOTH (shuffle)
-- and at the scan: Seq Scan over how many rows after the filter.`, 'EXPLAIN — read the join labels'),
            interview: 'Naming the exact labels — "DS_DIST_NONE, DS_DIST_BOTH, DS_BCAST_INNER, and a Nested Loop warning" — is what proves you have actually read a Redshift plan, not just that one exists.',
          },
          {
            t: 'table',
            title: 'Symptom → cause → fix (from the plan / views)',
            head: ['What you see', 'Likely cause', 'Fix'],
            rows: [
              ['Join labelled `DS_DIST_BOTH`', 'Neither table distributed on the join key', 'DISTKEY both tables on the join column → DS_DIST_NONE; or `DISTSTYLE ALL` the small dimension'],
              ['`DS_BCAST_INNER` on a large table', 'A big inner table is being broadcast to every node', 'Distribute on the join key instead of broadcasting; broadcast is only cheap for small dims'],
              ['`Nested Loop` in the plan', 'Missing/invalid join predicate (near-Cartesian)', 'Add the correct equijoin ON clause; check the grain'],
              ['Step shows `is_diskbased = t`', 'Hash/sort/aggregate spilled from memory', 'More memory per slot (WLM) for memory-bound; fix join grain for explosion-driven spill'],
              ['`SVV_TABLE_INFO.unsorted` high + big Seq Scan', 'Rows out of sort order → weak zone-map pruning', 'VACUUM to re-sort; load pre-sorted; pick a sort key matching the dominant filter'],
              ['`stats_off` high / "missing statistics" alert', 'Planner estimating on stale stats → bad plan', 'Run ANALYZE; rely on auto-analyze plus a run after big loads'],
              ['High `skew_rows` on a table', 'Lopsided DISTKEY → one hot slice', 'Re-distribute on a higher-cardinality even column, or AUTO/EVEN'],
              ['`queue_time` ≫ `execution_time`', 'WLM concurrency bottleneck', 'Concurrency scaling and/or WLM queue redesign (Auto WLM)'],
            ],
          },
          { t: 'callout', tag: '⏱️ Anchor it with before/after', html: 'The most credible version attaches numbers: *"EXPLAIN showed DS_DIST_BOTH and a disk-based hash; I set matching DISTKEYs, the join went to DS_DIST_NONE, the spill disappeared, and runtime dropped from ~22 min to ~3 min."* Real numbers are the strongest signal; swap in your own. (ILLUSTRATIVE — use figures you can actually defend.)' },
        ],
      },

      /* ---------------- Tab 4: guardrails ---------------- */
      {
        label: '🛠️ Guardrails',
        kind: 'blocks',
        blocks: [
          { t: 'callout', tag: '🛠️ Stop it recurring', html: 'Finding problems is half the job; preventing the next one is what seniors get asked about. These are the controls you put in place after the incident.' },
          {
            t: 'card', icon: '🧹', title: 'Let auto-maintenance work, then supplement', tag: 'keep tables healthy',
            when: 'tables drift into unsorted / stale-stats territory between big batches.',
            body: ['Modern Redshift runs Automatic Table Optimization, auto-vacuum (delete + sort) and auto-analyze in the background. Your job is to not fight it, and to supplement after large operations.'],
            points: ['Let ATO choose sort/dist keys where you are unsure; run manual VACUUM/ANALYZE right after a big COPY or bulk DELETE instead of waiting for the background job.'],
            gotchas: ['VACUUM is I/O-heavy — schedule manual runs off-peak; a SORT ONLY or a DELETE ONLY vacuum is cheaper when you only need one of the two.'],
            code: sql(
`-- after a large load/delete, don't wait for the background job
VACUUM FULL analytics.fact_watch;   -- reclaim space + re-sort
ANALYZE      analytics.fact_watch;  -- refresh planner stats

-- verify it worked
SELECT "table", unsorted, stats_off
FROM   svv_table_info WHERE "table" = 'fact_watch';`, 'Targeted VACUUM + ANALYZE'),
            interview: 'The senior framing: "I rely on auto-vacuum/auto-analyze and ATO for steady state, but I run a targeted VACUUM/ANALYZE immediately after a large batch so the next query isn’t the one that pays for stale stats."',
          },
          {
            t: 'card', icon: '🚦', title: 'WLM query monitoring rules (QMR)', tag: 'containment',
            when: 'one pathological query should not run for hours or hog the cluster.',
            body: ['Query Monitoring Rules in WLM watch metrics (query execution time, rows scanned, nested-loop row count, spill) and take an action — log, hop to another queue, or abort — when a threshold trips.'],
            points: ['Abort runaway queries automatically (e.g. a query scanning > N rows or running > N seconds), and route big queries to a dedicated queue.'],
            gotchas: ['Prefer Auto WLM with a couple of QMRs over hand-managing many static manual queues — manual WLM is easy to misconfigure into starvation.'],
            code: sql(
`-- Conceptual QMR (set via WLM JSON / console):
-- IF query_execution_time > 1800s  THEN ABORT
-- IF nested_loop_join_row_count > 1e8 THEN ABORT
-- IF query_cpu_time > 600s          THEN HOP (to a big-query queue)
-- These run automatically per queue, no human in the loop.`, 'WLM query monitoring rules'),
            interview: 'Mentioning QMRs unprompted ("I abort any query over 30 min and hop big scans to their own queue") shows you think about containment, not just making one query fast.',
          },
          {
            t: 'card', icon: '🔔', title: 'Alert on load health & cost', tag: 'proactive',
            when: 'you want to hear about a failed load or a cost spike before a stakeholder does.',
            body: ['CloudWatch metrics (and CloudWatch alarms) plus scheduled queries over SYS_LOAD_HISTORY / STL_LOAD_ERRORS let you page yourself on failures and spend.'],
            points: ['Alarm on concurrency-scaling usage, Serverless RPU-hours, and load error counts; a scheduled query can flag any load with rejected rows.'],
            gotchas: ['STL_* logs are short-lived — persist anything you need for trend analysis (UNLOAD to S3, or capture into your own audit table).'],
            code: sql(
`-- scheduled check: any load in the last hour that rejected rows
SELECT trim(table_name) AS tbl, loaded_rows, error_count
FROM   sys_load_history
WHERE  start_time >= DATEADD('hour', -1, GETDATE())
  AND  error_count > 0;   -- fire a notification if this returns rows`, 'Scheduled load-health check'),
            interview: 'The senior framing: "I’d rather a CloudWatch alarm page me on rejected rows or an RPU spike than have finance or the business tell me." Proactive monitoring is an on-call maturity signal.',
          },
        ],
      },

      /* ---------------- Tab 5: Q&A ---------------- */
      {
        label: '💬 Interview Q&A',
        kind: 'qa',
        editKey: 'rs-obs',
        groups: [
          {
            group: 'Where the truth lives',
            items: [
              { q: 'STL vs SVL vs SVV vs SYS_* — when do you use each?', a: 'STL_* are raw system logs of what happened (query, alerts, WLM, load errors), retained a few days. SVL_* are views that summarize those logs per query/step. SVV_* are views over current catalog state (SVV_TABLE_INFO skew/unsorted/stats). SYS_* are the newer unified monitoring views that work on both provisioned and Serverless and are the modern default for history and detail.', difficulty: 'core' },
              { q: 'You are on Redshift Serverless. Why can’t you just query STL_QUERY?', a: 'Serverless has no cluster-level STL log access the way provisioned clusters do — you use the SYS_* views (SYS_QUERY_HISTORY, SYS_QUERY_DETAIL, SYS_LOAD_HISTORY) instead. That is a big reason to learn SYS_* as your default surface.', difficulty: 'intermediate' },
              { q: 'What is the first view you open when a cluster feels slow?', a: 'SVV_TABLE_INFO — one row per table with skew_rows (distribution skew), unsorted (% out of sort order), stats_off (stale statistics) and size. It flags the worst-modeled tables in one query before I drill into any single statement.', difficulty: 'core' },
            ],
          },
          {
            group: 'Finding performance problems',
            items: [
              { q: 'A query is slow. Walk me through diagnosing it.', a: 'Get the query_id from SYS_QUERY_HISTORY. Check STL_ALERT_EVENT_LOG — Redshift often names the problem (missing stats, nested loop, large distribution). Run EXPLAIN and read the join labels (DS_DIST_BOTH/BCAST vs DS_DIST_NONE). Check SVL_QUERY_SUMMARY for is_diskbased steps (spill). Then fix the specific thing: stats → ANALYZE, redistribution → DISTKEY, spill → grain/memory.', difficulty: 'core' },
              { q: 'How do you tell a spill from a queueing problem?', a: 'Spill shows as is_diskbased = t on a step in SVL_QUERY_SUMMARY and as elapsed ≈ execution time. Queueing shows as total_queue_time ≫ total_exec_time in STL_WLM_QUERY / SYS_QUERY_HISTORY. Spill → memory or grain fix; queueing → concurrency scaling / WLM.', difficulty: 'intermediate' },
              { q: 'A step spills to disk. Bigger cluster or fix the query?', a: 'Depends on the cause. Memory-bound sort/aggregate spill → more memory per slot (WLM) or a larger node. Spill from a join explosion (rows out ≫ rows in from a grain or missing-predicate bug) → fix the join; a bigger cluster just spills more slowly.', difficulty: 'advanced' },
              { q: 'Queries are fast alone but slow at 9am. Cause and fix?', a: 'WLM queue waits — total_queue_time dominates. Fix with concurrency scaling (transient read clusters absorb the burst) and/or Auto WLM queue redesign, not a bigger node, which only speeds each query while they still wait in line.', difficulty: 'intermediate' },
            ],
          },
          {
            group: 'Reading the plan',
            items: [
              { q: 'What do the DS_* labels in EXPLAIN mean?', a: 'They describe data movement for a join. DS_DIST_NONE = both sides co-located on the join key (goal). DS_DIST_INNER/OUTER = one side redistributed. DS_DIST_BOTH = both redistributed across the network (expensive). DS_BCAST_INNER = inner table broadcast to every node (fine for a small dim, bad for a big one).', difficulty: 'core' },
              { q: 'EXPLAIN shows a Nested Loop. What does that tell you?', a: 'There is no usable equijoin predicate, so Redshift is doing a near-Cartesian join — almost always a missing or wrong ON clause. STL_ALERT_EVENT_LOG flags it too. Fix the join condition; it is a correctness/perf bug, not a tuning knob.', difficulty: 'intermediate' },
              { q: 'How do you confirm poor zone-map pruning?', a: 'A large sequential scan on a range-filtered table plus a high unsorted % in SVV_TABLE_INFO. The table isn’t sorted on the filter column, so blocks can’t be skipped. Fix: sort on the dominant filter and VACUUM to re-sort.', difficulty: 'advanced' },
            ],
          },
          {
            group: 'Guardrails & prevention',
            items: [
              { q: 'How do you keep tables healthy over time?', a: 'Rely on Automatic Table Optimization, auto-vacuum and auto-analyze for steady state, and run a targeted VACUUM + ANALYZE immediately after large loads/deletes so the next query doesn’t pay for stale stats or unsorted rows. Verify with SVV_TABLE_INFO.', difficulty: 'core' },
              { q: 'How do you stop a runaway query from hogging the cluster?', a: 'WLM Query Monitoring Rules: abort queries over a time/row/spill threshold automatically, and hop big scans to a dedicated queue. Prefer Auto WLM with a few QMRs over many hand-tuned static queues.', difficulty: 'intermediate' },
              { q: 'How would you get alerted before a stakeholder notices a bad load?', a: 'A scheduled query over SYS_LOAD_HISTORY / STL_LOAD_ERRORS that fires when error_count > 0, plus CloudWatch alarms on concurrency-scaling usage and Serverless RPU-hours. Persist short-lived STL data (UNLOAD to S3) for trend analysis.', difficulty: 'advanced' },
            ],
          },
        ],
      },
    ],
  };
})();
