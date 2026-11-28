/* interview-center-scene.js — the "Interview Center" scene, on the flat schema
   CANVAS (engine/schema2d.js). A Mastery & Review page: each step maps one area
   that data-modeling interviews test. The layout is a wide area band up top, a
   fan of 3-4 sample-question chips beneath, and a one-line "the signal" chip +
   caption naming what the interviewer is really checking. The recap stacks all
   six areas as bands.

   Motion is CSS, keyed off a fresh mount each step: bands fade in, chips pop,
   the caption fades. One snapshot per step.

   Input: a view-snapshot { view, note }.
   Output: { svg, layer, rail, flows, note } (shell contract).

   Views: 'normalization', 'keys', 'relationships', 'dimensional', 'nosql', 'recap'.
   Any unknown view falls through to the 'recap' path. */

import { chip, band, caption, assemble, VW } from '../engine/schema2d.js';

/* each area, as data: the band label/sub, the sample questions, and the signal. */
const AREAS = {
  normalization: {
    label: 'Normalization & anomalies', icon: 'layers',
    sub: 'A redundant table and “what’s wrong with this?”',
    qs: ['Walk 1NF → 3NF', 'What is a transitive dep?', 'Which anomaly?', 'When denormalize?'],
    signal: 'Reason about dependencies',
    why: 'They want you to name update / insert / delete anomalies on a concrete table, then decompose it.',
  },
  keys: {
    label: 'Keys & identity', icon: 'key',
    sub: 'What makes a row a row?',
    qs: ['Natural vs surrogate?', 'What is a composite key?', 'Can a PK change?', 'What does an FK guarantee?'],
    signal: 'Identity as a choice',
    why: 'Tie the key choice to stability, uniqueness and referential integrity — not “surrogate, always”.',
  },
  relationships: {
    label: 'Relationships & cardinality', icon: 'merge',
    sub: 'Connect two entities on the whiteboard',
    qs: ['1:1, 1:N, or M:N?', 'Model a many-to-many', 'Where does the FK go?', 'Draw the crow’s foot'],
    signal: 'Resolve M:N on sight',
    why: 'Reach for a junction table unselfconsciously, and put the foreign key on the many side.',
  },
  dimensional: {
    label: 'Dimensional / warehouse', icon: 'listOrdered',
    sub: 'Design for reads, not writes',
    qs: ['Fact vs dimension?', 'What is the grain?', 'Star vs snowflake?', 'Which SCD type?'],
    signal: 'Fix the grain first',
    why: 'State what one fact row means in a sentence, then pick an SCD type by the history a report needs.',
  },
  nosql: {
    label: 'NoSQL / access patterns', icon: 'database',
    sub: 'Flip the relational instinct',
    qs: ['Model this in DynamoDB', 'List your access patterns', 'Single-table or many?', 'Partition vs sort key?'],
    signal: 'Access-pattern-first',
    why: 'Start from the queries, shape keys so each is one lookup, and co-locate into an item collection.',
  },
};

/* the six-area summary stacked for the recap */
const SUMMARY = [
  { nf: 'Normalization', sub: 'dependencies → anomalies → decomposition', ic: 'layers', iv: '--accent' },
  { nf: 'Keys & identity', sub: 'natural vs surrogate, composite, referential integrity', ic: 'key', iv: '--amber' },
  { nf: 'Relationships', sub: '1:1 / 1:N / M:N and the junction table', ic: 'merge', iv: '--accent' },
  { nf: 'Dimensional', sub: 'fact vs dimension, grain, star, SCD type', ic: 'listOrdered', iv: '--violet' },
  { nf: 'NoSQL', sub: 'access patterns first, single-table, item collections', ic: 'database', iv: '--green' },
  { nf: 'Evolution & scale', sub: 'expand / contract, backfills, shard trade-offs', ic: 'sliders', iv: '--red' },
];

export function renderInterviewCenterScene(snap, opts = {}) {
  const view = snap.view || 'recap';
  let body = '';

  /* ── one-area views ────────────────────────────────────────────────────── */
  const area = AREAS[view];
  if (area) {
    body += band(90, 120, VW - 180, 96, area.label, { sub: area.sub, delay: 0.1 });

    // sample-question chips, two rows of two, fanned beneath the band
    const cols = 2;
    const colGap = 420, rowGap = 74;
    const startX = VW / 2 - (cols - 1) * colGap / 2;
    const startY = 280;
    area.qs.forEach((qtext, i) => {
      const cx = startX + (i % cols) * colGap;
      const cy = startY + Math.floor(i / cols) * rowGap;
      body += chip(cx, cy, qtext, { icon: 'search', iconVar: '--ink-2', w: 336, delay: 0.5 + i * 0.14 });
    });

    // the signal + the one-line why
    body += chip(VW / 2, 452, area.signal, { icon: area.icon, iconVar: '--green', w: 300, delay: 1.1 });
    body += caption(VW / 2, 540, area.why, { delay: 1.35 });

    return assemble({ slug: 'interview-center', aria: `Interview area: ${area.label}`, body, note: snap.note });
  }

  /* ── recap: all six areas stacked ──────────────────────────────────────── */
  const top = 96, h = 64, gap = 14;
  SUMMARY.forEach((a, k) => {
    const y = top + k * (h + gap);
    const d = k * 0.14;
    body += band(90, y, VW - 320, h, a.nf, { sub: a.sub, delay: d });
    body += chip(VW - 170, y + h / 2, a.nf.split(' ')[0], { icon: a.ic, iconVar: a.iv, w: 150, delay: d + 0.2 });
  });
  body += caption(VW / 2, 560, 'Six areas, one map — know the signal behind each question and you can model out loud with confidence.', { delay: 1.1 });
  return assemble({ slug: 'interview-center', aria: 'The six data-modeling interview areas', body, note: snap.note });
}
