/* content/sql-window-patterns.js — "SQL Patterns on the Model", as DATA.
   The window-function patterns product-company interviews ask on top of a
   schema: latest-row-per-key and dedupe, top-N with ties, running totals and
   moving averages (ROWS vs RANGE frames), LAG/LEAD, gaps-and-islands streaks,
   and the self-join a window replaces. One small dataset runs through every
   step: user u7's daily minutes, Mar 1–7, with no row for Mar 4.
   Drawn by db/sql-window-patterns-scene.js. */

import { fmt } from '../db/learn-cards.js';

export const sqlWindowPatternsLesson = {
  id: 'sql-window-patterns',
  title: 'SQL Patterns on the Model',
  group: 'Product Analytics Modeling',
  summary: 'The SQL an interviewer asks you to write on top of your schema is mostly window functions: ROW_NUMBER for the latest row per key and for dedupe, RANK and DENSE_RANK for top-N with ties, SUM and AVG over a frame for running totals and moving averages, LAG and LEAD for day-over-day change, and day minus ROW_NUMBER for streaks. Each keeps every row and reads the rows around it, which a self-join can only do by multiplying rows.',
  minutes: 14,
  level: 'intermediate',
  metrics: ['rows', 'outRows', 'partitions', 'winFrame'],
  legend: [],
  goals: [
    { text: 'A window keeps every row; GROUP BY collapses them', step: 0 },
    { text: 'Latest row per key and dedupe with ROW_NUMBER … = 1 (QUALIFY)', step: 1 },
    { text: 'Top-N per group: ROW_NUMBER vs RANK vs DENSE_RANK on ties', step: 2 },
    { text: 'Running totals and moving averages: ROWS vs RANGE frames', step: 3 },
    { text: 'LAG / LEAD for day-over-day change, and the missing-day trap', step: 4 },
    { text: 'Gaps and islands: login streaks via day − ROW_NUMBER', step: 5 },
    { text: 'Why a window beats an inequality self-join', step: 6 },
    { text: 'The default frame with ORDER BY is RANGE, not ROWS', step: 7 },
    { text: 'Six patterns, one mechanism', step: 8 },
  ],

  check: {
    q: `You compute a 3-day moving average with <code>AVG(minutes) OVER (PARTITION BY user_id ORDER BY day ROWS BETWEEN 2 PRECEDING AND CURRENT ROW)</code>. User u7 has rows for Mar 1, 2, 3, 5, 6 and 7, but none for Mar 4. Which days does the value on Mar 5 average?`,
    answer: 1,
    options: [
      { text: 'Mar 3, Mar 4 and Mar 5, counting the missing Mar 4 as 0', why: 'A window never invents rows. Mar 4 has no row, so there is nothing to count as 0; you would need a date spine to make it exist.' },
      { text: 'Mar 2, Mar 3 and Mar 5', why: 'Right. A ROWS frame counts physical rows: the current row and the two rows before it, whatever their dates. With Mar 4 missing, the frame reaches back to Mar 2.' },
      { text: 'Mar 3 and Mar 5 only', why: 'That is what a RANGE frame of 2 days before the current day would give. A ROWS frame counts rows, not calendar days.' },
      { text: 'It returns NULL because the frame has a gap', why: 'Frames do not check for gaps in the ORDER BY values. AVG over the three rows in the frame returns a number.' },
    ],
  },

  steps: [
    { // 0 — SETUP / anatomy of a window
      chapter: 'setup', short: 'Windows',
      title: 'A window keeps every row',
      body: [
        `Most SQL an interviewer asks on top of a product schema runs on one table shape: one row per user per day, here <code>daily_usage(user_id, day, minutes)</code>. User <b>u7</b> has six days in March (Mar 4 is missing), <b>u9</b> has three. The questions are "latest", "top N", "running", "compared with yesterday" and "in a row", and they all need a row to see its neighbours.`,
        `<code>GROUP BY user_id</code> answers "total per user" by collapsing each group to <b>one</b> row: 9 rows in, 2 out. A <span class="term">window function</span> computes over the same group but hands <b>every</b> input row back, with the result beside it: <code>SUM(minutes) OVER (PARTITION BY user_id)</code> returns all 9 rows, each carrying its user's total, 195 or 140.`,
        `The <code>OVER (…)</code> clause has three parts, and every pattern in this lesson is a choice of them: <code>PARTITION BY</code> (which rows form the group), <code>ORDER BY</code> (their order inside it) and a <span class="term">frame</span> (which rows around the current one the function reads).`,
      ],
      callout: { kind: 'insight', text: 'GROUP BY: one row per group. A window: one row per input row, with a value computed from its group. PARTITION BY, ORDER BY and the frame decide which rows that value sees.' },
      aside: [
        { kind: 'practice', text: `Windows are evaluated after <code>WHERE</code>, <code>GROUP BY</code> and <code>HAVING</code>, and before the final <code>ORDER BY</code>. So you can window over aggregates (<code>RANK() OVER (ORDER BY SUM(minutes) DESC)</code> in a grouped query), but you cannot filter on a window in <code>WHERE</code>: use <code>QUALIFY</code> or a subquery.` },
        { kind: 'interview', text: `Interviewers at product companies usually give you the schema and a question like "each user's share of their team's minutes". A strong answer reaches for <code>minutes / SUM(minutes) OVER (PARTITION BY team_id)</code> instead of joining the table to a grouped copy of itself, and says out loud that the window keeps the row grain.` },
      ],
      metrics: { rows: 9, outRows: 9, partitions: 2, winFrame: 'whole partition' },
      beats: [
        { say: 'daily_usage holds one row per user per day: six days for u7, three for u9.', show: ['daily_usage'], para: 0,
          fx: [{ sweep: ['#u7-d1', '#u7-d2', '#u7-d3', '#u7-d5', '#u7-d6', '#u7-d7'] }, { sweep: ['#u9-d1', '#u9-d2', '#u9-d4'], at: 1200 }] },
        { say: 'GROUP BY user_id collapses each user to a single row: 9 rows in, 2 rows out.', show: ['daily_usage', 'GROUP BY user_id', 'GROUP BY: 2 rows out'], para: 1,
          fx: [{ fly: ['#u7-d3', '#g-u7'], kind: 'compact', label: '6 rows', stay: false }, { fly: ['#u9-d2', '#g-u9'], kind: 'compact', label: '3 rows', stay: false, at: 500 }, { pulse: 'GROUP BY: 2 rows out', at: 1200 }] },
        { say: 'SUM … OVER (PARTITION BY user_id) computes the same totals but keeps all nine rows.', show: ['daily_usage', 'window query', 'window: all 9 rows kept'], para: 1,
          fx: [{ pulse: 'window query.partition by user_id' }, { sweep: ['#u7-d1', '#u7-d2', '#u7-d3', '#u7-d5', '#u7-d6', '#u7-d7'], at: 400 }, { tag: ['#u7-d7', '195 on every row'], tone: 'good', at: 1300 }] },
        { say: 'Each partition is computed on its own: u9’s rows all carry 140.', show: ['daily_usage', 'window query'], para: 1,
          fx: [{ sweep: ['#u9-d1', '#u9-d2', '#u9-d4'] }, { tag: ['#u9-d4', 'u9 → 140'], tone: 'info', at: 900 }] },
        { say: 'Every pattern ahead is a choice of PARTITION BY, ORDER BY and the frame.', show: ['window query'], para: 2,
          fx: [{ pulse: 'window query.sum(minutes) over (' }, { pulse: 'window query.partition by user_id', at: 500 }] },
      ],
      scene: { view: 'anatomy', note: 'The window returns all 9 rows with the user total beside each; GROUP BY returns 2.' },
    },

    { // 1 — PROBLEM / latest row per key, dedupe
      chapter: 'problem', short: 'Latest row',
      title: 'Latest row per key, and dedupe, with ROW_NUMBER',
      body: [
        `"What plan is each user on now?" The model keeps history: <code>plan_history</code> has one row per change, so u7 has three rows (free, pro, team) and u9 has two changes, one of which a retried load wrote <b>twice</b>. <code>MAX(updated_at)</code> finds the latest date but not the rest of that row; you would have to join back, and the duplicate would still come through twice.`,
        `Number the rows inside each key, newest first, and keep number one: <code>ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY updated_at DESC)</code>. u7's <em>team</em> row gets 1, and of u9's two identical rows exactly one gets 1. <code>ROW_NUMBER</code> never repeats a number within a partition, so "= 1" yields exactly one row per user. The same query is how you <b>dedupe</b>: partition by the key that should be unique (an <code>event_id</code>) and keep rn = 1.`,
        `BigQuery, Snowflake, Databricks and DuckDB filter a window directly with <code>QUALIFY</code>. Postgres has no QUALIFY: wrap the query and filter <code>WHERE rn = 1</code> outside, or use its shortcut <code>SELECT DISTINCT ON (user_id) … ORDER BY user_id, updated_at DESC</code>.`,
      ],
      callout: { kind: 'tip', text: 'Latest row per key and dedupe are the same query: ROW_NUMBER over the key, ordered by what should win, keep rn = 1. Add a tie-breaker so the winner is deterministic.' },
      aside: [
        { kind: 'gotcha', text: `If two rows tie on the <code>ORDER BY</code> (u9's duplicate has the same <code>updated_at</code>), which one gets 1 is arbitrary and can change between runs. Harmless for exact duplicates, a real bug when the tied rows differ. Always add a tie-breaker column, such as <code>_loaded_at DESC</code> or an ingestion sequence number.` },
        { kind: 'interview', text: `"Deduplicate the events table" is a top-five warehouse interview question. A strong answer asks what makes a row a duplicate (same <code>event_id</code>, or same payload?), writes <code>QUALIFY ROW_NUMBER() OVER (PARTITION BY event_id ORDER BY ingested_at) = 1</code>, and explains why <code>SELECT DISTINCT</code> fails when the retried copy differs in a load timestamp.` },
      ],
      changes: ['+ rn = ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY updated_at DESC)', '- rows with rn > 1 (older versions, the duplicate)'],
      metrics: { rows: 6, outRows: 2, partitions: 2, winFrame: 'none (numbering)' },
      beats: [
        { say: 'plan_history keeps every change: three rows for u7, and u9’s pro row was loaded twice.', show: ['plan_history'], para: 0,
          fx: [{ sweep: ['#u7-team', '#u7-pro', '#u7-free'] }, { tag: ['#u9-dup', 'duplicate'], tone: 'bad', at: 1000 }] },
        { say: 'Partition by user, newest first: ROW_NUMBER numbers each user’s rows 1, 2, 3.', show: ['plan_history', 'latest plan'], para: 1,
          fx: [{ pulse: 'latest plan.partition by user_id' }, { sweep: ['#u7-team', '#u7-pro', '#u7-free'], at: 400 }, { sweep: ['#u9-pro', '#u9-dup', '#u9-free'], at: 1300 }] },
        { say: 'Keep rn = 1. The older versions and the duplicate drop out.', show: ['plan_history', 'latest plan'], para: 1,
          fx: [{ pulse: 'latest plan.) = 1' }, { ghost: ['#u7-pro', '#u7-free', '#u9-dup', '#u9-free'], at: 300 }, { tag: ['#u9-dup', 'rn 2 · dropped'], tone: 'warn', at: 700 }] },
        { say: 'Exactly one row per user survives: u7 on team, u9 on pro.', show: ['plan_history', 'current_plan', 'rn = 1 → one row per user'], para: 1,
          fx: [{ fly: ['#u7-team', '#cur-u7'], kind: 'write', label: 'rn 1' }, { fly: ['#u9-pro', '#cur-u9'], kind: 'write', label: 'rn 1', at: 400 }, { pulse: 'rn = 1 → one row per user', at: 1100 }] },
        { say: 'QUALIFY filters the window in BigQuery and Snowflake; Postgres uses a subquery or DISTINCT ON.', show: ['latest plan', 'Postgres: DISTINCT ON'], para: 2,
          fx: [{ pulse: 'latest plan.qualify row_number() over (' }, { pulse: 'Postgres: DISTINCT ON', at: 500 }] },
      ],
      scene: { view: 'latest', note: 'ROW_NUMBER per user, newest first; keeping rn = 1 leaves one current row per user and drops the duplicate.' },
    },

    { // 2 — TECHNIQUE / top-N with ties
      chapter: 'technique', short: 'Top-N',
      title: 'Top-N per group: three numberings, one tie',
      body: [
        `"Top 2 users by minutes in each country." Partition by country, order by minutes descending, number, filter. In the US this week u7 has 195 minutes, <b>u9 and u3 both have 140</b>, u5 has 90. The three ranking functions agree until that tie, and then "top 2" means three different things.`,
        `<code>ROW_NUMBER</code> gives 1, 2, 3, 4: always distinct, so the tie is broken arbitrarily and top 2 returns u7 plus <em>one</em> of u9 or u3. <code>RANK</code> gives 1, 2, 2, 4: tied rows share a rank and the next rank skips, so top 2 returns three users. <code>DENSE_RANK</code> gives 1, 2, 2, 3: no gap, so top 3 returns all four.`,
        `The choice is a product decision, not a syntax one: "exactly N rows for a leaderboard widget" is ROW_NUMBER plus a deterministic tie-breaker; "everyone who reached the top N scores" is RANK; "the top N distinct values" is DENSE_RANK. Ask which one the stakeholder means.`,
      ],
      callout: { kind: 'insight', text: 'ROW_NUMBER: always N rows, ties broken arbitrarily. RANK: ties share a rank, then a gap. DENSE_RANK: ties share a rank, no gap. They differ only when values tie.' },
      aside: [
        { kind: 'interview', text: `"Second-highest salary per department" is the classic. The strong answer asks what should happen on ties, then uses <code>DENSE_RANK() … = 2</code> for "the second-highest value" (it returns every employee earning it), and notes that <code>ROW_NUMBER</code> would silently pick one of several people with the top salary as "second".` },
        { kind: 'practice', text: `For a deterministic ROW_NUMBER, extend the ORDER BY until it is unique: <code>ORDER BY minutes DESC, user_id</code>. Then reruns of a top-N report return the same rows, which matters when the result is cached, diffed or shown to users.` },
      ],
      changes: ['+ ROW_NUMBER, RANK, DENSE_RANK over (PARTITION BY country ORDER BY minutes DESC)'],
      metrics: { rows: 4, outRows: 3, partitions: 1, winFrame: 'none (ranking)' },
      beats: [
        { say: 'This week in the US: u7 has 195 minutes, u9 and u3 tie at 140, u5 has 90.', show: ['weekly_minutes · US', 'u9 = u3 = 140 minutes'], para: 0,
          fx: [{ sweep: ['#r-u7', '#r-u9', '#r-u3', '#r-u5'] }, { pulse: 'u9 = u3 = 140 minutes', at: 1100 }] },
        { say: 'ROW_NUMBER never repeats: the tie is broken arbitrarily, and top 2 keeps only one of u9 and u3.', show: ['weekly_minutes · US', 'top 2 · ROW_NUMBER → 2 rows'], para: 1,
          fx: [{ tag: ['#r-u3', 'rn 3 · or 2?'], tone: 'warn' }, { cross: '#r-u3', at: 700 }, { pulse: 'top 2 · ROW_NUMBER → 2 rows', at: 1000 }] },
        { say: 'RANK gives both tied users rank 2 and skips to 4: top 2 now returns three users.', show: ['weekly_minutes · US', 'top 2 · RANK → 3 rows, tie kept', 'top 2 per country'], para: 1,
          fx: [{ pulse: ['#r-u9', '#r-u3'] }, { tag: ['#r-u5', 'rank 4 · gap'], tone: 'info', at: 500 }, { pulse: 'top 2 · RANK → 3 rows, tie kept', at: 1000 }] },
        { say: 'DENSE_RANK leaves no gap: u5 is 3, so top 3 returns all four users.', show: ['weekly_minutes · US', 'top 3 · DENSE_RANK → 4 rows'], para: 1,
          fx: [{ tag: ['#r-u5', 'dense 3'], tone: 'good' }, { pulse: 'top 3 · DENSE_RANK → 4 rows', at: 600 }] },
        { say: 'Which one is right depends on what “top N” means to the product: ask.', show: ['top 2 · ROW_NUMBER → 2 rows', 'top 2 · RANK → 3 rows, tie kept', 'top 3 · DENSE_RANK → 4 rows'], para: 2,
          fx: [{ sweep: ['top 2 · ROW_NUMBER → 2 rows', 'top 2 · RANK → 3 rows, tie kept', 'top 3 · DENSE_RANK → 4 rows'] }] },
      ],
      scene: { view: 'rank', note: 'One tie at 140 minutes: ROW_NUMBER breaks it arbitrarily, RANK shares it and skips, DENSE_RANK shares it without a gap.' },
    },

    { // 3 — TECHNIQUE / frames: running totals and moving averages
      chapter: 'technique', short: 'Frames',
      title: 'Running totals and moving averages: the frame',
      body: [
        `Add <code>ORDER BY</code> and a <span class="term">frame</span>, and the window reads only the rows around the current one. A running total is <code>SUM(minutes) OVER (PARTITION BY user_id ORDER BY day ROWS UNBOUNDED PRECEDING)</code>: every row from the start of the partition to this one. u7's runs 30, 75, 95, 145, 185, 195.`,
        `A 3-row moving average narrows the frame: <code>ROWS BETWEEN 2 PRECEDING AND CURRENT ROW</code>. Watch it slide: on Mar 1 it holds one row (30.0), on Mar 2 two (37.5), from Mar 3 on, three.`,
        `<code>ROWS</code> counts <b>rows</b>; <code>RANGE</code> counts <b>values</b> of the ORDER BY. Mar 4 has no row, so on Mar 5 "the last 3 rows" are Mar 2, 3 and 5 (38.3), while "the last 3 days" are Mar 3 to 5, two rows (35.0). Postgres writes that as <code>RANGE BETWEEN INTERVAL '2 days' PRECEDING AND CURRENT ROW</code>; BigQuery needs a numeric ORDER BY, so order by <code>UNIX_DATE(day)</code> and use <code>RANGE BETWEEN 2 PRECEDING AND CURRENT ROW</code>.`,
      ],
      callout: { kind: 'warn', text: 'A "7-day average" written with ROWS is a 7-row average. If days can be missing, use a RANGE frame on the date, or join a date spine first so every day has a row.' },
      aside: [
        { kind: 'practice', text: `Densifying is often the cleaner fix: <code>SELECT d.day, u.user_id, COALESCE(x.minutes, 0) AS minutes FROM dim_date d CROSS JOIN users u LEFT JOIN daily_usage x USING (day, user_id)</code>. Then a ROWS frame really is N days, and the zero-activity days count toward the average, which is usually what the product means.` },
        { kind: 'interview', text: `"7-day rolling active minutes per user" probes exactly this. Interviewers listen for the question "is a day with no activity a zero or a missing row?" and for the frame clause written explicitly. Leaving it to the default is a red flag (see the misconception step).` },
      ],
      changes: ['+ running = SUM … ROWS UNBOUNDED PRECEDING', '+ avg_3_rows = AVG … ROWS BETWEEN 2 PRECEDING AND CURRENT ROW', '+ avg_3_days = AVG … RANGE 2 days PRECEDING'],
      metrics: { rows: 6, outRows: 6, partitions: 1, winFrame: '3 rows' },
      beats: [
        { say: 'A running total reads every row from the start of u7’s partition to the current one.', show: ['daily_usage · u7', 'frames'], para: 0,
          fx: [{ pulse: 'frames.rows unbounded preceding)' }, { sweep: ['#d1', '#d2', '#d3', '#d5', '#d6', '#d7'], at: 300 }, { tag: ['#d7', 'running 195'], tone: 'good', at: 1500 }] },
        { say: 'The moving-average frame is three rows: the current row and the two before it. It slides down one row at a time.', show: ['daily_usage · u7', '#frame', '#frame-out', 'the frame slides one row at a time'], para: 1,
          fx: [{ pulse: 'frames.rows between 2 preceding' }, { pulse: 'the frame slides one row at a time', at: 500 }] },
        { say: 'At the top it is short: Mar 1 averages one row, Mar 2 averages two.', show: ['daily_usage · u7', '#frame'], para: 1,
          fx: [{ tag: ['#d1', '1 row · 30.0'], tone: 'info' }, { tag: ['#d2', '2 rows · 37.5'], tone: 'info', at: 600 }] },
        { say: 'Mar 4 has no row. On Mar 5 the last 3 rows reach back to Mar 2: 38.3.', show: ['daily_usage · u7', 'ROWS: the last 3 rows'], para: 2,
          fx: [{ sweep: ['#d2', '#d3', '#d5'] }, { tag: ['#d5', 'rows: Mar 2, 3, 5'], tone: 'warn', at: 900 }, { pulse: 'ROWS: the last 3 rows', at: 1100 }] },
        { say: 'A RANGE frame of 2 days covers Mar 3 to 5 only, two rows: 35.0.', show: ['daily_usage · u7', 'RANGE: the last 3 calendar days'], para: 2,
          fx: [{ sweep: ['#d3', '#d5'] }, { tag: ['#d5', 'days: Mar 3–5'], tone: 'good', at: 700 }, { pulse: 'RANGE: the last 3 calendar days', at: 900 }] },
      ],
      scene: { view: 'frame', note: 'The ROWS frame slides down u7’s rows; with Mar 4 missing, ROWS and RANGE disagree on Mar 5 and Mar 6.' },
    },

    { // 4 — TECHNIQUE / LAG and LEAD
      chapter: 'technique', short: 'LAG / LEAD',
      title: 'LAG and LEAD: compare with the previous row',
      body: [
        `Day-over-day change needs yesterday's value on today's row. <code>LAG(minutes) OVER (PARTITION BY user_id ORDER BY day)</code> reads one row back; <code>LEAD</code> reads one row forward. u7's change is NULL on Mar 1 (no row before it), then +15, −25 … <code>LAG(minutes, 1, 0)</code> would supply 0 instead of NULL, and <code>LAG(x, 7)</code> reads seven rows back.`,
        `The trap is the same as with frames: LAG reads the previous <b>row</b>, not the previous <b>day</b>. On Mar 5 the previous row is Mar 3, so "+30" compares two days apart. Carry <code>day - LAG(day)</code> beside the change (here <code>days_since</code> = 2) and either filter to 1, or join a date spine first so the previous row is always yesterday.`,
        `LEAD answers forward-looking product questions from the same row: <code>LEAD(day) OVER (PARTITION BY user_id ORDER BY day)</code> is the user's next visit, so <code>LEAD(day) - day</code> is days until return, and a NULL means they have not come back yet.`,
      ],
      callout: { kind: 'tip', text: 'LAG and LEAD read N rows back or forward inside the partition. When the question says "previous day", check day − LAG(day) = 1 or densify the dates first.' },
      aside: [
        { kind: 'practice', text: `Name the window once when several functions share it: <code>… OVER w … OVER w … WINDOW w AS (PARTITION BY user_id ORDER BY day)</code>. Postgres and BigQuery support the <code>WINDOW</code> clause; it keeps long analytic queries readable and guarantees the functions agree on order.` },
        { kind: 'interview', text: `"Find users whose usage dropped by more than half from one day to the next" is a common follow-up. A strong answer uses <code>LAG</code>, filters in an outer query or QUALIFY (a window cannot go in WHERE), and asks whether a missing day should count as a drop to zero.` },
      ],
      changes: ['+ prev = LAG(minutes)', '+ change = minutes − LAG(minutes)', '+ days_since = day − LAG(day)'],
      metrics: { rows: 6, outRows: 6, partitions: 1, winFrame: 'offset 1 row' },
      beats: [
        { say: 'LAG puts the previous row’s minutes on each row. Mar 1 has no previous row, so it gets NULL.', show: ['daily_usage · u7', 'day over day'], para: 0,
          fx: [{ pulse: 'day over day.minutes - lag(minutes) over w' }, { tag: ['#d1', 'NULL'], tone: 'info', at: 400 }, { fly: ['#d1', '#d2'], kind: 'read', label: '30', side: 'left', at: 800 }] },
        { say: 'Each row subtracts it: Mar 2 is +15, Mar 3 is −25.', show: ['daily_usage · u7'], para: 0,
          fx: [{ fly: ['#d2', '#d3'], kind: 'read', label: '45', side: 'left' }, { tag: ['#d3', '−25'], tone: 'info', at: 900 }] },
        { say: 'On Mar 5 the previous row is Mar 3: the “daily” change of +30 spans two days.', show: ['daily_usage · u7', 'LAG = previous row, not previous day'], para: 1,
          fx: [{ fly: ['#d3', '#d5'], kind: 'bad', label: '20', side: 'left' }, { tag: ['#d5', 'days_since = 2'], tone: 'bad', at: 900 }, { pulse: 'LAG = previous row, not previous day', at: 1100 }] },
        { say: 'Check day − LAG(day) = 1, or join a date spine so every day has a row.', show: ['day over day', 'densify with a date spine first'], para: 1,
          fx: [{ pulse: 'day over day.day - lag(day) over w as days_since' }, { pulse: 'densify with a date spine first', tone: 'good', at: 500 }] },
        { say: 'LEAD looks forward: the next visit, and how many days until the user returns.', show: ['daily_usage · u7', 'LEAD(day) = the next visit'], para: 2,
          fx: [{ fly: ['#d5', '#d3'], kind: 'read', label: 'next: Mar 5', side: 'right' }, { pulse: 'LEAD(day) = the next visit', at: 900 }] },
      ],
      scene: { view: 'lag', note: 'LAG reads one row back. Mar 5’s previous row is Mar 3, so its change spans two days.' },
    },

    { // 5 — TECHNIQUE / gaps and islands
      chapter: 'technique', short: 'Streaks',
      title: 'Gaps and islands: login streaks',
      body: [
        `"Longest streak of consecutive login days per user" is the classic <span class="term">gaps-and-islands</span> problem. u7 logged in Mar 1, 2, 3, then 5, 6, 7: two <em>islands</em> of three days with a <em>gap</em> at Mar 4.`,
        `The trick: number each user's days with <code>ROW_NUMBER</code> and subtract that number, in days, from the date. Inside a run of consecutive days both rise by 1 per row, so <code>day − rn</code> stays <b>constant</b>: Mar 1 − 1, Mar 2 − 2 and Mar 3 − 3 are all Feb 28. A gap shifts it: Mar 5 − 4 is Mar 1, and so are Mar 6 − 5 and Mar 7 − 6. The constant is a label for the island.`,
        `Then it is a plain aggregate: <code>GROUP BY user_id, grp</code> with <code>MIN(day)</code>, <code>MAX(day)</code> and <code>COUNT(*)</code> gives one row per streak; take the MAX of the count for the longest. Deduplicate to one row per user per day first: two logins on Mar 2 would number Mar 2 twice and split the island.`,
      ],
      callout: { kind: 'insight', text: 'Consecutive values minus their row number is a constant. Group by that constant and every island becomes one row.' },
      aside: [
        { kind: 'practice', text: `Dialects differ only in the date arithmetic. Postgres: <code>day - (ROW_NUMBER() OVER (…))::int</code>. BigQuery: <code>DATE_SUB(day, INTERVAL ROW_NUMBER() OVER (…) DAY)</code>. Snowflake: <code>DATEADD('day', -ROW_NUMBER() OVER (…), day)</code>. For integer sequences (ticket numbers, versions) it is just <code>n - ROW_NUMBER()</code>.` },
        { kind: 'interview', text: `Streaks are a favourite at consumer-product companies (Duolingo-style "current streak"). Interviewers want the day − ROW_NUMBER idea stated before the SQL, the dedupe-per-day step, and the edge case "is today's streak still alive if they have not logged in yet today?".` },
      ],
      changes: ['+ rn = ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY day)', '+ grp = day − rn', '+ streaks: GROUP BY user_id, grp'],
      metrics: { rows: 6, outRows: 2, partitions: 1, winFrame: 'none (numbering)' },
      beats: [
        { say: 'u7 logged in Mar 1–3, then Mar 5–7: two islands with a gap at Mar 4.', show: ['logins · u7'], para: 0,
          fx: [{ sweep: ['#d1', '#d2', '#d3'] }, { sweep: ['#d5', '#d6', '#d7'], at: 1000 }] },
        { say: 'ROW_NUMBER counts the days 1 to 6, with no gap.', show: ['logins · u7', 'streaks query'], para: 1,
          fx: [{ pulse: 'streaks query.partition by user_id order by day))::int as grp' }, { sweep: ['#d1', '#d2', '#d3', '#d5', '#d6', '#d7'], at: 300 }] },
        { say: 'Inside the first island day and rn rise together, so day − rn is Feb 28 on all three rows.', show: ['logins · u7'], para: 1,
          fx: [{ tag: ['#d1', 'Mar 1 − 1'], tone: 'info' }, { tag: ['#d3', 'Mar 3 − 3'], tone: 'info', at: 500 }, { pulse: ['#d1', '#d2', '#d3'], tone: 'good', at: 1000 }] },
        { say: 'The gap shifts the constant: Mar 5 − 4 is Mar 1, and it stays Mar 1 to the end.', show: ['logins · u7'], para: 1,
          fx: [{ tag: ['#d5', 'Mar 5 − 4'], tone: 'warn' }, { pulse: ['#d5', '#d6', '#d7'], at: 600 }] },
        { say: 'GROUP BY user_id, grp turns each island into one row: two streaks of 3 days.', show: ['logins · u7', 'streaks', 'longest streak: 3 days'], para: 2,
          fx: [{ fly: ['#d2', '#isl-1'], kind: 'compact', label: 'grp Feb 28' }, { fly: ['#d6', '#isl-2'], kind: 'compact', label: 'grp Mar 1', at: 500 }, { pulse: 'longest streak: 3 days', at: 1200 }] },
      ],
      scene: { view: 'islands', note: 'day − ROW_NUMBER is constant inside a run of consecutive days, so it labels each island.' },
    },

    { // 6 — TRADEOFF / self-join vs window, with numbers
      chapter: 'tradeoff', short: 'Self-join',
      title: 'Window or self-join?',
      body: [
        `Before window functions, a running total was a <span class="term">self-join</span>: join each day to every earlier day of the same user, then sum. <code>JOIN daily_usage b ON b.user_id = a.user_id AND b.day &lt;= a.day</code> pairs Mar 7 with all six days, Mar 6 with five … u7's 6 rows become a <b>triangle of 21 pairs</b>, n(n+1)/2, before the GROUP BY shrinks them back to 6.`,
        `A window sorts each partition once and walks it in order, carrying the running sum: n rows in, n rows out. For a user with a year of daily rows that is 365 rows instead of 66,795 pairs, and the gap grows with the square of the partition size.`,
        `Self-joins still have their place. An <b>equality</b> self-join (<code>b.day = a.day - 1</code>) is cheap and reads "previous calendar day" exactly, where LAG reads the previous row. And windows have their own cost: every row of a partition goes to one worker for the sort, so one giant partition (a bot account, a NULL key) can become the straggler that holds up the whole query.`,
      ],
      callout: { kind: 'tip', text: 'Use a window for anything that looks backward or forward along an order. Keep self-joins for equality matches, and watch for one skewed partition in either.' },
      aside: [
        { kind: 'gotcha', text: `Partitioning by a column with a huge NULL or default bucket (<code>user_id IS NULL</code> for logged-out events) puts all of those rows in a single partition. Filter them out or give them a synthetic key before the window, or one task does most of the work.` },
        { kind: 'interview', text: `If you write a correlated subquery or inequality self-join for a running total, expect "what is the complexity?" A strong answer names it, quadratic per partition, rewrites it as <code>SUM … OVER (… ROWS UNBOUNDED PRECEDING)</code>, and mentions the sort and skew cost of the window.` },
      ],
      calc: {
        title: 'Rows a running total touches: self-join vs window',
        intro: `The inequality self-join builds n(n+1)/2 pairs per user before grouping. The window reads each of the n rows once after one sort.`,
        inputs: [
          { id: 'days', label: 'Rows per user (days of history)', min: 7, max: 3650, step: 1, value: 365, log: true },
          { id: 'users', label: 'Users', min: 1000, max: 10000000, step: 1000, value: 100000, log: true, fmt: v => fmt.big(v) },
        ],
        outputs: [
          { label: 'Self-join pairs', value: v => v.users * v.days * (v.days + 1) / 2, fmt: n => fmt.big(n), tone: v => v.days > 60 ? 'bad' : 'warn' },
          { label: 'Window rows', value: v => v.users * v.days, fmt: n => fmt.big(n), tone: () => 'good' },
          { label: 'Self-join / window', value: v => (v.days + 1) / 2, fmt: n => `${fmt.dec(n, n < 10 ? 1 : 0)}×` },
        ],
        bars: {
          title: 'Rows processed', log: true, fmt: n => fmt.big(n),
          items: v => [
            { label: 'Inequality self-join', value: v.users * v.days * (v.days + 1) / 2, tone: 'bad' },
            { label: 'Window (one pass)', value: v.users * v.days, tone: 'good' },
          ],
        },
        note: v => `With <b>${fmt.int(v.days)}</b> rows per user and <b>${fmt.big(v.users)}</b> users, the self-join materialises <b>${fmt.big(v.users * v.days * (v.days + 1) / 2)}</b> pairs to produce <b>${fmt.big(v.users * v.days)}</b> output rows: <b>${fmt.dec((v.days + 1) / 2, 0)}×</b> the work, growing with the square of the history.`,
      },
      metrics: { rows: 6, outRows: 6, partitions: 1, winFrame: 'unbounded preceding' },
      beats: [
        { say: 'The self-join pairs each day with every earlier day of the same user.', show: ['self-join pairs', 'running total, the old way'], para: 0,
          fx: [{ pulse: 'running total, the old way.on b.user_id = a.user_id and b.day <= a.day' }, { pulse: 'self-join pairs', at: 500 }] },
        { say: 'Six rows become a triangle of 21 pairs before GROUP BY shrinks them back to six.', show: ['self-join pairs', '6 rows → 21 pairs', 'self-join: n(n+1)/2 rows'], para: 0,
          fx: [{ tag: ['self-join pairs', '21 pairs'], tone: 'bad' }, { pulse: '6 rows → 21 pairs', tone: 'bad', at: 500 }, { pulse: 'self-join: n(n+1)/2 rows', at: 900 }] },
        { say: 'The window sorts once and walks the rows in order, carrying the sum: six rows in, six out.', show: ['window: one pass', '#pass', 'window: n rows, one sort'], para: 1,
          fx: [{ sweep: ['#d1', '#d2', '#d3', '#d5', '#d6', '#d7'] }, { tag: ['#d7', '195'], tone: 'good', at: 1400 }, { pulse: 'window: n rows, one sort', at: 1600 }] },
        { say: 'An equality self-join on day − 1 stays cheap; the cost of a window is the sort, and one skewed partition.', show: ['window: one pass', 'running total, the old way'], para: 2,
          fx: [{ tag: ['window: one pass', 'sort per partition'], tone: 'warn' }] },
      ],
      scene: { view: 'selfjoin', note: 'An inequality self-join builds a triangle of n(n+1)/2 pairs; the window walks n rows once.' },
    },

    { // 7 — MYTH / the default frame
      chapter: 'myth', short: 'Misconception',
      title: '“ORDER BY in OVER just sorts the rows”',
      myth: {
        wrong: 'SUM(minutes) OVER (ORDER BY day) is a row-by-row running total; the ORDER BY only sorts.',
        right: 'Adding ORDER BY without a frame gives the default frame RANGE BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW. Rows that tie on the ORDER BY are peers and get the same, combined total.',
        why: 'RANGE frames are defined by ORDER BY values, so every row with the same value is inside the frame of every other. Without ORDER BY, the frame is the whole partition. This is the SQL-standard default, and it is what Postgres, BigQuery and Spark SQL do.',
      },
      body: [
        `At session grain, u7 has two sessions on Mar 2 (25 and 20 minutes, the 45 of the daily table). <code>SUM(minutes) OVER (ORDER BY day)</code> looks like a running total, but both Mar 2 rows show <b>75</b>: with ORDER BY and no frame clause the default is <code>RANGE BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW</code>, and the two Mar 2 rows are <em>peers</em> that share one frame.`,
        `Usually nobody notices, because the dates in the test data are unique. Then the model moves to session or event grain and "running sessions" jumps by two at once. The fix is two-part: write <code>ROWS UNBOUNDED PRECEDING</code> explicitly, and make the ORDER BY unique (<code>ORDER BY day, session_id</code>) so the row order, and so the result, is deterministic: 30, 55, 75, 95.`,
      ],
      callout: { kind: 'warn', text: 'With ORDER BY and no frame, the default is RANGE: ties share one value. Always write the frame, and make the ORDER BY unique.' },
      aside: [
        { kind: 'gotcha', text: `<code>LAST_VALUE(x) OVER (ORDER BY day)</code> hits the same default and returns the current row's value, not the partition's last. Use <code>ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING</code>, or <code>FIRST_VALUE</code> with the order reversed.` },
        { kind: 'interview', text: `Interviewers who know SQL well ask "what is the default frame?" A crisp answer: no ORDER BY, the whole partition; ORDER BY without a frame, RANGE from the start to the current row's peers. Then show the tie example.` },
      ],
      metrics: { rows: 4, outRows: 4, partitions: 1, winFrame: 'RANGE (default)' },
      beats: [
        { say: 'At session grain u7 has two sessions on Mar 2: 25 and 20 minutes.', show: ['sessions · u7'], para: 0,
          fx: [{ sweep: ['#s1', '#s2', '#s3', '#s4'] }, { tag: ['#s3', 'same day'], tone: 'info', at: 1100 }] },
        { say: 'SUM … OVER (ORDER BY day) gives both Mar 2 rows 75: the default RANGE frame treats them as peers.', show: ['sessions · u7', 'what the default means', 'peers (same day) share one total'], para: 0,
          fx: [{ pulse: 'what the default means.-- = range between unbounded' }, { pulse: ['#s2', '#s3'], tone: 'bad', at: 500 }, { tag: ['#s2', '75, not 55'], tone: 'bad', at: 900 }] },
        { say: 'Write ROWS UNBOUNDED PRECEDING and make the ORDER BY unique.', show: ['what the default means', 'ROWS + unique ORDER BY = true running total'], para: 1,
          fx: [{ pulse: 'what the default means.session_id rows unbounded preceding)' }, { pulse: 'ROWS + unique ORDER BY = true running total', tone: 'good', at: 600 }] },
        { say: 'Now the total climbs one row at a time: 30, 55, 75, 95.', show: ['sessions · u7'], para: 1,
          fx: [{ sweep: ['#s1', '#s2', '#s3', '#s4'] }, { tag: ['#s2', 'ROWS → 55'], tone: 'good', at: 1000 }] },
      ],
      scene: { view: 'myth', note: 'With ORDER BY day and no frame, the two Mar 2 sessions are peers and both show 75.' },
    },

    { // 8 — RECAP
      chapter: 'recap', short: 'Recap',
      title: 'Six patterns, one mechanism',
      body: [
        `Every pattern is a choice of PARTITION BY, ORDER BY and frame. <b>Latest per key</b> and <b>dedupe</b>: ROW_NUMBER = 1 with a tie-breaker. <b>Top-N</b>: ROW_NUMBER, RANK or DENSE_RANK, chosen by what the product means on ties. <b>Running totals</b> and <b>moving averages</b>: SUM or AVG with an explicit ROWS or RANGE frame. <b>Day-over-day</b>: LAG and LEAD, checking the previous row really is yesterday. <b>Streaks</b>: day − ROW_NUMBER, grouped.`,
        `The modelling lesson underneath: these queries are only as right as the grain. Know whether a missing day is a zero or a gap, whether rows can tie on the ORDER BY, and whether the key you partition by is really unique. That is what interviewers are testing when they hand you a schema and a question.`,
      ],
      callout: { kind: 'insight', text: 'Partition, order, frame. Then write the frame explicitly, make the order unique, and know what a missing row means.' },
      aside: [
        { kind: 'interview', text: `A good habit in a live SQL round: state the grain of the input ("one row per user per day, days may be missing"), name the pattern ("latest per key, so ROW_NUMBER"), write it, then test it on a three-row example with a tie and a gap, out loud.` },
        { kind: 'tryit', text: `Rewrite the moving average from the frames step so it is a true 3-day average with missing days counted as 0: generate the days with a date spine, LEFT JOIN, COALESCE to 0, then use ROWS. For u7 on Mar 5 you should get (20 + 0 + 50) / 3 ≈ 23.3.` },
      ],
      metrics: { rows: 9, outRows: 9, partitions: 2, winFrame: 'explicit' },
      beats: [
        { say: 'Latest per key and dedupe: ROW_NUMBER = 1, with a tie-breaker.', show: ['pattern cheat sheet'], para: 0,
          fx: [{ pulse: '#p-latest' }] },
        { say: 'Top-N: the ranking function decides what happens on ties.', show: ['pattern cheat sheet'], para: 0,
          fx: [{ pulse: '#p-top' }] },
        { say: 'Running totals and moving averages: an explicit frame, and rows are not days.', show: ['pattern cheat sheet'], para: 0,
          fx: [{ sweep: ['#p-run', '#p-avg'] }] },
        { say: 'LAG / LEAD read neighbouring rows; streaks group on day − ROW_NUMBER.', show: ['pattern cheat sheet'], para: 0,
          fx: [{ sweep: ['#p-lag', '#p-isl'] }] },
        { say: 'Underneath: the grain. A window keeps rows; filter it with QUALIFY or a subquery.', show: ['windows keep rows · GROUP BY collapses them', 'filter a window with QUALIFY or a subquery'], para: 1,
          fx: [{ pulse: 'windows keep rows · GROUP BY collapses them' }, { pulse: 'filter a window with QUALIFY or a subquery', at: 500 }] },
      ],
      scene: { view: 'recap', note: 'Six window patterns and the trap to watch for in each.' },
    },
  ],
};
