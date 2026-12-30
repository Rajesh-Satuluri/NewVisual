# Data Modeling adaptation of CHECKS_BRIEF.md (read that brief first; this note overrides its paths)
- App is `data-modeling/` (not db-scale). Lesson files: `data-modeling/src/content/<slug>.js`.
- Exemplars already in this course (read 2 first): `data-modeling/src/content/sessionization.js`, `id-generation.js`, `booking-inventory.js` — the `check:` block above `steps: [`.
- Many lessons were deepened recently: base the question on what the lesson's CURRENT text says, preferably its deeper later steps (trade-offs, gotchas, interview angles), not step 1 definitions.
- Labs (`*-lab`, `end-to-end-model-simulator`): ask about the decision the lab walks through.
- Validate (from /home/user/NewVisual): `node db-scale/tools/validate-checks.mjs data-modeling --require --only <slugs>` → 0 problems.
  Then `NODE_PATH=$(npm root -g) node db-scale/tools/check-scenes.cjs data-modeling --only <three of your slugs>` (no --beats) → 0 with issues.
- Other agents are building 8 new lessons and other checks in the same tree: touch only the check block of your assigned lessons. Don't touch git.
