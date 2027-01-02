// dp/outliers.js — Outliers: Detect & Correct (Framing the Forecast).
// Canvas: a real engine history you can edit by dragging any month. The chosen
// detector (sim/dp/outliers.js zScore / iqr / rolling) draws its band and
// flags points; the chosen correction (correct: cap / expected / interpolate)
// produces the cleansed series; and the forecast is refit on the raw and on
// the cleansed series (backtest.tunedFit) so you can see what a spike does to
// next year. Known-cause months (promotions, Christmas) are protected unless
// you switch that off. With nothing edited and the default settings, the
// flags and corrections are exactly the engine's.
import { createModuleShell, createIQSection } from '../../components/module-shell.js';
import { clear, drawLineChart, drawBars, drawLegend, canvasPoint, DPV, fmt, pct } from '../../components/dp-viz.js';
import { zScore, iqr, rolling, correct } from '../../sim/dp/outliers.js';
import { tunedFit } from '../../sim/dp/backtest.js';
import { MODELS } from '../../sim/dp/models.js';
import { mean, sd } from '../../sim/dp/util.js';
import { getRun, groupOf, C, cards, table, section, prose, scroll, canvasBlock, explainer, slider, select, button } from './shared.js';

const SERIES = [
  { value: 'HELMET@DC-NORTH', label: 'HELMET @ DC-NORTH — stable, one keying error' },
  { value: 'KIDS-BIKE@DC-NORTH', label: 'KIDS-BIKE @ DC-NORTH — promotions' },
  { value: 'CITY-BIKE@DC-NORTH', label: 'CITY-BIKE @ DC-NORTH — seasonal' },
];
const DETECTORS = [
  { value: 'rolling', label: 'Rolling band (local mean ± k·sd)', k: 3.5, min: 1.5, max: 5 },
  { value: 'zscore', label: 'Global z-score (mean ± k·sd)', k: 3, min: 1.5, max: 5 },
  { value: 'iqr', label: 'Global IQR fence (Q1/Q3 ± k·IQR)', k: 1.5, min: 0.5, max: 3 },
];
const CORRECTIONS = [
  { value: 'expected', label: 'Replace with expected (band centre)' },
  { value: 'cap', label: 'Cap at the band limit' },
  { value: 'interpolate', label: 'Interpolate neighbours' },
];
const MODEL_OPTS = [
  { value: 'holtWinters', label: 'Holt–Winters (additive)' },
  { value: 'ses', label: 'Single exponential smoothing' },
  { value: 'best', label: 'Engine best fit for the series' },
];

// ── Pure pipeline (tested) ──────────────────────────────────────────────────
/** Known-cause months: any promotion or holiday in the group's drivers. */
export const knownCauses = (g, n) => g.drivers.promo.slice(0, n).map((p, t) => (p || g.drivers.holiday[t] ? 1 : 0));

/** Detect and correct y the way the module's controls say. */
export function detectAndCorrect(y, { detector = 'rolling', k, correction = 'expected', skip = null } = {}) {
  const spec = DETECTORS.find(d => d.value === detector);
  const kk = k ?? spec.k;
  const det = detector === 'rolling' ? rolling(y, { k: kk, skip }) : detector === 'zscore' ? zScore(y, kk) : iqr(y, kk);
  const { corrected, changes } = correct(y, det, correction);
  // score: distance from the centre in band units (sd for z / rolling; IQRs beyond the box for IQR)
  const score = y.map((v, t) => {
    if (detector === 'iqr') { const r = det.q3 - det.q1 || 1; return v > det.q3 ? (v - det.q3) / r : v < det.q1 ? -(det.q1 - v) / r : 0; }
    const unit = (det.upper[t] - det.center[t]) / kk || 1;
    return (v - det.center[t]) / unit;
  });
  return { det, corrected, changes, score, k: kk };
}

/** Refit a forecast model on a series (the engine's tuning; drivers for causal). */
export function refit(g, y, model, h = 12) {
  const name = model === 'best' ? g.winner.name : model;
  return tunedFit(name, y, g.fixedFor[name] || {}, h);
}

export function FACTS(run = getRun()) {
  const g = k => run.groups.find(x => x.key === k);
  const helm = g('HELMET@DC-NORTH'), kids = g('KIDS-BIKE@DC-NORTH');
  const N = run.history;
  const kidsWith = detectAndCorrect(kids.history, { skip: knownCauses(kids, N) });
  const kidsWithout = detectAndCorrect(kids.history, { skip: null });
  const kidsIqr = detectAndCorrect(kids.history, { detector: 'iqr' });
  const helmEngine = detectAndCorrect(helm.history, { skip: knownCauses(helm, N) });
  const s = a => a.reduce((x, v) => x + v, 0);
  const hwRaw = refit(helm, helm.history, 'holtWinters'), hwClean = refit(helm, helmEngine.corrected, 'holtWinters');
  return {
    helmChange: helmEngine.changes, engineHelmChanges: helm.changes,
    kidsChange: kidsWith.changes, engineKidsChanges: kids.changes,
    kidsWithoutFlags: kidsWithout.changes.map(c => c.t), kidsIqrFlags: kidsIqr.changes.map(c => c.t),
    kidsPromoMonths: kids.drivers.promo.slice(0, N).reduce((a, p, t) => (p ? [...a, t] : a), []),
    helmZFlags: detectAndCorrect(helm.history, { detector: 'zscore' }).changes.map(c => c.t),
    helmMeanRaw: mean(helm.history), helmMeanClean: mean(helmEngine.corrected),
    helmSdRaw: sd(helm.history), helmSdClean: sd(helmEngine.corrected),
    hwRawTotal: s(hwRaw.forecast), hwCleanTotal: s(hwClean.forecast),
    hwRawSep: hwRaw.forecast[8], hwCleanSep: hwClean.forecast[8],
    bestRawK: refit(helm, helm.history, 'best').params.k, bestCleanK: refit(helm, helmEngine.corrected, 'best').params.k,
  };
}

export const IQ = [
  { q: 'What is an outlier in demand data, and why does it matter?',
    a: `<p><strong>An outlier is a point far outside the norm for the series. In demand planning the test is whether it is repeatable demand: a keying error, a one-off bulk order or a stock-out dip is not, and models that learn from it carry the error forward.</strong></p>
<ul>
<li><strong>Typical causes:</strong> a mis-keyed quantity, a one-time order, a stock-out, a system migration.</li>
<li><strong>Why it matters:</strong> the course's own quiz answer: removing outliers avoids a skewed mean, a skewed variance, and so forecasts better.</li>
<li><strong>What it distorts:</strong> the mean and standard deviation (so safety stock), smoothing levels, seasonal indices and tuned model parameters.</li>
</ul>
<p><strong>Example (this module, HELMET @ DC-NORTH, one ×3 keying error in Sep Y2):</strong></p>
<table>
<tr><th></th><th>Raw history</th><th>Cleansed</th></tr>
<tr><td>Holt–Winters forecast, next September</td><td>178.5</td><td>132.7</td></tr>
<tr><td>Holt–Winters forecast, next 12 months</td><td>1,887</td><td>1,637</td></tr>
<tr><td>Moving-average window chosen by tuning</td><td>6 months</td><td>12 months</td></tr>
</table>
<p>The September seasonal index absorbed a one-off error, so the model forecasts a September peak every year that never existed, and even the tuning picks a different window.</p>
<p><strong>Key takeaway:</strong> an outlier is "not repeatable demand"; left in, it changes levels, seasons, parameters and safety stock.</p>`,
    tip: 'Say "not repeatable": that is the test for whether a spike should be corrected.' },
  { q: 'Compare z-score, IQR and rolling-band detection.',
    a: `<p><strong>All three flag points far from "normal"; they differ in what normal means. A z-score measures distance from the mean in standard deviations, an IQR fence uses quartiles, and a rolling band compares each point with its own neighbours. The course covers z-score and IQR filtering; the rolling band is the engine's method.</strong></p>
<table>
<tr><th>Method</th><th>Rule</th><th>Strength</th><th>Weakness</th></tr>
<tr><td>Z-score</td><td>|x − mean| > k × SD</td><td>Simple</td><td>The outlier inflates the SD it is judged against (masking); one global band ignores season</td></tr>
<tr><td>IQR fence</td><td>Below Q1 − 1.5 × IQR or above Q3 + 1.5 × IQR</td><td>Robust to the outliers themselves</td><td>Still one band for the whole series, so seasonal peaks get flagged</td></tr>
<tr><td>Rolling band</td><td>Compare each point with its neighbours (excluding itself)</td><td>Follows level and season, catches local anomalies</td><td>Narrow at the edges of the history, where neighbours exist on one side only</td></tr>
</table>
<p><strong>Known causes must be excluded:</strong> whatever the method, promotion and holiday months must be protected, or the detector "corrects" real demand.</p>
<p><strong>Example (this module's engine data):</strong></p>
<ul>
<li><strong>HELMET Sep Y2 (405):</strong> caught by every method, and corrected to 133.</li>
<li><strong>KIDS-BIKE, global IQR fence:</strong> flags <strong>4 of the 6</strong> promotion months (Apr Y1, Apr Y2, Apr Y3, Oct Y3): real demand, wrongly flagged.</li>
<li><strong>KIDS-BIKE Feb Y1:</strong> the rolling band corrects 95 to 73. This is the second month of history, so the band is narrow; a planner should confirm before accepting.</li>
</ul>
<p><strong>Key takeaway:</strong> prefer local, robust detection, and always protect months with a known cause.</p>`,
    tip: 'Mention masking (the outlier inflates the SD) and known-cause exclusion: those two points separate strong answers.' },
  { q: 'Once flagged, how do you correct an outlier?',
    a: `<p><strong>Replace it with a value that reflects normal demand for that period, keep the original for audit, and never "correct" a month with a known business cause. Deleting the point is rarely right for time series, because it breaks the calendar.</strong></p>
<ul>
<li><strong>Cap:</strong> limit the value to the band edge. It keeps the direction of the spike but limits the damage.</li>
<li><strong>Replace with the expected value:</strong> the band centre or a model's fitted value for that period.</li>
<li><strong>Interpolate:</strong> from neighbouring, unflagged periods.</li>
<li><strong>Do not delete:</strong> a missing month shifts seasonal positions and breaks lags.</li>
<li><strong>Keep raw and cleansed side by side:</strong> so the correction can be audited and reversed.</li>
<li><strong>Known causes are not corrected:</strong> promotions and holidays are modelled as drivers instead.</li>
</ul>
<p><strong>Example (the engine):</strong> HELMET Sep Y2 was recorded as <strong>405</strong> and replaced by <strong>133</strong>, in line with the surrounding months. The raw value stays in the history for reference; every model downstream uses the cleansed one.</p>
<p><strong>What is the trade-off?</strong> Aggressive correction removes real demand changes (a genuine step up looks like an outlier at first); cautious correction lets errors through. That is why flagged points at the edge of the history deserve a planner's check.</p>
<p><strong>Key takeaway:</strong> replace, do not delete; keep the raw value; correct errors, model causes.</p>`,
    tip: 'Mention keeping raw and cleansed history side by side.' },
  { q: 'Should a promotion spike be removed as an outlier?',
    a: `<p><strong>No. A promotion spike is real demand with a known cause. Removing it teaches the model that promotions do nothing, so the next promotion is under-forecast.</strong></p>
<ul>
<li><strong>Outlier:</strong> unexplained and not repeatable. Correct it.</li>
<li><strong>Event:</strong> explained and plannable. Model it.</li>
</ul>
<p><strong>Two ways to handle it:</strong></p>
<ul>
<li><strong>Model the promotion as a driver:</strong> keep the spike and give a causal or ML model a promotion flag, so it learns the lift.</li>
<li><strong>Baseline plus lift:</strong> build the baseline from non-promotion history and add an expected promotion lift on top as a separate layer.</li>
</ul>
<p><strong>Example (this module):</strong> with known-cause protection switched off, the engine's rolling band flags <strong>Apr Y2</strong> on KIDS-BIKE, a promotion month, as an outlier; the global IQR fence flags 4 of the 6 promotion months. With protection on, none of them are touched.</p>
<p><strong>Key takeaway:</strong> outliers are corrected, events are modelled; outlier detection must know the promotion calendar.</p>`,
    tip: 'Contrast "outlier" (unexplained, not repeatable) with "event" (explained, plannable).' },
];

export function mount(container) {
  container.innerHTML = createModuleShell({
    tag: 'Demand Planning · Framing the Forecast',
    title: 'Outliers: Detect & Correct',
    subtitle: 'An outlier is a point far outside the norm that is not repeatable demand. Left in, it shifts the mean, inflates variability and teaches the model a pattern that is not there. Detect it, correct it, keep the raw value — and never "correct" a month whose spike has a known cause.',
    tabs: [
      { id: 'live', label: '📍 Drag a spike' },
      { id: 'detect', label: '🔎 Detection', content: detectTab() },
      { id: 'correct', label: '🩹 Correction & o9', content: correctTab() },
      { id: 'iq', label: '🎯 Interview Q&A' },
    ],
  });
  container.querySelector('#tab-iq').innerHTML = createIQSection(IQ);
  return buildCanvas(container);
}

function buildCanvas(container) {
  const tab = container.querySelector('#tab-live');
  const run = getRun();
  const N = run.history, H = run.horizon;
  tab.innerHTML = canvasBlock({
    id: 'ol',
    height: 480,
    caption: 'Top: the white dots are the <b>raw monthly history</b> — drag any dot up or down. The shaded band is the detector\'s normal range; red rings are flagged months; the blue dashed line is the <b>cleansed</b> series; orange triangles mark known-cause months (promotions, Christmas). On the right, two forecasts for next year: <b>pink dashed</b> refit on the raw history, <b>teal</b> refit on the cleansed history. Bottom: each month\'s detection score against the threshold k.',
    controls: select('ol-series', 'Series', SERIES, SERIES[0].value) + select('ol-det', 'Detector', DETECTORS.map(d => ({ value: d.value, label: d.label })), 'rolling') + slider('ol-k', 'Threshold k', 1.5, 5, 0.1, 3.5),
    controls2: select('ol-cor', 'Correction', CORRECTIONS, 'expected') + select('ol-model', 'Refit model', MODEL_OPTS, 'holtWinters') + button('ol-known', '🛡️ Known causes: protected') + button('ol-spike', '⚡ Add a ×3 spike to Jun Y3') + button('ol-reset', '↺ Reset history'),
  }) + explainer(`
    <h3>What you're watching</h3>
    <p>On <strong>HELMET</strong>, Sep Y2 is a keying error at three times normal demand. The rolling band flags it and replaces it with the local mean. Compare the two forecasts: Holt–Winters fitted on the raw history learns a <em>September peak</em> and repeats it next year; fitted on the cleansed history it does not. Drag Sep Y2 back down and the two forecasts converge. Notice also how the band balloons in the months <em>around</em> Sep Y2: the spike sits in their neighbourhoods and inflates their standard deviation, so a second error nearby would be masked — the point itself is excluded from its own band, which is why it is still caught.</p>
    <p>Switch to <strong>KIDS-BIKE</strong>. With known causes protected, the promotion spikes are left alone — they are real demand — and only one early month (Feb Y1) is flagged, where the band has few neighbours on one side and is narrow: a candidate for review, not an automatic truth. Click <strong>Known causes</strong> to unprotect them and watch a promotion month get "corrected" away. Try the global <strong>IQR</strong> detector on KIDS-BIKE too: with no notion of known causes it flags most of the promotion months.</p>
    <p><b>Interview angle:</b> detection is statistics, correction is a business decision — flag, explain, then correct only what is not repeatable.</p>`);

  const canvas = tab.querySelector('#ol-canvas');
  const ctx = canvas.getContext('2d');
  const $ = s => tab.querySelector(s);
  let key = SERIES[0].value, detector = 'rolling', k = 3.5, correction = 'expected', model = 'holtWinters', protect = true;
  let y = [...groupOf(key).history], drag = null, lockMax = null, hover = null, geo = null;

  function compute() {
    const g = groupOf(key);
    const skip = protect ? knownCauses(g, N) : null;
    const r = detectAndCorrect(y, { detector, k, correction, skip: detector === 'rolling' ? skip : null });
    const fRaw = refit(g, y, model, H), fClean = refit(g, r.corrected, model, H);
    return { g, r, fRaw, fClean, skip: knownCauses(g, N) };
  }

  function draw() {
    const { g, r, fRaw, fClean, skip } = compute();
    const changed = new Set(r.changes.map(c => c.t));
    const yMax = lockMax ?? Math.max(...y, ...fRaw.forecast, ...r.det.upper.filter(Number.isFinite)) * 1.08;
    clear(ctx);
    drawLegend(ctx, 56, 14, [
      { label: 'Raw (drag me)', color: DPV.actual, kind: 'dot' }, { label: 'Detector band', color: DPV.cleansed, kind: 'box' },
      { label: 'Cleansed', color: DPV.cleansed, dash: [4, 3] }, { label: 'Forecast on raw', color: DPV.accent, dash: [5, 4] },
      { label: 'Forecast on cleansed', color: DPV.forecast }, { label: 'Known cause', color: DPV.promo, kind: 'dot' },
    ]);
    const lo = r.det.lower.map(v => Math.max(0, v)), hi = r.det.upper.map(v => Math.min(v, yMax));
    geo = drawLineChart(ctx, { x: 56, y: 32, w: 744, h: 240 }, {
      labels: run.labels,
      bands: [{ lo, hi, color: DPV.cleansed, alpha: 0.13 }],
      series: [
        { values: r.corrected.map((v, t) => (changed.has(t) || changed.has(t - 1) || changed.has(t + 1) ? v : null)), color: DPV.cleansed, dash: [4, 3], width: 1.6 },
        { values: y, color: 'rgba(226,232,240,0.55)', width: 1.2, dots: true, dotR: 2.8 },
        { values: fRaw.forecast, from: N, color: DPV.accent, dash: [5, 4], width: 2 },
        { values: fClean.forecast, from: N, color: DPV.forecast, width: 2.4 },
      ],
      windows: [{ from: N, to: N + H - 1, label: 'next 12 months', color: DPV.forecast, alpha: 0.05 }],
      markers: [
        ...skip.map((s, t) => (s ? { t, v: 0, color: DPV.promo, shape: 'tri' } : null)).filter(Boolean),
        ...r.changes.map(c => ({ t: c.t, v: c.from, color: DPV.bad, label: `${fmt(c.from)}→${fmt(c.to)}` })),
      ],
      cursor: hover ?? drag, yMin: 0, yMax, labelEvery: 4,
    });

    // detection scores
    ctx.fillStyle = DPV.text; ctx.font = 'bold 10px system-ui'; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.fillText(detector === 'iqr' ? 'Score: IQRs beyond the box (flag when > k)' : `Score: distance from the ${detector === 'rolling' ? 'local' : 'global'} mean in standard deviations (flag when |score| > k)`, 56, 318);
    const capS = v => Math.max(-k * 2.2, Math.min(k * 2.2, v));
    const sb = drawBars(ctx, { x: 56, y: 330, w: 744, h: 110 }, {
      labels: run.labels.slice(0, N).map((l, i) => (i % 4 === 0 ? l : '')), values: r.score.map(capS), valueFmt: false,
      yMin: Math.min(-k * 1.2, ...r.score.map(capS)), yMax: Math.max(k * 1.2, ...r.score.map(capS)), yFmt: v => v.toFixed(0), barRatio: 0.7,
      colorOf: (_, t) => (r.det.flags[t] ? DPV.bad : skip[t] && detector === 'rolling' && protect ? DPV.promo : C.slate),
    });
    ctx.strokeStyle = DPV.warn; ctx.setLineDash([4, 3]); ctx.lineWidth = 1;
    for (const th of detector === 'iqr' ? [k] : [k, -k]) { const yy = sb.yOf(th); ctx.beginPath(); ctx.moveTo(56, yy); ctx.lineTo(800, yy); ctx.stroke(); }
    ctx.setLineDash([]);

    // read-outs
    const s = a => a.reduce((x, v) => x + v, 0);
    const dRaw = s(fRaw.forecast), dClean = s(fClean.forecast);
    $('#ol-k-val').textContent = k.toFixed(1);
    $('#ol-known').textContent = protect ? '🛡️ Known causes: protected' : '⚠️ Known causes: NOT protected';
    const modelLabel = MODELS[model === 'best' ? g.winner.name : model].label;
    $('#ol-status').textContent = drag != null ? `Dragging ${run.labels[drag]} → ${fmt(y[drag])} units`
      : hover != null && hover < N ? `${run.labels[hover]} · raw ${fmt(y[hover])} · cleansed ${fmt(r.corrected[hover])} · band ${fmt(Math.max(0, r.det.lower[hover]), 1)}–${fmt(r.det.upper[hover], 1)}${skip[hover] ? ' · known cause' : ''}`
      : hover != null ? `${run.labels[hover]} · forecast on raw ${fmt(fRaw.forecast[hover - N], 1)} · on cleansed ${fmt(fClean.forecast[hover - N], 1)}`
      : 'Drag any white dot to edit the history · hover to read values';
    $('#ol-ledger').innerHTML = cards([
      { color: C.red, title: `Flagged: ${r.changes.length}`, body: r.changes.length ? r.changes.map(c => `${run.labels[c.t]} ${fmt(c.from)} → <b>${fmt(c.to)}</b>`).join('<br>') : 'Nothing outside the band at this threshold.' },
      { color: C.amber, title: 'Effect on the mean', body: `Raw mean <b>${fmt(mean(y), 1)}</b> (SD ${fmt(sd(y), 1)}) vs cleansed <b>${fmt(mean(r.corrected), 1)}</b> (SD ${fmt(sd(r.corrected), 1)}). The SD feeds safety stock directly.` },
      { color: C.teal, title: `Next 12 months — ${modelLabel}`, body: `On raw: <b>${fmt(dRaw)}</b> units · on cleansed: <b>${fmt(dClean)}</b> units — the outlier ${Math.abs(dRaw - dClean) < 0.5 ? 'changes nothing here' : `shifts next year by <b>${dRaw > dClean ? '+' : ''}${fmt(dRaw - dClean)}</b> (${pct(dRaw / dClean - 1)})`}.` },
      { color: protect ? C.green : C.orange, title: 'Known causes', body: protect ? 'Promotion and Christmas months are excluded from the rolling band and never flagged (rolling detector only — global methods have no such protection here).' : 'Unprotected: real promotion and Christmas spikes can now be flagged and "corrected" away.' },
    ]);
  }

  const resetY = () => { y = [...groupOf(key).history]; };
  const kSlider = $('#ol-k');
  $('#ol-series').addEventListener('change', e => { key = e.target.value; resetY(); draw(); });
  $('#ol-det').addEventListener('change', e => {
    detector = e.target.value; const d = DETECTORS.find(x => x.value === detector);
    k = d.k; kSlider.min = d.min; kSlider.max = d.max; kSlider.value = k; draw();
  });
  kSlider.addEventListener('input', e => { k = +e.target.value; draw(); });
  $('#ol-cor').addEventListener('change', e => { correction = e.target.value; draw(); });
  $('#ol-model').addEventListener('change', e => { model = e.target.value; draw(); });
  $('#ol-known').addEventListener('click', () => { protect = !protect; draw(); });
  $('#ol-spike').addEventListener('click', () => { const t = 29; y[t] = Math.round(groupOf(key).history[t] * 3); draw(); });
  $('#ol-reset').addEventListener('click', () => { resetY(); draw(); });

  canvas.addEventListener('mousedown', e => {
    if (!geo) return; const p = canvasPoint(canvas, e);
    const t = geo.tAt(p.x);
    if (t < N && Math.abs(geo.yOf(y[t]) - p.y) < 18 && Math.abs(geo.xOf(t) - p.x) < 10) { drag = t; lockMax = geo.hi; e.preventDefault(); }
  });
  canvas.addEventListener('mousemove', e => {
    if (!geo) return; const p = canvasPoint(canvas, e);
    if (drag != null) { y[drag] = Math.max(0, Math.round(geo.yOf.invert(Math.max(32, Math.min(272, p.y))))); draw(); return; }
    const t = geo.tAt(p.x);
    hover = p.y < 280 ? t : null;
    canvas.style.cursor = hover != null && hover < N && Math.abs(geo.yOf(y[hover]) - p.y) < 18 ? 'ns-resize' : 'default';
    draw();
  });
  const end = () => { if (drag != null) { drag = null; lockMax = null; draw(); } };
  canvas.addEventListener('mouseup', end);
  canvas.addEventListener('mouseleave', () => { end(); hover = null; draw(); });
  draw();
  return null;
}

function detectTab() {
  const f = FACTS();
  const L = getRun().labels;
  return scroll(
    section('What an outlier does to the mean', 'HELMET @ DC-NORTH, 36 months, one keying error at three times normal demand.',
      table(['', 'Raw history', 'Cleansed (engine)', 'Change'], [
        ['Mean', fmt(f.helmMeanRaw, 1), fmt(f.helmMeanClean, 1), `${pct(f.helmMeanRaw / f.helmMeanClean - 1)}`],
        ['Standard deviation', fmt(f.helmSdRaw, 1), fmt(f.helmSdClean, 1), `×${(f.helmSdRaw / f.helmSdClean).toFixed(1)}`],
        ['Holt–Winters forecast, next Sep', fmt(f.hwRawSep, 1), fmt(f.hwCleanSep, 1), `${pct(f.hwRawSep / f.hwCleanSep - 1)}`],
        ['Holt–Winters forecast, next 12 months', fmt(f.hwRawTotal), fmt(f.hwCleanTotal), `${pct(f.hwRawTotal / f.hwCleanTotal - 1)}`],
      ])) +
    section('Detection techniques', 'Plots to see them, statistics to flag them.',
      table(['Technique', 'How it flags', 'Strength', 'Weakness'], [
        ['Scatter / time plot', 'By eye: a point far from the rest', 'Context is visible', 'Does not scale to thousands of series'],
        ['Box plot / IQR fence', 'Outside Q1 − k·IQR or Q3 + k·IQR (k = 1.5)', 'Robust: quartiles barely move with an outlier', 'One global band — blind to season and level shifts'],
        ['Z-score', '|value − mean| > k·SD (k ≈ 3)', 'Simple, familiar', 'Masking: the outlier inflates the SD it is judged by'],
        ['Rolling band', 'Outside local mean ± k·local SD, point excluded', 'Follows level and season', 'Few neighbours at the edges of the history'],
      ])) +
    section('What the engine flags on this data', 'Rolling band, k = 3.5, known causes protected, expected-value correction.',
      cards([
        { color: C.red, title: 'HELMET Sep Y2', body: `${f.helmChange.map(c => `${L[c.t]}: ${fmt(c.from)} → <b>${fmt(c.to)}</b>`).join(', ')}. The injected keying error, caught by every detector — the global z-score also flags ${f.helmZFlags.map(t => L[t]).join(', ')}.` },
        { color: C.amber, title: 'KIDS-BIKE Feb Y1', body: `${f.kidsChange.map(c => `${L[c.t]}: ${fmt(c.from)} → <b>${fmt(c.to)}</b>`).join(', ')}. Second month of the history: the band has neighbours on one side only and is narrow, so a modest bump crosses it. A planner should confirm before accepting.` },
        { color: C.orange, title: 'Unprotected promotions', body: `Without known-cause protection the rolling band flags ${f.kidsWithoutFlags.map(t => L[t]).join(', ')} — a promotion month. The global IQR fence flags ${f.kidsIqrFlags.length} of the ${f.kidsPromoMonths.length} promotion months (${f.kidsIqrFlags.map(t => L[t]).join(', ')}).` },
      ])) +
    section('Common misconceptions', '',
      table(['Belief', 'Reality'], [
        ['Every point beyond 3 SD is an error.', 'It is a candidate. Promotions, holidays, launches and lost sales all produce real extremes.'],
        ['A global z-score works on any series.', 'On seasonal data the SD includes the season; on spiky data the outlier inflates it (masking).'],
        ['Lower thresholds are safer.', 'They flag normal variation and flatten real demand — under-forecasting the next peak.'],
      ]))
  );
}

function correctTab() {
  const f = FACTS();
  return scroll(
    section('Filtering and correction techniques', 'Filtering decides which points to touch; correction decides what to put there.',
      table(['Technique', 'What it does', 'When to use'], [
        ['Z-score filtering', 'Keep points whose z-score lies inside a filtering window (e.g. ±3)', 'Roughly normal, non-seasonal series'],
        ['IQR-score filtering', 'Keep points inside the fences set by a filtering window on the IQR', 'Skewed data; robust to the outliers themselves'],
        ['Cap', 'Clip the point to the nearest band limit', 'Spike was partly real (a large but genuine order)'],
        ['Replace with expected', 'Use the band centre or a model fit', 'Pure error (keying, duplicates) — the engine default'],
        ['Interpolate', 'Average the nearest unflagged neighbours', 'Short gaps, stock-out dips'],
      ])) +
    section('Correction changes the model, not just the point', '',
      cards([
        { color: C.violet, title: 'Parameters move', body: `Tuned on the raw HELMET history, the engine's moving average picks a window of <b>${f.bestRawK}</b> months; on the cleansed history it picks <b>${f.bestCleanK}</b>. The spike distorted the in-sample error the tuning minimises.` },
        { color: C.teal, title: 'Seasonal indices learn spikes', body: `Holt–Winters on raw HELMET forecasts next September at <b>${fmt(f.hwRawSep, 1)}</b> vs <b>${fmt(f.hwCleanSep, 1)}</b> on cleansed data: the September index absorbed a one-off error and repeats it every year.` },
        { color: C.amber, title: 'Keep both histories', body: 'Store raw and cleansed side by side with the reason for every change. Accuracy is measured against raw actuals; models are fitted on cleansed history.' },
      ])) +
    section('Process', 'Who does what.',
      table(['Step', 'Owner', 'Output'], [
        ['Detect', 'System (automatic, every cycle)', 'Flags with scores and bands'],
        ['Explain', 'Planner, with sales and operations', 'Cause: error, one-off, event, stock-out'],
        ['Correct or keep', 'Planner', 'Cleansed value — or a driver / event tag if the cause is known'],
        ['Audit', 'Planner / analyst', 'Change log; review of repeated flags'],
      ])) +
    section('In o9', '',
      prose('<p>The Product Guide lists an <b>Outlier Correction</b> capability among the steps of the statistical forecasting workflow; its body does not describe the algorithms, so they are taught here at map level. The detectors and corrections on the canvas (z-score, IQR, rolling band; cap, expected, interpolate) are standard demand-planning practice implemented in this tool\'s teaching engine, not o9\'s code.</p>'))
  );
}
