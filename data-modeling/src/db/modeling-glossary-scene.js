/* modeling-glossary-scene.js — the "Data Modeling Glossary" review scene, on the
   flat schema CANVAS (engine/schema2d.js). A Mastery & Review reference: the
   course vocabulary in fourteen groups — the six modelling groups (relational
   core, keys & integrity, normalization, dimensional, NoSQL/graph, evolution)
   and eight for the product-analytics and application-pattern sections.
   Each step is one titled group `band` with term→definition rows.

   Each row is one stage thing (a <g>): a term chip on the left and a short
   definition line beside it, so a beat that names the term keeps its
   definition bright too. Each chip also carries data-key="g-<term>" so an
   effect (pulse, fly, lock) can land on the chip rather than the whole row.

   Motion is CSS, keyed off a fresh mount each step: the group band fades in,
   term chips pop, definition lines settle. One fixed snapshot per step.

   Input: a view-snapshot { view, note }.
   Output: { svg, layer, rail, flows, note } (shell contract).

   Views: 'relational', 'keys', 'normalization', 'dimensional', 'nosql',
   'evolution', 'events', 'users', 'funnels', 'loads', 'lakehouse', 'money',
   'access', 'time'. Unknown views fall through to 'time'. */

import { chip, band, assemble, esc, VW } from '../engine/schema2d.js';

/* the data-key of a term's chip, so beats can aim an effect at the chip
   itself ('#g-tracking-plan') while `show` names the whole row. */
export const termKey = (t) => 'g-' + String(t).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/* a titled glossary group: a framing band with term→definition rows (≤ 6). */
function glossaryGroup(title, sub, tone, rows) {
  const x = 90, w = VW - 180, top = 150, rowH = 56;
  let s = band(x, 120, w, 70 + rows.length * rowH, title, { sub, delay: 0.2 });
  rows.forEach(([term, def, ic], i) => {
    const y = top + 48 + i * rowH;
    s += `<g class="gl-row">`;
    s += chip(x + 140, y, term, { icon: ic || 'chevron', iconVar: tone, w: 230, delay: 0.4 + i * 0.12 })
      .replace('<g ', `<g data-key="${termKey(term)}" `);
    s += `<text class="sc-cap sc-fade" x="${x + 290}" y="${y + 5}" style="animation-delay:${(0.55 + i * 0.12).toFixed(2)}s">${esc(def)}</text>`;
    s += `</g>`;
  });
  return s;
}

const GROUPS = {
  relational: ['Relational core', 'the formal nouns behind the everyday ones', '--accent', [
    ['entity', 'a thing you model — a customer, an order', 'app'],
    ['attribute', 'a property of an entity — a name, a date', 'file'],
    ['relation', 'a table — rows over typed columns', 'grid'],
    ['tuple', 'one row of a relation', 'listOrdered'],
    ['key', 'attributes that identify a tuple uniquely', 'key'],
  ]],
  keys: ['Keys & integrity', 'identity and linkage', '--amber', [
    ['primary key', 'the chosen unique identifier of a row', 'key'],
    ['foreign key', 'references a PK elsewhere — a relationship', 'merge'],
    ['surrogate key', 'a meaningless minted value (auto-id)', 'bolt'],
    ['natural key', 'a real-world identifier (email, ISBN)', 'globe'],
    ['referential integrity', 'every FK points at a row that exists', 'check'],
  ]],
  normalization: ['Normalization', 'dependencies, anomalies and the rungs', '--green', [
    ['functional dependency', 'X determines Y — Y is fixed by X', 'target'],
    ['partial dependency', 'depends on part of a composite key', 'scale'],
    ['transitive dependency', 'non-key depends on another non-key', 'chevron'],
    ['anomaly', 'update/insert/delete inconsistency', 'alert'],
    ['normal form', 'a rung forbidding one dependency class', 'layers'],
    ['minimal cover', 'the leanest equivalent FD set; feeds 3NF synthesis', 'sliders'],
  ]],
  dimensional: ['Dimensional', 'the star-schema vocabulary', '--violet', [
    ['fact', 'a row of measurements about an event', 'listOrdered'],
    ['dimension', 'descriptive context to slice facts by', 'app'],
    ['grain', 'what exactly one fact row represents', 'target'],
    ['conformed', 'one shared definition reused everywhere', 'merge'],
    ['SCD', 'a dimension that changes; types 0–7 set the history kept', 'clock'],
    ['One Big Table', 'the star pre-joined into one wide mart, rebuilt from it', 'grid'],
  ]],
  nosql: ['NoSQL & graph', 'aggregate stores and graphs', '--accent', [
    ['document', 'a nested self-contained record (JSON)', 'file'],
    ['partition key', 'chooses which partition an item lives on', 'database'],
    ['item collection', 'items sharing a partition key, fetched together', 'folder'],
    ['node', 'a vertex — an entity in a graph', 'target'],
    ['edge / triple', 'a relationship — subject·predicate·object', 'merge'],
    ['conditional write', 'applies only if a condition holds, else rejected', 'lock'],
  ]],
  evolution: ['Evolution & scale', 'data that moves and remembers', '--amber', [
    ['migration', 'a versioned change to a schema', 'sliders'],
    ['expand/contract', 'add, backfill, dual-write, then remove', 'layers'],
    ['temporal', 'tracks valid time — true in the world', 'clock'],
    ['bitemporal', 'valid time and transaction time both', 'clock'],
    ['CDC', 'stream every row change downstream', 'bolt'],
  ]],
  events: ['Events & sessions', 'what the app logs, and the visits derived from it', '--green', [
    ['tracking plan', 'a reviewed registry: every event, its properties, owner, when it fires', 'book'],
    ['event envelope', 'fixed columns on every event: event_id, name, user, device, times', 'file'],
    ['identity map', 'device_id → user_id, so pre-login events resolve to one person', 'merge'],
    ['event vs arrival time', 'when the user acted vs when the row reached the warehouse', 'clock'],
    ['session', 'one user’s events with no gap longer than a timeout (often 30 min)', 'listOrdered'],
  ]],
  users: ['Users & cohorts', 'counting people over time', '--accent', [
    ['DAU / MAU', 'distinct users in a day / 28 days; non-additive, MAU ≠ ΣDAU', 'gauge'],
    ['stickiness', 'average DAU ÷ WAU (or MAU): share of days a user shows up', 'target'],
    ['cumulative table', 'one row per user per day, history folded in from yesterday', 'layers'],
    ['cohort', 'users who did the same first thing in the same period', 'folder'],
    ['D7 retention', 'classic: day 7 · bracket: days 7–13 · unbounded: day 7 or later', 'replay'],
    ['growth accounting', 'active = last period + new + resurrected − churned', 'scale'],
  ]],
  funnels: ['Funnels & experiments', 'who gets through, and who to compare', '--violet', [
    ['funnel', 'units passing ordered steps, in order, within a window', 'listOrdered'],
    ['conversion window', 'time after the anchor step in which later steps must happen', 'clock'],
    ['intent-to-treat', 'every assigned unit, exposed or not: unbiased but diluted', 'grid'],
    ['triggered analysis', 'only units that reached where the variants differ', 'target'],
    ['SRM', 'arm sizes off the planned split (χ²): the comparison is invalid', 'alert'],
    ['guardrail metric', 'a metric the change must not harm: errors, refunds, latency', 'check'],
  ]],
  loads: ['SQL & loads', 'window shapes, and loads that survive reruns', '--amber', [
    ['ROWS vs RANGE', 'ROWS counts rows, RANGE counts ORDER BY values; no frame = RANGE', 'sliders'],
    ['gaps and islands', 'runs of consecutive days; day − ROW_NUMBER() labels each run', 'split'],
    ['idempotent load', 'running it once or five times leaves the same table', 'replay'],
    ['lookback window', 'each run rebuilds the last N days, so late events land', 'prev'],
    ['MERGE on a key', 'inserts only keys not already there; dedupe the batch first', 'merge'],
    ['inferred member', 'placeholder dimension row for a late key, filled in later', 'app'],
  ]],
  lakehouse: ['Lakehouse & quality', 'tables on object storage, and trust in them', '--green', [
    ['table format', 'metadata listing a table’s Parquet files, version by version', 'layers'],
    ['time travel', 'query an old snapshot: VERSION AS OF or TIMESTAMP AS OF', 'replay'],
    ['copy-on-write', 'a row change rewrites the whole data file; reads stay plain', 'file'],
    ['merge-on-read', 'a row change writes a small delete file, merged at read', 'merge'],
    ['data contract', 'the producer’s versioned promise: schema, meaning, SLA, owner', 'book'],
    ['write-audit-publish', 'write where no one reads, audit, then publish atomically', 'check'],
  ]],
  money: ['Money, tenants & IDs', 'invariants the database must keep', '--amber', [
    ['double entry', 'each entry’s postings sum to zero: money only moves', 'scale'],
    ['reversing entry', 'a new entry that undoes an old one; postings are never edited', 'replay'],
    ['idempotency key', 'one client key per attempt, UNIQUE, so a retry applies once', 'key'],
    ['tenant_id-first key', 'PRIMARY KEY (tenant_id, id); tenant_id leads every index', 'database'],
    ['row-level security', 'a Postgres policy adds the tenant filter: a backstop', 'lock'],
    ['UUIDv7 / Snowflake', 'time-ordered ids: ms time + random / time·machine·sequence', 'clock'],
  ]],
  access: ['Deletes, shapes & access', 'forgetting, flexible shapes and who may do what', '--violet', [
    ['soft delete', 'SET deleted_at = now() instead of DELETE; every read filters', 'trash'],
    ['crypto-shredding', 'encrypt per person; delete the key and every copy is unreadable', 'key'],
    ['polymorphic association', 'type + id columns pointing at any table: no real FK', 'globe'],
    ['exclusive arc', 'one nullable FK per target + CHECK that exactly one is set', 'split'],
    ['EAV', 'entity-attribute-value: each attribute stored as a row', 'grid'],
    ['RBAC / ReBAC tuple', 'users → roles → permissions / object#relation@subject', 'lock'],
  ]],
  time: ['Time, JSON & bookings', 'instants, documents in a column, and no double sale', '--accent', [
    ['timestamptz', 'an instant stored as UTC in 8 bytes; the input zone is not kept', 'clock'],
    ['IANA zone', 'a named rule set like Europe/Berlin: store the name, not an offset', 'globe'],
    ['JSONB + GIN', 'search with containment @> on a GIN index', 'search'],
    ['exclusion constraint', 'UNIQUE for ranges: same room and overlapping stay is rejected', 'lock'],
    ['half-open range', '[check-in, check-out): back-to-back stays touch, never overlap', 'chevron'],
    ['booking hold', 'status held until held_until; confirmed on payment, else expired', 'gauge'],
  ]],
};

export function renderModelingGlossaryScene(snap, opts = {}) {
  const view = GROUPS[snap.view] ? snap.view : 'time';
  const [title, sub, tone, rows] = GROUPS[view];
  const body = glossaryGroup(title, sub, tone, rows);
  return assemble({ slug: 'modeling-glossary', aria: `Glossary group: ${title}`, body, note: snap.note });
}
