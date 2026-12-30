/* content/modeling-quiz.js — the "Modeling Quiz" page, as DATA.

   A Mastery & Review page: a scored question bank across the whole course,
   grouped into eight sets by topic. Each step introduces one set (what it
   draws on, which lessons to revisit), shows a small picture of the ideas it
   tests, and carries the set itself as `quiz: [{ q, answer, options }]`,
   rendered by renderQuiz (db/learn-cards.js) with a running score.

   Every question is a scenario grounded in what a lesson teaches; distractors
   are the misconceptions those lessons warn about. 57 questions in all. */

export const modelingQuizLesson = {
  id: 'modeling-quiz',
  title: 'Modeling Quiz',
  group: 'Mastery & Review',
  summary: 'A 57-question bank across the whole course, in eight scored sets: foundations and ER, normalization, dimensional modeling, NoSQL, graphs, evolution and time, product analytics, and application patterns. Every question is a scenario, and every answer explains itself.',
  minutes: 45,
  level: 'intermediate',
  metrics: ['qzSet', 'qzQs', 'qzBank'],
  legend: [],
  goals: [
    { text: 'Foundations & ER: keys, cardinality, NULLs and types', step: 0 },
    { text: 'Normalization: dependencies, 2NF to 4NF, when to denormalize', step: 1 },
    { text: 'Dimensional: grain, additivity, SCDs, bridges, conformance', step: 2 },
    { text: 'NoSQL: keys from access patterns, hot keys, indexes', step: 3 },
    { text: 'Graph & semantic: traversal, trees, RDF, resolution', step: 4 },
    { text: 'Evolution & time: migrations, compatibility, history', step: 5 },
    { text: 'Product analytics: active users, retention, funnels, sessions', step: 6 },
    { text: 'Application patterns: bookings, ledgers, tenants, deletes', step: 7 },
  ],

  steps: [
    /* ─────────────────────────────────────────────────────────────────── */
    { // 0 — foundations & ER
      chapter: 'setup', short: 'Foundations',
      title: 'Set 1 — Foundations & ER',
      body: [
        `The bank has eight sets, one per part of the course, and each set keeps its own score below the picture. Answer in order or jump around; a wrong pick explains the mistake and lets you try again, and a right pick says why it is right. Your answers are saved in this browser.`,
        `This first set is the ground floor: where a <span class="term">foreign key</span> goes, why a <span class="term">natural key</span> that can change is expensive, what <code>NULL</code> does to a <code>WHERE</code> clause, how a <span class="term">weak entity</span> is keyed, why money is never a float, and the difference between cardinality and participation.`,
        `If a question stings, the matching lessons are Keys &amp; Identifiers, Relationships &amp; Cardinality, Null Semantics, Weak &amp; Strong Entities, Data Types &amp; Domains and ER → Relational Mapping.`,
      ],
      callout: { kind: 'tip', text: 'Read each scenario for the one fact that decides it (a NULL, a missing UNIQUE, a key that can change) before looking at the options.' },
      aside: [
        { kind: 'interview', text: `Interviewers rarely ask for definitions. They put a small schema on the screen and ask what breaks: two profiles for one user, an email change that rewrites millions of rows, a count that silently drops NULLs. Say what breaks, then which constraint prevents it.` },
      ],
      metrics: { qzSet: '1 / 8', qzQs: 7, qzBank: 7 },
      beats: [
        { say: 'Set 1 tests the ground floor of every model: keys, relationships, NULLs and types.', show: ['Set 1 · Foundations & ER'], para: 1,
          fx: [{ sweep: ['Q1 · FK on the many side', 'Q2 · a key that changes', 'Q3 · NULL in WHERE', 'Q4 · a weak entity’s key'] }] },
        { say: 'One customer, many orders: the foreign key lives on the many side, and NOT NULL makes every order have its customer.', show: ['customers', 'orders', '1 : N'], para: 1,
          fx: [{ draw: ['orders.customer_id', 'customers.customer_id'] }, { tag: ['orders', 'NOT NULL FK'], tone: 'info', at: 700 }] },
        { say: 'A primary key that users can edit would cascade through every foreign key; the surrogate never moves.', show: ['customers'], para: 1,
          fx: [{ pulse: 'customers.customer_id' }, { tag: ['customers', 'email: UNIQUE, not PK'], tone: 'good', at: 600 }] },
        { say: 'A comparison with NULL is UNKNOWN, so WHERE drops the row.', show: ['NULL <> x is UNKNOWN'], para: 1,
          fx: [{ pulse: 'NULL <> x is UNKNOWN' }] },
        { say: 'Seven questions in this set. Wrong answers explain the mistake; the score is saved as you go.', show: ['Set 1 · Foundations & ER'], para: 0,
          fx: [{ sweep: ['Q5 · money and floats', 'Q6 · participation', 'Q7 · 1:1 needs UNIQUE'] }] },
      ],
      quiz: [
        {
          q: `A customer can own many gift cards, and each card belongs to exactly one customer. A teammate stores them as <code>customers.gift_card_ids = '17,18,23'</code>. What is the better design?`,
          answer: 1,
          options: [
            { text: `A join table customer_gift_cards(customer_id, card_id)`, why: `That models many-to-many. A card has exactly one owner, so the extra table adds a join and, without a UNIQUE on card_id, even lets a card get two owners.` },
            { text: `A customer_id foreign key on gift_cards, NOT NULL`, why: `Right. In a 1:N relationship the foreign key sits on the many side; NOT NULL gives every card its one owner, and the packed list disappears.` },
            { text: `A gift_card_id foreign key column on customers`, why: `One column on the customer can point at only one card, so the second card has nowhere to go. The key belongs on the many side.` },
            { text: `Keep the list, but store it as a JSON array`, why: `A JSON array is still many values in one cell: no foreign key per card, no index on a card id, and nothing stops a card being listed under two customers.` },
          ],
        },
        {
          q: `users is keyed by <code>email</code>, and orders, reviews and sessions all reference <code>users.email</code>. Product now lets people change their email. What does that cost?`,
          answer: 3,
          options: [
            { text: `Nothing: ON UPDATE CASCADE makes it a one-row change`, why: `CASCADE automates the rewrite, but it still rewrites every referencing row in every child table, under locks. The cost is hidden, not gone.` },
            { text: `It breaks uniqueness, since two users may share an email`, why: `Email can be kept unique perfectly well. The problem is not uniqueness but that the key value itself moves.` },
            { text: `Nothing, as long as the email column is indexed`, why: `An index makes lookups fast; it does nothing about the foreign keys that copied the old value into other tables.` },
            { text: `Every child row is rewritten; use a surrogate key`, why: `Right. A natural key that changes cascades through every foreign key. A surrogate id never changes, and UNIQUE on email keeps its real-world rule.` },
          ],
        },
        {
          q: `couriers has 10 rows: 4 with vehicle = 'bike', 3 with 'car', and 3 where vehicle is NULL. What does <code>SELECT COUNT(*) FROM couriers WHERE vehicle &lt;&gt; 'bike'</code> return?`,
          answer: 0,
          options: [
            { text: `3`, why: `Right. NULL &lt;&gt; 'bike' is UNKNOWN, and WHERE keeps only TRUE rows, so the three NULL couriers drop out along with the bikes.` },
            { text: `6`, why: `That treats NULL as “some other vehicle”. A comparison with NULL is UNKNOWN, not TRUE, so those rows are filtered out.` },
            { text: `10`, why: `The predicate does filter: the four bikes are FALSE and the three NULLs are UNKNOWN. Neither kind of row survives WHERE.` },
            { text: `0`, why: `One NULL does not poison the whole query. Only the rows whose comparison is UNKNOWN vanish; the three cars still count.` },
          ],
        },
        {
          q: `Every concert hall has a seat labelled “A12”, and a seat cannot exist without its hall. Which key design states that rule?`,
          answer: 2,
          options: [
            { text: `PRIMARY KEY (seat_label), unique across all halls`, why: `A12 exists in every hall, so the label alone collides. A partial key is unique only within its owner.` },
            { text: `A surrogate seat_id as the only key`, why: `The surrogate identifies rows, but nothing stops two “A12” rows in the same hall. The real-world rule has gone unstated.` },
            { text: `PRIMARY KEY (hall_id, seat_label), hall_id → halls`, why: `Right. A seat is a weak entity: its identity is the owner’s key plus a partial key, and the identifying foreign key ties it to its hall.` },
            { text: `PRIMARY KEY (hall_id), with seat_label as a column`, why: `That allows only one seat per hall. The owner’s key on its own identifies the hall, not a seat in it.` },
          ],
        },
        {
          q: `Prices are stored as DOUBLE PRECISION. A finance report sums ten 0.10 charges and prints 0.9999999999999999. What is the right fix?`,
          answer: 3,
          options: [
            { text: `Wrap every report total in ROUND(…, 2)`, why: `Rounding hides the symptom in one report while the stored values stay inexact; the next SUM or equality test drifts again.` },
            { text: `Switch to REAL, which stores decimals exactly`, why: `REAL is a smaller binary float, so it is even less precise. No binary floating-point type represents 0.10 exactly.` },
            { text: `Store prices as text and parse them in the app`, why: `Text gives up the domain entirely: no arithmetic, no CHECK on range, and every reader must parse it the same way.` },
            { text: `Use NUMERIC(12,2), or integer cents, for money`, why: `Right. Money is decimal, never float: NUMERIC or integer minor units store 0.10 exactly, so sums reconcile to the cent.` },
          ],
        },
        {
          q: `On the diagram, every order must have a customer, but a customer may have no orders yet. Which schema says exactly that?`,
          answer: 1,
          options: [
            { text: `customers.first_order_id NOT NULL, FK to orders`, why: `That forces every customer to have an order, the opposite of the rule, and makes the very first insert circular.` },
            { text: `orders.customer_id NOT NULL, FK to customers`, why: `Right. NOT NULL on the many side makes participation total for orders, and nothing on customers forces them to own an order.` },
            { text: `orders.customer_id as a nullable FK to customers`, why: `A nullable foreign key makes the relationship optional for orders, so an order without a customer would be accepted.` },
            { text: `A trigger that rejects customers with no orders`, why: `That enforces total participation on the customer side, which the rule explicitly does not want: a new customer has no orders yet.` },
          ],
        },
        {
          q: `users and profiles are meant to be 1:1. profiles has <code>user_id bigint NOT NULL REFERENCES users</code> and nothing more. A bug calls “create profile” twice for user 42. What happens?`,
          answer: 0,
          options: [
            { text: `Both inserts succeed: user 42 now has two profiles`, why: `Right. A foreign key proves the user exists, not that it is used once. Without UNIQUE (user_id) the 1:1 has quietly become 1:N.` },
            { text: `The second insert fails on the foreign key`, why: `The foreign key only checks that user 42 exists, which it does both times. It says nothing about how many rows point at it.` },
            { text: `The second insert replaces the first profile`, why: `A plain INSERT never overwrites; that would take an upsert. Without a unique rule, both rows are stored.` },
            { text: `The second insert fails, as NOT NULL implies unique`, why: `NOT NULL only forbids missing values. Uniqueness is a separate constraint, and nobody declared it here.` },
          ],
        },
      ],
      scene: { view: 'foundations', note: 'Set 1 — keys, 1:N foreign keys, NULL logic, weak-entity keys, money types, participation and 1:1.' },
    },

    /* ─────────────────────────────────────────────────────────────────── */
    { // 1 — normalization
      chapter: 'technique', short: 'Normalization',
      title: 'Set 2 — Normalization',
      body: [
        `Normalization questions are really questions about <span class="term">functional dependencies</span>: which column determines which. Find the determinant and the normal form names itself. A column that depends on <em>part</em> of a composite key breaks 2NF; one that depends on another non-key column breaks 3NF; a determinant that is not a candidate key breaks BCNF; two independent lists in one table break 4NF.`,
        `The set ends with the other half of the skill: knowing when <em>not</em> to normalize further, or when to denormalize, and refusing to do it on a hunch. Revisit Functional Dependencies, Second Normal Form, Third Normal Form, Boyce–Codd Normal Form, 4NF &amp; 5NF and Denormalization Tradeoffs.`,
      ],
      callout: { kind: 'insight', text: 'Write the dependency as an arrow before naming a normal form. course_id → course_title on a key of (student_id, course_id) is 2NF; order_id → customer_id → city is 3NF.' },
      aside: [
        { kind: 'interview', text: `“What’s wrong with this table?” is the classic opener. A strong answer names the dependency, the anomaly it causes (update, insert or delete), the decomposition that removes it, and then volunteers the cost: one more join on the read path.` },
      ],
      metrics: { qzSet: '2 / 8', qzQs: 7, qzBank: 14 },
      beats: [
        { say: 'Set 2 is about dependencies: which column determines which, and which normal form that breaks.', show: ['Set 2 · Normalization'], para: 0,
          fx: [{ sweep: ['Q1 · part of the key', 'Q2 · a fact with no home', 'Q3 · 3NF on purpose', 'Q4 · two independent lists'] }] },
        { say: 'course_title depends on course_id alone, which is only part of the key: a partial dependency.', show: ['enrollments_wide', 'course_id → course_title'], para: 0,
          fx: [{ draw: ['enrollments_wide.course_id', 'enrollments_wide.course_title'], tone: 'bad' }, { tag: ['enrollments_wide.course_title', 'partial dep'], tone: 'bad', at: 700 }] },
        { say: 'Decompose: course facts move to courses, and enrollments keeps only what needs the whole key.', show: ['enrollments_wide', 'enrollments', 'courses'], para: 0,
          fx: [{ split: 'enrollments_wide' }, { grow: 'courses', at: 500 }, { tag: ['enrollments.grade', 'whole key'], tone: 'good', at: 900 }] },
        { say: 'The last questions ask when to stop: keep a dependency enforceable, and denormalize only what measurement says hurts.', show: ['Set 2 · Normalization'], para: 1,
          fx: [{ sweep: ['Q5 · find the key', 'Q6 · measure first', 'Q7 · a list in a cell'] }] },
      ],
      quiz: [
        {
          q: `enrollments(student_id, course_id, grade, course_title) is keyed by (student_id, course_id). Renaming a course means updating hundreds of rows. Which rule is broken?`,
          answer: 2,
          options: [
            { text: `1NF, because course_title repeats on many different rows`, why: `Repetition across rows is not a 1NF problem; every cell here is atomic. The redundancy comes from a dependency.` },
            { text: `3NF, because course_title depends on a non-key column`, why: `course_id is part of the key, not a non-key column. Depending on part of a composite key is the 2NF case.` },
            { text: `2NF: course_title depends on course_id, part of the key`, why: `Right. A partial dependency: move course_title into courses(course_id, course_title), and enrollments keeps only what needs the whole key, like grade.` },
            { text: `None of them: every column depends on the full key`, why: `course_title is determined by course_id alone. That partial dependency is exactly why one rename touches hundreds of rows.` },
          ],
        },
        {
          q: `orders(order_id, customer_id, customer_city). Sales wants to record a new customer’s city at signup, before any order exists. Why can’t they, and what removes the problem?`,
          answer: 0,
          options: [
            { text: `It’s a customer fact; move city to customers`, why: `Right. order_id → customer_id → customer_city is transitive. Customer facts belong in customers, where they can exist with zero orders.` },
            { text: `customer_city needs a NOT NULL constraint on orders`, why: `A constraint on orders cannot help: there is no order row yet to hold the city. The fact is in the wrong table.` },
            { text: `They can insert an order row with a NULL order_id`, why: `A primary key is never NULL. Fake order rows that only hold customer facts are exactly the insertion anomaly 3NF removes.` },
            { text: `It is a 2NF problem: split orders on order_id`, why: `orders has a single-column key, so it cannot break 2NF. The dependency runs through a non-key column: that is 3NF.` },
          ],
        },
        {
          q: `teaching(student, course, instructor): each instructor teaches one course, and (student, course) determines the instructor. Why might you deliberately stop at 3NF here?`,
          answer: 1,
          options: [
            { text: `The BCNF split loses rows when you join it back`, why: `Splitting on the determinant instructor is lossless: the join rebuilds every row. The cost is elsewhere.` },
            { text: `BCNF loses a dependency no single key can enforce`, why: `Right. After the split no table holds both sides of that dependency, so no single key can enforce it. Keeping 3NF is a defensible call.` },
            { text: `3NF is the stricter of the two forms, so it is safer`, why: `It is the other way round: BCNF is the stricter form, with no exception for prime attributes.` },
            { text: `The BCNF tables need more storage than the 3NF one`, why: `Storage is not the issue; the decomposition removes redundancy. The trade is about which dependency you can still enforce.` },
          ],
        },
        {
          q: `chef_skills_cuisines(chef, skill, cuisine) pairs every skill with every cuisine, though the two lists are independent. Chef Ana has 2 skills and 4 cuisines. How many rows, and what is the fix?`,
          answer: 3,
          options: [
            { text: `6 rows; the table is already normalized`, why: `Independent lists stored together multiply, not add: 2 × 4 = 8 rows, and every extra row is a pairing nobody asserted.` },
            { text: `8 rows; add a surrogate key to each row`, why: `A surrogate key changes nothing about the cartesian product. The problem is two independent facts sharing one table.` },
            { text: `6 rows; move the cuisine names into a lookup table`, why: `The count is 2 × 4 = 8, and a lookup table for cuisine names still leaves skills and cuisines paired row by row.` },
            { text: `8 rows; split into chef_skills and chef_cuisines`, why: `Right. Two independent multivalued facts in one table break 4NF; one table per list stores 2 + 4 = 6 rows of real information.` },
          ],
        },
        {
          q: `R(A, B, C, D) has A → B, B → C and C → D. A teammate says the key must be AB, because B also appears on a left side. Who is right?`,
          answer: 0,
          options: [
            { text: `A alone is a key: its closure reaches B, C and D`, why: `Right. Start from {A}, apply A → B, then B → C, then C → D: the closure is the whole relation, and a minimal such set is a candidate key.` },
            { text: `AB is the key, as the teammate says`, why: `AB is a superkey, but not minimal: B is already implied by A. A candidate key keeps nothing spare.` },
            { text: `ABCD is the only key, since every column is needed`, why: `The whole row is always a superkey, but A alone already determines every other column.` },
            { text: `There is no key, because D determines nothing`, why: `Every relation has at least one key. D being on no left side just means D is in no key.` },
          ],
        },
        {
          q: `A product page joins products to brands on every request. Profiling shows the join takes 2% of the page time and the image service 80%. A teammate wants to copy brand_name into products. What do you say?`,
          answer: 2,
          options: [
            { text: `Do it: denormalizing always makes reads faster`, why: `It removes a join that costs 2%. The copy brings a sync problem and barely moves the page time.` },
            { text: `Do it, with a trigger to keep brand_name in sync`, why: `A keeper is required if you denormalize, but the measurement says this join is not the bottleneck, so the trade buys nothing.` },
            { text: `Don’t: measure says the join isn’t the bottleneck`, why: `Right. Measure first and denormalize only the part that hurts. The image service is the 80%, so that is where the work goes.` },
            { text: `Snowflake brands out into a separate dimension`, why: `brands is already its own table, and snowflaking is a warehouse idea. It adds joins and does nothing about the 80%.` },
          ],
        },
        {
          q: `posts.tags holds strings like 'sql,etl,python'. A search for posts tagged “sql” uses <code>WHERE tags LIKE '%sql%'</code>. What goes wrong, and what is the fix?`,
          answer: 1,
          options: [
            { text: `Only speed; a B-tree index on tags fixes it`, why: `A leading-wildcard LIKE cannot use a B-tree index, and speed is not the main bug: the match itself is wrong.` },
            { text: `It matches 'nosql' too; use a post_tags table`, why: `Right. The engine sees one opaque string. One tag per row in post_tags(post_id, tag) makes the match exact, indexable and joinable.` },
            { text: `Nothing goes wrong if tags are always lower-case`, why: `Case is not the problem: 'nosql' contains 'sql' in lower case too. The match is a substring test on a packed list.` },
            { text: `Use tag1, tag2 and tag3 columns instead`, why: `Fixed slots are a repeating group: a cap of three tags, and every search must test all three columns.` },
          ],
        },
      ],
      scene: { view: 'normalization', note: 'Set 2 — partial and transitive dependencies, BCNF vs 3NF, 4NF, keys by closure, and when to denormalize.' },
    },

    /* ─────────────────────────────────────────────────────────────────── */
    { // 2 — dimensional
      chapter: 'technique', short: 'Dimensional',
      title: 'Set 3 — Dimensional modeling',
      body: [
        `Warehouse questions start from the <span class="term">grain</span>: what one fact row means. Most wrong totals trace back to a broken grain, a measure summed across the wrong axis, or a join that fans rows out. This set has one of each, plus the history questions: which <span class="term">SCD</span> design answers both “as it was” and “as it is”.`,
        `It also covers the shapes that keep a star honest: one calendar reused in several roles, bridges with weights, factless coverage tables for what did <em>not</em> happen, and conformed dimensions for comparing two processes. Revisit Declaring the Grain, Fact Tables, SCD Types 0–7, Role-Playing Dimensions, Bridge Tables, Factless Fact Tables and Conformed Dimensions.`,
      ],
      callout: { kind: 'insight', text: 'When a total is wrong, check three things in order: is the grain uniform, is the measure additive on this axis, and does any join fan rows out?' },
      aside: [
        { kind: 'interview', text: `For any analytics design, say the grain as one sentence before naming a column: “one row per order line”. Interviewers listen for it, and the follow-ups (a new dimension, a monthly target, a balance) all get answered by checking them against that sentence.` },
      ],
      metrics: { qzSet: '3 / 8', qzQs: 7, qzBank: 21 },
      beats: [
        { say: 'Set 3 starts where every warehouse starts: the grain of the fact table.', show: ['Set 3 · Dimensional', 'grain: one order line'], para: 0,
          fx: [{ pulse: 'grain: one order line' }, { sweep: ['Q1 · two grains in one table', 'Q2 · a semi-additive balance', 'Q3 · as-was and as-is'], at: 500 }] },
        { say: 'Each spoke is many-to-one: many sales, one product row. A join that matches two rows doubles the measure.', show: ['fact_sales', 'dim_product'], para: 0,
          fx: [{ fly: ['fact_sales.product_key', 'dim_product.product_key'], kind: 'read', label: 'join' }, { tag: ['dim_product', 'one row per key'], tone: 'good', at: 800 }] },
        { say: 'History lives in the dimension: Type 2 rows keep the region a sale was booked under.', show: ['dim_customer', 'SCD: per attribute'], para: 0,
          fx: [{ tag: ['dim_customer', 'region: Type 2'], tone: 'info' }, { pulse: 'SCD: per attribute', at: 500 }] },
        { say: 'One dim_date serves every date role, through a separate key for each.', show: ['fact_sales', 'dim_date'], para: 1,
          fx: [{ draw: ['fact_sales.date_key', 'dim_date.date_key'] }, { tag: ['dim_date', 'one calendar'], tone: 'good', at: 600 }] },
        { say: 'The rest: role-playing dates, bridges with weights, coverage for non-events, and conformed dimensions.', show: ['Set 3 · Dimensional'], para: 1,
          fx: [{ sweep: ['Q4 · one calendar, two roles', 'Q5 · fan-out through a bridge', 'Q6 · what did not happen', 'Q7 · compare two processes'] }] },
      ],
      quiz: [
        {
          q: `fact_sales holds one row per order line. Finance also inserts one “monthly total” row per store to reconcile. March revenue on the dashboard is now about double. What happened?`,
          answer: 3,
          options: [
            { text: `The date dimension has duplicate March rows`, why: `A duplicate dimension row does fan facts out, but here the extra amount is exactly the monthly totals sitting in the fact itself.` },
            { text: `Some order lines were loaded into it twice`, why: `Double loading would show duplicate line rows. The cause here is rows of a different grain mixed into the same table.` },
            { text: `SUM is the wrong aggregate for revenue`, why: `Revenue is additive, so SUM is right at a consistent grain. The table broke the grain, not the aggregate.` },
            { text: `Mixed grain: totals and lines in one table`, why: `Right. Mixed grain is silent double-counting. Keep one grain per fact and put the monthly totals in their own aggregate table.` },
          ],
        },
        {
          q: `fact_account_balance is a daily periodic snapshot: one row per account per day. A report shows the Q1 balance as SUM(balance) over all 90 days. What should it show?`,
          answer: 1,
          options: [
            { text: `SUM(balance) over the 90 days, divided by the account count`, why: `Dividing by accounts still adds each account’s balance 90 times. A balance is a level, not a flow, so summing it across days is meaningless.` },
            { text: `The balance on the last day of Q1, summed across accounts`, why: `Right. A balance is semi-additive: sum it across accounts, but across time take the period-end value (or an average), never a sum.` },
            { text: `SUM(balance), since snapshot facts are fully additive`, why: `Snapshot balances are the textbook semi-additive measure. Summing them across time inflates the total ninety-fold.` },
            { text: `MAX(balance) across the quarter for each account`, why: `The peak balance answers a different question. A quarter-end balance report needs the value on the last day.` },
          ],
        },
        {
          q: `Analysts want every sale to show both the product category it was sold under and today’s category, without an extra join. Which SCD design gives both from one dimension row?`,
          answer: 2,
          options: [
            { text: `Type 1: overwrite the category value whenever it changes`, why: `Overwriting keeps only today’s category, so the as-sold category is lost for every past sale.` },
            { text: `Type 3: add a prior_category column beside it`, why: `Type 3 keeps one previous value on one row. A sale from two changes ago cannot recover the category it was sold under.` },
            { text: `Type 6: Type 2 rows plus a current_category column`, why: `Right. Each Type 2 version keeps the as-was category, and a Type 1 current_category stamped on every version gives as-is on the same row.` },
            { text: `Type 0: never change the category after first load`, why: `Type 0 never changes the attribute at all, so neither the history nor today’s value is tracked.` },
          ],
        },
        {
          q: `fct_orders has order_date_key and ship_date_key. The team built dim_order_date and dim_ship_date as two copies of the calendar, and a fiscal-year fix was applied to only one. What is the better model?`,
          answer: 0,
          options: [
            { text: `One dim_date, joined twice under two aliases`, why: `Right. A role-playing dimension is one physical table reached through several keys. One calendar can never disagree with itself.` },
            { text: `Keep both copies, plus a job that syncs them nightly`, why: `A sync job narrows the drift window but keeps two calendars that can disagree. The role belongs in the key, not in a copy.` },
            { text: `Store both dates as plain DATE columns in the fact`, why: `Raw dates lose the fiscal attributes analysts group by, which is the reason the calendar dimension exists.` },
            { text: `Merge them into one dim_date with two rows per day`, why: `Two rows per day would make every date join fan out. One row per day, referenced by two keys, is the design.` },
          ],
        },
        {
          q: `A hospital visit can carry several diagnoses, linked through bridge_visit_diagnosis. Summing fact_visit.cost through the bridge gives about three times the real total. Why, and what is the fix?`,
          answer: 1,
          options: [
            { text: `The bridge has duplicate rows; deduplicate it`, why: `The bridge rows are real pairings. The extra cost comes from joining one visit to its several diagnoses, not from duplicates.` },
            { text: `Each visit joins N diagnoses; use SUM(cost × weight)`, why: `Right. Fan-out repeats the measure once per member. Weights that sum to 1.0 per visit allocate the cost so the total is exact.` },
            { text: `Use AVG(cost) instead of SUM(cost) on the join`, why: `Averaging over fanned-out rows hides the duplication in a different way. Weights on the bridge are what allocate the measure.` },
            { text: `Put one diagnosis_key on fact_visit and drop the bridge`, why: `A single key holds one diagnosis per visit. The bridge exists because the relationship is many-to-many.` },
          ],
        },
        {
          q: `You have fact_attendance: one row per student per class attended. The dean asks which enrolled students never attended a single class this term. What do you need?`,
          answer: 3,
          options: [
            { text: `WHERE attended = 0 on fact_attendance`, why: `There is no row for a class nobody attended: the absence is invisible in an event fact, so there is nothing to filter.` },
            { text: `SUM(attendance_count) = 0, grouped by student and term`, why: `A student who never attended has no rows at all, so they never appear in a group to have a zero.` },
            { text: `COUNT(*) from fact_attendance per student`, why: `That counts attendances. Students with none simply do not appear, and those are the ones the dean wants.` },
            { text: `Coverage of enrolments, anti-joined to attendance`, why: `Right. Coverage records what could have happened; LEFT JOIN it to attendance and keep the rows with no match to see what did not.` },
          ],
        },
        {
          q: `Marketing’s fact_signups uses its own dim_user_mkt; Product’s fact_orders uses dim_user, with different keys and channel names. Leadership wants “orders per signup by channel”. What is the right approach?`,
          answer: 2,
          options: [
            { text: `Join fact_signups directly to fact_orders on user_id`, why: `Joining raw fact to raw fact fans rows out and still leaves two channel vocabularies. Drill-across goes through shared dimensions.` },
            { text: `UNION the two facts and group by channel`, why: `A union stacks rows; it does not reconcile two channel names for the same thing. The labels must mean the same in both facts.` },
            { text: `Conform one dim_user, aggregate each fact, then join`, why: `Right. A conformed dimension gives both facts the same keys and labels; drill-across aggregates each to the shared grain and joins the small results.` },
            { text: `Copy dim_user_mkt’s channel column into fact_orders`, why: `That puts a descriptive attribute in a fact and still leaves two definitions of channel. Conform the dimension instead.` },
          ],
        },
      ],
      scene: { view: 'dimensional', note: 'Set 3 — grain, additivity, SCD design, role-playing dates, bridges, coverage facts and conformed dimensions.' },
    },

    /* ─────────────────────────────────────────────────────────────────── */
    { // 3 — NoSQL
      chapter: 'technique', short: 'NoSQL',
      title: 'Set 4 — NoSQL & access patterns',
      body: [
        `NoSQL questions flip the relational order: list the <span class="term">access patterns</span> first, then shape partition and sort keys so each is one request. Every question here hands you a pattern and a key, and asks whether the key serves it, where the load lands, and what an index or a counter costs on the write side.`,
        `Watch for the three failure shapes the lessons name: an unbounded item or array, a hot key that caps the cluster at one partition, and a read that silently became a scan. Revisit Query-First Design, Single-Table Design, Embedding vs Referencing, Hot Keys &amp; Write Sharding, Secondary Indexes, Materialized Aggregates, Write vs Read Optimization and Time-Series Modeling.`,
      ],
      callout: { kind: 'insight', text: 'Ask of every key: which query does it serve in one request, how evenly do writes spread across it, and does anything under it grow without bound?' },
      aside: [
        { kind: 'interview', text: `In a DynamoDB or Cassandra round, write the access patterns as a numbered list before any key. Then map each to “PK = …, SK = …” or to an index. Saying “pattern 4 needs a GSI, and that doubles writes for those items” is the signal they want.` },
      ],
      metrics: { qzSet: '4 / 8', qzQs: 7, qzBank: 28 },
      beats: [
        { say: 'Set 4: every key is judged by the query it serves, and by where its writes land.', show: ['Set 4 · NoSQL'], para: 0,
          fx: [{ sweep: ['Q1 · newest orders first', 'Q2 · an array that grows', 'Q3 · a date as partition key'] }] },
        { say: 'One partition per customer, sorted by order time: “newest 20” is one Query over a contiguous run.', show: ['PK = CUST#42', 'Query ↓ · Limit 20'], para: 0,
          fx: [{ sweep: ['PK = CUST#42.ORDER#2024-06-03', 'PK = CUST#42.ORDER#2024-06-01', 'PK = CUST#42.ORDER#2024-05-28'] }, { pulse: 'Query ↓ · Limit 20', at: 900 }] },
        { say: 'A pattern the base key can’t serve needs a second access path: an index, paid for on every write.', show: ['GSI1 · STATUS#late', 'PK = CUST#42'], para: 0,
          fx: [{ fly: ['PK = CUST#42', 'GSI1 · STATUS#late'], kind: 'write', label: 'copy' }, { tag: ['GSI1 · STATUS#late', 'async'], tone: 'warn', at: 900 }] },
        { say: 'Coarse keys concentrate load: one date or one celebrity post caps the cluster at one partition.', show: ['hot key → shard #0–#9'], para: 1,
          fx: [{ pulse: 'hot key → shard #0–#9', tone: 'bad' }] },
        { say: 'The rest: indexes across partitions, counters, fan-out choices and time-bucketed keys.', show: ['Set 4 · NoSQL'], para: 1,
          fx: [{ sweep: ['Q4 · across every customer', 'Q5 · a viral like count', 'Q6 · fan out on write?', 'Q7 · a sensor that never stops'] }] },
      ],
      quiz: [
        {
          q: `In DynamoDB the app must show a customer’s orders, newest first, 20 at a time. Which key design serves each page with one request?`,
          answer: 0,
          options: [
            { text: `PK = CUST#42, SK = ORDER#&lt;placed_at&gt;`, why: `Right. The partition groups the customer’s orders and the sort key orders them by time, so each page is one Query with Limit 20 over a contiguous run.` },
            { text: `PK = ORDER#&lt;id&gt;; Scan with a filter on customer_id`, why: `A Scan reads the whole table and filters afterwards. Its cost grows with every order in the system, not with one customer’s.` },
            { text: `PK = &lt;order date&gt;; Query each day and merge`, why: `A date key scatters one customer’s orders across many partitions and makes today’s partition hot for every writer.` },
            { text: `PK = &lt;status&gt;, SK = &lt;customer_id&gt;`, why: `Status has a handful of values, so a couple of partitions take all the traffic, and the results aren’t ordered by time.` },
          ],
        },
        {
          q: `A posts collection embeds every comment in an array. Most posts get a few comments, but viral ones get tens of thousands. What is the problem, and the usual fix?`,
          answer: 2,
          options: [
            { text: `None: a MongoDB document can grow as large as it needs`, why: `MongoDB caps a document at 16 MB, and every new comment rewrites and re-reads the whole growing document long before that.` },
            { text: `Move every post into a collection of its own`, why: `The problem is not where posts live but one array that grows with usage. A collection per post multiplies the problem.` },
            { text: `Unbounded: reference comments, embed the latest few`, why: `Right. Anything that grows with usage is unbounded. Store comments as their own documents and embed only a capped subset for the first screen.` },
            { text: `Add a multikey index on the comments array field`, why: `An index speeds lookups but does nothing about document size or the cost of rewriting a huge array on every new comment.` },
          ],
        },
        {
          q: `Clickstream events go to DynamoDB with partition key = event date (“2024-06-01”). The table has plenty of total capacity, yet writes are throttled all day. Why?`,
          answer: 3,
          options: [
            { text: `The table needs a larger provisioned capacity`, why: `Capacity is spread across partitions. Raising the table total does not lift the limit on the single partition all the writes go to.` },
            { text: `Dates are a poor choice of sort key for event data`, why: `The date is the partition key here, and the trouble is placement: every write of the day hashes to the same partition.` },
            { text: `DynamoDB throttles any table that holds many items`, why: `Item count is not the limit. Throughput per partition is, and a date key sends a whole day’s writes to one partition.` },
            { text: `One partition takes the day’s writes; add a suffix`, why: `Right. A coarse time key is a hot key in a hash-partitioned store. A suffix like #0–#9, or a high-cardinality key, spreads the writes.` },
          ],
        },
        {
          q: `Orders are stored under PK = CUST#id. Operations now needs “all orders with status 'late'” across every customer. Which index serves it?`,
          answer: 1,
          options: [
            { text: `An LSI with status as the alternate sort key`, why: `An LSI keeps the base partition key, so it can only reorder within one customer. It cannot gather orders across customers.` },
            { text: `A GSI keyed on a sparse “late” attribute`, why: `Right. A GSI repartitions the data under a new key, so one Query finds every late order; a sparse attribute keeps only late orders in the index.` },
            { text: `A filter expression on a Query per customer`, why: `That is one Query per customer, millions of them, and filters apply after the items are read and paid for.` },
            { text: `No index; DynamoDB can query any attribute`, why: `Without a key or an index on status, the only way to find those items is a full Scan of the table.` },
          ],
        },
        {
          q: `A post’s like count is computed with a Query that counts its LIKE items on every page view. A viral post has 2 million likes. What do the access-pattern lessons suggest?`,
          answer: 2,
          options: [
            { text: `Cache the Query result in the browser for a minute`, why: `Each browser still runs the full count once, so millions of viewers still trigger millions of partition scans.` },
            { text: `Add a GSI on post_id to make the count faster`, why: `A GSI is another copy keyed for lookups; counting through it still reads every like item.` },
            { text: `Keep a counter updated on each write`, why: `Right. Precompute on write so the read is one item. The counter is now a hot write key, so shard it and reconcile against the raw likes.` },
            { text: `Count the likes nightly and show yesterday’s number`, why: `That trades the scan for a stale number and still scans the whole partition once a day. An incremental counter is exact and cheap.` },
          ],
        },
        {
          q: `In a social app the average user follows 200 accounts, posts once a day and opens the feed 20 times a day. One account has 10 million followers. Which feed design fits?`,
          answer: 0,
          options: [
            { text: `Fan out on write, except the big account`, why: `Right. Reads dominate, so precompute feeds on write. The 10-million-follower account would flood the write path, so its posts are merged in on read.` },
            { text: `Fan out on read for everyone, to keep writes cheap`, why: `With 20 reads per post, assembling 200 timelines on every open makes the dominant operation the expensive one.` },
            { text: `Fan out on write for everyone, the big account included`, why: `One post by that account becomes 10 million writes and lags every feed. That is exactly the case hybrids exist for.` },
            { text: `Store all posts in one table and sort at read time`, why: `That is fan-out on read with an even bigger scan. The feed read is the operation to make cheap.` },
          ],
        },
        {
          q: `Sensor readings use PK = sensor_id, SK = ts. After two years, busy sensors hit partition size limits, and old raw points can’t be expired cheaply. What is the standard fix?`,
          answer: 3,
          options: [
            { text: `Make ts the partition key and sensor_id the sort key`, why: `Then every write at the same instant lands together, and “this sensor, last hour” scatters across partitions.` },
            { text: `Move old readings into a GSI with a different key`, why: `A GSI copies items; it doesn’t remove them from the base partition, which keeps growing.` },
            { text: `Keep each sensor’s readings in one large document`, why: `That is the unbounded-array problem in another form: one item that grows forever and is rewritten on each reading.` },
            { text: `Bucket the key by month, add TTL and rollups`, why: `Right. A time bucket bounds each partition; TTL expires raw points automatically, and hourly or daily rollups keep the long-range signal.` },
          ],
        },
      ],
      scene: { view: 'nosql', note: 'Set 4 — keys from access patterns, unbounded items, hot keys, GSI vs LSI, counters, fan-out and time buckets.' },
    },

    /* ─────────────────────────────────────────────────────────────────── */
    { // 4 — graph & semantic
      chapter: 'technique', short: 'Graph',
      title: 'Set 5 — Graph & semantic models',
      body: [
        `Graph questions are about <em>depth</em> and about where facts live. A traversal follows edges, so its cost tracks the neighbourhood it touches; a join pays an index probe per frontier row per hop. Trees, RDF statements and merged entities each have a modelling move the lessons teach: closure tables, reification, transitive merging into a golden record.`,
        `The last question is about the semantic layer, where one definition serves every tool, including a wrong one. Revisit Graph vs Relational Traversal, Modeling Hierarchies &amp; Trees, RDF &amp; Triples, Entity Resolution, Ontologies &amp; Taxonomies and Semantic / Metrics Layer.`,
      ],
      callout: { kind: 'tip', text: 'Before choosing a graph, ask how many hops the hot queries take. One hop: stay relational. Four hops, in milliseconds: that is the graph’s home ground.' },
      aside: [
        { kind: 'interview', text: `“Would you use a graph database here?” is a judgement question. Name the query depth, the fan-out (any supernodes?), and whether the workload is mostly traversal or mostly totals. A graph that also has to answer “revenue by month” needs a warehouse beside it.` },
      ],
      metrics: { qzSet: '5 / 8', qzQs: 6, qzBank: 34 },
      beats: [
        { say: 'Set 5 opens with a fraud ring: accounts linked through shared devices and cards.', show: ['Set 5 · Graph', 'acct:A', 'device:D7', 'acct:B'], para: 0,
          fx: [{ pulse: 'acct:A', tone: 'bad' }, { sweep: ['device:D7', 'acct:B', 'card:C9', 'acct:C'], at: 500 }] },
        { say: 'Each hop follows an edge from the node in hand; a join would pay an index probe per row, per hop.', show: ['acct:A', 'device:D7', 'acct:B', 'card:C9', 'acct:C'], para: 0,
          fx: [{ fly: ['acct:A', 'device:D7'], kind: 'read', label: 'hop 1' }, { fly: ['device:D7', 'acct:B'], kind: 'read', label: 'hop 2', at: 700 }, { fly: ['acct:B', 'card:C9'], kind: 'read', label: 'hop 3', at: 1400 }, { fly: ['card:C9', 'acct:C'], kind: 'read', label: 'hop 4', at: 2100 }] },
        { say: 'acct:C is four hops from the flagged account, found without scanning the accounts nobody touches.', show: ['acct:C'], para: 0,
          fx: [{ tag: ['acct:C', '4 hops'], tone: 'warn' }] },
        { say: 'The other questions: closure tables for trees, reified statements, transitive merges and governed metrics.', show: ['Set 5 · Graph'], para: 1,
          fx: [{ sweep: ['Q2 · a tree read on every page', 'Q3 · a fact about a fact', 'Q4 · matches that chain', 'Q5 · a fact nobody stored', 'Q6 · one wrong definition'] }] },
      ],
      quiz: [
        {
          q: `A fraud team wants every account linked to a flagged one through shared devices or cards, up to four hops away, answered in milliseconds. Why do they consider a graph model?`,
          answer: 1,
          options: [
            { text: `Graph databases store more data per node`, why: `Storage density is not the point. The question is how much work each extra hop costs.` },
            { text: `Hops follow edges instead of self-joins`, why: `Right. Deep relationship queries are where the per-hop gap compounds: traversal cost follows the neighbourhood, a join pays index probes for every frontier row.` },
            { text: `SQL cannot express a four-hop query at all`, why: `SQL can, with self-joins or a recursive CTE. It just gets expensive as the frontier grows with each hop.` },
            { text: `Graphs are faster for every kind of query`, why: `Graphs are weak at bulk scans and totals. Their edge is deep, connected questions like this one.` },
          ],
        },
        {
          q: `Categories are stored as category(id, parent_id). “All descendants of Electronics” runs on every page view, and the tree changes about once a month. Which relational design suits this best?`,
          answer: 0,
          options: [
            { text: `A closure table of every ancestor–descendant pair`, why: `Right. Reads become one indexed lookup; writes cascade into many pairs, which is cheap when the tree changes monthly.` },
            { text: `Keep parent_id and run a recursive CTE on each view`, why: `It works, but it pays a join per level on every page view, the opposite of what a read-heavy, rarely changing tree needs.` },
            { text: `Store each subtree as a comma-separated list`, why: `A packed list can’t be joined or constrained, and every move of a category means string surgery on many rows.` },
            { text: `Copy the whole category path into each product`, why: `That duplicates the hierarchy everywhere, so the monthly change becomes a mass rewrite with drift risk.` },
          ],
        },
        {
          q: `An RDF store holds <code>:ada :worksAt :acme</code>. You now need a confidence score and a source on that particular statement. How does plain RDF model it?`,
          answer: 2,
          options: [
            { text: `Add a confidence property to the :worksAt edge`, why: `That is the property-graph way. Plain RDF triples have no edge properties.` },
            { text: `Make the object a literal like "acme (0.8)"`, why: `A literal ends the path: :acme is no longer a resource you can walk to, and the score is buried in a string.` },
            { text: `Reify the statement as a node with more triples`, why: `Right. Without edge properties, qualifying a statement means turning it into a resource with its own subject, predicate, object, confidence and source triples.` },
            { text: `Store the score in a separate relational table instead`, why: `That splits one fact across two systems and two identity schemes. RDF can express it natively by reification.` },
          ],
        },
        {
          q: `Entity resolution scores record pairs against a 0.9 match threshold. A–B scores 0.93, B–C 0.91, and A–C only 0.60. What happens to A, B and C?`,
          answer: 3,
          options: [
            { text: `A and B merge; C stays apart because A–C is low`, why: `Matches chain transitively: B matches C, so C joins the same cluster even though A–C scored low.` },
            { text: `Nothing merges until all three pairs pass`, why: `The process merges matched pairs and chains them; it does not require every pair in a cluster to clear the threshold.` },
            { text: `B is copied into two separate golden records`, why: `Each source record belongs to exactly one golden record. B links A and C into one cluster.` },
            { text: `All three merge into one golden record, via B`, why: `Right. Matches chain transitively, which is how a chain of good scores can pull in a weak pair; the review band exists to catch that.` },
          ],
        },
        {
          q: `Your ontology says Car is a subclass of Vehicle, and the data says <code>:myCar a :Car</code>. A query for every :Vehicle returns :myCar, though nobody stored that triple. Why?`,
          answer: 0,
          options: [
            { text: `A reasoner inferred it from the class hierarchy`, why: `Right. The subclass rule lets the reasoner derive :myCar a :Vehicle. The derived fact is computed, not stored.` },
            { text: `The data loader wrote the triple twice by mistake`, why: `Nothing was duplicated: the fact was derived. Inference is the point of declaring subclass-of in an ontology.` },
            { text: `Vehicle is just an alias for the Car class`, why: `Vehicle is a broader class, not a synonym. Every Car is a Vehicle, but not every Vehicle is a Car.` },
            { text: `SPARQL ignored the class named in the query`, why: `The query did filter on :Vehicle. It matched because the reasoner added the inferred type.` },
          ],
        },
        {
          q: `After a semantic layer goes live, every dashboard agrees on revenue. Then someone finds the shared revenue metric has counted refunds as sales for months. What does this show?`,
          answer: 2,
          options: [
            { text: `Semantic layers can’t define metrics net of refunds`, why: `A metric is a named formula; it can subtract refunds. The issue is that the wrong formula was approved.` },
            { text: `Each dashboard should keep its own revenue SQL`, why: `That brings back three disagreeing numbers. The fix is governance on the one definition, not removing it.` },
            { text: `One shared definition spreads a mistake too`, why: `Right. One definition means one fix propagates everywhere, but so does one mistake. Treat metrics as reviewed, versioned code.` },
            { text: `The warehouse tables were wrong, not the metric`, why: `The tables recorded refunds correctly; the metric’s formula chose to count them as sales.` },
          ],
        },
      ],
      scene: { view: 'graph', note: 'Set 5 — traversal depth, closure tables, RDF reification, transitive entity merges, inference and governed metrics.' },
    },

    /* ─────────────────────────────────────────────────────────────────── */
    { // 5 — evolution, time & scale
      chapter: 'technique', short: 'Evolution',
      title: 'Set 6 — Evolution, time & scale',
      body: [
        `A live schema changes while it is being read and written, so every question here asks what holds <em>during</em> the change. <span class="term">Expand/contract</span> keeps old and new code correct at every instant; schema compatibility decides which side may upgrade first; and history is kept on purpose, with a second clock when you must reproduce what you once believed.`,
        `The scale questions are about doing less work: read the change log instead of re-reading tables, drop a partition instead of deleting rows, replay an immutable log or a raw bronze layer instead of patching derived data. Revisit Expand / Contract Migration, Backward / Forward Compatibility, Bitemporal Modeling, Change Data Capture Modeling, Partitioning for Scale, Event / Append-Only Modeling and Medallion Architecture.`,
      ],
      callout: { kind: 'insight', text: 'For any migration, list the states the system passes through and check each one against the oldest code still running. If one state breaks it, split the change.' },
      aside: [
        { kind: 'interview', text: `“Rename this column with zero downtime” is a favourite follow-up. A strong answer is the five-step sequence (add, dual-write, backfill, switch reads, drop later) plus one sentence on why the drop must be a separate release.` },
      ],
      metrics: { qzSet: '6 / 8', qzQs: 7, qzBank: 41 },
      beats: [
        { say: 'Set 6 is change under load: every intermediate state must work for the oldest code still running.', show: ['Set 6 · Evolution'], para: 0,
          fx: [{ sweep: ['Q1 · rename with no downtime', 'Q2 · consumers upgrade first', 'Q3 · reproduce April’s report'] }] },
        { say: 'Expand adds display_name beside fullname; nothing that reads fullname breaks.', show: ['Expand', 'users'], para: 0,
          fx: [{ grow: 'users.display_name' }, { tag: ['users.display_name', 'nullable'], tone: 'info', at: 500 }] },
        { say: 'Transition: dual-write and backfill until every row has both columns.', show: ['Transition', 'users'], para: 0,
          fx: [{ fly: ['users.fullname', 'users.display_name'], kind: 'write', label: 'backfill' }] },
        { say: 'Contract last, in a later release: only then does fullname go.', show: ['Contract', 'users'], para: 0,
          fx: [{ ghost: 'users.fullname' }, { tag: ['users', 'fullname dropped later'], tone: 'warn', at: 400 }] },
        { say: 'The rest: change logs, partition drops, replaying logs and rebuilding from bronze.', show: ['Set 6 · Evolution'], para: 1,
          fx: [{ sweep: ['Q4 · states between polls', 'Q5 · retention without DELETE', 'Q6 · a buggy projection', 'Q7 · a new dedupe rule'] }] },
      ],
      quiz: [
        {
          q: `You must rename users.fullname to display_name on a service deployed pod by pod, with no downtime. Which plan works?`,
          answer: 3,
          options: [
            { text: `ALTER TABLE … RENAME COLUMN in one release`, why: `During the rollout, old pods still query fullname, which no longer exists. The rename breaks whichever side lags.` },
            { text: `Add display_name and drop fullname in the same release`, why: `Old pods still read and write fullname mid-rollout. The drop must wait for a later release.` },
            { text: `Create a view named users that renames the column`, why: `A view can help readers, but writes and the data migration still need a plan; on its own it migrates nothing.` },
            { text: `Add, dual-write, backfill, switch reads, then drop`, why: `Right. Expand, transition, contract: every intermediate state works for both old and new code, so pods can roll over at their own pace.` },
          ],
        },
        {
          q: `Consumers upgrade first to schema v2, which adds a field loyalty_tier with no default. The topic still holds v1 records. What happens when the new consumers read them?`,
          answer: 1,
          options: [
            { text: `They read fine, since unknown fields are ignored`, why: `Ignoring unknown fields is what lets old readers handle new data. Here a new reader needs a field the old data lacks.` },
            { text: `They fail on v1 records: no value, no default`, why: `Right. Adding a field without a default breaks backward compatibility. With a default, the new reader fills the gap the old data left.` },
            { text: `The registry rewrites v1 records into v2 format`, why: `A registry checks and stores schemas; it never rewrites records already in the topic.` },
            { text: `They read v1 records with loyalty_tier = NULL`, why: `Only if v2 declares a default (such as null in a union). Without one there is nothing to fill in.` },
          ],
        },
        {
          q: `A customer table tracks valid time only. In June a clerk backdates a correction: the customer was gold from March, not silver. An auditor asks you to reproduce April’s report exactly. What is missing?`,
          answer: 0,
          options: [
            { text: `Transaction time: when each belief was recorded`, why: `Right. Valid time says when a fact was true; transaction time says when you believed it. Without it, the correction erased what April’s report saw.` },
            { text: `A second valid-time column that holds the end date`, why: `The table already has a validity period. The gap is a second, independent axis for when each row was recorded.` },
            { text: `A Type 1 overwrite of the tier column`, why: `Overwriting would destroy even the valid-time history. The auditor needs more history, not less.` },
            { text: `A soft-delete flag on the old silver row`, why: `A flag says a row was removed, not when the database believed what. Reproducing a report needs the recording time.` },
          ],
        },
        {
          q: `A sync job polls <code>orders WHERE updated_at &gt; :last</code> every 5 minutes. Analytics needs every status an order passed through, but fast orders go placed → paid → shipped between two polls. What fixes it?`,
          answer: 2,
          options: [
            { text: `Poll every minute instead of every five`, why: `A shorter interval narrows the gap but never closes it; any two changes inside one interval still collapse into one.` },
            { text: `Add an index on updated_at to poll faster`, why: `The index speeds the poll; it does not let the poll see states that were overwritten before it ran.` },
            { text: `Log-based CDC from the write-ahead log`, why: `Right. Polling reads current state and misses intermediate changes; the write-ahead log holds every change, in order, deletes included.` },
            { text: `Compare full table snapshots between polls`, why: `A diff of snapshots still sees only the state at each poll. Anything that changed twice in between is lost.` },
          ],
        },
        {
          q: `events is one 4 TB table. A nightly DELETE of rows older than 13 months runs for hours, bloats the table and blocks writes. What design fixes retention?`,
          answer: 1,
          options: [
            { text: `Add an index on event_time to speed the DELETE`, why: `The index finds the rows faster, but deleting billions of rows is still billions of writes, dead tuples and vacuum work.` },
            { text: `Partition by month; drop old partitions`, why: `Right. Dropping a whole range partition is a metadata operation: no scan, no mass delete, no lock storm.` },
            { text: `Hash-partition by user_id into 16 partitions`, why: `Hash partitions spread load but mix all months in every partition, so retention still means deleting rows everywhere.` },
            { text: `Run the DELETE in small batches during the day`, why: `Batching softens the locks but keeps all the work, which now competes with daytime traffic. A partition drop removes it.` },
          ],
        },
        {
          q: `In an event-sourced cart, a bug in the projection code double-counted discounts for three days. The events themselves are correct. What is the fix?`,
          answer: 3,
          options: [
            { text: `Append correcting events for every affected cart`, why: `The events are right; appending corrections would make the log say something that never happened. The bug is in the fold.` },
            { text: `Edit the stored events to match the totals`, why: `Events are immutable facts. Editing them to fit a buggy view destroys the source of truth.` },
            { text: `Patch the wrong totals in the projection by hand`, why: `Hand patches leave the bug in the code and a view nobody can rebuild faithfully. Fix the fold and replay.` },
            { text: `Fix the fold and replay the log`, why: `Right. Current state is a fold over the log. Correct the code, replay the unchanged events, and the projection comes back right.` },
          ],
        },
        {
          q: `Analysts want last year’s data deduplicated with a new rule. Bronze is the raw, append-only landing zone; silver and gold are derived from it. What does this layering let you do?`,
          answer: 0,
          options: [
            { text: `Rerun silver and gold from bronze with the new rule`, why: `Right. Bronze keeps raw data exactly as it arrived, so any cleaning step can be changed and replayed forward to rebuild the layers above.` },
            { text: `Nothing: the old duplicates were already deleted`, why: `Deduplication happened in silver. Bronze kept every original record, which is exactly why it is the replay point.` },
            { text: `Edit the gold tables directly, as they are smallest`, why: `Gold is derived. Editing it by hand leaves silver and gold out of step, and the next rebuild undoes it.` },
            { text: `Re-ingest the whole year from every source system`, why: `Sources may no longer have the data. Bronze exists so that you never need to go back to them.` },
          ],
        },
      ],
      scene: { view: 'evolution', note: 'Set 6 — expand/contract, compatibility, transaction time, CDC, partition drops, replay and the bronze layer.' },
    },

    /* ─────────────────────────────────────────────────────────────────── */
    { // 6 — product analytics
      chapter: 'insight', short: 'Analytics',
      title: 'Set 7 — Product analytics',
      body: [
        `Product metrics are distinct counts over windows of an event log, so most traps are about <em>definitions</em>: which window, which unit, which day boundary, which denominator. Two dashboards that disagree are usually both right about different questions. This set checks that you can tell which question a number answers.`,
        `It also checks the plumbing under the metrics: a cumulative table instead of re-scanning 28 days, sessions from inactivity gaps, an identity map for logged-out users, a lookback window for late events, and deterministic window functions. Revisit DAU / MAU &amp; Cumulative Tables, Retention &amp; Cohorts, Funnel Analysis, Sessionization, Event &amp; Telemetry Schemas, A/B Experiment Data, Late Data &amp; Idempotent Loads and SQL Patterns on the Model.`,
      ],
      callout: { kind: 'insight', text: 'Every product metric needs four words written next to it: unit, window, day boundary and denominator. Most disagreements are one of those four.' },
      aside: [
        { kind: 'interview', text: `In the SQL round, state the metric definition out loud before typing, then the trap you are avoiding (“COUNT DISTINCT, not COUNT”; “only cohorts at least 7 days old”). Interviewers score the definition as much as the query.` },
      ],
      metrics: { qzSet: '7 / 8', qzQs: 8, qzBank: 49 },
      beats: [
        { say: 'Set 7: metrics over an event log, where the definition decides the number.', show: ['Set 7 · Product analytics'], para: 0,
          fx: [{ sweep: ['Q1 · MAU without the scan', 'Q2 · two D7 retentions', 'Q3 · a weekly funnel', 'Q4 · count the sessions'] }] },
        { say: 'A funnel narrows: each step counts only people who reached the previous step first, inside the window.', show: ['viewed · 4,000', 'added to cart · 2,600', 'purchased · 1,700'], para: 0,
          fx: [{ sweep: ['viewed · 4,000', 'added to cart · 2,600', 'purchased · 1,700'] }, { tag: ['purchased · 1,700', '42.5% overall'], tone: 'info', at: 1100 }] },
        { say: 'Sessions are computed from silence: a gap longer than the rule starts a new one.', show: ['gap > 30 min → new session'], para: 1,
          fx: [{ pulse: 'gap > 30 min → new session' }] },
        { say: 'And the unit you randomize is the unit you analyse.', show: ['hash(user) → analyse users'], para: 1,
          fx: [{ pulse: 'hash(user) → analyse users' }, { tag: ['hash(user) → analyse users', 'not sessions'], tone: 'warn', at: 500 }] },
        { say: 'The rest: identity across devices, late events and tie-breaking in window functions.', show: ['Set 7 · Product analytics'], para: 1,
          fx: [{ sweep: ['Q5 · logged out, then in', 'Q6 · the unit of analysis', 'Q7 · events that arrive late', 'Q8 · a top-3 that flickers'] }] },
      ],
      quiz: [
        {
          q: `MAU is computed daily by scanning 28 days of raw events, and the job slows down as the product grows. With a cumulative users table, what does each day’s run read?`,
          answer: 2,
          options: [
            { text: `The same 28 days of events, from a smaller table`, why: `A cumulative table removes the window scan. The point is that history is already folded into each user’s row.` },
            { text: `Only today’s events; yesterday is not needed`, why: `Today’s events alone can’t say who was active in the last 28 days. The previous snapshot carries that.` },
            { text: `Yesterday’s snapshot plus today’s activity`, why: `Right. Each user’s row carries a 28-day activity bitmap: one day in, one snapshot in, one snapshot out, whatever the window.` },
            { text: `Every past snapshot, to rebuild the history`, why: `Snapshots build on each other day by day. A normal run needs only the most recent one.` },
          ],
        },
        {
          q: `In a cohort of 1,000 March 1 signups, 150 were active on day 7 exactly and 450 on at least one of days 1–7. A dashboard switch moves “D7 retention” from 15% to 45%. What changed?`,
          answer: 0,
          options: [
            { text: `The definition of the D7 window`, why: `Right. Same users, same events, a different window. Retention numbers can only be compared under one written definition.` },
            { text: `The cohort got much better after the switch`, why: `Nothing about the users changed. The number moved because the question being counted changed.` },
            { text: `The new dashboard double-counts active users`, why: `450 is a correct count for “active on any of days 1–7”. It answers a different question than 150 does.` },
            { text: `The denominator dropped from 3,000 to 1,000`, why: `The cohort is 1,000 in both. 15% and 45% are 150 and 450 over the same denominator.` },
          ],
        },
        {
          q: `A weekly funnel report adds up seven daily funnel results. People who view on Monday and buy on Wednesday go missing, and some people count twice. What is the fix?`,
          answer: 3,
          options: [
            { text: `Use COUNT(*) instead of COUNT(DISTINCT user_id)`, why: `That counts events, not journeys, and inflates every step further. Distinctness is not the problem; slicing journeys by day is.` },
            { text: `Average the seven daily conversion rates`, why: `Averaging daily rates still treats each day as separate journeys, and weights a quiet Sunday like a busy Monday.` },
            { text: `Keep only users active on all seven days`, why: `That filters on behaviour after the start and keeps only the most engaged users. It biases the funnel.` },
            { text: `One row per journey, counted on its anchor date`, why: `Right. Journeys and distinct counts don’t add across days. Build per-journey rows with their step times, then count them for any period.` },
          ],
        },
        {
          q: `With a 30-minute inactivity rule, user 101 has events at 10:00, 10:20, 10:55 and 11:10. How many sessions is that?`,
          answer: 1,
          options: [
            { text: `1`, why: `The 35-minute silence between 10:20 and 10:55 is longer than the 30-minute rule, so a new session starts there.` },
            { text: `2`, why: `Right. The gaps are 20, 35 and 15 minutes; only the 35-minute gap exceeds 30, so 10:00–10:20 is one session and 10:55–11:10 the second.` },
            { text: `3`, why: `A session breaks only on a gap over 30 minutes. The 15-minute gap after 10:55 keeps 11:10 in the same session.` },
            { text: `4`, why: `Sessions group events; they are not one per event. Only one of the three gaps is long enough to split.` },
          ],
        },
        {
          q: `People browse logged out, then sign up mid-funnel. The funnel should count each person once, from first anonymous view to purchase. What should the event model do?`,
          answer: 0,
          options: [
            { text: `Keep device_id on every event; map devices to users`, why: `Right. Every event keeps its device; an identity map from device to user, applied at model time, stitches the anonymous start of the journey to the person.` },
            { text: `Drop anonymous events, since they can’t be tied to anyone`, why: `Dropping them removes the top of the funnel and every pre-signup step, which is the part the funnel is about.` },
            { text: `Rewrite past events with the user_id after signup`, why: `Events are written once and never changed. Identity is resolved in the model, not by mutating the log.` },
            { text: `Have the app guess the user_id from the IP address`, why: `IP addresses are shared and change. Stitching belongs in a modelled identity map keyed on a stable device id.` },
          ],
        },
        {
          q: `An experiment assigns variants by hash(salt, user_id). The analyst computes conversion per session and runs a test that treats sessions as independent. What is wrong?`,
          answer: 2,
          options: [
            { text: `Nothing; more sessions means more statistical power`, why: `Sessions from one user are correlated, so treating them as independent overstates the power and understates the error.` },
            { text: `The hash should have used session_id instead`, why: `Users should see one variant across sessions, so hashing users is right. It is the analysis that must follow it.` },
            { text: `The user is the unit hashed, so analyse per user`, why: `Right. The unit you randomize is the unit you analyse: sum each user’s sessions into one row, then compare users across variants.` },
            { text: `Keep only each user’s first session in the analysis`, why: `That throws away data and changes the metric. Aggregating every session to its user keeps all of it, at the right unit.` },
          ],
        },
        {
          q: `A daily job computes DAU for “yesterday” only. Phones that were offline send Mar 5 events on Mar 7, and Mar 5 DAU never changes. What is the fix in the model?`,
          answer: 1,
          options: [
            { text: `Partition the events by arrival date instead`, why: `Then the late events count toward Mar 7, a day they didn’t happen on. Metrics need event time.` },
            { text: `Rebuild a lookback window of recent days each run`, why: `Right. Late events land in the right partition; recomputing the last few event dates, sized from the arrival lag, picks them up.` },
            { text: `Drop events that arrive more than a day after they happen`, why: `That makes the numbers permanently low for exactly the users with poor connectivity.` },
            { text: `Run the same DAU job twice a day instead of once`, why: `A second run of “yesterday” still never revisits Mar 5. The window, not the frequency, is the problem.` },
          ],
        },
        {
          q: `A “top 3 products per category” tile uses <code>ROW_NUMBER() OVER (PARTITION BY category ORDER BY revenue DESC)</code>. Two products tie for 3rd, and the tile flips between them on every refresh. Why?`,
          answer: 3,
          options: [
            { text: `ROW_NUMBER can’t be combined with a PARTITION BY clause`, why: `It can; PARTITION BY just restarts the numbering per category. The flip comes from the tie.` },
            { text: `The revenue column contains NULL values`, why: `NULLs sort consistently first or last. The symptom is two equal values with no rule to choose between them.` },
            { text: `The warehouse caches the result only sometimes`, why: `Caching would make results stable, not flip them. The order among the tied rows is simply undefined.` },
            { text: `Ties are numbered arbitrarily; add a tie-breaker`, why: `Right. ROW_NUMBER always numbers ties apart, in no defined order. Add a unique column to ORDER BY, or use RANK if both should show.` },
          ],
        },
      ],
      scene: { view: 'analytics', note: 'Set 7 — cumulative tables, retention definitions, funnels, sessions, identity, experiments, late data and window ties.' },
    },

    /* ─────────────────────────────────────────────────────────────────── */
    { // 7 — application patterns
      chapter: 'recap', short: 'App patterns',
      title: 'Set 8 — Application data patterns',
      body: [
        `The last set is the backend interview: data that must stay correct while many requests race for it. The pattern behind most answers is the same: put the rule where the database can refuse to break it. A constraint rejects the double booking; a unique idempotency key rejects the second charge; a composite foreign key rejects a cross-tenant pointer; a partial unique index scopes uniqueness to live rows.`,
        `The rest are about time and trust: a day boundary chosen on purpose, ids that don’t leak your volume, polymorphic links with real foreign keys, and a permission cache that can’t outlive a revoke for hours. Revisit Bookings &amp; Inventory, Money &amp; Ledgers, Multi-Tenancy, ID Generation, Soft Delete, Audit &amp; GDPR, Time Zones &amp; Timestamps, Polymorphism, EAV &amp; JSON and Permissions &amp; RBAC.`,
      ],
      callout: { kind: 'tip', text: 'When two requests can race, ask which constraint makes the second one fail. If the answer is “the application checks first”, there is a race.' },
      aside: [
        { kind: 'interview', text: `Backend modelling rounds love “what happens if the client retries?” and “what if two users click at once?”. Answer with a constraint or a conditional write and the exact column it lives on, not with “we check in the service”.` },
        { kind: 'practice', text: `Finished all eight sets? Take the Mock Modeling Interview next: the same ideas, in the order an interviewer asks them, on one product.` },
      ],
      metrics: { qzSet: '8 / 8', qzQs: 8, qzBank: 57 },
      beats: [
        { say: 'Set 8: correctness under races and retries, enforced where the data lives.', show: ['Set 8 · App patterns'], para: 0,
          fx: [{ sweep: ['Q1 · two guests, one room', 'Q2 · a retried transfer', 'Q3 · a cross-tenant pointer', 'Q4 · ids that leak volume'] }] },
        { say: 'Two bookings for room 12 overlap; an exclusion constraint makes the database reject the second.', show: ['bookings'], para: 0,
          fx: [{ pulse: 'bookings.room 12 · [14,16)' }, { cross: 'bookings.room 12 · [15,17)', at: 600 }, { tag: ['bookings', 'EXCLUDE overlap'], tone: 'good', at: 900 }] },
        { say: 'A retried transfer posts a second balanced entry; a unique idempotency key turns the retry into a no-op.', show: ['postings', 'idem key UNIQUE'], para: 0,
          fx: [{ sweep: ['postings.T1 · ada:usd', 'postings.T1 · ben:usd'] }, { tag: ['postings.T2 · ada:usd', 'retry!'], tone: 'bad', at: 700 }, { pulse: 'idem key UNIQUE', at: 1100 }] },
        { say: 'The rest: scoped uniqueness, local day boundaries, real foreign keys and revocation.', show: ['Set 8 · App patterns'], para: 1,
          fx: [{ sweep: ['Q5 · sign up again', 'Q6 · whose yesterday?', 'Q7 · comments on anything', 'Q8 · a fired employee'] }] },
      ],
      quiz: [
        {
          q: `A hotel app checks “is room 12 free for 14–16 June?” with a SELECT, then INSERTs the booking. Two guests booking at the same moment both succeed. What makes the database refuse the second?`,
          answer: 1,
          options: [
            { text: `Wrap the SELECT and INSERT in a READ COMMITTED transaction`, why: `At READ COMMITTED both transactions can read “free” before either inserts. A check inside a transaction is still a hint, not a guard.` },
            { text: `An exclusion constraint on room and stay range`, why: `Right. A constraint makes the database itself reject an overlapping stay, however the requests interleave. A row per room-night under a primary key works too.` },
            { text: `Check again in the application after the INSERT`, why: `A second check after writing is still a read; by then both bookings exist, and undoing one is a support ticket.` },
            { text: `Add an index on room_id to make the check faster`, why: `A faster check shrinks the race window but doesn’t close it. Only a constraint makes the overlap impossible.` },
          ],
        },
        {
          q: `A wallet transfer times out on the client, which retries. Both attempts reached the server, and Ada was charged twice, each entry perfectly balanced. What was missing?`,
          answer: 3,
          options: [
            { text: `Double entry, so the postings sum to zero`, why: `Each entry did sum to zero. Double entry makes every entry correct; it does not stop the same transfer being posted twice.` },
            { text: `A FLOAT amount column, so cents round correctly`, why: `Floats are wrong for money, and they have nothing to do with a duplicated request.` },
            { text: `A trigger that recomputes Ada’s balance`, why: `A recomputed balance would faithfully include both charges. The duplicate is in the entries, not the balance.` },
            { text: `A unique idempotency key per request`, why: `Right. The ledger rule makes each entry correct; a unique idempotency key makes the number of entries correct, so the retry becomes a no-op.` },
          ],
        },
        {
          q: `In a shared-table SaaS schema, tasks.assignee_id references users(id). A bug assigns tenant 1’s task to a user from tenant 2, and the insert succeeds. Which schema change prevents it?`,
          answer: 2,
          options: [
            { text: `An index on tasks(tenant_id, assignee_id) for lookups`, why: `An index speeds tenant queries but checks nothing about which user a task may point at.` },
            { text: `A CHECK that assignee_id is a positive number`, why: `The bad id is a perfectly valid positive number. The rule is about which tenant it belongs to.` },
            { text: `A composite FK (tenant_id, assignee_id) to users`, why: `Right. A single-column foreign key proves the user exists; a composite one on (tenant_id, id) proves it exists in the same tenant.` },
            { text: `Row-level security policies on the users table`, why: `RLS filters what a session reads. It does not make an INSERT into tasks check the target’s tenant.` },
          ],
        },
        {
          q: `Order URLs look like /orders/18234, and a competitor estimates your daily order volume by placing one order each morning. What does the ID Generation lesson suggest?`,
          answer: 0,
          options: [
            { text: `An opaque public_id in URLs, not the internal id`, why: `Right. Sequential internal ids are fine for joins; the outside world gets an opaque id, and an authorisation check still guards every request.` },
            { text: `Switch every primary key to a random UUIDv4`, why: `That hides the count, but pays random inserts and 16-byte keys in every foreign key just to change what a URL shows.` },
            { text: `Start the sequence at a random large number`, why: `The difference between two mornings’ ids still reveals the daily count; the offset hides nothing.` },
            { text: `Hide the id and look orders up by customer email`, why: `Email is personal data and not unique per order; that trades a counting leak for a privacy leak.` },
          ],
        },
        {
          q: `users has soft delete (deleted_at) and UNIQUE (email). Ada deletes her account, then tries to sign up again with the same email and is refused. What is the fix?`,
          answer: 3,
          options: [
            { text: `Drop the UNIQUE constraint on email`, why: `Then live accounts can share emails too. The rule should hold among live rows, not vanish.` },
            { text: `Hard-delete the old row when she signs up a second time`, why: `That destroys the history soft delete was chosen to keep, and puts deletion logic into the signup path.` },
            { text: `Append “-deleted” to the old row’s email`, why: `It works by corrupting data: the stored email is no longer her email, and every report must know the convention.` },
            { text: `A partial unique index WHERE deleted_at IS NULL`, why: `Right. Uniqueness then applies to live rows only, so a deleted row no longer blocks the address, and the history stays.` },
          ],
        },
        {
          q: `Daily revenue is grouped by the UTC date of placed_at. The Tokyo team says “yesterday’s revenue” never matches their own till totals. What is the modelling fix?`,
          answer: 1,
          options: [
            { text: `Store placed_at as timestamp without time zone`, why: `That throws away the instant and makes rows from different zones incomparable. The instant is right; the day boundary is the choice.` },
            { text: `Use Asia/Tokyo days for their report`, why: `Right. A daily rollup needs a deliberate day boundary: the business zone for that team’s numbers, labelled, while placed_at stays a UTC instant.` },
            { text: `Shift every timestamp by +9 hours when loading`, why: `A fixed offset bakes one zone into the data and breaks for every other zone and every DST rule.` },
            { text: `Ask Tokyo to report in UTC like everyone else`, why: `Their tills close on Tokyo days. A metric that can’t match the business day isn’t serving that team.` },
          ],
        },
        {
          q: `comments(commentable_type, commentable_id) can point at a post or a photo. Deleting a photo leaves its comments behind, pointing at nothing. Which design restores database-enforced integrity?`,
          answer: 0,
          options: [
            { text: `Exclusive arc: one real FK per target type`, why: `Right. Each target gets a real foreign key with ON DELETE behaviour, and a CHECK keeps exactly one non-null. A shared supertype table is the other sound option.` },
            { text: `An index on (commentable_type, commentable_id)`, why: `An index speeds lookups but enforces nothing; the type-and-id pair still can’t be a foreign key.` },
            { text: `A nightly job that deletes orphaned comments`, why: `That cleans up after the fact; between runs orphans exist and every query must cope. A constraint prevents them.` },
            { text: `Store comments inside each post and photo as JSON`, why: `That gives up querying comments across types and still puts no constraint on what they reference.` },
          ],
        },
        {
          q: `Permission checks are cached for 6 hours to spare the database. An employee is fired at 9:00 and is still opening documents at 14:00. What is the right change?`,
          answer: 2,
          options: [
            { text: `Raise the TTL to 24 hours and audit access weekly`, why: `A longer TTL makes revoked access last longer, and a weekly audit finds the leak days after it happened.` },
            { text: `Add a deny flag column to every grant row`, why: `Deny modelled as a flag invites the forgotten flag. Deny by default, plus a cache that can’t outlive a revoke, is the fix.` },
            { text: `Size the cache TTL from the revoke deadline`, why: `Right. A cached allow outlives a revoke: decide the acceptable delay (seconds, not hours) and size the TTL from it, or invalidate on revoke.` },
            { text: `Cache only for admins, whose roles change rarely`, why: `Who is cached doesn’t matter; any cached allow keeps working after a revoke until it expires.` },
          ],
        },
      ],
      scene: { view: 'apppatterns', note: 'Set 8 — booking constraints, idempotent ledger entries, tenant-safe keys, public ids, soft delete, time zones and revocation.' },
    },
  ],
};
