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
