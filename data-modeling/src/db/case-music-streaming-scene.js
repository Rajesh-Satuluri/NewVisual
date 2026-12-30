/* case-music-streaming-scene.js — "Case: Music Streaming Plays" on the flat
   schema canvas (engine/schema2d.js).

   One story throughout (the same values as the lesson text):
     artists Nova, Kito, Lumen. T1 "Glass" (Nova), T2 "Tide" (Nova, feat.
     Kito), T3 "Ember" (Lumen). Users ada (SE), ben (US) are existing
     listeners; cara (US), dev (BR), eli (US) are new.
     Plays on Mon 1 Mar 2027 (UTC date), a stream = ms_played ≥ 30 000:
       p1 ada T1 200 s · p2 ada T2 12 s skip · p3 ben T2 95 s (delivered
       twice) · p4 ben T2 95 s · p5 cara T3 31 s · p6 cara T1 29.5 s skip ·
       p7 dev T1 180 s · p8 dev T3 60 s · p9 eli T3 20 s skip
     → 10 raw rows, 9 plays, 6 streams. Nova 4 (3 listeners), Kito 2 (1),
       Lumen 2 (2); Σ over artists = 8.
     US top tracks, whole platform, Mar 1: Tide 41,200 · Glass 38,900 ·
       Ember 38,900 · Drift 12,050.
     New listeners Mar 1: cara (streams again Thu Mar 4 → retained), dev
       (next stream Fri Mar 12 → not retained) → 1 / 2 = 50 %. eli's first
       stream is Mar 3 (Mar 3 cohort).
     T2 splits: v1 Nova 70 % / Kito 30 % until Mar 15, v2 60 / 40 after.

   Views: 'prompt', 'entities', 'oltp', 'star', 'streams', 'topn',
   'retention', 'scale', 'change', 'quiz', 'recap'. Unknown → recap. */

import { tableCard, connector, chip, band, caption, assemble, esc, VW } from '../engine/schema2d.js';

const SLUG = 'case-music-streaming';

/* ── small drawing helpers ───────────────────────────────────────────────── */
function cell(x, y, w, h, text, o = {}) {
  const fill = o.tone ? `color-mix(in srgb, var(${o.tone}) ${o.pct || 20}%, var(--surface))` : 'var(--surface)';
  const stroke = o.dashed ? 'var(--line-2, #c4cad2)' : (o.tone ? `color-mix(in srgb, var(${o.tone}) 45%, var(--line))` : 'var(--line)');
  let s = `<g class="sc-pop"${o.key ? ` data-key="${o.key}"` : ''} style="animation-delay:${(o.delay || 0).toFixed(2)}s">`;
  s += `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${o.rx || 8}" fill="${o.dashed ? 'none' : fill}" stroke="${stroke}" stroke-width="1.2"${o.dashed ? ' stroke-dasharray="4 4"' : ''}/>`;
  if (text) s += `<text class="sc-chip__t" x="${x + w / 2}" y="${y + h / 2 + 4.5}" text-anchor="middle">${esc(text)}</text>`;
  return s + `</g>`;
}
function label(x, y, text, o = {}) {
  const anchor = o.anchor || 'middle';
  const fill = o.strong ? 'var(--ink, #15202b)' : 'var(--ink-2, #6b7682)';
  const font = o.strong ? '700 13px var(--sans, system-ui)' : '600 12px var(--sans, system-ui)';
  return `<text class="sc-fade"${o.key ? ` data-key="${o.key}"` : ''} x="${x}" y="${y}" text-anchor="${anchor}" style="animation-delay:${(o.delay || 0).toFixed(2)}s;fill:${fill};font:${font}">${esc(text)}</text>`;
}
function outline(x, y, w, h, tone, key, delay) {
  return `<g class="sc-fade" data-key="${key}" style="animation-delay:${delay}s"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="12" fill="color-mix(in srgb, var(${tone}) 7%, transparent)" stroke="var(${tone})" stroke-width="1.8" stroke-dasharray="6 5"/></g>`;
}

export function renderCaseMusicStreamingScene(snap) {
  const view = snap.view || 'recap';
  let body = '';
  const done = (aria) => assemble({ slug: SLUG, aria, body, note: snap.note });

  /* ── prompt ────────────────────────────────────────────────────────────── */
  if (view === 'prompt') {
    body += chip(VW / 2, 44, '“Design the data model for a Spotify-style music service. Then: streams per artist.”', { icon: 'app', iconVar: '--accent', w: 650, delay: 0 });
    body += band(30, 84, 480, 400, 'Ask first', { sub: 'clarifying questions', delay: 0.2 });
    body += band(530, 84, 480, 400, 'Agreed', { sub: 'assumptions to say out loud', delay: 0.3 });
    const Q = [
      'What counts as a stream? any play?',
      'Scale? users, plays a day, catalogue',
      'Decisions? charts, royalties, recommendations',
      'Freshness? charts daily, royalties monthly',
      'Country: the account’s, or the play’s?',
    ];
    const A = [
      'stream = 30 s or more of one track',
      '500 M users, 4 B plays a day',
      'a track can have several artists',
      'daily metrics on the UTC date',
      'country = where the play happened',
    ];
    const ICQ = ['target', 'scale', 'gauge', 'clock', 'globe'];
    const ICA = ['play', 'bolt', 'merge', 'clock', 'globe'];
    Q.forEach((t, i) => { body += chip(270, 170 + i * 62, t, { icon: ICQ[i], iconVar: '--accent', w: 420, delay: 0.4 + i * 0.1 }); });
    A.forEach((t, i) => { body += chip(770, 170 + i * 62, t, { icon: ICA[i], iconVar: '--green', w: 380, delay: 0.9 + i * 0.1 }); });
    body += caption(VW / 2, 545, 'The first question is the one that matters most: every metric in this round is a count of streams.', { delay: 1.5 });
    return done('The interview prompt, clarifying questions and agreed assumptions');
  }

  /* ── entities ──────────────────────────────────────────────────────────── */
  if (view === 'entities') {
    const ar = tableCard(40, 50, { name: 'artists', icon: 'app', tone: 'violet', w: 220, delay: 0,
      cols: [{ name: 'artist_id', type: 'PK', key: true }, { name: 'name', type: 'Nova' }] });
    const tr = tableCard(400, 50, { name: 'tracks', icon: 'play', tone: 'accent', w: 240, delay: 0.15,
      cols: [{ name: 'track_id', type: 'PK', key: true }, { name: 'album_id', type: 'FK', fk: true }, { name: 'duration_ms', type: 'int' }] });
    const al = tableCard(780, 50, { name: 'albums', icon: 'folder', tone: 'slate', w: 230, delay: 0.3,
      cols: [{ name: 'album_id', type: 'PK', key: true }, { name: 'release_date', type: 'date' }] });
    const us = tableCard(40, 280, { name: 'users', icon: 'app', tone: 'slate', w: 220, delay: 0.45,
      cols: [{ name: 'user_id', type: 'PK', key: true }, { name: 'country', type: 'char(2)' }] });
    const pl = tableCard(400, 280, { name: 'plays', icon: 'listOrdered', tone: 'amber', w: 240, delay: 0.6,
      cols: [{ name: 'play_id', type: 'event', key: true }, { name: 'user_id', type: 'id' }, { name: 'track_id', type: 'id' }, { name: 'ms_played', type: 'int' }] });
    const py = tableCard(780, 280, { name: 'playlists', icon: 'listOrdered', tone: 'green', w: 230, delay: 0.75,
      cols: [{ name: 'playlist_id', type: 'PK', key: true }, { name: 'owner_id', type: 'FK', fk: true }] });
    body += ar.svg + tr.svg + al.svg + us.svg + pl.svg + py.svg;
    body += connector({ x: ar.right, y: ar.rowCy(0), side: 'right' }, { x: tr.left, y: tr.rowCy(0), side: 'left' }, { from: 'many', to: 'many', label: 'M:N', delay: 0.9 }).svg;
    body += connector({ x: al.left, y: al.rowCy(0), side: 'left' }, { x: tr.right, y: tr.rowCy(1), side: 'right' }, { from: 'one', to: 'many', label: '1:N', delay: 1.0 }).svg;
    body += connector({ x: us.right, y: us.rowCy(0), side: 'right' }, { x: pl.left, y: pl.rowCy(1), side: 'left' }, { from: 'one', to: 'many', label: 'plays 1:N', delay: 1.1 }).svg;
    body += connector({ x: tr.right, y: tr.rowCy(2), side: 'right' }, { x: py.left, y: py.rowCy(0), side: 'left' }, { from: 'many', to: 'many', label: 'M:N ordered', delay: 1.2 }).svg;
    body += connector({ x: tr.left, y: tr.rowCy(2), side: 'left' }, { x: pl.left, y: pl.rowCy(2), side: 'left' }, { from: 'one', to: 'many', bow: 40, delay: 1.3 }).svg;
    body += chip(290, 478, 'play: append an event, never update', { icon: 'listOrdered', iconVar: '--amber', w: 410, delay: 1.4 });
    body += chip(750, 478, 'charts: streams by track, country, day', { icon: 'gauge', iconVar: '--accent', w: 380, delay: 1.5 });
    body += chip(290, 516, 'royalties: streams per track per holder', { icon: 'scale', iconVar: '--violet', w: 410, delay: 1.6 });
    body += chip(750, 516, 'listener: history, retention', { icon: 'app', iconVar: '--green', w: 380, delay: 1.7 });
    body += caption(VW / 2, 572, 'The catalogue is small and slow-changing; plays are enormous and append-only. They live in different systems.', { delay: 1.9 });
    return done('Core entities and access patterns of a music streaming service');
  }

  /* ── oltp: catalogue and playlists ─────────────────────────────────────── */
  if (view === 'oltp') {
    const ar = tableCard(20, 30, { name: 'artists', icon: 'app', tone: 'violet', w: 300, delay: 0,
      cols: [{ name: 'artist_id', type: 'bigint', key: true }, { name: 'name', type: 'text' }] });
    const al = tableCard(20, 170, { name: 'albums', icon: 'folder', tone: 'slate', w: 300, delay: 0.1,
      cols: [{ name: 'album_id', type: 'bigint', key: true }, { name: 'title', type: 'text' }, { name: 'release_date', type: 'date' }] });
    const us = tableCard(20, 345, { name: 'users', icon: 'app', tone: 'slate', w: 300, delay: 0.2,
      cols: [{ name: 'user_id', type: 'bigint', key: true }, { name: 'country', type: 'char(2)' }, { name: 'plan', type: 'text' }] });
    const tr = tableCard(365, 30, { name: 'tracks', icon: 'play', tone: 'accent', w: 310, delay: 0.3,
      cols: [
        { name: 'track_id', type: 'bigint', key: true },
        { name: 'album_id', type: 'bigint', fk: true },
        { name: 'title', type: 'text' },
        { name: 'duration_ms', type: 'int' },
        { name: 'isrc', type: 'UNIQUE' },
      ] });
    const ta = tableCard(365, 270, { name: 'track_artists', icon: 'merge', tone: 'violet', w: 310, delay: 0.45,
      cols: [
        { name: 'track_id', type: 'bigint', key: true },
        { name: 'artist_id', type: 'bigint', key: true },
        { name: 'role', type: 'primary|featured', hot: true },
      ] });
    const py = tableCard(720, 30, { name: 'playlists', icon: 'listOrdered', tone: 'green', w: 300, delay: 0.6,
      cols: [{ name: 'playlist_id', type: 'bigint', key: true }, { name: 'owner_id', type: 'bigint', fk: true }, { name: 'name', type: 'text' }] });
    const pt = tableCard(720, 205, { name: 'playlist_tracks', icon: 'listOrdered', tone: 'green', w: 300, delay: 0.75,
      cols: [
        { name: 'playlist_id', type: 'bigint', key: true },
        { name: 'position', type: 'numeric', key: true, hot: true },
        { name: 'track_id', type: 'bigint', fk: true },
        { name: 'added_at', type: 'tstz' },
      ] });
    body += ar.svg + al.svg + us.svg + tr.svg + ta.svg + py.svg + pt.svg;
    body += connector({ x: al.right, y: al.rowCy(0), side: 'right' }, { x: tr.left, y: tr.rowCy(1), side: 'left' }, { from: 'one', to: 'many', delay: 0.9 }).svg;
    body += connector({ x: ar.right, y: ar.rowCy(0), side: 'right' }, { x: ta.left, y: ta.rowCy(1), side: 'left' }, { from: 'one', to: 'many', delay: 1.0 }).svg;
    body += connector({ x: py.left, y: py.rowCy(0), side: 'left' }, { x: pt.left, y: pt.rowCy(0), side: 'left' }, { from: 'one', to: 'many', bow: 22, delay: 1.1 }).svg;
    body += chip(520, 470, 'PK (track_id, artist_id) + role', { icon: 'key', iconVar: '--amber', w: 310, delay: 1.2 });
    body += chip(870, 420, 'reorder: fractional position', { icon: 'listOrdered', iconVar: '--green', w: 290, delay: 1.3 });
    body += chip(520, 515, 'plays are not in this database: they go to the event log', { icon: 'alert', iconVar: '--red', w: 470, delay: 1.4 });
    body += caption(VW / 2, 570, 'Catalogue and playlists are classic OLTP. The one decision: artists and tracks are many-to-many, with a role.', { delay: 1.6 });
    return done('The OLTP catalogue: artists, albums, tracks, track_artists, playlists');
  }

  /* ── star: the play fact ───────────────────────────────────────────────── */
  if (view === 'star') {
    const dt = tableCard(30, 30, { name: 'dim_track', icon: 'play', tone: 'accent', w: 280, delay: 0,
      cols: [{ name: 'track_id', type: 'bigint', key: true }, { name: 'title', type: 'text' }, { name: 'album', type: 'text' }, { name: 'duration_ms', type: 'int' }] });
    const br = tableCard(30, 240, { name: 'bridge_track_artist', icon: 'merge', tone: 'violet', w: 280, delay: 0.15,
      cols: [{ name: 'track_id', type: 'bigint', key: true }, { name: 'artist_id', type: 'bigint', key: true }, { name: 'role', type: 'text' }, { name: 'weight', type: 'decimal' }] });
    const fp = tableCard(370, 30, { name: 'fct_play', icon: 'listOrdered', tone: 'amber', w: 300, delay: 0.3,
      cols: [
        { name: 'play_id', type: 'string', key: true },
        { name: 'user_id', type: 'FK', fk: true },
        { name: 'track_id', type: 'FK', fk: true },
        { name: 'played_at', type: 'ts UTC' },
        { name: 'play_date', type: 'date' },
        { name: 'ms_played', type: 'int', hot: true },
        { name: 'country', type: 'char(2)', hot: true },
        { name: 'source', type: 'text' },
      ] });
    const du = tableCard(730, 30, { name: 'dim_user', icon: 'app', tone: 'slate', w: 280, delay: 0.45,
      cols: [{ name: 'user_id', type: 'bigint', key: true }, { name: 'signup_date', type: 'date' }, { name: 'plan', type: 'text' }] });
    const dd = tableCard(730, 200, { name: 'dim_date', icon: 'clock', tone: 'slate', w: 280, delay: 0.55,
      cols: [{ name: 'date', type: 'date', key: true }, { name: 'week', type: 'date' }] });
    const da = tableCard(730, 340, { name: 'dim_artist', icon: 'app', tone: 'violet', w: 280, delay: 0.65,
      cols: [{ name: 'artist_id', type: 'bigint', key: true }, { name: 'name', type: 'text' }] });
    body += dt.svg + br.svg + fp.svg + du.svg + dd.svg + da.svg;
    body += connector({ x: dt.right, y: dt.rowCy(0), side: 'right' }, { x: fp.left, y: fp.rowCy(2), side: 'left' }, { from: 'one', to: 'many', delay: 0.9 }).svg;
    body += connector({ x: fp.right, y: fp.rowCy(1), side: 'right' }, { x: du.left, y: du.rowCy(0), side: 'left' }, { from: 'many', to: 'one', delay: 1.0 }).svg;
    body += connector({ x: fp.right, y: fp.rowCy(4), side: 'right' }, { x: dd.left, y: dd.rowCy(0), side: 'left' }, { from: 'many', to: 'one', delay: 1.1 }).svg;
    body += connector({ x: br.left, y: br.rowCy(0), side: 'left' }, { x: dt.left, y: dt.rowCy(0), side: 'left' }, { from: 'many', to: 'one', bow: 18, delay: 1.2 }).svg;
    body += connector({ x: br.right, y: br.rowCy(1), side: 'right' }, { x: da.left, y: da.rowCy(0), side: 'left' }, { from: 'many', to: 'one', delay: 1.3 }).svg;
    body += chip(520, 470, 'grain: one row per playback of one track', { icon: 'target', iconVar: '--amber', w: 380, delay: 1.4 });
    body += chip(300, 515, 'partition by play_date', { icon: 'grid', iconVar: '--accent', w: 240, delay: 1.5 });
    body += chip(740, 515, 'cluster by track_id', { icon: 'listOrdered', iconVar: '--accent', w: 240, delay: 1.6 });
    body += caption(VW / 2, 568, 'A transaction fact of plays, not of streams: keep ms_played raw and decide what counts in the query.', { delay: 1.8 });
    return done('The analytics star: fct_play with track, user, date and a track-artist bridge');
  }

  /* ── streams: sample plays, bridge, per-artist result ──────────────────── */
  if (view === 'streams') {
    const pl = tableCard(30, 24, { name: 'plays · Mar 1', icon: 'listOrdered', tone: 'amber', w: 400, delay: 0,
      cols: [
        { name: 'p1 · ada · T1', type: '200 s' },
        { name: 'p2 · ada · T2', type: '12 s · skip' },
        { name: 'p3 · ben · T2', type: '95 s' },
        { name: 'p3 · ben · T2 (again)', type: 'duplicate', hot: true },
        { name: 'p4 · ben · T2', type: '95 s' },
        { name: 'p5 · cara · T3', type: '31 s' },
        { name: 'p6 · cara · T1', type: '29.5 s · skip' },
        { name: 'p7 · dev · T1', type: '180 s' },
        { name: 'p8 · dev · T3', type: '60 s' },
        { name: 'p9 · eli · T3', type: '20 s · skip' },
      ] });
    const br = tableCard(470, 24, { name: 'track → artists', icon: 'merge', tone: 'violet', w: 260, delay: 0.3,
      cols: [
        { name: 'T1 Glass', type: 'Nova' },
        { name: 'T2 Tide', type: 'Nova + Kito' },
        { name: 'T3 Ember', type: 'Lumen' },
      ] });
    const rs = tableCard(760, 24, { name: 'streams · Mar 1', icon: 'gauge', tone: 'accent', w: 260, delay: 0.5,
      cols: [
        { name: 'Nova', type: '4 · 3 listeners', hot: true },
        { name: 'Kito', type: '2 · 1 listener' },
        { name: 'Lumen', type: '2 · 2 listeners' },
      ] });
    body += pl.svg + br.svg + rs.svg;
    body += chip(600, 220, 'ms_played ≥ 30 000', { icon: 'clock', iconVar: '--accent', w: 240, delay: 0.8 });
    body += chip(600, 262, 'MERGE on play_id: no dups', { icon: 'key', iconVar: '--amber', w: 240, delay: 0.9 });
    body += chip(600, 304, '9 plays → 6 streams', { icon: 'check', iconVar: '--green', w: 240, delay: 1.0 });
    body += chip(890, 220, 'Σ over artists 8 ≠ 6', { icon: 'alert', iconVar: '--amber', w: 250, delay: 1.1 });
    body += chip(890, 262, 'raw rows for Nova: 7', { icon: 'alert', iconVar: '--red', w: 250, delay: 1.2 });
    body += caption(VW / 2, 440, 'Dedupe, apply the 30-second rule, then fan out through the bridge: a featured artist gets full credit.', { delay: 1.4 });
    return done('Sample plays, the track-artist bridge and streams per artist');
  }

  /* ── topn: ranking with ties ───────────────────────────────────────────── */
  if (view === 'topn') {
    const COLS = [
      { t: 'track', w: 170 }, { t: 'streams', w: 120 }, { t: 'ROW_NUMBER', w: 140 }, { t: 'RANK', w: 110 }, { t: 'DENSE_RANK', w: 150 },
    ];
    const ROWS = [
      ['Tide (T2)', '41,200', '1', '1', '1'],
      ['Glass (T1)', '38,900', '2 or 3', '2', '2'],
      ['Ember (T3)', '38,900', '3 or 2', '2', '2'],
      ['Drift (T4)', '12,050', '4', '4', '3'],
    ];
    const G = 10, TW = COLS.reduce((a, c) => a + c.w, 0) + G * (COLS.length - 1), X0 = (VW - TW) / 2;
    const xs = []; COLS.reduce((x, c) => { xs.push(x); return x + c.w + G; }, X0);
    body += label(VW / 2, 40, 'agg_track_country_day · US · Mon Mar 1 (all listeners)', { strong: true, key: 'top-title', delay: 0 });
    COLS.forEach((c, j) => { body += label(xs[j] + c.w / 2, 72, c.t, { key: `h-${j}`, delay: 0.1 + j * 0.05 }); });
    ROWS.forEach((r, i) => {
      r.forEach((v, j) => {
        const tone = j === 0 ? '--accent' : j === 1 ? '--amber' : j === 2 ? '--red' : j === 3 ? '--green' : '--violet';
        body += cell(xs[j], 88 + i * 54, COLS[j].w, 42, v, { tone, pct: j < 2 ? 14 : 10, key: `t-${i}-${j}`, delay: 0.2 + i * 0.1 + j * 0.04 });
      });
    });
    body += chip(VW / 2, 340, 'ROW_NUMBER ≤ 2 → Tide + Glass or Ember, run to run', { icon: 'alert', iconVar: '--red', w: 480, delay: 1.0 });
    body += chip(VW / 2, 382, 'RANK ≤ 2 → Tide, Glass, Ember (ties kept)', { icon: 'check', iconVar: '--green', w: 480, delay: 1.1 });
    body += chip(VW / 2, 424, 'DENSE_RANK ≤ 3 → also Drift; RANK ≤ 3 → not', { icon: 'listOrdered', iconVar: '--violet', w: 480, delay: 1.2 });
    body += chip(VW / 2, 466, 'country = where the play happened, from fct_play', { icon: 'globe', iconVar: '--accent', w: 480, delay: 1.3 });
    body += caption(VW / 2, 540, 'Glass and Ember tie at 38,900. “Top 2 with ties” is RANK; ROW_NUMBER silently drops one, differently each run.', { delay: 1.5 });
    return done('Top tracks per country with ROW_NUMBER, RANK and DENSE_RANK');
  }

  /* ── retention: new listeners and their 7-day window ───────────────────── */
  if (view === 'retention') {
    const DAYS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
    const CW = 56, G = 6, X0 = 180, Y0 = 110, RH = 44, RG = 16;
    const x = d => X0 + (d - 1) * (CW + G);
    body += outline(x(2) - 5, Y0 - 34, 7 * (CW + G) - G + 10, 3 * (RH + RG) - RG + 44, '--green', 'window', 0.3);
    body += label(x(2) + (7 * (CW + G) - G) / 2, Y0 - 44, 'D+1 … D+7 for the Mar 1 cohort', { strong: true, key: 'win-label', delay: 0.4 });
    DAYS.forEach(d => { body += label(x(d) + CW / 2, Y0 - 10, `${d} Mar`, { strong: true, key: `d-${d}`, delay: 0.05 + d * 0.02 }); });
    const U = [
      { u: 'cara', on: [1, 4], first: 1 },
      { u: 'dev', on: [1, 12], first: 1 },
      { u: 'eli', on: [3], short: [1], first: 3 },
    ];
    U.forEach((r, i) => {
      const y = Y0 + i * (RH + RG);
      body += label(X0 - 16, y + RH / 2 + 5, r.u, { strong: true, anchor: 'end', key: `u-${r.u}`, delay: 0.15 + i * 0.05 });
      DAYS.forEach(d => {
        const key = `c-${r.u}-${d}`, dl = 0.2 + i * 0.05 + d * 0.02;
        if (r.on.includes(d)) body += cell(x(d), y, CW, RH, d === r.first ? 'first' : '', { tone: '--accent', pct: d === r.first ? 40 : 55, key, delay: dl });
        else if (r.short && r.short.includes(d)) body += cell(x(d), y, CW, RH, '20 s', { tone: '--amber', pct: 18, key, delay: dl });
        else body += cell(x(d), y, CW, RH, '', { dashed: true, key, delay: dl });
      });
    });
    body += chip(200, 340, 'stream (≥ 30 s)', { icon: 'play', iconVar: '--accent', w: 170, delay: 0.9 });
    body += chip(390, 340, 'play < 30 s', { icon: 'clock', iconVar: '--amber', w: 140, delay: 0.95 });
    body += chip(330, 395, 'Mar 1 new listeners: cara, dev', { icon: 'app', iconVar: '--accent', w: 330, delay: 1.0 });
    body += chip(330, 440, 'retained: cara (Mar 4) → 1 / 2 = 50%', { icon: 'check', iconVar: '--green', w: 330, delay: 1.1 });
    body += chip(770, 395, 'dev: next stream Mar 12, outside', { icon: 'alert', iconVar: '--red', w: 330, delay: 1.2 });
    body += chip(770, 440, 'eli: first stream Mar 3 → Mar 3 cohort', { icon: 'clock', iconVar: '--violet', w: 330, delay: 1.3 });
    body += caption(VW / 2, 540, 'New means first-ever stream, not first app open. The cohort is final once Mar 8 is over.', { delay: 1.5 });
    return done('New-listener retention: the Mar 1 cohort and its 7-day window');
  }

  /* ── scale: partitions, pre-aggregates, cumulative user state ──────────── */
  if (view === 'scale') {
    body += label(VW / 2, 38, 'fct_play · partitioned by play_date · clustered by track_id', { strong: true, key: 'part-title', delay: 0 });
    for (let d = 1; d <= 7; d++) {
      body += cell(110 + (d - 1) * 120, 56, 106, 48, `Mar ${d} · 4 B`, { tone: '--amber', pct: 16, key: `p-${d}`, delay: 0.1 + d * 0.05 });
    }
    const aa = tableCard(30, 170, { name: 'agg_artist_day', icon: 'gauge', tone: 'accent', w: 310, delay: 0.6,
      cols: [{ name: 'play_date', type: 'date', key: true }, { name: 'artist_id', type: 'bigint', key: true }, { name: 'streams', type: 'bigint' }, { name: 'listeners', type: 'HLL sketch' }] });
    const at = tableCard(365, 170, { name: 'agg_track_country_day', icon: 'globe', tone: 'violet', w: 310, delay: 0.8,
      cols: [{ name: 'play_date', type: 'date', key: true }, { name: 'country', type: 'char(2)', key: true }, { name: 'track_id', type: 'bigint', key: true }, { name: 'streams', type: 'bigint' }] });
    const uc = tableCard(700, 170, { name: 'user_listen_cum', icon: 'layers', tone: 'green', w: 310, delay: 1.0,
      cols: [{ name: 'user_id', type: 'bigint', key: true }, { name: 'first_stream_date', type: 'date' }, { name: 'last_stream_date', type: 'date' }, { name: 'days_bits', type: '28 bits' }] });
    body += aa.svg + at.svg + uc.svg;
    body += chip(VW / 2, 400, '4 B plays a day × 365 ≈ 1.46 T rows a year, ≈ 58 TB at 40 B a row', { icon: 'database', iconVar: '--red', w: 560, delay: 1.2 });
    body += chip(VW / 2, 442, 'agg_artist_day: ≈ 2 M rows a day, 2,000× fewer', { icon: 'bolt', iconVar: '--green', w: 560, delay: 1.3 });
    body += chip(VW / 2, 484, 'a viral release: one hot track_id → salt streaming counters', { icon: 'alert', iconVar: '--amber', w: 560, delay: 1.4 });
    body += caption(VW / 2, 550, 'Read the raw fact once a day; every dashboard reads an aggregate or the cumulative user table.', { delay: 1.6 });
    return done('Billions of plays a day: partitions, daily aggregates and a cumulative user table');
  }

  /* ── change: royalties with auditable per-play attribution ─────────────── */
  if (view === 'change') {
    const sp = tableCard(20, 30, { name: 'track_rights_split', icon: 'scale', tone: 'violet', w: 330, delay: 0,
      cols: [
        { name: 'track_id', type: 'bigint', key: true },
        { name: 'holder_id', type: 'bigint', key: true },
        { name: 'share', type: 'decimal' },
        { name: 'valid_from', type: 'date', key: true },
        { name: 'valid_to', type: 'date' },
      ] });
    const sv = tableCard(20, 270, { name: 'T2 splits', icon: 'layers', tone: 'violet', w: 330, delay: 0.2,
      cols: [
        { name: 'v1 · Nova 70% · Kito 30%', type: '→ Mar 15', hot: true },
        { name: 'v2 · Nova 60% · Kito 40%', type: 'Mar 15 → ∞' },
      ] });
    const fa = tableCard(375, 30, { name: 'fct_play_allocation', icon: 'scroll', tone: 'amber', w: 310, delay: 0.35,
      cols: [
        { name: 'play_id', type: 'string', fk: true },
        { name: 'holder_id', type: 'bigint', fk: true },
        { name: 'share', type: 'decimal' },
        { name: 'split_version', type: 'int', hot: true },
        { name: 'rule_version', type: 'int', hot: true },
      ] });
    const ar = tableCard(375, 270, { name: 'allocations · Mar 1', icon: 'listOrdered', tone: 'slate', w: 310, delay: 0.5,
      cols: [
        { name: 'p3 · Nova', type: '0.7 · v1' },
        { name: 'p3 · Kito', type: '0.3 · v1' },
        { name: 'p4 · Nova', type: '0.7 · v1' },
        { name: 'p4 · Kito', type: '0.3 · v1' },
      ] });
    const st = tableCard(710, 30, { name: 'T2 statement · Mar 1', icon: 'scale', tone: 'green', w: 310, delay: 0.65,
      cols: [
        { name: 'Nova', type: '1.4 streams' },
        { name: 'Kito', type: '0.6 streams' },
      ] });
    body += sp.svg + sv.svg + fa.svg + ar.svg + st.svg;
    body += chip(865, 200, 'append-only: fixes are new rows', { icon: 'lock', iconVar: '--amber', w: 300, delay: 0.9 });
    body += chip(865, 242, 'rule v1: ms_played ≥ 30 000', { icon: 'clock', iconVar: '--accent', w: 300, delay: 1.0 });
    body += chip(865, 284, 'statement → rows → play_ids', { icon: 'search', iconVar: '--green', w: 300, delay: 1.1 });
    body += chip(865, 350, 'podcasts: episodes, another playable', { icon: 'play', iconVar: '--violet', w: 300, delay: 1.2 });
    body += caption(VW / 2, 545, 'Every allocated share names its play, its split version and its stream rule, so any statement can be rebuilt exactly.', { delay: 1.4 });
    return done('Royalties: versioned splits and an append-only per-play allocation');
  }

  /* ── quiz ──────────────────────────────────────────────────────────────── */
  if (view === 'quiz') {
    const T = [
      { t: 'Featured artists', s: 'credit fans out through the bridge', c: 'Σ over artists 8, streams 6', ic: 'merge', v: '--violet' },
      { t: 'Country', s: 'stored on the play, not the user', c: 'ben moves: Mar 1 stays US', ic: 'globe', v: '--accent' },
      { t: 'Late plays', s: 'offline plays upload days later', c: 'land in their own play_date', ic: 'clock', v: '--amber' },
      { t: 'Ties', s: 'top N with ties', c: 'RANK ≤ 2 returns 3 rows', ic: 'listOrdered', v: '--green' },
    ];
    T.forEach((q, i) => {
      const x = 40 + (i % 2) * 500, y = 40 + Math.floor(i / 2) * 230;
      body += band(x, y, 460, 200, q.t, { sub: q.s, delay: i * 0.15 });
      body += chip(x + 230, y + 130, q.c, { icon: q.ic, iconVar: q.v, w: 360, delay: 0.4 + i * 0.15 });
    });
    body += caption(VW / 2, 545, 'Streaming follow-ups test credit, place, time and ties.', { delay: 1.2 });
    return done('The four areas interview follow-ups probe');
  }

  /* ── recap ─────────────────────────────────────────────────────────────── */
  body += band(30, 30, 480, 320, 'Strong answer', { sub: 'what the interviewer writes down', delay: 0 });
  body += band(530, 30, 480, 320, 'Weak answer', { sub: 'what costs the round', delay: 0.1 });
  const S = ['defines a stream before counting', 'one play fact at a declared grain', 'bridge for artists, with role', 'aggregates + cumulative users'];
  const W = ['counts raw play events', 'an artist_id column on tracks', 'ROW_NUMBER for top N with ties', 'full-history scans per query'];
  S.forEach((t, i) => { body += chip(270, 120 + i * 56, t, { icon: 'check', iconVar: '--green', w: 400, delay: 0.3 + i * 0.1 }); });
  W.forEach((t, i) => { body += chip(770, 120 + i * 56, t, { icon: 'alert', iconVar: '--red', w: 400, delay: 0.5 + i * 0.1 }); });
  body += label(VW / 2, 392, 'Three mistakes candidates make on this prompt', { strong: true, key: 'mistakes', delay: 0.9 });
  body += chip(VW / 2, 425, '① summing artist streams to get total streams', { icon: 'alert', iconVar: '--amber', w: 470, delay: 1.0 });
  body += chip(VW / 2, 465, '② country taken from the user’s current profile', { icon: 'alert', iconVar: '--amber', w: 470, delay: 1.1 });
  body += chip(VW / 2, 505, '③ rewriting history when the stream rule changes', { icon: 'alert', iconVar: '--amber', w: 470, delay: 1.2 });
  body += caption(VW / 2, 560, 'Clarify “stream” → catalogue OLTP → play fact at a grain → metrics with dedupe, bridge, ties → aggregates → audit.', { delay: 1.4 });
  return done('Rubric: strong versus weak answers and common mistakes');
}
