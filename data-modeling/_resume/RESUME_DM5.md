# Resume notes — Data Modeling step 5 (paused by user; NOT deployed)

Live on main: steps 1–4 (PRs #298–#302).
This branch adds step 5 (WIP):
- Engine (done, tested): src/db/lab-tasks.js (step.task: sort/order/pick/sql), src/engine/sql.js (lazy sql.js loader),
  vendor/sql-wasm.{js,wasm} (sql.js 1.17.0, MIT), task CSS at end of styles/app.css, wired in app.js after the quiz.
- Gates: db-scale/tools/validate-tasks.mjs (runs SQL tasks in node), db-scale/tools/check-tasks.cjs (browser: cards render,
  each SQL reference answer passes via Show answer → Run & check).
- Stubs wired (Interactive Labs, TOTAL 122): sql-practice-joins, sql-practice-windows, sql-practice-metrics.
- Brief for agents: data-modeling/_resume/DM5_BRIEF.md (copy at scratchpad DM5_BRIEF.md). Agent split:
  A normalization-lab, scd-lab, er-builder-lab · B star-schema-query-lab, single-table-lab, schema-evolution-lab,
  end-to-end-model-simulator · C sql-practice-joins · D sql-practice-windows · E sql-practice-metrics ·
  F two sql tasks on each of the 8 case-*.js metric-SQL steps.

## Status at pause (per agent) — updated after agent reports

## To finish step 5
1. Resume each agent's remaining work (status above), run every gate in DM5_BRIEF.md per slug.
2. Commit, worktree snapshot, full validation (validate-tasks, check-tasks, beats both viewports on changed slugs,
   full-course check-scenes, contrast, validate-checks), delete data-modeling/_resume/, deploy via PR.
3. If a stub is unfinished at deploy time, unwire it from app.js + catalog.js (TOTAL back down) rather than ship it.

### Agent B (star-schema-query-lab, single-table-lab, schema-evolution-lab, end-to-end-model-simulator): NOT STARTED (no files touched).
Plan: star — sort columns (step 0), pick dims (2), SQL West revenue reproducing scene figures $42,100/$18,500/$39,700/$21,300 (3),
new fan-out step with fact_returns, new window step (MoM LAG, top-2 per category). single-table — sort patterns base vs GSI (1),
pick sort key newest-first (2), SQL item collection `sk LIKE 'ORDER#%' ORDER BY sk DESC` (3), new step: order design steps.
schema-evolution — order phases (2), SQL backfill UPDATE incl. single-word name + NULL (3), pick pre-drop checks (4), new step: pick
backward-compatible changes. FIX: phase order should be Expand → Dual-write → Backfill (lesson currently backfills first; rows written
between backfill and dual-write go stale) — reorder step 2 body + scene. end-to-end — sort conceptual/logical/physical (0), pick
types/constraints (3), SQL anti-join orphan post_tags (4), new step: home-page query latest 3 published posts + author + TAG count
(no comments table; add post.status so drafts can be newest — NULL published_at wouldn't catch a missing filter).

### Agent D (sql-practice-windows): NOT STARTED (stub untouched, no hud block). Reuse grid/sqlCard/slidingFrame exported by
src/db/sql-window-patterns-scene.js (existing theory lesson sql-window-patterns — practice lesson should link to it, not repeat it).
Planned dataset: users u1–u5 (US/DE); events 23 rows (dupes 8/9 and 15/16; u2 gap exactly 30 min so > vs >= differ; u5 single
event; day gaps); payments 13 rows, paid_at date, ties u1 20/20 & u2 50/50, two payments on Mar 1/2/3/8, none Mar 7, u5 none, total 405.
Steps 0 intro + % of total SUM() OVER (); 1 latest per user ROW_NUMBER (tie → event_id); 2 top amounts DENSE_RANK (6 rows vs RANK 5
vs ROW_NUMBER 4); 3 running total ROWS vs RANGE on Mar 1 tie; 4 7-day moving avg + date spine (say "round to 2 decimals");
5 LAG days since previous active day; 6 sessionization gap > 30 min via strftime('%s'); 7 islands one row per streak;
8 FIRST_VALUE/LAST_VALUE default-frame trap; 9 mixed: top spender per country + share, days between 1st and 2nd payment; 10 recap + sort.

### Agent A (normalization-lab, scd-lab, er-builder-lab): NOT STARTED (no files touched). Labs have 6 steps each, no beats/asides/tasks.
Plan: normalization (6→7) — pick anomalies (0); SQL products stored >1 way (trap COUNT(name)>1 also lists Pen: 1 name, 2 prices → use
COUNT(DISTINCT name)) (1); sort FDs partial/transitive/full (3); sort columns into the four 3NF tables (4); new step 5 "Rejoin": SQL rebuild
wide row with inner joins (traps: customer w/o orders, product never ordered, order w/o lines) + SQL per-customer order count & revenue
(COUNT(DISTINCT) after join). scd (6→8) — Type 1 pick reports that change; Type 2 order the 5 MERGE steps; new as-of join step: SQL revenue
by region at time of sale using `sale_date BETWEEN effective_from AND effective_to` (lab closes rows inclusively the day before; sales on
boundary days; is_current or strict < must differ); new audit step: SQL LEAD to find gaps/overlaps (include a clean 3-row customer);
recap sort scenarios into Types 0/1/2/3/6 (+ short intro paragraph for 0 and 6). er-builder (6→7) — sort phrases entity/attribute/
relationship (0); pick cardinality + FK side; sort attributes onto Member/Book/Loan; new "query it" step: SQL books on loan per member incl.
zero (traps: WHERE return_date IS NULL drops Eve; COUNT(*) gives Dee 1; inner join drops both). Beats only needed on new steps.

### Agent C (sql-practice-joins): NOT STARTED (stub untouched). Scene can import grid/sqlCard from sql-window-patterns-scene.js.
Dataset (one setup string): customers 8 (Ana, Ben, Caro, Dev, Eli, Fay, Gus, Hal; Gus+Hal no orders; referrals Ben,Caro←Ana, Dev←Ben,
Fay←Caro, Hal←Eli; Hal moves to Lisbon); orders 101–109 (101,102 Ana both 64; 104 cancelled; 108 pending; 109 guest NULL customer_id →
breaks NOT IN); order_items multi-item on 101,102,105,106; products 6 (gift card NULL category; pen never sold); refunds 4 (order 101 two
refunds of 12); orders_raw landing table with 106 loaded twice. Steps: 0 intro + SQLite dialect + warm-up date filter; 1 LEFT JOIN with
condition in ON (paid orders per customer); 2 anti-join NOT EXISTS (starter NOT IN returns nothing); 3 GROUP BY + HAVING ≥75; 4 COUNT(*)
vs COUNT(col) vs COUNT(DISTINCT) per city + pick; 5 fan-out trap, aggregate items before joining; 6 pivot SUM(CASE)/FILTER (trap
COUNT(CASE … ELSE 0)); 7 self-join referrals incl. 0; 8 dedupe orders_raw (trap SUM(DISTINCT)); 9 interview Q: paid revenue by category
with NULL → 'Uncategorized' + distinct buyers, follow-up net revenue per customer after refunds; 10 recap + sort.

### Agent F (8 case studies, 16 SQL tasks): NOT STARTED (no files touched). Put each task right after the step's `scene:` line.
Scope: music-streaming has 3 metric steps — do Per artist + Top N (Retention optional 17th); ad-attribution: tasks on Attribution and
CTR & CPA (not the Dedup step). Planned: social-feed — DAP/day 9–11 Mar (traps COUNT(*), reshare filtered) + 24h like-rate per post
(Ben double like, Dee at 25h outside, Ben after midnight inside, viewed post 0 likes). ride-sharing — completion rate + avg wait per city
for local day (UTC date makes SF 100%) + driver utilisation with midnight cut via date table (Kai trip 705). home-rentals — April occupancy
from ~92-row nightly table (traps check-in month 46.7%, group by listing_key splits L10, blocked nights) + search-to-book 5 searchers/2
bookers = 40% (÷searches 25%, WHERE vs ON, eli declined, cara too late, ada duplicate). music — streams & listeners per artist (p3 loaded
twice, skips <30 s; Nova 4/3, Kito 2/1, Lumen 2/2) + top-2 per country keeping ties with RANK (GB tie; DENSE_RANK/ROW_NUMBER differ).
ecommerce — GMV & net 3–4 Mar shipped only (join shipments $170, two partial refunds on L6, EUR conversion) + repeat rate 33.3%.
payments — auth rate per network 2 Mar (risk-blocked not sent, per attempt, int division, 3 Mar attempt) + net volume per merchant per
day (fees/payout/dispute fee excluded). chat — messages per active user 3 Mar = 2.6 (system notice, dup opens) + median first response
over 1:1 chats 12 min (LEAD trap, mean, group chat). ads — last click within 7 days (window, invalid clicks, post-conversion click,
other advertiser, first vs last) + CTR/CPA for LA day via date(ts,'-7 hours') (impr×clicks join 15 rows; UTC date CTR 50%).

### Agent E (sql-practice-metrics): NOT STARTED (stub untouched). hud plan: DM5-E block after /DM4-E with pmQuestion, pmAnswer, pmTrap;
reuse activeUsers, cohortSize, retainedPct, funnelSteps, convRate, expUnits, expArms, grain, dupRows.
Dataset through 2026-03-31: users u1–u3 signup 01-05, u4–u5 02-02, u6 02-16, u7–u8 03-02, u9 03-27 (immature); events ~28 rows (u7 event
03-01 23:50 before signup; u4 exact dup 02-03 08:15; funnel view_template→create_doc→share_doc, u3 creates before viewing, u5 creates 12 days
after viewing); orders 10 rows amounts 9,24,9,12,18,30,9,24,48,120; assignments (u8 in both variants; u2 logged twice in treatment →
HAVING COUNT(*)>1 trap); dim_user SCD2 valid_to exclusive (u1 basic→pro 03-01; u3 basic→free 03-15; u5 basic→pro 03-15 with order 03-15).
Expected (hand-computed, not yet run): 0 pre-signup u7 + dup u4×2; 1 DAU 03-02..08 = 1,2,0,1,1,0,1; 2 MAU Jan 3/4 user-days, Feb 5/5,
Mar 7/13 → ~6.0%; 3 D1/D7 by daily cohort excl 03-27: 01-05 66.7/33.3, 02-02 50/50, 02-16 0/0, 03-02 50/100; 4 funnel 5→3→2;
5 growth Jan 3/0/0/0, Feb 3/2/0/1, Mar 3/3/1/2; 6 A/B both-variants u8, control 1/3, treatment 2/3; 7 revenue by plan at purchase
basic 39 pro 264 (current plan gives pro 285 free 18); 8 March ARPU 249/7=35.57, median 27 (mean 41.5); 9 by signup month Jan 3,3,219,73.0,87.7%
Feb 3,1,36,12.0,66.7% Mar 3,1,48,16.0,100%; 10 recap sort trap→fix.
Brief fix applied: week start is date(d,'-6 day','weekday 1').

## All six agents paused cleanly at reading/planning stage — NO lesson/scene/hud files were edited. Engine + stubs are committed.
