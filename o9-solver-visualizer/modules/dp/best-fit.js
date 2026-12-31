// dp/best-fit.js — Best-Fit Model Selection (Accuracy & Best Fit).
// Canvas: the model tournament for one series, exactly as the engine ran it:
// the segment rule picks the candidates, each is scored by a rolling-origin
// backtest (sim/dp/backtest.js#bestFit), the lowest score wins, and the top-3
// ensemble is offered as an alternative. Selection best / ensemble / auto and
// a re-run "as of 6 months ago" are recomputed live by the same function.
import { createModuleShell, createIQSection } from '../../components/module-shell.js';
import { clear, drawLineChart, drawLegend, canvasPoint, DPV, fmt, pct } from '../../components/dp-viz.js';
import { bestFit } from '../../sim/dp/backtest.js';
import { getRun, C, cards, table, section, prose, scroll, canvasBlock, explainer, select, button } from './shared.js';

const SEL = [
  { value: 'best', label: 'Best fit (lowest backtest score)' },
  { value: 'ensemble', label: 'Always the ensemble (top 3 averaged)' },
  { value: 'auto', label: 'Auto: ensemble only if it scores better' },
];
// Our illustrative reasonability rule (not an o9 setting): flag a forecast
// whose next-12-month total moves more than ±30 % from the last 12 months.
export const REASONABLE = 0.3;

/** Rerun the engine's best fit for one group, optionally as of `back` months earlier. */
export function tournament(g, { selection = 'best', back = 0, run = getRun() } = {}) {
  const y = g.cleansed.slice(g.offset);
  const yy = back ? y.slice(0, y.length - back) : y;
  const { h, origins } = run.config.backtest;
  return bestFit(yy, g.rule.candidates, { fixedFor: g.fixedFor, h, origins, horizon: run.horizon, metric: g.rule.metric, selection });
}

/** Forecast reasonability: next 12 months of the chosen forecast vs the last 12 actuals (cleansed). */
export function reasonability(g, forecast = g.forecast) {
  const last = g.cleansed.slice(-12).reduce((a, b) => a + b, 0), next = forecast.slice(0, 12).reduce((a, b) => a + b, 0);
  const change = last ? next / last - 1 : NaN;
  return { last, next, change, flag: !Number.isFinite(change) || Math.abs(change) > REASONABLE };
}

export function FACTS(run = getRun()) {
  const G = run.groups.filter(g => g.winner);
  const vol = g => g.cleansed.reduce((a, b) => a + b, 0);
  const ensBeats = G.filter(g => g.ensemble && g.ensemble.score < g.winner.score).map(g => g.key);
  const flagged = G.filter(g => reasonability(g).flag);
  const changed = G.map(g => ({ key: g.key, then: tournament(g, { back: 6, run }).winner?.name ?? null, now: g.winner.name }));
  const eligibleThen = changed.filter(c => c.then);
  const families = new Set(G.map(g => g.winner.name));
  const city = run.groups.find(g => g.key === 'CITY-BIKE@DC-NORTH');
  return {
    groups: G.length, ensBeats, families: families.size,
    flagged: flagged.map(g => g.key), flaggedVolShare: flagged.reduce((a, g) => a + vol(g), 0) / G.reduce((a, g) => a + vol(g), 0),
    changed: eligibleThen.filter(c => c.then !== c.now).map(c => c.key), comparable: eligibleThen.length,
    tooShortThen: changed.filter(c => !c.then).map(c => c.key),
    cityWinner: city.winner.label, cityScore: city.winner.score, cityNaive: city.ranking.find(r => r.name === 'naive').score,
    spareMetric: run.groups.find(g => g.key === 'SPARE-WHEEL@DC-NORTH').rule.metric,
  };
}

export const IQ = [
  { q: 'Explain best-fit model selection. How does the system pick a model per series?',
    a: 'First a <strong>rule</strong> narrows the candidates by segment: a seasonal series gets Holt–Winters and seasonal naïve, a trending one Holt and ARIMA, an intermittent one Croston-type methods, a new product short-memory models, with naïve always in as the baseline. Each candidate\'s parameters are tuned on the training data, then each is scored <strong>out-of-sample</strong> in a rolling-origin backtest on the same windows. The lowest error (usually WMAPE; cumulative error for intermittent items) wins, the winner is refitted on the full history and produces the forecast. It is done per series because no single model wins everywhere — in this engine eleven series pick several different winners.',
    tip: 'Say "rules narrow, backtest decides, refit on full history" — the three steps in order.' },
  { q: 'Best fit or ensemble — when would you average models?',
    a: 'A single winner is chosen on a short backtest, so the choice is noisy: two models a fraction of a point apart may swap next month, and the forecast jumps with them. An <strong>ensemble</strong> (averaging the top few) is more stable and often more accurate, because different models\' errors partly cancel. It is weaker when one model is clearly right (a strong seasonal model averaged with a naïve one gets diluted). A sensible policy is "auto": use the ensemble when its own backtest beats the winner. o9 lets a forecast iteration use either Ensemble or Best-fit as its strategy.',
    tip: 'Mention stability as well as accuracy — planners hate a forecast that changes shape every cycle.' },
  { q: 'The best-fit model produces a forecast that doubles next year. What do you do?',
    a: 'Best fit only guarantees the lowest backtest error among the candidates — not that the forecast is sensible. So a <strong>reasonability check</strong> follows: compare the forecast with recent actuals (year-over-year growth, level jumps, negative values, a season that vanished) and flag outliers for review. A planner then checks whether a driver explains it (a launch, distribution gain), overrides the model choice or the parameters, or caps the trend. Tracking how much volume fails such checks ("violations by volume") tells you whether the rules themselves need fixing.',
    tip: 'Separate "statistically best" from "business-reasonable"; both checks are part of a stat process.' },
];

export function mount(container) {
  container.innerHTML = createModuleShell({
    tag: 'Demand Planning · Accuracy & Best Fit',
    title: 'Best-Fit Model Selection',
    subtitle: 'No model wins on every series. Let a rule pick sensible candidates for each segment, backtest them on the same hidden months, keep the winner — or blend the top few.',
    tabs: [
      { id: 'live', label: '🏆 The tournament' },
      { id: 'how', label: '⚙️ Rules, scoring & ensemble', content: howTab() },
      { id: 'gov', label: '🧭 Checks & frequency', content: govTab() },
      { id: 'iq', label: '🎯 Interview Q&A' },
    ],
  });
  container.querySelector('#tab-iq').innerHTML = createIQSection(IQ);
  return buildCanvas(container);
}

function buildCanvas(container) {
  const tab = container.querySelector('#tab-live');
  const run = getRun(), N = run.history, H = run.horizon;
  const groups = run.groups.filter(g => g.winner);
  const opts = groups.map(g => ({ value: g.key, label: `${g.key.replace('@', ' @ ')} — ${g.segment}` }));
  tab.innerHTML = canvasBlock({
    id: 'bf',
    height: 520,
    caption: 'Top: the segment and the rule that chose this series\' candidate models. Middle: each candidate\'s rolling-origin backtest score (3 cut-offs × 6 months, lower is better); the winner is gold, the top-3 ensemble is the dashed pink row. Bottom: the last two years of history with the winner\'s and the ensemble\'s forecasts; the thick line is the one the selection policy picked. Hover a row for its bias.',
    controls: select('bf-series', 'Series', opts, 'CITY-BIKE@DC-NORTH') + select('bf-sel', 'Selection', SEL, 'best'),
    controls2: button('bf-back', '⏮ Re-run as of 6 months ago') + button('bf-now', 'Today\'s run'),
  }) + explainer(`
    <h3>What you're watching</h3>
    <p>The <strong>rule</strong> comes first: the series' profile (seasonal? trending? intermittent? new?) decides which models are even allowed to compete. Then every candidate is tuned and backtested on the same three cut-offs, and the scores are compared like for like. The lowest score wins and is refitted on the full history to forecast.</p>
    <p>Switch <strong>Selection</strong> to see the ensemble policy: averaging the top three is steadier, and on some series (look at the intermittent spare part and the new e-kits) it scores far better than any single model; on clean seasonal series it dilutes the winner. <strong>Re-run as of 6 months ago</strong> repeats the whole tournament on shorter history — on some series a different model wins, which is the case for re-running best fit regularly rather than once.</p>
    <p><strong>Interview angle:</strong> rules narrow, backtest decides, refit on full history; ensemble for stability; a reasonability check after.</p>`);

  const canvas = tab.querySelector('#bf-canvas');
  const ctx = canvas.getContext('2d');
  const $ = s => tab.querySelector(s);
  let key = 'CITY-BIKE@DC-NORTH', selection = 'best', back = 0, hoverRow = null, rows = [];
  const cache = new Map();
  const get = () => { const k = `${key}|${selection}|${back}`; if (!cache.has(k)) cache.set(k, tournament(groups.find(g => g.key === key), { selection, back, run })); return cache.get(k); };

  function draw() {
    const g = groups.find(x => x.key === key), bf = get();
    clear(ctx);
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = DPV.text; ctx.font = 'bold 12px system-ui';
    ctx.fillText(`${g.key.replace('@', ' @ ')}  ·  segment ${g.segment}${back ? `  ·  as of ${run.labels[N - 1 - back]} (6 months less history)` : ''}`, 20, 20);
    ctx.fillStyle = DPV.muted; ctx.font = '10px system-ui';
    wrap(ctx, `Rule: ${g.rule.rule}.  Scored on ${g.rule.metric === 'cumulative' ? 'cumulative error over each 6-month window' : 'WMAPE'}.`, 20, 38, 780, 13);
    if (!bf.winner) {
      rows = [];
      ctx.fillStyle = C.red; ctx.font = 'bold 12px system-ui'; ctx.textAlign = 'center';
      ctx.fillText(`Six months ago this series had only ${g.cleansed.length - g.offset - back} months of sales — no candidate could be backtested.`, 410, 200);
      ctx.fillStyle = DPV.muted; ctx.font = '11px system-ui';
      ctx.fillText('A new product has no tournament until it has enough history; it would get a launch or like-item forecast instead.', 410, 222);
      $('#bf-status').textContent = 'No eligible candidates at this date.';
      $('#bf-ledger').innerHTML = cards([{ color: C.red, title: 'No winner', body: 'Press "Today\'s run" to see the tournament with full history.' }]);
      return;
    }
    // tournament rows
    rows = [...bf.ranking];
    if (bf.ensemble) rows.push({ name: 'ensemble', label: `Ensemble: ${bf.ensemble.members.map(m => shortName(bf, m)).join(' + ')}`, eligible: true, score: bf.ensemble.score, wmape: bf.ensemble.wmape, ens: true });
    const top = 70, rh = Math.min(26, 190 / rows.length), x0 = 250, wMax = 470;
    const finite = rows.filter(r => r.eligible && Number.isFinite(r.score)).map(r => r.score);
    const sMax = Math.max(0.05, ...finite) * 1.08;
    rows.forEach((r, i) => {
      const y = top + i * rh, mid = y + rh / 2;
      const isWin = bf.winner && r.name === bf.winner.name, chosen = (r.ens && bf.chosen === 'ensemble') || (!r.ens && bf.chosen === r.name);
      if (hoverRow === i) { ctx.fillStyle = 'rgba(226,232,240,0.06)'; ctx.fillRect(14, y, 792, rh); }
      ctx.fillStyle = chosen ? DPV.text : DPV.muted; ctx.font = `${chosen ? 'bold ' : ''}10px system-ui`; ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
      ctx.fillText(trim(ctx, r.label, 225), x0 - 8, mid);
      if (!r.eligible || !Number.isFinite(r.score)) {
        ctx.fillStyle = DPV.muted; ctx.textAlign = 'left'; ctx.fillText('not eligible — history too short for this model', x0, mid); return;
      }
      const w = Math.max(2, (r.score / sMax) * wMax);
      if (r.ens) { ctx.setLineDash([4, 3]); ctx.strokeStyle = C.pink; ctx.lineWidth = 1.5; ctx.strokeRect(x0, y + 3, w, rh - 6); ctx.setLineDash([]); ctx.fillStyle = 'rgba(244,114,182,0.18)'; ctx.fillRect(x0, y + 3, w, rh - 6); }
      else { ctx.fillStyle = isWin ? C.amber : C.violet; ctx.globalAlpha = isWin ? 0.95 : 0.6; ctx.fillRect(x0, y + 3, w, rh - 6); ctx.globalAlpha = 1; }
      ctx.fillStyle = DPV.text; ctx.textAlign = 'left'; ctx.font = '10px system-ui';
      ctx.fillText(`${pct(r.score)}${isWin ? '  ★ winner' : ''}${chosen ? '  ← used' : ''}`, x0 + w + 6, mid);
    });
    // forecast chart
    const from = N - 24;
    const hist = g.cleansed.slice(from, N);
    const hz = Array(24).fill(null);
    const pad = back ? Array(24 - back).fill(null) : hz;
    const histShown = back ? hist.slice(0, 24 - back) : hist;
    const win = bf.model.forecast, ens = bf.ensemble?.forecast;
    const usedEns = bf.chosen === 'ensemble';
    const legendY = 296;
    drawLegend(ctx, 56, legendY, [
      { label: back ? 'History known at the time' : 'History (cleansed)', color: DPV.actual },
      ...(back ? [{ label: 'What happened next', color: DPV.muted, dash: [2, 3] }] : []),
      { label: `Winner: ${bf.winner.label}`, color: C.amber },
      ...(ens ? [{ label: 'Ensemble', color: C.pink, dash: [5, 3] }] : []),
    ]);
    drawLineChart(ctx, { x: 56, y: legendY + 14, w: 744, h: 170 }, {
      labels: run.labels.slice(from, N + H),
      series: [
        { values: histShown, color: DPV.actual, width: 1.6 },
        ...(back ? [{ values: hist.slice(24 - back - 1), from: 24 - back - 1, color: DPV.muted, dash: [2, 3], width: 1.2 }] : []),
        { values: win, from: pad.length, color: C.amber, width: usedEns ? 1.4 : 3 },
        ...(ens ? [{ values: ens, from: pad.length, color: C.pink, dash: [5, 3], width: usedEns ? 3 : 1.4 }] : []),
      ],
      windows: [{ from: pad.length, to: pad.length + H - 1, label: 'forecast', color: DPV.forecast }],
      yMin: 0,
    });
    const chosenF = usedEns ? ens : win;
    const rs = reasonability({ cleansed: back ? g.cleansed.slice(0, N - back) : g.cleansed }, chosenF);
    const r = hoverRow != null ? rows[hoverRow] : null;
    $('#bf-status').textContent = r
      ? `${r.label}: score ${pct(r.score)}${r.wmape != null ? ` · WMAPE ${pct(r.wmape)}` : ''}${r.cumulative != null && Number.isFinite(r.cumulative) ? ` · cumulative ${pct(r.cumulative)}` : ''}${r.bias != null ? ` · bias ${r.bias >= 0 ? '+' : ''}${pct(r.bias)}` : ''}`
      : `${rows.length - (bf.ensemble ? 1 : 0)} candidates · hover a row for its WMAPE, cumulative error and bias`;
    const runnerUp = bf.ranking.find(x => x.eligible && x.name !== bf.winner.name);
    $('#bf-ledger').innerHTML = cards([
      { color: C.amber, title: 'Winner', body: `<b>${bf.winner.label}</b> at <b>${pct(bf.winner.score)}</b>${runnerUp ? `; runner-up ${runnerUp.label} at ${pct(runnerUp.score)} (margin ${((runnerUp.score - bf.winner.score) * 100).toFixed(1)} pts)` : ''}.` },
      { color: C.pink, title: 'Ensemble', body: bf.ensemble ? `Top ${bf.ensemble.members.length} averaged: <b>${pct(bf.ensemble.score)}</b> — ${bf.ensemble.score < bf.winner.score ? `<b style="color:${C.green}">beats</b>` : 'does not beat'} the winner.` : 'Only one eligible model — nothing to blend.' },
      { color: C.teal, title: 'Selection policy', body: `"${SEL.find(s => s.value === selection).label}" → the forecast uses <b>${usedEns ? 'the ensemble' : bf.winner.label}</b>.` },
      { color: rs.flag ? C.red : C.green, title: 'Reasonability check (illustrative ±30% rule)', body: `Next 12 months <b>${fmt(rs.next)}</b> vs last 12 actuals <b>${fmt(rs.last)}</b>: <b>${rs.change >= 0 ? '+' : ''}${pct(rs.change)}</b> — ${rs.flag ? 'flag for planner review' : 'passes'}.` },
    ]);
  }

  $('#bf-series').addEventListener('change', e => { key = e.target.value; hoverRow = null; draw(); });
  $('#bf-sel').addEventListener('change', e => { selection = e.target.value; draw(); });
  $('#bf-back').addEventListener('click', () => { back = 6; draw(); });
  $('#bf-now').addEventListener('click', () => { back = 0; draw(); });
  canvas.addEventListener('mousemove', e => {
    const p = canvasPoint(canvas, e), rh = Math.min(26, 190 / Math.max(1, rows.length));
    const i = Math.floor((p.y - 70) / rh);
    const nh = p.y >= 70 && i >= 0 && i < rows.length ? i : null;
    if (nh !== hoverRow) { hoverRow = nh; draw(); }
  });
  canvas.addEventListener('mouseleave', () => { hoverRow = null; draw(); });
  draw();
  return null;
}

function shortName(bf, name) {
  const r = bf.ranking.find(x => x.name === name);
  return ({ holtWinters: 'HW add.', holtWintersMult: 'HW mult.', seasonalNaive: 'seasonal naïve', movingAverage: 'moving avg', ses: 'SES', holt: 'Holt', arima: 'ARIMA', causal: 'causal', croston: 'Croston', naive: 'naïve' })[name] || (r ? r.label : name);
}
function trim(ctx, s, w) { if (ctx.measureText(s).width <= w) return s; while (s.length > 3 && ctx.measureText(s + '…').width > w) s = s.slice(0, -1); return s + '…'; }
function wrap(ctx, text, x, y, w, lh) {
  let line = '', yy = y;
  for (const word of text.split(' ')) {
    const t = line ? line + ' ' + word : word;
    if (ctx.measureText(t).width > w && line) { ctx.fillText(line, x, yy); line = word; yy += lh; } else line = t;
  }
  if (line) ctx.fillText(line, x, yy);
}

function howTab() {
  const run = getRun(), f = FACTS(run);
  const G = run.groups.filter(g => g.winner);
  return scroll(
    section('Step 1 — rules narrow the candidates', 'The series\' profile decides which models may compete. These are this engine\'s rules (our teaching version of rules-based statistical forecasting by segment).',
      table(['Segment', 'Candidates', 'Why'], [
        ['Seasonal', 'Seasonal naïve, Holt–Winters (additive and multiplicative), SES, naïve', 'Only models with a seasonal term can repeat the season.'],
        ['Trending', 'Holt, ARIMA, SES, naïve', 'A level-only model lags a trend.'],
        ['Level (no trend, no season)', 'Moving average, SES, ARIMA, naïve; causal if promotions exist', 'Simple smoothers are hard to beat on stable demand.'],
        ['Intermittent / lumpy', 'Croston, moving average, SES, naïve — scored on cumulative error', 'Period WMAPE would reward a forecast of zero.'],
        ['New product (short history)', 'Naïve, moving average, SES, Holt', 'Too little history for seasonal models; adapt fast.'],
        ['No sales', 'None — zero forecast', 'Nothing to learn from.'],
      ])) +
    section('Step 2 — one backtest, same windows for all', 'Each candidate is tuned on its training window and scored on the same three 6-month tests, so the scores are comparable.',
      prose(`<p>On CITY-BIKE @ DC-NORTH the winner is <b>${f.cityWinner}</b> at <b>${pct(f.cityScore)}</b>; plain naïve, which ignores the season, scores <b>${pct(f.cityNaive)}</b>. Across the ${f.groups} forecastable series the engine picks <b>${f.families}</b> different winning models — the reason selection is done per series. SPARE-WHEEL is scored on <b>${f.spareMetric}</b> error, per its intermittent rule.</p>`)) +
    section('All series in this run', 'Winner and ensemble score from the engine\'s backtest. Bold = the better of the two.',
      table(['Series', 'Segment', 'Winner', 'Winner score', 'Ensemble score'], G.map(g => {
        const e = g.ensemble?.score, w = g.winner.score, eb = e != null && e < w;
        return [g.key, g.segment, g.winner.label, eb ? pct(w) : `<b>${pct(w)}</b>`, e == null ? '—' : eb ? `<b>${pct(e)}</b>` : pct(e)];
      }))) +
    section('Best fit vs ensemble', '',
      cards([
        { color: C.amber, title: 'Best fit', body: 'One model per series: easy to explain ("Holt–Winters, α = 0.3"), and best when one model is clearly right. But the winner of a short backtest can change on a fraction of a point.' },
        { color: C.pink, title: 'Ensemble', body: `Average the top few. Steadier, and errors of different models partly cancel. In this run the ensemble beats the winner on <b>${f.ensBeats.length}</b> of ${f.groups} series (${f.ensBeats.join(', ')}) — the noisy, short or intermittent ones.` },
        { color: C.teal, title: 'Auto', body: 'Use the ensemble only where its own backtest is better. Same evidence standard for both options.' },
      ]))
  );
}

function govTab() {
  const f = FACTS();
  return scroll(
    section('After the winner — is the forecast reasonable?', 'Lowest backtest error is not the same as a believable forecast.',
      cards([
        { color: C.red, title: 'Reasonability check', body: `Compare the forecast with recent history: year-on-year change, level jumps, vanished seasonality, negatives. With our illustrative rule (next 12 months vs last 12 beyond ±${REASONABLE * 100}%), <b>${f.flagged.length}</b> series are flagged: ${f.flagged.join(', ') || 'none'}.` },
        { color: C.amber, title: 'Violations by volume', body: `Count the problem by the volume it affects, not by series: the flagged series carry <b>${pct(f.flaggedVolShare)}</b> of total volume. A high share means the rules or candidate lists need work; a low one means a few planner reviews.` },
        { color: C.blue, title: 'Rule evaluation', body: 'Periodically ask whether each rule still produces winners from its own list — a "level" rule whose series now trend, or a seasonal rule losing to naïve, is a sign the segmentation has drifted.' },
      ])) +
    section('Best-fit frequency', 'How often should the tournament be re-run?',
      prose(`<p>Re-running best fit as of 6 months ago (the button on the canvas) changes the winner on <b>${f.changed.length}</b> of the ${f.comparable} series that could be scored then (${f.changed.join(', ') || 'none'})${f.tooShortThen.length ? `; ${f.tooShortThen.join(' and ')} had too little history to run at all` : ''}. Re-running often keeps models current but makes forecasts jump when two models are nearly tied; re-running rarely is stable but slow to notice change. A common compromise: <strong>refit parameters every cycle, re-select models less often</strong> (monthly or quarterly), and lock the choice for items in review.</p>`)) +
    section('Common misconceptions', '',
      table(['Belief', 'Reality'], [
        ['Best fit picks the true model.', 'It picks the lowest error on a few past windows — an estimate with noise. Close scores are ties.'],
        ['More candidate models is always better.', 'More candidates = more chances for one to win by luck on a short backtest. Rules keep the list sensible.'],
        ['An ensemble is always better.', 'Often, not always: on clean seasonal series averaging in weaker models dilutes the winner.'],
        ['If it is best fit, the planner should not touch it.', 'Reasonability checks and planner review still apply; best fit is the starting point.'],
        ['Parameters and model are chosen the same way.', 'Parameters are tuned in-sample; the model is chosen out-of-sample (backtest).'],
      ])) +
    section('In o9 (map level)', '',
      prose('<p>The o9 DP Product Guide names <strong>Best Fit Frequency</strong>, <strong>Stat Rule Evaluation</strong>, <strong>Violations Percentage by Volume</strong> and <strong>Forecast Reasonability</strong> among its statistical-forecasting capabilities, and states that each forecast iteration can use <strong>Ensemble or Best-fit</strong> as its forecast strategy, with the ML forecast joining the system best-fit algorithm when enabled. It does not document their settings, so the rules, the ±30% threshold and the scoring here are this tool\'s illustrations of the ideas, not o9 configuration.</p>'))
  );
}
