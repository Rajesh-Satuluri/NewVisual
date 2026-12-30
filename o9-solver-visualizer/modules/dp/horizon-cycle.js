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
    a: 'From the decisions the forecast feeds. The horizon must reach at least as far as the <strong>longest lead time</strong> among the supply chain activities that act on it — if frames take four months to arrive, a forecast that only sees two months ahead is useless for ordering frames. Different decisions need different horizons (store labour a few weeks, capacity and budgets a year or more), which is why one company often runs several horizons at different grains. The service level sets the stakes: the share of orders you can fill within the customer\'s expected order lead time depends on commitments made a full supply lead time earlier, so those commitments need a forecast that far out.',
    tip: 'Say "longest lead time of the decision it feeds" and give one short-horizon and one long-horizon example.' },
  { q: 'What is a forecast version, and why keep them?',
    a: 'Each planning cycle publishes a new forecast for the next h periods, and the old ones are frozen as <strong>versions</strong>. With a monthly cycle and a 6-month horizon every target month is forecast six times — at lag 6, 5, …, 1. Keeping them is the only way to measure <strong>accuracy by lag</strong> (the lag at which supply actually commits is the one that matters), to see forecast instability (how much a target moved between cycles), and to compute FVA of each process step on a like-for-like basis.',
    tip: 'Define lag precisely: lag = target − cycle + 1 in the tool; lag 1 is the forecast made the period before.' },
  { q: 'Day-0, Day-1, Day-2 cycles — what changes from one to the next?',
    a: 'The window rolls forward by one bucket. The Day-0 cycle covers day 0 through day H−1; the Day-1 cycle drops day 0 (it is now history), adds day H, and re-forecasts every day in between with one more actual in hand. The overlap is what creates versions: with a 21-day horizon and a daily cycle, any given day has been forecast 21 times by the time it arrives.',
    tip: 'Draw the rolling window; interviewers like candidates who can show the overlap rather than just name it.' },
  { q: 'Should you refresh the forecast as often as possible?',
    a: 'Not automatically. A faster cycle uses newer actuals, which usually helps the near term, but it also creates more versions to govern, more nervousness for supply (plans change every run) and more work for planners. The cycle should match how often decisions can actually change — and near-term changes are usually protected with time fences so the plan does not churn inside the lead time.',
    tip: 'Balance responsiveness against plan stability; mention time fences.' },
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
