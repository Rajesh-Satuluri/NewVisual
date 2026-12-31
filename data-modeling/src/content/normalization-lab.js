/* content/normalization-lab.js — the "Normalization Lab" lesson, as DATA.
   Same shape as content/relational-model.js: each step is { chapter, short,
   title, body[], callout, changes?, metrics, scene }. `scene` is a
   view-snapshot consumed by db/normalization-lab-scene.js. This is a STEPPED
   lab — one fixed snapshot per step — rendered through the shared course shell.

   A single wide, redundant orders table is split step by step into clean
   related tables, and the update / insert / delete anomalies disappear as it
   reaches third normal form. */

export const normalizationLabLesson = {
  id: 'normalization-lab',
  title: 'Normalization Lab',
  group: 'Interactive Labs',
  summary: 'Watch a single wide, redundant orders table split step by step into clean related tables — and watch the update, insert and delete anomalies disappear as it reaches third normal form.',
  minutes: 16,
  level: 'intermediate',
  metrics: ['normalForm', 'redundancy', 'anomalies', 'duplication'],
  legend: ['write'],
  goals: [
    { text: 'One wide table repeats the same facts on every line', step: 0 },
    { text: 'Redundancy breeds update, insert and delete anomalies', step: 1 },
    { text: '1NF: atomic cells — one value per cell, a key per row', step: 2 },
    { text: '2NF: split out order and product facts that depend on part of the key', step: 3 },
    { text: '3NF: split out customer facts that depend on another column', step: 4 },
    { text: 'Rejoin the four tables — and count at the right grain', step: 5 },
    { text: 'Each fact lives in exactly one place — anomalies gone', step: 6 },
  ],

  check: {
    q: `After the 2NF split, <code>orders</code> is <code>(order_id, customer_id, customer_name, customer_email)</code>. A customer with ten orders changes their email. What problem is left, and how does the lab fix it?`,
    answer: 0,
    options: [
      { text: `A transitive dependency (<code>order_id → customer_id → email</code>); move it to <code>customers</code>.`, why: `Right. The email depends on a non-key column, so it is copied onto every order. 3NF moves it to a table keyed by <code>customer_id</code>, where it is stored once.` },
      { text: `A partial dependency on part of the key; split <code>orders</code> again by key part.`, why: `<code>orders</code> has a single-column key, so no column can depend on only part of it. The remaining chain runs through a non-key column.` },
      { text: `A 1NF violation, because the email repeats; make the column atomic.`, why: `1NF is about one value per cell and no repeating groups within a row. The email is atomic; it is just copied across rows.` },
      { text: `None: after 2NF, every fact is already stored exactly once in the schema.`, why: `2NF removes partial dependencies only. The customer’s name and email still appear on each of their orders, so updating them means touching every row.` },
    ],
  },

  steps: [
    { // 0 — SETUP
      chapter: 'setup', short: 'One wide table',
      title: 'Everything in one table',
      body: [
        `Here is where most schemas begin: one wide <code>orders</code> table that holds <em>everything</em>, one row per order line. Every line carries the <span class="term">customer</span>’s name and email <b>and</b> the <span class="term">product</span>’s name and price, right next to the <code>qty</code> that line actually records.`,
        `It reads beautifully — one row tells you the whole story of an order, no joins required. But look down the columns: the same <code>customer_email</code> and the same <code>product_name</code> / <code>price</code> are copied onto <em>every</em> row that mentions them. Convenient to read, a liability to maintain.`,
      ],
      callout: { kind: 'insight', text: 'A wide table trades write-time discipline for read-time convenience. The same fact, re-typed on every row, is the debt you are taking on.' },
      metrics: { normalForm: 'UNF', redundancy: 78, anomalies: 3, duplication: 12 },
      scene: { view: 'unnormalized', note: 'One wide orders table: customer and product facts repeated on every line.' },
      task: {
        kind: 'pick', title: 'Predict the pain',
        prompt: `The wide table has eight order lines: Ana appears on 3 of them, Ben on 3, Caro on 2. Before reading on: which of these jobs are <b>risky or impossible</b> in this one table?`,
        options: [
          { text: `Change Ana’s email address`, ok: true, why: `Her email is copied onto all 3 of her lines. Every copy must be rewritten, and missing one leaves the table contradicting itself.` },
          { text: `Add the product Lamp before anyone has ordered it`, ok: true, why: `A row here is an order line. A product with no order has no row to live in, short of inventing a fake order.` },
          { text: `Delete order 1004, Caro’s only order, but keep Caro as a customer`, ok: true, why: `Caro’s name and email exist only on the lines of order 1004. Deleting them deletes the last trace of Caro.` },
          { text: `Show every line of order 1001 with the customer’s name`, ok: false, why: `This is what the wide table is good at: one SELECT, no joins, everything on the row.` },
          { text: `Total the quantity sold of each product`, ok: false, why: `A plain <code>GROUP BY product_id</code> over the lines works. Reading is not the problem; changing copied facts is.` },
        ],
        explain: `Three of the five are the classic <b>update</b>, <b>insert</b> and <b>delete</b> anomalies. Reads are easy in a wide table; writes are where copies disagree.`,
      },
    },
    { // 1 — PROBLEM
      chapter: 'problem', short: 'Anomalies',
      title: 'Redundancy breeds anomalies',
      body: [
        `Duplicated data is not just wasteful — it is <em>incorrect waiting to happen</em>. Three classic <span class="term">anomalies</span> fall straight out of this one table.`,
        `<b>Update anomaly:</b> a customer changes their email, and now you must rewrite it in <em>every</em> row they appear in — miss one and the table disagrees with itself. <b>Insert anomaly:</b> you cannot record a new product until someone orders it, because a product only exists here as a side-effect of an order row. <b>Delete anomaly:</b> delete a customer’s last order and you have silently erased the customer too — their name and email lived nowhere else.`,
      ],
      callout: { kind: 'warn', text: 'Update · insert · delete anomalies are three faces of one disease: a fact stored in more than one place, or stored only as a by-product of another.' },
      changes: ['! UPDATE anomaly — email copied across rows', '! INSERT anomaly — no product without an order', '! DELETE anomaly — last order erases the customer'],
      metrics: { normalForm: 'UNF', redundancy: 78, anomalies: 3, duplication: 12 },
      scene: { view: 'anomalies', note: 'The same wide table, now with the three anomalies pointed out on it.' },
      task: {
        kind: 'sql', title: 'Find the customers stored two ways',
        prompt: `The update anomaly has already happened in <code>orders_wide</code>: some customers’ emails were changed on one line but not the others. List every customer whose email is stored <b>more than one way</b>. One row per customer, columns <code>customer_id</code>, <code>emails</code> (the number of different emails), ordered by <code>customer_id</code>. Queries run on SQLite in your browser (SQLite dialect).`,
        setup: `CREATE TABLE orders_wide (order_id INT, product_id INT, customer_id INT, customer_name TEXT, customer_email TEXT, product_name TEXT, price REAL, qty INT);
INSERT INTO orders_wide VALUES
(1001,10,1,'Ana','ana@mail.com','Pen',2.50,3),
(1001,11,1,'Ana','ana@mail.com','Notebook',6.00,1),
(1002,12,1,'Ana','ana@new.com','Mug',9.00,2),
(1003,10,2,'Ben','ben@mail.com','Pen',2.50,10),
(1003,12,2,'Ben','ben@mail.com','Mug',9.00,1),
(1004,11,3,'Caro','caro@mail.com','Notebook',6.00,2),
(1004,10,3,'Caro','caro@mail.co','Pen',2.50,1),
(1005,10,2,'Ben','ben@mail.com','Pen',2.50,4);`,
        tables: ['orders_wide'],
        starter: `SELECT customer_id, COUNT(customer_email) AS emails
FROM orders_wide
GROUP BY customer_id
HAVING COUNT(customer_email) > 1
ORDER BY customer_id;`,
        solution: `SELECT customer_id, COUNT(DISTINCT customer_email) AS emails
FROM orders_wide
GROUP BY customer_id
HAVING COUNT(DISTINCT customer_email) > 1
ORDER BY customer_id;`,
        ordered: true,
        hints: [
          `The starter counts <em>rows</em> per customer. Ben has 3 lines with the same email, and he is not a problem.`,
          `You want the number of <em>different</em> values: <code>COUNT(DISTINCT customer_email)</code>.`,
          `Use it in both the SELECT and the HAVING: <code>HAVING COUNT(DISTINCT customer_email) > 1</code>.`,
        ],
        explain: `Ana (<code>ana@mail.com</code> / <code>ana@new.com</code>) and Caro (a typo, <code>caro@mail.co</code>) each have 2 emails. <code>COUNT(customer_email)</code> counts lines, so it also flags Ben, who simply ordered three times. This query is a standard data-quality check: <b>one key, more than one distinct value</b> means a fact was stored in several places and drifted.`,
      },
    },
    { // 2 — 1NF
      chapter: 'technique', short: '1NF',
      title: 'First normal form: atomic cells',
      body: [
        `Normalization is a sequence of small, reversible splits, each removing one kind of duplication. The first rung is <span class="term">first normal form</span>: every cell holds exactly <b>one atomic value</b>, there are <b>no repeating groups</b> (no <code>product1, product2, product3</code> columns, no comma-packed lists), and every row is addressable by a <b>key</b> — here the composite <code>(order_id, product_id)</code>, since one order has many lines.`,
        `Our table is already close — but 1NF is the promise that makes the later steps possible. Once each cell is a single value under a stable key, we can reason about which column <em>depends</em> on which, and start moving facts to where they belong.`,
      ],
      callout: { kind: 'tip', text: 'One value per cell, no repeating groups, a key on every row. 1NF buys you nothing on its own — it is the floor the other forms stand on.' },
      changes: ['~ one value per cell', '~ no repeating groups', '+ key per row'],
      metrics: { normalForm: '1NF', redundancy: 70, anomalies: 3, duplication: 10 },
      scene: { view: '1nf', note: 'The table flagged 1NF: atomic cells, a key per row — still one table.' },
    },
    { // 3 — 2NF
      chapter: 'technique', short: '2NF',
      title: 'Second normal form: whole-key dependencies',
      body: [
        `Now we look at <span class="term">dependencies</span>. The key of an order line is composite: <code>(order_id, product_id)</code>. A <span class="term">partial dependency</span> is any non-key column that depends on only <em>part</em> of that key: <code>product_name</code> and <code>price</code> depend on <code>product_id</code> alone, and <code>customer_id</code> (with the customer's name and email riding on it) depends on <code>order_id</code> alone. Only <code>qty</code> needs the whole key.`,
        `<span class="term">Second normal form</span> removes partial dependencies. The product facts move into a <code>products</code> table keyed by <code>product_id</code>; the order-level facts move into an <code>orders</code> table keyed by <code>order_id</code>; and what is left — <code>(order_id, product_id, qty)</code> — becomes <code>order_items</code>, with both key parts as <b>foreign keys</b>. A product now exists on its own — the insert anomaly for products is gone, and each price is stored once.`,
      ],
      callout: { kind: 'insight', text: '2NF: no non-key column may depend on only part of a composite key. Lift those columns into the table of the thing they actually describe.' },
      changes: ['+ products(product_id, name, price)', '+ orders(order_id, customer_id, customer_name, customer_email)', '+ order_items(order_id, product_id, qty) — FKs to both'],
      metrics: { normalForm: '2NF', redundancy: 40, anomalies: 2, duplication: 5 },
      aside: [
        { kind: 'interview', text: `A common follow-up: “if the price changes next month, what happens to old orders?” With <code>price</code> only in <code>products</code>, past order totals change too. A strong answer keeps the <em>list price</em> in <code>products</code> and copies the <em>price charged</em> onto the line as <code>order_items.unit_price</code>. That is not redundancy: it is a different fact (the price at the time of sale), and it depends on the whole key.` },
      ],
      scene: { view: '2nf', note: 'Three tables now: orders, order_items and products — each non-key column depends on its whole key.' },
      task: {
        kind: 'sort', title: 'Classify the dependencies',
        prompt: `The wide table’s key is <code>(order_id, product_id)</code>. Sort each functional dependency by what is on its <b>left-hand side</b>: part of the key, the whole key, or a non-key column.`,
        buckets: ['Partial (part of the key)', 'Whole key', 'Transitive (a non-key column)'],
        items: [
          { text: `<code>product_id → product_name</code>`, bucket: 0, why: `<code>product_id</code> is one half of the key. This is what 2NF moves into <code>products</code>.` },
          { text: `<code>product_id → price</code>`, bucket: 0, why: `The list price is a fact about the product alone, so it depends on half of the key.` },
          { text: `<code>order_id → customer_id</code>`, bucket: 0, why: `Who placed the order depends on the order only, the other half of the key. 2NF moves it to <code>orders</code>.` },
          { text: `<code>(order_id, product_id) → qty</code>`, bucket: 1, why: `How many of this product were on this order needs both parts. It stays in <code>order_items</code>.` },
          { text: `<code>customer_id → customer_email</code>`, bucket: 2, why: `<code>customer_id</code> is not part of the key. The chain <code>order_id → customer_id → email</code> is what 3NF removes.` },
          { text: `<code>customer_id → customer_name</code>`, bucket: 2, why: `Same chain as the email: the name hangs off a non-key column, so it moves to <code>customers</code> at 3NF.` },
        ],
        explain: `Partial dependencies are fixed by 2NF, transitive ones by 3NF. Only <code>qty</code> genuinely needs the whole key.`,
      },
    },
    { // 4 — 3NF
      chapter: 'technique', short: '3NF',
      title: 'Third normal form: no transitive deps',
      body: [
        `One redundancy is left: <code>customer_name</code> and <code>customer_email</code> still ride along in every <code>orders</code> row, so a customer with ten orders has them copied ten times. <code>orders</code> has a single-column key, so there is no partial dependency left — they depend on <code>customer_id</code>, which is itself a non-key column. That is a <span class="term">transitive dependency</span>: <code>order_id</code> → <code>customer_id</code> → email.`,
        `<span class="term">Third normal form</span> removes it. The customer facts move into a <code>customers</code> table keyed by <code>customer_id</code>, and orders keeps a foreign key to it. We now have <b>four clean tables</b> — <code>customers</code>, <code>orders</code>, <code>order_items</code>, <code>products</code> — and every column depends on its own table's key and nothing else.`,
      ],
      callout: { kind: 'insight', text: '3NF: no non-key column may depend on another non-key column. Chase every such chain out into its own table and reference it by key.' },
      changes: ['+ customers(customer_id, name, email)', '+ FK orders.customer_id → customers.customer_id', '~ orders = order_id · customer_id'],
      metrics: { normalForm: '3NF', redundancy: 3, anomalies: 0, duplication: 0 },
      scene: { view: '3nf', note: 'Four tables: customers · orders · order_items · products, joined by foreign keys.' },
      task: {
        kind: 'sort', title: 'Give every column a home',
        prompt: `Place each column of the old wide table into the one 3NF table where it is stored. (The key columns go into several tables as foreign keys; these are the non-key facts.)`,
        buckets: ['customers', 'orders', 'order_items', 'products'],
        items: [
          { text: `customer_email`, bucket: 0, why: `Depends only on <code>customer_id</code>, so it is stored once per customer.` },
          { text: `customer_name`, bucket: 0, why: `Also a fact about the customer, keyed by <code>customer_id</code>.` },
          { text: `customer_id (who placed the order)`, bucket: 1, why: `One order has one customer, so the order row holds it as a foreign key to <code>customers</code>.` },
          { text: `qty`, bucket: 2, why: `It needs both the order and the product: the line is its only home.` },
          { text: `product_name`, bucket: 3, why: `Depends only on <code>product_id</code>.` },
          { text: `price (list price)`, bucket: 3, why: `The list price is a product fact. (The price actually charged would go on the line; see the 2NF interview note.)` },
        ],
        explain: `Each column lands next to the key it depends on: customer facts with <code>customer_id</code>, product facts with <code>product_id</code>, and only <code>qty</code> on the line.`,
      },
    },
    { // 5 — REJOIN (the cost)
      chapter: 'tradeoff', short: 'Rejoin',
      title: 'Rejoin the tables, count at the right grain',
      body: [
        `The price of 3NF is the <span class="term">join</span>. To read the old wide row you walk the foreign keys back: <code>order_items</code> → <code>orders</code> → <code>customers</code>, and <code>order_items</code> → <code>products</code>. Every line has exactly one order and one product, and every order has one customer, so three inner joins give <b>one row per line</b>: 8 lines in, 8 wide rows out, each fact read from its single home.`,
        `What the inner join leaves out is now real information. Eve has no orders, the Lamp has never been ordered, and Dev’s order 1006 has no lines yet. The wide table could not store any of them (that was the insert anomaly). Start from the wrong table with a <code>LEFT JOIN</code> and they come back as extra rows full of NULLs.`,
        `Aggregating across the joins is where people slip. After joining <code>order_items</code>, an order appears once <em>per line</em>: Ana’s 2 orders become 3 rows. <code>COUNT(o.order_id)</code> then counts lines, not orders. Count distinct keys, or aggregate each table at its own grain before joining.`,
      ],
      callout: { kind: 'warn', text: 'A join changes the grain of the rows. Before you COUNT or SUM, ask "one row per what?" — here it is one row per order line, not per order.' },
      changes: ['+ rebuild query: 3 inner joins along the FKs', '~ grain = one row per order line', '! COUNT(order_id) after the join counts lines'],
      metrics: { normalForm: '3NF', redundancy: 3, anomalies: 0, duplication: 0 },
      aside: [
        { kind: 'interview', text: `“How many orders per customer, including customers with none?” is a staple. A strong answer starts <code>FROM customers LEFT JOIN orders</code>, uses <code>COUNT(DISTINCT o.order_id)</code> once lines are joined in, and wraps sums in <code>COALESCE(…, 0)</code>, then says out loud why each piece is there.` },
      ],
      beats: [
        { say: 'Start from order_items: eight lines, each pointing at one order and one product.', show: ['rebuild query'], para: 0,
          fx: [{ pulse: 'rebuild query.FROM order_items oi' }] },
        { say: 'Each JOIN follows one foreign key: line to order, order to customer, line to product.', show: ['rebuild query'], para: 0,
          fx: [{ sweep: ['rebuild query.JOIN orders o ON o.order_id = oi.order_id', 'rebuild query.JOIN customers c ON c.customer_id = o.customer_id', 'rebuild query.JOIN products p ON p.product_id = oi.product_id'] }] },
        { say: 'Every line finds exactly one partner in each table: 8 lines in, 8 wide rows out.', show: ['rebuild query', 'wide row, rebuilt'], para: 0,
          fx: [{ fly: ['rebuild query', '#w1'], kind: 'read', label: 'join' }, { sweep: ['#w1', '#w2', '#w3', '#w4', '#w5', '#w6', '#w7', '#w8'], at: 500 }, { tag: ['#w8', '8 rows'], tone: 'good', at: 1500 }] },
        { say: 'Eve, the Lamp and order 1006 have no line, so the inner join leaves them out, correctly.', show: ['Eve: no orders', 'Lamp: never ordered', '1006: no lines'], para: 1,
          fx: [{ sweep: ['Eve: no orders', 'Lamp: never ordered', '1006: no lines'] }, { tag: ['Lamp: never ordered', 'not in result'], tone: 'info', at: 1000 }] },
        { say: 'Ana has 3 rows here but only 2 orders: count DISTINCT order_id, not rows.', show: ['wide row, rebuilt', '8 lines in'], para: 2,
          fx: [{ sweep: ['#w1', '#w2', '#w3'] }, { tag: ['8 lines in', 'Ana: 3 rows, 2 orders'], tone: 'warn', at: 900 }] },
      ],
      scene: { view: 'rejoin', note: 'Three inner joins along the foreign keys rebuild the wide row: one row per order line.' },
      task: [
        {
          kind: 'sql', title: 'Rebuild the wide row',
          prompt: `Rebuild the old wide table from the four 3NF tables: <b>one row per order line</b>, columns <code>order_id</code>, <code>product_id</code>, customer name, customer email, product name, price, <code>qty</code> (in that order). Customers, products and orders without any lines must <em>not</em> appear.`,
          setup: `CREATE TABLE customers (customer_id INTEGER PRIMARY KEY, name TEXT, email TEXT);
CREATE TABLE products (product_id INTEGER PRIMARY KEY, name TEXT, price REAL);
CREATE TABLE orders (order_id INTEGER PRIMARY KEY, customer_id INT REFERENCES customers);
CREATE TABLE order_items (order_id INT REFERENCES orders, product_id INT REFERENCES products, qty INT, PRIMARY KEY (order_id, product_id));
INSERT INTO customers VALUES (1,'Ana','ana@new.com'),(2,'Ben','ben@mail.com'),(3,'Caro','caro@mail.com'),(4,'Dev','dev@mail.com'),(5,'Eve','eve@mail.com');
INSERT INTO products VALUES (10,'Pen',2.50),(11,'Notebook',6.00),(12,'Mug',9.00),(13,'Lamp',25.00);
INSERT INTO orders VALUES (1001,1),(1002,1),(1003,2),(1004,3),(1005,2),(1006,4);
INSERT INTO order_items VALUES (1001,10,3),(1001,11,1),(1002,12,2),(1003,10,10),(1003,12,1),(1004,11,2),(1004,10,1),(1005,10,4);`,
          tables: ['customers', 'orders', 'order_items', 'products'],
          starter: `SELECT o.order_id, oi.product_id, c.name, c.email, p.name, p.price, oi.qty
FROM customers c
LEFT JOIN orders o ON o.customer_id = c.customer_id
LEFT JOIN order_items oi ON oi.order_id = o.order_id
LEFT JOIN products p ON p.product_id = oi.product_id;`,
          solution: `SELECT oi.order_id, oi.product_id, c.name, c.email, p.name, p.price, oi.qty
FROM order_items oi
JOIN orders o ON o.order_id = oi.order_id
JOIN customers c ON c.customer_id = o.customer_id
JOIN products p ON p.product_id = oi.product_id;`,
          hints: [
            `The starter returns 10 rows, not 8. Look at the last two: Dev and Eve, with NULLs where the line should be.`,
            `The grain is one row per <em>line</em>, so start <code>FROM order_items</code> and walk out along the foreign keys.`,
            `Every line has an order, a customer and a product, so plain inner <code>JOIN</code>s lose nothing and add nothing.`,
          ],
          explain: `Eight lines, eight rows. Starting from <code>customers</code> with LEFT JOINs adds Dev (order 1006 has no lines) and Eve (no orders); starting from <code>products</code> would add the Lamp. Pick the table whose grain matches the result, then follow its foreign keys.`,
        },
        {
          kind: 'sql', title: 'Orders and revenue per customer',
          prompt: `Same four tables. One row per customer, <b>including customers with no orders</b>: columns name, <code>orders</code> (number of orders placed, counting an order even if it has no lines yet), <code>revenue</code> (sum of <code>qty × price</code>, 0 if none). Order by <code>revenue</code> descending, then name.`,
          setup: `CREATE TABLE customers (customer_id INTEGER PRIMARY KEY, name TEXT, email TEXT);
CREATE TABLE products (product_id INTEGER PRIMARY KEY, name TEXT, price REAL);
CREATE TABLE orders (order_id INTEGER PRIMARY KEY, customer_id INT REFERENCES customers);
CREATE TABLE order_items (order_id INT REFERENCES orders, product_id INT REFERENCES products, qty INT, PRIMARY KEY (order_id, product_id));
INSERT INTO customers VALUES (1,'Ana','ana@new.com'),(2,'Ben','ben@mail.com'),(3,'Caro','caro@mail.com'),(4,'Dev','dev@mail.com'),(5,'Eve','eve@mail.com');
INSERT INTO products VALUES (10,'Pen',2.50),(11,'Notebook',6.00),(12,'Mug',9.00),(13,'Lamp',25.00);
INSERT INTO orders VALUES (1001,1),(1002,1),(1003,2),(1004,3),(1005,2),(1006,4);
INSERT INTO order_items VALUES (1001,10,3),(1001,11,1),(1002,12,2),(1003,10,10),(1003,12,1),(1004,11,2),(1004,10,1),(1005,10,4);`,
          tables: ['customers', 'orders', 'order_items', 'products'],
          starter: `SELECT c.name, COUNT(o.order_id) AS orders, SUM(oi.qty * p.price) AS revenue
FROM customers c
JOIN orders o ON o.customer_id = c.customer_id
JOIN order_items oi ON oi.order_id = o.order_id
JOIN products p ON p.product_id = oi.product_id
GROUP BY c.customer_id, c.name
ORDER BY revenue DESC, c.name;`,
          solution: `SELECT c.name,
       COUNT(DISTINCT o.order_id) AS orders,
       COALESCE(SUM(oi.qty * p.price), 0) AS revenue
FROM customers c
LEFT JOIN orders o ON o.customer_id = c.customer_id
LEFT JOIN order_items oi ON oi.order_id = o.order_id
LEFT JOIN products p ON p.product_id = oi.product_id
GROUP BY c.customer_id, c.name
ORDER BY revenue DESC, c.name;`,
          ordered: true,
          hints: [
            `The starter’s inner joins drop Dev and Eve. Every join from <code>customers</code> outward must be a <code>LEFT JOIN</code>.`,
            `After joining the lines, Ana’s orders appear 3 times. <code>COUNT(DISTINCT o.order_id)</code> counts orders, not lines.`,
            `<code>SUM</code> over no rows is NULL, not 0. Wrap it: <code>COALESCE(SUM(oi.qty * p.price), 0)</code>.`,
          ],
          explain: `Ben 2 orders / 44, Ana 2 / 31.5, Caro 1 / 14.5, Dev 1 / 0, Eve 0 / 0. Three traps in one query: inner joins drop customers with no orders, <code>COUNT(o.order_id)</code> counts lines (Ana and Ben would show 3), and <code>SUM</code> of nothing is NULL.`,
        },
      ],
    },
    { // 6 — RECAP
      chapter: 'recap', short: 'The payoff',
      title: 'Each fact in exactly one place',
      body: [
        `There is an old mnemonic for 3NF: every non-key attribute depends on <b>the key, the whole key, and nothing but the key</b> — 1NF gives you the key, 2NF the <em>whole</em> key, 3NF <em>nothing but</em> the key. Read our four tables back and each clause holds, column by column.`,
        `The payoff is that every fact now lives in <em>exactly one place</em>: change a customer’s email once, add a product with no orders, delete the last order without losing anyone. The anomalies are gone. The cost is <b>joins</b> — to reassemble the original wide row you now stitch four tables back together. When reads dominate and that join cost bites, <span class="term">denormalization</span> is the deliberate reverse: copy a fact back in, on purpose, and own the redundancy with your eyes open.`,
      ],
      callout: { kind: 'insight', text: 'The key, the whole key, and nothing but the key. Normalize for correctness; denormalize, deliberately, only when read speed demands it.' },
      metrics: { normalForm: '3NF', redundancy: 3, anomalies: 0, duplication: 0 },
      scene: { view: 'recap', note: 'The 3NF layout — atomic, whole-key, no transitive deps — each fact stored once.' },
    },
  ],
};
