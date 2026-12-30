# Brief: one "Check yourself" question per lesson (Database Internals course)

## Context
Repo `/home/user/NewVisual`, app `db-scale/` (vanilla ES modules). Each lesson is a data object in
`db-scale/src/content/<file>.js` with `id`, `title`, `goals`, `steps[]` (each step: `title`, `body[]` html paragraphs,
`callout`, `aside[]`, `changes`, `scene`). Find a lesson's file with `grep -l "id: '<slug>'" db-scale/src/content/*.js`
(most files are `<slug>.js`, but e.g. `what-is-dbms` lives in `dbms.js`).

The last step of every lesson now shows a **Check yourself** card: one multiple-choice question with feedback for every
option (see `db-scale/src/db/learn-cards.js`, `renderCheck`). Exemplar — read it first:
`db-scale/src/content/database-files.js`, the `check:` block right above `steps: [`.

## Format — add to the lesson object, directly above `steps: [`
```js
  check: {
    q: `One concrete question (a scenario beats a definition).`,
    answer: 2,                      // 0-based index of the correct option
    options: [
      { text: 'Option A', why: 'Why this is wrong — the specific misunderstanding it reflects.' },
      { text: 'Option B', why: '…' },
      { text: 'Option C (correct)', why: 'Right. Why it is correct, in one or two sentences, tied to the lesson.' },
      { text: 'Option D', why: '…' },
    ],
  },
```
Backticks or single quotes are both fine; escape apostrophes in single-quoted strings (or use ’). Inline `<code>`, `<b>`, `<em>` allowed.

## The bar
- **Test understanding, not recall.** Prefer "what happens if…", "which would you pick for…", "why does X…" with a
  concrete scenario drawn from the lesson. Never "Which of these is the definition of X".
- **Exactly one defensibly correct answer**, and it must follow from what the lesson itself teaches. Don't introduce facts the
  lesson doesn't support; if you use a number, it must match the lesson's text.
- **Plausible distractors**: each wrong option should be a real misconception a learner might hold (often one the lesson warns
  about). No joke options, no "all of the above", no "none of the above".
- Every option has a `why` (≥ 30 chars). Wrong ones explain the specific mistake; the right one starts with "Right." and says why.
- Options similar in length and style — the correct one must not stand out by being the longest or most detailed.
- **Vary the answer position** across your lessons (spread A/B/C/D roughly evenly).
- Plain, precise English; British or American spelling consistent with the lesson's own text.
- Touch only the `check` block of your assigned lessons. Don't edit anything else; don't touch git. Other agents are editing
  other lessons in the same tree right now.

## Validate (from `/home/user/NewVisual`)
- `node db-scale/tools/validate-checks.mjs --require --only <comma-separated slugs>` → must print `0 problems`.
- Then render-check a few of your lessons in the browser gate (last step shows the card, no console errors):
  `NODE_PATH=$(npm root -g) node db-scale/tools/check-scenes.cjs db-scale --only <three of your slugs>` → `0 with issues`.

## Report back
Count of lessons done, answer-position distribution, and any lesson where you couldn't write a good question (and why).
