/* content/late-arriving-idempotent-loads.js — "Late Data & Idempotent Loads",
   as DATA. Events arrive late (a phone was offline), and loads run more than
   once (retries, reruns, backfills). The lesson separates event time from
   arrival time, rebuilds a lookback window of event dates, shows why a plain
   INSERT duplicates rows on a retry, and makes loads idempotent with
   partition overwrite and MERGE on event_id. Late dimensions (inferred
   members) get one short step; the SCD lessons cover them in depth.

   One running example: events e101–e105 from users u1–u4. e104 (u4) happens
   on Mar 5 at 18:40 and arrives on Mar 7 at 08:15, so the Mar 5 DAU computed
   at 02:00 on Mar 6 is 3, while the truth is 4.
   Drawn by db/late-arriving-idempotent-loads-scene.js. */

import { fmt } from '../db/learn-cards.js';

const missed = v => v.V * (v.p / 100) * Math.pow(v.r / 100, v.L - 1);

export const lateArrivingIdempotentLoadsLesson = {
  id: 'late-arriving-idempotent-loads',
  title: 'Late Data & Idempotent Loads',
  group: 'Product Analytics Modeling',
  summary: 'Events arrive late, and loads run more than once. Report by event time, not arrival time; rebuild a lookback window of recent event dates on every run so late events land in the right day; and make every load idempotent, by overwriting whole partitions or by MERGE on the event id, so a retry or a backfill leaves the table exactly as one clean run would.',
  minutes: 13,
  level: 'intermediate',
  metrics: ['activeUsers', 'lateEvents', 'dupRows', 'rewritten'],
  legend: [],
  goals: [
    { text: 'Event time vs arrival time, and which one a metric uses', step: 0 },
    { text: 'Why a "compute yesterday" job undercounts for good', step: 1 },
    { text: 'Rebuild a lookback window of recent event dates', step: 2 },
    { text: 'Why a retried INSERT duplicates rows, and what idempotent means', step: 3 },
    { text: 'Partition overwrite, and backfills as the same job', step: 4 },
    { text: 'MERGE on event_id, with the batch deduplicated first', step: 5 },
    { text: 'Late dimensions: point the fact at an inferred member', step: 6 },
    { text: 'Sizing the lookback: work vs completeness', step: 7 },
  ],

  check: {
    q: `Your daily job appends a 3-day lookback window with <code>INSERT INTO fct_events SELECT … WHERE event_date &gt;= CURRENT_DATE - 3</code>. The Mar 8 run times out after its INSERT commits, and the orchestrator retries it. Which change makes the job safe to retry while still picking up e104, the Mar 5 event that arrived on Mar 7?`,
    answer: 3,
    options: [
      { text: 'Shorten the lookback to 1 day, so each run appends fewer rows', why: 'A 1-day window still appends on every retry, and it can never see e104: by the time e104 arrives, Mar 5 is outside a 1-day window.' },
      { text: 'Compute DAU with COUNT(DISTINCT user_id), so duplicates do not matter', why: 'That hides the duplicates in one metric. The table still holds every row twice, so event counts, revenue and funnels on those dates are doubled.' },
      { text: 'Partition the raw events by arrival date, so each run reads only new files', why: 'Loading by arrival date makes the read cheap but puts e104 on Mar 7, the wrong day for every metric, and the INSERT still duplicates on a retry.' },
      { text: 'Keep the window, but replace each partition in it (delete and insert in one transaction) or MERGE on event_id', why: 'Right. The window still rebuilds Mar 5 on Mar 8, and replacing partitions or merging on the key is idempotent: a second run leaves the same rows.' },
    ],
  },

  steps: [
    { // 0 — SETUP / two clocks
      chapter: 'setup', short: 'Two clocks',
      title: 'Every event has two clocks',
      body: [
        `An analytics pipeline sees every event at two moments. <span class="term">Event time</span> (<code>event_time</code>) is when the user acted; <span class="term">arrival time</span> (<code>arrived_at</code>, often called <code>ingested_at</code> or <code>_loaded_at</code>) is when the row reached the warehouse. Our example has five events, <b>e101–e105</b>, from users u1–u4. Most arrive within a minute. e103, made at 23:58 on Mar 5, crosses midnight and lands at 00:03 on Mar 6. <b>e104</b> was made on a phone that was offline: event time Mar 5 18:40, arrival Mar 7 08:15, 37 h 35 m late.`,
        `Product metrics describe users, so they are reported by <b>event time</b>: Mar 5 had four active users (u1, u2, u3, u4), Mar 6 had one (u1). Grouped by arrival date, the same five rows say 2, 2 and 1 for Mar 5, 6 and 7, and credit u4 to a day they never opened the app. Partition the fact table by <code>event_date</code> and keep <code>arrived_at</code> as a column.`,
        `The two clocks disagree for reasons that never go away: mobile clients batch and retry, queues back up, a partner's file comes a day late. Late data is normal. A pipeline has to be built for it, and for the other everyday fact this lesson covers: the same load will sometimes run more than once.`,
      ],
      callout: { kind: 'insight', text: 'Metrics use event time; loads only know arrival time. Partition by the event date, and keep the arrival time on the row so you can measure the lag.' },
      aside: [
        { kind: 'practice', text: `Keep three timestamps: the client's event time, the server's receive time and the warehouse load time. Client clocks drift and some are simply wrong (the year 1970), so many teams correct event time by the client–server skew and clamp absurd values. The lag <code>arrived_at - event_time</code> is the number that sizes everything that follows.` },
        { kind: 'interview', text: `"How do you handle late-arriving data?" is a standard product-analytics question. A strong answer separates event time from processing time, says metrics are reported by event time, and quantifies the lag: "p99 arrival lag is about 30 hours, so we rebuild the last three days on every run."` },
      ],
      metrics: { activeUsers: 4, lateEvents: 1, dupRows: 0, rewritten: 0 },
      beats: [
        { say: 'Five events. Each row carries event_time, when the user acted, and arrived_at, when the warehouse got it.', show: ['raw_events'], para: 0,
          fx: [{ sweep: ['#e101', '#e102', '#e103', '#e104', '#e105'] }] },
        { say: 'e103 is made at 23:58 and lands at 00:03: five minutes late, but on the next calendar day.', show: ['raw_events'], para: 0,
          fx: [{ pulse: '#e103' }, { tag: ['#e103', 'crosses midnight'], tone: 'warn', at: 400 }] },
        { say: 'e104 comes from an offline phone: made on Mar 5, it arrives on Mar 7.', show: ['raw_events'], para: 0,
          fx: [{ pulse: '#e104', tone: 'bad' }, { tag: ['#e104', '37 h late'], tone: 'bad', at: 400 }] },
        { say: 'By event date, u4 counts on Mar 5: four active users, the true number.', show: ['raw_events', 'DAU by event date', 'event_time: when it happened'], para: 1,
          fx: [{ fly: ['#e104', '#ev-5'], kind: 'read', label: 'u4' }, { pulse: '#ev-5', tone: 'good', at: 900 }] },
        { say: 'By arrival date the same rows put u4 on Mar 7, a day they never opened the app.', show: ['raw_events', 'DAU by arrival date', 'arrived_at: when we got it'], para: 1,
          fx: [{ fly: ['#e104', '#ar-7'], kind: 'bad', label: 'u4' }, { tag: ['#ar-7', 'wrong day'], tone: 'bad', at: 900 }] },
      ],
      scene: { view: 'clocks', note: 'Five events with their event time and arrival time; DAU by event date says Mar 5 = 4, by arrival date it says 2.' },
    },

    { // 1 — PROBLEM / the late event
      chapter: 'problem', short: 'Late event',
      title: 'The late event: Mar 5 DAU says 3',
      body: [
        `The simplest daily job runs at 02:00 and computes yesterday. On Mar 6 it reads the Mar 5 events, finds u1, u2 and u3 (e103 made it in at 00:03), and writes <b>DAU = 3</b> to <code>dau_daily</code>. Then it moves on: tomorrow it computes Mar 6.`,
        `e104 arrives on Mar 7 at 08:15 with event time Mar 5. It lands in the right <code>event_date</code> partition of <code>raw_events</code>, but no job ever reads Mar 5 again. The dashboard says 3; the truth is <b>4</b>, a 25% undercount from a single event. In a real product the late share is small, but it is not random: it concentrates in mobile and poorly connected users, so it also skews every comparison between segments.`,
        `And the wrong number looks final. A day computed once is frozen at whatever had arrived when the job ran, and nothing on the dashboard says so.`,
      ],
      callout: { kind: 'warn', text: 'A day computed once is frozen at whatever had arrived by the time the job ran. Late events land in the right partition and are never read.' },
      aside: [
        { kind: 'gotcha', text: `Partitioning by load date ("process today's files") makes the incremental load trivial and every metric wrong: it puts e104 on Mar 7. If you must read by arrival, carry <code>event_date</code> on the row and recompute the event dates each batch touched: <code>SELECT DISTINCT event_date FROM raw_events WHERE arrived_at &gt; :last_watermark</code>.` },
        { kind: 'interview', text: `"Yesterday's DAU changed overnight. Why?" A strong answer: late arrivals plus a pipeline that rebuilds recent days, which is the correct behaviour. Then: recent days are provisional, and the dashboard should say so (a completeness flag or a shaded "still settling" region).` },
      ],
      metrics: { activeUsers: 3, lateEvents: 1, dupRows: 0, rewritten: 1 },
      beats: [
        { say: 'On Mar 5, e101 and e102 arrive within a minute of being made.', show: ['e101 · u1', 'e102 · u2'], para: 0,
          fx: [{ pulse: ['e101 · u1', 'e102 · u2'] }] },
        { say: 'At 02:00 on Mar 6 the job computes Mar 5 from what has arrived: u1, u2, u3. DAU = 3.', show: ['e101 · u1', 'e102 · u2', 'e103 · u3', 'daily job 02:00', 'dau_daily'], para: 0,
          fx: [{ sweep: ['e101 · u1', 'e102 · u2', 'e103 · u3'] }, { pulse: 'daily job 02:00', tone: 'warn', at: 900 }, { fly: ['daily job 02:00', '#dau-5'], kind: 'write', label: '3', at: 1300 }] },
        { say: 'e104 arrives on Mar 7 at 08:15, but its event time is Mar 5 18:40.', show: ['e104 · u4', 'its event_time: Mar 5 18:40'], para: 1,
          fx: [{ pulse: 'e104 · u4', tone: 'bad' }, { pulse: 'its event_time: Mar 5 18:40', tone: 'bad', at: 500 }] },
        { say: 'It belongs to Mar 5, which nobody recomputes. Reported 3, true 4: 25% under.', show: ['e104 · u4', 'dau_daily', 'dashboard on Mar 6: 3 users', 'truth: 4 users, 25% under'], para: 1,
          fx: [{ fly: ['e104 · u4', '#dau-5'], kind: 'bad', label: 'u4', side: 'up' }, { tag: ['#dau-5', 'too late'], tone: 'bad', at: 900 }, { pulse: 'truth: 4 users, 25% under', at: 1200 }] },
        { say: 'The wrong number looks final: the day was frozen at 02:00 on Mar 6.', show: ['dau_daily', 'nobody recomputes Mar 5'], para: 2,
          fx: [{ lock: '#dau-5', label: 'frozen', tone: 'bad' }, { pulse: 'nobody recomputes Mar 5', at: 500 }] },
      ],
      scene: { view: 'late', note: 'The 02:00 job on Mar 6 closes Mar 5 at 3 users; e104 arrives on Mar 7 and is never counted.' },
    },

    { // 2 — SOLUTION / lookback window
      chapter: 'solution', short: 'Lookback',
      title: 'Rebuild a lookback window',
      body: [
        `Instead of "compute yesterday", every run recomputes the last <b>N event dates</b>. With a 3-day <span class="term">lookback</span>, the run on Mar 6 rebuilds Mar 3–5, the run on Mar 7 rebuilds Mar 4–6, the run on Mar 8 rebuilds Mar 5–7: <code>WHERE event_date &gt;= CURRENT_DATE - 3 AND event_date &lt; CURRENT_DATE</code>.`,
        `Follow e104. It arrives at 08:15 on Mar 7, six hours <em>after</em> that day's 02:00 run, so a 2-day window would have missed it too. The Mar 8 run is the first to see it, and Mar 5 becomes <b>4</b>. The Mar 9 run rebuilds Mar 6–8, so from then on Mar 5 is <b>final</b>: anything that arrives later is never counted.`,
        `Size N from the measured arrival lag, not a guess: if 99.9% of events arrive within 48 hours, three days of event dates (rebuilt at 02:00) covers them. Accept, flag or periodically sweep up the rest, for example with a weekly 30-day rebuild.`,
      ],
      callout: { kind: 'tip', text: 'Rebuild the last N event dates on every run. Days inside the window are provisional, days that have left it are final. N comes from the arrival-lag distribution.' },
      aside: [
        { kind: 'practice', text: `Measure the lag before choosing N: <code>SELECT APPROX_QUANTILES(TIMESTAMP_DIFF(arrived_at, event_time, HOUR), 1000)[OFFSET(999)] FROM raw_events</code> (BigQuery) gives the p99.9 in hours. Re-check it after app releases: a new offline mode can stretch the tail overnight.` },
        { kind: 'gotcha', text: `A lookback only helps if the downstream tables are rebuilt too. If <code>dau_daily</code> rebuilds Mar 5 but the weekly rollup built from it on Mar 7 does not, the weekly number keeps the old 3. Give every incremental model in the chain the same window or longer.` },
      ],
      changes: ['~ each run rebuilds event dates [D − 3, D − 1] instead of D − 1 only'],
      metrics: { activeUsers: 4, lateEvents: 1, dupRows: 0, rewritten: 3 },
      beats: [
        { say: 'Each run rebuilds three event dates. The window slides forward one day per run.', show: ['#window', '#day-0', 'lookback = 3 event dates', 'rebuild the window'], para: 0,
          fx: [{ pulse: 'rebuild the window.where event_date >= current_date - 3' }, { pulse: 'lookback = 3 event dates', at: 500 }] },
        { say: 'The Mar 6 and Mar 7 runs both rebuild Mar 5, but e104 is not in raw_events yet: still 3.', show: ['job runs'], para: 1,
          fx: [{ sweep: ['#run6', '#run7'] }, { tag: ['#run7', 'not yet'], tone: 'warn', at: 900 }] },
        { say: 'e104 lands at 08:15 on Mar 7, six hours after that day’s run.', show: ['job runs', 'e104 lands 08:15, after the Mar 7 run'], para: 1,
          fx: [{ pulse: 'e104 lands 08:15, after the Mar 7 run', tone: 'warn' }] },
        { say: 'The Mar 8 run rebuilds Mar 5–7, finds e104, and Mar 5 becomes 4.', show: ['job runs', '#window'], para: 1,
          fx: [{ pulse: '#run8', tone: 'good' }, { tag: ['#run8', 'caught'], tone: 'good', at: 500 }] },
        { say: 'From the Mar 9 run on, Mar 5 is outside the window: final.', show: ['job runs', 'Mar 5 final after Mar 8'], para: 1,
          fx: [{ lock: '#run9', label: 'final', tone: 'good' }, { pulse: 'Mar 5 final after Mar 8', at: 500 }] },
        { say: 'Pick N from the measured arrival lag, and sweep up the rare stragglers separately.', show: ['rebuild the window', 'lookback = 3 event dates'], para: 2,
          fx: [{ pulse: 'rebuild the window.-- every run: the last 3 event dates' }] },
      ],
      scene: { view: 'lookback', note: 'A 3-day lookback slides over the event dates; the Mar 8 run is the first to see e104 and fixes Mar 5.' },
    },

    { // 3 — PROBLEM / the job ran twice
      chapter: 'problem', short: 'Ran twice',
      title: 'The job ran twice',
      body: [
        `The Mar 8 run's INSERT commits, then the orchestrator's connection times out before it records success, so it retries. A plain <code>INSERT INTO fct_events SELECT …</code> appends the whole window again: e101–e105 are now there twice, and Mar 5 has <b>8 rows for 4 events</b>.`,
        `The DAU still says 4, because <code>COUNT(DISTINCT user_id)</code> absorbs the copies, which is exactly why this bug survives for weeks. Event counts, revenue sums and every funnel built on row counts are doubled for those dates.`,
        `The lookback makes it systematic: with INSERT, each of the three runs that cover Mar 5 appends its rows again. Retries, manual reruns and backfills are routine, so a load must be <span class="term">idempotent</span>: running it once or five times leaves the same table. Append is not idempotent. Replace and upsert are.`,
      ],
      callout: { kind: 'insight', text: 'Idempotent: running the load again changes nothing. INSERT … SELECT is not idempotent; overwriting a partition or MERGE on a key is.' },
      aside: [
        { kind: 'gotcha', text: `"Exactly-once delivery" in your queue does not save you. The warehouse load can run twice, and mobile clients resend an event when they miss the server's acknowledgement. Assume at-least-once at every hop, and give every event a client-generated <code>event_id</code> to deduplicate on.` },
        { kind: 'interview', text: `"What happens if your job runs twice?" is the idempotency probe. A strong answer names the write pattern (partition overwrite or MERGE), the key it relies on, and shows that a backfill is the same job run for older dates.` },
      ],
      changes: ['+ 5 duplicate rows (e101–e105 appended again by the retry)'],
      metrics: { activeUsers: 4, lateEvents: 1, dupRows: 5, rewritten: 0 },
      beats: [
        { say: 'After the Mar 8 run, the Mar 5 partition holds e101–e104 once each.', show: ['fct_events · Mar 5'], para: 0,
          fx: [{ sweep: ['#a-e101', '#a-e102', '#a-e103', '#a-e104'] }] },
        { say: 'The run times out after its INSERT commits, and the orchestrator runs it again.', show: ['daily load (Mar 8 run)', 'timeout → orchestrator retries'], para: 0,
          fx: [{ pulse: 'daily load (Mar 8 run).insert into fct_events' }, { pulse: 'timeout → orchestrator retries', tone: 'warn', at: 500 }] },
        { say: 'INSERT appends the same rows again: 8 rows for 4 events.', show: ['fct_events · Mar 5', 'daily load (Mar 8 run)', 'INSERT is not idempotent'], para: 0,
          fx: [{ fly: ['daily load (Mar 8 run)', '#b-e101'], kind: 'bad', label: 'again' }, { sweep: ['#b-e101', '#b-e102', '#b-e103', '#b-e104'], at: 700 }, { tag: ['#b-e104', 'dup!'], tone: 'bad', at: 1600 }] },
        { say: 'COUNT(DISTINCT user_id) still says 4, so the DAU hides it. COUNT(*) says 8.', show: ['Mar 5 metrics', 'the DAU hides the duplicates'], para: 1,
          fx: [{ pulse: '#m-dau', tone: 'good' }, { pulse: '#m-count', tone: 'bad', at: 600 }] },
        { say: 'With a lookback, every run that covers Mar 5 would append it again.', show: ['lookback + INSERT: re-appends daily', 'INSERT is not idempotent'], para: 2,
          fx: [{ pulse: 'lookback + INSERT: re-appends daily', tone: 'bad' }, { cross: 'daily load (Mar 8 run)', at: 600 }] },
      ],
      scene: { view: 'twice', note: 'A retried INSERT appends the window again: Mar 5 holds 8 rows for 4 events, while the DAU still reads 4.' },
    },

    { // 4 — SOLUTION / partition overwrite + backfill
      chapter: 'solution', short: 'Overwrite',
      title: 'Overwrite whole partitions, and backfill for free',
      body: [
        `Make the partition the unit of work. For every event date in the window, delete what is there and write its full recomputed contents, <b>in one transaction</b>: <code>DELETE … WHERE event_date BETWEEN :d - 3 AND :d - 1</code>, then <code>INSERT … SELECT</code> the same dates from <code>raw_events</code>, deduplicated on <code>event_id</code>. Run it twice and the second run deletes what the first wrote and writes it back: Mar 5 holds 4 rows either way, and Mar 4, outside the window, is untouched.`,
        `Engines build this in. Spark: <code>INSERT OVERWRITE fct_events PARTITION (event_date) SELECT …</code> with <code>spark.sql.sources.partitionOverwriteMode=dynamic</code> replaces only the partitions the query produces. Delta Lake: the <code>replaceWhere</code> write option. BigQuery: write each partition with <code>WRITE_TRUNCATE</code>, or dbt's <code>insert_overwrite</code> strategy. Snowflake and Postgres: DELETE plus INSERT in one transaction, as drawn.`,
        `Backfill falls out for free once the run date is a <b>parameter</b> (<code>:d</code>) instead of <code>CURRENT_DATE</code>: rebuilding February is the same job run once for each <code>:d</code> in February, and a retry computes exactly what the original run did.`,
      ],
      callout: { kind: 'tip', text: 'Replace every partition in the window as a whole, in one transaction. Make the run date a parameter, so retries and backfills compute the same thing.' },
      aside: [
        { kind: 'gotcha', text: `Spark's default <code>partitionOverwriteMode</code> is <code>static</code>: an <code>INSERT OVERWRITE</code> with no partition values in its spec deletes <b>every</b> partition of the table, not only the ones you wrote. Set dynamic mode (or use <code>replaceWhere</code> on Delta) before the first overwrite, not after the incident.` },
        { kind: 'practice', text: `The DELETE and the INSERT must use the same predicate. If the delete covers Mar 5–7 and the insert reads Mar 5–8, Mar 8 is appended on every run; the other way round, a day is wiped and never rewritten. Derive both from the same two parameters.` },
      ],
      changes: ['- INSERT INTO … (append)', '+ DELETE + INSERT per window, in one transaction', '~ CURRENT_DATE → :d (run-date parameter)'],
      metrics: { activeUsers: 4, lateEvents: 1, dupRows: 0, rewritten: 3 },
      beats: [
        { say: 'The window is three partitions: Mar 5, Mar 6 and Mar 7.', show: ['event_date = Mar 5', 'event_date = Mar 6', 'event_date = Mar 7'], para: 0,
          fx: [{ sweep: ['event_date = Mar 5', 'event_date = Mar 6', 'event_date = Mar 7'] }] },
        { say: 'One transaction deletes the window’s rows…', show: ['overwrite the window', 'event_date = Mar 5', 'event_date = Mar 6', 'event_date = Mar 7'], para: 0,
          fx: [{ pulse: 'overwrite the window.delete from fct_events' }, { ghost: ['#p5-e101', '#p5-e102', '#p5-e103', '#p5-e104', '#p6-e105'], at: 400 }] },
        { say: '…and writes each day back in full, deduplicated on event_id, e104 included.', show: ['overwrite the window', 'event_date = Mar 5', 'event_date = Mar 6'], para: 0,
          fx: [{ pulse: 'overwrite the window.insert into fct_events' }, { fill: ['#p5-e101', '#p5-e102', '#p5-e103', '#p5-e104', '#p6-e105'], at: 400 }, { tag: ['#p5-e104', 'once'], tone: 'good', at: 900 }] },
        { say: 'Run it again and you get the same three partitions. Mar 4 is never touched.', show: ['event_date = Mar 4', 'run it twice → same 3 partitions', 'Mar 4 untouched'], para: 0,
          fx: [{ pulse: 'run it twice → same 3 partitions', tone: 'good' }, { lock: 'event_date = Mar 4', label: 'outside', tone: 'info', at: 500 }] },
        { say: 'Spark, Delta and BigQuery have partition overwrite built in; Snowflake uses DELETE + INSERT.', show: ['Spark: INSERT OVERWRITE', 'overwrite the window'], para: 1,
          fx: [{ pulse: 'Spark: INSERT OVERWRITE' }, { pulse: 'overwrite the window.begin;', at: 500 }] },
        { say: 'With the run date as a parameter, a backfill is the same job for older dates.', show: ['backfill = same job, older :d', 'overwrite the window'], para: 2,
          fx: [{ pulse: 'backfill = same job, older :d', tone: 'good' }] },
      ],
      scene: { view: 'overwrite', note: 'Partitions Mar 5–7 are deleted and rewritten in one transaction; rerunning yields the same rows, Mar 4 is untouched.' },
    },

    { // 5 — TECHNIQUE / MERGE on event_id
      chapter: 'technique', short: 'MERGE',
      title: 'MERGE on event_id',
      body: [
        `At event grain the table has a natural key: the <code>event_id</code> the client generated. A batch arrives on Mar 7 with e104 (new), e103 again (the phone resent it) and e104 a second time (a retry inside the batch). <code>MERGE … ON t.event_id = s.event_id WHEN NOT MATCHED THEN INSERT</code> matches each staged row to the target: e103 matches and is skipped, e104 does not and is inserted. Rerun the batch and nothing is inserted.`,
        `<b>Deduplicate the batch first.</b> MERGE compares source to target, not source to source: both copies of e104 fail to match and both get inserted. With a <code>WHEN MATCHED THEN UPDATE</code> clause, BigQuery raises an error when one target row matches several source rows, and so does Snowflake by default. <code>QUALIFY ROW_NUMBER() OVER (PARTITION BY event_id ORDER BY arrived_at) = 1</code> on the source fixes both.`,
        `Overwrite or MERGE? Overwrite recomputes whole days, so it suits aggregates like <code>dau_daily</code> and needs every source row for those days. MERGE touches only what is new, so it suits large event tables where late rows are sparse. To keep MERGE cheap, prune the target with <code>AND t.event_date &gt;= :d - 3</code> in the ON clause, but only if the batch cannot contain older events: a resent copy of an older event would miss its match and be inserted again.`,
      ],
      callout: { kind: 'insight', text: 'MERGE lets the key, not the run, decide whether a row exists. Deduplicate the source on that key first; then rerunning the batch inserts nothing.' },
      aside: [
        { kind: 'practice', text: `dbt generates both patterns: <code>incremental_strategy='merge'</code> with <code>unique_key='event_id'</code> writes this MERGE on Snowflake, BigQuery and Databricks; <code>'insert_overwrite'</code> on BigQuery and Spark replaces whole partitions. Either way, put the dedupe and the lookback filter in the model's <code>is_incremental()</code> branch.` },
        { kind: 'interview', text: `"Deduplicate events that may be delivered more than once" comes up constantly. A strong answer: a client-generated event_id as the idempotency key, <code>ROW_NUMBER</code> over the staged batch, <code>MERGE … WHEN NOT MATCHED THEN INSERT</code>, a partition filter to bound the scan, and an honest note about duplicates older than that filter.` },
      ],
      changes: ['+ MERGE INTO fct_events … ON event_id', '+ QUALIFY ROW_NUMBER() … = 1 on the staged batch'],
      metrics: { activeUsers: 4, lateEvents: 1, dupRows: 0, rewritten: 1 },
      beats: [
        { say: 'The Mar 7 batch: e103 resent by the phone, and e104 twice.', show: ['stg_events (batch)'], para: 0,
          fx: [{ sweep: ['#s-e103', '#s-e104', '#s-e104b'] }, { tag: ['#s-e104b', 'copy'], tone: 'warn', at: 1000 }] },
        { say: 'First, ROW_NUMBER over event_id keeps one copy of each event.', show: ['stg_events (batch)', 'merge on event_id', 'dedupe the batch first'], para: 1,
          fx: [{ pulse: 'merge on event_id.partition by event_id' }, { ghost: '#s-e104b', at: 500 }, { pulse: 'dedupe the batch first', at: 800 }] },
        { say: 'e103 already exists in fct_events: matched, so it is skipped.', show: ['stg_events (batch)', 'fct_events', 'e103 matched → skipped'], para: 0,
          fx: [{ fly: ['#s-e103', '#t-e103'], kind: 'read', label: 'e103' }, { tag: ['#t-e103', 'matched'], tone: 'good', at: 900 }] },
        { say: 'e104 has no match, so it is inserted, once.', show: ['stg_events (batch)', 'fct_events', 'e104 not matched → inserted'], para: 0,
          fx: [{ fly: ['#s-e104', '#t-e104'], kind: 'write', label: 'insert' }, { fill: '#t-e104', at: 800 }, { tag: ['#t-e104', 'new'], tone: 'good', at: 1000 }] },
        { say: 'Run the same batch again: every row matches, nothing is inserted.', show: ['merge on event_id', 'rerun → 0 rows'], para: 0,
          fx: [{ pulse: 'merge on event_id.when not matched then' }, { pulse: 'rerun → 0 rows', tone: 'good', at: 500 }] },
      ],
      scene: { view: 'merge', note: 'The batch is deduplicated, then MERGE on event_id skips e103 and inserts e104 once.' },
    },

    { // 6 — INSIGHT / late dimensions, briefly
      chapter: 'insight', short: 'Late dims',
      title: 'Late dimensions: inferred members',
      body: [
        `The mirror problem: e104's user, u4, signed up on that offline phone. The event can reach the warehouse before u4's row from the accounts database, so the lookup of u4 in <code>dim_user</code> finds nothing. Dropping the event loses a real user; a NULL key breaks joins and counts.`,
        `Insert an <span class="term">inferred member</span>: a placeholder <code>dim_user</code> row with the natural key u4, a new surrogate key, default attributes (<em>unknown</em>) and <code>is_inferred = true</code>. The fact points at it. When u4's real row arrives, update the placeholder in place and clear the flag; the fact never moves. The SCD lessons cover the details.`,
      ],
      callout: { kind: 'tip', text: 'Never drop or NULL a fact because its dimension row is late. Point it at an inferred member, and fill the member in when the real row arrives.' },
      aside: [
        { kind: 'practice', text: `Run this before the fact load: <code>INSERT INTO dim_user (user_id, country, is_inferred) SELECT DISTINCT s.user_id, 'unknown', TRUE FROM stg_events s LEFT JOIN dim_user d ON d.user_id = s.user_id WHERE d.user_id IS NULL</code>. Then the fact's key lookup always finds a row.` },
        { kind: 'gotcha', text: `In a Type 2 dimension, the first real version should overwrite the inferred row (a Type 1 fix) rather than close it and open a new version; otherwise e104 stays attached to "unknown" history forever. Monitor how long members stay inferred.` },
      ],
      changes: ['+ dim_user row u4 (is_inferred = true)', '~ filled in when the real user row arrives'],
      metrics: { activeUsers: 4, lateEvents: 1, dupRows: 0, rewritten: 1 },
      beats: [
        { say: 'e104 points at u4, but dim_user has no u4 yet.', show: ['fct_events', 'dim_user', 'u4 not in dim_user yet'], para: 0,
          fx: [{ pulse: '#f-e104', tone: 'warn' }, { pulse: 'u4 not in dim_user yet', tone: 'warn', at: 500 }] },
        { say: 'Insert a placeholder: key 4, country unknown, is_inferred = true.', show: ['dim_user', 'insert a placeholder row'], para: 1,
          fx: [{ fill: '#d-4' }, { tag: ['#d-4', 'inferred'], tone: 'warn', at: 500 }] },
        { say: 'The fact joins to it, so u4 is counted, under “unknown”.', show: ['fct_events', 'dim_user'], para: 1,
          fx: [{ fly: ['#f-e104', '#d-4'], kind: 'read', label: 'key 4' }] },
        { say: 'When u4’s real row arrives, the placeholder is updated in place. The fact never moves.', show: ['dim_user', 'update it when u4 arrives'], para: 1,
          fx: [{ relabel: ['#d4-country', 'BR'] }, { relabel: ['#d4-inf', 'false'], at: 300 }, { tint: ['#d-4', 'green'], at: 400 }, { pulse: 'update it when u4 arrives', tone: 'good', at: 700 }] },
      ],
      scene: { view: 'inferred', note: 'e104 points at an inferred dim_user row for u4, which is filled in once the real user row arrives.' },
    },

    { // 7 — NUMBERS / sizing the lookback
      chapter: 'numbers', short: 'Window size',
      title: 'How long a lookback?',
      body: [
        `A lookback trades work for completeness. Each run rebuilds L days, so the rows reprocessed grow <b>linearly</b>: at 1 M events a day, a 3-day window rebuilds 3 M rows per run. The events it never counts fall <b>geometrically</b>, because few events are days late.`,
        `A simple model: 2% of events arrive after the first run that covers their date, and of those, 25% are still missing one run later. A 1-day window never counts 2% (20,000 a day). Three days miss 2% × 0.25² = 0.125% (1,250 a day). Seven days miss about 5. Real tails are fatter (a phone offline for a week), so fit p and the decay to your own <code>arrived_at - event_time</code>.`,
        `Common compromise: a short window daily for fresh numbers, plus a wide rebuild (30 days) weekly to sweep up stragglers, and a <code>is_final</code> flag on days older than the daily window.`,
      ],
      callout: { kind: 'insight', text: 'Cost grows linearly with the window; misses shrink geometrically. A few days usually buys near-complete numbers at a few times the work of "yesterday only".' },
      aside: [
        { kind: 'tryit', text: `Set the late share to 10% and the carry-over to 60% (a heavy offline tail). How long must the window be to miss fewer than 1,000 events a day at 1 M events per day? Then compare the rows rebuilt per run.` },
      ],
      calc: {
        title: 'Lookback: rows rebuilt vs events never counted',
        intro: 'Each run rebuilds L event dates. A share of events arrives after the first run that covers its date, and a fixed fraction of those is still missing one run later.',
        inputs: [
          { id: 'L', label: 'Lookback (event dates per run)', min: 1, max: 14, step: 1, value: 3, unit: 'days' },
          { id: 'V', label: 'Events per day', min: 10000, max: 1000000000, step: 10000, value: 1000000, log: true, fmt: v => fmt.big(v) },
          { id: 'p', label: 'Arrive after the first run', min: 0.1, max: 10, step: 0.1, value: 2, fmt: v => `${fmt.dec(v, 1)}%` },
          { id: 'r', label: 'Of those, still missing a run later', min: 5, max: 80, step: 5, value: 25, fmt: v => `${v}%` },
        ],
        outputs: [
          { label: 'Rows rebuilt per run', value: v => v.L * v.V, fmt: n => fmt.big(n), tone: v => v.L > 7 ? 'warn' : null },
          { label: 'Events never counted / day', value: missed, fmt: n => n < 10 ? fmt.dec(n, 1) : fmt.int(n), tone: v => missed(v) > v.V * 0.001 ? 'bad' : missed(v) > v.V * 0.00001 ? 'warn' : 'good' },
          { label: 'Share never counted', value: v => missed(v) / v.V, fmt: n => n < 0.00001 ? '< 0.001%' : fmt.pct(n, 3) },
        ],
        note: v => `With a <b>${v.L}-day</b> window each run rebuilds <b>${fmt.big(v.L * v.V)}</b> rows, ${v.L}× the work of "yesterday only", and about <b>${missed(v) < 10 ? fmt.dec(missed(v), 1) : fmt.int(missed(v))}</b> late events a day are never counted.`,
      },
      metrics: { activeUsers: 4, lateEvents: 1, dupRows: 0, rewritten: 3 },
      beats: [
        { say: 'A 1-day window is cheap, but 2% of events, 20,000 a day, are never counted.', show: ['lookback choices · 1 M events/day'], para: 1,
          fx: [{ pulse: '#lb1', tone: 'bad' }, { tag: ['#lb1', '2% lost'], tone: 'bad', at: 500 }] },
        { say: 'Three days rebuild 3 M rows per run and miss 0.125%: 1,250 events.', show: ['lookback choices · 1 M events/day'], para: 1,
          fx: [{ pulse: '#lb3' }, { tag: ['#lb3', '0.125%'], tone: 'warn', at: 500 }] },
        { say: 'Seven days miss about 5 events a day, at 7× the work.', show: ['lookback choices · 1 M events/day'], para: 1,
          fx: [{ pulse: '#lb7', tone: 'good' }, { tag: ['#lb7', 'near complete'], tone: 'good', at: 500 }] },
        { say: 'Work grows linearly with the window; the misses shrink geometrically.', show: ['work grows linearly with the window', 'misses shrink geometrically'], para: 0,
          fx: [{ pulse: 'work grows linearly with the window', tone: 'warn' }, { pulse: 'misses shrink geometrically', tone: 'good', at: 500 }] },
        { say: 'The numbers rest on an assumed lag curve. Fit it to your own arrival lag.', show: ['assumes 2% arrive after the first run'], para: 1,
          fx: [{ pulse: 'assumes 2% arrive after the first run' }] },
      ],
      scene: { view: 'numbers', note: 'Rows rebuilt grow with the window; late events never counted fall from 20,000 to about 5 a day.' },
    },

    { // 8 — RECAP
      chapter: 'recap', short: 'Recap',
      title: 'Late data, safe loads',
      body: [
        `Report by <b>event time</b> and keep arrival time on the row. Rebuild a <b>lookback window</b> of recent event dates on every run, sized from the measured lag; days inside it are provisional. Make every load <b>idempotent</b>: overwrite whole partitions in one transaction, or MERGE on a deduplicated <code>event_id</code>. Pass the run date as a parameter, so retries and backfills are the same job. When a dimension row is late, point the fact at an <b>inferred member</b>.`,
        `Applied to the example: e104 is counted on Mar 5 by the Mar 8 run, Mar 5 says 4 and stays 4 however many times any run is repeated, and u4's placeholder becomes a real user row when the accounts data catches up.`,
      ],
      callout: { kind: 'insight', text: 'Event time, a lookback window, and loads you can run twice. Late data and retries are routine; the model should make them boring.' },
      aside: [
        { kind: 'interview', text: `A crisp summary interviewers like: "Partition by event date; rebuild the last N days each run, N from the p99.9 arrival lag; write with partition overwrite for aggregates and MERGE on event_id for events; the run date is a parameter, so backfills reuse the job; late dimension rows become inferred members."` },
        { kind: 'tryit', text: `Replay the example with a 2-day lookback and the INSERT-based job: what Mar 5 DAU does the dashboard show after the Mar 8 run, and how many rows does the Mar 5 partition of <code>fct_events</code> hold after the Mar 6 and Mar 7 runs? (3, and 6: e101–e103 appended by both runs.)` },
      ],
      metrics: { activeUsers: 4, lateEvents: 1, dupRows: 0, rewritten: 3 },
      beats: [
        { say: 'Late events: partition by event time and rebuild a lookback window.', show: ['late data & idempotency cheat sheet'], para: 0,
          fx: [{ pulse: '#c-late' }] },
        { say: 'Retries and reruns: overwrite whole partitions, with matching predicates.', show: ['late data & idempotency cheat sheet'], para: 0,
          fx: [{ pulse: '#c-over' }] },
        { say: 'Redelivered events: MERGE on event_id, after deduplicating the batch.', show: ['late data & idempotency cheat sheet'], para: 0,
          fx: [{ pulse: '#c-merge' }] },
        { say: 'Backfills reuse the job; late dimension rows become inferred members.', show: ['late data & idempotency cheat sheet'], para: 0,
          fx: [{ sweep: ['#c-back', '#c-dim'] }] },
        { say: 'Idempotent loads, and recent numbers marked as provisional.', show: ['idempotent: run once or five times, same table', 'numbers for recent days are provisional'], para: 1,
          fx: [{ pulse: 'idempotent: run once or five times, same table', tone: 'good' }, { pulse: 'numbers for recent days are provisional', at: 500 }] },
      ],
      scene: { view: 'recap', note: 'Five problems, their fixes, and the trap in each.' },
    },
  ],
};
