// dp/holt.js — Double Exponential Smoothing / Holt (Statistical Models).
// Canvas: a real engine series with Holt's level line, its trend component
// in its own panel, and the forecast split into "level + h × trend" bars so
// the two components visibly sum to the forecast. α and β are live; the
// single-smoothing forecast with the same α is drawn for comparison.
import { createModuleShell, createIQSection } from '../../components/module-shell.js';
import { clear, drawLineChart, drawStack, drawLegend, canvasPoint, DPV, fmt, pct } from '../../components/dp-viz.js';
import { fitModel } from '../../sim/dp/models.js';
import { holdout, optimize } from '../../sim/dp/backtest.js';
import { getRun, groupOf, C, cards, table, section, prose, scroll, canvasBlock, explainer, slider, select, button } from './shared.js';

const SERIES = [
  { value: 'E-BIKE@DC-NORTH', label: 'E-BIKE @ DC-NORTH — trending' },
  { value: 'E-BIKE@DC-SOUTH', label: 'E-BIKE @ DC-SOUTH — trending' },
  { value: 'HELMET@DC-NORTH', label: 'HELMET @ DC-NORTH — stable' },
  { value: 'CITY-BIKE@DC-NORTH', label: 'CITY-BIKE @ DC-NORTH — seasonal' },
];

export function FACTS(run = getRun()) {
  const g = key => run.groups.find(x => x.key === key);
  const ebike = g('E-BIKE@DC-NORTH').cleansed, helmet = g('HELMET@DC-NORTH').cleansed;
  const ho = (y, m, p) => holdout(y, m, p, 6, false).score;
  const fit = fitModel('holt', ebike, { alpha: 0.3, beta: 0.1 }, 12);
  return {
    ebikeSes: ho(ebike, 'ses', { alpha: 0.3 }), ebikeHolt: ho(ebike, 'holt', { alpha: 0.3, beta: 0.1 }),
    helmetSes: ho(helmet, 'ses', { alpha: 0.3 }), helmetHolt: ho(helmet, 'holt', { alpha: 0.3, beta: 0.1 }),
    helmetHolt08: ho(helmet, 'holt', { alpha: 0.8, beta: 0.1 }),
    ebikeLevel: fit.state.level.at(-1), ebikeTrend: fit.state.trend.at(-1), ebikeF12: fit.forecast[11],
    ebikeSlope: g('E-BIKE@DC-NORTH').profile.trend.slope,
    ebikeBest: optimize('holt', ebike).params,
  };
}

/** One Holt update by hand — the worked example in the theory tab (tested). */
export function holtStep({ level, trend, actual, alpha, beta }) {
  const forecast = level + trend;
  const newLevel = alpha * actual + (1 - alpha) * forecast;
  const newTrend = beta * (newLevel - level) + (1 - beta) * trend;
  return { forecast, level: newLevel, trend: newTrend, next: newLevel + newTrend };
}

export const IQ = [
  { q: 'Write the double exponential smoothing (Holt) equations.',
    a: `<p><strong>Holt's method tracks two smoothed quantities, a level and a trend, and forecasts a straight line: level plus h steps of trend.</strong></p>
<ul>
<li><strong>Level:</strong> <code>ℓ<sub>t</sub> = α·A<sub>t</sub> + (1 − α)(ℓ<sub>t−1</sub> + b<sub>t−1</sub>)</code> — blends the new actual with where last period's level <em>plus trend</em> said demand would be.</li>
<li><strong>Trend:</strong> <code>b<sub>t</sub> = β(ℓ<sub>t</sub> − ℓ<sub>t−1</sub>) + (1 − β)·b<sub>t−1</sub></code> — blends the latest change in level with the old trend.</li>
<li><strong>Forecast:</strong> <code>F<sub>t+h</sub> = ℓ<sub>t</sub> + h·b<sub>t</sub></code> — h periods ahead.</li>
<li><strong>Parameters:</strong> α (level) and β (trend) are both between 0 and 1; higher means more reactive.</li>
</ul>
<p><strong>Example (one update by hand):</strong> level 100, trend 5, α = 0.3, β = 0.2, and the new actual is 112.</p>
<ul>
<li><strong>Forecast made last period:</strong> 100 + 5 = <strong>105</strong>.</li>
<li><strong>New level:</strong> 0.3 × 112 + 0.7 × 105 = <strong>107.1</strong>.</li>
<li><strong>New trend:</strong> 0.2 × (107.1 − 100) + 0.8 × 5 = <strong>5.42</strong>.</li>
<li><strong>Next forecast:</strong> 107.1 + 5.42 = <strong>112.52</strong>.</li>
</ul>
<p><strong>Why does this matter?</strong> The level update starts from ℓ + b, not ℓ. That is what removes the lag of single smoothing: the level is projected forward before it is corrected, so it no longer chases a rising series from behind.</p>
<p><strong>Key takeaway:</strong> two equations update the state, one produces the forecast, and the trend enters both the level update and the forecast.</p>`,
    tip: 'Write the three lines, then point out that the level update uses ℓ + b, not ℓ — that is what removes the lag of single smoothing.' },
  { q: 'Why does single smoothing fail on trending demand and how does Holt fix it?',
    a: `<p><strong>Single smoothing forecasts a flat line at a weighted average of the past, so on a rising series it sits below the actuals every period: a systematic bias, not random error. Holt adds a trend term so the forecast climbs with the data.</strong></p>
<p><strong>How it works:</strong></p>
<ul>
<li><strong>Single smoothing (SES):</strong> the forecast for every future month is the current level. On a trend, each new actual is above the level, so the level is always catching up.</li>
<li><strong>Holt:</strong> keeps a trend b and forecasts ℓ + h·b, so the line slopes. Each level update starts from the projected value ℓ + b, removing the lag.</li>
<li><strong>The error grows with horizon:</strong> for SES the gap widens by roughly one trend step per month ahead.</li>
</ul>
<p><strong>Example (the tool's engine, 6-month holdout, α = 0.3, β = 0.1):</strong></p>
<table>
<tr><th>Series</th><th>Model</th><th>WMAPE</th><th>Bias</th></tr>
<tr><td>E-BIKE @ DC-NORTH (trending)</td><td>Single smoothing</td><td>13.8%</td><td>−11.7% (under-forecast)</td></tr>
<tr><td>E-BIKE @ DC-NORTH (trending)</td><td>Holt</td><td>7.3%</td><td>+0.5%</td></tr>
<tr><td>HELMET @ DC-NORTH (stable)</td><td>Single smoothing</td><td>7.1%</td><td>+3.8%</td></tr>
<tr><td>HELMET @ DC-NORTH (stable)</td><td>Holt</td><td>7.3%</td><td>+4.9%</td></tr>
</table>
<p>On E-BIKE the trend term halves the error and the bias all but disappears. On HELMET there is no trend to capture, so the extra parameter adds nothing.</p>
<p><strong>When to use it:</strong> a clear trend and no seasonality. If the series is seasonal, use Holt–Winters instead; Holt would mistake the seasonal peaks for trend.</p>
<p><strong>What is the trade-off?</strong></p>
<ul>
<li><strong>More to estimate:</strong> a second parameter (β) that can overfit noise on short or stable histories.</li>
<li><strong>Straight-line extrapolation:</strong> the trend continues forever, so long horizons can overshoot. Many tools offer a damped trend that flattens over the horizon (general practice; this tool's engine does not implement it).</li>
</ul>
<p><strong>Key takeaway:</strong> SES on a trend is biased; Holt removes the bias by modelling the slope, and pays for it with one more parameter and the risk of over-extrapolating.</p>`,
    tip: 'Use the word "bias" — the failure of SES on a trend is systematic, not random. Then name the fix (a trend term) and its risk (over-extrapolation, hence damped trend).' },
  { q: 'What does α = 0.8 mean in Holt\'s method, and how would you set α and β?',
    a: `<p><strong>α = 0.8 puts 80% of the weight on the latest actual and 20% on the projected level, so the level reacts fast but also chases noise. α and β should be chosen by measured error, not by feel.</strong></p>
<p><strong>What the parameters do:</strong></p>
<ul>
<li><strong>α (level):</strong> high α follows recent actuals closely; low α averages over a longer history and is steadier.</li>
<li><strong>β (trend):</strong> the same idea for the slope. A small β (typically around 0.05–0.2) gives a stable trend; a large β lets one noisy month swing the trend.</li>
<li><strong>Why β is the riskier one:</strong> the forecast is ℓ + h·b, so any error in the trend is multiplied by the horizon.</li>
</ul>
<p><strong>How to set them:</strong></p>
<ul>
<li><strong>Search:</strong> try a grid of α and β values and keep the pair with the lowest one-step-ahead error.</li>
<li><strong>Validate:</strong> confirm the choice on a holdout the search never saw.</li>
<li><strong>Be wary of large β:</strong> prefer a stable trend unless the data clearly shifts slope.</li>
</ul>
<p><strong>Example (the tool's engine):</strong></p>
<ul>
<li><strong>Too reactive:</strong> on stable HELMET, raising α from 0.3 to 0.8 roughly doubles the holdout WMAPE, from 7.3% to 14.1%, because the level now chases month-to-month noise.</li>
<li><strong>Searched values:</strong> on trending E-BIKE, the grid search picks α = 0.4 and β = 0.2.</li>
<li><strong>Trend error compounds:</strong> with α = 0.3 and β = 0.1, E-BIKE ends at a level of 118.7 and a trend of 2.45 per month, so month 12 is forecast at about 148. A trend that is off by just 1 unit per month would move that month-12 forecast by 12 units.</li>
</ul>
<p><strong>What is the trade-off?</strong> Responsiveness versus stability. A high α or β catches real changes sooner but passes noise into the plan, and a jumpy forecast causes nervous replanning downstream.</p>
<p><strong>Key takeaway:</strong> α controls how fast the level reacts, β how fast the slope reacts; tune both on error and validate on a holdout, keeping β small because its mistakes grow with the horizon.</p>`,
    tip: 'Mention that trend errors compound over the horizon (h·b), so a β that looks fine one month ahead can be badly wrong twelve months ahead; damped trend is the usual safeguard.' },
];

export function mount(container) {
  container.innerHTML = createModuleShell({
    tag: 'Demand Planning · Statistical Models',
    title: 'Double Exponential (Trend)',
    subtitle: 'Holt\'s method adds a second smoothed quantity — the trend — to single smoothing. The forecast is the current level plus h steps of trend, so it can climb or fall instead of staying flat.',
    tabs: [
      { id: 'live', label: '↗️ Level + trend on real data' },
      { id: 'math', label: '🧮 The equations', content: mathTab() },
      { id: 'compare', label: '⚖️ Single vs double', content: compareTab() },
      { id: 'iq', label: '🎯 Interview Q&A' },
    ],
  });
  container.querySelector('#tab-iq').innerHTML = createIQSection(IQ);
  return buildCanvas(container);
}

function buildCanvas(container) {
  const tab = container.querySelector('#tab-live');
  tab.innerHTML = canvasBlock({
    id: 'holt',
    height: 560,
    caption: 'Top: a real monthly history from the engine (white), Holt\'s smoothed <b>level</b> ℓ<sub>t</sub> (amber), the one-step-ahead fit (dashed violet) and the 12-month forecast (teal); the grey dashed line is what single smoothing with the same α would forecast. Middle: the <b>trend</b> component b<sub>t</sub> in units per month. Bottom: each forecast month split into the final level (amber) plus h × trend (pink) — the two components stacked are the forecast.',
    controls: select('holt-series', 'Series', SERIES, SERIES[0].value) + slider('holt-alpha', 'α =', 0.05, 0.95, 0.05, 0.3) + slider('holt-beta', 'β =', 0.05, 0.6, 0.05, 0.1),
    controls2: button('holt-best', '🎯 Best α, β (lowest in-sample error)') + button('holt-a08', 'α = 0.8 (responsive level)') + button('holt-b05', 'β = 0.5 (jumpy trend)'),
  }) + explainer(`
    <h3>What you're watching</h3>
    <p>Holt keeps two numbers. The <strong>level</strong> is where demand is now; the <strong>trend</strong> is how much it changes per month. Each month the level moves toward the new actual, starting from where last month's level <em>plus</em> trend said it would be; the trend then moves toward the latest change in level. The forecast is a straight line: level + h × trend.</p>
    <p>Raise <strong>α</strong> and the amber level hugs the data. Raise <strong>β</strong> and the middle panel gets jumpy — and because the trend is multiplied by h, a jumpy trend swings the whole forecast. On HELMET the trend hovers near zero, so Holt adds little over single smoothing; on CITY-BIKE the summer peaks get mistaken for trend, which is why seasonal data needs Holt–Winters.</p>
    <p><strong>Interview angle:</strong> trend error compounds with the horizon — a β that looks fine one month ahead can be badly wrong twelve months ahead.</p>`);

  const canvas = tab.querySelector('#holt-canvas');
  const ctx = canvas.getContext('2d');
  const run = getRun();
  const N = run.history, H = run.horizon;
  const $ = s => tab.querySelector(s);
  let key = SERIES[0].value, alpha = 0.3, beta = 0.1, hover = null, geo = null;

  function draw() {
    const y = groupOf(key).cleansed;
    const m = fitModel('holt', y, { alpha, beta }, H);
    const s = fitModel('ses', y, { alpha }, H);
    const { level, trend } = m.state;
    const L = level.at(-1), B = trend.at(-1);
    clear(ctx);
    drawLegend(ctx, 56, 14, [
      { label: 'Actual', color: DPV.actual }, { label: 'Level ℓ', color: C.amber }, { label: 'Fit (one step ahead)', color: DPV.fitted, dash: [4, 3] },
      { label: 'Holt forecast', color: DPV.forecast }, { label: 'Single smoothing forecast', color: '#94A3B8', dash: [5, 4] },
    ]);
    geo = drawLineChart(ctx, { x: 56, y: 30, w: 744, h: 200 }, {
      labels: run.labels,
      series: [
        { values: y, color: DPV.actual, width: 1.5 },
        { values: m.fitted, color: DPV.fitted, dash: [4, 3], width: 1.3 },
        { values: level, color: C.amber, width: 2 },
        { values: s.forecast, from: N, color: '#94A3B8', dash: [5, 4], width: 1.6 },
        { values: m.forecast, from: N, color: DPV.forecast, width: 2.4 },
      ],
      windows: [{ from: N, to: N + H - 1, label: 'forecast', color: DPV.forecast }],
      cursor: hover,
    });
    // trend panel
    ctx.fillStyle = DPV.muted; ctx.font = '10px system-ui'; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.fillText('Trend component b_t (units per month) — held constant at its last value over the forecast', 56, 268);
    const tLine = [...trend, ...Array(H).fill(null)];
    drawLineChart(ctx, { x: 56, y: 278, w: 744, h: 90 }, {
      labels: run.labels,
      series: [{ values: tLine, color: C.pink, width: 1.8 }, { values: Array(H).fill(B), from: N, color: C.pink, dash: [4, 3], width: 1.4 }],
      windows: [{ from: N, to: N + H - 1, color: DPV.forecast }],
      ticks: 3, cursor: hover,
    });
    // forecast decomposition
    ctx.fillStyle = DPV.muted; ctx.font = '10px system-ui'; ctx.textAlign = 'left';
    ctx.fillText(`Forecast = level ${fmt(L, 1)} + h × trend ${B >= 0 ? '+' : ''}${fmt(B, 2)} for h = 1 … ${H}`, 56, 406);
    drawStack(ctx, { x: 56, y: 416, w: 744, h: 110 }, {
      labels: run.labels.slice(N, N + H),
      layers: [
        { label: 'level', values: Array(H).fill(L), color: C.amber },
        { label: 'h × trend', values: Array.from({ length: H }, (_, i) => (i + 1) * B), color: C.pink },
      ],
      total: m.forecast,
    });
    drawLegend(ctx, 560, 406, [{ label: 'level', color: C.amber, kind: 'box' }, { label: 'h × trend', color: C.pink, kind: 'box' }, { label: 'forecast', color: DPV.text }]);

    const hh = holdout(y, 'holt', { alpha, beta }, 6, false).score;
    const hs = holdout(y, 'ses', { alpha }, 6, false).score;
    $('#holt-alpha-val').textContent = alpha.toFixed(2);
    $('#holt-beta-val').textContent = beta.toFixed(2);
    $('#holt-status').textContent = hover == null
      ? `Level ${fmt(L, 1)} · trend ${B >= 0 ? '+' : ''}${fmt(B, 2)}/month · hover the charts to read the components`
      : hover < N
        ? `${run.labels[hover]} · actual ${fmt(y[hover])} · level ${fmt(level[hover], 1)} · trend ${fmt(trend[hover], 2)}${m.fitted[hover] != null ? ` · fit ${fmt(m.fitted[hover], 1)}` : ''}`
        : `${run.labels[hover]} · h = ${hover - N + 1}: ${fmt(L, 1)} + ${hover - N + 1} × ${fmt(B, 2)} = ${fmt(m.forecast[hover - N], 1)} (single smoothing: ${fmt(s.forecast[0], 1)})`;
    const sign = v => (v >= 0 ? '+' : '');
    $('#holt-ledger').innerHTML = cards([
      { color: C.amber, title: '12 months ahead, by hand', body: `F<sub>+12</sub> = ${fmt(L, 1)} + 12 × ${fmt(B, 2)} = <b>${fmt(m.forecast[H - 1], 1)}</b>. Single smoothing says <b>${fmt(s.forecast[H - 1], 1)}</b> for every month.` },
      { color: C.teal, title: 'Holdout: Holt (last 6 months hidden)', body: `WMAPE <b>${pct(hh.wmape)}</b>, bias <b>${sign(hh.bias)}${pct(hh.bias)}</b>.` },
      { color: C.slate, title: 'Holdout: single smoothing, same α', body: `WMAPE <b>${pct(hs.wmape)}</b>, bias <b>${sign(hs.bias)}${pct(hs.bias)}</b> (${hs.bias < 0 ? 'under' : 'over'}-forecast).` },
    ]);
  }

  const set = (a, b) => {
    if (a != null) { alpha = Math.round(a * 100) / 100; $('#holt-alpha').value = alpha; }
    if (b != null) { beta = Math.round(b * 100) / 100; $('#holt-beta').value = beta; }
    draw();
  };
  $('#holt-alpha').addEventListener('input', e => set(+e.target.value, null));
  $('#holt-beta').addEventListener('input', e => set(null, +e.target.value));
  $('#holt-series').addEventListener('change', e => { key = e.target.value; draw(); });
  $('#holt-best').addEventListener('click', () => { const p = optimize('holt', groupOf(key).cleansed).params; set(p.alpha, p.beta); });
  $('#holt-a08').addEventListener('click', () => set(0.8, null));
  $('#holt-b05').addEventListener('click', () => set(null, 0.5));
  canvas.addEventListener('mousemove', e => { if (!geo) return; const p = canvasPoint(canvas, e); hover = p.y < 380 ? geo.tAt(p.x) : null; draw(); });
  canvas.addEventListener('mouseleave', () => { hover = null; draw(); });
  draw();
  return null;
}

function mathTab() {
  const f = FACTS();
  const w = holtStep({ level: 100, trend: 5, actual: 112, alpha: 0.3, beta: 0.2 });
  return scroll(
    section('Three equations', 'Two smoothing updates and one forecast.',
      table(['Equation', 'Formula', 'Reading'], [
        ['Level', 'ℓ<sub>t</sub> = α·A<sub>t</sub> + (1 − α)(ℓ<sub>t−1</sub> + b<sub>t−1</sub>)', 'Blend the new actual with where last period\'s level + trend projected we would be.'],
        ['Trend', 'b<sub>t</sub> = β(ℓ<sub>t</sub> − ℓ<sub>t−1</sub>) + (1 − β)·b<sub>t−1</sub>', 'Blend the latest change in level with the old trend.'],
        ['Forecast', 'F<sub>t+h</sub> = ℓ<sub>t</sub> + h·b<sub>t</sub>', 'A straight line from today\'s level with today\'s slope.'],
      ])) +
    section('Worked example', 'Level 100, trend +5 per month, α = 0.3, β = 0.2. Next month\'s actual comes in at 112.',
      table(['Step', 'Arithmetic', 'Result'], [
        ['Forecast made last month', '100 + 5', fmt(w.forecast, 1)],
        ['New level', '0.3 × 112 + 0.7 × 105 = 33.6 + 73.5', fmt(w.level, 1)],
        ['New trend', `0.2 × (${fmt(w.level, 1)} − 100) + 0.8 × 5 = 0.2 × ${fmt(w.level - 100, 1)} + 4`, fmt(w.trend, 2)],
        ['Next forecast', `${fmt(w.level, 1)} + ${fmt(w.trend, 2)}`, fmt(w.next, 2)],
        ['3 months ahead', `${fmt(w.level, 1)} + 3 × ${fmt(w.trend, 2)}`, fmt(w.level + 3 * w.trend, 2)],
      ]) +
      prose('<p>The actual beat the forecast by 7, so the level moved up by 30% of that surprise, and the trend moved up by 20% of the extra change in level. Start-up in the engine: ℓ<sub>0</sub> = the first actual, b<sub>0</sub> = the second actual minus the first — simple, and checkable by hand.</p>')) +
    section('α and β', 'Two dials, same logic as single smoothing.',
      table(['Constant', 'Smooths', 'Small value', 'Large value'], [
        ['α (level)', 'How fast the level follows the actuals', 'Stable level, slow to react', 'α = 0.8: 80% of the weight on the latest actual — very responsive, chases noise'],
        ['β (trend)', 'How fast the slope adapts', 'Stable slope (0.05–0.2 is common)', 'One noisy month swings the slope — and every future month with it'],
      ]) +
      cards([
        { color: C.violet, title: 'Tuned on E-BIKE @ DC-NORTH', body: `A grid search on one-step-ahead error picks <b>α = ${f.ebikeBest.alpha}</b>, <b>β = ${f.ebikeBest.beta}</b>.` },
        { color: C.pink, title: 'The trend it finds', body: `With α = 0.3, β = 0.1 the final trend is <b>${fmt(f.ebikeTrend, 2)}</b> units/month; a straight-line regression through the whole history gives ${fmt(f.ebikeSlope, 2)}. Same story, but Holt weights recent months more.` },
      ]))
  );
}

function compareTab() {
  const f = FACTS();
  const s = v => (v >= 0 ? '+' : '') + pct(v);
  return scroll(
    section('Single vs double smoothing on trending data', 'E-BIKE @ DC-NORTH, both with α = 0.3 (Holt β = 0.1), last 6 months hidden.',
      table(['Model', 'Holdout WMAPE', 'Bias', 'What happens'], [
        ['Single exponential', pct(f.ebikeSes.wmape), s(f.ebikeSes.bias), 'Flat forecast below the rising actuals: systematic under-forecast.'],
        ['Double exponential (Holt)', pct(f.ebikeHolt.wmape), s(f.ebikeHolt.bias), 'The forecast climbs with the trend; the bias all but disappears.'],
      ]) +
      prose(`<p>On the stable HELMET series the picture flips: single smoothing scores ${pct(f.helmetSes.wmape)} and Holt ${pct(f.helmetHolt.wmape)} — the extra trend term has nothing to find, so it only adds noise. With α = 0.8 Holt\'s HELMET error rises to ${pct(f.helmetHolt08.wmape)}. A model with more terms is not automatically better; it has to be justified by the pattern in the data.</p>`)) +
    section('Where Holt fits', '',
      cards([
        { color: C.green, title: 'Good fit', body: 'Growing or declining products without a strong season: a ramping new range, a product being phased out, a category gaining share.' },
        { color: C.amber, title: 'Watch out', body: 'A linear trend extrapolated 12–24 months can overshoot badly. Many tools offer a <em>damped</em> trend that flattens over the horizon (not implemented in this illustrative engine).' },
        { color: C.red, title: 'Wrong tool', body: 'Seasonal data: the summer rise is read as trend, the autumn fall as a reversal. Use Holt–Winters.' },
      ])) +
    section('Common misconceptions', '',
      table(['Belief', 'Reality'], [
        ['A high α on single smoothing does the job of a trend.', 'It reduces the lag but the forecast is still flat. Only a trend term makes it climb.'],
        ['β should be as high as α.', 'Trend is usually much smoother than level. A high β turns noise into slope and the slope is multiplied by h.'],
        ['Holt always beats single smoothing.', 'Only when there is a real trend. On stable data the extra parameter adds error.'],
        ['The trend goes on forever.', 'The model assumes it does. The planner has to judge whether growth will continue — a lifecycle question, not a statistical one.'],
      ])) +
    section('In o9', '',
      prose('<p>Trend models typically sit in a statistical library next to single and triple smoothing. In this tool\'s engine, segmentation flags trending series and the best-fit run decides whether the trend model actually wins the backtest; the o9 DP Product Guide names Segmentation and Best Fit but does not document these rules, so the product side is taught at map level. See <a href="#dp-segmentation">Segmentation</a> and <a href="#dp-best-fit">Best-Fit Model Selection</a>.</p>'))
  );
}
