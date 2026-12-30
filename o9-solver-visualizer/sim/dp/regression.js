// regression.js — correlation, least-squares regression, causal forecasting
// and a teaching ARIMA (step 1.6).
import { mean, sum } from './util.js';
import { acf } from './segmentation.js';

/** Pearson correlation coefficient. */
export function pearson(x, y) {
  const mx = mean(x), my = mean(y);
  let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < x.length; i++) {
    sxy += (x[i] - mx) * (y[i] - my); sxx += (x[i] - mx) ** 2; syy += (y[i] - my) ** 2;
  }
  return sxx && syy ? sxy / Math.sqrt(sxx * syy) : 0;
}

/**
 * Correlation of y_t with x_{t−lag} for lag = 0 … maxLag. A positive best lag
 * means x LEADS y by that many periods — a leading indicator.
 */
export function crossCorrelation(x, y, maxLag = 6) {
  const out = [];
  for (let lag = 0; lag <= maxLag; lag++) {
    const xs = x.slice(0, x.length - lag), ys = y.slice(lag);
    out.push({ lag, r: pearson(xs, ys) });
  }
  const best = out.reduce((a, b) => (Math.abs(b.r) > Math.abs(a.r) ? b : a));
  return { byLag: out, bestLag: best.lag, bestR: best.r };
}

/** Solve A·x = b by Gaussian elimination with partial pivoting. */
export function solve(A, b) {
  const n = A.length, M = A.map((row, i) => [...row, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    if (Math.abs(M[p][c]) < 1e-12) throw new Error('singular system — a feature is constant or duplicated');
    [M[c], M[p]] = [M[p], M[c]];
    for (let r = c + 1; r < n; r++) {
      const f = M[r][c] / M[c][c];
      for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k];
    }
  }
  const x = Array(n).fill(0);
  for (let r = n - 1; r >= 0; r--) x[r] = (M[r][n] - sum(M[r].slice(r + 1, n).map((v, k) => v * x[r + 1 + k]))) / M[r][r];
  return x;
}

/** Invert a small symmetric matrix (for coefficient standard errors). */
function invert(A) {
  const n = A.length;
  return A.map((_, j) => solve(A, A.map((__, i) => (i === j ? 1 : 0)))).map((col, j, cols) => cols.map(c => c[j])).map((row, i) => row);
}

/**
 * Ordinary least squares with an intercept. X is rows of feature values,
 * names labels the columns. Returns coefficients (intercept first), fitted
 * values, R², adjusted R², standard errors and t-statistics — the numbers a
 * regression output table shows.
 */
export function ols(X, y, names = X[0].map((_, j) => `x${j + 1}`)) {
  const Z = X.map(r => [1, ...r]), n = Z.length, k = Z[0].length;
  const ZtZ = Array.from({ length: k }, (_, i) => Array.from({ length: k }, (_, j) => sum(Z.map(r => r[i] * r[j]))));
  const Zty = Array.from({ length: k }, (_, i) => sum(Z.map((r, t) => r[i] * y[t])));
  const beta = solve(ZtZ, Zty);
  const fitted = Z.map(r => sum(r.map((v, i) => v * beta[i])));
  const resid = y.map((v, t) => v - fitted[t]);
  const sse = sum(resid.map(e => e * e)), my = mean(y), sst = sum(y.map(v => (v - my) ** 2));
  const r2 = sst ? 1 - sse / sst : 1;
  const dof = n - k;
  const s2 = dof > 0 ? sse / dof : 0;
  let se = beta.map(() => 0);
  if (dof > 0 && s2 > 0) { const inv = invert(ZtZ); se = beta.map((_, i) => Math.sqrt(s2 * inv[i][i])); }
  const coef = ['intercept', ...names].map((name, i) => ({ name, value: beta[i], se: se[i], t: se[i] ? beta[i] / se[i] : (beta[i] === 0 ? 0 : Infinity) }));
  return { coef, beta, fitted, resid, r2, adjR2: dof > 0 ? 1 - (1 - r2) * (n - 1) / dof : r2, sse, n, k };
}

/**
 * Causal model: y_t = b0 + b_trend·t + Σ b_j·driver_j(t) [+ month dummies].
 * `drivers` maps name → array covering history AND horizon (future values are
 * plans: the promo calendar, list price). Fitted values here are in-sample
 * regression fits, not one-step-ahead — the one documented exception.
 */
export function causalModel(y, { drivers = {}, trend = true, seasonDummies = false, m = 12 }, h) {
  const n = y.length;
  for (const d of Object.values(drivers)) if (d.length < n + h) throw new Error('driver values must cover the forecast horizon');
  let cols = [
    ...(trend ? [{ name: 'trend', at: t => t }] : []),
    ...Object.entries(drivers).map(([name, d]) => ({ name, at: t => d[t], driver: true })),
    ...(seasonDummies ? Array.from({ length: m - 1 }, (_, i) => ({ name: `month_${i + 2}`, at: t => (t % m === i + 1 ? 1 : 0) })) : []),
  ];
  // A driver that never varies in the training window carries no information,
  // and one that is an exact function of the others (price = 199 − 20·promo)
  // makes the system singular — multicollinearity. Drop them and say so.
  const dropped = [];
  cols = cols.filter(c => {
    const v = y.map((_, t) => c.at(t));
    if (v.every(x => x === v[0])) { dropped.push({ name: c.name, reason: 'constant in the training window' }); return false; }
    return true;
  });
  let fit = null;
  while (!fit) {
    try { fit = ols(y.map((_, t) => cols.map(c => c.at(t))), y, cols.map(c => c.name)); }
    catch (e) {
      const i = cols.map(c => !!c.driver).lastIndexOf(true);
      if (i < 0) throw e;
      dropped.push({ name: cols[i].name, reason: 'collinear with other drivers in the training window' });
      cols = cols.filter((_, j) => j !== i);
    }
  }
  const forecast = Array.from({ length: h }, (_, i) => fit.beta[0] + sum(cols.map((c, j) => c.at(n + i) * fit.beta[j + 1])));
  return { fitted: fit.fitted, forecast, state: { regression: fit, dropped } };
}

// ── ARIMA(p, d, 0) — differencing + autoregression ─────────────────────────

/** Difference d times. */
export function difference(y, d = 1) {
  let w = [...y];
  for (let i = 0; i < d; i++) w = w.slice(1).map((v, t) => v - w[t]);
  return w;
}

/**
 * Stationarity hints: lag-1 autocorrelation and the shift in mean between
 * halves. Strong POSITIVE persistence (acf1 ≥ 0.5) or a mean shift of a
 * standard deviation or more says "not stationary". Negative acf1 is fine —
 * differencing plain noise always gives about −0.5.
 */
export function stationarity(y) {
  const half = Math.floor(y.length / 2);
  const m1 = mean(y.slice(0, half)), m2 = mean(y.slice(half)), sdAll = Math.sqrt(sum(y.map(v => (v - mean(y)) ** 2)) / y.length) || 1;
  const acf1 = acf(y, 1), shift = (m2 - m1) / sdAll;
  return { acf1, meanShift: shift, likelyStationary: acf1 < 0.5 && Math.abs(shift) < 1 };
}

/** AR(p) with intercept fitted by least squares on the series' own lags. */
export function arFit(w, p) {
  const X = [], y = [];
  for (let t = p; t < w.length; t++) { X.push(Array.from({ length: p }, (_, i) => w[t - 1 - i])); y.push(w[t]); }
  const fit = ols(X, y, Array.from({ length: p }, (_, i) => `ar${i + 1}`));
  return { c: fit.beta[0], phi: fit.beta.slice(1), fit };
}

const arPredict = (hist, c, phi) => c + sum(phi.map((f, i) => f * hist[hist.length - 1 - i]));

/**
 * ARIMA(p, d, 0): difference d times (d ≤ 2), fit AR(p), forecast the
 * differences recursively and integrate back. Fitted values are one-step-ahead.
 */
export function arima(y, { p = 1, d = 1 }, h) {
  if (d > 2) throw new Error('d must be 0, 1 or 2');
  const w = difference(y, d);
  const { c, phi, fit } = arFit(w, p);
  // Undo the differencing for a single predicted difference given the levels before it.
  const integrate = (prev, wHat) => (d === 0 ? wHat : d === 1 ? prev[prev.length - 1] + wHat : 2 * prev[prev.length - 1] - prev[prev.length - 2] + wHat);
  const fitted = y.map(() => null);
  for (let t = d + p; t < y.length; t++) fitted[t] = integrate(y.slice(0, t), arPredict(w.slice(0, t - d), c, phi));
  const levels = [...y], diffs = [...w], forecast = [];
  for (let i = 0; i < h; i++) {
    const wHat = arPredict(diffs, c, phi);
    const yHat = integrate(levels, wHat);
    diffs.push(wHat); levels.push(yHat); forecast.push(yHat);
  }
  return { fitted, forecast, state: { p, d, c, phi, differenced: w, regression: fit } };
}
