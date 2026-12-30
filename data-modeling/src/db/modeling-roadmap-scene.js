/* modeling-roadmap-scene.js — the "Modeling Roadmap" review scene, on the
   evolution canvas (engine/time2d.js). The learning journey as a left→right
   phase track of eight stages — Foundations → Relational → Normalize →
   Dimensional → NoSQL → Evolution → Analytics → App data — each step lighting
   the next stage and unfolding a detail card of what you can do once you reach
   it; then a second track for interview prep (Interview Center → lessons →
   case studies → mock → quiz) with the suggested order.

   Motion is CSS, keyed off a fresh mount each step: track stages pop in,
   connectors draw, the detail box rises. One fixed snapshot per step.

   Input: a view-snapshot { view, note }.
   Output: { svg, layer, rail, flows, note } (shell contract).

   Views: 'foundations', 'relational', 'normalize', 'dimensional', 'nosql',
   'evolution', 'analytics', 'apppatterns', 'prep-lessons', 'prep-cases',
   'recap'. Any unknown view falls through to the 'recap' path. */

import { track, box, chip, caption, assemble, VW } from '../engine/time2d.js';

/* the eight stage labels + subs, fixed across every step */
const STAGES = [
  { label: 'Foundations', sub: 'entities' },
  { label: 'Relational', sub: 'tables + keys' },
  { label: 'Normalize', sub: '1NF→BCNF' },
  { label: 'Dimensional', sub: 'facts + dims' },
  { label: 'NoSQL', sub: 'access-first' },
  { label: 'Evolution', sub: 'change + scale' },
  { label: 'Analytics', sub: 'event metrics' },
  { label: 'App data', sub: 'app invariants' },
];

/* the interview-prep track */
const PREP = [
  { label: 'Interview Center', sub: 'what is tested' },
  { label: 'Lessons', sub: 'targeted review' },
  { label: 'Case studies', sub: 'eight prompts' },
  { label: 'Mock interview', sub: 'out loud' },
  { label: 'Quiz', sub: 'self-check' },
];

/* the detail card shown under the active stage of each view */
const DETAIL = {
  foundations: {
    title: 'First principles', sub: 'data → information', icon: 'book', tone: 'slate',
    rows: [{ k: 'entity', v: 'the thing' }, { k: 'attribute', v: 'its fields' }, { k: 'abstraction', v: 'what to ignore' }],
  },
  relational: {
    title: 'ER & Relational', sub: 'entities become tables', icon: 'grid', tone: 'accent',
    rows: [{ k: 'table', v: 'per entity' }, { k: 'primary key', v: 'identity' }, { k: 'foreign key', v: 'the join' }, { k: 'cardinality', v: '1:1 / 1:N / M:N' }],
  },
  normalize: {
    title: 'Normalization', sub: 'one fact, one place', icon: 'layers', tone: 'green',
    rows: [{ k: '1NF · 2NF', v: 'atomic · whole key' }, { k: '3NF · BCNF', v: 'determinant = key' }, { k: 'min cover', v: '→ 3NF synthesis' }, { k: 'anomalies', v: 'gone', state: 'drop' }],
  },
  dimensional: {
    title: 'Dimensional modeling', sub: 'reshape for reads', icon: 'scale', tone: 'amber',
    rows: [{ k: 'fact · grain', v: 'one row =' }, { k: 'SCD', v: 'types 0–7' }, { k: 'OBT', v: 'derived mart' }, { k: 'bridge', v: 'M:N · trees' }],
  },
  nosql: {
    title: 'NoSQL & Graph', sub: 'query-first', icon: 'database', tone: 'violet',
    rows: [{ k: 'partition key', v: 'the shard' }, { k: 'single-table', v: 'per pattern' }, { k: 'condition', v: 'create-once', state: 'add' }, { k: 'node / edge', v: 'traverse' }],
  },
  evolution: {
    title: 'Evolution & Scale', sub: 'change over time', icon: 'clock', tone: 'rose',
    rows: [{ k: 'expand/contract', v: 'zero downtime' }, { k: 'temporal', v: 'keep history' }, { k: 'CDC', v: 'stream out' }, { k: 'partition', v: 'past one box' }],
  },
  analytics: {
    title: 'Product Analytics', sub: 'section 07, in order', icon: 'listOrdered', tone: 'green',
    rows: [{ k: '1 events', v: 'tracking plan' }, { k: '2 sessions', v: 'gap rule' }, { k: '3 DAU/MAU', v: 'cumulative bits' }, { k: '4 retention', v: 'cohort ⋈ day' }, { k: '5 funnel · A/B', v: 'ordered · exposed' }, { k: '6 loads · tests', v: 'MERGE · WAP' }],
  },
  apppatterns: {
    title: 'App Data Patterns', sub: 'section 08, in order', icon: 'app', tone: 'amber',
    rows: [{ k: '1 money', v: 'double entry' }, { k: '2 tenancy', v: 'tenant_id first' }, { k: '3 IDs', v: 'who mints it' }, { k: '4 deletes', v: 'soft · erase' }, { k: '5 shapes · access', v: 'arc · RBAC' }, { k: '6 bookings · time', v: 'no double sale' }],
  },
};

/* build stage states for an active index (earlier = done, later = todo) */
function states(list, active) {
  return list.map((s, i) => ({ ...s, state: i < active ? 'done' : i === active ? 'active' : 'todo' }));
}

function detailBox(key, cx, delay) {
  const d = DETAIL[key];
  const w = 300;
  const x = Math.max(50, Math.min(VW - 50 - w, cx - w / 2));
  return box(x, 290, { ...d, w, delay, rows: d.rows }).svg;
}

/* the interview views: compact core track (all done) + prep track + three cards */
function prepView(active, cards, chipText) {
  let s = '';
  s += track(50, 140, 940, { delay: 0.2, h: 50, steps: STAGES.map((st) => ({ ...st, state: 'done' })) }).svg;
  const t = track(50, 228, 940, { delay: 0.6, h: 56, steps: states(PREP, active) });
  s += t.svg;
  s += chip(VW / 2, 108, chipText, { icon: 'target', iconVar: '--accent', w: 330, delay: 1.0 });
  const xs = [50, 375, 700];
  cards.forEach((c, i) => {
    s += box(xs[i], 318, { title: c.title, sub: c.sub, icon: c.icon, tone: c.tone, w: 290, delay: 1.3 + i * 0.15, rows: c.rows }).svg;
  });
  return s;
}

export function renderModelingRoadmapScene(snap, opts = {}) {
  const view = snap.view || 'recap';
  let body = '';

  /* ── interview prep, part 1: the targeted lesson review ─────────────────── */
  if (view === 'prep-lessons') {
    body += prepView(1, [
      { title: 'Model core', sub: 'first', icon: 'grid', tone: 'accent',
        rows: [{ k: 'grain', v: 'one row = ?' }, { k: 'keys', v: 'surrogate + natural' }, { k: 'normal forms', v: '3NF vs BCNF' }, { k: 'SCD', v: 'types 0–7' }, { k: 'fact types', v: 'txn · snap · accum' }] },
      { title: 'Metric SQL', sub: 'second', icon: 'listOrdered', tone: 'green',
        rows: [{ k: 'windows', v: 'ROW_NUMBER · LAG' }, { k: 'sessions', v: 'gap rule' }, { k: 'DAU / MAU', v: 'cumulative bits' }, { k: 'retention', v: 'cohort ⋈ day' }, { k: 'funnels', v: 'ordered MIN(ts)' }] },
      { title: 'App invariants', sub: 'third', icon: 'app', tone: 'amber',
        rows: [{ k: 'money', v: 'double entry' }, { k: 'tenancy', v: 'tenant_id first' }, { k: 'bookings', v: 'no double sale' }, { k: 'IDs', v: 'who mints it' }, { k: 'time', v: 'timestamptz' }] },
    ], 'interview track · step 2: targeted lessons');
    body += caption(VW / 2, 562, 'Start at the Interview Center, then review in three passes: the model core, the metric SQL, the application invariants.', { delay: 2.0 });
    return assemble({ slug: 'modeling-roadmap', aria: 'The interview-prep track with the lesson review stage active', body, note: snap.note });
  }

  /* ── interview prep, part 2: case studies in order, then mock and quiz ──── */
  if (view === 'prep-cases') {
    body += prepView(2, [
      { title: 'Cases 1–4', sub: 'classic, then event-heavy', icon: 'listOrdered', tone: 'accent',
        rows: [{ k: '1', v: 'E-commerce Orders' }, { k: '2', v: 'Music Streaming Plays' }, { k: '3', v: 'Social Feed & Likes' }, { k: '4', v: 'Ad Clicks & Attribution' }] },
      { title: 'Cases 5–8', sub: 'transactional products', icon: 'listOrdered', tone: 'amber',
        rows: [{ k: '5', v: 'Home-Rental Marketplace' }, { k: '6', v: 'Ride-Sharing Trips' }, { k: '7', v: 'Chat & Messaging' }, { k: '8', v: 'Payments Platform' }] },
      { title: 'Then rehearse', sub: 'steps 4 and 5', icon: 'target', tone: 'violet',
        rows: [{ k: 'mock', v: 'model out loud' }, { k: 'quiz', v: 'six self-checks' }, { k: 'loop', v: 'redo weak lessons' }] },
    ], 'interview track · steps 3–5: cases, mock, quiz');
    body += caption(VW / 2, 562, 'A suggested order: the classic orders prompt, event-heavy products, then transactional ones; then a mock round and the quiz.', { delay: 2.0 });
    return assemble({ slug: 'modeling-roadmap', aria: 'The interview-prep track with the case-study stage active and a suggested order', body, note: snap.note });
  }

  /* ── recap: both tracks complete ─────────────────────────────────────────── */
  if (view === 'recap') {
    body += track(50, 140, 940, { delay: 0.2, h: 50, steps: STAGES.map((s) => ({ ...s, state: 'done' })) }).svg;
    body += track(50, 228, 940, { delay: 0.6, h: 56, steps: PREP.map((s) => ({ ...s, state: 'done' })) }).svg;
    body += chip(VW / 2, 108, 'the whole roadmap, walked end to end', { icon: 'listOrdered', iconVar: '--accent', w: 360, delay: 1.0 });
    const cards = [
      { title: 'Core path', sub: 'phases 1–6', icon: 'grid', tone: 'accent', rows: [{ k: 'write-safe', v: 'relational · 3NF' }, { k: 'read-fast', v: 'star · NoSQL' }, { k: 'change', v: 'evolution' }] },
      { title: 'Product track', sub: 'phases 7–8', icon: 'listOrdered', tone: 'green', rows: [{ k: 'metrics', v: 'events → SQL' }, { k: 'invariants', v: 'constraints' }, { k: 'operations', v: 'late · tests' }] },
      { title: 'Interview track', sub: 'center → quiz', icon: 'target', tone: 'violet', rows: [{ k: 'review', v: '3 passes' }, { k: 'practise', v: '8 cases' }, { k: 'rehearse', v: 'mock + quiz' }] },
    ];
    const xs = [50, 375, 700];
    cards.forEach((c, i) => {
      body += box(xs[i], 318, { ...c, w: 290, delay: 1.3 + i * 0.15 }).svg;
    });
    body += caption(VW / 2, 562, 'Eight phases, then the interview track. A mature system lives in several phases at once; moving between them is the skill.', { delay: 2.0 });
    return assemble({ slug: 'modeling-roadmap', aria: 'The full roadmap: eight phases and the interview track, all complete', body, note: snap.note });
  }

  /* ── the per-stage views: light up to the active stage + a detail card ─── */
  const order = ['foundations', 'relational', 'normalize', 'dimensional', 'nosql', 'evolution', 'analytics', 'apppatterns'];
  const active = Math.max(0, order.indexOf(view));
  const key = order[active];
  const t = track(50, 160, 940, { delay: 0.3, steps: states(STAGES, active) });
  body += t.svg;
  body += chip(Math.max(115, Math.min(VW - 115, t.stepCx(active))), 110, `phase ${active + 1} of 8`, { icon: 'target', iconVar: '--accent', w: 190, delay: 1.0 });
  body += detailBox(key, t.stepCx(active), 1.3);
  body += caption(VW / 2, 562, snap.note || 'One stage lit at a time: the card below names what you can model once you reach this phase.', { delay: 1.8 });
  return assemble({ slug: 'modeling-roadmap', aria: `The modeling roadmap with the ${key} stage active`, body, note: snap.note });
}
