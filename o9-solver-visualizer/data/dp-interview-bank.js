// dp-interview-bank.js — the aggregated Demand Planning interview bank.
//
// SINGLE SOURCE OF TRUTH (same approach as data/interview-bank.js): every module
// question is imported LIVE from the DP modules' own `IQ` exports, so editing a
// module's IQ updates this bank. Importing a module only evaluates its top level
// (IQ consts, FACTS/helper definitions) — no canvas, no engine run — measured at
// well under 0.1 s for all 47 modules in Node.
//
// On top of the module banks sits a small set of cross-module questions
// (data/dp/iq-cross.js) — the "walk me through it end to end" questions an
// interviewer asks that don't belong to any one module.
//
// Shapes:
//   DP_INTERVIEW      → [{ moduleId, label, group, questions:[{q,a,tip,links?}] }]
//                        (DP_MODULES order, grouped; cross-module entry last)
//   DP_ALL_QUESTIONS  → [{ id, moduleId, label, group, q, a, tip, links }]   (flat)
//   DP_GROUPS         → group names in curriculum order (+ the cross-module group)
//   DP_QUESTION_COUNT → DP_ALL_QUESTIONS.length
import { DP_MODULES, DP_GROUP_ORDER } from '../components/dp-curriculum.js';
import { IQ_CROSS, CROSS_ID, CROSS_LABEL, CROSS_GROUP } from './dp/iq-cross.js';

import { IQ as whatIsDp } from '../modules/dp/what-is-dp.js';
import { IQ as demandTypes } from '../modules/dp/demand-types.js';
import { IQ as process } from '../modules/dp/process.js';
import { IQ as planningVsForecasting } from '../modules/dp/planning-vs-forecasting.js';
import { IQ as sensingShaping } from '../modules/dp/sensing-shaping.js';
import { IQ as aggregateMbe } from '../modules/dp/aggregate-mbe.js';
import { IQ as horizonCycle } from '../modules/dp/horizon-cycle.js';
import { IQ as granularity } from '../modules/dp/granularity.js';
import { IQ as demandFunction } from '../modules/dp/demand-function.js';
import { IQ as dataExploration } from '../modules/dp/data-exploration.js';
import { IQ as outliers } from '../modules/dp/outliers.js';
import { IQ as correlationRegression } from '../modules/dp/correlation-regression.js';
import { IQ as segmentation } from '../modules/dp/segmentation.js';
import { IQ as judgment } from '../modules/dp/judgment.js';
import { IQ as modelTypes } from '../modules/dp/model-types.js';
import { IQ as naive } from '../modules/dp/naive.js';
import { IQ as ses } from '../modules/dp/ses.js';
import { IQ as holt } from '../modules/dp/holt.js';
import { IQ as holtWinters } from '../modules/dp/holt-winters.js';
import { IQ as arima } from '../modules/dp/arima.js';
import { IQ as causal } from '../modules/dp/causal.js';
import { IQ as qualitative } from '../modules/dp/qualitative.js';
import { IQ as accuracy } from '../modules/dp/accuracy.js';
import { IQ as backtesting } from '../modules/dp/backtesting.js';
import { IQ as bestFit } from '../modules/dp/best-fit.js';
import { IQ as lagAccuracy } from '../modules/dp/lag-accuracy.js';
import { IQ as fva } from '../modules/dp/fva.js';
import { IQ as topDownBottomUp } from '../modules/dp/top-down-bottom-up.js';
import { IQ as disaggregation } from '../modules/dp/disaggregation.js';
import { IQ as consensus } from '../modules/dp/consensus.js';
import { IQ as mlBasics } from '../modules/dp/ml-basics.js';
import { IQ as deepLearning } from '../modules/dp/deep-learning.js';
import { IQ as cmlDrivers } from '../modules/dp/cml-drivers.js';
import { IQ as cmlObjective } from '../modules/dp/cml-objective.js';
import { IQ as cmlStrategy } from '../modules/dp/cml-strategy.js';
import { IQ as cmlSlicing } from '../modules/dp/cml-slicing.js';
import { IQ as multiLevel } from '../modules/dp/multi-level.js';
import { IQ as explainability } from '../modules/dp/explainability.js';
import { IQ as capabilityMap } from '../modules/dp/capability-map.js';
import { IQ as dataFoundation } from '../modules/dp/data-foundation.js';
import { IQ as npiPromo } from '../modules/dp/npi-promo.js';
import { IQ as collabExceptions } from '../modules/dp/collab-exceptions.js';
import { IQ as dsi } from '../modules/dp/dsi.js';
import { IQ as marketIntel } from '../modules/dp/market-intel.js';
import { IQ as rollingForecast } from '../modules/dp/rolling-forecast.js';
import { IQ as timeFence } from '../modules/dp/time-fence.js';
import { IQ as toSupply } from '../modules/dp/to-supply.js';

// id → its live IQ array.
export const DP_IQ_BY_ID = {
  'dp-what-is-dp': whatIsDp,
  'dp-demand-types': demandTypes,
  'dp-process': process,
  'dp-planning-vs-forecasting': planningVsForecasting,
  'dp-sensing-shaping': sensingShaping,
  'dp-aggregate-mbe': aggregateMbe,
  'dp-horizon-cycle': horizonCycle,
  'dp-granularity': granularity,
  'dp-demand-function': demandFunction,
  'dp-data-exploration': dataExploration,
  'dp-outliers': outliers,
  'dp-correlation-regression': correlationRegression,
  'dp-segmentation': segmentation,
  'dp-judgment': judgment,
  'dp-model-types': modelTypes,
  'dp-naive': naive,
  'dp-ses': ses,
  'dp-holt': holt,
  'dp-holt-winters': holtWinters,
  'dp-arima': arima,
  'dp-causal': causal,
  'dp-qualitative': qualitative,
  'dp-accuracy': accuracy,
  'dp-backtesting': backtesting,
  'dp-best-fit': bestFit,
  'dp-lag-accuracy': lagAccuracy,
  'dp-fva': fva,
  'dp-top-down-bottom-up': topDownBottomUp,
  'dp-disaggregation': disaggregation,
  'dp-consensus': consensus,
  'dp-ml-basics': mlBasics,
  'dp-deep-learning': deepLearning,
  'dp-cml-drivers': cmlDrivers,
  'dp-cml-objective': cmlObjective,
  'dp-cml-strategy': cmlStrategy,
  'dp-cml-slicing': cmlSlicing,
  'dp-multi-level': multiLevel,
  'dp-explainability': explainability,
  'dp-capability-map': capabilityMap,
  'dp-data-foundation': dataFoundation,
  'dp-npi-promo': npiPromo,
  'dp-collab-exceptions': collabExceptions,
  'dp-dsi': dsi,
  'dp-market-intel': marketIntel,
  'dp-rolling-forecast': rollingForecast,
  'dp-time-fence': timeFence,
  'dp-to-supply': toSupply,
};

const moduleEntries = DP_MODULES
  .filter(m => Array.isArray(DP_IQ_BY_ID[m.id]) && DP_IQ_BY_ID[m.id].length)
  .map(m => ({ moduleId: m.id, label: m.label, group: m.group, questions: DP_IQ_BY_ID[m.id] }));

export const DP_INTERVIEW = [
  ...moduleEntries,
  { moduleId: CROSS_ID, label: CROSS_LABEL, group: CROSS_GROUP, questions: IQ_CROSS },
];

// Flat list, convenient for search / random draws. Module questions link to
// their own module; cross-module questions carry their own `links`.
export const DP_ALL_QUESTIONS = DP_INTERVIEW.flatMap(entry =>
  entry.questions.map((qq, i) => ({
    id: `${entry.moduleId}:${i}`,
    moduleId: entry.moduleId,
    label: entry.label,
    group: entry.group,
    q: qq.q,
    a: qq.a,
    tip: qq.tip,
    links: Array.isArray(qq.links) && qq.links.length ? qq.links : (entry.moduleId === CROSS_ID ? [] : [entry.moduleId]),
  }))
);

// Curriculum group order, then the cross-module group.
export const DP_GROUPS = [
  ...DP_GROUP_ORDER.filter(g => DP_INTERVIEW.some(e => e.group === g)),
  CROSS_GROUP,
];

export const DP_QUESTION_COUNT = DP_ALL_QUESTIONS.length;
export const DP_MODULE_QUESTION_COUNT = moduleEntries.reduce((s, e) => s + e.questions.length, 0);
