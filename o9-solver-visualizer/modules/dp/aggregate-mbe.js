// dp/aggregate-mbe.js — Aggregate Planning & Management by Exception.
// Canvas: every leaf series of the illustrative dataset (13 item × location ×
// channel combinations) × the last 12 months = 156 cell-months. Each cell is
// the lag-1 forecast error the planner would have seen (the engine's winning
// model refit every cycle on the history before that month, split to the leaf
// by its mix share), scaled by the leaf's average monthly demand. Set an
// exception rule and threshold: only the flagged cells need a human. The
// Pareto panel shows how much of the total error those few cells hold.
// errorGrid(), flag() and aggregatePlan() are pure and tested.
import { createModuleShell, createIQSection } from '../../components/module-shell.js';
import { clear, drawHeatGrid, canvasPoint, linear, DPV, fmt, pct } from '../../components/dp-viz.js';
import { trackingSignal } from '../../sim/dp/accuracy.js';
import { getRun, getDataset, C, cards, table, section, prose, scroll, canvasBlock, explainer, slider, select, button } from './shared.js';
import { lag1, WINDOW } from './what-is-dp.js';

export const TS_LIMIT = 4;   // common tracking-signal alarm

/**
 * The 13 × 12 error grid. For each leaf: forecast[t] = group lag-1 forecast ×
 * leaf share; actual = leaf history; scaled[t] = (F − A) / mean(A over the
 * window) — signed, so + is over-forecast. Null where no forecast existed yet
 * (a new product's first months). Also carries cause hints for the read-out.
 */
export function errorGrid(run = getRun(), ds = getDataset()) {
  const N = run.history, from = N - WINDOW;
  return ds.series.map(s => {
    const leaf = run.leaves[s.id];
    const g = run.groups.find(x => x.key === leaf.group);
    const L = lag1(leaf.group, run);
    const actual = s.history.slice(from, N);
    const forecast = L.forecast.map(f => (f == null ? null : f * leaf.share));
    const meanA = actual.reduce((a, b) => a + b, 0) / actual.length;
    const scaled = forecast.map((f, i) => (f == null || !meanA ? null : (f - actual[i]) / meanA));
    const units = forecast.map((f, i) => (f == null ? null : f - actual[i]));
    const cause = actual.map((_, i) => {
      const t = from + i;
      if (forecast[i] == null) return g.profile.lifecycle === 'npi' ? 'new product — no forecast yet' : 'no lag-1 forecast: the winning model needed more history then';
      if (g.drivers.promo[t]) return 'promotion month';
      if (t % 12 === 11 && (s.item === 'KIDS-BIKE' || s.item === 'HELMET')) return 'Christmas gifting';
      if (g.profile.demandClass === 'intermittent' || g.profile.demandClass === 'lumpy') return 'intermittent demand';
      if (g.profile.lifecycle === 'npi') return 'new product ramp-up';
      return 'no known cause — investigate';
    });
    return { id: s.id, item: s.item, group: leaf.group, abc: g.abc, actual, forecast, scaled, units, meanA, cause, ts: trackingSignal(actual, forecast) };
  });
}

/**
 * Which cells are exceptions under a rule:
 *   'cell'  |scaled error| > threshold
 *   'ab'    the same, but only for A and B volume-class series
 *   'bias'  whole rows whose |tracking signal| > TS_LIMIT (persistent bias)
 * Returns { flags[r][c], count, cells, errUnits, flaggedUnits }.
 */
export function flag(grid, rule = 'cell', threshold = 0.25) {
  let count = 0, cells = 0, errUnits = 0, flaggedUnits = 0;
  const flags = grid.map(row => row.scaled.map((e, c) => {
    if (e == null) return false;
    cells++;
    const u = Math.abs(row.units[c]);
    errUnits += u;
    const f = rule === 'bias' ? Math.abs(row.ts) > TS_LIMIT : Math.abs(e) > threshold && (rule !== 'ab' || row.abc !== 'C');
    if (f) { count++; flaggedUnits += u; }
    return f;
  }));
  return { flags, count, cells, errUnits, flaggedUnits, share: count / cells, captured: errUnits ? flaggedUnits / errUnits : 0 };
}

/** Pareto: cumulative share of absolute error units vs share of cells, cells sorted by error units. */
export function pareto(grid) {
  const u = grid.flatMap(r => r.units.filter(v => v != null).map(Math.abs)).sort((a, b) => b - a);
  const tot = u.reduce((a, b) => a + b, 0);
  let c = 0;
  return u.map((v, i) => { c += v; return { x: (i + 1) / u.length, y: c / tot }; });
}

/**
 * Aggregate planning strategies over a demand vector (one product family,
 * 12 months). Costs are illustrative: `change` per unit of month-to-month
 * production-rate change, `hold` per unit held per month.
 *   chase  production = demand
 *   level  one constant rate = average demand; stock pre-built for the peak
 *   mixed  production follows demand but within ±flex of a base rate B,
 *          with B chosen so total production = total demand
 * Opening stock is the minimum that avoids any shortage.
 */
export function aggregatePlan(demand, strategy = 'chase', { change = 4, hold = 1, flex = 0.25 } = {}) {
  const n = demand.length, tot = demand.reduce((a, b) => a + b, 0), avg = tot / n;
  let P;
  if (strategy === 'chase') P = demand.slice();
  else if (strategy === 'level') P = demand.map(() => avg);
  else {
    const clampAt = B => demand.map(d => Math.min(B * (1 + flex), Math.max(B * (1 - flex), d)));
    let lo = 0, hi = Math.max(...demand) * 2;
    for (let i = 0; i < 60; i++) { const mid = (lo + hi) / 2; if (clampAt(mid).reduce((a, b) => a + b, 0) < tot) lo = mid; else hi = mid; }
    P = clampAt((lo + hi) / 2);
  }
  let cum = 0, minCum = 0;
  P.forEach((p, t) => { cum += p - demand[t]; minCum = Math.min(minCum, cum); });
  const open = -minCum;
  let inv = open;
  const stock = P.map((p, t) => (inv += p - demand[t]));
  const changes = P.reduce((s, p, t) => s + (t ? Math.abs(p - P[t - 1]) : 0), 0);
  const avgStock = stock.reduce((a, b) => a + b, 0) / n;
  return { strategy, production: P, stock, open, changes, avgStock, peakRate: Math.max(...P), cost: change * changes + hold * stock.reduce((a, b) => a + b, 0) };
}

/** CITY-BIKE family demand for the next 12 months: both DCs' statistical forecasts. */
export const cityDemand = (run = getRun()) => {
  const gs = run.groups.filter(g => g.key.startsWith('CITY-BIKE@'));
  return gs[0].forecast.map((_, t) => gs.reduce((s, g) => s + g.forecast[t], 0));
};

// Numbers quoted in the prose (tested in sim/dp/modules-g1.test.mjs).
export function FACTS(run = getRun()) {
  const grid = errorGrid(run);
  const f25 = flag(grid, 'cell', 0.25), f50 = flag(grid, 'cell', 0.5), ab25 = flag(grid, 'ab', 0.25), bias = flag(grid, 'bias');
  const d = cityDemand(run);
  const plans = Object.fromEntries(['chase', 'level', 'mixed'].map(s => [s, aggregatePlan(d, s)]));
  return {
    rows: grid.length, cells: f25.cells, f25, f50, ab25, bias,
    biasRows: grid.filter(r => Math.abs(r.ts) > TS_LIMIT).map(r => r.id),
    pareto20: (() => { const p = pareto(grid); return p[Math.ceil(p.length * 0.2) - 1].y; })(),
    plans, demandPeak: Math.max(...d), demandLow: Math.min(...d), demandAvg: d.reduce((a, b) => a + b, 0) / d.length,
  };
}

export const IQ = [
  { q: 'What is management by exception, and how do you apply it in demand planning?',
    a: `<p><strong>Management by exception means managers act only when results depart materially from the expected outcome; everything within tolerance runs without review. In demand planning, rules on forecast error and bias decide which few series a planner looks at each cycle.</strong></p>
<p><strong>The four steps (from the course):</strong></p>
<ol>
<li><strong>Set objectives and define the norm:</strong> realistic targets, broken into manageable pieces. In DP: accuracy and bias targets per segment, and a threshold for each rule.</li>
<li><strong>Assess performance:</strong> from accurate, real-time, automated records. In DP: error and bias computed every cycle for every series.</li>
<li><strong>Analyse deviations:</strong> results never hit the target exactly, so ignore trivial gaps and decide who acts on the real ones. In DP: only series breaking a rule reach a planner's worklist.</li>
<li><strong>Investigate and solve:</strong> find the cause, and check whether it will recur or affect other areas. In DP: a mis-planned promotion, a data error or a new product; fix the cause, not only the number.</li>
</ol>
<p><strong>Typical rules (general practice):</strong> error above a threshold, a tracking signal showing persistent bias, a large change versus last cycle's forecast, and value at risk.</p>
<p><strong>Example (this module's grid, 13 series × 12 months, 148 cell-months with a forecast):</strong> the rule "|tracking signal| > 4" flags the series whose errors are individually modest but always one-sided, such as CITY-BIKE in both channels at DC-NORTH.</p>
<p><strong>Key takeaway:</strong> automate the normal, review the exceptional, and fix the cause of each exception.</p>`,
    tip: 'Name a concrete rule (tracking signal beyond ±4, error above a segment-specific threshold), and say thresholds differ by segment.' },
  { q: 'Why plan at an aggregate level at all?',
    a: `<p><strong>Because the decisions made over the intermediate horizon are aggregate decisions, and aggregates forecast better. Over roughly 3 to 18 months, a business sets capacity, output, subcontracting, inventory, stock-outs and even pricing for product families and plants, not for individual SKUs.</strong></p>
<ul>
<li><strong>Matches the decision:</strong> workforce, shifts and inventory build are decided per family and plant. The course defines aggregate planning as setting those levels over a given period to meet demand at the lowest cost.</li>
<li><strong>More accurate:</strong> errors of individual items partly cancel when added up, so a family forecast is steadier than any single item's (statistical pooling).</li>
<li><strong>Less noise:</strong> planning every SKU month by month 18 months out adds detail nobody can act on yet.</li>
<li><strong>Detail comes later:</strong> the family plan is split to items by disaggregation (mix %), and the master schedule decides what to make now.</li>
</ul>
<table>
<tr><th>Level</th><th>Horizon</th><th>Decides</th></tr>
<tr><td>Aggregate plan (family × plant × month)</td><td>About 3–18 months</td><td>Capacity, workforce, subcontracting, inventory build, pricing</td></tr>
<tr><td>Disaggregation (item × location)</td><td>Weeks to months</td><td>Which items fill the family volume</td></tr>
<tr><td>Master schedule / execution</td><td>Days to weeks</td><td>What to make and ship now</td></tr>
</table>
<p><strong>Key takeaway:</strong> aggregate where the decision is aggregate; tie the level of detail to the decision horizon.</p>`,
    tip: 'Tie aggregation to the decision horizon and to statistical pooling.' },
  { q: 'Compare chase, level and mixed aggregate planning strategies.',
    a: `<p><strong>Chase changes production to follow demand, level keeps one steady rate and lets inventory absorb the difference, and mixed combines a steady base with limited flexibility. The choice is a trade-off between the cost of changing the production rate and the cost of holding inventory.</strong></p>
<ul>
<li><strong>Chase:</strong> the planner matches capacity to demand each period. Inventory stays at the lowest possible level, a real saving for perishable or costly items, but every swing costs hiring, overtime or idle capacity.</li>
<li><strong>Level:</strong> a steady production rate and workforce. Inventory builds when demand is low and is drawn down when demand rises.</li>
<li><strong>Mixed:</strong> a steady base rate plus limited flexibility (overtime, temporary labour, subcontracting) and some inventory. The course names chase and level; mixed is the common combination of the two.</li>
</ul>
<p><strong>Example (this module, CITY-BIKE family, next 12 months):</strong> demand from the engine's forecast averages 372 a month, from 187 in winter to 572 at the summer peak. Illustrative costs: 4 per unit of rate change, 1 per unit held per month.</p>
<table>
<tr><th>Strategy</th><th>Total rate change</th><th>Average stock</th><th>Total cost</th></tr>
<tr><td>Chase</td><td>733</td><td>0</td><td>2,932</td></tr>
<tr><td>Level</td><td>0</td><td>322</td><td>3,865</td></tr>
<tr><td>Mixed</td><td>395</td><td>93</td><td>2,692</td></tr>
</table>
<p><strong>What is the trade-off?</strong> With these costs mixed is cheapest. Make holding more expensive, or rate changes cheaper, and the answer moves toward chase; the reverse moves it toward level. Perishable products push toward chase regardless.</p>
<p><strong>Key takeaway:</strong> the ratio of rate-change cost to holding cost decides the strategy.</p>`,
    tip: 'Frame it as a trade-off between rate-change cost and inventory-holding cost.' },
  { q: 'How do you choose exception thresholds?',
    a: `<p><strong>By segment and by value, calibrated to how many exceptions planners can actually review. A percentage threshold alone flags small, noisy series every month while missing where most of the error in units sits.</strong></p>
<ul>
<li><strong>By segment:</strong> a stable, high-volume A-item deserves a tight threshold, because each point of error is many units. An intermittent C-item breaches any tight percentage threshold constantly and is better judged on cumulative error or bias.</li>
<li><strong>By value:</strong> check what share of total error (in units or money) the flagged set covers, not only how many cells it flags.</li>
<li><strong>Planner capacity:</strong> a rule that flags more than the team can review gets ignored.</li>
<li><strong>Bias rules too:</strong> a tracking-signal rule catches errors that are small each month but always in one direction.</li>
</ul>
<p><strong>Example (this module's grid, 148 cell-months):</strong></p>
<table>
<tr><th>Rule</th><th>Cells flagged</th><th>Share of error captured</th></tr>
<tr><td>Error > 25% of average demand</td><td>14</td><td>15%</td></tr>
<tr><td>Error > 50% of average demand</td><td>12</td><td>11%</td></tr>
<tr><td>> 25%, A/B items only</td><td>1</td><td>2%</td></tr>
<tr><td>|Tracking signal| > 4</td><td>56</td><td>39%</td></tr>
</table>
<p>The worst 20% of cells hold <strong>43%</strong> of all error in units, yet the 25% rule captures only 15%: the percentage rule picks small series with large relative errors. The bias rule captures far more error, but flags 56 cells to review.</p>
<p><strong>Key takeaway:</strong> calibrate to planner capacity and value at risk, set rules by segment, and revisit them as accuracy improves.</p>`,
    tip: 'Say "calibrate to planner capacity and value at risk": rules that flag everything flag nothing.' },
];

export function mount(container) {
  container.innerHTML = createModuleShell({
    tag: 'Demand Planning · DP Foundations',
    title: 'Aggregate Planning & Exceptions',
    subtitle: 'Plan capacity, workforce and inventory at an aggregate level over the medium term; then manage the detail by exception. A planner\'s attention is the scarce resource — spend it only where results depart from the norm.',
    tabs: [
      { id: 'live', label: '🎯 Set the exception threshold' },
      { id: 'agg', label: '🏗️ Aggregate planning strategies', content: aggregateTab() },
      { id: 'mbe', label: '🚦 Exceptions & opportunities', content: mbeTab() },
      { id: 'iq', label: '🎯 Interview Q&A' },
    ],
  });
  container.querySelector('#tab-iq').innerHTML = createIQSection(IQ);
  return buildCanvas(container);
}

function buildCanvas(container) {
  const run = getRun();
  const labels = run.labels.slice(run.history - WINDOW, run.history);
  const tab = container.querySelector('#tab-live');
  tab.innerHTML = canvasBlock({
    id: 'mbe',
    height: 380,
    caption: 'Left: all 13 leaf series (item @ location / channel; /R = retail, /O = online) × the last 12 months = 156 cell-months. Each cell is the error of the forecast made <b>one month before</b>, divided by that leaf\'s average monthly demand: violet = over-forecast, red = under-forecast, darker = bigger; numbers are % of average demand, · = no forecast existed yet. Cells that break the exception rule get a white frame; the rest fade — the planner never looks at them. Right: sort every cell by error in units — the curve shows what share of the total error the worst cells hold; the dot is your flagged set.',
    controls: select('mbe-rule', 'Exception rule', [
      { value: 'cell', label: 'Cell error above threshold' },
      { value: 'ab', label: 'Above threshold, A/B items only' },
      { value: 'bias', label: `Persistent bias: |tracking signal| > ${TS_LIMIT}` },
    ], 'cell') + slider('mbe-th', 'Threshold (× avg demand)', 5, 80, 5, 15),
    controls2: button('mbe-tight', 'Tight (10%)') + button('mbe-loose', 'Loose (50%)') + button('mbe-all', 'Show every cell'),
  }) + explainer(`
    <h3>What you're watching</h3>
    <p>Step 1 of management by exception is setting the norm — that is the threshold. Step 2, assessing performance, is the grid itself: computed automatically every cycle. Step 3 separates trivial deviations from those that need action: the framed cells. Step 4 is the investigation — hover a cell to see the actual, the forecast and a likely cause (promotion month, Christmas, new product, intermittent demand, or nothing known).</p>
    <p>Drag the threshold down and watch the review workload explode while the share of error captured creeps up only slowly — the Pareto curve is steep at the start. Switch to the <b>A/B only</b> rule to stop the intermittent spare part from flagging every month. <b>Interview angle:</b> "set thresholds by segment and calibrate them to planner capacity and value at risk."</p>`);

  const canvas = tab.querySelector('#mbe-canvas');
  const ctx = canvas.getContext('2d');
  const grid = errorGrid(run);
  const curve = pareto(grid);
  let rule = 'cell', threshold = 0.15, showAll = false, hover = null, hg = null;
  const $ = s => tab.querySelector(s);
  const GX = 8, GY = 8, GW = 572, GH = 350;

  function colour(e, fl) {
    if (e == null) return '#1F2937';
    const a = Math.min(1, Math.abs(e) / 0.4);
    const base = e >= 0 ? [167, 139, 250] : [248, 113, 113];
    const dim = showAll || fl ? 1 : 0.28;
    return `rgba(${base.join(',')},${(0.15 + 0.85 * a) * dim})`;
  }

  function draw() {
    const F = flag(grid, rule, threshold);
    clear(ctx);
    hg = drawHeatGrid(ctx, { x: GX, y: GY, w: GW, h: GH }, {
      rows: grid.map(r => r.id.replace('/RETAIL', ' /R').replace('/ONLINE', ' /O')),
      cols: labels.map(l => l.slice(0, 3)),
      values: grid.map(r => r.scaled),
      rowLabelW: 168, colLabelH: 16,
      colorOf: (v, i, j) => colour(v, F.flags[i][j]),
      textOf: v => (v == null ? '·' : `${v >= 0 ? '+' : ''}${Math.round(v * 100)}`),
      highlight: (i, j) => F.flags[i][j] || (hover && hover.r === i && hover.c === j),
    });
    // Pareto panel
    const PX = 630, PY = 30, PW = 170, PH = 250;
    ctx.fillStyle = DPV.muted; ctx.font = 'bold 10px system-ui'; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.fillText('Share of total error (units)', PX - 30, PY - 12);
    const xOf = linear(0, 1, PX, PX + PW), yOf = linear(0, 1, PY + PH, PY);
    ctx.font = '9px system-ui'; ctx.textBaseline = 'middle';
    for (const v of [0, 0.25, 0.5, 0.75, 1]) {
      ctx.strokeStyle = DPV.grid; ctx.beginPath(); ctx.moveTo(PX, yOf(v)); ctx.lineTo(PX + PW, yOf(v)); ctx.stroke();
      ctx.fillStyle = DPV.muted; ctx.textAlign = 'right'; ctx.fillText(pct(v, 0), PX - 5, yOf(v));
      ctx.textAlign = 'center'; ctx.fillText(pct(v, 0), xOf(v), PY + PH + 10);
    }
    ctx.fillText('share of cells reviewed', PX + PW / 2, PY + PH + 24);
    ctx.strokeStyle = DPV.axis; ctx.setLineDash([3, 3]); ctx.beginPath(); ctx.moveTo(xOf(0), yOf(0)); ctx.lineTo(xOf(1), yOf(1)); ctx.stroke(); ctx.setLineDash([]);
    ctx.strokeStyle = C.teal; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(xOf(0), yOf(0));
    curve.forEach(p => ctx.lineTo(xOf(p.x), yOf(p.y))); ctx.stroke(); ctx.lineWidth = 1;
    ctx.fillStyle = C.amber; ctx.beginPath(); ctx.arc(xOf(F.share), yOf(F.captured), 6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = DPV.text; ctx.font = 'bold 10px system-ui'; ctx.textAlign = F.share > 0.6 ? 'right' : 'left';
    ctx.fillText(`${F.count} cells → ${pct(F.captured, 0)}`, xOf(F.share) + (F.share > 0.6 ? -10 : 10), yOf(F.captured) + (F.captured > 0.9 ? 14 : -12));
    ctx.fillStyle = DPV.muted; ctx.font = '9px system-ui'; ctx.textAlign = 'left';
    ctx.fillText('dashed = errors spread evenly', PX - 30, PY + PH + 40);
    ctx.fillText('teal = worst cells first', PX - 30, PY + PH + 53);

    $('#mbe-th-val').textContent = pct(threshold, 0);
    if (hover) {
      const r = grid[hover.r], c = hover.c;
      $('#mbe-status').textContent = `${r.id} · ${labels[c]} · actual ${fmt(r.actual[c])} · forecast ${r.forecast[c] == null ? '—' : fmt(r.forecast[c], 1)} · error ${r.scaled[c] == null ? '—' : pct(r.scaled[c], 0)} of avg demand · TS ${r.ts.toFixed(1)} · ${r.abc}-class · likely cause: ${r.cause[c]}`;
    } else $('#mbe-status').textContent = `${F.count} of ${F.cells} cell-months flagged · hover a cell to investigate`;
    const flaggedRows = grid.filter((_, i) => F.flags[i].some(Boolean)).length;
    $('#mbe-ledger').innerHTML = cards([
      { color: C.amber, title: 'Planner workload', body: `<b>${F.count}</b> of ${F.cells} cell-months (<b>${pct(F.share, 0)}</b>) across <b>${flaggedRows}</b> of ${grid.length} series need a human this year.` },
      { color: C.teal, title: 'Error captured', body: `Those cells hold <b>${pct(F.captured, 0)}</b> of all absolute forecast error in units (${fmt(F.flaggedUnits)} of ${fmt(F.errUnits)}).` },
      { color: C.violet, title: 'Persistent bias', body: `${grid.filter(r => Math.abs(r.ts) > TS_LIMIT).map(r => `<b>${r.id}</b> (TS ${r.ts.toFixed(1)})`).join(', ') || 'No series'} — over 12 months the errors keep the same sign, which one-month thresholds can miss.` },
    ]);
  }

  const setTh = t => { threshold = t; $('#mbe-th').value = Math.round(t * 100); draw(); };
  $('#mbe-rule').addEventListener('change', e => { rule = e.target.value; draw(); });
  $('#mbe-th').addEventListener('input', e => { threshold = +e.target.value / 100; draw(); });
  $('#mbe-tight').addEventListener('click', () => setTh(0.1));
  $('#mbe-loose').addEventListener('click', () => setTh(0.5));
  $('#mbe-all').addEventListener('click', () => { showAll = !showAll; $('#mbe-all').textContent = showAll ? 'Fade non-exceptions' : 'Show every cell'; draw(); });
  canvas.addEventListener('mousemove', e => {
    if (!hg) return; const p = canvasPoint(canvas, e);
    const h = hg.cellAt ? (() => { const j = Math.floor((p.x - GX - hg.lw) / hg.cw), i = Math.floor((p.y - GY - hg.th) / hg.ch); return i >= 0 && i < grid.length && j >= 0 && j < WINDOW ? { r: i, c: j } : null; })() : null;
    if ((h && (!hover || h.r !== hover.r || h.c !== hover.c)) || (!h && hover)) { hover = h; draw(); }
  });
  canvas.addEventListener('mouseleave', () => { hover = null; draw(); });
  draw();
  return null;
}

function aggregateTab() {
  const f = FACTS(), P = f.plans;
  const row = (name, p, note) => [name, fmt(p.peakRate), fmt(p.changes), fmt(p.open), fmt(p.avgStock), fmt(p.cost), note];
  return scroll(
    section('What aggregate planning is', 'Medium-term (roughly 3–18 months) decisions at family level.',
      prose('<p>Aggregate planning decides, for a product family over the intermediate term, the levels of <b>capacity, output, subcontracting, inventory, stock-outs and even pricing</b>. The goal is a plan that meets demand at the lowest cost. It works on aggregates because they forecast better (individual errors partly cancel) and because the decisions — workforce, shifts, inventory build — are made for families and plants, not for single SKUs.</p>')) +
    section('Three strategies', '',
      cards([
        { color: C.teal, title: 'Chase', body: 'Production matches demand each period. Inventory stays at the minimum — a real saving for perishable or costly items — but every swing costs hiring, overtime or idle capacity.' },
        { color: C.blue, title: 'Level', body: 'One steady production rate and workforce. Inventory absorbs the difference: it builds when demand is low and is drawn down when demand rises.' },
        { color: C.violet, title: 'Mixed', body: 'A steady base rate with limited flexibility (overtime, temporary labour, subcontracting) plus some inventory. Usually cheapest for seasonal families.' },
      ])) +
    section('Worked example — CITY-BIKE family, next 12 months', `Demand = the engine's statistical forecast for both DCs: average ${fmt(f.demandAvg)} a month, from ${fmt(f.demandLow)} in winter to ${fmt(f.demandPeak)} at the summer peak. Illustrative costs: 4 per unit of rate change, 1 per unit held per month. Mixed = demand clipped to ±25% of a base rate.`,
      table(['Strategy', 'Peak rate / month', 'Total rate change', 'Pre-build stock', 'Avg stock', 'Total cost', 'Reading'], [
        row('Chase', P.chase, 'No stock, but the rate swings with the season'),
        row('Level', P.level, 'No rate change, but stock is built ahead of summer'),
        row('Mixed', P.mixed, 'Some of each'),
      ]) +
      prose(`<p>Chase changes the production rate by <b>${fmt(P.chase.changes)}</b> units in total over the year and holds no stock beyond its opening ${fmt(P.chase.open)}. Level never changes rate, but must pre-build <b>${fmt(P.level.open)}</b> units and carries <b>${fmt(P.level.avgStock)}</b> on average. Mixed sits between on both. With these costs the cheapest is <b>${['chase', 'level', 'mixed'].reduce((a, b) => (P[a].cost <= P[b].cost ? a : b))}</b>; double the holding cost or halve the change cost and the answer moves — that ratio is the whole decision.</p>`)) +
    section('From aggregate to detail', '',
      table(['Level', 'Horizon', 'Decides'], [
        ['Aggregate plan (family × plant × month)', '3–18 months', 'Capacity, workforce, subcontracting, inventory build, pricing'],
        ['Disaggregation (item × location)', 'Weeks to months', 'Which items fill the family volume, by mix %'],
        ['Master schedule / execution', 'Days to weeks', 'What to make and ship now'],
      ]))
  );
}

function mbeTab() {
  const f = FACTS();
  return scroll(
    section('Management by exception — the four steps', 'Act only where results depart materially from the expected outcome.',
      table(['Step', 'What it means', 'In demand planning'], [
        ['1 · Set objectives and the norm', 'Realistic targets; budgets are a good start; split goals into manageable pieces', 'Accuracy and bias targets per segment; thresholds per rule'],
        ['2 · Assess performance', 'Accurate, real-time, automated records', 'Error, bias, tracking signal computed every cycle for every series'],
        ['3 · Analyse deviations', 'Results never hit the target exactly — ignore trivial gaps; decide who acts on real ones', 'Only cells breaking the rule reach a planner\'s worklist'],
        ['4 · Investigate and resolve', 'Find the cause; check whether it will recur and affect other areas', 'Promotion mis-planned? Data error? New product? Fix the cause, not just the number'],
      ])) +
    section('What the canvas shows, in numbers', `${f.rows} leaf series × 12 months; ${f.cells} cell-months have a lag-1 forecast.`,
      table(['Rule', 'Cells flagged', 'Share of cells', 'Share of error captured'], [
        ['Cell error > 25% of avg demand', f.f25.count, pct(f.f25.share, 0), pct(f.f25.captured, 0)],
        ['Cell error > 50% of avg demand', f.f50.count, pct(f.f50.share, 0), pct(f.f50.captured, 0)],
        ['> 25%, A/B items only', f.ab25.count, pct(f.ab25.share, 0), pct(f.ab25.captured, 0)],
        [`|Tracking signal| > ${TS_LIMIT}`, f.bias.count, pct(f.bias.share, 0), pct(f.bias.captured, 0)],
      ]) +
      prose(`<p>The worst 20% of cells hold <b>${pct(f.pareto20, 0)}</b> of all absolute error in units. Note that unit-based capture and percentage thresholds disagree: a small series can breach a % threshold every month while holding few units — which is why value at risk belongs in the rule.${f.biasRows.length ? ` The bias rule flags ${f.biasRows.join(', ')}: errors that are individually modest but consistently one-sided.` : ''}</p>`)) +
    section('Opportunity assessment', 'Exceptions are not only problems — some are growth signals.',
      prose('<p>Market opportunity assessment combines market analysis and customer data to find growth prospects in a market or business area, and turns them into an actionable plan. A run of under-forecast exceptions on one item or channel is often the first sign of such an opportunity.</p>') +
      table(['Type of market opportunity', 'How growth is achieved', 'Bike-company illustration'], [
        ['Grow the existing business', 'Strengthen the current business: market share, pricing, geographic expansion. The simplest form; needs good knowledge of market, customers and competitors.', 'Open a third DC to serve a new region with CITY-BIKE.'],
        ['Grow new business', 'Diversify into new products or services, related or not — including uncontested markets ("blue ocean") or acquisitions.', 'Launch a cargo-bike line for delivery firms.'],
        ['Grow the periphery of the existing business', '"Edge" strategy: monetise existing assets and offerings in new ways to reduce risk and raise return on investment.', 'Sell E-KIT conversion kits and servicing to owners of older bikes.'],
      ])) +
    section('Ways to achieve top-line growth', 'Top-line growth = growth in revenue.',
      cards([
        { color: C.teal, title: 'Know your ideal customer', body: 'Segment demand by customer and channel; plan for the customers you most want to win.' },
        { color: C.blue, title: 'Understand the competition', body: 'Competitor stock-outs, launches and prices are demand drivers — sense them.' },
        { color: C.amber, title: 'Know your brand', body: 'Be clear what the brand stands for and where it sits on price and positioning. That sets the realistic share of a market a top-down forecast can claim — a premium e-bike brand should not plan on mass-market volumes.' },
        { color: C.pink, title: 'Build brand awareness', body: 'Marketing initiatives as planned demand inputs, measured after the event.' },
        { color: C.green, title: 'Create referrals', body: 'Word of mouth, reviews and loyalty or refer-a-friend schemes bring in customers the campaign calendar did not. After a well-received launch, expect a second wave of demand from referrals and plan it as a driver rather than calling it an exception.' },
      ])) +
    section('Common misconceptions', '',
      table(['Belief', 'Reality'], [
        ['A good planner reviews every series.', 'Nobody can, at scale. Automate the normal, review the exceptional.'],
        ['One threshold for all series.', 'Intermittent C-items breach any tight % threshold constantly; set rules by segment.'],
        ['A tighter threshold is always safer.', 'It floods the worklist; flagged items stop being read. Calibrate to capacity.'],
        ['Exceptions are always errors.', 'Some are opportunities — sustained under-forecasting can signal growth.'],
      ])) +
    section('In o9', '',
      prose('<p>Exception management and collaboration appear in the o9 product guide as named capabilities; this path teaches them at map level in <a href="#dp-collab-exceptions">Collaboration & Exceptions</a>. The grid here is an illustration on the engine\'s own backtest errors, not o9\'s exception engine.</p>'))
  );
}
