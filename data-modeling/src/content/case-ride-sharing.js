/* content/case-ride-sharing.js — "Case: Ride-Sharing Trips", an interview case
   study as DATA. Each step is { chapter, short, title, body[], callout,
   aside[], changes?, metrics, beats, scene, calc?, quiz? }, drawn by
   db/case-ride-sharing-scene.js.

   One dataset throughout: Fri 6 Mar 2026, local time.
   San Francisco (city 1, America/Los_Angeles, UTC−8 that day — DST starts 8 Mar)
   and São Paulo (city 2, America/Sao_Paulo, UTC−3). Drivers Dev 17, Kai 42 (SF), Luz 88 (SP).
     701 Ana  req 08:00 · acc 08:01 Dev · pick 08:06 · done 08:30            wait 6
     702 Bo   req 12:00 · acc 12:03 Dev · pick 12:10 · done 12:46            wait 10
     703 Cy   req 18:30 · acc 18:31 Kai · cancelled by rider 18:35           surge 1.2×
     704 Eli  req 21:00 · no driver · expired 21:05
     705 Di   req 23:40 · acc 23:41 Kai · pick 23:51 · done 00:05 (7 Mar)    wait 11, 1.4× → $25.90
     SP 706–709: 3 of 4 completed, waits 5, 7, 6
     → SF 3/5 = 60 %, avg wait 9.0 min · SP 75 %, 6.0 min
   Dev online 07:45–13:45 = 360 min; on trip 24 + 36 = 60 → 16.7 %; + en route 12 → 20.0 %.
   Kai’s 705 on-trip 23:51–00:05 → 9 min on 6 Mar, 5 min on 7 Mar.
   Pool (SP, 7 Mar): ride 9001, Luz; 710 Fe 08:00–08:20, 711 Gil 08:07–08:31 → 31 min, not 44. */

import { fmt } from '../db/learn-cards.js';

const sql = (code) => `<pre><code>${code}</code></pre>`;

export const caseRideSharingLesson = {
  id: 'case-ride-sharing',
  title: 'Case: Ride-Sharing Trips',
  group: 'Interview Case Studies',
  summary: 'A full mock of the Uber-style data-modeling round: clarify the prompt, model riders, drivers and trips with a guarded state machine and a frozen surge price, build an accumulating-snapshot trip fact, write the SQL for completion rate and average wait per city per local day and for driver utilisation, then handle hot cities and pooled rides.',
  minutes: 16,
  level: 'advanced',
  metrics: ['sfrStage', 'tables', 'grain', 'sfrResult'],
  legend: [],
  goals: [
    { text: 'Pin three metric definitions with five clarifying questions', step: 0 },
    { text: 'Entities, cardinality and access patterns of a marketplace', step: 1 },
    { text: 'OLTP trips: nullable driver, one active trip per driver, frozen price', step: 2 },
    { text: 'A trip state machine guarded by a conditional UPDATE', step: 3 },
    { text: 'An accumulating snapshot fact for the trip lifecycle', step: 4 },
    { text: 'Completion rate and wait per city per local day', step: 5 },
    { text: 'Driver utilisation from state intervals, clipped at midnight', step: 6 },
    { text: 'Hot cities and location pings at scale', step: 7 },
    { text: 'Pooled rides: one ride, many trips, two grains', step: 8 },
  ],

  check: {
    q: `The ops dashboard shows San Francisco’s completion rate for 6 March as <b>100%</b> among the trips 701–705, while the city team counts 3 of 5. The query groups <code>fct_trip</code> by <code>DATE(requested_at)</code>. What is wrong?`,
    answer: 3,
    options: [
      { text: 'AVG drops NULLs, so the cancelled trips fall out of the rate', why: 'AVG skipping NULL pickups affects the wait metric, and correctly so. The completion rate is COUNTIF ÷ COUNT(*), which counts every row.' },
      { text: 'Completion should be divided by accepted trips, not requests', why: 'That is a definition change, and it gives 3 ÷ 4 = 75%, not 100%. We agreed on all requests, and the bug is elsewhere.' },
      { text: 'The accumulating snapshot has one row per milestone, not per trip', why: 'An accumulating snapshot is one row per trip, updated in place. Duplicate milestone rows would inflate both counts, not produce exactly 100%.' },
      { text: 'DATE() uses UTC: 703, 704 and 705 land on 7 March', why: 'Right. San Francisco is UTC−8 that day, so its UTC day starts at 16:00 local. Only 701 and 702 stay on 6 March, both completed. Group by the local request_date.' },
    ],
  },

  steps: [
    { // 0 — SETUP / prompt & clarify
      chapter: 'setup', short: 'Clarify',
      title: 'The prompt, and the three denominators to pin',
      body: [
        `The interviewer says: <em>“Design the data model for an Uber-style ride-sharing app: riders, drivers and trips. Then give me completion rate and average wait time per city per day, and driver utilisation.”</em> Three metrics, each with a hidden denominator and a hidden clock.`,
        `Ask about <b>scale</b> (assume about 600 cities, 20M trips a day, 1M drivers online at peak), the <b>day</b> (each city’s own local day, from its IANA time zone, since “Tuesday in São Paulo” is what the city team means), <b>completion</b> (completed ÷ all requests, including those no driver accepted), <b>wait</b> (request to pickup, for trips that were picked up) and <b>utilisation</b> (on-trip minutes ÷ online minutes, per driver and local day).`,
        `Write them down. The rest of the round is checked against these five lines.`,
      ],
      callout: { kind: 'tip', text: 'For every rate, say the numerator, the denominator, which rows are excluded, and which clock defines the day.' },
      aside: [
        { kind: 'interview', text: `The interviewer is probing whether you see that “per city per day” needs a time zone and that “completion” has at least two denominators. Offer the alternatives (accepted trips only; excluding rider cancels within 2 minutes), pick one, and move on.` },
        { kind: 'practice', text: `Ask what decision the metric drives. Completion rate by city drives driver incentives and surge tuning, so unfulfilled requests (no driver) must be in the denominator: they are exactly the supply gap the city team acts on.` },
      ],
      metrics: { sfrStage: 'clarify', tables: 0, grain: 'not yet', sfrResult: '5 definitions agreed' },
      beats: [
        { say: 'Three metrics in one sentence, none defined.', show: ['#prompt-1', '#prompt-2', 'The prompt'], para: 0,
          fx: [{ pulse: ['#prompt-1', '#prompt-2'] }] },
        { say: 'Scale first: about 600 cities, 20M trips a day, 1M drivers online at peak.', show: ['#q-scale', '#a-scale'], para: 1,
          fx: [{ fly: ['#q-scale', '#a-scale'], kind: 'read' }] },
        { say: '“Per day” means each city’s local day, from its IANA zone.', show: ['#q-day', '#a-day'], para: 1,
          fx: [{ fly: ['#q-day', '#a-day'], kind: 'read' }, { tag: ['#a-day', 'time zones!'], tone: 'warn', at: 600 }] },
        { say: 'Completion counts every request; wait runs from request to pickup.', show: ['#q-compl', '#a-compl', '#q-wait', '#a-wait'], para: 1,
          fx: [{ fly: ['#q-compl', '#a-compl'], kind: 'read' }, { fly: ['#q-wait', '#a-wait'], kind: 'read', at: 500 }] },
        { say: 'Utilisation is on-trip time over online time, per driver-day.', show: ['#q-util', '#a-util'], para: 1,
          fx: [{ fly: ['#q-util', '#a-util'], kind: 'read' }] },
        { say: 'Three metrics, three denominators: pin each one before drawing.', show: ['three metrics, three different'], para: 2,
          fx: [{ pulse: 'three metrics, three different', tone: 'good' }] },
      ],
      scene: { view: 'prompt', note: 'The prompt, five clarifying questions, and the assumptions agreed with the interviewer.' },
    },

    { // 1 — SETUP / entities & access patterns
      chapter: 'setup', short: 'Entities',
      title: 'Entities, cardinality and access patterns',
      body: [
        `The nouns: <b>riders</b>, <b>drivers</b> (with their vehicles), <b>trips</b> and <b>cities</b>. A rider has many trips, and every trip has exactly one rider from the moment it is requested. A driver also has many trips, but a trip has <b>zero or one</b> driver: none while it waits, one once accepted. Each trip happens in one city, and the city carries the time zone every metric needs.`,
        `Access patterns: writes are a <b>request</b>, an <b>accept</b> (exactly one driver may win), and a stream of <b>status changes</b> and GPS pings. Reads are the rider watching their trip live and dispatch asking for <b>idle drivers near a point</b>. Batch reads are the city-day and driver-day metrics.`,
        `Two of these shape the design: the accept is a race, and “drivers near a point” is a geospatial query over very frequent location writes, not a SQL join.`,
      ],
      callout: { kind: 'insight', text: 'Cardinality with optionality matters: “a trip has zero or one driver” becomes a nullable foreign key and a state machine.' },
      aside: [
        { kind: 'interview', text: `Saying “driver_id is NULL until accepted” early shows you are modeling a lifecycle, not a static record. Follow it with the race: “two drivers can tap Accept at once, so the accept must be a guarded write.”` },
      ],
      changes: ['+ riders', '+ drivers', '+ trips (rider 1 : N, driver 0..1 : N)', '+ cities (tz)'],
      metrics: { sfrStage: 'entities', tables: 4, grain: 'not yet', sfrResult: '6 access patterns' },
      beats: [
        { say: 'A rider has many trips; a trip has exactly one rider.', show: ['riders', 'trips', '1 : N'], para: 0,
          fx: [{ draw: ['riders', 'trips'] }, { pulse: 'trips.rider_id', at: 500 }] },
        { say: 'A trip has zero or one driver: NULL until someone accepts.', show: ['drivers', 'trips', '0..1 : N'], para: 0,
          fx: [{ pulse: 'trips.driver_id', tone: 'warn' }, { tag: ['trips.driver_id', 'NULL → 17'], tone: 'info', at: 500 }] },
        { say: 'The city carries the time zone every daily metric needs.', show: ['trips', 'cities'], para: 0,
          fx: [{ fly: ['trips.city_id', 'cities.city_id'], kind: 'read' }, { pulse: 'cities.tz', at: 700 }] },
        { say: 'Writes: request, accept (one winner), status and GPS updates.', show: ['#ap-request', '#ap-accept', '#ap-status'], para: 1,
          fx: [{ sweep: ['#ap-request', '#ap-accept', '#ap-status'] }, { tag: ['#ap-accept', 'race'], tone: 'warn', at: 800 }] },
        { say: 'Reads: live trip status and idle drivers near a point; batch: the metrics.', show: ['#ap-live', '#ap-near', '#ap-metric'], para: 1,
          fx: [{ sweep: ['#ap-live', '#ap-near', '#ap-metric'] }, { tag: ['#ap-near', 'geospatial'], tone: 'info', at: 800 }] },
        { say: 'The status column is where the lifecycle lives.', show: ['trips.status'], para: 2,
          fx: [{ pulse: 'trips.status', tone: 'good' }] },
      ],
      scene: { view: 'entities', note: 'riders, drivers, trips and cities with cardinality; six access patterns tagged W / R / B.' },
    },

    { // 2 — SOLUTION / OLTP schema
      chapter: 'solution', short: 'OLTP schema',
      title: 'The OLTP tables: a lifecycle row and a frozen price',
      body: [
        `<code>trips</code> is one row per request, updated as it moves: <code>status</code>, a nullable <code>driver_id</code>, and one timestamp per milestone (<code>requested_at</code>, <code>accepted_at</code>, <code>picked_up_at</code>, <code>ended_at</code>), all <code>timestamptz</code>, so instants are stored in UTC and rendered in the city’s zone (see Time Zones &amp; Timestamps). <code>trip_events</code> keeps every transition, one row per move, keyed by <code>(trip_id, seq)</code>.`,
        `Decision one: a driver can be on <b>one active trip</b> at a time. In Postgres a partial unique index enforces it:`
          + sql(`CREATE UNIQUE INDEX one_active_trip
  ON trips (driver_id)
  WHERE status IN ('accepted', 'picked_up');`),
        `Decision two: the price is <b>frozen on the trip</b>. Surge is computed per H3 cell every few minutes in <code>surge_cells</code>, but trip 705, requested at 23:40 in a 1.4× cell, stores <code>surge_multiplier = 1.4</code> and <code>quoted_fare = 25.90</code> (1.4 × $18.50) at request time. A later join to <code>surge_cells</code> would find whatever the multiplier is <em>now</em>, not what Di agreed to pay.`,
      ],
      callout: { kind: 'insight', text: 'Copy point-in-time values (price, multiplier, currency) onto the transaction. A join to a changing table answers “what is it now?”, not “what was agreed?”.' },
      aside: [
        { kind: 'interview', text: `“Why not join to the surge table later?” is a standard probe. Strong answer: the multiplier changes every few minutes per cell, the rider accepted a quote, and finance must reproduce it; the trip row is the contract. Store money as <code>numeric</code> or integer cents, never float (see Ledger &amp; Money Modeling).` },
        { kind: 'gotcha', text: `Do not put the driver’s current location on <code>drivers</code> as a column updated every few seconds. At a million drivers that is a write storm on your system of record; live location belongs in a separate in-memory store (step 7).` },
      ],
      changes: ['+ trips (status, driver_id NULL, milestone timestamps)', '+ trip_events (trip_id, seq)', '+ UNIQUE (driver_id) WHERE active', '+ surge_multiplier, quoted_fare copied onto trips'],
      metrics: { sfrStage: 'OLTP schema', tables: 6, grain: 'one row per trip', sfrResult: '705 frozen at 1.4×' },
      beats: [
        { say: 'trips is one row per request; driver_id stays NULL until accepted.', show: ['trips', 'riders', 'drivers'], para: 0,
          fx: [{ fly: ['riders.rider_id', 'trips.rider_id'], kind: 'read' }, { pulse: 'trips.driver_id', tone: 'warn', at: 500 }] },
        { say: 'One timestamp column per milestone, stored as UTC instants.', show: ['trips'], para: 0,
          fx: [{ sweep: ['trips.requested_at', 'trips.accepted_at', 'trips.picked_up_at', 'trips.ended_at'] }] },
        { say: 'trip_events keeps every transition, one row per move.', show: ['trips', 'trip_events'], para: 0,
          fx: [{ fly: ['trips.status', 'trip_events.to_status'], kind: 'write', label: 'accepted' }, { pulse: 'trip_events.seq', at: 700 }] },
        { say: 'A partial unique index: one active trip per driver.', show: ['trips', 'one active trip per driver'], para: 1,
          fx: [{ lock: 'trips.driver_id', label: 'active: 1' }, { pulse: 'one active trip per driver', at: 400 }] },
        { say: 'Surge lives per cell and changes; 705’s 1.4× and $25.90 are copied onto the trip.', show: ['surge_cells', 'trips', 'price frozen on the trip'], para: 2,
          fx: [{ fly: ['surge_cells.multiplier', 'trips.surge_multiplier'], kind: 'write', label: '1.4×' }, { pulse: 'trips.quoted_fare', at: 800 }, { tag: ['trips.quoted_fare', '$25.90'], tone: 'info', at: 1000 }] },
      ],
      scene: { view: 'oltp', note: 'riders, drivers, cities → trips (status, milestones, frozen price) → trip_events; surge_cells is copied, not joined.' },
    },

    { // 3 — TECHNIQUE / state machine
      chapter: 'technique', short: 'State machine',
      title: 'The trip state machine, guarded in the database',
      body: [
        `Five states: <code>requested → accepted → picked_up → completed</code>, and <code>cancelled</code>, reachable from <code>requested</code> (rider cancels, or no driver within the timeout) and from <code>accepted</code> (rider or driver cancels). Once picked up, a trip can only end. Anything else, such as <code>completed → accepted</code>, is a bug the model should refuse.`,
        `The accept is a race: the offer for trip 703 can reach two drivers. Make the transition a <span class="term">conditional update</span> whose <code>WHERE</code> clause names the state it leaves:`
          + sql(`UPDATE trips
SET status = 'accepted',
    driver_id = 42,
    accepted_at = now()
WHERE trip_id = 703
  AND status = 'requested';`)
          + `Kai’s update matches 1 row and wins. A second driver’s update finds <code>status = 'accepted'</code> and matches 0 rows, so dispatch offers them something else. No lock is held while drivers think.`,
        `In the same transaction, append the move to <code>trip_events</code>: 703 seq 1 accepted at 18:31 by driver 42, seq 2 cancelled at 18:35 by the rider. The <code>trips</code> row says where the trip is; the events say how it got there, and they feed the warehouse.`,
      ],
      callout: { kind: 'tip', text: 'Every transition is UPDATE … WHERE status = <the state you leave>. The affected-row count tells you whether you won.' },
      aside: [
        { kind: 'interview', text: `The probe is “two drivers accept at once”. Weak answers read the status, check it in code, then write (a race). Strong answers put the precondition in the <code>WHERE</code> clause (compare-and-set), or use a DynamoDB <code>ConditionExpression</code> such as <code>#s = :requested</code>, and mention that the event append happens in the same transaction.` },
        { kind: 'practice', text: `Encode the legal moves once, as a small table <code>(from_status, to_status)</code> or a CHECK in a trigger, so that a new state (for example <code>driver_arrived</code>) is one row and not a hunt through services.` },
      ],
      changes: ['+ transitions as UPDATE … WHERE status = from', '+ trip_events row per transition, same transaction'],
      metrics: { sfrStage: 'state machine', tables: 6, grain: 'one row per transition', sfrResult: '1 winner, 0 rows for the rest' },
      beats: [
        { say: 'The happy path: requested, accepted, picked up, completed.', show: ['#s-requested', '#s-accepted', '#s-picked_up', '#s-completed', '#e-0', '#e-1', '#e-2'], para: 0,
          fx: [{ sweep: ['#s-requested', '#s-accepted', '#s-picked_up', '#s-completed'] }] },
        { say: 'Cancel is allowed before pickup only; after pickup a trip can only end.', show: ['#s-cancelled', '#e-c0', '#e-c1', '#el-c0', '#el-c1', '#no-cancel'], para: 0,
          fx: [{ pulse: '#s-cancelled', tone: 'bad' }, { pulse: '#no-cancel', at: 500 }] },
        { say: 'Kai accepts 703 with an UPDATE guarded by status = ‘requested’.', show: ['UPDATE trips SET', "WHERE trip_id = 703", '#s-requested', '#s-accepted'], para: 1,
          fx: [{ pulse: 'UPDATE trips SET' }, { pulse: "WHERE trip_id = 703", at: 400 }, { fly: ['#s-requested', '#s-accepted'], kind: 'write', label: 'driver 42', at: 800 }] },
        { say: 'A second driver’s identical UPDATE matches 0 rows: the offer moves on.', show: ['a second driver', '#s-accepted'], para: 1,
          fx: [{ fly: ['a second driver', '#s-accepted'], kind: 'bad', label: '0 rows' }, { lock: '#s-accepted', label: 'taken', at: 700 }] },
        { say: 'Each move is appended to trip_events: 703 accepted at 18:31, cancelled by the rider at 18:35.', show: ['#ev-1', '#ev-2', '#s-cancelled'], para: 2,
          fx: [{ grow: '#ev-1' }, { grow: '#ev-2', at: 500 }, { fly: ['#s-accepted', '#s-cancelled'], kind: 'write', label: 'rider', at: 900 }] },
      ],
      scene: { view: 'states', note: 'requested → accepted → picked_up → completed, or cancelled before pickup; the accept is a guarded UPDATE.' },
    },

    { // 4 — SOLUTION / accumulating snapshot
      chapter: 'solution', short: 'Facts & grain',
      title: 'The analytics model: an accumulating snapshot',
      body: [
        `A trip is a <b>process with milestones</b>, so its fact is an <span class="term">accumulating snapshot</span> (see Fact Table Types): <code>fct_trip</code>, grain <b>one row per trip request</b>, with a column per milestone (<code>requested_at</code>, <code>accepted_at</code>, <code>picked_up_at</code>, <code>completed_at</code>, <code>cancelled_at</code>), the current <code>status</code>, the frozen surge and fare, keys to <code>dim_city</code>, <code>dim_rider</code> and <code>dim_driver</code>, and <code>request_date</code>, the <b>local</b> date in the city’s zone.`,
        `Unlike a transaction fact, its rows are <b>updated</b>: when the pickup event for 705 lands, the load <code>MERGE</code>s on <code>trip_id</code> and fills <code>picked_up_at</code>. Trip 704 never gets an accept: its row keeps NULLs and ends <code>cancelled</code> with reason <code>no_driver</code>, which is exactly what the completion denominator needs.`,
        `Partition by <code>request_date</code> and cluster by <code>city_id</code>; updates then touch only the last day or two. Driver time needs a different grain, so a second fact, <code>fct_driver_state</code>, has <b>one row per driver state interval</b> (idle, en route, on trip). <code>dim_driver</code> is SCD type 2, so a trip joins to the vehicle and tier the driver had that day.`,
      ],
      callout: { kind: 'insight', text: 'Transaction fact: one row per event, never updated. Accumulating snapshot: one row per process instance, updated as milestones arrive. Trips are the textbook case.' },
      aside: [
        { kind: 'interview', text: `Name the fact type out loud: “fct_trip is an accumulating snapshot at trip grain; I MERGE milestone events into it.” Then mention late data: a completed event that arrives hours late updates a past partition, so the MERGE must be idempotent (see Late-Arriving &amp; Idempotent Loads).` },
        { kind: 'practice', text: `Keep the raw <code>trip_events</code> as a transaction fact too. The snapshot answers “how long did each step take”; the event log answers “how many trips were reassigned” and lets you rebuild the snapshot when a definition changes.` },
      ],
      changes: ['+ fct_trip (one row per trip request, accumulating)', '+ fct_driver_state (one row per state interval)', '+ dim_city (tz), dim_driver (SCD 2), dim_rider'],
      metrics: { sfrStage: 'warehouse', tables: '2 facts + 3 dims', grain: 'one row per trip', sfrResult: '5 SF trips, 3 completed' },
      beats: [
        { say: 'fct_trip: one row per trip request, a column per milestone.', show: ['#h-trip', '#h-req', '#h-acc', '#h-pick', '#h-end', 'one row per trip'], para: 0,
          fx: [{ sweep: ['#h-req', '#h-acc', '#h-pick', '#h-end'] }, { pulse: 'one row per trip', at: 800 }] },
        { say: '701 and 702 run the full path: accept, pickup, completed.', show: ['#trip-701', '#acc-701', '#pick-701', '#end-701', '#trip-702', '#acc-702', '#pick-702', '#end-702'], para: 0,
          fx: [{ sweep: ['#acc-701', '#pick-701', '#end-701'] }, { sweep: ['#acc-702', '#pick-702', '#end-702'], at: 700 }] },
        { say: 'When 705’s pickup lands, a MERGE fills that column in place.', show: ['#trip-705', '#pick-705', '#end-705', 'MERGE on trip_id', 'updated in place'], para: 1,
          fx: [{ fly: ['MERGE on trip_id', '#pick-705'], kind: 'write', label: '23:51' }, { pulse: '#end-705', at: 800 }, { tag: ['#end-705', 'next day'], tone: 'info', at: 1000 }] },
        { say: '703 stops at cancelled; 704 never gets a driver and keeps its NULLs.', show: ['#trip-703', '#end-703', '#trip-704', '#acc-704', '#pick-704', '#end-704'], para: 1,
          fx: [{ pulse: ['#end-703', '#end-704'], tone: 'bad' }, { tag: ['#acc-704', 'NULL'], tone: 'warn', at: 500 }] },
        { say: 'Wait is a difference of two milestones; surge rides along, frozen.', show: ['#wait-701', '#wait-702', '#wait-705', 'wait = picked_up_at', '#surge-705'], para: 0,
          fx: [{ sweep: ['#wait-701', '#wait-702', '#wait-705'] }, { pulse: '#surge-705', at: 700 }] },
        { say: 'Partition by the local request date so updates touch recent partitions only.', show: ['partition by request_date', 'surge and fare frozen'], para: 2,
          fx: [{ pulse: 'partition by request_date', tone: 'good' }] },
      ],
      scene: { view: 'snapshot', note: 'fct_trip for San Francisco, 6 March: one row per trip, milestone columns filled as events arrive.' },
    },

    { // 5 — TECHNIQUE / metric 1
      chapter: 'technique', short: 'Metric 1: rate',
      title: 'Completion rate and wait, per city per local day',
      body: [
        `<b>Definitions</b>: completion rate = completed ÷ all requests, by the request’s local date; average wait = mean of <code>picked_up_at − requested_at</code> over trips that were picked up. San Francisco on 6 March: 5 requests, 3 completed (701, 702, 705) = <b>60%</b>; waits 6, 10 and 11 minutes = <b>9.0 min</b>. São Paulo: 3 of 4 = <b>75%</b>, 6.0 min.`
          + sql(`SELECT c.city_name, t.request_date,
  COUNT(*) AS requests,
  COUNTIF(t.status = 'completed') AS completed,
  SAFE_DIVIDE(COUNTIF(t.status = 'completed'),
              COUNT(*)) AS completion_rate,
  AVG(TIMESTAMP_DIFF(t.picked_up_at,
        t.requested_at, SECOND)) / 60
    AS avg_wait_min
FROM fct_trip t
JOIN dim_city c USING (city_id)
WHERE t.request_date = '2026-03-06'
GROUP BY c.city_name, t.request_date;
-- San Francisco 5 3 0.60 9.0
-- São Paulo     4 3 0.75 6.0`),
        `<b>The time-zone trap</b>. San Francisco is UTC−8 that day, so its UTC day starts at 16:00 local. Group by <code>DATE(requested_at)</code> (UTC) and 703, 704 and 705 move to 7 March; of these five trips only 701 and 702 stay, and 6 March shows 100%. Compute <code>request_date = DATE(requested_at, c.tz)</code> once at load (BigQuery’s <code>DATE(timestamp, time_zone)</code>), and group by it.`,
        `<b>The other traps</b>. 704 (no driver) stays in the denominator: <code>COUNT(*)</code> counts it. 705 completed at 00:05 on 7 March but belongs to 6 March, because the day is the request’s. <code>AVG</code> skips the NULL waits of 703 and 704, which is the definition; say so. And today’s figure is not final while trips are still in progress, so publish a day once it has closed.`,
      ],
      callout: { kind: 'warn', text: 'A “per day” metric over many cities needs each city’s own day. Store the local date at load, from an IANA zone, and group by that, never by DATE() of a UTC timestamp.' },
      aside: [
        { kind: 'gotcha', text: `Use the IANA zone, not a fixed offset. US daylight saving time starts on 8 March 2026, so San Francisco moves from UTC−8 to UTC−7 and that local day has 23 hours. <code>America/Los_Angeles</code> handles it; a stored “−8” is wrong from 8 March.` },
        { kind: 'interview', text: `A common follow-up: “is the mean the right wait metric?” Strong answer: waits are skewed by a few long ones, so report p50 and p90 too, for example BigQuery <code>APPROX_QUANTILES(wait_sec, 100)[OFFSET(90)]</code>, and keep the mean for capacity models.` },
      ],
      changes: ['~ group by request_date (local), not DATE(requested_at)'],
      metrics: { sfrStage: 'metric 1', tables: '2 facts + 3 dims', grain: 'city × local day', sfrResult: 'SF 60% · 9.0 min' },
      beats: [
        { say: 'Five San Francisco requests on 6 March, local time.', show: ['#t-701', '#t-702', '#t-703', '#t-704', '#t-705', '#l-701', '#l-702', '#l-703', '#l-704', '#l-705'], para: 0,
          fx: [{ sweep: ['#l-701', '#l-702', '#l-703', '#l-704', '#l-705'] }] },
        { say: 'Three completed, with waits of 6, 10 and 11 minutes: 60% and 9.0 minutes.', show: ['#o-701', '#o-702', '#o-705', '#res-sf'], para: 0,
          fx: [{ sweep: ['#o-701', '#o-702', '#o-705'] }, { pulse: '#res-sf', tone: 'good', at: 800 }] },
        { say: 'São Paulo, on its own clock: 3 of 4, 6.0 minutes.', show: ['#res-sp'], para: 0,
          fx: [{ pulse: '#res-sp', tone: 'good' }] },
        { say: 'In UTC the same instants put 703, 704 and 705 on 7 March.', show: ['#u-703', '#u-704', '#u-705', '#l-703', '#l-704', '#l-705', '#res-utc'], para: 1,
          fx: [{ sweep: ['#u-703', '#u-704', '#u-705'] }, { pulse: '#res-utc', tone: 'bad', at: 800 }, { tag: ['#res-utc', '“100%”'], tone: 'bad', at: 1000 }] },
        { say: 'So compute the local request_date at load, from the city’s zone.', show: ['request_date = DATE(requested_at, city tz)'], para: 1,
          fx: [{ pulse: 'request_date = DATE(requested_at, city tz)', tone: 'good' }] },
        { say: '704 stays in the denominator; AVG skips NULL waits; 705 stays on its request day.', show: ['denominator: every request', 'AVG skips NULL pickups', 'by request day: 705', '#o-704'], para: 2,
          fx: [{ sweep: ['denominator: every request', 'AVG skips NULL pickups', 'by request day: 705'] }] },
      ],
      scene: { view: 'completion', note: 'SF trips in local time and UTC; grouped by local request date: SF 60% and 9.0 min, São Paulo 75% and 6.0 min.' },
      task: { kind: 'sql', title: 'Completion rate and wait, per city, local day',
        prompt: `<code>fct_trip</code> has one row per trip request. Its timestamps (<code>requested_at</code>, <code>picked_up_at</code>, <code>completed_at</code>) are <b>UTC</b>; <code>request_date</code> is the request’s <b>local</b> date, computed at load from the city’s zone. For the local day <b>6 March 2026</b>, return one row per city, columns <code>city_name</code>, <code>completion_rate</code> (completed ÷ all requests, as a fraction) and <code>avg_wait_min</code> (mean minutes from request to pickup, over trips that were picked up), ordered by <code>city_name</code>. Queries run on SQLite in your browser (SQLite dialect).`,
        setup: `CREATE TABLE dim_city (city_id INTEGER PRIMARY KEY, city_name TEXT, tz TEXT);
INSERT INTO dim_city VALUES (1, 'San Francisco', 'America/Los_Angeles'), (2, 'São Paulo', 'America/Sao_Paulo');
CREATE TABLE fct_trip (trip_id INTEGER PRIMARY KEY, city_id INTEGER, driver_id INTEGER, status TEXT,
  requested_at TEXT, picked_up_at TEXT, completed_at TEXT, request_date TEXT);
INSERT INTO fct_trip VALUES
 (700, 1, 42,   'completed', '2026-03-06 04:30:00', '2026-03-06 04:36:00', '2026-03-06 04:55:00', '2026-03-05'),
 (701, 1, 17,   'completed', '2026-03-06 16:00:00', '2026-03-06 16:06:00', '2026-03-06 16:30:00', '2026-03-06'),
 (702, 1, 17,   'completed', '2026-03-06 20:00:00', '2026-03-06 20:10:00', '2026-03-06 20:46:00', '2026-03-06'),
 (703, 1, 42,   'cancelled', '2026-03-07 02:30:00', NULL, NULL, '2026-03-06'),
 (704, 1, NULL, 'cancelled', '2026-03-07 05:00:00', NULL, NULL, '2026-03-06'),
 (705, 1, 42,   'completed', '2026-03-07 07:40:00', '2026-03-07 07:51:00', '2026-03-07 08:05:00', '2026-03-06'),
 (706, 2, 88,   'completed', '2026-03-06 10:10:00', '2026-03-06 10:15:00', '2026-03-06 10:40:00', '2026-03-06'),
 (707, 2, 91,   'completed', '2026-03-06 12:00:00', '2026-03-06 12:07:00', '2026-03-06 12:31:00', '2026-03-06'),
 (708, 2, 88,   'cancelled', '2026-03-06 16:00:00', NULL, NULL, '2026-03-06'),
 (709, 2, 93,   'completed', '2026-03-06 22:00:00', '2026-03-06 22:06:00', '2026-03-06 22:35:00', '2026-03-06'),
 (710, 2, NULL, 'cancelled', '2026-03-06 01:30:00', NULL, NULL, '2026-03-05');`,
        tables: ['fct_trip', 'dim_city'],
        starter: `SELECT c.city_name,
  NULL AS completion_rate,
  NULL AS avg_wait_min
FROM fct_trip t
JOIN dim_city c ON c.city_id = t.city_id
GROUP BY c.city_name
ORDER BY c.city_name;`,
        solution: `SELECT c.city_name,
  1.0 * SUM(t.status = 'completed') / COUNT(*) AS completion_rate,
  AVG((strftime('%s', t.picked_up_at) - strftime('%s', t.requested_at)) / 60.0)
    AS avg_wait_min
FROM fct_trip t
JOIN dim_city c ON c.city_id = t.city_id
WHERE t.request_date = '2026-03-06'
GROUP BY c.city_name
ORDER BY c.city_name;`,
        ordered: true,
        hints: [
          'Filter on <code>request_date</code>, the local day. <code>date(requested_at)</code> is the UTC day: in San Francisco it starts at 16:00 local time.',
          'Every request is in the denominator, including 704 that no driver took: <code>COUNT(*)</code>. Use <code>1.0 * SUM(t.status = \'completed\')</code> to avoid integer division.',
          'Minutes between two timestamps: <code>(strftime(\'%s\', b) - strftime(\'%s\', a)) / 60.0</code>, or <code>(julianday(b) - julianday(a)) * 1440</code>. <code>AVG</code> skips the NULL waits of trips never picked up, which is the definition.',
        ],
        explain: `San Francisco 0.6 and 9.0 minutes, São Paulo 0.75 and 6.0. Grouped by <code>date(requested_at)</code>, San Francisco’s 6 March holds 700, 701 and 702 (700 was requested at 20:30 on the 5th, local time) and reads 100%, while 703 to 705 move to the 7th. Treating a missing pickup as a 0-minute wait (<code>COALESCE</code>) gives 5.4 minutes. And 705 completed after midnight, but it belongs to its request day.` },
    },

    { // 6 — TECHNIQUE / metric 2
      chapter: 'technique', short: 'Metric 2: util',
      title: 'Driver utilisation from state intervals',
      body: [
        `<b>Definition</b>: on-trip seconds ÷ online seconds, per driver and local day. <code>fct_driver_state</code> holds Dev’s day as intervals: online 07:45 to 13:45 (360 minutes), on trip 08:06–08:30 for 701 and 12:10–12:46 for 702 (24 + 36 = 60 minutes). Utilisation = 60 ÷ 360 = <b>16.7%</b>. If the business counts driving to the pickup as working, add the en-route minutes (5 + 7): 72 ÷ 360 = 20.0%. Say which.`,
        sql(`WITH clipped AS (
  SELECT s.driver_id, s.state, d AS local_day,
    GREATEST(s.start_ts, TIMESTAMP(d, c.tz)) AS t0,
    LEAST(s.end_ts, TIMESTAMP(
      DATE_ADD(d, INTERVAL 1 DAY), c.tz)) AS t1
  FROM fct_driver_state s
  JOIN dim_city c USING (city_id)
  CROSS JOIN UNNEST(GENERATE_DATE_ARRAY(
    DATE(s.start_ts, c.tz),
    DATE(s.end_ts, c.tz))) AS d)
SELECT driver_id, local_day,
  SAFE_DIVIDE(
    SUM(IF(state = 'on_trip',
      TIMESTAMP_DIFF(t1, t0, SECOND), 0)),
    SUM(TIMESTAMP_DIFF(t1, t0, SECOND))
  ) AS utilisation
FROM clipped
GROUP BY driver_id, local_day;
-- 17  2026-03-06  0.167`),
        `<b>The trap</b>: intervals cross midnight. Kai drove 705 from 23:51 to 00:05. Credit it all to the start day and 6 March gets 14 minutes it does not own; drop it and both days lose. The query <b>clips</b> each interval at local midnight: 9 minutes on 6 March, 5 on 7 March. Durations are summed before dividing; never average per-interval ratios.`,
      ],
      callout: { kind: 'tip', text: 'Ratios of time are SUM(numerator seconds) ÷ SUM(denominator seconds) over intervals clipped to the reporting day.' },
      aside: [
        { kind: 'interview', text: `Interviewers like to ask “where do the intervals come from?” Answer: the driver app’s online/offline toggles plus the trip state changes, turned into intervals with <code>LEAD(ts) OVER (PARTITION BY driver_id ORDER BY ts)</code> as the end time (see SQL Window Patterns). An interval with no end yet is still open and is excluded until it closes.` },
        { kind: 'gotcha', text: `Do not compute utilisation from <code>fct_trip</code> alone. It has no online time, and a driver who was online for 10 hours with 2 trips looks the same as one online for 1 hour with 2 trips.` },
      ],
      changes: ['+ intervals clipped at local midnight', '~ utilisation = Σ on_trip s ÷ Σ online s'],
      metrics: { sfrStage: 'metric 2', tables: '2 facts + 3 dims', grain: 'driver × local day', sfrResult: 'Dev 16.7%' },
      beats: [
        { say: 'Dev’s day as intervals: online from 07:45 to 13:45, 360 minutes.', show: ['#row-dev', '#d-idle-1', '#d-idle-2', '#d-idle-3', '#lab-on', '#lab-off', '#tot-online'], para: 0,
          fx: [{ sweep: ['#d-idle-1', '#d-er-701', '#d-ot-701', '#d-idle-2', '#d-er-702', '#d-ot-702', '#d-idle-3'] }, { pulse: '#tot-online', at: 1200 }] },
        { say: 'On trip for 701 (24 minutes) and 702 (36 minutes): 60 in all.', show: ['#d-ot-701', '#d-ot-702', '#lab-701', '#lab-702', '#tot-trip'], para: 0,
          fx: [{ pulse: ['#d-ot-701', '#d-ot-702'], tone: 'good' }, { fly: ['#d-ot-702', '#tot-trip'], kind: 'read', label: '60', at: 600 }] },
        { say: 'Utilisation = 60 ÷ 360 = 16.7%.', show: ['#tot-trip', '#tot-online', '#tot-util'], para: 0,
          fx: [{ fly: ['#tot-trip', '#tot-util'], kind: 'flush' }, { pulse: '#tot-util', tone: 'good', at: 600 }] },
        { say: 'Counting en route as working adds 12 minutes: 20.0%. Pick one and say it.', show: ['#d-er-701', '#d-er-702', '#tot-eng'], para: 0,
          fx: [{ pulse: ['#d-er-701', '#d-er-702'], tone: 'warn' }, { pulse: '#tot-eng', at: 500 }] },
        { say: 'Kai’s 705 runs from 23:51 to 00:05, across local midnight.', show: ['#row-kai', '#k-er', '#k-a', '#k-b', '#k-mid', '#ktk-1'], para: 2,
          fx: [{ pulse: '#k-mid', tone: 'warn' }, { split: '#k-a', at: 400 }] },
        { say: 'Clip it: 9 minutes belong to 6 March, 5 to 7 March.', show: ['#k-a', '#k-b', '#k-lab-a', '#k-lab-b', 'clip intervals at local midnight'], para: 2,
          fx: [{ tint: ['#k-a', 'green'] }, { tint: ['#k-b', 'blue'], at: 300 }, { pulse: 'clip intervals at local midnight', tone: 'good', at: 600 }] },
      ],
      scene: { view: 'utilisation', note: 'Dev online 360 minutes, 60 on trip: 16.7%. Kai’s 705 is split 9 + 5 minutes at local midnight.' },
      task: { kind: 'sql', title: 'Driver utilisation, clipped at local midnight',
        prompt: `<code>fct_driver_state</code> has one row per driver state interval (<code>idle</code>, <code>en_route</code>, <code>on_trip</code>); together a driver’s intervals cover all of their online time. Timestamps are UTC. <code>city_days</code> gives each city’s local day as a UTC range <code>[day_start, day_end)</code>. Return <b>one row per driver per local day</b> they were online, columns <code>driver_id</code>, <code>local_day</code> and <code>utilisation</code> = on-trip time ÷ online time in that local day (a fraction), ordered by <code>driver_id</code>, <code>local_day</code>. An interval that crosses midnight counts in both days, split at midnight.`,
        setup: `CREATE TABLE city_days (city_id INTEGER, local_day TEXT, day_start TEXT, day_end TEXT);
INSERT INTO city_days VALUES
 (1, '2026-03-05', '2026-03-05 08:00:00', '2026-03-06 08:00:00'),
 (1, '2026-03-06', '2026-03-06 08:00:00', '2026-03-07 08:00:00'),
 (1, '2026-03-07', '2026-03-07 08:00:00', '2026-03-08 08:00:00');
CREATE TABLE fct_driver_state (driver_id INTEGER, city_id INTEGER, state TEXT, start_ts TEXT, end_ts TEXT);
INSERT INTO fct_driver_state VALUES
 (17, 1, 'idle',     '2026-03-06 15:45:00', '2026-03-06 16:01:00'),
 (17, 1, 'en_route', '2026-03-06 16:01:00', '2026-03-06 16:06:00'),
 (17, 1, 'on_trip',  '2026-03-06 16:06:00', '2026-03-06 16:30:00'),
 (17, 1, 'idle',     '2026-03-06 16:30:00', '2026-03-06 20:03:00'),
 (17, 1, 'en_route', '2026-03-06 20:03:00', '2026-03-06 20:10:00'),
 (17, 1, 'on_trip',  '2026-03-06 20:10:00', '2026-03-06 20:46:00'),
 (17, 1, 'idle',     '2026-03-06 20:46:00', '2026-03-06 21:45:00'),
 (42, 1, 'idle',     '2026-03-07 02:00:00', '2026-03-07 02:31:00'),
 (42, 1, 'en_route', '2026-03-07 02:31:00', '2026-03-07 02:35:00'),
 (42, 1, 'idle',     '2026-03-07 02:35:00', '2026-03-07 07:41:00'),
 (42, 1, 'en_route', '2026-03-07 07:41:00', '2026-03-07 07:51:00'),
 (42, 1, 'on_trip',  '2026-03-07 07:51:00', '2026-03-07 08:05:00'),
 (42, 1, 'idle',     '2026-03-07 08:05:00', '2026-03-07 08:35:00');`,
        tables: ['fct_driver_state', 'city_days'],
        starter: `SELECT s.driver_id, d.local_day,
  NULL AS utilisation
FROM fct_driver_state s
JOIN city_days d
  ON d.city_id = s.city_id
 AND s.start_ts >= d.day_start
 AND s.start_ts < d.day_end
GROUP BY s.driver_id, d.local_day
ORDER BY s.driver_id, d.local_day;`,
        solution: `WITH clipped AS (
  SELECT s.driver_id, s.state, d.local_day,
    MAX(s.start_ts, d.day_start) AS t0,
    MIN(s.end_ts, d.day_end) AS t1
  FROM fct_driver_state s
  JOIN city_days d
    ON d.city_id = s.city_id
   AND s.start_ts < d.day_end
   AND s.end_ts > d.day_start)
SELECT driver_id, local_day,
  SUM(CASE WHEN state = 'on_trip' THEN julianday(t1) - julianday(t0) ELSE 0 END)
    / SUM(julianday(t1) - julianday(t0)) AS utilisation
FROM clipped
GROUP BY driver_id, local_day
ORDER BY driver_id, local_day;`,
        ordered: true,
        hints: [
          'Join each interval to every local day it <b>overlaps</b>: <code>s.start_ts &lt; d.day_end AND s.end_ts &gt; d.day_start</code>. The starter joins on the start time only, so Kai’s trip 705 lands wholly on 6 March.',
          'Clip each piece to the day: in SQLite the two-argument <code>MAX(a, b)</code> and <code>MIN(a, b)</code> are scalar, so <code>MAX(s.start_ts, d.day_start)</code> and <code>MIN(s.end_ts, d.day_end)</code> work on these text timestamps.',
          'Sum durations first, then divide: <code>SUM(on-trip days) / SUM(all days)</code> with <code>julianday(t1) - julianday(t0)</code>. Never average the per-interval ratios.',
        ],
        explain: `Dev (17) 60 ÷ 360 = 0.167 on 6 March. Kai (42) was online from 18:00 to 00:35 local: 6 March has 360 minutes online and 9 on trip (0.025), 7 March 35 minutes online and 5 on trip (0.143). Credit intervals to their start day and 6 March gets all 14 minutes of 705 (14 ÷ 365) while 7 March shows 0. Grouping by the UTC date puts all of Kai’s evening on 7 March.` },
    },

    { // 7 — NUMBERS / curveball: scale
      chapter: 'numbers', short: 'Hot cities',
      title: 'Curveball: location pings and a hot city',
      body: [
        `<em>“We are now 100× bigger, and dispatch needs the nearest idle drivers in under 100 ms. What changes?”</em> The biggest write stream is not trips; it is <b>location</b>. Say each online driver’s app reports every 4 seconds: 1,000,000 drivers make <b>250,000 location writes a second</b>, about 21.6 billion rows a day. That never goes into the <code>trips</code> database.`,
        `Live location goes to an <b>in-memory geo index</b> keyed by an H3 cell id, so “drivers near this point” reads the rider’s cell and its neighbours. Keying anything by <code>city_id</code> makes San Francisco one partition, and if it holds 8% of the pings that is 20,000 writes a second on one key, about 20 times what a single DynamoDB partition accepts. Even cells get hot: at 23:30 downtown, one cell can hold 118 idle drivers after an event, so dense areas use a finer H3 resolution.`,
        `The system of record stays boring: <code>trips</code> sharded by <code>trip_id</code>, with <code>city_id</code> a column. In the warehouse, pings land in their own table, partitioned by date and clustered by city and cell, with shorter retention than trips.`,
      ],
      callout: { kind: 'insight', text: 'Find the largest write stream and the key it concentrates on. Here that is location pings concentrated by place: shard by cell and keep them out of the transactional store.' },
      calc: {
        title: 'Location pings at scale',
        intro: 'How many writes the live-location store takes, and how hot one city gets.',
        inputs: [
          { id: 'd', label: 'Drivers online', min: 10000, max: 5000000, value: 1000000, log: true, fmt: fmt.big },
          { id: 'i', label: 'Ping interval', min: 1, max: 30, step: 1, value: 4, fmt: v => `${v} s` },
          { id: 's', label: 'Share in the hottest city', min: 1, max: 30, step: 1, value: 8, fmt: v => `${v}%` },
        ],
        outputs: [
          { label: 'Location writes per second', value: v => v.d / v.i, fmt: fmt.big },
          { label: 'Rows per day', value: v => v.d / v.i * 86400, fmt: fmt.big },
          { label: 'Hottest city, writes/s', value: v => v.d / v.i * v.s / 100, fmt: fmt.big, tone: v => (v.d / v.i * v.s / 100 > 1000 ? 'bad' : 'good') },
          { label: 'Partitions if keyed by city (1,000 writes/s each)', value: v => Math.max(1, Math.ceil(v.d / v.i * v.s / 100 / 1000)), fmt: fmt.int },
        ],
        bars: {
          title: 'Writes per second',
          log: true,
          fmt: fmt.big,
          items: v => [
            { label: 'All location writes', value: v.d / v.i },
            { label: 'Hottest city', value: v.d / v.i * v.s / 100, tone: v.d / v.i * v.s / 100 > 1000 ? 'bad' : 'good' },
            { label: 'One partition key’s limit', value: 1000, tone: 'warn' },
          ],
        },
        note: v => {
          const hot = v.d / v.i * v.s / 100;
          return hot > 1000
            ? `The hottest city alone writes <b>${fmt.big(hot)}</b>/s, ${fmt.int(Math.ceil(hot / 1000))}× one key’s limit. Key live location by H3 cell, not by city.`
            : `The hottest city writes <b>${fmt.big(hot)}</b>/s, within one key’s limit; cells still spread the load as you grow.`;
        },
      },
      aside: [
        { kind: 'interview', text: `Give numbers: “1M drivers every 4 s is 250k writes a second; SF at 8% is 20k a second on one key, so I shard by H3 cell and keep pings in memory with a TTL.” Uber’s open-source H3 grid is the expected vocabulary; geohash or S2 cells are fine alternatives.` },
        { kind: 'practice', text: `For analytics you rarely need every ping. Keep the full stream briefly for map-matching and fraud checks, and roll it up into per-trip routes and per-cell supply counts (a periodic snapshot: one row per cell per 5 minutes) for long-term use.` },
      ],
      changes: ['+ live location: in-memory, keyed by H3 cell, TTL', '~ trips sharded by trip_id', '+ fct_location_ping (date partition, cluster city, cell)'],
      metrics: { sfrStage: 'curveball: scale', tables: '+ geo index', grain: 'one row per ping', sfrResult: '250k writes/s → by cell' },
      beats: [
        { say: 'Every online driver pings: 1M drivers every 4 s is 250,000 writes a second.', show: ['#pings'], para: 0,
          fx: [{ pulse: '#pings', tone: 'warn' }, { tag: ['#pings', '21.6 B/day'], tone: 'warn', at: 500 }] },
        { say: 'Key it by city and San Francisco is one hot partition.', show: ['#by-city'], para: 1,
          fx: [{ pulse: '#by-city', tone: 'bad' }, { cross: '#by-city', at: 600 }] },
        { say: 'Key the live index by H3 cell instead: nearby drivers are the rider’s cell and its neighbours.', show: ['#by-cell', '#h-grid', '#cell-1-2', '#cell-2-1', '#cell-2-3', '#cell-3-2'], para: 1,
          fx: [{ pulse: '#by-cell', tone: 'good' }, { sweep: ['#cell-1-2', '#cell-2-1', '#cell-2-3', '#cell-3-2'], at: 400 }] },
        { say: 'Even a cell gets hot: 118 drivers downtown after an event. Split it finer.', show: ['#cell-hot', 'one event, one cell', 'split it: a finer H3'], para: 1,
          fx: [{ pulse: '#cell-hot', tone: 'bad' }, { pulse: 'split it: a finer H3', tone: 'good', at: 600 }] },
        { say: 'Trips stay sharded by trip_id; the warehouse clusters pings by city and cell.', show: ['#trips-shard', '#wh'], para: 2,
          fx: [{ pulse: '#trips-shard', tone: 'good' }, { pulse: '#wh', at: 400 }] },
      ],
      scene: { view: 'geo', note: 'Drivers per H3 cell in San Francisco at 23:30, and where each kind of write goes at 100× scale.' },
    },

    { // 8 — TRADE-OFF / curveball: change
      chapter: 'tradeoff', short: 'Pooled rides',
      title: 'Curveball: pooled rides, one car and many riders',
      body: [
        `<em>“We are launching pooled rides: one car, several riders, each with their own pickup and drop-off.”</em> The trip was doing two jobs: a rider’s request and a car’s journey. Split them. A new <code>rides</code> table is the vehicle journey (driver, start, end); each <code>trips</code> row is still one rider’s request and gains <code>ride_id</code>. <code>ride_stops</code> orders the pickups and drop-offs. A solo trip is simply a ride with one trip, so every query treats both the same way.`,
        `On 7 March in São Paulo, Luz drives ride 9001: picks up Fe (trip 710) at 08:00 and Gil (711) at 08:07, drops Fe at 08:20 and Gil at 08:31. Each rider has a status, a wait and a fare of their own; the driver has one journey.`,
        `Now the two metrics live at <b>two grains</b>. Completion and wait stay on <code>fct_trip</code>, one row per rider request, unchanged. Utilisation must count the car once: <code>fct_ride</code>, one row per vehicle journey, says Luz was on the road for 31 minutes. Summing the riders’ trips gives 20 + 24 = 44 minutes, and with enough pooling a driver’s utilisation passes 100%.`,
      ],
      callout: { kind: 'warn', text: 'When one thing becomes many-to-one, ask which metrics are per child and which per parent. Summing child durations double-counts the parent’s time.' },
      aside: [
        { kind: 'interview', text: `This tests whether the model bends without breaking. Strong answers add one entity (rides) and one foreign key (trips.ride_id), keep the existing grain of fct_trip so old metrics do not move, and add fct_ride for vehicle-level metrics. Weak answers add rider2_id, rider3_id columns to trips.` },
        { kind: 'gotcha', text: `Migrate with expand and contract: add <code>rides</code> and a nullable <code>trips.ride_id</code>, backfill one ride per historical trip, switch readers, then make it NOT NULL. Keep <code>driver_id</code> on trips during the transition (see Expand &amp; Contract).` },
      ],
      changes: ['+ rides (ride_id, driver_id, started_at, ended_at)', '+ trips.ride_id', '+ ride_stops (ride_id, seq, trip_id, kind)', '+ fct_ride (one row per vehicle journey)'],
      metrics: { sfrStage: 'curveball: change', tables: '+ rides, ride_stops', grain: 'trip and ride', sfrResult: '31 min, not 44' },
      beats: [
        { say: 'A new rides table: the car’s journey, with the driver.', show: ['rides'], para: 0,
          fx: [{ grow: 'rides' }, { pulse: 'rides.driver_id', at: 500 }] },
        { say: 'Each trip is still one rider’s request and points to its ride.', show: ['trips', 'rides', 'N : 1'], para: 0,
          fx: [{ pulse: 'trips.ride_id', tone: 'good' }, { fly: ['trips.ride_id', 'rides.ride_id'], kind: 'read', label: '9001', at: 500 }] },
        { say: 'ride_stops orders the pickups and drop-offs: Fe at 08:00, Gil at 08:07…', show: ['ride_stops', 'rides'], para: 1,
          fx: [{ sweep: ['ride_stops.1 · pick up', 'ride_stops.2 · pick up', 'ride_stops.3 · drop off', 'ride_stops.4 · drop off'] }] },
        { say: 'Completion and wait stay per rider in fct_trip; fct_ride counts the car.', show: ['#f-trip', '#f-ride'], para: 2,
          fx: [{ pulse: '#f-trip', tone: 'good' }, { grow: '#f-ride', at: 400 }] },
        { say: 'Summing riders’ trips gives 44 minutes; the car was on the road for 31.', show: ['#f-double', '#f-once', 'completion stays per rider'], para: 2,
          fx: [{ cross: '#f-double' }, { pulse: '#f-once', tone: 'good', at: 500 }, { pulse: 'completion stays per rider', at: 900 }] },
      ],
      scene: { view: 'pool', note: 'trips N : 1 rides, ordered by ride_stops; fct_trip per rider, fct_ride per vehicle journey (31 minutes, not 44).' },
    },

    { // 9 — INSIGHT / quiz
      chapter: 'insight', short: 'Follow-ups',
      title: 'The interviewer’s follow-ups',
      body: [
        `With the model and both queries on the board, the interviewer tests the decisions one at a time: the guarded accept, the frozen price, the local day, and the grain after pooling.`,
        `Answer with the tables and numbers you have: trip 703 and driver 42, 705’s 1.4×, Kai’s 9 + 5 minutes, Luz’s 31 minutes.`,
      ],
      callout: { kind: 'tip', text: 'Tie every answer to a column, a constraint or a grain you drew, and to one number from the example.' },
      aside: [
        { kind: 'interview', text: `If a follow-up reveals a gap, fix the model on the board (“then I’d add …”). Adjusting a design under questioning is scored as a strength, not a weakness.` },
      ],
      quiz: [
        {
          q: `Kai and another driver both tap Accept on trip <code>703</code> within 50 ms. What guarantees exactly one of them gets it?`,
          answer: 2,
          options: [
            { text: 'Dispatch reads the status first and only then sends the UPDATE', why: 'Both requests can read ‘requested’ before either writes. A read-then-write in application code is the race, not the fix.' },
            { text: 'The partial unique index on driver_id for active trips', why: 'That index stops one driver holding two active trips. Two different drivers taking the same trip do not collide on it.' },
            { text: 'UPDATE … WHERE trip_id = 703 AND status = ‘requested’', why: 'Right. The database applies the condition atomically: the first update matches 1 row, the second matches 0, and dispatch offers that driver another trip.' },
            { text: 'A unique index on trip_events (trip_id, seq)', why: 'It stops two events with the same sequence number, but it only helps if both writers pick the same seq; the trip row itself still needs the guard.' },
          ],
        },
        {
          q: `Why store <code>surge_multiplier</code> and <code>quoted_fare</code> on trip 705 instead of joining <code>surge_cells</code> when reporting?`,
          answer: 0,
          options: [
            { text: 'The cell’s multiplier keeps changing; the trip must keep the price Di accepted', why: 'Right. surge_cells holds a new multiplier every few minutes. The 1.4× and $25.90 at 23:40 are the contract, and finance must reproduce them exactly.' },
            { text: 'Joining two tables is too slow at 20M trips a day', why: 'Speed is a side benefit. The join is wrong, not slow: it returns the multiplier at query time, or needs an exact point-in-time match nobody guarantees.' },
            { text: 'Normalization forbids storing a value that exists in another table', why: 'The value on the trip is a different fact, the agreed price, not a copy of the current one. Point-in-time values on a transaction are normal design.' },
            { text: 'So the surge_cells table can be deleted after each trip ends', why: 'surge_cells is still needed for pricing new requests and for surge analysis; freezing the price on the trip does not make it disposable.' },
          ],
        },
        {
          q: `Kai was on trip 705 from 23:51 on 6 March to 00:05 on 7 March (San Francisco time). How many on-trip minutes count for 6 March?`,
          answer: 3,
          options: [
            { text: '14: the whole interval belongs to the day it started', why: 'That credits 6 March with 5 minutes that happened on 7 March, and Kai’s online time on 7 March then has on-trip time missing.' },
            { text: '0: intervals that cross midnight are dropped', why: 'Dropping them loses real work on both days, and long overnight trips would vanish from utilisation entirely.' },
            { text: '14, but only if the trip is grouped by request date', why: 'Request date is right for trip-level metrics such as completion. Utilisation is about time, so time is split by the day it happened.' },
            { text: '9: the interval is clipped at local midnight', why: 'Right. From 23:51 to 00:00 is 9 minutes on 6 March; the other 5 go to 7 March. The query clips each interval to the local day before summing.' },
          ],
        },
        {
          q: `After pooled rides launch, some drivers show utilisation above 100%. What went wrong?`,
          answer: 1,
          options: [
            { text: 'Pooled trips need a different time zone for their request_date', why: 'Time zones are the same for pooled and solo trips. The overflow is in the numerator, not in which day the minutes land on.' },
            { text: 'On-trip time was summed from rider trips, double counting overlaps', why: 'Right. Fe’s 20 minutes and Gil’s 24 overlap; the car was busy 31. Utilisation must come from rides or driver intervals, at vehicle grain.' },
            { text: 'Online time is now counted once per rider instead of per driver', why: 'Counting online time per rider would make the denominator larger and the ratio smaller, not push it above 100%.' },
            { text: 'fct_trip should have been changed to one row per ride', why: 'That would break completion and wait, which are per rider. The fix is a second fact at ride grain, not changing the first.' },
          ],
        },
      ],
      metrics: { sfrStage: 'follow-ups', tables: '2 facts + 3 dims', grain: 'trip and ride', sfrResult: '4 follow-ups' },
      beats: [
        { say: 'The race on Accept tests the guarded update.', show: ['#fq-1', '#h-quiz'], para: 0,
          fx: [{ pulse: '#fq-1' }] },
        { say: 'The surge question tests point-in-time values on the transaction.', show: ['#fq-2'], para: 0,
          fx: [{ pulse: '#fq-2' }] },
        { say: 'Kai’s midnight trip and pooled utilisation test the day boundary and the grain.', show: ['#fq-3', '#fq-4'], para: 0,
          fx: [{ pulse: '#fq-3' }, { pulse: '#fq-4', at: 400 }] },
        { say: 'Answer with your tables and your numbers.', show: ['answer with the tables you drew'], para: 1,
          fx: [{ pulse: 'answer with the tables you drew', tone: 'good' }] },
      ],
      scene: { view: 'quiz', note: 'Four follow-ups: the accept race, the frozen price, the midnight split, and pooled utilisation.' },
    },

    { // 10 — RECAP
      chapter: 'recap', short: 'Rubric',
      title: 'What a strong answer showed',
      body: [
        `<b>Strong signals</b>: the three denominators and the local day pinned first; a trip row with a nullable driver, milestone timestamps and a frozen price; a state machine enforced by <code>UPDATE … WHERE status = …</code> and logged in <code>trip_events</code>; <code>fct_trip</code> named as an accumulating snapshot and <code>fct_driver_state</code> as intervals; SQL that groups by the local request date and clips intervals at local midnight; location pings sized and sharded by cell; pooled rides absorbed by a new entity and a second grain.`,
        `<b>The three classic mistakes</b>: grouping by the UTC date (San Francisco’s evening moves to tomorrow and 6 March shows 100%); joining to the current surge table to price old trips; and computing utilisation from trips, which has no online time and, after pooling, double counts the car.`,
      ],
      callout: { kind: 'insight', text: 'Lifecycle entities get a guarded state column, an event log and an accumulating snapshot. Every daily metric gets its city’s clock.' },
      aside: [
        { kind: 'tryit', text: `Extend the case to scheduled rides (booked for 07:00 tomorrow). Which milestone column does <code>fct_trip</code> gain, and does the wait metric start at the request or at the scheduled time?` },
        { kind: 'interview', text: `Close with a 60-second summary: definitions, OLTP tables and the two guards, the two facts and their grains, the two queries and their traps, the two curveballs. It shows the interviewer the whole model fits in your head.` },
      ],
      metrics: { sfrStage: 'recap', tables: '6 OLTP + 2 facts', grain: 'trip · interval', sfrResult: 'SF 60% · 9.0 min · Dev 16.7%' },
      beats: [
        { say: 'OLTP: trips with a guarded status and a frozen price, trip_events, cities with zones.', show: ['trips', 'trip_events', 'cities', 'OLTP'], para: 0,
          fx: [{ sweep: ['trips', 'trip_events', 'cities'] }] },
        { say: 'Warehouse: fct_trip, one row per trip; fct_driver_state, one row per interval.', show: ['fct_trip', 'fct_driver_state', 'Warehouse'], para: 0,
          fx: [{ fly: ['trips', 'fct_trip'], kind: 'flush' }, { fly: ['trip_events', 'fct_driver_state'], kind: 'flush', at: 400 }] },
        { say: 'The answers: SF 60% and 9.0 minutes, São Paulo 75% and 6.0, Dev 16.7%.', show: ['#ans-sf', '#ans-sp', '#ans-dev', 'fct_trip', 'fct_driver_state'], para: 0,
          fx: [{ sweep: ['#ans-sf', '#ans-sp', '#ans-dev'] }] },
        { say: 'Curveballs: shard pings by cell; pooled rides get their own entity and grain.', show: ['#ans-geo', '#ans-pool'], para: 0,
          fx: [{ pulse: ['#ans-geo', '#ans-pool'] }] },
        { say: 'The classic mistakes: UTC days, joined surge, utilisation from trips.', show: ['#ans-sf', '#ans-dev', 'cities'], para: 1,
          fx: [{ pulse: '#ans-sf', tone: 'warn' }, { tag: ['#ans-dev', 'from intervals'], tone: 'warn', at: 400 }] },
      ],
      scene: { view: 'recap', note: 'OLTP tables → warehouse facts → the computed answers and the curveball decisions.' },
    },
  ],
};
