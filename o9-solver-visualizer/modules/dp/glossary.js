// glossary.js — Demand Planning glossary (Phase 7 reference page).
//
// DP_TERMS is a contract: the Review Center imports it for flashcards.
// Shape: { t: term, d: definition (HTML ok), c: category (a DP group name),
//          m: 'dp-<module id>' that teaches it }.
// Definitions are written for this tool. Where a term is an o9 product name
// that the Product Guide only lists, the definition says it is taught at map
// level; where a rule of thumb is general practice rather than course
// material, it says so.
import { DP_MODULES, DP_GROUP_ORDER } from '../../components/dp-curriculum.js';

const F = 'DP Foundations', FR = 'Framing the Forecast', SM = 'Statistical Models', AB = 'Accuracy & Best Fit',
  HC = 'Hierarchy & Consensus', ML = 'ML Forecasting', O9 = 'o9 DP Platform', DS = 'Demand–Supply Integration';

export const DP_TERMS = [
  // ── DP Foundations ──
  { t: 'Demand Planning', c: F, m: 'dp-what-is-dp', d: 'The recurring business process that turns history, market knowledge and commercial plans into an agreed, time-phased view of future demand that finance, sales and supply all plan from. Forecasting is one step inside it.' },
  { t: 'Forecast', c: F, m: 'dp-planning-vs-forecasting', d: 'A numeric estimate of future demand for a given item, location and period, made with stated assumptions. A forecast predicts; a <em>plan</em> is what the business commits to after judgment and constraints are applied.' },
  { t: 'Independent Demand', c: F, m: 'dp-demand-types', d: 'Demand for a finished item that comes from outside the company (customers, channels) and therefore has to be <strong>forecast</strong> — e.g. CITY-BIKE sales at DC-NORTH.' },
  { t: 'Dependent Demand', c: F, m: 'dp-demand-types', d: 'Demand for components that is <strong>derived</strong> from the plan of the parent item through its bill of materials — e.g. wheels needed for planned bikes. It is calculated by supply planning, not forecast. A spare wheel sold to a customer is independent demand even though the same part is also a component.' },
  { t: 'Demand Planning Cycle', c: F, m: 'dp-process', d: 'The repeating sequence each period: gather and cleanse data, generate the statistical forecast, enrich it with market input, reach consensus, publish to supply and finance, then measure accuracy to improve the next cycle.' },
  { t: 'Demand Sensing', c: F, m: 'dp-sensing-shaping', d: 'Using short-horizon, high-frequency signals (orders, point-of-sale, shipments, weather) to correct the next few weeks of forecast faster than the monthly cycle could.' },
  { t: 'Demand Shaping', c: F, m: 'dp-sensing-shaping', d: 'Deliberately influencing demand — price, promotion, product mix, channel — so it fits supply or margin goals better. Sensing reads demand; shaping moves it.' },
  { t: 'Aggregate Planning', c: F, m: 'dp-aggregate-mbe', d: 'Planning volumes at a summarised level (family, region, month) where the signal is stable, before splitting to detail. Aggregates are more accurate than their parts because random errors partly cancel.' },
  { t: 'Management by Exception', c: F, m: 'dp-aggregate-mbe', d: 'Letting the system plan the bulk of series automatically and routing planner attention only to the few that break agreed thresholds (large error, bias, unusual change) — usually ranked by value at risk.' },

  // ── Framing the Forecast ──
  { t: 'Forecast Horizon', c: FR, m: 'dp-horizon-cycle', d: 'How far ahead a forecast reaches. Its length is set by the decision it feeds: weeks for replenishment, months for production and capacity, years for strategic investment.' },
  { t: 'Forecast Version (Snapshot)', c: FR, m: 'dp-horizon-cycle', d: 'A frozen copy of the forecast as published in a particular cycle. Keeping versions is what makes lag accuracy, the forecast waterfall and FVA measurable later.' },
  { t: 'Granularity (Grain)', c: FR, m: 'dp-granularity', d: 'The combination of dimensions and time bucket a number exists at, e.g. item × DC × channel × month. Lower grain = closer to execution but noisier.' },
  { t: 'Planning Level', c: FR, m: 'dp-granularity', d: 'The grain at which the forecast is generated and edited — often higher than the execution grain so there is enough signal — before it is split down by mix and rolled up for reporting.' },
  { t: 'Demand Function', c: FR, m: 'dp-demand-function', d: 'A description of demand as baseline × (or +) the effect of its drivers: trend, season, price, promotion, events, competition. It tells you which drivers a model must see to explain the history.' },
  { t: 'Baseline Demand', c: FR, m: 'dp-demand-function', d: 'What would sell without promotions or one-off events. Planners forecast the baseline statistically and add event lifts on top, so a past promotion does not inflate the future baseline.' },
  { t: 'Data Cleansing', c: FR, m: 'dp-data-exploration', d: 'Preparing history before modelling: fixing gaps and errors, separating promotions and one-offs, adjusting stockout periods, realigning history after product changes. Models learn whatever the history says, errors included.' },
  { t: 'Outlier', c: FR, m: 'dp-outliers', d: 'A history point far outside the series’ normal pattern without a recurring cause. Detected with rules such as z-score (|z| above a cut), IQR fences or a rolling band, then capped, replaced by an expected value or interpolated.' },
  { t: 'Correlation (Pearson r)', c: FR, m: 'dp-correlation-regression', d: 'A number from −1 to +1 measuring how strongly two series move together linearly. It says nothing about cause, and a shared trend or season can create a high r between unrelated series.' },
  { t: 'Regression (OLS)', c: FR, m: 'dp-correlation-regression', d: 'Fitting demand = a + b₁x₁ + … by minimising the sum of squared errors. The coefficients estimate each driver’s effect; R² gives the share of variance explained in-sample.' },
  { t: 'ABC / XYZ Segmentation', c: FR, m: 'dp-segmentation', d: '<em>ABC</em> ranks series by cumulative volume or value (A = the few that make most of it); <em>XYZ</em> ranks them by variability (coefficient of variation). Together they decide where planner time and which model families go.' },
  { t: 'Demand Class (ADI / CV²)', c: FR, m: 'dp-segmentation', d: 'Classifies a series by <em>ADI</em> (average interval between non-zero periods) and <em>CV²</em> (squared coefficient of variation of non-zero sizes) into smooth, erratic, intermittent or lumpy. The usual cut-offs 1.32 and 0.49 are general practice, not course material.' },
  { t: 'Seasonality', c: FR, m: 'dp-segmentation', d: 'A pattern that repeats with a fixed period (e.g. 12 months). Checked with autocorrelation at the season lag after removing trend; the model must have a season component if it is present.' },
  { t: 'Forecast Override', c: FR, m: 'dp-judgment', d: 'A manual change a planner or stakeholder makes to the statistical number. Valuable when it adds information the model lacks (a lost customer, a launch); harmful when it adds optimism or politics — which FVA reveals.' },

  // ── Statistical Models ──
  { t: 'Time-Series vs Causal vs Qualitative', c: SM, m: 'dp-model-types', d: '<em>Time-series</em> models project the series’ own past; <em>causal</em> models explain demand with drivers (price, promo, indicators); <em>qualitative</em> methods use expert judgment where data is missing, e.g. for new products.' },
  { t: 'Naïve Forecast', c: SM, m: 'dp-naive', d: 'Next period = last actual (seasonal naïve: = same period last season). The benchmark every model and every human step must beat, which is why FVA starts from it.' },
  { t: 'Moving Average', c: SM, m: 'dp-naive', d: 'Forecast = average of the last <em>k</em> actuals. Larger k smooths more noise but reacts later to change; it cannot follow a trend or season.' },
  { t: 'Single Exponential Smoothing (SES)', c: SM, m: 'dp-ses', d: 'Level-only model: new level = α·actual + (1 − α)·old level. Past observations get geometrically decaying weights. Flat forecast; suited to series with no trend or season.' },
  { t: 'Smoothing Constant (α, β, γ)', c: SM, m: 'dp-ses', d: 'Weights between 0 and 1 that set how fast each component reacts: α for level, β for trend, γ for season. High = reactive but nervous; low = stable but slow. Usually tuned on history.' },
  { t: 'Holt (Double Exponential Smoothing)', c: SM, m: 'dp-holt', d: 'Adds a smoothed trend (slope) to SES. The h-step forecast is level + h × trend, so it extrapolates a straight line — undamped, which can overshoot on long horizons.' },
  { t: 'Holt–Winters (Triple Exponential Smoothing)', c: SM, m: 'dp-holt-winters', d: 'Level + trend + seasonal indices, each with its own smoothing constant. Needs at least two full seasons of history to start.' },
  { t: 'Additive vs Multiplicative Seasonality', c: SM, m: 'dp-holt-winters', d: '<em>Additive</em>: the seasonal swing is a fixed number of units (+30 in May). <em>Multiplicative</em>: it is a factor (×1.15), so the swing grows with the level. Use multiplicative when peaks scale with volume.' },
  { t: 'Seasonal Index', c: SM, m: 'dp-holt-winters', d: 'How far a period typically sits from the de-seasonalised level — an offset in units (additive) or a ratio (multiplicative). Additive indices sum to about 0 across a season; multiplicative ones average about 1.' },
  { t: 'Stationarity', c: SM, m: 'dp-arima', d: 'A series whose mean, variance and autocorrelation do not change over time. ARIMA’s autoregressive part assumes it, so trending series are differenced first.' },
  { t: 'Differencing', c: SM, m: 'dp-arima', d: 'Replacing a series by its period-to-period changes (y<sub>t</sub> − y<sub>t−1</sub>). One difference removes a linear trend; the <em>d</em> in ARIMA(p, d, q) counts how many times it is applied.' },
  { t: 'Autocorrelation (ACF)', c: SM, m: 'dp-arima', d: 'The correlation of a series with itself k periods earlier. A strong value at lag 12 signals annual seasonality; a slowly decaying ACF signals non-stationarity.' },
  { t: 'ARIMA', c: SM, m: 'dp-arima', d: 'AutoRegressive Integrated Moving Average: difference the series <em>d</em> times, then model it from its own <em>p</em> past values and <em>q</em> past errors. Powerful on stable, long histories; harder to explain to planners.' },
  { t: 'Causal Model', c: SM, m: 'dp-causal', d: 'A model that forecasts demand from drivers such as price, promotion or indicators. It needs future values of those drivers — known plans, or forecasts of them.' },
  { t: 'Croston’s Method', c: SM, m: 'dp-model-types', d: 'For intermittent demand: smooth the non-zero sizes and the intervals between them separately; forecast rate = size ÷ interval. General practice rather than course material.' },
  { t: 'Delphi Method', c: SM, m: 'dp-qualitative', d: 'Structured expert forecasting: anonymous estimates, shared summary with reasons, repeated rounds until views converge. Anonymity limits anchoring on the most senior voice.' },
  { t: 'Sales-Force Composite', c: SM, m: 'dp-qualitative', d: 'Bottom-up forecast built from each salesperson’s estimate for their accounts. Close to customers but prone to bias (optimism, or sandbagging when tied to quotas).' },

  // ── Accuracy & Best Fit ──
  { t: 'Forecast Error', c: AB, m: 'dp-accuracy', d: 'e = forecast − actual in this tool, so positive error = over-forecast. Some companies use actual − forecast; always state the convention before quoting bias.' },
  { t: 'MAD (Mean Absolute Deviation)', c: AB, m: 'dp-accuracy', d: 'Average of |error| in units. Easy to explain; not comparable across items of different size.' },
  { t: 'MAPE', c: AB, m: 'dp-accuracy', d: 'Mean of |error| ÷ actual per period. Scale-free, but undefined at zero actuals and inflated by small ones, so it over-weights low-volume periods.' },
  { t: 'WMAPE', c: AB, m: 'dp-accuracy', d: 'Σ|error| ÷ Σactual — MAPE weighted by volume. The usual planning KPI; accuracy is often reported as 1 − WMAPE.' },
  { t: 'Bias', c: AB, m: 'dp-accuracy', d: 'Σerror ÷ Σactual: the systematic direction of error. Positive bias (with forecast − actual) means over-forecasting, which builds inventory; negative bias causes shortages.' },
  { t: 'Tracking Signal', c: AB, m: 'dp-accuracy', d: 'Cumulative error ÷ MAD — bias measured in MADs. A value drifting beyond about ±4 is a common alarm that the model no longer fits (general practice).' },
  { t: 'RMSE', c: AB, m: 'dp-accuracy', d: 'Square root of mean squared error. Penalises large misses more than MAD does, and is the error that most model fitting minimises.' },
  { t: 'Backtesting', c: AB, m: 'dp-backtesting', d: 'Scoring a model on history it was not trained on, by pretending to stand at past dates and forecasting forward. In-sample fit is not evidence of forecast skill.' },
  { t: 'Holdout', c: AB, m: 'dp-backtesting', d: 'The simplest backtest: keep the last few periods aside, train on the rest, forecast the held-out periods and score them. One origin, so the score depends on one stretch of time.' },
  { t: 'Rolling-Origin Evaluation', c: AB, m: 'dp-backtesting', d: 'Repeat the holdout from several successive cut points and pool the scores. More stable than a single holdout and lets you report error by lag.' },
  { t: 'Best-Fit Selection', c: AB, m: 'dp-best-fit', d: 'Per series, backtest the candidate models allowed for its segment and pick the one with the lowest error metric (e.g. WMAPE). Re-run periodically; a jumpy winner is a sign of noise, not insight.' },
  { t: 'Ensemble Forecast', c: AB, m: 'dp-best-fit', d: 'An average of several models’ forecasts (e.g. the top three in the backtest). Usually more stable than any single winner because their errors partly cancel.' },
  { t: 'Forecast Lag', c: AB, m: 'dp-lag-accuracy', d: 'How long before the target period a forecast was made. Lag 1 = made the period before. Accuracy is measured at the lag that matches the decision lead time (e.g. lag 3 for a 3-month supply lead time).' },
  { t: 'Forecast Waterfall', c: AB, m: 'dp-lag-accuracy', d: 'A table of every forecast ever made for each target period, by cycle. Reading down a column shows how the number moved as the period approached — and whether it converged on the actual.' },
  { t: 'Forecast Value Added (FVA)', c: AB, m: 'dp-fva', d: 'Error of the previous process step minus error of this step (e.g. naïve → statistical → sales override → consensus). Positive FVA means the step improved the forecast; negative means it made it worse and costs effort for nothing.' },

  // ── Hierarchy & Consensus ──
  { t: 'Top-Down Forecasting', c: HC, m: 'dp-top-down-bottom-up', d: 'Forecast at an aggregate node, then split to children by mix %. Stable signal, but child-level patterns that differ from the parent are lost.' },
  { t: 'Bottom-Up Forecasting', c: HC, m: 'dp-top-down-bottom-up', d: 'Forecast every leaf and sum up. Keeps detail-level patterns, but leaves are noisy and their errors add up in the aggregate.' },
  { t: 'Demand Assumption (DA)', c: HC, m: 'dp-judgment', d: 'A documented, quantified adjustment to the forecast with a reason, an owner and a time window — e.g. “+150 E-BIKE in May for a dealer launch, owner: sales”. Keeping assumptions explicit lets them be reviewed, reversed and scored. The Guide mentions bulk DA creation by upload and comparing driver contributions with DAs at planning level; the definition here is general practice.' },
  { t: 'Middle-Out Forecasting', c: HC, m: 'dp-top-down-bottom-up', d: 'Forecast at a middle level with enough signal, split down to leaves and sum up to totals — the common compromise.' },
  { t: 'Reconciliation', c: HC, m: 'dp-top-down-bottom-up', d: 'Making forecasts at different levels agree. Proportional reconciliation scales the children so they sum exactly to the parent while keeping their relative shape.' },
  { t: 'Mix % (Split Ratio)', c: HC, m: 'dp-disaggregation', d: 'Each child’s share of the parent, usually from history over a chosen window (recent months react to change; longer windows are steadier). The shares sum to 100 %.' },
  { t: 'Disaggregation', c: HC, m: 'dp-disaggregation', d: 'Spreading a number from a higher level to lower levels by mix %, or by another basis such as an existing forecast. Edits made at an aggregate are pushed down this way.' },
  { t: 'Consensus Forecast', c: HC, m: 'dp-consensus', d: 'The single number the business agrees to plan to, after statistical, sales, marketing and finance views are reviewed together. One number, owned jointly.' },
  { t: 'Weighted Consensus', c: HC, m: 'dp-consensus', d: 'Consensus computed as a weighted average of input streams. Weights can be set by policy or in proportion to each stream’s track record (e.g. 1 / WMAPE).' },

  // ── ML Forecasting ──
  { t: 'Machine-Learning Forecasting', c: ML, m: 'dp-ml-basics', d: 'Learning the mapping from features (lags, calendar, drivers, attributes) to demand from many series at once, rather than fitting one formula per series. Strong where many drivers interact.' },
  { t: 'Feature Engineering', c: ML, m: 'dp-cml-drivers', d: 'Turning raw history and drivers into model inputs: lags, rolling-window means, month-of-year, holiday and promo flags. A step-h model may only use lags of h or more, or it would see the future.' },
  { t: 'ML Driver', c: ML, m: 'dp-cml-drivers', d: 'An external input such as holiday, promotion, price or marketing spend that the model uses to explain and forecast demand. Its future values must be known (or planned) for the horizon.' },
  { t: 'Driver Control', c: ML, m: 'dp-cml-drivers', d: 'Per-market settings for which drivers are available and how many months ahead their plans are known; beyond that, the driver is set to a neutral value. Taught with this tool’s illustrative tables.' },
  { t: 'Lead-Lag Encoding', c: ML, m: 'dp-cml-drivers', d: 'Encoding a categorical event so the model also sees the periods before and after it (one-hot or triangular), letting it learn pre-buy and post-event dips. The Guide names the methods; the construction in this tool is its own interpretation.' },
  { t: 'Objective Function', c: ML, m: 'dp-cml-objective', d: 'The loss the model minimises during training. It encodes an assumption about the error distribution: squared error suits symmetric, continuous demand; Poisson and Tweedie suit counts and zeros.' },
  { t: 'Tweedie Loss / Variance Power', c: ML, m: 'dp-cml-objective', d: 'A loss for non-negative demand with many zeros, where variance grows with the mean (Var ∝ μ<sup>ρ</sup>). A power between 1 and 2 mixes a point mass at zero with continuous sizes; closer to 1 suits sparse count-like data, closer to 2 smoother continuous data.' },
  { t: 'Direct Strategy', c: ML, m: 'dp-cml-strategy', d: 'Train one model per forecast step h (H models for an H-step horizon), each predicting h periods ahead from information available at the origin. No error feedback, more models.' },
  { t: 'Recursive Strategy', c: ML, m: 'dp-cml-strategy', d: 'Train one 1-step model and feed each prediction back as the newest lag to predict the next step. One model, but errors compound along the horizon.' },
  { t: 'Hybrid Strategy', c: ML, m: 'dp-cml-strategy', d: 'Direct models up to a cutoff step C, then the step-C model applied recursively on those predictions. Trains C models instead of H.' },
  { t: 'Slicing', c: ML, m: 'dp-cml-slicing', d: 'Training separate ML models for subsets of series (by region, item class…) instead of one global model. Helps when slices behave differently; hurts when slices become too small to learn from.' },
  { t: 'Slice Recommender', c: ML, m: 'dp-cml-slicing', d: 'An o9 capability that ranks candidate slicing attributes (or combinations) for CML. Its <strong>score</strong> is built from the slice sizes — Median Balance (median ÷ mean, ideally ≈ 1), IQR Score, Shape Penalty (skew, kurtosis, max ÷ mean), Imbalance Penalty (max ÷ total + max ÷ mean, doubled above 45,000) and Slice Count Penalty (slices ÷ intersections) — weighted, rescaled to 1–99 and ranked. This tool’s canvas ranks by behaviour (seasonal shape, promo response) instead, and says so.' },
  { t: 'Model Horizon (CML)', c: ML, m: 'dp-cml-strategy', d: 'The CML parameter that groups several forecast buckets into one direct model. 1 = one model per bucket, usually most accurate and most expensive; larger values cut runtime. It must divide the ML Forecast Period — for 104 weeks: 1, 2, 4, 8, 13, 26, 52 or 104.' },
  { t: 'Multi-Level, Multi-Horizon', c: ML, m: 'dp-multi-level', d: 'Running separate forecast iterations for short, mid and long horizons, each at its own level and strategy (e.g. item × store weekly, item × region monthly), then splitting and stitching them into one stream.' },
  { t: 'Forecast Iteration', c: ML, m: 'dp-multi-level', d: 'In o9, one forecast run for a forecast type (short, mid or long term) at its own level and settings; several iterations can exist for the same type without duplicating reports.' },
  { t: 'Feature / Driver Importance', c: ML, m: 'dp-explainability', d: 'How much each input contributes to the model overall — by total split gain or by number of splits — optionally grouped into driver buckets (history, calendar, promo, price).' },
  { t: 'SHAP Values', c: ML, m: 'dp-explainability', d: 'Shapley-value attribution of one prediction: baseline + each driver’s contribution = the forecast. The Guide notes o9’s SHAP does not support the Tweedie objective.' },
  { t: 'Stepwise Decomposition', c: ML, m: 'dp-explainability', d: 'Explaining a forecast by switching drivers off to get a baseline, then re-adding them one at a time; the deltas say how many units promo, holiday or price added.' },
  { t: 'Recurrent Neural Network (LSTM)', c: ML, m: 'dp-deep-learning', d: 'A neural network that processes a sequence step by step while carrying a memory state; the LSTM variant uses gates to keep long-range patterns. Data-hungry and hard to explain.' },

  // ── o9 DP Platform (map level) ──
  { t: 'Capability Map', c: O9, m: 'dp-capability-map', d: 'The o9 DP solution’s building blocks — foundation, stat and ML forecasting, NPI, promotions, consensus, exceptions, sensing, publishing. Most appear in the Guide by name only and are taught here at map level.' },
  { t: 'Dimension, Attribute & Measure', c: O9, m: 'dp-data-foundation', d: 'The o9 data model: <em>dimensions</em> (item, location, time, version…) with <em>attributes</em> organised in hierarchies, and <em>measures</em> (history, stat forecast, consensus) stored at a grain of those dimensions.' },
  { t: 'Assortment', c: O9, m: 'dp-data-foundation', d: 'The set of valid item × location (× customer) combinations a business sells and therefore forecasts. In general practice, planning only active combinations keeps forecasts from being made for things that cannot be sold. The Guide names Active Assortment as a capability without describing its rules, so it is taught at map level.' },
  { t: 'NPI Forecasting (Like-Item)', c: O9, m: 'dp-npi-promo', d: 'Forecasting a new product with no history by borrowing the profile of similar existing items, scaled by judgment and launch plans. o9’s NPI capabilities are taught at map level.' },
  { t: 'Promotion Lift', c: O9, m: 'dp-npi-promo', d: 'The extra volume a promotion adds above baseline, often followed by a post-promo dip and cannibalisation of related items. Planned as a separate layer so the baseline stays clean.' },
  { t: 'Forecast Exception', c: O9, m: 'dp-collab-exceptions', d: 'An automatic alert when a series breaks a rule (error above target, large change between versions, forecast vs history gap), ideally with a recommended action. Taught at map level.' },

  // ── Demand–Supply Integration ──
  { t: 'Demand–Supply Integration (DSI)', c: DS, m: 'dp-dsi', d: 'Balancing demand plans and supply capability continuously so the business commits to what it can deliver profitably. Broader and more demand-led than a monthly S&amp;OP meeting.' },
  { t: 'Unconstrained vs Constrained Forecast', c: DS, m: 'dp-to-supply', d: '<em>Unconstrained</em> = what customers would buy if supply were unlimited (the demand plan). <em>Constrained</em> = what can actually be supplied after material and capacity limits — the output of supply planning.' },
  { t: 'Demand Latency', c: DS, m: 'dp-dsi', d: 'The delay between demand happening at the end customer and the planner seeing it — for example, orders that reach the factory weeks after shelf sales. The course links synchronised downstream data (sell-out, point of sale) to lower demand latency and a more accurate forecast.' },
  { t: 'Market Intelligence', c: DS, m: 'dp-market-intel', d: 'Information from outside the company — customers’ own forecasts, competitor moves, social and economic signals — used to adjust the forecast. Contrasted with business intelligence, which analyses internal data.' },
  { t: 'Rolling Forecast', c: DS, m: 'dp-rolling-forecast', d: 'A forecast that always covers the same length ahead (e.g. 18 months) and is re-made every cycle, rather than stopping at the fiscal year end.' },
  { t: 'Time Fence', c: DS, m: 'dp-time-fence', d: 'Policy boundaries in the horizon: inside the <em>frozen</em> zone changes are not accepted; in the <em>slushy</em> zone they are limited (e.g. ±10 %) or need approval; beyond it (<em>liquid</em>) the plan is free to change.' },
];

// ── Pure helpers (tested) ──────────────────────────────────────────────────

const strip = s => String(s).replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&[a-z]+;/g, ' ');

/** Plain-text version of a term or definition. */
export const plain = strip;

/** First letter A–Z of a term (accents folded), '#' if none. */
export function letterOf(term) {
  const ch = strip(term).normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().charAt(0).toUpperCase();
  return /[A-Z]/.test(ch) ? ch : '#';
}

/** Filter by free text (term + definition), category and letter; sorted A–Z. */
export function filterTerms(terms, { q = '', cat = 'all', letter = 'all' } = {}) {
  const needle = q.trim().toLowerCase();
  return terms
    .filter(x => (cat === 'all' || x.c === cat)
      && (letter === 'all' || letterOf(x.t) === letter)
      && (!needle || strip(x.t).toLowerCase().includes(needle) || strip(x.d).toLowerCase().includes(needle)))
    .sort((a, b) => strip(a.t).localeCompare(strip(b.t)));
}

/** Count of terms per category, in curriculum group order. */
export function categoryCounts(terms = DP_TERMS) {
  return DP_GROUP_ORDER.map(c => ({ c, n: terms.filter(x => x.c === c).length }));
}

// ── Page ───────────────────────────────────────────────────────────────────

const MOD = Object.fromEntries(DP_MODULES.map(m => [m.id, m]));
const esc = s => String(s).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');

function card(x, q) {
  const mod = MOD[x.m];
  let title = x.t;
  const needle = q.trim();
  if (needle) {
    const txt = strip(x.t), i = txt.toLowerCase().indexOf(needle.toLowerCase());
    if (i >= 0) title = esc(txt.slice(0, i)) + '<mark>' + esc(txt.slice(i, i + needle.length)) + '</mark>' + esc(txt.slice(i + needle.length));
  }
  return `<div class="info-card dpg-item">
    <div class="info-card-title">${title}</div><div class="dpg-cat">${esc(x.c)}</div>
    <div class="info-card-body">${x.d}</div>
    ${mod ? `<a class="dpg-link" href="#${x.m}">${mod.icon || '→'} Learn it in <strong>${esc(mod.label)}</strong> →</a>` : ''}
  </div>`;
}

export function mount(container) {
  const state = { q: '', cat: 'all', letter: 'all', view: 'cat' };
  const counts = categoryCounts();

  container.innerHTML = `
    <div class="module-page dpg">
      <div class="module-hero">
        <div class="module-tag">REFERENCE · DEMAND PLANNING</div>
        <h1 class="module-title">Glossary</h1>
        <p class="module-subtitle">${DP_TERMS.length} demand-planning terms in plain language — from naïve forecasts to Tweedie loss and time fences. Search, filter by area or letter, and jump to the module that teaches each one. The Review Center drills these as flashcards.</p>
      </div>
      <div class="scroll-content">
        <div class="dpg-bar">
          <input class="nav-filter" id="dpg-q" type="search" placeholder="Search terms and definitions…" aria-label="Search the glossary" />
          <div class="dpg-view" role="group" aria-label="Layout">
            <button type="button" class="dpg-btn" data-view="cat">By area</button>
            <button type="button" class="dpg-btn" data-view="az">A–Z</button>
          </div>
        </div>
        <div class="dpg-chips" id="dpg-cats" role="group" aria-label="Filter by area">
          <button type="button" class="dpg-chip" data-cat="all">All <span>${DP_TERMS.length}</span></button>
          ${counts.map(({ c, n }) => `<button type="button" class="dpg-chip" data-cat="${esc(c)}">${esc(c)} <span>${n}</span></button>`).join('')}
        </div>
        <div class="dpg-letters" id="dpg-letters" role="group" aria-label="Filter by first letter">
          <button type="button" class="dpg-l" data-letter="all">All</button>
          ${LETTERS.map(L => `<button type="button" class="dpg-l" data-letter="${L}">${L}</button>`).join('')}
        </div>
        <div class="dpg-count" id="dpg-count" aria-live="polite"></div>
        <div id="dpg-list"></div>
      </div>
    </div>
    <style>
      .dpg-bar { display:flex; gap:12px; flex-wrap:wrap; align-items:center; margin-bottom:12px; }
      .dpg-bar .nav-filter { flex:1 1 260px; max-width:460px; margin:0; }
      .dpg-view { display:flex; gap:6px; }
      .dpg-btn, .dpg-chip, .dpg-l { font:inherit; cursor:pointer; border:1px solid var(--border); background:var(--bg2); color:var(--text2); border-radius:8px; }
      .dpg-btn { padding:6px 12px; font-size:13px; }
      .dpg-chips { display:flex; flex-wrap:wrap; gap:6px; margin-bottom:10px; }
      .dpg-chip { padding:5px 10px; font-size:12.5px; border-radius:999px; }
      .dpg-chip span { opacity:1; color:var(--text2); margin-left:3px; font-variant-numeric:tabular-nums; }
      .dpg-letters { display:flex; flex-wrap:wrap; gap:4px; margin-bottom:12px; }
      .dpg-l { min-width:28px; padding:4px 6px; font-size:12px; font-weight:600; }
      .dpg-l:disabled { opacity:.3; cursor:default; }
      .dpg-btn.on, .dpg-chip.on, .dpg-l.on { background:var(--accent-lo); color:var(--text); border-color:var(--accent); }
      .dpg-count { font-size:12.5px; color:var(--text3); margin-bottom:10px; }
      .dpg-grid { display:grid; grid-template-columns:repeat(auto-fill, minmax(min(100%, 300px), 1fr)); gap:14px; margin-bottom:8px; }
      .dpg-item { display:flex; flex-direction:column; min-width:0; }
      .dpg-item .info-card-body { flex:1; }
      .dpg-cat { align-self:flex-start; font-size:10.5px; color:var(--text3); border:1px solid var(--border); border-radius:999px; padding:1px 7px; margin:2px 0 8px; }
      .dpg-link { display:inline-block; margin-top:8px; font-size:12.5px; color:var(--accent-text); text-decoration:none; }
      .dpg-link:hover { text-decoration:underline; }
      .dpg-item mark { background:var(--accent-lo); color:inherit; border-radius:3px; padding:0 1px; }
      .dpg-empty { color:var(--text2); padding:24px 0; }
      .dpg-letter { font-size:20px; font-weight:700; color:var(--accent-text); margin:18px 0 8px; }
      @media print { .dpg-bar, .dpg-chips, .dpg-letters { display:none; } .dpg-item { break-inside:avoid; } }
    </style>`;

  const $ = s => container.querySelector(s);
  const list = $('#dpg-list'), count = $('#dpg-count');

  function render() {
    const shown = filterTerms(DP_TERMS, state);
    // Letters that would have results under the current text + area filters.
    const avail = new Set(filterTerms(DP_TERMS, { ...state, letter: 'all' }).map(x => letterOf(x.t)));
    container.querySelectorAll('.dpg-l').forEach(b => {
      const L = b.dataset.letter;
      b.disabled = L !== 'all' && !avail.has(L) && state.letter !== L;
      b.classList.toggle('on', L === state.letter);
    });
    container.querySelectorAll('.dpg-chip').forEach(b => b.classList.toggle('on', b.dataset.cat === state.cat));
    container.querySelectorAll('.dpg-btn').forEach(b => b.classList.toggle('on', b.dataset.view === state.view));
    count.textContent = `Showing ${shown.length} of ${DP_TERMS.length} terms`;

    if (!shown.length) { list.innerHTML = `<div class="dpg-empty">No term matches. Clear the search or pick “All”.</div>`; return; }
    if (state.view === 'az') {
      const by = new Map();
      shown.forEach(x => { const L = letterOf(x.t); if (!by.has(L)) by.set(L, []); by.get(L).push(x); });
      list.innerHTML = [...by].map(([L, xs]) => `<div class="dpg-letter">${L}</div><div class="dpg-grid">${xs.map(x => card(x, state.q)).join('')}</div>`).join('');
    } else {
      list.innerHTML = DP_GROUP_ORDER.map(c => {
        const xs = shown.filter(x => x.c === c);
        if (!xs.length) return '';
        const first = DP_MODULES.find(m => m.group === c);
        return `<div class="section-header"><div class="section-title">${esc(c)}</div><div class="section-desc">${xs.length} term${xs.length > 1 ? 's' : ''}${first ? ` · start with <a class="dpg-link" style="margin:0" href="#${first.id}">${esc(first.label)}</a>` : ''}</div></div>
          <div class="dpg-grid">${xs.map(x => card(x, state.q)).join('')}</div>`;
      }).join('');
    }
  }

  const onInput = e => { state.q = e.target.value; render(); };
  const onClick = e => {
    const b = e.target.closest('button');
    if (!b || !container.contains(b)) return;
    if (b.dataset.cat) state.cat = b.dataset.cat;
    else if (b.dataset.letter) state.letter = b.dataset.letter === state.letter ? 'all' : b.dataset.letter;
    else if (b.dataset.view) state.view = b.dataset.view;
    else return;
    render();
  };
  $('#dpg-q').addEventListener('input', onInput);
  container.addEventListener('click', onClick);
  render();
  return () => container.removeEventListener('click', onClick);
}
