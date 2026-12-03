/* ============================================================
   Project Stories (STAR) — Fabric. Turn the hands-on Fabric work
   into spoken, first-person interview narratives: résumé bullet
   -> 30s -> 2-min -> senior deep-dive, anchored with concrete
   numbers, plus the speakable reference architecture and the
   follow-up landmines an interviewer will drop.

   Numbers are ILLUSTRATIVE templates to adapt to your real work.
   Rendered by CDWH.InterviewModule. Exposes:
     window.CDWH.P.fabric.projectStories
   ============================================================ */
(function () {
  'use strict';
  const C = (window.CDWH = window.CDWH || {});
  C.P = C.P || {}; C.P.fabric = C.P.fabric || {};
  const P = C.P.fabric;
  const sql = (text, label) => ({ text: text, lang: 'sql', label: label });

  P.projectStories = {
    hero: {
      eyebrow: 'Interview · Masterclass',
      title: 'Project Stories (STAR)',
      subtitle: 'The difference between "I know Fabric" and "I built this." Three end-to-end Fabric projects turned into first-person narratives you can speak — Situation, Task, Action, Result — with a résumé-bullet → 30-second → 2-minute → senior-deep-dive ladder, anchored by concrete numbers, and the follow-up landmines an interviewer will drop.',
    },

    tabs: [
      /* ---------------- Tab 1: how to tell it ---------------- */
      {
        label: '🧭 How to tell it',
        kind: 'blocks',
        blocks: [
          { t: 'callout', tag: '⚠️ Honesty first', html: 'These are **worked-example templates** built from the Fabric patterns in this app. Adapt them to work *you actually did* and swap in *your real numbers*. **Every metric below is ILLUSTRATIVE.** Never claim a project you did not build — a good interviewer unravels a fabricated story in two follow-ups. Use these to learn the *shape* of a credible answer. (The Netflix framing is explicitly illustrative; Netflix is not a Microsoft Fabric customer.)' },
          { t: 'callout', tag: '🎤 What an interviewer is actually testing', html: 'Not "do you know the feature" — they know you can read Microsoft Learn. They are testing whether you made *decisions*: why Direct Lake, why mirror not copy, what broke (a capacity throttle?), what you measured, what you\'d change. Decisions + numbers + a failure you fixed = "this person operated it."' },
          {
            t: 'card', icon: '🪜', title: 'The answer ladder', tag: 'structure every story',
            body: ['Have four depths ready for every project and let the interviewer pull you down the ladder. Start shallow; go deep only when they probe.'],
            points: [
              '**Résumé bullet** — one line, outcome-first, with a number (ILLUSTRATIVE). The hook.',
              '**30 seconds** — Situation + what you built + the headline result. Your default opener.',
              '**2 minutes** — the full STAR: the problem, your key decisions, the result with metrics.',
              '**Senior deep-dive** — the trade-offs, the thing that broke (capacity throttling, Direct Lake fallback, endpoint sync lag), what you monitored, what you\'d do differently.',
            ],
            interview: 'Candidates who dump the 2-minute version on "tell me about yourself" bury the signal. Lead with the 30-second hook and let them ask for depth — it shows judgement.',
          },
          {
            t: 'card', icon: '🔢', title: 'The numbers that make it believable', tag: 'anchor everything — ILLUSTRATIVE',
            body: ['Vague stories sound studied; specific ones sound lived. Keep a few *real* numbers per project in your head. The numbers in these templates are placeholders to replace with yours.'],
            points: [
              'Volume: rows/day, file sizes, table sizes (e.g. "~50M events/day").',
              'Capacity: F-SKU and why (e.g. "F64 so free users could consume the reports").',
              'Freshness/SLA: "near-real-time via mirroring", "sub-minute dashboards", "15-minute Gold".',
              'Before/after: "report load 20s → 3s after compaction/V-Order", "CU overload cleared after moving the batch off-peak".',
            ],
            gotchas: ['Do not invent precise numbers you cannot defend — if pressed "how did you measure that?" you must have an answer (the Capacity Metrics app, Performance Analyzer, query insights).'],
            interview: 'A number you can explain the *source* of ("I pulled CU usage from the Capacity Metrics app") beats a rounder, bigger number you cannot.',
          },
          {
            t: 'card', icon: '🧩', title: 'STAR, tuned for Fabric', tag: 'the template',
            body: ['Situation = the business problem and constraints. Task = what you specifically owned. Action = the design decisions (ingest mechanism, medallion, Direct Lake, capacity) and how you built it. Result = the measured outcome, plus what you learned.'],
            points: [
              'Spend most of the time on **Action** (decisions) and **Result** (numbers) — that is the signal.',
              'Always include one "and then it broke / we found an issue, here is how I handled it" — a capacity throttle or a Direct Lake fallback are perfect Fabric-native incidents.',
            ],
            interview: 'End a story on a result and a reflection ("if I rebuilt it I\'d isolate the batch on its own capacity from day one") — it shows you keep thinking after shipping.',
          },
        ],
      },

      /* ---------------- Tab 2: reference architecture ---------------- */
      {
        label: '🏛️ Reference architecture',
        kind: 'blocks',
        blocks: [
          { t: 'callout', tag: '🏛️ One architecture you can draw on a whiteboard', html: 'Most "design a Fabric analytics platform" questions want this shape: no-copy ingestion into a medallion lakehouse on OneLake, served to Power BI via Direct Lake. Learn to draw and narrate it end-to-end; every project below is an instance of it.' },
          {
            t: 'chain',
            nodes: [
              { role: 'SOURCE', icon: '🗃️', name: 'Sources', one: 'files, events, ops DB, S3', what: 'Batch files, streaming events, an operational DB, existing cloud storage.' },
              { role: 'LAND', icon: '📥', name: 'Ingest → Bronze', one: 'no-copy where possible', what: 'Pipelines ingest; shortcuts reference S3/ADLS; mirroring (CDC) replicates the ops DB.' },
              { role: 'CLEAN', icon: '🧼', name: 'Silver', one: 'cleaned/conformed', what: 'Dataflows Gen2 or Spark notebooks; typed, deduped, conformed Delta.' },
              { role: 'MODEL', icon: '🥇', name: 'Gold', one: 'curated marts', what: 'Star-schema / aggregate Delta, V-Ordered & compacted.' },
              { role: 'SERVE', icon: '📊', name: 'Direct Lake → BI', one: 'fast + fresh', what: 'Direct Lake semantic model → Power BI; governed with RLS/CLS + Purview.' },
            ],
          },
          {
            t: 'card', icon: '🌊', title: 'OneLake & one-copy', tag: 'the foundation',
            body: ['Everything lands as open Delta in OneLake — one tenant-wide logical lake. Spark, T-SQL (Warehouse/endpoint), and Power BI (Direct Lake) all read the same Delta, so there is one copy of data rather than per-engine stores. That is the sentence that frames the whole design.'],
            points: [
              'One logical lake per tenant; workspaces organize items within it.',
              'Open Delta/Parquet means no proprietary copy and no ETL between engines.',
              'Prefer no-copy ingestion (shortcuts/mirroring) to keep a single source of truth.',
            ],
            interview: 'Being able to say *why* one-copy matters (no drift, no cross-engine ETL) — not just "because OneLake" — is the senior framing.',
          },
          {
            t: 'card', icon: '📥', title: 'Ingestion: match mechanism to source', tag: 'no-copy by default',
            body: ['Name the three mechanisms and when each fits: pipelines ingest/orchestrate, shortcuts reference data that already lives elsewhere (no copy), and mirroring replicates an operational source via CDC into OneLake as near-real-time Delta.'],
            points: [
              'Data already in S3/ADLS → **shortcut** (reference, no copy, no drift).',
              'Operational DB needing low-latency analytics → **mirroring** (CDC → Delta, no pipelines, no load on prod).',
              'Batch/stream files needing transformation → **pipelines** orchestrating **Dataflows Gen2 / notebooks**.',
            ],
            interview: 'The trap is "just copy everything into a Warehouse." The senior answer prefers no-copy (shortcuts/mirroring) and copies only with a concrete reason.',
          },
          {
            t: 'card', icon: '⚡', title: 'Serving: Direct Lake + capacity', tag: 'fast and fresh',
            body: ['Serve the Gold layer through a Direct Lake semantic model: import-like speed with DirectQuery-like freshness and no copy. Keep the Gold Delta V-Ordered and compacted, and size the F-SKU so the model stays within guardrails (or it falls back to DirectQuery).'],
            points: [
              'Direct Lake reads Gold Delta directly; no refresh schedule, no duplicate.',
              'Guardrails (rows, files, model size) scale with the SKU; exceed them → DirectQuery fallback.',
              'Right-size the capacity to peak concurrent demand; bursting/smoothing absorb short spikes.',
            ],
            interview: 'Dropping "I keep Gold compacted and V-Ordered and size the SKU so Direct Lake doesn\'t fall back" is a clear operated-it signal.',
          },
          {
            t: 'card', icon: '🌱', title: 'Governance & ALM', tag: 'the strongest "we operated this" tell',
            body: ['RLS/CLS/dynamic data masking on sensitive data, Purview for catalog/lineage/sensitivity labels, workspaces grouped under a domain, and Git integration + deployment pipelines (Dev→Test→Prod) for safe, reviewable releases instead of editing production directly.'],
            points: [
              'Security layered: RLS (rows) + CLS (columns) + masking (display) — masking alone is not full protection.',
              'Purview governs catalog, lineage, and labels across the estate.',
              'Git integration versions items; deployment pipelines promote across environments with rules.',
            ],
            interview: 'Saying "we put items under Git and promoted via deployment pipelines, not live prod edits" is one of the clearest signals you have shipped in a real team.',
          },
        ],
      },

      /* ---------------- Tab 3: Story 1 ---------------- */
      {
        label: '📦 Story 1 · Medallion lakehouse',
        kind: 'blocks',
        blocks: [
          { t: 'callout', tag: '📦 Archetype: no-copy ingestion → medallion → Direct Lake', html: 'The "I built our Fabric analytics platform" story. All numbers are ILLUSTRATIVE — swap in your own. (Illustrative Netflix-style framing; Netflix is not a Fabric customer.)' },
          {
            t: 'story',
            title: 'Mixed sources → medallion lakehouse → Direct Lake BI',
            stack: 'OneLake · shortcuts · pipelines · Direct Lake',
            oneLiner: 'Stood up a Fabric analytics platform: batch + streaming + existing S3 data into a medallion lakehouse on OneLake, served to Power BI via Direct Lake.',
            resumeBullet: 'Built a Microsoft Fabric analytics platform (OneLake medallion lakehouse → Direct Lake semantic model) cutting dashboard freshness from next-day to ~15 minutes with no data duplication (ILLUSTRATIVE).',
            situation: 'A media/streaming-style analytics team had engagement data arriving as daily files, a stream of playback events, and a large catalog dataset already sitting in Amazon S3 — stitched together slowly and inconsistently, a day late.',
            task: 'I owned the ingestion + modeling + serving layer: land everything in OneLake without needless copies, model a medallion lakehouse, and give analysts fast, fresh dashboards.',
            actions: [
              'Referenced the existing S3 catalog data with a **OneLake shortcut** — queried in place, no copy, no drift.',
              'Ingested batch files and streaming events with **Data Factory pipelines** into a Bronze Lakehouse (immutable raw Delta).',
              'Built **Silver** (cleaned, typed, conformed) and **Gold** (star-schema marts) as Delta using notebooks/Dataflows Gen2.',
              'Served Gold through a **Direct Lake** semantic model — import-like speed, DirectQuery-like freshness, no copy — keeping the Delta **V-Ordered and compacted**.',
              'Accounted for **SQL endpoint metadata sync** in orchestration so downstream T-SQL read the new tables after they synced, not before.',
            ],
            results: [
              'Dashboard freshness went from next-day to ~15 minutes (ILLUSTRATIVE).',
              'No duplicate storage for the S3 data (shortcut) and no scheduled refresh for BI (Direct Lake).',
              'One copy of data in OneLake read by Spark, T-SQL, and Power BI — no cross-engine ETL or drift.',
            ],
            numbers: [
              ['Volume', '~50M events/day (ILLUSTRATIVE)'],
              ['Ingestion', 'shortcut (S3) + pipelines (batch/stream)'],
              ['Serving', 'Direct Lake on Gold (V-Ordered, compacted)'],
              ['Freshness', 'next-day → ~15 min (ILLUSTRATIVE)'],
            ],
            code: sql(
`-- Gold aggregate mart (CTAS) the Direct Lake model reads
CREATE TABLE dbo.gold_daily_engagement AS
SELECT CAST(event_ts AS DATE) AS day,
       title_id,
       COUNT(*)            AS plays,
       SUM(watch_seconds)  AS watch_seconds
FROM   dbo.silver_events
GROUP  BY CAST(event_ts AS DATE), title_id;`, 'Gold mart feeding Direct Lake'),
            thirty: 'I built a Fabric analytics platform on OneLake: I shortcutted the catalog data already in S3 so there was no copy, ingested batch and streaming engagement data with pipelines into a medallion lakehouse, and served the Gold layer to Power BI via Direct Lake — keeping the Delta V-Ordered and compacted. Freshness went from next-day to about 15 minutes with no data duplication. (Numbers illustrative.)',
            two: 'The team had daily files, a playback event stream, and a big catalog dataset already in S3, and analysts were stitching it by hand a day late. I owned ingestion, modeling, and serving. I referenced the S3 data with a OneLake shortcut so it was queried in place with no copy or drift, ingested the batch and streaming data with Data Factory pipelines into an immutable Bronze Lakehouse, then built Silver (cleaned, typed, conformed) and Gold (star-schema marts) as Delta. I served Gold through a Direct Lake semantic model for import-like speed with no-copy freshness, keeping the Delta V-Ordered and compacted so it stayed within guardrails. I also ordered orchestration around SQL endpoint metadata sync so downstream T-SQL read new tables only after they appeared. Result: dashboard freshness went from next-day to around 15 minutes, with one copy of data in OneLake read by every engine. All numbers illustrative.',
            senior: 'Key decisions: no-copy by default — a shortcut for the S3 data rather than a nightly copy — and Direct Lake over Import so there was no refresh schedule and no duplicate. The subtlety people miss is the SQL analytics endpoint: it is a read-only projection with its own metadata sync, so I had to refresh/order around it or downstream steps saw stale schemas. What I\'d watch next: Direct Lake guardrails as the Gold tables grow — if the model crosses the SKU guardrail it silently falls back to DirectQuery, so I keep the Delta compacted/V-Ordered and would size the SKU up before shrinking the model further. If I rebuilt it, I\'d isolate the heavy Spark transforms on their own capacity from day one so they never contend with interactive BI.',
            landmines: [
              '"Why shortcut instead of copying the S3 data?" → reference in place, no duplicate storage, no drift; copy only with a concrete reason.',
              '"Why Direct Lake not Import?" → import-like speed with no copy and no refresh schedule; Import duplicates and goes stale.',
              '"Why were new tables missing in T-SQL at first?" → the SQL endpoint is a read-only projection with its own metadata sync; I refresh/order around it.',
              '"What if Gold grows past the guardrail?" → Direct Lake falls back to DirectQuery silently; compact/V-Order/trim or size up the SKU.',
            ],
          },
        ],
      },

      /* ---------------- Tab 4: Story 2 ---------------- */
      {
        label: '🪞 Story 2 · Mirroring / CDC',
        kind: 'blocks',
        blocks: [
          { t: 'callout', tag: '🪞 Archetype: operational DB → near-real-time analytics', html: 'The "I brought operational data in without hammering production" story. All numbers ILLUSTRATIVE.' },
          {
            t: 'story',
            title: 'Operational DB → mirrored Delta → cross-DB analytics',
            stack: 'Mirroring · CDC · OneLake · cross-database queries',
            oneLiner: 'Brought an operational database into Fabric for near-real-time analytics using mirroring (CDC), without building pipelines or loading production.',
            resumeBullet: 'Mirrored an operational database into OneLake via CDC for near-real-time analytics, joining it with lake data through cross-database queries and avoiding any load on the production system (ILLUSTRATIVE).',
            situation: 'Subscription/CRM state lived in an operational database, and the business wanted it joined with engagement data for near-real-time analytics — but DirectQuery against production was risking the operational system, and nightly exports were stale and heavy.',
            task: 'Get operational data into Fabric with low latency, no production impact, and minimal pipeline maintenance.',
            actions: [
              'Set up **mirroring** to replicate the operational DB into OneLake as near-real-time **Delta via CDC** — no hand-built pipelines.',
              'Confirmed the mirrored tables appeared as normal **Delta in OneLake**, queryable like any other item.',
              'Joined the mirrored data with lakehouse/warehouse data using **cross-database queries**.',
              'Served the combined model to BI via **Direct Lake**, keeping it within guardrails.',
              'Validated freshness and that production load stayed flat (mirroring reads the change feed, not analytical queries on prod).',
            ],
            results: [
              'Operational data available for analytics in near-real-time instead of next-day (ILLUSTRATIVE).',
              'Zero analytical load added to the production database.',
              'No bespoke ingestion pipeline to maintain for this source.',
            ],
            numbers: [
              ['Mechanism', 'mirroring (CDC → Delta)'],
              ['Latency', 'nightly export → near-real-time (ILLUSTRATIVE)'],
              ['Prod impact', 'none added (CDC, not DirectQuery-on-prod)'],
              ['Join', 'cross-database queries with lake data'],
            ],
            code: sql(
`-- Join mirrored operational data (subscriptions) with lake engagement
SELECT s.plan_tier,
       COUNT(DISTINCT e.user_id) AS active_users,
       SUM(e.watch_seconds)      AS watch_seconds
FROM   dbo.gold_daily_engagement AS e
JOIN   mirrored_ops.dbo.subscriptions AS s
       ON e.user_id = s.user_id
GROUP  BY s.plan_tier;`, 'Cross-database join on mirrored Delta'),
            thirty: 'The business needed operational subscription data joined with engagement data in near-real-time, but DirectQuery was risking production and nightly exports were stale. I mirrored the operational database into OneLake — CDC replicates it as near-real-time Delta with no pipelines and no load on prod — then joined it with lake data via cross-database queries and served it through Direct Lake. Near-real-time analytics, zero added production load. (Illustrative.)',
            two: 'Operational subscription/CRM state needed to be analyzed alongside engagement data in near-real-time. DirectQuery against production risked the operational system and nightly exports were stale and heavy. I used mirroring to replicate the operational DB into OneLake as near-real-time Delta via CDC, which needs no hand-built pipelines and puts no analytical load on production because it reads the change feed. The mirrored tables land as normal Delta in OneLake, so I joined them with lakehouse and warehouse data using cross-database queries and served the combined model to Power BI via Direct Lake. The result was near-real-time operational analytics with no added production load and no custom pipeline to maintain. All numbers illustrative.',
            senior: 'The decision that matters: mirroring vs the alternatives. DirectQuery-on-production couples analytics to the operational system\'s performance; nightly exports are stale and heavy; a hand-built CDC pipeline is maintenance you own. Mirroring is the managed CDC replica — near-real-time Delta in OneLake with low touch. The nuance is that mirrored data is first-class OneLake Delta, so cross-database queries and Direct Lake "just work" on it. A trap to flag: a shortcut and mirroring are not the same — a shortcut is a no-copy pointer, mirroring is a managed CDC copy; I chose mirroring here precisely because I needed freshness and isolation from the source, not just a reference. If I extended it, I\'d watch the source change-volume and the capacity cost of maintaining the mirror.',
            landmines: [
              '"Mirroring vs a shortcut?" → shortcut = no-copy pointer; mirroring = managed CDC replica as near-real-time Delta. I needed freshness + isolation, so mirroring.',
              '"Why not DirectQuery to production?" → it puts analytical load on the operational system and couples to its performance.',
              '"How do you query the mirrored data?" → it lands as normal OneLake Delta; join it in place with cross-database queries, no extra copy.',
              '"What does mirroring cost?" → it replicates via CDC; factor the ongoing sync and source change-volume into capacity planning.',
            ],
          },
        ],
      },

      /* ---------------- Tab 5: Story 3 ---------------- */
      {
        label: '🚦 Story 3 · Capacity incident',
        kind: 'blocks',
        blocks: [
          { t: 'callout', tag: '🚦 Archetype: diagnose & fix a capacity throttling incident', html: 'The "it broke and I fixed it" story — Fabric-native. This is where seniority shows. All numbers ILLUSTRATIVE.' },
          {
            t: 'story',
            title: 'Capacity throttling incident → smoothing + right-sizing + isolation',
            stack: 'Capacity Metrics app · smoothing/throttling · F-SKU · workload isolation',
            oneLiner: 'Diagnosed a daily slowdown where reports timed out while batches ran, traced it to capacity throttling, and fixed it by rescheduling, right-sizing, and isolating the heavy workload.',
            resumeBullet: 'Diagnosed and resolved a Fabric capacity-throttling incident — identified the CU driver in the Capacity Metrics app and cleared interactive throttling by rescheduling and isolating the heavy batch and right-sizing the F-SKU (ILLUSTRATIVE).',
            situation: 'Every afternoon, reports loaded slowly and some errored out for users, while scheduled pipelines and a Spark batch kept running — a "half-down" capacity that recovered later in the day.',
            task: 'Find the root cause and make the shared capacity reliable for interactive BI without just throwing money at a bigger SKU.',
            actions: [
              'Opened the **Fabric Capacity Metrics app** and found **sustained >100% CU with carryforward/overage climbing** in the slow window.',
              'Ranked items by CU and identified a heavy **Spark/warehouse batch** as the driver — the slow reports were victims of contention.',
              'Recognized **tiered throttling**: interactive requests were being delayed then rejected first, before background work (hence reports erroring while batches ran).',
              'Rescheduled the batch **off-peak**, **right-sized the F-SKU** to peak concurrent demand, and **isolated** the noisy workload onto its own capacity to protect BI.',
              'Added **alerting** on rising carryforward so the next overload is caught before users feel it.',
            ],
            results: [
              'Interactive throttling cleared; reports loaded reliably during business hours (ILLUSTRATIVE).',
              'Overall spend controlled — isolation + scheduling rather than a permanently oversized capacity.',
              'Early-warning alerting in place on CU/carryforward trends.',
            ],
            numbers: [
              ['Diagnosis', 'Capacity Metrics app: sustained >100% CU, carryforward rising'],
              ['Culprit', 'background Spark/warehouse batch (not the slow report)'],
              ['Fix', 'reschedule off-peak + right-size F-SKU + isolate workload'],
              ['Prevention', 'alert on rising carryforward (ILLUSTRATIVE)'],
            ],
            thirty: 'Reports were timing out every afternoon while batches kept running. In the Capacity Metrics app I saw sustained over-100% CU usage with carryforward climbing, and traced it to a heavy Spark batch — the reports were victims of contention. Fabric throttling is tiered, so interactive requests were delayed then rejected first. I moved the batch off-peak, right-sized the SKU, and isolated the noisy workload, then added alerting on carryforward. Interactive throttling cleared. (Illustrative.)',
            two: 'Users reported that every afternoon reports loaded slowly and some errored, while scheduled jobs still ran — a "half-down" capacity that recovered later. I went to the Fabric Capacity Metrics app and found sustained CU usage above 100% with carryforward accumulating during that window. Ranking items by CU, the driver was a heavy Spark/warehouse batch; the slow reports were just victims of contention on the shared capacity. I explained the symptom with tiered throttling: Fabric smooths usage and, under sustained overload, delays then rejects interactive requests before background ones — which is exactly why reports errored while batches ran. The fix was structural and cost-aware: reschedule the batch off-peak, right-size the F-SKU to peak concurrent demand, and isolate the noisy workload onto its own capacity so interactive BI is protected. I also added alerting on rising carryforward so the next overload is caught before users feel it. Throttling cleared without permanently oversizing. All numbers illustrative.',
            senior: 'The core insight is the capacity model: all Fabric workloads share one capacity, and Fabric uses smoothing — bursting plus carryforward — so short spikes are absorbed and only sustained overload throttles. Throttling is tiered (interactive delay → interactive rejection → background rejection), which is why users felt it first. The diagnostic discipline is: capacity before any single query, because the loudest symptom is usually the victim. On remediation I deliberately ordered levers by cost: schedule off-peak (free), isolate (costs a capacity), scale (costs more) — rather than reflexively buying a bigger SKU. Throttling also does not clear the instant load drops; the overage has to drain. If I rebuilt the platform, I\'d isolate heavy transforms from interactive BI from day one and alert on carryforward proactively. The trap I avoid: "just flip reports to Import" — refreshes still consume CUs on the same capacity, so it does not fix contention.',
            landmines: [
              '"Why did reports error while batches ran?" → tiered throttling: interactive requests are delayed then rejected before background work.',
              '"Why not just buy a bigger SKU?" → order levers by cost: schedule off-peak first, then isolate, then scale; bigger SKU pays peak all the time.',
              '"Would Import mode fix it?" → no — refreshes still draw CUs on the same shared capacity.',
              '"Why didn\'t it clear immediately when the batch stopped?" → smoothing has to work off the accumulated carryforward first.',
              '"How did you measure it?" → the Fabric Capacity Metrics app: CU per item, throttling state, and carryforward/overage.',
            ],
          },
        ],
      },

      /* ---------------- Tab 6: Q&A ---------------- */
      {
        label: '💬 Interview Q&A',
        kind: 'qa',
        editKey: 'fb-stories',
        groups: [
          {
            group: 'Telling the story',
            items: [
              { q: '"Tell me about a Fabric platform you built."', a: 'Lead with the 30-second hook: the business problem, what you built (no-copy ingestion → medallion lakehouse on OneLake → Direct Lake serving), and the headline result with a number. Then let them pull you deeper. Spend your time on decisions (shortcut vs copy, Direct Lake vs Import, capacity sizing) and results, and include one incident — a capacity throttle or Direct Lake fallback — that you diagnosed and fixed. Keep your metrics honest and labelled as your own.', difficulty: 'core' },
              { q: 'How do you make a Fabric answer sound hands-on, not studied?', a: 'Decisions + numbers + a failure. Name the choices (shortcut not copy, mirroring not DirectQuery-on-prod, Direct Lake not Import) and why, anchor with real numbers whose source you can explain (Capacity Metrics app, Performance Analyzer, query insights), and tell one incident you diagnosed and fixed — capacity throttling is the most Fabric-native example.', difficulty: 'intermediate' },
              { q: 'What if they ask about something you didn\'t do?', a: 'Be honest — say what you owned and didn\'t, then show you understand the part you didn\'t do. Fabricating unravels under follow-ups; sound judgement about the gap is itself a good signal. (And keep your story\'s numbers illustrative-but-yours, never invented precision you cannot defend.)', difficulty: 'core' },
            ],
          },
          {
            group: 'Architecture decisions',
            items: [
              { q: 'Shortcut, mirroring, or pipeline — how do you choose?', a: 'Match the mechanism to the source. Data already in S3/ADLS → a OneLake shortcut (reference, no copy, no drift). An operational DB needing low-latency analytics → mirroring (CDC → near-real-time Delta, no pipelines, no prod load). Batch/stream files needing transformation → pipelines orchestrating Dataflows Gen2 or notebooks. Prefer no-copy by default; copy only with a concrete reason.', difficulty: 'core' },
              { q: 'Why Direct Lake over Import or DirectQuery for serving?', a: 'Direct Lake reads Gold Delta from OneLake directly — import-like speed with DirectQuery-like freshness and no copy or refresh schedule. Import duplicates and goes stale; DirectQuery is fresh but slower per query. The caveat: Direct Lake needs a Fabric capacity and has per-SKU guardrails, so I keep the Delta V-Ordered/compacted and size the SKU to avoid silent DirectQuery fallback.', difficulty: 'intermediate' },
              { q: 'How do you run Dev/Test/Prod and promote changes in Fabric?', a: 'Git integration to version items, plus deployment pipelines to promote Dev→Test→Prod with deployment rules — reviewable, repeatable, rollback-able releases instead of editing production directly. Workspaces under a domain, with Purview for catalog/lineage/labels.', difficulty: 'advanced' },
            ],
          },
          {
            group: 'Operations & incidents',
            items: [
              { q: 'Walk me through a capacity throttling incident.', a: 'Good template: reports slow/erroring each afternoon while batches run. In the Capacity Metrics app I see sustained >100% CU with carryforward climbing, and the driver is a heavy Spark/warehouse batch — the slow reports are victims of contention. Throttling is tiered, so interactive is delayed then rejected before background, which explains the pattern. Fix by cost order: reschedule off-peak, isolate the noisy workload, right-size the SKU; alert on rising carryforward to catch the next one early. (Numbers illustrative.)', difficulty: 'core' },
              { q: 'A Direct Lake report got slow — how do you diagnose it?', a: 'Use Performance Analyzer (and capacity/semantic-model diagnostics) to check whether queries fell back to DirectQuery. Fallback is silent and per-query, triggered by exceeding a per-SKU guardrail (rows, files, model size) or an unsupported case. Fix by shrinking the model (compaction, V-Order, fewer columns, partitioning) or moving to a larger SKU — not by switching to Import.', difficulty: 'intermediate' },
              { q: 'Why were new Spark-written tables missing from your T-SQL at first?', a: 'The SQL analytics endpoint is a read-only projection over the Lakehouse with its own metadata sync, and only Delta tables appear. New tables can lag until the endpoint syncs, so I refresh its metadata and order orchestration so downstream T-SQL reads them only after they appear — rather than assuming Spark writes are instantly visible everywhere.', difficulty: 'advanced' },
            ],
          },
        ],
      },
    ],
  };
})();
