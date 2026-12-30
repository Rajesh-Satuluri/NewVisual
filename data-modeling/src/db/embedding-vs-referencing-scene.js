/* embedding-vs-referencing-scene.js — "Embedding vs Referencing" on the NoSQL
   canvas (engine/nosql2d.js). The hero is a docCard with embedded violet sub-doc
   rows contrasted against a docCard with a ref line + an arrow to a second docCard.

   Input: a view-snapshot { view, note }.
   Views: 'choice', 'embed', 'reference', 'rule', 'bounded', 'anomaly', 'hybrid', 'recap'.
   Unknown → recap. */

import { docCard, kvStore, band, arrow, chip, tag, caption, assemble, VW } from '../engine/nosql2d.js';

/* give the n-th `<g class="CLS">` group in an svg string a data-key, so lesson
   beats can address one line / row as '#key' */
function keyed(svg, cls, keys) {
  let i = 0;
  return svg.replace(new RegExp(`<g class="${cls}"[^>]*>`, 'g'), m => { const k = keys[i++]; return k ? m.replace(/>$/, ` data-key="${k}">`) : m; });
}

export function renderEmbeddingVsReferencingScene(snap, opts = {}) {
  const view = snap.view || 'recap';
  let body = '';

  /* ── setup: the choice — one order, two ways to model its relationships ─── */
  if (view === 'choice') {
    const card = docCard(370, 150, { name: 'order', icon: 'file', tone: 'accent', w: 300, lines: [
      { k: '_id', v: '"o#1001"' },
      { k: 'total', v: '$80' },
      { k: 'customer', v: '… embed or ref?', hot: true },
      { k: 'items', v: '… embed or ref?', hot: true },
    ] });
    body += card.svg;
    body += chip(card.cx - 120, card.top - 30, 'embed?', { icon: 'layers', iconVar: '--violet', w: 120, delay: 0.9 });
    body += chip(card.cx + 120, card.top - 30, 'reference?', { icon: 'key', iconVar: '--accent', w: 136, delay: 1.0 });
    body += caption(VW / 2, card.bottom + 44, 'Every relationship forces one choice: nest the related entity inside the document, or store its id and fetch it separately.', { delay: 1.2 });
    return assemble({ slug: 'embedding-vs-referencing', aria: 'An order document facing the embed-or-reference choice', body, note: snap.note });
  }

  /* ── technique: embed — everything nested, one read, duplication ────────── */
  if (view === 'embed') {
    const card = docCard(370, 120, { name: 'order', icon: 'file', tone: 'violet', w: 320, lines: [
      { k: '_id', v: '"o#1001"' },
      { k: 'customer', v: '{', depth: 0, embed: true },
      { k: 'name', v: '"Ada"', depth: 1, embed: true },
      { v: '}', depth: 0, embed: true },
      { k: 'items', v: '[', depth: 0, embed: true },
      { k: '0', v: '{ product:"Widget", price:$40 }', depth: 1, embed: true },
      { k: '1', v: '{ product:"Gizmo", price:$40 }', depth: 1, embed: true },
      { v: ']', depth: 0, embed: true },
    ] });
    body += card.svg;
    body += tag(card.cx, card.top - 24, 'embedded', { tone: 'violet', delay: 1.4 });
    body += chip(card.right + 120, card.lineY(1), 'one read', { icon: 'bolt', iconVar: '--green', w: 140, delay: 1.5 });
    body += chip(card.right + 120, card.lineY(5), 'product duplicated', { icon: 'alert', iconVar: '--amber', w: 198, delay: 1.7 });
    body += caption(VW / 2, card.bottom + 40, 'Customer and items nested inside — one read returns the whole order, but the shared product is copied into every order.', { delay: 1.9 });
    return assemble({ slug: 'embedding-vs-referencing', aria: 'An order with embedded customer and items', body, note: snap.note });
  }

  /* ── technique: reference — a pointer + an arrow to a separate doc ──────── */
  if (view === 'reference') {
    const order = docCard(90, 180, { name: 'order', icon: 'file', tone: 'accent', w: 300, lines: [
      { k: '_id', v: '"o#1001"' },
      { k: 'total', v: '$80' },
      { k: 'customer_id', v: '"u#42"', ref: true },
    ] });
    const user = docCard(620, 180, { name: 'user', icon: 'file', tone: 'green', w: 300, lines: [
      { k: '_id', v: '"u#42"' },
      { k: 'name', v: '"Ada Lovelace"' },
      { k: 'tier', v: '"gold"' },
    ] });
    body += order.svg + user.svg;
    body += arrow(order.refAnchor(2), { x: user.left, y: user.lineY(0), side: 'left' }, { label: '2nd read', delay: 1.3 }).svg;
    body += tag(order.cx, order.top - 24, 'reference', { tone: 'accent', delay: 1.5 });
    body += chip(user.cx, user.top - 24, 'one copy', { icon: 'check', iconVar: '--green', w: 140, delay: 1.6 });
    body += caption(VW / 2, Math.max(order.bottom, user.bottom) + 40, 'The order stores only customer_id; the user lives once in its own collection — no duplication, but a second read resolves it.', { delay: 1.8 });
    return assemble({ slug: 'embedding-vs-referencing', aria: 'An order referencing a separate user document by id', body, note: snap.note });
  }

  /* ── technique: the decision rule — two columns ─────────────────────────── */
  if (view === 'rule') {
    body += band(80, 150, 400, 300, 'EMBED', { sub: 'owned · bounded · read together', delay: 0.3 });
    body += band(560, 150, 400, 300, 'REFERENCE', { sub: 'shared · unbounded · large', delay: 0.5 });
    const embedCard = docCard(110, 230, { name: 'order', icon: 'file', tone: 'violet', w: 240, delay: 0.8, lines: [
      { k: 'items', v: '[', embed: true },
      { k: '…', v: 'owned line items', depth: 1, embed: true },
      { v: ']', embed: true },
    ] });
    const refCard = docCard(590, 230, { name: 'order', icon: 'file', tone: 'accent', w: 240, delay: 1.0, lines: [
      { k: 'product_id', v: '"p#A1"', ref: true },
      { k: 'author_id', v: '"u#9"', ref: true },
      { k: 'log_id', v: '"→ unbounded"', ref: true },
    ] });
    body += embedCard.svg + refCard.svg;
    body += caption(VW / 2, 490, 'Three questions settle it: ownership, boundedness, access. Embed owned+bounded+read-together; reference shared, unbounded, or large.', { delay: 1.4 });
    return assemble({ slug: 'embedding-vs-referencing', aria: 'The embed-versus-reference decision rule in two columns', body, note: snap.note });
  }

  /* ── bounded: an unbounded array vs the 16 MB limit + three patterns ────── */
  if (view === 'bounded') {
    const post = docCard(50, 110, { name: 'post', icon: 'file', tone: 'rose', w: 380, delay: 0.2, lines: [
      { k: '_id', v: '"p#9"' },
      { k: 'title', v: '"Launch day"' },
      { k: 'comments', v: '[', embed: true },
      { k: '0', v: '{ user:"u#7", text:… }', depth: 1, embed: true },
      { k: '1', v: '{ user:"u#8", text:… }', depth: 1, embed: true },
      { v: '… 480,000 more, growing', depth: 1, hot: true },
      { v: ']', embed: true },
    ] });
    body += keyed(post.svg, 'ns-unfold', ['p-id', 'p-title', 'p-arr', 'p-c0', 'p-c1', 'p-more', 'p-end']);
    body += chip(240, 382, '16 MB BSON document limit', { icon: 'alert', iconVar: '--red', w: 250, delay: 1.0 });
    const PAT = [
      ['bucket · fixed-size docs', 'accent', [{ k: 'p#9 · bucket 7', v: 'count: 100 · comments[100]' }, { k: 'p#9 · bucket 8', v: 'count: 37 ← $push here', hot: true }]],
      ['subset · embed the hot few', 'violet', [{ k: 'product p#A1', v: 'recent_reviews: [last 10]', hot: true }, { k: 'reviews collection', v: 'all 52,000 reviews' }]],
      ['outlier · flag the rare giant', 'green', [{ k: 'user u#7', v: 'followers: [≤ 1,000]' }, { k: 'user u#1 · celebrity', v: 'has_overflow: true', hot: true }]],
    ];
    PAT.forEach(([title, tone, rows], i) => {
      const kv = kvStore(500, 100 + i * 130, { title, icon: 'layers', tone, w: 490, keyW: 200, delay: 0.5 + i * 0.2, rows });
      body += keyed(kv.svg, 'ns-drop', [`pt${i}-a`, `pt${i}-b`]);
    });
    body += caption(VW / 2, 525, 'An array that grows with usage eventually breaks the document. Bucket it, embed a subset, or flag the outliers.', { delay: 1.6 });
    return assemble({ slug: 'embedding-vs-referencing', aria: 'An unbounded embedded array against the 16 MB limit, and the bucket, subset and outlier patterns', body, note: snap.note });
  }

  /* ── anomaly: embedded live copies go stale ─────────────────────────────── */
  if (view === 'anomaly') {
    const user = docCard(50, 160, { name: 'user', icon: 'file', tone: 'green', w: 320, delay: 0.2, lines: [
      { k: '_id', v: '"u#42"' },
      { k: 'name', v: '"Ada"' },
      { k: 'email', v: '"ada@new.io"', hot: true },
    ] });
    body += keyed(user.svg, 'ns-unfold', ['u-id', 'u-name', 'u-email']);
    const orders = ['o#1001', 'o#1002', 'o#1003'].map((id, i) => docCard(560, 96 + i * 128, { name: `order ${id}`, icon: 'file', tone: 'rose', w: 420, delay: 0.5 + i * 0.15, lines: [
      { k: 'customer', v: '{ _id:"u#42", name:"Ada",', embed: true },
      { v: '  email:"ada@old.io" }  // copy', depth: 1, embed: true },
    ] }));
    orders.forEach((o, i) => { body += keyed(o.svg, 'ns-unfold', [`o${i}-c`, `o${i}-e`]); });
    body += arrow({ x: user.right, y: user.lineY(2), side: 'right' }, { x: orders[1].left, y: orders[1].lineY(1), side: 'left' }, { label: 'copies?', delay: 1.1, ghost: true }).svg;
    body += chip(210, 342, 'updateMany: N docs, not one atomic write', { icon: 'alert', iconVar: '--amber', w: 340, delay: 1.3 });
    body += chip(210, 392, 'fix: extended reference', { icon: 'merge', iconVar: '--green', w: 230, delay: 1.5 });
    body += caption(VW / 2, 520, 'Embedding a live field copies it into every parent; change it once and every copy is stale until you rewrite them all.', { delay: 1.7 });
    return assemble({ slug: 'embedding-vs-referencing', aria: 'A user email embedded in many orders going stale after it changes', body, note: snap.note });
  }

  /* ── hybrid / recap: embed a stable summary + reference the full doc ────── */
  const order = docCard(90, 150, { name: 'order', icon: 'file', tone: 'accent', w: 320, lines: [
    { k: '_id', v: '"o#1001"' },
    { k: 'items', v: '[', depth: 0, embed: true },
    { k: '0', v: '{ name:"Widget", price:$40 }', depth: 1, embed: true },
    { v: ']  // owned, embedded', depth: 0, embed: true },
    { k: 'product_summary', v: '{ name, price }', embed: true },
    { k: 'product_id', v: '"p#A1"', ref: true },
  ] });
  const product = docCard(650, 170, { name: 'product', icon: 'file', tone: 'green', w: 300, lines: [
    { k: '_id', v: '"p#A1"' },
    { k: 'name', v: '"Widget"' },
    { k: 'stock', v: '240' },
    { k: 'reviews', v: '[ … ]' },
  ] });
  body += order.svg + product.svg;
  body += arrow(order.refAnchor(5), { x: product.left, y: product.lineY(0), side: 'left' }, { label: 'full doc', delay: 1.4 }).svg;
  body += tag(order.cx, order.top - 24, 'hybrid', { tone: 'violet', delay: 1.5 });
  const msg = view === 'recap' ? 'owned embedded · shared referenced' : 'summary embedded + full referenced';
  body += chip(VW / 2, Math.max(order.bottom, product.bottom) + 28, msg, { icon: 'merge', iconVar: '--green', w: 330, delay: 1.6 });
  body += caption(VW / 2, Math.max(order.bottom, product.bottom) + 68, 'A stable summary embedded for the one-read path, plus a reference to the full product for live stock and reviews.', { delay: 1.8 });
  return assemble({ slug: 'embedding-vs-referencing', aria: 'A hybrid order embedding a summary and referencing the full product', body, note: snap.note });
}
