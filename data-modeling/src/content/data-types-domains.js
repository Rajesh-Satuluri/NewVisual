/* content/data-types-domains.js — the "Data Types & Domains" lesson, as DATA.
   Same shape as the other Modeling Foundations lessons: each step is
   { chapter, short, title, body[], callout, changes?, metrics, scene }.
   `scene` is a view-snapshot consumed by db/data-types-domains-scene.js and
   rendered through the shared course shell on the flat schema canvas. */

export const dataTypesDomainsLesson = {
  id: 'data-types-domains',
  title: 'Data Types & Domains',
  group: 'Modeling Foundations',
  summary: 'Every attribute draws from a domain — a type plus the set of legal values — and constraints narrow that domain so the database rejects bad data at the door instead of trusting the application to behave.',
  minutes: 8,
  level: 'beginner',
  metrics: ['attributes', 'columns', 'constraints', 'integrity'],
  legend: [],
  goals: [
    { text: 'A domain is a type together with its set of legal values', step: 0 },
    { text: 'Pick the narrowest primitive type the fact allows', step: 1 },
    { text: 'Constraints narrow a broad type to the exact legal set', step: 2 },
    { text: 'An enumeration is a small controlled vocabulary', step: 3 },
    { text: 'Loose typing is data the model can no longer trust', step: 4 },
    { text: 'Type early, type narrow, and enforce it', step: 5 },
  ],

  check: {
    q: `Order status is a closed list, but operations adds a new fulfillment state every month or two. Which way of closing the domain fits best?`,
    answer: 0,
    options: [
      { text: `A small reference table with a foreign key, so a new status is a plain INSERT.`, why: `Right. All three closed-set options reject a typo like “Shippd”, but a reference table changes with an INSERT instead of altering a type.` },
      { text: `A native enum type, since it is the strictest way to rule out typos like “Shippd”.`, why: `An enum is no stricter than a CHECK or a lookup table. It is the most rigid: adding values means ALTER TYPE, and removing or reordering means rebuilding it.` },
      { text: `A free-text varchar with a length limit, so new states never need a schema change.`, why: `That reopens the domain: “Shippd”, “SHIPPED” and “done” all get stored as distinct statuses, and typos become silent corruption.` },
      { text: `A separate boolean column per status, so each new state is just one more column.`, why: `Each new state would be a schema change, and nothing stops two flags being true at once. The domain is not a closed vocabulary any more.` },
    ],
  },

  steps: [
    { // 0 — DOMAINS
      chapter: 'setup', short: 'Domains',
      title: 'A domain is a set of legal values',
      body: [
        `When we say an attribute is an integer, we are really saying something sharper: its values are drawn from the <span class="term">domain</span> of integers — a named <em>set</em> of values a column is allowed to hold. A <code>Product</code> has a <code>price</code>, a <code>name</code>, a <code>created</code> date; each draws from its own domain.`,
        `The <b>type</b> is the first and broadest cut at that domain. <code>int</code>, <code>text</code>, <code>date</code>, <code>bool</code>, <code>decimal</code> each name a distinct set of legal values, and fixing the type is the first thing the model does to stop a column from holding nonsense — a <code>date</code> column can never store <code>"banana"</code>, because that value is not in the domain.`,
      ],
      callout: { kind: 'insight', text: 'A type is not decoration — it is a membership test. Declaring a domain tells the database which values to accept and, just as importantly, which to reject.' },
      aside: [
        { kind: 'practice', text: `A type really is a membership test the engine runs: insert <code>'banana'</code> into a Postgres <code>date</code> column and you get <code>ERROR: invalid input syntax for type date</code> before the row is ever stored.` },
        { kind: 'gotcha', text: `Weak-typing modes blur this: MySQL in its old non-strict mode would coerce an out-of-range or bad value to <code>0</code> or a truncated string and only warn. Strict mode (default since 5.7) turns those into errors — check which mode you're on.` },
      ],
      metrics: { attributes: 5, columns: 5, constraints: 0, integrity: 60 },
      scene: { view: 'domain', note: 'Every Product attribute draws its legal values from a domain — its type.' },
    },
    { // 1 — PRIMITIVES
      chapter: 'technique', short: 'Primitives',
      title: 'Primitive types',
      body: [
        `Every engine ships a core set of <span class="term">primitive types</span>: <code>int</code> for whole numbers, <code>varchar(n)</code> for bounded text, <code>date</code> and <code>timestamp</code> for points in time, <code>boolean</code> for true/false, and <code>numeric</code>/<code>decimal</code> for exact fractional money. Each is a ready-made domain you attach to a column.`,
        `The craft is choosing the <b>narrowest</b> type the fact allows. A quantity that is always a small whole number does not need a <code>decimal</code>; a status that is yes-or-no is a <code>boolean</code>, not <code>varchar</code>. A narrow type is self-documenting and lets the database store, index and validate the column more cheaply — every value it rejects is a bug caught for free.`,
      ],
      callout: { kind: 'tip', text: 'Money is decimal, never float: binary floating point cannot represent 0.10 exactly. The type you choose is a promise about what the value means.' },
      aside: [
        { kind: 'practice', text: `Pick the narrowest: a Postgres <code>smallint</code> (2 bytes, max 32767) for a small count instead of <code>bigint</code> (8 bytes), <code>varchar(120)</code> instead of unbounded <code>text</code> when a real limit exists.` },
        { kind: 'tryit', text: `See floating-point drift yourself: <code>SELECT 0.1 + 0.2;</code> evaluated as <code>double</code> gives <code>0.30000000000000004</code>, while <code>numeric</code>/<code>decimal</code> gives exactly <code>0.3</code>. That difference is the whole reason money is <code>decimal</code>.` },
      ],
      changes: ['~ price → decimal', '~ in_stock → boolean', '~ name → varchar(120)'],
      metrics: { attributes: 5, columns: 5, constraints: 0, integrity: 65 },
      scene: { view: 'primitives', note: 'Product columns, each given the narrowest primitive type its fact allows.' },
    },
    { // 2 — CONSTRAINTS
      chapter: 'technique', short: 'Constraints',
      title: 'Constraints narrow the domain',
      body: [
        `A type is a broad domain — <code>int</code> admits every whole number, including negatives and zero. Real facts are narrower. A <span class="term">constraint</span> shrinks the type’s domain to the exact set of legal values: <code>NOT NULL</code> forbids absence, <code>CHECK (price &gt; 0)</code> forbids non-positive prices, a length limit caps text.`,
        `Each constraint moves a rule out of the application and into the <b>schema</b>, where the database enforces it on every write, from every client, forever. The domain of <code>price</code> is no longer "any decimal" but "a decimal greater than zero" — and a negative price is now impossible to store, not merely discouraged.`,
      ],
      callout: { kind: 'insight', text: 'type + constraints = the true domain. A constraint in the schema is enforced once by the database; the same rule in application code must be re-enforced everywhere and is one forgotten path from failing.' },
      aside: [
        { kind: 'practice', text: `Each is one clause: <code>NOT NULL</code>, <code>CHECK (price > 0)</code>, <code>varchar(120)</code>. Postgres even lets you package them as a reusable <code>CREATE DOMAIN price_t AS numeric CHECK (VALUE > 0)</code>.` },
        { kind: 'gotcha', text: `A <code>CHECK</code> passes when its expression is unknown, not just when true: <code>CHECK (price > 0)</code> does <em>not</em> reject a <code>NULL</code> price, because <code>NULL > 0</code> is unknown. If price must exist, you still need a separate <code>NOT NULL</code>.` },
      ],
      changes: ['+ NOT NULL on name, price', '+ CHECK (price > 0)', '+ varchar(120) length cap'],
      metrics: { attributes: 5, columns: 5, constraints: 3, integrity: 80 },
      scene: { view: 'constraints', note: 'NOT NULL and CHECK constraints narrow Product’s types to their legal values.' },
    },
    { // 3 — ENUMERATIONS
      chapter: 'technique', short: 'Enumerations',
      title: 'Enumerated domains',
      body: [
        `Some domains are simply a short, fixed list. An order’s <code>status</code> is one of <code>{new, paid, shipped}</code> and nothing else — a <span class="term">controlled vocabulary</span>. An enumerated domain names that list explicitly, so the column accepts only a value drawn from it.`,
        `This beats a free-text <code>varchar</code>, which would cheerfully store <code>"Shippd"</code>, <code>"SHIPPED"</code> and <code>"done"</code> as three distinct statuses. Whether you model it as a native <code>enum</code>, a <code>CHECK (status IN (...))</code>, or a small reference table, the effect is the same: the set of legal values is closed, and typos become storage errors instead of silent data corruption.`,
      ],
      callout: { kind: 'tip', text: 'An enumeration turns "any string" into a closed set. Choose a reference table over a native enum when the list changes often — adding a value should not mean altering a type.' },
      aside: [
        { kind: 'practice', text: `Three real ways to close the set: a native <code>CREATE TYPE status AS ENUM ('new','paid','shipped')</code> in Postgres, a <code>CHECK (status IN (...))</code>, or a lookup table with a foreign key. All three forbid <code>'Shippd'</code>.` },
        { kind: 'gotcha', text: `A Postgres native <code>ENUM</code> is rigid: you can <code>ALTER TYPE … ADD VALUE</code>, but removing or reordering values means rebuilding the type, and adding one inside a transaction was disallowed in older versions. A reference table changes with a plain <code>INSERT</code>.` },
      ],
      changes: ['+ Order entity', '~ status ∈ {new, paid, shipped}', '+ CHECK status IN (...)'],
      metrics: { attributes: 6, columns: 6, constraints: 4, integrity: 85 },
      scene: { view: 'enum', note: 'Order.status draws from the enumerated domain {new, paid, shipped}.' },
    },
    { // 4 — MISMATCH
      chapter: 'tradeoff', short: 'Mismatch',
      title: 'The cost of loose typing',
      body: [
        `Skip the discipline and the costs arrive later, disguised as ordinary bugs. A date stored as <code>text</code> sorts <code>"10/02"</code> before <code>"9/30"</code> and cannot answer "orders in the last week". Money stored as <code>float</code> drifts by fractions of a cent until the ledger no longer balances. The column still accepts the value — it just stops meaning what you think.`,
        `Loose typing is data the model can no longer <b>trust</b>. Every query that touches a mistyped column must defensively parse, cast and second-guess it, and the database can no longer reject bad input because the domain was never narrowed in the first place. The fix — a real <code>date</code>, a real <code>decimal</code> — is cheap on day one and a painful migration on day one thousand.`,
      ],
      callout: { kind: 'warn', text: 'A loose type does not fail loudly; it fails quietly, as wrong answers to correct queries. The database can only protect data whose domain you told it.' },
      aside: [
        { kind: 'practice', text: `The classic failure is dates as text: <code>'10/02'</code> sorts before <code>'9/30'</code> lexically, and <code>WHERE created > now() - interval '7 days'</code> can't be used at all. A real <code>date</code> column fixes both for free.` },
        { kind: 'gotcha', text: `Money as <code>double</code> accumulates rounding — sum enough <code>0.10</code>s and the ledger drifts by a cent. Migrating to <code>numeric</code> later means rewriting the column and every value, versus one keystroke on day one.` },
      ],
      changes: ['✗ created stored as text', '✗ price stored as float', '✓ created date · price decimal'],
      metrics: { attributes: 6, columns: 6, constraints: 4, integrity: 72 },
      scene: { view: 'mismatch', note: 'A text date and a float price — the correctly-typed columns beside them.' },
    },
    { // 5 — RECAP
      chapter: 'recap', short: 'Summary',
      title: 'Type early, type narrow',
      body: [
        `A domain is a <b>type</b> plus the set of <b>legal values</b> within it, and the model builds that domain in layers: pick the narrowest primitive, add constraints to forbid absence and illegal values, and close open-ended lists with an enumeration. Each layer hands the database another rule it will enforce for you.`,
        `Do this at design time and bad data is rejected at the door, where it is cheap to refuse. Skip it and the same bad data settles into the tables, where it is expensive to find and dangerous to trust. Type early, type narrow, and let the schema — not the application — be the guardian of what is allowed.`,
      ],
      callout: { kind: 'insight', text: 'domain = type + legal values; constraints and enumerations enforce it. The schema is the one place a rule holds for every writer, forever.' },
      aside: [
        { kind: 'practice', text: `Postgres <code>CREATE DOMAIN</code> literally encodes "type + legal values" as a named type with its constraint attached, reusable across tables — the lesson's definition made executable.` },
        { kind: 'gotcha', text: `Narrow has a limit: over-tight types bite later — a <code>varchar(20)</code> phone column fails the first international number, a <code>smallint</code> id overflows past 32767. "Narrowest the fact allows" means the fact's true range, not the smallest type that fits today's data.` },
      ],
      metrics: { attributes: 6, columns: 6, constraints: 5, integrity: 92 },
      scene: { view: 'recap', note: 'Type, constraint and enumeration — the three layers that define a domain.' },
    },
  ],
};
