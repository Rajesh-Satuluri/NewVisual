// dp/ses.js — Single Exponential Smoothing (Statistical Models).
// Canvas: a real series from the forecast engine, its one-step-ahead SES fit
// and forecast for the α you choose, plus the exponentially decaying weights
// that α puts on past months. Every number shown is computed by sim/dp.
import { createModuleShell, createIQSection } from '../../components/module-shell.js';
import { clear, drawLineChart, drawBars, drawLegend, canvasPoint, DPV, fmt, pct } from '../../components/dp-viz.js';
import { fitModel } from '../../sim/dp/models.js';
import { holdout, optimize, inSampleMse } from '../../sim/dp/backtest.js';
import { getRun, groupOf, C, cards, table, section, prose, scroll, canvasBlock, explainer, slider, select, button } from './shared.js';

const SERIES = [
  { value: 'HELMET@DC-NORTH', label: 'HELMET @ DC-NORTH — stable' },
  { value: 'CITY-BIKE@DC-NORTH', label: 'CITY-BIKE @ DC-NORTH — seasonal' },
  { value: 'E-BIKE@DC-NORTH', label: 'E-BIKE @ DC-NORTH — trending' },
];

// Numbers quoted in the prose, computed from the engine (tested in
// sim/dp/modules-g3.test.mjs). `y` is the cleansed history the engine fits.
export function FACTS(run = getRun()) {
  const y = key => run.groups.find(g => g.key === key).cleansed;
  const helmet = y('HELMET@DC-NORTH'), ebike = y('E-BIKE@DC-NORTH');
  const h = a => holdout(helmet, 'ses', { alpha: a }, 6, false).score.wmape;
  const e = a => holdout(ebike, 'ses', { alpha: a }, 6, false).score.wmape;
  const lastE = ebike.at(-1);
  return {
    helmetBestAlpha: optimize('ses', helmet).params.alpha,
    helmetLow: h(0.1), helmetHigh: h(0.9),
    ebikeBestAlpha: optimize('ses', ebike).params.alpha,
    ebikeLow: e(0.1), ebikeHigh: e(0.9),
    ebikeForecast01: fitModel('ses', ebike, { alpha: 0.1 }, 1).forecast[0],
    ebikeLast: lastE,
    weight01: [0, 1, 2].map(i => 0.1 * 0.9 ** i),
    weight08: [0, 1, 2].map(i => 0.8 * 0.2 ** i),
  };
}

export const IQ = [
  { q: 'Write the single exponential smoothing update and explain each term.',
    a: `<p><strong>The next forecast is the last forecast corrected by a share of the last error: F<sub>t+1</sub> = F<sub>t</sub> + α(A<sub>t</sub> − F<sub>t</sub>), which rearranges to F<sub>t+1</sub> = α·A<sub>t</sub> + (1 − α)·F<sub>t</sub>.</strong></p>
<ul>
<li><strong>F<sub>t</sub>:</strong> the forecast made for the period just finished.</li>
<li><strong>A<sub>t</sub> − F<sub>t</sub>:</strong> the error term, how far the last forecast missed.</li>
<li><strong>α (0 &lt; α &lt; 1):</strong> the smoothing constant, which the course also calls the learning factor: the share of each miss the model corrects.</li>
<li><strong>Why "exponential":</strong> unrolling the recursion gives every past actual a weight α(1 − α)<sup>k</sup>, which declines exponentially with its age k.</li>
</ul>
<p><strong>Example (this module: the weights on the three most recent actuals):</strong></p>
<table>
<tr><th>α</th><th>Latest</th><th>1 period ago</th><th>2 periods ago</th></tr>
<tr><td>0.1</td><td>0.10</td><td>0.09</td><td>0.081</td></tr>
<tr><td>0.8</td><td>0.80</td><td>0.16</td><td>0.032</td></tr>
</table>
<p>With α = 0.1 the weight spreads over many periods, so the forecast is smooth; with α = 0.8 almost everything rests on the last actual.</p>
<p><strong>Key takeaway:</strong> give the error-correction form first; α is "how much of the last miss you correct".</p>`,
    tip: 'Give the error-correction form first: it explains α as "how much of the last miss you correct" in one sentence.' },
  { q: 'A planner sets α = 0.9 "to be responsive". What happens, and what range is usual?',
    a: `<p><strong>With α = 0.9 the last period carries 90% of the weight, so the forecast is almost naïve: it chases noise and swings from month to month. The course says α is generally kept small, around 0.1 to 0.2, for stable forecasts; a larger α pays off only when the level genuinely moves.</strong></p>
<ul>
<li><strong>Small α:</strong> filters noise, reacts slowly to real level changes.</li>
<li><strong>Large α:</strong> reacts fast, but to noise as well as signal.</li>
<li><strong>How to set it:</strong> try a grid of α values, keep the one with the lowest one-step-ahead error, and confirm it on months held out of the fit.</li>
</ul>
<p><strong>Example (this module: WMAPE on the last 6 months held out):</strong></p>
<table>
<tr><th>Series</th><th>α = 0.1</th><th>α = 0.9</th><th>α picked by the grid search</th></tr>
<tr><td>HELMET @ DC-NORTH (stable)</td><td>7.1%</td><td>11.7%</td><td>0.1</td></tr>
<tr><td>E-BIKE @ DC-NORTH (trending)</td><td>25.2%</td><td>8.5%</td><td>0.6</td></tr>
</table>
<p>On the stable series a high α is clearly worse. On the trending series a high α wins, but that is a warning sign, not a success: SES forecasts a flat line whatever α is, and the real fix is a model with a trend term.</p>
<p><strong>Key takeaway:</strong> small α for noisy, stable demand; if the best α is large, check for a trend the model is missing.</p>`,
    tip: 'Tie α to noise vs signal: small α filters noise, large α tracks real level shifts.' },
  { q: 'Why does SES lag behind a trend, and what do you use instead?',
    a: `<p><strong>SES has only a level. Its forecast for every future period is the current level, which is a weighted average of the past, so on rising demand it always sits below the latest actuals: a systematic under-forecast, not random error. Use double exponential smoothing (Holt), which adds a trend, or Holt–Winters if there is seasonality too.</strong></p>
<ul>
<li><strong>Flat forecast:</strong> SES projects one number for every future period.</li>
<li><strong>Bias:</strong> on a trend, errors are consistently one-sided, which a tracking signal would flag.</li>
<li><strong>Raising α does not fix it:</strong> it shrinks the lag but the forecast is still flat.</li>
<li><strong>The fix:</strong> Holt adds a trend with its own constant β; Holt–Winters adds a seasonal component with γ.</li>
</ul>
<p><strong>Example (this module, E-BIKE @ DC-NORTH):</strong> the history ends at <strong>116</strong> a month and is still rising, but SES with α = 0.1 forecasts <strong>97.5</strong> for every future month.</p>
<p><strong>Key takeaway:</strong> a level-only model on trending data produces consistent under-forecasting; add a trend term.</p>`,
    tip: 'Mention bias: a level-only model on trending data produces consistent under-forecasting, not random error.' },
];

export function mount(container) {
  container.innerHTML = createModuleShell({
    tag: 'Demand Planning · Statistical Models',
    title: 'Single Exponential Smoothing',
    subtitle: 'Single exponential smoothing forecasts the next period as the last forecast plus a share α of the last error. Every past month still counts, with weights that decay exponentially with age — so one number, α, trades stability against responsiveness.',
    tabs: [
      { id: 'live', label: '📉 Tune α on real data' },
      { id: 'math', label: '🧮 The formula & weights', content: mathTab() },
      { id: 'use', label: '🧭 When SES is enough', content: useTab() },
      { id: 'iq', label: '🎯 Interview Q&A' },
    ],
  });
  container.querySelector('#tab-iq').innerHTML = createIQSection(IQ);
  return buildCanvas(container);
}

function buildCanvas(container) {
  const tab = container.querySelector('#tab-live');
  tab.innerHTML = canvasBlock({
    id: 'ses',
    height: 460,
    caption: 'The white line is a real monthly history from the forecast engine (outliers already cleansed). The dashed violet line is SES fitted <b>one step ahead</b> — each point uses only the months before it — and the teal line is the forecast for the next 12 months. The bars below are the weights the forecast gives to the last 12 months. Drag <b>α</b> and watch both react.',
    controls: select('ses-series', 'Series', SERIES, SERIES[0].value) + slider('ses-alpha', 'α =', 0.05, 0.95, 0.05, 0.3),
    controls2: button('ses-best', '🎯 Use the best α (lowest in-sample error)') + button('ses-low', 'α = 0.1 (stable)') + button('ses-high', 'α = 0.9 (responsive)'),
  }) + explainer(`
    <h3>What you're watching</h3>
    <p>SES keeps one number, the <strong>level</strong>. Each month it moves the level toward the new actual by a share α of the gap: <code>level = α·actual + (1 − α)·level</code>. The forecast for <em>every</em> future month is that level, so the teal line is flat.</p>
    <p>With a <strong>small α</strong> the weights are spread over many months: the fit is smooth and slow. With a <strong>large α</strong> nearly all the weight sits on the last month: the fit copies the data a month late (almost a naïve forecast). The holdout score in the cards is honest: the model is refit on all but the last 6 months and scored on those 6 hidden months.</p>`);

  const canvas = tab.querySelector('#ses-canvas');
  const ctx = canvas.getContext('2d');
  const run = getRun();
  const N = run.history;
  let key = SERIES[0].value, alpha = 0.3, hover = null, geo = null;
  const $ = s => tab.querySelector(s);

  function draw() {
    const y = groupOf(key).cleansed;
    const m = fitModel('ses', y, { alpha }, run.horizon);
    clear(ctx);
    drawLegend(ctx, 56, 16, [
      { label: 'Actual (cleansed)', color: DPV.actual }, { label: 'SES fitted, one step ahead', color: DPV.fitted, dash: [4, 3] },
      { label: 'Forecast', color: DPV.forecast },
    ]);
    geo = drawLineChart(ctx, { x: 56, y: 34, w: 744, h: 220 }, {
      labels: run.labels,
      series: [
        { values: y, color: DPV.actual, width: 1.6 },
        { values: m.fitted, color: DPV.fitted, dash: [4, 3], width: 1.6 },
        { values: m.forecast, from: N, color: DPV.forecast, width: 2.4 },
      ],
      windows: [{ from: N, to: N + run.horizon - 1, label: 'forecast', color: DPV.forecast }],
      cursor: hover,
    });
    ctx.fillStyle = DPV.muted; ctx.font = '10px system-ui'; ctx.textAlign = 'left';
    ctx.fillText(`Weight on each past month for α = ${alpha.toFixed(2)} (t−1 is the latest month)`, 56, 292);
    const w = m.state.weights;
    drawBars(ctx, { x: 56, y: 304, w: 744, h: 120 }, {
      labels: w.map((_, i) => `t−${i + 1}`), values: w, yMin: 0, yMax: Math.max(0.3, alpha),
      valueFmt: v => pct(v, 0), yFmt: v => pct(v, 0), colorOf: (_, i) => (i === 0 ? C.amber : C.violet),
    });
    const hs = holdout(y, 'ses', { alpha }, 6, false).score;
    const best = optimize('ses', y);
    const mse = inSampleMse(y, m.fitted);
    $('#ses-alpha-val').textContent = alpha.toFixed(2);
    $('#ses-status').textContent = hover == null
      ? `Forecast for every future month: ${fmt(m.forecast[0], 1)} · hover the chart to read values`
      : `${run.labels[hover]} · ${hover < N ? `actual ${fmt(y[hover])} · fitted ${fmt(m.fitted[hover], 1)}` : `forecast ${fmt(m.forecast[0], 1)}`}`;
    const top3 = w.slice(0, 3).reduce((a, b) => a + b, 0);
    $('#ses-ledger').innerHTML = cards([
      { color: C.amber, title: 'Weight on the last 3 months', body: `<b>${pct(top3, 0)}</b> of the forecast comes from the last three months at α = ${alpha.toFixed(2)}.` },
      { color: C.violet, title: 'In-sample error (RMSE)', body: `<b>${fmt(Math.sqrt(mse), 1)}</b> units per month on the one-step-ahead fit. The best α by this measure is <b>${best.params.alpha.toFixed(1)}</b>.` },
      { color: C.teal, title: 'Holdout WMAPE (last 6 months hidden)', body: `<b>${pct(hs.wmape)}</b> error, bias <b>${hs.bias >= 0 ? '+' : ''}${pct(hs.bias)}</b> (${hs.bias >= 0 ? 'over' : 'under'}-forecast).` },
    ]);
  }

  const setAlpha = a => { alpha = Math.round(a * 100) / 100; $('#ses-alpha').value = alpha; draw(); };
  $('#ses-alpha').addEventListener('input', e => setAlpha(+e.target.value));
  $('#ses-series').addEventListener('change', e => { key = e.target.value; draw(); });
  $('#ses-best').addEventListener('click', () => setAlpha(optimize('ses', groupOf(key).cleansed).params.alpha));
  $('#ses-low').addEventListener('click', () => setAlpha(0.1));
  $('#ses-high').addEventListener('click', () => setAlpha(0.9));
  canvas.addEventListener('mousemove', e => { if (!geo) return; const p = canvasPoint(canvas, e); hover = p.y < 260 ? geo.tAt(p.x) : null; draw(); });
  canvas.addEventListener('mouseleave', () => { hover = null; draw(); });
  draw();
  return null;
}

function mathTab() {
  const f = FACTS();
  const w = (a, k) => pct(a * (1 - a) ** k, 1);
  return scroll(
    section('The update — error correction', 'Two equivalent ways to write the same model.',
      table(['Form', 'Equation', 'Reading'], [
        ['Error correction', 'F<sub>t+1</sub> = F<sub>t</sub> + α (A<sub>t</sub> − F<sub>t</sub>)', 'Next forecast = last forecast + α × last error. α is the <em>learning factor</em>.'],
        ['Weighted average', 'F<sub>t+1</sub> = α A<sub>t</sub> + (1 − α) F<sub>t</sub>', 'A blend of the newest actual and the old forecast.'],
        ['Unrolled', 'F<sub>t+1</sub> = Σ<sub>k≥0</sub> α (1 − α)<sup>k</sup> A<sub>t−k</sub>', 'Every past actual counts, with a weight that decays exponentially with age k.'],
      ])) +
    section('What α does to the weights', 'Weight on the latest month (t−1), the one before (t−2), and t−3. Weights always sum to 1 over the whole history.',
      table(['α', 't−1', 't−2', 't−3', 'Behaviour'], [
        ['0.1', w(0.1, 0), w(0.1, 1), w(0.1, 2), 'Stable: memory spread over many months; slow to react.'],
        ['0.2', w(0.2, 0), w(0.2, 1), w(0.2, 2), 'The usual planning range (0.1–0.2).'],
        ['0.5', w(0.5, 0), w(0.5, 1), w(0.5, 2), 'Half the weight on last month.'],
        ['0.8', w(0.8, 0), w(0.8, 1), w(0.8, 2), 'Responsive: close to a naïve forecast; chases noise.'],
      ])) +
    section('Worked example', 'Start with a forecast of 100. Actual demand comes in at 120. α = 0.2.',
      prose(`<p>Error = 120 − 100 = <b>+20</b>. The model learns α × error = 0.2 × 20 = <b>4</b>, so the next forecast is <b>104</b>. If the next actual is 104 there is no error and the forecast stays put; if it is 90, the error is −14 and the forecast drops by 2.8 to <b>101.2</b>.</p>
      <p>Initial value: the engine starts the level at the first actual, and the first fitted value is only available from month 2 — a forecast can never use the month it is forecasting.</p>`)) +
    section('Choosing α from data', 'Two different questions, two different scores.',
      cards([
        { color: C.violet, title: 'In-sample fit', body: `Try every α on a grid and keep the one with the lowest one-step-ahead error. On HELMET @ DC-NORTH the engine picks <b>α = ${f.helmetBestAlpha.toFixed(1)}</b> — the series is stable, so heavy smoothing wins.` },
        { color: C.teal, title: 'Out-of-sample test', body: `Hide the last 6 months, fit, and score the forecast on what was hidden. HELMET: α = 0.1 scores <b>${pct(f.helmetLow)}</b> WMAPE, α = 0.9 scores <b>${pct(f.helmetHigh)}</b>.` },
      ]))
  );
}

function useTab() {
  const f = FACTS();
  return scroll(
    section('When single smoothing is enough', 'SES assumes demand wanders around a level with no trend and no season.',
      cards([
        { color: C.green, title: 'Good fit', body: 'Stable, mature items with noise but no trend or season — accessories, consumables, spare parts with regular demand.' },
        { color: C.red, title: 'Trend', body: `SES under-forecasts rising demand. E-BIKE @ DC-NORTH ends its history at <b>${fmt(f.ebikeLast)}</b> a month, but SES with α = 0.1 forecasts <b>${fmt(f.ebikeForecast01)}</b>. Use double exponential (Holt).` },
        { color: C.amber, title: 'Season', body: 'SES treats the summer peak as a level shift and then lags it. Use triple exponential (Holt–Winters) or a seasonal naïve baseline.' },
        { color: C.blue, title: 'Intermittent', body: 'Many zero months drag the level toward zero between orders. Croston-style methods smooth the size and the interval separately.' },
      ])) +
    section('Common misconceptions', '',
      table(['Belief', 'Reality'], [
        ['A higher α is more accurate because it is more responsive.', `Only if the level genuinely moves. On the stable HELMET series α = 0.9 scores ${pct(f.helmetHigh)} vs ${pct(f.helmetLow)} for α = 0.1.`],
        ['A high α fixes a trend.', `It shrinks the lag but never removes it: the forecast is still flat. On E-BIKE the best α is ${f.ebikeBestAlpha.toFixed(1)}, a sign the model is missing a trend term.`],
        ['SES only uses the last few months.', 'It uses all of them; old months just get small weights.'],
        ['The forecast should go up and down like the history.', 'An SES forecast is one flat line: every future month gets the current level.'],
      ])) +
    section('In o9', '',
      prose('<p>Exponential smoothing models are a standard part of the statistical model library a best-fit run chooses from. In this tool\'s engine, which ones are candidates for a series depends on its segment (stable, trending, seasonal, intermittent); the o9 DP Product Guide names Segmentation, rules-based statistical forecasting and Best Fit but does not document which models each segment gets. See <a href="#dp-best-fit">Best-Fit Model Selection</a> and <a href="#dp-segmentation">Segmentation</a>.</p>'))
  );
}
