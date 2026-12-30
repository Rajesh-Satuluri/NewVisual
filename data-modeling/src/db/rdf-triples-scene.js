/* rdf-triples-scene.js — "RDF & Triples" on the graph canvas (engine/graph2d.js).
   Triples are composed from two termBox terms (subject, object) + an edge labelled
   with the predicate. Builds: a single S–p→O, resource vs literal objects, triples
   chaining into a store/graph, reification of a statement, and a SPARQL pattern match.

   Views: 'triple', 'literals', 'store', 'graph', 'reify', 'recap'. Unknown → recap.
   Edges/traversal emitted BEFORE term boxes so the boxes sit on top. */

import { node, edge, traversal, propBox, termBox, chip, band, caption, assemble, VW } from '../engine/graph2d.js';

export function renderRdfTriplesScene(snap, opts = {}) {
  const view = snap.view || 'recap';
  let body = '';

  /* ── triple: one subject–predicate→object ──────────────────────────────── */
  if (view === 'triple') {
    const S = { cx: 280, cy: 300 }, O = { cx: 760, cy: 300 };
    body += edge({ ...S, r: 60 }, { ...O, r: 55 }, { label: ':knows', tone: 'accent', delay: 0.6, hot: true }).svg;
    body += termBox(S.cx, S.cy, ':Ada', { tone: 'accent', delay: 0.2 }).svg;
    body += termBox(O.cx, O.cy, ':Lin', { tone: 'accent', delay: 0.35 }).svg;
    body += chip(280, 200, 'subject', { icon: 'key', iconVar: '--accent', w: 150, delay: 1.0 });
    body += chip(VW / 2, 200, 'predicate', { icon: 'bolt', iconVar: '--violet', w: 160, delay: 1.1 });
    body += chip(760, 200, 'object', { icon: 'target', iconVar: '--green', w: 150, delay: 1.2 });
    body += caption(VW / 2, 540, 'Every fact is a triple: subject :Ada, predicate :knows, object :Lin — a node, a labelled arrow, a target.', { delay: 1.4 });
    return assemble({ slug: 'rdf-triples', aria: 'A single RDF triple', body, note: snap.note });
  }

  /* ── literals: resource object vs literal object ───────────────────────── */
  if (view === 'literals') {
    const S = { cx: 300, cy: 220 }, O = { cx: 760, cy: 220 };
    const S2 = { cx: 300, cy: 410 }, L = { cx: 740, cy: 410 };
    body += edge({ ...S, r: 60 }, { ...O, r: 55 }, { label: ':knows', tone: 'accent', delay: 0.6 }).svg;
    body += edge({ ...S2, r: 60 }, { ...L, r: 45 }, { label: ':age', tone: 'amber', delay: 0.75 }).svg;
    body += termBox(S.cx, S.cy, ':Ada', { tone: 'accent', delay: 0.2 }).svg;
    body += termBox(O.cx, O.cy, ':Lin', { tone: 'accent', delay: 0.3 }).svg;
    body += termBox(S2.cx, S2.cy, ':Ada', { tone: 'accent', delay: 0.4 }).svg;
    body += termBox(L.cx, L.cy, '35', { tone: 'amber', literal: true, delay: 0.5 }).svg;
    body += chip(760, 150, 'resource object (IRI)', { icon: 'globe', iconVar: '--accent', w: 230, delay: 1.1 });
    body += chip(740, 480, 'literal object (value)', { icon: 'file', iconVar: '--amber', w: 230, delay: 1.2 });
    body += caption(VW / 2, 555, 'Predicates are IRIs, subjects IRIs or blank nodes; an object is another resource or a literal — a typed value that ends the path.', { delay: 1.4 });
    return assemble({ slug: 'rdf-triples', aria: 'Resource object versus literal object', body, note: snap.note });
  }

  /* ── store: triples chaining into a connected graph ────────────────────── */
  if (view === 'store') {
    const A = { cx: 220, cy: 300 }, L = { cx: 540, cy: 200 }, G = { cx: 540, cy: 420 }, B = { cx: 850, cy: 300 };
    body += edge({ ...A, r: 55 }, { ...L, r: 50 }, { label: ':knows', tone: 'accent', delay: 0.5 }).svg;
    body += edge({ ...A, r: 55 }, { ...G, r: 55 }, { label: ':enrolledIn', tone: 'violet', delay: 0.65 }).svg;
    body += edge({ ...L, r: 50 }, { ...G, r: 55 }, { label: ':enrolledIn', tone: 'violet', delay: 0.8 }).svg;
    body += edge({ ...L, r: 50 }, { ...B, r: 50 }, { label: ':knows', tone: 'accent', delay: 0.95 }).svg;
    body += termBox(A.cx, A.cy, ':Ada', { tone: 'accent', delay: 0.15 }).svg;
    body += termBox(L.cx, L.cy, ':Lin', { tone: 'accent', delay: 0.25 }).svg;
    body += termBox(G.cx, G.cy, ':G101', { tone: 'green', delay: 0.35 }).svg;
    body += termBox(B.cx, B.cy, ':Bo', { tone: 'accent', delay: 0.45 }).svg;
    body += caption(VW / 2, 540, 'A triple store is just a set of statements; a graph emerges because one triple’s object (:Lin) is another’s subject.', { delay: 1.3 });
    return assemble({ slug: 'rdf-triples', aria: 'Triples chaining into a graph', body, note: snap.note });
  }

  /* ── graph: resources walkable, literals as leaves ─────────────────────── */
  if (view === 'graph') {
    const A = { cx: 220, cy: 300 }, L = { cx: 540, cy: 230 }, G = { cx: 820, cy: 300 }, AGE = { cx: 300, cy: 470 };
    body += edge({ ...A, r: 55 }, { ...L, r: 50 }, { label: ':knows', tone: 'accent', delay: 0.5 }).svg;
    body += edge({ ...L, r: 50 }, { ...G, r: 55 }, { label: ':enrolledIn', tone: 'violet', delay: 0.65 }).svg;
    body += edge({ ...A, r: 55 }, { ...AGE, r: 40 }, { label: ':age', tone: 'amber', delay: 0.8 }).svg;
    body += termBox(A.cx, A.cy, ':Ada', { tone: 'accent', delay: 0.15 }).svg;
    body += termBox(L.cx, L.cy, ':Lin', { tone: 'accent', delay: 0.25 }).svg;
    body += termBox(G.cx, G.cy, ':G101', { tone: 'green', delay: 0.35 }).svg;
    body += termBox(AGE.cx, AGE.cy, '35', { tone: 'amber', literal: true, delay: 0.45 }).svg;
    body += chip(300, 540, 'literal — a leaf, path ends', { icon: 'file', iconVar: '--amber', w: 300, delay: 1.1 });
    body += chip(760, 420, 'resources — keep walking', { icon: 'target', iconVar: '--green', w: 280, delay: 1.2 });
    body += caption(VW / 2, 180, 'Resources form the walkable web; literals hang off as leaves that terminate a path.', { delay: 1.3 });
    return assemble({ slug: 'rdf-triples', aria: 'Resources walkable, literals as leaves', body, note: snap.note });
  }

  /* ── reify: a statement turned into a node described by more triples ────── */
  if (view === 'reify') {
    const S = { cx: 200, cy: 300 }, ST = { cx: 540, cy: 300 }, O = { cx: 860, cy: 300 };
    const P = { cx: 540, cy: 130 }, SINCE = { cx: 540, cy: 470 };
    body += edge({ ...ST, r: 36 }, { ...S, r: 50 }, { label: ':subject', tone: 'slate', delay: 0.7 }).svg;
    body += edge({ ...ST, r: 36 }, { ...O, r: 50 }, { label: ':object', tone: 'slate', delay: 0.85 }).svg;
    body += edge({ ...ST, r: 36 }, { ...P, r: 55 }, { label: ':predicate', tone: 'slate', delay: 1.0 }).svg;
    body += edge({ ...ST, r: 36 }, { ...SINCE, r: 40 }, { label: ':since', tone: 'amber', delay: 1.15 }).svg;
    body += termBox(S.cx, S.cy, ':Ada', { tone: 'accent', delay: 0.2 }).svg;
    body += termBox(O.cx, O.cy, ':Lin', { tone: 'accent', delay: 0.3 }).svg;
    body += termBox(P.cx, P.cy, ':knows', { tone: 'violet', delay: 0.5 }).svg;
    body += termBox(SINCE.cx, SINCE.cy, '2021', { tone: 'amber', literal: true, delay: 0.6 }).svg;
    body += node(ST.cx, ST.cy, { label: 'Stmt', name: ':s1', tone: 'rose', r: 36, delay: 0.4, icon: 'scroll', hot: true }).svg;
    body += caption(VW / 2, 555, 'No edge properties: the :knows statement is reified into node :s1, then described with more triples — here :since 2021.', { delay: 1.4 });
    return assemble({ slug: 'rdf-triples', aria: 'A reified RDF statement', body, note: snap.note });
  }

  /* ── recap: SPARQL pattern match over the store ────────────────────────── */
  const A = { cx: 220, cy: 300 }, L = { cx: 540, cy: 230 }, G = { cx: 840, cy: 300 }, AGE = { cx: 300, cy: 470 };
  body += edge({ ...A, r: 55 }, { ...L, r: 50 }, { label: ':knows', tone: 'accent', delay: 0.5, hot: true }).svg;
  body += edge({ ...L, r: 50 }, { ...G, r: 55 }, { label: ':enrolledIn', tone: 'violet', delay: 0.65, hot: true }).svg;
  body += edge({ ...A, r: 55 }, { ...AGE, r: 40 }, { label: ':age', tone: 'amber', delay: 0.8 }).svg;
  body += traversal([{ cx: A.cx, cy: A.cy }, { cx: L.cx, cy: L.cy }, { cx: G.cx, cy: G.cy }], { delay: 1.1, label: ':Ada :knows ?f . ?f :enrolledIn ?c' }).svg;
  body += termBox(A.cx, A.cy, ':Ada', { tone: 'accent', delay: 0.15 }).svg;
  body += termBox(L.cx, L.cy, '?f = :Lin', { tone: 'green', delay: 0.25 }).svg;
  body += termBox(G.cx, G.cy, '?c = :G101', { tone: 'green', delay: 0.35 }).svg;
  body += termBox(AGE.cx, AGE.cy, '35', { tone: 'amber', literal: true, delay: 0.45 }).svg;
  body += caption(VW / 2, 555, 'SPARQL matches a triple pattern with variable slots against the store; chaining patterns walks the graph and binds ?f, ?c.', { delay: 1.5 });
  return assemble({ slug: 'rdf-triples', aria: 'A SPARQL pattern matched against the triple store', body, note: snap.note });
}
