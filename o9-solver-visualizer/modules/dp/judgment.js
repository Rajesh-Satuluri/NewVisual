// dp/judgment.js — Overrides & Stakeholders (Framing the Forecast).
// Canvas: the engine's last 12 lag-1 statistical forecasts for a series
// against what actually sold. Apply overrides — drag any month, a blanket
// %, or replace the stat with the simulated sales / marketing inputs or the
// engine's weighted consensus — and see the error (accuracy.wmape, bias,
// trackingSignal) and the forecast value added (consensus.fva) move. The
// streams are rebuilt exactly as sim/dp-engine.js builds its FVA window
// (versions, atLag, plannerInputs with the same seed).
import { createModuleShell, createIQSection } from '../../components/module-shell.js';
import { clear, drawLineChart, drawWaterfall, drawBars, drawLegend, canvasPoint, DPV, fmt, pct } from '../../components/dp-viz.js';
import { versions, atLag, plannerInputs, weightedConsensus, fva } from '../../sim/dp/consensus.js';
import { wmape, bias, trackingSignal } from '../../sim/dp/accuracy.js';
import { getRun, C, cards, table, section, prose, scroll, canvasBlock, explainer, slider, select, button } from './shared.js';

const SERIES = [
  { value: 'KIDS-BIKE@DC-NORTH', label: 'KIDS-BIKE @ DC-NORTH — promotions' },
  { value: 'KIDS-BIKE@DC-SOUTH', label: 'KIDS-BIKE @ DC-SOUTH — promotions' },
  { value: 'CITY-BIKE@DC-NORTH', label: 'CITY-BIKE @ DC-NORTH — seasonal' },
  { value: 'HELMET@DC-NORTH', label: 'HELMET @ DC-NORTH — stable' },
];

// ── The FVA window, rebuilt from the engine's building blocks (tested) ──────
const CACHE = new Map();
export function fvaWindow(key, run = getRun()) {
  if (run === getRun() && CACHE.has(key)) return CACHE.get(key);
  const g = run.groups.find(x => x.key === key), idx = run.groups.indexOf(g);
  const y = g.cleansed.slice(g.offset), A = g.history.slice(g.offset);
  const cycles = Math.min(run.config.fvaMonths, y.length - 2);
  const vers = versions(y, g.winner.name, g.fixedFor[g.winner.name] || {}, { cycles, h: run.config.maxLag });
  const targets = []; for (let t = y.length - cycles; t < y.length; t++) if (atLag(vers, t, 1) != null) targets.push(t);
  const actual = targets.map(t => A[t]), naive = targets.map(t => y[t - 1]), stat = targets.map(t => atLag(vers, t, 1));
  const inputs = plannerInputs(stat, { promo: g.drivers.promo, offset: g.offset + targets[0], seed: 11 + idx });
  const cons = weightedConsensus({ stat, ...inputs }, run.config.consensusWeights).forecast;
  const out = { g, targets: targets.map(t => t + g.offset), actual, naive, stat, sales: inputs.sales, marketing: inputs.marketing, consensus: cons, promo: targets.map(t => g.drivers.promo[t + g.offset]) };
  if (run === getRun()) CACHE.set(key, out);
  return out;
}

/** Final forecast: a base stream, scaled by a blanket %, with month overrides on top. */
export function applyOverrides(base, { blanket = 0, months = {} } = {}) {
  return base.map((v, i) => (months[i] != null ? months[i] : v * (1 + blanket)));
}

/** Score a forecast against actuals, with FVA versus naïve and stat. */
export function score(W, forecast) {
  const steps = fva(W.actual, [{ name: 'naive', forecast: W.naive }, { name: 'stat', forecast: W.stat }, { name: 'final', forecast }]);
  const helped = forecast.filter((f, i) => Math.abs(f - W.actual[i]) < Math.abs(W.stat[i] - W.actual[i]) - 1e-9).length;
  const hurt = forecast.filter((f, i) => Math.abs(f - W.actual[i]) > Math.abs(W.stat[i] - W.actual[i]) + 1e-9).length;
  return { steps, wmape: wmape(W.actual, forecast), bias: bias(W.actual, forecast), ts: trackingSignal(W.actual, forecast), helped, hurt, fvaVsStat: steps[1].wmape - steps[2].wmape };
}

// ── Perishables: the newsvendor critical ratio (pure, tested) ───────────────
/** Inverse standard-normal CDF (Acklam's rational approximation, |error| < 1.2e-9 after refinement). */
export function normInv(p) {
  if (p <= 0) return -Infinity; if (p >= 1) return Infinity;
  const a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628277459239];
  const b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572];
  const c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
  const d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416];
  const pl = 0.02425; let q, r;
  if (p < pl) { q = Math.sqrt(-2 * Math.log(p)); return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1); }
  if (p > 1 - pl) return -normInv(1 - p);
  q = p - 0.5; r = q * q;
  return (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
}
/** Critical ratio Cu / (Cu + Co): the service level at which one more unit stops paying. */
export const criticalRatio = (cu, co) => cu / (cu + co);
/** Newsvendor order for one day/store: price, unit cost, salvage value of an unsold unit, normal demand (mean, sd). */
export function newsvendor({ price, cost, salvage = 0, mean, sd }) {
  const cu = price - cost, co = cost - salvage, cr = criticalRatio(cu, co), z = normInv(cr);
  return { cu, co, cr, z, qty: mean + z * sd };
}
export const BAKERY = { price: 3, cost: 1, salvage: 0, mean: 100, sd: 20 };

export function FACTS(run = getRun()) {
  const k = fvaWindow('KIDS-BIKE@DC-NORTH', run), ks = fvaWindow('KIDS-BIKE@DC-SOUTH', run), h = fvaWindow('HELMET@DC-NORTH', run);
  const eng = key => run.groups.find(g => g.key === key).fva;
  return {
    kidsStat: wmape(k.actual, k.stat), engineKidsStat: eng('KIDS-BIKE@DC-NORTH')[1].wmape,
    kidsSales: wmape(k.actual, k.sales), engineKidsSales: eng('KIDS-BIKE@DC-NORTH')[2].wmape,
    kidsMarketing: wmape(k.actual, k.marketing), kidsCons: wmape(k.actual, k.consensus), engineKidsCons: eng('KIDS-BIKE@DC-NORTH')[3].wmape,
    kidsSouthStat: wmape(ks.actual, ks.stat), kidsSouthCons: wmape(ks.actual, ks.consensus), kidsSouthMarketing: wmape(ks.actual, ks.marketing),
    kidsNaive: wmape(k.actual, k.naive),
    kidsSalesBias: bias(k.actual, k.sales), kidsStatBias: bias(k.actual, k.stat),
    helmStat: wmape(h.actual, h.stat), helmSales: wmape(h.actual, h.sales),
    helmUp10: wmape(h.actual, applyOverrides(h.stat, { blanket: 0.1 })), helmUp10Bias: bias(h.actual, applyOverrides(h.stat, { blanket: 0.1 })),
    kidsPromoMonths: k.promo.filter(Boolean).length,
    helmUp10Hurt: score(h, applyOverrides(h.stat, { blanket: 0.1 })).hurt, helmUp10Helped: score(h, applyOverrides(h.stat, { blanket: 0.1 })).helped,
    kidsPromo20: wmape(k.actual, applyOverrides(k.stat, { months: Object.fromEntries(k.promo.map((p, i) => [i, p ? k.stat[i] * 1.2 : null]).filter(e => e[1] != null)) })), window: [run.labels[k.targets[0]], run.labels[k.targets.at(-1)]],
  };
}

export const IQ = [
  { q: 'When should a planner override the statistical forecast?',
    a: `<p><strong>When they have information the model does not: a confirmed promotion or price change not yet in the drivers, a new listing or a lost customer, a competitor stock-out. Not because of a hunch, a target, or a wish to round up "to be safe". Overrides should be few, material, documented with a reason, and measured.</strong></p>
<ul>
<li><strong>Good reasons:</strong> specific information about the future that the history and drivers cannot contain.</li>
<li><strong>Bad reasons:</strong> optimism, a sales target, or a blanket safety margin. Safety belongs in safety stock, not the forecast.</li>
<li><strong>How to override:</strong> few, large enough to matter, with a recorded reason, owner and expected effect, logged before the actuals arrive.</li>
<li><strong>How to check:</strong> forecast value added (FVA) compares the overridden forecast with the statistical forecast it replaced, over many cycles, not one lucky month.</li>
</ul>
<p><strong>Example (this module, HELMET @ DC-NORTH, lag-1 forecasts Jan–Dec Y3):</strong> a blanket +10% "to be safe" raises WMAPE from <strong>6.2%</strong> to <strong>10.7%</strong> and pushes the bias to <strong>+10.3%</strong>. It made the forecast worse in <strong>9</strong> months and better in <strong>3</strong>.</p>
<p><strong>Key takeaway:</strong> override for information the model does not have, and measure every override with FVA.</p>`,
    tip: 'Say "information the model does not have" and "measure it with FVA"; small tweaks rarely add value.' },
  { q: 'What is the right way to bring judgment into a forecast?',
    a: `<p><strong>Structure it. The course contrasts the art of forecasting (knowledge of the market) with statistics (collecting and analysing data), and says effective forecasts combine them into unbiased forecasts that capture the predictable structure in demand history. Anecdotes are not inputs; tested hypotheses are.</strong></p>
<ul>
<li><strong>The wrong approach (the course's example):</strong> "we had the exact same situation last year and it worked out on its own", one remembered story accepted because it is familiar.</li>
<li><strong>The correct approach:</strong> list all the possible explanations for an expected change, turn each into a hypothesis, and test each one independently against data.</li>
<li><strong>Record it:</strong> the override, its reason and its expected effect, before the actuals arrive.</li>
<li><strong>Review it:</strong> FVA of the judgment step, every cycle.</li>
<li><strong>Weight by track record:</strong> in consensus, inputs earn their weight from past accuracy, which limits the pull of loud or senior voices.</li>
</ul>
<p><strong>Example (this module, KIDS-BIKE @ DC-NORTH, lag-1 WMAPE):</strong></p>
<table>
<tr><th>Forecast</th><th>WMAPE</th></tr>
<tr><td>Naïve (last month)</td><td>36.0%</td></tr>
<tr><td>Statistical (causal, knows the promotion calendar)</td><td>7.8%</td></tr>
<tr><td>Sales input (bias +8.3%)</td><td>9.9%</td></tr>
<tr><td>Marketing input (adds a promotion lift again)</td><td>12.2%</td></tr>
<tr><td>Weighted consensus (50/25/25)</td><td>6.2%</td></tr>
</table>
<p>The blend helps at DC-NORTH, but the same blend at DC-SOUTH is worse than the statistical forecast (<strong>11.7%</strong> against <strong>8.5%</strong>). Judgment has to be measured per series, not assumed.</p>
<p><strong>Key takeaway:</strong> domain knowledge plus statistics makes the forecast; hypotheses are tested, and every judgment step is measured.</p>`,
    tip: 'Contrast "I remember this happened last year" with a tested hypothesis.' },
  { q: 'Who are the stakeholders in a demand forecast?',
    a: `<p><strong>Internal teams (sales, marketing, regions and subsidiaries, finance, supply chain, product management) and external partners (distributors, retailers, key customers). Each brings information and a typical bias; the planner's job is to keep the information and remove the bias.</strong></p>
<table>
<tr><th>Stakeholder</th><th>Brings</th><th>Typical bias</th></tr>
<tr><td>Sales / commercial</td><td>Customer plans, listings, deals</td><td>Optimistic, or sandbagging near quota time</td></tr>
<tr><td>Marketing</td><td>Promotions, launches, pricing</td><td>Overstates campaign lift</td></tr>
<tr><td>Regions and subsidiaries</td><td>Local market knowledge</td><td>Local priorities over the global view</td></tr>
<tr><td>Finance</td><td>Budget, revenue targets</td><td>Pulls the forecast toward the budget</td></tr>
<tr><td>Supply chain / operations</td><td>Capacity, lead times, constraints</td><td>Confuses constrained supply with demand</td></tr>
<tr><td>Distributors and retailers</td><td>Sell-through, POS, channel stock</td><td>Order patterns distort true consumption</td></tr>
<tr><td>Key customers</td><td>Collaborative forecasts</td><td>Hedging; late changes</td></tr>
</table>
<p><strong>Example (the course):</strong> forecasts from regions and subsidiaries, with teams contributing different shares (18%, 37% and 45% in the course's illustration), roll up into one number. The typical biases above are general practice, not from the course.</p>
<p><strong>Key takeaway:</strong> pair every stakeholder with what they know and how they tend to bias the number.</p>`,
    tip: 'Pair each stakeholder with what they know and how they tend to bias the number.' },
  { q: 'How do budgets relate to the forecast?',
    a: `<p><strong>The forecast is the best unbiased estimate of demand; the budget is a financial plan with funds allocated to teams; a target is an ambition. The course says that once the forecast feedback loop closes, budget plans are updated and funds allocated accordingly: the budget follows the forecast, not the other way round.</strong></p>
<table>
<tr><th></th><th>Forecast</th><th>Budget</th><th>Target</th></tr>
<tr><td>What it is</td><td>Best unbiased estimate</td><td>A funded financial plan</td><td>An ambition</td></tr>
<tr><td>Who uses it</td><td>Supply, finance, sales</td><td>Finance, team leads</td><td>Sales, management</td></tr>
<tr><td>Judged by</td><td>Accuracy and bias</td><td>Spend against plan</td><td>Achievement</td></tr>
</table>
<ul>
<li><strong>How a budget is built:</strong> from the contributions of several teams, each owning part of the total.</li>
<li><strong>When it updates:</strong> after the forecast feedback loop closes, actuals are compared with the forecast, assumptions revised, and funds re-allocated to the latest view of demand.</li>
<li><strong>The failure mode:</strong> forcing the forecast to equal the budget turns it into a target. Supply then plans to a wish, and bias appears that safety stock cannot absorb.</li>
</ul>
<p><strong>Key takeaway:</strong> keep forecast, budget and target distinct; update the budget from the forecast.</p>`,
    tip: 'Keep forecast, budget and target distinct: interviewers probe exactly this.' },
];

export function mount(container) {
  container.innerHTML = createModuleShell({
    tag: 'Demand Planning · Framing the Forecast',
    title: 'Overrides & Stakeholders',
    subtitle: 'Human judgment can add information no model has — or add bias no model would. Overrides are worth making when they bring new information, structured when they are made, and measured afterwards. Many stakeholders have a say; the planner\'s job is to keep their information and drop their bias.',
    tabs: [
      { id: 'live', label: '🗣️ Override the forecast' },
      { id: 'judge', label: '⚖️ Judgment done right', content: judgeTab() },
      { id: 'people', label: '👥 Stakeholders & budgets', content: peopleTab() },
      { id: 'iq', label: '🎯 Interview Q&A' },
    ],
  });
  container.querySelector('#tab-iq').innerHTML = createIQSection(IQ);
  return buildCanvas(container);
}

function buildCanvas(container) {
  const tab = container.querySelector('#tab-live');
  const run = getRun();
  tab.innerHTML = canvasBlock({
    id: 'jd',
    height: 470,
    caption: 'Top: the last 12 months the engine scores for FVA. White is what actually sold; violet dashed is the <b>statistical forecast made one month ahead</b> (lag 1); grey dotted is naïve (last month\'s actual); teal dots are <b>your final forecast</b> — drag any of them. Orange triangles mark promotion months. Bottom-left: WMAPE from naïve → stat → your forecast (green steps add value). Bottom-right: for each month, how much your override changed the absolute error versus stat (green = helped, red = hurt).',
    controls: select('jd-series', 'Series', SERIES, SERIES[0].value) + select('jd-base', 'Start from', [{ value: 'stat', label: 'Statistical forecast' }, { value: 'sales', label: 'Sales team input' }, { value: 'marketing', label: 'Marketing input' }, { value: 'consensus', label: 'Engine consensus (50/25/25)' }], 'stat') + slider('jd-blanket', 'Blanket adjustment %', -30, 30, 1, 0),
    controls2: button('jd-promo', '📣 +20% in promo months') + button('jd-clear', '↺ Clear month overrides') + button('jd-reset', 'Reset all'),
  }) + explainer(`
    <h3>What you're watching</h3>
    <p>The statistical forecast is already good on most series. Start from the <strong>sales input</strong> — on average 12% optimistic — and the WMAPE jumps and the bias turns positive: optimism is not information. Try a <strong>blanket +10%</strong> "to be safe" on HELMET: most months get worse and WMAPE climbs. On KIDS-BIKE, compare the <strong>marketing input</strong> — a 45% promotion lift on top of a causal model that already knows the promotions — with stat: it double-counts and loses. Then try <strong>+20% in promo months</strong>: on this window it happens to help, because the model under-shot both promotions. Knowing that only with hindsight is exactly the trap.</p>
    <p>Now drag single months. An override helps only if you know something the model does not; with hindsight it is easy to "fix" a month, which is exactly why overrides must be logged before the actuals arrive and scored afterwards.</p>
    <p><b>Interview angle:</b> FVA is the referee. If an override step does not beat the stat forecast it replaced, it is cost and bias, not value.</p>`);

  const canvas = tab.querySelector('#jd-canvas');
  const ctx = canvas.getContext('2d');
  const $ = s => tab.querySelector(s);
  let key = SERIES[0].value, base = 'stat', blanket = 0, months = {}, drag = -1, hover = -1, geo = null, lockMax = null;

  function draw() {
    const W = fvaWindow(key);
    const final = applyOverrides(W[base], { blanket, months });
    const S = score(W, final);
    const labels = W.targets.map(t => run.labels[t]);
    clear(ctx);
    drawLegend(ctx, 56, 14, [
      { label: 'Actual', color: DPV.actual }, { label: 'Stat (lag 1)', color: DPV.fitted, dash: [5, 4] },
      { label: 'Naïve', color: '#94A3B8', dash: [2, 3] }, { label: 'Your final forecast (drag)', color: DPV.forecast, kind: 'dot' }, { label: 'Promotion', color: DPV.promo, kind: 'dot' },
    ]);
    const yMax = lockMax ?? Math.max(...W.actual, ...W.stat, ...final, ...W.naive) * 1.15;
    geo = drawLineChart(ctx, { x: 56, y: 32, w: 744, h: 210 }, {
      labels,
      series: [
        { values: W.naive, color: '#94A3B8', dash: [2, 3], width: 1.2 },
        { values: W.stat, color: DPV.fitted, dash: [5, 4], width: 1.8 },
        { values: W.actual, color: DPV.actual, width: 2, dots: true, dotR: 2 },
        { values: final, color: DPV.forecast, width: 2.2, dots: true, dotR: 4.5 },
      ],
      markers: [
        ...W.promo.map((p, i) => (p ? { t: i, v: 0, color: DPV.promo, shape: 'tri' } : null)).filter(Boolean),
        ...Object.keys(months).map(i => ({ t: +i, v: final[i], color: DPV.warn })),
      ],
      cursor: hover >= 0 ? hover : null, yMin: 0, yMax, labelEvery: 1,
    });

    ctx.fillStyle = DPV.text; ctx.font = 'bold 10px system-ui'; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.fillText('WMAPE by step — bar labels are the change (lower is better)', 56, 290);
    drawWaterfall(ctx, { x: 56, y: 304, w: 360, h: 130 }, {
      base: { label: 'Naïve', value: S.steps[0].wmape },
      steps: [{ label: 'Stat', value: S.steps[1].wmape }, { label: 'Your final', value: S.steps[2].wmape }],
      mode: 'level', goodWhen: 'down', valueFmt: v => pct(v, 1), yFmt: v => pct(v, 0), yMin: 0,
    });
    ctx.fillStyle = DPV.text; ctx.font = 'bold 10px system-ui'; ctx.textAlign = 'left';
    ctx.fillText('Change in absolute error vs stat, per month', 460, 290);
    const dErr = final.map((f, i) => Math.abs(f - W.actual[i]) - Math.abs(W.stat[i] - W.actual[i]));
    drawBars(ctx, { x: 470, y: 304, w: 330, h: 130 }, {
      labels: labels.map(l => l.slice(0, 3)), values: dErr, valueFmt: false, yFmt: v => fmt(v),
      yMin: -Math.max(2, ...dErr.map(Math.abs)), yMax: Math.max(2, ...dErr.map(Math.abs)),
      colorOf: v => (v < -1e-9 ? DPV.good : v > 1e-9 ? DPV.bad : C.slate), barRatio: 0.7,
    });

    $('#jd-blanket-val').textContent = (blanket >= 0 ? '+' : '') + Math.round(blanket * 100) + '%';
    const n = Object.keys(months).length;
    $('#jd-status').textContent = drag >= 0 ? `Overriding ${labels[drag]} → ${fmt(final[drag], 1)} units`
      : hover >= 0 ? `${labels[hover]} · actual ${fmt(W.actual[hover])} · stat ${fmt(W.stat[hover], 1)} · final ${fmt(final[hover], 1)}${W.promo[hover] ? ' · promotion' : ''}`
      : `Window ${labels[0]} – ${labels.at(-1)} · drag a teal dot to override that month`;
    $('#jd-ledger').innerHTML = cards([
      { color: C.violet, title: 'Stat forecast', body: `WMAPE <b>${pct(S.steps[1].wmape)}</b>, bias <b>${S.steps[1].bias >= 0 ? '+' : ''}${pct(S.steps[1].bias)}</b>. Naïve scores ${pct(S.steps[0].wmape)}, so stat adds ${pct(S.steps[1].fvaVsPrevious)}.` },
      { color: S.fvaVsStat >= 0 ? C.green : C.red, title: 'Your final forecast', body: `WMAPE <b>${pct(S.wmape)}</b>, bias <b>${S.bias >= 0 ? '+' : ''}${pct(S.bias)}</b>, tracking signal <b>${fmt(S.ts, 1)}</b>. FVA vs stat: <b>${S.fvaVsStat >= 0 ? '+' : ''}${pct(S.fvaVsStat)}</b> — ${Math.abs(S.fvaVsStat) < 1e-9 ? 'no change' : S.fvaVsStat > 0 ? 'value added' : 'value destroyed'}.` },
      { color: C.amber, title: 'Overrides scored', body: `${n} month override${n === 1 ? '' : 's'}${blanket ? `, blanket ${blanket > 0 ? '+' : ''}${Math.round(blanket * 100)}%` : ''}${base !== 'stat' ? `, starting from the ${base} stream` : ''}. Months better than stat: <b>${S.helped}</b>; worse: <b>${S.hurt}</b>.` },
    ]);
  }

  const resetMonths = () => { months = {}; };
  $('#jd-series').addEventListener('change', e => { key = e.target.value; resetMonths(); draw(); });
  $('#jd-base').addEventListener('change', e => { base = e.target.value; draw(); });
  $('#jd-blanket').addEventListener('input', e => { blanket = +e.target.value / 100; draw(); });
  $('#jd-promo').addEventListener('click', () => {
    const W = fvaWindow(key); const cur = applyOverrides(W[base], { blanket, months });
    W.promo.forEach((p, i) => { if (p) months[i] = cur[i] * 1.2; }); draw();
  });
  $('#jd-clear').addEventListener('click', () => { resetMonths(); draw(); });
  $('#jd-reset').addEventListener('click', () => { resetMonths(); base = 'stat'; blanket = 0; $('#jd-base').value = 'stat'; $('#jd-blanket').value = 0; draw(); });
  canvas.addEventListener('mousedown', e => {
    if (!geo) return; const p = canvasPoint(canvas, e);
    const W = fvaWindow(key); const final = applyOverrides(W[base], { blanket, months });
    const i = geo.tAt(p.x);
    if (p.y < 250 && Math.abs(geo.yOf(final[i]) - p.y) < 16) { drag = i; lockMax = geo.hi; e.preventDefault(); }
  });
  canvas.addEventListener('mousemove', e => {
    if (!geo) return; const p = canvasPoint(canvas, e);
    if (drag >= 0) { months[drag] = Math.max(0, geo.yOf.invert(Math.max(32, Math.min(242, p.y)))); draw(); return; }
    const i = p.y < 250 ? geo.tAt(p.x) : -1;
    canvas.style.cursor = i >= 0 ? 'ns-resize' : 'default';
    if (i !== hover) { hover = i; draw(); }
  });
  const end = () => { if (drag >= 0) { drag = -1; lockMax = null; draw(); } };
  canvas.addEventListener('mouseup', end);
  canvas.addEventListener('mouseleave', () => { end(); hover = -1; draw(); });
  draw();
  return null;
}

function judgeTab() {
  const f = FACTS();
  return scroll(
    section('The art of forecasting', 'Domain knowledge + statistics = an effective forecast.',
      cards([
        { color: C.amber, title: 'Domain knowledge', body: 'Knowing the market: which customers are listing the product, what the competition is doing, which events are coming. It finds the opportunities and risks a history cannot show.' },
        { color: C.violet, title: 'Statistics', body: 'Collecting and analysing numerical data to infer the structure — level, trend, season, driver effects — that is predictable in the demand history.' },
        { color: C.teal, title: 'Effective forecast', body: 'Unbiased, and capturing the predictable structure in the history plus the information the history cannot contain.' },
      ])) +
    section('Judgmental overriding — two ways', 'The same meeting, two planners.',
      table(['', 'Anecdotal override', 'Structured override'], [
        ['Trigger', '"Last year the same thing happened and it sorted itself out"', 'A specific new fact: a retailer confirmed an extra promotion slot'],
        ['Method', 'One idea, accepted because it is familiar or senior', 'Several candidate explanations, each a hypothesis tested independently against data'],
        ['Size', 'Small nudges everywhere ("+5% to be safe")', 'Few, material changes where the information applies'],
        ['Record', 'None', 'Reason, owner, expected effect — logged before actuals arrive'],
        ['Review', 'Never', 'FVA of the override step, every cycle'],
      ])) +
    section('What the engine data says', `Lag-1 forecasts over ${f.window[0]} – ${f.window[1]}.`,
      table(['Forecast for KIDS-BIKE @ DC-NORTH', 'WMAPE', 'Reading'], [
        ['Naïve (last month)', pct(f.kidsNaive), 'Misses every promotion swing'],
        ['Statistical (causal, knows the promo calendar)', pct(f.kidsStat), 'The bar every override must beat'],
        ['Sales input (optimistic)', pct(f.kidsSales), `Bias ${f.kidsSalesBias >= 0 ? '+' : ''}${pct(f.kidsSalesBias)} vs stat ${f.kidsStatBias >= 0 ? '+' : ''}${pct(f.kidsStatBias)}: optimism is not information`],
        ['Marketing input (adds a promo lift)', pct(f.kidsMarketing), 'Double-counts promotions the stat model already includes'],
        ['Weighted consensus (50/25/25)', pct(f.kidsCons), 'Averaging opposing biases happens to help here…'],
        ['…same blend at DC-SOUTH', pct(f.kidsSouthCons), `…and hurts there (stat ${pct(f.kidsSouthStat)}). Blending is not automatically value-adding.`],
      ])) +
    section('Common misconceptions', '',
      table(['Belief', 'Reality'], [
        ['Planners always improve the stat forecast.', `On HELMET a blanket +10% "to be safe" takes WMAPE from ${pct(f.helmStat)} to ${pct(f.helmUp10)} and the bias to +${pct(f.helmUp10Bias)}. Safety belongs in safety stock, not the forecast.`],
        ['More inputs make a better consensus.', 'Only if each input carries information; biased inputs need weights earned by track record.'],
        ['An override that matched the actual proves the planner was right.', 'One month is luck or hindsight. Judge overrides in aggregate, over many cycles, with FVA.'],
      ]))
  );
}

function peopleTab() {
  return scroll(
    section('Stakeholders in the forecast', 'Each brings information — and a typical bias.',
      table(['Stakeholder', 'Internal / external', 'Brings', 'Typical bias'], [
        ['Sales / commercial team', 'Internal', 'Customer plans, listings, deals', 'Optimistic (or sandbagging when quotas loom)'],
        ['Marketing team', 'Internal', 'Promotions, launches, pricing, media', 'Overstates campaign lift'],
        ['Regions & subsidiaries', 'Internal', 'Local market and channel knowledge', 'Local priorities over the global view'],
        ['Finance', 'Internal', 'Budget, revenue targets, price plans', 'Pulls the forecast toward the budget'],
        ['Supply chain & operations', 'Internal', 'Capacity, lead times, constraints', 'Confuses constrained supply with demand'],
        ['Distributors & retailers', 'External', 'Sell-through, POS, channel inventory', 'Order patterns distort true consumption'],
        ['Key customers', 'External', 'Collaborative forecasts, promotion calendars', 'Hedging; plans change late'],
      ])) +
    section('Budgeting and budget updates', '',
      cards([
        { color: C.teal, title: 'What a budget is', body: 'A financial plan built from the contributions of several teams — for example sales, marketing and operations each owning a share of the total — with funds allocated against it.' },
        { color: C.amber, title: 'When it updates', body: 'Once the forecast feedback loop closes — actuals compared with forecast, assumptions revised — the budget plan is updated and funds re-allocated to match the latest view of demand.' },
        { color: C.red, title: 'Keep them apart', body: 'Forecast = best unbiased estimate. Budget = funded plan. Target = ambition. When the forecast is forced to equal the budget, supply plans to a wish.' },
      ])) +
    section('Day-to-day challenges', 'What planners fight every cycle, in bike-company terms.',
      table(['Challenge', 'Why it hurts', 'Mitigation'], [
        ['Noisy data', 'Bad data gives bad forecasts whatever the system', 'Cleansing, outlier review, data ownership'],
        ['Promotions and seasonal changes', 'New events have no prior history to learn from', 'Driver-based (causal / ML) models; like-item history'],
        ['Short-life products', 'Model-year colours and limited editions sell for one season only', 'Attribute-based forecasting, NPI methods, frequent re-forecasting'],
        ['Perishable / short-shelf-life goods', 'Fresh items expire in days: an unsold unit becomes waste, not next week\'s stock, so errors cannot be netted out over the month', 'Plan at day × store grain with weather and day-of-week drivers; ML pattern learning; set the order level from the cost of waste vs the cost of a lost sale'],
        ['Skills', 'Few people who understand both the data and the business', 'Automation for the routine; planners on exceptions'],
      ])) +
    section('Perishables: when over- and under-forecasting cost different amounts', 'Our bikes do not spoil, so this uses a neutral example: a bakery\'s daily fresh loaf.',
      cards([
        { color: C.teal, title: 'Why the grain changes', body: 'A bike unsold in March sells in April; a loaf unsold today is thrown away tonight. Errors no longer average out across the month, so the forecast must be made where the decision is made — <b>each day, at each store</b> — and drivers that move single days matter: weather, day of the week, local events.' },
        { color: C.amber, title: 'Two different costs', body: '<b>Cu</b> (cost of under-forecasting) is the margin lost on a sale you could not make. <b>Co</b> (cost of over-forecasting) is the cost of a unit that is wasted, less anything recovered by marking it down or donating it. When Cu ≠ Co, ordering exactly the mean forecast is not the best decision.' },
        { color: C.violet, title: 'The critical ratio', body: 'Order up to the quantile of the demand distribution where <b>P(demand ≤ order) = Cu ÷ (Cu + Co)</b>. Past that point the expected waste from one more unit outweighs the expected margin it saves. This is the classic single-period (newsvendor) result.' },
      ]) +
      (() => { const n = newsvendor(BAKERY); return prose(`<p><b>Worked example.</b> A loaf sells for €${BAKERY.price} and costs €${BAKERY.cost}; unsold loaves are worth €${BAKERY.salvage}. So Cu = ${BAKERY.price} − ${BAKERY.cost} = €${n.cu} and Co = ${BAKERY.cost} − ${BAKERY.salvage} = €${n.co}. Critical ratio = ${n.cu} ÷ (${n.cu} + ${n.co}) = <b>${n.cr.toFixed(3)}</b>. If daily demand at the store is roughly normal with mean ${BAKERY.mean} and standard deviation ${BAKERY.sd}, the z for ${pct(n.cr, 1)} is ${n.z.toFixed(2)}, so bake ${BAKERY.mean} + ${n.z.toFixed(2)} × ${BAKERY.sd} ≈ <b>${Math.round(n.qty)}</b> loaves — deliberately above the mean, because a lost sale costs twice what a wasted loaf does. If the loaf cost more to make, Co grows and Cu shrinks: once they are equal the ratio is 0.5 and the order is the mean; beyond that it drops below it.</p><p>The forecast supplies the mean and the spread; the cost asymmetry decides where in that spread to order. A planner who improves accuracy narrows the spread and so cuts waste and lost sales at the same time.</p>`); })()) +
    section('Rethinking forecasting with ML (map level)', '',
      prose('<p>The course positions machine-learning forecasting as part of the answer: self-learning models detect patterns and relationships across large data volumes that people could not process, adapt as events and seasons change, and reduce the manual cleansing burden. Judgment does not disappear — it moves to the information a model cannot have and to reviewing exceptions. See the Machine Learning modules for how this works in practice.</p>'))
  );
}
