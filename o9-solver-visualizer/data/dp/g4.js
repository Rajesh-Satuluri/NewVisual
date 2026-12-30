// Group 4 — Accuracy & Best Fit: quizzes and self-explain prompts (Demand
// Planning). Same shapes as data/quiz-bank.js and data/self-explain.js.
export const QUIZ = {
  'dp-accuracy': [
    { q: 'Four months: actuals 100, 80, 50, 10; forecasts 90, 92, 55, 20. What is the WMAPE?',
      options: ['15.4%', '33.8%', '9.3%', '7.1%'], answer: 0,
      explanation: 'Absolute errors are 10, 12, 5, 10 → Σ|e| = 37; Σ actual = 240; WMAPE = 37 ÷ 240 = 15.4%. 33.8% is the MAPE (the 10-unit month alone contributes a 100% term), 9.25 is the MAD in units, and 7.1% is the bias (+17 ÷ 240).' },
    { q: 'A portfolio\'s MAPE is 47% while its WMAPE is 7%. What is the most likely explanation?',
      options: ['A few small-volume periods or items have huge percentage errors', 'The forecast is strongly biased upward', 'The big items are forecast badly', 'WMAPE was calculated incorrectly'], answer: 0,
      explanation: 'MAPE gives every period equal weight, so a month that sold 6 and was forecast at 18 adds a 200% term. WMAPE weights each miss by volume, so those 12 units count as 12 units. A large MAPE/WMAPE gap points to small-volume periods, not to bias or the big items.' },
    { q: 'A forecast has WMAPE 10%, bias +10% and a tracking signal of 8. What does that tell you?',
      options: ['The forecast is consistently too high — every miss is in the same direction', 'The forecast is accurate and unbiased', 'The errors are random and will cancel out', 'The forecast is consistently too low'], answer: 0,
      explanation: 'With error = F − A, a positive bias means over-forecasting. When bias equals WMAPE, every error has the same sign, and the tracking signal (Σe ÷ MAD) equals the number of periods — far beyond the usual ±4 alarm. Inventory builds every month.' },
  ],
  'dp-backtesting': [
    { q: 'Why is a model\'s error on its own training data a poor guide to its forecast accuracy?',
      options: ['The parameters were tuned to that data, so the fit flatters the model — only unseen months give an honest score', 'Training data always contain outliers', 'In-sample error is measured in units, not percent', 'Training error is always higher than test error'], answer: 0,
      explanation: 'Parameters are chosen to minimise error on the training months, and a flexible model can memorise noise. The honest test is out-of-sample: fit on the training window only, forecast the hidden months, and score those.' },
    { q: 'What does a rolling-origin backtest do?',
      options: ['Repeats the holdout from several successive cut-offs, refitting each time, and pools the scores', 'Shuffles the months randomly into training and test folds', 'Tests the model on the same months it was trained on, several times', 'Uses only the most recent month as a test'], answer: 0,
      explanation: 'Each cut-off trains on everything before it, forecasts h months ahead and is scored; the cut-off then moves forward. Pooling the origins gives a steadier score than a single holdout and keeps time order (no training on the future), and every forecast is tagged with its lag.' },
    { q: 'A planner tunes α on all 36 months, then reports the error of that α on the last 6 months as "holdout accuracy". What is wrong?',
      options: ['Leakage: the test months influenced the parameter, so the score is optimistic', 'Nothing — that is a standard holdout', 'The holdout should be 12 months', 'α should be tuned on the test months only'], answer: 0,
      explanation: 'Anything decided while looking at the test months — parameters, model choice, outlier rules — leaks information. Parameters must be re-tuned inside each training window, as the canvas does every time the cut-off moves.' },
  ],
  'dp-best-fit': [
    { q: 'In a best-fit run, how are the candidate models and the winner decided?',
      options: ['A segment rule picks the candidates; a common backtest scores them; the lowest error wins and is refitted on all history', 'Every model in the library is run and the best in-sample fit wins', 'The planner picks one model for the whole portfolio', 'The model with the most parameters wins'], answer: 0,
      explanation: 'Rules by segment keep the list sensible (seasonal series try Holt–Winters, intermittent ones Croston-type methods, naïve always as baseline). All candidates are scored out-of-sample on the same windows; the winner is refitted on the full history to forecast.' },
    { q: 'When is an ensemble (average of the top few models) most likely to beat the single best-fit model?',
      options: ['When the series is noisy, short or intermittent and no model is clearly right', 'When one seasonal model fits far better than the rest', 'Never — averaging always dilutes accuracy', 'Only when all models have the same score'], answer: 0,
      explanation: 'Averaging lets different models\' errors partly cancel and stabilises the forecast. In the engine the ensemble wins on the intermittent spare part and a new e-kit; on clean seasonal series it dilutes the clear winner.' },
    { q: 'The best-fit model\'s forecast is 40% above last year with no known driver. What should happen next?',
      options: ['A reasonability check flags it for planner review before it is published', 'Publish it — best fit guarantees the lowest error', 'Switch the whole portfolio to naïve', 'Delete the series\' history and refit'], answer: 0,
      explanation: 'Best fit only means "lowest backtest error among the candidates". Reasonability checks (year-on-year change, level jumps, vanished seasonality) catch forecasts that are statistically best but not believable; tracking flagged volume shows whether the rules need fixing.' },
  ],
  'dp-lag-accuracy': [
    { q: 'Production needs a 3-month lead time. At which lag should forecast accuracy be reported for that decision?',
      options: ['Lag 3 — the version made when the decision was locked', 'Lag 1 — the most recent forecast', 'Lag 0 — the forecast made in the month itself', 'The average of all lags'], answer: 0,
      explanation: 'The lag-3 forecast is the one supply acted on. Later versions are more accurate but arrive too late to change the plan, so reporting them flatters the process.' },
    { q: 'A forecast for June was made in the March cycle (using history through February). Using lag = target − cycle + 1 with cycle = the month the version is made for, what lag is it?',
      options: ['Lag 4', 'Lag 3', 'Lag 2', 'Lag 6'], answer: 0,
      explanation: 'Made after February means the first forecast month (lag 1) is March; April is lag 2, May lag 3, June lag 4. Conventions differ (some call the current month lag 0) — always state yours.' },
    { q: 'What must be stored to compute accuracy by lag?',
      options: ['Every published forecast version, stamped with the planning cycle it was made in', 'Only the current forecast and the actuals', 'The model parameters of the current run', 'The average error of each month'], answer: 0,
      explanation: 'Lag accuracy compares, for each target, the version made L periods earlier with the actual. Without snapshots keyed by planning cycle there is only the latest number, and the history of versions cannot be reconstructed.' },
  ],
  'dp-fva': [
    { q: 'Naïve WMAPE is 12.1%, statistical 3.6%, and after the sales override 8.2%. What is the FVA of the sales override?',
      options: ['−4.6 points — it destroyed value', '+4.6 points — it added value', '+8.5 points', '−8.5 points'], answer: 0,
      explanation: 'FVA = error of the reference step − error of this step = 3.6 − 8.2 = −4.6 points. Negative FVA means the touch made the forecast worse. (+8.5 points is the stat forecast\'s FVA over naïve.)' },
    { q: 'Why does an FVA analysis include a naïve forecast?',
      options: ['It is the free, no-skill benchmark: if the statistical forecast cannot beat it, the models are not earning their keep', 'Naïve is usually the most accurate forecast', 'It is required to compute WMAPE', 'It replaces the consensus forecast'], answer: 0,
      explanation: 'Naïve costs nothing to produce. Every step of the process should be judged against something; comparing the statistical forecast with naïve shows whether modelling adds value at all.' },
    { q: 'Consensus scores slightly worse than the statistical forecast overall. What is the best next step?',
      options: ['Break FVA down by input and segment, then re-weight or restrict the inputs that destroy value', 'Abolish the consensus process immediately', 'Ignore it — a small difference is noise', 'Increase the weight of the sales input'], answer: 0,
      explanation: 'Overall FVA near zero can hide inputs that add a lot on promotions and hurt elsewhere. Find the red steps (in the engine: the optimistic sales input, and marketing double-counting a promotion the causal model already includes), feed back bias, and focus overrides where FVA is positive.' },
  ],
};

export const SELF_EXPLAIN = {
  'dp-accuracy': [
    { prompt: 'Explain why MAPE and WMAPE can tell very different stories about the same forecast.',
      answer: 'MAPE averages each period\'s percentage error with equal weight, so a small-volume period with a large percentage miss (6 sold, 18 forecast = 200%) counts as much as a busy month. WMAPE divides the total absolute error by total volume, so each unit of miss counts the same. When volumes vary a lot, MAPE is dominated by the small periods and WMAPE is not; MAPE is also undefined when actual is zero. That is why WMAPE is the usual portfolio KPI.' },
    { prompt: 'Explain the difference between accuracy and bias, and why a planner needs both.',
      answer: 'Accuracy metrics use absolute errors, so they measure how big the misses are regardless of direction. Bias uses signed errors (Σ(F − A) ÷ ΣA), so over- and under-forecasts cancel and only the systematic tilt remains. A forecast can be reasonably accurate yet biased — every miss high — which builds inventory each period; the tracking signal flags persistent bias.' },
  ],
  'dp-backtesting': [
    { prompt: 'Explain how a rolling-origin backtest works and why it is more trustworthy than in-sample fit.',
      answer: 'Choose several cut-offs. At each, fit and tune the model on the history before the cut-off only, forecast the next h months, and score those hidden months. Move the cut-off forward and repeat, then pool all the forecasts. In-sample fit is flattering because the parameters were tuned on that data; the rolling-origin score measures true out-of-sample accuracy, is steadier than a single holdout, and gives error by lag.' },
  ],
  'dp-best-fit': [
    { prompt: 'Walk through how a best-fit statistical forecast chooses a model for one series.',
      answer: 'Profile the series (seasonal, trending, intermittent, new). A rule turns the profile into a candidate list, always including a naïve baseline. Tune each candidate\'s parameters on training data, then score all of them on the same rolling-origin backtest (WMAPE, or cumulative error for intermittent items). The lowest score wins and is refitted on the full history. Optionally average the top few (ensemble) when that scores better, then run a reasonability check before publishing.' },
  ],
  'dp-lag-accuracy': [
    { prompt: 'Explain what forecast lag is and how you would choose which lag to report.',
      answer: 'Each planning cycle produces a new forecast version for every future month, so a target month has many forecasts: the one made six months before (lag 6), five months before, and so on. Error usually grows with lag. You report accuracy at the lag where the decision the forecast feeds is locked — the lead time of production or purchasing — because that is the version that drove the plan. It requires storing every version stamped with its planning cycle.' },
  ],
  'dp-fva': [
    { prompt: 'Explain Forecast Value Added and what you would do with a negative FVA result.',
      answer: 'FVA scores each step of the forecasting process (naïve, statistical, each override, consensus) against the same actuals with the same metric and lag, and compares each step with the one before: FVA = previous error − this error. Positive means the step improved the forecast. If a step is negative, break it down by input and segment, feed back its bias to the owner, reduce its weight or restrict it to where it has shown value (promotions, launches), and keep measuring in post-game reviews.' },
  ],
};
