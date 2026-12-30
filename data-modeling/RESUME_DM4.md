# Resume notes — Data Modeling step 4 (paused by user; NOT deployed)

Live on main: steps 1–3 (PRs #298, #299, #300, #301) incl. checks on 103 lessons.
This branch adds (uncommitted-to-main) step 4:
- New section "09 Interview Case Studies" (8 cases, wired in app.js + catalog; Labs → 10, Mastery → 11; TOTAL 119).
  Slugs: case-social-feed, case-ride-sharing, case-home-rentals, case-music-streaming, case-ecommerce-orders,
  case-chat-messaging, case-payments, case-ad-attribution. hud.js has DM4-A..E marker blocks.
- Reworked mastery pages: modeling-quiz (50+ q via step.quiz), mock-modeling-interview (multi-round),
  interview-center (framework + rubric), concept-map, modeling-roadmap, modeling-cheat-sheet, modeling-glossary.
Briefs (scratchpad, may be gone): DM4_CASE_BRIEF.md, DM3_NEW_BRIEF.md, CHECKS_BRIEF.md, DM_BEATS_BRIEF.md.
Briefs are summarised in commit messages of this branch.

## Status at pause (per agent) — see below; updated after agent reports

### Agent C — case-ecommerce-orders, case-chat-messaging: DONE (all gates passed; re-run gates once: a final text tweak
in chat after the last run). hud DM4-C keys: ecOrders, ecGmv, chMsgs, chKey. Doubt: Discord ((channel_id,bucket),message_id) claim unverified.

### Agent E — mastery pages (hud DM4-E keys: qzSet,qzQs,qzBank,mkRound,mkMin,icStep,icRound)
- modeling-quiz: DONE — 8 sets, 57 questions (A/B/C/D 15/14/14/14); validate-checks + beats (both viewports) pass;
  still run check-contrast + scene-inventory.
- mock-modeling-interview: PARTIAL — content + scene complete (food-delivery app; customer 42, restaurant 7 Austin,
  order 1001 18:02/18:21/18:39 vs promise 18:40, courier 9; 8 steps, 21 quiz qs). Not gated yet: validate-checks, option-length
  balance (correct option must not be longest), beats both viewports (fix tag-over by tagging the card not a row), contrast, inventory.
- interview-center: NOT STARTED (old page still there). Design: fitness-tracking app (users, workouts, devices, challenges,
  challenge_members); grain one row per workout; metric activation_14d = share of new users with ≥3 workouts in first 14 days,
  immature cohorts excluded. 9 steps: 0 the loop (4 round types: product-sense metrics, data modeling, SQL, pipeline design);
  1 framework steps 1–2 clarify + entities & grain (6 framework chips on left rail); 2 OLTP incl. challenge_members junction;
  3 analytics: fact_workout + dim_user (SCD2) + dim_date + dim_activity; 4 metric SQL (spec card, sample output, trap chips);
  5 scale & change; 6 scoring rubric strong vs weak (+3-question quiz); 7 myth: common mistakes paired with fixes;
  8 recap: study map, 4 bands (one per round type) with lesson + case-study chips. Plus a lesson check. Metrics icStep, icRound.

### Agent A — case-social-feed: DONE (all gates). case-ride-sharing: DONE except contrast + screenshots not confirmed
(if contrast fails, likely the tinted 'geo' heat-grid cells). hud DM4-A: sfrStage, sfrResult.
### Agent B — case-home-rentals, case-music-streaming: DONE (all gates; final combined re-run unseen). hud DM4-B: hrOccupancy, msStreams.
### Agent D — case-payments, case-ad-attribution: beats (both viewports), validate-checks, inventory pass. TODO: contrast;
look at ad-attribution screenshots (all) and payments steps 5–10 + step 1 (cards moved). hud DM4-D: pyStage..adCpa (8 keys).
### Agent F — concept-map, modeling-roadmap: DONE (beats at 1440; 1280 not run). Case-study links are "suggested prep" from
titles only — re-check against built cases. modeling-cheat-sheet: PARTIAL (content+scene complete; TODO 1280 run,
validate-checks, contrast, screenshots). modeling-glossary: NOT STARTED. Design: reuse glossaryGroup (≤6 rows, defs < ~90 chars);
add 6th row: normalization "minimal cover", dimensional "OBT" (+ SCD types 0–7), NoSQL "conditional write". New groups:
1 Events & sessions (tracking plan, event envelope, identity map, event vs arrival time, session); 2 Users & cohorts (DAU/MAU
non-additive, cumulative table, cohort, D7 retention classic/bracket/unbounded, growth accounting); 3 Funnels & experiments
(funnel, conversion window, ITT, triggered analysis, SRM); 4 SQL & loads (ROWS vs RANGE frame, gaps & islands, idempotent load,
lookback window, inferred member); 5 Lakehouse & quality (table format, time travel, COW/MOR, data contract, write-audit-publish);
6 Money, tenants & IDs (double entry + reversing entries, idempotency key, tenant_id-first key, RLS, UUIDv7/Snowflake id);
7 Deletes, shapes & access (soft delete, crypto-shredding, polymorphic association, exclusive arc, EAV, RBAC/ReBAC tuple);
8 Time, JSON & bookings (timestamptz, IANA zone, JSONB containment + GIN, exclusion constraint, booking hold). Take definitions
from the section 07/08 lessons themselves. Renumber goals; add a check.

## To finish step 4
1. Build interview-center (design above) and modeling-glossary (design above); finish mock-modeling-interview gates.
2. Run the TODO gates listed above; re-check concept-map/roadmap case links against the built cases.
3. Commit, worktree snapshot, full validation (beats both viewports on changed slugs, full-course check-scenes, contrast,
   validate-checks), delete this file, deploy via PR, then step 5 (interactive labs + SQL practice).

Briefs and the screenshot script are copied into data-modeling/_resume/ (delete that folder before deploying). Brief paths that point to the scratchpad: use the _resume copies instead.
