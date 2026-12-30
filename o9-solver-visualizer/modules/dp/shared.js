// dp/shared.js — helpers every Demand Planning module uses.
//
// getRun()      the one forecast-engine run on the illustrative dataset,
//               computed once per page load and shared by all modules
// getDataset()  the dataset itself (11 item × location series, 36 + 12 months)
// cards(list)   an info-card grid: [{ color, title, body }]
// table(head, rows)  a compare-table
// canvasBlock({ id, caption, height, controls, after })  the standard canvas
//               wrapper (caption, canvas, controls row, status line, ledger)
// explainer(html)    the "What you're watching" box under a canvas
// animate(draw)      requestAnimationFrame loop → cleanup function
//
// Modules must not hard-code numbers that come from the engine: compute them
// at render time from getRun(), or export them from a FACTS function that the
// module tests (sim/dp/modules-g*.test.mjs) check against the engine.
import { runForecast } from '../../sim/dp-engine.js';
import { DATASET } from '../../sim/dp/series.js';

let RUN = null;
export function getRun() {
  if (!RUN) RUN = runForecast(DATASET);
  return RUN;
}
export const getDataset = () => DATASET;
export const groupOf = key => getRun().groups.find(g => g.key === key);

export const C = {
  teal: '#0EA5A4', blue: '#38BDF8', violet: '#A78BFA', pink: '#F472B6', amber: '#FBBF24',
  green: '#10B981', red: '#F87171', orange: '#FB923C', slate: '#64748B', indigo: '#6366F1',
};

export function cards(list) {
  return `<div class="info-grid">${list.map(c => `
    <div class="info-card" style="border-left:3px solid ${c.color || C.teal}"><div class="info-card-title">${c.title}</div><div class="info-card-body">${c.body}</div></div>`).join('')}</div>`;
}

export function table(head, rows) {
  return `<div class="table-scroll"><table class="compare-table">
    <thead><tr>${head.map(h => `<th>${h}</th>`).join('')}</tr></thead>
    <tbody>${rows.map(r => `<tr>${r.map((c, i) => `<td style="${i === 0 ? 'font-weight:600;color:var(--text)' : 'color:var(--text2)'}">${c}</td>`).join('')}</tr>`).join('')}</tbody>
  </table></div>`;
}

export function section(title, desc, body = '') {
  return `<div class="section-header"><div class="section-title">${title}</div>${desc ? `<div class="section-desc">${desc}</div>` : ''}</div>${body}`;
}

export const prose = html => `<div class="prose">${html}</div>`;
export const scroll = html => `<div class="scroll-content">${html}</div>`;

export function canvasBlock({ id, caption, height = 340, controls = '', controls2 = '', status = '' }) {
  return `
    <div class="canvas-wrap">
      <div class="canvas-caption" id="${id}-caption">${caption}</div>
      <canvas id="${id}-canvas" width="820" height="${height}" style="width:100%;max-width:820px"></canvas>
      ${controls ? `<div class="canvas-controls">${controls}</div>` : ''}
      ${controls2 ? `<div class="canvas-controls" style="margin-top:6px">${controls2}</div>` : ''}
      <div class="canvas-controls" style="margin-top:6px"><span class="ctrl-label" id="${id}-status">${status}</span></div>
      <div id="${id}-ledger" style="margin-top:14px"></div>
    </div>`;
}

export const explainer = html => `<div class="canvas-explainer">${html}</div>`;

export function slider(id, label, min, max, step, value) {
  return `<label class="ctrl-label" for="${id}">${label} <b id="${id}-val">${value}</b></label>
    <input type="range" id="${id}" min="${min}" max="${max}" step="${step}" value="${value}" style="width:150px">`;
}

export function select(id, label, options, value) {
  return `<label class="ctrl-label" for="${id}">${label}</label>
    <select id="${id}" class="ctrl-btn">${options.map(o => `<option value="${o.value}" ${o.value === value ? 'selected' : ''}>${o.label}</option>`).join('')}</select>`;
}

export const button = (id, label) => `<button class="ctrl-btn" id="${id}">${label}</button>`;

// A redraw-on-demand loop: call `kick()` after state changes; returns cleanup.
export function animate(draw) {
  let raf = null, alive = true;
  const loop = now => { if (!alive) return; const more = draw(now); raf = more ? requestAnimationFrame(loop) : null; };
  return {
    kick() { if (alive && raf == null) raf = requestAnimationFrame(loop); },
    stop() { alive = false; if (raf != null) cancelAnimationFrame(raf); raf = null; },
  };
}

// ── ML engine (sim/dp-ml.js) ────────────────────────────────────────────────
// The ML run trains gradient-boosted trees on the 30-series store panel and
// takes about a second, so it is loaded lazily, run after the page has
// painted, and cached per config for the rest of the session. Modules show a
// "training…" status until the promise resolves.
const ML_CACHE = new Map();
export function getML(config = {}) {
  const key = JSON.stringify(config);
  if (!ML_CACHE.has(key)) {
    ML_CACHE.set(key, (async () => {
      const [{ runML }, { PANEL }] = await Promise.all([import('../../sim/dp-ml.js'), import('../../sim/dp/ml/panel.js')]);
      await new Promise(r => setTimeout(r, 30));   // let the page paint first
      return runML(PANEL, config);
    })());
  }
  return ML_CACHE.get(key);
}
export const getPanel = () => import('../../sim/dp/ml/panel.js').then(m => m.PANEL);
// Defer any heavy synchronous computation until after paint; cached by key.
const HEAVY = new Map();
export function later(key, fn) {
  if (!HEAVY.has(key)) HEAVY.set(key, new Promise(r => setTimeout(() => r(fn()), 30)));
  return HEAVY.get(key);
}
