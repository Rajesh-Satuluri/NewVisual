/* ============================================================
   Observability & Diagnosis (Fabric) — content model.
   How you FIND a problem in Microsoft Fabric: where the signals
   live (Capacity Metrics app, Monitoring hub, workspace
   monitoring / Log Analytics, Warehouse DMVs & query insights),
   how to read capacity throttling/smoothing, how to spot Direct
   Lake fallback, and the guardrails that stop recurrence.

   Rendered by CDWH.InterviewModule. Exposes:
     window.CDWH.P.fabric.observability
   ============================================================ */
(function () {
  'use strict';
  const C = (window.CDWH = window.CDWH || {});
  C.P = C.P || {}; C.P.fabric = C.P.fabric || {};
  const P = C.P.fabric;

  const sql = (text, label) => ({ text: text, lang: 'sql', label: label });

  P.observability = {
    hero: {
      eyebrow: 'Operate · Interview Masterclass',
      title: 'Observability & Diagnosis',
      subtitle: 'The operator skill for Fabric: knowing where the signals live and reading them correctly. The Capacity Metrics app for CU usage, smoothing and throttling; the Monitoring hub and workspace monitoring for runs and failures; Warehouse DMVs and query insights for slow T-SQL; and how to tell a throttled operation from a rejected one and spot Direct Lake fallback.',
    },

    tabs: [
      /* ---------------- Tab 1: where to look ---------------- */
      {
        label: '🧭 Where to look',
        kind: 'blocks',
        blocks: [
          { t: 'callout', tag: '🧭 Fabric\'s observability surfaces', html: 'Fabric spreads its truth across a few places, and interviewers probe whether you know **which surface answers which question**. Name them precisely and you sound like an operator, not a reader.' },
          {
            t: 'table',
            title: 'Which surface answers which question',
            head: ['Surface', 'What it is', 'Use it for'],
            rows: [
              ['**Fabric Capacity Metrics app**', 'The system of record for capacity: CU usage per item/operation, smoothing, carryforward/overage, throttling, and interactive vs background breakdown.', '"Is the capacity overloaded? Which item is burning CUs? Are we being throttled?"'],
              ['**Monitoring hub**', 'A cross-workspace view of activities — pipeline/dataflow runs, refreshes, notebook/Spark jobs — with status, duration, and errors.', '"Did that refresh/pipeline run fail, and when?"'],
              ['**Workspace monitoring / Log Analytics**', 'Diagnostic logs and metrics (e.g. for semantic models, Eventhouse) queryable with KQL; can route to Azure Log Analytics.', 'Deeper, queryable diagnostics and trends over time.'],
              ['**Warehouse DMVs & query insights**', 'T-SQL dynamic management views (`sys.dm_exec_requests`, `sys.dm_exec_sessions`, `sys.dm_exec_connections`) and the queryinsights views for historical/aggregated query stats.', '"What is running right now in the Warehouse? Which queries are slow/frequent?"'],
              ['**Performance Analyzer (Power BI)**', 'Per-visual query timing in the report, and whether a query ran Direct Lake or fell back to DirectQuery.', '"Why is this visual slow — and did Direct Lake fall back?"'],
            ],
            note: 'The one-liner that lands: *"For a capacity problem I start in the Capacity Metrics app; for a failed run, the Monitoring hub; for a slow Warehouse query, the DMVs and query insights; for a slow report, Performance Analyzer to check for Direct Lake fallback."*',
          },
          { t: 'callout', tag: '🔑 Capacity first for shared-slowness', html: 'Because all Fabric workloads share one capacity, "everything is slow at once" is almost always a **capacity** question. Go to the Capacity Metrics app before you blame any single query — the slow report is usually a victim of contention, not the cause.' },
        ],
      },

      /* ---------------- Tab 2: find the problem ---------------- */
      {
        label: '🔎 Find the problem',
        kind: 'blocks',
        blocks: [
          { t: 'callout', tag: '📘 Diagnostics you run', html: 'Each card is a "walk me through how you\'d find X" answer. Interviewers love these — they separate people who have operated Fabric from people who have only read about it.' },
          {
            t: 'card', icon: '🚦', title: 'Find what is overloading the capacity', tag: 'capacity',
            when: 'reports, pipelines, and jobs all slow down together on a shared capacity.',
            body: ['Open the Fabric Capacity Metrics app. Rank items by CU consumption during the slow window, and check whether CU usage exceeds 100% with carryforward/overage accumulating.'],
            points: [
              'The app attributes CUs **per item and per operation**, so you can name the heavy job, not guess.',
              'It separates **interactive** from **background** operations — important because throttling hits them differently.',
              'Look for the throttling/overage signals: rising carryforward means you are building a debt that will trigger throttling.',
            ],
            gotchas: ['The loudest symptom (a slow report) is usually the victim, not the cause — the culprit is often a background Spark/warehouse batch.'],
            interview: 'The tell is the order: capacity first, identify the CU driver, then decide between rescheduling, optimizing, scaling, or isolating — rather than jumping straight to a single query.',
          },
          {
            t: 'card', icon: '🧮', title: 'Tell throttled apart from rejected', tag: 'capacity',
            when: 'you need to know whether operations are being delayed or outright refused.',
            body: ['Throttling in Fabric is staged by how much overage has built up: interactive operations are first **delayed**, then **rejected**, and only under severe sustained overload are **background** operations rejected too.'],
            points: [
              'Users hitting errors opening reports while scheduled jobs keep running = interactive rejection, background still allowed (the "half-down" capacity).',
              'The Capacity Metrics app shows the throttling state and the accumulated overage driving it.',
            ],
            gotchas: ['Throttling does not clear the instant load drops — smoothing has to work off the accumulated carryforward first.'],
            interview: 'Saying "throttling is tiered — interactive delay, then interactive rejection, then background rejection" shows you understand why users feel it before batches do.',
          },
          {
            t: 'card', icon: '⚡', title: 'Detect Direct Lake fallback to DirectQuery', tag: 'BI',
            when: 'a Direct Lake report is slower than expected and you suspect it is no longer using Direct Lake.',
            body: ['Use Performance Analyzer in the report (and capacity/semantic-model diagnostics) to see whether queries ran in Direct Lake or fell back to DirectQuery. Fallback is silent and per-query.'],
            points: [
              'Fallback happens when the model exceeds a Direct Lake guardrail (rows, Parquet file count, model size — all scale with the SKU) or hits an unsupported case.',
              'The fix branches: shrink the model (compaction, V-Order, fewer columns, partitioning) or move to a larger SKU where guardrails lift.',
            ],
            gotchas: ['Nothing errors on fallback — only latency rises, and only for affected visuals, so it is easy to miss without looking.'],
            interview: 'Knowing that fallback is transparent and per-query, and that the remedy is model footprint or SKU size (not switching to Import), is the senior answer.',
          },
          {
            t: 'card', icon: '🔍', title: 'Find what is running in the Warehouse now', tag: 'warehouse',
            when: 'a Warehouse query is slow or blocking and you need the live picture.',
            body: ['The Fabric Warehouse exposes T-SQL DMVs. Join the execution DMVs to see active requests, their state, and who is running them.'],
            points: ['`sys.dm_exec_requests` (active requests/state), `sys.dm_exec_sessions` (sessions), `sys.dm_exec_connections` (connections) are the live view.'],
            gotchas: ['DMVs show the *current* live state; for historical/aggregated patterns use the query insights views instead.'],
            code: sql(
`-- Active requests right now in the Fabric Warehouse
SELECT r.request_id, s.login_name, r.status,
       r.command, r.total_elapsed_time
FROM   sys.dm_exec_requests  AS r
JOIN   sys.dm_exec_sessions  AS s
       ON r.session_id = s.session_id
WHERE  r.status <> 'background'
ORDER  BY r.total_elapsed_time DESC;`, 'Live requests via DMVs'),
            interview: 'Naming the actual DMVs (sys.dm_exec_requests / sessions / connections) proves hands-on T-SQL operability, not just conceptual knowledge.',
          },
          {
            t: 'card', icon: '📈', title: 'Find slow / frequent historical queries', tag: 'warehouse',
            when: 'you want to know which queries are consistently slow or run most often — not just right now.',
            body: ['Fabric Warehouse query insights expose historical and aggregated query statistics as queryable views, so you can rank by duration or frequency over time.'],
            points: ['Use the queryinsights views (e.g. historical/aggregated query stats) to find the worst or most frequent queries to optimize first.'],
            gotchas: ['Historical insights aggregate over a retention window — great for trends, not for "what is executing this second" (use DMVs for that).'],
            code: sql(
`-- Longest-running historical queries (Warehouse query insights)
SELECT TOP (20) *
FROM   queryinsights.long_running_queries
ORDER  BY median_total_elapsed_time_ms DESC;

-- Most frequently run query shapes
SELECT TOP (20) *
FROM   queryinsights.frequently_run_queries
ORDER  BY number_of_runs DESC;`, 'Query insights: slow & frequent'),
            interview: 'Prioritising by "slow AND frequent" (biggest aggregate cost) rather than just the single slowest query is the operator mindset.',
          },
          {
            t: 'card', icon: '🧩', title: 'Confirm a failed run and its error', tag: 'pipelines',
            when: 'a scheduled refresh / pipeline / notebook failed and you need the when and why.',
            body: ['The Monitoring hub lists activities across workspaces with status, start time, duration, and error detail — the first stop for "did it run, did it fail".'],
            points: [
              'Correlate failure timestamps with the Capacity Metrics app: intermittent failures clustered in a busy window usually mean capacity contention, not a code bug.',
              'For deeper, queryable detail, workspace monitoring / Log Analytics keeps diagnostic logs you can query with KQL.',
            ],
            gotchas: ['Intermittent, time-of-day failures are a classic capacity-throttling signature — check the capacity before rewriting the pipeline.'],
            interview: 'Linking a Monitoring-hub failure pattern to a Capacity-Metrics overload window is exactly the cross-surface reasoning interviewers want.',
          },
        ],
      },

      /* ---------------- Tab 3: reading capacity signals ---------------- */
      {
        label: '🧪 Reading capacity signals',
        kind: 'blocks',
        blocks: [
          { t: 'callout', tag: '🧪 The clearest "have you operated Fabric" question', html: '*"A shared capacity is slow — walk me through it."* The answer is the **Capacity Metrics app**, and understanding **smoothing, carryforward, and tiered throttling**. Describe those correctly and you are clearly beyond the docs.' },
          {
            t: 'card', icon: '🌀', title: 'How smoothing and carryforward work', tag: 'read it right',
            body: ['Fabric does not bill or throttle on raw instantaneous usage. It **smooths** usage over time: short spikes are absorbed and overage is **carried forward**, so brief bursts finish fast without penalty. Sustained overload makes carryforward accumulate faster than it drains — and that is what eventually triggers throttling.'],
            points: [
              '**Bursting** lets a job use more than the baseline briefly to finish faster.',
              '**Smoothing** spreads that usage over a window instead of charging it all at once.',
              '**Carryforward / overage** is the accumulated debt; watch it rising in the app as the early-warning signal.',
            ],
            interview: 'The crisp version: "short spikes are fine — bursting + smoothing absorb them; it is *sustained* overload, building carryforward, that leads to throttling."',
          },
          {
            t: 'table',
            title: 'Signal → meaning → action',
            head: ['What you see', 'What it means', 'Action'],
            rows: [
              ['CU usage spikes briefly then returns to normal', 'A burst absorbed by smoothing — healthy', 'No action; this is the system working as designed'],
              ['CU usage sustained above 100%, carryforward rising', 'Sustained overload building a debt → throttling ahead', 'Cut the heavy draw, reschedule off-peak, or scale/autoscale'],
              ['Interactive requests delayed/erroring, background still running', 'Tiered throttling has reached interactive rejection', 'Drain overage (reduce load or add CUs); it clears as smoothing works it off'],
              ['One item dominates CU during the slow window', 'That item is the culprit, not the slow report', 'Optimize/reschedule/isolate that item'],
              ['Report slow + Performance Analyzer shows DirectQuery', 'Direct Lake fell back past a guardrail', 'Shrink the model (compaction/V-Order/fewer cols) or size up the SKU'],
              ['Refresh failures cluster at the same time daily', 'Capacity contention, not a code bug', 'Reschedule off-peak, size/isolate capacity, add retries'],
            ],
          },
          { t: 'callout', tag: '⏱️ Anchor it with the mechanism', html: 'A credible answer names the mechanism, not just the symptom: *"the app showed sustained >100% CU with carryforward climbing during the nightly batch; interactive requests were being delayed, so I moved the batch off-peak and right-sized the SKU — the overage drained and throttling cleared."* Describe behavior qualitatively unless you have the real numbers.' },
        ],
      },

      /* ---------------- Tab 4: guardrails ---------------- */
      {
        label: '🛠️ Guardrails',
        kind: 'blocks',
        blocks: [
          { t: 'callout', tag: '🛠️ Stop it recurring', html: 'Finding the problem is half the job; preventing the next one is what seniors get asked about. These are the controls you put in place after a Fabric incident.' },
          {
            t: 'card', icon: '🧱', title: 'Isolate and schedule workloads', tag: 'capacity hygiene',
            when: 'noisy background jobs keep degrading interactive BI on a shared capacity.',
            body: ['The single biggest lever: do not let a heavy batch and critical BI fight over the same CUs at the same time.'],
            points: [
              'Schedule heavy Spark/warehouse batches **off-peak**, away from interactive hours.',
              'Put noisy or unpredictable workloads on their **own capacity** so critical BI is protected.',
              'Right-size the F-SKU to **peak concurrent** demand, relying on bursting/smoothing for short spikes.',
            ],
            gotchas: ['Flipping reports to Import does not fix contention — refreshes still consume CUs on the same capacity.'],
            interview: 'Framing it as "schedule first (free), then isolate (costs a capacity), then scale (costs more)" shows you balance reliability against spend.',
          },
          {
            t: 'card', icon: '🔔', title: 'Alert on rising overage before rejection', tag: 'proactive',
            when: 'you want to hear about an overload before users get errors.',
            body: ['Use the Capacity Metrics app plus workspace monitoring / Log Analytics to watch CU usage and carryforward, and alert when the trend heads toward throttling.'],
            points: [
              'Alert on sustained >100% CU and climbing carryforward — the early-warning signal, well before interactive rejection.',
              'Route diagnostics to Log Analytics so you can query trends with KQL and set alert rules.',
            ],
            gotchas: ['Throttling lags load — if you only react once users complain, the overage is already deep and takes time to drain.'],
            interview: 'The senior framing: "I\'d rather be paged on rising carryforward than have users tell me reports are failing."',
          },
          {
            t: 'card', icon: '🧹', title: 'Keep Delta healthy (maintenance)', tag: 'performance hygiene',
            when: 'frequently-written tables drift toward the small-file problem and push Direct Lake to its guardrails.',
            body: ['Routine table maintenance keeps reads fast and keeps models inside Direct Lake guardrails.'],
            points: [
              'Compact/OPTIMIZE Delta tables (with V-Order) to coalesce small files into fewer, larger, read-efficient ones.',
              'Schedule maintenance for streaming/micro-batch tables so file count does not snowball.',
              'Trim unused columns and partition on the dominant filter to shrink model footprint.',
            ],
            gotchas: ['Over-fine partitioning recreates the small-file problem — partition on a sensibly coarse key like date.'],
            interview: 'Mentioning compaction + V-Order + partition hygiene unprompted signals you have kept a Direct Lake model fast over time, not just stood one up.',
          },
          {
            t: 'card', icon: '🔐', title: 'Govern access and audit', tag: 'governance',
            when: 'you must prove who can see what and who touched sensitive data.',
            body: ['Layer Fabric security and governance so controls are enforced and auditable.'],
            points: [
              'RLS (which rows), CLS (which columns), and dynamic data masking (obscure display) — layered, since masking alone is not full protection.',
              'Microsoft Purview for catalog, lineage, and sensitivity labels; workspace roles and OneLake security underneath.',
            ],
            gotchas: ['Dynamic data masking changes result display, not stored data, and UNMASK reveals originals — pair it with CLS/RLS.'],
            interview: 'The triad — RLS/CLS/masking enforced, Purview for catalog/lineage/labels — says "I\'ve run a real governance program," not just toggled a setting.',
          },
        ],
      },

      /* ---------------- Tab 5: Q&A ---------------- */
      {
        label: '💬 Interview Q&A',
        kind: 'qa',
        editKey: 'fb-obs',
        groups: [
          {
            group: 'Where the signals live',
            items: [
              { q: 'A shared Fabric capacity is slow. Where do you start?', a: 'The Fabric Capacity Metrics app. Because all workloads share one capacity, "everything slow at once" is a capacity question. Rank items by CU during the slow window, check for sustained >100% usage with carryforward/overage accumulating, and identify the item driving it — the slow report is usually a victim of contention, not the cause.', difficulty: 'core' },
              { q: 'Which surface for a failed pipeline vs a slow Warehouse query vs a slow report?', a: 'Failed pipeline/refresh/notebook → the Monitoring hub (status, timing, errors across workspaces). Slow Warehouse query → DMVs (sys.dm_exec_requests/sessions/connections) for the live view, and query insights views for historical/frequent patterns. Slow report → Performance Analyzer to see per-visual timing and whether Direct Lake fell back to DirectQuery.', difficulty: 'intermediate' },
              { q: 'What is workspace monitoring / Log Analytics for?', a: 'Deeper, queryable diagnostic logs and metrics (e.g. for semantic models, Eventhouse) that you can query with KQL and route to Azure Log Analytics for trends and alert rules — beyond the point-in-time views.', difficulty: 'intermediate' },
            ],
          },
          {
            group: 'Reading capacity signals',
            items: [
              { q: 'Explain smoothing, bursting, and carryforward.', a: 'Fabric does not act on raw instantaneous usage. Bursting lets a job briefly exceed baseline to finish faster; smoothing spreads that usage over a window so short spikes are absorbed; carryforward/overage is the accumulated debt. Short spikes are fine — it is sustained overload, with carryforward rising faster than it drains, that leads to throttling.', difficulty: 'core' },
              { q: 'How does throttling actually hit workloads?', a: 'In stages tied to how much overage has built up: interactive requests are first delayed, then rejected, and only under severe sustained overload are background operations rejected too. That is why users hit report errors while scheduled jobs still run — the "half-down" capacity. It also does not clear the instant load drops; smoothing has to work off the carryforward first.', difficulty: 'advanced' },
              { q: 'How do you distinguish a throttled operation from a rejected one?', a: 'Throttled = delayed (added latency); rejected = refused with an error. The Capacity Metrics app shows the throttling state and the overage driving it; interactive operations are delayed first and rejected before background work, so the symptom pattern (slow vs erroring, interactive vs background) tells you which stage you are in.', difficulty: 'advanced' },
            ],
          },
          {
            group: 'Direct Lake & Warehouse diagnostics',
            items: [
              { q: 'How do you detect Direct Lake fallback to DirectQuery?', a: 'Performance Analyzer in the report (plus capacity/semantic-model diagnostics) shows whether a query ran Direct Lake or DirectQuery. Fallback is silent and per-query; it happens when the model exceeds a per-SKU guardrail (rows, file count, model size) or hits an unsupported case. The fix is to shrink the model (compaction, V-Order, fewer columns, partitioning) or move to a larger SKU — not switch to Import.', difficulty: 'core' },
              { q: 'What do you query to see what the Warehouse is doing right now?', a: 'The T-SQL DMVs: sys.dm_exec_requests for active requests and their state, joined to sys.dm_exec_sessions and sys.dm_exec_connections for who and how. For historical/aggregated patterns (slow and frequent queries), use the query insights views instead.', difficulty: 'intermediate' },
              { q: 'You have many slow queries — which do you fix first?', a: 'Rank by aggregate cost, not just the single slowest. Query insights lets you find queries that are both slow and frequent; fixing a moderately slow query that runs thousands of times often beats fixing one rare slow query.', difficulty: 'advanced' },
            ],
          },
          {
            group: 'Guardrails & prevention',
            items: [
              { q: 'How do you stop a nightly batch from degrading interactive BI?', a: 'Address it at the capacity level, cheapest lever first: schedule the batch off-peak (free), then isolate noisy workloads on their own capacity so BI is protected, then scale/autoscale if needed. Right-size the SKU to peak concurrent demand and rely on bursting/smoothing for short spikes. Flipping reports to Import does not help — refreshes still draw CUs.', difficulty: 'core' },
              { q: 'How would you get early warning before users see throttling errors?', a: 'Watch the Capacity Metrics app and route diagnostics to workspace monitoring / Log Analytics; alert on sustained >100% CU and rising carryforward — the early signal, well before interactive rejection. Reacting only when users complain means the overage is already deep and slow to drain.', difficulty: 'advanced' },
              { q: 'A Direct Lake table keeps slowing down over time. Prevention?', a: 'It is usually the small-file problem from frequent writes plus growth toward guardrails. Compact/OPTIMIZE the Delta with V-Order on a schedule, batch writes where possible, trim unused columns, and partition on the dominant filter — keeping the model read-efficient and inside its guardrails.', difficulty: 'intermediate' },
            ],
          },
        ],
      },
    ],
  };
})();
