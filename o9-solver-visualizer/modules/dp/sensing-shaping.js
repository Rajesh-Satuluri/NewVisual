// dp/sensing-shaping.js — Demand Sensing & Shaping (DP Foundations).
// Canvas: 26 weeks ahead for a real series. The baseline is the engine's
// monthly statistical forecast spread into weeks. A market event (or plain
// noise) moves real demand; you choose how many weeks of live order signal
// have arrived and how sensitive sensing is. The sensed forecast snaps toward
// the signal in the near term and fades back to the baseline, so the
// long-range forecast stays put. A price discount shapes demand itself in a
// later window. All of it is a small deterministic simulation exported below.
import { createModuleShell, createIQSection } from '../../components/module-shell.js';
import { clear, drawLineChart, drawBars, drawLegend, canvasPoint, DPV, fmt, pct } from '../../components/dp-viz.js';
import { wmape } from '../../sim/dp/accuracy.js';
import { mulberry32, gauss } from '../../sim/dp/util.js';
import { getRun, groupOf, C, cards, table, section, prose, scroll, canvasBlock, explainer, slider, select, button } from './shared.js';

export const WEEKS = 26;
export const SHAPE_WINDOW = [14, 17];     // weeks 15–18 (0-based 14..17)
export const ELASTICITY = -1.5;           // illustrative price elasticity (assumption)
export const NOISE = 0.08;                // weekly noise on real demand
const SERIES = [
  { value: 'CITY-BIKE@DC-NORTH', label: 'CITY-BIKE @ DC-NORTH — seasonal' },
  { value: 'HELMET@DC-NORTH', label: 'HELMET @ DC-NORTH — stable' },
  { value: 'E-BIKE@DC-NORTH', label: 'E-BIKE @ DC-NORTH — trending' },
];
export const SCENARIOS = {
  none:       { label: 'No event — noise only', mult: () => 1 },
  heatwave:   { label: 'Early heatwave: +35% for weeks 2–7', mult: w => (w >= 1 && w <= 6 ? 1.35 : 1) },
  competitor: { label: 'Competitor stock-out: +25% for 10 weeks', mult: w => (w <= 9 ? 1.25 : 1) },
  slump:      { label: 'Rainy spell: −25% for weeks 1–8', mult: w => (w <= 7 ? 0.75 : 1) },
};

/** Spread the monthly forecast into weeks (52 weeks = 12 months). */
export function weeklyBase(monthly, weeks = WEEKS) {
  return Array.from({ length: weeks }, (_, w) => monthly[Math.min(monthly.length - 1, Math.floor((w * 12) / 52))] * 12 / 52);
}

/** Lift factor from a price discount d with a constant elasticity: (1 − d)^ε. */
export const shapeLift = (d, e = ELASTICITY) => (1 - d) ** e;

/** Real demand: baseline × event × shaping lift × (1 + noise). Seeded, so deterministic. */
export function scenarioTruth(base, scenario = 'none', { discount = 0, seed = 5 } = {}) {
  const rng = mulberry32(seed), sc = SCENARIOS[scenario];
  return base.map((b, w) => {
    const shaped = w >= SHAPE_WINDOW[0] && w <= SHAPE_WINDOW[1] ? shapeLift(discount) : 1;
    return Math.max(0, b * sc.mult(w) * shaped * (1 + NOISE * gauss(rng)));
  });
}

/**
 * Demand sensing. After `observed` weeks of live signal, the recent error
 * ratio r = mean over the last up-to-3 observed weeks of (actual / plan − 1).
 * For each later week w the correction is s · r · exp(−(w − observed) / τ):
 * full strength next week, fading with half-life τ·ln 2 weeks, so the
 * long-range forecast is untouched. `plan` already includes planned shaping.
 */
export function sense(plan, truth, { observed = 3, sensitivity = 0.8, tau = 3 } = {}) {
  const k = Math.min(3, observed);
  let r = 0;
  if (k > 0) { for (let w = observed - k; w < observed; w++) r += truth[w] / plan[w] - 1; r /= k; }
  const correction = plan.map((_, w) => (w < observed ? null : sensitivity * r * Math.exp(-(w - observed) / tau)));
  const sensed = plan.map((p, w) => (w < observed ? null : p * (1 + correction[w])));
  return { ratio: r, correction, sensed };
}

/** One full simulation for the canvas and the tests. */
export function simulate(monthly, { scenario = 'heatwave', observed = 3, sensitivity = 0.8, tau = 3, discount = 0 } = {}) {
  const base = weeklyBase(monthly);
  const plan = base.map((b, w) => (w >= SHAPE_WINDOW[0] && w <= SHAPE_WINDOW[1] ? b * shapeLift(discount) : b));
  const truth = scenarioTruth(base, scenario, { discount });
  const s = sense(plan, truth, { observed, sensitivity, tau });
  const near = [observed, Math.min(WEEKS, observed + 4)];
  const far = [13, WEEKS];
  const sl = (a, [i, j]) => a.slice(i, j);
  const supply = base.reduce((x, y) => x + y, 0) / WEEKS;
  return {
    base, plan, truth, ...s, supply,
    nearPlan: wmape(sl(truth, near), sl(plan, near)), nearSensed: wmape(sl(truth, near), sl(s.sensed, near)),
    farPlan: wmape(sl(truth, far), sl(plan, far)), farSensed: wmape(sl(truth, far), sl(s.sensed, far)),
    farMaxShift: Math.max(...sl(s.correction, far).map(Math.abs)),
  };
}

// Numbers quoted in the prose (tested in sim/dp/modules-g1.test.mjs).
export function FACTS(run = getRun()) {
  const m = run.groups.find(g => g.key === 'CITY-BIKE@DC-NORTH').forecast;
  const heat = simulate(m, { scenario: 'heatwave', observed: 3, sensitivity: 0.8 });
  const nervous = simulate(m, { scenario: 'none', observed: 3, sensitivity: 1.5 });
  const calm = simulate(m, { scenario: 'none', observed: 3, sensitivity: 0.5 });
  return {
    heat, nervous, calm,
    lift10: shapeLift(0.1) - 1, lift20: shapeLift(0.2) - 1,
    halfLife3: 3 * Math.LN2,
  };
}

export const IQ = [
  { q: 'What is demand sensing, and how is it different from the statistical forecast?',
    a: `<p><strong>Demand sensing uses very recent, detailed demand signals to correct the short-term forecast. The statistical forecast is built on months of history and captures level, trend and season; sensing keeps that structure and adjusts only the next few periods for what is happening now.</strong></p>
<ul>
<li><strong>Signals:</strong> downstream data such as ship-to data, VMI (vendor-managed inventory) feeds and point-of-sale data, plus external variables such as weather forecasts, economic conditions and oil prices.</li>
<li><strong>Granularity:</strong> the course says demand should be modelled at the most detailed level and for the shortest time period.</li>
<li><strong>Horizon:</strong> near term. A correction should fade with the horizon: a heatwave this week should not move next quarter.</li>
<li><strong>Scale and automation:</strong> thousands of item-location combinations are recomputed often, so the process has to be largely automated.</li>
</ul>
<p><strong>Example (this module's canvas, a heatwave):</strong></p>
<ul>
<li><strong>The signal:</strong> for the last three weeks, real orders ran <strong>12.5%</strong> above plan.</li>
<li><strong>The correction:</strong> next week gets 0.8 × 12.5% = <strong>10%</strong>, fading by about 0.72 each week after that (a half-life of about 2.1 weeks).</li>
<li><strong>Next 4 weeks:</strong> error (WMAPE) falls from <strong>26.2%</strong> to <strong>21.5%</strong>.</li>
<li><strong>Far horizon:</strong> essentially unchanged, 6.1% before and after.</li>
</ul>
<p><strong>Key takeaway:</strong> sensing is a short-term correction on top of the baseline, and it decays with the horizon.</p>`,
    tip: 'Say "short-term correction on top of the baseline, decaying with horizon": that is the mechanism interviewers look for.' },
  { q: 'What are the limits and risks of demand sensing?',
    a: `<p><strong>An over-sensitive model reacts to noise and sends false signals, the results are only as good as the data, and it does not help slow-moving or highly volatile items, where safety stock matters more than forecast accuracy.</strong></p>
<ul>
<li><strong>Over-reaction:</strong> an over-sensitive model treats noise as a signal, and the supply chain then chases changes that were never real.</li>
<li><strong>No human review:</strong> the course warns that relying on sensing without applying human logic leads to wrong decisions.</li>
<li><strong>Sources of false signals (from the course):</strong> weak data sets such as corrupted data; non-linear drivers such as weather changes; and over-confidence in forecast models alone.</li>
<li><strong>Slow movers and volatile items:</strong> sensing does not handle them well; for those, safety stock modelling matters more than forecast accuracy for meeting service.</li>
<li><strong>Execution:</strong> a better near-term forecast only helps if supply can act inside that horizon (general practice).</li>
</ul>
<p><strong>Example (this module's canvas):</strong> with no real event, only noise, and sensitivity raised to 1.5, the model "sees" a surprise of about −8% and acts on it. Next-4-week error gets worse, from <strong>3.6%</strong> to <strong>8.0%</strong>: a false signal.</p>
<p><strong>What is the trade-off?</strong> Higher sensitivity reacts faster to a real change but also amplifies noise. The right setting depends on how noisy the item's recent data is.</p>
<p><strong>Key takeaway:</strong> sensing needs clean data, human review and calm settings, and it is the wrong tool for slow movers.</p>`,
    tip: 'Mention false signals from noise and the slow-mover limitation: it shows judgment, not just enthusiasm.' },
  { q: 'Explain demand shaping, and how it differs from demand sensing.',
    a: `<p><strong>Sensing changes the forecast to match demand; shaping changes demand to match the plan or the supply. Shaping uses price discounts, cost reductions and product substitutions to move how much customers buy, or when, so demand fits the planned supply.</strong></p>
<ul>
<li><strong>Typical questions shaping asks (from the course):</strong> can demand be boosted for a product? Can product A be substituted to decrease demand for product B? Which methods will increase demand?</li>
<li><strong>What it needs:</strong> demand and supply data, and cross-functional coordination between sales, marketing and supply.</li>
</ul>
<p><strong>The course's five components of a demand-shaping framework:</strong></p>
<ol>
<li><strong>Understanding the levers:</strong> quantify past sales and marketing events, find which were profitable, and use what-if analysis on the marketing mix.</li>
<li><strong>Business intelligence:</strong> sales and marketing teams collect and apply data with the statistical engine for pricing and promotion planning.</li>
<li><strong>Continuous business planning:</strong> short- and long-range strategy with tactical planning and post-event review, supported by shared analytics.</li>
<li><strong>Executive alignment:</strong> clear decision standards, and incentives for people who give accurate demand inputs.</li>
<li><strong>Performance measurement:</strong> measure the success or failure of each shaping programme and correct it quickly.</li>
</ol>
<table>
<tr><th></th><th>Sensing</th><th>Shaping</th></tr>
<tr><td>Changes</td><td>The forecast</td><td>Demand itself</td></tr>
<tr><td>Uses</td><td>Recent signals (POS, orders, weather)</td><td>Price, promotion, substitution</td></tr>
<tr><td>Goal</td><td>Know near-term demand better</td><td>Balance demand with supply</td></tr>
</table>
<p><strong>Key takeaway:</strong> sensing reads demand; shaping writes it.</p>`,
    tip: 'One line: sensing reads demand, shaping writes it.' },
  { q: 'How would you decide whether a demand shaping action is worth it?',
    a: `<p><strong>Quantify it before and after: the expected incremental volume, the margin after the discount, how much is only shifted between weeks or items, and whether supply can serve the extra volume.</strong></p>
<ul>
<li><strong>Before:</strong> what-if analysis with the expected lift (from past events or price elasticity), the incremental margin after discount and trade spend, pull-forward and cannibalisation, and a check that supply can deliver the extra units.</li>
<li><strong>After:</strong> measure actual incremental volume against the plan and a baseline, and feed it into the next event's assumptions. The course lists performance measurement as one of the five components of demand shaping.</li>
</ul>
<p><strong>Example (this module's lift model, price elasticity −1.5):</strong> lift factor = (1 − discount)<sup>−1.5</sup>.</p>
<table>
<tr><th>Discount</th><th>Units</th><th>Revenue (price × units)</th></tr>
<tr><td>10%</td><td>+17.1%</td><td>0.9 × 1.171 = +5.4%</td></tr>
<tr><td>20%</td><td>+39.8%</td><td>0.8 × 1.398 = +11.8%</td></tr>
</table>
<p>Units rise much faster than revenue, because the discount applies to every unit, including those that would have sold anyway. Whether margin rises depends on the unit cost, and the calculation ignores pull-forward, which shrinks the real gain further.</p>
<p><strong>Key takeaway:</strong> three tests: incremental, profitable and supportable by supply. Shaping that only shifts demand between weeks or items, at a lower price, destroys value.</p>`,
    tip: 'Incremental, profitable, supportable by supply: the three tests.' },
];

export function mount(container) {
  container.innerHTML = createModuleShell({
    tag: 'Demand Planning · DP Foundations',
    title: 'Demand Sensing & Shaping',
    subtitle: 'Demand sensing reads short-term signals — orders, point of sale, weather — and corrects the next few weeks of the forecast while leaving the long-range view alone. Demand shaping goes further: it changes demand itself, with prices, promotions and substitutions, to fit the plan.',
    tabs: [
      { id: 'live', label: '📡 Sense the signal, shape the demand' },
      { id: 'sense', label: '🔎 Demand sensing', content: sensingTab() },
      { id: 'shape', label: '🎛️ Demand shaping', content: shapingTab() },
      { id: 'iq', label: '🎯 Interview Q&A' },
    ],
  });
  container.querySelector('#tab-iq').innerHTML = createIQSection(IQ);
  return buildCanvas(container);
}

function buildCanvas(container) {
  const tab = container.querySelector('#tab-live');
  const scOpts = Object.entries(SCENARIOS).map(([value, s]) => ({ value, label: s.label }));
  tab.innerHTML = canvasBlock({
    id: 'sns',
    height: 450,
    caption: 'Top: the next 26 weeks. Dashed violet = the plan (the engine\'s monthly statistical forecast spread into weeks, plus any planned price discount); dotted white = what real demand turns out to be; white dots = the live order signal received so far (shaded window); teal = the <b>sensed</b> forecast from today on. The amber window is where a discount shapes demand. Bottom: the sensing correction applied to each future week — full strength next week, fading after.',
    controls: select('sns-series', 'Series', SERIES, SERIES[0].value) + select('sns-scn', 'Market event', scOpts, 'heatwave') + slider('sns-obs', 'Weeks of signal', 0, 8, 1, 3),
    controls2: slider('sns-sens', 'Sensitivity', 0, 150, 10, 80) + slider('sns-tau', 'Fade τ (weeks)', 1, 8, 1, 3) + slider('sns-disc', 'Discount wk 15–18', 0, 25, 5, 0) + button('sns-nervous', 'Over-sensitive on noise') + button('sns-heat', 'Heatwave, 3 weeks in'),
  }) + explainer(`
    <h3>What you're watching</h3>
    <p>The statistical forecast was made from three years of monthly history. It cannot know that a heatwave started last week. Sensing compares the last few weeks of live orders with the plan, takes the average surprise, and applies it to the coming weeks with a weight that fades over time — so the near term snaps toward the signal and the long range does not move.</p>
    <p>Two lessons: pick <b>No event — noise only</b> and push the sensitivity up — the model now chases random noise and the near-term forecast gets <em>worse</em> (a false signal). And the discount does something sensing never does: it <em>changes demand</em>, which is why the plan line moves with it. <b>Interview angle:</b> "sensing reads demand, shaping writes it; sensing corrections must decay with the horizon."</p>`);

  const canvas = tab.querySelector('#sns-canvas');
  const ctx = canvas.getContext('2d');
  const labels = Array.from({ length: WEEKS }, (_, w) => `W${w + 1}`);
  let key = SERIES[0].value, scenario = 'heatwave', observed = 3, sensitivity = 0.8, tau = 3, discount = 0, hover = null, geo = null;
  const $ = s => tab.querySelector(s);

  function draw() {
    const sim = simulate(groupOf(key).forecast, { scenario, observed, sensitivity, tau, discount });
    clear(ctx);
    drawLegend(ctx, 56, 14, [
      { label: 'Plan (stat forecast in weeks)', color: DPV.fitted, dash: [5, 3] }, { label: 'Real demand', color: DPV.actual, dash: [2, 3] },
      { label: 'Live signal', color: DPV.actual, kind: 'dot' }, { label: 'Sensed forecast', color: DPV.forecast }, { label: 'Planned supply', color: C.slate, dash: [8, 4] },
    ], { gap: 14 });
    const windows = [];
    if (observed > 0) windows.push({ from: 0, to: observed - 1, label: 'signal received', color: DPV.actual, alpha: 0.07 });
    windows.push({ from: SHAPE_WINDOW[0], to: SHAPE_WINDOW[1], label: discount > 0 ? `shaping −${Math.round(discount * 100)}%` : 'shaping window', color: DPV.warn, alpha: discount > 0 ? 0.12 : 0.05 });
    geo = drawLineChart(ctx, { x: 56, y: 32, w: 744, h: 250 }, {
      labels,
      series: [
        { values: sim.base.map(() => sim.supply), color: C.slate, dash: [8, 4], width: 1.2 },
        { values: sim.plan, color: DPV.fitted, dash: [5, 3], width: 1.6 },
        { values: sim.truth, color: DPV.actual, dash: [2, 3], width: 1.2 },
        { values: sim.truth.map((v, w) => (w < observed ? v : null)), color: DPV.actual, width: 0, dots: true, dotR: 3.5 },
        { values: sim.sensed, color: DPV.forecast, width: 2.4 },
      ],
      windows, vlines: [{ t: observed, color: DPV.forecast, label: 'today', between: true }],
      yMin: 0, cursor: hover, labelEvery: 2,
    });
    ctx.fillStyle = DPV.muted; ctx.font = '10px system-ui'; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.fillText(`Sensing correction per future week (recent surprise ${sim.ratio >= 0 ? '+' : ''}${pct(sim.ratio)} × sensitivity ${sensitivity.toFixed(1)} × fade)`, 56, 318);
    drawBars(ctx, { x: 56, y: 326, w: 744, h: 100 }, {
      labels, values: sim.correction.map(v => v ?? 0),
      colorOf: v => (v >= 0 ? C.teal : C.red), valueFmt: v => (Math.abs(v) >= 0.005 ? pct(v, 0) : ''), yFmt: v => pct(v, 0),
    });
    $('#sns-obs-val').textContent = observed;
    $('#sns-sens-val').textContent = sensitivity.toFixed(1);
    $('#sns-tau-val').textContent = tau;
    $('#sns-disc-val').textContent = `${Math.round(discount * 100)}%`;
    const t = hover;
    $('#sns-status').textContent = t == null
      ? `${groupOf(key).winner.label} baseline · today = start of week ${observed + 1} · hover a week`
      : `${labels[t]} · plan ${fmt(sim.plan[t], 1)} · real ${fmt(sim.truth[t], 1)}${sim.sensed[t] != null ? ` · sensed ${fmt(sim.sensed[t], 1)} (${sim.correction[t] >= 0 ? '+' : ''}${pct(sim.correction[t])})` : ' · already observed'}`;
    const better = sim.nearSensed < sim.nearPlan;
    const sw = sim.truth.slice(SHAPE_WINDOW[0], SHAPE_WINDOW[1] + 1).reduce((a, b) => a + b, 0);
    const sup = sim.supply * (SHAPE_WINDOW[1] - SHAPE_WINDOW[0] + 1);
    $('#sns-ledger').innerHTML = cards([
      { color: better ? C.green : C.red, title: 'Next 4 weeks — did sensing help?', body: observed === 0 ? 'No signal yet: the sensed forecast equals the plan.' : `WMAPE plan <b>${pct(sim.nearPlan)}</b> → sensed <b>${pct(sim.nearSensed)}</b>. ${better ? 'The signal was real.' : 'Sensing made it worse — it chased noise.'}` },
      { color: C.violet, title: 'Weeks 14–26 — the long range', body: `WMAPE plan <b>${pct(sim.farPlan)}</b>, sensed <b>${pct(sim.farSensed)}</b>; the largest correction there is <b>${pct(sim.farMaxShift, 2)}</b>. Long-range stays put.` },
      { color: C.teal, title: 'How fast the correction fades', body: `τ = ${tau} weeks → half-life <b>${fmt(tau * Math.LN2, 1)}</b> weeks: after that many weeks only half the correction is left.` },
      { color: C.amber, title: 'Shaping in weeks 15–18', body: discount > 0 ? `A ${Math.round(discount * 100)}% discount lifts demand <b>${pct(shapeLift(discount) - 1)}</b> (elasticity ${ELASTICITY}, assumed). Demand ${fmt(sw)} vs planned supply ${fmt(sup)} in the window.` : `Demand ${fmt(sw)} vs planned supply ${fmt(sup)} in the window. Add a discount to move demand toward supply.` },
    ]);
  }

  const sync = () => {
    $('#sns-scn').value = scenario; $('#sns-obs').value = observed; $('#sns-sens').value = Math.round(sensitivity * 100);
  };
  $('#sns-series').addEventListener('change', e => { key = e.target.value; draw(); });
  $('#sns-scn').addEventListener('change', e => { scenario = e.target.value; draw(); });
  $('#sns-obs').addEventListener('input', e => { observed = +e.target.value; draw(); });
  $('#sns-sens').addEventListener('input', e => { sensitivity = +e.target.value / 100; draw(); });
  $('#sns-tau').addEventListener('input', e => { tau = +e.target.value; draw(); });
  $('#sns-disc').addEventListener('input', e => { discount = +e.target.value / 100; draw(); });
  $('#sns-nervous').addEventListener('click', () => { scenario = 'none'; observed = 3; sensitivity = 1.5; sync(); draw(); });
  $('#sns-heat').addEventListener('click', () => { scenario = 'heatwave'; observed = 3; sensitivity = 0.8; sync(); draw(); });
  canvas.addEventListener('mousemove', e => {
    if (!geo) return; const p = canvasPoint(canvas, e);
    const h = p.y < 300 ? geo.tAt(p.x) : p.x > 56 && p.x < 800 ? Math.min(WEEKS - 1, Math.floor((p.x - 56) / (744 / WEEKS))) : null;
    if (h !== hover) { hover = h; draw(); }
  });
  canvas.addEventListener('mouseleave', () => { hover = null; draw(); });
  draw();
  return null;
}

function sensingTab() {
  const f = FACTS();
  return scroll(
    section('What demand sensing is', 'Short-term, granular, signal-driven correction of the forecast.',
      prose('<p>Huge assortments, global supplier networks and fast-moving demand make a monthly, history-only forecast too slow for the next few weeks. Demand sensing uses up-to-date data and newer mathematical techniques to produce a more detailed <b>short-term</b> forecast: it reads what is happening now and corrects the near term, and each new piece of information shortens the time to react.</p>')) +
    section('Short-term signals vs long-term trend', '',
      table(['', 'Statistical forecast', 'Demand sensing'], [
        ['Horizon', 'Months to a year or more', 'Days to a few weeks'],
        ['Data', 'Months of cleansed history, drivers', 'Orders, point-of-sale, ship-to, VMI feeds, weather, events'],
        ['Grain', 'Item × location × month (or week)', 'Item × location × day or week — the most atomic level available'],
        ['Captures', 'Level, trend, seasonality, known drivers', 'Deviations happening right now'],
        ['Used for', 'Capacity, purchasing, S&OP, budgets', 'Deployment, replenishment, short-term production'],
      ])) +
    section('Steps to start demand sensing', 'The capabilities a supply chain needs first.',
      table(['#', 'Capability', 'Why'], [
        ['1', 'Model demand at the most atomic level and shortest time bucket', 'Signals are local and fast; monthly totals hide them.'],
        ['2', 'Separate real demand variability from noise', 'Otherwise every blip becomes a forecast change (see the over-sensitive button).'],
        ['3', 'Capture downstream data — ship-to, VMI, POS, collaborative plans', 'These are the signals; order history alone arrives too late.'],
        ['4', 'Model external variables — weather, economy, commodity prices', 'Many short-term swings have outside causes.'],
        ['5', 'Process large volumes fast — thousands of item-locations per hour', 'Sensing only helps if it runs as often as the signals arrive.'],
        ['6', 'Link planning to execution', 'A sensed forecast is useless if replenishment cannot act on it in time.'],
        ['7', 'Automate', 'The volume of signals rules out manual review of each one.'],
      ])) +
    section('Worked example — the canvas defaults', 'CITY-BIKE @ DC-NORTH, early heatwave, 3 weeks of signal, sensitivity 0.8, τ = 3.',
      prose(`<p>Over the last three observed weeks, real orders ran <b>${pct(f.heat.ratio)}</b> above plan on average. Next week's correction is 0.8 × ${pct(f.heat.ratio)} = <b>${pct(f.heat.correction[3])}</b>; it then fades by a factor e<sup>−1/3</sup> ≈ 0.72 each week (half-life ${fmt(f.halfLife3, 1)} weeks). Over the next 4 weeks the plan's WMAPE is <b>${pct(f.heat.nearPlan)}</b>, the sensed forecast's <b>${pct(f.heat.nearSensed)}</b>. For weeks 14–26 the two are the same to within ${pct(f.heat.farMaxShift, 2)} — the long range stays put.</p>
      <p>Now the failure mode: no event at all, only noise, and sensitivity 1.5. The "surprise" is just noise (${pct(f.nervous.ratio)}), yet the model acts on it: next-4-week WMAPE goes from <b>${pct(f.nervous.nearPlan)}</b> to <b>${pct(f.nervous.nearSensed)}</b>. That is a false signal.</p>`)) +
    section('The role of AI', '',
      cards([
        { color: C.blue, title: 'From "lean" to "now"', body: 'Customers expect fast response; planning has to move from periodic batch runs to continuous reaction.' },
        { color: C.violet, title: 'Big data + statistics + external intelligence', body: 'Machine learning combines internal signals with external drivers at a scale no planner can review by hand.' },
        { color: C.green, title: 'The outcome', body: 'Better responsiveness and fill rate, fewer stock-outs.' },
      ])) +
    section('Advantages and limitations', '',
      table(['Advantages', 'Limitations'], [
        ['Better near-term accuracy; the course cites inventory-accuracy gains of up to about 20%, with lower inventory and shipping cost', 'Without human judgment, over-sensitive models over-react and send false signals'],
        ['Financial benefits: more sales, better margins, less inventory, faster cash-to-cash', 'Weak or corrupted data, non-linear drivers such as weather, over-confidence in the model'],
        ['Scales to hundreds of thousands of item-location combinations', 'Poor fit for slow-moving and highly volatile items — safety stock policy matters more there'],
        ['Automates short-term planning, freeing planners for mid- and long-term work', 'Only pays off if execution can react inside the sensed horizon'],
      ])) +
    section('o9 Demand Sensing (map level)', '',
      prose('<p>The o9 Demand Planning product guide lists Demand Sensing as a capability with its own description, rationale, prerequisites and user workflow; this path teaches it at <b>map level</b> only — the concepts above, not o9\'s specific algorithm or screens. The simulation here is illustrative: a fading correction on a weekly split of the engine\'s forecast. See <a href="#dp-capability-map">Capability Map</a>.</p>'))
  );
}

function shapingTab() {
  const f = FACTS();
  return scroll(
    section('What demand shaping is', 'Changing demand itself so it fits the plan and the available supply.',
      prose('<p>Shaping uses levers such as price discounts, cost reductions, promotions and product substitution to persuade customers to buy — more, earlier, later, or a different item. The aim is to move demand for a product toward the planned supply. It needs <b>demand and supply data</b> side by side and <b>cross-functional coordination</b>, and it starts from questions like: can demand for this product be raised? Could product A be offered as a substitute to take pressure off product B? Which levers would work, at what cost?</p>')) +
    section('The five-component framework', 'What an organisation needs for shaping to work.',
      table(['#', 'Component', 'What it provides'], [
        ['1', 'A sophisticated statistical engine', 'Measures the effect of past sales and marketing events, separates incremental volume, finds which events were profitable, and runs what-if analysis on marketing-mix levers.'],
        ['2', 'Business intelligence solutions', 'Lets sales and marketing collect and use engine data for pricing and promotion planning, and read demand signals through channels and distributors.'],
        ['3', 'Continuous business process improvement', 'Short- and long-range strategy, tactical planning and post-event analysis, with analytics shared across departments.'],
        ['4', 'Executive alignment to support change management', 'Clear decision standards, incentives for accurate demand input, knowledge-based decisions, value rather than volume as the goal.'],
        ['5', 'Measuring demand-shaping performance', 'Tracking each programme so success or failure is visible quickly and corrections are made within the period.'],
      ])) +
    section('Worked example — a discount as a shaping lever', `Illustrative constant price elasticity ε = ${ELASTICITY} (an assumption, not estimated from the data).`,
      prose(`<p>Lift factor = (1 − discount)<sup>ε</sup>. A 10% discount: 0.9<sup>−1.5</sup> = 1 + <b>${pct(f.lift10)}</b>. A 20% discount: 0.8<sup>−1.5</sup> = 1 + <b>${pct(f.lift20)}</b>. Revenue per unit falls 10% or 20%, so the lever only pays if the extra margin on incremental units covers the discount on all the units that would have sold anyway — and only if the extra volume is not just pulled forward from the next weeks.</p>
      <p>In the canvas, pick the <b>rainy spell</b> event: demand drops below planned supply, and a discount in weeks 15–18 is the classic shaping response to excess stock. With a heatwave the opposite applies: shaping would steer customers to a substitute item rather than discount.</p>`)) +
    section('Sensing vs shaping', '',
      table(['', 'Demand sensing', 'Demand shaping'], [
        ['Changes', 'The forecast', 'Demand itself'],
        ['Horizon', 'Next days to weeks', 'Weeks to months (events must be planned ahead)'],
        ['Owner', 'Demand planning, automated', 'Sales, marketing and revenue management, with planning'],
        ['Risk', 'Chasing noise', 'Buying volume that was not incremental, eroding price'],
      ])) +
    section('Common misconceptions', '',
      table(['Belief', 'Reality'], [
        ['Sensing replaces the statistical forecast.', 'It corrects the near term of it; the long range still comes from the baseline.'],
        ['More sensitive is more responsive, so better.', `On pure noise, sensitivity 1.5 raised next-4-week WMAPE from ${pct(f.nervous.nearPlan)} to ${pct(f.nervous.nearSensed)}.`],
        ['Sensing works for every item.', 'Slow-moving and erratic items have too little signal; stock policy matters more.'],
        ['Shaping is just running promotions.', 'It is any lever that moves demand toward supply — including substitution and allocation — measured for incremental profit.'],
      ]))
  );
}
