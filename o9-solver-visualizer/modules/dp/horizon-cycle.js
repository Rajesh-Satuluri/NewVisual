// dp/horizon-cycle.js — Horizon, Cycle & Versions (Framing the Forecast).
// Canvas: a rolling timeline. Every planning cycle re-forecasts the next h
// months with the engine's best-fit model for the series, so the same target
// month is forecast h times (lag h … lag 1). The top chart draws every
// version; the bottom-left bars show how the forecast for the chosen target
// changed from cycle to cycle; the bottom-right ladder shows how the longest
// lead time sets the horizon h. Versions and lag accuracy come from
// sim/dp/consensus.js (versions, atLag, lagAccuracy).
import { createModuleShell, createIQSection } from '../../components/module-shell.js';
import { clear, drawLineChart, drawBars, drawLegend, canvasPoint, DPV, fmt, pct } from '../../components/dp-viz.js';
import { versions, atLag, lagAccuracy } from '../../sim/dp/consensus.js';
import { getRun, groupOf, C, cards, table, section, prose, scroll, canvasBlock, explainer, slider, select, button } from './shared.js';

const SERIES = [
  { value: 'E-BIKE@DC-SOUTH', label: 'E-BIKE @ DC-SOUTH — trending' },
  { value: 'CITY-BIKE@DC-SOUTH', label: 'CITY-BIKE @ DC-SOUTH — seasonal' },
  { value: 'HELMET@DC-NORTH', label: 'HELMET @ DC-NORTH — stable' },
  { value: 'KIDS-BIKE@DC-NORTH', label: 'KIDS-BIKE @ DC-NORTH — promo-driven' },
];
const CADENCE = [
  { value: '1', label: 'Monthly cycle' },
  { value: '2', label: 'Every 2 months' },
  { value: '3', label: 'Quarterly cycle' },
];
const CYCLES = 16;   // cycles kept in the timeline (the last 16 months of history)

// ── Pure helpers (tested) ───────────────────────────────────────────────────
// The supply chain behind the bikes: the slowest activity sets how far ahead
// the forecast must see (the longest lead time among the activities).
export function activities(supplierLt = 4) {
  return [
    { name: 'Frames & motors from supplier', lt: supplierLt },
    { name: 'Assembly at the plant', lt: 1 },
    { name: 'Plant → DC transport', lt: 1 },
    { name: 'DC → store replenishment', lt: 0.25 },
  ];
}
export const horizonNeeded = acts => Math.max(...acts.map(a => a.lt));
/** How many versions exist for one target: horizon ÷ cycle length, rounded up. */
export const versionsPerTarget = (horizon, cycleEvery = 1) => Math.ceil(horizon / cycleEvery);
/** Day-n cycle: made on day n, covers days n … n + H − 1 (the window rolls by one). */
export const cycleWindow = (day, horizon) => ({ made: day, from: day, to: day + horizon - 1 });

// Versions for one series: the engine's winning model refit at every cycle.
const CACHE = new Map();
export function seriesVersions(key, h, run = getRun()) {
  const id = `${key}|${h}`;
  if (CACHE.has(id) && run === getRun()) return CACHE.get(id);
  const g = run.groups.find(x => x.key === key);
  const y = g.cleansed.slice(g.offset);
  const vers = versions(y, g.winner.name, g.fixedFor[g.winner.name] || {}, { cycles: CYCLES, h });
  const out = { g, y, actual: g.history.slice(g.offset), vers, model: g.winner.label };
  if (run === getRun()) CACHE.set(id, out);
  return out;
}

export function FACTS(run = getRun()) {
  const la = (key, h) => { const s = seriesVersions(key, h, run); return lagAccuracy(s.vers, s.actual, h); };
  const city = la('CITY-BIKE@DC-SOUTH', 6), ebike = la('E-BIKE@DC-NORTH', 6);
  const s = seriesVersions('E-BIKE@DC-SOUTH', 6, run);
  const dec = run.history - 1;
  const decVals = [6, 5, 4, 3, 2, 1].map(l => atLag(s.vers, dec, l)).filter(v => v != null);
  return {
    m2Versions: versionsPerTarget(21, 1),          // 21-day horizon, daily cycle → 21 versions
    cityLag1: city[0].wmape, cityLag6: city[5].wmape,
    ebikeLag1: ebike[0].wmape, ebikeLag6: ebike[5].wmape,
    ebikeDecVersions: decVals.length,
    ebikeDecRange: Math.max(...decVals) - Math.min(...decVals),
    ebikeDecActual: s.actual[dec],
    ebikeDecLag6: decVals[0], ebikeDecLag1: decVals.at(-1),
    horizonDefault: horizonNeeded(activities(4)),
  };
}

export const IQ = [
  { q: 'How do you decide the forecast horizon?',
    a: `<p><strong>From the decisions the forecast feeds. The course defines the forecast horizon as the longest lead time among all the supply chain activities that act on the forecast: if the slowest step takes four months, a forecast that only looks two months ahead is too late for it.</strong></p>
<ul>
<li><strong>Expected order lead time:</strong> how long customers are willing to wait for an order.</li>
<li><strong>Customer service level:</strong> the share of orders the business can fill within that expected order lead time.</li>
<li><strong>Activity lead time:</strong> the time each supply chain step takes before the product reaches the customer: buying, packaging, moving between DCs and so on.</li>
<li><strong>The gap:</strong> whenever an activity takes longer than the customer will wait, it has to be started on a forecast. The slowest such activity sets the horizon.</li>
</ul>
<p><strong>Example (the course's restaurant case):</strong> each activity has its own lead time and cycle.</p>
<table>
<tr><th>Activity</th><th>Lead time</th><th>Cycle</th></tr>
<tr><td>Move buns and burgers from the central DC to a store</td><td>2 days</td><td>Every day</td></tr>
<tr><td>Buy buns and burgers from the vendor into the DC</td><td>1 week</td><td>Every week</td></tr>
<tr><td>Plan store labour capacity</td><td>3 weeks</td><td>Every week</td></tr>
</table>
<p><strong>Why does this matter?</strong> Different decisions need different horizons, so one company often runs several forecasts at different horizons and grains. In this module's canvas the default chain gives a <strong>4-month</strong> horizon: the supplier step dominates, and the faster steps do not change it.</p>
<p><strong>Key takeaway:</strong> the horizon is set by the longest lead time of the decisions the forecast drives.</p>`,
    tip: 'Say "longest lead time of the decision it feeds", and give one short-horizon and one long-horizon example.' },
  { q: 'What is a forecast version, and why keep them?',
    a: `<p><strong>Each planning cycle publishes a new forecast for the whole horizon, and the one it replaces is kept as a version. Because horizons overlap, every future period is forecast several times, and keeping those versions is the only way to measure accuracy at the lag where supply actually committed.</strong></p>
<ul>
<li><strong>How many versions:</strong> horizon ÷ cycle length. A monthly cycle with a 6-month horizon gives 6 versions of each month (lag 6 down to lag 1); the course's 21-day horizon with a daily cycle gives 21.</li>
<li><strong>Accuracy by lag:</strong> if supply commits 6 months ahead, the lag-6 version is the one that drove the decision. Scoring only lag 1 overstates the accuracy supply received.</li>
<li><strong>Instability:</strong> how much a target period moved between cycles. Large swings make supply nervous.</li>
<li><strong>Forecast value added:</strong> each process step (stat, sales, consensus) can only be compared fairly at the same lag.</li>
</ul>
<p><strong>Example (this module's engine data):</strong></p>
<ul>
<li><strong>CITY-BIKE @ DC-NORTH:</strong> WMAPE is <strong>5.1%</strong> at lag 1 but <strong>6.8%</strong> at lag 6.</li>
<li><strong>E-BIKE @ DC-SOUTH, Dec Y3:</strong> forecast 6 times, with versions spanning <strong>14.9</strong> units. The lag-6 forecast was <strong>96.7</strong>, the lag-1 forecast <strong>106.8</strong>, and the actual <strong>96</strong>: the newest version is not automatically the best.</li>
<li><strong>E-BIKE @ DC-NORTH:</strong> lag-6 WMAPE (<strong>5.3%</strong>) is lower than lag 1 (<strong>8.4%</strong>) on this sample, so error does not always grow with lag; lag curves have to be measured.</li>
</ul>
<p><strong>Key takeaway:</strong> versions let you score the forecast that drove each decision, and see how much the plan moved before it arrived.</p>`,
    tip: 'Define lag precisely (lag 1 is the forecast made the period before), and say supply is judged at its commitment lag.' },
  { q: 'Day-0, Day-1, Day-2 cycles — what changes from one to the next?',
    a: `<p><strong>The forecast window rolls forward by one bucket each cycle. Day 1's cycle drops the day that is now history, adds one new day at the far end, and re-forecasts every day in between with one more actual in hand.</strong></p>
<ul>
<li><strong>Day-0 cycle:</strong> forecasts days 1 to H (H = the horizon).</li>
<li><strong>Day-1 cycle:</strong> forecasts days 2 to H + 1. Day 1 has become history; day H + 1 is new.</li>
<li><strong>The overlap:</strong> days 2 to H are forecast by both cycles. That overlap is what creates versions.</li>
</ul>
<p><strong>Example (the course's case, 21-day horizon, daily cycle):</strong></p>
<table>
<tr><th>Cycle</th><th>Window</th></tr>
<tr><td>Day 1</td><td>Days 1–21</td></tr>
<tr><td>Day 2</td><td>Days 2–22</td></tr>
<tr><td>Day 3</td><td>Days 3–23</td></tr>
</table>
<p>By the time any given day arrives, it has been forecast <strong>21</strong> times, once in every cycle whose window contained it.</p>
<p><strong>Key takeaway:</strong> a rolling window means overlapping forecasts; number of versions = horizon ÷ cycle length.</p>`,
    tip: 'Draw the rolling window: interviewers like candidates who can show the overlap rather than just name it.' },
  { q: 'Should you refresh the forecast as often as possible?',
    a: `<p><strong>Not automatically. A faster cycle uses newer actuals, which usually helps the near term, but it also creates more versions to govern, more plan changes for supply to react to, and more work for planners. Match the cycle to how often the decisions it feeds can actually change.</strong></p>
<ul>
<li><strong>Gain:</strong> each cycle starts from the latest data, so near-term periods are usually forecast better.</li>
<li><strong>Cost, nervousness:</strong> every run can move the plan, and supply reacts to every move, even when the change is noise.</li>
<li><strong>Cost, governance:</strong> more versions to store, score and explain, and more planner review time.</li>
<li><strong>Protection:</strong> time fences keep the near-term plan from changing inside the lead time, however often the forecast is refreshed.</li>
</ul>
<p><strong>Example (the course's case):</strong> store replenishment moves every day, so it is forecast every day; vendor purchasing and labour planning move weekly, so a weekly cycle is enough for them.</p>
<p><strong>What is the trade-off?</strong> Responsiveness against plan stability. A daily cycle pays off where decisions are daily; for a monthly purchasing decision it adds changes without adding decisions.</p>
<p><strong>Key takeaway:</strong> the cycle follows the decision cadence, and time fences protect the near term.</p>`,
    tip: 'Balance responsiveness against plan stability, and mention time fences.' },
];

export function mount(container) {
  container.innerHTML = createModuleShell({
    tag: 'Demand Planning · Framing the Forecast',
    title: 'Horizon, Cycle & Versions',
    subtitle: 'How far ahead to look is set by lead time; how often to re-forecast is the planning cycle. Because cycles overlap, every future month is forecast several times — and those versions are what let you measure accuracy by lag.',
    tabs: [
      { id: 'live', label: '📆 Rolling versions' },
      { id: 'horizon', label: '⏱️ Horizon & lead time', content: horizonTab() },
      { id: 'cycle', label: '🔁 Cycles & versions', content: cycleTab() },
      { id: 'iq', label: '🎯 Interview Q&A' },
    ],
  });
  container.querySelector('#tab-iq').innerHTML = createIQSection(IQ);
  return buildCanvas(container);
}

function buildCanvas(container) {
  const tab = container.querySelector('#tab-live');
  const run = getRun();
  const N = run.history;
  tab.innerHTML = canvasBlock({
    id: 'hz',
    height: 480,
    caption: 'Top: the white line is the series\' actual history; every faint violet line is one <b>forecast version</b> — the engine\'s best-fit model refit at that cycle with only the months before it, covering the next <b>h</b> months. The highlighted cycle is teal, the dashed amber line marks the <b>target month</b>, and the amber dots are every forecast ever made for it. Bottom-left: those forecasts in order, oldest (lag h) to newest (lag 1), against the actual. Bottom-right: the supply chain\'s lead times — the longest one sets h.',
    controls: select('hz-series', 'Series', SERIES, SERIES[0].value) + slider('hz-lt', 'Longest lead time h (months)', 2, 6, 1, 6) + select('hz-cad', 'Cadence', CADENCE, '1'),
    controls2: slider('hz-target', 'Target month', N - 12, N + 4, 1, N - 1) + slider('hz-cycle', 'Highlight cycle', N - CYCLES, N - 1, 1, N - 6) + button('hz-step', '▶ Next cycle') + button('hz-latest', 'Latest cycle'),
  }) + explainer(`
    <h3>What you're watching</h3>
    <p>Each cycle is a snapshot: the model sees history up to that month and forecasts the next <strong>h</strong> months. Move <strong>Highlight cycle</strong> and the teal version rolls forward one month — the Day-0 → Day-1 → Day-2 idea at a monthly grain. Every target month therefore collects one forecast per cycle that could reach it: with a monthly cadence that is <strong>h versions</strong>; with a quarterly cadence about h ÷ 3.</p>
    <p>The bars are the forecast for one month as it was revised over time. Far-out forecasts (high lag) know less; the lag-1 forecast has the most recent actual. Whether error really falls with lag is an empirical question — the cards measure it on this series, and on a small sample it does not always hold.</p>
    <p><b>Interview angle:</b> "Which lag do you measure accuracy at?" — the lag at which the supply decision is frozen (the lead time), not lag 1, which flatters the forecast.</p>`);

  const canvas = tab.querySelector('#hz-canvas');
  const ctx = canvas.getContext('2d');
  const $ = s => tab.querySelector(s);
  let key = SERIES[0].value, h = 6, cad = 1, target = N - 1, cyc = N - 6, hover = null, geo = null;

  // Cycles that ran under the chosen cadence (aligned so the latest cycle runs).
  const ran = v => ((N - 1 - v.cycle) % cad) === 0;

  function draw() {
    const S = seriesVersions(key, h);
    const shown = S.vers.filter(ran);
    const from = N - CYCLES - 4;                        // window start for the chart
    const labels = run.labels.slice(from, N + h);
    const rel = t => t - from;
    clear(ctx);
    drawLegend(ctx, 56, 14, [
      { label: 'Actual', color: DPV.actual }, { label: 'Earlier versions', color: DPV.fitted },
      { label: 'Highlighted cycle', color: DPV.forecast }, { label: 'Forecasts for the target', color: DPV.warn, kind: 'dot' },
    ]);
    const series = [{ values: S.actual.slice(from, N), color: DPV.actual, width: 1.8, dots: true, dotR: 1.6 }];
    for (const v of shown) if (v.cycle !== cyc) series.push({ values: v.forecast, from: rel(v.cycle), color: 'rgba(167,139,250,0.5)', width: 1.1 });
    const hv = S.vers.find(v => v.cycle === cyc);
    if (hv) series.push({ values: hv.forecast, from: rel(hv.cycle), color: DPV.forecast, width: 2.6 });
    const tgtVals = [];
    for (let lag = h; lag >= 1; lag--) {
      const v = shown.find(x => x.cycle === target - lag + 1);
      if (v && v.forecast[lag - 1] != null) tgtVals.push({ lag, f: v.forecast[lag - 1] });
    }
    geo = drawLineChart(ctx, { x: 56, y: 30, w: 744, h: 210 }, {
      labels, series,
      windows: [{ from: rel(N), to: rel(N + h - 1), color: DPV.forecast, alpha: 0.06 }],
      vlines: [{ t: rel(target), color: DPV.warn }, ...(hv ? [{ t: rel(cyc), color: DPV.forecast, dash: [2, 3] }] : [])],
      markers: tgtVals.map(x => ({ t: rel(target), v: x.f, color: DPV.warn, shape: 'dot' })),
      cursor: hover == null ? null : rel(hover), labelEvery: 2,
    });
    {
      const tx = geo.xOf(rel(target)), right = tx > 700;
      ctx.fillStyle = DPV.warn; ctx.font = 'bold 9px system-ui'; ctx.textBaseline = 'top'; ctx.textAlign = right ? 'right' : 'left';
      ctx.fillText(`target ${run.labels[target]}`, tx + (right ? -4 : 4), 32);
      ctx.fillStyle = DPV.forecast; ctx.textAlign = 'right'; ctx.fillText('future →', geo.xOf(rel(N + h - 1)), 228);
      if (hv) { const cx = geo.xOf(rel(cyc)); ctx.fillStyle = DPV.forecast; ctx.textAlign = cx > 700 ? 'right' : 'left'; ctx.textBaseline = 'bottom'; ctx.fillText(`cycle ${run.labels[cyc]}`, cx + (cx > 700 ? -4 : 4), 236); }
    }

    // bottom-left: forecasts for the target by lag
    ctx.fillStyle = DPV.text; ctx.font = 'bold 10px system-ui'; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    const act = target < N ? S.actual[target] : null;
    ctx.fillText(`Every forecast made for ${run.labels[target]} (oldest → newest)${act != null ? ` · dashed = actual ${fmt(act)}` : ''}`, 56, 282);
    const vals = tgtVals.map(x => x.f);
    const bars = drawBars(ctx, { x: 56, y: 298, w: 400, h: 140 }, {
      labels: tgtVals.map(x => `lag ${x.lag}`), values: vals,
      yMin: 0, yMax: Math.max(1, ...vals, act ?? 0) * 1.15,
      colorOf: (_, i) => (tgtVals[i].lag === target - cyc + 1 ? DPV.forecast : C.violet),
    });
    if (act != null) {
      const y = bars.yOf(act);
      ctx.strokeStyle = DPV.actual; ctx.setLineDash([5, 3]); ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(56, y); ctx.lineTo(456, y); ctx.stroke(); ctx.setLineDash([]);
    } else {
      ctx.fillStyle = DPV.muted; ctx.font = '9px system-ui'; ctx.textAlign = 'right'; ctx.fillText('no actual yet — target is in the future', 454, 306);
    }
    if (!vals.length) { ctx.fillStyle = DPV.muted; ctx.textAlign = 'center'; ctx.fillText('no version in the timeline reaches this month', 256, 370); }

    // bottom-right: lead-time ladder
    const acts = activities(h);
    const H = horizonNeeded(acts);
    const lx = 500, lw = 290, ly = 298;
    ctx.fillStyle = DPV.text; ctx.font = 'bold 10px system-ui'; ctx.textAlign = 'left';
    ctx.fillText('Lead time of each activity (months)', lx, 282);
    const sx = v => lx + 120 + (v / 6) * (lw - 130);
    acts.forEach((a, i) => {
      const y = ly + 8 + i * 30;
      ctx.fillStyle = DPV.muted; ctx.font = '9px system-ui'; ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
      ctx.fillText(a.name.length > 22 ? a.name.slice(0, 21) + '…' : a.name, lx + 114, y + 7);
      ctx.fillStyle = a.lt === H ? DPV.warn : C.slate; ctx.globalAlpha = 0.85;
      ctx.fillRect(sx(0), y, sx(a.lt) - sx(0), 14); ctx.globalAlpha = 1;
      ctx.fillStyle = DPV.text; ctx.textAlign = 'left'; ctx.fillText(a.lt < 1 ? '1 wk' : `${a.lt} mo`, sx(a.lt) + 4, y + 7);
    });
    ctx.strokeStyle = DPV.warn; ctx.setLineDash([4, 3]);
    ctx.beginPath(); ctx.moveTo(sx(H), ly); ctx.lineTo(sx(H), ly + 126); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = DPV.warn; ctx.font = 'bold 10px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    ctx.fillText(`horizon = ${H} months`, Math.min(sx(H), lx + lw - 40), ly + 142);

    // read-outs
    $('#hz-lt-val').textContent = h;
    $('#hz-target-val').textContent = run.labels[target];
    $('#hz-cycle-val').textContent = run.labels[cyc];
    const la = lagAccuracy(shown, S.actual, h);
    const range = vals.length ? Math.max(...vals) - Math.min(...vals) : NaN;
    $('#hz-status').textContent = hover == null
      ? `${S.model} refit at ${S.vers.length} cycles · ${vals.length} version${vals.length === 1 ? '' : 's'} reach ${run.labels[target]} · hover the chart to read a month`
      : `${run.labels[hover]} · ${hover < N ? `actual ${fmt(S.actual[hover])}` : 'future'}${hv && hover >= cyc && hover < cyc + h ? ` · highlighted version ${fmt(hv.forecast[hover - cyc], 1)} (lag ${hover - cyc + 1})` : ''}`;
    $('#hz-ledger').innerHTML = cards([
      { color: C.amber, title: 'Versions of the target', body: `<b>${vals.length}</b> forecasts for ${run.labels[target]} (horizon ${h}, cadence every ${cad} month${cad > 1 ? 's' : ''} → up to ${versionsPerTarget(h, cad)}). They span <b>${fmt(range, 1)}</b> units${act != null ? ` around an actual of <b>${fmt(act)}</b>` : ''}.` },
      { color: C.teal, title: 'Lag-1 vs lag-' + h + ' error', body: `WMAPE <b>${pct(la[0].wmape)}</b> at lag 1 (n = ${la[0].n}) vs <b>${pct(la[h - 1].wmape)}</b> at lag ${h} (n = ${la[h - 1].n}). ${la[h - 1].wmape > la[0].wmape ? 'Far-out forecasts are worse here, as usual.' : 'Here the far-out forecasts are not worse — small samples do that; measure, don\'t assume.'}` },
      { color: C.violet, title: 'Model behind the versions', body: `<b>${S.model}</b> — the engine's best fit for ${key}, re-tuned on the data available at each cycle (no peeking at later months).` },
      { color: C.blue, title: 'Horizon from lead time', body: `Longest activity lead time <b>${H} months</b>, so each cycle must forecast at least ${H} months ahead; anything shorter leaves the slowest decision blind.` },
    ]);
  }

  const setCycle = c => { cyc = Math.max(N - CYCLES, Math.min(N - 1, c)); $('#hz-cycle').value = cyc; draw(); };
  $('#hz-series').addEventListener('change', e => { key = e.target.value; draw(); });
  $('#hz-lt').addEventListener('input', e => { h = +e.target.value; draw(); });
  $('#hz-cad').addEventListener('change', e => { cad = +e.target.value; draw(); });
  $('#hz-target').addEventListener('input', e => { target = +e.target.value; draw(); });
  $('#hz-cycle').addEventListener('input', e => setCycle(+e.target.value));
  $('#hz-step').addEventListener('click', () => setCycle(cyc >= N - 1 ? N - CYCLES : cyc + 1));
  $('#hz-latest').addEventListener('click', () => setCycle(N - 1));
  canvas.addEventListener('mousemove', e => {
    if (!geo) return; const p = canvasPoint(canvas, e);
    hover = p.y < 250 ? geo.tAt(p.x) + (N - CYCLES - 4) : null; draw();
  });
  canvas.addEventListener('mouseleave', () => { hover = null; draw(); });
  draw();
  return null;
}

function horizonTab() {
  const f = FACTS();
  return scroll(
    section('Three lead times to keep apart', 'The horizon question starts with lead times — but not all lead times are the same thing.',
      table(['Term', 'What it measures', 'Bike example'], [
        ['Expected order lead time', 'How long a customer is willing to wait between ordering and receiving.', 'A shop expects a CITY-BIKE restock within a week.'],
        ['Customer service level', 'Share of orders fulfilled within the expected order lead time.', '95 of 100 store orders delivered inside the week → 95%.'],
        ['Activity lead time', 'Time an activity in the chain takes before the product is available downstream.', 'Frames and motors take four months from the supplier.'],
      ])) +
    section('The rule', 'The forecast horizon is the longest lead time among the supply chain activities the forecast drives.',
      prose(`<p>If the customer waits one week but the slowest activity takes four months, the gap must be bridged by a decision taken on a forecast four months ahead. In the canvas the default chain gives a horizon of <b>${f.horizonDefault} months</b>: the supplier step dominates and the faster steps (assembly, transport, store replenishment) do not change it.</p>
      <p>This is why the horizon and the service level are linked: a high service level inside a short customer lead time is only possible if supply was committed a full activity lead time earlier — on the forecast.</p>`)) +
    section('Forward-looking, not backward-looking', '',
      cards([
        { color: C.teal, title: 'Forward-looking forecast', body: 'Every cycle looks ahead from "today" across the horizon. Day −1, −2, … are history used to fit; day 1 … H are what the forecast must cover.' },
        { color: C.amber, title: 'One horizon per decision', body: 'Store labour might need a few weeks at store × day; supplier orders months at item × DC × week; capacity and budget a year or more at family × month. Same demand, several horizons and grains.' },
        { color: C.violet, title: 'Beyond the horizon', body: 'Forecasting further than any decision needs costs effort and adds noise nobody uses. Forecasting less far than the slowest decision leaves that decision on guesswork.' },
      ])) +
    section('Common misconceptions', '',
      table(['Belief', 'Reality'], [
        ['The horizon is a fixed company setting (e.g. 12 months).', 'It follows the decisions: the longest lead time a forecast drives. Different processes use different horizons.'],
        ['Add up every lead time in the chain to get the horizon.', 'The course rule is the longest activity lead time. If activities run in sequence on the same material, planners look at the cumulative path — know which one your process uses.'],
        ['Short customer lead times mean a short forecast horizon.', 'The opposite pressure: the shorter the customer will wait, the more must be committed ahead on the forecast.'],
      ])) +
    section('Interview angle', '',
      prose('<p>A crisp answer names the decision ("supplier orders for frames"), its lead time ("four months"), and therefore the horizon and the lag that matters for accuracy ("lag 4"). That chain — decision → lead time → horizon → lag — is what interviewers listen for.</p>'))
  );
}

function cycleTab() {
  const f = FACTS();
  const H = 21;
  const rows = [0, 1, 2].map(d => { const w = cycleWindow(d, H); return [`Day-${d} cycle`, `Day ${w.made}`, `Day ${w.from} … Day ${w.to}`, d === 0 ? '—' : `drops Day ${d - 1}, adds Day ${w.to}`]; });
  return scroll(
    section('Day-0, Day-1, Day-2: the rolling window', `A daily cycle with a ${H}-day horizon. Each cycle starts one day later and covers the same number of days.`,
      table(['Cycle', 'Made on', 'Covers', 'Change vs previous'], rows)) +
    section('Why versions pile up', '',
      prose(`<p>The windows overlap, so a given day is forecast by every cycle whose window contains it. With a ${H}-day horizon and a daily cycle that is <b>${f.m2Versions} versions</b> of the same day by the time it arrives. In general the count is horizon ÷ cycle length, rounded up — a monthly cycle with a 6-month horizon gives 6 versions; a quarterly cycle gives 2.</p>`)) +
    section('What versions are for', 'On CITY-BIKE @ DC-SOUTH, refitting the engine\'s best-fit model at each monthly cycle with a 6-month horizon:',
      cards([
        { color: C.teal, title: 'Accuracy by lag', body: `WMAPE at lag 1 is <b>${pct(f.cityLag1)}</b>; at lag 6 it is <b>${pct(f.cityLag6)}</b>. The forecast that drives a 6-month supply commitment is the lag-6 one — scoring only lag 1 would overstate the accuracy supply actually got.` },
        { color: C.amber, title: 'Instability', body: `On E-BIKE @ DC-SOUTH, Dec Y3 was forecast <b>${f.ebikeDecVersions}</b> times; the versions span <b>${fmt(f.ebikeDecRange, 1)}</b> units. The lag-6 forecast was ${fmt(f.ebikeDecLag6, 1)}, the lag-1 forecast ${fmt(f.ebikeDecLag1, 1)}, the actual <b>${fmt(f.ebikeDecActual)}</b> — the newest version is not automatically the best, and swings between cycles make supply nervous.` },
        { color: C.red, title: 'Error does not always grow with lag', body: `On E-BIKE @ DC-NORTH the lag-6 WMAPE (<b>${pct(f.ebikeLag6)}</b>) is actually lower than lag 1 (<b>${pct(f.ebikeLag1)}</b>) over this 16-cycle sample. Lag curves are measured, not assumed — and need enough cycles to be trusted.` },
      ])) +
    section('Choosing the cycle', '',
      table(['Faster cycle (e.g. weekly)', 'Slower cycle (e.g. monthly)'], [
        ['Uses the newest actuals; better near-term accuracy', 'Fewer versions to govern; calmer plans'],
        ['More plan changes for supply to absorb', 'Slower reaction to a real shift in demand'],
        ['More planner effort per period', 'Fits an S&OP rhythm and budget calendar'],
      ])) +
    section('Common misconceptions', '',
      table(['Belief', 'Reality'], [
        ['Only the latest forecast matters; old versions can be overwritten.', 'Without stored versions you cannot measure lag accuracy, bias by lag or FVA.'],
        ['Lag 1 accuracy is the KPI.', 'Measure at the lag where the decision is frozen — usually the lead time.'],
        ['A forecast that changes every cycle is responsive, so it is good.', 'Revisions inside the lead time are churn; time fences limit them.'],
      ]))
  );
}
