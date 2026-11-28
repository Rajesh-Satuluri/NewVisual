/* relationships-first-class-scene.js — "Relationships as First-Class" on the graph
   canvas (engine/graph2d.js). The buried join table vs a named :FOLLOWS edge, edge
   properties, traversing by relationship type, and promoting an n-ary relationship
   to a node (a reified Marriage hyper-edge).

   Views: 'buried', 'firstclass', 'edgeprops', 'traverse-by-type', 'reify-node',
   'recap'. Unknown → recap. Edges/traversal emitted BEFORE nodes so nodes sit on top. */

import { node, edge, traversal, propBox, chip, band, caption, assemble, VW } from '../engine/graph2d.js';

const ADA = { x: 300, y: 300 };
const LIN = { x: 740, y: 300 };

export function renderRelationshipsFirstClassScene(snap, opts = {}) {
  const view = snap.view || 'recap';
  let body = '';

  /* ── buried: the join table between two person tables ──────────────────── */
  if (view === 'buried') {
    body += band(80, 180, 240, 220, 'person', { sub: 'id · name (follower)', delay: 0.3 });
    body += band(720, 180, 240, 220, 'person', { sub: 'id · name (followee)', delay: 0.4 });
    body += propBox(400, 230, { title: 'follows (join table)', tone: 'rose', w: 240, delay: 0.7, rows: [{ k: 'follower_id', v: '→ 1' }, { k: 'followee_id', v: '→ 7' }, { k: 'since', v: '2021' }] }).svg;
    body += chip(VW / 2, 150, 'relationship = a foreign-key pair', { icon: 'alert', iconVar: '--red', w: 320, delay: 1.0 });
    body += chip(VW / 2, 470, 'JOIN to reconstruct · verb unnamed', { icon: 'merge', iconVar: '--violet', w: 330, delay: 1.2 });
    body += caption(VW / 2, 540, 'Relationally the relationship hides in a join table — unnamed at query time, its one attribute (since) stranded in the bridge.', { delay: 1.4 });
    return assemble({ slug: 'relationships-first-class', aria: 'A relationship buried in a join table', body, note: snap.note });
  }

  /* ── firstclass: a named :FOLLOWS edge ─────────────────────────────────── */
  if (view === 'firstclass') {
    body += edge({ ...ADA, r: 44 }, { ...LIN, r: 44 }, { label: ':FOLLOWS', tone: 'accent', delay: 0.6, hot: true }).svg;
    body += node(ADA.x, ADA.y, { label: 'Person', name: 'Ada', tone: 'accent', r: 44, delay: 0.2, icon: 'app' }).svg;
    body += node(LIN.x, LIN.y, { label: 'Person', name: 'Lin', tone: 'accent', r: 44, delay: 0.35, icon: 'app' }).svg;
    body += chip(VW / 2, 160, 'identity · type · direction — stored, not joined', { icon: 'key', iconVar: '--accent', w: 420, delay: 1.1 });
    body += caption(VW / 2, 540, 'The same fact as a first-class :FOLLOWS edge: a named, directed relationship you can point at — no join table, no key-matching.', { delay: 1.3 });
    return assemble({ slug: 'relationships-first-class', aria: 'A first-class FOLLOWS edge', body, note: snap.note });
  }

  /* ── edgeprops: a property box on the edge ─────────────────────────────── */
  if (view === 'edgeprops') {
    body += edge({ ...ADA, r: 44 }, { ...LIN, r: 44 }, { label: ':FOLLOWS', tone: 'accent', delay: 0.6, hot: true }).svg;
    body += node(ADA.x, ADA.y, { label: 'Person', name: 'Ada', tone: 'accent', r: 44, delay: 0.2, icon: 'app' }).svg;
    body += node(LIN.x, LIN.y, { label: 'Person', name: 'Lin', tone: 'accent', r: 44, delay: 0.35, icon: 'app' }).svg;
    body += propBox(430, 110, { title: ':FOLLOWS properties', tone: 'accent', w: 210, delay: 1.0, rows: [{ k: 'since', v: '2021' }, { k: 'weight', v: '0.8' }, { k: 'role', v: '"mentor"' }] }).svg;
    body += caption(VW / 2, 540, 'Because the edge has identity, facts about the relationship — weight, since, role — live on the edge, where they belong.', { delay: 1.3 });
    return assemble({ slug: 'relationships-first-class', aria: 'Properties on a first-class edge', body, note: snap.note });
  }

  /* ── traverse-by-type: pick :FOLLOWS edges, skip :MENTORS ──────────────── */
  if (view === 'traverse-by-type') {
    const A = { x: 200, y: 300 }, B = { x: 540, y: 220 }, C = { x: 860, y: 300 };
    body += edge({ ...A, r: 40 }, { ...B, r: 40 }, { label: ':FOLLOWS', tone: 'accent', delay: 0.5, hot: true }).svg;
    body += edge({ ...B, r: 40 }, { ...C, r: 40 }, { label: ':FOLLOWS', tone: 'accent', delay: 0.65, hot: true }).svg;
    body += edge({ ...A, r: 40 }, { ...C, r: 40 }, { label: ':MENTORS', tone: 'slate', delay: 0.8, curve: 90, dashed: true }).svg;
    body += traversal([{ cx: A.x, cy: A.y }, { cx: B.x, cy: B.y }, { cx: C.x, cy: C.y }], { delay: 1.1, label: '(a)-[:FOLLOWS]->()-[:FOLLOWS]->()' }).svg;
    body += node(A.x, A.y, { label: 'Person', name: 'Ada', tone: 'accent', r: 40, delay: 0.2, icon: 'app', hot: true }).svg;
    body += node(B.x, B.y, { label: 'Person', name: 'Lin', tone: 'accent', r: 40, delay: 0.3, icon: 'app', hot: true }).svg;
    body += node(C.x, C.y, { label: 'Person', name: 'Bo', tone: 'accent', r: 40, delay: 0.4, icon: 'app', hot: true }).svg;
    body += caption(VW / 2, 555, 'The traversal follows relationships by type — it walks the :FOLLOWS edges and steps past the :MENTORS edge it does not want.', { delay: 1.5 });
    return assemble({ slug: 'relationships-first-class', aria: 'Traversing by relationship type', body, note: snap.note });
  }

  /* ── reify-node: an n-ary Marriage promoted to a node ──────────────────── */
  if (view === 'reify-node') {
    const M = { x: 520, y: 300 };
    const A = { x: 200, y: 200 }, B = { x: 200, y: 420 }, D = { x: 840, y: 200 }, P = { x: 840, y: 420 };
    body += edge({ ...M, r: 40 }, { ...A, r: 36 }, { label: ':SPOUSE', tone: 'accent', delay: 0.6 }).svg;
    body += edge({ ...M, r: 40 }, { ...B, r: 36 }, { label: ':SPOUSE', tone: 'accent', delay: 0.72 }).svg;
    body += edge({ ...M, r: 40 }, { ...D, r: 36 }, { label: ':ON', tone: 'amber', delay: 0.84 }).svg;
    body += edge({ ...M, r: 40 }, { ...P, r: 36 }, { label: ':AT', tone: 'green', delay: 0.96 }).svg;
    body += node(M.x, M.y, { label: 'Marriage', name: 'reified', tone: 'violet', r: 40, delay: 0.3, icon: 'merge', hot: true }).svg;
    body += node(A.x, A.y, { label: 'Person', name: 'Ada', tone: 'accent', r: 36, delay: 0.15, icon: 'app' }).svg;
    body += node(B.x, B.y, { label: 'Person', name: 'Lin', tone: 'accent', r: 36, delay: 0.2, icon: 'app' }).svg;
    body += node(D.x, D.y, { label: 'Date', name: '2021-06', tone: 'amber', r: 36, delay: 0.25, icon: 'clock' }).svg;
    body += node(P.x, P.y, { label: 'Place', name: 'Oslo', tone: 'green', r: 36, delay: 0.3, icon: 'globe' }).svg;
    body += caption(VW / 2, 555, 'An edge joins exactly two nodes; an n-ary relationship — two spouses plus a date and a place — is promoted to a node.', { delay: 1.3 });
    return assemble({ slug: 'relationships-first-class', aria: 'An n-ary relationship reified as a node', body, note: snap.note });
  }

  /* ── recap: named edge + reified relationship together ─────────────────── */
  const A = { x: 230, y: 320 }, B = { x: 560, y: 220 }, M = { x: 820, y: 380 }, D = { x: 820, y: 180 };
  body += edge({ ...A, r: 40 }, { ...B, r: 40 }, { label: ':FOLLOWS', tone: 'accent', delay: 0.5, hot: true }).svg;
  body += edge({ ...M, r: 36 }, { ...B, r: 40 }, { label: ':SPOUSE', tone: 'violet', delay: 0.7 }).svg;
  body += edge({ ...M, r: 36 }, { ...D, r: 34 }, { label: ':ON', tone: 'amber', delay: 0.85 }).svg;
  body += node(A.x, A.y, { label: 'Person', name: 'Ada', tone: 'accent', r: 40, delay: 0.2, icon: 'app' }).svg;
  body += node(B.x, B.y, { label: 'Person', name: 'Lin', tone: 'accent', r: 40, delay: 0.3, icon: 'app' }).svg;
  body += node(M.x, M.y, { label: 'Marriage', name: 'reified', tone: 'violet', r: 36, delay: 0.4, icon: 'merge' }).svg;
  body += node(D.x, D.y, { label: 'Date', name: '2021-06', tone: 'amber', r: 34, delay: 0.5, icon: 'clock' }).svg;
  body += propBox(300, 110, { title: ':FOLLOWS', tone: 'accent', w: 150, delay: 1.0, rows: [{ k: 'since', v: '2021' }] }).svg;
  body += chip(VW / 2, 500, 'named typed edges · reified when n-ary', { icon: 'target', iconVar: '--accent', w: 360, delay: 1.2 });
  body += caption(VW / 2, 555, 'Relationships are entities: named, typed, property-bearing edges you traverse — promoted to a node when they outgrow an edge.', { delay: 1.4 });
  return assemble({ slug: 'relationships-first-class', aria: 'Relationships as first-class data', body, note: snap.note });
}
