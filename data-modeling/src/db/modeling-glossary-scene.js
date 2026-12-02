/* modeling-glossary-scene.js — the "Data Modeling Glossary" review scene, on the
   flat schema CANVAS (engine/schema2d.js). A Mastery & Review reference: the
   course vocabulary grouped six ways — relational core, keys & integrity,
   normalization, dimensional, NoSQL/graph and evolution. Each step is one titled
   group `band` with term chips and a short definition caption per row.

   Motion is CSS, keyed off a fresh mount each step: the group band fades in,
   term chips pop, definition captions settle. One fixed snapshot per step.

   Input: a view-snapshot { view, note }.
   Output: { svg, layer, rail, flows, note } (shell contract).

   Views: 'relational', 'keys', 'normalization', 'dimensional', 'nosql',
   'evolution'. The last view ('evolution') is the unguarded recap fallback. */

import { chip, band, caption, assemble, VW } from '../engine/schema2d.js';

/* a titled glossary group: a framing band with term→definition rows.
   Each row = a term chip on the left and a short definition line beside it. */
function glossaryGroup(title, sub, tone, rows) {
  const x = 90, w = VW - 180, top = 150, rowH = 56;
  let s = band(x, 120, w, 70 + rows.length * rowH, title, { sub, delay: 0.2 });
  rows.forEach((r, i) => {
    const y = top + 48 + i * rowH;
    s += chip(x + 140, y, r.term, { icon: r.ic || 'chevron', iconVar: tone, w: 230, delay: 0.4 + i * 0.12 });
    s += `<text class="sc-cap sc-fade" x="${x + 275}" y="${y + 5}" style="animation-delay:${(0.55 + i * 0.12).toFixed(2)}s">${r.def}</text>`;
  });
  return s;
}

export function renderModelingGlossaryScene(snap, opts = {}) {
  const view = snap.view || 'evolution';
  let body = '';

  /* ── relational core ───────────────────────────────────────────────────── */
  if (view === 'relational') {
    body += glossaryGroup('Relational core', 'the formal nouns behind the everyday ones', '--accent', [
      { term: 'entity', def: 'a thing you model — a customer, an order', ic: 'app' },
      { term: 'attribute', def: 'a property of an entity — a name, a date', ic: 'file' },
      { term: 'relation', def: 'a table — rows over typed columns', ic: 'grid' },
      { term: 'tuple', def: 'one row of a relation', ic: 'listOrdered' },
      { term: 'key', def: 'attributes that identify a tuple uniquely', ic: 'key' },
    ]);
    return assemble({ slug: 'modeling-glossary', aria: 'Glossary group: relational core terms', body, note: snap.note });
  }

  /* ── keys & integrity ──────────────────────────────────────────────────── */
  if (view === 'keys') {
    body += glossaryGroup('Keys & integrity', 'identity and linkage', '--amber', [
      { term: 'primary key', def: 'the chosen unique identifier of a row', ic: 'key' },
      { term: 'foreign key', def: 'references a PK elsewhere — a relationship', ic: 'merge' },
      { term: 'surrogate key', def: 'a meaningless minted value (auto-id)', ic: 'bolt' },
      { term: 'natural key', def: 'a real-world identifier (email, ISBN)', ic: 'globe' },
      { term: 'referential integrity', def: 'every FK points at a row that exists', ic: 'check' },
    ]);
    return assemble({ slug: 'modeling-glossary', aria: 'Glossary group: keys and integrity terms', body, note: snap.note });
  }

  /* ── normalization ─────────────────────────────────────────────────────── */
  if (view === 'normalization') {
    body += glossaryGroup('Normalization', 'dependencies, anomalies and the rungs', '--green', [
      { term: 'functional dependency', def: 'X determines Y — Y is fixed by X', ic: 'target' },
      { term: 'partial dependency', def: 'depends on part of a composite key', ic: 'scale' },
      { term: 'transitive dependency', def: 'non-key depends on another non-key', ic: 'chevron' },
      { term: 'anomaly', def: 'update/insert/delete inconsistency', ic: 'alert' },
      { term: 'normal form', def: 'a rung forbidding one dependency class', ic: 'layers' },
    ]);
    return assemble({ slug: 'modeling-glossary', aria: 'Glossary group: normalization terms', body, note: snap.note });
  }

  /* ── dimensional ───────────────────────────────────────────────────────── */
  if (view === 'dimensional') {
    body += glossaryGroup('Dimensional', 'the star-schema vocabulary', '--violet', [
      { term: 'fact', def: 'a row of measurements about an event', ic: 'listOrdered' },
      { term: 'dimension', def: 'descriptive context to slice facts by', ic: 'app' },
      { term: 'grain', def: 'what exactly one fact row represents', ic: 'target' },
      { term: 'conformed', def: 'one shared definition reused everywhere', ic: 'merge' },
      { term: 'SCD', def: 'a dimension that changes over time (type 1/2/3)', ic: 'clock' },
    ]);
    return assemble({ slug: 'modeling-glossary', aria: 'Glossary group: dimensional terms', body, note: snap.note });
  }

  /* ── nosql / graph ─────────────────────────────────────────────────────── */
  if (view === 'nosql') {
    body += glossaryGroup('NoSQL & graph', 'aggregate stores and graphs', '--accent', [
      { term: 'document', def: 'a nested self-contained record (JSON)', ic: 'file' },
      { term: 'partition key', def: 'chooses which partition an item lives on', ic: 'database' },
      { term: 'item collection', def: 'items sharing a partition key, fetched together', ic: 'folder' },
      { term: 'node', def: 'a vertex — an entity in a graph', ic: 'target' },
      { term: 'edge / triple', def: 'a relationship — subject·predicate·object', ic: 'merge' },
    ]);
    return assemble({ slug: 'modeling-glossary', aria: 'Glossary group: NoSQL and graph terms', body, note: snap.note });
  }

  /* ── evolution (unguarded recap fallback) ──────────────────────────────── */
  body += glossaryGroup('Evolution & scale', 'data that moves and remembers', '--amber', [
    { term: 'migration', def: 'a versioned change to a schema', ic: 'sliders' },
    { term: 'expand/contract', def: 'add, backfill, dual-write, then remove', ic: 'layers' },
    { term: 'temporal', def: 'tracks valid time — true in the world', ic: 'clock' },
    { term: 'bitemporal', def: 'valid time and transaction time both', ic: 'clock' },
    { term: 'CDC', def: 'stream every row change downstream', ic: 'bolt' },
  ]);
  return assemble({ slug: 'modeling-glossary', aria: 'Glossary group: evolution and scale terms', body, note: snap.note });
}
