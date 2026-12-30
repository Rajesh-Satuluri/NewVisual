# Brief: DM-4 — Interview Case Studies (product-company data modeling rounds)

Same app, conventions and gate as `/tmp/claude-0/s/155504540746/scratchpad/DM3_NEW_BRIEF.md` — READ IT FIRST and follow it (stub
replacement, exemplars, beats brief, learn cards, metrics block in hud.js — your block markers are `// ── DM4-<letter> ──`, gate commands,
screenshots in `/tmp/claude-0/s/155504540746/scratchpad/dm4<letter>/`). Section name / `group`: **"Interview Case Studies"**.

Each case study is a full mock of the classic product-company round: *"Design the data model for product X, then write SQL for
metric Y."* (Meta/Uber/Airbnb/DoorDash-style data engineering & analytics engineering rounds, also backend system-design data
questions). The learner should be able to walk into that interview after playing it.

## Shape (9–11 steps), in this order
1. **Prompt & clarify** — the prompt as an interviewer says it; the 4–6 clarifying questions a strong candidate asks (scale, which
   surfaces, what decisions the data drives, latency/freshness, history needs) and the assumptions agreed.
2. **Entities & access patterns** — the core nouns, relationships with cardinality, and the read/write patterns that drive design.
3. **OLTP schema** — the transactional tables (PKs, FKs, key constraints, indexes that matter), drawn as entity cards; call out the
   one or two decisions that matter (e.g. a state machine column, a junction table, a uniqueness constraint).
4. **Analytics model** — events/facts at a declared grain + dimensions (star), naming the fact type (transaction / periodic /
   accumulating snapshot) and SCD choices; partitioning/clustering.
5. **Metric SQL #1** and 6. **Metric SQL #2** — the exact metrics interviewers ask for this product (definition first, then
   SQL in `<code>`, then the trap: distinct counts, denominators, time zones, ties, late data). Real, runnable-looking SQL against the
   tables you drew.
7. **Curveball: scale** — 100× traffic or a hot key; what changes (partitioning, pre-aggregation, cumulative tables, NoSQL for a hot path).
8. **Curveball: change** — a new requirement (history, a new entity, deletion/GDPR, a definition change) and how the model absorbs it.
9. **Rubric / recap** — what a strong vs weak answer showed (signals), the 3 mistakes candidates make on this prompt.
- Plus **one `quiz` step** (anywhere after step 6, usually just before the recap): `quiz: [ {q, answer, options:[{text, why}]} ×3–4 ]`
  — follow-up questions an interviewer would fire (format = the `check` object format; see `renderQuiz` in
  `data-modeling/src/db/learn-cards.js`). The validator checks them. A quiz step still needs a scene + beats + metrics.
- And a lesson `check`.
- Asides: at least one `interview` aside per step from step 1 on (what the interviewer is probing, what to say out loud).
- Keep one consistent example dataset across all steps (same users, ids, dates, values) and make the SQL match the tables drawn.

Don't overlap other lessons' teaching — link to them in prose ("see the Retention & Cohorts lesson") rather than re-teaching.
Course lessons you may cite: event-tracking-schema, sessionization, active-users-cumulative, retention-cohorts, funnel-analysis,
experiment-data-model, sql-window-patterns, late-arriving-idempotent-loads, ledger-money-modeling, booking-inventory, id-generation,
timezones-timestamps, star-schema, fact-table-types, scd-types, single-table-design, hot-key-handling, partition-clustering-keys.
