// iq-must.js — the "Must learn" tag: questions most likely to come up in an
// o9 Supply Chain Solver or Demand Planning interview. Values are the 0-based
// positions of questions in each module's IQ export. sim/iq-hub.test.mjs checks
// every position exists, so removing or reordering a question forces a review.
//
// This is a judgement, not measured interview data. A question is tagged when
// it meets at least one of these and is not a niche configuration detail:
//   1. Core concept — the idea a whole module rests on, which an interviewer
//      uses to check basic understanding (what the solver is, how demands are
//      sorted, pegging, RCA; accuracy metrics, smoothing, consensus).
//   2. Classic scenario — the "what would you do" questions interviewers ask
//      again and again (a demand is short, MAPE vs WMAPE, accuracy dropped,
//      sales wants to raise the forecast).
//   3. Hand-off between the two sides — how the forecast becomes supply
//      demand and what comes back.
// Roughly three in ten questions are tagged, so the list stays short enough
// to revise the night before an interview.

export const IQ_MUST = {
  // ── Supply ────────────────────────────────────────────────────────────────
  'why-planning': [2],           // constrained vs unconstrained
  'planning-language': [0, 1],   // net requirement; lead-time offset, plan backward
  'sc-basics': [1],              // which direction the solver traverses
  'what-is-solver': [0, 2],      // architecture; heuristic vs optimiser
  'obo-heuristic': [1],          // two demands, one scarce stock
  'demand-sorting': [0, 2],      // sort keys; why the order decides the plan
  'three-phases': [0, 1],        // JIT / build-ahead / late; BAL and BLL
  'network-types': [0],
  'nodes-graphs': [0],
  'planning-horizon': [1],       // demands outside the horizon or before current
  'inventory': [1],              // BOH vs ER, phantom shortages
  'capacity': [0, 1],            // capacity vs material; overtime bands
  'safety-stock': [0, 1],        // TARGET_LEVEL vs MIN_MAX; SS vs demand order
  'wip': [0],
  'lot-sizing': [0],
  'objective-rank-list': [0],
  'sourcing-logic': [0],         // choosing between alternates
  'pegging': [0, 1],             // what pegging is; FIFO vs Pegging ID
  'excess-cleanup': [0],
  'solver-outputs': [0],
  'rca': [0, 1],                 // what RCA gives; material vs capacity short
  'debug': [0, 3],               // plan sanity checks; troubleshoot a short demand
  'invocation': [1, 2],          // constrained flags; incremental plan
  'class-based-planning': [0],   // hard pegging vs class-based
  'no-carry': [0],

  // ── Demand ────────────────────────────────────────────────────────────────
  'dp-what-is-dp': [0, 1],       // definition; effect of a biased forecast
  'dp-demand-types': [0],
  'dp-process': [0, 1],          // the cycle; why cleanse history
  'dp-planning-vs-forecasting': [0],
  'dp-sensing-shaping': [0],
  'dp-aggregate-mbe': [0],       // management by exception
  'dp-horizon-cycle': [0],
  'dp-granularity': [0],
  'dp-outliers': [0, 3],         // what an outlier is; is a promo spike one?
  'dp-segmentation': [0, 1],     // why segment; ADI and CV²
  'dp-judgment': [0],            // when to override
  'dp-model-types': [0, 1],      // quantitative vs qualitative; forecasting a launch
  'dp-naive': [0],
  'dp-ses': [0, 1],
  'dp-holt': [1],
  'dp-holt-winters': [1],        // additive vs multiplicative
  'dp-causal': [0],
  'dp-accuracy': [0, 1, 3],      // MAPE vs WMAPE; accuracy vs bias; zero sales
  'dp-backtesting': [0, 1],
  'dp-best-fit': [0, 2],
  'dp-lag-accuracy': [0],
  'dp-fva': [0, 1],
  'dp-top-down-bottom-up': [0],
  'dp-disaggregation': [0],
  'dp-consensus': [0, 3],        // why consensus; a biased sales input
  'dp-ml-basics': [0, 1],        // ML vs classical; overfitting
  'dp-cml-drivers': [0],
  'dp-cml-objective': [0],       // why Tweedie
  'dp-cml-strategy': [0],        // direct vs recursive vs hybrid
  'dp-explainability': [2],      // SHAP
  'dp-npi-promo': [0, 2],        // no history; forecasting a promotion
  'dp-collab-exceptions': [0],
  'dp-dsi': [0],
  'dp-time-fence': [0],
  'dp-to-supply': [0],
  'dp-cross': [0, 1, 2, 4, 6, 7, 14, 18], // end-to-end process, stat vs ML, accuracy dropped,
                                          // metric for leadership, intermittent part, +20% request,
                                          // stock-outs in history, forecast nervousness
};

const SETS = Object.fromEntries(Object.entries(IQ_MUST).map(([k, v]) => [k, new Set(v)]));

/** True if question `idx` of `moduleId` is tagged "Must learn". */
export const isMust = (moduleId, idx) => !!SETS[moduleId]?.has(idx);
