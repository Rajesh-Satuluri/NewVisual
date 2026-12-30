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
| Segmentation | **Implemented** (`segmentation.js`) | ABC by cumulative volume, XYZ by CoV, trend (t-stat), seasonality (detrended ACF at lag 12), NPI lifecycle. The Guide lists Seasonality, Trend and an ML Demand Class as segmentation outputs; the cut-offs here are ours. |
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
| ML forecasting (CML) | **Phase 2** | Drivers and features, trees, boosting with Tweedie, direct / recursive / hybrid, slicing, importance, SHAP and stepwise decomposition. |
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

- **Phase 1 (this build):** steps 1.1–1.12 — dataset, outliers, segmentation,
  baselines, smoothing, regression / ARIMA, accuracy, backtest and best fit,
  hierarchy, consensus / versions / FVA / time fence, pipeline with trace,
  this ledger.
