/* content/scd-overview.js — the "Slowly-Changing Dimensions" lesson, as DATA.
   Same shape as content/third-normal-form.js: each step is { chapter, short,
   title, body[], callout, changes?, metrics, scene }. `scene` is a view-snapshot
   consumed by db/scd-overview-scene.js and rendered through the shared course
   shell.

   This is the SETUP lesson for the SCD family: it frames the core problem —
   dimension attributes drift over time, and the modeler must decide whether to
   overwrite (lose history) or preserve it. The Types 0–7 that answer the
   question are detailed in the next lesson. Step 4 compares Types 0–7 in one
   picture; step 5 untangles the two meanings "Type 4" has in the wild. */

export const scdOverviewLesson = {
  id: 'scd-overview',
  title: 'Slowly-Changing Dimensions',
  group: 'Dimensional Modeling',
  summary: 'Dimension attributes drift over time — a customer moves region, a product is recategorized. The SCD problem is whether to overwrite that change or preserve what was true when past facts were recorded; SCD Types 0–7 are the standard answers, and "Type 4" means two different things depending on who says it.',
  minutes: 10,
  level: 'intermediate',
  metrics: ['scdVersions', 'dimensions', 'redundancy'],
  legend: [],
  goals: [
    { text: 'Dimension attributes are not static — they change slowly over time', step: 0 },
    { text: 'Facts were recorded against the value that was true THEN', step: 1 },
    { text: 'Overwriting silently rewrites history and corrupts past totals', step: 2 },
    { text: 'The SCD question: overwrite the current truth, or preserve the old one?', step: 3 },
    { text: 'The answers form a spectrum — SCD Types 0 through 7', step: 4 },
    { text: 'Type 4 is Kimball\'s mini-dimension; some teams use the name for a history table', step: 5 },
    { text: 'Choosing an SCD type per attribute is a core dimensional decision', step: 6 },
  ],

  check: {
    q: `<code>dim_customer</code> has <code>mailing_address</code> and <code>sales_region</code>. Customer 42 moves from the East to the West, changing both. Finance needs last year’s revenue by region to stay exactly as reported. How should each column be handled?`,
    answer: 0,
    options: [
      { text: `Overwrite <code>mailing_address</code>; add a new row version for <code>sales_region</code>.`, why: `Right. The SCD choice is per attribute: mail goes where the customer lives today (overwrite), while <code>sales_region</code> keeps history so past revenue stays in the East.` },
      { text: `Overwrite both, since the customer really does live in the West now.`, why: `Overwriting <code>sales_region</code> reattributes every past order to the West. Last year’s East revenue silently shrinks, with no error and no trace.` },
      { text: `Preserve history for both, because any column might be asked about one day.`, why: `Versioning every column “just in case” multiplies rows on volatile attributes, and nobody reports by an old mailing address.` },
      { text: `Freeze both at their original values so historical reports can never move.`, why: `That is Type 0 for both: mail keeps going to the old address and every new sale is booked to the East.` },
    ],
  },

  steps: [
    { // 0 — SETUP
      chapter: 'setup', short: 'Dimensions drift',
      title: 'A dimension attribute changes',
      body: [
        `A <span class="term">dimension</span> table holds the descriptive context a fact is measured against — who the customer is, what the product is, where the store is. We like to imagine those descriptions are fixed, but they are not: a customer <b>moves from the East region to the West</b>, a product gets <b>recategorized</b>, a sales rep changes territory.`,
        `Here is a <code>dim_customer</code> row: customer 42 lives in the <b>East</b> region. The source system reports that the same customer now lives in the <b>West</b>. The natural key <code>customer_id = 42</code> has not changed — but one of its attributes has. These changes arrive slowly and unpredictably, which is exactly why they are called <span class="term">slowly-changing dimensions</span>.`,
      ],
      callout: { kind: 'insight', text: 'A dimension is a description of the world, and the world changes. The question is not whether attributes drift, but what you do with the old value when they do.' },
      aside: [
        { kind: 'practice', text: `The change arrives through the pipeline: a source system (say a CRM) reports <code>customer_id = 42</code> with <code>region = 'West'</code>, and the warehouse load must decide what to do. The natural key is stable; it's an <em>attribute</em> that moved, which is what makes it an SCD problem rather than a new customer.` },
        { kind: 'gotcha', text: `"Slowly" is about frequency, not speed of handling — a region might change once in years. That rarity is the trap: the logic runs so seldom that a bug in it hides for a long time, surfacing only when someone finally audits last year's numbers.` },
      ],
      metrics: { scdVersions: 1, dimensions: 1, redundancy: 0 },
      beats: [
        { say: 'dim_customer describes customer 42: a name, a region and a city. The region is East.', show: ['dim_customer'], para: 0,
          fx: [{ sweep: ['dim_customer.customer_id', 'dim_customer.name', 'dim_customer.region', 'dim_customer.city'], each: 350 }] },
        { say: 'The source system now reports a new region for the same customer.', show: ['dim_customer', 'source change', 'East → West'], para: 1,
          fx: [{ pulse: 'source change', tone: 'warn' }, { fly: ['East → West', 'dim_customer.region'], kind: 'write', label: 'West', side: 'up', stay: false, at: 400 }] },
        { say: 'The natural key customer_id = 42 has not changed. Only the region attribute moved.', show: ['dim_customer', 'East → West'], para: 1,
          fx: [{ pulse: 'dim_customer.customer_id', tone: 'good' }, { pulse: 'dim_customer.region', tone: 'warn', at: 500 }] },
        { say: 'Changes like this arrive rarely and unpredictably: that is a slowly-changing dimension.', show: [], para: 1,
          fx: [{ pulse: 'East → West' }] },
      ],
      scene: { view: 'change', note: 'dim_customer 42 — region East in the source becomes West. Same natural key, a changed attribute.' },
    },
    { // 1 — PROBLEM (facts tie to the old value)
      chapter: 'problem', short: 'Facts point back',
      title: 'Facts were recorded against the old value',
      body: [
        `A dimension never stands alone. The whole point of <code>dim_customer</code> is that <span class="term">facts</span> point at it — every order, every shipment, every payment carries a key to customer 42's row so it can be sliced by region. Those facts were recorded <em>months ago</em>, when customer 42 genuinely lived in the <b>East</b>.`,
        `So the dimension row and the facts disagree about time. The fact says "this $900 of revenue happened"; the dimension, if we change it, now says "customer 42 is West." Join them and the past revenue silently reattributes itself to a region it never came from. The <b>fact's truth is historical</b>; the question is whether the dimension still remembers the history the fact depends on.`,
      ],
      callout: { kind: 'warn', text: 'Facts are timestamped; a naive dimension is not. When the two disagree about what was true "then", your history is only as honest as your dimension.' },
      aside: [
        { kind: 'practice', text: `This is why facts join to a <em>surrogate</em> key, not the natural <code>customer_id</code>. A surrogate can pin a fact to the exact version of the row that was true when it was booked — the natural key can only ever point at "whatever customer 42 looks like now".` },
        { kind: 'gotcha', text: `The disagreement is invisible until someone slices by the drifted attribute. <code>SELECT SUM(revenue) ... GROUP BY region</code> runs clean and returns a number — just the <em>wrong</em> number, because the join silently pulled the current region onto historical facts.` },
      ],
      changes: ['~ fact_sales rows still point at customer 42\'s row', '! those facts were booked while region = East'],
      metrics: { scdVersions: 1, dimensions: 1, redundancy: 0 },
      beats: [
        { say: 'Every sale row carries customer_id 42 and joins to customer 42\'s one dimension row.', show: ['fact_sales', 'dim_customer', 'N : 1'], para: 0,
          fx: [{ fly: ['fact_sales.customer_id', 'dim_customer.customer_id'], kind: 'read', label: '42', stay: false }] },
        { say: 'These sales were booked months ago, while customer 42 really lived in the East.', show: ['fact_sales', 'booked while East'], para: 0,
          fx: [{ pulse: 'fact_sales.sold_at' }, { pulse: 'booked while East', at: 400 }] },
        { say: 'Each sale reads its region from the dimension through that join: East, for now.', show: ['fact_sales', 'dim_customer'], para: 1,
          fx: [{ fly: ['dim_customer.region = East', 'fact_sales.amount'], kind: 'read', label: 'East', side: 'down', stay: false }] },
        { say: 'The fact\'s truth is historical. Will the dimension still say East after the change?', show: ['dim_customer'], para: 1,
          fx: [{ pulse: 'dim_customer.region = East', tone: 'warn' }] },
      ],
      scene: { view: 'history', note: 'fact_sales → dim_customer: old orders were booked when customer 42 was East, and still point at that row.' },
    },
    { // 2 — PROBLEM (overwrite destroys history)
      chapter: 'problem', short: 'Overwrite lies',
      title: 'Overwrite silently rewrites the past',
      body: [
        `The simplest reaction is to <b>overwrite</b>: set <code>region = 'West'</code> in place and move on. The dimension now reflects reality — customer 42 really does live in the West today. But every historical fact still joins to that one row, so every past order customer 42 ever placed is now reported as <b>West revenue</b>.`,
        `Ask the obvious analytical question — <em>"did last quarter's revenue come from the East or the West?"</em> — and you get the wrong answer, with no error, no warning, no trace. The old value is simply gone. This is the heart of the <span class="term">SCD problem</span>: an in-place update is not a correction, it is a <b>retroactive rewrite</b> of everything that ever pointed at the row.`,
      ],
      callout: { kind: 'warn', text: 'Overwriting is lossy by construction. You did not update one row — you changed the answer to every historical question that touched it, and kept no record of having done so.' },
      aside: [
        { kind: 'tryit', text: `Watch history move with one statement: <code>UPDATE dim_customer SET region = 'West' WHERE customer_id = 42;</code>. Re-run last quarter's "revenue by region" and East's total has shrunk, West's has grown — no rows in <code>fact_sales</code> changed, yet the past reads differently.` },
        { kind: 'gotcha', text: `There is no undo and no trace. The overwrite leaves nothing that says East was ever the value, so you cannot even detect that a number moved, let alone reconstruct the old one. This single-row <code>UPDATE</code> is exactly SCD Type 1 — right only when no one will ask "what was it before?".` },
      ],
      changes: ['~ region: East → West (in place)', '! all past East revenue now reports as West'],
      metrics: { scdVersions: 1, dimensions: 1, redundancy: 0 },
      beats: [
        { say: 'The simplest reaction: UPDATE the row and set region to West in place.', show: ['dim_customer', 'overwritten in place'], para: 0,
          fx: [{ pulse: 'overwritten in place', tone: 'bad' }, { pulse: 'dim_customer.region = West', at: 400 }] },
        { say: 'Every historical sale still joins to that one row.', show: ['fact_sales', 'dim_customer', 'N : 1'], para: 0,
          fx: [{ fly: ['fact_sales.customer_id', 'dim_customer.customer_id'], kind: 'read', label: '42', stay: false }] },
        { say: 'So every past East sale now reads West. Last quarter\'s revenue moves region without a row of fact_sales changing.', show: ['fact_sales', 'dim_customer'], para: 1,
          fx: [{ fly: ['dim_customer.region = West', 'fact_sales.amount'], kind: 'bad', label: 'West', side: 'down', stay: false }, { pulse: 'fact_sales.amount', tone: 'bad', at: 900 }] },
        { say: 'No error and no trace: East is gone. The update rewrote history.', show: ['dim_customer'], para: 1,
          fx: [{ pulse: 'dim_customer', tone: 'bad' }] },
      ],
      scene: { view: 'overwrite-problem', note: 'Overwrite region in place: the row is current, but every past fact now attributes to West. History is gone.' },
    },
    { // 3 — SOLUTION framing (preserve vs overwrite)
      chapter: 'solution', short: 'Preserve or not',
      title: 'The choice: current truth or preserved history',
      body: [
        `Every SCD technique is an answer to one question asked per attribute: <b>when the source value changes, do we keep the history or not?</b> Preserving it means a fact booked in the East stays attributed to the East, forever. Overwriting means the dimension always tells you where the customer is <em>now</em>.`,
        `Neither is universally right. For a shipping address you usually want <em>current</em> truth — mail goes to where they live today. For region-of-sale you usually want <em>history</em> — last year's numbers must stay last year's. The craft is deciding, column by column, which behaviour each attribute needs. To preserve history you generally keep <b>more than one version</b> of the row, which is where <span class="term">surrogate keys</span> and effective-date columns enter.`,
      ],
      callout: { kind: 'insight', text: 'The SCD decision is made per attribute, not per table: the same dimension can overwrite one column and version another.' },
      aside: [
        { kind: 'practice', text: `The split is concrete per column: a customer's <code>mailing_address</code> wants <em>current</em> truth (mail goes where they live today, so overwrite — Type 1), while <code>region_of_sale</code> wants <em>history</em> (last year's numbers must stay last year's, so version — Type 2). Same table, opposite rules.` },
        { kind: 'gotcha', text: `Preserving history is not free: "keep more than one version" means extra rows, a surrogate key to tell versions apart, and effective-date columns to say which applied when. Version every column "just in case" and a wide dimension multiplies rows on its most volatile attribute.` },
      ],
      metrics: { scdVersions: 2, dimensions: 1, redundancy: 1 },
      beats: [
        { say: 'One question per attribute: when the source changes, keep the history or not?', show: ['Overwrite', 'Preserve'], para: 0,
          fx: [{ sweep: ['Overwrite', 'Preserve'], each: 600 }] },
        { say: 'Overwrite keeps only the current value: the dimension says where the customer is now.', show: ['Overwrite', 'region = West', 'no history kept'], para: 0,
          fx: [{ pulse: 'region = West' }, { pulse: 'no history kept', tone: 'bad', at: 500 }] },
        { say: 'Preserve adds a version instead: v1 keeps East and v2 holds West.', show: ['Preserve', 'v1 region = East', 'v2 region = West'], para: 0,
          fx: [{ pulse: 'v1 region = East', tone: 'good' }, { grow: 'v2 region = West', at: 500 }] },
        { say: 'Versions need a surrogate key and effective dates to say which one applied when.', show: ['Preserve', 'surrogate + dates'], para: 1,
          fx: [{ pulse: 'surrogate + dates' }] },
        { say: 'Decide per column: overwrite a mailing address, version a sales region.', show: [], para: 1,
          fx: [{ pulse: 'region = West' }, { pulse: 'v2 region = West', tone: 'good', at: 500 }] },
      ],
      scene: { view: 'spectrum', note: 'One question per attribute: overwrite for current truth, or add a version to preserve history.' },
    },
    { // 4 — TECHNIQUE (the spectrum of types)
      chapter: 'technique', short: 'A spectrum',
      title: 'The answers form a spectrum: Types 0–7',
      body: [
        `The named <span class="term">SCD types</span> are the standard answers. <b>Type 0</b> never changes the value. <b>Type 1</b> overwrites it — the lossy case we just saw. <b>Type 2</b> adds a new versioned row per change, keeping full history — the workhorse. <b>Type 3</b> adds a column for the previous value — one step of history. <b>Type 4</b>, in Kimball's numbering, moves fast-changing attributes into their own small <span class="term">mini-dimension</span> that the fact also points at.`,
        `The higher numbers are <b>hybrids</b> that answer both "as it was" and "as it is now". <b>Type 5</b> = the Type-4 mini-dimension plus a Type-1 pointer to the customer's <em>current</em> mini-dimension row (4 + 1). <b>Type 6</b> = a Type-2 row that also carries Type-1 <code>current_*</code> columns (1 + 2 + 3). <b>Type 7</b> gives the fact <em>two</em> keys: the version's surrogate key for history, and a durable customer key that joins to the current row. The next lesson builds each one as a real table.`,
      ],
      callout: { kind: 'tip', text: 'Think of the types as a dial from "no history" to "full history", with 5, 6 and 7 adding a way to read today\'s value beside the historical one. Most real dimensions use Type 1 for some columns and Type 2 for the ones analysts slice time by.' },
      aside: [
        { kind: 'practice', text: `The numbering to keep straight (Kimball's): 0 = retain original · 1 = overwrite · 2 = add a row · 3 = add a prior-value column · 4 = add a mini-dimension · 5 = mini-dimension + Type-1 outrigger · 6 = Type-1 columns on a Type-2 row · 7 = dual surrogate + durable keys. Interviewers mostly probe 1, 2, 3 and 6, then ask how you would report "as-is" versus "as-was".` },
        { kind: 'gotcha', text: `Don't read the numbers as "higher = better". Type&nbsp;2 is the workhorse, but Type&nbsp;1 is the <em>right</em> choice for a corrected typo, and Type&nbsp;3 beats Type&nbsp;2 for a single planned realignment. The number names a behaviour, not a ranking.` },
      ],
      metrics: { scdVersions: 2, dimensions: 1, redundancy: 1 },
      beats: [
        { say: 'Type 0 never changes the value. Type 1 overwrites it and keeps no history.', show: ['Type 0 — retain original', 'Type 1 — overwrite', 'Type 0', 'Type 1'], para: 0,
          fx: [{ lock: 'Type 0', label: 'frozen' }, { pulse: 'Type 1', tone: 'bad', at: 500 }] },
        { say: 'Type 2 adds a dated row per change: full history, the workhorse. Type 3 keeps one prior value in a column.', show: ['Type 2 — new row per change', 'Type 3 — previous-value column', 'Type 2', 'Type 3'], para: 0,
          fx: [{ pulse: 'Type 2', tone: 'good' }, { pulse: 'Type 3', at: 600 }] },
        { say: 'Type 4, in Kimball\'s numbering, moves fast-changing attributes into a small mini-dimension.', show: ['Type 4 — mini-dimension', 'Type 4'], para: 0,
          fx: [{ pulse: 'Type 4' }] },
        { say: 'Types 5, 6 and 7 are hybrids: each can answer both "as it was" and "as it is now".', show: ['Type 5 — mini-dim + current outrigger', 'Type 6 — hybrid 1 + 2 + 3', 'Type 7 — dual keys', 'Type 5', 'Type 6', 'Type 7'], para: 1,
          fx: [{ sweep: ['Type 5', 'Type 6', 'Type 7'], each: 500 }] },
        { say: 'A dial, not a ranking: most dimensions mix Type 1 and Type 2 column by column.', show: [], para: 1,
          fx: [{ pulse: ['Type 1', 'Type 2'], tone: 'good' }] },
      ],
      scene: { view: 'types', note: 'Types 0 – 7 — from keeping no history, through full history, to hybrids that read both then and now.' },
    },
    { // 5 — INSIGHT (Type 4 has two meanings)
      chapter: 'insight', short: 'Two Type 4s',
      title: '"Type 4" means two different things',
      body: [
        `In Kimball's numbering, <b>Type 4 = add a mini-dimension</b>. Some attributes of a big dimension change often — age band, income band, credit tier. Versioning them Type 2 inside a 50M-row <code>dim_customer</code> would multiply its rows. Instead you split those bands into a small <code>dim_profile</code> with one row per <em>combination</em> of band values, and every fact row carries <b>both</b> <code>customer_sk</code> and <code>profile_key</code>. The profile that was true at the time of each sale is captured by the fact itself.`,
        `Many teams, tutorials and tools use "Type 4" for something else: a <b>history table</b>. The main table holds only the current row per customer (Type-1 style) and every superseded version is copied into a separate <code>customer_history</code> table with its validity dates. Both designs are legitimate and both keep the main table lean, but they are different: the mini-dimension is referenced by facts, the history table usually is not. In an interview or a design review, say which one you mean.`,
      ],
      callout: { kind: 'insight', text: 'Kimball Type 4 = a mini-dimension the fact points at. "History-table Type 4" = current table + side table of old versions. Name the design, not just the number.' },
      aside: [
        { kind: 'practice', text: `A mini-dimension stays small because it is keyed by band <em>combinations</em>, not by customer: 10 age bands × 8 income bands × 5 credit tiers is at most 400 rows, however many customers you have. When a customer's age band changes, nothing is versioned in <code>dim_customer</code> — new facts simply carry a different <code>profile_key</code>.` },
        { kind: 'gotcha', text: `The mini-dimension only records a profile when a fact happens. "What is this customer's profile today?" has no answer if they haven't bought anything since it changed. That gap is exactly what Type&nbsp;5 fixes, with a <code>current_profile_key</code> on <code>dim_customer</code>.` },
      ],
      changes: ['+ dim_profile: fast-changing bands split out (Kimball Type 4)', '~ "history-table Type 4": current table + customer_history'],
      metrics: { scdVersions: 2, dimensions: 2, redundancy: 1 },
      beats: [
        { say: 'In Kimball\'s numbering, Type 4 is the mini-dimension.', show: ['Kimball Type 4 — mini-dimension'], para: 0,
          fx: [{ pulse: 'Kimball Type 4 — mini-dimension' }] },
        { say: 'Fast-changing bands such as age_band and income_band move out of dim_customer into a small dim_profile.', show: ['dim_customer', 'dim_profile'], para: 0,
          fx: [{ fly: ['dim_customer', 'dim_profile.age_band'], kind: 'write', label: 'bands', side: 'right', stay: false }, { grow: 'dim_profile', at: 800 }] },
        { say: 'Each sale carries both keys, so it records the profile that was true when it happened.', show: ['fact_sales', 'dim_customer', 'dim_profile'], para: 0,
          fx: [{ fly: ['fact_sales.customer_sk', 'dim_customer.customer_sk'], kind: 'read', label: 'sk', stay: false }, { fly: ['fact_sales.profile_key', 'dim_profile.profile_key'], kind: 'read', label: 'profile', stay: false, at: 600 }] },
        { say: 'Many teams use "Type 4" for a history table: the current row stays, old versions move to customer_history.', show: ['History-table "Type 4"', 'customer_current', 'customer_history'], para: 1,
          fx: [{ fly: ['customer_current.region = West', 'customer_history.region = East'], kind: 'write', label: 'old row', side: 'right', stay: false }, { pulse: 'customer_history', at: 900 }] },
        { say: 'Same number, two designs. Facts reference the mini-dimension; they usually don\'t reference a history table.', show: [], para: 1,
          fx: [{ pulse: 'dim_profile', tone: 'good' }, { pulse: 'customer_history', at: 500 }] },
      ],
      scene: { view: 'type4', note: 'Left: Kimball\'s Type 4 mini-dimension, keyed from the fact. Right: the "history table" design that also goes by Type 4.' },
    },
    { // 6 — RECAP
      chapter: 'recap', short: 'Summary',
      title: 'The SCD problem, in one line',
      body: [
        `Dimension attributes change slowly, and facts were recorded against the values that were true when they happened. Overwrite in place and you rewrite history silently — past totals reattribute themselves and no one is told. Preserve the old value and history stays answerable, at the cost of extra rows and keys.`,
        `That trade — <b>current truth versus preserved history</b>, decided per attribute — is the entire slowly-changing-dimension problem. Types 0–7 are the standard answers, and when someone says "Type 4" ask whether they mean Kimball's mini-dimension or a history table. The next lesson, <b>SCD Types 0–7</b>, turns the spectrum into concrete table designs: when to overwrite, when to version a new row with effective dates and an <code>is_current</code> flag, how to load it with a <code>MERGE</code>, and the hybrids that report both as-was and as-is.`,
      ],
      callout: { kind: 'insight', text: 'Overwrite = lose history; version = keep it. Choose per attribute. Everything in the SCD types is just how you implement that one choice.' },
      aside: [
        { kind: 'practice', text: `The concrete machinery that preserves history, previewed here: a Type-2 row carries <code>effective_from</code>, <code>effective_to</code> and an <code>is_current</code> flag, and facts join on a surrogate key so a past order stays bound to the East-era row. The next lesson wires exactly this up.` },
        { kind: 'tryit', text: `For any dimension you own, make a column-by-column table: attribute, "does anyone ask 'as of the transaction date'?", and the resulting type. Columns that get a "yes" need Type&nbsp;2 (or&nbsp;6); the rest can stay the cheaper Type&nbsp;1.` },
      ],
      metrics: { scdVersions: 2, dimensions: 1, redundancy: 1 },
      beats: [
        { say: 'Facts were recorded against the value that was true then: customer 42 in the East.', show: ['fact_sales', 'dim_customer', 'N : 1'], para: 0,
          fx: [{ fly: ['fact_sales.customer_id', 'dim_customer.customer_id'], kind: 'read', label: '42', stay: false }] },
        { say: 'Overwrite in place and past totals silently move. Keep versions and both eras stay answerable.', show: ['dim_customer', 'history preserved'], para: 0,
          fx: [{ pulse: 'dim_customer.region (current=West)' }, { pulse: 'history preserved', tone: 'good', at: 500 }] },
        { say: 'Decide per attribute. Types 0–7 are just ways to implement that one choice.', show: [], para: 1,
          fx: [{ pulse: 'history preserved', tone: 'good' }] },
      ],
      scene: { view: 'recap', note: 'fact_sales → dim_customer with two versions: the past fact keeps East, today reads West. History preserved.' },
    },
  ],
};
