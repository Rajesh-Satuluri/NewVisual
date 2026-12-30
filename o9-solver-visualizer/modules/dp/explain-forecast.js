// explain-forecast.js — Explain This Forecast (Phase 7 practice page).
//
// The Demand Planning counterpart of Explain This Plan. A forecast missed;
// read the evidence the way a demand planner does — history, forecast vs
// actual, error metrics, bias, tracking signal, segment, how the forecast was
// set up — and name the cause, where/when it shows, and the lever that fixes
// it. Scenarios come from sim/dp/scenarios.js: each injects ONE known cause
// into a real series and runs the real engine, and is kept only if removing
// the cause measurably reduces the error. The injected cause is the answer key.
import { scenarios, scenario, grade, explain, FACTS as ENGINE_FACTS, CAUSES, CAUSE_ORDER, LEVERS, COUNT, H, QUESTIONS, THRESH } from '../../sim/dp/scenarios.js';
import { clear, drawLineChart, drawBars, drawGroupedBars, drawLegend, canvasPoint, DPV, fmt, pct } from '../../components/dp-viz.js';
import { LABELS } from '../../sim/dp/series.js';
import { record, all, counts } from '../../data/progress-store.js';

export const CATEGORY = 'dp-explain';
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// Module titles for the links (ids are real DP module ids — the test checks).
export const MODULE_TITLES = {
  'dp-outliers': 'Outliers: Detect & Correct', 'dp-causal': 'Causal Models & Leading Indicators', 'dp-ses': 'Single Exponential Smoothing',
  'dp-segmentation': 'Segmentation', 'dp-fva': 'Forecast Value Added', 'dp-npi-promo': 'NPI, Promotions & Events',
  'dp-accuracy': 'MAD · MAPE · WMAPE · Bias', 'dp-lag-accuracy': 'Lag & Forecast Versions', 'dp-disaggregation': 'Mix % & Disaggregation',
  'dp-time-fence': 'Time Fences & Capacity', 'dp-holt-winters': 'Triple Exponential (Seasonality)', 'dp-judgment': 'Overrides & Stakeholders',
};
// What each cause looks like in the evidence — the reference table on the page.
export const SIGNATURES = {
  outlier: 'One history month far outside its neighbours; cleansing off; the forecast level jumps right after it.',
  promo: 'Under-forecast concentrated in one month that is on the promotion calendar; no drivers attached.',
  break: 'History steps to a new level a few months before the cut; a slow model (long window, small α); same-sign errors.',
  season: 'Biggest misses at seasonal turning points (flat model), or a wavy forecast on a series whose profile says “not seasonal”.',
  override: 'Final forecast differs from statistical in every month; error has one sign; |tracking signal| high.',
  npi: 'Only a handful of months since launch, all on the ramp; flat forecast under a rising actual.',
  intermittent: 'Many zero months (ADI > 1.32); best fit ranked by period WMAPE; huge % errors whatever the model.',
  lag: 'The version used is older than the latest data; newer versions would have caught the change.',
  mix: 'Item total looks fine but one location/channel misses; split by all-history mix % while the mix moved.',
  fence: 'A correct adjustment was entered for a month inside the frozen or slushy zone; plan of record ≈ old number there.',
};
export const Q_TEXT = {
  cause: 'What caused the miss?',
  where: 'Where or when does the evidence point?',
  lever: 'Which lever fixes it?',
};

// ── Pure helpers (exported for the test) ────────────────────────────────────
/** The month range the chart shows: up to 24 months of history, then the scored months. */
export function chartWindow(sc) {
  const from = sc.start > 0 ? Math.max(0, sc.start - 4) : Math.max(0, sc.cut - 24);
  return { from, to: sc.cut + sc.h - 1 };
}
/** Full-length arrays (absolute months from `from`) for the chart. */
export function chartSeries(sc) {
  const { from, to } = chartWindow(sc);
  const n = to - from + 1, at = t => t - from;
  const hist = Array(n).fill(null), act = Array(n).fill(null), fc = Array(n).fill(null), fx = Array(n).fill(null), st = Array(n).fill(null);
  for (let t = from; t < sc.cut; t++) hist[at(t)] = t < sc.start ? 0 : sc.history[t - sc.start];
  for (let i = 0; i < sc.h; i++) {
    act[at(sc.cut + i)] = sc.actual[i]; fc[at(sc.cut + i)] = sc.forecast[i];
    fx[at(sc.cut + i)] = sc.fixed[i]; st[at(sc.cut + i)] = sc.stat[i];
  }
  // join the actual line to the last history point so it reads as one series
  act[at(sc.cut - 1)] = hist[at(sc.cut - 1)];
  return { from, to, n, labels: LABELS.slice(from, to + 1), hist, act, fc, fx, st };
}
/** Is a where-option a month label (so a click on the chart can choose it)? */
export const isMonth = s => LABELS.includes(s);
/** Score line like Explain This Plan. */
export function scoreLine(c) {
  return c.attempted ? `Solved correctly: ${c.correct} of ${c.attempted} scenarios attempted (${COUNT} in the set)` : `No scenarios attempted yet — ${COUNT} in the set`;
}
/** First scenario not yet solved, given the stored results. */
export function resumeIndex(done) {
  let i = 0;
  while (i < COUNT && done[scenario(i).id]?.correct) i++;
  return i % COUNT;
}
export function FACTS() { return { ...ENGINE_FACTS(), h: H, minGainThreshold: THRESH.minGain }; }

// ── Page ────────────────────────────────────────────────────────────────────
export function mount(container) {
  const list = scenarios();
  container.innerHTML = `
  <div class="module-page">
    <div class="module-hero">
      <div class="module-tag">PRACTICE · DEMAND PLANNING</div>
      <h1 class="module-title">Explain This Forecast</h1>
      <p class="module-subtitle">A forecast missed. Read the evidence the way a demand planner does — history, forecast against what actually sold, error metrics, bias, tracking signal, segment, and how the forecast was set up — then name the cause, where it shows, and the lever that fixes it. Each of the ${COUNT} scenarios injects one known cause into a real series and runs the forecasting engine; the injected cause is the answer key.</p>
    </div>
    <div class="scroll-content">
      <style>
        .xf-top{display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between;margin-bottom:10px}
        .xf-top .canvas-controls{margin:0;flex-wrap:wrap}
        .xf-top select{max-width:100%;background:var(--bg2);color:var(--text);border:1px solid var(--border);border-radius:8px;padding:5px 8px;font-size:13px}
        .xf-score{font-size:13px;color:var(--text2)}
        .xf-grid{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.2fr);gap:14px;align-items:start}
        @media (max-width:980px){.xf-grid{grid-template-columns:minmax(0,1fr)}}
        .xf-card{background:var(--bg2);border:1px solid var(--border);border-radius:12px;padding:12px 14px;margin-bottom:12px}
        .xf-card h3{margin:0 0 8px;font-size:14px;color:var(--text)}
        .xf-cap{font-size:12px;color:var(--text3);margin:4px 2px 8px}
        .xf-read{font-size:12px;color:var(--text2);min-height:18px;margin:2px 2px 8px;font-variant-numeric:tabular-nums}
        .xf-tbl{width:100%;border-collapse:collapse;font-size:12.5px}
        .xf-tbl td{border-bottom:1px solid var(--border);padding:5px 4px;vertical-align:top;color:var(--text2)}
        .xf-tbl td:first-child{color:var(--text3);white-space:nowrap;padding-right:10px;width:1%}
        .xf-clues{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}
        @media (max-width:520px){.xf-clues{grid-template-columns:repeat(2,minmax(0,1fr))}}
        .xf-clue{border:1px solid var(--border);border-radius:10px;padding:7px 9px;background:var(--bg)}
        .xf-clue .k{font-size:11px;color:var(--text3)}
        .xf-clue .v{font-size:15px;font-weight:600;color:var(--text);font-variant-numeric:tabular-nums}
        .xf-clue .s{font-size:11px;color:var(--text3)}
        .xf-q{background:var(--bg2);border:1px solid var(--border);border-radius:12px;padding:12px 14px;margin:10px 0}
        .xf-q h4{margin:0 0 8px;color:var(--text);font-size:14px}
        .xf-opts{display:flex;flex-wrap:wrap;gap:6px}
        .xf-opt{border:1px solid var(--border);background:var(--bg);color:var(--text);border-radius:8px;padding:6px 10px;font-size:13px;cursor:pointer;text-align:left;max-width:100%;white-space:normal}
        .xf-opt.sel{border-color:var(--accent);box-shadow:0 0 0 1px var(--accent)}
        .xf-opt.right{border-color:var(--green);background:rgba(16,185,129,.15)}
        .xf-opt.wrong{border-color:var(--red);background:rgba(248,113,113,.15)}
        .xf-result{font-size:14px;padding:12px 14px;border-radius:10px;margin:10px 0;color:var(--text);line-height:1.5}
        .xf-result a{color:var(--accent-text)}
        .xf-gain{display:flex;flex-wrap:wrap;gap:8px;margin:8px 0}
        .xf-gain .xf-clue{min-width:130px}
        .xf-ref{width:100%;border-collapse:collapse;font-size:12.5px;margin-top:6px}
        .xf-ref th,.xf-ref td{border-bottom:1px solid var(--border);padding:5px 6px;text-align:left;vertical-align:top;color:var(--text2)}
        .xf-ref th{color:var(--text3);font-size:12px}
        .xf-ref a{color:var(--accent-text)}
        .xf-msg{font-size:13px;color:var(--text3);margin-left:6px}
        .xf-canvas{width:100%;display:block;border-radius:10px;cursor:crosshair}
      </style>

      <div class="xf-top">
        <div class="canvas-controls">
          <button class="ctrl-btn" id="xf-prev">◀ Previous</button>
          <select id="xf-pick" aria-label="Choose a scenario">${list.map((s, i) => `<option value="${i}">Scenario ${i + 1} · ${esc(s.series)}</option>`).join('')}</select>
          <button class="ctrl-btn" id="xf-next">Next ▶</button>
          <button class="ctrl-btn" id="xf-rand">🎲 Random</button>
        </div>
        <div class="xf-score" id="xf-score"></div>
      </div>

      <div class="xf-card">
        <h3 id="xf-title"></h3>
        <canvas id="xf-chart" class="xf-canvas" width="820" height="330"></canvas>
        <div class="xf-read" id="xf-read">Hover the chart for a month’s numbers; click a scored month to choose it as your “where” answer.</div>
        <div class="xf-cap">White = actual demand (history, then what sold in the ${H} scored months). Amber dashed = the forecast as issued. Shaded = the scored months; red rings = the two biggest misses. After you check, green = the forecast with the cause removed, and the cause month is marked.</div>
        <canvas id="xf-err" class="xf-canvas" width="820" height="160"></canvas>
        <div class="xf-cap">Error by scored month (forecast − actual: above zero = over-forecast). After you check, the green bars are the fixed forecast’s errors. Hover a bar to find it on the chart above.</div>
      </div>
      <div class="xf-grid">
        <div class="xf-card"><h3>How the forecast was made</h3><table class="xf-tbl" id="xf-setup"></table></div>
        <div class="xf-card"><h3>Clues — scored months</h3><div class="xf-clues" id="xf-clues"></div></div>
      </div>

      <div id="xf-questions"></div>
      <div class="canvas-controls"><button class="ctrl-btn" id="xf-check">✔ Check my answers</button><span class="xf-msg" id="xf-msg"></span></div>
      <div id="xf-result"></div>

      <div class="canvas-explainer" style="margin-top:16px">
        <h3>What you’re watching</h3>
        <p>Each scenario starts from a series in the illustrative bike-company dataset (or a small seeded series for a new product, a spare part or an accessory), changes <em>one</em> thing — a keyed error, a promotion left out, a level shift, the wrong model for the profile, a biased override, a short history, an intermittent series scored the wrong way, a stale version, a stale mix %, a fence — and runs the real models, metrics, cleansing, version, fence and hierarchy functions. A scenario is kept only if removing the cause cuts the error on its metric by at least ${Math.round(THRESH.minGain * 100)}% (across the set the fix improves it by ${Math.round(FACTS().meanGain * 100)}% on average). For intermittent items the metric is cumulative error (|bias| over the scored months), because monthly WMAPE is exactly the lens that misleads there — so the fixed forecast can still show a big monthly WMAPE.</p>
        <p><strong>Why it matters (interview angle):</strong> “Why did the forecast miss?” is the most common demand-planning case question. Strong answers go from evidence to cause to lever: the shape of the error (one month, every month, one direction), the bias and tracking signal, the segment, and the process step that changed the number — then the specific fix and how you would prove it worked (error before vs after, FVA).</p>
        <table class="xf-ref"><tr><th>Cause</th><th>What it looks like in the evidence</th><th>Lever</th><th>Learn it</th></tr>
          ${CAUSE_ORDER.map(c => `<tr><td><strong>${esc(CAUSES[c].label)}</strong></td><td>${esc(SIGNATURES[c])}</td><td>${esc(LEVERS[CAUSES[c].lever])}</td><td><a href="#${CAUSES[c].module}">${esc(MODULE_TITLES[CAUSES[c].module])}</a></td></tr>`).join('')}
        </table>
        <p style="color:var(--text3);font-size:12px;margin-top:8px">Illustrative engine and data, not o9’s engine or tenant data. Real misses often have more than one cause; each scenario here has exactly one so the answer key is unambiguous. Time-fence policy and thresholds follow the Time Fences module.</p>
      </div>
    </div>
  </div>`;

  const $ = s => container.querySelector(s);
  const chart = $('#xf-chart'), err = $('#xf-err');
  let alive = true, idx = 0, sc = null, answers = {}, checked = false, hover = null, geo = null, bars = null;

  function score() { $('#xf-score').textContent = scoreLine(counts(CATEGORY)); }

  function draw() {
    if (!alive || !sc) return;
    const cs = chartSeries(sc), rel = t => t - cs.from;
    const ctx = chart.getContext('2d');
    clear(ctx);
    const series = [
      { values: cs.hist, color: DPV.actual, width: 1.6 },
      { values: cs.act, color: DPV.actual, width: 2.2, dots: true },
      { values: cs.fc, color: DPV.warn, width: 2.2, dash: [6, 4], dots: true },
    ];
    if (checked) {
      if (sc.stat.some((v, i) => Math.abs(v - sc.forecast[i]) > 1e-9)) series.push({ values: cs.st, color: DPV.fitted, width: 1.4, dash: [2, 3] });
      series.push({ values: cs.fx, color: DPV.good, width: 2.4, dots: true });
    }
    const markers = sc.miss.map(t => ({ t: rel(t), v: sc.actual[t - sc.cut], color: DPV.bad }));
    if (checked) for (const t of sc.mark) if (t >= cs.from && t < sc.cut) markers.push({ t: rel(t), v: cs.hist[rel(t)], color: DPV.accent, shape: 'tri', label: 'cause' });
    if (checked && sc.cause === 'promo') markers.push({ t: rel(sc.info.p), v: sc.actual[sc.info.p - sc.cut], color: DPV.promo, shape: 'tri', label: 'promo' });
    if (checked && sc.cause === 'fence') markers.push({ t: rel(sc.cut + sc.info.i0), v: sc.actual[sc.info.i0], color: DPV.accent, shape: 'tri', label: sc.info.zone });
    geo = drawLineChart(ctx, { x: 56, y: 30, w: 744, h: 260 }, {
      labels: cs.labels, series, markers,
      windows: [{ from: rel(sc.cut), to: rel(sc.cut + sc.h - 1), label: 'scored months' }],
      vlines: [{ t: rel(sc.cut), between: true, label: 'forecast cut' }],
      cursor: hover, yLabel: 'units / month', labelEvery: cs.n > 20 ? 3 : cs.n > 12 ? 2 : 1,
    });
    const leg = [{ label: 'Actual', color: DPV.actual }, { label: 'Forecast as issued', color: DPV.warn, dash: [6, 4] }, { label: 'Biggest misses', color: DPV.bad, kind: 'dot' }];
    if (checked) { leg.push({ label: 'Fixed forecast', color: DPV.good }); if (series.length > 4) leg.push({ label: 'Statistical forecast', color: DPV.fitted, dash: [2, 3] }); }
    drawLegend(ctx, 56, 12, leg, { gap: 12 });

    const e = err.getContext('2d');
    clear(e);
    const labs = sc.actual.map((_, i) => LABELS[sc.cut + i]);
    const box = { x: 56, y: 14, w: 744, h: 116 };
    const hi = hover != null ? hover - rel(sc.cut) : null;
    if (checked) {
      bars = drawGroupedBars(e, box, { labels: labs, groups: [{ label: 'issued', values: sc.errors, color: DPV.warn }, { label: 'fixed', values: sc.fixed.map((v, i) => v - sc.actual[i]), color: DPV.good }] });
      bars.barAt = px => { const i = Math.floor((px - box.x) / bars.slot); return i >= 0 && i < labs.length ? i : -1; };
    } else {
      bars = drawBars(e, box, { labels: labs, values: sc.errors, colorOf: v => (v >= 0 ? DPV.warn : DPV.bad), highlight: hi != null && hi >= 0 && hi < sc.h ? hi : null, valueFmt: v => fmt(v) });
    }
  }

  function readout(t) {
    if (t == null || !sc) return;
    const cs = chartSeries(sc), abs = t + cs.from, i = abs - sc.cut;
    let txt = `<strong>${LABELS[abs]}</strong> · `;
    if (i < 0) txt += `history ${fmt(cs.hist[t])}`;
    else txt += `actual ${fmt(sc.actual[i])} · forecast ${fmt(sc.forecast[i], 1)} · error ${sc.errors[i] >= 0 ? '+' : ''}${fmt(sc.errors[i], 1)} (${pct(sc.actual[i] ? sc.errors[i] / sc.actual[i] : NaN, 0)})${checked ? ` · fixed ${fmt(sc.fixed[i], 1)}` : ''}`;
    $('#xf-read').innerHTML = txt;
  }

  function choose(q, v) {
    if (checked) return;
    answers[q] = v;
    container.querySelectorAll(`.xf-q[data-q="${q}"] .xf-opt`).forEach(b => b.classList.toggle('sel', b.dataset.v === v));
    $('#xf-msg').textContent = '';
  }

  function load(i) {
    idx = ((i % COUNT) + COUNT) % COUNT;
    sc = list[idx];
    answers = {}; checked = false; hover = null;
    $('#xf-pick').value = String(idx);
    const prev = all(CATEGORY)[sc.id];
    $('#xf-title').textContent = `Scenario ${idx + 1} of ${COUNT} · ${sc.series} · forecast cut ${LABELS[sc.cut]}${prev ? (prev.correct ? ' · ✅ solved' : ' · attempted') : ''}`;
    const st = sc.setup;
    const rows = [['Series', sc.series], ['Level', st.level], ['Model', st.model], ['History used', st.history], ['Drivers', st.drivers], ['Version used', st.version], ['Adjustments', st.adjustments], ['Time fence', st.fence]];
    $('#xf-setup').innerHTML = rows.map(([k, v]) => `<tr><td>${k}</td><td>${esc(v)}</td></tr>`).join('');
    const b = sc.before, p = sc.profile;
    const seg = [p.demandClass, p.trend.flag ? `trend ${p.trend.direction}` : 'no trend', p.seasonality.testable ? (p.seasonality.flag ? 'seasonal' : 'not seasonal') : 'seasonality untestable', p.lifecycle].join(' · ');
    const clue = (k, v, s = '') => `<div class="xf-clue"><div class="k">${k}</div><div class="v">${v}</div><div class="s">${s}</div></div>`;
    $('#xf-clues').innerHTML = [
      clue('WMAPE', pct(b.wmape), `accuracy ${pct(b.accuracy)}`),
      clue('Bias', `${b.bias >= 0 ? '+' : ''}${pct(b.bias)}`, b.bias >= 0 ? 'over-forecast' : 'under-forecast'),
      clue('Tracking signal', b.trackingSignal.toFixed(1), Math.abs(b.trackingSignal) > 4 ? 'beyond ±4 — alarm' : 'within ±4'),
      clue('MAD', fmt(b.mad, 1), 'units / month'),
      clue('MAPE', pct(b.mape), b.mapeSkipped ? `${b.mapeSkipped} zero month(s) skipped` : 'all months scored'),
      clue('Final vs statistical', `${sc.finalVsStat >= 0 ? '+' : ''}${pct(sc.finalVsStat)}`, 'sum over scored months'),
      clue('Worst month', LABELS[sc.cut + sc.worst], `error ${sc.errors[sc.worst] >= 0 ? '+' : ''}${fmt(sc.errors[sc.worst], 0)}`),
      clue('Same-sign months', `${Math.max(sc.errors.filter(x => x > 0).length, sc.errors.filter(x => x < 0).length)} of ${sc.h}`, 'error direction'),
      clue('Segment (history)', `<span style="font-size:12px">${esc(seg)}</span>`, `CoV ${p.cov.toFixed(2)} · ADI ${Number.isFinite(p.adi) ? p.adi.toFixed(2) : '—'}`),
    ].join('');

    const label = (q, v) => (q === 'cause' ? CAUSES[v].label : q === 'lever' ? LEVERS[v] : v);
    $('#xf-questions').innerHTML = QUESTIONS.map((q, qi) => `<div class="xf-q" data-q="${q}">
        <h4>${qi + 1}. ${Q_TEXT[q]}</h4>
        <div class="xf-opts">${sc.options[q].map(v => `<button class="xf-opt" data-v="${esc(v)}">${esc(label(q, v))}</button>`).join('')}</div>
      </div>`).join('');
    $('#xf-questions').querySelectorAll('.xf-opt').forEach(bt => bt.addEventListener('click', () => choose(bt.closest('.xf-q').dataset.q, bt.dataset.v)));
    $('#xf-result').innerHTML = '';
    $('#xf-msg').textContent = '';
    $('#xf-check').disabled = false;
    $('#xf-read').textContent = 'Hover the chart for a month’s numbers; click a scored month to choose it as your “where” answer.';
    score();
    draw();
  }

  function check() {
    if (checked) return;
    const missing = QUESTIONS.filter(q => answers[q] == null);
    if (missing.length) { $('#xf-msg').textContent = `Answer all three first (${missing.length} left).`; return; }
    checked = true;
    const g = grade(sc, answers);
    QUESTIONS.forEach(q => {
      container.querySelectorAll(`.xf-q[data-q="${q}"] .xf-opt`).forEach(bt => {
        if (bt.dataset.v === sc.answer[q]) bt.classList.add('right');
        else if (answers[q] === bt.dataset.v) bt.classList.add('wrong');
      });
    });
    record(CATEGORY, sc.id, { correct: g.correct, right: g.right, total: g.total });
    const b = sc.before, a = sc.after, isBias = sc.metric === 'absBias';
    const mod = sc.module;
    const card = (k, v, s) => `<div class="xf-clue"><div class="k">${k}</div><div class="v">${v}</div><div class="s">${s}</div></div>`;
    $('#xf-result').innerHTML = `<div class="xf-result" style="background:${g.correct ? 'rgba(16,185,129,.15)' : 'rgba(251,191,36,.15)'}">
      <div>${g.correct ? '🎯 All three right.' : `${g.right} of ${g.total} right.`} The injected cause: <strong>${esc(CAUSES[sc.cause].label)}</strong> · evidence: <strong>${esc(sc.answer.where)}</strong> · lever: <strong>${esc(LEVERS[sc.answer.lever])}</strong>.</div>
      <div class="xf-gain">
        ${card(isBias ? 'Cumulative error' : 'WMAPE', `${pct(isBias ? Math.abs(b.bias) : b.wmape)} → ${pct(isBias ? Math.abs(a.bias) : a.wmape)}`, `${Math.round(sc.gain * 100)}% better with the fix`)}
        ${card('Bias', `${pct(b.bias)} → ${pct(a.bias)}`, 'over the scored months')}
        ${card('Tracking signal', `${b.trackingSignal.toFixed(1)} → ${a.trackingSignal.toFixed(1)}`, '|TS| > 4 = alarm')}
        ${card('MAD', `${fmt(b.mad, 1)} → ${fmt(a.mad, 1)}`, 'units / month')}
      </div>
      <p style="margin:6px 0">${explain(sc)}</p>
      <div>Learn it: <a href="#${mod}">${esc(MODULE_TITLES[mod])}</a>${sc.cause === 'season' ? ` · <a href="#dp-holt-winters">${MODULE_TITLES['dp-holt-winters']}</a>` : ''}${sc.cause === 'override' ? ` · <a href="#dp-judgment">${MODULE_TITLES['dp-judgment']}</a>` : ''} · <a href="#" id="xf-go">Next scenario →</a></div>
    </div>`;
    $('#xf-go').addEventListener('click', e => { e.preventDefault(); load(idx + 1); });
    $('#xf-check').disabled = true;
    $('#xf-title').textContent = `Scenario ${idx + 1} of ${COUNT} · ${sc.series} · forecast cut ${LABELS[sc.cut]}${g.correct ? ' · ✅ solved' : ' · attempted'}`;
    score();
    draw();
  }

  // Linked views: hover either canvas → cursor + read-out on both; click a scored month → "where" answer.
  const onChartMove = e => { if (!geo) return; const p = canvasPoint(chart, e); hover = geo.tAt(p.x); readout(hover); draw(); };
  const onErrMove = e => { if (!bars || !sc) return; const p = canvasPoint(err, e); const i = bars.barAt(p.x); if (i < 0) return; hover = sc.cut + i - chartWindow(sc).from; readout(hover); draw(); };
  const pickMonth = abs => { const l = LABELS[abs]; if (sc.options.where.includes(l)) choose('where', l); };
  chart.addEventListener('mousemove', onChartMove);
  err.addEventListener('mousemove', onErrMove);
  chart.addEventListener('mouseleave', () => { hover = null; draw(); });
  err.addEventListener('mouseleave', () => { hover = null; draw(); });
  chart.addEventListener('click', e => { if (!geo) return; const p = canvasPoint(chart, e); pickMonth(geo.tAt(p.x) + chartWindow(sc).from); });
  err.addEventListener('click', e => { if (!bars) return; const p = canvasPoint(err, e); const i = bars.barAt(p.x); if (i >= 0) pickMonth(sc.cut + i); });

  $('#xf-prev').addEventListener('click', () => load(idx - 1));
  $('#xf-next').addEventListener('click', () => load(idx + 1));
  $('#xf-rand').addEventListener('click', () => load(Math.floor(Math.random() * COUNT)));
  $('#xf-pick').addEventListener('change', e => load(Number(e.target.value)));
  $('#xf-check').addEventListener('click', check);
  const onProgress = () => { if (alive) score(); };
  window.addEventListener('o9scs:progress', onProgress);

  load(resumeIndex(all(CATEGORY)));
  return () => { alive = false; window.removeEventListener('o9scs:progress', onProgress); };
}
