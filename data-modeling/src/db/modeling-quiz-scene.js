/* modeling-quiz-scene.js — the "Modeling Quiz" scene, on the flat schema CANVAS
   (engine/schema2d.js). A Mastery & Review page: each step is one self-check
   question. The layout is the same per step but the content varies — a wide
   question band up top, three option chips (A/B/C) beneath, the correct one lit
   green with a check, and a one-line "why" caption below.

   Motion is CSS, keyed off a fresh mount each step: the band fades in, chips pop,
   the caption fades. One snapshot per step.

   Input: a view-snapshot { view, note }.
   Output: { svg, layer, rail, flows, note } (shell contract).

   Views: 'q1', 'q2', 'q3', 'q4', 'q5', 'q6'.
   Any unknown view falls through to the 'q6' path. */

import { chip, band, caption, assemble, VW } from '../engine/schema2d.js';

/* every question, as data: the prompt band (label + sub), the three options,
   which option index is correct, and the one-line why. */
const QUESTIONS = {
  q1: {
    label: 'Q1 · Normalization',
    sub: 'A non-key column depends on another non-key column. Which form is violated?',
    options: ['2NF · partial dep', '3NF · transitive dep', '1NF · repeating group'],
    correct: 1,
    why: 'order_id → customer_id → email is a transitive dependency — 3NF lifts it into its own table.',
  },
  q2: {
    label: 'Q2 · Keys',
    sub: 'Why does a warehouse key a dimension by a surrogate rather than the natural key?',
    options: ['Shorter to type', 'Stable · many versions', 'Enforces uniqueness'],
    correct: 1,
    why: 'A surrogate is owned by the warehouse — stable through business change, and one key per dated version.',
  },
  q3: {
    label: 'Q3 · Dimensional grain',
    sub: 'fact_sales holds order_id, product_id, qty, line_amount. What is the grain?',
    options: ['One row per order', 'One row per product', 'One row per order line'],
    correct: 2,
    why: 'Both keys plus a per-line qty means one row = one order line — the finest level the measures are additive at.',
  },
  q4: {
    label: 'Q4 · Slowly-changing dim',
    sub: 'A customer moves East → West; last year’s sales must still report as East. Which SCD type?',
    options: ['Type 1 · overwrite', 'Type 2 · new version', 'Type 3 · prior column'],
    correct: 1,
    why: 'Type 2 closes the old row and inserts a dated version, so the 2023 fact keeps the East it was sold under.',
  },
  q5: {
    label: 'Q5 · NoSQL',
    sub: 'Designing a single-table model for “order + its items in one query”. What drives the design?',
    options: ['The 3NF entities', 'The access patterns', 'Attribute order'],
    correct: 1,
    why: 'NoSQL is access-pattern-first: shape the keys so each known query is a single lookup — not entities first.',
  },
  q6: {
    label: 'Q6 · Evolution',
    sub: 'Add a NOT NULL column whose values must be backfilled, on a live service. Safe sequence?',
    options: ['NOT NULL in one step', 'Expand · backfill · contract', 'Drop & recreate'],
    correct: 1,
    why: 'Expand then contract: add nullable, ship writers, backfill, then tighten — every state works for old and new code.',
  },
};

export function renderModelingQuizScene(snap, opts = {}) {
  const view = snap.view || 'q6';
  const q = QUESTIONS[view] || QUESTIONS.q6;
  let body = '';

  // the question band across the top
  body += band(90, 120, VW - 180, 96, q.label, { sub: q.sub, delay: 0.1 });

  // three option chips, evenly spread
  const cy = 320;
  const slots = q.options.length;
  const startX = VW / 2 - (slots - 1) * 300 / 2;
  const tags = ['A', 'B', 'C'];
  q.options.forEach((opt, i) => {
    const cx = startX + i * 300;
    const right = i === q.correct;
    body += chip(cx, cy, `${tags[i]} · ${opt}`, {
      icon: right ? 'check' : 'scroll',
      iconVar: right ? '--green' : '--ink-2',
      w: 272,
      delay: 0.5 + i * 0.16,
    });
  });

  // the "answer" ribbon + the one-line why
  body += chip(VW / 2, 430, `Answer: ${tags[q.correct]}`, { icon: 'check', iconVar: '--green', w: 180, delay: 1.1 });
  body += caption(VW / 2, 528, q.why, { delay: 1.35 });

  return assemble({ slug: 'modeling-quiz', aria: `Quiz question: ${q.label}`, body, note: snap.note });
}
