/* content/case-home-rentals.js — "Case: Home-Rental Marketplace", as DATA.
   An interview case study: "Design the data model for an Airbnb-style
   marketplace, then write SQL for occupancy and search-to-book conversion."
   Scene: db/case-home-rentals-scene.js.

   One story: host Maya's listing L10 "Alfama loft" in Lisbon, April 2027.
   16 booked nights (B0 dev 2, B1 ada 4, B2 ben 3, B3 cara 7), 4 blocked,
   10 open → occupancy 16 / 26 = 61.5 %. Apr 1 search cohort: 5 searchers,
   8 searches, 2 confirmed bookers within 7 days → 40 %. */

import { fmt } from '../db/learn-cards.js';

/* calendar-size arithmetic for the scale step */
const denseRows = v => v.listings * v.horizon;
const decBytes = b => {
  const u = ['B', 'KB', 'MB', 'GB', 'TB', 'PB']; let i = 0;
  while (b >= 1000 && i < u.length - 1) { b /= 1000; i++; }
  return `${fmt.dec(b, b < 10 && i ? 1 : 0)} ${u[i]}`;
};

export const caseHomeRentalsLesson = {
  id: 'case-home-rentals',
  title: 'Case: Home-Rental Marketplace',
  group: 'Interview Case Studies',
  summary: 'A full mock of the classic round: model an Airbnb-style marketplace (hosts, listings, a per-night calendar, bookings that never double-sell, two-sided reviews), build the star behind it, then write SQL for occupancy per listing per month and search-to-book conversion, and handle the calendar-at-scale and cancellation-policy curveballs.',
  minutes: 18,
  level: 'advanced',
  metrics: ['tables', 'grain', 'hrOccupancy', 'convRate'],
  legend: [],
  goals: [
    { text: 'Clarify the prompt and agree the assumptions', step: 0 },
    { text: 'Entities, cardinality and the access patterns', step: 1 },
    { text: 'OLTP tables: a calendar row per listing-night', step: 2 },
    { text: 'The star: three facts at three grains, SCD2 dim_listing', step: 3 },
    { text: 'SQL: occupancy per listing per month', step: 4 },
    { text: 'SQL: search-to-book conversion', step: 5 },
    { text: 'Curveball: an 8 M-listing availability calendar', step: 6 },
    { text: 'Curveball: cancellation policies and experiences', step: 7 },
    { text: 'Follow-up questions', step: 8 },
    { text: 'What a strong answer shows', step: 9 },
  ],

  check: {
    q: `The interviewer asks: "Search must return Lisbon listings free for every night of Apr 22–29 for 2 guests, in under 200 ms, across 8 M listings." Which design do you propose?`,
    answer: 1,
    options: [
      { text: 'Query <code>listing_calendar</code> in the OLTP database with <code>GROUP BY listing_id HAVING COUNT(*) = 7</code> for every request.', why: 'The calendar is sharded by listing and holds billions of rows; a scatter-gather aggregate per search competes with booking writes and will not meet 200 ms at search volume.' },
      { text: 'A search index per listing (city, guests, price, a 365-bit availability map) kept fresh from calendar CDC; recheck the nights in OLTP when booking.', why: 'Right. Search reads a compact, denormalised copy built for the filter (one bit per night is about 46 bytes per listing). It may lag by seconds, so the booking path still claims nights under the primary key.' },
      { text: 'Answer from the warehouse’s daily snapshot of the full forward calendar, partitioned by night.', why: 'The warehouse is a day stale and built for analysis, not for millisecond lookups. A guest would see nights that were booked this morning as free.' },
      { text: 'Add an <code>is_available</code> attribute to the SCD2 <code>dim_listing</code> and filter on the current row.', why: 'Availability is per night, not per listing, and changes with every booking. Versioning it in a dimension would create a new row per booking and still not answer “free for these 7 nights”.' },
    ],
  },

  steps: [
    { // 0 — PROMPT & CLARIFY
      chapter: 'setup', short: 'The prompt',
      title: 'The prompt, and the questions to ask first',
      body: [
        `The interviewer says: <em>"Design the data model for an Airbnb-style home-rental marketplace. Then we'll write some metrics."</em> A weak answer starts drawing tables. A strong one spends two minutes scoping: <b>which surfaces</b> (search, listing page, booking, host tools), <b>what scale</b>, <b>which decisions the data drives</b> (pricing, search ranking, host quality), <b>how fresh</b> each answer must be, and <b>whether history matters</b>.`,
        `Then say the agreed assumptions out loud and write them down: stays are priced <b>per night</b> by the host; about <b>8 M listings</b> with a 12-month bookable calendar; a night is <b>never sold twice</b>; search must be live while metrics are daily; the reporting day is the <b>market's local date</b> (Lisbon is UTC+1 in April); reviews are two-sided, left after checkout.`,
        `We'll follow one host through the whole case: Maya's listing <b>L10</b>, "Alfama loft" in Lisbon, and its April 2027 calendar, with guests dev, ada, ben and cara.`,
      ],
      callout: { kind: 'tip', text: 'Clarifying questions are scored. Each one should change the design: scale changes storage, freshness changes where a query runs, history changes the dimension type.' },
      aside: [
        { kind: 'interview', text: `The interviewer is probing whether you design for a decision, not for a diagram. Ask "what will people do with this data?" and tie each answer to a later choice: "if pricing needs as-was listing attributes, I'll make <code>dim_listing</code> type 2".` },
        { kind: 'gotcha', text: `"Daily" needs a time zone. A search at 00:30 on Apr 2 in Lisbon is 23:30 on Apr 1 in UTC. Agree up front whether reporting days are UTC or market-local, and store both the UTC timestamp and the local date (see the Timezones lesson).` },
      ],
      metrics: { tables: 0, grain: '—', hrOccupancy: '—', convRate: '—' },
      beats: [
        { say: 'The prompt: an Airbnb-style marketplace, then metrics.', show: ['Design the data model'], para: 0,
          fx: [{ pulse: 'Design the data model' }] },
        { say: 'Ask about surfaces, scale, decisions, freshness and history before drawing anything.', show: ['Ask first', 'Surfaces?', 'Scale?', 'Decisions?', 'Freshness?', 'History?'], para: 0,
          fx: [{ sweep: ['Surfaces?', 'Scale?', 'Decisions?', 'Freshness?', 'History?'], each: 300 }] },
        { say: 'Each answer becomes an assumption you say out loud.', show: ['Agreed', 'priced per night', '8 M listings', 'never sold twice', 'market local date', 'two-sided reviews'], para: 1,
          fx: [{ fly: ['Scale?', '8 M listings'], kind: 'read', label: 'scale' }, { fly: ['Freshness?', 'market local date'], kind: 'read', label: 'time', at: 600 }] },
        { say: 'One rule dominates the OLTP design: a night is never sold twice.', show: ['never sold twice'], para: 1,
          fx: [{ lock: 'never sold twice', label: 'invariant' }] },
      ],
      scene: { view: 'prompt', note: 'Clarify surfaces, scale, decisions, freshness and history; write the assumptions down.' },
    },

    { // 1 — ENTITIES & ACCESS PATTERNS
      chapter: 'problem', short: 'Entities',
      title: 'Entities, cardinality and access patterns',
      body: [
        `The nouns: <b>users</b> (one table; a person can be a host, a guest or both), <b>listings</b>, the <b>calendar</b> (one entry per listing per night), <b>bookings</b>, <b>reviews</b> and <b>search events</b>. A host has many listings; a listing has many calendar nights; a guest has many bookings; a booking claims one or more nights; a booking gets at most two reviews, one from each side.`,
        `Then the access patterns, because they decide keys and stores. <b>Search</b> (city + dates + guests → free listings) is by far the most frequent read. <b>Book</b> must claim every night of a stay atomically. <b>Host tools</b> list upcoming stays per listing. <b>Analytics</b> asks for occupancy, conversion and revenue, daily.`,
      ],
      callout: { kind: 'insight', text: 'Search events are not rows the product reads back; they are a log. They go to the event pipeline, not the OLTP database.' },
      aside: [
        { kind: 'interview', text: `Say the cardinalities with their reason: "a booking has 0..2 reviews because reviews are two-sided and optional". Interviewers listen for the junction or constraint each cardinality implies; here it becomes <code>UNIQUE (booking_id, author_role)</code>.` },
        { kind: 'practice', text: `Keep host and guest as roles of one <code>users</code> table rather than two tables. A host who travels is one person with one login, payout account and trust score; two tables would duplicate identity and split their history.` },
      ],
      metrics: { tables: 6, grain: '—', hrOccupancy: '—', convRate: '—' },
      beats: [
        { say: 'One users table: the same person can host and travel.', show: ['users'], para: 0,
          fx: [{ sweep: ['users.as host', 'users.as guest'] }] },
        { say: 'A host has many listings, and each listing has a calendar entry per night.', show: ['users', 'listings', 'calendar nights', 'hosts 1:N', '1:N'], para: 0,
          fx: [{ draw: ['users', 'listings'] }, { draw: ['listings', 'calendar nights'], at: 500 }, { tag: ['calendar nights', '365 / listing'], tone: 'info', at: 900 }] },
        { say: 'A guest books; a booking claims nights and gets at most two reviews.', show: ['bookings', 'reviews', 'calendar nights', 'books 1:N', '0..2', 'claims'], para: 0,
          fx: [{ fly: ['bookings', 'calendar nights'], kind: 'write', label: 'claim' }, { pulse: '0..2', at: 600 }] },
        { say: 'Search is the dominant read: city, dates and guests in, free listings out.', show: ['search: city + dates', 'search events'], para: 1,
          fx: [{ pulse: 'search: city + dates' }, { tag: ['search events', 'a log'], tone: 'info', at: 400 }] },
        { say: 'Booking must be exact, host tools are per listing, analytics is daily.', show: ['book: claim every night', 'host: upcoming stays', 'analytics: occupancy'], para: 1,
          fx: [{ lock: 'book: claim every night', label: 'atomic' }, { sweep: ['host: upcoming stays', 'analytics: occupancy'], at: 500 }] },
      ],
      scene: { view: 'entities', note: 'users, listings, calendar nights, bookings, reviews, search events; search reads dominate.' },
    },

    { // 2 — OLTP SCHEMA
      chapter: 'solution', short: 'OLTP',
      title: 'The OLTP schema: a row per listing-night',
      body: [
        `<code>listing_calendar(listing_id, night, status, price_cents, booking_id)</code> with <code>PRIMARY KEY (listing_id, night)</code> is the heart of the model. Status is <code>open</code>, <code>blocked</code> (the host's own use), <code>held</code> or <code>booked</code>; the price lives per night because hosts charge more on weekends (L10: €90, or €110 on Friday and Saturday nights).`,
        `Booking claims nights with one conditional update inside a transaction: <code>UPDATE listing_calendar SET status = 'booked', booking_id = :b WHERE listing_id = 10 AND night &gt;= '2027-04-05' AND night &lt; '2027-04-09' AND status = 'open'</code>. If fewer than 4 rows change, roll back. The Bookings &amp; Inventory lesson covers holds and idempotency; here, name the mechanism and move on.`,
        `<code>bookings</code> carries a small state machine: <code>requested → confirmed | declined</code>, and <code>confirmed → cancelled</code>. Ada's B1 (Apr 5–9, Monday to Thursday nights) totals 4 × €90 = <code>total_cents = 36000</code>, stored as integer cents plus a currency. <code>reviews</code> has <code>UNIQUE (booking_id, author_role)</code>: one review per side per stay.`,
      ],
      callout: { kind: 'insight', text: 'The one decision that matters: make the unit you sell (a listing-night) a row with a key. Overlap checks in code lose races; a primary key does not.' },
      aside: [
        { kind: 'interview', text: `Expect "how do you prevent double booking?" Answer in one breath: a row per listing-night with a primary key and a conditional claim (or a Postgres exclusion constraint on a <code>daterange</code>), holds with an expiry, and an idempotency key on the request.` },
        { kind: 'gotcha', text: `Reviews are double-blind on Airbnb: neither side sees the other's review until both have submitted or the review window closes. Model that as a <code>visible_at</code> timestamp set when the pair completes or the window ends, not as a boolean you have to remember to flip.` },
      ],
      changes: ['+ listing_calendar PK (listing_id, night)', '+ bookings.status state machine', '+ reviews UNIQUE (booking_id, author_role)'],
      metrics: { tables: 5, grain: 'listing × night', hrOccupancy: '—', convRate: '—' },
      beats: [
        { say: 'The calendar has one row per listing per night, keyed by both.', show: ['listing_calendar', 'PK (listing_id, night)'], para: 0,
          fx: [{ sweep: ['listing_calendar.listing_id', 'listing_calendar.night'] }, { pulse: 'PK (listing_id, night)', at: 700 }] },
        { say: 'Each night carries its status and its own price.', show: ['listing_calendar'], para: 0,
          fx: [{ pulse: 'listing_calendar.status' }, { tag: ['listing_calendar.price_cents', '€90 / €110'], tone: 'info', at: 500 }] },
        { say: 'Booking flips 4 open nights to booked in one statement, or rolls back.', show: ['listing_calendar', 'bookings'], para: 1,
          fx: [{ fly: ['bookings.booking_id', 'listing_calendar.booking_id'], kind: 'write', label: 'B1 × 4' }, { lock: 'listing_calendar.night', label: 'PK', at: 800 }] },
        { say: 'A booking moves requested → confirmed or declined, and later perhaps cancelled.', show: ['bookings', 'requested → confirmed', 'confirmed → cancelled'], para: 2,
          fx: [{ pulse: 'bookings.status' }, { pulse: 'requested → confirmed', at: 400 }, { pulse: 'confirmed → cancelled', at: 800 }] },
        { say: 'One review per side per stay, enforced by a unique key.', show: ['reviews', 'UNIQUE (booking_id, author_role)'], para: 2,
          fx: [{ pulse: 'reviews.author_role' }, { pulse: 'UNIQUE (booking_id, author_role)', at: 400 }, { tag: ['reviews', '≤ 2 per booking'], tone: 'good', at: 700 }] },
      ],
      scene: { view: 'oltp', note: 'listing_calendar PK (listing_id, night); bookings state machine; one review per side.' },
    },

    { // 3 — ANALYTICS MODEL
      chapter: 'solution', short: 'The star',
      title: 'The analytics model: three facts, three grains',
      body: [
        `<b>fct_listing_night</b> is a <span class="term">periodic snapshot</span>: one row per listing per night, with the night's final status, price and <code>booking_id</code> as a degenerate dimension. It is loaded once the night has passed, so April 2027 has exactly 30 rows for L10. Occupancy and revenue per available night come straight from it.`,
        `<b>fct_booking</b> is an <span class="term">accumulating snapshot</span>: one row per booking whose milestone timestamps (<code>requested_at</code>, <code>confirmed_at</code>, <code>cancelled_at</code>) fill in as it progresses. <b>fct_search</b> is a <span class="term">transaction fact</span>: one row per search event, with the UTC timestamp, the market and <code>search_date_local</code>.`,
        `<b>dim_listing</b> is SCD type 2, because analysts ask "did instant book raise conversion?" and need the attribute <em>as it was</em>. Maya turns instant book on for L10 on Apr 10: row 501 closes, row 502 opens. Facts store the surrogate <code>listing_key</code> valid at the event. All facts are partitioned by date and clustered by listing key.`,
      ],
      callout: { kind: 'tip', text: 'Say the grain and the fact type in one sentence for every fact table: "one row per listing per night, a periodic snapshot". It is the single most-listened-for phrase in this round.' },
      aside: [
        { kind: 'interview', text: `If asked "why not compute occupancy from bookings?", answer with the grain: a booking spans nights, months and price changes, while the question is about nights. The Fact Table Types lesson has the three types side by side.` },
        { kind: 'practice', text: `Partition <code>fct_listing_night</code> by <code>night</code> (BigQuery: <code>PARTITION BY night CLUSTER BY listing_key</code>; Snowflake: a clustering key on <code>(night, listing_key)</code>) so a month's occupancy reads 30 partitions, not the table.` },
      ],
      changes: ['+ fct_listing_night (listing × night)', '+ fct_booking (accumulating)', '+ fct_search (event)', '+ dim_listing SCD2'],
      metrics: { tables: 5, grain: 'listing × night', hrOccupancy: '—', convRate: '—' },
      beats: [
        { say: 'fct_listing_night: one row per listing per night, loaded after the night passes.', show: ['fct_listing_night', 'dim_date'], para: 0,
          fx: [{ sweep: ['fct_listing_night.listing_key', 'fct_listing_night.night'] }, { tag: ['fct_listing_night', 'periodic snapshot'], tone: 'info', at: 600 }] },
        { say: 'fct_booking: one row per booking, milestones filled in over time.', show: ['fct_booking'], para: 1,
          fx: [{ sweep: ['fct_booking.requested_at', 'fct_booking.confirmed_at', 'fct_booking.cancelled_at'] }, { tag: ['fct_booking', 'accumulating'], tone: 'info', at: 800 }] },
        { say: 'fct_search: one row per search event, with UTC time and local date.', show: ['fct_search'], para: 1,
          fx: [{ pulse: 'fct_search.event_id' }, { tag: ['fct_search', 'transaction'], tone: 'info', at: 400 }] },
        { say: 'Maya turns on instant book on Apr 10: version 501 closes and 502 opens.', show: ['dim_listing', 'L10 versions', 'SCD2: a new key per change'], para: 2,
          fx: [{ pulse: 'L10 versions.501 · instant off' }, { grow: 'L10 versions.502 · instant on', at: 500 }, { pulse: 'SCD2: a new key per change', at: 900 }] },
        { say: 'Facts store the key valid at the event; everything is partitioned by date.', show: ['fct_booking', 'dim_listing', 'partition by date', 'cluster by listing_key'], para: 2,
          fx: [{ fly: ['fct_booking.listing_key', 'dim_listing.listing_key'], kind: 'read', label: '501' }, { pulse: ['partition by date', 'cluster by listing_key'], at: 700 }] },
      ],
      scene: { view: 'star', note: 'fct_listing_night (snapshot), fct_booking (accumulating), fct_search (event); dim_listing SCD2.' },
    },

    { // 4 — METRIC SQL #1: occupancy
      chapter: 'technique', short: 'Occupancy',
      title: 'Metric 1: occupancy per listing per month',
      body: [
        `Definition first: <b>occupancy = booked nights ÷ sellable nights</b>, where sellable means not blocked by the host. L10 in April: 16 booked (B0 dev 2, B1 ada 4, B2 ben 3, B3 cara 7), 4 blocked, 10 open, so <b>16 / 26 = 61.5%</b>. L11 is 9 / 30 = 30.0%; L12 (2 blocked) is 21 / 28 = 75.0%.`,
        `<code>WITH n AS (</code><br><code>&nbsp;SELECT d.listing_id,</code><br><code>&nbsp;&nbsp;SUM(CASE WHEN f.status = 'booked'</code><br><code>&nbsp;&nbsp;&nbsp;THEN 1 ELSE 0 END) AS booked,</code><br><code>&nbsp;&nbsp;SUM(CASE WHEN f.status &lt;&gt; 'blocked'</code><br><code>&nbsp;&nbsp;&nbsp;THEN 1 ELSE 0 END) AS sellable</code><br><code>&nbsp;FROM fct_listing_night f</code><br><code>&nbsp;JOIN dim_listing d USING (listing_key)</code><br><code>&nbsp;WHERE f.night &gt;= DATE '2027-04-01'</code><br><code>&nbsp;&nbsp;AND f.night &lt; DATE '2027-05-01'</code><br><code>&nbsp;GROUP BY d.listing_id)</code><br><code>SELECT listing_id, booked, sellable,</code><br><code>&nbsp;ROUND(100.0 * booked</code><br><code>&nbsp;&nbsp;/ NULLIF(sellable, 0), 1) AS occ_pct</code><br><code>FROM n;</code>`,
        `The traps. Counting bookings by check-in month gives B1 + B2 + B3 = 14 nights over 30 days, <b>46.7%</b>: B0 checked in on Mar 30, so its two April nights vanish, and the blocked nights deflate the rate. Group by <code>listing_id</code>, not <code>listing_key</code>: L10 has two keys in April (501, then 502) and would split into two rows. <code>NULLIF</code> guards a listing blocked all month.`,
      ],
      callout: { kind: 'warn', text: 'State the denominator before writing SQL. “Nights in the month”, “nights the host opened” and “nights the listing was live” give three different occupancy rates.' },
      aside: [
        { kind: 'interview', text: `The follow-up is usually "and revenue per available night?" It is the same query with <code>SUM(CASE WHEN status = 'booked' THEN price_cents END) / sellable</code>, which is why the price lives on the night row and not on the listing.` },
        { kind: 'gotcha', text: `Cancelled stays: if B2 had been cancelled on Apr 10, the snapshot taken after each night shows its nights as <code>open</code> again, so they count as sellable but not booked. That is right for occupancy, and it is why the fact is loaded after the night, not at booking time.` },
      ],
      metrics: { tables: 2, grain: 'listing × night', hrOccupancy: 61.5, convRate: '—' },
      beats: [
        { say: 'L10’s April: 30 nights, each booked, blocked or open.', show: ['L10 · April 2027 (nights)', '#n-1', '#n-30'], para: 0,
          fx: [{ sweep: ['#n-1', '#n-5', '#n-12', '#n-16', '#n-22', '#n-30'], each: 220 }] },
        { say: 'B0 checked in on Mar 30, but two of its nights fall in April.', show: ['L10 stays', '#n-1', '#n-2'], para: 0,
          fx: [{ pulse: 'L10 stays.B0 · dev' }, { fly: ['L10 stays.B0 · dev', '#n-1'], kind: 'read', label: '2 nights', at: 400 }] },
        { say: 'Maya blocked four nights for herself; they are not for sale.', show: ['L10 stays', '#n-16', '#n-19', 'blocked 4'], para: 0,
          fx: [{ pulse: 'L10 stays.blocked' }, { cross: '#n-17', at: 400 }, { pulse: 'blocked 4', tone: 'warn', at: 700 }] },
        { say: '16 booked over 26 sellable nights: 61.5%.', show: ['booked 16', 'occupancy = booked', 'occupancy · April 2027'], para: 1,
          fx: [{ pulse: 'occupancy = booked' }, { fly: ['booked 16', 'occupancy · April 2027.L10'], kind: 'flush', label: '16 / 26', at: 400 }] },
        { say: 'Counting bookings by check-in month gives 14 / 30 = 46.7%: wrong.', show: ['by check-in month', 'occupancy · April 2027'], para: 2,
          fx: [{ pulse: 'by check-in month', tone: 'bad' }, { cross: 'by check-in month', at: 600 }] },
      ],
      scene: { view: 'occupancy', note: 'L10, April 2027: 16 booked ÷ (30 − 4 blocked) = 61.5%; by check-in month would say 46.7%.' },
      task: { kind: 'sql', title: 'Occupancy per listing for April 2027',
        prompt: `<code>fct_listing_night</code> is the periodic snapshot: one row per listing-night with its final <code>status</code> (<code>booked</code>, <code>blocked</code> or <code>open</code>), keyed by the SCD 2 surrogate <code>listing_key</code>; <code>dim_listing</code> maps each key to its durable <code>listing_id</code>. Occupancy = booked nights ÷ sellable nights, where sellable means not blocked by the host. Return <b>one row per listing for April 2027</b>, columns <code>listing_id</code>, <code>booked</code>, <code>sellable</code> and <code>occ_pct</code> = <code>ROUND(100.0 * booked / sellable, 1)</code>, ordered by <code>listing_id</code>. Queries run on SQLite in your browser (SQLite dialect).`,
        setup: `CREATE TABLE dim_listing (listing_key INTEGER PRIMARY KEY, listing_id INTEGER, title TEXT, city TEXT,
  instant_book INTEGER, valid_from TEXT, valid_to TEXT);
INSERT INTO dim_listing VALUES
 (501, 10, 'Alfama loft',  'Lisbon', 0, '2026-01-15', '2027-04-10'),
 (502, 10, 'Alfama loft',  'Lisbon', 1, '2027-04-10', '9999-12-31'),
 (511, 11, 'Graça studio', 'Lisbon', 1, '2026-05-01', '9999-12-31'),
 (521, 12, 'Ribeira flat', 'Porto',  0, '2026-03-01', '9999-12-31');
CREATE TABLE fct_listing_night (listing_key INTEGER, night TEXT, status TEXT, price_cents INTEGER, booking_id TEXT);
INSERT INTO fct_listing_night
WITH RECURSIVE d(night) AS (SELECT '2027-03-30' UNION ALL SELECT date(night, '+1 day') FROM d WHERE night < '2027-04-30'),
n AS (SELECT night, CASE WHEN night < '2027-04-10' THEN 501 ELSE 502 END AS listing_key,
  CASE WHEN night < '2027-04-03' THEN 'B0'
       WHEN night BETWEEN '2027-04-05' AND '2027-04-08' THEN 'B1'
       WHEN night BETWEEN '2027-04-12' AND '2027-04-14' THEN 'B2'
       WHEN night BETWEEN '2027-04-22' AND '2027-04-28' THEN 'B3' END AS booking_id,
  night BETWEEN '2027-04-16' AND '2027-04-19' AS blocked FROM d)
SELECT listing_key, night,
  CASE WHEN booking_id IS NOT NULL THEN 'booked' WHEN blocked THEN 'blocked' ELSE 'open' END,
  CASE WHEN strftime('%w', night) IN ('5', '6') THEN 11000 ELSE 9000 END, booking_id
FROM n;
INSERT INTO fct_listing_night
WITH RECURSIVE d(night) AS (SELECT '2027-04-01' UNION ALL SELECT date(night, '+1 day') FROM d WHERE night < '2027-04-30'),
n AS (SELECT night,
  CASE WHEN night BETWEEN '2027-04-02' AND '2027-04-04' THEN 'B4'
       WHEN night BETWEEN '2027-04-09' AND '2027-04-11' THEN 'B5'
       WHEN night BETWEEN '2027-04-23' AND '2027-04-25' THEN 'B6' END AS booking_id FROM d)
SELECT 511, night, CASE WHEN booking_id IS NULL THEN 'open' ELSE 'booked' END, 8000, booking_id FROM n;
INSERT INTO fct_listing_night
WITH RECURSIVE d(night) AS (SELECT '2027-04-01' UNION ALL SELECT date(night, '+1 day') FROM d WHERE night < '2027-04-30'),
n AS (SELECT night,
  CASE WHEN night BETWEEN '2027-04-01' AND '2027-04-07' THEN 'B7'
       WHEN night BETWEEN '2027-04-10' AND '2027-04-16' THEN 'B8'
       WHEN night BETWEEN '2027-04-20' AND '2027-04-26' THEN 'B9' END AS booking_id,
  night BETWEEN '2027-04-28' AND '2027-04-29' AS blocked FROM d)
SELECT 521, night,
  CASE WHEN booking_id IS NOT NULL THEN 'booked' WHEN blocked THEN 'blocked' ELSE 'open' END,
  7500, booking_id
FROM n;`,
        tables: ['fct_listing_night', 'dim_listing'],
        starter: `SELECT f.listing_key, f.status, COUNT(*) AS nights
FROM fct_listing_night f
GROUP BY f.listing_key, f.status
ORDER BY f.listing_key, f.status;`,
        solution: `WITH n AS (
  SELECT d.listing_id,
    SUM(f.status = 'booked') AS booked,
    SUM(f.status <> 'blocked') AS sellable
  FROM fct_listing_night f
  JOIN dim_listing d ON d.listing_key = f.listing_key
  WHERE f.night >= '2027-04-01' AND f.night < '2027-05-01'
  GROUP BY d.listing_id)
SELECT listing_id, booked, sellable,
  ROUND(100.0 * booked / NULLIF(sellable, 0), 1) AS occ_pct
FROM n
ORDER BY listing_id;`,
        ordered: true,
        hints: [
          'Run the starter: L10 appears under two keys (501 until 10 April, then 502), and the table also holds 30 and 31 March. Join <code>dim_listing</code> and group by <code>listing_id</code>; keep only April nights.',
          'Booked and sellable are conditional counts: <code>SUM(f.status = \'booked\')</code> and <code>SUM(f.status &lt;&gt; \'blocked\')</code>. A comparison is 1 or 0 in SQLite.',
        ],
        explain: `L10 16 ÷ 26 = 61.5%, L11 9 ÷ 30 = 30.0%, L12 21 ÷ 28 = 75.0%. Dividing by every night in the month gives L10 53.3%; grouping by <code>listing_key</code> splits L10 into two rows; forgetting the month filter adds dev’s two March nights (18 ÷ 28). Counting bookings by check-in month instead of nights would lose B0’s two April nights too (14 ÷ 30 = 46.7%).` },
    },

    { // 5 — METRIC SQL #2: conversion
      chapter: 'technique', short: 'Conversion',
      title: 'Metric 2: search-to-book conversion',
      body: [
        `Definition: of the people who searched Lisbon on a given local date, the share with a <b>confirmed</b> booking <b>requested within 7 days</b> of their first search that day. On Thu Apr 1: ada (3 searches), ben (2), cara, eli and fay (1 each) = 5 searchers, 8 searches. ada books the same day, ben on Apr 3. cara books on Apr 9, a day too late; eli's request is declined. <b>2 / 5 = 40%</b>.`,
        `<code>WITH s AS (</code><br><code>&nbsp;SELECT user_id,</code><br><code>&nbsp;&nbsp;MIN(event_ts) AS first_ts</code><br><code>&nbsp;FROM fct_search</code><br><code>&nbsp;WHERE market = 'lisbon'</code><br><code>&nbsp;&nbsp;AND search_date_local = DATE '2027-04-01'</code><br><code>&nbsp;GROUP BY user_id)</code><br><code>SELECT COUNT(DISTINCT s.user_id) AS searchers,</code><br><code>&nbsp;COUNT(DISTINCT b.guest_id) AS bookers</code><br><code>FROM s LEFT JOIN fct_booking b</code><br><code>&nbsp;ON b.guest_id = s.user_id</code><br><code>&nbsp;AND b.confirmed_at IS NOT NULL</code><br><code>&nbsp;AND b.requested_at &gt;= s.first_ts</code><br><code>&nbsp;AND b.requested_at &lt; s.first_ts</code><br><code>&nbsp;&nbsp;&nbsp;+ INTERVAL '7' DAY;</code>`,
        `The traps. Dividing bookings by search <em>events</em> gives 2 / 8 = 25%: the unit is the searcher. The booking filters belong in the <code>ON</code> clause; moved to <code>WHERE</code>, they drop every non-booker and the rate becomes 2 / 2. And the Apr 1 cohort is not final until Apr 8 ends: report it before then and conversion looks low (the Funnel Analysis lesson covers windows).`,
      ],
      callout: { kind: 'insight', text: 'Every conversion metric has four parts to say out loud: the unit (searcher), the start event (first search that day), the window (7 days) and the success event (confirmed, not requested).' },
      aside: [
        { kind: 'interview', text: `A strong candidate asks "requested or confirmed?" before writing SQL. With request-to-book listings, eli's declined request is demand the host turned away, a different metric (host acceptance rate) worth naming separately.` },
        { kind: 'gotcha', text: `Attribution: if ben also searched Porto on Apr 1, his Lisbon booking counts in the Lisbon cohort only because the join is per market. Decide whether a booking in any market counts, and say it; the answer changes cross-market conversion.` },
      ],
      metrics: { tables: 2, grain: 'searcher × day', hrOccupancy: 61.5, convRate: 40 },
      beats: [
        { say: 'Five people searched Lisbon on Apr 1, with 8 searches between them.', show: ['#f-search', 'searches · Apr 1'], para: 0,
          fx: [{ pulse: '#f-search' }, { sweep: ['searches · Apr 1.ada', 'searches · Apr 1.ben', 'searches · Apr 1.cara', 'searches · Apr 1.eli', 'searches · Apr 1.fay'], at: 300 }] },
        { say: 'Four viewed a listing; three requested within 7 days.', show: ['#f-view', '#f-req', 'cara books Apr 9'], para: 0,
          fx: [{ fly: ['#f-search', '#f-view'], kind: 'read', label: '4', side: 'left' }, { fly: ['#f-view', '#f-req'], kind: 'read', label: '3', side: 'left', at: 600 }, { pulse: 'cara books Apr 9', tone: 'warn', at: 1100 }] },
        { say: 'eli’s request is declined, so two confirmed bookers remain: ada and ben.', show: ['#f-conf', 'eli: request declined'], para: 0,
          fx: [{ fly: ['#f-req', '#f-conf'], kind: 'flush', label: '2', side: 'left' }, { pulse: 'eli: request declined', tone: 'bad', at: 600 }] },
        { say: '2 bookers over 5 searchers: 40%. A LEFT JOIN keeps the three who did not book.', show: ['2 bookers ÷ 5 searchers', 'LEFT JOIN keeps non-bookers'], para: 1,
          fx: [{ pulse: '2 bookers ÷ 5 searchers', tone: 'good' }, { pulse: 'LEFT JOIN keeps non-bookers', at: 500 }] },
        { say: 'Per search event it would be 25%, and the cohort is only final on Apr 8.', show: ['2 bookings ÷ 8 searches', 'Apr 1 cohort is final on Apr 8'], para: 2,
          fx: [{ cross: '2 bookings ÷ 8 searches' }, { pulse: 'Apr 1 cohort is final on Apr 8', at: 600 }] },
      ],
      scene: { view: 'funnel', note: 'Apr 1 Lisbon searchers: 5 → viewed 4 → requested 3 → confirmed 2 = 40% (not 2 / 8 searches).' },
      task: { kind: 'sql', title: 'Search-to-book conversion for the 1 April cohort',
        prompt: `Of the users who searched <b>Lisbon</b> on <b>1 April 2027, Lisbon time</b> (<code>search_date_local</code>), what share have a <b>confirmed</b> booking that was requested within 7 days of their first search that day (<code>first_ts ≤ requested_at &lt; first_ts + 7 days</code>)? Timestamps are UTC text. Return <b>one row</b>, columns <code>searchers</code>, <code>bookers</code> and <code>conversion_pct</code> = <code>ROUND(100.0 * bookers / searchers, 1)</code>.`,
        setup: `CREATE TABLE fct_search (search_id TEXT, user_id TEXT, market TEXT, event_ts TEXT, search_date_local TEXT);
INSERT INTO fct_search VALUES
 ('s00', 'ada',  'lisbon', '2027-03-31 18:00:00', '2027-03-31'),
 ('s01', 'ada',  'lisbon', '2027-04-01 08:00:00', '2027-04-01'),
 ('s02', 'ada',  'lisbon', '2027-04-01 08:20:00', '2027-04-01'),
 ('s03', 'ben',  'lisbon', '2027-04-01 10:00:00', '2027-04-01'),
 ('s04', 'ben',  'lisbon', '2027-04-01 10:30:00', '2027-04-01'),
 ('s05', 'hana', 'porto',  '2027-04-01 11:00:00', '2027-04-01'),
 ('s06', 'ben',  'porto',  '2027-04-01 11:30:00', '2027-04-01'),
 ('s07', 'cara', 'lisbon', '2027-04-01 12:00:00', '2027-04-01'),
 ('s08', 'eli',  'lisbon', '2027-04-01 15:00:00', '2027-04-01'),
 ('s09', 'ada',  'lisbon', '2027-04-01 19:00:00', '2027-04-01'),
 ('s10', 'fay',  'lisbon', '2027-04-01 21:00:00', '2027-04-01'),
 ('s11', 'gus',  'lisbon', '2027-04-01 23:30:00', '2027-04-02');
CREATE TABLE fct_booking (booking_id TEXT, listing_key INTEGER, guest_id TEXT, requested_at TEXT, confirmed_at TEXT, status TEXT);
INSERT INTO fct_booking VALUES
 ('B5', 521, 'fay',  '2027-03-20 10:00:00', '2027-03-20 10:30:00', 'confirmed'),
 ('B1', 501, 'ada',  '2027-04-01 09:00:00', '2027-04-01 11:00:00', 'confirmed'),
 ('B6', 511, 'ada',  '2027-04-02 09:00:00', '2027-04-02 09:40:00', 'confirmed'),
 ('B4', 511, 'eli',  '2027-04-02 16:00:00', NULL,                  'declined'),
 ('B7', 511, 'gus',  '2027-04-02 10:00:00', '2027-04-02 10:05:00', 'confirmed'),
 ('B2', 501, 'ben',  '2027-04-03 10:00:00', '2027-04-03 12:00:00', 'confirmed'),
 ('B3', 501, 'cara', '2027-04-09 14:00:00', '2027-04-09 14:30:00', 'confirmed');`,
        tables: ['fct_search', 'fct_booking'],
        starter: `-- 1. the cohort: who searched Lisbon on 1 April (local), and when first?
-- 2. which of them have a confirmed booking requested in the 7-day window?
SELECT NULL AS searchers, NULL AS bookers, NULL AS conversion_pct;`,
        solution: `WITH s AS (
  SELECT user_id, MIN(event_ts) AS first_ts
  FROM fct_search
  WHERE market = 'lisbon'
    AND search_date_local = '2027-04-01'
  GROUP BY user_id)
SELECT COUNT(DISTINCT s.user_id) AS searchers,
  COUNT(DISTINCT b.guest_id) AS bookers,
  ROUND(100.0 * COUNT(DISTINCT b.guest_id) / COUNT(DISTINCT s.user_id), 1) AS conversion_pct
FROM s
LEFT JOIN fct_booking b
  ON b.guest_id = s.user_id
 AND b.confirmed_at IS NOT NULL
 AND b.requested_at >= s.first_ts
 AND b.requested_at < datetime(s.first_ts, '+7 days');`,
        hints: [
          'Build the cohort first, one row per user: <code>market = \'lisbon\'</code>, <code>search_date_local = \'2027-04-01\'</code>, <code>MIN(event_ts) AS first_ts</code>. The unit is the searcher, not the search.',
          'Put every booking condition in the <code>ON</code> clause of a <code>LEFT JOIN</code>: in <code>WHERE</code> they drop the people who did not book, and the rate becomes 100%.',
          'Count <code>DISTINCT b.guest_id</code>: ada has two bookings in her window.',
        ],
        explain: `5 searchers, 2 bookers, 40.0%. Per search event it would be 2 ÷ 8 = 25%. eli’s request was declined, cara requested on 9 April (more than 7 days after her first search), and fay’s confirmed booking was requested on 20 March, before she searched. gus searched at 23:30 UTC, which is 00:30 on 2 April in Lisbon, so he is in the next day’s cohort; using <code>date(event_ts)</code> adds him and gives 50%. hana searched Porto.` },
    },

    { // 6 — CURVEBALL: SCALE (numbers)
      chapter: 'numbers', short: 'Scale',
      title: 'Curveball: the calendar at 8 M listings',
      body: [
        `"Now make it work at our scale." The calendar is the biggest table: <b>8 M listings × 365 nights = 2.92 B</b> listing-night rows. Three changes. In OLTP, shard by <code>listing_id</code> (a stay never crosses listings) and store only exceptions: a night with no row is open at the listing's default price.`,
        `Search cannot scan that table per request. Keep a search index with one document per listing: city, capacity, price and a <b>365-bit availability map</b>, about 46 bytes per listing, roughly 368 MB for all 8 M. Calendar changes flow to it by CDC, so it can lag seconds; the booking path still claims nights under the primary key.`,
        `In the warehouse, never snapshot the whole forward calendar daily: that is 2.92 B rows a day, over a trillion a year. Append each <em>past</em> night once (8 M rows a day) for occupancy, and take a weekly "on-the-books" snapshot, or keep calendar change events, for forward-looking demand.`,
      ],
      callout: { kind: 'tip', text: 'Scale answers have a shape: what grows (nights × listings), which path is hot (search), what may be stale (the index) and what must stay exact (the claim).' },
      calc: {
        title: 'How big is the availability calendar?',
        intro: 'Rows are listing-nights. A bitmap stores one bit per night per listing. Byte sizes use 1 KB = 1,000 B.',
        inputs: [
          { id: 'listings', label: 'Active listings', min: 10000, max: 100000000, value: 8000000, log: true, step: 10000, fmt: v => fmt.big(v) },
          { id: 'horizon', label: 'Bookable horizon', min: 30, max: 730, value: 365, step: 5, unit: 'nights' },
        ],
        outputs: [
          { label: 'Dense calendar rows', value: v => denseRows(v), fmt: n => fmt.big(n) },
          { label: 'Full daily snapshot, rows per year', value: v => denseRows(v) * 365, fmt: n => fmt.big(n), tone: (v, n) => n > 1e11 ? 'bad' : n > 1e10 ? 'warn' : 'good' },
          { label: 'Bitmap index, all listings', value: v => v.listings * Math.ceil(v.horizon / 8), fmt: n => decBytes(n), tone: () => 'good' },
          { label: 'Past nights appended per year', value: v => v.listings * 365, fmt: n => fmt.big(n) },
        ],
        bars: {
          title: 'Rows added to the warehouse per year',
          log: true,
          fmt: n => fmt.big(n),
          items: v => [
            { label: 'daily full snapshot', value: denseRows(v) * 365, tone: 'bad' },
            { label: 'weekly snapshot', value: denseRows(v) * 52, tone: 'warn' },
            { label: 'past nights only', value: v.listings * 365, tone: 'good' },
          ],
        },
        note: v => `${fmt.big(v.listings)} listings × ${v.horizon} nights is <b>${fmt.big(denseRows(v))}</b> calendar rows. Snapshotting all of it daily adds <b>${fmt.big(denseRows(v) * 365)}</b> rows a year; appending only past nights adds <b>${fmt.big(v.listings * 365)}</b>.`,
      },
      aside: [
        { kind: 'interview', text: `The interviewer is checking that you separate the exact path from the fast path. Say "the index answers search and may be a few seconds stale; the calendar's primary key decides the booking" and you have answered the follow-up before it is asked. Hot listings are not the problem here; the long tail of nights is.` },
        { kind: 'practice', text: `Storing only exceptions halves nothing on its own: most listings change prices often. Common variants store price as ranges (<code>price_rules(listing_id, from, to, price)</code>) and materialise per-night rows for the next 90 days only.` },
      ],
      metrics: { tables: 3, grain: 'listing × night', hrOccupancy: 61.5, convRate: 40 },
      beats: [
        { say: '8 M listings × 365 nights: 2.92 B calendar rows.', show: ['8 M listings × 365 nights'], para: 0,
          fx: [{ pulse: '8 M listings × 365 nights' }, { tag: ['8 M listings × 365 nights', 'biggest table'], tone: 'warn', at: 500 }] },
        { say: 'OLTP: shard by listing_id and store only the exceptions.', show: ['OLTP calendar'], para: 0,
          fx: [{ sweep: ['OLTP calendar.shard by listing_id', 'OLTP calendar.rows only for exceptions', 'OLTP calendar.PK (listing_id, night)'] }] },
        { say: 'Search reads a 365-bit map per listing, fed by CDC: about 368 MB in all.', show: ['search index', 'one bit per night', 'CDC'], para: 1,
          fx: [{ fly: ['OLTP calendar', 'search index'], kind: 'flush', label: 'CDC' }, { pulse: 'one bit per night', tone: 'good', at: 700 }] },
        { say: 'The index may lag, so booking re-checks nights in OLTP.', show: ['the index can be stale', 'OLTP calendar'], para: 1,
          fx: [{ pulse: 'the index can be stale', tone: 'warn' }, { lock: 'OLTP calendar.PK (listing_id, night)', label: 'exact', at: 500 }] },
        { say: 'Warehouse: a daily full copy is over a trillion rows a year; append past nights instead.', show: ['a full copy every day', 'warehouse'], para: 2,
          fx: [{ cross: 'a full copy every day' }, { sweep: ['warehouse.past nights, final state', 'warehouse.+ 8 M rows a day', 'warehouse.weekly on-the-books copy'], at: 500 }] },
      ],
      scene: { view: 'scale', note: '2.92 B listing-nights: shard + exceptions in OLTP, a bitmap search index via CDC, past nights only in the warehouse.' },
    },

    { // 7 — CURVEBALL: CHANGE
      chapter: 'tradeoff', short: 'Change',
      title: 'Curveball: cancellation policies, then experiences',
      body: [
        `"Hosts can now choose a cancellation policy, and change it." The refund for a booking must follow the policy <b>in force when it was booked</b>. So policies become immutable, versioned rows (<code>cancellation_policies(policy_id, name, version, refund_rule)</code>) and every booking stores <code>policy_id</code>. Editing a policy creates a new version; old bookings keep pointing at theirs.`,
        `Maya moves L10 from flexible to strict on Apr 18. cara's B3 (booked Apr 9) keeps P1 flexible; gus, booking on Apr 20, gets P3 strict. In the warehouse the policy is one more type-2 attribute: <code>dim_listing</code> row 502 closes and <b>503</b> opens. "Cancellation rate by policy" reads <code>fct_booking.policy_id</code>, the policy the guest actually agreed to.`,
        `The second change, "add experiences" (a 2-hour tour with 10 seats), is a new bookable thing with a different unit: a <b>time slot with a seat count</b>. Bookings and reviews stay; inventory becomes a counter per slot, claimed with <code>UPDATE … SET booked = booked + :n WHERE booked + :n &lt;= capacity</code> (the counted-inventory pattern).`,
      ],
      callout: { kind: 'insight', text: 'When terms can change, copy a reference to the version onto the transaction. A join to the listing’s current settings rewrites history.' },
      aside: [
        { kind: 'interview', text: `The interviewer wants to see the model absorb the change with additions, not a rewrite: one new table, one new foreign key, one new SCD2 attribute. Say which existing queries are unaffected (occupancy) and which gain a dimension (cancellation rate).` },
        { kind: 'gotcha', text: `Don't model the policy as a column on <code>listings</code> and look it up at cancellation time. If Maya switches to strict after cara booked, cara's refund would silently follow the new terms, which is both wrong and a customer-support incident.` },
      ],
      changes: ['+ cancellation_policies (versioned)', '+ bookings.policy_id', '+ dim_listing row 503 (strict)', '+ experiences: slot × seats'],
      metrics: { tables: 4, grain: 'booking', hrOccupancy: 61.5, convRate: 40 },
      beats: [
        { say: 'Policies become versioned rows that never change.', show: ['cancellation_policies', 'policy rows'], para: 0,
          fx: [{ sweep: ['cancellation_policies.policy_id', 'cancellation_policies.version', 'cancellation_policies.refund_rule'] }, { lock: 'policy rows', label: 'immutable', at: 700 }] },
        { say: 'Every booking stores the policy it was made under.', show: ['bookings', 'cancellation_policies'], para: 0,
          fx: [{ grow: 'bookings.policy_id' }, { draw: ['bookings', 'cancellation_policies'], at: 400 }] },
        { say: 'cara booked on Apr 9 under flexible; gus on Apr 20 under strict.', show: ['L10 bookings', 'policy rows'], para: 1,
          fx: [{ fly: ['L10 bookings.B3 · cara · Apr 9', 'policy rows.P1 · flexible v3'], kind: 'read', label: 'P1' }, { fly: ['L10 bookings.B6 · gus · Apr 20', 'policy rows.P3 · strict v2'], kind: 'read', label: 'P3', at: 700 }] },
        { say: 'In the warehouse, row 502 closes and 503 opens on Apr 18.', show: ['dim_listing · L10'], para: 1,
          fx: [{ pulse: 'dim_listing · L10.502 · on · flexible', tone: 'warn' }, { grow: 'dim_listing · L10.503 · on · strict', at: 500 }] },
        { say: 'Experiences reuse bookings, with a seat counter per time slot.', show: ['experiences: time slot', 'counted inventory'], para: 2,
          fx: [{ pulse: 'experiences: time slot' }, { pulse: 'counted inventory', at: 500 }] },
      ],
      scene: { view: 'change', note: 'Bookings reference an immutable policy version; dim_listing gains row 503; experiences use counted seats.' },
    },

    { // 8 — QUIZ
      chapter: 'insight', short: 'Follow-ups',
      title: 'Follow-up questions the interviewer fires',
      body: [
        `After the main answer, interviewers probe with quick follow-ups. They test the same four places: the occupancy <b>denominator</b>, nights that cross a <b>month boundary</b>, joining facts to <b>history</b>, and conversion windows that are <b>still open</b>.`,
        `Answer each in one or two sentences that name the rule and the example: "blocked nights leave the denominator: 16 / 26, not 16 / 30".`,
      ],
      callout: { kind: 'tip', text: 'Short, specific answers beat long ones in follow-ups. Name the rule, then point at a row of your example.' },
      aside: [
        { kind: 'interview', text: `If you are unsure, reason from the grain out loud: "the fact is one row per listing-night, so a night is counted in the month it falls in". Interviewers give credit for the reasoning even when the first answer is off.` },
      ],
      quiz: [
        {
          q: `Maya blocks 10 more nights in May for a renovation and changes nothing else. With occupancy = booked ÷ (nights − blocked), what happens to L10's May occupancy?`,
          answer: 2,
          options: [
            { text: 'It falls, because more nights are unavailable to guests.', why: 'That is the “nights in the month” denominator. Blocked nights are taken out of the denominator, so they cannot drag the rate down.' },
            { text: 'It stays the same, because blocked nights are not bookings.', why: 'The numerator is unchanged, but the denominator shrinks by 10 nights, so the ratio moves.' },
            { text: 'It rises, because the same booked nights are divided by fewer sellable nights.', why: 'Right. Sellable nights drop by 10 while booked nights stay the same, so occupancy goes up. Report blocked nights alongside it so this is visible.' },
            { text: 'It is undefined until the blocked nights are converted into a booking.', why: 'Blocked nights are a status on the night row, not a booking. The query handles them with a CASE, and NULLIF only matters if every night is blocked.' },
          ],
        },
        {
          q: `dev's booking B0 runs Mar 30 → Apr 3. How many of its nights count in L10's April occupancy?`,
          answer: 0,
          options: [
            { text: 'Two: the nights of Apr 1 and Apr 2.', why: 'Right. The stay covers the nights of Mar 30, Mar 31, Apr 1 and Apr 2; check-out day is not a night. Counting at the listing-night grain puts two in each month.' },
            { text: 'Four, because the booking checked in before April ended.', why: 'Assigning the whole booking to one month is the check-in-month mistake. Only the nights that fall in April count in April.' },
            { text: 'None, because the booking checked in during March.', why: 'This is the same mistake from the other side: April loses two real occupied nights, which is why the check-in method reported 46.7%.' },
            { text: 'Three: Apr 1, Apr 2 and Apr 3.', why: 'Apr 3 is the check-out day. A stay is the half-open range [check-in, check-out), so the night of Apr 3 is not part of it.' },
          ],
        },
        {
          q: `An analyst reports bookings by instant-book status by joining <code>fct_booking</code> to <code>dim_listing WHERE is_current</code>. What goes wrong for L10?`,
          answer: 3,
          options: [
            { text: 'Nothing, because the current row always holds the latest and most accurate attributes.', why: 'The latest attributes are not the ones in force at booking time. Bookings made before Apr 10 were made without instant book.' },
            { text: 'The query fails, because dim_listing has several rows for L10.', why: 'With the is_current filter there is one row per listing, so the join runs. The problem is silent, which makes it worse.' },
            { text: 'Bookings are counted twice, once for each version of L10.', why: 'That happens when joining on listing_id without any filter. With is_current, each booking matches exactly one row: the wrong one.' },
            { text: 'ada’s, ben’s and cara’s bookings, all made before Apr 10, are reported as instant-book bookings.', why: 'Right. Joining to the current row restates history. Join on the listing_key stored on the fact, which points at version 501 for those bookings.' },
          ],
        },
        {
          q: `On Apr 3, a manager sees the Apr 1 search cohort converting at 30% instead of the usual 40% and asks what broke. What do you say first?`,
          answer: 1,
          options: [
            { text: 'Search ranking probably regressed on Apr 1; we should roll it back.', why: 'Possibly, but the number is not comparable yet. Jumping to a cause before checking the window is the mistake the question is testing.' },
            { text: 'The 7-day window for the Apr 1 cohort is still open until Apr 8; compare it with older cohorts at the same age.', why: 'Right. A cohort that is two days old has had two days to book. Compare cohorts at equal age, or wait until the window closes.' },
            { text: 'Some searches are probably duplicated, which inflates the denominator.', why: 'Duplicates would matter for a per-search rate, but the denominator here is distinct searchers, so repeated searches do not change it.' },
            { text: 'Conversion should use requested bookings, not confirmed ones, to be more stable.', why: 'Changing the definition to get a nicer number hides the question. Requested and confirmed are different metrics with different uses.' },
          ],
        },
      ],
      metrics: { tables: 4, grain: 'listing × night', hrOccupancy: 61.5, convRate: 40 },
      beats: [
        { say: 'Denominator: blocked nights are not for sale.', show: ['Denominator', '16 / 26, not 16 / 30'], para: 0,
          fx: [{ pulse: '16 / 26, not 16 / 30' }] },
        { say: 'Month boundary: a night counts in the month it falls in.', show: ['Month boundary', 'B0: 2 nights in March'], para: 0,
          fx: [{ pulse: 'B0: 2 nights in March' }] },
        { say: 'History: join on the key that was valid at the event.', show: ['History', 'bookings before Apr 10'], para: 0,
          fx: [{ pulse: 'bookings before Apr 10' }] },
        { say: 'Open window: compare cohorts only once their window has closed.', show: ['Open window', 'Apr 1 cohort final on Apr 8'], para: 1,
          fx: [{ pulse: 'Apr 1 cohort final on Apr 8', tone: 'good' }] },
      ],
      scene: { view: 'quiz', note: 'Follow-ups probe the denominator, month boundaries, history joins and open windows.' },
    },

    { // 9 — RUBRIC / RECAP
      chapter: 'recap', short: 'Rubric',
      title: 'What a strong answer shows',
      body: [
        `A strong answer scopes first, then makes the listing-night the unit of both the OLTP calendar (with a primary key that forbids double booking) and the main fact table. It declares a grain and type for each fact (listing × night snapshot, booking accumulating snapshot, search event), keeps <code>dim_listing</code> as SCD2, and writes metrics whose denominators and windows are stated before the SQL.`,
        `Three mistakes sink this prompt: leaving blocked nights in the occupancy denominator (or counting by check-in month), computing conversion per search event instead of per searcher, and snapshotting the entire forward calendar every day. Each has a one-line fix you have now seen with L10's numbers.`,
      ],
      callout: { kind: 'insight', text: 'Script: clarify → entities and access patterns → OLTP with the unit as a key → facts at declared grains → metric definitions, then SQL → what grows → what changes.' },
      aside: [
        { kind: 'interview', text: `Interviewers write down signals, not schemas: "asked about freshness", "named the grain", "caught the denominator", "separated search index from source of truth". Make each signal audible by saying it in a sentence.` },
        { kind: 'tryit', text: `Re-run this case with a hotel chain (rooms of a type, counted inventory) instead of unique homes. Which tables change? Only the calendar's key: <code>(hotel_id, room_type, night)</code> with <code>total</code> and <code>booked</code> counters.` },
      ],
      metrics: { tables: 9, grain: 'listing × night', hrOccupancy: 61.5, convRate: 40 },
      beats: [
        { say: 'Strong answers scope first and make the listing-night a keyed row.', show: ['Strong answer', 'clarifies scale', 'calendar row per listing-night'], para: 0,
          fx: [{ sweep: ['clarifies scale', 'calendar row per listing-night', 'declares each fact', 'SCD2 listing'], each: 300 }] },
        { say: 'Weak answers skip scoping and check availability in code.', show: ['Weak answer', 'jumps to tables', 'no overlapping booking'], para: 0,
          fx: [{ cross: 'no overlapping booking' }, { cross: 'joins history to the current listing', at: 500 }] },
        { say: 'Mistake one: the occupancy denominator.', show: ['Three mistakes', '① blocked nights'], para: 1,
          fx: [{ pulse: '① blocked nights', tone: 'warn' }] },
        { say: 'Mistake two: conversion per search; mistake three: daily full calendar copies.', show: ['② conversion counted', '③ the whole forward calendar'], para: 1,
          fx: [{ pulse: '② conversion counted', tone: 'warn' }, { pulse: '③ the whole forward calendar', tone: 'warn', at: 500 }] },
      ],
      scene: { view: 'recap', note: 'Strong: scope, keyed listing-nights, declared grains, exact metric definitions. Weak: the three mistakes.' },
    },
  ],
};
