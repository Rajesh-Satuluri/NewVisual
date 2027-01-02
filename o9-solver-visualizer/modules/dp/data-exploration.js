// dp/data-exploration.js — Data Collection & Exploration (Framing the Forecast).
// Canvas: one engine series shown four ways — the time plot, a histogram, a
// box plot with Tukey fences (sim/dp/outliers.js iqr) and a seasonal-subseries
// plot (or a Pareto of volume across all series, using segmentation.abc).
// Switch between the raw history and the engine's cleansed history to see
// what one bad data point does to each view.
import { createModuleShell, createIQSection } from '../../components/module-shell.js';
import { clear, drawLineChart, drawBars, drawLegend, canvasPoint, niceTicks, DPV, fmt, pct } from '../../components/dp-viz.js';
import { iqr } from '../../sim/dp/outliers.js';
import { profile, abc } from '../../sim/dp/segmentation.js';
import { mean, median, sd } from '../../sim/dp/util.js';
import { getRun, groupOf, C, cards, table, section, prose, scroll, canvasBlock, explainer, slider, select, button } from './shared.js';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const seriesOpts = () => getRun().groups.map(g => ({ value: g.key, label: g.key }));

// ── Pure helpers (tested) ───────────────────────────────────────────────────
/** Equal-width histogram over [min, max]. Returns bins with lo, hi, count. */
export function histogram(y, bins = 8) {
  const lo = Math.min(...y), hi = Math.max(...y), w = (hi - lo) / bins || 1;
  const out = Array.from({ length: bins }, (_, i) => ({ lo: lo + i * w, hi: lo + (i + 1) * w, count: 0 }));
  for (const v of y) out[Math.min(bins - 1, Math.floor((v - lo) / w))].count++;
  return out;
}
/** Values by position in the season (month 0 … m−1) and each month's mean. */
export function subseries(y, m = 12) {
  return Array.from({ length: m }, (_, i) => {
    const vals = y.filter((_, t) => t % m === i);
    return { month: i, values: vals, mean: mean(vals) };
  });
}
/** Gaussian kernel density estimate. Bandwidth defaults to Silverman's rule
 *  0.9 · min(SD, IQR/1.34) · n^(−1/5). Returns the grid of { x, d } (d integrates to 1) and the bandwidth. */
export function kde(y, { bw, points = 80, lo, hi } = {}) {
  const n = y.length, s = sd(y), f = iqr(y), spread = Math.min(s, (f.q3 - f.q1) / 1.34) || s || 1;
  const h = bw ?? 0.9 * spread * Math.pow(n, -0.2);
  const a = lo ?? Math.min(...y) - 3 * h, b = hi ?? Math.max(...y) + 3 * h, k = 1 / (n * h * Math.sqrt(2 * Math.PI));
  const grid = Array.from({ length: points }, (_, i) => {
    const x = a + (i / (points - 1)) * (b - a);
    return { x, d: k * y.reduce((acc, v) => acc + Math.exp(-0.5 * ((x - v) / h) ** 2), 0) };
  });
  return { grid, bw: h };
}
/** Facet panels for the small-multiples view: one item per panel, same DC. */
export const FACET_KEYS = ['CITY-BIKE@DC-NORTH', 'E-BIKE@DC-NORTH', 'KIDS-BIKE@DC-NORTH', 'HELMET@DC-NORTH', 'SPARE-WHEEL@DC-NORTH', 'E-KIT@DC-NORTH'];
/** Summary statistics a planner reads first. */
export function describe(y) {
  const f = iqr(y);
  const sub = subseries(y);
  const avg = mean(y);
  const peak = sub.reduce((a, b) => (b.mean > a.mean ? b : a));
  return {
    n: y.length, mean: avg, median: median(y), sd: sd(y), cov: avg ? sd(y) / avg : 0,
    min: Math.min(...y), max: Math.max(...y), q1: f.q1, q3: f.q3, iqr: f.q3 - f.q1,
    fenceLo: f.lower[0], fenceHi: f.upper[0], flagged: f.flags.map((x, t) => (x ? t : null)).filter(t => t != null),
    zeros: y.filter(v => v === 0).length, peakMonth: peak.month, peakIndex: avg ? peak.mean / avg : 0,
  };
}

export function FACTS(run = getRun()) {
  const g = k => run.groups.find(x => x.key === k);
  const helmRaw = describe(g('HELMET@DC-NORTH').history), helmClean = describe(g('HELMET@DC-NORTH').cleansed);
  const city = describe(g('CITY-BIKE@DC-NORTH').cleansed);
  const spare = describe(g('SPARE-WHEEL@DC-NORTH').history);
  const vols = run.groups.map(x => ({ id: x.key, volume: x.cleansed.reduce((s, v) => s + v, 0) }));
  const cls = abc(vols);
  const sorted = [...vols].sort((a, b) => b.volume - a.volume);
  const top3 = sorted.slice(0, 3).reduce((s, v) => s + cls[v.id].share, 0);
  return {
    helmRawMean: helmRaw.mean, helmCleanMean: helmClean.mean, helmRawMedian: helmRaw.median, helmCleanMedian: helmClean.median,
    helmRawSd: helmRaw.sd, helmCleanSd: helmClean.sd, helmFlagged: helmRaw.flagged, helmFenceHi: helmRaw.fenceHi,
    cityPeakMonth: city.peakMonth, cityPeakIndex: city.peakIndex, cityCov: profile(g('CITY-BIKE@DC-NORTH').cleansed).cov,
    spareZeros: spare.zeros, spareN: spare.n,
    top3Share: top3, top3: sorted.slice(0, 3).map(v => v.id), aCount: Object.values(cls).filter(c => c.cls === 'A').length,
    facetCov: Object.fromEntries(FACET_KEYS.map(k => [k, describe(g(k).cleansed).cov])),
    helmBw: kde(g('HELMET@DC-NORTH').cleansed).bw,
  };
}

export const IQ = [
  { q: 'What do you do with a new demand history before fitting any model?',
    a: `<p><strong>Explore it. The course defines data exploration as summarising the data's main characteristics without a statistical model and without a prior hypothesis: let the data show its structure before a model imposes one.</strong></p>
<ol>
<li><strong>Time plot:</strong> level, trend, seasonality, breaks, gaps and launch dates.</li>
<li><strong>Distribution:</strong> a histogram (with a density curve) and a box plot for spread, skew and points beyond the fences.</li>
<li><strong>Seasonal view:</strong> the same month across years, to see whether the peaks repeat.</li>
<li><strong>Relationships:</strong> scatter plots against candidate drivers such as price or promotion, split by group where behaviour differs.</li>
<li><strong>The data itself:</strong> missing periods, zeros that are really missing data, unit or calendar changes.</li>
</ol>
<p><strong>Example (this module's engine data):</strong></p>
<ul>
<li><strong>HELMET @ DC-NORTH:</strong> the box plot flags Sep Y2 above the upper fence of <strong>152.4</strong>: a keying error.</li>
<li><strong>CITY-BIKE @ DC-NORTH:</strong> wide spread, but the seasonal view shows July averaging <strong>1.53×</strong> the mean month every year. That spread is signal, for a seasonal model.</li>
<li><strong>SPARE-WHEEL @ DC-NORTH:</strong> <strong>25 of 36</strong> months are zero. It is intermittent, and ordinary smoothing and outlier rules both misbehave on it.</li>
<li><strong>Across the portfolio:</strong> the top 3 of 11 series carry <strong>50%</strong> of volume, so exploration already shows where planner attention pays.</li>
</ul>
<p><strong>Key takeaway:</strong> plots before models. Each plot answers a different question, and the answers decide which models and cleansing rules to use.</p>`,
    tip: 'Name the plots in a sensible order and say what each one is for.' },
  { q: 'Why look at the median as well as the mean?',
    a: `<p><strong>The mean uses every value, so one outlier drags it; the median depends only on the order of the values, so it barely moves. A large gap between them is a quick sign of skew or outliers worth checking before forecasting.</strong></p>
<ul>
<li><strong>Sensitive measures:</strong> the mean and the standard deviation. An outlier pulls the mean and inflates the standard deviation, and safety stock calculations inherit that.</li>
<li><strong>Robust measures:</strong> the median and the interquartile range (IQR), which is why box plots use them.</li>
</ul>
<p><strong>Example (this module, HELMET @ DC-NORTH, 36 months, one keying error):</strong></p>
<table>
<tr><th></th><th>Raw</th><th>Cleansed</th></tr>
<tr><td>Mean</td><td>139.6</td><td>132.0</td></tr>
<tr><td>Standard deviation</td><td>46.2</td><td>7.8</td></tr>
<tr><td>Median</td><td>134.5</td><td>133.5</td></tr>
</table>
<p>One bad month lifts the mean by about 7.6 units and multiplies the standard deviation by about six; the median moves by one unit.</p>
<p><strong>Key takeaway:</strong> the mean and SD are sensitive, the median and IQR are robust; compare them to spot trouble.</p>`,
    tip: 'Quote the direction: mean and SD are sensitive, median and IQR are robust.' },
  { q: 'Which plot shows the frequency of occurrence of values, and which shows how often categories occur?',
    a: `<p><strong>A histogram shows how often values occur: it counts the data points that fall within each range (bin). A Pareto chart shows how often categories occur: it ranks them (defects, complaints, items) by frequency, with a cumulative line, to show the vital few.</strong></p>
<table>
<tr><th>Plot</th><th>What it shows (from the course)</th><th>Use in demand planning</th></tr>
<tr><td>Histogram</td><td>The number of data points within each bin, for discrete or continuous data</td><td>The shape of demand: normal, skewed, or piled at zero</td></tr>
<tr><td>Box plot</td><td>Median, 25th and 75th percentiles, and points relative to the IQR</td><td>Spread and outliers at a glance</td></tr>
<tr><td>Pareto chart</td><td>The most frequent complaints, defects or other categorisable factors</td><td>Which items carry most volume or error</td></tr>
<tr><td>Scatter plot</td><td>The relationship between two numeric variables</td><td>Demand against price or promotion</td></tr>
</table>
<p><strong>A related point:</strong> a histogram's shape changes with the number of bins. A density curve (as in the course's histogram-with-density-line example) shows the shape without bin edges.</p>
<p><strong>Key takeaway:</strong> histogram for the distribution of values, Pareto for ranked categories, box plot for summary and outliers, scatter for relationships.</p>`,
    tip: 'Keep the four plots distinct: histogram (distribution), box plot (summary + outliers), Pareto (ranked categories), scatter (relationship).' },
  { q: 'What does data synchronisation mean in demand planning?',
    a: `<p><strong>Making every data stream describe the same thing at the same grain and time: point-of-sale, orders, shipments, returns, promotions and prices aligned to the same item, location and calendar, with consistent master data. This is general practice rather than a course definition.</strong></p>
<ul>
<li><strong>Same grain:</strong> every stream at the same item, location and channel level, in the same unit of measure.</li>
<li><strong>Same calendar:</strong> fiscal weeks vs calendar months, week start days and time zones reconciled.</li>
<li><strong>Same master data:</strong> new, renamed and discontinued items mapped the same way in every source.</li>
</ul>
<p><strong>What goes wrong without it:</strong></p>
<ul>
<li><strong>Calendar shift:</strong> a promotion recorded a week away from its sales spike makes the spike look like an unexplained outlier, and the promotion look like it did nothing.</li>
<li><strong>Unit change:</strong> a change in pack size looks like a drop in demand.</li>
<li><strong>Grain mismatch:</strong> the DP Product Guide notes that drivers can only be aggregated or disaggregated within one hierarchy: week to planning month works, week to calendar month does not.</li>
</ul>
<p><strong>Key takeaway:</strong> unsynchronised data creates fake signals; align grain, calendar and master data before modelling.</p>`,
    tip: 'Give one concrete failure mode (calendar misalignment, unit change): it shows you have cleaned real data.' },
];

export function mount(container) {
  container.innerHTML = createModuleShell({
    tag: 'Demand Planning · Framing the Forecast',
    title: 'Data Collection & Exploration',
    subtitle: 'Before any model touches the data: collect it, record it consistently, synchronise the streams, and explore — plot the history, its distribution and its seasonal pattern until you know what a model will have to explain.',
    tabs: [
      { id: 'live', label: '🔍 Four views of one history' },
      { id: 'collect', label: '🗄️ Collect & synchronise', content: collectTab() },
      { id: 'explore', label: '📊 Exploration techniques', content: exploreTab() },
      { id: 'iq', label: '🎯 Interview Q&A' },
    ],
  });
  container.querySelector('#tab-iq').innerHTML = createIQSection(IQ);
  return buildCanvas(container);
}

function buildCanvas(container) {
  const tab = container.querySelector('#tab-live');
  const run = getRun();
  const N = run.history;
  const opts = seriesOpts();
  tab.innerHTML = canvasBlock({
    id: 'de',
    height: 500,
    caption: 'Top: the monthly history of one engine series (raw as recorded, or cleansed by the engine), with its mean as a dashed line and points beyond the box-plot fences ringed in red. Bottom-left: a <b>histogram</b> — how many months fall in each demand range — with an optional smoothed <b>density curve</b> (Gaussian kernel density estimate, scaled to counts, clipped to the data range). Bottom-middle: a <b>box plot</b> — median, quartiles, 1.5 × IQR whiskers and outliers. Bottom-right: a <b>seasonal-subseries</b> plot — each month\'s values across the three years with that month\'s mean — or a <b>Pareto</b> of volume across all series — or <b>small multiples</b>: the same histogram for six items at DC-NORTH, one panel each.',
    controls: select('de-series', 'Series', opts, 'HELMET@DC-NORTH') + select('de-data', 'Data', [{ value: 'raw', label: 'Raw history' }, { value: 'clean', label: 'Cleansed by the engine' }], 'raw') + slider('de-bins', 'Histogram bins', 4, 16, 1, 8),
    controls2: select('de-view', 'Bottom-right view', [{ value: 'sub', label: 'Seasonal subseries' }, { value: 'pareto', label: 'Pareto of volume (all series)' }, { value: 'facet', label: 'Small multiples by item (DC-NORTH)' }], 'sub') + select('de-kde', 'Density curve', [{ value: 'on', label: 'On' }, { value: 'off', label: 'Off' }], 'on') + button('de-toggle', '⇄ Raw ↔ cleansed'),
  }) + explainer(`
    <h3>What you're watching</h3>
    <p>Start on <strong>HELMET @ DC-NORTH, raw</strong>: the time plot shows one month at three times the usual level, the histogram has a lone bar far to the right, the box plot shows it beyond the upper fence, and the mean line sits above most of the data. Switch to <strong>cleansed</strong> and every view snaps back — that is what one bad record does.</p>
    <p>Then try <strong>CITY-BIKE</strong>: the histogram is wide, but not because of noise — the seasonal-subseries view shows every summer month high in every year. Spread can be signal. <strong>SPARE-WHEEL</strong> piles up at zero: an intermittent series that needs a different model family.</p>
    <p><b>Interview angle:</b> "What would you look at first?" — time plot, distribution, seasonal pattern, then data quality and synchronisation; never a model first.</p>`);

  const canvas = tab.querySelector('#de-canvas');
  const ctx = canvas.getContext('2d');
  const $ = s => tab.querySelector(s);
  let key = 'HELMET@DC-NORTH', data = 'raw', bins = 8, view = 'sub', showKde = true, hover = null, geoLine = null, histGeo = null, paretoGeo = null;

  function boxPlot(box, d, y) {
    const lo = Math.min(d.min, d.fenceLo), hi = Math.max(d.max, d.fenceHi);
    const T = niceTicks(Math.max(0, lo), hi, 4);
    const yOf = v => box.y + box.h - ((v - T.lo) / (T.hi - T.lo)) * box.h;
    ctx.save();
    ctx.font = '9px system-ui'; ctx.fillStyle = DPV.muted; ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
    for (const v of T.ticks) { ctx.strokeStyle = DPV.grid; ctx.beginPath(); ctx.moveTo(box.x, yOf(v)); ctx.lineTo(box.x + box.w, yOf(v)); ctx.stroke(); ctx.fillText(fmt(v), box.x - 4, yOf(v)); }
    const cx = box.x + box.w / 2, bw = 34;
    const inside = y.filter(v => v >= d.fenceLo && v <= d.fenceHi);
    const wLo = Math.min(...inside), wHi = Math.max(...inside);
    ctx.strokeStyle = DPV.cleansed; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(cx, yOf(wLo)); ctx.lineTo(cx, yOf(d.q1)); ctx.moveTo(cx, yOf(d.q3)); ctx.lineTo(cx, yOf(wHi));
    ctx.moveTo(cx - 10, yOf(wLo)); ctx.lineTo(cx + 10, yOf(wLo)); ctx.moveTo(cx - 10, yOf(wHi)); ctx.lineTo(cx + 10, yOf(wHi)); ctx.stroke();
    ctx.fillStyle = 'rgba(56,189,248,0.18)'; ctx.fillRect(cx - bw / 2, yOf(d.q3), bw, yOf(d.q1) - yOf(d.q3));
    ctx.strokeRect(cx - bw / 2, yOf(d.q3), bw, yOf(d.q1) - yOf(d.q3));
    ctx.strokeStyle = DPV.warn; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(cx - bw / 2, yOf(d.median)); ctx.lineTo(cx + bw / 2, yOf(d.median)); ctx.stroke();
    ctx.strokeStyle = DPV.bad; ctx.setLineDash([3, 3]); ctx.lineWidth = 1;
    for (const f of [d.fenceLo, d.fenceHi]) if (f >= T.lo && f <= T.hi) { ctx.beginPath(); ctx.moveTo(box.x, yOf(f)); ctx.lineTo(box.x + box.w, yOf(f)); ctx.stroke(); }
    ctx.setLineDash([]);
    ctx.fillStyle = DPV.bad;
    for (const t of d.flagged) { ctx.beginPath(); ctx.arc(cx, yOf(y[t]), 4, 0, Math.PI * 2); ctx.fill(); }
    ctx.fillStyle = DPV.muted; ctx.textAlign = 'left'; ctx.font = '9px system-ui';
    ctx.fillText('median', cx + bw / 2 + 3, yOf(d.median));
    if (d.fenceHi <= T.hi) ctx.fillText('fence', box.x + box.w - 22, yOf(d.fenceHi) - 7);
    ctx.restore();
  }

  function subseriesPlot(box, y) {
    const sub = subseries(y);
    const T = niceTicks(0, Math.max(...y, 1), 4);
    const yOf = v => box.y + box.h - ((v - T.lo) / (T.hi - T.lo)) * box.h;
    const cw = box.w / 12;
    ctx.save();
    ctx.font = '9px system-ui'; ctx.fillStyle = DPV.muted; ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
    for (const v of T.ticks) { ctx.strokeStyle = DPV.grid; ctx.beginPath(); ctx.moveTo(box.x, yOf(v)); ctx.lineTo(box.x + box.w, yOf(v)); ctx.stroke(); ctx.fillText(fmt(v), box.x - 4, yOf(v)); }
    sub.forEach((s, i) => {
      const x0 = box.x + i * cw + 4, x1 = box.x + (i + 1) * cw - 4;
      ctx.strokeStyle = DPV.warn; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x0, yOf(s.mean)); ctx.lineTo(x1, yOf(s.mean)); ctx.stroke();
      ctx.strokeStyle = DPV.cleansed; ctx.lineWidth = 1.4; ctx.beginPath();
      s.values.forEach((v, j) => { const x = x0 + (j / Math.max(1, s.values.length - 1)) * (x1 - x0); j ? ctx.lineTo(x, yOf(v)) : ctx.moveTo(x, yOf(v)); });
      ctx.stroke();
      ctx.fillStyle = DPV.cleansed; s.values.forEach((v, j) => { const x = x0 + (j / Math.max(1, s.values.length - 1)) * (x1 - x0); ctx.beginPath(); ctx.arc(x, yOf(v), 1.8, 0, Math.PI * 2); ctx.fill(); });
      ctx.fillStyle = DPV.muted; ctx.textAlign = 'center'; ctx.textBaseline = 'top'; ctx.fillText(MONTHS[i][0], (x0 + x1) / 2, box.y + box.h + 5);
      if (i) { ctx.strokeStyle = DPV.axis; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(box.x + i * cw, box.y); ctx.lineTo(box.x + i * cw, box.y + box.h); ctx.stroke(); }
    });
    ctx.restore();
  }

  function paretoPlot(box) {
    const vols = run.groups.map(g => ({ id: g.key, volume: g.cleansed.reduce((s, v) => s + v, 0) })).sort((a, b) => b.volume - a.volume);
    const cls = abc(vols);
    const g = drawBars(ctx, box, {
      labels: vols.map((_, i) => String(i + 1)), values: vols.map(v => v.volume), valueFmt: false, yMin: 0,
      colorOf: (_, i) => ({ A: C.teal, B: C.amber, C: C.slate })[cls[vols[i].id].cls],
    });
    // cumulative share line on a 0–100 % right axis
    let cum = 0;
    ctx.save(); ctx.strokeStyle = DPV.text; ctx.lineWidth = 1.6; ctx.beginPath();
    vols.forEach((v, i) => { cum += cls[v.id].share; const y = box.y + box.h - cum * box.h; i ? ctx.lineTo(g.xOf(i), y) : ctx.moveTo(g.xOf(i), y); });
    ctx.stroke();
    ctx.fillStyle = DPV.muted; ctx.font = '9px system-ui'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    [0, 0.5, 1].forEach(p => ctx.fillText(pct(p, 0), box.x + box.w + 4, box.y + box.h - p * box.h));
    ctx.strokeStyle = DPV.warn; ctx.setLineDash([3, 3]); ctx.beginPath(); ctx.moveTo(box.x, box.y + 0.2 * box.h); ctx.lineTo(box.x + box.w, box.y + 0.2 * box.h); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = DPV.warn; ctx.textAlign = 'right'; ctx.fillText('80%', box.x + box.w - 2, box.y + 0.2 * box.h - 7);
    ctx.fillStyle = DPV.muted; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.fillText(`rank (1 = ${vols[0].id}) · teal A · amber B · grey C`, box.x, box.y + box.h + 30);
    ctx.restore();
    return { vols, g };
  }

  /** Overlay a KDE (scaled to counts) on a histogram drawn by drawBars. */
  function kdeOverlay(geo, hb, y, color = C.pink) {
    const w = hb[0].hi - hb[0].lo, lo = hb[0].lo, hi = hb.at(-1).hi;
    const { grid } = kde(y, { lo, hi, points: 80 });
    ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.beginPath();
    grid.forEach((p, i) => { const x = geo.box.x + geo.slot * (p.x - lo) / w, yy = geo.yOf(p.d * y.length * w); i ? ctx.lineTo(x, yy) : ctx.moveTo(x, yy); });
    ctx.stroke(); ctx.restore();
  }
  const kdePeak = (hb, y) => { const w = hb[0].hi - hb[0].lo; return Math.max(...kde(y, { lo: hb[0].lo, hi: hb.at(-1).hi, points: 80 }).grid.map(p => p.d * y.length * w)); };

  function facetPlot(box) {
    const cols = 3, gap = 10, pw = (box.w - gap * (cols - 1)) / cols, ph = (box.h - 18) / 2;
    ctx.save();
    FACET_KEYS.forEach((k, i) => {
      const gk = groupOf(k), y = data === 'raw' ? gk.history : gk.cleansed, hb = histogram(y, 8), d = describe(y);
      const px = box.x + (i % cols) * (pw + gap), py = box.y + Math.floor(i / cols) * (ph + 18);
      const top = Math.max(...hb.map(b => b.count), showKde ? kdePeak(hb, y) : 0);
      const bx = { x: px, y: py + 14, w: pw, h: ph - 26 };
      ctx.strokeStyle = DPV.grid; ctx.strokeRect(bx.x, bx.y, bx.w, bx.h);
      const slot = bx.w / hb.length, yOf = v => bx.y + bx.h - (v / top) * bx.h;
      ctx.fillStyle = k === key ? C.teal : C.blue; ctx.globalAlpha = 0.8;
      hb.forEach((b, j) => ctx.fillRect(bx.x + j * slot + 1, yOf(b.count), slot - 2, bx.y + bx.h - yOf(b.count)));
      ctx.globalAlpha = 1;
      if (showKde) kdeOverlay({ box: bx, slot, yOf }, hb, y);
      ctx.fillStyle = DPV.text; ctx.font = 'bold 9px system-ui'; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
      ctx.fillText(k.split('@')[0], px, py + 10);
      ctx.fillStyle = DPV.muted; ctx.font = '9px system-ui'; ctx.textBaseline = 'top';
      ctx.textAlign = 'left'; ctx.fillText(fmt(hb[0].lo), bx.x, bx.y + bx.h + 2);
      ctx.textAlign = 'right'; ctx.fillText(fmt(hb.at(-1).hi), bx.x + bx.w, bx.y + bx.h + 2);
      ctx.fillStyle = DPV.text; ctx.textAlign = 'center'; ctx.fillText(`CoV ${d.cov.toFixed(2)}`, bx.x + bx.w / 2, bx.y + bx.h + 2);
    });
    ctx.restore();
  }

  function draw() {
    const g = groupOf(key);
    const y = data === 'raw' ? g.history : g.cleansed;
    const d = describe(y);
    clear(ctx);
    drawLegend(ctx, 56, 14, [{ label: data === 'raw' ? 'Raw history' : 'Cleansed history', color: data === 'raw' ? DPV.actual : DPV.cleansed }, { label: 'Mean', color: DPV.warn, dash: [5, 4] }, { label: 'Beyond the IQR fences', color: DPV.bad }, ...(showKde ? [{ label: 'Density curve (KDE)', color: C.pink }] : [])]);
    geoLine = drawLineChart(ctx, { x: 56, y: 30, w: 744, h: 160 }, {
      labels: run.labels.slice(0, N),
      series: [{ values: y, color: data === 'raw' ? DPV.actual : DPV.cleansed, width: 1.8, dots: true }, { values: y.map(() => d.mean), color: DPV.warn, dash: [5, 4], width: 1.2 }],
      markers: d.flagged.map(t => ({ t, v: y[t], color: DPV.bad })), cursor: hover, yMin: 0, labelEvery: 3,
    });

    const hb = histogram(y, bins);
    ctx.fillStyle = DPV.text; ctx.font = 'bold 10px system-ui'; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.fillText('Histogram (months per demand range)', 56, 240);
    histGeo = drawBars(ctx, { x: 56, y: 254, w: 250, h: 196 }, {
      labels: hb.map(b => fmt(b.lo)), values: hb.map(b => b.count), yMin: 0, barRatio: 0.95, valueFmt: v => (v ? String(v) : ''),
      yMax: Math.max(...hb.map(b => b.count), showKde ? kdePeak(hb, y) : 0),
      colorOf: (_, i) => (d.flagged.some(t => y[t] >= hb[i].lo && (y[t] < hb[i].hi || i === hb.length - 1)) ? DPV.bad : C.blue),
      yFmt: v => String(Math.round(v)),
    });
    if (showKde) kdeOverlay(histGeo, hb, y);
    ctx.fillStyle = DPV.text; ctx.font = 'bold 10px system-ui'; ctx.textAlign = 'left';
    ctx.fillText('Box plot', 360, 240);
    boxPlot({ x: 360, y: 254, w: 90, h: 196 }, d, y);
    ctx.fillStyle = DPV.text; ctx.font = 'bold 10px system-ui'; ctx.textAlign = 'left';
    if (view === 'sub') {
      ctx.fillText('Seasonal subseries (Y1–Y3 · bar = month mean)', 500, 240);
      subseriesPlot({ x: 510, y: 254, w: 290, h: 196 }, y);
    } else if (view === 'pareto') {
      ctx.fillText('Pareto: cleansed volume by series, cumulative share', 500, 240);
      paretoGeo = paretoPlot({ x: 510, y: 254, w: 270, h: 196 });
    } else {
      ctx.fillText('Small multiples: one histogram per item (own scale)', 500, 240);
      facetPlot({ x: 500, y: 250, w: 300, h: 222 });
    }

    $('#de-bins-val').textContent = bins;
    $('#de-toggle').textContent = data === 'raw' ? '⇄ Show cleansed' : '⇄ Show raw';
    $('#de-status').textContent = hover != null
      ? `${run.labels[hover]} · ${fmt(y[hover])} units${d.flagged.includes(hover) ? ' · beyond the upper fence' : ''}`
      : `${key} · ${data === 'raw' ? 'raw' : 'cleansed'} · hover the time plot or a histogram bar`;
    $('#de-ledger').innerHTML = cards([
      { color: C.amber, title: 'Centre', body: `Mean <b>${fmt(d.mean, 1)}</b> · median <b>${fmt(d.median, 1)}</b>. ${Math.abs(d.mean - d.median) > 0.05 * d.median ? 'The gap says skew or outliers.' : 'Close together: roughly symmetric.'}` },
      { color: C.blue, title: 'Spread', body: `SD <b>${fmt(d.sd, 1)}</b> · CoV <b>${d.cov.toFixed(2)}</b> · IQR <b>${fmt(d.q1, 1)}–${fmt(d.q3, 1)}</b> · range ${fmt(d.min)}–${fmt(d.max)}.` },
      { color: C.red, title: 'Beyond the fences', body: d.flagged.length ? `<b>${d.flagged.length}</b> month${d.flagged.length > 1 ? 's' : ''} outside [Q1 − 1.5·IQR, Q3 + 1.5·IQR]: ${d.flagged.map(t => run.labels[t]).join(', ')}. Investigate before modelling.` : 'None — no month outside the 1.5 × IQR fences.' },
      { color: C.teal, title: 'Pattern', body: `Highest month on average: <b>${MONTHS[d.peakMonth]}</b>, ${d.peakIndex.toFixed(2)}× the overall mean. ${d.zeros ? `<b>${d.zeros}</b> of ${d.n} months are zero.` : 'No zero months.'}` },
    ]);
  }

  $('#de-series').addEventListener('change', e => { key = e.target.value; draw(); });
  $('#de-data').addEventListener('change', e => { data = e.target.value; draw(); });
  $('#de-bins').addEventListener('input', e => { bins = +e.target.value; draw(); });
  $('#de-view').addEventListener('change', e => { view = e.target.value; draw(); });
  $('#de-kde').addEventListener('change', e => { showKde = e.target.value === 'on'; draw(); });
  $('#de-toggle').addEventListener('click', () => { data = data === 'raw' ? 'clean' : 'raw'; $('#de-data').value = data; draw(); });
  canvas.addEventListener('mousemove', e => {
    const p = canvasPoint(canvas, e);
    if (geoLine && p.y < 200) { hover = geoLine.tAt(p.x); draw(); return; }
    hover = null;
    if (histGeo && p.y > 250 && p.x < 310) {
      const i = histGeo.barAt(p.x);
      if (i >= 0) {
        draw();
        const g = groupOf(key), b = histogram(data === 'raw' ? g.history : g.cleansed, bins)[i];
        $('#de-status').textContent = `Bin ${fmt(b.lo, 1)} – ${fmt(b.hi, 1)} units: ${b.count} month${b.count === 1 ? '' : 's'}`;
        return;
      }
    }
    if (view === 'pareto' && paretoGeo && p.y > 250 && p.x > 505) {
      const i = paretoGeo.g.barAt(p.x);
      draw();
      if (i >= 0) { const v = paretoGeo.vols[i]; $('#de-status').textContent = `#${i + 1} ${v.id}: ${fmt(v.volume)} units cleansed over 36 months`; }
      return;
    }
    draw();
  });
  canvas.addEventListener('mouseleave', () => { hover = null; draw(); });
  draw();
  return null;
}

function collectTab() {
  return scroll(
    section('From data in hand to a forecast', 'Three things changed the scale of forecasting: collection, storage and processing speed.',
      cards([
        { color: C.teal, title: 'Collection', body: '<b>Primary</b> data is gathered for the purpose (POS scans, order lines, surveys); <b>secondary</b> data already exists elsewhere (market reports, syndicated panels, economic indices). Point-of-sale integration made daily, store-level demand visible.' },
        { color: C.blue, title: 'Storage', body: 'Cheap storage means years of history at a fine grain can be kept — and more dimensions (channel, customer, location) recorded with every transaction.' },
        { color: C.violet, title: 'Processing', body: 'Fast processing turns large-scale forecasts across whole networks and product hierarchies from a quarterly project into a weekly run.' },
      ])) +
    section('Record it so it can be used', 'What a demand history needs before anyone explores it.',
      table(['Check', 'Why', 'Bike example'], [
        ['One grain, one calendar', 'Streams must line up period by period', 'Online orders by calendar week, retail POS by fiscal week → re-bucket to one calendar'],
        ['Unit of measure', 'A pack-size change looks like a demand drop', 'HELMET sold singly, then in 2-packs'],
        ['Zeros vs missing', 'A missing month recorded as 0 fakes intermittency', 'A DC system outage month'],
        ['Known events attached', 'Promotions and holidays explain spikes', 'KIDS-BIKE promo calendar stored next to sales'],
        ['Unconstrained where possible', 'Shipments hide demand lost to stock-outs', 'Shipments capped by an empty DC in July'],
      ])) +
    section('Data synchronisation', 'Every stream describing the same item, location and period.',
      prose('<p>POS, orders, shipments, returns, prices, promotions and master data arrive from different systems at different times and grains. Synchronising them means mapping to common identifiers, the same time buckets and the same hierarchy before they are joined. Done well, a promotion lines up with its spike; done badly, the spike lands a week before the promotion and the cleansing step "corrects" a real lift.</p>')) +
    section('In o9', '',
      prose('<p>The Product Guide lists a <b>Data Overview</b> and an <b>Exploratory Data Analysis</b> capability (including the reasons behind data anomalies) ahead of the forecasting steps. Their contents are not described in the Guide\'s body, so they are taught here at map level: the idea — look at the data and its anomalies before modelling — is what matters for interviews.</p>'))
  );
}

function exploreTab() {
  const f = FACTS();
  const run = getRun();
  return scroll(
    section('What is data exploration?', 'Analysing a data set to summarise its main characteristics, usually visually, before forming a hypothesis.',
      table(['Technique', 'Shows', 'Use it to'], [
        ['Time plot', 'Values in time order', 'See level, trend, season, breaks, launches, gaps'],
        ['Histogram', 'Count of periods per value range (bins)', 'See the frequency distribution: spread, skew, a pile-up at zero'],
        ['Box plot', 'Median, quartiles, 1.5 × IQR whiskers, outliers', 'Summarise a distribution and spot points beyond the fences'],
        ['Seasonal subseries', 'Each season position across years', 'Check whether the same months are high every year'],
        ['Pareto chart', 'Categories ranked, with cumulative share', 'Find the vital few items, causes or customers'],
        ['Scatter plot', 'One numeric variable against another', 'See a relationship (price vs demand) — see Correlation & Regression'],
        ['Density curve (KDE)', 'A smoothed outline of the distribution', 'See its shape — peaks, skew, a second hump — without the result depending on where the bin edges fall'],
        ['Small multiples (facets)', 'The same chart repeated per group on a grid', 'Compare items, families or DCs side by side; spot a pattern that holds in one group and not another'],
        ['2-D density / hexbin plot', 'A scatter binned into shaded cells', 'Read a scatter with thousands of overlapping points, where dots pile on top of each other'],
      ])) +
    section('Smoothing and splitting the picture', '',
      cards([
        { color: C.blue, title: 'Density curve vs histogram', body: `A histogram's shape changes with the bin count and where the edges fall — move the bins slider and watch. A <b>kernel density estimate</b> places a small bell curve on every observation and adds them up, so it shows the underlying shape without bin artefacts. Its own knob is the <b>bandwidth</b>: too narrow and every month becomes a spike, too wide and real structure is smoothed away. The canvas uses Silverman's rule of thumb (HELMET @ DC-NORTH cleansed: about ${fmt(f.helmBw, 1)} units).` },
        { color: C.teal, title: 'Small multiples', body: `Pooling every item into one chart averages away the differences that matter. Repeat the chart per group instead: the canvas's small-multiples view shows CITY-BIKE spread wide by its season (CoV ${f.facetCov['CITY-BIKE@DC-NORTH'].toFixed(2)}), HELMET tight (CoV ${f.facetCov['HELMET@DC-NORTH'].toFixed(2)}) and SPARE-WHEEL piled at zero. The same idea applies to relationships: a driver can move demand strongly in one family and not at all in another — a promotion lifts a bike line while an accessory sold alongside barely notices — so check the relationship per group before modelling it across all of them.` },
        { color: C.violet, title: 'When a scatter is a blob', body: 'With store × day × item data a scatter can hold hundreds of thousands of points; dots overlap and the dense regions look the same as sparse ones. A <b>2-D density plot</b> (contours) or a <b>hexbin</b> plot counts points per cell and shades by count, so you can see where the mass of the data actually sits.' },
      ])) +
    section('Worked examples on the engine data', '',
      cards([
        { color: C.red, title: 'One record moves the mean', body: `HELMET @ DC-NORTH raw: mean <b>${fmt(f.helmRawMean, 1)}</b>, SD <b>${fmt(f.helmRawSd, 1)}</b>. Cleansed: mean <b>${fmt(f.helmCleanMean, 1)}</b>, SD <b>${fmt(f.helmCleanSd, 1)}</b>. The median barely moves: ${fmt(f.helmRawMedian, 1)} vs ${fmt(f.helmCleanMedian, 1)}. The box plot flags ${f.helmFlagged.map(t => run.labels[t]).join(', ')} above the upper fence of ${fmt(f.helmFenceHi, 1)}.` },
        { color: C.teal, title: 'Spread that is signal', body: `CITY-BIKE @ DC-NORTH has CoV <b>${f.cityCov.toFixed(2)}</b>, yet the subseries plot shows the same shape every year: <b>${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][f.cityPeakMonth]}</b> averages ${f.cityPeakIndex.toFixed(2)}× the mean month. A seasonal model explains it.` },
        { color: C.amber, title: 'A pile-up at zero', body: `SPARE-WHEEL @ DC-NORTH: <b>${f.spareZeros}</b> of ${f.spareN} months are zero. The histogram's first bar dominates — an intermittent series, for which outlier rules and ordinary smoothing both misbehave.` },
        { color: C.violet, title: 'The vital few', body: `The Pareto view: the top 3 of 11 series carry <b>${pct(f.top3Share, 0)}</b> of volume (${f.top3.join(', ')}); <b>${f.aCount}</b> series are class A. Exploration already tells you where planner attention pays.` },
      ])) +
    section('Common misconceptions', '',
      table(['Belief', 'Reality'], [
        ['A wide histogram means a noisy, unforecastable series.', 'Spread can be season or trend. Look at the time plot and subseries before judging.'],
        ['Points beyond the box-plot fences are errors.', 'They are candidates. A promotion month is beyond the fences and perfectly real.'],
        ['Exploration is optional when the model is automatic.', 'Automatic models fit whatever they are given — including keying errors and calendar shifts.'],
      ]))
  );
}
