# Demand Planning coverage audit

This file checks the Demand Planning side of the tool against the five source documents in `SQLFIles/`: four LMS course modules and the o9 DP Product Guide (R2025.04). Each section of each source was split into concept rows and looked up in the module files. The theory and interview-question text was read to judge depth.

The sources are confidential. This file names topics in our own words and quotes nothing.

**Ratings**
- **FULL:** taught at the source's depth or deeper.
- **PARTIAL:** taught, but some content from the source is missing.
- **MISSING:** not taught anywhere.
- **MAP:** the Product Guide only names the capability, without describing how it works. The tool places it on the capability map and teaches the general concept, and the page says the o9 internals are not documented. This is the intended treatment, not a gap.

Case studies from the course (company examples) are deliberately not reproduced. The tool teaches the same ideas on its own illustrative data.

## Results by source

| Source | Rows | FULL | PARTIAL | MISSING | MAP | Case studies | After the gap fill |
|---|---|---|---|---|---|---|---|
| LMS Mod 1: Demand Planning overview | 42 | 38 | 1 | 0 | – | 3 | All FULL |
| LMS Mod 2: Demand Forecasting | 45 | 41 | 3 | 0 | – | 1 | All FULL |
| LMS Mod 3: Forecast Models | 46 | 45 | 0 | 0 | – | 1 | All FULL (no gaps) |
| LMS Mod 4: Integrated Demand & Supply Planning | 39 | 33 | 3 | 1 | – | 2 | All FULL |
| o9 DP Product Guide | 122 | 47 | 19 | 17 | 39 | – | 1 PARTIAL left; the 39 MAP rows stay MAP by design |

The "Rows" column counts every row, case studies included.

The Product Guide's body text covers only the ML (CML) block in detail. Its other process blocks appear only as contents headings. So almost every Guide gap was in the ML Forecasting group.

## Gaps filled

### Course modules (LMS 1–4)

| Module | What was added |
|---|---|
| Correlation & Regression | Reading a regression output table: p-values and 95% confidence intervals computed with a Student-t distribution, and what it means when an interval crosses zero. Plus an interview question. |
| Overrides & Stakeholders | Perishable and short-shelf-life products: the trade-off between waste and lost sales. A newsvendor worked example (critical ratio → order quantity) on invented bakery data. |
| Data Collection & Exploration | Density curves (kernel density estimate) on the histogram, and a small-multiples view by item. |
| Aggregate Planning & Exceptions | All five top-line growth levers. Two were missing. |
| Demand–Supply Integration | The "sweet spot" trade-off between service, inventory and cost; what DSI asks of the demand process, including demand latency; the two missing benefits; who chairs the demand review. Plus an interview question. |
| Rolling Forecasts | The five-rung maturity ladder for best practice. |
| The Demand Function | Weather as a demand driver. |
| Planning vs Forecasting | Complex event processing in demand sensing. |

### Product Guide (ML Forecasting group)

| Module | What was added |
|---|---|
| ML for Forecasting | A CML parameter sheet: 15 parameters with their defaults, options and effect. The rule that Model Horizon must divide the forecast period, enforced by a helper that rejects bad values. Who changes the settings, and the fact that the UI does not validate them. The cheat sheet reads the same table, so the two cannot disagree. |
| Slicing & Slice Recommender | The recommender's five documented score components and their ideal directions, the weighted composite rescaled to 1–99, a worked example, and the workflow from attribute inclusion through ranking to the planner override. The engine computes these components too. The Guide gives no weights, so the tool uses equal weights and says so. |
| Direct / Recursive / Hybrid | The speed gain of hybrid; the rule that the horizon must be a multiple of the hybrid's direct horizon; the Guide's example of direct accuracy dipping after week 52; the limits on mixing strategies in one run and on tuning a single model. |
| Feature Importance & SHAP | Why decompose (trust → adoption → automation); LIME vs SHAP; the Outlook and Breakdown views; the decomposition limits; the planning-level workflow; Demand Assumptions; o9 grouping trend, seasonality, lags and leads into one Baseline. |
| Drivers & Feature Engineering | The driver hierarchy and default catalogue, the rule for uploading the driver dimension, and promo measure types. Triangular encoding is labelled as the tool's interpretation. |
| Multi-Level, Multi-Horizon | A new tab, "Running CML in o9": the two routes, prerequisites, per-iteration set-up, generating and reviewing, and set-up choices that cannot be undone. Runtime, memory and container notes are given qualitatively. |
| Glossary | Model Horizon, Demand Assumption and Demand Latency added; the Slice Recommender entry rewritten. |

### Over-claims corrected

The audit found 13 places where the tool stated something about o9 more firmly than the Guide supports. One example: it said the slice-recommender statistics were undocumented, but the Guide does document them. Each was rewritten either to match the Guide or to be labelled as general practice. The touched modules were Demand Types, What Is DP, From Forecast to Solver, Qualitative, FVA, Model Types, Segmentation, the three smoothing modules, ARIMA and The DP Process, plus the cross-module interview bank.

## Left as is

- **The release timeline** for CML features is still PARTIAL. Individual release notes appear where each feature is taught, but there is no single "what's new" timeline.
- **MAP rows (39):** these Guide capabilities appear only as names, for example the Analysis Cockpit, the stat process dashboard, interactive statistical forecasting and Delta Lake integration. The tool teaches the concept behind each one where there is one, and does not invent product details.
- **Benchmark tables:** the Guide's runtime and memory benchmark tables are garbled in the extracted text, so they are described qualitatively, not quoted as numbers.

## Accessibility (same audit)

All 114 routes were checked with axe-core (WCAG 2.1 A/AA) in both dark and light themes.
- **Before:** 5 rules failed, including 1,132 colour-contrast failures.
- **After:** no colour-contrast, label, select-name or scrollable-region failures.

What changed:
- The accent colour was retuned, and text now uses a separate accent-text colour.
- The canvas palette is darkened wherever it colours text in the light theme.
- Form controls got accessible names.
- The Forecast Replay decision log can be reached by keyboard.

One issue is left: the "home" link from the shared backup button (`shared/backup-button.js`), which every tool in the repository uses. That file is outside this tool and was not changed.
