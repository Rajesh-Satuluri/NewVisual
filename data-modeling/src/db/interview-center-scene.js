/* interview-center-scene.js — the "Interview Center" scene, on the flat schema
   CANVAS (engine/schema2d.js). A Mastery & Review page: one reusable framework
   for product-company data rounds, worked on one product, a fitness-tracking
   app, the way a candidate would put it on the whiteboard.

   Dataset (as of Mon 30 Mar 2026, user-local dates):
     users   101 Ada (signup 2 Mar; free → premium 10 Mar) · 102 Ben (4 Mar)
             103 Chen (10 Mar) · 104 Dee (20 Mar)
     workouts in days 0–13: Ada 4 (3, 5, 8, 12 Mar) · Ben 2 (6, 10 Mar; 18 Mar
             is day 14, outside) · Chen 3 (10, 11, 14 Mar) · Dee: window open
     activation_14d: wk 2 Mar 1/2 = 50% · wk 9 Mar 1/1 = 100% · wk 16 Mar
             immature (signup after 16 Mar) · all mature 2/3 = 67%

   Input: a view-snapshot { view, note }.
   Output: { svg, layer, rail, flows, note } (shell contract).

   Views: 'loop', 'framework', 'oltp', 'star', 'metric', 'scale', 'rubric',
   'mistakes', 'studymap'. Unknown views fall back to 'studymap'. */

import { tableCard, connector, chip, band, caption, assemble, VW } from '../engine/schema2d.js';

const L = (c, i) => ({ x: c.left, y: c.rowCy(i), side: 'left' });
const R = (c, i) => ({ x: c.right, y: c.rowCy(i), side: 'right' });
const SLUG = 'interview-center';

/* the four round types, as data: label, sub, three sample asks, the signal */
const ROUNDS = [
  { lab: 'Product sense', sub: 'metrics · ~45 min', iv: '--accent',
    asks: ['Define activation', 'Which metric moved?', 'Pick a guardrail'], sig: 'defines before measuring' },
  { lab: 'Data modeling', sub: 'OLTP + star · ~45 min', iv: '--violet',
    asks: ['Tables for the app', 'Star at a grain', 'Plan history: SCD?'], sig: 'grain stated first' },
  { lab: 'SQL', sub: 'live coding · ~45 min', iv: '--green',
    asks: ['activation_14d by week', 'Top 3 users per week', 'Longest streak'], sig: 'correct, then readable' },
  { lab: 'Pipeline design', sub: 'loads & scale · ~45 min', iv: '--amber',
    asks: ['Watch syncs 7 days late', 'Rebuild or MERGE?', 'Backfill a new metric'], sig: 'idempotent re-runs' },
];

/* the six framework steps (left rail on the framework view) */
const FRAME = ['1 · Clarify', '2 · Entities & grain', '3 · OLTP schema', '4 · Analytics model', '5 · Metric SQL', '6 · Scale & change'];

export function renderInterviewCenterScene(snap, opts = {}) {
  const view = snap.view || 'studymap';
  let body = '';

  /* ── 0 · the loop: one prompt, four round types ───────────────────────── */
  if (view === 'loop') {
    body += band(30, 26, 980, 84, 'Interviewer', { sub: '“We’re a fitness-tracking app. Model the data, define activation, write the SQL.”', delay: 0 });
    ROUNDS.forEach((r, i) => {
      const x = 30 + i * 248, cx = x + 118;
      body += band(x, 130, 236, 340, r.lab, { sub: r.sub, delay: 0.2 + i * 0.15 });
      r.asks.forEach((a, j) => { body += chip(cx, 206 + j * 46, a, { icon: 'search', iconVar: r.iv, w: 212, delay: 0.5 + i * 0.15 + j * 0.08 }); });
      body += chip(cx, 420, r.sig, { icon: 'check', iconVar: '--green', w: 212, delay: 1.0 + i * 0.15 });
    });
    body += caption(VW / 2, 530, 'One product carries you through every round type: the same tables, the same users, the same metric.', { delay: 1.8 });
    return assemble({ slug: SLUG, aria: 'The interview loop: four round types on one fitness-tracking prompt', body, note: snap.note });
  }

  /* ── 1 · framework steps 1–2: clarify, entities & grain ───────────────── */
  if (view === 'framework') {
    body += band(20, 26, 230, 380, 'Framework', { sub: 'six steps, every prompt', delay: 0 });
    FRAME.forEach((f, i) => {
      body += chip(135, 104 + i * 50, f, { icon: i < 2 ? 'target' : 'listOrdered', iconVar: i < 2 ? '--accent' : '--ink-2', w: 200, delay: 0.2 + i * 0.08 });
    });
    body += band(270, 26, 750, 196, 'Clarify', { sub: 'only questions whose answers change a table', delay: 0.4 });
    const qs = ['What is a workout? manual + watch', 'Which decision? activation, retention', 'Scale: 50 M users, 20 M workouts/day', 'Watches sync late? up to 7 days', 'Which day? the user’s local date', 'History? plan changes matter'];
    qs.forEach((q, i) => { body += chip(i % 2 ? 830 : 460, 100 + Math.floor(i / 2) * 42, q, { icon: 'search', iconVar: '--accent', w: 346, delay: 0.6 + i * 0.08 }); });
    body += band(270, 240, 750, 230, 'Entities & grain', { sub: 'nouns, cardinality, then one sentence for the grain', delay: 0.9 });
    const ents = ['users', 'workouts', 'devices', 'challenges', 'members'];
    ents.forEach((e, i) => { body += chip(345 + i * 150, 316, e, { icon: 'grid', iconVar: '--violet', w: 130, delay: 1.1 + i * 0.06 }); });
    const rels = ['user 1 : N workouts', 'user 1 : N devices', 'user M : N challenges'];
    rels.forEach((r, i) => { body += chip(405 + i * 240, 362, r, { icon: 'merge', iconVar: '--accent', w: 220, delay: 1.4 + i * 0.08 }); });
    body += chip(645, 428, 'grain: one row per workout', { icon: 'target', iconVar: '--green', w: 300, delay: 1.7 });
    body += caption(VW / 2, 530, 'Ten minutes, no SQL yet: a scope you can point at, the nouns, and the grain in one sentence.', { delay: 1.9 });
    return assemble({ slug: SLUG, aria: 'Framework steps 1 and 2: clarifying questions, entities and the grain', body, note: snap.note });
  }

  /* ── 2 · framework step 3: the OLTP schema ────────────────────────────── */
  if (view === 'oltp') {
    const wk = tableCard(20, 30, { name: 'workouts', icon: 'database', tone: 'accent', w: 310, delay: 0, cols: [
      { name: 'workout_id', type: 'bigint', key: true },
      { name: 'user_id', type: 'FK', fk: true },
      { name: 'device_id', type: 'FK · nullable', fk: true },
      { name: 'activity_type', type: 'CHECK (…)' },
      { name: 'started_at', type: 'timestamptz' },
      { name: 'duration_s', type: 'int' },
      { name: 'distance_m', type: 'int' },
      { name: 'sync_id', type: 'UNIQUE w/ device', hot: true },
    ] });
    const us = tableCard(390, 30, { name: 'users', icon: 'app', tone: 'green', w: 250, delay: 0.15, cols: [
      { name: 'user_id', type: 'bigint', key: true },
      { name: 'email', type: 'UNIQUE' },
      { name: 'signup_at', type: 'timestamptz' },
      { name: 'tz', type: 'IANA zone' },
      { name: 'plan', type: 'text' },
    ] });
    const dv = tableCard(730, 30, { name: 'devices', icon: 'server', tone: 'amber', w: 290, delay: 0.3, cols: [
      { name: 'device_id', type: 'bigint', key: true },
      { name: 'user_id', type: 'FK', fk: true },
      { name: 'model', type: 'text' },
      { name: 'paired_at', type: 'timestamptz' },
    ] });
    const cm = tableCard(390, 300, { name: 'challenge_members', icon: 'merge', tone: 'violet', w: 250, delay: 0.45, cols: [
      { name: 'user_id', type: 'PK · FK', key: true },
      { name: 'challenge_id', type: 'PK · FK', key: true },
      { name: 'joined_at', type: 'timestamptz' },
    ] });
    const ch = tableCard(730, 300, { name: 'challenges', icon: 'target', tone: 'rose', w: 290, delay: 0.6, cols: [
      { name: 'challenge_id', type: 'bigint', key: true },
      { name: 'name', type: 'March 100 km' },
      { name: 'starts_on', type: 'date' },
      { name: 'ends_on', type: 'date' },
      { name: 'goal_m', type: '100000' },
    ] });
    body += wk.svg + us.svg + dv.svg + cm.svg + ch.svg;
    body += connector(L(us, 0), R(wk, 1), { from: 'one', to: 'many', delay: 0.9 }).svg;
    body += connector(R(us, 0), L(dv, 1), { from: 'one', to: 'many', delay: 1.0 }).svg;
    body += connector(R(us, 4), R(cm, 0), { from: 'one', to: 'many', bow: 40, delay: 1.1 }).svg;
    body += connector(R(cm, 1), L(ch, 0), { from: 'many', to: 'one', delay: 1.2 }).svg;
    body += chip(175, 378, 'device_id NULL = manual entry', { icon: 'alert', iconVar: '--amber', w: 290, delay: 1.4 });
    body += chip(175, 422, 're-sync → ON CONFLICT DO NOTHING', { icon: 'replay', iconVar: '--green', w: 300, delay: 1.5 });
    body += chip(515, 480, 'one membership per pair', { icon: 'lock', iconVar: '--violet', w: 240, delay: 1.6 });
    body += caption(VW / 2, 560, 'Surrogate keys, FKs on the many side, a junction for M:N, and a natural key that makes sync safe to repeat.', { delay: 1.8 });
    return assemble({ slug: SLUG, aria: 'Framework step 3: the transactional schema for a fitness app', body, note: snap.note });
  }

  /* ── 3 · framework step 4: the analytics star ─────────────────────────── */
  if (view === 'star') {
    const f = tableCard(375, 100, { name: 'fact_workout', icon: 'database', tone: 'accent', w: 290, delay: 0, cols: [
      { name: 'workout_id', type: 'degenerate' },
      { name: 'user_key', type: 'FK', fk: true },
      { name: 'workout_date', type: 'FK · local', fk: true },
      { name: 'activity_key', type: 'FK', fk: true },
      { name: 'duration_s', type: '2700', hot: true },
      { name: 'distance_m', type: '8200', hot: true },
    ] });
    const du = tableCard(30, 40, { name: 'dim_user', icon: 'app', tone: 'green', w: 280, delay: 0.2, cols: [
      { name: 'user_key', type: 'PK', key: true },
      { name: 'user_id', type: 'durable' },
      { name: 'signup_date', type: 'Type 0' },
      { name: 'plan', type: 'Type 2', hot: true },
      { name: 'valid_from', type: 'date' },
      { name: 'valid_to', type: 'date' },
      { name: 'is_current', type: 'bool' },
    ] });
    const dd = tableCard(30, 370, { name: 'dim_date', icon: 'clock', tone: 'violet', w: 280, delay: 0.3, cols: [
      { name: 'date_key', type: 'date', key: true },
      { name: 'week', type: 'date' },
      { name: 'is_weekend', type: 'bool' },
    ] });
    const da = tableCard(730, 100, { name: 'dim_activity', icon: 'gauge', tone: 'amber', w: 280, delay: 0.4, cols: [
      { name: 'activity_key', type: 'PK', key: true },
      { name: 'activity_type', type: 'run · ride · yoga' },
      { name: 'is_cardio', type: 'bool' },
    ] });
    body += f.svg + du.svg + dd.svg + da.svg;
    body += connector(L(f, 1), R(du, 0), { from: 'many', to: 'one', delay: 0.8 }).svg;
    body += connector(L(f, 2), R(dd, 0), { from: 'many', to: 'one', delay: 0.9 }).svg;
    body += connector(R(f, 3), L(da, 0), { from: 'many', to: 'one', delay: 1.0 }).svg;
    body += chip(520, 62, 'grain: one row per workout', { icon: 'target', iconVar: '--violet', w: 260, delay: 1.2 });
    body += chip(520, 372, 'transaction fact', { icon: 'layers', iconVar: '--accent', w: 190, delay: 1.3 });
    body += chip(520, 416, 'partition: workout_date', { icon: 'clock', iconVar: '--amber', w: 240, delay: 1.4 });
    body += chip(870, 300, 'Ada: 2 rows (plan change)', { icon: 'app', iconVar: '--green', w: 250, delay: 1.5 });
    body += caption(VW / 2, 545, 'One row per workout; the user dimension keeps plan history, so each workout joins the version it happened under.', { delay: 1.7 });
    return assemble({ slug: SLUG, aria: 'Framework step 4: a workout fact table with user, date and activity dimensions', body, note: snap.note });
  }

  /* ── 4 · framework step 5: the metric spec, per-user windows, output ──── */
  if (view === 'metric') {
    const spec = tableCard(20, 40, { name: 'activation_14d', icon: 'target', tone: 'accent', w: 310, delay: 0, cols: [
      { name: 'numerator', type: '≥ 3 workouts, d0–13' },
      { name: 'denominator', type: 'new users' },
      { name: 'cohort', type: 'signup week' },
      { name: 'day', type: 'user’s local date' },
      { name: 'maturity', type: 'signup ≤ today − 14' },
    ] });
    const win = tableCard(355, 40, { name: 'first 14 days', icon: 'clock', tone: 'green', w: 330, delay: 0.3, cols: [
      { name: 'Ada · from 2 Mar', type: '4 ✓' },
      { name: 'Ben · from 4 Mar', type: '2 · 18 Mar out' },
      { name: 'Chen · from 10 Mar', type: '3 ✓' },
      { name: 'Dee · from 20 Mar', type: 'window open', ghost: true },
    ] });
    const out = tableCard(710, 40, { name: 'sample output', icon: 'grid', tone: 'violet', w: 310, delay: 0.6, cols: [
      { name: 'wk of 2 Mar', type: '1 / 2 · 50%' },
      { name: 'wk of 9 Mar', type: '1 / 1 · 100%' },
      { name: 'wk of 16 Mar', type: 'immature', ghost: true },
      { name: 'all mature', type: '2 / 3 · 67%' },
    ] });
    body += spec.svg + win.svg + out.svg;
    const traps = ['COUNT(*) counts workouts', 'count users: user_id, not rows', 'inner join drops zero-workout users', 'LEFT JOIN keeps them as zeros', 'immature cohorts drag the rate', 'signup_date ≤ today − 14'];
    traps.forEach((t, i) => { body += chip(i % 2 ? 775 : 265, 330 + Math.floor(i / 2) * 50, t, { icon: i % 2 ? 'check' : 'alert', iconVar: i % 2 ? '--green' : '--amber', w: 420, delay: 0.9 + i * 0.1 }); });
    body += caption(VW / 2, 520, 'Definition first, then SQL: who is in the denominator, which days count, and which cohorts are ready.', { delay: 1.6 });
    return assemble({ slug: SLUG, aria: 'Framework step 5: the activation metric spec, each user’s window, and the output', body, note: snap.note });
  }

  /* ── 5 · framework step 6: scale and change ───────────────────────────── */
  if (view === 'scale') {
    body += band(20, 20, 490, 300, 'Scale: 20 M workouts a day', { sub: 'what changes at 100×', delay: 0 });
    const sc = [['partition fact_workout by date', 'clock', '--amber'], ['heart-rate samples: own table', 'layers', '--accent'], ['late syncs: 7-day lookback', 'replay', '--violet'], ['MERGE on workout_id', 'check', '--green'], ['hot: one global challenge', 'alert', '--red'], ['leaderboard: running totals', 'listOrdered', '--green']];
    sc.forEach(([t, ic, iv], i) => { body += chip(265, 96 + i * 38, t, { icon: ic, iconVar: iv, w: 420, delay: 0.2 + i * 0.08 }); });
    body += band(530, 20, 490, 300, 'Change: a new definition', { sub: '“only workouts of 10 minutes or more”', delay: 0.5 });
    const cg = [['name it activation_14d_v2', 'target', '--accent'], ['keep v1 on old dashboards', 'lock', '--amber'], ['backfill v2 from fact_workout', 'replay', '--violet'], ['one definition, in one place', 'check', '--green']];
    cg.forEach(([t, ic, iv], i) => { body += chip(775, 96 + i * 38, t, { icon: ic, iconVar: iv, w: 420, delay: 0.7 + i * 0.08 }); });
    const agg = tableCard(20, 345, { name: 'agg_user_day', icon: 'grid', tone: 'green', w: 490, delay: 1.0, cols: [
      { name: 'user_id · day', type: '101 · 2026-03-03' },
      { name: 'workouts', type: '1' },
      { name: 'minutes', type: '45' },
    ] });
    const md = tableCard(530, 345, { name: 'metric_definitions', icon: 'scroll', tone: 'amber', w: 490, delay: 1.2, cols: [
      { name: 'activation_14d · v1', type: '≥ 3 workouts' },
      { name: 'activation_14d · v2', type: '≥ 3 of 10+ min' },
      { name: 'owner', type: 'growth analytics' },
    ] });
    body += agg.svg + md.svg;
    body += caption(VW / 2, 540, 'Scale changes the physical design and the load; a definition change gets a version, never a silent overwrite.', { delay: 1.5 });
    return assemble({ slug: SLUG, aria: 'Framework step 6: scale and a changed metric definition', body, note: snap.note });
  }

  /* ── 6 · the rubric: strong vs weak per dimension ─────────────────────── */
  if (view === 'rubric') {
    const rows = [
      ['Clarify', 'scope, assumptions', 'asks what a workout is', 'draws tables at once'],
      ['Model', 'keys, junctions, grain', 'grain said as a sentence', 'one wide table'],
      ['SQL', 'definition, joins, cohorts', 'definition first · mature cohorts', 'COUNT(*) · inner join'],
      ['Scale & change', 'loads, hot spots, versions', 'late data plan · versioned metric', '“add more nodes”'],
      ['Communication', 'thinking aloud', 'checks against the example', 'silent, then a final answer'],
    ];
    body += chip(540, 30, 'strong signal', { icon: 'check', iconVar: '--green', w: 160, delay: 0 });
    body += chip(870, 30, 'weak signal', { icon: 'alert', iconVar: '--red', w: 150, delay: 0.05 });
    rows.forEach(([lab, sub, good, bad], i) => {
      const y = 54 + i * 96;
      body += band(30, y, 980, 84, lab, { sub, delay: 0.1 + i * 0.12 });
      body += chip(540, y + 56, good, { icon: 'check', iconVar: '--green', w: 330, delay: 0.3 + i * 0.12 });
      body += chip(870, y + 56, bad, { icon: 'alert', iconVar: '--red', w: 260, delay: 0.4 + i * 0.12 });
    });
    body += caption(VW / 2, 560, 'Interviewers score signals per dimension; the same schema can earn a strong or a weak note.', { delay: 1.2 });
    return assemble({ slug: SLUG, aria: 'The scoring rubric: strong and weak signals per dimension', body, note: snap.note });
  }

  /* ── 7 · common mistakes paired with fixes ────────────────────────────── */
  if (view === 'mistakes') {
    const pairs = [
      ['drawing before clarifying', 'two minutes of questions, scope written'],
      ['no grain stated', 'one sentence: one row per workout'],
      ['one table for app and analytics', 'OLTP for the app, a star for analysis'],
      ['COUNT(*) after a fan-out join', 'count distinct users, or pre-aggregate'],
      ['young cohorts in the rate', 'only cohorts whose window has closed'],
      ['typing SQL in silence', 'say the definition, then type'],
    ];
    body += chip(240, 34, 'mistake', { icon: 'alert', iconVar: '--red', w: 120, delay: 0 });
    body += chip(790, 34, 'fix', { icon: 'check', iconVar: '--green', w: 90, delay: 0.05 });
    pairs.forEach(([bad, good], i) => {
      const y = 92 + i * 70;
      body += chip(240, y, bad, { icon: 'alert', iconVar: '--red', w: 340, delay: 0.15 + i * 0.12 });
      body += connector({ x: 410, y, side: 'right' }, { x: 580, y, side: 'left' }, { delay: 0.3 + i * 0.12 }).svg;
      body += chip(790, y, good, { icon: 'check', iconVar: '--green', w: 420, delay: 0.4 + i * 0.12 });
    });
    body += caption(VW / 2, 540, 'Every one of these is cheap to avoid once you have seen it: say the fix before the interviewer has to ask.', { delay: 1.3 });
    return assemble({ slug: SLUG, aria: 'Common interview mistakes paired with their fixes', body, note: snap.note });
  }

  /* ── 8 · recap: the study map (and fallback) ──────────────────────────── */
  const MAP = [
    ['Product sense', 'metrics, cohorts, experiments', '--accent',
      ['Retention & Cohorts', 'Funnel Analysis', 'DAU / MAU & Cumulative Tables'],
      ['A/B Experiment Data', 'Case: Social Feed & Likes', 'Case: Music Streaming Plays']],
    ['Data modeling', 'grain, star, history', '--violet',
      ['Declaring the Grain', 'Star Schema', 'SCD Types 0–7'],
      ['Associative Entities', 'Case: Home-Rental Marketplace', 'Case: E-commerce Orders']],
    ['SQL', 'windows, sessions, local days', '--green',
      ['SQL Patterns on the Model', 'Sessionization', 'Time Zones & Timestamps'],
      ['Star-Schema Query Lab', 'Case: Ride-Sharing Trips', 'Case: Chat & Messaging']],
    ['Pipeline design', 'late data, CDC, hot keys', '--amber',
      ['Late Data & Idempotent Loads', 'Change Data Capture Modeling', 'Partitioning for Scale'],
      ['Hot Keys & Write Sharding', 'Case: Payments Platform', 'Case: Ad Clicks & Attribution']],
  ];
  MAP.forEach(([lab, sub, iv, row1, row2], k) => {
    const y = 18 + k * 134;
    body += band(30, y, 980, 124, lab, { sub, delay: k * 0.15 });
    [...row1, ...row2].forEach((t, j) => {
      const isCase = t.startsWith('Case:');
      body += chip(200 + (j % 3) * 320, y + 68 + Math.floor(j / 3) * 36, t, { icon: isCase ? 'target' : 'book', iconVar: isCase ? '--amber' : iv, w: 300, delay: k * 0.15 + 0.2 + j * 0.04 });
    });
  });
  body += caption(VW / 2, 582, 'Book: a lesson to re-read · target: a case study to play as a timed mock.', { delay: 1.2 });
  return assemble({ slug: SLUG, aria: 'Study map: lessons and case studies for each round type', body, note: snap.note });
}
