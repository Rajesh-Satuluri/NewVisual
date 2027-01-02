// dp/backtesting.js — Backtesting & Holdout (Accuracy & Best Fit).
// Canvas: one real series from the engine. A cut-off splits it into a
// training window (the model is refitted — parameters re-tuned — on it alone)
// and a hidden testing window it is scored on. Below, the rolling-origin
// backtest: the same test repeated from every cut-off in the last year, which
// is what sim/dp/backtest.js#rollingOrigin and the engine's best fit use.
import { createModuleShell, createIQSection } from '../../components/module-shell.js';
import { clear, drawLineChart, drawBars, drawLegend, canvasPoint, DPV, fmt, pct } from '../../components/dp-viz.js';
import { tunedFit, rollingOrigin } from '../../sim/dp/backtest.js';
import { eligible, MODELS } from '../../sim/dp/models.js';
import { wmape, scorecard } from '../../sim/dp/accuracy.js';
import { getRun, C, cards, table, section, prose, scroll, canvasBlock, explainer, slider, select, button } from './shared.js';

const SERIES = [
  { value: 'CITY-BIKE@DC-NORTH', label: 'CITY-BIKE @ DC-NORTH — seasonal' },
  { value: 'E-BIKE@DC-NORTH', label: 'E-BIKE @ DC-NORTH — trending' },
  { value: 'HELMET@DC-NORTH', label: 'HELMET @ DC-NORTH — stable' },
];
const MODEL_OPTS = ['naive', 'seasonalNaive', 'movingAverage', 'ses', 'holt', 'holtWinters', 'arima'].map(value => ({ value, label: MODELS[value].label }));

const yOf = (run, key) => run.groups.find(g => g.key === key).cleansed;

/** First cut-off at which the model can be fitted on the training window. */
export function minCut(y, name) {
  for (let c = 2; c < y.length; c++) if (eligible(name, y.slice(0, c), MODELS[name].params)) return c;
  return y.length;
}

/** One cut-off: refit (tuned) on y[0..cut), forecast h, score on the hidden months. */
export function splitTest(y, name, cut, h) {
  const train = y.slice(0, cut), test = y.slice(cut, cut + h);
  if (cut < minCut(y, name)) return null;
  const m = tunedFit(name, train, {}, h);
  return { train, test, fitted: m.fitted, forecast: m.forecast, params: m.params,
    inSample: wmape(train, m.fitted), outSample: scorecard(test, m.forecast.slice(0, test.length)) };
}

/** Rolling origin over (up to) the last `max` cut-offs that leave h months to test. */
export function rolling(y, name, h, max = 12) {
  const last = y.length - h, first = Math.max(minCut(y, name), last - max + 1);
  if (first > last) return null;
  const ro = rollingOrigin(y, name, {}, { origins: last - first + 1, h });
  return ro && { ...ro, perRun: ro.runs.map(r => ({ cut: r.cut, wmape: wmape(r.actual, r.forecast) })) };
}

export function FACTS(run = getRun()) {
  const N = run.history, city = yOf(run, 'CITY-BIKE@DC-NORTH'), helmet = yOf(run, 'HELMET@DC-NORTH');
  const hw = splitTest(city, 'holtWinters', N - 6, 6), nv = splitTest(city, 'naive', N - 6, 6);
  const roCity = rolling(city, 'holtWinters', 6), roNaive = rolling(city, 'naive', 6);
  const roHelmet = rolling(helmet, 'ses', 6);
  const spread = r => ({ min: Math.min(...r.perRun.map(x => x.wmape)), max: Math.max(...r.perRun.map(x => x.wmape)) });
  return {
    hwMinCut: minCut(city, 'holtWinters'),
    hwIn: hw.inSample, hwOut: hw.outSample.wmape,
    naiveIn: nv.inSample, naiveOut: nv.outSample.wmape,
    roCity: roCity.score.wmape, roCityN: roCity.runs.length, roNaive: roNaive.score.wmape,
    helmetSpread: spread(roHelmet), helmetRo: roHelmet.score.wmape, helmetN: roHelmet.runs.length,
    cityLag1: roCity.byLag[0].wmape, cityLag6: roCity.byLag[5].wmape,
  };
}

export const IQ = [
  { q: 'Why can you not judge a forecasting model by how well it fits the history?',
    a: `<p><strong>In-sample fit rewards memorising. Each model's parameters are tuned to minimise error on the training data, so a flexible model can score brilliantly there and still forecast badly. What matters is error on data the model has never seen.</strong></p>
<ul>
<li><strong>Split the history:</strong> fit and tune on the training window, forecast the test window without looking at it, and score only the test window.</li>
<li><strong>No leakage:</strong> no parameters, outlier rules or model choices may be set by peeking at the test window, or the score is optimistic.</li>
<li><strong>Score the horizon you use:</strong> one-step-ahead fit is easier than forecasting several months out from one cut-off.</li>
</ul>
<p><strong>Example (this module, CITY-BIKE @ DC-NORTH):</strong></p>
<table>
<tr><th>Model</th><th>Fit on history</th><th>Forecast of 6 hidden months</th></tr>
<tr><td>Holt–Winters</td><td>8.5% (in-sample)</td><td>10.9%</td></tr>
<tr><td>Naïve</td><td>19.3% (one step ahead)</td><td>41.4%</td></tr>
</table>
<p>Naïve looks tolerable one month ahead, but from one cut-off it repeats the last month straight through the season.</p>
<p><strong>Key takeaway:</strong> out-of-sample, at the horizon you use, with no leakage.</p>`,
    tip: 'Use the words "out-of-sample" and "leakage", and say that parameters must be re-tuned on the training window only.' },
  { q: 'What is a rolling-origin backtest and why is it better than a single holdout?',
    a: `<p><strong>A single holdout scores a model on one cut-off, one window that may happen to be easy or hard. A rolling-origin backtest repeats the test from several cut-offs: train up to cut-off 1, forecast, score; move the cut-off forward, refit, forecast, score; and so on. Pooling the scores gives a steadier estimate, and error by lag comes with it.</strong></p>
<ol>
<li><strong>Cut-off 1:</strong> train on history up to it, forecast the next h periods, score them.</li>
<li><strong>Move forward:</strong> shift the cut-off by one period (or more), refit on the longer history, forecast, score.</li>
<li><strong>Pool:</strong> combine all the scores.</li>
</ol>
<ul>
<li><strong>Time order is kept:</strong> the model never trains on the future, unlike random k-fold cross-validation.</li>
<li><strong>Error by lag for free:</strong> every forecast knows how far ahead it was made.</li>
</ul>
<p><strong>Example (this module):</strong></p>
<ul>
<li><strong>One cut-off is one draw:</strong> SES on HELMET @ DC-NORTH, across <strong>12</strong> cut-offs, scores anywhere from <strong>1.8%</strong> to <strong>7.7%</strong> on its 6-month test; pooled it is <strong>4.7%</strong>. A single holdout could have told either story.</li>
<li><strong>Error by lag:</strong> Holt–Winters on CITY-BIKE scores <strong>8.2%</strong> at lag 1 and <strong>14.1%</strong> at lag 6.</li>
</ul>
<p><strong>Key takeaway:</strong> several origins, time order kept, scores pooled; that is what best-fit selection should use.</p>`,
    tip: 'Mention that the order of time is preserved: you never train on the future, unlike random k-fold.' },
  { q: 'How long should the test window be, and how many origins?',
    a: `<p><strong>The test window should cover the horizon at which decisions are made: if supply commits three months out, the backtest must include three-month-ahead forecasts. More origins give a steadier score but need more history, and every origin's training window must still be long enough for the model.</strong></p>
<ul>
<li><strong>Test length:</strong> match the lead time of the decision the forecast drives.</li>
<li><strong>Number of origins:</strong> more is steadier, but each one shortens the training window.</li>
<li><strong>Minimum training length:</strong> a seasonal model needs at least two full seasons before the first cut-off.</li>
<li><strong>A common compromise (general practice):</strong> with three years of monthly data, a handful of origins with a 6-month test window.</li>
</ul>
<p><strong>Example (this module):</strong> Holt–Winters needs <strong>26</strong> months of training, so on 36 months of CITY-BIKE history it gets only <strong>5</strong> origins. Pooled over those, it scores <strong>10.2%</strong>, against <strong>41.9%</strong> for naïve.</p>
<p><strong>What is the trade-off?</strong> More origins and a longer test window mean a more reliable score, but less training data per origin; with short histories the seasonal models get few or no origins at all.</p>
<p><strong>Key takeaway:</strong> test at the decision's lead time, with as many origins as the model's minimum history allows.</p>`,
    tip: 'Link test horizon to lead time: it shows you think about how the forecast is used.' },
];

export function mount(container) {
  container.innerHTML = createModuleShell({
    tag: 'Demand Planning · Accuracy & Best Fit',
    title: 'Backtesting & Holdout',
    subtitle: 'A model is only as good as its forecasts of months it has not seen. Hide the recent past, refit on what is left, forecast the hidden months and score them — then repeat from several cut-offs.',
    tabs: [
      { id: 'live', label: '⏪ Slide the cut-off' },
      { id: 'why', label: '🧪 Train vs test', content: whyTab() },
      { id: 'roll', label: '🔁 Rolling origin & o9', content: rollTab() },
      { id: 'iq', label: '🎯 Interview Q&A' },
    ],
  });
  container.querySelector('#tab-iq').innerHTML = createIQSection(IQ);
  return buildCanvas(container);
}

function buildCanvas(container) {
  const tab = container.querySelector('#tab-live');
  const run = getRun(), N = run.history;
  tab.innerHTML = canvasBlock({
    id: 'bt',
    height: 480,
    caption: 'Top: the white line is a real monthly history (cleansed). Everything left of the <b>cut-off</b> is the training window (blue) — the model is refitted and its parameters re-tuned on it alone. The amber window is the hidden test: the teal line is the forecast made at the cut-off, the dashed violet line the one-step-ahead fit on training. Bottom: the test WMAPE from every cut-off in the last year (the rolling-origin backtest); the amber bar is the cut-off you chose, the dashed line their pooled score.',
    controls: select('bt-series', 'Series', SERIES, SERIES[0].value) + select('bt-model', 'Model', MODEL_OPTS, 'holtWinters'),
    controls2: slider('bt-cut', 'Cut-off after', 14, N - 6, 1, N - 6) + slider('bt-h', 'Test months', 3, 12, 1, 6)
      + button('bt-prev', '◀ Earlier') + button('bt-next', 'Later ▶') + button('bt-play', '▶ Roll the origin'),
  }) + explainer(`
    <h3>What you're watching</h3>
    <p>Each time you move the cut-off the model is <strong>refitted from scratch</strong> on the training window: its parameters are re-tuned there, and the test months play no part. Then it forecasts the test window and only those months are scored. Compare the two error numbers in the cards: the in-sample error is how well the model explains months it was fitted on; the out-of-sample error is the honest one.</p>
    <p>One cut-off is one draw. Press <strong>Roll the origin</strong>: the cut-off steps through the last year and the score moves around — that spread is why best-fit selection pools several origins. A seasonal model cannot start until it has two full seasons to learn from; slide the cut-off left with Holt–Winters to see it refuse.</p>
    <p><strong>Interview angle:</strong> "out-of-sample, rolling origin, error by lag, no leakage" — and the test horizon should match the lead time the forecast serves.</p>`);

  const canvas = tab.querySelector('#bt-canvas');
  const ctx = canvas.getContext('2d');
  const $ = s => tab.querySelector(s);
  let key = SERIES[0].value, model = 'holtWinters', cut = N - 6, h = 6, hover = null, geo = null, roll = null, raf = null, playAt = 0, playIdx = -1;
  const cache = new Map();
  const getRoll = () => { const k = `${key}|${model}|${h}`; if (!cache.has(k)) cache.set(k, rolling(yOf(run, key), model, h)); return cache.get(k); };

  function draw() {
    const y = yOf(run, key), mc = minCut(y, model), sp = splitTest(y, model, cut, h);
    roll = getRoll();
    clear(ctx);
    drawLegend(ctx, 56, 14, [
      { label: 'Actual (cleansed)', color: DPV.actual }, { label: 'Fit on training, one step ahead', color: DPV.fitted, dash: [4, 3] },
      { label: 'Forecast made at the cut-off', color: DPV.forecast },
    ]);
    const fc = sp ? Array(cut).fill(null).concat(sp.forecast) : [];
    geo = drawLineChart(ctx, { x: 56, y: 32, w: 744, h: 220 }, {
      labels: run.labels.slice(0, N),
      series: [
        { values: y, color: DPV.actual, width: 1.6 },
        ...(sp ? [{ values: sp.fitted, color: DPV.fitted, dash: [4, 3], width: 1.4 }, { values: fc.slice(0, Math.min(N, cut + h)), from: 0, color: DPV.forecast, width: 2.6, dots: true }] : []),
      ],
      windows: [
        { from: 0, to: cut - 1, label: 'training', color: C.blue },
        { from: cut, to: Math.min(N - 1, cut + h - 1), label: '▸ cut-off · test (hidden)', color: DPV.holdout },
      ],
      vlines: [{ t: cut - 0.5, color: DPV.warn, dash: [4, 3] }],
      cursor: hover, yMin: 0,
    });
    if (!sp) {
      ctx.fillStyle = 'rgba(10,14,26,0.9)'; ctx.fillRect(110, 122, 636, 28);
      ctx.fillStyle = C.red; ctx.font = 'bold 12px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(`${MODELS[model].label} needs at least ${mc} months of training — move the cut-off right`, 56 + 372, 136); ctx.textBaseline = 'alphabetic';
    }
    // rolling origin bars
    ctx.fillStyle = DPV.text; ctx.font = 'bold 11px system-ui'; ctx.textAlign = 'left';
    ctx.fillText(`Rolling origin — test WMAPE (${h} months ahead) from each cut-off (labelled by the last training month)`, 56, 300);
    if (roll) {
      const vals = roll.perRun.map(r => r.wmape);
      const hi = roll.perRun.findIndex(r => r.cut === cut);
      const g2 = drawBars(ctx, { x: 56, y: 314, w: 744, h: 126 }, {
        labels: roll.perRun.map(r => run.labels[r.cut - 1]), values: vals, yMin: 0, yFmt: v => pct(v, 0), valueFmt: v => pct(v, 1),
        colorOf: (_, i) => (i === hi ? C.amber : C.violet), highlight: hi >= 0 ? hi : null,
      });
      const ly = g2.yOf(roll.score.wmape);
      ctx.save(); ctx.strokeStyle = DPV.forecast; ctx.setLineDash([5, 4]); ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(56, ly); ctx.lineTo(800, ly); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = DPV.forecast; ctx.font = 'bold 11px system-ui'; ctx.textAlign = 'right'; ctx.fillText(`- - pooled ${pct(roll.score.wmape)}`, 800, 300);
      ctx.restore();
    } else {
      ctx.fillStyle = DPV.muted; ctx.font = '11px system-ui'; ctx.fillText('Not enough history for any cut-off with this model and test length.', 56, 370);
    }
    $('#bt-cut-val').textContent = run.labels[cut - 1];
    $('#bt-h-val').textContent = h;
    $('#bt-status').textContent = hover == null
      ? `Training: ${run.labels[0]} – ${run.labels[cut - 1]} (${cut} months) · testing: ${run.labels[cut]} – ${run.labels[Math.min(N - 1, cut + h - 1)]} · hover the chart`
      : `${run.labels[hover]} · actual ${fmt(y[hover])}${sp && hover >= cut && hover < cut + h ? ` · forecast ${fmt(sp.forecast[hover - cut], 1)} (lag ${hover - cut + 1})` : sp && sp.fitted[hover] != null && hover < cut ? ` · one-step fit ${fmt(sp.fitted[hover], 1)}` : ''}`;
    const p = sp ? Object.entries(sp.params).filter(([k]) => k !== 'm' && k !== 'seasonal').map(([k, v]) => `${k} = ${v}`).join(', ') : '';
    $('#bt-ledger').innerHTML = cards([
      { color: C.violet, title: 'In-sample error (training)', body: sp ? `<b>${pct(sp.inSample)}</b> WMAPE of the one-step-ahead fit on the ${cut} training months. Parameters tuned here: ${p || 'none'}.` : '—' },
      { color: C.amber, title: 'Out-of-sample error (hidden test)', body: sp ? `<b>${pct(sp.outSample.wmape)}</b> WMAPE on ${sp.test.length} months it never saw, bias <b>${sp.outSample.bias >= 0 ? '+' : ''}${pct(sp.outSample.bias)}</b>.` : '—' },
      { color: C.teal, title: 'Rolling-origin backtest', body: roll ? `<b>${pct(roll.score.wmape)}</b> pooled over <b>${roll.runs.length}</b> cut-offs; single cut-offs range <b>${pct(Math.min(...roll.perRun.map(r => r.wmape)))}</b> – <b>${pct(Math.max(...roll.perRun.map(r => r.wmape)))}</b>.` : '—' },
      { color: C.blue, title: 'Error by lag (rolling origin)', body: roll ? `Lag 1: <b>${pct(roll.byLag[0].wmape)}</b> · lag ${h}: <b>${pct(roll.byLag[h - 1].wmape)}</b>. Each forecast is tagged with how far ahead it was made.` : '—' },
    ]);
  }

  const setCut = c => { cut = Math.max(14, Math.min(N - h, c)); $('#bt-cut').value = cut; draw(); };
  const stop = () => { if (raf != null) cancelAnimationFrame(raf); raf = null; playIdx = -1; $('#bt-play').textContent = '▶ Roll the origin'; };
  function step(now) {
    if (!roll) { stop(); return; }
    if (now - playAt > 700) {
      playAt = now; playIdx++;
      if (playIdx >= roll.perRun.length) { stop(); return; }
      setCut(roll.perRun[playIdx].cut);
    }
    raf = requestAnimationFrame(step);
  }
  $('#bt-series').addEventListener('change', e => { stop(); key = e.target.value; draw(); });
  $('#bt-model').addEventListener('change', e => { stop(); model = e.target.value; draw(); });
  $('#bt-cut').addEventListener('input', e => { stop(); setCut(+e.target.value); });
  $('#bt-h').addEventListener('input', e => { stop(); h = +e.target.value; $('#bt-cut').max = N - h; setCut(Math.min(cut, N - h)); });
  $('#bt-prev').addEventListener('click', () => { stop(); setCut(cut - 1); });
  $('#bt-next').addEventListener('click', () => { stop(); setCut(cut + 1); });
  $('#bt-play').addEventListener('click', () => {
    if (raf != null) { stop(); return; }
    roll = getRoll(); if (!roll) return;
    playIdx = -1; playAt = 0; $('#bt-play').textContent = '⏸ Stop'; raf = requestAnimationFrame(step);
  });
  canvas.addEventListener('mousemove', e => { if (!geo) return; const pt = canvasPoint(canvas, e); hover = pt.y < 262 ? geo.tAt(pt.x) : null; draw(); });
  canvas.addEventListener('mouseleave', () => { hover = null; draw(); });
  draw();
  return () => stop();
}

function whyTab() {
  const f = FACTS();
  return scroll(
    section('Training and testing periods', 'Time series are split by time, never at random: the model may only learn from the past of whatever it forecasts.',
      table(['Window', 'Used for', 'Must not'], [
        ['Training', 'Fitting the model and tuning its parameters (α, β, γ, AR order…) — here by lowest one-step-ahead error.', 'Contain any month you later score on.'],
        ['Testing (holdout)', 'Scoring: forecast it from the cut-off and compare with the actuals.', 'Influence anything — parameters, model choice, outlier rules. Then it is no longer a test.'],
        ['Production', 'After the model is chosen, refit on all history and forecast the real future.', '—'],
      ])) +
    section('A true testing set', 'Why in-sample error flatters a model.',
      cards([
        { color: C.violet, title: 'In-sample', body: `Holt–Winters on CITY-BIKE @ DC-NORTH, trained to ${getRun().labels[getRun().history - 7]}: one-step-ahead WMAPE on the training months <b>${pct(f.hwIn)}</b>.` },
        { color: C.amber, title: 'Out-of-sample', body: `The same model, scored on the 6 hidden months: <b>${pct(f.hwOut)}</b>. The test is the number to believe.` },
        { color: C.red, title: 'One-step fit is not h-step accuracy', body: `A naïve forecast's one-step-ahead error on CITY-BIKE is <b>${pct(f.naiveIn)}</b> — each month it only has to guess one month ahead. Forecasting 6 months from one cut-off it misses by <b>${pct(f.naiveOut)}</b>, because it repeats the last month straight through a season. Score the horizon you will actually use.` },
      ])) +
    section('Leakage — the ways a test stops being a test', '',
      table(['Leak', 'Example', 'Fix'], [
        ['Tuning on all data', 'Grid-searching α on 36 months, then "testing" on the last 6.', 'Re-tune inside every training window (this tool does).'],
        ['Cleansing with the future', 'Outlier bands computed from a window that includes test months.', 'Cleanse with information available at the cut-off.'],
        ['Choosing by peeking', 'Trying ten models on the test set and reporting the best score as "expected accuracy".', 'Select on a backtest, confirm on a later, untouched period.'],
        ['Future drivers you would not have known', 'Using actual weather or actual promo volumes in the test.', 'Use the driver values that were known (or planned) at the cut-off.'],
      ])) +
    section('Worked example', 'A 6-month holdout by hand.',
      prose('<p>36 months of history; cut-off after month 30. Fit the model on months 1–30 only — including choosing its parameters. Forecast months 31–36 in one go from month 30 (month 31 is lag 1, month 36 is lag 6). Suppose actuals total 1,200 and the absolute errors total 96: holdout WMAPE = 96 ÷ 1,200 = 8%. Move the cut-off to month 29 and repeat; three such origins pool 18 forecasts into one score.</p>'))
  );
}

function rollTab() {
  const f = FACTS();
  return scroll(
    section('Rolling origin', 'Repeat the holdout from several cut-offs and pool the forecasts.',
      cards([
        { color: C.teal, title: 'One cut-off is one draw', body: `SES on HELMET @ DC-NORTH: across ${f.helmetN} cut-offs the 6-month test WMAPE ranges from <b>${pct(f.helmetSpread.min)}</b> to <b>${pct(f.helmetSpread.max)}</b>; pooled it is <b>${pct(f.helmetRo)}</b>. A single holdout could have told either story.` },
        { color: C.violet, title: 'Seasonal models need two seasons', body: `Holt–Winters can only be fitted from <b>${f.hwMinCut}</b> months of training, so on 36 months it gets <b>${f.roCityN}</b> origins, pooled WMAPE <b>${pct(f.roCity)}</b> on CITY-BIKE, versus <b>${pct(f.roNaive)}</b> for naïve.` },
        { color: C.blue, title: 'Error by lag comes free', body: `Every pooled forecast knows how far ahead it was made. Holt–Winters on CITY-BIKE: lag 1 <b>${pct(f.cityLag1)}</b>, lag 6 <b>${pct(f.cityLag6)}</b>. See <a href="#dp-lag-accuracy">Lag &amp; Forecast Versions</a>.` },
      ])) +
    section('Choosing the design', '',
      table(['Choice', 'Typical', 'Trade-off'], [
        ['Test horizon h', 'The lead time the forecast serves (here 6 months)', 'Longer h tests what supply needs but leaves fewer origins.'],
        ['Number of origins', '3–12 for monthly data', 'More origins = steadier score, but earlier cut-offs train on less data.'],
        ['Refit at each origin', 'Yes, with parameters re-tuned', 'Slower, but the only honest way; fixed parameters leak.'],
        ['Metric', 'WMAPE; cumulative error for intermittent items', 'Period WMAPE rewards forecasting zero on lumpy parts.'],
      ])) +
    section('Common misconceptions', '',
      table(['Belief', 'Reality'], [
        ['The model with the best fit to history is the best model.', `In-sample fit rewards memorising, and one-step fit flatters further: naïve's one-step error on CITY-BIKE is ${pct(f.naiveIn)}, its 6-month error ${pct(f.naiveOut)}.`],
        ['Randomly shuffled k-fold is fine for time series.', 'It trains on the future to predict the past. Keep time order: rolling origin.'],
        ['One holdout is enough.', `Scores move with the cut-off (HELMET: ${pct(f.helmetSpread.min)} – ${pct(f.helmetSpread.max)}). Pool several origins.`],
        ['Backtest error is the accuracy we will get.', 'It is an estimate on the past. Demand can change; keep measuring the live forecast at its lag.'],
      ])) +
    section('In o9 (map level)', '',
      prose('<p>The o9 DP Product Guide lists <strong>Backtesting</strong> as a capability of the statistical forecasting workflow (alongside best-fit, stat rule evaluation and forecast reasonability), but its body does not describe how o9 configures it — so this module teaches the method, not o9 screens. The engine here uses 3 origins × 6 months to pick each series\' best fit (see <a href="#dp-best-fit">Best-Fit Model Selection</a>); the canvas uses up to 12 origins to show the spread. The Guide does note that ML forecast decomposition is not available for backtesting runs.</p>'))
  );
}
