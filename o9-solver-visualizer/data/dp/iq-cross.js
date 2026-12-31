// iq-cross.js — cross-module Demand Planning interview questions.
//
// The questions an interviewer asks that span several modules ("walk me through
// your process end to end", "accuracy dropped — what do you do?"). Each answer
// is written as a strong candidate would say it, and `links` names the DP
// modules that teach each part. o9-specific claims stay at the depth the DP
// Product Guide supports (CML in depth; most other capabilities by name only).
// Examples use the course's illustrative bike-company data.
//
// Shape: { q, a (HTML), tip, links:['dp-…'] }

export const CROSS_ID = 'dp-cross';
export const CROSS_LABEL = 'Cross-module';
export const CROSS_GROUP = 'Cross-Module (Interviewer Favourites)';

export const IQ_CROSS = [
  {
    q: 'Walk me through your demand forecasting process end to end.',
    a: `<p>I describe it as a monthly cycle with a clear owner for each step:</p>
<ol>
<li><strong>Collect and explore data</strong> — shipments or sell-out history at the agreed planning level, plus drivers (promo calendar, price, holidays, market signals). Check gaps, units, new/discontinued items.</li>
<li><strong>Cleanse</strong> — detect outliers (z-score, IQR or rolling bands) and correct them, separating true one-offs from promotions so the baseline isn't polluted.</li>
<li><strong>Segment</strong> — ABC by volume, XYZ by variability, trend, seasonality, intermittency, lifecycle. The segment decides which models are even eligible.</li>
<li><strong>Generate the statistical/ML baseline</strong> — fit the eligible candidates, backtest them on a holdout and pick by best fit (or ensemble).</li>
<li><strong>Enrich and review</strong> — sales, marketing and key-account inputs; management by exception so planners only touch the series that break thresholds.</li>
<li><strong>Consensus</strong> — reconcile the versions in the demand review, document assumptions, lock the consensus.</li>
<li><strong>Hand off</strong> — the consensus goes to supply planning / S&amp;OP inside the time fences.</li>
<li><strong>Measure</strong> — lag-based accuracy, bias and Forecast Value Added per step, which feeds the next cycle.</li>
</ol>`,
    tip: 'Data → cleanse → segment → baseline + best fit → enrich → consensus → hand-off → measure FVA, and say who owns each step.',
    links: ['dp-process', 'dp-data-exploration', 'dp-outliers', 'dp-segmentation', 'dp-best-fit', 'dp-consensus', 'dp-to-supply', 'dp-fva'],
  },
  {
    q: 'How do you choose between a statistical model and ML for a given forecast?',
    a: `<p>It's an empirical choice, not an ideological one:</p>
<ul>
<li><strong>Statistical</strong> (smoothing, ARIMA, Croston) models each series on its own history. It's fast, transparent and robust on short or stable series where there are no meaningful drivers.</li>
<li><strong>ML</strong> (gradient-boosted trees) learns one model across many series and uses drivers — promotions, price, holidays, events. It pays off when there is enough data across the panel and drivers genuinely move demand.</li>
<li>I let a <strong>backtest on the same holdout and metric</strong> decide, by segment. In o9 an iteration can run Stat only, ML only, or Stat &amp; ML, and the final forecast is chosen by best fit or an ensemble — so CML simply competes in the best-fit tournament.</li>
<li>I also weigh explainability and run cost: if ML wins by a hair on a stable series, the simpler model is often the better operational choice.</li>
</ul>`,
    tip: 'Drivers and data volume favour ML; short, stable, driver-less series favour stat — and a like-for-like backtest is the referee.',
    links: ['dp-model-types', 'dp-ml-basics', 'dp-best-fit', 'dp-backtesting', 'dp-cml-drivers'],
  },
  {
    q: 'Forecast accuracy dropped sharply last month. How do you investigate?',
    a: `<ol>
<li><strong>Scope it</strong> — is it everywhere or concentrated? Slice WMAPE by product group, customer, region and segment; look at the contribution to total error, not just percentages.</li>
<li><strong>Bias or noise?</strong> — check bias and the tracking signal. A systematic over/under-forecast points to a structural change (lost customer, price change, competitor); random error points to volatility.</li>
<li><strong>Which lag?</strong> — compare the lag that matters for supply (e.g. lag 2) with lag 0/1. If only the far lag got worse, the near-term correction worked.</li>
<li><strong>Which step?</strong> — FVA by step: did the statistical baseline miss, or did an override make it worse?</li>
<li><strong>Data</strong> — an uncleansed outlier, a missing promotion flag, a hierarchy or unit change, late actuals.</li>
<li><strong>Model</strong> — for ML, look at driver importance and the decomposition for the affected series: did a driver change, was a future driver value wrong?</li>
<li><strong>Act and record</strong> — fix the root cause, set an exception rule so it's caught earlier, and note it for the next demand review.</li>
</ol>`,
    tip: 'Scope → bias vs noise → which lag → which process step (FVA) → data → model → fix and add an exception rule.',
    links: ['dp-accuracy', 'dp-lag-accuracy', 'dp-fva', 'dp-outliers', 'dp-collab-exceptions', 'dp-explainability'],
  },
  {
    q: 'How does demand planning hand off to supply planning?',
    a: `<ul>
<li>The <strong>locked consensus forecast</strong> is the hand-off, at the level supply plans: item × location × time bucket. If demand is planned higher (e.g. product family × region), it is disaggregated with mix % first.</li>
<li>In the supply model it becomes <strong>independent demand</strong> with a priority; the solver nets it against inventory and open supply and plans production, purchases and transfers through the network.</li>
<li><strong>Time fences</strong> govern change: inside the frozen fence the plan isn't moved by a new forecast; in the slushy zone changes need approval; beyond it supply follows the forecast freely.</li>
<li>It's a loop, not a throw over the wall: supply returns constraints (capacity, shortages, allocation) and the gap is resolved in the supply review / S&amp;OP — sometimes by shaping demand.</li>
</ul>`,
    tip: 'Consensus → disaggregated to item × location → independent demand into the solver, governed by time fences, with constraints fed back through S&OP.',
    links: ['dp-dsi', 'dp-to-supply', 'dp-time-fence', 'dp-disaggregation', 'dp-rolling-forecast'],
  },
  {
    q: 'Which accuracy metric would you report to leadership, and why?',
    a: `<ul>
<li><strong>WMAPE</strong> (Σ|error| / Σ actual) at an aggregated level: it's volume-weighted, so a tiny item with a big percentage miss doesn't dominate, and it never divides by a zero period the way MAPE can.</li>
<li>Always paired with <strong>bias</strong>, because WMAPE hides direction — a consistently over-forecasting plan builds inventory even at a "good" WMAPE.</li>
<li>Measured at the <strong>lag that matches the decision</strong> (the lead time supply needs), using the frozen forecast version from that lag — not the latest forecast.</li>
<li>For internal diagnosis I add MAD (units) and the tracking signal, and FVA to show whether each process step helps.</li>
</ul>`,
    tip: 'WMAPE plus bias, at the decision lag, from the frozen version — and FVA to show the process earns its keep.',
    links: ['dp-accuracy', 'dp-lag-accuracy', 'dp-fva'],
  },
  {
    q: 'Given a new series, how do you decide which statistical model fits it?',
    a: `<ul>
<li>Segment first: <strong>trend</strong> (significant slope), <strong>seasonality</strong> (autocorrelation at lag 12 after detrending), <strong>intermittency</strong> (share of zero periods / interval between demands).</li>
<li>Map to candidates: level only → naïve, moving average, SES; trend → Holt; trend + season → Holt-Winters (additive or multiplicative); intermittent → Croston; autocorrelated, differenced-stationary → ARIMA; clear drivers → causal regression.</li>
<li>Tune parameters (α, β, γ) on in-sample fit, then <strong>choose on a holdout</strong> — not on fit, because a flexible model can fit history beautifully and forecast badly.</li>
<li>Re-run the selection each cycle; segments change as products move through their lifecycle.</li>
</ul>`,
    tip: 'Segment → eligible candidates → tune in-sample → select out-of-sample.',
    links: ['dp-segmentation', 'dp-naive', 'dp-ses', 'dp-holt', 'dp-holt-winters', 'dp-arima', 'dp-best-fit'],
  },
  {
    q: 'How would you forecast an intermittent spare part, like a replacement wheel?',
    a: `<ul>
<li>Recognise the pattern: many zero periods and lumpy sizes. Smoothing models chase each spike and drop back to near zero.</li>
<li>Use <strong>Croston</strong>-type methods: smooth the non-zero demand size and the interval between demands separately; the forecast is a <em>rate</em> (size ÷ interval), not a prediction of which month the order lands.</li>
<li>Score it on <strong>cumulative or volume error</strong>, not period-by-period WMAPE — a flat zero forecast would "win" on period error while being useless for stocking.</li>
<li>The plan quality shows up in safety stock and service level more than in the forecast number; agree that with supply.</li>
<li>For ML, a Tweedie objective is designed for exactly this zero-heavy, spiky shape.</li>
</ul>`,
    tip: 'Croston forecasts a rate, judge it on cumulative error, and let safety stock carry the timing uncertainty.',
    links: ['dp-segmentation', 'dp-backtesting', 'dp-cml-objective'],
  },
  {
    q: 'Sales wants to raise next quarter\'s forecast by 20%. What do you do?',
    a: `<ul>
<li>Ask for the <strong>assumption</strong> behind it: a new customer, a listing, a price move, a promotion? An override needs a reason code and an owner.</li>
<li>Check the <strong>track record</strong>: FVA of past sales overrides on this product line. If they have historically added value, weight them; if they have been biased upward, say so with data.</li>
<li>Decide on <strong>scope</strong>: apply the uplift where the driver applies (one customer, one region), not across the whole family.</li>
<li>Bring it to <strong>consensus</strong>, with the risk made explicit — and measure the outcome so next time the decision is evidence-based.</li>
</ul>`,
    tip: 'No override without an assumption, an owner and an FVA record — then decide in consensus.',
    links: ['dp-judgment', 'dp-fva', 'dp-consensus', 'dp-qualitative'],
  },
  {
    q: 'How does o9\'s CML forecasting work under the hood?',
    a: `<ul>
<li>CML is o9's low-code ML forecasting library built on <strong>decision-tree ensembles</strong> (the Guide names LightGBM and XGBoost); projects add only a little custom Python.</li>
<li><strong>Group modelling</strong>: one model learns across many series (optionally per slice), so sparse series borrow strength from the panel.</li>
<li><strong>Feature engineering</strong>: lags, rolling-window statistics, calendar features and drivers (promotions, holidays, price…), configured per iteration — including how drivers are aggregated/disaggregated to the forecast level and lead/lag via triangular encoding.</li>
<li><strong>Independent forecast-bucket modelling</strong> (direct strategy), with recursive and hybrid alternatives.</li>
<li><strong>Flexible objective</strong>: Tweedie by default, for zero-heavy, spiky demand.</li>
<li>It runs inside forecast iterations (Stat, ML, or both), and CML competes in best fit or is blended in an ensemble with the statistical forecast.</li>
</ul>`,
    tip: 'Gradient-boosted trees, one model across many series, rich features, direct per-bucket models, Tweedie by default — and it competes in best fit.',
    links: ['dp-ml-basics', 'dp-cml-drivers', 'dp-cml-objective', 'dp-cml-strategy', 'dp-cml-slicing'],
  },
  {
    q: 'A planner asks why the ML forecast for E-BIKE jumped in November. How do you explain it?',
    a: `<ul>
<li><strong>Driver importance</strong> (gain or split) tells you which drivers matter to the model overall. In o9 it is aggregated by slice, so every intersection in a slice shows the same values — it's global, not specific to this forecast.</li>
<li>For <em>this</em> forecast I'd use a <strong>decomposition</strong>: SHAP splits the prediction into baseline + per-driver contributions that add up to the forecast (efficiency), e.g. "baseline + seasonality + promo + holiday lead".</li>
<li>If the objective is Tweedie, or the business wants a "no-driver" baseline, use <strong>Stepwise Decomposition</strong>: predict with all drivers off, add them back in importance order, and attribute each delta.</li>
<li>Then sanity-check the input: was the promotion really planned for November? A wrong future driver value is a common cause of a jump.</li>
</ul>`,
    tip: 'Importance is global; SHAP or stepwise explains this one forecast — and always check the future driver values.',
    links: ['dp-explainability', 'dp-cml-drivers', 'dp-cml-objective'],
  },
  {
    q: 'How do you engineer features for ML forecasting, and how do you avoid leakage?',
    a: `<ul>
<li><strong>Autoregressive features</strong>: lags and rolling-window means of history. A model forecasting <em>h</em> steps ahead can only use lags ≥ <em>h</em> — otherwise it is using numbers that don't exist yet.</li>
<li><strong>Calendar</strong>: month of year, holidays, trading days.</li>
<li><strong>Drivers</strong>: split into <em>known in advance</em> (promo calendar, price list, holidays) and <em>unknown</em> (weather, competitor activity), which need their own forecast — and inherit its error.</li>
<li><strong>Categorical drivers</strong> as flags or one-hot; lead/lag effects (demand rising the month before a holiday) via encodings such as triangular.</li>
<li>Leakage checks: build features only from data available at the forecast origin, and backtest with the driver values that would really have been known then.</li>
</ul>`,
    tip: 'Lags ≥ horizon, known-in-advance vs forecasted drivers, lead/lag encoding — and only information available at the origin.',
    links: ['dp-cml-drivers', 'dp-ml-basics', 'dp-backtesting'],
  },
  {
    q: 'The ML forecast beats the statistical forecast by two points of WMAPE in the backtest. Do you switch?',
    a: `<p>Not on that number alone. I'd check:</p>
<ul>
<li><strong>Robustness</strong> — is the gain consistent across several backtest origins, or driven by one window? A two-point gain from one origin is within noise on many portfolios.</li>
<li><strong>Where it wins</strong> — by segment and by lag. ML often wins on promoted, driver-rich items and loses or ties on stable or very sparse ones; a per-segment choice beats a blanket switch.</li>
<li><strong>Bias</strong> — a lower WMAPE with a new systematic bias can still raise inventory or cut service.</li>
<li><strong>Operational cost</strong> — run time, driver data that must be maintained for the future horizon, and whether planners can explain the number (importance, decomposition).</li>
<li><strong>Options in between</strong> — in o9 a forecast iteration can run Stat &amp; ML and combine them by best fit or an ensemble (the Forecast Strategy setting per iteration), so it needn't be all-or-nothing.</li>
</ul>
<p>Then run it in parallel for a few cycles and compare frozen-version, lag-based accuracy before committing.</p>`,
    tip: 'Check origins, segments, lags and bias; prefer per-segment best fit or an ensemble; confirm in parallel run before switching.',
    links: ['dp-best-fit', 'dp-backtesting', 'dp-ml-basics', 'dp-lag-accuracy', 'dp-explainability'],
  },
  {
    q: 'How would you prove an ML forecast is better in production, not just in a backtest?',
    a: `<ul>
<li><strong>Freeze versions</strong>: store every published forecast by cycle so accuracy can be measured at the decision lag against what was actually sent — backtests can't capture late data, driver forecast errors or overrides.</li>
<li><strong>Champion / challenger</strong>: keep the current method running alongside the new one for several cycles and compare on the same items, lags and metric.</li>
<li><strong>FVA chain</strong>: naïve → statistical → ML → planner → consensus. The ML step should add value over statistical, and planners should need fewer overrides.</li>
<li><strong>Downstream</strong>: bias, forecast stability cycle to cycle, and — ultimately — inventory and service in the supply plan.</li>
</ul>`,
    tip: 'Frozen versions at the decision lag, champion vs challenger, an FVA step for ML — and watch bias and stability, not only WMAPE.',
    links: ['dp-lag-accuracy', 'dp-fva', 'dp-horizon-cycle', 'dp-ml-basics'],
  },
  {
    q: 'Accuracy is good at product-family level but poor at item level. What do you do?',
    a: `<ul>
<li>That's expected to a degree: errors cancel when you aggregate, so item level will always look worse. The question is whether the <em>split</em> is the problem or the <em>family</em> forecast is.</li>
<li>If the family is right but items are wrong, look at <strong>disaggregation</strong>: the mix % may come from a history window that's too long (stale after a range change) or too short (noisy), or ignores promotions and new items.</li>
<li>Consider <strong>middle-out</strong>: forecast a level where the item signal is still readable (e.g. item × region) and split only the last step.</li>
<li><strong>Segment</strong> the items: stable A items may deserve their own statistical model; intermittent tails are better forecast at a higher level and split.</li>
<li>Measure item accuracy volume-weighted (WMAPE) so the tail doesn't dominate the picture.</li>
</ul>`,
    tip: 'Separate a bad family forecast from a bad split — then fix the mix window, move the forecast level, or segment.',
    links: ['dp-disaggregation', 'dp-top-down-bottom-up', 'dp-granularity', 'dp-segmentation', 'dp-accuracy'],
  },
  {
    q: 'How do you treat stock-outs in the demand history?',
    a: `<ul>
<li>Shipments during a stock-out record what you <em>could</em> ship, not what customers wanted — the history is <strong>censored</strong> and will drag the forecast down, which causes more stock-outs next year.</li>
<li>Identify the periods: zero or low shipments while inventory was zero, order backlogs, lost-sales logs, or a gap between orders and shipments.</li>
<li><strong>Correct</strong> them like outliers: replace with an estimate of unconstrained demand (orders, a fitted value, or a neighbour-period average) and keep the flag for audit.</li>
<li>Where possible forecast on <strong>orders or sell-out</strong> rather than shipments, and check whether demand moved to a substitute item (then the substitute's spike is also not organic).</li>
</ul>`,
    tip: 'Shipments under a stock-out are censored demand — flag, correct to unconstrained, and watch the substitute.',
    links: ['dp-data-exploration', 'dp-outliers', 'dp-data-foundation', 'dp-demand-function'],
  },
  {
    q: 'An old model is replaced by its successor next month. How do you handle the forecast?',
    a: `<ul>
<li><strong>Link history</strong>: map the predecessor's history to the successor (history realignment / like-item) so the statistical or ML model sees a continuous series instead of a new item with no history and an old one dropping to zero.</li>
<li><strong>Phase-in / phase-out</strong>: plan the overlap — the old item's forecast tapers while the new one ramps; the total for the pair should stay sensible.</li>
<li><strong>Scale</strong> where the successor is expected to differ (price point, wider distribution) with planner input — and record the assumption.</li>
<li>Exclude the old item's run-out period from accuracy and mix calculations so it doesn't distort them.</li>
</ul>`,
    tip: 'Realign history to the successor, plan the phase-in/phase-out overlap, and record the scaling assumption.',
    links: ['dp-data-foundation', 'dp-npi-promo', 'dp-disaggregation', 'dp-judgment'],
  },
  {
    q: 'How would you cut planner workload without hurting accuracy?',
    a: `<ul>
<li><strong>Segment</strong> the portfolio: stable, high-volume series can run touchless on the statistical/ML forecast; volatile or strategic ones get attention.</li>
<li><strong>Manage by exception</strong>: alerts only when something breaks a threshold — tracking signal, error above a band, large forecast change vs last cycle, big gap to sales input.</li>
<li><strong>Use FVA</strong> to show where overrides help and where they don't, and stop the ones that don't.</li>
<li><strong>Automate model choice</strong>: best fit re-run every cycle, so planners aren't hand-picking models.</li>
<li>Track the touchless rate and accuracy together, so lower effort is shown not to cost accuracy.</li>
</ul>`,
    tip: 'Segment, alert by exception, prove with FVA where humans add value, automate best fit — and report touchless rate next to accuracy.',
    links: ['dp-aggregate-mbe', 'dp-collab-exceptions', 'dp-segmentation', 'dp-fva', 'dp-best-fit'],
  },
  {
    q: 'What would you put on a demand planning performance dashboard?',
    a: `<ul>
<li><strong>Accuracy</strong>: WMAPE at the decision lag, by business unit and segment, trended over time.</li>
<li><strong>Bias</strong>: signed error and the share of series with a tracking signal outside its band.</li>
<li><strong>FVA</strong>: each process step versus the one before and versus naïve.</li>
<li><strong>Stability</strong>: how much the forecast changes cycle to cycle inside the supply lead time.</li>
<li><strong>Process</strong>: exceptions raised and resolved, touchless rate, overrides with reason codes, cycle closed on time.</li>
<li>Each metric with an owner and a target, and drill-down from total to item.</li>
</ul>`,
    tip: 'Accuracy at lag, bias, FVA, stability and process health — each with an owner and a drill-down.',
    links: ['dp-accuracy', 'dp-lag-accuracy', 'dp-fva', 'dp-collab-exceptions'],
  },
  {
    q: 'Supply complains the forecast changes too much every cycle. How do you fix the nervousness?',
    a: `<ul>
<li><strong>Measure it</strong>: forecast change between consecutive versions for the same target month, inside the supply lead time.</li>
<li><strong>Find the source</strong>: an over-reactive model (high smoothing constants), best fit flipping between models each cycle, unfiltered overrides, or noisy late data.</li>
<li><strong>Dampen at the source</strong>: lower α/β, require a margin before best fit switches model, use reason codes and thresholds for overrides.</li>
<li><strong>Protect execution</strong>: time fences — frozen near term, changes by approval in the slushy zone.</li>
<li>Balance it: a stable but wrong forecast is worse, so track stability alongside accuracy.</li>
</ul>`,
    tip: 'Measure version-to-version change, fix the reactive source (α, model flipping, overrides), and let time fences protect the near term.',
    links: ['dp-time-fence', 'dp-rolling-forecast', 'dp-ses', 'dp-best-fit', 'dp-horizon-cycle'],
  },
  {
    q: 'Walk me through setting up an ML (CML) forecast in an o9 forecast iteration.',
    a: `<p>At the level the Product Guide describes it, per iteration:</p>
<ol>
<li><strong>Scope</strong> — the iteration's planning level, time bucket and horizon (e.g. a weekly short-term iteration and a monthly mid-term one).</li>
<li><strong>Forecast engine</strong> — Stat only, ML only, or Stat &amp; ML.</li>
<li><strong>Forecast strategy</strong> — best fit or ensemble to combine them.</li>
<li><strong>CML setup</strong> — change defaults such as the slice level, number of leaves, lag list and objective function (Tweedie by default).</li>
<li><strong>Driver aggregation/disaggregation</strong> — how drivers move from their source level to the forecast level, which drivers are categorical, and how nulls are handled.</li>
<li><strong>Driver setup</strong> — which drivers are used in the iteration, with lead/lag via triangular encoding; driver control tables allow different drivers per market (one iteration per market).</li>
<li>Run, then review CML as part of system best fit in the analysis views, with driver importance and decomposition.</li>
</ol>`,
    tip: 'Scope → engine (Stat/ML/both) → best fit or ensemble → CML parameters → driver agg/disagg → driver setup with lead/lag → review.',
    links: ['dp-capability-map', 'dp-cml-drivers', 'dp-cml-objective', 'dp-cml-slicing', 'dp-multi-level', 'dp-best-fit'],
  },
  {
    q: 'Driver importance shows lag_1 dominating every other feature. Is that a problem?',
    a: `<ul>
<li>Not necessarily — recent demand is usually the strongest single predictor, so autoregressive features ranking first is normal.</li>
<li>But it matters <strong>which model</strong> you're looking at: with a direct strategy, the model for step <em>h</em> may only use lags ≥ <em>h</em>, so lag_1 can't exist beyond step 1 — far steps lean on longer lags, calendar and drivers. Importance aggregated across steps can hide that.</li>
<li>If drivers you know matter (promotions, holidays) barely register, check the <strong>driver data</strong> (wrong level, missing future values, encoding) before concluding they don't matter.</li>
<li>Importance shows reliance, not effect size or direction; for "how much did the promotion add", use SHAP or stepwise decomposition.</li>
<li>Gain and split can rank features differently; compare both.</li>
</ul>`,
    tip: 'Normal for short steps; check far-step models and the driver data, and use decomposition — not importance — to size a driver\'s effect.',
    links: ['dp-explainability', 'dp-cml-strategy', 'dp-cml-drivers'],
  },
  {
    q: 'The E-BIKE forecast looks right, but supply keeps showing shortages against it. Where do you look?',
    a: `<ul>
<li><strong>Translation</strong>: is the consensus disaggregated to the right item × location? A correct national number with a wrong DC-NORTH / DC-SOUTH split creates shortages in one DC and excess in the other.</li>
<li><strong>Timing</strong>: forecast bucket vs supply lead time — a monthly forecast placed at month start vs spread through the month, or demand landing inside a frozen fence where supply can't respond.</li>
<li><strong>Bias at the right lag</strong>: accuracy reported at lag 0 can look fine while the lag supply needs is biased low.</li>
<li><strong>Constraints</strong>: capacity, material, or supplier limits — then it's a supply problem to resolve in the supply review, with demand shaping or allocation as options.</li>
<li><strong>Priority</strong>: other demands (customer orders, safety stock) consuming supply first.</li>
</ul>`,
    tip: 'Check the location split, bucket timing vs fences, bias at the supply lag, then constraints and priorities.',
    links: ['dp-to-supply', 'dp-disaggregation', 'dp-time-fence', 'dp-lag-accuracy', 'dp-dsi'],
  },
];
