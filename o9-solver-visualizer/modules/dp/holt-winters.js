// dp/holt-winters.js — Triple Exponential Smoothing / Holt–Winters.
// Canvas: a real seasonal series with the Holt–Winters fit and forecast on
// top, and the three smoothed components — level, trend, seasonal index —
// stacked underneath on a shared time axis. α, β, γ and additive vs
// multiplicative are live; every number comes from sim/dp/models.js.
import { createModuleShell, createIQSection } from '../../components/module-shell.js';
import { clear, drawLineChart, drawLegend, canvasPoint, DPV, fmt, pct } from '../../components/dp-viz.js';
import { fitModel } from '../../sim/dp/models.js';
import { holdout, optimize } from '../../sim/dp/backtest.js';
import { BIKE_SEASON } from '../../sim/dp/series.js';
import { getRun, groupOf, C, cards, table, section, prose, scroll, canvasBlock, explainer, slider, select, button } from './shared.js';

const SERIES = [
  { value: 'CITY-BIKE@DC-NORTH', label: 'CITY-BIKE @ DC-NORTH — seasonal' },
  { value: 'CITY-BIKE@DC-SOUTH', label: 'CITY-BIKE @ DC-SOUTH — seasonal' },
  { value: 'E-BIKE@DC-NORTH', label: 'E-BIKE @ DC-NORTH — trend, no season' },
  { value: 'HELMET@DC-NORTH', label: 'HELMET @ DC-NORTH — stable' },
];
const KINDS = [{ value: 'multiplicative', label: 'Multiplicative (season × level)' }, { value: 'additive', label: 'Additive (season + level)' }];
const modelOf = kind => (kind === 'multiplicative' ? 'holtWintersMult' : 'holtWinters');
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const P0 = { alpha: 0.3, beta: 0.1, gamma: 0.2 };

/** The latest seasonal index for each calendar month (Jan … Dec) of a fit. */
export function lastSeason(fit) {
  const s = fit.state.season, m = fit.state.m, n = s.length;
  return Array.from({ length: m }, (_, k) => s[n - m + ((k - (n - m)) % m + m) % m]);
}

export function FACTS(run = getRun()) {
  const y = key => run.groups.find(g => g.key === key).cleansed;
  const north = y('CITY-BIKE@DC-NORTH'), south = y('CITY-BIKE@DC-SOUTH');
  const ho = (s, m, p = P0) => holdout(s, m, p, 6, false).score.wmape;
  const mult = fitModel('holtWintersMult', south, P0, 12), add = fitModel('holtWinters', south, P0, 12);
  const ms = lastSeason(mult), as = lastSeason(add);
  return {
    north: { add: ho(north, 'holtWinters'), mult: ho(north, 'holtWintersMult'), holt: ho(north, 'holt', { alpha: 0.3, beta: 0.1 }), ses: ho(north, 'ses', { alpha: 0.3 }), snaive: ho(north, 'seasonalNaive', {}) },
    south: { add: ho(south, 'holtWinters'), mult: ho(south, 'holtWintersMult'), holt: ho(south, 'holt', { alpha: 0.3, beta: 0.1 }), snaive: ho(south, 'seasonalNaive', {}) },
    southJulMult: ms[6], southJanMult: ms[0], southJulAdd: as[6], southJanAdd: as[0],
    trueJul: BIKE_SEASON[6], trueJan: BIKE_SEASON[0],
    bestMult: optimize('holtWintersMult', south).params,
    minLength: 2 * 12 + 2,
  };
}

export const IQ = [
  { q: 'Write the Holt–Winters (triple exponential smoothing) equations for multiplicative seasonality.',
    a: `<p><strong>Holt–Winters keeps three smoothed components, level, trend and season, each with its own constant (α, β, γ). The structure is: deseasonalise the actual, smooth level and trend, then reseasonalise the forecast.</strong></p>
<ul>
<li><strong>Level:</strong> <code>ℓ<sub>t</sub> = α·(A<sub>t</sub> ÷ s<sub>t−m</sub>) + (1 − α)(ℓ<sub>t−1</sub> + b<sub>t−1</sub>)</code>: the actual is deseasonalised before blending.</li>
<li><strong>Trend:</strong> <code>b<sub>t</sub> = β(ℓ<sub>t</sub> − ℓ<sub>t−1</sub>) + (1 − β)·b<sub>t−1</sub></code>.</li>
<li><strong>Season:</strong> <code>s<sub>t</sub> = γ·(A<sub>t</sub> ÷ ℓ<sub>t</sub>) + (1 − γ)·s<sub>t−m</sub></code>.</li>
<li><strong>Forecast:</strong> <code>F<sub>t+h</sub> = (ℓ<sub>t</sub> + h·b<sub>t</sub>) × s<sub>t+h−m</sub></code>.</li>
<li><strong>m:</strong> the season length, 12 for monthly data. For additive seasonality, replace ÷ and × by − and +.</li>
</ul>
<p><strong>Example (this module, CITY-BIKE @ DC-SOUTH):</strong> the engine's grid search picks α = <strong>0.1</strong>, β = <strong>0.05</strong>, γ = <strong>0.1</strong>: a slow level and a slow trend on a series whose seasonal shape is stable. Fitted with the module's standard constants (α 0.3, β 0.1, γ 0.2), the July index is <strong>1.52</strong> and January <strong>0.51</strong>; the shape used to generate the data has July at 1.50 and January at 0.55, so the model has recovered it.</p>
<p><strong>Key takeaway:</strong> deseasonalise, smooth, reseasonalise; three equations update the state and one produces the forecast.</p>`,
    tip: 'Say "deseasonalise, smooth, reseasonalise": it shows you understand the structure, not just the formulas.' },
  { q: 'Additive or multiplicative seasonality — how do you decide?',
    a: `<p><strong>Look at whether the seasonal swing grows with the level. If the peak adds about the same number of units whatever the level, the season is additive; if it adds about the same percentage, so the swing grows in units as the business grows, it is multiplicative. Then backtest both.</strong></p>
<table>
<tr><th></th><th>Additive</th><th>Multiplicative</th></tr>
<tr><td>Seasonal effect</td><td>Fixed units (e.g. July +73)</td><td>Fixed ratio (e.g. July × 1.52)</td></tr>
<tr><td>As the level grows</td><td>The swing stays the same size</td><td>The swing grows with the level</td></tr>
<tr><td>Typical for</td><td>Stable, flat series</td><td>Growing consumer and retail series</td></tr>
</table>
<p><strong>Example (this module, CITY-BIKE: WMAPE on the last 6 months held out, same constants α 0.3, β 0.1, γ 0.2):</strong></p>
<table>
<tr><th>Model</th><th>DC-NORTH</th><th>DC-SOUTH</th></tr>
<tr><td>Single exponential</td><td>26.8%</td><td>—</td></tr>
<tr><td>Holt (trend, no season)</td><td>29.4%</td><td>31.9%</td></tr>
<tr><td>Holt–Winters additive</td><td>11.2%</td><td>8.7%</td></tr>
<tr><td>Holt–Winters multiplicative</td><td>9.5%</td><td>4.6%</td></tr>
<tr><td>Seasonal naïve</td><td>8.0%</td><td>9.6%</td></tr>
</table>
<p>Multiplicative beats additive at both DCs. At DC-SOUTH it is the clear winner; at DC-NORTH the simple seasonal naïve scores best, a reminder that the sophisticated model is not automatically the winner.</p>
<p><strong>Key takeaway:</strong> the visual test (does the amplitude grow?) plus the empirical test (backtest both, and the seasonal naïve baseline).</p>`,
    tip: 'Give the visual test (does the amplitude grow?) and the empirical test (backtest both).' },
  { q: 'How much history does Holt–Winters need, and what happens with less?',
    a: `<p><strong>At least two full seasons, 24 months for monthly data, plus a little more. The model has to separate season from trend: the usual start-up takes the initial level and seasonal indices from the first season and the initial trend from the change between the first two.</strong></p>
<ul>
<li><strong>Why two seasons:</strong> with one season, a high July could be season or trend; the second season tells them apart.</li>
<li><strong>With less history:</strong> the indices are either impossible to estimate or so noisy that the model mistakes noise for season and repeats it every year.</li>
<li><strong>What to do instead:</strong> use simple models (naïve, moving average, SES, Holt), or borrow a seasonal profile from a similar item or from a higher level of the hierarchy and apply it to the new item's level.</li>
</ul>
<p><strong>Example (this module's engine):</strong> Holt–Winters needs <strong>26</strong> months before it is even a candidate. E-KIT, with 12 months, does not qualify, and best fit picks naïve for it.</p>
<p><strong>Key takeaway:</strong> two seasons plus a little; with less, use simple models or borrow seasonality from a parent or analogue.</p>`,
    tip: 'Mention borrowing seasonality from a parent or analogue: a practical answer for short histories.' },
];

export function mount(container) {
  container.innerHTML = createModuleShell({
    tag: 'Demand Planning · Statistical Models',
    title: 'Triple Exponential (Seasonality)',
    subtitle: 'Holt–Winters adds a third smoothed component — a seasonal index for each month of the year — to level and trend. It deseasonalises each actual, updates level and trend, and puts the season back on the forecast.',
    tabs: [
      { id: 'live', label: '🌊 Three components, live' },
      { id: 'math', label: '🧮 Equations & start-up', content: mathTab() },
      { id: 'kinds', label: '➕✖️ Additive vs multiplicative', content: kindsTab() },
      { id: 'iq', label: '🎯 Interview Q&A' },
    ],
  });
  container.querySelector('#tab-iq').innerHTML = createIQSection(IQ);
  return buildCanvas(container);
}

function buildCanvas(container) {
  const tab = container.querySelector('#tab-live');
  tab.innerHTML = canvasBlock({
    id: 'hw',
    height: 580,
    caption: 'Top: a real monthly history from the engine (white), the Holt–Winters one-step-ahead fit (dashed violet, available from month 13 because the first year is used to start the model) and the 12-month forecast (teal). Below, on the same time axis, the three components the model smooths: the <b>level</b> ℓ (amber), the <b>trend</b> b per month (pink) and the <b>seasonal index</b> s (blue; a ratio around 1 for multiplicative, units around 0 for additive). Drag α, β, γ or switch the seasonality type.',
    controls: select('hw-series', 'Series', SERIES, SERIES[0].value) + select('hw-kind', 'Seasonality', KINDS, 'multiplicative'),
    controls2: slider('hw-alpha', 'α =', 0.05, 0.95, 0.05, 0.3) + slider('hw-beta', 'β =', 0.05, 0.5, 0.05, 0.1) + slider('hw-gamma', 'γ =', 0.05, 0.95, 0.05, 0.2) + button('hw-best', '🎯 Best α, β, γ'),
  }) + explainer(`
    <h3>What you're watching</h3>
    <p>Each month the model divides the actual by last year's index for that month (multiplicative) to get a <strong>deseasonalised</strong> value, smooths it into the level and trend exactly like Holt, then updates that month's index with weight γ. The forecast is level + h × trend, multiplied by the month's index.</p>
    <p>A small <strong>γ</strong> keeps the seasonal shape stable year to year; a large γ lets one unusual summer reshape next year's forecast. On E-BIKE and HELMET there is no real season, so the indices just absorb noise — and the forecast gets wigglier, not better. Switch to <strong>additive</strong> on CITY-BIKE: the index becomes a fixed number of units, which under-states the peak as the level grows.</p>
    <p><strong>Interview angle:</strong> name the three components and their constants, then the additive-vs-multiplicative test: does the seasonal swing grow with the level?</p>`);

  const canvas = tab.querySelector('#hw-canvas');
  const ctx = canvas.getContext('2d');
  const run = getRun();
  const N = run.history, H = run.horizon;
  const $ = s => tab.querySelector(s);
  let key = SERIES[0].value, kind = 'multiplicative', p = { ...P0 }, hover = null, geo = null;

  const label = (txt, y) => { ctx.fillStyle = DPV.muted; ctx.font = '10px system-ui'; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic'; ctx.fillText(txt, 56, y); };

  function draw() {
    const y = groupOf(key).cleansed;
    const name = modelOf(kind), mult = kind === 'multiplicative';
    const m = fitModel(name, y, p, H);
    const { level, trend, season } = m.state;
    const fSeason = Array.from({ length: H }, (_, i) => season[N - 12 + (i % 12)]);
    clear(ctx);
    drawLegend(ctx, 56, 14, [
      { label: 'Actual', color: DPV.actual }, { label: 'Holt–Winters fit', color: DPV.fitted, dash: [4, 3] }, { label: 'Forecast', color: DPV.forecast },
      { label: 'Level', color: C.amber }, { label: 'Trend', color: C.pink }, { label: 'Seasonal index', color: C.blue },
    ]);
    geo = drawLineChart(ctx, { x: 56, y: 30, w: 744, h: 180 }, {
      labels: run.labels,
      series: [
        { values: y, color: DPV.actual, width: 1.5 },
        { values: m.fitted, color: DPV.fitted, dash: [4, 3], width: 1.4 },
        { values: m.forecast, from: N, color: DPV.forecast, width: 2.4 },
      ],
      windows: [{ from: 0, to: 11, color: '#64748B', label: 'start-up year' }, { from: N, to: N + H - 1, label: 'forecast', color: DPV.forecast }],
      cursor: hover,
    });
    label('Level ℓ_t (deseasonalised demand)', 244);
    drawLineChart(ctx, { x: 56, y: 252, w: 744, h: 70 }, {
      labels: run.labels, ticks: 3,
      series: [{ values: level, color: C.amber, width: 1.8 }, { values: Array(H).fill(level.at(-1)), from: N, color: C.amber, dash: [4, 3], width: 1.2 }],
      windows: [{ from: N, to: N + H - 1, color: DPV.forecast }], cursor: hover,
    });
    label('Trend b_t (units per month)', 352);
    drawLineChart(ctx, { x: 56, y: 360, w: 744, h: 56 }, {
      labels: run.labels, ticks: 2,
      series: [{ values: trend, color: C.pink, width: 1.8 }, { values: Array(H).fill(trend.at(-1)), from: N, color: C.pink, dash: [4, 3], width: 1.2 }],
      windows: [{ from: N, to: N + H - 1, color: DPV.forecast }], cursor: hover,
    });
    label(mult ? 'Seasonal index s_t (× level; 1.0 = an average month)' : 'Seasonal index s_t (+ units on top of the level)', 446);
    drawLineChart(ctx, { x: 56, y: 454, w: 744, h: 92 }, {
      labels: run.labels, ticks: 4,
      series: [{ values: season, color: C.blue, width: 1.8, dots: true, dotR: 1.6 }, { values: fSeason, from: N, color: C.blue, dash: [4, 3], width: 1.4 }],
      windows: [{ from: N, to: N + H - 1, color: DPV.forecast }], cursor: hover,
      yMin: mult ? 0 : undefined, yFmt: v => (mult ? v.toFixed(1) : fmt(v)),
    });

    const sc = holdout(y, name, p, 6, false).score;
    const other = holdout(y, modelOf(mult ? 'additive' : 'multiplicative'), p, 6, false).score;
    const holtS = holdout(y, 'holt', { alpha: p.alpha, beta: p.beta }, 6, false).score;
    const snS = holdout(y, 'seasonalNaive', {}, 6, false).score;
    const ls = lastSeason(m);
    const peak = ls.indexOf(Math.max(...ls)), low = ls.indexOf(Math.min(...ls));
    for (const k of ['alpha', 'beta', 'gamma']) $(`#hw-${k}-val`).textContent = p[k].toFixed(2);
    $('#hw-status').textContent = hover == null
      ? `Peak month ${MONTHS[peak]} (${mult ? `index ${ls[peak].toFixed(2)}` : `${ls[peak] >= 0 ? '+' : ''}${fmt(ls[peak])} units`}), low ${MONTHS[low]} · hover the charts to read every component`
      : hover < N
        ? `${run.labels[hover]} · actual ${fmt(y[hover])}${m.fitted[hover] != null ? ` · fit ${fmt(m.fitted[hover], 1)}` : ''} · level ${level[hover] == null ? '—' : fmt(level[hover], 1)} · trend ${trend[hover] == null ? '—' : fmt(trend[hover], 2)} · index ${mult ? season[hover].toFixed(2) : fmt(season[hover], 1)}`
        : `${run.labels[hover]} · (${fmt(level.at(-1), 1)} + ${hover - N + 1} × ${fmt(trend.at(-1), 2)}) ${mult ? '×' : '+'} ${mult ? fSeason[hover - N].toFixed(2) : fmt(fSeason[hover - N], 1)} = ${fmt(m.forecast[hover - N], 1)}`;
    $('#hw-ledger').innerHTML = cards([
      { color: C.teal, title: `Holdout — ${kind} (last 6 months hidden)`, body: `WMAPE <b>${pct(sc.wmape)}</b>, bias <b>${sc.bias >= 0 ? '+' : ''}${pct(sc.bias)}</b>. The ${mult ? 'additive' : 'multiplicative'} version with the same constants: <b>${pct(other.wmape)}</b>.` },
      { color: C.slate, title: 'Baselines on the same holdout', body: `Holt (no season): <b>${pct(holtS.wmape)}</b> · seasonal naïve: <b>${pct(snS.wmape)}</b>. A seasonal model must beat the seasonal naïve to earn its place.` },
      { color: C.blue, title: 'Seasonal shape it learnt', body: mult ? `${MONTHS[peak]} sells <b>${pct(ls[peak] - 1, 0)}</b> above the level, ${MONTHS[low]} <b>${pct(1 - ls[low], 0)}</b> below.` : `${MONTHS[peak]} adds <b>${fmt(ls[peak])}</b> units, ${MONTHS[low]} takes away <b>${fmt(-ls[low])}</b> — fixed amounts, whatever the level.` },
    ]);
  }

  const setP = (k, v) => { p = { ...p, [k]: Math.round(v * 100) / 100 }; $(`#hw-${k}`).value = p[k]; };
  for (const k of ['alpha', 'beta', 'gamma']) $(`#hw-${k}`).addEventListener('input', e => { setP(k, +e.target.value); draw(); });
  $('#hw-series').addEventListener('change', e => { key = e.target.value; draw(); });
  $('#hw-kind').addEventListener('change', e => { kind = e.target.value; draw(); });
  $('#hw-best').addEventListener('click', () => { const b = optimize(modelOf(kind), groupOf(key).cleansed).params; setP('alpha', b.alpha); setP('beta', b.beta); setP('gamma', b.gamma); draw(); });
  canvas.addEventListener('mousemove', e => { if (!geo) return; const pt = canvasPoint(canvas, e); hover = pt.y < 560 ? geo.tAt(pt.x) : null; draw(); });
  canvas.addEventListener('mouseleave', () => { hover = null; draw(); });
  draw();
  return null;
}

function mathTab() {
  const f = FACTS();
  return scroll(
    section('Four equations', 'Multiplicative form; additive replaces ÷ and × with − and +.',
      table(['Equation', 'Multiplicative', 'Additive', 'Reading'], [
        ['Level', 'ℓ<sub>t</sub> = α·A<sub>t</sub>/s<sub>t−m</sub> + (1 − α)(ℓ<sub>t−1</sub> + b<sub>t−1</sub>)', 'ℓ<sub>t</sub> = α(A<sub>t</sub> − s<sub>t−m</sub>) + (1 − α)(ℓ<sub>t−1</sub> + b<sub>t−1</sub>)', 'Deseasonalise the actual, then blend as in Holt.'],
        ['Trend', 'b<sub>t</sub> = β(ℓ<sub>t</sub> − ℓ<sub>t−1</sub>) + (1 − β)b<sub>t−1</sub>', 'same', 'Exactly Holt\'s trend update.'],
        ['Season', 's<sub>t</sub> = γ·A<sub>t</sub>/ℓ<sub>t</sub> + (1 − γ)s<sub>t−m</sub>', 's<sub>t</sub> = γ(A<sub>t</sub> − ℓ<sub>t</sub>) + (1 − γ)s<sub>t−m</sub>', 'Blend this year\'s ratio (or gap) with last year\'s index for the same month.'],
        ['Forecast', 'F<sub>t+h</sub> = (ℓ<sub>t</sub> + h·b<sub>t</sub>)·s<sub>t+h−m</sub>', 'F<sub>t+h</sub> = ℓ<sub>t</sub> + h·b<sub>t</sub> + s<sub>t+h−m</sub>', 'Project level and trend, put the season back on.'],
      ])) +
    section('The three constants', '',
      table(['Constant', 'Controls', 'Typical', 'Too high'], [
        ['α', 'Level responsiveness', '0.1–0.3', 'The level chases noise.'],
        ['β', 'Trend responsiveness', '0.05–0.2', 'Noise becomes slope, multiplied by h.'],
        ['γ', 'How fast the seasonal shape changes', '0.1–0.3', 'One unusual year rewrites next year\'s shape.'],
      ]) +
      prose(`<p>Tuned on CITY-BIKE @ DC-SOUTH (multiplicative), the engine's grid search picks α = ${f.bestMult.alpha}, β = ${f.bestMult.beta}, γ = ${f.bestMult.gamma}: a slow level and a slow trend on a series whose shape is stable.</p>`)) +
    section('Season length and start-up', 'The model cannot begin until it has seen the season.',
      cards([
        { color: C.blue, title: 'Season length m', body: 'The number of periods in one cycle: 12 for monthly data with a yearly pattern, 52 for weekly, 7 for daily-with-weekday. Get m wrong and the indices average different parts of the cycle together.' },
        { color: C.amber, title: 'Start-up', body: 'The engine uses the textbook start: initial level = mean of year 1, initial trend = (mean of year 2 − mean of year 1) ÷ 12, initial indices = each year-1 month ÷ (or −) that level. So the first fitted value is month 13.' },
        { color: C.red, title: 'Minimum history', body: `Two full seasons plus a little: the engine requires <b>${f.minLength}</b> months before Holt–Winters is even a candidate. New products don't qualify.` },
      ]))
  );
}

function kindsTab() {
  const f = FACTS();
  return scroll(
    section('Additive vs multiplicative seasonality', 'Does the seasonal swing stay a fixed size, or grow with the level?',
      table(['', 'Additive', 'Multiplicative'], [
        ['Index means', 'Units added to the level (sum ≈ 0 over a year)', 'A ratio to the level (average ≈ 1 over a year)'],
        ['Peak as the business grows', 'Stays the same number of units', 'Grows in units, same % above the level'],
        ['Use when', 'Swings are roughly constant in size', 'Swings scale with volume — most growing consumer series'],
        ['Breaks when', 'The level grows a lot', 'The level is near zero (division by a tiny level)'],
      ])) +
    section('On the illustrative CITY-BIKE data', 'Same constants (α 0.3, β 0.1, γ 0.2), last 6 months hidden.',
      table(['Model', 'CITY-BIKE @ DC-NORTH', 'CITY-BIKE @ DC-SOUTH'], [
        ['Single exponential', pct(f.north.ses), '—'],
        ['Double exponential (Holt)', pct(f.north.holt), pct(f.south.holt)],
        ['Holt–Winters additive', pct(f.north.add), pct(f.south.add)],
        ['Holt–Winters multiplicative', pct(f.north.mult), pct(f.south.mult)],
        ['Seasonal naïve (baseline)', pct(f.north.snaive), pct(f.south.snaive)],
      ]) +
      prose(`<p>Ignoring the season is the costly mistake: Holt's error is several times Holt–Winters'. Multiplicative beats additive on both locations, because this data's seasonal swing scales with a rising level. And on DC-NORTH the free seasonal naïve still wins this holdout — six months is a small test, and "same month last year" is a strong baseline on a stable seasonal shape. That is why the engine chooses by a rolling-origin backtest, not one holdout.</p>`)) +
    section('Reading the indices', 'CITY-BIKE @ DC-SOUTH after the last month of history.',
      cards([
        { color: C.blue, title: 'Multiplicative', body: `July index <b>${f.southJulMult.toFixed(2)}</b>: July sells about ${pct(f.southJulMult - 1, 0)} above the deseasonalised level. January <b>${f.southJanMult.toFixed(2)}</b>. The shape used to generate this illustrative data has July at ${f.trueJul.toFixed(2)} and January at ${f.trueJan.toFixed(2)} — the model has recovered it.` },
        { color: C.violet, title: 'Additive', body: `July adds <b>${fmt(f.southJulAdd)}</b> units, January takes away <b>${fmt(-f.southJanAdd)}</b> — whatever the level. As the bike business grows, that fixed amount becomes too small.` },
      ])) +
    section('Common misconceptions', '',
      table(['Belief', 'Reality'], [
        ['Holt–Winters is always the best model for seasonal data.', 'It must still beat seasonal naïve out of sample. With a stable shape and little trend, the baseline is hard to beat.'],
        ['A higher γ adapts better to the season.', 'It adapts to <em>last year</em>. If last summer was unusual (weather, a stock-out), a high γ carries that into next year.'],
        ['Any series can use a seasonal model.', 'It needs two full seasons, and a real season. On a non-seasonal series the indices only model noise.'],
        ['Promotions every spring are seasonality.', 'Only if they recur on the same calendar. Moving events (Easter, promotions) belong in a causal driver.'],
      ])) +
    section('In o9', '',
      prose('<p>Seasonal smoothing models are a standard part of a statistical model library. In this tool\'s engine, segmentation tests each series for seasonality (a detrended autocorrelation at lag 12) and only series that pass get seasonal candidates — a common design, but the o9 DP Product Guide names Segmentation and rules-based statistical forecasting without documenting such a rule, so the product side is taught at map level. See <a href="#dp-segmentation">Segmentation</a>.</p>'))
  );
}
