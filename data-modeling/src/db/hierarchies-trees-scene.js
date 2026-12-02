/* hierarchies-trees-scene.js — "Modeling Hierarchies & Trees" on the graph canvas
   (engine/graph2d.js). A three-level org tree (root y≈150, children y≈290,
   grandchildren y≈410) with parent→child edges; the relational workarounds
   (adjacency list + recursive CTE, closure table) as property cards; the
   graph-native subtree traversal; and a DAG with two parents.

   Views: 'tree', 'adjacency', 'closure', 'graph-native', 'dag', 'recap'. Unknown → recap.
   Edges & traversal are emitted BEFORE nodes so nodes sit on top. */

import { node, edge, traversal, propBox, chip, band, caption, assemble, VW, VH } from '../engine/graph2d.js';

/* tree rows: root → children → grandchildren */
const ROOT = { x: 520, y: 150, r: 34 };
const C = [{ x: 255, y: 290, r: 30 }, { x: 520, y: 290, r: 30 }, { x: 785, y: 290, r: 30 }];
const G = [{ x: 170, y: 410, r: 26 }, { x: 345, y: 410, r: 26 }, { x: 720, y: 410, r: 26 }];

/* edges parent→child (hotSet = array of child-node refs to highlight) */
function treeEdges(hotNodes = []) {
  const isHot = (n) => hotNodes.indexOf(n) !== -1;
  let b = '';
  b += edge(ROOT, C[0], { label: ':PARENT_OF', tone: 'accent', delay: 0.45, hot: isHot(C[0]) }).svg;
  b += edge(ROOT, C[1], { label: ':PARENT_OF', tone: 'accent', delay: 0.55, hot: isHot(C[1]) }).svg;
  b += edge(ROOT, C[2], { label: ':PARENT_OF', tone: 'accent', delay: 0.65, hot: isHot(C[2]) }).svg;
  b += edge(C[0], G[0], { label: ':PARENT_OF', tone: 'violet', delay: 0.8, hot: isHot(G[0]) }).svg;
  b += edge(C[0], G[1], { label: ':PARENT_OF', tone: 'violet', delay: 0.9, hot: isHot(G[1]) }).svg;
  b += edge(C[2], G[2], { label: ':PARENT_OF', tone: 'violet', delay: 1.0, hot: isHot(G[2]) }).svg;
  return b;
}
function treeNodes(hotNodes = []) {
  const isHot = (n) => hotNodes.indexOf(n) !== -1;
  let b = '';
  b += node(ROOT.x, ROOT.y, { label: 'Role', name: 'CEO', tone: 'accent', r: 34, delay: 0.15, icon: 'app', hot: isHot(ROOT) }).svg;
  const cn = [['VP Eng', 'app'], ['VP Sales', 'app'], ['VP Ops', 'app']];
  C.forEach((c, i) => b += node(c.x, c.y, { label: 'Role', name: cn[i][0], tone: 'accent', r: 30, delay: 0.3 + i * 0.08, icon: 'app', hot: isHot(c) }).svg);
  const gn = ['Mgr A', 'Mgr B', 'Mgr C'];
  G.forEach((g, i) => b += node(g.x, g.y, { label: 'Role', name: gn[i], tone: 'violet', r: 26, delay: 0.55 + i * 0.08, icon: 'app', hot: isHot(g) }).svg);
  return b;
}

export function renderHierarchiesTreesScene(snap, opts = {}) {
  const view = snap.view || 'recap';
  let body = '';

  /* ── adjacency: the tree + parent_id table + recursive-CTE note ─────────── */
  if (view === 'adjacency') {
    body += treeEdges();
    body += treeNodes();
    body += propBox(60, 120, { title: 'node (adjacency list)', tone: 'accent', w: 180, delay: 1.1, rows: [{ k: 'CEO', v: 'parent: ∅' }, { k: 'VP Eng', v: 'parent: CEO' }, { k: 'Mgr A', v: 'parent: VP Eng' }] }).svg;
    body += chip(850, 150, 'WITH RECURSIVE …', { icon: 'listOrdered', iconVar: '--amber', w: 230, delay: 1.3 });
    body += chip(850, 210, 'one table pass per level', { icon: 'alert', iconVar: '--red', w: 240, delay: 1.5 });
    body += caption(VW / 2, 555, 'Adjacency list is trivial to store (one parent_id), but "all descendants" needs a recursive CTE — a pass per level.', { delay: 1.7 });
    return assemble({ slug: 'hierarchies-trees', aria: 'Adjacency list and recursive CTE', body, note: snap.note });
  }

  /* ── closure: the tree + closure table of every ancestor-descendant pair ── */
  if (view === 'closure') {
    body += treeEdges();
    body += treeNodes();
    body += propBox(55, 110, { title: 'closure(ancestor, descendant)', tone: 'green', w: 210, delay: 1.1, rows: [{ k: 'CEO→VP Eng', v: 'depth 1' }, { k: 'CEO→Mgr A', v: 'depth 2' }, { k: 'VP Eng→Mgr A', v: 'depth 1' }, { k: '… every pair', v: 'stored' }] }).svg;
    body += chip(850, 150, 'read: 1 indexed lookup', { icon: 'bolt', iconVar: '--green', w: 250, delay: 1.3 });
    body += chip(850, 215, 'write: cascades up the tree', { icon: 'alert', iconVar: '--amber', w: 270, delay: 1.5 });
    body += caption(VW / 2, 555, 'Closure table stores every ancestor–descendant pair: reads are one lookup, but every insert cascades up the tree.', { delay: 1.7 });
    return assemble({ slug: 'hierarchies-trees', aria: 'A closure table of ancestor-descendant pairs', body, note: snap.note });
  }

  /* ── dag: a node with two parents ──────────────────────────────────────── */
  if (view === 'dag') {
    // two category parents over one shared child
    const P1 = { x: 320, y: 180, r: 34 }, P2 = { x: 720, y: 180, r: 34 };
    const CH = { x: 520, y: 400, r: 32 };
    body += edge(P1, CH, { label: ':PARENT_OF', tone: 'accent', delay: 0.5, hot: true }).svg;
    body += edge(P2, CH, { label: ':PARENT_OF', tone: 'violet', delay: 0.65, hot: true }).svg;
    body += node(P1.x, P1.y, { label: 'Category', name: 'Laptops', tone: 'accent', r: 34, delay: 0.15, icon: 'folder' }).svg;
    body += node(P2.x, P2.y, { label: 'Category', name: 'Gaming', tone: 'violet', r: 34, delay: 0.25, icon: 'folder' }).svg;
    body += node(CH.x, CH.y, { label: 'Category', name: 'Gaming Laptops', sub: 'two parents', tone: 'amber', r: 32, delay: 0.4, icon: 'grid', hot: true }).svg;
    body += chip(VW / 2, 90, 'two parents → a DAG, not a tree', { icon: 'merge', iconVar: '--amber', w: 320, delay: 1.0 });
    body += chip(840, 360, 'parent_id can hold only one', { icon: 'alert', iconVar: '--red', w: 280, delay: 1.3 });
    body += chip(840, 420, 'graph: just add an edge', { icon: 'check', iconVar: '--green', w: 280, delay: 1.5 });
    body += caption(VW / 2, 555, 'Multiple parents make a DAG — a single parent_id cannot model it; a graph adds a second :PARENT_OF edge, nothing else changes.', { delay: 1.7 });
    return assemble({ slug: 'hierarchies-trees', aria: 'A DAG with a node under two parents', body, note: snap.note });
  }

  /* ── tree / graph-native / recap: the tree, optionally walked ──────────── */
  const walk = view === 'graph-native' || view === 'recap';
  const hotNodes = walk ? [ROOT, C[0], G[0], G[1]] : [];
  body += treeEdges(hotNodes);
  if (walk) {
    body += traversal([{ cx: ROOT.x, cy: ROOT.y }, { cx: C[0].x, cy: C[0].y }, { cx: G[0].x, cy: G[0].y }], { delay: 1.1, label: '(ceo)-[:PARENT_OF*]->(d)' }).svg;
  }
  body += treeNodes(hotNodes);

  if (view === 'graph-native') {
    body += chip(VW / 2, 90, 'descendants = traverse down · O(subtree)', { icon: 'layers', iconVar: '--accent', w: 360, delay: 1.3 });
    body += caption(VW / 2, 555, 'A variable-length traversal down the :PARENT_OF edges finds every descendant — no recursion, no closure table, O(subtree).', { delay: 1.6 });
  } else if (view === 'recap') {
    body += chip(VW / 2, 90, 'store edges · walk down & up', { icon: 'layers', iconVar: '--accent', w: 320, delay: 1.3 });
    body += caption(VW / 2, 555, 'Store the hierarchy as :PARENT_OF edges: descendants down, ancestors up, path off the trail — with DAGs for free.', { delay: 1.6 });
  } else {
    body += caption(VW / 2, 555, 'A hierarchy is a tree: one root, parent→child edges fanning down. The hard questions are about subtrees and paths.', { delay: 1.4 });
  }
  return assemble({ slug: 'hierarchies-trees', aria: 'A three-level organisation tree', body, note: snap.note });
}
