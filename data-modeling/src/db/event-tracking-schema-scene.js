/* event-tracking-schema-scene.js — "Event & Telemetry Schemas" on the flat schema
   canvas (engine/schema2d.js). The running example is a photo-sharing app: user
   101 on device d-9f2 likes photo p77 from the feed, uploads a photo, comments.
   Cards hold sample values (row name = field or event, row type = value).

   Views: 'anatomy', 'taxonomy', 'envelope', 'shapes', 'time', 'identity',
   'pipeline', 'feature', 'recap'. Unknown → recap. */

import { tableCard, connector, chip, caption, assemble, VW } from '../engine/schema2d.js';

const SLUG = 'event-tracking-schema';

/* the one event every step comes back to */
const ANATOMY = [
  { name: 'event_id', type: 'e7f3-…-a1', key: true },
  { name: 'event_name', type: 'photo_liked' },
  { name: 'user_id', type: '101' },
  { name: 'device_id', type: 'd-9f2' },
  { name: 'client_ts', type: '20:14:03' },
  { name: 'server_ts', type: '20:14:05' },
  { name: 'platform', type: 'ios · 8.2.0' },
  { name: 'properties', type: '{photo_id: p77, source: feed}' },
];

const ENVELOPE = [
  { name: 'event_id', type: 'string', key: true },
  { name: 'event_name', type: 'string' },
  { name: 'user_id', type: 'int64' },
  { name: 'device_id', type: 'string' },
  { name: 'session_id', type: 'string' },
  { name: 'client_ts', type: 'timestamp' },
  { name: 'server_ts', type: 'timestamp' },
  { name: 'platform', type: 'string' },
  { name: 'app_version', type: 'string' },
];

export function renderEventTrackingSchemaScene(snap) {
  const view = snap.view || 'recap';
  let body = '';

  /* ── anatomy: one event, who / what / when / where ─────────────────────── */
  if (view === 'anatomy') {
    const ev = tableCard(330, 96, { name: 'one event', icon: 'bolt', tone: 'accent', cols: ANATOMY, w: 410, delay: 0 });
    body += ev.svg;
    body += chip(178, ev.rowCy(0), 'unique id', { icon: 'key', iconVar: '--amber', w: 124, delay: 0.8 });
    body += chip(178, ev.rowCy(1), 'what happened', { icon: 'target', iconVar: '--accent', w: 150, delay: 0.9 });
    body += chip(178, ev.rowCy(2.5), 'who did it', { icon: 'app', iconVar: '--green', w: 130, delay: 1.0 });
    body += chip(880, ev.rowCy(4.5), 'when', { icon: 'clock', iconVar: '--violet', w: 90, delay: 1.1 });
    body += chip(880, ev.rowCy(6), 'where · context', { icon: 'globe', iconVar: '--amber', w: 170, delay: 1.2 });
    body += chip(880, ev.rowCy(7), 'event details', { icon: 'listOrdered', iconVar: '--accent', w: 150, delay: 1.3 });
    body += caption(VW / 2, ev.bottom + 50, 'An analytics event is an immutable record: who did what, when, where, and in what context.', { delay: 1.5 });
    return assemble({ slug: SLUG, aria: 'The anatomy of one analytics event', body, note: snap.note });
  }

  /* ── taxonomy: a tracking plan with object_action names ────────────────── */
  if (view === 'taxonomy') {
    const plan = tableCard(40, 120, { name: 'tracking_plan', icon: 'book', tone: 'green', w: 470, delay: 0,
      cols: [
        { name: 'app_opened', type: 'launch_type' },
        { name: 'photo_uploaded', type: 'photo_id, filter, size_kb' },
        { name: 'photo_liked', type: 'photo_id, source' },
        { name: 'comment_posted', type: 'photo_id, comment_len' },
        { name: 'profile_viewed', type: 'profile_id, source' },
      ] });
    const bad = tableCard(640, 136, { name: 'ad-hoc names', icon: 'alert', tone: 'rose', w: 340, delay: 0.3,
      cols: [
        { name: 'click', type: 'which click?' },
        { name: 'LikeTapped', type: 'casing' },
        { name: 'photo_like', type: 'second name' },
        { name: 'liked_photo_v2', type: 'version' },
      ] });
    body += plan.svg + bad.svg;
    body += chip(plan.cx, plan.top - 34, 'object_action · past tense · snake_case', { icon: 'check', iconVar: '--green', w: 360, delay: 0.9 });
    body += chip(bad.cx, bad.top - 34, 'one action, four names', { icon: 'alert', iconVar: '--red', w: 230, delay: 1.0 });
    body += chip(plan.cx, plan.bottom + 36, 'each event: owner · properties · trigger', { icon: 'listOrdered', iconVar: '--accent', w: 360, delay: 1.1 });
    body += caption(VW / 2, 520, 'A small, governed vocabulary of events beats hundreds of one-off names nobody can find or trust.', { delay: 1.4 });
    return assemble({ slug: SLUG, aria: 'A tracking plan with consistent event names next to ad-hoc names', body, note: snap.note });
  }

  /* ── envelope: fixed columns for every event, properties per event ─────── */
  if (view === 'envelope') {
    const env = tableCard(60, 112, { name: 'envelope', icon: 'layers', tone: 'accent', cols: ENVELOPE, w: 300, delay: 0 });
    const p1 = tableCard(640, 70, { name: 'photo_liked', icon: 'bolt', tone: 'amber', w: 320, delay: 0.4,
      cols: [{ name: 'photo_id', type: 'string' }, { name: 'source', type: 'feed | profile' }] });
    const p2 = tableCard(640, p1.bottom + 22, { name: 'photo_uploaded', icon: 'bolt', tone: 'amber', w: 320, delay: 0.55,
      cols: [{ name: 'photo_id', type: 'string' }, { name: 'filter', type: 'string' }, { name: 'size_kb', type: 'int64' }] });
    const p3 = tableCard(640, p2.bottom + 22, { name: 'comment_posted', icon: 'bolt', tone: 'amber', w: 320, delay: 0.7,
      cols: [{ name: 'photo_id', type: 'string' }, { name: 'comment_len', type: 'int64' }] });
    body += env.svg + p1.svg + p2.svg + p3.svg;
    body += connector({ x: env.right, y: env.rowCy(1), side: 'right' }, { x: p1.left, y: p1.headCy, side: 'left' }, { delay: 0.9 }).svg;
    body += connector({ x: env.right, y: env.rowCy(1), side: 'right' }, { x: p2.left, y: p2.headCy, side: 'left' }, { label: 'event_name picks', delay: 1.0 }).svg;
    body += connector({ x: env.right, y: env.rowCy(1), side: 'right' }, { x: p3.left, y: p3.headCy, side: 'left' }, { delay: 1.1 }).svg;
    body += chip(env.cx, env.top - 32, 'same on every event', { icon: 'layers', iconVar: '--accent', w: 210, delay: 1.2 });
    body += caption(VW / 2, 560, 'The envelope is shared and stable; the properties vary by event_name and evolve with the product.', { delay: 1.4 });
    return assemble({ slug: SLUG, aria: 'A fixed event envelope and per-event properties', body, note: snap.note });
  }

  /* ── shapes: wide columns vs JSON column vs per-event tables ───────────── */
  if (view === 'shapes') {
    const wide = tableCard(24, 100, { name: 'events_wide', icon: 'grid', tone: 'amber', w: 310, delay: 0,
      cols: [
        { name: 'event_name', type: 'string' },
        { name: 'user_id', type: 'int64' },
        { name: 'event_ts', type: 'timestamp' },
        { name: 'photo_id', type: 'NULL often', hot: true },
        { name: 'source', type: 'NULL often', hot: true },
        { name: 'filter', type: 'NULL often', hot: true },
        { name: 'size_kb', type: 'NULL often', hot: true },
        { name: 'comment_len', type: 'NULL often', hot: true },
      ] });
    const json = tableCard(365, 100, { name: 'events_json', icon: 'file', tone: 'accent', w: 310, delay: 0.25,
      cols: [
        { name: 'event_name', type: 'string' },
        { name: 'user_id', type: 'int64' },
        { name: 'event_ts', type: 'timestamp' },
        { name: 'properties', type: 'JSON', hot: true },
      ] });
    const t1 = tableCard(706, 100, { name: 'photo_liked', icon: 'bolt', tone: 'violet', w: 310, delay: 0.5,
      cols: [
        { name: 'user_id', type: 'int64' },
        { name: 'event_ts', type: 'timestamp' },
        { name: 'photo_id', type: 'string' },
      ] });
    const t2 = tableCard(706, t1.bottom + 18, { name: 'photo_uploaded', icon: 'bolt', tone: 'violet', w: 310, delay: 0.65,
      cols: [
        { name: 'user_id', type: 'int64' },
        { name: 'event_ts', type: 'timestamp' },
        { name: 'size_kb', type: 'int64' },
      ] });
    body += wide.svg + json.svg + t1.svg + t2.svg;
    body += chip(wide.cx, 456, 'new property = ALTER', { icon: 'alert', iconVar: '--amber', w: 220, delay: 1.0 });
    body += chip(json.cx, 316, 'parse + cast at query time', { icon: 'search', iconVar: '--accent', w: 260, delay: 1.1 });
    body += chip(t1.cx, 456, 'funnel = UNION of tables', { icon: 'merge', iconVar: '--violet', w: 250, delay: 1.2 });
    body += caption(VW / 2, 520, 'Most teams land on a hybrid: a fixed envelope, a JSON column for the long tail, hot properties promoted to typed columns.', { delay: 1.4 });
    return assemble({ slug: SLUG, aria: 'Three physical shapes for an events table', body, note: snap.note });
  }

  /* ── time: duplicates, clock skew, late arrivals ───────────────────────── */
  if (view === 'time') {
    const raw = tableCard(60, 130, { name: 'raw_events', icon: 'download', tone: 'slate', w: 520, delay: 0,
      cols: [
        { name: 'e1 · photo_liked', type: 'client 20:14:03 · server 20:14:05' },
        { name: 'e1 · photo_liked', type: 'client 20:14:03 · server 20:14:09', hot: true },
        { name: 'e2 · comment_posted', type: 'client 21:20:10 · server 20:16:02', hot: true },
        { name: 'e3 · photo_liked', type: 'client 08:45:00 · server next day', hot: true },
      ] });
    body += raw.svg;
    body += chip(820, raw.rowCy(1), 'retry → same event_id', { icon: 'replay', iconVar: '--amber', w: 230, delay: 0.8 });
    body += chip(820, raw.rowCy(2), 'phone clock 64 min fast', { icon: 'clock', iconVar: '--red', w: 240, delay: 1.0 });
    body += chip(820, raw.rowCy(3), 'offline · sent a day later', { icon: 'download', iconVar: '--violet', w: 250, delay: 1.2 });
    body += chip(VW / 2, raw.bottom + 50, 'QUALIFY ROW_NUMBER() OVER (PARTITION BY event_id ORDER BY server_ts) = 1', { icon: 'check', iconVar: '--green', w: 640, delay: 1.4 });
    body += caption(VW / 2, raw.bottom + 110, 'Client time says when it happened but can lie; server time is trustworthy but late. Keep both, dedupe on event_id.', { delay: 1.6 });
    return assemble({ slug: SLUG, aria: 'Duplicate, clock-skewed and late events in a raw event log', body, note: snap.note });
  }

  /* ── identity: anonymous device events stitched to a user ──────────────── */
  if (view === 'identity') {
    const ev = tableCard(24, 150, { name: 'events', icon: 'bolt', tone: 'slate', w: 330, delay: 0,
      cols: [
        { name: '08:02 app_opened', type: 'd-9f2 · —' },
        { name: '08:10 photo_liked', type: 'd-9f2 · —' },
        { name: '08:21 photo_uploaded', type: 'd-9f2 · 101', hot: true },
      ] });
    const map = tableCard(420, 134, { name: 'identity_map', icon: 'key', tone: 'amber', w: 220, delay: 0.4,
      cols: [
        { name: 'd-9f2', type: '→ 101', key: true },
        { name: 'd-4c1', type: '→ 101', key: true },
        { name: 'd-77a', type: '→ 102', key: true },
      ] });
    const st = tableCard(706, 150, { name: 'stitched', icon: 'merge', tone: 'green', w: 310, delay: 0.8,
      cols: [
        { name: '08:02 app_opened', type: 'user 101' },
        { name: '08:10 photo_liked', type: 'user 101' },
        { name: '08:21 photo_uploaded', type: 'user 101' },
      ] });
    body += ev.svg + map.svg + st.svg;
    body += connector({ x: ev.right, y: ev.rowCy(2), side: 'right' }, { x: map.left, y: map.rowCy(0), side: 'left' }, { label: 'login links', delay: 1.0 }).svg;
    body += connector({ x: map.right, y: map.rowCy(0), side: 'right' }, { x: st.left, y: st.rowCy(1), side: 'left' }, { delay: 1.2 }).svg;
    body += chip(ev.cx, ev.top - 32, 'anonymous until login', { icon: 'app', iconVar: '--ink-2', w: 220, delay: 1.3 });
    body += chip(map.cx, map.bottom + 34, 'web d-4c1: same person', { icon: 'globe', iconVar: '--amber', w: 230, delay: 1.4 });
    body += caption(VW / 2, 470, 'Pre-login events carry only device_id. An identity map resolves every device to a user, so the funnel starts at app_opened.', { delay: 1.6 });
    return assemble({ slug: SLUG, aria: 'Stitching anonymous device events to a known user', body, note: snap.note });
  }

  /* ── pipeline: raw landing table → cleaned, partitioned fact_events ────── */
  if (view === 'pipeline') {
    const raw = tableCard(24, 140, { name: 'raw_events', icon: 'download', tone: 'slate', w: 250, delay: 0,
      cols: [
        { name: 'payload', type: 'JSON' },
        { name: 'received_at', type: 'timestamp' },
        { name: 'ingest_date', type: 'date' },
      ] });
    const fact = tableCard(690, 96, { name: 'fact_events', icon: 'database', tone: 'accent', w: 326, delay: 0.6,
      cols: [
        { name: 'event_id', type: 'string', key: true },
        { name: 'event_date', type: 'PARTITION', hot: true },
        { name: 'event_name', type: 'CLUSTER 1', hot: true },
        { name: 'user_id', type: 'CLUSTER 2', hot: true },
        { name: 'event_ts', type: 'timestamp' },
        { name: 'device_id', type: 'string' },
        { name: 'photo_id', type: 'promoted' },
        { name: 'properties', type: 'JSON' },
      ] });
    body += raw.svg + fact.svg;
    body += chip(482, 150, 'dedupe on event_id', { icon: 'check', iconVar: '--green', w: 220, delay: 0.9 });
    body += chip(482, 196, 'parse + cast types', { icon: 'sliders', iconVar: '--accent', w: 220, delay: 1.0 });
    body += chip(482, 242, 'stitch identity', { icon: 'merge', iconVar: '--amber', w: 220, delay: 1.1 });
    body += chip(482, 288, 'pick event time', { icon: 'clock', iconVar: '--violet', w: 220, delay: 1.2 });
    body += connector({ x: raw.right, y: raw.rowCy(0), side: 'right' }, { x: fact.left, y: fact.rowCy(0), side: 'left' }, { delay: 0.7 }).svg;
    body += chip(raw.cx, raw.bottom + 36, 'append-only · never edited', { icon: 'lock', iconVar: '--ink-2', w: 250, delay: 1.3 });
    body += caption(VW / 2, 540, 'Land everything raw, then build one clean fact_events: pruned by date, clustered by event_name then user_id.', { delay: 1.5 });
    return assemble({ slug: SLUG, aria: 'Raw events cleaned into a partitioned, clustered fact table', body, note: snap.note });
  }

  /* ── feature: metrics first, then the events that compute them ─────────── */
  if (view === 'feature') {
    const m = tableCard(24, 130, { name: 'success metrics', icon: 'target', tone: 'green', w: 330, delay: 0,
      cols: [
        { name: 'adoption', type: 'savers / DAU' },
        { name: 'depth', type: 'saves per saver' },
        { name: 'return', type: 'collection views' },
        { name: 'guardrail', type: 'likes per DAU' },
      ] });
    const e = tableCard(560, 114, { name: 'events to log', icon: 'bolt', tone: 'accent', w: 456, delay: 0.5,
      cols: [
        { name: 'save_button_shown', type: 'photo_id, surface' },
        { name: 'photo_saved', type: 'photo_id, collection_id, source' },
        { name: 'collection_created', type: 'collection_id' },
        { name: 'collection_viewed', type: 'collection_id, entry' },
        { name: 'photo_liked', type: 'exists already' },
      ] });
    body += m.svg + e.svg;
    body += connector({ x: m.right, y: m.rowCy(0), side: 'right' }, { x: e.left, y: e.rowCy(1), side: 'left' }, { delay: 0.9 }).svg;
    body += connector({ x: m.right, y: m.rowCy(2), side: 'right' }, { x: e.left, y: e.rowCy(3), side: 'left' }, { delay: 1.0 }).svg;
    body += connector({ x: m.right, y: m.rowCy(3), side: 'right' }, { x: e.left, y: e.rowCy(4), side: 'left' }, { delay: 1.1 }).svg;
    body += chip(m.cx, m.top - 34, 'feature: save to collection', { icon: 'folder', iconVar: '--green', w: 270, delay: 1.2 });
    body += chip(e.cx, e.bottom + 36, 'exposure event = the denominator', { icon: 'search', iconVar: '--accent', w: 320, delay: 1.3 });
    body += caption(VW / 2, 520, 'Work backwards: name the metric, then the event and properties that compute it, then who fires it and when.', { delay: 1.5 });
    return assemble({ slug: SLUG, aria: 'Success metrics mapped to the events that compute them', body, note: snap.note });
  }

  /* ── recap ─────────────────────────────────────────────────────────────── */
  const env = tableCard(60, 96, { name: 'fact_events', icon: 'database', tone: 'accent', w: 330, delay: 0,
    cols: [
      { name: 'event_id', type: 'dedupe key', key: true },
      { name: 'event_name', type: 'object_action' },
      { name: 'user_id', type: 'stitched' },
      { name: 'device_id', type: 'anonymous id' },
      { name: 'event_ts', type: 'client + server' },
      { name: 'event_date', type: 'PARTITION' },
      { name: 'properties', type: 'JSON + promoted' },
    ] });
  body += env.svg;
  body += chip(720, 130, 'named from a tracking plan', { icon: 'book', iconVar: '--green', w: 290, delay: 0.6 });
  body += chip(720, 186, 'fixed envelope + flexible properties', { icon: 'layers', iconVar: '--accent', w: 340, delay: 0.7 });
  body += chip(720, 242, 'dedupe · two clocks · identity map', { icon: 'check', iconVar: '--amber', w: 330, delay: 0.8 });
  body += chip(720, 298, 'partition by date, cluster by name', { icon: 'grid', iconVar: '--violet', w: 330, delay: 0.9 });
  body += chip(720, 354, 'logged backwards from the metric', { icon: 'target', iconVar: '--green', w: 320, delay: 1.0 });
  body += caption(VW / 2, 520, 'Every later lesson in this section (sessions, active users, funnels, cohorts) is a query over this one table.', { delay: 1.3 });
  return assemble({ slug: SLUG, aria: 'Summary of a well-designed event table', body, note: snap.note });
}
