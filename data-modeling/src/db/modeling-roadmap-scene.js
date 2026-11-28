/* modeling-roadmap-scene.js — the "Modeling Roadmap" review scene, on the
   evolution canvas (engine/time2d.js). The learning journey as a left→right
   phase track of six stages — Foundations → Relational → Normalize →
   Dimensional → NoSQL → Evolution — each step lighting the next stage and
   unfolding a detail card of what you can do once you reach it.

   Motion is CSS, keyed off a fresh mount each step: track stages pop in,
   connectors draw, the detail box rises. One fixed snapshot per step.

   Input: a view-snapshot { view, note }.
   Output: { svg, layer, rail, flows, note } (shell contract).

   Views: 'foundations', 'relational', 'normalize', 'dimensional', 'nosql',
   'recap'. Any unknown view falls through to the 'recap' path. */

import { track, box, chip, caption, assemble, VW } from '../engine/time2d.js';

/* the six stage labels + subs, fixed across every step */
const STAGES = [
  { label: 'Foundations', sub: 'entities' },
  { label: 'Relational', sub: 'tables + keys' },
  { label: 'Normalize', sub: '1NF→BCNF' },
  { label: 'Dimensional', sub: 'facts + dims' },
  { label: 'NoSQL', sub: 'access-first' },
  { label: 'Evolution', sub: 'change + scale' },
];

/* the detail card shown under the active stage of each view */
const DETAIL = {
  foundations: {
    title: 'Foundations', sub: 'data → information', icon: 'book', tone: 'slate',
    rows: [{ k: 'entity', v: 'the thing' }, { k: 'attribute', v: 'its fields' }, { k: 'abstraction', v: 'what to ignore' }],
  },
  relational: {
    title: 'ER & Relational', sub: 'entities become tables', icon: 'grid', tone: 'accent',
    rows: [{ k: 'table', v: 'per entity' }, { k: 'primary key', v: 'identity' }, { k: 'foreign key', v: 'the join' }, { k: 'cardinality', v: '1:1 / 1:N / M:N' }],
  },
  normalize: {
    title: 'Normalization', sub: 'one fact, one place', icon: 'layers', tone: 'green',
    rows: [{ k: '1NF', v: 'atomic cells' }, { k: '2NF', v: 'whole key' }, { k: '3NF', v: 'no transitive' }, { k: 'anomalies', v: 'gone', state: 'drop' }],
  },
  dimensional: {
    title: 'Dimensional', sub: 'reshape for reads', icon: 'scale', tone: 'amber',
    rows: [{ k: 'fact', v: 'measurements' }, { k: 'dimension', v: 'context' }, { k: 'grain', v: 'one row =' }, { k: 'SCD', v: 'type 1/2/3' }],
  },
  nosql: {
    title: 'NoSQL & Graph', sub: 'query-first', icon: 'database', tone: 'violet',
    rows: [{ k: 'document', v: 'nested' }, { k: 'partition key', v: 'the shard' }, { k: 'single-table', v: 'per pattern' }, { k: 'node / edge', v: 'traverse' }],
  },
  evolution: {
    title: 'Evolution & Scale', sub: 'change over time', icon: 'clock', tone: 'rose',
    rows: [{ k: 'expand/contract', v: 'zero downtime', state: 'add' }, { k: 'temporal', v: 'keep history' }, { k: 'CDC', v: 'stream out' }, { k: 'partition', v: 'past one box' }],
  },
};

/* build the six stage states for an active index (earlier = done, later = todo) */
function states(active) {
  return STAGES.map((s, i) => ({ ...s, state: i < active ? 'done' : i === active ? 'active' : 'todo' }));
}

function detailBox(key, cx, delay) {
  const d = DETAIL[key];
  const w = 300;
  const x = Math.max(60, Math.min(VW - 60 - w, cx - w / 2));
  return box(x, 290, { ...d, w, delay, rows: d.rows }).svg;
}

export function renderModelingRoadmapScene(snap, opts = {}) {
  const view = snap.view || 'recap';
  let body = '';

  /* ── recap: all stages done, the full roadmap at once ──────────────────── */
  if (view === 'recap') {
    const t = track(70, 160, 900, { delay: 0.3, steps: STAGES.map((s) => ({ ...s, state: 'done' })) });
    body += t.svg;
    body += chip(VW / 2, 110, 'the whole roadmap, walked end to end', { icon: 'listOrdered', iconVar: '--accent', w: 360, delay: 1.3 });
    const cards = ['foundations', 'normalize', 'evolution'];
    const xs = [70, 390, 710];
    cards.forEach((key, i) => {
      const d = DETAIL[key];
      body += box(xs[i], 290, { title: d.title, sub: d.sub, icon: d.icon, tone: d.tone, w: 260, delay: 1.5 + i * 0.18, rows: d.rows.slice(0, 3) }).svg;
    });
    body += caption(VW / 2, 560, 'Six phases from first entities to evolution at scale. You do not walk it once — a mature system lives in several stages at once, and moving between them is mastery.', { delay: 2.2 });
    return assemble({ slug: 'modeling-roadmap', aria: 'The full six-stage modeling roadmap, every stage complete', body, note: snap.note });
  }

  /* ── the per-stage views: light up to the active stage + a detail card ─── */
  const order = ['foundations', 'relational', 'normalize', 'dimensional', 'nosql'];
  const active = order.indexOf(view);
  const detailKey = view === 'nosql' ? 'nosql' : view;   // stages 0..4 map to same keys
  const t = track(70, 160, 900, { delay: 0.3, steps: states(active) });
  body += t.svg;
  body += chip(t.stepCx(active), 110, `phase ${active + 1} of 6`, { icon: 'target', iconVar: '--accent', w: 190, delay: 1.0 });
  body += detailBox(detailKey, t.stepCx(active), 1.3);
  body += caption(VW / 2, 560, snap.note || 'One stage lit at a time — the detail card below names exactly what you can model once you have reached this phase of the journey.', { delay: 1.8 });
  return assemble({ slug: 'modeling-roadmap', aria: `The modeling roadmap with the ${view} stage active`, body, note: snap.note });
}
