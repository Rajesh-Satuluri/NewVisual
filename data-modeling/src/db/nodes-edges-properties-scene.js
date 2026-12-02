/* nodes-edges-properties-scene.js — "Nodes · Edges · Properties" on the graph
   canvas (engine/graph2d.js). Builds one element up layer by layer: a bare node →
   labels → a property box → a typed directed edge → edge properties + a 2nd edge
   (degree) → the full annotated element.

   Views: 'node', 'labels', 'props', 'edge', 'edgeprops', 'recap'. Unknown → recap.
   Edges emitted BEFORE nodes so nodes sit on top of the lines. */

import { node, edge, traversal, propBox, chip, band, caption, assemble, VW } from '../engine/graph2d.js';

const ADA = { x: 330, y: 300 };
const LIN = { x: 680, y: 220 };
const CRS = { x: 700, y: 440 };

export function renderNodesEdgesPropertiesScene(snap, opts = {}) {
  const view = snap.view || 'recap';
  let body = '';

  /* ── node: a single bare entity ────────────────────────────────────────── */
  if (view === 'node') {
    body += node(VW / 2, 300, { label: 'node', name: 'Ada', tone: 'accent', r: 46, delay: 0.2, icon: 'app' }).svg;
    body += chip(VW / 2, 150, 'one entity · one identity', { icon: 'key', iconVar: '--accent', w: 280, delay: 0.8 });
    body += caption(VW / 2, 540, 'The smallest unit: a node is an entity with its own identity, before any label or property is attached.', { delay: 1.1 });
    return assemble({ slug: 'nodes-edges-properties', aria: 'A single bare node', body, note: snap.note });
  }

  /* ── labels: the node gains one or more :Type labels ───────────────────── */
  if (view === 'labels') {
    body += node(VW / 2, 310, { label: 'Person', name: 'Ada', tone: 'accent', r: 46, delay: 0.2, icon: 'app' }).svg;
    body += chip(VW / 2 - 90, 140, ':Person', { icon: 'folder', iconVar: '--accent', w: 150, delay: 0.7 });
    body += chip(VW / 2 + 90, 140, ':Employee', { icon: 'folder', iconVar: '--violet', w: 160, delay: 0.9 });
    body += caption(VW / 2, 520, 'A label types the node and is its index key — and a node may carry several at once: :Person:Employee.', { delay: 1.2 });
    return assemble({ slug: 'nodes-edges-properties', aria: 'A node with stacked labels', body, note: snap.note });
  }

  /* ── props: a property box hangs off the node ──────────────────────────── */
  if (view === 'props') {
    body += node(330, 300, { label: 'Person', name: 'Ada', tone: 'accent', r: 46, delay: 0.2, icon: 'app' }).svg;
    body += propBox(560, 230, { title: ':Person properties', tone: 'accent', w: 230, delay: 0.9, rows: [{ k: 'name', v: '"Ada"' }, { k: 'since', v: '2019' }, { k: 'active', v: 'true' }] }).svg;
    body += caption(VW / 2, 540, 'Properties are typed key/value pairs attached to the element — schema-optional, so each node keeps the keys it needs.', { delay: 1.3 });
    return assemble({ slug: 'nodes-edges-properties', aria: 'A node with a property box', body, note: snap.note });
  }

  /* ── edge: a typed, directed relationship between two nodes ─────────────── */
  if (view === 'edge') {
    body += edge({ ...ADA, r: 40 }, { ...LIN, r: 40 }, { label: ':KNOWS', tone: 'accent', delay: 0.6, hot: true }).svg;
    body += node(ADA.x, ADA.y, { label: 'Person', name: 'Ada', tone: 'accent', r: 40, delay: 0.2, icon: 'app' }).svg;
    body += node(LIN.x, LIN.y, { label: 'Person', name: 'Lin', tone: 'accent', r: 40, delay: 0.35, icon: 'app' }).svg;
    body += chip(VW / 2, 500, 'type :KNOWS · direction Ada → Lin · traversable either way', { icon: 'target', iconVar: '--accent', w: 460, delay: 1.1 });
    body += caption(VW / 2, 550, 'An edge has a type and a direction and joins exactly two nodes — stored directed, yet walkable in either direction.', { delay: 1.3 });
    return assemble({ slug: 'nodes-edges-properties', aria: 'A typed directed edge between two nodes', body, note: snap.note });
  }

  /* ── edgeprops: edge properties + a 2nd edge raising degree ─────────────── */
  if (view === 'edgeprops') {
    body += edge({ ...ADA, r: 40 }, { ...LIN, r: 40 }, { label: ':KNOWS', tone: 'accent', delay: 0.55, hot: true }).svg;
    body += edge({ ...ADA, r: 40 }, { ...CRS, r: 40 }, { label: ':ENROLLED_IN', tone: 'violet', delay: 0.7, curve: 40 }).svg;
    body += node(ADA.x, ADA.y, { label: 'Person', name: 'Ada', sub: 'degree 2', tone: 'accent', r: 40, delay: 0.2, icon: 'app', hot: true }).svg;
    body += node(LIN.x, LIN.y, { label: 'Person', name: 'Lin', tone: 'accent', r: 40, delay: 0.35, icon: 'app' }).svg;
    body += node(CRS.x, CRS.y, { label: 'Course', name: 'Graphs 101', tone: 'green', r: 40, delay: 0.45, icon: 'book' }).svg;
    body += propBox(470, 110, { title: ':KNOWS properties', tone: 'accent', w: 190, delay: 1.0, rows: [{ k: 'since', v: '2021' }, { k: 'weight', v: '0.9' }] }).svg;
    body += caption(VW / 2, 560, 'Edges carry their own properties — facts about the relationship — and a node’s degree is how many edges touch it.', { delay: 1.3 });
    return assemble({ slug: 'nodes-edges-properties', aria: 'Edge properties and node degree', body, note: snap.note });
  }

  /* ── recap: the full annotated element ─────────────────────────────────── */
  body += edge({ ...ADA, r: 40 }, { ...LIN, r: 40 }, { label: ':KNOWS', tone: 'accent', delay: 0.55 }).svg;
  body += edge({ ...ADA, r: 40 }, { ...CRS, r: 40 }, { label: ':ENROLLED_IN', tone: 'violet', delay: 0.7, curve: 40 }).svg;
  body += node(ADA.x, ADA.y, { label: ':Person', name: 'Ada', tone: 'accent', r: 40, delay: 0.2, icon: 'app' }).svg;
  body += node(LIN.x, LIN.y, { label: ':Person', name: 'Lin', tone: 'accent', r: 40, delay: 0.35, icon: 'app' }).svg;
  body += node(CRS.x, CRS.y, { label: ':Course', name: 'Graphs 101', tone: 'green', r: 40, delay: 0.45, icon: 'book' }).svg;
  body += propBox(470, 100, { title: ':KNOWS', tone: 'accent', w: 150, delay: 1.0, rows: [{ k: 'since', v: '2021' }] }).svg;
  body += chip(VW / 2, 500, 'nodes + labels + properties + typed directed edges', { icon: 'target', iconVar: '--accent', w: 420, delay: 1.2 });
  body += caption(VW / 2, 550, 'Node = entity with identity; labels type it; properties on node and edge; an edge is a typed directed relationship; degree counts them.', { delay: 1.4 });
  return assemble({ slug: 'nodes-edges-properties', aria: 'The full annotated property-graph element', body, note: snap.note });
}
