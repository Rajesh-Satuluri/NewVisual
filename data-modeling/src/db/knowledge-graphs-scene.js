/* knowledge-graphs-scene.js — "Knowledge Graphs" on the graph canvas
   (engine/graph2d.js). A dense web: a central entity (Ada) connected to many typed
   neighbours — Place, Org, Work, Person, Topic — then source-fusion, an ontology
   layer, a multi-hop query traversal, and the LLM-grounding use.

   Views: 'web', 'sources', 'schema', 'query', 'grounding', 'recap'. Unknown → recap.
   Edges & traversal are emitted BEFORE nodes so nodes sit on top. */

import { node, edge, traversal, propBox, chip, band, caption, assemble, VW, VH } from '../engine/graph2d.js';

/* the central entity and its typed neighbours */
const ADA = { x: 520, y: 290, r: 42 };
const PLACE = { x: 265, y: 155, r: 32 };   // :Place — Paris (BORN_IN)
const ORG   = { x: 775, y: 155, r: 32 };   // :Org   — works at
const WORK  = { x: 850, y: 310, r: 32 };   // :Work  — authored
const PERS  = { x: 725, y: 435, r: 32 };   // :Person — Lin (knows)
const FIELD = { x: 295, y: 435, r: 32 };   // :Topic — researches
const TOOL  = { x: 185, y: 300, r: 32 };   // :Place — born place region

export function renderKnowledgeGraphsScene(snap, opts = {}) {
  const view = snap.view || 'recap';
  let body = '';

  /* ── sources: three source bands feeding one entity, linked by identity ─── */
  if (view === 'sources') {
    body += band(60, 120, 260, 150, 'CRM', { sub: '"A. Lovelace" · acct #4471', delay: 0.3 });
    body += band(60, 300, 260, 150, 'Wiki', { sub: '"Ada Lovelace" · 1815', delay: 0.45 });
    body += chip(190, 500, 'Catalog · authored works', { icon: 'database', iconVar: '--violet', w: 280, delay: 0.6 });
    // the resolved entity and a couple of accreted neighbours
    const E = { x: 640, y: 300, r: 42 };
    const N1 = { x: 870, y: 190, r: 30 };
    const N2 = { x: 880, y: 410, r: 30 };
    body += edge({ x: 320, y: 195, r: 1 }, E, { label: ':SAME_AS', tone: 'green', delay: 0.9, dashed: true }).svg;
    body += edge({ x: 320, y: 375, r: 1 }, E, { label: ':SAME_AS', tone: 'green', delay: 1.0, dashed: true }).svg;
    body += edge(E, N1, { label: ':WORKS_AT', tone: 'amber', delay: 1.2 }).svg;
    body += edge(E, N2, { label: ':AUTHORED', tone: 'violet', delay: 1.3 }).svg;
    body += node(E.x, E.y, { label: 'Person', name: 'Ada', sub: 'one resolved entity', tone: 'accent', r: 42, delay: 0.8, icon: 'app', hot: true }).svg;
    body += node(N1.x, N1.y, { label: 'Org', name: 'Analytical Soc.', tone: 'amber', r: 30, delay: 1.1, icon: 'grid' }).svg;
    body += node(N2.x, N2.y, { label: 'Work', name: 'Notes on the Engine', tone: 'violet', r: 30, delay: 1.15, icon: 'file' }).svg;
    body += chip(640, 120, 'shared identity → merge → accrete', { icon: 'merge', iconVar: '--green', w: 320, delay: 1.5 });
    body += caption(VW / 2, 555, 'Heterogeneous sources fuse onto one entity by shared identity; each source clips its facts onto the same node.', { delay: 1.7 });
    return assemble({ slug: 'knowledge-graphs', aria: 'Fusing many sources into one entity', body, note: snap.note });
  }

  /* ── schema: an ontology layer above the instance graph ────────────────── */
  if (view === 'schema') {
    body += band(60, 110, 920, 120, 'Ontology — classes & typed relationships', { sub: ':Person —BORN_IN→ :Place · :Person —AUTHORED→ :Work · :Person —WORKS_AT→ :Org', delay: 0.3 });
    const cls = [['Person', 'app', 'accent', 200], ['Place', 'globe', 'green', 420], ['Org', 'grid', 'amber', 640], ['Work', 'file', 'violet', 860]];
    cls.forEach(([t, ic, tn, x], i) => body += chip(x, 180, ':' + t, { icon: ic, iconVar: '--' + (tn === 'rose' ? 'red' : tn), w: 150, delay: 0.6 + i * 0.1 }));
    // instance graph below, typed by the ontology
    const I = { x: 520, y: 390, r: 40 };
    const p = { x: 260, y: 370, r: 30 }, o = { x: 780, y: 370, r: 30 };
    body += edge(I, p, { label: ':BORN_IN', tone: 'green', delay: 1.1 }).svg;
    body += edge(I, o, { label: ':WORKS_AT', tone: 'amber', delay: 1.2 }).svg;
    body += node(I.x, I.y, { label: 'Person', name: 'Ada', sub: 'instance of :Person', tone: 'accent', r: 40, delay: 0.95, icon: 'app' }).svg;
    body += node(p.x, p.y, { label: 'Place', name: 'Paris', tone: 'green', r: 30, delay: 1.0, icon: 'globe' }).svg;
    body += node(o.x, o.y, { label: 'Org', name: 'Analytical Soc.', tone: 'amber', r: 30, delay: 1.05, icon: 'grid' }).svg;
    body += caption(VW / 2, 555, 'The ontology types every node and edge — and lets the graph infer facts (born in a European place) nobody wrote down.', { delay: 1.5 });
    return assemble({ slug: 'knowledge-graphs', aria: 'An ontology typing the instance graph', body, note: snap.note });
  }

  /* ── grounding: a question retrieves a subgraph that grounds an LLM ─────── */
  if (view === 'grounding') {
    body += chip(240, 110, 'Q: where was Ada born?', { icon: 'search', iconVar: '--accent', w: 300, delay: 0.3 });
    // the retrieved subgraph
    const A = { x: 250, y: 320, r: 38 }, P = { x: 470, y: 230, r: 30 }, W = { x: 470, y: 420, r: 30 };
    body += edge(A, P, { label: ':BORN_IN', tone: 'green', delay: 0.6, hot: true }).svg;
    body += edge(A, W, { label: ':AUTHORED', tone: 'violet', delay: 0.7, hot: true }).svg;
    body += node(A.x, A.y, { label: 'Person', name: 'Ada', tone: 'accent', r: 38, delay: 0.4, icon: 'app', hot: true }).svg;
    body += node(P.x, P.y, { label: 'Place', name: 'London', tone: 'green', r: 30, delay: 0.5, icon: 'globe', hot: true }).svg;
    body += node(W.x, W.y, { label: 'Work', name: 'Notes', tone: 'violet', r: 30, delay: 0.55, icon: 'file' }).svg;
    body += band(600, 180, 380, 150, 'LLM', { sub: 'retrieved subgraph as context', delay: 0.9 });
    body += edge({ x: 500, y: 250, r: 1 }, { x: 600, y: 250, r: 1 }, { label: 'retrieve', tone: 'accent', delay: 1.1 }).svg;
    body += chip(790, 260, '"London, 1815" — cited', { icon: 'check', iconVar: '--green', w: 300, delay: 1.3 });
    body += chip(790, 400, 'fewer hallucinations · explainable', { icon: 'bolt', iconVar: '--green', w: 330, delay: 1.5 });
    body += caption(VW / 2, 555, 'GraphRAG: retrieve a subgraph around the question, ground the model on real edges — every claim traces to a path.', { delay: 1.7 });
    return assemble({ slug: 'knowledge-graphs', aria: 'A retrieved subgraph grounding an LLM', body, note: snap.note });
  }

  /* ── web / query / recap: the dense knowledge web ──────────────────────── */
  const q = view === 'query';
  // EDGES first (under nodes)
  body += edge(ADA, PLACE, { label: ':BORN_IN', tone: 'green', delay: 0.5, hot: q }).svg;
  body += edge(ADA, ORG, { label: ':WORKS_AT', tone: 'amber', delay: 0.6 }).svg;
  body += edge(ADA, WORK, { label: ':AUTHORED', tone: 'violet', delay: 0.7, hot: q }).svg;
  body += edge(ADA, PERS, { label: ':KNOWS', tone: 'accent', delay: 0.8 }).svg;
  body += edge(ADA, FIELD, { label: ':RESEARCHES', tone: 'rose', delay: 0.9 }).svg;
  body += edge(ADA, TOOL, { label: ':LIVED_IN', tone: 'slate', delay: 1.0 }).svg;
  // a cross-link to make it a real web
  body += edge(PERS, WORK, { label: ':CITED', tone: 'slate', delay: 1.05, curve: 40, dashed: true }).svg;

  // traversal for the multi-hop query
  if (q) {
    body += traversal([{ cx: PLACE.x, cy: PLACE.y }, { cx: ADA.x, cy: ADA.y }, { cx: WORK.x, cy: WORK.y }], { delay: 1.2, label: 'born-in Paris → authored ?' }).svg;
  }

  // NODES on top
  body += node(ADA.x, ADA.y, { label: 'Person', name: 'Ada', sub: 'central entity', tone: 'accent', r: 42, delay: 0.15, icon: 'app', hot: q }).svg;
  body += node(PLACE.x, PLACE.y, { label: 'Place', name: 'Paris', tone: 'green', r: 32, delay: 0.25, icon: 'globe', hot: q }).svg;
  body += node(ORG.x, ORG.y, { label: 'Org', name: 'Analytical Soc.', tone: 'amber', r: 32, delay: 0.3, icon: 'grid' }).svg;
  body += node(WORK.x, WORK.y, { label: 'Work', name: 'Notes', tone: 'violet', r: 32, delay: 0.35, icon: 'file', hot: q }).svg;
  body += node(PERS.x, PERS.y, { label: 'Person', name: 'Lin', tone: 'accent', r: 32, delay: 0.4, icon: 'app' }).svg;
  body += node(FIELD.x, FIELD.y, { label: 'Topic', name: 'Computing', tone: 'rose', r: 32, delay: 0.45, icon: 'book' }).svg;
  body += node(TOOL.x, TOOL.y, { label: 'Place', name: 'London', tone: 'slate', r: 32, delay: 0.5, icon: 'globe' }).svg;

  if (view === 'query') {
    body += caption(VW / 2, 555, 'Which works were authored by people born in Paris? Walk BORN_IN to each Person, then AUTHORED to each Work.', { delay: 1.6 });
  } else if (view === 'recap') {
    body += chip(VW / 2, 90, 'entities + typed relationships, fused & walked', { icon: 'globe', iconVar: '--accent', w: 400, delay: 1.2 });
    body += caption(VW / 2, 555, 'Typed entities and relationships, fused from many sources on identity, queried by traversal — and grounding LLMs.', { delay: 1.5 });
  } else {
    body += caption(VW / 2, 555, 'One central entity, many typed neighbours — a Place, an Org, a Work, a Person: a single connected web of facts.', { delay: 1.4 });
  }
  return assemble({ slug: 'knowledge-graphs', aria: 'A dense knowledge web around a central entity', body, note: snap.note });
}
