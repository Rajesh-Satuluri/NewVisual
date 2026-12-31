/* content/sql-practice-metrics.js — "SQL Practice: Product Metrics", as DATA.
   Each step is { chapter, short, title, body[], callout, aside[], metrics,
   beats, scene, task }, drawn by db/sql-practice-metrics-scene.js.

   One small product, "Docly" (a docs app), and the metric queries product
   companies ask in SQL rounds: clean the event log, DAU with zero days and
   Monday weeks, DAU/MAU, D1/D7 cohort retention, an ordered windowed funnel,
   growth accounting, A/B assignment hygiene, SCD2 as-of revenue, ARPU and the
   median, and a signup-month summary without fan-out. Every task runs in the
   browser on SQLite (sql.js) against the tables below; every number in the
   prose and the scene is what the reference query returns (data as of
   31 Mar 2026). */

/* ── hands-on data (SQLite) ────────────────────────────────────────────────
   users: u1–u3 sign up Mon 5 Jan, u4–u5 Mon 2 Feb, u6 Mon 16 Feb, u7–u8
   Mon 2 Mar, u9 Fri 27 Mar. events: 29 raw rows; e11 is delivered twice and
   e17 (u7) is stamped 10 minutes before u7's signup day. From step 1 on,
   `events` is the clean log (27 rows). */
const USERS = `CREATE TABLE users (user_id TEXT PRIMARY KEY, signup_date TEXT);
INSERT INTO users VALUES
('u1','2026-01-05'),('u2','2026-01-05'),('u3','2026-01-05'),
('u4','2026-02-02'),('u5','2026-02-02'),('u6','2026-02-16'),
('u7','2026-03-02'),('u8','2026-03-02'),('u9','2026-03-27');`;

const EV = [
  ['e01', 'u1', '2026-01-05 09:00:00', 'view_template'],
  ['e02', 'u1', '2026-01-05 09:05:00', 'create_doc'],
  ['e03', 'u1', '2026-01-06 10:00:00', 'share_doc'],
  ['e04', 'u1', '2026-01-12 18:00:00', 'app_open'],
  ['e05', 'u2', '2026-01-05 11:00:00', 'app_open'],
  ['e06', 'u2', '2026-01-06 12:00:00', 'create_doc'],
  ['e07', 'u3', '2026-01-05 15:00:00', 'create_doc'],
  ['e08', 'u3', '2026-01-05 15:20:00', 'view_template'],
  ['e09', 'u4', '2026-02-02 10:00:00', 'view_template'],
  ['e10', 'u5', '2026-02-02 13:00:00', 'view_template'],
  ['e11', 'u4', '2026-02-03 08:15:00', 'create_doc'],
  ['e11', 'u4', '2026-02-03 08:15:00', 'create_doc', 'dup'],
  ['e12', 'u4', '2026-02-09 21:00:00', 'app_open'],
  ['e13', 'u1', '2026-02-10 08:00:00', 'app_open'],
  ['e14', 'u5', '2026-02-14 13:00:00', 'create_doc'],
  ['e15', 'u6', '2026-02-16 10:00:00', 'app_open'],
  ['e16', 'u2', '2026-02-20 19:00:00', 'app_open'],
  ['e17', 'u7', '2026-03-01 23:50:00', 'app_open', 'early'],
  ['e18', 'u8', '2026-03-02 09:00:00', 'view_template'],
  ['e19', 'u8', '2026-03-02 09:10:00', 'create_doc'],
  ['e20', 'u1', '2026-03-03 12:00:00', 'app_open'],
  ['e21', 'u7', '2026-03-03 08:00:00', 'app_open'],
  ['e22', 'u4', '2026-03-05 18:30:00', 'app_open'],
  ['e23', 'u3', '2026-03-06 20:00:00', 'app_open'],
  ['e24', 'u5', '2026-03-08 11:00:00', 'app_open'],
  ['e25', 'u8', '2026-03-09 08:00:00', 'share_doc'],
  ['e26', 'u7', '2026-03-09 19:00:00', 'app_open'],
  ['e27', 'u9', '2026-03-27 16:00:00', 'app_open'],
  ['e28', 'u9', '2026-03-28 09:30:00', 'app_open'],
];
const evTable = rows => `CREATE TABLE events (event_id TEXT, user_id TEXT, event_ts TEXT, event_name TEXT);
INSERT INTO events VALUES
${rows.map(r => `('${r.slice(0, 4).join("','")}')`).join(',\n')};`;
const EVENTS_RAW = evTable(EV);
const EVENTS = evTable(EV.filter(r => !r[4]));

const ORDERS = `CREATE TABLE orders (order_id TEXT, user_id TEXT, order_date TEXT, amount REAL);
INSERT INTO orders VALUES
('o1','u1','2026-01-06',9),('o2','u2','2026-01-06',24),('o3','u5','2026-02-14',12),
('o4','u2','2026-01-20',9),('o5','u1','2026-03-03',120),('o6','u3','2026-03-06',18),
('o7','u5','2026-03-15',24),('o8','u1','2026-03-20',30),('o9','u8','2026-03-22',48),
('o10','u1','2026-03-29',9);`;

const ASSIGN = `CREATE TABLE assignments (user_id TEXT, variant TEXT, assigned_at TEXT);
INSERT INTO assignments VALUES
('u2','treatment','2026-02-01'),('u3','control','2026-02-01'),('u4','control','2026-02-02'),
('u5','treatment','2026-02-02'),('u2','treatment','2026-02-05'),('u6','control','2026-02-16'),
('u7','treatment','2026-03-02'),('u8','control','2026-03-02'),('u8','treatment','2026-03-04');`;

const DIM = `CREATE TABLE dim_user (user_id TEXT, plan TEXT, valid_from TEXT, valid_to TEXT);
INSERT INTO dim_user VALUES
('u1','basic','2026-01-05','2026-03-01'),('u1','pro','2026-03-01','9999-12-31'),
('u2','pro','2026-01-05','9999-12-31'),
('u3','basic','2026-01-05','2026-03-15'),('u3','free','2026-03-15','9999-12-31'),
('u4','free','2026-02-02','9999-12-31'),
('u5','basic','2026-02-02','2026-03-15'),('u5','pro','2026-03-15','9999-12-31'),
('u6','free','2026-02-16','9999-12-31'),('u7','basic','2026-03-02','9999-12-31'),
('u8','pro','2026-03-02','9999-12-31'),('u9','free','2026-03-27','9999-12-31');`;

const link = (slug, text) => `<a href="#/${slug}">${text}</a>`;

export const sqlPracticeMetricsLesson = {
  id: 'sql-practice-metrics',
  title: 'SQL Practice: Product Metrics',
  group: 'Interactive Labs',
  summary: 'Write the metric queries product companies ask in SQL rounds, on one small product’s tables: clean the event log, DAU with zero days and Monday weeks, DAU/MAU, D1/D7 cohort retention, an ordered funnel, growth accounting, A/B assignment checks, SCD2 as-of revenue, ARPU and the median, and a summary without join fan-out. Every query runs in your browser and is checked against the answer.',
  minutes: 40,
  level: 'intermediate',
  metrics: ['pmQuestion', 'grain', 'pmAnswer', 'pmTrap'],
  legend: [],
  goals: [
    { text: 'Deduplicate an event log with ROW_NUMBER and drop pre-signup noise', step: 0 },
    { text: 'DAU over a calendar spine; WAU keyed by the Monday week start', step: 1 },
    { text: 'DAU/MAU stickiness from user-days over every calendar day', step: 2 },
    { text: 'D1/D7 retention by daily cohort, mature cohorts only', step: 3 },
    { text: 'An ordered, windowed funnel instead of “who did each event”', step: 4 },
    { text: 'Growth accounting: new, retained, resurrected, churned', step: 5 },
    { text: 'A/B hygiene: both-arm users out, conversions after exposure', step: 6 },
    { text: 'Revenue by the plan the user had when they paid (SCD2 as-of)', step: 7 },
    { text: 'ARPU vs ARPPU, and the median in SQLite', step: 8 },
    { text: 'Pre-aggregate before joining so nothing fans out', step: 9 },
  ],

  check: {
    q: `A teammate builds the signup-month summary in one query: <code>users LEFT JOIN orders LEFT JOIN events</code> (March events), then <code>SUM(amount)</code> and <code>COUNT(DISTINCT …)</code> per month. Users and buyers come out right, but March-cohort revenue is 144 instead of 48. What is the fix?`,
    answer: 2,
    options: [
      { text: 'Change <code>SUM(amount)</code> to <code>SUM(DISTINCT amount)</code>', why: 'That only works by luck: two different orders with the same amount (u1 has two 9s) would collapse into one. It hides the duplication instead of removing it.' },
      { text: 'Use INNER JOINs so users without orders drop out', why: 'Inner joins remove the users with no orders or no March events, so the users column and the percentages go wrong, and u8’s three events still multiply its order.' },
      { text: 'Aggregate orders and events to one row per user in CTEs, then join', why: 'Right. Orders and events are both one-to-many from users; joined together they multiply (u8: 1 order × 3 events). Collapse each to the join key first and every join is one-to-one.' },
      { text: 'Divide the revenue by the number of events per user', why: 'That patches one symptom with arithmetic that breaks as soon as a user has several orders and several events. The cause is the many-to-many join, not the formula.' },
    ],
  },

  steps: [
    { // 0 — SETUP / dedupe
      chapter: 'setup', short: 'Clean log',
      title: 'The dataset, and cleaning the event log first',
      body: [
        `Every task in this lab runs on one small product, <b>Docly</b>, a docs app: <code>users</code> (u1–u9 with a <code>signup_date</code>), <code>events</code> (<code>app_open</code>, <code>view_template</code>, <code>create_doc</code>, <code>share_doc</code>), <code>orders</code>, an A/B <code>assignments</code> log and a <code>dim_user</code> plan history. Data runs to 31 March 2026. Your query runs in the browser on SQLite (<b>SQLite dialect</b>): dates are text like <code>'2026-03-02'</code>, you use <code>date()</code>, <code>strftime()</code> and <code>julianday()</code> instead of <code>DATE_TRUNC</code> or <code>INTERVAL</code>, and <code>1.0 * x / y</code> avoids integer division. Peek at the tables above the editor.`,
        `Raw event logs are dirty. Mobile SDKs retry, so the same event arrives twice: <code>e11</code> (u4 creating a doc at 08:15 on 3 Feb) is in the log two times. Clocks drift, so <code>e17</code> from u7 is stamped 23:50 on 1 March, the evening <em>before</em> u7 signed up. Count raw rows and u4 looks more engaged than they are and u7 is active before they exist.`,
        `The fix is one cleaning step that everything else reads: keep one row per <code>event_id</code> with <code>ROW_NUMBER() OVER (PARTITION BY event_id ORDER BY event_ts) = 1</code>, and drop events dated before the user’s signup. 29 raw rows become 27. From the next step on, <code>events</code> is this clean log.`,
      ],
      callout: { kind: 'tip', text: 'Clean once, at the bottom of the stack. If every metric query dedupes on its own, two dashboards will disagree the day someone forgets.' },
      aside: [
        { kind: 'practice', text: `In a warehouse this is the staging model: BigQuery and Snowflake support <code>QUALIFY ROW_NUMBER() OVER (PARTITION BY event_id ORDER BY ingested_at) = 1</code>, which filters on the window without a subquery. SQLite has no <code>QUALIFY</code>, so wrap the window in a CTE and filter <code>WHERE rn = 1</code>.` },
        { kind: 'interview', text: `“Deduplicate this table” is the warm-up of most SQL rounds. Interviewers listen for <b>which key</b> defines a duplicate (the event id, not the whole row: a retried event may differ in <code>ingested_at</code>), and <b>which copy you keep</b> (the <code>ORDER BY</code> inside the window). <code>SELECT DISTINCT *</code> only works when the copies are identical.` },
      ],
      metrics: { pmQuestion: 'Clean events per user', grain: 'event', pmAnswer: '29 → 27 rows', pmTrap: 'Duplicate delivery' },
      beats: [
        { say: 'Docly’s raw event log: one row per event, 29 rows, read with users and their signup dates.', show: ['#tbl-events', '#tbl-users'], para: 0,
          fx: [{ sweep: ['#tbl-events', '#tbl-users'] }] },
        { say: 'e11 arrives twice: the same event_id, the same timestamp. Count rows and u4 gets one extra event.', show: ['#tbl-events'], para: 1,
          fx: [{ pulse: '#ev-e11' }, { pulse: '#ev-dup', tone: 'bad', at: 400 }] },
        { say: 'e17 is stamped 23:50 on 1 March, but u7 signed up on 2 March: an event before the user exists.', show: ['#tbl-events', '#tbl-users'], para: 1,
          fx: [{ draw: ['#ev-early', '#usr-u7'], tone: 'bad' }, { tag: ['#ev-early', 'early'], tone: 'bad', at: 500 }] },
        { say: 'Keep row 1 per event_id, and only events on or after the signup date.', show: ['#fix-dup', '#fix-early', '#tbl-events'], para: 2,
          fx: [{ pulse: '#fix-dup' }, { cross: '#ev-dup', at: 400 }, { pulse: '#fix-early', at: 900 }, { cross: '#ev-early', at: 1200 }] },
        { say: 'Clean counts per user: u4 drops from 5 to 4, u7 from 3 to 2. 27 rows remain.', show: ['#tbl-clean', '#rows-note'], para: 2,
          fx: [{ fly: ['#tbl-users', '#cl-u4'], kind: 'flush', stay: false }, { pulse: ['#cl-u4', '#cl-u7'], tone: 'good', at: 500 }, { pulse: '#rows-note', at: 900 }] },
      ],
      scene: { view: 'dedupe', note: 'The raw log has a duplicate delivery (e11) and a pre-signup event (e17). Cleaned: 27 rows.' },
      task: {
        kind: 'sql', title: 'Clean the event log',
        prompt: `<code>events</code> here is the <b>raw</b> log. Count each user’s <b>clean</b> events: keep one row per <code>event_id</code>, and drop events whose date is before the user’s <code>signup_date</code>. One row per user, columns <code>user_id</code>, <code>events</code>, ordered by <code>user_id</code>.`,
        setup: USERS + '\n' + EVENTS_RAW,
        tables: ['users', 'events'],
        starter: `SELECT user_id, COUNT(*) AS events
FROM events
GROUP BY user_id
ORDER BY user_id;`,
        solution: `WITH ranked AS (
  SELECT e.*,
         ROW_NUMBER() OVER (PARTITION BY event_id ORDER BY event_ts) AS rn
  FROM events e
)
SELECT r.user_id, COUNT(*) AS events
FROM ranked r
JOIN users u ON u.user_id = r.user_id
WHERE r.rn = 1
  AND date(r.event_ts) >= u.signup_date
GROUP BY r.user_id
ORDER BY r.user_id;`,
        ordered: true,
        hints: [
          `Two problems: the same <code>event_id</code> appears twice, and one event is dated before its user signed up.`,
          `Number the copies with <code>ROW_NUMBER() OVER (PARTITION BY event_id ORDER BY event_ts) AS rn</code> in a CTE and keep <code>rn = 1</code>.`,
          `Join <code>users</code> and keep <code>date(event_ts) &gt;= signup_date</code> (<code>date()</code> cuts the time off the timestamp).`,
        ],
        explain: `u4 drops from 5 to 4 (the duplicate <code>e11</code>) and u7 from 3 to 2 (the pre-signup <code>e17</code>). <code>SELECT DISTINCT</code> would also remove this duplicate, because the copies are identical; <code>ROW_NUMBER</code> also works when they differ in a column like <code>ingested_at</code>.`,
      },
    },

    { // 1 — TECHNIQUE / DAU + WAU
      chapter: 'technique', short: 'DAU',
      title: 'Daily actives need a calendar; weekly actives need a Monday',
      body: [
        `<span class="term">DAU</span> is the number of <b>distinct</b> users with at least one event that day. In the week of Monday 2 March, Docly’s DAU is 1, 2, 0, 1, 1, 0, 1. Two of those are zeros, and a plain <code>GROUP BY date(event_ts)</code> cannot produce them: a day with no events has no rows to group. A chart drawn from that query silently skips Wednesday and Saturday. The fix is a <span class="term">date spine</span> (a calendar table, or a recursive CTE) that you <code>LEFT JOIN</code> the events onto. ${link('active-users-cumulative', 'Active Users &amp; Cumulative Tables')} covers how warehouses precompute this.`,
        `<code>COUNT(DISTINCT user_id)</code>, not <code>COUNT(*)</code>: on 2 March u8 viewed a template and created a doc, two events but one active user.`,
        `<span class="term">WAU</span> groups by week, and SQLite has no <code>DATE_TRUNC</code>. The Monday on or before a day is <code>date(d, '-6 day', 'weekday 1')</code>: go back six days, then forward to the next Monday. The tempting <code>date(d, 'weekday 1', '-7 day')</code> is wrong exactly on Mondays: <code>'weekday 1'</code> leaves a Monday unchanged, so 2 March becomes 23 February. Docly has events on seven Mondays, so that bug moves a lot of activity into the wrong week.`,
      ],
      callout: { kind: 'warn', text: 'A missing row is not a zero. Any time series built with GROUP BY over events needs a spine, or the gaps disappear from the chart.' },
      aside: [
        { kind: 'gotcha', text: `Each engine spells week-start differently: BigQuery <code>DATE_TRUNC(d, WEEK(MONDAY))</code> (plain <code>WEEK</code> starts on Sunday), Postgres and Snowflake <code>DATE_TRUNC('week', d)</code> (Monday by default in Postgres; Snowflake follows <code>WEEK_START</code>). Say which one you mean, and test it on a Monday and a Sunday.` },
        { kind: 'interview', text: `For “plot DAU for last month”, a strong answer generates the dates first (<code>GENERATE_DATE_ARRAY</code> in BigQuery, <code>generate_series</code> in Postgres, a recursive CTE here), then <code>LEFT JOIN</code>s and counts distinct users, and mentions the timezone the day boundary uses.` },
      ],
      metrics: { pmQuestion: 'DAU, week of 2 Mar', grain: 'day', pmAnswer: '1,2,0,1,1,0,1', pmTrap: 'Missing zero days' },
      beats: [
        { say: 'DAU for the week of Monday 2 March: distinct users per day.', show: ['#dau-title', '#day-03-02', '#day-03-03', '#day-03-04', '#day-03-05', '#day-03-06', '#day-03-07', '#day-03-08'], para: 0,
          fx: [{ sweep: ['#day-03-02', '#day-03-03', '#day-03-04', '#day-03-05', '#day-03-06', '#day-03-07', '#day-03-08'] }] },
        { say: 'Wednesday and Saturday have no events, so GROUP BY never sees them. The spine supplies them as 0.', show: ['#day-03-04', '#day-03-07', '#zero-note'], para: 0,
          fx: [{ tag: ['#day-03-04', '0, not missing'], tone: 'warn' }, { pulse: '#day-03-07', at: 400 }, { pulse: '#zero-note', at: 800 }] },
        { say: 'On 2 March u8 has two events but is one active user: count distinct users.', show: ['#day-03-02', '#distinct-note'], para: 1,
          fx: [{ tag: ['#day-03-02', 'u8 × 2 events'], tone: 'info' }, { pulse: '#distinct-note', at: 500 }] },
        { say: 'Weekly actives key each day to its Monday: go back six days, then forward to a Monday.', show: ['#tbl-wau', '#wk-good'], para: 2,
          fx: [{ pulse: '#wk-good' }, { fly: ['#day-03-05', '#wk-03-02'], kind: 'read', at: 400 }, { tag: ['#wk-03-02', '6 users'], tone: 'good', at: 1000 }] },
        { say: 'The tempting version maps Monday 2 March to 23 February, a week too early.', show: ['#wk-bad', '#wk-bad-note', '#tbl-wau'], para: 2,
          fx: [{ cross: '#wk-bad' }, { pulse: '#wk-bad-note', tone: 'bad', at: 400 }] },
      ],
      scene: { view: 'dau', note: 'DAU for 2–8 March, including two zero days, and WAU keyed by Monday week start.' },
      task: [
        {
          kind: 'sql', title: 'DAU with the zero days',
          prompt: `Daily active users for <b>2–8 March 2026</b>: one row per calendar day, including days nobody was active (DAU 0). Columns <code>day</code> (<code>'YYYY-MM-DD'</code>), <code>dau</code>, ordered by <code>day</code>.`,
          setup: USERS + '\n' + EVENTS,
          tables: ['events'],
          starter: `SELECT date(event_ts) AS day, COUNT(*) AS dau
FROM events
WHERE date(event_ts) BETWEEN '2026-03-02' AND '2026-03-08'
GROUP BY day
ORDER BY day;`,
          solution: `WITH RECURSIVE days(day) AS (
  SELECT '2026-03-02'
  UNION ALL
  SELECT date(day, '+1 day') FROM days WHERE day < '2026-03-08'
)
SELECT d.day, COUNT(DISTINCT e.user_id) AS dau
FROM days d
LEFT JOIN events e ON date(e.event_ts) = d.day
GROUP BY d.day
ORDER BY d.day;`,
          ordered: true,
          hints: [
            `The starter has two bugs: it counts events, not users, and it has no row for a day without events.`,
            `Build the seven days with <code>WITH RECURSIVE days(day) AS (SELECT '2026-03-02' UNION ALL SELECT date(day, '+1 day') FROM days WHERE day &lt; '2026-03-08')</code>.`,
            `<code>LEFT JOIN events e ON date(e.event_ts) = d.day</code> and <code>COUNT(DISTINCT e.user_id)</code>: it counts NULL as nothing, so empty days give 0.`,
          ],
          explain: `1, 2, 0, 1, 1, 0, 1. The spine brings back Wednesday 4 and Saturday 7 March as zeros, and <code>COUNT(DISTINCT user_id)</code> counts u8 once on 2 March (two events).`,
        },
        {
          kind: 'sql', title: 'WAU by Monday week',
          prompt: `Weekly active users for every week that has activity. A week starts on <b>Monday</b>. Columns <code>week_start</code> (the Monday, <code>'YYYY-MM-DD'</code>) and <code>wau</code> (distinct users), ordered by <code>week_start</code>.`,
          setup: USERS + '\n' + EVENTS,
          tables: ['events'],
          starter: `SELECT date(event_ts, 'weekday 1', '-7 day') AS week_start,
       COUNT(DISTINCT user_id) AS wau
FROM events
GROUP BY week_start
ORDER BY week_start;`,
          solution: `SELECT date(event_ts, '-6 day', 'weekday 1') AS week_start,
       COUNT(DISTINCT user_id) AS wau
FROM events
GROUP BY week_start
ORDER BY week_start;`,
          ordered: true,
          hints: [
            `Run the starter and look at <code>2025-12-29</code>: u1–u3 signed up on Monday 5 January, yet their signup day landed in the week before.`,
            `<code>'weekday 1'</code> moves forward to the next Monday <em>or stays put</em> if the day already is a Monday, so subtracting 7 days afterwards is wrong on Mondays.`,
            `Go back six days first, then forward to a Monday: <code>date(event_ts, '-6 day', 'weekday 1')</code>.`,
          ],
          explain: `Eight weeks, with 6 users in the week of 2 March. The starter’s <code>date(d, 'weekday 1', '-7 day')</code> is right Tuesday to Sunday and a week early on every Monday, which is when Docly’s users sign up.`,
        },
      ],
    },

    { // 2 — TECHNIQUE / DAU/MAU
      chapter: 'technique', short: 'DAU/MAU',
      title: 'Stickiness: average DAU over MAU',
      body: [
        `<span class="term">DAU/MAU</span> (stickiness) asks: of the people who used the product this month, what share uses it on a typical day? <b>MAU</b> is distinct users in the month. <b>Average DAU</b> is the number of <span class="term">user-days</span> (distinct user × day pairs) divided by the number of days in the month: <em>every</em> calendar day, including the ones nobody visited.`,
        `Docly in January: 3 users, 6 user-days, 31 days, so average DAU is 0.19 and DAU/MAU is <b>6.5%</b>. February: 5 users, 8 user-days over 28 days, 5.7%. March: 7 users, 10 user-days, 4.6%. MAU grew and stickiness fell, because most new users show up once or twice: a pattern worth spotting in an interview.`,
        `The trap is averaging the daily DAU rows a <code>GROUP BY day</code> returns. Those rows exist only for days with activity, so January becomes 6 ÷ 3 active days = 2 users a day and DAU/MAU 66.7%. Divide by the calendar, not by the rows you happen to have.`,
      ],
      callout: { kind: 'insight', text: 'An average over “the rows I have” is an average over the days something happened. Say what the denominator is, then make the query use it.' },
      aside: [
        { kind: 'practice', text: `The number of days in a month in SQLite: <code>strftime('%d', date(day, 'start of month', '+1 month', '-1 day'))</code> (31, 28, 31). Many teams prefer a rolling version: DAU for a day over MAU for the 28 days ending that day, which avoids short and long months. ${link('active-users-cumulative', 'Active Users &amp; Cumulative Tables')} shows how to keep it cheap.` },
        { kind: 'interview', text: `Asked “is 20% DAU/MAU good?”, a strong answer says it depends on the product’s natural frequency (a messaging app aims at 50%+, a tax app is fine at 2%) and that the ratio drops when acquisition spikes, because new users have not formed a habit yet.` },
      ],
      metrics: { pmQuestion: 'DAU/MAU by month', grain: 'user × day', pmAnswer: '6.5 / 5.7 / 4.6%', pmTrap: '÷ active days only' },
      beats: [
        { say: 'Three months of Docly: MAU, user-days and the days in each month.', show: ['#mo-jan', '#mo-feb', '#mo-mar'], para: 0,
          fx: [{ sweep: ['#mau-jan', '#mau-feb', '#mau-mar'] }] },
        { say: 'A user-day is one distinct user on one day: u8’s two events on 2 March are one user-day.', show: ['#ud-note', '#mo-mar'], para: 0,
          fx: [{ pulse: '#ud-note' }, { pulse: '#ud-mar', at: 400 }] },
        { say: 'January: 6 user-days over 31 days is 0.19 a day; over 3 users that is 6.5%.', show: ['#mo-jan', '#right-way'], para: 1,
          fx: [{ fly: ['#ud-jan', '#avg-jan'], kind: 'read' }, { fly: ['#days-jan', '#avg-jan'], kind: 'read', at: 300 }, { tag: ['#pct-jan', '6.5%'], tone: 'good', at: 900 }] },
        { say: 'Divide by active days only and January jumps to 66.7%.', show: ['#wrong-way', '#right-way'], para: 2,
          fx: [{ cross: '#wrong-way' }, { pulse: '#right-way', tone: 'good', at: 500 }] },
        { say: 'MAU grows 3, 5, 7 while stickiness falls: new users visit once or twice.', show: ['#mo-jan', '#mo-feb', '#mo-mar', '#trend-note'], para: 1,
          fx: [{ sweep: ['#pct-jan', '#pct-feb', '#pct-mar'] }, { pulse: '#trend-note', at: 800 }] },
      ],
      scene: { view: 'stickiness', note: 'DAU/MAU per month from user-days over every calendar day: 6.5%, 5.7%, 4.6%.' },
      task: {
        kind: 'sql', title: 'DAU/MAU by month',
        prompt: `One row per month with activity. Columns <code>month</code> (<code>'YYYY-MM'</code>), <code>mau</code> (distinct users), <code>avg_dau</code> = user-days ÷ days in the month, rounded to <b>2</b> decimals, and <code>dau_mau_pct</code> = 100 × the <em>unrounded</em> average DAU ÷ MAU, rounded to <b>1</b> decimal. Ordered by <code>month</code>.`,
        setup: USERS + '\n' + EVENTS,
        tables: ['events'],
        starter: `WITH daily AS (
  SELECT date(event_ts) AS day, COUNT(DISTINCT user_id) AS dau
  FROM events
  GROUP BY day
)
SELECT strftime('%Y-%m', day) AS month,
       NULL AS mau,
       ROUND(AVG(dau), 2) AS avg_dau,
       NULL AS dau_mau_pct
FROM daily
GROUP BY month
ORDER BY month;`,
        solution: `WITH user_days AS (
  SELECT DISTINCT user_id, date(event_ts) AS day FROM events
)
SELECT strftime('%Y-%m', day) AS month,
       COUNT(DISTINCT user_id) AS mau,
       ROUND(1.0 * COUNT(*)
         / strftime('%d', date(day, 'start of month', '+1 month', '-1 day')), 2) AS avg_dau,
       ROUND(100.0 * COUNT(*)
         / strftime('%d', date(day, 'start of month', '+1 month', '-1 day'))
         / COUNT(DISTINCT user_id), 1) AS dau_mau_pct
FROM user_days
GROUP BY month
ORDER BY month;`,
        ordered: true,
        hints: [
          `<code>AVG(dau)</code> in the starter averages only over days that have rows. January has 31 days, but only 3 of them have events.`,
          `Make one row per user-day with <code>SELECT DISTINCT user_id, date(event_ts) AS day</code>. Per month, <code>COUNT(*)</code> of those is the user-days and <code>COUNT(DISTINCT user_id)</code> is MAU.`,
          `Days in the month: <code>strftime('%d', date(day, 'start of month', '+1 month', '-1 day'))</code>. Multiply by <code>1.0</code> or <code>100.0</code> first so the division is not an integer division.`,
        ],
        explain: `January 3 users, 0.19, 6.5%; February 5, 0.29, 5.7%; March 7, 0.32, 4.6%. Averaging the daily rows gives 2.0 for January, as if someone were active every day.`,
      },
    },

    { // 3 — TECHNIQUE / retention
      chapter: 'technique', short: 'Retention',
      title: 'D1 and D7 retention by daily cohort',
      body: [
        `A <span class="term">cohort</span> is everyone who signed up on the same day; <b>classic DN retention</b> is the share of the cohort active on <em>exactly</em> day N after signup. ${link('retention-cohorts', 'Retention &amp; Cohorts')} compares this with bracket and unbounded definitions; here you write it. Docly’s 5 January cohort is u1, u2, u3: u1 and u2 came back on 6 January (D1 = 2 of 3, <b>66.7%</b>), only u1 on 12 January (D7 = <b>33.3%</b>).`,
        `The denominator is the <b>whole cohort</b>, from <code>users</code>, not the users who happen to have activity rows that day. Start from users, <code>LEFT JOIN</code> the activity, and use <code>COUNT(DISTINCT CASE WHEN day = date(signup_date, '+7 day') THEN user_id END)</code> for the numerator. Filter the day inside the <code>CASE</code>: a <code>WHERE day = …</code> after the join throws away the users who did not return, and u6’s 0% cohort vanishes.`,
        `Last, <b>maturity</b>: u9 signed up on 27 March, and day 7 for them is 3 April, after the data ends. Their D7 is unknown, not 0%. Keep only cohorts with <code>signup_date &lt;= date('2026-03-31', '-7 day')</code>, which drops the 27 March cohort.`,
      ],
      callout: { kind: 'warn', text: 'An immature cohort is a blank, not a zero. Leave it in and the latest cohorts drag the average down every single day.' },
      aside: [
        { kind: 'gotcha', text: `<code>COUNT(DISTINCT CASE WHEN … THEN user_id END)</code> works because <code>COUNT</code> skips NULLs and a CASE without ELSE returns NULL. Postgres and SQLite also accept <code>COUNT(DISTINCT user_id) FILTER (WHERE …)</code>; BigQuery uses <code>COUNTIF</code> or <code>COUNT(DISTINCT IF(…, user_id, NULL))</code>.` },
        { kind: 'interview', text: `The follow-up is usually “now make it weekly” or “why did D7 drop last week?”. Strong candidates check the denominator (a marketing push brings in low-intent users), the cohort’s age, and whether “active” changed, before blaming the product.` },
      ],
      metrics: { pmQuestion: 'D1 / D7 by cohort', grain: 'cohort day', pmAnswer: '01-05: 66.7 / 33.3%', pmTrap: 'Immature cohort as 0%' },
      beats: [
        { say: 'Five daily signup cohorts, each with its size from the users table.', show: ['#coh-01-05', '#coh-02-02', '#coh-02-16', '#coh-03-02', '#coh-03-27', '#size-01-05', '#size-02-02', '#size-02-16', '#size-03-02', '#size-03-27'], para: 0,
          fx: [{ sweep: ['#coh-01-05', '#coh-02-02', '#coh-02-16', '#coh-03-02', '#coh-03-27'] }] },
        { say: '5 January cohort: u1 and u2 return on day 1, only u1 on day 7. 66.7% and 33.3%.', show: ['#coh-01-05', '#d1-01-05', '#d7-01-05', '#who-01-05', '#dayn-note'], para: 0,
          fx: [{ pulse: '#d1-01-05', tone: 'good' }, { pulse: '#d7-01-05', at: 500 }, { pulse: '#dayn-note', at: 900 }] },
        { say: 'u6 never came back. LEFT JOIN from users keeps the cohort as a 0% row instead of dropping it.', show: ['#coh-02-16', '#d1-02-16', '#d7-02-16', '#left-note'], para: 1,
          fx: [{ tag: ['#d7-02-16', '0, kept'], tone: 'warn' }, { pulse: '#left-note', at: 500 }] },
        { say: 'The 2 March cohort: u7 returns on day 1, and both u7 and u8 on day 7. 50% then 100%.', show: ['#coh-03-02', '#d1-03-02', '#d7-03-02', '#who-03-02'], para: 1,
          fx: [{ pulse: ['#d1-03-02', '#d7-03-02'], tone: 'good' }] },
        { say: 'u9 signed up on 27 March: day 7 is after the data ends. Drop the cohort; it is not 0%.', show: ['#coh-03-27', '#d7-03-27', '#imm-note'], para: 2,
          fx: [{ cross: '#d7-03-27' }, { pulse: '#imm-note', at: 500 }] },
      ],
      scene: { view: 'retention', note: 'Classic D1 and D7 by daily signup cohort; the 27 March cohort is too young for D7.' },
      task: {
        kind: 'sql', title: 'D1 and D7 by daily cohort',
        prompt: `Classic retention by signup day: a user counts for DN if they have an event on exactly <code>signup_date + N days</code>. Only cohorts old enough for D7 (signup on or before <code>2026-03-24</code>). One row per signup day, columns <code>cohort</code>, <code>cohort_size</code>, <code>d1_pct</code>, <code>d7_pct</code> (percent of the cohort, rounded to 1 decimal), ordered by <code>cohort</code>.`,
        setup: USERS + '\n' + EVENTS,
        tables: ['users', 'events'],
        starter: `SELECT u.signup_date AS cohort,
       COUNT(DISTINCT u.user_id) AS cohort_size,
       ROUND(100.0 * COUNT(DISTINCT u.user_id) / COUNT(DISTINCT u.user_id), 1) AS d1_pct,
       NULL AS d7_pct
FROM users u
JOIN events e ON e.user_id = u.user_id
WHERE date(e.event_ts) = date(u.signup_date, '+1 day')
GROUP BY u.signup_date
ORDER BY cohort;`,
        solution: `WITH cohort AS (
  SELECT user_id, signup_date FROM users
  WHERE signup_date <= date('2026-03-31', '-7 day')
),
active AS (
  SELECT DISTINCT user_id, date(event_ts) AS day FROM events
)
SELECT c.signup_date AS cohort,
       COUNT(DISTINCT c.user_id) AS cohort_size,
       ROUND(100.0 * COUNT(DISTINCT CASE WHEN a.day = date(c.signup_date, '+1 day')
                                         THEN c.user_id END)
             / COUNT(DISTINCT c.user_id), 1) AS d1_pct,
       ROUND(100.0 * COUNT(DISTINCT CASE WHEN a.day = date(c.signup_date, '+7 day')
                                         THEN c.user_id END)
             / COUNT(DISTINCT c.user_id), 1) AS d7_pct
FROM cohort c
LEFT JOIN active a ON a.user_id = c.user_id
GROUP BY c.signup_date
ORDER BY cohort;`,
        ordered: true,
        hints: [
          `The starter’s <code>WHERE</code> keeps only users who returned on day 1, so every cohort looks 100% retained and the cohort size shrinks.`,
          `Start from <code>users</code> (only <code>signup_date &lt;= '2026-03-24'</code>), <code>LEFT JOIN</code> the user’s active days, and count the whole cohort as the denominator.`,
          `Numerator: <code>COUNT(DISTINCT CASE WHEN a.day = date(c.signup_date, '+1 day') THEN c.user_id END)</code>, and the same with <code>'+7 day'</code>.`,
        ],
        explain: `01-05: 3, 66.7, 33.3 · 02-02: 2, 50.0, 50.0 · 02-16: 1, 0.0, 0.0 · 03-02: 2, 50.0, 100.0. The 0% cohort survives only with a LEFT JOIN and the condition inside the CASE; the 27 March cohort is left out because its day 7 has not happened.`,
      },
    },

    { // 4 — TECHNIQUE / funnel
      chapter: 'technique', short: 'Funnel',
      title: 'A funnel counts steps in order, inside a window',
      body: [
        `Docly’s activation funnel: <code>view_template</code> → <code>create_doc</code> → <code>share_doc</code>. The naive query counts users who ever fired each event: 5 viewed, <b>6</b> created, 2 shared. A funnel that widens is the giveaway: some of those creators never went through step 1. ${link('funnel-analysis', 'Funnel Analysis')} covers the modelling choices; here is the query.`,
        `A real funnel step counts only if it happens <b>after the previous step</b> and <b>inside a window</b> (here 7 days from the first view). u2 created a doc without ever viewing a template. u3 created at 15:00 and viewed at 15:20, the wrong order. u5 viewed on 2 February and created on 14 February, 12 days later. That leaves u1, u4 and u8 at step 2, and u1 and u8 shared: <b>5 → 3 → 2</b>.`,
        `In SQL, take each user’s first view time, then the first <code>create_doc</code> with <code>event_ts &gt;= view_ts</code> and <code>julianday(event_ts) - julianday(view_ts) &lt;= 7</code>, then a <code>share_doc</code> after that create and within the same 7 days of the view. Each step is a CTE built from the previous one, so a user can only reach step 3 through step 2.`,
      ],
      callout: { kind: 'insight', text: 'If a later funnel step has more users than an earlier one, the query is counting events, not journeys.' },
      aside: [
        { kind: 'practice', text: `Funnel windows are a product decision: 7 days for activation, the same session for checkout. Write the window down with the metric. Snowflake and Trino have <code>MATCH_RECOGNIZE</code> for pattern matching over ordered rows; product analytics tools expose “conversion window” and “strict order” as settings.` },
        { kind: 'interview', text: `Expect “what if a user views twice?” Anchor on the <b>first</b> view (or each view, if you count attempts) and say which. Also expect “where do people drop?”: report step-to-step conversion (3/5 = 60%, 2/3 = 67%), not just the totals.` },
      ],
      metrics: { pmQuestion: 'Activation funnel', grain: 'user journey', pmAnswer: '5 → 3 → 2', pmTrap: 'Steps out of order' },
      beats: [
        { say: 'Five users viewed a template: u1, u3, u4, u5 and u8. That is step 1.', show: ['#fs-0', '#fsl-0'], para: 0,
          fx: [{ pulse: '#fs-0' }] },
        { say: 'Counting “who ever created a doc” gives 6, more than step 1. A funnel cannot widen.', show: ['#naive-note', '#fs-0'], para: 0,
          fx: [{ tag: ['#naive-note', 'widens!'], tone: 'bad' }] },
        { say: 'u2 never viewed. u3 created before viewing. u5 created 12 days later. None reach step 2.', show: ['#out-u2', '#out-u3', '#out-u5'], para: 1,
          fx: [{ cross: '#out-u3' }, { cross: '#out-u5', at: 400 }, { pulse: '#out-u2', tone: 'warn', at: 800 }] },
        { say: 'Step 2 keeps u1, u4 and u8: a create after the view, inside 7 days.', show: ['#fs-0', '#fs-1', '#fsl-1'], para: 2,
          fx: [{ fly: ['#fs-0', '#fs-1'], kind: 'read', label: '3' }, { pulse: '#fs-1', tone: 'good', at: 600 }] },
        { say: 'u4 never shares, so step 3 is u1 and u8: 5 → 3 → 2.', show: ['#fs-1', '#fs-2', '#fsl-2', '#out-u4'], para: 2,
          fx: [{ fly: ['#fs-1', '#fs-2'], kind: 'read', label: '2' }, { pulse: '#out-u4', at: 500 }, { pulse: '#fs-2', tone: 'good', at: 900 }] },
      ],
      scene: { view: 'funnel', note: 'An ordered funnel with a 7-day window: 5 viewed, 3 created after viewing, 2 shared.' },
      task: {
        kind: 'sql', title: 'An ordered, windowed funnel',
        prompt: `Count Docly’s funnel in order. Step 1: users with a <code>view_template</code> (anchor on each user’s <b>first</b> view). Step 2: of those, users with a <code>create_doc</code> at or after that view and at most 7 days after it. Step 3: of those, users with a <code>share_doc</code> at or after their first such create and at most 7 days after the view. Return <b>one row</b> with columns <code>viewed</code>, <code>created</code>, <code>shared</code>.`,
        setup: USERS + '\n' + EVENTS,
        tables: ['events'],
        starter: `SELECT
  COUNT(DISTINCT CASE WHEN event_name = 'view_template' THEN user_id END) AS viewed,
  COUNT(DISTINCT CASE WHEN event_name = 'create_doc'    THEN user_id END) AS created,
  COUNT(DISTINCT CASE WHEN event_name = 'share_doc'     THEN user_id END) AS shared
FROM events;`,
        solution: `WITH viewed AS (
  SELECT user_id, MIN(event_ts) AS view_ts
  FROM events WHERE event_name = 'view_template'
  GROUP BY user_id
),
created AS (
  SELECT v.user_id, v.view_ts, MIN(e.event_ts) AS create_ts
  FROM viewed v
  JOIN events e ON e.user_id = v.user_id
   AND e.event_name = 'create_doc'
   AND e.event_ts >= v.view_ts
   AND julianday(e.event_ts) - julianday(v.view_ts) <= 7
  GROUP BY v.user_id
),
shared AS (
  SELECT DISTINCT c.user_id
  FROM created c
  JOIN events e ON e.user_id = c.user_id
   AND e.event_name = 'share_doc'
   AND e.event_ts >= c.create_ts
   AND julianday(e.event_ts) - julianday(c.view_ts) <= 7
)
SELECT (SELECT COUNT(*) FROM viewed)  AS viewed,
       (SELECT COUNT(*) FROM created) AS created,
       (SELECT COUNT(*) FROM shared)  AS shared;`,
        hints: [
          `The starter counts users who ever did each event, in any order: 5, 6, 2. Step 2 must be built from step 1’s users.`,
          `CTE <code>viewed</code>: <code>MIN(event_ts)</code> per user for <code>view_template</code>. CTE <code>created</code>: join it to <code>create_doc</code> events with <code>e.event_ts &gt;= v.view_ts</code> and <code>julianday(e.event_ts) - julianday(v.view_ts) &lt;= 7</code>.`,
          `CTE <code>shared</code>: join <code>created</code> to <code>share_doc</code> events after <code>create_ts</code> and within 7 days of <code>view_ts</code>. Count each CTE in one final <code>SELECT</code>.`,
        ],
        explain: `5 → 3 → 2. u2 never viewed, u3 created before viewing and u5 created 12 days after, so only u1, u4 and u8 reach step 2; u4 never shares. Timestamps are text in one format, so <code>&gt;=</code> compares them correctly.`,
      },
    },

    { // 5 — TECHNIQUE / growth accounting
      chapter: 'technique', short: 'Growth',
      title: 'Growth accounting: where this month’s actives came from',
      body: [
        `MAU went 3 → 5 → 7, but that hides the churn. <span class="term">Growth accounting</span> labels every user in every month. Active this month: <b>new</b> (first active month), <b>retained</b> (also active last month) or <b>resurrected</b> (active before, but not last month). Active last month but not this one: <b>churned</b>. ${link('retention-cohorts', 'Retention &amp; Cohorts')} explains the model; this is the query.`,
        `Docly in March: u7, u8, u9 are new (3); u1, u4, u5 were active in February too (3 retained); u3 was last seen in January and is back (1 resurrected); u2 and u6 were active in February and not in March (2 churned). Check the identity: 3 + 3 + 1 = 7 = March MAU, and February’s 5 = 3 retained + 2 churned.`,
        `Build one row per user and active month (<code>SELECT DISTINCT user_id, strftime('%Y-%m', event_ts)</code>), each user’s first month, and the previous month with <code>strftime('%Y-%m', month || '-01', '-1 month')</code>. The usual bug: “not active last month” also matches brand-new users, so resurrected must require <code>first_month &lt; month</code>.`,
      ],
      callout: { kind: 'tip', text: 'Growth accounting adds up: actives = new + retained + resurrected, and last month’s actives = retained + churned. Test the identity before trusting the query.' },
      aside: [
        { kind: 'practice', text: `The ratio <b>(new + resurrected) ÷ churned</b> is the “quick ratio” some growth teams track: above 1 the user base grows. In March Docly’s is (3 + 1) ÷ 2 = 2.0.` },
        { kind: 'gotcha', text: `Churned users have no row in the month they churn, so they cannot come from a <code>GROUP BY month</code> over this month’s activity. Look them up from last month’s rows with <code>NOT EXISTS</code> (or a LEFT JOIN that finds no match).` },
      ],
      metrics: { pmQuestion: 'Growth accounting', grain: 'user × month', pmAnswer: 'Mar 3 / 3 / 1 / 2', pmTrap: 'New as resurrected' },
      beats: [
        { say: 'Each user’s state in each month, from their activity.', show: ['#gm-Jan', '#gm-Feb', '#gm-Mar', '#gu-u1', '#gu-u2', '#gu-u3', '#gu-u4', '#gu-u5', '#gu-u6', '#gu-u7', '#gu-u8', '#gu-u9'], para: 0,
          fx: [{ sweep: ['#gu-u1', '#gu-u2', '#gu-u3', '#gu-u4', '#gu-u5', '#gu-u6', '#gu-u7', '#gu-u8', '#gu-u9'] }] },
        { say: 'March: u7, u8 and u9 are new; u1, u4 and u5 are retained from February.', show: ['#g-u7-2', '#g-u8-2', '#g-u9-2', '#g-u1-2', '#g-u4-2', '#g-u5-2', '#gm-Mar'], para: 1,
          fx: [{ pulse: ['#g-u7-2', '#g-u8-2', '#g-u9-2'], tone: 'good' }, { pulse: ['#g-u1-2', '#g-u4-2', '#g-u5-2'], at: 500 }] },
        { say: 'u3 skipped February and is back: resurrected. u2 and u6 go missing: churned.', show: ['#g-u3-0', '#g-u3-1', '#g-u3-2', '#g-u2-2', '#g-u6-2', '#gm-Mar'], para: 1,
          fx: [{ draw: ['#g-u3-0', '#g-u3-2'] }, { pulse: '#g-u3-2', at: 400 }, { pulse: ['#g-u2-2', '#g-u6-2'], tone: 'bad', at: 800 }] },
        { say: 'Totals per month: March is 3 new, 3 retained, 1 resurrected, 2 churned.', show: ['#tbl-growth'], para: 1,
          fx: [{ sweep: ['#gr-01', '#gr-02', '#gr-03'] }, { tag: ['#gr-03', '3 · 3 · 1 · 2'], tone: 'good', at: 900 }] },
        { say: 'The identity holds: 3 + 3 + 1 = 7, March MAU.', show: ['#ident-note', '#ident-mar', '#churn-note', '#tbl-growth'], para: 2,
          fx: [{ pulse: '#ident-note' }, { pulse: '#ident-mar', tone: 'good', at: 500 }, { pulse: '#churn-note', at: 1000 }] },
      ],
      scene: { view: 'growth', note: 'Monthly states for u1–u9 and the growth accounting table: March is 3 new, 3 retained, 1 resurrected, 2 churned.' },
      task: {
        kind: 'sql', title: 'Growth accounting by month',
        prompt: `For each month with activity, count users by state. A user is active in a month if they have any event in it. <code>new</code>: active, and this is their first active month. <code>retained</code>: active this month and the previous month. <code>resurrected</code>: active this month, not the previous month, and not new. <code>churned</code>: active the previous month, not this month. Columns <code>month</code> (<code>'YYYY-MM'</code>), <code>new</code>, <code>retained</code>, <code>resurrected</code>, <code>churned</code>, ordered by <code>month</code>.`,
        setup: USERS + '\n' + EVENTS,
        tables: ['events'],
        starter: `WITH m AS (
  SELECT DISTINCT user_id, strftime('%Y-%m', event_ts) AS month FROM events
)
SELECT cur.month,
       NULL AS new,
       COUNT(prev.user_id) AS retained,
       COUNT(*) - COUNT(prev.user_id) AS resurrected,
       NULL AS churned
FROM m cur
LEFT JOIN m prev
  ON prev.user_id = cur.user_id
 AND prev.month = strftime('%Y-%m', cur.month || '-01', '-1 month')
GROUP BY cur.month
ORDER BY cur.month;`,
        solution: `WITH m AS (
  SELECT DISTINCT user_id, strftime('%Y-%m', event_ts) AS month FROM events
),
f AS (
  SELECT user_id, MIN(month) AS first_month FROM m GROUP BY user_id
),
mm AS (
  SELECT DISTINCT month,
         strftime('%Y-%m', month || '-01', '-1 month') AS prev_month
  FROM m
)
SELECT mm.month,
  (SELECT COUNT(*) FROM m JOIN f USING (user_id)
    WHERE m.month = mm.month AND f.first_month = mm.month) AS new,
  (SELECT COUNT(*) FROM m
    WHERE m.month = mm.month
      AND EXISTS (SELECT 1 FROM m p WHERE p.user_id = m.user_id
                                      AND p.month = mm.prev_month)) AS retained,
  (SELECT COUNT(*) FROM m JOIN f USING (user_id)
    WHERE m.month = mm.month AND f.first_month < mm.month
      AND NOT EXISTS (SELECT 1 FROM m p WHERE p.user_id = m.user_id
                                          AND p.month = mm.prev_month)) AS resurrected,
  (SELECT COUNT(*) FROM m p
    WHERE p.month = mm.prev_month
      AND NOT EXISTS (SELECT 1 FROM m c WHERE c.user_id = p.user_id
                                          AND c.month = mm.month)) AS churned
FROM mm
ORDER BY mm.month;`,
        ordered: true,
        hints: [
          `The starter calls every user without a previous month “resurrected”, including brand-new users, and has no new or churned column.`,
          `Add CTE <code>f</code> with each user’s <code>MIN(month)</code> as <code>first_month</code>. New: <code>first_month = month</code>. Resurrected: <code>first_month &lt; month</code> and no row for the previous month.`,
          `Churned users have no row this month: count rows of the <em>previous</em> month where <code>NOT EXISTS</code> a row for the same user this month.`,
        ],
        explain: `2026-01: 3, 0, 0, 0 · 2026-02: 3, 2, 0, 1 · 2026-03: 3, 3, 1, 2. The starter would report March as 3 retained and 4 resurrected, because new users also have no previous month.`,
      },
    },

    { // 6 — TECHNIQUE / A/B checks
      chapter: 'technique', short: 'A/B checks',
      title: 'Before reading an A/B test, check the assignment log',
      body: [
        `Docly tested a new template gallery from 1 February. Each user should be in exactly one arm, from their first exposure. ${link('experiment-data-model', 'Experiment Data Model')} explains the tables; in practice the <code>assignments</code> log is an event stream, and it has the same problems as any other. u2 is logged twice, both times in <code>treatment</code>: a harmless duplicate. u8 was logged in <code>control</code> on 2 March and in <code>treatment</code> on 4 March: a <b>contaminated</b> user who saw both experiences.`,
        `To find contamination, ask the right question: not “more than one row?” (<code>HAVING COUNT(*) &gt; 1</code> flags u2 as well) but “more than one <em>variant</em>?”: <code>HAVING COUNT(DISTINCT variant) &gt; 1</code>, which flags only u8. Exclude those users from both arms; do not keep them in whichever arm came first.`,
        `Then conversion: one row per clean user, and a user converts only with an order <b>on or after</b> their assignment date. Control: u3, u4, u6, of whom u3 ordered in March: <b>1 / 3</b>. Treatment: u2, u5, u7. u2’s two orders were both in January, before the test started, so only u5 converts: <b>1 / 3</b>. No lift. Count orders from any date and treatment shows 2 / 3, a lift the gallery did not cause.`,
      ],
      callout: { kind: 'warn', text: 'A user in both arms makes the arms less different, and an outcome from before exposure cannot be an effect of the test. Fix both before computing a single rate.' },
      aside: [
        { kind: 'practice', text: `Also run a <b>sample ratio mismatch</b> check: with a 50/50 split, user counts per arm should be close to equal (a chi-square test on the counts). A big mismatch means assignment or logging is broken, and no result from the test can be trusted.` },
        { kind: 'interview', text: `For “the test shows +30%, ship it?”, interviewers want the hygiene list before the stats: one unit per arm, exposure logged before the outcome, outcomes only after exposure, SRM checked, and the metric defined before the test started.` },
      ],
      metrics: { pmQuestion: 'Clean A/B readout', grain: 'user', pmAnswer: '33.3% vs 33.3%', pmTrap: 'User in both arms' },
      beats: [
        { say: 'The assignment log: one row per exposure, nine rows for seven users.', show: ['#tbl-assign'], para: 0,
          fx: [{ sweep: ['#tbl-assign'] }] },
        { say: 'u2 appears twice, both in treatment: a duplicate, still one user in one arm.', show: ['#tbl-assign', '#u2-note'], para: 0,
          fx: [{ pulse: ['#as-u2a', '#as-u2b'] }, { pulse: '#u2-note', at: 500 }] },
        { say: 'u8 is in control on 2 March and treatment on 4 March: contaminated.', show: ['#tbl-assign', '#u8-note', '#distinct-variant'], para: 1,
          fx: [{ tag: ['#as-u8b', 'both arms'], tone: 'bad' }, { pulse: '#distinct-variant', at: 600 }] },
        { say: 'Exclude u8 and count orders only on or after assignment: control 1 of 3, treatment 1 of 3.', show: ['#tbl-conv', '#after-assign'], para: 2,
          fx: [{ cross: '#as-u8a' }, { cross: '#as-u8b', at: 200 }, { pulse: '#after-assign', at: 500 }, { pulse: ['#cv-control', '#cv-treat'], tone: 'good', at: 900 }] },
        { say: 'Count u2’s January orders too and treatment looks like 2 of 3: a lift from before the test began.', show: ['#conv-wrong', '#tbl-conv', '#tbl-assign'], para: 2,
          fx: [{ tag: ['#as-u2a', 'orders in Jan'], tone: 'warn' }, { pulse: '#conv-wrong', tone: 'bad', at: 500 }] },
      ],
      scene: { view: 'abtest', note: 'u2 is a duplicate row in one arm; u8 saw both arms and is excluded. Conversion: 1/3 in both arms once pre-test orders are ignored.' },
      task: [
        {
          kind: 'sql', title: 'Who saw both variants?',
          prompt: `List the users who were assigned to <b>more than one variant</b>. One row per user, column <code>user_id</code>, ordered by <code>user_id</code>.`,
          setup: ASSIGN,
          tables: ['assignments'],
          starter: `SELECT user_id
FROM assignments
GROUP BY user_id
HAVING COUNT(*) > 1
ORDER BY user_id;`,
          solution: `SELECT user_id
FROM assignments
GROUP BY user_id
HAVING COUNT(DISTINCT variant) > 1
ORDER BY user_id;`,
          ordered: true,
          hints: [
            `The starter also returns u2. Look at u2’s rows: are they in different variants?`,
            `Count variants, not rows: <code>HAVING COUNT(DISTINCT variant) &gt; 1</code>.`,
          ],
          explain: `Only u8. u2 has two rows in the same arm, which is a logging duplicate, not contamination; <code>COUNT(*)</code> cannot tell the two apart.`,
        },
        {
          kind: 'sql', title: 'Conversion by variant',
          prompt: `Leave out every user assigned to more than one variant. For the rest (one row per user, assigned on their earliest <code>assigned_at</code>), a user <b>converts</b> if they have an order with <code>order_date &gt;= assigned_at</code>. One row per variant, columns <code>variant</code>, <code>users</code>, <code>converters</code>, <code>conv_pct</code> (rounded to 1 decimal), ordered by <code>variant</code>.`,
          setup: ASSIGN + '\n' + ORDERS,
          tables: ['assignments', 'orders'],
          starter: `SELECT a.variant,
       COUNT(DISTINCT a.user_id) AS users,
       COUNT(DISTINCT o.user_id) AS converters,
       ROUND(100.0 * COUNT(DISTINCT o.user_id) / COUNT(DISTINCT a.user_id), 1) AS conv_pct
FROM assignments a
LEFT JOIN orders o ON o.user_id = a.user_id
GROUP BY a.variant
ORDER BY a.variant;`,
          solution: `WITH clean AS (
  SELECT user_id, MIN(variant) AS variant, MIN(assigned_at) AS assigned_at
  FROM assignments
  GROUP BY user_id
  HAVING COUNT(DISTINCT variant) = 1
),
conv AS (
  SELECT c.variant, c.user_id,
         EXISTS (SELECT 1 FROM orders o
                 WHERE o.user_id = c.user_id
                   AND o.order_date >= c.assigned_at) AS converted
  FROM clean c
)
SELECT variant,
       COUNT(*) AS users,
       SUM(converted) AS converters,
       ROUND(100.0 * SUM(converted) / COUNT(*), 1) AS conv_pct
FROM conv
GROUP BY variant
ORDER BY variant;`,
          ordered: true,
          hints: [
            `The starter keeps u8 in both arms (4 users each) and counts orders from any date.`,
            `First collapse to one row per clean user: <code>GROUP BY user_id HAVING COUNT(DISTINCT variant) = 1</code>, taking <code>MIN(variant)</code> and <code>MIN(assigned_at)</code>.`,
            `Then test each user with <code>EXISTS (SELECT 1 FROM orders o WHERE o.user_id = c.user_id AND o.order_date &gt;= c.assigned_at)</code>: it is 1 or 0, so <code>SUM</code> counts converters.`,
          ],
          explain: `control 3, 1, 33.3 · treatment 3, 1, 33.3: no lift. Drop the date condition and treatment shows 2/3, because u2 bought in January, before being assigned; leave u8 in and u8’s one order counts for both arms. <code>EXISTS</code> also stops a user with two orders counting as two conversions.`,
        },
      ],
    },

    { // 7 — TECHNIQUE / SCD2 as-of
      chapter: 'technique', short: 'As-of join',
      title: 'Revenue by the plan the user had when they paid',
      body: [
        `“Revenue by plan” has two honest answers. By <b>current</b> plan: today u3 is on free and everyone else who paid is on pro, so pro 285, free 18. By plan <b>at purchase</b>: u1’s January order was on basic, as were u3’s March order (u3 downgraded on 15 March) and u5’s February order. That gives basic 39, pro 264. For “which plan earns the money” you almost always want the second.`,
        `<code>dim_user</code> is a <span class="term">type 2 slowly changing dimension</span> (${link('scd-types', 'SCD Types')}): one row per version, with <code>valid_from</code> and <code>valid_to</code>, where <code>valid_to</code> is <b>exclusive</b> (the day the next version starts) and the current row has <code>'9999-12-31'</code>. The as-of join is <code>o.order_date &gt;= d.valid_from AND o.order_date &lt; d.valid_to</code>.`,
        `The off-by-one trap is <code>BETWEEN</code>, which includes both ends. u5 moved from basic to pro on 15 March and ordered that same day: the order matches the basic row (ending 15 March) and the pro row (starting 15 March), so it is counted twice and basic becomes 63. Half-open intervals give every date exactly one version.`,
      ],
      callout: { kind: 'insight', text: 'Half-open intervals [valid_from, valid_to) tile time with no gaps and no overlaps. BETWEEN double-counts every change day.' },
      aside: [
        { kind: 'practice', text: `Warehouses often store the as-of key on the fact instead: the order row carries the dimension’s surrogate key (<code>user_sk</code>) chosen at load time, so reports join on one key and never on date ranges. The range join is how you build or check that key.` },
        { kind: 'gotcha', text: `If the current row has <code>valid_to IS NULL</code> instead of a far-future date, <code>o.order_date &lt; d.valid_to</code> is NULL and the newest orders drop out. Use <code>COALESCE(d.valid_to, '9999-12-31')</code>.` },
      ],
      metrics: { pmQuestion: 'Revenue by plan', grain: 'order', pmAnswer: 'basic 39 · pro 264', pmTrap: 'Current plan / BETWEEN' },
      beats: [
        { say: 'Plan histories for u1, u3 and u5, with each user’s orders as dots.', show: ['#sp-u1-0', '#sp-u1-1', '#sp-u3-0', '#sp-u3-1', '#sp-u5-0', '#sp-u5-1'], para: 1,
          fx: [{ sweep: ['#sp-u1-0', '#sp-u1-1', '#sp-u3-0', '#sp-u3-1', '#sp-u5-0', '#sp-u5-1'] }] },
        { say: 'u1’s 9 in January falls in the basic span; the three March orders fall in pro.', show: ['#sp-u1-0', '#sp-u1-1', '#or-u1-0', '#or-u1-1', '#or-u1-2', '#or-u1-3'], para: 0,
          fx: [{ pulse: '#or-u1-0', tone: 'good' }, { sweep: ['#or-u1-1', '#or-u1-2', '#or-u1-3'], at: 500 }] },
        { say: 'u3 paid 18 on 6 March, while still on basic. Joining today’s plan would file it under free.', show: ['#sp-u3-0', '#sp-u3-1', '#or-u3-0', '#res-current'], para: 0,
          fx: [{ tag: ['#or-u3-0', 'basic'], tone: 'good' }, { cross: '#res-current', at: 600 }] },
        { say: 'Half-open ranges: valid_from ≤ date < valid_to. Each order matches one version.', show: ['#halfopen', '#res-asof'], para: 1,
          fx: [{ pulse: '#halfopen' }, { pulse: '#res-asof', tone: 'good', at: 600 }] },
        { say: 'u5 upgraded and ordered on 15 March. BETWEEN matches both rows and counts the 24 twice.', show: ['#sp-u5-0', '#sp-u5-1', '#or-u5-1', '#res-between'], para: 2,
          fx: [{ tag: ['#or-u5-1', 'two matches'], tone: 'bad' }, { cross: '#res-between', at: 600 }] },
      ],
      scene: { view: 'scd', note: 'Orders joined to the plan valid on their date: basic 39, pro 264. Current plan and BETWEEN both give wrong totals.' },
      task: {
        kind: 'sql', title: 'Revenue by plan at purchase time',
        prompt: `Total order revenue by the plan each user was on <b>on the order date</b>, using <code>dim_user</code> (SCD2; <code>valid_to</code> is exclusive, current rows end <code>'9999-12-31'</code>). One row per plan that has revenue, columns <code>plan</code>, <code>revenue</code>, ordered by <code>plan</code>.`,
        setup: ORDERS + '\n' + DIM,
        tables: ['orders', 'dim_user'],
        starter: `SELECT d.plan, SUM(o.amount) AS revenue
FROM orders o
JOIN dim_user d
  ON d.user_id = o.user_id
 AND o.order_date BETWEEN d.valid_from AND d.valid_to
GROUP BY d.plan
ORDER BY d.plan;`,
        solution: `SELECT d.plan, SUM(o.amount) AS revenue
FROM orders o
JOIN dim_user d
  ON d.user_id = o.user_id
 AND o.order_date >= d.valid_from
 AND o.order_date <  d.valid_to
GROUP BY d.plan
ORDER BY d.plan;`,
        ordered: true,
        hints: [
          `Compare the starter’s total with <code>SELECT SUM(amount) FROM orders</code> (303). Which order is counted twice?`,
          `u5’s order on 2026-03-15 is the last day of the basic row <em>and</em> the first day of the pro row, and <code>BETWEEN</code> includes both ends.`,
          `Use a half-open range: <code>o.order_date &gt;= d.valid_from AND o.order_date &lt; d.valid_to</code>.`,
        ],
        explain: `basic 39, pro 264, which adds up to the 303 in <code>orders</code>. <code>BETWEEN</code> gives basic 63 (u5’s 24 counted in both versions); joining only current rows gives free 18, pro 285.`,
      },
    },

    { // 8 — NUMBERS / ARPU + median
      chapter: 'numbers', short: 'ARPU',
      title: 'ARPU, ARPPU and the median',
      body: [
        `March revenue is 249 from six orders: 9, 18, 24, 30, 48, 120. <span class="term">ARPU</span> (average revenue per user) divides by <b>active users</b>: 249 ÷ 7 MAU = <b>35.57</b>. <span class="term">ARPPU</span> divides by <b>paying</b> users: 249 ÷ 4 payers (u1, u3, u5, u8) = 62.25. Both are fine metrics; the mistake is computing one and labelling it the other.`,
        `The mean order is 249 ÷ 6 = <b>41.5</b>, but four of the six orders are 30 or less: u1’s 120 pulls the mean up. The <b>median</b> is the average of the 3rd and 4th values: (24 + 30) ÷ 2 = <b>27</b>. Revenue is nearly always skewed like this, so report the median beside the mean.`,
        `SQLite has no <code>MEDIAN</code> or <code>PERCENTILE_CONT</code>. Number the rows with <code>ROW_NUMBER() OVER (ORDER BY amount)</code>, count them with <code>COUNT(*) OVER ()</code>, and average the rows whose number is in <code>((n + 1) / 2, (n + 2) / 2)</code> using integer division: one middle row when n is odd, two when n is even.`,
      ],
      callout: { kind: 'tip', text: 'Every “average per user” has a denominator choice: all users, active users, or payers. Name it in the column, as in arpu_active.' },
      aside: [
        { kind: 'practice', text: `Postgres and Snowflake: <code>PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY amount)</code>; BigQuery: <code>PERCENTILE_CONT(amount, 0.5) OVER ()</code> or <code>APPROX_QUANTILES(amount, 2)[OFFSET(1)]</code>. At scale the approximate versions are much cheaper and close enough for dashboards.` },
        { kind: 'interview', text: `“Compute the median without a median function” is a classic. Strong candidates handle even and odd counts, ties (ROW_NUMBER, not RANK) and NULLs, and say they would use <code>PERCENTILE_CONT</code> where the engine has it.` },
      ],
      metrics: { pmQuestion: 'March ARPU & median', grain: 'order', pmAnswer: '35.57 · median 27', pmTrap: 'Mean of skewed data' },
      beats: [
        { say: 'March’s six orders on a number line: 9, 18, 24, 30, 48 and 120. Revenue 249.', show: ['#mar-orders', '#axis', '#ord-9', '#ord-18', '#ord-24', '#ord-30', '#ord-48', '#ord-120'], para: 0,
          fx: [{ sweep: ['#ord-9', '#ord-18', '#ord-24', '#ord-30', '#ord-48', '#ord-120'] }] },
        { say: 'ARPU divides by the 7 active users: 35.57. ARPPU divides by the 4 payers: 62.25.', show: ['#arpu', '#arppu'], para: 0,
          fx: [{ pulse: '#arpu', tone: 'good' }, { pulse: '#arppu', at: 500 }] },
        { say: 'The mean order is 41.5; the 120 order pulls it to the right of most orders.', show: ['#axis', '#mean', '#ord-120', '#whale-note'], para: 1,
          fx: [{ tag: ['#ord-120', 'whale'], tone: 'warn' }, { pulse: '#mean', at: 500 }] },
        { say: 'The median averages the 3rd and 4th values, 24 and 30: 27.', show: ['#axis', '#median', '#ord-24', '#ord-30'], para: 1,
          fx: [{ pulse: ['#ord-24', '#ord-30'] }, { pulse: '#median', tone: 'good', at: 500 }] },
        { say: 'In SQLite: ROW_NUMBER and COUNT(*) OVER (), then average the middle row or rows.', show: ['#median-how'], para: 2,
          fx: [{ pulse: '#median-how' }] },
      ],
      scene: { view: 'arpu', note: 'March orders: mean 41.5, median 27. ARPU 249 / 7 = 35.57; ARPPU 249 / 4 = 62.25.' },
      task: {
        kind: 'sql', title: 'March ARPU, mean and median',
        prompt: `For March 2026: <code>revenue</code> (sum of orders), <code>mau</code> (distinct users with an event), <code>arpu</code> = revenue ÷ MAU (2 decimals), <code>mean_order</code> (2 decimals) and <code>median_order</code> (the median order amount). Return <b>one row</b> with these five columns.`,
        setup: EVENTS + '\n' + ORDERS,
        tables: ['events', 'orders'],
        starter: `SELECT SUM(o.amount) AS revenue,
       COUNT(DISTINCT o.user_id) AS mau,
       ROUND(SUM(o.amount) / COUNT(DISTINCT o.user_id), 2) AS arpu,
       ROUND(AVG(o.amount), 2) AS mean_order,
       ROUND(AVG(o.amount), 2) AS median_order
FROM orders o
WHERE o.order_date >= '2026-03-01' AND o.order_date < '2026-04-01';`,
        solution: `WITH mar AS (
  SELECT amount FROM orders
  WHERE order_date >= '2026-03-01' AND order_date < '2026-04-01'
),
mau AS (
  SELECT COUNT(DISTINCT user_id) AS n FROM events
  WHERE event_ts >= '2026-03-01' AND event_ts < '2026-04-01'
),
ranked AS (
  SELECT amount,
         ROW_NUMBER() OVER (ORDER BY amount) AS rn,
         COUNT(*) OVER () AS n
  FROM mar
)
SELECT (SELECT SUM(amount) FROM mar) AS revenue,
       (SELECT n FROM mau) AS mau,
       ROUND((SELECT SUM(amount) FROM mar) / (SELECT n FROM mau), 2) AS arpu,
       ROUND((SELECT AVG(amount) FROM mar), 2) AS mean_order,
       (SELECT AVG(amount) FROM ranked
         WHERE rn IN ((n + 1) / 2, (n + 2) / 2)) AS median_order;`,
        hints: [
          `The starter’s <code>mau</code> counts buyers (4), not active users, and its “median” is the mean. MAU comes from <code>events</code>.`,
          `Put March orders in a CTE, and compute MAU in another CTE from <code>events</code> with <code>event_ts &gt;= '2026-03-01' AND event_ts &lt; '2026-04-01'</code>.`,
          `Median: <code>ROW_NUMBER() OVER (ORDER BY amount) AS rn, COUNT(*) OVER () AS n</code>, then <code>AVG(amount) WHERE rn IN ((n + 1) / 2, (n + 2) / 2)</code>.`,
        ],
        explain: `249, 7, 35.57, 41.5, 27. With 6 orders, <code>(n + 1) / 2</code> and <code>(n + 2) / 2</code> are 3 and 4 in integer division, the two middle rows; with 7 they would both be 4.`,
      },
    },

    { // 9 — TRADEOFF / summary without fan-out
      chapter: 'tradeoff', short: 'Fan-out',
      title: 'One summary table, without join fan-out',
      body: [
        `The last query of most metric rounds is a summary: per signup month, how many users, how many bought, how much revenue, revenue per user, and the share active in March. It needs three tables: <code>users</code>, <code>orders</code> and <code>events</code>. Joining all three at row level is the classic fan-out: each of a user’s orders is repeated once per matching event. u8 has one 48 order and three March events, so March-cohort revenue comes out as 144.`,
        `The fix is to <b>aggregate each one-to-many table to the join key first</b>: a CTE with one row per buyer (<code>SUM(amount)</code> per user) and a CTE with one row per user active in March. Now every join is one-to-one, and <code>LEFT JOIN</code> keeps users with no orders or no March activity.`,
        `Docly: January cohort 3 users, 3 buyers, revenue 219, 73.0 per user, 66.7% active in March. February 3, 1, 36, 12.0, 66.7%. March 3, 1, 48, 16.0, 100%. The January cohort is small but earns most of the money, mainly u1.`,
      ],
      callout: { kind: 'warn', text: 'COUNT(DISTINCT) can hide fan-out in the counts while SUM quietly multiplies. If a query joins two one-to-many tables to the same key, pre-aggregate.' },
      aside: [
        { kind: 'interview', text: `A good habit to say out loud: “What is the grain of each side of this join?” If both sides are “many” for the same key, the result has a row per pair. Interviewers plant exactly this trap in the last question.` },
        { kind: 'practice', text: `In dbt-style models this is why marts are built from per-user intermediate tables (<code>user_revenue</code>, <code>user_activity</code>) rather than joining raw facts: the grain is fixed once and every join downstream is safe.` },
      ],
      metrics: { pmQuestion: 'Signup-month summary', grain: 'signup month', pmAnswer: 'Jan 219 · 73.0/user', pmTrap: 'Join fan-out' },
      beats: [
        { say: 'Three sources: users, orders and events. Orders and events are both many per user.', show: ['#src-users', '#src-rev', '#src-act'], para: 0,
          fx: [{ sweep: ['#src-users', '#src-rev', '#src-act'] }] },
        { say: 'Joined raw, u8’s single 48 order meets three March events: 144.', show: ['#fanout'], para: 0,
          fx: [{ tag: ['#fanout', '× 3'], tone: 'bad' }] },
        { say: 'Collapse orders to one row per buyer and events to one row per active user first.', show: ['#src-rev', '#src-act', '#agg-first'], para: 1,
          fx: [{ pulse: ['#src-rev', '#src-act'] }, { pulse: '#agg-first', tone: 'good', at: 500 }] },
        { say: 'Now every join is one-to-one, and LEFT JOIN keeps users without orders.', show: ['#src-users', '#src-rev', '#src-act', '#join-box'], para: 1,
          fx: [{ fly: ['#src-rev', '#join-box'], kind: 'read' }, { fly: ['#src-act', '#join-box'], kind: 'read', at: 300 }, { pulse: '#join-box', tone: 'good', at: 900 }] },
        { say: 'One row per signup month: January earns 219 of the 303.', show: ['#tbl-summary'], para: 2,
          fx: [{ sweep: ['#sm-01', '#sm-02', '#sm-03'] }, { tag: ['#sm-03', '48, not 144'], tone: 'good', at: 900 }] },
      ],
      scene: { view: 'summary', note: 'Orders and events pre-aggregated to one row per user, then joined: no fan-out. March-cohort revenue 48, not 144.' },
      task: {
        kind: 'sql', title: 'Signup-month summary',
        prompt: `One row per signup month, columns <code>signup_month</code> (<code>'YYYY-MM'</code>), <code>users</code>, <code>buyers</code> (users with at least one order), <code>revenue</code> (all their orders; 0 if none), <code>rev_per_user</code> = revenue ÷ users (2 decimals) and <code>march_active_pct</code> = percent of the month’s users with an event on or after <code>2026-03-01</code> (1 decimal). Ordered by <code>signup_month</code>.`,
        setup: USERS + '\n' + EVENTS + '\n' + ORDERS,
        tables: ['users', 'orders', 'events'],
        starter: `SELECT strftime('%Y-%m', u.signup_date) AS signup_month,
       COUNT(DISTINCT u.user_id) AS users,
       COUNT(DISTINCT o.user_id) AS buyers,
       COALESCE(SUM(o.amount), 0) AS revenue,
       ROUND(COALESCE(SUM(o.amount), 0) / COUNT(DISTINCT u.user_id), 2) AS rev_per_user,
       ROUND(100.0 * COUNT(DISTINCT e.user_id) / COUNT(DISTINCT u.user_id), 1) AS march_active_pct
FROM users u
LEFT JOIN orders o ON o.user_id = u.user_id
LEFT JOIN events e ON e.user_id = u.user_id AND e.event_ts >= '2026-03-01'
GROUP BY signup_month
ORDER BY signup_month;`,
        solution: `WITH rev AS (
  SELECT user_id, SUM(amount) AS revenue FROM orders GROUP BY user_id
),
act AS (
  SELECT DISTINCT user_id FROM events WHERE event_ts >= '2026-03-01'
)
SELECT strftime('%Y-%m', u.signup_date) AS signup_month,
       COUNT(*) AS users,
       COUNT(rev.user_id) AS buyers,
       COALESCE(SUM(rev.revenue), 0) AS revenue,
       ROUND(COALESCE(SUM(rev.revenue), 0) / COUNT(*), 2) AS rev_per_user,
       ROUND(100.0 * COUNT(act.user_id) / COUNT(*), 1) AS march_active_pct
FROM users u
LEFT JOIN rev ON rev.user_id = u.user_id
LEFT JOIN act ON act.user_id = u.user_id
GROUP BY signup_month
ORDER BY signup_month;`,
        ordered: true,
        hints: [
          `Run the starter: the counts look right because of <code>COUNT(DISTINCT)</code>, but March revenue is 144. u8 has one order and three March events.`,
          `Make <code>rev</code>: one row per user with <code>SUM(amount)</code>, and <code>act</code>: <code>SELECT DISTINCT user_id</code> of users with a March event.`,
          `<code>LEFT JOIN</code> both to <code>users</code>; now <code>COUNT(rev.user_id)</code> is buyers and <code>COUNT(act.user_id)</code> is March actives, because each user has at most one row in each.`,
        ],
        explain: `2026-01: 3, 3, 219, 73.0, 66.7 · 2026-02: 3, 1, 36, 12.0, 66.7 · 2026-03: 3, 1, 48, 16.0, 100.0. Each CTE has one row per user, so the joins cannot multiply anything.`,
      },
    },

    { // 10 — RECAP
      chapter: 'recap', short: 'Recap',
      title: 'Ten traps, ten fixes',
      body: [
        `Every query in this lab had a version that runs, returns plausible numbers and is wrong. The habits that catch them: say the <b>grain</b> of every table and join; say the <b>denominator</b> of every rate; ask what happens on the <b>boundaries</b> (Mondays, change days, the last week of data); and generate the rows that should exist (days, cohorts) instead of trusting the rows that do.`,
        `When the number matters, test the query on a dataset you can check by hand, the way you did here: 9 users, 27 events and 10 orders were enough to expose every trap. The theory behind each pattern lives in ${link('retention-cohorts', 'Retention &amp; Cohorts')}, ${link('funnel-analysis', 'Funnel Analysis')}, ${link('active-users-cumulative', 'Active Users')}, ${link('experiment-data-model', 'Experiment Data Model')} and ${link('scd-types', 'SCD Types')}.`,
      ],
      callout: { kind: 'insight', text: 'Grain, denominator, boundaries, missing rows. Ask those four questions of any metric query before you trust its number.' },
      aside: [
        { kind: 'interview', text: `In a live SQL round, narrate the traps before you write: “I’ll dedupe on event_id, count distinct users, LEFT JOIN from a calendar so zero days show, and only include cohorts that have had seven days.” Naming the trap earns as much credit as the code.` },
      ],
      metrics: { pmQuestion: 'All of the above', grain: 'per query', pmAnswer: '12 queries', pmTrap: '10 traps' },
      beats: [
        { say: 'Counting traps: duplicate deliveries, missing zero days, and events counted as users.', show: ['#trap-0', '#fix-0', '#trap-1', '#fix-1', '#trap-2', '#fix-2'], para: 0,
          fx: [{ sweep: ['#trap-0', '#trap-1', '#trap-2'] }, { sweep: ['#fix-0', '#fix-1', '#fix-2'], at: 700 }] },
        { say: 'Denominator traps: young cohorts as 0%, new users as resurrected, ARPU over payers.', show: ['#trap-3', '#fix-3', '#trap-5', '#fix-5', '#trap-8', '#fix-8'], para: 0,
          fx: [{ sweep: ['#trap-3', '#trap-5', '#trap-8'] }, { sweep: ['#fix-3', '#fix-5', '#fix-8'], at: 700 }] },
        { say: 'Boundary traps: steps out of order, both-arm users, and the change-day order in an SCD2 join.', show: ['#trap-4', '#fix-4', '#trap-6', '#fix-6', '#trap-7', '#fix-7'], para: 0,
          fx: [{ sweep: ['#trap-4', '#trap-6', '#trap-7'] }, { sweep: ['#fix-4', '#fix-6', '#fix-7'], at: 700 }] },
        { say: 'And the grain trap: two one-to-many joins multiply. Aggregate before joining.', show: ['#trap-9', '#fix-9'], para: 1,
          fx: [{ cross: '#trap-9' }, { pulse: '#fix-9', tone: 'good', at: 500 }] },
      ],
      scene: { view: 'recap', note: 'Ten metric-SQL traps from this lab, each with its fix.' },
      task: {
        kind: 'sort', title: 'Match the symptom to the fix',
        prompt: `Each line is a symptom you might see in a metric query’s result. Pick the fix that cures it.`,
        buckets: ['COUNT(DISTINCT …)', 'Spine + LEFT JOIN', 'Pre-aggregate', 'Half-open range', 'Filter the population'],
        items: [
          { text: 'A user with two events on one day counts as 2 DAU', bucket: 0, why: 'DAU counts users, not events: <code>COUNT(DISTINCT user_id)</code>.' },
          { text: 'The DAU chart skips the Saturday nobody visited', bucket: 1, why: 'A day with no events has no rows. Generate the days and LEFT JOIN the events onto them.' },
          { text: 'The 0% retention cohort is missing from the table', bucket: 1, why: 'Start from users (the cohort) and LEFT JOIN activity; a WHERE on the activity side drops cohorts with no returns.' },
          { text: 'Cohort revenue triples after adding March activity to the query', bucket: 2, why: 'Orders and events both fan out from users. Aggregate each to one row per user before joining.' },
          { text: 'An order on a plan-change day counts under both plans', bucket: 3, why: '<code>BETWEEN</code> includes both ends. Use <code>valid_from &lt;= d AND d &lt; valid_to</code>.' },
          { text: 'Yesterday’s signup cohort shows 0% D7 retention', bucket: 4, why: 'The cohort has not had a day 7 yet. Keep only cohorts at least 7 days old.' },
          { text: 'Both arms of the test include the same user', bucket: 4, why: 'Remove users with <code>COUNT(DISTINCT variant) &gt; 1</code> from the experiment population.' },
          { text: 'A variant’s user count includes a duplicate assignment row', bucket: 0, why: 'Count <code>DISTINCT user_id</code> per variant (or collapse to one row per user first).' },
        ],
        explain: `Counting fixes (DISTINCT), missing rows (spine), grain (pre-aggregate), boundaries (half-open) and population (filter): most metric bugs are one of these five.`,
      },
    },
  ],
};
