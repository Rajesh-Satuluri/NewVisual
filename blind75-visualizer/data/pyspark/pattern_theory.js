/*
 * pattern_theory.js — the per-pattern "explainer" pages for the PySpark
 * practice lab's "35 Patterns" lens.
 *
 * In that lens each pattern group shows a 📖 overview entry above its problems;
 * clicking it renders this content in the main panel. Each record is a faithful,
 * condensed transcription of the two PDF pages per pattern ("blueprint" +
 * "under the hood"): the grain, the visual mechanics, the executed template and
 * SQL equivalent, the data trace, the physical plan read bottom-up, the cost
 * model, the symptom -> cause -> fix table at scale, edge cases, and the
 * one-liner to say in an interview.
 *
 * Keyed by the SAME label as window.PYSPARK.PATTERN35_ORDER so problemlab.js can
 * look a pattern's theory up directly. Built family by family; patterns without
 * an entry simply show no overview row (the lens still works).
 *
 * Exposes window.PYSPARK.PATTERN35_THEORY.
 */
(function () {
  if (!window.PYSPARK) return;

  var T = {};

  // =====================================================================
  // FAMILY 1 — DataFrame Foundations
  // =====================================================================

  T["01 · Select, Filter & Derive"] = {
    number: "01", family: "DataFrame Foundations",
    grain: "Every step returns a new, lazy DataFrame. Filter rows, derive columns with when/otherwise, project last, then one action runs the whole chain.",
    shuffles: 1, broadcasts: 0, verified: "Spark 4.0.1 · 2/2 checks pass",
    keyApi: "filter · withColumn · when",
    visualMechanics: "7 employees in, 4 out. Filters drop rows, withColumn adds columns, nothing moves between partitions until orderBy.",
    visual: {
      note: "employees: 7 rows → result: 4 rows",
      flow: [
        { df: "employees", cols: ["name", "dept", "salary"], rows: [
          ["Asha", "Eng", "165000"], ["Ravi", "Eng", "128000"], ["Mei", "DS", "142000"],
          ["Tom", "Eng", "95000"], ["Lena", "DS", "121000"], ["Omar", "Sales", "88000"], ["Ines", "Sales", "104000"]
        ], drop: [3, 5, 6] },
        { op: "filter · filter\nwithColumn · orderBy" },
        { df: "result", cols: ["name", "dept", "salary", "band"], rows: [
          ["Asha", "Eng", "165000", "High"], ["Mei", "DS", "142000", "Medium"],
          ["Ravi", "Eng", "128000", "Medium"], ["Lena", "DS", "121000", "Low"]
        ], hi: { 3: "accent" } }
      ]
    },
    template:
      'rich   = employees.filter(F.col("salary") > 100000)\n' +
      'target = rich.filter(F.col("dept").isin("Eng", "DS"))\n' +
      'paid   = target.withColumn("bonus_pay",\n' +
      '                           F.round(F.col("salary") * 1.10))\n' +
      'banded = paid.withColumn("band",\n' +
      '    F.when(F.col("salary") >= 150000, "High")\n' +
      '     .when(F.col("salary") >= 125000, "Medium")\n' +
      '     .otherwise("Low"))\n' +
      '\n' +
      'result = (banded\n' +
      '    .select("name", "dept", "salary", "band")\n' +
      '    .orderBy(F.col("salary").desc()))\n' +
      'result.show()      # the only line that runs a job',
    dataTrace: [
      { line: "—",   df: "employees", step: "input",        rows: 7, note: "" },
      { line: "L1",  df: "rich",      step: "filter",       rows: 5, note: "narrow, drops salary <= 100k" },
      { line: "L2",  df: "target",    step: "filter",       rows: 4, note: "narrow, keeps Eng and DS" },
      { line: "L5",  df: "banded",    step: "withColumn x2", rows: 4, note: "narrow, adds 2 columns" },
      { line: "L10", df: "result",    step: "orderBy",      rows: 4, note: "wide: range shuffle to sort" }
    ],
    returns: "4 rows · cols: name, dept, salary, band",
    whyOptimal: "Filters and withColumn are narrow: each partition is processed alone, with no network. Spark fuses the whole chain into one stage through whole-stage codegen, so 4 steps cost one pass over the data.",
    likelyFollowup: { q: "Why not loop withColumn 50 times?", a: "Each call adds a projection to the plan. Hundreds slow down analysis. Build a list of expressions and call select once, or use withColumns({...})." },
    triggerSignals: ["Keep rows that match a predicate", "Add a computed or bucketed column", "Rename, drop, sort, cast"],
    commonTraps: ["df.withColumn(...) without assigning the result does nothing: DataFrames are immutable.", "& and | need parentheses around each comparison."],
    physicalPlan:
      '*(2) Sort [salary DESC NULLS LAST], true, 0\n' +
      '+- Exchange rangepartitioning(salary DESC NULLS LAST, 4)\n' +
      '   +- *(1) Project [name, dept, salary, CASE WHEN (salary >= 150000) THEN High ...]\n' +
      '      +- *(1) Filter (isnotnull(salary) AND ((salary > 100000) AND dept IN (Eng,DS)))\n' +
      '         +- *(1) Scan ExistingRDD[emp_id,name,dept,salary]',
    planNotes: [
      "Source. With Parquet this becomes a FileScan with PushedFilters.",
      "Both filters merged into one predicate; Catalyst added isnotnull(salary) because salary > 100000 can never be true for null.",
      "The two withColumn calls and the select collapsed into one Project. bonus_pay is gone: never selected, so never computed.",
      "orderBy samples the data to pick range boundaries, then shuffles: the only stage boundary.",
      "Each partition sorts locally; ranges are already ordered, so the output is globally sorted."
    ],
    sql:
      'SELECT name, dept, salary,\n' +
      "       CASE WHEN salary >= 150000 THEN 'High'\n" +
      "            WHEN salary >= 125000 THEN 'Medium'\n" +
      "            ELSE 'Low' END AS band\n" +
      'FROM employees\n' +
      'WHERE salary > 100000\n' +
      "  AND dept IN ('Eng', 'DS')\n" +
      'ORDER BY salary DESC',
    costModel: [
      { factor: "Narrow steps", detail: "O(rows), one pass, fused into a single codegen stage (the *(1) prefix)." },
      { factor: "Global sort", detail: "One sampling job + one full shuffle + n log n per partition." },
      { factor: "Unused columns", detail: "Free: column pruning drops them before they are read." }
    ],
    atScale: [
      { symptom: "Plan analysis takes minutes", cause: "Hundreds of chained withColumn calls", fix: "Build expressions in a list; one select() or withColumns()." },
      { symptom: "Sort stage dominates the job", cause: "orderBy on billions of rows for a report", fix: "Sort only the final, small result, or sortWithinPartitions." },
      { symptom: "Filter not pushed to files", cause: "Predicate wrapped in a Python UDF", fix: "Use native column expressions." }
    ],
    edgeCases: [
      "F.when without otherwise yields null for unmatched rows.",
      "A filter on null comparisons drops the row: null > 100000 is null, not false.",
      "orderBy places nulls first for ascending and last for descending unless you say asc_nulls_last()."
    ],
    sayIt: "Transformations are lazy and narrow; Catalyst merges my filters and projections into one generated stage, and the only shuffle here is the global sort.",
    followUps: [
      { q: "What is the difference between a transformation and an action?", a: "A transformation returns a new DataFrame and only extends the plan. An action (count, collect, write, show) submits a job that executes it." },
      { q: "Why does orderBy launch two jobs?", a: "The range partitioner first samples the input to choose partition boundaries, then the real job shuffles and sorts." }
    ]
  };

  T["02 · Nulls & Null-Aware Counts"] = {
    number: "02", family: "DataFrame Foundations",
    grain: "count(*) counts rows, count(col) skips nulls, and avg divides by the non-null count. Decide what null means, then fill or drop on purpose.",
    shuffles: 0, broadcasts: 0, verified: "Spark 4.0.1 · 6/6 checks pass",
    keyApi: "count(col) · fillna · coalesce",
    visualMechanics: "Same column, two honest averages: 200 if missing means unknown, 120 if missing means zero.",
    visual: {
      note: "df: 5 rows, 4 nulls",
      flow: [
        { df: "df", cols: ["emp_id", "dept", "salary"], rows: [
          ["1", "Eng", "100"], ["2", "null", "200"], ["3", "Eng", "null"], ["null", "DS", "300"], ["5", "DS", "null"]
        ] },
        { op: "agg" },
        { df: "profile", cols: ["metric", "value"], rows: [
          ["rows", "5"], ["sal_non_null", "3"], ["depts", "2"], ["avg_skip", "200"], ["avg_as_0", "120"]
        ] },
        { op: "dropna\nfillna" },
        { df: "cleaned", cols: ["emp_id", "dept", "salary"], rows: [
          ["1", "Eng", "100"], ["2", "Unknown", "200"], ["3", "Eng", "0"], ["5", "DS", "0"]
        ] }
      ]
    },
    template:
      'profile = df.agg(\n' +
      '    F.count("*").alias("rows"),\n' +
      '    F.count("salary").alias("sal_non_null"),\n' +
      '    F.countDistinct("dept").alias("depts"),\n' +
      '    F.avg("salary").alias("avg_skip"),\n' +
      '    (F.sum(F.coalesce("salary", F.lit(0)))\n' +
      '       / F.count("*")).alias("avg_as_0"))\n' +
      '\n' +
      'cleaned = (df.dropna(subset=["emp_id"])\n' +
      '             .fillna({"salary": 0, "dept": "Unknown"}))',
    dataTrace: [
      { line: "—",  df: "df",      step: "input",            rows: 5, note: "5 rows, 4 nulls" },
      { line: "L1", df: "profile", step: "agg",              rows: 1, note: "5 rows / 3 non-null / 2 depts" },
      { line: "L9", df: "cleaned", step: "dropna + fillna",  rows: 4, note: "drops null key, fills the rest" }
    ],
    returns: "profile: 1 row · cleaned: 4 rows",
    whyOptimal: "One agg() computes every profile metric in a single pass. dropna and fillna are narrow, so cleaning costs no shuffle.",
    likelyFollowup: { q: "What does sum() return when every value is null?", a: "null, not 0, and avg of no values is null too. Wrap in coalesce(sum(x), 0) if the report needs a number." },
    triggerSignals: ["Replace nulls with a default", "Profile a column: rows vs non-null vs distinct", "Drop incomplete rows (how / thresh / subset)"],
    commonTraps: ["col == None is never true: comparisons with null return null. Use isNull(), or eqNullSafe to compare two nullable columns."],
    physicalPlan:
      '*(1) Project [emp_id, coalesce(dept, Unknown) AS dept, coalesce(salary, 0) AS salary]\n' +
      '+- *(1) Filter atleastnnonnulls(1, emp_id)\n' +
      '   +- *(1) Scan ExistingRDD[emp_id,dept,salary]',
    planNotes: [
      "dropna(subset=['emp_id']) compiles to atleastnnonnulls(1, emp_id): a narrow filter.",
      "fillna is just coalesce(col, default) per column, applied in the same Project."
    ],
    sql:
      'SELECT COUNT(*)                          AS rows,\n' +
      '       COUNT(salary)                     AS sal_non_null,\n' +
      '       COUNT(DISTINCT dept)              AS depts,\n' +
      '       AVG(salary)                       AS avg_skip,\n' +
      '       SUM(COALESCE(salary, 0)) / COUNT(*) AS avg_as_0\n' +
      'FROM df',
    costModel: [
      { factor: "Profiling", detail: "One agg() computes every metric in a single scan." },
      { factor: "countDistinct", detail: "Needs an extra aggregation on key before counting: costlier than count." },
      { factor: "fillna / dropna", detail: "Narrow, no shuffle." }
    ],
    atScale: [
      { symptom: "Profiling job scans the table 20 times", cause: "One count() per column in a loop", fix: "Build all aggregates in one agg() call." },
      { symptom: "Exact distinct counts too slow", cause: "countDistinct on billions of rows", fix: "approx_count_distinct (HyperLogLog++, ~5% error by default)." },
      { symptom: "Join silently loses rows", cause: "Null keys never match with ==", fix: "eqNullSafe, or fill a sentinel before joining." }
    ],
    edgeCases: [
      "count(*) and count(1) count rows; count(col) skips nulls.",
      "sum over only nulls is null; wrap with coalesce if the report needs 0.",
      "NaN is not null: isNull() is false for NaN, use isnan().",
      "fillna ignores columns whose type does not match the value."
    ],
    sayIt: "I decide what null means first: unknown (skip it, avg ignores it) or zero (coalesce it). Then a single agg() profiles every column in one pass.",
    followUps: [
      { q: "Why is NOT IN dangerous with nulls?", a: "x NOT IN (a, null) expands to x <> a AND x <> null, and the second term is null, so no row passes." },
      { q: "How does Spark order nulls?", a: "Ascending puts nulls first, descending puts them last; asc_nulls_last() and desc_nulls_first() override it." }
    ]
  };

  T["03 · Explicit Schema & Bad Records"] = {
    number: "03", family: "DataFrame Foundations",
    grain: "Declare the schema, never infer it. Read in PERMISSIVE mode with a corrupt-record column, then split good rows from a quarantine.",
    shuffles: 0, broadcasts: 0, verified: "Spark 4.0.1 · 2/2 checks pass",
    keyApi: "schema · PERMISSIVE · try_cast",
    visualMechanics: "5 lines in. 2 fail to parse and keep their raw text, so nothing is silently lost.",
    visual: {
      note: "orders.csv: 5 lines, 2 malformed",
      flow: [
        { df: "raw", cols: ["id", "amount", "order_date", "_corrupt_record"], rows: [
          ["1", "120.5", "2024-01-03", "null"],
          ["2", "null", "2024-01-04", "2,abc,2024-01-04"],
          ["3", "80", "2024-01-05", "null"],
          ["4", "95", "null", "4,95,not-a-date"],
          ["5", "60", "2024-01-07", "null"]
        ], warn: [1, 3] },
        { op: "split" },
        { df: "good", cols: ["id", "amount", "order_date"], rows: [
          ["1", "120.5", "2024-01-03"], ["3", "80", "2024-01-05"], ["5", "60", "2024-01-07"]
        ] },
        { df: "bad (quarantine)", cols: ["id", "_corrupt_record"], rows: [
          ["2", "2,abc,2024-01-04"], ["4", "4,95,not-a-date"]
        ], warn: [0, 1] }
      ]
    },
    template:
      'schema = ("id INT, amount DOUBLE, order_date DATE, "\n' +
      '          "_corrupt_record STRING")\n' +
      '\n' +
      'raw = (spark.read.option("header", True)\n' +
      '         .option("mode", "PERMISSIVE")\n' +
      '         .option("columnNameOfCorruptRecord", "_corrupt_record")\n' +
      '         .schema(schema)\n' +
      '         .csv(path)\n' +
      '         .cache())                 # pin the parse result\n' +
      '\n' +
      'good = (raw.filter(F.col("_corrupt_record").isNull())\n' +
      '           .drop("_corrupt_record"))\n' +
      'bad  = raw.filter(F.col("_corrupt_record").isNotNull())',
    dataTrace: [
      { line: "L4",  df: "raw",  step: "read csv", rows: 5, note: "every line parsed once" },
      { line: "L11", df: "good", step: "filter",   rows: 3, note: "parsed cleanly" },
      { line: "L13", df: "bad",  step: "filter",   rows: 2, note: "goes to quarantine" }
    ],
    returns: "good: 3 rows · bad: 2 rows",
    whyOptimal: "An explicit schema skips the sampling job that inferSchema runs, and fails loudly when a file drifts. PERMISSIVE plus a corrupt column keeps bad rows for audit instead of dropping them (DROPMALFORMED) or killing the job (FAILFAST).",
    likelyFollowup: { q: "Yesterday's file has amount as STRING, today's as DOUBLE?", a: "Read each file with its own schema, cast both to a canonical schema, and union by name. Log the rows where the cast returned null." },
    triggerSignals: ["Messy CSV or JSON input", "\"Don't lose bad rows\", \"quarantine\"", "Type drift across daily files"],
    commonTraps: ["Spark 4 turns ANSI mode on: a bad cast() now throws instead of returning null. Use try_cast (or F.try_to_number) to flag rows that fail."],
    physicalPlan:
      '*(1) Project [id, amount, order_date]\n' +
      '+- *(1) Filter isnull(_corrupt_record)\n' +
      '   +- InMemoryTableScan [_corrupt_record, amount, id, order_date], [isnull(_corrupt_record)]\n' +
      '      +- InMemoryRelation [id, amount, order_date, _corrupt_record], StorageLevel(disk, memory,...)\n' +
      '         +- FileScan csv [id,amount,order_date,_corrupt_record] Batched: false, DataFilters: [...]',
    planNotes: [
      "One scan with the declared schema. No inference pass was needed.",
      "The parsed result is cached, which is what allows filtering on _corrupt_record alone.",
      "The isnull(_corrupt_record) filter is pushed into the cache scan.",
      "Good rows: the corrupt column is null."
    ],
    sql:
      'CREATE OR REPLACE TEMP VIEW raw_orders\n' +
      '  (id INT, amount DOUBLE, order_date DATE, _corrupt_record STRING)\n' +
      "USING csv OPTIONS (path '/landing/orders.csv', header 'true', mode 'PERMISSIVE',\n" +
      "                   columnNameOfCorruptRecord '_corrupt_record');\n" +
      'CACHE TABLE raw_orders;\n' +
      'SELECT id, amount, order_date\n' +
      'FROM raw_orders\n' +
      'WHERE _corrupt_record IS NULL',
    costModel: [
      { factor: "inferSchema", detail: "An extra full (or sampled) read before the real job." },
      { factor: "PERMISSIVE", detail: "Same cost as a normal read; bad rows carry their raw text." },
      { factor: "Caching the parse", detail: "Memory/disk once, then both splits read it." }
    ],
    atScale: [
      { symptom: "Job fails at row 80 million", cause: "FAILFAST, or a cast in ANSI mode", fix: "PERMISSIVE plus quarantine, or try_cast." },
      { symptom: "Types change between daily files", cause: "Inferred schemas", fix: "Declare a canonical schema; cast each file to it." },
      { symptom: "Thousands of tiny CSV files", cause: "Per-file open cost (openCostInBytes, 4 MB)", fix: "Compact upstream, or read with a wildcard into fewer partitions." }
    ],
    edgeCases: [
      "PERMISSIVE: bad fields become null and the raw line goes to the corrupt column.",
      "DROPMALFORMED silently discards rows; FAILFAST aborts the job.",
      "The corrupt column must be in the schema, as a STRING, to be filled.",
      "Spark 4 runs with ANSI mode on: an invalid cast throws instead of returning null."
    ],
    sayIt: "I never infer schemas in production: I declare them, read PERMISSIVE with a corrupt-record column, and split good rows from a quarantine table I can audit.",
    followUps: [
      { q: "Why does a query on only _corrupt_record fail?", a: "On a raw JSON or CSV read the corrupt column is derived from the other parsed columns, so Spark refuses it. Cache or select other columns too." },
      { q: "What does ANSI mode change?", a: "Overflow, invalid casts and division by zero raise errors instead of producing null. try_cast, try_divide and try_to_timestamp restore the lenient behaviour per expression." }
    ]
  };

  T["04 · Strings & Regex"] = {
    number: "04", family: "DataFrame Foundations",
    grain: "Clean text with built-in column functions, never a Python UDF. regexp_extract pulls a group, regexp_replace rewrites, rlike tests.",
    shuffles: 0, broadcasts: 0, verified: "Spark 4.0.1 · 3/3 checks pass",
    keyApi: "regexp_extract · rlike · split",
    visualMechanics: "Each withColumn is one expression evaluated per row. No UDF, so Catalyst can still optimize and push filters.",
    visual: {
      note: "users: 3 rows of messy text",
      flow: [
        { df: "users", cols: ["raw_name", "email", "phone"], rows: [
          ["asha RAO", "asha.rao@corp.io", "9876543210"],
          ["ravi kumar", "ravi.kumar#mail", "9123456789"],
          ["MEI lin", "mei.lin@data.org", "9000012345"]
        ] },
        { op: "7 exprs" },
        { df: "result", cols: ["phone", "name", "first", "last", "domain", "valid"], rows: [
          ["*****3210", "Asha Rao", "Asha", "Rao", "corp.io", "true"],
          ["*****6789", "Ravi Kumar", "Ravi", "Kumar", "(empty)", "false"],
          ["*****2345", "Mei Lin", "Mei", "Lin", "data.org", "true"]
        ], warn: [1] }
      ]
    },
    template:
      'name = F.initcap(F.trim(\n' +
      '           F.regexp_replace("raw_name", r"\\s+", " ")))\n' +
      '\n' +
      'result = (users\n' +
      '    .withColumn("name", name)\n' +
      '    .withColumn("first", F.split("name", " ").getItem(0))\n' +
      '    .withColumn("last", F.element_at(F.split("name", " "), -1))\n' +
      '    .withColumn("domain",\n' +
      '        F.regexp_extract("email", r"@([\\w.-]+)$", 1))\n' +
      '    .withColumn("valid",\n' +
      '        F.col("email").rlike(r"^[\\w.+-]+@[\\w-]+\\.[\\w.]+$"))\n' +
      '    .withColumn("phone",\n' +
      '        F.regexp_replace("phone", r"\\d(?=\\d{4})", "*"))\n' +
      '    .drop("raw_name", "email"))',
    dataTrace: [
      { line: "—",  df: "users",  step: "input",         rows: 3, note: "3 raw rows" },
      { line: "L4", df: "result", step: "7 column exprs", rows: 3, note: "narrow, one pass" }
    ],
    returns: "3 rows · cols: phone, name, first, last, domain, valid",
    whyOptimal: "Built-in string functions run inside the JVM with codegen. A Python UDF would ship every row to a Python worker and back, which is often 10x slower.",
    likelyFollowup: { q: "Count hashtags across all posts?", a: "F.regexp_extract_all(text, r'#(\\w+)', 1) gives an array. explode it, then groupBy and count." },
    triggerSignals: ["Extract domain, code, id from text", "Mask PII, normalize casing and spaces", "Parse log lines into fields"],
    commonTraps: ["regexp_extract returns an empty string, not null, when nothing matches. Test with == '' or wrap in nullif. Use raw strings r\"...\" so backslashes survive."],
    physicalPlan:
      '*(1) Project [regexp_replace(phone, \\d(?=\\d{4}), *, 1) AS phone, name, split(name,  , -1)[0] ...]\n' +
      '+- *(1) Project [email, phone, initcap(trim(regexp_replace(raw_name, \\s+,  , 1))) AS name ...]\n' +
      '   +- *(1) Scan ExistingRDD[raw_name,email,phone]',
    planNotes: [
      "The name expression is computed once in an inner Project...",
      "...and reused by first, last and the rest: Catalyst collapses the chain into two Projects with no shuffle."
    ],
    sql:
      'WITH n AS (\n' +
      "  SELECT *, initcap(trim(regexp_replace(raw_name, '\\\\s+', ' '))) AS name\n" +
      '  FROM users)\n' +
      "SELECT regexp_replace(phone, '\\\\d(?=\\\\d{4})', '*')  AS phone,\n" +
      '       name,\n' +
      "       split(name, ' ')[0]                        AS first,\n" +
      "       element_at(split(name, ' '), -1)           AS last,\n" +
      "       regexp_extract(email, '@([\\\\w.-]+)$', 1)   AS domain,\n" +
      "       email RLIKE '^[\\\\w.+-]+@[\\\\w-]+\\\\.[\\\\w.]+$' AS valid\n" +
      'FROM n',
    costModel: [
      { factor: "Native string functions", detail: "Linear in text length, no serialization." },
      { factor: "Python UDF equivalent", detail: "Every row pickled to a Python worker and back." },
      { factor: "Backtracking regex", detail: "Can be exponential on adversarial input." }
    ],
    atScale: [
      { symptom: "Regex step is the slowest stage", cause: "Catastrophic backtracking, e.g. (a+)+", fix: "Anchor patterns and avoid nested quantifiers." },
      { symptom: "Garbage after a split", cause: "Inconsistent delimiters", fix: "Normalize whitespace first on \\s+." },
      { symptom: "Wrong matches in SQL", cause: "Backslashes eaten by the SQL string literal", fix: "Double the backslashes, or spark.sql.parser.escapedStringLiterals." }
    ],
    edgeCases: [
      "regexp_extract returns an empty string, not null, on no match.",
      "split takes a regex: split(col, '.') splits on every char; use '\\\\.'.",
      "element_at is 1-based; getItem and [] are 0-based.",
      "In PySpark, regexp_extract_all's pattern is a Column, so a literal goes in lit()."
    ],
    sayIt: "I keep text cleaning in native functions so it stays in compiled JVM code; regexp_extract for fields, regexp_replace to rewrite, rlike to test.",
    followUps: [
      { q: "When is a UDF still justified for text?", a: "When the logic needs a library Spark lacks, e.g. a tokenizer. Prefer a pandas_udf so rows cross the boundary in Arrow batches." },
      { q: "Why is regexp_extract's empty string a problem?", a: "Downstream isNull checks miss failed matches; use nullif(regexp_extract(...), '')." }
    ]
  };

  T["05 · Arrays, JSON & Explode"] = {
    number: "05", family: "DataFrame Foundations",
    grain: "Parse a JSON string with from_json and a schema, then explode an array to one row per element. Each element becomes a normal row you can group.",
    shuffles: 2, broadcasts: 0, verified: "Spark 4.0.1 · 2/2 checks pass",
    keyApi: "from_json · explode · transform",
    visualMechanics: "3 orders become 3 item rows. Order 3 has an empty array, so plain explode drops it.",
    visual: {
      note: "raw: 3 orders → 3 item rows",
      flow: [
        { df: "raw", cols: ["order_id", "payload"], rows: [
          ["1", "{\"customer\":\"c1\",\"items\":[…]}"],
          ["2", "{\"customer\":\"c2\",\"items\":[…]}"],
          ["3", "{\"customer\":\"c3\",\"items\":[]}"]
        ], drop: [2] },
        { op: "from_json\nexplode" },
        { df: "flat", cols: ["order_id", "customer", "sku", "qty"], rows: [
          ["1", "c1", "A", "2"], ["1", "c1", "B", "1"], ["2", "c2", "A", "5"]
        ] },
        { op: "groupBy" },
        { df: "result", cols: ["sku", "units"], rows: [["A", "7"], ["B", "1"]] }
      ]
    },
    template:
      'schema = ("customer STRING, "\n' +
      '          "items ARRAY<STRUCT<sku: STRING, qty: INT>>")\n' +
      '\n' +
      'parsed = raw.withColumn("j", F.from_json("payload", schema))\n' +
      '\n' +
      'lines = parsed.select("order_id", "j.customer",\n' +
      '                      F.explode("j.items").alias("it"))\n' +
      '\n' +
      'flat = lines.select("order_id", "customer",\n' +
      '                    "it.sku", "it.qty")\n' +
      '\n' +
      'result = (flat.groupBy("sku")\n' +
      '              .agg(F.sum("qty").alias("units"))\n' +
      '              .orderBy(F.desc("units")))',
    dataTrace: [
      { line: "—",   df: "raw",    step: "input",     rows: 3, note: "3 JSON strings" },
      { line: "L4",  df: "parsed", step: "from_json", rows: 3, note: "string to struct" },
      { line: "L6",  df: "lines",  step: "explode",   rows: 3, note: "1 row per item; empty array drops" },
      { line: "L9",  df: "flat",   step: "select",    rows: 3, note: "struct fields to columns" },
      { line: "L12", df: "result", step: "groupBy",   rows: 2, note: "shuffle by sku" }
    ],
    returns: "2 rows · cols: sku, units",
    whyOptimal: "from_json and explode are narrow: each row expands in place, with no shuffle. Only the final groupBy moves data.",
    likelyFollowup: { q: "Sum an array per row without exploding?", a: "Use higher-order functions: F.aggregate(col, F.lit(0), lambda acc, x: acc + x), or F.transform and F.filter. No shuffle, no UDF." },
    triggerSignals: ["A column holds a list or JSON string", "\"Count per product inside the cart\"", "Membership test: array_contains"],
    commonTraps: ["explode drops rows whose array is null or empty. Use explode_outer to keep them. Exploding before a join multiplies rows, so aggregate first."],
    physicalPlan:
      '*(4) Sort [units DESC NULLS LAST], true, 0\n' +
      '+- Exchange rangepartitioning(units DESC NULLS LAST, 4)\n' +
      '   +- *(3) HashAggregate(keys=[sku], functions=[sum(qty)])\n' +
      '      +- Exchange hashpartitioning(sku, 4)\n' +
      '         +- *(2) HashAggregate(keys=[sku], functions=[partial_sum(qty)])\n' +
      '            +- *(2) Generate explode(items), false, [it]\n' +
      '               +- *(2) Project [from_json(payload) AS j]\n' +
      '                  +- *(1) Filter (size(from_json(payload).items) > 0)\n' +
      '                     +- *(1) Scan ExistingRDD[order_id,payload]',
    planNotes: [
      "Catalyst added a filter that drops rows whose array is null or empty: plain explode would emit nothing for them anyway.",
      "The generator: one output row per array element, in the same partition.",
      "Partial aggregation runs right after the explode, before the shuffle.",
      "Only one row per sku per partition crosses the network."
    ],
    sql:
      'SELECT it.sku, SUM(it.qty) AS units\n' +
      'FROM (\n' +
      '  SELECT explode(from_json(payload,\n' +
      "         'customer STRING, items ARRAY<STRUCT<sku: STRING, qty: INT>>').items) AS it\n" +
      '  FROM raw)\n' +
      'GROUP BY it.sku\n' +
      'ORDER BY units DESC',
    costModel: [
      { factor: "from_json", detail: "Parses each string once per row; schema avoids an inference pass." },
      { factor: "explode", detail: "Output rows = sum of array lengths; memory grows with the largest array." },
      { factor: "Higher-order functions", detail: "transform / filter / aggregate run per row with no row explosion." }
    ],
    atScale: [
      { symptom: "Row count explodes, joins slow down", cause: "Exploding before a join", fix: "Aggregate or filter first, explode last." },
      { symptom: "Executor OOM on one row", cause: "A single giant array", fix: "Cap or pre-split arrays upstream." },
      { symptom: "Malformed JSON becomes nulls silently", cause: "from_json returns null on parse failure", fix: "Count nulls after parsing; route them to quarantine." }
    ],
    edgeCases: [
      "explode drops null or empty arrays; explode_outer keeps the row with null.",
      "posexplode adds the element index.",
      "Struct fields are reached with dots: col('j.items').",
      "Spark 4 adds a VARIANT type and parse_json for semi-structured data without a fixed schema."
    ],
    sayIt: "I parse JSON once with an explicit schema, then either explode to rows when I need to group by elements, or use higher-order functions when I can stay one row per record.",
    followUps: [
      { q: "explode vs explode_outer?", a: "explode emits nothing for null or empty arrays, so the parent row disappears; explode_outer emits one row with null." },
      { q: "How do you sum an array without exploding?", a: "F.aggregate(col, F.lit(0).cast('long'), lambda acc, x: acc + x). The start value must match the element type." }
    ]
  };

  window.PYSPARK.PATTERN35_THEORY = T;
})();
