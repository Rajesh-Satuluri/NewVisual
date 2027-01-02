// dp/cml-objective.js — Objective Functions (Tweedie) (ML Forecasting).
// Canvas: the store panel's monthly demand histogram for one item, with three
// distributions fitted to it by moments — normal, Poisson and Tweedie
// (compound Poisson–gamma, variance power ρ) — and below, the ML engine
// trained with each objective (runML via getML): loss curves and backtest
// error for that item. Distribution maths is exported and tested.
import { createModuleShell, createIQSection } from '../../components/module-shell.js';
import { clear, drawLineChart, drawGroupedBars, drawLegend, canvasPoint, linear, niceTicks, DPV, fmt, pct } from '../../components/dp-viz.js';
import { PANEL } from '../../sim/dp/ml/panel.js';
import { wmape } from '../../sim/dp/accuracy.js';
import { mean, sd } from '../../sim/dp/util.js';
import { C, cards, table, section, prose, scroll, canvasBlock, explainer, slider, select, getML } from './shared.js';

export const OBJ = [
  { key: 'tweedie', label: 'Tweedie (default)', color: C.teal },
  { key: 'regression', label: 'Regression (L2)', color: C.orange },
  { key: 'poisson', label: 'Poisson', color: C.violet },
];
const ITEMS = ['SPARE-PART', 'KIDS-BIKE', 'HELMET', 'E-BIKE', 'ROAD-BIKE'];

// ── Distribution maths (pure, tested) ─────────────────────────────────────
const lgamma = z => { // Lanczos approximation, z > 0
  const g = 7, c = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
  if (z < 0.5) return Math.log(Math.PI / Math.sin(Math.PI * z)) - lgamma(1 - z);
  z -= 1; let x = c[0];
  for (let i = 1; i < g + 2; i++) x += c[i] / (z + i);
  const t = z + g + 0.5;
  return 0.5 * Math.log(2 * Math.PI) + (z + 0.5) * Math.log(t) - t + Math.log(x);
};
export const normalPdf = (y, mu, s) => Math.exp(-0.5 * ((y - mu) / s) ** 2) / (s * Math.sqrt(2 * Math.PI));
export const normalCdf = (y, mu, s) => { // Abramowitz–Stegun erf
  const z = (y - mu) / (s * Math.SQRT2), t = 1 / (1 + 0.3275911 * Math.abs(z));
  const e = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-z * z);
  return 0.5 * (1 + (z >= 0 ? e : -e));
};
export const poissonPmf = (k, lambda) => Math.exp(k * Math.log(lambda) - lambda - lgamma(k + 1));

/** Tweedie (1 < ρ < 2) as compound Poisson–gamma: N ~ Poisson(λ) events, each gamma(α, θ). */
export function tweedieParams(mu, phi, rho) {
  return { lambda: mu ** (2 - rho) / (phi * (2 - rho)), alpha: (2 - rho) / (rho - 1), theta: phi * (rho - 1) * mu ** (rho - 1) };
}
/** P(Y = 0) — the point mass at zero. */
export const tweedieZero = (mu, phi, rho) => Math.exp(-tweedieParams(mu, phi, rho).lambda);
/** Density for y > 0 (series over the number of events). */
export function tweedieDensity(y, mu, phi, rho) {
  if (y <= 0) return 0;
  const { lambda, alpha, theta } = tweedieParams(mu, phi, rho);
  const lo = Math.max(1, Math.floor(lambda - 12 * Math.sqrt(lambda) - 10)), hi = Math.ceil(lambda + 12 * Math.sqrt(lambda) + 40 + y / theta / alpha * 2);
  let s = 0;
  for (let n = lo; n <= hi; n++) {
    const a = n * alpha;
    s += Math.exp(n * Math.log(lambda) - lambda - lgamma(n + 1) + (a - 1) * Math.log(y) - y / theta - lgamma(a) - a * Math.log(theta));
  }
  return s;
}
/** Moment fit: mean μ, dispersion φ from Var = φ μ^ρ. */
export function momentFit(values, rho = 1.5) {
  const mu = mean(values), s = sd(values);
  return { mu, sd: s, phi: (s * s) / mu ** rho, zeros: values.filter(v => v === 0).length / values.length };
}

/** Item demand pooled over its six stores (all 48 history months). */
export const itemValues = item => PANEL.series.filter(s => s.item === item).flatMap(s => s.history);

/**
 * Histogram and the probability each distribution puts in every bin. Bin 0 is
 * exactly zero demand when the bin width is 1 (count data), else [0, w).
 */
export function distributionLab(item, rho = 1.5) {
  const v = itemValues(item), fit = momentFit(v, rho), max = Math.max(...v);
  const w = Math.max(1, Math.ceil((max + 1) / 28)), nb = Math.ceil((max + 1) / w);
  const obs = Array(nb).fill(0);
  v.forEach(x => { obs[Math.min(nb - 1, Math.floor(x / w))]++; });
  const N = v.length, edges = i => [i * w - (w === 1 ? 0.5 : 0), (i + 1) * w - (w === 1 ? 0.5 : 0)];
  const integ = (f, a, b) => { const k = 12, h = (b - a) / k; let s = 0; for (let j = 0; j < k; j++) s += f(a + (j + 0.5) * h) * h; return s; };
  const normal = obs.map((_, i) => { const [a, b] = edges(i); return normalCdf(b, fit.mu, fit.sd) - normalCdf(a, fit.mu, fit.sd); });
  const poisson = obs.map((_, i) => { let s = 0; for (let k = i * w; k < (i + 1) * w; k++) s += poissonPmf(k, fit.mu); return s; });
  // The first bin holds the zero mass and a density that can spike near 0 (y^(α−1)), so integrate it on a log scale.
  const logInteg = (f, b) => { const k = 80, u0 = Math.log(1e-9), u1 = Math.log(b), h = (u1 - u0) / k; let s = 0; for (let j = 0; j < k; j++) { const y = Math.exp(u0 + (j + 0.5) * h); s += f(y) * y * h; } return s; };
  const tw = y => tweedieDensity(y, fit.mu, fit.phi, rho);
  const tweedie = obs.map((_, i) => { const [a, b] = edges(i); return i === 0 ? tweedieZero(fit.mu, fit.phi, rho) + logInteg(tw, b) : integ(tw, a, b); });
  return { item, rho, fit, w, nb, obs: obs.map(c => c / N), N, normal, poisson, tweedie,
    normalNegative: normalCdf(w === 1 ? -0.5 : 0, fit.mu, fit.sd),
    tweedieZeroMass: tweedieZero(fit.mu, fit.phi, rho), poissonZeroMass: poissonPmf(0, fit.mu), varianceToMean: fit.sd ** 2 / fit.mu };
}

/** Per-item backtest error and loss history for each objective, from three runML results. */
export function objectiveSummary(runs) {
  return Object.fromEntries(Object.entries(runs).map(([k, r]) => {
    const bt = r.backtest;
    const byItem = Object.fromEntries(ITEMS.map(it => { const ids = PANEL.series.filter(s => s.item === it).map(s => s.id); return [it, wmape(ids.flatMap(i => bt.actual[i]), ids.flatMap(i => bt.forecasts[i]))]; }));
    const lh = r.bundle.models[1].lossHistory;
    return [k, { wmape: bt.wmape, byItem, loss: lh, lossRel: lh.map(x => x / lh[0]), negatives: Object.values(bt.forecasts).flat().filter(x => x < 0).length }];
  }));
}
export const ML_CFG = o => ({ strategy: 'recursive', objective: o });

/** Numbers quoted in the prose (tested in sim/dp/modules-g6.test.mjs). */
export function FACTS(summary) {
  const sp = distributionLab('SPARE-PART'), hm = distributionLab('HELMET');
  const f = {
    spareMean: sp.fit.mu, spareZeros: sp.fit.zeros, spareNormalNeg: sp.normalNegative, spareTweedieZero: sp.tweedieZeroMass, sparePoissonZero: sp.poissonZeroMass,
    spareVM: sp.varianceToMean, spareTweedieZero11: distributionLab('SPARE-PART', 1.1).tweedieZeroMass, helmetNormalNeg: hm.normalNegative, helmetZeros: hm.fit.zeros,
  };
  if (summary) {
    f.spare = Object.fromEntries(OBJ.map(o => [o.key, summary[o.key].byItem['SPARE-PART']]));
    f.overall = Object.fromEntries(OBJ.map(o => [o.key, summary[o.key].wmape]));
    f.negatives = Object.fromEntries(OBJ.map(o => [o.key, summary[o.key].negatives]));
    f.bestOverall = OBJ.map(o => o.key).sort((a, b) => f.overall[a] - f.overall[b])[0];
  }
  return f;
}

export const IQ = [
  { q: 'Why is Tweedie the default objective in o9\'s ML forecasting, and when would you change it?',
    a: `<p><strong>The DP Product Guide explains that most ML methods implicitly assume normally distributed data, while item-level demand is skewed toward low values with many zeros. Tweedie is the default to fit that shape. Other objectives are available when the demand distribution is different, and the choice should be confirmed by backtest.</strong></p>
<ul>
<li><strong>Normal assumption:</strong> symmetric around the mean, constant variance. Near zero, it puts probability on negative demand.</li>
<li><strong>Tweedie (1 &lt; ρ &lt; 2):</strong> a compound Poisson–gamma distribution: a point mass at zero plus a continuous, right-skewed part, with variance growing with the mean. It is fitted on a log scale, so predictions are not negative.</li>
<li><strong>Other options listed in the Guide:</strong> regression, poisson, regression_l1, regression_l2, fair, quantile, gamma.</li>
</ul>
<p><strong>When to change (general practice):</strong> Poisson for count data; regression (L2) for smooth, high-volume aggregates; L1 or quantile when the business wants a median or a service-level quantile. Decide by backtest, per slice if needed.</p>
<p><strong>Example (this module, 30-series panel, backtest WMAPE):</strong></p>
<table>
<tr><th>Objective</th><th>All items</th><th>Spare part (intermittent)</th></tr>
<tr><td>Tweedie</td><td>15.1%</td><td>76.5%</td></tr>
<tr><td>Regression</td><td>15.6%</td><td>82.1%</td></tr>
<tr><td>Poisson</td><td>13.9%</td><td>78.2%</td></tr>
</table>
<p>Poisson is best overall on this data while Tweedie wins on the spare part: a sensible default, not a guaranteed winner.</p>
<p><strong>Key takeaway:</strong> Tweedie fits zero-heavy, skewed demand and cannot go negative; validate it against the alternatives.</p>`,
    tip: 'Mention the log link (no negative forecasts) and the point mass at zero: those two properties are the practical reason.' },
  { q: 'What does the Tweedie variance power do?',
    a: `<p><strong>It sets how variance grows with the mean, Var = φ·μ<sup>ρ</sup>, and so which distribution the loss assumes. The DP Product Guide says values between 1 and 2 give a compound of discrete and continuous distributions: closer to 1 suits data with a large discrete, zero-heavy part, closer to 2 suits continuous, skewed data.</strong></p>
<table>
<tr><th>ρ</th><th>Distribution</th><th>Suits</th></tr>
<tr><td>1</td><td>Poisson-like</td><td>Counts</td></tr>
<tr><td>Between 1 and 2</td><td>Compound Poisson–gamma</td><td>Demand with zeros and skew</td></tr>
<tr><td>2</td><td>Gamma</td><td>Continuous, skewed, no zeros</td></tr>
</table>
<ul>
<li><strong>How to set it (from the Guide):</strong> analyse how your target's variance behaves and tune the power to match.</li>
<li><strong>Then:</strong> confirm with a backtest.</li>
</ul>
<p><strong>Example (this module, the spare part: 44% of months are zero):</strong> with ρ = 1.5 the model puts <strong>27%</strong> of probability at zero; with ρ = 1.1 it puts <strong>49%</strong>, much closer to what is observed. That is the Guide's advice in numbers: a power near 1 suits sparse, count-like data.</p>
<p><strong>Key takeaway:</strong> Var = φμ<sup>ρ</sup>; lower ρ for sparse counts, higher for continuous skewed volumes.</p>`,
    tip: 'Give the formula Var = φμ^ρ: it shows you know what "variance power" literally means.' },
  { q: 'A forecast for an intermittent spare part is trained with squared error. What problems do you expect?',
    a: `<p><strong>Squared error aims at the mean under a symmetric, constant-variance assumption. On intermittent demand it lets a few spikes dominate the fit, treats zeros as just small numbers, and in a linear model can even produce negative forecasts. A Tweedie or Poisson objective models the zeros and the skew.</strong></p>
<ul>
<li><strong>Spikes dominate:</strong> squaring makes the few large orders drive the fit.</li>
<li><strong>Zeros misunderstood:</strong> there is no point mass at zero, only a continuum.</li>
<li><strong>Negatives:</strong> possible in linear models; tree models average training values, so they usually stay non-negative.</li>
<li><strong>Measurement:</strong> judge it with a metric that suits intermittent demand, such as cumulative error.</li>
<li><strong>Explainability link (DP Product Guide):</strong> the choice of objective matters for decomposition. SHAP works best with regression and does not work with Tweedie, where stepwise decomposition is the documented alternative.</li>
</ul>
<p><strong>Example (this module, the spare part: mean 0.88 units a month, 44% zeros):</strong> a normal distribution puts <strong>10%</strong> of probability below zero; on HELMET, a high-volume item, the same figure is only <strong>0.37%</strong>. The trained spare-part models score <strong>82.1%</strong> with regression against <strong>76.5%</strong> with Tweedie.</p>
<p><strong>Key takeaway:</strong> match the loss to the demand's shape; for intermittent items that means Tweedie or Poisson, and stepwise decomposition for explanations.</p>`,
    tip: 'Linking objective choice to explainability (SHAP vs stepwise) is a strong, o9-specific touch.' },
];

export function mount(container) {
  container.innerHTML = createModuleShell({
    tag: 'Demand Planning · ML Forecasting',
    title: 'Objective Functions (Tweedie)',
    subtitle: 'The objective function is what the ML model minimises while it learns. Demand is skewed, often zero and never negative — so o9\'s ML engine trains on a Tweedie objective by default rather than plain squared error.',
    tabs: [
      { id: 'live', label: '📐 Fit the demand distribution' },
      { id: 'math', label: '🧮 Objectives compared', content: '<div id="ob-math">' + prose('<p>Training the ML engine with three objectives…</p>') + '</div>' },
      { id: 'o9', label: '🧭 Choosing in o9', content: o9Tab() },
      { id: 'iq', label: '🎯 Interview Q&A' },
    ],
  });
  container.querySelector('#tab-iq').innerHTML = createIQSection(IQ);
  return buildCanvas(container);
}

function buildCanvas(container) {
  const tab = container.querySelector('#tab-live');
  tab.innerHTML = canvasBlock({
    id: 'ob', height: 520,
    caption: 'Top: grey bars are the share of months at each demand level for one item across its six stores (48 months each). Lines are three distributions fitted to the same mean and variance: <span style="color:#F87171">normal</span> (red; the shaded tail is probability it puts on <em>negative</em> demand), <span style="color:#A78BFA">Poisson</span> and <span style="color:#0EA5A4">Tweedie</span> with variance power ρ. For whole-unit items each bar is one unit (a continuous distribution\'s values are rounded to the nearest unit); the ring at zero marks each distribution\'s probability of <em>exactly</em> zero — for Tweedie its point mass. Bottom: the ML engine trained with each objective — training loss as a share of its starting value, and backtest WMAPE for this item.',
    controls: select('ob-item', 'Item', ITEMS.map(v => ({ value: v, label: v })), 'SPARE-PART') + slider('ob-rho', 'Tweedie variance power ρ =', 1.1, 1.9, 0.1, 1.5),
  }) + explainer(`
    <h3>What you're watching</h3>
    <p>Start on <b>SPARE-PART</b>: lots of zero months, a few 3s and 4s. The normal curve is symmetric, so it spills probability below zero and misses the pile of zeros; Tweedie has a genuine point mass at zero and a right-skewed tail. Switch to <b>HELMET</b>: a high, steady volume where the three shapes nearly agree — the objective matters most where demand is sparse and skewed. Move <b>ρ</b> toward 1 and the Tweedie becomes lumpier and more zero-heavy; toward 2 it smooths into a skewed continuous curve.</p>
    <p>The bottom charts are real training runs: losses are on different scales, so each is shown relative to its start. The WMAPE bars are the honest test — the objective is a modelling choice to validate, not a law.</p>`);

  const canvas = tab.querySelector('#ob-canvas'), ctx = canvas.getContext('2d');
  const $ = s => tab.querySelector(s);
  let item = 'SPARE-PART', rho = 1.5, summary = null, alive = true, hoverBin = -1, hist = null;

  function drawHist(d) {
    const box = { x: 56, y: 34, w: 744, h: 220 };
    const all = [...d.obs, ...d.normal, ...d.poisson, ...d.tweedie];
    const { lo, hi, ticks } = niceTicks(0, Math.max(...all), 4);
    const yOf = linear(lo, hi, box.y + box.h, box.y);
    const slot = box.w / (d.nb + 1), xOf = i => box.x + slot * (i + 1);   // one extra slot on the left for "< 0"
    ctx.font = '9px system-ui'; ctx.textBaseline = 'middle';
    for (const t of ticks) { ctx.strokeStyle = DPV.grid; ctx.beginPath(); ctx.moveTo(box.x, yOf(t)); ctx.lineTo(box.x + box.w, yOf(t)); ctx.stroke(); ctx.fillStyle = DPV.muted; ctx.textAlign = 'right'; ctx.fillText(pct(t, 0), box.x - 6, yOf(t)); }
    // negative slot: normal's probability below zero
    ctx.fillStyle = C.red; ctx.globalAlpha = 0.28;
    ctx.fillRect(box.x + 4, yOf(d.normalNegative), slot - 8, box.y + box.h - yOf(d.normalNegative)); ctx.globalAlpha = 1;
    ctx.fillStyle = DPV.muted; ctx.textAlign = 'center'; ctx.textBaseline = 'top'; ctx.fillText('< 0', box.x + slot / 2, box.y + box.h + 6);
    d.obs.forEach((p, i) => {
      ctx.fillStyle = i === hoverBin ? '#CBD5E1' : '#64748B'; ctx.globalAlpha = 0.75;
      ctx.fillRect(xOf(i) + 2, yOf(p), slot - 4, box.y + box.h - yOf(p)); ctx.globalAlpha = 1;
    });
    const every = Math.ceil(d.nb / 14);
    for (let i = 0; i < d.nb; i += every) { ctx.fillStyle = DPV.muted; ctx.fillText(d.w === 1 ? String(i) : `${i * d.w}`, xOf(i) + slot / 2, box.y + box.h + 6); }
    const line = (vals, color, dash) => {
      ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.setLineDash(dash || []); ctx.beginPath();
      vals.forEach((p, i) => { const x = xOf(i) + slot / 2, y = yOf(p); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = color; vals.forEach((p, i) => { ctx.beginPath(); ctx.arc(xOf(i) + slot / 2, yOf(p), 2.2, 0, 7); ctx.fill(); });
    };
    line(d.normal, C.red, [5, 3]); line(d.poisson, C.violet, [2, 2]); line(d.tweedie, C.teal);
    if (d.w === 1) for (const [p, col] of [[d.tweedieZeroMass, C.teal], [d.poissonZeroMass, C.violet], [d.normal[0], C.red]]) {
      ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(xOf(0) + slot / 2, yOf(p), 7, 0, 7); ctx.stroke();
    }
    ctx.fillStyle = DPV.muted; ctx.textAlign = 'right'; ctx.textBaseline = 'alphabetic'; ctx.font = '9px system-ui';
    ctx.fillText(d.w === 1 ? 'units per store-month' : `units per store-month (bins of ${d.w})`, box.x + box.w, box.y + box.h + 28);
    return { box, slot, xOf };
  }

  function draw() {
    clear(ctx);
    const d = distributionLab(item, rho);
    drawLegend(ctx, 56, 16, [{ label: 'Observed share of months', color: '#64748B', kind: 'box' }, { label: 'Normal', color: C.red, dash: [5, 3] }, { label: 'Poisson', color: C.violet, dash: [2, 2] }, { label: `Tweedie ρ = ${rho.toFixed(1)}`, color: C.teal }]);
    hist = { ...drawHist(d), d };
    ctx.font = 'bold 10px system-ui'; ctx.textAlign = 'left'; ctx.fillStyle = DPV.text;
    ctx.fillText('Training loss ÷ starting loss (step-1 model, 80 rounds)', 56, 318);
    ctx.fillText(`Backtest WMAPE — ${item} vs all items`, 500, 318);
    if (!summary) { ctx.font = '12px system-ui'; ctx.fillText('training the ML engine with three objectives…', 280, 420); return; }
    drawLineChart(ctx, { x: 56, y: 332, w: 390, h: 150 }, {
      labels: summary.tweedie.lossRel.map((_, i) => String(i)), labelEvery: 20, yMin: 0, yMax: 1, yFmt: v => pct(v, 0),
      series: OBJ.map(o => ({ values: summary[o.key].lossRel, color: o.color, width: 2 })),
    });
    drawGroupedBars(ctx, { x: 520, y: 332, w: 280, h: 150 }, {
      labels: [item, 'all items'],
      groups: OBJ.map(o => ({ label: o.label, values: [summary[o.key].byItem[item], summary[o.key].wmape], color: o.color })),
      yMin: 0, yFmt: v => pct(v, 0),
    });
    drawLegend(ctx, 56, 506, OBJ.map(o => ({ label: o.label, color: o.color })));
  }

  function ledger() {
    const d = distributionLab(item, rho);
    const list = [
      { color: C.slate, title: `${item} — the data`, body: `Mean <b>${fmt(d.fit.mu, 1)}</b>, sd ${fmt(d.fit.sd, 1)} per store-month · <b>${pct(d.fit.zeros, 0)}</b> of months are zero · variance ÷ mean = ${fmt(d.varianceToMean, 2)}.` },
      { color: C.red, title: 'Normal fit', body: `Puts <b>${pct(d.normalNegative, 1)}</b> of its probability on negative demand${d.w === 1 ? ` and ${pct(d.normal[0], 0)} on a zero month (observed ${pct(d.obs[0], 0)})` : ''}.` },
      { color: C.teal, title: `Tweedie, ρ = ${rho.toFixed(1)}`, body: `Point mass at zero <b>${pct(d.tweedieZeroMass, 1)}</b> (Poisson: ${pct(d.poissonZeroMass, 1)}); dispersion φ = ${fmt(d.fit.phi, 2)} from Var = φμ<sup>ρ</sup>.` },
    ];
    if (summary) list.push({ color: C.violet, title: 'ML engine, three objectives', body: OBJ.map(o => `${o.label}: <b>${pct(summary[o.key].byItem[item])}</b> on ${item}, ${pct(summary[o.key].wmape)} overall`).join('<br>') });
    $('#ob-ledger').innerHTML = cards(list);
  }

  function status() {
    const st = $('#ob-status');
    if (hist && hoverBin >= 0 && hoverBin < hist.d.nb) {
      const d = hist.d, i = hoverBin;
      st.textContent = `${d.w === 1 ? `demand = ${i}` : `demand ${i * d.w}–${(i + 1) * d.w - 1}`}: observed ${pct(d.obs[i], 1)} · normal ${pct(d.normal[i], 1)} · Poisson ${pct(d.poisson[i], 1)} · Tweedie ${pct(d.tweedie[i], 1)}`;
    } else st.textContent = summary ? 'Hover a bar to compare the fitted probabilities' : 'training… (three recursive ML runs, one per objective)';
  }

  $('#ob-item').addEventListener('change', e => { item = e.target.value; draw(); ledger(); status(); });
  $('#ob-rho').addEventListener('input', e => { rho = Math.round(+e.target.value * 10) / 10; $('#ob-rho-val').textContent = rho.toFixed(1); draw(); ledger(); });
  canvas.addEventListener('mousemove', e => {
    if (!hist) return; const p = canvasPoint(canvas, e);
    hoverBin = p.y > 30 && p.y < 260 ? Math.floor((p.x - hist.box.x) / hist.slot) - 1 : -1;
    draw(); status();
  });
  canvas.addEventListener('mouseleave', () => { hoverBin = -1; draw(); status(); });
  draw(); ledger(); status();

  Promise.all(OBJ.map(o => getML(ML_CFG(o.key)))).then(rs => {
    if (!alive) return;
    summary = objectiveSummary(Object.fromEntries(OBJ.map((o, i) => [o.key, rs[i]])));
    draw(); ledger(); status();
    container.querySelector('#ob-math').innerHTML = mathTab(FACTS(summary));
  });
  return () => { alive = false; };
}

function mathTab(f) {
  return scroll(
    section('What the objective does', 'Gradient boosting fits each new tree to the gradient of the loss at the current prediction. The objective decides which errors hurt and how much.',
      table(['Objective', 'Assumes', 'Link / output', 'Gradient (prediction F)', 'Use when']
        , [
          ['Regression (L2, squared error)', 'Symmetric errors, constant variance', 'Identity — can in principle go negative', 'F − y', 'Smooth, high-volume, roughly symmetric demand'],
          ['Regression L1 (absolute error)', 'Robust to outliers; targets the median', 'Identity', 'sign(F − y)', 'Spiky data where the median is the right target'],
          ['Poisson', 'Counts; Var = μ', 'Log: μ = e<sup>F</sup> > 0', 'μ − y', 'Low counts without extra dispersion'],
          ['Tweedie, 1 < ρ < 2 (o9 default)', 'Point mass at 0 + skewed continuous part; Var = φμ<sup>ρ</sup>', 'Log: μ = e<sup>F</sup> > 0', '−y e<sup>(1−ρ)F</sup> + e<sup>(2−ρ)F</sup>', 'Item-level demand with zeros and spikes'],
          ['Gamma', 'Positive, skewed; Var ∝ μ²', 'Log', '—', 'Continuous positive volumes, no zeros'],
          ['Quantile', 'No distribution; targets a chosen quantile', 'Identity', 'asymmetric step', 'Service-level or range forecasts'],
        ])) +
    section('The panel\'s spare part', 'Fitted by moments to SPARE-PART\'s 288 store-months.',
      cards([
        { color: C.slate, title: 'The data', body: `Mean <b>${fmt(f.spareMean, 2)}</b> units a month; <b>${pct(f.spareZeros, 0)}</b> of months are zero; variance ÷ mean ${fmt(f.spareVM, 2)}.` },
        { color: C.red, title: 'Normal', body: `Puts <b>${pct(f.spareNormalNeg, 0)}</b> of probability below zero (−½ and lower). On HELMET, a high-volume item, the same figure is ${pct(f.helmetNormalNeg, 2)} — the normal is only harmless far from zero.` },
        { color: C.teal, title: 'Tweedie ρ = 1.5', body: `Point mass at zero <b>${pct(f.spareTweedieZero, 0)}</b>; Poisson gives ${pct(f.sparePoissonZero, 0)}; observed ${pct(f.spareZeros, 0)}. Lower ρ to 1.1 and the zero mass rises to <b>${pct(f.spareTweedieZero11, 0)}</b> — the Guide\'s advice that a power near 1 suits sparse, count-like data.` },
        ...(f.spare ? [{ color: C.violet, title: 'Trained models (backtest)', body: `SPARE-PART WMAPE — Tweedie <b>${pct(f.spare.tweedie)}</b>, regression ${pct(f.spare.regression)}, Poisson ${pct(f.spare.poisson)}. Over all items: Tweedie ${pct(f.overall.tweedie)}, regression ${pct(f.overall.regression)}, Poisson ${pct(f.overall.poisson)} — best overall here: ${f.bestOverall}. Negative forecasts from the regression model: ${f.negatives.regression} (trees average non-negative targets, so they rarely go below zero; a linear model can).` }] : []),
      ])) +
    section('Worked example — Tweedie as "how many orders × how big"', '', prose(`<p>Tweedie with 1 &lt; ρ &lt; 2 is a compound Poisson–gamma: in a month, a Poisson number of orders N arrives (λ per month) and each order's size is gamma-distributed. P(zero month) = P(N = 0) = e<sup>−λ</sup>. With mean μ = 1.5, dispersion φ = 1.2 and ρ = 1.5: λ = μ<sup>2−ρ</sup> / (φ(2 − ρ)) = 1.5<sup>0.5</sup> / 0.6 = 1.225 / 0.6 ≈ <b>2.04</b> orders a month, so P(0) = e<sup>−2.04</sup> ≈ <b>13%</b>. Raise φ to 3 and λ ≈ 0.82: P(0) ≈ <b>44%</b> — fewer, larger orders, more empty months, same mean.</p>`)) +
    section('Common misconceptions', '',
      table(['Belief', 'Reality'], [
        ['The objective is just a technical detail.', 'It defines what "a good forecast" means to the model: mean vs median vs quantile, and how zeros and spikes are weighted.'],
        ['Tweedie is always best.', `It is a sensible default for item-level demand; here Poisson edges it overall (${f.overall ? pct(f.overall.poisson) : '—'} vs ${f.overall ? pct(f.overall.tweedie) : '—'}) while Tweedie wins on the spare part. Validate.`],
        ['Training loss tells you which objective is better.', 'Losses are on different scales (deviance vs squared error). Compare objectives on a holdout with a business metric.'],
        ['A log link only prevents negatives.', 'It also makes effects multiplicative — a promotion lifts a big store more in units than a small one, which is usually right for demand.'],
      ]))
  );
}

function o9Tab() {
  return scroll(
    section('The CML objective function parameter', 'Paraphrased from the Product Guide.',
      cards([
        { color: C.teal, title: 'Default: Tweedie', body: 'Most forecasting algorithms implicitly assume normally distributed data. Demand is skewed toward low values with many zeros, so CML defaults to the Tweedie objective — suited to many zero periods with occasional large spikes.' },
        { color: C.blue, title: 'Alternatives', body: 'Regression, Poisson, regression L1 and L2, fair, quantile and gamma, for demand distributed differently.' },
        { color: C.violet, title: 'Tweedie variance power', body: 'Values between 1 and 2 describe a mix of discrete and continuous data; closer to 1 for sparse, count-like demand, closer to 2 for continuous skewed demand. Tune it from how the target\'s variance behaves.' },
        { color: C.amber, title: 'Knock-on: explainability', body: 'SHAP decomposition works best with the regression objective; with Tweedie its components come out on a log scale and o9 states SHAP does not work with Tweedie. Stepwise decomposition works with Tweedie.' },
      ])) +
    section('Matching the objective to the demand', 'A practical decision guide (standard practice).',
      table(['Demand pattern', 'Start with', 'Why'], [
        ['Intermittent, many zeros (spare parts, long tail)', 'Tweedie, ρ ≈ 1.2–1.5', 'Zero mass + skew; log link'],
        ['Low counts, few zeros', 'Poisson or Tweedie', 'Count nature, variance ≈ mean'],
        ['High volume, stable (aggregates, A-items)', 'Regression (L2) or Tweedie ρ → 2', 'Near-symmetric errors; shapes converge'],
        ['Spiky with outliers you cannot cleanse', 'L1 / fair', 'Less weight on extreme errors'],
        ['Need a service-level number', 'Quantile', 'Targets e.g. the 90th percentile directly'],
      ]) + prose('<p>The objective is set per forecast iteration as part of CML setup — a data-science decision made in a test environment and reviewed periodically, not a planner lever. Because slices can differ (sparse parts vs fast movers), slicing and objective choice are often decided together.</p>')) +
    section('Interview angle', '', prose('<p>Explain <b>why</b> the default (skew, zeros, non-negative, variance grows with level), <b>what</b> ρ does (Var = φμ<sup>ρ</sup>), <b>when</b> to change (distribution and business target), and the <b>knock-on</b> to explainability. Close with "and I would validate the choice in a backtest".</p>'))
  );
}
