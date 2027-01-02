// dp/data-foundation.js — DP Foundation & Data Model (o9 DP Platform, map level).
// Canvas: one forecast iteration of this tool's engine, replayed from its own
// trace (runForecast().trace, EVENT_TYPES). Source tables (leaf history,
// drivers, calendar) feed the input model at the forecast level; each row is
// one forecast-level series, each column one pipeline stage, and every cell
// lights up when the replay reaches the trace event that produced it, with
// that event's real numbers. Change the forecast level, the outlier detector
// or the master data (realign E-KIT's DC-SOUTH history into DC-NORTH, or take
// SPARE-WHEEL out of the active assortment) and the engine re-runs.
// The o9 Guide names DP Foundation capabilities (input data model, history
// and forecast realignment, active assortment) without documenting them; the
// realignment and assortment shown here are the standard concepts, applied to
// the illustrative dataset.
import { createModuleShell, createIQSection } from '../../components/module-shell.js';
import { clear, drawLineChart, drawLegend, canvasPoint, DPV, fmt, pct } from '../../components/dp-viz.js';
import { runForecast, EVENT_TYPES } from '../../sim/dp-engine.js';
import { DATASET } from '../../sim/dp/series.js';
import { getRun, C, cards, table, section, prose, scroll, canvasBlock, explainer, slider, select, button, later } from './shared.js';

export const STAGES = [
  { type: 'cleanse', label: 'Cleanse' }, { type: 'segment', label: 'Segment' }, { type: 'rule', label: 'Rule' },
  { type: 'backtest', label: 'Backtest' }, { type: 'best-fit', label: 'Best fit' }, { type: 'forecast', label: 'Forecast' },
  { type: 'disaggregate', label: 'Disaggregate' }, { type: 'lag-accuracy', label: 'Lag acc.' }, { type: 'fva', label: 'FVA' },
  { type: 'consensus', label: 'Consensus' },
];
export const GLOBAL = ['start', 'aggregate', 'rollup', 'end'];

export const CHANGES = [
  { value: 'none', label: 'No master-data change' },
  { value: 'realign', label: 'Realign E-KIT history: DC-SOUTH → DC-NORTH' },
  { value: 'assortment', label: 'SPARE-WHEEL leaves the active assortment' },
];

/** The dataset after a master-data change. Pure: returns a new dataset object. */
export function foundationDataset(change = 'none', ds = DATASET) {
  if (change === 'realign') {
    return { ...ds, series: ds.series.map(s => (s.item === 'E-KIT' && s.location === 'DC-SOUTH'
      ? { ...s, location: 'DC-NORTH', id: 'E-KIT@DC-NORTH/RETAIL·ex-SOUTH' } : s)) };
  }
  if (change === 'assortment') return { ...ds, series: ds.series.filter(s => s.item !== 'SPARE-WHEEL') };
  return ds;
}

/** History realignment by hand: move `share` of one location's history into another's. */
export function realignHistory(series, item, from, to, share = 1) {
  const pick = loc => series.filter(s => s.item === item && s.location === loc).map(s => s.history);
  const add = rows => rows.reduce((acc, h) => acc.map((v, t) => v + h[t]), Array(rows[0].length).fill(0));
  const src = add(pick(from)), dst = add(pick(to));
  return { from: src.map(v => v * (1 - share)), to: dst.map((v, t) => v + src[t] * share) };
}

const key = (level, det, change) => `dpf|${level}|${det}|${change}`;
export function runFor(level = 'item-location', detector = 'rolling', change = 'none') {
  return runForecast(foundationDataset(change), { forecastLevel: level, detector });
}

/**
 * The grid the canvas draws: for each forecast-level group and stage, the
 * trace events that belong to it and the step at which the cell is complete.
 * A stage with no event for a group (no outlier found, one leaf so nothing to
 * split) completes when that stage completes for every group.
 */
export function grid(run) {
  const tr = run.trace;
  const stageEnd = {};
  STAGES.forEach((s, i) => {
    const steps = tr.filter(e => e.type === s.type || (s.type === 'cleanse' && e.type === 'cleanse-skip')).map(e => e.step);
    if (steps.length) stageEnd[s.type] = Math.max(...steps);
    else {   // completes just before the next stage that has events
      const next = STAGES.slice(i + 1).map(x => tr.find(e => e.type === x.type)).find(Boolean);
      stageEnd[s.type] = next ? next.step - 1 : tr.length;
    }
  });
  // cleanse events come before the first segment event; a group without them completes there
  const firstSeg = tr.find(e => e.type === 'segment');
  if (firstSeg) stageEnd.cleanse = firstSeg.step - 1;
  const rows = run.groups.map(g => ({
    key: g.key,
    cells: STAGES.map(s => {
      const evs = tr.filter(e => e.group === g.key && (e.type === s.type || (s.type === 'cleanse' && e.type === 'cleanse-skip')));
      return { type: s.type, events: evs, done: evs.length ? Math.max(...evs.map(e => e.step)) : stageEnd[s.type], first: evs.length ? Math.min(...evs.map(e => e.step)) : stageEnd[s.type] };
    }),
  }));
  return { rows, stageEnd };
}

/** One-line summary of a cell, from its trace events. */
export function cellText(cell, g) {
  const e = cell.events;
  switch (cell.type) {
    case 'cleanse': if (e.some(x => x.type === 'cleanse-skip')) return 'skipped'; return e.length ? (e.length === 1 ? `${e[0].label.replace(' ', '')} ${e[0].from}→${e[0].to}` : `${e.length} fixes`) : 'no change';
    case 'segment': return e[0] ? e[0].segment.split(' ')[0] + ' ' + (e[0].demandClass === 'smooth' ? '' : e[0].demandClass) + (e[0].lifecycle === 'npi' ? 'NPI' : '') : '';
    case 'rule': return e[0] ? `${e[0].candidates.length} models` : '';
    case 'backtest': return e.length ? `${e.filter(x => x.eligible !== false).length} scored` : '';
    case 'best-fit': return e[0] ? e[0].winner.replace('holtWintersMult', 'HW mult').replace('movingAverage', 'mov. avg').replace('seasonalNaive', 'seas. naïve') : '';
    case 'forecast': return e[0] ? `${fmt(e[0].values.reduce((a, b) => a + b, 0) / e[0].values.length, 0)}/mo` : '';
    case 'disaggregate': return e[0] ? `${Object.keys(e[0].shares).length} leaves` : (g.members.length === 1 ? '1 leaf' : '');
    case 'lag-accuracy': return e[0] ? `L1 ${pct(e[0].byLag[0].wmape, 0)}` : '';
    case 'fva': { if (!e[0]) return ''; const s = e[0].steps.find(x => x.name === 'stat'); return `${s.fvaVsPrevious >= 0 ? '+' : ''}${(s.fvaVsPrevious * 100).toFixed(1)} pts`; }
    case 'consensus': return e[0] ? `Σ ${fmt(e[0].total, 0)}` : '';
    default: return '';
  }
}

/** A readable sentence for any trace event (the replay ticker). */
export function describe(e) {
  const p = v => pct(v);
  switch (e.type) {
    case 'start': return `Run starts — ${e.leaves} leaf series, ${e.history} months of history, ${e.horizon}-month horizon, forecast level “${e.forecastLevel}”.`;
    case 'aggregate': return `Input model: leaves aggregated to ${e.level} — ${e.groups.length} series to forecast.`;
    case 'cleanse': return `${e.group}: ${e.label} corrected ${e.from} → ${e.to} (${e.method}).`;
    case 'cleanse-skip': return `${e.group}: cleansing skipped — ${e.reason}.`;
    case 'segment': return `${e.group}: segment ${e.segment} (CoV ${e.cov}, ADI ${e.adi}, lifecycle ${e.lifecycle}).`;
    case 'rule': return `${e.group}: ${e.rule} → candidates ${e.candidates.join(', ')}.`;
    case 'backtest': return e.eligible === false ? `${e.group}: ${e.label} not eligible — ${e.reason}.` : `${e.group}: backtest ${e.label} — ${e.metric} ${p(e.score)} over origins ${e.origins.join(', ')}.`;
    case 'best-fit': return `${e.group}: best fit ${e.label} (${e.metric} ${p(e.score)}).`;
    case 'forecast': return `${e.group}: horizon forecast with ${e.model}; first month ${fmt(e.values[0], 1)}.`;
    case 'disaggregate': return `${e.group}: split to leaves by ${e.window}-month mix — ${Object.entries(e.shares).map(([k, v]) => `${k.split('/')[1] || k} ${pct(v, 0)}`).join(', ')}.`;
    case 'lag-accuracy': return `${e.group}: WMAPE by lag — ${e.byLag.map(l => `L${l.lag} ${pct(l.wmape, 0)}`).join(' · ')}.`;
    case 'fva': return `${e.group}: FVA over ${e.window.from}–${e.window.to} — ${e.steps.map(s => `${s.name} ${p(s.wmape)}`).join(' → ')}.`;
    case 'consensus': return `${e.group}: consensus ${fmt(e.total, 0)} vs stat ${fmt(e.statTotal, 0)} for the horizon.`;
    case 'rollup': return `Roll-up to ${Object.keys(e.levels).length} hierarchy levels — total forecast ${fmt(e.total, 0)}.`;
    case 'end': return `Iteration complete — backtest WMAPE ${p(e.backtestWmape)}, stat vs naïve FVA ${p(e.statVsNaive)}, consensus vs stat ${p(e.consensusVsStat)}.`;
    default: return e.type;
  }
}

/** Data-status checks on the input tables, before any model runs. */
export function dataStatus(ds = DATASET) {
  const N = ds.history;
  const zeros = ds.series.map(s => s.history.filter(v => v === 0).length);
  return {
    leaves: ds.series.length, months: N, horizon: ds.horizon,
    items: new Set(ds.series.map(s => s.item)).size, locations: new Set(ds.series.map(s => s.location)).size,
    lateStart: ds.series.filter(s => s.firstSale > 0).map(s => `${s.id} (first sale ${ds.labels[s.firstSale]})`),
    zeroShare: zeros.reduce((a, b) => a + b, 0) / (ds.series.length * N),
    driverCoverage: ds.series.every(s => s.drivers.holiday.length === N + ds.horizon),
  };
}

let FCACHE = null;
export function FACTS(run = getRun()) {
  if (run === getRun() && FCACHE) return FCACHE;
  const out = computeFacts(run);
  if (run === getRun()) FCACHE = out;
  return out;
}
function computeFacts(run) {
  const count = t => run.trace.filter(e => e.type === t).length;
  const realign = runFor('item-location', 'rolling', 'realign');
  const asst = runFor('item-location', 'rolling', 'assortment');
  const zs = runFor('item-location', 'zscore', 'none');
  const north = r => r.groups.find(g => g.key === 'E-KIT@DC-NORTH');
  const south = run.groups.find(g => g.key === 'E-KIT@DC-SOUTH');
  const rh = realignHistory(DATASET.series, 'E-KIT', 'DC-SOUTH', 'DC-NORTH');
  return {
    eventTypes: EVENT_TYPES.length, events: run.trace.length, groups: run.groups.length,
    counts: Object.fromEntries(EVENT_TYPES.map(t => [t, count(t)])),
    cleanses: run.trace.filter(e => e.type === 'cleanse').map(e => ({ group: e.group, label: e.label, from: e.from, to: e.to })),
    zscoreCleanses: zs.trace.filter(e => e.type === 'cleanse').length,
    itemLevelGroups: runFor('item').groups.length, leafLevelGroups: runFor('leaf').groups.length,
    realignGroups: realign.groups.length, assortmentGroups: asst.groups.length,
    northBefore: north(run).forecast[0], southBefore: south.forecast[0], northAfter: north(realign).forecast[0],
    northMembersAfter: north(realign).members.length,
    realignLastNorth: rh.to.at(-1), realignLastSouth: rh.from.at(-1),
    status: dataStatus(),
  };
}

export const IQ = [
  { q: 'What is history realignment and why does it matter for the forecast?',
    a: `<p><strong>When the business changes structure, such as a customer served from a different DC, an item replaced by a new code, or a product moved to another planning group, the history stays recorded against the old combination. History realignment moves all or part of it to the new combination, so the model sees one continuous series at the new grain.</strong></p>
<ul>
<li><strong>Without it:</strong> the old series seems to collapse to zero and the new one looks like a product with no history: two wrong forecasts, a fake drop and a fake launch.</li>
<li><strong>With it:</strong> one continuous series; the model keeps its level, trend and season.</li>
<li><strong>Forecast realignment:</strong> the same idea for future business changes already known.</li>
<li><strong>In o9 (DP Product Guide):</strong> the DP Foundation block lists History Realignment at a fixed and at a flexible level, plus Forecast Realignment. The Guide names them without documenting the mechanics; this tool teaches the concept.</li>
</ul>
<p><strong>Example (this module):</strong> realigning E-KIT's DC-SOUTH history into DC-NORTH turns two series into one. The engine's naïve forecast for DC-NORTH rises from <strong>95</strong> to <strong>137</strong> (95 + 42), DC-SOUTH drops to zero, and the iteration forecasts <strong>10</strong> series instead of 11.</p>
<p><strong>Key takeaway:</strong> one continuous series at the new grain; without it, a fake drop and a fake new product.</p>`,
    tip: 'Use the phrase "one continuous series at the new grain" and give the failure mode: a fake drop and a fake NPI.' },
  { q: 'What is “active assortment” and how does it interact with the statistical forecast?',
    a: `<p><strong>The active assortment is the set of item × location (× customer) combinations actually sold now or in the plan. Forecasts should be generated, reviewed and published only for those: a discontinued combination should not get a statistical forecast from its old history, and a newly listed one needs a new-product forecast rather than zeros.</strong></p>
<ul>
<li><strong>Suppress:</strong> no forecast for inactive combinations, however much history they have.</li>
<li><strong>Trigger:</strong> new combinations go to new-product (like-item) forecasting.</li>
<li><strong>Keep KPIs honest:</strong> accuracy is not measured on combinations nobody plans.</li>
<li><strong>Save run time:</strong> fewer series to model.</li>
<li><strong>In o9 (DP Product Guide):</strong> Active Assortment is listed in DP Foundation, and the integration of active assortments with the stat forecast workflows in the stat block; both by name only.</li>
</ul>
<p><strong>Example (this module):</strong> taking SPARE-WHEEL out of the assortment removes its series from the whole iteration: <strong>10</strong> series are forecast instead of 11.</p>
<p><strong>Key takeaway:</strong> both directions: suppress forecasts for inactive combinations, and trigger new-product handling for new ones.</p>`,
    tip: 'Mention both directions: suppress forecasts for inactive combinations, and trigger NPI handling for new ones.' },
  { q: 'Describe the steps of a statistical forecast iteration from raw data to published number.',
    a: `<p><strong>Load and check the data, aggregate, cleanse, segment, assign rules, backtest and pick the best fit, forecast, disaggregate, measure, build the consensus and publish. Each step consumes the previous step's output, which is why the Guide treats data status and process orchestration as platform capabilities (o9 Shared).</strong></p>
<ol>
<li><strong>Load:</strong> master data and history into the input data model.</li>
<li><strong>Data status:</strong> completeness, late starts, zeros, driver coverage.</li>
<li><strong>Aggregate</strong> to the forecast level.</li>
<li><strong>Cleanse</strong> outliers, keeping known causes such as promotions.</li>
<li><strong>Segment</strong> by volume, variability, demand class, trend, seasonality and lifecycle.</li>
<li><strong>Assign rules:</strong> candidate models per segment.</li>
<li><strong>Backtest and best fit.</strong></li>
<li><strong>Forecast</strong> the horizon.</li>
<li><strong>Disaggregate</strong> to the planning grain by mix.</li>
<li><strong>Measure:</strong> lag accuracy and FVA.</li>
<li><strong>Consensus</strong>, then <strong>roll up and publish</strong> the scenario.</li>
</ol>
<p><strong>Example (this module: one default run as a trace):</strong> <strong>135</strong> events of <strong>15</strong> types, always in this order. The data-status check finds 13 leaves, 36 months of history and three late starts (SPARE-WHEEL from Nov Y1, both E-KIT leaves from Jan Y3). Cleansing corrects <strong>3</strong> points, including HELMET @ DC-NORTH Sep Y2 from 405 to 133; the backtest step runs <strong>48</strong> candidate backtests before <strong>11</strong> best-fit choices.</p>
<p><strong>Key takeaway:</strong> say the steps in order and end with publishing: the forecast is a governed data process.</p>`,
    tip: 'Say the steps in order and tie the last one to publishing: it shows you see the forecast as a governed data process.' },
];

export function mount(container) {
  container.innerHTML = createModuleShell({
    tag: 'Demand Planning · o9 DP Platform',
    title: 'DP Foundation & Data Model',
    subtitle: 'Every forecast sits on master data, an input data model and an orchestrated sequence of steps. Replay one iteration of this tool’s engine event by event, then change the master data and watch the iteration change with it.',
    tabs: [
      { id: 'live', label: '🏗️ Replay a forecast iteration' },
      { id: 'model', label: '🗄️ Data model & orchestration', content: modelTab() },
      { id: 'realign', label: '🔁 Realignment & assortment', content: realignTab() },
      { id: 'iq', label: '🎯 Interview Q&A' },
    ],
  });
  container.querySelector('#tab-iq').innerHTML = createIQSection(IQ);
  return buildCanvas(container);
}

function buildCanvas(container) {
  const tab = container.querySelector('#tab-live');
  const LEVELS = [
    { value: 'item-location', label: 'Forecast level: item × location' },
    { value: 'item', label: 'Forecast level: item' },
    { value: 'leaf', label: 'Forecast level: item × location × channel' },
  ];
  const DETS = [{ value: 'rolling', label: 'Outliers: rolling band' }, { value: 'zscore', label: 'Outliers: z-score' }, { value: 'iqr', label: 'Outliers: IQR' }];
  tab.innerHTML = canvasBlock({
    id: 'dpf',
    height: 560,
    caption: 'Top: the source tables of the illustrative dataset flowing into the input model at the chosen forecast level. Grid: one row per series the engine forecasts, one column per pipeline stage. A cell fills in when the replay reaches the <b>real trace event</b> that produced it (white outline = the event just replayed); the text is that event’s result (FVA column = statistical forecast vs naïve, in WMAPE points; amber = a month was corrected). Bottom: the hovered series — raw history (white), cleansed history (blue), the engine’s forecast (teal), corrected months ringed. <b>Hover</b> a row to switch series.',
    controls: select('dpf-level', '', LEVELS, 'item-location') + select('dpf-det', '', DETS, 'rolling') + select('dpf-change', 'Master data', CHANGES, 'none'),
    controls2: button('dpf-play', '▶ Play') + button('dpf-step', 'Step ▸') + button('dpf-end', 'Jump to end') + button('dpf-reset', '⟲ Reset') + slider('dpf-pos', 'Event', 0, 200, 1, 0),
  }) + explainer(`
    <h3>What you're watching</h3>
    <p>The engine logs every decision of a forecast run to a trace: ${EVENT_TYPES.length} event types, always in the same order. That order <em>is</em> the orchestration — cleansing must finish before segmentation, best fit before the forecast, the forecast before disaggregation and accuracy. The grid makes the dependency visible: a column cannot light before the one to its left.</p>
    <p>Change the <strong>master data</strong> and the input model changes before any model runs. Realigning E-KIT's DC-SOUTH history into DC-NORTH merges two rows into one series with two leaves (so a disaggregation event appears); removing SPARE-WHEEL from the assortment removes a row — and the intermittent-demand skip event with it. Change the <strong>forecast level</strong> and the number of rows changes; change the <strong>detector</strong> and the cleanse column changes.</p>
    <p><strong>Interview angle:</strong> data foundation is not IT plumbing. Grain, realignment and assortment decide what the statistical engine is even asked to forecast.</p>`);

  const canvas = tab.querySelector('#dpf-canvas');
  const ctx = canvas.getContext('2d');
  const $ = s => tab.querySelector(s);
  let level = 'item-location', det = 'rolling', change = 'none';
  let run = getRun(), G = grid(run), pos = 0, hoverRow = null, selRow = 0, playing = false, raf = null, lastT = 0, alive = true, busy = false;
  const GX = 128, GY = 96, GW = 680;
  selRow = Math.max(0, run.groups.findIndex(g => g.key === 'HELMET@DC-NORTH'));

  function geom() {
    const n = G.rows.length, rowH = Math.min(22, Math.floor(290 / n));
    return { n, rowH, colW: GW / STAGES.length, bottom: GY + 16 + n * rowH };
  }

  function drawSources() {
    const ds = foundationDataset(change);
    const st = dataStatus(ds);
    const boxes = [
      { t: 'Leaf history', s: `${st.leaves} series × ${st.months} mo`, c: C.blue },
      { t: 'Drivers', s: 'promo · price · holiday', c: C.amber },
      { t: 'Calendar', s: `${st.months}+${st.horizon} months`, c: C.slate },
      { t: 'Input model', s: `${run.groups.length} series @ ${level}`, c: C.teal, done: pos >= 2 },
    ];
    const w = 142, gap = 36;
    boxes.forEach((b, i) => {
      const x = 20 + i * (w + gap), y = 22;
      ctx.fillStyle = DPV.panel; ctx.strokeStyle = b.c; ctx.lineWidth = b.done === false ? 1 : 1.8;
      if (b.done === false) ctx.setLineDash([3, 3]);
      ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, w, 40, 6) : ctx.rect(x, y, w, 40); ctx.fill(); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = DPV.text; ctx.font = 'bold 10px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(b.t, x + w / 2, y + 13);
      ctx.fillStyle = DPV.muted; ctx.font = '9px system-ui'; ctx.fillText(b.s, x + w / 2, y + 28);
      if (i < boxes.length - 1) {
        const ax = x + w + 4, ay = y + 20;
        ctx.strokeStyle = i === 2 ? DPV.forecast : DPV.axis; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(ax + gap - 10, ay); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(ax + gap - 14, ay - 4); ctx.lineTo(ax + gap - 9, ay); ctx.lineTo(ax + gap - 14, ay + 4); ctx.stroke();
      }
    });
    ctx.fillStyle = DPV.muted; ctx.font = '9px system-ui'; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.fillText(change === 'realign' ? 'Master-data change: E-KIT DC-SOUTH history realigned into DC-NORTH' : change === 'assortment' ? 'Master-data change: SPARE-WHEEL removed from the active assortment' : 'Source tables → input model → forecast iteration', 20, 14);
    // global events
    const gl = GLOBAL.map(t => run.trace.find(e => e.type === t));
    gl.forEach((e, i) => {
      const x = 800, y = 24 + i * 11, on = e && pos >= e.step;
      ctx.fillStyle = on ? C.green : DPV.grid; ctx.beginPath(); ctx.arc(x, y, 3, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = on ? DPV.text : DPV.muted; ctx.font = '9px system-ui'; ctx.textAlign = 'right'; ctx.textBaseline = 'middle'; ctx.fillText(GLOBAL[i], x - 6, y);
    });
  }

  function draw() {
    clear(ctx);
    drawSources();
    const { rowH, colW, bottom } = geom();
    ctx.font = 'bold 9px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    STAGES.forEach((s, j) => {
      const done = pos >= G.stageEnd[s.type];
      ctx.fillStyle = done ? DPV.text : DPV.muted;
      ctx.fillText(`${s.label} (${run.trace.filter(e => e.type === s.type || (s.type === 'cleanse' && e.type === 'cleanse-skip')).length})`, GX + colW * j + colW / 2, GY + 7);
    });
    const cur = pos > 0 ? run.trace[pos - 1] : null;
    G.rows.forEach((r, i) => {
      const y = GY + 16 + i * rowH, g = run.groups[i];
      const on = i === (hoverRow ?? selRow);
      if (on) { ctx.fillStyle = 'rgba(226,232,240,0.06)'; ctx.fillRect(14, y, GX + GW - 14, rowH); }
      ctx.fillStyle = on ? DPV.text : DPV.muted; ctx.font = (on ? 'bold ' : '') + '9px system-ui'; ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
      const lab = r.key.length > 22 ? r.key.slice(0, 21) + '…' : r.key;
      ctx.fillText(lab, GX - 6, y + rowH / 2);
      r.cells.forEach((c, j) => {
        const x = GX + colW * j;
        const done = pos >= c.done, started = pos >= c.first;
        let col = DPV.grid;
        if (done) col = c.type === 'cleanse' && c.events.some(e => e.type === 'cleanse') ? 'rgba(251,191,36,0.32)' : c.type === 'fva' && c.events[0] ? (c.events[0].steps.find(s => s.name === 'stat').addsValue ? 'rgba(16,185,129,0.28)' : 'rgba(248,113,113,0.3)') : 'rgba(14,165,164,0.22)';
        else if (started) col = 'rgba(14,165,164,0.1)';
        ctx.fillStyle = col; ctx.fillRect(x + 1, y + 1, colW - 2, rowH - 2);
        if (cur && c.events.includes(cur)) { ctx.strokeStyle = DPV.text; ctx.lineWidth = 1.6; ctx.strokeRect(x + 1.5, y + 1.5, colW - 3, rowH - 3); }
        if (done && rowH >= 12) {
          ctx.fillStyle = DPV.text; ctx.font = '9px system-ui'; ctx.textAlign = 'center';
          let t = cellText(c, g); while (t.length > 3 && ctx.measureText(t).width > colW - 6) t = t.slice(0, -2) + '…';
          ctx.fillText(t, x + colW / 2, y + rowH / 2 + 0.5);
        }
      });
    });
    // ticker
    ctx.fillStyle = DPV.panel; ctx.fillRect(14, bottom + 6, 794, 20);
    ctx.fillStyle = cur ? DPV.text : DPV.muted; ctx.font = '10px system-ui'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    let tick = cur ? `#${cur.step} ${cur.type} · ${describe(cur)}` : 'Press ▶ Play or Step to replay the iteration from its trace';
    while (tick.length > 10 && ctx.measureText(tick).width > 780) tick = tick.slice(0, -2);
    ctx.fillText(tick, 20, bottom + 16);
    // series panel
    const gi = hoverRow ?? selRow, g = run.groups[gi];
    const top = bottom + 46, h = canvas.height - top - 24;
    ctx.fillStyle = DPV.text; ctx.font = 'bold 10px system-ui'; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.fillText(g.key, 56, top - 10);
    drawLegend(ctx, 260, top - 13, [
      { label: 'Raw history', color: DPV.actual }, { label: 'Cleansed', color: DPV.cleansed }, { label: `Forecast (${g.chosen || '—'})`, color: DPV.forecast }, { label: 'Corrected month', color: DPV.warn, kind: 'dot' },
    ]);
    drawLineChart(ctx, { x: 56, y: top, w: 744, h }, {
      labels: run.labels, ticks: 3,
      series: [
        { values: g.history, color: DPV.actual, width: 1.3 },
        { values: g.cleansed, color: DPV.cleansed, width: 1.6, dash: [3, 2] },
        { values: g.forecast, from: run.history, color: DPV.forecast, width: 2.2 },
      ],
      markers: g.changes.map(c => ({ t: c.t, v: c.from, color: DPV.warn })),
      windows: [{ from: run.history, to: run.history + run.horizon - 1, color: DPV.forecast, alpha: 0.06 }],
    });
    $('#dpf-pos').max = run.trace.length; $('#dpf-pos').value = pos; $('#dpf-pos-val').textContent = `${pos} / ${run.trace.length}`;
  }

  function status() {
    const g = run.groups[hoverRow ?? selRow];
    $('#dpf-status').textContent = busy ? 'Re-running the engine…' : `${run.groups.length} series · ${run.trace.length} trace events · showing ${g.key}: segment ${g.segment}, winner ${g.chosen || '—'}`;
  }
  function ledger() {
    const st = dataStatus(foundationDataset(change));
    const cl = run.trace.filter(e => e.type === 'cleanse');
    const base = getRun();
    $('#dpf-ledger').innerHTML = cards([
      { color: C.blue, title: 'Data status (before any model)', body: `<b>${st.leaves}</b> leaves, ${st.items} items × ${st.locations} DCs, ${st.months} months. Late starts: ${st.lateStart.length ? st.lateStart.map(s => s.split(' (')[0]).join(', ') : 'none'}. Zero months: <b>${pct(st.zeroShare)}</b> of all cells. Drivers cover the horizon: <b>${st.driverCoverage ? 'yes' : 'no'}</b>.` },
      { color: C.teal, title: 'This iteration', body: `<b>${run.groups.length}</b> series at ${level}; <b>${run.trace.length}</b> events. Cleansing changed <b>${cl.length}</b> month${cl.length === 1 ? '' : 's'}${cl.length ? ` (${cl.slice(0, 3).map(e => `${e.group.split('@')[0]} ${e.label}`).join(', ')}${cl.length > 3 ? '…' : ''})` : ''}. Volume-weighted backtest WMAPE <b>${pct(run.kpi.backtestWmape)}</b>.` },
      { color: C.amber, title: 'Versus the default iteration', body: `Default: ${base.groups.length} series, ${base.trace.length} events, backtest WMAPE ${pct(base.kpi.backtestWmape)}. ${run === base ? 'You are looking at the default.' : `This one: ${run.groups.length} series, ${run.trace.length} events, ${pct(run.kpi.backtestWmape)}.`}` },
    ]);
  }
  function refresh() { draw(); status(); }

  async function rerun() {
    busy = true; stop(); status();
    const r = (level === 'item-location' && det === 'rolling' && change === 'none') ? getRun() : await later(key(level, det, change), () => runFor(level, det, change));
    if (!alive) return;
    run = r; G = grid(run); busy = false; pos = Math.min(pos, run.trace.length);
    hoverRow = null; selRow = Math.min(selRow, run.groups.length - 1);
    ledger(); refresh();
  }
  function stop() { playing = false; if (raf != null) cancelAnimationFrame(raf); raf = null; $('#dpf-play').textContent = '▶ Play'; }
  function loop(now) {
    if (!alive || !playing) return;
    if (now - lastT > 90) { lastT = now; pos++; if (pos >= run.trace.length) { pos = run.trace.length; stop(); } refresh(); }
    if (playing) raf = requestAnimationFrame(loop);
  }

  $('#dpf-level').addEventListener('change', e => { level = e.target.value; rerun(); });
  $('#dpf-det').addEventListener('change', e => { det = e.target.value; rerun(); });
  $('#dpf-change').addEventListener('change', e => { change = e.target.value; rerun(); });
  $('#dpf-play').addEventListener('click', () => {
    if (playing) { stop(); return; }
    if (pos >= run.trace.length) pos = 0;
    playing = true; $('#dpf-play').textContent = '⏸ Pause'; lastT = 0; raf = requestAnimationFrame(loop);
  });
  $('#dpf-step').addEventListener('click', () => { stop(); pos = Math.min(run.trace.length, pos + 1); refresh(); });
  $('#dpf-end').addEventListener('click', () => { stop(); pos = run.trace.length; refresh(); });
  $('#dpf-reset').addEventListener('click', () => { stop(); pos = 0; refresh(); });
  $('#dpf-pos').addEventListener('input', e => { stop(); pos = Math.min(run.trace.length, +e.target.value); refresh(); });
  const rowAt = p => { const { n, rowH } = geom(); const i = Math.floor((p.y - GY - 16) / rowH); return p.x < GX + GW && i >= 0 && i < n ? i : null; };
  canvas.addEventListener('mousemove', e => { const i = rowAt(canvasPoint(canvas, e)); if (i !== hoverRow) { hoverRow = i; refresh(); } });
  canvas.addEventListener('mouseleave', () => { hoverRow = null; refresh(); });
  canvas.addEventListener('click', e => { const i = rowAt(canvasPoint(canvas, e)); if (i != null) { selRow = i; refresh(); } });
  pos = run.trace.findIndex(e => e.type === 'forecast' && e.group === run.groups[5].key) + 1;   // open mid-iteration so the grid is half lit
  ledger(); refresh();
  return () => { alive = false; stop(); };
}

// ── theory ──────────────────────────────────────────────────────────────────
function modelTab() {
  const f = FACTS();
  const st = f.status;
  return scroll(
    section('What the o9 Guide lists — map level', 'The Guide names these capabilities but does not document their internals.',
      table(['Block', 'Capabilities listed', 'The planning concept'], [
        ['o9 Common', 'Master Data', 'Items, locations, customers, hierarchies and attributes — the dimensions every measure is keyed by.'],
        ['o9 Shared', 'Scenario Publishing · Data Status · Process Orchestration', 'Publishing a scenario version to consumers; knowing whether the inputs of a run are complete; running the steps in the right order.'],
        ['DP Foundation', 'DP Input Data Model · History Realignment (fixed / flexible level) · Forecast Realignment · Active Assortment · Product Plan Changes · Delta Lake & Integration 3.0', 'The demand-planning measures and grain; keeping history and forecast continuous through business changes; forecasting only what is sold.'],
        ['Basic ML / Stat', 'Integration of Active Assortments with Stat Forecast Workflows · Single Action Button for Stat Workflow · History Start Date Selection', 'Wiring the foundation into the statistical run.'],
      ])) +
    section('The input data model of this tool’s engine', 'What a forecast iteration reads — a teaching-sized version of a DP input model.',
      table(['Table', 'Grain', 'Content here'], [
        ['Actuals (history)', 'leaf = item × location × channel × month', `${st.leaves} leaves × ${st.months} months of shipments`],
        ['Drivers', 'leaf × month, history + horizon', 'promo flag, price, holiday flag and type — future values are the plan'],
        ['Master data / attributes', 'item, location, channel', `${st.items} items in 2 families, ${st.locations} DCs, 2 channels; archetype attribute`],
        ['Calendar', 'month', `${st.months} history + ${st.horizon} horizon months`],
        ['Configuration', 'per run', 'forecast level, detector and correction, backtest origins, mix window, consensus weights'],
      ])) +
    section('Data status — checks before the run', 'Computed on the dataset now.',
      cards([
        { color: C.blue, title: 'Completeness', body: `${st.leaves} leaves, every one with ${st.months} months; driver tables cover the ${st.horizon}-month horizon: <b>${st.driverCoverage ? 'yes' : 'no'}</b>.` },
        { color: C.amber, title: 'Late starts', body: `${st.lateStart.join('; ')} — modelled from the first sale, because leading zeros are not demand.` },
        { color: C.slate, title: 'Zeros', body: `${pct(st.zeroShare)} of all leaf-months are zero — mostly the new product before launch and the intermittent spare part.` },
      ])) +
    section('Process orchestration — the iteration as a trace', `One default run: ${f.events} events of ${f.eventTypes} types, always in this order.`,
      table(['Event type', 'Count', 'What it records'], [
        ['start / aggregate', `${f.counts.start} / ${f.counts.aggregate}`, `Run settings; leaves summed to the forecast level (${f.groups} series).`],
        ['cleanse / cleanse-skip', `${f.counts.cleanse} / ${f.counts['cleanse-skip']}`, f.cleanses.map(c => `${c.group} ${c.label} ${c.from}→${c.to}`).join('; ') + '; the intermittent series is skipped.'],
        ['segment / rule', `${f.counts.segment} / ${f.counts.rule}`, 'Segment key per series; candidate models and scoring metric by segment.'],
        ['backtest / best-fit / forecast', `${f.counts.backtest} / ${f.counts['best-fit']} / ${f.counts.forecast}`, 'Every eligible candidate scored on a rolling origin; winner; horizon forecast.'],
        ['disaggregate', String(f.counts.disaggregate), 'Only groups with more than one leaf are split (CITY-BIKE has two channels per DC).'],
        ['lag-accuracy / fva / consensus', `${f.counts['lag-accuracy']} / ${f.counts.fva} / ${f.counts.consensus}`, 'Accuracy by lag, FVA naïve → stat → sales → consensus, consensus for the horizon.'],
        ['rollup / end', `${f.counts.rollup} / ${f.counts.end}`, 'All hierarchy levels rebuilt from the leaves; run KPIs.'],
      ]) +
      prose('<p>The same configuration always reproduces the same trace — a property worth asking of any planning batch: it is what makes an iteration auditable and a scenario re-runnable before it is published.</p>')) +
    section('Forecast level changes the work', 'Same data, different grain of the input model.',
      cards([
        { color: C.teal, title: 'item × location (default)', body: `<b>${f.groups}</b> series; CITY-BIKE’s two channels are split by mix after forecasting.` },
        { color: C.violet, title: 'item', body: `<b>${f.itemLevelGroups}</b> series — smoother, but every DC split comes from mix %.` },
        { color: C.pink, title: 'leaf', body: `<b>${f.leafLevelGroups}</b> series — no split needed, but noisier series to fit.` },
      ]))
  );
}

function realignTab() {
  const f = FACTS();
  return scroll(
    section('History realignment', 'Keep one continuous history at the new grain when the business structure changes.',
      prose(`<p>Suppose from next cycle all E-KIT customers of DC-SOUTH are served from DC-NORTH. Without realignment DC-SOUTH’s series drops to zero (a fake discontinuation) and DC-NORTH’s jumps (a fake level shift). Realigning moves DC-SOUTH’s history into DC-NORTH, month by month: in Dec Y3 DC-NORTH becomes ${fmt(f.realignLastNorth)} units and DC-SOUTH ${fmt(f.realignLastSouth)}.</p>
      <p>Run through the engine (the <em>Master data</em> select on the canvas): the iteration drops from ${f.groups} to <b>${f.realignGroups}</b> series; E-KIT @ DC-NORTH now has <b>${f.northMembersAfter}</b> leaves, and its naïve forecast goes from ${fmt(f.northBefore, 1)} to <b>${fmt(f.northAfter, 1)}</b> per month — the sum of the two old forecasts (${fmt(f.northBefore, 1)} + ${fmt(f.southBefore, 1)}), because naïve carries the last combined month forward.</p>`) +
      table(['Variant (Guide name)', 'What the Guide gives', 'Reasonable reading'], [
        ['History Realignment Fixed Level', 'Name only', 'Realignment rules defined at a fixed grain (e.g. item × location).'],
        ['History Realignment Flexible Level', 'Name only', 'Rules defined at whichever level of the hierarchy the change happens (e.g. a whole customer group).'],
        ['Forecast Realignment', 'Name, with a sub-heading on common examples of future business changes', 'The same idea for the future: a planned move or code change from a given date shifts the forecast, not the history.'],
      ])) +
    section('Active assortment and product plan changes', 'Forecast only what is, or will be, sold.',
      cards([
        { color: C.red, title: 'Leaving the assortment', body: `Remove SPARE-WHEEL on the canvas: the iteration goes from ${f.groups} to <b>${f.assortmentGroups}</b> series and the intermittent-skip event disappears. A discontinued combination keeps its history for reporting but should not receive a statistical forecast.` },
        { color: C.green, title: 'Entering the assortment', body: 'A newly listed item × location has no history of its own: it needs NPI handling (like-item curve, launch estimate) — see <a href="#dp-npi-promo">NPI, Promotions & Events</a>.' },
        { color: C.amber, title: 'Product plan changes', body: 'Planned launches, delistings and transitions with dates. They drive assortment and realignment for the future, so the forecast changes on the date the business does.' },
        { color: C.blue, title: 'Scenario publishing', body: 'An iteration produces a version; publishing makes one scenario the official input for downstream plans — the hand-off to supply (see <a href="#dp-to-supply">From Forecast to Solver</a>).' },
      ])) +
    section('Outlier detector = a foundation choice too', 'Cleansing happens before any model sees the data.',
      prose(`<p>With the default rolling band (known promo and holiday months exempt) the engine corrects <b>${f.cleanses.length}</b> months; with a global z-score it corrects <b>${f.zscoreCleanses}</b>. Switch the detector on the canvas and watch the cleanse column. See <a href="#dp-outliers">Outliers: Detect & Correct</a>.</p>`)) +
    section('Common misconceptions', '',
      table(['Belief', 'Reality'], [
        ['“Realignment changes what was actually sold.”', 'Raw actuals stay as recorded; realignment builds the history the <em>model</em> uses at the new grain.'],
        ['“A customer move only affects the two locations involved.”', 'It changes mix %, disaggregation and accuracy history for every level that contains them.'],
        ['“Forecast everything we have ever sold, then filter.”', 'Inactive combinations waste run time, distort accuracy KPIs, and can leak phantom demand into supply if the filter is missed.'],
        ['“Data status is a dashboard nicety.”', 'A run on incomplete data produces a confident wrong number. Checking completeness first is part of orchestration.'],
      ])) +
    section('Interview angle', '',
      prose('<p>When asked about o9’s data foundation, name the capabilities the Guide lists (input data model, history realignment at fixed and flexible level, forecast realignment, active assortment, product plan changes) and explain the business change each one absorbs. Then say plainly that the Guide does not document their configuration — and show you know why each matters by its effect on the forecast.</p>'))
  );
}
