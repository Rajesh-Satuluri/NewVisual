/* content/retention-cohorts.js — the "Retention & Cohorts" lesson, as DATA.
   Each step is { chapter, short, title, body[], callout, aside[], changes?,
   metrics, beats, scene }, drawn by db/retention-cohorts-scene.js.

   The story: users u1–u4 sign up on Mon 5 Jan 2026 (weekly cohort W1), u5 on
   13 Jan (W2), u6 on 20 Jan (W3). We define cohorts, see three competing
   definitions of "D7 retention" on the same four users, write the SQL, read
   the cohort triangle, classify users with growth accounting, dodge the
   denominator traps, and end with the physical model. */

import { fmt } from '../db/learn-cards.js';

/* retention curve used by the numbers step: week 0 = 100%, then a curve that
   starts at w1 and decays halfway towards a plateau every week */
const curve = (k, w1, plat) => (k === 0 ? 1 : plat + (w1 - plat) * Math.pow(0.5, k - 1));
/* weekly active users in calendar week T when n new users join every week */
const wau = (T, n, w1, plat) => { let s = 0; for (let k = 0; k <= T; k++) s += n * curve(k, w1, plat); return s; };
const vals = v => ({ n: v.n, w1: v.w1 / 100, plat: Math.min(v.plat, v.w1) / 100 });

export const retentionCohortsLesson = {
  id: 'retention-cohorts',
  title: 'Retention & Cohorts',
  group: 'Product Analytics Modeling',
  summary: 'Retention is the share of a cohort that comes back. Model it as a cohort attribute on the user plus a user × day activity table, pick the retention definition on purpose (classic N-day, unbounded or bracket), read the cohort triangle, classify users with growth accounting, and divide by the cohort that could actually have returned.',
  minutes: 14,
  level: 'intermediate',
  metrics: ['cohorts', 'cohortSize', 'retainedPct', 'grain'],
  legend: [],
  goals: [
    { text: 'A cohort is fixed at the user’s start date and never changes', step: 0 },
    { text: 'Classic N-day vs unbounded vs bracket retention on the same data', step: 1 },
    { text: 'The SQL: DATE_DIFF bucket, COUNT DISTINCT, divide by cohort size', step: 2 },
    { text: 'Read the cohort triangle by row, column and diagonal', step: 3 },
    { text: 'Growth accounting: new, retained, resurrected, churned', step: 4 },
    { text: 'Denominators: immature cohorts and survivorship bias', step: 5 },
    { text: 'Why a flattening curve is what grows a product', step: 6 },
    { text: 'The physical model behind D1/D7/D30 dashboards', step: 7 },
  ],

  check: {
    q: `A dashboard averages D30 retention over every daily signup cohort of the last 60 days and shows 9%, down from 14% last quarter. The query gives cohorts younger than 30 days a retention of 0. What is the right fix?`,
    answer: 1,
    options: [
      { text: 'Switch to unbounded D30 so young cohorts get credit for activity after day 30', why: 'Unbounded retention counts day 30 or later, but a cohort that is 12 days old has had no day 30 at all. It would still be scored 0 — the problem is maturity, not the window.' },
      { text: 'Average only cohorts at least 30 days old, weighted by cohort size', why: 'Right. A cohort that has not reached day 30 has no D30 value yet: it is a blank in the triangle, not a 0. Exclude it, and weight the rest by size so a tiny cohort does not count as much as a large one.' },
      { text: 'Divide by users active on day 30 of any cohort instead of cohort size', why: 'That changes the denominator to people who already returned, which makes retention meaningless (close to 100%). The denominator is the cohort that could have returned.' },
      { text: 'Count activity rows with COUNT(*) instead of COUNT(DISTINCT user_id)', why: 'COUNT(*) counts a user once per active day or event, so retention could exceed 100%. It does nothing about immature cohorts being scored as zero.' },
    ],
  },

  steps: [
    { // 0 — SETUP / cohorts
      chapter: 'setup', short: 'Cohorts',
      title: 'A cohort is a group that started together',
      body: [
        `A <span class="term">cohort</span> is the set of users who did the same first thing in the same period — most often <b>signed up</b> in the same day, week or month. Users <code>u1</code>–<code>u4</code> signed up on Monday 5 January, so they form the 5 Jan daily cohort and part of weekly cohort <b>W1</b>; <code>u5</code> joined on 13 January (W2) and <code>u6</code> on 20 January (W3).`,
        `The cohort is a property of the <em>user</em>, fixed at the moment they start, and it never changes: <code>u1</code> is in W1 forever, however often they come back. Everything else in retention is measured against that start — a second table, <code>daily_active</code>, records which days each user did something, and retention compares the two.`,
        `Weekly and monthly cohorts smooth out day-of-week noise; daily cohorts react fastest to a release. The cohort can also be an <em>acquisition</em> cohort (by signup channel or first purchase month) — the mechanics are the same.`,
      ],
      callout: { kind: 'insight', text: 'A cohort is defined once, at the user’s start, and never moves. Retention is always “of this cohort, how many came back”.' },
      aside: [
        { kind: 'practice', text: `Store the cohort as columns on the user dimension — <code>signup_date</code> and a derived <code>cohort_week = DATE_TRUNC(signup_date, WEEK(MONDAY))</code> in BigQuery — rather than recomputing <code>MIN(event_ts)</code> in every query. Decide the week start (Monday vs Sunday) and the timezone of “day” once, in the model.` },
        { kind: 'interview', text: `Asked “how would you compute D7 retention?”, strong candidates <b>define terms first</b>: what event starts the cohort (signup, first purchase), what counts as “active” (any event vs a core action), and which D7 definition (exactly day 7, day 7 or later, or a week-1 bracket). Jumping straight to SQL is the most common miss.` },
      ],
      metrics: { cohorts: 3, cohortSize: '4 · 1 · 1', retainedPct: '—', grain: 'user' },
      beats: [
        { say: 'Six users. u1 to u4 sign up on 5 January, u5 on 13 January, u6 on 20 January.', show: ['users'], para: 0,
          fx: [{ sweep: ['users.u1', 'users.u2', 'users.u3', 'users.u4', 'users.u5', 'users.u6'] }] },
        { say: 'Bucket by signup week: u1 to u4 land in cohort W1, the week of 5 January.', show: ['users', '#bucket-1', '4 users'], para: 0,
          fx: [{ fly: ['users.u1', '#bucket-1'], kind: 'write', stay: false }, { fly: ['users.u4', '#bucket-1'], kind: 'write', stay: false, at: 300 }, { tag: ['#bucket-1', 'W1'], tone: 'info', at: 900 }] },
        { say: 'u5 joins cohort W2 and u6 joins cohort W3.', show: ['users', '#bucket-2', '#bucket-3'], para: 0,
          fx: [{ fly: ['users.u5', '#bucket-2'], kind: 'write', stay: false }, { fly: ['users.u6', '#bucket-3'], kind: 'write', stay: false, at: 400 }] },
        { say: 'The cohort is fixed at signup: u1 stays in W1 however often they come back.', show: ['#bucket-1', 'cohort = fixed at signup'], para: 1,
          fx: [{ lock: '#bucket-1', label: 'fixed' }, { pulse: 'cohort = fixed at signup', at: 400 }] },
        { say: 'Activity lives in a second table, daily_active. Retention compares it with the cohort.', show: ['daily_active', 'users'], para: 1,
          fx: [{ pulse: 'daily_active' }, { draw: ['daily_active', 'users'], at: 400 }] },
      ],
      scene: { view: 'cohorts', note: 'Users bucketed into weekly signup cohorts W1, W2, W3. The cohort is fixed at signup.' },
    },

    { // 1 — PROBLEM / three definitions of D7
      chapter: 'problem', short: 'Which D7?',
      title: 'Three “D7 retentions” from the same data',
      body: [
        `Here is what the 5 Jan cohort did in its first 16 days (day 0 is signup day). <code>u1</code> came back on days 1, 7 and 14; <code>u2</code> on day 15; <code>u3</code> on days 3 and 10 (and again on day 22); <code>u4</code> only on day 2. What is their D7 retention?`,
        `<b>Classic N-day</b> retention asks “active on <em>exactly</em> day 7?” — only <code>u1</code>, so <b>25%</b>. <b>Bracket</b> retention asks “active anywhere in days 7–13?” (week 1) — <code>u1</code> and <code>u3</code>, <b>50%</b>. <b>Unbounded</b> (or rolling) retention asks “active on day 7 <em>or any later day</em>?” — <code>u1</code>, <code>u2</code> and <code>u3</code>, <b>75%</b>.`,
        `None is wrong; they answer different questions. Classic is precise but noisy for products people don’t use daily. Bracket suits weekly-habit products. Unbounded is the complement of “never came back” — it only ever rises as data arrives, because a return on day 40 changes yesterday’s number, so it is unstable for recent cohorts.`,
      ],
      callout: { kind: 'warn', text: 'Never compare retention numbers without the definition. Same users, same events: 25%, 50% or 75% “D7 retention”.' },
      aside: [
        { kind: 'practice', text: `As SQL over <code>day_n</code> (days since cohort date): classic <code>COUNT(DISTINCT IF(day_n = 7, user_id, NULL))</code>, bracket <code>… IF(day_n BETWEEN 7 AND 13, …)</code>, unbounded <code>… IF(day_n &gt;= 7, …)</code>. Product analytics tools expose the same choice as a setting on their retention charts.` },
        { kind: 'gotcha', text: `“Day 7” can mean calendar day 7 or 7×24 hours after signup. A user who signs up at 23:50 has a 10-minute day 0 under calendar days. Pick one, and pick the timezone of the day boundary (user-local or UTC) once.` },
      ],
      metrics: { cohorts: 1, cohortSize: 4, retainedPct: '25 / 50 / 75', grain: 'user × day' },
      beats: [
        { say: 'The 5 January cohort: four users and the days each was active, day 0 being signup.', show: ['#row-u1', '#row-u2', '#row-u3', '#row-u4', '#days'], para: 0,
          fx: [{ sweep: ['#row-u1', '#row-u2', '#row-u3', '#row-u4'] }] },
        { say: 'Classic D7: active on exactly day 7? Only u1. That is 1 of 4, 25%.', show: ['#win-classic', '#lab-classic', '#row-u1', 'classic D7'], para: 1,
          fx: [{ pulse: '#dot-u1-7', tone: 'good' }, { pulse: 'classic D7', at: 600 }] },
        { say: 'Bracket week 1: active anywhere in days 7 to 13? u1 and u3 (day 10). 2 of 4, 50%.', show: ['#win-bracket', '#lab-bracket', '#row-u1', '#row-u3', 'bracket week 1'], para: 1,
          fx: [{ pulse: ['#dot-u1-7', '#dot-u3-10'], tone: 'good' }, { pulse: 'bracket week 1', at: 600 }] },
        { say: 'Unbounded D7: active on day 7 or later? u1, u3, and u2 on day 15. 3 of 4, 75%.', show: ['#win-unbounded', '#lab-unbounded', '#row-u1', '#row-u2', '#row-u3', 'unbounded D7'], para: 1,
          fx: [{ pulse: ['#dot-u1-7', '#dot-u3-10', '#dot-u2-15'], tone: 'good' }, { pulse: 'unbounded D7', at: 600 }] },
        { say: 'u4 never returns after day 2, so no definition counts them.', show: ['#row-u4'], para: 1,
          fx: [{ tag: ['#dot-u4-2', 'last seen'], tone: 'bad' }] },
        { say: 'Unbounded only rises as data arrives: u3’s visit on day 22 would count even if it were their only return.', show: ['#row-u3', '+ day 22', 'unbounded D7'], para: 2,
          fx: [{ pulse: '+ day 22', tone: 'warn' }] },
      ],
      scene: { view: 'definitions', note: 'The 5 Jan cohort over days 0–16 with three D7 windows: exactly day 7, days 7–13, day 7 or later.' },
    },

    { // 2 — SOLUTION / the SQL
      chapter: 'solution', short: 'The SQL',
      title: 'Cohort ⋈ activity, bucketed by age',
      body: [
        `The computation is a join and a bucket. Join each user’s cohort date to their activity rows, compute <code>day_n = DATE_DIFF(activity_date, cohort_date, DAY)</code> (BigQuery’s argument order is end, start), and count <b>distinct</b> users per cohort and <code>day_n</code>. For the 5 Jan cohort, <code>u1</code>’s row on 12 January becomes day 7.`,
        `Then divide by the <b>cohort size</b> — taken from the cohort table, not from the joined activity. If “active” excludes the signup itself, a user who never came back has no activity rows at all; size the cohort from the join and they silently vanish from the denominator, inflating retention. Here the size is 4, so one user on day 7 is 25%.`,
        `The result is a long, narrow table — one row per cohort per <code>day_n</code> — that pivots into the familiar grid. The same pattern gives weekly retention with <code>DATE_DIFF(…, WEEK)</code> on weekly cohorts.`,
      ],
      callout: { kind: 'tip', text: 'Numerator: COUNT(DISTINCT user_id) per cohort and day_n. Denominator: cohort size from the cohort table, joined back in.' },
      aside: [
        { kind: 'practice', text: `BigQuery: <code>SELECT c.cohort_date, DATE_DIFF(a.activity_date, c.cohort_date, DAY) AS day_n, COUNT(DISTINCT a.user_id) / ANY_VALUE(s.cohort_size) AS retention FROM cohorts c JOIN daily_active a USING (user_id) JOIN sizes s USING (cohort_date) WHERE a.activity_date &gt;= c.cohort_date GROUP BY 1, 2</code>, with <code>sizes</code> = <code>COUNT(*)</code> per cohort. Snowflake spells it <code>DATEDIFF(day, cohort_date, activity_date)</code>.` },
        { kind: 'gotcha', text: `In Postgres, <code>retained / cohort_size</code> on two integers is integer division and returns 0. Cast first: <code>retained::numeric / cohort_size</code>. And de-duplicate activity to one row per user per day before the join, or a chatty user inflates nothing but the cost.` },
      ],
      changes: ['+ day_n = DATE_DIFF(activity_date, cohort_date, DAY)', '+ cohort_retention: one row per cohort per day_n'],
      metrics: { cohorts: 1, cohortSize: 4, retainedPct: 25, grain: 'cohort × day_n' },
      beats: [
        { say: 'Start from cohorts: each user with their cohort date. All four are 5 January.', show: ['cohorts'], para: 0,
          fx: [{ sweep: ['cohorts.u1', 'cohorts.u2', 'cohorts.u3', 'cohorts.u4'] }] },
        { say: 'Join activity on user_id. u1’s activity on 12 January is 7 days after their cohort date: day 7.', show: ['cohorts', 'daily_active', 'JOIN USING (user_id)', 'DATE_DIFF'], para: 0,
          fx: [{ pulse: 'daily_active.u1 · 12 Jan' }, { tag: ['daily_active.u1 · 12 Jan', 'day_n = 7'], tone: 'info', at: 500 }, { pulse: 'DATE_DIFF', at: 900 }] },
        { say: 'Count distinct users per day_n. On day 7 that is one user, u1.', show: ['daily_active', 'cohort_retention', 'COUNT(DISTINCT'], para: 0,
          fx: [{ fly: ['daily_active.u1 · 12 Jan', 'cohort_retention.day 7'], kind: 'read', label: 'u1' }, { pulse: 'COUNT(DISTINCT', at: 700 }] },
        { say: 'Divide by the cohort size, 4, taken from the cohort table: day 7 retention is 25%.', show: ['cohorts', 'cohort_retention', '÷ cohort size'], para: 1,
          fx: [{ fly: ['cohorts', '÷ cohort size'], kind: 'read', label: '4' }, { tag: ['cohort_retention.day 7', '25%'], tone: 'good', at: 900 }] },
        { say: 'A user with no activity rows at all would vanish from a denominator sized from the join. Size it from cohorts.', show: ['cohorts', 'daily_active'], para: 1,
          fx: [{ cross: 'daily_active' }, { tag: ['cohorts', 'size = 4'], tone: 'good', at: 600 }] },
      ],
      scene: { view: 'sql', note: 'cohorts JOIN daily_active, bucket by DATE_DIFF into day_n, COUNT DISTINCT users, divide by cohort size.' },
    },

    { // 3 — TECHNIQUE / the triangle
      chapter: 'technique', short: 'Triangle',
      title: 'The cohort triangle',
      body: [
        `At production scale, pivot the result: one row per weekly cohort, one column per week since signup. W1 had 1,000 users, W2 1,200, W3 900, W4 1,100 and W5 1,300. Week 0 is 100% by definition. W1 keeps 42% in week 1, 31% in week 2, then 27% and 25% — the curve is flattening.`,
        `The grid is a <b>triangle</b> because younger cohorts have lived fewer weeks: W5 signed up last week and only has week 0. The blank cells are not zero — they have not happened yet.`,
        `Read it three ways. A <b>row</b> is one cohort ageing (its retention curve). A <b>column</b> compares cohorts at the same age — week 1 went 42%, 45%, 38%, 47%, so something hurt W3 and W4 recovered. A <b>diagonal</b> is one calendar week across all cohorts — an outage or a holiday shows up as a dip along a diagonal, not a column.`,
      ],
      callout: { kind: 'insight', text: 'Rows are curves, columns are product changes, diagonals are calendar events. Most retention insights are one of those three reads.' },
      aside: [
        { kind: 'interview', text: `A favourite follow-up: “Week-1 retention dropped for the newest cohort — what do you check?” Good answers check the <b>column</b> (did one cohort change, e.g. a new acquisition channel brought lower-intent users?) against the <b>diagonal</b> (did everyone dip that calendar week — an outage, a logging bug?) before blaming the product.` },
        { kind: 'practice', text: `Keep the stored table long (<code>cohort_week, week_n, retained, cohort_size</code>) and let the BI tool pivot it. A wide table with a column per week has to change shape every week.` },
      ],
      metrics: { cohorts: 5, cohortSize: '900–1,300', retainedPct: '38–47 (wk 1)', grain: 'cohort × week' },
      beats: [
        { say: 'Five weekly cohorts, W1 to W5, with their sizes.', show: ['#coh-W1', '#coh-W2', '#coh-W3', '#coh-W4', '#coh-W5'], para: 0,
          fx: [{ sweep: ['#coh-W1', '#coh-W2', '#coh-W3', '#coh-W4', '#coh-W5'] }] },
        { say: 'Read a row: W1 ages from 100% to 42%, 31%, 27%, 25%. The curve flattens.', show: ['#coh-W1', '#c-W1-0', '#c-W1-1', '#c-W1-2', '#c-W1-3', '#c-W1-4', 'row → one cohort ages'], para: 0,
          fx: [{ sweep: ['#c-W1-0', '#c-W1-1', '#c-W1-2', '#c-W1-3', '#c-W1-4'] }, { pulse: 'row → one cohort ages', at: 1200 }] },
        { say: 'W5 signed up last week: it only has week 0. The blanks have not happened yet.', show: ['#coh-W5', '#c-W5-0', '#c-W5-1', '#c-W5-2'], para: 1,
          fx: [{ pulse: '#c-W5-0' }, { tag: ['#c-W5-1', 'not yet'], tone: 'warn', at: 400 }] },
        { say: 'Read a column: week 1 across cohorts is 42%, 45%, 38%, 47%. W3 dipped.', show: ['#c-W1-1', '#c-W2-1', '#c-W3-1', '#c-W4-1', 'column → same age'], para: 2,
          fx: [{ sweep: ['#c-W1-1', '#c-W2-1', '#c-W3-1', '#c-W4-1'] }, { tag: ['#c-W3-1', 'dip'], tone: 'bad', at: 1100 }] },
        { say: 'Read a diagonal: these five cells all fall in the same calendar week, so an outage would dip them together.', show: ['#c-W1-4', '#c-W2-3', '#c-W3-2', '#c-W4-1', '#c-W5-0', 'diagonal → same calendar week'], para: 2,
          fx: [{ sweep: ['#c-W5-0', '#c-W4-1', '#c-W3-2', '#c-W2-3', '#c-W1-4'] }, { pulse: 'diagonal → same calendar week', at: 1200 }] },
      ],
      scene: { view: 'triangle', note: 'Weekly cohorts W1–W5 by weeks since signup. Rows are curves, columns compare cohorts, diagonals are calendar weeks.' },
    },

    { // 4 — TECHNIQUE / growth accounting
      chapter: 'technique', short: 'Growth acct',
      title: 'New, retained, resurrected, churned',
      body: [
        `Retention follows one cohort forward. <span class="term">Growth accounting</span> looks at <em>every</em> user, one period at a time, and compares this period with the last. An active user is <b>new</b> (first active period ever), <b>retained</b> (active last period too) or <b>resurrected</b> (active before, but not last period). A user active last period but not this one is <b>churned</b>.`,
        `Follow the six users by week. <code>u2</code> is new in W1, churned in W2, resurrected in W3, churned again in W4. In W4: 4 users were active in W3; add 0 new and 1 resurrected (<code>u3</code>), subtract 2 churned (<code>u2</code>, <code>u5</code>) — 3 active in W4, which matches the grid (<code>u1</code>, <code>u3</code>, <code>u6</code>).`,
        `That identity — <b>active(t) = active(t−1) + new + resurrected − churned</b> — splits a flat active-user line into its moving parts. The ratio <b>(new + resurrected) ÷ churned</b>, often called the <em>quick ratio</em>, says whether the base is growing (above 1) or shrinking (below 1). In W4 it is 1 ÷ 2 = 0.5.`,
      ],
      callout: { kind: 'insight', text: 'Every active user is new, retained or resurrected; every lost user is churned. The four states always reconcile to the active count.' },
      aside: [
        { kind: 'practice', text: `With one row per user per active week: <code>LAG(wk) OVER (PARTITION BY user_id ORDER BY wk) AS prev_wk</code>. Then <code>prev_wk IS NULL</code> → new, <code>prev_wk = wk − 1 week</code> → retained, otherwise → resurrected. Churn needs the other direction: <code>LEAD(wk)</code> is NULL or more than a week later → the user churns in <code>wk + 1 week</code>.` },
        { kind: 'interview', text: `“DAU is flat — is the product healthy?” is a growth-accounting question. A strong answer decomposes it: flat DAU with high new and high churn is a leaky bucket propped up by acquisition spend; flat DAU with low churn is a stable core. Name the four states and the identity that ties them together.` },
      ],
      changes: ['+ state per user per week: new · retained · resurrected · churned'],
      metrics: { cohorts: 3, cohortSize: 6, retainedPct: '2 of 4 (W4)', grain: 'user × week' },
      beats: [
        { say: 'u1 is new in W1 and retained every week after: active this week and last.', show: ['#g-u1-W1', '#g-u1-W2', '#g-u1-W3', '#g-u1-W4', 'u1'], para: 0,
          fx: [{ sweep: ['#g-u1-W1', '#g-u1-W2', '#g-u1-W3', '#g-u1-W4'] }] },
        { say: 'u2 is new in W1, churned in W2, resurrected in W3 and churned again in W4.', show: ['#g-u2-W1', '#g-u2-W2', '#g-u2-W3', '#g-u2-W4', 'u2'], para: 1,
          fx: [{ sweep: ['#g-u2-W1', '#g-u2-W2', '#g-u2-W3', '#g-u2-W4'] }, { pulse: '#g-u2-W3', tone: 'good', at: 1100 }] },
        { say: 'Tally W4. Four users were active in W3: u1, u2, u5 and u6.', show: ['#wk-W3', '#g-u1-W3', '#g-u2-W3', '#g-u5-W3', '#g-u6-W3', 'week W4'], para: 1,
          fx: [{ sweep: ['#g-u1-W3', '#g-u2-W3', '#g-u5-W3', '#g-u6-W3'] }, { pulse: 'week W4.active in W3', at: 900 }] },
        { say: 'u3 comes back (resurrected, +1). u2 and u5 do not (churned, −2). Nobody is new.', show: ['#g-u3-W4', '#g-u2-W4', '#g-u5-W4', 'week W4'], para: 1,
          fx: [{ fly: ['#g-u3-W4', 'week W4.+ resurrected'], kind: 'write', label: '+1' }, { fly: ['#g-u2-W4', 'week W4.− churned'], kind: 'bad', label: '−1', at: 500 }, { fly: ['#g-u5-W4', 'week W4.− churned'], kind: 'bad', label: '−1', at: 800 }] },
        { say: '4 + 0 + 1 − 2 = 3 active in W4: u1, u3 and u6. The identity reconciles.', show: ['week W4', '#g-u1-W4', '#g-u3-W4', '#g-u6-W4'], para: 2,
          fx: [{ pulse: 'week W4.= active in W4', tone: 'good' }, { sweep: ['#g-u1-W4', '#g-u3-W4', '#g-u6-W4'], at: 400 }] },
        { say: 'Quick ratio: (new + resurrected) ÷ churned = 1 ÷ 2 = 0.5. Below 1, the base is shrinking.', show: ['week W4', 'quick ratio'], para: 2,
          fx: [{ pulse: 'quick ratio', tone: 'warn' }, { tag: ['quick ratio', 'shrinking'], tone: 'bad', below: true, at: 500 }] },
      ],
      scene: { view: 'growth', note: 'Six users by week W1–W4 classified new / retained / resurrected / churned, with the W4 tally.' },
    },

    { // 5 — TRADE-OFF / denominators and survivorship
      chapter: 'tradeoff', short: 'Denominators',
      title: 'Denominators and survivorship',
      body: [
        `The commonest retention bug is in the denominator. Average week-1 retention across the triangle: W1–W4 retained 420 + 540 + 342 + 517 = 1,819 of 4,200 users, <b>43.3%</b>. But W5 has not reached week 1. Score its blank as 0% and include its 1,300 users, and you get 1,819 ÷ 5,500 = <b>33.1%</b> — a ten-point “drop” that is pure arithmetic.`,
        `So: include only cohorts <b>old enough</b> to have reached the period, and weight by cohort size (a plain average of percentages lets a 50-user cohort count as much as a 5,000-user one). The same trap hides in unbounded retention, whose recent values keep rising as late returns arrive.`,
        `The other trap is <span class="term">survivorship</span>: filtering the cohort by something that happens <em>later</em>. “Retention of users who enabled notifications” looks great partly because users who enable notifications in week 3 were, by construction, still around in week 3. Define the cohort with information available at its start, and treat later behaviour as an outcome, not a filter. Likewise, deleting churned or banned accounts from <code>dim_user</code> quietly raises every historical retention number.`,
      ],
      callout: { kind: 'warn', text: 'Blank is not zero. Exclude immature cohorts, weight by size, and never filter a cohort on something that happens after it starts.' },
      aside: [
        { kind: 'practice', text: `Make maturity explicit: <code>WHERE DATE_ADD(cohort_week, INTERVAL 2 WEEK) &lt;= CURRENT_DATE()</code> before averaging week-1 retention (the whole of week 1 must have ended), and aggregate as <code>SUM(retained) / SUM(cohort_size)</code>, never <code>AVG(retention_pct)</code>.` },
        { kind: 'gotcha', text: `Soft-delete users who leave (keep the row, flag it) so the cohort size of last March stays what it was. GDPR erasure is the exception: anonymise the identity but keep a counted row, or record the cohort sizes in the aggregate before deleting.` },
      ],
      metrics: { cohorts: 5, cohortSize: '4,200 of 5,500', retainedPct: '43.3 (not 33.1)', grain: 'cohort × week' },
      beats: [
        { say: 'Week-1 retention for W1 to W4: 1,819 of their 4,200 users returned.', show: ['#c-W1-1', '#c-W2-1', '#c-W3-1', '#c-W4-1'], para: 0,
          fx: [{ sweep: ['#c-W1-1', '#c-W2-1', '#c-W3-1', '#c-W4-1'] }] },
        { say: 'W5 has not reached week 1 yet. Its cell is blank, not zero.', show: ['#c-W5-1', '#coh-W5'], para: 0,
          fx: [{ pulse: '#c-W5-1', tone: 'warn' }] },
        { say: 'Count it as 0% and add its 1,300 users: 1,819 ÷ 5,500 = 33.1%. A fake ten-point drop.', show: ['#c-W5-1', '#coh-W5', 'blanks as 0%'], para: 0,
          fx: [{ fly: ['#coh-W5', 'blanks as 0%'], kind: 'bad', label: '+1,300' }, { cross: 'blanks as 0%', at: 900 }] },
        { say: 'Include only cohorts old enough and weight by size: 1,819 ÷ 4,200 = 43.3%.', show: ['#c-W1-1', '#c-W2-1', '#c-W3-1', '#c-W4-1', 'only cohorts old enough'], para: 1,
          fx: [{ pulse: 'only cohorts old enough', tone: 'good' }] },
        { say: 'Survivorship: filter a cohort on something that happens later and you select the users who stayed.', show: ['#coh-W1', '#c-W1-3'], para: 2,
          fx: [{ pulse: '#c-W1-3', tone: 'warn' }, { tag: ['#coh-W1', 'survivors only?'], tone: 'warn', at: 400 }] },
      ],
      scene: { view: 'pitfalls', note: 'Averaging week-1 retention: treating W5’s blank as 0% gives 33.1%; using mature cohorts only gives 43.3%.' },
    },

    { // 6 — NUMBERS / flattening curves
      chapter: 'numbers', short: 'In numbers',
      title: 'Why the curve’s floor matters most',
      body: [
        `Suppose 1,000 new users join every week and 40% come back in week 1. Curve A keeps decaying towards <b>20%</b> and flattens there; curve B decays all the way to <b>0%</b>. Their first weeks look almost the same.`,
        `Add the cohorts up. With curve B, each cohort eventually contributes nothing, so weekly actives plateau near 1,000 × (1 + 2 × 0.4) = <b>1,800</b> no matter how long you wait — a leaky bucket that only acquisition refills. With curve A, every cohort leaves 20% behind for good, so actives grow by about 200 a week, forever: <b>about 11,800</b> after a year.`,
        `That is why product teams obsess over where the retention curve <em>flattens</em>, not over day-1. Push the sliders and watch the long-run numbers.`,
      ],
      callout: { kind: 'insight', text: 'A curve that decays to zero caps your active base; a curve with a floor turns steady acquisition into steady growth.' },
      calc: {
        title: 'Retention floor → weekly active users',
        intro: `Model: week 0 = 100%, week 1 = your week-1 retention, then each week the curve closes half the gap to its floor.`,
        inputs: [
          { id: 'n', label: 'New users per week', min: 500, max: 20000, step: 500, value: 1000, fmt: v => fmt.int(v) },
          { id: 'w1', label: 'Week-1 retention', min: 10, max: 80, step: 1, value: 40, fmt: v => `${v}%` },
          { id: 'plat', label: 'Floor (long-run retention)', min: 0, max: 40, step: 1, value: 20, fmt: v => `${v}%` },
        ],
        outputs: [
          { label: 'Weekly actives after 12 weeks', value: v => { const p = vals(v); return wau(12, p.n, p.w1, p.plat); }, fmt: fmt.int },
          { label: 'Weekly actives after 52 weeks', value: v => { const p = vals(v); return wau(52, p.n, p.w1, p.plat); }, fmt: fmt.int,
            tone: v => (vals(v).plat > 0 ? 'good' : 'warn') },
          { label: 'Ceiling if the floor were 0%', value: v => { const p = vals(v); return p.n * (1 + 2 * p.w1); }, fmt: fmt.int, hint: 'n × (1 + 2 × week-1)' },
          { label: 'Added per week, long run', value: v => { const p = vals(v); return p.n * p.plat; }, fmt: fmt.int,
            tone: v => (vals(v).plat > 0 ? 'good' : 'bad') },
        ],
        bars: {
          title: 'Weekly active users over time',
          fmt: fmt.int,
          items: v => { const p = vals(v); return [
            { label: 'Week 4', value: wau(4, p.n, p.w1, p.plat) },
            { label: 'Week 12', value: wau(12, p.n, p.w1, p.plat) },
            { label: 'Week 26', value: wau(26, p.n, p.w1, p.plat) },
            { label: 'Week 52', value: wau(52, p.n, p.w1, p.plat), tone: p.plat > 0 ? 'good' : 'warn' },
            { label: 'Week 52 · floor 0%', value: wau(52, p.n, p.w1, 0), tone: 'bad' },
          ]; },
        },
        note: v => {
          const p = vals(v);
          return p.plat > 0
            ? `With a <b>${fmt.dec(p.plat * 100, 0)}%</b> floor, every cohort leaves ${fmt.int(p.n * p.plat)} users behind for good, so weekly actives reach <b>${fmt.int(wau(52, p.n, p.w1, p.plat))}</b> after a year and keep climbing.`
            : `With no floor, every cohort eventually disappears: weekly actives level off near <b>${fmt.int(p.n * (1 + 2 * p.w1))}</b>, and only more acquisition moves that line.`;
        },
      },
      aside: [
        { kind: 'interview', text: `“Which would you rather improve: D1 retention by 5 points or the long-run plateau by 2?” The plateau, for a mature product: D1 shapes the first weeks of each cohort, but the floor is what accumulates across every cohort you will ever acquire.` },
      ],
      metrics: { cohorts: 52, cohortSize: '1,000 / wk', retainedPct: '40 → 20 floor', grain: 'cohort × week' },
      beats: [
        { say: 'Two curves, both 40% in week 1. Curve A flattens at 20%.', show: ['#curve-flat', 'flattens at 20%', 'retention curve'], para: 0,
          fx: [{ pulse: 'flattens at 20%', tone: 'good' }] },
        { say: 'Curve B keeps decaying to 0%.', show: ['#curve-leaky', 'decays to 0%'], para: 0,
          fx: [{ pulse: 'decays to 0%', tone: 'bad' }] },
        { say: 'Stack 52 weekly cohorts of 1,000. With curve B, actives level off near 1,800.', show: ['#act-leaky', 'plateaus near 1,800', 'weekly active users'], para: 1,
          fx: [{ pulse: 'plateaus near 1,800', tone: 'bad' }] },
        { say: 'With curve A every cohort leaves 200 users for good: about 11,800 after a year, still climbing.', show: ['#act-flat', 'keeps growing'], para: 1,
          fx: [{ pulse: 'keeps growing', tone: 'good' }, { tag: ['#act-flat', '≈ 11,800'], tone: 'good', at: 500 }] },
      ],
      scene: { view: 'numbers', note: 'A retention curve with a 20% floor vs one that decays to zero, and the weekly active users each produces.' },
    },

    { // 7 — INSIGHT / the physical model
      chapter: 'insight', short: 'The model',
      title: 'The tables behind a retention dashboard',
      body: [
        `Three tables carry all of this. <code>dim_user</code> holds the cohort — <code>signup_date</code>, <code>cohort_week</code>, and attributes fixed at signup such as platform or acquisition channel. <code>fct_user_daily</code> has one row per user per active day, with a flag for what counts as active (here <code>is_core_active</code>, e.g. “played a song”, not merely “opened the app”).`,
        `<code>fct_user_daily</code> is the workhorse: partitioned by <code>activity_date</code> and clustered by <code>user_id</code>, it is orders of magnitude smaller than raw events and answers D1/D7/D30, DAU/WAU/MAU and growth accounting alike.`,
        `On top sits a small aggregate, <code>agg_cohort_retention</code> (<code>cohort_week, week_n, retained_users, cohort_size</code>). It is cheap to maintain: each new week only adds one new cell per cohort — a new diagonal of the triangle — so the job recomputes the latest diagonal (plus a few back, for late events) instead of the whole history.`,
      ],
      callout: { kind: 'tip', text: 'Cohort on the user, activity at user × day, a small cohort × age aggregate on top that grows one diagonal at a time.' },
      aside: [
        { kind: 'interview', text: `“Design the data model for a retention dashboard” — name the grain of each table (user; user × day; cohort × age), the definition of active as a column, where the cohort lives, and how the aggregate is maintained incrementally. Mentioning late-arriving events (reprocess the last few days) is a strong signal.` },
        { kind: 'practice', text: `Many teams keep a cumulative user table instead — one row per user per day with arrays or bitmaps of recent activity — so D30 or L28 is one row read instead of a 30-day scan. It is the same model, pre-folded; see the DAU/MAU lesson.` },
      ],
      metrics: { cohorts: 5, cohortSize: 'dim_user', retainedPct: 'agg table', grain: 'user × day' },
      beats: [
        { say: 'dim_user holds the cohort: signup date and cohort week, fixed at signup.', show: ['dim_user'], para: 0,
          fx: [{ pulse: 'dim_user.cohort_week' }, { tag: ['dim_user.cohort_week', 'fixed'], tone: 'info', at: 400 }] },
        { say: 'fct_user_daily: one row per user per active day, with the definition of active as a column.', show: ['fct_user_daily', 'dim_user', 'N : 1'], para: 0,
          fx: [{ pulse: 'fct_user_daily.is_core_active' }, { pulse: 'N : 1', at: 500 }, { tag: ['fct_user_daily', 'user × day'], tone: 'info', at: 800 }] },
        { say: 'Partitioned by date, it answers retention, active users and growth accounting alike.', show: ['fct_user_daily', 'partitioned by activity_date'], para: 1,
          fx: [{ pulse: 'partitioned by activity_date' }] },
        { say: 'Grouped by cohort and age, it feeds the small agg_cohort_retention table.', show: ['fct_user_daily', 'dim_user', 'agg_cohort_retention', 'GROUP BY cohort'], para: 2,
          fx: [{ fly: ['fct_user_daily', 'agg_cohort_retention'], kind: 'flush', label: 'rows' }, { fly: ['dim_user', 'agg_cohort_retention'], kind: 'read', label: 'cohort', at: 300 }] },
        { say: 'Each new week adds one new diagonal, so the job only recomputes the latest weeks.', show: ['agg_cohort_retention', 'each new week adds one diagonal'], para: 2,
          fx: [{ grow: 'agg_cohort_retention.week_n' }, { pulse: 'each new week adds one diagonal', at: 400 }] },
      ],
      scene: { view: 'model', note: 'dim_user (cohort), fct_user_daily (user × day activity) and agg_cohort_retention (cohort × week).' },
    },

    { // 8 — RECAP
      chapter: 'recap', short: 'Summary',
      title: 'Define, bucket, divide',
      body: [
        `Retention is “of this cohort, how many came back”. Fix the <b>cohort</b> at the user’s start; define <b>active</b> as a deliberate column; choose the window — <b>classic</b> exactly-day-N, <b>bracket</b>, or <b>unbounded</b> day-N-or-later — because the same users gave 25%, 50% and 75%. Compute it as cohort ⋈ activity, bucketed by <code>DATE_DIFF</code>, <code>COUNT(DISTINCT)</code> over the cohort size.`,
        `Read the triangle by rows (curves), columns (cohorts at the same age) and diagonals (calendar weeks). Use growth accounting — new, retained, resurrected, churned — to explain a flat active-user line. Exclude immature cohorts, weight by size, and never filter a cohort on what happens later. Next, the same discipline applied to ordered steps: funnels.`,
      ],
      callout: { kind: 'insight', text: 'Cohort at start, activity at user × day, the window chosen on purpose, and the denominator = everyone who could have returned.' },
      aside: [
        { kind: 'tryit', text: `Take any events table and compute classic, bracket and unbounded D7 side by side for the last ten daily cohorts. Then compute week-1 retention averaged across cohorts twice — with and without the immature ones — and see how far apart they are.` },
      ],
      metrics: { cohorts: 5, cohortSize: 'from cohort table', retainedPct: 'defined', grain: 'cohort × age' },
      beats: [
        { say: 'The cohort lives on the user, fixed at signup.', show: ['dim_user'], para: 0,
          fx: [{ pulse: 'dim_user.cohort_week' }] },
        { say: 'Activity lives at user × day, with active defined once as a column.', show: ['fct_user_daily'], para: 0,
          fx: [{ pulse: 'fct_user_daily' }, { sweep: ['fct_user_daily.activity_date', 'fct_user_daily.user_id', 'fct_user_daily.is_core_active'], at: 300 }] },
        { say: 'Bucket by age, count distinct users, divide by the cohort size.', show: ['agg_cohort_retention', 'cohort × age'], para: 0,
          fx: [{ fly: ['fct_user_daily', 'agg_cohort_retention'], kind: 'flush' }, { pulse: 'cohort × age', at: 700 }] },
        { say: 'Then read it by rows, columns and diagonals, and keep the denominators honest.', show: [], para: 1,
          fx: [{ pulse: 'agg_cohort_retention', tone: 'good' }] },
      ],
      scene: { view: 'recap', note: 'Cohort on dim_user, activity at user × day, retention as cohort × age over cohort size.' },
    },
  ],
};
