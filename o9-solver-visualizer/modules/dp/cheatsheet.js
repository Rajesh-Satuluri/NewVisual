// cheatsheet.js — Demand Planning cheat sheet (Phase 7 reference page).
//
// Formulas and rules of thumb on one printable page, each with a tiny worked
// example. Every example's inputs and outputs live in EX (exported) and are
// checked against the engine in sim/dp/page-glossary.test.mjs, so the
// arithmetic shown here is the arithmetic the engine does. Key terms in each
// section link to the glossary (DP_TERMS) and to the module that teaches them.
import { DP_TERMS } from './glossary.js';
import { CML_PARAMS, modelHorizonOptions, directModels } from './ml-basics.js';

// ── Worked examples (inputs → outputs). Tested; rendered from here. ────────
export const EX = {
  naive:  { y: [100, 120, 110], f: 110 },
  ma:     { y: [100, 120, 110, 130], k: 3, f: 120 },
  wma:    { y: [100, 120, 110, 130], w: [0.2, 0.3, 0.5], f: 122 },          // weights oldest → newest
  ses:    { alpha: 0.3, level: 100, y: 120, next: 106 },                     // series [100, 120]: l₀ = y₀
  holt:   { alpha: 0.5, beta: 0.3, y: [100, 110, 125], level: 110, trend: 10, newLevel: 122.5, newTrend: 10.75, f1: 133.25, f2: 144 },
  hwAdd:  { alpha: 0.4, beta: 0.2, gamma: 0.3, level: 200, trend: 5, s: 30, y: 250, fitted: 235, newLevel: 211, newTrend: 6.2, newS: 32.7 },
  hwMult: { alpha: 0.4, beta: 0.2, gamma: 0.3, level: 200, trend: 5, s: 1.15, y: 250, fitted: 235.75, newLevel: 209.96, newTrend: 5.99, newS: 1.162 },
  diff:   { y: [100, 104, 110, 118], d1: [4, 6, 8], d2: [2, 2] },
  acc:    { A: [100, 80, 120, 50], F: [110, 70, 120, 65], mad: 8.75, mape: 0.131, wmape: 0.10, bias: 0.043, rmse: 10.31, ts: 1.71, accuracy: 0.90 },
  holdout:{ y: [90, 100, 110, 95, 105], h: 3, f: 100, wmape: 0.0645 },
  rolling:{ y: [100, 110, 105, 115, 120, 118], origins: 3, h: 1, forecasts: [105, 115, 120], actuals: [115, 120, 118], wmape: 0.0482 },
  bestFit:{ scores: { 'Naïve': 0.142, 'SES': 0.098, 'Holt–Winters': 0.075 }, winner: 'Holt–Winters', top: [118, 110, 105], ensemble: 111 },
  lag:    { t: 4, actual: 120, byLag: { 3: 140, 2: 125, 1: 118 }, ape: { 3: 0.167, 2: 0.042, 1: 0.017 } },
  fva:    { actual: 1000, steps: [['Naïve', 1200], ['Statistical', 1120], ['Sales override', 1140], ['Consensus', 1110]], wmape: [0.20, 0.12, 0.14, 0.11], fva: [0, 0.08, -0.02, 0.03] },
  hier:   { hist: { 'CITY-BIKE': 600, 'E-BIKE': 360, 'KIDS-BIKE': 240 }, shares: { 'CITY-BIKE': 0.5, 'E-BIKE': 0.3, 'KIDS-BIKE': 0.2 }, family: 1000,
            td: { 'CITY-BIKE': 500, 'E-BIKE': 300, 'KIDS-BIKE': 200 }, bu: { 'CITY-BIKE': 480, 'E-BIKE': 330, 'KIDS-BIKE': 210 }, buSum: 1020,
            rec: { 'CITY-BIKE': 470.6, 'E-BIKE': 323.5, 'KIDS-BIKE': 205.9 } },
  cons:   { streams: { stat: 1000, sales: 1200, marketing: 1100 }, w: { stat: 0.5, sales: 0.3, marketing: 0.2 }, f: 1080,
            past: { stat: 110, sales: 120, marketing: 125 }, pastActual: 100, accWmape: { stat: 0.10, sales: 0.20, marketing: 0.25 }, accW: { stat: 0.526, sales: 0.263, marketing: 0.211 } },
  fence:  { previous: [100, 100, 100, 100], proposed: [130, 130, 130, 130], frozen: 1, slush: 3, tolerance: 0.1, plan: [100, 110, 110, 130] },
  strat:  { H: 12, C: 3, models: { direct: 12, recursive: 1, hybrid: 3 } },
  obj:    { rho: 1.5, small: { y: 4, mu: 2, se: 4, poisson: 1.545, tweedie: 0.971 }, large: { y: 104, mu: 102, se: 4, poisson: 0.039, tweedie: 0.0038 } },
  cls:    { smooth: { y: [12, 15, 9, 30, 14, 11, 25, 8, 13, 16, 10, 27], adi: 1, cv2: 0.218, cls: 'smooth' },
            intermittent: { y: [0, 5, 0, 0, 7, 0, 6, 0, 0, 8, 0, 0], adi: 3, cv2: 0.039, cls: 'intermittent' },
            lumpy: { y: [0, 2, 0, 0, 20, 0, 5, 0, 0, 30, 0, 0], adi: 3, cv2: 0.848, cls: 'lumpy' } },
};

// Number of models each ML strategy trains for an H-step horizon (cutoff C).
export function modelsNeeded(strategy, H, C = 3) {
  return strategy === 'recursive' ? 1 : strategy === 'hybrid' ? Math.min(C, H) : H;
}

// ── Formatting ──
const n = (v, d = 0) => Number(v).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
const p = (v, d = 1) => (v > 0 ? '' : v < 0 ? '−' : '') + n(Math.abs(v) * 100, d) + ' %';
const sp = (v, d = 1) => (v > 0 ? '+' : '') + p(v, d);
const list = a => a.map(v => n(v, Number.isInteger(v) ? 0 : 1)).join(', ');
const esc = s => String(s).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
const strip = s => String(s).replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&[a-z]+;/g, ' ');

const f = s => `<div class="dpc-f">${s}</div>`;
const ex = s => `<div class="dpc-ex"><span class="dpc-ex-tag">Example</span> ${s}</div>`;
const note = s => `<div class="dpc-note">${s}</div>`;

// ── Sections. Each: id, title, lead, m (module), terms (glossary), items [k, html]. ──
export function sections() {
  const { naive, ma, wma, ses, holt, hwAdd: ha, hwMult: hm, diff, acc, holdout, rolling, bestFit, lag, fva, hier, cons, fence, strat, obj, cls } = EX;
  return [
    {
      id: 'baselines', title: 'Baselines', m: 'dp-naive', lead: 'The benchmarks every model and every human step must beat.',
      terms: ['Naïve Forecast', 'Moving Average'],
      items: [
        ['Naïve', f('F<sub>t+1</sub> = A<sub>t</sub> &nbsp;·&nbsp; seasonal: F<sub>t+1</sub> = A<sub>t+1−m</sub>') + ex(`Actuals ${list(naive.y)} → next = <b>${naive.f}</b>.`)],
        ['Moving average (k)', f('F<sub>t+1</sub> = (A<sub>t</sub> + … + A<sub>t−k+1</sub>) / k') + ex(`k = ${ma.k} on ${list(ma.y)} → (120 + 110 + 130) / 3 = <b>${ma.f}</b>.`) + note('Bigger k = smoother but later to react; no trend, no season.')],
        ['Weighted MA', f('F<sub>t+1</sub> = Σ w<sub>i</sub>·A<sub>t−i</sub>, &nbsp;Σ w<sub>i</sub> = 1, newest heaviest') + ex(`Weights ${wma.w.slice().reverse().join(' / ')} (newest first): 0.5·130 + 0.3·110 + 0.2·120 = 65 + 33 + 24 = <b>${wma.f}</b>.`)],
      ],
    },
    {
      id: 'smoothing', title: 'Exponential smoothing', m: 'dp-ses', lead: 'Level, trend and season updated every period. α, β, γ ∈ [0, 1]: high = reactive, low = stable.',
      terms: ['Single Exponential Smoothing (SES)', 'Smoothing Constant (α, β, γ)', 'Holt (Double Exponential Smoothing)'],
      items: [
        ['SES (level)', f('ℓ<sub>t</sub> = α·A<sub>t</sub> + (1−α)·ℓ<sub>t−1</sub> &nbsp;·&nbsp; F<sub>t+h</sub> = ℓ<sub>t</sub>') + ex(`α = ${ses.alpha}, ℓ = ${ses.level}, actual ${ses.y} → 0.3·120 + 0.7·100 = 36 + 70 = <b>${ses.next}</b>.`) + note('Weight on an observation k periods old = α(1−α)<sup>k</sup>.')],
        ['Holt (level + trend)', f('ℓ<sub>t</sub> = α·A<sub>t</sub> + (1−α)(ℓ<sub>t−1</sub> + b<sub>t−1</sub>)<br>b<sub>t</sub> = β(ℓ<sub>t</sub> − ℓ<sub>t−1</sub>) + (1−β)·b<sub>t−1</sub><br>F<sub>t+h</sub> = ℓ<sub>t</sub> + h·b<sub>t</sub>') +
          ex(`α = ${holt.alpha}, β = ${holt.beta}; ℓ = ${holt.level}, b = ${holt.trend}, actual ${holt.y[2]} → ℓ = 0.5·125 + 0.5·120 = <b>${n(holt.newLevel, 1)}</b>; b = 0.3·12.5 + 0.7·10 = <b>${n(holt.newTrend, 2)}</b>; F<sub>+1</sub> = <b>${n(holt.f1, 2)}</b>, F<sub>+2</sub> = <b>${n(holt.f2, 1)}</b>.`) + note('Straight-line extrapolation: watch long horizons.')],
      ],
    },
    {
      id: 'hw', title: 'Holt–Winters (season m)', m: 'dp-holt-winters', lead: 'Additive when the seasonal swing is a fixed number of units; multiplicative when it scales with the level.',
      terms: ['Holt–Winters (Triple Exponential Smoothing)', 'Additive vs Multiplicative Seasonality', 'Seasonal Index'],
      items: [
        ['Additive', f('F<sub>t</sub> = ℓ<sub>t−1</sub> + b<sub>t−1</sub> + s<sub>t−m</sub><br>ℓ<sub>t</sub> = α(A<sub>t</sub> − s<sub>t−m</sub>) + (1−α)(ℓ<sub>t−1</sub> + b<sub>t−1</sub>)<br>b<sub>t</sub> = β(ℓ<sub>t</sub> − ℓ<sub>t−1</sub>) + (1−β)b<sub>t−1</sub><br>s<sub>t</sub> = γ(A<sub>t</sub> − ℓ<sub>t</sub>) + (1−γ)s<sub>t−m</sub>') +
          ex(`α ${ha.alpha}, β ${ha.beta}, γ ${ha.gamma}; ℓ ${ha.level}, b ${ha.trend}, s ${'+' + ha.s}, actual ${ha.y}. F = 200 + 5 + 30 = <b>${ha.fitted}</b>; ℓ = 0.4·220 + 0.6·205 = <b>${ha.newLevel}</b>; b = 0.2·11 + 0.8·5 = <b>${ha.newTrend}</b>; s = 0.3·39 + 0.7·30 = <b>${ha.newS}</b>.`)],
        ['Multiplicative', f('F<sub>t</sub> = (ℓ<sub>t−1</sub> + b<sub>t−1</sub>)·s<sub>t−m</sub><br>ℓ<sub>t</sub> = α(A<sub>t</sub> / s<sub>t−m</sub>) + (1−α)(ℓ<sub>t−1</sub> + b<sub>t−1</sub>)<br>b<sub>t</sub> as additive<br>s<sub>t</sub> = γ(A<sub>t</sub> / ℓ<sub>t</sub>) + (1−γ)s<sub>t−m</sub>') +
          ex(`Same inputs, s = ×${hm.s}. F = 205 × 1.15 = <b>${n(hm.fitted, 2)}</b>; ℓ = 0.4·(250 / 1.15) + 0.6·205 = 86.96 + 123 = <b>${n(hm.newLevel, 2)}</b>; b = 0.2·9.96 + 0.8·5 = <b>${n(hm.newTrend, 2)}</b>; s = 0.3·(250 / 209.96) + 0.7·1.15 = <b>${n(hm.newS, 3)}</b>.`) + note('Start-up needs two full seasons. Additive indices sum ≈ 0; multiplicative average ≈ 1.')],
      ],
    },
    {
      id: 'arima', title: 'ARIMA & stationarity', m: 'dp-arima', lead: 'Difference until stationary, then model the differences from their own past.',
      terms: ['Stationarity', 'Differencing', 'Autocorrelation (ACF)', 'ARIMA'],
      items: [
        ['Differencing', f('∇y<sub>t</sub> = y<sub>t</sub> − y<sub>t−1</sub> &nbsp;·&nbsp; seasonal: y<sub>t</sub> − y<sub>t−m</sub>') + ex(`${list(diff.y)} → d = 1: <b>${list(diff.d1)}</b> (still rising) → d = 2: <b>${list(diff.d2)}</b> (flat).`)],
        ['ARIMA(p, d, q)', f('p = AR lags of the differenced series · d = differences · q = MA lags of past errors') + note('Rules of thumb: one difference removes a linear trend; a slowly decaying ACF says “difference again”; a spike at lag 12 says “season”.')],
      ],
    },
    {
      id: 'accuracy', title: 'Accuracy metrics', m: 'dp-accuracy', lead: 'Error e = F − A, so positive = over-forecast. State your convention before quoting bias.',
      terms: ['Forecast Error', 'MAPE', 'WMAPE', 'Bias', 'Tracking Signal'],
      items: [
        ['Definitions', f('MAD = Σ|e| / n &nbsp;·&nbsp; MAPE = (1/n)·Σ|e|/A<br>WMAPE = Σ|e| / ΣA &nbsp;·&nbsp; Bias = Σe / ΣA<br>RMSE = √(Σe² / n) &nbsp;·&nbsp; TS = Σe / MAD<br>Accuracy = max(0, 1 − WMAPE)')],
        ['Worked', ex(`A = ${list(acc.A)}, F = ${list(acc.F)} → e = +10, −10, 0, +15 (Σ|e| = 35, Σe = 15, ΣA = 350).<br>MAD = 35/4 = <b>${acc.mad}</b> · MAPE = (10 + 12.5 + 0 + 30)/4 % = <b>${p(acc.mape)}</b> · WMAPE = 35/350 = <b>${p(acc.wmape)}</b> · Bias = 15/350 = <b>${sp(acc.bias)}</b> · RMSE = √(425/4) = <b>${acc.rmse}</b> · TS = 15/8.75 = <b>${acc.ts}</b> · Accuracy <b>${p(acc.accuracy, 0)}</b>.`) +
          note('MAPE > WMAPE here because the small month (A = 50) has the largest % miss. MAPE is undefined at A = 0.')],
        ['Rules of thumb', `<ul class="dpc-ul"><li>Report <b>WMAPE + bias</b> together: one measures size, the other direction.</li><li>|TS| drifting past <b>≈ 4</b> → systematic bias; re-fit or investigate (general practice).</li><li>Compare MAD/RMSE only within one item; use WMAPE across items.</li><li>Intermittent items: score cumulative error over the lead time, not period WMAPE — forecasting zero looks “accurate” period by period.</li></ul>`],
      ],
    },
    {
      id: 'backtest', title: 'Backtesting & best fit', m: 'dp-backtesting', lead: 'Score models on history they did not see, then pick per series.',
      terms: ['Backtesting', 'Holdout', 'Rolling-Origin Evaluation', 'Best-Fit Selection', 'Ensemble Forecast'],
      items: [
        ['Holdout', f('train = y[0 … n−h) · test = last h · score(test, forecast)') + ex(`Naïve on ${list(holdout.y)} with h = ${holdout.h}: train ends at 100 → forecast ${holdout.f}, ${holdout.f}, ${holdout.f} vs 110, 95, 105 → Σ|e| = 20, ΣA = 310 → WMAPE <b>${p(holdout.wmape, 2)}</b>.`)],
        ['Rolling origin', f('for each cut c in the last k origins: train y[0 … c), forecast h, collect (A, F); score all pairs pooled') + ex(`${list(rolling.y)}, ${rolling.origins} origins, h = ${rolling.h}, naïve: F = ${list(rolling.forecasts)} vs A = ${list(rolling.actuals)} → Σ|e| = 17, ΣA = 353 → WMAPE <b>${p(rolling.wmape, 2)}</b>.`)],
        ['Best-fit rule', f('winner = argmin<sub>model ∈ segment candidates</sub> backtest error') + ex(`${Object.entries(bestFit.scores).map(([k, v]) => `${k} ${p(v)}`).join(' · ')} → <b>${bestFit.winner}</b>. Top-3 ensemble of ${list(bestFit.top)} = <b>${bestFit.ensemble}</b>.`) + note('Prefer the simpler model when the gap is within noise, and re-select on a schedule, not every cycle (general practice).')],
      ],
    },
    {
      id: 'lag', title: 'Lag accuracy & FVA', m: 'dp-lag-accuracy', lead: 'Measure at the lag the decision needs; keep every process step only if it adds value.',
      terms: ['Forecast Lag', 'Forecast Waterfall', 'Forecast Value Added (FVA)'],
      items: [
        ['Lag', f('lag = target period − forecast cycle + 1 &nbsp;(lag 1 = made the period before)') + ex(`Target actual ${lag.actual}. Lag 3: ${lag.byLag[3]} (APE <b>${p(lag.ape[3])}</b>) · lag 2: ${lag.byLag[2]} (<b>${p(lag.ape[2])}</b>) · lag 1: ${lag.byLag[1]} (<b>${p(lag.ape[1])}</b>).`) + note('Score at the lag = supply lead time (3-month lead time → lag 3), not lag 1.')],
        ['FVA', f('FVA<sub>step</sub> = WMAPE<sub>previous step</sub> − WMAPE<sub>step</sub> &nbsp;(> 0 = adds value)') +
          ex(`ΣA = ${n(fva.actual)}. ${fva.steps.map(([k, v], i) => `${k} ${n(v)} → ${p(fva.wmape[i], 0)}${i ? ` (FVA <b>${fva.fva[i] > 0 ? '+' : '−'}${n(Math.abs(fva.fva[i]) * 100)} pts</b>)` : ''}`).join(' · ')}.`) + note('Here the sales override destroys value; consensus recovers it. Always include naïve as step 0.')],
      ],
    },
    {
      id: 'hier', title: 'Hierarchy & mix %', m: 'dp-top-down-bottom-up', lead: 'Forecast where the signal is, then split and roll up.',
      terms: ['Top-Down Forecasting', 'Bottom-Up Forecasting', 'Middle-Out Forecasting', 'Mix % (Split Ratio)', 'Reconciliation'],
      items: [
        ['Mix % & top-down', f('share<sub>i</sub> = Σ history<sub>i</sub> / Σ history<sub>group</sub> (over a window) &nbsp;·&nbsp; F<sub>i</sub> = share<sub>i</sub> × F<sub>parent</sub>') +
          ex(`History ${Object.entries(hier.hist).map(([k, v]) => `${k} ${v}`).join(', ')} (Σ 1,200) → mix ${Object.values(hier.shares).map(v => p(v, 0)).join(' / ')}. Family forecast ${n(hier.family)} → <b>${Object.values(hier.td).join(' / ')}</b>.`)],
        ['Bottom-up & reconcile', f('F<sub>parent</sub> = Σ F<sub>i</sub> &nbsp;·&nbsp; reconciled F<sub>i</sub> = F<sub>i</sub> × F<sub>parent</sub> / Σ F<sub>j</sub>') +
          ex(`Item forecasts ${Object.values(hier.bu).join(' + ')} = <b>${n(hier.buSum)}</b>. To honour a family number of ${n(hier.family)}: × 1000/1020 → <b>${Object.values(hier.rec).map(v => n(v, 1)).join(' / ')}</b>.`)],
        ['Which level?', `<ul class="dpc-ul"><li><b>Top-down</b>: stable totals, children share one pattern.</li><li><b>Bottom-up</b>: leaves are big and behave differently.</li><li><b>Middle-out</b>: the usual compromise — forecast at a level with signal (e.g. item × location), split down, sum up.</li><li>Short mix window reacts to change; long window is steadier.</li></ul>`],
      ],
    },
    {
      id: 'consensus', title: 'Consensus', m: 'dp-consensus', lead: 'One number from several views — weighted by policy or by track record.',
      terms: ['Consensus Forecast', 'Weighted Consensus', 'Forecast Override'],
      items: [
        ['Weighted consensus', f('F = Σ w<sub>k</sub>·F<sub>k</sub>, &nbsp;Σ w<sub>k</sub> = 1') + ex(`Stat ${n(cons.streams.stat)} × ${cons.w.stat} + sales ${n(cons.streams.sales)} × ${cons.w.sales} + marketing ${n(cons.streams.marketing)} × ${cons.w.marketing} = 500 + 360 + 220 = <b>${n(cons.f)}</b>.`)],
        ['Accuracy weights', f('w<sub>k</sub> ∝ 1 / WMAPE<sub>k</sub>') + ex(`Past WMAPE ${Object.values(cons.accWmape).map(v => p(v, 0)).join(' / ')} → 1/e = 10 / 5 / 4 (Σ 19) → w = <b>${Object.values(cons.accW).map(v => n(v, 3)).join(' / ')}</b>.`) + note('Overrides earn their place only through positive FVA.')],
      ],
    },
    {
      id: 'fence', title: 'Time fences', m: 'dp-time-fence', lead: 'How much the near-term plan may still move.',
      terms: ['Time Fence', 'Rolling Forecast', 'Unconstrained vs Constrained Forecast'],
      items: [
        ['Rule', f('t < frozen → keep previous · frozen ≤ t < slush → clamp to previous × (1 ± tol) · t ≥ slush → accept') + note('Set the frozen fence at least as long as the replenishment or production lead time (general practice).')],
        ['Worked', ex(`Frozen ${fence.frozen}, slushy to ${fence.slush}, ±${p(fence.tolerance, 0)}. Previous ${list(fence.previous)}, proposed ${list(fence.proposed)} → plan <b>${list(fence.plan)}</b>.`)],
      ],
    },
    {
      id: 'ml', title: 'ML strategies & objectives', m: 'dp-cml-strategy', lead: 'How a multi-step forecast is produced, and which loss fits the data.',
      terms: ['Direct Strategy', 'Recursive Strategy', 'Hybrid Strategy', 'Tweedie Loss / Variance Power', 'Feature Engineering'],
      items: [
        ['Direct · recursive · hybrid', f('Direct: one model per step h (uses lags ≥ h)<br>Recursive: one 1-step model, predictions fed back as lags<br>Hybrid(C): direct to step C, then the step-C model recursively') +
          ex(`H = ${strat.H}, C = ${strat.C}: models trained = direct <b>${strat.models.direct}</b>, recursive <b>${strat.models.recursive}</b>, hybrid <b>${strat.models.hybrid}</b>.`) + note('Recursive compounds its own errors; direct needs more models and more data per step.')],
        ['Objective guidance', `<table class="dpc-t"><tr><th>Data</th><th>Objective</th></tr><tr><td>Continuous, high volume, symmetric errors</td><td>Squared error (normal)</td></tr><tr><td>Counts, variance ≈ mean</td><td>Poisson (Tweedie power 1)</td></tr><tr><td>Many zeros + positive sizes</td><td>Tweedie, power 1–2 (closer to 1 for sparser data)</td></tr></table>`],
        ['Same miss, different loss', ex(`Miss of 2 units, Tweedie power ${obj.rho}. Small series (A ${obj.small.y}, F ${obj.small.mu}): squared ${obj.small.se}, Poisson deviance <b>${n(obj.small.poisson, 3)}</b>, Tweedie <b>${n(obj.small.tweedie, 3)}</b>. Large series (A ${obj.large.y}, F ${obj.large.mu}): squared ${obj.large.se}, Poisson <b>${n(obj.large.poisson, 3)}</b>, Tweedie <b>${n(obj.large.tweedie, 4)}</b>.`) +
          note('Squared error treats both the same; log-link losses expect variance to grow with the mean, so they judge the miss relative to the level.')],
      ],
    },
    {
      id: 'cml', title: 'CML parameters (o9)', m: 'dp-ml-basics', lead: 'The CML set-up per forecast iteration, with the defaults the Product Guide states (paraphrased). "—" = no default stated.',
      terms: ['Model Horizon (CML)', 'Slice Recommender', 'Tweedie Loss / Variance Power', 'Hybrid Strategy'],
      items: [
        ...[['Algorithm & trees', g => g.startsWith('Algorithm')], ['Strategy, horizon & slicing', g => g === 'Model' || g === 'Features'], ['Drivers & explainability', g => g === 'Drivers' || g === 'Explainability']].map(([k, keep]) =>
          [k, `<table class="dpc-t"><tr><th>Parameter</th><th>Default</th><th>Options</th></tr>${CML_PARAMS.filter(x => keep(x.group)).map(x => `<tr><td>${x.name}</td><td>${x.def}</td><td>${x.range}</td></tr>`).join('')}</table>`]),
        ['Model Horizon rule', f('Model Horizon must divide the ML Forecast Period · direct models = period ÷ Model Horizon') +
          ex(`Period 104 → valid values ${modelHorizonOptions(104).join(', ')}. Model Horizon 4 → <b>${directModels(104, 4)}</b> models instead of ${directModels(104, 1)}.`)],
        ['Ground rules', note('Changed by data scientists in a test environment; one-time set-up reviewed every 6–12 months. No validation in the UI — repository checks show only in the logs. Refresh the CML parameters after changing the slice level.')],
      ],
    },
    {
      id: 'classes', title: 'Demand classes', m: 'dp-segmentation', lead: 'ADI = periods / non-zero periods; CV² = (sd / mean)² of the non-zero sizes. Cut-offs 1.32 and 0.49 are general practice (not course material).',
      terms: ['Demand Class (ADI / CV²)', 'ABC / XYZ Segmentation', 'Croston’s Method'],
      items: [
        ['Quadrants', `<table class="dpc-t"><tr><th></th><th>CV² &lt; 0.49</th><th>CV² ≥ 0.49</th></tr><tr><th>ADI &lt; 1.32</th><td><b>Smooth</b> — smoothing / ML</td><td><b>Erratic</b> — smoothing with care, ML</td></tr><tr><th>ADI ≥ 1.32</th><td><b>Intermittent</b> — Croston</td><td><b>Lumpy</b> — Croston, aggregate, Tweedie</td></tr></table>`],
        ['Worked', ex(['smooth', 'intermittent', 'lumpy'].map(k => `${list(cls[k].y)} → ADI ${cls[k].adi}, CV² ${n(cls[k].cv2, 3)} → <b>${cls[k].cls}</b>`).join('<br>')) + note('CV² uses the sample standard deviation of the non-zero sizes.')],
      ],
    },
  ];
}

// ── Glossary links ──
const TERM = Object.fromEntries(DP_TERMS.map(x => [x.t, x]));
/** Terms a section references that are missing from the glossary (should be none). */
export const missingTerms = () => sections().flatMap(s => s.terms.filter(t => !TERM[t]));

function renderSection(s) {
  const chips = s.terms.filter(t => TERM[t]).map(t => `<button type="button" class="dpc-chip" data-term="${esc(t)}">📖 ${esc(strip(t))}</button>`).join('');
  const search = (s.title + ' ' + s.lead + ' ' + s.items.flat().join(' ') + ' ' + s.terms.join(' ')).replace(/<[^>]+>/g, ' ').toLowerCase();
  return `
    <section class="dpc-section" id="dpc-${s.id}" data-search="${esc(search)}">
      <div class="section-header"><div class="section-title">${s.title}</div><div class="section-desc">${s.lead}</div></div>
      ${s.items.map(([k, v]) => `<div class="dpc-item"><div class="dpc-k">${k}</div>${v}</div>`).join('')}
      <div class="dpc-terms">${chips}<a class="dpc-mod" href="#${s.m}">Module →</a></div>
      <div class="dpc-def" hidden></div>
    </section>`;
}

export function mount(container) {
  const secs = sections();
  container.innerHTML = `
    <div class="module-page dpc">
      <div class="module-hero">
        <div class="module-tag">REFERENCE · DEMAND PLANNING</div>
        <h1 class="module-title">Cheat Sheet</h1>
        <p class="module-subtitle">The formulas and rules of thumb of demand planning on one page — smoothing updates, accuracy metrics, backtesting, mix %, consensus, time fences, ML strategies and demand classes — each with a worked example whose numbers are checked against the engine. Filter it, tap a 📖 term for its glossary definition, or print it.</p>
      </div>
      <div class="scroll-content">
        <div class="dpc-bar">
          <input class="nav-filter" id="dpc-q" type="search" placeholder="Filter the sheet… (e.g. WMAPE, Tweedie, mix)" aria-label="Filter the cheat sheet" />
          <button type="button" class="dpc-btn" id="dpc-print">🖨 Print</button>
          <a class="dpc-btn" href="#dp-glossary">📖 Full glossary</a>
        </div>
        <div class="dpc-toc" aria-label="Sections">${secs.map(s => `<button type="button" class="dpc-jump" data-jump="dpc-${s.id}">${s.title}</button>`).join('')}</div>
        <div class="dpc-empty" hidden>Nothing matches — clear the filter.</div>
        <div class="dpc-grid">${secs.map(renderSection).join('')}</div>
        <p class="dpc-foot">Engine conventions: error = forecast − actual; SES starts at ℓ₀ = y₀, Holt at b₀ = y₁ − y₀, Holt–Winters from the first two seasons. The engine is this tool’s teaching implementation, not o9’s forecasting code.</p>
      </div>
    </div>
    <style>
      .dpc-bar { display:flex; flex-wrap:wrap; gap:10px; align-items:center; margin-bottom:12px; }
      .dpc-bar .nav-filter { flex:1 1 240px; max-width:440px; margin:0; }
      .dpc-btn { font:inherit; font-size:13px; padding:6px 12px; border:1px solid var(--border); background:var(--bg2); color:var(--text2); border-radius:8px; cursor:pointer; text-decoration:none; }
      .dpc-btn:hover, .dpc-jump:hover, .dpc-chip:hover { border-color:var(--accent); color:var(--text); }
      .dpc-toc { display:flex; flex-wrap:wrap; gap:6px; margin-bottom:16px; }
      .dpc-jump { font:inherit; font-size:12px; padding:4px 10px; border:1px solid var(--border); background:transparent; color:var(--text2); border-radius:999px; cursor:pointer; }
      .dpc-grid { display:grid; grid-template-columns:repeat(auto-fill, minmax(min(100%, 380px), 1fr)); gap:18px 22px; align-items:start; }
      .dpc-section { background:var(--bg2); border:1px solid var(--border); border-radius:12px; padding:14px 16px; break-inside:avoid; min-width:0; }
      .dpc-section .section-header { margin:0 0 8px; }
      .dpc-item { margin:10px 0; }
      .dpc-k { font-size:13px; font-weight:700; color:var(--text); margin-bottom:4px; }
      .dpc-f { font-family:ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size:12.5px; line-height:1.7; color:var(--text); background:rgba(127,127,127,.10); border-left:3px solid var(--accent); border-radius:6px; padding:6px 10px; overflow-wrap:anywhere; }
      .dpc-f sub, .dpc-f sup { font-size:.75em; }
      .dpc-ex { font-size:12.5px; line-height:1.6; color:var(--text2); margin-top:6px; overflow-wrap:anywhere; }
      .dpc-ex b { color:var(--text); }
      .dpc-ex-tag { display:inline-block; font-size:10px; font-weight:700; letter-spacing:.04em; text-transform:uppercase; color:var(--green); border:1px solid var(--green); border-radius:4px; padding:0 5px; margin-right:4px; }
      .dpc-note { font-size:12px; color:var(--text3); margin-top:5px; line-height:1.5; }
      .dpc-ul { margin:4px 0 0 18px; padding:0; font-size:12.5px; color:var(--text2); line-height:1.6; }
      .dpc-ul b { color:var(--text); }
      .dpc-t { width:100%; border-collapse:collapse; font-size:12px; color:var(--text2); }
      .dpc-t th, .dpc-t td { border:1px solid var(--border); padding:4px 6px; text-align:left; vertical-align:top; }
      .dpc-t th { color:var(--text); font-weight:650; }
      .dpc-terms { display:flex; flex-wrap:wrap; gap:6px; align-items:center; margin-top:10px; padding-top:10px; border-top:1px dashed var(--border); }
      .dpc-chip { font:inherit; font-size:11.5px; padding:3px 8px; border:1px solid var(--border); background:transparent; color:var(--text2); border-radius:999px; cursor:pointer; }
      .dpc-chip.on { background:var(--accent-lo); color:var(--text); border-color:var(--accent); }
      .dpc-mod { margin-left:auto; font-size:12px; color:var(--accent-text); text-decoration:none; }
      .dpc-def { margin-top:8px; font-size:12.5px; line-height:1.55; color:var(--text2); background:var(--accent-lo); border-radius:8px; padding:8px 10px; }
      .dpc-def b { color:var(--text); }
      .dpc-def a { color:var(--accent-text); }
      .dpc-empty { color:var(--text2); padding:12px 0; }
      .dpc-foot { font-size:12px; color:var(--text3); margin-top:18px; }
      @media print {
        .dpc-bar, .dpc-toc, .dpc-terms, .dpc-def { display:none !important; }
        .dpc-grid { grid-template-columns:1fr 1fr; gap:10px; }
        .dpc-section { background:#fff; border-color:#bbb; color:#000; }
        .dpc-f { background:#f3f3f3; color:#000; }
        .dpc-k, .dpc-ex b, .dpc-t th { color:#000; }
        .dpc-ex, .dpc-note, .dpc-ul, .dpc-t { color:#222; }
      }
    </style>`;

  const $ = s => container.querySelector(s);
  const q = $('#dpc-q'), empty = $('.dpc-empty');
  const onInput = () => {
    const needle = q.value.trim().toLowerCase();
    let shown = 0;
    container.querySelectorAll('.dpc-section').forEach(sec => {
      sec.hidden = !!needle && !sec.dataset.search.includes(needle);
      if (!sec.hidden) shown++;
    });
    empty.hidden = shown > 0;
  };
  const onClick = e => {
    const b = e.target.closest('button');
    if (!b || !container.contains(b)) return;
    if (b.id === 'dpc-print') { if (typeof window.print === 'function') window.print(); return; }
    if (b.dataset.jump) { container.querySelector('#' + b.dataset.jump)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
    if (b.dataset.term) {
      const sec = b.closest('.dpc-section'), box = sec.querySelector('.dpc-def'), x = TERM[b.dataset.term];
      const open = b.classList.contains('on');
      sec.querySelectorAll('.dpc-chip').forEach(c => c.classList.remove('on'));
      if (open || !x) { box.hidden = true; return; }
      b.classList.add('on');
      box.innerHTML = `<b>${x.t}</b> — ${x.d} <a href="#${x.m}">Learn it →</a>`;
      box.hidden = false;
    }
  };
  q.addEventListener('input', onInput);
  container.addEventListener('click', onClick);
  return () => container.removeEventListener('click', onClick);
}
