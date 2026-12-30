/* case-ad-attribution-scene.js — "Case: Ad Clicks & Attribution" on the flat
   schema canvas (engine/schema2d.js).

   One story. Advertiser adv_3 Trailhead Gear reports in America/Los_Angeles
   (PDT, UTC−7, after DST began on 8 March 2026). Two campaigns:
     c_10 Spring Boots (ad_1001, CPC $0.80) · c_11 Rain Jackets (ad_1101, CPC $1.20)
   Impressions, 10 March 2026 UTC:
     imp_1 ada c_10 09:00 · imp_2 ben c_10 09:05 · imp_3 cy c_10 09:10
     imp_4 dee c_10 09:20 · imp_5 ada c_11 10:00 · imp_6 ben c_11 10:02
     imp_7 ada c_10 16:00 · imp_8 eve c_10 06:30 (= 9 Mar 23:30 PDT)
   Clicks: clk_1 ada imp_1 09:01 · clk_2 ada imp_1 09:01 +1 s (duplicate)
     clk_3 ben imp_2 09:06 · clk_4 no impression 09:30 (invalid)
     clk_5 ada imp_5 c_11 10:01 · clk_6 dee imp_4 09:21
   Conversions: cv_1 ada 12 Mar 15:00 → clk_5 (c_11)
     cv_2 dee 13 Mar 18:00 (arrives 16 Mar) → clk_6 (c_10)
     cv_3 ben 20 Mar 08:00 → none (9 d 22 h after clk_3) · cv_4 cy → none (no click)
   c_10, 10 Mar (LA): 5 impressions, 3 valid clicks, CTR 60%, spend $2.40,
   1 conversion, CPA $2.40. UTC day: 6 impressions, CTR 50%.
   c_11: 2 impressions, 1 click, $1.20, 1 conversion, CPA $1.20.

   Views: 'prompt', 'entities', 'oltp', 'star', 'dedup', 'attrib', 'ctr',
   'scale', 'privacy', 'quiz', 'recap'. Unknown → recap. */

import { tableCard, connector, chip, band, caption, assemble, VW } from '../engine/schema2d.js';

const SLUG = 'case-ad-attribution';
const done = (aria, body, note) => assemble({ slug: SLUG, aria, body, note });
const link = (a, ai, b, bi, o = {}) => connector({ x: a.right, y: a.rowCy(ai), side: 'right' }, { x: b.left, y: b.rowCy(bi), side: 'left' }, o).svg;

export function renderCaseAdAttributionScene(snap) {
  const view = snap.view || 'recap';
  let body = '';

  /* ── prompt ─────────────────────────────────────────────────────────────── */
  if (view === 'prompt') {
    body += band(30, 24, 980, 92, 'The prompt', { sub: '“Design the data model for an ads platform. Then: CTR and cost per acquisition per campaign per day, with last-click attribution.”', delay: 0 });
    body += band(30, 140, 480, 350, 'Clarifying questions', { delay: 0.2 });
    body += band(530, 140, 480, 350, 'Agreed assumptions', { delay: 0.3 });
    const qa = [
      ['How many impressions and clicks?', '200 M impressions, 2 M clicks / day', 'gauge'],
      ['How are advertisers billed?', 'per click (CPC), exact to the micro', 'scale'],
      ['Which attribution rule?', 'last click within 7 days', 'target'],
      ['How do conversions reach us?', 'advertiser pixel / server call, late', 'clock'],
      ['Which day, which time zone?', 'the advertiser’s reporting zone', 'globe'],
      ['How fresh must reports be?', 'budgets: seconds · reports: hourly', 'bolt'],
    ];
    qa.forEach(([q, a, ic], i) => {
      const y = 196 + i * 48;
      body += chip(270, y, q, { icon: 'search', iconVar: '--accent', w: 440, delay: 0.4 + i * 0.08 });
      body += chip(770, y, a, { icon: ic, iconVar: '--green', w: 440, delay: 0.5 + i * 0.08 });
    });
    body += caption(VW / 2, 535, 'Advertiser adv_3 Trailhead Gear (Los Angeles): campaigns c_10 Spring Boots and c_11 Rain Jackets, 10 March 2026.', { delay: 1.2 });
    return done('The ads interview prompt, clarifying questions and agreed assumptions', body, snap.note);
  }

  /* ── entities ───────────────────────────────────────────────────────────── */
  if (view === 'entities') {
    const ad = tableCard(30, 40, { name: 'advertisers', icon: 'home', tone: 'slate', w: 220, delay: 0,
      cols: [{ name: 'id', type: 'adv_3', key: true }] });
    const ca = tableCard(290, 40, { name: 'campaigns', icon: 'target', tone: 'accent', w: 220, delay: 0.1,
      cols: [{ name: 'id', type: 'c_10', key: true }, { name: 'advertiser_id', type: 'adv_3', fk: true }] });
    const ag = tableCard(550, 40, { name: 'ad_groups', icon: 'layers', tone: 'accent', w: 210, delay: 0.2,
      cols: [{ name: 'id', type: 'ag_100', key: true }, { name: 'campaign_id', type: 'c_10', fk: true }] });
    const a = tableCard(800, 40, { name: 'ads', icon: 'app', tone: 'accent', w: 210, delay: 0.3,
      cols: [{ name: 'id', type: 'ad_1001', key: true }, { name: 'ad_group_id', type: 'ag_100', fk: true }] });
    body += ad.svg + ca.svg + ag.svg + a.svg;
    body += link(ad, 0, ca, 1, { from: 'one', to: 'many', delay: 0.5 });
    body += link(ca, 0, ag, 1, { from: 'one', to: 'many', delay: 0.55 });
    body += link(ag, 0, a, 1, { from: 'one', to: 'many', delay: 0.6 });
    const im = tableCard(30, 230, { name: 'impressions', icon: 'search', tone: 'violet', w: 300, delay: 0.5,
      cols: [{ name: 'impression_id', type: 'imp_1', key: true }, { name: 'ad_id', type: 'ad_1001', fk: true }] });
    const cl = tableCard(370, 230, { name: 'clicks', icon: 'target', tone: 'amber', w: 300, delay: 0.6,
      cols: [{ name: 'click_id', type: 'clk_1', key: true }, { name: 'impression_id', type: 'imp_1', fk: true }] });
    const cv = tableCard(710, 230, { name: 'conversions', icon: 'check', tone: 'green', w: 300, delay: 0.7,
      cols: [{ name: 'conv_id', type: 'cv_1', key: true }, { name: 'user_id', type: 'ada' }] });
    body += im.svg + cl.svg + cv.svg;
    body += link(im, 0, cl, 1, { from: 'one', to: 'many', delay: 0.9 });
    body += chip(860, 375, 'joined by user + time', { icon: 'clock', iconVar: '--amber', w: 230, delay: 1.0 });
    body += chip(270, 420, 'ad server: active ads + bids, every request', { icon: 'bolt', iconVar: '--amber', w: 460, delay: 1.1 });
    body += chip(770, 420, 'pacing: spend so far, within seconds', { icon: 'gauge', iconVar: '--accent', w: 460, delay: 1.15 });
    body += chip(270, 470, 'advertiser UI: edit campaigns (rare writes)', { icon: 'app', iconVar: '--ink-2', w: 460, delay: 1.2 });
    body += chip(770, 470, 'reports: metrics per campaign per day', { icon: 'grid', iconVar: '--violet', w: 460, delay: 1.25 });
    body += caption(VW / 2, 545, 'Config is a small hierarchy. Events are a firehose: impressions → clicks by id; conversions only by user and time.', { delay: 1.4 });
    return done('Ads entities: the campaign hierarchy and the event chain', body, snap.note);
  }

  /* ── oltp: config tables vs event log ──────────────────────────────────── */
  if (view === 'oltp') {
    const ad = tableCard(30, 24, { name: 'advertisers', icon: 'home', tone: 'slate', w: 300, delay: 0,
      cols: [
        { name: 'id', type: 'text', key: true },
        { name: 'time_zone', type: 'text', hot: true },
        { name: 'currency', type: 'char(3)' },
      ] });
    const ca = tableCard(30, 200, { name: 'campaigns', icon: 'target', tone: 'accent', w: 300, delay: 0.15,
      cols: [
        { name: 'id', type: 'text', key: true },
        { name: 'advertiser_id', type: 'text', fk: true },
        { name: 'status', type: 'text' },
        { name: 'daily_budget_micros', type: 'bigint' },
      ] });
    const ag = tableCard(370, 24, { name: 'ad_groups', icon: 'layers', tone: 'accent', w: 300, delay: 0.3,
      cols: [
        { name: 'id', type: 'text', key: true },
        { name: 'campaign_id', type: 'text', fk: true },
        { name: 'bid_micros', type: 'bigint', hot: true },
        { name: 'targeting', type: 'jsonb' },
      ] });
    const a = tableCard(370, 230, { name: 'ads', icon: 'app', tone: 'accent', w: 300, delay: 0.45,
      cols: [
        { name: 'id', type: 'text', key: true },
        { name: 'ad_group_id', type: 'text', fk: true },
        { name: 'creative_url', type: 'text' },
      ] });
    body += ad.svg + ca.svg + ag.svg + a.svg;
    body += connector({ x: ad.right, y: ad.rowCy(0), side: 'right' }, { x: ca.right, y: ca.rowCy(1), side: 'right' }, { bow: 30, from: 'one', to: 'many', delay: 0.6 }).svg;
    body += link(ca, 0, ag, 1, { from: 'one', to: 'many', delay: 0.65 });
    body += connector({ x: ag.right, y: ag.rowCy(0), side: 'right' }, { x: a.right, y: a.rowCy(1), side: 'right' }, { bow: 30, from: 'one', to: 'many', delay: 0.7 }).svg;
    body += band(720, 24, 290, 330, 'Event path', { sub: 'not OLTP rows', delay: 0.5 });
    body += chip(865, 110, 'ad server logs event', { icon: 'bolt', iconVar: '--amber', w: 250, delay: 0.8 });
    body += chip(865, 170, 'stream (Kafka topic)', { icon: 'listOrdered', iconVar: '--accent', w: 250, delay: 0.9 });
    body += chip(865, 230, 'lake: raw events, by hour', { icon: 'database', iconVar: '--violet', w: 250, delay: 1.0 });
    body += chip(865, 290, 'pacing counter per campaign', { icon: 'gauge', iconVar: '--green', w: 250, delay: 1.1 });
    body += chip(VW / 2, 420, 'click row stores cost_micros at click time; never re-derived from today’s bid', { icon: 'key', iconVar: '--amber', w: 640, delay: 1.2 });
    body += chip(VW / 2, 470, 'ad server reads a cached snapshot of active ads, not these tables', { icon: 'search', iconVar: '--accent', w: 640, delay: 1.3 });
    body += caption(VW / 2, 545, 'Thousands of config writes a day go to OLTP; billions of events go to an append-only log.', { delay: 1.5 });
    return done('Campaign configuration tables in OLTP, and the separate event path', body, snap.note);
  }

  /* ── star: facts at declared grains ────────────────────────────────────── */
  if (view === 'star') {
    const fi = tableCard(30, 24, { name: 'fact_impression', icon: 'search', tone: 'violet', w: 310, delay: 0,
      cols: [
        { name: 'impression_id', type: 'degenerate' },
        { name: 'imp_ts', type: 'timestamp' },
        { name: 'campaign_key', type: 'int', fk: true },
        { name: 'ad_key', type: 'int', fk: true },
        { name: 'user_id', type: 'text' },
      ] });
    const fc = tableCard(365, 24, { name: 'fact_click', icon: 'target', tone: 'amber', w: 310, delay: 0.15,
      cols: [
        { name: 'click_id', type: 'degenerate' },
        { name: 'impression_id', type: 'text' },
        { name: 'click_ts', type: 'timestamp' },
        { name: 'cost_micros', type: 'bigint' },
        { name: 'is_valid', type: 'bool', hot: true },
      ] });
    const fv = tableCard(700, 24, { name: 'fact_conversion', icon: 'check', tone: 'green', w: 310, delay: 0.3,
      cols: [
        { name: 'conv_id', type: 'degenerate' },
        { name: 'conv_ts', type: 'timestamp' },
        { name: 'received_at', type: 'timestamp', hot: true },
        { name: 'user_id', type: 'text' },
        { name: 'value_micros', type: 'bigint' },
      ] });
    const dc = tableCard(30, 260, { name: 'dim_campaign', icon: 'target', tone: 'slate', w: 310, delay: 0.45,
      cols: [
        { name: 'campaign_key', type: 'surrogate', key: true },
        { name: 'campaign_id', type: 'c_10' },
        { name: 'name, objective', type: 'SCD 2' },
      ] });
    const da = tableCard(365, 260, { name: 'dim_advertiser', icon: 'home', tone: 'slate', w: 310, delay: 0.55,
      cols: [
        { name: 'advertiser_key', type: 'surrogate', key: true },
        { name: 'time_zone', type: 'America/Los_Angeles' },
      ] });
    body += fi.svg + fc.svg + fv.svg + dc.svg + da.svg;
    body += link(fi, 0, fc, 1, { from: 'one', to: 'many', delay: 0.7 });
    body += chip(855, 290, 'transaction facts, one row per event', { icon: 'target', iconVar: '--amber', w: 300, delay: 0.9 });
    body += chip(855, 340, 'partition by hour (UTC)', { icon: 'layers', iconVar: '--accent', w: 300, delay: 1.0 });
    body += chip(855, 390, 'cluster by advertiser, campaign', { icon: 'grid', iconVar: '--accent', w: 300, delay: 1.1 });
    body += chip(350, 440, 'billing and CTR: exact counts, never sampled', { icon: 'scale', iconVar: '--green', w: 600, delay: 1.2 });
    body += chip(350, 485, 'exploration: 1% sample by hash(user_id)', { icon: 'search', iconVar: '--violet', w: 600, delay: 1.3 });
    body += caption(VW / 2, 545, 'Three event facts, each at its own grain. Clicks point at their impression; conversions don’t point at anything.', { delay: 1.5 });
    return done('Ads analytics model: impression, click and conversion facts with dimensions', body, snap.note);
  }

  /* ── dedup: duplicates and invalid clicks are flagged ──────────────────── */
  if (view === 'dedup') {
    const r = tableCard(30, 24, { name: 'raw clicks · 10 Mar', icon: 'target', tone: 'amber', w: 420, delay: 0,
      cols: [
        { name: 'clk_1 · ada · imp_1', type: '09:01:10 · c_10' },
        { name: 'clk_2 · ada · imp_1', type: '09:01:11 · c_10', hot: true },
        { name: 'clk_3 · ben · imp_2', type: '09:06 · c_10' },
        { name: 'clk_4 · ? · no impression', type: '09:30 · c_10', hot: true },
        { name: 'clk_5 · ada · imp_5', type: '10:01 · c_11' },
        { name: 'clk_6 · dee · imp_4', type: '09:21 · c_10' },
      ] });
    const v = tableCard(520, 24, { name: 'fact_click flags', icon: 'check', tone: 'green', w: 490, delay: 0.4,
      cols: [
        { name: 'clk_1', type: 'valid · $0.80' },
        { name: 'clk_2', type: 'invalid: duplicate · $0' },
        { name: 'clk_3', type: 'valid · $0.80' },
        { name: 'clk_4', type: 'invalid: no impression · $0' },
        { name: 'clk_5', type: 'valid · $1.20' },
        { name: 'clk_6', type: 'valid · $0.80' },
      ] });
    body += r.svg + v.svg;
    body += chip(240, 300, 'rule: one billable click per impression', { icon: 'key', iconVar: '--accent', w: 420, delay: 0.8 });
    body += chip(240, 350, 'rule: a click needs a served impression', { icon: 'alert', iconVar: '--red', w: 420, delay: 0.9 });
    body += chip(240, 400, 'ingest is idempotent on click_id', { icon: 'replay', iconVar: '--violet', w: 420, delay: 1.0 });
    body += chip(765, 300, 'c_10: 5 raw → 3 valid · $4.00 → $2.40', { icon: 'scale', iconVar: '--green', w: 490, delay: 1.1 });
    body += chip(765, 350, 'flag, don’t delete: keep is_valid + reason', { icon: 'check', iconVar: '--green', w: 490, delay: 1.2 });
    body += chip(765, 400, 'found later? post a credit row, never edit', { icon: 'replay', iconVar: '--amber', w: 490, delay: 1.3 });
    body += caption(VW / 2, 545, 'Advertisers pay only for valid clicks. Every filtered click stays in the fact with the reason, for audits and appeals.', { delay: 1.5 });
    return done('Duplicate and invalid clicks flagged in the click fact', body, snap.note);
  }

  /* ── attrib: last click within 7 days ──────────────────────────────────── */
  if (view === 'attrib') {
    const cl = tableCard(30, 24, { name: 'valid_clicks', icon: 'target', tone: 'amber', w: 310, delay: 0,
      cols: [
        { name: 'clk_1 · ada · c_10', type: '10 Mar 09:01' },
        { name: 'clk_3 · ben · c_10', type: '10 Mar 09:06' },
        { name: 'clk_5 · ada · c_11', type: '10 Mar 10:01' },
        { name: 'clk_6 · dee · c_10', type: '10 Mar 09:21' },
      ] });
    const cv = tableCard(365, 24, { name: 'conversions', icon: 'check', tone: 'green', w: 300, delay: 0.2,
      cols: [
        { name: 'cv_1 · ada', type: '12 Mar 15:00' },
        { name: 'cv_2 · dee', type: '13 Mar 18:00' },
        { name: 'cv_3 · ben', type: '20 Mar 08:00' },
        { name: 'cv_4 · cy', type: '11 Mar 12:00' },
      ] });
    const at = tableCard(690, 24, { name: 'attributed', icon: 'merge', tone: 'violet', w: 320, delay: 0.4,
      cols: [
        { name: 'cv_1', type: 'clk_5 → c_11' },
        { name: 'cv_2', type: 'clk_6 → c_10' },
        { name: 'cv_3', type: 'none: 9 d 22 h later', hot: true },
        { name: 'cv_4', type: 'none: no click', hot: true },
      ] });
    body += cl.svg + cv.svg + at.svg;
    body += chip(VW / 2, 260, 'candidates: same advertiser, same user, click in (conv_ts − 7 d, conv_ts]', { icon: 'clock', iconVar: '--accent', w: 640, delay: 0.7 });
    body += chip(VW / 2, 310, 'last click: ROW_NUMBER() … ORDER BY click_ts DESC = 1', { icon: 'listOrdered', iconVar: '--amber', w: 640, delay: 0.8 });
    body += chip(VW / 2, 360, 'Ada: clk_1 (c_10) and clk_5 (c_11) both qualify; clk_5 is later', { icon: 'app', iconVar: '--violet', w: 640, delay: 0.9 });
    body += band(30, 400, 980, 110, 'Multi-touch, for comparison', { sub: 'credit(conv_id, click_id, model, weight): weights sum to 1 per conversion and model', delay: 1.0 });
    body += chip(290, 480, 'last click: c_11 = 1.0', { icon: 'target', iconVar: '--amber', w: 300, delay: 1.1 });
    body += chip(740, 480, 'linear: c_10 = 0.5 · c_11 = 0.5', { icon: 'split', iconVar: '--green', w: 340, delay: 1.2 });
    body += caption(VW / 2, 550, 'cv_3 is outside the window; cv_4 only saw an impression. Last-click credits neither.', { delay: 1.4 });
    return done('Last-click attribution of four conversions within a 7-day window', body, snap.note);
  }

  /* ── ctr: CTR and CPA per campaign per day ─────────────────────────────── */
  if (view === 'ctr') {
    const im = tableCard(30, 24, { name: 'impressions · c_10', icon: 'search', tone: 'violet', w: 330, delay: 0,
      cols: [
        { name: 'imp_1 · 09:00 UTC', type: '10 Mar LA' },
        { name: 'imp_2 · 09:05 UTC', type: '10 Mar LA' },
        { name: 'imp_3 · 09:10 UTC', type: '10 Mar LA' },
        { name: 'imp_4 · 09:20 UTC', type: '10 Mar LA' },
        { name: 'imp_7 · 16:00 UTC', type: '10 Mar LA' },
        { name: 'imp_8 · 06:30 UTC', type: '9 Mar 23:30 LA', hot: true },
      ] });
    const r = tableCard(690, 24, { name: 'c_10 · 10 Mar (LA)', icon: 'grid', tone: 'green', w: 320, delay: 0.4,
      cols: [
        { name: 'impressions', type: '5' },
        { name: 'valid clicks', type: '3' },
        { name: 'CTR', type: '3 / 5 = 60%' },
        { name: 'spend', type: '$2.40' },
        { name: 'conversions', type: '1 (cv_2)' },
        { name: 'CPA', type: '$2.40 / 1 = $2.40' },
      ] });
    body += im.svg + r.svg;
    body += chip(525, 80, 'aggregate each fact', { icon: 'layers', iconVar: '--green', w: 240, delay: 0.6 });
    body += chip(525, 130, 'then join on (campaign, day)', { icon: 'merge', iconVar: '--green', w: 240, delay: 0.7 });
    body += chip(525, 230, 'join first: 5 × 3 = 15 rows', { icon: 'alert', iconVar: '--red', w: 240, delay: 0.8 });
    body += chip(525, 280, 'COUNT(*) 15 · cost $12.00', { icon: 'alert', iconVar: '--red', w: 240, delay: 0.9 });
    body += chip(270, 330, 'UTC day: 6 impressions, CTR 50%', { icon: 'globe', iconVar: '--amber', w: 360, delay: 1.0 });
    body += chip(850, 330, 'before 16 Mar: 0 conversions, CPA —', { icon: 'clock', iconVar: '--amber', w: 320, delay: 1.1 });
    body += chip(VW / 2, 400, 'c_11 · 10 Mar: 2 impressions · 1 click (50%) · $1.20 · 1 conversion → CPA $1.20', { icon: 'grid', iconVar: '--ink-2', w: 680, delay: 1.2 });
    body += caption(VW / 2, 545, 'Days in the advertiser’s zone. Conversions counted on the day of the click they are credited to.', { delay: 1.4 });
    return done('CTR and CPA for campaign c_10 on 10 March, with the fan-out and time-zone traps', body, snap.note);
  }

  /* ── scale: 100× impressions ───────────────────────────────────────────── */
  if (view === 'scale') {
    body += band(30, 24, 310, 300, 'Raw events', { sub: '20 B impressions / day', delay: 0 });
    body += band(365, 24, 310, 300, 'Pre-aggregated', { sub: 'per campaign · hour (UTC)', delay: 0.1 });
    body += band(700, 24, 310, 300, 'Sketches', { sub: 'distinct users, mergeable', delay: 0.2 });
    body += chip(185, 110, '≈ 231,000 / s average', { icon: 'gauge', iconVar: '--red', w: 260, delay: 0.4 });
    body += chip(185, 160, 'kept 30–90 days, cold', { icon: 'database', iconVar: '--ink-2', w: 260, delay: 0.5 });
    body += chip(185, 210, '1% sample for exploration', { icon: 'search', iconVar: '--violet', w: 260, delay: 0.6 });
    body += chip(520, 110, 'agg_campaign_hour', { icon: 'grid', iconVar: '--green', w: 260, delay: 0.7 });
    body += chip(520, 160, '≤ 4.8 M rows / day', { icon: 'layers', iconVar: '--green', w: 260, delay: 0.8 });
    body += chip(520, 210, 'impressions, clicks, cost', { icon: 'scale', iconVar: '--green', w: 260, delay: 0.9 });
    body += chip(855, 110, 'reach_sketch per campaign-day', { icon: 'key', iconVar: '--violet', w: 260, delay: 1.0 });
    body += chip(855, 160, 'HLL p = 14: ≈ 0.8% error', { icon: 'target', iconVar: '--violet', w: 260, delay: 1.1 });
    body += chip(855, 210, 'week = merge 7 sketches', { icon: 'merge', iconVar: '--violet', w: 260, delay: 1.2 });
    body += connector({ x: 340, y: 270, side: 'right' }, { x: 365, y: 270, side: 'left' }, { to: 'one', delay: 1.0 }).svg;
    body += connector({ x: 675, y: 270, side: 'right' }, { x: 700, y: 270, side: 'left' }, { to: 'one', delay: 1.1 }).svg;
    body += chip(VW / 2, 390, 'stream job folds events into minute buckets; late events re-open their bucket', { icon: 'replay', iconVar: '--accent', w: 640, delay: 1.3 });
    body += chip(VW / 2, 440, 'reports read aggregates and sketches, never the raw firehose', { icon: 'check', iconVar: '--green', w: 640, delay: 1.4 });
    body += caption(VW / 2, 545, 'At 100× the raw table is an archive. Sums pre-aggregate; distinct counts become sketches.', { delay: 1.6 });
    return done('Scaling to 100 times the impressions with pre-aggregation and sketches', body, snap.note);
  }

  /* ── privacy: user-level ids go away ───────────────────────────────────── */
  if (view === 'privacy') {
    const fc = tableCard(30, 24, { name: 'fact_click (after)', icon: 'target', tone: 'amber', w: 330, delay: 0,
      cols: [
        { name: 'click_id', type: 'clk_5' },
        { name: 'user_id', type: 'not collected', ghost: true },
        { name: 'campaign_key', type: 'c_11' },
        { name: 'cost_micros', type: '1200000' },
      ] });
    const fv = tableCard(390, 24, { name: 'fact_conversion (after)', icon: 'check', tone: 'green', w: 330, delay: 0.2,
      cols: [
        { name: 'conv_id', type: 'cv_1' },
        { name: 'click_id', type: 'clk_5', hot: true },
        { name: 'attribution_source', type: 'click_id' },
      ] });
    const ag = tableCard(750, 24, { name: 'agg_conversions_api', icon: 'grid', tone: 'violet', w: 260, delay: 0.4,
      cols: [
        { name: 'campaign_id', type: 'c_10' },
        { name: 'day', type: '10 Mar' },
        { name: 'conversions', type: 'noisy' },
      ] });
    body += fc.svg + fv.svg + ag.svg;
    body += link(fc, 0, fv, 1, { from: 'one', to: 'many', delay: 0.6 });
    body += chip(275, 260, 'landing URL carries click_id=clk_5', { icon: 'key', iconVar: '--accent', w: 460, delay: 0.8 });
    body += chip(275, 310, 'advertiser returns it with the conversion', { icon: 'replay', iconVar: '--accent', w: 460, delay: 0.9 });
    body += chip(765, 260, 'cv_4 (view-through) is gone', { icon: 'alert', iconVar: '--red', w: 460, delay: 1.0 });
    body += chip(765, 310, 'cross-device journeys are gone', { icon: 'alert', iconVar: '--red', w: 460, delay: 1.1 });
    body += chip(VW / 2, 380, 'reach: sketches built before ids are dropped, or modeled', { icon: 'target', iconVar: '--violet', w: 640, delay: 1.2 });
    body += chip(VW / 2, 430, 'raw ids, if any: hashed, deleted after N days', { icon: 'trash', iconVar: '--ink-2', w: 640, delay: 1.3 });
    body += caption(VW / 2, 545, 'Attribution moves from “same user” to “same click id”, plus aggregate reports for what can no longer be joined.', { delay: 1.5 });
    return done('Removing user-level ids: click-id attribution and aggregate conversion reports', body, snap.note);
  }

  /* ── quiz ───────────────────────────────────────────────────────────────── */
  if (view === 'quiz') {
    const cards = [
      ['fact_impression', 'search', 'violet', 'join imps to clicks?'],
      ['fact_conversion', 'check', 'green', 'a conversion 3 days late?'],
      ['reach_sketch', 'key', 'violet', 'weekly reach?'],
      ['dim_advertiser', 'home', 'slate', 'which day is imp_8?'],
    ];
    cards.forEach(([n, ic, tone, q], i) => {
      const x = 30 + i * 250;
      body += tableCard(x, 60, { name: n, icon: ic, tone, w: 230, delay: i * 0.12, cols: [{ name: 'follow-up', type: `Q${i + 1}` }] }).svg;
      body += chip(x + 115, 200, q, { icon: 'search', iconVar: '--accent', w: 220, delay: 0.5 + i * 0.12 });
    });
    body += chip(VW / 2, 300, 'answer from the model you drew: name the table, the grain, the rule', { icon: 'target', iconVar: '--green', w: 560, delay: 1.1 });
    body += caption(VW / 2, 545, 'Four follow-ups an interviewer fires once the facts are on the board. Try them below.', { delay: 1.3 });
    return done('Interviewer follow-up questions pinned to the ads model', body, snap.note);
  }

  /* ── recap: rubric ─────────────────────────────────────────────────────── */
  body += band(30, 24, 480, 360, 'Strong answer', { sub: 'what the interviewer writes down', delay: 0 });
  body += band(530, 24, 480, 360, 'Weak answer', { sub: 'what costs the round', delay: 0.1 });
  const strong = ['config in OLTP, events in a log', 'one fact per event, grain stated', 'invalid clicks flagged, not deleted', 'attribution as its own derived table', 'aggregate first, then join; advertiser zone'];
  const weak = ['one wide events table for everything', 'clicks counted raw, bots billed', 'COUNT(*) after joining imps to clicks', 'conversions counted on arrival day', 'COUNT(DISTINCT) over 20 B rows daily'];
  strong.forEach((t, i) => { body += chip(270, 110 + i * 54, t, { icon: 'check', iconVar: '--green', w: 440, delay: 0.3 + i * 0.08 }); });
  weak.forEach((t, i) => { body += chip(770, 110 + i * 54, t, { icon: 'alert', iconVar: '--red', w: 440, delay: 0.4 + i * 0.08 }); });
  body += chip(180, 440, 'mistake 1: fan-out joins', { icon: 'alert', iconVar: '--amber', w: 290, delay: 1.0 });
  body += chip(520, 440, 'mistake 2: UTC days for everyone', { icon: 'alert', iconVar: '--amber', w: 290, delay: 1.1 });
  body += chip(860, 440, 'mistake 3: no plan for late data', { icon: 'alert', iconVar: '--amber', w: 290, delay: 1.2 });
  body += caption(VW / 2, 540, 'Campaign hierarchy in OLTP; impression, click, conversion facts; attribution derived; aggregates and sketches at scale.', { delay: 1.4 });
  return done('Rubric for the ads case: strong versus weak answers and three common mistakes', body, snap.note);
}
