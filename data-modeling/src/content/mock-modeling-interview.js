/* content/mock-modeling-interview.js — the "Mock Modeling Interview" page, as
   DATA. A Mastery & Review page played as a full, multi-round mock of the
   product-company data-modeling interview, on one product: a food-delivery
   app. Each round has the prompt, what to clarify, a model answer drawn in the
   scene, the SQL where it matters, asides on what the interviewer is scoring,
   and a `quiz` of follow-ups (rendered by renderQuiz in db/learn-cards.js).

   Rounds: intro (clarify) → 1 OLTP schema → 1 follow-ups (states, retries) →
   2 analytics model → 2 metric SQL → 3 NoSQL & scale → 4 curveball → rubric.

   One dataset throughout: customer 42 (Ada), restaurant 7 in Austin
   (America/Chicago), order 1001 placed 2024-06-01 18:02, picked up 18:21,
   delivered 18:39 against a promise of 18:40, courier 9. */

const sql = (code) => `<pre><code>${code}</code></pre>`;

export const mockModelingInterviewLesson = {
  id: 'mock-modeling-interview',
  title: 'Mock Modeling Interview',
  group: 'Mastery & Review',
  summary: 'A full four-round mock on one product, a food-delivery app: clarify the prompt, design the OLTP schema, harden it for retries, build the analytics model, write the metric SQL, move live tracking to a NoSQL hot path, absorb a curveball with a safe migration, and score yourself on the rubric.',
  minutes: 40,
  level: 'advanced',
  metrics: ['mkRound', 'mkMin', 'tables'],
  legend: [],
  goals: [
    { text: 'Clarify only what changes a table, then state assumptions', step: 0 },
    { text: 'Round 1: an OLTP schema with keys, cardinality and frozen prices', step: 1 },
    { text: 'Round 1: status history and an idempotent checkout', step: 2 },
    { text: 'Round 2: an accumulating-snapshot fact at a declared grain', step: 3 },
    { text: 'Round 2: on-time and repeat-rate SQL with stated denominators', step: 4 },
    { text: 'Round 3: access patterns, keys and hot keys for live tracking', step: 5 },
    { text: 'Round 4: a new entity and an expand/contract migration', step: 6 },
    { text: 'Score the answer: strong and weak signals per round', step: 7 },
  ],

  steps: [
    /* ─────────────────────────────────────────────────────────────────── */
    { // 0 — the prompt
      chapter: 'setup', short: 'The prompt',
      title: 'The prompt, and what to clarify',
      body: [
        `The interviewer says: <em>“We’re a food-delivery app. Design the data model behind it, then we’ll talk metrics and scale.”</em> The slot is 60 minutes, and four rounds will grow out of this one prompt: the transactional schema, an analytics model with metric SQL, NoSQL and scale follow-ups, and a curveball. For the first five minutes, nothing goes on the board.`,
        `Ask the questions whose answers change tables. <b>Who are the actors?</b> Customers, restaurants, couriers. <b>Can one order span restaurants?</b> No: one restaurant per order. <b>Do menu prices change?</b> Yes, so the price paid must be frozen on the order. <b>Which states matter?</b> Placed, accepted, picked up, delivered, cancelled. <b>What scale?</b> About 2 million orders a day in 40 cities, couriers pinging location every 5 seconds. <b>Which decisions use the data?</b> On-time delivery, repeat ordering, courier pay.`,
        `Then say the scope back in one breath and write it down: “OLTP for ordering and delivery, a warehouse model for on-time and repeat rates, live tracking as the scale problem; payments and menu search are out.” That list is the contract you point at when a follow-up drifts.`,
      ],
      callout: { kind: 'tip', text: 'Ask only what changes a table, a key or a grain. “One restaurant per order?” changes the schema; “which app platforms?” doesn’t, yet.' },
      aside: [
        { kind: 'interview', text: `The interviewer is scoring whether you bound the problem. Strong candidates finish clarifying in about five minutes with explicit assumptions (“I’ll assume one restaurant per order; tell me if baskets can mix”). Weak ones ask nothing, or ask twenty questions and never commit.` },
        { kind: 'gotcha', text: `Don’t skip “which decisions use this data?”. It is the question that connects Round 1 to Round 2: without it, the analytics model has no grain to aim at.` },
      ],
      metrics: { mkRound: 'Intro', mkMin: 5, tables: 0 },
      beats: [
        { say: 'The prompt names a product, not a schema: model a food-delivery app, then metrics and scale.', show: ['Interviewer'], para: 0,
          fx: [{ pulse: 'Interviewer' }] },
        { say: 'First the actors: who creates the data, and who reads it.', show: ['Clarify', 'Actors: customer · restaurant · courier'], para: 1,
          fx: [{ pulse: 'Actors: customer · restaurant · courier' }] },
        { say: 'Then the questions that change tables: one restaurant per order, prices that change, the states an order goes through.', show: ['Clarify', 'One restaurant per order?', 'Menu prices change?', 'Which order states?'], para: 1,
          fx: [{ sweep: ['One restaurant per order?', 'Menu prices change?', 'Which order states?'] }, { tag: ['Menu prices change?', 'freeze the price'], tone: 'warn', at: 1200 }] },
        { say: 'Scale and the decisions the data drives: 2 million orders a day, on-time and repeat rates.', show: ['Clarify', 'Scale: 2 M orders / day', 'Which decisions use it?'], para: 1,
          fx: [{ sweep: ['Scale: 2 M orders / day', 'Which decisions use it?'] }] },
        { say: 'Say the scope back and write it down: it is the contract for the next 55 minutes.', show: ['Agreed scope'], para: 2,
          fx: [{ sweep: ['In: ordering + delivery OLTP', 'In: on-time + repeat metrics', 'In: live tracking at scale', 'Out: payments, menu search'] }, { tag: ['Agreed scope', 'written down'], tone: 'good', at: 1300 }] },
      ],
      quiz: [
        {
          q: `Five minutes in, you have asked about the actors and the order states. Which next question changes the schema the most?`,
          answer: 1,
          options: [
            { text: `Which mobile platforms does the app run on?`, why: `Platform matters for event tracking later, but no table, key or grain in the order model depends on it.` },
            { text: `Can one order contain items from several restaurants?`, why: `Right. It decides whether restaurant_id lives on orders or on each line, and whether one delivery can have several pickups.` },
            { text: `How many engineers will maintain this schema?`, why: `Team size shapes process, not the model. Clarifying time is best spent on answers that change tables.` },
            { text: `Should the database be Postgres or MySQL?`, why: `Engine choice is a physical decision that comes after the logical model; asking it first signals jumping to implementation.` },
          ],
        },
        {
          q: `The interviewer answers “you decide” to most of your clarifying questions. What is the strongest move?`,
          answer: 3,
          options: [
            { text: `Keep asking until every detail is pinned down`, why: `An open answer is an invitation to decide. Stalling for certainty burns the time the rounds need.` },
            { text: `Design for every possible answer at once`, why: `A model that hedges every choice is vague everywhere. Pick one, and note the alternative.` },
            { text: `Ask the interviewer to choose for you instead`, why: `They said you decide; handing it back reads as unwillingness to own a trade-off.` },
            { text: `State an assumption aloud, write it down, move on`, why: `Right. “I’ll assume one restaurant per order and revisit if not” bounds the problem and shows judgement; the written assumptions become your contract.` },
          ],
        },
      ],
      scene: { view: 'prompt', note: 'The prompt: a food-delivery app. Clarify what changes a table, then write the agreed scope down. No tables yet.' },
    },

    /* ─────────────────────────────────────────────────────────────────── */
    { // 1 — Round 1: OLTP schema
      chapter: 'solution', short: 'R1 · OLTP',
      title: 'Round 1 — the transactional schema',
      body: [
        `Round 1 is the system of record. Name the entities, then the keys, then read each relationship’s cardinality aloud: a customer places many <code>orders</code>; an order belongs to one restaurant; an order has many lines; a restaurant offers many <code>menu_items</code>; an order gets one <code>deliveries</code> row once a courier is assigned, and a courier makes many deliveries. Every primary key is a surrogate <code>bigint</code>, and natural rules, like one account per email, become <code>UNIQUE</code> constraints.`,
        `The decisions that matter sit on <code>order_items</code>. It is keyed <code>(order_id, line_no)</code>, a weak entity of its order, so the same dish can appear on two lines with different options. And it stores <code>unit_price_cents</code>, the price <em>paid</em>, frozen at checkout, because the price on <code>menu_items</code> will change next week. Money is integer cents, never a float.`,
        `Write the one table that carries those decisions:` + sql(`CREATE TABLE order_items (
  order_id bigint REFERENCES orders,
  line_no  int,
  item_id  bigint NOT NULL
           REFERENCES menu_items,
  qty      int NOT NULL CHECK (qty &gt; 0),
  unit_price_cents int NOT NULL,
  PRIMARY KEY (order_id, line_no));`) + `On <code>deliveries</code>, <code>UNIQUE (order_id)</code> is what keeps it 1:1 with its order; the foreign key alone would allow two.`,
      ],
      callout: { kind: 'insight', text: 'Facts that must not change when the source changes (the price paid) are copied onto the row that records the event. That is not denormalization: it is a different fact.' },
      aside: [
        { kind: 'interview', text: `Narrate cardinality as you draw each line (“one order, many lines; the foreign key goes on order_items”). Interviewers check crow’s feet against what you said, and a 1:1 without UNIQUE is the most common slip they catch.` },
        { kind: 'practice', text: `Index the foreign keys you will join and filter on: <code>orders(customer_id, placed_at)</code> serves “my orders, newest first”, and <code>deliveries(courier_id)</code> serves the courier app. Postgres does not index foreign keys for you.` },
      ],
      changes: ['+ customers · restaurants · menu_items · couriers', '+ orders (FK customer, FK restaurant)', '+ order_items (order_id, line_no) with unit_price_cents', '+ deliveries with UNIQUE (order_id)'],
      metrics: { mkRound: '1 · OLTP', mkMin: 15, tables: 7 },
      beats: [
        { say: 'One customer places many orders: customer_id is a foreign key on orders.', show: ['customers', 'orders'], para: 0,
          fx: [{ draw: ['orders.customer_id', 'customers.customer_id'] }, { tag: ['orders', 'FK on the many side'], tone: 'info', at: 700 }] },
        { say: 'Each order belongs to one restaurant, and a restaurant offers many menu items.', show: ['orders', 'restaurants', 'menu_items'], para: 0,
          fx: [{ draw: ['orders.restaurant_id', 'restaurants.restaurant_id'] }, { draw: ['menu_items.restaurant_id', 'restaurants.restaurant_id'], at: 600 }] },
        { say: 'order_items is keyed by its order plus a line number: two bowls of pho with different options are two lines.', show: ['order_items', 'orders'], para: 1,
          fx: [{ pulse: ['order_items.order_id', 'order_items.line_no'] }, { tag: ['order_items', 'weak entity'], tone: 'info', at: 600 }] },
        { say: 'The price paid is copied onto the line at checkout; the menu price is free to change next week.', show: ['order_items', 'menu_items', 'price frozen at checkout'], para: 1,
          fx: [{ fly: ['menu_items.price_cents', 'order_items.unit_price_cents'], kind: 'write', label: '1200' }, { pulse: 'price frozen at checkout', at: 900 }] },
        { say: 'deliveries points at its order with a unique foreign key: one delivery per order, no more.', show: ['deliveries', 'orders', '1 : 1'], para: 2,
          fx: [{ draw: ['deliveries.order_id', 'orders.order_id'] }, { tag: ['deliveries', 'UNIQUE (order_id)'], tone: 'good', at: 700 }] },
      ],
      quiz: [
        {
          q: `A dish costs $12.00 when Ada orders it; next week the restaurant raises it to $13.50. Her receipt must still say $12.00. Where does that $12.00 live?`,
          answer: 0,
          options: [
            { text: `On order_items.unit_price_cents, set at checkout`, why: `Right. The price paid is a fact about the order line, frozen when it is sold; menu_items keeps only the current price.` },
            { text: `On menu_items, read through the line’s item_id`, why: `That reads today’s price, $13.50. The menu row changes; the sale must not.` },
            { text: `In a menu price history table, joined by date`, why: `It can reconstruct the price, but every receipt then needs a temporal join, and a mid-day change makes “which price?” ambiguous. Store the fact on the line.` },
            { text: `Recomputed from the restaurant’s price list`, why: `The price list is current state. Re-deriving a past sale from current state is exactly the anomaly the line snapshot avoids.` },
          ],
        },
        {
          q: `deliveries has <code>order_id REFERENCES orders</code> and no other constraint on it. A courier-assignment retry inserts a second deliveries row for order 1001. What should the schema have said?`,
          answer: 2,
          options: [
            { text: `order_id NOT NULL, so the retry fails`, why: `NOT NULL forbids a missing order id; the retry supplies a valid one. It says nothing about how many rows share it.` },
            { text: `ON DELETE CASCADE on that foreign key`, why: `CASCADE decides what happens when the order is deleted. It doesn’t limit how many deliveries point at one order.` },
            { text: `UNIQUE (order_id), so it is truly 1:1`, why: `Right. A foreign key plus UNIQUE is how a 1:1 is stated; without UNIQUE the relationship has quietly become 1:N.` },
            { text: `A primary key on (delivery_id, order_id)`, why: `delivery_id is already unique, so the pair is too; two rows for order 1001 still fit under different delivery ids.` },
          ],
        },
        {
          q: `The interviewer asks why order_items is keyed (order_id, line_no) rather than (order_id, item_id). What is the best answer?`,
          answer: 3,
          options: [
            { text: `line_no is narrower to index than item_id`, why: `Key width isn’t the reason. The question is what identifies one line of an order.` },
            { text: `item_id can be NULL for custom items`, why: `Primary-key columns can never be NULL anyway, so this argues for neither choice.` },
            { text: `(order_id, item_id) would break 2NF`, why: `Neither key breaks 2NF here; the choice is about identity, not about a partial dependency.` },
            { text: `The same dish can appear on two lines`, why: `Right. Two bowls of pho, one with no onions, are two lines of the same item. (order_id, line_no) lets both exist; (order_id, item_id) refuses the second.` },
          ],
        },
      ],
      scene: { view: 'oltp', note: 'Round 1 — customers, orders, order_items, menu_items, restaurants, deliveries: surrogate keys, FKs on the many side, the price frozen on the line.' },
    },

    /* ─────────────────────────────────────────────────────────────────── */
    { // 2 — Round 1 follow-ups: states and retries
      chapter: 'technique', short: 'R1 · retries',
      title: 'Round 1, follow-ups — order states and retries',
      body: [
        `The first follow-up is about change: “How do you know when an order was picked up?” A <code>status</code> column answers <em>what is true now</em> and forgets the rest. Keep it for the app, but also append every transition to <code>order_status_events(order_id, status, at)</code>, an insert-only history, in the same transaction. Constrain <code>status</code> to the agreed states (<code>placed</code>, <code>accepted</code>, <code>picked_up</code>, <code>delivered</code>, <code>cancelled</code>) with a <code>CHECK</code> or a small reference table.`,
        `The second is about retries: “Checkout times out and the customer taps again.” The app generates a <code>client_request_id</code> once per checkout and resends it on every retry; the schema makes it unique per customer, so the retry finds the first order instead of creating a second:` + sql(`INSERT INTO orders (customer_id,
  restaurant_id, client_request_id,
  status, placed_at)
VALUES (42, 7, 'c0ffee-81',
  'placed', now())
ON CONFLICT (customer_id, client_request_id)
DO NOTHING;`),
        `Say what each guard is for: the history table answers <em>when</em>, the <code>CHECK</code> keeps invalid states out, and the unique key makes checkout safe to repeat. When the insert returns no row, the service reads the existing order by the same key and returns it.`,
      ],
      callout: { kind: 'insight', text: 'Current state in a column, history in an append-only table, and a client-generated key that makes the write safe to repeat.' },
      aside: [
        { kind: 'interview', text: `Interviewers probe retries because most candidates design only the happy path. “The client generates the key once and retries with it; the server enforces uniqueness” covers both halves in one sentence.` },
        { kind: 'practice', text: `Guard transitions in the UPDATE itself: <code>UPDATE orders SET status = 'picked_up' WHERE order_id = 1001 AND status = 'accepted'</code>. Zero rows updated means the transition was not legal, with no race between a read and a write.` },
      ],
      changes: ['+ order_status_events (order_id, status, at), insert-only', '~ orders.status CHECK in the agreed states', '+ UNIQUE (customer_id, client_request_id)'],
      metrics: { mkRound: '1 · OLTP', mkMin: 22, tables: 8 },
      beats: [
        { say: 'orders.status says what is true now; on its own it forgets when each step happened.', show: ['orders'], para: 0,
          fx: [{ pulse: 'orders.status' }, { tag: ['orders', 'now only'], tone: 'warn', at: 500 }] },
        { say: 'So every transition is also appended to order_status_events: 18:02 placed through 18:39 delivered.', show: ['orders', 'order_status_events'], para: 0,
          fx: [{ sweep: ['order_status_events.1001 · placed', 'order_status_events.1001 · accepted', 'order_status_events.1001 · picked_up', 'order_status_events.1001 · delivered'] }, { tag: ['order_status_events', 'append-only'], tone: 'good', at: 1300 }] },
        { say: 'A CHECK keeps status inside the agreed states; cancelled is a legal exit before pickup.', show: ['Order states'], para: 0,
          fx: [{ sweep: ['placed', 'accepted', 'picked_up', 'delivered'] }, { pulse: 'cancelled', at: 1100 }] },
        { say: 'A retried checkout carries the same client_request_id, so the unique key turns it into a no-op.', show: ['orders', 'retry → ON CONFLICT DO NOTHING'], para: 1,
          fx: [{ fly: ['retry → ON CONFLICT DO NOTHING', 'orders.client_request_id'], kind: 'bad', label: 'retry' }, { tag: ['orders.client_request_id', 'already exists'], tone: 'good', at: 900 }] },
      ],
      quiz: [
        {
          q: `Status history lives in order_status_events. A dashboard needs the current status of 50,000 open orders every few seconds. What is the sensible design?`,
          answer: 1,
          options: [
            { text: `Compute the latest event per order on each refresh`, why: `It works, but scanning history for the latest row per order on every refresh pays repeatedly for a value you can keep.` },
            { text: `Keep orders.status, updated with each event`, why: `Right. The current-state column serves the hot read; the event table keeps the history. Write both in one transaction so they can’t disagree.` },
            { text: `Drop the history table; the status is enough`, why: `Then “when was it picked up?” has no answer, and the on-time metrics in Round 2 have nothing to measure.` },
            { text: `Store the history as a JSON array on orders`, why: `An ever-growing array on a hot row rewrites the row on every transition and can’t be indexed by time.` },
          ],
        },
        {
          q: `Checkout retries reuse client_request_id, unique per customer. A minute later customer 42 places a second, genuine order. What happens?`,
          answer: 0,
          options: [
            { text: `It succeeds: a new checkout gets a new id`, why: `Right. The key identifies one checkout attempt, not the customer. A new checkout gets a new id; only a retry of the same one reuses it.` },
            { text: `It fails: the customer already has an order`, why: `Uniqueness is on (customer_id, client_request_id), not on customer_id. Different checkouts have different ids.` },
            { text: `It is merged into the first order`, why: `Nothing merges. Either the key matches an earlier attempt (a retry) or it doesn’t (a new order).` },
            { text: `It succeeds only once the first is delivered`, why: `The key has no link to order state. Two open orders at once are allowed.` },
          ],
        },
      ],
      scene: { view: 'lifecycle', note: 'Round 1 follow-ups — a status column for now, an append-only event table for history, a CHECK on states, and an idempotent checkout key.' },
    },

    /* ─────────────────────────────────────────────────────────────────── */
    { // 3 — Round 2: analytics model
      chapter: 'solution', short: 'R2 · model',
      title: 'Round 2 — the analytics model',
      body: [
        `Round 2 starts from the decisions agreed in the intro: on-time delivery and repeat ordering. Both are about orders and their milestones, so declare the grain as a sentence: <b>one row per order, from placement to delivery</b>. That is an <span class="term">accumulating snapshot</span>: <code>fact_delivery</code> carries <code>placed_at</code>, <code>promised_at</code>, <code>delivered_at</code> and the other milestones, and the row is updated as the order moves. Its measures are <code>subtotal_cents</code>, the delivery fee and the minutes between milestones.`,
        `Around it sit <code>dim_customer</code>, <code>dim_date</code>, <code>dim_courier</code> and <code>dim_restaurant</code>, whose <code>cuisine</code> is Type 2, so a restaurant that rebrands keeps its old sales under the old cuisine. <code>order_id</code> stays on the fact as a degenerate dimension. Item questions get their own transaction fact at <b>one row per order line</b>; the two grains never share a table.`,
        `Physically, partition by <code>order_date</code> in the <em>restaurant’s</em> zone, so Tuesday in Austin means Austin’s Tuesday, and cluster by city. Say why the fact type fits: an order has a fixed set of milestones and finishes within an hour or two, so updating its one row is cheap, and every lag is a subtraction on that row.`,
      ],
      callout: { kind: 'insight', text: 'Grain first, as a sentence: one row per order, placement to delivery. The fact type follows: a process with fixed milestones is an accumulating snapshot.' },
      aside: [
        { kind: 'interview', text: `Expect “why not just query the OLTP tables?”. Answer: a different shape for different questions (wide dimensions, history kept on purpose), and analytics scans must not steal I/O from checkout.` },
        { kind: 'gotcha', text: `Cancelled orders stay in the fact, with their status and no delivered_at. Dropping them makes every rate look better than it is, and “cancellation rate” becomes impossible.` },
      ],
      changes: ['+ fact_delivery: one row per order (accumulating snapshot)', '+ dim_customer · dim_restaurant (cuisine Type 2) · dim_courier · dim_date', '+ fact_order_line beside it, at line grain', '~ partition by order_date in restaurant local time'],
      metrics: { mkRound: '2 · model', mkMin: 32, tables: 14 },
      beats: [
        { say: 'Say the grain first: one row per order, from placement to delivery.', show: ['fact_delivery', 'grain: one row per order'], para: 0,
          fx: [{ pulse: 'grain: one row per order' }, { pulse: 'fact_delivery.order_id', at: 500 }] },
        { say: 'The row fills in as the order moves: placed, promised, delivered. It is an accumulating snapshot.', show: ['fact_delivery', 'accumulating snapshot'], para: 0,
          fx: [{ sweep: ['fact_delivery.placed_at', 'fact_delivery.promised_at', 'fact_delivery.delivered_at'] }, { pulse: 'accumulating snapshot', at: 1000 }] },
        { say: 'Each milestone pair is a lag: 18:02 to 18:39 is 37 minutes, one minute inside the promise.', show: ['fact_delivery'], para: 0,
          fx: [{ fly: ['fact_delivery.placed_at', 'fact_delivery.delivered_at'], kind: 'read', label: '37 min', side: 'right' }, { tag: ['fact_delivery.delivered_at', 'on time'], tone: 'good', at: 900 }] },
        { say: 'Dimensions around it; cuisine is Type 2, so a rebrand doesn’t rewrite last year.', show: ['fact_delivery', 'dim_customer', 'dim_restaurant', 'dim_courier', 'dim_date'], para: 1,
          fx: [{ sweep: ['dim_customer', 'dim_date', 'dim_restaurant', 'dim_courier'] }, { tag: ['dim_restaurant.cuisine', 'Type 2'], tone: 'info', at: 1100 }] },
        { say: 'Partition by the restaurant’s local order date, so a city’s Tuesday is its own Tuesday.', show: ['partition: order_date (local)', 'dim_date'], para: 2,
          fx: [{ pulse: 'partition: order_date (local)' }] },
      ],
      quiz: [
        {
          q: `The interviewer asks which fact type serves the on-time metrics. Each order passes placed → accepted → picked up → delivered within about an hour. Which fits best?`,
          answer: 2,
          options: [
            { text: `A transaction fact, one row per status event`, why: `It records every event, but each lag then needs a self-join or pivot across rows. Keep it as a source; it isn’t the best serving shape.` },
            { text: `A periodic snapshot of open orders every hour`, why: `Orders live about an hour, so many never appear in an hourly snapshot at all, and lags can’t be measured from it.` },
            { text: `An accumulating snapshot, one row per order`, why: `Right. A process with fixed milestones fits one row updated as it moves: each milestone is a column, and each lag is a subtraction on one row.` },
            { text: `A factless fact of order and courier keys`, why: `Factless facts record that a combination happened; this question is about times and durations, which need columns.` },
          ],
        },
        {
          q: `Marketing asks to slice fact_delivery by the dish ordered. What do you say?`,
          answer: 3,
          options: [
            { text: `Add a dish_key column to fact_delivery`, why: `An order has several dishes, so one dish_key per order row means picking one dish or duplicating the order.` },
            { text: `Duplicate each order row once per dish`, why: `Then subtotal and fee repeat per dish, and every SUM over the fact double-counts.` },
            { text: `Store a comma-separated dish list on the fact`, why: `A packed list can’t be joined or grouped, and it breaks the rule that a fact holds keys and measures only.` },
            { text: `Dish is below the grain: use the order-line fact`, why: `Right. The grain decides what can attach. Dish is per line, so it belongs on the order-line fact, which rolls up to orders when needed.` },
          ],
        },
        {
          q: `Restaurant 7 changes its cuisine from “Vietnamese” to “Asian fusion” in July. Finance wants last year’s revenue by cuisine to stay exactly as reported. How should dim_restaurant handle cuisine?`,
          answer: 0,
          options: [
            { text: `Type 2: a new version row from July`, why: `Right. Past orders keep pointing at the version they were booked under, so last year’s report doesn’t move.` },
            { text: `Type 1: overwrite the cuisine value`, why: `Overwriting moves every past order to “Asian fusion” and silently rewrites last year’s numbers.` },
            { text: `Store cuisine on fact_delivery instead`, why: `Descriptive attributes belong in dimensions. Copying them into the fact turns every correction into a rewrite of millions of rows.` },
            { text: `Delete and re-insert the restaurant row`, why: `That breaks every existing fact’s key, orphaning past orders, and still keeps no history.` },
          ],
        },
      ],
      scene: { view: 'analytics', note: 'Round 2 — fact_delivery at one row per order, an accumulating snapshot, with four dimensions around it and a local-date partition.' },
    },

    /* ─────────────────────────────────────────────────────────────────── */
    { // 4 — Round 2: metric SQL
      chapter: 'technique', short: 'R2 · SQL',
      title: 'Round 2 — the metric SQL',
      body: [
        `Define before you type. <b>On-time rate</b>: of delivered orders, the share delivered at or before <code>promised_at</code>, by restaurant city and week, in restaurant local time. Cancelled orders are outside the denominator, and you say so. Postgres syntax:` + sql(`SELECT r.city,
  date_trunc('week', f.order_date) AS week,
  AVG(CASE WHEN f.delivered_at &lt;= f.promised_at
      THEN 1.0 ELSE 0 END) AS on_time_rate,
  COUNT(*) AS delivered
FROM fact_delivery f
JOIN dim_restaurant r
  ON r.restaurant_key = f.restaurant_key
WHERE f.status = 'delivered'
GROUP BY 1, 2;`),
        `<b>28-day repeat rate</b>: of customers whose first delivered order fell in a given week, the share who ordered again within 28 days of it. Only cohorts at least 28 days old count; younger ones haven’t had the chance.` + sql(`WITH firsts AS (
  SELECT customer_key, MIN(placed_at) AS first_at
  FROM fact_delivery
  WHERE status = 'delivered'
  GROUP BY 1)
SELECT date_trunc('week', fi.first_at) AS cohort,
  COUNT(DISTINCT fi.customer_key) AS new_custs,
  COUNT(DISTINCT f.customer_key)::numeric
    / COUNT(DISTINCT fi.customer_key) AS repeat_28d
FROM firsts fi
LEFT JOIN fact_delivery f
  ON f.customer_key = fi.customer_key
 AND f.status = 'delivered'
 AND f.placed_at &gt; fi.first_at
 AND f.placed_at &lt; fi.first_at + interval '28 days'
WHERE fi.first_at &lt; now() - interval '28 days'
GROUP BY 1;`),
        `The traps interviewers listen for: <code>COUNT(DISTINCT …)</code> rather than <code>COUNT(*)</code> after any fan-out join; the <code>LEFT JOIN</code> that keeps customers who never came back as zeros; immature cohorts excluded; the day boundary named. Then read a result back in words: “Austin, week of 3 June: 91.4% on time.”`,
      ],
      callout: { kind: 'warn', text: 'A rate without its denominator is not a definition. Say what is in it (delivered orders, mature cohorts) before writing a line of SQL.' },
      aside: [
        { kind: 'interview', text: `Interviewers often stop you after the first query and change one word: “now by courier vehicle”, “now only weekends”. If you stated the definition first, the change is one line; if not, you rewrite.` },
        { kind: 'gotcha', text: `AVG over a CASE is a rate weighted by orders within each group. Averaging the per-city rates to get a national rate weights a small city like a big one; recompute from counts instead.` },
      ],
      metrics: { mkRound: '2 · SQL', mkMin: 40, tables: 14 },
      beats: [
        { say: 'On-time rate: numerator, delivered by the promise; denominator, delivered orders. Cancelled ones are out, said aloud.', show: ['on_time_rate'], para: 0,
          fx: [{ sweep: ['on_time_rate.numerator', 'on_time_rate.denominator'] }, { tag: ['on_time_rate.denominator', 'not cancelled'], tone: 'warn', at: 900 }] },
        { say: 'Sliced by city and week, on the restaurant’s local day.', show: ['on_time_rate', 'sample output'], para: 0,
          fx: [{ sweep: ['on_time_rate.slice', 'on_time_rate.day'] }, { fly: ['on_time_rate.slice', 'sample output.on-time · Austin'], kind: 'flush', label: '91.4%', at: 800 }] },
        { say: 'Repeat rate: new customers by first-order week, and who came back within 28 days.', show: ['repeat_28d'], para: 1,
          fx: [{ sweep: ['repeat_28d.numerator', 'repeat_28d.denominator', 'repeat_28d.cohort'] }] },
        { say: 'Cohorts younger than 28 days are still filling in, so they are left out, not shown as churn.', show: ['repeat_28d', 'sample output'], para: 1,
          fx: [{ pulse: 'repeat_28d.maturity' }, { tag: ['sample output.repeat · wk Jun 3', 'excluded'], tone: 'warn', at: 600 }] },
        { say: 'The checklist interviewers listen for: distinct counts, left joins for zeros, mature cohorts, a named day boundary.', show: ['COUNT(DISTINCT) after any fan-out', 'LEFT JOIN keeps non-repeaters', 'exclude immature cohorts', 'say the day boundary'], para: 2,
          fx: [{ sweep: ['COUNT(DISTINCT) after any fan-out', 'LEFT JOIN keeps non-repeaters', 'exclude immature cohorts', 'say the day boundary'] }] },
      ],
      quiz: [
        {
          q: `To filter on dish, your on-time query joined fact_delivery to the order-line fact and kept COUNT(*). The “delivered” count jumped about 2.6×. Why?`,
          answer: 1,
          options: [
            { text: `The join silently dropped the cancelled orders`, why: `Dropping rows would lower the count. A rise means rows multiplied.` },
            { text: `Each order now appears once per line`, why: `Right. Joining to a finer grain fans each order out per line, about 2.6 lines per order here. Count DISTINCT order_id, or filter with EXISTS instead.` },
            { text: `COUNT(*) skips rows where delivered_at is NULL`, why: `COUNT(*) counts every row, NULLs or not; COUNT(column) is the one that skips NULLs.` },
            { text: `The week boundary quietly moved to UTC`, why: `A boundary shift moves orders between weeks; it doesn’t multiply the total by 2.6.` },
          ],
        },
        {
          q: `A colleague’s version of the repeat-rate query has no filter on first_at. Its chart shows the last three weekly cohorts far below the rest, with no product change. Why?`,
          answer: 2,
          options: [
            { text: `Recent customers are genuinely less loyal`, why: `Possible in principle, but three consecutive weeks off a cliff with no product change points at the query first.` },
            { text: `The LEFT JOIN should be an INNER JOIN`, why: `An inner join drops non-repeaters from the denominator and pushes the rate to 100%. The LEFT JOIN is right.` },
            { text: `Young cohorts haven’t had 28 days to repeat`, why: `Right. An immature cohort is still filling in. Exclude cohorts whose window hasn’t closed, as the WHERE on first_at does.` },
            { text: `COUNT(DISTINCT) undercounts large cohorts`, why: `Distinct counts are exact in Postgres. The shape of the chart points at the window, not the aggregate.` },
          ],
        },
        {
          q: `Ops wants a single national on-time rate. A teammate averages the per-city rates from your query. What is wrong?`,
          answer: 0,
          options: [
            { text: `It weights cities equally; divide total counts`, why: `Right. A rate of rates weights every city the same. Sum on-time and delivered orders nationally, then divide.` },
            { text: `Nothing; the average of the rates is the national rate`, why: `Only if every city delivered the same number of orders. With 18,000 orders in one city and 900 in another, it isn’t.` },
            { text: `Cities should be weighted by population`, why: `The rate is per order, so orders are the weight, not residents.` },
            { text: `Use the median city rate instead`, why: `The median is another statistic about cities. The national rate is about orders.` },
          ],
        },
      ],
      scene: { view: 'metric', note: 'Round 2 — two metric definitions written as specs, then SQL: on-time rate by city and week, 28-day repeat rate by first-order week.' },
    },

    /* ─────────────────────────────────────────────────────────────────── */
    { // 5 — Round 3: NoSQL & scale
      chapter: 'technique', short: 'R3 · scale',
      title: 'Round 3 — live tracking at scale',
      body: [
        `Round 3 moves the hot path off the relational core. The tracking screen polls every 5 seconds for an order’s status and its courier’s position, and every courier on shift sends a ping every 5 seconds: at the dinner peak, thousands of tiny writes a second, each needed for minutes. Number the access patterns first: <b>(1)</b> an order’s live state; <b>(2)</b> a customer’s recent orders, newest first; <b>(3)</b> a restaurant tablet’s open orders; <b>(4)</b> a courier’s latest position.`,
        `In a DynamoDB-style single table, each pattern becomes one key. <code>PK = ORDER#1001</code> holds a <code>META</code> item plus a <code>STATUS#…</code> item per transition (pattern 1, one Query). <code>PK = CUST#42, SK = ORDER#&lt;placed_at&gt;</code> serves pattern 2, newest first. A GSI on <code>REST#7#OPEN</code>, set only while an order is open, is a sparse index for pattern 3. The courier is one item, <code>COURIER#9 / LOC</code>, overwritten on each ping, plus an hourly history bucket that expires after a day (pattern 4).`,
        `Name the hot key before the interviewer does. A restaurant running a city-wide promotion can push its open-orders key past one partition’s limit: shard it as <code>REST#7#OPEN#0</code> to <code>#3</code> and have the tablet read all four. Postgres stays the source of truth; the tracking table is fed from its change stream, so it can always be rebuilt.`,
      ],
      callout: { kind: 'tip', text: 'Number the access patterns, then give each one a key or an index. A pattern with neither is a Scan waiting to happen.' },
      aside: [
        { kind: 'interview', text: `The probe here is “what if this one restaurant gets 40× the orders?”. Name the key that goes hot, the suffix that spreads it, and the cost: the read now fans out to every shard.` },
        { kind: 'practice', text: `Feed the tracking store from the database’s change stream (CDC, or an outbox table) rather than writing both from the service. A crash between two writes leaves them disagreeing, with nothing to replay.` },
      ],
      changes: ['+ tracking table: ORDER#, CUST#, COURIER# partitions', '+ sparse GSI REST#…#OPEN for tablets', '~ hot restaurant key sharded #0–#3', '+ fed by CDC from Postgres'],
      metrics: { mkRound: '3 · scale', mkMin: 48, tables: 15 },
      beats: [
        { say: 'Pattern 1: one Query on ORDER#1001 returns its META item and every status change.', show: ['PK = ORDER#1001', 'pattern 1 · live order'], para: 1,
          fx: [{ sweep: ['PK = ORDER#1001.META', 'PK = ORDER#1001.STATUS#18:02', 'PK = ORDER#1001.STATUS#18:21', 'PK = ORDER#1001.STATUS#18:39'] }, { pulse: 'pattern 1 · live order', at: 1200 }] },
        { say: 'Pattern 2: Ada’s orders share CUST#42 and sort by time, so newest-first is one Query.', show: ['PK = CUST#42', 'pattern 2 · my orders'], para: 1,
          fx: [{ sweep: ['PK = CUST#42.ORDER#2024-06-01T18:02', 'PK = CUST#42.ORDER#2024-05-24T12:40'] }, { pulse: 'pattern 2 · my orders', at: 800 }] },
        { say: 'Pattern 3: only open orders carry the REST#7#OPEN key, so the tablet’s index stays tiny.', show: ['GSI1 · REST#7#OPEN', 'PK = ORDER#1001'], para: 1,
          fx: [{ fly: ['PK = ORDER#1001', 'GSI1 · REST#7#OPEN'], kind: 'write', label: 'while open' }, { tag: ['GSI1 · REST#7#OPEN', 'sparse'], tone: 'info', at: 900 }] },
        { say: 'Pattern 4: courier 9’s position is one item overwritten every 5 seconds, with a TTL on the history.', show: ['COURIER#9', 'pattern 4 · courier position'], para: 1,
          fx: [{ pulse: 'COURIER#9.LOC' }, { tag: ['COURIER#9', 'TTL'], tone: 'info', at: 500 }] },
        { say: 'Under a promotion, REST#7#OPEN goes hot: shard it four ways and read all four.', show: ['hot: REST#7#OPEN → #0–#3', 'GSI1 · REST#7#OPEN'], para: 2,
          fx: [{ pulse: 'hot: REST#7#OPEN → #0–#3', tone: 'bad' }, { tag: ['GSI1 · REST#7#OPEN', 'throttled'], tone: 'bad', at: 400 }] },
      ],
      quiz: [
        {
          q: `Courier 9 pings every 5 seconds. A teammate proposes storing every ping under PK = COURIER#9, forever. What goes wrong first?`,
          answer: 3,
          options: [
            { text: `Reading the latest position becomes inconsistent`, why: `Consistency isn’t the issue; a sorted partition can still return its newest item. Growth is.` },
            { text: `Courier ids have too little cardinality as keys`, why: `Courier ids are numerous and spread well. The problem is one courier’s partition growing forever.` },
            { text: `DynamoDB rejects items written that often`, why: `One write per 5 seconds per courier is small. Partition size and throughput are the limits, not write frequency.` },
            { text: `One partition grows forever and never expires`, why: `Right. Bucket the history by hour with a TTL, and keep the latest position as one overwritten item for the hot read.` },
          ],
        },
        {
          q: `Why give the tablet a sparse GSI on REST#7#OPEN, rather than a GSI on restaurant_id?`,
          answer: 1,
          options: [
            { text: `A GSI can’t use restaurant_id as its key`, why: `Any attribute can be a GSI key. The difference is what the index contains.` },
            { text: `Only open orders are in it, so it stays small`, why: `Right. An item appears in a sparse index only while it has the key attribute; removing it when the order closes keeps the index to the few open orders.` },
            { text: `A sparse index is read with strong consistency`, why: `GSIs are eventually consistent, sparse or not. The benefit is size, not consistency.` },
            { text: `It avoids writing orders to the base table`, why: `The order is still written to the base table; the index is a second, derived copy.` },
          ],
        },
        {
          q: `During a promotion restaurant 7 gets 40× its usual orders, and writes to its open-orders key are throttled. What is the standard fix, and its cost?`,
          answer: 2,
          options: [
            { text: `Raise table capacity; nothing else changes`, why: `Table capacity is spread across partitions. One hot key still hits one partition’s limit.` },
            { text: `Store restaurant 7’s orders under random keys`, why: `Random keys spread writes but lose the one key the tablet queries; finding its orders would need a Scan.` },
            { text: `Shard the key #0–#3; the read queries all four`, why: `Right. A suffix spreads the writes across four partitions, and the tablet’s read becomes a scatter-gather of four Queries.` },
            { text: `Cache the open-orders list inside the app`, why: `A cache helps reads. The throttling is on writes, which still land on one partition.` },
          ],
        },
      ],
      scene: { view: 'nosql', note: 'Round 3 — four access patterns, four keys: ORDER#, CUST#, a sparse REST#…#OPEN index and COURIER# with a TTL; the hot key sharded.' },
    },

    /* ─────────────────────────────────────────────────────────────────── */
    { // 6 — Round 4: curveball
      chapter: 'tradeoff', short: 'R4 · curveball',
      title: 'Round 4 — the curveball: batched deliveries',
      body: [
        `Ten minutes left, and the interviewer changes the world: <em>“Couriers can now carry up to three orders in one trip, and courier pay becomes per trip.”</em> The model said one delivery per order and one courier per delivery. A <span class="term">trip</span> is a new entity: one courier, one route, one to three deliveries. Add <code>trips(trip_id, courier_id, started_at, distance_m)</code> and give <code>deliveries</code> a <code>trip_id</code> foreign key. <code>deliveries.order_id</code> stays unique, because each order is still delivered once.`,
        `The system is live, so say the migration: <b>expand</b> (create <code>trips</code>, add <code>deliveries.trip_id</code> as nullable); <b>backfill</b> one trip per historical delivery, so old data fits the new shape; <b>dual-write</b> while courier apps update; <b>switch</b> pay to read trips; and only in a later release <b>contract</b>, dropping <code>deliveries.courier_id</code> once nothing reads it.`,
        `Then the warehouse. <code>fact_delivery</code> keeps its grain, one row per order, and gains <code>trip_id</code> as a degenerate dimension. Pay and distance get a new <code>fact_trip</code> at one row per trip. Never sum distance from delivery rows: a three-order trip would count its distance three times.`,
      ],
      callout: { kind: 'insight', text: 'A curveball tests whether the model bends: name the new entity and its cardinality, the migration that keeps the app running, and the grain the new measures live at.' },
      aside: [
        { kind: 'interview', text: `The signal is calm structure: new entity → keys and cardinality → migration plan → analytics impact. Candidates who redraw everything, or bolt an order_ids list onto trips, give back the points they earned earlier.` },
        { kind: 'gotcha', text: `Backfilling one trip per old delivery keeps history consistent, but flag those rows (<code>is_backfilled</code>), or a later “orders per trip” trend shows a step change that is really a migration.` },
      ],
      changes: ['+ trips (trip_id, courier_id, started_at, distance_m)', '+ deliveries.trip_id → trips (nullable at first)', '- deliveries.courier_id, in a later release', '+ fact_trip at one row per trip'],
      metrics: { mkRound: '4 · change', mkMin: 55, tables: 17 },
      beats: [
        { say: 'A trip is a new entity: one courier, one route, one to three deliveries.', show: ['trips', 'deliveries'], para: 0,
          fx: [{ grow: 'trips' }, { draw: ['deliveries.trip_id', 'trips.trip_id'], at: 500 }, { tag: ['trips', '1 trip : 1–3 deliveries'], tone: 'info', at: 1000 }] },
        { say: 'Expand first: trip_id arrives as a nullable column, so nothing running today breaks.', show: ['Expand', 'deliveries'], para: 1,
          fx: [{ pulse: 'Expand' }, { tag: ['deliveries.trip_id', 'nullable'], tone: 'info', at: 400 }] },
        { say: 'Backfill one trip per old delivery, dual-write during the rollout, then switch pay to read trips.', show: ['Backfill', 'Dual-write', 'Switch reads'], para: 1,
          fx: [{ sweep: ['Backfill', 'Dual-write', 'Switch reads'] }] },
        { say: 'Contract last, in a later release: deliveries.courier_id goes once nothing reads it.', show: ['Contract', 'deliveries'], para: 1,
          fx: [{ pulse: 'Contract' }, { ghost: 'deliveries.courier_id', at: 400 }] },
        { say: 'In the warehouse, distance lives at trip grain on fact_trip, never summed from delivery rows.', show: ['fact_trip', 'fact_delivery: + trip_id (degenerate)'], para: 2,
          fx: [{ grow: 'fact_trip' }, { tag: ['fact_trip.distance_m', 'trip grain'], tone: 'good', at: 600 }] },
      ],
      quiz: [
        {
          q: `Where should the relationship between a trip and its orders live?`,
          answer: 0,
          options: [
            { text: `trip_id as a foreign key on deliveries`, why: `Right. A trip has one to three deliveries and each delivery belongs to one trip: 1:N, so the key goes on the many side.` },
            { text: `An order_ids array column on trips`, why: `A packed list breaks 1NF: no foreign keys, no index from order to trip, no rule that an order sits on one trip.` },
            { text: `A trip_orders junction table between them`, why: `A junction models many-to-many. A delivery is on exactly one trip, so the extra table only adds a join.` },
            { text: `courier_id on orders, matched by time`, why: `Inferring trips from times is fragile and can’t tell two back-to-back trips apart. Store the trip explicitly.` },
          ],
        },
        {
          q: `Release N adds trips and the code that writes trip_id. The team wants to drop deliveries.courier_id in the same release, to keep things tidy. What do you say?`,
          answer: 3,
          options: [
            { text: `Fine, as long as the backfill ran first`, why: `The backfill fixes data, not code. Old app versions still read courier_id during the rollout.` },
            { text: `Fine, if the drop runs in a transaction`, why: `A transaction makes the DDL atomic; it doesn’t stop old code reading a column that is gone.` },
            { text: `Rename the column instead of dropping it`, why: `A rename breaks the same old readers a drop does: they still ask for courier_id.` },
            { text: `Drop it in a later release, once unread`, why: `Right. Contract last: until every reader and writer has moved to trips, the old column must stay.` },
          ],
        },
        {
          q: `A teammate copied trip distance onto fact_delivery as trip_distance_m. Summed by courier, it shows far more kilometres than the GPS logs. What is wrong?`,
          answer: 1,
          options: [
            { text: `GPS logs drop points, so they undercount`, why: `GPS gaps could explain small differences, not totals far higher on days with many batched trips.` },
            { text: `The distance repeats on each order of a trip`, why: `Right. Distance is a trip-grain measure; stored per delivery, a three-order trip counts it three times. Sum it from fact_trip.` },
            { text: `Distances should be stored as floats`, why: `The storage type doesn’t multiply totals; the grain does.` },
            { text: `dim_courier has duplicate rows for courier 9`, why: `A duplicate dimension row would double every courier metric evenly, not inflate batched days most.` },
          ],
        },
      ],
      scene: { view: 'curveball', note: 'Round 4 — trips arrive: a new entity, a five-step expand/contract migration, and fact_trip at its own grain.' },
    },

    /* ─────────────────────────────────────────────────────────────────── */
    { // 7 — rubric
      chapter: 'recap', short: 'The rubric',
      title: 'The scoring rubric',
      body: [
        `Interviewers write notes per round and score signals, not schemas. <b>Round 1</b>: strong answers bounded the scope, used surrogate keys with natural keys kept <code>UNIQUE</code>, froze the price on the line and made checkout idempotent. Weak ones started drawing before asking, or put a list in a column.`,
        `<b>Round 2</b>: strong answers said the grain as a sentence, chose the fact type from the process, versioned only what history needs, and stated each denominator before the SQL; weak ones mixed grains, averaged rates, or counted rows after a fan-out. <b>Round 3</b>: strong answers numbered access patterns and named the hot key and its cost; weak ones said “NoSQL scales” and stopped. <b>Round 4</b>: strong answers added an entity and a migration without discarding the model; weak ones redrew it.`,
        `Across all rounds, three habits score: <b>think out loud</b> (the interviewer can only grade what they hear), <b>name trade-offs before being asked</b>, and <b>check your own work</b> against the agreed scope and the example data. The Interview Center page turns this rubric into a framework you can reuse on any prompt.`,
      ],
      callout: { kind: 'insight', text: 'The schema is where the answer lands; the score is for how you got there: scope, grain, constraints, denominators, hot keys and a safe migration.' },
      aside: [
        { kind: 'interview', text: `Keep two minutes to close: one sentence per round, plus the one thing you would do next with more time (“reconcile on-time rate against the courier app’s own logs”). A crisp summary is what the interviewer remembers when writing notes.` },
      ],
      metrics: { mkRound: 'Score', mkMin: 60, tables: 17 },
      beats: [
        { say: 'Round 1 scores scope and constraints: UNIQUE where a rule lives, the price frozen, checkout idempotent.', show: ['Round 1 · OLTP'], para: 0,
          fx: [{ pulse: 'scope first · UNIQUE · price frozen', tone: 'good' }, { cross: 'drew tables before asking', at: 600 }] },
        { say: 'Round 2 scores the grain sentence and the denominators; mixed grains and rates of rates lose points.', show: ['Round 2 · analytics + SQL'], para: 1,
          fx: [{ pulse: 'grain sentence · denominators stated', tone: 'good' }, { cross: 'mixed grains · rate of rates', at: 600 }] },
        { say: 'Round 3 scores numbered access patterns and a named hot key.', show: ['Round 3 · NoSQL & scale'], para: 1,
          fx: [{ pulse: 'patterns numbered · hot key named', tone: 'good' }, { cross: '“NoSQL scales” and stop', at: 600 }] },
        { say: 'Round 4 scores a model that bends: a new entity and a safe migration, not a redraw.', show: ['Round 4 · change'], para: 1,
          fx: [{ pulse: 'new entity + expand/contract', tone: 'good' }, { cross: 'redrew the whole model', at: 600 }] },
        { say: 'Across every round: think aloud, name trade-offs first, check your own work.', show: ['strong signal', 'weak signal'], para: 2,
          fx: [{ sweep: ['scope first · UNIQUE · price frozen', 'grain sentence · denominators stated', 'patterns numbered · hot key named', 'new entity + expand/contract'] }] },
      ],
      quiz: [
        {
          q: `Two candidates draw nearly identical schemas. One explains each constraint as it goes on the board; the other draws in silence and then presents the result. Who scores higher, and why?`,
          answer: 2,
          options: [
            { text: `The silent one: the schema is cleaner without chatter`, why: `The schemas are the same. The interviewer can only credit reasoning they hear.` },
            { text: `Both the same, since the schemas are identical`, why: `The rubric scores signals such as trade-offs and constraint choices. A silent answer shows fewer of them.` },
            { text: `The one who explains: every choice comes with a reason`, why: `Right. Thinking aloud turns each constraint into evidence: why UNIQUE here, why the price is frozen, why this grain.` },
            { text: `The silent one, since talking slows the design`, why: `Talking while drawing is the expected mode; the time spent explaining is time spent scoring.` },
          ],
        },
        {
          q: `With five minutes left, you notice your repeat-rate CTE forgot <code>status = 'delivered'</code>, so cancelled orders count as first orders. What should you do?`,
          answer: 0,
          options: [
            { text: `Say so, give the one-line fix, and finish`, why: `Right. Catching your own bug and fixing it in place is a strong signal; hiding it and hoping is a weak one.` },
            { text: `Say nothing; the interviewer may have missed it`, why: `Interviewers often notice. Finding it yourself turns a weakness into evidence that you check your work.` },
            { text: `Restart the whole SQL round from scratch`, why: `The fix is one predicate. Restarting wastes the remaining minutes and implies the rest was wrong too.` },
            { text: `Argue that cancelled orders should count`, why: `Changing the definition to fit the bug is worse than the bug; the agreed definition said delivered orders.` },
          ],
        },
      ],
      scene: { view: 'rubric', note: 'The rubric — per round, the strong signal that scored and the weak one that cost points.' },
    },
  ],
};
