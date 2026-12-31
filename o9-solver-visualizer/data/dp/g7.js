// Group 7 — o9 DP Platform: quizzes and self-explain prompts (Demand Planning).
// Same shapes as data/quiz-bank.js and data/self-explain.js.
export const QUIZ = {
  'dp-capability-map': [
    { q: 'In the o9 DP Product Guide, which block is documented in depth in the body text rather than only named in the contents?',
      options: ['NPI Forecasting', 'ML Advanced Forecasting (CML)', 'Collaborative Demand Planning', 'DP Foundation'], answer: 1,
      explanation: 'The Guide’s body covers ML Advanced Forecasting — CML, driver importance, decomposition, the hybrid direct–recursive strategy, the slice recommender. The other blocks appear as headings in its capability list, so they are taught at map level.' },
    { q: 'Under which block does the Guide list “Intelligent Exceptions with System Recommended Actions”?',
      options: ['Basic ML / Stat Forecasting', 'o9 Shared', 'Collaborative Demand Planning', 'Demand Sensing'], answer: 2,
      explanation: 'It sits with Forecast Comparison, Over/Under, FVA and Consensus Forecast Creation in Collaborative Demand Planning — exceptions steer which series planners review in the consensus cycle. Forecast Reasonability is the stat-side check.' },
    { q: 'A candidate says: “The Guide explains how o9’s NPI V2 chooses like items.” What is the accurate response?',
      options: ['Correct — NPI V2 uses attribute matching', 'Correct — NPI V2 uses the CML model', 'The Guide lists NPI V1 and V2 but does not document how they work', 'NPI is not part of o9 DP'], answer: 2,
      explanation: 'NPI Forecasting (V1, V2), Product Transition and Product Discontinuation are named in the contents only. Explain the like-item concept and say you would confirm the configuration — never invent the mechanics.' },
  ],
  'dp-data-foundation': [
    { q: 'All E-KIT customers of DC-SOUTH will be served from DC-NORTH from next month. What does history realignment do?',
      options: ['Deletes DC-SOUTH’s history', 'Moves DC-SOUTH’s history into DC-NORTH so the model sees one continuous series at the new grain', 'Forecasts DC-NORTH as a new product', 'Changes the recorded sales of both DCs in the ledger'], answer: 1,
      explanation: 'Without realignment DC-SOUTH looks discontinued and DC-NORTH shows a fake level jump. Realignment rebuilds the model’s history at the new grain; the raw actuals remain as recorded.' },
    { q: 'Why should a combination that has left the active assortment not get a statistical forecast?',
      options: ['Statistical models cannot handle zeros', 'Its old history would produce phantom demand, waste run time and distort accuracy KPIs', 'The assortment table is only used for reporting', 'It must be forecast with ML instead'], answer: 1,
      explanation: 'Forecast only what is, or will be, sold. Inactive combinations keep history for reporting; newly active ones need NPI handling instead of zeros.' },
    { q: 'In the engine’s trace, why can the segmentation step not run before cleansing finishes?',
      options: ['Segmentation is slower', 'Segmentation measures variability, trend and seasonality — on uncleansed data an outlier would distort them', 'Segmentation needs the forecast', 'It can; the order is arbitrary'], answer: 1,
      explanation: 'Each step consumes the previous step’s output. A keying error tripling one month would inflate the coefficient of variation and could change the segment and therefore the candidate models. The fixed order is the orchestration.' },
  ],
  'dp-npi-promo': [
    { q: 'In a like-item forecast, what is borrowed from the analog item?',
      options: ['Its volume level', 'Its normalised shape (launch curve); the level comes from the launch plan and then from actuals', 'Its statistical model parameters', 'Its promotion calendar'], answer: 1,
      explanation: 'Shape from the analog, level from the plan. After k months, re-anchor: scale = Σ actuals so far ÷ Σ profile so far, keep the shape for the months not yet seen.' },
    { q: 'Three months after launch, a new product sold 20, 30 and 36 units. A naïve model forecasts the rest of the year. What is the likely error?',
      options: ['Random, unbiased error', 'Systematic under-forecast while the ramp continues', 'Systematic over-forecast', 'Zero error, because naïve is the best fit for new items'], answer: 1,
      explanation: 'Naïve forecasts a flat 36 while adoption is still climbing, so every remaining month is under-forecast — negative bias. In the tool the engine’s naïve has a bias of about −40% over the next 9 months of E-KIT @ DC-SOUTH.' },
    { q: 'A causal model has a promo coefficient of +48 units. A promotion runs at a deeper discount than usual and the price coefficient is −0.6 units per $. What else should a planner adjust for that the model does not see?',
      options: ['Nothing — the model captures everything', 'Pre-buy, post-promo dip and cannibalisation of sister items', 'The trend coefficient', 'The holiday flag'], answer: 1,
      explanation: 'A monthly single-item regression gives gross lift. Net incremental volume is lower once pre-buy, the dip after the event and cannibalisation are taken off; halo on complements can add some back.' },
  ],
  'dp-collab-exceptions': [
    { q: 'Why rank forecast exceptions by volume impact rather than by percentage error?',
      options: ['Percentages are harder to compute', 'So a large miss on a tiny item does not outrank a small miss on a top seller — planners work where units are at stake', 'Because tracking signals are in units', 'Volume impact is always smaller'], answer: 1,
      explanation: 'A 30% error on a spare part selling 7 a month matters less than 5% on a bike selling 200. In the tool the spare part’s exception sits at the bottom of the inbox despite its large percentage error.' },
    { q: 'A series has a tracking signal of −7.6 but only a 4.5% bias. What does that tell you?',
      options: ['The error is huge', 'The errors are small but consistently on the same side — a systematic under-forecast worth fixing', 'The data contain outliers', 'The series is intermittent'], answer: 1,
      explanation: 'TS = Σ errors ÷ MAD measures consistency in units of typical error. Small, persistent bias gives a large TS — exactly the pattern of CITY-BIKE @ DC-NORTH in the engine.' },
    { q: 'A retailer took 196 more units than it sold to consumers over six weeks, and its own forecast is 36% above recent sell-out. What should you expect from its orders?',
      options: ['Orders rise in line with its forecast', 'Orders fall while it works off the extra channel stock', 'Orders stay flat', 'No conclusion is possible without the statistical forecast'], answer: 1,
      explanation: 'Sell-in − sell-out = change in channel inventory. Stock built up, so orders will drop until it normalises. Forecast sell-out, then derive sell-in from it and the stock target — the point of triangulating the three signals.' },
  ],
};

export const SELF_EXPLAIN = {
  'dp-capability-map': [
    { prompt: 'Explain how you would describe the o9 DP capability landscape in an interview, and how you handle capabilities the Guide only names.',
      answer: 'Walk the process lanes: platform data (o9 Common master data; o9 Shared scenario publishing, data status, process orchestration; DP Foundation data model, realignment, active assortment), the system forecast (Basic ML / Stat Forecasting, ML Advanced Forecasting, Retail Forecasting), special streams (NPI, deal, key-account, promotional events, sell-out) and consensus and execution (Collaborative Demand Planning, Demand Sensing). Be specific on CML, which the Guide documents. For named-only capabilities, explain the planning problem and the concept, and say the configuration would be confirmed in the implementation rather than inventing screens or algorithms.' },
  ],
  'dp-data-foundation': [
    { prompt: 'Explain why history realignment and active assortment change the forecast before any model runs.',
      answer: 'The model only sees the history and the combinations it is given. Without realignment a structural change (customer moved, item code replaced) creates a fake drop on the old combination and a fake new product on the new one; realignment builds one continuous series at the new grain — in the tool, E-KIT’s two DC series become one and its naïve forecast becomes the combined level. The active assortment decides which combinations are forecast at all: inactive ones would get phantom demand from old history, newly active ones need NPI handling.' },
    { prompt: 'Explain what a forecast iteration’s trace tells you about process orchestration.',
      answer: 'The trace records every step in order — aggregate, cleanse, segment, rule, backtest, best fit, forecast, disaggregate, lag accuracy, FVA, consensus, roll-up. Each consumes the output of the one before, so the order is a dependency chain, not a preference. The same configuration reproduces the same trace, which makes the iteration auditable and the scenario re-runnable before it is published.' },
  ],
  'dp-npi-promo': [
    { prompt: 'Explain the like-item method for a new product and why the choice of analog matters.',
      answer: 'Normalise the analog’s launch curve to mean 1 (the shape), set the level from the launch plan before launch, and re-anchor it to actuals as months arrive (scale = Σ actual ÷ Σ profile), keeping the shape for the rest of the ramp. Hand over to the statistical forecast once there is enough history. The analog supplies the shape, so the wrong one teaches the wrong pattern: in the tool, the same kit’s launch in the other DC beats the engine’s naïve forecast by a wide margin, while a flat accessory does worse than naïve.' },
    { prompt: 'Explain how a promotion is forecast as baseline plus lift, and what can go wrong.',
      answer: 'Keep promo months in the history but explain them with a driver, so the baseline is clean and the lift is estimated (a causal coefficient or past events of the same type and depth). Apply the lift to the planned future calendar — the driver values must be known ahead. Then net out pre-buy, the post-promo dip and cannibalisation. Errors: deleting promo spikes as outliers (lift lost), or leaving them in a baseline that does not know why they happened (phantom spikes).' },
  ],
  'dp-collab-exceptions': [
    { prompt: 'Explain how you would build an exception inbox for a demand planning team.',
      answer: 'Use a few rules that catch different failures — persistent bias (tracking signal), an accuracy drop versus recent history, a reasonability breach of next year versus last, negative FVA of overrides or inputs, a large consensus-vs-stat gap. Convert each into units at stake and rank by it. Attach a recommended action from the series’ segment (launch curve for a ramping new product, trend models for a trend, lower weight for an optimistic input). Tune thresholds so the inbox can be cleared each cycle, and track what was resolved.' },
  ],
};
