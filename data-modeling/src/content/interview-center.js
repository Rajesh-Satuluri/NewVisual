/* content/interview-center.js — the "Interview Center" page, as DATA. A
   Mastery & Review page: one reusable framework for the product-company data
   rounds (product sense, data modeling, SQL, pipeline design), worked end to
   end on one prompt, a fitness-tracking app, then the scoring rubric, the
   common mistakes and a study map into the course. Each step is { chapter,
   short, title, body[], callout, aside[], metrics, beats, scene, quiz?, myth? },
   drawn by db/interview-center-scene.js.

   One dataset throughout (as of Mon 30 Mar 2026, user-local dates):
     users    101 Ada (signup 2 Mar; plan free → premium on 10 Mar)
              102 Ben (4 Mar) · 103 Chen (10 Mar) · 104 Dee (20 Mar)
     workouts in days 0–13 after signup:
              Ada 4 (3, 5, 8, 12 Mar) · Ben 2 (6, 10 Mar; his 18 Mar run is
              day 14, outside) · Chen 3 (10, 11, 14 Mar) · Dee: window still open
     activation_14d = share of new users with ≥ 3 workouts in days 0–13,
              cohorts with signup_date ≤ today − 14 only:
              wk of 2 Mar 1/2 = 50% · wk of 9 Mar 1/1 = 100% · wk of 16 Mar
              immature · all mature cohorts 2/3 = 67%
   The metric SQL was run on Postgres 16 against these rows. */

const sql = (code) => `<pre><code>${code}</code></pre>`;

export const interviewCenterLesson = {
  id: 'interview-center',
  title: 'Interview Center',
  group: 'Mastery & Review',
  summary: 'One framework for the product-company data rounds, worked on one prompt, a fitness-tracking app: clarify, name entities and the grain, draw the OLTP schema and the star, define and code a 14-day activation metric, handle scale and a changed definition, then see how answers are scored, the mistakes that cost points, and a study map into the course.',
  minutes: 25,
  level: 'advanced',
  metrics: ['icRound', 'icStep', 'tables'],
  legend: [],
  goals: [
    { text: 'Know the four round types and what each one scores', step: 0 },
    { text: 'Framework 1–2: clarify, then entities and the grain', step: 1 },
    { text: 'Framework 3: an OLTP schema with a junction and a sync key', step: 2 },
    { text: 'Framework 4: a workout fact with an SCD Type 2 user dimension', step: 3 },
    { text: 'Framework 5: activation_14d, defined first, then SQL', step: 4 },
    { text: 'Framework 6: late data, a hot spot and a versioned metric', step: 5 },
    { text: 'Read the rubric: strong and weak signals per dimension', step: 6 },
    { text: 'Spot the common mistakes and their one-line fixes', step: 7 },
    { text: 'Use the study map: lessons and cases per round type', step: 8 },
  ],

  check: {
    q: `An interviewer asks for 14-day activation on the fitness app. You have <code>fact_workout</code> (one row per workout) and <code>dim_user</code> (SCD Type 2 on plan, so Ada has two rows). Today is 30 March. Which plan gives the right number?`,
    answer: 1,
    options: [
      { text: 'Count workouts per user_key over all signups', why: 'user_key names a version, so Ada’s workouts split across two keys and she can miss the threshold. Signups from the last 14 days also drag the rate down.' },
      { text: 'Per user_id, LEFT JOIN, mature cohorts only', why: 'Right. Count each person once by the durable user_id, keep users with no workouts as zeros, and include only cohorts whose 14-day window has closed.' },
      { text: 'Inner join users to workouts, then COUNT(*)', why: 'The inner join drops users who never worked out, which inflates the rate, and COUNT(*) counts workouts, not users.' },
      { text: 'Average the daily activation rates in each week', why: 'A mean of daily rates weights a quiet signup day like a busy one. Recompute from counts of users per cohort instead.' },
    ],
  },

  steps: [
    /* ─────────────────────────────────────────────────────────────────── */
    { // 0 — the loop
      chapter: 'setup', short: 'The loop',
      title: 'The loop: four round types, one product',
      body: [
        `Product companies run data candidates through a loop of about four 45-minute rounds, and most of them grow out of one product prompt: <em>“We’re a fitness-tracking app. Model the data, define activation, write the SQL.”</em> The rounds have different names at different companies, but the four types are stable: <b>product sense</b> (define and diagnose metrics), <b>data modeling</b> (OLTP and analytics schemas), <b>SQL</b> (live coding against your own tables) and <b>pipeline design</b> (loads, late data, scale).`,
        `Each round scores something different. Product sense scores whether you <b>define before you measure</b>. Data modeling scores whether you <b>state the grain first</b>. SQL scores <b>correct results, then readable code</b>. Pipeline design scores whether your loads are <b>safe to re-run</b>. The same tables carry through all four, which is why one framework works for every round.`,
        `This page walks that framework on the fitness app, with four users you will meet again in every step: Ada, Ben, Chen and Dee. The <span class="term">Mock Modeling Interview</span> page plays a full food-delivery loop; the case studies in section 09 are timed mocks for other products.`,
      ],
      callout: { kind: 'tip', text: 'Ask the recruiter which round types are in your loop. The framework is the same, but the time you spend on each step is not.' },
      aside: [
        { kind: 'interview', text: `Interviewers write notes against a rubric per round, then compare them in a debrief. A round where you moved fast but never said the grain or a denominator often reads as a weak note, even when the final SQL ran.` },
      ],
      metrics: { icRound: 'all four', icStep: 'the loop', tables: 0 },
      beats: [
        { say: 'One prompt opens the loop: a fitness-tracking app, its data, an activation metric and the SQL.', show: ['Interviewer'], para: 0,
          fx: [{ pulse: 'Interviewer' }] },
        { say: 'Four round types grow out of it: product sense, data modeling, SQL and pipeline design.', show: ['Product sense', 'Data modeling', 'SQL', 'Pipeline design'], para: 0,
          fx: [{ sweep: ['Product sense', 'Data modeling', 'SQL', 'Pipeline design'] }] },
        { say: 'Product sense asks you to define a metric before measuring it.', show: ['Product sense', 'Define activation', 'Which metric moved?', 'Pick a guardrail', 'defines before measuring'], para: 1,
          fx: [{ pulse: 'Define activation' }, { tag: ['defines before measuring', 'scored'], tone: 'good', at: 700 }] },
        { say: 'Data modeling scores the grain said first; SQL scores correct, then readable.', show: ['Data modeling', 'SQL', 'grain stated first', 'correct, then readable'], para: 1,
          fx: [{ pulse: ['grain stated first', 'correct, then readable'], tone: 'good' }] },
        { say: 'Pipeline design scores loads that are safe to re-run when watches sync late.', show: ['Pipeline design', 'Watch syncs 7 days late', 'idempotent re-runs'], para: 1,
          fx: [{ pulse: 'Watch syncs 7 days late' }, { tag: ['idempotent re-runs', 'scored'], tone: 'good', at: 700 }] },
      ],
      scene: { view: 'loop', note: 'The loop — one fitness-app prompt, four round types, and the signal each one scores.' },
    },

    /* ─────────────────────────────────────────────────────────────────── */
    { // 1 — framework 1–2
      chapter: 'technique', short: 'Clarify',
      title: 'Framework 1–2: clarify, then entities and grain',
      body: [
        `The framework has six steps, and the same six work in every modeling round: <b>clarify</b>, <b>entities & grain</b>, <b>OLTP schema</b>, <b>analytics model</b>, <b>metric SQL</b>, <b>scale & change</b>. In 45 minutes, roughly 5 + 5 + 10 + 10 + 10 + 5.`,
        `<b>Clarify</b> only what changes a table. <em>What is a workout?</em> Manual entries and watch recordings, so <code>device_id</code> is optional. <em>Which decision uses the data?</em> Activation and retention of new users. <em>Scale?</em> 50 M users, 20 M workouts a day. <em>Do watches sync late?</em> Yes, up to 7 days. <em>Whose day?</em> The user’s local date. <em>Does history matter?</em> Yes: activation by the plan a user had then. Then say the scope back and write it down.`,
        `<b>Entities & grain</b>: users, workouts, devices, challenges, and members joining challenges. A user has many workouts and many devices; users and challenges are many-to-many. Then the sentence everything else hangs on: <span class="term">grain</span>, <b>one row per workout</b>. Daily or weekly numbers roll up from it; nothing finer will ever be needed for these decisions.`,
      ],
      callout: { kind: 'insight', text: 'The grain sentence is the hinge of the round: the OLTP tables feed it, the star is built on it, and every metric counts rows at it.' },
      aside: [
        { kind: 'interview', text: `Say your assumptions as sentences the interviewer can correct: “I’ll assume a workout belongs to one user, even in a group class; tell me if shared workouts matter.” A corrected assumption costs nothing; a silent wrong one costs the round.` },
        { kind: 'gotcha', text: `“Whose day?” is the question most candidates skip. A run at 23:30 in Los Angeles is the next day in UTC; ask it now, or the activation window is off by a day for every west-coast user.` },
      ],
      metrics: { icRound: 'Modeling', icStep: '1–2 of 6', tables: 0 },
      beats: [
        { say: 'Six framework steps, the same for every prompt; this step covers the first two.', show: ['Framework'], para: 0,
          fx: [{ sweep: ['1 · Clarify', '2 · Entities & grain', '3 · OLTP schema', '4 · Analytics model', '5 · Metric SQL', '6 · Scale & change'] }] },
        { say: 'Clarify what changes a table: what a workout is, and which decision the data serves.', show: ['Clarify', 'What is a workout? manual + watch', 'Which decision? activation, retention'], para: 1,
          fx: [{ sweep: ['What is a workout? manual + watch', 'Which decision? activation, retention'] }, { tag: ['Clarify', 'device optional'], tone: 'info', at: 900 }] },
        { say: 'Scale, late syncs, the local day and plan history each change a key, a load or a dimension.', show: ['Clarify', 'Scale: 50 M users, 20 M workouts/day', 'Watches sync late? up to 7 days', 'Which day? the user’s local date', 'History? plan changes matter'], para: 1,
          fx: [{ sweep: ['Scale: 50 M users, 20 M workouts/day', 'Watches sync late? up to 7 days', 'Which day? the user’s local date', 'History? plan changes matter'] }] },
        { say: 'Five entities; users and challenges are many-to-many.', show: ['Entities & grain', 'users', 'workouts', 'devices', 'challenges', 'members'], para: 2,
          fx: [{ sweep: ['users', 'workouts', 'devices', 'challenges', 'members'] }, { sweep: ['user 1 : N workouts', 'user 1 : N devices', 'user M : N challenges'], at: 900 }] },
        { say: 'Then the grain, said aloud: one row per workout.', show: ['grain: one row per workout', '2 · Entities & grain'], para: 2,
          fx: [{ pulse: 'grain: one row per workout', tone: 'good' }, { tag: ['grain: one row per workout', 'say it'], tone: 'good', at: 600 }] },
      ],
      scene: { view: 'framework', note: 'Framework 1–2 — six clarifying questions, five entities, and the grain in one sentence.' },
    },

    /* ─────────────────────────────────────────────────────────────────── */
    { // 2 — OLTP
      chapter: 'solution', short: 'OLTP',
      title: 'Framework 3: the OLTP schema',
      body: [
        `Draw the tables the app writes. <code>users(user_id, email UNIQUE, signup_at, tz, plan)</code>; <code>workouts(workout_id, user_id, device_id, activity_type, started_at, duration_s, distance_m)</code>; <code>devices(device_id, user_id, model, paired_at)</code>; <code>challenges(challenge_id, name, starts_on, ends_on, goal_m)</code>. Foreign keys sit on the many side, and <code>workouts.device_id</code> is nullable because manual entries have no device. The user’s <code>tz</code> lives on <code>users</code>, so local days can be computed later.`,
        `Users and challenges are many-to-many, so they meet in a junction: <code>challenge_members(user_id, challenge_id, joined_at)</code> with <code>PRIMARY KEY (user_id, challenge_id)</code>. The composite key is the business rule “you join a challenge once”; a double tap on Join cannot create a second row.`,
        `The watch decides the last constraint. It uploads a workout, loses the response and uploads it again. Give each recording the watch’s own id and declare <code>UNIQUE (device_id, sync_id)</code>; the retry becomes <code>INSERT … ON CONFLICT (device_id, sync_id) DO NOTHING</code>, and Ada’s Tuesday run is stored once.`,
      ],
      callout: { kind: 'tip', text: 'Two keys do the heavy lifting here: a composite primary key on the junction, and a natural UNIQUE key that makes sync idempotent.' },
      aside: [
        { kind: 'interview', text: `Expect “what stops a duplicate workout?”. The strong answer names the constraint and the statement (UNIQUE on device_id, sync_id; ON CONFLICT DO NOTHING), not a check in application code that two concurrent uploads can both pass.` },
        { kind: 'practice', text: `In Postgres a UNIQUE constraint treats NULLs as distinct, so manual workouts (device_id NULL) are not deduplicated by it. That is what you want here; if you ever need NULLs to collide, Postgres 15+ has <code>UNIQUE NULLS NOT DISTINCT</code>.` },
      ],
      changes: ['+ users', '+ workouts', '+ devices', '+ challenges', '+ challenge_members'],
      metrics: { icRound: 'Modeling', icStep: '3 of 6', tables: 5 },
      beats: [
        { say: 'Users at the centre: one user, many workouts, many devices.', show: ['users', 'workouts', 'devices'], para: 0,
          fx: [{ fly: ['users.user_id', 'workouts.user_id'], kind: 'read', label: '101' }, { fly: ['users.user_id', 'devices.user_id'], kind: 'read', label: '101', at: 700 }] },
        { say: 'device_id is nullable: a manual entry has no watch behind it.', show: ['workouts', 'device_id NULL = manual entry'], para: 0,
          fx: [{ pulse: 'workouts.device_id' }, { tag: ['workouts', 'NULL ok'], tone: 'info', at: 600 }] },
        { say: 'Users and challenges are many-to-many, so they meet in a junction keyed by both ids.', show: ['users', 'challenge_members', 'challenges'], para: 1,
          fx: [{ grow: 'challenge_members' }, { fly: ['challenges.challenge_id', 'challenge_members.challenge_id'], kind: 'write', label: 'March 100 km', at: 600 }] },
        { say: 'A second Join for the same pair hits the primary key and is refused.', show: ['challenge_members', 'one membership per pair'], para: 1,
          fx: [{ lock: 'challenge_members', label: 'PK' }, { pulse: 'one membership per pair', at: 500 }] },
        { say: 'The watch retries an upload; UNIQUE (device_id, sync_id) turns the retry into a no-op.', show: ['workouts', 're-sync → ON CONFLICT DO NOTHING'], para: 2,
          fx: [{ fly: ['re-sync → ON CONFLICT DO NOTHING', 'workouts.sync_id'], kind: 'bad', label: 'retry' }, { tag: ['workouts', 'stored once'], tone: 'good', at: 900 }] },
      ],
      scene: { view: 'oltp', note: 'Framework 3 — users, workouts, devices, challenges and the challenge_members junction, with the sync key.' },
    },

    /* ─────────────────────────────────────────────────────────────────── */
    { // 3 — analytics star
      chapter: 'solution', short: 'Star',
      title: 'Framework 4: the analytics model',
      body: [
        `Build the star on the grain you already said. <code>fact_workout</code> has one row per workout: a <span class="term">transaction fact</span>. It carries <code>workout_id</code> as a degenerate dimension, keys to <code>dim_user</code>, <code>dim_date</code> (the user’s local date) and <code>dim_activity</code>, and additive measures <code>duration_s</code> and <code>distance_m</code>. Ada’s 3 March run: 2,700 s, 8,200 m.`,
        `The clarify step said plan history matters, so <code>plan</code> on <code>dim_user</code> is <span class="term">SCD Type 2</span>: Ada went premium on 10 March, so she has two rows, two <code>user_key</code>s, one <code>user_id</code>. Each workout joins the version it happened under. <code>signup_date</code> never changes (Type 0). Count people by <code>user_id</code>, never by <code>user_key</code>.`,
        `Physically: partition the fact by <code>workout_date</code>, cluster by <code>user_key</code>. Activation reads a few weeks of partitions for a set of users; in BigQuery that is <code>PARTITION BY workout_date CLUSTER BY user_key</code>.`,
      ],
      callout: { kind: 'insight', text: 'Type 2 buys “activation by plan at the time”, and it has a price: every count of people must use the durable key, not the version key.' },
      aside: [
        { kind: 'interview', text: `“Why not query the OLTP tables directly?” Say: a different shape for different questions (history kept on purpose, local dates precomputed) and analytics scans must not compete with the app’s writes. Then move on; it is a warm-up question.` },
        { kind: 'gotcha', text: `A periodic snapshot (one row per user per day) is tempting for activation, but it can be rolled up from workouts and not the other way round. Build it later as an aggregate if the query is hot.` },
      ],
      changes: ['+ fact_workout', '+ dim_user (Type 2)', '+ dim_date', '+ dim_activity'],
      metrics: { icRound: 'Modeling', icStep: '4 of 6', tables: 9 },
      beats: [
        { say: 'The fact is the grain sentence made into a table: one row per workout.', show: ['fact_workout', 'grain: one row per workout', 'transaction fact'], para: 0,
          fx: [{ pulse: 'grain: one row per workout' }, { tag: ['fact_workout', 'transaction'], tone: 'info', at: 600 }] },
        { say: 'Keys to three dimensions; the date is the user’s local day.', show: ['fact_workout', 'dim_user', 'dim_date', 'dim_activity'], para: 0,
          fx: [{ draw: ['fact_workout.user_key', 'dim_user.user_key'] }, { draw: ['fact_workout.workout_date', 'dim_date.date_key'], at: 400 }, { draw: ['fact_workout.activity_key', 'dim_activity.activity_key'], at: 800 }] },
        { say: 'Measures are additive: Ada’s 3 March run is 2,700 seconds and 8,200 metres.', show: ['fact_workout'], para: 0,
          fx: [{ sweep: ['fact_workout.duration_s', 'fact_workout.distance_m'] }] },
        { say: 'Plan is Type 2: Ada’s upgrade on 10 March adds a version row with a new user_key.', show: ['dim_user', 'Ada: 2 rows (plan change)'], para: 1,
          fx: [{ pulse: 'dim_user.plan' }, { tag: ['dim_user', 'v2 from 10 Mar'], tone: 'warn', at: 500 }, { pulse: 'Ada: 2 rows (plan change)', at: 900 }] },
        { say: 'Two keys, one person: count users by user_id, the durable key.', show: ['dim_user'], para: 1,
          fx: [{ pulse: 'dim_user.user_id', tone: 'good' }, { cross: 'dim_user.user_key', at: 700 }] },
        { say: 'Partition by workout_date so activation reads only the weeks it needs.', show: ['fact_workout', 'partition: workout_date'], para: 2,
          fx: [{ pulse: 'partition: workout_date' }, { fly: ['partition: workout_date', 'fact_workout.workout_date'], kind: 'read', label: 'Mar' }] },
      ],
      scene: { view: 'star', note: 'Framework 4 — fact_workout at one row per workout, dim_user with Type 2 plan history, dim_date and dim_activity.' },
    },

    /* ─────────────────────────────────────────────────────────────────── */
    { // 4 — metric SQL
      chapter: 'technique', short: 'Metric SQL',
      title: 'Framework 5: define activation, then write it',
      body: [
        `Say the definition before typing. <b>activation_14d</b>: of users who signed up in a week, the share with <b>at least 3 workouts in days 0–13</b> after signup (signup day is day 0), on the user’s local date. A cohort counts only when every user’s window has closed: <code>signup_date ≤ today − 14</code>.`,
        `Postgres, against the star:` + sql(`WITH cohort AS (
  SELECT user_id, signup_date
  FROM dim_user
  WHERE is_current
    AND signup_date &lt;= current_date - 14
),
early AS (
  SELECT u.user_id, COUNT(*) AS workouts
  FROM fact_workout f
  JOIN dim_user u ON u.user_key = f.user_key
  JOIN cohort c ON c.user_id = u.user_id
  WHERE f.workout_date &gt;= c.signup_date
    AND f.workout_date &lt; c.signup_date + 14
  GROUP BY u.user_id
)
SELECT date_trunc('week', c.signup_date)::date
    AS cohort_week,
  COUNT(*) AS new_users,
  AVG(CASE WHEN e.workouts &gt;= 3
      THEN 1.0 ELSE 0 END) AS activation_14d
FROM cohort c
LEFT JOIN early e ON e.user_id = c.user_id
GROUP BY 1
ORDER BY 1;`),
        `Read it back on the four users, as of 30 March: Ada has 4 workouts in her window, Chen 3, Ben 2 (his 18 March run is day 14, outside). Dee signed up on 20 March, so her window is still open and her cohort is left out. Result: week of 2 March <b>1/2 = 50%</b>, week of 9 March <b>1/1 = 100%</b>. The traps: <code>is_current</code> keeps one row per person; joining by <code>user_key</code> but grouping by <code>user_id</code> gathers Ada’s two versions; the <code>LEFT JOIN</code> keeps users with no workouts as zeros.`,
      ],
      callout: { kind: 'warn', text: 'A rate needs three things said aloud: who is in the denominator, which days count, and which cohorts are mature. Miss one and the number moves.' },
      aside: [
        { kind: 'interview', text: `The usual follow-up changes one word: “now by plan at signup”. With the definition stated and Type 2 in place, it is one more join on the version valid at signup_date. Interviewers use that change to see whether your query was structured or memorised.` },
        { kind: 'gotcha', text: `Dropping <code>is_current</code> from the cohort CTE puts Ada in the denominator twice, once per version. The rate for her week becomes 2/3 instead of 1/2, and nothing errors.` },
      ],
      metrics: { icRound: 'SQL', icStep: '5 of 6', tables: 9 },
      beats: [
        { say: 'The spec first: at least 3 workouts in days 0–13, over new users, by signup week, on the local date.', show: ['activation_14d'], para: 0,
          fx: [{ sweep: ['activation_14d.numerator', 'activation_14d.denominator', 'activation_14d.cohort', 'activation_14d.day'] }] },
        { say: 'Each user’s window: Ada 4, Chen 3, and Ben only 2, because 18 March is day 14.', show: ['first 14 days'], para: 2,
          fx: [{ sweep: ['first 14 days.Ada · from 2 Mar', 'first 14 days.Ben · from 4 Mar', 'first 14 days.Chen · from 10 Mar'] }, { tag: ['first 14 days', 'day 14 is out'], tone: 'warn', at: 1200 }] },
        { say: 'Dee signed up on 20 March: her window is still open, so her cohort is not mature yet.', show: ['activation_14d', 'first 14 days', 'sample output'], para: 0,
          fx: [{ pulse: 'activation_14d.maturity' }, { fly: ['first 14 days.Dee · from 20 Mar', 'sample output.wk of 16 Mar'], kind: 'bad', label: 'immature', at: 500 }] },
        { say: 'The output: 1 of 2 in the week of 2 March, 1 of 1 in the week of 9 March.', show: ['first 14 days', 'sample output'], para: 2,
          fx: [{ fly: ['first 14 days.Ada · from 2 Mar', 'sample output.wk of 2 Mar'], kind: 'flush', label: '50%' }, { fly: ['first 14 days.Chen · from 10 Mar', 'sample output.wk of 9 Mar'], kind: 'flush', label: '100%', at: 700 }] },
        { say: 'The traps, each with its fix: count users not rows, keep zeros with a LEFT JOIN, drop immature cohorts.', show: ['COUNT(*) counts workouts', 'count users: user_id, not rows', 'inner join drops zero-workout users', 'LEFT JOIN keeps them as zeros', 'immature cohorts drag the rate', 'signup_date ≤ today − 14'], para: 2,
          fx: [{ sweep: ['COUNT(*) counts workouts', 'inner join drops zero-workout users', 'immature cohorts drag the rate'] }, { sweep: ['count users: user_id, not rows', 'LEFT JOIN keeps them as zeros', 'signup_date ≤ today − 14'], at: 1200 }] },
      ],
      scene: { view: 'metric', note: 'Framework 5 — the activation_14d spec, each user’s 14-day window, and the cohort output.' },
    },

    /* ─────────────────────────────────────────────────────────────────── */
    { // 5 — scale & change
      chapter: 'tradeoff', short: 'Scale',
      title: 'Framework 6: scale and change',
      body: [
        `<b>Scale</b>: 20 M workouts a day is about 7 B rows a year. Partition <code>fact_workout</code> by <code>workout_date</code>; keep per-second heart-rate samples in their own table, never in the workout row. Watches sync up to 7 days late, so the daily load re-reads a <b>7-day lookback</b> and writes with <code>MERGE … ON workout_id</code>: a re-run updates rows instead of duplicating them.`,
        `The hot spot is a global challenge with millions of members whose leaderboard is opened all day. Grouping the fact for every page view does not scale; keep <b>running totals per member</b> updated as workouts arrive, and serve the top of the board from them. For activation itself, a daily rollup <code>agg_user_day</code> (one row per user per active day) is enough at this size.`,
        `<b>Change</b>: product now wants only workouts of 10 minutes or more to count. Do not edit the old query in place: name it <code>activation_14d_v2</code>, backfill it from <code>fact_workout</code>, keep v1 on the dashboards that already use it, and keep both definitions in one place, the semantic layer, so every dashboard reads the same rule.`,
      ],
      callout: { kind: 'insight', text: 'Scale changes the physical design and the load. A definition change gets a new name and a backfill, never a silent rewrite of last quarter.' },
      aside: [
        { kind: 'interview', text: `Pipeline rounds probe re-runs: “the job failed halfway; what happens when it runs again?” Say MERGE on the natural key over a lookback window, and that the window comes from the clarify step (watches sync up to 7 days late).` },
        { kind: 'practice', text: `Late syncs also move metrics after the fact: Ben’s week can change on day 5 when his watch catches up. Publish activation only for cohorts whose window closed more than the sync lag ago, or label recent weeks as provisional.` },
      ],
      changes: ['+ agg_user_day', '+ metric_definitions', '~ load: MERGE with 7-day lookback'],
      metrics: { icRound: 'Pipeline', icStep: '6 of 6', tables: 11 },
      beats: [
        { say: 'At 20 M workouts a day: partition the fact by date, and keep raw heart-rate samples out of it.', show: ['Scale: 20 M workouts a day', 'partition fact_workout by date', 'heart-rate samples: own table'], para: 0,
          fx: [{ sweep: ['partition fact_workout by date', 'heart-rate samples: own table'] }] },
        { say: 'Late syncs: re-read 7 days and MERGE on workout_id, so a re-run never duplicates.', show: ['Scale: 20 M workouts a day', 'late syncs: 7-day lookback', 'MERGE on workout_id'], para: 0,
          fx: [{ pulse: 'late syncs: 7-day lookback' }, { pulse: 'MERGE on workout_id', tone: 'good', at: 700 }] },
        { say: 'One global challenge is the hot spot; serve its leaderboard from running totals.', show: ['hot: one global challenge', 'leaderboard: running totals', 'agg_user_day'], para: 1,
          fx: [{ pulse: 'hot: one global challenge', tone: 'bad' }, { fly: ['hot: one global challenge', 'leaderboard: running totals'], kind: 'flush', label: 'totals', at: 600 }, { grow: 'agg_user_day', at: 1200 }] },
        { say: 'A new rule arrives: only workouts of 10 minutes or more count.', show: ['Change: a new definition'], para: 2,
          fx: [{ pulse: 'Change: a new definition' }] },
        { say: 'Version it: v2 gets its own name and a backfill, and v1 stays on old dashboards.', show: ['Change: a new definition', 'metric_definitions'], para: 2,
          fx: [{ sweep: ['name it activation_14d_v2', 'backfill v2 from fact_workout', 'keep v1 on old dashboards'] }, { grow: 'metric_definitions.activation_14d · v2', at: 1200 }, { tag: ['metric_definitions', 'one place'], tone: 'good', at: 1600 }] },
      ],
      scene: { view: 'scale', note: 'Framework 6 — partitioning, late syncs and a hot leaderboard; a changed definition versioned as activation_14d_v2.' },
    },

    /* ─────────────────────────────────────────────────────────────────── */
    { // 6 — rubric + quiz
      chapter: 'insight', short: 'Rubric',
      title: 'How answers are scored',
      body: [
        `Interviewers rarely grade the final schema alone. They take notes per dimension and write a signal for each: <b>clarify</b> (did you bound the problem?), <b>model</b> (keys, junctions, the grain said as a sentence), <b>SQL</b> (definition first, correct denominators, mature cohorts), <b>scale & change</b> (a plan for late data, a versioned metric) and <b>communication</b> (thinking aloud, checking against the example).`,
        `The same schema can earn a strong or a weak note. Drawing <code>fact_workout</code> after saying “one row per workout, so activation counts rows per user in a window” is strong; drawing the same table and then writing <code>COUNT(*)</code> over an inner join is weak, because the reasoning did not reach the SQL.`,
        `The cheapest strong signal is checking your own work: run the four users through your query out loud. “Ada 4, Ben 2, Chen 3, Dee not mature: 50% and 100%.” Try the follow-ups below as the interviewer would ask them.`,
      ],
      callout: { kind: 'tip', text: 'Check your answer against the example data before the interviewer does. Finding your own bug is a strong signal; having it found is a weak one.' },
      aside: [
        { kind: 'interview', text: `In a debrief, “needed hints on the denominator” and “caught the immature cohort unprompted” are the kind of lines that decide a borderline loop. Aim to give the interviewer quotable evidence for each dimension.` },
      ],
      metrics: { icRound: 'Scoring', icStep: 'rubric', tables: 9 },
      beats: [
        { say: 'Clarify and model: strong answers ask what a workout is and say the grain as a sentence.', show: ['Clarify', 'Model'], para: 0,
          fx: [{ pulse: ['asks what a workout is', 'grain said as a sentence'], tone: 'good' }, { cross: 'draws tables at once', at: 700 }, { cross: 'one wide table', at: 900 }] },
        { say: 'SQL: the definition comes first and immature cohorts stay out; COUNT(*) over an inner join is the weak note.', show: ['SQL'], para: 1,
          fx: [{ pulse: 'definition first · mature cohorts', tone: 'good' }, { cross: 'COUNT(*) · inner join', at: 700 }] },
        { say: 'Scale and change: a plan for late data and a versioned metric, not “add more nodes”.', show: ['Scale & change'], para: 0,
          fx: [{ pulse: 'late data plan · versioned metric', tone: 'good' }, { cross: '“add more nodes”', at: 700 }] },
        { say: 'Communication: run the four users through the query aloud before the interviewer does.', show: ['Communication'], para: 2,
          fx: [{ pulse: 'checks against the example', tone: 'good' }, { cross: 'silent, then a final answer', at: 700 }, { tag: ['checks against the example', 'quotable'], tone: 'good', at: 1100 }] },
      ],
      quiz: [
        {
          q: `A teammate’s dashboard shows activation_14d falling every week, with the newest week lowest. It uses your query without the <code>signup_date ≤ current_date − 14</code> filter. What is the most likely cause?`,
          answer: 2,
          options: [
            { text: `The new signup flow is losing users each week`, why: `Possible, but a smooth slide that is worst in the newest week is the shape of an unfinished window. Check the query before the product.` },
            { text: `Ada’s two dim_user rows inflate the old weeks`, why: `The cohort CTE keeps is_current rows only, so each person appears once in every week, old or new.` },
            { text: `Recent users have not had their 14 days yet`, why: `Right. A user who signed up 5 days ago has had 5 days to log 3 workouts. Immature cohorts look like a decline until their windows close.` },
            { text: `date_trunc puts Sunday signups in a new week`, why: `Week boundaries move a few users between neighbouring weeks; they cannot produce a steady fall across all of them.` },
          ],
        },
        {
          q: `The interviewer asks: “Why a fact at one row per workout, rather than one row per user per day?” Which answer is strongest?`,
          answer: 0,
          options: [
            { text: `Workouts roll up to days; days can’t split`, why: `Right. The finest grain answers every coarser question; a daily row has already lost which workout was a 10-minute walk, which the v2 definition needs.` },
            { text: `Per-day tables cannot be partitioned by date`, why: `A daily table partitions by date just as well. Partitioning is not what separates the two grains.` },
            { text: `One row per workout always uses less storage`, why: `There are more workout rows than user-days for active users, so it usually uses more. The reason is flexibility, not size.` },
            { text: `A daily table would need SCD Type 2 on users`, why: `Either grain joins to the same dim_user. History handling is a dimension decision, independent of the fact’s grain.` },
          ],
        },
        {
          q: `In the OLTP schema, why is the deduplication rule <code>UNIQUE (device_id, sync_id)</code> rather than <code>UNIQUE (user_id, started_at)</code>?`,
          answer: 3,
          options: [
            { text: `started_at is a timestamp, and those can’t be keys`, why: `Timestamps can be part of a key. The problem is what the pair means, not the type.` },
            { text: `user_id is a foreign key, so it can’t be unique`, why: `A foreign-key column can be part of a UNIQUE constraint; challenge_members does exactly that in its primary key.` },
            { text: `Two devices can’t record the same user at once`, why: `They can, and that is the case where (user_id, started_at) would wrongly merge two real recordings.` },
            { text: `It names the recording; a start time doesn’t`, why: `Right. The watch’s own id identifies one recording, so a retry collides with it. Two real workouts can share a start time, and a re-sent one can carry a corrected time.` },
          ],
        },
      ],
      scene: { view: 'rubric', note: 'The rubric — five dimensions, each with the strong signal that scores and the weak one that costs points.' },
    },

    /* ─────────────────────────────────────────────────────────────────── */
    { // 7 — myth: common mistakes
      chapter: 'myth', short: 'Mistakes',
      title: 'Common mistakes, and the fix for each',
      myth: {
        wrong: 'There is one right schema, and the interviewer is waiting for you to find it.',
        right: 'Interviewers grade the path: the questions you asked, the grain you declared, the denominators you stated and the trade-offs you named. Different schemas can both score well.',
        why: 'A prompt like “a fitness app” has several defensible models. What separates candidates is whether each choice comes with a reason and survives a follow-up.',
      },
      body: [
        `Most points are lost to a short list of habits, and each has a one-line fix. <b>Drawing before clarifying</b>: spend two minutes on questions and write the scope down. <b>No grain stated</b>: say “one row per workout” before the first fact column. <b>One table for app and analytics</b>: OLTP tables for the app, a star for analysis, each shaped for its own reads.`,
        `In SQL: <b>COUNT(*) after a fan-out join</b> counts rows, not users; count distinct users or aggregate before joining. <b>Young cohorts in the rate</b> look like a decline; keep only cohorts whose window has closed. <b>Typing in silence</b> hides the reasoning the interviewer is trying to score; say the definition, then type.`,
      ],
      callout: { kind: 'warn', text: 'Hunting for the “right” schema in silence is the most expensive mistake: it spends the time and hides the reasoning that earns the points.' },
      aside: [
        { kind: 'interview', text: `When the interviewer pushes back (“why not one table?”), they are often testing whether you can defend a choice, not telling you it is wrong. Give the reason and the trade-off; change your mind only if the new fact changes the trade-off.` },
      ],
      metrics: { icRound: 'Scoring', icStep: 'mistakes', tables: 9 },
      beats: [
        { say: 'The myth: one right schema exists, and the job is to find it.', show: [], para: 0,
          fx: [{ pulse: 'mistake' }] },
        { say: 'Drawing before clarifying, no grain, one table for everything: each has a one-line fix.', show: ['drawing before clarifying', 'no grain stated', 'one table for app and analytics', 'two minutes of questions, scope written', 'one sentence: one row per workout', 'OLTP for the app, a star for analysis'], para: 0,
          fx: [{ cross: 'drawing before clarifying' }, { cross: 'no grain stated', at: 300 }, { cross: 'one table for app and analytics', at: 600 }, { sweep: ['two minutes of questions, scope written', 'one sentence: one row per workout', 'OLTP for the app, a star for analysis'], at: 900 }] },
        { say: 'COUNT(*) after a fan-out counts rows; count distinct users or aggregate first.', show: ['COUNT(*) after a fan-out join', 'count distinct users, or pre-aggregate'], para: 1,
          fx: [{ cross: 'COUNT(*) after a fan-out join' }, { fly: ['COUNT(*) after a fan-out join', 'count distinct users, or pre-aggregate'], kind: 'flush', label: 'fix', at: 500 }] },
        { say: 'Young cohorts look like a decline; keep only windows that have closed.', show: ['young cohorts in the rate', 'only cohorts whose window has closed'], para: 1,
          fx: [{ cross: 'young cohorts in the rate' }, { fly: ['young cohorts in the rate', 'only cohorts whose window has closed'], kind: 'flush', label: 'fix', at: 500 }] },
        { say: 'Typing in silence hides the reasoning; say the definition, then type.', show: ['typing SQL in silence', 'say the definition, then type'], para: 1,
          fx: [{ cross: 'typing SQL in silence' }, { pulse: 'say the definition, then type', tone: 'good', at: 500 }] },
      ],
      scene: { view: 'mistakes', note: 'Six common mistakes, each paired with the fix to say before the interviewer has to ask.' },
    },

    /* ─────────────────────────────────────────────────────────────────── */
    { // 8 — recap: study map
      chapter: 'recap', short: 'Study map',
      title: 'Recap: the study map',
      body: [
        `The framework in one line: <b>clarify → entities & grain → OLTP → star → metric SQL → scale & change</b>, said aloud and checked against a small example. The map sorts the course by round type, so you can study the round you are about to face.`,
        `<b>Product sense</b>: Retention & Cohorts, Funnel Analysis, DAU / MAU & Cumulative Tables, A/B Experiment Data. <b>Data modeling</b>: Declaring the Grain, Star Schema, SCD Types 0–7, Associative Entities. <b>SQL</b>: SQL Patterns on the Model, Sessionization, Time Zones & Timestamps, and the Star-Schema Query Lab. <b>Pipeline design</b>: Late Data & Idempotent Loads, Change Data Capture Modeling, Partitioning for Scale, Hot Keys & Write Sharding.`,
        `Then play the case studies as timed mocks, two per round type: Social Feed and Music Streaming for metrics; Home Rentals and E-commerce for modeling; Ride-Sharing and Chat for SQL; Payments and Ad Attribution for pipelines. Set a 45-minute timer, talk out loud, and score yourself on the rubric from the previous step.`,
      ],
      callout: { kind: 'insight', text: 'Re-read the lesson behind each weak note, then replay a case for that round type. One timed mock teaches more than three re-reads.' },
      aside: [
        { kind: 'interview', text: `In the last two minutes of any round, summarise: the grain, the one constraint that mattered, the metric’s denominator, and what you would do next with more time. That summary is what ends up in the interviewer’s notes.` },
        { kind: 'practice', text: `Practise the SQL on a real engine. Postgres runs every query on this page; the case studies name the engine wherever behaviour differs (BigQuery, Snowflake, Spark).` },
      ],
      metrics: { icRound: 'all four', icStep: 'study map', tables: 11 },
      beats: [
        { say: 'Product sense: cohorts, funnels and active users, then two metric-heavy cases.', show: ['Product sense'], para: 1,
          fx: [{ sweep: ['Retention & Cohorts', 'Funnel Analysis', 'DAU / MAU & Cumulative Tables', 'A/B Experiment Data'] }, { pulse: ['Case: Social Feed & Likes', 'Case: Music Streaming Plays'], at: 1400 }] },
        { say: 'Data modeling: the grain, the star, SCD types and junctions; then rentals and orders.', show: ['Data modeling'], para: 1,
          fx: [{ sweep: ['Declaring the Grain', 'Star Schema', 'SCD Types 0–7', 'Associative Entities'] }, { pulse: ['Case: Home-Rental Marketplace', 'Case: E-commerce Orders'], at: 1400 }] },
        { say: 'SQL: window patterns, sessions and local days, a query lab, then rides and chat.', show: ['SQL'], para: 1,
          fx: [{ sweep: ['SQL Patterns on the Model', 'Sessionization', 'Time Zones & Timestamps', 'Star-Schema Query Lab'] }, { pulse: ['Case: Ride-Sharing Trips', 'Case: Chat & Messaging'], at: 1400 }] },
        { say: 'Pipeline design: late data, CDC, partitioning and hot keys; then payments and ads.', show: ['Pipeline design'], para: 1,
          fx: [{ sweep: ['Late Data & Idempotent Loads', 'Change Data Capture Modeling', 'Partitioning for Scale', 'Hot Keys & Write Sharding'] }, { pulse: ['Case: Payments Platform', 'Case: Ad Clicks & Attribution'], at: 1400 }] },
        { say: 'Then play the cases as timed mocks and score yourself on the rubric.', show: [], para: 2,
          fx: [{ tag: ['Case: Payments Platform', '45 min'], tone: 'info' }] },
      ],
      scene: { view: 'studymap', note: 'Study map — for each round type, the lessons to re-read and two case studies to play as timed mocks.' },
    },
  ],
};
