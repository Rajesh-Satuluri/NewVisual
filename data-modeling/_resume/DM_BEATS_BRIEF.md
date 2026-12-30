# Brief: animate core Data Modeling lessons with authored beats

## Context
Repo `/home/user/NewVisual`, app `data-modeling/` (zero-dependency ES-module SPA, "Data Modeling" course).
Each lesson is data in `data-modeling/src/content/<slug>.js` (`steps[]`: `chapter, short, title, body[], callout, changes?, metrics, scene`)
and is drawn by `data-modeling/src/db/<slug>-scene.js` using a 2D engine (`src/engine/schema2d.js` entity cards / rows / connectors / chips,
`nosql2d.js` documents / partitions / items, `graph2d.js` nodes / edges / property boxes, `time2d.js` timelines / spans / log stacks).

A beat engine (`data-modeling/src/engine/beats.js` — read its header and the `resolve` function first) plays each step as a short
sequence of **beats**: each beat focuses part of the diagram (the rest dims), runs effects, shows a caption under the scene, and
highlights the matching paragraph of the narrative. Steps without authored beats currently get automatic ones built from the step's
"what changed" list or the diagram's parts in reading order — serviceable but dull. Your job: make every step of your lessons
*explain the idea by animation*, like a great teacher drawing on a whiteboard (a row's value travels along a foreign key, a
repeating group gets crossed out and split into its own table, an SCD row gets closed and a new version appears, a query fans out
to partitions, a traversal hops node to node…).

The equivalent work was done for the Database Internals course; for format and ambition look at
`db-scale/src/content/b-plus-tree-insert.js` (beats on every step).

## Beat format (insert as `beats: [ ... ],` directly before the step's `scene:` line)
```js
{ say: 'One plain sentence saying what happens in this moment.', show: ['orders', 'customers'], para: 0,
  fx: [{ fly: ['orders.customer_id', 'customers.id'], kind: 'read', label: '42' }, { tag: ['customers', 'one row'], tone: 'good' }] },
```
- `say` — required. One or two short plain sentences (≤ ~140 chars), present tense, concrete, consistent with the step body and
  with the names/values drawn in the scene. Never invent facts the lesson doesn't support.
- `show` — targets kept bright; everything else dims. `[]` = nothing dims.
- `para` — 0-based index of the `body` paragraph this beat narrates.
- `fx` (run together within the beat; any effect takes `at: ms` to start later in the beat):
  - `{ fly: [from, to], kind, label?, side?, lift?, dur?, stay? }` token travels along an arc. kind: `read` (teal) · `write` (amber) ·
    `flush` (green) · `compact` (violet) · `bad` (red). `side: 'up'|'down'|'left'|'right'` picks the arc direction.
  - `{ sweep: [t1, t2, …], each? }` light targets one after another (rows scanned, partitions visited, a traversal).
  - `{ pulse: t | [t…], tone? }` ring burst — "this one".
  - `{ tag: [t, 'TEXT'], tone?, below? }` small pill next to a target, auto-placed clear of labels. tone: `bad` `good` `warn` `info`.
  - `{ lock: t, label?, tone? }` / `{ unlock: t }` padlock badge.
  - `{ cross: t }` red strike-out (anomaly, invalid design, rejected).
  - `{ draw: [from, to], tone? }` arrow drawn edge to edge (a reference, a dependency, a traversal hop).
  - `{ grow: t }` swell-in (newly created/added). `{ split: t }` shudder + seam (a table splits).
  - STATE effects (persist for the rest of the step; replayed exactly when the learner jumps between beats):
    `{ ghost: t }` fade to a ghost (removed/obsolete) · `{ fill: t }` a ghost becomes real · `{ relabel: [t, 'new text'] }` change what a
    title/row/chip says · `{ tint: [t, 'green'|'amber'|'rose'|'lilac'|'blue'|'slate'] }` recolour a card/chip/node outline · `{ crash: t }`.
- **Targets** (see `resolve` in beats.js): a card's table name (`'orders'`, exact), a row as `'orders.customer_id'` (or just
  `'customer_id'` when unambiguous), a graph node's name (`'Ada'`), a chip/pill/band/span/edge-label text (substring),
  a caption (substring), `'#key'` for a `data-key`, or `'item:N'` (Nth thing on the stage, 0-based — avoid if a name works).

## The bar
- Every non-lab step of your lessons gets 3–6 authored beats (skip steps whose scene is `{ lab: true }`). The sequence plays the
  idea, not a tour of labels: motion (fly/sweep/draw/split) for actions, tags for state ("NULL", "dup!", "v2", "PK"),
  cross for anomalies, ghost/fill/relabel/tint for changes in the model.
- If a step's picture does not show what the text explains, you MAY upgrade that view in the lesson's own `-scene.js` using the
  same engine helpers (add a card/row/chip, a `key:` for addressing) — but keep the drawing tidy. EXCEPTION: do not edit the scene
  files of first-normal-form, second-normal-form, functional-dependencies, scd-types (another agent is fixing their layout);
  content-file beats only there.
- Edit only your lessons' content (and allowed scene) files. Do not edit `src/engine/*`, `src/app.js`, `styles/*`, tools, other
  lessons, the catalog. If you need an effect that doesn't exist, work around it and mention it. Don't touch git.

## Tools (run from `/home/user/NewVisual`, prefix with `NODE_PATH=$(npm root -g)`)
- `node db-scale/tools/scene-inventory.cjs <slug> data-modeling` — per step: every stage thing (`item:N`, class, name, rows) and
  the beats that will play, with `⚠ unresolved` next to any target that names nothing. Run it first (to learn names) and last.
- `node db-scale/tools/check-scenes.cjs data-modeling --beats --only <slug1>,<slug2>,…` — quality gate; must end `0 with issues`
  (also once with `--viewport 1280x800`). It fails on overlapping/clipped labels, unresolved beat targets, effect tags over labels
  or out of view, console errors.
- Screenshots over time: `ROOT=/home/user/NewVisual/data-modeling node /tmp/claude-0/s/155504540746/scratchpad/beatshot.cjs <slug>/<step> 2500 6000 10000`
  writes `beat-<slug>_<step>-<ms>.png` into your current dir (use your own scratch dir under
  `/tmp/claude-0/s/155504540746/scratchpad/`). Look at them (Read tool) for a good sample of steps: right focus, legible motion,
  nothing overlapping.

## Report back (concise)
Per lesson: steps with authored beats, scene views upgraded and why, gate result at both viewports, anything doubtful.
