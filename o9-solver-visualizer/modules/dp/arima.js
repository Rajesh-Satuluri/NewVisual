// dp/arima.js — ARIMA & Stationarity (Statistical Models).
// Canvas: difference a real engine series 0, 1 or 2 times and watch it
// become stationary — the differenced series with the mean of each half, its
// autocorrelation (ACF) bars, the stationarity hints for d = 0/1/2, and the
// ARIMA(p, d, 0) fit and forecast back on the original scale. difference,
// stationarity and arima come from sim/dp/regression.js, acf from
// sim/dp/segmentation.js.
import { createModuleShell, createIQSection } from '../../components/module-shell.js';
import { clear, drawLineChart, drawBars, drawGroupedBars, drawLegend, canvasPoint, DPV, fmt, pct } from '../../components/dp-viz.js';
import { fitModel } from '../../sim/dp/models.js';
import { holdout } from '../../sim/dp/backtest.js';
import { difference, stationarity } from '../../sim/dp/regression.js';
import { acf } from '../../sim/dp/segmentation.js';
import { mean } from '../../sim/dp/util.js';
import { getRun, groupOf, C, cards, table, section, prose, scroll, canvasBlock, explainer, select, button } from './shared.js';

const SERIES = [
  { value: 'E-BIKE@DC-NORTH', label: 'E-BIKE @ DC-NORTH — trending' },
  { value: 'HELMET@DC-NORTH', label: 'HELMET @ DC-NORTH — stable' },
  { value: 'CITY-BIKE@DC-NORTH', label: 'CITY-BIKE @ DC-NORTH — seasonal' },
];
const P_OPTS = [{ value: '1', label: 'p = 1 (one lag)' }, { value: '2', label: 'p = 2 (two lags)' }];

/** ACF of a series at lags 1 … maxLag. */
export const acfBars = (w, maxLag = 12) => Array.from({ length: maxLag }, (_, i) => acf(w, i + 1));

export function FACTS(run = getRun()) {
  const y = key => run.groups.find(g => g.key === key).cleansed;
  const ebike = y('E-BIKE@DC-NORTH'), helmet = y('HELMET@DC-NORTH'), city = y('CITY-BIKE@DC-NORTH');
  const st = (s, d) => stationarity(difference(s, d));
  const ho = (s, p, d) => holdout(s, 'arima', { p, d }, 6, false).score.wmape;
  return {
    ebike: [0, 1, 2].map(d => st(ebike, d)), helmet: [0, 1, 2].map(d => st(helmet, d)), city: [0, 1, 2].map(d => st(city, d)),
    cityAcf12: [0, 1].map(d => acf(difference(city, d), 12)),
    ebikeHo: { d0: ho(ebike, 1, 0), d1: ho(ebike, 1, 1), d2: ho(ebike, 1, 2) },
    helmetHo: { d0: ho(helmet, 1, 0), d1: ho(helmet, 1, 1), d2: ho(helmet, 1, 2) },
    ebikeWinner: run.groups.find(g => g.key === 'E-BIKE@DC-NORTH').chosen,
    ebikeWinnerParams: run.groups.find(g => g.key === 'E-BIKE@DC-NORTH').winner.params,
    ebikeDiffMean: mean(difference(ebike, 1)),
    ebikeSlope: run.groups.find(g => g.key === 'E-BIKE@DC-NORTH').profile.trend.slope,
  };
}

export const IQ = [
  { q: 'What does ARIMA(p, d, q) stand for, and what does each parameter mean?',
    a: `<p><strong>AutoRegressive Integrated Moving Average. It forecasts a series from its own past values and its past forecast errors, after differencing the series to make it stationary. p, d and q are the orders of the three parts.</strong></p>
<ul>
<li><strong>p, the autoregressive (AR) order:</strong> how many past values of the differenced series predict the next one.</li>
<li><strong>d, the integrated (I) order:</strong> how many times the series is differenced to make it stationary. The course's quiz answer: "I" signifies the order of differencing.</li>
<li><strong>q, the moving-average (MA) order:</strong> how many past forecast errors enter the prediction.</li>
</ul>
<p><strong>A common confusion:</strong> the MA part is about past <em>errors</em>, not the moving-average forecast method.</p>
<p><strong>Example (this module's engine run):</strong> E-BIKE @ DC-NORTH, a trending series, is won by ARIMA with <strong>p = 2, d = 1</strong>: difference once to remove the trend, then predict each change from the two previous changes.</p>
<p><strong>Key takeaway:</strong> p past values, d differences, q past errors.</p>`,
    tip: 'Note that the MA in ARIMA is about past errors, not the moving-average forecast: interviewers check for that confusion.' },
  { q: 'What does the "I" (integrated) mean, and why does ARIMA need stationarity?',
    a: `<p><strong>AR and MA models assume the series is stationary: a constant mean and variance, and a correlation pattern that does not change over time. A trending series is not, because its mean drifts. Differencing removes the trend; the model is fitted on the differences and then "integrated" (summed back up) to forecast on the original scale.</strong></p>
<ul>
<li><strong>Why stationarity:</strong> the AR and MA coefficients describe a fixed relationship; if the mean keeps moving, there is no fixed relationship to estimate.</li>
<li><strong>Differencing:</strong> w<sub>t</sub> = y<sub>t</sub> − y<sub>t−1</sub> turns a linear trend into a roughly constant series of changes.</li>
<li><strong>Integration:</strong> forecasts of the changes are added back, step by step, to the last actual.</li>
<li><strong>d:</strong> the number of times the series is differenced. The course notes higher differencing can be used, but one difference is enough for a linear trend.</li>
</ul>
<p><strong>Example (this module, E-BIKE @ DC-NORTH):</strong> before differencing, the two halves of the history differ by <strong>1.66</strong> standard deviations, a clear trend. After one difference, the changes average <strong>2.29</strong> units a month, almost exactly the <strong>2.28</strong> slope of a straight line through the history, with no drift left.</p>
<p><strong>Key takeaway:</strong> difference to fit, integrate to forecast.</p>`,
    tip: 'Say "difference to fit, integrate to forecast".' },
  { q: 'How do you tell whether a series is stationary, and what is over-differencing?',
    a: `<p><strong>Plot the series and its autocorrelation function (ACF): a drifting mean, or an ACF that starts near 1 and decays slowly, means non-stationary. Difference once and check again. Over-differencing means differencing a series that was already stationary; it pushes the lag-1 autocorrelation well below −0.5 and makes forecasts worse.</strong></p>
<ul>
<li><strong>Visual checks:</strong> a drifting mean or a widening spread in the time plot; a slowly decaying ACF.</li>
<li><strong>Formal tests (general practice):</strong> augmented Dickey–Fuller and KPSS.</li>
<li><strong>Look at the whole ACF:</strong> a seasonal series can pass a lag-1 check and still have a strong lag-12 autocorrelation.</li>
<li><strong>Over-differencing:</strong> about −0.5 at lag 1 is normal after differencing the noise around a trend; a further difference pushes it well below that and forecast error grows. Confirm with a holdout.</li>
</ul>
<p><strong>Example (this module):</strong></p>
<table>
<tr><th>Series</th><th>Lag-1 ACF: d = 0</th><th>d = 1</th><th>d = 2</th><th>Holdout WMAPE: d = 0</th><th>d = 1</th><th>d = 2</th></tr>
<tr><td>E-BIKE (trend)</td><td>0.85</td><td>−0.55</td><td>−0.71</td><td>8.4%</td><td>7.4%</td><td>16.1%</td></tr>
<tr><td>HELMET (stable)</td><td>0.03</td><td>−0.39</td><td>−0.56</td><td>7.3%</td><td>10.3%</td><td>51.8%</td></tr>
</table>
<p>E-BIKE needs one difference and is over-differenced at two. HELMET was stationary from the start, so every difference makes it worse. CITY-BIKE shows the seasonal trap: after one difference its lag-12 ACF is still <strong>0.55</strong>.</p>
<p><strong>Key takeaway:</strong> a slowly decaying ACF means difference; if one more difference drives lag 1 well below −0.5 and the holdout gets worse, you went too far.</p>`,
    tip: 'Mention the slowly decaying ACF: it is the classic visual cue.' },
];

export function mount(container) {
  container.innerHTML = createModuleShell({
    tag: 'Demand Planning · Statistical Models',
    title: 'ARIMA & Stationarity',
    subtitle: 'ARIMA forecasts a series from its own past values and past errors — but only once the series is stationary. Differencing removes the trend; the model is fitted on the differences and integrated back to the original scale.',
    tabs: [
      { id: 'live', label: '🔁 Difference until stationary' },
      { id: 'theory', label: '🧮 ARIMA(p, d, q) explained', content: theoryTab() },
      { id: 'acf', label: '📊 Reading the ACF', content: acfTab() },
      { id: 'iq', label: '🎯 Interview Q&A' },
    ],
  });
  container.querySelector('#tab-iq').innerHTML = createIQSection(IQ);
  return buildCanvas(container);
}

function buildCanvas(container) {
  const tab = container.querySelector('#tab-live');
  tab.innerHTML = canvasBlock({
    id: 'ar',
    height: 580,
    caption: 'Top: the engine series after <b>d</b> differences (d = 0 is the series itself); the amber segments are the mean of each half — far apart means the mean drifts. Middle left: the <b>autocorrelation</b> of that series at lags 1–12, with the ±2/√n band inside which a bar is indistinguishable from noise. Middle right: the two stationarity hints the engine checks, for d = 0, 1 and 2. Bottom: the ARIMA(p, d, 0) one-step-ahead fit and 12-month forecast, integrated back to units.',
    controls: select('ar-series', 'Series', SERIES, SERIES[0].value) + select('ar-p', 'AR order', P_OPTS, '1'),
    controls2: button('ar-d0', 'd = 0 (as is)') + button('ar-d1', 'd = 1 (difference once)') + button('ar-d2', 'd = 2 (difference twice)'),
  }) + explainer(`
    <h3>What you're watching</h3>
    <p>With <strong>d = 0</strong> a trending series has a drifting mean (the two halves sit far apart) and an ACF that decays slowly from near 1 — it remembers everything, the signature of non-stationarity. Difference once and you are looking at <em>month-on-month changes</em>: for a linear trend those hover around a constant, so the halves line up and the ACF collapses.</p>
    <p>Difference <strong>again</strong> and lag 1 goes strongly negative — the series has been over-differenced, and the forecast gets worse. On HELMET, already stationary, any differencing is over-differencing. On CITY-BIKE one difference fixes the mean but the bar at lag 12 stays tall: the yearly season is still there, which a plain difference cannot remove.</p>
    <p><strong>Interview angle:</strong> difference to fit, integrate to forecast; use the smallest d that makes the series stationary.</p>`);

  const canvas = tab.querySelector('#ar-canvas');
  const ctx = canvas.getContext('2d');
  const run = getRun();
  const N = run.history, H = run.horizon;
  const $ = s => tab.querySelector(s);
  let key = SERIES[0].value, d = 0, p = 1, hover = null, geoTop = null, geoBot = null;

  function draw() {
    const y = groupOf(key).cleansed;
    const w = difference(y, d);
    const st = stationarity(w);
    const half = Math.floor(w.length / 2);
    const m1 = mean(w.slice(0, half)), m2 = mean(w.slice(half));
    const aligned = [...Array(d).fill(null), ...w];
    clear(ctx);
    ctx.fillStyle = DPV.muted; ctx.font = '10px system-ui'; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.fillText(d === 0 ? 'The series as it is (d = 0)' : d === 1 ? 'First difference: y_t − y_t−1 (month-on-month change)' : 'Second difference: the change in the change', 56, 18);
    geoTop = drawLineChart(ctx, { x: 56, y: 28, w: 744, h: 150 }, {
      labels: run.labels.slice(0, N),
      series: [
        { values: aligned, color: DPV.actual, width: 1.5, dots: true, dotR: 1.6 },
        { values: aligned.map((v, t) => (t >= d && t < d + half ? m1 : null)), color: C.amber, width: 2.4 },
        { values: aligned.map((v, t) => (t >= d + half ? m2 : null)), color: C.amber, width: 2.4 },
      ],
      cursor: hover,
    });
    // verdict badge
    const ok = st.likelyStationary;
    const badge = ok ? 'LIKELY STATIONARY' : 'NOT STATIONARY';
    ctx.font = 'bold 10px system-ui';
    const bw = ctx.measureText(badge).width + 16;
    ctx.fillStyle = ok ? 'rgba(16,185,129,0.2)' : 'rgba(248,113,113,0.2)';
    ctx.fillRect(800 - bw, 6, bw, 18);
    ctx.fillStyle = ok ? DPV.good : DPV.bad; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(badge, 800 - bw / 2, 15);

    // ACF
    const bars = acfBars(w, 12), band = 2 / Math.sqrt(w.length);
    ctx.fillStyle = DPV.muted; ctx.font = '10px system-ui'; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.fillText(`Autocorrelation of the series above (n = ${w.length})`, 56, 224);
    const g = drawBars(ctx, { x: 56, y: 234, w: 420, h: 120 }, {
      labels: bars.map((_, i) => `${i + 1}`), values: bars, yMin: -1, yMax: 1, valueFmt: false, yFmt: v => v.toFixed(1),
      colorOf: (v, i) => (Math.abs(v) > band ? (i === 11 ? C.pink : v > 0 ? C.amber : C.blue) : C.slate),
    });
    ctx.strokeStyle = DPV.muted; ctx.setLineDash([4, 3]); ctx.lineWidth = 1;
    for (const b of [band, -band]) { const yy = g.yOf(b); ctx.beginPath(); ctx.moveTo(56, yy); ctx.lineTo(476, yy); ctx.stroke(); }
    ctx.setLineDash([]);
    ctx.fillStyle = DPV.muted; ctx.textAlign = 'center'; ctx.fillText('lag (months)', 266, 380);

    // stationarity hints for d = 0, 1, 2
    const all = [0, 1, 2].map(k => stationarity(difference(y, k)));
    ctx.textAlign = 'left'; ctx.fillText('Engine hints by d (stationary if lag-1 ACF < 0.5 and |shift| < 1)', 520, 224);
    drawGroupedBars(ctx, { x: 548, y: 234, w: 252, h: 120 }, {
      labels: ['d = 0', 'd = 1', 'd = 2'],
      groups: [
        { label: 'lag-1 ACF', values: all.map(s => s.acf1), color: C.amber },
        { label: 'mean shift (sd)', values: all.map(s => s.meanShift), color: C.violet },
      ],
      yFmt: v => v.toFixed(1),
    });
    drawLegend(ctx, 548, 392, [{ label: 'lag-1 ACF', color: C.amber, kind: 'box' }, { label: 'mean shift between halves (in sd)', color: C.violet, kind: 'box' }], { gap: 10 });
    ctx.strokeStyle = C.amber; ctx.lineWidth = 2; ctx.strokeRect(548 + (252 / 3) * d + 2, 232, 252 / 3 - 4, 124);

    // ARIMA fit on the original scale
    const m = fitModel('arima', y, { p, d }, H);
    ctx.fillStyle = DPV.muted; ctx.font = '10px system-ui'; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.fillText(`ARIMA(${p}, ${d}, 0) on the original scale — fit one step ahead, forecast integrated back`, 56, 422);
    geoBot = drawLineChart(ctx, { x: 56, y: 432, w: 744, h: 120 }, {
      labels: run.labels,
      series: [
        { values: y, color: DPV.actual, width: 1.5 },
        { values: m.fitted, color: DPV.fitted, dash: [4, 3], width: 1.4 },
        { values: m.forecast, from: N, color: DPV.forecast, width: 2.4 },
      ],
      windows: [{ from: N, to: N + H - 1, label: 'forecast', color: DPV.forecast }],
      cursor: hover,
    });

    const ho = holdout(y, 'arima', { p, d }, 6, false).score;
    ['d0', 'd1', 'd2'].forEach((id, k) => $(`#ar-${id}`).classList.toggle('active', k === d));
    $('#ar-status').textContent = hover == null
      ? `d = ${d}: lag-1 ACF ${fmt(st.acf1, 2)}, mean shift ${fmt(st.meanShift, 2)} sd · hover the charts to read values`
      : `${run.labels[hover]} · actual ${hover < N ? fmt(y[hover]) : '—'}${hover < N && aligned[hover] != null && d > 0 ? ` · ${d === 1 ? 'change' : '2nd difference'} ${fmt(aligned[hover], 1)}` : ''}${hover < N && m.fitted[hover] != null ? ` · ARIMA fit ${fmt(m.fitted[hover], 1)}` : ''}${hover >= N ? ` · forecast ${fmt(m.forecast[hover - N], 1)}` : ''}`;
    $('#ar-ledger').innerHTML = cards([
      { color: ok ? C.green : C.red, title: `Stationarity at d = ${d}`, body: `Lag-1 autocorrelation <b>${fmt(st.acf1, 2)}</b>, mean shift between halves <b>${fmt(st.meanShift, 2)}</b> sd → <b>${ok ? 'likely stationary' : 'not stationary'}</b>.${d > 0 && all[d - 1].likelyStationary ? ` The series was already stationary at d = ${d - 1}: this is over-differencing.` : ''}` },
      { color: C.pink, title: 'Lag 12', body: `ACF at lag 12 = <b>${fmt(bars[11], 2)}</b>${Math.abs(bars[11]) > band ? ' — outside the noise band: a yearly pattern remains.' : ' — inside the noise band.'}` },
      { color: C.violet, title: `AR(${p}) on the ${d === 0 ? 'series' : 'differences'}`, body: `w<sub>t</sub> = ${fmt(m.state.c, 2)} ${m.state.phi.map((v, i) => `${v < 0 ? '−' : '+'} ${fmt(Math.abs(v), 2)}·w<sub>t−${i + 1}</sub>`).join(' ')}, where w is the ${d === 0 ? 'series itself' : d === 1 ? 'monthly change' : 'second difference'}.` },
      { color: C.teal, title: 'Holdout (last 6 months hidden)', body: `ARIMA(${p}, ${d}, 0) WMAPE <b>${pct(ho.wmape)}</b>, bias <b>${ho.bias >= 0 ? '+' : ''}${pct(ho.bias)}</b>.` },
    ]);
  }

  for (const k of [0, 1, 2]) $(`#ar-d${k}`).addEventListener('click', () => { d = k; draw(); });
  $('#ar-series').addEventListener('change', e => { key = e.target.value; draw(); });
  $('#ar-p').addEventListener('change', e => { p = +e.target.value; draw(); });
  canvas.addEventListener('mousemove', e => {
    const pt = canvasPoint(canvas, e);
    hover = pt.y < 200 && geoTop ? geoTop.tAt(pt.x) : pt.y > 420 && geoBot ? geoBot.tAt(pt.x) : null;
    draw();
  });
  canvas.addEventListener('mouseleave', () => { hover = null; draw(); });
  draw();
  return null;
}

function theoryTab() {
  const f = FACTS();
  const e = f.ebike;
  return scroll(
    section('ARIMA(p, d, q)', 'Three parts, three orders.',
      table(['Part', 'Order', 'What it does', 'Example'], [
        ['AR — autoregressive', 'p', 'Predicts the next value from the last p values of the (differenced) series', 'p = 1: w<sub>t</sub> = c + φ<sub>1</sub>·w<sub>t−1</sub> + ε<sub>t</sub>'],
        ['I — integrated', 'd', 'Differences the series d times to make it stationary, then sums the forecasts back up', 'd = 1: model w<sub>t</sub> = y<sub>t</sub> − y<sub>t−1</sub>'],
        ['MA — moving average', 'q', 'Adds the last q forecast errors to the prediction (not the moving-average forecast!)', 'q = 1: … + θ<sub>1</sub>·ε<sub>t−1</sub>'],
      ]) +
      prose('<p>Familiar models are special cases: ARIMA(0, 1, 0) is the naïve forecast (the change is pure noise), ARIMA(0, 1, 1) is equivalent to single exponential smoothing, and ARIMA(0, 2, 2) to Holt\'s linear trend. The illustrative engine implements <b>ARIMA(p, d, 0)</b> — differencing plus autoregression fitted by least squares — with no MA term, no seasonal ARIMA and no automatic order selection.</p>')) +
    section('Stationarity and stationarising data', 'A stationary series has a constant mean, a constant variance, and a correlation structure that does not change over time.',
      table(['E-BIKE @ DC-NORTH', 'Lag-1 ACF', 'Mean shift (sd)', 'Engine verdict'], [0, 1, 2].map(d => [
        `d = ${d}`, fmt(e[d].acf1, 2), fmt(e[d].meanShift, 2), e[d].likelyStationary ? 'likely stationary' : 'not stationary']))) +
      prose(`<p>One difference is enough: the changes have a mean of <b>${fmt(f.ebikeDiffMean, 2)}</b> units a month — close to the ${fmt(f.ebikeSlope, 2)} slope of a straight line through the history — and no drift. Its lag-1 ACF of ${fmt(e[1].acf1, 2)} is expected: differencing the random noise around a trend always gives about −0.5. The second difference pushes lag 1 to ${fmt(e[2].acf1, 2)} on a series that was already stationary: over-differenced. Higher orders of differencing are possible, but rarely needed for demand data.</p>`) +
    section('Integrating back', 'How a forecast of differences becomes a forecast of units.',
      table(['d', 'Model predicts', 'Forecast in units'], [
        ['0', 'ŷ<sub>t+1</sub> directly', 'ŷ<sub>t+1</sub>'],
        ['1', 'the change ŵ<sub>t+1</sub>', 'y<sub>t</sub> + ŵ<sub>t+1</sub>'],
        ['2', 'the change in the change ŵ<sub>t+1</sub>', '2·y<sub>t</sub> − y<sub>t−1</sub> + ŵ<sub>t+1</sub>'],
      ]) +
      prose('<p>Worked example, d = 1, AR(1): last month 120 units, the month before 116, so the last change is +4. With c = 2 and φ<sub>1</sub> = 0.5 the predicted change is 2 + 0.5 × 4 = 4, and the forecast is 120 + 4 = <b>124</b>. The next month repeats the recursion with the predicted change: 2 + 0.5 × 4 = 4 again → 128.</p>')) +
    section('Over-differencing costs accuracy', 'ARIMA(1, d, 0), last 6 months hidden.',
      table(['Series', 'd = 0', 'd = 1', 'd = 2'], [
        ['E-BIKE @ DC-NORTH (trend)', pct(f.ebikeHo.d0), pct(f.ebikeHo.d1), pct(f.ebikeHo.d2)],
        ['HELMET @ DC-NORTH (stable)', pct(f.helmetHo.d0), pct(f.helmetHo.d1), pct(f.helmetHo.d2)],
      ]) +
      prose(`<p>Differencing twice is clearly worse on both. On the stable HELMET series the undifferenced model is best — it was stationary to begin with. In the engine's best-fit run, E-BIKE @ DC-NORTH is won by ${f.ebikeWinner === 'arima' ? `ARIMA with p = ${f.ebikeWinnerParams.p}, d = ${f.ebikeWinnerParams.d}` : f.ebikeWinner}.</p>`))
  );
}

function acfTab() {
  const f = FACTS();
  return scroll(
    section('Reading ACF-style patterns', 'The autocorrelation at lag k is the correlation of the series with itself k periods earlier.',
      table(['Pattern in the ACF', 'What it means', 'What to do'], [
        ['Starts near 1 and decays very slowly', 'A trend or drifting level — not stationary', 'Difference once (d = 1)'],
        ['One significant spike at lag 1, then noise', 'Short memory around a stable mean', 'Low-order AR or MA on the series as it is'],
        ['Lag 1 pushed further negative by a difference the series did not need', 'Over-differenced (a first difference of trend + noise sits near −0.5; beyond that, suspect too many)', 'Use one fewer difference'],
        ['Tall bars at lags 12, 24 …', 'Yearly seasonality', 'Seasonal model (Holt–Winters, seasonal ARIMA, or a seasonal difference y<sub>t</sub> − y<sub>t−12</sub>)'],
        ['All bars inside ±2/√n', 'Looks like white noise — nothing left to model', 'Stop; the residual is unpredictable'],
      ])) +
    section('On the illustrative data', '',
      cards([
        { color: C.red, title: 'E-BIKE, d = 0', body: `Lag-1 ACF <b>${fmt(f.ebike[0].acf1, 2)}</b> and the halves differ by ${fmt(f.ebike[0].meanShift, 2)} standard deviations — a trend.` },
        { color: C.green, title: 'HELMET, d = 0', body: `Lag-1 ACF <b>${fmt(f.helmet[0].acf1, 2)}</b> and almost no mean shift — already stationary. Differencing only adds noise (lag 1 goes to ${fmt(f.helmet[1].acf1, 2)}).` },
        { color: C.pink, title: 'CITY-BIKE, d = 1', body: `The simple lag-1 and mean-shift check says stationary, yet the lag-12 ACF is still <b>${fmt(f.cityAcf12[1], 2)}</b> (it was ${fmt(f.cityAcf12[0], 2)} before differencing). The season survives a first difference — always look at the whole ACF, not one number.` },
      ])) +
    section('Common misconceptions', '',
      table(['Belief', 'Reality'], [
        ['The MA in ARIMA is a moving-average forecast.', 'It is a weighted sum of past forecast errors.'],
        ['More differencing makes the series "more stationary".', 'Past the right d it adds negative autocorrelation and forecast variance.'],
        ['ARIMA is more accurate than exponential smoothing.', 'They overlap (several smoothing models are ARIMA special cases). Which wins is an empirical, per-series question.'],
        ['A series that passes a stationarity check has no pattern left.', 'A lag-1 check can miss a seasonal pattern. Look at lag 12.'],
      ])) +
    section('In o9', '',
      prose('<p>ARIMA-family models are a standard part of a statistical forecasting library alongside exponential smoothing, and typically a best-fit backtest decides which one a series gets (as in this tool\'s engine). The o9 DP Product Guide does not list its individual statistical models; it names Best Fit and Backtesting as capabilities. The course also lists automatic ARIMA parameterisation among the advantages of deep-learning approaches to time series. These are taught at map level — see <a href="#dp-best-fit">Best-Fit Model Selection</a> and <a href="#dp-ml-basics">ML for Forecasting</a>.</p>'))
  );
}
