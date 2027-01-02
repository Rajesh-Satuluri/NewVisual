// dp/causal.js — Causal Models & Leading Indicators (Statistical Models).
// Canvas: shift a driver in time and watch its correlation with demand rise
// and fall. Two drivers: an invented leading indicator for CITY-BIKE (a
// cycling search-interest index that runs two months ahead of purchases —
// generated deterministically below, not o9 or market data) and the real
// KIDS-BIKE promotion calendar from the dataset. crossCorrelation, ols and
// causalModel come from sim/dp/regression.js.
import { createModuleShell, createIQSection } from '../../components/module-shell.js';
import { clear, drawLineChart, drawBars, drawScatter, drawLegend, canvasPoint, DPV, fmt, pct } from '../../components/dp-viz.js';
import { fitModel } from '../../sim/dp/models.js';
import { crossCorrelation, ols } from '../../sim/dp/regression.js';
import { BIKE_SEASON } from '../../sim/dp/series.js';
import { mulberry32, gauss } from '../../sim/dp/util.js';
import { getRun, groupOf, C, cards, table, section, prose, scroll, canvasBlock, explainer, slider, select, button } from './shared.js';

export const TRUE_LEAD = 2;

/**
 * An illustrative leading indicator: a search-interest index for cycling
 * that peaks `lead` months before bike purchases do, with a little growth
 * and seeded noise. Covers history + horizon (48 months). Deterministic.
 */
export function leadingIndicator({ lead = TRUE_LEAD, n = 48, seed = 31 } = {}) {
  const rng = mulberry32(seed);
  return Array.from({ length: n }, (_, t) => Math.round(100 * BIKE_SEASON[(t + lead) % 12] * (1 + 0.004 * t) * (1 + 0.06 * gauss(rng))));
}

/**
 * Regress demand y_t on the driver L months earlier, x_{t−L}. Returns the
 * fit (a, b, R²), the explained series over history + L months, and the
 * forecasts the driver already makes possible (months N … N+L−1).
 */
export function laggedFit(x, y, L) {
  const N = y.length;
  const X = [], Y = [];
  for (let t = L; t < N; t++) { X.push([x[t - L]]); Y.push(y[t]); }
  const r = ols(X, Y, ['driver']);
  const a = r.beta[0], b = r.beta[1];
  const explained = Array.from({ length: N + L }, (_, t) => (t < L || t - L >= x.length ? null : a + b * x[t - L]));
  return { a, b, r2: r.r2, explained, ahead: explained.slice(N), regression: r };
}

const DRIVERS = [
  { value: 'indicator', label: 'Search-interest index → CITY-BIKE @ DC-NORTH' },
  { value: 'promo', label: 'Promotion calendar → KIDS-BIKE @ DC-NORTH' },
];

function setup(kind, run = getRun()) {
  const N = run.history;
  if (kind === 'indicator') {
    const g = run.groups.find(x => x.key === 'CITY-BIKE@DC-NORTH');
    return { g, y: g.cleansed, x: leadingIndicator(), xHist: leadingIndicator().slice(0, N), name: 'search index', unit: 'index point' };
  }
  const g = run.groups.find(x => x.key === 'KIDS-BIKE@DC-NORTH');
  return { g, y: g.cleansed, x: g.drivers.promo, xHist: g.drivers.promo.slice(0, N), name: 'promotion', unit: 'promo month' };
}

export function FACTS(run = getRun()) {
  const ind = setup('indicator', run), pro = setup('promo', run);
  const ccI = crossCorrelation(ind.xHist, ind.y, 6), ccP = crossCorrelation(pro.xHist, pro.y, 6);
  const kb = pro.g;
  const full = fitModel('causal', kb.cleansed, { drivers: { promo: kb.drivers.promo, price: kb.drivers.price } }, 12);
  const pre = fitModel('causal', kb.cleansed.slice(0, 30), { drivers: { promo: kb.drivers.promo, price: kb.drivers.price } }, 6);
  const coef = (m, n) => m.state.regression.coef.find(c => c.name === n);
  const best = laggedFit(ind.x, ind.y, ccI.bestLag), zero = laggedFit(ind.x, ind.y, 0);
  return {
    indicatorBestLag: ccI.bestLag, indicatorBestR: ccI.bestR, indicatorR0: ccI.byLag[0].r,
    indicatorR2Best: best.r2, indicatorR2Zero: zero.r2, indicatorSlope: best.b,
    promoBestLag: ccP.bestLag, promoR0: ccP.byLag[0].r, promoR6: ccP.byLag[6].r,
    promoLift: coef(full, 'promo').value, promoT: coef(full, 'promo').t, priceCoef: coef(full, 'price').value, fullDropped: full.state.dropped.map(d => d.name),
    preDropped: pre.state.dropped.map(d => d.name), prePromoLift: coef(pre, 'promo').value,
    kidsWinner: kb.chosen,
    kidsCausal: kb.ranking.find(r => r.name === 'causal').score, kidsSes: kb.ranking.find(r => r.name === 'ses').score,
    kidsModelDrivers: Object.keys(kb.model.params.drivers || {}),
  };
}

export const IQ = [
  { q: 'What is a causal forecasting model, and how is it different from a time-series model?',
    a: `<p><strong>A causal model explains demand with drivers outside the series, such as price, promotions, holidays or economic indicators, usually by regression. A time-series model only extrapolates the series' own past, so it cannot know that a promotion or a price change is coming.</strong></p>
<ul>
<li><strong>Form:</strong> F<sub>t</sub> = b<sub>0</sub> + b<sub>1</sub>·promo<sub>t</sub> + b<sub>2</sub>·price<sub>t</sub> + …</li>
<li><strong>Payoff:</strong> it forecasts the effect of a planned event and answers what-if questions.</li>
<li><strong>Cost:</strong> you need future values of every driver, and the relationship must stay stable.</li>
<li><strong>The course's case:</strong> a government ban on poultry items during a bird-flu outbreak changes demand in a way no time-series model would foresee; causal analysis finds the drivers and quantifies their effect by regression.</li>
</ul>
<p><strong>Example (this module, KIDS-BIKE @ DC-NORTH):</strong> the engine's best fit picks the causal regression, with promotion, holiday and price as drivers. Its backtest WMAPE is <strong>9.2%</strong>, against <strong>22.7%</strong> for single smoothing: the causal model reads the promotions from the plan.</p>
<p><strong>Key takeaway:</strong> causal models explain and can plan events, but only if the drivers' future values are known.</p>`,
    tip: 'Always mention the future-values requirement: it is the practical catch of causal models.' },
  { q: 'What is a leading indicator and how do you find one?',
    a: `<p><strong>A variable whose movements show up in demand some periods later. Find the lead by correlating demand with the indicator shifted back 0, 1, 2 … periods and picking the lag where the correlation peaks; then quantify the effect by regression on the lagged indicator and validate it on held-out data.</strong></p>
<ul>
<li><strong>Typical examples (general practice):</strong> search and web traffic before purchases, quotes before orders, construction starts before building materials. The course's bird-flu case looks at indicators such as poultry retail prices.</li>
<li><strong>The lead is the horizon you get for free:</strong> a two-month lead lets you forecast two months ahead from data you already have.</li>
<li><strong>Check it makes sense:</strong> there should be a plausible mechanism behind the lag.</li>
</ul>
<p><strong>Example (this module: an illustrative search-interest index and CITY-BIKE):</strong></p>
<table>
<tr><th>Shift</th><th>Correlation r</th><th>R² of the regression</th></tr>
<tr><td>0 months</td><td>0.40</td><td>0.16</td></tr>
<tr><td>2 months (the peak)</td><td>0.97</td><td>0.94</td></tr>
</table>
<p>Unshifted, the index looks weak; shifted by its two-month lead, it explains almost all of CITY-BIKE's variation, and gives a two-month forecast horizon from data in hand.</p>
<p><strong>Key takeaway:</strong> scan the lags, pick the peak, regress on the lagged indicator, validate out of sample.</p>`,
    tip: 'Say "the lead length is the horizon you get for free": it shows you know why the lag matters.' },
  { q: 'Correlation is not causation — what can go wrong with causal models?',
    a: `<p><strong>A correlation can be spurious, two drivers can move together so their effects cannot be separated, a driver may be impossible to forecast, and relationships drift. Insist on a plausible mechanism, check for collinearity, and backtest.</strong></p>
<ul>
<li><strong>Spurious correlation:</strong> two series that share a trend or season correlate without any causal link, and a regular rhythm can correlate at the wrong lag.</li>
<li><strong>Multicollinearity:</strong> if price is always cut exactly when a promotion runs, the regression cannot tell their effects apart; coefficients become unstable or cannot be estimated.</li>
<li><strong>Unknown futures:</strong> a driver you cannot forecast does not help you forecast.</li>
<li><strong>Drift:</strong> a relationship estimated on the past may weaken or change.</li>
</ul>
<p><strong>Example (this module, KIDS-BIKE):</strong></p>
<ul>
<li><strong>Collinearity:</strong> for the first 30 months, price = 199 − 20 × promotion exactly, so price carries no information the promotion flag does not. The engine drops price and gives the whole effect to promotion (lift <strong>55.6</strong> units). After a permanent price cut, price moves on its own and both can be estimated: promotion <strong>43.1</strong> units (t = 3.2) and price <strong>−0.74</strong> units per unit of price.</li>
<li><strong>A spurious lag:</strong> promotions come roughly every six months, so the correlation at a six-month lag is <strong>0.48</strong>, even though a promotion acts only in its own month.</li>
</ul>
<p><strong>Key takeaway:</strong> mechanism, collinearity check, backtest; a high correlation alone proves nothing.</p>`,
    tip: 'Give a concrete collinearity example (price cut always with the promotion): it lands well.' },
];

export function mount(container) {
  container.innerHTML = createModuleShell({
    tag: 'Demand Planning · Statistical Models',
    title: 'Causal Models & Leading Indicators',
    subtitle: 'Causal models forecast demand from the drivers behind it rather than from the series\' own past. The craft is finding drivers that genuinely move demand, measuring when they act, and quantifying by how much.',
    tabs: [
      { id: 'live', label: '🧷 Shift a driver in time' },
      { id: 'method', label: '🧮 Causal analysis, step by step', content: methodTab() },
      { id: 'pitfalls', label: '⚠️ Pitfalls & practice', content: pitfallsTab() },
      { id: 'iq', label: '🎯 Interview Q&A' },
    ],
  });
  container.querySelector('#tab-iq').innerHTML = createIQSection(IQ);
  return buildCanvas(container);
}

function buildCanvas(container) {
  const tab = container.querySelector('#tab-live');
  tab.innerHTML = canvasBlock({
    id: 'cz',
    height: 560,
    caption: 'Top: monthly demand from the engine (white) and the demand the driver explains when it is <b>shifted L months later</b> (orange: a + b × driver<sub>t−L</sub>, fitted by least squares). Teal dots are forecasts the shifted driver already makes possible beyond the last actual. The strip below is the driver as published. Bottom left: the correlation at every shift L = 0 … 6 (current shift highlighted). Bottom right: demand against the shifted driver, with the regression line. The search-interest index is <b>invented for illustration</b>; the promotion calendar is the dataset\'s own.',
    controls: select('cz-driver', 'Driver', DRIVERS, 'indicator') + slider('cz-lag', 'Shift L =', 0, 6, 1, 0),
    controls2: button('cz-scan', '🔍 Scan the shifts and stop at the peak') + button('cz-zero', 'L = 0 (same month)'),
  }) + explainer(`
    <h3>What you're watching</h3>
    <p>Slide <strong>L</strong> and the orange line moves: it is the driver from L months earlier, scaled by a regression onto demand. When the shift matches how the driver really acts, the orange line lies on top of the white one, the bar on the left is tallest, and the scatter tightens around its line. For the search index that happens at a lag of a couple of months — people research before they buy — and the teal dots show the payoff: forecasts for the next L months from data already in hand.</p>
    <p>Switch to the <strong>promotion calendar</strong>. Its correlation peaks at L = 0: a promotion lifts demand in its own month, so it is a coincident driver, useful only because promotions are <em>planned</em> ahead. Notice the second bump at L = 6 — promotions here run about every six months, so a promotion "predicts" the next one's lift. That is a spurious lead: no mechanism, just a calendar rhythm.</p>
    <p><strong>Interview angle:</strong> find the lag by cross-correlation, quantify with regression, and demand a mechanism before you trust it.</p>`);

  const canvas = tab.querySelector('#cz-canvas');
  const ctx = canvas.getContext('2d');
  const run = getRun();
  const N = run.history, H = run.horizon;
  const $ = s => tab.querySelector(s);
  let kind = 'indicator', L = 0, hover = null, geo = null, sc = null, raf = null;

  function draw() {
    const s = setup(kind, run);
    const cc = crossCorrelation(s.xHist, s.y, 6);
    const fit = laggedFit(s.x, s.y, L);
    const isPromo = kind === 'promo';
    clear(ctx);
    drawLegend(ctx, 56, 14, [
      { label: 'Demand (cleansed)', color: DPV.actual }, { label: `Explained by ${s.name}, shifted L = ${L}`, color: C.orange },
      { label: 'Forecast from the shifted driver', color: DPV.forecast, kind: 'dot' },
    ]);
    const shown = fit.explained.slice(0, Math.min(N + L, N + H));
    geo = drawLineChart(ctx, { x: 56, y: 30, w: 744, h: 170 }, {
      labels: run.labels,
      series: [
        { values: s.y, color: DPV.actual, width: 1.6 },
        { values: shown, color: C.orange, width: 1.8 },
        { values: fit.ahead, from: N, color: DPV.forecast, width: 0.01, dots: true, dotR: 4 },
      ],
      windows: [{ from: N, to: N + H - 1, label: L ? `forecast · driver known ${L} month${L > 1 ? 's' : ''} ahead` : 'forecast · driver gives no lead', color: DPV.forecast },
        ...(isPromo ? s.x.slice(0, N + H).map((p, t) => (p ? { from: t, to: t, color: DPV.promo, alpha: 0.12 } : null)).filter(Boolean) : [])],
      cursor: hover,
    });
    ctx.fillStyle = DPV.muted; ctx.font = '10px system-ui'; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.fillText(isPromo ? 'Promotion calendar as planned (1 = promotion month), history and horizon' : 'Search-interest index as published (invented, index points), history and horizon', 56, 238);
    drawLineChart(ctx, { x: 56, y: 246, w: 744, h: 50 }, {
      labels: run.labels, ticks: 2,
      series: [{ values: s.x.slice(0, N + H), color: C.orange, width: 1.4, dots: isPromo, dotR: 1.6 }],
      windows: [{ from: N, to: N + H - 1, color: DPV.forecast }], cursor: hover, yMin: 0,
      yFmt: v => (isPromo ? v.toFixed(1) : fmt(v)),
    });
    // r by lag
    ctx.fillStyle = DPV.muted; ctx.textAlign = 'left';
    ctx.fillText('Correlation of demand with the driver shifted L months', 56, 342);
    drawBars(ctx, { x: 56, y: 352, w: 360, h: 150 }, {
      labels: cc.byLag.map(b => `L=${b.lag}`), values: cc.byLag.map(b => b.r), yMin: -1, yMax: 1,
      highlight: L, valueFmt: v => v.toFixed(2), yFmt: v => v.toFixed(1),
      colorOf: (v, i) => (i === cc.bestLag ? C.amber : v >= 0 ? C.orange : C.blue),
    });
    // scatter
    ctx.fillStyle = DPV.muted; ctx.textAlign = 'left';
    ctx.fillText(`Demand vs ${s.name} ${L ? `${L} month${L > 1 ? 's' : ''} earlier` : 'same month'} · R² = ${fit.r2.toFixed(2)}`, 470, 342);
    const pts = [];
    for (let t = L; t < N; t++) pts.push({ x: s.x[t - L] + (isPromo ? ((t * 37) % 11 - 5) / 60 : 0), y: s.y[t], color: hover === t ? C.amber : C.orange, r: hover === t ? 5 : 3.2, alpha: 0.8, t });
    sc = drawScatter(ctx, { x: 470, y: 352, w: 330, h: 150 }, {
      points: pts, line: { a: fit.a, b: fit.b, color: DPV.forecast }, yMin: 0,
      xMin: isPromo ? -0.3 : undefined, xMax: isPromo ? 1.3 : undefined,
      xLabel: isPromo ? 'promotion (0 / 1, jittered)' : 'search index (L months earlier)', xFmt: v => (isPromo ? v.toFixed(1) : fmt(v)),
    });

    $('#cz-lag-val').textContent = L;
    $('#cz-status').textContent = hover == null
      ? `r at L = ${L}: ${cc.byLag[L].r.toFixed(2)} · peak at L = ${cc.bestLag} (r = ${cc.bestR.toFixed(2)}) · hover the chart to read values`
      : `${run.labels[hover]} · ${hover < N ? `demand ${fmt(s.y[hover])} · ` : ''}${s.name}${L ? ` from ${run.labels[hover - L] ?? '—'}` : ''} ${hover - L >= 0 ? fmt(s.x[hover - L], isPromo ? 0 : 0) : '—'}${fit.explained[hover] != null ? ` · explained ${fmt(fit.explained[hover], 1)}` : ''}`;
    const cards_ = [
      { color: C.amber, title: 'Where the correlation peaks', body: `<b>L = ${cc.bestLag}</b>, r = <b>${cc.bestR.toFixed(2)}</b>. At your shift L = ${L}: r = ${cc.byLag[L].r.toFixed(2)}.` },
      { color: C.orange, title: 'Quantified effect', body: `demand ≈ ${fmt(fit.a, 1)} ${fit.b >= 0 ? '+' : '−'} ${fmt(Math.abs(fit.b), isPromo ? 1 : 2)} × ${s.name}<sub>t−${L}</sub> · R² <b>${fit.r2.toFixed(2)}</b>${isPromo ? ` — a promotion month adds about <b>${fmt(fit.b)}</b> units.` : ` — each ${s.unit} adds about ${fmt(fit.b, 2)} units.`}` },
      { color: C.teal, title: 'Free forecast horizon', body: L ? `The driver is known ${L} month${L > 1 ? 's' : ''} ahead: ${fit.ahead.map((v, i) => `${run.labels[N + i]} ≈ <b>${fmt(v)}</b>`).join(', ')}.` : (isPromo ? 'None from the lag — but the promotion calendar is planned, so its future values are known anyway.' : 'None: at L = 0 you would need to forecast the indicator itself first.') },
    ];
    if (isPromo) {
      const m = fitModel('causal', s.y, { drivers: s.g.drivers }, H);
      cards_.push({ color: C.violet, title: 'Full causal model (engine)', body: m.state.regression.coef.filter(c => c.name !== 'intercept').map(c => `${c.name} <b>${fmt(c.value, c.name === 'trend' || c.name === 'price' ? 2 : 1)}</b>`).join(' · ') + ` · R² ${m.state.regression.r2.toFixed(2)}${m.state.dropped.length ? ` · dropped: ${m.state.dropped.map(d => d.name).join(', ')}` : ''}` });
    }
    $('#cz-ledger').innerHTML = cards(cards_);
  }

  const stopScan = () => { if (raf) cancelAnimationFrame(raf); raf = null; };
  function scan() {
    stopScan();
    const s = setup(kind, run);
    const best = crossCorrelation(s.xHist, s.y, 6).bestLag;
    let last = 0, step = 0;
    L = 0; $('#cz-lag').value = 0; draw();
    const tick = now => {
      if (!last) last = now;
      if (now - last > 420) {
        last = now; step++;
        L = step <= 6 ? step : best;
        $('#cz-lag').value = L; draw();
        if (step > 6) { raf = null; return; }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
  }

  $('#cz-driver').addEventListener('change', e => { stopScan(); kind = e.target.value; draw(); });
  $('#cz-lag').addEventListener('input', e => { stopScan(); L = +e.target.value; draw(); });
  $('#cz-scan').addEventListener('click', scan);
  $('#cz-zero').addEventListener('click', () => { stopScan(); L = 0; $('#cz-lag').value = 0; draw(); });
  canvas.addEventListener('mousemove', e => { if (!geo) return; const p = canvasPoint(canvas, e); hover = p.y < 300 ? geo.tAt(p.x) : null; draw(); });
  canvas.addEventListener('mouseleave', () => { hover = null; draw(); });
  draw();
  return () => stopScan();
}

function methodTab() {
  const f = FACTS();
  return scroll(
    section('What causal analysis is', 'Cause → effect: identify what moves demand, then model the movement.',
      prose('<p>A time-series model asks "what did demand do before?". A causal model asks "<em>why</em> did demand do that?" — and uses the answer. If a promotion, a price change, a competitor\'s launch, a regulation or the weather moves demand, a model that includes that driver can forecast its effect, including for events that have not happened yet. Three steps, in order: correlation analysis, finding leading indicators, quantifying the effect.</p>')) +
    section('1 · Correlation analysis', 'Screen candidate drivers: does the driver move with demand?',
      table(['Pearson r', 'Reading'], [
        ['+0.7 to +1', 'Strong positive: the driver and demand rise together'],
        ['−0.3 to +0.3', 'Weak: little linear relationship'],
        ['−1 to −0.7', 'Strong negative: e.g. price up, demand down'],
      ]) +
      prose('<p>Correlation is a screen, not proof. Candidates should come from business logic first — what plausibly drives this product? — and only then be tested on the data. See <a href="#dp-correlation-regression">Correlation & Regression</a>.</p>')) +
    section('2 · Finding leading indicators', 'Shift the candidate in time; the lag where correlation peaks is its lead.',
      table(['Driver', 'r at L = 0', 'Peak', 'Reading'], [
        ['Search-interest index → CITY-BIKE (illustrative)', f.indicatorR0.toFixed(2), `L = ${f.indicatorBestLag}, r = ${f.indicatorBestR.toFixed(2)}`, `Leads purchases by ${f.indicatorBestLag} months: a ${f.indicatorBestLag}-month forecast horizon from data in hand.`],
        ['Promotion calendar → KIDS-BIKE', f.promoR0.toFixed(2), `L = ${f.promoBestLag}`, 'Coincident: acts in its own month. Useful because it is planned.'],
      ]) +
      prose(`<p>Shifting matters: unshifted, the search index explains R² = ${f.indicatorR2Zero.toFixed(2)} of CITY-BIKE's variation; shifted by its lead, R² = ${f.indicatorR2Best.toFixed(2)}. Typical leading indicators in practice: search and web traffic before purchases, quotes and pipeline before orders, construction starts before building materials, sell-out before sell-in.</p>`)) +
    section('3 · Quantifying the effect', 'Regression turns "it matters" into "by how much".',
      table(['KIDS-BIKE @ DC-NORTH, full history', 'Coefficient', 'Reading'], [
        ['Promotion', fmt(f.promoLift, 1), `A promotion month adds about ${fmt(f.promoLift)} units (t-statistic ${fmt(f.promoT, 1)}).`],
        ['Price', fmt(f.priceCoef, 2), 'Units per unit of list price, holding promotion fixed.'],
      ]) +
      prose(`<p>In the engine's best-fit run, KIDS-BIKE @ DC-NORTH is won by the <b>${f.kidsWinner === 'causal' ? 'causal regression' : f.kidsWinner}</b> (backtest WMAPE ${pct(f.kidsCausal)} against ${pct(f.kidsSes)} for single smoothing) using ${f.kidsModelDrivers.join(', ')} as drivers. No time-series model can know a promotion is coming; the causal model reads it from the plan.</p>`))
  );
}

function pitfallsTab() {
  const f = FACTS();
  return scroll(
    section('Multicollinearity: when two drivers move together', 'KIDS-BIKE\'s list price is cut by exactly 20 in every promotion month — until a permanent price cut in Jul Y3.',
      cards([
        { color: C.red, title: 'Trained before the price cut (30 months)', body: `Price = 199 − 20 × promo exactly, so price carries no information promo doesn't. The engine drops <b>${f.preDropped.join(', ') || 'nothing'}</b> as collinear and gives the whole effect to promotion (lift ${fmt(f.prePromoLift, 1)}).` },
        { color: C.green, title: 'Trained on all 36 months', body: `After the permanent cut, price moves on its own, so both can be estimated: ${f.fullDropped.length ? `dropped ${f.fullDropped.join(', ')}` : 'nothing dropped'}, promo ${fmt(f.promoLift, 1)}, price ${fmt(f.priceCoef, 2)} per unit of price.` },
      ]) +
      prose('<p>Collinear drivers cannot be separated by any amount of arithmetic — the data never shows one without the other. Either drop one, combine them (e.g. "promotion depth"), or design history that separates them.</p>')) +
    section('Other pitfalls', '',
      table(['Pitfall', 'Example', 'Guard'], [
        ['Spurious correlation', 'Two series that both trend or share a season correlate without a link', 'Require a mechanism; correlate the changes, not the levels'],
        ['Spurious lead from a rhythm', `Promotions every ~6 months: r at L = 6 is ${f.promoR6.toFixed(2)}`, 'Ask whether the lag makes physical sense'],
        ['Unknown future driver', 'Weather next quarter, a competitor\'s price', 'Use only drivers with plans or forecasts, or a lead long enough'],
        ['Unstable relationship', 'An indicator that worked before a channel shift', 'Backtest out of sample; re-estimate regularly'],
        ['Reverse causality', 'Ad spend raised because demand was already rising', 'Check timing — the cause must come first'],
      ])) +
    section('Common misconceptions', '',
      table(['Belief', 'Reality'], [
        ['A high correlation proves the driver causes demand.', 'It shows they move together. Causation needs a mechanism and the right timing.'],
        ['More drivers make a better model.', 'Every driver needs future values and adds estimation noise; collinear drivers make coefficients meaningless.'],
        ['A coincident driver is useless for forecasting.', 'Not if its future is planned — the promotion calendar is the classic case.'],
        ['Causal models replace time-series models.', 'They usually sit alongside: trend and season terms plus drivers, or a time-series baseline with event uplifts.'],
      ])) +
    section('In o9', '',
      prose('<p>Drivers such as promotions, price, holidays and external signals are fed to o9\'s machine-learning forecasting, which learns their effects across many series; the Product Guide covers driver and feature engineering in depth. Here the idea is shown with a single regression. See <a href="#dp-cml-drivers">Drivers & Feature Engineering</a> and <a href="#dp-npi-promo">NPI, Promotions & Events</a>.</p>'))
  );
}
