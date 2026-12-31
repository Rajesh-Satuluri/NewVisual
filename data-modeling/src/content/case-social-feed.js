/* content/case-social-feed.js — "Case: Social Feed & Likes", an interview case
   study as DATA. Each step is { chapter, short, title, body[], callout,
   aside[], changes?, metrics, beats, scene, calc?, quiz? }, drawn by
   db/case-social-feed-scene.js.

   One dataset throughout (Tue 10 Mar 2026, UTC):
     users   101 Ada · 102 Ben · 103 Chen · 104 Dee · 900 Nova (40M followers)
     follows Ben, Chen, Dee → Ada · Ada, Dee → Ben
     posts   5001 Ada 09:00 · 5002 Ben 14:00 · 5003 Ada 20:00 (all originals)
     viewers 5001 Ben, Chen, Dee · 5002 Ada, Dee · 5003 Chen (21:00), Ben (11 Mar 07:55)
     likes   5001 Ben 11:00 (event sent twice), Chen 15:00, Dee 11 Mar 10:00 (25 h: out)
             5002 Ada 16:00 · 5003 Ben 11 Mar 08:00 (12 h: in)
     → DAP = 2 (COUNT(*) = 3) · like_rate_24h 5001 0.67, 5002 0.50, 5003 0.50
   Change: Chen switches 5001 like → love at 18:00; Ben removes his at 19:00
     → ever reacted within 24 h 2/3 = 0.67 · still reacting at 24 h 1/3 = 0.33 */

import { fmt } from '../db/learn-cards.js';

const sql = (code) => `<pre><code>${code}</code></pre>`;

export const caseSocialFeedLesson = {
  id: 'case-social-feed',
  title: 'Case: Social Feed & Likes',
  group: 'Interview Case Studies',
  summary: 'A full mock of the Meta-style data-engineering round: clarify the prompt, model users, posts, follows and likes (with the junction keys that make them idempotent), choose push or pull for the feed, declare the grain of the engagement facts, write the SQL for daily active posters and the 24-hour like-rate, then handle a celebrity hot key and likes turning into reactions.',
  minutes: 16,
  level: 'advanced',
  metrics: ['sfrStage', 'tables', 'grain', 'sfrResult'],
  legend: [],
  goals: [
    { text: 'Turn the prompt into agreed definitions with five clarifying questions', step: 0 },
    { text: 'Name the entities, cardinalities and access patterns', step: 1 },
    { text: 'Junction tables with composite keys: follows and likes', step: 2 },
    { text: 'Fan-out on write vs on read for the home feed', step: 3 },
    { text: 'Engagement facts at a declared grain, partitioned by date', step: 4 },
    { text: 'Daily active posters: COUNT(DISTINCT), the day boundary', step: 5 },
    { text: 'Like-rate in the first 24 hours: per-post windows, distinct viewers', step: 6 },
    { text: 'Celebrity hot keys: hybrid fan-out, sharded counters', step: 7 },
    { text: 'Reactions and unlikes: current state plus an event log', step: 8 },
  ],

  check: {
    q: `Post <code>5003</code> was created at 20:00 UTC on 10 March. Chen viewed it at 21:00; Ben viewed it at 07:55 and liked it at 08:00 on 11 March. A colleague joins events to posts <code>ON e.post_id = p.post_id AND e.event_date = p.created_date</code>. What does their query report for 5003?`,
    answer: 1,
    options: [
      { text: '0.50, the same as the correct query, because both events are within 24 hours', why: 'The 24-hour rule is not in their join: the join keeps only events dated 10 March, so Ben’s view and like on 11 March never reach the count.' },
      { text: '0 likers ÷ 1 viewer = 0: Ben’s view and like fall on 11 March', why: 'Right. A calendar-day join cuts every post’s window at midnight UTC. Only Chen’s 21:00 view survives, so 5003 reports 0 instead of 1 ÷ 2 = 0.50. The window must be created_at to created_at + 24 h.' },
      { text: 'NULL, because the LEFT JOIN finds no events for 5003 at all', why: 'Chen’s view at 21:00 on 10 March matches the date condition, so the post has one joined row and a viewer count of 1, not zero rows.' },
      { text: '1.00, because Ben’s like is counted but his view is not', why: 'Both of Ben’s events are on 11 March, so the date condition drops both of them together; the like is not kept without the view.' },
    ],
  },

  steps: [
    { // 0 — SETUP / prompt & clarify
      chapter: 'setup', short: 'Clarify',
      title: 'The prompt, and five questions before any table',
      body: [
        `The interviewer says: <em>“Design the data model for posts, follows and likes, then compute daily active posters and the like-rate per post in its first 24 hours.”</em> Two metric names, zero definitions. The first few minutes decide whether your SQL can be right, so ask before you draw.`,
        `Ask about <b>scale</b> (we agree on 1B daily users, 100M posts a day, and a few accounts with 40M+ followers), <b>what counts as posting</b> (original posts only; reshares and comments do not; a post deleted later still counted that day), the <b>like-rate denominator</b> (distinct users who liked ÷ distinct users who viewed, both within 24 hours of posting), the <b>day boundary</b> (the UTC day, since this is one global number), and <b>freshness</b> (the feed and like counts are live; the metrics come from a daily table).`,
        `Write the agreed answers on the board. From now on every table and every query is checked against them, and so are you.`,
      ],
      callout: { kind: 'tip', text: 'Turn each metric name into a definition with a numerator, a denominator, a time window and a time zone before you draw anything.' },
      aside: [
        { kind: 'interview', text: `The interviewer is checking whether you notice ambiguity. “Like-rate” could mean likes ÷ followers, likes ÷ impressions, or likers ÷ viewers; a strong candidate lists two options, picks one, and says why (viewers measure response to what people actually saw). Weak candidates start typing <code>CREATE TABLE</code>.` },
        { kind: 'practice', text: `Keep the questions short and offer a default with each one (“I’ll assume UTC days unless you want local”). Interviewers prefer a candidate who proposes and moves on over one who waits for every answer.` },
      ],
      metrics: { sfrStage: 'clarify', tables: 0, grain: 'not yet', sfrResult: '5 definitions agreed' },
      beats: [
        { say: 'The prompt names two metrics and defines neither.', show: ['#prompt-1', '#prompt-2', 'The prompt'], para: 0,
          fx: [{ pulse: ['#prompt-1', '#prompt-2'] }] },
        { say: 'Scale first: 1B daily users, 100M posts a day, a few accounts with 40M+ followers.', show: ['#q-scale', '#a-scale'], para: 1,
          fx: [{ fly: ['#q-scale', '#a-scale'], kind: 'read' }, { tag: ['#a-scale', 'hot keys ahead'], tone: 'warn', at: 600 }] },
        { say: 'Original posts count; reshares and comments do not.', show: ['#q-poster', '#a-poster'], para: 1,
          fx: [{ fly: ['#q-poster', '#a-poster'], kind: 'read' }] },
        { say: 'The like-rate denominator is distinct viewers within 24 hours of posting.', show: ['#q-denom', '#a-denom'], para: 1,
          fx: [{ fly: ['#q-denom', '#a-denom'], kind: 'read' }, { pulse: '#a-denom', tone: 'good', at: 600 }] },
        { say: 'The day is the UTC day, and metrics can be a daily table.', show: ['#q-day', '#a-day', '#q-fresh', '#a-fresh'], para: 1,
          fx: [{ fly: ['#q-day', '#a-day'], kind: 'read' }, { fly: ['#q-fresh', '#a-fresh'], kind: 'read', at: 500 }] },
        { say: 'Say them out loud and write them down: they are the spec you will be graded against.', show: ['say each assumption'], para: 2,
          fx: [{ pulse: 'say each assumption', tone: 'good' }] },
      ],
      scene: { view: 'prompt', note: 'The prompt, five clarifying questions, and the assumptions agreed with the interviewer.' },
    },

    { // 1 — SETUP / entities & access patterns
      chapter: 'setup', short: 'Entities',
      title: 'Entities, cardinality and access patterns',
      body: [
        `Four nouns: <b>users</b>, <b>posts</b>, <b>follows</b> and <b>likes</b>. A user writes many posts (1 : N). Follows relate users to users and likes relate users to posts; both are <span class="term">many-to-many</span>, so each becomes its own table, a <em>junction</em>, rather than a list stored on the user or the post.`,
        `Then list the <b>access patterns</b>, because they drive the physical design. Writes: create a post, follow or unfollow, like or unlike (a double tap must not count twice). Reads: the <b>home feed</b> (the newest posts from everyone I follow, opened billions of times a day), a post’s like count and “did I like this?”. Batch: the daily metrics, which scan whole days.`,
        `The feed read dwarfs every write. The follow graph is skewed (most users have hundreds of followers, a few have tens of millions), and that skew drives the scale discussion later.`,
      ],
      callout: { kind: 'insight', text: 'Name the read/write ratio and the skew out loud. “Reads dominate and the follow graph is skewed” justifies most of the decisions that follow.' },
      aside: [
        { kind: 'interview', text: `A strong answer draws the boxes and immediately writes the access patterns next to them, tagged read or write and hot or cold. That tells the interviewer you design from queries, not from nouns alone, which is the point of the <em>Query-First Design</em> lesson.` },
      ],
      changes: ['+ users', '+ posts (1 : N from users)', '+ follows (user N : M user)', '+ likes (user N : M post)'],
      metrics: { sfrStage: 'entities', tables: 4, grain: 'not yet', sfrResult: '6 access patterns' },
      beats: [
        { say: 'A user writes many posts: one to many.', show: ['users', 'posts', '1 : N'], para: 0,
          fx: [{ draw: ['users', 'posts'] }, { pulse: 'posts.author_id', at: 500 }] },
        { say: 'Follows relate users to users: many to many, so it gets its own table.', show: ['users', 'follows', 'follows: user → user'], para: 0,
          fx: [{ pulse: ['follows.follower_id', 'follows.followee_id'] }, { tag: ['follows', 'junction'], tone: 'info', at: 500 }] },
        { say: 'Likes relate users to posts: another junction.', show: ['users', 'posts', 'likes', 'likes: user × post'], para: 0,
          fx: [{ pulse: ['likes.post_id', 'likes.user_id'] }, { tag: ['likes', 'junction'], tone: 'info', at: 500 }] },
        { say: 'Writes: create a post, follow, and like, which must be idempotent.', show: ['#ap-post', '#ap-follow', '#ap-like'], para: 1,
          fx: [{ sweep: ['#ap-post', '#ap-follow', '#ap-like'] }] },
        { say: 'Reads: the home feed is the hot path, plus counts and “did I like it?”.', show: ['#ap-feed', '#ap-count'], para: 1,
          fx: [{ pulse: '#ap-feed', tone: 'warn' }, { tag: ['#ap-feed', 'hot path'], tone: 'warn', at: 400 }, { pulse: '#ap-count', at: 700 }] },
        { say: 'Batch: the metrics scan whole days, so they belong in the warehouse.', show: ['#ap-metric'], para: 2,
          fx: [{ pulse: '#ap-metric' }] },
      ],
      scene: { view: 'entities', note: 'users, posts, follows and likes with cardinality, and six access patterns tagged W / R / B.' },
    },

    { // 2 — SOLUTION / OLTP schema
      chapter: 'solution', short: 'OLTP schema',
      title: 'The OLTP tables: junctions carry the rules',
      body: [
        `<code>users</code> and <code>posts</code> are plain entity tables keyed by 64-bit ids (see the ID Generation lesson for time-sortable ids). <code>posts.deleted_at</code> makes deletion a soft delete, so yesterday’s metrics do not change when a post is removed. <code>users.follower_count</code> is a cached counter, updated with each follow, so profile pages do not count rows.`,
        `The two decisions that matter are the junction keys. <code>follows</code> has <b>PRIMARY KEY (follower_id, followee_id)</b>: you cannot follow someone twice, and “who do I follow?” is a range scan on the key prefix. A second index on <b>(followee_id, follower_id)</b> answers “who follows me?”, which fan-out needs.`,
        `<code>likes</code> has <b>PRIMARY KEY (post_id, user_id)</b>: one like per user per post. A retried tap becomes a no-op instead of a second like:`
          + sql(`INSERT INTO likes (post_id, user_id, created_at)
VALUES (5001, 102, now())
ON CONFLICT (post_id, user_id) DO NOTHING;`)
          + `Unlike is a <code>DELETE</code> by the same key. An index on <code>posts (author_id, created_at DESC)</code> serves “Ada’s latest posts”.`,
      ],
      callout: { kind: 'insight', text: 'A composite primary key on a junction table is a business rule: one follow per pair, one like per user and post. It also makes retries safe.' },
      aside: [
        { kind: 'interview', text: `Interviewers often ask “what stops a user liking twice?” The answer they want is a constraint, not application code: the composite key plus <code>ON CONFLICT DO NOTHING</code> (Postgres) or a conditional put (DynamoDB <code>attribute_not_exists</code>). Then mention that the count is maintained separately, because <code>COUNT(*)</code> over likes on every page view does not scale.` },
        { kind: 'gotcha', text: `Do not store followers as an array column on users. A 40M-element array is rewritten on every follow, cannot be indexed both ways, and turns unfollow into a read-modify-write race.` },
      ],
      changes: ['+ PK follows (follower_id, followee_id)', '+ index follows (followee_id, follower_id)', '+ PK likes (post_id, user_id)', '+ index posts (author_id, created_at)'],
      metrics: { sfrStage: 'OLTP schema', tables: 4, grain: 'one row per entity', sfrResult: 'likes are idempotent' },
      beats: [
        { say: 'users and posts are entity tables; posts.author_id points at the author.', show: ['users', 'posts'], para: 0,
          fx: [{ fly: ['users.user_id', 'posts.author_id'], kind: 'read', label: '101' }, { pulse: 'posts.deleted_at', at: 700 }, { tag: ['posts.deleted_at', 'soft delete'], tone: 'info', at: 900 }] },
        { say: 'follows is keyed by (follower_id, followee_id): one follow per pair.', show: ['follows', 'PK (follower, followee)'], para: 1,
          fx: [{ lock: 'follows', label: 'PK' }, { pulse: 'PK (follower, followee)', at: 400 }] },
        { say: 'A second index on (followee_id, follower_id) answers “who follows Ada?”.', show: ['follows', 'index (followee_id, follower_id)'], para: 1,
          fx: [{ pulse: '+ index (followee_id' }, { pulse: 'follows.followee_id', at: 400 }, { tag: ['follows', 'Ada: 3 followers'], tone: 'info', at: 600 }] },
        { say: 'likes is keyed by (post_id, user_id): Ben’s retried like on 5001 is a no-op.', show: ['likes', 'PK (post_id, user_id)'], para: 2,
          fx: [{ fly: ['users', 'likes.user_id'], kind: 'write', label: '5001 · 102' }, { fly: ['users', 'likes.user_id'], kind: 'bad', label: 'again', at: 900 }, { tag: ['likes', 'conflict → no-op'], tone: 'good', at: 1700 }] },
        { say: 'An index on posts (author_id, created_at) serves “Ada’s latest posts”.', show: ['posts', 'index posts (author_id'], para: 2,
          fx: [{ pulse: 'index posts (author_id' }, { pulse: ['posts.author_id', 'posts.created_at'], at: 400 }] },
      ],
      scene: { view: 'oltp', note: 'users, posts, follows and likes; the junctions’ composite keys make follows and likes idempotent.' },
    },

    { // 3 — TRADE-OFF / feed fan-out
      chapter: 'tradeoff', short: 'Feed fan-out',
      title: 'The feed: fan-out on write or on read?',
      body: [
        `The home feed is the hot read. <span class="term">Fan-out on write</span> (push): when Ada publishes 5003, copy its id into a precomputed feed for each of her 3 followers, Ben, Chen and Dee, in a store keyed by <code>(user_id, post_time)</code>. Opening the feed is then one key lookup. The price is paid on write: one feed row per follower, for every post.`,
        `<span class="term">Fan-out on read</span> (pull): store only the post. When Ben opens his feed, look up who he follows (Ada), fetch their recent posts, then merge and rank. Writes are cheap, but every feed open gathers from every followee, and a user following 2,000 accounts makes that expensive.`,
        `Most large feeds are <b>hybrid</b>: push for ordinary authors, pull for accounts with huge followings, merged at read time. That is the curveball in step 7; the Hot-Key Handling lesson covers the general pattern.`,
      ],
      callout: { kind: 'tip', text: 'Push moves work from read time to write time, pull does the reverse. Choose by the read/write ratio and the follower skew, and say which way the hybrid splits.' },
      aside: [
        { kind: 'interview', text: `In a data-modeling round, keep this to two minutes: name both, give the trade-off in one sentence each, propose the hybrid, and return to the data model. The interviewer wants to see that you know the feed is a <em>materialized view</em> of follows × posts, not a system-design deep dive.` },
        { kind: 'practice', text: `A pushed feed is usually a capped list per user (for example the latest 500 ids) in a key-value or wide-column store. It is a cache that can be rebuilt from <code>follows</code> and <code>posts</code>, so it never becomes the source of truth.` },
      ],
      changes: ['+ feed store (user_id, post_time) → post_id (derived, rebuildable)'],
      metrics: { sfrStage: 'feed design', tables: '4 + feed cache', grain: 'one row per follower per post', sfrResult: 'Ada’s post: 3 feed rows' },
      beats: [
        { say: 'Push: Ada publishes 5003 and its id is copied into each follower’s feed.', show: ['#push-post', '#feed-102', '#feed-103', '#feed-104', 'Fan-out on write'], para: 0,
          fx: [{ fly: ['#push-post', '#feed-102'], kind: 'write', label: '5003' }, { fly: ['#push-post', '#feed-103'], kind: 'write', label: '5003', at: 250 }, { fly: ['#push-post', '#feed-104'], kind: 'write', label: '5003', at: 500 }] },
        { say: 'Reads are then one lookup; writes cost one row per follower, every post.', show: ['#push-pro', '#push-con'], para: 0,
          fx: [{ pulse: '#push-pro', tone: 'good' }, { pulse: '#push-con', tone: 'bad', at: 500 }] },
        { say: 'Pull: Ben opens his feed, finds he follows Ada, and fetches her posts.', show: ['#r-ben', '#r-follows', '#r-posts', 'Fan-out on read'], para: 1,
          fx: [{ fly: ['#r-ben', '#r-follows'], kind: 'read' }, { fly: ['#r-follows', '#r-posts'], kind: 'read', at: 500 }] },
        { say: 'Then merges and ranks them, on every open.', show: ['#r-posts', '#r-merge', '#pull-pro', '#pull-con'], para: 1,
          fx: [{ fly: ['#r-posts', '#r-merge'], kind: 'read', label: '5003, 5001' }, { pulse: '#pull-con', tone: 'bad', at: 700 }] },
        { say: 'The usual answer is hybrid: push for most, pull for accounts with huge followings.', show: ['hybrid: push for most'], para: 2,
          fx: [{ pulse: 'hybrid: push for most', tone: 'good' }] },
      ],
      scene: { view: 'feed', note: 'Push copies Ada’s post into three feeds on write; pull merges followees’ posts when Ben opens his feed.' },
    },

    { // 4 — SOLUTION / analytics model
      chapter: 'solution', short: 'Facts & grain',
      title: 'The analytics model: declare the grain',
      body: [
        `The metrics come from the warehouse, not the OLTP tables. The OLTP <code>likes</code> table only knows current state (an unlike deletes the row) and has no views at all. So the app also emits <b>events</b>, landed in <code>fct_engagement</code>: a <span class="term">transaction fact</span> with the grain <b>one row per engagement event</b> (a view or a like, by one user on one post at one time).`,
        `<code>fct_post</code> is a second transaction fact at <b>one row per post</b>, carrying <code>author_id</code>, <code>post_type</code> and <code>created_at</code> with its UTC <code>created_date</code>; it doubles as the post dimension. <code>dim_user</code> holds descriptive attributes: country as SCD type 1 (overwrite), and follower band as SCD type 2 so a past report can slice by the band a user had then. <code>author_id</code> is copied onto each event so author-level questions need no join.`,
        `Partition <code>fct_engagement</code> by <code>event_date</code> and cluster by <code>post_id</code>, so a 24-hour-window query reads two daily partitions. A rollup, <code>agg_post_24h</code> (one row per post), is filled once each post’s window has closed, plus an allowance for late events.`,
      ],
      callout: { kind: 'insight', text: 'Say the grain as a sentence: “one row per engagement event”. Every later COUNT and SUM is only right if everyone agrees what a row is.' },
      aside: [
        { kind: 'interview', text: `Expect “why not just query the likes table?” Strong answer: OLTP holds current state only (unlikes delete rows), has no impressions, and analytic scans would hurt the serving database. Events are append-only history; see the Event Tracking Schema lesson for the envelope (event_id, ts, actor, object, action).` },
        { kind: 'practice', text: `BigQuery: <code>PARTITION BY event_date CLUSTER BY post_id</code>; Snowflake: a clustering key on <code>(event_date, post_id)</code>. Deduplicate on <code>event_id</code> at load (MERGE or QUALIFY ROW_NUMBER) so client retries do not land twice; see Late-Arriving &amp; Idempotent Loads.` },
      ],
      changes: ['+ fct_engagement (one row per event)', '+ fct_post (one row per post)', '+ dim_user (SCD 1 / SCD 2)', '+ agg_post_24h (one row per post)'],
      metrics: { sfrStage: 'warehouse', tables: '2 facts + 1 dim', grain: 'one row per event', sfrResult: 'grain declared' },
      beats: [
        { say: 'fct_engagement: one row per engagement event, a view or a like.', show: ['fct_engagement'], para: 0,
          fx: [{ pulse: ['fct_engagement.event_id', 'fct_engagement.action'] }, { tag: ['fct_engagement', 'transaction fact'], tone: 'info', at: 500 }] },
        { say: 'fct_post: one row per post, with its UTC created_date.', show: ['fct_post', 'fct_engagement'], para: 1,
          fx: [{ fly: ['fct_post.post_id', 'fct_engagement.post_id'], kind: 'read' }, { pulse: 'fct_post.created_date', at: 600 }] },
        { say: 'dim_user: country overwritten (SCD 1), follower band versioned (SCD 2).', show: ['dim_user'], para: 1,
          fx: [{ fly: ['dim_user.user_id', 'fct_engagement.actor_id'], kind: 'read' }, { tag: ['dim_user.follower_band', 'v1, v2'], tone: 'info', at: 600 }] },
        { say: 'Partition by event_date, cluster by post_id: a 24-hour window reads two partitions.', show: ['fct_engagement.event_date', 'partition by event_date'], para: 2,
          fx: [{ pulse: 'fct_engagement.event_date' }, { pulse: 'partition by event_date', at: 400 }] },
        { say: 'agg_post_24h rolls each post up once its window closes.', show: ['agg_post_24h', 'per post, 24 h', 'one row per post'], para: 2,
          fx: [{ fly: ['fct_engagement', 'agg_post_24h'], kind: 'flush', label: 'per post' }, { pulse: 'agg_post_24h.like_rate_24h', at: 800 }] },
      ],
      scene: { view: 'star', note: 'fct_engagement (one row per event) and fct_post (one row per post), dim_user, and the per-post rollup agg_post_24h.' },
    },

    { // 5 — TECHNIQUE / metric 1: DAP
      chapter: 'technique', short: 'Metric 1: DAP',
      title: 'Daily active posters',
      body: [
        `<b>Definition</b> (from step 0): the number of distinct users who created at least one original post during the UTC day. On 10 March, Ada posted 5001 and 5003 and Ben posted 5002; Chen and Dee posted nothing.`
          + sql(`SELECT created_date AS day,
       COUNT(DISTINCT author_id) AS dap
FROM fct_post
WHERE created_date = '2026-03-10'
  AND post_type = 'original'
GROUP BY day;
-- day 2026-03-10, dap 2`),
        `<b>The trap</b>: <code>COUNT(*)</code> returns 3. It counts posts, not posters. The second trap is adding days up: DAP on Monday plus DAP on Tuesday is not the number of weekly posters, because Ada counts on both days. Distinct counts are not additive; a weekly or 28-day figure needs its own distinct count, or a cumulative per-user table (see the Active Users lesson).`,
        `Deleted posts stay in, as agreed: posting happened. The UTC day comes from <code>created_date</code>, computed once at load, so no query re-derives it differently.`,
      ],
      callout: { kind: 'warn', text: 'Daily active anything is COUNT(DISTINCT user). It cannot be summed across days or segments; recompute it for each window.' },
      aside: [
        { kind: 'interview', text: `Say the definition before the SQL, then name the trap yourself: “COUNT(*) would give posts, so I use COUNT(DISTINCT author_id).” Interviewers then often ask for 7-day posters or for posters by country; the strong answer recomputes the distinct count over the window instead of summing daily values.` },
        { kind: 'gotcha', text: `At billions of rows, exact <code>COUNT(DISTINCT)</code> is costly. BigQuery’s <code>APPROX_COUNT_DISTINCT</code> (HyperLogLog++) has about 1% error; say whether the dashboard can accept that, and keep exact counts for anything finance or experiments depend on.` },
      ],
      metrics: { sfrStage: 'metric 1', tables: '2 facts + 1 dim', grain: 'one row per post', sfrResult: 'DAP = 2' },
      beats: [
        { say: 'Three original posts on 10 March: 5001, 5002, 5003.', show: ['#p-5001', '#p-5002', '#p-5003', '#t-5001', '#t-5002', '#t-5003'], para: 0,
          fx: [{ sweep: ['#p-5001', '#p-5002', '#p-5003'] }] },
        { say: 'Their authors: Ada, Ben, Ada.', show: ['#a-5001', '#a-5002', '#a-5003'], para: 0,
          fx: [{ sweep: ['#a-5001', '#a-5002', '#a-5003'] }, { tag: ['#a-5003', 'Ada again'], tone: 'warn', at: 800 }] },
        { say: 'COUNT(*) gives 3: that counts posts, not posters.', show: ['#res-count'], para: 1,
          fx: [{ pulse: '#res-count', tone: 'bad' }, { cross: '#res-count', at: 500 }] },
        { say: 'COUNT(DISTINCT author_id) collapses Ada’s two posts: 2 daily active posters.', show: ['#d-ada', '#d-ben', '#res-distinct', '#a-5001', '#a-5003', '#a-5002'], para: 0,
          fx: [{ fly: ['#a-5001', '#d-ada'], kind: 'read' }, { fly: ['#a-5003', '#d-ada'], kind: 'read', at: 300 }, { fly: ['#a-5002', '#d-ben'], kind: 'read', at: 600 }, { pulse: '#res-distinct', tone: 'good', at: 1100 }] },
        { say: 'The day is the agreed UTC day; Chen and Dee did not post.', show: ['day = created_date', 'Chen and Dee posted nothing'], para: 2,
          fx: [{ pulse: 'day = created_date' }, { pulse: 'Chen and Dee posted nothing', at: 400 }] },
      ],
      scene: { view: 'dap', note: 'Three posts by two authors on 10 March: COUNT(*) = 3, COUNT(DISTINCT author_id) = 2.' },
      task: { kind: 'sql', title: 'Daily active posters, 9 to 11 March',
        prompt: `<code>fct_post</code> has one row per post, with its UTC <code>created_date</code> and a <code>post_type</code> of <code>'original'</code> or <code>'reshare'</code>. Users: 101 Ada, 102 Ben, 103 Chen, 104 Dee. Return <b>one row per day from 9 to 11 March 2026</b>, columns <code>day</code> and <code>dap</code> (distinct users with at least one <b>original</b> post that day), ordered by <code>day</code>. Queries run on SQLite in your browser (SQLite dialect).`,
        setup: `CREATE TABLE fct_post (post_id INTEGER PRIMARY KEY, author_id INTEGER, post_type TEXT, created_at TEXT, created_date TEXT);
INSERT INTO fct_post VALUES
 (4901, 103, 'original', '2026-03-09 08:00:00', '2026-03-09'),
 (4902, 103, 'original', '2026-03-09 12:30:00', '2026-03-09'),
 (4903, 104, 'reshare',  '2026-03-09 18:00:00', '2026-03-09'),
 (4904, 102, 'original', '2026-03-09 22:15:00', '2026-03-09'),
 (5001, 101, 'original', '2026-03-10 09:00:00', '2026-03-10'),
 (5002, 102, 'original', '2026-03-10 14:00:00', '2026-03-10'),
 (5003, 101, 'original', '2026-03-10 20:00:00', '2026-03-10'),
 (5004, 102, 'reshare',  '2026-03-10 21:00:00', '2026-03-10'),
 (5005, 104, 'original', '2026-03-11 08:00:00', '2026-03-11'),
 (5006, 101, 'reshare',  '2026-03-11 09:30:00', '2026-03-11'),
 (5007, 104, 'original', '2026-03-11 13:00:00', '2026-03-11'),
 (5008, 103, 'reshare',  '2026-03-11 17:45:00', '2026-03-11'),
 (5009, 102, 'original', '2026-03-12 00:10:00', '2026-03-12');`,
        tables: ['fct_post'],
        starter: `SELECT created_date AS day,
  COUNT(*) AS dap
FROM fct_post
GROUP BY created_date
ORDER BY day;`,
        solution: `SELECT created_date AS day,
  COUNT(DISTINCT author_id) AS dap
FROM fct_post
WHERE created_date BETWEEN '2026-03-09' AND '2026-03-11'
  AND post_type = 'original'
GROUP BY created_date
ORDER BY day;`,
        ordered: true,
        hints: [
          'Two filters: the three days, and <code>post_type = \'original\'</code>. Reshares are not posting.',
          '<code>COUNT(*)</code> counts posts. Chen posted twice on 9 March and Ada twice on 10 March; count distinct <code>author_id</code>.',
        ],
        explain: `The answer is 2, 2, 1. <code>COUNT(*)</code> gives 3, 3, 2 (posts, not posters), and leaving reshares in gives 3, 2, 3: Dee’s and Chen’s reshares are not original posts. Note that 2 + 2 + 1 = 5 is not the number of people who posted in those three days (Chen, Ben, Ada and Dee: 4); a 3-day figure needs its own distinct count.` },
    },

    { // 6 — TECHNIQUE / metric 2: like-rate 24h
      chapter: 'technique', short: 'Metric 2: rate',
      title: 'Like-rate in each post’s first 24 hours',
      body: [
        `<b>Definition</b>: for each post, distinct users who liked it ÷ distinct users who viewed it, counting only events from <code>created_at</code> to <code>created_at + 24 h</code>. Each post has its own window. Post 5001 (09:00) was viewed by Ben, Chen and Dee and liked by Ben and Chen: 2 ÷ 3 = 0.67. Dee liked it at 10:00 the next day, 25 hours in: outside. Post 5002: Ada liked, Ada and Dee viewed: 0.50. Post 5003 (20:00): Chen viewed at 21:00; Ben viewed at 07:55 and liked at 08:00 on 11 March, 12 hours in: 1 ÷ 2 = 0.50.`,
        sql(`WITH e AS (
  SELECT post_id, actor_id, action, event_ts
  FROM fct_engagement
  WHERE event_date BETWEEN '2026-03-10'
                       AND '2026-03-11')
SELECT p.post_id,
  SAFE_DIVIDE(
    COUNT(DISTINCT IF(e.action = 'like',
                      e.actor_id, NULL)),
    COUNT(DISTINCT IF(e.action = 'view',
                      e.actor_id, NULL))
  ) AS like_rate_24h
FROM fct_post p
LEFT JOIN e
  ON e.post_id = p.post_id
 AND e.event_ts >= p.created_at
 AND e.event_ts &lt; TIMESTAMP_ADD(p.created_at,
                                INTERVAL 24 HOUR)
WHERE p.created_date = '2026-03-10'
GROUP BY p.post_id;
-- 5001 0.67 · 5002 0.50 · 5003 0.50`),
        `<b>The traps</b>. The window is per post, so joining on the calendar date would lose Ben’s view and like on 5003. Ben’s client sent his like on 5001 twice; <code>COUNT(DISTINCT actor_id)</code> absorbs the retry. The time conditions sit in the <code>ON</code> clause of a <code>LEFT JOIN</code>, so a post nobody liked returns 0 instead of vanishing. The event scan covers the two days a 10 March window can touch, so the partition filter still applies.`,
      ],
      callout: { kind: 'warn', text: 'A “first N hours” metric needs a per-row window (created_at to created_at + N h), not a calendar-day filter, and it cannot be final until N hours plus late data have passed.' },
      aside: [
        { kind: 'gotcha', text: `Some likes have no view event (a like from a notification, or a lost impression), and the rate can exceed 1. Decide with the interviewer: count a like as an implicit view (<code>action IN ('view','like')</code> in the denominator), or report the gap as a data-quality check.` },
        { kind: 'interview', text: `The follow-up is usually “when can this number be published?” Strong answer: a post’s 24-hour rate is final at <code>created_at + 24 h</code> plus a lateness allowance, so 10 March’s posts are complete on 12 March. That is why <code>agg_post_24h</code> has a <code>closed_at</code> column.` },
      ],
      changes: ['~ window: created_at ≤ event_ts < created_at + 24 h', '~ denominator: COUNT(DISTINCT viewers)'],
      metrics: { sfrStage: 'metric 2', tables: '2 facts + 1 dim', grain: 'one row per post', sfrResult: '0.67 · 0.50 · 0.50' },
      beats: [
        { say: 'Each post gets its own 24-hour window, starting at its own creation time.', show: ['#win-5001', '#win-5002', '#win-5003', '#p-5001', '#p-5002', '#p-5003', '#legend'], para: 0,
          fx: [{ sweep: ['#win-5001', '#win-5002', '#win-5003'] }] },
        { say: '5001: Ben and Chen like inside the window; Dee likes 25 hours in, outside.', show: ['#row-5001', '#win-5001', '#l-5001-ben', '#l-5001-chen', '#l-5001-dee', '#n-5001-ben', '#n-5001-chen', '#n-5001-dee'], para: 0,
          fx: [{ pulse: ['#l-5001-ben', '#l-5001-chen'], tone: 'good' }, { cross: '#l-5001-dee', at: 600 }, { tag: ['#l-5001-dee', '25 h'], tone: 'bad', at: 800 }] },
        { say: 'Ben’s like on 5001 arrived twice; the distinct count keeps one: 2 likers ÷ 3 viewers = 0.67.', show: ['#l-5001-ben', '#r-5001', 'COUNT(DISTINCT actor_id)'], para: 2,
          fx: [{ tag: ['#l-5001-ben', 'sent twice'], tone: 'warn' }, { pulse: 'COUNT(DISTINCT actor_id)', at: 500 }, { pulse: '#r-5001', tone: 'good', at: 900 }] },
        { say: '5002: Ada likes at 16:00, Ada and Dee viewed: 0.50.', show: ['#row-5002', '#win-5002', '#l-5002-ada', '#n-5002-ada', '#r-5002'], para: 0,
          fx: [{ pulse: '#l-5002-ada', tone: 'good' }, { pulse: '#r-5002', at: 500 }] },
        { say: '5003: Ben likes at 08:00 on 11 March, after midnight but 12 hours in: it counts.', show: ['#row-5003', '#win-5003', '#l-5003-ben', '#n-5003-ben', '#midnight', '#r-5003'], para: 2,
          fx: [{ pulse: '#midnight', tone: 'warn' }, { pulse: '#l-5003-ben', tone: 'good', at: 500 }, { tag: ['#l-5003-ben', '12 h'], tone: 'good', at: 700 }] },
        { say: 'Window per post, LEFT JOIN for zero-like posts, distinct viewers below the line.', show: ['window = created_at + 24 h', 'LEFT JOIN keeps posts', 'denominator: distinct viewers'], para: 2,
          fx: [{ sweep: ['window = created_at + 24 h', 'LEFT JOIN keeps posts', 'denominator: distinct viewers'] }] },
      ],
      scene: { view: 'likerate', note: 'Per-post 24-hour windows: 5001 = 2 ÷ 3, 5002 = 1 ÷ 2, 5003 = 1 ÷ 2 (Ben’s like after midnight still counts).' },
      task: { kind: 'sql', title: 'Like-rate in each post’s first 24 hours',
        prompt: `For each post created on <b>10 March 2026</b> (UTC), return <code>post_id</code> and <code>like_rate_24h</code> = distinct users who liked it ÷ distinct users who viewed it, counting only events with <code>created_at ≤ event_ts &lt; created_at + 24 hours</code>. One row per post, <b>including posts nobody liked</b> (rate 0), ordered by <code>post_id</code>. Timestamps are UTC text; <code>datetime(created_at, '+24 hours')</code> gives the end of a post’s window.`,
        setup: `CREATE TABLE fct_post (post_id INTEGER PRIMARY KEY, author_id INTEGER, post_type TEXT, created_at TEXT, created_date TEXT);
INSERT INTO fct_post VALUES
 (4904, 102, 'original', '2026-03-09 22:15:00', '2026-03-09'),
 (5001, 101, 'original', '2026-03-10 09:00:00', '2026-03-10'),
 (5002, 102, 'original', '2026-03-10 14:00:00', '2026-03-10'),
 (5003, 101, 'original', '2026-03-10 20:00:00', '2026-03-10'),
 (5004, 102, 'reshare',  '2026-03-10 21:00:00', '2026-03-10');
CREATE TABLE fct_engagement (event_id TEXT PRIMARY KEY, post_id INTEGER, actor_id INTEGER, author_id INTEGER, action TEXT, event_ts TEXT, event_date TEXT);
INSERT INTO fct_engagement VALUES
 ('e01', 4904, 101, 102, 'view', '2026-03-10 07:00:00', '2026-03-10'),
 ('e02', 4904, 101, 102, 'like', '2026-03-10 07:01:00', '2026-03-10'),
 ('e03', 5001, 102, 101, 'view', '2026-03-10 10:30:00', '2026-03-10'),
 ('e04', 5001, 102, 101, 'like', '2026-03-10 11:00:00', '2026-03-10'),
 ('e05', 5001, 102, 101, 'like', '2026-03-10 11:00:02', '2026-03-10'),
 ('e06', 5001, 103, 101, 'view', '2026-03-10 14:50:00', '2026-03-10'),
 ('e07', 5001, 103, 101, 'like', '2026-03-10 15:00:00', '2026-03-10'),
 ('e08', 5002, 101, 102, 'view', '2026-03-10 15:50:00', '2026-03-10'),
 ('e09', 5002, 101, 102, 'like', '2026-03-10 16:00:00', '2026-03-10'),
 ('e10', 5002, 104, 102, 'view', '2026-03-10 18:00:00', '2026-03-10'),
 ('e11', 5003, 103, 101, 'view', '2026-03-10 21:00:00', '2026-03-10'),
 ('e12', 5004, 103, 102, 'view', '2026-03-10 21:30:00', '2026-03-10'),
 ('e13', 5001, 104, 101, 'view', '2026-03-10 22:00:00', '2026-03-10'),
 ('e14', 5004, 104, 102, 'view', '2026-03-10 22:10:00', '2026-03-10'),
 ('e15', 5003, 102, 101, 'view', '2026-03-11 07:55:00', '2026-03-11'),
 ('e16', 5003, 102, 101, 'like', '2026-03-11 08:00:00', '2026-03-11'),
 ('e17', 5001, 104, 101, 'like', '2026-03-11 10:00:00', '2026-03-11'),
 ('e18', 5002, 104, 102, 'view', '2026-03-11 16:30:00', '2026-03-11');`,
        tables: ['fct_post', 'fct_engagement'],
        starter: `SELECT p.post_id,
  NULL AS like_rate_24h
FROM fct_post p
WHERE p.created_date = '2026-03-10'
ORDER BY p.post_id;`,
        solution: `SELECT p.post_id,
  1.0 * COUNT(DISTINCT CASE WHEN e.action = 'like' THEN e.actor_id END)
    / NULLIF(COUNT(DISTINCT CASE WHEN e.action = 'view' THEN e.actor_id END), 0)
    AS like_rate_24h
FROM fct_post p
LEFT JOIN fct_engagement e
  ON e.post_id = p.post_id
 AND e.event_ts >= p.created_at
 AND e.event_ts < datetime(p.created_at, '+24 hours')
WHERE p.created_date = '2026-03-10'
GROUP BY p.post_id
ORDER BY p.post_id;`,
        ordered: true,
        hints: [
          'Put the window in the join: <code>e.event_ts &gt;= p.created_at AND e.event_ts &lt; datetime(p.created_at, \'+24 hours\')</code>. Filtering on <code>event_date</code> would cut 5003’s window at midnight.',
          'Count people, not rows: <code>COUNT(DISTINCT CASE WHEN e.action = \'like\' THEN e.actor_id END)</code>, and the same for views.',
          'Use a <code>LEFT JOIN</code> so 5004 (two views, no likes) stays as 0, and multiply by <code>1.0</code> so SQLite does not divide integers.',
        ],
        explain: `0.67, 0.50, 0.50 and 0. Ben’s like on 5001 arrived twice (e04, e05); the distinct count keeps one. Dee’s like at 10:00 on 11 March is 25 hours in, outside 5001’s window. Ben’s view and like on 5003 come after midnight but 12 hours in, so they count; a filter on <code>event_date = '2026-03-10'</code> would give 5003 a rate of 0. And 4904 was created on 9 March, so it is not in the result even though its events fall on 10 March.` },
    },

    { // 7 — NUMBERS / curveball: scale
      chapter: 'numbers', short: 'Hot keys',
      title: 'Curveball: a celebrity with 40 million followers',
      body: [
        `<em>“Nova has 40 million followers and posts ten times a day. What breaks?”</em> First, <b>push fan-out</b>: each of Nova’s posts writes 40,000,000 feed rows, 400 million a day for one account. So use the hybrid: accounts above a follower threshold are not pushed; their recent posts are fetched at read time and merged into each follower’s precomputed feed.`,
        `Second, the <b>like counter</b>. Nova’s post 9001 takes 50,000 likes a second at peak. A single <code>like_count</code> row is one hot key; DynamoDB, for one, caps a partition at about 1,000 writes a second. Split it into <span class="term">sharded counters</span>: write to <code>(post_id, shard = random 0–49)</code>, read the sum of 50 rows (cached for a few seconds). The likes table itself should be distributed by <code>(post_id, user_id)</code> or by user, not by post alone, so one post’s likes do not all land on one partition.`,
        `Third, the <b>warehouse</b>: a <code>GROUP BY post_id</code> sends every event of post 9001 to one worker. Pre-aggregate per post and hour before the final rollup, or salt the hot keys. The pattern is the same everywhere: find the key a celebrity concentrates, and spread it.`,
      ],
      callout: { kind: 'insight', text: 'Skew, not average load, breaks social systems. Name the hot keys (author fan-out, post counter, warehouse group) and spread each one.' },
      calc: {
        title: 'One account, one post: where the load lands',
        intro: 'Push fan-out cost and like-counter shards for a single hot account.',
        inputs: [
          { id: 'f', label: 'Followers', min: 1000, max: 100000000, value: 40000000, log: true, fmt: fmt.big },
          { id: 'p', label: 'Posts per day', min: 1, max: 50, step: 1, value: 10, fmt: fmt.int },
          { id: 'l', label: 'Peak likes per second on one post', min: 100, max: 200000, value: 50000, log: true, fmt: fmt.big },
        ],
        outputs: [
          { label: 'Feed rows per post (push)', value: v => v.f, fmt: fmt.big, tone: v => (v.f > 1e6 ? 'bad' : v.f > 1e5 ? 'warn' : 'good') },
          { label: 'Feed rows per day (push)', value: v => v.f * v.p, fmt: fmt.big },
          { label: 'Fan-out time at 1M rows/s', value: v => v.f / 1e6 * 1000, fmt: fmt.time, tone: v => (v.f / 1e6 > 10 ? 'bad' : v.f / 1e6 > 1 ? 'warn' : 'good') },
          { label: 'Counter shards at 1,000 writes/s each', value: v => Math.max(1, Math.ceil(v.l / 1000)), fmt: fmt.int },
        ],
        bars: {
          title: 'Rows written per day for this account',
          log: true,
          fmt: fmt.big,
          items: v => [
            { label: 'Push to every follower', value: v.f * v.p, tone: v.f * v.p > 1e8 ? 'bad' : 'warn' },
            { label: 'Pull (store the post once)', value: v.p, tone: 'good' },
          ],
        },
        note: v => (v.f > 1e6
          ? `At <b>${fmt.big(v.f)}</b> followers each post means <b>${fmt.big(v.f)}</b> feed writes, ${fmt.time(v.f / 1e6 * 1000)} of a 1M rows/s fleet. Pull this account’s posts at read time.`
          : `At <b>${fmt.big(v.f)}</b> followers push is affordable: ${fmt.big(v.f * v.p)} feed rows a day, and every feed open stays a single lookup.`),
      },
      aside: [
        { kind: 'interview', text: `The interviewer wants the hot key named and spread, with a number. “Nova’s post writes 40M feed rows, so celebrities are pulled; her like counter takes 50k writes a second, so 50 shards at about 1k each.” Then say what it costs: the feed read now merges two sources, and the count is a few seconds stale.` },
        { kind: 'practice', text: `Pick the push threshold from data: plot follower count against fan-out cost and feed-read latency. Accounts can cross the threshold in either direction, so the feed builder checks the author’s band at publish time, not a fixed list.` },
      ],
      changes: ['~ feed: pull for authors above a follower threshold', '+ like_count sharded: (post_id, shard 0–49)', '~ warehouse: pre-aggregate hot keys'],
      metrics: { sfrStage: 'curveball: scale', tables: '+ counter shards', grain: 'one row per post', sfrResult: '40M rows/post → pull' },
      beats: [
        { say: 'Nova has 40M followers: pushing one post writes 40,000,000 feed rows.', show: ['#nova', '#push-40m', '#h-fan'], para: 0,
          fx: [{ fly: ['#nova', '#push-40m'], kind: 'bad', label: '40M' }, { cross: '#push-40m', at: 800 }] },
        { say: 'Instead her posts are pulled at read time and merged into each pushed feed.', show: ['#nova', '#pull-nova', '#feed-merge'], para: 0,
          fx: [{ fly: ['#pull-nova', '#feed-merge'], kind: 'read' }, { pulse: '#feed-merge', tone: 'good', at: 700 }] },
        { say: 'Post 9001 takes 50,000 likes a second; one counter row is one hot key.', show: ['#hot-post', '#one-counter', '#h-like'], para: 1,
          fx: [{ fly: ['#hot-post', '#one-counter'], kind: 'bad', label: '50k/s' }, { cross: '#one-counter', at: 800 }] },
        { say: 'Sharded counters spread the writes over 50 rows; reads sum them, cached.', show: ['#shard-0', '#shard-1', '#shard-2', '#shard-3', '#shard-4', '#sum'], para: 1,
          fx: [{ sweep: ['#shard-0', '#shard-1', '#shard-2', '#shard-4'] }, { fly: ['#shard-4', '#sum'], kind: 'flush', label: 'SUM', at: 900 }] },
        { say: 'In the warehouse one GROUP BY key gets all of 9001’s events: pre-aggregate or salt it.', show: ['#wh', '#skew', '#salt', '#h-wh'], para: 2,
          fx: [{ pulse: '#skew', tone: 'bad' }, { fly: ['#skew', '#salt'], kind: 'compact', at: 500 }, { pulse: '#salt', tone: 'good', at: 1100 }] },
      ],
      scene: { view: 'celebrity', note: 'Three hot keys: Nova’s fan-out (pull instead), post 9001’s counter (50 shards), and the warehouse GROUP BY (pre-aggregate, salt).' },
    },

    { // 8 — TRADE-OFF / curveball: change
      chapter: 'tradeoff', short: 'Reactions',
      title: 'Curveball: likes become reactions, and people unreact',
      body: [
        `<em>“Product is replacing likes with reactions (like, love, haha…), and you can change or remove yours. What changes?”</em> In OLTP, <code>likes</code> becomes <code>reactions</code> with the same key, <code>(post_id, user_id)</code>, plus a <code>reaction</code> column. Changing a reaction is an update of that row; removing it is a delete. One reaction per user per post is still enforced by the key.`,
        `But the row keeps only the current state. On post 5001, Ben reacted “like” at 11:00 and Chen at 15:00; Chen switched to “love” at 18:00, and Ben removed his at 19:00. The row table now says only “Chen: love”. History lives in the <b>event log</b>: <code>fct_engagement</code> gains a <code>reaction</code> column and an <code>unreact</code> action, and old like events map to <code>reaction = 'like'</code>, so the past stays comparable.`,
        `The metric needs a new decision. “Ever reacted within 24 hours” gives 5001 2 ÷ 3 = 0.67; “still reacting at 24 hours” gives 1 ÷ 3 = 0.33. The first measures response; the second measures what stuck. Pick one, name it explicitly (<code>reaction_rate_24h_ever</code>), and publish the unreact rate beside it. Deleted posts follow the same pattern: a soft-delete flag in OLTP, and events that stay in the warehouse until a GDPR erasure (see the Soft Delete, Audit &amp; GDPR lesson).`,
      ],
      callout: { kind: 'tip', text: 'Keep current state in OLTP and every change in an append-only log; then a new definition is a new query, not a lost history.' },
      aside: [
        { kind: 'interview', text: `This tests whether your model absorbs change. Strong answers: the key stays, one column is added (an expand step, see Expand &amp; Contract), the event log already has the history, and the metric gets an explicit new name and a start date. Weak answers drop the old likes data or silently change what “like-rate” means on the dashboard.` },
        { kind: 'gotcha', text: `Do not count reaction <em>events</em>. Chen produced two react events on 5001 and is still one reactor. Count distinct users, and for “still reacting”, take each user’s last event within the window (<code>QUALIFY ROW_NUMBER() OVER (PARTITION BY post_id, actor_id ORDER BY event_ts DESC) = 1</code>).` },
      ],
      changes: ['~ likes → reactions (+ reaction column)', '+ fct_engagement.reaction, action unreact', '+ metric reaction_rate_24h_ever'],
      metrics: { sfrStage: 'curveball: change', tables: '2 facts + 1 dim', grain: 'one row per event', sfrResult: '0.67 ever · 0.33 at 24 h' },
      beats: [
        { say: 'likes becomes reactions: same key, one new column.', show: ['likes', 'reactions', 'rename + add a column'], para: 0,
          fx: [{ fly: ['likes', 'reactions'], kind: 'write' }, { grow: 'reactions.reaction', at: 500 }, { tag: ['reactions.reaction', 'new'], tone: 'info', at: 700 }] },
        { say: 'On 5001, Ben and Chen react “like”; Chen switches to “love” at 18:00.', show: ['reaction log · post 5001'], para: 1,
          fx: [{ sweep: ['reaction log · post 5001.11:00 · Ben (102)', 'reaction log · post 5001.15:00 · Chen (103)', 'reaction log · post 5001.18:00 · Chen (103)'] }] },
        { say: 'Ben removes his at 19:00: the OLTP row is deleted, only Chen’s “love” remains.', show: ['reaction log · post 5001', 'reactions rows now'], para: 1,
          fx: [{ pulse: 'reaction log · post 5001.19:00 · Ben (102)', tone: 'warn' }, { cross: 'reactions rows now.5001 · 102', at: 500 }] },
        { say: 'The log still has every change, and old likes map to reaction = ‘like’.', show: ['reaction log · post 5001', 'log is append-only', 'old like events map'], para: 1,
          fx: [{ pulse: 'log is append-only', tone: 'good' }, { pulse: 'old like events map', at: 500 }] },
        { say: 'Two definitions: ever reacted in 24 h = 0.67, still reacting at 24 h = 0.33.', show: ['#def-ever', '#def-net', 'pick one, name it'], para: 2,
          fx: [{ pulse: '#def-ever', tone: 'good' }, { pulse: '#def-net', tone: 'warn', at: 400 }, { pulse: 'pick one, name it', at: 800 }] },
      ],
      scene: { view: 'reactions', note: 'likes → reactions; the row table keeps the current reaction, the log keeps every change; 0.67 ever vs 0.33 at 24 h.' },
    },

    { // 9 — INSIGHT / quiz
      chapter: 'insight', short: 'Follow-ups',
      title: 'The interviewer’s follow-ups',
      body: [
        `With the model and the SQL on the board, the interviewer probes the decisions one at a time. Each question below comes straight from a choice you made: the distinct count, the per-post window, the fan-out split and the junction key.`,
        `Answer with the tables you drew and the numbers you computed (DAP 2, like-rates 0.67, 0.50 and 0.50, 40 million followers), not in general terms.`,
      ],
      callout: { kind: 'tip', text: 'A good follow-up answer names the table, the column or constraint, and the number that changes.' },
      aside: [
        { kind: 'interview', text: `When you do not know, reason aloud from the model: “likes is keyed by post and user, so a second insert conflicts…”. Interviewers score the reasoning more than the recall.` },
      ],
      quiz: [
        {
          q: `Your daily-active-posters query returns <b>3</b> for 10 March, but the agreed answer is 2. What is the most likely bug?`,
          answer: 1,
          options: [
            { text: 'Deleted posts were included, and they should be excluded', why: 'We agreed deleted posts still count, and none of the three posts was deleted, so excluding them would not move the number.' },
            { text: 'COUNT(*) counts posts; Ada posted twice', why: 'Right. Ada wrote 5001 and 5003 and Ben wrote 5002: three posts, two posters. COUNT(DISTINCT author_id) gives 2.' },
            { text: 'The query used the viewer’s local day instead of UTC', why: 'All three posts are on 10 March in UTC; a time-zone change could move posts between days, but it would not turn two people into three.' },
            { text: 'A join to fct_engagement duplicated the posts', why: 'Possible in general, but a join to events would multiply rows by event counts (far more than 3), and the DAP query needs no join at all.' },
          ],
        },
        {
          q: `Dee liked post <code>5001</code> (created 09:00 on 10 March) at 10:00 on 11 March. Is her like in <code>like_rate_24h</code>?`,
          answer: 2,
          options: [
            { text: 'Yes: she viewed the post within 24 hours, so her later like counts', why: 'The definition counts likes within the window. Her view is inside it, her like is not; viewing first does not extend the window.' },
            { text: 'Yes: the like is on 11 March, which the event scan includes', why: 'The scan reads 10 and 11 March only so partitions are pruned; the per-post time condition still removes events after 09:00 on 11 March.' },
            { text: 'No: it is 25 hours after creation, past the post’s window', why: 'Right. The window is created_at to created_at + 24 h, so 5001’s ends at 09:00 on 11 March. Dee counts as a viewer only: 2 ÷ 3.' },
            { text: 'No: likes on a different UTC day never count', why: 'Day boundaries are not the rule. Ben’s like on 5003 is on 11 March and counts, because it is 12 hours after creation.' },
          ],
        },
        {
          q: `“Nova has 40 million followers. Do you still fan out on write for her posts?”`,
          answer: 0,
          options: [
            { text: 'No: pull her posts at read time, push for everyone else', why: 'Right. One push would write 40M feed rows per post. The hybrid stores her post once and merges it into followers’ feeds when they open them.' },
            { text: 'Yes, but batch the 40M writes so they finish overnight', why: 'A feed that shows a celebrity’s post hours late fails the product. Batching lowers the peak but still writes 400M rows a day for one account.' },
            { text: 'No: switch every user to fan-out on read', why: 'That fixes Nova but makes every feed open gather from hundreds of followees, for billions of reads, to solve a problem that only a few accounts have.' },
            { text: 'Yes: add more feed-store partitions until it keeps up', why: 'More partitions raise total throughput, but every one of Nova’s posts still costs 40M writes. The cost per post is the problem, not where it lands.' },
          ],
        },
        {
          q: `Ben’s phone retried, so his like on <code>5001</code> reached the server twice and produced two like events. What keeps both the app and the metric correct?`,
          answer: 3,
          options: [
            { text: 'The app checks “already liked?” with a SELECT before the INSERT', why: 'Two concurrent requests can both see “not liked” and both insert. A check in application code is a race; the guarantee has to come from a constraint.' },
            { text: 'A unique event_id on each tap, so the second like is a new row', why: 'Each retry may get a fresh event_id from the client. Uniqueness on event_id alone does not stop one user liking one post twice.' },
            { text: 'Counting like events with COUNT(*), since retries are rare', why: 'Rare is not never: at a billion users, retries happen constantly, and a like-rate above 1 shows up in the first dashboard review.' },
            { text: 'The (post_id, user_id) key in OLTP, and distinct likers in SQL', why: 'Right. The second INSERT hits the composite key and does nothing; in the warehouse, COUNT(DISTINCT actor_id) counts Ben once however many events arrived.' },
          ],
        },
      ],
      metrics: { sfrStage: 'follow-ups', tables: '2 facts + 1 dim', grain: 'one row per event', sfrResult: '4 follow-ups' },
      beats: [
        { say: 'The DAP follow-up tests the distinct count.', show: ['#fq-1', '#h-quiz'], para: 0,
          fx: [{ pulse: '#fq-1' }] },
        { say: 'The 25-hour like tests the per-post window.', show: ['#fq-2'], para: 0,
          fx: [{ pulse: '#fq-2' }] },
        { say: 'The celebrity tests the fan-out split; the double tap tests the junction key.', show: ['#fq-3', '#fq-4'], para: 0,
          fx: [{ pulse: '#fq-3' }, { pulse: '#fq-4', at: 400 }] },
        { say: 'Answer with your tables and your numbers.', show: ['answer with the tables you drew'], para: 1,
          fx: [{ pulse: 'answer with the tables you drew', tone: 'good' }] },
      ],
      scene: { view: 'quiz', note: 'Four follow-ups: the distinct count, the 24-hour window, celebrity fan-out and the double tap.' },
    },

    { // 10 — RECAP
      chapter: 'recap', short: 'Rubric',
      title: 'What a strong answer showed',
      body: [
        `<b>Strong signals</b>: definitions agreed before tables (likers ÷ viewers, 24 hours from posting, UTC day); junction tables with composite keys that make follows and likes idempotent; the feed named as a derived, rebuildable view with a push/pull hybrid; facts with a declared grain and a date partition; SQL that uses <code>COUNT(DISTINCT)</code>, a per-post window in a <code>LEFT JOIN</code>, and a partition filter; hot keys named with numbers; a change absorbed by adding a column and a new, explicitly named metric.`,
        `<b>The three classic mistakes</b>: counting rows instead of distinct users (DAP 3 instead of 2); filtering a “first 24 hours” metric by calendar day (5003 drops to 0); and computing metrics from the OLTP <code>likes</code> table, which has lost every unlike and never had a view.`,
      ],
      callout: { kind: 'insight', text: 'Clarify → entities and access patterns → OLTP keys → feed trade-off → facts with grain → metric SQL with its traps → hot key → change. The same arc works for any “design X, then compute Y” prompt.' },
      aside: [
        { kind: 'tryit', text: `Redo the case for comments: a comment has a parent post and may reply to another comment. What is the grain of <code>fct_comment</code>, and how would you compute “posts that got a reply within 1 hour”?` },
        { kind: 'interview', text: `Leave two minutes to summarise in this order: definitions, tables, grain, the two queries, the two curveballs. A clean summary is often what moves a borderline round to a hire.` },
      ],
      metrics: { sfrStage: 'recap', tables: '4 OLTP + 2 facts', grain: 'one row per event', sfrResult: 'DAP 2 · 0.67 / 0.50 / 0.50' },
      beats: [
        { say: 'OLTP: users and posts, with follows and likes as keyed junctions.', show: ['users', 'follows', 'posts', 'likes', 'OLTP'], para: 0,
          fx: [{ sweep: ['users', 'follows', 'posts', 'likes'] }] },
        { say: 'Warehouse: events at one row per event, posts at one row per post.', show: ['fct_engagement', 'fct_post', 'Warehouse'], para: 0,
          fx: [{ fly: ['likes', 'fct_engagement'], kind: 'flush' }, { fly: ['posts', 'fct_post'], kind: 'flush', at: 400 }] },
        { say: 'The answers: DAP 2, and like-rates of 0.67, 0.50 and 0.50.', show: ['#ans-dap', '#ans-rate', 'fct_post', 'fct_engagement'], para: 0,
          fx: [{ pulse: '#ans-dap', tone: 'good' }, { pulse: '#ans-rate', tone: 'good', at: 400 }] },
        { say: 'And the curveballs: a hybrid feed and reactions with a log.', show: ['#ans-feed', '#ans-react'], para: 0,
          fx: [{ pulse: ['#ans-feed', '#ans-react'] }] },
        { say: 'The classic mistakes: COUNT(*), calendar-day windows, metrics from OLTP.', show: ['#ans-dap', '#ans-rate', 'likes'], para: 1,
          fx: [{ tag: ['#ans-dap', 'not 3'], tone: 'warn' }, { tag: ['#ans-rate', 'not 0 for 5003'], tone: 'warn', at: 400 }] },
      ],
      scene: { view: 'recap', note: 'OLTP tables → warehouse facts → the computed answers and the curveball decisions.' },
    },
  ],
};
