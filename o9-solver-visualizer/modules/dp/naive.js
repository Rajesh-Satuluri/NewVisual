// dp/naive.js — Naïve & Moving Average (Statistical Models).
// Canvas: step through time on a real engine series. At each origin t the
// averaging window (amber) covers the months the forecast uses, the teal dot
// is the forecast for t+1, and the violet dots are the one-step-ahead
// forecasts made so far. Naïve and moving average come from sim/dp/models.js;
// the weighted moving average (not an engine model) is exported and tested.
import { createModuleShell, createIQSection } from '../../components/module-shell.js';
import { clear, drawLineChart, drawBars, drawLegend, canvasPoint, DPV, fmt, pct } from '../../components/dp-viz.js';
import { fitModel } from '../../sim/dp/models.js';
import { mad, bias } from '../../sim/dp/accuracy.js';
import { getRun, groupOf, C, cards, table, section, prose, scroll, canvasBlock, explainer, slider, select, button } from './shared.js';

const SERIES = [
  { value: 'HELMET@DC-NORTH', label: 'HELMET @ DC-NORTH — stable' },
  { value: 'E-BIKE@DC-NORTH', label: 'E-BIKE @ DC-NORTH — trending' },
  { value: 'CITY-BIKE@DC-NORTH', label: 'CITY-BIKE @ DC-NORTH — seasonal' },
];
const METHODS = [
  { value: 'naive', label: 'Naïve (last value)' },
  { value: 'ma', label: 'Moving average (k months)' },
  { value: 'wma', label: 'Weighted moving average (0.20 / 0.35 / 0.45)' },
];
export const WMA_WEIGHTS = [0.2, 0.35, 0.45];   // oldest → newest, sum 1

/**
 * Weighted moving average: forecast = Σ w_i · A over the last w.length
 * months, weights oldest → newest. One-step-ahead fitted values like the
 * engine's models (fitted[t] uses only y[0..t-1]).
 */
export function weightedMA(y, w = WMA_WEIGHTS, h = 12) {
  const k = w.length;
  const at = t => w.reduce((s, wi, i) => s + wi * y[t - k + i], 0);
  const fitted = y.map((_, t) => (t < k ? null : at(t)));
  return { fitted, forecast: Array(h).fill(at(y.length)), state: { k, window: y.slice(-k) } };
}

/** One-step-ahead fitted values of a baseline method on y. */
export function baseline(method, y, k = 3) {
  if (method === 'naive') return fitModel('naive', y, {}, 1);
  if (method === 'ma') return fitModel('movingAverage', y, { k }, 1);
  return weightedMA(y, WMA_WEIGHTS, 1);
}

export function FACTS(run = getRun()) {
  const y = key => run.groups.find(g => g.key === key).cleansed;
  const ebike = y('E-BIKE@DC-NORTH'), helmet = y('HELMET@DC-NORTH');
  const scored = run.groups.filter(g => g.ranking && g.ranking.some(r => r.name === 'naive' && r.eligible));
  const beat = scored.filter(g => g.winner.name !== 'naive');
  const helmetG = run.groups.find(g => g.key === 'HELMET@DC-NORTH');
  const naiveScore = g => g.ranking.find(r => r.name === 'naive').score;
  return {
    ebikeNaiveBias: bias(ebike, baseline('naive', ebike).fitted),
    ebikeMa3Bias: bias(ebike, baseline('ma', ebike, 3).fitted),
    helmetNaiveMad: mad(helmet, baseline('naive', helmet).fitted),
    helmetMa12Mad: mad(helmet.slice(12), baseline('ma', helmet, 12).fitted.slice(12)),
    helmetNaiveMad12: mad(helmet.slice(12), baseline('naive', helmet).fitted.slice(12)),
    scored: scored.length, beatNaive: beat.length,
    naiveWins: scored.filter(g => g.winner.name === 'naive').map(g => g.key),
    helmetNaiveBacktest: naiveScore(helmetG), helmetWinner: helmetG.winner.name, helmetWinnerBacktest: helmetG.winner.score,
    wmaExample: weightedMA([100, 110, 130], WMA_WEIGHTS, 1).forecast[0],
  };
}

export const IQ = [
  { q: 'What is a naïve forecast, and why does every forecasting process need one?',
    a: `<p><strong>The naïve forecast says next period equals this period: F<sub>t+1</sub> = A<sub>t</sub> (seasonal naïve: the same month last year). It costs nothing and needs no tuning, so it is the bar every model and every planner override must beat.</strong></p>
<ul>
<li><strong>As a model:</strong> the course writes it as y(t) = B0 + B1·y(t−1) + e(t), with B1 set to 1. B0 adds a constant drift; with B0 = 0 it is a pure random walk.</li>
<li><strong>Seasonal naïve:</strong> the same period one season ago, for seasonal data.</li>
<li><strong>Why every process needs it:</strong> if a statistical model or an override cannot beat naïve on data it has not seen, it adds no value. That comparison is the first step of forecast value added (FVA).</li>
</ul>
<p><strong>Example (this module's engine run):</strong> naïve is a candidate for every series. The backtest winner beats it on <strong>9 of 11</strong> series; naïve itself wins on the two E-KIT series, new products with one year of history. On HELMET @ DC-NORTH naïve backtests at <strong>10.4%</strong> WMAPE, against <strong>6.9%</strong> for the winning moving average.</p>
<p><strong>Key takeaway:</strong> naïve is the free baseline; every forecast step has to show it beats it.</p>`,
    tip: 'Say "FVA starts from naïve": it links the baseline to how forecast processes are audited.' },
  { q: 'What are the limitations of the naïve method?',
    a: `<p><strong>It copies all of last period's noise into the forecast, it is one period late at every turning point, and on rising demand it stays one step behind, so it under-forecasts and the business under-promises.</strong></p>
<ul>
<li><strong>Noise:</strong> every random swing becomes next period's forecast, so the forecast is as volatile as the data.</li>
<li><strong>Lag:</strong> it reacts to a change only after it has happened.</li>
<li><strong>Trend:</strong> on growing demand it is always below the actuals, a systematic under-forecast.</li>
<li><strong>Season:</strong> plain naïve ignores seasonality; the seasonal variant is needed for that.</li>
</ul>
<p><strong>Example (the course's restaurant case):</strong> sales grew every month, and the naïve forecast trailed by 3% to 30% (for example $23,032 actual against a $16,131 forecast). The restaurant under-promised: it could have sold more, but only had stock for the forecast.</p>
<p><strong>Example (this module, E-BIKE @ DC-NORTH, trending):</strong> naïve one-step forecasts are biased <strong>−2.9%</strong> (under). A 3-month moving average is worse, at <strong>−5.8%</strong>, because its window is centred further in the past.</p>
<p><strong>Key takeaway:</strong> give the business consequence: on growth, naïve means under-promising and lost sales.</p>`,
    tip: 'Give the business consequence (stock-outs on growth), not just the statistical one.' },
  { q: 'How do you choose the window of a moving average, and what is a weighted moving average?',
    a: `<p><strong>A moving average forecasts the mean of the last k periods. A short window reacts quickly but keeps noise; a long window is smooth but lags real changes, so the window is tuned on backtest error. A weighted moving average gives recent periods more weight, so it reacts faster without shortening the window.</strong></p>
<ul>
<li><strong>Short window:</strong> responsive, noisy.</li>
<li><strong>Long window:</strong> stable, slow to follow a real change.</li>
<li><strong>How to choose:</strong> try several windows and keep the one with the lowest error on held-out data.</li>
<li><strong>Weighted moving average:</strong> weights that sum to 1, larger for recent periods. The course calls this weighting of forecasts.</li>
<li><strong>The family link:</strong> exponential smoothing is the limit of the same idea: weights on all past periods, decaying geometrically.</li>
</ul>
<p><strong>Example (weighted moving average, this module):</strong> weights 0.20, 0.35, 0.45 (oldest to newest) on actuals 100, 110, 130:</p>
<p><code>F = 0.20 × 100 + 0.35 × 110 + 0.45 × 130 = 20 + 38.5 + 58.5 = 117</code>, against a simple average of 113.3.</p>
<p><strong>Example (window choice, HELMET @ DC-NORTH, stable):</strong> a 12-month average has a MAD of <strong>6.5</strong> units, against <strong>8.1</strong> for naïve over the same months. On a stable series, averaging beats copying.</p>
<p><strong>Key takeaway:</strong> the window is a stability-versus-responsiveness dial; weighting and exponential smoothing shift that dial toward recent data.</p>`,
    tip: 'Connect WMA to SES: it shows you see the models as one family.' },
];

export function mount(container) {
  container.innerHTML = createModuleShell({
    tag: 'Demand Planning · Statistical Models',
    title: 'Naïve & Moving Average',
    subtitle: 'The simplest forecasts: repeat the last value, or average the last few. They are rarely the final answer — but they are the bar every other model, and every planner adjustment, has to beat.',
    tabs: [
      { id: 'live', label: '⏯ Step through time' },
      { id: 'math', label: '🧮 Formulas & limitations', content: mathTab() },
      { id: 'bar', label: '📏 The bar to beat', content: barTab() },
      { id: 'iq', label: '🎯 Interview Q&A' },
    ],
  });
  container.querySelector('#tab-iq').innerHTML = createIQSection(IQ);
  return buildCanvas(container);
}

function buildCanvas(container) {
  const tab = container.querySelector('#tab-live');
  tab.innerHTML = canvasBlock({
    id: 'nv',
    height: 480,
    caption: 'A real monthly history from the forecast engine (outliers cleansed). The vertical line is <b>today</b> (the forecast origin t): white dots are the actuals known so far, grey is the future the forecast has not seen. The <b>amber window</b> is the months the method averages, the <b>teal dot</b> is the forecast for t+1, and the violet dots are every one-step-ahead forecast made so far. The bars below are the window\'s values with their weights. Step or play to slide the window forward.',
    controls: select('nv-series', 'Series', SERIES, SERIES[0].value) + select('nv-method', 'Method', METHODS, 'ma') + slider('nv-k', 'k =', 2, 12, 1, 3),
    controls2: button('nv-prev', '◀ t − 1') + button('nv-next', 't + 1 ▶') + button('nv-play', '⏯ Play') + slider('nv-t', 'Origin t =', 3, 35, 1, 14),
  }) + explainer(`
    <h3>What you're watching</h3>
    <p>At each origin the method looks only at months it already knows. <strong>Naïve</strong> uses one month: the forecast is the last actual. A <strong>moving average</strong> uses the last k months equally; a <strong>weighted</strong> moving average leans on the most recent month. When you step forward, the oldest month drops out of the window and the newest comes in — that is all "moving" means.</p>
    <p>Watch the E-BIKE series: every forecast sits below the next actual, because a flat average of the past is always behind a rising trend. On the stable HELMET series a longer window wins, because it averages the noise away.</p>
    <p><strong>Interview angle:</strong> a baseline is not there to be good — it is there to be beaten. A model that cannot beat naïve out of sample should not be in production.</p>`);

  const canvas = tab.querySelector('#nv-canvas');
  const ctx = canvas.getContext('2d');
  const run = getRun();
  const N = run.history;
  const $ = s => tab.querySelector(s);
  let key = SERIES[0].value, method = 'ma', k = 3, t = 14, hover = null, geo = null, raf = null, last = 0;

  const kEff = () => (method === 'naive' ? 1 : method === 'wma' ? WMA_WEIGHTS.length : k);
  const weights = () => (method === 'naive' ? [1] : method === 'wma' ? WMA_WEIGHTS : Array(k).fill(1 / k));

  function draw() {
    const y = groupOf(key).cleansed;
    const ke = kEff();
    t = Math.max(ke - 1, Math.min(N - 1, t));
    const fit = baseline(method, y, k);
    const full = baseline(method, [...y, 0], k).fitted;   // forecast for month N uses y[0..N-1] only
    const fNext = full[t + 1];
    const known = y.map((v, i) => (i <= t ? v : null));
    const future = y.map((v, i) => (i >= t ? v : null));
    const made = fit.fitted.map((v, i) => (i <= t ? v : null));
    clear(ctx);
    drawLegend(ctx, 56, 16, [
      { label: 'Actual known at t', color: DPV.actual, kind: 'dot' }, { label: 'Future (unseen)', color: '#475569' },
      { label: 'One-step-ahead forecasts so far', color: DPV.fitted, kind: 'dot' }, { label: 'Forecast for t+1', color: DPV.forecast, kind: 'dot' },
      { label: method === 'naive' ? 'Window: last month' : `Window: k = ${ke}`, color: C.amber, kind: 'box' },
    ]);
    geo = drawLineChart(ctx, { x: 56, y: 34, w: 744, h: 230 }, {
      labels: run.labels.slice(0, N + 1),
      series: [
        { values: future, color: '#475569', width: 1.2 },
        { values: known, color: DPV.actual, width: 1.6, dots: true, dotR: 2 },
        { values: made, color: DPV.fitted, width: 1.2, dash: [3, 3], dots: true, dotR: 2.4 },
      ],
      windows: [{ from: t - ke + 1, to: t, color: C.amber, alpha: 0.16 }],
      yMin: Math.floor(Math.min(...y) * 0.7 / 10) * 10,
      vlines: [{ t, color: C.amber }],
      markers: [{ t: t + 1, v: fNext, color: DPV.forecast, shape: 'dot', label: fmt(fNext, 1) }],
      cursor: hover,
    });
    ctx.fillStyle = C.amber; ctx.font = 'bold 9px system-ui'; ctx.textBaseline = 'bottom';
    ctx.textAlign = t > N - 8 ? 'right' : 'left';
    ctx.fillText(`today: ${run.labels[t]}`, geo.xOf(t) + (t > N - 8 ? -5 : 5), 34 + 228);
    ctx.textBaseline = 'alphabetic';
    // window bars
    const win = y.slice(t - ke + 1, t + 1), w = weights();
    ctx.fillStyle = DPV.muted; ctx.font = '10px system-ui'; ctx.textAlign = 'left';
    ctx.fillText(ke <= 4 ? 'Window values (labels show the weight each month gets)' : `Window values — each of the ${ke} months gets weight 1/${ke} = ${(1 / ke).toFixed(3)}`, 56, 300);
    drawBars(ctx, { x: 56, y: 316, w: 440, h: 120 }, {
      labels: win.map((_, i) => (ke <= 4 ? `${run.labels[t - ke + 1 + i]} ×${w[i].toFixed(2)}` : run.labels[t - ke + 1 + i])),
      values: win, yMin: 0, colorOf: (_, i) => (i === win.length - 1 ? C.amber : C.violet), valueFmt: v => fmt(v),
    });
    // arithmetic panel
    const px = 530, py = 316;
    ctx.fillStyle = DPV.panel; ctx.fillRect(px, py - 6, 270, 132);
    ctx.strokeStyle = DPV.grid; ctx.strokeRect(px, py - 6, 270, 132);
    ctx.fillStyle = DPV.text; ctx.font = 'bold 11px system-ui';
    ctx.fillText(`Forecast for ${run.labels[t + 1]}`, px + 10, py + 10);
    ctx.font = '10px system-ui'; ctx.fillStyle = DPV.muted;
    const terms = method === 'naive' ? [`= A(${run.labels[t]})`, `= ${fmt(y[t])}`]
      : method === 'ma' ? [`= (${win.length > 4 ? `${fmt(win[0])} + … + ${fmt(win.at(-1))}` : win.map(v => fmt(v)).join(' + ')}) / ${ke}`, `= ${fmt(win.reduce((a, b) => a + b, 0))} / ${ke}`]
      : [`= ${win.map((v, i) => `${w[i]}·${fmt(v)}`).join(' + ')}`, ''];
    terms.forEach((s, i) => ctx.fillText(s, px + 10, py + 32 + i * 16));
    ctx.fillStyle = DPV.forecast; ctx.font = 'bold 14px system-ui';
    ctx.fillText(`= ${fmt(fNext, 1)}`, px + 10, py + 74);
    ctx.font = '10px system-ui';
    if (t + 1 < N) {
      const e = fNext - y[t + 1];
      ctx.fillStyle = e < 0 ? DPV.bad : DPV.good;
      ctx.fillText(`Actual ${fmt(y[t + 1])} → error ${e >= 0 ? '+' : ''}${fmt(e, 1)} (${e < 0 ? 'under' : 'over'}-forecast)`, px + 10, py + 98);
    } else { ctx.fillStyle = DPV.muted; ctx.fillText('First month of the horizon — no actual yet.', px + 10, py + 98); }

    $('#nv-t').value = t; $('#nv-t-val').textContent = run.labels[t];
    $('#nv-k-val').textContent = method === 'ma' ? k : method === 'naive' ? '1 (naïve)' : '3 (weighted)';
    $('#nv-status').textContent = hover == null
      ? `Origin ${run.labels[t]} · forecast for ${run.labels[t + 1]} = ${fmt(fNext, 1)} · hover the chart to read values`
      : `${run.labels[hover]} · ${hover < N ? `actual ${fmt(y[hover])}` : 'horizon'}${fit.fitted[hover] != null ? ` · one-step forecast ${fmt(fit.fitted[hover], 1)}` : ''}`;
    // running scores for the three baselines up to t
    const upto = arr => arr.slice(0, t + 1);
    const score = (m, kk) => { const f = baseline(m, y, kk).fitted; return { mad: mad(upto(y), upto(f)), bias: bias(upto(y), upto(f)) }; };
    const sN = score('naive'), sM = score('ma', k), sW = score('wma');
    const g = groupOf(key);
    const naiveRank = g.ranking.find(r => r.name === 'naive');
    $('#nv-ledger').innerHTML = cards([
      { color: C.slate, title: 'Naïve so far', body: `MAD <b>${fmt(sN.mad, 1)}</b> units · bias <b>${sN.bias >= 0 ? '+' : ''}${pct(sN.bias)}</b> over the forecasts made up to ${run.labels[t]}.` },
      { color: C.violet, title: `Moving average k = ${k} so far`, body: `MAD <b>${fmt(sM.mad, 1)}</b> · bias <b>${sM.bias >= 0 ? '+' : ''}${pct(sM.bias)}</b>.` },
      { color: C.pink, title: 'Weighted MA so far', body: `MAD <b>${fmt(sW.mad, 1)}</b> · bias <b>${sW.bias >= 0 ? '+' : ''}${pct(sW.bias)}</b>.` },
      { color: C.teal, title: 'The bar to beat (engine backtest)', body: `Naïve scores <b>${pct(naiveRank.score)}</b> WMAPE on the engine's rolling-origin backtest; the winner, <b>${g.winner.label}</b>, scores <b>${pct(g.winner.score)}</b>.` },
    ]);
  }

  const stop = () => { if (raf) cancelAnimationFrame(raf); raf = null; $('#nv-play').textContent = '⏯ Play'; };
  function play() {
    if (raf) { stop(); return; }
    if (t >= N - 1) t = kEff() - 1;
    $('#nv-play').textContent = '⏸ Pause';
    last = 0;
    const tick = now => {
      if (!last) last = now;
      if (now - last > 380) { last = now; t++; draw(); if (t >= N - 1) { stop(); return; } }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
  }

  $('#nv-series').addEventListener('change', e => { key = e.target.value; draw(); });
  $('#nv-method').addEventListener('change', e => { method = e.target.value; draw(); });
  $('#nv-k').addEventListener('input', e => { k = +e.target.value; if (method !== 'ma') { method = 'ma'; $('#nv-method').value = 'ma'; } draw(); });
  $('#nv-t').addEventListener('input', e => { stop(); t = +e.target.value; draw(); });
  $('#nv-prev').addEventListener('click', () => { stop(); t--; draw(); });
  $('#nv-next').addEventListener('click', () => { stop(); t++; draw(); });
  $('#nv-play').addEventListener('click', play);
  canvas.addEventListener('mousemove', e => { if (!geo) return; const p = canvasPoint(canvas, e); hover = p.y < 270 ? geo.tAt(p.x) : null; draw(); });
  canvas.addEventListener('mouseleave', () => { hover = null; draw(); });
  draw();
  return () => { if (raf) cancelAnimationFrame(raf); };
}

function mathTab() {
  const f = FACTS();
  return scroll(
    section('The naïve forecast', 'Next period equals this period.',
      table(['Form', 'Equation', 'Reading'], [
        ['Naïve', 'F<sub>t+1</sub> = A<sub>t</sub>', 'The last actual, carried forward to every future month.'],
        ['As a model', 'y<sub>t</sub> = β<sub>0</sub> + β<sub>1</sub>·y<sub>t−1</sub> + ε<sub>t</sub>, β<sub>1</sub> = 1', 'A random walk: β<sub>1</sub> = 1 weights the previous period fully, β<sub>0</sub> adds a constant drift (0 for plain naïve), ε<sub>t</sub> is the random fluctuation (white noise).'],
        ['Seasonal naïve', 'F<sub>t+1</sub> = A<sub>t+1−m</sub>', 'The same month last season (m = 12 for monthly data).'],
      ])) +
    section('Limitations of the naïve method', 'Why it is a baseline, not a plan.',
      cards([
        { color: C.red, title: 'Lags a trend', body: `On rising demand naïve is always one month behind. On E-BIKE @ DC-NORTH its one-step forecasts are biased <b>${pct(f.ebikeNaiveBias)}</b> (under); a 3-month moving average is worse at <b>${pct(f.ebikeMa3Bias)}</b>, because its window is centred further in the past. Systematic under-forecasting means under-promising and lost sales.` },
        { color: C.amber, title: 'Copies the noise', body: 'Every random swing in the last month becomes next month\'s forecast, so the forecast is as volatile as the data — and so are the replenishment orders it drives.' },
        { color: C.blue, title: 'Misses turning points', body: 'A peak is only "seen" one month after it happens, and then forecast again for the month after — exactly when demand falls back.' },
      ])) +
    section('The moving window', 'At time t, t+1, t+2 the window slides one month: the oldest month drops out, the newest comes in.',
      table(['Origin', 'Window (k = 3)', 'Forecast for'], [
        ['t', 'A<sub>t−2</sub>, A<sub>t−1</sub>, A<sub>t</sub>', 'F<sub>t+1</sub> = (A<sub>t−2</sub> + A<sub>t−1</sub> + A<sub>t</sub>) / 3'],
        ['t + 1', 'A<sub>t−1</sub>, A<sub>t</sub>, A<sub>t+1</sub>', 'F<sub>t+2</sub> = (A<sub>t−1</sub> + A<sub>t</sub> + A<sub>t+1</sub>) / 3'],
        ['t + 2', 'A<sub>t</sub>, A<sub>t+1</sub>, A<sub>t+2</sub>', 'F<sub>t+3</sub> = (A<sub>t</sub> + A<sub>t+1</sub> + A<sub>t+2</sub>) / 3'],
      ]) +
      prose(`<p><b>Weighted moving average.</b> When recent months matter more — demand has started to climb, say — give them more weight. With weights 0.20, 0.35 and 0.45 (oldest to newest, summing to 1) and actuals 100, 110 and 130: F = 0.20·100 + 0.35·110 + 0.45·130 = 20 + 38.5 + 58.5 = <b>${fmt(f.wmaExample, 1)}</b>, against a simple average of 113.3. This is sometimes called weighting the forecasts.</p>`)) +
    section('Choosing the window', 'Short windows react, long windows smooth.',
      cards([
        { color: C.violet, title: 'Stable series → long window', body: `On HELMET @ DC-NORTH (scored from month 13 so both use the same months) a 12-month average has a MAD of <b>${fmt(f.helmetMa12Mad, 1)}</b> units against <b>${fmt(f.helmetNaiveMad12, 1)}</b> for naïve.` },
        { color: C.amber, title: 'Changing series → short window', body: 'When the level shifts, a long window keeps averaging in months that no longer represent demand. A short or weighted window catches up faster.' },
        { color: C.teal, title: 'Seasonal series → neither', body: 'Any moving average flattens the season it averages over. Use seasonal naïve as the baseline and Holt–Winters as the model.' },
      ]))
  );
}

function barTab() {
  const f = FACTS();
  return scroll(
    section('Baselines as the bar to beat', 'A forecast is only worth its cost if it beats the free alternative.',
      cards([
        { color: C.teal, title: 'In the engine', body: `Naïve is a candidate for every series. On the illustrative data the backtest winner beats it on <b>${f.beatNaive} of ${f.scored}</b> series; naïve itself wins on ${f.naiveWins.length ? f.naiveWins.map(k => k.replace('@', ' @ ')).join(' and ') : 'none'} — new products with one year of history, where nothing more complex has enough data to earn its place.` },
        { color: C.violet, title: 'HELMET @ DC-NORTH', body: `Naïve backtests at <b>${pct(f.helmetNaiveBacktest)}</b> WMAPE; the winner (${f.helmetWinner === 'movingAverage' ? 'a moving average' : f.helmetWinner}) at <b>${pct(f.helmetWinnerBacktest)}</b>. On a stable series, averaging beats copying.` },
        { color: C.amber, title: 'Forecast value added', body: 'FVA compares each step of the process to the one before: naïve → statistical → planner → consensus. A step that makes the error worse is removing value. See <a href="#dp-fva">Forecast Value Added</a>.' },
      ])) +
    section('Which baseline?', '',
      table(['Series pattern', 'Baseline', 'Why'], [
        ['Level, noisy', 'Moving average', 'Naïve carries the noise; an average removes it.'],
        ['Trend', 'Naïve (or naïve with drift)', 'An average lags further behind a trend than the last value does.'],
        ['Season', 'Seasonal naïve', 'The same month last year already contains the season.'],
        ['Intermittent', 'Moving average of a long window', 'Naïve forecasts either zero or a full order — both wrong most months.'],
      ])) +
    section('Common misconceptions', '',
      table(['Belief', 'Reality'], [
        ['Naïve is too simple to be useful.', 'Its value is as a benchmark. A surprising number of tuned models and manual overrides fail to beat it.'],
        ['A longer moving average is always smoother and therefore better.', 'Smoother, yes; better only while the level is stable. On a trend it adds lag.'],
        ['Moving averages forecast a trend.', 'They forecast a flat line at the window average — always behind a trend.'],
        ['Weights in a weighted moving average can be anything.', 'They must sum to 1, or the forecast is scaled up or down.'],
      ])) +
    section('Interview angle', '',
      prose('<p>If asked "how do you know your forecast is any good?", start with the baseline: "I compare it out of sample with naïve or seasonal naïve. If the model doesn\'t beat that, it doesn\'t go live." Then mention bias, because accuracy alone hides a model that is consistently low.</p>'))
  );
}
