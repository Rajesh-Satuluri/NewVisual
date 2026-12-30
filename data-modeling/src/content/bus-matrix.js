/* content/bus-matrix.js — the "Kimball Bus Matrix" lesson, as DATA. Same shape as
   content/third-normal-form.js. `scene` is a view-snapshot consumed by
   db/bus-matrix-scene.js.

   A dimensional-modeling PLANNING lesson: the Enterprise Bus Matrix is Kimball's
   tool for scoping a warehouse. Rows are business processes (each a fact table),
   columns are conformed dimensions; marks show which dimensions each process uses.
   The hero visual is a GRID, not a star. */

export const busMatrixLesson = {
  id: 'bus-matrix',
  title: 'Kimball Bus Matrix',
  group: 'Dimensional Modeling',
  summary: 'The Enterprise Bus Matrix is Kimball’s planning tool for a data warehouse: rows are business processes, columns are conformed dimensions, and marks show which process uses which. It reveals the shared dimensions that integrate the whole warehouse.',
  minutes: 8,
  level: 'intermediate',
  metrics: ['facts', 'dimensions', 'tables', 'integrity'],
  legend: [],
  goals: [
    { text: 'Each business process becomes its own fact table', step: 0 },
    { text: 'Conformed dimensions are shared and consistent across processes', step: 1 },
    { text: 'The matrix crosses processes against dimensions with marks', step: 2 },
    { text: 'Shared columns are the “bus” that integrates every mart', step: 3 },
    { text: 'The matrix sequences delivery — build one row at a time', step: 4 },
    { text: 'Plan the bus first; conformed dimensions guarantee integration', step: 5 },
  ],

  check: {
    q: `Sales is live on a conformed <code>dim_product</code>. To ship faster, the Returns team builds its own <code>dim_product</code> with slightly different category names. The bus matrix still shows an X under Product for both processes. What happens?`,
    answer: 0,
    options: [
      { text: `Returns-vs-sales by category quietly mismatches, though the matrix looks fine.`, why: `Right. A mark records intent; conformance has to be real. Two near-identical dimensions make the drill-across drop or mismatch categories with no error.` },
      { text: `Nothing, because the bus matrix forces both marts to share one dimension.`, why: `The matrix is a planning artifact. It ships no SQL and enforces nothing; the private copy goes unnoticed.` },
      { text: `The Returns load fails, because conformed dimensions are checked by foreign keys.`, why: `Nothing fails. Silos fail quietly, which is why they survive; no load or constraint rejects the private copy.` },
      { text: `Comparisons still work, as long as the two tables’ product keys happen to match.`, why: `Matching keys aren’t enough. Divergent attribute values such as category names break any <code>GROUP BY</code> across the two marts.` },
    ],
  },

  steps: [
    { // 0 — SETUP
      chapter: 'setup', short: 'Processes',
      title: 'A warehouse is a set of business processes',
      body: [
        `Before drawing a single table, Kimball asks: what does the business actually <em>do</em>? Each measurable activity — <code>Sales</code>, <code>Returns</code>, <code>Inventory</code>, <code>Shipping</code> — is a <span class="term">business process</span>, and each becomes at least one <b>fact table</b> at its own grain — a process may need a transaction fact plus a periodic or accumulating snapshot.`,
        `Listing the processes first, rather than the tables, keeps the warehouse grounded in what the business measures instead of in whatever the source systems happen to store. These process rows are the backbone of the plan: finish one, and a whole department can report; the warehouse grows process by process.`,
      ],
      callout: { kind: 'insight', text: 'Each business process gets its own fact table (or several, one per grain). Scope the warehouse by what the business does, not by what the source database contains.' },
      aside: [
        { kind: 'practice', text: `This is step one of Kimball's four-step dimensional design: <b>pick the business process</b>, then declare the grain, then the dimensions, then the facts. The process — Sales, Returns — anchors everything that follows, which is why the bus matrix lists processes before it names a single table.` },
        { kind: 'gotcha', text: `A business process is not a department or a report. Scoping the warehouse around "the finance dashboard" instead of around the <em>Sales</em> process is how Kimball-era teams built stovepipe data marts that couldn't be combined — the matrix exists precisely to keep scope on processes, which are shareable, not on reports, which aren't.` },
      ],
      metrics: { facts: 4, dimensions: 0, tables: 4, integrity: 'low' },
      scene: { view: 'processes', note: 'Four business processes — Sales, Returns, Inventory, Shipping — each gets at least one fact table.' },
    },
    { // 1 — SETUP (dimensions)
      chapter: 'setup', short: 'Conformed dims',
      title: 'Conformed dimensions are shared, not copied',
      body: [
        `Those processes don’t stand alone — they describe the <em>same</em> things from different angles. Sales, Returns and Inventory all reference a product, a date, a store. A <span class="term">conformed dimension</span> is a single, agreed dimension — <code>dim_date</code>, <code>dim_product</code>, <code>dim_customer</code>, <code>dim_store</code>, <code>dim_promotion</code> — used <b>identically</b> by every process that needs it.`,
        `“Conformed” means the <code>dim_product</code> joined to Sales is either the very same table as the one joined to Inventory, or a <b>shrunken rollup</b> of it — a subset whose keys and attribute names and values match exactly. That shared definition is what lets you compare “units sold” against “units on hand” for the same product and get a meaningful answer.`,
      ],
      callout: { kind: 'tip', text: 'A dimension is conformed when every fact that uses it uses the same table, or a shrunken rollup whose keys, attribute names and values match — same meaning everywhere.' },
      aside: [
        { kind: 'practice', text: `Kimball allows a looser-than-identical form too: a <span class="term">shrunken dimension</span> conforms when it is a strict rollup of another — a <code>dim_month</code> whose attributes are a subset of <code>dim_date</code>'s. Facts at different grains can still be compared as long as every attribute the two share has identical names, definitions and values.` },
        { kind: 'gotcha', text: `Conforming is an <em>organizational</em> problem wearing a technical costume. The hard part isn't the DDL — it's getting Sales and Finance to agree on one definition of "customer" and one surrogate key. Skip that governance and you get two near-identical <code>dim_customer</code> tables that silently refuse to integrate.` },
      ],
      metrics: { facts: 4, dimensions: 5, tables: 9, integrity: 'mid' },
      scene: { view: 'dimensions', note: 'Five conformed dimensions — Date, Product, Customer, Store, Promotion — shared across processes.' },
    },
    { // 2 — TECHNIQUE (the grid)
      chapter: 'technique', short: 'The matrix',
      title: 'Cross processes against dimensions',
      body: [
        `Now draw the <span class="term">bus matrix</span>: processes down the rows, conformed dimensions across the columns, and a mark in every cell where that process uses that dimension. Sales uses Date, Product, Customer, Store and Promotion. Inventory uses Date, Product and Store — but has no customer and no promotion.`,
        `The grid is the entire warehouse plan on one page. A reviewer who has never seen the schema can read, at a glance, which dimensions each fact table needs and — crucially — which dimensions are shared. The dense columns jump out immediately.`,
      ],
      callout: { kind: 'insight', text: 'The matrix is the whole warehouse on one sheet: rows are business processes (their fact tables), columns are shared dimensions, marks are the joins.' },
      aside: [
        { kind: 'practice', text: `The grid is Kimball's actual deliverable — the <b>Enterprise Bus Matrix</b> from <em>The Data Warehouse Toolkit</em>, built as a literal spreadsheet before any schema is drawn. Processes down the rows, conformed dimensions across the columns, an X in each cell where a process uses a dimension. Nothing more technical than that.` },
        { kind: 'gotcha', text: `A mark records <em>that</em> a process uses a dimension, not at what grain. Sales might join <code>dim_date</code> at day grain while Inventory snapshots it monthly — both get an X. The matrix scopes conformance; each fact table's grain is declared separately, and two facts sharing a dimension column can still sit at different grains of it.` },
      ],
      changes: ['+ rows = processes (one or more fact tables each)', '+ columns = conformed dimensions', '~ X marks every process–dimension join'],
      metrics: { facts: 4, dimensions: 5, tables: 9, integrity: 'high' },
      scene: { view: 'matrix', note: 'The bus matrix — processes × conformed dimensions, a mark at each join.' },
    },
    { // 3 — SOLUTION (the bus)
      chapter: 'technique', short: 'The bus',
      title: 'The shared columns are the bus',
      body: [
        `Read the matrix down the columns and the shared dimensions reveal themselves — <code>dim_date</code> and <code>dim_product</code> are marked in nearly every row. These heavily-shared dimensions are the <span class="term">bus</span>: the common backbone that every fact table plugs into, exactly like cards sharing a computer’s data bus.`,
        `Because each process connects to the <em>same</em> conformed dimensions, the separate data marts are integrated <b>by construction</b>. You never built an integration layer; sharing <code>dim_product</code> <em>is</em> the integration. Any two processes on the bus can be analysed together because they grade their facts against one shared vocabulary.`,
      ],
      callout: { kind: 'tip', text: 'Integration isn’t a later project — it’s a consequence. Share the dimensions and the marts line up automatically.' },
      aside: [
        { kind: 'practice', text: `Sharing the dimensions is what makes a <span class="term">drill-across</span> query possible: compute "units sold" from the Sales fact and "units on hand" from the Inventory fact separately, each grouped by the <em>same</em> <code>dim_product</code>, then merge the results on the shared product key. The conformed dimension is the join column that lets two fact tables be compared at all.` },
        { kind: 'gotcha', text: `A column marked in the matrix but not <em>truly</em> conformed breaks the bus quietly. If Sales and Inventory each keep their own slightly different <code>dim_product</code>, the drill-across merge silently drops or mismatches products — the matrix looks integrated while the data isn't. Conformance has to be real, not just drawn.` },
      ],
      metrics: { facts: 4, dimensions: 5, tables: 9, integrity: 'high' },
      scene: { view: 'conformed', note: 'Dense columns — Date and Product — are the bus every fact plugs into.' },
    },
    { // 4 — TRADEOFF / method (sequencing)
      chapter: 'tradeoff', short: 'Deliver by row',
      title: 'Build one row at a time',
      body: [
        `The matrix is also a delivery schedule. You don’t build the whole warehouse at once — you deliver it <b>one row at a time</b>. Ship the Sales fact and the five dimensions it needs; a real mart is live and reporting. The next process, Returns, reuses <code>dim_date</code>, <code>dim_product</code> and <code>dim_customer</code> — already built — and adds only what’s new.`,
        `This is the pragmatic core of Kimball’s method: incremental, each increment independently useful, and each one cheaper than the last as the shared dimensions accumulate. The risk is only that you must get the <em>conformed</em> dimensions right early, because every later row leans on them.`,
      ],
      callout: { kind: 'tip', text: 'Deliver row by row: each fact table is a usable mart, and every shared dimension makes the next row cheaper.' },
      aside: [
        { kind: 'practice', text: `This is Kimball's agile answer to Inmon's top-down enterprise warehouse: ship one process's fact table plus the dimensions it needs, and a department reports this sprint instead of after a multi-year build. The next row reuses <code>dim_date</code> and <code>dim_product</code> already built and adds only what's new.` },
        { kind: 'gotcha', text: `The one thing you cannot defer is conformance. Every later row leans on the shared dimensions, so a <code>dim_customer</code> defined carelessly in row one forces an expensive retrofit across every mart that followed. Incremental delivery is cheap only if the conformed dimensions were designed right up front.` },
      ],
      metrics: { facts: 4, dimensions: 5, tables: 9, integrity: 'high' },
      scene: { view: 'sequence', note: 'Deliver the matrix row by row — each process reuses dimensions already built.' },
    },
    { // 5 — RECAP
      chapter: 'recap', short: 'Summary',
      title: 'Plan the bus before the tables',
      body: [
        `The Enterprise Bus Matrix scopes a dimensional warehouse before any SQL is written. Rows are the business processes, each one or more fact tables; columns are the conformed dimensions, each shared identically or as a shrunken rollup; the marks are the joins. It exposes the shared bus, sequences delivery row by row, and guarantees integration because every mart plugs into the same dimensions.`,
        `It is a planning artifact, not a schema — but it drives the schema that follows. Agree the conformed dimensions, draw the grid, and the entire warehouse’s architecture is visible and debatable on a single page, long before a single fact table is loaded.`,
      ],
      callout: { kind: 'insight', text: 'Rows are business processes, columns are conformed dimensions, marks are joins — the whole warehouse, planned on one page.' },
      aside: [
        { kind: 'practice', text: `The matrix is a planning artifact, not a schema object — it ships no SQL — yet it governs the schema that follows. Its real output is a signed-off list of conformed dimensions and the processes that share them, which is the contract every later fact table is built against.` },
        { kind: 'tryit', text: `Sketch your own: list your 4-5 core business processes as rows, your candidate conformed dimensions (<code>dim_date</code>, <code>dim_customer</code>, <code>dim_product</code>…) as columns, and mark each cell a process uses. The densest columns are your bus — build and conform those first.` },
      ],
      metrics: { facts: 4, dimensions: 5, tables: 9, integrity: 'high' },
      scene: { view: 'recap', note: 'The bus matrix — processes × conformed dimensions — the warehouse plan on one sheet.' },
    },
  ],
};
