/* content/case-ecommerce-orders.js — "Case: E-commerce Orders", an interview
   case study, as DATA. Each step is { chapter, short, title, body[], callout,
   aside[], changes?, metrics, beats, scene }, drawn by
   db/case-ecommerce-orders-scene.js.

   The story (amounts before tax and shipping; all dates 2026, UTC):
     O1001 Ada  3 Mar USD  L1 TEE-RED-M 2 × $20.00 · L2 BTL-1L 1 × $15.00 = $55.00
                           ships as S1 (L1) and S2 (L2); paid by P1 $55.00
     O1002 Ben  3 Mar USD  L3 HOOD-M 1 × $45.00 · L4 BTL-1L 1 × $15.00 = $60.00
                           ships as S3; the hoodie comes back → R1 refund $45.00 on 6 Mar
     O1003 Ada  4 Mar USD  L5 TEE-BLU-L 1 × $18.00 (flash price; the list price is $20.00 again)
     O1004 Cleo 4 Mar EUR  L6 BTL-1L 2 × €14.00 = €28.00, fx_to_usd 1.08 → $30.24
   GMV: 3 Mar $115.00 (net $70.00) · 4 Mar $48.24 · week $163.24.
   Joined through shipments, 3 Mar reads $170.00 (O1001 counted twice).
   Repeat rate 1–7 Mar: Ada 2 orders, Ben 1, Cleo 1 → 1 of 3 = 33.3%;
   counting lines instead gives Ben 2 → 66.7%.
   Flash sale: 10,000 units, 3,000 checkouts/s, 5 ms row lock → 200/s on one
   row (50 s to sell out); 20 buckets → 4,000/s. Marketplace: O1001 tees sold by
   NorthPeak at a 15% take rate → our revenue $15.00 + $6.00 = $21.00. */

import { fmt } from '../db/learn-cards.js';

/* hot-row throughput: each decrement holds the row lock for `hold` ms */
const flash = v => {
  const cap = v.buckets * 1000 / v.hold;
  const sold = Math.min(v.demand, cap);
  return { cap, sold, secs: v.stock / sold, queued: Math.max(0, v.demand - cap) };
};

export const caseEcommerceOrdersLesson = {
  id: 'case-ecommerce-orders',
  title: 'Case: E-commerce Orders',
  group: 'Interview Case Studies',
  summary: 'The classic round: design the data model for an online store, then write SQL for GMV, net revenue and repeat-purchase rate. Clarify what revenue means, capture the price on the order line, keep refunds as their own facts at their own grain, avoid the shipments double count, convert currencies once — then absorb a flash-sale hot SKU and a move to third-party sellers.',
  minutes: 18,
  level: 'advanced',
  metrics: ['ecOrders', 'ecGmv', 'grain', 'anomalies'],
  legend: [],
  goals: [
    { text: 'Clarify scale, sellers, currencies and the GMV definition', step: 0 },
    { text: 'Entities and cardinality: orders, lines, payments, shipments, refunds', step: 1 },
    { text: 'OLTP tables: copy the price onto the line, model status as a state machine', step: 2 },
    { text: 'An order-line transaction fact with a separate refunds fact', step: 3 },
    { text: 'SQL for daily GMV and net revenue, without the shipments double count', step: 4 },
    { text: 'SQL for repeat-purchase rate: orders, not lines', step: 5 },
    { text: 'Flash sale: split a hot inventory row', step: 6 },
    { text: 'Marketplace: seller orders, GMV vs our revenue', step: 7 },
  ],

  check: {
    q: `Finance says GMV for 3 March was <b>$115.00</b>. Your dashboard shows <b>$170.00</b>. The query joins <code>fct_order_lines</code> to <code>shipments</code> on <code>order_id</code> to keep only shipped orders. What went wrong?`,
    answer: 1,
    options: [
      { text: 'The exchange rate was applied twice to the 3 March orders', why: 'Both 3 March orders are in USD, so conversion cannot change them. The extra $55.00 matches one whole order, not a rate.' },
      { text: 'O1001 shipped in two boxes, so the join repeats its lines', why: 'Right. Shipments are a different grain from order lines. Joining them repeats every line of O1001 once per shipment, adding exactly its $55.00. Use EXISTS, or sum each side at its own grain first.' },
      { text: 'Refund R1 was added to GMV instead of being subtracted', why: 'GMV is measured before refunds, and adding R1 would give $160.00, not $170.00. The excess is exactly O1001’s $55.00.' },
      { text: 'Late-arriving lines were loaded twice and need a MERGE', why: 'Duplicate loads are a real risk, but here the excess equals one order that has two shipments. The join creates the duplicates, not the load.' },
    ],
  },

  steps: [
    { // 0 — SETUP / prompt & clarify
      chapter: 'setup', short: 'Clarify',
      title: 'The prompt, and the questions to ask first',
      body: [
        `The interviewer says: <em>“Design the data model for an online store like Amazon or Shopify. Then write SQL for daily GMV and net revenue.”</em> Don’t draw yet. Spend the first few minutes on questions whose answers change the model.`,
        `<b>Scale</b>: about 2 M orders a day, five times that on sale days. That is roughly 23 orders a second on average, which one well-indexed relational primary handles; the hard part will be one popular product, not total volume. <b>Who sells</b>: only the company itself for now. <b>Decisions</b>: finance reads GMV and net revenue; growth reads repeat-purchase rate. <b>Currencies</b>: several, reported in USD. <b>Freshness</b>: checkout is real-time, dashboards hourly. <b>Returns</b>: per line, with refunds arriving weeks later.`,
        `Then agree on the definitions out loud. <span class="term">GMV</span> (gross merchandise value) = Σ quantity × unit price actually paid, on the order date, in USD at the rate stored with the order, excluding tax and shipping, before refunds. <span class="term">Net revenue</span> = GMV − refunds. Every later query is judged against these two sentences.`,
      ],
      callout: { kind: 'tip', text: 'Ask what the numbers are for before you draw a table. “Revenue” has at least three meanings in an e-commerce company; pick one and write it down.' },
      aside: [
        { kind: 'interview', text: `The interviewer is checking whether you scope before you build. Strong candidates ask 4–6 short questions, state the assumptions back (“2 M orders a day, multi-currency, report in USD, refunds per line”), and write the metric definitions on the board.` },
        { kind: 'gotcha', text: `Do not skip tax, shipping and discounts. If a $20.00 tee gets a $2.00 coupon, the line should store the $18.00 paid (or both amounts). Decide which one GMV uses before you write any SQL.` },
      ],
      metrics: { ecOrders: '2 M / day', ecGmv: 'defined', grain: '—', anomalies: 0 },
      beats: [
        { say: 'The prompt: model a store like Amazon or Shopify, then write SQL for daily GMV and net revenue.', show: ['the prompt'], para: 0,
          fx: [{ pulse: 'the prompt' }] },
        { say: 'Scale first: 2 M orders a day, five times that on sale days.', show: ['clarify first'], para: 1,
          fx: [{ pulse: '#q-scale' }] },
        { say: 'Who sells, and which decisions does the data drive? First-party only; finance and growth dashboards.', show: ['clarify first'], para: 1,
          fx: [{ sweep: ['#q-sellers', '#q-decisions'] }] },
        { say: 'Currencies, freshness and returns each change the model: a stored rate, hourly loads, refunds per line.', show: ['clarify first'], para: 1,
          fx: [{ sweep: ['#q-currency', '#q-fresh', '#q-returns'] }] },
        { say: 'Then fix the definition: GMV is quantity times the price paid, before refunds, without tax or shipping.', show: ['GMV = Σ qty', 'excludes tax and shipping'], para: 2,
          fx: [{ pulse: 'GMV = Σ qty', tone: 'good' }, { pulse: 'excludes tax and shipping', at: 500 }] },
      ],
      scene: { view: 'prompt', note: 'The prompt, six clarifying questions with the agreed answers, and the GMV definition.' },
    },

    { // 1 — PROBLEM / entities & access patterns
      chapter: 'problem', short: 'Entities',
      title: 'Entities, cardinality and access patterns',
      body: [
        `The nouns: <b>customers</b>, <b>products</b> and their <span class="term">SKUs</span> (a sellable variant, such as the red tee in size M), <b>orders</b>, <b>order lines</b>, <b>payments</b>, <b>shipments</b> and <b>refunds</b>. A customer places many orders; an order has many lines; each line is one SKU; a product has many SKUs.`,
        `Three relationships catch candidates out. An order can have <b>many payments</b> (a gift card plus a card, or a declined retry). It can have <b>many shipments</b>: Ada’s O1001 ships the tees as S1 and the bottle as S2. And shipments to lines is <b>N:M</b>, because a line of two tees could ship in two boxes. Refunds attach to a <b>line</b>: Ben returns the hoodie (L3) and keeps the bottle (L4).`,
        `The access patterns: <b>place an order</b> (order, lines and payment authorisation in one transaction), <b>show an order</b> by id, <b>list a customer’s orders</b> newest first, and <b>GMV by day</b>. The first three are point and range lookups on the transactional database; the last scans millions of rows, so it gets its own analytics model.`,
      ],
      callout: { kind: 'insight', text: 'Say the cardinalities out loud. “One order, many shipments, and lines to shipments is many-to-many” is the sentence that prevents the double count later.' },
      aside: [
        { kind: 'interview', text: `Interviewers listen for whether you separate the <em>write path</em> (checkout must be transactional) from the <em>read paths</em> (order page, history) and the <em>analytics path</em> (scans). Naming the four access patterns before the tables shows you design from queries.` },
      ],
      changes: ['+ customers, products, skus, orders, order_lines, payments, shipments, refunds'],
      metrics: { ecOrders: '4 sample', ecGmv: '—', grain: 'entity', anomalies: 0 },
      beats: [
        { say: 'Customers place orders: one customer, many orders.', show: ['customers', 'orders'], para: 0,
          fx: [{ draw: ['customers', 'orders'] }, { pulse: 'orders', at: 500 }] },
        { say: 'A product has SKUs; each order line is one SKU in some quantity.', show: ['products', 'skus', 'order_lines', 'orders'], para: 0,
          fx: [{ sweep: ['products', 'skus', 'order_lines'] }] },
        { say: 'Payments and shipments hang off the order, many of each. O1001 ships as S1 and S2.', show: ['orders', 'payments', 'shipments'], para: 1,
          fx: [{ pulse: ['payments', 'shipments'] }, { tag: ['shipments', '2 for O1001'], tone: 'warn', at: 500 }] },
        { say: 'Lines to shipments is many-to-many: a line of two tees could ship in two boxes.', show: ['order_lines', 'shipments', 'N : M'], para: 1,
          fx: [{ pulse: 'N : M', tone: 'warn' }] },
        { say: 'Refunds attach to a line: Ben returns the hoodie and keeps the bottle.', show: ['order_lines', 'refunds'], para: 1,
          fx: [{ fly: ['order_lines', 'refunds'], kind: 'bad', label: '$45' }] },
        { say: 'Four access patterns: three transactional, one analytics scan.', show: ['write · place order', 'read · order page', 'read · a customer', 'analytics · GMV'], para: 2,
          fx: [{ sweep: ['write · place order', 'read · order page', 'read · a customer', 'analytics · GMV'] }] },
      ],
      scene: { view: 'entities', note: 'Customers, products, SKUs, orders, lines, payments, shipments and refunds, with cardinalities and the four access patterns.' },
    },

    { // 2 — SOLUTION / OLTP schema
      chapter: 'solution', short: 'OLTP',
      title: 'The transactional schema',
      body: [
        `<code>orders</code> holds one row per checkout: customer, <code>status</code>, <code>currency</code>, the exchange rate <code>fx_to_usd</code> at that moment, and <code>placed_at</code>. <code>order_lines</code> is keyed by <code>(order_id, line_no)</code> — a line cannot exist without its order. Money is an integer in minor units plus a currency, as in the Money &amp; Ledgers lesson.`,
        `The decision that matters most: <code>unit_price_minor</code> is <b>copied onto the line at checkout</b>. Ada’s O1003 bought TEE-BLU-L at $18.00 in a flash sale; the SKU’s list price is $20.00 again today. A query that joins lines to <code>skus</code> for the price would quietly rewrite every past order. Copy anything an invoice needs (name, price, tax rate) at purchase time.`,
        `<code>status</code> is a state machine: placed → paid → shipped → delivered, or cancelled. Enforce allowed values with a <code>CHECK</code> and transitions in one place, and log each change if you need fulfilment timings. <code>shipment_items</code> resolves the N:M between shipments and lines. An index on <code>orders (customer_id, placed_at DESC)</code> serves the order-history page.`,
      ],
      callout: { kind: 'warn', text: 'Never look up a historical price from the catalogue. The line stores what the customer paid; the SKU stores what it costs today.' },
      aside: [
        { kind: 'practice', text: `Postgres: <code>CREATE TABLE order_lines (order_id bigint REFERENCES orders, line_no smallint, sku_id text NOT NULL REFERENCES skus, qty int NOT NULL CHECK (qty &gt; 0), unit_price_minor bigint NOT NULL, PRIMARY KEY (order_id, line_no));</code> Insert the order, its lines and the payment authorisation in one transaction.` },
        { kind: 'interview', text: `A common probe: “The product gets renamed — what happens to old orders?” The strong answer: the line keeps a snapshot of what was sold. Expect a follow-up on order ids: a time-ordered id or a separate public id, not a guessable counter in the URL (see the ID Generation lesson).` },
      ],
      changes: ['+ orders (order_id PK, status, currency, fx_to_usd)', '+ order_lines PK (order_id, line_no), unit_price_minor', '+ shipment_items (shipment_id, order_id, line_no, qty)'],
      metrics: { ecOrders: 4, ecGmv: '—', grain: 'order line', anomalies: 0 },
      beats: [
        { say: 'orders: one row per checkout, with the currency and the exchange rate captured at that moment.', show: ['orders'], para: 0,
          fx: [{ sweep: ['orders.currency', 'orders.fx_to_usd', 'orders.placed_at'] }] },
        { say: 'order_lines is keyed by (order_id, line_no): a line belongs to exactly one order.', show: ['orders', 'order_lines', 'PK (order_id, line_no)'], para: 0,
          fx: [{ pulse: ['order_lines.order_id', 'order_lines.line_no'] }, { pulse: 'PK (order_id, line_no)', at: 500 }] },
        { say: 'The price paid is copied onto the line at checkout and never changes.', show: ['order_lines', 'skus', 'unit_price_minor copied'], para: 1,
          fx: [{ fly: ['skus.list_price_minor', 'order_lines.unit_price_minor'], kind: 'write', label: 'copy' }, { lock: 'order_lines.unit_price_minor', label: 'frozen', at: 900 }] },
        { say: 'O1003 paid $18.00; the list price is $20.00 now. Looking it up would rewrite history.', show: ['skus', 'O1003 paid $18.00'], para: 1,
          fx: [{ pulse: 'skus.list_price_minor', tone: 'warn' }, { pulse: 'O1003 paid $18.00', tone: 'bad', at: 500 }] },
        { say: 'status is a state machine; shipment_items splits lines across shipments.', show: ['orders', 'status: placed', 'shipment_items', 'order_lines'], para: 2,
          fx: [{ pulse: 'orders.status' }, { pulse: 'status: placed', at: 400 }, { draw: ['order_lines', 'shipment_items'], at: 800 }] },
        { say: 'An index on (customer_id, placed_at DESC) serves the order history page.', show: ['orders', 'INDEX orders'], para: 2,
          fx: [{ pulse: 'orders.customer_id' }, { pulse: 'INDEX orders', tone: 'good', at: 400 }] },
      ],
      scene: { view: 'oltp', note: 'orders, order_lines (price copied at checkout), skus and shipment_items, with the key decisions.' },
    },

    { // 3 — SOLUTION / analytics model
      chapter: 'solution', short: 'Star',
      title: 'Analytics: an order-line fact and a refunds fact',
      body: [
        `Declare the grain first: <b>one row per order line</b>. <code>fct_order_lines</code> is a <span class="term">transaction fact</span>: written once, never updated. Its measures are <code>qty</code> and <code>gross_usd</code> = qty × price paid × the order’s stored rate, converted once at load. <code>order_id</code> stays on the row as a <span class="term">degenerate dimension</span>, so order counts are <code>COUNT(DISTINCT order_id)</code>.`,
        `Refunds arrive days or weeks later, so they get their own transaction fact, <code>fct_refunds</code>, one row per refunded line with its own <code>refund_date</code>, joining back on <code>(order_id, line_no)</code>. Appending refunds keeps sales rows immutable. If the business also tracks fulfilment speed, add an <span class="term">accumulating snapshot</span> with placed, shipped and delivered timestamps (see the Fact Table Types lesson).`,
        `Dimensions: <code>dim_date</code>, <code>dim_customer</code> (type 1, plus <code>first_order_date</code>) and <code>dim_product</code>, which is <b>SCD type 2</b> on category so last year’s sales stay in last year’s category. Partition the fact by <code>order_date</code> and cluster by <code>customer_key</code> (BigQuery, Snowflake) so daily metrics prune to a few partitions.`,
      ],
      callout: { kind: 'insight', text: 'The finest grain you can afford answers the most questions. Order-level metrics roll up from lines; line-level metrics cannot be recovered from orders.' },
      aside: [
        { kind: 'interview', text: `“What’s the grain?” is often the first question about your star. Answer in one sentence (“one row per order line”), then name the fact type (transaction) and why refunds are separate (different date, different grain, arrive late).` },
        { kind: 'practice', text: `Keep the original amount and currency on the fact as well as <code>gross_usd</code>. Finance will ask for EUR totals, and the stored rate lets anyone audit the conversion.` },
      ],
      changes: ['+ fct_order_lines (grain: order line, partition order_date)', '+ fct_refunds (grain: refunded line, refund_date)', '+ dim_product SCD2 · dim_customer · dim_date'],
      metrics: { ecOrders: 4, ecGmv: '—', grain: 'order line', anomalies: 0 },
      beats: [
        { say: 'Declare the grain: one row per order line.', show: ['fct_order_lines', 'grain: one row per order line'], para: 0,
          fx: [{ pulse: 'grain: one row per order line' }, { sweep: ['fct_order_lines.order_id', 'fct_order_lines.line_no'], at: 400 }] },
        { say: 'gross_usd is quantity times the price paid times the stored rate, converted once at load.', show: ['fct_order_lines'], para: 0,
          fx: [{ pulse: 'fct_order_lines.gross_usd', tone: 'good' }, { tag: ['fct_order_lines.gross_usd', 'USD'], tone: 'info', at: 400 }] },
        { say: 'Refunds land later, as their own facts on their own date.', show: ['fct_order_lines', 'fct_refunds', 'refunds: own date'], para: 1,
          fx: [{ fly: ['fct_order_lines', 'fct_refunds'], kind: 'bad', label: 'R1 $45' }, { pulse: 'fct_refunds.refund_date', at: 900 }] },
        { say: 'Dimensions join by key: date, customer and product.', show: ['dim_date', 'dim_customer', 'dim_product', 'fct_order_lines'], para: 2,
          fx: [{ draw: ['dim_date', 'fct_order_lines'] }, { draw: ['dim_customer', 'fct_order_lines'], at: 300 }, { draw: ['dim_product', 'fct_order_lines'], at: 600 }] },
        { say: 'dim_product keeps category history as SCD type 2.', show: ['dim_product', 'dim_product: SCD2'], para: 2,
          fx: [{ sweep: ['dim_product.valid_from', 'dim_product.valid_to'] }, { pulse: 'dim_product: SCD2', at: 600 }] },
        { say: 'Partition by order_date and cluster by customer_key, so a day’s query reads one partition.', show: ['partition by order_date', 'cluster by customer_key', 'fct_order_lines'], para: 2,
          fx: [{ pulse: 'partition by order_date' }, { pulse: 'cluster by customer_key', at: 400 }] },
      ],
      scene: { view: 'star', note: 'fct_order_lines and fct_refunds share dim_date, dim_customer and dim_product (SCD2).' },
    },

    { // 4 — TECHNIQUE / metric SQL #1: GMV and net revenue
      chapter: 'technique', short: 'GMV SQL',
      title: 'Metric 1: daily GMV and net revenue',
      body: [
        `Definition first: GMV for a day is Σ <code>gross_usd</code> over lines ordered that day; net revenue subtracts refunds against those lines. 3 March: O1001 $55.00 + O1002 $60.00 = <b>$115.00</b>, less R1 $45.00 = <b>$70.00</b> net. 4 March: $18.00 + Cleo’s €28.00 × 1.08 = $30.24, so <b>$48.24</b>.`,
        `The query sums refunds <b>per line first</b>, then joins. A line refunded in two partial refunds would otherwise appear twice and double its gross. This query dates refunds by <em>order</em> date, so 3 March’s net drops from $115.00 to $70.00 when R1 lands on 6 March. Finance often wants refunds on the <em>refund</em> date instead (−$45.00 on 6 March), so closed days never move. Say which one you report.`,
        `The trap: joining through <code>shipments</code>, for example to count only shipped orders. O1001 has two shipments, so every one of its rows appears twice and 3 March reads <b>$170.00</b>. Each fact has its own grain. Aggregate to a common grain before joining, or filter with <code>EXISTS</code>. Adding €28 to dollars is the same kind of error: convert once, at load.`,
      ],
      callout: { kind: 'warn', text: 'A join to a table at a finer or different grain multiplies rows. Check the row count before and after every join in a metric query.' },
      aside: [
        { kind: 'gotcha', text: `Which day is “3 March”? <code>order_date</code> derived from UTC differs from the store’s local date for late-evening orders. Pick one zone for reporting and derive the date once in the load (see the Time Zones &amp; Timestamps lesson).` },
        { kind: 'interview', text: `Interviewers often ask for GMV, then “now net of refunds”, to see whether your join fans out. Say “refunds are pre-aggregated to the line so the join is one-to-one” before they ask. Then mention the attribution choice: by order date or by refund date.` },
      ],
      metrics: { ecOrders: 4, ecGmv: '$115.00 · 3 Mar', grain: 'order line', anomalies: '$170 via shipments' },
      beats: [
        { say: 'Sum gross_usd per order_date: that is GMV. 3 March comes to $115.00.', show: ['daily GMV and net', 'result'], para: 0,
          fx: [{ pulse: 'daily gmv and net.sum(f.gross_usd) as gmv,' }, { fly: ['daily GMV and net', '#gmv-03'], kind: 'read', label: '$115.00', at: 500 }] },
        { say: 'Refunds are summed per line first, then subtracted: 3 March nets $70.00.', show: ['daily GMV and net', 'result'], para: 1,
          fx: [{ pulse: 'daily gmv and net.sum(refund_usd) as refund_usd' }, { fly: ['daily GMV and net', '#net-03'], kind: 'bad', label: '−$45', at: 500 }] },
        { say: '4 March: $18.00 plus Cleo’s €28.00 at 1.08, which is $30.24: $48.24.', show: ['result', 'O1004: €28.00'], para: 0,
          fx: [{ pulse: 'O1004: €28.00' }, { pulse: '#gmv-04', tone: 'good', at: 500 }] },
        { say: 'The trap: join to shipments and O1001 appears once per shipment.', show: ['joined to shipments'], para: 2,
          fx: [{ sweep: ['#j-s1', '#j-s2', '#j-s3'] }, { tag: ['#j-s2', 'dup!'], tone: 'bad', at: 900 }] },
        { say: '3 March now reads $170.00 instead of $115.00.', show: ['joined to shipments', 'result'], para: 2,
          fx: [{ pulse: '#j-sum', tone: 'bad' }, { cross: '#j-sum', at: 500 }] },
        { say: 'The fix: aggregate each fact at its own grain, then join.', show: ['aggregate at the line grain', 'result'], para: 2,
          fx: [{ pulse: 'aggregate at the line grain', tone: 'good' }] },
      ],
      scene: { view: 'gmv', note: 'Daily GMV and net revenue from fct_order_lines and fct_refunds; joining shipments inflates 3 March to $170.00.' },
      task: { kind: 'sql', title: 'Shipped GMV and net revenue, 3 and 4 March',
        prompt: `<code>fct_order_lines</code> has one row per order line; <code>gross_usd</code> was converted at load with the order’s stored rate (<code>gross_local</code> is in the order’s <code>currency</code>). <code>fct_refunds</code> has one row per refund of a line, and <code>shipment_items</code> one row per line (or part of a line) in a shipment. For orders placed on <b>3 and 4 March 2026</b>, counting <b>only lines that have shipped</b> (at least one <code>shipment_items</code> row), return one row per <code>order_date</code>, columns <code>order_date</code>, <code>gmv</code> (Σ <code>gross_usd</code>) and <code>net</code> (GMV minus every refund against those lines, dated by the order), rounded to 2 decimals and ordered by <code>order_date</code>. Queries run on SQLite in your browser (SQLite dialect).`,
        setup: `CREATE TABLE fct_order_lines (order_date TEXT, order_id TEXT, line_no INTEGER, customer_key INTEGER,
  product_key INTEGER, qty INTEGER, currency TEXT, gross_local REAL, gross_usd REAL);
INSERT INTO fct_order_lines VALUES
 ('2026-02-28', 'O0998', 1, 4, 105, 1, 'USD', 40.00, 40.00),
 ('2026-03-03', 'O1001', 1, 1, 101, 2, 'USD', 40.00, 40.00),
 ('2026-03-03', 'O1001', 2, 1, 102, 1, 'USD', 15.00, 15.00),
 ('2026-03-03', 'O1002', 1, 2, 103, 1, 'USD', 45.00, 45.00),
 ('2026-03-03', 'O1002', 2, 2, 102, 1, 'USD', 15.00, 15.00),
 ('2026-03-04', 'O1003', 1, 1, 104, 1, 'USD', 18.00, 18.00),
 ('2026-03-04', 'O1004', 1, 3, 102, 2, 'EUR', 28.00, 30.24);
CREATE TABLE fct_refunds (refund_date TEXT, order_id TEXT, line_no INTEGER, refund_usd REAL);
INSERT INTO fct_refunds VALUES
 ('2026-03-06', 'O1002', 1, 45.00),
 ('2026-03-08', 'O1004', 1, 7.56),
 ('2026-03-09', 'O1004', 1, 7.56);
CREATE TABLE shipment_items (shipment_id TEXT, order_id TEXT, line_no INTEGER, qty INTEGER);
INSERT INTO shipment_items VALUES
 ('S0', 'O0998', 1, 1),
 ('S1', 'O1001', 1, 2),
 ('S2', 'O1001', 2, 1),
 ('S3', 'O1002', 1, 1),
 ('S3', 'O1002', 2, 1),
 ('S5', 'O1004', 1, 1),
 ('S6', 'O1004', 1, 1);`,
        tables: ['fct_order_lines', 'fct_refunds', 'shipment_items'],
        starter: `SELECT f.order_date,
  SUM(f.gross_local) AS gmv,
  SUM(f.gross_local) AS net
FROM fct_order_lines f
GROUP BY f.order_date
ORDER BY f.order_date;`,
        solution: `WITH r AS (
  SELECT order_id, line_no, SUM(refund_usd) AS refund_usd
  FROM fct_refunds
  GROUP BY order_id, line_no)
SELECT f.order_date,
  ROUND(SUM(f.gross_usd), 2) AS gmv,
  ROUND(SUM(f.gross_usd - COALESCE(r.refund_usd, 0)), 2) AS net
FROM fct_order_lines f
LEFT JOIN r ON r.order_id = f.order_id AND r.line_no = f.line_no
WHERE f.order_date BETWEEN '2026-03-03' AND '2026-03-04'
  AND EXISTS (SELECT 1 FROM shipment_items s
              WHERE s.order_id = f.order_id AND s.line_no = f.line_no)
GROUP BY f.order_date
ORDER BY f.order_date;`,
        ordered: true,
        hints: [
          'Sum <code>gross_usd</code>, not <code>gross_local</code>: Cleo’s €28.00 is $30.24.',
          '“Has shipped” is a filter, not a join: <code>EXISTS (SELECT 1 FROM shipment_items s WHERE s.order_id = f.order_id AND s.line_no = f.line_no)</code>. Cleo’s two bottles went in two parcels, so a join repeats her line.',
          'Refunds too: O1004’s line was refunded in two parts. Sum <code>fct_refunds</code> per <code>(order_id, line_no)</code> first, then <code>LEFT JOIN</code>, so each line stays one row.',
        ],
        explain: `3 March: $115.00 GMV, $70.00 net. 4 March: $30.24 and $15.12 (O1003 has not shipped yet). Joining <code>shipment_items</code> instead of using <code>EXISTS</code> counts Cleo’s line once per parcel ($60.48), and joining the two raw refund rows does the same. Join shipments on <code>order_id</code> alone and every O1001 line pairs with both of its shipments: the $170 trap from the lesson grows to $230 here, because O1002’s shipment holds two lines.` },
    },

    { // 5 — TECHNIQUE / metric SQL #2: repeat-purchase rate
      chapter: 'technique', short: 'Repeat SQL',
      title: 'Metric 2: repeat-purchase rate',
      body: [
        `Definition: of the customers who ordered between 1 and 7 March, the share who placed <b>two or more distinct orders</b> in that window. Ada ordered twice (O1001, O1003); Ben and Cleo once each. Rate = 1 of 3 = <b>33.3%</b>.`,
        `The fact is at line grain, so the inner query counts <code>COUNT(DISTINCT order_id)</code>. <code>COUNT(*)</code> counts lines: Ben’s single order has two lines (hoodie and bottle), which makes him look like a repeat buyer and gives 66.7%. Averaging a 0/1 flag gives the rate directly, and the denominator is customers who ordered, not every registered account.`,
        `State the choices: the window (a calendar week here; the cohort version, “ordered again within 30 days of the first order”, belongs with the Retention &amp; Cohorts lesson); whether cancelled or fully refunded orders count; and the customer key. If <code>dim_customer</code> were SCD type 2, group by the durable <code>customer_id</code>, or one person with two versions counts as two customers.`,
      ],
      callout: { kind: 'tip', text: 'At line grain, every count of orders is a COUNT(DISTINCT order_id). Read your COUNT(*)s twice.' },
      aside: [
        { kind: 'interview', text: `“Repeat-purchase rate” is deliberately vague. Strong candidates ask which window and which population, then write the per-customer CTE first and the ratio second, and check the result on a three-customer example like this one.` },
        { kind: 'practice', text: `The cohort variant uses <code>first_order_date</code> from <code>dim_customer</code>: count orders with <code>order_date &gt; first_order_date AND order_date &lt;= first_order_date + 30</code>, per customer, for customers whose first order fell in the cohort month.` },
      ],
      metrics: { ecOrders: 4, ecGmv: '$163.24 · 1–7 Mar', grain: 'customer', anomalies: 'lines ≠ orders' },
      beats: [
        { say: 'First one row per customer, with their distinct orders in the week.', show: ['repeat-purchase rate'], para: 1,
          fx: [{ pulse: 'repeat-purchase rate.count(distinct order_id) as orders' }] },
        { say: 'Ada ordered twice; Ben and Cleo once each.', show: ['per_cust', 'repeat-purchase rate'], para: 0,
          fx: [{ fly: ['repeat-purchase rate', 'per_cust'], kind: 'read', label: 'per customer' }, { sweep: ['#pc-ada', '#pc-ben', '#pc-cleo'], at: 700 }] },
        { say: 'Average a 0/1 flag: 1 of 3 is 33.3%.', show: ['repeat-purchase rate', 'per_cust', 'repeat rate = 1 of 3'], para: 1,
          fx: [{ pulse: '#rep-ada', tone: 'good' }, { pulse: 'repeat rate = 1 of 3', tone: 'good', at: 400 }] },
        { say: 'Count lines instead and Ben’s two-line order makes him a repeat buyer: 66.7%.', show: ['per_cust', 'COUNT(*) counts lines'], para: 1,
          fx: [{ pulse: '#l-ben', tone: 'bad' }, { relabel: ['#rep-ben', 'yes?'], at: 400 }, { pulse: 'COUNT(*) counts lines', tone: 'bad', at: 700 }] },
        { say: 'Then say the choices aloud: the window, refunded orders, and which customer key.', show: ['SCD2 customer?', 'say it: do fully refunded'], para: 2,
          fx: [{ pulse: 'SCD2 customer?' }, { pulse: 'say it: do fully refunded', at: 400 }] },
      ],
      scene: { view: 'repeat', note: 'Repeat-purchase rate for 1–7 March: Ada 2 orders, Ben 1, Cleo 1 → 33.3%.' },
      task: { kind: 'sql', title: 'Repeat-purchase rate, 1 to 7 March',
        prompt: `Of the customers who placed at least one order between <b>1 and 7 March 2026</b> (inclusive, <code>order_date</code>), what share placed <b>two or more distinct orders</b> in that window? <code>fct_order_lines</code> is at <b>line</b> grain; <code>dim_customer</code> lists every customer, including those who never ordered. Return <b>one row</b>, columns <code>customers</code>, <code>repeaters</code> and <code>repeat_rate_pct</code> = <code>ROUND(100.0 * repeaters / customers, 1)</code>.`,
        setup: `CREATE TABLE dim_customer (customer_key INTEGER PRIMARY KEY, customer_id INTEGER, name TEXT, country TEXT, first_order_date TEXT);
INSERT INTO dim_customer VALUES
 (1, 9001, 'Ada',  'US', '2026-03-03'),
 (2, 9002, 'Ben',  'US', '2026-03-03'),
 (3, 9003, 'Cleo', 'DE', '2026-03-04'),
 (4, 9004, 'Dee',  'US', '2026-02-28'),
 (5, 9005, 'Eve',  'GB', NULL);
CREATE TABLE fct_order_lines (order_date TEXT, order_id TEXT, line_no INTEGER, customer_key INTEGER,
  product_key INTEGER, qty INTEGER, currency TEXT, gross_local REAL, gross_usd REAL);
INSERT INTO fct_order_lines VALUES
 ('2026-02-28', 'O0998', 1, 4, 105, 1, 'USD', 40.00, 40.00),
 ('2026-03-03', 'O1001', 1, 1, 101, 2, 'USD', 40.00, 40.00),
 ('2026-03-03', 'O1001', 2, 1, 102, 1, 'USD', 15.00, 15.00),
 ('2026-03-03', 'O1002', 1, 2, 103, 1, 'USD', 45.00, 45.00),
 ('2026-03-03', 'O1002', 2, 2, 102, 1, 'USD', 15.00, 15.00),
 ('2026-03-04', 'O1003', 1, 1, 104, 1, 'USD', 18.00, 18.00),
 ('2026-03-04', 'O1004', 1, 3, 102, 2, 'EUR', 28.00, 30.24),
 ('2026-03-08', 'O1007', 1, 4, 101, 1, 'USD', 20.00, 20.00);`,
        tables: ['fct_order_lines', 'dim_customer'],
        starter: `SELECT customer_key, COUNT(*) AS orders
FROM fct_order_lines
GROUP BY customer_key;`,
        solution: `WITH per_cust AS (
  SELECT customer_key, COUNT(DISTINCT order_id) AS orders
  FROM fct_order_lines
  WHERE order_date BETWEEN '2026-03-01' AND '2026-03-07'
  GROUP BY customer_key)
SELECT COUNT(*) AS customers,
  SUM(orders >= 2) AS repeaters,
  ROUND(100.0 * SUM(orders >= 2) / COUNT(*), 1) AS repeat_rate_pct
FROM per_cust;`,
        hints: [
          'Build one row per customer first, for orders inside the window only: Dee ordered on 28 February and 8 March, both outside it.',
          'At line grain an order count is <code>COUNT(DISTINCT order_id)</code>. <code>COUNT(*)</code> counts lines, and Ben’s one order has two.',
          'The denominator is customers who ordered in the window, not every row of <code>dim_customer</code> (Eve never ordered).',
        ],
        explain: `3 customers, 1 repeater (Ada), 33.3%. <code>COUNT(*)</code> makes Ben a repeater (66.7%); dropping the window makes Dee one too (2 of 4, 50%); dividing by all of <code>dim_customer</code> gives 1 of 5.` },
    },

    { // 6 — NUMBERS / curveball: scale (flash sale hot SKU)
      chapter: 'numbers', short: 'Flash sale',
      title: 'Curveball: a flash sale on one SKU',
      body: [
        `<em>“At noon we drop 10,000 TEE-RED-M at half price, and 3,000 checkouts a second arrive.”</em> Inserting orders is fine, since each goes to a new key. But every checkout decrements the <b>same inventory row</b> with the safe conditional update from the Bookings &amp; Inventory lesson. Each one holds that row’s lock until commit; at about 5 ms per transaction, one row allows at most <b>200 decrements a second</b>. The sale takes 50 seconds while 2,800 requests a second wait or time out.`,
        `Split the hot row. <code>sku_stock (sku_id, bucket)</code> holds 20 rows of 500 units; each checkout decrements a random bucket and tries another if it is empty, and stock on hand is the <code>SUM</code>. Twenty rows allow about <b>4,000 a second</b> (the write-sharding idea from Hot Keys &amp; Write Sharding). The price: near sell-out, checkouts retry across nearly empty buckets, and “in stock?” reads 20 rows.`,
        `Beyond that, take the reservation out of the database: an in-memory counter (for example Redis <code>DECR</code>) admits buyers, and the order rows are written behind it with an idempotency key, then reconciled. The analytics model does not change: still one fact row per order line. This scale problem lives in OLTP.`,
      ],
      callout: { kind: 'insight', text: 'Total volume rarely breaks an order system; one popular key does. Find the row every request touches.' },
      calc: {
        title: 'Hot inventory row: checkouts per second',
        intro: 'Each decrement holds the row lock for the whole transaction.',
        inputs: [
          { id: 'demand', label: 'Checkout attempts per second', min: 100, max: 20000, step: 100, value: 3000, log: true, fmt: fmt.int },
          { id: 'hold', label: 'Lock held per decrement', min: 1, max: 50, step: 1, value: 5, unit: 'ms' },
          { id: 'buckets', label: 'Stock rows (buckets) for the SKU', min: 1, max: 64, step: 1, value: 1 },
          { id: 'stock', label: 'Units on sale', min: 1000, max: 100000, step: 1000, value: 10000, log: true, fmt: fmt.int },
        ],
        outputs: [
          { label: 'Max decrements per second', value: v => flash(v).cap, fmt: fmt.int },
          { label: 'Requests waiting or failing per second', value: v => flash(v).queued, fmt: fmt.int, tone: v => (flash(v).queued > 0 ? 'bad' : 'good') },
          { label: 'Time to sell out', value: v => flash(v).secs * 1000, fmt: fmt.time },
        ],
        bars: {
          title: 'Demand vs what the rows can absorb (per second)',
          fmt: fmt.int,
          items: v => { const r = flash(v); return [
            { label: 'Checkout attempts', value: v.demand },
            { label: 'Row capacity', value: r.cap, tone: r.cap < v.demand ? 'bad' : 'good' },
            { label: 'Sold per second', value: r.sold },
          ]; },
        },
        note: v => {
          const r = flash(v);
          return r.queued > 0
            ? `${v.buckets} row${v.buckets > 1 ? 's' : ''} absorb <b>${fmt.int(r.cap)}</b> a second; <b>${fmt.int(r.queued)}</b> a second wait or fail. Add buckets or shorten the transaction.`
            : `${v.buckets} row${v.buckets > 1 ? 's' : ''} absorb <b>${fmt.int(r.cap)}</b> a second, more than the demand: ${fmt.int(v.stock)} units sell out in <b>${fmt.time(r.secs * 1000)}</b>.`;
        },
      },
      aside: [
        { kind: 'interview', text: `“What breaks at 100×?” Strong answers name the specific hot row (inventory for one SKU), estimate its ceiling (one lock at ~5 ms → ~200 a second), and offer two fixes with their costs: bucketed stock rows, or an in-memory gate with asynchronous order writes.` },
        { kind: 'gotcha', text: `The ceiling is an upper bound: lock queues, retries and connection limits push real throughput lower. Keep the transaction short: decrement stock and insert the order, and leave emails and fraud checks out of it.` },
      ],
      changes: ['+ sku_stock (sku_id, bucket, on_hand): 20 rows × 500'],
      metrics: { ecOrders: '3,000 / s peak', ecGmv: '—', grain: 'sku × bucket', anomalies: 'hot row' },
      beats: [
        { say: 'Every checkout decrements the same row: TEE-RED-M, 10,000 on hand.', show: ['one hot row', 'skus', 'UPDATE skus SET', 'WHERE sku_id'], para: 0,
          fx: [{ fly: ['UPDATE skus SET', 'skus'], kind: 'write', label: '−1', side: 'up' }, { pulse: 'skus.tee-red-m', at: 800 }] },
        { say: 'The row lock lets one decrement through at a time: at 5 ms each, 200 a second.', show: ['skus', '5 ms per lock'], para: 0,
          fx: [{ lock: 'skus', label: 'row lock', tone: 'warn' }, { pulse: '5 ms per lock', tone: 'bad', at: 500 }] },
        { say: 'Split the stock into 20 buckets of 500 units.', show: ['stock in buckets', 'sku_stock'], para: 1,
          fx: [{ grow: 'sku_stock' }, { sweep: ['sku_stock.tee-red-m · bucket 0', 'sku_stock.tee-red-m · bucket 1', 'sku_stock.tee-red-m · bucket 2', 'sku_stock.… bucket 19'], at: 500 }] },
        { say: 'Checkouts spread across the buckets: up to 4,000 a second.', show: ['sku_stock', '20 buckets'], para: 1,
          fx: [{ pulse: '20 buckets', tone: 'good' }] },
        { say: 'Empty bucket? Try the next. At larger scale, gate in memory and write orders behind it.', show: ['empty bucket?', 'or reserve in memory'], para: 2,
          fx: [{ pulse: 'empty bucket?' }, { pulse: 'or reserve in memory', at: 500 }] },
        { say: 'The warehouse model does not change: one fact row per line.', show: ['the warehouse model'], para: 2,
          fx: [{ pulse: 'the warehouse model', tone: 'good' }] },
      ],
      scene: { view: 'flash', note: 'One hot inventory row caps sales at 200 a second; 20 stock buckets lift it to 4,000.' },
    },

    { // 7 — TRADEOFF / curveball: change (marketplace)
      chapter: 'tradeoff', short: 'Marketplace',
      title: 'Curveball: third-party sellers',
      body: [
        `<em>“Next quarter, other merchants can sell on our site.”</em> Add <code>sellers</code> (with a <code>take_rate</code>, our commission), and split each customer order into <code>seller_orders</code>, one per seller. Lines point at their seller order. Ada’s O1001 becomes SO-1 (the tees, sold by NorthPeak) and SO-2 (the bottle, sold by us).`,
        `Shipping, cancellation and refunds now happen per seller order, because each seller ships its own boxes. The customer still pays once; the platform then owes each seller its share, which is a ledger problem (see Money &amp; Ledgers). Existing rows are backfilled with a first-party seller, so the old orders fit the new shape.`,
        `The metrics split. <b>GMV</b> is still what the buyer paid: <b>$55.00</b>. <b>Our revenue</b> is first-party sales plus commission: $15.00 + 15% × $40.00 = <b>$21.00</b>. The facts gain <code>seller_key</code> and the <code>take_rate</code> in force at the time of sale. Rates change, so store the rate on the fact just as you store the price on the line.`,
      ],
      callout: { kind: 'tip', text: 'A new requirement fits if the grain survives. Order lines remain the grain; the seller order is a new parent, and the facts gain a dimension.' },
      aside: [
        { kind: 'interview', text: `The other common change is GDPR: “a customer asks to be deleted”. Orders must be kept for tax law, so erase or pseudonymise the customer’s personal data (name, email, address) and keep the order rows under an anonymous key (see Soft Delete, Audit &amp; GDPR). Say which tables hold personal data.` },
        { kind: 'gotcha', text: `Don’t let “revenue” keep meaning GMV after the change. Rename the dashboard tiles: GMV, net GMV, and platform revenue (first-party sales + commission). Otherwise a seller’s growth looks like the company’s.` },
      ],
      changes: ['+ sellers (seller_id, name, take_rate)', '+ seller_orders (order_id, seller_id, status)', '~ order_lines: + seller_order_id', '~ facts: + seller_key, take_rate'],
      metrics: { ecOrders: '5 seller orders', ecGmv: '$55.00 · O1001', grain: 'order line', anomalies: 'GMV ≠ revenue' },
      beats: [
        { say: 'Sellers get their own table, with the commission we take.', show: ['sellers'], para: 0,
          fx: [{ grow: 'sellers' }, { pulse: 'sellers.take_rate', at: 500 }] },
        { say: 'A customer order splits into one seller order per seller.', show: ['sellers', 'seller_orders'], para: 0,
          fx: [{ grow: 'seller_orders' }, { draw: ['sellers', 'seller_orders'], at: 400 }] },
        { say: 'Each line points at its seller order.', show: ['seller_orders', 'order_lines'], para: 0,
          fx: [{ draw: ['seller_orders', 'order_lines'] }, { pulse: 'order_lines.seller_order_id', at: 500 }] },
        { say: 'O1001 splits: NorthPeak ships the tees, we ship the bottle.', show: ['O1001, split by seller', 'each seller ships'], para: 1,
          fx: [{ sweep: ['#so-1', '#so-2'] }, { pulse: 'each seller ships', at: 800 }] },
        { say: 'GMV stays $55.00; our revenue is $15.00 plus 15% of $40.00, which is $21.00.', show: ['O1001, split by seller', 'GMV $55.00', 'our revenue $21.00'], para: 2,
          fx: [{ pulse: '#gmv-tot' }, { pulse: '#ours-tot', tone: 'good', at: 400 }, { pulse: 'our revenue $21.00', at: 800 }] },
        { say: 'The facts gain seller_key and the take rate at the time of sale.', show: ['facts gain seller_key'], para: 2,
          fx: [{ pulse: 'facts gain seller_key', tone: 'good' }] },
      ],
      scene: { view: 'market', note: 'Sellers and seller orders: O1001 splits into SO-1 (NorthPeak) and SO-2 (first party).' },
    },

    { // 8 — INSIGHT / follow-up quiz
      chapter: 'insight', short: 'Follow-ups',
      title: 'The follow-up round',
      body: [
        `With the model on the board, the interviewer fires short follow-ups to see whether it holds. Answer each one from a table you drew: name the table, the column and the grain that handle it.`,
        `Try the practice set below before reading the recap. Each question is one an interviewer asks about this exact model.`,
      ],
      callout: { kind: 'tip', text: 'A good follow-up answer points at the board: “that’s a new row in fct_refunds”, “that’s the fx_to_usd stored on the order”.' },
      aside: [
        { kind: 'interview', text: `Follow-ups test whether your model is consistent, not whether you can recite. If one breaks the model, say so and amend it out loud; that is a strong signal, not a weak one.` },
      ],
      quiz: [
        {
          q: `Ada returns <b>one</b> of the two tees on line L1 (2 × $20.00). How should the model record it?`,
          answer: 2,
          options: [
            { text: 'Change L1’s qty to 1 and reload that day’s GMV', why: 'That rewrites history: 3 March GMV silently drops, and nothing records when or why the money came back.' },
            { text: 'Mark the whole of O1001 as refunded and returned', why: 'Over-refunds by $35.00: the bottle and the other tee were kept. Refunds belong at the line level.' },
            { text: 'Add a refund row for line 1: qty 1, $20.00, dated the refund day', why: 'Right. Refunds are their own facts, at line grain, with their own date. L1 stays as sold, and net revenue subtracts $20.00.' },
            { text: 'Delete L1 and insert a new line with qty 1 instead', why: 'Deleting the sold line loses what was paid and when, and breaks any shipment_items that point at it.' },
          ],
        },
        {
          q: `Cleo’s order O1004 is €28.00. Finance wants it in USD on the GMV dashboard. Which exchange rate?`,
          answer: 0,
          options: [
            { text: 'The rate stored on the order when it was placed (1.08)', why: 'Right. That is the agreed definition, and a stored rate makes $30.24 reproducible: re-running the query next year gives the same answer.' },
            { text: 'Today’s rate, looked up when the dashboard runs', why: 'Then 4 March’s GMV changes every day with the currency market, and nobody can reconcile last month’s report.' },
            { text: 'No conversion: show the EUR and USD totals side by side', why: 'Useful as extra detail, but GMV is one number in USD. Without a conversion the total cannot be computed.' },
            { text: 'Convert at the rate on the day the money settles in the bank', why: 'That is a treasury view of cash. GMV measures demand on the order date, and settlement may come days later.' },
          ],
        },
        {
          q: `Why not compute GMV from the <code>payments</code> table instead of from order lines?`,
          answer: 3,
          options: [
            { text: 'Payments have no date, so they cannot be grouped by day', why: 'Payments do have timestamps. The problem is what a payment row means, not whether it has a date.' },
            { text: 'Payments are stored in minor units, which SQL cannot sum', why: 'Order lines use minor units too, and integers sum perfectly. Units are not the issue.' },
            { text: 'Payments are written by another team, so they are less reliable', why: 'Ownership is not the reason. Even perfect payment data measures something other than GMV.' },
            { text: 'Payments are cash events: split, retried, partly captured, not per product', why: 'Right. Payments measure cash movements. GMV is defined on lines at the price paid, which also lets you break it down by product and category.' },
          ],
        },
        {
          q: `On Thursday 5 March the dashboard showed net revenue of $115.00 for 3 March. On Saturday 7 March it shows $70.00. Is that a bug?`,
          answer: 1,
          options: [
            { text: 'Yes: a past day must never change, so the refund load is broken', why: 'That is only true if refunds are dated by refund date. With order-date attribution, a late refund correctly restates the day the order was placed.' },
            { text: 'No: refunds count against the order date, and R1 arrived on 6 March', why: 'Right. Net revenue by order date restates when refunds arrive. If stakeholders need closed days to stay fixed, report refunds on the refund date instead.' },
            { text: 'Yes: refunds should never change a net revenue figure', why: 'Net revenue is defined as GMV minus refunds. Ignoring refunds would make it the same as GMV.' },
            { text: 'No: the exchange rate changed between Thursday and Saturday', why: 'Both 3 March orders are in USD, and rates are stored on the order, so they never change after the fact.' },
          ],
        },
      ],
      metrics: { ecOrders: 4, ecGmv: '$115.00 · 3 Mar', grain: 'order line', anomalies: 0 },
      beats: [
        { say: 'The interviewer starts the follow-up round.', show: ['follow-up round'], para: 0,
          fx: [{ pulse: 'follow-up round' }] },
        { say: 'A partial return: one tee from a line of two.', show: ['one of the two tees'], para: 0,
          fx: [{ pulse: 'one of the two tees' }] },
        { say: 'Currencies: which exchange rate turns euros into GMV?', show: ['GMV in EUR'], para: 0,
          fx: [{ pulse: 'GMV in EUR' }] },
        { say: 'Payments versus lines, and why last week’s net revenue moved.', show: ['why not compute GMV', 'last week'], para: 1,
          fx: [{ pulse: 'why not compute GMV' }, { pulse: 'last week', at: 500 }] },
      ],
      scene: { view: 'drill', note: 'Four follow-up questions on the e-commerce model.' },
    },

    { // 9 — RECAP / rubric
      chapter: 'recap', short: 'Rubric',
      title: 'What a strong answer showed',
      body: [
        `The model: <b>orders</b> and <b>order lines</b> with the price copied at checkout, payments and shipments hanging off the order, shipment items for the N:M, refunds per line. In the warehouse, a <b>transaction fact at order-line grain</b> with amounts converted once to USD, a <b>separate refunds fact</b>, and an SCD2 product dimension. GMV 3 March $115.00, net $70.00; repeat rate 33.3%.`,
        `The three mistakes candidates make on this prompt: (1) an <code>orders</code> table with a total and no lines, or prices looked up from the catalogue; (2) joining facts of different grains (shipments, several refunds per line) and double counting; (3) leaving “revenue” undefined, or adding euros to dollars. Then the curveballs: split the hot inventory row; add seller orders without changing the grain.`,
      ],
      callout: { kind: 'insight', text: 'Grain first, prices captured, refunds separate, currencies converted once. The rest is SQL.' },
      aside: [
        { kind: 'interview', text: `Interviewers score signals: scoping questions, a stated grain, correct cardinalities, SQL that runs on the tables you drew, and calm handling of a changed requirement. A missed detail costs less than an unstated assumption.` },
        { kind: 'tryit', text: `Redo the round in 35 minutes from a blank page: 5 minutes of questions, 10 for the OLTP tables, 5 for the star, 10 for the two queries, 5 for the curveballs. Then compare your tables with the ones here.` },
      ],
      metrics: { ecOrders: 4, ecGmv: '$115.00 · 3 Mar', grain: 'order line', anomalies: 0 },
      beats: [
        { say: 'A strong answer starts by asking what revenue means…', show: ['strong answer'], para: 0,
          fx: [{ sweep: ['asks what “revenue” means', 'order-line grain', 'refunds as their own facts', 'names the double-count'] }] },
        { say: '…a weak one jumps to tables and double counts through shipments.', show: ['weak answer'], para: 1,
          fx: [{ sweep: ['jumps to tables', 'orders table with a total', 'GMV joined through shipments', 'sums EUR and USD'] }, { cross: 'GMV joined through shipments', at: 1200 }] },
        { say: 'The numbers to remember: GMV $115.00, net $70.00, repeat rate 33.3%.', show: ['3 Mar: GMV $115.00'], para: 0,
          fx: [{ pulse: '3 Mar: GMV $115.00', tone: 'good' }] },
        { say: 'And the curveballs: split the hot row; add seller orders, keep the grain.', show: ['flash sale: split the hot row'], para: 1,
          fx: [{ pulse: 'flash sale: split the hot row' }] },
      ],
      scene: { view: 'recap', note: 'Strong and weak signals for the e-commerce case, the key numbers and the curveballs.' },
    },
  ],
};
