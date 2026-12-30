# DP Forecast Engine — Honesty Ledger (DP-PRESERVATION.md)

The Demand Planning engine is a **teaching implementation of the forecasting
ideas in the sources** — not o9's forecasting code. This ledger says exactly
what is implemented, what is simplified, what comes from general practice
rather than the sources, and what is out of scope, so the tool never fakes
depth. Same convention as `PRESERVATION.md` for the Supply engine.

Sources: LMS Modules 1–4 (o9 Knowledge Masters in Demand Planning) and the
o9 DP Product Guide R2025.04. The Guide's body describes **only ML Advanced
Forecasting (CML)** in depth; the other capabilities appear in its contents
list by name only.

## Real-vs-simulated ledger

| Capability | This build | Note |
|---|---|---|
| Illustrative dataset | **Implemented** (`sim/dp/series.js`) | Seeded, monthly, 36 months history + 12 horizon, 13 leaves (item × location × channel), six archetypes. No tenant or customer data. |
| Outlier detection and correction | **Implemented** (`outliers.js`) | z-score, IQR, rolling band (point excluded, known-cause months skipped); cap / expected / interpolate. |
| Segmentation | **Implemented** (`segmentation.js`) | ABC by cumulative volume, XYZ by CoV, trend (t-stat), seasonality (detrended ACF at lag 12), NPI lifecycle. Treating seasonality and trend as segmentation outputs is this tool's design: in the Guide's ML driver table, Seasonality and Trend are their own driver groups under the Baseline component, and only the class / volume entries (Item Class L1, ML Demand Class, ML Item Class, ML Item Volume Segment) sit under Segmentation. The cut-offs here are ours. |
| Demand class (smooth / erratic / intermittent / lumpy) | **General practice** | Syntetos–Boylan ADI 1.32 / CV² 0.49. Not in the sources. |
| Naïve, moving average, single / double / triple exponential smoothing | **Implemented** (`models.js`) | Textbook start-up so every number can be checked by hand: SES l₀ = y₀; Holt b₀ = y₁ − y₀; Holt–Winters from the first two seasons. Additive and multiplicative seasonality. No damped trend. |
| Croston | **General practice** | For intermittent demand. Not in the sources. |
| ARIMA | **Simplified** (`regression.js`) | ARIMA(p, d, 0) only: differencing (d ≤ 2) + AR(p) by least squares. No MA terms, no seasonal ARIMA, no information-criterion order selection. |
| Causal regression | **Implemented** | OLS on trend + drivers; needs future driver values; drops constant and collinear drivers and reports them. Its fitted values are in-sample fits (the one exception to one-step-ahead). |
| Accuracy metrics | **Implemented** (`accuracy.js`) | Error = forecast − actual. MAD, MAPE (zero actuals skipped and counted), WMAPE, bias, RMSE, tracking signal, cumulative error. |
| Parameter tuning | **Implemented** (`backtest.js`) | Grid search on in-sample one-step-ahead MSE. Real engines use continuous optimisers. |
| Backtesting and best fit | **Implemented** | Rolling origin (3 origins × 6 months by default), error by lag, rules by segment, best fit, top-3 ensemble, best / ensemble / auto selection. Intermittent series are scored on cumulative error, because period WMAPE rewards forecasting zero. |
| Hierarchy, mix %, reconciliation | **Implemented** (`hierarchy.js`) | Five levels; mix over a chosen window; top-down, bottom-up, proportional reconciliation. Middle-out = forecast at a middle level (the default `item-location`), then split and roll up. |
| Consensus | **Simplified** (`consensus.js`) | Weighted average of stat, sales and marketing streams; weights set by hand or ∝ 1 / WMAPE. The sales and marketing streams are **simulated** (seeded): sales +12 % optimistic, marketing knows the promo calendar. |
| Forecast versions, lag accuracy, FVA | **Implemented** | One version per cycle; lag = target − cycle + 1; FVA per step versus the step before (naïve → stat → sales → consensus). |
| Time fence | **Implemented (simple)** | Frozen zone rejects changes; slushy zone caps them at ± tolerance. |
| Pipeline and trace | **Implemented** (`sim/dp-engine.js`) | 15 event types; every backtest score, winner, share and FVA number re-derives from the building blocks in tests. |
| ML panel | **Implemented** (`ml/panel.js`) | A second, larger illustrative dataset for ML: 2 regions × 3 stores × 5 items = 30 series, 48 months. Regional seasonality, promo calendars known for the horizon, item- and region-specific promo response, Christmas (with a lead month) and Easter, one growing item, one intermittent part. Seeded; no tenant data. |
| Feature engineering | **Implemented** (`ml/features.js`) | o9-style names (`lag_1`, `window_3_lag_1_mean`, `month_of_year`). A step-h model only sees lags ≥ h. Lags from before a product existed are imputed with its known mean. |
| Categorical driver encoding (flag / one-hot with lead-lag / triangular) | **Our interpretation** | The Guide names one-hot and triangular encoding as the "ML Driver Lead Lag Method" but gives no formula; the construction here is ours. |
| Gradient-boosted trees | **Implemented** (`ml/tree.js`, `ml/gbm.js`) | Second-order trees (gain G²/(H+λ), leaf −G/(H+λ)), depth 3, min leaf 3, λ = 1, 80 rounds, learning rate 0.1. Objectives: Tweedie (the Guide's default objective; ρ = 1.5 is this tool's choice — the Guide gives no default power, only the 1–2 range), Poisson, squared error. No column/row subsampling, no early stopping, no categorical splits. Not LightGBM — a small, readable teaching implementation. |
| Global model with per-series scaling | **Simplified** | One pooled model across series, each scaled by its mean of non-zero months. A "relative" target (ratio to the recent level) is available but off by default. |
| Direct / recursive / hybrid strategies | **Implemented** (`ml/strategy.js`) | Hybrid = direct up to a cutoff, then the step-cutoff model on direct predictions (the Guide's description). On the panel at the default origin direct beats recursive and hybrid matches direct with half the models; at other origins the order can change. |
| Multi-level, multi-horizon | **Implemented** (`ml/horizons.js`) | Short (item × store, direct) / mid (item × region, hybrid) / long (item, recursive), split to stores by 12-month mix, stitched by horizon end; seam jumps measured. |
| Slicing and Slice Recommender | **Implemented (simplified)** (`ml/slicing.js`) | The recommender ranks attributes by adjusted η² of seasonal shape and promo response, and flags slices that are too small. This is **not** o9's scoring: the Guide documents five slice-size components (Median Balance, IQR Score, Shape Penalty, Imbalance Penalty with ×2 above 45,000, Slice Count Penalty), a weighted composite and a 1–99 MinMax rescale. Those components are implemented separately (`sliceScoreComponents`, `minMaxRescale`, `documentedSliceRanking`) as supporting statistics; our choices: count = series per slice, population skewness and excess kurtosis, and **equal weights** (the Guide's weights are not published). On the perfectly balanced panel they only separate candidates by max ÷ total and slices ÷ intersections (item and store tie). Validation is a multi-origin backtest of global vs per-slice models; on a panel this small its verdict depends on the origins and the strategy. |
| Driver and feature importance | **Implemented** (`ml/explain.js`) | Gain and split, at feature level and grouped into buckets like the Guide's Driver Importance. |
| SHAP decomposition | **Implemented (exact, grouped)** | Exact Shapley values over driver groups against a background sample of training rows, in units. The Guide says o9's SHAP does not work with Tweedie; this teaching version does, because it explains predictions, not raw scores. |
| Stepwise decomposition | **Implemented** | As the Guide describes: drivers off (no promo, no holiday, regular price) for a baseline, re-added in gain-importance order; baseline + deltas = forecast. |
| Driver control tables | **Implemented** (`ml/drivers.js`) | Per-market availability and months-ahead; one iteration per market. |
| ML run with trace | **Implemented** (`sim/dp-ml.js`) | 8 event types; about 1.6 s for the default direct run in Node. |
| o9 capabilities named only in the Guide's contents (NPI v1/v2, deal, key-account, sell-out, EDI, exceptions, publishing…) | **Map level** | Taught as a capability map, not executed. |
| o9's actual forecasting code, tenant data, Delta Lake integration, batch infrastructure | **Out of scope** | |

## Determinism contract

Same dataset seed + same config ⇒ identical `runForecast()` output and trace
(`assert.deepEqual(runForecast(D).trace, runForecast(D).trace)`). All
randomness is seeded `mulberry32`.

## Pipeline output

- **groups** — one per forecast-level group: history, cleansed history and
  changes, profile and segment key, rule, ranking (score per candidate),
  winner, chosen model or ensemble, forecast, lag accuracy, FVA table,
  planner inputs, horizon consensus.
- **leaves** — per leaf: share, forecast and consensus after disaggregation.
- **levels** — every hierarchy level rolled up from the leaves.
- **trace** — `{ step, type, group, … }` events.
- **kpi** — volume-weighted backtest WMAPE, stat-vs-naïve FVA,
  consensus-vs-stat FVA, chosen model per group.

## Build status

- **Phase 2 (this build):** steps 2.1–2.9 — features and encodings, regression
  tree, gradient boosting (Tweedie / Poisson / squared error), ML panel and
  direct / recursive / hybrid strategies, multi-level multi-horizon stitching,
  slicing and the slice recommender, importance / SHAP / stepwise
  decomposition, driver control tables, the ML run with its trace.
- **Phase 1:** steps 1.1–1.12 — dataset, outliers, segmentation,
  baselines, smoothing, regression / ARIMA, accuracy, backtest and best fit,
  hierarchy, consensus / versions / FVA / time fence, pipeline with trace,
  this ledger.

| Short-history fallback | When no candidate model has enough history to backtest (e.g. E-KIT with history cut at 28 months, 4 months after launch), the engine forecasts naïve and flags the group `fallback: 'naive'` with a trace event, instead of crashing. Real planning tools use like-item or attribute-based methods here (see the NPI module); naïve is the honest minimum. |
