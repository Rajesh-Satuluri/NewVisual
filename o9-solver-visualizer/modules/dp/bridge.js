// dp/bridge.js — Playground page "Demand → Supply Bridge".
//
// The editable, experiment-driven version of the lesson module
// modules/dp/to-supply.js ("From Forecast to Solver"). It reuses that module's
// mapping unchanged (MAP, SPLIT_A, supplyUnits, bridge): the Demand engine's
// consensus forecast (sim/dp-engine.js runForecast, via getRun) is converted to
// Supply units, edited here (scale %, add / move units, promo uplift), and the
// months you choose are sent — one 15-working-day window each — to the Supply
// engine (sim/scs-engine.js solveNetwork on sim/networks.js WORKED). The plan
// comes back as KPIs, a demand-status table with the engine's root causes, a
// Gantt and a capacity view (components/plan-viz.js), and shortages painted
// back onto the forecast chart.
//
// Honesty: the two teaching engines model different items and time grains; the
// mapping is illustrative (CITY-BIKE → Bike A, E-BIKE → Bike B, one month →
// 15 working days). Every month is solved from the worked example's starting
// stock, with no carry-over between months. Not o9 data, not o9's integration.
import { solveNetwork } from '../../sim/scs-engine.js';
import { deriveState, drawGantt, drawCapacity, demandColor, VIZ } from '../../components/plan-viz.js';
import { clear, drawLineChart, drawLegend, canvasPoint, DPV } from '../../components/dp-viz.js';
import { MAP, SPLIT_A, supplyUnits, bridge, solveBridge, DEFAULT_MONTH } from './to-supply.js';
import { getRun, C } from './shared.js';

const ITEMS = ['A', 'B'];
const ITEM_COLOR = { A: C.teal, B: C.violet };
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const r1 = x => +x.toFixed(1);

// ── Pure state + edit functions (tested in sim/dp/page-bridge.test.mjs) ─────
// state = { scale: %, promo: { A: {month: %}, B: {...} }, add: { A: {month: units}, B: {...} }, months: [month idx] }
export function initialState() {
  return { scale: 100, promo: { A: {}, B: {} }, add: { A: {}, B: {} }, months: [DEFAULT_MONTH] };
}
const copy = s => ({ scale: s.scale, promo: { A: { ...s.promo.A }, B: { ...s.promo.B } }, add: { A: { ...s.add.A }, B: { ...s.add.B } }, months: [...s.months] });

/** Scale the whole forecast (both items, every month) to `pct` % of the consensus. */
export function setScale(state, pct) { const s = copy(state); s.scale = pct; return s; }
/** Promo uplift of `pct` % on one item in one month (0 removes it). */
export function setPromo(state, item, month, pct) {
  const s = copy(state);
  if (pct) s.promo[item][month] = pct; else delete s.promo[item][month];
  return s;
}
/** Add (or, with a negative number, remove) Supply units on one item in one month. */
export function addUnits(state, item, month, units) {
  const s = copy(state);
  const v = (s.add[item][month] || 0) + units;
  if (v) s.add[item][month] = v; else delete s.add[item][month];
  return s;
}
/** Move units of one item from one month to another (demand shaping). Never moves more than
 *  the month holds in the edited forecast `series` (if given), so the total is preserved. */
export function shiftUnits(state, item, from, to, units, series = null) {
  if (from === to || units <= 0) return copy(state);
  const q = series ? Math.min(units, Math.max(0, Math.floor(series[item][from]))) : units;
  return addUnits(addUnits(state, item, from, -q), item, to, q);
}
/** Add a month to, or remove it from, the months sent to Supply (at least one stays). */
export function toggleMonth(state, month) {
  const s = copy(state);
  if (s.months.includes(month)) { if (s.months.length > 1) s.months = s.months.filter(m => m !== month); }
  else s.months = [...s.months, month].sort((a, b) => a - b);
  return s;
}
export function isEdited(state) {
  return state.scale !== 100 || ITEMS.some(k => Object.keys(state.promo[k]).length || Object.keys(state.add[k]).length);
}

/** The consensus forecast in Supply units, per item — the module's mapping (supplyUnits). */
export function baseUnits(run = getRun()) {
  const u = supplyUnits(run);
  return { A: u.A.consensus, B: u.B.consensus, scale: { A: u.A.scale, B: u.B.scale } };
}
/** Apply the edits: v × scale × (1 + promo) + added units, floored at zero. */
export function editForecast(base, state) {
  const out = {};
  for (const k of ITEMS) {
    out[k] = base[k].map((v, m) => {
      if (state.scale === 100 && !state.promo[k][m] && !state.add[k][m]) return v;
      return Math.max(0, v * state.scale / 100 * (1 + (state.promo[k][m] || 0) / 100) + (state.add[k][m] || 0));
    });
  }
  return out;
}

// A run-shaped object whose consensus is the edited series (back in Demand units), so the
// module's own bridge() builds the demand records. Unedited months keep the engine's value.
function editedRun(run, series) {
  const u = supplyUnits(run);
  const item = Object.entries(MAP).map(([k, m]) => {
    const it = run.levels.item.find(x => x.key === m.dp);
    return { key: m.dp, forecast: it.forecast, consensus: it.consensus.map((c, i) => series[k][i] === u[k].consensus[i] ? c : series[k][i] / u[k].scale) };
  });
  return { levels: { item } };
}

const PLAN_CACHE = new Map();
function solveFor(network, F) {
  const key = `${F.A}|${F.B}`;   // bridge() output depends only on the rounded forecasts
  if (!PLAN_CACHE.has(key)) PLAN_CACHE.set(key, solveNetwork(network));
  return PLAN_CACHE.get(key);
}

/** Sum KPIs of several plans exactly the way the Supply engine computes them for one plan. */
export function aggregateKpi(list) {
  const s = f => list.reduce((a, k) => a + k[f], 0);
  const total = s('demandQty'), onTime = s('onTime'), late = s('late'), short = s('short');
  const pct = x => (total ? +((100 * x) / total).toFixed(1) : 100);
  return { demandQty: total, onTime, late, short, onTimePct: pct(onTime), fillPct: pct(onTime + late) };
}

/** "Send to Supply": build each chosen month's demand records with the module's bridge and solve. */
export function sendToSupply(state, run = getRun()) {
  const series = editForecast(baseUnits(run), state);
  const er = editedRun(run, series);
  const months = state.months.map(m => {
    const b = bridge(m, 'consensus', er);
    const plan = solveFor(b.network, b.F);
    const byItem = k => {
      const d = plan.delivery.filter(x => x.item === MAP[k].node && x.kind === 'customer');
      const s = f => d.reduce((a, x) => a + x[f], 0);
      return { demand: s('qty'), onTime: s('onTime'), late: s('late'), short: s('short') };
    };
    return { month: m, label: run.labels[run.history + m], ...b, plan, kpi: plan.meta.kpi, item: { A: byItem('A'), B: byItem('B') } };
  });
  return { series, months, kpi: aggregateKpi(months.map(x => x.kpi)) };
}

/** Root-cause rows for the forecast records (ids starting with F) of one month's plan. */
export const forecastRca = mr => mr.plan.rca.filter(r => r.demand.startsWith('F'));
const causes = mr => [...new Set(forecastRca(mr).map(r => `${r.problemType}@${r.at}`))];

// ── Guided experiments: each changes ONE thing from the initial state ────────
const M = DEFAULT_MONTH, APR = DEFAULT_MONTH + 1;
const lab = m => getRun().labels[getRun().history + m];
const del = (mr, id) => mr.plan.delivery.find(d => d.demand === id);
const rca = (mr, id) => mr.plan.rca.find(d => d.demand === id);

export const EXPERIMENTS = [
  {
    id: 'promo', label: `Promo +20% on Bike A in ${lab(M)}`,
    apply: s => setPromo(s, 'A', M, 20),
    facts: (res, base) => {
      const e = res.months[0], b = base.months[0];
      return {
        fBase: b.F.A, f: e.F.A, shortBase: base.kpi.short, short: res.kpi.short, otBase: base.kpi.onTimePct, ot: res.kpi.onTimePct,
        aOnTimeBase: b.item.A.onTime, aOnTime: e.item.A.onTime, uplift: e.F.A - b.F.A,
        fa1: rca(e, 'FA-1'), fa2: rca(e, 'FA-2'), baseCauses: causes(b), causes: causes(e),
      };
    },
    why: f => `The promo lifts Bike A from ${f.fBase} to ${f.f} units (+${f.uplift}). Short units go from ${f.shortBase} to ${f.short} — a rise larger than the uplift itself — and on time falls from ${f.otBase}% to ${f.ot}%. Bike A even ships fewer units on time than before (${f.aOnTime} vs ${f.aOnTimeBase}): FA-1, planned first, now runs into the assembly line (${f.fa1.problemType} at ${f.fa1.at}, ${f.fa1.qtyLate} late), and FA-2, planned after it, gets what is left before it runs out of wheels (${f.fa2.problemType} at ${f.fa2.at}). Two constraints bind instead of one — a promo needs a supply conversation before it is promised.`,
  },
  {
    id: 'cut', label: 'Cut the whole forecast 10%',
    apply: s => setScale(s, 90),
    facts: (res, base) => {
      const e = res.months[0];
      return {
        forecastShortLate: forecastRca(e).length, d4: rca(e, 'D4'), d4Short: del(e, 'D4').short,
        otBase: base.kpi.onTimePct, ot: res.kpi.onTimePct, shortBase: base.kpi.short, short: res.kpi.short,
        demandBase: base.kpi.demandQty, demand: res.kpi.demandQty,
      };
    },
    why: f => `Every forecast record is now on time — the only short demand left is the rush order D4 (${f.d4Short} units, ${f.d4.problemType} at ${f.d4.at}): it is due on day 3, inside its lead time, so no forecast edit can fix it — that is a time-fence question. Counter-intuitive: on time rises only from ${f.otBase}% to ${f.ot}%, because the same ${f.d4Short} short units are now a larger share of a smaller total (${f.demand} instead of ${f.demandBase} units).`,
  },
  {
    id: 'apr', label: `Also send ${lab(APR)} to Supply`,
    apply: s => toggleMonth(s, APR),
    facts: (res, base) => {
      const m = res.months.find(x => x.month === M), a = res.months.find(x => x.month === APR);
      return {
        fA: a.F.A, aprShort: a.kpi.short, aprLate: a.kpi.late, aprOt: a.kpi.onTimePct, marShort: m.kpi.short,
        aprCauses: causes(a), marCauses: causes(m), short: res.kpi.short, ot: res.kpi.onTimePct, otBase: base.kpi.onTimePct,
      };
    },
    why: f => `${lab(APR)} is a different month: Bike A climbs to ${f.fA} units and the plan is ${f.aprOt}% on time with ${f.aprLate} late and ${f.aprShort} short. Every forecast root cause there is ${f.aprCauses.join(', ')} — the assembly line, not the wheels that limit ${lab(M)} (${f.marCauses.join(', ')}). Across both months ${f.short} units are short (${f.marShort} + ${f.aprShort}) and on time is ${f.ot}%, against ${f.otBase}% for ${lab(M)} alone. Different months, different bottlenecks — read the root cause per month before arguing about the forecast. (The KPI cards below show no change: they compare with the unedited forecast for the same months, and this experiment changed which months are planned, not the forecast.)`,
  },
  {
    id: 'dealB', label: `Bike B deal +40 in ${lab(M)}`,
    apply: s => addUnits(s, 'B', M, 40),
    facts: (res, base) => {
      const e = res.months[0], b = base.months[0];
      const order = e.plan.meta.demandOrder;
      return {
        fb1Base: del(b, 'FB-1').qty, fb1: del(e, 'FB-1'), fb1Rca: rca(e, 'FB-1'), aBase: b.item.A, a: e.item.A,
        fa1First: order.indexOf('FA-1') < order.indexOf('FB-1'), short: res.kpi.short, shortBase: base.kpi.short,
      };
    },
    why: f => `FB-1 grows from ${f.fb1Base} to ${f.fb1.qty} units. It has the same priority as FA-1 but a later due date (d11 vs d10), so the solver plans it after FA-1; by then the assembly line is full on the days FB-1 needs: ${f.fb1.late} units late (${f.fb1Rca.problemType} at ${f.fb1Rca.at}). Bike A's delivery is unchanged (${f.a.onTime} on time, ${f.a.short} short) and total short stays ${f.short}. Order-by-order planning decides who pays for extra demand — here the deal carries its own lateness.`,
  },
];

export function runExperiment(id, run = getRun()) {
  const e = EXPERIMENTS.find(x => x.id === id);
  const base = sendToSupply(initialState(), run), res = sendToSupply(e.apply(initialState()), run);
  return { e, base, res, facts: e.facts(res, base) };
}

/** Every engine number the page's text quotes. */
export function FACTS(run = getRun()) {
  const b = baseUnits(run), base = sendToSupply(initialState(), run);
  const exp = {};
  for (const e of EXPERIMENTS) exp[e.id] = runExperiment(e.id, run).facts;
  return {
    scaleA: b.scale.A, scaleB: b.scale.B, monthLabel: lab(M), splitA: SPLIT_A,
    base: base.kpi, baseF: base.months[0].F, module: solveBridge(M, 'consensus', run).kpi, experiments: exp,
  };
}

const LEVER = {
  LeadTimePlanBeforeCurrent: 'Inside the lead time — not a forecast issue: date, stock policy, time fence.',
  CapacityShort: 'Line full — shape demand into a quieter month, overtime, or build ahead.',
  MaterialShort: 'Component runs out — expedite, re-allocate by priority, or shape demand.',
};

// ── Page ────────────────────────────────────────────────────────────────────
export function mount(container) {
  const run = getRun();
  const base = baseUnits(run);
  const months = run.labels.slice(run.history, run.history + run.horizon);
  const opt = (v, l, sel) => `<option value="${v}"${sel ? ' selected' : ''}>${esc(l)}</option>`;

  container.innerHTML = `
  <div class="module-page br">
    <div class="module-hero">
      <div class="module-tag">PLAYGROUND · DEMAND PLANNING</div>
      <h1 class="module-title">Demand → Supply Bridge</h1>
      <p class="module-subtitle">Edit the consensus forecast like a demand planner — scale it, add a promo, move units between months — then send it to the Supply solver and read the plan that comes back: what ships on time, what is late or short, and which constraint is to blame. Shortages are painted back onto the forecast.</p>
    </div>
    <div class="scroll-content">
      <style>
        .br-note{background:var(--bg2);border:1px solid var(--border);border-left:3px solid var(--accent);border-radius:10px;padding:10px 14px;font-size:13px;color:var(--text2);margin-bottom:14px;line-height:1.5}
        .br-note b{color:var(--text)}
        .br a{color:var(--accent-text);text-decoration:underline;text-underline-offset:2px}
        .br h3.br-h{font-size:15px;margin:18px 0 8px;color:var(--text)}
        .br h3.br-h small{font-weight:400;color:var(--text3);font-size:12px;margin-left:6px}
        .br-grid{display:grid;grid-template-columns:290px minmax(0,1fr);gap:14px;align-items:start}
        @media (max-width:980px){.br-grid{grid-template-columns:1fr}}
        .br-panel{background:var(--bg2);border:1px solid var(--border);border-radius:12px;padding:10px 12px;font-size:13px;color:var(--text2)}
        .br-panel h4{margin:12px 0 6px;font-size:11px;letter-spacing:.05em;text-transform:uppercase;color:var(--text3)}
        .br-panel h4:first-child{margin-top:0}
        .br-row{display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin:5px 0}
        .br-row label{display:flex;align-items:center;gap:6px}
        .br-row input[type=range]{flex:1;min-width:110px}
        .br-row select,.br-row input[type=number]{background:var(--bg);color:var(--text);border:1px solid var(--border);border-radius:6px;padding:3px 6px}
        .br-row input[type=number]{width:64px}
        .br-val{min-width:44px;text-align:right;color:var(--text);font-weight:600}
        .br-chips{display:flex;flex-wrap:wrap;gap:4px}
        .br-chip{border:1px solid var(--border);background:var(--bg);color:var(--text2);border-radius:999px;padding:3px 8px;font-size:11px;cursor:pointer}
        .br-chip.on{background:var(--accent-lo);border-color:var(--accent);color:var(--text);font-weight:600}
        .br-chip.focus{outline:2px solid var(--accent)}
        .br-send{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin:10px 0 4px}
        .br-primary{background:var(--accent)!important;color:#fff!important;border-color:var(--accent)!important;font-weight:600}
        .br-stale{font-size:12px;color:var(--text3)}
        .br-stale.on{color:var(--red);font-weight:600}
        .br-status{font-size:12px;color:var(--text3);margin:4px 2px 0;min-height:16px}
        .br-edits{font-size:12px;color:var(--text2);margin-top:6px}
        .br-edits span{display:inline-block;background:var(--bg2);border:1px solid var(--border);border-radius:6px;padding:1px 6px;margin:2px 4px 2px 0}
        .br-exp{display:flex;flex-wrap:wrap;gap:6px;margin:6px 0 8px}
        .br-why{background:var(--accent-lo);border-radius:10px;padding:8px 12px;font-size:13px;color:var(--text);margin-bottom:10px;line-height:1.5}
        .br-kpis{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;margin-bottom:10px}
        @media (max-width:600px){.br-kpis{grid-template-columns:repeat(2,minmax(0,1fr))}}
        .br-kpi{background:var(--bg2);border:1px solid var(--border);border-radius:10px;padding:8px 10px;font-size:12px;color:var(--text3)}
        .br-kpi b{display:block;font-size:17px;color:var(--text)}
        .br-up{color:var(--green)} .br-down{color:var(--red)} .br-same{color:var(--text3)}
        .br-tw{overflow-x:auto;margin-bottom:12px}
        .br-table{width:100%;border-collapse:collapse;font-size:12.5px}
        .br-table th,.br-table td{border-bottom:1px solid var(--border);padding:5px 6px;text-align:left;color:var(--text2);white-space:nowrap}
        .br-table td.wrap{white-space:normal;min-width:180px}
        .br-table th{color:var(--text3);font-weight:600;font-size:11.5px}
        .br-table tr.hot td{background:var(--accent-lo)}
        .br-tag{display:inline-block;border-radius:5px;padding:0 6px;font-size:11px;font-weight:600}
        .br-ok{background:rgba(16,185,129,.18);color:var(--green)} .br-late{background:rgba(251,191,36,.2);color:#B7791F} .br-short{background:rgba(248,113,113,.18);color:var(--red)}
        .br-cv{display:grid;grid-template-columns:1fr;gap:8px}
      </style>

      <div class="br-note">
        <b>Two engines, one illustrative bridge.</b> The Demand engine forecasts bike <em>families by month</em> (CITY-BIKE, E-BIKE …); the Supply engine plans a two-bike plant over <em>15 working days</em>. They model different items, so the mapping is illustrative — exactly the one the lesson <a href="#dp-to-supply">From Forecast to Solver</a> documents: CITY-BIKE → Bike A (1 Demand unit = <span id="br-sa"></span> Supply units), E-BIKE → Bike B (<span id="br-sb"></span>), one month → one 15-day Supply window, booked orders D1, D2, D4 consume the forecast and the rest goes as forecast records FA-1 (${Math.round(SPLIT_A * 100)}%, d10), FA-2 (d12), FB-1 (d11). Each month you send is solved on its own from the same starting stock (no carry-over). The plan itself is real output of the Supply engine — not o9 data and not o9's integration.
      </div>

      <h3 class="br-h">1 · Edit the consensus forecast <small>Supply units · click a month on the chart to edit it</small></h3>
      <div class="br-grid">
        <div class="br-panel">
          <h4>Whole forecast</h4>
          <div class="br-row"><label for="br-scale">Scale</label><input type="range" id="br-scale" min="70" max="130" step="5" value="100"><span class="br-val" id="br-scale-v">100%</span></div>
          <h4>One month</h4>
          <div class="br-row"><label>Item <select id="br-item">${opt('A', 'Bike A ← CITY-BIKE', true)}${opt('B', 'Bike B ← E-BIKE')}</select></label></div>
          <div class="br-row"><label>Month <select id="br-month">${months.map((l, i) => opt(i, l, i === M)).join('')}</select></label></div>
          <div class="br-row"><label for="br-promo">Promo uplift</label><input type="range" id="br-promo" min="0" max="50" step="5" value="0"><span class="br-val" id="br-promo-v">0%</span></div>
          <div class="br-row"><label>Units <input type="number" id="br-units" min="0" step="5" value="20"></label><button class="ctrl-btn" id="br-add">+ Add</button><button class="ctrl-btn" id="br-sub">− Remove</button></div>
          <div class="br-row"><label>Move them to <select id="br-to">${months.map((l, i) => opt(i, l, i === M - 1)).join('')}</select></label><button class="ctrl-btn" id="br-move">Move</button></div>
          <h4>Months sent to Supply</h4>
          <div class="br-chips" id="br-feed">${months.map((l, i) => `<button class="br-chip" data-m="${i}">${esc(l.slice(0, 3))}</button>`).join('')}</div>
        </div>
        <div>
          <div class="canvas-wrap" style="margin:0"><canvas id="br-fc" width="820" height="336" style="width:100%"></canvas></div>
          <div class="br-status" id="br-hover"></div>
          <div class="br-edits" id="br-edits"></div>
        </div>
      </div>
      <div class="br-send"><button class="ctrl-btn br-primary" id="br-go">Send to Supply ▶</button><span class="br-stale" id="br-stale"></span></div>

      <h3 class="br-h">Guided experiments <small>each changes one thing from the starting point</small></h3>
      <div class="br-exp" id="br-exp">${EXPERIMENTS.map((e, i) => `<button class="ctrl-btn" data-e="${i}">${esc(e.label)}</button>`).join('')}<button class="ctrl-btn" id="br-reset">↺ Reset</button></div>
      <div class="br-why" id="br-why"></div>

      <h3 class="br-h">2 · The plan coming back <small>vs the unedited consensus for the same months</small></h3>
      <div class="br-kpis" id="br-kpis"></div>
      <div class="br-tw"><table class="br-table" id="br-mtab"></table></div>
      <div class="br-row" id="br-insp-row" style="font-size:13px;color:var(--text2)">Inspect month: <span class="br-chips" id="br-insp"></span></div>
      <div class="br-tw"><table class="br-table" id="br-dtab"></table></div>
      <div class="br-cv">
        <div class="canvas-wrap" style="margin:0"><canvas id="br-g" width="800" height="300" style="width:100%"></canvas></div>
        <div class="canvas-wrap" style="margin:0"><canvas id="br-c" width="800" height="110" style="width:100%"></canvas></div>
      </div>

      <div class="canvas-explainer" style="margin-top:16px">
        <h3>What you're watching</h3>
        <p>The top chart is the Demand engine's consensus forecast for the next 12 months, converted to Supply units (dashed = as published, solid = your edit). The shaded months are the ones you send. After a send, each of them carries one grey bar per item (the units sent: orders plus net forecast) with a red cap for the units short and an amber band for the units late, and the month's on-time % at the top — the supply response, painted where the demand planner looks. The tables and the two plan views below show the plan of the month you inspect: every demand record, how much of it ships on time, late or not at all, and the root cause the Supply engine's RCA reports.</p>
        <p><strong>Why it matters.</strong> A forecast difference only matters if it changes what supply can do. In quiet months almost any edit is absorbed; near the line's capacity a few percent decides whether forecast records ship. Read the root cause before arguing about the number: <em>CapacityShort</em> points to shaping demand or adding capacity, <em>MaterialShort</em> to allocation and expediting, and <em>LeadTimePlanBeforeCurrent</em> (the rush order D4) is not a forecast problem at all — see <a href="#dp-time-fence">Time Fences &amp; Capacity</a>. The unconstrained forecast stays as it is; the constrained view is what goes back to the <a href="#dp-consensus">consensus</a> and <a href="#dp-dsi">demand–supply integration</a> review.</p>
        <p><strong>Go deeper.</strong> Mapping and forecast consumption: <a href="#dp-to-supply">From Forecast to Solver</a>. The solver's side: <a href="#replay">Solver Replay</a> (step through the plan), <a href="#rca">Root Cause Analysis</a> (problem types), <a href="#what-if">What-If Lab</a> (change capacity, lead times, priorities instead of the forecast).</p>
      </div>
    </div>
  </div>`;

  const $ = s => container.querySelector(s);
  $('#br-sa').textContent = base.scale.A.toFixed(3);
  $('#br-sb').textContent = base.scale.B.toFixed(3);
  const fc = $('#br-fc'), fctx = fc.getContext('2d');
  let state = initialState(), item = 'A', month = M, sent = null, sentState = null, baseRes = null, insp = M, focus = null, hover = null, geo = null, alive = true;
  const DEFAULT_WHY = 'Pick an experiment, or edit the forecast on the left and press <strong>Send to Supply</strong>. The plan below is the unedited consensus for the shaded month.';

  const series = () => editForecast(base, state);

  function drawForecast() {
    const ed = series();
    clear(fctx);
    drawLegend(fctx, 60, 14, [
      { label: 'Bike A ← CITY-BIKE', color: C.teal }, { label: 'Bike B ← E-BIKE', color: C.violet },
      { label: 'as published', color: DPV.muted, dash: [4, 3] }, { label: 'your edit', color: DPV.muted },
      { label: 'short', color: VIZ.short, kind: 'box' }, { label: 'late', color: VIZ.late, kind: 'box' },
    ], { gap: 12 });
    const markers = [];
    for (const k of ITEMS) {
      for (const m of Object.keys(state.promo[k])) markers.push({ t: +m, v: ed[k][+m], color: DPV.promo, shape: 'tri' });
      for (const m of Object.keys(state.add[k])) markers.push({ t: +m, v: ed[k][+m], color: ITEM_COLOR[k], shape: 'ring' });
    }
    const box = { x: 60, y: 34, w: 740, h: 236 };
    geo = drawLineChart(fctx, box, {
      labels: months,
      series: [
        { values: base.A, color: C.teal, dash: [4, 3], width: 1.3 }, { values: ed.A, color: C.teal, width: 2.2, dots: true },
        { values: base.B, color: C.violet, dash: [4, 3], width: 1.3 }, { values: ed.B, color: C.violet, width: 2.2, dots: true },
      ],
      windows: state.months.map(m => ({ from: m, to: m, color: DPV.text, alpha: 0.1 })),
      markers, cursor: hover ?? month, yMin: 0, yLabel: 'Supply units / month', labelEvery: 1,
    });
    // edit-month marker
    fctx.save();
    fctx.fillStyle = DPV.warn; fctx.font = 'bold 9px system-ui'; fctx.textAlign = 'center'; fctx.textBaseline = 'top';
    fctx.fillText('editing', geo.xOf(month), box.y + box.h + 18);
    // supply response painted back (from the last send)
    if (sent) {
      for (const mr of sent.months) {
        const x0 = geo.xOf(mr.month);
        ITEMS.forEach((k, j) => {
          const it = mr.item[k], x = x0 + (j ? 4 : -10);
          const yTop = geo.yOf(it.demand), yS = geo.yOf(it.demand - it.short), yL = geo.yOf(it.demand - it.short - it.late);
          fctx.fillStyle = DPV.text; fctx.globalAlpha = 0.25; fctx.fillRect(x, yTop, 6, geo.yOf(0) - yTop); fctx.globalAlpha = 1;
          if (it.short) { fctx.fillStyle = VIZ.short; fctx.fillRect(x, yTop, 6, Math.max(2, yS - yTop)); }
          if (it.late) { fctx.fillStyle = VIZ.late; fctx.fillRect(x, yS, 6, Math.max(2, yL - yS)); }
        });
        fctx.fillStyle = mr.kpi.short || mr.kpi.late ? VIZ.short : VIZ.demand;
        fctx.font = 'bold 9px system-ui'; fctx.textAlign = 'center'; fctx.textBaseline = 'top';
        fctx.fillText(`${mr.kpi.onTimePct}%`, x0, box.y + 3);
      }
      fctx.fillStyle = DPV.muted; fctx.font = '9px system-ui'; fctx.textAlign = 'left'; fctx.textBaseline = 'top';
      fctx.fillText('Grey bars = units sent per item (left Bike A, right Bike B: orders + net forecast), red/amber caps = short/late; % at the top = on time in that month\'s plan (last send).', box.x, box.y + box.h + 34);
    }
    fctx.restore();
    // hover read-out
    const t = hover ?? month;
    const mr = sent?.months.find(x => x.month === t);
    const dp = k => (ed[k][t] / base.scale[k]).toFixed(0);
    $('#br-hover').textContent = `${months[t]} · Bike A ${Math.round(ed.A[t])} (published ${Math.round(base.A[t])}, = ${dp('A')} CITY-BIKE) · Bike B ${Math.round(ed.B[t])} (published ${Math.round(base.B[t])}, = ${dp('B')} E-BIKE)` +
      (mr ? ` · plan: ${mr.kpi.onTimePct}% on time, ${mr.kpi.late} late, ${mr.kpi.short} short` : state.months.includes(t) ? ' · press Send to Supply' : ' · not sent to Supply');
  }

  function editsText() {
    const parts = [];
    if (state.scale !== 100) parts.push(`Scale ${state.scale}%`);
    for (const k of ITEMS) {
      for (const [m, p] of Object.entries(state.promo[k])) parts.push(`${MAP[k].label} ${months[m]}: promo +${p}%`);
      for (const [m, u] of Object.entries(state.add[k])) parts.push(`${MAP[k].label} ${months[m]}: ${u > 0 ? '+' : ''}${Math.round(u)} units`);
    }
    $('#br-edits').innerHTML = parts.length ? 'Edits: ' + parts.map(p => `<span>${esc(p)}</span>`).join('') : 'No edits — this is the consensus forecast as published.';
  }

  function syncControls() {
    $('#br-scale').value = state.scale; $('#br-scale-v').textContent = `${state.scale}%`;
    $('#br-item').value = item; $('#br-month').value = month;
    const p = state.promo[item][month] || 0;
    $('#br-promo').value = p; $('#br-promo-v').textContent = `${p}%`;
    container.querySelectorAll('#br-feed .br-chip').forEach(b => b.classList.toggle('on', state.months.includes(+b.dataset.m)));
    const stale = !sentState || JSON.stringify(sentState) !== JSON.stringify(state);
    $('#br-stale').textContent = stale ? '● Forecast changed — not sent yet' : 'Plan below is up to date with this forecast.';
    $('#br-stale').classList.toggle('on', stale);
    editsText();
    drawForecast();
  }
  const edit = (s, why = 'Custom edit — press <strong>Send to Supply</strong> to see the plan.') => { state = s; $('#br-why').innerHTML = why; syncControls(); };

  function delta(a, b, goodUp, unit = '') {
    const d = r1(b - a);
    if (!d) return '<span class="br-same">no change</span>';
    return `<span class="${(goodUp ? d > 0 : d < 0) ? 'br-up' : 'br-down'}">${d > 0 ? '+' : ''}${d}${unit}</span>`;
  }

  function send() {
    sent = sendToSupply(state, run);
    sentState = JSON.parse(JSON.stringify(state));
    baseRes = sendToSupply({ ...initialState(), months: [...state.months] }, run);
    if (!state.months.includes(insp)) insp = state.months[0];
    const a = baseRes.kpi, b = sent.kpi;
    $('#br-kpis').innerHTML = [
      ['On time', `${a.onTimePct}% → ${b.onTimePct}%`, delta(a.onTimePct, b.onTimePct, true, ' pts')],
      ['Fill rate (on time + late)', `${a.fillPct}% → ${b.fillPct}%`, delta(a.fillPct, b.fillPct, true, ' pts')],
      ['Late units', `${a.late} → ${b.late}`, delta(a.late, b.late, false)],
      ['Short units', `${a.short} → ${b.short}`, delta(a.short, b.short, false)],
    ].map(([k, v, d]) => `<div class="br-kpi">${k}<b>${v}</b>${d}</div>`).join('');
    $('#br-mtab').innerHTML = `<tr><th>Month</th><th>Bike A sent</th><th>Bike B sent</th><th>On time</th><th>Late</th><th>Short</th><th>Forecast root causes</th></tr>` +
      sent.months.map((mr, i) => {
        const br = baseRes.months[i];
        const moved = mr.kpi.short !== br.kpi.short || mr.kpi.late !== br.kpi.late || mr.F.A !== br.F.A || mr.F.B !== br.F.B;
        return `<tr class="${moved ? 'hot' : ''}"><td><strong>${esc(mr.label)}</strong></td><td>${br.F.A} → ${mr.F.A}</td><td>${br.F.B} → ${mr.F.B}</td><td>${br.kpi.onTimePct}% → ${mr.kpi.onTimePct}%</td><td>${br.kpi.late} → ${mr.kpi.late}</td><td>${br.kpi.short} → ${mr.kpi.short}</td><td>${causes(mr).map(esc).join(', ') || '<span class="br-up">none</span>'}</td></tr>`;
      }).join('');
    $('#br-insp').innerHTML = sent.months.map(mr => `<button class="br-chip${mr.month === insp ? ' on' : ''}" data-i="${mr.month}">${esc(mr.label)}</button>`).join('');
    container.querySelectorAll('#br-insp [data-i]').forEach(bt => bt.addEventListener('click', () => { insp = +bt.dataset.i; focus = null; renderPlan(); container.querySelectorAll('#br-insp [data-i]').forEach(x => x.classList.toggle('on', +x.dataset.i === insp)); }));
    syncControls();
    renderPlan();
  }

  function renderPlan() {
    const mr = sent.months.find(x => x.month === insp);
    const br = baseRes.months.find(x => x.month === insp);
    const tag = (n, cls, w) => n ? `<span class="br-tag ${cls}">${n} ${w}</span> ` : '';
    const rows = mr.network.demands.map(d => {
      const x = mr.plan.delivery.find(q => q.demand === d.id), r = mr.plan.rca.find(q => q.demand === d.id);
      const was = br.plan.delivery.find(q => q.demand === d.id);
      return `<tr data-d="${esc(d.id)}" class="${focus === d.id ? 'hot' : ''}"><td><span style="display:inline-block;width:8px;height:8px;border-radius:2px;background:${demandColor(d.id, mr.plan.meta.demandOrder)};margin-right:5px"></span><strong>${esc(d.id)}</strong></td>
        <td>${d.id.startsWith('F') ? 'forecast' : 'order'}</td><td>${MAP.A.node === d.item ? 'Bike A' : 'Bike B'}</td><td>${d.qty}${was && was.qty !== d.qty ? ` <span class="br-same">(was ${was.qty})</span>` : !was ? ' <span class="br-same">(new)</span>' : ''}</td><td>d${d.dueDay}</td><td>${d.priority}</td>
        <td>${tag(x.onTime, 'br-ok', 'on time')}${tag(x.late, 'br-late', 'late')}${tag(x.short, 'br-short', 'short')}</td>
        <td class="wrap">${r ? `<span style="color:var(--red)">${esc(r.problemType)}</span> at ${esc(r.at)}${r.suggestedDate ? `, available d${r.suggestedDate}` : ''} — <span class="br-same">${esc(LEVER[r.problemType] || '')}</span>` : '<span class="br-up">—</span>'}</td></tr>`;
    }).join('');
    $('#br-dtab').innerHTML = `<tr><th>Demand</th><th>Type</th><th>Item</th><th>Qty</th><th>Due</th><th>Prio</th><th>Delivery</th><th>Root cause (Supply engine RCA) · lever</th></tr>${rows}`;
    container.querySelectorAll('#br-dtab tr[data-d]').forEach(tr => {
      tr.addEventListener('mouseenter', () => { focus = tr.dataset.d; drawPlan(mr); container.querySelectorAll('#br-dtab tr[data-d]').forEach(x => x.classList.toggle('hot', x.dataset.d === focus)); });
      tr.addEventListener('mouseleave', () => { focus = null; drawPlan(mr); tr.classList.remove('hot'); });
    });
    drawPlan(mr);
  }

  function drawPlan(mr) {
    const g = $('#br-g'), gctx = g.getContext('2d');
    gctx.fillStyle = VIZ.bg; gctx.fillRect(0, 0, g.width, g.height);
    const s = deriveState(mr.network, mr.plan);
    drawGantt(gctx, { x: 10, y: 8, w: 780, h: g.height - 12 }, s.cal, s.flows, s.order, { focus, lanes: mr.network.lanes.map(l => l.id).filter(id => mr.plan.flow.some(f => f.source === id)) });
    gctx.fillStyle = VIZ.active; gctx.font = '700 11px system-ui'; gctx.textAlign = 'right'; gctx.fillText(`${mr.label} · hover a demand row to highlight its orders`, 790, 19);
    const c = $('#br-c'), cctx = c.getContext('2d');
    cctx.fillStyle = VIZ.bg; cctx.fillRect(0, 0, c.width, c.height);
    drawCapacity(cctx, { x: 10, y: 6, w: 780, h: 100 }, s.cal, mr.network.resources, s.capUsed);
    cctx.fillStyle = VIZ.muted; cctx.font = '9px system-ui'; cctx.textAlign = 'right'; cctx.fillText('red = full, amber ≥ 75%', 790, 17);
  }

  // ── events ──
  $('#br-scale').addEventListener('input', e => edit(setScale(state, +e.target.value)));
  $('#br-item').addEventListener('change', e => { item = e.target.value; syncControls(); });
  $('#br-month').addEventListener('change', e => { month = +e.target.value; syncControls(); });
  $('#br-promo').addEventListener('input', e => edit(setPromo(state, item, month, +e.target.value)));
  const units = () => Math.max(0, Math.round(+$('#br-units').value || 0));
  $('#br-add').addEventListener('click', () => edit(addUnits(state, item, month, units())));
  $('#br-sub').addEventListener('click', () => edit(addUnits(state, item, month, -Math.min(units(), Math.floor(series()[item][month])))));
  $('#br-move').addEventListener('click', () => edit(shiftUnits(state, item, month, +$('#br-to').value, units(), series())));
  container.querySelectorAll('#br-feed .br-chip').forEach(b => b.addEventListener('click', () => edit(toggleMonth(state, +b.dataset.m))));
  $('#br-go').addEventListener('click', () => { send(); $('#br-why').innerHTML = isEdited(state) ? 'Sent. Compare with the unedited consensus for the same months below.' : DEFAULT_WHY; });
  container.querySelectorAll('#br-exp [data-e]').forEach(b => b.addEventListener('click', () => {
    const e = EXPERIMENTS[+b.dataset.e];
    state = e.apply(initialState());
    item = 'A'; month = M; insp = e.id === 'apr' ? APR : M; focus = null;
    send();
    const f = e.facts(sent, sendToSupply(initialState(), run));   // claims are vs the starting point, as tested
    $('#br-why').innerHTML = `<strong>${esc(e.label)}.</strong> ${esc(e.why(f))}`;
  }));
  $('#br-reset').addEventListener('click', () => { state = initialState(); item = 'A'; month = M; insp = M; focus = null; send(); $('#br-why').innerHTML = DEFAULT_WHY; });
  fc.addEventListener('mousemove', e => { if (!geo) return; const p = canvasPoint(fc, e); const t = p.x >= geo.box.x - 10 && p.x <= geo.box.x + geo.box.w + 10 ? geo.tAt(p.x) : null; if (t !== hover) { hover = t; drawForecast(); } });
  fc.addEventListener('mouseleave', () => { hover = null; drawForecast(); });
  fc.addEventListener('click', e => {
    if (!geo) return;
    const p = canvasPoint(fc, e);
    if (p.x < geo.box.x - 10 || p.x > geo.box.x + geo.box.w + 10) return;
    month = geo.tAt(p.x);
    if (sent && sent.months.some(x => x.month === month) && insp !== month) { insp = month; focus = null; container.querySelectorAll('#br-insp [data-i]').forEach(x => x.classList.toggle('on', +x.dataset.i === insp)); renderPlan(); }
    syncControls();
  });

  $('#br-why').innerHTML = DEFAULT_WHY;
  send();
  return () => { alive = false; };
}
