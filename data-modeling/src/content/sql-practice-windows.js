/* content/sql-practice-windows.js — "SQL Practice: Window Functions", as DATA.
   Hands-on practice for the patterns taught in sql-window-patterns: every step
   carries a task card (mostly `sql`, run in the browser on SQLite via sql.js
   and compared with the reference answer). One small dataset runs through
   every task: users u1–u5, 23 app events (two duplicate pairs, a late-loaded
   event, a gap of exactly 30 minutes, a session across midnight) and 13
   payments (total 405, Mar 1–10, two payments on four days, none on Mar 7,
   tied amounts for u1 and u2, nothing from u5).
   Drawn by db/sql-practice-windows-scene.js. */

const SETUP = `CREATE TABLE users (user_id TEXT PRIMARY KEY, country TEXT, signup_date TEXT);
INSERT INTO users VALUES ('u1','US','2026-02-20'),('u2','US','2026-02-25'),('u3','DE','2026-02-27'),('u4','DE','2026-03-01'),('u5','US','2026-03-03');
CREATE TABLE events (event_id INTEGER PRIMARY KEY, user_id TEXT, event_ts TEXT, event_type TEXT);
INSERT INTO events VALUES
(1,'u1','2026-03-01 09:00:00','open'),(2,'u1','2026-03-01 09:10:00','view'),(3,'u1','2026-03-01 11:00:00','open'),
(4,'u1','2026-03-02 08:00:00','open'),(5,'u1','2026-03-03 20:00:00','open'),(6,'u1','2026-03-05 07:30:00','open'),
(7,'u1','2026-03-06 07:45:00','open'),
(8,'u2','2026-03-01 10:00:00','open'),(9,'u2','2026-03-01 10:00:00','open'),(10,'u2','2026-03-01 10:30:00','view'),
(11,'u2','2026-03-01 10:45:00','purchase'),(12,'u2','2026-03-02 22:00:00','open'),(13,'u2','2026-03-04 09:00:00','open'),
(14,'u3','2026-03-02 12:00:00','open'),(15,'u3','2026-03-04 18:00:00','view'),(16,'u3','2026-03-04 18:00:00','view'),
(17,'u3','2026-03-03 12:30:00','open'),
(18,'u4','2026-03-01 15:00:00','open'),(19,'u4','2026-03-01 15:20:00','view'),(20,'u4','2026-03-05 15:00:00','open'),
(21,'u4','2026-03-06 23:50:00','open'),(22,'u4','2026-03-07 00:10:00','view'),
(23,'u5','2026-03-03 14:00:00','open');
CREATE TABLE payments (payment_id INTEGER PRIMARY KEY, user_id TEXT, paid_at TEXT, amount INTEGER);
INSERT INTO payments VALUES
(1,'u1','2026-03-01',20),(2,'u2','2026-03-01',50),(3,'u1','2026-03-02',20),(4,'u3','2026-03-02',35),
(5,'u2','2026-03-03',50),(6,'u4','2026-03-03',15),(7,'u1','2026-03-04',40),(8,'u3','2026-03-05',60),
(9,'u2','2026-03-06',25),(10,'u4','2026-03-08',30),(11,'u1','2026-03-08',10),(12,'u3','2026-03-09',45),
(13,'u2','2026-03-10',5);`;

export const sqlPracticeWindowsLesson = {
  id: 'sql-practice-windows',
  title: 'SQL Practice: Window Functions',
  group: 'Interactive Labs',
  summary: 'Write the window-function queries product-company interviews ask, and run them against a small app dataset in the browser: share of total, latest row per user, top-N with ties, running totals, a 7-day moving average on a date spine, days since the last visit, sessionization, login streaks, first and last values, and two mixed interview questions. Every task hides one trap: a tie, a duplicate, a missing day, a peer row or a frame that stops too early.',
  minutes: 40,
  level: 'intermediate',
  metrics: ['pwPattern', 'outRows', 'pwTrap', 'pwTasks'],
  legend: [],
  goals: [
    { text: 'Share of total with SUM() OVER (), without integer division', step: 0 },
    { text: 'Latest row per user with ROW_NUMBER and a tie-breaker', step: 1 },
    { text: 'Top-N with ties: DENSE_RANK vs RANK vs ROW_NUMBER', step: 2 },
    { text: 'Running totals: ROWS vs the default RANGE frame', step: 3 },
    { text: 'A 7-day moving average on a date spine', step: 4 },
    { text: 'LAG over distinct days; sessionization with a gap flag', step: 5 },
    { text: 'Gaps and islands: one row per login streak', step: 7 },
    { text: 'FIRST_VALUE / LAST_VALUE and the default frame', step: 8 },
    { text: 'Stack the patterns in two interview questions', step: 9 },
  ],

  check: {
    q: `A teammate computes "days since the previous visit" with <code>julianday(date(event_ts)) - julianday(LAG(date(event_ts)) OVER (PARTITION BY user_id ORDER BY event_ts))</code> straight on <code>events</code>. u1 has three events on Mar 1 and one on Mar 2. What does the result look like for u1’s first two days?`,
    answer: 2,
    options: [
      { text: 'Two rows, NULL for Mar 1 and 1 for Mar 2, because LAG skips rows from the same day', why: 'LAG has no notion of days: it reads the previous row in the partition, whatever its date. Rows on the same day are not skipped.' },
      { text: 'Four rows, all NULL, because the previous row has a different timestamp', why: 'LAG returns the previous row’s value whatever it is; only the first row of each partition gets NULL.' },
      { text: 'Four rows: NULL, 0, 0 for the Mar 1 events, then 1 for Mar 2', why: 'Right. The query runs at event grain, so every extra event on Mar 1 becomes a row with a gap of 0 days. Reduce to one row per user per day (SELECT DISTINCT) before the LAG.' },
      { text: 'Four rows: NULL for Mar 1 and then 3 for Mar 2, counting the three Mar 1 events', why: 'The subtraction compares dates, not event counts. The Mar 2 row reads only the row just before it, the 11:00 event on Mar 1, so it shows 1.' },
    ],
  },

  steps: [
    { // 0 — SETUP / dataset + share of total
      chapter: 'setup', short: 'Warm-up',
      title: 'The dataset, and a share of the total',
      body: [
        `This lab is the hands-on half of <a href="#/sql-window-patterns">SQL Patterns on the Model</a>: that lesson explains PARTITION BY, ORDER BY and frames; here you write the queries. Every task runs in your browser on <b>SQLite</b> and checks your result against the reference answer (column names don't matter, values do). It is the <b>SQLite dialect</b>: dates are TEXT like <code>'2026-03-01'</code>, you subtract them with <code>julianday(a) - julianday(b)</code>, step them with <code>date(d, '+1 day')</code>, and there is no <code>QUALIFY</code>, so filter a window in an outer query.`,
        `Three tables, small enough to read: <code>users</code> (u1–u5, US or DE), <code>events</code> (23 app events, 1–7 March) and <code>payments</code> (13 payments, 1–10 March, <b>405</b> in total). The data has traps on purpose: duplicate events, an event loaded late, two payments on the same day, a day with no payments, tied amounts, a user who never paid.`,
        `Warm-up: each payment's share of all revenue. <code>SUM(amount) OVER ()</code> with an empty window puts 405 on every row, so the division needs no join and no subquery. The trap is SQLite's <b>integer division</b>: <code>amount</code> is an INTEGER, so <code>100 * 20 / 405</code> is 4, not 4.9. Multiply by <code>100.0</code> first.`,
      ],
      callout: { kind: 'tip', text: 'Peek at a table by clicking its name above the editor, run with Ctrl/⌘ + Enter, and use Hint before Show answer. The check compares values, not column names.' },
      aside: [
        { kind: 'gotcha', text: `Integer division truncates in SQLite, Postgres and SQL Server (<code>7 / 2 = 3</code>), but not in MySQL, BigQuery or Snowflake, where <code>/</code> returns a decimal. Writing <code>100.0 * x / y</code> is safe everywhere, which is why interviewers like to see it.` },
        { kind: 'practice', text: `SQLite has had window functions since 3.25 (2018) and <code>GROUPS</code> frames since 3.28. The engine in this page is 3.54: <code>ROWS</code>, <code>RANGE</code> and <code>GROUPS</code> frames, named <code>WINDOW w AS (…)</code> clauses and <code>FILTER (WHERE …)</code> on window aggregates all work.` },
      ],
      metrics: { pwPattern: 'SUM() OVER ()', outRows: 13, pwTrap: 'integer division', pwTasks: 1 },
      beats: [
        { say: 'payments has 13 rows, Mar 1 to Mar 10, adding up to 405.', show: ['payments'], para: 1,
          fx: [{ sweep: ['#p1', '#p2', '#p3', '#p4', '#p5', '#p6', '#p7', '#p8', '#p9', '#p10', '#p11', '#p12', '#p13'], each: 120 }] },
        { say: 'An empty OVER () makes the whole result one window, so every row can see the total.', show: ['payments', 'share of total', 'OVER () = one window'], para: 2,
          fx: [{ pulse: 'share of total./ sum(amount) over (), 1) as pct_of_total' }, { pulse: 'OVER () = one window', at: 600 }] },
        { say: 'SUM(amount) OVER () is 405 on all 13 rows; nothing collapses.', show: ['payments', 'SUM(amount) OVER () = 405'], para: 2,
          fx: [{ pulse: 'SUM(amount) OVER () = 405' }, { tag: ['#p8', '60 / 405'], tone: 'info', at: 500 }] },
        { say: 'With integers, 100 * 20 / 405 truncates to 4.', show: ['100 * 20 / 405', 'payments'], para: 2,
          fx: [{ pulse: '100 * 20 / 405' }, { tag: ['#p1', '4?'], tone: 'bad', at: 400 }] },
        { say: 'Multiply by 100.0 first: 20 / 405 is 4.9 % and the largest payment, 60, is 14.8 %.', show: ['payments', '100.0 * 20 / 405'], para: 2,
          fx: [{ pulse: '100.0 * 20 / 405' }, { tag: ['#p1', '4.9 ✓'], tone: 'good', at: 400 }, { pulse: '#p8', at: 900 }] },
      ],
      scene: { view: 'share', note: 'SUM(amount) OVER () puts 405 on every payment; multiplying by 100.0 avoids integer division.' },
      task: {
        kind: 'sql', title: 'Each payment’s share of revenue',
        prompt: `One row per payment, columns <code>payment_id</code>, <code>amount</code>, <code>pct_of_total</code> = the payment’s share of all revenue in percent, rounded to 1 decimal (payment 1: 4.9). Any row order.`,
        setup: SETUP, tables: ['payments'],
        starter: `SELECT payment_id, amount,
  100 * amount / SUM(amount) OVER () AS pct_of_total
FROM payments;`,
        solution: `SELECT payment_id, amount,
  ROUND(100.0 * amount / SUM(amount) OVER (), 1) AS pct_of_total
FROM payments;`,
        hints: [
          'The starter already has the right window. Run it and look at payment 1: why is it 4?',
          '<code>amount</code> is an INTEGER, and so is the SUM, so <code>/</code> truncates. Make one side a decimal: <code>100.0 * amount</code>.',
          'Then wrap it: <code>ROUND(100.0 * amount / SUM(amount) OVER (), 1)</code>.',
        ],
        explain: `The empty <code>OVER ()</code> is one window over every row, so 405 sits beside each payment and no join to a totals subquery is needed. The trap was integer division: <code>100 * 20 / 405</code> is 4 in SQLite; <code>100.0 * 20 / 405</code> is 4.94.`,
      },
    },

    { // 1 — TECHNIQUE / latest row per user
      chapter: 'technique', short: 'Latest',
      title: 'Latest event per user, with a tie-breaker',
      body: [
        `"Show each user's most recent event" is the classic <span class="term">latest row per key</span>. <code>MAX(event_ts)</code> finds the time but not the rest of the row, and joining back on the time brings <b>both</b> copies when the last event was loaded twice. That is exactly u3's case: events 15 and 16 are the same <em>view</em> at Mar 4 18:00.`,
        `Number each user's events newest first and keep number one: <code>ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY event_ts DESC, event_id DESC)</code>. The second sort key is the <b>tie-breaker</b>: without it, which duplicate gets 1 is arbitrary. With it, the answer is always event 16, the higher id.`,
        `Do not use the id alone as the clock. Event 17 has u3's highest id but happened earlier (Mar 3 12:30); it was simply loaded later. Ordering by <code>event_id DESC</code> would call it the latest. Order by the event time, and use the id only to break ties.`,
      ],
      callout: { kind: 'insight', text: 'ROW_NUMBER is the only ranking function that never repeats a number in a partition, so rn = 1 is exactly one row per key, as long as the ORDER BY decides ties.' },
      aside: [
        { kind: 'interview', text: `A strong answer says why not <code>GROUP BY user_id</code> + <code>MAX(event_ts)</code>: it can't return the other columns of that row without a join back, and the join duplicates ties. Then it writes ROW_NUMBER with a deterministic tie-breaker and mentions <code>QUALIFY rn = 1</code> where the warehouse has it (BigQuery, Snowflake, Databricks, DuckDB).` },
        { kind: 'practice', text: `In SQLite and Postgres the window must be filtered one level up: <code>SELECT … FROM (SELECT *, ROW_NUMBER() OVER (…) AS rn FROM events) WHERE rn = 1</code>. Postgres also has <code>DISTINCT ON (user_id)</code> for exactly this.` },
      ],
      metrics: { pwPattern: 'ROW_NUMBER = 1', outRows: 5, pwTrap: 'duplicate + late event', pwTasks: 1 },
      beats: [
        { say: 'u3 has four events: 15 and 16 are the same view at Mar 4 18:00, loaded twice.', show: ['events · u3'], para: 0,
          fx: [{ sweep: ['#e16', '#e15', '#e17', '#e14'] }, { tag: ['#e15', 'duplicate'], tone: 'bad', at: 1100 }] },
        { say: 'Joining back on MAX(event_ts) returns both copies: two rows for u3.', show: ['events · u3', 'MAX(event_ts) join'], para: 0,
          fx: [{ pulse: ['#e16', '#e15'] }, { pulse: 'MAX(event_ts) join', at: 500 }] },
        { say: 'Event 17 has the highest id but happened on Mar 3: ordering by id alone picks it.', show: ['events · u3', 'ORDER BY event_id DESC'], para: 2,
          fx: [{ tag: ['#e17', 'loaded late'], tone: 'warn' }, { pulse: 'ORDER BY event_id DESC', at: 500 }] },
        { say: 'Order by time, then by id: event 16 gets rn = 1, 15 gets 2.', show: ['events · u3', 'latest event'], para: 1,
          fx: [{ pulse: 'latest event.order by event_ts desc, event_id desc) as rn' }, { sweep: ['#e16', '#e15', '#e17', '#e14'], at: 400 }, { ghost: ['#e15', '#e17', '#e14'], at: 1300 }] },
        { say: 'Keep rn = 1: exactly one row per user, five rows in all.', show: ['events · u3', 'latest per user', 'tie-breaker'], para: 1,
          fx: [{ fly: ['#e16', '#l-u3'], kind: 'write', label: 'rn 1' }, { pulse: 'tie-breaker', at: 800 }] },
      ],
      scene: { view: 'latest', note: 'ROW_NUMBER ordered by event_ts DESC, event_id DESC: u3’s duplicate and late event cannot win.' },
      task: {
        kind: 'sql', title: 'Latest event per user',
        prompt: `One row per user: <code>user_id</code>, <code>event_id</code>, <code>event_ts</code>, <code>event_type</code> of that user’s most recent event. If two events share the latest timestamp, keep the one with the higher <code>event_id</code>. Any row order.`,
        setup: SETUP, tables: ['events'],
        starter: `SELECT user_id, event_id, event_ts, event_type
FROM events
-- keep only each user's latest event
;`,
        solution: `SELECT user_id, event_id, event_ts, event_type
FROM (
  SELECT *, ROW_NUMBER() OVER (
    PARTITION BY user_id
    ORDER BY event_ts DESC, event_id DESC) AS rn
  FROM events)
WHERE rn = 1;`,
        hints: [
          'Number each user’s events with <code>ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY …)</code>, newest first.',
          'u3’s last event appears twice (15 and 16). Add a second sort key so the tie always resolves the same way: <code>event_id DESC</code>.',
          'SQLite has no QUALIFY: compute <code>rn</code> in a subquery and filter <code>WHERE rn = 1</code> outside.',
        ],
        explain: `Five rows, one per user, and u3 gets event 16. The traps: a <code>MAX(event_ts)</code> join returns both 15 and 16 (six rows); ordering by <code>event_id DESC</code> alone picks the late-loaded event 17, which happened a day earlier.`,
      },
    },

    { // 2 — TECHNIQUE / top-N with ties
      chapter: 'technique', short: 'Top-N',
      title: 'Top amounts per user: which rank?',
      body: [
        `"For each user, every payment at their two highest amounts." u2 paid <b>50, 50</b>, 25 and 5; u1 paid 40, <b>20, 20</b> and 10. The tie decides which ranking function answers the question, so read the question before picking one.`,
        `<code>ROW_NUMBER</code> numbers u2's rows 1, 2, 3, 4: "≤ 2" keeps the two 50s and loses nothing else, but for u1 it keeps 40 and <em>one</em> of the 20s. <code>RANK</code> gives u2 1, 1, 3, 4: after a tie it skips a number, so "≤ 2" never reaches 25. <code>DENSE_RANK</code> gives 1, 1, 2, 3: no gaps, so "≤ 2" means "the two highest <b>distinct</b> amounts" with every payment at them.`,
        `Counting the output is the quickest test: ROW_NUMBER returns 8 rows, RANK 9 and DENSE_RANK 10. Only DENSE_RANK matches the question asked here; a leaderboard capped at two rows would want ROW_NUMBER, and "everyone in the top two places" would want RANK.`,
      ],
      callout: { kind: 'warn', text: 'RANK leaves a gap after a tie (1, 1, 3), DENSE_RANK does not (1, 1, 2). Ties change how many rows "top N" returns, so say which one you mean.' },
      aside: [
        { kind: 'interview', text: `"Top 3 products per category" is asked to see if you raise ties yourself. Say what happens when two products tie for third, offer RANK (keep both), DENSE_RANK (top 3 distinct values) and ROW_NUMBER with a tie-breaker (exactly 3), and ask which the stakeholder wants.` },
      ],
      metrics: { pwPattern: 'DENSE_RANK ≤ 2', outRows: 10, pwTrap: 'tied amounts', pwTasks: 1 },
      beats: [
        { say: 'Rank each user’s payments by amount, highest first.', show: ['payments · u1, u2', 'top two amounts'], para: 0,
          fx: [{ pulse: 'top two amounts.partition by user_id' }, { sweep: ['#t2', '#t5', '#t9', '#t13'], at: 400 }] },
        { say: 'u2 paid 50 twice. ROW_NUMBER still counts 1, 2, 3, 4.', show: ['payments · u1, u2', 'ROW_NUMBER ≤ 2'], para: 1,
          fx: [{ tag: ['#t5', 'tie'], tone: 'warn' }, { pulse: 'ROW_NUMBER ≤ 2', at: 600 }] },
        { say: 'RANK gives the tie 1 and 1, then skips to 3: payment 9 (25) is never ≤ 2.', show: ['payments · u1, u2', 'RANK ≤ 2'], para: 1,
          fx: [{ tag: ['#t9', 'RANK 3'], tone: 'bad' }, { pulse: 'RANK ≤ 2', at: 500 }] },
        { say: 'DENSE_RANK gives 1, 1, 2: the second-highest amount, 25, is kept.', show: ['payments · u1, u2', 'DENSE_RANK ≤ 2'], para: 1,
          fx: [{ tag: ['#t9', 'DENSE 2 ✓'], tone: 'good' }, { pulse: 'DENSE_RANK ≤ 2', at: 500 }] },
        { say: 'Row counts tell them apart: 8, 9 and 10 rows.', show: ['ROW_NUMBER ≤ 2', 'RANK ≤ 2', 'DENSE_RANK ≤ 2'], para: 2,
          fx: [{ sweep: ['ROW_NUMBER ≤ 2', 'RANK ≤ 2', 'DENSE_RANK ≤ 2'] }] },
      ],
      scene: { view: 'topn', note: 'On u2’s tied 50s, RANK skips to 3 and loses the 25; DENSE_RANK keeps it.' },
      task: {
        kind: 'sql', title: 'Each user’s two highest amounts',
        prompt: `For each user, return every payment whose amount is one of that user’s <b>two highest distinct amounts</b>. Columns <code>user_id</code>, <code>payment_id</code>, <code>amount</code>. Any row order.`,
        setup: SETUP, tables: ['payments'],
        starter: `SELECT user_id, payment_id, amount
FROM payments
ORDER BY user_id, amount DESC;`,
        solution: `SELECT user_id, payment_id, amount
FROM (
  SELECT *, DENSE_RANK() OVER (
    PARTITION BY user_id ORDER BY amount DESC) AS r
  FROM payments)
WHERE r <= 2;`,
        hints: [
          'Rank inside each user: <code>OVER (PARTITION BY user_id ORDER BY amount DESC)</code>, then filter the rank in an outer query.',
          'Look at u2: 50, 50, 25, 5. The answer must include the 25. Which function gives it rank 2?',
          'RANK skips after a tie (1, 1, 3); DENSE_RANK does not (1, 1, 2). Use <code>DENSE_RANK() … &lt;= 2</code>.',
        ],
        explain: `Ten rows. ROW_NUMBER ≤ 2 returns 8 (it drops one of u1’s 20s and u2’s 25), RANK ≤ 2 returns 9 (u2’s 25 has rank 3 after the tie). "Two highest distinct amounts" is DENSE_RANK.`,
      },
    },

    { // 3 — INSIGHT / running total, ROWS vs RANGE
      chapter: 'insight', short: 'Running',
      title: 'Running total: the default frame adds peers',
      body: [
        `A running total of revenue, one row per payment, in time order. The obvious query is <code>SUM(amount) OVER (ORDER BY paid_at)</code>, and it is wrong on four days. With an <code>ORDER BY</code> and no frame, the default frame is <code>RANGE BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW</code>, and RANGE includes every <span class="term">peer</span>: every row with the same <code>paid_at</code>.`,
        `Mar 1 has two payments, 20 and 50. Under the default frame both rows show <b>70</b>, because each one's frame already contains the other. A true running total shows 20, then 70. Mar 2, 3 and 8 have the same problem; the GROUPS frame (whole peer groups) does too.`,
        `The fix has two parts: a <code>ROWS</code> frame, so the frame counts physical rows, and a <b>unique</b> order, <code>ORDER BY paid_at, payment_id</code>, so the order of the two Mar 1 rows is decided and the result repeats run after run. (With a unique ORDER BY there are no peers, so RANGE gives the same numbers; writing ROWS still says what you mean.)`,
      ],
      callout: { kind: 'warn', text: 'ORDER BY without a frame means RANGE … CURRENT ROW: tied rows share one running value. Write ROWS UNBOUNDED PRECEDING and make the ORDER BY unique.' },
      aside: [
        { kind: 'gotcha', text: `The default-frame bug hides in daily data: it only shows when two rows share the ORDER BY value. Tests on one-row-per-day samples pass; production, with two payments in the same second, does not. ROWS is also cheaper in many engines because it doesn't have to find the end of the peer group.` },
      ],
      metrics: { pwPattern: 'SUM … ROWS', outRows: 13, pwTrap: 'peers in RANGE', pwTasks: 2 },
      beats: [
        { say: 'Mar 1 has two payments: 20 and 50.', show: ['payments, Mar 1–4'], para: 1,
          fx: [{ pulse: ['#r1', '#r2'] }, { tag: ['#r2', 'same day'], tone: 'warn', at: 500 }] },
        { say: 'Under the default RANGE frame both are peers, so both rows show 70.', show: ['payments, Mar 1–4', 'running total', 'Mar 1: peers'], para: 0,
          fx: [{ pulse: 'running total.sum(amount) over (order by paid_at)' }, { tag: ['#r1', 'default: 70'], tone: 'bad', at: 600 }, { pulse: 'Mar 1: peers', at: 1100 }] },
        { say: 'A ROWS frame with a unique order adds one row at a time: 20, then 70.', show: ['payments, Mar 1–4', 'running total', 'ROWS + unique order'], para: 2,
          fx: [{ pulse: 'running total.rows unbounded preceding)' }, { pulse: '#frame', at: 400 }, { tag: ['#r1', 'ROWS: 20'], tone: 'good', at: 800 }] },
        { say: 'Every day with two payments differs the same way: Mar 2, Mar 3, Mar 8.', show: ['payments, Mar 1–4'], para: 1,
          fx: [{ sweep: ['#r3', '#r4', '#r5', '#r6'] }, { tag: ['#r3', '125 vs 90'], tone: 'warn', at: 900 }] },
        { say: 'GROUPS frames step over whole peer groups, so they share the problem.', show: ['GROUPS frame'], para: 1,
          fx: [{ pulse: 'GROUPS frame' }] },
      ],
      scene: { view: 'running', note: 'Default RANGE frame: Mar 1 shows 70 twice. ROWS with ORDER BY paid_at, payment_id: 20 then 70.' },
      task: [
        {
          kind: 'sql', title: 'Running revenue, one row per payment',
          prompt: `One row per payment: <code>payment_id</code>, <code>paid_at</code>, <code>amount</code>, <code>running_total</code> = the sum of this payment and every payment before it, where "before" means earlier <code>paid_at</code>, or the same day and a lower <code>payment_id</code>. Order the output by <code>paid_at, payment_id</code>. The last row shows 405.`,
          setup: SETUP, tables: ['payments'], ordered: true,
          starter: `SELECT payment_id, paid_at, amount,
  SUM(amount) OVER (ORDER BY paid_at) AS running_total
FROM payments
ORDER BY paid_at, payment_id;`,
          solution: `SELECT payment_id, paid_at, amount,
  SUM(amount) OVER (
    ORDER BY paid_at, payment_id
    ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) AS running_total
FROM payments
ORDER BY paid_at, payment_id;`,
          hints: [
            'Run the starter and look at payments 1 and 2 (both Mar 1). Why do both show 70?',
            'With ORDER BY and no frame, the frame is RANGE … CURRENT ROW, which includes rows with the same <code>paid_at</code>.',
            'Make the order unique (<code>ORDER BY paid_at, payment_id</code>) and say <code>ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW</code>.',
          ],
          explain: `Payment 1 now shows 20 and payment 2 shows 70. The starter’s default RANGE frame gave both 70, and did the same on Mar 2, 3 and 8, the other days with two payments.`,
        },
        {
          kind: 'pick', title: 'Which frames give a deterministic running total?',
          prompt: 'Each option replaces the OVER clause in <code>SUM(amount) OVER (…)</code>. Pick every one that gives each payment its own running total, the same on every run.',
          options: [
            { text: '<code>ORDER BY paid_at</code>', ok: false, why: 'Default RANGE frame: the two Mar 1 payments are peers and both show 70.' },
            { text: '<code>ORDER BY paid_at, payment_id ROWS UNBOUNDED PRECEDING</code>', ok: true, why: 'ROWS adds one row at a time and the order is unique, so the result is fixed.' },
            { text: '<code>ORDER BY paid_at, payment_id</code>', ok: true, why: 'Still RANGE, but with a unique ORDER BY no two rows are peers, so it equals the ROWS version.' },
            { text: '<code>ORDER BY paid_at ROWS UNBOUNDED PRECEDING</code>', ok: false, why: 'Rows are added one at a time, but which Mar 1 payment comes first is undefined, so 20/70 can become 50/70 on another run.' },
            { text: '<code>ORDER BY paid_at GROUPS UNBOUNDED PRECEDING</code>', ok: false, why: 'GROUPS frames move in whole peer groups: both Mar 1 rows again show 70.' },
          ],
          explain: 'Two conditions: no peers inside the frame boundary (ROWS, or a unique ORDER BY) and a total order, so the same row wins every time.',
        },
      ],
    },

    { // 4 — TECHNIQUE / moving average on a date spine
      chapter: 'technique', short: 'Moving avg',
      title: 'A 7-day moving average needs a date spine',
      body: [
        `"Daily revenue with a 7-day moving average." First aggregate to the <b>grain</b> of the question, one row per day (Mar 1 has two payments, so a frame over payment rows would mix days). Then average the last seven rows. But nobody paid on <b>Mar 7</b>, so there is no Mar 7 row, and on Mar 8 "6 rows back" reaches Mar 1: eight calendar days, with the zero day left out.`,
        `The fix is a <span class="term">date spine</span>: one row per calendar day, built with a recursive CTE, <code>LEFT JOIN</code>ed to the payments and <code>COALESCE</code>d to 0. Now Mar 7 exists with revenue 0, and <code>AVG(revenue) OVER (ORDER BY day ROWS BETWEEN 6 PRECEDING AND CURRENT ROW)</code> really covers seven days: Mar 8 is (55 + 65 + 40 + 60 + 25 + 0 + 40) / 7 = <b>40.71</b>. The first six days average fewer than seven days.`,
        `RANGE frames count values instead of rows, so <code>RANGE BETWEEN 6 PRECEDING</code> could cover calendar days without a spine, but in SQLite only over a <b>number</b>: <code>ORDER BY julianday(day)</code>. Over the TEXT day it runs without an error and silently frames only the rows of the same day. And even a correct RANGE frame averages the days that have rows, so Mar 7 would not count as 0.`,
      ],
      callout: { kind: 'tip', text: 'Moving averages: aggregate to one row per day, fill missing days from a spine with 0, then use ROWS n PRECEDING. The spine makes rows and days the same thing.' },
      aside: [
        { kind: 'practice', text: `Warehouses have spine helpers: <code>generate_series</code> in Postgres, <code>GENERATE_DATE_ARRAY</code> + <code>UNNEST</code> in BigQuery, a <code>dim_date</code> table in most star schemas. In SQLite: <code>WITH RECURSIVE days(day) AS (SELECT '2026-03-01' UNION ALL SELECT date(day, '+1 day') FROM days WHERE day &lt; '2026-03-10')</code>.` },
        { kind: 'interview', text: `Interviewers ask "what if a day has no data?" on purpose. A strong answer builds the spine before the window, and says whether a missing day should count as 0 (revenue) or be skipped (an average price).` },
      ],
      metrics: { pwPattern: 'spine + AVG ROWS 6', outRows: 10, pwTrap: 'missing Mar 7', pwTasks: 2 },
      beats: [
        { say: 'Payments roll up to one row per day; nobody paid on Mar 7.', show: ['daily (on the spine)'], para: 0,
          fx: [{ sweep: ['#d1', '#d2', '#d3', '#d4', '#d5', '#d6', '#d8', '#d9', '#d10'], each: 140 }, { tag: ['#d7', 'no row'], tone: 'bad', at: 1400 }] },
        { say: 'Without a spine, Mar 8’s seven rows reach back to Mar 1, and the zero day is missing.', show: ['daily (on the spine)', 'no spine'], para: 0,
          fx: [{ pulse: 'no spine' }, { sweep: ['#d2', '#d3', '#d4', '#d5', '#d6', '#d8'], at: 400 }] },
        { say: 'A recursive CTE makes one row per day; LEFT JOIN + COALESCE fills Mar 7 with 0.', show: ['daily (on the spine)', 'moving average'], para: 1,
          fx: [{ pulse: 'moving average.with recursive days(day) as (' }, { fill: '#d7', at: 500 }, { tag: ['#d7', '0 from the spine'], tone: 'good', at: 900 }] },
        { say: 'Now ROWS 6 PRECEDING is seven days: Mar 8 averages Mar 2–8 to 40.71.', show: ['daily (on the spine)', 'moving average', 'Mar 8:'], para: 1,
          fx: [{ pulse: '#frame' }, { pulse: 'Mar 8:', at: 500 }, { tag: ['#d8', '40.71'], tone: 'good', at: 900 }] },
        { say: 'RANGE over the TEXT day runs without an error but frames only the same day.', show: ['RANGE 6 PRECEDING on TEXT'], para: 2,
          fx: [{ pulse: 'RANGE 6 PRECEDING on TEXT' }] },
      ],
      scene: { view: 'spine', note: 'The spine adds Mar 7 with 0, so ROWS 6 PRECEDING is always seven calendar days.' },
      task: [
        {
          kind: 'sql', title: 'Daily revenue and 7-day average',
          prompt: `One row per calendar day from 2026-03-01 to 2026-03-10, <b>including days with no payments</b> (revenue 0). Columns <code>day</code> (TEXT 'YYYY-MM-DD'), <code>revenue</code>, <code>avg_7d</code> = the average daily revenue over the 7 days ending on that day (fewer days at the start of the range), rounded to 2 decimals. Order by <code>day</code>.`,
          setup: SETUP, tables: ['payments'], ordered: true,
          starter: `SELECT paid_at AS day, SUM(amount) AS revenue
FROM payments
GROUP BY paid_at
ORDER BY day;`,
          solution: `WITH RECURSIVE days(day) AS (
  SELECT '2026-03-01'
  UNION ALL
  SELECT date(day, '+1 day') FROM days WHERE day < '2026-03-10'),
daily AS (
  SELECT d.day, COALESCE(SUM(p.amount), 0) AS revenue
  FROM days d LEFT JOIN payments p ON p.paid_at = d.day
  GROUP BY d.day)
SELECT day, revenue,
  ROUND(AVG(revenue) OVER (
    ORDER BY day ROWS BETWEEN 6 PRECEDING AND CURRENT ROW), 2) AS avg_7d
FROM daily
ORDER BY day;`,
          hints: [
            'The starter has 9 rows. Which day is missing, and what should its revenue be?',
            'Build the days with a recursive CTE: <code>WITH RECURSIVE days(day) AS (SELECT \'2026-03-01\' UNION ALL SELECT date(day, \'+1 day\') FROM days WHERE day &lt; \'2026-03-10\')</code>, then <code>LEFT JOIN payments</code> and <code>COALESCE(SUM(amount), 0)</code>.',
            'On the 10 daily rows: <code>ROUND(AVG(revenue) OVER (ORDER BY day ROWS BETWEEN 6 PRECEDING AND CURRENT ROW), 2)</code>.',
          ],
          explain: `Mar 7 appears with 0 and Mar 8’s average is 40.71. Without the spine, Mar 8’s seven rows reach back to Mar 1 and give 50.71; a frame over payment rows instead of daily rows would count Mar 1’s two payments as two “days”.`,
        },
        {
          kind: 'pick', title: 'Frames in SQLite, on daily rows with Mar 7 missing',
          prompt: 'The daily table has one row per day with payments (no Mar 7 row, no spine). Which statements are true in SQLite?',
          options: [
            { text: '<code>ROWS BETWEEN 6 PRECEDING AND CURRENT ROW</code> covers 7 calendar days', ok: false, why: 'It covers 7 rows. On Mar 8 those are Mar 1–6 and Mar 8: eight calendar days.' },
            { text: '<code>RANGE BETWEEN 6 PRECEDING AND CURRENT ROW</code> over <code>ORDER BY julianday(day)</code> covers the last 7 calendar days', ok: true, why: 'julianday is a number, so the offset is 6 days of values, however many rows that is.' },
            { text: 'The same RANGE frame over <code>ORDER BY day</code> (TEXT) raises an error', ok: false, why: 'It runs. SQLite frames only the rows with the same TEXT value, so every day averages itself: silently wrong.' },
            { text: 'AVG over that julianday RANGE frame counts Mar 7 as 0', ok: false, why: 'AVG divides by the rows in the frame. Mar 7 has no row, so on Mar 8 it averages 6 days, not 7 with a zero.' },
            { text: '<code>GROUPS BETWEEN 6 PRECEDING AND CURRENT ROW</code> spans 7 distinct days that have rows, not 7 calendar days', ok: true, why: 'GROUPS counts peer groups (here: days present in the data), so a missing day is simply not one of them.' },
          ],
          explain: 'A spine is the only way to make a missing day count as 0; RANGE on julianday covers calendar days but averages only the days with rows.',
        },
      ],
    },

    { // 5 — TECHNIQUE / LAG: days since previous active day
      chapter: 'technique', short: 'LAG',
      title: 'Days since the previous active day',
      body: [
        `"For each day a user was active, how many days since their previous active day?" <code>LAG(x) OVER (PARTITION BY user_id ORDER BY …)</code> reads x from the <b>previous row</b> of the same user. The question is about days, but <code>events</code> has one row per <b>event</b>: u1 has three events on Mar 1. Run LAG on raw events and the second and third Mar 1 rows get a gap of 0 days, and the output has 23 rows instead of one per active day.`,
        `So reduce to the question's grain first: <code>SELECT DISTINCT user_id, date(event_ts) AS day FROM events</code> gives 16 active days. Then <code>julianday(day) - julianday(LAG(day) OVER (PARTITION BY user_id ORDER BY day))</code> is the gap in days. The first day of each user has no previous row, so LAG returns NULL and so does the subtraction, which is the honest answer.`,
        `Read the result: u1 skipped Mar 4 (a gap of 2 on Mar 5), u4 came back after <b>4</b> days on Mar 5. Gaps like these feed churn and resurrection metrics ("returned after 7+ days away").`,
      ],
      callout: { kind: 'insight', text: 'LAG means the previous row, not the previous day. Put the rows at the grain the question counts in (one per user per day) before you look back.' },
      aside: [
        { kind: 'practice', text: `LAG takes an offset and a default: <code>LAG(day, 1, signup_date)</code> would measure the first visit from signup instead of returning NULL. <code>LEAD</code> is the mirror image: the next row, handy for "days until the next visit".` },
        { kind: 'gotcha', text: `Partition by the user. Without <code>PARTITION BY user_id</code>, u2's first day would be compared with u1's last day, a meaningless negative gap.` },
      ],
      metrics: { pwPattern: 'LAG over days', outRows: 16, pwTrap: 'event grain', pwTasks: 1 },
      beats: [
        { say: 'On raw events, u1’s Mar 1 has three rows, so LAG finds gaps of 0 days.', show: ['events · u1, Mar 1 (raw)', 'raw: 0-day gaps'], para: 0,
          fx: [{ sweep: ['#raw1', '#raw2', '#raw3'] }, { tag: ['#raw3', '0 days?'], tone: 'bad', at: 900 }, { pulse: 'raw: 0-day gaps', at: 1300 }] },
        { say: 'SELECT DISTINCT user_id, date(event_ts) reduces 23 events to 16 active days.', show: ['days since previous', '23 events → 16 days', 'active days'], para: 1,
          fx: [{ pulse: 'days since previous.select distinct user_id, date(event_ts) as day' }, { fly: ['#raw3', '#a-u1-1'], kind: 'compact', label: '1 day' , at: 400 }, { pulse: '23 events → 16 days', at: 1000 }] },
        { say: 'LAG reads the previous active day of the same user; the first day gets NULL.', show: ['active days', 'days since previous'], para: 1,
          fx: [{ fly: ['#a-u1-3', '#a-u1-5'], kind: 'read', label: 'Mar 3' }, { tag: ['#a-u1-1', 'NULL'], tone: 'info', at: 700 }] },
        { say: 'u1 skipped Mar 4: a gap of 2. u4 came back after 4 days.', show: ['active days'], para: 2,
          fx: [{ pulse: '#a-u1-5' }, { tag: ['#a-u4-5', '4 days away'], tone: 'warn', at: 600 }] },
      ],
      scene: { view: 'lag', note: 'DISTINCT days first, then LAG: u1’s Mar 5 is 2 days after Mar 3, u4’s Mar 5 is 4 days after Mar 1.' },
      task: {
        kind: 'sql', title: 'Days since previous active day',
        prompt: `One row per user per <b>active day</b> (a day with at least one event; day = <code>date(event_ts)</code>). Columns <code>user_id</code>, <code>day</code>, <code>days_since_prev</code> = days since that user’s previous active day, NULL on their first. Any row order.`,
        setup: SETUP, tables: ['events'],
        starter: `SELECT user_id, date(event_ts) AS day
FROM events
ORDER BY user_id, day;`,
        solution: `WITH active AS (
  SELECT DISTINCT user_id, date(event_ts) AS day FROM events)
SELECT user_id, day,
  julianday(day) - julianday(LAG(day) OVER (
    PARTITION BY user_id ORDER BY day)) AS days_since_prev
FROM active;`,
        hints: [
          'The starter shows several rows on the same day. The question wants one row per user per day.',
          'Start from <code>SELECT DISTINCT user_id, date(event_ts) AS day FROM events</code> in a CTE.',
          'Then <code>julianday(day) - julianday(LAG(day) OVER (PARTITION BY user_id ORDER BY day))</code>.',
        ],
        explain: `16 rows. LAG over the raw events gives 23 rows with zeros for repeat events on the same day, and leaving out <code>PARTITION BY user_id</code> compares one user’s first day with the previous user’s last.`,
      },
    },

    { // 6 — TECHNIQUE / sessionization
      chapter: 'technique', short: 'Sessions',
      title: 'Sessionization: a new session after 30 idle minutes',
      body: [
        `A <span class="term">session</span> is a run of a user's events with no gap longer than 30 minutes. Two windows do it. First, flag each event that <b>starts</b> a session: it is the user's first event, or more than 30 minutes passed since the previous one (<code>LAG(event_ts)</code>). Second, a running <code>SUM</code> of the flags numbers the sessions: 1, 1, 1, 2, 3 … Then <code>GROUP BY user_id, session_no</code> gives one row per session.`,
        `The boundary matters. u2's events 8/9 (a duplicate pair at 10:00) are followed by event 10 at 10:30: a gap of <b>exactly</b> 30 minutes. "Longer than 30" means <code>&gt; 1800</code> seconds, so it stays in the same session; <code>&gt;=</code> would split it and give 17 sessions instead of 16. Measure the gap in whole seconds with <code>unixepoch()</code> (or <code>strftime('%s', …)</code>): <code>(julianday(b) - julianday(a)) * 1440</code> gives 30.0000002 for this pair, which is &gt; 30.`,
        `Sessions are about idle time, not dates. u4's events at Mar 6 23:50 and Mar 7 00:10 are 20 minutes apart: one session across midnight. Partitioning by user <em>and day</em> would cut it in two.`,
      ],
      callout: { kind: 'tip', text: 'Sessionize in two windows: a flag (LAG, gap > threshold) and a running SUM of the flag. Then group by user and session number.' },
      aside: [
        { kind: 'interview', text: `"Sessionize this clickstream" is a standard analytics-engineering question. Interviewers probe the boundary (&gt; or &gt;=), ties (duplicate timestamps, so add <code>event_id</code> to the ORDER BY), sessions crossing midnight, and whether you can then compute sessions per user or median session length on top.` },
        { kind: 'gotcha', text: `Floating-point time differences make exact thresholds flaky: <code>julianday</code> stores fractions of a day, and 30 minutes is not exact in binary. Compare integer seconds, or round before comparing.` },
      ],
      metrics: { pwPattern: 'LAG flag + SUM', outRows: 16, pwTrap: '> vs >= 30 min', pwTasks: 1 },
      beats: [
        { say: 'Flag an event as a new session when it is the user’s first or comes after more than 30 idle minutes.', show: ['events · u2, u4', 'sessionize'], para: 0,
          fx: [{ pulse: 'sessionize.- unixepoch(lag(event_ts) over w) > 1800' }, { sweep: ['#s8', '#s12', '#s13'], at: 500 }] },
        { say: 'A running SUM of the flags numbers u2’s sessions 1, 2, 3.', show: ['events · u2, u4', 'sessionize'], para: 0,
          fx: [{ pulse: 'sessionize.sum(is_new) over (partition by user_id' }, { sweep: ['#s8', '#s9', '#s10', '#s11', '#s12', '#s13'], at: 400 }] },
        { say: 'Event 10 comes exactly 30 minutes after event 9: not more than 30, so the same session.', show: ['events · u2, u4', 'u2: gap = 30 min'], para: 1,
          fx: [{ fly: ['#s9', '#s10'], kind: 'read', label: '30 min' }, { tag: ['#s10', 'same session'], tone: 'good', at: 700 }, { pulse: 'u2: gap = 30 min', at: 1100 }] },
        { say: 'With >= or with julianday minutes (30.0000002) it splits: 17 sessions instead of 16.', show: ['>= 1800 splits it', 'julianday × 1440'], para: 1,
          fx: [{ pulse: '>= 1800 splits it' }, { pulse: 'julianday × 1440', at: 500 }] },
        { say: 'u4’s 23:50 and 00:10 are 20 minutes apart: one session across midnight.', show: ['events · u2, u4', 'u4 crosses midnight'], para: 2,
          fx: [{ fly: ['#s21', '#s22'], kind: 'read', label: '20 min' }, { tag: ['#s22', 'session 3'], tone: 'info', at: 700 }] },
      ],
      scene: { view: 'sessions', note: 'is_new = 1 when the gap is over 1800 s; a running SUM of is_new numbers the sessions.' },
      task: {
        kind: 'sql', title: 'One row per session',
        prompt: `A new session starts at a user’s first event or when <b>more than</b> 30 minutes have passed since that user’s previous event. One row per session: <code>user_id</code>, <code>session_start</code>, <code>session_end</code> (the first and last <code>event_ts</code> in it). Any row order. There are 16 sessions.`,
        setup: SETUP, tables: ['events'],
        starter: `SELECT user_id, event_id, event_ts,
  LAG(event_ts) OVER (
    PARTITION BY user_id ORDER BY event_ts, event_id) AS prev_ts
FROM events;`,
        solution: `WITH flagged AS (
  SELECT user_id, event_id, event_ts,
    CASE WHEN LAG(event_ts) OVER w IS NULL
      OR unixepoch(event_ts) - unixepoch(LAG(event_ts) OVER w) > 1800
    THEN 1 ELSE 0 END AS is_new
  FROM events
  WINDOW w AS (PARTITION BY user_id ORDER BY event_ts, event_id)),
numbered AS (
  SELECT *, SUM(is_new) OVER (
    PARTITION BY user_id ORDER BY event_ts, event_id
    ROWS UNBOUNDED PRECEDING) AS session_no
  FROM flagged)
SELECT user_id, MIN(event_ts) AS session_start, MAX(event_ts) AS session_end
FROM numbered
GROUP BY user_id, session_no;`,
        hints: [
          'Step 1: <code>is_new</code> = 1 when <code>prev_ts</code> is NULL or the gap is over 30 minutes. Use whole seconds: <code>unixepoch(event_ts) - unixepoch(prev_ts) &gt; 1800</code>.',
          'Step 2: a running total of the flag numbers the sessions: <code>SUM(is_new) OVER (PARTITION BY user_id ORDER BY event_ts, event_id ROWS UNBOUNDED PRECEDING)</code>. Windows can’t nest, so put step 1 in a CTE.',
          'Step 3: <code>GROUP BY user_id, session_no</code> with <code>MIN(event_ts)</code> and <code>MAX(event_ts)</code>.',
        ],
        explain: `16 sessions. Three traps give 17: <code>&gt;= 1800</code> splits u2’s exactly-30-minute gap; <code>julianday</code> minutes compute that gap as 30.0000002; partitioning by day cuts u4’s session across midnight.`,
      },
    },

    { // 7 — TECHNIQUE / gaps and islands
      chapter: 'technique', short: 'Streaks',
      title: 'Login streaks: one row per island',
      body: [
        `A <span class="term">streak</span> is a run of consecutive active days. The classic trick: number each user's active days in order with <code>ROW_NUMBER()</code> and subtract that from the day. Inside a run, the day and the row number both go up by 1 each row, so <code>julianday(day) - rn</code> stays the same; after a gap the day jumps and the difference changes. That constant names the <span class="term">island</span>.`,
        `u1 is active Mar 1, 2, 3, 5, 6: the differences are Feb 28, Feb 28, Feb 28, Mar 1, Mar 1, two islands of 3 and 2 days. u4 (Mar 1, 5, 6, 7) has islands of 1 and 3 days. <code>GROUP BY user_id, grp</code> with <code>MIN(day)</code>, <code>MAX(day)</code> and <code>COUNT(*)</code> turns each island into one row: 8 streaks across the five users.`,
        `The trick needs exactly <b>one row per day</b>. On raw events, u1's three Mar 1 events take row numbers 1, 2 and 3 while the day stays the same, so the difference drifts and a single streak breaks into pieces. Use <code>SELECT DISTINCT</code> days first (as in the LAG task), or <code>DENSE_RANK()</code> over the day, which gives equal days the same number.`,
      ],
      callout: { kind: 'insight', text: 'Gaps and islands: one row per day, day minus ROW_NUMBER is constant inside a run, GROUP BY that constant.' },
      aside: [
        { kind: 'interview', text: `"Longest login streak per user" and "users active 3+ days in a row" are favourites at consumer apps. After the islands query, a strong answer adds <code>MAX(days)</code> per user, or <code>HAVING COUNT(*) &gt;= 3</code>, and mentions that the day must be in the user's timezone.` },
      ],
      metrics: { pwPattern: 'day − ROW_NUMBER', outRows: 8, pwTrap: 'repeat events per day', pwTasks: 1 },
      beats: [
        { say: 'Number u1’s active days 1 to 5 and subtract: Mar 1−1, Mar 2−2, Mar 3−3 all land on Feb 28.', show: ['active days · u1, u4', 'streaks'], para: 0,
          fx: [{ pulse: 'streaks.- row_number() over (partition by user_id' }, { sweep: ['#i-u1-1', '#i-u1-2', '#i-u1-3'], at: 400 }, { tag: ['#i-u1-3', 'Feb 28'], tone: 'good', at: 1300 }] },
        { say: 'After the Mar 4 gap the difference jumps to Mar 1: a new island.', show: ['active days · u1, u4'], para: 1,
          fx: [{ sweep: ['#i-u1-5', '#i-u1-6'] }, { tag: ['#i-u1-5', 'new island'], tone: 'info', at: 700 }] },
        { say: 'GROUP BY user and that constant: one row per streak with start, end and length.', show: ['active days · u1, u4', 'one row per streak'], para: 1,
          fx: [{ fly: ['#i-u1-2', '#k-u1a'], kind: 'compact', label: '3 days' }, { fly: ['#i-u4-6', '#k-u4b'], kind: 'compact', label: '3 days', at: 500 }, { pulse: '8 streaks', at: 1100 }] },
        { say: 'On raw events the row number climbs within a day, and streaks break apart.', show: ['raw events break runs'], para: 2,
          fx: [{ pulse: 'raw events break runs' }] },
      ],
      scene: { view: 'islands', note: 'julianday(day) − ROW_NUMBER is constant inside a streak; GROUP BY it gives one row per streak.' },
      task: {
        kind: 'sql', title: 'One row per streak',
        prompt: `A streak is a run of consecutive calendar days on which a user had at least one event. One row per streak: <code>user_id</code>, <code>streak_start</code>, <code>streak_end</code> (TEXT 'YYYY-MM-DD'), <code>days</code> (its length). Any row order. A one-day streak counts.`,
        setup: SETUP, tables: ['events'],
        starter: `SELECT DISTINCT user_id, date(event_ts) AS day
FROM events
ORDER BY user_id, day;`,
        solution: `WITH active AS (
  SELECT DISTINCT user_id, date(event_ts) AS day FROM events),
g AS (
  SELECT user_id, day,
    julianday(day) - ROW_NUMBER() OVER (
      PARTITION BY user_id ORDER BY day) AS grp
  FROM active)
SELECT user_id, MIN(day) AS streak_start, MAX(day) AS streak_end,
  COUNT(*) AS days
FROM g
GROUP BY user_id, grp;`,
        hints: [
          'Start from the starter’s distinct days. Number them per user with <code>ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY day)</code>.',
          '<code>julianday(day) - rn</code> is the same number for every day of one streak. Call it <code>grp</code>.',
          '<code>GROUP BY user_id, grp</code> with <code>MIN(day)</code>, <code>MAX(day)</code>, <code>COUNT(*)</code>.',
        ],
        explain: `8 streaks; u1 has Mar 1–3 and Mar 5–6, u4 has Mar 1 and Mar 5–7. Numbering the raw events instead of distinct days splits streaks into 13 pieces, because repeat events on one day push the row number ahead of the day.`,
      },
    },

    { // 8 — MYTH / LAST_VALUE and the default frame
      chapter: 'myth', short: 'LAST_VALUE',
      title: 'Myth: LAST_VALUE returns the last row',
      body: [
        `"Each user's first and last payment amount" looks like <code>FIRST_VALUE(amount)</code> and <code>LAST_VALUE(amount)</code> over <code>PARTITION BY user_id ORDER BY paid_at</code>. FIRST_VALUE works. LAST_VALUE returns, on every row, <b>that row's own amount</b>, because the default frame with an ORDER BY ends at the <b>current row</b>: the last row of the frame is the current row.`,
        `For u1 (20, 20, 40, 10 by date) the default LAST_VALUE column reads 20, 20, 40, 10 instead of 10 on every row. <code>SELECT DISTINCT</code> doesn't rescue it: u1 still has three different (first, last) pairs, and the whole result has 11 rows instead of 4.`,
        `Give the window the whole partition: <code>ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING</code>. Or avoid LAST_VALUE: the last amount is <code>FIRST_VALUE(amount) OVER (PARTITION BY user_id ORDER BY paid_at DESC, payment_id DESC)</code>. Keep <code>payment_id</code> in the ORDER BY so two payments on the same day still have a fixed order.`,
      ],
      callout: { kind: 'warn', text: 'Myth: LAST_VALUE … OVER (ORDER BY …) gives the partition’s last value. With the default frame it gives the current row’s. Use a full frame, or FIRST_VALUE in reverse order.' },
      aside: [
        { kind: 'gotcha', text: `<code>NTH_VALUE</code> has the same trap: <code>NTH_VALUE(amount, 2)</code> with the default frame is NULL on the first row, because the frame holds only one row there.` },
        { kind: 'practice', text: `<code>SELECT DISTINCT</code> over window outputs is a legitimate way to get one row per partition, but only when every window column is constant within the partition. If DISTINCT doesn't collapse to one row per key, a frame is wrong.` },
      ],
      metrics: { pwPattern: 'FIRST/LAST_VALUE', outRows: 4, pwTrap: 'frame ends here', pwTasks: 1 },
      beats: [
        { say: 'u1 paid 20, 20, 40, 10. FIRST_VALUE gives 20 on every row, as expected.', show: ['payments · u1'], para: 0,
          fx: [{ sweep: ['#v0', '#v1', '#v2', '#v3'] }, { tag: ['#v0', 'first: 20'], tone: 'good', at: 900 }] },
        { say: 'The default frame stops at the current row; it grows one row at a time.', show: ['payments · u1', 'default frame ends'], para: 0,
          fx: [{ pulse: '#frame' }, { pulse: 'default frame ends', at: 500 }] },
        { say: 'So LAST_VALUE is each row’s own amount: 20, 20, 40, 10.', show: ['payments · u1', 'LAST (default) ='], para: 1,
          fx: [{ tag: ['#v2', 'last = 40?'], tone: 'bad' }, { pulse: 'DISTINCT still leaves u1', at: 700 }] },
        { say: 'A full frame, UNBOUNDED PRECEDING to UNBOUNDED FOLLOWING, puts 10 on every row.', show: ['payments · u1', 'first and last', 'full frame'], para: 2,
          fx: [{ pulse: 'first and last.unbounded preceding and unbounded following)' }, { tag: ['#v0', 'last: 10'], tone: 'good', at: 500 }, { pulse: 'full frame', at: 900 }] },
      ],
      scene: { view: 'lastvalue', note: 'With the default frame LAST_VALUE is the current amount; with the full frame it is 10 for u1.' },
      task: {
        kind: 'sql', title: 'First and last payment per user',
        prompt: `One row per user who has paid: <code>user_id</code>, <code>first_amount</code>, <code>last_amount</code> = the amounts of their earliest and latest payment by <code>paid_at</code> (ties broken by <code>payment_id</code>). Any row order.`,
        setup: SETUP, tables: ['payments'],
        starter: `SELECT DISTINCT user_id,
  FIRST_VALUE(amount) OVER w AS first_amount,
  LAST_VALUE(amount) OVER w AS last_amount
FROM payments
WINDOW w AS (PARTITION BY user_id ORDER BY paid_at, payment_id);`,
        solution: `SELECT DISTINCT user_id,
  FIRST_VALUE(amount) OVER w AS first_amount,
  LAST_VALUE(amount) OVER w AS last_amount
FROM payments
WINDOW w AS (
  PARTITION BY user_id ORDER BY paid_at, payment_id
  ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING);`,
        hints: [
          'Run the starter: why does u1 appear three times?',
          'With an ORDER BY, the default frame ends at the current row, so LAST_VALUE sees only up to itself.',
          'Add <code>ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING</code> to the window, or compute the last amount with FIRST_VALUE over <code>ORDER BY paid_at DESC, payment_id DESC</code>.',
        ],
        explain: `Four rows: u1 20 → 10, u2 50 → 5, u3 35 → 45, u4 15 → 30. The starter’s default frame gave 11 rows; <code>MIN</code>/<code>MAX</code> would give the smallest and largest amounts (u1: 10 and 40), not the first and last.`,
      },
    },

    { // 9 — PROBLEM / two interview questions
      chapter: 'problem', short: 'Interview',
      title: 'Two interview questions that stack the patterns',
      body: [
        `Real interview questions combine patterns. <b>Q1:</b> "For each country, the top spender, their total and their share of the country's revenue." Aggregate to one row per user first (a <code>JOIN</code> to <code>users</code> for the country, <code>GROUP BY</code>), then window over those totals: <code>RANK() OVER (PARTITION BY country ORDER BY total DESC)</code> and <code>SUM(total) OVER (PARTITION BY country)</code>. Windows run after GROUP BY, so <code>SUM(SUM(amount)) OVER (PARTITION BY country)</code> works too.`,
        `US revenue is 90 + 130 = 220, so u2's share is 130 / 220 = <b>59.1 %</b>; DE is 140 + 45 = 185, u3 has 75.7 %. Dividing by the grand total (405) instead is the common slip; ranking single payments instead of user totals is the other (DE's biggest payment is u3's 60, which is not the question).`,
        `<b>Q2:</b> "How many days pass between a user's first and second payment?" Number the payments per user (<code>ROW_NUMBER</code> by <code>paid_at, payment_id</code>) and pair rn = 1 with rn = 2, or use <code>LEAD(paid_at)</code> on the first row. <code>MIN</code> and <code>MAX</code> give first and <em>last</em>. u5 never paid and drops out; u1 took 1 day, u4 took 5.`,
      ],
      callout: { kind: 'tip', text: 'Aggregate to the grain the question ranks (users, not payments), then window over the aggregates. Windows run after GROUP BY.' },
      aside: [
        { kind: 'interview', text: `Talk through the grain before you type: "one row per user with a total, then rank within country". Then mention ties (RANK keeps two top spenders who tie; ROW_NUMBER would hide one) and users with no payments, who are not in an inner join at all.` },
      ],
      metrics: { pwPattern: 'aggregate, then window', outRows: '2 + 4', pwTrap: 'wrong denominator', pwTasks: 2 },
      beats: [
        { say: 'Aggregate first: one row per user with a total, joined to users for the country.', show: ['spend per user', 'top spender per country'], para: 0,
          fx: [{ pulse: 'top spender per country.group by u.country, p.user_id)' }, { sweep: ['#c-u2', '#c-u1', '#c-u3', '#c-u4'], at: 400 }] },
        { say: 'Window over the totals: RANK inside the country, and the country’s revenue on each row.', show: ['spend per user', 'top spender per country'], para: 0,
          fx: [{ pulse: 'top spender per country.sum(total) over (partition by country)' }, { tag: ['#c-u2', 'rank 1'], tone: 'good', at: 500 }] },
        { say: 'u2’s share is 130 / 220 = 59.1 %, the country’s revenue, not all 405.', show: ['spend per user', 'share of the country'], para: 1,
          fx: [{ pulse: 'share of the country' }, { tag: ['#c-u3', '140 / 185'], tone: 'info', at: 600 }] },
        { say: 'Q2 pairs each user’s first and second payment: u4 waited 5 days.', show: ['first → second payment', 'rn = 1 and rn = 2'], para: 2,
          fx: [{ sweep: ['#f-u1', '#f-u2', '#f-u3', '#f-u4'] }, { tag: ['#f-u4', '5 days'], tone: 'info', at: 900 }, { pulse: 'rn = 1 and rn = 2', at: 1200 }] },
        { say: 'u5 never paid, so u5 has no row in either answer.', show: ['u5 never paid'], para: 2,
          fx: [{ pulse: 'u5 never paid' }] },
      ],
      scene: { view: 'interview', note: 'Q1: rank user totals within each country and divide by the country total. Q2: pair rn = 1 with rn = 2.' },
      task: [
        {
          kind: 'sql', title: 'Top spender per country',
          prompt: `One row per country: <code>country</code>, <code>user_id</code> of the user with the highest total payments in that country, their <code>total</code>, and <code>pct_of_country</code> = that total as a percentage of the country’s total revenue, rounded to 1 decimal. Any row order.`,
          setup: SETUP, tables: ['users', 'payments'],
          starter: `SELECT u.country, p.user_id, SUM(p.amount) AS total
FROM payments p
JOIN users u ON u.user_id = p.user_id
GROUP BY u.country, p.user_id;`,
          solution: `WITH t AS (
  SELECT u.country, p.user_id, SUM(p.amount) AS total
  FROM payments p
  JOIN users u ON u.user_id = p.user_id
  GROUP BY u.country, p.user_id),
r AS (
  SELECT *,
    RANK() OVER (PARTITION BY country ORDER BY total DESC) AS rk,
    SUM(total) OVER (PARTITION BY country) AS country_total
  FROM t)
SELECT country, user_id, total,
  ROUND(100.0 * total / country_total, 1) AS pct_of_country
FROM r
WHERE rk = 1;`,
          hints: [
            'The starter gives one row per user with a total. Put it in a CTE.',
            'Over that CTE: <code>RANK() OVER (PARTITION BY country ORDER BY total DESC)</code> and <code>SUM(total) OVER (PARTITION BY country)</code>.',
            'Keep rank 1 in an outer query and compute <code>ROUND(100.0 * total / country_total, 1)</code>.',
          ],
          explain: `DE: u3, 140, 75.7 %. US: u2, 130, 59.1 %. Dividing by <code>SUM(total) OVER ()</code> (405) gives 34.6 % and 32.1 %; ranking single payments instead of totals picks u3’s 60 and u2’s two 50s.`,
        },
        {
          kind: 'sql', title: 'Days from first to second payment',
          prompt: `One row per user with at least two payments: <code>user_id</code>, <code>first_paid</code>, <code>second_paid</code> (their earliest and second-earliest <code>paid_at</code>, ties broken by <code>payment_id</code>), <code>days_between</code>. Any row order.`,
          setup: SETUP, tables: ['payments'],
          starter: `SELECT user_id, paid_at, payment_id
FROM payments
ORDER BY user_id, paid_at, payment_id;`,
          solution: `WITH n AS (
  SELECT user_id, paid_at,
    ROW_NUMBER() OVER (
      PARTITION BY user_id ORDER BY paid_at, payment_id) AS rn
  FROM payments)
SELECT a.user_id, a.paid_at AS first_paid, b.paid_at AS second_paid,
  julianday(b.paid_at) - julianday(a.paid_at) AS days_between
FROM n a
JOIN n b ON b.user_id = a.user_id AND b.rn = 2
WHERE a.rn = 1;`,
          hints: [
            'Number each user’s payments with ROW_NUMBER, ordered by <code>paid_at, payment_id</code>.',
            'Join the numbered rows to themselves: rn = 1 on one side, rn = 2 on the other. Or take <code>LEAD(paid_at)</code> on the rn = 1 row.',
            'Days: <code>julianday(second) - julianday(first)</code>. An inner join drops users with fewer than two payments.',
          ],
          explain: `Four rows: u1 1 day, u2 2, u3 3, u4 5. <code>MIN</code>/<code>MAX</code> measures first to <em>last</em> (u1: 7 days); LAG over every payment returns one row per later payment, nine in all.`,
        },
      ],
    },

    { // 10 — RECAP
      chapter: 'recap', short: 'Recap',
      title: 'Recap: one window, one trap',
      body: [
        `Every task was a window plus a trap. <b>Ties</b>: a tie-breaker in ROW_NUMBER's ORDER BY, and DENSE_RANK vs RANK for top-N. <b>Peers</b>: the default RANGE frame adds same-day rows together; write ROWS and a unique order. <b>Frames</b>: LAST_VALUE needs the whole partition; a moving average needs a spine so rows are days.`,
        `<b>Grain</b> came up again and again: daily revenue before a daily average, distinct active days before LAG and before the islands trick, user totals before ranking spenders. Decide what one row means before you write <code>OVER</code>.`,
        `For the reasoning behind each pattern (why windows keep rows, how the frame clauses work, what a self-join costs instead) see <a href="#/sql-window-patterns">SQL Patterns on the Model</a>. The next lab, SQL Practice: Product Metrics, puts the same windows to work on product metrics.`,
      ],
      callout: { kind: 'insight', text: 'Before OVER: what is one row? Inside OVER: does the ORDER BY decide ties, and does the frame cover the rows you mean?' },
      aside: [
        { kind: 'interview', text: `In a live SQL round, say the trap out loud before the interviewer finds it: "two payments can share a day, so I'll add payment_id to the order", "Mar 7 has no rows, so I'll build a date spine". It shows you have run these queries on real data.` },
      ],
      metrics: { pwPattern: '9 patterns', outRows: '—', pwTrap: 'ties · peers · frames · grain', pwTasks: 1 },
      beats: [
        { say: 'Ties: a tie-breaker for ROW_NUMBER, DENSE_RANK when top N means distinct values.', show: ['what each task tested'], para: 0,
          fx: [{ sweep: ['#x-latest', '#x-top'] }] },
        { say: 'Peers and frames: ROWS for running totals, a full frame for LAST_VALUE, a spine for moving averages.', show: ['what each task tested'], para: 0,
          fx: [{ sweep: ['#x-run', '#x-avg', '#x-last'] }] },
        { say: 'Grain: one row per day before LAG, sessions and streaks; user totals before ranking.', show: ['what each task tested', 'grain first'], para: 1,
          fx: [{ sweep: ['#x-lag', '#x-sess', '#x-isl'] }, { pulse: 'grain first', at: 1100 }] },
        { say: 'A unique ORDER BY makes every answer repeatable.', show: ['unique ORDER BY'], para: 1,
          fx: [{ pulse: 'unique ORDER BY' }] },
      ],
      scene: { view: 'recap', note: 'Nine patterns practised, each with the trap its task tested.' },
      task: {
        kind: 'sort', title: 'Which window for which question?',
        prompt: 'Put each question under the window function you would reach for first.',
        buckets: ['ROW_NUMBER', 'RANK / DENSE_RANK', 'SUM / AVG over a frame', 'LAG / LEAD'],
        items: [
          { text: 'Each customer’s current shipping address from an address history table', bucket: 0, why: 'Latest row per key: ROW_NUMBER newest first, keep 1.' },
          { text: 'Drop events that were loaded twice with the same event_id', bucket: 0, why: 'Dedupe: ROW_NUMBER partitioned by event_id, keep 1.' },
          { text: 'Every product whose sales are among the three highest sales figures in its category', bucket: 1, why: 'Top distinct values with ties kept: DENSE_RANK ≤ 3.' },
          { text: 'A medal table where two tied golds mean there is no silver', bucket: 1, why: 'Ties share a rank and the next rank is skipped: RANK.' },
          { text: 'Account balance after each transaction', bucket: 2, why: 'A running SUM with ROWS UNBOUNDED PRECEDING and a unique order.' },
          { text: '28-day rolling average of daily active minutes', bucket: 2, why: 'AVG over ROWS 27 PRECEDING on a date spine.' },
          { text: 'Minutes since the user’s previous event, to start a new session', bucket: 3, why: 'LAG(event_ts) reads the previous event of the same user.' },
          { text: 'Week-over-week change in sign-ups', bucket: 3, why: 'LAG(signups) over weeks: this week minus the previous row.' },
        ],
        explain: 'ROW_NUMBER picks one row, RANK and DENSE_RANK keep ties, framed aggregates accumulate, LAG and LEAD compare with a neighbour.',
      },
    },
  ],
};
