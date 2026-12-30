/* content/booking-inventory.js — the "Bookings & Inventory" lesson, as DATA.
   Same shape as content/star-schema.js. `scene` is a view-snapshot consumed by
   db/booking-inventory-scene.js.

   Application data pattern: never sell the same thing twice. The naive
   check-then-insert loses races; a room-night primary key or a Postgres
   exclusion constraint on a daterange makes the database refuse overlaps;
   holds expire; counted stock uses one atomic conditional update; retries carry
   an idempotency key. One story: Harbor Inn, room 101, ada vs ben. */

import { fmt } from '../db/learn-cards.js';

const pHit = (rate, ms) => 1 - Math.exp(-rate * ms / 1000);

export const bookingInventoryLesson = {
  id: 'booking-inventory',
  title: 'Bookings & Inventory',
  group: 'Application Data Patterns',
  summary: 'Preventing double booking is a data-model problem, not an application check. Claim one row per room-night under a primary key, or let a Postgres exclusion constraint reject overlapping ranges; hold rooms with an expiry while guests pay; decrement counted stock in one conditional UPDATE; and make every booking request idempotent.',
  minutes: 13,
  level: 'intermediate',
  metrics: ['tables', 'rows', 'doubleBooked', 'guard'],
  legend: [],
  goals: [
    { text: 'The naive model: check for overlap, then insert', step: 0 },
    { text: 'Two concurrent requests both pass the check', step: 1 },
    { text: 'One row per room-night under a primary key', step: 2 },
    { text: 'Postgres EXCLUDE USING gist rejects overlapping ranges', step: 3 },
    { text: 'Holds that expire, and idempotent booking requests', step: 4 },
    { text: 'Counted inventory: an atomic conditional update', step: 5 },
    { text: 'Pessimistic, optimistic or conditional: who waits, who retries', step: 6 },
    { text: 'How often the check-then-insert race really fires', step: 7 },
    { text: 'The hotel / ticketing model, ready for an interview', step: 8 },
  ],

  check: {
    q: `A concert has 100 seats in one counter row. The code runs <code>SELECT available FROM events WHERE id = 7</code>, and if it is above zero runs <code>UPDATE events SET available = :value_read - 1 WHERE id = 7</code>, both inside one transaction at Postgres's default READ COMMITTED. The sale sold 112 tickets. What is the smallest correct fix?`,
    answer: 1,
    options: [
      { text: 'Keep the code, and add an index on events.id so the SELECT and the UPDATE run faster.', why: 'A faster check narrows the race window but cannot close it. Two transactions can still read the same value before either writes, which is the lost update.' },
      { text: 'Replace both statements with <code>UPDATE … SET available = available - 1 WHERE id = 7 AND available > 0</code> and check the row count.', why: 'Right. The test and the change happen in one statement on the latest row version. A concurrent update waits for the row lock and re-checks the condition, so the 101st buyer gets 0 rows.' },
      { text: 'Keep the code; the transaction already makes the SELECT and the UPDATE atomic.', why: 'At READ COMMITTED a plain SELECT takes no lock. Both transactions read the same value and both write that value minus one, so updates are lost and seats oversell.' },
      { text: 'Compute availability as 100 minus <code>COUNT(*)</code> of tickets at request time instead of storing a counter.', why: 'This is still check-then-insert: two requests can count 99 tickets at the same moment and both insert. Without a constraint or an atomic update the race remains.' },
    ],
  },

  steps: [
    { // 0 — SETUP
      chapter: 'setup', short: 'Naive model',
      title: 'The obvious model: check, then insert',
      body: [
        `Harbor Inn stores reservations in <code>bookings(id, room_id, check_in, check_out, guest)</code>. Room 101 already has B1 for Cara, Mar 10 → Mar 12. Ada asks for Mar 14 → Mar 16 (two nights: the 14th and the 15th; she leaves on the 16th).`,
        `The obvious code looks for an overlapping stay and inserts if there is none. Two stays overlap when each starts before the other ends: <code>check_in &lt; :out AND check_out &gt; :in</code>. Nothing overlaps Mar 14–16, so the app inserts B2. For one user at a time this is perfectly correct.`,
      ],
      callout: { kind: 'insight', text: 'Treat a stay as a half-open interval [check_in, check_out): the checkout day is not a night you sold, so a stay ending on the 16th and one starting on the 16th do not clash.' },
      aside: [
        { kind: 'interview', text: `"Design the data model for hotel booking" is a staple question. Interviewers wait to see whether you raise concurrency on your own. Say early that two guests can request the last room at the same moment, and that the model, not a pre-check, must make overselling impossible.` },
        { kind: 'gotcha', text: `The overlap test is <code>a.start &lt; b.end AND b.start &lt; a.end</code>. Writing <code>&lt;=</code> by habit blocks back-to-back stays; testing only "start falls inside the other stay" misses a booking that fully contains another.` },
      ],
      metrics: { tables: 1, rows: 1, doubleBooked: 0, guard: 'app check' },
      beats: [
        { say: 'One table of bookings: a room, a check-in date, a check-out date and a guest.', show: ['bookings'], para: 0,
          fx: [{ sweep: ['bookings.room_id', 'bookings.check_in', 'bookings.check_out', 'bookings.guest'] }] },
        { say: 'Room 101 already has B1 for Cara, Mar 10 to Mar 12.', show: ['room 101'], para: 0,
          fx: [{ pulse: 'room 101.B1 · cara' }] },
        { say: 'Ada asks for Mar 14–16. First, look for any overlapping stay.', show: ['① SELECT stays overlapping Mar 14–16', 'overlap: check_in < :out AND check_out > :in', 'room 101'], para: 1,
          fx: [{ pulse: '① SELECT stays overlapping Mar 14–16' }, { fly: ['① SELECT stays overlapping Mar 14–16', 'room 101'], kind: 'read', label: 'scan', stay: false, at: 400 }, { tag: ['room 101', 'no overlap'], tone: 'good', at: 1300 }] },
        { say: 'Nothing overlaps, so insert B2. Correct, as long as only one person books at a time.', show: ['② none found → INSERT B2', 'bookings'], para: 1,
          fx: [{ fly: ['② none found → INSERT B2', 'bookings'], kind: 'write', label: 'B2' }] },
      ],
      scene: { view: 'naive', note: 'bookings(room_id, check_in, check_out): SELECT for overlap, then INSERT.' },
    },
    { // 1 — PROBLEM
      chapter: 'problem', short: 'The race',
      title: 'Two requests, one room, both say yes',
      body: [
        `Ada and Ben press "Book" within a few milliseconds of each other. Ada wants Mar 14–16, Ben wants Mar 15–17; both include the night of the 15th. Transaction T1 runs its overlap SELECT and finds nothing. Before T1 inserts, T2 runs the same SELECT and also finds nothing, because B2 does not exist yet.`,
        `Both insert. Room 101 is now sold twice for the night of Mar 15. No row is malformed and no constraint fired: the bug lives in the gap between the read and the write. Postgres's default isolation, READ COMMITTED, does nothing to stop it, because each SELECT correctly saw the data committed at that moment.`,
      ],
      callout: { kind: 'warn', text: 'A check in application code is a hint, not a guarantee. Whatever you read can be stale by the time you write.' },
      aside: [
        { kind: 'gotcha', text: `This is <em>write skew</em>: each transaction reads a condition, then writes something that would have broken the other's condition. Only SERIALIZABLE isolation catches it in general; Postgres's SSI would abort one transaction with SQLSTATE <code>40001</code>, which your code must then retry.` },
      ],
      changes: ['+ B3 · ben · 101 (overlaps B2)'],
      metrics: { tables: 1, rows: 3, doubleBooked: 1, guard: 'app check' },
      beats: [
        { say: 'T1 for Ada checks for overlaps on room 101 and finds none.', show: ['T1 · ada wants Mar 14–16', 'T1: SELECT → none'], para: 0,
          fx: [{ pulse: 'T1: SELECT → none', tone: 'good' }] },
        { say: 'Before T1 inserts, T2 for Ben runs the same check. B2 does not exist yet, so it also finds none.', show: ['T2 · ben wants Mar 15–17', 'T2: SELECT → none'], para: 0,
          fx: [{ pulse: 'T2: SELECT → none', tone: 'good' }, { tag: ['T2: SELECT → none', 'stale'], tone: 'warn', at: 600 }] },
        { say: 'T1 inserts B2.', show: ['T1: INSERT B2', 'bookings'], para: 1,
          fx: [{ fly: ['T1: INSERT B2', 'bookings.B2 · ada · 101'], kind: 'write', label: 'B2' }] },
        { say: 'T2 inserts B3. Both commit.', show: ['T2: INSERT B3', 'bookings'], para: 1,
          fx: [{ fly: ['T2: INSERT B3', 'bookings.B3 · ben · 101'], kind: 'bad', label: 'B3' }] },
        { say: 'Room 101 is sold twice for the night of Mar 15, and nothing in the schema objected.', show: ['bookings'], para: 1,
          fx: [{ pulse: ['bookings.B2 · ada · 101', 'bookings.B3 · ben · 101'], tone: 'bad' }, { tag: ['bookings', 'double booked'], tone: 'bad', at: 500 }] },
      ],
      scene: { view: 'race', note: 'T1 and T2 both see no overlap, both insert: room 101 is sold twice for Mar 15.' },
    },
    { // 2 — SOLUTION / room-nights
      chapter: 'solution', short: 'Room-nights',
      title: 'One row per room-night, under a primary key',
      body: [
        `Turn the thing you sell into rows. A hotel sells <b>room-nights</b>, so store one row per room per night: <code>room_nights(room_id, night, booking_id)</code> with <code>PRIMARY KEY (room_id, night)</code>. Booking Mar 14–16 inserts two rows, (101, Mar 14) and (101, Mar 15), in one transaction.`,
        `Now replay the race. Ada's transaction inserts both nights. Ben's tries (101, Mar 15), and the primary key refuses it with a <code>unique_violation</code> (SQLSTATE 23505). His transaction rolls back, including the Mar 16 row, and the app tells him the room is gone. The index does the serialisation: the second insert of the same key waits for the first to commit or roll back, then fails or succeeds.`,
      ],
      callout: { kind: 'tip', text: 'If what you sell is discrete (nights, seats, time slots), give each unit a row and a unique key. The database will never let two bookings claim the same unit.' },
      aside: [
        { kind: 'practice', text: `A variant pre-creates every room-night with <code>booking_id NULL</code> and claims with <code>UPDATE room_nights SET booking_id = :b WHERE room_id = 101 AND night IN ('2027-03-14','2027-03-15') AND booking_id IS NULL</code>. If the row count is not 2, roll back. The pre-created rows double as the availability calendar.` },
        { kind: 'gotcha', text: `Unit rows multiply: 300 rooms × 365 nights is about 110,000 rows a year. That is small for a hotel and fine for seats, but for minute-level slots across thousands of resources, consider ranges (next step) instead.` },
      ],
      changes: ['+ room_nights(room_id, night, booking_id)', '+ PRIMARY KEY (room_id, night)'],
      metrics: { tables: 2, rows: 2, doubleBooked: 0, guard: 'PK per night' },
      beats: [
        { say: 'Store what you sell: one row per room per night, keyed by (room_id, night).', show: ['room_nights', 'PRIMARY KEY (room_id, night)'], para: 0,
          fx: [{ sweep: ['room_nights.room_id', 'room_nights.night'] }, { pulse: 'PRIMARY KEY (room_id, night)', at: 600 }] },
        { say: 'Ada’s stay is two nights, so her transaction inserts two rows: Mar 14 and Mar 15.', show: ['claimed nights', 'a stay of N nights = N rows, one transaction'], para: 0,
          fx: [{ grow: 'claimed nights' }, { sweep: ['claimed nights.101 · Mar 14', 'claimed nights.101 · Mar 15'], at: 300 }, { pulse: 'a stay of N nights = N rows, one transaction', at: 900 }] },
        { say: 'Ben’s transaction tries to insert (101, Mar 15). That key already exists.', show: ['ben: INSERT', 'claimed nights'], para: 1,
          fx: [{ fly: ['ben: INSERT.101 · Mar 15', 'claimed nights.101 · Mar 15'], kind: 'bad', label: 'dup!' }] },
        { say: 'The primary key refuses it, and Ben’s whole transaction rolls back, Mar 16 included.', show: ['ben: INSERT', 'unique_violation → ROLLBACK'], para: 1,
          fx: [{ cross: 'ben: INSERT.101 · Mar 15' }, { ghost: 'ben: INSERT.101 · Mar 16', at: 400 }, { pulse: 'unique_violation → ROLLBACK', tone: 'bad', at: 600 }] },
      ],
      scene: { view: 'nights', note: 'room_nights PK (room_id, night): Ben’s claim on (101, Mar 15) hits a unique violation.' },
    },
    { // 3 — SOLUTION / exclusion constraint
      chapter: 'solution', short: 'EXCLUDE ranges',
      title: 'Store a range; let Postgres reject overlaps',
      body: [
        `Postgres can enforce "no two overlapping ranges per room" directly. Store the stay as a <code>daterange</code> (or a <code>tstzrange</code> for hourly slots such as meeting rooms) and add an <span class="term">exclusion constraint</span>, a generalisation of UNIQUE that compares with any operator:`,
        `<code>CREATE EXTENSION btree_gist;</code><br><code>ALTER TABLE bookings ADD EXCLUDE</code><br><code>&nbsp;USING gist (room_id WITH =,</code><br><code>&nbsp;&nbsp;stay WITH &amp;&amp;);</code><br>Two rows conflict when <code>room_id</code> is equal <em>and</em> the ranges overlap (<code>&amp;&amp;</code>). GiST indexes ranges natively; <code>btree_gist</code> adds the plain equality for the integer column.`,
        `Ranges default to half-open <code>[)</code>, so Ada's <code>[Mar 14, Mar 16)</code> and Cara's <code>[Mar 16, Mar 18)</code> touch without overlapping and both succeed. Ben's <code>[Mar 15, Mar 17)</code> overlaps Ada's and fails with <code>exclusion_violation</code> (23P01), however the requests interleave.`,
      ],
      callout: { kind: 'insight', text: 'An exclusion constraint is UNIQUE for ranges: one row per booking, any length, and the database guarantees no overlap per room.' },
      aside: [
        { kind: 'practice', text: `Cancelled bookings must not block the room. Add a predicate: <code>EXCLUDE USING gist (room_id WITH =, stay WITH &amp;&amp;) WHERE (status &lt;&gt; 'cancelled')</code>. The predicate must be immutable, so it can test a status column but not <code>now()</code>.` },
        { kind: 'gotcha', text: `MySQL, SQL Server and most warehouses have no exclusion constraint. There, use unit rows (previous step), or lock a parent row (<code>SELECT … FROM rooms WHERE id = 101 FOR UPDATE</code>) before the overlap check so bookings for one room run one at a time.` },
      ],
      changes: ['~ check_in, check_out → stay daterange', '+ EXCLUDE USING gist (room_id WITH =, stay WITH &&)', '- room_nights (not needed with ranges)'],
      metrics: { tables: 1, rows: 2, doubleBooked: 0, guard: 'EXCLUDE' },
      beats: [
        { say: 'The stay becomes one daterange column.', show: ['bookings'], para: 0,
          fx: [{ pulse: 'bookings.stay' }, { tag: ['bookings.stay', '[in, out)'], tone: 'info', at: 400 }] },
        { say: 'The constraint: same room_id AND overlapping stay is forbidden.', show: ['EXCLUDE USING gist (room_id WITH =, stay WITH &&)', 'btree_gist supplies = for room_id'], para: 1,
          fx: [{ pulse: 'EXCLUDE USING gist (room_id WITH =, stay WITH &&)' }, { pulse: 'btree_gist supplies = for room_id', at: 500 }] },
        { say: 'Ada’s [Mar 14, Mar 16) goes in.', show: ['ada · B2', 'room 101'], para: 2,
          fx: [{ pulse: 'ada · B2', tone: 'good' }] },
        { say: 'Cara’s [Mar 16, Mar 18) only touches Ada’s on the 16th. Half-open ranges do not overlap, so it fits.', show: ['ada · B2', 'cara · B4', 'half-open [in, out): checkout day is free'], para: 2,
          fx: [{ pulse: 'cara · B4', tone: 'good' }, { pulse: 'half-open [in, out): checkout day is free', at: 500 }] },
        { say: 'Ben’s [Mar 15, Mar 17) overlaps Ada’s night of the 15th: exclusion_violation, rejected.', show: ['ben · B3', 'ada · B2'], para: 2,
          fx: [{ fly: ['ben · B3', 'ada · B2'], kind: 'bad', label: '&&', stay: false }, { cross: 'ben · B3', at: 800 }] },
      ],
      scene: { view: 'exclude', note: 'EXCLUDE USING gist (room_id WITH =, stay WITH &&): ada and cara fit, ben overlaps.' },
    },
    { // 4 — TECHNIQUE / holds + idempotency
      chapter: 'technique', short: 'Holds & retries',
      title: 'Hold the room while they pay, and make retries safe',
      body: [
        `Payment takes minutes, and you cannot keep a transaction open that long. So the booking is a small state machine. Step one inserts a row with <code>status = 'held'</code> and <code>held_until = now() + interval '10 minutes'</code>; the exclusion constraint already protects it. Payment success flips it to <code>confirmed</code>. If the timer runs out first, it becomes <code>expired</code> and the room is free again.`,
        `Because a constraint predicate cannot use <code>now()</code>, something must actually expire stale holds: a job every minute (<code>UPDATE bookings SET status = 'expired' WHERE status = 'held' AND held_until &lt; now()</code>), or the booking transaction itself expiring stale holds on that room before inserting.`,
        `Networks also retry. If Ada's request times out after the server created the hold, her app sends it again. Give each request a client-generated <code>Idempotency-Key</code> and store it with <code>UNIQUE (idem_key)</code>: the retry finds the existing hold B2 and returns it instead of creating a second booking or a second charge.`,
      ],
      callout: { kind: 'tip', text: 'Every reservation system has a state column and an expiry time. Ask in the interview: how long is a hold, and who expires it?' },
      aside: [
        { kind: 'practice', text: `Postgres: <code>INSERT INTO bookings (…, idem_key) VALUES (…, 'k-81') ON CONFLICT (idem_key) DO NOTHING RETURNING id;</code> returns no row on a retry, so follow it with <code>SELECT id, status FROM bookings WHERE idem_key = 'k-81'</code> and send that back. Stripe's API popularised the <code>Idempotency-Key</code> header for exactly this.` },
        { kind: 'interview', text: `For ticketing (Ticketmaster-style), interviewers probe the hold: seats are held for a few minutes during checkout, a hold is a row with an expiry, and abandoned holds return to the pool. Mention that the hold must be atomic (a constraint or conditional update) and that the payment call is idempotent too.` },
      ],
      changes: ['+ status (held | confirmed | expired | cancelled)', '+ held_until timestamptz', '+ idem_key UNIQUE'],
      metrics: { tables: 1, rows: 2, doubleBooked: 0, guard: 'EXCLUDE + hold' },
      beats: [
        { say: 'A booking starts as a hold, with a deadline ten minutes away.', show: ['bookings', 'held', 'held_until = now() + 10 min'], para: 0,
          fx: [{ sweep: ['bookings.status', 'bookings.held_until'] }, { pulse: 'held', at: 600 }, { pulse: 'held_until = now() + 10 min', at: 900 }] },
        { say: 'Payment succeeds before the deadline: held becomes confirmed.', show: ['held', 'confirmed', 'paid'], para: 0,
          fx: [{ fly: ['held', 'confirmed'], kind: 'flush', label: 'paid' }, { pulse: 'confirmed', tone: 'good', at: 900 }] },
        { say: 'If the deadline passes first, a sweeper marks it expired and the room is free again.', show: ['held', 'expired', 'timer ran out'], para: 1,
          fx: [{ fly: ['held', 'expired'], kind: 'bad', label: 'expire', at: 0 }, { tag: ['expired', 'room free'], tone: 'warn', at: 900 }] },
        { say: 'Ada’s request carries an idempotency key, k-81.', show: ['POST /bookings  Idempotency-Key: k-81', 'bookings'], para: 2,
          fx: [{ fly: ['POST /bookings  Idempotency-Key: k-81', 'bookings.idem_key'], kind: 'write', label: 'k-81' }] },
        { say: 'It times out and is retried with the same key. UNIQUE finds the existing hold B2 instead of creating another.', show: ['timeout → retry with k-81', 'UNIQUE (idem_key) → same hold B2', 'bookings'], para: 2,
          fx: [{ fly: ['timeout → retry with k-81', 'bookings.idem_key'], kind: 'read', label: 'k-81', stay: false }, { pulse: 'UNIQUE (idem_key) → same hold B2', tone: 'good', at: 900 }] },
      ],
      scene: { view: 'holds', note: 'held → confirmed or expired; a retried request with the same idempotency key finds the same hold.' },
    },
    { // 5 — TECHNIQUE / counted inventory
      chapter: 'technique', short: 'Counted stock',
      title: 'Counted inventory: test and change in one statement',
      body: [
        `Often you sell a quantity, not a named unit: 5 deluxe rooms on Mar 14, 300 seats in section A, 40 units of a SKU. Keep one counter row per item and night: <code>inventory(room_type, night, total, booked)</code>. Deluxe on Mar 14 has 4 of 5 booked.`,
        `Never read the counter, decide in code, then write a computed value back. Do the test and the change in one statement:<br><code>UPDATE inventory</code><br><code>&nbsp;SET booked = booked + 1</code><br><code>&nbsp;WHERE room_type = 'deluxe'</code><br><code>&nbsp;&nbsp;AND night = '2027-03-14'</code><br><code>&nbsp;&nbsp;AND booked &lt; total;</code>`,
        `Request A updates one row: 5 of 5. Request B, a moment later, waits for A's row lock, then Postgres re-checks <code>booked &lt; total</code> against the new version, finds it false and updates <b>0 rows</b>: sold out. The application reads the row count, never the counter. A <code>CHECK (booked &lt;= total)</code> is the backstop if some other code path forgets.`,
      ],
      callout: { kind: 'insight', text: 'Oversell happens between a read and a write. A conditional UPDATE has no gap: the condition is evaluated on the row it is about to change.' },
      aside: [
        { kind: 'practice', text: `DynamoDB does the same with a conditional write: <code>UpdateExpression: "SET booked = booked + :one"</code>, <code>ConditionExpression: "booked &lt; #total"</code>. A failed condition returns <code>ConditionalCheckFailedException</code>, the equivalent of 0 rows.` },
        { kind: 'gotcha', text: `One counter row for a flash sale is a hot row: every buyer queues on its lock. Split the stock into several counter rows (buckets of 50 seats) and pick one at random, or pre-create seat rows and claim them with <code>FOR UPDATE SKIP LOCKED</code>.` },
      ],
      changes: ['+ inventory(room_type, night, total, booked)', '+ CHECK (booked <= total)'],
      metrics: { tables: 2, rows: 2, doubleBooked: 0, guard: 'booked < total' },
      beats: [
        { say: 'One counter row per room type and night: deluxe on Mar 14 has 4 of 5 booked.', show: ['inventory', 'deluxe rows'], para: 0,
          fx: [{ sweep: ['inventory.total', 'inventory.booked'] }, { pulse: '#inv14', at: 600 }] },
        { say: 'The test and the change are one statement: add one only where booked is still below total.', show: ['UPDATE … SET booked = booked + 1', 'WHERE … AND booked < total'], para: 1,
          fx: [{ pulse: 'UPDATE … SET booked = booked + 1' }, { pulse: 'WHERE … AND booked < total', at: 400 }] },
        { say: 'Request A updates one row: the last deluxe room is now booked, 5 of 5.', show: ['request A', 'deluxe rows', 'A: 1 row → 5 of 5'], para: 2,
          fx: [{ fly: ['request A', '#inv14'], kind: 'write', label: '+1' }, { relabel: ['#inv14', 'Mar 14 · 5 of 5 booked'], at: 900 }, { pulse: 'A: 1 row → 5 of 5', tone: 'good', at: 1000 }] },
        { say: 'Request B waits for A’s lock, re-checks booked < total, and updates 0 rows: sold out.', show: ['request B', 'deluxe rows', 'B: 0 rows → sold out'], para: 2,
          fx: [{ fly: ['request B', '#inv14'], kind: 'bad', label: '+1?' }, { lock: '#inv14', label: 'A holds lock', at: 200 }, { pulse: 'B: 0 rows → sold out', tone: 'bad', at: 1100 }] },
        { say: 'A CHECK constraint is the backstop for any code path that forgets.', show: ['CHECK (booked <= total)', 'inventory'], para: 2,
          fx: [{ pulse: 'CHECK (booked <= total)' }] },
      ],
      scene: { view: 'counter', note: 'UPDATE … SET booked = booked + 1 WHERE booked < total: A gets the last room, B gets 0 rows.' },
    },
    { // 6 — TRADEOFF / locking styles
      chapter: 'tradeoff', short: 'Who waits',
      title: 'Pessimistic, optimistic or conditional',
      body: [
        `<b>Pessimistic</b>: <code>SELECT … FROM inventory WHERE … FOR UPDATE</code> locks the row, then the code decides and writes. It is simple to reason about and fits rules that span several rows (a group booking across three room types), but every other buyer of that row waits in line until you commit.`,
        `<b>Optimistic</b>: read the row with its <code>version</code>, compute, then <code>UPDATE … SET booked = 5, version = 8 WHERE id = … AND version = 7</code>. Zero rows means someone else changed it, so reload and retry. Nobody waits, which is ideal when conflicts are rare, but under a flash sale most attempts fail and retry. <b>Conditional</b> updates (previous step) need neither lock nor retry loop, but only fit when the rule fits in one <code>WHERE</code> clause.`,
      ],
      callout: { kind: 'tip', text: 'Low contention: optimistic. A rule that fits one WHERE: conditional update. A multi-row rule under contention: lock with FOR UPDATE, always in the same order to avoid deadlocks.' },
      aside: [
        { kind: 'practice', text: `Seat maps: pre-create one row per seat and claim "any free seat in section A" with <code>SELECT id FROM seats WHERE section = 'A' AND hold_id IS NULL LIMIT 1 FOR UPDATE SKIP LOCKED</code>. Concurrent buyers skip each other's locked rows instead of queueing (Postgres 9.5+, MySQL 8.0+).` },
        { kind: 'interview', text: `If asked "optimistic or pessimistic locking?", answer with the contention level and the rule's shape, not a preference. Then mention what the user sees: a retry loop may feel slow during a sale, and a lock queue can time out.` },
      ],
      metrics: { tables: 2, rows: 2, doubleBooked: 0, guard: 'lock / version / WHERE' },
      beats: [
        { say: 'Pessimistic: lock the row with FOR UPDATE, then decide. Others wait in line.', show: ['pessimistic', 'lock the row, then decide', 'others wait in line', 'fits: multi-row rules'], para: 0,
          fx: [{ lock: 'lock the row, then decide', label: 'FOR UPDATE' }, { pulse: 'others wait in line', tone: 'warn', at: 600 }] },
        { say: 'Optimistic: write only if the version is still 7. Zero rows means reload and retry.', show: ['optimistic', 'UPDATE … WHERE version = 7', '0 rows → reload, retry', 'fits: rare conflicts'], para: 1,
          fx: [{ pulse: 'UPDATE … WHERE version = 7' }, { pulse: '0 rows → reload, retry', tone: 'warn', at: 500 }] },
        { say: 'Conditional: the rule is the WHERE clause. No lock held across code, no retry loop.', show: ['conditional', 'WHERE booked < total', 'no read, no retry loop', 'fits: counters, seats'], para: 1,
          fx: [{ pulse: 'WHERE booked < total', tone: 'good' }, { pulse: 'no read, no retry loop', at: 400 }] },
        { say: 'For seat maps, SKIP LOCKED lets buyers pass over seats someone else is claiming.', show: ['seat maps: FOR UPDATE SKIP LOCKED picks any free seat'], para: 1,
          fx: [{ pulse: 'seat maps: FOR UPDATE SKIP LOCKED picks any free seat' }] },
      ],
      scene: { view: 'locking', note: 'Pessimistic locks, optimistic retries, conditional updates: all correct, different behaviour under load.' },
    },
    { // 7 — NUMBERS
      chapter: 'numbers', short: 'Race odds',
      title: 'How often does the race actually fire?',
      body: [
        `"It's only a few milliseconds" is the usual defence of check-then-insert. Put numbers on it. If requests for the same room-night arrive at random at rate λ per second, the chance that at least one other arrives inside your check-to-write gap of <em>g</em> seconds is <code>1 − e^(−λg)</code>.`,
        `A quiet room-night with one request an hour is essentially never raced. A hot one, the last room on a holiday weekend or a seat in a concert onsale, can see 20 requests a second; with a 50 ms gap (two round trips to the database plus some code), that is <b>1 − e^(−1) ≈ 63%</b>. Each one of those is a potential double booking unless a constraint stands in the way.`,
      ],
      callout: { kind: 'warn', text: 'Races are rare on average and constant on the items that matter most: the scarce ones everybody wants at the same time.' },
      calc: {
        title: 'Chance a competing request lands in your check-to-write window',
        intro: 'Requests for one room-night (or one seat) arrive independently at a steady average rate. The window is the time between your availability check and your write.',
        inputs: [
          { id: 'rate', label: 'Requests per second for the same item', min: 0.001, max: 1000, value: 20, log: true, step: 0.001, fmt: v => fmt.dec(v, v < 1 ? 3 : 0) },
          { id: 'gap', label: 'Check-to-write gap', min: 1, max: 2000, value: 50, log: true, step: 1, unit: 'ms' },
        ],
        outputs: [
          { label: 'Chance of a competitor in the window', value: v => pHit(v.rate, v.gap), fmt: n => fmt.pct(n, n < 0.01 ? 2 : 0), tone: (v, n) => n > 0.1 ? 'bad' : n > 0.01 ? 'warn' : 'good' },
          { label: 'Expected competitors in the window', value: v => v.rate * v.gap / 1000, fmt: n => fmt.dec(n, n < 1 ? 3 : 1) },
          { label: 'With a constraint or atomic update', value: () => 0, fmt: () => 'never oversold', tone: () => 'good' },
        ],
        bars: {
          title: 'Chance of a competitor, by gap length (at this request rate)',
          fmt: n => fmt.pct(n, n < 0.01 ? 2 : 0),
          items: v => [
            { label: '5 ms gap', value: pHit(v.rate, 5), tone: 'warn' },
            { label: '50 ms gap', value: pHit(v.rate, 50), tone: 'warn' },
            { label: '500 ms gap', value: pHit(v.rate, 500), tone: 'bad' },
            { label: `your gap (${v.gap} ms)`, value: pHit(v.rate, v.gap), tone: 'bad' },
          ],
        },
        note: v => `At <b>${fmt.dec(v.rate, v.rate < 1 ? 3 : 0)}</b> requests/s and a <b>${v.gap} ms</b> gap, another request lands in your window <b>${fmt.pct(pHit(v.rate, v.gap), 1)}</b> of the time. A primary key, an exclusion constraint or a conditional UPDATE makes that number irrelevant.`,
      },
      aside: [
        { kind: 'gotcha', text: `The gap is longer than it looks: connection-pool wait, a GC pause or a slow payment-fraud call between the check and the insert can stretch 50 ms to seconds, and that happens exactly when the system is under the load of a big sale.` },
      ],
      metrics: { tables: 2, rows: 2, doubleBooked: 'likely (63%)', guard: 'none (app check)' },
      beats: [
        { say: 'Ada’s request checks availability, then writes 50 ms later.', show: ['ada: SELECT … INSERT'], para: 0,
          fx: [{ pulse: 'ada: SELECT … INSERT' }] },
        { say: 'Ben’s request lands inside that window, so it sees the same free room.', show: ['ada: SELECT … INSERT', 'ben checks'], para: 0,
          fx: [{ pulse: 'ben checks', tone: 'bad' }, { tag: ['ada: SELECT … INSERT', 'race'], tone: 'bad', at: 500 }] },
        { say: 'For a hot item with 20 requests per second, that happens about 63% of the time.', show: ['20 requests/s for the same room-night', 'P(another arrives in 50 ms) = 1 − e^(−20 × 0.05) ≈ 63%'], para: 1,
          fx: [{ pulse: '20 requests/s for the same room-night' }, { pulse: 'P(another arrives in 50 ms)', tone: 'bad', at: 500 }] },
        { say: 'Try the sliders: quiet items almost never race, hot items race constantly.', show: [], para: 1,
          fx: [{ tag: ['ben checks', 'competitor'], tone: 'warn' }] },
      ],
      scene: { view: 'odds', note: 'A 50 ms check-to-write gap at 20 requests/s: a competitor arrives about 63% of the time.' },
    },
    { // 8 — RECAP
      chapter: 'recap', short: 'Recap',
      title: 'The booking model, end to end',
      body: [
        `Never sell the same thing twice by checking first. Make the database refuse it: a primary key per unit (<code>room_nights(room_id, night)</code>, seats), an exclusion constraint over ranges (<code>EXCLUDE USING gist (room_id WITH =, stay WITH &amp;&amp;)</code>), or one conditional UPDATE on a counter (<code>WHERE booked &lt; total</code>).`,
        `Around that core: bookings move <code>held → confirmed</code> or <code>held → expired</code> with a <code>held_until</code> deadline; every request carries an idempotency key under a UNIQUE constraint; and you choose pessimistic, optimistic or conditional concurrency by contention and the shape of the rule.`,
      ],
      callout: { kind: 'insight', text: 'Interview script: what is the unit sold → constraint that forbids double sale → hold with expiry → idempotent request → hot-row plan for a big sale.' },
      aside: [
        { kind: 'tryit', text: `In Postgres: create the <code>bookings</code> table with the EXCLUDE constraint, open two psql sessions, <code>BEGIN</code> in both, insert overlapping stays for room 101 in each, and commit the first. Watch the second insert block, then fail with <code>conflicting key value violates exclusion constraint</code>.` },
      ],
      metrics: { tables: 3, rows: 2, doubleBooked: 0, guard: 'constraint' },
      beats: [
        { say: 'Range bookings: an exclusion constraint forbids overlapping stays per room.', show: ['bookings', 'EXCLUDE overlapping ranges'], para: 0,
          fx: [{ pulse: 'bookings.stay' }, { pulse: 'EXCLUDE overlapping ranges', at: 400 }] },
        { say: 'Unit bookings: a primary key per room-night or seat.', show: ['room_nights', 'PK per room-night'], para: 0,
          fx: [{ sweep: ['room_nights.room_id', 'room_nights.night'] }, { pulse: 'PK per room-night', at: 600 }] },
        { say: 'Counted stock: one atomic conditional update.', show: ['inventory', 'booked < total, atomically'], para: 0,
          fx: [{ pulse: 'inventory.booked' }, { pulse: 'booked < total, atomically', at: 400 }] },
        { say: 'Holds expire, and every request carries an idempotency key.', show: ['bookings', 'holds expire · requests carry an idempotency key'], para: 1,
          fx: [{ sweep: ['bookings.status', 'bookings.held_until', 'bookings.idem_key'] }, { pulse: 'holds expire · requests carry an idempotency key', at: 800 }] },
      ],
      scene: { view: 'recap', note: 'A constraint or one atomic statement decides who wins; holds expire; requests are idempotent.' },
    },
  ],
};
