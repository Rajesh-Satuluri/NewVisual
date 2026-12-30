# Brief: DM-5 — Interactive labs + SQL practice (Data Modeling course)

App: /home/user/NewVisual/data-modeling (zero-dependency ES-module SPA). Conventions for lessons, scenes, beats, learn cards,
hud metrics and gates are in /home/user/NewVisual/data-modeling/../ — READ these first:
- /tmp/claude-0/s/155504540746/scratchpad/DM3_NEW_BRIEF.md (lesson/scene/beats/metrics conventions + gate commands)
- /tmp/claude-0/s/155504540746/scratchpad/DM_BEATS_BRIEF.md (beats), CHECKS_BRIEF.md + DM_CHECKS_NOTE.md (check format)
- Exemplar finished lessons: src/content/case-social-feed.js (+ scene), src/content/retention-cohorts.js, src/content/funnel-analysis.js.

Do NOT commit, push or touch git. Edit ONLY your own files (listed in your prompt) plus your own `// ── DM5-<letter> ──` block
in src/db/hud.js (create it at the end of the metric blocks, after DM4-E, if you need metric keys; keep other blocks untouched).

## What is new: hands-on tasks (step.task)
The engine is built: src/db/lab-tasks.js (read its header) + src/engine/sql.js. A step can carry `task:` = one task object
or an array. The cards render below the scene. Kinds:
- `sort`  { kind:'sort', title, prompt, buckets:['A','B',…], items:[{ text, bucket:<index>, why }], explain? }
- `order` { kind:'order', title, prompt, items:[{ text, why? }], explain? }   ← author items in the CORRECT order; the UI shuffles
- `pick`  { kind:'pick', title, prompt, options:[{ text, ok:true|false, why }], explain? }  (choose all that apply)
- `sql`   { kind:'sql', title, prompt, setup:'CREATE TABLE …; INSERT …;', tables:['t1','t2'], starter?, solution,
            ordered?:true, hints:['…','…'], explain:'…' }
  The learner's query runs in the browser on SQLite (sql.js) against a fresh DB built from `setup`; its result is compared to
  the `solution`'s result: column NAMES ignored, values compared (numbers rounded to 4 dp), row order only if `ordered:true`.
  SQLite dialect rules for setup/solution (say "SQLite dialect" once in the lesson so learners aren't surprised):
  - dates as TEXT 'YYYY-MM-DD' / 'YYYY-MM-DD HH:MM:SS'; use date(), strftime('%Y-%m', d), julianday(a)-julianday(b),
    date(d,'+7 day'), date(d,'-6 day','weekday 1') for the Monday week start (NOT date(d,'weekday 1','-7 day'), which is wrong when d is a Monday). No DATE_TRUNC, no INTERVAL, no ::casts, no ILIKE.
  - Window functions, CTEs (incl. recursive), FILTER (WHERE …) on aggregates, NULLS FIRST/LAST, UPSERT (ON CONFLICT) all work.
  - Integer division truncates: use 1.0*x/y or ROUND(100.0*x/y, 1).
  - No RIGHT/FULL JOIN worries: SQLite ≥3.39 supports them, but prefer LEFT JOIN.
  - Make the solution deterministic: if a result has ties or ordering matters, add ORDER BY and set `ordered:true`.
  Keep datasets SMALL (5–25 rows per table) so the learner can eyeball them, but large enough that wrong queries give a
  visibly different result (include the traps: duplicate events, NULLs, a user with no orders, a late event, ties).
  `starter` must NOT already produce the answer (validator checks). Give 2–3 progressive `hints` and an `explain` (shown on
  success) that names the trap the task tests.
- Tasks persist (localStorage) like checks.

## Gates (run from /home/user/NewVisual, NODE_PATH=$(npm root -g)); all must end at 0 issues/problems:
  node db-scale/tools/validate-tasks.mjs data-modeling --only <slugs>         (runs every SQL task on sql.js in node)
  node db-scale/tools/check-tasks.cjs data-modeling --only <slugs> --shots /tmp/claude-0/s/155504540746/scratchpad/dm5<letter>/tasks
        (browser: each card renders, each SQL reference answer passes via Show answer → Run & check)
  node db-scale/tools/check-scenes.cjs data-modeling --beats --only <slugs>
  node db-scale/tools/check-scenes.cjs data-modeling --beats --only <slugs> --viewport 1280x800
  node db-scale/tools/check-contrast.cjs data-modeling --only <slugs>
  node db-scale/tools/validate-checks.mjs data-modeling --only <slugs>
  node db-scale/tools/scene-inventory.cjs <slug> data-modeling
Also LOOK at the task screenshots (--shots) and at scene screenshots (beatshot.cjs, see DM3 brief) for every step you change.
Also test your SQL against wrong-but-plausible queries yourself (e.g. COUNT(*) vs COUNT(DISTINCT), missing LEFT JOIN): the wrong
query must give a different result from the solution, otherwise the task doesn't test the trap. You can do this with a small
node script using the vendored engine: require('/home/user/NewVisual/data-modeling/vendor/sql-wasm.js')({locateFile:f=>
'/home/user/NewVisual/data-modeling/vendor/'+f}).then(SQL=>{ const db=new SQL.Database(); db.exec(setup); console.log(db.exec(q)); }).

## Quality bar
Interview-grade: the SQL patterns product companies actually ask (dedupe with ROW_NUMBER, anti-joins, fan-out traps, distinct
counts, conditional aggregation, running totals, LAG/LEAD, sessionization, gaps & islands, retention/cohorts, funnels,
DAU/MAU, SCD2 as-of joins, top-N per group, median/percentiles). Correct, unambiguous prompts (state output columns and
grain exactly: "one row per category, columns category, revenue, ordered by revenue desc").
