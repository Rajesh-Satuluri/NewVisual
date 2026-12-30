/* ontologies-scene.js — "Ontologies & Taxonomies" on the graph canvas
   (engine/graph2d.js). A class hierarchy (Vehicle → Car → Sports Car) linked by
   :is_a edges, instances hanging off via :type, typed relationships across (:has_part,
   :drives), and an inference traversal that derives a dashed is-a edge.

   Views: 'taxonomy', 'classes-instances', 'inherit', 'relationships',
   'inference', 'recap'. Unknown → recap. Edges before nodes. */

import { node, edge, traversal, propBox, chip, caption, assemble, VW } from '../engine/graph2d.js';

/* the class hierarchy — a vertical is-a chain */
const VEH = { x: 330, y: 150 };
const CAR = { x: 330, y: 300 };
const SPORT = { x: 330, y: 450 };
/* instances hang off to the right of their class */
const MYCAR = { x: 620, y: 300 };
const BOLT = { x: 620, y: 450 };
/* extra classes for the relationships view */
const ENGINE = { x: 640, y: 150 };
const DRIVER = { x: 640, y: 300 };

export function renderOntologiesScene(snap, opts = {}) {
  const view = snap.view || 'recap';
  let body = '';

  /* ── relationships: typed edges with domain/range beyond is-a ──────────── */
  if (view === 'relationships') {
    body += edge({ ...CAR, r: 40 }, { ...VEH, r: 40 }, { label: ':is_a', tone: 'slate', delay: 0.4 }).svg;
    body += edge({ ...CAR, r: 40 }, { ...ENGINE, r: 36 }, { label: ':has_part', tone: 'violet', delay: 0.6, curve: -36 }).svg;
    body += edge({ ...DRIVER, r: 36 }, { ...CAR, r: 40 }, { label: ':drives', tone: 'amber', delay: 0.75 }).svg;
    body += node(VEH.x, VEH.y, { label: 'Vehicle', tone: 'accent', r: 40, delay: 0.15, icon: 'layers' }).svg;
    body += node(CAR.x, CAR.y, { label: 'Car', tone: 'accent', r: 40, delay: 0.25, icon: 'folder' }).svg;
    body += node(ENGINE.x, ENGINE.y, { label: 'Engine', tone: 'violet', r: 36, delay: 0.4, icon: 'grid' }).svg;
    body += node(DRIVER.x, DRIVER.y, { label: 'Driver', tone: 'amber', r: 36, delay: 0.5, icon: 'app' }).svg;
    body += propBox(60, 420, { title: 'relationship :has_part', tone: 'violet', w: 230, delay: 1.0, rows: [{ k: 'domain', v: 'Car' }, { k: 'range', v: 'Engine' }, { k: 'rule', v: 'transitive' }] }).svg;
    body += caption(VW / 2, 555, 'An ontology models typed relationships — each with a domain and a range — plus rules like disjointness and cardinality.', { delay: 1.3 });
    return assemble({ slug: 'ontologies', aria: 'Typed relationships with domain and range', body, note: snap.note });
  }

  /* ── the is-a hierarchy (taxonomy / instances / inherit / inference / recap) */
  const infer = view === 'inference';
  // is-a tree edges (under nodes)
  body += edge({ ...CAR, r: 40 }, { ...VEH, r: 40 }, { label: ':is_a', tone: 'slate', delay: 0.45, hot: infer }).svg;
  body += edge({ ...SPORT, r: 36 }, { ...CAR, r: 40 }, { label: ':is_a', tone: 'slate', delay: 0.55 }).svg;

  const showInstances = view !== 'taxonomy';
  if (showInstances) {
    body += edge({ ...MYCAR, r: 32 }, { ...CAR, r: 40 }, { label: ':type', tone: 'green', delay: 0.7, hot: infer }).svg;
    body += edge({ ...BOLT, r: 32 }, { ...SPORT, r: 36 }, { label: ':type', tone: 'green', delay: 0.8 }).svg;
  }

  // inferred (derived) dashed edge: myCar :type Vehicle
  if (infer) {
    body += edge({ ...MYCAR, r: 32 }, { ...VEH, r: 40 }, { label: ':type (inferred)', tone: 'accent', delay: 1.4, curve: 90, dashed: true, hot: true }).svg;
    body += traversal([{ cx: MYCAR.x, cy: MYCAR.y }, { cx: CAR.x, cy: CAR.y }, { cx: VEH.x, cy: VEH.y }], { delay: 1.0, label: 'membership climbs is-a' }).svg;
  }

  // CLASS nodes on top
  body += node(VEH.x, VEH.y, { label: 'Vehicle', tone: 'accent', r: 40, delay: 0.15, icon: 'layers', hot: infer }).svg;
  body += node(CAR.x, CAR.y, { label: 'Car', tone: 'accent', r: 40, delay: 0.25, icon: 'folder', hot: infer }).svg;
  body += node(SPORT.x, SPORT.y, { label: 'Sports Car', tone: 'accent', r: 36, delay: 0.35, icon: 'folder' }).svg;
  if (showInstances) {
    body += node(MYCAR.x, MYCAR.y, { label: 'myCar', sub: 'instance', tone: 'green', r: 32, delay: 0.5, icon: 'app', hot: infer }).svg;
    body += node(BOLT.x, BOLT.y, { label: 'bolt', sub: 'instance', tone: 'green', r: 32, delay: 0.6, icon: 'app' }).svg;
  }

  if (view === 'taxonomy') {
    body += chip(VW / 2, 90, 'every edge means "is a kind of"', { icon: 'layers', iconVar: '--accent', w: 300, delay: 1.0 });
    body += caption(VW / 2, 555, 'A taxonomy is a tree of classes connected by one relationship: is-a. Specific classes point up to general ones.', { delay: 1.2 });
  } else if (view === 'inherit') {
    body += propBox(70, 110, { title: ':Vehicle (declared)', tone: 'accent', w: 200, delay: 1.0, rows: [{ k: 'wheels', v: '4' }, { k: 'maxSpeed', v: 'int' }] }).svg;
    body += propBox(760, 300, { title: 'myCar (inherited)', tone: 'green', w: 210, delay: 1.25, rows: [{ k: 'wheels', v: '4' }, { k: 'maxSpeed', v: '210' }] }).svg;
    body += caption(VW / 2, 555, 'wheels and maxSpeed, declared on Vehicle, are inherited by Car, Sports Car and the instance myCar — stated once.', { delay: 1.5 });
  } else if (view === 'inference') {
    body += caption(VW / 2, 555, 'myCar :type Car and Car :is_a Vehicle, so the reasoner derives the dashed edge myCar :type Vehicle — computed, not stored.', { delay: 1.7 });
  } else if (view === 'recap') {
    body += chip(VW / 2, 90, 'classes + properties + relationships + rules → inference', { icon: 'target', iconVar: '--accent', w: 430, delay: 1.1 });
    body += caption(VW / 2, 555, 'A taxonomy is the is-a spine; an ontology adds properties, typed relationships and rules — and a reasoner fills in the rest.', { delay: 1.3 });
  } else {
    body += caption(VW / 2, 555, 'Classes form the is-a hierarchy; instances (myCar, bolt) belong to a class via a separate instance-of edge, :type.', { delay: 1.2 });
  }
  return assemble({ slug: 'ontologies', aria: 'A class hierarchy with instances and inferred edges', body, note: snap.note });
}
