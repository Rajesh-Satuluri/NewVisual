// dp/planned.js — outline page for a Demand Planning module or page that has
// not been built yet: what it will teach, its planned interactive, its sources.
import { DP_SOURCES, DP_DEPTH } from '../../components/dp-curriculum.js';

export function mount(container, item) {
  const isModule = !!item.group;
  container.innerHTML = `
    <div class="module-page">
      <div class="module-hero">
        <div class="module-tag">${isModule ? `Demand Planning · ${item.group}` : 'Demand Planning'}</div>
        <h1 class="module-title">${item.icon} ${item.label}</h1>
        <p class="module-subtitle">${item.desc}</p>
        <div class="dp-status-banner">🏗️ <strong>Planned — ${item.phase}.</strong> This page is an outline so the structure can be reviewed. The live canvas${isModule ? ', quiz and self-explain prompts' : ''} arrive when its phase is built.</div>
      </div>
      <div class="scroll-content">
        ${isModule ? `
        <div class="info-grid">
          <div class="info-card">
            <div class="info-card-title">📚 What this module will teach</div>
            <div class="info-card-body"><ul class="dp-topics">${item.topics.map(t => `<li>${t}</li>`).join('')}</ul></div>
          </div>
          <div class="info-card">
            <div class="info-card-title">🎛️ Planned live canvas</div>
            <div class="info-card-body">${item.viz}</div>
          </div>
          <div class="info-card">
            <div class="info-card-title">📎 Grounded in</div>
            <div class="info-card-body">
              <ul class="dp-topics">${item.src.map(s => `<li>${DP_SOURCES[s]}</li>`).join('')}</ul>
              <div class="dp-card-meta"><span class="dp-chip dp-depth-${item.depth}">${DP_DEPTH[item.depth]}</span></div>
            </div>
          </div>
        </div>` : `
        <div class="info-grid"><div class="info-card">
          <div class="info-card-title">🎛️ What this page will do</div>
          <div class="info-card-body">${item.desc}</div>
        </div></div>`}
        <p style="margin-top:18px"><a class="ctrl-btn" href="#dp-home" style="text-decoration:none">← Demand Planning home</a></p>
      </div>
    </div>`;
  return null;
}
