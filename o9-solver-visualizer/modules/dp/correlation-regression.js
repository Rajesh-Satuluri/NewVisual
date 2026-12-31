// dp/correlation-regression.js — Correlation & Regression (Framing the Forecast).
// Canvas: a scatter of two real engine variables (or your own points) with a
// live least-squares line and Pearson r (sim/dp/regression.js pearson, ols).
// Click to add a point, drag to move one, shift-click to delete. The side
// panel places r on the −1 … +1 scale and shows R² as the share of variance
// explained. The theory tabs read a real multiple-regression output.
import { createModuleShell, createIQSection } from '../../components/module-shell.js';
import { clear, drawScatter, canvasPoint, niceTicks, DPV, fmt, pct } from '../../components/dp-viz.js';
import { pearson, ols } from '../../sim/dp/regression.js';
import { getRun, groupOf, C, cards, table, section, prose, scroll, canvasBlock, explainer, select, button } from './shared.js';

const SETS = [
  { value: 'kids', label: 'KIDS-BIKE demand vs its price (negative)' },
  { value: 'city', label: 'CITY-BIKE: DC-NORTH vs DC-SOUTH (positive)' },
  { value: 'helmet', label: 'HELMET vs E-BIKE demand (none)' },
  { value: 'trend', label: 'E-BIKE demand vs month number (trend)' },
  { value: 'custom', label: 'Your own points (click to add)' },
];

// ── Data (from the engine run) ──────────────────────────────────────────────
export function dataset(id, run = getRun()) {
  const g = k => run.groups.find(x => x.key === k);
  const N = run.history, L = run.labels;
  const pts = (xs, ys) => xs.map((x, t) => ({ x, y: ys[t], label: L[t] }));
  if (id === 'kids') { const k = g('KIDS-BIKE@DC-NORTH'); return { xLabel: 'list price (€)', yLabel: 'units / month', points: pts(k.drivers.price.slice(0, N), k.cleansed) }; }
  if (id === 'city') return { xLabel: 'CITY-BIKE @ DC-NORTH (units)', yLabel: 'CITY-BIKE @ DC-SOUTH', points: pts(g('CITY-BIKE@DC-NORTH').cleansed, g('CITY-BIKE@DC-SOUTH').cleansed) };
  if (id === 'helmet') return { xLabel: 'E-BIKE @ DC-NORTH (units)', yLabel: 'HELMET @ DC-NORTH', points: pts(g('E-BIKE@DC-NORTH').cleansed, g('HELMET@DC-NORTH').cleansed) };
  if (id === 'trend') return { xLabel: 'month number t', yLabel: 'E-BIKE @ DC-NORTH', points: pts(g('E-BIKE@DC-NORTH').cleansed.map((_, t) => t), g('E-BIKE@DC-NORTH').cleansed) };
  return { xLabel: 'x', yLabel: 'y', points: [{ x: 2, y: 3 }, { x: 4, y: 4 }, { x: 5, y: 6 }, { x: 7, y: 6 }, { x: 8, y: 9 }], fixed: { xMin: 0, xMax: 10, yMin: 0, yMax: 12 } };
}

/** Simple regression summary for a point set. */
export function fitPoints(points) {
  const xs = points.map(p => p.x), ys = points.map(p => p.y);
  if (points.length < 3 || new Set(xs).size < 2) return null;
  const f = ols(xs.map(x => [x]), ys, ['x']);
  return { r: pearson(xs, ys), a: f.beta[0], b: f.beta[1], r2: f.r2, adjR2: f.adjR2, se: f.coef[1].se, t: f.coef[1].t, n: points.length };
}

export const strength = r => { const a = Math.abs(r); return a >= 0.8 ? 'strong' : a >= 0.5 ? 'moderate' : a >= 0.3 ? 'weak' : 'little or no'; };

// ── Student-t distribution (for P>|t| and confidence intervals) ─────────────
function lnGamma(x) {
  const c = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5];
  let y = x, tmp = x + 5.5; tmp -= (x + 0.5) * Math.log(tmp);
  let ser = 1.000000000190015; for (const ci of c) ser += ci / ++y;
  return -tmp + Math.log(2.5066282746310005 * ser / x);
}
function betaCF(a, b, x) {
  const EPS = 3e-14, FPMIN = 1e-300; let qab = a + b, qap = a + 1, qam = a - 1, c = 1, d = 1 - qab * x / qap;
  if (Math.abs(d) < FPMIN) d = FPMIN; d = 1 / d; let h = d;
  for (let m = 1; m <= 300; m++) {
    const m2 = 2 * m; let aa = m * (b - m) * x / ((qam + m2) * (a + m2));
    d = 1 + aa * d; if (Math.abs(d) < FPMIN) d = FPMIN; c = 1 + aa / c; if (Math.abs(c) < FPMIN) c = FPMIN; d = 1 / d; h *= d * c;
    aa = -(a + m) * (qab + m) * x / ((a + m2) * (qap + m2));
    d = 1 + aa * d; if (Math.abs(d) < FPMIN) d = FPMIN; c = 1 + aa / c; if (Math.abs(c) < FPMIN) c = FPMIN; d = 1 / d;
    const del = d * c; h *= del; if (Math.abs(del - 1) < EPS) break;
  }
  return h;
}
/** Regularised incomplete beta I_x(a, b). */
export function betaInc(x, a, b) {
  if (x <= 0) return 0; if (x >= 1) return 1;
  const bt = Math.exp(lnGamma(a + b) - lnGamma(a) - lnGamma(b) + a * Math.log(x) + b * Math.log(1 - x));
  return x < (a + 1) / (a + b + 2) ? bt * betaCF(a, b, x) / a : 1 - bt * betaCF(b, a, 1 - x) / b;
}
/** Student-t CDF P(T ≤ t) with df degrees of freedom. */
export function tCdf(t, df) {
  if (!isFinite(t)) return t > 0 ? 1 : 0;
  const tail = 0.5 * betaInc(df / (df + t * t), df / 2, 0.5);
  return t >= 0 ? 1 - tail : tail;
}
/** Two-sided p-value for a t statistic: P(|T| ≥ |t|). */
export const pTwoSided = (t, df) => (isFinite(t) ? betaInc(df / (df + t * t), df / 2, 0.5) : 0);
/** Student-t quantile: the t with P(T ≤ t) = p (bisection on tCdf). */
export function tQuantile(p, df) {
  if (p <= 0) return -Infinity; if (p >= 1) return Infinity; if (p === 0.5) return 0;
  if (p < 0.5) return -tQuantile(1 - p, df);
  let lo = 0, hi = 1; while (tCdf(hi, df) < p) hi *= 2;
  for (let i = 0; i < 200 && hi - lo > 1e-12; i++) { const mid = (lo + hi) / 2; if (tCdf(mid, df) < p) lo = mid; else hi = mid; }
  return (lo + hi) / 2;
}
/** One coefficient row as a stats package prints it: p-value and 95 % interval from t and the residual dof. */
export function inferRow(c, dof, level = 0.95) {
  const tc = tQuantile(1 - (1 - level) / 2, dof);
  return { ...c, dof, p: pTwoSided(c.t, dof), tCrit: tc, lo: c.value - tc * c.se, hi: c.value + tc * c.se };
}

/** The multiple regression read in the theory tab: KIDS-BIKE demand ~ price + Christmas. */
export function kidsMultiple(run = getRun()) {
  const k = run.groups.find(x => x.key === 'KIDS-BIKE@DC-NORTH'), N = run.history;
  const X = k.cleansed.map((_, t) => [k.drivers.price[t], k.drivers.holiday[t]]);
  return { multi: ols(X, k.cleansed, ['price', 'christmas']), simple: ols(X.map(r => [r[0]]), k.cleansed, ['price']), n: N };
}

export function FACTS(run = getRun()) {
  const f = id => fitPoints(dataset(id, run).points);
  const m = kidsMultiple(run);
  const kidsOutlier = fitPoints([...dataset('kids', run).points, { x: 199, y: 400 }]);
  return {
    kidsR: f('kids').r, kidsSlope: f('kids').b, cityR: f('city').r, helmetR: f('helmet').r, trendR: f('trend').r, trendSlope: f('trend').b,
    multiPrice: m.multi.coef[1], multiXmas: m.multi.coef[2], multiR2: m.multi.r2, multiAdj: m.multi.adjR2, simpleR2: m.simple.r2, n: m.n,
    multiIntercept: m.multi.coef[0].value,
    kidsOutlierR: kidsOutlier.r,
    dof: m.multi.n - m.multi.k,
    rows: m.multi.coef.map(c => inferRow(c, m.multi.n - m.multi.k)),
    tCrit10: tQuantile(0.975, 10),
    helmetRow: (h => inferRow({ name: 'E-BIKE units', value: h.b, se: h.se, t: h.t }, h.n - 2))(f('helmet')),
  };
}

export const IQ = [
  { q: 'What does a correlation coefficient tell you — and what does it not?',
    a: 'Pearson\'s <strong>r</strong> measures the strength and direction of a <em>linear</em> relationship between two variables, from −1 (perfect negative) through 0 (no linear relationship) to +1 (perfect positive). It does not tell you causation, the size of the effect in units (that is the regression slope), or anything about non-linear patterns; it is also sensitive to outliers and to shared trends — two series that both grow over time correlate strongly even if unrelated.',
    tip: 'Mention three traps: causation, non-linearity, and spurious correlation from a common trend.' },
  { q: 'Read me a regression output: what do coef, std err, t and R² mean?',
    a: 'Each <strong>coefficient</strong> is the expected change in the dependent variable for a one-unit change in that independent variable, holding the others constant; the intercept is the prediction when all are zero. The <strong>standard error</strong> is the uncertainty of that estimate; <strong>t = coef ÷ std err</strong>, and |t| above about 2 (p &lt; 0.05) means the effect is distinguishable from zero. <strong>R²</strong> is the share of variance in the dependent variable the model explains; <strong>adjusted R²</strong> penalises extra variables, so it is the one to compare across models. In the tool, KIDS-BIKE demand falls about 2.5 units for every euro of price, with |t| around 11.',
    tip: 'Always interpret a coefficient "holding the others constant" and give its units.' },
  { q: 'Walk me through this regression table.',
    a: 'I read it top to bottom. First the model: what is the dependent variable, how many observations, and the residual <strong>degrees of freedom</strong> (n minus the number of estimated coefficients) — in the tool, 36 months of KIDS-BIKE demand on price and a Christmas flag leaves 33. Then fit: <strong>R²</strong> and, to compare models, <strong>adjusted R²</strong>. Then each row: the <strong>coef</strong> with its units and "holding the others constant" (about −2.6 bikes per euro; roughly +22 in December), the <strong>std err</strong> as its uncertainty, <strong>t = coef ÷ std err</strong>, <strong>P&gt;|t|</strong> as the probability of a t that extreme if the true effect were zero, and the <strong>95 % interval</strong> as coef ± t<sub>crit</sub>·se. An interval that excludes zero is the same statement as p &lt; 0.05. Finally the caveats: significance is not size or causation, the intercept is often an extrapolation, and in-sample fit is not forecast accuracy — check residuals and a holdout.',
    tip: 'Say out loud that "CI crosses zero" and "p > 0.05" are the same test, and always quote a coefficient with its units.' },
  { q: 'Why use multiple regression rather than several simple ones?',
    a: 'Demand responds to several determinants at once, and they are often correlated with each other. A simple regression on price alone attributes to price everything that moves with price; multiple regression separates the effects, so each coefficient is the effect of that variable with the others held fixed. The cost is multicollinearity: if two predictors move together (promo flag and promo price), their separate coefficients become unstable or impossible to estimate.',
    tip: 'Name multicollinearity and give the promo-flag vs promo-price example.' },
  { q: 'Positive vs negative correlation — give demand-planning examples.',
    a: 'Positive: the same item\'s demand in two regions (shared season), a product and its complement (bikes and helmets in a launch), demand and advertising spend. Negative: demand and own price, demand and a competitor\'s promotion intensity, demand for a product and its replacement after launch. Near zero: two unrelated items — no linear relationship, which says nothing about a possible non-linear one.',
    tip: 'Give one of each and add the caveat about non-linear relationships.' },
];

export function mount(container) {
  container.innerHTML = createModuleShell({
    tag: 'Demand Planning · Framing the Forecast',
    title: 'Correlation & Regression',
    subtitle: 'Correlation measures how two variables move together; regression turns that into an equation with units — how many bikes a euro of price is worth. Both are the measuring tools behind the demand function and every causal model.',
    tabs: [
      { id: 'live', label: '📈 Live scatter & fit' },
      { id: 'corr', label: '🔗 Correlation', content: corrTab() },
      { id: 'reg', label: '📋 Regression output', content: regTab() },
      { id: 'iq', label: '🎯 Interview Q&A' },
    ],
  });
  container.querySelector('#tab-iq').innerHTML = createIQSection(IQ);
  return buildCanvas(container);
}

function buildCanvas(container) {
  const tab = container.querySelector('#tab-live');
  tab.innerHTML = canvasBlock({
    id: 'cr',
    height: 440,
    caption: 'Left: one dot per month (or per point you add) — the horizontal axis is the independent variable, the vertical axis the dependent one. The teal line is the <b>least-squares regression line</b>, refit every time a point changes; thin amber lines are the residuals when shown. <b>Click</b> empty space to add a point, <b>drag</b> a point to move it, <b>shift-click</b> a point to delete it. Right: where r sits between −1 and +1, and R² — the share of the variation in y the line explains.',
    controls: select('cr-set', 'Data', SETS, 'kids') + button('cr-resid', 'Show residuals') + button('cr-outlier', '➕ Add an extreme point'),
    controls2: button('cr-undo', '↶ Remove last point') + button('cr-reset', '↺ Reset points'),
  }) + explainer(`
    <h3>What you're watching</h3>
    <p><strong>KIDS-BIKE vs price</strong>: four price points (list price, promo price, before and after a list-price change) and a steep negative slope — every euro off the price sells about two and a half more bikes a month at this DC. <strong>CITY-BIKE NORTH vs SOUTH</strong> is close to +1: both follow the same season. <strong>HELMET vs E-BIKE</strong> is a cloud: r near 0, a flat line, R² near zero.</p>
    <p>Now break things. Add one extreme point to the KIDS-BIKE set and watch r and the slope jump — correlation is not robust. On <strong>E-BIKE vs month</strong>, r is high only because demand trends; any other trending series would correlate with it too.</p>
    <p><b>Interview angle:</b> r says how tightly; the slope says how much, in units; R² says how much of the variation is explained — and none of them says why.</p>`);

  const canvas = tab.querySelector('#cr-canvas');
  const ctx = canvas.getContext('2d');
  const $ = s => tab.querySelector(s);
  let set = 'kids', D = dataset(set), pts = D.points.map(p => ({ ...p })), axes = null, resid = false, drag = -1, hover = -1, geo = null;

  const axesFor = (points, fixed) => {
    if (fixed) return fixed;
    const xs = points.map(p => p.x), ys = points.map(p => p.y);
    const px = (Math.max(...xs) - Math.min(...xs)) * 0.15 || 1, py = (Math.max(...ys) - Math.min(...ys)) * 0.25 || 1;
    const X = niceTicks(Math.min(...xs) - px, Math.max(...xs) + px), Y = niceTicks(Math.max(0, Math.min(...ys) - py), Math.max(...ys) + py);
    return { xMin: X.lo, xMax: X.hi, yMin: Y.lo, yMax: Y.hi };
  };
  const load = id => { set = id; D = dataset(id); pts = D.points.map(p => ({ ...p })); axes = axesFor(pts, D.fixed); };
  load('kids');

  function draw() {
    const f = fitPoints(pts);
    clear(ctx);
    const box = { x: 70, y: 24, w: 480, h: 360 };
    geo = drawScatter(ctx, box, {
      points: pts.map((p, i) => ({ x: p.x, y: p.y, color: i === hover || i === drag ? DPV.warn : DPV.cleansed, r: i === hover ? 6 : 4.5, alpha: 0.8 })),
      ...axes, xLabel: D.xLabel, yLabel: D.yLabel,
      line: f ? { a: f.a, b: f.b, color: DPV.forecast } : null,
    });
    if (resid && f) {
      ctx.strokeStyle = 'rgba(251,191,36,0.6)'; ctx.lineWidth = 1;
      for (const p of pts) { ctx.beginPath(); ctx.moveTo(geo.xOf(p.x), geo.yOf(p.y)); ctx.lineTo(geo.xOf(p.x), geo.yOf(f.a + f.b * p.x)); ctx.stroke(); }
    }
    // side panel: r gauge and R²
    const gx = 600, gw = 190;
    ctx.fillStyle = DPV.text; ctx.font = 'bold 10px system-ui'; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.fillText('Correlation coefficient r', gx, 40);
    const grad = ctx.createLinearGradient(gx, 0, gx + gw, 0);
    grad.addColorStop(0, DPV.bad); grad.addColorStop(0.5, '#334155'); grad.addColorStop(1, DPV.good);
    ctx.fillStyle = grad; ctx.fillRect(gx, 52, gw, 14);
    ctx.fillStyle = DPV.muted; ctx.font = '9px system-ui'; ctx.textAlign = 'center';
    [-1, -0.5, 0, 0.5, 1].forEach(v => ctx.fillText(String(v), gx + ((v + 1) / 2) * gw, 80));
    if (f) {
      const rx = gx + ((f.r + 1) / 2) * gw;
      ctx.fillStyle = DPV.text; ctx.beginPath(); ctx.moveTo(rx, 50); ctx.lineTo(rx - 6, 42); ctx.lineTo(rx + 6, 42); ctx.closePath(); ctx.fill();
      ctx.font = 'bold 22px system-ui'; ctx.fillText(`r = ${f.r.toFixed(2)}`, gx + gw / 2, 116);
      ctx.font = '10px system-ui'; ctx.fillStyle = DPV.muted;
      ctx.fillText(`${strength(f.r)} ${f.r >= 0 ? 'positive' : 'negative'} linear relationship`, gx + gw / 2, 134);
    }
    ctx.fillStyle = DPV.text; ctx.font = 'bold 10px system-ui'; ctx.textAlign = 'left';
    ctx.fillText('R² — variance explained by the line', gx, 176);
    ctx.fillStyle = '#1F2937'; ctx.fillRect(gx, 186, gw, 18);
    if (f) {
      ctx.fillStyle = DPV.forecast; ctx.fillRect(gx, 186, gw * Math.max(0, f.r2), 18);
      ctx.fillStyle = DPV.text; ctx.font = 'bold 11px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(pct(f.r2, 0), gx + gw / 2, 195);
      ctx.textBaseline = 'alphabetic';
    }
    ctx.fillStyle = DPV.text; ctx.font = 'bold 10px system-ui'; ctx.textAlign = 'left';
    ctx.fillText('The fitted line', gx, 238);
    ctx.font = '10px system-ui'; ctx.fillStyle = DPV.muted;
    const lines = f ? [`ŷ = ${fmt(f.a, 2)} ${f.b >= 0 ? '+' : '−'} ${fmt(Math.abs(f.b), 3)} · x`, `slope t = ${fmt(f.t, 1)} (n = ${f.n})`, Math.abs(f.t) > 2 ? 'slope significant (|t| > 2)' : 'slope not significant (|t| ≤ 2)'] : ['Need at least 3 points', 'with different x values'];
    lines.forEach((l, i) => ctx.fillText(l, gx, 256 + i * 16));

    $('#cr-resid').textContent = resid ? 'Hide residuals' : 'Show residuals';
    const hp = hover >= 0 ? pts[hover] : null;
    $('#cr-status').textContent = hp ? `${hp.label ? hp.label + ' · ' : ''}x = ${fmt(hp.x, 1)}, y = ${fmt(hp.y, 1)}${f ? ` · fitted ${fmt(f.a + f.b * hp.x, 1)} · residual ${fmt(hp.y - (f.a + f.b * hp.x), 1)}` : ''}` : `${pts.length} points · click to add, drag to move, shift-click to delete`;
    $('#cr-ledger').innerHTML = f ? cards([
      { color: f.r < 0 ? C.red : C.green, title: 'Correlation', body: `r = <b>${f.r.toFixed(3)}</b>: ${strength(f.r)} ${f.r >= 0 ? 'positive' : 'negative'} linear relationship. r² = ${f.r2.toFixed(3)}.` },
      { color: C.teal, title: 'Slope in units', body: `Each extra unit of <i>${D.xLabel}</i> goes with <b>${f.b >= 0 ? '+' : ''}${fmt(f.b, 3)}</b> units of <i>${D.yLabel}</i> (std err ${fmt(f.se, 3)}, t = ${fmt(f.t, 1)}).` },
      { color: C.violet, title: 'Fit quality', body: `R² <b>${f.r2.toFixed(3)}</b>, adjusted R² <b>${f.adjR2.toFixed(3)}</b> on ${f.n} points. In a simple regression R² equals r².` },
      { color: C.amber, title: 'Caution', body: set === 'trend' ? 'A trend line on time "explains" demand without saying why — any trending series would correlate with it.' : set === 'helmet' ? 'r ≈ 0 means no <i>linear</i> relationship; it does not rule out a non-linear one.' : 'Correlation is not causation, and one extreme point can swing r — try it.' },
    ]) : cards([{ color: C.slate, title: 'Not enough points', body: 'Add at least three points with different x values to fit a line.' }]);
  }

  $('#cr-set').addEventListener('change', e => { load(e.target.value); hover = -1; draw(); });
  $('#cr-resid').addEventListener('click', () => { resid = !resid; draw(); });
  $('#cr-outlier').addEventListener('click', () => {
    const x = axes.xMin + 0.9 * (axes.xMax - axes.xMin), y = axes.yMin + 0.95 * (axes.yMax - axes.yMin);
    pts.push({ x, y, label: 'extreme point' }); draw();
  });
  $('#cr-undo').addEventListener('click', () => { if (pts.length) pts.pop(); draw(); });
  $('#cr-reset').addEventListener('click', () => { load(set); draw(); });
  const toData = p => ({ x: geo.xOf.invert(p.x), y: geo.yOf.invert(p.y) });
  const inBox = p => p.x >= 70 && p.x <= 550 && p.y >= 24 && p.y <= 384;
  canvas.addEventListener('mousedown', e => {
    if (!geo) return; const p = canvasPoint(canvas, e);
    const i = geo.nearest(p.x, p.y, 10);
    if (i >= 0 && e.shiftKey) { pts.splice(i, 1); hover = -1; draw(); return; }
    if (i >= 0) { drag = i; return; }
    if (inBox(p)) { const d = toData(p); pts.push({ x: d.x, y: Math.max(0, d.y), label: 'your point' }); draw(); }
  });
  canvas.addEventListener('mousemove', e => {
    if (!geo) return; const p = canvasPoint(canvas, e);
    if (drag >= 0) { if (inBox(p)) { const d = toData(p); pts[drag] = { ...pts[drag], x: d.x, y: Math.max(0, d.y) }; draw(); } return; }
    const i = geo.nearest(p.x, p.y, 10);
    canvas.style.cursor = i >= 0 ? 'grab' : inBox(p) ? 'crosshair' : 'default';
    if (i !== hover) { hover = i; draw(); }
  });
  const end = () => { if (drag >= 0) { drag = -1; draw(); } };
  canvas.addEventListener('mouseup', end);
  canvas.addEventListener('mouseleave', () => { end(); hover = -1; draw(); });
  draw();
  return null;
}

function corrTab() {
  const f = FACTS();
  return scroll(
    section('Relationships between variables', 'Before measuring, decide which variable depends on which.',
      table(['Term', 'Meaning', 'Example'], [
        ['Dependent variable (y)', 'What you want to explain or forecast', 'KIDS-BIKE units per month'],
        ['Independent variable (x)', 'What you think drives it', 'List price, promotion, Christmas'],
        ['Correlation', 'How tightly two variables move together, linearly', 'Demand and price move in opposite directions'],
        ['Regression', 'An equation giving y from x, with units', 'Units = a + b × price'],
      ])) +
    section('The correlation coefficient', 'r = Σ(x − x̄)(y − ȳ) ÷ √[Σ(x − x̄)² · Σ(y − ȳ)²], always between −1 and +1.',
      table(['Pair (engine data, 36 months)', 'r', 'Reading'], [
        ['KIDS-BIKE demand vs its list price', f.kidsR.toFixed(2), 'Strong negative: lower price, more bikes'],
        ['CITY-BIKE @ DC-NORTH vs @ DC-SOUTH', f.cityR.toFixed(2), 'Strong positive: the same season in both regions'],
        ['HELMET vs E-BIKE demand', f.helmetR.toFixed(2), 'Little or none: unrelated series'],
        ['E-BIKE demand vs month number', f.trendR.toFixed(2), 'Strong positive — but it is only the trend'],
      ])) +
    section('Positive vs negative', '',
      cards([
        { color: C.green, title: 'Positive (r > 0)', body: 'Both rise together. A higher value of the independent variable goes with a higher value of the dependent one: regional demand pairs, advertising and sales, a product and its complement.' },
        { color: C.red, title: 'Negative (r < 0)', body: `One rises as the other falls: own price and demand. On KIDS-BIKE the slope is <b>${fmt(f.kidsSlope, 2)}</b> units per euro.` },
        { color: C.slate, title: 'Near zero', body: 'No linear relationship. A U-shape or a threshold effect can still hide behind r ≈ 0 — always plot the scatter.' },
      ])) +
    section('Common misconceptions', '',
      table(['Belief', 'Reality'], [
        ['High r means x causes y.', 'Both may follow a third factor (season, trend). E-BIKE correlates with the calendar, not because time sells bikes.'],
        ['r measures the size of the effect.', 'r is unit-free tightness. The slope gives the size, in units of y per unit of x.'],
        ['r is robust.', `One extreme point added to the KIDS-BIKE set moves r from ${f.kidsR.toFixed(2)} to ${f.kidsOutlierR.toFixed(2)}.`],
        ['r = 0 means the variables are unrelated.', 'Only that they are not <em>linearly</em> related.'],
      ]))
  );
}

function regTab() {
  const f = FACTS();
  const fp = p => (p < 0.001 ? '&lt; 0.001' : p.toFixed(3));
  const row = c => [c.name, fmt(c.value, 3), fmt(c.se, 3), fmt(c.t, 2), fp(c.p), `[${fmt(c.lo, 2)}, ${fmt(c.hi, 2)}]`];
  const [rInt, rPrice, rXmas] = f.rows, h = f.helmetRow;
  return scroll(
    section('Simple and multiple linear regression', '',
      table(['Model', 'Equation', 'Use'], [
        ['Simple', 'y = β₀ + β₁x + ε', 'One driver; β₁ is the slope, ε the error term'],
        ['Multiple', 'y = β₀ + β₁x₁ + β₂x₂ + … + ε', 'Several drivers at once; each β is the effect holding the others constant'],
      ])) +
    section('Reading a regression output', `KIDS-BIKE @ DC-NORTH, cleansed demand on list price and a Christmas flag, ${f.n} months.`,
      table(['Term', 'coef', 'std err', 't', 'P>|t|', '[0.025, 0.975]'], [row({ ...rInt, name: 'intercept' }), row({ ...rPrice, name: 'price (€)' }), row({ ...rXmas, name: 'christmas (0/1)' })]) +
      prose(`<p>R² = <b>${f.multiR2.toFixed(3)}</b>, adjusted R² = <b>${f.multiAdj.toFixed(3)}</b>. Price alone gives R² = ${f.simpleR2.toFixed(3)}; adding Christmas explains more of the variance and survives the adjustment. Residual degrees of freedom = n − k = ${f.n} − 3 = <b>${f.dof}</b>; the p-values and intervals are computed here from each t and that dof with a Student-t distribution (critical value t<sub>0.975, ${f.dof}</sub> = ${rPrice.tCrit.toFixed(3)}).</p>`)) +
    section('How to read each column', '',
      cards([
        { color: C.teal, title: 'coef', body: `Price: <b>${fmt(f.multiPrice.value, 2)}</b> units per euro — a €20 promotional cut adds about ${fmt(-20 * f.multiPrice.value, 0)} bikes a month here, Christmas held fixed. Christmas: <b>+${fmt(f.multiXmas.value, 1)}</b> units in December, price held fixed.` },
        { color: C.violet, title: 'std err and t', body: `t = coef ÷ std err. Price t = <b>${fmt(f.multiPrice.t, 1)}</b>: far from zero. Christmas t = <b>${fmt(f.multiXmas.t, 1)}</b>: significant, but with only three Decembers the estimate is wide.` },
        { color: C.amber, title: 'Intercept', body: `${fmt(f.multiIntercept, 1)} units "at a price of €0" — an extrapolation far outside the data, meaningful only as the line's anchor.` },
        { color: C.blue, title: 'R² vs adjusted R²', body: 'R² never falls when a variable is added; adjusted R² does if the variable does not pull its weight. Compare models on adjusted R² or, better, on holdout error.' },
        { color: C.green, title: 'P>|t| — the p-value', body: `If the true effect were zero, how often would sampling noise alone produce a t at least this far from zero? Christmas: p = <b>${fp(rXmas.p)}</b> — rare enough to reject "no effect" at the usual 5 % level. It is <i>not</i> the probability that the effect is real, and it says nothing about whether the effect is large.` },
        { color: C.red, title: '[0.025, 0.975] — the 95 % interval', body: `coef ± t<sub>crit</sub> × std err: the range of coefficient values the data cannot rule out. Christmas: ${fmt(rXmas.value, 1)} ± ${rXmas.tCrit.toFixed(2)} × ${fmt(rXmas.se, 2)} = <b>[${fmt(rXmas.lo, 1)}, ${fmt(rXmas.hi, 1)}]</b> units — clearly positive, but the uplift could be anywhere in that band, which is what three Decembers buy you.` },
      ])) +
    section('An interval that crosses zero ⇔ p > 0.05', 'The two columns are the same test seen two ways.',
      cards([
        { color: C.teal, title: 'Why they always agree', body: `The 95 % interval excludes zero exactly when |coef| > t<sub>crit</sub> × std err, i.e. when |t| > t<sub>crit</sub> — which is exactly when the two-sided p-value falls below 0.05. Read either column; they cannot disagree (for the same 5 % level).` },
        { color: C.amber, title: 'A case that crosses zero', body: `Regress HELMET on E-BIKE demand (both DC-NORTH, n = ${h.dof + 2}): slope ${fmt(h.value, 3)}, t = ${fmt(h.t, 2)}, p = <b>${fp(h.p)}</b>, 95 % interval <b>[${fmt(h.lo, 3)}, ${fmt(h.hi, 3)}]</b>. Zero sits inside the interval and p is above 0.05: the data cannot tell this slope from no relationship at all.` },
        { color: C.violet, title: 'The rule of thumb behind |t| > 2', body: `With enough data t<sub>crit</sub> approaches 1.96, so "|t| above about 2" is the 5 % test in shorthand. With few observations the bar is higher (t<sub>0.975</sub> = ${f.tCrit10.toFixed(2)} at 10 dof), which is why small samples need bigger effects to count.` },
      ])) +
    section('Why not price and the promotion flag together?', '',
      prose('<p>In this data the promotional price is exactly list price minus €20 in promotion months, so price and the promo flag carry nearly the same information. Put both in and the regression cannot tell their effects apart: coefficients become unstable and their standard errors balloon — <b>multicollinearity</b>. The engine\'s causal model detects exactly collinear drivers and drops them, reporting which.</p>')) +
    section('Common misconceptions', '',
      table(['Belief', 'Reality'], [
        ['A high R² means a good forecasting model.', 'It means a good in-sample fit. Forecasting needs future driver values and out-of-sample validation.'],
        ['Insignificant coefficients should always be removed.', 'Usually — unless theory says the driver matters and the sample is just small (three Christmases).'],
        ['Coefficients from a simple regression hold in a multiple one.', 'They change when correlated drivers are added; that is the point of multiple regression.'],
      ]))
  );
}
