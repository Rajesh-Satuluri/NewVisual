// drivers.js — ML driver control tables (step 2.8).
//
// The Guide's example: two markets know different drivers for different
// distances ahead (holidays for 24 months in both; promotions 6 months ahead
// in one, 3 in the other; marketing spend in one only). Its answer is one
// forecast iteration per market, each with its own driver set, configured in
// "ML Driver Control Tables".
//
// Here the panel's regions play the two markets:
//   available: false        the driver is left out of that market's model
//   monthsAhead: m          beyond m months the plan is unknown, so the driver
//                           is set to its neutral value (no promo, regular price)
import { prepare, runStrategy } from './strategy.js';
import { DEFAULT_SPEC } from './features.js';

export const DRIVER_CONTROL = {
  NORTH: { holiday: { available: true, monthsAhead: 24 }, promo: { available: true, monthsAhead: 6 }, price: { available: true, monthsAhead: 12 } },
  SOUTH: { holiday: { available: true, monthsAhead: 24 }, promo: { available: true, monthsAhead: 3 }, price: { available: false } },
};

const NEUTRAL = { promo: () => 0, holiday: () => 0, price: d => Math.max(...d) };

/**
 * Apply a market's control rows to its series (history cut at `cut`). Returns
 * the adjusted series, the drivers its model may use, and a log of what was
 * excluded or neutralised.
 */
export function applyDriverControl(series, control, cut, labels = []) {
  const log = [];
  const usable = DEFAULT_SPEC.drivers.filter(d => control[d] && control[d].available);
  for (const d of DEFAULT_SPEC.drivers) if (!usable.includes(d)) log.push({ driver: d, action: 'excluded', reason: 'not available in this market' });
  const adjusted = series.map(s => {
    const drivers = { ...s.drivers };
    for (const d of DEFAULT_SPEC.drivers) {
      if (!usable.includes(d)) { delete drivers[d]; continue; }
      const m = control[d].monthsAhead, end = cut + m;
      if (drivers[d] && end < drivers[d].length) {
        const neutral = NEUTRAL[d](s.drivers[d].slice(0, cut));
        drivers[d] = drivers[d].map((v, t) => (t >= end ? neutral : v));
      }
    }
    if (!usable.includes('holiday')) delete drivers.holidayType;
    return { ...s, drivers };
  });
  for (const d of usable) {
    const end = cut + control[d].monthsAhead;
    if (end < (series[0]?.drivers[d]?.length ?? 0)) log.push({ driver: d, action: 'neutral-beyond', from: labels[end] ?? end, months: control[d].monthsAhead });
  }
  return { series: adjusted, drivers: usable, log };
}

/**
 * One iteration per market: each market's series get their own driver set and
 * horizon limits, and their own model. Returns forecasts per series and, per
 * market, the drivers used, the log and the model's feature names.
 */
export function runByMarket(series, { control = DRIVER_CONTROL, attr = 'region', cut, H = 12, strategy = 'direct', labels = [], gbm = {} }) {
  const markets = [...new Set(series.map(s => s.attrs[attr]))].sort();
  const forecasts = {}, perMarket = {};
  for (const mk of markets) {
    const ctl = control[mk];
    if (!ctl) throw new Error(`no driver control row for ${mk}`);
    const own = series.filter(s => s.attrs[attr] === mk);
    const adj = applyDriverControl(own, ctl, cut, labels);
    const spec = { ...DEFAULT_SPEC, drivers: adj.drivers, categorical: adj.drivers.includes('holiday') ? DEFAULT_SPEC.categorical : null };
    const run = runStrategy(prepare(adj.series, cut), strategy, H, { spec, gbm });
    Object.assign(forecasts, run.forecasts);
    perMarket[mk] = { drivers: adj.drivers, log: adj.log, features: run.bundle.models[1]?.names || [], series: own.length };
  }
  return { forecasts, markets: perMarket };
}
