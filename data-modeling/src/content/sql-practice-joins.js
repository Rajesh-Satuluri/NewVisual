/* content/sql-practice-joins.js — "SQL Practice: Joins & Aggregates", as DATA.
   A hands-on lab: every step carries one or more tasks (lab-tasks.js) that run
   the learner's SQL on SQLite in the browser against one small shop —
   customers, orders, order_items, products, refunds and a landing copy
   orders_raw — and compare the result with the reference answer. The traps
   are planted in the data: a guest order with a NULL customer_id, two
   customers with no orders, a cancelled and a pending order, multi-item
   orders, a product with no category, an order refunded twice, and a
   reloaded order. Theory lives in the linked lessons; this lab is practice.
   Drawn by db/sql-practice-joins-scene.js. */

const SETUP = `
CREATE TABLE customers (customer_id INTEGER PRIMARY KEY, name TEXT, city TEXT, signup_date TEXT, referred_by INTEGER);
INSERT INTO customers VALUES
 (1,'Ana','Lisbon','2026-01-05',NULL),(2,'Ben','Porto','2026-01-12',1),(3,'Caro','Lisbon','2026-01-20',1),
 (4,'Dev','Madrid','2026-02-02',2),(5,'Eli','Porto','2026-02-10',NULL),(6,'Fay','Madrid','2026-02-15',3),
 (7,'Gus','Lisbon','2026-02-20',NULL),(8,'Hal','Porto','2026-03-01',5);
CREATE TABLE orders (order_id INTEGER PRIMARY KEY, customer_id INTEGER, ordered_at TEXT, status TEXT, amount NUMERIC);
INSERT INTO orders VALUES
 (101,1,'2026-03-02 09:15:00','paid',64),(102,1,'2026-03-02 17:40:00','paid',64),(103,2,'2026-03-03 11:05:00','paid',32),
 (104,2,'2026-03-05 10:00:00','cancelled',45),(105,3,'2026-03-07 18:40:00','paid',80),(106,4,'2026-03-08 08:30:00','paid',37),
 (107,5,'2026-03-09 13:20:00','paid',36),(108,6,'2026-03-10 16:00:00','pending',32),(109,NULL,'2026-03-11 12:00:00','paid',25);
CREATE TABLE products (product_id INTEGER PRIMARY KEY, name TEXT, category TEXT, price NUMERIC);
INSERT INTO products VALUES (1,'Notebook','Stationery',12),(2,'Pen','Stationery',3),(3,'Mug','Kitchen',20),
 (4,'Teapot','Kitchen',32),(5,'Gift card',NULL,25),(6,'Lamp','Home',40);
CREATE TABLE order_items (order_id INTEGER, product_id INTEGER, qty INTEGER, unit_price NUMERIC);
INSERT INTO order_items VALUES (101,1,2,12),(101,6,1,40),(102,3,1,20),(102,1,1,12),(102,4,1,32),(103,4,1,32),
 (104,5,1,25),(104,3,1,20),(105,3,2,20),(105,6,1,40),(106,5,1,25),(106,1,1,12),(107,1,3,12),(108,4,1,32),(109,5,1,25);
CREATE TABLE refunds (refund_id INTEGER PRIMARY KEY, order_id INTEGER, refunded_at TEXT, amount NUMERIC);
INSERT INTO refunds VALUES (1,101,'2026-03-04',12),(2,101,'2026-03-05',12),(3,105,'2026-03-09',20),(4,106,'2026-03-10',25);
CREATE TABLE orders_raw (order_id INTEGER, customer_id INTEGER, ordered_at TEXT, status TEXT, amount NUMERIC, loaded_at TEXT);
INSERT INTO orders_raw SELECT order_id, customer_id, ordered_at, status, amount, '2026-03-12 02:00:00' FROM orders;
INSERT INTO orders_raw VALUES (106,4,'2026-03-08 08:30:00','paid',37,'2026-03-12 02:05:00');
`;

const L = (slug, text) => `<a href="#/${slug}">${text}</a>`;

export const sqlPracticeJoinsLesson = {
  id: 'sql-practice-joins',
  title: 'SQL Practice: Joins & Aggregates',
  group: 'Interactive Labs',
  summary: 'Hands-on: write the join and aggregate queries product-company interviews ask, on one small shop, and run them in the browser. Each task is built around a trap planted in the data: a timestamp that BETWEEN misses, a LEFT JOIN undone by WHERE, NOT IN against a NULL, COUNT(*) over empty rows, fan-out from a child table, a broken pivot, a self-join in the wrong direction, a reloaded row, and a NULL category.',
  minutes: 35,
  level: 'intermediate',
  metrics: ['rows', 'outRows', 'pjPattern', 'pjTrap'],
  legend: [],
  goals: [
    { text: 'Filter dates and timestamps with half-open ranges', step: 0 },
    { text: 'Keep every row of a LEFT JOIN: conditions on the optional side go in ON', step: 1 },
    { text: 'Anti-joins with NOT EXISTS, and why NOT IN fails on a NULL', step: 2 },
    { text: 'WHERE filters rows, HAVING filters groups', step: 3 },
    { text: 'COUNT(*), COUNT(column) and COUNT(DISTINCT) after a join', step: 4 },
    { text: 'Avoid fan-out: aggregate the child table before joining', step: 5 },
    { text: 'Pivot with conditional aggregation', step: 6 },
    { text: 'Self-joins: referrals, in the right direction, with zeros', step: 7 },
    { text: 'Deduplicate by key with ROW_NUMBER before summing', step: 8 },
    { text: 'Solve a full interview question and its follow-up', step: 9 },
  ],

  check: {
    q: `You report net revenue per customer with <code>orders JOIN customers LEFT JOIN refunds ON r.order_id = o.order_id</code> and <code>SUM(o.amount)</code> as gross. Ana placed two paid orders of 64, and order 101 was refunded twice (12 + 12). Her gross shows <b>192</b> instead of 128. What happened?`,
    answer: 2,
    options: [
      { text: 'The LEFT JOIN turned into an inner join because of a filter in WHERE', why: 'A filter in WHERE can drop rows, which would lower totals or hide customers. It cannot make a total larger than the sum of her orders.' },
      { text: 'Guest order 109, whose customer_id is NULL, was attributed to Ana', why: 'An inner join on customer_id never matches a NULL, so the guest order joins nobody. And it is 25, which does not explain the extra 64.' },
      { text: 'Order 101 matched two refund rows, so its 64 was summed twice', why: 'Right. Refunds is a child of orders: each refund row repeats its order. 64 × 2 + 64 = 192. Sum refunds per order first, then LEFT JOIN.' },
      { text: 'SUM over a LEFT JOIN counts the NULL refund rows as extra orders', why: 'SUM skips NULLs and a LEFT JOIN adds one row per unmatched order, not extra ones. Order 102 has no refund and is counted once.' },
    ],
  },

  steps: [
    { // 0 — SETUP / the shop, SQLite dialect, warm-up on dates
      chapter: 'setup', short: 'Warm-up',
      title: 'The shop, and a warm-up on dates',
      body: [
        `This lab is practice, not theory. Each step asks one question about a small online shop and gives you an editor that runs your query in the browser and compares its result with a reference answer (column names don't matter, values do). The concepts have their own lessons: ${L('relationships-cardinality', 'Relationships &amp; Cardinality')} for one-to-many joins, ${L('null-semantics', 'Null Semantics')} for three-valued logic, ${L('grain', 'Declaring the Grain')} for fan-out. Here you write the queries interviewers build on them.`,
        `The shop has six tables. <code>customers</code>: 8 people, and Gus and Hal never order. <code>orders</code>: 9 orders; 104 is cancelled, 108 pending, and 109 is a guest checkout whose <code>customer_id</code> is NULL. <code>order_items</code> (15 rows), <code>products</code> (6; the gift card has no category, the pen never sells), <code>refunds</code> (4; order 101 has two), and <code>orders_raw</code>, a landing copy of orders where a retry loaded 106 twice. Every task runs on these rows, so numbers carry over from step to step. Click a table name on any task card to peek at it.`,
        `The editor speaks the <b>SQLite dialect</b>. Dates are TEXT such as <code>'2026-03-07 18:40:00'</code>; use <code>date()</code> and <code>strftime()</code>, not <code>DATE_TRUNC</code> or <code>INTERVAL</code>. First trap: <code>BETWEEN '2026-03-01' AND '2026-03-07'</code> compares strings, and <code>'2026-03-07 18:40:00'</code> sorts <em>after</em> <code>'2026-03-07'</code>, so order 105 falls out. A half-open range, <code>&gt;= '2026-03-01' AND &lt; '2026-03-08'</code>, is right for dates and timestamps in every engine.`,
      ],
      callout: { kind: 'tip', text: 'Ranges on time: inclusive start, exclusive end, the day after the last day you want. It works whether the column holds dates or timestamps.' },
      aside: [
        { kind: 'gotcha', text: `Postgres gets the same answer for a different reason: on a <code>timestamp</code> column, <code>BETWEEN '2026-03-01' AND '2026-03-07'</code> casts the upper bound to <code>2026-03-07 00:00:00</code>, so everything later on the 7th is lost. A half-open range also keeps an index on <code>ordered_at</code> usable, which wrapping the column in <code>date(ordered_at)</code> may not.` },
        { kind: 'interview', text: `Before writing a date filter, a strong candidate asks two questions out loud: is the column a date or a timestamp, and in which time zone are "the first seven days of March"? Interviewers notice when you ask them, and when you don't.` },
      ],
      metrics: { rows: 9, outRows: 5, pjPattern: 'half-open range', pjTrap: 'BETWEEN on time' },
      beats: [
        { say: 'One small shop, six tables. Every task in this lab runs on these same rows.', show: ['the shop'], para: 0,
          fx: [{ sweep: ['#t-cust', '#t-ord', '#t-items', '#t-prod', '#t-ref', '#t-raw'] }] },
        { say: 'Nine orders: 104 was cancelled, 108 is pending, and 109 is a guest with no customer.', show: ['orders', 'the shop'], para: 1,
          fx: [{ pulse: '#o104', tone: 'bad' }, { pulse: '#o108', at: 500 }, { pulse: '#o109', at: 1000 }] },
        { say: 'BETWEEN with a bare date compares text, and 18:40 on 7 March sorts after the bare date.', show: ['orders', 'stops at 00:00'], para: 2,
          fx: [{ pulse: '#o105', tone: 'bad' }, { cross: '#o105', at: 500 }, { pulse: 'stops at 00:00', tone: 'bad', at: 900 }] },
        { say: 'Half-open: from 1 March, up to but not including 8 March. Order 105 is back in.', show: ['orders', 'first week of March', 'half-open'], para: 2,
          fx: [{ fly: ['first week of March', '#o105'], kind: 'read', label: '< 03-08', side: 'down' }, { pulse: '#o105', tone: 'good', at: 900 }, { pulse: 'half-open', tone: 'good', at: 1000 }] },
      ],
      scene: { view: 'warmup', note: 'Six tables, one shop. BETWEEN … AND \'2026-03-07\' misses order 105 at 18:40 on the 7th; >= 03-01 AND < 03-08 keeps it.' },
      task: {
        kind: 'sql', title: 'Orders in the first week of March',
        prompt: `List every order placed from 1 to 7 March 2026 inclusive, whatever its status. One row per order, columns <code>order_id, ordered_at</code>.`,
        setup: SETUP, tables: ['orders'],
        starter: `SELECT order_id, ordered_at\nFROM orders\nWHERE ordered_at BETWEEN '2026-03-01' AND '2026-03-07';`,
        solution: `SELECT order_id, ordered_at\nFROM orders\nWHERE ordered_at >= '2026-03-01'\n  AND ordered_at <  '2026-03-08';`,
        hints: [
          'Run the starter and compare it with the <code>orders</code> table: which order placed on 7 March is missing?',
          `<code>'2026-03-07 18:40:00'</code> is a longer string than <code>'2026-03-07'</code> with the same start, so it sorts after it.`,
          `Use <code>ordered_at &gt;= '2026-03-01' AND ordered_at &lt; '2026-03-08'</code>.`,
        ],
        explain: `The trap: <code>BETWEEN … AND '2026-03-07'</code> ends at the very start of 7 March, so order 105 (18:40 that day) is lost. A half-open range is correct for dates and timestamps alike.`,
      },
    },

    { // 1 — LEFT JOIN with the condition in ON
      chapter: 'technique', short: 'LEFT JOIN',
      title: 'Keep every customer: the filter goes in ON',
      body: [
        `"Paid orders and paid revenue for every customer, including customers with none" is the most common join question, and the most often wrong. Start from <code>customers</code>, because every customer must appear, and <code>LEFT JOIN orders</code>: a customer with no match keeps one row with NULLs on the orders side.`,
        `Now add "paid only". Put <code>o.status = 'paid'</code> in <code>WHERE</code> and Fay, Gus and Hal disappear: Gus's and Hal's status is NULL, Fay's is 'pending', the test is not TRUE, and the rows go. The LEFT JOIN has quietly become an inner join. Put the condition in <code>ON</code> instead: there it only decides which orders match, and a customer with no paid order still keeps a row of NULLs.`,
        `Then count and sum the right thing. <code>COUNT(o.order_id)</code> counts matched orders, 0 for Fay; <code>COUNT(*)</code> counts rows, 1 for Fay. <code>SUM</code> over nothing is NULL, not 0, so write <code>COALESCE(SUM(o.amount), 0)</code>. Expect 8 rows, one per customer.`,
      ],
      callout: { kind: 'warn', text: 'A condition on the optional side of a LEFT JOIN belongs in ON. In WHERE it removes exactly the rows the LEFT JOIN was there to keep.' },
      aside: [
        { kind: 'gotcha', text: `<code>WHERE o.status = 'paid' OR o.order_id IS NULL</code> looks like a patch and still loses Fay: her pending order 108 <em>did</em> match, so her row is neither paid nor NULL. Only moving the condition into <code>ON</code> keeps her.` },
        { kind: 'interview', text: `Say the expected row count before you run anything: "one row per customer, so 8". Interviewers ask "how many rows does this return?" precisely to see whether you know a WHERE on the right-hand table changed it.` },
      ],
      metrics: { rows: 17, outRows: 8, pjPattern: 'LEFT JOIN … ON', pjTrap: 'filter in WHERE' },
      beats: [
        { say: 'Start from customers: all eight must appear in the answer.', show: ['customers'], para: 0,
          fx: [{ sweep: ['#c-Ana', '#c-Ben', '#c-Caro', '#c-Dev', '#c-Eli', '#c-Fay', '#c-Gus', '#c-Hal'] }] },
        { say: 'LEFT JOIN orders: Ana matches 101 and 102; Gus and Hal match nothing and keep a row of NULLs.', show: ['customers', 'orders'], para: 0,
          fx: [{ fly: ['#c-Ana', '#o101'], kind: 'read', label: 'id 1' }, { fly: ['#c-Ana', '#o102'], kind: 'read', at: 400 }, { pulse: ['#c-Gus', '#c-Hal'], at: 1000 }] },
        { say: 'Filter status in WHERE and the NULL rows fail the test: Fay, Gus and Hal are gone.', show: ['customers', 'drops Fay'], para: 1,
          fx: [{ cross: '#c-Fay' }, { cross: '#c-Gus', at: 250 }, { cross: '#c-Hal', at: 500 }, { pulse: 'drops Fay', tone: 'bad', at: 900 }] },
        { say: 'Move it into ON: it only decides which orders match, so every customer keeps a row.', show: ['condition in ON', 'paid per customer'], para: 1,
          fx: [{ pulse: 'condition in ON' }, { fly: ['condition in ON', 'paid per customer'], kind: 'read', label: 'paid only', side: 'up', at: 500 }] },
        { say: 'COUNT(o.order_id) gives 0 for Fay, Gus and Hal, and COALESCE turns their empty SUM into 0.', show: ['paid per customer', 'COALESCE'], para: 2,
          fx: [{ sweep: ['#r-Fay', '#r-Gus', '#r-Hal'] }, { tag: ['#r-Hal', '0, not NULL'], tone: 'good', at: 900 }] },
      ],
      scene: { view: 'leftjoin', note: 'customers LEFT JOIN orders ON … AND status = \'paid\': 8 rows, Fay, Gus and Hal with 0 paid orders and 0 revenue.' },
      task: {
        kind: 'sql', title: 'Paid orders per customer',
        prompt: `One row per customer (all 8), columns <code>name, paid_orders, paid_revenue</code>: the number of their <b>paid</b> orders and the sum of those orders' <code>amount</code>, with 0 (not NULL) for customers who have none.`,
        setup: SETUP, tables: ['customers', 'orders'],
        starter: `SELECT c.name, COUNT(*) AS paid_orders, SUM(o.amount) AS paid_revenue\nFROM customers c\nLEFT JOIN orders o ON o.customer_id = c.customer_id\nWHERE o.status = 'paid'\nGROUP BY c.customer_id, c.name;`,
        solution: `SELECT c.name,\n       COUNT(o.order_id) AS paid_orders,\n       COALESCE(SUM(o.amount), 0) AS paid_revenue\nFROM customers c\nLEFT JOIN orders o\n  ON o.customer_id = c.customer_id\n AND o.status = 'paid'\nGROUP BY c.customer_id, c.name;`,
        hints: [
          'The starter returns 5 rows. Which customers are missing, and what is their <code>o.status</code> after the LEFT JOIN?',
          `Move <code>o.status = 'paid'</code> from <code>WHERE</code> into the <code>ON</code> clause.`,
          '<code>COUNT(*)</code> counts the NULL row as 1: count <code>o.order_id</code> instead, and wrap the SUM in <code>COALESCE(…, 0)</code>.',
        ],
        explain: `The trap: a WHERE on the orders side turns the LEFT JOIN into an inner join and drops Fay, Gus and Hal. In ON the filter only chooses matches. <code>COUNT(o.order_id)</code> and <code>COALESCE</code> then turn "no match" into 0.`,
      },
    },

    { // 2 — anti-join: NOT EXISTS vs NOT IN
      chapter: 'technique', short: 'Anti-join',
      title: 'Who never paid? NOT EXISTS, not NOT IN',
      body: [
        `"Customers who have never placed a paid order" is an <span class="term">anti-join</span>: keep the rows of one table that have no match in another. The obvious <code>WHERE customer_id NOT IN (SELECT customer_id FROM orders WHERE status = 'paid')</code> returns <b>zero rows</b> on this data. No error, just nothing.`,
        `The culprit is guest order 109, whose <code>customer_id</code> is NULL. <code>6 NOT IN (1, 2, 3, 4, 5, NULL)</code> means <code>6 &lt;&gt; 1 AND … AND 6 &lt;&gt; NULL</code>, and <code>6 &lt;&gt; NULL</code> is UNKNOWN, so the whole test can never be TRUE (three-valued logic, see ${L('null-semantics', 'Null Semantics')}). One NULL in the subquery empties the result for everyone.`,
        `<code>NOT EXISTS</code> asks, per customer, "is there a paid order with my id?", and a NULL id simply matches nobody, so Fay, Gus and Hal come back. <code>LEFT JOIN orders o ON … AND o.status = 'paid' WHERE o.order_id IS NULL</code> gives the same answer; test IS NULL on a column that is never NULL in a real match, such as the key.`,
      ],
      callout: { kind: 'insight', text: 'NOT IN against a nullable column is a bug waiting for its first NULL. Write anti-joins as NOT EXISTS or LEFT JOIN … IS NULL.' },
      aside: [
        { kind: 'practice', text: `Postgres plans <code>NOT EXISTS</code> and <code>LEFT JOIN … IS NULL</code> as the same anti-join. It cannot do that for <code>NOT IN</code> over a nullable column, because the NULL changes the meaning, so NOT IN is often slower as well as wrong.` },
        { kind: 'interview', text: `Interviewers plant the NULL on purpose (a guest checkout, a deleted user) and wait. Naming the NULL trap unprompted, and choosing NOT EXISTS for that reason, is a clear signal of seniority.` },
      ],
      metrics: { rows: 17, outRows: 3, pjPattern: 'NOT EXISTS', pjTrap: 'NOT IN + NULL' },
      beats: [
        { say: 'Paid orders carry five customer ids, and one NULL: guest order 109.', show: ['paid orders'], para: 0,
          fx: [{ sweep: ['#p101', '#p102', '#p103', '#p105', '#p106', '#p107', '#p109'] }, { tag: ['#p109', 'NULL'], tone: 'bad', at: 1200 }] },
        { say: 'NOT IN compares Fay’s id 6 with every value; 6 <> NULL is UNKNOWN, so the test is never TRUE.', show: ['customers', 'paid orders', 'NOT IN'], para: 1,
          fx: [{ fly: ['#c-Fay', '#p109'], kind: 'bad', label: '6 <> NULL' }, { pulse: 'NOT IN', tone: 'bad', at: 900 }] },
        { say: 'So NOT IN returns nothing at all: no error, zero rows.', show: ['NOT IN', '0 rows'], para: 1,
          fx: [{ cross: 'NOT IN' }, { pulse: '0 rows', tone: 'bad', at: 600 }] },
        { say: 'NOT EXISTS asks each customer whether a paid order with their id exists. The NULL matches nobody.', show: ['NOT EXISTS', 'customers', 'paid orders'], para: 2,
          fx: [{ sweep: ['#c-Fay', '#c-Gus', '#c-Hal'] }, { fly: ['NOT EXISTS', 'never paid'], kind: 'read', label: '3 rows', side: 'left', at: 900 }] },
        { say: 'Fay (pending only), Gus and Hal never paid. LEFT JOIN … IS NULL finds the same three.', show: ['never paid', '3 rows', 'IS NULL'], para: 2,
          fx: [{ sweep: ['#n-Fay', '#n-Gus', '#n-Hal'] }, { pulse: 'IS NULL', tone: 'good', at: 900 }] },
      ],
      scene: { view: 'antijoin', note: 'Guest order 109 has customer_id NULL, so NOT IN returns nothing; NOT EXISTS returns Fay, Gus and Hal.' },
      task: [
        {
          kind: 'sql', title: 'Customers who never paid',
          prompt: `Customers with no <b>paid</b> order. One row per customer, columns <code>customer_id, name</code>.`,
          setup: SETUP, tables: ['customers', 'orders'],
          starter: `SELECT customer_id, name\nFROM customers\nWHERE customer_id NOT IN (\n  SELECT customer_id FROM orders WHERE status = 'paid');`,
          solution: `SELECT c.customer_id, c.name\nFROM customers c\nWHERE NOT EXISTS (\n  SELECT 1 FROM orders o\n  WHERE o.customer_id = c.customer_id\n    AND o.status = 'paid');`,
          hints: [
            'Run the subquery on its own. Is there a NULL among the ids it returns?',
            '<code>x NOT IN (…, NULL)</code> is never TRUE. Ask "does a matching paid order exist?" instead.',
            'Use <code>WHERE NOT EXISTS (SELECT 1 FROM orders o WHERE o.customer_id = c.customer_id AND o.status = \'paid\')</code>.',
          ],
          explain: `The trap: guest order 109's NULL <code>customer_id</code> makes <code>NOT IN</code> UNKNOWN for everyone, so it returns no rows. <code>NOT EXISTS</code> (or <code>LEFT JOIN … WHERE o.order_id IS NULL</code>) is immune to it: Fay, Gus and Hal.`,
        },
        {
          kind: 'pick', title: 'Which anti-joins are safe?',
          prompt: 'On this data, which queries return exactly Fay, Gus and Hal (customers with no paid order)?',
          options: [
            { text: `<code>WHERE NOT EXISTS (SELECT 1 FROM orders o WHERE o.customer_id = c.customer_id AND o.status = 'paid')</code>`, ok: true, why: 'Correlated NOT EXISTS: a NULL id matches nobody and changes nothing.' },
            { text: `<code>LEFT JOIN orders o ON o.customer_id = c.customer_id AND o.status = 'paid' WHERE o.order_id IS NULL</code>`, ok: true, why: 'The paid filter is in ON, so customers without a paid order keep a NULL row, and the IS NULL test keeps exactly those.' },
            { text: `<code>WHERE customer_id NOT IN (SELECT customer_id FROM orders WHERE status = 'paid' AND customer_id IS NOT NULL)</code>`, ok: true, why: 'Removing the NULL from the list makes NOT IN behave. It works, but it is fragile: the next person may drop the IS NOT NULL.' },
            { text: `<code>WHERE customer_id NOT IN (SELECT customer_id FROM orders WHERE status = 'paid')</code>`, ok: false, why: 'Guest order 109 puts a NULL in the list, so NOT IN is never TRUE and the query returns zero rows.' },
            { text: `<code>LEFT JOIN orders o ON o.customer_id = c.customer_id WHERE o.status &lt;&gt; 'paid' OR o.order_id IS NULL</code>`, ok: false, why: 'This keeps any customer with a non-paid order, so Ben (cancelled 104) comes back too, although he has a paid order.' },
          ],
          explain: 'NOT EXISTS and LEFT JOIN … IS NULL are the robust anti-joins. NOT IN is only safe when the list provably has no NULLs.',
        },
      ],
    },

    { // 3 — WHERE vs HAVING
      chapter: 'technique', short: 'HAVING',
      title: 'WHERE filters rows, HAVING filters groups',
      body: [
        `"Customers whose paid revenue is at least 75." Two filters hide in that sentence, and they run at different moments. "Paid" is a property of each order row, so it goes in <code>WHERE</code>, which runs before <code>GROUP BY</code>. "At least 75" is a property of a customer's <em>total</em>, which exists only after grouping, so it goes in <code>HAVING</code>.`,
        `Swap them and you get two different wrong answers. <code>WHERE o.amount &gt;= 75</code> tests each order: Ana's two 64s both fail, so the customer who spent 128 vanishes and only Caro's single 80 survives. Drop the status filter and Ben's cancelled 45 joins his paid 32 to make 77, and he passes.`,
        `The logical order is FROM and JOIN, WHERE, GROUP BY, HAVING, SELECT, ORDER BY. That is why standard SQL makes you repeat <code>SUM(o.amount)</code> in HAVING rather than use the alias: Postgres rejects the alias there, SQLite accepts it. ORDER BY runs last, so it can always use the alias.`,
      ],
      callout: { kind: 'tip', text: 'Ask of each condition: is it about one row, or about a group? Rows: WHERE. Groups: HAVING.' },
      aside: [
        { kind: 'practice', text: `<code>GROUP BY order_id HAVING COUNT(*) &gt; 1</code> is the standard duplicate finder: run it on any key you believe is unique before you trust a join on it. You will use it on <code>orders_raw</code> in step 8.` },
        { kind: 'interview', text: `A common variant: "users with more than 3 orders in their first week". The time window is a row condition (in WHERE or the join), the "more than 3" is a group condition (HAVING). Saying which is which while you write is what the interviewer is listening for.` },
      ],
      metrics: { rows: 8, outRows: 2, pjPattern: 'GROUP BY + HAVING', pjTrap: 'per-row filter' },
      beats: [
        { say: 'Orders by customer: Ana has two paid 64s; Ben a paid 32 and a cancelled 45.', show: ['orders by customer'], para: 0,
          fx: [{ sweep: ['#o101', '#o102'] }, { sweep: ['#o103', '#o104'], at: 900 }] },
        { say: 'WHERE status = paid runs first and removes the cancelled row before any total exists.', show: ['orders by customer', 'big spenders'], para: 0,
          fx: [{ pulse: "big spenders.where o.status = 'paid'" }, { cross: '#o104', at: 500 }] },
        { say: 'HAVING tests each total after grouping: Ana’s 128 and Caro’s 80 pass.', show: ['big spenders', 'paid_revenue ≥ 75', 'orders by customer'], para: 0,
          fx: [{ pulse: 'big spenders.having sum(o.amount) >= 75' }, { fly: ['#o102', '#h-Ana'], kind: 'compact', label: '64 + 64', at: 500 }] },
        { say: 'Filter the amount in WHERE instead and each 64 fails on its own: only Caro is left.', show: ['orders by customer', 'only Caro'], para: 1,
          fx: [{ cross: '#o101' }, { cross: '#o102', at: 300 }, { pulse: 'only Caro', tone: 'bad', at: 800 }] },
        { say: 'Forget the status filter and Ben’s cancelled 45 lifts him to 77.', show: ['orders by customer', 'Ben 77'], para: 1,
          fx: [{ fly: ['#o104', 'Ben 77'], kind: 'bad', label: '+45' }, { pulse: 'Ben 77', tone: 'bad', at: 900 }] },
      ],
      scene: { view: 'having', note: 'WHERE status = \'paid\' filters rows; HAVING SUM(amount) >= 75 filters groups: Ana 128, Caro 80.' },
      task: {
        kind: 'sql', title: 'Big spenders',
        prompt: `Customers whose total <b>paid</b> revenue is at least 75. One row per customer, columns <code>name, paid_revenue</code>, ordered by <code>paid_revenue</code> descending.`,
        setup: SETUP, tables: ['customers', 'orders'], ordered: true,
        starter: `SELECT c.name, SUM(o.amount) AS paid_revenue\nFROM customers c\nJOIN orders o ON o.customer_id = c.customer_id\nWHERE o.amount >= 75\nGROUP BY c.customer_id, c.name\nORDER BY paid_revenue DESC;`,
        solution: `SELECT c.name, SUM(o.amount) AS paid_revenue\nFROM customers c\nJOIN orders o ON o.customer_id = c.customer_id\nWHERE o.status = 'paid'\nGROUP BY c.customer_id, c.name\nHAVING SUM(o.amount) >= 75\nORDER BY paid_revenue DESC;`,
        hints: [
          'The starter tests each order\'s amount. Ana spent 128 in two orders of 64: is she in the result?',
          'Keep the row condition (<code>status = \'paid\'</code>) in WHERE; move the total condition into <code>HAVING SUM(o.amount) &gt;= 75</code>.',
          'Check Ben: without the status filter his cancelled 45 would push him to 77.',
        ],
        explain: `The trap: <code>WHERE amount &gt;= 75</code> filters single orders, not totals, and loses Ana. HAVING tests the group after GROUP BY. The paid filter stays in WHERE, or Ben's cancelled order sneaks him in at 77.`,
      },
    },

    { // 4 — COUNT(*) vs COUNT(col) vs COUNT(DISTINCT)
      chapter: 'technique', short: 'COUNTs',
      title: 'COUNT(*), COUNT(column), COUNT(DISTINCT)',
      body: [
        `Per city: how many customers live there, how many of them are buyers (at least one paid order), and how many paid orders they placed. One query does it: <code>customers LEFT JOIN orders ON … AND status = 'paid'</code>, grouped by city, with three different COUNTs. After the join, Lisbon has four rows: Ana twice (101, 102), Caro once, and Gus with NULLs.`,
        `<code>COUNT(*)</code> counts rows: 4. <code>COUNT(o.order_id)</code> skips NULLs: 3 paid orders. <code>COUNT(DISTINCT c.customer_id)</code> counts people: 3 customers. <code>COUNT(DISTINCT o.customer_id)</code> counts people who matched a paid order: 2 buyers, because Gus's NULL is skipped and Ana's two rows count once.`,
        `The habit: name what one unit of the answer is ("a customer", "an order"), then count that unit's key, with DISTINCT whenever the join can repeat it. <code>COUNT(*)</code> is right only when one row is exactly one of the things you are counting.`,
      ],
      callout: { kind: 'insight', text: 'COUNT(*) counts rows, COUNT(col) counts non-NULL values, COUNT(DISTINCT col) counts different values. After a join, those are three different numbers.' },
      aside: [
        { kind: 'practice', text: `Exact <code>COUNT(DISTINCT)</code> over billions of rows needs memory for every distinct value. Warehouses offer HyperLogLog-based estimates (<code>APPROX_COUNT_DISTINCT</code> in BigQuery and Snowflake) that trade a small, bounded error for a fixed amount of memory. Fine for dashboards, not for billing.` },
        { kind: 'interview', text: `"How many users ordered?" and "how many orders were placed?" sound alike and need different COUNTs. Clarify the unit first; interviewers often ask both in a row to see whether you switch from <code>COUNT(DISTINCT user_id)</code> to <code>COUNT(order_id)</code>.` },
      ],
      metrics: { rows: 9, outRows: 3, pjPattern: 'COUNT(DISTINCT key)', pjTrap: 'COUNT(*) on NULL rows' },
      beats: [
        { say: 'After the LEFT JOIN, Lisbon has four rows: Ana twice, Caro once, and Gus with a NULL order.', show: ['customers ⟕ paid orders'], para: 0,
          fx: [{ sweep: ['#j0', '#j1', '#j2', '#j3'] }, { pulse: '#j3', at: 1100 }] },
        { say: 'COUNT(*) counts rows, so Gus’s empty row counts too: 4.', show: ['customers ⟕ paid orders', 'Lisbon, four ways', 'counts Gus'], para: 1,
          fx: [{ fly: ['#j3', '#k-star'], kind: 'bad', label: '+1' }, { pulse: 'counts Gus', tone: 'bad', at: 900 }] },
        { say: 'COUNT(o.order_id) skips the NULL: 3 paid orders.', show: ['Lisbon, four ways', 'skips NULLs'], para: 1,
          fx: [{ pulse: '#k-col' }, { pulse: 'skips NULLs', at: 500 }] },
        { say: 'DISTINCT counts people: 3 customers, and 2 buyers once Gus’s NULL is skipped and Ana counts once.', show: ['Lisbon, four ways', 'people, not rows'], para: 1,
          fx: [{ sweep: ['#k-dc', '#k-do'] }, { tag: ['#k-do', 'buyers'], tone: 'good', at: 900 }] },
        { say: 'One row per city, each COUNT counting its own unit.', show: ['per city'], para: 2,
          fx: [{ sweep: ['#pc-Lisbon', '#pc-Madrid', '#pc-Porto'] }, { pulse: '#pc-Lisbon', tone: 'good', at: 1000 }] },
      ],
      scene: { view: 'counts', note: 'Lisbon\'s four joined rows: COUNT(*) 4, COUNT(order_id) 3, COUNT(DISTINCT customer) 3, COUNT(DISTINCT buyer) 2.' },
      task: [
        {
          kind: 'sql', title: 'Customers, buyers and paid orders per city',
          prompt: `One row per city, columns <code>city, customers, buyers, paid_orders</code>: customers living there, how many of them have at least one <b>paid</b> order, and how many paid orders they placed.`,
          setup: SETUP, tables: ['customers', 'orders'],
          starter: `SELECT c.city,\n       COUNT(*) AS customers,\n       COUNT(o.customer_id) AS buyers,\n       COUNT(*) AS paid_orders\nFROM customers c\nLEFT JOIN orders o\n  ON o.customer_id = c.customer_id AND o.status = 'paid'\nGROUP BY c.city;`,
          solution: `SELECT c.city,\n       COUNT(DISTINCT c.customer_id) AS customers,\n       COUNT(DISTINCT o.customer_id) AS buyers,\n       COUNT(o.order_id) AS paid_orders\nFROM customers c\nLEFT JOIN orders o\n  ON o.customer_id = c.customer_id AND o.status = 'paid'\nGROUP BY c.city;`,
          hints: [
            'Lisbon should come out as 3 customers, 2 buyers, 3 paid orders. Which of the starter\'s COUNTs give something else?',
            'Ana appears twice after the join: count customers with <code>DISTINCT</code>.',
            'Gus\'s row has NULL on the orders side: <code>COUNT(o.order_id)</code> skips it, <code>COUNT(*)</code> does not.',
          ],
          explain: `The trap: after a one-to-many LEFT JOIN, <code>COUNT(*)</code> counts both Ana's repeated rows and Gus's empty one. Count the key of the thing you mean: DISTINCT customers, DISTINCT buyers, non-NULL order ids.`,
        },
        {
          kind: 'pick', title: 'Which COUNT says 2 for Lisbon?',
          prompt: `Lisbon's joined rows are (Ana, 101), (Ana, 102), (Caro, 105), (Gus, NULL). Which expressions return <b>2</b>, the number of Lisbon buyers?`,
          options: [
            { text: '<code>COUNT(DISTINCT o.customer_id)</code>', ok: true, why: 'Distinct non-NULL buyer ids: Ana and Caro.' },
            { text: '<code>COUNT(DISTINCT CASE WHEN o.order_id IS NOT NULL THEN c.customer_id END)</code>', ok: true, why: 'Gus\'s row yields NULL, which COUNT skips; Ana\'s two rows give one distinct id. Ana and Caro.' },
            { text: '<code>COUNT(o.customer_id)</code>', ok: false, why: 'Skips Gus\'s NULL but counts Ana twice: 3.' },
            { text: '<code>COUNT(DISTINCT c.customer_id)</code>', ok: false, why: 'The customers side is never NULL, so Gus counts: 3 customers, not 2 buyers.' },
            { text: '<code>COUNT(*)</code>', ok: false, why: 'Counts rows, including Gus\'s row of NULLs: 4.' },
          ],
          explain: 'Buyers are distinct people on the matched side. Anything that counts rows, or counts the customers side, overcounts.',
        },
      ],
    },

    { // 5 — fan-out
      chapter: 'problem', short: 'Fan-out',
      title: 'The fan-out trap: aggregate before you join',
      body: [
        `"Per customer: paid orders, revenue and units bought." Units live in <code>order_items</code>, one row per order and product; revenue lives in <code>orders</code>, one row per order. Join the two, group by customer, and Ana's numbers explode: 5 paid orders and revenue 320, for two orders of 64.`,
        `A one-to-many join repeats the "one" side once per "many" row. Order 101 has two items and 102 has three, so 101's 64 is added twice and 102's three times: 5 × 64 = 320. Units come out right, because qty lives at item grain, but everything taken from <code>orders</code> is multiplied. This is <span class="term">fan-out</span> (see ${L('grain', 'Declaring the Grain')}).`,
        `The fix is to bring the child to the parent's grain first: sum <code>qty</code> per <code>order_id</code> in a CTE, join that (one row per order) to orders, then group by customer. Don't patch it with DISTINCT: <code>COUNT(DISTINCT o.order_id)</code> happens to be right, but <code>SUM(DISTINCT o.amount)</code> adds distinct <em>values</em>, and Ana's two 64s collapse into one.`,
      ],
      callout: { kind: 'warn', text: 'Before joining a child table, ask what grain the join produces. If it is finer than the numbers you are summing, aggregate the child first.' },
      aside: [
        { kind: 'practice', text: `Run <code>SELECT COUNT(*)</code> before and after every join while you build a query. Orders paid by registered customers: 6 rows. Joined to items: 11 rows. If the number grew and you sum an orders column, you have fan-out.` },
        { kind: 'interview', text: `Interviewers love two children on one parent: items <em>and</em> refunds (or shipments). Joining both to orders multiplies twice, items × refunds per order. The answer they want is one CTE per child, each aggregated to one row per order_id, then LEFT JOINs. You will do exactly that in step 9.` },
      ],
      metrics: { rows: 11, outRows: 5, pjPattern: 'pre-aggregate child', pjTrap: 'fan-out' },
      beats: [
        { say: 'Ana has two paid orders of 64 each: 128.', show: ['Ana’s paid orders'], para: 0,
          fx: [{ sweep: ['#a101', '#a102'] }, { tag: ['#a102', 'Σ 128'], tone: 'good', at: 800 }] },
        { say: 'Join to order_items: 101 has two items, 102 has three, and every item row carries its order’s 64.', show: ['Ana’s paid orders', 'orders ⋈ order_items'], para: 1,
          fx: [{ fly: ['#a101', '#f1'], kind: 'read', label: '×2', side: 'right' }, { fly: ['#a102', '#f4'], kind: 'read', label: '×3', side: 'right', at: 600 }] },
        { say: 'SUM(o.amount) now adds five 64s: 320.', show: ['orders ⋈ order_items', 'naive'], para: 1,
          fx: [{ sweep: ['#f0', '#f1', '#f2', '#f3', '#f4'] }, { pulse: 'naive', tone: 'bad', at: 1100 }] },
        { say: 'Sum the items per order first: one row per order again, and only then join.', show: ['aggregate, then join', 'one row per order', 'orders ⋈ order_items'], para: 2,
          fx: [{ pulse: 'aggregate, then join' }, { fly: ['orders ⋈ order_items', '#g102'], kind: 'compact', label: '3 units', at: 500 }] },
        { say: 'Revenue is 128 again. SUM(DISTINCT amount) would have said 64.', show: ['one row per order', 'per order first', 'SUM(DISTINCT'], para: 2,
          fx: [{ pulse: 'per order first', tone: 'good' }, { cross: 'SUM(DISTINCT amount)', at: 700 }] },
      ],
      scene: { view: 'fanout', note: 'orders ⋈ order_items repeats each order\'s amount per item: Ana 5 × 64 = 320. Aggregated per order first: 128.' },
      task: {
        kind: 'sql', title: 'Revenue and units per customer',
        prompt: `Paid orders only. One row per registered customer with at least one paid order, columns <code>name, paid_orders, revenue, units</code>: number of paid orders, sum of their <code>amount</code>, and total item <code>qty</code> in them.`,
        setup: SETUP, tables: ['customers', 'orders', 'order_items'],
        starter: `SELECT c.name,\n       COUNT(*) AS paid_orders,\n       SUM(o.amount) AS revenue,\n       SUM(i.qty) AS units\nFROM orders o\nJOIN customers c ON c.customer_id = o.customer_id\nJOIN order_items i ON i.order_id = o.order_id\nWHERE o.status = 'paid'\nGROUP BY c.customer_id, c.name;`,
        solution: `WITH per_order AS (\n  SELECT order_id, SUM(qty) AS units\n  FROM order_items\n  GROUP BY order_id)\nSELECT c.name,\n       COUNT(*) AS paid_orders,\n       SUM(o.amount) AS revenue,\n       SUM(p.units) AS units\nFROM orders o\nJOIN customers c ON c.customer_id = o.customer_id\nJOIN per_order p ON p.order_id = o.order_id\nWHERE o.status = 'paid'\nGROUP BY c.customer_id, c.name;`,
        hints: [
          'Ana should have 2 paid orders and revenue 128. Run the starter: why does she have 5 and 320?',
          'Each order appears once per item after the join. Make <code>order_items</code> one row per <code>order_id</code> first, in a CTE.',
          '<code>WITH per_order AS (SELECT order_id, SUM(qty) AS units FROM order_items GROUP BY order_id)</code>, then join <code>per_order</code> instead of <code>order_items</code>.',
        ],
        explain: `The trap: joining a child table repeats the parent's amount once per child row (Ana: 5 × 64 = 320). Aggregating items per order restores one row per order. <code>SUM(DISTINCT amount)</code> is not a fix: it would give Ana 64.`,
      },
    },

    { // 6 — pivot with conditional aggregation
      chapter: 'technique', short: 'Pivot',
      title: 'Pivot with conditional aggregation',
      body: [
        `"One row per customer, a column per order status." The data is long, one row per order; the answer is wide. <span class="term">Conditional aggregation</span> pivots it: group by customer, and inside each aggregate put a CASE that lets only one status through.`,
        `<code>SUM(CASE WHEN status = 'paid' THEN 1 ELSE 0 END)</code> counts paid orders. So does <code>COUNT(CASE WHEN status = 'paid' THEN 1 END)</code>, because a CASE with no ELSE yields NULL and COUNT skips NULLs. Mixing the two breaks it: <code>COUNT(CASE … THEN 1 ELSE 0 END)</code> counts the zeros as well, so every column equals the customer's order count, and Ana shows 2 paid, 2 cancelled, 2 pending.`,
        `Standard SQL has a plainer spelling, <code>COUNT(*) FILTER (WHERE status = 'cancelled')</code>, which SQLite and Postgres support; where FILTER is missing, BigQuery has <code>COUNTIF</code> and Snowflake <code>COUNT_IF</code>. The same pattern sums money: <code>SUM(CASE WHEN status = 'paid' THEN amount END)</code>.`,
      ],
      callout: { kind: 'tip', text: 'Counting with CASE: SUM(… THEN 1 ELSE 0) or COUNT(… THEN 1), never COUNT(… ELSE 0). COUNT counts anything that is not NULL, zeros included.' },
      aside: [
        { kind: 'gotcha', text: `For money, <code>SUM(CASE WHEN status = 'refunded' THEN amount END)</code> is NULL, not 0, for a customer with no refunds. Add <code>ELSE 0</code> or wrap it in <code>COALESCE</code> before you subtract it from anything.` },
        { kind: 'interview', text: `The usual follow-up is "what if a new status appears tomorrow?" Conditional aggregation needs one column per known value, so a new status is silently missing. A good answer adds an <code>other</code> column (<code>ELSE</code> branch) or says the wide shape belongs in the BI layer, with the query staying long.` },
      ],
      metrics: { rows: 8, outRows: 6, pjPattern: 'SUM(CASE …)', pjTrap: 'COUNT(… ELSE 0)' },
      beats: [
        { say: 'Long data: one row per order, each with a status.', show: ['orders (long)'], para: 0,
          fx: [{ sweep: ['#o101', '#o102', '#o103', '#o104', '#o105', '#o106', '#o107', '#o108'] }] },
        { say: 'Each CASE lets one status through: Ben’s cancelled 104 adds 1 to his cancelled column only.', show: ['orders (long)', 'pivot by status', 'one row per customer'], para: 0,
          fx: [{ pulse: 'pivot by status' }, { fly: ['#o104', '#pv-Ben'], kind: 'compact', label: 'cancelled +1', at: 500 }] },
        { say: 'Ana’s two paid orders collapse into one row: 2, 0, 0.', show: ['orders (long)', 'one row per customer'], para: 1,
          fx: [{ fly: ['#o101', '#pv-Ana'], kind: 'compact' }, { fly: ['#o102', '#pv-Ana'], kind: 'compact', at: 300 }, { pulse: '#pv-Ana', tone: 'good', at: 900 }] },
        { say: 'COUNT(CASE … ELSE 0 END) counts the zeros too: every column becomes Ana’s order count, 2.', show: ['counts all', 'one row per customer'], para: 1,
          fx: [{ pulse: 'counts all', tone: 'bad' }, { pulse: '#pv-Ana', tone: 'bad', at: 600 }] },
        { say: 'FILTER (WHERE …) says the same thing more plainly, in SQLite and Postgres.', show: ['pivot by status', 'FILTER: SQLite'], para: 2,
          fx: [{ pulse: "pivot by status.count(*) filter (where status = 'cancelled') as cancelled," }, { pulse: 'FILTER: SQLite', tone: 'good', at: 600 }] },
      ],
      scene: { view: 'pivot', note: 'Conditional aggregation turns one row per order into one row per customer with a column per status.' },
      task: {
        kind: 'sql', title: 'Orders by status, one row per customer',
        prompt: `One row per customer who placed at least one order, columns <code>name, paid, cancelled, pending</code>: how many of their orders have each status.`,
        setup: SETUP, tables: ['customers', 'orders'],
        starter: `SELECT c.name,\n       COUNT(CASE WHEN o.status = 'paid' THEN 1 ELSE 0 END) AS paid,\n       COUNT(CASE WHEN o.status = 'cancelled' THEN 1 ELSE 0 END) AS cancelled,\n       COUNT(CASE WHEN o.status = 'pending' THEN 1 ELSE 0 END) AS pending\nFROM customers c\nJOIN orders o ON o.customer_id = c.customer_id\nGROUP BY c.customer_id, c.name;`,
        solution: `SELECT c.name,\n       SUM(CASE WHEN o.status = 'paid' THEN 1 ELSE 0 END) AS paid,\n       SUM(CASE WHEN o.status = 'cancelled' THEN 1 ELSE 0 END) AS cancelled,\n       COUNT(*) FILTER (WHERE o.status = 'pending') AS pending\nFROM customers c\nJOIN orders o ON o.customer_id = c.customer_id\nGROUP BY c.customer_id, c.name;`,
        hints: [
          'The starter gives Ana 2, 2, 2. What does COUNT do with a 0?',
          'COUNT counts every non-NULL value. Either SUM the 1s and 0s, or drop the <code>ELSE 0</code> so non-matches become NULL.',
          `<code>SUM(CASE WHEN o.status = 'paid' THEN 1 ELSE 0 END)</code>, or <code>COUNT(*) FILTER (WHERE o.status = 'paid')</code>.`,
        ],
        explain: `The trap: <code>COUNT(CASE … ELSE 0 END)</code> counts the zeros, so every column equals the row count. SUM the 1/0 flags, COUNT a CASE with no ELSE, or use <code>FILTER (WHERE …)</code>.`,
      },
    },

    { // 7 — self-join
      chapter: 'technique', short: 'Self-join',
      title: 'Self-join: who referred whom',
      body: [
        `<code>customers.referred_by</code> holds another customer's <code>customer_id</code>: a foreign key into its own table (the adjacency list of ${L('hierarchies-trees', 'Modeling Hierarchies &amp; Trees')}). "How many customers did each customer refer, zeros included?" needs the table twice under two aliases: <code>c</code> for the referrer, <code>r</code> for the customers who name c.`,
        `Direction is the whole question. <code>ON r.referred_by = c.customer_id</code> finds the people c referred: Ana matches Ben and Caro. Flip it to <code>ON c.referred_by = r.customer_id</code> and you count who referred c, which is always 0 or 1: a different question with plausible-looking numbers.`,
        `Zeros need the same moves as step 1: a LEFT JOIN, so Dev, Fay, Gus and Hal keep a row, and <code>COUNT(r.customer_id)</code>, so their NULL partner counts as 0, not 1.`,
      ],
      callout: { kind: 'insight', text: 'A self-join is an ordinary join between two aliases of one table. Name the aliases by role (referrer, referred) and the ON clause writes itself.' },
      aside: [
        { kind: 'practice', text: `One self-join reaches one level. For whole chains (who referred the people Ana referred, and so on), use a recursive CTE: <code>WITH RECURSIVE</code> works in SQLite, Postgres and most warehouses.` },
        { kind: 'interview', text: `The classic version is employees and managers: "employees who earn more than their manager" is <code>employees e JOIN employees m ON m.id = e.manager_id WHERE e.salary &gt; m.salary</code>. Reading the ON clause aloud ("m is e's manager") is the fastest way to catch a reversed join.` },
      ],
      metrics: { rows: 8, outRows: 8, pjPattern: 'self-join', pjTrap: 'join direction' },
      beats: [
        { say: 'referred_by points into the same table: Ben and Caro both name Ana.', show: ['customers'], para: 0,
          fx: [{ fly: ['#c-Ben', '#c-Ana'], kind: 'read', label: 'referred_by 1', side: 'right' }, { fly: ['#c-Caro', '#c-Ana'], kind: 'read', side: 'right', at: 600 }] },
        { say: 'Two aliases of one table: c is the referrer, r each customer who names c in referred_by.', show: ['referrals', 'c = the referrer'], para: 0,
          fx: [{ pulse: 'referrals.left join customers r' }, { pulse: 'c = the referrer', at: 600 }] },
        { say: 'ON r.referred_by = c.customer_id: Ana matches Ben and Caro, Eli matches Hal.', show: ['customers', 'referrals per customer'], para: 1,
          fx: [{ fly: ['#c-Ana', '#rf-Ana'], kind: 'read', label: '2' }, { fly: ['#c-Eli', '#rf-Eli'], kind: 'read', label: '1', at: 600 }] },
        { say: 'Flip the ON and you count who referred each customer instead: always 0 or 1.', show: ['wrong direction', 'referrals'], para: 1,
          fx: [{ pulse: 'wrong direction', tone: 'bad' }] },
        { say: 'LEFT JOIN plus COUNT(r.customer_id) keeps the zeros: Dev, Fay, Gus and Hal show 0.', show: ['referrals per customer', 'vanish'], para: 2,
          fx: [{ sweep: ['#rf-Dev', '#rf-Fay', '#rf-Gus', '#rf-Hal'] }, { tag: ['#rf-Hal', '0 kept'], tone: 'good', at: 1100 }] },
      ],
      scene: { view: 'selfjoin', note: 'customers c LEFT JOIN customers r ON r.referred_by = c.customer_id: Ana 2, Ben 1, Caro 1, Eli 1, the rest 0.' },
      task: {
        kind: 'sql', title: 'Referrals per customer',
        prompt: `One row per customer (all 8), columns <code>name, referrals</code>: how many customers name them in <code>referred_by</code>, 0 if none.`,
        setup: SETUP, tables: ['customers'],
        starter: `SELECT c.name, COUNT(*) AS referrals\nFROM customers c\nJOIN customers r ON r.customer_id = c.referred_by\nGROUP BY c.customer_id, c.name;`,
        solution: `SELECT c.name, COUNT(r.customer_id) AS referrals\nFROM customers c\nLEFT JOIN customers r ON r.referred_by = c.customer_id\nGROUP BY c.customer_id, c.name;`,
        hints: [
          'Ana referred Ben and Caro, so she should show 2. The starter gives her nothing: which way does its ON clause point?',
          '<code>r</code> should be the customers whose <code>referred_by</code> equals <code>c.customer_id</code>.',
          'Use a LEFT JOIN and <code>COUNT(r.customer_id)</code> so customers who referred nobody show 0.',
        ],
        explain: `Two traps: the join direction (<code>r.referred_by = c.customer_id</code> counts people c referred; the reverse counts c's own referrer) and the zeros, which need LEFT JOIN and <code>COUNT(r.customer_id)</code>.`,
      },
    },

    { // 8 — dedupe a reloaded landing table
      chapter: 'technique', short: 'Dedupe',
      title: 'A reloaded row: dedupe by key, then sum',
      body: [
        `<code>orders_raw</code> is the landing table: the loader copies orders in, and on 12 March a retry wrote order 106 a second time, five minutes after the first. Ten rows for nine orders. Daily paid revenue straight off this table says 74 for 8 March: 37 twice.`,
        `Two tempting fixes both fail. <code>SUM(DISTINCT amount)</code> removes duplicate <em>values</em>, not duplicate orders: on 2 March Ana's two different orders are both 64, and the day drops to 64. <code>SELECT DISTINCT *</code> keeps both copies of 106, because their <code>loaded_at</code> differs. Dedupe on the key that should be unique: <code>ROW_NUMBER() OVER (PARTITION BY order_id ORDER BY loaded_at DESC)</code>, keep rn = 1 (the window itself is covered in ${L('sql-window-patterns', 'SQL Patterns on the Model')}).`,
        `Then aggregate: group by <code>date(ordered_at)</code>, the day part of the timestamp in SQLite. In a pipeline the lasting fix is upstream, a MERGE or upsert keyed on <code>order_id</code> so a retry cannot insert twice (see ${L('late-arriving-idempotent-loads', 'Late Data &amp; Idempotent Loads')}).`,
      ],
      callout: { kind: 'warn', text: 'Dedupe on identity, never on values. Two rows with the same amount can be two real orders; two rows with the same order_id cannot.' },
      aside: [
        { kind: 'practice', text: `Find duplicates before you remove them: <code>SELECT order_id, COUNT(*) FROM orders_raw GROUP BY order_id HAVING COUNT(*) &gt; 1</code> returns 106 with 2. BigQuery, Snowflake and DuckDB can filter the window directly with <code>QUALIFY ROW_NUMBER() OVER (…) = 1</code>; SQLite and Postgres need a CTE or subquery.` },
        { kind: 'interview', text: `"Revenue doubled on one day" is a favourite debugging prompt. A strong answer checks key uniqueness first (the GROUP BY … HAVING above), dedupes with ROW_NUMBER on the key with a deterministic tie-break, and then asks why the load was not idempotent.` },
      ],
      metrics: { rows: 10, outRows: 6, pjPattern: 'ROW_NUMBER … = 1', pjTrap: 'SUM(DISTINCT)' },
      beats: [
        { say: 'Ten rows for nine orders: the retry wrote 106 again at 02:05.', show: ['orders_raw'], para: 0,
          fx: [{ pulse: ['#w5', '#w6'] }, { tag: ['#w6', 'dup!'], tone: 'bad', at: 600 }] },
        { say: 'A plain SUM counts 106 twice: 8 March shows 74 instead of 37.', show: ['orders_raw', 'plain SUM'], para: 0,
          fx: [{ fly: ['#w6', 'plain SUM'], kind: 'bad', label: '+37' }, { pulse: 'plain SUM', tone: 'bad', at: 900 }] },
        { say: 'SUM(DISTINCT amount) merges equal values: Ana’s two real 64s on 2 March become one.', show: ['orders_raw', 'SUM(DISTINCT)'], para: 1,
          fx: [{ sweep: ['#w0', '#w1'] }, { pulse: 'SUM(DISTINCT)', tone: 'bad', at: 1000 }] },
        { say: 'ROW_NUMBER per order_id, newest load first: keep rn = 1 and the 02:00 copy drops out.', show: ['orders_raw', 'keep one row per order'], para: 1,
          fx: [{ pulse: 'keep one row per order.partition by order_id' }, { ghost: '#w5', at: 700 }] },
        { say: 'Then group by day: 2 March 128, 8 March 37.', show: ['paid revenue per day', 'dedupe by key'], para: 2,
          fx: [{ sweep: ['#d02', '#d03', '#d07', '#d08', '#d09', '#d11'] }, { tag: ['#d08', '37'], tone: 'good', at: 1100 }] },
      ],
      scene: { view: 'dedupe', note: 'orders_raw holds 106 twice. ROW_NUMBER per order_id keeps one; SUM(DISTINCT amount) would wrongly merge Ana\'s two 64s.' },
      task: {
        kind: 'sql', title: 'Paid revenue per day, deduplicated',
        prompt: `From <code>orders_raw</code> (not <code>orders</code>): paid revenue per calendar day. One row per day with at least one paid order, columns <code>day</code> (as <code>YYYY-MM-DD</code>) and <code>revenue</code>, ordered by day.`,
        setup: SETUP, tables: ['orders_raw'], ordered: true,
        starter: `SELECT date(ordered_at) AS day, SUM(amount) AS revenue\nFROM orders_raw\nWHERE status = 'paid'\nGROUP BY date(ordered_at)\nORDER BY day;`,
        solution: `WITH ranked AS (\n  SELECT *, ROW_NUMBER() OVER (\n    PARTITION BY order_id ORDER BY loaded_at DESC) AS rn\n  FROM orders_raw)\nSELECT date(ordered_at) AS day, SUM(amount) AS revenue\nFROM ranked\nWHERE rn = 1 AND status = 'paid'\nGROUP BY date(ordered_at)\nORDER BY day;`,
        hints: [
          'Find the duplicate: <code>SELECT order_id, COUNT(*) FROM orders_raw GROUP BY order_id HAVING COUNT(*) &gt; 1</code>.',
          '<code>SUM(DISTINCT amount)</code> fixes 8 March but breaks 2 March (two different orders of 64). Dedupe rows by <code>order_id</code> instead.',
          'In a CTE, add <code>ROW_NUMBER() OVER (PARTITION BY order_id ORDER BY loaded_at DESC) AS rn</code> and keep <code>rn = 1</code>.',
        ],
        explain: `The trap: duplicates are rows with the same key, not the same value. ROW_NUMBER per <code>order_id</code> keeps one copy of 106 and leaves Ana's two real 64s alone; <code>SUM(DISTINCT)</code> and <code>SELECT DISTINCT *</code> each get one day wrong.`,
      },
    },

    { // 9 — interview question + follow-up
      chapter: 'insight', short: 'Interview Q',
      title: 'Interview question: revenue by category, then net of refunds',
      body: [
        `A typical 20-minute prompt: "Paid revenue and the number of distinct buyers per product category, highest revenue first." Three traps at once. Revenue must be summed from <code>order_items</code> (<code>qty × unit_price</code>), the grain where a category exists; summing <code>o.amount</code> after joining items fans out again. The gift card has no category, so GROUP BY puts it in a NULL group that a dashboard shows as blank; label it with <code>COALESCE(p.category, 'Uncategorized')</code>. Buyers are people: <code>COUNT(DISTINCT o.customer_id)</code>, so Ana counts once in Kitchen, and the guest's NULL is no buyer, though its 25 is revenue.`,
        `Ask before you write. Does revenue mean paid only? (Yes: cancelled 104 also holds a gift card and a mug.) Is a guest a buyer? Should a category with no sales show 0? Saying the assumptions out loud is half the grade, and it is why the expected answer here is Kitchen 124, Stationery 84, Home 80, Uncategorized 50.`,
        `Follow-up: "Now net revenue per customer after refunds." <code>refunds</code> is a second child of orders, and order 101 was refunded twice. Join refunds directly and 101's 64 appears twice: Ana's gross becomes 192. Sum refunds per <code>order_id</code> first, LEFT JOIN that (most orders have none), and COALESCE the missing refund to 0: Ana nets 128 − 24 = 104.`,
      ],
      callout: { kind: 'insight', text: 'Every answer here is three decisions: the grain to sum at, what a NULL means, and what is being counted distinctly. Say all three before you type.' },
      aside: [
        { kind: 'practice', text: `Use <code>order_items.unit_price</code>, the price at the time of sale, not <code>products.price</code>, the price today. They match in this data, but in production prices change and the join to products would rewrite history. That is why the model stores the price on the line.` },
        { kind: 'interview', text: `A strong answer states the grain of each table before writing ("order_items: one row per order and product"), predicts the row count of the result (four categories), names the NULL and guest assumptions, and for the follow-up says "refunds is a second child, so I aggregate it per order first" before the interviewer has to ask.` },
      ],
      metrics: { rows: 15, outRows: 4, pjPattern: 'sum at item grain', pjTrap: 'NULL category' },
      beats: [
        { say: 'Category lives on products, so revenue is summed at item grain: qty × unit_price.', show: ['products', 'revenue by category'], para: 0,
          fx: [{ sweep: ['#pr-Notebook', '#pr-Pen', '#pr-Mug', '#pr-Teapot', '#pr-Giftcard', '#pr-Lamp'] }, { fly: ['#pr-Teapot', '#rc-Kitchen'], kind: 'compact', label: 'qty × price', at: 1100 }] },
        { say: 'The gift card has no category: COALESCE gives its 50 a label instead of a NULL group.', show: ['products', 'revenue by category', 'the moves'], para: 0,
          fx: [{ pulse: '#pr-Giftcard' }, { fly: ['#pr-Giftcard', '#rc-Uncategorized'], kind: 'read', label: 'COALESCE', at: 600 }] },
        { say: 'Buyers are DISTINCT customers: Ana bought Kitchen twice and counts once; the guest counts as no one.', show: ['revenue by category', 'the moves'], para: 0,
          fx: [{ pulse: '#rc-Kitchen' }, { pulse: 'the moves.count(distinct o.customer_id)', at: 600 }] },
        { say: 'Follow-up: order 101 has two refunds, so joining refunds directly counts its 64 twice.', show: ['refunds'], para: 2,
          fx: [{ sweep: ['#rf1', '#rf2'] }, { tag: ['#rf2', '101 again'], tone: 'bad', at: 800 }] },
        { say: 'Sum refunds per order first, LEFT JOIN, COALESCE: Ana nets 128 − 24 = 104.', show: ['net per customer', 'refunds', 'the moves'], para: 2,
          fx: [{ fly: ['refunds', '#nt-Ana'], kind: 'compact', label: '−24' }, { pulse: '#nt-Ana', tone: 'good', at: 900 }] },
      ],
      scene: { view: 'interview', note: 'Revenue by category at item grain with the NULL category labelled; net per customer with refunds summed per order first.' },
      task: [
        {
          kind: 'sql', title: 'Revenue and buyers per category',
          prompt: `Paid orders only. One row per product category, columns <code>category</code> (products with no category as <code>'Uncategorized'</code>), <code>revenue</code> (sum of <code>qty × unit_price</code>) and <code>buyers</code> (distinct registered customers), ordered by revenue descending.`,
          setup: SETUP, tables: ['products', 'order_items', 'orders'], ordered: true,
          starter: `SELECT p.category,\n       SUM(o.amount) AS revenue,\n       COUNT(o.customer_id) AS buyers\nFROM order_items i\nJOIN orders o ON o.order_id = i.order_id\nJOIN products p ON p.product_id = i.product_id\nWHERE o.status = 'paid'\nGROUP BY p.category\nORDER BY revenue DESC;`,
          solution: `SELECT COALESCE(p.category, 'Uncategorized') AS category,\n       SUM(i.qty * i.unit_price) AS revenue,\n       COUNT(DISTINCT o.customer_id) AS buyers\nFROM order_items i\nJOIN orders o ON o.order_id = i.order_id\nJOIN products p ON p.product_id = i.product_id\nWHERE o.status = 'paid'\nGROUP BY COALESCE(p.category, 'Uncategorized')\nORDER BY revenue DESC;`,
          hints: [
            'The starter has three bugs, one per column. Start with revenue: why is Kitchen 240?',
            'Sum <code>i.qty * i.unit_price</code> (item grain), and count buyers with <code>COUNT(DISTINCT o.customer_id)</code>.',
            `Label the NULL group: <code>COALESCE(p.category, 'Uncategorized')</code> in both SELECT and GROUP BY.`,
          ],
          explain: `Three traps in one: <code>o.amount</code> fans out across items (Kitchen 240 instead of 124), buyers repeat without DISTINCT (Ana twice), and the gift card lands in a NULL group until COALESCE labels it. Guest order 109 adds revenue but no buyer.`,
        },
        {
          kind: 'sql', title: 'Follow-up: net revenue per customer',
          prompt: `Paid orders only. One row per registered customer with at least one paid order, columns <code>name, gross, refunded, net</code>: sum of order amounts, sum of refunds on those orders (0 if none), and gross − refunded.`,
          setup: SETUP, tables: ['customers', 'orders', 'refunds'],
          starter: `SELECT c.name,\n       SUM(o.amount) AS gross,\n       SUM(r.amount) AS refunded,\n       SUM(o.amount) - SUM(r.amount) AS net\nFROM orders o\nJOIN customers c ON c.customer_id = o.customer_id\nLEFT JOIN refunds r ON r.order_id = o.order_id\nWHERE o.status = 'paid'\nGROUP BY c.customer_id, c.name;`,
          solution: `WITH r AS (\n  SELECT order_id, SUM(amount) AS refunded\n  FROM refunds\n  GROUP BY order_id)\nSELECT c.name,\n       SUM(o.amount) AS gross,\n       COALESCE(SUM(r.refunded), 0) AS refunded,\n       SUM(o.amount) - COALESCE(SUM(r.refunded), 0) AS net\nFROM orders o\nJOIN customers c ON c.customer_id = o.customer_id\nLEFT JOIN r ON r.order_id = o.order_id\nWHERE o.status = 'paid'\nGROUP BY c.customer_id, c.name;`,
          hints: [
            'Ana\'s gross should be 128. Why does the starter say 192? Look at <code>refunds</code> for order 101.',
            'Aggregate refunds to one row per <code>order_id</code> in a CTE, then LEFT JOIN the CTE.',
            'Ben and Eli have no refunds: <code>SUM</code> over NULLs is NULL, so wrap it in <code>COALESCE(…, 0)</code>, in <code>net</code> too.',
          ],
          explain: `The trap: refunds is a second child of orders, so two refunds on 101 repeat its 64 (Ana's gross 192). Pre-aggregating refunds per order keeps one row per order, and COALESCE turns "no refund" into 0: Ana 104, Caro 60, Dev 12.`,
        },
      ],
    },

    { // 10 — recap
      chapter: 'recap', short: 'Recap',
      title: 'Eight traps, two habits',
      body: [
        `Every task in this lab hid one trap in the data: a timestamp that BETWEEN misses, a WHERE that undoes a LEFT JOIN, a NULL that empties NOT IN, a COUNT(*) that counts an empty row, a child table that multiplies a total, a COUNT that counts zeros, a reload that doubles a day, and a NULL group key. None raises an error; each returns a plausible wrong number.`,
        `Two habits catch nearly all of them. <b>Know the grain</b> of every table and of the answer ("one row per customer"), and bring each input to that grain before you join. <b>Count rows</b> before and after each join and after each dedupe, and predict the result's row count before you run it.`,
        `Next: ${L('sql-practice-windows', 'SQL Practice: Window Functions')} for ranking, running totals and sessions, and ${L('sql-practice-metrics', 'SQL Practice: Product Metrics')} for DAU, retention and funnels on top of these joins.`,
      ],
      callout: { kind: 'tip', text: 'Know the grain, count the rows. A query that returns the expected number of rows at the expected grain is most of the way to being right.' },
      aside: [
        { kind: 'interview', text: `In a live SQL round, narrate the traps as you avoid them: "LEFT JOIN with the filter in ON so zero-order customers stay", "refunds aggregated per order to avoid fan-out". Interviewers grade the reasoning as much as the result, and it earns partial credit if you run out of time.` },
      ],
      metrics: { rows: 8, outRows: 8, pjPattern: 'grain + row counts', pjTrap: 'all eight' },
      beats: [
        { say: 'Eight traps, each a plausible wrong number with no error.', show: ['trap → fix'], para: 0,
          fx: [{ sweep: ['#x-date', '#x-on', '#x-notin', '#x-count', '#x-fan', '#x-case', '#x-dup', '#x-null'] }] },
        { say: 'Fan-out and duplicates both inflate totals: fix them by bringing rows to the right grain.', show: ['trap → fix', 'state the grain'], para: 1,
          fx: [{ pulse: ['#x-fan', '#x-dup'] }, { pulse: 'state the grain', tone: 'good', at: 700 }] },
        { say: 'NULLs drive three of them: NOT IN, COUNT(*) on an empty row, and the unlabelled category.', show: ['trap → fix'], para: 0,
          fx: [{ sweep: ['#x-notin', '#x-count', '#x-null'] }] },
        { say: 'Check the row count after every join: most traps show up there first.', show: ['check the row count', 'trap → fix'], para: 1,
          fx: [{ pulse: 'check the row count', tone: 'good' }, { pulse: '#x-on', at: 600 }] },
      ],
      scene: { view: 'recap', note: 'Eight traps with symptom and fix; two habits: know the grain, check row counts.' },
      task: {
        kind: 'sort', title: 'Name the trap',
        prompt: 'Each symptom comes from one of four kinds of trap. Sort them.',
        buckets: ['Fan-out', 'NULL logic', 'Filter in the wrong place', 'Duplicate rows'],
        items: [
          { text: 'Revenue per customer more than doubles after joining <code>order_items</code>', bucket: 0, why: 'Each order\'s amount repeats once per item row: aggregate items per order first.' },
          { text: 'Ana\'s gross becomes 192 once <code>refunds</code> is joined', bucket: 0, why: 'Order 101 has two refunds, so its 64 is summed twice: a second child table fanning out.' },
          { text: '<code>NOT IN (subquery)</code> returns no rows at all', bucket: 1, why: 'A NULL in the list makes every NOT IN test UNKNOWN.' },
          { text: 'Gift-card revenue shows up under a blank category', bucket: 1, why: 'GROUP BY puts NULL categories in their own NULL group; COALESCE gives it a label.' },
          { text: 'Customers with no paid orders vanish from a LEFT JOIN report', bucket: 2, why: 'A WHERE on the orders side rejects the NULL rows: put the condition in ON.' },
          { text: 'Ana is missing from "revenue ≥ 75" although she spent 128', bucket: 2, why: 'The amount was tested per order in WHERE; a test on the total belongs in HAVING.' },
          { text: '8 March revenue in <code>orders_raw</code> is double the <code>orders</code> table', bucket: 3, why: 'A retried load wrote order 106 twice: dedupe by order_id with ROW_NUMBER.' },
          { text: '<code>GROUP BY order_id HAVING COUNT(*) &gt; 1</code> returns a row', bucket: 3, why: 'A key that should be unique appears twice: the table has duplicate rows.' },
        ],
        explain: 'Fan-out and duplicates inflate totals, NULL logic hides or empties rows, and a filter in the wrong clause tests the wrong thing. Recognising the symptom is most of the debugging.',
      },
    },
  ],
};
