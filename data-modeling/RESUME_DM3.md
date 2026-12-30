# Resume notes — Data Modeling audit build (paused by user after DM-2 deploy)

Plan: DM-1 fixes (DEPLOYED PR #298) → DM-2 deepen (deploying) → DM-3 new sections → DM-4 interview track → DM-5 labs.
Briefs: DM1_FIX_BRIEF.md, DM2_DEEPEN_BRIEF.md, DM3_NEW_BRIEF.md, DM4_CASE_BRIEF.md, DM_BEATS_BRIEF.md, CHECKS_BRIEF.md (this dir).

## DM-3 status (18 lessons; stubs wired in app.js + catalog sections 07/08; hud.js has DM3-A..F marker blocks)
Agent C: sql-window-patterns DONE (gates pass); late-arriving-idempotent-loads PARTIAL (stub on disk; design: events e101–e105,
  e104 happens Mar 5 arrives Mar 7 → Mar 5 DAU 3 vs true 4; views: event vs arrival time, late event, lookback window, job ran twice,
  partition overwrite + backfill, MERGE on event_id, inferred members, lookback calc, recap; check answer D);
  lakehouse-table-formats NOT STARTED. hud keys added in DM3-C block: winFrame,outRows,lateEvents,dupRows,rewritten,snapshots,dataFiles.
  sql-window-patterns-scene exports grid, sqlCard, slidingFrame, cardShell for reuse.

## DM-4 (not started) — after DM-3: per-lesson checks for ~93 older lessons (CHECKS_BRIEF), 8 case studies (DM4_CASE_BRIEF; section
"Interview Case Studies" before Labs), interview-center framework+rubric, multi-round mock interview, quiz → 50+ questions using step.quiz
(renderQuiz in learn-cards.js; validator supports it), update concept-map/roadmap/cheat-sheet/glossary for new sections.
## DM-5 (not started): interactive labs + SQL practice.
Agent D: data-contracts-quality DONE (gates pass, check C); ledger-money-modeling NOT STARTED (design: E1 $100 top-up, E2 Ada pays Ben
  $25 + $0.50 fee, E3 reversing fee refund, E4 FX $10→¥1,512 @151.20; float-drift calc 0.10×1e6: float32 100,958.34 / double
  100,000.0000013 / cents exact); multi-tenancy NOT STARTED. hud DM3-D block keys: dqTests,dqFails,dqCaught (used), lgEntries,lgPostings,
  lgNet,lgAda,mtTenants,mtModel,mtLeaks (reserved).
Agent F: permissions-rbac DONE (check C), booking-inventory DONE (check B) — gates pass; timezones-timestamps NOT STARTED (design:
  Europe/Berlin + America/New_York, 2027 DST: EU Mar 28, NY Mar 14 & Nov 7; myth "timestamptz stores the zone"; check D).
  hud DM3-F keys: grants,authz,doubleBooked,guard (used), storedAs,zone (reserved). Nits: rbac 'scoped' step has empty middle space;
  booking race-odds step metric doubleBooked shows string "63% risk".
Agent E: id-generation DONE (check C), soft-delete-audit-gdpr DONE (check D) — gates pass; polymorphic-eav-json NOT STARTED (plan:
  commentable_type no FK; exclusive arc CHECK(num_nonnulls(...)=1); shared supertype; EAV + pivot cost; JSONB + GIN; generated columns;
  myth "JSONB is schemaless"; recap; check B). hud DM3-E keys: idBits,idSortable,idCoord,idLocality,piiCopies,erasure (used), typeSafety.
Agent A: event-tracking-schema DONE (check B), sessionization DONE (check D) — gates pass; active-users-cumulative NOT STARTED (plan:
  users 101–104 over Mar 2–8, DAU sum 12 vs WAU 4; myth "MAU = sum of DAU"; user-day table; cumulative FULL OUTER JOIN snapshot with
  array / 28-bit bitmap; L1/L7/L28 + stickiness from one scan; calc: naive scan cost grows with window, cumulative doesn't (must differ
  from aggregate-tables' DAU≠MAU calc); date spine + ROWS vs RANGE trap). hud DM3-A keys: eventTypes,sessions,gapRule (used),
  activeUsers,lookback (reserved). NOTE: contrast tool crashes when a tall calc pushes the scene below 900px — keep calcs ≤4 inputs.
Agent B: retention-cohorts DONE (check B), funnel-analysis DONE (check D) — gates pass; experiment-data-model NOT STARTED (plan:
  experiments/variants/assignments/exposures/metric events; ITT vs triggered; metrics only after exposure; unit of randomization vs
  analysis, hash assignment; per-unit-day metric tables; SRM calc 50,600 vs 49,400 → chi² 14.4, p≈1.5e-4; variant logged vs derived;
  guardrails; myth peeking/novelty; check C). hud DM3-B keys: cohorts,cohortSize,retainedPct,funnelSteps,convRate (used), expUnits,expArms.

## DM-3 summary at pause: DONE 10/18 — event-tracking-schema, sessionization, retention-cohorts, funnel-analysis, sql-window-patterns,
data-contracts-quality, id-generation, soft-delete-audit-gdpr, permissions-rbac, booking-inventory.
NOT STARTED 8: active-users-cumulative, experiment-data-model, late-arriving-idempotent-loads, lakehouse-table-formats,
ledger-money-modeling, multi-tenancy, polymorphic-eav-json, timezones-timestamps (stubs, wired).
