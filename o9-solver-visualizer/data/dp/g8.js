// Group 8 — Demand–Supply Integration: quizzes and self-explain prompts.
// Same shapes as data/quiz-bank.js and data/self-explain.js.
export const QUIZ = {
  'dp-dsi': [
    { q: 'Annual demand and annual capacity are both 10,000 units, yet the company expects stock-outs in summer. Why?',
      options: ['The forecast is biased upward', 'Demand is seasonal while capacity is flat, so peak months exceed capacity even though the totals match', 'Capacity is always overstated', 'Annual totals can never be equal'], answer: 1,
      explanation: 'Balance is a month-by-month question. A seasonal demand curve against flat capacity leaves a gap in the peak and slack in quiet months — the canvas default shows exactly this with the engine\'s BIKES forecast. Levers such as building ahead or shaping demand move volume between months.' },
    { q: 'Which of these closes NONE of the demand–supply gap, but decides who absorbs it?',
      options: ['Building inventory in slack months', 'Adding an extra shift', 'Allocating scarce supply to key accounts first', 'Running a promotion in a quiet month'], answer: 2,
      explanation: 'Allocation redistributes the shortage — key accounts can reach 100% service while other customers drop — but the total short quantity is unchanged. The other three add supply or move demand, which actually closes the gap.' },
    { q: 'How does demand–supply integration typically differ from S&OP as many companies run it?',
      options: ['DSI ignores finance', 'S&OP is often tactical and supply-led over a short horizon; DSI is demand-driven, longer-horizon and fully cross-functional', 'DSI only covers new products', 'S&OP uses demand levers and DSI does not'], answer: 1,
      explanation: 'The objectives overlap; the course\'s point is execution. S&OP often shrinks to a supply-chain exercise over the current quarter, without marketing, finance or procurement. DSI insists on demand-side levers, a longer horizon and participation of every function and senior leadership.' },
  ],
  'dp-market-intel': [
    { q: 'Which is market intelligence rather than business intelligence?',
      options: ['Last year\'s shipment history', 'A competitor announcing it will exit a region', 'The internal promotion calendar', 'Invoice data from the ERP'], answer: 1,
      explanation: 'Market intelligence is external: competitors, consumers, channel sell-through, regulation. Shipment history, promotion calendars and invoices are internal data — business intelligence.' },
    { q: 'KIDS-BIKE is forecast by a causal model with promotions as a driver. Marketing adds its promotion lift on top. What happens to accuracy on the canvas?',
      options: ['It improves, because promotions drive kids\' bikes', 'It gets worse, because the promotion effect is counted twice', 'Nothing changes', 'Only bias changes, not WMAPE'], answer: 1,
      explanation: 'The model already raises the forecast in promotion months. Adding the lift again double-counts it and WMAPE rises. Always ask whether the statistical model already contains the information a signal brings.' },
    { q: 'How should you decide whether to keep applying a market-intelligence input?',
      options: ['Keep it if the source is senior', 'Measure its forecast value added: compare accuracy with and without it on the same actuals, by segment', 'Keep it if it raises the forecast', 'Apply it only in the frozen zone'], answer: 1,
      explanation: 'FVA compares the forecast after the input with the forecast before it, same metric and lag. If accuracy improves, keep it (possibly only for the segments where it helps); if not, stop applying it.' },
  ],
  'dp-rolling-forecast': [
    { q: 'With a 12-month rolling forecast, what happens when a month closes?',
      options: ['The forecast is frozen until year end', 'One month drops off the front and a new month is added at the end, so it still covers 12 months', 'The horizon shrinks by a month', 'The forecast is replaced by the budget'], answer: 1,
      explanation: 'A rolling forecast keeps a fixed horizon — the next twelve months (NTM). A static annual forecast covers the fiscal year only, so its remaining view shrinks to one month by December.' },
    { q: 'On the canvas, the rolling forecast beats the annual budget on KIDS-BIKE but not on E-BIKE. What is the right conclusion?',
      options: ['Rolling forecasts are inaccurate', 'The guaranteed gain is the constant horizon; the accuracy gain depends on how far demand departs from what was known when the budget was made — measure it', 'E-BIKE should use a budget only', 'The engine is wrong'], answer: 1,
      explanation: 'Re-forecasting uses the newest information, which pays when demand drifts from the plan. On a smooth series a monthly refit can partly chase noise. The structural benefit — always seeing 12 months ahead, across the year end — holds regardless.' },
    { q: 'Which is a real challenge when moving to rolling forecasts?',
      options: ['They cannot use statistical models', 'Without automation, monthly re-forecasting is slow and expensive, and the annual-budget habit is hard to drop', 'They require a frozen zone of 12 months', 'They make version management unnecessary'], answer: 1,
      explanation: 'The course stresses culture (many companies stay with the annual budget) and effort (manual re-forecasting is costly). Rolling forecasts also need more version management and time fences, not less.' },
  ],
  'dp-time-fence': [
    { q: 'Policy: frozen = 2 months, slushy until month 5, tolerance ±10%. A planner asks for +30% in month 4 on a previous plan of 200. What does the plan become?',
      options: ['200 (rejected)', '220 (capped at +10%)', '260 (accepted)', '230'], answer: 1,
      explanation: 'Month 4 is in the slushy zone (between the demand and planning fences). The change is clamped to the previous value ± tolerance: 200 × 1.1 = 220.' },
    { q: 'What is the demand time fence?',
      options: ['The end of the forecast horizon', 'The boundary inside which the plan is frozen and forecast changes are rejected (or need senior approval)', 'The date the budget is approved', 'The lag at which accuracy is measured'], answer: 1,
      explanation: 'Inside the demand time fence, materials and capacity are committed; changing the plan there is expensive or impossible. Between the demand and planning fences changes are limited; beyond the planning fence they flow in.' },
    { q: 'Design capacity is 1,000 units, effective capacity 850, actual output 765. What are utilisation and efficiency?',
      options: ['76.5% and 90%', '90% and 76.5%', '85% and 76.5%', '76.5% and 85%'], answer: 0,
      explanation: 'Utilisation = actual ÷ design = 765 / 1,000 = 76.5%. Efficiency = actual ÷ effective = 765 / 850 = 90%. Capacity forecasts should be built on effective capacity.' },
  ],
  'dp-to-supply': [
    { q: 'Bike A\'s forecast for the month is 175 units and a booked order of 80 units exists in the same month. With forecast consumption, how much forecast demand is sent to the solver?',
      options: ['175', '255', '95', '80'], answer: 2,
      explanation: 'Orders consume the forecast: net forecast = max(0, 175 − 80) = 95. Sending both the order and the full forecast would double-count 80 units of demand.' },
    { q: 'A rush order due on day 3 is short in every forecast scenario, with problem type LeadTimePlanBeforeCurrent. What does that tell the demand planner?',
      options: ['The forecast was too low', 'The demand is due inside its lead time; no forecast change can fix it — it is a date, stock-policy or time-fence issue', 'Capacity must be doubled', 'The order should be deleted'], answer: 1,
      explanation: 'The solver cannot start production early enough to meet the date. The levers are negotiating the date, holding stock for rush orders, or governing what may enter inside the lead time — not changing the forecast.' },
    { q: 'Why do forecast records usually get a lower priority than booked orders in the supply plan?',
      options: ['Forecasts are always wrong', 'Firm customer commitments should get scarce supply first; forecast is the expected but not yet committed demand', 'The solver cannot plan forecasts otherwise', 'To make the forecast look more accurate'], answer: 1,
      explanation: 'Priority by demand type decides who gets scarce material and capacity. Orders are commitments; forecast is expected demand. Strategic forecasts (key accounts, launches) may be ranked above base forecast.' },
  ],
};

export const SELF_EXPLAIN = {
  'dp-dsi': [
    { prompt: 'Switch the cost profile on the DSI canvas from "storable" to "costly to hold" and press Cheapest mix. Explain why the recommended levers change.',
      answer: 'Building ahead costs holding cost per unit per month carried. When holding is cheap it is the cheapest way to use spare capacity in quiet months; when holding is expensive, carrying stock for months costs more than overtime or a moderate demand-shaping discount, so the mix shifts toward those. "It depends" means: the right lever is the cheapest one under your cost structure and service targets.' },
    { prompt: 'Why should the demand review send an unconstrained forecast to the reconciliation step?',
      answer: 'So that lost or deferred demand is visible and costed. If the demand side pre-constrains to what it thinks supply can do, the business never sees the sales it is giving up and cannot weigh adding capacity or shaping demand against them.' },
  ],
  'dp-market-intel': [
    { prompt: 'Explain why the simulated social-media signal helps on some series and hurts on others.',
      answer: 'It carries only a small share of the true deviation from the forecast and a lot of noise. Where the statistical forecast already has low error, the noise outweighs the information and FVA is negative; where the statistical forecast was poor, the bit of information it carries can outweigh the noise. Measured FVA per series tells you where to use it.' },
  ],
  'dp-rolling-forecast': [
    { prompt: 'In December, how far ahead can the annual budget forecast and the 12-month rolling forecast see? Why does that matter to supply?',
      answer: 'The budget sees only December; the rolling forecast sees through November of next year. Supply decisions with long lead times — capacity, long-lead materials, contracts — need demand beyond the fiscal year end, which only the rolling forecast provides.' },
  ],
  'dp-time-fence': [
    { prompt: 'Apply a +30% change to the rest of the horizon on the time-fence canvas. Describe what happens in each zone and why that is useful.',
      answer: 'In the frozen months nothing changes; in the slushy months the plan moves only by the tolerance; in the liquid months it moves the full 30%. The supply plan absorbs a big revision gradually: far months adjust fully where the chain can react, near months stay stable where materials and capacity are committed.' },
  ],
  'dp-to-supply': [
    { prompt: 'Move the month slider from Jan Y4 to the peak month on the bridge canvas. How do the root causes of the forecast records change, and what does each suggest?',
      answer: 'In quiet months the forecast records are on time; only the rush order D4 is short (inside its lead time). As volume rises, Bike A first runs short of wheels (MaterialShort: expedite, re-allocate) and then fills the assembly line (CapacityShort: overtime, build ahead, or shape demand into a quieter month). The root cause tells the DSI review which lever would actually help.' },
    { prompt: 'Why does the bridge let booked orders consume the forecast instead of adding them?',
      answer: 'The forecast is an estimate of total demand for the month, including the orders already booked. Adding orders on top would count them twice and inflate supply. Consumption sends only the part of the forecast not yet covered by orders.' },
  ],
};
