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


  // <<<FAMILIES_2_7_START>>>

  // =====================================================================
  // FAMILY 2 — Aggregation & Reshaping
  // =====================================================================

T["06 · GroupBy + Aggregate"] = {
  number: "06", family: "Aggregation & Reshaping",
  grain: "Many rows per key in, one row per key out. Put every metric in a single agg() so the data shuffles once.",
  shuffles: 2, broadcasts: 0, verified: "Spark 4.0.1 · 1/1 checks pass",
  keyApi: "groupBy · agg · max_by",
  visualMechanics: "8 orders in, 3 customers out. Spark pre-sums inside each partition, so only one partial row per key per partition crosses the network.",
  visual: {
    note: "orders: 8 rows → result: 3 rows",
    flow: [
      { df: "orders", cols: ["order_id", "customer_id", "amount"], rows: [
        ["101", "c1", "120"], ["102", "c1", "80"], ["103", "c2", "300"], ["104", "c1", "200"],
        ["105", "c3", "50"], ["106", "c2", "450"], ["107", "c1", "90"], ["108", "c3", "75"]
      ] },
      { op: "groupBy\nagg" },
      { df: "result", cols: ["customer_id", "revenue", "orders", "aov", "top_order"], rows: [
        ["c2", "750", "2", "375", "106"], ["c1", "490", "4", "122.5", "104"], ["c3", "125", "2", "62.5", "108"]
      ], hi: { 1: "accent" } }
    ]
  },
  template:
    'result = (orders.groupBy("customer_id")\n' +
    '    .agg(F.sum("amount").alias("revenue"),\n' +
    '         F.count("*").alias("orders"),\n' +
    '         F.round(F.avg("amount"), 2).alias("aov"),\n' +
    '         F.min("amount").alias("min_amt"),\n' +
    '         F.max("amount").alias("max_amt"),\n' +
    '         F.max_by("order_id", "amount").alias("top_order"))\n' +
    '    .orderBy(F.desc("revenue")))',
  dataTrace: [
    { line: "—",    df: "orders",    step: "input",         rows: 8, note: "8 rows, 2 partitions" },
    { line: "plan", df: "(partial)", step: "partial agg",   rows: 5, note: "each partition pre-sums its own keys" },
    { line: "plan", df: "(shuffle)", step: "exchange",      rows: 5, note: "only 5 partial rows cross the network, not 8" },
    { line: "L1",   df: "result",    step: "final agg",     rows: 3, note: "merge partials, 1 row per key" }
  ],
  returns: "3 rows · cols: customer_id, revenue, orders, aov, min_amt, max_amt, top_order",
  whyOptimal: "sum, count, min, max and avg are algebraic: they merge from partial results. Spark runs a partial HashAggregate before the shuffle (like a combiner), so the network carries one row per key per partition, not every order.",
  likelyFollowup: { q: "Same totals by customer AND by month AND overall?", a: "Use rollup('customer_id', 'month') or cube(...) for subtotals in one pass, or GROUPING SETS in SQL. grouping_id() tells subtotal rows apart." },
  triggerSignals: ["\"per customer\", \"per department\", \"each\"", "total / count / average / min / max", "One output row per key"],
  commonTraps: ["Selecting a column that is neither grouped nor aggregated fails.", "Do not groupBy().agg(F.collect_list(...)) on a hot key: one key's whole list must fit in one task."],
  physicalPlan:
    '*(3) Sort [revenue DESC NULLS LAST], true, 0\n' +
    '+- Exchange rangepartitioning(revenue DESC NULLS LAST, 4)\n' +
    '   +- *(2) HashAggregate(keys=[customer_id], functions=[sum(amount), count(1), avg(amount), min(amount), max(amount), max_by(order_id, amount)])\n' +
    '      +- Exchange hashpartitioning(customer_id, 4)\n' +
    '         +- *(1) HashAggregate(keys=[customer_id], functions=[partial_sum(amount), partial_count(1), partial_avg(amount), ...])\n' +
    '            +- *(1) Project [order_id, customer_id, amount]\n' +
    '               +- *(1) Scan ExistingRDD[order_id,customer_id,order_date,amount]',
  planNotes: [
    "Phase 1 runs in every map task. avg is carried as (sum, count); max_by as (value, ordering).",
    "Shuffle: hash(key) mod partitions decides which task gets each partial.",
    "Phase 2 merges the partials into final values.",
    "The final orderBy is a second, small shuffle on the aggregated rows."
  ],
  sql:
    'SELECT customer_id,\n' +
    '       SUM(amount)              AS revenue,\n' +
    '       COUNT(*)                 AS orders,\n' +
    '       ROUND(AVG(amount), 2)    AS aov,\n' +
    '       MIN(amount)              AS min_amt,\n' +
    '       MAX(amount)              AS max_amt,\n' +
    '       MAX_BY(order_id, amount) AS top_order\n' +
    'FROM orders\n' +
    'GROUP BY customer_id\n' +
    'ORDER BY revenue DESC',
  costModel: [
    { factor: "Shuffle volume", detail: "About partitions × distinct keys per partition, not total rows." },
    { factor: "Memory", detail: "A hash map of keys per task; spills to disk via the sort-based fallback when full." },
    { factor: "Extra aggregates", detail: "Free: all six metrics share the same shuffle." }
  ],
  atScale: [
    { symptom: "One task runs for hours", cause: "A hot key gets all its partials in one reducer", fix: "Two-stage salted aggregation (pattern 32)." },
    { symptom: "Huge shuffle despite few keys", cause: "A non-algebraic aggregate, e.g. collect_list", fix: "Avoid collecting; aggregate to scalars." },
    { symptom: "Spill to disk in the aggregate", cause: "Too many distinct keys per task", fix: "More shuffle partitions, or let AQE coalesce." }
  ],
  edgeCases: [
    "avg ignores nulls; count(*) does not.",
    "Grouping by a null key puts all nulls in one group.",
    "The output partition count is spark.sql.shuffle.partitions (200) unless AQE coalesces.",
    "rollup and cube compute subtotals in one pass, marked by grouping_id()."
  ],
  sayIt: "Spark aggregates map-side first, like a combiner, so only one partial row per key per partition is shuffled. That's why I put every metric in a single agg.",
  followUps: [
    { q: "HashAggregate vs SortAggregate vs ObjectHashAggregate?", a: "HashAggregate needs fixed-width mutable buffers (sum, count). Object-typed buffers like percentile use ObjectHashAggregate. SortAggregate is the fallback that sorts by key first." },
    { q: "Why is collect_list risky?", a: "It cannot be partially reduced to a fixed size: every value travels and one key's whole list must fit in one task." }
  ]
};

T["07 · Filter on Aggregates"] = {
  number: "07", family: "Aggregation & Reshaping",
  grain: "WHERE filters rows before grouping; HAVING filters groups after. In PySpark, HAVING is just a filter on the agg's output columns.",
  shuffles: 1, broadcasts: 0, verified: "Spark 4.0.1 · 1/1 checks pass",
  keyApi: "filter · groupBy · agg",
  visualMechanics: "c3 loses its 50 order to the WHERE filter, then its one surviving group fails both HAVING tests.",
  visual: {
    note: "orders: 8 rows → per_cust: 3 → result: 2",
    flow: [
      { df: "orders", cols: ["customer_id", "amount"], rows: [
        ["c1", "120"], ["c1", "80"], ["c2", "300"], ["c1", "200"],
        ["c3", "50"], ["c2", "450"], ["c1", "90"], ["c3", "75"]
      ], drop: [4] },
      { op: "WHERE >= 60\ngroupBy · agg" },
      { df: "per_cust", cols: ["customer_id", "n_orders", "spend", "avg_amt"], rows: [
        ["c3", "1", "75", "75"], ["c2", "2", "750", "375"], ["c1", "4", "490", "122.5"]
      ], drop: [0] },
      { op: "HAVING\nn>=3 | spend>500" },
      { df: "result", cols: ["customer_id", "n_orders", "spend", "avg_amt"], rows: [
        ["c2", "2", "750", "375"], ["c1", "4", "490", "122.5"]
      ] }
    ]
  },
  template:
    'per_cust = (orders\n' +
    '    .filter(F.col("amount") >= 60)                      # WHERE\n' +
    '    .groupBy("customer_id")\n' +
    '    .agg(F.count("*").alias("n_orders"),\n' +
    '         F.sum("amount").alias("spend"),\n' +
    '         F.avg("amount").alias("avg_amt")))\n' +
    '\n' +
    'result = per_cust.filter(                                # HAVING\n' +
    '    (F.col("n_orders") >= 3) | (F.col("spend") > 500))',
  dataTrace: [
    { line: "—",  df: "orders",   step: "input",         rows: 8, note: "8 orders" },
    { line: "L2", df: "per_cust", step: "filter + agg",  rows: 3, note: "1 order under 60 removed first" },
    { line: "L8", df: "result",   step: "filter (HAVING)", rows: 2, note: "keep busy or big spenders" }
  ],
  returns: "2 rows · cols: customer_id, n_orders, spend, avg_amt",
  whyOptimal: "Filtering rows before groupBy shrinks the shuffle. The HAVING filter runs on already-aggregated rows, one per group, so it is nearly free.",
  likelyFollowup: { q: "Customers above the company-wide average spend?", a: "Compute the average once with agg (or a window over all rows) and crossJoin or broadcast the one-row result, then filter." },
  triggerSignals: ["\"more than N orders\"", "\"total exceeds\", \"average above\"", "Multi-condition customer segments"],
  commonTraps: ["Filtering amount > 10000 before groupBy answers a different question than sum(amount) > 10000 after it. Know which one is asked."],
  physicalPlan:
    '*(2) Filter ((n_orders >= 3) OR (spend > 500.0))\n' +
    '+- *(2) HashAggregate(keys=[customer_id], functions=[count(1), sum(amount), avg(amount)])\n' +
    '   +- Exchange hashpartitioning(customer_id, 4)\n' +
    '      +- *(1) HashAggregate(keys=[customer_id], functions=[partial_count(1), partial_sum(amount), partial_avg(amount)])\n' +
    '         +- *(1) Project [customer_id, amount]\n' +
    '            +- *(1) Filter (isnotnull(amount) AND (amount >= 60.0))\n' +
    '               +- *(1) Scan ExistingRDD[order_id,customer_id,order_date,amount]',
  planNotes: [
    "WHERE: applied in the scan stage, before any aggregation.",
    "Partial aggregation runs over the already-filtered rows.",
    "The shuffle carries fewer partials thanks to the WHERE.",
    "HAVING: a plain filter on the final aggregate output."
  ],
  sql:
    'SELECT customer_id,\n' +
    '       COUNT(*)    AS n_orders,\n' +
    '       SUM(amount) AS spend,\n' +
    '       AVG(amount) AS avg_amt\n' +
    'FROM orders\n' +
    'WHERE amount >= 60                             -- WHERE: rows\n' +
    'GROUP BY customer_id\n' +
    'HAVING COUNT(*) >= 3 OR SUM(amount) > 500      -- HAVING: groups',
  costModel: [
    { factor: "WHERE", detail: "Reduces the input of every later stage." },
    { factor: "HAVING", detail: "Runs on one row per group: negligible." },
    { factor: "Pushing HAVING down", detail: "Impossible: the aggregate must be complete first." }
  ],
  atScale: [
    { symptom: "HAVING on a predicate that could be WHERE", cause: "Filtering a grouping column after aggregation", fix: "Catalyst pushes predicates on grouping keys below the aggregate anyway, but writing them as WHERE is clearer." },
    { symptom: "Comparison to a global average is slow", cause: "A window over all rows to get the average", fix: "Compute the scalar once, broadcast it, then filter." },
    { symptom: "Wrong answer, right code", cause: "A row filter used where a group filter was asked", fix: "Restate the question: rows or groups?" }
  ],
  edgeCases: [
    "In PySpark there is no having(): filter the agg output.",
    "You cannot reference an alias inside the same agg; filter afterwards.",
    "A HAVING on count(*) > 0 is always true: groups only exist when they have rows."
  ],
  sayIt: "WHERE filters rows before the shuffle, HAVING filters groups after the final merge; I push every row-level condition into WHERE so the shuffle is as small as possible.",
  followUps: [
    { q: "Does Catalyst move a HAVING predicate below the aggregate?", a: "Only if it references just grouping columns. A condition on an aggregate value has to wait for the final aggregate." },
    { q: "How do you filter groups against the overall average?", a: "agg the overall average once into a one-row DataFrame, crossJoin it (broadcast) and filter." }
  ]
};

T["08 · Dates: Parse & Bucket"] = {
  number: "08", family: "Aggregation & Reshaping",
  grain: "Convert strings to DATE or TIMESTAMP once, with an explicit format. Truncate to a bucket (day, week, month), then group by the bucket.",
  shuffles: 3, broadcasts: 0, verified: "Spark 4.0.1 · 2/2 checks pass",
  keyApi: "to_date · date_trunc · countDistinct",
  visualMechanics: "Seven dated strings parse once, then collapse into three month buckets.",
  visual: {
    note: "raw: 7 orders (dd/MM/yyyy) → monthly: 3 buckets",
    flow: [
      { df: "raw", cols: ["order_dt", "amount"], rows: [
        ["03/01/2024", "120"], ["04/01/2024", "300"], ["09/01/2024", "200"],
        ["01/02/2024", "450"], ["02/02/2024", "90"], ["15/02/2024", "75"], ["02/03/2024", "60"]
      ] },
      { op: "to_date\ndd/MM/yyyy" },
      { df: "typed", cols: ["order_dt", "d", "amount"], rows: [
        ["03/01/2024", "2024-01-03", "120"], ["04/01/2024", "2024-01-04", "300"],
        ["09/01/2024", "2024-01-09", "200"], ["01/02/2024", "2024-02-01", "450"],
        ["02/02/2024", "2024-02-02", "90"], ["15/02/2024", "2024-02-15", "75"], ["02/03/2024", "2024-03-02", "60"]
      ], hi: { 1: "accent" } },
      { op: "date_trunc\ngroupBy" },
      { df: "monthly", cols: ["month", "revenue", "buyers", "orders"], rows: [
        ["2024-01-01", "620", "2", "3"], ["2024-02-01", "615", "3", "3"], ["2024-03-01", "60", "1", "1"]
      ], hi: { 0: "accent" } }
    ]
  },
  template:
    'typed = raw.withColumn("d", F.to_date("order_dt", "dd/MM/yyyy"))\n' +
    '\n' +
    'monthly = (typed\n' +
    '    .withColumn("month", F.date_trunc("month", "d").cast("date"))\n' +
    '    .groupBy("month")\n' +
    '    .agg(F.sum("amount").alias("revenue"),\n' +
    '         F.countDistinct("customer_id").alias("buyers"),\n' +
    '         F.count("*").alias("orders"))\n' +
    '    .orderBy("month"))\n' +
    '\n' +
    'recent = typed.filter(\n' +
    '    F.col("d") >= F.date_sub(F.lit("2024-03-02"), 30))',
  dataTrace: [
    { line: "—",   df: "raw",     step: "input",       rows: 7, note: "strings, day first" },
    { line: "L1",  df: "typed",   step: "to_date",     rows: 7, note: "explicit pattern dd/MM/yyyy" },
    { line: "L3",  df: "monthly", step: "trunc + agg", rows: 3, note: "1 row per month" },
    { line: "L11", df: "recent",  step: "filter",      rows: 4, note: "last 30 days" }
  ],
  returns: "monthly: 3 rows · cols: month, revenue, buyers, orders",
  whyOptimal: "date_trunc gives one sortable key per bucket, so a single groupBy does the work. Parsing once into a typed column also allows partition pruning and range filters later.",
  likelyFollowup: { q: "Months with zero sales must appear?", a: "Build a calendar with F.sequence(start, end, F.expr('interval 1 month')), explode it, left-join the aggregates onto it, then coalesce nulls to 0." },
  triggerSignals: ["Daily, weekly or monthly counts", "\"in the last 30 days\"", "Year, month, day parts"],
  commonTraps: ["In Spark 4 (ANSI on) a string that does not match the pattern raises an error instead of returning null. Use F.try_to_timestamp for dirty inputs.", "Set spark.sql.session.timeZone explicitly so bucket keys are stable."],
  physicalPlan:
    '*(4) Sort [month], true, 0\n' +
    '+- Exchange rangepartitioning(month, 4)\n' +
    '   +- *(3) HashAggregate(keys=[month], functions=[sum(amount), count(1), count(distinct customer_id)])\n' +
    '      +- Exchange hashpartitioning(month, 4)\n' +
    '         +- *(2) HashAggregate(keys=[month], functions=[merge_sum(amount), merge_count(1), partial_count(distinct customer_id)])\n' +
    '            +- *(2) HashAggregate(keys=[month, customer_id], functions=[merge_sum(amount), merge_count(1)])\n' +
    '               +- Exchange hashpartitioning(month, customer_id, 4)\n' +
    '                  +- *(1) HashAggregate(keys=[month, customer_id], functions=[partial_sum(amount), partial_count(1)])\n' +
    '                     +- *(1) Project [customer_id, amount, cast(date_trunc(month, cast(gettimestamp(order_dt, dd/MM/yyyy) as date)) as date) AS month]\n' +
    '                        +- *(1) Scan ExistingRDD[order_dt,customer_id,amount]',
  planNotes: [
    "to_date became a parse with the explicit pattern; in ANSI mode bad strings throw.",
    "countDistinct rewrites the query: first aggregate by (month, customer_id)...",
    "...shuffle on both keys to dedupe customers...",
    "...then count the now-unique customers per month.",
    "A second shuffle does the final per-month merge, then a range shuffle for the sort."
  ],
  sql:
    'WITH typed AS (\n' +
    "  SELECT *, to_date(order_dt, 'dd/MM/yyyy') AS d FROM raw)\n" +
    "SELECT CAST(date_trunc('month', d) AS DATE) AS month,\n" +
    '       SUM(amount)                 AS revenue,\n' +
    '       COUNT(DISTINCT customer_id) AS buyers,\n' +
    '       COUNT(*)                    AS orders\n' +
    'FROM typed\n' +
    'GROUP BY 1\n' +
    'ORDER BY 1',
  costModel: [
    { factor: "Parsing", detail: "Once per row; reuse the typed column." },
    { factor: "countDistinct", detail: "An extra aggregation level and shuffle (visible in the plan)." },
    { factor: "Calendar gaps", detail: "A join to a generated calendar if empty buckets must appear." }
  ],
  atScale: [
    { symptom: "Counts shift by a day from the data's zone", cause: "Session time zone differs", fix: "Set spark.sql.session.timeZone explicitly (UTC)." },
    { symptom: "Job fails on one bad date string", cause: "ANSI parsing in Spark 4", fix: "try_to_timestamp / try_to_date, then audit the nulls." },
    { symptom: "Slow distinct counts over huge cardinality", cause: "Exact countDistinct", fix: "approx_count_distinct, or pre-aggregate daily distinct sets." }
  ],
  edgeCases: [
    "Pattern letters are case sensitive: MM is month, mm minutes, DD day of year.",
    "date_trunc returns a TIMESTAMP; cast to DATE for clean keys. trunc(date, 'month') returns a DATE.",
    "TIMESTAMP is an instant (shown in session time); TIMESTAMP_NTZ (Spark 3.4+) is a wall-clock value with no zone.",
    "datediff(end, start) counts days, end first."
  ],
  sayIt: "I parse once with an explicit pattern and a fixed session time zone, truncate to the bucket, and group by that key. Distinct counts cost an extra shuffle, so I use approx when exactness isn't required.",
  followUps: [
    { q: "Why does countDistinct add a shuffle?", a: "Spark first groups by (bucket, customer) to make customers unique, then counts per bucket: two aggregations, two exchanges." },
    { q: "TIMESTAMP vs TIMESTAMP_NTZ?", a: "TIMESTAMP stores an instant and renders it in the session zone; TIMESTAMP_NTZ stores the local date-time as written and never converts." }
  ]
};

T["09 · Percentiles & Outliers"] = {
  number: "09", family: "Aggregation & Reshaping",
  grain: "percentile is exact but holds every value of a group in memory. percentile_approx is bounded. Get the quartiles, then join them back to flag rows.",
  shuffles: 2, broadcasts: 0, verified: "Spark 4.0.1 · 1/1 checks pass",
  keyApi: "percentile · percentile_approx · join",
  visualMechanics: "api has q1 = 13.75 and q3 = 19, so its Tukey fence is 26.88. Only the 95 ms row crosses it.",
  visual: {
    note: "lat: 14 rows, 2 services → one outlier flagged",
    flow: [
      { df: "lat", cols: ["svc", "ms"], rows: [
        ["api", "14"], ["api", "15"], ["api", "16"], ["api", "95"], ["db", "41"], ["db", "43"]
      ], warn: [3] },
      { op: "groupBy\npercentile" },
      { df: "fences", cols: ["svc", "q1", "p50", "q3", "hi"], rows: [
        ["api", "13.75", "15.5", "19", "26.88"], ["db", "40.25", "41.5", "43.5", "48.38"]
      ], hi: { 4: "accent" } },
      { op: "join svc\nflag" },
      { df: "result", cols: ["svc", "ms", "hi", "outlier"], rows: [
        ["api", "14", "26.88", "false"], ["api", "95", "26.88", "true"], ["db", "41", "48.38", "false"], ["db", "43", "48.38", "false"]
      ], warn: [1], hi: { 3: "accent" } }
    ]
  },
  template:
    'qs = lat.groupBy("svc").agg(\n' +
    '    F.percentile("ms", 0.25).alias("q1"),\n' +
    '    F.percentile("ms", 0.50).alias("p50"),\n' +
    '    F.percentile("ms", 0.75).alias("q3"),\n' +
    '    F.percentile_approx("ms", 0.95, 10000).alias("p95"))\n' +
    '\n' +
    'fences = qs.withColumn("hi",\n' +
    '    F.col("q3") + 1.5 * (F.col("q3") - F.col("q1")))\n' +
    '\n' +
    'result = (lat.join(fences.select("svc", "p50", "hi"), "svc")\n' +
    '             .withColumn("outlier", F.col("ms") > F.col("hi")))',
  dataTrace: [
    { line: "—",   df: "lat",    step: "input",       rows: 14, note: "14 latencies" },
    { line: "L1",  df: "qs",     step: "agg",         rows: 2,  note: "4 quantiles per service" },
    { line: "L7",  df: "fences", step: "withColumn",  rows: 2,  note: "Tukey upper fence q3 + 1.5·IQR" },
    { line: "L10", df: "result", step: "join + flag", rows: 14, note: "each row vs its group fence" }
  ],
  returns: "14 rows · cols: svc, ms, p50, hi, outlier",
  whyOptimal: "One groupBy computes every quantile in one shuffle. The fences table has one row per service, so the join back is small — broadcast it in real data.",
  likelyFollowup: { q: "Assign every customer to a spend decile?", a: "F.ntile(10).over(Window.orderBy('spend')). Without partitionBy that puts all rows in one partition: for big data use percentile_approx to get cut points, then F.when bucketing." },
  triggerSignals: ["median, p90, p95, p99", "quartiles, IQR, outliers", "stddev, coefficient of variation"],
  commonTraps: ["percentile (exact) collects each group's values, so a huge group can run out of memory. Use percentile_approx or median() at scale, and say which one you used."],
  physicalPlan:
    '*(5) Project [svc, ms, p50, hi, (cast(ms as double) > hi) AS outlier]\n' +
    '+- *(5) SortMergeJoin [svc], [svc], Inner\n' +
    '   :- *(2) Sort [svc], false, 0\n' +
    '   :  +- Exchange hashpartitioning(svc, 4)\n' +
    '   :     +- *(1) Filter isnotnull(svc)\n' +
    '   :        +- *(1) Scan ExistingRDD[svc,ms]\n' +
    '   +- *(4) Sort [svc], false, 0\n' +
    '      +- *(4) Project [svc, p50, (q3 + ((q3 - q1) * 1.5)) AS hi]\n' +
    '         +- ObjectHashAggregate(keys=[svc], functions=[percentile(ms, 0.25), percentile(ms, 0.50), percentile(ms, 0.75)])\n' +
    '            +- Exchange hashpartitioning(svc, 4)\n' +
    '               +- ObjectHashAggregate(keys=[svc], functions=[partial_percentile(ms, 0.25), ...])\n' +
    '                  +- *(3) Filter isnotnull(svc)\n' +
    '                     +- *(3) Scan ExistingRDD[svc,ms]',
  planNotes: [
    "Exact percentile runs as ObjectHashAggregate: an object buffer of values per group, no codegen.",
    "The partial buffers (all the values) are shuffled to one task per group.",
    "The fence is plain arithmetic on the aggregated row.",
    "Join the per-group stats back to every row. Broadcast the stats in real data."
  ],
  sql:
    'WITH qs AS (\n' +
    '  SELECT svc,\n' +
    '         percentile(ms, 0.25) AS q1,\n' +
    '         percentile(ms, 0.50) AS p50,\n' +
    '         percentile(ms, 0.75) AS q3\n' +
    '  FROM lat GROUP BY svc)\n' +
    'SELECT l.svc, l.ms, q.p50,\n' +
    '       q.q3 + 1.5 * (q.q3 - q.q1)        AS hi,\n' +
    '       l.ms > q.q3 + 1.5 * (q.q3 - q.q1) AS outlier\n' +
    'FROM lat l JOIN qs q USING (svc)',
  costModel: [
    { factor: "percentile (exact)", detail: "Memory and shuffle proportional to the group's values." },
    { factor: "percentile_approx", detail: "A sketch of size about accuracy (default 10,000), relative error about 1/accuracy." },
    { factor: "Join back", detail: "Cheap when the stats table is broadcast." }
  ],
  atScale: [
    { symptom: "OOM in the percentile stage", cause: "Exact percentile on a huge group", fix: "percentile_approx or median at scale." },
    { symptom: "p99 is noisy", cause: "Too few samples in the tail", fix: "Report counts next to tail quantiles." },
    { symptom: "Deciles via ntile run in one task", cause: "A window without partitionBy", fix: "Compute cut points with percentile_approx, then bucket with when()." }
  ],
  edgeCases: [
    "percentile interpolates between values; percentile_approx returns an actual data value.",
    "median() (Spark 3.4+) is exact.",
    "Pass an array of quantiles to compute several in one pass.",
    "Nulls are ignored by both."
  ],
  sayIt: "Exact percentiles collect every value per group, so at scale I use percentile_approx with an accuracy I can justify, and I join the per-group fences back with a broadcast.",
  followUps: [
    { q: "Why did the site's median of (80, 90) come out as 80?", a: "percentile_approx returns an element of the data, not an interpolation. The exact median is 85." },
    { q: "What does the accuracy argument control?", a: "The sketch size: relative error is about 1/accuracy, with memory growing linearly." }
  ]
};

T["10 · Pivot & Conditional Aggregation"] = {
  number: "10", family: "Aggregation & Reshaping",
  grain: "pivot turns row values into columns. Pass the value list, or Spark runs an extra job to find it. unpivot reverses it, and sum(when(...)) gives one pivot cell by hand.",
  shuffles: 2, broadcasts: 0, verified: "Spark 4.0.1 · 1/1 checks pass",
  keyApi: "pivot · agg · when",
  visualMechanics: "Long to wide: B has no February sale, so that cell is null, not 0.",
  visual: {
    note: "sales: 6 long rows ↔ 2×3 wide grid",
    flow: [
      { df: "sales (long)", cols: ["product", "month", "amount"], rows: [
        ["A", "Jan", "100"], ["A", "Feb", "150"], ["B", "Jan", "80"],
        ["B", "Mar", "120"], ["A", "Mar", "90"], ["B", "Jan", "40"]
      ] },
      { op: "pivot(month)\nsum(amount)" },
      { df: "wide", cols: ["product", "Jan", "Feb", "Mar"], rows: [
        ["A", "100", "150", "90"], ["B", "120", "null", "120"]
      ], hi: { 2: "accent" } },
      { op: "unpivot" },
      { df: "long", cols: ["product", "month", "amount"], rows: [
        ["B", "Jan", "120"], ["B", "Feb", "null"], ["B", "Mar", "120"],
        ["A", "Jan", "100"], ["A", "Feb", "150"], ["A", "Mar", "90"]
      ] }
    ]
  },
  template:
    'wide = (sales.groupBy("product")\n' +
    '             .pivot("month", ["Jan", "Feb", "Mar"])\n' +
    '             .agg(F.sum("amount")))\n' +
    '\n' +
    'long = wide.unpivot("product", ["Jan", "Feb", "Mar"],\n' +
    '                    "month", "amount")\n' +
    '\n' +
    'cond = sales.groupBy("product").agg(\n' +
    '    F.sum(F.when(F.col("month") == "Jan", F.col("amount")))\n' +
    '     .alias("jan"),\n' +
    '    F.count_if(F.col("amount") > 100).alias("big_sales"))',
  dataTrace: [
    { line: "—",  df: "sales", step: "input",    rows: 6, note: "6 long rows" },
    { line: "L1", df: "wide",  step: "pivot",    rows: 2, note: "1 row per product, 1 col per month" },
    { line: "L5", df: "long",  step: "unpivot",  rows: 6, note: "back to rows; null cells kept" },
    { line: "L8", df: "cond",  step: "sum(when)", rows: 2, note: "one pivot cell by hand + a count_if" }
  ],
  returns: "wide: 2 rows · cols: product, Jan, Feb, Mar",
  whyOptimal: "A pivot is a groupBy with one conditional aggregate per value, so it is one shuffle for the base aggregation. Giving the values up front skips the job that collects distinct pivot values.",
  likelyFollowup: { q: "Unpivot on Spark before 3.4?", a: "selectExpr(\"product\", \"stack(3, 'Jan', Jan, 'Feb', Feb, 'Mar', Mar) as (month, amount)\")." },
  triggerSignals: ["\"months as columns\", report layout", "\"count of X where Y\" per group", "Wide to long for modelling"],
  commonTraps: ["Missing combinations become null, not 0: fill them for reports.", "Pivoting a high-cardinality column creates thousands of columns (the default limit is 10,000 values)."],
  physicalPlan:
    '*(3) Project [product, __pivot_sum(amount)[0] AS Jan, __pivot_sum(amount)[1] AS Feb, __pivot_sum(amount)[2] AS Mar]\n' +
    '+- HashAggregate(keys=[product], functions=[pivotfirst(month, sum(amount), Jan, Feb, Mar, 0, 0)])\n' +
    '   +- Exchange hashpartitioning(product, 4)\n' +
    '      +- HashAggregate(keys=[product], functions=[partial_pivotfirst(month, sum(amount), Jan, Feb, Mar, 0, 0)])\n' +
    '         +- *(2) HashAggregate(keys=[product, month], functions=[sum(amount)])\n' +
    '            +- Exchange hashpartitioning(product, month, 4)\n' +
    '               +- *(1) HashAggregate(keys=[product, month], functions=[partial_sum(amount)])\n' +
    '                  +- *(1) Scan ExistingRDD[product,month,amount]',
  planNotes: [
    "First aggregate by (product, month): the normal two-phase aggregation...",
    "...with its own shuffle...",
    "...then pivotfirst places each month's value into its column slot.",
    "A second shuffle gathers each product's slots into one row."
  ],
  sql:
    'SELECT * FROM sales\n' +
    "PIVOT (SUM(amount) FOR month IN ('Jan' AS Jan, 'Feb' AS Feb, 'Mar' AS Mar));\n" +
    '-- unpivot back:\n' +
    '-- SELECT * FROM wide UNPIVOT (amount FOR month IN (Jan, Feb, Mar))',
  costModel: [
    { factor: "With a value list", detail: "Two aggregations, no extra job." },
    { factor: "Without a value list", detail: "One more job to collect the distinct pivot values first." },
    { factor: "Width", detail: "One column per value: memory per row grows with cardinality." }
  ],
  atScale: [
    { symptom: "Thousands of output columns", cause: "Pivoting a high-cardinality column", fix: "Keep it low; pivot only for presentation." },
    { symptom: "Pivot fails on too many values", cause: "spark.sql.pivotMaxValues (10,000)", fix: "Pass the values you need explicitly." },
    { symptom: "Column order changes run to run", cause: "Values discovered from the data", fix: "Fix the list in code." }
  ],
  edgeCases: [
    "Missing combinations are null, not 0.",
    "unpivot (3.4+) or stack() go back to long form; unpivot drops nothing, and keeps null cells.",
    "count_if(cond) and sum(when(...)) are one-column pivots.",
    "Pivot values are compared exactly: 'jan' and 'Jan' are different columns."
  ],
  sayIt: "Pivot is a groupBy on the row key with one conditional aggregate per value. I always pass the value list, so Spark doesn't run a job to discover it.",
  followUps: [
    { q: "How would you pivot without pivot()?", a: "groupBy(key).agg(F.sum(F.when(col == 'Jan', amount)).alias('Jan'), ...): same plan, full control." },
    { q: "Why is pivot's column order nondeterministic without a list?", a: "The distinct values come back in whatever order the discovery job returns them." }
  ]
};

  // =====================================================================
  // FAMILY 3 — Joins
  // =====================================================================

T["11 · Equi Joins & Row Inflation"] = {
    number: "11", family: "Joins",
    grain: "Output rows = sum over keys of left matches times right matches. Make the dimension unique on its key first, or every duplicate copies the fact rows.",
    shuffles: 3, broadcasts: 0, verified: "Spark 4.0.1 · 4/4 checks pass",
    keyApi: "join · dropDuplicates · agg",
    vizType: "joinExecLab",
    vizData: {},
    visualMechanics: "The dimension has c1 twice. Joining it as-is turns 2 orders into 4 and doubles c1's revenue.",
    visual: {
      note: "orders 5, customers 5 (c1 dup) → bad 6 rows → deduped result",
      flow: [
        { df: "orders", cols: ["order_id", "customer_id", "amount"], rows: [
          ["101", "c1", "120"], ["102", "c1", "80"], ["103", "c2", "300"],
          ["104", "c3", "50"], ["105", "c9", "70"]
        ], drop: [4] },
        { op: "join\non customer_id" },
        { df: "customers", cols: ["customer_id", "name", "city"], rows: [
          ["c1", "Ana", "Pune"], ["c1", "Ana", "Pune"], ["c2", "Ben", "Delhi"],
          ["c3", "Cy", "Pune"], ["c4", "Dee", "Goa"]
        ], warn: [1] },
        { op: "fans out\n5 → 6 rows" },
        { df: "bad", cols: ["order_id", "customer_id", "amount", "city"], rows: [
          ["101", "c1", "120", "Pune"], ["101", "c1", "120", "Pune"],
          ["102", "c1", "80", "Pune"], ["102", "c1", "80", "Pune"],
          ["103", "c2", "300", "Delhi"], ["104", "c3", "50", "Pune"]
        ], warn: [1, 3] },
        { op: "dedupe dim\ngroupBy city" },
        { df: "result", cols: ["city", "revenue"], rows: [["Pune", "250"], ["Delhi", "300"]] }
      ]
    },
    template:
      'bad = orders.join(customers, "customer_id")               # c1 twice!\n' +
      '\n' +
      'dim = customers.dropDuplicates(["customer_id"])\n' +
      '\n' +
      'joined = orders.join(dim, "customer_id", "inner")\n' +
      'kept   = dim.join(orders, "customer_id", "left")\n' +
      '\n' +
      'result = (joined.groupBy("city")\n' +
      '                .agg(F.sum("amount").alias("revenue")))',
    dataTrace: [
      { line: "—",  df: "orders", step: "input",          rows: 5, note: "5 orders, 1 orphan (c9)" },
      { line: "L1", df: "bad",    step: "inner join",      rows: 6, note: "c1 matches 2 dim rows: 6 rows" },
      { line: "L3", df: "dim",    step: "dropDuplicates",  rows: 4, note: "1 row per key" },
      { line: "L5", df: "joined", step: "inner join",      rows: 4, note: "orphan dropped" },
      { line: "L6", df: "kept",   step: "left join",       rows: 5, note: "every customer, null if no order" },
      { line: "L8", df: "result", step: "groupBy city",    rows: 2, note: "revenue per city" }
    ],
    returns: "2 rows · cols: city, revenue",
    whyOptimal: "A sort-merge join shuffles both sides by key once, then streams matching rows. Deduplicating the dimension first is a cheap groupBy on the small side.",
    likelyFollowup: { q: "Keys have different names (cust_id vs id)?", a: "orders.join(customers, orders.cust_id == customers.id). Then drop one key, or select explicitly, to avoid ambiguous columns." },
    triggerSignals: ["Combine facts with a lookup table", "\"for every customer, even without orders\"", "Multi-table revenue rollup"],
    commonTraps: ["Always check count() before and after a join; duplicate dimension keys multiply fact rows.", "When joining on an expression both key columns survive. Use the string or list form on=\"key\" to keep just one."],
    physicalPlan:
      '*(6) HashAggregate(keys=[city], functions=[sum(amount)])\n' +
      '+- Exchange hashpartitioning(city, 4)\n' +
      '   +- *(5) HashAggregate(keys=[city], functions=[partial_sum(amount)])\n' +
      '      +- *(5) Project [amount, city]\n' +
      '         +- *(5) SortMergeJoin [customer_id], [customer_id], Inner\n' +
      '            :- *(2) Sort [customer_id], false, 0\n' +
      '            :  +- Exchange hashpartitioning(customer_id, 4)\n' +
      '            :     +- *(1) Project [customer_id, amount]\n' +
      '            :        +- *(1) Filter isnotnull(customer_id)\n' +
      '            :           +- *(1) Scan ExistingRDD[order_id,customer_id,amount]\n' +
      '            +- SortAggregate(key=[customer_id], functions=[first(city, false)])\n' +
      '               +- *(4) Sort [customer_id], false, 0\n' +
      '                  +- Exchange hashpartitioning(customer_id, 4)\n' +
      '                     +- SortAggregate(key=[customer_id], functions=[partial_first(city, false)])\n' +
      '                        +- *(3) Scan ExistingRDD[customer_id,name,city]',
    planNotes: [
      "dropDuplicates(['customer_id']) compiles to first(city) per key: Spark keeps an arbitrary row.",
      "Deduplication needs its own shuffle before the join.",
      "Sort-merge join: both sides hash-partitioned by key and sorted, then merged like a zipper.",
      "Inferred: an inner equi-join can never match a null key, so nulls are dropped before the shuffle."
    ],
    sql:
      'WITH dim AS (                -- one row per key first\n' +
      '  SELECT * FROM (\n' +
      '    SELECT *, ROW_NUMBER() OVER (PARTITION BY customer_id\n' +
      '                                 ORDER BY name) AS rn\n' +
      '    FROM customers) WHERE rn = 1)\n' +
      'SELECT city, SUM(amount) AS revenue\n' +
      'FROM orders JOIN dim USING (customer_id)\n' +
      'GROUP BY city',
    costModel: [
      { factor: "Sort-merge join", detail: "Shuffle both sides once + sort; streams, so memory is bounded." },
      { factor: "Output size", detail: "Sum of left x right matches per key: check it." },
      { factor: "Dimension dedupe", detail: "One aggregation on the small side." }
    ],
    atScale: [
      { symptom: "Join output is 10x the input", cause: "Duplicate keys on the dimension side", fix: "Dedupe or aggregate the dimension first; assert counts." },
      { symptom: "One join task never finishes", cause: "Skewed key (often null or a default)", fix: "AQE skew join, salting, or filter that key out." },
      { symptom: "Shuffle of a small table, no broadcast", cause: "Statistics unknown", fix: "F.broadcast hint, or keep statistics fresh." }
    ],
    edgeCases: [
      "join(other, 'key') keeps one key column; an expression join keeps both.",
      "left join keeps unmatched left rows with nulls on the right side.",
      "A filter on right-side columns after a left join turns it into an inner join.",
      "Joining on columns with different types adds a cast and may disable pruning."
    ],
    sayIt: "I check the key's uniqueness on the dimension before the join, because output rows are the product of matches per key. Spark's default for two large inputs is a sort-merge join: one shuffle per side.",
    followUps: [
      { q: "How does Spark choose a join strategy?", a: "With an equality key: broadcast hash if one side is under the threshold or hinted, otherwise sort-merge (shuffled hash if preferred and one side is much smaller). Without one: broadcast nested loop or cartesian." },
      { q: "Why is dropDuplicates not deterministic?", a: "It is a first() aggregate per key: whichever row reaches the aggregate first wins, which depends on partitioning and task order." }
    ]
  };

  T["12 · Anti, Semi & the NOT IN Trap"] = {
    number: "12", family: "Joins",
    grain: "left_anti keeps left rows with no match. left_semi keeps left rows with at least one match. Neither adds right columns nor duplicates rows.",
    shuffles: 2, broadcasts: 0, verified: "Spark 4.0.1 · 4/4 checks pass",
    keyApi: "left_anti · left_semi · eqNullSafe",
    visualMechanics: "One null customer_id in orders makes NOT IN return nothing. left_anti still returns c2 and c4.",
    visual: {
      note: "customers 4, orders 5 (one null key) → anti 2, semi 2, NOT IN 0",
      flow: [
        { df: "customers", cols: ["customer_id"], rows: [["c1"], ["c2"], ["c3"], ["c4"]], drop: [0, 2] },
        { op: "anti / semi\non customer_id" },
        { df: "orders", cols: ["order_id", "customer_id"], rows: [
          ["101", "c1"], ["102", "c1"], ["103", "c3"], ["104", "null"], ["105", "c9"]
        ], warn: [3] },
        { op: "→" },
        { df: "never (left_anti)", cols: ["customer_id"], rows: [["c2"], ["c4"]] },
        { df: "buyers (left_semi)", cols: ["customer_id"], rows: [["c1"], ["c3"]] }
      ]
    },
    template:
      'never   = customers.join(orders, "customer_id", "left_anti")\n' +
      'buyers  = customers.join(orders, "customer_id", "left_semi")\n' +
      'orphans = orders.join(customers, "customer_id", "left_anti")\n' +
      '\n' +
      'customers.createOrReplaceTempView("c")\n' +
      'orders.createOrReplaceTempView("o")\n' +
      'not_in = spark.sql("""\n' +
      '     SELECT * FROM c WHERE customer_id NOT IN\n' +
      '          (SELECT customer_id FROM o)""")           # 0 rows!\n' +
      '\n' +
      'result = never',
    dataTrace: [
      { line: "L1", df: "never",   step: "left_anti", rows: 2, note: "customers with no order" },
      { line: "L2", df: "buyers",  step: "left_semi", rows: 2, note: "c1 once, not twice" },
      { line: "L3", df: "orphans", step: "left_anti", rows: 2, note: "orders with unknown customer" },
      { line: "L7", df: "not_in",  step: "NOT IN",    rows: 0, note: "one null in o: zero rows" }
    ],
    returns: "never: 2 rows · buyers: 2 rows · not_in: 0 rows",
    whyOptimal: "Semi and anti joins stop at the first match per left row and never widen the output. Broadcast the right side when it is small and the join needs no shuffle.",
    likelyFollowup: { q: "Join on a key that is itself nullable?", a: "Plain == never matches null to null. Use a.k.eqNullSafe(b.k) (SQL <=>) so nulls pair up." },
    triggerSignals: ["\"never\", \"did not\", \"without\"", "\"exists in\", \"has at least one\"", "Orphan / referential-integrity checks"],
    commonTraps: ["Do not answer \"customers without orders\" with a left join + filter isNull on a nullable column. Use left_anti.", "Never use NOT IN on a nullable subquery: one null and it returns no rows."],
    physicalPlan:
      '*(5) SortMergeJoin [customer_id], [customer_id], LeftAnti\n' +
      ':- *(2) Sort [customer_id], false, 0\n' +
      ':  +- Exchange hashpartitioning(customer_id, 4)\n' +
      ':     +- *(1) Scan ExistingRDD[customer_id]\n' +
      '+- *(4) Sort [customer_id], false, 0\n' +
      '   +- Exchange hashpartitioning(customer_id, 4)\n' +
      '      +- *(3) Project [customer_id]\n' +
      '         +- *(3) Filter isnotnull(customer_id)\n' +
      '            +- *(3) Scan ExistingRDD[order_id,customer_id]',
    planNotes: [
      "The anti join itself: emits left rows with no match on the right.",
      "Only the right side drops null keys. Left rows with a null key are kept: they can never match, so they qualify.",
      "Both sides shuffle by key, as in any sort-merge join."
    ],
    sql:
      'SELECT c.*\n' +
      'FROM customers c\n' +
      'WHERE NOT EXISTS (SELECT 1 FROM orders o\n' +
      '                  WHERE o.customer_id = c.customer_id);\n' +
      '-- same as: customers LEFT ANTI JOIN orders USING (customer_id)\n' +
      '-- left_semi: WHERE EXISTS (...)',
    costModel: [
      { factor: "Semi / anti", detail: "Same shuffle as a join, smaller output; no row multiplication." },
      { factor: "Broadcast", detail: "If the right side is small, no shuffle at all." },
      { factor: "NOT IN", detail: "Planned as a null-aware anti join, which can force a broadcast nested loop." }
    ],
    atScale: [
      { symptom: "Anti join with a huge right side", cause: "Shuffling a big table to test existence", fix: "Distinct the right keys first, or broadcast if they fit." },
      { symptom: "NOT IN query is very slow", cause: "Null-aware semantics block hash plans", fix: "Rewrite as NOT EXISTS / left_anti." },
      { symptom: "Wrong orphan count", cause: "Comparing keys of different types", fix: "Cast both sides to one type before joining." }
    ],
    edgeCases: [
      "NOT IN with any null in the subquery returns no rows.",
      "left_anti is NOT EXISTS: nulls on the right are ignored.",
      "left_semi does not duplicate left rows even if many right rows match.",
      "eqNullSafe (<=>) makes null match null."
    ],
    sayIt: "For 'never' and 'exists' questions I use left_anti and left_semi: they don't multiply rows, they ignore right-side nulls, and they avoid the NOT IN null trap.",
    followUps: [
      { q: "Why does NOT IN return zero rows here?", a: "x NOT IN (1, null) means x <> 1 AND x <> null; the second comparison is null, so the predicate is never true." },
      { q: "Semi join vs inner join + distinct?", a: "Same result for the left columns, but the semi join never builds the multiplied rows and skips the distinct." }
    ]
  };

  T["13 · Self Joins: Managers & Pairs"] = {
    number: "13", family: "Joins",
    grain: "Alias the same table twice and join a row to a related row: employee to manager, or person to peer. Use a < b to get each pair once.",
    shuffles: 2, broadcasts: 0, verified: "Spark 4.0.1 · 2/2 checks pass",
    keyApi: "alias · self-join · col",
    visualMechanics: "Each employee row is matched to its manager's row in the same table; the root keeps a null manager.",
    visual: {
      note: "employees 6 rows, 1 root → earns_more 2",
      flow: [
        { df: "e (employees)", cols: ["emp_id", "name", "salary", "manager_id"], rows: [
          ["e1", "Asha", "165000", "null"], ["e2", "Ravi", "128000", "e1"],
          ["e3", "Mei", "142000", "e1"], ["e4", "Tom", "95000", "e2"],
          ["e5", "Kai", "131000", "e2"], ["e6", "Lena", "150000", "e3"]
        ] },
        { op: "join\ne.manager_id = m.emp_id" },
        { df: "m (employees)", cols: ["emp_id", "name", "salary"], rows: [
          ["e1", "Asha", "165000"], ["e2", "Ravi", "128000"], ["e3", "Mei", "142000"],
          ["e4", "Tom", "95000"], ["e5", "Kai", "131000"], ["e6", "Lena", "150000"]
        ] },
        { op: "with_mgr →\nfilter salary > mgr_salary" },
        { df: "earns_more", cols: ["name", "salary", "manager", "mgr_salary"], rows: [
          ["Kai", "131000", "Ravi", "128000"], ["Lena", "150000", "Mei", "142000"]
        ], hi: { 1: "accent" } }
      ]
    },
    template:
      'e = employees.alias("e")\n' +
      'm = employees.alias("m")\n' +
      '\n' +
      'with_mgr = (e.join(m, F.col("e.manager_id") == F.col("m.emp_id"),\n' +
      '                   "left")\n' +
      '             .select("e.name", "e.salary",\n' +
      '                     F.col("m.name").alias("manager"),\n' +
      '                     F.col("m.salary").alias("mgr_salary")))\n' +
      '\n' +
      'earns_more = with_mgr.filter(F.col("salary") > F.col("mgr_salary"))\n' +
      '\n' +
      'pairs = (e.join(m, (F.col("e.dept") == F.col("m.dept")) &\n' +
      '                   (F.col("e.emp_id") < F.col("m.emp_id")))\n' +
      '          .select(F.col("e.name").alias("a"),\n' +
      '                  F.col("m.name").alias("b")))\n' +
      '\n' +
      'result = earns_more',
    dataTrace: [
      { line: "L4",  df: "with_mgr",   step: "left self-join",  rows: 6, note: "root keeps a null manager" },
      { line: "L10", df: "earns_more", step: "filter",          rows: 2, note: "salary vs manager's salary" },
      { line: "L12", df: "pairs",      step: "self-join with <", rows: 7, note: "same dept, each pair once" }
    ],
    returns: "earns_more: 2 rows · cols: name, salary, manager, mgr_salary",
    whyOptimal: "It is an ordinary equi-join, so one shuffle on each side. For pairs, the a < b condition halves the output and removes self-matches before they are materialized.",
    likelyFollowup: { q: "Count direct reports and flag managers?", a: "employees.groupBy('manager_id').count(), then left-join back on emp_id. A null count means an individual contributor." },
    triggerSignals: ["\"manager\", \"reports to\", \"same department\"", "\"earns more than their manager\"", "Pairs of users who share X"],
    commonTraps: ["Without aliases, employees.salary is ambiguous after the join.", "Using != instead of < returns every pair twice."],
    physicalPlan:
      '*(5) Project [name, salary, name AS manager, salary AS mgr_salary]\n' +
      '+- *(5) SortMergeJoin [manager_id], [emp_id], Inner, (salary > salary)\n' +
      '   :- *(2) Sort [manager_id], false, 0\n' +
      '   :  +- Exchange hashpartitioning(manager_id, 4)\n' +
      '   :     +- *(1) Project [name, salary, manager_id]\n' +
      '   :        +- *(1) Filter (isnotnull(salary) AND isnotnull(manager_id))\n' +
      '   :           +- *(1) Scan ExistingRDD[emp_id,name,dept,salary,manager_id]\n' +
      '   +- *(4) Sort [emp_id], false, 0\n' +
      '      +- Exchange hashpartitioning(emp_id, 4)\n' +
      '         +- *(3) Project [emp_id, name, salary]\n' +
      '            +- *(3) Filter (isnotnull(salary) AND isnotnull(emp_id))\n' +
      '               +- *(3) Scan ExistingRDD[emp_id,name,dept,salary,manager_id]',
    planNotes: [
      "The equality on manager_id = emp_id drives the join; salary > manager salary is evaluated as an extra condition during the merge.",
      "The root (no manager) is dropped before the shuffle: an inner join cannot match it.",
      "The same table is scanned and shuffled twice, once per alias."
    ],
    sql:
      'SELECT e.name, e.salary,\n' +
      '       m.name   AS manager,\n' +
      '       m.salary AS mgr_salary\n' +
      'FROM employees e\n' +
      'JOIN employees m ON e.manager_id = m.emp_id\n' +
      'WHERE e.salary > m.salary;\n' +
      '-- pairs: JOIN employees m ON e.dept = m.dept AND e.emp_id < m.emp_id',
    costModel: [
      { factor: "Manager lookup", detail: "One join, both copies shuffled." },
      { factor: "Pairs within a group", detail: "Quadratic in group size: n(n-1)/2 with a < b." },
      { factor: "Reusing the scan", detail: "Cache the table if it is expensive to compute." }
    ],
    atScale: [
      { symptom: "Pair generation explodes", cause: "A large department produces millions of pairs", fix: "Filter early, or pair within smaller keys." },
      { symptom: "Ambiguous column errors", cause: "Both copies share column names", fix: "Alias both sides and select with col('e.x')." },
      { symptom: "Mirrored duplicates", cause: "!= instead of < on the id", fix: "Use a < b to emit each pair once." }
    ],
    edgeCases: [
      "Use a left join to keep the root employee with a null manager.",
      "Spark 4 reports the string form 'c.customer_id' as ambiguous when both sides have it; use col().",
      "A self join on a mutable column needs a stable snapshot (cache) for consistent results."
    ],
    sayIt: "I alias the table twice and join each row to its related row. For pairs, the a < b condition keeps each pair once and removes self-matches before they are built.",
    followUps: [
      { q: "How many pairs does a department of 1,000 produce?", a: "1,000 x 999 / 2 = 499,500 with a < b; twice that with !=." },
      { q: "How do you count direct reports?", a: "groupBy(manager_id).count(), then left-join it back on emp_id: null means individual contributor." }
    ]
  };

  T["14 · Hierarchies: Iterative Joins"] = {
    number: "14", family: "Joins",
    grain: "A tree of unknown depth is walked one level per join. Start at the roots and join children onto the frontier until it is empty, with a depth cap.",
    shuffles: 8, broadcasts: 0, verified: "Spark 4.0.1 · 2/2 checks pass",
    keyApi: "unionByName · localCheckpoint · isEmpty",
    visualMechanics: "Each loop is one join: level k's employees become level k+1's managers.",
    visual: {
      note: "employees 8 rows, 4 levels → one join per level",
      flow: [
        { df: "employees", cols: ["emp_id", "name", "manager_id"], rows: [
          ["1", "Asha", "null"], ["2", "Mei", "1"], ["3", "Ravi", "1"],
          ["4", "Kai", "2"], ["5", "Lena", "2"], ["6", "Tom", "3"]
        ] },
        { op: "loop: join\nmanager_id = frontier.emp_id" },
        { df: "level", cols: ["emp_id", "lvl"], rows: [
          ["1", "0"], ["2", "1"], ["3", "1"], ["4", "2"], ["5", "2"], ["6", "2"]
        ], hi: { 1: "accent" } },
        { op: "groupBy lvl" },
        { df: "per_level", cols: ["lvl", "people", "names"], rows: [
          ["0", "1", "Asha"], ["1", "2", "Mei, Ravi"],
          ["2", "3", "Kai, Lena, Tom"], ["3", "2", "Ian, Zoe"]
        ] }
      ]
    },
    template:
      'level = (employees.filter(F.col("manager_id").isNull())\n' +
      '                   .select("emp_id", F.lit(0).alias("lvl")))\n' +
      'frontier = level\n' +
      '\n' +
      'for depth in range(1, 20):                 # hard cap on depth\n' +
      '    kids = (employees\n' +
      '        .join(frontier.select(F.col("emp_id").alias("manager_id")),\n' +
      '              "manager_id")\n' +
      '        .select("emp_id", F.lit(depth).alias("lvl")))\n' +
      '    if kids.isEmpty():\n' +
      '        break\n' +
      '    level = level.unionByName(kids)\n' +
      '    frontier = kids.localCheckpoint()      # cut the lineage\n' +
      '\n' +
      'result = level.join(employees.select("emp_id", "name"), "emp_id")',
    dataTrace: [
      { line: "L1",  df: "level",    step: "roots",          rows: 1, note: "manager_id is null: 1 root" },
      { line: "L6",  df: "kids",     step: "join frontier",  rows: 2, note: "children of the current frontier" },
      { line: "L10", df: "isEmpty",  step: "stop test",      rows: 0, note: "1 cheap job per level; stops when empty" },
      { line: "L13", df: "frontier", step: "localCheckpoint", rows: 2, note: "cut the lineage so the plan stays flat" },
      { line: "L15", df: "result",   step: "attach names",   rows: 8, note: "8 employees, depth 0..3" }
    ],
    returns: "8 rows · cols: emp_id, lvl, name",
    whyOptimal: "Each level costs one small join against the current frontier, not the whole result. The depth d is usually small, so that is d joins. localCheckpoint keeps the plan from growing quadratically.",
    likelyFollowup: { q: "Only the skip-level manager?", a: "No loop needed: chain two self-joins, e to m on e.manager_id, then m to mm on m.manager_id. Spark 4.1+ also supports recursive CTEs in SQL." },
    triggerSignals: ["\"level in the hierarchy\", \"all descendants\"", "Unknown depth, parent/child table", "Bill of materials, category trees"],
    commonTraps: ["Forgetting a depth cap turns a cyclic record (A manages B manages A) into an infinite loop.", "Without checkpointing, plan analysis time explodes after about 20 iterations."],
    physicalPlan:
      '*(26) Project [emp_id, lvl, name]\n' +
      '+- *(26) SortMergeJoin [emp_id], [emp_id], Inner\n' +
      '   :- *(22) Sort [emp_id], false, 0\n' +
      '   :  +- Exchange hashpartitioning(emp_id, 4)\n' +
      '   :     +- Union\n' +
      '   :        :- *(1) Project [emp_id, 0 AS lvl]\n' +
      '   :        :  +- *(1) Filter (isnull(manager_id) AND isnotnull(emp_id))\n' +
      '   :        :     +- *(1) Scan ExistingRDD[emp_id,name,dept,salary,manager_id]\n' +
      '   :        :- *(9) Project [emp_id, 1 AS lvl]\n' +
      '   :        :  +- *(9) SortMergeJoin [manager_id], [manager_id], Inner\n' +
      '   :        :     :- *(5) Sort [manager_id], false, 0\n' +
      '   :        :     :  +- Exchange hashpartitioning(manager_id, 4)\n' +
      '   :        :     :     +- *(5) Scan ExistingRDD[emp_id,manager_id]\n' +
      '   :        :     +- *(8) Sort [manager_id], false, 0\n' +
      '   :        :        +- Exchange hashpartitioning(manager_id, 4)\n' +
      '   :        :           +- *(8) Scan localCheckpoint[manager_id]\n' +
      '   :        :- ... level 2 join (2 more exchanges) ...\n' +
      '   :        +- ... level 3 join (2 more exchanges) ...\n' +
      '   +- *(25) Sort [emp_id], false, 0\n' +
      '      +- Exchange hashpartitioning(emp_id, 4)\n' +
      '         +- *(24) Scan ExistingRDD[emp_id,name]',
    planNotes: [
      "Each level is unioned into the result...",
      "...and the plan still contains every earlier level: lineage grows with each iteration unless it is cut.",
      "One join per level: children of the current frontier.",
      "localCheckpoint truncates the lineage so plan analysis does not blow up."
    ],
    sql:
      '-- Spark 4.0 SQL has no recursive CTE: unroll to a fixed depth\n' +
      'SELECT e.emp_id,\n' +
      '       CASE WHEN e.manager_id  IS NULL THEN 0\n' +
      '            WHEN m1.manager_id IS NULL THEN 1\n' +
      '            WHEN m2.manager_id IS NULL THEN 2\n' +
      '            WHEN m3.manager_id IS NULL THEN 3 ELSE 4 END AS lvl,\n' +
      '       e.name\n' +
      'FROM employees e\n' +
      'LEFT JOIN employees m1 ON e.manager_id  = m1.emp_id\n' +
      'LEFT JOIN employees m2 ON m1.manager_id = m2.emp_id\n' +
      'LEFT JOIN employees m3 ON m2.manager_id = m3.emp_id',
    costModel: [
      { factor: "Joins", detail: "One per level of depth d, against the frontier only." },
      { factor: "Driver round trips", detail: "One isEmpty() job per level." },
      { factor: "Plan size", detail: "Grows every loop unless the lineage is cut." }
    ],
    atScale: [
      { symptom: "Analysis slows to a crawl after 20 loops", cause: "The plan nests deeper every iteration", fix: "localCheckpoint() (or checkpoint() with a directory) each loop." },
      { symptom: "Infinite loop", cause: "A cycle in bad data", fix: "Cap the depth; detect repeated ids." },
      { symptom: "checkpoint() fails", cause: "No checkpoint directory set", fix: "spark.sparkContext.setCheckpointDir, or localCheckpoint." }
    ],
    edgeCases: [
      "Roots are rows with a null manager_id.",
      "Orphans (manager not in the table) never get a level: report them.",
      "Spark 4.0 SQL has no WITH RECURSIVE; Spark 4.1 adds recursive CTEs.",
      "For a fixed depth, chained self-joins avoid the loop."
    ],
    sayIt: "I start from the roots and join children onto the frontier level by level, cutting lineage with localCheckpoint and capping the depth so bad data cannot loop forever.",
    followUps: [
      { q: "checkpoint vs localCheckpoint?", a: "checkpoint writes to reliable storage and survives executor loss; localCheckpoint keeps blocks on executors: faster, but lost if an executor dies." },
      { q: "When is a graph library better?", a: "For many iterations or general graphs (cycles, shortest paths): GraphFrames' connected components or Pregel API." }
    ]
  };

  T["15 · As-Of & Range Joins"] = {
    number: "15", family: "Joins",
    grain: "Join on the key plus a range condition, then keep the closest match per left row with row_number. The equality key keeps the join from becoming a cross product.",
    shuffles: 3, broadcasts: 0, verified: "Spark 4.0.1 · 1/1 checks pass",
    keyApi: "join · Window · row_number",
    visualMechanics: "Trade 2 (Jan 20) sees both X prices. The Jan 15 one is newer, so it wins.",
    visual: {
      note: "trades 4, prices 3 → one effective price per trade",
      flow: [
        { df: "trades", cols: ["trade_id", "sym", "d"], rows: [
          ["1", "X", "2024-01-05"], ["2", "X", "2024-01-20"],
          ["3", "Y", "2024-01-03"], ["4", "Y", "2024-01-01"]
        ] },
        { op: "join\nsym = sym AND eff_from <= d" },
        { df: "prices", cols: ["sym", "eff_from", "price"], rows: [
          ["X", "2024-01-01", "10"], ["X", "2024-01-15", "12"], ["Y", "2024-01-02", "50"]
        ] },
        { op: "row_number\nrn = 1 (newest)" },
        { df: "result", cols: ["trade_id", "sym", "d", "eff_from", "price"], rows: [
          ["2", "X", "2024-01-20", "2024-01-15", "12"],
          ["4", "Y", "2024-01-01", "null", "null"],
          ["1", "X", "2024-01-05", "2024-01-01", "10"],
          ["3", "Y", "2024-01-03", "2024-01-02", "50"]
        ], hi: { 4: "accent" }, warn: [1] }
      ]
    },
    template:
      't, p = trades.alias("t"), prices.alias("p")\n' +
      '\n' +
      'cand = t.join(p, (F.col("t.sym") == F.col("p.sym")) &\n' +
      '                 (F.col("p.eff_from") <= F.col("t.d")),\n' +
      '                 "left")\n' +
      '\n' +
      'w = Window.partitionBy("t.trade_id").orderBy(F.desc("p.eff_from"))\n' +
      '\n' +
      'result = (cand.withColumn("rn", F.row_number().over(w))\n' +
      '              .filter("rn = 1")\n' +
      '              .select("t.trade_id", "t.sym", "t.d",\n' +
      '                      "p.eff_from", "p.price"))',
    dataTrace: [
      { line: "—",  df: "trades", step: "input",               rows: 4, note: "4 trades" },
      { line: "L3", df: "cand",   step: "range join",          rows: 5, note: "every earlier price per trade" },
      { line: "L9", df: "result", step: "row_number, rn = 1",  rows: 4, note: "the price in effect per trade" }
    ],
    returns: "4 rows · cols: trade_id, sym, d, eff_from, price",
    whyOptimal: "The equality on sym lets Spark use a sort-merge join with the range as a post-filter. Without the equality, Spark must do a nested-loop join. The window then picks one row per trade.",
    likelyFollowup: { q: "Find January buyers who did not buy again within 30 days?", a: "Self-join orders on the customer with o2.d between o1.d + 1 and o1.d + 30, then left_anti the January buyers against those matches." },
    triggerSignals: ["\"price / rule in effect at the time\"", "\"within N days after\"", "Event-to-dimension by validity window"],
    commonTraps: ["A pure range join (no equality key) becomes a BroadcastNestedLoop or Cartesian join.", "Add a coarse key, such as a date bucket, to split the work."],
    physicalPlan:
      '*(7) Project [trade_id, sym, d, eff_from, price]\n' +
      '+- *(7) Filter (rn = 1)\n' +
      '   +- Window [row_number() windowspecdefinition(trade_id, eff_from DESC NULLS LAST)]\n' +
      '      +- WindowGroupLimit [trade_id], [eff_from DESC NULLS LAST], row_number(), 1, Final\n' +
      '         +- *(6) Sort [trade_id, eff_from DESC NULLS LAST], false, 0\n' +
      '            +- Exchange hashpartitioning(trade_id, 4)\n' +
      '               +- WindowGroupLimit [trade_id], [eff_from DESC NULLS LAST], row_number(), 1, Partial\n' +
      '                  +- *(5) Sort [trade_id, eff_from DESC NULLS LAST], false, 0\n' +
      '                     +- *(5) Project [trade_id, sym, d, eff_from, price]\n' +
      '                        +- *(5) SortMergeJoin [sym], [sym], LeftOuter, (eff_from <= d)\n' +
      '                           :- *(2) Sort [sym], false, 0\n' +
      '                           :  +- Exchange hashpartitioning(sym, 4)\n' +
      '                           :     +- *(1) Project [trade_id, sym, cast(d as date) AS d]\n' +
      '                           :        +- *(1) Scan ExistingRDD[trade_id,sym,d]\n' +
      '                           +- *(4) Sort [sym], false, 0\n' +
      '                              +- Exchange hashpartitioning(sym, 4)\n' +
      '                                 +- *(3) Scan ExistingRDD[sym,eff_from,price]',
    planNotes: [
      "The equality on sym drives a sort-merge join; the range condition filters candidate pairs.",
      "Spark 3.5+: rn = 1 lets Spark keep only the top row per trade before the shuffle...",
      "...and again after it, so the window sees at most one row per trade per task.",
      "The final pick of the price in effect."
    ],
    sql:
      'SELECT trade_id, sym, d, eff_from, price\n' +
      'FROM (\n' +
      '  SELECT t.trade_id, t.sym, t.d, p.eff_from, p.price,\n' +
      '         ROW_NUMBER() OVER (PARTITION BY t.trade_id\n' +
      '                            ORDER BY p.eff_from DESC) AS rn\n' +
      '  FROM trades t\n' +
      '  LEFT JOIN prices p\n' +
      '    ON t.sym = p.sym AND p.eff_from <= t.d)\n' +
      'WHERE rn = 1',
    costModel: [
      { factor: "Candidate pairs", detail: "Each event x earlier reference rows for its key." },
      { factor: "Window", detail: "One shuffle by event id + a sort." },
      { factor: "Without an equality key", detail: "Nested-loop join: events x references." }
    ],
    atScale: [
      { symptom: "Candidates explode for long histories", cause: "Every event matches all earlier versions", fix: "Add a validity end (eff_to) and join on d < eff_to." },
      { symptom: "BroadcastNestedLoopJoin in the plan", cause: "Only a range condition, no equality", fix: "Add the entity key or a coarse bucket (e.g. day)." },
      { symptom: "Events with no reference vanish", cause: "Inner join", fix: "Use a left join and report the nulls." }
    ],
    edgeCases: [
      "Ties on the effective date need a tie-breaker.",
      "A reference table with eff_from and eff_to lets you join with a BETWEEN and skip the window.",
      "Time zones must match on both sides."
    ],
    sayIt: "I join on the entity key plus eff_from <= event time, then keep row_number = 1 ordered by eff_from descending. The equality key keeps it a sort-merge join instead of a nested loop.",
    followUps: [
      { q: "What is WindowGroupLimit?", a: "A Spark 3.5 optimization: for rank-like functions filtered to the top k, it discards rows beyond k per group before and after the shuffle." },
      { q: "How would you do this at scale?", a: "Store validity ranges (eff_from, eff_to) so each event matches exactly one row; or bucket both sides by day and join within buckets." }
    ]
  };

  // =====================================================================
  // FAMILY 4 — Window Functions
  // =====================================================================

T["16 · Running Totals & Share of Total"] = {
    number: "16", family: "Window Functions",
    grain: "A window keeps every row and adds a value computed over its partition. With orderBy, the default frame is RANGE up to the current row, so tied rows share one total.",
    shuffles: 1, broadcasts: 0, verified: "Spark 4.0.1 · 2/2 checks pass",
    keyApi: "sum().over · rowsBetween · partitionBy",
    visualMechanics: "On 01-04, c1 has two orders. The ROWS frame steps one row at a time; the default RANGE frame gives both rows 250.",
    visual: {
      note: "orders: 6 rows → result: 6 rows (running highlighted)",
      flow: [
        { df: "orders", cols: ["customer_id", "order_date", "amount"], rows: [
          ["c1", "2024-01-03", "120"], ["c1", "2024-01-04", "80"], ["c1", "2024-01-04", "50"],
          ["c1", "2024-01-09", "200"], ["c2", "2024-01-04", "300"], ["c2", "2024-02-01", "450"]
        ] },
        { op: "window\nsum.over" },
        { df: "result", cols: ["customer_id", "order_date", "amount", "running", "default", "pct_total"], rows: [
          ["c1", "2024-01-03", "120", "120", "120", "10"],
          ["c1", "2024-01-04", "80", "200", "250", "6.7"],
          ["c1", "2024-01-04", "50", "250", "250", "4.2"],
          ["c1", "2024-01-09", "200", "450", "450", "16.7"],
          ["c2", "2024-01-04", "300", "300", "300", "25"],
          ["c2", "2024-02-01", "450", "750", "750", "37.5"]
        ], hi: { 3: "accent" } }
      ]
    },
    template:
      'by_date = Window.partitionBy("customer_id").orderBy("order_date")\n' +
      '\n' +
      'w_rows = by_date.rowsBetween(Window.unboundedPreceding,\n' +
      '                             Window.currentRow)\n' +
      'w_all = Window.partitionBy()          # whole table\n' +
      '\n' +
      'result = (orders\n' +
      '    .withColumn("running", F.sum("amount").over(w_rows))\n' +
      '    .withColumn("default", F.sum("amount").over(by_date))\n' +
      '    .withColumn("n_so_far", F.count("*").over(w_rows))\n' +
      '    .withColumn("pct_total", F.round(100 * F.col("amount")\n' +
      '                    / F.sum("amount").over(w_all), 1)))',
    dataTrace: [
      { line: "—",  df: "orders",  step: "input",         rows: 6, note: "6 orders, 1 tie on 01-04" },
      { line: "L1", df: "by_date", step: "window spec",   rows: 0, note: "partition by customer, order by date" },
      { line: "L3", df: "w_rows",  step: "ROWS frame",    rows: 0, note: "one row at a time" },
      { line: "L5", df: "w_all",   step: "empty partition", rows: 0, note: "every row in one partition" },
      { line: "L7", df: "result",  step: "4 window exprs", rows: 6, note: "rows kept, columns added" }
    ],
    returns: "6 rows · cols: customer_id, order_date, amount, running, default, n_so_far, pct_total",
    whyOptimal: "All windows sharing a partitionBy and orderBy are computed after one shuffle and one sort. Each running value is O(1) incremental work as the frame slides.",
    likelyFollowup: { q: "Why does my running total jump on duplicate dates?", a: "The default frame is RANGE BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW, so peers with equal order keys are summed together. Use rowsBetween, or add a unique tie-breaker to orderBy." },
    triggerSignals: ["\"cumulative\", \"running\", \"to date\"", "\"percent of total\" per row", "Count so far per key"],
    commonTraps: ["Window.partitionBy() with no columns (or orderBy alone) moves the whole dataset into one partition: Spark warns, and big data will OOM. Prefer agg plus crossJoin for grand totals."],
    physicalPlan:
      '*(3) Project [customer_id, order_date, amount, running, default, n_so_far, round(((amount * 100...\n' +
      '+- Window [sum(amount) windowspecdefinition(customer_id, order_date, specifiedwindowframe(RowFr...\n' +
      '   +- *(2) Sort [customer_id, order_date], false, 0\n' +
      '      +- Window [sum(amount) windowspecdefinition(specifiedwindowframe(RowFrame, unboundedprecedi...\n' +
      '         +- Exchange SinglePartition\n' +
      '            +- *(1) Project [customer_id, cast(order_date as date) AS order_date, amount]\n' +
      '               +- *(1) Scan ExistingRDD[customer_id,order_date,amount]',
    planNotes: [
      "Window.partitionBy() with no keys: every row is moved into ONE partition (Exchange SinglePartition). This is the trap, visible in the plan.",
      "The grand total for pct_total: a frame over the whole (single) partition.",
      "Then sort by customer and date for the per-customer windows.",
      "The running total: a ROWS frame from the start of the partition to the current row."
    ],
    sql:
      'SELECT customer_id, order_date, amount,\n' +
      '  SUM(amount) OVER (PARTITION BY customer_id ORDER BY order_date\n' +
      '    ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) AS running,\n' +
      '  SUM(amount) OVER (PARTITION BY customer_id\n' +
      '                    ORDER BY order_date)              AS `default`,\n' +
      '  COUNT(*) OVER (PARTITION BY customer_id ORDER BY order_date\n' +
      '    ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) AS n_so_far,\n' +
      '  ROUND(100 * amount / SUM(amount) OVER (), 1)        AS pct_total\n' +
      'FROM orders',
    costModel: [
      { factor: "Window", detail: "One shuffle by partition keys + one sort; frames are incremental." },
      { factor: "Several windows", detail: "Same partitionBy and orderBy share one shuffle and sort." },
      { factor: "Empty partitionBy", detail: "All data in one task: no parallelism." }
    ],
    atScale: [
      { symptom: "One task Window holds all rows and OOMs", cause: "Grand total computed without partitionBy", fix: "Compute grand totals with agg + crossJoin(broadcast)." },
      { symptom: "Skewed customer partition stalls the stage", cause: "One key with millions of rows", fix: "Pre-aggregate per day, or split the key." },
      { symptom: "Running totals differ between runs", cause: "Ties in the order key with a ROWS frame", fix: "Add a unique tie-breaker to orderBy." }
    ],
    edgeCases: [
      "With orderBy, the default frame is RANGE BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW: tied rows share a value.",
      "Without orderBy, the default frame is the whole partition.",
      "sum over an empty frame is null.",
      "Window functions cannot appear in WHERE: compute, then filter."
    ],
    sayIt: "A window keeps every row and computes over a frame of its partition. I always state the frame: rowsBetween for a true running total, because the default RANGE frame lumps ties together.",
    followUps: [
      { q: "ROWS vs RANGE?", a: "ROWS counts physical rows around the current one; RANGE includes every row whose order value is within the offset, so peers with equal values are included together." },
      { q: "How do you get percent of total without a single-partition window?", a: "Aggregate the total once (one row), broadcast-join it, then divide." }
    ]
  };

  T["17 · Lag / Lead Deltas"] = {
    number: "17", family: "Window Functions",
    grain: "lag looks back n rows in the same partition and lead looks forward. The first row of each partition has no previous row, so it gets null.",
    shuffles: 1, broadcasts: 0, verified: "Spark 4.0.1 · 2/2 checks pass",
    keyApi: "lag · lead · datediff",
    visualMechanics: "Each row reads its neighbour within the same customer. Nothing leaks across c1 and c2.",
    visual: {
      note: "orders: 6 rows (prev/next/delta highlighted)",
      flow: [
        { df: "orders", cols: ["customer_id", "order_date", "amount"], rows: [
          ["c2", "2024-01-04", "300"], ["c2", "2024-03-01", "450"], ["c1", "2024-01-03", "120"],
          ["c1", "2024-01-09", "80"], ["c1", "2024-02-02", "200"], ["c1", "2024-02-20", "150"]
        ] },
        { op: "lag · lead\nover(w)" },
        { df: "result", cols: ["customer_id", "order_date", "amount", "prev_amt", "next_amt", "delta"], rows: [
          ["c2", "2024-01-04", "300", "null", "450", "null"],
          ["c2", "2024-03-01", "450", "300", "null", "150"],
          ["c1", "2024-01-03", "120", "null", "80", "null"],
          ["c1", "2024-01-09", "80", "120", "200", "-40"],
          ["c1", "2024-02-02", "200", "80", "150", "120"],
          ["c1", "2024-02-20", "150", "200", "null", "-50"]
        ], hi: { 3: "accent", 4: "accent", 5: "accent" } }
      ]
    },
    template:
      'w = Window.partitionBy("customer_id").orderBy("order_date")\n' +
      '\n' +
      'prev = F.lag("amount").over(w)\n' +
      '\n' +
      'result = (orders\n' +
      '    .withColumn("prev_amt", prev)\n' +
      '    .withColumn("next_amt", F.lead("amount").over(w))\n' +
      '    .withColumn("delta", F.col("amount") - prev)\n' +
      '    .withColumn("pct", F.round(100 * (F.col("amount") - prev)\n' +
      '                                     / prev, 1))\n' +
      '    .withColumn("gap_days", F.datediff("order_date",\n' +
      '                  F.lag("order_date").over(w))))',
    dataTrace: [
      { line: "—",  df: "orders", step: "input",       rows: 6, note: "6 orders, 2 customers" },
      { line: "L1", df: "w",      step: "window spec",  rows: 0, note: "one shuffle + sort" },
      { line: "L5", df: "result", step: "lag / lead",   rows: 6, note: "first row per customer: null prev" }
    ],
    returns: "6 rows · cols: customer_id, order_date, amount, prev_amt, next_amt, delta, pct, gap_days",
    whyOptimal: "One shuffle by customer and one sort. Then lag and lead are offset reads in the sorted partition, which replaces a self-join on row number.",
    likelyFollowup: { q: "Month-over-month revenue growth?", a: "First aggregate to one row per month, then lag over Window.orderBy('month'). Lag on raw orders compares orders, not months." },
    triggerSignals: ["\"previous\", \"next\", \"compared to last\"", "\"days between consecutive orders\"", "MoM / YoY growth"],
    commonTraps: ["Divide by prev only when it is non-null and non-zero. Under ANSI, divide-by-zero raises, so use F.try_divide. lag(col, 1, default) fills the first row."],
    physicalPlan:
      '*(3) Project [customer_id, order_date, amount, prev_amt, next_amt, (amount - _we0) AS delta, ro...\n' +
      '+- Window [lag(amount, -1, null) windowspecdefinition(customer_id, order_date, specifiedwindowf...\n' +
      '   +- *(2) Sort [customer_id, order_date], false, 0\n' +
      '      +- Exchange hashpartitioning(customer_id, 4)\n' +
      '         +- *(1) Project [customer_id, cast(order_date as date) AS order_date, amount]\n' +
      '            +- *(1) Scan ExistingRDD[customer_id,order_date,amount]',
    planNotes: [
      "Shuffle by customer: all of a customer's orders in one task.",
      "Sorted by date inside each customer.",
      "lag(1) is a ROWS frame of exactly one row: offset -1."
    ],
    sql:
      'SELECT customer_id, order_date, amount,\n' +
      '       LAG(amount) OVER w                    AS prev_amt,\n' +
      '       LEAD(amount) OVER w                   AS next_amt,\n' +
      '       amount - LAG(amount) OVER w           AS delta,\n' +
      '       ROUND(100 * (amount - LAG(amount) OVER w)\n' +
      '              / LAG(amount) OVER w, 1)        AS pct,\n' +
      '       DATEDIFF(order_date, LAG(order_date) OVER w) AS gap_days\n' +
      'FROM orders\n' +
      'WINDOW w AS (PARTITION BY customer_id ORDER BY order_date)',
    costModel: [
      { factor: "lag / lead", detail: "O(1) per row after one shuffle and sort." },
      { factor: "Several offsets", detail: "All computed in the same Window operator." },
      { factor: "Self-join alternative", detail: "An extra shuffle and a join on row_number." }
    ],
    atScale: [
      { symptom: "Deltas compare unrelated rows", cause: "Missing partitionBy, so customers mix", fix: "Always partition by the entity." },
      { symptom: "Growth looks wrong after a gap", cause: "Lag over raw rows, not over months", fix: "Aggregate to one row per period first; join a calendar to fill gaps." },
      { symptom: "Divide-by-zero errors", cause: "ANSI mode on Spark 4", fix: "F.try_divide, or guard prev != 0." }
    ],
    edgeCases: [
      "The first row of each partition has no previous row: null, or lag(col, 1, default).",
      "lag ignores nothing: a null previous value is returned as null.",
      "Order by a unique key, or ties make 'previous' ambiguous."
    ],
    sayIt: "I partition by the entity, order by time, and read neighbours with lag and lead. That's an offset read after one shuffle, instead of a self-join.",
    followUps: [
      { q: "Month-over-month growth with missing months?", a: "Build a month calendar per entity, left-join the totals, coalesce to 0, then lag: otherwise lag compares non-adjacent months." },
      { q: "Can lag skip nulls?", a: "Not directly; use last(col, ignorenulls=True) over a frame ending one row before the current one." }
    ]
  };

  T["18 · Ranking & Top-N per Group"] = {
    number: "18", family: "Window Functions",
    grain: "row_number is always 1,2,3. rank leaves gaps after ties (1,1,3). dense_rank does not (1,1,2). Choose by how the question treats ties, then filter.",
    shuffles: 1, broadcasts: 0, verified: "Spark 4.0.1 · 2/2 checks pass",
    keyApi: "row_number · rank · dense_rank",
    visualMechanics: "Ravi and Kai tie at 128k. row_number splits them arbitrarily, rank skips 3, dense_rank does not.",
    visual: {
      note: "employees: 7 rows, 1 tie → top 2 per dept",
      flow: [
        { df: "employees", cols: ["name", "dept", "salary"], rows: [
          ["Asha", "Eng", "165000"], ["Ravi", "Eng", "128000"], ["Kai", "Eng", "128000"],
          ["Tom", "Eng", "95000"], ["Mei", "DS", "142000"], ["Lena", "DS", "121000"], ["Zoe", "DS", "90000"]
        ] },
        { op: "partitionBy dept\norderBy salary desc" },
        { df: "ranked", cols: ["name", "dept", "salary", "row_number", "rank", "dense_rank"], rows: [
          ["Asha", "Eng", "165000", "1", "1", "1"],
          ["Ravi", "Eng", "128000", "2", "2", "2"],
          ["Kai", "Eng", "128000", "3", "2", "2"],
          ["Tom", "Eng", "95000", "4", "4", "3"],
          ["Mei", "DS", "142000", "1", "1", "1"],
          ["Lena", "DS", "121000", "2", "2", "2"],
          ["Zoe", "DS", "90000", "3", "3", "3"]
        ], hi: { 3: "accent", 4: "accent", 5: "accent" }, drop: [3, 6] }
      ]
    },
    template:
      'w = Window.partitionBy("dept").orderBy(F.desc("salary"))\n' +
      '\n' +
      'ranked = (employees\n' +
      '    .withColumn("row_number", F.row_number().over(w))\n' +
      '    .withColumn("rank", F.rank().over(w))\n' +
      '    .withColumn("dense_rank", F.dense_rank().over(w)))\n' +
      '\n' +
      'top2 = ranked.filter("dense_rank <= 2")\n' +
      'second_highest = ranked.filter("dense_rank = 2")\n' +
      '\n' +
      'result = ranked',
    dataTrace: [
      { line: "L1", df: "w",              step: "window spec", rows: 0, note: "shuffle by dept, sort by salary" },
      { line: "L3", df: "ranked",         step: "3 rankers",   rows: 7, note: "same sort, 3 columns" },
      { line: "L8", df: "top2",           step: "filter",      rows: 5, note: "ties included" },
      { line: "L9", df: "second_highest", step: "filter",      rows: 3, note: "Ravi and Kai both, plus Lena" }
    ],
    returns: "7 rows · cols: name, dept, salary, row_number, rank, dense_rank",
    whyOptimal: "One window = one shuffle by dept and a sort inside each partition. Spark's WindowGroupLimit (3.5+) can even drop rows past the limit before the full sort.",
    likelyFollowup: { q: "Second-highest salary in the whole company?", a: "dense_rank over Window.orderBy(desc) works but uses a single partition. Cheaper: distinct salaries, orderBy desc, limit 2, then take the last one." },
    triggerSignals: ["\"top N per\", \"highest in each\"", "\"Nth highest\"", "Rank with or without ties"],
    commonTraps: ["row_number with tied order keys is non-deterministic: reruns can pick a different row. A globally ranked report (orderBy without partitionBy) runs in one task."],
    physicalPlan:
      '*(2) Window [row_number() windowspecdefinition(dept, salary DESC NULLS LAST, specifiedwindowframe(Ro...\n' +
      '+- *(2) Sort [dept, salary DESC NULLS LAST], false, 0\n' +
      '   +- Exchange hashpartitioning(dept, 4)\n' +
      '      +- *(1) Scan ExistingRDD[name,dept,salary]',
    planNotes: [
      "One shuffle by department.",
      "Sort inside each department, highest first.",
      "All three rankers are computed by one Window operator over the same sort."
    ],
    sql:
      'SELECT name, dept, salary,\n' +
      '       ROW_NUMBER() OVER w AS row_number,\n' +
      '       RANK()       OVER w AS rank,\n' +
      '       DENSE_RANK() OVER w AS dense_rank\n' +
      'FROM employees\n' +
      'WINDOW w AS (PARTITION BY dept ORDER BY salary DESC);\n' +
      '-- top 2 per dept: wrap it and keep dense_rank <= 2',
    costModel: [
      { factor: "Ranking", detail: "One shuffle + sort for all rankers sharing the spec." },
      { factor: "Top-N filter", detail: "Spark 3.5+ WindowGroupLimit prunes rows beyond N early." },
      { factor: "Global ranking", detail: "No partitionBy: one task." }
    ],
    atScale: [
      { symptom: "Global top-N on billions of rows", cause: "Window.orderBy without partitionBy", fix: "orderBy(desc).limit(N): Spark does a TakeOrderedAndProject (top-N per partition, then merge)." },
      { symptom: "Top-N differs between runs", cause: "row_number with ties", fix: "Add a unique tie-breaker column." },
      { symptom: "A huge department stalls the job", cause: "One partition key holds most rows", fix: "Pre-filter (e.g. salary above a threshold), or salt." }
    ],
    edgeCases: [
      "row_number: 1,2,3,4 (ties broken arbitrarily).",
      "rank: 1,1,3 (gaps after ties).",
      "dense_rank: 1,1,2 (no gaps).",
      "Nulls sort last in descending order by default."
    ],
    sayIt: "Top N per group is a window ranked within the group, then a filter. I pick dense_rank when ties should share a place, and row_number with a tie-breaker when I need exactly N rows.",
    followUps: [
      { q: "How does Spark run orderBy().limit(10)?", a: "As TakeOrderedAndProject: each partition keeps its own top 10, then the driver merges them. No full sort." },
      { q: "Second-highest salary per department?", a: "dense_rank over (partition by dept order by salary desc) = 2." }
    ]
  };

  T["19 · Dedup: Keep the Latest"] = {
    number: "19", family: "Window Functions",
    grain: "Number each key's rows newest-first with a full tie-breaker, then keep row 1. dropDuplicates keeps an arbitrary row, so it cannot choose the latest.",
    shuffles: 1, broadcasts: 0, verified: "Spark 4.0.1 · 2/2 checks pass",
    keyApi: "row_number · partitionBy · filter",
    visualMechanics: "c1 has two rows at the same instant. txn_id 7 wins for latest, but txn_id 4 has the email, so it wins most-complete.",
    visual: {
      note: "records: 6 rows, 3 customers → 1 latest per key",
      flow: [
        { df: "records", cols: ["customer_id", "updated_at", "txn_id", "city", "email"], rows: [
          ["c1", "01-01 09:00", "1", "Pune", "null"],
          ["c1", "03-01 10:00", "4", "Goa", "x@y.io"],
          ["c1", "03-01 10:00", "7", "Goa", "null"],
          ["c2", "02-10 08:00", "2", "Delhi", "b@b.io"],
          ["c3", "01-05 12:00", "3", "null", "null"],
          ["c3", "01-05 12:00", "5", "Pune", "c@c.io"]
        ], drop: [0, 1, 4] },
        { op: "row_number\nover(w)" },
        { df: "numbered", cols: ["customer_id", "updated_at", "txn_id", "rn"], rows: [
          ["c1", "01-01 09:00", "1", "3"],
          ["c1", "03-01 10:00", "4", "2"],
          ["c1", "03-01 10:00", "7", "1"],
          ["c2", "02-10 08:00", "2", "1"],
          ["c3", "01-05 12:00", "3", "2"],
          ["c3", "01-05 12:00", "5", "1"]
        ], hi: { 3: "accent" }, drop: [0, 1, 4] },
        { op: "filter\nrn = 1" },
        { df: "latest", cols: ["customer_id", "txn_id", "city", "email"], rows: [
          ["c3", "5", "Pune", "c@c.io"], ["c2", "2", "Delhi", "b@b.io"], ["c1", "7", "Goa", "null"]
        ] }
      ]
    },
    template:
      'w = (Window.partitionBy("customer_id")\n' +
      '           .orderBy(F.desc("updated_at"), F.desc("txn_id")))\n' +
      '\n' +
      'latest = (records\n' +
      '    .withColumn("rn", F.row_number().over(w))\n' +
      '    .filter("rn = 1")\n' +
      '    .drop("rn"))\n' +
      '\n' +
      'nulls = sum(F.col(c).isNull().cast("int") for c in ["city", "email"])\n' +
      '\n' +
      'w_full = (Window.partitionBy("customer_id")\n' +
      '                .orderBy(nulls, F.desc("updated_at")))\n' +
      'most_complete = (records.withColumn("rn", F.row_number().over(w_full))\n' +
      '                        .filter("rn = 1").drop("rn"))\n' +
      '\n' +
      'result = latest',
    dataTrace: [
      { line: "—",   df: "records",       step: "input",       rows: 6, note: "6 rows, 3 keys" },
      { line: "L1",  df: "w",             step: "window spec",  rows: 0, note: "newest first, txn_id breaks ties" },
      { line: "L4",  df: "latest",        step: "rn = 1",       rows: 3, note: "1 row per customer" },
      { line: "L12", df: "most_complete", step: "rn = 1",       rows: 3, note: "fewest nulls first" }
    ],
    returns: "latest: 3 rows · cols: customer_id, updated_at, txn_id, city, email",
    whyOptimal: "One shuffle by key and a sort within each key. The filter runs per partition. It is deterministic because the ordering is total: the tie-breaker makes every row unique.",
    likelyFollowup: { q: "A shorter way without a window?", a: "groupBy('customer_id').agg(F.max_by(F.struct('*'), F.struct('updated_at','txn_id'))) then select the struct fields. It is one aggregation, often cheaper than a sort." },
    triggerSignals: ["\"remove duplicates keeping latest\"", "CDC / snapshot cleanup", "\"most recent record per key\""],
    commonTraps: ["dropDuplicates([\"customer_id\"]) keeps whichever row arrives first, and that changes between runs. Ordering by timestamp alone, without a tie-breaker, has the same problem."],
    physicalPlan:
      '*(3) Project [customer_id, updated_at, txn_id, city, email]\n' +
      '+- *(3) Filter (rn = 1)\n' +
      '   +- Window [row_number() windowspecdefinition(customer_id, updated_at DESC NULLS LAST, txn_id ...\n' +
      '      +- WindowGroupLimit [customer_id], [updated_at DESC NULLS LAST, txn_id DESC NULLS LAST], ro...\n' +
      '         +- *(2) Sort [customer_id, updated_at DESC NULLS LAST, txn_id DESC NULLS LAST], false, 0\n' +
      '            +- Exchange hashpartitioning(customer_id, 4)\n' +
      '               +- WindowGroupLimit [customer_id], [updated_at DESC NULLS LAST, txn_id DESC NULLS LAST]...\n' +
      '                  +- *(1) Sort [customer_id, updated_at DESC NULLS LAST, txn_id DESC NULLS LAST], false, 0\n' +
      '                     +- *(1) Project [customer_id, cast(updated_at as timestamp) AS updated_at, txn_id...\n' +
      '                        +- *(1) Scan ExistingRDD[customer_id,updated_at,txn_id,city,email]',
    planNotes: [
      "Before the shuffle each task keeps only its newest row per customer (Spark 3.5+).",
      "So far fewer rows are shuffled.",
      "The final pick after the window: Filter (rn = 1)."
    ],
    sql:
      'SELECT customer_id, updated_at, txn_id, city, email\n' +
      'FROM (\n' +
      '  SELECT *, ROW_NUMBER() OVER (\n' +
      '             PARTITION BY customer_id\n' +
      '             ORDER BY updated_at DESC, txn_id DESC) AS rn\n' +
      '  FROM records)\n' +
      'WHERE rn = 1',
    costModel: [
      { factor: "Window dedup", detail: "One shuffle + sort, reduced by WindowGroupLimit." },
      { factor: "max_by over a struct", detail: "One aggregation, no sort: often cheaper." },
      { factor: "dropDuplicates", detail: "One aggregation with first(): the kept row is arbitrary." }
    ],
    atScale: [
      { symptom: "Different winners on rerun", cause: "Timestamp ties and no tie-breaker", fix: "Order by a total key: (updated_at, txn_id)." },
      { symptom: "Dedup on a stream grows state forever", cause: "dropDuplicates without a watermark", fix: "withWatermark + dropDuplicatesWithinWatermark." },
      { symptom: "Slow dedup on wide rows", cause: "Sorting entire wide rows", fix: "Pick (key, max_by(id, ts)), then join back the id." }
    ],
    edgeCases: [
      "dropDuplicates(subset) keeps an arbitrary row: compiles to first().",
      "desc() puts nulls last: rows with a null timestamp sort to the bottom.",
      "A completeness score (count of non-nulls) is just another sort key.",
      "On a stream, dedup needs a watermark or state grows forever."
    ],
    sayIt: "I rank each key's rows newest-first with a full tie-breaker and keep row 1. dropDuplicates is fine only when any copy is acceptable, because it keeps whichever row comes first.",
    followUps: [
      { q: "Window vs max_by for dedup?", a: "max_by(struct('*'), struct('ts','id')) is a single aggregation with no sort: usually cheaper. The window is more flexible (keep top k, see ranks)." },
      { q: "How do you dedupe a stream?", a: "withWatermark on event time, then dropDuplicatesWithinWatermark(['id']): state is evicted once the watermark passes." }
    ]
  };

  T["20 · Rolling Time Windows"] = {
    number: "20", family: "Window Functions",
    grain: "rowsBetween counts rows, rangeBetween counts values of the order key. For \"last 7 days\" order by a day number and use rangeBetween(-6, 0), so missing days do not stretch the window.",
    shuffles: 1, broadcasts: 0, verified: "Spark 4.0.1 · 2/2 checks pass",
    keyApi: "rangeBetween · rowsBetween · unix_date",
    visualMechanics: "On 01-15 the 7-day window holds 01-09 and 01-15 (110). A 7-row window reaches back to 01-01 (210).",
    visual: {
      note: "daily: 6 days with gaps → sum_7d highlighted",
      flow: [
        { df: "daily", cols: ["store", "d", "amt"], rows: [
          ["s1", "2024-01-01", "10"], ["s1", "2024-01-02", "20"], ["s1", "2024-01-04", "30"],
          ["s1", "2024-01-08", "40"], ["s1", "2024-01-09", "50"], ["s1", "2024-01-15", "60"]
        ] },
        { op: "unix_date\nrangeBetween(-6,0)" },
        { df: "result", cols: ["d", "amt", "sum_7d", "avg_7d", "rows_7"], rows: [
          ["2024-01-01", "10", "10", "1.43", "10"],
          ["2024-01-02", "20", "30", "4.29", "30"],
          ["2024-01-04", "30", "60", "8.57", "60"],
          ["2024-01-08", "40", "90", "12.86", "100"],
          ["2024-01-09", "50", "120", "17.14", "150"],
          ["2024-01-15", "60", "110", "15.71", "210"]
        ], hi: { 2: "accent" } }
      ]
    },
    template:
      'days = daily.withColumn("day", F.unix_date("d"))      # int day no.\n' +
      '\n' +
      'w7 = (Window.partitionBy("store").orderBy("day")\n' +
      '            .rangeBetween(-6, 0))                      # 7 calendar days\n' +
      'r7 = (Window.partitionBy("store").orderBy("day")\n' +
      '            .rowsBetween(-6, 0))                       # 7 rows (wrong)\n' +
      '\n' +
      'result = (days\n' +
      '    .withColumn("sum_7d", F.sum("amt").over(w7))\n' +
      '    .withColumn("avg_7d", F.round(F.sum("amt").over(w7) / 7, 2))\n' +
      '    .withColumn("rows_7", F.sum("amt").over(r7))\n' +
      '    .drop("day"))',
    dataTrace: [
      { line: "L1", df: "days",   step: "unix_date",   rows: 6, note: "date to an integer for range math" },
      { line: "L3", df: "w7",     step: "RANGE frame",  rows: 0, note: "day-6 .. day" },
      { line: "L5", df: "r7",     step: "ROWS frame",   rows: 0, note: "previous 6 rows, any age" },
      { line: "L8", df: "result", step: "window sums",  rows: 6, note: "gap days change the answer" }
    ],
    returns: "6 rows · cols: store, d, amt, sum_7d, avg_7d, rows_7",
    whyOptimal: "One shuffle and sort per store. Spark slides the frame through the sorted rows, so each output row needs only the rows inside the frame, not a self-join.",
    likelyFollowup: { q: "Rolling 30-day distinct active users?", a: "countDistinct is not allowed over a window. Use F.size(F.collect_set('user').over(w30)), or approx_count_distinct over the window, or a daily-grain self-join for exact results at scale." },
    triggerSignals: ["\"7-day rolling\", \"trailing 30 days\"", "Moving average or sum", "Missing days in the series"],
    commonTraps: ["rowsBetween(-6, 0) means 7 rows, not 7 days, which is wrong whenever days are missing. Aggregate to one row per day first, otherwise rangeBetween counts several rows per day."],
    physicalPlan:
      '*(3) Project [store, d, amt, sum_7d, round((cast(_we0 as double) / 7.0), 2) AS avg_7d, rows_7]\n' +
      '+- Window [sum(amt) windowspecdefinition(store, day, specifiedwindowframe(RangeFrame, -6, curre...\n' +
      '   +- *(2) Sort [store, day], false, 0\n' +
      '      +- Exchange hashpartitioning(store, 4)\n' +
      '         +- *(1) Project [store, d, amt, unix_date(d) AS day]\n' +
      '            +- *(1) Project [store, cast(d as date) AS d, amt]\n' +
      '               +- *(1) Scan ExistingRDD[store,d,amt]',
    planNotes: [
      "The date becomes an integer day number, so the frame can do arithmetic on it.",
      "RangeFrame -6..0: rows whose day is within 6 of the current day.",
      "Partitioned by store, sorted by day: one shuffle for both frames."
    ],
    sql:
      'SELECT store, d, amt,\n' +
      '       SUM(amt) OVER w7                     AS sum_7d,\n' +
      '       ROUND(SUM(amt) OVER w7 / 7, 2)       AS avg_7d,\n' +
      '       SUM(amt) OVER (PARTITION BY store ORDER BY unix_date(d)\n' +
      '                      ROWS BETWEEN 6 PRECEDING AND CURRENT ROW) AS rows_7\n' +
      'FROM daily\n' +
      'WINDOW w7 AS (PARTITION BY store ORDER BY unix_date(d)\n' +
      '             RANGE BETWEEN 6 PRECEDING AND CURRENT ROW)',
    costModel: [
      { factor: "Sliding frame", detail: "Spark maintains the frame incrementally as it moves." },
      { factor: "Two frames, same spec", detail: "Computed by one Window operator." },
      { factor: "Distinct counts in a window", detail: "Not supported natively: collect_set or a self-join." }
    ],
    atScale: [
      { symptom: "Wrong 7-day numbers", cause: "Several rows per day, or missing days, with ROWS", fix: "Aggregate to one row per day; use RANGE on a day number." },
      { symptom: "Rolling distinct users is slow", cause: "collect_set over long frames", fix: "Daily distinct sets + approx sketches, or a bounded self-join." },
      { symptom: "Huge partitions", cause: "Years of data per key", fix: "Limit history to what the frame needs." }
    ],
    edgeCases: [
      "RANGE needs exactly one numeric (or date) order key.",
      "rangeBetween(-6, 0) is 7 days including today.",
      "For a calendar average, divide by 7, not by the row count.",
      "Time-based frames on timestamps: order by cast(ts as long) and use seconds."
    ],
    sayIt: "For trailing-N-day metrics I order by a day number and use rangeBetween, so missing days don't stretch the window. A rowsBetween frame counts rows, not days.",
    followUps: [
      { q: "Why not rowsBetween(-6, 0)?", a: "It takes the previous 6 rows whatever their dates, so a gap in the data makes it reach back further than 7 days." },
      { q: "How do you compute a rolling distinct count?", a: "countDistinct isn't allowed over windows; use size(collect_set(...)) over the frame, or approx_count_distinct, or a day-grain self-join." }
    ]
  };

  // =====================================================================
  // FAMILY 5 — Time-Series & Behaviour
  // =====================================================================

T["21 · Gaps & Islands"] = {
    number: "21", family: "Time-Series & Behaviour",
    grain: "Inside a run of consecutive days, date minus row_number stays constant. That constant labels the streak, so a groupBy on it measures every streak at once.",
    shuffles: 2, broadcasts: 0, verified: "Spark 4.0.1 · 2/2 checks pass",
    keyApi: "row_number · date_sub · groupBy",
    visualMechanics: "u1: date minus rn is 12-31 for Jan 1 to 3, then 01-01 for Jan 5 and 6. Two islands.",
    visual: {
      note: "logins: 11 rows → 4 streaks",
      flow: [
        { df: "grp (d - rn)", cols: ["user", "d", "grp"], rows: [
          ["u1", "2024-01-01", "2023-12-31"], ["u1", "2024-01-02", "2023-12-31"],
          ["u1", "2024-01-03", "2023-12-31"], ["u1", "2024-01-05", "2024-01-01"],
          ["u1", "2024-01-06", "2024-01-01"], ["u2", "2024-01-01", "2023-12-31"]
        ], hi: { 2: "accent" } },
        { op: "groupBy\nuser, grp" },
        { df: "streaks", cols: ["user", "grp", "start", "end", "len"], rows: [
          ["u1", "2023-12-31", "2024-01-01", "2024-01-03", "3"],
          ["u1", "2024-01-01", "2024-01-05", "2024-01-06", "2"],
          ["u2", "2023-12-31", "2024-01-01", "2024-01-01", "1"],
          ["u2", "2024-01-01", "2024-01-03", "2024-01-06", "4"]
        ] }
      ]
    },
    template:
      'days = logins.select("user", "d").distinct()      # 1 row per day\n' +
      '\n' +
      'w = Window.partitionBy("user").orderBy("d")\n' +
      'grp = days.withColumn("grp",\n' +
      '            F.date_sub("d", F.row_number().over(w)))\n' +
      '\n' +
      'streaks = (grp.groupBy("user", "grp")\n' +
      '              .agg(F.min("d").alias("start"),\n' +
      '                   F.max("d").alias("end"),\n' +
      '                   F.count("*").alias("len")))\n' +
      '\n' +
      'result = (streaks.groupBy("user")\n' +
      '                 .agg(F.max("len").alias("longest")))\n' +
      '\n' +
      'three_plus = streaks.filter("len >= 3").select("user").distinct()',
    dataTrace: [
      { line: "—",   df: "logins",  step: "input",      rows: 11, note: "11 rows, 2 users, one dup day" },
      { line: "L1",  df: "days",    step: "distinct",   rows: 10, note: "duplicate login on 01-02 removed" },
      { line: "L4",  df: "grp",     step: "row_number", rows: 10, note: "date - rn = island key" },
      { line: "L7",  df: "streaks", step: "groupBy",    rows: 4,  note: "one row per streak" },
      { line: "L12", df: "result",  step: "max(len)",   rows: 2,  note: "longest streak per user" }
    ],
    returns: "2 rows · cols: user, longest",
    whyOptimal: "One window plus two groupBys, with no self-join and no loop. It finds every streak of any length in a single pass, which an N-way lag comparison cannot do.",
    likelyFollowup: { q: "Islands of a status, not dates (e.g. consecutive 'fail')?", a: "Use row_number over all rows minus row_number over (user, status). The difference is constant inside each run of the same status." },
    triggerSignals: ["\"consecutive days\", \"streak\"", "\"at least N days in a row\"", "Runs of the same value"],
    commonTraps: ["Forgetting distinct() on repeated dates splits a streak.", "Using rank instead of row_number gives the same wrong result: ties break the arithmetic."],
    physicalPlan:
      '*(4) HashAggregate(keys=[user], functions=[max(len)])\n' +
      '+- *(4) HashAggregate(keys=[user], functions=[partial_max(len)])\n' +
      '   +- *(4) HashAggregate(keys=[user, grp], functions=[count(1)])\n' +
      '      +- *(4) HashAggregate(keys=[user, grp], functions=[partial_count(1)])\n' +
      '         +- *(4) Project [user, date_sub(d, _we0) AS grp]\n' +
      '            +- Window [row_number() windowspecdefinition(user, d, ...)]\n' +
      '               +- *(3) Sort [user, d], false, 0\n' +
      '                  +- Exchange hashpartitioning(user, 4)\n' +
      '                     +- *(2) HashAggregate(keys=[user, d], functions=[])\n' +
      '                        +- Exchange hashpartitioning(user, d, 4)\n' +
      '                           +- *(1) HashAggregate(keys=[user, d], functions=[])\n' +
      '                              +- *(1) Project [user, cast(d as date) AS d]\n' +
      '                                 +- *(1) Scan ExistingRDD[user,d]',
    planNotes: [
      "distinct() is an aggregation with no functions: it removes duplicate days first.",
      "The window numbers each user's days in order.",
      "The island key is date minus row number, computed in the Project above the window.",
      "No Exchange above the window: data is already partitioned by user, which satisfies grouping by (user, grp)."
    ],
    sql:
      'WITH days AS (SELECT DISTINCT `user`, d FROM logins),\n' +
      'grp AS (\n' +
      '  SELECT `user`, d,\n' +
      '         date_sub(d, ROW_NUMBER() OVER (PARTITION BY `user`\n' +
      '                                        ORDER BY d)) AS grp\n' +
      '  FROM days),\n' +
      'streaks AS (\n' +
      '  SELECT `user`, grp, COUNT(*) AS len\n' +
      '  FROM grp GROUP BY `user`, grp)\n' +
      'SELECT `user`, MAX(len) AS longest\n' +
      'FROM streaks GROUP BY `user`',
    costModel: [
      { factor: "Islands", detail: "One window plus aggregations that reuse its partitioning." },
      { factor: "Distinct days", detail: "One extra aggregation and shuffle to dedupe days." },
      { factor: "Versus N lags", detail: "Finds streaks of any length in one pass." }
    ],
    atScale: [
      { symptom: "Streaks split for no reason", cause: "Duplicate dates or timestamps instead of dates", fix: "Truncate to a date and distinct first." },
      { symptom: "Time zone shifts streaks", cause: "Dates derived from timestamps in the wrong zone", fix: "Fix the session time zone before to_date." },
      { symptom: "Very long histories per user", cause: "One huge window partition", fix: "Limit to the period of interest." }
    ],
    edgeCases: [
      "rank instead of row_number breaks the arithmetic on ties.",
      "Weekly streaks: use week numbers, not dates, with the same trick.",
      "Islands of a status: row_number over all rows minus row_number over (entity, status)."
    ],
    sayIt: "date minus row_number is constant inside a streak, so one window plus a groupBy finds every streak of any length, with no self-join or loop.",
    followUps: [
      { q: "Why doesn't the groupBy after the window shuffle again?", a: "The window already hash-partitioned by user; grouping by (user, grp) only needs rows with equal (user, grp) together, which hash(user) already guarantees." },
      { q: "How would you find streaks of at least 3?", a: "Filter len >= 3 on the island table, then select distinct users." }
    ]
  };

T["22 · N Consecutive Increases"] = {
    number: "22", family: "Time-Series & Behaviour",
    grain: "To check that the last k values rose each time, compare k-1 lagged pairs in one row. Aggregate to the right grain first (orders, or months).",
    shuffles: 1, broadcasts: 0, verified: "Spark 4.0.1 · 1/1 checks pass",
    keyApi: "lag · Window · date_trunc",
    visualMechanics: "c1 rises 100, 120, 150. c3 rises 15 to 40, but 20 to 15 broke the run.",
    visual: {
      note: "orders: 11 rows, 3 customers → 1 qualifies",
      flow: [
        { df: "orders", cols: ["customer_id", "order_date", "amount"], rows: [
          ["c1", "2024-01-03", "100"], ["c1", "2024-01-10", "120"],
          ["c1", "2024-01-22", "150"], ["c3", "2024-02-11", "15"],
          ["c3", "2024-02-20", "40"], ["c2", "2024-01-08", "180"]
        ] },
        { op: "lag 1, lag 2\ncompare" },
        { df: "flagged", cols: ["customer_id", "order_date", "amount", "rising3"], rows: [
          ["c1", "2024-01-03", "100", "null"], ["c1", "2024-01-10", "120", "null"],
          ["c1", "2024-01-22", "150", "true"], ["c3", "2024-02-11", "15", "false"],
          ["c3", "2024-02-20", "40", "false"], ["c2", "2024-01-08", "180", "false"]
        ], hi: { 3: "accent" }, drop: [3, 4, 5] },
        { op: "filter\ndistinct" },
        { df: "result", cols: ["customer_id"], rows: [["c1"]] }
      ]
    },
    template:
      'w = Window.partitionBy("customer_id").orderBy("order_date")\n' +
      'a1 = F.lag("amount", 1).over(w)\n' +
      'a2 = F.lag("amount", 2).over(w)\n' +
      '\n' +
      'flagged = orders.withColumn("rising3",\n' +
      '    (F.col("amount") > a1) & (a1 > a2))\n' +
      '\n' +
      'result = (flagged.filter("rising3")\n' +
      '                 .select("customer_id").distinct())\n' +
      '\n' +
      'monthly = (orders\n' +
      '    .groupBy("customer_id",\n' +
      '             F.date_trunc("month", "order_date").alias("m"))\n' +
      '    .agg(F.sum("amount").alias("amt")))      # then same lag test',
    dataTrace: [
      { line: "—",   df: "orders",  step: "input",             rows: 11, note: "11 rows, 3 customers" },
      { line: "L2",  df: "a1/a2",   step: "lag 1 and 2",       rows: 11, note: "two previous amounts per row" },
      { line: "L5",  df: "flagged", step: "compare",           rows: 11, note: "x > x-1 > x-2" },
      { line: "L8",  df: "result",  step: "filter + distinct", rows: 1,  note: "customers with a rising triple" },
      { line: "L11", df: "monthly", step: "rollup",            rows: 5,  note: "for the month version" }
    ],
    returns: "1 row · cols: customer_id",
    whyOptimal: "A single window sort gives O(1) lookbacks. For a long run (N = 10) switch to gaps and islands on an increase flag instead of N lags.",
    likelyFollowup: { q: "\"Increased for N months\" with N as a parameter?", a: "Flag up = amount > lag(amount), then apply gaps and islands on runs of up = 1 and keep islands with len >= N-1." },
    triggerSignals: ["\"increased for 3 consecutive\"", "\"N months in a row of growth\"", "Trend detection per entity"],
    commonTraps: ["Comparing months with lag on raw orders compares orders, not months.", "A month with no orders breaks consecutiveness: check adjacency with months_between."],
    physicalPlan:
      '*(3) HashAggregate(keys=[customer_id], functions=[])\n' +
      '+- *(3) HashAggregate(keys=[customer_id], functions=[])\n' +
      '   +- *(3) Project [customer_id]\n' +
      '      +- *(3) Filter ((((isnotnull(amount) AND isnotnull(_we0)) AND isnotnull(_we1)) AND (amount > _we0)) AND (_we0 > _we1))\n' +
      '         +- Window [lag(amount, -1, null) ..., lag(amount, -2, null) windowspecdefinition(customer_id, order_date, ...)]\n' +
      '            +- *(2) Sort [customer_id, order_date], false, 0\n' +
      '               +- Exchange hashpartitioning(customer_id, 4)\n' +
      '                  +- *(1) Project [customer_id, cast(order_date as date) AS order_date, amount]\n' +
      '                     +- *(1) Scan ExistingRDD[customer_id,order_date,amount]',
    planNotes: [
      "One shuffle by customer...",
      "...then both lags come from the same Window operator.",
      "Catalyst adds isnotnull guards: rows without two predecessors drop out.",
      "distinct() is an aggregate with no functions, and reuses the existing partitioning."
    ],
    sql:
      'SELECT DISTINCT customer_id\n' +
      'FROM (\n' +
      '  SELECT customer_id, amount,\n' +
      '         LAG(amount, 1) OVER w AS a1,\n' +
      '         LAG(amount, 2) OVER w AS a2\n' +
      '  FROM orders\n' +
      '  WINDOW w AS (PARTITION BY customer_id ORDER BY order_date))\n' +
      'WHERE amount > a1 AND a1 > a2',
    costModel: [
      { factor: "k lags", detail: "One window pass; cost independent of k for small k." },
      { factor: "Monthly variant", detail: "An extra aggregation (and shuffle) to the month grain first." },
      { factor: "Long runs", detail: "Gaps-and-islands on an 'up' flag scales to any N." }
    ],
    atScale: [
      { symptom: "Month-level answer is wrong", cause: "Comparing orders instead of months", fix: "Roll up to (entity, month) first." },
      { symptom: "Months with no orders slip through", cause: "Consecutive rows are not consecutive months", fix: "Check months_between(month, lag(month)) == 1." },
      { symptom: "N is a parameter", cause: "Building N lags dynamically", fix: "Flag up = x > lag(x); islands of up; keep len >= N-1." }
    ],
    edgeCases: [
      "Strict vs non-strict increase: > or >=.",
      "A null in the middle breaks the chain: the comparison is null.",
      "Ties in the order key make the sequence ambiguous."
    ],
    sayIt: "I compare the current value with lag 1 and lag 2 in one window. For a variable N I switch to gaps-and-islands on an 'increased' flag.",
    followUps: [
      { q: "Why are the first two rows never flagged?", a: "lag returns null there, and any comparison with null is null, which the filter treats as false." },
      { q: "How do you require calendar-consecutive months?", a: "Add months_between(month, lag(month)) = 1 for each step." }
    ]
  };

T["23 · Sessionization"] = {
    number: "23", family: "Time-Series & Behaviour",
    grain: "A new session starts when the gap since the previous event is over 30 minutes. A running sum of those start flags gives every event its session number.",
    shuffles: 1, broadcasts: 0, verified: "Spark 4.0.1 · 1/1 checks pass",
    keyApi: "lag · sum().over · session_window",
    visualMechanics: "u1's 95-minute gap after 09:25 and 50-minute gap after 11:00 each start a new session. u2 never pauses for 30 minutes.",
    visual: {
      note: "events: 8 rows, 2 users → 4 sessions",
      flow: [
        { df: "flagged", cols: ["user", "ts", "new_sess"], rows: [
          ["u1", "09:00", "1"], ["u1", "09:10", "0"], ["u1", "09:25", "0"],
          ["u1", "11:00", "1"], ["u1", "11:50", "1"], ["u2", "08:15", "1"]
        ], hi: { 2: "accent" } },
        { op: "running sum\ngroupBy" },
        { df: "result", cols: ["user", "sess_id", "events", "minutes", "bounce"], rows: [
          ["u1", "1", "3", "25", "false"], ["u1", "2", "1", "0", "true"],
          ["u1", "3", "1", "0", "true"], ["u2", "1", "3", "45", "false"]
        ], warn: [1, 2] }
      ]
    },
    template:
      'w = Window.partitionBy("user").orderBy("ts")\n' +
      'gap = F.col("ts").cast("long") - F.lag("ts").over(w).cast("long")\n' +
      '\n' +
      'flagged = events.withColumn("new_sess",\n' +
      '    F.when(gap.isNull() | (gap > 30 * 60), 1).otherwise(0))\n' +
      '\n' +
      'sessions = flagged.withColumn("sess_id", F.sum("new_sess").over(\n' +
      '    w.rowsBetween(Window.unboundedPreceding, 0)))\n' +
      '\n' +
      'result = (sessions.groupBy("user", "sess_id")\n' +
      '    .agg(F.min("ts").alias("start"), F.max("ts").alias("end"),\n' +
      '         F.count("*").alias("events"))\n' +
      '    .withColumn("minutes", (F.col("end").cast("long")\n' +
      '                - F.col("start").cast("long")) / 60)\n' +
      '    .withColumn("bounce", F.col("events") == 1))',
    dataTrace: [
      { line: "—",   df: "events",   step: "input",       rows: 8, note: "8 rows, 2 users" },
      { line: "L2",  df: "gap",      step: "lag",         rows: 8, note: "seconds since previous event" },
      { line: "L4",  df: "flagged",  step: "flag",        rows: 8, note: "1 = session starts here" },
      { line: "L7",  df: "sessions", step: "running sum", rows: 8, note: "flag sum = session number" },
      { line: "L10", df: "result",   step: "groupBy",     rows: 4, note: "duration, size, bounce" }
    ],
    returns: "4 rows · cols: user, sess_id, start, end, events, minutes, bounce",
    whyOptimal: "Two windows share one shuffle and sort. The groupBy reuses the same partitioning, because it groups by user plus a column, so no second exchange is needed. No self-join, no UDF.",
    likelyFollowup: { q: "Bounce rate and first-touch page per session?", a: "bounce = avg(events == 1) over sessions. First touch = F.min_by(\"page\", \"ts\") within the session groupBy." },
    triggerSignals: ["\"30 minutes of inactivity\"", "Visits, sessions, session length", "Bounce rate, events per session"],
    commonTraps: ["A gap of exactly 30 minutes: use > or >= as the question defines.", "The default RANGE frame for the running sum is only safe if timestamps are unique per user."],
    physicalPlan:
      '*(4) Project [user, sess_id, start, end, events, ((cast(end as bigint) - cast(start as bigint)) / 60) AS minutes, (events = 1) AS bounce]\n' +
      '+- *(4) HashAggregate(keys=[user, sess_id], functions=[min(ts), max(ts), count(1)])\n' +
      '   +- *(4) HashAggregate(keys=[user, sess_id], functions=[partial_min(ts), partial_max(ts), partial_count(1)])\n' +
      '      +- *(4) Project [user, ts, sess_id]\n' +
      '         +- Window [sum(new_sess) windowspecdefinition(user, ts, rowsBetween(unbounded, current))]\n' +
      '            +- *(3) Project [user, ts, CASE WHEN (isnull(cast(ts as bigint) - cast(_we0 as bigint)) OR ...) THEN 1 ELSE 0 END AS new_sess]\n' +
      '               +- Window [lag(ts, -1, null) windowspecdefinition(user, ts, ...)]\n' +
      '                  +- *(2) Sort [user, ts], false, 0\n' +
      '                     +- Exchange hashpartitioning(user, 4)\n' +
      '                        +- *(1) Project [user, ts]\n' +
      '                           +- *(1) Scan ExistingRDD[user,ts,event]',
    planNotes: [
      "One shuffle by user for everything that follows.",
      "Gap to the previous event (lag).",
      "Running sum of the start flags = session number: a second Window, same partitioning, no new shuffle.",
      "Per-session aggregation, again without a shuffle."
    ],
    sql:
      'WITH f AS (\n' +
      '  SELECT `user`, ts,\n' +
      '         CASE WHEN LAG(ts) OVER w IS NULL\n' +
      '                   OR unix_timestamp(ts) - unix_timestamp(LAG(ts) OVER w) > 1800\n' +
      '              THEN 1 ELSE 0 END AS new_sess\n' +
      '  FROM events WINDOW w AS (PARTITION BY `user` ORDER BY ts)),\n' +
      's AS (\n' +
      '  SELECT `user`, ts, SUM(new_sess) OVER (PARTITION BY `user` ORDER BY ts\n' +
      '                       ROWS UNBOUNDED PRECEDING) AS sess_id\n' +
      '  FROM f)\n' +
      'SELECT `user`, sess_id, MIN(ts) AS start, MAX(ts) AS `end`,\n' +
      '       COUNT(*) AS events,\n' +
      '       (unix_timestamp(MAX(ts)) - unix_timestamp(MIN(ts))) / 60 AS minutes,\n' +
      '       COUNT(*) = 1 AS bounce\n' +
      'FROM s GROUP BY `user`, sess_id',
    costModel: [
      { factor: "Whole pipeline", detail: "One shuffle and one sort, then streaming passes." },
      { factor: "Two windows", detail: "Must be separate steps: a window cannot nest inside another." },
      { factor: "Streaming", detail: "session_window() keeps open sessions in state." }
    ],
    atScale: [
      { symptom: "A bot user with millions of events", cause: "One giant window partition", fix: "Cap or filter bots; sessionize per (user, day)." },
      { symptom: "Sessions split at midnight", cause: "Partitioning by day as well as user", fix: "Partition by user only, or stitch across days." },
      { symptom: "Equal timestamps miscount", cause: "RANGE frame on the running sum", fix: "Use a ROWS frame, with a tie-breaker." }
    ],
    edgeCases: [
      "Decide > or >= at exactly 30 minutes.",
      "The first event of each user always starts a session.",
      "Session duration of a single event is 0: it is a bounce.",
      "Structured Streaming offers session_window(ts, '30 minutes')."
    ],
    sayIt: "I flag events whose gap from the previous one exceeds the timeout, then a running sum of flags gives the session id: one shuffle, no self-join, no UDF.",
    followUps: [
      { q: "How is it done in streaming?", a: "groupBy(session_window(ts, '30 minutes'), user) with a watermark; Spark merges windows as events arrive and emits sessions once closed." },
      { q: "Why can't the SQL nest LAG inside SUM OVER?", a: "Window functions cannot be arguments of other window functions. Compute the flag in a subquery, then sum it." }
    ]
  };

T["24 · Cohort Retention"] = {
    number: "24", family: "Time-Series & Behaviour",
    grain: "Find each user's first day (the cohort), measure every later activity as days since that day, and count distinct returners over the cohort size.",
    shuffles: 5, broadcasts: 0, verified: "Spark 4.0.1 · 1/1 checks pass",
    keyApi: "datediff · countDistinct · date_format",
    visualMechanics: "January cohort: u1 is back on day 1, u3 on day 3, and u2's return on day 38 is outside 30 days.",
    visual: {
      note: "events: 11 rows, 5 users → 2 cohorts",
      flow: [
        { df: "act", cols: ["user", "d", "day_n", "cohort"], rows: [
          ["u3", "2024-01-15", "0", "2024-01"], ["u3", "2024-01-18", "3", "2024-01"],
          ["u1", "2024-01-01", "0", "2024-01"], ["u1", "2024-01-02", "1", "2024-01"],
          ["u1", "2024-01-20", "19", "2024-01"], ["u4", "2024-02-01", "0", "2024-02"]
        ], hi: { 2: "accent" } },
        { op: "groupBy\ncohort" },
        { df: "result", cols: ["cohort", "users", "d1", "d7", "d30"], rows: [
          ["2024-01", "3", "0.33", "0.67", "0.67"],
          ["2024-02", "2", "0.5", "0.5", "0.5"]
        ] }
      ]
    },
    template:
      'first = events.groupBy("user").agg(F.min("d").alias("signup"))\n' +
      '\n' +
      'act = (events.join(first, "user")\n' +
      '    .withColumn("day_n", F.datediff("d", "signup"))\n' +
      '    .withColumn("cohort", F.date_format("signup", "yyyy-MM")))\n' +
      '\n' +
      'def ret(n):                           # returned within days 1..n\n' +
      '    hit = F.when(F.col("day_n").between(1, n), F.col("user"))\n' +
      '    return F.round(F.countDistinct(hit)\n' +
      '                   / F.countDistinct("user"), 2).alias(f"d{n}")\n' +
      '\n' +
      'result = (act.groupBy("cohort")\n' +
      '    .agg(F.countDistinct("user").alias("users"),\n' +
      '         ret(1), ret(7), ret(30))\n' +
      '    .orderBy("cohort"))',
    dataTrace: [
      { line: "—",   df: "events", step: "input",          rows: 11, note: "11 rows, 5 users" },
      { line: "L1",  df: "first",  step: "min per user",   rows: 5,  note: "signup day = cohort anchor" },
      { line: "L3",  df: "act",    step: "join + datediff", rows: 11, note: "day_n for every event" },
      { line: "L12", df: "result", step: "groupBy cohort", rows: 2,  note: "distinct returners / cohort size" }
    ],
    returns: "2 rows · cols: cohort, users, d1, d7, d30",
    whyOptimal: "The first-day table is one groupBy and is small (one row per user), so it can be broadcast. The final groupBy computes all horizons in a single pass using conditional distinct counts.",
    likelyFollowup: { q: "\"Retained on day 7\" (exact) vs \"within 7 days\"?", a: "Exact: day_n == 7. Within: between(1, 7). Rolling (active on day 7 or later): day_n >= 7. Ask which one; they differ a lot." },
    triggerSignals: ["\"D1 / D7 / D30 retention\"", "\"by signup month\"", "Repeat-purchase rate per cohort"],
    commonTraps: ["The denominator is the cohort size, not the active users that day.", "Recent cohorts have not had 30 days yet: exclude or mark them as incomplete."],
    physicalPlan:
      '*(8) Sort [cohort], true, 0\n' +
      '+- Exchange rangepartitioning(cohort, 4)\n' +
      '   +- *(7) HashAggregate(keys=[cohort], functions=[count(user), count(CASE WHEN ((day_n >= 1) AND (day_n <= 30)) THEN user END), ...])\n' +
      '      +- Exchange hashpartitioning(cohort, 4)\n' +
      '         +- *(6) HashAggregate(keys=[cohort], functions=[partial_count(user) FILTER (WHERE (gid = 1)), ...])\n' +
      '            +- *(6) HashAggregate(keys=[cohort, CASE WHEN ((day_n >= 1) AND (day_n <= 30)) THEN user END, gid])\n' +
      '               +- Exchange hashpartitioning(cohort, CASE WHEN ..., gid, 4)\n' +
      '                  +- *(5) HashAggregate(keys=[cohort, CASE WHEN ..., gid])\n' +
      '                     +- *(5) Expand [[cohort, CASE WHEN ... THEN user END, 1], ...]\n' +
      '                        +- *(5) Project [user, datediff(d, signup) AS day_n, date_format(signup, yyyy-MM) AS cohort]\n' +
      '                           +- *(5) SortMergeJoin [user], [user], Inner\n' +
      '                              :- *(2) Sort [user], false, 0\n' +
      '                              :  +- Exchange hashpartitioning(user, 4)\n' +
      '                              :     +- *(1) Project [user, cast(d as date) AS d]\n' +
      '                              +- *(3) HashAggregate(keys=[user], functions=[partial_min(d)])',
    planNotes: [
      "First-seen date per user: the cohort anchor.",
      "Joined back to every event to compute day_n.",
      "Several countDistinct with different conditions: Spark Expands each row once per distinct aggregate...",
      "...dedupes all of them in one shuffle, then aggregates per cohort and sorts: 5 exchanges in total."
    ],
    sql:
      'WITH first AS (\n' +
      '  SELECT `user`, MIN(d) AS signup FROM events GROUP BY `user`),\n' +
      'act AS (\n' +
      '  SELECT e.`user`, datediff(e.d, f.signup) AS day_n,\n' +
      "         date_format(f.signup, 'yyyy-MM') AS cohort\n" +
      '  FROM events e JOIN first f USING (`user`))\n' +
      'SELECT cohort, COUNT(DISTINCT `user`) AS users,\n' +
      '  ROUND(COUNT(DISTINCT CASE WHEN day_n BETWEEN 1 AND 1  THEN `user` END)\n' +
      '        / COUNT(DISTINCT `user`), 2) AS d1,\n' +
      '  ROUND(COUNT(DISTINCT CASE WHEN day_n BETWEEN 1 AND 7  THEN `user` END)\n' +
      '        / COUNT(DISTINCT `user`), 2) AS d7,\n' +
      '  ROUND(COUNT(DISTINCT CASE WHEN day_n BETWEEN 1 AND 30 THEN `user` END)\n' +
      '        / COUNT(DISTINCT `user`), 2) AS d30\n' +
      'FROM act GROUP BY cohort ORDER BY cohort',
    costModel: [
      { factor: "Distinct aggregates", detail: "Expand multiplies rows by (number of distinct aggregates + 1)." },
      { factor: "Anchor join", detail: "Broadcast the per-user first-day table if it fits." },
      { factor: "Horizons", detail: "Adding D60 adds another Expand branch." }
    ],
    atScale: [
      { symptom: "Cohort query is the slowest job", cause: "Expand of many conditional distinct counts", fix: "Dedupe to one row per (user, day_n bucket) first, then count." },
      { symptom: "Last month's D30 looks terrible", cause: "Cohort not yet 30 days old", fix: "Exclude or flag incomplete cohorts." },
      { symptom: "Time zone cuts cohorts", cause: "Dates in different zones", fix: "Normalize to one zone before min()." }
    ],
    edgeCases: [
      "Within N days (between(1, N)) differs from exactly day N.",
      "Day 0 is the signup; exclude it from returns.",
      "The denominator is the cohort size, not the active users.",
      "Rolling retention: active on day N or later."
    ],
    sayIt: "I anchor each user to their first day, compute days since, and count distinct returners over the cohort size. I state whether D7 means 'within 7 days' or 'on day 7'.",
    followUps: [
      { q: "What is Expand in the plan?", a: "To compute several distinct aggregates in one pass, Spark duplicates each row once per aggregate with a group id, dedupes, then aggregates." },
      { q: "How would you speed it up?", a: "Pre-aggregate to one row per (user, day_n), so the distinct counts work on far fewer rows." }
    ]
  };

T["25 · Funnels & First / Nth Events"] = {
    number: "25", family: "Time-Series & Behaviour",
    grain: "Number each user's qualifying events, pivot the 1st and 2nd into columns with min(when(k = n)), then compute the gaps between steps.",
    shuffles: 2, broadcasts: 0, verified: "Spark 4.0.1 · 1/1 checks pass",
    keyApi: "row_number · min(when) · datediff",
    visualMechanics: "u1 buys again 5 days after the first purchase. u2 waits 36 days. u3 never converts.",
    visual: {
      note: "events: 8 rows, 3 users → 3 result rows",
      flow: [
        { df: "purch", cols: ["user", "d", "k"], rows: [
          ["u1", "2024-01-03", "1"], ["u1", "2024-01-08", "2"], ["u1", "2024-02-01", "3"],
          ["u2", "2024-01-25", "1"], ["u2", "2024-03-01", "2"]
        ], hi: { 2: "accent" } },
        { op: "pivot k\nleft join first" },
        { df: "result", cols: ["user", "first_seen", "p1", "p2", "days_to_p1", "repeat_7d"], rows: [
          ["u3", "2024-01-04", "null", "null", "null", "null"],
          ["u1", "2024-01-01", "2024-01-03", "2024-01-08", "2", "true"],
          ["u2", "2024-01-02", "2024-01-25", "2024-03-01", "23", "false"]
        ], warn: [0] }
      ]
    },
    template:
      'w = Window.partitionBy("user").orderBy("d")\n' +
      '\n' +
      'purch = (events.filter(F.col("event") == "purchase")\n' +
      '               .withColumn("k", F.row_number().over(w)))\n' +
      '\n' +
      'steps = purch.filter("k <= 2").groupBy("user").agg(\n' +
      '    F.min(F.when(F.col("k") == 1, F.col("d"))).alias("p1"),\n' +
      '    F.min(F.when(F.col("k") == 2, F.col("d"))).alias("p2"))\n' +
      '\n' +
      'first = events.groupBy("user").agg(F.min("d").alias("first_seen"))\n' +
      '\n' +
      'result = (first.join(steps, "user", "left")\n' +
      '    .withColumn("days_to_p1", F.datediff("p1", "first_seen"))\n' +
      '    .withColumn("repeat_7d", F.datediff("p2", "p1") <= 7))',
    dataTrace: [
      { line: "—",   df: "events", step: "input",             rows: 8, note: "8 rows, 3 users" },
      { line: "L3",  df: "purch",  step: "filter + row_number", rows: 5, note: "k = purchase number" },
      { line: "L6",  df: "steps",  step: "conditional min",    rows: 2, note: "1st and 2nd purchase as columns" },
      { line: "L10", df: "first",  step: "min",                rows: 3, note: "entry date per user" },
      { line: "L12", df: "result", step: "left join",          rows: 3, note: "non-converters stay, with nulls" }
    ],
    returns: "3 rows · cols: user, first_seen, p1, p2, days_to_p1, repeat_7d",
    whyOptimal: "One window plus one groupBy, with no self-join per step. Adding a funnel step is one more min(when(...)) column.",
    likelyFollowup: { q: "Strict funnel: view, then cart, then buy, in order?", a: "Collect a timestamped event list per user, then check order with array functions. Or take min(ts) per step and require t_view < t_cart < t_buy." },
    triggerSignals: ["\"first purchase\", \"second purchase\"", "\"time from signup to first X\"", "Conversion funnel per user"],
    commonTraps: ["Filter to the qualifying event before row_number, or k counts every event.", "An inner join silently drops users who never converted."],
    physicalPlan:
      '*(6) Project [user, first_seen, p1, p2, datediff(p1, first_seen) AS days_to_p1, (datediff(p2, p1) <= 7) AS repeat_7d]\n' +
      '+- *(6) SortMergeJoin [user], [user], LeftOuter\n' +
      '   :- *(2) Sort [user], false, 0\n' +
      '   :  +- *(2) HashAggregate(keys=[user], functions=[min(d)])\n' +
      '   :     +- Exchange hashpartitioning(user, 4)\n' +
      '   :        +- *(1) HashAggregate(keys=[user], functions=[partial_min(d)])\n' +
      '   :           +- *(1) Project [user, cast(d as date) AS d]\n' +
      '   :              +- *(1) Scan ExistingRDD[user,d,event]\n' +
      '   +- *(5) Sort [user], false, 0\n' +
      '      +- *(5) HashAggregate(keys=[user], functions=[min(CASE WHEN (k = 1) THEN d END), min(CASE WHEN (k = 2) THEN d END)])\n' +
      '         +- *(5) HashAggregate(keys=[user], functions=[partial_min(CASE WHEN (k = 1) THEN d END), ...])\n' +
      '            +- *(5) Filter (k <= 2)\n' +
      '               +- Window [row_number() windowspecdefinition(user, d, ...)]\n' +
      '                  +- WindowGroupLimit [user], [d], row_number(), 2, Final\n' +
      '                     +- WindowGroupLimit [user], [d], row_number(), 2, Partial\n' +
      '                        +- *(3) Filter ((isnotnull(event) AND (event = purchase)) AND isnotnull(d))\n' +
      '                           +- *(3) Scan ExistingRDD[user,d,event]',
    planNotes: [
      "The event filter runs before numbering, so k counts purchases only.",
      "Only k <= 2 is needed, so Spark keeps at most 2 rows per user before the shuffle (WindowGroupLimit).",
      "The conditional-min pivot: one row per user, one column per milestone.",
      "Left join from first_seen keeps users who never converted."
    ],
    sql:
      'WITH purch AS (\n' +
      '  SELECT `user`, d, ROW_NUMBER() OVER (PARTITION BY `user` ORDER BY d) AS k\n' +
      "  FROM events WHERE event = 'purchase'),\n" +
      'steps AS (\n' +
      '  SELECT `user`, MIN(CASE WHEN k = 1 THEN d END) AS p1,\n' +
      '                 MIN(CASE WHEN k = 2 THEN d END) AS p2\n' +
      '  FROM purch WHERE k <= 2 GROUP BY `user`),\n' +
      'first AS (SELECT `user`, MIN(d) AS first_seen FROM events GROUP BY `user`)\n' +
      'SELECT f.`user`, f.first_seen, s.p1, s.p2,\n' +
      '       datediff(s.p1, f.first_seen) AS days_to_p1,\n' +
      '       datediff(s.p2, s.p1) <= 7    AS repeat_7d\n' +
      'FROM first f LEFT JOIN steps s USING (`user`)',
    costModel: [
      { factor: "Numbering", detail: "One window, pruned by WindowGroupLimit." },
      { factor: "Milestone pivot", detail: "One aggregation reusing the window's partitioning." },
      { factor: "More steps", detail: "One more min(when(...)) each: no extra shuffle." }
    ],
    atScale: [
      { symptom: "Users vanish from the funnel", cause: "Inner join to the milestone table", fix: "Left join from the user (or first-event) table." },
      { symptom: "k counts the wrong events", cause: "Filtering after row_number", fix: "Filter the qualifying event first." },
      { symptom: "Strict order needed", cause: "Milestones only compared by time", fix: "Require t_view < t_cart < t_buy explicitly." }
    ],
    edgeCases: [
      "Ties at the same timestamp need a tie-breaker for 1st vs 2nd.",
      "datediff is in days; use unix_timestamp differences for hours.",
      "Conversion rate denominators come from the entry step, not from converters."
    ],
    sayIt: "I filter to the qualifying event, number them per user, pivot the first two with min(when(k = n)), and left-join from all users so non-converters stay in the denominator.",
    followUps: [
      { q: "Why is the left join important?", a: "Conversion rate = converters / entrants; an inner join drops non-converters and inflates it to 100%." },
      { q: "How would you build a 5-step strict funnel?", a: "Take min(ts) per step per user; a user reaches step k only if every earlier step exists with a smaller timestamp." }
    ]
  };

  // =====================================================================
  // FAMILY 6 — Lakehouse, CDC & Streaming
  // =====================================================================

T["26 · MERGE Upsert & CDC Apply"] = {
    number: "26", family: "Lakehouse, CDC & Streaming",
    grain: "Reduce the change feed to one row per key (the latest), then one MERGE applies deletes, updates and inserts atomically. MERGE fails if two source rows hit one target row.",
    shuffles: 1, broadcasts: 0, verified: "Spark 4.0.1 · 1/1 checks pass",
    keyApi: "DeltaTable.merge · row_number · whenNotMatchedInsert",
    visualMechanics: "5 change rows collapse to 4. MERGE deletes id 3, updates id 2 to the newest name, skips the stale change to id 1, and inserts id 4.",
    visual: {
      note: "target: 3 rows, changes: 5 rows",
      flow: [
        { df: "target v0", cols: ["id", "name", "ts"], rows: [
          ["2", "Ben", "5"], ["3", "Cy", "5"], ["1", "Ana", "5"]
        ] },
        { df: "changes", cols: ["id", "name", "ts", "op"], rows: [
          ["2", "Benny", "7", "U"], ["2", "Benji", "9", "U"], ["3", "null", "8", "D"],
          ["4", "Dee", "6", "I"], ["1", "Old", "3", "U"]
        ], warn: [0, 4] },
        { op: "dedup\nMERGE" },
        { df: "target v1", cols: ["id", "name", "ts"], rows: [
          ["1", "Ana", "5"], ["2", "Benji", "9"], ["4", "Dee", "6"]
        ], warn: [1, 2] }
      ]
    },
    template:
      'tgt = DeltaTable.forPath(spark, path)\n' +
      '\n' +
      'latest = (changes\n' +
      '    .withColumn("rn", F.row_number().over(\n' +
      '        Window.partitionBy("id").orderBy(F.desc("ts"))))\n' +
      '    .filter("rn = 1").drop("rn"))              # 1 row per key\n' +
      '\n' +
      '(tgt.alias("t").merge(latest.alias("s"), "t.id = s.id")\n' +
      '    .whenMatchedDelete(condition="s.op = \'D\'")\n' +
      '    .whenMatchedUpdate(condition="s.ts > t.ts",\n' +
      '                       set={"name": "s.name", "ts": "s.ts"})\n' +
      '    .whenNotMatchedInsert(condition="s.op != \'D\'",\n' +
      '         values={"id": "s.id", "name": "s.name", "ts": "s.ts"})\n' +
      '    .execute())\n' +
      '\n' +
      'result = spark.read.format("delta").load(path).orderBy("id")',
    dataTrace: [
      { line: "L1",  df: "tgt",    step: "target",       rows: 3, note: "3 rows, version 0" },
      { line: "L3",  df: "latest", step: "dedup",        rows: 4, note: "5 changes to 4 keys" },
      { line: "L9",  df: "merge",  step: "delete",       rows: 1, note: "id 3 removed (op D)" },
      { line: "L10", df: "merge",  step: "update if newer", rows: 1, note: "id 2 updated; id 1 stale, skipped" },
      { line: "L12", df: "merge",  step: "insert",       rows: 1, note: "id 4 added" },
      { line: "L16", df: "result", step: "read",         rows: 3, note: "version 1" }
    ],
    returns: "3 rows · cols: id, name, ts",
    whyOptimal: "MERGE joins source and target once, then rewrites only the files that contain matched keys. That is one atomic commit instead of a separate delete, update and insert.",
    likelyFollowup: { q: "A new column shows up in the source?", a: "Set spark.databricks.delta.schema.autoMerge.enabled=true (or MERGE WITH SCHEMA EVOLUTION), then use updateAll/insertAll. For appends, .option('mergeSchema', 'true')." },
    triggerSignals: ['"upsert", "insert or update"', "CDC feed with I / U / D ops", '"apply changes incrementally"'],
    commonTraps: ["Duplicate keys in the source raise DELTA_MULTIPLE_SOURCE_ROW_MATCHING_TARGET_ROW_IN_MERGE: dedupe to one row per key first.", "Without a partition or key predicate in the ON clause, MERGE scans the whole target."],
    physicalPlan:
      'Execute MergeIntoCommand (copy-on-write)\n' +
      '+- *(5) Project [id, name, ts, ...]\n' +
      '   +- *(5) SortMergeJoin [id], [id], RightOuter\n' +
      '      :- *(2) Sort [id ASC], false, 0\n' +
      '      :  +- Exchange hashpartitioning(id, 4)\n' +
      '      :     +- *(1) Scan parquet delta.`tgt` [id,name,ts]\n' +
      '      +- *(4) Sort [id ASC], false, 0\n' +
      '         +- *(4) Filter (rn = 1)\n' +
      '            +- Window [row_number() windowspecdefinition(id, ts DESC) AS rn]\n' +
      '               +- *(3) Scan ExistingRDD[id,name,ts,op]',
    planNotes: [
      "Phase 1: a right-outer join of target and source locates the files that hold matching keys.",
      "The source is deduplicated to one row per key first (row_number = 1), so no target row matches twice.",
      "Phase 2 (not shown): the touched files are rewritten copy-on-write and swapped in one commit.",
      "Readers keep the previous snapshot until the new log entry commits (snapshot isolation)."
    ],
    sql:
      'MERGE INTO customers t\n' +
      'USING (\n' +
      '  SELECT * FROM (\n' +
      '    SELECT *, ROW_NUMBER() OVER (PARTITION BY id ORDER BY ts DESC) AS rn\n' +
      '    FROM changes) WHERE rn = 1) s\n' +
      'ON t.id = s.id\n' +
      'WHEN MATCHED AND s.op = \'D\'       THEN DELETE\n' +
      'WHEN MATCHED AND s.ts > t.ts THEN UPDATE SET name = s.name, ts = s.ts\n' +
      'WHEN NOT MATCHED AND s.op != \'D\'\n' +
      '  THEN INSERT (id, name, ts) VALUES (s.id, s.name, s.ts);\n' +
      'SELECT * FROM customers ORDER BY id',
    costModel: [
      { factor: "Phase 1", detail: "An inner join of source and target to find touched files." },
      { factor: "Phase 2", detail: "Rewrite every touched file: copy unchanged rows plus apply changes." },
      { factor: "Commit", detail: "One JSON entry in _delta_log: atomic for readers." }
    ],
    atScale: [
      { symptom: "MERGE rewrites the whole table", cause: "No partition or key predicate in ON", fix: "Add a partition / date predicate to the ON clause; cluster by the key." },
      { symptom: "Multiple source rows match one target row", cause: "Source not deduplicated", fix: "row_number per key first; MERGE raises otherwise." },
      { symptom: "Concurrent writers fail", cause: "Optimistic concurrency conflict on the same files", fix: "Partition the work, or retry the commit." }
    ],
    edgeCases: [
      "Clauses are evaluated in order; the first matching WHEN wins.",
      "updateAll / insertAll require source columns to match the target (or schema auto-merge).",
      "A delete for an unknown key must not be inserted: guard the NOT MATCHED clause.",
      "Deletion vectors (Delta 3+) can mark rows deleted without rewriting whole files."
    ],
    sayIt: "MERGE is a join that rewrites only the files holding matched keys and commits them atomically. I dedupe the source to one row per key and add a partition predicate so it doesn't scan the whole table.",
    followUps: [
      { q: "What happens to readers during a MERGE?", a: "Nothing: they keep reading the previous snapshot until the new log entry is committed (snapshot isolation)." },
      { q: "Copy-on-write vs deletion vectors?", a: "Copy-on-write rewrites each touched file in full; deletion vectors record deleted row positions and defer the rewrite, so small updates are much cheaper." }
    ]
  };

  T["27 · SCD Type 2 History"] = {
    number: "27", family: "Lakehouse, CDC & Streaming",
    grain: "Never overwrite a changed attribute. Close the current row (end_date, is_current = false) and insert a new current row, in one MERGE using a staged union.",
    shuffles: 1, broadcasts: 0, verified: "Spark 4.0.1 · 3/3 checks pass",
    keyApi: "unionByName · merge · whenMatchedUpdate",
    visualMechanics: "id 1 moves from Pune to Delhi: the Pune row is closed and a Delhi row opens. Goa is unchanged, so nothing is written for id 2.",
    visual: {
      note: "dim: 2 rows, src: 3 rows",
      flow: [
        { df: "dim (before)", cols: ["id", "city", "start_date", "end_date", "is_current"], rows: [
          ["1", "Pune", "2024-01-01", "null", "true"],
          ["2", "Goa", "2024-01-01", "null", "true"]
        ] },
        { op: "join + filter\nstage union" },
        { df: "staged", cols: ["id", "city", "eff_date", "mkey"], rows: [
          ["1", "Delhi", "2024-03-01", "1"],
          ["2", "Goa", "2024-03-01", "2"],
          ["3", "Agra", "2024-03-01", "3"],
          ["1", "Delhi", "2024-03-01", "null"]
        ], hi: { 3: "accent" } },
        { op: "MERGE" },
        { df: "dim after", cols: ["id", "city", "start_date", "end_date", "is_current"], rows: [
          ["1", "Pune", "2024-01-01", "2024-03-01", "false"],
          ["1", "Delhi", "2024-03-01", "null", "true"],
          ["2", "Goa", "2024-01-01", "null", "true"],
          ["3", "Agra", "2024-03-01", "null", "true"]
        ], warn: [0, 1, 3] }
      ]
    },
    template:
      'dim = DeltaTable.forPath(spark, path)\n' +
      'cur = dim.toDF().filter("is_current")\n' +
      '\n' +
      'changed = (src.alias("s").join(cur.alias("t"), "id")\n' +
      '             .filter("s.city <> t.city").select("s.*"))\n' +
      '\n' +
      'staged = (src.withColumn("mkey", F.col("id"))            # update path\n' +
      '    .unionByName(changed.withColumn("mkey",              # insert path\n' +
      '                 F.lit(None).cast("int"))))\n' +
      '\n' +
      '(dim.alias("t").merge(staged.alias("s"),\n' +
      '                      "t.id = s.mkey AND t.is_current")\n' +
      '   .whenMatchedUpdate(condition="t.city <> s.city",\n' +
      '       set={"is_current": "false", "end_date": "s.eff_date"})\n' +
      '   .whenNotMatchedInsert(values={"id": "s.id", "city": "s.city",\n' +
      '       "start_date": "s.eff_date", "end_date": "null",\n' +
      '       "is_current": "true"})\n' +
      '   .execute())\n' +
      '\n' +
      'result = (spark.read.format("delta").load(path)\n' +
      '              .orderBy("id", "start_date"))',
    dataTrace: [
      { line: "L2",  df: "cur",     step: "current rows", rows: 2, note: "2 open versions" },
      { line: "L4",  df: "changed", step: "join + filter", rows: 1, note: "id 1 moved city" },
      { line: "L7",  df: "staged",  step: "union",        rows: 4, note: "id 1 twice: close + new" },
      { line: "L13", df: "merge",   step: "close",        rows: 1, note: "old Pune row ends 03-01" },
      { line: "L15", df: "merge",   step: "insert",       rows: 2, note: "new Delhi row, new id 3" },
      { line: "L20", df: "result",  step: "read",         rows: 4, note: "4 rows, 3 current" }
    ],
    returns: "4 rows · cols: id, city, start_date, end_date, is_current",
    whyOptimal: "A single MERGE is one atomic commit, so readers never see a closed row without its replacement. The staged union routes a changed key down both the update and the insert branch.",
    likelyFollowup: { q: "Changes arrive late, out of order?", a: "Do not patch in place: union the history with the late rows for the affected keys, recompute end_date as lead(start_date) per key, and replaceWhere those keys." },
    triggerSignals: ['"keep history", "as of any date"', "Slowly changing dimension", "valid_from / valid_to columns"],
    commonTraps: ["Running the plain update before the insert in two separate writes leaves a gap if the job dies between them.", "Compare a hash of all tracked columns when there are many attributes."],
    physicalPlan:
      'Execute MergeIntoCommand (staged source, copy-on-write)\n' +
      '+- *(4) Project [id, city, start_date, end_date, is_current, mkey]\n' +
      '   +- *(4) SortMergeJoin [id], [mkey], RightOuter, (t.is_current)\n' +
      '      :- *(1) Filter is_current\n' +
      '      :  +- *(1) Scan parquet delta.`dim` [id,city,start_date,end_date,is_current]\n' +
      '      +- *(3) Sort [mkey ASC NULLS LAST], false, 0\n' +
      '         +- Exchange hashpartitioning(mkey, 4)\n' +
      '            +- Union\n' +
      '               :- *(2) Project [id, city, eff_date, id AS mkey]\n' +
      '               +- *(3) Project [id, city, eff_date, null AS mkey]',
    planNotes: [
      "The staged source unions two copies of a changed key: one keyed by id (update path), one with a null mkey (insert path).",
      "A null mkey never matches t.id, so that copy falls into WHEN NOT MATCHED and becomes the new current version.",
      "WHEN MATCHED closes only the open version, because t.is_current is in the ON clause.",
      "Phase 2 rewrites only the files holding the affected keys and commits once."
    ],
    sql:
      'MERGE INTO dim t\n' +
      'USING (\n' +
      '  SELECT id AS mkey, * FROM src                   -- update path\n' +
      '  UNION ALL\n' +
      '  SELECT NULL AS mkey, s.* FROM src s             -- insert path\n' +
      '  JOIN dim d ON s.id = d.id AND d.is_current\n' +
      '  WHERE s.city <> d.city) s\n' +
      'ON t.id = s.mkey AND t.is_current\n' +
      'WHEN MATCHED AND t.city <> s.city\n' +
      '  THEN UPDATE SET is_current = false, end_date = s.eff_date\n' +
      'WHEN NOT MATCHED\n' +
      '  THEN INSERT (id, city, start_date, end_date, is_current)\n' +
      '       VALUES (s.id, s.city, s.eff_date, NULL, true);\n' +
      'SELECT * FROM dim ORDER BY id, start_date',
    costModel: [
      { factor: "Change detection", detail: "A join of incoming rows to current rows." },
      { factor: "Staged source", detail: "Changed keys appear twice (update + insert copy)." },
      { factor: "MERGE", detail: "Rewrites only files holding the affected keys." }
    ],
    atScale: [
      { symptom: "Many attributes to compare", cause: "Column-by-column inequality", fix: "Compare a hash of the tracked columns (xxhash64 / sha2)." },
      { symptom: "Late or out-of-order changes", cause: "Closing only the current row", fix: "Rebuild the affected keys' timelines with lead(), then replaceWhere." },
      { symptom: "Two current rows per key", cause: "Close and insert done in separate writes", fix: "One MERGE = one atomic commit." }
    ],
    edgeCases: [
      "An unchanged incoming row must produce no write.",
      "New keys have no current row: they go straight to insert.",
      "Use a half-open interval [start, end) and an open end (null or 9999-12-31).",
      "Point-in-time lookup: start <= t AND (end > t OR end IS NULL)."
    ],
    sayIt: "I stage the changed keys twice, once keyed to close the current row and once with a null key to force an insert, so one atomic MERGE writes the whole history change.",
    followUps: [
      { q: "Why a null merge key?", a: "A null key never matches, so that copy of the row falls into WHEN NOT MATCHED and becomes the new current version." },
      { q: "SCD1 vs SCD2?", a: "SCD1 overwrites the attribute (no history); SCD2 adds a version row per change with validity dates." }
    ]
  };

  T["28 · Snapshot Diff & Change Detection"] = {
    number: "28", family: "Lakehouse, CDC & Streaming",
    grain: "A full outer join of yesterday's and today's snapshots on the key classifies every row: only in new = insert, only in old = delete, both but different = update.",
    shuffles: 2, broadcasts: 0, verified: "Spark 4.0.1 · 1/1 checks pass",
    keyApi: "join(full_outer) · eqNullSafe · array_compact",
    visualMechanics: "id 1 is identical and drops out. id 2 changed only its city, id 4 is new, id 3 is gone.",
    visual: {
      note: "old: 3 rows, new: 3 rows",
      flow: [
        { df: "old", cols: ["id", "name", "city"], rows: [
          ["1", "Ana", "Pune"], ["2", "Ben", "Goa"], ["3", "Cy", "Agra"]
        ], drop: [0] },
        { df: "new", cols: ["id", "name", "city"], rows: [
          ["1", "Ana", "Pune"], ["2", "Ben", "Delhi"], ["4", "Dee", "Agra"]
        ], drop: [0] },
        { op: "full outer\nclassify" },
        { df: "result", cols: ["id", "op", "changed"], rows: [
          ["2", "U", "[city]"], ["4", "I", "null"], ["3", "D", "null"]
        ], hi: { 1: "accent" } }
      ]
    },
    template:
      'cols = ["name", "city"]\n' +
      'o = old.withColumn("_o", F.lit(True)).alias("o")\n' +
      'n = new.withColumn("_n", F.lit(True)).alias("n")\n' +
      '\n' +
      'j = o.join(n, "id", "full_outer")\n' +
      '\n' +
      'diff = F.array_compact(F.array(*[\n' +
      '    F.when(~F.col(f"o.{c}").eqNullSafe(F.col(f"n.{c}")), F.lit(c))\n' +
      '    for c in cols]))\n' +
      '\n' +
      'result = (j.withColumn("op",\n' +
      '              F.when(F.col("_o").isNull(), "I")\n' +
      '               .when(F.col("_n").isNull(), "D")\n' +
      '               .when(F.size(diff) > 0, "U"))\n' +
      '          .withColumn("changed", F.when(F.col("op") == "U", diff))\n' +
      '          .filter("op IS NOT NULL")\n' +
      '          .select("id", "op", "changed"))',
    dataTrace: [
      { line: "L2",  df: "o, n",    step: "markers",    rows: 3, note: "_o / _n flag presence" },
      { line: "L5",  df: "j",       step: "full outer", rows: 4, note: "3 + 3 rows to 4 keys" },
      { line: "L7",  df: "diff",    step: "per column", rows: 4, note: "names of changed columns" },
      { line: "L11", df: "result",  step: "classify",   rows: 3, note: "1 insert, 1 update, 1 delete" }
    ],
    returns: "3 rows · cols: id, op, changed",
    whyOptimal: "One shuffle join compares every column in a single pass. Comparing a hash of the columns (F.xxhash64(*cols)) first is cheaper for wide tables.",
    likelyFollowup: { q: "Rebuild current state from an append-only change log?", a: "Per key and column, take the last non-null value: F.last(col, ignorenulls=True) over a window ordered by ts, then keep rn = 1. With Delta you can also diff two versions read via versionAsOf." },
    triggerSignals: ['"compare two snapshots"', '"which columns changed"', "No CDC available, derive it"],
    commonTraps: ["Using != on nullable columns: null != 'x' is null, so the change is missed. Use eqNullSafe.", "An inner join misses inserts and deletes."],
    physicalPlan:
      'Project [id, op, CASE WHEN (op = U) THEN filter(array(CASE WHEN NOT (name <=> name) ...\n' +
      '+- Project [coalesce(id, id) AS id, name, city, CASE WHEN isnull(_o) THEN I WHEN isnull(_n) ...\n' +
      '   +- Filter CASE WHEN isnull(_o) THEN true WHEN isnull(_n) THEN true WHEN (size(...) > 0) ...\n' +
      '      +- *(5) SortMergeJoin [id], [id], FullOuter\n' +
      '         :- *(2) Sort [id ASC], false, 0\n' +
      '         :  +- Exchange hashpartitioning(id, 4)\n' +
      '         :     +- *(1) Project [id, name, city, true AS _o]\n' +
      '         :        +- *(1) Scan ExistingRDD[id,name,city]\n' +
      '         +- *(4) Sort [id ASC], false, 0\n' +
      '            +- Exchange hashpartitioning(id, 4)\n' +
      '               +- *(3) Project [id, name, city, true AS _n]\n' +
      '                  +- *(3) Scan ExistingRDD[id,name,city]',
    planNotes: [
      "A full outer join keeps keys that exist on only one side: inserts and deletes.",
      "The presence marker survives the join: null means the key was absent on that side.",
      "Unchanged keys are filtered out after classification.",
      "Two exchanges: both snapshots are shuffled once by id."
    ],
    sql:
      'SELECT COALESCE(o.id, n.id) AS id,\n' +
      '       CASE WHEN o.id IS NULL THEN \'I\'\n' +
      '            WHEN n.id IS NULL THEN \'D\' ELSE \'U\' END AS op,\n' +
      '       CASE WHEN o.id IS NOT NULL AND n.id IS NOT NULL THEN\n' +
      '         array_compact(array(\n' +
      '           CASE WHEN NOT (o.name <=> n.name) THEN \'name\' END,\n' +
      '           CASE WHEN NOT (o.city <=> n.city) THEN \'city\' END)) END AS changed\n' +
      'FROM old o FULL OUTER JOIN new n ON o.id = n.id\n' +
      'WHERE o.id IS NULL OR n.id IS NULL\n' +
      '   OR NOT (o.name <=> n.name AND o.city <=> n.city)',
    costModel: [
      { factor: "Full outer join", detail: "Both snapshots shuffled once." },
      { factor: "Column comparison", detail: "One expression per tracked column." },
      { factor: "Wide tables", detail: "Compare a row hash first, columns only when it differs." }
    ],
    atScale: [
      { symptom: "Diff of two huge snapshots daily", cause: "Comparing everything", fix: "Partition by date / key range; diff only changed partitions." },
      { symptom: "Every row looks changed", cause: "Floating-point or whitespace noise", fix: "Normalize (round, trim) before comparing." },
      { symptom: "Nulls hide changes", cause: "!= on nullable columns", fix: "eqNullSafe (<=>)." }
    ],
    edgeCases: [
      "null != 'x' is null, so a plain inequality misses changes to or from null.",
      "Delta time travel: read versionAsOf N and N+1 and diff them, or use Change Data Feed.",
      "Reconstructing state from a change log: last non-null value per (key, column) by sequence.",
      "An inner join silently drops inserts and deletes."
    ],
    sayIt: "I full-outer-join the two snapshots on the key with presence markers, classify insert, delete or update, and list changed columns with null-safe comparisons.",
    followUps: [
      { q: "What is Delta Change Data Feed?", a: "A table property that records row-level inserts, updates (pre and post images) and deletes per commit, readable with readChangeFeed." },
      { q: "How do you scale the diff?", a: "Hash all non-key columns into one value per row; compare hashes and only inspect columns where the hash differs." }
    ]
  };

  T["29 · Streaming: Watermarks"] = {
    number: "29", family: "Lakehouse, CDC & Streaming",
    grain: "The watermark is max event time seen minus the allowed delay. Append mode emits a window, and evicts its state, once a batch runs with the watermark past the window end. Events for an evicted window are dropped.",
    shuffles: 1, broadcasts: 0, verified: "Spark 4.0.1 · 2/2 checks pass",
    keyApi: "withWatermark · window · outputMode",
    visualMechanics: "Measured per micro-batch: the 10:02 event arrives after its window was emitted, so Spark drops it (dropped = 1).",
    visual: {
      note: "5 input files, 1 late event",
      flow: [
        { df: "q.recentProgress", cols: ["batch", "rows", "event_min", "watermark", "dropped"], rows: [
          ["0", "3", "10:01", "none", "0"],
          ["1", "1", "10:21", "09:56", "0"],
          ["2", "1", "10:33", "10:11", "0"],
          ["3", "1", "10:02", "10:23", "1"],
          ["4", "1", "10:50", "10:23", "0"],
          ["5", "0", "-", "10:40", "0"]
        ], warn: [3] },
        { op: "window 5m\nwatermark 10m\nappend" },
        { df: "win_counts", cols: ["win", "user", "count"], rows: [
          ["10:00", "u1", "2"], ["10:05", "u2", "1"], ["10:20", "u1", "1"], ["10:30", "u2", "1"]
        ] }
      ]
    },
    template:
      'stream = (spark.readStream\n' +
      '    .schema("user STRING, ts TIMESTAMP")\n' +
      '    .option("maxFilesPerTrigger", 1)              # 1 file = 1 batch\n' +
      '    .json(src))\n' +
      '\n' +
      'counts = (stream\n' +
      '    .withWatermark("ts", "10 minutes")\n' +
      '    .groupBy(F.window("ts", "5 minutes"), "user")\n' +
      '    .count())\n' +
      '\n' +
      'q = (counts.writeStream.outputMode("append")\n' +
      '    .format("memory").queryName("win_counts")\n' +
      '    .option("checkpointLocation", ckpt)\n' +
      '    .trigger(availableNow=True)\n' +
      '    .start())\n' +
      'q.awaitTermination()\n' +
      '\n' +
      'result = spark.table("win_counts").select(\n' +
      '    F.date_format("window.start", "HH:mm").alias("win"),\n' +
      '    "user", "count").orderBy("win")',
    dataTrace: [
      { line: "L3",  df: "batch 0", step: "10:01 .. 10:06", rows: 3, note: "sets watermark to 09:56" },
      { line: "L3",  df: "batch 1", step: "10:21",          rows: 1, note: "watermark now 10:11" },
      { line: "L3",  df: "batch 2", step: "10:33",          rows: 1, note: "runs at 10:11: emits 10:00, 10:05" },
      { line: "L3",  df: "batch 3", step: "10:02 (late)",   rows: 1, note: "window already emitted: dropped" },
      { line: "L3",  df: "batch 4", step: "10:50",          rows: 1, note: "no-data batch emits 10:20, 10:30" },
      { line: "L18", df: "result",  step: "append output",  rows: 4, note: "the late event never counts" }
    ],
    returns: "4 rows · cols: win, user, count",
    whyOptimal: "Without a watermark, every window's state stays forever and memory grows without bound. The watermark gives Spark a safe point to finalize and evict state, which is what makes append mode possible.",
    likelyFollowup: { q: "Deduplicate a stream by event_id?", a: "withWatermark('ts', '1 hour').dropDuplicatesWithinWatermark(['event_id']). State is kept only for the watermark span." },
    triggerSignals: ['"late-arriving events"', "Event-time windows in a stream", "Unbounded state, memory growth"],
    commonTraps: ["Late data is only guaranteed to be kept within the delay; data later than that is not guaranteed to be dropped: it still counts if its window is open in that batch.", "The watermark column must be the one you window on.", "Changing the query (grouping keys, stateful operators) and restarting on the same checkpoint is not supported."],
    physicalPlan:
      'WriteToDataSourceV2 (MemorySink)\n' +
      '+- *(4) HashAggregate(keys=[window, user], functions=[count(1)])\n' +
      '   +- StateStoreSave [window, user], Append, watermark=ts - 10 minutes\n' +
      '      +- *(3) HashAggregate(keys=[window, user], functions=[merge_count(1)])\n' +
      '         +- StateStoreRestore [window, user]\n' +
      '            +- Exchange hashpartitioning(window, user, 200)\n' +
      '               +- *(2) HashAggregate(keys=[window, user], functions=[partial_count(1)])\n' +
      '                  +- *(1) Expand [window(ts, 5 minutes)]\n' +
      '                     +- EventTimeWatermark ts, interval 10 minutes\n' +
      '                        +- StreamingRelation FileSource[src] json',
    planNotes: [
      "EventTimeWatermark tracks max(ts) - 10 minutes; it decides when a window is final.",
      "StateStoreSave in Append mode emits a window and evicts its state once the watermark passes the window end.",
      "One Exchange: the aggregation shuffles by (window, user).",
      "A no-data batch still advances the watermark and can emit the last windows."
    ],
    sql:
      '-- No SQL form for a watermark; this is the BATCH equivalent.\n' +
      '-- It counts the late 10:02 event (3), which the stream dropped (2).\n' +
      'SELECT date_format(window.start, \'HH:mm\') AS win, `user`, COUNT(*) AS n\n' +
      'FROM events\n' +
      'GROUP BY window(ts, \'5 minutes\'), `user`\n' +
      'ORDER BY win',
    costModel: [
      { factor: "State", detail: "One entry per open window and key, kept in the state store." },
      { factor: "Lateness", detail: "A longer delay means more state and later output." },
      { factor: "Checkpoint", detail: "Offsets, commits and state snapshots written every batch." }
    ],
    atScale: [
      { symptom: "State grows without bound", cause: "Aggregation with no watermark", fix: "withWatermark on the event-time column in the grouping." },
      { symptom: "Output delayed by minutes", cause: "Append mode waits for the watermark", fix: "Shorter delay, or update mode if the sink allows." },
      { symptom: "State store too large for memory", cause: "Many keys x long windows", fix: "RocksDB state store provider (spark.sql.streaming.stateStore.providerClass)." }
    ],
    edgeCases: [
      "The watermark used by batch N is computed at the end of batch N-1.",
      "Data later than the watermark is not guaranteed to be dropped: it counts if its window is open in that batch.",
      "Append emits each window once, when final; update emits changes every batch; complete re-emits all.",
      "The watermark column must be part of the windowed grouping."
    ],
    sayIt: "The watermark bounds how late data may be. Once it passes a window's end, Spark emits the window in append mode and evicts its state, and that's what keeps memory flat in a long-running stream.",
    followUps: [
      { q: "Why was a late event counted in one test but dropped in another?", a: "Eviction happens in the batch that runs with the watermark past the window end. A late event in that same batch is aggregated before eviction; one arriving a batch later finds the state gone." },
      { q: "What makes streaming exactly-once?", a: "Replayable sources (offsets in the checkpoint), deterministic processing, and idempotent sinks (Delta commits keyed by batch id)." }
    ]
  };

  T["30 · Idempotent Writes & Recovery"] = {
    number: "30", family: "Lakehouse, CDC & Streaming",
    grain: "A re-run of the same batch must change nothing. Tag each write with a (txnAppId, txnVersion) pair or overwrite exactly the slice it owns, so a retry after a crash is safe.",
    shuffles: 1, broadcasts: 0, verified: "Spark 4.0.1 · 2/2 checks pass",
    keyApi: "txnAppId · txnVersion · replaceWhere",
    visualMechanics: "A blind retry would make 5 rows. The txn tag keeps it at 3, and replaceWhere fixes 01-07 without touching 01-08.",
    visual: {
      note: "batch_7: 2 rows, batch_8: 1 row",
      flow: [
        { df: "writes", cols: ["call", "txnVersion", "rows"], rows: [
          ["batch_7", "7", "2"],
          ["batch_7 retry", "7", "0"],
          ["batch_8", "8", "1"]
        ], drop: [1] },
        { op: "txn tag → skip\nreplaceWhere" },
        { df: "Delta history", cols: ["version", "operation", "mode", "rows"], rows: [
          ["0", "WRITE", "Append", "2"],
          ["1", "WRITE", "Append", "1"],
          ["2", "WRITE", "Overwrite", "2"]
        ] },
        { op: "read" },
        { df: "orders (final)", cols: ["id", "d", "amt"], rows: [
          ["1", "2024-01-07", "11"],
          ["2", "2024-01-07", "20"],
          ["3", "2024-01-08", "30"]
        ] }
      ]
    },
    template:
      'def load(df, batch_id):\n' +
      '    (df.write.format("delta").mode("append")\n' +
      '         .option("txnAppId", "orders_loader")           # who\n' +
      '         .option("txnVersion", batch_id)                # which batch\n' +
      '         .save(path))\n' +
      '\n' +
      'load(batch_7, 7)\n' +
      'load(batch_7, 7)               # retry after a crash: skipped\n' +
      'load(batch_8, 8)\n' +
      'after_retry = spark.read.format("delta").load(path)\n' +
      '\n' +
      '(fix_7.write.format("delta").mode("overwrite")          # re-run one day\n' +
      '        .option("replaceWhere", "d = \'2024-01-07\'")\n' +
      '        .save(path))\n' +
      '\n' +
      'result = spark.read.format("delta").load(path).orderBy("id")',
    dataTrace: [
      { line: "L7",  df: "load",        step: "append",        rows: 2, note: "v0: 2 rows" },
      { line: "L8",  df: "retry",       step: "append again",  rows: 0, note: "same (app, version): no-op" },
      { line: "L9",  df: "load",        step: "append",        rows: 3, note: "v1: 3 rows total" },
      { line: "L13", df: "replaceWhere", step: "overwrite slice", rows: 2, note: "only 01-07 rows replaced" },
      { line: "L16", df: "result",      step: "read",          rows: 3, note: "3 rows, no duplicates" }
    ],
    returns: "3 rows · cols: id, d, amt",
    whyOptimal: "Delta commits are atomic, so a crash leaves either the whole batch or none of it. The txn id turns at-least-once retries into exactly-once results, without reading the table to check.",
    likelyFollowup: { q: "A Structured Streaming batch failed mid-write?", a: "Restart from the same checkpoint: Spark replays the uncommitted batch with the same batchId. In foreachBatch, pass batchId as txnVersion so the replay is a no-op." },
    triggerSignals: ['"safe to re-run", "exactly once"', "Backfill or fix one day", "Recover after a failed job"],
    commonTraps: ["mode('overwrite') without replaceWhere (or dynamic partition overwrite) wipes the whole table.", "VACUUM with a short retention breaks time travel and the readers of old versions."],
    physicalPlan:
      'Execute WriteIntoDeltaCommand (txnAppId=orders_loader, txnVersion=7)\n' +
      '+- Exchange rebalancepartitions\n' +
      '   +- *(1) Project [id, d, amt]\n' +
      '      +- *(1) Scan ExistingRDD[id,d,amt]\n' +
      '\n' +
      '# retry: txnVersion 7 <= last committed for orders_loader -> SetTransaction skips the write\n' +
      '\n' +
      'Execute WriteIntoDeltaCommand (mode=Overwrite, replaceWhere: d = 2024-01-07)\n' +
      '+- *(1) Project [id, d, amt]\n' +
      '   +- *(1) Scan ExistingRDD[id,d,amt]',
    planNotes: [
      "The write carries a SetTransaction(appId, version) action in the commit.",
      "On retry Delta reads the latest committed txnVersion for this appId; version <= it is skipped before any data is written.",
      "replaceWhere deletes and rewrites only the matching slice in one atomic overwrite commit.",
      "A rebalance exchange sizes the output files before the write."
    ],
    sql:
      'SET spark.databricks.delta.write.txnAppId = orders_loader;\n' +
      'SET spark.databricks.delta.write.txnVersion = 7;\n' +
      'INSERT INTO orders_sql SELECT * FROM batch_7;\n' +
      'SET spark.databricks.delta.write.txnVersion = 7;\n' +
      'INSERT INTO orders_sql SELECT * FROM batch_7;               -- retry: skipped\n' +
      'SET spark.databricks.delta.write.txnVersion = 8;\n' +
      'INSERT INTO orders_sql SELECT * FROM batch_8;\n' +
      'RESET spark.databricks.delta.write.txnAppId;\n' +
      'RESET spark.databricks.delta.write.txnVersion;\n' +
      'INSERT INTO orders_sql REPLACE WHERE d = \'2024-01-07\'\n' +
      'SELECT * FROM fix_7;\n' +
      'SELECT * FROM orders_sql ORDER BY id',
    costModel: [
      { factor: "txnAppId / txnVersion", detail: "A log lookup: no extra data scan." },
      { factor: "replaceWhere", detail: "Deletes and rewrites one slice in one commit." },
      { factor: "Blind append + dedupe", detail: "A full scan to clean up afterwards." }
    ],
    atScale: [
      { symptom: "Duplicate rows after a retry", cause: "Plain append in a retried task", fix: "txnAppId + monotonically increasing txnVersion (e.g. batch date)." },
      { symptom: "Whole table wiped", cause: "mode('overwrite') without a predicate", fix: "replaceWhere or dynamic partition overwrite." },
      { symptom: "Time travel stops working", cause: "VACUUM with a short retention", fix: "Keep the default 7 days, longer than the longest reader." }
    ],
    edgeCases: [
      "Delta stores the latest txnVersion per txnAppId; a version <= it is skipped.",
      "replaceWhere fails if written rows fall outside the predicate (data safety check).",
      "In foreachBatch, use batchId as txnVersion.",
      "VACUUM removes files no longer referenced and older than the retention period."
    ],
    sayIt: "Every write in my pipelines is idempotent: a txnAppId and txnVersion for appends, replaceWhere for reprocessing a slice, so a retry after a crash changes nothing.",
    followUps: [
      { q: "What does a commit in _delta_log contain?", a: "JSON actions: add and remove file entries, metadata and protocol changes, and txn (app id, version). Every 10 commits a Parquet checkpoint summarizes the state." },
      { q: "How do you recover a failed incremental batch?", a: "Keep a ledger of processed batch ids; on restart, left_anti incoming batches against successful ones and reprocess each with replaceWhere." }
    ]
  };

  // =====================================================================
  // FAMILY 7 — Performance & Internals
  // =====================================================================

T["31 · Broadcast Joins"] = {
    number: "31", family: "Performance & Internals",
    grain: "When one side is small, ship a full copy to every executor and join locally. The large side never shuffles, so the join's two exchanges disappear.",
    shuffles: 1, broadcasts: 1, verified: "Spark 4.0.1 · 3/3 checks pass",
    keyApi: "broadcast · join · explain",
    visualMechanics: "Measured from the physical plans: the sort-merge join needs 2 shuffles, the broadcast join needs 0.",
    visual: {
      note: "orders: 200,000 rows · products: 50 rows copied to every executor",
      flow: [
        { df: "orders · 200k", cols: ["product_id", "amount"], rows: [
          ["7", "42"], ["23", "18"], ["7", "31"], ["41", "55"], ["23", "12"]
        ] },
        { df: "products · 50", cols: ["product_id", "category"], rows: [
          ["7", "Books"], ["23", "Toys"], ["41", "Home"]
        ], hi: { 1: "accent" } },
        { op: "broadcast(products)\ncopy to every executor" },
        { df: "joined · 200k", cols: ["product_id", "amount", "category"], rows: [
          ["7", "42", "Books"], ["23", "18", "Toys"], ["7", "31", "Books"], ["41", "55", "Home"], ["23", "12", "Toys"]
        ], hi: { 2: "accent" } },
        { op: "groupBy\nsum" },
        { df: "result", cols: ["category", "revenue"], rows: [["Books", "73"], ["Toys", "30"], ["Home", "55"]] }
      ]
    },
    template:
      'shuffled = orders.join(products, "product_id")\n' +
      '\n' +
      'bcast = orders.join(F.broadcast(products), "product_id")\n' +
      '\n' +
      'result = (bcast.groupBy("category")\n' +
      '               .agg(F.round(F.sum("amount")).alias("revenue")))\n' +
      '\n' +
      'bcast.explain()           # look for BroadcastHashJoin',
    dataTrace: [
      { line: "L1", df: "shuffled", step: "sort-merge join", rows: 200000, note: "both sides hash-shuffled, then sorted" },
      { line: "L3", df: "bcast",    step: "broadcast join",  rows: 200000, note: "50-row table copied to each executor" },
      { line: "L5", df: "result",   step: "groupBy",         rows: 4,      note: "the only shuffle left" }
    ],
    returns: "4 rows · cols: category, revenue",
    whyOptimal: "A shuffle writes, sends and reads the whole big table. Broadcasting sends the small table once per executor, which is far cheaper when it fits in memory (up to hundreds of MB).",
    likelyFollowup: { q: "Why not broadcast a 2 GB table?", a: "The driver collects it and every executor holds a full copy in memory: driver OOM, executor OOM, or a broadcast timeout. Fix skew or bucket instead." },
    triggerSignals: ["Fact table joined to a small dimension", "\"avoid the shuffle\"", "Star schema lookups"],
    commonTraps: ["Broadcasting the large side, or a table that only looks small because its filter has not run yet.", "The left side of a left join cannot be broadcast: Spark broadcasts the right."],
    physicalPlan:
      '*(3) HashAggregate(keys=[category], functions=[sum(amount)])\n' +
      '+- Exchange hashpartitioning(category, 4)\n' +
      '   +- *(2) HashAggregate(keys=[category], functions=[partial_sum(amount)])\n' +
      '      +- *(2) Project [amount, category]\n' +
      '         +- *(2) BroadcastHashJoin [product_id], [product_id], Inner, BuildRight, false\n' +
      '            :- *(2) Filter isnotnull(product_id)\n' +
      '            :  +- *(2) Project [(id % 50) AS product_id, (rand(1) * 100.0) AS amount]\n' +
      '            :     +- *(2) Range (0, 200000, step=1, splits=2)\n' +
      '            +- BroadcastExchange HashedRelationBroadcastMode(List(input[0, bigint, false]),false)\n' +
      '               +- *(1) Filter isnotnull(product_id)\n' +
      '                  +- *(1) Scan ExistingRDD[product_id,category]',
    planNotes: [
      "The small side is collected to the driver, turned into a hash relation and shipped to every executor.",
      "BuildRight: the right (small) side becomes the hash table; the big left side streams through it.",
      "The big side is read in place: no Exchange beneath it.",
      "The only shuffle left is the aggregation's."
    ],
    sql:
      'SELECT /*+ BROADCAST(products) */\n' +
      '       category, ROUND(SUM(amount)) AS revenue\n' +
      'FROM orders JOIN products USING (product_id)\n' +
      'GROUP BY category',
    costModel: [
      { factor: "Broadcast", detail: "Small table x executors in network and in each executor's memory." },
      { factor: "Big side", detail: "Zero shuffle: it is read and probed in place." },
      { factor: "Driver", detail: "Holds the collected small table while building the broadcast." }
    ],
    atScale: [
      { symptom: "Driver OOM", cause: "Broadcasting something that isn't small", fix: "Broadcast only tables of tens to hundreds of MB; prune columns first." },
      { symptom: "Broadcast timeout", cause: "Slow small-side computation", fix: "Materialize/cache it first, or raise spark.sql.broadcastTimeout (300 s default)." },
      { symptom: "Hint ignored", cause: "Unsupported join type on that side, e.g. full outer", fix: "Check explain(); restructure the join." }
    ],
    edgeCases: [
      "autoBroadcastJoinThreshold is 10 MB by default; -1 disables auto broadcast.",
      "Left outer joins can broadcast only the right side.",
      "AQE can switch a sort-merge join to broadcast at runtime when a side turns out small.",
      "Dynamic partition pruning uses the broadcast small side to skip fact partitions."
    ],
    sayIt: "When one side is small I broadcast it: the big table is joined in place with no shuffle. I confirm BroadcastHashJoin in explain(), and I never broadcast something that's only small after a filter that hasn't run yet.",
    followUps: [
      { q: "What is BuildRight vs BuildLeft?", a: "Which side becomes the in-memory hash table. Spark builds on the smaller (or hinted) side that the join type allows." },
      { q: "What is dynamic partition pruning?", a: "When a partitioned fact table joins a filtered dimension, Spark reuses the dimension's keys at runtime to skip fact partitions that cannot match." }
    ]
  };

T["32 · Skew, Salting & AQE"] = {
    number: "32", family: "Performance & Internals",
    grain: "Hash partitioning sends every row of a key to one task, so one hot key means one straggler. Add a random salt to split it, and replicate the other side once per salt value.",
    shuffles: 2, broadcasts: 0, verified: "Spark 4.0.1 · 3/3 checks pass",
    keyApi: "salt · two-stage agg · AQE",
    visualMechanics: "One hot key is one task of about 3,200 rows. Salted into 8 sub-keys it splits into 8 groups of about 400, so 8 tasks share the work.",
    visual: {
      note: "orders: 4,000 rows, 80% one key · biggest task 3185 rows → 425 rows",
      flow: [
        { df: "orders · 4000", cols: ["customer_id", "amount"], rows: [
          ["c1", "5"], ["c1", "8"], ["c1", "3"], ["c1", "6"], ["c2", "7"], ["c3", "4"]
        ], warn: [0, 1, 2, 3] },
        { op: "withColumn\nsalt = rand(7)*8" },
        { df: "salted", cols: ["customer_id", "salt", "amount"], rows: [
          ["c1", "0", "5"], ["c1", "3", "8"], ["c1", "6", "3"], ["c1", "1", "6"], ["c2", "4", "7"], ["c3", "2", "4"]
        ], hi: { 1: "accent" } },
        { op: "groupBy(id,salt)\nthen groupBy(id)" },
        { df: "result · 41", cols: ["customer_id", "rev"], rows: [["c1", "3185"], ["c2", "24"], ["c3", "19"]] }
      ]
    },
    template:
      'N = 8                                              # salt buckets\n' +
      '\n' +
      'salted = orders.withColumn("salt", (F.rand(7) * N).cast("int"))\n' +
      'dim = customers.crossJoin(\n' +
      '     spark.range(N).select(F.col("id").cast("int").alias("salt")))\n' +
      '\n' +
      'joined = salted.join(dim, ["customer_id", "salt"]).drop("salt")\n' +
      '\n' +
      '# skewed groupBy: aggregate twice\n' +
      'partial = (salted.groupBy("customer_id", "salt")\n' +
      '                 .agg(F.sum("amount").alias("s")))\n' +
      'result = partial.groupBy("customer_id").agg(F.sum("s").alias("rev"))\n' +
      '\n' +
      'spark.conf.set("spark.sql.adaptive.enabled", "true")            # AQE\n' +
      'spark.conf.set("spark.sql.adaptive.skewJoin.enabled", "true")',
    dataTrace: [
      { line: "L3",  df: "salted",  step: "add salt",             rows: 4000, note: "0..7 at random per row" },
      { line: "L4",  df: "dim",     step: "replicate",            rows: 328,  note: "41 x 8 = 328 rows" },
      { line: "L7",  df: "joined",  step: "join on key + salt",   rows: 4000, note: "hot key spread over 8 tasks" },
      { line: "L10", df: "partial", step: "stage 1",              rows: 304,  note: "sum per (key, salt)" },
      { line: "L12", df: "result",  step: "stage 2",              rows: 41,   note: "sum the 8 partials per key" }
    ],
    returns: "41 rows · cols: customer_id, rev",
    whyOptimal: "The job is as slow as its biggest task. Salting turns one task of size H into N tasks of size H/N, at the cost of replicating the small side N times and a second, tiny aggregation.",
    likelyFollowup: { q: "Can AQE fix this alone?", a: "Often, for joins: skewJoin splits partitions larger than 5x the median and over 256 MB. It does not fix skewed groupBy or window partitions, so salt those." },
    triggerSignals: ["One task runs far longer than the rest", "\"null or default key dominates\"", "Spill and OOM on a single executor"],
    commonTraps: ["Salting with rand() unseeded can give different results when a stage retries.", "If the hot key is null, filter it out and handle it separately: it never matches in a join anyway."],
    physicalPlan:
      'AdaptiveSparkPlan isFinalPlan=false\n' +
      '+- HashAggregate(keys=[customer_id], functions=[sum(s)])\n' +
      '   +- Exchange hashpartitioning(customer_id, 4)\n' +
      '      +- HashAggregate(keys=[customer_id], functions=[partial_sum(s)])\n' +
      '         +- HashAggregate(keys=[customer_id, salt], functions=[sum(amount)])\n' +
      '            +- Exchange hashpartitioning(customer_id, salt, 4)\n' +
      '               +- HashAggregate(keys=[customer_id, salt], functions=[partial_sum(amount)])\n' +
      '                  +- Project [customer_id, amount, cast((rand(7) * 8.0) as int) AS salt]\n' +
      '                     +- Scan ExistingRDD[customer_id,amount]',
    planNotes: [
      "AQE is on: this is the initial plan, re-optimized at runtime using real shuffle statistics.",
      "Stage 1 aggregates by (key, salt): the hot key is spread over 8 groups.",
      "Shuffled on the salted key: balanced tasks.",
      "Stage 2 merges at most 8 partials per key: tiny."
    ],
    sql:
      'SELECT customer_id, SUM(s) AS rev\n' +
      'FROM (\n' +
      '  SELECT customer_id, salt, SUM(amount) AS s           -- stage 1\n' +
      '  FROM (SELECT *, CAST(rand(7) * 8 AS INT) AS salt FROM orders)\n' +
      '  GROUP BY customer_id, salt)\n' +
      'GROUP BY customer_id                                   -- stage 2',
    costModel: [
      { factor: "Salted join", detail: "Small side replicated N times." },
      { factor: "Salted aggregation", detail: "A second, small aggregation to merge the partials." },
      { factor: "AQE skew join", detail: "Automatic split of partitions above 5x median and 256 MB." }
    ],
    atScale: [
      { symptom: "One task 100x slower than the median", cause: "Hot key (often null or 'unknown')", fix: "Filter null keys out; salt, or let AQE split the join." },
      { symptom: "Executor OOM with huge spill in one task", cause: "Skewed aggregation or window", fix: "Two-stage salted aggregation; AQE does not fix aggregations." },
      { symptom: "Different results on retry", cause: "Unseeded rand() for the salt", fix: "Seed it, or derive the salt from a hash of another column." }
    ],
    edgeCases: [
      "Salting only works for algebraic aggregates (sum, count, max), not exact distinct counts.",
      "Too many salts waste replication of the small side.",
      "In the Spark UI, compare max vs median task duration and shuffle read.",
      "AQE skew handling covers sort-merge joins, not windows or aggregations."
    ],
    sayIt: "I find skew by comparing max and median task metrics in the Spark UI. For joins I let AQE split skewed partitions; for aggregations I salt into a two-stage aggregate, seeded so retries are deterministic.",
    followUps: [
      { q: "What does AQE do at runtime?", a: "Re-plans after each shuffle with real sizes: coalesces small partitions, splits skewed join partitions, and can switch a sort-merge join to a broadcast join." },
      { q: "How do you salt a join?", a: "Add salt 0..N-1 at random to the big side, replicate the small side once per salt, and join on (key, salt)." }
    ]
  };

T["33 · Partitioning & File Layout"] = {
    number: "33", family: "Performance & Internals",
    grain: "partitionBy on write creates one folder per value, so a filter on that column reads only matching folders. Repartition first so each folder gets a few large files, not hundreds of tiny ones.",
    shuffles: 0, broadcasts: 0, verified: "Spark 4.0.1 · 2/2 checks pass",
    keyApi: "partitionBy · coalesce · repartition",
    visualMechanics: "24 folders written, 1 folder read: the filter on year and month never opens the other 23.",
    visual: {
      note: "sales: 1,200 rows, 2 years x 12 months → 24 folders, 1 read",
      flow: [
        { df: "sales · 1200", cols: ["customer_id", "amount", "year", "month"], rows: [
          ["c1", "42", "2024", "3"], ["c2", "18", "2024", "3"], ["c3", "55", "2023", "7"], ["c4", "12", "2024", "1"]
        ] },
        { op: "repartition\n.write.partitionBy(year,month)" },
        { df: "on disk · 24 folders", cols: ["folder", "files"], rows: [
          ["year=2023/month=7", "1"], ["year=2024/month=1", "1"], ["year=2024/month=3", "1"], ["…21 more", "…"]
        ], hi: { 0: "accent" } },
        { op: "filter year=2024\n& month=3 · prune" },
        { df: "q · 50", cols: ["customer_id", "amount", "year", "month"], rows: [
          ["c1", "42", "2024", "3"], ["c2", "18", "2024", "3"]
        ] }
      ]
    },
    template:
      '(sales.repartition("year", "month")                   # 1 task per folder\n' +
      '      .write.partitionBy("year", "month")\n' +
      '      .mode("overwrite").parquet(path))\n' +
      '\n' +
      'q = (spark.read.parquet(path)\n' +
      '          .filter((F.col("year") == 2024) & (F.col("month") == 3)))\n' +
      '\n' +
      'fewer = sales.coalesce(2)                 # narrow: merges, no shuffle\n' +
      'even = sales.repartition(8, "customer_id") # wide: full shuffle\n' +
      '\n' +
      'result = q',
    dataTrace: [
      { line: "L1", df: "repartition", step: "shuffle by keys",   rows: 1200, note: "a folder's rows meet in one task" },
      { line: "L2", df: "partitionBy", step: "write",             rows: 1200, note: "year=/month= folders, 24 of them" },
      { line: "L5", df: "q",           step: "partition filter",  rows: 50,   note: "prune to one folder" },
      { line: "L8", df: "fewer",       step: "coalesce(2)",       rows: 1200, note: "2 partitions, no shuffle" },
      { line: "L9", df: "even",        step: "repartition(8)",    rows: 1200, note: "8 partitions, shuffled" }
    ],
    returns: "50 rows · cols: customer_id, amount, year, month",
    whyOptimal: "Pruning skips I/O: unlisted folders are never opened. Fewer, larger files (128 MB to 1 GB) cut listing and task overhead. Partition only on low-cardinality columns that queries filter on.",
    likelyFollowup: { q: "Too many small files already in a Delta table?", a: "Run OPTIMIZE (bin-packing compaction), and ZORDER BY or liquid clustering on frequent filter columns for data skipping inside files." },
    triggerSignals: ["\"read only March 2024\"", "Thousands of small output files", "Slow writes, slow listing"],
    commonTraps: ["Partitioning by a high-cardinality column (user_id, timestamp) creates millions of folders.", "coalesce(1) on a big DataFrame funnels the whole upstream stage into one task: use repartition(1) if needed."],
    physicalPlan:
      '*(1) ColumnarToRow\n' +
      '+- FileScan parquet [customer_id,amount,year,month] Batched: true, DataFilters: [],\n' +
      '     PartitionFilters: [isnotnull(year), isnotnull(month), (year = 2024), (month = 3)],\n' +
      '     PushedFilters: [], Format: Parquet, ReadSchema: struct<customer_id:string,amount:double>',
    planNotes: [
      "The scan lists only matching year=/month= folders (PartitionFilters), and reads only the selected columns.",
      "PartitionFilters: isnotnull(year), isnotnull(month), year = 2024, month = 3.",
      "Skipped folders cost nothing: they are never listed or opened.",
      "Partition columns live in the folder names, not inside the files."
    ],
    sql:
      '-- write: CREATE TABLE sales_p USING parquet\n' +
      '--        PARTITIONED BY (year, month) AS SELECT * FROM sales\n' +
      'SELECT *\n' +
      'FROM parquet.`/data/sales`\n' +
      'WHERE year = 2024 AND month = 3             -- prunes to one folder',
    costModel: [
      { factor: "Partition pruning", detail: "Skipped folders cost nothing: never listed or opened." },
      { factor: "Small files", detail: "Each file adds open and scheduling overhead (4 MB openCostInBytes)." },
      { factor: "Read split size", detail: "spark.sql.files.maxPartitionBytes (128 MB) sets input task size." }
    ],
    atScale: [
      { symptom: "Millions of tiny files", cause: "Partitioning by a high-cardinality column", fix: "Partition by low-cardinality filters (date); cluster within files instead." },
      { symptom: "Every task writes to every folder", cause: "partitionBy without repartition", fix: "repartition(partition cols) before the write." },
      { symptom: "Single slow write task", cause: "coalesce(1) on a big DataFrame", fix: "repartition(n), then compact with OPTIMIZE." }
    ],
    edgeCases: [
      "coalesce(n) merges partitions without a shuffle; repartition(n) shuffles evenly.",
      "Partition columns live in folder names, not inside the files.",
      "Delta adds data skipping from per-file statistics, Z-ordering and liquid clustering.",
      "Dynamic partition overwrite replaces only partitions present in the write."
    ],
    sayIt: "I partition on low-cardinality columns that queries filter on, repartition by them before writing so each folder gets a few large files, and confirm PartitionFilters in the plan.",
    followUps: [
      { q: "Partition pruning vs predicate pushdown?", a: "Pruning skips whole directories using partition values; pushdown sends filters into the Parquet reader, which skips row groups by min/max statistics." },
      { q: "Z-order vs partitioning?", a: "Partitioning splits data into folders by exact value; Z-order co-locates related values inside files so data skipping works on several high-cardinality columns." }
    ]
  };

T["34 · Read the Plan & Cache"] = {
    number: "34", family: "Performance & Internals",
    grain: "Every action re-runs the whole lineage. Read explain() bottom-up and count Exchange nodes (shuffles). Cache a DataFrame only if two or more actions reuse it.",
    shuffles: 3, broadcasts: 0, verified: "Spark 4.0.1 · 1/1 checks pass",
    keyApi: "explain · cache · unpersist",
    visualMechanics: "The executed plan, read bottom-up: three exchanges, and the filter already sits below the join.",
    visual: {
      note: "orders: 20,000 · customers: 500 · 3 exchanges, filter pushed below the join",
      flow: [
        { df: "orders · 20k", cols: ["customer_id", "amount"], rows: [
          ["12", "250"], ["12", "40"], ["7", "310"], ["3", "80"], ["7", "150"]
        ], drop: [1, 3] },
        { df: "customers · 500", cols: ["customer_id", "region"], rows: [
          ["12", "West"], ["7", "East"], ["3", "West"]
        ] },
        { op: "join + filter\n>100 (pushed below)" },
        { df: "joined", cols: ["customer_id", "amount", "region"], rows: [
          ["12", "250", "West"], ["7", "310", "East"], ["7", "150", "East"]
        ], hi: { 2: "accent" } },
        { op: "groupBy region\nsum" },
        { df: "result", cols: ["region", "rev"], rows: [["East", "460"], ["West", "250"]] }
      ]
    },
    template:
      'q = (orders.join(customers, "customer_id")\n' +
      '            .filter(F.col("amount") > 100)\n' +
      '            .groupBy("region")\n' +
      '            .agg(F.sum("amount").alias("rev")))\n' +
      '\n' +
      'q.explain("formatted")                 # read bottom-up\n' +
      '\n' +
      'summary = q.cache()                    # lazy: marks only\n' +
      'summary.count()                        # action 1: computes + fills cache\n' +
      'summary.show()                         # action 2: reads InMemoryRelation\n' +
      'summary.unpersist()\n' +
      '\n' +
      'result = q',
    dataTrace: [
      { line: "L1", df: "q",       step: "join",    rows: 20000, note: "orders joins customers on customer_id" },
      { line: "L2", df: "q",       step: "filter",  rows: 13267, note: "amount > 100, Catalyst pushes it below the join" },
      { line: "L3", df: "q",       step: "groupBy", rows: 4,     note: "sum(amount) per region, the final shuffle" },
      { line: "L8", df: "summary", step: "cache",   rows: 4,     note: "lazy: marks only, nothing computed yet" },
      { line: "L9", df: "summary", step: "count",   rows: 4,     note: "action 1 computes and fills the cache" }
    ],
    returns: "4 rows · cols: region, rev",
    whyOptimal: "Counting exchanges tells you the real cost before running anything. Caching is a trade: memory, plus a materialization job, in exchange for skipping recomputation. It only pays off when a DataFrame is reused.",
    likelyFollowup: { q: "A filter after a UDF or after an aggregation?", a: "Catalyst cannot push it through a Python UDF or below an aggregate on a non-grouping column. Move those filters earlier by hand, before the join." },
    triggerSignals: ["\"why is this slow?\"", "Same DataFrame used by count, show and write", "Predict the partition count / output"],
    commonTraps: ["df.cache() followed by a single action wastes memory, and a cache on a DataFrame later changed by withColumn is not reused by the new plan.", "After a groupBy the partition count is spark.sql.shuffle.partitions (default 200) unless AQE coalesces it."],
    physicalPlan:
      '*(6) HashAggregate(keys=[region], functions=[sum(amount)])\n' +
      '+- Exchange hashpartitioning(region, 4)\n' +
      '   +- *(5) HashAggregate(keys=[region], functions=[partial_sum(amount)])\n' +
      '      +- *(5) Project [amount, region]\n' +
      '         +- *(5) SortMergeJoin [customer_id], [customer_id], Inner\n' +
      '            :- *(2) Sort [customer_id], false, 0\n' +
      '            :  +- Exchange hashpartitioning(customer_id, 4)\n' +
      '            :     +- *(1) Project [(id % 500) AS customer_id, cast((id % 300) as double) AS amount]\n' +
      '            :        +- *(1) Filter ((cast((id % 300) as double) > 100.0) AND isnotnull((id % 500)))\n' +
      '            :           +- *(1) Range (0, 20000, step=1, splits=2)\n' +
      '            +- *(4) Sort [customer_id], false, 0\n' +
      '               +- Exchange hashpartitioning(customer_id, 4)\n' +
      '                  +- *(3) Project [id AS customer_id, concat(r, cast((id % 4) as string)) AS region]\n' +
      '                     +- *(3) Range (0, 500, step=1, splits=2)',
    planNotes: [
      "The filter written after the join was pushed below it, onto the scan side.",
      "Shuffle 1: the left side of the sort-merge join.",
      "Shuffle 2 (the right side) feeds the merge.",
      "Shuffle 3: the aggregation, after partial_sum."
    ],
    sql:
      'EXPLAIN FORMATTED\n' +
      'SELECT region, SUM(amount) AS rev\n' +
      'FROM orders JOIN customers USING (customer_id)\n' +
      'WHERE amount > 100 GROUP BY region;\n' +
      'CACHE TABLE summary AS                       -- eager, unlike df.cache()\n' +
      'SELECT region, SUM(amount) AS rev\n' +
      'FROM orders JOIN customers USING (customer_id)\n' +
      'WHERE amount > 100 GROUP BY region;\n' +
      'SELECT * FROM summary;\n' +
      'UNCACHE TABLE summary',
    costModel: [
      { factor: "Each Exchange", detail: "A stage boundary: write, transfer and read every crossing row." },
      { factor: "cache()", detail: "Memory (spilling to disk) + one materialization job." },
      { factor: "Recomputation", detail: "Every action re-runs the lineage unless cached." }
    ],
    atScale: [
      { symptom: "Same expensive DataFrame computed 3 times", cause: "Three actions, no persist()", fix: "persist() before the first action, unpersist() after the last." },
      { symptom: "Cached data evicted", cause: "Storage memory full", fix: "Cache less, or use MEMORY_AND_DISK / DISK_ONLY." },
      { symptom: "Can't tell where time goes", cause: "Reading code instead of plans", fix: "Read explain('formatted') and the SQL tab of the Spark UI." }
    ],
    edgeCases: [
      "cache() is lazy; CACHE TABLE in SQL is eager.",
      "A new transformation on a cached DataFrame creates a plan that can still read the cache, but only for the cached part.",
      "*(n) marks whole-stage codegen; operators without it (e.g. Python UDFs) break the fused stage.",
      "AdaptiveSparkPlan isFinalPlan=false means AQE may still change the plan."
    ],
    sayIt: "I read explain() bottom-up and count Exchange nodes to estimate cost before running. I cache only what two or more actions reuse, and release it after.",
    followUps: [
      { q: "What are the stages of Catalyst?", a: "Parse, analyze (resolve names and types), optimize (rule-based rewrites like pushdown and pruning), then physical planning with strategy selection, and finally code generation." },
      { q: "Job, stage, task?", a: "An action triggers a job; the job splits into stages at shuffle boundaries; each stage runs one task per partition." }
    ]
  };

T["35 · UDFs, pandas UDFs & RDDs"] = {
    number: "35", family: "Performance & Internals",
    grain: "A Python UDF is a black box: every row crosses to a Python worker and Catalyst cannot optimize through it. Prefer native functions, then pandas_udf (Arrow batches), then a row UDF.",
    shuffles: 0, broadcasts: 0, verified: "Spark 4.0.1 · 4/4 checks pass",
    keyApi: "when · pandas_udf · reduceByKey",
    visualMechanics: "Same logic, same answer on 3,000,000 rows: the row-at-a-time Python UDF is about 16x slower than the native when().",
    visual: {
      note: "3,000,000 rows, local[2]: row UDF ~1.14 s vs native ~0.07 s",
      flow: [
        { df: "employees · 3M", cols: ["name", "salary"], rows: [
          ["Asha", "165000"], ["Ravi", "128000"], ["Mei", "null"]
        ] },
        { op: "band_udf(salary)\nrow-by-row → Python" },
        { df: "via_udf · ~1.14 s", cols: ["name", "via_udf"], rows: [
          ["Asha", "High"], ["Ravi", "Low"], ["Mei", "null"]
        ], warn: [2] },
        { op: "F.when(...)\nnative, in JVM" },
        { df: "via_native · ~0.07 s", cols: ["name", "via_native", "log10"], rows: [
          ["Asha", "High", "5.22"], ["Ravi", "Low", "5.11"], ["Mei", "null", "null"]
        ], hi: { 1: "accent" } }
      ]
    },
    template:
      '@F.udf("string")\n' +
      'def band_udf(s):                       # UDFs get raw None\n' +
      '    if s is None:\n' +
      '        return None\n' +
      '    return "High" if s >= 150000 else "Low"\n' +
      '\n' +
      '@F.pandas_udf("double")\n' +
      'def log_pay(s: pd.Series) -> pd.Series:  # one Arrow batch at a time\n' +
      '    return np.log10(s)\n' +
      '\n' +
      'native = F.when(F.col("salary") >= 150000, "High").otherwise("Low")\n' +
      '\n' +
      'result = employees.select("name",\n' +
      '    band_udf("salary").alias("via_udf"),\n' +
      '    F.when(F.col("salary").isNotNull(), native).alias("via_native"),\n' +
      '    F.round(log_pay("salary"), 2).alias("log10"))\n' +
      '\n' +
      'words = (sc.parallelize(lines).flatMap(str.split)\n' +
      '           .map(lambda w: (w, 1)).reduceByKey(lambda a, b: a + b))',
    dataTrace: [
      { line: "L2",  df: "via_udf",    step: "row UDF",     rows: 3, note: "BatchEvalPython: rows pickled to Python, ~1.14 s on 3M" },
      { line: "L8",  df: "log10",      step: "pandas UDF",  rows: 3, note: "ArrowEvalPython: Arrow batches, vectorized" },
      { line: "L11", df: "via_native", step: "native expr", rows: 3, note: "stays in JVM codegen, ~0.07 s on 3M" },
      { line: "L18", df: "words",      step: "reduceByKey", rows: 3, note: "RDD: combines per partition before the shuffle" }
    ],
    returns: "3 rows · cols: name, via_udf, via_native, log10",
    whyOptimal: "Native expressions run in compiled JVM code with no serialization. A row UDF pickles every row to Python and back; a pandas UDF amortizes that over Arrow batches. Native code can also be pushed down and reordered by Catalyst.",
    likelyFollowup: { q: "A dictionary lookup inside a UDF?", a: "Broadcast the dict once with sc.broadcast(d) and read bc.value in the UDF, or better: turn it into a DataFrame and broadcast-join it." },
    triggerSignals: ["\"write a UDF\" (then offer the native one)", "Custom logic, external Python library", "RDD word count, mapPartitions setup"],
    commonTraps: ["collect() to loop over rows in the driver pulls all the data to one machine, and groupByKey ships every value across the network.", "A UDF in a filter blocks predicate pushdown into Parquet."],
    physicalPlan:
      '*(2) Project [name, pythonUDF0 AS via_udf, CASE WHEN isnotnull(salary) THEN CASE WHEN (salary >= 150000) THEN High ELSE Low END END AS via_native, round(pythonUDF1, 2) AS log10]\n' +
      '+- ArrowEvalPython [log_pay(salary)], [pythonUDF1], 200\n' +
      '   +- BatchEvalPython [band_udf(salary)], [pythonUDF0]\n' +
      '      +- *(1) Scan ExistingRDD[name,salary]',
    planNotes: [
      "Row UDF: rows are pickled in batches to a Python worker, evaluated one call per row (BatchEvalPython).",
      "pandas UDF: column batches move via Arrow and run vectorized in pandas (ArrowEvalPython).",
      "The native version is a plain expression inside the generated code.",
      "Each Python eval node breaks whole-stage codegen; the native branch stays fused."
    ],
    sql:
      '-- Python UDFs must be registered first:\n' +
      "-- spark.udf.register('band_udf', band_udf)\n" +
      'SELECT name, salary,\n' +
      '       band_udf(salary) AS via_udf,                      -- Python\n' +
      "       CASE WHEN salary >= 150000 THEN 'High'\n" +
      "            WHEN salary IS NOT NULL THEN 'Low' END AS via_native\n" +
      'FROM employees',
    costModel: [
      { factor: "Row UDF", detail: "Serialization both ways per row + Python call overhead." },
      { factor: "pandas UDF", detail: "Per-batch transfer (10,000 rows per Arrow batch by default)." },
      { factor: "Native", detail: "Compiled JVM code; can be pushed down and reordered." }
    ],
    atScale: [
      { symptom: "UDF stage 10-20x slower", cause: "Row-at-a-time Python", fix: "Rewrite with when / built-ins, or a pandas_udf." },
      { symptom: "Predicate not pushed to Parquet", cause: "Filter on a UDF result", fix: "Express the predicate natively." },
      { symptom: "Driver OOM", cause: "collect() to loop in Python", fix: "Column expressions, foreachBatch, or write then read." }
    ],
    edgeCases: [
      "UDFs receive None for null; guard it.",
      "Declare the return type exactly: a mismatch returns null silently.",
      "A pandas_udf sees one batch, not the whole column: no global statistics.",
      "RDD reduceByKey combines per partition; groupByKey ships every value."
    ],
    sayIt: "Native expressions first, pandas_udf when I truly need Python, row UDFs last. I can see the cost in the plan as BatchEvalPython or ArrowEvalPython nodes.",
    followUps: [
      { q: "Why is a UDF an optimization barrier?", a: "Catalyst can't see inside it, so it cannot push filters through it, prune columns it uses, or constant-fold it." },
      { q: "When would you still use RDDs?", a: "For low-level control (mapPartitions with expensive per-partition setup, custom partitioners), or legacy code. DataFrames are faster for anything relational." }
    ]
  };

  // <<<VIZMAP_START>>>
  // Attach an interactive visualization (window.PYVIZ.build) to each pattern.
  var M = {};
  M["01 · Select, Filter & Derive"] = {
    vizType: "shuffleStages",
    vizData: { ops: [
      { t: "employees  (7 rows)", kind: "source", note: "Each file split becomes a partition; the chain is lazy until the final action." },
      { t: '.filter(salary > 100000)', kind: "narrow", note: "Narrow: each partition drops low-salary rows in place, no network." },
      { t: '.filter(dept.isin("Eng","DS"))', kind: "narrow", note: "Narrow: fused with the first filter into one predicate, still per-partition." },
      { t: '.withColumn("bonus_pay", ...).withColumn("band", when...)', kind: "narrow", note: "Narrow: adds columns inside the same codegen stage; no shuffle." },
      { t: '.orderBy(salary.desc())', kind: "wide", note: "Wide: a range-partition Exchange shuffles rows to sort globally — the only stage boundary." },
      { t: ".show()", kind: "action", note: "Action: submits the job that runs the whole chain." }
    ] }
  };
  
  M["02 · Nulls & Null-Aware Counts"] = {
    vizType: "shuffleStages",
    vizData: { ops: [
      { t: "df  (5 rows, 4 nulls)", kind: "source", note: "Each file split becomes a partition; nothing runs until an action." },
      { t: '.agg(count("*"), count("salary"), countDistinct("dept"), avg, ...)', kind: "wide", note: "Wide: a final aggregate shuffles partial counts together to profile every column in one pass." },
      { t: '.dropna(subset=["emp_id"])', kind: "narrow", note: "Narrow: compiles to atleastnnonnulls(1, emp_id), a per-partition filter." },
      { t: '.fillna({"salary": 0, "dept": "Unknown"})', kind: "narrow", note: "Narrow: just coalesce(col, default) per column, applied in place." },
      { t: ".show()", kind: "action", note: "Action: submits the job." }
    ] }
  };
  
  M["03 · Explicit Schema & Bad Records"] = {
    vizType: "shuffleStages",
    vizData: { ops: [
      { t: 'spark.read.schema(...).option("mode","PERMISSIVE").csv(path)', kind: "source", note: "Each CSV line is parsed once against the declared schema — no inference job runs." },
      { t: '.filter(_corrupt_record.isNull()).drop("_corrupt_record")', kind: "narrow", note: "Narrow: good rows kept per-partition, no network." },
      { t: '.filter(_corrupt_record.isNotNull())', kind: "narrow", note: "Narrow: bad rows routed to quarantine per-partition." },
      { t: "good.write / bad.write", kind: "action", note: "Action: executors write their partitions in parallel." }
    ] }
  };
  
  M["04 · Strings & Regex"] = {
    vizType: "shuffleStages",
    vizData: { ops: [
      { t: "users  (3 rows)", kind: "source", note: "Each file split becomes a partition; the chain is lazy." },
      { t: '.withColumn("name", initcap(trim(regexp_replace(...))))', kind: "narrow", note: "Narrow: one native column expression evaluated per row, in the JVM." },
      { t: '.withColumn("first"/"last", split(name, " "))', kind: "narrow", note: "Narrow: reuses the name column computed in the same pass." },
      { t: '.withColumn("domain", regexp_extract(email, ...)).withColumn("valid", email.rlike(...))', kind: "narrow", note: "Narrow: regex extract and test, still per-partition." },
      { t: '.withColumn("phone", regexp_replace(phone, ...)).drop(...)', kind: "narrow", note: "Narrow: Catalyst collapses all 7 exprs into two Projects — no shuffle anywhere." },
      { t: ".show()", kind: "action", note: "Action: submits the job." }
    ] }
  };
  
  M["05 · Arrays, JSON & Explode"] = {
    vizType: "shuffleStages",
    vizData: { ops: [
      { t: "raw  (3 JSON strings)", kind: "source", note: "Each file split becomes a partition; the chain is lazy." },
      { t: '.withColumn("j", from_json("payload", schema))', kind: "narrow", note: "Narrow: each string parsed to a struct in place, no network." },
      { t: 'explode("j.items")', kind: "narrow", note: "Narrow: the generator emits one row per array element in the same partition; empty arrays drop." },
      { t: '.groupBy("sku").agg(sum("qty"))', kind: "wide", note: "Wide: a hash Exchange shuffles rows by sku to total units — the first stage boundary." },
      { t: '.orderBy(desc("units"))', kind: "wide", note: "Wide: a range-partition shuffle to sort the totals globally." },
      { t: ".show()", kind: "action", note: "Action: submits the job." }
    ] }
  };
  M["06 · GroupBy + Aggregate"] = {
    vizType: "shuffleStages",
    vizData: { ops: [
      { t: "spark.read.parquet(orders)", kind: "source", note: "8 orders across 2 partitions become the read; each file split starts a map task." },
      { t: ".groupBy('customer_id')", kind: "narrow", note: "Still narrow: declaring the grouping key does not move data by itself." },
      { t: ".agg(sum, count, avg, min, max, max_by)", kind: "wide", note: "Wide: a partial HashAggregate pre-sums each partition's own keys, then an Exchange shuffles only one partial row per key per partition (5 rows, not 8)." },
      { t: "  → final HashAggregate", kind: "wide", note: "Phase 2 merges the partials on the reduce side into one row per customer." },
      { t: ".orderBy(F.desc('revenue'))", kind: "wide", note: "Wide: a second, small range-partition shuffle sorts the 3 aggregated rows globally." },
      { t: ".show()", kind: "action", note: "Action: submits the job that runs the whole chain." }
    ] }
  };
  
  M["07 · Filter on Aggregates"] = {
    vizType: "execOrder",
    vizData: {
      stages: [
        { key:"from",   sql:"FROM / JOIN", spark:"spark.read / .join()",       note:"Read the orders rows." },
        { key:"where",  sql:"WHERE",       spark:".filter() / .where()",       note:"amount >= 60 drops individual rows before grouping — c3's 50 order is gone here, shrinking the shuffle." },
        { key:"group",  sql:"GROUP BY",    spark:".groupBy().agg()",           note:"Collapse the survivors into one row per customer: n_orders, spend, avg_amt." },
        { key:"having", sql:"HAVING",      spark:".filter() (post-agg)",       note:"Keep groups where the aggregate passes: n_orders >= 3 OR spend > 500 — this is the point of the pattern." },
        { key:"select", sql:"SELECT",      spark:".select() / .withColumn()",  note:"Project customer_id and the three aggregates." },
        { key:"order",  sql:"ORDER BY",    spark:".orderBy()",                 note:"Sort the result; can use SELECT aliases." },
        { key:"limit",  sql:"LIMIT",       spark:".limit()",                   note:"Keep the final N rows." }
      ],
      sqlWritten: ["select","from","where","group","having","order","limit"]
    }
  };
  
  M["08 · Dates: Parse & Bucket"] = {
    vizType: "shuffleStages",
    vizData: { ops: [
      { t: "spark.read(raw)  # 7 dd/MM/yyyy strings", kind: "source", note: "Seven dated order strings become the read, one partition per split." },
      { t: ".withColumn('d', to_date('order_dt','dd/MM/yyyy'))", kind: "narrow", note: "Narrow: each string parses in place with the explicit pattern — no data moves." },
      { t: ".withColumn('month', date_trunc('month','d'))", kind: "narrow", note: "Narrow: truncation to the month bucket is a per-row expression, still no shuffle." },
      { t: ".groupBy('month').agg(sum, countDistinct, count)", kind: "wide", note: "Wide: an Exchange shuffles rows by month; countDistinct(customer_id) adds an extra (month, customer) shuffle to dedupe before counting." },
      { t: ".orderBy('month')", kind: "wide", note: "Wide: a range-partition shuffle to sort the 3 month buckets globally." },
      { t: ".show()", kind: "action", note: "Action: submits the job." }
    ] }
  };
  
  M["09 · Percentiles & Outliers"] = {
    vizType: "memorySpill",
    vizData: { heapGB: 4, reservedGB: 0.3, execGB: 2.2, userGB: 1.5, maxGB: 6 }
  };
  
  M["10 · Pivot & Conditional Aggregation"] = {
    vizType: "shuffleStages",
    vizData: { ops: [
      { t: "spark.read(sales)  # 6 long rows", kind: "source", note: "Six (product, month, amount) rows become the read." },
      { t: ".groupBy('product')", kind: "narrow", note: "Narrow: naming the row key does not move data yet." },
      { t: ".pivot('month', ['Jan','Feb','Mar'])", kind: "wide", note: "Wide: first a two-phase aggregate by (product, month) with its own Exchange — giving the value list skips the extra job that discovers distinct months." },
      { t: ".agg(F.sum('amount'))  # pivotfirst", kind: "wide", note: "Wide: a second shuffle gathers each product's month slots into one wide row; B's missing February cell is null, not 0." },
      { t: ".agg(sum(when(...)), count_if(...))", kind: "wide", note: "The conditional aggregation — sum(when(month=='Jan', amount)) and count_if — is the same groupBy-with-conditional-aggregate by hand, one shuffle." },
      { t: ".show()", kind: "action", note: "Action: submits the job." }
    ] }
  };
  M["12 · Anti, Semi & the NOT IN Trap"] = {
    vizType: "setOps",
    vizData: {
      a: ["c1", "c2", "c3", "c4"],
      b: ["c1", "c3", "c9"]
    }
  };
  
  M["13 · Self Joins: Managers & Pairs"] = {
    vizType: "joinStrategy",
    vizData: {
      threshold: 10,
      big: "employees e",
      bigSize: "300 MB",
      small: "employees m",
      executors: 3,
      maxSize: 64,
      startSize: 6
    }
  };
  
  M["14 · Hierarchies: Iterative Joins"] = {
    vizType: "shuffleStages",
    vizData: {
      ops: [
        { t: "spark.read(employees)", kind: "source", note: "Each file split becomes a partition; the read starts the job." },
        { t: ".filter(manager_id.isNull())", kind: "narrow", note: "Narrow: pick the roots per partition in place, no network." },
        { t: "loop 1: .join(frontier, 'manager_id')", kind: "wide", note: "Wide: an Exchange shuffles both sides by manager_id to find level-1 children." },
        { t: "loop 2: .join(frontier, 'manager_id')", kind: "wide", note: "Wide: the next iteration is another full shuffle by manager_id — one per level of depth." },
        { t: ".unionByName(level, kids)", kind: "narrow", note: "Narrow: stack each level's rows onto the result; no data moves." },
        { t: ".join(employees, 'emp_id')", kind: "wide", note: "Wide: a final shuffle by emp_id attaches each person's name." }
      ]
    }
  };
  
  M["15 · As-Of & Range Joins"] = {
    vizType: "joinStrategy",
    vizData: {
      threshold: 10,
      big: "trades",
      bigSize: "800 MB",
      small: "prices",
      executors: 3,
      maxSize: 64,
      startSize: 5
    }
  };
  M["16 · Running Totals & Share of Total"] = {
    vizType: "windowFrame",
    vizData: {
      partLabel: "customer_id",
      ordLabel: "order_date",
      valLabel: "amount",
      rows: [
        { part: "c1", ord: "2024-01-03", val: 120 },
        { part: "c1", ord: "2024-01-04", val: 80 },
        { part: "c1", ord: "2024-01-09", val: 200 },
        { part: "c2", ord: "2024-01-04", val: 300 },
        { part: "c2", ord: "2024-02-01", val: 450 }
      ],
      frames: [
        { key: "running", label: "Running total", desc: "rowsBetween(unboundedPreceding, currentRow): sum each order and every earlier order in the customer's partition.", start: "unboundedPreceding", end: "currentRow" },
        { key: "share", label: "Share of total", desc: "rowsBetween(unboundedPreceding, unboundedFollowing): the whole-partition total each row's amount is divided by for percent of total.", start: "unboundedPreceding", end: "unboundedFollowing" }
      ]
    }
  };
  
  M["17 · Lag / Lead Deltas"] = {
    vizType: "windowFrame",
    vizData: {
      partLabel: "customer_id",
      ordLabel: "order_date",
      valLabel: "amount",
      rows: [
        { part: "c1", ord: "2024-01-03", val: 120 },
        { part: "c1", ord: "2024-01-09", val: 80 },
        { part: "c1", ord: "2024-02-02", val: 200 },
        { part: "c2", ord: "2024-01-04", val: 300 },
        { part: "c2", ord: "2024-03-01", val: 450 }
      ],
      frames: [
        { key: "lag", label: "lag Δ (prev → current)", desc: "rowsBetween(-1, 0): the previous order and this one — the pair F.lag(amount) subtracts for the month-over-month delta. The first row has no previous row, so lag is null.", start: -1, end: "currentRow" },
        { key: "lead", label: "lead Δ (current → next)", desc: "rowsBetween(0, 1): this order and the next — the pair F.lead(amount) uses looking forward. The last row has no next row, so lead is null.", start: "currentRow", end: 1 },
        { key: "moving", label: "moving ±1", desc: "rowsBetween(-1, 1): the previous, current, and next order — a sliding 3-row neighbourhood that never leaves the customer's partition.", start: -1, end: 1 }
      ]
    }
  };
  
  M["18 · Ranking & Top-N per Group"] = {
    vizType: "windowFrame",
    vizData: {
      partLabel: "dept",
      ordLabel: "salary (desc)",
      valLabel: "salary",
      topN: 2,
      rows: [
        { part: "Eng", ord: "Asha", val: 165000 },
        { part: "Eng", ord: "Ravi", val: 128000 },
        { part: "Eng", ord: "Kai", val: 128000 },
        { part: "Eng", ord: "Tom", val: 95000 },
        { part: "DS", ord: "Mei", val: 142000 },
        { part: "DS", ord: "Lena", val: 121000 },
        { part: "DS", ord: "Zoe", val: 90000 }
      ],
      frames: [
        { key: "rank", label: "Rank over partition", desc: "rowsBetween(unboundedPreceding, unboundedFollowing): row_number / rank / dense_rank number the whole partition, sorted by salary descending.", start: "unboundedPreceding", end: "unboundedFollowing" },
        { key: "topn", label: "Top-N cut (N=2)", desc: "Keep dense_rank <= 2 within each dept; everything below the cut is dropped. Ties at rank 2 are kept together.", start: "unboundedPreceding", end: "unboundedFollowing" }
      ]
    }
  };
  
  M["19 · Dedup: Keep the Latest"] = {
    vizType: "windowFrame",
    vizData: {
      partLabel: "customer_id",
      ordLabel: "updated_at (desc)",
      valLabel: "txn_id",
      rows: [
        { part: "c1", ord: "03-01 10:00", val: 7 },
        { part: "c1", ord: "03-01 10:00", val: 4 },
        { part: "c1", ord: "01-01 09:00", val: 1 },
        { part: "c3", ord: "01-05 12:00", val: 5 },
        { part: "c3", ord: "01-05 12:00", val: 3 }
      ],
      frames: [
        { key: "latest", label: "Newest first, keep rn=1", desc: "rowsBetween(unboundedPreceding, unboundedFollowing): order each key's rows by updated_at desc with txn_id as a tie-breaker, then keep row_number = 1 — the latest record.", start: "unboundedPreceding", end: "unboundedFollowing" }
      ]
    }
  };
  
  M["20 · Rolling Time Windows"] = {
    vizType: "windowFrame",
    vizData: {
      partLabel: "store",
      ordLabel: "day",
      valLabel: "amt",
      rows: [
        { part: "s1", ord: "01-01", val: 10 },
        { part: "s1", ord: "01-02", val: 20 },
        { part: "s1", ord: "01-04", val: 30 },
        { part: "s1", ord: "01-08", val: 40 },
        { part: "s2", ord: "01-01", val: 15 },
        { part: "s2", ord: "01-03", val: 25 },
        { part: "s2", ord: "01-05", val: 35 }
      ],
      frames: [
        { key: "rolling", label: "Trailing rolling window", desc: "rowsBetween(-2, 0): this row plus the two before it in the store's partition — a bounded moving sum / average that slides down the series.", start: -2, end: 0 },
        { key: "whole", label: "Whole group", desc: "rowsBetween(unboundedPreceding, unboundedFollowing): the full-partition total, for comparison with the bounded rolling frame.", start: "unboundedPreceding", end: "unboundedFollowing" }
      ]
    }
  };
  M["21 · Gaps & Islands"] = {
    vizType: "windowFrame",
    vizData: {
      partLabel: "user",
      ordLabel: "login date",
      valLabel: "day of month",
      rows: [
        { part: "u1", ord: "Jan 01", val: 1 },
        { part: "u1", ord: "Jan 02", val: 2 },
        { part: "u1", ord: "Jan 03", val: 3 },
        { part: "u1", ord: "Jan 05", val: 5 },
        { part: "u1", ord: "Jan 06", val: 6 },
        { part: "u2", ord: "Jan 01", val: 1 },
        { part: "u2", ord: "Jan 03", val: 3 },
        { part: "u2", ord: "Jan 04", val: 4 }
      ],
      frames: [
        { key: "lag", label: "Previous day — lag(-1)", desc: "rowsBetween(-1, 0): compare each day with the one before; a jump of more than one day opens a new island.", start: -1, end: 0 },
        { key: "island", label: "Running island id", desc: "rowsBetween(unboundedPreceding, currentRow): a running sum of the gap flags labels every streak, so one groupBy measures them all.", start: "unboundedPreceding", end: "currentRow" }
      ]
    }
  };
  
  M["22 · N Consecutive Increases"] = {
    vizType: "windowFrame",
    vizData: {
      partLabel: "customer_id",
      ordLabel: "order_date",
      valLabel: "amount",
      rows: [
        { part: "c1", ord: "Jan 03", val: 100 },
        { part: "c1", ord: "Jan 10", val: 120 },
        { part: "c1", ord: "Jan 22", val: 150 },
        { part: "c3", ord: "Feb 05", val: 20 },
        { part: "c3", ord: "Feb 11", val: 15 },
        { part: "c3", ord: "Feb 20", val: 40 }
      ],
      frames: [
        { key: "lag", label: "Previous amount — lag(-1)", desc: "rowsBetween(-1, 0): compare each amount with the one before to test amount > prev.", start: -1, end: 0 },
        { key: "lastN", label: "Last 3 rows", desc: "rowsBetween(-2, 0): the current amount and its two predecessors; all rising means a 3-increase run (c1 qualifies, c3's 20 to 15 drop breaks it).", start: -2, end: 0 }
      ]
    }
  };
  
  M["23 · Sessionization"] = {
    vizType: "windowFrame",
    vizData: {
      partLabel: "user",
      ordLabel: "event time",
      valLabel: "minute of day",
      rows: [
        { part: "u1", ord: "09:00", val: 540 },
        { part: "u1", ord: "09:10", val: 550 },
        { part: "u1", ord: "09:25", val: 565 },
        { part: "u1", ord: "11:00", val: 660 },
        { part: "u2", ord: "08:15", val: 495 },
        { part: "u2", ord: "08:40", val: 520 },
        { part: "u2", ord: "09:00", val: 540 }
      ],
      frames: [
        { key: "lag", label: "Previous event — lag(-1)", desc: "rowsBetween(-1, 0): the gap from the previous event; over 30 minutes flags a new session boundary.", start: -1, end: 0 },
        { key: "span", label: "Whole partition", desc: "rowsBetween(unboundedPreceding, unboundedFollowing): the user's full ordered stream, over which a running sum of start flags assigns each session id.", start: "unboundedPreceding", end: "unboundedFollowing" }
      ]
    }
  };
  
  M["24 · Cohort Retention"] = {
    vizType: "shuffleStages",
    vizData: {
      ops: [
        { t: "spark.read.parquet(events)", kind: "source", note: "Each file split becomes a partition; the read starts stage 1." },
        { t: ".groupBy('user').agg(F.min('d'))", kind: "wide", note: "Wide: a shuffle by user to find each user's first-touch day — the cohort anchor." },
        { t: ".join(first, 'user')", kind: "wide", note: "Wide: a shuffle by user to attach every event to its signup day." },
        { t: ".withColumn('day_n', datediff(d, signup)).withColumn('cohort', date_format(signup, 'yyyy-MM'))", kind: "narrow", note: "Narrow: days-since and cohort month computed in place, no network." },
        { t: ".groupBy('cohort').agg(countDistinct(user), ret(1), ret(7), ret(30))", kind: "wide", note: "Wide: a shuffle by cohort month; Expand fans each row out once per distinct aggregate before the merge." },
        { t: ".orderBy('cohort')", kind: "wide", note: "Wide: a range-partition shuffle to sort the cohorts." },
        { t: ".show()", kind: "action", note: "Action: submits the job." }
      ]
    }
  };
  
  M["25 · Funnels & First / Nth Events"] = {
    vizType: "windowFrame",
    vizData: {
      partLabel: "user",
      ordLabel: "purchase date",
      valLabel: "day of year",
      rows: [
        { part: "u1", ord: "Jan 03", val: 3 },
        { part: "u1", ord: "Jan 08", val: 8 },
        { part: "u1", ord: "Feb 01", val: 32 },
        { part: "u2", ord: "Jan 25", val: 25 },
        { part: "u2", ord: "Mar 01", val: 61 }
      ],
      frames: [
        { key: "rownum", label: "Running position — row_number()", desc: "rowsBetween(unboundedPreceding, currentRow) ordered by date: the running position numbers each purchase, so k = 1 is the first event and k = 2 the second.", start: "unboundedPreceding", end: "currentRow" },
        { key: "group", label: "Whole partition", desc: "rowsBetween(unboundedPreceding, unboundedFollowing): the user's full ordered event list, from which min(when(k = n)) pivots each milestone into its own column.", start: "unboundedPreceding", end: "unboundedFollowing" }
      ]
    }
  };
  M["26 · MERGE Upsert & CDC Apply"] = {
    vizType: "joinStrategy",
    vizData: {
      threshold: 10,
      big: "target",
      bigSize: "500 MB",
      small: "changes",
      executors: 3,
      maxSize: 64,
      startSize: 6
    }
  };
  
  M["27 · SCD Type 2 History"] = {
    vizType: "joinStrategy",
    vizData: {
      threshold: 10,
      big: "dim",
      bigSize: "400 MB",
      small: "staged",
      executors: 3,
      maxSize: 64,
      startSize: 5
    }
  };
  
  M["28 · Snapshot Diff & Change Detection"] = {
    vizType: "setOps",
    vizData: {
      a: [1, 2, 3],
      b: [1, 2, 4]
    }
  };
  
  M["29 · Streaming: Watermarks"] = {
    vizType: "windowFrame",
    vizData: {
      partLabel: "user",
      ordLabel: "event time",
      valLabel: "events",
      rows: [
        { part: "u1", ord: "10:01", val: 1 },
        { part: "u1", ord: "10:03", val: 1 },
        { part: "u1", ord: "10:21", val: 1 },
        { part: "u2", ord: "10:07", val: 1 },
        { part: "u2", ord: "10:33", val: 1 }
      ],
      frames: [
        { key: "window", label: "Event-time window (5 min)", desc: "window('ts','5 minutes'): events are bucketed into fixed 5-minute event-time windows. This bucket is the aggregation grain, finalized and evicted once the watermark passes its end — a later event for it is dropped.", start: "unboundedPreceding", end: "currentRow" },
        { key: "group", label: "Whole stream (per user)", desc: "rowsBetween(unboundedPreceding, unboundedFollowing): every event ever seen for the user. Without a watermark this state never evicts and memory grows without bound.", start: "unboundedPreceding", end: "unboundedFollowing" }
      ]
    }
  };
  
  M["30 · Idempotent Writes & Recovery"] = {
    vizType: "partitionOps",
    vizData: {
      input: [128, 128, 96, 32],
      keys: ["event_date"]
    }
  };
  M["31 · Broadcast Joins"] = {
    vizType: "joinStrategy",
    vizData: {
      threshold: 10,
      big: "orders",
      bigSize: "500 MB",
      small: "products",
      executors: 3,
      maxSize: 64,
      startSize: 3
    }
  };
  
  M["32 · Skew, Salting & AQE"] = {
    vizType: "dataSkew",
    vizData: {
      partitions: 6,
      base: [6, 7, 6, 8, 7, 6],
      hot: 48,
      hotPartition: 2,
      hotKey: "c1",
      maxSalt: 8
    }
  };
  
  M["33 · Partitioning & File Layout"] = {
    vizType: "partitionOps",
    vizData: {
      input: [128, 128, 128, 40, 4, 4],
      keys: ["year", "month"]
    }
  };
  
  M["34 · Read the Plan & Cache"] = {
    vizType: "catalyst",
    vizData: {
      hint: "Press <b>▶ Optimize</b> to watch Catalyst rewrite the plan — then toggle a Python UDF to see pushdown hit a wall.",
      written: [
        { t: "scan orders", detail: "all columns", why: "As written, the scan reads every column of every row." },
        { t: "scan customers", detail: "all columns", why: "Nothing has told it which columns matter yet." },
        { t: "join on customer_id", detail: "", why: "The join processes every row from both sides." },
        { t: "select region, amount, name", detail: "", why: "Projection after the join, so the join already did extra work." },
        { t: "filter amount > 100", detail: "runs last ⤵", why: "Every row was read and joined before most got thrown away." }
      ],
      optimized: [
        { t: "scan orders", detail: "3 cols · amount>100 ⤵", changed: true, why: "Column pruning + predicate pushdown at the scan." },
        { t: "scan customers", detail: "customer_id, name, region", changed: true, why: "Column pruning: other columns never read." },
        { t: "join on customer_id", detail: "far fewer rows", changed: true, why: "The filter ran first, so the join sees a fraction of the rows." },
        { t: "select region, amount, name", detail: "", why: "The final projection — now cheap." }
      ],
      steps: [
        { title: "Column pruning", caption: "Spark reads only the columns you use.", w: [0, 1], o: [0, 1] },
        { title: "Predicate pushdown", caption: "The filter moves into the orders scan.", w: [4], o: [0] },
        { title: "Smaller join", caption: "Rows filtered and columns pruned first, so the join is cheaper.", w: [2], o: [2] }
      ],
      done: "Same result, cheaper plan. Call explain() to see PushedFilters and pruned columns."
    }
  };
  
  M["35 · UDFs, pandas UDFs & RDDs"] = {
    vizType: "clusterRun",
    vizData: {
      executors: 3,
      ops: [
        { key: "read", label: "spark.read.parquet(...)", where: "executors", caption: "Each executor reads its splits as partitions." },
        { key: "pyudf", label: ".withColumn('x', py_udf(col))", where: "executors", warn: true, caption: "A Python UDF ships every row to a Python worker and back — row by row, no codegen." },
        { key: "pandas", label: ".withColumn('x', pandas_udf(col))", where: "executors", caption: "A pandas UDF crosses the boundary in Arrow batches — far fewer round-trips." },
        { key: "native", label: ".withColumn('x', F.native(col))", where: "executors", caption: "A native column expression stays in the JVM with codegen — fastest." },
        { key: "write", label: ".write.parquet(...)", where: "executors", caption: "Action: executors write their partitions in parallel." }
      ]
    }
  };
  Object.keys(M).forEach(function (k) {
    if (T[k]) { T[k].vizType = M[k].vizType; T[k].vizData = M[k].vizData; }
  });
  // <<<VIZMAP_END>>>

  // <<<ENRICH_START>>>
  // Teaching scaffolds added to each record: an annotated template
  // (templateNotes: code snippet -> why), a worked example on real values
  // (workedExample), and a wrong-vs-right pitfall (pitfall).
  var EN = {};
  EN["17 · Lag / Lead Deltas"] = {
    templateNotes: [
      { code: 'Window.partitionBy("customer_id").orderBy("order_date")', note: "One window: each customer's rows grouped together, sorted by date. Every lag/lead below reuses it." },
      { code: 'F.lag("amount").over(w)', note: "Reads amount from the row one position back in this customer's date order — the previous order." },
      { code: 'F.lead("amount").over(w)', note: "The mirror of lag: the next order's amount." },
      { code: 'F.col("amount") - prev', note: "Current − previous = the delta. On a customer's first row prev is null, so delta is null." },
      { code: 'F.datediff("order_date", F.lag("order_date").over(w))', note: "Days since the previous order — lag works on dates too, not just numbers." }
    ],
    workedExample: {
      cols: ["customer_id", "order_date", "amount", "prev_amt", "delta", "gap_days"],
      rows: [
        ["c1", "Jan 03", "120", "— (first row)", "—", "—"],
        ["c1", "Jan 09", "80", "120", "80 − 120 = −40", "6"],
        ["c1", "Feb 02", "200", "80", "200 − 80 = +120", "24"],
        ["c2", "Jan 04", "300", "— (new customer)", "—", "—"]
      ],
      note: "Follow c1's Jan 09 row: lag reaches back to Jan 03 and reads 120 into prev_amt, so delta = 80 − 120 = −40 and gap_days = 6. When the partition flips to c2, lag has nothing to look back to, so prev_amt resets to null — the delta never leaks across customers."
    },
    pitfall: {
      bad: 'w = Window.orderBy("order_date")   # no partitionBy!\nresult = orders.withColumn("prev_amt", F.lag("amount").over(w))',
      badNote: "With no partitionBy the window spans ALL customers, so c2's first order reads c1's last order as its \"previous\" — deltas compare unrelated people. It also funnels every row into one task.",
      fix: 'w = Window.partitionBy("customer_id").orderBy("order_date")\nresult = orders.withColumn("prev_amt", F.lag("amount").over(w))',
      fixNote: "partitionBy keeps each customer's lag inside their own rows, and the first row of every customer correctly gets null."
    }
  };
  // <<<ENRICH_INSERT>>>
  // ----- family 1 -----
  EN["01 · Select, Filter & Derive"] = {
    templateNotes: [
      { code: 'rich = employees.filter(F.col("salary") > 100000)', note: "Narrows employees to salary > 100k first — filtering early means every later step moves fewer rows. Returns a new DataFrame; employees is untouched." },
      { code: 'target = rich.filter(F.col("dept").isin("Eng", "DS"))', note: "Second filter keeps only the Eng and DS departments, so Ines (Sales, 104000) survives the salary cut but is dropped here." },
      { code: 'F.round(F.col("salary") * 1.10)', note: "Derives bonus_pay as 110% of salary with withColumn — a native column expression, so Spark can push and optimise it (no Python UDF)." },
      { code: 'F.when(F.col("salary") >= 150000, "High").when(F.col("salary") >= 125000, "Medium").otherwise("Low")', note: "Chained when/otherwise reads top-down: the first threshold that matches wins, so order matters — 150k is tested before 125k. otherwise catches everything below 125k as Low." },
      { code: 'result = (banded.select("name", "dept", "salary", "band").orderBy(F.col("salary").desc()))', note: "Projects the 4 report columns and sorts descending by salary — a wide, range-shuffle step, run last on the already-narrowed 4 rows." },
      { code: 'result.show()      # the only line that runs a job', note: "Everything above is lazy and builds a plan; show() is the action that finally triggers the whole chain to execute." }
    ],
    workedExample: {
      cols: ["name", "dept", "salary", "> 100k?", "in Eng/DS?", "band"],
      rows: [
        ["Asha", "Eng", "165000", "kept", "kept", "165000 >= 150000 -> High"],
        ["Mei", "DS", "142000", "kept", "kept", "142000 >= 125000 -> Medium"],
        ["Lena", "DS", "121000", "kept", "kept", "< 125000 -> Low"],
        ["Tom", "Eng", "95000", "dropped (<= 100k)", "—", "—"],
        ["Ines", "Sales", "104000", "kept", "dropped (Sales)", "—"]
      ],
      note: "Follow Lena: 121000 passes the > 100k filter and DS passes the isin filter, so she reaches the band step; 121000 fails both >= 150000 and >= 125000, so otherwise tags her Low. The two filters trim 7 input rows to 4 before the orderBy ever runs, and Ines shows the subtlety — she clears the salary cut but Sales is not in (Eng, DS), so she is gone by line 2." },
    pitfall: {
      bad: 'paid.withColumn("bonus_pay", F.round(F.col("salary") * 1.10))   # result not captured\nresult = paid.select("name", "bonus_pay")   # KeyError: no bonus_pay',
      badNote: "DataFrames are immutable, so withColumn returns a NEW frame; ignoring its return value leaves paid unchanged and bonus_pay simply never exists on the next line.",
      fix: 'paid = paid.withColumn("bonus_pay", F.round(F.col("salary") * 1.10))\nresult = paid.select("name", "bonus_pay")',
      fixNote: "Reassigning (or chaining) captures the new frame so bonus_pay is actually present downstream." }
  };
  
  EN["02 · Nulls & Null-Aware Counts"] = {
    templateNotes: [
      { code: 'F.count("*").alias("rows")', note: "count(*) counts every row regardless of nulls — the raw row total (5 here), the denominator you compare the others against." },
      { code: 'F.count("salary").alias("sal_non_null")', note: "count(col) SKIPS nulls, so this is how many rows actually have a salary (3 of 5) — the gap from rows is your null count." },
      { code: 'F.avg("salary").alias("avg_skip")', note: "avg divides the salary sum by the NON-NULL count (sum/3), so nulls are ignored, not treated as zero." },
      { code: '(F.sum(F.coalesce("salary", F.lit(0))) / F.count("*")).alias("avg_as_0")', note: "coalesce turns null salaries into 0, then divides by the full row count (5) — the mean when you decide missing means zero. Deliberately different from avg_skip." },
      { code: 'df.dropna(subset=["emp_id"])', note: "Drops only rows whose emp_id is null (the unusable key), keeping rows that are null in other columns." },
      { code: '.fillna({"salary": 0, "dept": "Unknown"})', note: "Fills remaining nulls per column: numeric salary -> 0, string dept -> \"Unknown\". fillna skips columns whose type does not match the value." }
    ],
    workedExample: {
      cols: ["metric", "how it is computed", "value"],
      rows: [
        ["rows", "count(*) counts all 5 rows", "5"],
        ["sal_non_null", "count(salary) skips 2 null salaries", "3"],
        ["depts", "countDistinct(dept): Eng, DS (null ignored)", "2"],
        ["avg_skip", "avg(salary) = (100+200+300)/3", "200"],
        ["avg_as_0", "sum(coalesce)/count(*) = 600/5", "120"]
      ],
      note: "The same salaries (100, 200, 300 plus two nulls) give two different means: avg_skip divides 600 by the 3 non-null rows -> 200, while avg_as_0 coalesces the nulls to 0 and divides 600 by all 5 rows -> 120. That 200-vs-120 split is the whole lesson: 'average salary' is ambiguous until you decide what a null means." },
    pitfall: {
      bad: 'missing = df.filter(F.col("dept") == None)   # always empty\nprint(missing.count())   # -> 0, even though a dept IS null',
      badNote: "col == None compares against null, which evaluates to null (never true), so the filter matches nothing and silently reports 0 missing depts when there really is one.",
      fix: 'missing = df.filter(F.col("dept").isNull())\nprint(missing.count())   # -> 1',
      fixNote: "isNull() is the null-aware test Spark actually evaluates to true for a null, so the real missing row is found." }
  };
  
  EN["03 · Explicit Schema & Bad Records"] = {
    templateNotes: [
      { code: 'schema = ("id INT, amount DOUBLE, order_date DATE, _corrupt_record STRING")', note: "Declares the schema by hand instead of inferring it — _corrupt_record MUST be in it as a STRING, or Spark has nowhere to park the raw text of a bad line." },
      { code: '.option("mode", "PERMISSIVE")', note: "PERMISSIVE keeps every line: fields that fail to parse become null and the original raw line is copied into _corrupt_record, instead of aborting the job (FAILFAST) or silently dropping rows (DROPMALFORMED)." },
      { code: '.option("columnNameOfCorruptRecord", "_corrupt_record")', note: "Tells the reader which schema column receives the raw text of unparseable lines — must match the STRING column named in the schema." },
      { code: '.schema(schema).csv(path).cache()', note: "Applies the explicit schema while reading the CSV; cache() pins the parse result so the good/bad split below does not re-read and re-parse the file twice." },
      { code: 'good = (raw.filter(F.col("_corrupt_record").isNull()).drop("_corrupt_record"))', note: "Clean rows are exactly those where _corrupt_record is null; dropping the column gives a tidy frame of the 3 good records." },
      { code: 'bad = raw.filter(F.col("_corrupt_record").isNotNull())', note: "The complement — rows that failed to parse — kept for a quarantine table instead of being thrown away." }
    ],
    workedExample: {
      cols: ["id", "amount", "order_date", "_corrupt_record", "goes to"],
      rows: [
        ["1", "120.5", "2024-01-03", "— (null)", "good"],
        ["2", "— (null)", "2024-01-04", "2,abc,2024-01-04", "bad: amount 'abc' not DOUBLE"],
        ["3", "80", "2024-01-05", "— (null)", "good"],
        ["4", "95", "— (null)", "4,95,not-a-date", "bad: 'not-a-date' not DATE"],
        ["5", "60", "2024-01-07", "— (null)", "good"]
      ],
      note: "Row 2 has amount 'abc' which cannot become a DOUBLE: PERMISSIVE nulls that field AND stuffs the whole raw line '2,abc,2024-01-04' into _corrupt_record, so the isNotNull filter routes it to the quarantine. Rows 1, 3, 5 parse cleanly, keep _corrupt_record null, and land in good — 5 input lines split 3 good / 2 bad with nothing lost." },
    pitfall: {
      bad: 'raw = spark.read.option("mode", "FAILFAST").schema(schema).csv(path)\ngood = raw   # job aborts at the first bad line, row 2',
      badNote: "FAILFAST throws the moment it hits row 2's un-parseable amount, so the entire job dies on one bad record and the 3 good rows are never produced.",
      fix: 'raw = (spark.read.option("mode", "PERMISSIVE")\n          .option("columnNameOfCorruptRecord", "_corrupt_record")\n          .schema(schema).csv(path))\ngood = raw.filter(F.col("_corrupt_record").isNull())',
      fixNote: "PERMISSIVE plus a corrupt-record column lets the job finish, keeping good rows and quarantining the bad ones instead of crashing." }
  };
  
  EN["04 · Strings & Regex"] = {
    templateNotes: [
      { code: 'F.initcap(F.trim(F.regexp_replace("raw_name", r"\\s+", " ")))', note: "Reads inside-out: regexp_replace collapses runs of whitespace to a single space, trim strips the ends, initcap capitalises each word — so 'asha RAO' becomes 'Asha Rao'." },
      { code: 'F.split("name", " ").getItem(0)', note: "Splits the cleaned name on space and takes element 0 — the first name. getItem/[] are 0-based." },
      { code: 'F.element_at(F.split("name", " "), -1)', note: "element_at with -1 grabs the LAST token as the surname; element_at is 1-based and accepts negatives, unlike getItem." },
      { code: 'F.regexp_extract("email", r"@([\\w.-]+)$", 1)', note: "Captures group 1 — everything after @ to end-of-string — as the domain. On no match it returns an EMPTY STRING, not null." },
      { code: 'F.col("email").rlike(r"^[\\w.+-]+@[\\w-]+\\.[\\w.]+$")', note: "rlike returns a boolean: does the whole email match a user@host.tld shape? 'ravi.kumar#mail' has no @ so it is false." },
      { code: 'F.regexp_replace("phone", r"\\d(?=\\d{4})", "*")', note: "Masks every digit that still has 4 digits after it (lookahead), leaving the last four visible: '9876543210' -> '*****3210'." }
    ],
    workedExample: {
      cols: ["raw_name", "name", "first", "last", "domain", "valid"],
      rows: [
        ["asha RAO", "Asha Rao", "Asha", "Rao", "corp.io", "true"],
        ["ravi kumar", "Ravi Kumar", "Ravi", "Kumar", "(empty) no @", "false"],
        ["MEI lin", "Mei Lin", "Mei", "Lin", "data.org", "true"]
      ],
      note: "Follow row 2 'ravi.kumar#mail': rlike finds no @host.tld, so valid = false, AND regexp_extract finds no @-group, so domain comes back as '' (empty string), not null. That empty-string-on-no-match is the trap — a null check would miss the bad email, so you test domain == '' instead." },
    pitfall: {
      bad: 'result = users.withColumn("domain", F.regexp_extract("email", r"@([\\w.-]+)$", 1))\nbad_emails = result.filter(F.col("domain").isNull())   # -> 0 rows',
      badNote: "regexp_extract returns '' not null when nothing matches, so isNull() never fires and 'ravi.kumar#mail' is wrongly counted as having a valid domain.",
      fix: 'bad_emails = result.filter(F.col("domain") == "")   # -> 1 row\n# or: F.when(F.col("domain") == "", None).otherwise(F.col("domain"))',
      fixNote: "Testing against the empty string (or nullif-ing it first) correctly catches the no-match rows." }
  };
  
  EN["05 · Arrays, JSON & Explode"] = {
    templateNotes: [
      { code: 'schema = ("customer STRING, items ARRAY<STRUCT<sku: STRING, qty: INT>>")', note: "A DDL-string schema describing the JSON shape: a customer plus an array of {sku, qty} structs — from_json needs this to know how to parse." },
      { code: 'parsed = raw.withColumn("j", F.from_json("payload", schema))', note: "Turns each JSON payload STRING into a typed struct column j; on malformed JSON from_json returns null rather than throwing." },
      { code: 'F.explode("j.items").alias("it")', note: "Explodes the items array to ONE ROW PER ELEMENT — order 1 with items [A, B] becomes two rows. Each element is the struct it. Empty/null arrays are DROPPED here." },
      { code: 'flat = lines.select("order_id", "customer", "it.sku", "it.qty")', note: "Reaches into the exploded struct with dots to lift sku and qty into plain top-level columns ready for grouping." },
      { code: 'result = (flat.groupBy("sku").agg(F.sum("qty").alias("units")).orderBy(F.desc("units")))', note: "Now that each item is its own row, a normal groupBy sums qty per sku and sorts by units descending — a shuffle by sku." }
    ],
    workedExample: {
      cols: ["order_id", "customer", "items", "after explode -> (sku, qty)", "sku total"],
      rows: [
        ["1", "c1", "[A:2, B:1]", "(A,2) and (B,1)  -> 2 rows", "—"],
        ["2", "c2", "[A:5]", "(A,5)  -> 1 row", "—"],
        ["3", "c3", "[]  empty", "dropped by explode", "—"],
        ["A", "—", "—", "2 + 5", "units = 7"],
        ["B", "—", "—", "1", "units = 1"]
      ],
      note: "Order 1's two-element array becomes two rows (A,2) and (B,1), order 2 adds (A,5); grouping by sku then sums A's 2 + 5 = 7 and B's 1. Order 3's empty [] array is silently DROPPED by explode, so c3 vanishes entirely — if you needed to keep it you would use explode_outer." },
    pitfall: {
      bad: 'lines = parsed.select("order_id", F.explode("j.items").alias("it"))\n# order 3 (empty items) disappears, so its order_id is lost from the output',
      badNote: "explode discards rows whose array is null or empty, so order 3 with [] is dropped and any count of 'orders seen' is silently short by one.",
      fix: 'lines = parsed.select("order_id", F.explode_outer("j.items").alias("it"))\n# order 3 is kept with it = null',
      fixNote: "explode_outer emits a row with a null element for empty/null arrays, so no order is lost." }
  };

  // ----- family 2 -----
  EN["06 · GroupBy + Aggregate"] = {
    templateNotes: [
      { code: 'orders.groupBy("customer_id")', note: "Collapses many order rows per customer into exactly one output row per customer_id — the key everything below is computed over." },
      { code: 'F.sum("amount").alias("revenue")', note: "Totals the amount column within each customer's group; c1's four orders become one revenue number." },
      { code: 'F.count("*").alias("orders")', note: "Counts rows in the group (every order), unlike count(\"amount\") which would skip null amounts." },
      { code: 'F.round(F.avg("amount"), 2).alias("aov")', note: "Average order value per customer; avg ignores nulls, so the divisor is the non-null amount count." },
      { code: 'F.max_by("order_id", "amount").alias("top_order")', note: "Returns the order_id of the row with the largest amount in the group — picks a companion column, not the max amount itself." },
      { code: '.orderBy(F.desc("revenue"))', note: "Sorts the already-small per-customer result so the biggest spender (c2) lands on top." }
    ],
    workedExample: {
      cols: ["customer_id", "revenue", "orders", "aov", "top_order"],
      rows: [
        ["c2", "300+450 = 750", "2", "750/2 = 375", "106 (amt 450)"],
        ["c1", "120+80+200+90 = 490", "4", "490/4 = 122.5", "104 (amt 200)"],
        ["c3", "50+75 = 125", "2", "125/2 = 62.5", "108 (amt 75)"]
      ],
      note: "Follow c1: its four orders (120, 80, 200, 90) collapse into one row — revenue = 490, orders = 4, aov = 490/4 = 122.5. max_by scans only c1's rows for the largest amount (200) and returns that row's order_id, 104, not the amount. Every metric is produced from one shuffle, so c1's rows are read a single time."
    },
    pitfall: {
      bad: 'revenue = orders.groupBy("customer_id").agg(F.sum("amount").alias("revenue"))\ncounts  = orders.groupBy("customer_id").agg(F.count("*").alias("orders"))\nresult  = revenue.join(counts, "customer_id")   # two groupBys + a join',
      badNote: "Each groupBy shuffles all of orders by customer_id again, and the join adds a third exchange — three passes over the data for metrics that could share one.",
      fix: 'result = orders.groupBy("customer_id").agg(\n    F.sum("amount").alias("revenue"),\n    F.count("*").alias("orders"))',
      fixNote: "A single agg() computes every metric in one shuffle, so orders is grouped by customer_id just once."
    }
  };
  
  EN["07 · Filter on Aggregates"] = {
    templateNotes: [
      { code: '.filter(F.col("amount") >= 60)                      # WHERE', note: "A row filter applied BEFORE grouping — c3's 50 order is dropped before any group forms, so it never reaches the sum." },
      { code: '.groupBy("customer_id")', note: "Forms one group per customer from the rows that survived the WHERE." },
      { code: 'F.count("*").alias("n_orders"), F.sum("amount").alias("spend")', note: "The aggregated columns n_orders and spend are what the HAVING step will test." },
      { code: 'per_cust.filter((F.col("n_orders") >= 3) | (F.col("spend") > 500))', note: "This is HAVING: a filter on the agg's OUTPUT columns, after grouping — the OR keeps a group that clears either threshold." }
    ],
    workedExample: {
      cols: ["customer_id", "n_orders", "spend", "avg_amt", "kept?"],
      rows: [
        ["c1", "4", "120+80+200+90 = 490", "122.5", "kept (n_orders 4 ≥ 3)"],
        ["c2", "2", "300+450 = 750", "375", "kept (spend 750 > 500)"],
        ["c3", "1", "75", "75", "dropped (n 1, spend 75 — fails both)"]
      ],
      note: "Follow c3: its 50 order is removed by the WHERE (amount ≥ 60) before grouping, so c3's group is built from the single 75 order — n_orders = 1, spend = 75. At the HAVING step it clears neither n_orders ≥ 3 nor spend > 500, so c3 is dropped. c2 has only 2 orders but spend 750 > 500, so the OR still keeps it."
    },
    pitfall: {
      bad: '# wanted: customers whose TOTAL spend > 500\nresult = (orders.filter(F.col("amount") > 500)\n    .groupBy("customer_id").agg(F.sum("amount").alias("spend")))',
      badNote: "Putting the 500 test in WHERE keeps only individual orders over 500 before grouping, so c2 (orders 300 and 450, total 750) is thrown away — this finds big single orders, not big spenders.",
      fix: 'result = (orders.groupBy("customer_id")\n    .agg(F.sum("amount").alias("spend"))\n    .filter(F.col("spend") > 500))',
      fixNote: "Grouping first and then filtering on spend tests each customer's total, so c2's 300+450 = 750 correctly qualifies."
    }
  };
  
  EN["08 · Dates: Parse & Bucket"] = {
    templateNotes: [
      { code: 'F.to_date("order_dt", "dd/MM/yyyy")', note: "Parses order_dt day-first, so \"03/01/2024\" becomes 2024-01-03 (Jan 3), not March 1 — the explicit pattern is what disambiguates it." },
      { code: 'F.date_trunc("month", "d").cast("date")', note: "Snaps each date down to the first of its month; the cast to date drops the 00:00:00 timestamp so the bucket key is clean." },
      { code: 'F.countDistinct("customer_id").alias("buyers")', note: "Counts unique buyers in the month, which is different from count(*) orders — a repeat buyer is one buyer, many orders." },
      { code: 'F.date_sub(F.lit("2024-03-02"), 30)', note: "Anchor date minus 30 days, giving the lower bound for the last-30-days filter in recent." }
    ],
    workedExample: {
      cols: ["order_dt", "d (parsed)", "month (bucket)", "amount"],
      rows: [
        ["03/01/2024", "2024-01-03", "2024-01-01", "120"],
        ["04/01/2024", "2024-01-04", "2024-01-01", "300"],
        ["09/01/2024", "2024-01-09", "2024-01-01", "200"],
        ["01/02/2024", "2024-02-01", "2024-02-01", "450"]
      ],
      note: "Follow \"03/01/2024\": with pattern dd/MM/yyyy it parses to 2024-01-03 (Jan 3) — read month-first it would wrongly be March 1. date_trunc then snaps it to 2024-01-01, so it lands in the January bucket alongside 04/01 and 09/01; their amounts sum to 120+300+200 = 620 for the month, from 2 distinct buyers."
    },
    pitfall: {
      bad: '# input is day-first, but the pattern says month-first\ntyped = raw.withColumn("d", F.to_date("order_dt", "MM/dd/yyyy"))\n# "03/01/2024" -> wrong March 1; "15/02/2024" has no 15th month',
      badNote: "With MM/dd/yyyy the day-first strings are misread — \"03/01/2024\" becomes March 1 instead of Jan 3 — and \"15/02/2024\" has no month 15, which throws under Spark 4 ANSI mode instead of returning null.",
      fix: 'typed = raw.withColumn("d", F.try_to_date("order_dt", "dd/MM/yyyy"))',
      fixNote: "The dd/MM/yyyy pattern matches the day-first input, and try_to_date returns null instead of crashing on any stray bad string so you can audit it."
    }
  };
  
  EN["09 · Percentiles & Outliers"] = {
    templateNotes: [
      { code: 'F.percentile("ms", 0.25).alias("q1")', note: "Exact 25th percentile per svc; exactness means the whole group's ms values are held in memory during the aggregate." },
      { code: 'F.percentile_approx("ms", 0.95, 10000).alias("p95")', note: "Approximate p95 with a bounded sketch — the 10000 is the accuracy/error budget, so memory stays flat on huge groups." },
      { code: 'F.col("q3") + 1.5 * (F.col("q3") - F.col("q1"))', note: "Tukey upper fence: q3 plus 1.5×IQR, where IQR is q3 − q1 — the threshold above which a value counts as an outlier." },
      { code: 'lat.join(fences.select("svc", "p50", "hi"), "svc")', note: "Joins the per-service fence back onto every raw row so each row can be compared to its own group's threshold." },
      { code: 'F.col("ms") > F.col("hi")', note: "Flags a row as an outlier only against its own svc's fence, never another service's." }
    ],
    workedExample: {
      cols: ["svc", "ms", "q1", "q3", "hi", "outlier"],
      rows: [
        ["api", "14", "13.75", "19", "26.88", "14 > 26.88 → false"],
        ["api", "95", "13.75", "19", "26.88", "95 > 26.88 → true"],
        ["db", "41", "40.25", "43.5", "48.38", "41 > 48.38 → false"],
        ["db", "43", "40.25", "43.5", "48.38", "43 > 48.38 → false"]
      ],
      note: "For svc = api, q1 = 13.75 and q3 = 19, so the fence hi = 19 + 1.5·(19 − 13.75) = 26.88. The join stamps that fence on every api row: the 95 ms row sits above it (95 > 26.88 → outlier) while 14 ms does not. db rows are tested against db's own fence (48.38), never api's — joining on svc keeps each group's threshold separate."
    },
    pitfall: {
      bad: '# exact percentile collects every value of each group in memory\nqs = lat.groupBy("svc").agg(F.percentile("ms", 0.95).alias("p95"))\n# a svc with 500M rows can OOM the task',
      badNote: "percentile is exact, so one hot svc's entire list of ms values must fit inside a single task's memory — a high-cardinality group spills to disk or OOMs the executor.",
      fix: 'qs = lat.groupBy("svc").agg(\n    F.percentile_approx("ms", 0.95, 10000).alias("p95"))',
      fixNote: "percentile_approx uses a bounded sketch (accuracy 10000), so memory stays flat no matter how large the group grows."
    }
  };
  
  EN["10 · Pivot & Conditional Aggregation"] = {
    templateNotes: [
      { code: '.pivot("month", ["Jan", "Feb", "Mar"])', note: "Turns the three month values into three columns; passing the list skips the extra scan Spark would otherwise run to discover the values." },
      { code: '.agg(F.sum("amount"))', note: "Each cell is the sum of amount for that product+month; a product+month with no rows becomes null, not 0." },
      { code: 'wide.unpivot("product", ["Jan", "Feb", "Mar"], "month", "amount")', note: "Reverses the pivot back to long form (one row per product+month) and keeps the null cells rather than dropping them." },
      { code: 'F.sum(F.when(F.col("month") == "Jan", F.col("amount")))', note: "One pivot cell built by hand: sums amount only on Jan rows, leaving the rest out of the sum." },
      { code: 'F.count_if(F.col("amount") > 100)', note: "Counts rows whose amount exceeds 100 directly, a one-column conditional aggregate with no when/sum needed." }
    ],
    workedExample: {
      cols: ["product", "Jan", "Feb", "Mar"],
      rows: [
        ["A", "100", "150", "90"],
        ["B", "80 + 40 = 120", "— (no Feb row → null)", "120"]
      ],
      note: "B sold twice in Jan (80 and 40), so the pivot's B/Jan cell sums them to 120. B never sold in Feb, so that product+month combination has no rows and the cell is null, not 0 — which is why reports fill nulls with 0 before display. A's single Jan sale of 100 goes straight into A/Jan with nothing to add."
    },
    pitfall: {
      bad: '# no value list: Spark runs an extra job to find the months\nwide = sales.groupBy("product").pivot("month").agg(F.sum("amount"))',
      badNote: "Omitting the value list makes Spark scan the month column first to discover its values (an extra job), and the resulting column order can change from run to run.",
      fix: 'wide = (sales.groupBy("product")\n    .pivot("month", ["Jan", "Feb", "Mar"])\n    .agg(F.sum("amount")))',
      fixNote: "Passing the explicit list fixes which columns appear and their order, and skips the discovery scan entirely."
    }
  };

  // ----- family 3 -----
  EN["11 · Equi Joins & Row Inflation"] = {
    templateNotes: [
      { code: 'bad = orders.join(customers, "customer_id")', note: "customers lists c1 (Ana, Pune) twice, so each of c1's two orders matches both dim rows — 5 orders fan out to 6." },
      { code: 'dim = customers.dropDuplicates(["customer_id"])', note: "Collapses the duplicate c1 row so the dimension is exactly one row per customer_id before any fact joins to it." },
      { code: 'joined = orders.join(dim, "customer_id", "inner")', note: "Inner drops the orphan order 105 (c9 has no customer); the string key form keeps a single customer_id column." },
      { code: 'kept = dim.join(orders, "customer_id", "left")', note: "Left keeps every customer, nulls on the order side for ones who never bought (c4, Dee)." },
      { code: '.groupBy("city").agg(F.sum("amount").alias("revenue"))', note: "Sums amount per city — only correct once the dimension is deduped, otherwise doubled rows double the revenue." }
    ],
    workedExample: {
      cols: ["order_id", "customer_id", "amount", "city", "dim rows matched"],
      rows: [
        ["101", "c1", "120", "Pune", "2 → counted twice"],
        ["102", "c1", "80", "Pune", "2 → counted twice"],
        ["103", "c2", "300", "Delhi", "1 → ok"],
        ["104", "c3", "50", "Pune", "1 → ok"],
        ["105", "c9", "70", "— (orphan)", "0 → dropped by inner"]
      ],
      note: "Follow order 101: because customers holds c1 (Ana, Pune) twice, the inner join emits 101 twice, so Pune double-counts c1's 120 and 80. dropDuplicates collapses c1 to one dim row, and inner also drops order 105 (c9 matches nobody) — Pune revenue then sums to the true 120+80+50 = 250."
    },
    pitfall: {
      bad: '# no dedup — customers lists c1 twice\nbad = orders.join(customers, "customer_id")\nrev = bad.groupBy("city").agg(F.sum("amount").alias("revenue"))',
      badNote: "c1's two orders each match both c1 dim rows, so 101 and 102 are each counted twice — Pune revenue comes out 120+120+80+80+50 = 450 instead of 250, inflated purely by the duplicate dimension key.",
      fix: 'dim = customers.dropDuplicates(["customer_id"])\nrev = orders.join(dim, "customer_id").groupBy("city").agg(F.sum("amount").alias("revenue"))',
      fixNote: "Deduping the dimension to one row per customer_id makes each order match exactly once, so Pune sums to the correct 250."
    }
  };
  
  EN["12 · Anti, Semi & the NOT IN Trap"] = {
    templateNotes: [
      { code: 'never = customers.join(orders, "customer_id", "left_anti")', note: "Keeps customers with NO matching order (c2, c4) and adds no order columns — the right way to ask 'customers without orders'." },
      { code: 'buyers = customers.join(orders, "customer_id", "left_semi")', note: "Keeps customers with at least one order (c1, c3); c1 appears once even though it has two orders — semi never duplicates left rows." },
      { code: 'orphans = orders.join(customers, "customer_id", "left_anti")', note: "Flips the direction to find orders whose customer is unknown (order 105, c9)." },
      { code: 'spark.sql("SELECT * FROM c WHERE customer_id NOT IN (SELECT customer_id FROM o)")', note: "orders has one null customer_id (order 104), so NOT IN evaluates to unknown for every row and returns 0 — the null poisons the whole predicate." }
    ],
    workedExample: {
      cols: ["customer_id", "has order?", "left_anti (never)", "left_semi (buyers)", "NOT IN result"],
      rows: [
        ["c1", "yes (×2)", "—", "kept (once)", "— (null poisons)"],
        ["c2", "no", "kept", "—", "— (should be kept!)"],
        ["c3", "yes", "—", "kept", "— (null poisons)"],
        ["c4", "no", "kept", "—", "— (should be kept!)"]
      ],
      note: "Follow c2: it placed no order, so left_anti keeps it (never bought) and left_semi drops it. c1 has two orders but left_semi emits it just once, never doubled. The NOT IN query should also return c2 and c4, but order 104's null customer_id makes 'c2 NOT IN (c1, c1, c3, null, c9)' evaluate to NULL, so NOT IN silently returns 0 rows instead of 2."
    },
    pitfall: {
      bad: '# NOT IN on a nullable subquery\ncustomers.createOrReplaceTempView("c"); orders.createOrReplaceTempView("o")\nnever = spark.sql("SELECT * FROM c WHERE customer_id NOT IN (SELECT customer_id FROM o)")\n# order 104 has a null customer_id -> 0 rows, not c2/c4',
      badNote: "Because one row in orders has a null customer_id, 'x NOT IN (..., null)' is NULL (never true) for every customer — the query returns 0 rows instead of the two customers (c2, c4) who never ordered.",
      fix: 'never = customers.join(orders, "customer_id", "left_anti")',
      fixNote: "left_anti is NOT EXISTS semantics — it ignores the null on the right and correctly keeps c2 and c4."
    }
  };
  
  EN["13 · Self Joins: Managers & Pairs"] = {
    templateNotes: [
      { code: 'e = employees.alias("e")\nm = employees.alias("m")', note: "Two aliases of the SAME employees table, so each row (e) can reach a related row (m) — here the employee's manager." },
      { code: 'e.join(m, F.col("e.manager_id") == F.col("m.emp_id"), "left")', note: "Matches each employee's manager_id to another employee's emp_id; left keeps the root Asha, whose manager_id is null." },
      { code: 'F.col("m.name").alias("manager"), F.col("m.salary").alias("mgr_salary")', note: "Pulls the manager's own name and salary onto the employee row from the m alias — aliasing avoids an ambiguous 'salary'." },
      { code: 'with_mgr.filter(F.col("salary") > F.col("mgr_salary"))', note: "Keeps employees who out-earn their manager — Kai beats Ravi, Lena beats Mei." },
      { code: '(F.col("e.dept") == F.col("m.dept")) & (F.col("e.emp_id") < F.col("m.emp_id"))', note: "Pair generation within a department; the < emits each coworker pair exactly once instead of mirrored twice." }
    ],
    workedExample: {
      cols: ["name", "salary", "manager", "mgr_salary", "earns_more?"],
      rows: [
        ["Asha", "165000", "— (root)", "—", "— (null manager)"],
        ["Ravi", "128000", "Asha", "165000", "128000 > 165000? no"],
        ["Kai", "131000", "Ravi", "128000", "131000 > 128000? kept"],
        ["Lena", "150000", "Mei", "142000", "150000 > 142000? kept"]
      ],
      note: "Follow Kai (e5): his manager_id e2 joins to Ravi's row, pulling mgr_salary 128000 next to Kai's 131000; since 131000 > 128000 the filter keeps him. Asha is the root with a null manager_id, so the left join keeps her with null manager/mgr_salary and the > comparison is null — she falls out of earns_more."
    },
    pitfall: {
      bad: '# != matches both orderings -> each pair twice\npairs = e.join(m, (F.col("e.dept") == F.col("m.dept")) &\n                   (F.col("e.emp_id") != F.col("m.emp_id")))',
      badNote: "!= keeps both (a, b) and (b, a), so every coworker pair comes out twice — (Ravi, Mei) and (Mei, Ravi) — doubling the pair count.",
      fix: 'pairs = e.join(m, (F.col("e.dept") == F.col("m.dept")) &\n                   (F.col("e.emp_id") < F.col("m.emp_id")))',
      fixNote: "< keeps only the ordering where e's id is the smaller one, so each pair is emitted exactly once."
    }
  };
  
  EN["14 · Hierarchies: Iterative Joins"] = {
    templateNotes: [
      { code: 'employees.filter(F.col("manager_id").isNull()).select("emp_id", F.lit(0).alias("lvl"))', note: "The roots: rows whose manager_id is null (emp 1, Asha) start the walk at level 0." },
      { code: 'for depth in range(1, 20):', note: "A hard depth cap so a cyclic record (A manages B, B manages A) can never loop forever." },
      { code: 'employees.join(frontier.select(F.col("emp_id").alias("manager_id")), "manager_id")', note: "Renames the frontier's emp_id to manager_id, so the join finds each frontier node's direct children one level down." },
      { code: 'if kids.isEmpty(): break', note: "One cheap job per level; the walk stops the moment a level produces no children." },
      { code: 'frontier = kids.localCheckpoint()', note: "Truncates the query lineage each loop so the plan stays flat instead of nesting deeper every iteration." }
    ],
    workedExample: {
      cols: ["emp_id", "name", "manager_id", "lvl", "found at"],
      rows: [
        ["1", "Asha", "— (null)", "0", "root (level 0)"],
        ["2", "Mei", "1", "1", "child of frontier {1}"],
        ["3", "Ravi", "1", "1", "child of frontier {1}"],
        ["4", "Kai", "2", "2", "child of frontier {2,3}"],
        ["6", "Tom", "3", "2", "child of frontier {2,3}"]
      ],
      note: "Follow Kai (emp 4): at depth 1 the frontier is {Mei, Ravi}; at depth 2 Kai's manager_id 2 matches Mei in the frontier, so Kai is tagged lvl 2. The loop stops when a depth yields no kids (isEmpty), and localCheckpoint after each level keeps the plan from nesting deeper every pass."
    },
    pitfall: {
      bad: '# no depth cap, no checkpoint\nwhile not frontier.isEmpty():\n    kids = employees.join(\n        frontier.select(F.col("emp_id").alias("manager_id")), "manager_id")\n    frontier = kids   # lineage grows every pass',
      badNote: "On bad data forming a cycle (A's manager is B, B's manager is A) the frontier never empties, so the loop never terminates; and without localCheckpoint the plan nests deeper each iteration until analysis stalls around 20 passes.",
      fix: 'for depth in range(1, 20):          # hard cap\n    kids = employees.join(\n        frontier.select(F.col("emp_id").alias("manager_id")), "manager_id")\n    if kids.isEmpty(): break\n    frontier = kids.localCheckpoint()',
      fixNote: "The bounded range(1, 20) guarantees termination even on cyclic data, and localCheckpoint flattens the lineage so each loop stays cheap."
    }
  };
  
  EN["15 · As-Of & Range Joins"] = {
    templateNotes: [
      { code: '(F.col("t.sym") == F.col("p.sym")) & (F.col("p.eff_from") <= F.col("t.d"))', note: "The equality on sym keeps it a hash join; the <= keeps every price that took effect on or before the trade date." },
      { code: 't.join(p, ..., "left")', note: "Left keeps a trade even when no earlier price exists — trade 4 (Y, Jan 01) has no price yet and survives with nulls." },
      { code: 'Window.partitionBy("t.trade_id").orderBy(F.desc("p.eff_from"))', note: "Within each trade, sort the candidate prices newest-effective first so rank 1 is the as-of price." },
      { code: 'F.row_number().over(w)).filter("rn = 1")', note: "Keeps only the single most-recent price in effect at the trade date, discarding the older candidates." }
    ],
    workedExample: {
      cols: ["trade_id", "sym", "d", "candidates (eff_from ≤ d)", "chosen price"],
      rows: [
        ["1", "X", "2024-01-05", "Jan01 (10)", "rn 1 → 10"],
        ["2", "X", "2024-01-20", "Jan01 (10), Jan15 (12)", "rn 1 newest → 12"],
        ["3", "Y", "2024-01-03", "Jan02 (50)", "rn 1 → 50"],
        ["4", "Y", "2024-01-01", "— (none before)", "— (null, left join)"]
      ],
      note: "Follow trade 2 (X, Jan 20): both X prices (Jan 01 and Jan 15) have eff_from ≤ Jan 20, so the window orders them newest-first and row_number 1 picks Jan 15 at price 12. Trade 4 (Y, Jan 01) has no price effective that early (Y starts Jan 02), so the left join keeps it with a null price rather than dropping it."
    },
    pitfall: {
      bad: '# range-only join, no equality key\ncand = t.join(p, F.col("p.eff_from") <= F.col("t.d"), "left")\n# plan shows BroadcastNestedLoopJoin / cross product',
      badNote: "With only the <= range condition and no sym equality, Spark can't hash-partition, so it builds a BroadcastNestedLoop (effectively a cross product) matching every trade to every earlier price across all symbols — X trades even pick up Y prices.",
      fix: 'cand = t.join(p, (F.col("t.sym") == F.col("p.sym")) &\n                 (F.col("p.eff_from") <= F.col("t.d")), "left")',
      fixNote: "Adding the sym equality lets Spark hash-join on the key and apply the range filter only within each symbol's own prices."
    }
  };

  // ----- family 4 -----
  EN["16 · Running Totals & Share of Total"] = {
    templateNotes: [
      { code: 'by_date = Window.partitionBy("customer_id").orderBy("order_date")', note: "Each customer's orders grouped and sorted by date; every running sum below is computed inside one customer's rows." },
      { code: 'w_rows = by_date.rowsBetween(Window.unboundedPreceding, Window.currentRow)', note: "An explicit ROWS frame: start of the partition up to the current row, so each row counts itself and all earlier rows exactly once — even on a tied date." },
      { code: 'w_all = Window.partitionBy()          # whole table', note: "Empty partitionBy puts every row in one partition; used only for the grand-total denominator in pct_total, and Spark warns because it does not scale." },
      { code: 'F.sum("amount").over(w_rows)', note: "The running total: cumulative sum of amount from the customer's first order through this one." },
      { code: 'F.sum("amount").over(by_date)', note: "Same sum but with the DEFAULT frame (RANGE up to current row), so the two tied 01-04 rows share one total of 250 instead of stepping 200 then 250." },
      { code: 'F.round(100 * F.col("amount") / F.sum("amount").over(w_all), 1)', note: "This order's amount as a percent of the table-wide total (1200), rounded to one decimal." }
    ],
    workedExample: {
      cols: ["customer_id", "order_date", "amount", "running (ROWS)", "default (RANGE)", "pct_total"],
      rows: [
        ["c1", "01-03", "120", "120", "120", "10"],
        ["c1", "01-04", "80", "running: 120+80 = 200", "RANGE tie: 250", "6.7"],
        ["c1", "01-04", "50", "running: 200+50 = 250", "RANGE tie: 250", "4.2"],
        ["c1", "01-09", "200", "250+200 = 450", "450", "16.7"],
        ["c2", "01-04", "300", "— (new partition) 300", "300", "25"],
        ["c2", "02-01", "450", "300+450 = 750", "750", "37.5"]
      ],
      note: "Follow c1's two 01-04 rows. The ROWS frame processes them one at a time, so running steps 200 then 250. The DEFAULT (RANGE) frame treats the tie as one group and gives BOTH rows 250 — the same inputs, a different answer, because of the frame. When the partition flips to c2, running resets to 300 and never carries c1's 450 across. pct_total divides each amount by the whole-table total — 120+80+50+200+300+450 = 1200 — so c2's 300 is 25% and its 450 is 37.5%."
    },
    pitfall: {
      bad: 'w_all = Window.partitionBy()          # no columns, no orderBy\nresult = orders.withColumn("grand_total", F.sum("amount").over(w_all))',
      badNote: "An empty window forces every row into ONE partition and one task; Spark logs \"No Partition Defined for Window operation\" and on real data the single task OOMs.",
      fix: 'grand = orders.agg(F.sum("amount").alias("grand_total"))\nresult = orders.crossJoin(F.broadcast(grand))',
      fixNote: "agg computes the one grand total in parallel, and a broadcast crossJoin attaches it to every row without collapsing the data into a single partition."
    }
  };
  
  EN["18 · Ranking & Top-N per Group"] = {
    templateNotes: [
      { code: 'w = Window.partitionBy("dept").orderBy(F.desc("salary"))', note: "Rank within each dept, highest salary first; all three rankers share this one spec." },
      { code: 'F.row_number().over(w)', note: "Always 1,2,3,4 with no repeats — it breaks ties arbitrarily, so Ravi and Kai (both 128000) get 2 and 3." },
      { code: 'F.rank().over(w)', note: "Ties share a number and then it SKIPS: Ravi and Kai are both 2, and the next row jumps to 4." },
      { code: 'F.dense_rank().over(w)', note: "Ties share a number with NO gap: Ravi and Kai are both 2, and Tom is 3." },
      { code: 'ranked.filter("dense_rank <= 2")', note: "Top-2 salary tiers per dept; because it filters on dense_rank, a tie at rank 2 keeps every tied person instead of cutting one off." }
    ],
    workedExample: {
      cols: ["name", "dept", "salary", "row_number", "rank", "dense_rank"],
      rows: [
        ["Asha", "Eng", "165000", "1", "1", "1"],
        ["Ravi", "Eng", "128000", "2", "2", "2"],
        ["Kai", "Eng", "128000", "3 (tie broken)", "2 (tie)", "2 (tie)"],
        ["Tom", "Eng", "95000", "4", "4 (gap)", "3 (no gap)"],
        ["Mei", "DS", "142000", "1", "1", "1"]
      ],
      note: "Watch Ravi and Kai, both at 128000. row_number must pick an order and gives 2 and 3 (the loser is arbitrary). rank gives both 2 then jumps to 4 for Tom. dense_rank gives both 2 then 3 for Tom. So \"second-highest salary\" (dense_rank = 2) returns BOTH Ravi and Kai, while row_number = 2 would silently drop Kai. When the partition flips to DS, Mei restarts at 1."
    },
    pitfall: {
      bad: 'w = Window.partitionBy("dept").orderBy(F.desc("salary"))\nsecond = ranked.filter("row_number = 2")   # misses tied people',
      badNote: "row_number = 2 picks exactly ONE row, so with Ravi and Kai tied at 128000 it keeps whichever won the arbitrary tie-break and drops the other — and the kept name can change between runs.",
      fix: 'w = Window.partitionBy("dept").orderBy(F.desc("salary"))\nsecond = ranked.filter("dense_rank = 2")   # all at the 2nd salary',
      fixNote: "dense_rank groups equal salaries into one tier, so \"the second-highest salary\" returns every person who earns it, deterministically."
    }
  };
  
  EN["19 · Dedup: Keep the Latest"] = {
    templateNotes: [
      { code: 'w = (Window.partitionBy("customer_id").orderBy(F.desc("updated_at"), F.desc("txn_id")))', note: "Per customer, newest first; txn_id is the tie-breaker so two rows with the same updated_at still get a deterministic order." },
      { code: 'F.row_number().over(w)', note: "Numbers each customer's rows 1,2,3 newest-first; row 1 is the row to keep." },
      { code: '.filter("rn = 1").drop("rn")', note: "Keep only the top row per customer and discard the helper column — one row per key survives." },
      { code: 'nulls = sum(F.col(c).isNull().cast("int") for c in ["city", "email"])', note: "A completeness score: count of null fields per row (0 = fully filled), built as an ordinary column expression." },
      { code: 'Window.partitionBy("customer_id").orderBy(nulls, F.desc("updated_at"))', note: "Alternative ordering: fewest nulls first, newest as the secondary key — picks the most COMPLETE row rather than strictly the latest." }
    ],
    workedExample: {
      cols: ["customer_id", "updated_at", "txn_id", "rn", "kept?"],
      rows: [
        ["c1", "03-01 10:00", "7", "1", "kept (newest, txn 7 > 4)"],
        ["c1", "03-01 10:00", "4", "2", "dropped (tie, lower txn_id)"],
        ["c1", "01-01 09:00", "1", "3", "dropped (older)"],
        ["c3", "01-05 12:00", "5", "1", "kept (tie, txn 5 > 3)"],
        ["c3", "01-05 12:00", "3", "2", "dropped"]
      ],
      note: "c1 has TWO rows at 03-01 10:00 (txn 4 and 7). Ordering by updated_at alone leaves that tie unresolved, but F.desc(\"txn_id\") breaks it: txn 7 gets rn = 1 and is kept, txn 4 is dropped. Same for c3's identical 01-05 timestamps — txn 5 wins over txn 3. Every customer ends with exactly one deterministic winner."
    },
    pitfall: {
      bad: 'latest = records.dropDuplicates(["customer_id"])   # keeps an arbitrary row',
      badNote: "dropDuplicates keeps whichever row Spark sees FIRST, not the newest, so c1 could keep the 01-01 row instead of 03-01 — and the survivor changes between runs.",
      fix: 'w = Window.partitionBy("customer_id").orderBy(F.desc("updated_at"), F.desc("txn_id"))\nlatest = records.withColumn("rn", F.row_number().over(w)).filter("rn = 1").drop("rn")',
      fixNote: "Ordering by a TOTAL key (updated_at then txn_id) makes \"newest\" well-defined, so row 1 is always the true latest record."
    }
  };
  
  EN["20 · Rolling Time Windows"] = {
    templateNotes: [
      { code: 'days = daily.withColumn("day", F.unix_date("d"))      # int day no.', note: "Turn each date into an integer day number so RANGE can do calendar arithmetic (day minus 6) on it." },
      { code: 'w7 = Window.partitionBy("store").orderBy("day").rangeBetween(-6, 0)', note: "The correct 7-calendar-day frame: every row whose day number is within [day-6, day], so missing days simply contribute nothing." },
      { code: 'r7 = Window.partitionBy("store").orderBy("day").rowsBetween(-6, 0)                       # 7 rows (wrong)', note: "The WRONG frame: 7 physical rows regardless of date gaps — reaches back weeks when days are missing." },
      { code: 'F.sum("amt").over(w7)', note: "Rolling 7-day total: sums amt over the RANGE frame for each store." },
      { code: 'F.round(F.sum("amt").over(w7) / 7, 2)', note: "Divide by 7 (the calendar window), NOT by the row count, so gap days correctly count as zero in the average." }
    ],
    workedExample: {
      cols: ["d", "day#", "amt", "sum_7d (RANGE)", "rows_7 (ROWS, wrong)"],
      rows: [
        ["2024-01-04", "3", "30", "days 0,1,3 → 10+20+30 = 60", "3 rows = 60"],
        ["2024-01-08", "7", "40", "days in [1,7]: 20+30+40 = 90", "4 rows = 100"],
        ["2024-01-09", "8", "50", "days in [2,8]: 30+40+50 = 120", "5 rows = 150"],
        ["2024-01-15", "14", "60", "days in [8,14]: 50+60 = 110", "6 rows = 210"]
      ],
      note: "Look at 01-08 (day 7). RANGE includes [1,7], so day-0's 10 drops out and sum_7d = 90. ROWS just grabs the previous 6 rows regardless of date, so it still adds the 01-01 value and gives 100 — too high. By 01-15 the gap is wide: RANGE sees only 01-09 and 01-15 (110), while ROWS has drifted to cover the whole history (210). avg_7d divides sum_7d by 7, so 110/7 = 15.71."
    },
    pitfall: {
      bad: 'r7 = Window.partitionBy("store").orderBy("day").rowsBetween(-6, 0)\nout = days.withColumn("sum_7d", F.sum("amt").over(r7))   # 7 rows, not 7 days',
      badNote: "rowsBetween(-6, 0) counts 7 ROWS, so with missing dates it reaches far past 7 calendar days (01-15 sums back to 01-01), inflating the \"7-day\" total to 210.",
      fix: 'w7 = Window.partitionBy("store").orderBy("day").rangeBetween(-6, 0)\nout = days.withColumn("sum_7d", F.sum("amt").over(w7))   # true 7 calendar days',
      fixNote: "rangeBetween on an integer day number bounds the frame by DATE, so gaps shrink the window instead of stretching it."
    }
  };

  // ----- family 5 -----
  EN["21 · Gaps & Islands"] = {
    templateNotes: [
      { code: 'days = logins.select("user", "d").distinct()', note: "Collapse to one row per user per day first, so repeated logins on the same date cannot throw off the row_number count below." },
      { code: 'w = Window.partitionBy("user").orderBy("d")', note: "Order each user's days chronologically so row_number assigns 1, 2, 3, ... down the calendar." },
      { code: 'F.date_sub("d", F.row_number().over(w))', note: "The island trick: inside a run of consecutive days, the date advances by 1 each step and so does row_number, so d − rn stays a constant that labels the whole streak." },
      { code: 'grp.groupBy("user", "grp").agg(F.min("d").alias("start"), F.max("d").alias("end"), F.count("*").alias("len"))', note: "GroupBy that constant key measures every streak at once: first day, last day, and length." },
      { code: 'streaks.filter("len >= 3")', note: "Once each streak is one row, a plain filter on len picks runs of 3+ consecutive days." }
    ],
    workedExample: {
      cols: ["user", "d", "rn", "grp = d − rn days", "island"],
      rows: [
        ["u1", "2024-01-01", "1", "Jan01 − 1 = 2023-12-31", "A"],
        ["u1", "2024-01-02", "2", "Jan02 − 2 = 2023-12-31", "A"],
        ["u1", "2024-01-03", "3", "Jan03 − 3 = 2023-12-31", "A"],
        ["u1", "2024-01-05", "4", "Jan05 − 4 = 2024-01-01", "B (gap!)"],
        ["u1", "2024-01-06", "5", "Jan06 − 5 = 2024-01-01", "B"]
      ],
      note: "Follow u1: Jan 01-03 are consecutive, so each date minus its row_number lands on the same constant 2023-12-31 — that constant IS the island key. The missing Jan 04 bumps row_number one step more than the date advances, so Jan 05 shifts to a new key 2024-01-01 and the streak splits. groupBy(user, grp) then collapses the first three rows into one streak with len = 3."
    },
    pitfall: {
      bad: 'w = Window.partitionBy("user").orderBy("d")\n# no distinct() — raw logins keep duplicate days\ngrp = logins.withColumn("grp",\n    F.date_sub("d", F.row_number().over(w)))',
      badNote: "With a repeated 2024-01-02, that day receives two row_numbers (2 and 3); the second copy computes grp = Jan02 − 3 = 2023-12-30, a different island than its neighbours, so a real 3-day streak is reported as broken.",
      fix: 'days = logins.select("user", "d").distinct()\ngrp = days.withColumn("grp",\n    F.date_sub("d", F.row_number().over(w)))',
      fixNote: "distinct() leaves one row per day so row_number advances in lock-step with the calendar and d − rn stays constant across a true run (and use row_number, not rank, whose ties break the same arithmetic)."
    }
  };
  
  EN["22 · N Consecutive Increases"] = {
    templateNotes: [
      { code: 'a1 = F.lag("amount", 1).over(w)\na2 = F.lag("amount", 2).over(w)', note: "Pull the previous and the one-before-previous amount onto the current row, so all three values a triple needs sit together on one line." },
      { code: '(F.col("amount") > a1) & (a1 > a2)', note: "A single boolean for a strictly rising triple: this order beats the previous AND the previous beat the one before it." },
      { code: 'flagged.filter("rising3").select("customer_id").distinct()', note: "Keep only rows where a rising triple ended, then distinct to list the customers who ever had one." },
      { code: 'F.date_trunc("month", "order_date").alias("m")', note: "For the monthly variant, roll orders up to (customer, month) first so the same lag test compares monthly totals, not individual orders." }
    ],
    workedExample: {
      cols: ["customer_id", "order_date", "amount", "a1 (lag 1)", "a2 (lag 2)", "rising3"],
      rows: [
        ["c1", "2024-01-03", "100", "— (first)", "—", "— (null)"],
        ["c1", "2024-01-10", "120", "100", "— (null)", "— (null)"],
        ["c1", "2024-01-22", "150", "120", "100", "150>120 & 120>100 = true"],
        ["c3", "2024-02-20", "40", "15", "— (null)", "— (null)"],
        ["c2", "2024-01-08", "180", "— (first)", "—", "— (null)"]
      ],
      note: "Follow c1's Jan-22 row: lag 1 reaches the Jan-10 amount (120) and lag 2 the Jan-03 amount (100), so rising3 = 150>120 AND 120>100 = true — a rising triple. c1's first two rows cannot fill both lags (a2 is null), so their flag is null; filtering rising3 keeps only c1. The window partitions by customer_id, so c2's lone order never borrows c1's amounts."
    },
    pitfall: {
      bad: '# lag on raw orders — compares orders, not months\nw = Window.partitionBy("customer_id").orderBy("order_date")\nflagged = orders.withColumn("rising3",\n    (F.col("amount") > F.lag("amount",1).over(w)) &\n    (F.lag("amount",1).over(w) > F.lag("amount",2).over(w)))',
      badNote: "Here a rising triple means three consecutive orders, not three consecutive months: a customer with three climbing orders in one January is flagged even though monthly spend never rose month-over-month.",
      fix: 'monthly = (orders.groupBy("customer_id",\n        F.date_trunc("month","order_date").alias("m"))\n    .agg(F.sum("amount").alias("amt")))\nw = Window.partitionBy("customer_id").orderBy("m")\nflagged = monthly.withColumn("rising3",\n    (F.col("amt") > F.lag("amt",1).over(w)) &\n    (F.lag("amt",1).over(w) > F.lag("amt",2).over(w)))',
      fixNote: "Rolling up to (customer, month) first makes each row a month, so the lag test compares monthly totals — and guard adjacency with months_between(m, lag(m)) == 1 so a skipped month is not treated as consecutive."
    }
  };
  
  EN["23 · Sessionization"] = {
    templateNotes: [
      { code: 'gap = F.col("ts").cast("long") - F.lag("ts").over(w).cast("long")', note: "Cast both timestamps to epoch seconds before subtracting, so the gap since the previous event comes out as a plain number of seconds." },
      { code: 'F.when(gap.isNull() | (gap > 30 * 60), 1).otherwise(0)', note: "Flag a session start: 1 when the gap exceeds 30 minutes, and also when gap is null — the user's very first event always opens a session." },
      { code: 'F.sum("new_sess").over(w.rowsBetween(Window.unboundedPreceding, 0))', note: "Running sum of the start flags: every event inherits the count of starts up to and including itself, which is exactly its session number." },
      { code: 'F.col("events") == 1', note: "A session with a single event has duration 0 — that is a bounce." }
    ],
    workedExample: {
      cols: ["user", "ts", "gap (min)", "new_sess", "sess_id = running sum"],
      rows: [
        ["u1", "09:00", "— (first)", "1", "0+1 = 1"],
        ["u1", "09:10", "10", "0", "1+0 = 1"],
        ["u1", "09:25", "15", "0", "1+0 = 1"],
        ["u1", "11:00", "95", "1", "1+1 = 2"],
        ["u1", "11:50", "50", "1", "2+1 = 3"]
      ],
      note: "Follow u1's 11:00 event: the gap since 09:25 is 95 min > 30, so new_sess flips to 1 and the running sum bumps sess_id from 1 to 2 — a fresh session. The 09:10 and 09:25 events gap only 10 and 15 min, stay 0, and keep sess_id = 1, so groupBy collapses them into one 3-event, 25-minute session. The first event's gap is null, which the when() treats as a start."
    },
    pitfall: {
      bad: '# default frame is RANGE — ties on ts share a running-sum value\nsessions = flagged.withColumn("sess_id",\n    F.sum("new_sess").over(w))   # no rowsBetween',
      badNote: "With an ordered window the default frame is RANGE, which sums every row sharing the same ts together, so two events at one timestamp get merged or sess_id jumps by 2 — the session count is wrong whenever timestamps are not unique per user.",
      fix: 'sessions = flagged.withColumn("sess_id",\n    F.sum("new_sess").over(\n        w.rowsBetween(Window.unboundedPreceding, 0)))',
      fixNote: "An explicit ROWS frame sums one physical row at a time, so each event gets its own cumulative session number even when timestamps tie."
    }
  };
  
  EN["24 · Cohort Retention"] = {
    templateNotes: [
      { code: 'first = events.groupBy("user").agg(F.min("d").alias("signup"))', note: "Each user's earliest activity day is their signup — the anchor every later day is measured against." },
      { code: 'F.datediff("d", "signup").alias("day_n")', note: "After joining signup back, day_n is how many days after signup each event happened (day 0 = the signup itself)." },
      { code: 'F.date_format("signup", "yyyy-MM")', note: "Bucket users into monthly cohorts by the month they signed up in." },
      { code: 'F.when(F.col("day_n").between(1, n), F.col("user"))', note: "Mark a user as a returner only on days 1..n — between(1, n) excludes day 0 so the signup itself is not counted as a return." },
      { code: 'F.countDistinct(hit) / F.countDistinct("user")', note: "Distinct returners over the cohort size: the denominator is the whole cohort, not just the users active that day." }
    ],
    workedExample: {
      cols: ["user", "d", "signup", "day_n = datediff", "cohort"],
      rows: [
        ["u1", "2024-01-01", "2024-01-01", "0 (signup)", "2024-01"],
        ["u1", "2024-01-02", "2024-01-01", "1", "2024-01"],
        ["u1", "2024-01-20", "2024-01-01", "19", "2024-01"],
        ["u3", "2024-01-18", "2024-01-15", "3", "2024-01"],
        ["u4", "2024-02-01", "2024-02-01", "0 (signup)", "2024-02"]
      ],
      note: "Cohort 2024-01 has size countDistinct(user) = 3 (u1, u2, u3). d7 counts distinct users with day_n in 1..7 — u1 (day 1) and u3 (day 3) — so d7 = 2/3 = 0.67. u1's day-0 row is excluded by between(1, n), and u1's day-19 row counts toward d30 but not d7. The denominator stays the cohort size 3, never the number of events."
    },
    pitfall: {
      bad: '# denominator = event rows, not the cohort size\nd7 = F.round(\n    F.countDistinct(\n        F.when(F.col("day_n").between(1,7), F.col("user")))\n    / F.count("*"), 2)',
      badNote: "Dividing by count(*) (or by the users active that day) uses the wrong base: cohort 2024-01 has 3 users but many more event rows, so d7 is driven far below the true 0.67 and retention looks collapsed.",
      fix: 'd7 = F.round(\n    F.countDistinct(\n        F.when(F.col("day_n").between(1,7), F.col("user")))\n    / F.countDistinct("user"), 2)',
      fixNote: "countDistinct(\"user\") is the cohort size, so d7 = returners / cohort = 2/3 = 0.67 no matter how many events each user fired (and mark recent cohorts that are not yet 30 days old as incomplete)."
    }
  };
  
  EN["25 · Funnels & First / Nth Events"] = {
    templateNotes: [
      { code: 'purch = (events.filter(F.col("event") == "purchase").withColumn("k", F.row_number().over(w)))', note: "Filter to purchases BEFORE numbering, so k = 1 is the first purchase, k = 2 the second — not the first click or cart." },
      { code: 'F.min(F.when(F.col("k") == 1, F.col("d"))).alias("p1")', note: "Conditional min pivots the k-th purchase date into its own column: p1 for k = 1, p2 for k = 2." },
      { code: 'first.join(steps, "user", "left")', note: "LEFT join from the entry table keeps users who never purchased, leaving p1/p2 null instead of dropping them from the funnel." },
      { code: 'F.datediff("p2", "p1") <= 7', note: "Days between the first and second purchase; <= 7 flags a repeat purchase within a week." }
    ],
    workedExample: {
      cols: ["user", "first_seen", "p1", "p2", "days_to_p1", "repeat_7d"],
      rows: [
        ["u1", "2024-01-01", "2024-01-03", "2024-01-08", "Jan03 − Jan01 = 2", "Jan08 − Jan03 = 5 ≤ 7 → true"],
        ["u2", "2024-01-02", "2024-01-25", "2024-03-01", "Jan25 − Jan02 = 23", "Mar01 − Jan25 = 36 > 7 → false"],
        ["u3", "2024-01-04", "— (null)", "— (null)", "— (no p1)", "— (null)"]
      ],
      note: "Follow u1: row_number tags the Jan-03 purchase k = 1 and Jan-08 k = 2; min(when(k==1, d)) pivots those into p1 and p2, so days_to_p1 = Jan03 − Jan01 = 2 and repeat_7d = (Jan08 − Jan03 = 5) ≤ 7 = true. u3 never purchased, so the LEFT join keeps the row with p1/p2 null — an inner join would make u3 vanish from the funnel entirely."
    },
    pitfall: {
      bad: '# row_number BEFORE filtering — k counts every event\nw = Window.partitionBy("user").orderBy("d")\npurch = (events.withColumn("k", F.row_number().over(w))\n               .filter(F.col("event") == "purchase"))',
      badNote: "k now numbers views, carts and purchases alike, so a user's first purchase can land at k = 4; purch.filter(\"k <= 2\") then misses it and p1/p2 come out null or wrong.",
      fix: 'purch = (events.filter(F.col("event") == "purchase")\n               .withColumn("k", F.row_number().over(w)))',
      fixNote: "Filtering to purchases first makes k count purchases only, so k = 1 and k = 2 really are the 1st and 2nd purchase."
    }
  };

  // ----- family 6 -----
  EN["26 · MERGE Upsert & CDC Apply"] = {
    templateNotes: [
      { code: 'F.row_number().over(Window.partitionBy("id").orderBy(F.desc("ts")))', note: "Ranks each id's change rows newest-first by ts; filter rn = 1 keeps only the latest change per key so MERGE sees one source row per id." },
      { code: 'tgt.alias("t").merge(latest.alias("s"), "t.id = s.id")', note: "The ON clause: match a deduped change row to its target row by id. Keep it narrow (add a partition predicate) so MERGE does not scan the whole table." },
      { code: '.whenMatchedDelete(condition="s.op = \'D\'")', note: "A matched key whose latest op is a tombstone (D) is removed from the target." },
      { code: '.whenMatchedUpdate(condition="s.ts > t.ts", set={"name": "s.name", "ts": "s.ts"})', note: "Only overwrite when the change is strictly newer than the stored ts; a stale change (s.ts <= t.ts) is skipped so out-of-order events never clobber newer state." },
      { code: '.whenNotMatchedInsert(condition="s.op != \'D\'", values={...})', note: "A key with no target row is inserted, but a delete for an unknown key is guarded out so a tombstone is never resurrected as a new row." }
    ],
    workedExample: {
      cols: ["id", "latest change (op, ts)", "target ts", "clause fired", "result"],
      rows: [
        ["1", "U Old ts=3", "5", "update? s.ts 3 > 5 = no", "Ana, 5 (unchanged)"],
        ["2", "U Benji ts=9", "5", "update? 9 > 5 = yes", "Benji, 9"],
        ["3", "D ts=8", "5", "whenMatchedDelete (op=D)", "removed"],
        ["4", "I Dee ts=6", "— (no match)", "whenNotMatchedInsert", "Dee, 6 (new)"]
      ],
      note: "Follow id 2: dedup keeps Benji ts=9 over Benny ts=7, then whenMatchedUpdate fires because 9 > 5, giving Benji. id 1's incoming change is stale (ts 3 <= 5) so its condition is false and Ana stays. id 3's op=D deletes it and id 4 has no target match so it inserts — all in one atomic commit, taking the table from 3 rows (v0) to 3 rows (v1)."
    },
    pitfall: {
      bad: '# no dedup: id 2 has two change rows (ts 7 and ts 9)\n(tgt.alias("t").merge(changes.alias("s"), "t.id = s.id")\n    .whenMatchedUpdate(set={"name": "s.name", "ts": "s.ts"})\n    .execute())',
      badNote: "Two source rows (Benny ts=7 and Benji ts=9) both match target id 2, so MERGE raises DELTA_MULTIPLE_SOURCE_ROW_MATCHING_TARGET_ROW_IN_MERGE and the whole commit aborts — nothing is applied.",
      fix: 'latest = (changes.withColumn("rn", F.row_number().over(\n             Window.partitionBy("id").orderBy(F.desc("ts"))))\n          .filter("rn = 1").drop("rn"))\n(tgt.alias("t").merge(latest.alias("s"), "t.id = s.id")\n    .whenMatchedUpdate(set={"name": "s.name", "ts": "s.ts"})\n    .execute())',
      fixNote: "row_number keeps exactly one row per id (the newest ts), so each target row matches at most one source row and MERGE commits cleanly."
    }
  };
  
  EN["27 · SCD Type 2 History"] = {
    templateNotes: [
      { code: 'cur = dim.toDF().filter("is_current")', note: "Work only against the open rows (is_current = true); closed history is never re-touched." },
      { code: 'changed = src.alias("s").join(cur.alias("t"), "id").filter("s.city <> t.city").select("s.*")', note: "An incoming row counts as a change only if its tracked attribute (city) differs from the open row — unchanged rows produce no write." },
      { code: 'staged = src.withColumn("mkey", F.col("id")).unionByName(changed.withColumn("mkey", F.lit(None).cast("int")))', note: "Each changed key is staged twice: one copy with mkey=id (closes the old row) and one with mkey=null (forces an insert of the new row)." },
      { code: 'merge(staged.alias("s"), "t.id = s.mkey AND t.is_current")', note: "The ON clause matches only open rows; the mkey=null copy can never match t.id = null, so it always falls through to the insert branch." },
      { code: '.whenMatchedUpdate(condition="t.city <> s.city", set={"is_current": "false", "end_date": "s.eff_date"})', note: "Closes the old current row: flips is_current to false and stamps end_date with the change's eff_date." },
      { code: '.whenNotMatchedInsert(values={"start_date": "s.eff_date", "end_date": "null", "is_current": "true"})', note: "Opens the new current row with an open-ended interval (end_date null, is_current true)." }
    ],
    workedExample: {
      cols: ["id", "city", "mkey", "matches open row?", "action"],
      rows: [
        ["1", "Delhi", "1", "yes (Pune row)", "close: is_current=false, end_date=2024-03-01"],
        ["2", "Goa", "2", "yes (Goa row)", "city Goa=Goa → condition false, no write"],
        ["3", "Agra", "3", "no open row", "whenNotMatchedInsert (new key)"],
        ["1", "Delhi", "— (null)", "null matches nothing", "whenNotMatchedInsert (new Delhi row)"]
      ],
      note: "id 1 is staged twice on purpose: the mkey=1 copy matches the open Pune row and closes it (end_date 2024-03-01, is_current false), while the mkey=null copy can never satisfy t.id = s.mkey, so it falls to the insert branch and opens the new Delhi row. One MERGE leaves id 1 with exactly one current row; id 2's city is unchanged so its update condition is false and nothing is touched. Result: 4 rows, 3 current."
    },
    pitfall: {
      bad: '# two separate writes: a crash between them corrupts the timeline\n(dim.alias("t").merge(src.alias("s"), "t.id = s.id AND t.is_current")\n   .whenMatchedUpdate(set={"is_current": "false", "end_date": "s.eff_date"})\n   .execute())\n# <-- crash here: old Pune row closed, new Delhi row never written\nnew_rows.write.format("delta").mode("append").save(path)',
      badNote: "If the job dies between the two commits, id 1's old Pune row is already closed but the new Delhi row is missing, so id 1 has zero current rows (lost state); a retry that re-runs the insert can instead leave two current rows.",
      fix: 'staged = (src.withColumn("mkey", F.col("id"))\n    .unionByName(changed.withColumn("mkey", F.lit(None).cast("int"))))\n(dim.alias("t").merge(staged.alias("s"), "t.id = s.mkey AND t.is_current")\n   .whenMatchedUpdate(condition="t.city <> s.city",\n       set={"is_current": "false", "end_date": "s.eff_date"})\n   .whenNotMatchedInsert(values={"id": "s.id", "city": "s.city",\n       "start_date": "s.eff_date", "end_date": "null", "is_current": "true"})\n   .execute())',
      fixNote: "Close-old and insert-new happen in one MERGE = one atomic Delta commit, so a crash applies both or neither and a key is never left with zero or two current rows."
    }
  };
  
  EN["28 · Snapshot Diff & Change Detection"] = {
    templateNotes: [
      { code: 'o = old.withColumn("_o", F.lit(True)).alias("o")', note: "A presence marker on each side: _o survives the join only where the old snapshot had the key (mirror _n for new), so a null marker reveals a delete or insert." },
      { code: 'j = o.join(n, "id", "full_outer")', note: "Full outer keeps keys present on either side — an inner join would silently drop every insert and delete." },
      { code: 'F.when(~F.col(f"o.{c}").eqNullSafe(F.col(f"n.{c}")), F.lit(c))', note: "Per tracked column, emit the column name when old and new differ; eqNullSafe (<=>) treats null vs value as a real difference instead of returning null." },
      { code: 'F.array_compact(F.array(*[...]))', note: "Drops the null entries (unchanged columns) so diff holds only the names of the columns that actually changed." },
      { code: 'F.when(F.col("_o").isNull(), "I").when(F.col("_n").isNull(), "D").when(F.size(diff) > 0, "U")', note: "Classify from the markers: missing old = insert, missing new = delete, both present with a non-empty diff = update; identical rows stay null and are filtered out." }
    ],
    workedExample: {
      cols: ["id", "old (name,city)", "new (name,city)", "diff", "op"],
      rows: [
        ["1", "Ana, Pune", "Ana, Pune", "[] (all eqNullSafe equal)", "— (null → filtered)"],
        ["2", "Ben, Goa", "Ben, Delhi", "[city]", "U"],
        ["3", "Cy, Agra", "— (_n null)", "—", "D"],
        ["4", "— (_o null)", "Dee, Agra", "—", "I"]
      ],
      note: "id 2 is on both sides so neither _o nor _n is null; array_compact keeps only \"city\" because Goa <> Delhi while Ben = Ben, giving op=U changed=[city]. id 3 is only in old (_n null) → D, id 4 only in new (_o null) → I, and id 1 is identical so diff is empty, op stays null, and the final filter drops it."
    },
    pitfall: {
      bad: '# plain inequality: null != \'x\' evaluates to null, not True\ndiff = F.array_compact(F.array(*[\n    F.when(F.col(f"o.{c}") != F.col(f"n.{c}"), F.lit(c)) for c in cols]))',
      badNote: "When a city moves from null to 'Delhi' (or 'Goa' to null), `null != 'Delhi'` is null, not True, so the when yields null, array_compact drops it, and a genuine update is reported as unchanged.",
      fix: 'diff = F.array_compact(F.array(*[\n    F.when(~F.col(f"o.{c}").eqNullSafe(F.col(f"n.{c}")), F.lit(c)) for c in cols]))',
      fixNote: "eqNullSafe (<=>) treats null = null as True and null vs value as False, so a change to or from null is caught and the column name lands in diff."
    }
  };
  
  EN["29 · Streaming: Watermarks"] = {
    templateNotes: [
      { code: '.withWatermark("ts", "10 minutes")', note: "Sets the watermark to (max ts seen − 10 min): the threshold below which a window is considered final. It must be on the same column (ts) the window uses." },
      { code: 'F.window("ts", "5 minutes")', note: "Buckets each event into a 5-minute tumbling window by its event time ts — the grouping key that the watermark eventually finalizes." },
      { code: '.outputMode("append")', note: "Append emits each window exactly once, only after the watermark passes the window's end; until then the window stays in state, unseen in the output." },
      { code: '.option("checkpointLocation", ckpt)', note: "The checkpoint stores the watermark and window state so a restart resumes exactly where it left off (and makes re-runs idempotent)." },
      { code: '.trigger(availableNow=True)', note: "Processes all currently available files and stops; with maxFilesPerTrigger=1 each file is one micro-batch, so you can watch the watermark advance batch by batch." }
    ],
    workedExample: {
      cols: ["batch", "event time", "watermark (from prev batch)", "outcome"],
      rows: [
        ["0", "10:01..10:06", "none", "state opens; nothing final yet"],
        ["2", "10:33", "10:11", "watermark > 10:05 end → emit 10:00 & 10:05 windows"],
        ["3", "10:02 (late)", "10:23", "10:00 window already emitted → dropped (dropped=1)"],
        ["5", "— (no-data batch)", "10:40", "emits 10:20 & 10:30 windows"]
      ],
      note: "Follow the late 10:02 event in batch 3: the watermark carried in from batch 2 is already 10:23, well past the 10:05 end of its 10:00–10:05 window, which was emitted back in batch 2 — so the event is dropped (dropped=1) and the 10:00 window stays at count 2, never 3. Because append only emits a window once the watermark clears its end, the 10:20/10:30 windows surface in the no-data batch 5."
    },
    pitfall: {
      bad: '# no withWatermark: Spark can never decide a window is final\ncounts = (stream\n    .groupBy(F.window("ts", "5 minutes"), "user")\n    .count())\nq = counts.writeStream.outputMode("append")...  # rejected at planning',
      badNote: "An aggregation with no watermark never bounds its state, so the state store grows without limit as windows accumulate; worse, append output mode is rejected outright because Spark can never know when a window is final.",
      fix: 'counts = (stream\n    .withWatermark("ts", "10 minutes")\n    .groupBy(F.window("ts", "5 minutes"), "user")\n    .count())',
      fixNote: "withWatermark on ts — the same column the window uses — lets Spark finalize and evict a window once the watermark passes its end, bounding state and enabling append output."
    }
  };
  
  EN["30 · Idempotent Writes & Recovery"] = {
    templateNotes: [
      { code: '.option("txnAppId", "orders_loader").option("txnVersion", batch_id)', note: "Tags the write with a (who, which-batch) pair; Delta records the highest txnVersion per txnAppId and skips any write whose version it has already seen." },
      { code: 'load(batch_7, 7)\nload(batch_7, 7)   # retry after a crash: skipped', note: "Replaying the same batch with the same txnVersion is a guaranteed no-op, so a crash retry adds zero duplicate rows." },
      { code: '.mode("overwrite").option("replaceWhere", "d = \'2024-01-07\'")', note: "Scopes an overwrite to exactly the d='2024-01-07' slice it owns, rewriting only that day and leaving every other partition intact." },
      { code: 'spark.read.format("delta").load(path)', note: "Reads the latest committed version; because retries were skipped and the overwrite was scoped, the result has no duplicates and no lost rows." }
    ],
    workedExample: {
      cols: ["call", "txnAppId", "txnVersion", "vs stored version", "effect"],
      rows: [
        ["load(batch_7, 7)", "orders_loader", "7", "7 > none", "append 2 rows → Delta v0"],
        ["load(batch_7, 7) retry", "orders_loader", "7", "7 <= stored 7 → skip", "no-op, 0 rows written"],
        ["load(batch_8, 8)", "orders_loader", "8", "8 > stored 7", "append 1 row → Delta v1"],
        ["fix_7 replaceWhere d='2024-01-07'", "— (overwrite)", "—", "—", "rewrite only 01-07 slice → Delta v2"]
      ],
      note: "The second load(batch_7, 7) is a crash retry: Delta has already stored txnVersion 7 for app orders_loader, so 7 <= 7 and the entire append is skipped — zero duplicate rows and no new version. The final replaceWhere overwrite rewrites only the d='2024-01-07' partition, so the 2024-01-08 row (id 3) is preserved and the table ends with 3 rows, no duplicates."
    },
    pitfall: {
      bad: '# overwrite with no predicate: replaces the ENTIRE table, not one day\n(fix_7.write.format("delta").mode("overwrite").save(path))',
      badNote: "Without replaceWhere the overwrite drops every existing row and keeps only fix_7, so the untouched 2024-01-08 rows (id 3) vanish — you meant to fix one day and wiped the whole table.",
      fix: '(fix_7.write.format("delta").mode("overwrite")\n      .option("replaceWhere", "d = \'2024-01-07\'")\n      .save(path))',
      fixNote: "replaceWhere scopes the overwrite to the d='2024-01-07' partition, so only that day's rows are replaced and every other date is preserved."
    }
  };

  // ----- family 7 -----
  EN["31 · Broadcast Joins"] = {
    templateNotes: [
      { code: 'orders.join(products, "product_id")', note: "Default join: both the 200k-row orders and the 50-row products are hash-shuffled across the network, then sort-merged. Each side pays an Exchange." },
      { code: 'orders.join(F.broadcast(products), "product_id")', note: "Wrapping the tiny products side in F.broadcast ships one full copy to every executor, so each order matches its category locally and the 200k orders never shuffle." },
      { code: 'bcast.groupBy("category").agg(F.round(F.sum("amount")).alias("revenue"))', note: "With the join local, this groupBy by category is now the only Exchange (shuffle) left in the whole job." },
      { code: 'bcast.explain()', note: "Confirm the hint took effect: the plan should show BroadcastHashJoin, not SortMergeJoin." }
    ],
    workedExample: {
      cols: ["product_id", "amount", "category", "category_revenue"],
      rows: [
        ["7", "42", "Books (local lookup)", "Books: 42+31=73"],
        ["7", "31", "Books (local lookup)", "—"],
        ["23", "18", "Toys (local lookup)", "Toys: 18+12=30"],
        ["41", "55", "Home (local lookup)", "Home: 55"],
        ["23", "12", "Toys (local lookup)", "—"]
      ],
      note: "Follow the two product_id=7 rows (42 and 31): every executor already holds the whole 50-row products table, so it reads Books from its local copy with zero shuffle of the 200k orders. The groupBy then sums 42+31=73 for Books. Only that final groupBy moves data across the network."
    },
    pitfall: {
      bad: '# broadcasts the 200k fact, not the 50-row dim\nresult = F.broadcast(orders).join(products, "product_id")',
      badNote: "Shipping the 200k-row orders table to every executor floods the driver and executors with copies; it can hit broadcastTimeout or OOM the driver, the exact opposite of what broadcast is for.",
      fix: 'result = orders.join(F.broadcast(products), "product_id")',
      fixNote: "Broadcast only the tiny side (the 50-row products), so the large orders never shuffles and each executor joins against its local copy."
    }
  };
  
  EN["32 · Skew, Salting & AQE"] = {
    templateNotes: [
      { code: 'salted = orders.withColumn("salt", (F.rand(7) * N).cast("int"))', note: "Tags each order with a random 0..7 bucket. The seed 7 makes the salt deterministic so a stage retry reproduces the same buckets." },
      { code: 'dim = customers.crossJoin(spark.range(N).select(F.col("id").cast("int").alias("salt")))', note: "Replicates every customer row N=8 times, one per salt value, so a salted order can still find its customer on the new composite key." },
      { code: 'joined = salted.join(dim, ["customer_id", "salt"]).drop("salt")', note: "Joining on customer_id+salt spreads the hot key c1 across 8 tasks instead of piling all its rows into one straggler." },
      { code: 'partial = salted.groupBy("customer_id", "salt").agg(F.sum("amount").alias("s"))', note: "Stage 1: sum within each (customer_id, salt) pair, so c1's rows are split into 8 partial sums computed by 8 tasks." },
      { code: 'result = partial.groupBy("customer_id").agg(F.sum("s").alias("rev"))', note: "Stage 2: add c1's 8 partial sums back into one total. AQE skew handling covers sort-merge joins, not aggregations, so this two-stage sum is done by hand." }
    ],
    workedExample: {
      cols: ["customer_id", "salt", "amount", "stage1 (id,salt) sum", "stage2 rev"],
      rows: [
        ["c1", "0", "5", "(c1,0): 5", "—"],
        ["c1", "3", "8", "(c1,3): 8", "—"],
        ["c1", "6", "3", "(c1,6): 3", "—"],
        ["c1", "1", "6", "(c1,1): 6", "c1: ...=3185"],
        ["c2", "4", "7", "(c2,4): 7", "c2: 24"]
      ],
      note: "c1 is the hot key: thousands of its 4000 rows all hash to one task without salting. With salt, its rows scatter across buckets 0,1,3,6,... so stage 1 sums each bucket on a separate task, and stage 2 adds those partials back to c1's true revenue 3185. c2 and c3 are not hot, so each lands in a single bucket and needs no splitting."
    },
    pitfall: {
      bad: '# unseeded: a retried task re-rolls the salt\nsalted = orders.withColumn("salt", (F.rand() * N).cast("int"))',
      badNote: "With F.rand() unseeded, a task that reruns after a failure draws new salt values, so a row can land in a different bucket than the dim replica it needs. Rows silently drop from the join, or the totals shift between runs.",
      fix: 'salted = orders.withColumn("salt", (F.rand(7) * N).cast("int"))',
      fixNote: "A fixed seed (or a salt derived from a hash of a stable column) makes the salt reproducible, so retries and both join sides always agree on each row's bucket."
    }
  };
  
  EN["33 · Partitioning & File Layout"] = {
    templateNotes: [
      { code: 'sales.repartition("year", "month")', note: "Shuffles so all rows of one (year, month) meet in one task, so each folder is written by a single task as a few large files instead of hundreds of tiny ones." },
      { code: '.write.partitionBy("year", "month").mode("overwrite").parquet(path)', note: "Writes one folder per value, e.g. year=2024/month=3. The partition columns live in the folder names, not inside the Parquet files." },
      { code: '.filter((F.col("year") == 2024) & (F.col("month") == 3))', note: "A filter on the partition columns prunes to the single year=2024/month=3 folder; the other 23 folders are never opened." },
      { code: 'fewer = sales.coalesce(2)', note: "Narrow transform: merges existing partitions down to 2 with no shuffle." },
      { code: 'even = sales.repartition(8, "customer_id")', note: "Wide transform: a full shuffle into 8 evenly sized partitions keyed by customer_id." }
    ],
    workedExample: {
      cols: ["customer_id", "amount", "year", "month", "read?"],
      rows: [
        ["c1", "42", "2024", "3", "read (year=2024/month=3)"],
        ["c2", "18", "2024", "3", "read (same folder)"],
        ["c3", "55", "2023", "7", "skipped (folder pruned)"],
        ["c4", "12", "2024", "1", "skipped (folder pruned)"]
      ],
      note: "The write lays 1200 rows into 24 folders, one per (year, month). The query filters year=2024 AND month=3, so Spark lists only the year=2024/month=3 folder and reads c1 and c2, skipping c3 (2023/7) and c4 (2024/1) without opening their files. That prunes 1200 rows down to the 50 in that one folder."
    },
    pitfall: {
      bad: '# customer_id has millions of values -> millions of tiny folders\nsales.write.partitionBy("customer_id").parquet(path)',
      badNote: "One folder per customer_id creates millions of directories each holding a handful of rows. The metadata explosion makes both the write and later file listing crawl: the classic small-files problem.",
      fix: '(sales.repartition("year", "month")\n      .write.partitionBy("year", "month").parquet(path))',
      fixNote: "Partition only by low-cardinality filter columns like year and month so folders stay few and large; use Z-order or liquid clustering for finer skipping within the files."
    }
  };
  
  EN["34 · Read the Plan & Cache"] = {
    templateNotes: [
      { code: 'orders.join(customers, "customer_id").filter(F.col("amount") > 100)', note: "Catalyst pushes the amount > 100 filter below the join, so rows like 12/40 and 3/80 drop before they ever join, not after." },
      { code: '.groupBy("region").agg(F.sum("amount").alias("rev"))', note: "This groupBy is the one Exchange (shuffle) in the plan. Read explain bottom-up and count Exchange nodes to see every shuffle." },
      { code: 'summary = q.cache()', note: "Lazy: it only marks q to be cached. Nothing is computed yet." },
      { code: 'summary.count()', note: "Action 1 runs the whole lineage once and fills the cache (an InMemoryRelation)." },
      { code: 'summary.show()', note: "Action 2 reads from the cache instead of recomputing the join and groupBy. The cache pays off only because two actions reuse it." },
      { code: 'summary.unpersist()', note: "Frees the cached blocks once the last action is done." }
    ],
    workedExample: {
      cols: ["customer_id", "amount", "region", "kept? (amount>100)", "region rev"],
      rows: [
        ["12", "250", "West", "kept", "West: 250"],
        ["12", "40", "—", "dropped (40 <= 100, below join)", "—"],
        ["7", "310", "East", "kept", "East: 310+150=460"],
        ["3", "80", "—", "dropped (80 <= 100)", "—"],
        ["7", "150", "East", "kept", "—"]
      ],
      note: "Follow customer 7's two kept rows (310 and 150): the amount > 100 filter is pushed below the join, so the 40 and 80 rows never even join, then the groupBy sums 310+150=460 for East. The first .count() computes all of this and fills the cache; the following .show() reads that cached 2-row result instead of re-running the join."
    },
    pitfall: {
      bad: '# no cache: each action re-runs the whole join + groupBy\nq.count()   # computes the lineage once\nq.show()    # computes the SAME lineage again',
      badNote: "Every action re-runs the entire lineage, so the expensive join and groupBy execute twice; the second action recomputes work the first already did.",
      fix: 'summary = q.cache()\nsummary.count()   # action 1: computes and fills the cache\nsummary.show()    # action 2: reads the cache\nsummary.unpersist()',
      fixNote: "cache() lets later actions read the InMemoryRelation instead of recomputing, and unpersist() frees that memory once the last action is done."
    }
  };
  
  EN["35 · UDFs, pandas UDFs & RDDs"] = {
    templateNotes: [
      { code: '@F.udf("string")\ndef band_udf(s):\n    if s is None:\n        return None', note: "A row UDF: Spark pickles each salary to a Python worker (BatchEvalPython). It receives raw None for nulls, so you must guard it by hand or it crashes." },
      { code: '@F.pandas_udf("double")\ndef log_pay(s: pd.Series) -> pd.Series:\n    return np.log10(s)', note: "A vectorized UDF: Spark hands it a whole Arrow batch as a pandas Series (ArrowEvalPython), so np.log10 runs on the batch at once, far faster than row-at-a-time." },
      { code: 'native = F.when(F.col("salary") >= 150000, "High").otherwise("Low")', note: "The same banding expressed natively, which stays in JVM whole-stage codegen and needs no Python round-trip at all." },
      { code: 'band_udf("salary")  vs  native', note: "Same answer, very different cost: on 3M rows band_udf runs about 1.14 s while the native when runs about 0.07 s, roughly 16x apart." },
      { code: 'sc.parallelize(lines).flatMap(str.split).map(lambda w: (w, 1)).reduceByKey(lambda a, b: a + b)', note: "The RDD word count: reduceByKey combines counts per partition before the shuffle, unlike groupByKey which ships every value across the network." }
    ],
    workedExample: {
      cols: ["name", "salary", "via_udf", "via_native", "log10"],
      rows: [
        ["Asha", "165000", "High (165000>=150000)", "High", "log10(165000)=5.22"],
        ["Ravi", "128000", "Low (128000<150000)", "Low", "log10(128000)=5.11"],
        ["Mei", "null", "— (None guard -> null)", "— (isNotNull false)", "— (null in, null out)"]
      ],
      note: "Follow Asha's 165000: the row UDF pickles it to Python and returns High (BatchEvalPython), the native when returns the identical High without ever leaving the JVM, and the pandas_udf's np.log10(165000)=5.22 runs over its Arrow batch. On Mei's null, band_udf hits its `if s is None` guard and the native branch is gated by isNotNull, so both yield null instead of erroring."
    },
    pitfall: {
      bad: '# UDF in the filter: Parquet cannot push the predicate down\nhigh = employees.filter(band_udf("salary") == "High")',
      badNote: "Because the filter calls a Python UDF, Catalyst cannot push it into the Parquet scan; Spark reads every row and ships it to a Python worker instead of skipping row groups at the file level.",
      fix: 'high = employees.filter(F.col("salary") >= 150000)',
      fixNote: "A native column predicate pushes down into the Parquet reader, so whole row groups are skipped before any data reaches Python."
    }
  };
  Object.keys(EN).forEach(function (k) {
    if (T[k]) { T[k].templateNotes = EN[k].templateNotes; T[k].workedExample = EN[k].workedExample; T[k].pitfall = EN[k].pitfall; }
  });
  // <<<ENRICH_END>>>

  window.PYSPARK.PATTERN35_THEORY = T;
})();
