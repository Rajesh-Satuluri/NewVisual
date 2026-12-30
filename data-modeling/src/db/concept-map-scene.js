/* concept-map-scene.js — the "Course Concept Map" review scene, on the graph
   canvas (engine/graph2d.js). The whole course as one concept graph: a central
   question with seven cluster hubs (Relational, Normalization, Dimensional,
   NoSQL/Graph, Evolution/Scale, Product Analytics, Application Data Patterns),
   each grown out with its child ideas and the earlier concepts it builds on,
   the interview case studies mapped onto the clusters they exercise, then
   everything wired together by the cross-links between clusters.

   Motion is CSS, keyed off a fresh mount each step: nodes pop in, edges draw
   themselves, a traversal walks a path. Edges are emitted BEFORE nodes so nodes
   sit on top. One fixed snapshot per step.

   Beat targets: nodes and keyed edges are wrapped in <g data-key="…"> so beats
   can address them as '#key' (node labels are short words that also appear in
   captions, so text matching would be ambiguous).

   Input: a view-snapshot { view, note }.
   Output: { svg, layer, rail, flows, note } (shell contract).

   Views: 'center', 'relational', 'dimensional', 'nosql', 'analytics', 'apppatterns',
   'cases', 'links', 'recap'. Any unknown view falls through to the 'recap' path. */

import { node, edge, traversal, termBox, chip, caption, assemble, VW } from '../engine/graph2d.js';

/* wrap a fragment so beats can target it as '#key' */
const K = (key, svg) => `<g data-key="${key}">${svg}</g>`;

/* the central question and the seven cluster hubs, in a ring around it
   (clockwise from top-left: Relational, Dimensional, Analytics, NoSQL,
   Evolution, App data, Normalization) */
const HUB  = { x: 520, y: 300, r: 44 };
const REL  = { x: 250, y: 175, r: 36 };   // 01–02 Relational
const DIM  = { x: 790, y: 175, r: 36 };   // 03 Dimensional
const ANA  = { x: 905, y: 320, r: 36 };   // 07 Product analytics
const NOS  = { x: 775, y: 455, r: 36 };   // 04–05 NoSQL / Graph
const EVO  = { x: 520, y: 488, r: 36 };   // 06 Evolution / Scale
const APP  = { x: 265, y: 455, r: 36 };   // 08 Application data patterns
const NORM = { x: 135, y: 320, r: 36 };   // 02 Normalization

function hubs(d0, named) {
  let s = '';
  s += K('hub', node(HUB.x, HUB.y, { label: 'Shape?', tone: 'accent', r: 44, delay: d0, icon: 'target', hot: true }).svg);
  s += K('rel', node(REL.x, REL.y, { label: 'Relational', tone: 'accent', r: 36, delay: d0 + 0.1, icon: 'grid' }).svg);
  s += K('dim', node(DIM.x, DIM.y, { label: 'Dimensional', tone: 'amber', r: 36, delay: d0 + 0.15, icon: 'scale' }).svg);
  s += K('ana', node(ANA.x, ANA.y, { label: 'Analytics', tone: 'green', r: 36, delay: d0 + 0.2, icon: 'listOrdered' }).svg);
  s += K('nos', node(NOS.x, NOS.y, { label: 'NoSQL', tone: 'violet', r: 36, delay: d0 + 0.25, icon: 'database' }).svg);
  s += K('evo', node(EVO.x, EVO.y, { label: 'Evolution', tone: 'rose', r: 36, delay: d0 + 0.3, icon: 'clock' }).svg);
  s += K('app', node(APP.x, APP.y, { label: 'App data', tone: 'amber', r: 36, delay: d0 + 0.35, icon: 'app' }).svg);
  s += K('norm', node(NORM.x, NORM.y, { label: 'Normalize', tone: 'green', r: 36, delay: d0 + 0.4, icon: 'layers' }).svg);
  return s;
}

function spokes(d0, labelled) {
  const L = (t) => (labelled ? t : undefined);
  let s = '';
  s += K('s-rel', edge(HUB, REL,  { label: L('model'), tone: 'accent', delay: d0 }).svg);
  s += K('s-dim', edge(HUB, DIM,  { label: L('analyze'), tone: 'amber', delay: d0 + 0.05 }).svg);
  s += K('s-ana', edge(HUB, ANA,  { label: L('measure'), tone: 'green', delay: d0 + 0.1 }).svg);
  s += K('s-nos', edge(HUB, NOS,  { label: L('scale'), tone: 'violet', delay: d0 + 0.15 }).svg);
  s += K('s-evo', edge(HUB, EVO,  { label: L('evolve'), tone: 'rose', delay: d0 + 0.2 }).svg);
  s += K('s-app', edge(HUB, APP,  { label: L('build'), tone: 'amber', delay: d0 + 0.25 }).svg);
  s += K('s-norm', edge(HUB, NORM, { label: L('refine'), tone: 'green', delay: d0 + 0.3 }).svg);
  return s;
}

export function renderConceptMapScene(snap, opts = {}) {
  const view = snap.view || 'recap';
  let body = '';

  /* ── center: the seven hubs around the central question ────────────────── */
  if (view === 'center') {
    body += spokes(0.5, true);
    body += hubs(0.15);
    body += chip(VW / 2, 110, 'seven clusters, one question', { icon: 'target', iconVar: '--accent', w: 280, delay: 1.1 });
    body += caption(VW / 2, 562, 'Every topic answers one question: what shape should this data take? Seven clusters sit around it; the case studies then use them together.', { delay: 1.3 });
    return assemble({ slug: 'concept-map', aria: 'A central modeling question with seven cluster hubs around it', body, note: snap.note });
  }

  /* ── relational: relational + normalization clusters expanded ──────────── */
  if (view === 'relational') {
    const rel = { x: 320, y: 215, r: 40 };
    const ent = { x: 130, y: 140, r: 30 }, key = { x: 155, y: 330, r: 30 }, er = { x: 470, y: 150, r: 30 };
    const nrm = { x: 715, y: 330, r: 40 };
    const forms = { x: 905, y: 250, r: 30 }, anom = { x: 915, y: 385, r: 30 }, deps = { x: 640, y: 485, r: 30 };
    body += K('e-ent', edge(rel, ent, { label: 'entities', tone: 'accent', delay: 0.5 }).svg);
    body += K('e-key', edge(rel, key, { label: 'keys', tone: 'amber', delay: 0.6 }).svg);
    body += K('e-er', edge(rel, er,  { label: 'ER model', tone: 'accent', delay: 0.7 }).svg);
    body += K('e-refine', edge(rel, nrm, { label: 'refined by', tone: 'green', delay: 0.9, hot: true }).svg);
    body += K('e-forms', edge(nrm, forms, { label: '1NF→BCNF', tone: 'green', delay: 1.0 }).svg);
    body += K('e-anom', edge(nrm, anom,  { label: 'kills anomalies', tone: 'rose', delay: 1.1 }).svg);
    body += K('e-deps', edge(nrm, deps,  { label: 'FDs · min cover', tone: 'green', delay: 1.2 }).svg);
    body += K('rel', node(rel.x, rel.y, { label: 'Relational', name: 'tables + keys', tone: 'accent', r: 40, delay: 0.2, icon: 'grid', hot: true }).svg);
    body += K('ent', node(ent.x, ent.y, { label: 'Entities', tone: 'accent', r: 30, delay: 0.3, icon: 'app' }).svg);
    body += K('key', node(key.x, key.y, { label: 'Keys', tone: 'amber', r: 30, delay: 0.35, icon: 'key' }).svg);
    body += K('er', node(er.x, er.y,   { label: 'ER model', tone: 'accent', r: 30, delay: 0.4, icon: 'merge' }).svg);
    body += K('nrm', node(nrm.x, nrm.y, { label: 'Normalize', name: 'one fact, one place', tone: 'green', r: 40, delay: 0.7, icon: 'layers', hot: true }).svg);
    body += K('forms', node(forms.x, forms.y, { label: 'Forms', tone: 'green', r: 30, delay: 0.85, icon: 'listOrdered' }).svg);
    body += K('anom', node(anom.x, anom.y,   { label: 'Anomalies', tone: 'rose', r: 30, delay: 0.9, icon: 'alert' }).svg);
    body += K('deps', node(deps.x, deps.y,   { label: 'Deps', tone: 'green', r: 30, delay: 0.95, icon: 'merge' }).svg);
    body += caption(VW / 2, 562, 'Relational gives the pieces: entities, keys, relationships. Normalization is the discipline on top, driven by functional dependencies.', { delay: 1.4 });
    return assemble({ slug: 'concept-map', aria: 'The relational and normalization clusters expanded', body, note: snap.note });
  }

  /* ── dimensional: fact / dimension / grain / SCD + OBT and bridges ─────── */
  if (view === 'dimensional') {
    const dim = { x: 520, y: 260, r: 44 };
    const fact = { x: 290, y: 175, r: 32 }, dm = { x: 760, y: 175, r: 32 };
    const grain = { x: 300, y: 420, r: 32 }, scd = { x: 740, y: 420, r: 32 };
    const obt = { x: 110, y: 300, r: 30 }, brg = { x: 930, y: 300, r: 30 };
    body += K('e-measures', edge(dim, fact, { label: 'measures', tone: 'amber', delay: 0.5, hot: true }).svg);
    body += K('e-context', edge(dim, dm,   { label: 'context', tone: 'accent', delay: 0.6 }).svg);
    body += K('e-grain', edge(dim, grain, { label: 'at a grain', tone: 'amber', delay: 0.7 }).svg);
    body += K('e-history', edge(dim, scd,  { label: 'history', tone: 'violet', delay: 0.8 }).svg);
    body += K('e-star', edge(fact, dm, { label: 'star join', tone: 'slate', delay: 0.95, curve: 60, dashed: true }).svg);
    body += K('e-obt', edge(fact, obt, { label: 'pre-join', tone: 'slate', delay: 1.05, dashed: true }).svg);
    body += K('e-bridge', edge(dm, brg, { label: 'M:N · tree', tone: 'slate', delay: 1.1, dashed: true }).svg);
    body += K('dim', node(dim.x, dim.y, { label: 'Dimensional', name: 'star schema', tone: 'amber', r: 44, delay: 0.2, icon: 'scale', hot: true }).svg);
    body += K('fact', node(fact.x, fact.y, { label: 'Fact', name: 'measurements', tone: 'amber', r: 32, delay: 0.35, icon: 'listOrdered' }).svg);
    body += K('dm', node(dm.x, dm.y,   { label: 'Dimension', name: 'descriptors', tone: 'accent', r: 32, delay: 0.4, icon: 'grid' }).svg);
    body += K('grain', node(grain.x, grain.y, { label: 'Grain', name: 'one row =', tone: 'amber', r: 32, delay: 0.5, icon: 'target' }).svg);
    body += K('scd', node(scd.x, scd.y, { label: 'SCD', name: 'types 0–7', tone: 'violet', r: 32, delay: 0.55, icon: 'clock' }).svg);
    body += K('obt', node(obt.x, obt.y, { label: 'OBT', name: 'derived mart', tone: 'slate', r: 30, delay: 0.6, icon: 'file' }).svg);
    body += K('brg', node(brg.x, brg.y, { label: 'Bridge', name: 'weights · depth', tone: 'slate', r: 30, delay: 0.65, icon: 'merge' }).svg);
    body += chip(VW / 2, 110, 'deliberate denormalization for reads', { icon: 'bolt', iconVar: '--amber', w: 340, delay: 1.2 });
    body += caption(VW / 2, 562, 'Measurements at a declared grain, context in dimensions, history by SCD type; OBTs are marts derived from the star, bridges handle M:N and trees.', { delay: 1.4 });
    return assemble({ slug: 'concept-map', aria: 'The dimensional cluster: fact, dimension, grain, SCD, One Big Table and bridge', body, note: snap.note });
  }

  /* ── nosql: document / access-pattern / guard / node / edge, traversal ─── */
  if (view === 'nosql') {
    const nos = { x: 520, y: 255, r: 44 };
    const doc = { x: 285, y: 175, r: 32 }, acc = { x: 760, y: 175, r: 32 };
    const nd = { x: 310, y: 415, r: 32 }, eg = { x: 730, y: 415, r: 32 };
    const grd = { x: 940, y: 300, r: 30 };
    body += K('e-nests', edge(nos, doc, { label: 'nests data', tone: 'violet', delay: 0.5 }).svg);
    body += K('e-query', edge(nos, acc, { label: 'query-first', tone: 'accent', delay: 0.6, hot: true }).svg);
    body += K('e-nodes', edge(nos, nd,  { label: 'nodes', tone: 'violet', delay: 0.7 }).svg);
    body += K('e-edge', edge(nd, eg,   { label: ':EDGE', tone: 'accent', delay: 0.85 }).svg);
    body += K('e-guard', edge(acc, grd, { label: 'if not exists', tone: 'slate', delay: 0.95, dashed: true }).svg);
    body += traversal([{ cx: nd.x, cy: nd.y }, { cx: eg.x, cy: eg.y }], { delay: 1.1, label: 'traverse, not join' }).svg;
    body += K('nos', node(nos.x, nos.y, { label: 'NoSQL', name: 'scale + shape', tone: 'violet', r: 44, delay: 0.2, icon: 'database', hot: true }).svg);
    body += K('doc', node(doc.x, doc.y, { label: 'Document', name: 'nested record', tone: 'violet', r: 32, delay: 0.35, icon: 'file' }).svg);
    body += K('acc', node(acc.x, acc.y, { label: 'Access', name: 'partition key', tone: 'accent', r: 32, delay: 0.4, icon: 'key' }).svg);
    body += K('grd', node(grd.x, grd.y, { label: 'Guard', name: 'conditional write', tone: 'slate', r: 30, delay: 0.45, icon: 'check' }).svg);
    body += K('nd', node(nd.x, nd.y,   { label: 'Node', tone: 'violet', r: 32, delay: 0.5, icon: 'app' }).svg);
    body += K('eg', node(eg.x, eg.y,   { label: 'Edge', tone: 'accent', r: 32, delay: 0.55, icon: 'merge' }).svg);
    body += caption(VW / 2, 562, 'NoSQL drops joins for scale: access patterns drive the shape, conditional writes guard invariants, and graphs make the relationship itself first-class.', { delay: 1.4 });
    return assemble({ slug: 'concept-map', aria: 'The NoSQL and graph cluster with a traversal', body, note: snap.note });
  }

  /* ── analytics: section 07 around one event table, linked to earlier ideas ─ */
  if (view === 'analytics') {
    const evt = { x: 520, y: 300, r: 40 };
    const sess = { x: 310, y: 180, r: 32 }, win = { x: 110, y: 180, r: 32 };
    const dau = { x: 730, y: 180, r: 32 }, ret = { x: 930, y: 180, r: 32 };
    const fact = { x: 310, y: 300, r: 32 }, dq = { x: 110, y: 300, r: 32 };
    const fun = { x: 730, y: 300, r: 32 }, acc = { x: 930, y: 300, r: 32 };
    const late = { x: 310, y: 420, r: 32 }, inf = { x: 110, y: 420, r: 32 };
    const exp = { x: 730, y: 400, r: 32 }, part = { x: 520, y: 460, r: 32 }, lake = { x: 930, y: 460, r: 32 };
    body += K('e-gap', edge(sess, evt, { label: 'gap > 30 min', tone: 'green', delay: 0.6, hot: true }).svg);
    body += K('e-lag', edge(sess, win, { label: 'LAG + SUM', tone: 'green', delay: 0.7 }).svg);
    body += K('e-userday', edge(dau, evt, { label: 'user × day', tone: 'green', delay: 0.75 }).svg);
    body += K('e-cohort', edge(ret, dau, { label: 'cohort ⋈ day', tone: 'green', delay: 0.8 }).svg);
    body += K('e-steps', edge(fun, evt, { label: 'ordered steps', tone: 'green', delay: 0.85 }).svg);
    body += K('e-snap', edge(fun, acc, { label: 'as snapshot', tone: 'slate', delay: 0.9, dashed: true }).svg);
    body += K('e-expose', edge(exp, evt, { label: 'exposures', tone: 'green', delay: 0.95 }).svg);
    body += K('e-merge', edge(late, evt, { label: 'MERGE on event_id', tone: 'green', delay: 1.0 }).svg);
    body += K('e-latedim', edge(late, inf, { label: 'late dims', tone: 'slate', delay: 1.05, dashed: true }).svg);
    body += K('e-isfact', edge(evt, fact, { label: 'grain: 1 action', tone: 'amber', delay: 1.1, hot: true }).svg);
    body += K('e-tests', edge(dq, fact, { label: 'tests', tone: 'slate', delay: 1.15, dashed: true }).svg);
    body += K('e-bydate', edge(evt, part, { label: 'by event_date', tone: 'slate', delay: 1.2, dashed: true }).svg);
    body += K('e-hidden', edge(lake, part, { label: 'hidden partitions', tone: 'slate', delay: 1.25, dashed: true }).svg);
    body += K('evt', node(evt.x, evt.y, { label: 'Events', tone: 'green', r: 40, delay: 0.2, icon: 'listOrdered', hot: true }).svg);
    body += K('sess', node(sess.x, sess.y, { label: 'Sessions', tone: 'green', r: 32, delay: 0.3, icon: 'clock' }).svg);
    body += K('win', node(win.x, win.y, { label: 'Windows', tone: 'green', r: 32, delay: 0.32, icon: 'layers' }).svg);
    body += K('dau', node(dau.x, dau.y, { label: 'DAU/MAU', tone: 'green', r: 32, delay: 0.34, icon: 'app' }).svg);
    body += K('ret', node(ret.x, ret.y, { label: 'Retention', tone: 'green', r: 32, delay: 0.36, icon: 'grid' }).svg);
    body += K('fun', node(fun.x, fun.y, { label: 'Funnel', tone: 'green', r: 32, delay: 0.38, icon: 'chevron' }).svg);
    body += K('exp', node(exp.x, exp.y, { label: 'A/B test', tone: 'green', r: 32, delay: 0.4, icon: 'scale' }).svg);
    body += K('late', node(late.x, late.y, { label: 'Late data', tone: 'green', r: 32, delay: 0.42, icon: 'bolt' }).svg);
    body += K('dq', node(dq.x, dq.y, { label: 'Contracts', tone: 'green', r: 32, delay: 0.44, icon: 'check' }).svg);
    body += K('lake', node(lake.x, lake.y, { label: 'Lakehouse', tone: 'green', r: 32, delay: 0.46, icon: 'database' }).svg);
    body += K('fact', node(fact.x, fact.y, { label: 'Fact', tone: 'slate', r: 32, delay: 0.5, icon: 'grid' }).svg);
    body += K('acc', node(acc.x, acc.y, { label: 'Accum.', tone: 'slate', r: 32, delay: 0.52, icon: 'listOrdered' }).svg);
    body += K('inf', node(inf.x, inf.y, { label: 'Inferred', tone: 'slate', r: 32, delay: 0.54, icon: 'app' }).svg);
    body += K('part', node(part.x, part.y, { label: 'Partition', tone: 'slate', r: 32, delay: 0.56, icon: 'layers' }).svg);
    body += chip(VW / 2, 110, '07 · product analytics on one event table', { icon: 'listOrdered', iconVar: '--green', w: 360, delay: 1.4 });
    body += caption(VW / 2, 562, 'Green = section 07, grey = ideas from earlier sections. Each arrow points at what a topic is built on.', { delay: 1.6 });
    return assemble({ slug: 'concept-map', aria: 'The product analytics cluster: sessions, active users, retention, funnels, experiments and loads, built on the event table', body, note: snap.note });
  }

  /* ── apppatterns: section 08 patterns, each wired to the concepts it uses ─ */
  if (view === 'apppatterns') {
    const y = (r) => 160 + r * 47;           // row centres
    const PX = 520, LX = 140, RX = 900;      // pattern / left anchor / right anchor columns
    const pat = (key, r, t, d) => ({ key, b: termBox(PX, y(r), t, { tone: 'amber', w: 200, delay: d }) });
    const anc = (key, x, r, t, d) => ({ key, b: termBox(x, y(r), t, { tone: 'slate', w: 196, delay: d }) });
    const P = {
      ledg: pat('ledg', 0, 'Money & ledgers', 0.2),
      tz:   pat('tz', 1, 'Time zones', 0.25),
      book: pat('book', 2, 'Bookings & inventory', 0.3),
      mt:   pat('mt', 3, 'Multi-tenancy', 0.35),
      idg:  pat('idg', 4, 'ID generation', 0.4),
      soft: pat('soft', 5, 'Soft delete & audit', 0.45),
      poly: pat('poly', 6, 'Polymorphism & JSON', 0.5),
      rbac: pat('rbac', 7, 'Permissions & RBAC', 0.55),
    };
    const A = {
      cons:  anc('a-cons', LX, 1, 'Constraints & triggers', 0.6),
      keys:  anc('a-keys', LX, 3.5, 'Keys & identifiers', 0.62),
      ri:    anc('a-ri', LX, 5, 'Referential integrity', 0.64),
      sup:   anc('a-sup', LX, 6, 'Supertype / subtype', 0.66),
      assoc: anc('a-assoc', LX, 7, 'Associative entities', 0.68),
      types: anc('a-types', RX, 0.5, 'Data types & domains', 0.7),
      cond:  anc('a-cond', RX, 2, 'Conditional writes', 0.72),
      part:  anc('a-part', RX, 3, 'Partitioning for scale', 0.74),
      hot:   anc('a-hot', RX, 4, 'Hot keys', 0.76),
      cdc:   anc('a-cdc', RX, 5, 'CDC modeling', 0.78),
      doc:   anc('a-doc', RX, 6, 'Document modeling', 0.8),
      graph: anc('a-graph', RX, 7, 'Relationships first-class', 0.82),
    };
    const links = [
      ['l-sum0', P.ledg, A.cons, 'deferred Σ = 0'],
      ['l-excl', P.book, A.cons, 'EXCLUDE overlap'],
      ['l-minor', P.ledg, A.types, 'bigint minor units'],
      ['l-tstz', P.tz, A.types, 'timestamptz'],
      ['l-cond', P.book, A.cond, 'booked < total'],
      ['l-tkey', P.mt, A.keys, '(tenant_id, id)'],
      ['l-mint', P.idg, A.keys, 'who mints it'],
      ['l-shard', P.mt, A.part, 'shard by tenant'],
      ['l-hot', P.idg, A.hot, 'moving hot spot'],
      ['l-ondel', P.soft, A.ri, 'ON DELETE'],
      ['l-audit', P.soft, A.cdc, 'audit via CDC'],
      ['l-super', P.poly, A.sup, 'shared supertype'],
      ['l-jsonb', P.poly, A.doc, 'JSONB attrs'],
      ['l-roles', P.rbac, A.assoc, 'user_roles link'],
      ['l-tuple', P.rbac, A.graph, 'relation tuples'],
    ];
    links.forEach(([k, from, to, lab], i) => {
      body += K(k, edge(from.b, to.b, { label: lab, tone: 'slate', delay: 0.9 + i * 0.05, dashed: true }).svg);
    });
    Object.values(P).forEach(p => { body += K(p.key, p.b.svg); });
    Object.values(A).forEach(a => { body += K(a.key, a.b.svg); });
    body += chip(VW / 2, 110, '08 · application patterns on familiar foundations', { icon: 'app', iconVar: '--amber', w: 420, delay: 1.7 });
    body += caption(VW / 2, 562, 'Centre: the eight application patterns. Sides: the earlier lessons each one leans on, labelled with the exact mechanism it borrows.', { delay: 1.9 });
    return assemble({ slug: 'concept-map', aria: 'The application data patterns, each linked to the earlier concepts it relies on', body, note: snap.note });
  }

  /* ── cases: the eight case studies × the clusters to review first ──────── */
  if (view === 'cases') {
    const cols = [
      { k: 'c-rel', t: 'Relational', tone: 'accent', iv: '--accent' },
      { k: 'c-dim', t: 'Dimensional', tone: 'amber', iv: '--amber' },
      { k: 'c-nos', t: 'NoSQL', tone: 'violet', iv: '--violet' },
      { k: 'c-evo', t: 'Evolution', tone: 'rose', iv: '--red' },
      { k: 'c-ana', t: 'Analytics', tone: 'green', iv: '--green' },
      { k: 'c-app', t: 'App data', tone: 'amber', iv: '--amber' },
    ];
    const colX = (j) => 368 + j * 110;
    const rowY = (i) => 190 + i * 42;
    const cases = [
      { k: 'r-feed', t: 'Social Feed & Likes', on: [2, 4, 5] },
      { k: 'r-ride', t: 'Ride-Sharing Trips', on: [1, 4, 5] },
      { k: 'r-rent', t: 'Home-Rental Marketplace', on: [0, 1, 5] },
      { k: 'r-music', t: 'Music Streaming Plays', on: [1, 4] },
      { k: 'r-shop', t: 'E-commerce Orders', on: [0, 1, 4] },
      { k: 'r-chat', t: 'Chat & Messaging', on: [2, 5] },
      { k: 'r-pay', t: 'Payments Platform', on: [0, 3, 5] },
      { k: 'r-ads', t: 'Ad Clicks & Attribution', on: [1, 2, 4] },
    ];
    cols.forEach((c, j) => {
      body += K(c.k, chip(colX(j), 148, c.t, { icon: 'target', iconVar: c.iv, w: 104, delay: 0.2 + j * 0.06 }));
    });
    cases.forEach((cs, i) => {
      body += K(cs.k, termBox(165, rowY(i), cs.t, { tone: 'slate', w: 250, delay: 0.5 + i * 0.07 }).svg);
      cs.on.forEach((j) => {
        body += K(`${cs.k}-${j}`, node(colX(j), rowY(i), { tone: cols[j].tone, r: 9, delay: 0.9 + i * 0.07 + j * 0.02 }).svg);
      });
    });
    body += chip(VW / 2, 106, '09 · case studies: suggested prep', { icon: 'listOrdered', iconVar: '--accent', w: 300, delay: 1.5 });
    body += caption(VW / 2, 562, 'A dot is a suggested review before attempting the case, not a list of what the case contains. Every case also starts from keys and grain.', { delay: 1.7 });
    return assemble({ slug: 'concept-map', aria: 'The eight interview case studies with the clusters to review before each one', body, note: snap.note });
  }

  /* ── links / recap: the full web with cross-cluster edges ──────────────── */
  body += spokes(0.4, false);
  // the cross-cluster links — the point of the whole map (kept along the ring)
  body += K('x-oltp', edge(REL, DIM,  { label: 'OLTP → OLAP', tone: 'amber', delay: 0.9, hot: true }).svg);
  body += K('x-norm', edge(NORM, DIM, { label: 'normalize ↔ denormalize', tone: 'accent', delay: 0.95, curve: -200, hot: true }).svg);
  body += K('x-facts', edge(ANA, DIM, { label: 'events are facts', tone: 'green', delay: 1.0 }).svg);
  body += K('x-scale', edge(EVO, NOS, { label: 'partition · scale out', tone: 'rose', delay: 1.05, dashed: true }).svg);
  body += K('x-date', edge(ANA, EVO, { label: 'partition by date', tone: 'green', delay: 1.1, dashed: true }).svg);
  body += K('x-audit', edge(APP, EVO, { label: 'audit via CDC', tone: 'amber', delay: 1.15, dashed: true }).svg);
  body += K('x-cons', edge(APP, REL, { label: 'keys · constraints', tone: 'amber', delay: 1.2, curve: 30, dashed: true }).svg);
  body += K('x-rbac', edge(APP, NORM, { label: 'grants normalized', tone: 'amber', delay: 1.25, dashed: true }).svg);
  body += hubs(0.15);

  if (view === 'links') {
    body += chip(VW / 2, 110, 'the edges between clusters', { icon: 'merge', iconVar: '--accent', w: 300, delay: 1.4 });
    body += caption(VW / 2, 562, 'The richest edges run between clusters: write-safe vs read-fast, events as facts, app patterns built from keys and constraints.', { delay: 1.6 });
  } else {
    body += chip(VW / 2, 110, 'one connected web', { icon: 'globe', iconVar: '--accent', w: 240, delay: 1.4 });
    body += caption(VW / 2, 562, 'The course in one picture: seven clusters wired into a web. Place a problem on the map, follow the edges to the trade-off, pick the shape.', { delay: 1.6 });
  }
  return assemble({ slug: 'concept-map', aria: 'The full course concept map wired into one web', body, note: snap.note });
}
