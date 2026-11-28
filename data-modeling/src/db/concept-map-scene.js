/* concept-map-scene.js — the "Course Concept Map" review scene, on the graph
   canvas (engine/graph2d.js). The whole course as one concept graph: a central
   question with five cluster hubs (Relational, Normalization, Dimensional,
   NoSQL/Graph, Evolution/Scale), each grown out with its child ideas, then wired
   together by the cross-links that connect the clusters into one web.

   Motion is CSS, keyed off a fresh mount each step: nodes pop in, edges draw
   themselves, a traversal walks a path. Edges are emitted BEFORE nodes so nodes
   sit on top. One fixed snapshot per step.

   Input: a view-snapshot { view, note }.
   Output: { svg, layer, rail, flows, note } (shell contract).

   Views: 'center', 'relational', 'dimensional', 'nosql', 'links', 'recap'.
   Any unknown view falls through to the 'recap' path. */

import { node, edge, traversal, chip, band, caption, assemble, VW } from '../engine/graph2d.js';

/* the central question and the five cluster hubs, arranged around it */
const HUB  = { x: 520, y: 290, r: 44 };
const REL  = { x: 215, y: 175, r: 36 };   // Relational
const NORM = { x: 210, y: 420, r: 36 };   // Normalization
const DIM  = { x: 825, y: 175, r: 36 };   // Dimensional
const NOS  = { x: 830, y: 420, r: 36 };   // NoSQL / Graph
const EVO  = { x: 520, y: 475, r: 36 };   // Evolution / Scale

export function renderConceptMapScene(snap, opts = {}) {
  const view = snap.view || 'recap';
  let body = '';

  /* ── center: the five hubs around the central question ─────────────────── */
  if (view === 'center') {
    body += edge(HUB, REL,  { label: 'model', tone: 'accent', delay: 0.5 }).svg;
    body += edge(HUB, NORM, { label: 'refine', tone: 'green', delay: 0.6 }).svg;
    body += edge(HUB, DIM,  { label: 'analyze', tone: 'amber', delay: 0.7 }).svg;
    body += edge(HUB, NOS,  { label: 'scale', tone: 'violet', delay: 0.8 }).svg;
    body += edge(HUB, EVO,  { label: 'evolve', tone: 'rose', delay: 0.9 }).svg;
    body += node(HUB.x, HUB.y, { label: 'Shape?', name: 'how to model the data', tone: 'accent', r: 44, delay: 0.15, icon: 'target', hot: true }).svg;
    body += node(REL.x, REL.y,  { label: 'Relational', tone: 'accent', r: 36, delay: 0.3, icon: 'grid' }).svg;
    body += node(NORM.x, NORM.y, { label: 'Normalize', tone: 'green', r: 36, delay: 0.4, icon: 'layers' }).svg;
    body += node(DIM.x, DIM.y,  { label: 'Dimensional', tone: 'amber', r: 36, delay: 0.5, icon: 'scale' }).svg;
    body += node(NOS.x, NOS.y,  { label: 'NoSQL', tone: 'violet', r: 36, delay: 0.6, icon: 'database' }).svg;
    body += node(EVO.x, EVO.y,  { label: 'Evolution', tone: 'rose', r: 36, delay: 0.7, icon: 'clock' }).svg;
    body += chip(VW / 2, 110, 'five clusters, one question', { icon: 'target', iconVar: '--accent', w: 280, delay: 1.1 });
    body += caption(VW / 2, 555, 'Every topic answers one question — what shape should this data take? Around it sit the five clusters we will grow and then connect.', { delay: 1.3 });
    return assemble({ slug: 'concept-map', aria: 'A central modeling question with five cluster hubs around it', body, note: snap.note });
  }

  /* ── relational: relational + normalization clusters expanded ──────────── */
  if (view === 'relational') {
    const rel = { x: 320, y: 215, r: 40 };
    const ent = { x: 130, y: 140, r: 30 }, key = { x: 155, y: 330, r: 30 }, er = { x: 470, y: 150, r: 30 };
    const nrm = { x: 715, y: 330, r: 40 };
    const forms = { x: 905, y: 250, r: 30 }, anom = { x: 900, y: 420, r: 30 }, deps = { x: 650, y: 460, r: 30 };
    body += edge(rel, ent, { label: 'entities', tone: 'accent', delay: 0.5 }).svg;
    body += edge(rel, key, { label: 'keys', tone: 'amber', delay: 0.6 }).svg;
    body += edge(rel, er,  { label: 'ER model', tone: 'accent', delay: 0.7 }).svg;
    body += edge(rel, nrm, { label: 'refined by', tone: 'green', delay: 0.9, hot: true }).svg;
    body += edge(nrm, forms, { label: '1NF→BCNF', tone: 'green', delay: 1.0 }).svg;
    body += edge(nrm, anom,  { label: 'kills anomalies', tone: 'rose', delay: 1.1 }).svg;
    body += edge(nrm, deps,  { label: 'dependencies', tone: 'green', delay: 1.2 }).svg;
    body += node(rel.x, rel.y, { label: 'Relational', name: 'tables + keys', tone: 'accent', r: 40, delay: 0.2, icon: 'grid', hot: true }).svg;
    body += node(ent.x, ent.y, { label: 'Entities', tone: 'accent', r: 30, delay: 0.3, icon: 'app' }).svg;
    body += node(key.x, key.y, { label: 'Keys', tone: 'amber', r: 30, delay: 0.35, icon: 'key' }).svg;
    body += node(er.x, er.y,   { label: 'ER model', tone: 'accent', r: 30, delay: 0.4, icon: 'merge' }).svg;
    body += node(nrm.x, nrm.y, { label: 'Normalize', name: 'one fact, one place', tone: 'green', r: 40, delay: 0.7, icon: 'layers', hot: true }).svg;
    body += node(forms.x, forms.y, { label: 'Forms', tone: 'green', r: 30, delay: 0.85, icon: 'listOrdered' }).svg;
    body += node(anom.x, anom.y,   { label: 'Anomalies', tone: 'rose', r: 30, delay: 0.9, icon: 'alert' }).svg;
    body += node(deps.x, deps.y,   { label: 'Deps', tone: 'green', r: 30, delay: 0.95, icon: 'merge' }).svg;
    body += caption(VW / 2, 555, 'Relational gives the pieces — entities, keys, relationships. Normalization is the discipline on top: the normal forms remove the anomalies redundancy breeds.', { delay: 1.4 });
    return assemble({ slug: 'concept-map', aria: 'The relational and normalization clusters expanded', body, note: snap.note });
  }

  /* ── dimensional: fact / dimension / grain / SCD ───────────────────────── */
  if (view === 'dimensional') {
    const dim = { x: 520, y: 260, r: 44 };
    const fact = { x: 290, y: 175, r: 32 }, dm = { x: 760, y: 175, r: 32 };
    const grain = { x: 300, y: 420, r: 32 }, scd = { x: 740, y: 420, r: 32 };
    body += edge(dim, fact, { label: 'measures', tone: 'amber', delay: 0.5, hot: true }).svg;
    body += edge(dim, dm,   { label: 'context', tone: 'accent', delay: 0.6 }).svg;
    body += edge(dim, grain, { label: 'at a grain', tone: 'amber', delay: 0.7 }).svg;
    body += edge(dim, scd,  { label: 'history', tone: 'violet', delay: 0.8 }).svg;
    body += edge(fact, dm, { label: 'star join', tone: 'slate', delay: 0.95, curve: 60, dashed: true }).svg;
    body += node(dim.x, dim.y, { label: 'Dimensional', name: 'star schema', tone: 'amber', r: 44, delay: 0.2, icon: 'scale', hot: true }).svg;
    body += node(fact.x, fact.y, { label: 'Fact', name: 'measurements', tone: 'amber', r: 32, delay: 0.35, icon: 'listOrdered' }).svg;
    body += node(dm.x, dm.y,   { label: 'Dimension', name: 'descriptors', tone: 'accent', r: 32, delay: 0.4, icon: 'grid' }).svg;
    body += node(grain.x, grain.y, { label: 'Grain', name: 'one row =', tone: 'amber', r: 32, delay: 0.5, icon: 'target' }).svg;
    body += node(scd.x, scd.y, { label: 'SCD', name: 'type 1 / 2 / 3', tone: 'violet', r: 32, delay: 0.55, icon: 'clock' }).svg;
    body += chip(VW / 2, 110, 'deliberate denormalization for reads', { icon: 'bolt', iconVar: '--amber', w: 340, delay: 1.0 });
    body += caption(VW / 2, 555, 'A fact table holds measurements at a chosen grain; dimensions hold the context you slice by. SCD type decides whether a past fact keeps its truth.', { delay: 1.3 });
    return assemble({ slug: 'concept-map', aria: 'The dimensional cluster: fact, dimension, grain and SCD', body, note: snap.note });
  }

  /* ── nosql: document / access-pattern / node / edge, with a traversal ──── */
  if (view === 'nosql') {
    const nos = { x: 520, y: 255, r: 44 };
    const doc = { x: 285, y: 175, r: 32 }, acc = { x: 760, y: 175, r: 32 };
    const nd = { x: 310, y: 415, r: 32 }, eg = { x: 730, y: 415, r: 32 };
    body += edge(nos, doc, { label: 'nests data', tone: 'violet', delay: 0.5 }).svg;
    body += edge(nos, acc, { label: 'query-first', tone: 'accent', delay: 0.6, hot: true }).svg;
    body += edge(nos, nd,  { label: 'nodes', tone: 'violet', delay: 0.7 }).svg;
    body += edge(nd, eg,   { label: ':EDGE', tone: 'accent', delay: 0.85 }).svg;
    body += traversal([{ cx: nd.x, cy: nd.y }, { cx: eg.x, cy: eg.y }], { delay: 1.1, label: 'traverse, not join' }).svg;
    body += node(nos.x, nos.y, { label: 'NoSQL', name: 'scale + shape', tone: 'violet', r: 44, delay: 0.2, icon: 'database', hot: true }).svg;
    body += node(doc.x, doc.y, { label: 'Document', name: 'nested record', tone: 'violet', r: 32, delay: 0.35, icon: 'file' }).svg;
    body += node(acc.x, acc.y, { label: 'Access', name: 'partition key', tone: 'accent', r: 32, delay: 0.4, icon: 'key' }).svg;
    body += node(nd.x, nd.y,   { label: 'Node', tone: 'violet', r: 32, delay: 0.5, icon: 'app' }).svg;
    body += node(eg.x, eg.y,   { label: 'Edge', tone: 'accent', r: 32, delay: 0.55, icon: 'merge' }).svg;
    body += caption(VW / 2, 555, 'NoSQL drops joins for scale: documents nest data, access patterns drive the shape, and graph models make the relationship itself first-class — you traverse it.', { delay: 1.4 });
    return assemble({ slug: 'concept-map', aria: 'The NoSQL and graph cluster with a traversal', body, note: snap.note });
  }

  /* ── links / recap: the full web with cross-cluster edges ──────────────── */
  // spoke edges from the hub
  body += edge(HUB, REL,  { tone: 'accent', delay: 0.4 }).svg;
  body += edge(HUB, NORM, { tone: 'green', delay: 0.45 }).svg;
  body += edge(HUB, DIM,  { tone: 'amber', delay: 0.5 }).svg;
  body += edge(HUB, NOS,  { tone: 'violet', delay: 0.55 }).svg;
  body += edge(HUB, EVO,  { tone: 'rose', delay: 0.6 }).svg;
  // the cross-cluster links — the point of the whole map
  body += edge(NORM, DIM, { label: 'normalize ↔ denormalize', tone: 'accent', delay: 0.9, curve: 70, hot: true }).svg;
  body += edge(REL, DIM,  { label: 'OLTP ↔ OLAP', tone: 'amber', delay: 1.0, curve: -40, hot: true }).svg;
  body += edge(EVO, NORM, { label: 'migrate', tone: 'rose', delay: 1.1, dashed: true }).svg;
  body += edge(EVO, NOS,  { label: 'scale out', tone: 'rose', delay: 1.15, dashed: true }).svg;
  body += edge(EVO, DIM,  { label: 'SCD history', tone: 'violet', delay: 1.2, curve: 50, dashed: true }).svg;
  // the hubs on top
  body += node(HUB.x, HUB.y, { label: 'Shape?', tone: 'accent', r: 44, delay: 0.15, icon: 'target', hot: true }).svg;
  body += node(REL.x, REL.y,  { label: 'Relational', tone: 'accent', r: 36, delay: 0.25, icon: 'grid' }).svg;
  body += node(NORM.x, NORM.y, { label: 'Normalize', tone: 'green', r: 36, delay: 0.3, icon: 'layers' }).svg;
  body += node(DIM.x, DIM.y,  { label: 'Dimensional', tone: 'amber', r: 36, delay: 0.35, icon: 'scale' }).svg;
  body += node(NOS.x, NOS.y,  { label: 'NoSQL', tone: 'violet', r: 36, delay: 0.4, icon: 'database' }).svg;
  body += node(EVO.x, EVO.y,  { label: 'Evolution', tone: 'rose', r: 36, delay: 0.45, icon: 'clock' }).svg;

  if (view === 'links') {
    body += chip(VW / 2, 110, 'the edges between clusters', { icon: 'merge', iconVar: '--accent', w: 300, delay: 1.4 });
    body += caption(VW / 2, 555, 'The richest edges run between clusters: normalize for writes, denormalize for reads; OLTP vs OLAP; and evolution spanning every model as it changes over time.', { delay: 1.6 });
  } else {
    body += chip(VW / 2, 110, 'one connected web', { icon: 'globe', iconVar: '--accent', w: 240, delay: 1.4 });
    body += caption(VW / 2, 555, 'The course in one picture: five clusters wired into a web. Model by the edges — place a problem on the map, follow it to the trade-off, pick the shape.', { delay: 1.6 });
  }
  return assemble({ slug: 'concept-map', aria: 'The full course concept map wired into one web', body, note: snap.note });
}
