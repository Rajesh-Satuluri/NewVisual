// dp/lag-accuracy.js — Lag & Forecast Versions (Accuracy & Best Fit).
// Canvas: the forecast versions the engine kept for one series — one per
// monthly planning cycle, each made with the history available then by the
// series' best-fit model (sim/dp/consensus.js#versions). For a target month
// you see every forecast ever made for it (the waterfall, lag 6 → lag 1), and
// accuracy by lag over all targets (lagAccuracy), as the engine reports it.
import { createModuleShell, createIQSection } from '../../components/module-shell.js';
import { clear, drawLineChart, drawBars, drawHeatGrid, drawLegend, canvasPoint, DPV, fmt, pct } from '../../components/dp-viz.js';
import { versions, atLag, lagAccuracy, waterfall } from '../../sim/dp/consensus.js';
import { getRun, C, cards, table, section, prose, scroll, canvasBlock, explainer, slider, select } from './shared.js';

const LAG_COLORS = ['#10B981', '#0EA5A4', '#38BDF8', '#A78BFA', '#F472B6', '#FB923C'];   // lag 1 … 6

/** The engine's forecast versions for a group (same inputs as dp-engine step 8). */
export function engineVersions(g, run = getRun()) {
  const y = g.cleansed.slice(g.offset), actual = g.history.slice(g.offset);
  const cycles = Math.min(run.config.fvaMonths, y.length - 2), maxLag = run.config.maxLag;
  const vers = versions(y, g.winner.name, g.fixedFor[g.winner.name] || {}, { cycles, h: maxLag });
  return { y, actual, vers, cycles, maxLag, offset: g.offset, first: y.length - cycles };
}

export function FACTS(run = getRun()) {
  const G = run.groups.filter(g => g.lagAccuracy);
  const la = key => run.groups.find(g => g.key === key).lagAccuracy;
  const kit = la('E-KIT@DC-SOUTH'), city = la('CITY-BIKE@DC-NORTH');
  const vol = g => g.cleansed.reduce((a, b) => a + b, 0);
  const smooth = G.filter(g => g.profile.demandClass !== 'intermittent');
  const vw = lag => smooth.reduce((a, g) => a + g.lagAccuracy[lag - 1].wmape * vol(g), 0) / smooth.reduce((a, g) => a + vol(g), 0);
  const city6 = engineVersions(run.groups.find(g => g.key === 'CITY-BIKE@DC-NORTH'), run);
  const last = city6.y.length - 1;
  return {
    kit1: kit[0].wmape, kit6: kit[5].wmape,
    city1: city[0].wmape, city6: city[5].wmape, cityRange: Math.max(...city.map(l => l.wmape)) - Math.min(...city.map(l => l.wmape)),
    nByLag: city.map(l => l.n),
    portfolio1: vw(1), portfolio3: vw(3), portfolio6: vw(6),
    worseAt6: smooth.filter(g => g.lagAccuracy[5].wmape > g.lagAccuracy[0].wmape).map(g => g.key), smoothN: smooth.length,
    cityLastWaterfall: waterfall(city6.vers, last, 6).length,
  };
}

export const IQ = [
  { q: 'What is forecast lag, and why must accuracy be measured at a lag?',
    a: 'Lag is how far ahead a forecast was made: the lag-3 forecast for June is the one published in the March cycle. Every month the forecast for June is revised, so "the June forecast" is not one number but a series of <strong>versions</strong>. Measuring accuracy against the last version (lag 0 or 1) flatters the process, because by then most of the uncertainty is gone — and supply could not act on it anyway. You measure at the lag where decisions are frozen: if production needs a 3-month lead time, the lag-3 forecast is the one that drove the plan, so lag-3 accuracy is the one that matters.',
    tip: 'Tie the lag to lead time out loud: "we measure at lag = the cumulative lead time of the decision."' },
  { q: 'How do you store forecasts so you can report accuracy by lag?',
    a: 'Snapshot every published forecast with the <strong>planning cycle</strong> it was made in. A forecast record is then (cycle, target period, value), and lag = target − cycle (+1 depending on convention). The waterfall for one target is the column of all cycles that forecast it; accuracy at lag L takes, for each target, the version made L periods before and compares it with the actual. Without the cycle stamp you only ever have the latest number and lag accuracy is impossible to reconstruct — which is why snapshotting starts on day one of an implementation.',
    tip: 'Say "versions keyed by planning cycle" — that is the data-model point interviewers look for.' },
  { q: 'Accuracy at lag 1 is 92% but at lag 3 it is 78%. Is that a problem?',
    a: 'Error normally grows with lag — further out there is more uncertainty — so some decay is expected. The questions are whether lag-3 accuracy meets the target for the decisions made at lag 3, whether the gap is unusually large for the segment (new or trending items decay fastest), and whether bias grows with lag (a sign of a slow-reacting model or optimistic early inputs). The fixes are on the forecast at that lag: better drivers or models for the far horizon, or a supply response (more buffer, shorter lead time) if the uncertainty is irreducible.',
    tip: 'Show you separate "expected decay" from "a problem": compare with target and segment, and check bias by lag.' },
];

export function mount(container) {
  container.innerHTML = createModuleShell({
    tag: 'Demand Planning · Accuracy & Best Fit',
    title: 'Lag & Forecast Versions',
    subtitle: 'Every month the forecast for a future month is made again. Which version you score — how far ahead it was made — changes the accuracy you report. Measure it at the lag where decisions are locked.',
    tabs: [
      { id: 'live', label: '🕰️ Versions & accuracy by lag' },
      { id: 'lag', label: '📐 Lag explained', content: lagTab() },
      { id: 'model', label: '🗂️ The lag model & o9', content: modelTab() },
      { id: 'iq', label: '🎯 Interview Q&A' },
    ],
  });
  container.querySelector('#tab-iq').innerHTML = createIQSection(IQ);
  return buildCanvas(container);
}

function buildCanvas(container) {
  const tab = container.querySelector('#tab-live');
  const run = getRun();
  const groups = run.groups.filter(g => g.lagAccuracy);
  const opts = groups.map(g => ({ value: g.key, label: `${g.key.replace('@', ' @ ')} — ${g.winner.label}` }));
  const VIEWS = [{ value: 'fan', label: 'Forecast paths of each version' }, { value: 'grid', label: 'Cycle × target matrix' }];
  tab.innerHTML = canvasBlock({
    id: 'lag',
    height: 520,
    caption: 'Top: the forecast versions for one series — each monthly cycle refits the series\' best-fit model on the history known then and forecasts 6 months. "Paths" draws the versions that forecast the chosen target month; "matrix" shows every version (rows = cycle, columns = target month, number = lag, colour = error). Bottom left: the <b>waterfall</b> — every forecast made for the target month, oldest (lag 6) to newest (lag 1), against the actual. Bottom right: WMAPE by lag over all target months; the amber bar is your lead-time lag.',
    controls: select('lag-series', 'Series', opts, 'E-KIT@DC-SOUTH') + select('lag-view', 'View', VIEWS, 'fan'),
    controls2: slider('lag-target', 'Target month', 0, 11, 1, 11) + slider('lag-lead', 'Lead time = lag', 1, 6, 1, 3),
  }) + explainer(`
    <h3>What you're watching</h3>
    <p>Pick a target month. Six cycles forecast it before it happened: six months out (lag 6), five months out, … one month out (lag 1). The waterfall shows how the forecast for that one month moved as it got closer. The accuracy chart summarises the same idea over every target: how good is the forecast <em>when it was made L months ahead</em>?</p>
    <p>On the new e-kits error climbs steeply with lag — a short, trending history leaves the far horizon uncertain. On the established city bike it barely moves. The bar counts shrink with lag because a 12-cycle window has fewer targets with a lag-6 forecast than with a lag-1 forecast.</p>
    <p><strong>Interview angle:</strong> measure at the lag equal to the lead time of the decision; snapshot versions by planning cycle so lag accuracy can be computed.</p>`);

  const canvas = tab.querySelector('#lag-canvas');
  const ctx = canvas.getContext('2d');
  const $ = s => tab.querySelector(s);
  let key = 'E-KIT@DC-SOUTH', view = 'fan', ti = 11, lead = 3, hover = null, geo = null, ev = null;
  const cache = new Map();
  const getEV = () => { if (!cache.has(key)) cache.set(key, engineVersions(groups.find(g => g.key === key), run)); return cache.get(key); };
  const lab = (e, t) => run.labels[e.offset + t];

  function setup() {
    ev = getEV();
    const n = ev.y.length - ev.first;   // targets with actuals inside the version window
    const s = $('#lag-target'); s.max = n - 1; ti = Math.min(ti, n - 1); s.value = ti;
  }

  function draw() {
    const e = ev, t = e.first + ti, la = lagAccuracy(e.vers, e.actual, e.maxLag);
    const wf = waterfall(e.vers, t, e.maxLag);
    clear(ctx);
    if (view === 'fan') {
      const from = Math.max(0, e.first - 6), to = e.y.length - 1;
      drawLegend(ctx, 56, 14, [{ label: 'Actual', color: DPV.actual }, ...[6, 5, 4, 3, 2, 1].map(l => ({ label: `lag-${l} version`, color: LAG_COLORS[l - 1] }))]);
      const series = [{ values: e.actual.slice(from, to + 1), color: DPV.actual, width: 1.8, dots: true }];
      for (const w of wf) {
        const c = t - w.lag + 1, v = e.vers.find(x => x.cycle === c);
        series.push({ values: v.forecast.slice(0, Math.min(e.maxLag, to + 1 - c)), from: c - from, color: LAG_COLORS[w.lag - 1], width: 1.4, dots: true });
      }
      geo = drawLineChart(ctx, { x: 56, y: 32, w: 744, h: 200 }, {
        labels: run.labels.slice(e.offset + from, e.offset + to + 1), series, yMin: 0,
        windows: [{ from: t - from, to: t - from, label: 'target', color: DPV.warn, alpha: 0.16 }],
        cursor: hover,
      });
      geo.from = from;
    } else {
      const cols = [], rows = [], vals = [];
      for (let tt = e.first; tt < e.y.length; tt++) cols.push(lab(e, tt).replace(' ', ''));
      for (const v of e.vers) {
        rows.push(`made after ${lab(e, v.cycle - 1)}`);
        vals.push(cols.map((_, j) => { const tt = e.first + j, L = tt - v.cycle + 1; return L >= 1 && L <= e.maxLag ? { L, err: (v.forecast[L - 1] - e.actual[tt]) / Math.max(1, e.actual[tt]) } : null; }));
      }
      ctx.fillStyle = DPV.muted; ctx.font = '10px system-ui'; ctx.textAlign = 'left';
      ctx.fillText('Each cell: the lag of that version for that target; colour = signed % error (blue under, amber over). Outlined: the lead-time lag diagonal and the target column.', 20, 14);
      geo = drawHeatGrid(ctx, { x: 20, y: 22, w: 780, h: 220 }, {
        rows, cols, values: vals, rowLabelW: 120,
        colorOf: v => v == null ? '#0F172A' : errColor(v.err),
        textOf: v => (v == null ? '' : String(v.L)),
        highlight: (r, c) => { const v = vals[r][c]; return v != null && (v.L === lead || c === ti); },
      });
      geo.grid = { rows: rows.length, cols: cols.length, vals };
    }
    // waterfall
    const A = e.actual[t];
    ctx.fillStyle = DPV.text; ctx.font = 'bold 11px system-ui'; ctx.textAlign = 'left';
    ctx.fillText(`Waterfall — every forecast for ${lab(e, t)}`, 56, 282);
    ctx.fillText('WMAPE by lag — all target months', 470, 282);
    drawBars(ctx, { x: 56, y: 300, w: 360, h: 170 }, {
      labels: [...wf.map(w => `lag ${w.lag}`), 'actual'], values: [...wf.map(w => w.forecast), A], yMin: 0,
      colorOf: (v, i) => (i === wf.length ? '#CBD5E1' : wf[i].lag === lead ? C.amber : LAG_COLORS[wf[i].lag - 1]),
      valueFmt: v => fmt(v, v < 100 ? 1 : 0),
    });
    const g2 = drawBars(ctx, { x: 470, y: 300, w: 330, h: 170 }, {
      labels: la.map(l => `lag ${l.lag}`), values: la.map(l => l.wmape), yMin: 0, yFmt: v => pct(v, 0), valueFmt: v => pct(v, 1),
      colorOf: (_, i) => (i === lead - 1 ? C.amber : C.violet),
    });
    ctx.fillStyle = DPV.muted; ctx.font = '9px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    la.forEach((l, i) => ctx.fillText(`n = ${l.n}`, g2.xOf(i), 300 + 170 + 19));
    ctx.textBaseline = 'alphabetic';
    wf.length || (ctx.fillStyle = DPV.muted, ctx.textAlign = 'left', ctx.fillText('no stored version forecasts this month', 70, 380));
    $('#lag-target-val').textContent = lab(e, t);
    $('#lag-lead-val').textContent = lead;
    const atL = atLag(e.vers, t, lead);
    $('#lag-status').textContent = hover == null
      ? `${wf.length} version(s) forecast ${lab(e, t)} · actual ${fmt(A, 1)} · hover the top chart`
      : hoverText(e, hover);
    const l1 = la[0], lL = la[lead - 1];
    $('#lag-ledger').innerHTML = cards([
      { color: C.amber, title: `The lag-${lead} forecast for ${lab(e, t)}`, body: atL == null ? `No version was made ${lead} months before this target inside the 12-cycle window.` : `<b>${fmt(atL, 1)}</b> vs actual <b>${fmt(A, 1)}</b>: error <b>${atL - A >= 0 ? '+' : ''}${fmt(atL - A, 1)}</b> (${pct((atL - A) / Math.max(1, A))}). This is the number supply planned on.` },
      { color: C.violet, title: `Lag 1 vs lag ${lead}`, body: `WMAPE <b>${pct(l1.wmape)}</b> at lag 1 vs <b>${pct(lL.wmape)}</b> at lag ${lead} — reporting lag 1 ${lL.wmape > l1.wmape ? `would flatter the process by <b>${((lL.wmape - l1.wmape) * 100).toFixed(1)} pts</b>` : 'is not flattering here'}.` },
      { color: C.blue, title: `Bias at lag ${lead}`, body: `<b>${lL.bias >= 0 ? '+' : ''}${pct(lL.bias)}</b> (${lL.bias >= 0 ? 'over' : 'under'}-forecast) over <b>${lL.n}</b> targets.` },
      { color: C.teal, title: 'Version window', body: `${e.vers.length} cycles kept (${lab(e, e.vers[0].cycle - 1)} … ${lab(e, e.vers.at(-1).cycle - 1)}), each forecasting ${e.maxLag} months with <b>${groups.find(g => g.key === key).winner.label}</b>.` },
    ]);
  }

  function hoverText(e, h) {
    if (view === 'fan') {
      const t = geo.from + h;
      const fs = waterfall(e.vers, t, e.maxLag).map(w => `lag ${w.lag}: ${fmt(w.forecast, 1)}`).join(' · ');
      return `${lab(e, t)} · actual ${fmt(e.actual[t], 1)}${fs ? ' · ' + fs : ''}`;
    }
    const v = geo.grid.vals[h.r][h.c], c = e.vers[h.r].cycle, t = e.first + h.c;
    return v == null ? `Cycle after ${lab(e, c - 1)} did not forecast ${lab(e, t)} (outside its 6-month horizon or in the past)` : `Made after ${lab(e, c - 1)} for ${lab(e, t)}: lag ${v.L}, forecast ${fmt(e.vers[h.r].forecast[v.L - 1], 1)}, actual ${fmt(e.actual[t], 1)}, error ${pct(v.err)}`;
  }

  $('#lag-series').addEventListener('change', ev2 => { key = ev2.target.value; hover = null; setup(); draw(); });
  $('#lag-view').addEventListener('change', ev2 => { view = ev2.target.value; hover = null; draw(); });
  $('#lag-target').addEventListener('input', ev2 => { ti = +ev2.target.value; draw(); });
  $('#lag-lead').addEventListener('input', ev2 => { lead = +ev2.target.value; draw(); });
  canvas.addEventListener('mousemove', ev2 => {
    if (!geo) return; const p = canvasPoint(canvas, ev2);
    if (view === 'fan') hover = p.y < 240 && geo.tAt ? geo.tAt(p.x) : null;
    else { const c = p.y < 245 && geo.cellAt ? geo.cellAt(p.x, p.y) : null; hover = c; }
    draw();
  });
  canvas.addEventListener('mouseleave', () => { hover = null; draw(); });
  setup(); draw();
  return null;
}

function errColor(err) {
  const a = Math.min(1, Math.abs(err) / 0.4);
  const base = err >= 0 ? [251, 191, 36] : [56, 189, 248];
  return `rgba(${base[0]},${base[1]},${base[2]},${0.12 + 0.7 * a})`;
}

function lagTab() {
  const f = FACTS();
  return scroll(
    section('What lag means', 'Lag = how many periods before the target the forecast was made. Conventions differ; this tool uses lag 1 = made in the period just before the target.',
      table(['Cycle (made after…)', 'Forecast for Apr', 'Lag'], [
        ['Oct', '210', 'lag 6'], ['Dec', '226', 'lag 4'], ['Jan', '240', 'lag 3'], ['Mar', '232', 'lag 1'], ['Actual Apr', '236', '—'],
      ]) +
      prose('<p>Every row is a different, legitimate "April forecast". If production needs three months to respond, the January version (lag 3) drove the plan, so its error (240 − 236 = +4) is the one that cost or saved money. Some companies call the forecast made in the target period itself lag 0; state your convention.</p>')) +
    section('Accuracy by lag, from the engine', 'WMAPE of the version made L months ahead, over the last 12 planning cycles.',
      cards([
        { color: C.red, title: 'New, trending item', body: `E-KIT @ DC-SOUTH: <b>${pct(f.kit1)}</b> at lag 1, <b>${pct(f.kit6)}</b> at lag 6. Short history plus a trend leaves the far horizon very uncertain.` },
        { color: C.green, title: 'Established seasonal item', body: `CITY-BIKE @ DC-NORTH: <b>${pct(f.city1)}</b> at lag 1, <b>${pct(f.city6)}</b> at lag 6 — the whole curve spans only ${(f.cityRange * 100).toFixed(1)} points. A model that knows the season forecasts six months out almost as well as one.` },
        { color: C.violet, title: 'Portfolio (volume-weighted, excluding the intermittent part)', body: `Lag 1 <b>${pct(f.portfolio1)}</b> · lag 3 <b>${pct(f.portfolio3)}</b> · lag 6 <b>${pct(f.portfolio6)}</b>. Error at lag 6 is higher than at lag 1 on ${f.worseAt6.length} of ${f.smoothN} series — usual, but not a law.` },
      ])) +
    section('Picking the lag that matters', '',
      table(['Decision', 'Lead time', 'Measure at'], [
        ['Raw-material purchase with a 4-month supplier lead time', '4 months', 'lag 4'],
        ['Production scheduling inside a 2-month frozen zone', '2 months', 'lag 2 (the version that entered the frozen zone)'],
        ['Deployment from central DC to regional DCs', '2–3 weeks', 'short lag (weekly buckets)'],
        ['Capacity and budget in S&amp;OP', '6–18 months', 'long lag, at an aggregate level'],
      ])) +
    section('Common misconceptions', '',
      table(['Belief', 'Reality'], [
        ['Our forecast accuracy is the accuracy of the latest forecast.', 'The latest version is the easiest to get right and the least useful; report the lag where decisions lock.'],
        ['Accuracy always falls smoothly with lag.', `Usually it falls, but small samples make it bumpy (CITY-BIKE's curve is almost flat; ${f.smoothN - f.worseAt6.length} series are no worse at lag 6).`],
        ['Every lag is measured on the same months.', `No — with a fixed window of cycles there are fewer lag-6 pairs than lag-1 pairs (${f.nByLag.join(', ')} for lags 1–6 on CITY-BIKE).`],
        ['Lag accuracy can be computed afterwards from the current forecast.', 'Only if every past version was snapshotted with its planning cycle.'],
      ]))
  );
}

function modelTab() {
  return scroll(
    section('Versions keyed by planning cycle', 'The data model behind lag accuracy.',
      cards([
        { color: C.teal, title: 'Snapshot', body: 'At the end of each planning cycle the published forecast is frozen as a version, stamped with the cycle.' },
        { color: C.violet, title: 'Lag', body: 'For any (cycle, target) pair, lag = target − cycle + 1 here. The canvas matrix is exactly this table: rows are cycles, columns targets, diagonals constant lag.' },
        { color: C.amber, title: 'Waterfall', body: 'One column of the matrix: every forecast ever made for one target. Reading it top to bottom shows how the number converged — or flip-flopped.' },
        { color: C.blue, title: 'Accuracy by lag', body: 'One diagonal of the matrix scored against actuals. Its n is the number of targets on that diagonal that already have actuals.' },
      ])) +
    section('Worked example — WMAPE at lag 2', 'Three targets with their lag-2 versions.',
      table(['Target', 'Lag-2 forecast', 'Actual', '|e|'], [['May', '110', '100', '10'], ['Jun', '128', '120', '8'], ['Jul', '95', '105', '10'], ['Total', '333', '325', '28']]) +
      prose('<p>Lag-2 WMAPE = 28 ÷ 325 = 8.6%; lag-2 bias = (10 + 8 − 10) ÷ 325 = +2.5%. Repeat for each lag on the same data to get the curve on the canvas.</p>')) +
    section('In o9 (map level)', '',
      prose('<p>The o9 DP Product Guide lists <strong>Common Lag Modeling</strong>, a <strong>Planning Cycle Dimension in the Lag Model</strong>, and the ability to <strong>regrain DP accuracy and KPI lag</strong> by planning location and planning cycle. The Guide names these without describing their configuration, so this module teaches the underlying idea — versions stamped with their planning cycle, lag derived from cycle and target, accuracy reported at the lag and grain that match the decision — rather than o9 screens. The engine here keeps 12 monthly cycles of 6-month forecasts per series.</p>'))
  );
}
