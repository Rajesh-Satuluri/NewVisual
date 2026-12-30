# Brief: DM-3 — build NEW Data Modeling lessons (product-company interview coverage)

Repo `/home/user/NewVisual`, app `data-modeling/` (vanilla ES modules, no build, no deps). Two new course sections:
**"Product Analytics Modeling"** and **"Application Data Patterns"**. Each of your lessons already exists as a STUB that is wired
into the app and catalog: `data-modeling/src/content/<slug>.js` (exports `<camelSlug>Lesson`) and
`data-modeling/src/db/<slug>-scene.js` (exports `render<PascalSlug>Scene`). **Replace both stubs entirely** with the real lesson,
keeping those exact export names and the `id`. Do not edit app.js / catalog / engine / styles / tools.

## Read first (exemplars — match their shape, quality and density)
- `data-modeling/src/content/star-schema.js` + `src/db/star-schema-scene.js` (schema2d canvas, beats on every step, asides).
- `data-modeling/src/content/temporal-tables.js` + scene (time2d engine: timelines, spans, log stacks).
- `data-modeling/src/content/single-table-design.js` + scene (nosql2d engine).
- Engines: `src/engine/schema2d.js` (tableCard, connector, chip, band, caption, assemble, VW), `time2d.js`, `nosql2d.js`, `graph2d.js` — read headers.
- Beats: `/tmp/claude-0/s/155504540746/scratchpad/DM_BEATS_BRIEF.md` (format, targets, effects, tools) — every step needs 3–6 beats.
- Learn cards: `data-modeling/src/db/learn-cards.js` header; examples of `calc:` / `myth:` / `check:` in
  `db-scale/src/content/database-files.js` and `db-scale/src/content/buffer-pool.js`. Check-question rules:
  `/tmp/claude-0/s/155504540746/scratchpad/CHECKS_BRIEF.md` (ignore its file paths; the bar applies).

## Each lesson must have
- Lesson fields: `id, title, group` (the section name), `summary, minutes, level, metrics[], legend: [], goals[{text, step}], check{…}, steps[]`.
- **7–9 steps** telling a story: setup → problem → solution/technique (2–4 steps) → trade-off → (one `numbers` step with a live `calc`
  OR one `myth` step — pick whichever teaches better; both is fine) → recap. `chapter` values: setup|problem|solution|technique|
  tradeoff|insight|numbers|myth|recap.
- Each step: `chapter, short (≤ 2 words), title, body[] (2–3 paragraphs, HTML: <span class="term">, <code>, <b>, <em>), callout{kind:
  'tip'|'insight'|'warn', text}, aside[{kind:'practice'|'gotcha'|'tryit'|'interview', text}] (1–2 real-world notes: exact SQL, engine
  behaviour, what interviewers probe), changes[]? ('+ added', '- removed', '~ modified'), metrics{…}, beats[…], scene{view, note}`.
  Only those kinds exist. `interview` renders as an "Interview angle" note.
- **Real SQL** where the topic is SQL (in `<code>`; keep lines short for the narrow rail). Name the engine when behaviour is
  engine-specific (BigQuery, Snowflake, Postgres, DynamoDB, Spark/Delta, Iceberg). Precise and correct — no facts you can't stand behind.
- An **interview angle**: at least one aside per lesson says what an interviewer at a product company probes and what a strong answer contains.
- `metrics`: use keys that exist in `data-modeling/src/db/hud.js` `METRICS`. If you truly need new ones, add them ONLY inside the
  block between the marker comments `// ── DM3-<your letter> ──` and `// ── /DM3-<your letter> ──` in hud.js (one line per key,
  format like the neighbours). Touch nothing else in hud.js.
- A scene view per step, drawn tidily (no overlapping labels, nothing clipped), that SHOWS the idea (tables with sample rows,
  timelines of events/sessions, cohort grids, funnels as narrowing bands, ledgers with debit/credit rows…). Example data must be
  internally consistent across steps and with the body (the same users, dates, amounts).

## Gate (from `/home/user/NewVisual`, `export NODE_PATH=$(npm root -g)`)
- `node db-scale/tools/check-scenes.cjs data-modeling --beats --only <your slugs>` → `0 with issues`; also `--viewport 1280x800`.
- `node db-scale/tools/validate-checks.mjs data-modeling --only <your slugs>` → 0 problems.
- `node db-scale/tools/check-contrast.cjs data-modeling --only <your slugs>` → no failures (both themes).
- `node db-scale/tools/scene-inventory.cjs <slug> data-modeling` → no `⚠ unresolved`.
- Screenshot several steps with `ROOT=/home/user/NewVisual/data-modeling node /tmp/claude-0/s/155504540746/scratchpad/beatshot.cjs <slug>/<step> 2500 6000`
  from your own scratch dir `/tmp/claude-0/s/155504540746/scratchpad/dm3<letter>/` and LOOK at them (Read tool).

Other agents are building other lessons in the same tree right now: edit only your own files (+ your hud.js block). Don't touch git.

## Report back (concise)
Per lesson: steps (index · chapter · title), what the calc/myth teaches, check answer letter, gate results, any doubts.
