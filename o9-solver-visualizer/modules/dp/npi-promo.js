// dp/npi-promo.js — NPI, Promotions & Events (o9 DP Platform, map level).
// Canvas, top: E-KIT @ DC-SOUTH, the dataset's new product (launched in month
// 24, Jan Y3). Stand at any month of its launch year and forecast the rest of
// it two ways: the engine's own choice for E-KIT (naïve, refit on the months
// known so far) and a like-item forecast that borrows the launch-year shape of
// an analog and takes its level from a launch estimate or from the actuals so
// far. Both are scored on the months still to come.
// Canvas, bottom: KIDS-BIKE @ DC-NORTH, forecast with the engine's own causal
// model (promo, price, holiday, trend). Edit the promo plan for Y4 and the
// discount; the baseline is the same model with the promotions switched off,
// so the shaded gap is the modelled lift.
// The o9 Guide names NPI, deal, key-account and promotional-event capabilities
// without documenting them; the concepts here are standard demand-planning
// practice, computed on the illustrative engine.
import { createModuleShell, createIQSection } from '../../components/module-shell.js';
import { clear, drawLineChart, drawLegend, canvasPoint, DPV, fmt, pct } from '../../components/dp-viz.js';
import { fitModel } from '../../sim/dp/models.js';
import { wmape, bias } from '../../sim/dp/accuracy.js';
import { NPI_LAUNCH } from '../../sim/dp/series.js';
import { getRun, groupOf, C, cards, table, section, prose, scroll, canvasBlock, explainer, slider, select, button } from './shared.js';

export const TARGET = 'E-KIT@DC-SOUTH';
export const LAUNCH_YEAR = 12;
export const ANALOGS = [
  { value: 'ekit-north', label: 'E-KIT @ DC-NORTH launch — same product, other DC', key: 'E-KIT@DC-NORTH', from: NPI_LAUNCH },
  { value: 'ebike', label: 'E-BIKE @ DC-SOUTH, first year — shares the “electric” attribute', key: 'E-BIKE@DC-SOUTH', from: 0 },
  { value: 'city', label: 'CITY-BIKE @ DC-SOUTH, first year — seasonal bike', key: 'CITY-BIKE@DC-SOUTH', from: 0 },
  { value: 'helmet', label: 'HELMET @ DC-SOUTH, first year — flat accessory', key: 'HELMET@DC-SOUTH', from: 0 },
];
const sum = a => a.reduce((s, v) => s + v, 0);

/** The new product's launch-year actuals (12 months from its first sale). */
export function launchActuals(run = getRun(), key = TARGET) {
  const g = run.groups.find(x => x.key === key);
  return g.history.slice(g.firstSale, g.firstSale + LAUNCH_YEAR);
}

/** An analog's 12-month shape, normalised to mean 1 (the "like-item curve"). */
export function analogProfile(value, run = getRun()) {
  const a = ANALOGS.find(x => x.value === value);
  const y = run.groups.find(x => x.key === a.key).history.slice(a.from, a.from + LAUNCH_YEAR);
  const m = sum(y) / y.length;
  return y.map(v => v / m);
}

/**
 * Like-item forecast for the 12 launch months: shape from the analog profile,
 * level from the launch estimate (average units / month) — or, once k months
 * of actuals exist and `rescale` is on, from those actuals:
 *   scale = Σ actual[0..k) / Σ profile[0..k)
 */
export function likeItem(profile, { k = 0, estimate = 50, rescale = true, actual = [] } = {}) {
  const scale = rescale && k > 0 ? sum(actual.slice(0, k)) / sum(profile.slice(0, k)) : estimate;
  return { scale, forecast: profile.map(p => p * scale) };
}

/** The engine's naïve model refit on the first k launch months; null if too short. */
export function naiveAt(actual, k) {
  if (k < 2) return null;
  const m = fitModel('naive', actual.slice(0, k), {}, LAUNCH_YEAR - k);
  return [...Array(k).fill(null), ...m.forecast];
}

/** WMAPE and bias of a 12-month launch forecast on the months after the as-of month. */
export function scoreAfter(actual, forecast, k) {
  if (!forecast) return null;
  const A = actual.slice(k), F = forecast.slice(k);
  return { wmape: wmape(A, F), bias: bias(A, F) };
}

// ── promotions ──────────────────────────────────────────────────────────────
export const PROMO_KEY = 'KIDS-BIKE@DC-NORTH';
export const LIST_PRICE = 189;   // list price from month 30 onwards (series.js)

/**
 * The engine's causal model for KIDS-BIKE with an edited Y4 promo plan.
 * `months` = set of horizon months (t ≥ 36) on promotion; `discount` = price
 * cut in those months. Training data are untouched, so the coefficients are
 * the engine's; only the future driver values change. The baseline is the
 * same model with no promotion and list price in every future month.
 */
export function promoScenario(months, discount = 20, run = getRun()) {
  const g = run.groups.find(x => x.key === PROMO_KEY);
  const N = run.history, p = g.model.params, d = p.drivers;
  const drv = (on, cut) => ({
    ...d,
    promo: d.promo.map((v, t) => (t < N ? v : on(t) ? 1 : 0)),
    price: d.price.map((v, t) => (t < N ? v : LIST_PRICE - (on(t) ? cut : 0))),
  });
  const withP = fitModel('causal', g.cleansed, { ...p, drivers: drv(t => months.has(t), discount) }, run.horizon);
  const base = fitModel('causal', g.cleansed, { ...p, drivers: drv(() => false, 0) }, run.horizon);
  const lift = withP.forecast.map((v, i) => v - base.forecast[i]);
  const coef = n => (withP.state.regression.coef.find(c => c.name === n) || {}).value;
  return { forecast: withP.forecast, baseline: base.forecast, lift, fitted: withP.fitted, coef: { promo: coef('promo'), price: coef('price'), holiday: coef('holiday'), trend: coef('trend') }, dropped: withP.state.dropped.map(x => x.name) };
}
export const plannedMonths = (run = getRun()) => {
  const d = run.groups.find(x => x.key === PROMO_KEY).drivers.promo;
  return new Set(d.map((v, t) => (t >= run.history && v ? t : -1)).filter(t => t >= 0));
};

/** Deal forecasting: expected volume = Σ quantity × win probability, by month. */
export function dealForecast(opps, months = 6) {
  const out = Array(months).fill(0);
  for (const o of opps) out[o.month] += o.qty * o.p;
  return out;
}
export const DEALS = [
  { name: 'City fleet (bike-share renewal)', qty: 300, p: 0.6, month: 2 },
  { name: 'Corporate wellness scheme', qty: 120, p: 0.3, month: 3 },
  { name: 'University campus order', qty: 80, p: 0.9, month: 1 },
];

export function FACTS(run = getRun()) {
  const actual = launchActuals(run);
  const g = run.groups.find(x => x.key === TARGET);
  const at = (value, k, opts = {}) => {
    const li = likeItem(analogProfile(value, run), { k, actual, ...opts });
    return scoreAfter(actual, li.forecast, k);
  };
  const plan = plannedMonths(run);
  const s = promoScenario(plan, 20, run);
  const promoT = [...plan].sort((a, b) => a - b);
  const noPromo = promoScenario(new Set(), 20, run);
  const deeper = promoScenario(plan, 40, run);
  return {
    launch: g.firstSale, launchLabel: run.labels[g.firstSale], engineWinner: g.chosen, engineForecast: g.forecast[0],
    lastActual: actual.at(-1), launchMean: sum(actual) / actual.length,
    naive3: scoreAfter(actual, naiveAt(actual, 3), 3), naive6: scoreAfter(actual, naiveAt(actual, 6), 6),
    like3: { ekit: at('ekit-north', 3), ebike: at('ebike', 3), city: at('city', 3), helmet: at('helmet', 3) },
    like6ekit: at('ekit-north', 6),
    launchEstimate50: at('ekit-north', 0, { estimate: 50, rescale: false }),
    promoMonths: promoT.map(t => run.labels[t]),
    promoCoef: s.coef.promo, priceCoef: s.coef.price, dropped: s.dropped,
    liftAt: promoT.map(t => s.lift[t - run.history]),
    liftTotal: sum(s.lift), baseTotal: sum(s.baseline), withTotal: sum(s.forecast),
    noPromoLift: sum(noPromo.lift), deeperLift: sum(deeper.lift),
    engineMatches: Math.max(...s.forecast.map((v, i) => Math.abs(v - run.groups.find(x => x.key === PROMO_KEY).forecast[i]))),
    deal: dealForecast(DEALS),
  };
}

export const IQ = [
  { q: 'How do you forecast a product with no sales history?',
    a: `<p><strong>With a like-item (analog) forecast: borrow the launch curve of an existing item that should behave the same way, take the level from the launch plan, re-anchor the level to actuals as they arrive, and hand over to the statistical forecast once there is enough history.</strong></p>
<ol>
<li><strong>Pick the analog:</strong> same category, price band, channel and attributes, and a similar launch pattern. This is the critical judgment.</li>
<li><strong>Borrow the shape:</strong> the analog's launch curve, normalised.</li>
<li><strong>Set the level:</strong> before launch, from the launch plan or an attribute-based estimate (units per store × stores).</li>
<li><strong>Re-anchor:</strong> after k months, scale = Σ actual ÷ Σ curve over those months; keep the shape.</li>
<li><strong>Hand over:</strong> once the item has enough history for the statistical rules (a full season for seasonal models).</li>
</ol>
<p><strong>Example (this module, E-KIT @ DC-SOUTH launched Jan Y3; WMAPE on the 9 months after the first 3):</strong></p>
<table>
<tr><th>Forecast</th><th>WMAPE</th></tr>
<tr><td>Like-item: the same kit's launch at DC-NORTH</td><td>10.4%</td></tr>
<tr><td>Like-item: CITY-BIKE first year</td><td>27.2%</td></tr>
<tr><td>Like-item: E-BIKE first year</td><td>31.4%</td></tr>
<tr><td>Engine's naïve, no analog</td><td>41.7%</td></tr>
<tr><td>Like-item: HELMET first year (same family, flat)</td><td>52.9%</td></tr>
</table>
<p>The right analog beats no analog by a wide margin; a wrong one, even from the same product family, is worse than none. Before any actuals, a launch plan of 50 a month with the right shape is <strong>69%</strong> too high over the year: the shape was right, the plan optimistic.</p>
<p><strong>Key takeaway:</strong> shape from the analog, level from the plan, re-anchor with actuals, hand over to stat.</p>`,
    tip: 'Shape from the analog, level from the plan, re-anchor with actuals, hand over to stat. Mention that choosing the analog is the critical judgment.' },
  { q: 'Why does a naïve or smoothing model do badly in a launch ramp?',
    a: `<p><strong>Because a ramp is not a level. Naïve and single exponential smoothing forecast a flat line at the latest level; during adoption demand keeps climbing, so they under-forecast every month, a bias that only disappears once the ramp flattens.</strong></p>
<ul>
<li><strong>Naïve and SES:</strong> flat line; systematic under-forecast while demand rises.</li>
<li><strong>A trend model:</strong> the opposite failure. Fitted on the steep early months, it extrapolates that slope and over-forecasts once saturation sets in.</li>
<li><strong>A launch curve:</strong> from an analog, it carries the saturation shape that neither can learn from a few points.</li>
</ul>
<p><strong>Example (this module, E-KIT @ DC-SOUTH):</strong></p>
<table>
<tr><th>Naïve after</th><th>WMAPE</th><th>Bias</th></tr>
<tr><td>3 months of actuals</td><td>41.7%</td><td>−41.7%</td></tr>
<tr><td>6 months of actuals</td><td>20.4%</td><td>−20.4%</td></tr>
</table>
<p>WMAPE equals the absolute bias: every miss is an under-forecast. With 12 months of history, the engine's best fit is still naïve, flat at the last month (<strong>42</strong>).</p>
<p><strong>Key takeaway:</strong> name the failure as bias, not noise, and contrast it with the trend model's opposite failure.</p>`,
    tip: 'Name the failure as bias, not noise, and contrast it with the trend model\'s opposite failure.' },
  { q: 'How do you forecast a promotion, and what goes wrong if you do it badly?',
    a: `<p><strong>Split demand into a baseline and a lift. The baseline is forecast on history with past promotion months explained by a driver, not deleted; the lift comes from a causal model or from past events of the same type and depth, applied to the planned promotion calendar. Then check pre-buy, the post-promotion dip and cannibalisation.</strong></p>
<ul>
<li><strong>Baseline:</strong> history with promotions kept and explained by a promotion driver.</li>
<li><strong>Lift:</strong> causal coefficients or past similar events, applied to the planned calendar. The driver values must be known for the future.</li>
<li><strong>Side effects:</strong> pre-buy and post-promotion dip (demand borrowed from neighbouring periods), cannibalisation of sister items, halo on complements.</li>
</ul>
<p><strong>What goes wrong:</strong></p>
<ul>
<li><strong>Spikes treated as outliers:</strong> the lift is lost and the next promotion is under-forecast.</li>
<li><strong>Spikes left in a baseline that does not know the calendar:</strong> phantom spikes are forecast at the wrong time.</li>
</ul>
<p><strong>Example (this module, KIDS-BIKE @ DC-NORTH, the engine's causal model):</strong> a promotion month adds <strong>+47.9</strong> units, and price moves demand by <strong>−0.65</strong> units per $. With the Y4 calendar (Apr Y4 and Oct Y4 at $20 off) the model adds <strong>60.8</strong> units in each promotion month, <strong>122</strong> over the year on a baseline of <strong>1,005</strong>; at $40 off it would add <strong>147</strong>.</p>
<p><strong>Key takeaway:</strong> baseline + lift, known future drivers, and net incremental volume after pre-buy, dip and cannibalisation.</p>`,
    tip: 'Baseline + lift, known future drivers, and net incremental volume after pre-buy, dip and cannibalisation.' },
  { q: 'What is deal (opportunity-based) forecasting, and where does it fit with the statistical forecast?',
    a: `<p><strong>For lumpy B2B demand, large orders that sales knows about before they ship, the forecast is built from the opportunity pipeline: each deal's quantity × win probability, placed in its expected month. It must be reconciled with the statistical forecast so the same volume is not counted twice.</strong></p>
<ul>
<li><strong>Expected value:</strong> quantity × win probability, in the expected month.</li>
<li><strong>No double counting:</strong> either the statistical baseline excludes deal-driven history, or deals above a size threshold replace part of it.</li>
<li><strong>Track:</strong> deal forecast accuracy, and how much the pipeline changes from cycle to cycle.</li>
<li><strong>In o9 (DP Product Guide):</strong> the Deal Forecasting block lists deal-based forecasting for CTO (configure-to-order) and non-CTO products, updating opportunity win probability, enriching risks and upsides, and deal forecast accuracy, by name only.</li>
</ul>
<p><strong>Example (this module's three deals):</strong></p>
<table>
<tr><th>Deal (invented)</th><th>Quantity × win probability</th><th>Months ahead</th></tr>
<tr><td>University campus order</td><td>80 × 0.9 = 72</td><td>+1</td></tr>
<tr><td>City fleet renewal</td><td>300 × 0.6 = 180</td><td>+2</td></tr>
<tr><td>Corporate wellness scheme</td><td>120 × 0.3 = 36</td><td>+3</td></tr>
</table>
<p>Expected deal volume is <strong>288</strong> units over the period. The large, likely deals dominate; the unlikely one adds little expected volume but is a real upside to plan for.</p>
<p><strong>Key takeaway:</strong> expected value = quantity × probability, and say how you avoid double counting with the baseline.</p>`,
    tip: 'Expected value = qty × probability, and say how you avoid double-counting with the baseline.' },
];

export function mount(container) {
  container.innerHTML = createModuleShell({
    tag: 'Demand Planning · o9 DP Platform',
    title: 'NPI, Promotions & Events',
    subtitle: 'Forecasting what history cannot tell you. A new product borrows the launch curve of a like item; a promotion adds a modelled lift to a baseline. The o9 DP Product Guide lists these capabilities by name; here you learn the concepts on real engine data.',
    tabs: [
      { id: 'live', label: '🚀 Launch curve & promo lift' },
      { id: 'npi', label: '🆕 New products & transitions', content: npiTab() },
      { id: 'events', label: '🎟️ Promotions, deals & key accounts', content: eventsTab() },
      { id: 'iq', label: '🎯 Interview Q&A' },
    ],
  });
  container.querySelector('#tab-iq').innerHTML = createIQSection(IQ);
  return buildCanvas(container);
}

function buildCanvas(container) {
  const tab = container.querySelector('#tab-live');
  const PLANS = [
    { value: 'plan', label: 'Y4 promo plan as in the calendar' },
    { value: 'none', label: 'No promotions in Y4' },
    { value: 'june', label: 'Calendar + an extra June promotion' },
  ];
  tab.innerHTML = canvasBlock({
    id: 'npi',
    height: 560,
    caption: '<b>Top</b> — E-KIT @ DC-SOUTH, launched Jan Y3. White: its actual launch-year sales. Stand at the <b>as-of</b> month (amber line): the dashed violet line is the engine’s own model for E-KIT (naïve, refit on the months known so far); the teal line is a like-item forecast — the analog’s shape, scaled to the launch estimate or to the actuals so far. Both are scored on the months after the as-of line. <b>Bottom</b> — KIDS-BIKE @ DC-NORTH with the engine’s causal model: the dashed line is the baseline (no promotions), the teal line adds the planned promotions, the shaded gap is the lift. <b>Click a Y4 month</b> in the bottom chart to add or remove a promotion.',
    controls: select('npi-analog', 'Like item', ANALOGS, 'ekit-north') + slider('npi-k', 'Months known', 0, 11, 1, 3) + slider('npi-est', 'Launch estimate /mo', 10, 120, 5, 50),
    controls2: button('npi-rescale', 'Re-anchor to actuals: on') + select('npi-plan', 'Promo plan', PLANS, 'plan') + slider('npi-disc', 'Promo discount $', 0, 40, 5, 20),
  }) + explainer(`
    <h3>What you're watching</h3>
    <p><strong>New product.</strong> With zero or a few months of history the engine has nothing to fit: it can only run naïve, which forecasts a flat line at the latest month — while the product is still ramping. A <strong>like-item</strong> forecast borrows the analog's <em>shape</em> and needs only a <em>level</em>. Before launch the level is the planner's estimate; once months arrive, re-anchoring scales the curve to the actuals so far. Swap the analog: a product with the same adoption pattern beats naïve; a seasonal bike or a flat accessory teaches the wrong shape.</p>
    <p><strong>Promotion.</strong> The engine's winning model for KIDS-BIKE is causal regression on promo, price, holiday and trend. Its coefficients come from history; the future comes from the <em>plan</em>. Turning a month on adds the promo coefficient plus the price effect of the discount — the lift is the gap between the two lines.</p>
    <p><strong>Interview angle:</strong> neither problem is solved by a better time-series model. Both need information from outside the series — an analog and a launch plan, or a promo calendar — which is why o9 lists them as their own capabilities (NPI Forecasting, Promotional & Marketing Events) beside the system forecast.</p>`);

  const canvas = tab.querySelector('#npi-canvas');
  const ctx = canvas.getContext('2d');
  const run = getRun();
  const N = run.history, L0 = NPI_LAUNCH;
  const $ = s => tab.querySelector(s);
  const actual = launchActuals(run);
  const ekit = groupOf(TARGET);
  let analog = 'ekit-north', k = 3, est = 50, rescale = true, discount = 20;
  let months = plannedMonths(run), hoverTop = null, hoverBot = null, geoTop = null, geoBot = null;
  const FROM = 12;   // bottom chart starts Jan Y2

  function draw() {
    clear(ctx);
    // ── top: launch ──
    const prof = analogProfile(analog, run);
    const li = likeItem(prof, { k, estimate: est, rescale, actual });
    const nv = naiveAt(actual, k);
    const T0 = L0 - 6, n = LAUNCH_YEAR + 6 + run.horizon;   // Jul Y2 … Dec Y4
    const pad = v => [...Array(6).fill(null), ...v];
    const labels = run.labels.slice(T0, T0 + n);
    ctx.fillStyle = DPV.text; ctx.font = 'bold 11px system-ui'; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.fillText('New product — E-KIT @ DC-SOUTH', 56, 16);
    drawLegend(ctx, 260, 12, [
      { label: 'Actual', color: DPV.actual }, { label: 'Engine (naïve, refit at as-of)', color: DPV.fitted, dash: [4, 3] },
      { label: 'Like-item curve', color: DPV.forecast }, { label: 'Engine’s Y4 forecast', color: DPV.muted, dash: [2, 3] },
    ]);
    geoTop = drawLineChart(ctx, { x: 56, y: 28, w: 744, h: 190 }, {
      labels, yMin: 0,
      series: [
        { values: pad(actual), color: DPV.actual, width: 1.8, dots: true },
        ...(nv ? [{ values: pad(nv), color: DPV.fitted, dash: [4, 3], width: 1.8 }] : []),
        { values: pad(li.forecast), color: DPV.forecast, width: 2.4 },
        { values: ekit.forecast, from: N - T0, color: DPV.muted, dash: [2, 3], width: 1.4 },
      ],
      windows: [{ from: 6 + k, to: 6 + LAUNCH_YEAR - 1, label: 'scored', color: DPV.warn, alpha: 0.06 }, { from: N - T0, to: n - 1, label: 'Y4 horizon', color: DPV.forecast, alpha: 0.05 }],
      vlines: [{ t: 6, color: C.green, label: 'launch', dash: [2, 2] }, { t: 6 + k, color: DPV.warn, label: `as-of (${k} mo known)`, between: true }],
      cursor: hoverTop,
    });
    // ── bottom: promo ──
    const sc = promoScenario(months, discount, run);
    const g = groupOf(PROMO_KEY);
    const nb = N + run.horizon - FROM;
    const blabels = run.labels.slice(FROM, N + run.horizon);
    const promoWin = [];
    for (let t = FROM; t < N + run.horizon; t++) if (t < N ? g.drivers.promo[t] : months.has(t)) promoWin.push({ from: t - FROM, to: t - FROM, color: DPV.promo, alpha: 0.16 });
    ctx.fillStyle = DPV.text; ctx.font = 'bold 11px system-ui'; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.fillText('Promotion — KIDS-BIKE @ DC-NORTH', 56, 290);
    drawLegend(ctx, 280, 286, [
      { label: 'Actual (cleansed)', color: DPV.actual }, { label: 'Causal fit', color: DPV.fitted }, { label: 'Baseline (no promo)', color: DPV.muted, dash: [5, 3] },
      { label: 'With promo plan', color: DPV.forecast }, { label: 'Promo month', color: DPV.promo, kind: 'box' },
    ]);
    geoBot = drawLineChart(ctx, { x: 56, y: 302, w: 744, h: 220 }, {
      labels: blabels, yMin: 0,
      series: [
        { values: g.cleansed.slice(FROM), color: DPV.actual, width: 1.6 },
        { values: sc.fitted.slice(FROM), color: DPV.fitted, width: 1.2 },
        { values: sc.baseline, from: N - FROM, color: DPV.muted, dash: [5, 3], width: 1.6 },
        { values: sc.forecast, from: N - FROM, color: DPV.forecast, width: 2.4, dots: true },
      ],
      bands: [{ lo: sc.baseline, hi: sc.forecast, from: N - FROM, color: DPV.forecast, alpha: 0.25 }],
      windows: promoWin,
      vlines: [{ t: N - FROM, color: DPV.muted, label: 'forecast →', between: true }],
      cursor: hoverBot,
    });
    void nb;

    // read-outs
    const sN = scoreAfter(actual, nv, k), sL = scoreAfter(actual, li.forecast, k);
    const liftTot = sum(sc.lift), baseTot = sum(sc.baseline);
    const hov = hoverTop != null ? hoverTop : null;
    let st;
    if (hov != null) {
      const t = T0 + hov, i = t - L0;
      st = `${run.labels[t]} · ${i >= 0 && i < LAUNCH_YEAR ? `actual ${fmt(actual[i])} · like-item ${fmt(li.forecast[i], 1)} · naïve ${nv && nv[i] != null ? fmt(nv[i], 1) : '—'}` : t >= N ? `engine Y4 forecast ${fmt(ekit.forecast[t - N], 1)}` : 'before launch: no demand'}`;
    } else if (hoverBot != null) {
      const t = FROM + hoverBot;
      st = t < N ? `${run.labels[t]} · actual ${fmt(g.cleansed[t])}${g.drivers.promo[t] ? ' · promo month' : ''}` : `${run.labels[t]} · baseline ${fmt(sc.baseline[t - N], 1)} · with plan ${fmt(sc.forecast[t - N], 1)} · lift ${fmt(sc.lift[t - N], 1)}${months.has(t) ? ' · on promotion (click to remove)' : ' · click to add a promotion'}`;
    } else st = 'Hover either chart to read values · click a Y4 month in the bottom chart to toggle a promotion';
    $('#npi-status').textContent = st;
    $('#npi-k-val').textContent = k; $('#npi-est-val').textContent = est; $('#npi-disc-val').textContent = discount;
    const better = sN && sL ? (sL.wmape < sN.wmape ? 'like-item wins' : 'naïve wins') : '';
    $('#npi-ledger').innerHTML = cards([
      { color: DPV.fitted, title: `Engine’s naïve after ${k} month${k === 1 ? '' : 's'}`, body: sN ? `WMAPE <b>${pct(sN.wmape)}</b> on the remaining ${LAUNCH_YEAR - k} months, bias <b>${sN.bias >= 0 ? '+' : ''}${pct(sN.bias)}</b> — a flat line under a ramp.` : 'No forecast: the naïve model needs at least 2 months of history. Before that, only judgment or an analog can forecast.' },
      { color: DPV.forecast, title: 'Like-item curve', body: `${sL ? `WMAPE <b>${pct(sL.wmape)}</b>, bias <b>${sL.bias >= 0 ? '+' : ''}${pct(sL.bias)}</b>` : '—'}. Level <b>${fmt(li.scale, 1)}</b>/mo ${rescale && k > 0 ? `re-anchored to the ${k} known month${k === 1 ? '' : 's'}` : 'from the launch estimate'}. ${better ? `<b>${better}</b> here.` : ''}` },
      { color: DPV.muted, title: 'What the engine does with a full year', body: `The engine’s best fit for E-KIT @ DC-SOUTH is <b>${ekit.chosen}</b>: a flat <b>${fmt(ekit.forecast[0], 1)}</b>/mo for Y4 (grey dotted), though the ramp has not obviously finished.` },
      { color: DPV.promo, title: 'Promo lift in Y4', body: `<b>${months.size}</b> promo month${months.size === 1 ? '' : 's'} at $${discount} off add <b>${fmt(liftTot, 0)}</b> units to a baseline of ${fmt(baseTot, 0)} (+${pct(liftTot / baseTot)}). Coefficients: promo <b>+${fmt(sc.coef.promo, 1)}</b> units, price <b>${fmt(sc.coef.price, 2)}</b> units per $.` },
    ]);
  }

  const syncPlan = v => {
    const base = plannedMonths(run);
    months = v === 'none' ? new Set() : v === 'june' ? new Set([...base, N + 5]) : base;
  };
  $('#npi-analog').addEventListener('change', e => { analog = e.target.value; draw(); });
  $('#npi-k').addEventListener('input', e => { k = +e.target.value; draw(); });
  $('#npi-est').addEventListener('input', e => { est = +e.target.value; draw(); });
  $('#npi-disc').addEventListener('input', e => { discount = +e.target.value; draw(); });
  $('#npi-plan').addEventListener('change', e => { syncPlan(e.target.value); draw(); });
  $('#npi-rescale').addEventListener('click', () => { rescale = !rescale; $('#npi-rescale').textContent = `Re-anchor to actuals: ${rescale ? 'on' : 'off'}`; draw(); });
  canvas.addEventListener('mousemove', e => {
    const p = canvasPoint(canvas, e);
    hoverTop = p.y < 240 && geoTop ? geoTop.tAt(p.x) : null;
    hoverBot = p.y > 296 && geoBot ? geoBot.tAt(p.x) : null;
    canvas.style.cursor = hoverBot != null && FROM + hoverBot >= N ? 'pointer' : 'default';
    draw();
  });
  canvas.addEventListener('mouseleave', () => { hoverTop = hoverBot = null; draw(); });
  canvas.addEventListener('click', e => {
    const p = canvasPoint(canvas, e);
    if (p.y <= 296 || !geoBot) return;
    const t = FROM + geoBot.tAt(p.x);
    if (t < N) return;
    months = new Set(months); months.has(t) ? months.delete(t) : months.add(t);
    draw();
  });
  draw();
  return null;
}

// ── theory ──────────────────────────────────────────────────────────────────
function npiTab() {
  const f = FACTS();
  const r = s => (s ? `${pct(s.wmape)} (bias ${s.bias >= 0 ? '+' : ''}${pct(s.bias)})` : '—');
  return scroll(
    section('What the o9 Guide lists', 'Map level: the Guide names these capabilities but does not document their internals.',
      cards([
        { color: C.amber, title: 'NPI Forecasting block', body: '<b>New Product Forecasting</b> (in two versions, NPI V1 and NPI V2), <b>Product Transition</b>, <b>Product Discontinuation</b>.' },
        { color: C.teal, title: 'In the Retail flow', body: '<b>NPI Forecasting using Like-Item in HML</b> (hierarchical ML) — so a like-item approach is part of o9’s vocabulary; the Guide does not say how the like item is chosen or applied.' },
        { color: C.slate, title: 'What we do not claim', body: 'How NPI V1 and V2 differ, which attributes o9 uses, or any screen or parameter. The method below is standard practice, computed on this tool’s data.' },
      ])) +
    section('The like-item method, step by step', 'Shape from an analog, level from a plan, re-anchored as actuals arrive.',
      table(['Step', 'What you do', 'Here'], [
        ['1 · Choose the analog', 'An item (or attribute group) whose launch you expect this one to resemble: category, price band, channel, customer, season of launch.', 'E-KIT @ DC-NORTH — the same kit launched in the other DC. We treat it as the finished earlier launch; in the dataset both DCs launch the same month.'],
        ['2 · Normalise its curve', 'Divide each launch month by the analog’s average month: the profile has mean 1.', 'profile<sub>j</sub> = analog<sub>j</sub> / mean(analog)'],
        ['3 · Set the level', 'Before launch: the launch plan or an attribute-based estimate (units per store × stores).', `With a launch estimate of 50/mo and no actuals, the curve scores ${r(f.launchEstimate50)} over the whole launch year — the shape is right, the plan is optimistic.`],
        ['4 · Re-anchor', 'After k months: scale = Σ actual / Σ profile over those months; keep the shape.', `After 3 months: like-item ${r(f.like3.ekit)} vs the engine’s naïve ${r(f.naive3)} on the 9 months still to come.`],
        ['5 · Hand over', 'When the item has enough history for the stat rules (a full season for seasonal models), let best fit take over.', `With 12 months, the engine’s best fit for E-KIT is <b>${f.engineWinner}</b>.`],
      ])) +
    section('The analog is the decision', 'Same re-anchoring after 3 months, different like items — WMAPE on the remaining 9 months.',
      table(['Like item', 'Shape it lends', 'WMAPE (bias)'], [
        ['E-KIT @ DC-NORTH', 'The same adoption ramp', r(f.like3.ekit)],
        ['E-BIKE @ DC-SOUTH (first year)', 'Steady growth — but far shallower than an adoption ramp, so it under-forecasts', r(f.like3.ebike)],
        ['CITY-BIKE @ DC-SOUTH (first year)', 'A spring rise that happens to mimic the ramp, then an autumn fall the kit does not have — a passable score for the wrong reason', r(f.like3.city)],
        ['HELMET @ DC-SOUTH (first year)', 'Flat — no ramp', r(f.like3.helmet)],
        ['Engine’s naïve (no analog)', 'Flat at the last month', r(f.naive3)],
      ])) +
    section('Transitions and discontinuation', 'Standard practice for the other two NPI-block capabilities.',
      cards([
        { color: C.blue, title: 'Product transition (supersession)', body: 'A successor replaces a predecessor. Link them so the successor inherits the predecessor’s history (often scaled), and plan the <b>phase-in / phase-out</b> overlap: e.g. over a 3-month overlap the old item gets 67%, 33%, 0% of the combined forecast while the new one gets 33%, 67%, 100%.' },
        { color: C.red, title: 'Discontinuation', body: 'From the end-of-life date the forecast is cut to zero (or to run-out of stock) and the series is excluded from accuracy and best-fit so a falling tail does not distort the model choice. Demand that transfers to a successor goes to the transition, not into thin air.' },
        { color: C.green, title: 'Why not just use a trend model?', body: `A ramp saturates. Naïve under-forecasts it (bias ${f.naive3 ? pct(f.naive3.bias) : '—'} after 3 months here); a trend model fitted on the steep early months would over-forecast once it flattens.` },
      ])) +
    section('Common misconceptions', '',
      table(['Belief', 'Reality'], [
        ['“Wait for six months of data, then forecast.”', 'Supply decisions for the launch are made before then. An analog plus a launch estimate gives a usable forecast at month 0.'],
        ['“The like item’s volume is the forecast.”', 'Only its shape is borrowed; the level comes from the plan and then from actuals.'],
        ['“Any item in the same family is a good analog.”', `HELMET is in the same PARTS family as E-KIT, but its flat curve scores ${r(f.like3.helmet)} after 3 months — worse than no analog at all (naïve ${r(f.naive3)}). The kit’s own launch elsewhere scores ${r(f.like3.ekit)}.`],
        ['“Once actuals arrive, the analog is irrelevant.”', 'Re-anchoring keeps the analog’s shape for the months not yet seen; it is the shape that predicts the rest of the ramp.'],
      ]))
  );
}

function eventsTab() {
  const f = FACTS();
  const dealTotal = f.deal.reduce((a, b) => a + b, 0);
  return scroll(
    section('Promotions: baseline + lift', 'The engine’s causal model for KIDS-BIKE @ DC-NORTH, fitted on 36 months of cleansed history.',
      table(['Term', 'Coefficient', 'Reading'], [
        ['Promo (0/1)', `+${fmt(f.promoCoef, 1)} units`, 'Extra units in a promotion month, other drivers held fixed.'],
        ['Price', `${fmt(f.priceCoef, 2)} units per $`, 'A $20 discount adds about ' + fmt(-20 * f.priceCoef, 1) + ' more units. Weakly identified: price only moves in promo months and at one list-price change, so promo and price are confounded.'],
        ['Holiday, trend', 'in the model', 'Christmas gifting and a slow drift; they shape the baseline, not the lift.'],
      ]) +
      prose(`<p>With the Y4 calendar (${f.promoMonths.join(' and ')}) at $20 off, the model adds <b>${f.liftAt.map(v => fmt(v, 1)).join('</b> and <b>')}</b> units in those months — <b>${fmt(f.liftTotal, 0)}</b> over the year on a baseline of ${fmt(f.baseTotal, 0)}. With no promotions the lift is ${fmt(f.noPromoLift, 0)}; at $40 off it is ${fmt(f.deeperLift, 0)}. Reproducing the engine’s own forecast from these drivers matches it to within ${f.engineMatches.toFixed(6)} units.</p>`)) +
    section('What a planner adds to the model', 'Effects a monthly causal regression on one item does not see.',
      table(['Effect', 'What happens', 'How to plan it'], [
        ['Pre-buy / pantry loading', 'Customers bring purchases forward into the promo.', 'Lower the months before or after; net incremental volume < gross lift.'],
        ['Post-promo dip', 'Demand falls below baseline after the event.', 'Model a negative lagged promo term, or reduce the next period by hand.'],
        ['Cannibalisation', 'A promoted item steals sales from a sister item.', 'Reduce the sister item; report net category lift.'],
        ['Halo', 'Complements sell more (a bike promotion lifts helmets).', 'Add a positive effect on the complement.'],
        ['Mechanic and depth', '“Buy one get one” and 10% off do not lift alike.', 'Model lift by event type and depth, from past events of the same kind.'],
      ])) +
    section('In o9 — map level', 'What the Guide lists, and what it does not tell us.',
      cards([
        { color: C.amber, title: 'Promotional & Marketing Events', body: 'A block of its own in the Guide’s capability list, with no sub-capabilities listed and no body text.' },
        { color: C.teal, title: 'Promo Lift Insights in HML', body: 'Listed in the Retail flow. In the documented CML section, promotion appears as a driver category (promotional price, promo days, distribution coverage and similar measures) for ML forecasting and its decomposition — see <a href="#dp-cml-drivers">Drivers & Feature Engineering</a>.' },
        { color: C.slate, title: 'Not documented', body: 'How o9 models event lift outside CML, how events are entered, or how cannibalisation is handled.' },
      ])) +
    section('Deals and key accounts', 'Two more streams the Guide lists as their own blocks (map level).',
      table(['Opportunity (invented)', 'Quantity', 'Win probability', 'Expected units', 'Month'], DEALS.map(d => [d.name, String(d.qty), pct(d.p, 0), fmt(d.qty * d.p, 0), `+${d.month}`]).concat([['Pipeline total', '', '', `<b>${fmt(dealTotal, 0)}</b>`, '']])) +
      cards([
        { color: C.blue, title: 'Deal forecasting', body: `Expected volume = quantity × win probability: ${DEALS.map(d => `${d.qty} × ${d.p}`).join(' + ')} = <b>${fmt(dealTotal, 0)}</b> units. The Guide lists deal-based forecasting for CTO and non-CTO products, cycle-over-cycle change of opportunities, win-probability updates and deal forecast accuracy. Reconcile with the baseline so large deals are not counted twice.` },
        { color: C.violet, title: 'Key-account forecasting', body: 'Large customers get their own forecast stream from account plans and customer input, netted out of the statistical baseline for the rest of the market. The Guide lists the block by name only.' },
      ]))
  );
}
