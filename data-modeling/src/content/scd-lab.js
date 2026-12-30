/* content/scd-lab.js — the "Slowly-Changing Dimension Lab" lesson, as DATA.
   Same shape as content/normalization-lab.js: each step is { chapter, short,
   title, body[], callout, changes?, metrics, scene }. `scene` is a view-snapshot
   consumed by db/scd-lab-scene.js. A STEPPED lab — one fixed snapshot per step —
   rendered through the shared course shell.

   One concrete change — customer 42 moves from the East region to the West —
   is walked through each slowly-changing-dimension strategy, so you watch the
   same event either erase or preserve the history that the fact table depends on. */

export const scdLabLesson = {
  id: 'scd-lab',
  title: 'Slowly-Changing Dimension Lab',
  group: 'Interactive Labs',
  summary: 'Watch one customer move from East to West, and apply each slowly-changing-dimension strategy to the same change — seeing exactly when a past sale keeps its history and when it is silently rewritten.',
  minutes: 10,
  level: 'intermediate',
  metrics: ['scdVersions', 'dimensions', 'history', 'redundancy'],
  legend: [],
  goals: [
    { text: 'Facts are booked against the dimension row as it stood at the time', step: 0 },
    { text: 'An attribute changes — overwrite the row, or keep the old value too?', step: 1 },
    { text: 'Type 1 overwrites in place — past facts silently re-attribute', step: 2 },
    { text: 'Type 2 adds a dated version — each fact keeps the version it was sold under', step: 3 },
    { text: 'Type 3 stores one prior value in a column — cheap, but a single lookback', step: 4 },
    { text: 'Match the SCD type to how much history each attribute deserves', step: 5 },
  ],

  check: {
    q: `<code>dim_customer</code> tracks region as Type 3 (<code>current_region</code>, <code>prior_region</code>). Customer 42 was East when a 2023 sale was booked, moved to West in 2024 and to North in 2025. What can a report now say about that sale’s region?`,
    answer: 1,
    options: [
      { text: `East, because the sale’s surrogate key still points at the East version.`, why: `That is how Type 2 works. Type 3 keeps one row per customer, so there is no East version for the sale to point at.` },
      { text: `East is lost: the second move pushed it out of <code>prior_region</code>.`, why: `Right. Type 3 has room for exactly one previous value. It answers “before vs after”, not “as of any date”.` },
      { text: `West, because <code>prior_region</code> holds the value at the time of the sale.`, why: `<code>prior_region</code> holds the value just before the latest change, whenever that was. It is not tied to any fact’s date.` },
      { text: `East, because Type 3 shifts each older value into a new column.`, why: `Type 3 adds one previous-value column, not a column per change. A second change overwrites the first previous value.` },
    ],
  },

  steps: [
    { // 0 — SETUP
      chapter: 'setup', short: 'The link',
      title: 'A fact points at a dimension',
      body: [
        `Here is the setup every warehouse has: a <code>fact_sales</code> row records one sale, and it points at <code>dim_customer</code> through a <span class="term">surrogate key</span> — not the business <code>customer_id</code>, but a key the warehouse mints for each row of the dimension. Our sale was booked in <b>2023</b>, when customer 42 lived in the <b>East</b> region, so the fact points at the dimension row that said <em>East</em>.`,
        `That link is the whole point of a dimension: a report can slice <code>fact_sales</code> <b>by region</b> because every sale carries a key into <code>dim_customer</code>. The quiet assumption is that the row it points at still describes the customer <em>as they were when the sale happened</em>. A <span class="term">slowly-changing dimension</span> is what happens when that assumption is tested.`,
      ],
      callout: { kind: 'insight', text: 'A fact is a photograph of a moment. It points at the dimension row that was true then — so what you do to that row later decides what the old photograph shows.' },
      metrics: { scdVersions: 1, dimensions: 1, history: 1, redundancy: 0 },
      scene: { view: 'setup', note: 'fact_sales (2023) → dim_customer via surrogate key; customer 42 is in the East region.' },
    },
    { // 1 — PROBLEM
      chapter: 'problem', short: 'The change',
      title: 'An attribute changes',
      body: [
        `On 1 July 2024 the source system tells us customer 42 has <b>moved to the West region</b>. Same <code>customer_id</code> — it is the same person — but one attribute, <code>region</code>, now has a new value. The natural key did not change; a descriptive column did. This is the defining shape of a slowly-changing dimension.`,
        `Now the fork: what do we do to <code>dim_customer</code>? We can <b>overwrite</b> the region in place so the table always shows the current truth, or we can <b>keep the old value too</b> so that 2023 sale can still see the East it was booked under. The rest of this lab applies the three classic answers to this one change.`,
      ],
      callout: { kind: 'warn', text: 'The question is never "is the new value right?" — it is "does anything still need the old value?" A fact booked under the old value is exactly that something.' },
      changes: ['~ source: customer 42 region East → West', '? overwrite in place — always current', '? keep a version — preserve the past'],
      metrics: { scdVersions: 1, dimensions: 1, history: 1, redundancy: 0 },
      scene: { view: 'change', note: 'The source changes customer 42 region East → West. Overwrite, or version?' },
    },
    { // 2 — TYPE 1
      chapter: 'technique', short: 'Type 1',
      title: 'Type 1: overwrite in place',
      body: [
        `The simplest answer is <span class="term">Type 1</span>: just <code>UPDATE</code> the row. <code>region</code> becomes <em>West</em>, the row count never grows, and every report now reads the current region. For attributes where history genuinely does not matter — a corrected spelling, a fixed typo — this is exactly right.`,
        `But look at the 2023 sale. It still points at the same row, and that row now says <b>West</b>. The sale that happened while the customer was in the East is <em>silently re-attributed</em> to the West — last year's regional totals change today, with no record that they did. Type 1 does not just drop history; it <b>rewrites the past</b>.`,
      ],
      callout: { kind: 'warn', text: 'Type 1 keeps only the current truth. Any fact booked under the old value now reports under the new one — a reporting bug that looks exactly like clean data.' },
      changes: ['~ dim_customer.region = West (in place)', '! 2023 sale now reports as West', '− East value gone — no history kept'],
      metrics: { scdVersions: 1, dimensions: 1, history: 1, redundancy: 0 },
      scene: { view: 'type1', note: 'Type 1: region overwritten to West. The 2023 fact silently re-reads as West — history lost.' },
    },
    { // 3 — TYPE 2
      chapter: 'technique', short: 'Type 2',
      title: 'Type 2: a new dated version',
      body: [
        `<span class="term">Type 2</span> keeps the past. Instead of overwriting, we <b>close</b> the old row — set its <code>effective_to</code> to the day <em>before</em> the change (<code>2024-06-30</code>) and <code>is_current</code> to false — and <b>insert a new row</b> with a fresh surrogate key, the new region, <code>effective_from = 2024-07-01</code>, an open <code>effective_to</code> (<code>9999-12-31</code>), and <code>is_current = true</code>. One natural key, two rows, each with its own inclusive validity window — no day falls in both.`,
        `Now the linkage does the work. The 2023 sale still points at surrogate key <b>1</b> — the <em>East</em> version — so it keeps reporting as East forever. Sales from 1 July 2024 on are booked against surrogate key <b>2</b>, the West version. Each fact permanently remembers the customer <em>as they were when it happened</em>, and an as-of query can always reconstruct the truth of any date.`,
      ],
      callout: { kind: 'insight', text: 'Type 2 is the warehouse default for history. A change is an INSERT, never an UPDATE of the fact-bearing value — so no past fact ever moves.' },
      changes: ['~ v1 closed: effective_to = 2024-06-30, is_current = false', '+ v2 inserted: new surrogate key, region West, is_current = true', '~ 2023 sale → v1 (East) · new sales → v2 (West)'],
      metrics: { scdVersions: 2, dimensions: 1, history: 2, redundancy: 1 },
      scene: { view: 'type2', note: 'Type 2: v1 closed, v2 inserted. Old fact keeps the East version; new facts get West.' },
    },
    { // 4 — TYPE 3
      chapter: 'tradeoff', short: 'Type 3',
      title: 'Type 3: a previous-value column',
      body: [
        `Between "forget everything" and "remember every version" sits <span class="term">Type 3</span>: keep <b>one</b> row, but add a <code>prior_region</code> column beside <code>current_region</code>. When the region changes, the old value slides into <code>prior_region</code> and the new one takes <code>current_region</code>. No new rows, no surrogate-key churn — you can ask "where are they now, and where were they just before?"`,
        `The limits are built in. There is room for exactly <b>one</b> previous value, so a second move overwrites the first — a third region is gone. And because there is still only one row per customer, a fact cannot point at "the version valid in 2023"; Type 3 answers <em>"before vs after"</em>, not <em>"as of any date"</em>. It is a cheap, deliberate middle ground, not full history.`,
      ],
      callout: { kind: 'tip', text: 'Type 3 buys one step of history for the price of one column. Reach for it when "current and previous" is genuinely all anyone asks of an attribute.' },
      changes: ['+ prior_region = East (new column)', '~ current_region = West', '! only one prior value — no per-date lookup'],
      metrics: { scdVersions: 1, dimensions: 1, history: 1, redundancy: 1 },
      scene: { view: 'type3', note: 'Type 3: one row, current_region = West and prior_region = East. One lookback, no row growth.' },
    },
    { // 5 — RECAP
      chapter: 'recap', short: 'The choice',
      title: 'Match the type to the attribute',
      body: [
        `Three answers to one change, and none is "best" in the abstract — each trades history for simplicity differently. <b>Type 1</b> keeps only today and rewrites the past; use it where history is noise. <b>Type 2</b> keeps every dated version and never moves a fact; it is the default when a report must reconstruct the past. <b>Type 3</b> keeps exactly one prior value in a column; use it when "current and previous" is the whole question.`,
        `The decision is per <em>attribute</em>, not per table: a customer's <code>region</code> might be Type 2 while their corrected <code>name</code> is Type 1, all in one <code>dim_customer</code>. Ask of each column, "when this changes, does any fact still need what it used to be?" — and let that answer, not habit, pick the type.`,
      ],
      callout: { kind: 'insight', text: 'Type 1 overwrites, Type 2 versions, Type 3 remembers one step. The fact table is the client that decides — choose by the history your reports must be able to tell.' },
      metrics: { scdVersions: 2, dimensions: 1, history: 2, redundancy: 1 },
      scene: { view: 'recap', note: 'The three strategies compared against the same East→West change and its 2023 fact.' },
    },
  ],
};
