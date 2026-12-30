// ml-lab.js — ML Lab (Playground · Demand Planning, steps 6.6–6.7).
//
// Part 1: pick one series of the 30-series store panel (sim/dp/ml/panel.js).
// The ML engine (sim/dp/ml/strategy.js) is trained on history up to Jun Y4 and
// forecasts Jul–Dec Y4 with the direct, recursive and hybrid strategies; the
// statistical best fit (sim/dp/backtest.js bestFit, per series) is the
// baseline. One chart against the actuals, plus accuracy by forecast step.
//
// Part 2: switch drivers / feature families and the slicing, press Retrain
// (deferred with later(), cached per config) and see the WMAPE change against
// the default. Click any backtest month on the main chart (or a step bar) and
// the SHAP waterfall (sim/dp/ml/explain.js decomposeForecast) explains that
// forecast, next to the stepwise view and gain vs split importance.
//
// Nothing heavy runs during mount: placeholders are drawn first and each
// engine run is its own deferred chunk (≤ ~0.7 s on a laptop).
import { clear, drawLineChart, drawGroupedBars, drawWaterfall, drawLegend, canvasPoint, DPV, fmt, pct } from '../../components/dp-viz.js';
import { PANEL, STORES, P_ITEMS } from '../../sim/dp/ml/panel.js';
import { prepare, runStrategy, backtestStrategy } from '../../sim/dp/ml/strategy.js';
import { DEFAULT_SPEC } from '../../sim/dp/ml/features.js';
import { decomposeForecast, driverImportance, EXTERNAL_DRIVERS } from '../../sim/dp/ml/explain.js';
import { globalVsSliced } from '../../sim/dp/ml/slicing.js';
import { GBM_DEFAULTS } from '../../sim/dp/ml/gbm.js';
import { bestFit, candidatesFor } from '../../sim/dp/backtest.js';
import { profile } from '../../sim/dp/segmentation.js';
import { wmape } from '../../sim/dp/accuracy.js';
import { sum } from '../../sim/dp/util.js';
import { C, later } from './shared.js';

// ── Pure, tested helpers ────────────────────────────────────────────────────
export const CUT = 42, H = 6, CUTOFF = 3, VIEW_FROM = 24;
export const FOCUS = 'KIDS-BIKE@N1', FOCUS_STEP = 3;
export const TOGGLES = [
  { key: 'promo', label: 'Promotion', hint: 'promo flag in the target month' },
  { key: 'price', label: 'Price', hint: 'selling price in the target month' },
  { key: 'holiday', label: 'Holiday', hint: 'holiday flag + encoded holiday type' },
  { key: 'windows', label: 'Rolling means', hint: 'window_3 / window_6 means' },
  { key: 'calendar', label: 'Month of year', hint: 'month_of_year' },
  { key: 'trend', label: 'Trend index', hint: 'trend' },
];
export const SLICES = ['global', 'item', 'region', 'store'];
export const DEFAULT_CFG = { promo: true, price: true, holiday: true, windows: true, calendar: true, trend: true, encoding: 'onehot', slice: 'global' };

/** Normalise a config (encoding is irrelevant without the holiday driver). */
export const normCfg = c => ({ ...DEFAULT_CFG, ...c, encoding: (c.holiday ?? true) ? (c.encoding || 'onehot') : 'onehot' });
export const cfgKey = c => { const n = normCfg(c); return `mllab|${TOGGLES.map(t => (n[t.key] ? 1 : 0)).join('')}|${n.encoding}|${n.slice}`; };
export const isDefault = c => cfgKey(c) === cfgKey(DEFAULT_CFG);

/** Feature spec for a config. The default config gives exactly the engine's DEFAULT_SPEC. */
export function specOf(c) {
  const n = normCfg(c);
  return { ...DEFAULT_SPEC, drivers: DEFAULT_SPEC.drivers.filter(d => n[d]), categorical: n.holiday ? DEFAULT_SPEC.categorical : null, encoding: n.encoding, windows: n.windows ? DEFAULT_SPEC.windows : [], calendar: n.calendar, trend: n.trend };
}

const ids = PANEL.series.map(s => s.id);
const actualOf = id => PANEL.series.find(s => s.id === id).history.slice(CUT, CUT + H);
/** Pooled WMAPE overall and per step for a forecasts map over all 30 series. */
export function score(forecasts) {
  return {
    wmape: wmape(ids.flatMap(actualOf), ids.flatMap(id => forecasts[id])),
    byStep: Array.from({ length: H }, (_, i) => wmape(ids.map(id => actualOf(id)[i]), ids.map(id => forecasts[id][i]))),
  };
}

/**
 * Train the direct strategy with a config on history up to CUT (one model per
 * step; one set per slice when sliced) and forecast the backtest months.
 * Keeps each slice's prepared data and model bundle for SHAP and importance.
 */
export function retrain(c = DEFAULT_CFG) {
  const n = normCfg(c), spec = specOf(n);
  const groups = n.slice === 'global' ? [['ALL', PANEL.series]]
    : [...new Set(PANEL.series.map(s => s.attrs[n.slice]))].sort().map(v => [v, PANEL.series.filter(s => s.attrs[n.slice] === v)]);
  const slices = {}, forecasts = {};
  for (const [v, list] of groups) {
    const P = prepare(list, CUT);
    const run = runStrategy(P, 'direct', H, { spec });
    slices[v] = { P, bundle: run.bundle, ids: list.map(s => s.id) };
    Object.assign(forecasts, run.forecasts);
  }
  const first = Object.values(slices)[0].bundle.models[1];
  return { cfg: n, key: cfgKey(n), spec, slices, forecasts, ...score(forecasts), features: first.names, models: groups.length * H };
}
export const sliceOf = (res, id) => Object.values(res.slices).find(s => s.ids.includes(id));

/** SHAP + stepwise decomposition of one backtest forecast (series id, step 1…H). */
export function explainMonth(res, id, step) {
  const sl = sliceOf(res, id), p = sl.P.find(x => x.id === id);
  return decomposeForecast(sl.bundle, sl.P, p, [step])[0];
}
/** Gain vs split importance by bucket for the step-h model that forecast this series. */
export function importanceOf(res, id, step) {
  const m = sliceOf(res, id).bundle.models[step];
  return { gain: driverImportance(m, 'gain'), split: driverImportance(m, 'split') };
}

export const backtestOf = strategy => backtestStrategy(PANEL.series, strategy, { cut: CUT, H, cutoff: CUTOFF });

/** Statistical baseline: per-series best fit (the Phase 1 engine's candidates and backtest) on the same history. */
export function statBaseline() {
  const forecasts = {}, winners = {};
  for (const s of PANEL.series) {
    const y = s.history.slice(0, CUT), rule = candidatesFor(profile(y), { hasDrivers: s.drivers.promo.some(v => v) });
    const r = bestFit(y, rule.candidates, { metric: rule.metric, horizon: H, fixedFor: { causal: { drivers: { promo: s.drivers.promo, price: s.drivers.price, holiday: s.drivers.holiday } } } });
    forecasts[s.id] = r.forecast; winners[s.id] = r.winner?.label || r.chosen;
  }
  return { forecasts, winners, ...score(forecasts) };
}
export const sliceValidation = attr => globalVsSliced(PANEL.series, attr);

/** Per-series error at each step (|A − F| / A, i.e. the WMAPE of one point). */
export const seriesStepErr = (id, f) => actualOf(id).map((a, i) => wmape([a], [f[i]]));

// Guided experiments: each changes one thing; `claim` is what the page says (tested).
export const EXPERIMENTS = [
  { id: 'promo-off', label: 'Promotions off', cfg: { promo: false },
    why: 'The model no longer knows which months are promoted. Promo months come in under-forecast and pooled WMAPE gets worse — the largest loss of any single driver.' },
  { id: 'drivers-off', label: 'All external drivers off', cfg: { promo: false, price: false, holiday: false },
    why: 'Lags, rolling means and calendar only. The ML model loses its edge: its WMAPE lands about level with the per-series statistical best fit. On this panel the drivers are what make ML worth it.' },
  { id: 'holiday-off', label: 'Holiday off', cfg: { holiday: false },
    why: 'Barely moves (well under half a point). Christmas falls in the same month every year, so lag_12 and month_of_year already carry it — the SHAP waterfall for Dec Y4 credits the lift to Seasonality, not Holiday.' },
  { id: 'trend-off', label: 'Trend index off', cfg: { trend: false },
    why: 'Counter-intuitive: at this one origin, dropping the trend feature slightly improves WMAPE. One backtest origin is noisy; do not prune features on a single holdout.' },
  { id: 'slice-item', label: 'Slice by item', cfg: { slice: 'item' },
    why: 'Five item models instead of one. At this single origin with the direct strategy it is worse than global — yet the engine\'s multi-origin validation (table below) says item slicing helps. The verdict depends on origins and strategy; validate over several.' },
  { id: 'slice-store', label: 'Slice by store', cfg: { slice: 'store' },
    why: 'Six store models, five series each. Stores in a region behave alike, so each model just loses data: worse here and worse in the multi-origin validation.' },
];

/** Run everything the page quotes, synchronously (tests). */
export function computeAll() {
  const memo = new Map(), rt = c => { const k = cfgKey(c); if (!memo.has(k)) memo.set(k, retrain(c)); return memo.get(k); };
  const def = rt(DEFAULT_CFG);
  return {
    def, rec: backtestOf('recursive'), hyb: backtestOf('hybrid'), stat: statBaseline(),
    exp: Object.fromEntries(EXPERIMENTS.map(e => [e.id, rt({ ...DEFAULT_CFG, ...e.cfg })])),
    sliced: Object.fromEntries(['item', 'region', 'store'].map(a => [a, rt({ ...DEFAULT_CFG, slice: a })])),
    gvs: Object.fromEntries(['item', 'region', 'store'].map(a => [a, sliceValidation(a)])),
  };
}

/** The numbers and verdicts the page's text quotes, from whatever results exist (null = not yet). */
export function factsFrom(R) {
  const f = { objective: GBM_DEFAULTS.objective, cutLabel: PANEL.labels[CUT - 1], from: PANEL.labels[CUT], to: PANEL.labels[CUT + H - 1] };
  if (R.def) {
    f.direct = R.def.wmape; f.directByStep = R.def.byStep; f.modelsDirect = R.def.models;
    const s = PANEL.series.find(x => x.id === FOCUS);
    const d = explainMonth(R.def, FOCUS, FOCUS_STEP);
    const shapOf = (x, g) => x.shap.contributions.find(c => c.group === g)?.value ?? 0;
    const swOf = (x, g) => x.stepwise.steps.find(st => st.driver === g)?.delta ?? 0;
    f.focus = FOCUS; f.focusMonth = PANEL.labels[CUT + FOCUS_STEP - 1]; f.focusPromo = !!s.drivers.promo[CUT + FOCUS_STEP - 1];
    f.focusPred = d.shap.prediction; f.focusForecast = R.def.forecasts[FOCUS][FOCUS_STEP - 1]; f.focusActual = actualOf(FOCUS)[FOCUS_STEP - 1];
    f.focusBase = d.shap.base; f.focusShapSum = sum(d.shap.contributions.map(c => c.value));
    f.focusShapPromo = shapOf(d, 'Promo'); f.focusBaseline = d.stepwise.baseline; f.focusStepPromo = swOf(d, 'Promo');
    const quiet = Array.from({ length: H }, (_, i) => i + 1).filter(h => !s.drivers.promo[CUT + h - 1]).map(h => explainMonth(R.def, FOCUS, h));
    f.quietShapPromo = quiet.map(x => shapOf(x, 'Promo')); f.quietStepPromo = quiet.map(x => swOf(x, 'Promo'));
    const dec = explainMonth(R.def, FOCUS, H);
    f.decSeason = shapOf(dec, 'Seasonality'); f.decHoliday = shapOf(dec, 'Holiday'); f.decMonth = PANEL.labels[CUT + H - 1];
  }
  if (R.rec) { f.recursive = R.rec.wmape; f.recByStep = R.rec.byStep.map(b => b.wmape); f.modelsRec = R.rec.modelsTrained; }
  if (R.hyb) { f.hybrid = R.hyb.wmape; f.hybByStep = R.hyb.byStep.map(b => b.wmape); f.modelsHyb = R.hyb.modelsTrained; }
  if (R.def && R.rec && R.hyb) {
    f.step1Same = f.directByStep[0] === f.recByStep[0] && f.directByStep[0] === f.hybByStep[0];
    f.recWorseSteps = f.recByStep.filter((v, i) => i > 0 && v > f.directByStep[i]).length;
    f.hybVsDirect = f.hybrid - f.direct;
  }
  if (R.stat) { f.stat = R.stat.wmape; f.statByStep = R.stat.byStep; }
  if (R.def && R.stat) f.mlEdge = R.stat.wmape - R.def.wmape;
  if (R.exp) f.exp = Object.fromEntries(Object.entries(R.exp).map(([k, r]) => [k, r.wmape]));
  if (R.exp && R.def) f.delta = Object.fromEntries(Object.entries(R.exp).map(([k, r]) => [k, r.wmape - R.def.wmape]));
  if (R.sliced) f.sliced = Object.fromEntries(Object.entries(R.sliced).map(([k, r]) => [k, r.wmape]));
  if (R.gvs && R.gvs.item) {
    f.gvsGlobal = R.gvs.item.global.wmape;
    f.gvsSliced = Object.fromEntries(Object.entries(R.gvs).map(([k, g]) => [k, g.sliced.wmape]));
    f.gvsCuts = R.gvs.item.cuts.map(c => PANEL.labels[c]);
  }
  return f;
}
export const FACTS = (R = computeAll()) => factsFrom(R);

// ── Page ────────────────────────────────────────────────────────────────────
const STRATS = [
  { key: 'direct', label: 'Direct', color: C.teal },
  { key: 'recursive', label: 'Recursive', color: C.pink },
  { key: 'hybrid', label: 'Hybrid (cutoff 3)', color: C.amber },
  { key: 'stat', label: 'Statistical best fit', color: '#94A3B8', dash: [5, 4] },
];
const GROUP_COLOR = { Seasonality: C.blue, 'Recent history': C.violet, Trend: C.indigo, Promo: C.pink, Price: C.amber, Holiday: C.green, Other: C.slate };
const SLICE_LABEL = { global: 'Global (one model)', item: 'By item (5 models)', region: 'By region (2 models)', store: 'By store (6 models)' };
const ENC = [{ value: 'onehot', label: 'One-hot + lead/lag' }, { value: 'flag', label: 'Single flag' }, { value: 'triangular', label: 'Triangular' }];
const pts = v => (v >= 0 ? '+' : '−') + Math.abs(v * 100).toFixed(Math.abs(v) < 0.001 ? 2 : 1) + ' pts';
const f1 = v => { const t = fmt(v, 1); return t === '-0.0' ? '0.0' : t; };
const esc = s => String(s).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
const opt = (v, l, sel) => `<option value="${v}" ${v === sel ? 'selected' : ''}>${esc(l)}</option>`;
const EXPLAIN_CACHE = new Map();

function placeholder(ctx, msg) {
  clear(ctx);
  ctx.save(); ctx.fillStyle = DPV.muted; ctx.font = '13px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(msg, ctx.canvas.width / 2, ctx.canvas.height / 2); ctx.restore();
}
function title(ctx, text, x = 16, y = 18) {
  ctx.save(); ctx.fillStyle = DPV.text; ctx.font = 'bold 11px system-ui'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(text, x, y); ctx.restore();
}

export function mount(container) {
  container.innerHTML = `
  <div class="module-page">
    <div class="module-hero">
      <div class="module-tag">PLAYGROUND · DEMAND PLANNING</div>
      <h1 class="module-title">ML Lab</h1>
      <p class="module-subtitle">Train a global gradient-boosted model on 30 store × item series, compare direct, recursive and hybrid forecasts with the statistical best fit against what really happened, then switch drivers and slicing, retrain, and ask SHAP why any month came out the way it did.</p>
    </div>
    <div class="scroll-content">
      <style>
        .mll-bar{display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-bottom:8px}
        .mll-bar select{max-width:100%}
        .mll-grid{display:grid;grid-template-columns:minmax(0,1fr) 300px;gap:14px;align-items:start}
        .mll-grid2{display:grid;grid-template-columns:300px minmax(0,1fr);gap:14px;align-items:start}
        @media (max-width:980px){.mll-grid,.mll-grid2{grid-template-columns:1fr}}
        .mll-panel{background:var(--bg2);border:1px solid var(--border);border-radius:12px;padding:10px 12px;min-width:0}
        .mll-panel h4{margin:10px 0 6px;font-size:12px;letter-spacing:.05em;text-transform:uppercase;color:var(--text3)}
        .mll-panel h4:first-child{margin-top:0}
        .mll-read{font-size:12px;color:var(--text2);min-height:18px;margin:4px 2px 6px;overflow-wrap:anywhere}
        .mll-kpis{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
        .mll-kpi{background:var(--bg2);border:1px solid var(--border);border-radius:10px;padding:7px 10px;font-size:11px;color:var(--text3);min-width:0}
        .mll-kpi b{display:block;font-size:17px;color:var(--text)}
        .mll-kpi.sel{box-shadow:0 0 0 1px var(--accent)}
        .mll-chips{display:flex;flex-wrap:wrap;gap:6px}
        .mll-chip[aria-pressed="false"]{opacity:.55;text-decoration:line-through}
        .mll-row{display:flex;justify-content:space-between;align-items:center;gap:8px;font-size:13px;color:var(--text2);margin:6px 0;flex-wrap:wrap}
        .mll-status{font-size:12px;color:var(--text3);margin-top:8px;min-height:16px}
        .mll-status.busy{color:var(--accent-text)}
        .mll-why{background:var(--accent-lo);border-radius:10px;padding:8px 12px;font-size:13px;color:var(--text);margin:6px 0 10px;min-height:18px}
        .mll-exp{display:flex;flex-wrap:wrap;gap:6px;margin:6px 0}
        .mll-up{color:var(--green)} .mll-down{color:var(--red)} .mll-same{color:var(--text3)}
        .mll-table{width:100%;border-collapse:collapse;font-size:12px;margin:6px 0}
        .mll-table th,.mll-table td{border-bottom:1px solid var(--border);padding:4px 6px;text-align:left;color:var(--text2)}
        .mll-table th{color:var(--text3);font-weight:600}
        .mll-notes{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:10px;margin-top:10px}
        .mll-note{background:var(--bg2);border:1px solid var(--border);border-left:3px solid var(--accent);border-radius:10px;padding:9px 12px;font-size:13px;color:var(--text2);line-height:1.55}
        .mll-note b.t{display:block;color:var(--text);margin-bottom:3px}
        .mll-h{margin:22px 0 6px;font-size:15px;color:var(--text)}
        .mll-sub{font-size:13px;color:var(--text3);margin:0 0 8px}
      </style>

      <h3 class="mll-h">1 · Direct vs recursive vs hybrid, against the actuals</h3>
      <p class="mll-sub">Every model is trained on the 30-series panel with history up to <b>${PANEL.labels[CUT - 1]}</b> and forecasts <b>${PANEL.labels[CUT]}–${PANEL.labels[CUT + H - 1]}</b>, months whose actuals we know. Pick the series to look at; the error by step is pooled over all 30 series unless you switch the scope.</p>
      <div class="mll-bar">
        <label class="ctrl-label">Region <select id="mll-region" class="ctrl-btn">${['NORTH', 'SOUTH'].map(r => opt(r, r, 'NORTH')).join('')}</select></label>
        <label class="ctrl-label">Store <select id="mll-store" class="ctrl-btn"></select></label>
        <label class="ctrl-label">Item <select id="mll-item" class="ctrl-btn">${P_ITEMS.map(i => opt(i.item, i.item, 'KIDS-BIKE')).join('')}</select></label>
        <label class="ctrl-label">Error by step <select id="mll-scope" class="ctrl-btn">${opt('panel', 'All 30 series (pooled WMAPE)', 'panel')}${opt('series', 'This series (|error| ÷ actual)', 'panel')}</select></label>
      </div>
      <div class="mll-read" id="mll-read">Hover the chart for values; click a backtest month to explain it (part 2).</div>
      <div class="canvas-wrap" style="margin:0"><canvas id="mll-main" width="820" height="320" style="width:100%"></canvas></div>
      <div class="mll-grid" style="margin-top:12px">
        <div class="canvas-wrap" style="margin:0"><canvas id="mll-steps" width="820" height="250" style="width:100%"></canvas></div>
        <div class="mll-panel"><h4>Backtest WMAPE (all 30 series)</h4><div class="mll-kpis" id="mll-kpis"></div><div class="mll-status" id="mll-status1"></div></div>
      </div>

      <h3 class="mll-h">2 · Drivers, slicing, retrain — and why that forecast?</h3>
      <p class="mll-sub">Switch features off, change the holiday encoding or the slicing and press <b>Retrain</b>: the direct strategy is retrained on the panel (one model per step, per slice) and the backtest is scored again. Results are cached, so going back to a configuration is instant.</p>
      <div class="mll-exp" id="mll-exp"></div>
      <div class="mll-why" id="mll-why">Try a guided experiment, or set your own configuration on the left.</div>
      <div class="mll-grid2">
        <div class="mll-panel">
          <h4>Features &amp; drivers</h4>
          <div class="mll-chips" id="mll-chips"></div>
          <div class="mll-row"><label class="ctrl-label" for="mll-enc">Holiday encoding</label><select id="mll-enc" class="ctrl-btn">${ENC.map(e => opt(e.value, e.label, 'onehot')).join('')}</select></div>
          <div class="mll-row"><label class="ctrl-label" for="mll-slice">Slicing</label><select id="mll-slice" class="ctrl-btn">${SLICES.map(s => opt(s, SLICE_LABEL[s], 'global')).join('')}</select></div>
          <div class="mll-row" style="justify-content:flex-start"><button class="ctrl-btn active" id="mll-train">⟳ Retrain</button><button class="ctrl-btn" id="mll-reset">↺ Default</button></div>
          <div class="mll-status" id="mll-status2"></div>
          <h4>Result vs default</h4>
          <div class="mll-kpis" id="mll-rkpis"></div>
          <h4>Slicing: one origin vs validation</h4>
          <div id="mll-slicetab" style="overflow-x:auto"></div>
        </div>
        <div style="min-width:0">
          <div class="canvas-wrap" style="margin:0"><canvas id="mll-shap" width="820" height="300" style="width:100%"></canvas></div>
          <div id="mll-swtab" style="overflow-x:auto"></div>
          <div class="canvas-wrap" style="margin:10px 0 0"><canvas id="mll-imp" width="820" height="240" style="width:100%"></canvas></div>
        </div>
      </div>

      <h3 class="mll-h">What the engine shows — honestly</h3>
      <div class="mll-notes" id="mll-notes"></div>

      <div class="canvas-explainer" style="margin-top:16px">
        <h3>What you're watching</h3>
        <p>One <strong>global</strong> model learns from all 30 series at once (each scaled by its own mean), so a store borrows promo and seasonal patterns from its neighbours. <strong>Direct</strong> trains a model per step that only sees lags ≥ h; <strong>recursive</strong> trains one step-1 model and feeds its own predictions back; <strong>hybrid</strong> runs direct up to step 3 and rolls the step-3 model beyond. At step 1 the three are the same model — differences start at step 2. The statistical best fit is the per-series winner of the classic models (with a causal candidate where the series has promotions), backtested the same way.</p>
        <p><strong>Why it matters:</strong> an interviewer will ask why ML beats statistical here (cross-learning plus known future drivers), when you would slice (only where behaviour really differs, and only after a multi-origin backtest), and how you would explain one forecast to a planner (SHAP's base is an average, stepwise starts from a business baseline; o9's SHAP does not work with Tweedie). The model is trained with the <b>${GBM_DEFAULTS.objective}</b> objective (o9's default); this teaching engine still computes SHAP because it explains predictions in units, not raw log scores. It is an illustrative engine, not o9's.</p>
        <p>Learn each piece: <a href="#dp-ml-basics">ML basics</a> · <a href="#dp-cml-drivers">Drivers &amp; features</a> · <a href="#dp-cml-objective">Objective functions</a> · <a href="#dp-cml-strategy">Direct / recursive / hybrid</a> · <a href="#dp-cml-slicing">Slicing</a> · <a href="#dp-multi-level">Multi-level, multi-horizon</a> · <a href="#dp-explainability">Importance &amp; SHAP</a></p>
      </div>
    </div>
  </div>`;

  const $ = s => container.querySelector(s);
  const cv = id => { const c = $(id); return { c, ctx: c.getContext('2d') }; };
  const main = cv('#mll-main'), steps = cv('#mll-steps'), shap = cv('#mll-shap'), imp = cv('#mll-imp');
  const S = { region: 'NORTH', store: 'N1', item: 'KIDS-BIKE', scope: 'panel', step: FOCUS_STEP, hover: null,
    cfg: { ...DEFAULT_CFG }, wantKey: cfgKey(DEFAULT_CFG), active: null, R: { gvs: {}, sliced: {} }, training: false };
  let alive = true, mainGeom = null, stepGeom = null;
  const id = () => `${S.item}@${S.store}`;
  const series = () => PANEL.series.find(s => s.id === id());

  // ── controls ──
  function fillStores() {
    $('#mll-store').innerHTML = STORES.filter(s => s.region === S.region).map(s => opt(s.store, s.store, S.store)).join('');
  }
  fillStores();
  function chips() {
    $('#mll-chips').innerHTML = TOGGLES.map(t => `<button class="ctrl-btn mll-chip" data-k="${t.key}" aria-pressed="${!!S.cfg[t.key]}" title="${esc(t.hint)}">${esc(t.label)}</button>`).join('');
    $('#mll-enc').value = S.cfg.encoding; $('#mll-enc').disabled = !S.cfg.holiday; $('#mll-slice').value = S.cfg.slice;
  }
  chips();
  $('#mll-exp').innerHTML = EXPERIMENTS.map((e, i) => `<button class="ctrl-btn" data-exp="${i}">${esc(e.label)}</button>`).join('');

  // ── drawing ──
  function drawMain() {
    const { ctx } = main, s = series(), R = S.R, from = CUT - VIEW_FROM;
    clear(ctx);
    const labels = PANEL.labels.slice(VIEW_FROM, CUT + H);
    const act = s.history.slice(VIEW_FROM, CUT + H);
    const lines = [{ values: act, color: DPV.actual, width: 2, dots: true }];
    const legend = [{ label: 'Actual', color: DPV.actual }];
    const fc = { direct: R.def?.forecasts[s.id], recursive: R.rec?.forecasts[s.id], hybrid: R.hyb?.forecasts[s.id], stat: R.stat?.forecasts[s.id] };
    for (const st of STRATS) {
      if (!fc[st.key]) continue;
      lines.push({ values: [s.history[CUT - 1], ...fc[st.key]], from: from - 1, color: st.color, width: 2, dash: st.dash, dots: true });
      legend.push({ label: st.label + (st.key === 'stat' && R.stat ? ` (${R.stat.winners[s.id]})` : ''), color: st.color, dash: st.dash });
    }
    if (S.active && !isDefault(S.active.cfg)) {
      lines.push({ values: [s.history[CUT - 1], ...S.active.forecasts[s.id]], from: from - 1, color: C.violet, width: 2.5, dash: [2, 3], dots: true });
      legend.push({ label: 'Retrained (part 2)', color: C.violet, dash: [2, 3] });
    }
    const markers = [];
    for (let t = VIEW_FROM; t < CUT + H; t++) if (s.drivers.promo[t]) markers.push({ t: t - VIEW_FROM, v: s.history[t], color: DPV.promo, shape: 'tri' });
    const shown = S.active?.forecasts[s.id] ?? fc.direct;
    if (shown) markers.push({ t: from + S.step - 1, v: shown[S.step - 1], color: C.violet, label: 'SHAP month' });
    mainGeom = drawLineChart(ctx, { x: 56, y: 54, w: 744, h: 228 }, {
      labels, series: lines, markers, cursor: S.hover,
      windows: [{ from, to: from + H - 1, color: DPV.holdout, label: `Backtest — trained on data to ${PANEL.labels[CUT - 1]}` }],
      yLabel: 'units / month', labelEvery: 3,
    });
    title(ctx, `${s.id} · ${s.region} · actuals ${PANEL.labels[VIEW_FROM]}–${PANEL.labels[CUT + H - 1]} and six-month forecasts`, 16, 14);
    const lx = drawLegend(ctx, 16, 32, legend, { gap: 12 });
    drawLegend(ctx, Math.min(lx, 700), 32, [{ label: 'promo', color: DPV.promo, kind: 'dot' }]);
    if (!R.def) { ctx.fillStyle = DPV.muted; ctx.font = '12px system-ui'; ctx.textAlign = 'center'; ctx.fillText('training the direct models…', 600, 150); }
  }

  function drawSteps() {
    const { ctx } = steps, R = S.R, s = series();
    clear(ctx);
    const byStep = {
      direct: S.scope === 'panel' ? R.def?.byStep : R.def && seriesStepErr(s.id, R.def.forecasts[s.id]),
      recursive: S.scope === 'panel' ? R.rec?.byStep.map(b => b.wmape) : R.rec && seriesStepErr(s.id, R.rec.forecasts[s.id]),
      hybrid: S.scope === 'panel' ? R.hyb?.byStep.map(b => b.wmape) : R.hyb && seriesStepErr(s.id, R.hyb.forecasts[s.id]),
      stat: S.scope === 'panel' ? R.stat?.byStep : R.stat && seriesStepErr(s.id, R.stat.forecasts[s.id]),
    };
    const groups = STRATS.filter(st => byStep[st.key]).map(st => ({ label: st.label, values: byStep[st.key], color: st.color }));
    if (S.active && !isDefault(S.active.cfg)) groups.push({ label: 'Retrained', values: S.scope === 'panel' ? S.active.byStep : seriesStepErr(s.id, S.active.forecasts[s.id]), color: C.violet });
    title(ctx, S.scope === 'panel' ? 'Error by forecast step — WMAPE pooled over all 30 series' : `Error by forecast step — ${s.id}, |actual − forecast| ÷ actual${actualOf(s.id).some(v => v === 0) ? ' (no bar where the actual is 0)' : ''}`);
    if (!groups.length) { stepGeom = null; placeholder(ctx, 'training…'); title(ctx, 'Error by forecast step'); return; }
    drawLegend(ctx, 16, 36, groups.map(g => ({ label: g.label, color: g.color, kind: 'box' })), { gap: 12 });
    const box = { x: 56, y: 56, w: 744, h: 160 };
    // selected step highlight
    const slot = box.w / H;
    ctx.fillStyle = 'rgba(167,139,250,0.12)'; ctx.fillRect(box.x + slot * (S.step - 1), box.y, slot, box.h);
    stepGeom = drawGroupedBars(ctx, box, { labels: Array.from({ length: H }, (_, i) => `${i + 1} · ${PANEL.labels[CUT + i]}`), groups, yFmt: v => pct(v, 0) });
  }

  function drawShap() {
    const { ctx } = shap, res = S.active, s = series();
    $('#mll-swtab').innerHTML = '';
    if (!res) { placeholder(ctx, 'training… the SHAP waterfall appears when the model is ready'); return null; }
    const k = `${res.key}|${s.id}|${S.step}`;
    if (!EXPLAIN_CACHE.has(k)) EXPLAIN_CACHE.set(k, explainMonth(res, s.id, S.step));
    const d = EXPLAIN_CACHE.get(k), t = CUT + S.step - 1, actual = s.history[t];
    clear(ctx);
    title(ctx, `SHAP — ${s.id}, ${PANEL.labels[t]} (step ${S.step}): base = average prediction → this forecast`);
    const tags = [s.drivers.promo[t] ? 'PROMO month' : 'no promo', s.drivers.holidayType[t] !== 'NONE' ? s.drivers.holidayType[t] : null].filter(Boolean).join(' · ');
    ctx.fillStyle = DPV.muted; ctx.font = '10px system-ui'; ctx.textAlign = 'left'; ctx.fillText(`${tags} · ${isDefault(res.cfg) ? 'default model' : 'retrained model'}${res.cfg.slice !== 'global' ? ` (${res.cfg.slice} slice ${Object.keys(res.slices).find(v => res.slices[v].ids.includes(s.id))})` : ''}`, 16, 36);
    const g = drawWaterfall(ctx, { x: 56, y: 56, w: 744, h: 200 }, {
      base: { label: 'Base (avg)', value: d.shap.base },
      steps: d.shap.contributions.map(c => ({ label: c.group, value: c.value, color: GROUP_COLOR[c.group] || C.slate })),
      total: { label: 'Forecast', value: d.shap.prediction }, valueFmt: f1,
      yFmt: v => fmt(v, Math.max(actual, d.shap.prediction, d.shap.base) < 10 ? 1 : 0),
      yMax: Math.max(actual, d.shap.prediction, d.shap.base) * 1.08,
    });
    const y = g.yOf(actual);
    ctx.save(); ctx.strokeStyle = DPV.actual; ctx.setLineDash([4, 4]); ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(56, y); ctx.lineTo(800, y); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = DPV.actual; ctx.font = '10px system-ui'; ctx.textAlign = 'right'; ctx.textBaseline = 'bottom'; ctx.fillText(`actual ${fmt(actual)}`, 798, y - 2); ctx.restore();
    // SHAP vs stepwise table
    const shapOf = gname => d.shap.contributions.find(c => c.group === gname)?.value;
    const swOf = gname => d.stepwise.steps.find(st => st.driver === gname)?.delta;
    const rows = EXTERNAL_DRIVERS.filter(gname => shapOf(gname) != null).map(gname => `<tr><td>${gname}</td><td>${f1(shapOf(gname))}</td><td>${swOf(gname) == null ? '—' : f1(swOf(gname))}</td></tr>`).join('');
    const promoShap = shapOf('Promo');
    const note = promoShap == null ? 'Promotion is switched off, so neither view has a Promo share.'
      : !s.drivers.promo[t] && promoShap < 0 ? `No promotion this month, yet SHAP gives Promo <b>${fmt(promoShap, 1)}</b>: its base is an average over training months, promo months included, so "no promo" reads as below average. Stepwise starts from the no-driver baseline and gives it ${fmt(swOf('Promo') ?? 0, 1)}.`
      : s.drivers.promo[t] ? `A promoted month: SHAP credits Promo with <b>${fmt(promoShap, 1)}</b> against the average base, stepwise with <b>${fmt(swOf('Promo') ?? 0, 1)}</b> against the no-driver baseline — same model, different questions.`
      : 'Compare SHAP (vs the average prediction) with stepwise (vs the no-driver baseline).';
    $('#mll-swtab').innerHTML = `<table class="mll-table"><thead><tr><th>${PANEL.labels[t]}</th><th>SHAP</th><th>Stepwise</th></tr></thead><tbody>
      <tr><td>Starting point</td><td>${fmt(d.shap.base, 1)} (average prediction)</td><td>${fmt(d.stepwise.baseline, 1)} (drivers off)</td></tr>${rows}
      <tr><td>Forecast</td><td>${fmt(d.shap.prediction, 1)}</td><td>${fmt(d.stepwise.prediction, 1)}</td></tr></tbody></table>
      <div class="mll-read">${note} SHAP adds up: base ${fmt(d.shap.base, 1)} + contributions ${fmt(sum(d.shap.contributions.map(c => c.value)), 1)} = ${fmt(d.shap.prediction, 1)}.</div>`;
    return d;
  }

  function drawImp() {
    const { ctx } = imp, res = S.active, s = series();
    if (!res) { placeholder(ctx, 'training…'); return; }
    clear(ctx);
    const im = importanceOf(res, s.id, S.step);
    const names = im.gain.buckets.map(b => b.bucket);
    const share = (list, n) => list.buckets.find(b => b.bucket === n)?.share ?? 0;
    title(ctx, `Driver importance — step-${S.step} model${res.cfg.slice !== 'global' ? ' of this slice' : ''}: gain vs split (share of total)`);
    drawLegend(ctx, 16, 36, [{ label: 'Gain (loss reduction)', color: C.teal, kind: 'box' }, { label: 'Split (times used)', color: C.orange, kind: 'box' }]);
    drawGroupedBars(ctx, { x: 56, y: 56, w: 744, h: 150 }, {
      labels: names, groups: [{ label: 'Gain', values: names.map(n => share(im.gain, n)), color: C.teal }, { label: 'Split', values: names.map(n => share(im.split, n)), color: C.orange }],
      yFmt: v => pct(v, 0),
    });
  }

  function kpis() {
    const R = S.R, s = series(), f = factsFrom(R);
    const cell = (label, v, sub, sel) => `<div class="mll-kpi${sel ? ' sel' : ''}">${label}<b>${v == null ? '…' : pct(v)}</b>${sub || ''}</div>`;
    const serr = r => (r ? `this series ${pct(wmape(actualOf(s.id), r.forecasts[s.id]))}` : '');
    $('#mll-kpis').innerHTML = cell('Direct', f.direct, `${f.modelsDirect ?? 6} models · ${serr(R.def)}`)
      + cell('Recursive', f.recursive, `${f.modelsRec ?? 1} model · ${serr(R.rec)}`)
      + cell('Hybrid', f.hybrid, `${f.modelsHyb ?? 3} models · ${serr(R.hyb)}`)
      + cell('Statistical', f.stat, `per-series best fit · ${serr(R.stat)}`);
    const busy = [!R.def && 'direct', !R.stat && 'statistical', !R.rec && 'recursive', !R.hyb && 'hybrid'].filter(Boolean);
    const st = $('#mll-status1');
    st.className = 'mll-status' + (busy.length ? ' busy' : '');
    st.textContent = busy.length ? `training ${busy.join(', ')}…` : `Done. ML (direct) beats the statistical best fit by ${pts(f.mlEdge).replace('+', '')}.`;
  }

  function rkpis() {
    const a = S.active, d = S.R.def;
    const ch = a && d ? a.wmape - d.wmape : null;
    const cls = ch == null ? '' : Math.abs(ch) < 0.0005 ? 'mll-same' : ch < 0 ? 'mll-up' : 'mll-down';
    $('#mll-rkpis').innerHTML = `<div class="mll-kpi">Default<b>${d ? pct(d.wmape) : '…'}</b>all drivers, global</div>
      <div class="mll-kpi sel">This model<b>${a ? pct(a.wmape) : '…'}</b>${a ? `${a.features.length} features · ${a.models} models` : ''}</div>
      <div class="mll-kpi" style="grid-column:1/-1">Change vs default<b class="${cls}">${ch == null ? '…' : isDefault(a.cfg) ? '— (default)' : pts(ch) + (ch < 0 ? ' better' : ch > 0 ? ' worse' : '')}</b>pooled WMAPE, ${PANEL.labels[CUT]}–${PANEL.labels[CUT + H - 1]}</div>`;
    const pending = cfgKey(S.cfg) !== (a?.key ?? '');
    const st = $('#mll-status2');
    st.className = 'mll-status' + (S.training ? ' busy' : '');
    st.textContent = S.training ? 'training… (direct, 6 models per slice)' : pending ? 'Configuration changed — press Retrain.' : a ? `Showing: ${describe(a.cfg)}` : 'training the default model…';
  }
  const describe = c => {
    const off = TOGGLES.filter(t => !c[t.key]).map(t => t.label.toLowerCase());
    return `${off.length ? 'without ' + off.join(', ') : 'all features'}${c.holiday && c.encoding !== 'onehot' ? `, ${c.encoding} holiday encoding` : ''}, ${SLICE_LABEL[c.slice].toLowerCase()}`;
  };

  function sliceTable() {
    const R = S.R, f = factsFrom(R);
    const row = a => `<tr><td>${a}</td><td>${R.sliced[a] ? pct(R.sliced[a].wmape) : '…'}</td><td>${f.gvsSliced?.[a] != null ? pct(f.gvsSliced[a]) : (R.gvs[a] ? pct(R.gvs[a].sliced.wmape) : '…')}</td></tr>`;
    $('#mll-slicetab').innerHTML = `<table class="mll-table"><thead><tr><th>Slice</th><th>1 origin, direct</th><th>3 origins, recursive</th></tr></thead><tbody>
      <tr><td>global</td><td>${R.def ? pct(R.def.wmape) : '…'}</td><td>${R.gvs.item ? pct(R.gvs.item.global.wmape) : '…'}</td></tr>${['item', 'region', 'store'].map(row).join('')}</tbody></table>
      <div class="mll-read">Validation = the engine's global-vs-sliced backtest at origins ${R.gvs.item ? R.gvs.item.cuts.map(c => PANEL.labels[c]).join(', ') : '…'}. Lower is better.</div>`;
  }

  function notes() {
    const f = factsFrom(S.R), w = v => (v == null ? '…' : pct(v));
    const list = [
      { t: 'ML beats statistical on this panel', b: `Direct ML ${w(f.direct)} vs per-series statistical best fit ${w(f.stat)} pooled WMAPE. The gain comes from cross-learning across 30 related series and from drivers known for the horizon (promotions, price, holidays): with all external drivers off the ML model scores ${w(f.exp?.['drivers-off'])} — about level with statistical.` },
      { t: 'Direct vs recursive vs hybrid', b: `Direct ${w(f.direct)} (6 models), recursive ${w(f.recursive)} (1 model), hybrid ${w(f.hybrid)} (3 models). Step 1 is identical for all three${f.step1Same === false ? ' (not here!)' : ''}; recursive is worse than direct at ${f.recWorseSteps ?? '…'} of the 5 later steps as its own predictions feed back. Hybrid matches direct with half the models — at other origins the order can change.` },
      { t: 'Item slicing helps, store slicing hurts — when validated', b: `Over three origins (recursive), one model per item scores ${w(f.gvsSliced?.item)} vs global ${w(f.gvsGlobal)}; per store ${w(f.gvsSliced?.store)} — five series per store model is too little data, and stores in a region behave alike. Counter-intuitive: at this one origin with the direct strategy, item slicing is <em>worse</em> (${w(f.sliced?.item)} vs ${w(f.direct)}). The recommender's logic is not a verdict; a multi-origin backtest is.` },
      { t: 'SHAP vs stepwise', b: `For ${FOCUS} in ${f.focusMonth ?? '…'} (a promoted month) SHAP starts from the average prediction ${f.focusBase == null ? '…' : fmt(f.focusBase, 1)} and credits Promo ${f.focusShapPromo == null ? '…' : '+' + fmt(f.focusShapPromo, 1)}; stepwise starts from the no-driver baseline ${f.focusBaseline == null ? '…' : fmt(f.focusBaseline, 1)} and credits Promo ${f.focusStepPromo == null ? '…' : '+' + fmt(f.focusStepPromo, 1)}. In its non-promo months SHAP gives Promo a negative share while stepwise gives zero. Both end at the same forecast.` },
      { t: 'Holidays: the seasonal lag already knows Christmas', b: `Switching the holiday driver off changes WMAPE by ${f.delta ? pts(f.delta['holiday-off']) : '…'}. In ${f.decMonth}, SHAP gives ${FOCUS}'s December lift to Seasonality (${f.decSeason == null ? '…' : fmt(f.decSeason, 1)}) rather than Holiday (${f.decHoliday == null ? '…' : fmt(f.decHoliday, 1)}): a fixed-date event is carried by lag_12 and month_of_year. Encodings matter more for moving events.` },
      { t: 'Tweedie and SHAP', b: `This model uses the ${f.objective} objective, o9's default for demand with zeros and spikes. o9 documents that its SHAP does not work with Tweedie (components land on the log scale) and offers stepwise decomposition instead. This teaching engine explains predictions in units, so SHAP works here for any objective — say so in an interview rather than assuming the product does the same.` },
    ];
    $('#mll-notes').innerHTML = list.map(n => `<div class="mll-note"><b class="t">${n.t}</b>${n.b}</div>`).join('');
  }

  function renderAll() { if (!alive) return; drawMain(); drawSteps(); drawShap(); drawImp(); kpis(); rkpis(); sliceTable(); notes(); }
  function renderSeries() { if (!alive) return; drawMain(); drawSteps(); drawShap(); drawImp(); kpis(); }
  function renderStep() { if (!alive) return; drawMain(); drawSteps(); drawShap(); drawImp(); }

  // ── training ──
  const getRT = c => later(cfgKey(c), () => retrain(c));
  function retrainNow() {
    const c = normCfg(S.cfg), key = cfgKey(c);
    S.wantKey = key; S.training = true; rkpis();
    getRT(c).then(r => {
      if (!alive || S.wantKey !== key) return;
      S.training = false; S.active = r;
      if (c.slice !== 'global' && isDefault({ ...c, slice: 'global' })) S.R.sliced[c.slice] = r;
      renderAll();
    });
  }

  // Background pipeline: each stage is one deferred chunk; the page stays responsive between them.
  (async () => {
    const stage = async (p, apply) => { const r = await p; if (!alive) throw new Error('unmounted'); apply(r); renderAll(); };
    try {
      await stage(getRT(DEFAULT_CFG), r => { S.R.def = r; if (S.wantKey === r.key) S.active = r; });
      await stage(later('mllab-stat', statBaseline), r => { S.R.stat = r; });
      await stage(later('mllab-rec', () => backtestOf('recursive')), r => { S.R.rec = r; });
      await stage(later('mllab-hyb', () => backtestOf('hybrid')), r => { S.R.hyb = r; });
      for (const a of ['item', 'region', 'store']) {
        await stage(getRT({ ...DEFAULT_CFG, slice: a }), r => { S.R.sliced[a] = r; });
        await stage(later(`g6-slice|${a}`, () => sliceValidation(a)), r => { S.R.gvs[a] = r; });
      }
      const ex = {};
      for (const e of EXPERIMENTS.filter(x => !x.cfg.slice)) ex[e.id] = await getRT({ ...DEFAULT_CFG, ...e.cfg });
      if (!alive) return;
      S.R.exp = ex; notes();
    } catch (e) { if (alive) throw e; }
  })();

  // ── events ──
  const on = (sel, ev, fn) => $(sel).addEventListener(ev, fn);
  on('#mll-region', 'change', e => { S.region = e.target.value; S.store = STORES.find(s => s.region === S.region).store; fillStores(); renderSeries(); });
  on('#mll-store', 'change', e => { S.store = e.target.value; renderSeries(); });
  on('#mll-item', 'change', e => { S.item = e.target.value; renderSeries(); });
  on('#mll-scope', 'change', e => { S.scope = e.target.value; drawSteps(); });
  on('#mll-chips', 'click', e => { const b = e.target.closest('[data-k]'); if (!b) return; S.cfg[b.dataset.k] = !S.cfg[b.dataset.k]; chips(); rkpis(); });
  on('#mll-enc', 'change', e => { S.cfg.encoding = e.target.value; rkpis(); });
  on('#mll-slice', 'change', e => { S.cfg.slice = e.target.value; rkpis(); });
  on('#mll-train', 'click', () => { $('#mll-why').textContent = `Retraining: ${describe(normCfg(S.cfg))}.`; retrainNow(); });
  on('#mll-reset', 'click', () => { S.cfg = { ...DEFAULT_CFG }; chips(); $('#mll-why').textContent = 'Back to the default: every driver and feature on, one global model.'; retrainNow(); });
  on('#mll-exp', 'click', e => {
    const b = e.target.closest('[data-exp]'); if (!b) return;
    const ex = EXPERIMENTS[+b.dataset.exp];
    S.cfg = normCfg({ ...DEFAULT_CFG, ...ex.cfg }); chips();
    $('#mll-why').innerHTML = `<b>${esc(ex.label)}.</b> ${esc(ex.why)}`;
    retrainNow();
  });
  const pickStep = st => { if (st >= 1 && st <= H && st !== S.step) { S.step = st; renderStep(); } };
  main.c.addEventListener('mousemove', e => {
    if (!mainGeom) return;
    const p = canvasPoint(main.c, e), i = mainGeom.tAt(p.x), t = VIEW_FROM + i, s = series(), R = S.R;
    S.hover = i; drawMain();
    const parts = [`<b>${PANEL.labels[t]}</b>`, `actual ${s.history[t]}`];
    if (s.drivers.promo[t]) parts.push('<span style="color:var(--accent-text)">promo</span>');
    if (t >= CUT) {
      const k = t - CUT;
      for (const [lab, r] of [['direct', R.def], ['recursive', R.rec], ['hybrid', R.hyb], ['statistical', R.stat]]) if (r) parts.push(`${lab} ${fmt(r.forecasts[s.id][k], 1)}`);
      if (S.active && !isDefault(S.active.cfg)) parts.push(`retrained ${fmt(S.active.forecasts[s.id][k], 1)}`);
      parts.push('— click to explain');
    }
    $('#mll-read').innerHTML = parts.join(' · ');
  });
  main.c.addEventListener('mouseleave', () => { S.hover = null; drawMain(); });
  main.c.addEventListener('click', e => {
    if (!mainGeom) return;
    const t = VIEW_FROM + mainGeom.tAt(canvasPoint(main.c, e).x);
    pickStep(Math.max(1, Math.min(H, t - CUT + 1)));
  });
  steps.c.addEventListener('click', e => {
    if (!stepGeom) return;
    const p = canvasPoint(steps.c, e), i = Math.floor((p.x - stepGeom.box.x) / stepGeom.slot);
    pickStep(i + 1);
  });

  renderAll();
  return () => { alive = false; };
}
