// dp/home.js — Demand Planning home: the full curriculum at a glance.
// At this stage every module is a planned outline (structure for review).
import { DP_MODULES, DP_GROUP_ORDER, DP_PAGES, DP_SOURCES } from '../../components/dp-curriculum.js';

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
        <div class="dp-status-banner">🏗️ <strong>Structure preview.</strong> All ${DP_MODULES.length} modules and ${DP_PAGES.length} practice pages are in place as outlines — each shows what it will teach, its planned interactive and its source. Content, the forecast engine and quizzes arrive in the build phases.</div>
      </div>

      <div class="scroll-content">
        <div class="section-header">
          <div class="section-title">Curriculum · ${DP_MODULES.length} modules in ${DP_GROUP_ORDER.length} groups</div>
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
                  <div class="dp-card-meta"><span class="dp-chip dp-depth-${m.depth}">${m.depth === 'deep' ? 'o9 deep' : m.depth === 'map' ? 'map level' : 'theory'}</span><span class="dp-chip">${m.level}</span><span class="dp-chip">${m.src.join(' · ')}</span></div>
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
  return null;
}
