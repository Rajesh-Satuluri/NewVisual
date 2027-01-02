// dp/accuracy.js — MAD · MAPE · WMAPE · Bias (Accuracy & Best Fit).
// Canvas: an editable actual / forecast table. Every metric is recomputed by
// sim/dp/accuracy.js on each keystroke, with the working written out, and the
// two lower charts show each month's contribution to MAPE and to WMAPE on the
// same scale — so the small-volume blow-up of MAPE is visible, not asserted.
import { createModuleShell, createIQSection } from '../../components/module-shell.js';
import { clear, drawGroupedBars, drawBars, drawLegend, canvasPoint, DPV, fmt, pct } from '../../components/dp-viz.js';
import { scorecard, pairs } from '../../sim/dp/accuracy.js';
import { holdout } from '../../sim/dp/backtest.js';
import { getRun, groupOf, C, cards, table, section, prose, scroll, canvasBlock, explainer, select, button } from './shared.js';

// Illustrative tables (our own numbers, not from the course).
export const PRESETS = {
  balanced: { label: 'HELMET-style month-to-month noise', A: [120, 135, 128, 150, 142, 160, 155, 148], F: [130, 128, 135, 140, 150, 152, 160, 145] },
  small: { label: 'Two tiny months (MAPE blow-up)', A: [200, 210, 8, 190, 205, 6, 220, 215], F: [190, 220, 20, 200, 195, 18, 210, 225] },
  bias: { label: 'Always about 10% high (bias)', A: [120, 135, 128, 150, 142, 160, 155, 148], F: [134, 146, 142, 163, 158, 174, 172, 161] },
  zero: { label: 'Zero-sales months (MAPE skips them)', A: [12, 0, 9, 15, 0, 11, 14, 10], F: [10, 4, 10, 12, 3, 12, 11, 12] },
};
const ENGINE_KEY = 'HELMET@DC-NORTH';

/** The engine preset: the run's winning model for HELMET, last 6 months hidden. */
export function enginePreset(run = getRun()) {
  const g = run.groups.find(x => x.key === ENGINE_KEY);
  const h = holdout(g.cleansed, g.winner.name, {}, 6);
  return { label: `Engine: ${ENGINE_KEY} holdout (${g.winner.label}, last 6 months hidden)`, A: h.actual.map(v => Math.round(v)), F: h.forecast.map(v => Math.round(v)), labels: run.labels.slice(run.history - 6, run.history) };
}

/** The working behind each metric, as text, plus the scorecard it must agree with. */
export function working(A, F) {
  const p = pairs(A, F), s = scorecard(A, F);
  const n = p.length, used = p.filter(x => x.a > 0);
  const sA = p.reduce((t, x) => t + x.a, 0), sAbs = p.reduce((t, x) => t + Math.abs(x.e), 0), sE = p.reduce((t, x) => t + x.e, 0);
  const sg = v => (v >= 0 ? '+' : '−') + fmt(Math.abs(v));
  return {
    s, n, sumA: sA, sumAbs: sAbs, sumE: sE,
    mad: `(${p.map(x => fmt(Math.abs(x.e))).join(' + ')}) ÷ ${n} = ${fmt(sAbs)} ÷ ${n} = <b>${fmt(s.mad, 2)}</b> units`,
    mape: `mean of |e| ÷ A over ${used.length} month${used.length === 1 ? '' : 's'} with A &gt; 0: (${used.map(x => pct(Math.abs(x.e) / x.a, 0)).join(' + ')}) ÷ ${used.length} = <b>${pct(s.mape)}</b>${s.mapeSkipped ? ` · <span style="color:${C.amber}">${s.mapeSkipped} zero-actual month${s.mapeSkipped > 1 ? 's' : ''} skipped</span>` : ''}`,
    wmape: `Σ|e| ÷ ΣA = ${fmt(sAbs)} ÷ ${fmt(sA)} = <b>${pct(s.wmape)}</b> → accuracy 1 − WMAPE = <b>${pct(s.accuracy)}</b>`,
    bias: `Σ(F − A) ÷ ΣA = ${sg(sE)} ÷ ${fmt(sA)} = <b>${s.bias >= 0 ? '+' : ''}${pct(s.bias)}</b> (${Math.abs(s.bias) < 0.02 ? 'roughly unbiased' : s.bias > 0 ? 'over-forecasting' : 'under-forecasting'})`,
    ts: `Σ(F − A) ÷ MAD = ${sg(sE)} ÷ ${fmt(s.mad, 2)} = <b>${s.trackingSignal.toFixed(2)}</b> ${Math.abs(s.trackingSignal) > 4 ? `<span style="color:${C.red}">beyond ±4 — systematic</span>` : '(inside ±4)'}`,
  };
}

/** Each month's contribution to MAPE (|e|/A ÷ n_used) and to WMAPE (|e|/ΣA). Both sum to the metric. */
export function contributions(A, F) {
  const p = pairs(A, F), used = p.filter(x => x.a > 0).length, sA = p.reduce((t, x) => t + x.a, 0);
  return p.map(x => ({ t: x.t, mape: x.a > 0 ? Math.abs(x.e) / x.a / used : null, wmape: sA ? Math.abs(x.e) / sA : NaN }));
}

export function FACTS() {
  const sc = k => scorecard(PRESETS[k].A, PRESETS[k].F);
  const small = sc('small'), bias = sc('bias'), zero = sc('zero'), bal = sc('balanced');
  const cs = contributions(PRESETS.small.A, PRESETS.small.F);
  const tinyShare = (cs[2].mape + cs[5].mape) / small.mape;
  const e = enginePreset();
  return { bal, small, bias, zero, tinyShare, engine: scorecard(e.A, e.F), worked: scorecard([100, 80, 50, 10], [90, 92, 55, 20]) };
}

export const IQ = [
  { q: 'Your MAPE is 38% but WMAPE is 9%. What is going on, and which do you report?',
    a: `<p><strong>MAPE gives every period (or item) the same weight, so a few small-volume periods with large percentage misses dominate it. WMAPE weights each error by volume, so it reflects the units the supply chain actually has to cover. A big gap almost always means small periods or items are inflating MAPE; WMAPE is the usual headline measure.</strong></p>
<ul>
<li><strong>MAPE:</strong> the average of |A − F| ÷ A over periods. A month that sold 6 and was forecast at 18 counts as a 200% miss, as much as a huge miss on a big month.</li>
<li><strong>WMAPE:</strong> Σ|A − F| ÷ ΣA. Each miss counts in units.</li>
<li><strong>When MAPE is fine:</strong> for one item with similar volumes each period. Never average it across a portfolio with tiny items in it.</li>
<li><strong>Zero actuals:</strong> MAPE is undefined when the actual is zero; WMAPE is not.</li>
</ul>
<p><strong>Example (the course's calculations):</strong> four months with absolute percentage errors of 8.91%, 6.90%, 10.34% and 10.85% give MAPE = <strong>9.25%</strong>. A 12-month table with total absolute error 228 on total actuals 4,458 gives WMAPE = 228 ÷ 4,458 = <strong>5.11%</strong>.</p>
<p><strong>Example (this module's "two tiny months" preset):</strong> MAPE is <strong>47.4%</strong> but WMAPE only <strong>6.7%</strong>. The two tiny months produce <strong>92%</strong> of the MAPE while holding under 2% of the volume.</p>
<p><strong>Key takeaway:</strong> report WMAPE as the headline; a large MAPE–WMAPE gap points at small periods or items.</p>`,
    tip: 'Name the mechanism (equal weight per period) and the fix (volume weighting), then say MAPE is undefined at zero.' },
  { q: 'How do accuracy and bias differ? Can a forecast be accurate but biased?',
    a: `<p><strong>Accuracy measures the size of the misses, ignoring direction; bias measures the systematic direction. A forecast can have a respectable WMAPE and still be biased, with every miss on the same side, which builds inventory (or shortages) month after month.</strong></p>
<ul>
<li><strong>Accuracy (MAD, MAPE, WMAPE):</strong> use the absolute error, so over- and under-forecasts both count.</li>
<li><strong>Bias:</strong> Σ(F − A) ÷ ΣA, using the signed error, so opposite misses cancel and the tilt remains. Sign convention here: positive = over-forecast.</li>
<li><strong>Tracking signal:</strong> cumulative signed error ÷ MAD. If errors are random it hovers near zero; a persistent bias drives it up. |TS| above about 4 is a common alarm (general practice).</li>
</ul>
<p><strong>Example (this module's "always 10% high" preset):</strong> WMAPE is <strong>9.8%</strong>, which looks respectable, but bias is <strong>+9.8%</strong> and the tracking signal is <strong>8.0</strong>: every miss is high. On the "balanced" preset, by contrast, WMAPE is 5.1% and bias only +0.2%.</p>
<p><strong>Key takeaway:</strong> track both; a WMAPE equal to the bias means every error points the same way.</p>`,
    tip: 'State the sign convention you use (here error = F − A, positive = over-forecast): interviewers check this.' },
  { q: 'Why is MAD not comparable across items, and when is it still the right metric?',
    a: `<p><strong>MAD is in units. A MAD of 20 is excellent for an item selling 2,000 a month and terrible for one selling 25, so it cannot rank items or roll up a portfolio. It is the right metric when you need the error in units, for example to size safety stock for one item.</strong></p>
<ul>
<li><strong>MAD:</strong> mean of |A − F|, in the item's units.</li>
<li><strong>Not comparable:</strong> it scales with volume, so big items always look worse.</li>
<li><strong>When it is right:</strong> sizing safety stock (the buffer covers errors in units), or explaining one item's miss to its planner.</li>
<li><strong>RMSE:</strong> the root of the mean squared error; it penalises large misses more than MAD does.</li>
<li><strong>Across items:</strong> use a scale-free measure such as WMAPE.</li>
</ul>
<p><strong>Example (the course's four months):</strong> errors of 9, 8, 9 and 23 units give MAD = 49 ÷ 4 = <strong>12.25</strong> units. One large month (212 actual, 189 forecast) contributes almost half.</p>
<p><strong>Key takeaway:</strong> MAD for units (safety stock, one item), WMAPE for comparison.</p>`,
    tip: 'Tie MAD to safety stock: the error distribution in units is what the buffer covers.' },
  { q: 'An item has several months of zero sales. Which metric breaks, and what do you use?',
    a: `<p><strong>MAPE breaks: it divides by the actual, so a zero-actual month is undefined and gets skipped, which hides a real miss. WMAPE survives because it divides by total volume. For intermittent items even WMAPE has a trap, so cumulative error over the horizon is used as well.</strong></p>
<ul>
<li><strong>MAPE:</strong> undefined at zero; tools skip those months, so forecasting 4 when nothing sold disappears from the score.</li>
<li><strong>WMAPE:</strong> counts every unit of error.</li>
<li><strong>The "forecast zero" trap:</strong> on a series that is mostly zeros, a forecast of zero everywhere can score better on period WMAPE than a sensible average, yet it would never put stock on the shelf.</li>
<li><strong>Cumulative error:</strong> did total forecast cover total demand over the period? This is how the engine scores intermittent items.</li>
</ul>
<p><strong>Example (this module's "zero sales" preset):</strong> MAPE skips <strong>2</strong> months and reports <strong>16.4%</strong>; WMAPE counts them and reports <strong>26.8%</strong>.</p>
<p><strong>Key takeaway:</strong> never MAPE on zeros; WMAPE plus cumulative error for intermittent items.</p>`,
    tip: 'Mention the "forecast zero" trap: it shows you have actually scored intermittent demand.' },
];

export function mount(container) {
  container.innerHTML = createModuleShell({
    tag: 'Demand Planning · Accuracy & Best Fit',
    title: 'MAD · MAPE · WMAPE · Bias',
    subtitle: 'Every forecast is wrong; the question is how wrong, in which direction, and measured how. Four numbers answer it — and each one can mislead you if you do not know what it weights.',
    tabs: [
      { id: 'live', label: '✏️ Edit the table' },
      { id: 'math', label: '🧮 The four metrics', content: mathTab() },
      { id: 'use', label: '⚖️ Choosing a metric', content: useTab() },
      { id: 'iq', label: '🎯 Interview Q&A' },
    ],
  });
  container.querySelector('#tab-iq').innerHTML = createIQSection(IQ);
  return buildCanvas(container);
}

function buildCanvas(container) {
  const tab = container.querySelector('#tab-live');
  const opts = [...Object.entries(PRESETS).map(([value, p]) => ({ value, label: p.label })), { value: 'engine', label: `Engine holdout: ${ENGINE_KEY}` }];
  tab.innerHTML = canvasBlock({
    id: 'acc',
    height: 440,
    caption: 'Top: actual (white) and forecast (teal) for each month, with the signed error e = F − A under each pair. Bottom: each month\'s <b>contribution</b> to MAPE (left) and to WMAPE (right), on the same scale — each set of bars sums to its metric. Edit any number in the table below the chart; everything recomputes.',
    controls: select('acc-preset', 'Table', opts, 'balanced'),
    controls2: button('acc-high', '+10% to every forecast') + button('acc-perfect', 'Forecast = actual') + button('acc-reset', 'Reset table'),
  }) + explainer(`
    <h3>What you're watching</h3>
    <p><strong>MAD</strong> is the average miss in units. <strong>MAPE</strong> turns each month's miss into a percentage of that month's actual and averages the percentages — so a month that sold 8 and was forecast at 20 counts as a 150% miss, exactly as heavily as a busy month. <strong>WMAPE</strong> divides the total miss by the total volume, so each month counts in proportion to its units. Load "Two tiny months" and compare the two bottom charts.</p>
    <p><strong>Bias</strong> keeps the sign: over- and under-forecasts cancel, and what is left is the tilt. Press "+10% to every forecast" on a balanced table: MAD and WMAPE grow a little, but bias jumps and the tracking signal crosses ±4.</p>
    <p><strong>Interview angle:</strong> say which metric you would report for a portfolio (WMAPE plus bias), why (volume weighting, direction), and the sign convention you use.</p>`);

  const canvas = tab.querySelector('#acc-canvas');
  const ctx = canvas.getContext('2d');
  const $ = s => tab.querySelector(s);
  const tbl = document.createElement('div');
  tbl.id = 'acc-table'; tbl.style.marginTop = '12px';
  $('#acc-ledger').before(tbl);

  let preset = 'balanced', A = [], F = [], labels = [], hover = null, geo = null;
  function load(k) {
    preset = k;
    const p = k === 'engine' ? enginePreset() : PRESETS[k];
    A = p.A.slice(); F = p.F.slice();
    labels = p.labels || A.map((_, i) => `M${i + 1}`);
    renderTable(); draw();
  }

  function renderTable() {
    const inp = (row, i, v) => `<input type="number" min="0" step="1" data-row="${row}" data-i="${i}" value="${v}" aria-label="${row === 'A' ? 'Actual' : 'Forecast'} ${labels[i]}" style="width:58px;background:var(--bg2);color:var(--text);border:1px solid var(--border);border-radius:4px;padding:2px 4px">`;
    tbl.innerHTML = `<div class="table-scroll"><table class="compare-table">
      <thead><tr><th>Month</th>${labels.map(l => `<th>${l}</th>`).join('')}<th>Total</th></tr></thead>
      <tbody>
        <tr><td style="font-weight:600;color:var(--text)">Actual A</td>${A.map((v, i) => `<td>${inp('A', i, v)}</td>`).join('')}<td id="acc-sumA"></td></tr>
        <tr><td style="font-weight:600;color:var(--text)">Forecast F</td>${F.map((v, i) => `<td>${inp('F', i, v)}</td>`).join('')}<td id="acc-sumF"></td></tr>
        <tr><td style="font-weight:600;color:var(--text)">Error e = F − A</td>${A.map((_, i) => `<td id="acc-e${i}"></td>`).join('')}<td id="acc-sumE"></td></tr>
      </tbody></table></div>`;
    tbl.querySelectorAll('input').forEach(el => el.addEventListener('input', () => {
      const v = Math.max(0, Number(el.value));
      if (!Number.isFinite(v)) return;
      (el.dataset.row === 'A' ? A : F)[+el.dataset.i] = v;
      draw();
    }));
  }
  const setInputs = () => tbl.querySelectorAll('input').forEach(el => { el.value = (el.dataset.row === 'A' ? A : F)[+el.dataset.i]; });

  function draw() {
    const s = scorecard(A, F), w = working(A, F), cs = contributions(A, F);
    clear(ctx);
    drawLegend(ctx, 56, 14, [{ label: 'Actual A', color: DPV.actual, kind: 'box' }, { label: 'Forecast F', color: DPV.forecast, kind: 'box' }]);
    geo = drawGroupedBars(ctx, { x: 56, y: 30, w: 744, h: 150 }, {
      labels, groups: [{ label: 'A', values: A, color: '#CBD5E1' }, { label: 'F', values: F, color: DPV.forecast }], yMin: 0,
    });
    ctx.save(); ctx.font = '10px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    A.forEach((a, i) => {
      const e = F[i] - a, x = 56 + geo.slot * i + geo.slot / 2;
      ctx.fillStyle = Math.abs(e) < 1e-9 ? DPV.muted : e > 0 ? C.amber : C.blue;
      ctx.fillText(`e = ${e >= 0 ? '+' : '−'}${fmt(Math.abs(e))}`, x, 30 + 150 + 20);
      if (hover === i) { ctx.strokeStyle = DPV.text; ctx.lineWidth = 1; ctx.strokeRect(56 + geo.slot * i + 2, 30, geo.slot - 4, 150); }
    });
    ctx.restore();
    const maxC = Math.max(0.01, ...cs.map(c => c.mape ?? 0), ...cs.map(c => c.wmape || 0));
    ctx.fillStyle = DPV.text; ctx.font = 'bold 11px system-ui'; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.fillText(`MAPE contributions  (|e| ÷ A ÷ n)  →  sum = MAPE = ${pct(s.mape)}`, 56, 246);
    ctx.fillText(`WMAPE contributions  (|e| ÷ ΣA)  →  sum = WMAPE = ${pct(s.wmape)}`, 456, 246);
    const big = v => v != null && v > 2 * (s.mape || 1) / Math.max(1, s.n - s.mapeSkipped);   // over twice an average month's share
    drawBars(ctx, { x: 56, y: 262, w: 350, h: 140 }, {
      labels, values: cs.map(c => c.mape), yMin: 0, yMax: maxC, yFmt: v => pct(v, 0), valueFmt: v => pct(v, 1),
      colorOf: (v, i) => (A[i] <= 0 ? DPV.muted : big(v) ? C.red : C.violet), highlight: hover,
    });
    drawBars(ctx, { x: 456, y: 262, w: 344, h: 140 }, {
      labels, values: cs.map(c => c.wmape), yMin: 0, yMax: maxC, yFmt: v => pct(v, 0), valueFmt: v => pct(v, 1),
      colorOf: () => C.teal, highlight: hover,
    });
    if (s.mapeSkipped) {
      ctx.fillStyle = C.amber; ctx.font = '10px system-ui'; ctx.textAlign = 'left';
      ctx.fillText(`${s.mapeSkipped} month(s) with A = 0 have no MAPE term (no bar) — the miss is simply ignored`, 56, 432);
    }
    // table totals
    $('#acc-sumA').textContent = fmt(w.sumA); $('#acc-sumF').textContent = fmt(F.reduce((t, v) => t + v, 0));
    A.forEach((a, i) => { const e = F[i] - a; const el = $(`#acc-e${i}`); el.textContent = `${e >= 0 ? '+' : '−'}${fmt(Math.abs(e))}`; el.style.color = e > 0 ? C.amber : e < 0 ? C.blue : ''; });
    $('#acc-sumE').textContent = `${w.sumE >= 0 ? '+' : '−'}${fmt(Math.abs(w.sumE))}`;
    $('#acc-status').textContent = hover == null
      ? `MAD ${fmt(s.mad, 1)} · MAPE ${pct(s.mape)} · WMAPE ${pct(s.wmape)} · bias ${s.bias >= 0 ? '+' : ''}${pct(s.bias)} · hover a month for its terms`
      : `${labels[hover]}: A ${fmt(A[hover])}, F ${fmt(F[hover])}, |e| ${fmt(Math.abs(F[hover] - A[hover]))} · MAPE term ${A[hover] > 0 ? pct(Math.abs(F[hover] - A[hover]) / A[hover]) : 'undefined (A = 0)'} · share of WMAPE ${pct(cs[hover].wmape)}`;
    $('#acc-ledger').innerHTML = cards([
      { color: C.slate, title: 'MAD — mean absolute deviation', body: w.mad },
      { color: C.violet, title: 'MAPE — mean absolute % error', body: w.mape },
      { color: C.teal, title: 'WMAPE — volume-weighted', body: w.wmape },
      { color: s.bias >= 0 ? C.amber : C.blue, title: 'Bias — direction', body: w.bias },
      { color: Math.abs(s.trackingSignal) > 4 ? C.red : C.green, title: 'Tracking signal', body: w.ts },
      { color: C.pink, title: 'MAPE ÷ WMAPE', body: Number.isFinite(s.mape / s.wmape) ? `<b>${(s.mape / s.wmape).toFixed(1)}×</b> — ${s.mape > 2 * s.wmape ? 'small periods dominate MAPE; report WMAPE' : 'the two agree: volumes are similar month to month'}.` : '—' },
    ]);
  }

  $('#acc-preset').addEventListener('change', e => load(e.target.value));
  $('#acc-high').addEventListener('click', () => { F = F.map(v => Math.round(v * 1.1)); setInputs(); draw(); });
  $('#acc-perfect').addEventListener('click', () => { F = A.slice(); setInputs(); draw(); });
  $('#acc-reset').addEventListener('click', () => load(preset));
  canvas.addEventListener('mousemove', e => {
    if (!geo) return; const p = canvasPoint(canvas, e);
    const i = Math.floor((p.x - 56) / geo.slot);
    hover = p.y < 215 && i >= 0 && i < A.length ? i : null; draw();
  });
  canvas.addEventListener('mouseleave', () => { hover = null; draw(); });
  load('balanced');
  return null;
}

function mathTab() {
  const f = FACTS(), wk = f.worked;
  return scroll(
    section('Four definitions', 'Error e = F − A for each period, so a positive error means the forecast was too high. Sums run over the periods being scored.',
      table(['Metric', 'Formula', 'Unit', 'What it answers'], [
        ['MAD', 'Σ|e| ÷ n', 'units', 'How many units do we miss by, on average?'],
        ['MAPE', '(1/n) Σ |e| ÷ A  (A &gt; 0 only)', '%', 'What is the typical miss as a % of each period\'s sales — every period weighted equally?'],
        ['WMAPE', 'Σ|e| ÷ ΣA', '%', 'What share of total volume did we miss? Big periods count more. Accuracy = 1 − WMAPE.'],
        ['Bias', 'Σe ÷ ΣA', '% (signed)', 'Do we lean high or low? Misses in opposite directions cancel.'],
        ['Tracking signal', 'Σe ÷ MAD', 'MADs', 'Is the bias persistent? |TS| &gt; 4 is a common alarm.'],
        ['RMSE', '√(Σe² ÷ n)', 'units', 'Like MAD but punishes big misses more — what parameter tuning usually minimises.'],
      ])) +
    section('Worked example — four months of one item', 'Actuals 100, 80, 50, 10; forecasts 90, 92, 55, 20. Errors −10, +12, +5, +10.',
      table(['Metric', 'Working', 'Result'], [
        ['MAD', '(10 + 12 + 5 + 10) ÷ 4 = 37 ÷ 4', fmt(wk.mad, 2) + ' units'],
        ['MAPE', '(10% + 15% + 10% + 100%) ÷ 4 = 135% ÷ 4', pct(wk.mape, 2)],
        ['WMAPE', '37 ÷ (100 + 80 + 50 + 10) = 37 ÷ 240', pct(wk.wmape, 2)],
        ['Bias', '(−10 + 12 + 5 + 10) ÷ 240 = +17 ÷ 240', '+' + pct(wk.bias, 2)],
        ['Tracking signal', '+17 ÷ 9.25', wk.trackingSignal.toFixed(2)],
      ]) +
      prose(`<p>The 10-unit month carries a 100% error, which alone contributes 25 of MAPE's ${pct(wk.mape, 1)}. In WMAPE the same 10 units are 10 ÷ 240 ≈ 4.2 points, the same as the 10-unit miss in the busiest month. That is the whole difference between the two: MAPE weights each <em>period</em> equally, WMAPE weights each <em>unit</em> equally.</p>`)) +
    section('The small-volume problem, on the canvas preset', 'The "Two tiny months" table: six months of about 200 units, two months of 8 and 6 units, each missed by 12.',
      cards([
        { color: C.violet, title: 'MAPE', body: `<b>${pct(f.small.mape)}</b>. The two tiny months alone produce <b>${pct(f.tinyShare, 0)}</b> of it, although they are under 2% of volume.` },
        { color: C.teal, title: 'WMAPE', body: `<b>${pct(f.small.wmape)}</b>. Each miss counts in units, so two 12-unit misses are two 12-unit misses — no more.` },
        { color: C.amber, title: 'Zero actuals', body: `On the zero-sales preset MAPE skips <b>${f.zero.mapeSkipped}</b> months: forecasting 4 and 3 units when nothing sold is a real miss that MAPE simply does not see. WMAPE counts it: <b>${pct(f.zero.wmape)}</b>.` },
      ])) +
    section('From the engine', `The run's winning model on ${ENGINE_KEY}, trained without the last 6 months and scored on them (choose "Engine holdout" on the canvas).`,
      prose(`<p>MAD <b>${fmt(f.engine.mad, 1)}</b> units · MAPE <b>${pct(f.engine.mape)}</b> · WMAPE <b>${pct(f.engine.wmape)}</b> · bias <b>${f.engine.bias >= 0 ? '+' : ''}${pct(f.engine.bias)}</b>. On a stable, mid-volume item MAPE and WMAPE are close; they part ways when volumes differ a lot between the periods (or items) being averaged.</p>`))
  );
}

function useTab() {
  const f = FACTS();
  return scroll(
    section('Accuracy versus bias', 'Two different questions; you need both.',
      cards([
        { color: C.teal, title: 'Accuracy (size of misses)', body: 'MAD, MAPE, WMAPE use |e|. They never cancel: a +20 and a −20 are 40 units of miss.' },
        { color: C.amber, title: 'Bias (direction)', body: `Uses signed e. The "Always 10% high" preset has WMAPE <b>${pct(f.bias.wmape)}</b> — respectable — but bias <b>+${pct(f.bias.bias)}</b> and tracking signal <b>${f.bias.trackingSignal.toFixed(1)}</b>: every miss is high, so inventory builds every month.` },
        { color: C.blue, title: 'Why bias matters more than it looks', body: 'Random error is absorbed by safety stock. Systematic error is not: it shifts the whole plan, and supply builds or starves every period until someone corrects it.' },
      ])) +
    section('Which metric when', '',
      table(['Situation', 'Use', 'Why'], [
        ['Portfolio KPI, roll-up across items or months', 'WMAPE (or accuracy = 1 − WMAPE) + bias', 'Volume-weighted, so it reflects the units supply has to cover; bias adds direction.'],
        ['One item, explaining a miss', 'MAD (units) and the error per period', 'Planners think in units; "we missed by 12 a month" is actionable.'],
        ['Sizing safety stock', 'Error spread in units (MAD or RMSE)', 'The buffer covers the distribution of misses, in units.'],
        ['Items with zero months, intermittent parts', 'WMAPE plus cumulative error over the lead time', 'MAPE is undefined at zero; period WMAPE rewards forecasting zero.'],
        ['Persistent over- or under-forecasting', 'Bias and tracking signal', '|TS| beyond about 4 means the error is not random.'],
      ])) +
    section('Common misconceptions', '',
      table(['Belief', 'Reality'], [
        ['MAPE and WMAPE are the same thing with different names.', `Only when volumes are similar. On "Two tiny months" MAPE is ${pct(f.small.mape)} and WMAPE ${pct(f.small.wmape)}.`],
        ['Low MAPE means low bias.', `Absolute metrics hide direction. The 10%-high table has WMAPE ${pct(f.bias.wmape)} and bias +${pct(f.bias.bias)}.`],
        ['Skipping zero-actual periods in MAPE is harmless.', 'It drops real misses (forecasting 4 when nothing sold) and flatters the forecast.'],
        ['MAD tells me which item is forecast best.', 'MAD is in units; big items always look worse. Compare with a scale-free metric.'],
        ['Accuracy can be negative.', 'WMAPE can exceed 100%; accuracy is usually floored at 0 (max(0, 1 − WMAPE)).'],
      ])) +
    section('In o9 and in interviews', '',
      prose('<p>The course introduces MAD, MAPE and WMAPE as the accuracy metrics a planner uses to judge statistical forecasts. In practice accuracy is measured at a <em>lag</em> (the forecast made some months before the actual) and at an agreed level of the hierarchy — see <a href="#dp-lag-accuracy">Lag &amp; Forecast Versions</a>. The same metrics score models in a backtest (<a href="#dp-backtesting">Backtesting &amp; Holdout</a>) and process steps in <a href="#dp-fva">Forecast Value Added</a>. Sign conventions differ between companies (some use A − F); state yours. This tool uses e = F − A, so positive bias = over-forecast.</p>'))
  );
}
