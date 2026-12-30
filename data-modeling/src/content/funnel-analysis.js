/* content/funnel-analysis.js — the "Funnel Analysis" lesson, as DATA.
   Each step is { chapter, short, title, body[], callout, aside[], changes?,
   metrics, beats, scene }, drawn by db/funnel-analysis-scene.js.

   The story: on Monday 2 March 2026 four users move (or don't) through
   view → add_to_cart → checkout → purchase. Counting each event on its own
   gives a broken funnel (4 / 3 / 2 / 3); taking each user's first time at a
   step, after the previous step and inside a 7-day window, gives 4 → 3 → 2 → 1.
   Then the SQL, ordering rules, the accumulating-snapshot table, the product
   rule, and why daily funnels do not add up. */

import { fmt } from '../db/learn-cards.js';

const STEP_NAMES = ['view → cart', 'cart → checkout', 'checkout → purchase'];
const flow = v => {
  const r = [v.c / 100, v.k / 100, v.p / 100];
  const n = [v.n, v.n * r[0], v.n * r[0] * r[1], v.n * r[0] * r[1] * r[2]];
  return { r, n, overall: r[0] * r[1] * r[2] };
};

export const funnelAnalysisLesson = {
  id: 'funnel-analysis',
  title: 'Funnel Analysis',
  group: 'Product Analytics Modeling',
  summary: 'A funnel is an ordered list of steps, a unit and a conversion window applied to an event log. Count each user’s first time at each step after the previous one, inside the window — never each event on its own. Model it as SQL over the event fact or as an accumulating snapshot, and read overall conversion as the product of step conversions.',
  minutes: 13,
  level: 'intermediate',
  metrics: ['funnelSteps', 'convRate', 'grain', 'scanRows'],
  legend: [],
  goals: [
    { text: 'A funnel = ordered steps + unit + conversion window', step: 0 },
    { text: 'Why independent event counts break a funnel', step: 1 },
    { text: 'Per user: first time at each step, after the previous one', step: 2 },
    { text: 'The SQL: chained MIN(ts) and conditional COUNTs', step: 3 },
    { text: 'Strict vs loose ordering and the conversion window', step: 4 },
    { text: 'Event-level fact vs accumulating-snapshot funnel table', step: 5 },
    { text: 'Overall conversion is the product of step conversions', step: 6 },
    { text: 'Why daily funnels don’t add up to a weekly one', step: 7 },
  ],

  check: {
    q: `A checkout funnel reports 4,000 users who viewed, 2,600 who added to cart, 1,900 who checked out and 2,100 who purchased. Which change to the query makes it trustworthy?`,
    answer: 3,
    options: [
      { text: 'Keep counting distinct users per event, but de-duplicate repeated events first', why: 'Duplicate events are not the issue: distinct counts already ignore them. Counting each event independently still lets people who purchased without checking out (reorders, purchases outside the window) inflate the last step.' },
      { text: 'Divide each step by the previous step instead of by the number who viewed', why: 'That changes which rate is shown, not which users are counted. Checkout → purchase would come out at 2,100 ÷ 1,900 = 111%, which is just as impossible.' },
      { text: 'Count purchase events with COUNT(*) instead of distinct users', why: 'COUNT(*) counts events, so a user with two orders counts twice. That makes the last step larger, not more correct, and the unit is no longer users.' },
      { text: 'Count a user at a step only if they reached the previous step earlier, in the window', why: 'Right. A funnel counts each user’s first time at a step after the previous step and inside the conversion window. That makes every step a subset of the one before, so the counts can only narrow.' },
    ],
  },

  steps: [
    { // 0 — SETUP
      chapter: 'setup', short: 'The funnel',
      title: 'Steps, a unit and a window',
      body: [
        `A <span class="term">funnel</span> measures how many units make it through an <b>ordered</b> list of steps. Ours is the checkout funnel: <code>view</code> → <code>add_to_cart</code> → <code>checkout</code> → <code>purchase</code>. The raw material is a plain event log, one row per event: who, what, when. On Monday 2 March four users produced the thirteen rows on the left.`,
        `A funnel definition has three more parts that are easy to leave implicit. The <b>unit</b> — users here (sessions are the other common choice). The <b>anchor</b> — the first <code>view</code> starts the journey. And the <b>conversion window</b> — every later step must happen within 7 days of that first view.`,
        `Notice the awkward rows already: <code>u1</code> searched between viewing and adding to cart; <code>u3</code>’s purchase (from a reorder link) comes <em>before</em> their view; <code>u4</code>’s purchase is nine days after their view. The definition decides what each of those means.`,
      ],
      callout: { kind: 'insight', text: 'A funnel is not a list of events. It is steps in order, a unit, an anchor and a window — four choices that all change the numbers.' },
      aside: [
        { kind: 'interview', text: `Asked to “build a checkout funnel”, strong candidates state the unit (user vs session), the anchor, the window and the ordering rule <em>before</em> writing SQL — and ask how repeat purchases count. Interviewers use the awkward rows (a purchase before a view, a purchase weeks later) to see whether you notice.` },
        { kind: 'practice', text: `Keep the events table thin and typed: <code>user_id</code>, <code>event_name</code>, <code>event_ts</code> (UTC), <code>session_id</code>, plus a JSON or <code>STRUCT</code> of properties. Partition by <code>DATE(event_ts)</code> and cluster by <code>event_name, user_id</code> so funnel queries prune to the four events they need.` },
      ],
      metrics: { funnelSteps: 4, convRate: '?', grain: 'event', scanRows: 13 },
      beats: [
        { say: 'The raw log: one row per event, thirteen rows from four users on 2 March.', show: ['events'], para: 0,
          fx: [{ sweep: ['events.u1 · view', 'events.u2 · view', 'events.u3 · purchase', 'events.u4 · view'] }] },
        { say: 'The funnel: four steps in order, from view to purchase.', show: ['#s-0', '#s-1', '#s-2', '#s-3'], para: 0,
          fx: [{ sweep: ['#s-0', '#s-1', '#s-2', '#s-3'] }] },
        { say: 'Unit: users. Every later step must happen within 7 days of the first view.', show: ['window: 7 days', 'unit: user', '#s-0'], para: 1,
          fx: [{ pulse: 'unit: user' }, { pulse: 'window: 7 days', at: 400 }] },
        { say: 'u1 searched between view and add_to_cart.', show: ['events'], para: 2,
          fx: [{ pulse: 'events.u1 · search', tone: 'warn' }] },
        { say: 'u3 purchased before viewing, and u4 purchased nine days after viewing.', show: ['events', '#s-3'], para: 2,
          fx: [{ pulse: 'events.u3 · purchase', tone: 'bad' }, { pulse: 'events.u4 · purchase', tone: 'bad', at: 500 }, { tag: ['#s-3', 'which purchases count?'], tone: 'warn', at: 900 }] },
      ],
      scene: { view: 'events', note: 'The 2 March event log (13 rows) and the funnel: view → add_to_cart → checkout → purchase, 7-day window.' },
    },

    { // 1 — PROBLEM
      chapter: 'problem', short: 'Naive counts',
      title: 'Counting each step on its own',
      body: [
        `The first query everyone writes counts distinct users per event: <code>SELECT event, COUNT(DISTINCT user_id) FROM events GROUP BY event</code>. It returns view 4, add_to_cart 3, checkout 2, purchase <b>3</b> — more purchasers than people who checked out.`,
        `The extra purchasers are <code>u3</code>, who bought before viewing (so never went through this funnel at all), and <code>u4</code>, who bought nine days after viewing (outside the window). Independent counts ignore both <b>order</b> and <b>time</b>, so the steps are not subsets of each other and the “funnel” can widen.`,
      ],
      callout: { kind: 'warn', text: 'If a later step can be bigger than an earlier one, you are counting events, not journeys. Each step must be a subset of the one before.' },
      aside: [
        { kind: 'gotcha', text: `The same bug hides in dashboards that put four separate “unique users” tiles side by side and label them a funnel. It looks plausible whenever the steps happen to narrow, which is most days — so it survives until a promotion or a reorder link makes it invert.` },
      ],
      metrics: { funnelSteps: 4, convRate: '75 (3 ÷ 4?)', grain: 'event', scanRows: 13 },
      beats: [
        { say: 'Count distinct users per event, each on its own.', show: ['COUNT(DISTINCT user_id) per event'], para: 0,
          fx: [{ pulse: 'COUNT(DISTINCT user_id) per event' }] },
        { say: 'View 4, add_to_cart 3, checkout 2…', show: ['#f-0', '#f-1', '#f-2', '#fl-0', '#fl-1', '#fl-2'], para: 0,
          fx: [{ sweep: ['#f-0', '#f-1', '#f-2'] }] },
        { say: '…and purchase 3. More purchasers than checkouts: the funnel widens.', show: ['#f-2', '#f-3', '#fl-3'], para: 0,
          fx: [{ pulse: '#f-3', tone: 'bad' }, { tag: ['#f-3', '3 > 2 ?!'], tone: 'bad', at: 500 }] },
        { say: 'One extra purchaser is u3, who bought before ever viewing.', show: ['#f-3', 'u3 bought before viewing'], para: 1,
          fx: [{ fly: ['u3 bought before viewing', '#f-3'], kind: 'bad', label: 'u3' }] },
        { say: 'The other is u4, who bought nine days later, outside the window.', show: ['#f-3', 'u4 bought 9 days later'], para: 1,
          fx: [{ fly: ['u4 bought 9 days later', '#f-3'], kind: 'bad', label: 'u4' }, { cross: '#f-3', at: 900 }] },
      ],
      scene: { view: 'naive', note: 'Independent distinct counts: view 4, add_to_cart 3, checkout 2, purchase 3 — the funnel widens.' },
    },

    { // 2 — SOLUTION
      chapter: 'solution', short: 'Ordered',
      title: 'First time at each step, after the previous one',
      body: [
        `Turn the log into one row per user with a timestamp per step: <code>viewed_at</code> is the user’s first view; <code>carted_at</code> is their first add-to-cart <em>after</em> <code>viewed_at</code>; <code>checkout_at</code> is their first checkout after <code>carted_at</code>; <code>purchased_at</code> their first purchase after <code>checkout_at</code> — and every one within 7 days of <code>viewed_at</code>.`,
        `Now the awkward rows resolve themselves. <code>u3</code>’s 09:00 purchase is before their view and never had a cart or checkout, so <code>purchased_at</code> is NULL. <code>u4</code>’s purchase on 11 March is past the window, so NULL too. Counting non-NULL timestamps per column gives <b>4 → 3 → 2 → 1</b>: each step a subset of the one before.`,
        `Overall conversion is <b>1 of 4 = 25%</b>. Drop-off is visible per step: one user lost at each transition.`,
      ],
      callout: { kind: 'tip', text: 'One row per unit, one timestamp per step, each step constrained to come after the previous one and inside the window. Then count non-NULLs.' },
      aside: [
        { kind: 'interview', text: `The phrase interviewers listen for is “first occurrence of each step <b>after</b> the previous step’s timestamp”. Taking <code>MIN(ts)</code> of each event independently and then checking order is a classic near-miss: a user who added to cart before viewing (on another device) and again after would be wrongly dropped.` },
      ],
      changes: ['+ one row per user: viewed_at · carted_at · checkout_at · purchased_at', '~ purchase count: 3 → 1'],
      metrics: { funnelSteps: 4, convRate: 25, grain: 'user', scanRows: 13 },
      beats: [
        { say: 'One row per user. viewed_at is each user’s first view.', show: ['#h-0', '#g-u1-0', '#g-u2-0', '#g-u3-0', '#g-u4-0'], para: 0,
          fx: [{ sweep: ['#g-u1-0', '#g-u2-0', '#g-u3-0', '#g-u4-0'] }] },
        { say: 'u1 moves through every step in order, each after the previous one.', show: ['#u-u1', '#g-u1-0', '#g-u1-1', '#g-u1-2', '#g-u1-3'], para: 0,
          fx: [{ fly: ['#g-u1-0', '#g-u1-1'], kind: 'read', stay: false }, { fly: ['#g-u1-1', '#g-u1-2'], kind: 'read', stay: false, at: 400 }, { fly: ['#g-u1-2', '#g-u1-3'], kind: 'read', stay: false, at: 800 }] },
        { say: 'u3’s purchase came before their view, with no cart or checkout: purchased_at stays NULL.', show: ['#u-u3', '#g-u3-0', '#g-u3-3'], para: 1,
          fx: [{ cross: '#g-u3-3' }] },
        { say: 'u4’s purchase on 11 March is past the 7-day window: NULL as well.', show: ['#u-u4', '#g-u4-0', '#g-u4-3'], para: 1,
          fx: [{ cross: '#g-u4-3' }] },
        { say: 'Count non-NULL timestamps per column: 4, 3, 2, 1. Each step is a subset of the one before.', show: ['#n-0', '#n-1', '#n-2', '#n-3'], para: 1,
          fx: [{ sweep: ['#n-0', '#n-1', '#n-2', '#n-3'] }, { tag: ['#n-3', '25%'], tone: 'good', at: 1200 }] },
      ],
      scene: { view: 'ordered', note: 'Per user: first time at each step after the previous step, within 7 days. Counts 4 → 3 → 2 → 1.' },
    },

    { // 3 — TECHNIQUE / SQL
      chapter: 'technique', short: 'The SQL',
      title: 'Chained MIN(ts), then conditional counts',
      body: [
        `In SQL each step is a <code>LEFT JOIN</code> back to the events: same user, the step’s event, a timestamp after the previous step and before the window closes, then <code>MIN(ts)</code>. <code>LEFT</code> matters — a user who never adds to cart must survive the join with a NULL <code>carted_at</code>, or they vanish from the view count too.`,
        `The result is one row per user. The funnel is then a single pass of conditional aggregation — <code>COUNT(viewed_at)</code>, <code>COUNT(carted_at)</code>, … (<code>COUNT</code> of a column skips NULLs) — giving 4, 3, 2, 1. Group by a user attribute (platform, country, experiment variant) and you get a funnel per segment for free.`,
        `For <b>strict</b> sequences (no other events in between), row-pattern matching is a cleaner tool where it exists: Snowflake, Oracle and Trino support <code>MATCH_RECOGNIZE</code>, which matches a pattern such as <code>PATTERN (v c k p)</code> over each user’s ordered events.`,
      ],
      callout: { kind: 'tip', text: 'LEFT JOIN each step to the previous step’s timestamp, take MIN(ts), then COUNT each column — COUNT skips NULLs.' },
      aside: [
        { kind: 'practice', text: `BigQuery, one step: <code>SELECT v.user_id, v.viewed_at, MIN(e.ts) AS carted_at FROM first_view v LEFT JOIN events e ON e.user_id = v.user_id AND e.event = 'add_to_cart' AND e.ts &gt; v.viewed_at AND e.ts &lt;= TIMESTAMP_ADD(v.viewed_at, INTERVAL 7 DAY) GROUP BY 1, 2</code>. Repeat for checkout (after <code>carted_at</code>) and purchase (after <code>checkout_at</code>), carrying <code>viewed_at</code> for the window.` },
        { kind: 'gotcha', text: `Anchoring on the <em>first</em> view means a user whose first visit didn’t convert but whose visit two weeks later did counts as a non-converter. If that matters, anchor per session or per view (one funnel attempt per anchor) — and say which you chose. Also decide whether equal timestamps count as “after” (<code>&gt;</code> vs <code>&gt;=</code>); client clocks often tie.` },
      ],
      metrics: { funnelSteps: 4, convRate: 25, grain: 'user', scanRows: '4 joins' },
      beats: [
        { say: 'first_view: each user’s earliest view event.', show: ['first_view'], para: 0,
          fx: [{ pulse: 'first_view.MIN(ts)' }] },
        { say: 'first_cart joins back to events: same user, add_to_cart, after viewed_at, within 7 days.', show: ['first_view', 'first_cart', 'each step: LEFT JOIN'], para: 0,
          fx: [{ fly: ['first_view', 'first_cart'], kind: 'read', label: 'viewed_at' }, { pulse: 'first_cart.ts > viewed_at', at: 700 }, { pulse: 'first_cart.ts ≤ view + 7d', at: 1000 }] },
        { say: 'Checkout must follow carted_at; purchase must follow checkout_at.', show: ['first_cart', 'first_checkout', 'first_purchase'], para: 0,
          fx: [{ fly: ['first_cart', 'first_checkout'], kind: 'read', label: 'carted_at' }, { fly: ['first_checkout', 'first_purchase'], kind: 'read', label: 'checkout_at', at: 600 }] },
        { say: 'One row per user, so the funnel is a single pass of COUNTs, which skip NULLs.', show: ['COUNT(viewed_at) = 4', 'COUNT(carted_at) = 3', 'COUNT(checkout_at) = 2', 'COUNT(purchased_at) = 1', 'one row per user'], para: 1,
          fx: [{ sweep: ['COUNT(viewed_at) = 4', 'COUNT(carted_at) = 3', 'COUNT(checkout_at) = 2', 'COUNT(purchased_at) = 1'] }, { pulse: 'one row per user', at: 1200 }] },
        { say: 'LEFT, not INNER: a user who never adds to cart must stay, with a NULL carted_at.', show: ['first_cart', 'each step: LEFT JOIN'], para: 0,
          fx: [{ tag: ['first_cart', 'NULL kept'], tone: 'info' }] },
      ],
      scene: { view: 'sql', note: 'Each step: LEFT JOIN events after the previous step’s timestamp, MIN(ts). Then COUNT each column: 4 · 3 · 2 · 1.' },
    },

    { // 4 — TECHNIQUE / ordering + window
      chapter: 'technique', short: 'Order rules',
      title: 'Strict vs loose ordering, and the window',
      body: [
        `“In order” has more than one meaning. <b>Loose</b> ordering (the usual default) requires each step to happen after the previous one, with any other events allowed in between: <code>u1</code>’s search between view and add-to-cart doesn’t matter, and <code>u1</code> reaches purchase. <b>Strict</b> ordering requires the steps to be consecutive events: the search breaks the chain and <code>u1</code> stops at view.`,
        `A third mode, <b>any order</b>, counts a user at step <em>k</em> if they did the first <em>k</em> steps in any order — useful for onboarding checklists, wrong for checkout. Strict is rarely what product questions mean; it is mostly used for tight UI flows (“did they click Next immediately?”).`,
        `The <b>window</b> is the other dial. <code>u4</code> viewed, carted and checked out on 2 March but purchased on 11 March: with a 7-day window they reach checkout (3 steps); with 14 days they convert. Longer windows raise conversion and delay the answer, because recent users haven’t had the full window yet — the same maturity problem as retention cohorts.`,
      ],
      callout: { kind: 'insight', text: 'Ordering mode and window are part of the funnel’s definition. Report them with the number, and don’t compare funnels built with different ones.' },
      aside: [
        { kind: 'practice', text: `With <code>MATCH_RECOGNIZE</code> (Snowflake, Oracle, Trino) the difference is one pattern: strict <code>PATTERN (v c k p)</code> versus loose <code>PATTERN (v x* c x* k x* p)</code>, where <code>x</code> is defined as any other event. Partition by <code>user_id</code>, order by <code>ts</code>.` },
        { kind: 'gotcha', text: `Exclude users whose window hasn’t closed yet when you report a final conversion rate — someone who viewed yesterday still has six days to purchase. Either report only anchors older than the window, or label the recent numbers as provisional.` },
      ],
      metrics: { funnelSteps: 4, convRate: '25 (7d) · 50 (14d)', grain: 'user', scanRows: 13 },
      beats: [
        { say: 'u1: view, then a search, then add_to_cart, checkout and purchase.', show: ['#a-user', '#a-view', '#a-search', '#a-cart', '#a-checkout', '#a-purchase'], para: 0,
          fx: [{ sweep: ['#a-view', '#a-search', '#a-cart', '#a-checkout', '#a-purchase'] }] },
        { say: 'Loose ordering lets other events sit between steps: u1 reaches purchase.', show: ['#a-view', '#a-cart', '#a-checkout', '#a-purchase', 'loose: reaches purchase'], para: 0,
          fx: [{ fly: ['#a-view', '#a-cart'], kind: 'read', stay: false, side: 'up' }, { fly: ['#a-cart', '#a-purchase'], kind: 'read', stay: false, side: 'up', at: 500 }, { pulse: 'loose: reaches purchase', tone: 'good', at: 1000 }] },
        { say: 'Strict ordering needs consecutive steps: the search breaks the chain, so u1 stops at view.', show: ['#a-view', '#a-search', 'strict: stops at view'], para: 0,
          fx: [{ cross: '#a-search' }, { pulse: 'strict: stops at view', tone: 'bad', at: 500 }] },
        { say: 'u4 views, carts and checks out on 2 March. The 7-day window closes on 9 March.', show: ['#b-user', '#b-view', '#b-cart', '#b-checkout', '#window', '#window-label'], para: 2,
          fx: [{ sweep: ['#b-view', '#b-cart', '#b-checkout'] }, { pulse: '#window', at: 900 }] },
        { say: 'The purchase on 11 March is outside: 3 steps with a 7-day window, 4 steps with 14 days.', show: ['#b-purchase', '#window', '7-day window: 3 steps', '14-day window: 4 steps'], para: 2,
          fx: [{ tag: ['#b-purchase', 'outside'], tone: 'bad' }, { pulse: '7-day window: 3 steps', at: 500 }, { pulse: '14-day window: 4 steps', tone: 'good', at: 900 }] },
      ],
      scene: { view: 'ordering', note: 'u1’s search breaks strict ordering but not loose; u4’s purchase falls outside a 7-day window but inside 14 days.' },
    },

    { // 5 — TRADE-OFF / snapshot
      chapter: 'tradeoff', short: 'Snapshot',
      title: 'Query the events, or keep a funnel table?',
      body: [
        `The per-user grid from step 2 is exactly Kimball’s <span class="term">accumulating snapshot</span>: one row per process instance (here, per user’s checkout journey), one timestamp column per milestone, filled in as the instance advances. A daily job <code>MERGE</code>s new events in — when <code>u2</code> checks out tomorrow, their <code>checkout_at</code> changes from NULL to a time; their row is updated, not appended.`,
        `The snapshot is fast and simple to query: one narrow row per user, no event scan, conversion is <code>COUNT(purchased_at) / COUNT(viewed_at)</code>, and time-between-steps is a subtraction. The price is that the definition is <b>frozen</b> into the build — the steps, the window, the ordering rule. A new step or a 14-day window means a new column or a rebuild from the events.`,
        `The event-level fact keeps every option open — any steps, any order, any window, any segment — at the cost of scanning events for each question. The common answer is both: the event fact as the source of truth, and snapshot tables for the few funnels the business watches every day.`,
      ],
      callout: { kind: 'insight', text: 'Event fact = flexible, scan-heavy. Accumulating snapshot = fast, definition baked in. Keep the events; materialise the funnels that matter.' },
      aside: [
        { kind: 'practice', text: `Make the snapshot’s grain explicit — per user, per session, or per order attempt — and store the anchor (<code>viewed_at</code>) and <code>window_end</code> on the row. Rows whose window has closed are final and can be frozen; only open rows need re-checking on each <code>MERGE</code>.` },
        { kind: 'interview', text: `Designing an order-fulfilment or loan-application pipeline? It’s the same pattern: an accumulating snapshot with <code>placed_at, paid_at, shipped_at, delivered_at</code> and lag columns between them. Recognising “milestones of one process” and naming the accumulating snapshot is a strong modelling signal.` },
      ],
      changes: ['+ fct_checkout_funnel: one row per user, a timestamp per step', '~ rows updated in place as users advance'],
      metrics: { funnelSteps: 4, convRate: 25, grain: 'user journey', scanRows: '4 rows' },
      beats: [
        { say: 'The event fact: one row per event. Any funnel can be derived from it.', show: ['fct_events', 'any funnel, any rule'], para: 2,
          fx: [{ pulse: 'fct_events' }, { pulse: 'any funnel, any rule', tone: 'good', at: 400 }] },
        { say: 'The accumulating snapshot: one row per user, one timestamp column per step.', show: ['#snap-title', '#h-0', '#h-1', '#h-2', '#h-3'], para: 0,
          fx: [{ sweep: ['#h-0', '#h-1', '#h-2', '#h-3'] }] },
        { say: 'Tomorrow u2 checks out: the MERGE fills checkout_at on their existing row.', show: ['fct_events', '#g-u2-2', 'rows updated as users advance'], para: 0,
          fx: [{ fly: ['fct_events', '#g-u2-2'], kind: 'write', label: 'checkout' }, { relabel: ['#g-u2-2', 'Tue 09:15'], at: 900 }, { tint: ['#g-u2-2', 'amber'], at: 900 }] },
        { say: 'Querying the snapshot is cheap: four rows, COUNT each column.', show: ['#g-u1-0', '#g-u2-0', '#g-u3-0', '#g-u4-0'], para: 1,
          fx: [{ sweep: ['#g-u1-0', '#g-u2-0', '#g-u3-0', '#g-u4-0'] }] },
        { say: 'But the window and ordering rule are baked in. A 14-day funnel means a rebuild from events.', show: ['window + ordering frozen', 'fct_events'], para: 1,
          fx: [{ pulse: 'window + ordering frozen', tone: 'warn' }, { tag: ['fct_events', 'source of truth'], tone: 'good', at: 500 }] },
      ],
      scene: { view: 'snapshot', note: 'fct_events (flexible) beside fct_checkout_funnel, an accumulating snapshot with one row per user and a timestamp per step.' },
    },

    { // 6 — NUMBERS
      chapter: 'numbers', short: 'In numbers',
      title: 'Overall = the product of the steps',
      body: [
        `Step conversion is each step over the one before: 3 ÷ 4 = 75%, 2 ÷ 3 = 66.7%, 1 ÷ 2 = 50%. Overall conversion is the last step over the first: 1 ÷ 4 = 25%. And 0.75 × 0.667 × 0.5 = 0.25 — the step rates <b>telescope</b>, because each numerator is the next step’s denominator.`,
        `That product has a useful consequence: a <b>10% relative</b> lift at <em>any</em> step lifts overall conversion by 10%. But steps differ in how much room they have — moving a 30% step to 33% is usually easier than moving a 90% step to 99% — so the largest drop-off is usually the best place to look. Try it with typical e-commerce numbers below.`,
      ],
      callout: { kind: 'tip', text: 'Step rates multiply to the overall rate. Report both: step rates find the leak, the overall rate measures the business.' },
      calc: {
        title: 'Step conversions → overall conversion',
        inputs: [
          { id: 'n', label: 'Users who viewed', min: 1000, max: 1000000, value: 10000, log: true, fmt: v => fmt.int(v) },
          { id: 'c', label: 'view → add_to_cart', min: 1, max: 100, step: 1, value: 30, fmt: v => `${v}%` },
          { id: 'k', label: 'add_to_cart → checkout', min: 1, max: 100, step: 1, value: 50, fmt: v => `${v}%` },
          { id: 'p', label: 'checkout → purchase', min: 1, max: 100, step: 1, value: 70, fmt: v => `${v}%` },
        ],
        outputs: [
          { label: 'Overall conversion', value: v => flow(v).overall, fmt: n => fmt.pct(n, 2), tone: v => (flow(v).overall >= 0.1 ? 'good' : flow(v).overall >= 0.03 ? 'warn' : 'bad') },
          { label: 'Purchasers', value: v => flow(v).n[3], fmt: fmt.int },
          { label: 'Weakest step', value: v => { const r = flow(v).r; return STEP_NAMES[r.indexOf(Math.min(...r))]; }, hint: 'lowest step conversion' },
          { label: '+10% relative at any one step', value: v => flow(v).n[3] * 1.1, fmt: fmt.int, hint: 'purchasers — same whichever step' },
        ],
        bars: {
          title: 'Users remaining at each step',
          fmt: fmt.int,
          items: v => { const f = flow(v); return [
            { label: 'view', value: f.n[0] },
            { label: 'add_to_cart', value: f.n[1] },
            { label: 'checkout', value: f.n[2] },
            { label: 'purchase', value: f.n[3], tone: 'good' },
          ]; },
        },
        note: v => {
          const f = flow(v);
          return `${fmt.pct(f.r[0], 0)} × ${fmt.pct(f.r[1], 0)} × ${fmt.pct(f.r[2], 0)} = <b>${fmt.pct(f.overall, 2)}</b> overall, so ${fmt.int(f.n[0])} viewers become <b>${fmt.int(f.n[3])}</b> purchasers. Each step’s numerator is the next step’s denominator, which is why the rates multiply.`;
        },
      },
      aside: [
        { kind: 'interview', text: `A common question: “Conversion fell from 4% to 3% — where do you look?” Decompose it into step rates (which step moved?), then into segments (did the traffic mix change — more mobile, a new campaign — while each segment’s rates stayed flat?). A mix shift can lower the overall rate with no step getting worse.` },
      ],
      metrics: { funnelSteps: 4, convRate: 25, grain: 'user', scanRows: '—' },
      beats: [
        { say: 'Four users view. Three add to cart: 75% of the step before.', show: ['#f-0', '#f-1', '#fn-1', '#fl-0', '#fl-1'], para: 0,
          fx: [{ fly: ['#f-0', '#f-1'], kind: 'read', label: '3 of 4', side: 'right' }, { pulse: '#fn-1', at: 800 }] },
        { say: 'Two of those three check out: 66.7%.', show: ['#f-1', '#f-2', '#fn-2', '#fl-2'], para: 0,
          fx: [{ fly: ['#f-1', '#f-2'], kind: 'read', label: '2 of 3', side: 'right' }, { pulse: '#fn-2', at: 800 }] },
        { say: 'One of those two purchases: 50%.', show: ['#f-2', '#f-3', '#fn-3', '#fl-3'], para: 0,
          fx: [{ fly: ['#f-2', '#f-3'], kind: 'read', label: '1 of 2', side: 'right' }, { pulse: '#fn-3', at: 800 }] },
        { say: '0.75 × 0.667 × 0.5 = 0.25: the step rates telescope to 1 of 4.', show: ['0.75 × 0.667', 'overall conversion', '#f-0', '#f-3'], para: 0,
          fx: [{ pulse: '0.75 × 0.667' }, { pulse: 'overall conversion', tone: 'good', at: 600 }] },
      ],
      scene: { view: 'numbers', note: '4 → 3 → 2 → 1: step conversions 75% × 66.7% × 50% multiply to 25% overall.' },
    },

    { // 7 — MYTH
      chapter: 'myth', short: 'Misconception',
      title: '“The weekly funnel is the sum of the daily ones”',
      myth: {
        wrong: 'Compute the funnel per day, store it, and add the days up to get the week’s funnel.',
        right: 'A funnel follows each unit through its own conversion window. Daily slicing cuts journeys at midnight and counts a user once per day they appear, so daily funnels cannot be summed into a weekly one.',
        why: 'Conversions that cross midnight vanish (the purchase day has no view), and a user active on three days is three “users” in the sum. Store per-user (or per-anchor) rows and aggregate those for any period.',
      },
      body: [
        `A new user, <code>u5</code>, views at 23:50 on Monday 2 March, adds to cart at 23:55, checks out at 00:05 and purchases at 00:10 on Tuesday. Monday’s funnel sees a view and a cart but no purchase. Tuesday’s ordered funnel sees a checkout and a purchase with no view before them, so it counts nothing. Summed: <b>0 conversions</b>. Per user, with a 7-day window: <b>1 view → 1 purchase</b>.`,
        `The distinct-user counts break as well: a user who views on Monday, Wednesday and Friday is one viewer in the weekly funnel but three in the sum of daily ones. Pre-aggregate at the grain of the journey — one row per user or per anchor, as in the snapshot — and roll those up to any period, attributing each journey to its anchor date.`,
      ],
      callout: { kind: 'warn', text: 'Distinct counts and journeys don’t add across days. Aggregate per-journey rows, attributed to the anchor date, for any period.' },
      aside: [
        { kind: 'gotcha', text: `The same goes for session-level funnels whose sessions cross midnight, and for timezones: a “day” in UTC splits an evening in California. Attribute the whole journey to the anchor’s date in one declared timezone.` },
      ],
      metrics: { funnelSteps: 4, convRate: '0 vs 100', grain: 'user × day ✗', scanRows: '—' },
      beats: [
        { say: 'u5 views at 23:50 and adds to cart at 23:55 on Monday.', show: ['#day-mon', '#lab-mon', '#m-view', '#m-cart', '#m-user'], para: 0,
          fx: [{ sweep: ['#m-view', '#m-cart'] }] },
        { say: 'Checkout and purchase happen just after midnight, on Tuesday.', show: ['#day-tue', '#lab-tue', '#m-checkout', '#m-purchase', '#midnight'], para: 0,
          fx: [{ pulse: '#midnight', tone: 'bad' }, { sweep: ['#m-checkout', '#m-purchase'], at: 400 }] },
        { say: 'Monday’s funnel: a view and a cart, no purchase. Tuesday’s: no view, so nothing counts.', show: ['Monday funnel', 'Tuesday funnel', '#day-mon', '#day-tue'], para: 0,
          fx: [{ pulse: 'Monday funnel', tone: 'bad' }, { pulse: 'Tuesday funnel', tone: 'bad', at: 500 }] },
        { say: 'Add the days up: zero conversions.', show: ['sum of daily funnels'], para: 0,
          fx: [{ cross: 'sum of daily funnels' }] },
        { say: 'Per user, inside a 7-day window from the view: one journey, one purchase.', show: ['per user, 7-day window', '#m-view', '#m-purchase'], para: 1,
          fx: [{ fly: ['#m-view', '#m-purchase'], kind: 'flush', label: 'u5', side: 'up' }, { pulse: 'per user, 7-day window', tone: 'good', at: 900 }] },
      ],
      scene: { view: 'myth', note: 'u5’s journey crosses midnight: daily funnels count no conversion, the per-user funnel counts one.' },
    },

    { // 8 — RECAP
      chapter: 'recap', short: 'Summary',
      title: 'In order, in the window, per unit',
      body: [
        `A funnel is ordered steps, a unit, an anchor and a window. Compute it per unit as the <b>first time at each step after the previous one</b>, inside the window — never as independent event counts, which let a later step outgrow an earlier one (our 4 / 3 / 2 / <b>3</b>). Done right, 4 → 3 → 2 → 1.`,
        `In SQL that is a chain of <code>LEFT JOIN … MIN(ts)</code> steps and one pass of <code>COUNT</code>s; for strict sequences, <code>MATCH_RECOGNIZE</code> where available. Keep the event fact for flexibility and materialise the funnels you watch daily as accumulating snapshots. Step rates multiply to the overall rate. Next: experiments, where the same event data is split by variant.`,
      ],
      callout: { kind: 'insight', text: 'Ordered, windowed, per unit: each step a subset of the last. Step rates find the leak; their product is the conversion.' },
      aside: [
        { kind: 'tryit', text: `On any event table, compute the checkout funnel three ways: independent distinct counts, loose ordering with a 7-day window, and strict ordering. Then rerun the loose version with a 1-day and a 30-day window and see how much of “conversion” is really the window.` },
      ],
      metrics: { funnelSteps: 4, convRate: 25, grain: 'user', scanRows: '—' },
      beats: [
        { say: 'Steps in order, each user’s first time at each, after the previous step.', show: ['#f-0', '#f-1', '#f-2', '#f-3'], para: 0,
          fx: [{ sweep: ['#f-0', '#f-1', '#f-2', '#f-3'] }] },
        { say: 'Inside the window, per unit: each step a subset of the one before.', show: ['#fn-3', '#f-3'], para: 0,
          fx: [{ pulse: '#fn-3' }] },
        { say: 'The step rates multiply to the overall rate: 25%.', show: ['ordered · windowed', '#fn-1', '#fn-2', '#fn-3'], para: 1,
          fx: [{ sweep: ['#fn-1', '#fn-2', '#fn-3'] }, { pulse: 'ordered · windowed', tone: 'good', at: 900 }] },
      ],
      scene: { view: 'recap', note: 'The checkout funnel: ordered, windowed, per user — 4 → 3 → 2 → 1, 25% overall.' },
    },
  ],
};
