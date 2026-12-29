# DB Internals — to scale

A "Designed to Scale"-style interactive course for **database internals**, built on the
content from `db-lab`. Vanilla JS, native ES modules, no build step — deploys as static
files under GitHub Pages like the other tools in this repo.

**Live slice:** the **LSM-Tree** lesson — a 9-step problem→solution→technique→tradeoff→
recap narrative with animated isometric SVG scenes, a metrics HUD, and a **live
interactive lab** driven by the real, unit-tested LSM kernel from db-lab. Guided scenes
and the live lab render through the *same* renderer (the "superset" design).

## Run locally
```bash
cd db-scale
python3 -m http.server 8080
# open http://localhost:8080/#/lsm-tree/0
```

## Structure
```
index.html              shell + pre-paint (theme/layout)
styles/tokens.css       design tokens (light/dark)
styles/app.css          layout, scene, HUD, rail
src/engine/             h() hyperscript · store · router · iso · flows · icons
src/db/                 lsm-scene (DB visual language) · hud
src/content/lsm.js      the LSM lesson, as data (steps + scenes)
src/kernels/            lsm.mjs + kernel-contract.mjs (copied verbatim from db-lab)
src/app.js              boot, panels, step nav, live-lab host
```

## Scene quality gate
Every scene goes through two layout passes once mounted (`src/engine/layout.js`):
`declutter` nudges labels apart and off cube bodies (and widens pills to fit their
text), and each lesson is framed with one viewBox computed from all of its steps, so
diagrams fill their box without changing scale between steps. Cube labels are
fitted inside the cube's hexagon silhouette in `iso3d.js`.

`tools/check-scenes.cjs` renders every step headlessly and fails on overlapping or
clipped labels, pills covering cubes, cube labels spilling out of their cube,
colliding cubes, legend entries for particles that are not moving, and console
errors:
```bash
NODE_PATH=$(npm root -g) node db-scale/tools/check-scenes.cjs db-scale --viewport 1440x900
```

## Beats: steps that play
A step can carry `beats: [{ say, show, para, fx }]` (see `src/engine/beats.js`): each
beat focuses part of the diagram, runs effects (fly, sweep, pulse, tag, lock, unlock,
cross, crash, split, grow, draw, and state changes fill/ghost/relabel/tint) and shows
a caption while the matching narrative paragraph lights up. Steps without authored
beats get automatic ones from their change list. Transport: replay, previous/next
beat (`,` `.`), play/pause (Space), speed, Explain mode, and a transcript.
`tools/scene-inventory.cjs <slug>` lists every nameable target per step;
`check-scenes.cjs --beats` plays every authored beat and fails on bad targets or
effect tags over labels. `tools/check-contrast.cjs` measures WCAG contrast of all
scene text in both themes from real pixels.

## Adding a lesson
A lesson is pure data: `{ id, title, group, summary, metrics, legend, goals, steps[] }`.
Each step is `{ chapter, short, title, body[], callout, changes[], metrics, scene }`,
where `scene` is a snapshot-shaped object the scene renderer draws, or `{ lab: true }`
to mount a live kernel. See `src/content/lsm.js`.

## Next (per the build plan)
Phase 1 — the other kernel-backed labs (B+Tree, WAL+Recovery, Buffer Pool, MVCC,
Optimizer, Raft). Phase 2 — the 34 authored concepts as guided lessons. Phase 3 — the
remaining ~99 + catalog/roadmap. Each reuses this engine; most add a scene vocabulary
for their structure (B+Tree nodes, buffer-pool frames, replica sets, …).
