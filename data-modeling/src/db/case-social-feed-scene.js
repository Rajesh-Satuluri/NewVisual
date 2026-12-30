/* case-social-feed-scene.js — the "Case: Social Feed & Likes" interview case,
   on the flat schema CANVAS (engine/schema2d.js).

   One consistent story (the same values as the lesson text), Tue 10 Mar 2026, UTC:
     users   101 Ada · 102 Ben · 103 Chen · 104 Dee · 900 Nova (40M followers)
     follows 102→101 · 103→101 · 104→101 · 101→102 · 104→102
     posts   5001 Ada 09:00 · 5002 Ben 14:00 · 5003 Ada 20:00
     likes   5001: Ben 11:00 (sent twice), Chen 15:00, Dee 11 Mar 10:00 (25 h → out)
             5002: Ada 16:00 · 5003: Ben 11 Mar 08:00 (12 h → in)
     viewers 5001: Ben, Chen, Dee · 5002: Ada, Dee · 5003: Ben, Chen
     → DAP 10 Mar = 2 (COUNT(*) = 3) · like-rate 24 h = 0.67 · 0.50 · 0.50
   Change: Chen switches 5001 like → love at 18:00, Ben removes his at 19:00
     → ever reacted in 24 h 2/3 = 0.67 · still reacting at 24 h 1/3 = 0.33

   Views: 'prompt', 'entities', 'oltp', 'feed', 'star', 'dap', 'likerate',
   'celebrity', 'reactions', 'quiz', 'recap'. Unknown views fall through to 'recap'. */

import { tableCard, connector, chip, band, caption, assemble, esc, VW } from '../engine/schema2d.js';

const SLUG = 'case-social-feed';

/* ── small drawing helpers ───────────────────────────────────────────────── */
function cell(x, y, w, h, text, o = {}) {
  const fill = o.tone ? `color-mix(in srgb, var(${o.tone}) ${o.pct || 18}%, var(--surface))` : 'var(--surface)';
  const stroke = o.dashed ? 'var(--line-2, #c4cad2)' : (o.tone ? `color-mix(in srgb, var(${o.tone}) 45%, var(--line))` : 'var(--line)');
  let s = `<g class="sc-pop"${o.key ? ` data-key="${o.key}"` : ''} style="animation-delay:${(o.delay || 0).toFixed(2)}s">`;
  s += `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${o.rx || 8}" fill="${o.dashed ? 'none' : fill}" stroke="${stroke}" stroke-width="1.2"${o.dashed ? ' stroke-dasharray="4 4"' : ''}/>`;
  if (text) {
    const tx = o.left ? x + 14 : x + w / 2;
    s += `<text class="sc-chip__t" x="${tx}" y="${y + h / 2 + 4.5}" text-anchor="${o.left ? 'start' : 'middle'}">${esc(text)}</text>`;
  }
  return s + `</g>`;
}
function label(x, y, text, o = {}) {
  const anchor = o.anchor || 'middle';
  const fill = o.strong ? 'var(--ink, #15202b)' : 'var(--ink-2, #6b7682)';
  const font = o.strong ? '700 13px var(--sans, system-ui)' : '600 12px var(--sans, system-ui)';
  return `<text class="sc-fade"${o.key ? ` data-key="${o.key}"` : ''} x="${x}" y="${y}" text-anchor="${anchor}" style="animation-delay:${(o.delay || 0).toFixed(2)}s;fill:${fill};font:${font}">${esc(text)}</text>`;
}
function arrow(x1, y1, x2, y2, o = {}) {
  const ang = Math.atan2(y2 - y1, x2 - x1), a = 9;
  const h1 = [x2 - a * Math.cos(ang - 0.45), y2 - a * Math.sin(ang - 0.45)].map(n => n.toFixed(1));
  const h2 = [x2 - a * Math.cos(ang + 0.45), y2 - a * Math.sin(ang + 0.45)].map(n => n.toFixed(1));
  const col = o.tone ? `var(${o.tone})` : 'var(--ink-2)';
  return `<g class="sc-fade"${o.key ? ` data-key="${o.key}"` : ''} style="animation-delay:${(o.delay || 0).toFixed(2)}s"><path d="M${x1} ${y1} L${x2} ${y2} M${h1[0]} ${h1[1]} L${x2} ${y2} L${h2[0]} ${h2[1]}" fill="none" stroke="${col}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"${o.dash ? ' stroke-dasharray="5 4"' : ''}/></g>`;
}

export function renderCaseSocialFeedScene(snap) {
  const view = snap.view || 'recap';
  let body = '';
  const done = (aria) => assemble({ slug: SLUG, aria, body, note: snap.note });

  /* ── prompt: the question, clarifying questions, agreed assumptions ───── */
  if (view === 'prompt') {
    body += band(30, 46, 980, 104, 'The prompt', { delay: 0 });
    body += label(50, 104, '“Design the data model for posts, follows and likes, then compute daily active posters', { anchor: 'start', strong: true, key: 'prompt-1', delay: 0.1 });
    body += label(50, 128, 'and the like-rate per post in its first 24 hours.”', { anchor: 'start', strong: true, key: 'prompt-2', delay: 0.15 });
    body += label(265, 190, 'Clarifying questions', { strong: true, key: 'h-q', delay: 0.2 });
    body += label(775, 190, 'Agreed assumptions', { strong: true, key: 'h-a', delay: 0.2 });
    const QA = [
      ['scale', 'How big? users, posts per day, follower counts', '1B DAU · 100M posts/day · a few 40M+ accounts'],
      ['poster', 'What counts as posting? reshares, comments?', 'Original posts only; deleted ones still count'],
      ['denom', 'Like-rate per what: followers, views, likes?', 'Likers ÷ unique viewers, first 24 h after posting'],
      ['day', 'Which day boundary, whose time zone?', 'The UTC day, for this global metric'],
      ['fresh', 'How fresh: live counters or a daily table?', 'Feed and like counts live; metrics daily'],
    ];
    QA.forEach(([k, q, a], i) => {
      const y = 206 + i * 54;
      body += cell(40, y, 450, 42, q, { left: true, key: `q-${k}`, delay: 0.3 + i * 0.08 });
      body += arrow(496, y + 21, 544, y + 21, { delay: 0.4 + i * 0.08 });
      body += cell(550, y, 450, 42, a, { left: true, tone: '--green', pct: 12, key: `a-${k}`, delay: 0.45 + i * 0.08 });
    });
    body += chip(VW / 2, 500, 'say each assumption out loud, then write it on the board', { icon: 'scroll', iconVar: '--accent', w: 440, delay: 1.0 });
    body += caption(VW / 2, 556, 'Five questions turn a vague prompt into definitions you can be graded against.', { delay: 1.2 });
    return done('The interview prompt, five clarifying questions and the agreed assumptions');
  }

  /* ── entities: nouns, cardinality, access patterns ────────────────────── */
  if (view === 'entities') {
    const us = tableCard(100, 80, { name: 'users', icon: 'app', tone: 'accent', w: 240, delay: 0,
      cols: [{ name: 'user_id', type: 'person or page', key: true }, { name: 'handle', type: 'unique' }] });
    const po = tableCard(470, 80, { name: 'posts', icon: 'file', tone: 'violet', w: 240, delay: 0.1,
      cols: [{ name: 'post_id', type: 'immutable', key: true }, { name: 'author_id', type: '→ users', fk: true }] });
    const fo = tableCard(100, 320, { name: 'follows', icon: 'merge', tone: 'slate', w: 240, delay: 0.2,
      cols: [{ name: 'follower_id', type: '→ users', fk: true }, { name: 'followee_id', type: '→ users', fk: true }] });
    const li = tableCard(470, 320, { name: 'likes', icon: 'check', tone: 'amber', w: 240, delay: 0.3,
      cols: [{ name: 'post_id', type: '→ posts', fk: true }, { name: 'user_id', type: '→ users', fk: true }] });
    body += us.svg + po.svg + fo.svg + li.svg;
    body += connector({ x: us.right, y: us.rowCy(0), side: 'right' }, { x: po.left, y: po.rowCy(1), side: 'left' }, { from: 'one', to: 'many', label: '1 : N', delay: 0.6 }).svg;
    body += connector({ x: us.left, y: us.rowCy(0), side: 'left' }, { x: fo.left, y: fo.rowCy(0), side: 'left' }, { from: 'one', to: 'many', bow: 50, delay: 0.7 }).svg;
    body += connector({ x: us.left, y: us.rowCy(1), side: 'left' }, { x: fo.left, y: fo.rowCy(1), side: 'left' }, { from: 'one', to: 'many', bow: 70, delay: 0.75 }).svg;
    body += connector({ x: us.right, y: us.rowCy(1), side: 'right' }, { x: li.left, y: li.rowCy(1), side: 'left' }, { from: 'one', to: 'many', delay: 0.8 }).svg;
    body += connector({ x: po.right, y: po.rowCy(0), side: 'right' }, { x: li.right, y: li.rowCy(0), side: 'right' }, { from: 'one', to: 'many', bow: 50, delay: 0.85 }).svg;
    body += chip(fo.cx, fo.bottom + 34, 'follows: user → user, N : M', { icon: 'merge', iconVar: '--ink-2', w: 230, delay: 1.0 });
    body += chip(li.cx, li.bottom + 34, 'likes: user × post, N : M', { icon: 'check', iconVar: '--amber', w: 220, delay: 1.05 });
    body += label(885, 92, 'Access patterns', { strong: true, key: 'h-ap', delay: 0.4 });
    const AP = [
      ['ap-post', 'W · create a post', '--amber'],
      ['ap-follow', 'W · follow / unfollow', '--amber'],
      ['ap-like', 'W · like / unlike, idempotent', '--amber'],
      ['ap-feed', 'R · home feed, newest first', '--accent'],
      ['ap-count', 'R · like count, “did I like it?”', '--accent'],
      ['ap-metric', 'B · daily metrics, full scans', '--violet'],
    ];
    AP.forEach(([k, t, tone], i) => { body += cell(760, 110 + i * 52, 250, 40, t, { left: true, tone, pct: 12, key: k, delay: 0.5 + i * 0.07 }); });
    body += caption(VW / 2, 556, 'Four nouns, two many-to-many relationships, and a read path (the feed) that dwarfs every write.', { delay: 1.3 });
    return done('Entities users, posts, follows and likes with cardinality, and the access patterns');
  }

  /* ── oltp: tables, keys, the junction constraints ─────────────────────── */
  if (view === 'oltp') {
    const us = tableCard(70, 60, { name: 'users', icon: 'app', tone: 'accent', w: 270, delay: 0,
      cols: [
        { name: 'user_id', type: 'int64', key: true },
        { name: 'handle', type: 'string · unique' },
        { name: 'created_at', type: 'timestamp' },
        { name: 'follower_count', type: 'int64 · cached' },
      ] });
    const po = tableCard(620, 60, { name: 'posts', icon: 'file', tone: 'violet', w: 290, delay: 0.1,
      cols: [
        { name: 'post_id', type: 'int64', key: true },
        { name: 'author_id', type: 'int64', fk: true },
        { name: 'created_at', type: 'timestamp' },
        { name: 'body', type: 'text' },
        { name: 'deleted_at', type: 'timestamp NULL' },
      ] });
    const fo = tableCard(70, 296, { name: 'follows', icon: 'merge', tone: 'slate', w: 270, delay: 0.2,
      cols: [
        { name: 'follower_id', type: 'int64', key: true },
        { name: 'followee_id', type: 'int64', key: true },
        { name: 'created_at', type: 'timestamp' },
      ] });
    const li = tableCard(620, 310, { name: 'likes', icon: 'check', tone: 'amber', w: 290, delay: 0.3,
      cols: [
        { name: 'post_id', type: 'int64', key: true },
        { name: 'user_id', type: 'int64', key: true },
        { name: 'created_at', type: 'timestamp' },
      ] });
    body += us.svg + po.svg + fo.svg + li.svg;
    body += connector({ x: us.right, y: us.rowCy(0), side: 'right' }, { x: po.left, y: po.rowCy(1), side: 'left' }, { from: 'one', to: 'many', delay: 0.6 }).svg;
    body += connector({ x: us.left, y: us.rowCy(0), side: 'left' }, { x: fo.left, y: fo.rowCy(0), side: 'left' }, { from: 'one', to: 'many', bow: 40, delay: 0.7 }).svg;
    body += connector({ x: us.left, y: us.rowCy(0), side: 'left' }, { x: fo.left, y: fo.rowCy(1), side: 'left' }, { from: 'one', to: 'many', bow: 58, delay: 0.75 }).svg;
    body += connector({ x: us.right, y: us.rowCy(0), side: 'right' }, { x: li.left, y: li.rowCy(1), side: 'left' }, { from: 'one', to: 'many', delay: 0.8 }).svg;
    body += connector({ x: po.right, y: po.rowCy(0), side: 'right' }, { x: li.right, y: li.rowCy(0), side: 'right' }, { from: 'one', to: 'many', bow: 50, delay: 0.85 }).svg;
    body += chip(255, 488, 'PK (follower, followee): no double follow', { icon: 'key', iconVar: '--amber', w: 360, delay: 1.0 });
    body += chip(765, 488, 'PK (post_id, user_id): one like per user', { icon: 'key', iconVar: '--amber', w: 360, delay: 1.1 });
    body += chip(255, 528, '+ index (followee_id, follower_id)', { icon: 'search', iconVar: '--accent', w: 360, delay: 1.2 });
    body += chip(765, 528, '+ index posts (author_id, created_at)', { icon: 'search', iconVar: '--accent', w: 360, delay: 1.3 });
    body += caption(VW / 2, 578, 'The junction tables carry the rules: their composite primary keys make follows and likes idempotent.', { delay: 1.5 });
    return done('OLTP tables users, posts, follows and likes with composite keys and indexes');
  }

  /* ── feed: fan-out on write vs on read ────────────────────────────────── */
  if (view === 'feed') {
    body += band(30, 56, 480, 380, 'Fan-out on write', { sub: 'push: copy the post id into each follower’s feed', delay: 0 });
    body += band(530, 56, 480, 380, 'Fan-out on read', { sub: 'pull: gather followees’ posts when the feed opens', delay: 0.1 });
    body += cell(56, 188, 170, 44, 'post 5003 · Ada', { tone: '--violet', pct: 20, key: 'push-post', delay: 0.3 });
    const F = [['102', 'Ben'], ['103', 'Chen'], ['104', 'Dee']];
    F.forEach(([id, n], i) => {
      const y = 126 + i * 62;
      body += arrow(228, 210, 306, y + 20, { delay: 0.5 + i * 0.08 });
      body += cell(310, y, 180, 40, `feed ${id} · ${n}`, { tone: '--accent', pct: 12, key: `feed-${id}`, delay: 0.55 + i * 0.08 });
    });
    body += cell(50, 324, 440, 40, '+ read is one lookup: the feed is already built', { left: true, tone: '--green', pct: 12, key: 'push-pro', delay: 0.9 });
    body += cell(50, 376, 440, 40, '− write cost = follower count, for every post', { left: true, tone: '--red', pct: 10, key: 'push-con', delay: 1.0 });
    body += cell(556, 126, 190, 44, 'Ben opens his feed', { key: 'r-ben', delay: 0.35 });
    body += arrow(748, 148, 790, 148, { delay: 0.45 });
    body += cell(794, 126, 196, 44, 'follows → Ada', { key: 'r-follows', delay: 0.5 });
    body += arrow(892, 172, 892, 210, { delay: 0.6 });
    body += cell(794, 214, 196, 44, 'Ada’s posts: 5003, 5001', { key: 'r-posts', delay: 0.65 });
    body += arrow(790, 236, 748, 236, { delay: 0.75 });
    body += cell(556, 214, 190, 44, 'merge, rank, top N', { key: 'r-merge', delay: 0.8 });
    body += cell(550, 324, 440, 40, '+ write is one row: the post itself', { left: true, tone: '--green', pct: 12, key: 'pull-pro', delay: 0.95 });
    body += cell(550, 376, 440, 40, '− read gathers from every followee, every time', { left: true, tone: '--red', pct: 10, key: 'pull-con', delay: 1.05 });
    body += chip(VW / 2, 480, 'hybrid: push for most authors, pull for accounts with huge followings', { icon: 'split', iconVar: '--accent', w: 520, delay: 1.3 });
    body += caption(VW / 2, 540, 'Push makes the hot read cheap and pays on write; pull pays on every read. Most feeds mix the two.', { delay: 1.5 });
    return done('Fan-out on write copies a post into each follower feed; fan-out on read merges followee posts at read time');
  }

  /* ── star: analytics model ────────────────────────────────────────────── */
  if (view === 'star') {
    const du = tableCard(30, 70, { name: 'dim_user', icon: 'app', tone: 'accent', w: 260, delay: 0,
      cols: [
        { name: 'user_id', type: 'int64', key: true },
        { name: 'country', type: 'SCD 1' },
        { name: 'signup_date', type: 'date' },
        { name: 'follower_band', type: 'SCD 2' },
      ] });
    const fp = tableCard(30, 300, { name: 'fct_post', icon: 'file', tone: 'violet', w: 260, delay: 0.1,
      cols: [
        { name: 'post_id', type: 'int64', key: true },
        { name: 'author_id', type: 'int64', fk: true },
        { name: 'post_type', type: 'original | reshare' },
        { name: 'created_at', type: 'timestamp' },
        { name: 'created_date', type: 'date · UTC' },
      ] });
    const fe = tableCard(370, 110, { name: 'fct_engagement', icon: 'listOrdered', tone: 'green', w: 300, delay: 0.25,
      cols: [
        { name: 'event_id', type: 'string', key: true },
        { name: 'post_id', type: 'int64', fk: true },
        { name: 'actor_id', type: 'int64', fk: true },
        { name: 'author_id', type: 'int64 · copied' },
        { name: 'action', type: 'view | like' },
        { name: 'event_ts', type: 'timestamp' },
        { name: 'event_date', type: 'date · partition', hot: true },
      ] });
    const ag = tableCard(750, 150, { name: 'agg_post_24h', icon: 'gauge', tone: 'amber', w: 260, delay: 0.45,
      cols: [
        { name: 'post_id', type: 'int64', key: true },
        { name: 'viewers_24h', type: 'int64' },
        { name: 'likers_24h', type: 'int64' },
        { name: 'like_rate_24h', type: 'float64' },
        { name: 'closed_at', type: 'timestamp' },
      ] });
    body += du.svg + fp.svg + fe.svg + ag.svg;
    body += connector({ x: du.right, y: du.rowCy(0), side: 'right' }, { x: fe.left, y: fe.rowCy(2), side: 'left' }, { from: 'one', to: 'many', delay: 0.7 }).svg;
    body += connector({ x: fp.right, y: fp.rowCy(0), side: 'right' }, { x: fe.left, y: fe.rowCy(1), side: 'left' }, { from: 'one', to: 'many', delay: 0.8 }).svg;
    body += connector({ x: fe.right, y: fe.rowCy(1), side: 'right' }, { x: ag.left, y: ag.rowCy(0), side: 'left' }, { label: 'per post, 24 h', delay: 0.9 }).svg;
    body += chip(520, 480, 'grain: one row per engagement event', { icon: 'target', iconVar: '--green', w: 300, delay: 1.1 });
    body += chip(880, 400, 'one row per post', { icon: 'target', iconVar: '--amber', w: 170, delay: 1.2 });
    body += chip(520, 518, 'partition by event_date · cluster by post_id', { icon: 'layers', iconVar: '--accent', w: 360, delay: 1.3 });
    body += caption(VW / 2, 570, 'Two transaction facts (posts, engagement events) at declared grains, one conformed user dimension, one per-post rollup.', { delay: 1.5 });
    return done('Analytics model: fct_engagement and fct_post with dim_user and the agg_post_24h rollup');
  }

  /* ── dap: daily active posters ────────────────────────────────────────── */
  if (view === 'dap') {
    const C = [
      { k: 'post', t: 'post_id', x: 80, w: 110 },
      { k: 'auth', t: 'author_id', x: 200, w: 160 },
      { k: 'ts', t: 'created_at (UTC)', x: 370, w: 170 },
    ];
    C.forEach((c, i) => { body += label(c.x + c.w / 2, 112, c.t, { strong: true, key: `h-${c.k}`, delay: 0.05 + i * 0.04 }); });
    const P = [['5001', '101 · Ada', '10 Mar 09:00'], ['5002', '102 · Ben', '10 Mar 14:00'], ['5003', '101 · Ada', '10 Mar 20:00']];
    P.forEach(([p, a, t], i) => {
      const y = 128 + i * 54;
      body += cell(C[0].x, y, C[0].w, 42, p, { tone: '--violet', pct: 16, key: `p-${p}`, delay: 0.2 + i * 0.08 });
      body += cell(C[1].x, y, C[1].w, 42, a, { key: `a-${p}`, delay: 0.25 + i * 0.08 });
      body += cell(C[2].x, y, C[2].w, 42, t, { key: `t-${p}`, delay: 0.3 + i * 0.08 });
    });
    body += label(820, 112, 'distinct authors', { strong: true, key: 'h-distinct', delay: 0.5 });
    body += cell(720, 140, 200, 42, 'Ada (101)', { tone: '--green', pct: 16, key: 'd-ada', delay: 0.7 });
    body += cell(720, 230, 200, 42, 'Ben (102)', { tone: '--green', pct: 16, key: 'd-ben', delay: 0.8 });
    body += arrow(548, 149, 714, 158, { delay: 0.75, dash: true });
    body += arrow(548, 257, 714, 170, { delay: 0.8, dash: true });
    body += arrow(548, 203, 714, 248, { delay: 0.85, dash: true });
    body += cell(80, 330, 460, 44, 'COUNT(*) = 3 · counts posts, not posters', { tone: '--red', pct: 10, key: 'res-count', delay: 1.0 });
    body += cell(620, 330, 390, 44, 'COUNT(DISTINCT author_id) = 2', { tone: '--green', pct: 16, key: 'res-distinct', delay: 1.1 });
    body += chip(310, 430, 'day = created_date, the UTC day agreed', { icon: 'clock', iconVar: '--accent', w: 330, delay: 1.3 });
    body += chip(760, 430, 'Chen and Dee posted nothing: not counted', { icon: 'app', iconVar: '--ink-2', w: 340, delay: 1.4 });
    body += caption(VW / 2, 530, 'Three posts on 10 March, two people who posted: the metric counts people.', { delay: 1.6 });
    return done('Posts on 10 March reduced to distinct authors: two daily active posters');
  }

  /* ── likerate: 24-hour windows per post ───────────────────────────────── */
  if (view === 'likerate') {
    const X0 = 140, PXH = 16;                         // 10 Mar 06:00 at X0, 16 px per hour
    const tx = h => X0 + (h - 6) * PXH;               // h = hours since 10 Mar 00:00
    const TICKS = [[6, '10 Mar 06:00'], [12, '12:00'], [18, '18:00'], [24, '11 Mar 00:00'], [30, '06:00'], [36, '12:00'], [42, '18:00']];
    TICKS.forEach(([h, t], i) => { body += label(tx(h), 116, t, { key: `tick-${i}`, delay: 0.05 + i * 0.02, strong: h === 24 }); });
    body += `<g class="sc-fade" data-key="midnight" style="animation-delay:.2s"><line x1="${tx(24)}" y1="126" x2="${tx(24)}" y2="400" stroke="var(--ink-2)" stroke-width="1.6" stroke-dasharray="5 5"/></g>`;
    body += label(X0 - 40, 72, '◆ post created · ● like · shaded = its first 24 hours', { anchor: 'start', key: 'legend', delay: 0.1 });
    const ROWS = [
      { p: '5001', y: 170, at: 9, likes: [['Ben', 11, 'ben'], ['Chen', 15, 'chen'], ['Dee', 34, 'dee']], res: '2 likers ÷ 3 viewers = 0.67' },
      { p: '5002', y: 270, at: 14, likes: [['Ada', 16, 'ada']], res: '1 liker ÷ 2 viewers = 0.50' },
      { p: '5003', y: 370, at: 20, likes: [['Ben', 32, 'ben']], res: '1 liker ÷ 2 viewers = 0.50' },
    ];
    ROWS.forEach((r, i) => {
      const d = 0.3 + i * 0.15, x = tx(r.at), xe = tx(r.at + 24);
      body += label(X0 - 24, r.y + 5, `post ${r.p}`, { anchor: 'end', strong: true, key: `row-${r.p}`, delay: d });
      body += `<g class="sc-fade" style="animation-delay:${d}s"><line class="sc-div" x1="${X0 - 14}" y1="${r.y}" x2="${tx(46)}" y2="${r.y}"/></g>`;
      body += `<g class="sc-fade" data-key="win-${r.p}" style="animation-delay:${(d + 0.2).toFixed(2)}s"><rect x="${x}" y="${r.y - 18}" width="${xe - x}" height="36" rx="8" fill="color-mix(in srgb, var(--green) 12%, transparent)" stroke="color-mix(in srgb, var(--green) 50%, var(--line))"/></g>`;
      body += `<g class="sc-pop" data-key="p-${r.p}" style="animation-delay:${(d + 0.3).toFixed(2)}s"><path d="M${x} ${r.y - 11} L${x + 11} ${r.y} L${x} ${r.y + 11} L${x - 11} ${r.y} Z" fill="var(--violet)"/></g>`;
      r.likes.forEach(([n, h, k], j) => {
        const lx = tx(h), out = h > r.at + 24;
        body += `<g class="sc-pop" data-key="l-${r.p}-${k}" style="animation-delay:${(d + 0.4 + j * 0.08).toFixed(2)}s"><circle cx="${lx}" cy="${r.y}" r="8" fill="var(${out ? '--red' : '--amber'})"/></g>`;
        body += label(lx, r.y - 26, n, { strong: true, key: `n-${r.p}-${k}`, delay: d + 0.45 + j * 0.08 });
      });
      body += cell(800, r.y - 21, 220, 42, r.res, { tone: '--green', pct: 12, key: `r-${r.p}`, delay: d + 0.7 });
    });
    body += chip(300, 456, 'window = created_at + 24 h, not the calendar day', { icon: 'clock', iconVar: '--accent', w: 390, delay: 1.3 });
    body += chip(770, 456, 'LEFT JOIN keeps posts with 0 likes', { icon: 'check', iconVar: '--green', w: 300, delay: 1.4 });
    body += chip(300, 496, 'COUNT(DISTINCT actor_id): retries dedupe', { icon: 'key', iconVar: '--amber', w: 350, delay: 1.5 });
    body += chip(770, 496, 'denominator: distinct viewers in the window', { icon: 'app', iconVar: '--violet', w: 360, delay: 1.6 });
    body += caption(VW / 2, 556, 'Each post gets its own 24-hour window, measured from its own creation time.', { delay: 1.8 });
    return done('Per-post 24-hour windows with likes inside and outside the window');
  }

  /* ── celebrity: hot keys at 100× scale ────────────────────────────────── */
  if (view === 'celebrity') {
    body += label(40, 76, 'feed fan-out', { anchor: 'start', strong: true, key: 'h-fan', delay: 0.05 });
    body += cell(40, 96, 230, 44, 'Nova (900) · 40M followers', { tone: '--violet', pct: 20, key: 'nova', delay: 0.1 });
    body += arrow(272, 110, 322, 100, { delay: 0.3 });
    body += arrow(272, 126, 322, 152, { delay: 0.35 });
    body += cell(326, 80, 360, 40, 'push: 40,000,000 feed rows per post', { tone: '--red', pct: 10, key: 'push-40m', delay: 0.4 });
    body += cell(326, 134, 360, 40, 'pull: Nova’s posts merged in at read time', { tone: '--green', pct: 12, key: 'pull-nova', delay: 0.5 });
    body += arrow(688, 154, 726, 130, { delay: 0.6 });
    body += cell(730, 96, 280, 44, 'feed = pushed rows + celeb posts', { tone: '--accent', pct: 14, key: 'feed-merge', delay: 0.65 });

    body += label(40, 236, 'like counter', { anchor: 'start', strong: true, key: 'h-like', delay: 0.7 });
    body += cell(40, 256, 230, 44, 'post 9001 · 50,000 likes/s', { tone: '--violet', pct: 20, key: 'hot-post', delay: 0.75 });
    body += arrow(272, 278, 322, 270, { delay: 0.85 });
    body += cell(326, 250, 360, 40, 'one like_count row: one hot key', { tone: '--red', pct: 10, key: 'one-counter', delay: 0.9 });
    const SH = ['c0', 'c1', 'c2', '…', 'c49'];
    SH.forEach((t, i) => { body += cell(326 + i * 74, 302, 64, 34, t, { tone: '--amber', pct: 16, key: `shard-${i}`, delay: 1.0 + i * 0.05 }); });
    body += arrow(688, 319, 726, 300, { delay: 1.25 });
    body += cell(730, 276, 280, 44, 'count = SUM of 50 shards, cached', { tone: '--green', pct: 12, key: 'sum', delay: 1.3 });

    body += label(40, 396, 'warehouse', { anchor: 'start', strong: true, key: 'h-wh', delay: 1.35 });
    body += cell(40, 416, 230, 44, 'GROUP BY post_id', { key: 'wh', delay: 1.4 });
    body += arrow(272, 438, 322, 438, { delay: 1.45 });
    body += cell(326, 418, 360, 40, 'one task gets every event of post 9001', { tone: '--red', pct: 10, key: 'skew', delay: 1.5 });
    body += arrow(688, 438, 726, 438, { delay: 1.55 });
    body += cell(730, 416, 280, 44, 'pre-aggregate, salt the hot keys', { tone: '--green', pct: 12, key: 'salt', delay: 1.6 });
    body += caption(VW / 2, 540, 'One account, one post, one key: at 100× scale the hot spots are celebrities. See the Hot-Key Handling lesson.', { delay: 1.8 });
    return done('Celebrity hot keys: hybrid fan-out, sharded like counters and skewed warehouse aggregation');
  }

  /* ── reactions: the change curveball ──────────────────────────────────── */
  if (view === 'reactions') {
    const lk = tableCard(30, 70, { name: 'likes', icon: 'check', tone: 'amber', w: 260, delay: 0,
      cols: [
        { name: 'post_id', type: 'int64', key: true },
        { name: 'user_id', type: 'int64', key: true },
        { name: 'created_at', type: 'timestamp' },
      ] });
    const rx = tableCard(30, 300, { name: 'reactions', icon: 'check', tone: 'green', w: 260, delay: 0.2,
      cols: [
        { name: 'post_id', type: 'int64', key: true },
        { name: 'user_id', type: 'int64', key: true },
        { name: 'reaction', type: 'like | love | …', hot: true },
        { name: 'updated_at', type: 'timestamp' },
      ] });
    body += lk.svg + rx.svg;
    body += arrow(160, lk.bottom + 8, 160, rx.top - 8, { delay: 0.3 });
    body += chip(160, (lk.bottom + rx.top) / 2, 'rename + add a column', { w: 190, delay: 0.4 });
    const lg = tableCard(340, 70, { name: 'reaction log · post 5001', icon: 'scroll', tone: 'slate', w: 360, delay: 0.5,
      cols: [
        { name: '11:00 · Ben (102)', type: 'react like' },
        { name: '15:00 · Chen (103)', type: 'react like' },
        { name: '18:00 · Chen (103)', type: 'react love', hot: true },
        { name: '19:00 · Ben (102)', type: 'unreact', hot: true },
      ] });
    const now = tableCard(750, 70, { name: 'reactions rows now', icon: 'grid', tone: 'green', w: 260, delay: 0.7,
      cols: [
        { name: '5001 · 103', type: 'love' },
        { name: '5001 · 102', type: 'deleted', ghost: true },
      ] });
    body += lg.svg + now.svg;
    body += cell(340, 300, 400, 44, 'ever reacted within 24 h: 2 / 3 = 0.67', { tone: '--green', pct: 14, key: 'def-ever', delay: 1.0 });
    body += cell(340, 358, 400, 44, 'still reacting at 24 h: 1 / 3 = 0.33', { tone: '--amber', pct: 16, key: 'def-net', delay: 1.1 });
    body += chip(880, 322, 'log is append-only', { icon: 'scroll', iconVar: '--ink-2', w: 180, delay: 1.2 });
    body += chip(880, 380, 'pick one, name it', { icon: 'target', iconVar: '--accent', w: 170, delay: 1.3 });
    body += chip(540, 460, 'old like events map to reaction = ‘like’', { icon: 'replay', iconVar: '--violet', w: 340, delay: 1.4 });
    body += caption(VW / 2, 540, 'The OLTP row keeps only the current reaction; the event log keeps every change, so both definitions stay computable.', { delay: 1.6 });
    return done('Likes become reactions: current-state rows plus an append-only reaction log with two metric definitions');
  }

  /* ── quiz: the interviewer's follow-ups ───────────────────────────────── */
  if (view === 'quiz') {
    body += label(VW / 2, 84, 'Follow-ups the interviewer fires after the SQL', { strong: true, key: 'h-quiz', delay: 0.05 });
    const Q = [
      ['fq-1', 'Your DAP says 3. Why?', '--violet'],
      ['fq-2', 'A like 25 hours later: in or out?', '--amber'],
      ['fq-3', '40M followers: push or pull?', '--accent'],
      ['fq-4', 'Two like events from one tap?', '--green'],
    ];
    Q.forEach(([k, t, tone], i) => {
      const x = i % 2 ? 540 : 60, y = 120 + Math.floor(i / 2) * 140;
      body += cell(x, y, 440, 100, t, { tone, pct: 14, key: k, delay: 0.2 + i * 0.12, rx: 12 });
    });
    body += chip(VW / 2, 450, 'answer with the tables you drew and the numbers you computed', { icon: 'target', iconVar: '--accent', w: 480, delay: 0.9 });
    body += caption(VW / 2, 530, 'Each follow-up checks one decision: distinct counts, windows, fan-out, idempotency.', { delay: 1.1 });
    return done('Four follow-up questions an interviewer asks about the social feed model');
  }

  /* ── recap / default ──────────────────────────────────────────────────── */
  body += band(20, 56, 320, 430, 'OLTP', { sub: 'serve the app', delay: 0 });
  body += band(360, 56, 320, 430, 'Warehouse', { sub: 'answer the metrics', delay: 0.1 });
  body += band(700, 56, 320, 430, 'Answers', { sub: '10 March 2026, UTC', delay: 0.2 });
  const u = tableCard(40, 120, { name: 'users', icon: 'app', tone: 'accent', w: 280, delay: 0.2, cols: [{ name: 'follower_count', type: 'cached' }] });
  const f = tableCard(40, 212, { name: 'follows', icon: 'merge', tone: 'slate', w: 280, delay: 0.3, cols: [{ name: 'follower · followee', type: 'PK' }] });
  const p = tableCard(40, 304, { name: 'posts', icon: 'file', tone: 'violet', w: 280, delay: 0.4, cols: [{ name: 'author_id · created_at', type: 'index' }] });
  const l = tableCard(40, 396, { name: 'likes', icon: 'check', tone: 'amber', w: 280, delay: 0.5, cols: [{ name: 'post_id · user_id', type: 'PK' }] });
  const fe = tableCard(380, 150, { name: 'fct_engagement', icon: 'listOrdered', tone: 'green', w: 280, delay: 0.6, cols: [{ name: 'one row per event', type: 'grain' }, { name: 'event_date', type: 'partition' }] });
  const fp = tableCard(380, 300, { name: 'fct_post', icon: 'file', tone: 'violet', w: 280, delay: 0.7, cols: [{ name: 'one row per post', type: 'grain' }] });
  body += u.svg + f.svg + p.svg + l.svg + fe.svg + fp.svg;
  body += connector({ x: l.right, y: l.rowCy(0), side: 'right' }, { x: fe.left, y: fe.rowCy(0), side: 'left' }, { delay: 0.9 }).svg;
  body += connector({ x: p.right, y: p.rowCy(0), side: 'right' }, { x: fp.left, y: fp.rowCy(0), side: 'left' }, { delay: 0.95 }).svg;
  body += cell(720, 130, 280, 44, 'DAP = 2 (not 3)', { tone: '--green', pct: 14, key: 'ans-dap', delay: 1.1 });
  body += cell(720, 190, 280, 44, 'like-rate 24 h: 0.67 · 0.50 · 0.50', { tone: '--green', pct: 14, key: 'ans-rate', delay: 1.2 });
  body += cell(720, 250, 280, 44, 'feed: push, pull for celebrities', { tone: '--accent', pct: 14, key: 'ans-feed', delay: 1.3 });
  body += cell(720, 310, 280, 44, 'reactions: state + append-only log', { tone: '--violet', pct: 14, key: 'ans-react', delay: 1.4 });
  body += connector({ x: fe.right, y: fe.rowCy(0), side: 'right' }, { x: 720, y: 212, side: 'left' }, { delay: 1.2 }).svg;
  body += connector({ x: fp.right, y: fp.rowCy(0), side: 'right' }, { x: 720, y: 152, side: 'left' }, { delay: 1.15 }).svg;
  body += caption(VW / 2, 540, 'Clarify, draw the OLTP tables, declare the grain, write the SQL, then survive the hot key and the change.', { delay: 1.6 });
  return done('Recap: OLTP tables, warehouse facts and the computed answers');
}
