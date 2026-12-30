// accuracy.js — forecast error metrics (step 1.7).
//
// Sign convention: error e_t = F_t − A_t, so POSITIVE error = over-forecast
// and positive bias = the forecast runs high. Pairs where either value is
// null are skipped, so in-sample fitted arrays can be scored directly.
//
//   MAD   mean |e|                    — units; easy to explain, not comparable across items
//   MAPE  mean |e| / A   (A > 0 only) — % per period; explodes on small actuals, undefined at 0
//   WMAPE Σ|e| / ΣA                   — volume-weighted %; the usual planning KPI
//   Bias  Σe / ΣA                     — direction of error; ≠ 0 means systematic
//   Tracking signal  Σe / MAD         — bias measured in MADs; |TS| > 4 is a common alarm
//   Accuracy = max(0, 1 − WMAPE)
import { sum } from './util.js';

/** Aligned (actual, forecast) pairs with both present. */
export function pairs(actual, forecast) {
  const out = [];
  for (let t = 0; t < Math.min(actual.length, forecast.length); t++) {
    if (actual[t] != null && forecast[t] != null) out.push({ t, a: actual[t], f: forecast[t], e: forecast[t] - actual[t] });
  }
  return out;
}

export function mad(actual, forecast) {
  const p = pairs(actual, forecast);
  return p.length ? sum(p.map(x => Math.abs(x.e))) / p.length : NaN;
}

/** MAPE over periods with A > 0; reports how many periods were skipped. */
export function mape(actual, forecast) {
  const p = pairs(actual, forecast), used = p.filter(x => x.a > 0);
  return { value: used.length ? sum(used.map(x => Math.abs(x.e) / x.a)) / used.length : NaN, skipped: p.length - used.length };
}

export function wmape(actual, forecast) {
  const p = pairs(actual, forecast), A = sum(p.map(x => x.a));
  return A ? sum(p.map(x => Math.abs(x.e))) / A : NaN;
}

export function bias(actual, forecast) {
  const p = pairs(actual, forecast), A = sum(p.map(x => x.a));
  return A ? sum(p.map(x => x.e)) / A : NaN;
}

export function rmse(actual, forecast) {
  const p = pairs(actual, forecast);
  return p.length ? Math.sqrt(sum(p.map(x => x.e * x.e)) / p.length) : NaN;
}

export function trackingSignal(actual, forecast) {
  const m = mad(actual, forecast);
  return m ? sum(pairs(actual, forecast).map(x => x.e)) / m : 0;
}

/** Every metric at once — what the Accuracy module's table shows. */
export function scorecard(actual, forecast) {
  const w = wmape(actual, forecast), mp = mape(actual, forecast);
  return {
    n: pairs(actual, forecast).length,
    mad: mad(actual, forecast),
    mape: mp.value, mapeSkipped: mp.skipped,
    wmape: w,
    bias: bias(actual, forecast),
    rmse: rmse(actual, forecast),
    trackingSignal: trackingSignal(actual, forecast),
    accuracy: Number.isFinite(w) ? Math.max(0, 1 - w) : NaN,
  };
}

export const METRICS = {
  mad:   { label: 'MAD',   lowerIsBetter: true,  unit: 'units' },
  mape:  { label: 'MAPE',  lowerIsBetter: true,  unit: '%' },
  wmape: { label: 'WMAPE', lowerIsBetter: true,  unit: '%' },
  bias:  { label: 'Bias',  lowerIsBetter: null,  unit: '%' },
  rmse:  { label: 'RMSE',  lowerIsBetter: true,  unit: 'units' },
};
