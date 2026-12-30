// dp-curriculum.js — the Demand Planning side of the tool: module registry,
// sidebar sections and the shared domain helpers used by the Supply | Demand
// switch. Every DP route is prefixed `dp-` so all Supply URLs stay unchanged.
//
// Each module records what it will teach (topics), the interactive planned for
// its live canvas (viz), and where the content comes from (src):
//   M1 Demand Planning – An Overview · M2 Demand Forecasting · M3 Forecast
//   Models · M4 Integrated Demand & Supply Planning (o9 Knowledge Masters LMS)
//   Guide = o9 DP Product Guide R2025.04
// depth: 'theory' (course material), 'deep' (Guide describes it in detail),
// 'map' (the Guide only names the capability — taught at map level).
// status: 'planned' until a module's build phase ships.

export const DP_GROUP_ORDER = [
  'DP Foundations', 'Framing the Forecast', 'Statistical Models', 'Accuracy & Best Fit',
  'Hierarchy & Consensus', 'ML Forecasting', 'o9 DP Platform', 'Demand–Supply Integration',
];

const P4 = 'Phase 4', P5 = 'Phase 5';

export const DP_MODULES = [
  // ── DP Foundations ──────────────────────────────────────────────────────────
  { id:'dp-what-is-dp', label:'What Is Demand Planning', icon:'🧭', group:'DP Foundations', level:'Beginner', prereq:'Nothing — start here.', src:['M1'], depth:'theory', phase:P4,
    desc:'Start here — what demand planning is, why every downstream plan depends on it, and the planner’s job',
    topics:['Demand planning defined: forecast → plan → act', 'Why a wrong forecast ripples through inventory, capacity and service', 'Use cases across industries', 'Demand planning implementation in practice'],
    viz:'One week of orders ripples from the forecast into stock, production and missed sales as you bias the forecast up or down' },
  { id:'dp-demand-types', label:'Independent vs Dependent', icon:'🔗', group:'DP Foundations', level:'Beginner', prereq:'What Is Demand Planning', src:['M1'], depth:'theory', phase:P4,
    desc:'Independent demand is forecast; dependent demand is calculated from it — the line between DP and the solver',
    topics:['Independent demand: customer-driven, must be forecast', 'Dependent demand: derived through the BOM', 'Why only independent demand gets a statistical forecast', 'Where the Supply solver takes over'],
    viz:'A finished-good forecast explodes through a small BOM; toggle which nodes are forecast vs calculated' },
  { id:'dp-process', label:'The Demand Planning Process', icon:'🔄', group:'DP Foundations', level:'Beginner', prereq:'What Is Demand Planning', src:['M1'], depth:'theory', phase:P4,
    desc:'The six-step planning cycle from data to an agreed, published forecast',
    topics:['The six process steps and their hand-offs', 'Who owns each step', 'Cycle cadence and what is re-run each cycle', 'Best practices and benefits of demand-driven forecasting'],
    viz:'An animated cycle wheel — click a step to see its inputs, outputs and owner' },
  { id:'dp-planning-vs-forecasting', label:'Planning · Forecasting · Demand Mgmt', icon:'⚖️', group:'DP Foundations', level:'Core', prereq:'The Demand Planning Process', src:['M1'], depth:'theory', phase:P4,
    desc:'Three terms people mix up: forecasting predicts, planning commits, demand management influences',
    topics:['Demand planning vs demand forecasting', 'Demand management: trends, best practices, challenges, advantages', 'Marketing and trade initiatives as demand inputs', 'A trade-marketing example'],
    viz:'A layered diagram: statistical forecast → planner adjustments → marketing initiatives → final demand plan' },
  { id:'dp-sensing-shaping', label:'Demand Sensing & Shaping', icon:'📡', group:'DP Foundations', level:'Core', prereq:'Planning · Forecasting · Demand Mgmt', src:['M1','Guide'], depth:'theory', phase:P4,
    desc:'Sensing reads short-term signals to correct the near-term forecast; shaping changes demand itself',
    topics:['Demand sensing: steps to start, role of AI, advantages and limits', 'Demand shaping and its five-component framework', 'Short-term signals vs long-term trend', 'o9 Demand Sensing capability (map level)'],
    viz:'A near-term forecast snaps toward live order signals while the long-range line stays put' },
  { id:'dp-aggregate-mbe', label:'Aggregate Planning & Exceptions', icon:'🎯', group:'DP Foundations', level:'Core', prereq:'The Demand Planning Process', src:['M1'], depth:'theory', phase:P4,
    desc:'Plan at an aggregate level, then manage by exception — the planner’s attention is the scarce resource',
    topics:['Aggregate planning strategies (chase, level, mixed)', 'Management by exception: the four steps', 'Opportunity assessment and types of market opportunity', 'Ways to achieve top-line growth'],
    viz:'Hundreds of series in a grid; set an exception threshold and watch which few the planner must review' },

  // ── Framing the Forecast ────────────────────────────────────────────────────
  { id:'dp-horizon-cycle', label:'Horizon, Cycle & Versions', icon:'📆', group:'Framing the Forecast', level:'Core', prereq:'The Demand Planning Process', src:['M2'], depth:'theory', phase:P4,
    desc:'How far ahead to forecast, how often to refresh, and why several forecast versions coexist',
    topics:['Forecast horizon driven by lead time and service level', 'Forward-looking forecasts', 'Day-0 / Day-1 / Day-2 forecasting cycles', 'Multiple versions of the forecast'],
    viz:'A rolling timeline: each cycle publishes a new version; compare how the same future week changed' },
  { id:'dp-granularity', label:'Granularity & Hierarchies', icon:'🧱', group:'Framing the Forecast', level:'Core', prereq:'Horizon, Cycle & Versions', src:['M2','Guide'], depth:'theory', phase:P4,
    desc:'The grain of a forecast — item × location × channel × time — and the hierarchies above it',
    topics:['Defining forecast grains', 'Granularity then vs now', 'Item, location, channel, account, region and time hierarchies', 'Planning level vs reporting level'],
    viz:'A cube you can slice: pick a grain and see how noisy each series becomes as you go lower' },
  { id:'dp-demand-function', label:'The Demand Function', icon:'🧮', group:'Framing the Forecast', level:'Core', prereq:'Granularity & Hierarchies', src:['M2'], depth:'theory', phase:P4,
    desc:'Demand as a function of its determinants — price, promotion, season, income and more',
    topics:['Steps to frame the demand function', 'Setting objectives', 'Demand determinants and other determinants', 'How many determinants is enough'],
    viz:'Sliders for each determinant feed a demand curve; see which ones actually move it' },
  { id:'dp-data-exploration', label:'Data Collection & Exploration', icon:'🔍', group:'Framing the Forecast', level:'Core', prereq:'The Demand Function', src:['M2','Guide'], depth:'theory', phase:P4,
    desc:'Collect, record and explore history before any model touches it',
    topics:['Collecting and recording data; data synchronisation', 'Exploration techniques and plots', 'Frequency and distribution views', 'o9 data overview and exploratory analysis (map level)'],
    viz:'One history shown as line, histogram and seasonal-subseries plots side by side' },
  { id:'dp-outliers', label:'Outliers: Detect & Correct', icon:'📍', group:'Framing the Forecast', level:'Core', prereq:'Data Collection & Exploration', src:['M2','Guide'], depth:'theory', phase:P4,
    desc:'Find the spikes that are not real demand and correct them before they poison the forecast',
    topics:['What an outlier is and its effect on the mean', 'Detection techniques (z-score, IQR, rolling bands)', 'Filtering and correction techniques', 'o9 Outlier Correction capability (map level)'],
    viz:'Drag a spike into the history; watch detection flag it and the corrected series and forecast update' },
  { id:'dp-correlation-regression', label:'Correlation & Regression', icon:'📈', group:'Framing the Forecast', level:'Core', prereq:'The Demand Function', src:['M2'], depth:'theory', phase:P4,
    desc:'Measure how variables move together, then quantify it with a regression',
    topics:['Relationships between variables', 'Correlation coefficient, positive vs negative', 'Multiple linear regression', 'Reading a regression output'],
    viz:'A scatter with a live regression line and r value as you add or move points' },
  { id:'dp-segmentation', label:'Segmentation', icon:'🗂️', group:'Framing the Forecast', level:'Core', prereq:'Data Collection & Exploration', src:['Guide'], depth:'theory', phase:P4,
    desc:'Group series by volume, variability, trend and seasonality so each gets the right treatment',
    topics:['Why one method does not fit every series', 'Volume and variability segments', 'Trend and seasonality flags; demand classes', 'Assigning forecasting rules by segment'],
    viz:'Every series as a dot on a volume × variability map; segment boundaries you can drag' },
  { id:'dp-judgment', label:'Overrides & Stakeholders', icon:'🗣️', group:'Framing the Forecast', level:'Core', prereq:'The Demand Planning Process', src:['M2'], depth:'theory', phase:P4,
    desc:'When human judgment helps the forecast and when it hurts — and who has a say',
    topics:['Judgmental overriding and the correct approach', 'Internal and external stakeholders', 'Budgeting and budget updates', 'Day-to-day forecasting challenges'],
    viz:'Apply overrides to a stat forecast and see accuracy improve or degrade against actuals' },

  // ── Statistical Models ──────────────────────────────────────────────────────
  { id:'dp-model-types', label:'Quantitative vs Qualitative', icon:'🧪', group:'Statistical Models', level:'Beginner', prereq:'Framing the Forecast', src:['M3'], depth:'theory', phase:P4,
    desc:'The two families of forecast models and when each is the right tool',
    topics:['Quantitative models: time series and causal', 'Qualitative models: expert and market judgment', 'Pre-processing demand data', 'Choosing a family by data availability'],
    viz:'A decision tree: answer a few questions about your data and land on a model family' },
  { id:'dp-naive', label:'Naïve & Moving Average', icon:'➡️', group:'Statistical Models', level:'Beginner', prereq:'Quantitative vs Qualitative', src:['M3'], depth:'theory', phase:P4,
    desc:'The simplest baselines — and why every model must beat them',
    topics:['Naïve forecast and its mathematical form', 'Limitations of the naïve method', 'Moving window at time t, t+1, t+2', 'Baselines as the bar to beat'],
    viz:'Step through time: the window slides and the forecast updates point by point' },
  { id:'dp-ses', label:'Single Exponential Smoothing', icon:'〰️', group:'Statistical Models', level:'Core', prereq:'Naïve & Moving Average', src:['M3'], depth:'theory', phase:P4,
    desc:'A level that learns from each error, weighted by α',
    topics:['Exponentially decaying weights', 'The smoothing constant α', 'Stable vs responsive forecasts', 'When single smoothing is enough'],
    viz:'Drag α and watch the weight bars and the fitted line react' },
  { id:'dp-holt', label:'Double Exponential (Trend)', icon:'↗️', group:'Statistical Models', level:'Core', prereq:'Single Exponential Smoothing', src:['M3'], depth:'theory', phase:P4,
    desc:'Add a trend term so the forecast can climb or fall',
    topics:['Level and trend components', 'Smoothing constants α and β', 'Single vs double smoothing on trending data', 'What α = 0.8 means'],
    viz:'Level and trend drawn as separate lines that sum to the forecast' },
  { id:'dp-holt-winters', label:'Triple Exponential (Seasonality)', icon:'🌊', group:'Statistical Models', level:'Core', prereq:'Double Exponential (Trend)', src:['M3'], depth:'theory', phase:P4,
    desc:'Add seasonality for series that repeat each year',
    topics:['Level, trend and seasonal indices', 'Smoothing constants α, β, γ', 'Additive vs multiplicative seasonality', 'Season length and start-up'],
    viz:'The three components stacked; tune α/β/γ and compare the fit' },
  { id:'dp-arima', label:'ARIMA & Stationarity', icon:'🔁', group:'Statistical Models', level:'Advanced', prereq:'Triple Exponential (Seasonality)', src:['M3'], depth:'theory', phase:P4,
    desc:'Make a series stationary, then model it from its own past',
    topics:['Stationarity and stationarising data', 'ARIMA(p, d, q) explained', 'What the “I” (integrated) means', 'Reading ACF-style patterns'],
    viz:'Difference a series once or twice and watch it become stationary' },
  { id:'dp-causal', label:'Causal Models & Leading Indicators', icon:'🧷', group:'Statistical Models', level:'Advanced', prereq:'Correlation & Regression', src:['M3'], depth:'theory', phase:P4,
    desc:'Forecast from drivers outside the series itself',
    topics:['What causal analysis is', 'Correlation analysis', 'Finding leading indicators', 'Quantifying the effect'],
    viz:'Shift a leading indicator in time until its correlation with demand peaks' },
  { id:'dp-qualitative', label:'Delphi & Sales-Force Composite', icon:'👥', group:'Statistical Models', level:'Core', prereq:'Quantitative vs Qualitative', src:['M3'], depth:'theory', phase:P4,
    desc:'Structured expert judgment when history is missing or misleading',
    topics:['Objective of qualitative forecasting', 'The Delphi mechanism and its rounds', 'Sales-force composite and consolidated responses', 'Benefits and drawbacks'],
    viz:'Delphi rounds: expert estimates converge round by round' },

  // ── Accuracy & Best Fit ─────────────────────────────────────────────────────
  { id:'dp-accuracy', label:'MAD · MAPE · WMAPE · Bias', icon:'🎯', group:'Accuracy & Best Fit', level:'Core', prereq:'Statistical Models', src:['M3'], depth:'theory', phase:P4,
    desc:'How forecast error is measured — and how each metric can mislead',
    topics:['MAD (mean absolute deviation)', 'MAPE and its small-volume problem', 'WMAPE as the volume-weighted fix', 'Bias: consistent over- or under-forecasting'],
    viz:'Edit actuals and forecasts in a table; all four metrics recompute with the working shown' },
  { id:'dp-backtesting', label:'Backtesting & Holdout', icon:'⏪', group:'Accuracy & Best Fit', level:'Core', prereq:'MAD · MAPE · WMAPE · Bias', src:['M3','Guide'], depth:'theory', phase:P4,
    desc:'Judge a model on data it has not seen — a true test set',
    topics:['Training vs testing periods', 'A true testing set', 'Rolling-origin backtests', 'o9 Backtesting capability (map level)'],
    viz:'Slide the cut-off date; the model refits on the past and is scored on the hidden future' },
  { id:'dp-best-fit', label:'Best-Fit Model Selection', icon:'🏆', group:'Accuracy & Best Fit', level:'Core', prereq:'Backtesting & Holdout', src:['Guide','M3'], depth:'theory', phase:P4,
    desc:'Run several models per series, score them, and pick (or blend) the winner',
    topics:['Best fit vs ensemble', 'Stat rule evaluation and violations', 'Forecast reasonability checks', 'Best-fit frequency'],
    viz:'A model tournament per series: backtest scores, winner highlighted, ensemble option' },
  { id:'dp-lag-accuracy', label:'Lag & Forecast Versions', icon:'🕰️', group:'Accuracy & Best Fit', level:'Advanced', prereq:'Backtesting & Holdout', src:['Guide'], depth:'theory', phase:P4,
    desc:'Accuracy depends on how far ahead the forecast was made — measure it at the lag that matters',
    topics:['What forecast lag means', 'Lag-based accuracy (common lag modeling)', 'Planning-cycle dimension in the lag model', 'Picking the lag that matches lead time'],
    viz:'A waterfall of forecast versions for one week; accuracy plotted by lag' },
  { id:'dp-fva', label:'Forecast Value Added', icon:'➕', group:'Accuracy & Best Fit', level:'Advanced', prereq:'Lag & Forecast Versions', src:['M4','Guide'], depth:'theory', phase:P4,
    desc:'Does each touch on the forecast make it better or worse?',
    topics:['FVA: comparing each step to the one before', 'Naïve → stat → planner → consensus', 'Measuring market intelligence with FVA', 'Post-game analysis'],
    viz:'A step chart of error at each process step — green steps add value, red steps destroy it' },

  // ── Hierarchy & Consensus ───────────────────────────────────────────────────
  { id:'dp-top-down-bottom-up', label:'Top-Down · Bottom-Up · Hybrid', icon:'🔺', group:'Hierarchy & Consensus', level:'Core', prereq:'Granularity & Hierarchies', src:['M2'], depth:'theory', phase:P5,
    desc:'Forecast at the top and split, forecast at the bottom and sum, or both with a check',
    topics:['Top-down: market size, share, strengths and weaknesses', 'Bottom-up: pros and cons', 'The hybrid approach', 'Check-and-balance between levels'],
    viz:'A hierarchy tree forecast three ways; compare accuracy at each level' },
  { id:'dp-disaggregation', label:'Mix % & Disaggregation', icon:'🪓', group:'Hierarchy & Consensus', level:'Core', prereq:'Top-Down · Bottom-Up · Hybrid', src:['M3','Guide'], depth:'theory', phase:P5,
    desc:'Split a higher-level forecast into SKUs and locations using mix percentages',
    topics:['SKU mix data and mix percentages', 'Forecasting at a higher level, then splitting', 'Disaggregation and reconciliation', 'Flexible windows for disaggregation profiles'],
    viz:'Change the history window and watch the mix % — and every child forecast — shift' },
  { id:'dp-consensus', label:'Weighted Consensus', icon:'🤝', group:'Hierarchy & Consensus', level:'Core', prereq:'Mix % & Disaggregation', src:['M3','Guide'], depth:'theory', phase:P5,
    desc:'Blend stat, sales and marketing views into one number everyone commits to',
    topics:['What a consensus forecast is', 'Challenges with consensus', 'Weighted consensus by track record', 'o9 consensus forecast creation (map level)'],
    viz:'Weight sliders for each input stream; consensus line and its accuracy update' },

  // ── ML Forecasting ──────────────────────────────────────────────────────────
  { id:'dp-ml-basics', label:'ML for Forecasting', icon:'🤖', group:'ML Forecasting', level:'Core', prereq:'Accuracy & Best Fit', src:['M3'], depth:'theory', phase:P5,
    desc:'How machine learning differs from classical models — and how it overfits',
    topics:['Supervised vs unsupervised workflows', 'Classical models vs ML', 'Training, testing and overfitting', 'Probabilistic modelling and the Bayesian approach'],
    viz:'Grow model complexity and watch training error fall while test error turns back up' },
  { id:'dp-deep-learning', label:'Neural Nets & RNNs', icon:'🧠', group:'ML Forecasting', level:'Advanced', prereq:'ML for Forecasting', src:['M3'], depth:'theory', phase:P5,
    desc:'Perceptrons, backpropagation and recurrent networks for time series',
    topics:['ML vs deep learning', 'Perceptron, activation functions, multilayer perceptrons', 'Feed-forward, backpropagation and the learning rate', 'RNNs: intuition, forward and backward passes'],
    viz:'A tiny network learning a seasonal series, weights updating each epoch' },
  { id:'dp-cml-drivers', label:'Drivers & Feature Engineering', icon:'🧩', group:'ML Forecasting', level:'Advanced', prereq:'ML for Forecasting', src:['Guide'], depth:'deep', phase:P5,
    desc:'What the o9 ML engine learns from: lags, rolling windows, calendar and business drivers',
    topics:['ML drivers: holiday, promotion, price, marketing spend', 'Driver control tables and driver availability by market', 'Lag, rolling-window and date features', 'One-hot triangular encoding for categorical drivers'],
    viz:'Turn drivers on and off; the feature table and the forecast rebuild' },
  { id:'dp-cml-objective', label:'Objective Functions (Tweedie)', icon:'📐', group:'ML Forecasting', level:'Advanced', prereq:'Drivers & Feature Engineering', src:['Guide'], depth:'deep', phase:P5,
    desc:'Why demand with many zeros is trained with a Tweedie objective by default',
    topics:['Skewed demand with many zero periods', 'Tweedie (default) vs regression, Poisson, L1/L2, quantile, gamma', 'Matching the objective to the demand distribution', 'Effect on intermittent series'],
    viz:'Normal vs Tweedie distributions over the same demand histogram' },
  { id:'dp-cml-strategy', label:'Direct · Recursive · Hybrid', icon:'🛤️', group:'ML Forecasting', level:'Advanced', prereq:'Drivers & Feature Engineering', src:['Guide'], depth:'deep', phase:P5,
    desc:'One model per future step, one model fed its own output, or a hybrid across horizons',
    topics:['Direct strategy: accurate near term, needs 3+ years', 'Recursive strategy: long range, error propagation', 'Hybrid direct–recursive horizons', 'Rolling statistics vs recent lags for stability'],
    viz:'Run both strategies on one series; watch recursive errors compound with horizon' },
  { id:'dp-cml-slicing', label:'Slicing & Slice Recommender', icon:'🍰', group:'ML Forecasting', level:'Advanced', prereq:'Direct · Recursive · Hybrid', src:['Guide'], depth:'deep', phase:P5,
    desc:'Train separate models for slices of data that behave differently',
    topics:['Why one model is not optimal for all data', 'Defining slices (e.g. store, region)', 'The slice recommender', 'Trade-offs: data per slice vs fit'],
    viz:'Split the data into slices and compare one global model with per-slice models' },
  { id:'dp-multi-level', label:'Multi-Level, Multi-Horizon', icon:'🪜', group:'ML Forecasting', level:'Advanced', prereq:'Direct · Recursive · Hybrid', src:['Guide'], depth:'deep', phase:P5,
    desc:'Forecast each horizon at its own level and stitch them into one line — plus the engine’s limits',
    topics:['Short-, mid- and long-term iterations at different levels', 'Reconciling horizons into a common forecast', 'Why stitching can create jumps', 'Scale limits and memory optimisation'],
    viz:'Three horizon forecasts stitched at the horizon ends — spot the jump at each seam' },
  { id:'dp-explainability', label:'Feature Importance & SHAP', icon:'🔬', group:'ML Forecasting', level:'Advanced', prereq:'Drivers & Feature Engineering', src:['Guide'], depth:'deep', phase:P5,
    desc:'Explain an ML forecast: which drivers matter, and how much each contributed',
    topics:['Feature importance: gain vs split', 'Driver importance', 'SHAP values and their fairness principles', 'Forecast decomposition, stepwise and at planning level'],
    viz:'A SHAP waterfall from baseline to forecast, one bar per driver' },

  // ── o9 DP Platform ──────────────────────────────────────────────────────────
  { id:'dp-capability-map', label:'Capability Map', icon:'🗺️', group:'o9 DP Platform', level:'Core', prereq:'DP Foundations', src:['Guide'], depth:'map', phase:P5,
    desc:'Every o9 DP capability by forecasting process block — what exists and where it fits',
    topics:['o9 Common and o9 Shared blocks', 'Basic stat / ML forecasting and ML advanced forecasting', 'NPI, deal, key-account, promo and sell-out forecasting', 'Consensus, exceptions, sensing and publishing'],
    viz:'An interactive process map — click a block to see its capabilities' },
  { id:'dp-data-foundation', label:'DP Foundation & Data Model', icon:'🏗️', group:'o9 DP Platform', level:'Core', prereq:'Capability Map', src:['Guide'], depth:'map', phase:P5,
    desc:'The data and orchestration under every forecast',
    topics:['Master data and the DP input data model', 'Data status and process orchestration', 'History realignment (fixed and flexible level), forecast realignment', 'Scenario publishing and active assortment'],
    viz:'Data flowing from source tables through the input model into a forecast iteration' },
  { id:'dp-npi-promo', label:'NPI, Promotions & Events', icon:'🚀', group:'o9 DP Platform', level:'Advanced', prereq:'Capability Map', src:['Guide'], depth:'map', phase:P5,
    desc:'Forecasting what has no history: new products, transitions, promotions and events',
    topics:['New product forecasting and like-item ideas', 'Product transition and discontinuation', 'Promotional and marketing events', 'Deal and key-account forecasting'],
    viz:'A new product borrowing a like item’s curve, plus a promo lift on a baseline' },
  { id:'dp-collab-exceptions', label:'Collaboration & Exceptions', icon:'🚨', group:'o9 DP Platform', level:'Advanced', prereq:'Capability Map', src:['Guide'], depth:'map', phase:P5,
    desc:'Working the forecast with customers and catching the series that need attention',
    topics:['Collaborative demand planning and sell-out planning', 'EDI triangulation', 'Forecast exceptions with recommended actions', 'Over/under and forecast comparison'],
    viz:'An exception inbox ranked by impact, each with a recommended action' },

  // ── Demand–Supply Integration ──────────────────────────────────────────────
  { id:'dp-dsi', label:'Demand–Supply Integration', icon:'🔗', group:'Demand–Supply Integration', level:'Core', prereq:'DP Foundations', src:['M4'], depth:'theory', phase:P5,
    desc:'The ideal match of demand and supply, why reality deviates, and how DSI differs from S&OP',
    topics:['Ideal demand–supply integration and deviations from it', 'Options to balance demand and supply — “it depends”', 'Principles and the sweet spot of DSI', 'DSI vs S&OP'],
    viz:'Demand and supply curves drifting apart; choose a balancing lever and see the gap close' },
  { id:'dp-market-intel', label:'Market Intelligence', icon:'🛰️', group:'Demand–Supply Integration', level:'Core', prereq:'Demand–Supply Integration', src:['M4'], depth:'theory', phase:P5,
    desc:'Consumer-centric supply chains and the outside-in signals that sharpen a forecast',
    topics:['Consumer-centric vs traditional supply chains', 'Customer-generated forecasts', 'Market vs business intelligence; when to apply it', 'Social-media signals'],
    viz:'Add market signals one by one and see their FVA on the forecast' },
  { id:'dp-rolling-forecast', label:'Rolling Forecasts', icon:'🎞️', group:'Demand–Supply Integration', level:'Core', prereq:'Horizon, Cycle & Versions', src:['M4'], depth:'theory', phase:P5,
    desc:'A forecast that always looks the same distance ahead, versus the annual budget',
    topics:['Rolling vs traditional forecasts — an example', 'Market intelligence vs traditional forecast', 'Challenges with rolling forecasts', 'Stages towards a successful DSI'],
    viz:'A window that rolls forward each period while a fixed-year forecast runs out' },
  { id:'dp-time-fence', label:'Time Fences & Capacity', icon:'🚧', group:'Demand–Supply Integration', level:'Advanced', prereq:'Rolling Forecasts', src:['M4'], depth:'theory', phase:P5,
    desc:'Freeze, slush and liquid zones — how much the forecast may change close to execution',
    topics:['Capacity planning in DSI', 'Time-fence policy and the rules that govern it', 'Frozen vs flexible horizons', 'Successful DSI implementation'],
    viz:'Drag a forecast change across the fences; inside the frozen zone it is rejected' },
  { id:'dp-to-supply', label:'From Forecast to Solver', icon:'🌉', group:'Demand–Supply Integration', level:'Advanced', prereq:'Weighted Consensus; Demand–Supply Integration', src:['M4'], depth:'theory', phase:P5,
    desc:'The bridge: a consensus forecast becomes the demand the Supply solver plans',
    topics:['Published forecast → independent demand records', 'Priority and due dates from the forecast', 'Reading the supply response back into DP', 'Closing the loop between both sides of this tool'],
    viz:'Send a consensus forecast to the Supply engine and see the plan, shortages and root causes' },
];

// Sidebar sections beyond the curriculum. All planned until their phase ships.
export const DP_PLAYGROUND = [
  { id:'dp-forecast-lab', label:'Forecast Lab',     icon:'🧪', phase:'Phase 6', desc:'Pick a series and a model, tune α / β / γ, and watch fit and backtest accuracy change live.' },
  { id:'dp-replay',       label:'Forecast Replay',  icon:'🎬', phase:'Phase 6', desc:'Step through the whole pipeline — cleanse, segment, fit, backtest, best fit, disaggregate, consensus — one event at a time.' },
  { id:'dp-ml-lab',       label:'ML Lab',           icon:'🤖', phase:'Phase 6', desc:'Direct vs recursive forecasting side by side, with feature importance and a SHAP waterfall.' },
  { id:'dp-bridge',       label:'Demand → Supply',  icon:'🌉', phase:'Phase 6', desc:'Send a consensus forecast to the Supply solver and read back the plan.' },
];
export const DP_REFERENCE = [
  { id:'dp-master-map', label:'Master Map',  icon:'🗺️', phase:'Phase 7', desc:'The whole Demand Planning curriculum on one page.' },
  { id:'dp-glossary',   label:'Glossary',    icon:'📖', phase:'Phase 7', desc:'92 demand-planning terms, searchable, each linked to the module that teaches it.' },
  { id:'dp-cheatsheet', label:'Cheat Sheet', icon:'📋', phase:'Phase 7', desc:'Formulas and rules of thumb: smoothing equations, accuracy metrics, mix %, FVA.' },
];
export const DP_PRACTICE = [
  { id:'dp-mock-interview',   label:'Mock Interview',        icon:'🎤', phase:'Phase 7', desc:'Timed interview practice with self-rating.' },
  { id:'dp-explain-forecast', label:'Explain This Forecast', icon:'🔎', phase:'Phase 7', desc:'Generated scenarios: name why the forecast missed, graded against the engine.' },
  { id:'dp-interview',        label:'Interview Q&A',         icon:'🎯', phase:'Phase 7', desc:'A bank of demand-planning interview questions with model answers.' },
];
export const DP_REVIEW = [
  { id:'dp-dashboard', label:'Dashboard',     icon:'📊', phase:'Phase 7', desc:'Mastery by group, practice stats and a readiness score for Demand Planning.' },
  { id:'dp-review',    label:'Review Center', icon:'🔁', phase:'Phase 7', desc:'Spaced review of Demand Planning quiz questions.' },
];
export const DP_PAGES = [...DP_PLAYGROUND, ...DP_REFERENCE, ...DP_PRACTICE, ...DP_REVIEW];

export const DP_SOURCES = {
  M1: 'LMS Module 1 · Demand Planning – An Overview',
  M2: 'LMS Module 2 · Demand Forecasting',
  M3: 'LMS Module 3 · Forecast Models',
  M4: 'LMS Module 4 · Integrated Demand & Supply Planning',
  Guide: 'o9 DP Product Guide R2025.04',
};
export const DP_DEPTH = {
  theory: 'Course theory',
  deep: 'o9 engine — described in depth in the Product Guide',
  map: 'Map level — the Product Guide names this capability but does not describe it',
};

// ── Domain helpers ───────────────────────────────────────────────────────────
export const domainOf = id => (typeof id === 'string' && id.startsWith('dp-')) ? 'dp' : 'scs';
export const DOMAIN_HOME = { scs: 'home', dp: 'dp-home' };
