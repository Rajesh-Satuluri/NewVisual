// iq-levels.js — a difficulty rating for every interview question, like the
// Kafka Study Hub's per-question levels. One string per module: the n-th
// letter rates the module's n-th IQ entry (e = easy, m = medium, h = hard).
// sim/iq-hub.test.mjs checks that every module has exactly one letter per
// question, so adding, removing or reordering a question forces a re-rating.
//
// Rubric (see IQ-STANDARD.md):
//   easy   — define or recall one concept; no mechanism detail needed.
//   medium — explain how something works, compare two options, or work a
//            standard example.
//   hard   — a scenario or troubleshooting question, a trade-off or design
//            judgement, or the interaction of several features and their
//            edge cases (precedence, overrides, gotchas).

export const IQ_LEVELS = {
  // ── Supply ────────────────────────────────────────────────────────────────
  'why-planning': 'emm',
  'planning-language': 'eme',
  'sc-basics': 'eme',
  'what-is-solver': 'mem',
  'obo-heuristic': 'mme',
  'demand-sorting': 'mhm',
  'three-phases': 'mmh',
  'network-types': 'emm',
  'nodes-graphs': 'emh',
  'planning-horizon': 'emm',
  'inventory': 'ehm',
  'demand-inputs': 'emh',
  'activity-params': 'emh',
  'capacity': 'mhmh',
  'safety-stock': 'mmhm',
  'wip': 'mmh',
  'lot-sizing': 'mmhh',
  'objective-rank-list': 'emh',
  'sourcing-logic': 'mhh',
  'pegging': 'mhm',
  'excess-cleanup': 'mhh',
  'solver-outputs': 'mhm',
  'rca': 'mmh',
  'debug': 'mmmh',
  'invocation': 'mmm',
  'lot-based': 'mmh',
  'supply-code': 'mmh',
  'shelf-life': 'mmh',
  'class-based-planning': 'mhm',
  'no-carry': 'mhh',
  'yield-time-varying': 'ehm',
  'co-products': 'mhm',
  'multi-step-routing': 'mmh',
  'special-models': 'mmmh',
  'optimization': 'hhh',
  'performance': 'mmm',
  'config-ui': 'eme',
  'deployment': 'mme',

  // ── Demand ────────────────────────────────────────────────────────────────
  'dp-what-is-dp': 'emmh',
  'dp-demand-types': 'emm',
  'dp-process': 'memm',
  'dp-planning-vs-forecasting': 'emh',
  'dp-sensing-shaping': 'emmh',
  'dp-aggregate-mbe': 'eemh',
  'dp-horizon-cycle': 'memm',
  'dp-granularity': 'eemm',
  'dp-demand-function': 'emmm',
  'dp-data-exploration': 'meem',
  'dp-outliers': 'emmh',
  'dp-correlation-regression': 'emhme',
  'dp-segmentation': 'emmh',
  'dp-judgment': 'mmem',
  'dp-model-types': 'ehm',
  'dp-naive': 'eem',
  'dp-ses': 'mmm',
  'dp-holt': 'mmm',
  'dp-holt-winters': 'hmm',
  'dp-arima': 'mmh',
  'dp-causal': 'emm',
  'dp-qualitative': 'mme',
  'dp-accuracy': 'hmmh',
  'dp-backtesting': 'emh',
  'dp-best-fit': 'mmh',
  'dp-lag-accuracy': 'mmh',
  'dp-fva': 'mhm',
  'dp-top-down-bottom-up': 'mmmh',
  'dp-disaggregation': 'mmhm',
  'dp-consensus': 'emmh',
  'dp-ml-basics': 'mmhhe',
  'dp-deep-learning': 'mmh',
  'dp-cml-drivers': 'mmh',
  'dp-cml-objective': 'mhh',
  'dp-cml-strategy': 'mmhhh',
  'dp-cml-slicing': 'mmhh',
  'dp-multi-level': 'mhhh',
  'dp-explainability': 'hmmh',
  'dp-capability-map': 'mmmh',
  'dp-data-foundation': 'mmm',
  'dp-npi-promo': 'mmhm',
  'dp-collab-exceptions': 'hmm',
  'dp-dsi': 'mhmhm',
  'dp-market-intel': 'emmm',
  'dp-rolling-forecast': 'emm',
  'dp-time-fence': 'ehm',
  'dp-to-supply': 'mhh',
  'dp-cross': 'mhhmmmhhhhhhhhmhhmhhhh',
};

const WORD = { e: 'easy', m: 'medium', h: 'hard' };

/** The rated level of question `idx` in `moduleId`, or null if it has no rating. */
export const ratedLevel = (moduleId, idx) => WORD[IQ_LEVELS[moduleId]?.[idx]] || null;
