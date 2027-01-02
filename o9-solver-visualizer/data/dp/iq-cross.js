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
    a: `<p><strong>A monthly cycle with an owner for each step: collect and explore data, cleanse, segment, generate the statistical or ML baseline and pick by best fit, enrich with market input and review by exception, agree the consensus, hand it to supply, and measure accuracy and forecast value added to improve the next cycle.</strong></p>
<ol>
<li><strong>Collect and explore:</strong> history at the planning level plus drivers (promotion calendar, price, holidays); check gaps, units, new and discontinued items.</li>
<li><strong>Cleanse:</strong> correct outliers and stock-out periods, keeping known causes such as promotions as drivers.</li>
<li><strong>Segment:</strong> volume, variability, trend, seasonality, intermittency, lifecycle; the segment decides which models are eligible.</li>
<li><strong>Baseline and best fit:</strong> backtest the eligible candidates and keep the best (or an ensemble).</li>
<li><strong>Enrich and review:</strong> sales, marketing and key-account inputs; planners touch only the series that break exception rules.</li>
<li><strong>Consensus:</strong> the demand review agrees one number and records assumptions.</li>
<li><strong>Hand off:</strong> the released consensus goes to supply planning, protected by time fences.</li>
<li><strong>Measure:</strong> accuracy and bias at the decision lag, and FVA per step, which feeds the next cycle.</li>
</ol>
<p><strong>Example (this tool's engine, one default run):</strong> <strong>135</strong> events in a fixed order; cleansing corrects <strong>3</strong> points (including HELMET Sep Y2, 405 → 133), the backtest step runs <strong>48</strong> candidate backtests, and best fit makes <strong>11</strong> choices.</p>
<p><strong>Key takeaway:</strong> data → cleanse → segment → baseline and best fit → enrich → consensus → hand-off → measure, with an owner for each.</p>`,
    tip: 'Data → cleanse → segment → baseline + best fit → enrich → consensus → hand-off → measure FVA, and say who owns each step.',
    links: ['dp-process', 'dp-data-exploration', 'dp-outliers', 'dp-segmentation', 'dp-best-fit', 'dp-consensus', 'dp-to-supply', 'dp-fva'],
  },
  {
    q: 'How do you choose between a statistical model and ML for a given forecast?',
    a: `<p><strong>Empirically, by segment: a like-for-like backtest on the same holdout and metric decides. Statistical models suit short, stable series without meaningful drivers; ML pays off with enough data across many series and drivers that genuinely move demand.</strong></p>
<table>
<tr><th></th><th>Statistical</th><th>ML (gradient-boosted trees)</th></tr>
<tr><td>Learns from</td><td>Each series' own history</td><td>Many series at once, plus drivers</td></tr>
<tr><td>Strong on</td><td>Short, stable, driver-less series</td><td>Promoted, driver-rich items with enough data</td></tr>
<tr><td>Costs</td><td>Little</td><td>Driver data for the future horizon, run time, explainability work</td></tr>
</table>
<ul>
<li><strong>In o9 (DP Product Guide):</strong> an iteration can run Stat only, ML only, or Stat and ML, combined by best fit or ensemble, so CML simply competes in the best-fit tournament.</li>
<li><strong>Operational judgment:</strong> if ML wins by a hair on a stable series, the simpler model is often the better choice.</li>
</ul>
<p><strong>Example (this tool):</strong> on the ML panel, drivers lower WMAPE from <strong>18.1%</strong> (lags and calendar only) to <strong>14.0%</strong>. On the statistical side, a new product with 12 months of history (E-KIT) is still won by plain naïve.</p>
<p><strong>Key takeaway:</strong> drivers and data volume favour ML; short, stable, driver-less series favour statistics; the backtest is the referee.</p>`,
    tip: 'Drivers and data volume favour ML; short, stable, driver-less series favour stat, and a like-for-like backtest is the referee.',
    links: ['dp-model-types', 'dp-ml-basics', 'dp-best-fit', 'dp-backtesting', 'dp-cml-drivers'],
  },
  {
    q: 'Forecast accuracy dropped sharply last month. How do you investigate?',
    a: `<p><strong>Narrow it down step by step: where the error is concentrated, whether it is bias or noise, at which lag, which process step caused it, and whether data or the model is at fault. Then fix the cause and add an exception rule so it is caught earlier next time.</strong></p>
<ol>
<li><strong>Scope:</strong> slice WMAPE by product group, customer, region and segment; look at each slice's share of total error in units.</li>
<li><strong>Bias or noise:</strong> check bias and the tracking signal. A persistent one-sided error points to a structural change (lost customer, price change, competitor).</li>
<li><strong>Which lag:</strong> compare the lag supply commits at with lag 1.</li>
<li><strong>Which step:</strong> FVA by step: did the statistical baseline miss, or did an override make it worse?</li>
<li><strong>Data:</strong> an uncorrected outlier, a missing promotion flag, a hierarchy or unit change, late actuals.</li>
<li><strong>Model:</strong> for ML, driver importance and the decomposition of the affected series; was a future driver value wrong?</li>
<li><strong>Act and record:</strong> fix the cause, add an exception rule, note it for the demand review.</li>
</ol>
<p><strong>Example (this tool):</strong> CITY-BIKE @ DC-NORTH has a tracking signal of <strong>−7.6</strong> from small but consistent under-forecasts, a bias problem rather than noise. On KIDS-BIKE @ DC-NORTH, FVA points at a step: marketing's promotion lift, added to a model that already knows the promotions, raises WMAPE from <strong>7.8%</strong> to <strong>12.2%</strong>.</p>
<p><strong>Key takeaway:</strong> scope → bias vs noise → lag → process step → data → model → fix and add a rule.</p>`,
    tip: 'Scope → bias vs noise → which lag → which process step (FVA) → data → model → fix and add an exception rule.',
    links: ['dp-accuracy', 'dp-lag-accuracy', 'dp-fva', 'dp-outliers', 'dp-collab-exceptions', 'dp-explainability'],
  },
  {
    q: 'How does demand planning hand off to supply planning?',
    a: `<p><strong>The released consensus forecast is the hand-off, at the level supply plans (item × location × time bucket). It becomes independent demand for the supply solver, consumed by booked orders, governed by time fences, and supply's constraints come back to be resolved in the demand–supply review.</strong></p>
<ol>
<li><strong>Disaggregate:</strong> if demand is planned higher (family × region), split it to item × location by mix %.</li>
<li><strong>Convert:</strong> demand records with item, location, quantity, due date and priority.</li>
<li><strong>Consume:</strong> booked orders consume the forecast in the same period, so demand is not counted twice.</li>
<li><strong>Protect:</strong> time fences: frozen near term, changes within limits in the slushy zone, free beyond.</li>
<li><strong>Feed back:</strong> on-time, late and short quantities with root causes return to demand planning; gaps are resolved in the reconciliation review, sometimes by shaping demand.</li>
</ol>
<p><strong>Example (this tool's bridge into the Supply engine, Mar Y4):</strong> a Bike A forecast of <strong>171</strong> minus booked order D1 (80) leaves a net forecast of <strong>91</strong>. With the consensus forecast the plan is 87.1% on time, 35 units short, with material as the root cause.</p>
<p><strong>Key takeaway:</strong> consensus → disaggregated → independent demand into the solver, governed by time fences, with constraints fed back.</p>`,
    tip: 'Consensus → disaggregated to item × location → independent demand into the solver, governed by time fences, with constraints fed back through S&OP.',
    links: ['dp-dsi', 'dp-to-supply', 'dp-time-fence', 'dp-disaggregation', 'dp-rolling-forecast'],
  },
  {
    q: 'Which accuracy metric would you report to leadership, and why?',
    a: `<p><strong>WMAPE, always paired with bias, measured at the lag that matches the decision and on the forecast version that was actually sent at that lag. WMAPE is volume-weighted, so small items do not dominate; bias shows the direction WMAPE hides.</strong></p>
<ul>
<li><strong>WMAPE (Σ|error| ÷ Σ actual):</strong> volume-weighted, and never divides by a zero period as MAPE can.</li>
<li><strong>Bias:</strong> a consistently high plan builds inventory even at a "good" WMAPE.</li>
<li><strong>Decision lag:</strong> the lead time supply needs, scored on the frozen version from that lag, not the latest forecast.</li>
<li><strong>For diagnosis:</strong> MAD in units, the tracking signal, and FVA per process step.</li>
</ul>
<p><strong>Example (this tool):</strong></p>
<ul>
<li><strong>Why not MAPE:</strong> with two tiny months in the data, MAPE is <strong>47.4%</strong> while WMAPE is <strong>6.7%</strong>.</li>
<li><strong>Why bias too:</strong> an "always 10% high" forecast has a respectable WMAPE of <strong>9.8%</strong>, but a bias of <strong>+9.8%</strong>.</li>
<li><strong>Why the lag:</strong> CITY-BIKE @ DC-NORTH scores <strong>5.1%</strong> at lag 1 but <strong>6.8%</strong> at lag 6.</li>
</ul>
<p><strong>Key takeaway:</strong> WMAPE plus bias, at the decision lag, from the frozen version, and FVA to show the process earns its keep.</p>`,
    tip: 'WMAPE plus bias, at the decision lag, from the frozen version, and FVA to show the process earns its keep.',
    links: ['dp-accuracy', 'dp-lag-accuracy', 'dp-fva'],
  },
  {
    q: 'Given a new series, how do you decide which statistical model fits it?',
    a: `<p><strong>Profile the series, map the profile to eligible candidate models, tune each candidate's parameters on the training data, and choose between them on data they have not seen. Selection by fit alone rewards models that memorise history.</strong></p>
<table>
<tr><th>Profile</th><th>Candidates</th></tr>
<tr><td>Level only</td><td>Naïve, moving average, single exponential smoothing</td></tr>
<tr><td>Trend</td><td>Holt, ARIMA</td></tr>
<tr><td>Trend and season</td><td>Holt–Winters (additive or multiplicative), seasonal naïve</td></tr>
<tr><td>Intermittent</td><td>Croston-type methods (general practice)</td></tr>
<tr><td>Clear drivers</td><td>Causal regression</td></tr>
</table>
<ul>
<li><strong>Profile:</strong> trend (significant slope), seasonality (autocorrelation at the season lag after detrending), intermittency, history length.</li>
<li><strong>Tune, then select:</strong> α, β, γ tuned in-sample; the model chosen out-of-sample.</li>
<li><strong>Re-profile periodically:</strong> series change as products move through their lifecycle.</li>
</ul>
<p><strong>Example (this tool's best fit on 11 series):</strong> seasonal naïve and multiplicative Holt–Winters win on CITY-BIKE, ARIMA and Holt on E-BIKE, the causal model on KIDS-BIKE, a moving average on HELMET, and naïve on E-KIT, which has too little history for Holt–Winters (it needs <strong>26</strong> months).</p>
<p><strong>Key takeaway:</strong> profile → eligible candidates → tune in-sample → select out-of-sample.</p>`,
    tip: 'Segment → eligible candidates → tune in-sample → select out-of-sample.',
    links: ['dp-segmentation', 'dp-naive', 'dp-ses', 'dp-holt', 'dp-holt-winters', 'dp-arima', 'dp-best-fit'],
  },
  {
    q: 'How would you forecast an intermittent spare part, like a replacement wheel?',
    a: `<p><strong>Recognise the pattern (many zero periods), use a method that forecasts a rate rather than chasing each spike, judge it on cumulative error rather than period error, and let safety stock carry the timing uncertainty.</strong></p>
<ul>
<li><strong>Recognise it:</strong> high ADI (periods ÷ periods with demand); smoothing chases each spike and drops back toward zero.</li>
<li><strong>Method (general practice):</strong> Croston-type methods smooth the demand size and the interval between demands separately; the forecast is a rate (size ÷ interval), not a prediction of the month an order lands.</li>
<li><strong>Judge on cumulative error:</strong> period WMAPE rewards a flat zero forecast that would never put a wheel on the shelf.</li>
<li><strong>Safety stock:</strong> service comes mostly from the buffer; agree that with supply.</li>
<li><strong>For ML:</strong> a Tweedie objective is designed for zero-heavy, spiky demand.</li>
</ul>
<p><strong>Example (this tool):</strong> SPARE-WHEEL @ DC-NORTH has <strong>25 of 36</strong> months at zero, ADI <strong>2.36</strong> and CV² <strong>0.11</strong>: intermittent, so the engine scores it on cumulative error. On the ML panel's spare part, Tweedie scores <strong>76.5%</strong> WMAPE against <strong>82.1%</strong> for a squared-error objective.</p>
<p><strong>Key takeaway:</strong> forecast a rate, judge it on cumulative error, and let safety stock carry the timing uncertainty.</p>`,
    tip: 'Croston forecasts a rate, judge it on cumulative error, and let safety stock carry the timing uncertainty.',
    links: ['dp-segmentation', 'dp-backtesting', 'dp-cml-objective'],
  },
  {
    q: 'Sales wants to raise next quarter\'s forecast by 20%. What do you do?',
    a: `<p><strong>Ask for the assumption behind it, check the track record of past sales overrides, apply the change only where the assumption applies, and decide in the consensus review with the risk stated. No override without an assumption, an owner and an FVA record.</strong></p>
<ol>
<li><strong>Assumption:</strong> a new customer, a listing, a price move, a promotion? Record a reason code and an owner.</li>
<li><strong>Track record:</strong> the FVA of past sales overrides on this product line. If they have added value, weight them; if they have been biased upward, show the data.</li>
<li><strong>Scope:</strong> apply the uplift where the driver applies (one customer, one region), not across the whole family.</li>
<li><strong>Decide in consensus:</strong> with the risk explicit, and measure the outcome.</li>
</ol>
<p><strong>Example (this tool):</strong> a blanket +10% "to be safe" on HELMET raises WMAPE from <strong>6.2%</strong> to <strong>10.7%</strong> and makes the forecast worse in <strong>9</strong> of 12 months. The simulated sales stream runs <strong>+10.6%</strong> high across the portfolio, the kind of pattern a track record exposes.</p>
<p><strong>Key takeaway:</strong> assumption, owner, track record, scope, then a consensus decision that is measured afterwards.</p>`,
    tip: 'No override without an assumption, an owner and an FVA record, then decide in consensus.',
    links: ['dp-judgment', 'dp-fva', 'dp-consensus', 'dp-qualitative'],
  },
  {
    q: 'How does o9\'s CML forecasting work under the hood?',
    a: `<p><strong>The DP Product Guide describes CML as a low-code ML forecasting method built on decision-tree algorithms such as LightGBM and XGBoost. Its main features are independent per-bucket models, group modelling, extensive feature engineering and flexible objective functions, and it runs inside forecast iterations where it competes with, or is blended with, the statistical forecast.</strong></p>
<ul>
<li><strong>Group modelling:</strong> one model learns across many series, optionally per slice, so similar series cross-learn.</li>
<li><strong>Feature engineering:</strong> lag, lag-window and date features added automatically; drivers with null handling, encoding and categorical casting; lead/lag per driver.</li>
<li><strong>Strategies:</strong> direct (a model per bucket), recursive, or hybrid.</li>
<li><strong>Objective:</strong> Tweedie by default, for skewed, zero-heavy demand; regression, Poisson, quantile and others available.</li>
<li><strong>Complexity knobs:</strong> CML Leaves (150 weekly / 64 monthly to start), Min Leaf Data, Estimators (100).</li>
<li><strong>In the process:</strong> per iteration, Stat, ML or both, combined by best fit or ensemble.</li>
</ul>
<p><strong>Key takeaway:</strong> gradient-boosted trees, one model across many series, rich features, per-bucket models, Tweedie by default, and it competes in best fit.</p>`,
    tip: 'Gradient-boosted trees, one model across many series, rich features, direct per-bucket models, Tweedie by default, and it competes in best fit.',
    links: ['dp-ml-basics', 'dp-cml-drivers', 'dp-cml-objective', 'dp-cml-strategy', 'dp-cml-slicing'],
  },
  {
    q: 'A planner asks why the ML forecast for E-BIKE jumped in November. How do you explain it?',
    a: `<p><strong>Driver importance only says which drivers matter to the model overall. To explain this one forecast, use a decomposition: SHAP, or stepwise decomposition when the objective is Tweedie or planners want a "no-driver" baseline. Then check the future driver values, because a wrong planned value is a common cause of a jump.</strong></p>
<ol>
<li><strong>Importance is global:</strong> gain or split importance across the training data, not this forecast.</li>
<li><strong>SHAP:</strong> base (the model's average prediction) + driver contributions = the forecast.</li>
<li><strong>Stepwise:</strong> predict with all drivers off (the baseline), add them back in importance order, credit each with its delta. The DP Product Guide notes SHAP does not work with Tweedie; stepwise does.</li>
<li><strong>Check the inputs:</strong> was the promotion really planned for November? Is the holiday in the right week?</li>
</ol>
<p><strong>Example (this tool, a promoted month for KIDS-BIKE @ N1, forecast 63.0):</strong> SHAP credits the promotion <strong>+12.5</strong> on a base of 47.1; stepwise credits it <strong>+16.4</strong> on a baseline of 46.6. In months without a promotion, SHAP gives the promotion a small negative share (the global base already contains some promotion), while stepwise gives exactly zero.</p>
<p><strong>Key takeaway:</strong> importance is global; SHAP or stepwise explains this forecast; and always check the future driver values.</p>`,
    tip: 'Importance is global; SHAP or stepwise explains this one forecast, and always check the future driver values.',
    links: ['dp-explainability', 'dp-cml-drivers', 'dp-cml-objective'],
  },
  {
    q: 'How do you engineer features for ML forecasting, and how do you avoid leakage?',
    a: `<p><strong>Build lags and rolling windows of history, calendar features and drivers, and only ever use information that would have been available at the forecast origin. A model forecasting h steps ahead may only use lags of h or more, and drivers must be known (or forecast) for the future.</strong></p>
<ul>
<li><strong>Autoregressive:</strong> lags and rolling-window means; lags ≥ h for a step-h model.</li>
<li><strong>Calendar:</strong> month or week of year, holidays.</li>
<li><strong>Drivers known in advance:</strong> promotion calendar, price list, holidays.</li>
<li><strong>Drivers not known:</strong> weather or competitor activity need their own forecast, and inherit its error.</li>
<li><strong>Encoding:</strong> categorical drivers as flags or one-hot; lead/lag effects (demand rising before a holiday) via encodings such as triangular.</li>
<li><strong>Leakage checks:</strong> build features only from data available at the origin, and backtest with the driver values that would really have been known then.</li>
</ul>
<p><strong>Example (this tool):</strong> the step-1 model uses lags 1, 2, 3 and 12; the step-6 model lags 6, 7, 8 and 12. In a market whose promotion plan is known only 3 months ahead, a promotion in month 5 is invisible: the forecast is <strong>42.2</strong>, against <strong>54.7</strong> with a 12-month plan.</p>
<p><strong>Key takeaway:</strong> lags ≥ horizon, known vs forecast drivers, lead/lag encoding, and only information available at the origin.</p>`,
    tip: 'Lags ≥ horizon, known-in-advance vs forecasted drivers, lead/lag encoding, and only information available at the origin.',
    links: ['dp-cml-drivers', 'dp-ml-basics', 'dp-backtesting'],
  },
  {
    q: 'The ML forecast beats the statistical forecast by two points of WMAPE in the backtest. Do you switch?',
    a: `<p><strong>Not on that number alone. Check that the gain is robust across backtest origins, see where it wins (segment and lag), check bias, weigh the operational cost, consider combining rather than switching, and confirm in a parallel run.</strong></p>
<ul>
<li><strong>Robustness:</strong> is the gain consistent across several origins, or driven by one window?</li>
<li><strong>Where it wins:</strong> by segment and by lag. ML often wins on promoted, driver-rich items and ties or loses on stable or very sparse ones.</li>
<li><strong>Bias:</strong> a lower WMAPE with a new systematic bias can still raise inventory or cut service.</li>
<li><strong>Operational cost:</strong> run time, driver data to maintain for the future, and whether planners can explain the number.</li>
<li><strong>In between:</strong> in o9 an iteration can run Stat and ML and combine them by best fit or ensemble, so it need not be all or nothing.</li>
<li><strong>Parallel run:</strong> compare frozen-version, lag-based accuracy for a few cycles before committing.</li>
</ul>
<p><strong>Example (this tool):</strong> SES on HELMET scores anywhere from <strong>1.8%</strong> to <strong>7.7%</strong> depending on the backtest cut-off, so a two-point difference from one origin can be noise. Re-running best fit six months earlier changes the winner on <strong>3 of 9</strong> series.</p>
<p><strong>Key takeaway:</strong> check origins, segments, lags and bias; prefer per-segment best fit or an ensemble; confirm in a parallel run.</p>`,
    tip: 'Check origins, segments, lags and bias; prefer per-segment best fit or an ensemble; confirm in parallel run before switching.',
    links: ['dp-best-fit', 'dp-backtesting', 'dp-ml-basics', 'dp-lag-accuracy', 'dp-explainability'],
  },
  {
    q: 'How would you prove an ML forecast is better in production, not just in a backtest?',
    a: `<p><strong>Store every published forecast by cycle, run the current method and the new one side by side for several cycles, and compare them on the same items, lags and metric. Add ML as a step in the FVA chain, and watch bias, stability and the supply outcomes, not only WMAPE.</strong></p>
<ul>
<li><strong>Freeze versions:</strong> accuracy at the decision lag against what was actually sent. Backtests miss late data, driver forecast errors and overrides.</li>
<li><strong>Champion and challenger (general practice):</strong> both methods in parallel on the same scope.</li>
<li><strong>FVA chain:</strong> naïve → statistical → ML → planner → consensus. ML should add value over statistical, and planners should need fewer overrides.</li>
<li><strong>Downstream:</strong> bias, cycle-to-cycle stability, and ultimately inventory and service in the supply plan.</li>
</ul>
<p><strong>Example (this tool):</strong> E-BIKE @ DC-SOUTH's Dec Y3 was forecast <strong>6</strong> times; the lag-6 version (96.7) was closer to the actual (96) than the lag-1 version (106.8). Only stored versions make that visible, and only they show which forecast supply actually acted on.</p>
<p><strong>Key takeaway:</strong> frozen versions at the decision lag, champion vs challenger, an FVA step for ML, and bias and stability alongside WMAPE.</p>`,
    tip: 'Frozen versions at the decision lag, champion vs challenger, an FVA step for ML, and watch bias and stability, not only WMAPE.',
    links: ['dp-lag-accuracy', 'dp-fva', 'dp-horizon-cycle', 'dp-ml-basics'],
  },
  {
    q: 'Accuracy is good at product-family level but poor at item level. What do you do?',
    a: `<p><strong>Some of that is expected, because errors cancel when you aggregate. The real question is whether the family forecast or the split is the problem. If the family is right and the items wrong, fix the mix, move the forecast level down (middle-out), or segment the items.</strong></p>
<ul>
<li><strong>Bad split:</strong> the mix window may be too long (stale after a range change), too short (noisy), or blind to promotions and new items.</li>
<li><strong>Middle-out:</strong> forecast at a level where the item signal is still readable (for example item × location) and split only the last step.</li>
<li><strong>Segment:</strong> stable A items may deserve their own models; intermittent tails are better forecast higher and split.</li>
<li><strong>Measure honestly:</strong> volume-weighted item accuracy (WMAPE), so the tail does not dominate.</li>
</ul>
<p><strong>Example (this tool's hold-out, item level):</strong> a forecast made at the total and split down scores <strong>27.0%</strong>; bottom-up scores <strong>10.3%</strong>; middle-out (item × location) <strong>9.7%</strong>. For CITY-BIKE's drifting online share, a 3-month mix window errs <strong>6.6%</strong> against <strong>10.4%</strong> for 36 months.</p>
<p><strong>Key takeaway:</strong> separate a bad family forecast from a bad split, then fix the mix window, move the forecast level, or segment.</p>`,
    tip: 'Separate a bad family forecast from a bad split, then fix the mix window, move the forecast level, or segment.',
    links: ['dp-disaggregation', 'dp-top-down-bottom-up', 'dp-granularity', 'dp-segmentation', 'dp-accuracy'],
  },
  {
    q: 'How do you treat stock-outs in the demand history?',
    a: `<p><strong>Shipments during a stock-out record what could be shipped, not what customers wanted, so the history is censored and drags the forecast down, causing more stock-outs next year. Identify those periods, correct them to an estimate of unconstrained demand, keep the flag, and check substitutes.</strong></p>
<ul>
<li><strong>The course's point:</strong> shipment data must be corrected for past stock-outs, otherwise they influence the statistical forecast.</li>
<li><strong>Identify:</strong> zero or low shipments while inventory was zero, order backlogs, lost-sales logs, a gap between orders and shipments.</li>
<li><strong>Correct:</strong> replace with an estimate of unconstrained demand (orders, a fitted value, a neighbour average) and keep the raw value and a flag for audit.</li>
<li><strong>Better source:</strong> where possible forecast on orders or sell-out rather than shipments.</li>
<li><strong>Substitutes:</strong> if demand moved to a substitute item, its spike is not organic either.</li>
</ul>
<p><strong>Key takeaway:</strong> shipments under a stock-out are censored demand: flag, correct to unconstrained, and watch the substitute.</p>`,
    tip: 'Shipments under a stock-out are censored demand: flag, correct to unconstrained, and watch the substitute.',
    links: ['dp-data-exploration', 'dp-outliers', 'dp-data-foundation', 'dp-demand-function'],
  },
  {
    q: 'An old model is replaced by its successor next month. How do you handle the forecast?',
    a: `<p><strong>Link the predecessor's history to the successor so the model sees one continuous series, plan the phase-in and phase-out overlap, scale where the successor is expected to differ, and keep the run-out period out of accuracy and mix calculations.</strong></p>
<ul>
<li><strong>Link history:</strong> history realignment or a like-item link, instead of a new item with no history and an old one dropping to zero.</li>
<li><strong>Phase-in / phase-out:</strong> the old item tapers while the new one ramps; the pair's total should stay sensible.</li>
<li><strong>Scale:</strong> where the successor differs (price point, wider distribution), with planner input and a recorded assumption.</li>
<li><strong>Exclude the run-out:</strong> from accuracy and mix calculations, so it does not distort them.</li>
<li><strong>In o9 (DP Product Guide):</strong> history and forecast realignment are DP Foundation capabilities, and product transition and discontinuation sit in NPI Forecasting; by name only.</li>
</ul>
<p><strong>Example (this tool, realigning E-KIT's DC-SOUTH history into DC-NORTH):</strong> two series become one, and the naïve forecast for DC-NORTH rises from <strong>95</strong> to <strong>137</strong>, instead of one series looking like it collapsed and the other like a new product.</p>
<p><strong>Key takeaway:</strong> realign history to the successor, plan the overlap, and record the scaling assumption.</p>`,
    tip: 'Realign history to the successor, plan the phase-in/phase-out overlap, and record the scaling assumption.',
    links: ['dp-data-foundation', 'dp-npi-promo', 'dp-disaggregation', 'dp-judgment'],
  },
  {
    q: 'How would you cut planner workload without hurting accuracy?',
    a: `<p><strong>Segment the portfolio so stable series run touchless, alert only on exceptions ranked by volume at stake, use FVA to stop overrides that do not help, automate model choice, and report the touchless rate next to accuracy so lower effort is shown not to cost accuracy.</strong></p>
<ul>
<li><strong>Segment:</strong> stable, high-volume series run on the statistical or ML forecast; volatile or strategic ones get attention.</li>
<li><strong>Manage by exception:</strong> alerts only when a threshold breaks: tracking signal, error above a band, a large change versus last cycle, a big gap to sales input.</li>
<li><strong>FVA:</strong> shows where overrides help; stop the ones that do not.</li>
<li><strong>Automate best fit:</strong> so planners are not hand-picking models.</li>
<li><strong>Track both:</strong> touchless rate and accuracy.</li>
</ul>
<p><strong>Example (this tool):</strong> at default thresholds, the exception rules raise <strong>20</strong> exceptions across 11 series, and ranked by units at stake the top 20% of that inbox carries <strong>61%</strong> of the volume at risk. On the error grid, the worst 20% of cells hold <strong>43%</strong> of all error in units.</p>
<p><strong>Key takeaway:</strong> segment, alert by exception, prove with FVA where people add value, automate best fit, and report touchless rate next to accuracy.</p>`,
    tip: 'Segment, alert by exception, prove with FVA where humans add value, automate best fit, and report touchless rate next to accuracy.',
    links: ['dp-aggregate-mbe', 'dp-collab-exceptions', 'dp-segmentation', 'dp-fva', 'dp-best-fit'],
  },
  {
    q: 'What would you put on a demand planning performance dashboard?',
    a: `<p><strong>Accuracy at the decision lag, bias, forecast value added, forecast stability and process health, each with an owner, a target and drill-down from total to item.</strong></p>
<table>
<tr><th>Metric</th><th>What it shows</th></tr>
<tr><td>WMAPE at the decision lag</td><td>Accuracy, by business unit and segment, trended</td></tr>
<tr><td>Bias and tracking-signal breaches</td><td>Systematic over- or under-forecasting</td></tr>
<tr><td>FVA by step</td><td>Whether each process step beats the one before, and naïve</td></tr>
<tr><td>Stability</td><td>How much the forecast changes cycle to cycle inside the supply lead time</td></tr>
<tr><td>Process health</td><td>Exceptions raised and resolved, touchless rate, overrides with reason codes, cycle closed on time</td></tr>
</table>
<ul>
<li><strong>Owner and target:</strong> every metric has both.</li>
<li><strong>Drill-down:</strong> from total to family to item, so a good total cannot hide bad items.</li>
<li><strong>In o9:</strong> the DP Product Guide lists FVA, common lag modelling, over/under and post-game analysis under Collaborative Demand Planning; this tool teaches them at map level.</li>
</ul>
<p><strong>Key takeaway:</strong> accuracy at lag, bias, FVA, stability and process health, each with an owner and a drill-down.</p>`,
    tip: 'Accuracy at lag, bias, FVA, stability and process health, each with an owner and a drill-down.',
    links: ['dp-accuracy', 'dp-lag-accuracy', 'dp-fva', 'dp-collab-exceptions'],
  },
  {
    q: 'Supply complains the forecast changes too much every cycle. How do you fix the nervousness?',
    a: `<p><strong>Measure the change between consecutive versions inside the supply lead time, find its source (an over-reactive model, best fit flipping between models, unfiltered overrides, noisy late data), dampen it there, and protect execution with time fences, while tracking accuracy so the plan does not become stable but wrong.</strong></p>
<ol>
<li><strong>Measure:</strong> version-to-version change for the same target month, inside the lead time.</li>
<li><strong>Find the source:</strong> high smoothing constants, model flipping, overrides, late data.</li>
<li><strong>Dampen at the source:</strong> lower α and β; require a margin before best fit switches model; reason codes and thresholds for overrides.</li>
<li><strong>Protect execution:</strong> time fences: frozen near term, changes within limits in the slushy zone.</li>
<li><strong>Balance:</strong> track stability alongside accuracy.</li>
</ol>
<p><strong>Example (this tool):</strong> on stable HELMET, α = 0.9 scores <strong>11.7%</strong> against <strong>7.1%</strong> for α = 0.1: the reactive setting is both jumpier and less accurate. Re-running best fit six months earlier switches the winner on <strong>3 of 9</strong> series. A time fence with a ±10% slushy tolerance turns a +30% request in month 4 into a capped change (225.8 → 248.3).</p>
<p><strong>Key takeaway:</strong> measure version-to-version change, fix the reactive source, and let time fences protect the near term.</p>`,
    tip: 'Measure version-to-version change, fix the reactive source (α, model flipping, overrides), and let time fences protect the near term.',
    links: ['dp-time-fence', 'dp-rolling-forecast', 'dp-ses', 'dp-best-fit', 'dp-horizon-cycle'],
  },
  {
    q: 'Walk me through setting up an ML (CML) forecast in an o9 forecast iteration.',
    a: `<p><strong>At the level the DP Product Guide describes it, per forecast iteration: set the scope, choose the forecast engine and strategy, adjust the CML parameters, set driver aggregation and disaggregation, choose the drivers with lead and lag, then run and review CML inside the system best fit.</strong></p>
<ol>
<li><strong>Scope:</strong> the iteration's level, time bucket and horizon (for example a weekly short-term and a monthly mid-term iteration).</li>
<li><strong>Forecast engine:</strong> Stat only, ML only, or Stat and ML.</li>
<li><strong>Forecast strategy:</strong> best fit or ensemble.</li>
<li><strong>CML set-up:</strong> change defaults such as slice level, number of leaves, lag list and objective function (Tweedie by default).</li>
<li><strong>Driver aggregation / disaggregation:</strong> how drivers move from their source level to the forecast level, which are categorical, how nulls are handled.</li>
<li><strong>Driver set-up:</strong> which drivers the iteration uses, with lead and lag (ML Driver Lead defaults to 3, Lag to 2); driver control tables allow different drivers per market.</li>
<li><strong>Run and review:</strong> through the System Stat actions; CML appears in the system best fit in the Analysis Cockpit, with driver importance and decomposition in the review views.</li>
</ol>
<p><strong>Watch-outs from the Guide:</strong> the UI does not validate CML parameters (check the logs), and a wrong stat-parent set-up cannot be rolled back once Generate Stat Actuals has run.</p>
<p><strong>Key takeaway:</strong> scope → engine → best fit or ensemble → CML parameters → driver aggregation → driver set-up with lead/lag → review.</p>`,
    tip: 'Scope → engine (Stat/ML/both) → best fit or ensemble → CML parameters → driver agg/disagg → driver setup with lead/lag → review.',
    links: ['dp-capability-map', 'dp-cml-drivers', 'dp-cml-objective', 'dp-cml-slicing', 'dp-multi-level', 'dp-best-fit'],
  },
  {
    q: 'Driver importance shows lag_1 dominating every other feature. Is that a problem?',
    a: `<p><strong>Not necessarily: recent demand is usually the strongest single predictor. But check which models the importance covers, whether known drivers are being learned at all, and remember that importance shows how much the model relies on a feature, not its effect on one forecast.</strong></p>
<ul>
<li><strong>Which models:</strong> with a direct strategy, the step-h model may only use lags ≥ h, so lag_1 exists only in the step-1 model; far steps lean on longer lags, calendar and drivers. Importance pooled across steps can hide that.</li>
<li><strong>Drivers barely registering:</strong> check the driver data (wrong level, missing future values, encoding) before concluding they do not matter.</li>
<li><strong>Reliance, not effect:</strong> for "how much did the promotion add", use SHAP or stepwise decomposition.</li>
<li><strong>Gain vs split:</strong> they can rank features differently; compare both.</li>
</ul>
<p><strong>Example (this tool's KIDS-BIKE model):</strong> by split, the top feature is <strong>lag_1</strong> and the top bucket recent history; by gain, the top feature is <strong>lag_12</strong> and the top bucket seasonality. Promotion carries only <strong>8.3%</strong> of the gain, yet in a promoted month stepwise decomposition credits it <strong>+16.4</strong> units.</p>
<p><strong>Key takeaway:</strong> normal for short steps; check far-step models and the driver data, and use decomposition, not importance, to size a driver's effect.</p>`,
    tip: 'Normal for short steps; check far-step models and the driver data, and use decomposition, not importance, to size a driver\'s effect.',
    links: ['dp-explainability', 'dp-cml-strategy', 'dp-cml-drivers'],
  },
  {
    q: 'The E-BIKE forecast looks right, but supply keeps showing shortages against it. Where do you look?',
    a: `<p><strong>Check the translation into supply demand first (location split, bucket timing, time fences), then bias at the lag supply uses, then real constraints and priorities. A forecast can be right in total and still cause shortages.</strong></p>
<ol>
<li><strong>Location split:</strong> a correct national number with a wrong DC-NORTH / DC-SOUTH split creates shortages in one DC and excess in the other.</li>
<li><strong>Timing:</strong> a monthly forecast placed at month start vs spread through the month; demand landing inside a frozen fence where supply cannot respond.</li>
<li><strong>Bias at the supply lag:</strong> accuracy at lag 1 can look fine while the lag supply needs is biased low.</li>
<li><strong>Constraints:</strong> capacity, material or supplier limits: a supply problem for the supply review, with demand shaping or allocation as options.</li>
<li><strong>Priority:</strong> other demands (customer orders, safety stock) consuming supply first.</li>
</ol>
<p><strong>Example (this tool's bridge into the Supply engine):</strong> the rush order D4 is short in every scenario because it is due on day 3, inside its lead time at ASSY-B: a time-fence problem, not a forecast problem. In the July peak, the consensus plan is only <strong>47.5%</strong> on time with capacity as the root cause: a DSI decision, not a forecast error.</p>
<p><strong>Key takeaway:</strong> check the location split, bucket timing vs fences, bias at the supply lag, then constraints and priorities.</p>`,
    tip: 'Check the location split, bucket timing vs fences, bias at the supply lag, then constraints and priorities.',
    links: ['dp-to-supply', 'dp-disaggregation', 'dp-time-fence', 'dp-lag-accuracy', 'dp-dsi'],
  },
];
