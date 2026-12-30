// Group 5 — Hierarchy & Consensus: quizzes and self-explain prompts.
// Same shapes as data/quiz-bank.js and data/self-explain.js.
export const QUIZ = {
  'dp-top-down-bottom-up': [
    { q: 'A planner forecasts total company demand and splits it to every SKU-location by each one\'s share of the last 12 months. Where will this approach be weakest?',
      options: ['At the total level', 'At SKU level, for items whose seasonality or trend differs from the total', 'For items with stable, flat demand only', 'It is equally accurate at every level'], answer: 1,
      explanation: 'Top-down is strongest where it forecasts — the smooth total. A flat 12-month share cannot turn one total shape into a rising item, a flat item and a seasonal item, so lower-level accuracy suffers most where items behave unlike the total. On the tool\'s hold-out, top-down is several times worse than bottom-up at item level.' },
    { q: 'Which statement about the hybrid (check-and-balance) approach is correct?',
      options: ['It averages the top-down and bottom-up forecasts 50/50', 'It runs both views, investigates gaps beyond a tolerance, then reconciles the agreed number through the hierarchy', 'It forecasts only the middle level and ignores the others', 'It is used only for new products'], answer: 1,
      explanation: 'The two independent views act as a control: a large gap signals that one view is missing information (a launch, a lost customer, optimism). After review the agreed number is pushed through the hierarchy — often keeping the bottom-up mix and scaling it to the agreed total.' },
    { q: 'Summing the leaf forecasts gives a more accurate total than forecasting the total directly. Is that possible?',
      options: ['No — a higher-level forecast is always more accurate at its own level', 'Yes — if each lower-level series has its own pattern that its model captures, the sum can beat a direct forecast of the mixed total', 'Only if the leaves are all identical', 'Only when the forecast horizon is one month'], answer: 1,
      explanation: 'Aggregation smooths noise, but it also mixes unlike patterns into a series that is harder to model. Well-modelled pieces can add up to a better total; on the tool\'s hold-out the middle-out and bottom-up totals beat the direct total. Accuracy is not monotone in the level — measure it.' },
  ],
  'dp-disaggregation': [
    { q: 'Over the last two weeks a group sold 204 units, of which SKU C sold 56. The group forecast for next week is 120. With a 2-week mix, what is C\'s forecast?',
      options: ['About 27.5', 'About 32.9', 'About 40.0', 'About 56.0'], answer: 1,
      explanation: 'Mix = 56 ÷ 204 = 27.5%. Forecast = 120 × 0.275 ≈ 32.9. Because the mix shares sum to 100%, the SKU forecasts add back to the 120 exactly.' },
    { q: 'The online channel\'s share of an item has risen steadily for two years. Which history window for the channel mix is likely to work best?',
      options: ['The whole history, to average out noise', 'A short recent window (a few months), so the mix follows the drift', 'Exactly 12 months, always', 'The same month last year only'], answer: 1,
      explanation: 'A drifting mix makes old months stale: a long window remembers a business that no longer exists and under-splits the growing channel. A short window follows the drift; very short windows chase noise, so measure the error curve and pick the bottom. In the tool CITY-BIKE\'s channel split is best around three months.' },
    { q: 'What distinguishes reconciliation from disaggregation?',
      options: ['Reconciliation splits a forecast that exists only at the parent', 'Reconciliation adjusts forecasts that already exist at both levels so they add up, keeping each child\'s shape', 'They are two names for the same calculation', 'Reconciliation changes the parent total to match the old plan'], answer: 1,
      explanation: 'Disaggregation creates child numbers from the parent × mix. Reconciliation starts with independent child forecasts that do not sum to the parent and scales them (typically proportionally, period by period) so they do — keeping their individual seasonal shapes.' },
  ],
  'dp-consensus': [
    { q: 'Past WMAPE: statistical 8%, sales 16%, marketing 10%. With weights proportional to 1 / WMAPE, what weight does the statistical forecast get?',
      options: ['33%', 'About 43%', '50%', '80%'], answer: 1,
      explanation: '1/0.08 = 12.5, 1/0.16 = 6.25, 1/0.10 = 10; total 28.75. Stat weight = 12.5 ÷ 28.75 ≈ 43.5%; marketing ≈ 34.8%; sales ≈ 21.7%. The most accurate stream gets the most weight.' },
    { q: 'The sales input has been about 12% above actuals for a year. What is the best treatment in the consensus?',
      options: ['Average it in with full weight — errors cancel out', 'Divide it by about 1.12 (bias correction) before weighting, feed the bias back and address the incentive', 'Always set its weight to zero', 'Raise the statistical forecast by 12% to match'], answer: 1,
      explanation: 'A weighted average imports a share of every stream\'s bias — it does not cancel a one-sided error. Correcting the known bias keeps whatever information the input carries; feedback and separating targets from forecasts fix the cause.' },
    { q: 'Weights learned from the last 12 months make the consensus look excellent when scored on those same 12 months. What is the problem?',
      options: ['None — that is how weights should be validated', 'The weights are scored on the data they were fitted to, so the result is flattered; check them on a later period', 'WMAPE cannot be used for weighting', 'Twelve months is too much history'], answer: 1,
      explanation: 'Any fitted parameter looks good on its own training data. Learn the weights on one period and score them on the next (the tool\'s scoreboard learns on the first half of the track record and scores on the second) before claiming the consensus adds value.' },
  ],
};

export const SELF_EXPLAIN = {
  'dp-top-down-bottom-up': [
    { prompt: 'Explain why a forecast made at the total can be the most accurate at the total yet the least accurate at item level.',
      answer: 'At the total the series is smooth and its own model fits well. To reach items, the total must be split by mix percentages; a flat share of recent volume cannot reproduce items whose trend, seasonality or lifecycle differ from the total, so each item inherits the total\'s shape with the wrong pattern. The split adds error that does not exist at the top.' },
    { prompt: 'Describe a check-and-balance process between a top-down and a bottom-up forecast, step by step.',
      answer: 'Produce both independently; compare them at an agreed level and horizon; flag periods where the gap exceeds a tolerance; owners explain each gap (launch, lost customer, optimism, sandbagging); agree the number; reconcile it through the hierarchy, usually scaling the bottom-up mix to the agreed total; record the decision and later check which view was closer.' },
  ],
  'dp-disaggregation': [
    { prompt: 'Why can no single history window be best for every parent in the hierarchy? Use two examples.',
      answer: 'The best window depends on how the mix behaves. A drifting mix (online channel growing) wants a short window so the shares follow the drift, while a stable mix (two DCs with a fixed split) wants a long window so noise averages out. A launch inside the parent wants a window that excludes pre-launch months, and children with different seasonality want a time-phased profile. Hence flexible windows, chosen by measuring the mix error.' },
    { prompt: 'How would you test a disaggregation profile without the parent forecast error getting in the way?',
      answer: 'Go back to past origins, compute the shares the profile would have produced then, split the parent\'s actual demand over the following months by those shares, and score the children against their actuals. Because the parent is known, the error that remains is due only to the mix.' },
  ],
  'dp-consensus': [
    { prompt: 'Explain why weighting a consensus by track record should be combined with bias correction.',
      answer: 'Track-record weights reward accuracy but a weighted average still imports each stream\'s bias in proportion to its weight. A stream that is consistently high may still carry useful information; dividing out its measured bias first lets that information in without the bias. Then weights can be set on the corrected streams and checked on a later period.' },
  ],
};
