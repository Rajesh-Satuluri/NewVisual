// dp/to-supply.js — From Forecast to Solver (Demand–Supply Integration).
// Canvas: the bridge between the two teaching engines of this tool. The
// Demand engine's forecast (sim/dp-engine.js runForecast, item level) for one
// month of the horizon is turned into independent demand records for the
// Supply engine's worked network (sim/networks.js WORKED), solved with
// sim/scs-engine.js solveNetwork, and drawn with components/plan-viz.js
// (drawGantt). Statistical, consensus and a +20% upside forecast are solved
// side by side, so you see how the supply plan, shortages and root causes
// move with the forecast.
//
// THE MAPPING (an illustrative bridge — the two engines have different item
// sets and time grains; nothing here is o9 data):
//   items     Bike A (FG-A@DC) ← CITY-BIKE (all locations and channels)
//             Bike B (FG-B@DC) ← E-BIKE    (all locations)
//   units     one scale factor per item, fixed for the whole horizon, chosen so
//             that an AVERAGE month of the statistical forecast equals the
//             worked example's monthly demand: Bike A 210 (= D1 80 + D3 70 +
//             D5 60), Bike B 100 (orders D2 40 + D4 30, plus 30 of forecast)
//   time      the chosen forecast month is the Supply calendar's 15 working days
//   orders    booked orders D1, D2, D4 stay as they are (firm demand) and
//             CONSUME the forecast: net forecast = max(0, forecast − orders)
//   records   Bike A net forecast → FA-1 (54%, due d10, priority 3) and FA-2
//             (46%, due d12, priority 4) — the slots of D3 and D5 in the
//             worked example; Bike B net forecast → FB-1 (due d11, priority 3)
import { createModuleShell, createIQSection } from '../../components/module-shell.js';
import { clear, drawLineChart, drawGroupedBars, drawLegend, canvasPoint, DPV, fmt, pct } from '../../components/dp-viz.js';
import { solveNetwork } from '../../sim/scs-engine.js';
import { WORKED } from '../../sim/networks.js';
import { deriveState, drawGantt, demandColor, VIZ } from '../../components/plan-viz.js';
import { getRun, C, cards, table, section, prose, scroll, canvasBlock, explainer, slider, select, button } from './shared.js';

export const MAP = {
  A: { node: 'FG-A@DC', dp: 'CITY-BIKE', label: 'Bike A', target: 210, orders: ['D1'] },
  B: { node: 'FG-B@DC', dp: 'E-BIKE', label: 'Bike B', target: 100, orders: ['D2', 'D4'] },
};
export const SPLIT_A = 0.54;
export const SCENARIOS = [
  { value: 'stat', label: 'Statistical forecast' },
  { value: 'consensus', label: 'Consensus forecast' },
  { value: 'upside', label: 'Upside: consensus +20%' },
];
const SC_SHORT = { stat: 'Statistical', consensus: 'Consensus', upside: '+20% upside' };
const ORDERS = WORKED.demands.filter(d => ['D1', 'D2', 'D4'].includes(d.id));
const clone = o => JSON.parse(JSON.stringify(o));
const mean = a => a.reduce((x, y) => x + y, 0) / a.length;

/** Monthly forecast in Supply units for one item and scenario (whole horizon). */
export function supplyUnits(run = getRun()) {
  const out = {};
  for (const [k, m] of Object.entries(MAP)) {
    const it = run.levels.item.find(x => x.key === m.dp);
    const scale = m.target / mean(it.forecast);
    out[k] = { scale, stat: it.forecast.map(v => v * scale), consensus: it.consensus.map(v => v * scale), upside: it.consensus.map(v => v * scale * 1.2) };
  }
  return out;
}

/** Build the Supply network for one month and scenario: booked orders + net forecast records. */
export function bridge(month, scenario, run = getRun()) {
  const u = supplyUnits(run);
  const F = { A: Math.round(u.A[scenario][month]), B: Math.round(u.B[scenario][month]) };
  const booked = k => ORDERS.filter(d => MAP[k].orders.includes(d.id)).reduce((a, d) => a + d.qty, 0);
  const net = { A: Math.max(0, F.A - booked('A')), B: Math.max(0, F.B - booked('B')) };
  const a1 = Math.round(net.A * SPLIT_A);
  const records = [
    { id: 'FA-1', item: MAP.A.node, qty: a1, dueDay: 10, priority: 3, label: 'Bike A forecast (1st part)' },
    { id: 'FA-2', item: MAP.A.node, qty: net.A - a1, dueDay: 12, priority: 4, label: 'Bike A forecast (2nd part)' },
    { id: 'FB-1', item: MAP.B.node, qty: net.B, dueDay: 11, priority: 3, label: 'Bike B forecast' },
  ].filter(r => r.qty > 0);
  const network = clone(WORKED);
  network.demands = [...clone(ORDERS), ...records];
  return { F, booked: { A: booked('A'), B: booked('B') }, net, records, network };
}

const CACHE = new Map();
/** Solve one month and scenario; cached. */
export function solveBridge(month, scenario, run = getRun()) {
  const key = `${month}|${scenario}`;
  if (!CACHE.has(key)) {
    const b = bridge(month, scenario, run);
    const plan = solveNetwork(b.network);
    const byItem = k => {
      const d = plan.delivery.filter(x => x.item === MAP[k].node && x.kind === 'customer');
      const s = f => d.reduce((a, x) => a + x[f], 0);
      return { demand: s('qty'), onTime: s('onTime'), late: s('late'), short: s('short') };
    };
    CACHE.set(key, { ...b, plan, kpi: plan.meta.kpi, item: { A: byItem('A'), B: byItem('B') } });
  }
  return CACHE.get(key);
}

export const DEFAULT_MONTH = 2;   // Mar Y4: the month where the upside tips the plan over

export function FACTS(run = getRun()) {
  const u = supplyUnits(run);
  const s = sc => solveBridge(DEFAULT_MONTH, sc, run);
  const st = s('stat'), co = s('consensus'), up = s('upside');
  const peak = u.A.consensus.indexOf(Math.max(...u.A.consensus));
  const pk = solveBridge(peak, 'consensus', run);
  const quiet = solveBridge(0, 'consensus', run);
  const types = p => [...new Set(p.rca.filter(r => r.demand.startsWith('F')).map(r => r.problemType))];
  return {
    scaleA: u.A.scale, scaleB: u.B.scale, avgStatA: mean(u.A.stat), avgStatB: mean(u.B.stat),
    monthLabel: run.labels[run.history + DEFAULT_MONTH],
    stat: { F: st.F, net: st.net, kpi: st.kpi, types: types(st.plan) },
    consensus: { F: co.F, net: co.net, kpi: co.kpi, types: types(co.plan) },
    upside: { F: up.F, net: up.net, kpi: up.kpi, types: types(up.plan) },
    peakLabel: run.labels[run.history + peak], peak: { F: pk.F, kpi: pk.kpi, types: types(pk.plan) },
    quiet: { F: quiet.F, kpi: quiet.kpi, types: types(quiet.plan) },
    d4: st.plan.rca.find(r => r.demand === 'D4'),
  };
}

export const IQ = [
  { q: 'How does a published demand forecast become input to a supply plan?',
    a: `<p><strong>The released consensus forecast is converted into independent demand records for the supply planner: item, location, quantity, due date and priority. Booked customer orders consume the forecast in the same period, so demand is not counted twice, and the supply solver then plans everything against materials, capacity and lead times.</strong></p>
<ol>
<li><strong>Release:</strong> at an agreed level and lag.</li>
<li><strong>Convert to demand records:</strong> item, location, quantity, due date (the forecast bucket spread into dates) and priority.</li>
<li><strong>Consume with orders:</strong> net forecast = forecast − booked orders, floored at zero.</li>
<li><strong>Prioritise:</strong> orders usually above forecast; forecast for strategic customers or promotions can rank above base forecast; safety stock as its own, lowest-priority demand (general practice).</li>
<li><strong>Plan:</strong> the supply solver plans all demands against constraints.</li>
</ol>
<p><strong>Example (this module, a teaching bridge into the Supply engine, Mar Y4):</strong> the statistical forecast sends <strong>171</strong> units of Bike A and <strong>93</strong> of Bike B. Booked orders consume them: Bike A has order D1 for 80, so the net forecast is 171 − 80 = <strong>91</strong>; Bike B has D2 for 40 and D4 for 30, so 93 − 70 = <strong>23</strong>.</p>
<p><strong>Key takeaway:</strong> forecast consumption by orders, and priority by demand type; sending both forecast and orders unconsumed double-counts demand.</p>`,
    tip: 'Say "forecast consumption" and "priority from demand type": those are the two things interviewers probe.' },
  { q: 'The supply plan shows shortages against the consensus forecast. What goes back to the demand side?',
    a: `<p><strong>The supply response: for each item, location and period, what can be delivered on time, late (with a suggested date) or not at all, and the root cause: material short, capacity short, or inside the lead time. Demand planning uses it to build a constrained view and to bring options to the reconciliation review, while keeping the unconstrained forecast so lost demand stays visible.</strong></p>
<ul>
<li><strong>What comes back:</strong> on time, late and short quantities, suggested dates, and root causes.</li>
<li><strong>The three problem types:</strong> material short, capacity short, and lead time (the demand falls inside the lead time, so it cannot be made in time).</li>
<li><strong>Options for reconciliation:</strong> shape demand into periods with capacity, change priorities or allocation, accept lost sales, or ask supply to add capacity or expedite materials.</li>
<li><strong>Keep the unconstrained forecast:</strong> the course's DSI demand review produces an unconstrained consensus; constraining happens in reconciliation, visibly.</li>
</ul>
<p><strong>Example (this module):</strong></p>
<ul>
<li><strong>Mar Y4, consensus:</strong> <strong>87.1%</strong> on time, <strong>35</strong> units short, root cause material short.</li>
<li><strong>The rush order D4:</strong> short in every scenario, with lead time as the cause at ASSY-B: it is due on day 3, inside its lead time. That is a time-fence problem, not a forecast problem.</li>
<li><strong>Jul Y4, the peak:</strong> the consensus sends 339 units of Bike A, and the plan is only <strong>47.5%</strong> on time with <strong>199</strong> short, all capacity short: a DSI conversation (build ahead, shape demand), not a forecasting one.</li>
</ul>
<p><strong>Key takeaway:</strong> keep the unconstrained forecast; constrain in a separate, visible step, and name the three problem types.</p>`,
    tip: 'Keep the unconstrained forecast; constrain in a separate, visible step. Name the three problem types.' },
  { q: 'Why compare statistical, consensus and an upside scenario in supply terms?',
    a: `<p><strong>Forecast differences only matter where they change decisions. Running each version through the supply plan shows which are feasible and where the binding constraint moves: in a quiet month all versions are fine, while near capacity an upside can add a new root cause and push demands late.</strong></p>
<ul>
<li><strong>Feasibility:</strong> which versions supply can meet.</li>
<li><strong>Binding constraint:</strong> where it shifts from material to capacity.</li>
<li><strong>Cost of readiness:</strong> what it would take to be ready for the upside.</li>
<li><strong>Focus for the demand review:</strong> whether arguing about the last few percent changes anything.</li>
</ul>
<p><strong>Example (this module, Mar Y4):</strong></p>
<table>
<tr><th>Forecast sent</th><th>Bike A → net</th><th>Bike B → net</th><th>On time</th><th>Short</th><th>Root causes</th></tr>
<tr><td>Statistical</td><td>171 → 91</td><td>93 → 23</td><td>88.3%</td><td>31</td><td>Material short</td></tr>
<tr><td>Consensus</td><td>175 → 95</td><td>97 → 27</td><td>87.1%</td><td>35</td><td>Material short</td></tr>
<tr><td>Upside</td><td>210 → 130</td><td>117 → 47</td><td>70.3%</td><td>80</td><td>Capacity short and material short</td></tr>
</table>
<p>Statistical and consensus lead to almost the same plan, so their difference hardly matters here. The upside adds capacity as a new constraint and pushes <strong>17</strong> units late. In a quiet month (Jan Y4) the forecast version barely matters at all: no forecast record has a root cause.</p>
<p><strong>Key takeaway:</strong> ask whether the difference between forecast versions is decision-relevant; that is the bridge between demand and supply planning.</p>`,
    tip: 'Frame it as "is the difference decision-relevant?": that is the bridge between DP and SP.' },
];

export function mount(container) {
  container.innerHTML = createModuleShell({
    tag: 'Demand Planning · Demand–Supply Integration',
    title: 'From Forecast to Solver',
    subtitle: 'The forecast earns its keep when it becomes demand the supply plan acts on. Here the Demand engine\'s forecast for one month is turned into demand records for the Supply solver of this tool, solved, and read back: what can be delivered, what is late or short, and why.',
    tabs: [
      { id: 'live', label: '🌉 Send the forecast to the solver' },
      { id: 'map', label: '🧾 Forecast → demand records', content: mapTab() },
      { id: 'loop', label: '🔁 Reading the response back', content: loopTab() },
      { id: 'iq', label: '🎯 Interview Q&A' },
    ],
  });
  container.querySelector('#tab-iq').innerHTML = createIQSection(IQ);
  return buildCanvas(container);
}

function buildCanvas(container) {
  const tab = container.querySelector('#tab-live');
  tab.innerHTML = canvasBlock({
    id: 'ts',
    height: 620,
    caption: 'Top left: the Demand engine\'s 12-month forecast for CITY-BIKE (→ Bike A) and E-BIKE (→ Bike B), converted to Supply units (dashed = statistical, solid = consensus, faint = +20% upside); the shaded month is the one sent to the solver. Top right: the demand records the solver receives — booked orders D1, D2, D4 and the net forecast records FA-1, FA-2, FB-1 — each with its delivery: green on time, amber late, red short. Middle: the planned orders the Supply solver created (hover a record to highlight its orders). Bottom left: on-time, late and short units for all three forecasts in this month. Bottom right: the supply response read back per item.',
    controls: select('ts-sc', 'Forecast sent', SCENARIOS, 'consensus') + slider('ts-month', 'Month', 1, 12, 1, DEFAULT_MONTH + 1),
    controls2: button('ts-quiet', 'Quiet month (Jan Y4)') + button('ts-peak', 'Peak month') + button('ts-def', 'Tipping month (Mar Y4)'),
  }) + explainer(`
    <h3>What you're watching</h3>
    <p>Two teaching engines, one bridge. The Demand side forecasts bikes by month; the Supply side plans a two-bike plant over 15 working days. The bridge (documented in tab 2) maps CITY-BIKE to Bike A and E-BIKE to Bike B with a fixed scale, treats the chosen month as the solver's window, lets booked orders consume the forecast, and sends the rest as forecast records with lower priority than the orders.</p>
    <p>Move through the months. In quiet months every forecast is feasible and the only problem is <b>D4</b>, a rush order due inside its lead time — no forecast can fix that. As the month gets busier, Bike A's forecast first runs out of <b>wheels</b> (MaterialShort) and then fills the <b>assembly line</b> (CapacityShort), pushing forecast records late or short; in the tipping month (Mar Y4) only the upside scenario crosses that line. Read the root cause before arguing about the forecast: it tells you which lever (capacity, material, priority, shaping demand) would actually help.</p>
    <p><b>Interview angle:</b> forecast consumption, priority by demand type, and an unconstrained forecast that stays visible while the constrained view goes back to the demand review.</p>`);

  const canvas = tab.querySelector('#ts-canvas');
  const ctx = canvas.getContext('2d');
  const run = getRun();
  const $ = s => tab.querySelector(s);
  const u = supplyUnits(run);
  const months = run.labels.slice(run.history, run.history + run.horizon);
  let sc = 'consensus', month = DEFAULT_MONTH, focus = null, rowGeo = [];

  function draw() {
    const r = solveBridge(month, sc, run);
    clear(ctx);
    drawLegend(ctx, 56, 12, [
      { label: 'A ← CITY-BIKE', color: C.teal }, { label: 'B ← E-BIKE', color: C.violet },
      { label: 'stat', color: DPV.muted, dash: [4, 3] }, { label: 'consensus', color: DPV.muted },
    ], { gap: 10 });
    drawLineChart(ctx, { x: 56, y: 28, w: 330, h: 140 }, {
      labels: months.map(l => l.slice(0, 3)),
      series: [
        { values: u.A.upside, color: C.teal, width: 1, dash: [1, 3] }, { values: u.A.stat, color: C.teal, dash: [4, 3], width: 1.4 }, { values: u.A.consensus, color: C.teal, width: 2 },
        { values: u.B.upside, color: C.violet, width: 1, dash: [1, 3] }, { values: u.B.stat, color: C.violet, dash: [4, 3], width: 1.4 }, { values: u.B.consensus, color: C.violet, width: 2 },
      ],
      windows: [{ from: month, to: month, color: DPV.text, alpha: 0.12 }],
      markers: [{ t: month, v: u.A[sc][month], color: C.teal, shape: 'dot' }, { t: month, v: u.B[sc][month], color: C.violet, shape: 'dot' }],
      yMin: 0, yLabel: 'Supply units',
    });
    // demand-record table with delivery bars
    const rows = [...ORDERS.map(d => ({ ...d, src: 'order' })), ...r.records.map(d => ({ ...d, src: 'forecast' }))];
    const X = 420, Y = 14;
    ctx.font = 'bold 10px system-ui'; ctx.fillStyle = DPV.text; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillText(`Demand records sent · ${SC_SHORT[sc]} · ${months[month]}`, X, Y);
    const cols = [['ID', 0], ['Item', 44], ['Qty', 96], ['Due', 126], ['Prio', 154], ['Type', 186], ['On time / late / short', 240]];
    ctx.font = '9px system-ui'; ctx.fillStyle = DPV.muted;
    cols.forEach(([h, dx]) => ctx.fillText(h, X + dx, Y + 18));
    rowGeo = [];
    const maxQ = Math.max(...rows.map(d => d.qty));
    rows.forEach((d, i) => {
      const y = Y + 36 + i * 19, del = r.plan.delivery.find(x => x.demand === d.id);
      rowGeo.push({ id: d.id, y0: y - 9, y1: y + 9 });
      if (focus === d.id) { ctx.fillStyle = 'rgba(226,232,240,0.08)'; ctx.fillRect(X - 4, y - 9, 384, 18); }
      ctx.fillStyle = demandColor(d.id, r.plan.meta.demandOrder); ctx.fillRect(X - 2, y - 6, 3, 12);
      ctx.fillStyle = DPV.text; ctx.font = 'bold 10px system-ui'; ctx.fillText(d.id, X + 4, y);
      ctx.font = '10px system-ui'; ctx.fillStyle = DPV.muted;
      ctx.fillText(d.item === MAP.A.node ? 'Bike A' : 'Bike B', X + 44, y); ctx.fillStyle = DPV.text;
      ctx.fillText(String(d.qty), X + 96, y); ctx.fillText(`d${d.dueDay}`, X + 126, y); ctx.fillText(String(d.priority), X + 158, y);
      ctx.fillStyle = d.src === 'order' ? C.blue : C.amber; ctx.fillText(d.src, X + 186, y);
      if (del) {
        const W = 92 * d.qty / maxQ, bx = X + 240;
        const seg = [[del.onTime, VIZ.demand], [del.late, VIZ.late], [del.short, VIZ.short]];
        let cx = bx;
        for (const [q, col] of seg) { if (!q) continue; const w = W * q / d.qty; ctx.fillStyle = col; ctx.globalAlpha = 0.85; ctx.fillRect(cx, y - 5, w, 10); ctx.globalAlpha = 1; cx += w; }
        ctx.fillStyle = DPV.muted; ctx.font = '9px system-ui';
        ctx.fillText(`${del.onTime}/${del.late}/${del.short}`, bx + W + 4, y);
      }
    });
    // Gantt
    const s = deriveState(r.network, r.plan);
    ctx.save();
    drawGantt(ctx, { x: 10, y: 200, w: 800, h: 200 }, s.cal, s.flows, s.order, { focus, lanes: r.network.lanes.map(l => l.id).filter(id => r.plan.flow.some(f => f.source === id)) });
    ctx.restore();
    // scenario comparison + supply response
    ctx.fillStyle = DPV.muted; ctx.font = '10px system-ui'; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.fillText(`Units on time / late / short in ${months[month]}, by forecast sent`, 56, 448);
    const all = SCENARIOS.map(x => solveBridge(month, x.value, run).kpi);
    drawGroupedBars(ctx, { x: 56, y: 460, w: 360, h: 130 }, {
      labels: SCENARIOS.map(x => SC_SHORT[x.value]), groups: [
        { label: 'On time', values: all.map(k => k.onTime), color: VIZ.demand },
        { label: 'Late', values: all.map(k => k.late), color: VIZ.late },
        { label: 'Short', values: all.map(k => k.short), color: VIZ.short },
      ], yMin: 0, yFmt: v => fmt(v),
    });
    ctx.fillStyle = DPV.muted; ctx.textAlign = 'left';
    ctx.fillText('Supply response read back to DP (units)', 450, 448);
    drawGroupedBars(ctx, { x: 470, y: 460, w: 330, h: 130 }, {
      labels: ['Bike A (CITY-BIKE)', 'Bike B (E-BIKE)'], groups: [
        { label: 'Demand', values: [r.item.A.demand, r.item.B.demand], color: '#64748B' },
        { label: 'On time', values: [r.item.A.onTime, r.item.B.onTime], color: VIZ.demand },
        { label: 'By the late limit', values: [r.item.A.onTime + r.item.A.late, r.item.B.onTime + r.item.B.late], color: VIZ.late },
      ], yMin: 0, yFmt: v => fmt(v),
    });
    drawLegend(ctx, 56, 612, [{ label: 'Total demand', color: '#64748B', kind: 'box' }, { label: 'On time', color: VIZ.demand, kind: 'box' }, { label: 'Late (left) · on time + late (right)', color: VIZ.late, kind: 'box' }, { label: 'Short', color: VIZ.short, kind: 'box' }]);

    $('#ts-month-val').textContent = months[month];
    const k = r.kpi;
    $('#ts-status').textContent = focus
      ? `${focus}: ${(() => { const d = r.plan.delivery.find(x => x.demand === focus); const q = r.plan.rca.find(x => x.demand === focus); return d ? `${d.qty} due d${d.dueDay} → ${d.onTime} on time, ${d.late} late, ${d.short} short${q ? ` · root cause ${q.problemType} at ${q.at}${q.suggestedDate ? `, available d${q.suggestedDate}` : ''}` : ''}` : ''; })()}`
      : `${SC_SHORT[sc]} · ${months[month]} · on time ${k.onTimePct}% · filled ${k.fillPct}% · ${k.late} late · ${k.short} short · hover a demand record`;
    const rcaRows = r.plan.rca.map(q => [q.demand, `${q.qtyShort ? `${q.qtyShort} short` : ''}${q.qtyShort && q.qtyLate ? ', ' : ''}${q.qtyLate ? `${q.qtyLate} late` : ''}`, `<span style="color:${C.red}">${q.problemType}</span>`, q.at, q.suggestedDate ? `d${q.suggestedDate}` : '—', LEVER[q.problemType] || '']);
    $('#ts-ledger').innerHTML = cards([
      { color: C.teal, title: 'Bike A ← CITY-BIKE', body: `Forecast <b>${r.F.A}</b> units − booked order D1 <b>${r.booked.A}</b> = net forecast <b>${r.net.A}</b> → FA-1 ${r.records.find(x => x.id === 'FA-1')?.qty ?? 0} (d10) + FA-2 ${r.records.find(x => x.id === 'FA-2')?.qty ?? 0} (d12). Scale: 1 DP unit = ${u.A.scale.toFixed(3)} Supply units.` },
      { color: C.violet, title: 'Bike B ← E-BIKE', body: `Forecast <b>${r.F.B}</b> − booked D2 + D4 <b>${r.booked.B}</b> = net forecast <b>${r.net.B}</b> → FB-1 (d11). Scale: 1 DP unit = ${u.B.scale.toFixed(3)} Supply units.` },
      { color: k.short ? C.red : C.green, title: 'Plan KPIs', body: `On time <b>${k.onTimePct}%</b> · filled <b>${k.fillPct}%</b> · late <b>${k.late}</b> · short <b>${k.short}</b> of ${k.demandQty} units. Statistical / consensus / upside short: <b>${all.map(x => x.short).join(' / ')}</b>.` },
    ]) + section('Root causes in this plan', 'From the Supply solver\'s RCA — and the lever each points to.',
      table(['Demand', 'Problem', 'Problem type', 'At', 'Available', 'Lever'], rcaRows.length ? rcaRows : [['—', 'none', '—', '—', '—', 'Every demand is on time.']]));
  }

  $('#ts-sc').addEventListener('change', e => { sc = e.target.value; draw(); });
  const setMonth = m => { month = m; $('#ts-month').value = m + 1; draw(); };
  $('#ts-month').addEventListener('input', e => setMonth(+e.target.value - 1));
  $('#ts-quiet').addEventListener('click', () => setMonth(0));
  $('#ts-peak').addEventListener('click', () => setMonth(u.A.consensus.indexOf(Math.max(...u.A.consensus))));
  $('#ts-def').addEventListener('click', () => setMonth(DEFAULT_MONTH));
  canvas.addEventListener('mousemove', e => {
    const p = canvasPoint(canvas, e);
    const hit = p.x > 410 && p.y < 190 ? rowGeo.find(g => p.y >= g.y0 && p.y <= g.y1) : null;
    const f = hit ? hit.id : null;
    if (f !== focus) { focus = f; draw(); }
  });
  canvas.addEventListener('mouseleave', () => { focus = null; draw(); });
  draw();
  return null;
}

const LEVER = {
  LeadTimePlanBeforeCurrent: 'Inside the lead time: no plan can make it. Negotiate the date, or hold stock for rush orders.',
  CapacityShort: 'Capacity: overtime / extra shift, build ahead, or shape demand into a quieter period.',
  MaterialShort: 'Material: expedite or add a receipt, re-allocate by priority, or shape demand.',
};

function mapTab() {
  const f = FACTS();
  return scroll(
    section('Published forecast → independent demand records', 'What a supply planner needs from the forecast.',
      table(['Field', 'From the forecast', 'On the canvas'], [
        ['Item / location', 'The planning level the forecast is released at (often item × location)', 'CITY-BIKE → Bike A at the DC; E-BIKE → Bike B at the DC'],
        ['Quantity', 'Forecast for the bucket, net of booked orders (consumption)', `Bike A: forecast − D1 (80); Bike B: forecast − D2 − D4 (70)`],
        ['Due date', 'The bucket spread into dates (weekly split, daily profile, or bucket end)', 'FA-1 d10 (54%), FA-2 d12 (46%), FB-1 d11'],
        ['Priority', 'Demand type: orders before forecast; strategic forecast before base forecast', 'Orders keep priority 1–2; forecast records 3–4'],
        ['Safety stock', 'A separate, lowest-priority demand', 'The worked network\'s SS for Bike B, planned last'],
      ])) +
    section('The bridge in this tool', 'Two teaching engines with different items and time grains, joined by an explicit mapping.',
      cards([
        { color: C.teal, title: 'Items', body: 'Bike A (FG-A@DC) ← CITY-BIKE, all locations and channels. Bike B (FG-B@DC) ← E-BIKE, both DCs.' },
        { color: C.blue, title: 'Units', body: `One fixed scale per item: an average month of the statistical forecast equals the worked example's monthly demand — Bike A <b>${fmt(f.avgStatA)}</b> (scale ${f.scaleA.toFixed(3)}), Bike B <b>${fmt(f.avgStatB)}</b> (scale ${f.scaleB.toFixed(3)}). Seasonality and the stat-vs-consensus difference come through unchanged.` },
        { color: C.violet, title: 'Time', body: 'The chosen forecast month becomes the Supply calendar\'s 15 working days.' },
        { color: C.amber, title: 'Orders', body: 'Booked orders D1 (Bike A, 80, d9), D2 (Bike B, 40, d9) and D4 (Bike B, 30, d3) are firm and consume the forecast of their item.' },
      ]) +
      prose('<p>This is a teaching bridge, not o9 data and not o9\'s integration: it exists so you can see one forecast flow through both engines of this tool. The supply plan itself is real output of the Supply engine (<code>solveNetwork</code>), with the same constraints as the worked example on the Supply side.</p>')) +
    section(`Worked example · ${f.monthLabel}`, 'The canvas default.',
      table(['Forecast sent', 'Bike A forecast → net', 'Bike B forecast → net', 'On time', 'Short', 'Forecast root causes'], ['stat', 'consensus', 'upside'].map(k => [
        SC_SHORT[k], `${f[k].F.A} → ${f[k].net.A}`, `${f[k].F.B} → ${f[k].net.B}`, `${f[k].kpi.onTimePct}%`, String(f[k].kpi.short), f[k].types.join(', ') || 'none',
      ])) +
      prose(`<p>The rush order D4 is short in every scenario: <b>${f.d4.problemType}</b> at ${f.d4.at} — it is due on day 3, inside its lead time. That is a time-fence problem, not a forecast problem (see <a href="#dp-time-fence">Time Fences</a>). In the peak month (<b>${f.peakLabel}</b>) the consensus sends ${f.peak.F.A} units of Bike A and the plan is ${f.peak.kpi.onTimePct}% on time, with ${f.peak.types.join(' and ')} on the forecast records.</p>`)) +
    section('Common misconceptions', '',
      table(['Belief', 'Reality'], [
        ['Send the forecast and the orders.', 'Orders consume the forecast; sending both double-counts demand.'],
        ['All demand has the same priority.', 'Priority by type (orders, strategic forecast, base forecast, safety stock) decides who gets scarce supply.'],
        ['A monthly forecast is due on the last day of the month.', 'Spread it into dates; a lump at month end hides capacity problems inside the month.'],
        ['A higher forecast is the safe side.', 'The upside scenario creates late and short forecast demands and consumes capacity other orders could use.'],
      ]))
  );
}

function loopTab() {
  const f = FACTS();
  return scroll(
    section('Reading the supply response back into DP', 'What supply tells demand, and what demand does with it.',
      table(['Supply output', 'Meaning', 'What the demand side does'], [
        ['On time', 'Feasible as forecast', 'Nothing — the forecast is confirmed'],
        ['Late, with a suggested available date', 'Feasible later than asked', 'Ask customers or sales whether later is acceptable; shape demand'],
        ['Short', 'Not feasible within the limits', 'Constrained view: lost sales or backlog; bring options to reconciliation'],
        ['Root cause: CapacityShort', 'A resource is full', 'Shape into quieter periods, or supply adds overtime / builds ahead'],
        ['Root cause: MaterialShort', 'A component runs out', 'Allocation by priority; supply expedites'],
        ['Root cause: LeadTimePlanBeforeCurrent', 'Due inside the lead time', 'Not a forecast issue: dates, stock policy, time fences'],
      ])) +
    section('Closing the loop', 'One cycle of demand–supply integration across both sides of this tool.',
      table(['Step', 'Demand side (this curriculum)', 'Supply side (this tool)'], [
        ['1 · Forecast', '<a href="#dp-best-fit">Best fit</a>, <a href="#dp-consensus">consensus</a>', ''],
        ['2 · Release', 'Forecast → demand records (this page)', '<a href="#demand-inputs">Demand with Attributes</a>: priority, due date'],
        ['3 · Plan', '', 'Solver: <a href="#replay">Solver Replay</a> step by step'],
        ['4 · Diagnose', '', '<a href="#rca">Root Cause Analysis</a>'],
        ['5 · Options', '<a href="#dp-dsi">DSI</a> levers: shape demand, allocate', '<a href="#what-if">What-If Lab</a>: capacity, priority, limits'],
        ['6 · Decide', 'Reconciliation and executive review', 'Agreed supply plan'],
      ])) +
    section('What the numbers on the canvas teach', '',
      cards([
        { color: C.green, title: 'Quiet month', body: `Jan Y4: Bike A forecast ${f.quiet.F.A}, on time ${f.quiet.kpi.onTimePct}%; forecast root causes: ${f.quiet.types.join(', ') || 'none'}. The forecast version barely matters.` },
        { color: C.amber, title: 'Tipping month', body: `${f.monthLabel}: consensus ${f.consensus.kpi.short} short, upside ${f.upside.kpi.short} short; the upside adds ${f.upside.types.filter(t => !f.consensus.types.includes(t)).join(', ') || 'no new'} root causes.` },
        { color: C.red, title: 'Peak month', body: `${f.peakLabel}: ${f.peak.kpi.short} units short even on consensus — a DSI conversation (build ahead, shape demand), not a forecasting one.` },
      ])) +
    section('In o9', '',
      prose('<p>In practice the released demand plan is handed off to supply planning, which plans against it — the Supply side of this tool teaches the documented logic of o9\'s Supply Chain Solver in depth (start at <a href="#replay">Solver Replay</a>). The o9 DP Product Guide names a Publish Forecast step and a weekly and daily forecast transfer from DP to A&amp;R, but does not describe the supply-side integration. How a specific tenant maps forecast to demand records (levels, consumption rules, priorities) is configuration; the course material does not prescribe it, so the rules on this page are standard practice.</p>'))
  );
}
