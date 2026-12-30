/* content/sessionization.js — the "Sessionization" lesson, as DATA. Same shape as
   content/star-schema.js. `scene` is a view-snapshot consumed by
   db/sessionization-scene.js.

   Product Analytics Modeling, lesson 2. Sessions are not in the data: they are
   derived from gaps in one user's event stream. Running example: user 101's
   seven events on Mon 2 Mar (08:02, 08:10, 08:21, 09:10, 09:21, 23:50, 00:05),
   gaps 8, 11, 49, 11, 869, 15 minutes → three sessions under a 30-minute rule. */

import { fmt } from '../db/learn-cards.js';

/* inter-event gaps in minutes */
const USERS = {
  u101: { label: 'user 101 · 7 events', gaps: [8, 11, 49, 11, 869, 15] },
  u102: { label: 'user 102 · 20 events', gaps: [2, 3, 1, 4, 12, 2, 45, 3, 6, 2, 25, 1, 1, 95, 4, 8, 35, 2, 3] },
};
/* sessionize a gap list at threshold T (new session when gap > T) */
function sess(gaps, T) {
  const sizes = [1]; let inside = 0;
  for (const g of gaps) {
    if (g > T) sizes.push(1);
    else { sizes[sizes.length - 1]++; inside += g; }
  }
  return { n: sizes.length, events: gaps.length + 1, avgLen: inside / sizes.length, singles: sizes.filter(s => s === 1).length };
}

export const sessionizationLesson = {
  id: 'sessionization',
  title: 'Sessionization',
  group: 'Product Analytics Modeling',
  summary: 'A session is a burst of activity separated by inactivity, and it is not in the data: you derive it. This lesson builds sessions from a user’s event stream with an inactivity-gap rule, written as LAG, a new-session flag and a running SUM, then rolls them into a sessions table. It covers the choice of gap and how it changes the count, midnight and time zones, cross-device users, late events that merge sessions, and session windows in Flink and Spark.',
  minutes: 13,
  level: 'intermediate',
  metrics: ['events', 'sessions', 'gapRule', 'grain'],
  legend: [],
  goals: [
    { text: 'Sessions are derived from gaps; events carry no session end', step: 1 },
    { text: 'Apply an inactivity-gap rule and see how the threshold changes the count', step: 2 },
    { text: 'Compute the gap with LAG and flag new sessions', step: 3 },
    { text: 'Number sessions with a running SUM of the flags', step: 4 },
    { text: 'Roll events up into a sessions table (start, end, events, duration)', step: 5 },
    { text: 'Handle midnight, time zones, devices and late events', step: 6 },
    { text: 'Sessionize a stream with session windows and watermarks', step: 7 },
  ],

  check: {
    q: `To save cost, a nightly job sessionizes each day separately: it reads only <code>WHERE event_date = D</code> and applies the 30-minute rule. What happens to user 101’s <code>23:50 app_opened</code> (Mon) and <code>00:05 photo_liked</code> (Tue)?`,
    answer: 3,
    options: [
      { text: 'They form one 15-minute session, because the gap between them is under 30 minutes.', why: 'That is what should happen, but no single run ever sees both events: Monday’s run stops at 23:59 and Tuesday’s starts at 00:00, so the gap is never computed.' },
      { text: 'The 00:05 event is discarded as late data, leaving a one-event session on Monday.', why: 'A batch job drops nothing here. The 00:05 event is simply in Tuesday’s partition, where it is processed by Tuesday’s run.' },
      { text: 'They form one session, attributed to Tuesday because that is when it ended.', why: 'A per-day job cannot join them at all. And the usual convention, when a session does span midnight, is to attribute it to the day it started.' },
      { text: 'They become two sessions, one on each day, because each run sees only one of the events.', why: 'Right. Splitting the input by date cuts every session that crosses midnight in two. Read a lookback (at least the gap) before the day, then keep the sessions that start on D.' },
    ],
  },

  steps: [
    { // 0 — SETUP / a stream with no sessions
      chapter: 'setup', short: 'The stream',
      title: 'A stream of events, and no sessions in it',
      body: [
        `Here is everything user 101 did on Monday 2 March, read from <code>fact_events</code> after identity stitching: <code>app_opened</code> at 08:02, <code>photo_liked</code> at 08:10, <code>photo_uploaded</code> at 08:21, <code>app_opened</code> at 09:10, <code>comment_posted</code> at 09:21, then <code>app_opened</code> at 23:50 and a <code>photo_liked</code> at 00:05, just after midnight.`,
        `Product teams want to talk about <span class="term">sessions</span>: how many visits a day, how long a visit lasts, what people do in their first session. But no column says "session". A phone does not announce that a visit ended; people swipe away, lock the screen, or get a phone call. A session is a model we <b>derive</b> from the events, and the derivation is a design choice.`,
      ],
      callout: { kind: 'insight', text: 'A session is not recorded, it is computed: a run of one user’s events with no long pause inside it.' },
      aside: [
        { kind: 'practice', text: `Many SDKs send a client-side <code>session_id</code> (reset after some idle time in the app). Keep it, but most teams still derive their own sessions in the warehouse: client rules differ by platform and version, web and app do not share them, and you cannot change a client rule retroactively. A warehouse rule can be changed and rerun over history.` },
      ],
      metrics: { events: 7, sessions: '?', gapRule: '—', grain: 'one event' },
      beats: [
        { say: 'User 101’s Monday, as seven stitched events on a time line.', show: ['#e1', '#e2', '#e3', '#e4', '#e5', '#e6', '#e7', 'user 101'], para: 0,
          fx: [{ sweep: ['#e1', '#e2', '#e3', '#e4', '#e5', '#e6', '#e7'], each: 220 }] },
        { say: 'A busy morning: open, like, upload, then open again and comment.', show: ['#e1', '#e2', '#e3', '#e4', '#e5'], para: 0,
          fx: [{ pulse: ['#e1', '#e2', '#e3'] }, { pulse: ['#e4', '#e5'], at: 600 }] },
        { say: 'Late at night she opens the app at 23:50 and likes a photo at 00:05, after midnight.', show: ['#e6', '#e7', 'midnight'], para: 0,
          fx: [{ pulse: ['#e6', '#e7'] }, { pulse: 'midnight', tone: 'warn', at: 500 }] },
        { say: 'Nothing in fact_events says where one visit ends and the next begins.', show: ['fact_events · no session column'], para: 1,
          fx: [{ pulse: 'fact_events · no session column', tone: 'warn' }, { tag: ['fact_events · no session column', 'derive it'], tone: 'info', at: 500 }] },
      ],
      scene: { view: 'stream', note: 'Seven events for user 101 on Mon 2 Mar, from 08:02 to 00:05. No session boundaries in the data.' },
    },

    { // 1 — PROBLEM / when does a session end
      chapter: 'problem', short: 'No end event',
      title: 'When does a session end?',
      body: [
        `The start of a visit is easy to spot (often an <code>app_opened</code>), but there is no reliable end. There is no logout; an <code>app_backgrounded</code> event, where it exists, fires for a two-second glance at a message as well as for leaving for the night. If you split on it, one visit becomes five. All the data gives you for sure is <b>time between events</b>.`,
        `Look at the gaps for user 101: <b>8</b> and <b>11</b> minutes inside the morning visit, <b>49</b> minutes before she comes back, <b>11</b> minutes, then <b>14 hours 29 minutes</b>, then <b>15</b> minutes across midnight. Short gaps mean "still here"; long gaps mean "left and came back". Sessionization turns that intuition into a rule.`,
      ],
      callout: { kind: 'tip', text: 'You cannot observe the end of a session. You can observe silence: the gap to the next event.' },
      aside: [
        { kind: 'gotcha', text: `Some events are not user activity: <code>push_received</code>, background sync, a heartbeat every minute while a video plays. Decide which events count before sessionizing; a background event every 10 minutes keeps a session open all night. Filter to user-initiated events (a flag in the tracking plan) first.` },
      ],
      metrics: { events: 7, sessions: '?', gapRule: '—', grain: 'one event' },
      beats: [
        { say: 'There is no logout event, so a session never announces that it is over.', show: ['no logout event'], para: 0,
          fx: [{ pulse: 'no logout event', tone: 'warn' }] },
        { say: 'Backgrounding is a poor end signal: a two-second glance at a message would split a visit.', show: ['app just backgrounded'], para: 0,
          fx: [{ pulse: 'app just backgrounded', tone: 'warn' }] },
        { say: 'Inside the morning visit the gaps are short: 8 and 11 minutes.', show: ['#g1', '#g2', '#e1', '#e2', '#e3'], para: 1,
          fx: [{ sweep: ['#g1', '#g2'] }, { tag: ['#g2', 'still here'], tone: 'good', below: true, at: 600 }] },
        { say: 'Then 49 minutes of silence before she comes back, and 14 hours before the evening.', show: ['#g3', '#g5', '#e3', '#e4', '#e5', '#e6'], para: 1,
          fx: [{ pulse: ['#g3', '#g5'], tone: 'bad' }, { tag: ['#g3', 'left?'], tone: 'warn', below: true, at: 500 }] },
        { say: 'Short gap: still here. Long gap: left and came back. We need a rule for "long".', show: ['#g1', '#g2', '#g3', '#g4', '#g5', '#g6'], para: 1,
          fx: [{ sweep: ['#g1', '#g2', '#g3', '#g4', '#g5', '#g6'], each: 160 }] },
      ],
      scene: { view: 'gaps', note: 'Gaps between user 101’s events: 8, 11, 49, 11 minutes, 14 h 29, 15 minutes.' },
    },

    { // 2 — NUMBERS / the inactivity-gap rule
      chapter: 'numbers', short: 'Gap rule',
      title: 'The inactivity-gap rule, and why the number matters',
      body: [
        `The standard rule: <b>a new session starts when the gap since the user's previous event is longer than a timeout</b>, usually <b>30 minutes</b> (the long-standing default in web analytics). For user 101 two gaps exceed 30 minutes, 49 minutes and 14 hours 29, so seven events become <b>three sessions</b>: 08:02–08:21, 09:10–09:21, and 23:50–00:05 across midnight.`,
        `The timeout is a product decision, and the count moves with it. At 10 minutes user 101 has 6 sessions (the 11- and 15-minute gaps now split); at 60 minutes she has 2 (the 49-minute gap no longer does). Pick the threshold from the data: plot the distribution of gaps, which is usually bimodal (a hump of seconds-to-minutes "within a visit" and a hump of hours "between visits"), and put the cut in the valley. Then fix it, document it, and never compare session counts made with different rules.`,
      ],
      callout: { kind: 'warn', text: '"Sessions per user" is meaningless without its timeout. Choose it from the gap distribution, then freeze it in the metric definition.' },
      calc: {
        title: 'Sessions at a given inactivity timeout',
        intro: 'New session when the gap since the previous event is longer than the timeout. User 102 is a heavier user with 20 events.',
        inputs: [
          { id: 'T', label: 'Timeout', min: 1, max: 180, value: 30, step: 1, unit: 'min' },
          { id: 'u', label: 'Event stream', value: 'u101', options: [{ label: USERS.u101.label, value: 'u101' }, { label: USERS.u102.label, value: 'u102' }] },
        ],
        outputs: [
          { label: 'Sessions', value: v => sess(USERS[v.u].gaps, v.T).n, fmt: fmt.int },
          { label: 'Events per session', value: v => { const r = sess(USERS[v.u].gaps, v.T); return r.events / r.n; }, fmt: n => fmt.dec(n, 1) },
          { label: 'Avg session length', value: v => sess(USERS[v.u].gaps, v.T).avgLen, fmt: n => `${fmt.dec(n, 1)} min`, hint: 'first to last event' },
          { label: 'One-event sessions', value: v => sess(USERS[v.u].gaps, v.T).singles, fmt: fmt.int, hint: 'length 0: a “bounce”', tone: v => sess(USERS[v.u].gaps, v.T).singles > 1 ? 'warn' : null },
        ],
        bars: {
          title: 'Sessions for this stream at common timeouts',
          fmt: fmt.int,
          items: v => [5, 10, 15, 30, 60, 120].map(T => ({ label: `${T} min${T === 30 ? ' (default)' : ''}`, value: sess(USERS[v.u].gaps, T).n, tone: T === 30 ? 'good' : null })),
        },
        note: v => {
          const r = sess(USERS[v.u].gaps, v.T), d = sess(USERS[v.u].gaps, 30);
          return v.T === 30
            ? `At the 30-minute default, ${v.u === 'u101' ? 'user 101' : 'user 102'} has <b>${r.n}</b> sessions averaging <b>${fmt.dec(r.avgLen, 1)} min</b>.`
            : `At <b>${v.T} min</b> this stream has <b>${r.n}</b> sessions, against <b>${d.n}</b> at the 30-minute default: the same behaviour, ${r.n > d.n ? 'more and shorter' : r.n < d.n ? 'fewer and longer' : 'the same number of'} sessions.`;
        },
      },
      aside: [
        { kind: 'practice', text: `Find the valley: <code>SELECT FLOOR(LOG10(gap_s)) AS bucket, COUNT(*) FROM gaps GROUP BY 1 ORDER BY 1</code>, with <code>gap_s</code> from the LAG query in the next step. Log buckets (1 s, 10 s, 100 s, 1,000 s, 10,000 s…) make the two humps visible.` },
        { kind: 'gotcha', text: `Web analytics tools often add more cuts than the timeout: a new session at midnight, or when the campaign source changes. GA4, for one, does not split at midnight, while older Universal Analytics did. When your warehouse numbers disagree with a vendor dashboard, compare the session rules before anything else.` },
      ],
      changes: ['+ rule: new session when gap > 30 min', '+ s1, s2, s3'],
      metrics: { events: 7, sessions: 3, gapRule: '30 min', grain: 'one event' },
      beats: [
        { say: 'The rule: start a new session when the gap since the previous event is over 30 minutes.', show: ['new session when gap > 30 min'], para: 0,
          fx: [{ pulse: 'new session when gap > 30 min' }] },
        { say: 'Two gaps break the rule: 49 minutes, and 14 hours 29.', show: ['#g3', '#g5'], para: 0,
          fx: [{ pulse: ['#g3', '#g5'], tone: 'bad' }, { split: '#g3', at: 500 }, { split: '#g5', at: 800 }] },
        { say: 'So seven events become three sessions: s1 at 08:02, s2 at 09:10, s3 at 23:50.', show: ['#s1', '#s2', '#s3'], para: 0,
          fx: [{ sweep: ['#s1', '#s2', '#s3'], each: 350 }] },
        { say: 'The 15-minute gap is under 30, so s3 crosses midnight as one session.', show: ['#s3', 'midnight', '#g6'], para: 0,
          fx: [{ pulse: '#s3' }, { tag: ['#s3', 'one session'], tone: 'good', at: 400 }] },
        { say: 'Change the timeout and the count changes: 6 sessions at 10 minutes, 2 at 60. Try the sliders.', show: ['#s1', '#s2', '#s3', '#g2', '#g3', '#g6'], para: 1,
          fx: [{ tag: ['#s1', '10 min → 6'], tone: 'warn' }, { tag: ['#s2', '60 min → 2'], tone: 'warn', at: 500 }] },
      ],
      scene: { view: 'gaprule', note: 'Gaps of 49 minutes and 14 h 29 exceed 30 minutes: seven events become three sessions.' },
    },

    { // 3 — TECHNIQUE / LAG and the flag
      chapter: 'technique', short: 'LAG + flag',
      title: 'LAG: the gap to the previous event',
      body: [
        `In SQL the rule is a window function. Partition the events by user, order them by time, and <code>LAG(event_ts)</code> hands each row the timestamp of the same user's previous event. The gap is a subtraction, and the flag is one comparison: <code>is_new = 1</code> when there is no previous event or the gap is over 30 minutes.`,
        `In Postgres: <code>CASE WHEN LAG(event_ts) OVER w IS NULL OR event_ts - LAG(event_ts) OVER w &gt; INTERVAL '30 minutes' THEN 1 ELSE 0 END AS is_new</code>, with <code>WINDOW w AS (PARTITION BY user_id ORDER BY event_ts)</code>. For user 101 the flags read 1, 0, 0, 1, 0, 1, 0: three 1s, three sessions. One sorted pass per user, no self-join.`,
      ],
      callout: { kind: 'tip', text: 'LAG over (PARTITION BY user ORDER BY time) gives the previous event; a CASE on the gap gives the new-session flag.' },
      aside: [
        { kind: 'gotcha', text: `Two events with the same timestamp make <code>ORDER BY event_ts</code> non-deterministic, and reruns can number sessions differently. Add a tiebreaker: <code>ORDER BY event_ts, event_id</code>. BigQuery spells the gap <code>TIMESTAMP_DIFF(event_ts, prev_ts, SECOND)</code>; Snowflake <code>DATEDIFF('second', prev_ts, event_ts)</code>.` },
        { kind: 'interview', text: `"Sessionize this events table" is one of the most common SQL screens at product companies. Interviewers look for: the partition by user, a deterministic order, handling the first event (LAG is NULL), the strict vs non-strict comparison stated out loud, and the running SUM in the next step, all in one query without a self-join.` },
      ],
      changes: ['+ prev_ts = LAG(event_ts)', '+ is_new = first event or gap > 30 min'],
      metrics: { events: 7, sessions: 3, gapRule: '30 min', grain: 'one event' },
      beats: [
        { say: 'Partition by user, order by time: LAG hands each row the previous event’s time.', show: ['window query', 'events + LAG'], para: 0,
          fx: [{ sweep: ['window query.LAG(event_ts) OVER (', 'window query.PARTITION BY user_id', 'window query.ORDER BY event_ts)'] }, { fly: ['events + LAG.08:10 photo_liked', 'events + LAG.08:02 app_opened'], kind: 'read', label: 'prev', side: 'left', stay: false, at: 900 }] },
        { say: 'The first event has no previous one: LAG is NULL, so it starts a session.', show: ['events + LAG'], para: 0,
          fx: [{ pulse: 'events + LAG.08:02 app_opened' }, { tag: ['events + LAG', 'NULL → new'], tone: 'info', at: 400 }] },
        { say: '8 and 11 minutes: under 30, flag 0. Same session.', show: ['events + LAG'], para: 1,
          fx: [{ sweep: ['events + LAG.08:10 photo_liked', 'events + LAG.08:21 photo_uploaded'] }] },
        { say: '09:10 comes 49 minutes after 08:21: flag 1, a new session.', show: ['events + LAG', 'window query'], para: 1,
          fx: [{ fly: ['window query.is_new = gap > 30 min', 'events + LAG.09:10 app_opened'], kind: 'write', label: '1' }, { pulse: 'events + LAG.09:10 app_opened', tone: 'warn', at: 900 }] },
        { say: 'The flags read 1, 0, 0, 1, 0, 1, 0. One sorted pass, no self-join.', show: ['events + LAG', 'one pass, no self-join'], para: 1,
          fx: [{ sweep: ['events + LAG.08:02 app_opened', 'events + LAG.09:10 app_opened', 'events + LAG.23:50 app_opened'], each: 300 }, { pulse: 'one pass, no self-join', tone: 'good', at: 1000 }] },
      ],
      scene: { view: 'lag', note: 'LAG(event_ts) per user gives each row its gap; is_new = 1 on the first event and after gaps over 30 minutes.' },
    },

    { // 4 — TECHNIQUE / running SUM
      chapter: 'technique', short: 'Running SUM',
      title: 'A running SUM numbers the sessions',
      body: [
        `The flag marks where sessions start; now every event needs to know which session it is in. The trick is a <span class="term">running total</span> of the flags: <code>SUM(is_new) OVER (PARTITION BY user_id ORDER BY event_ts ROWS UNBOUNDED PRECEDING)</code>. The total goes up by one at each session start and stays flat inside a session, so it <em>is</em> the session number: 1, 1, 1, 2, 2, 3, 3.`,
        `A session key is then <code>user_id</code> plus that number (<code>101-1</code>, <code>101-2</code>, <code>101-3</code>), or a hash of the user and the session's first timestamp. Window functions cannot be nested in one <code>SELECT</code>, so this is two steps: a CTE that computes <code>is_new</code>, and an outer query that sums it.`,
      ],
      callout: { kind: 'insight', text: 'Flag the starts with LAG, then a running SUM of the flags turns "start here" markers into a session number on every row.' },
      aside: [
        { kind: 'practice', text: `The whole thing in BigQuery: <code>WITH f AS (SELECT *, IF(TIMESTAMP_DIFF(event_ts, LAG(event_ts) OVER w, SECOND) &lt;= 1800, 0, 1) AS is_new FROM fact_events WINDOW w AS (PARTITION BY user_id ORDER BY event_ts, event_id)) SELECT *, SUM(is_new) OVER (PARTITION BY user_id ORDER BY event_ts, event_id) AS session_seq FROM f</code>. The first event's NULL gap falls through to 1.` },
        { kind: 'gotcha', text: `Session numbers are positions, not identities. If a late event arrives before 08:02, every session that day renumbers. Use them inside the model, but do not hand <code>101-2</code> to other systems as a durable key.` },
      ],
      changes: ['+ session_seq = running SUM(is_new)', '+ session key = user_id + session_seq'],
      metrics: { events: 7, sessions: 3, gapRule: '30 min', grain: 'one event' },
      beats: [
        { say: 'Sum the flags from the first event down to the current row.', show: ['window query', 'is_new → session_seq'], para: 0,
          fx: [{ sweep: ['window query.SUM(is_new) OVER (', 'window query.ROWS UNBOUNDED PRECEDING)'] }] },
        { say: 'The first 1 makes the total 1. The next two 0s keep it at 1: session 1.', show: ['is_new → session_seq'], para: 0,
          fx: [{ sweep: ['is_new → session_seq.08:02 app_opened', 'is_new → session_seq.08:10 photo_liked', 'is_new → session_seq.08:21 photo_uploaded'] }, { tag: ['is_new → session_seq', 'seq 1'], tone: 'info', at: 900 }] },
        { say: 'At 09:10 the flag is 1 again: the total steps to 2.', show: ['is_new → session_seq'], para: 0,
          fx: [{ pulse: 'is_new → session_seq.09:10 app_opened', tone: 'warn' }, { tag: ['is_new → session_seq', 'seq 2'], tone: 'warn', at: 400 }] },
        { say: 'At 23:50 it steps to 3, and 00:05 stays in session 3.', show: ['is_new → session_seq'], para: 0,
          fx: [{ sweep: ['is_new → session_seq.23:50 app_opened', 'is_new → session_seq.00:05 photo_liked'] }] },
        { say: 'User id plus that number is the session key: 101-1, 101-2, 101-3.', show: ['is_new → session_seq', 'running total of 1s'], para: 1,
          fx: [{ pulse: 'running total of 1s', tone: 'good' }] },
      ],
      scene: { view: 'runsum', note: 'A running SUM of is_new gives every event its session number: 1, 1, 1, 2, 2, 3, 3.' },
    },

    { // 5 — SOLUTION / the sessions table
      chapter: 'solution', short: 'Sessions table',
      title: 'The sessions table',
      body: [
        `Group the numbered events by <code>user_id, session_seq</code> and you have a new fact table at a coarser <span class="term">grain</span>, one row per session: <code>session_id</code>, <code>user_id</code>, <code>session_start = MIN(event_ts)</code>, <code>session_end = MAX(event_ts)</code>, <code>events = COUNT(*)</code>, and <code>duration = end − start</code>. Add whatever the analyses need: the first event, the entry screen, whether an upload happened, the device.`,
        `User 101's Monday becomes three rows: <b>101-1</b> 08:02–08:21, 3 events, 19 minutes; <b>101-2</b> 09:10–09:21, 2 events, 11 minutes; <b>101-3</b> 23:50–00:05, 2 events, 15 minutes. Sessions per user, average session length and "share of sessions with an upload" are now simple aggregates over this table, and <code>session_id</code> can be written back onto each event for funnel work.`,
      ],
      callout: { kind: 'tip', text: 'Persist sessions as their own fact table (one row per session) and stamp session_id back on events. Do not recompute it in every dashboard.' },
      aside: [
        { kind: 'gotcha', text: `Duration measures first to last event, so it understates: the time spent looking at the last screen is invisible. A one-event session has duration 0, which is why time-on-site metrics are notoriously low and why many teams report "engaged sessions" (2+ events or 10+ seconds) instead of raw averages.` },
        { kind: 'practice', text: `Build it as an incremental model: each run recomputes sessions for users with new events over the last few days and <code>MERGE</code>s them on <code>(user_id, session_start)</code>. Cluster the table by <code>user_id</code> and partition it by session start date.` },
      ],
      changes: ['+ sessions: one row per session', '+ start, end, events, duration'],
      metrics: { events: 7, sessions: 3, gapRule: '30 min', grain: 'one session' },
      beats: [
        { say: 'Every event now carries its session number.', show: ['sequenced events'], para: 0,
          fx: [{ sweep: ['sequenced events.08:02 app_opened', 'sequenced events.09:10 app_opened', 'sequenced events.23:50 app_opened'], each: 300 }] },
        { say: 'GROUP BY user and session number collapses them into one row per session.', show: ['sequenced events', 'sessions', 'GROUP BY user, seq'], para: 0,
          fx: [{ fly: ['sequenced events.08:21 photo_uploaded', 'sessions.101-1'], kind: 'write', label: 'seq 1' }, { fly: ['sequenced events.09:21 comment_posted', 'sessions.101-2'], kind: 'write', label: 'seq 2', at: 350 }, { fly: ['sequenced events.00:05 photo_liked', 'sessions.101-3'], kind: 'write', label: 'seq 3', at: 700 }] },
        { say: 'Start is MIN, end is MAX, events is COUNT(*), duration is end minus start.', show: ['sessions', 'MIN · MAX · COUNT(*) per session'], para: 0,
          fx: [{ pulse: 'sessions.session_id' }, { pulse: 'MIN · MAX · COUNT(*) per session', at: 400 }] },
        { say: 'Three rows: 19, 11 and 15 minutes. The grain is now one row per session.', show: ['sessions', 'grain: one row per session'], para: 1,
          fx: [{ sweep: ['sessions.101-1', 'sessions.101-2', 'sessions.101-3'] }, { pulse: 'grain: one row per session', at: 800 }] },
      ],
      scene: { view: 'sessions', note: 'Sequenced events grouped by user and session number: three session rows with start, end, events and duration.' },
    },

    { // 6 — TRADEOFF / edge cases
      chapter: 'tradeoff', short: 'Edge cases',
      title: 'Midnight, time zones, devices and late events',
      body: [
        `<b>Midnight.</b> Session 101-3 runs from 23:50 Monday to 00:05 Tuesday. Attribute it to the day it <em>started</em>, and never sessionize one date partition at a time: always read a lookback before the day (at least the timeout) so sessions are not cut at 00:00. <b>Time zones.</b> Gaps are measured in absolute time, so UTC is fine for them; only the day a session is reported under depends on the zone. "Sessions per day" for a user in Tokyo should usually use her local date, so store the user's time zone or offset with the event.`,
        `<b>Devices.</b> Sessionizing per resolved user merges phone and laptop activity that interleaves; sessionizing per <code>(user_id, device_id)</code> keeps app sessions separate. Both are valid; pick one per metric. <b>Late events.</b> The <code>photo_liked</code> made offline at 08:45 arrives on Tuesday. Recompute and the gaps become 24 and 25 minutes, so <b>s1 and s2 merge</b> into one 6-event session from 08:02 to 09:21. Sessions are not final when the day ends; rebuild them for a lookback window on every run.`,
      ],
      callout: { kind: 'warn', text: 'A session can change after the fact: a late event can extend, split or merge sessions. Rebuild recent days every run, and attribute sessions to their start date.' },
      aside: [
        { kind: 'practice', text: `A robust incremental pattern: find users with any event that arrived since the last run, read all their events from (earliest affected event − timeout) onwards, re-sessionize them, delete their old sessions overlapping that range, insert the new ones. Late data stays correct without a full rebuild.` },
        { kind: 'interview', text: `After the SQL, interviewers ask "what breaks?" Strong answers name, unprompted: sessions across midnight, the reporting time zone, cross-device users, events with equal timestamps, background events that keep sessions alive, and late data merging sessions (and what that does to yesterday's dashboard).` },
      ],
      changes: ['~ s1 + s2 → one session after a late event', '+ lookback read before each day'],
      metrics: { events: 8, sessions: 2, gapRule: '30 min', grain: 'one session' },
      beats: [
        { say: 'Before the late event: s1 at 08:02 and s2 at 09:10, 49 minutes apart.', show: ['#s1', '#s2', '#e1', '#e2', '#e3', '#e4', '#e5'], para: 1,
          fx: [{ pulse: ['#s1', '#s2'] }] },
        { say: 'A like made offline at 08:45 arrives the next morning.', show: ['photo_liked at 08:45', '#late'], para: 1,
          fx: [{ pulse: 'photo_liked at 08:45', tone: 'warn' }, { fill: '#late', at: 500 }, { grow: '#late', at: 500 }] },
        { say: 'Recompute: the new gaps are 24 and 25 minutes, both under 30.', show: ['#late', '#g-a', '#g-b', '#e3', '#e4'], para: 1,
          fx: [{ fill: ['#g-a', '#g-b'] }, { sweep: ['#g-a', '#g-b'], at: 200 }, { tag: ['#late', 'joins both'], tone: 'warn', at: 700 }] },
        { say: 's1 and s2 merge into one session: 08:02 to 09:21, six events.', show: ['#s1', '#s2', '#merged', '#late'], para: 1,
          fx: [{ ghost: '#s1' }, { ghost: '#s2' }, { fill: '#merged', at: 400 }, { pulse: '#merged', at: 600 }] },
        { say: 'So rebuild recent days every run. And a session across midnight belongs to the day it started.', show: ['#merged', 'rebuilt'], para: 0,
          fx: [{ tag: ['#merged', 'rebuild lookback'], tone: 'info' }] },
      ],
      scene: { view: 'late', note: 'A late 08:45 event closes the 49-minute gap: s1 and s2 merge into one session from 08:02 to 09:21.' },
    },

    { // 7 — TECHNIQUE / streaming session windows
      chapter: 'technique', short: 'Streaming',
      title: 'Sessionizing a stream: session windows',
      body: [
        `Batch SQL sees the whole day at once. A stream processor sees events as they arrive and must decide when a session is <em>done</em>. Flink and Spark both have a built-in <span class="term">session window</span>: per key (user), each event opens a window of [event time, event time + gap), and overlapping windows <b>merge</b>. In Flink: <code>.keyBy(e -&gt; e.userId).window(EventTimeSessionWindows.withGap(Time.minutes(30)))</code>; in Spark Structured Streaming (3.2+): <code>groupBy(session_window($"event_ts", "30 minutes"), $"user_id")</code>.`,
        `The window can only be emitted when nothing more can extend it, judged by the <span class="term">watermark</span>, the processor's estimate of how far event time has progressed. Window 1 (last event 08:21) closes once the watermark passes 08:51. Window 2 is still open at a watermark of 09:31: an event before 09:51 would extend it. A late event behind the watermark is dropped, sent to a side output, or (in Flink, within the allowed lateness) merged in and the window result emitted again. The stream gives fast, mostly final sessions; the nightly batch rebuild stays the source of truth.`,
      ],
      callout: { kind: 'insight', text: 'A streaming session closes at last event + gap, as judged by the watermark. Later stragglers must be dropped, side-output, or merged with a corrected result.' },
      aside: [
        { kind: 'practice', text: `State grows with open sessions: one window per active user. Set a maximum session length (for example 24 hours, cut and restart) so a bot or a stuck heartbeat cannot keep a window open forever, and size the watermark delay from the measured lateness of mobile events, not from a guess.` },
        { kind: 'gotcha', text: `The streaming count and the batch count of sessions rarely match exactly: late events, different handling of ties and of midnight. Agree which one is official per metric (usually batch for reporting, stream for real-time features) and monitor the difference.` },
      ],
      changes: ['+ session windows: gap 30 min, merged per user', '+ watermark decides when a window closes'],
      metrics: { events: 5, sessions: 2, gapRule: '30 min', grain: 'one session' },
      beats: [
        { say: 'Each event opens a 30-minute window for its user; overlapping windows merge.', show: ['#e1', '#e2', '#e3', '#w1'], para: 0,
          fx: [{ sweep: ['#e1', '#e2', '#e3'] }, { pulse: '#w1', at: 800 }] },
        { say: 'Flink and Spark both provide this as a built-in session window.', show: ['Flink: EventTimeSessionWindows', 'Spark: session_window'], para: 0,
          fx: [{ pulse: ['Flink: EventTimeSessionWindows', 'Spark: session_window'] }] },
        { say: 'Window 1 can close only after 08:21 + 30 minutes of event time has passed.', show: ['#w1', '#g-end'], para: 1,
          fx: [{ pulse: '#g-end' }, { lock: '#w1', label: 'emitted', at: 500 }] },
        { say: 'The watermark is at 09:31. Window 2 stays open: a new event before 09:51 would extend it.', show: ['#w2', '#wm', '#e4', '#e5'], para: 1,
          fx: [{ pulse: '#wm' }, { tag: ['#w2', 'still open'], tone: 'info', at: 500 }] },
        { say: 'A late event behind the watermark is dropped, side-output, or merged and re-emitted.', show: ['#w1', '#wm'], para: 1,
          fx: [{ fly: ['#wm', '#w1'], kind: 'bad', label: 'late', side: 'up', stay: false }, { tag: ['#w1', 'late?'], tone: 'warn', at: 1000 }] },
      ],
      scene: { view: 'streaming', note: 'Session windows per user: window 1 closed after 08:51, window 2 still open at watermark 09:31.' },
    },

    { // 8 — RECAP
      chapter: 'recap', short: 'Summary',
      title: 'Sessions from gaps',
      body: [
        `A <span class="term">session</span> is derived, not recorded: a run of one user's events with no gap longer than a timeout, usually 30 minutes, chosen from the gap distribution and then frozen. In SQL it is three moves: <code>LAG</code> for the previous event, a flag when the gap is too long, and a running <code>SUM</code> of the flags as the session number. Grouping gives a sessions fact table at one row per session.`,
        `The hard part is the edges: read a lookback so sessions survive midnight, report them by the start date in the right time zone, choose per-user or per-device, and rebuild recent days because late events merge sessions. Streams do the same with session windows and watermarks. Next: <b>active users</b>, where the question is not "how long" but "who, how often", computed cheaply every day.`,
      ],
      callout: { kind: 'insight', text: 'Gap rule + LAG + running SUM = sessions. Then defend the edges: midnight, time zones, devices, late data.' },
      aside: [
        { kind: 'interview', text: `A follow-up to expect: "now give me average sessions per user per day and the median session length." Build it on the sessions table, not on events; attribute by session start date; and use a median (<code>APPROX_QUANTILES</code> in BigQuery, <code>PERCENTILE_CONT</code> elsewhere) because session lengths are heavily skewed.` },
      ],
      metrics: { events: 7, sessions: 3, gapRule: '30 min', grain: 'one session' },
      beats: [
        { say: 'Seven events, two gaps over 30 minutes, three sessions.', show: ['#s1', '#s2', '#s3'], para: 0,
          fx: [{ sweep: ['#s1', '#s2', '#s3'], each: 350 }] },
        { say: 'In SQL: LAG, a gap flag, and a running SUM.', show: ['LAG → gap flag → running SUM'], para: 0,
          fx: [{ pulse: 'LAG → gap flag → running SUM' }] },
        { say: 'Grouped, they become a sessions table: one row per visit.', show: ['sessions: one row per visit'], para: 0,
          fx: [{ pulse: 'sessions: one row per visit', tone: 'good' }] },
        { say: 'Defend the edges: s3 crosses midnight, and late events can merge sessions.', show: ['#s3', 'midnight', 'Sessionize per user'], para: 1,
          fx: [{ pulse: '#s3' }, { tag: ['#s3', 'start date'], tone: 'info', at: 400 }] },
      ],
      scene: { view: 'recap', note: 'User 101’s day as three sessions, built with LAG, a gap flag and a running SUM.' },
    },
  ],
};
