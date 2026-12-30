/* data-vault-scene.js — "Data Vault" on the evolution canvas (engine/time2d.js).
   Hubs (business keys, accent), links (relationships, violet) and satellites
   (time-stamped context, green) laid out as a small insert-only warehouse-core
   network, connected by connectors. Hubs center, satellites orbit.

   Views: 'problem', 'hub', 'link', 'satellite', 'model', 'recap'. Unknown → recap. */

import { box, connector, chip, tag, band, caption, assemble, VW, VH } from '../engine/time2d.js';

export function renderDataVaultScene(snap, opts = {}) {
  const view = snap.view || 'recap';
  let body = '';

  /* ── problem: a monolithic dimension ───────────────────────────────────────── */
  if (view === 'problem') {
    body += box(386, 140, {
      title: 'dim_customer', sub: 'monolith · updated in place', icon: 'database', tone: 'rose', w: 268, delay: 0.3,
      rows: [
        { k: 'customer_id', v: 'key' },
        { k: 'name', v: 'text' },
        { k: 'address', v: 'text' },
        { k: 'tier', v: 'text', state: 'rename' },
        { k: 'product_ref', v: 'fk' },
        { k: 'source', v: 'text' },
      ],
    }).svg;
    body += chip(200, 220, 'identity + description + relationship, fused', { icon: 'alert', iconVar: '--amber', w: 380, delay: 1.0 });
    body += chip(820, 220, 'alter to evolve', { icon: 'bolt', iconVar: '--red', w: 190, delay: 1.2 });
    body += chip(820, 300, 'overwrites → no audit', { icon: 'trash', iconVar: '--red', w: 230, delay: 1.4 });
    body += caption(VW / 2, 540, 'One wide table fuses the business key, descriptive fields and relationships, updated in place — brittle to evolve and hard to audit as sources multiply.', { delay: 1.7 });
    return assemble({ slug: 'data-vault', aria: 'A monolithic dimension that is hard to evolve and audit', body, note: snap.note });
  }

  /* ── hub: a business key, nothing else ─────────────────────────────────────── */
  if (view === 'hub') {
    body += box(386, 170, {
      title: 'Hub_Customer', sub: 'business key only', icon: 'target', tone: 'accent', w: 268, delay: 0.4, hot: true,
      badge: 'HUB', badgeTone: 'accent',
      rows: [
        { k: 'customer_id', v: 'biz key' },
        { k: 'cust_hk', v: 'hash key' },
        { k: 'load_date', v: 'ts' },
        { k: 'record_source', v: 'src' },
      ],
    }).svg;
    body += chip(VW / 2, 120, 'strip away description and relationships', { icon: 'key', iconVar: '--accent', w: 360, delay: 0.3 });
    body += tag(220, 250, 'stable identity', { tone: 'accent', w: 140, delay: 1.2 });
    body += tag(820, 250, 'never changes shape', { tone: 'green', w: 180, delay: 1.4 });
    body += caption(VW / 2, 540, 'A hub holds nothing but the business key and its identity plumbing — a stable anchor every other node attaches to. One hub per core business concept.', { delay: 1.7 });
    return assemble({ slug: 'data-vault', aria: 'A hub isolating a business key', body, note: snap.note });
  }

  /* ── link: two hubs joined by a link node ──────────────────────────────────── */
  if (view === 'link') {
    const h1 = box(80, 230, { title: 'Hub_Customer', sub: 'business key', icon: 'target', tone: 'accent', w: 230, delay: 0.4, badge: 'HUB', badgeTone: 'accent', rows: [{ k: 'cust_hk', v: 'key' }] });
    const h2 = box(730, 230, { title: 'Hub_Order', sub: 'business key', icon: 'target', tone: 'accent', w: 230, delay: 0.6, badge: 'HUB', badgeTone: 'accent', rows: [{ k: 'ord_hk', v: 'key' }] });
    const lk = box(400, 240, { title: 'Link_Cust_Order', sub: 'relationship', icon: 'merge', tone: 'violet', w: 240, delay: 1.0, badge: 'LINK', badgeTone: 'violet', rows: [{ k: 'cust_hk', v: 'fk' }, { k: 'ord_hk', v: 'fk' }] });
    body += h1.svg + h2.svg + lk.svg;
    body += connector({ x: 310, y: 280 }, { x: 400, y: 285 }, { tone: 'violet', delay: 1.4 }).svg;
    body += connector({ x: 640, y: 285 }, { x: 730, y: 280 }, { tone: 'violet', delay: 1.5 }).svg;
    body += chip(VW / 2, 120, 'a relationship is its own insert-only node', { icon: 'merge', iconVar: '--violet', w: 380, delay: 0.3 });
    body += caption(VW / 2, 540, 'Link_Cust_Order joins Hub_Customer and Hub_Order, holding only their hash keys plus load metadata. New associations are new link rows; an ended one is closed in an effectivity satellite.', { delay: 1.8 });
    return assemble({ slug: 'data-vault', aria: 'A link node joining two hubs', body, note: snap.note });
  }

  /* ── satellite: descriptive context hanging off a hub ──────────────────────── */
  if (view === 'satellite') {
    const hub = box(410, 240, { title: 'Hub_Customer', sub: 'business key', icon: 'target', tone: 'accent', w: 220, delay: 0.4, badge: 'HUB', badgeTone: 'accent', rows: [{ k: 'cust_hk', v: 'key' }] });
    body += hub.svg;
    const s1 = box(90, 130, { title: 'Sat_Cust_Details', sub: 'descriptive · insert-only', icon: 'layers', tone: 'green', w: 250, delay: 0.9, badge: 'SAT', badgeTone: 'green', rows: [{ k: 'name', v: 'text' }, { k: 'tier', v: 'text' }, { k: 'load_date', v: 'ts' }] });
    const s2 = box(700, 320, { title: 'Sat_Cust_Address', sub: 'versioned context', icon: 'layers', tone: 'green', w: 250, delay: 1.1, badge: 'SAT', badgeTone: 'green', rows: [{ k: 'address', v: 'text' }, { k: 'load_date', v: 'ts' }] });
    body += s1.svg + s2.svg;
    body += connector({ x: 340, y: 210 }, { x: 510, y: 265 }, { tone: 'green', delay: 1.5 }).svg;
    body += connector({ x: 630, y: 290 }, { x: 700, y: 360 }, { tone: 'green', delay: 1.6 }).svg;
    body += chip(VW / 2, 120, 'description lives in load-stamped satellites', { icon: 'clock', iconVar: '--green', w: 380, delay: 0.3 });
    body += caption(VW / 2, 540, 'Satellites hang off the hub holding descriptive attributes plus a load_date. Every change is a new row, so each satellite is a time-stamped version history.', { delay: 1.9 });
    return assemble({ slug: 'data-vault', aria: 'Satellites of descriptive context hanging off a hub', body, note: snap.note });
  }

  /* ── model: the assembled mini-vault network ───────────────────────────────── */
  if (view === 'model') {
    const h1 = box(360, 150, { title: 'Hub_Customer', sub: 'key', icon: 'target', tone: 'accent', w: 200, delay: 0.4, badge: 'HUB', badgeTone: 'accent', rows: [{ k: 'cust_hk', v: 'key' }] });
    const h2 = box(360, 340, { title: 'Hub_Order', sub: 'key', icon: 'target', tone: 'accent', w: 200, delay: 0.6, badge: 'HUB', badgeTone: 'accent', rows: [{ k: 'ord_hk', v: 'key' }] });
    const lk = box(630, 250, { title: 'Link_Cust_Order', sub: 'relationship', icon: 'merge', tone: 'violet', w: 240, delay: 1.0, badge: 'LINK', badgeTone: 'violet', rows: [{ k: 'cust_hk', v: 'fk' }, { k: 'ord_hk', v: 'fk' }] });
    const s1 = box(70, 150, { title: 'Sat_Cust', sub: 'context', icon: 'layers', tone: 'green', w: 190, delay: 1.3, badge: 'SAT', badgeTone: 'green', rows: [{ k: 'tier', v: 'text' }, { k: 'load_date', v: 'ts' }] });
    const s2 = box(70, 340, { title: 'Sat_Order', sub: 'context', icon: 'layers', tone: 'green', w: 190, delay: 1.5, badge: 'SAT', badgeTone: 'green', rows: [{ k: 'status', v: 'text' }, { k: 'load_date', v: 'ts' }] });
    body += h1.svg + h2.svg + lk.svg + s1.svg + s2.svg;
    body += connector({ x: 260, y: 200 }, { x: 360, y: 200 }, { tone: 'green', delay: 1.8 }).svg;
    body += connector({ x: 260, y: 390 }, { x: 360, y: 390 }, { tone: 'green', delay: 1.9 }).svg;
    body += connector({ x: 560, y: 200 }, { x: 630, y: 285 }, { tone: 'violet', delay: 2.0 }).svg;
    body += connector({ x: 560, y: 390 }, { x: 630, y: 320 }, { tone: 'violet', delay: 2.1 }).svg;
    body += chip(VW / 2, 110, '2 hubs + 1 link + 2 satellites = raw vault', { icon: 'database', iconVar: '--accent', w: 400, delay: 0.3 });
    body += caption(VW / 2, 540, 'The raw vault: hubs as identity anchors, a link for the relationship, satellites orbiting with versioned context — insert-only and auditable by construction.', { delay: 2.3 });
    return assemble({ slug: 'data-vault', aria: 'A small assembled data vault of hubs, links and satellites', body, note: snap.note });
  }

  /* ── recap ─────────────────────────────────────────────────────────────────── */
  const h1 = box(400, 150, { title: 'Hub_Customer', sub: 'key', icon: 'target', tone: 'accent', w: 200, delay: 0.5, badge: 'HUB', badgeTone: 'accent', rows: [{ k: 'cust_hk', v: 'key' }] });
  const h2 = box(400, 340, { title: 'Hub_Order', sub: 'key', icon: 'target', tone: 'accent', w: 200, delay: 0.7, badge: 'HUB', badgeTone: 'accent', rows: [{ k: 'ord_hk', v: 'key' }] });
  const lk = box(670, 250, { title: 'Link_Cust_Order', sub: 'relationship', icon: 'merge', tone: 'violet', w: 240, delay: 1.0, badge: 'LINK', badgeTone: 'violet', rows: [{ k: 'keys', v: 'fk×2' }] });
  const s1 = box(110, 240, { title: 'Sat (context)', sub: 'load-stamped', icon: 'layers', tone: 'green', w: 200, delay: 1.3, badge: 'SAT', badgeTone: 'green', rows: [{ k: 'load_date', v: 'ts' }] });
  body += h1.svg + h2.svg + lk.svg + s1.svg;
  body += connector({ x: 310, y: 290 }, { x: 400, y: 200 }, { tone: 'green', delay: 1.6 }).svg;
  body += connector({ x: 310, y: 290 }, { x: 400, y: 390 }, { tone: 'green', delay: 1.7 }).svg;
  body += connector({ x: 600, y: 200 }, { x: 670, y: 285 }, { tone: 'violet', delay: 1.8 }).svg;
  body += connector({ x: 600, y: 390 }, { x: 670, y: 320 }, { tone: 'violet', delay: 1.9 }).svg;
  body += chip(VW / 2, 110, 'hubs · links · satellites — insert-only, add never alter', { icon: 'check', iconVar: '--accent', w: 440, delay: 0.3 });
  body += caption(VW / 2, 540, 'Keys in hubs, relationships in links, context in satellites — all insert-only and load-stamped. The model grows by adding nodes, never altering them.', { delay: 2.1 });
  return assemble({ slug: 'data-vault', aria: 'Recap of the Data Vault model', body, note: snap.note });
}
