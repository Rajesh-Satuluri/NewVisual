/* content/active-users-cumulative.js — the "DAU / MAU & Cumulative Tables"
   lesson, as DATA. Each step is { chapter, short, title, body[], callout,
   aside[], changes?, metrics, beats, scene }, drawn by
   db/active-users-cumulative-scene.js.

   The story: users 101–104 over Mon 2 – Sun 8 March 2026.
     101 active 2, 3, 4, 6, 8 Mar   102 active 2, 5, 8 Mar (and 20, 24 Feb)
     103 active 3, 4 Mar            104 active 7, 8 Mar
   DAU per day 2·2·2·1·1·1·3 sums to 12, yet WAU is 4. We fold the activity
   into a cumulative snapshot (one 28-bit map per user per day), build it with
   a FULL OUTER JOIN of yesterday and today, read L1/L7/L28 from one scan,
   dodge the ROWS-vs-RANGE trap with a date spine, and price the chain. */

import { fmt } from '../db/learn-cards.js';

export const activeUsersCumulativeLesson = {
  id: 'active-users-cumulative',
  title: 'DAU / MAU & Cumulative Tables',
  group: 'Product Analytics Modeling',
  summary: 'Active-user counts are distinct counts over a window, so they cannot be added up and are expensive to rescan. Keep a user × day activity table, fold it every day into a cumulative snapshot (one activity bitmap per user, built from yesterday’s snapshot FULL OUTER JOIN today), and read DAU, WAU, MAU, L7 and stickiness from a single partition.',
  minutes: 13,
  level: 'intermediate',
  metrics: ['activeUsers', 'lookback', 'scanRows', 'grain'],
  legend: [],
  goals: [
    { text: 'Model activity at the user × day grain', step: 0 },
    { text: 'Why MAU is not the sum of DAU, and what that sum really is', step: 1 },
    { text: 'The cumulative snapshot: one activity bitmap per user per day', step: 2 },
    { text: 'Build it daily: yesterday FULL OUTER JOIN today', step: 3 },
    { text: 'L1 / L7 / L28 and stickiness from one scan', step: 4 },
    { text: 'Date spines and the ROWS vs RANGE window trap', step: 5 },
    { text: 'The price of a chain: backfills, late data, growth', step: 6 },
    { text: 'Why the naive scan grows with the window and the cumulative job doesn’t', step: 7 },
  ],

  check: {
    q: `Your cumulative <code>users_cumulated</code> job ran fine until 5 March. On 6 March a bad deploy wrote that day’s activity for only half the users; 7 and 8 March ran normally on top of it. The 6 March source data has now been repaired. What must you rerun?`,
    answer: 2,
    options: [
      { text: 'Only the 6 March snapshot, since 7 and 8 March had correct inputs', why: 'The 7 March snapshot was built from the bad 6 March snapshot (shifted right by one), and 8 March from 7 March. Their own day was right, but the bits they inherited are still wrong.' },
      { text: 'Only the metrics table, recomputing DAU and MAU from the snapshots', why: 'The snapshots themselves hold the missing bits. Recomputing metrics from broken snapshots reproduces the same wrong WAU and MAU.' },
      { text: 'The 6, 7 and 8 March snapshots, in that order, each from the one before', why: 'Right. Each snapshot is yesterday’s snapshot shifted plus today’s activity, so the error rides forward into every later day. Rebuild from the last good snapshot (5 March) one day at a time.' },
      { text: 'Nothing: the 28-bit window will push the bad day out after 28 days', why: 'It will, eventually, but every WAU, MAU and L28 until then is wrong, and first and last active dates can stay wrong for good. Waiting is not a repair.' },
    ],
  },

  steps: [
    { // 0 — SETUP / the user-day table
      chapter: 'setup', short: 'User × day',
      title: 'One row per user per active day',
      body: [
        `Active-user metrics start from one modelled table, not from raw events: <code>user_activity_daily</code>, with exactly <b>one row per user per day</b> they did something that counts as “active” (columns such as <code>events</code> and <code>sessions</code> ride along). Here are four users over the week of Monday 2 to Sunday 8 March 2026: <code>101</code> was active on five days, <code>102</code> on three, <code>103</code> and <code>104</code> on two each — <b>12 rows</b>.`,
        `<span class="term">DAU</span> for a day is <code>COUNT(DISTINCT user_id)</code> over that day’s rows: 2, 2, 2, 1, 1, 1 and 3. <span class="term">WAU</span> and <span class="term">MAU</span> are the same distinct count over 7 and 28 (or 30) days — a <em>window</em>, not a day.`,
        `Deciding what “active” means is a modelling decision, made once: any event, or a core action such as “played a song”. Opening a push notification usually should not count.`,
      ],
      callout: { kind: 'insight', text: 'Every active-user metric is a distinct count of users over a window of days. The model’s job is to make those windows cheap and correct.' },
      aside: [
        { kind: 'practice', text: `Build it once from events: <code>SELECT DATE(event_ts, 'America/Los_Angeles') AS activity_date, user_id, COUNT(*) AS events FROM events WHERE is_core_action GROUP BY 1, 2</code> (BigQuery). Pick the timezone of “day” here, once; DAU in UTC and DAU in local time are different numbers.` },
        { kind: 'interview', text: `“How would you model DAU/MAU?” Strong answers name the grain first (user × day), the definition of active as a column or filter, and the day boundary’s timezone — before writing any <code>COUNT(DISTINCT)</code>.` },
      ],
      metrics: { activeUsers: '4 this week', lookback: '1 day', scanRows: 12, grain: 'user × day' },
      beats: [
        { say: 'Four users, seven days. A filled cell means the user was active that day.', show: ['#user-101', '#user-102', '#user-103', '#user-104'], para: 0,
          fx: [{ sweep: ['#a-101-2', '#a-101-3', '#a-101-4', '#a-101-6', '#a-101-8'] }, { tag: ['#user-101', '5 days'], tone: 'info', at: 900 }] },
        { say: 'Each filled cell is one row in user_activity_daily: 12 rows this week.', show: ['user_activity_daily', '12 rows this week', '#a-104-7'], para: 0,
          fx: [{ fly: ['#a-104-7', 'user_activity_daily.user_id'], kind: 'write', label: '104 · 7 Mar' }, { pulse: '12 rows this week', at: 800 }] },
        { say: 'DAU for a day counts that column’s distinct users: on 8 March, 101, 102 and 104 make 3.', show: ['#a-101-8', '#a-102-8', '#a-104-8', '#dau-8', '#day-8'], para: 1,
          fx: [{ sweep: ['#a-101-8', '#a-102-8', '#a-104-8'] }, { pulse: '#dau-8', tone: 'good', at: 900 }] },
        { say: 'Across the week, DAU runs 2, 2, 2, 1, 1, 1, 3.', show: ['#dau-label', '#dau-2', '#dau-3', '#dau-4', '#dau-5', '#dau-6', '#dau-7', '#dau-8', 'DAU = COUNT'], para: 1,
          fx: [{ sweep: ['#dau-2', '#dau-3', '#dau-4', '#dau-5', '#dau-6', '#dau-7', '#dau-8'] }] },
        { say: 'WAU and MAU are the same distinct count over 7 or 28 days: a window, not a day.', show: ['DAU = COUNT', 'user_activity_daily'], para: 1,
          fx: [{ pulse: 'DAU = COUNT', tone: 'warn' }, { tag: ['user_activity_daily', 'window → ?'], tone: 'warn', at: 400 }] },
      ],
      scene: { view: 'grid', note: 'Users 101–104 over 2–8 March 2026: a filled cell is a row in user_activity_daily. DAU per day underneath.' },
    },

    { // 1 — PROBLEM / the myth
      chapter: 'problem', short: 'Σ DAU ≠ MAU',
      title: 'Why MAU is not the sum of DAU',
      myth: {
        wrong: 'Store DAU per day; WAU and MAU are just the DAU of the last 7 or 30 days added up.',
        right: 'The sum of DAU counts user-days. This week it is 12, while only 4 distinct users were active. WAU and MAU need a distinct count over the whole window.',
        why: 'A user active on five days appears in five daily counts. The sum is the total of every user’s active days (Σ L7), so it equals WAU only if nobody comes back twice.',
      },
      body: [
        `Add the week’s DAU: 2 + 2 + 2 + 1 + 1 + 1 + 3 = <b>12</b>. But only <b>4</b> different people were active. Distinct counts are <span class="term">non-additive</span>: <code>101</code> is in five of the daily counts.`,
        `The sum is not meaningless, though — it is exactly the number of <b>user-days</b>, the same as adding up each user’s <span class="term">L7</span> (days active in the last 7): 5 + 3 + 2 + 2 = 12. Divide by WAU and you get the mean L7, <b>3 days</b>. That is the identity behind <span class="term">stickiness</span>: average DAU ÷ WAU = (12 ÷ 7) ÷ 4 = mean L7 ÷ 7 ≈ 43%.`,
        `So WAU and MAU must be computed as distinct counts over the window. The obvious query, <code>COUNT(DISTINCT user_id) … WHERE activity_date BETWEEN d − 27 AND d</code>, re-reads 28 days of rows every day, for every day you report — the cost the rest of this lesson removes.`,
      ],
      callout: { kind: 'warn', text: 'Σ DAU = Σ L7 = user-days. It equals WAU only if every user is active on exactly one day.' },
      aside: [
        { kind: 'gotcha', text: `The same trap hides in BI tools: a “sum” on a pre-aggregated <code>dau</code> column rolled up to the week or month silently becomes this overcount. Mark such columns non-additive in the semantic layer (or store an HLL sketch per day, e.g. BigQuery <code>HLL_COUNT.INIT</code> / <code>HLL_COUNT.MERGE</code>, which merges approximately).` },
        { kind: 'interview', text: `A common probe: “DAU went up 10% but MAU is flat — what happened?” Stickiness rose: the same people came on more days (mean L28 went up). A strong answer reaches for the DAU/MAU ratio and the L-histogram rather than reading it as growth.` },
      ],
      metrics: { activeUsers: 'Σ DAU 12 · WAU 4', lookback: '7 days', scanRows: 12, grain: 'user × day' },
      beats: [
        { say: 'Add up the week’s DAU: 2 + 2 + 2 + 1 + 1 + 1 + 3 = 12.', show: ['#dau-2', '#dau-3', '#dau-4', '#dau-5', '#dau-6', '#dau-7', '#dau-8', 'Σ DAU = 12'], para: 0,
          fx: [{ sweep: ['#dau-2', '#dau-3', '#dau-4', '#dau-5', '#dau-6', '#dau-7', '#dau-8'] }, { pulse: 'Σ DAU = 12', tone: 'warn', at: 1100 }] },
        { say: 'But only four different users were active: WAU is 4.', show: ['#user-101', '#user-102', '#user-103', '#user-104', 'WAU = 4'], para: 0,
          fx: [{ sweep: ['#user-101', '#user-102', '#user-103', '#user-104'] }, { cross: 'Σ DAU = 12', at: 700 }, { pulse: 'WAU = 4', tone: 'good', at: 900 }] },
        { say: '101 is counted in five daily totals, once per active day.', show: ['#user-101', '#a-101-2', '#a-101-3', '#a-101-4', '#a-101-6', '#a-101-8'], para: 0,
          fx: [{ sweep: ['#a-101-2', '#a-101-3', '#a-101-4', '#a-101-6', '#a-101-8'] }, { tag: ['#user-101', '×5'], tone: 'bad', at: 900 }] },
        { say: 'Each user’s L7 is their active days: 5, 3, 2, 2. They also sum to 12 — user-days.', show: ['#l7-head', '#l7-101', '#l7-102', '#l7-103', '#l7-104', 'Σ L7 = 12'], para: 1,
          fx: [{ sweep: ['#l7-101', '#l7-102', '#l7-103', '#l7-104'] }, { pulse: 'Σ L7 = 12', at: 900 }] },
        { say: '12 user-days over 4 users is 3 active days each: that ratio is stickiness.', show: ['12 ÷ 4 = 3', 'WAU = 4', 'Σ L7 = 12'], para: 1,
          fx: [{ pulse: '12 ÷ 4 = 3', tone: 'good' }] },
      ],
      scene: { view: 'myth', note: 'Σ DAU over the week = 12 = Σ L7 (user-days); distinct users = 4.' },
    },

    { // 2 — SOLUTION / the cumulative snapshot
      chapter: 'solution', short: 'Snapshot',
      title: 'A cumulative table: each user’s recent past in one row',
      body: [
        `Instead of rescanning the window, keep a <span class="term">cumulative table</span>: <code>users_cumulated</code> has <b>one row per user per <code>snapshot_date</code></b>, and each row carries the user’s recent history folded into it. The compact form is a <b>28-bit activity map</b> in an integer: bit 27 is “active on the snapshot day”, bit 26 the day before, down to bit 0, 27 days earlier.`,
        `Drawn newest-first, the 8 March snapshot reads <code>101 → 1010111…</code> (active 8, 6, 4, 3, 2 March), <code>102 → 1001001…</code>, <code>103 → 0000110…</code>, <code>104 → 1100000…</code>. The other 21 bits go back to 9 February. Alongside sit facts that never fit in a window: <code>first_active_date</code> and <code>last_active_date</code>.`,
        `An <code>ARRAY&lt;DATE&gt;</code> of active dates (trimmed to the window) is the readable alternative to bits; it costs more bytes but needs no bit arithmetic.`,
      ],
      callout: { kind: 'insight', text: 'The snapshot is a pre-folded window: whatever the 28-day scan would have computed per user is already in that user’s row.' },
      aside: [
        { kind: 'practice', text: `Partition by <code>snapshot_date</code> (keep, say, the last 30–60 partitions with a partition expiration) and cluster by <code>user_id</code>. Use <code>INT64</code> for the map: it fits up to 64 days; beyond that switch to <code>BYTES</code> or an array.` },
        { kind: 'interview', text: `This pattern is a favourite at consumer-product companies (“cumulative table design”). Interviewers probe whether you know the row is <b>per user per day</b>, what goes in the history column (bits or dates), and how you would answer “was the user active 3 days ago?” — <code>(bits &gt;&gt; 24) &amp; 1</code>.` },
      ],
      changes: ['+ users_cumulated (user_id, snapshot_date, activity_bits, first/last_active_date)'],
      metrics: { activeUsers: 4, lookback: '28 days in 1 row', scanRows: 4, grain: 'user × snapshot_date' },
      beats: [
        { say: 'users_cumulated: one row per user per snapshot date.', show: ['users_cumulated'], para: 0,
          fx: [{ pulse: ['users_cumulated.user_id', 'users_cumulated.snapshot_date'] }, { tag: ['users_cumulated', 'user × day'], tone: 'info', at: 500 }] },
        { say: 'activity_bits packs 28 days into one integer: one bit per day.', show: ['users_cumulated', '#snap-head'], para: 0,
          fx: [{ pulse: 'users_cumulated.activity_bits' }, { draw: ['users_cumulated.activity_bits', '#b-102-0'], at: 400 }] },
        { say: 'Newest bit first: 101 reads 1010111 — active on 8, 6, 4, 3 and 2 March.', show: ['#su-101', '#b-101-0', '#b-101-1', '#b-101-2', '#b-101-3', '#b-101-4', '#b-101-5', '#b-101-6', '#bh-0', '#bh-6'], para: 1,
          fx: [{ sweep: ['#b-101-0', '#b-101-1', '#b-101-2', '#b-101-3', '#b-101-4', '#b-101-5', '#b-101-6'] }] },
        { say: '104 reads 1100000: active only yesterday and today.', show: ['#su-104', '#b-104-0', '#b-104-1'], para: 1,
          fx: [{ pulse: ['#b-104-0', '#b-104-1'], tone: 'good' }] },
        { say: 'Twenty-one older bits reach back to 9 February. first and last active dates live beside them.', show: ['+ 21 older bits', 'users_cumulated'], para: 1,
          fx: [{ pulse: '+ 21 older bits' }, { pulse: ['users_cumulated.first_active_date', 'users_cumulated.last_active_date'], at: 500 }] },
      ],
      scene: { view: 'snapshot', note: 'users_cumulated: one row per user per snapshot_date, with a 28-bit activity map (8 March shown, newest day first).' },
    },

    { // 3 — TECHNIQUE / the daily build
      chapter: 'technique', short: 'Daily build',
      title: 'Yesterday FULL OUTER JOIN today',
      body: [
        `Each day’s snapshot is built from exactly two inputs: <b>yesterday’s snapshot</b> and <b>today’s activity</b>. For 8 March that is the 7 March partition (4 rows) and the 8 March rows of <code>user_activity_daily</code> (101, 102, 104). Shift yesterday’s map one place right — the oldest day falls off — and set bit 27 if the user was active today: <code>101</code> goes from <code>0101110</code> to <code>1010111</code>.`,
        `It must be a <span class="term">FULL OUTER JOIN</span>. <code>103</code> was not active today, so it exists only on yesterday’s side; an inner join would drop it, and its history with it. It shifts to <code>0000110</code>. A brand-new user exists only on today’s side; on 7 March that was <code>104</code>, whose row started as <code>1000000</code>.`,
        `<code>COALESCE</code> the keys and history across the two sides: <code>last_active_date</code> becomes today if active, otherwise yesterday’s value; <code>first_active_date</code> is yesterday’s, or today for a new user.`,
      ],
      callout: { kind: 'tip', text: 'new_bits = (COALESCE(yesterday.bits, 0) >> 1) | (active today ? 1 << 27 : 0). One partition in, one day in, one partition out.' },
      aside: [
        { kind: 'practice', text: `BigQuery: <code>SELECT COALESCE(y.user_id, t.user_id) AS user_id, DATE '2026-03-08' AS snapshot_date, (IFNULL(y.bits, 0) &gt;&gt; 1) | IF(t.user_id IS NULL, 0, 1 &lt;&lt; 27) AS bits FROM (SELECT * FROM users_cumulated WHERE snapshot_date = '2026-03-07') y FULL OUTER JOIN (SELECT DISTINCT user_id FROM user_activity_daily WHERE activity_date = '2026-03-08') t ON y.user_id = t.user_id</code>. Write it with <code>MERGE</code> or a partition overwrite so a rerun replaces the day instead of appending.` },
        { kind: 'gotcha', text: `Filter each side <em>inside</em> its subquery. <code>WHERE y.snapshot_date = …</code> after a FULL OUTER JOIN throws away every today-only row (their <code>y</code> columns are NULL) and quietly turns the join back into a LEFT JOIN.` },
      ],
      changes: ['+ daily job: snapshot(d) = snapshot(d − 1) ⟗ activity(d)'],
      metrics: { activeUsers: '3 today · 4 in snapshot', lookback: '1 snapshot + 1 day', scanRows: '4 + 3', grain: 'user × snapshot_date' },
      beats: [
        { say: 'Two inputs: the 7 March snapshot and the 8 March activity.', show: ['snapshot 7 Mar', 'activity 8 Mar'], para: 0,
          fx: [{ pulse: 'snapshot 7 Mar' }, { pulse: 'activity 8 Mar', at: 400 }] },
        { say: 'They are joined on user_id with a FULL OUTER JOIN.', show: ['snapshot 7 Mar', 'activity 8 Mar', 'FULL OUTER JOIN'], para: 1,
          fx: [{ pulse: 'FULL OUTER JOIN' }, { draw: ['snapshot 7 Mar', 'activity 8 Mar'], at: 300 }] },
        { say: '101 shifts right, dropping its oldest day, and gains a 1 for today: 0101110 becomes 1010111.', show: ['snapshot 7 Mar.101', 'activity 8 Mar.101', 'snapshot 8 Mar.101', 'shift right 1', 'set bit 27'], para: 0,
          fx: [{ fly: ['snapshot 7 Mar.101', 'snapshot 8 Mar.101'], kind: 'read', label: '>> 1' }, { fly: ['activity 8 Mar.101', 'snapshot 8 Mar.101'], kind: 'write', label: '+ today', at: 600 }, { pulse: 'snapshot 8 Mar.101', tone: 'good', at: 1400 }] },
        { say: '103 was not active today. It exists only on yesterday’s side, and the outer join keeps it: 0000110.', show: ['snapshot 7 Mar.103', 'snapshot 8 Mar.103', '103: only yesterday'], para: 1,
          fx: [{ fly: ['snapshot 7 Mar.103', 'snapshot 8 Mar.103'], kind: 'read', label: '>> 1' }, { pulse: '103: only yesterday', tone: 'warn', at: 700 }] },
        { say: 'An inner join would have dropped 103 and its history.', show: ['snapshot 8 Mar.103', 'FULL OUTER JOIN'], para: 1,
          fx: [{ tag: ['snapshot 8 Mar.103', 'kept'], tone: 'good' }] },
        { say: 'A new user exists only on today’s side. 104 entered this way on 7 March, starting at 1000000.', show: ['a new user', 'snapshot 7 Mar.104', 'snapshot 8 Mar.104'], para: 1,
          fx: [{ pulse: 'a new user', tone: 'good' }, { fly: ['snapshot 7 Mar.104', 'snapshot 8 Mar.104'], kind: 'read', label: '1100000', at: 500 }] },
      ],
      scene: { view: 'build', note: 'snapshot 8 Mar = snapshot 7 Mar (shifted right) FULL OUTER JOIN activity 8 Mar (bit 27 set).' },
    },

    { // 4 — TECHNIQUE / L-metrics from one scan
      chapter: 'technique', short: 'L1 · L7 · L28',
      title: 'L1, L7, L28 and stickiness from one scan',
      body: [
        `With the map in one integer, every window is bit arithmetic on one row. <b>L1</b> (active today) is <code>bits &gt;&gt; 27</code>. <b>L7</b> is <code>BIT_COUNT(bits &gt;&gt; 21)</code> — shift away the 21 older days and count what is left. <b>L28</b> is <code>BIT_COUNT(bits)</code>. For 8 March the L7 values are 5, 3, 2 and 2.`,
        `The headline metrics are counts over those columns, from the single 8 March partition: <b>DAU</b> = users with L1 = 1 = <b>3</b>; <b>WAU</b> = users with L7 &gt; 0 = <b>4</b>; <b>MAU</b> = users with L28 &gt; 0 = <b>4</b> (our four users are the whole product). <b>DAU/MAU = 75%</b>.`,
        `The <span class="term">L7 histogram</span> — how many users were active on 1, 2, … 7 of the last 7 days — is a <code>GROUP BY</code> on the same column, and it says more than any ratio: here one user on 5 days, one on 3 and two on 2. Mean L7 = 3, the same 12 ÷ 4 as before.`,
      ],
      callout: { kind: 'insight', text: 'One partition, one pass: DAU, WAU, MAU, the L-histogram and stickiness for any window up to 28 days.' },
      aside: [
        { kind: 'practice', text: `BigQuery: <code>SELECT COUNTIF(bits &gt;&gt; 27 = 1) AS dau, COUNTIF(bits &gt;&gt; 21 &gt; 0) AS wau, COUNTIF(bits &gt; 0) AS mau, SAFE_DIVIDE(COUNTIF(bits &gt;&gt; 27 = 1), COUNTIF(bits &gt; 0)) AS dau_over_mau FROM users_cumulated WHERE snapshot_date = '2026-03-08'</code>. With an array instead (Spark): <code>size(filter(dates_active, d -&gt; d &gt; date_sub(snapshot_date, 7)))</code> is L7.` },
        { kind: 'interview', text: `Expect “DAU/MAU went from 40% to 50% — good?” A strong answer asks why: mean L28 rose (people come more often), or MAU fell faster than DAU (casual users left). The L28 histogram from the snapshot separates the two.` },
      ],
      changes: ['+ L1 = bits >> 27 · L7 = BIT_COUNT(bits >> 21) · L28 = BIT_COUNT(bits)'],
      metrics: { activeUsers: 'DAU 3 · WAU 4 · MAU 4', lookback: '1 · 7 · 28 days', scanRows: 4, grain: 'user × snapshot_date' },
      beats: [
        { say: 'Start from the 8 March snapshot: four rows, one bitmap each.', show: ['snapshot 8 Mar'], para: 0,
          fx: [{ sweep: ['snapshot 8 Mar.101', 'snapshot 8 Mar.102', 'snapshot 8 Mar.103', 'snapshot 8 Mar.104'] }] },
        { say: 'L1 is the top bit; L7 counts the top seven bits; L28 counts all 28.', show: ['snapshot 8 Mar', 'per row'], para: 0,
          fx: [{ sweep: ['per row.L1', 'per row.L7', 'per row.L28'] }, { pulse: 'snapshot 8 Mar.101', at: 900 }] },
        { say: 'DAU counts L1 = 1: 101, 102 and 104, so 3.', show: ['per row', 'metrics 8 Mar'], para: 1,
          fx: [{ fly: ['per row.L1', 'metrics 8 Mar.DAU'], kind: 'read', label: '3' }] },
        { say: 'WAU counts L7 > 0, MAU counts L28 > 0: 4 and 4. DAU/MAU is 75%.', show: ['per row', 'metrics 8 Mar'], para: 1,
          fx: [{ fly: ['per row.L7', 'metrics 8 Mar.WAU'], kind: 'read', label: '4' }, { fly: ['per row.L28', 'metrics 8 Mar.MAU'], kind: 'read', label: '4', at: 400 }, { pulse: 'metrics 8 Mar.DAU / MAU', tone: 'good', at: 1000 }] },
        { say: 'Mean L7 is 12 ÷ 4 = 3 days, the same user-days identity as before.', show: ['metrics 8 Mar.mean L7', 'snapshot 8 Mar'], para: 2,
          fx: [{ pulse: 'metrics 8 Mar.mean L7' }] },
        { say: 'All of it from four rows of one partition. No window rescan.', show: ['4 rows read', 'one partition, one pass'], para: 2,
          fx: [{ pulse: '4 rows read', tone: 'good' }, { pulse: 'one partition, one pass', at: 400 }] },
      ],
      scene: { view: 'metrics', note: 'L1, L7, L28 per row by bit arithmetic; DAU 3, WAU 4, MAU 4, DAU/MAU 75% from the 8 March snapshot.' },
    },

    { // 5 — TECHNIQUE / date spine, ROWS vs RANGE
      chapter: 'technique', short: 'Spine',
      title: 'Date spines and the ROWS vs RANGE trap',
      body: [
        `Sometimes you do compute a rolling window with SQL — per user, or on a daily metrics table. On a <b>sparse</b> table (rows only on active days) the natural-looking <code>COUNT(*) OVER (PARTITION BY user_id ORDER BY activity_date ROWS BETWEEN 6 PRECEDING AND CURRENT ROW)</code> counts the last <b>7 rows</b>, not the last 7 days. User <code>102</code> also had rows on 20 and 24 February, so on 8 March it returns <b>5</b>; the true L7 is <b>3</b>.`,
        `Two fixes. Use a <span class="term">RANGE</span> frame, which counts by the value of the ordering key: in BigQuery <code>ORDER BY UNIX_DATE(activity_date) RANGE BETWEEN 6 PRECEDING AND CURRENT ROW</code> (RANGE needs a numeric key), in Postgres <code>RANGE BETWEEN INTERVAL '6 days' PRECEDING AND CURRENT ROW</code>. Or make the table dense with a <span class="term">date spine</span>: every date, LEFT JOINed to the activity, with 0 where nothing happened — then 7 rows really are 7 days.`,
        `The spine matters for reporting too. A day with no activity produces no row at all, so a chart skips it and a 7-row moving average quietly spans 8 days. Build the metrics table from the spine, so empty days are present as zeros.`,
      ],
      callout: { kind: 'warn', text: 'ROWS counts rows; RANGE counts values. On sparse data, a “7-day” ROWS window can reach back weeks.' },
      aside: [
        { kind: 'practice', text: `BigQuery spine: <code>SELECT d FROM UNNEST(GENERATE_DATE_ARRAY('2026-03-02', '2026-03-08')) AS d</code>; Postgres: <code>generate_series(DATE '2026-03-02', DATE '2026-03-08', INTERVAL '1 day')</code>. Many teams keep a permanent <code>dim_date</code> and join to it instead.` },
        { kind: 'gotcha', text: `A dense user × day spine costs users × days rows — mostly zeros. For per-user windows prefer RANGE or the cumulative bitmap; keep the spine for the small per-date metrics table.` },
      ],
      changes: ['+ date spine LEFT JOIN activity (zeros kept)', '~ ROWS frame → RANGE frame'],
      metrics: { activeUsers: '102 · L7 3', lookback: '7 days ≠ 7 rows', scanRows: '5 sparse · 7 dense', grain: 'date' },
      beats: [
        { say: 'User 102’s sparse rows: 20 and 24 February, then 2, 5 and 8 March.', show: ['user 102 · sparse'], para: 0,
          fx: [{ sweep: ['user 102 · sparse.20 Feb', 'user 102 · sparse.24 Feb', 'user 102 · sparse.2 Mar', 'user 102 · sparse.5 Mar', 'user 102 · sparse.8 Mar'] }] },
        { say: 'ROWS 6 PRECEDING takes up to 7 rows back from 8 March: all five, reaching into February. L7 = 5.', show: ['user 102 · sparse', 'ROWS 6 PRECEDING'], para: 0,
          fx: [{ pulse: 'ROWS 6 PRECEDING', tone: 'bad' }, { pulse: ['user 102 · sparse.20 Feb', 'user 102 · sparse.24 Feb'], tone: 'bad', at: 500 }] },
        { say: 'RANGE 6 days counts only rows dated 2 to 8 March: 3.', show: ['user 102 · sparse', 'RANGE 6 days'], para: 1,
          fx: [{ sweep: ['user 102 · sparse.2 Mar', 'user 102 · sparse.5 Mar', 'user 102 · sparse.8 Mar'] }, { pulse: 'RANGE 6 days', tone: 'good', at: 900 }] },
        { say: 'Or generate every date and LEFT JOIN the activity onto it.', show: ['GENERATE_DATE_ARRAY', 'LEFT JOIN onto every date', 'spine ⟕ user 102'], para: 1,
          fx: [{ pulse: 'GENERATE_DATE_ARRAY' }, { fly: ['user 102 · sparse', 'spine ⟕ user 102'], kind: 'write', label: 'dates', at: 400 }] },
        { say: 'Now the table is dense: 7 rows are 7 days, with zeros on 3, 4, 6 and 7 March. L7 = 3.', show: ['spine ⟕ user 102', 'dense: 7 rows'], para: 1,
          fx: [{ sweep: ['spine ⟕ user 102.3 Mar', 'spine ⟕ user 102.4 Mar', 'spine ⟕ user 102.6 Mar', 'spine ⟕ user 102.7 Mar'] }, { pulse: 'dense: 7 rows', tone: 'good', at: 1000 }] },
      ],
      scene: { view: 'spine', note: 'User 102: a ROWS frame over sparse rows reaches into February; RANGE or a date spine counts 7 real days.' },
    },

    { // 6 — TRADE-OFF / the chain
      chapter: 'tradeoff', short: 'The chain',
      title: 'The price: every day depends on yesterday',
      body: [
        `The cumulative table is cheap to read because each snapshot <b>carries</b> the past — which also means each snapshot <b>depends</b> on the one before. A backfill cannot run 90 days in parallel: it must build 5, then 6, then 7, then 8 March, in order.`,
        `Errors ride forward. If the 6 March activity was incomplete, the 7 and 8 March snapshots inherit the missing bits even though their own days were fine. A late event for 6 March, arriving on 8 March, means rebuilding 6, 7 and 8. Most teams rebuild the last few days on every run to absorb late data, and keep the raw <code>user_activity_daily</code> so any snapshot can be regenerated.`,
        `The table also grows: a row survives as long as any bit is set, and if you keep <code>first_active_date</code> for every user ever, it never shrinks. Drop rows whose map is 0 into a separate “dormant users” table, or expire old <code>snapshot_date</code> partitions.`,
      ],
      callout: { kind: 'warn', text: 'A cumulative table trades cheap reads for a sequential, stateful build. Keep the source, rebuild forward, and make every day idempotent.' },
      aside: [
        { kind: 'practice', text: `Make the job a pure function of (snapshot d − 1, activity d) that <b>overwrites</b> partition d. Then repair is a loop: for d from the first bad day to today, rebuild d. In dbt that is an incremental model with <code>insert_overwrite</code> on <code>snapshot_date</code>, run once per day in order.` },
        { kind: 'interview', text: `Interviewers like to ask “what are the downsides?” after you propose a cumulative table. Name three: sequential backfills, error propagation (and how you repair it), and unbounded growth (how you prune). Bonus: one bad snapshot can be fixed only by rebuilding everything after it.` },
      ],
      metrics: { activeUsers: 'all with a bit set', lookback: '28 days', scanRows: '1 snapshot + 1 day', grain: 'user × snapshot_date' },
      beats: [
        { say: 'Each snapshot is built from the one before plus that day’s activity.', show: ['#snap-5', '#snap-6', '#snap-7', '#snap-8', '#act-6'], para: 0,
          fx: [{ fly: ['#act-6', '#snap-6'], kind: 'write', label: '+ day' }, { fly: ['#snap-6', '#snap-7'], kind: 'read', at: 600 }, { fly: ['#snap-7', '#snap-8'], kind: 'read', at: 1100 }] },
        { say: 'So a backfill runs one day after another, never in parallel.', show: ['#snap-5', '#snap-6', '#snap-7', '#snap-8', 'backfill'], para: 0,
          fx: [{ sweep: ['#snap-5', '#snap-6', '#snap-7', '#snap-8'] }, { pulse: 'backfill', at: 1000 }] },
        { say: 'If 6 March’s activity was incomplete, the 6 March snapshot is wrong…', show: ['#act-6', '#snap-6', 'a bug on 6 Mar'], para: 1,
          fx: [{ tag: ['#act-6', 'half missing'], tone: 'bad', below: true }, { tint: ['#snap-6', 'rose'], at: 400 }] },
        { say: '…and 7 and 8 March inherit the missing bits, though their own days were fine.', show: ['#snap-6', '#snap-7', '#snap-8', 'a bug on 6 Mar'], para: 1,
          fx: [{ tint: ['#snap-7', 'rose'] }, { tint: ['#snap-8', 'rose'], at: 400 }, { pulse: 'a bug on 6 Mar', tone: 'bad', at: 700 }] },
        { say: 'The repair, or a late event for 6 March: rebuild 6, 7 and 8 in order.', show: ['#snap-6', '#snap-7', '#snap-8', 'late event for 6 Mar'], para: 1,
          fx: [{ tint: ['#snap-6', 'green'] }, { tint: ['#snap-7', 'green'], at: 400 }, { tint: ['#snap-8', 'green'], at: 800 }, { pulse: 'late event for 6 Mar', at: 1000 }] },
        { say: 'And rows pile up while any bit is set: prune dormant users or expire old partitions.', show: ['rows = everyone', '#snap-8'], para: 2,
          fx: [{ pulse: 'rows = everyone', tone: 'warn' }] },
      ],
      scene: { view: 'chain', note: 'Snapshots 5 → 6 → 7 → 8 March, each built from the one before plus that day’s activity.' },
    },

    { // 7 — NUMBERS / scan cost
      chapter: 'numbers', short: 'In numbers',
      title: 'Naive cost grows with the window; cumulative doesn’t',
      body: [
        `The naive daily job recomputes each window from <code>user_activity_daily</code>: every day it reads <b>DAU × window</b> user-day rows. At 10 million DAU that is 70 million rows for L7, <b>280 million</b> for L28 and 900 million for a 90-day window — every day, for every metric that needs it.`,
        `The cumulative job reads yesterday’s snapshot and today’s activity: with 30 million users in the snapshot, about <b>40 million rows</b>, whatever the window (the snapshot does grow a little with a longer window, because more users still have a bit set). Slide the window and watch only one side move.`,
      ],
      callout: { kind: 'insight', text: 'Naive: rows read ∝ DAU × window. Cumulative: rows read ≈ snapshot + one day, independent of the window.' },
      calc: {
        title: 'Rows read per daily refresh',
        intro: 'Naive: re-read every user-day row in the window. Cumulative: read yesterday’s snapshot plus today’s activity.',
        inputs: [
          { id: 'dau', label: 'Daily active users', min: 1, max: 50, step: 1, value: 10, fmt: v => `${v} M` },
          { id: 'win', label: 'Window length', min: 7, max: 365, step: 1, value: 28, fmt: v => `${v} days` },
          { id: 'snap', label: 'Users in the snapshot', min: 1, max: 200, step: 1, value: 30, fmt: v => `${v} M` },
        ],
        outputs: [
          { label: 'Naive rows read', value: v => v.dau * 1e6 * v.win, fmt: fmt.big, tone: () => 'bad', hint: 'DAU × window' },
          { label: 'Cumulative rows read', value: v => (v.snap + v.dau) * 1e6, fmt: fmt.big, tone: () => 'good', hint: 'snapshot + today' },
          { label: 'Naive ÷ cumulative', value: v => (v.dau * v.win) / (v.snap + v.dau), fmt: n => `${fmt.dec(n, 1)}×` },
        ],
        bars: {
          title: 'Rows read per day',
          fmt: fmt.big,
          items: v => [
            { label: 'Naive · 7 days', value: v.dau * 1e6 * 7 },
            { label: `Naive · ${v.win} days`, value: v.dau * 1e6 * v.win, tone: 'bad' },
            { label: 'Cumulative', value: (v.snap + v.dau) * 1e6, tone: 'good' },
          ],
        },
        note: v => {
          const r = (v.dau * v.win) / (v.snap + v.dau);
          return r > 1
            ? `A ${v.win}-day window re-reads <b>${fmt.big(v.dau * 1e6 * v.win)}</b> rows a day; the snapshot job reads <b>${fmt.big((v.snap + v.dau) * 1e6)}</b> — ${fmt.dec(r, 1)}× less.`
            : `With a short window and a large snapshot the naive scan is cheaper (${fmt.dec(1 / r, 1)}× fewer rows): the cumulative table pays off as windows get longer or more metrics share it.`;
        },
      },
      aside: [
        { kind: 'practice', text: `Rows are a proxy; columnar engines bill bytes. The snapshot row is wider (an <code>INT64</code> map plus dates), but the naive scan of <code>user_id</code> and <code>activity_date</code> over 28 partitions still reads far more. And the snapshot answers L1, L7 and L28 in the same pass.` },
      ],
      metrics: { activeUsers: '10 M DAU', lookback: '7 · 28 · 90 days', scanRows: '280 M vs 40 M', grain: 'user × day' },
      beats: [
        { say: 'Naive L7 re-reads 7 days of user-day rows: 70 million at 10 million DAU.', show: ['#bar-7', '#lab-bar-7', '#val-bar-7', '10 M DAU'], para: 0,
          fx: [{ grow: '#bar-7' }, { pulse: '10 M DAU', at: 300 }] },
        { say: 'L28 re-reads 28 days: 280 million rows, every day.', show: ['#bar-28', '#lab-bar-28', '#val-bar-28'], para: 0,
          fx: [{ grow: '#bar-28' }, { tag: ['#val-bar-28', '× 4'], tone: 'warn', at: 500 }] },
        { say: 'A 90-day window: 900 million. The cost grows with the window.', show: ['#bar-90', '#lab-bar-90', '#val-bar-90'], para: 0,
          fx: [{ grow: '#bar-90' }, { pulse: '#val-bar-90', tone: 'bad', at: 400 }] },
        { say: 'The cumulative job reads the 30 million-row snapshot plus today’s 10 million: 40 million, whatever the window.', show: ['#bar-cum', '#lab-bar-cum', '#val-bar-cum'], para: 1,
          fx: [{ grow: '#bar-cum' }, { tag: ['#val-bar-cum', 'flat'], tone: 'good', at: 500 }] },
      ],
      scene: { view: 'numbers', note: 'Rows read per day at 10 M DAU: naive 70 M / 280 M / 900 M for 7 / 28 / 90 days vs 40 M cumulative.' },
    },

    { // 8 — RECAP
      chapter: 'recap', short: 'Summary',
      title: 'Fold the window once a day',
      body: [
        `Model activity at <b>user × day</b>, with “active” and the day’s timezone decided once. Remember that distinct counts do not add: Σ DAU is user-days (12), not users (4). Fold the history into <code>users_cumulated</code> every day — yesterday’s snapshot <b>FULL OUTER JOIN</b> today, shift and set a bit — and read DAU, WAU, MAU, the L-histogram and stickiness from one partition.`,
        `When you do roll windows in SQL, count days, not rows: <b>RANGE</b> frames or a <b>date spine</b>. And own the chain: idempotent daily builds, forward rebuilds for late or broken days, and pruning for users who have gone quiet. Next: the same user × day grain powers retention and cohorts.`,
      ],
      callout: { kind: 'insight', text: 'User × day activity, a daily cumulative snapshot, and every active-user metric as one scan of one partition.' },
      aside: [
        { kind: 'tryit', text: `On any events table, compute 28-day MAU for each of the last 30 days the naive way, then build a cumulative table for the same days and compare bytes billed. Then break one day on purpose and practise the forward rebuild.` },
      ],
      metrics: { activeUsers: 'DAU · WAU · MAU', lookback: '1–28 days', scanRows: '1 partition', grain: 'user × snapshot_date' },
      beats: [
        { say: 'Activity lives at user × active day.', show: ['user_activity_daily', 'grain: user × active day'], para: 0,
          fx: [{ pulse: 'user_activity_daily' }] },
        { say: 'Each day folds into users_cumulated: yesterday’s snapshot joined with today.', show: ['user_activity_daily', 'users_cumulated', 'yesterday ⟗ today'], para: 0,
          fx: [{ fly: ['user_activity_daily', 'users_cumulated'], kind: 'write', label: 'today' }, { pulse: 'users_cumulated.activity_bits', at: 700 }] },
        { say: 'One scan of one snapshot gives DAU, WAU, MAU and stickiness.', show: ['users_cumulated', 'agg_active_users'], para: 0,
          fx: [{ fly: ['users_cumulated', 'agg_active_users'], kind: 'flush', label: '1 pass' }] },
        { say: 'The metrics table sits on a date spine, so empty days are zeros, not gaps.', show: ['agg_active_users', 'one row per date'], para: 1,
          fx: [{ pulse: 'one row per date', tone: 'good' }] },
      ],
      scene: { view: 'recap', note: 'user_activity_daily → users_cumulated (daily FULL OUTER JOIN) → agg_active_users on a date spine.' },
    },
  ],
};
