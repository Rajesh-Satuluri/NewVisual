// dp/home.js — Demand Planning home: the full curriculum at a glance.
// At this stage every module is a planned outline (structure for review).
import { DP_MODULES, DP_GROUP_ORDER, DP_PAGES, DP_SOURCES } from '../../components/dp-curriculum.js';
import { DP_BUILT } from './built.js';
import { clear, drawLineChart, drawBars, drawLegend, canvasPoint, DPV, fmt, pct } from '../../components/dp-viz.js';

const GROUP_BLURB = {
  'DP Foundations': 'What demand planning is, the process, and the vocabulary.',
  'Framing the Forecast': 'Horizon, grain, drivers, data exploration and cleansing — before any model.',
  'Statistical Models': 'From naïve baselines through exponential smoothing to ARIMA and causal models.',
  'Accuracy & Best Fit': 'Measuring error, backtesting, choosing a model, lag accuracy and FVA.',
  'Hierarchy & Consensus': 'Forecasting across levels, splitting by mix, and agreeing one number.',
  'ML Forecasting': 'ML basics, then the o9 ML engine in depth: drivers, strategies, slicing, SHAP.',
  'o9 DP Platform': 'The o9 DP capability map — named in the Product Guide, taught at map level.',
  'Demand–Supply Integration': 'DSI, market intelligence, rolling forecasts, time fences and the bridge to Supply.',
};

export function mount(container) {
  const byGroup = g => DP_MODULES.filter(m => m.group === g);
  container.innerHTML = `
    <div class="module-page">
      <div class="module-hero">
        <div class="module-tag">o9 DP Mastery · Start Here</div>
        <h1 class="module-title">Master o9 Demand Planning</h1>
        <p class="module-subtitle">A beginner → interview-ready path through demand planning: framing the forecast, statistical and ML models, accuracy and best fit, hierarchy and consensus, the o9 ML forecasting engine, and how the forecast feeds the Supply solver.</p>
        ${DP_PAGES.every(p => DP_BUILT.has(p.id))
          ? `<div class="dp-status-banner">✅ <strong>All built.</strong> ${DP_MODULES.length} modules, each with a live canvas, interview Q&amp;A and a quiz, plus ${DP_PAGES.length} pages: Forecast Lab, Forecast Replay, ML Lab, Demand → Supply, Master Map, Glossary, Cheat Sheet, Interview Q&amp;A, Mock Interview, Explain This Forecast, Dashboard and Review Center.</div>`
          : `<div class="dp-status-banner">🏗️ <strong>Build in progress.</strong> All ${DP_MODULES.length} modules are built. Pages built so far: ${DP_PAGES.filter(p => DP_BUILT.has(p.id)).map(p => `<a href="#${p.id}">${p.label}</a>`).join(' · ') || 'none yet'}.</div>`}
      </div>

      <div class="scroll-content">
        <div class="section-header">
          <div class="section-title">Engine preview · a real forecast run</div>
          <div class="section-desc">Everything on the Demand side is driven by one forecasting engine run on our own illustrative bike-company data (11 item × location series, 36 months of history, 12 months ahead). Pick a series to see what the engine did with it.</div>
        </div>
        <div class="canvas-wrap">
          <div class="canvas-controls" style="margin-bottom:8px">
            <label class="ctrl-label" for="dph-series">Series</label>
            <select id="dph-series" class="ctrl-btn"></select>
            <span class="ctrl-label" id="dph-readout"></span>
          </div>
          <canvas id="dph-fc" width="820" height="320" style="width:100%;max-width:820px" aria-label="History, cleansed history, fitted values and the 12-month forecast for the selected series"></canvas>
          <canvas id="dph-rank" width="820" height="210" style="width:100%;max-width:820px;margin-top:8px" aria-label="Backtest error of each candidate model for the selected series"></canvas>
          <div id="dph-facts" class="info-grid" style="margin-top:12px"></div>
        </div>

        <div class="section-header">
          <div class="section-title">Curriculum · ${DP_MODULES.length} modules in ${DP_GROUP_ORDER.length} groups · ${DP_MODULES.filter(m => DP_BUILT.has(m.id)).length} built</div>
          <div class="section-desc">Use the <strong>Supply | Demand</strong> switch at the top of the sidebar to move between the two tools. Progress is tracked separately for each.</div>
        </div>
        ${DP_GROUP_ORDER.map((g, i) => `
          <div class="dp-group">
            <div class="dp-group-head"><span class="dp-group-num">${i + 1}</span><div><div class="dp-group-title">${g}</div><div class="dp-group-blurb">${GROUP_BLURB[g] || ''} · ${byGroup(g).length} modules</div></div></div>
            <div class="info-grid">
              ${byGroup(g).map(m => `
                <a href="#${m.id}" class="info-card" style="text-decoration:none; display:block">
                  <div class="info-card-title">${m.icon} ${m.label}</div>
                  <div class="info-card-body">${m.desc}</div>
                  <div class="dp-card-meta">${DP_BUILT.has(m.id) ? '<span class="dp-chip dp-built">✓ built</span>' : '<span class="dp-chip">outline</span>'}<span class="dp-chip dp-depth-${m.depth}">${m.depth === 'deep' ? 'o9 deep' : m.depth === 'map' ? 'map level' : 'theory'}</span><span class="dp-chip">${m.level}</span><span class="dp-chip">${m.src.join(' · ')}</span></div>
                </a>`).join('')}
            </div>
          </div>`).join('')}

        <div class="section-header" style="margin-top:28px">
          <div class="section-title">Sources</div>
          <div class="section-desc">Content is paraphrased and taught, not copied; all examples use our own illustrative data.</div>
        </div>
        <div class="prose">
          <ul>${Object.entries(DP_SOURCES).map(([k, v]) => `<li><strong>${k}</strong> — ${v}</li>`).join('')}</ul>
          <p><strong>Depth labels.</strong> <em>theory</em> = course material; <em>o9 deep</em> = the o9 ML engine, which the Product Guide describes in detail; <em>map level</em> = capabilities the Guide's contents list names but does not describe, so they are taught as a map rather than in depth.</p>
        </div>
      </div>
    </div>`;
  return mountPreview(container);
}

// ── Engine preview: one real forecast run, charted ──────────────────────────
function mountPreview(container) {
  const sel = container.querySelector('#dph-series');
  const fc = container.querySelector('#dph-fc'), rank = container.querySelector('#dph-rank');
  if (!sel || !fc || !rank) return null;
  let run = null, key = 'CITY-BIKE@DC-NORTH', hover = null, geo = null, alive = true;
  const ready = import('../../sim/dp-engine.js').then(async ({ runForecast }) => {
    const { DATASET } = await import('../../sim/dp/series.js');
    if (!alive) return;
    run = runForecast(DATASET);
    sel.innerHTML = run.groups.map(g => `<option value="${g.key}">${g.key.replace('@', ' @ ')}</option>`).join('');
    sel.value = key;
    draw();
  });
  const H = () => run.history;
  function draw() {
    if (!run) return;
    const g = run.groups.find(x => x.key === key);
    const ctx = fc.getContext('2d');
    clear(ctx);
    const bt = run.config.backtest || { h: 6, origins: 3 };
    const btFrom = H() - bt.h - (bt.origins - 1);
    geo = drawLineChart(ctx, { x: 56, y: 40, w: 744, h: 240 }, {
      labels: run.labels,
      windows: [{ from: btFrom, to: H() - 1, label: 'backtest window', color: DPV.holdout }, { from: H(), to: H() + run.horizon - 1, label: 'forecast horizon', color: DPV.forecast }],
      series: [
        { values: g.history, color: DPV.actual, width: 1.6 },
        { values: g.cleansed.map((v, i) => (v !== g.history[i] ? v : null)), color: DPV.cleansed, dots: true, dotR: 3 },
        { values: g.fitted, color: DPV.fitted, dash: [4, 3], width: 1.4 },
        { values: g.forecast, from: H(), color: DPV.forecast, width: 2.4 },
      ],
      markers: g.changes.map(c => ({ t: c.t, v: g.history[c.t], color: DPV.bad, label: 'outlier' })),
      cursor: hover,
    });
    drawLegend(ctx, 56, 16, [
      { label: 'Actual', color: DPV.actual }, { label: 'Cleansed', color: DPV.cleansed, kind: 'dot' },
      { label: 'Fitted (one step ahead)', color: DPV.fitted, dash: [4, 3] }, { label: 'Forecast', color: DPV.forecast },
    ]);
    const rctx = rank.getContext('2d');
    clear(rctx);
    rctx.fillStyle = DPV.muted; rctx.font = '10px system-ui'; rctx.fillText('Backtest error (WMAPE) of each candidate — the lowest wins', 56, 16);
    const rk = g.ranking.filter(r => r.eligible);
    drawBars(rctx, { x: 56, y: 30, w: 744, h: 150 }, {
      labels: rk.map(r => r.label.replace(/\s*\(.*\)/, '').replace('Triple exponential', 'Holt–Winters')),
      values: rk.map(r => r.score), valueFmt: v => pct(v), yFmt: v => pct(v, 0),
      colorOf: (v, i) => (rk[i].name === g.chosen ? DPV.good : '#64748B'),
    });
    const facts = [
      { c: DPV.warn, t: 'Segment', b: `<b>${g.segment}</b> — ${g.profile.demandClass} demand, CoV ${g.profile.cov.toFixed(2)}, ${g.profile.seasonality.flag ? 'seasonal' : 'not seasonal'}, trend ${g.profile.trend.flag ? g.profile.trend.direction : 'none'}.` },
      { c: DPV.good, t: 'Best fit', b: `<b>${g.winner.label}</b> with a backtest WMAPE of <b>${pct(g.winner.score)}</b>, out of ${rk.length} candidates the rule allowed.` },
      { c: DPV.bad, t: 'Cleansing', b: g.changes.length ? g.changes.map(c => `${run.labels[c.t]}: ${fmt(c.from)} → ${fmt(c.to)}`).join('; ') : 'No outliers corrected in this history.' },
      { c: DPV.forecast, t: 'Next 12 months', b: `Forecast total <b>${fmt(g.forecast.reduce((a, b) => a + b, 0))}</b> vs <b>${fmt(g.history.slice(-12).reduce((a, b) => a + b, 0))}</b> in the last 12 months of history.` },
    ];
    container.querySelector('#dph-facts').innerHTML = facts.map(f => `<div class="info-card" style="border-left:3px solid ${f.c}"><div class="info-card-title">${f.t}</div><div class="info-card-body">${f.b}</div></div>`).join('');
    const ro = container.querySelector('#dph-readout');
    if (ro) {
      if (hover == null) ro.textContent = 'Hover the chart to read values.';
      else {
        const t = hover, a = g.history[t], f = t < H() ? g.fitted[t] : g.forecast[t - H()];
        ro.textContent = `${run.labels[t]} · ${t < H() ? `actual ${fmt(a)} · fitted ${fmt(f)}` : `forecast ${fmt(f)}`}`;
      }
    }
  }
  sel.addEventListener('change', () => { key = sel.value; draw(); });
  fc.addEventListener('mousemove', e => { if (!geo) return; const p = canvasPoint(fc, e); hover = geo.tAt(p.x); draw(); });
  fc.addEventListener('mouseleave', () => { hover = null; draw(); });
  ready.catch(e => console.error('DP preview', e));
  return () => { alive = false; };
}
