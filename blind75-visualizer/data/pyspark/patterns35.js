/*
 * patterns35.js — a THIRD lens over the PySpark practice problems.
 *
 * The default sidebar groups by PATTERN (the 16 lab categories) and a second
 * lens groups by DOMAIN (business subject). This file adds the "35 Patterns"
 * lens: the fine-grained interview taxonomy from the companion PDF
 * "PySpark: 35 Patterns to Ace Any Data Interview" — 35 patterns across 7
 * families, in the PDF's exact order.
 *
 * Mapping is authoritative: it is the PAT column of the PDF's "All 191 Problems
 * Index" (every problem -> its pattern number), keyed here by question number
 * (lc) exactly like domains.js and importance.js. Within a pattern, problems are
 * sorted by lc (the PDF's Q-order). Any lc not in the PDF falls into "Other".
 *
 * Exposes on window.PYSPARK:
 *   PATTERNS35        lc  -> pattern label ("11 · Equi Joins & Row Inflation")
 *   PATTERN35_ORDER   ordered list of the 35 labels (patterns 01 -> 35)
 *   PATTERN35_ICON    label -> family icon
 *   PATTERN35_FAMILY  label -> family name (for the sidebar family dividers)
 */
(function () {
  if (!window.PYSPARK) return;

  // 7 families, each with its 5 patterns in PDF order. The third element of
  // every pattern is the list of question numbers (lc) the PDF assigns to it.
  var FAMILIES = [
    { family: "DataFrame Foundations", icon: "🧱", patterns: [
      ["01", "Select, Filter & Derive",         [1, 3, 4, 5, 6, 7, 8, 13, 17, 18, 19, 286]],
      ["02", "Nulls & Null-Aware Counts",        [9, 10, 11, 251, 252, 253, 255, 285, 289]],
      ["03", "Explicit Schema & Bad Records",    [2, 206, 294, 295, 296, 316, 317]],
      ["04", "Strings & Regex",                  [20, 202, 230, 231, 232, 233, 234, 235, 236, 237]],
      ["05", "Arrays, JSON & Explode",           [111, 112, 113, 114, 115, 116, 117, 118, 245]]
    ] },
    { family: "Aggregation & Reshaping", icon: "Σ", patterns: [
      ["06", "GroupBy + Aggregate",              [14, 21, 22, 23, 24, 33, 35]],
      ["07", "Filter on Aggregates",             [25, 26, 34]],
      ["08", "Dates: Parse & Bucket",            [15, 16, 40, 42, 43, 119]],
      ["09", "Percentiles & Outliers",           [260, 261, 262, 263, 264, 265, 305, 306, 307]],
      ["10", "Pivot & Conditional Aggregation",  [159, 201]]
    ] },
    { family: "Joins", icon: "⋈", patterns: [
      ["11", "Equi Joins & Row Inflation",       [51, 52, 55, 56, 57, 58, 287]],
      ["12", "Anti, Semi & the NOT IN Trap",     [53, 54, 250, 254]],
      ["13", "Self Joins: Managers & Pairs",     [270, 271, 272, 274, 308, 309]],
      ["14", "Hierarchies: Iterative Joins",     [273, 275]],
      ["15", "As-Of & Range Joins",              [84, 100, 208]]
    ] },
    { family: "Window Functions", icon: "🪟", patterns: [
      ["16", "Running Totals & Share of Total",  [71, 73, 209, 291]],
      ["17", "Lag / Lead Deltas",                [74, 75, 76, 77, 78, 88, 92, 93]],
      ["18", "Ranking & Top-N per Group",        [61, 62, 63, 64, 65, 156, 160]],
      ["19", "Dedup: Keep the Latest",           [12, 68, 69, 70, 256]],
      ["20", "Rolling Time Windows",             [89, 90, 91, 157, 210]]
    ] },
    { family: "Time-Series & Behaviour", icon: "⏱", patterns: [
      ["21", "Gaps & Islands",                   [85, 86, 104]],
      ["22", "N Consecutive Increases",          [80, 96, 133]],
      ["23", "Sessionization",                   [280, 281, 282, 283, 301, 302, 303]],
      ["24", "Cohort Retention",                 [44, 205]],
      ["25", "Funnels & First / Nth Events",     [83, 155, 158, 304]]
    ] },
    { family: "Lakehouse, CDC & Streaming", icon: "🌊", patterns: [
      ["26", "MERGE Upsert & CDC Apply",         [204, 211, 217, 220]],
      ["27", "SCD Type 2 History",               [203, 313]],
      ["28", "Snapshot Diff & Change Detection", [212, 310, 311, 312]],
      ["29", "Streaming: Watermarks",            [214, 215, 216, 221, 315]],
      ["30", "Idempotent Writes & Recovery",     [219, 222, 314]]
    ] },
    { family: "Performance & Internals", icon: "⚡", patterns: [
      ["31", "Broadcast Joins",                  [141, 154, 288]],
      ["32", "Skew, Salting & AQE",              [142, 207, 318]],
      ["33", "Partitioning & File Layout",       [145, 146, 149, 150, 213, 218]],
      ["34", "Read the Plan & Cache",            [148, 152, 153, 284, 293]],
      ["35", "UDFs, pandas UDFs & RDDs",         [240, 241, 242, 243, 244, 246, 290, 292, 297, 298, 299, 300]]
    ] }
  ];

  var ORDER = [];        // ordered pattern labels, 01 -> 35
  var ICON = {};         // label -> family icon
  var FAMILY = {};       // label -> family name
  var PATTERNS35 = {};   // lc -> label

  FAMILIES.forEach(function (fam) {
    fam.patterns.forEach(function (p) {
      var label = p[0] + " · " + p[1];
      ORDER.push(label);
      ICON[label] = fam.icon;
      FAMILY[label] = fam.family;
      p[2].forEach(function (lc) { PATTERNS35[lc] = label; });
    });
  });

  window.PYSPARK.PATTERNS35 = PATTERNS35;
  window.PYSPARK.PATTERN35_ORDER = ORDER;
  window.PYSPARK.PATTERN35_ICON = ICON;
  window.PYSPARK.PATTERN35_FAMILY = FAMILY;
})();
