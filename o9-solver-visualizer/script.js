import { MODULES, ALL_MODULES, modulesFor, renderNav, updateProgress } from './components/nav.js';
import { DP_PAGES, domainOf, DOMAIN_HOME } from './components/dp-curriculum.js';
import { initTabs, initIQ } from './components/module-shell.js';
import { initIQEdits } from './components/iq-edits.js';
import { initCommandPalette } from './components/command-palette.js';
import { initKeyboard } from './components/keyboard.js';
import { renderPager } from './components/pager.js';
import { toast } from './components/toast.js';
import { maybeRunTour } from './components/tour.js';
import { createQuiz, initQuiz } from './components/quiz.js';
import { createSelfExplain, initSelfExplain } from './components/self-explain.js';
import { QUIZ_BANK } from './data/quiz-bank.js';
import { SELF_EXPLAIN } from './data/self-explain.js';
import { LIVE_RUNS } from './data/live-runs.js';
import { DP_QUIZ_BANK, DP_SELF_EXPLAIN } from './data/dp-banks.js';
import { DP_BUILT } from './modules/dp/built.js';
import { record } from './data/progress-store.js';
import { initCloudSync } from './components/cloudsync.js';
import { initCloudSyncUI } from './components/cloudsync-ui.js';

// A module counts as "complete" only when its quiz is passed at this ratio —
// mastery, not merely opening the page. Honest progress.
const QUIZ_PASS_RATIO = 2 / 3;

// Non-module pages (not tracked in progress). Value = breadcrumb HTML.
const PAGES = {
  home: `<strong>🏠 Home</strong>`,
  playground: `Playground &rsaquo; <strong>🎮 Solver Playground</strong>`,
  'sim-lab': `Playground &rsaquo; <strong>🧪 Scenario Lab</strong>`,
  replay: `Playground &rsaquo; <strong>🎬 Solver Replay</strong>`,
  'what-if': `Playground &rsaquo; <strong>🔀 What-If Lab</strong>`,
  'master-map': `Reference &rsaquo; <strong>🗺️ Master Map</strong>`,
  glossary: `Reference &rsaquo; <strong>📖 Glossary</strong>`,
  'config-reference': `Reference &rsaquo; <strong>⚙️ Config Reference</strong>`,
  cheatsheet: `Reference &rsaquo; <strong>📋 Cheat Sheet</strong>`,
  'mock-interview': `Practice &rsaquo; <strong>🎤 Mock Interview</strong>`,
  decisions: `Practice &rsaquo; <strong>🧭 Decision Drills</strong>`,
  'rca-clinic': `Practice &rsaquo; <strong>🚑 RCA Clinic</strong>`,
  'explain-plan': `Practice &rsaquo; <strong>🔎 Explain This Plan</strong>`,
  interview: `Practice &rsaquo; <strong>🎯 Interview Q&amp;A</strong>`,
  dashboard: `Review &rsaquo; <strong>📊 Dashboard</strong>`,
  review: `Review &rsaquo; <strong>🔁 Review Center</strong>`,
  study: `Review &rsaquo; <strong>📚 Study Hub</strong>`,
  // Demand Planning side (all routes prefixed dp-).
  'dp-home': `Demand Planning &rsaquo; <strong>📈 Home</strong>`,
};
const DP_SECTION = id => ['Playground','Reference','Practice','Review'].find((s, i) =>
  [['dp-forecast-lab','dp-replay','dp-ml-lab','dp-bridge'],['dp-master-map','dp-glossary','dp-cheatsheet'],
   ['dp-mock-interview','dp-explain-forecast','dp-interview'],['dp-dashboard','dp-review']][i].includes(id));
DP_PAGES.forEach(p => { PAGES[p.id] = `Demand Planning &rsaquo; ${DP_SECTION(p.id)} &rsaquo; <strong>${p.icon} ${p.label}</strong>`; });

// ── State ──────────────────────────────────────────────────────────────────
const done = new Set(JSON.parse(localStorage.getItem('o9scs-done') || '[]'));
let currentId = null;
let cleanupFn = null;

// ── Module loaders ─────────────────────────────────────────────────────────
// Only built screens have a loader; everything else in MODULES/PAGES renders
// the "Coming Soon" placeholder (the curriculum is visible, nothing is broken).
const LOADERS = {
  home: () => import('./modules/home.js'),
  glossary: () => import('./modules/glossary.js'),
  'why-planning': () => import('./modules/why-planning.js'),
  'planning-language': () => import('./modules/planning-language.js'),
  'sc-basics': () => import('./modules/sc-basics.js'),
  'what-is-solver': () => import('./modules/what-is-solver.js'),
  'obo-heuristic': () => import('./modules/obo-heuristic.js'),
  'demand-sorting': () => import('./modules/demand-sorting.js'),
  'three-phases': () => import('./modules/three-phases.js'),
  'network-types': () => import('./modules/network-types.js'),
  'nodes-graphs': () => import('./modules/nodes-graphs.js'),
  'planning-horizon': () => import('./modules/planning-horizon.js'),
  'inventory': () => import('./modules/inventory.js'),
  'demand-inputs': () => import('./modules/demand-inputs.js'),
  'activity-params': () => import('./modules/activity-params.js'),
  'capacity': () => import('./modules/capacity.js'),
  'safety-stock': () => import('./modules/safety-stock.js'),
  'wip': () => import('./modules/wip.js'),
  'lot-sizing': () => import('./modules/lot-sizing.js'),
  'objective-rank-list': () => import('./modules/objective-rank-list.js'),
  'sourcing-logic': () => import('./modules/sourcing-logic.js'),
  'pegging': () => import('./modules/pegging.js'),
  'excess-cleanup': () => import('./modules/excess-cleanup.js'),
  'solver-outputs': () => import('./modules/solver-outputs.js'),
  'rca': () => import('./modules/rca.js'),
  'debug': () => import('./modules/debug.js'),
  'invocation': () => import('./modules/invocation.js'),
  'lot-based': () => import('./modules/lot-based.js'),
  'supply-code': () => import('./modules/supply-code.js'),
  'shelf-life': () => import('./modules/shelf-life.js'),
  'class-based-planning': () => import('./modules/class-based-planning.js'),
  'no-carry': () => import('./modules/no-carry.js'),
  'yield-time-varying': () => import('./modules/yield-time-varying.js'),
  'co-products': () => import('./modules/co-products.js'),
  'multi-step-routing': () => import('./modules/multi-step-routing.js'),
  'special-models': () => import('./modules/special-models.js'),
  'optimization': () => import('./modules/optimization.js'),
  'performance': () => import('./modules/performance.js'),
  'config-ui': () => import('./modules/config-ui.js'),
  'deployment': () => import('./modules/deployment.js'),
  'playground': () => import('./modules/playground.js'),
  'sim-lab': () => import('./modules/sim-lab.js'),
  'replay': () => import('./modules/replay.js'),
  'what-if': () => import('./modules/what-if.js'),
  'master-map': () => import('./modules/master-map.js'),
  'cheatsheet': () => import('./modules/cheatsheet.js'),
  'interview': () => import('./modules/interview.js'),
  'mock-interview': () => import('./modules/mock-interview.js'),
  'decisions': () => import('./modules/decisions.js'),
  'rca-clinic': () => import('./modules/rca-clinic.js'),
  'explain-plan': () => import('./modules/explain-plan.js'),
  'dashboard': () => import('./modules/dashboard.js'),
  'review': () => import('./modules/review.js'),
  'study': () => import('./modules/study.js'),
  'dp-home': () => import('./modules/dp/home.js'),
};
// Demand Planning modules and pages without their own screen yet render as an
// outline (what it will teach, planned canvas, sources) for structure review.
const DP_PLANNED = () => import('./modules/dp/planned.js');
const dpLoader = id => () => import(`./modules/dp/${id.slice(3)}.js`);
// Quiz and self-explain lookups across both sides (the banks are kept apart).
const QUIZ_ALL = { ...QUIZ_BANK, ...DP_QUIZ_BANK };
const SELF_ALL = { ...SELF_EXPLAIN, ...DP_SELF_EXPLAIN };

function comingSoon(mod, id) {
  const canvas = document.getElementById('module-canvas');
  canvas.innerHTML = `
    <div class="coming-soon">
      <div class="coming-soon-icon">🚧</div>
      <h3>Coming Soon</h3>
      <p>${mod ? mod.desc : 'This screen is on the build roadmap. The platform shell, navigation, progress and design system are live.'}</p>
      <p style="margin-top:14px"><a class="nav-item" style="display:inline-flex" href="#home">← Back to Home</a></p>
    </div>`;
}

// ── Navigate ───────────────────────────────────────────────────────────────
async function navigate(id) {
  let mod = ALL_MODULES.find(m => m.id === id);
  if (!mod && !PAGES[id]) { id = 'home'; }

  if (currentId === id) return;
  if (cleanupFn) { cleanupFn(); cleanupFn = null; }

  currentId = id;
  applyDomain(domainOf(id));
  renderNav(id, done);

  const breadcrumb = document.getElementById('breadcrumb');
  if (breadcrumb) {
    breadcrumb.innerHTML = PAGES[id] || (mod ? `${domainOf(id) === 'dp' ? 'Demand Planning &rsaquo; ' : ''}${mod.group} &rsaquo; <strong>${mod.label}</strong>` : '');
  }

  const canvas = document.getElementById('module-canvas');
  canvas.scrollTop = 0;

  const dpBuilt = DP_BUILT.has(id);
  const dpItem = domainOf(id) === 'dp' && !LOADERS[id] && !dpBuilt ? (mod || DP_PAGES.find(p => p.id === id)) : null;
  const loader = LOADERS[id] || (dpBuilt ? dpLoader(id) : null) || (dpItem ? DP_PLANNED : null);
  if (!loader) { comingSoon(mod, id); return; }

  canvas.innerHTML = '<div class="coming-soon"><div class="coming-soon-icon">⏳</div><h3>Loading…</h3></div>';
  try {
    const m = await loader();
    canvas.innerHTML = '';
    cleanupFn = (dpItem ? m.mount(canvas, dpItem) : m.mount(canvas)) || null;
    initTabs(canvas);
    if (mod) {
      // Only module pages have an Interview Q&A tab (as in the Kafka tool). Pages
      // such as the Interview Q&A hub run their own accordion, so they must not
      // get this one too — two handlers open a row and instantly close it.
      initIQ(canvas);
      try { initIQEdits(canvas, id); } catch (e) { console.error('IQ edits', e); }
      enhanceModule(id);
      canvas.querySelectorAll('canvas:not([aria-label])').forEach(c => {
        c.setAttribute('role', 'img');
        c.setAttribute('aria-label', `${mod.label} — interactive visualization. The explanation and tables on this page describe it in text.`);
      });
      try { record('visited', id, { label: mod.label }); } catch (e) {}
    }
  } catch (e) {
    console.error('Module load error', e);
    comingSoon(mod, id);
  }
}

// Inject the difficulty level badge + prerequisite line into the module hero.
function renderLadder(id) {
  const canvas = document.getElementById('module-canvas');
  const hero = canvas.querySelector('.module-hero');
  const mod = ALL_MODULES.find(m => m.id === id);
  if (!hero || !mod || !mod.level) return;
  if (hero.querySelector('.module-ladder')) return;
  const lv = mod.level;
  const el = document.createElement('div');
  el.className = 'module-ladder';
  el.innerHTML = `<span class="level-badge level-${lv.toLowerCase()}">${lv}</span>` +
    (mod.prereq ? `<span class="prereq">Builds on: <strong>${mod.prereq}</strong></span>` : '');
  hero.appendChild(el);
}

// Inject the self-explain + quiz sections (if banks exist) and the Prev/Next pager.
function enhanceModule(id) {
  const canvas = document.getElementById('module-canvas');
  const page = canvas.querySelector('.module-page');
  renderLadder(id);
  if (page && SELF_ALL[id]) {
    const holder = document.createElement('div');
    holder.innerHTML = createSelfExplain(id, SELF_ALL[id]);
    if (holder.firstElementChild) { page.appendChild(holder.firstElementChild); initSelfExplain(page); }
  }
  if (page && QUIZ_ALL[id]) {
    const holder = document.createElement('div');
    holder.innerHTML = createQuiz(id, QUIZ_ALL[id]);
    if (holder.firstElementChild) { page.appendChild(holder.firstElementChild); initQuiz(page); }
    // Test out: learners who already know a topic can go straight to its quiz.
    const hero = page.querySelector('.module-hero');
    if (hero && !done.has(id)) {
      const bar = document.createElement('div');
      bar.className = 'testout-bar';
      bar.style.cssText = 'display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin:10px 0 0;padding:8px 12px;border:1px dashed var(--border);border-radius:10px;font-size:13px;color:var(--text2)';
      bar.innerHTML = `<span>Already know this topic?</span><button class="ctrl-btn" type="button">⏭ Test out — take the ${QUIZ_ALL[id].length}-question quiz</button><span style="color:var(--text3)">Passing marks the module mastered.</span>`;
      bar.querySelector('button').addEventListener('click', () => page.querySelector('.quiz-section')?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
      hero.appendChild(bar);
    }
  }
  // "See it in the engine": a compact replay of a real solve, loaded lazily so
  // the engine is only fetched on pages that use it.
  if (page && LIVE_RUNS[id]) {
    import('./components/live-run.js').then(({ mountLiveRun }) => {
      if (currentId !== id || !page.isConnected) return;
      const stop = mountLiveRun(page, LIVE_RUNS[id]);
      const prev = cleanupFn;
      cleanupFn = () => { if (prev) prev(); stop(); };
    }).catch(() => {});
  }
  renderPager(id);
}

function markDone(id) {
  const isNew = !done.has(id);
  done.add(id);
  localStorage.setItem('o9scs-done', JSON.stringify([...done]));
  updateProgress(done);
  renderNav(currentId, done);
  if (isNew) {
    const mod = ALL_MODULES.find(m => m.id === id);
    if (mod) toast(`Module mastered — ${mod.label}`, { icon: '✅' });
    const list = modulesFor(domainOf(id));
    const real = [...done].filter(x => list.some(m => m.id === x)).length;
    if (real === list.length) toast(`All ${list.length} modules mastered!`, { icon: '🏆', duration: 4200 });
  }
}

// Honest progress: a module is "complete" when its quiz is passed. The quiz
// component dispatches 'o9scs:quiz-graded' with { id, score, total, best }.
window.addEventListener('o9scs:quiz-graded', e => {
  const { id, score, total, best } = e.detail || {};
  if (!id || !total) return;
  const bestScore = Number.isFinite(best) ? best : score;
  const passed = bestScore / total >= QUIZ_PASS_RATIO;
  try { record('quiz', id, { score, total, best: bestScore, passed }); } catch (err) {}
  if (passed && ALL_MODULES.some(m => m.id === id)) markDone(id);
});

// ── Router ─────────────────────────────────────────────────────────────────
function getHash() {
  const h = location.hash.slice(1).split('?')[0];
  if (PAGES[h]) return h;
  return ALL_MODULES.find(m => m.id === h) ? h : 'home';
}

// ── Supply | Demand switch ───────────────────────────────────────────────────
// Each side remembers the last page you had open on it.
const LAST_KEY = d => `o9-last-${d}`;
const BRAND = {
  scs: { icon: '🧭', title: 'o9 SCS Mastery', sub: 'Supply Chain Solver' },
  dp:  { icon: '📈', title: 'o9 DP Mastery',  sub: 'Demand Planning' },
};
function applyDomain(domain) {
  document.body.dataset.domain = domain;
  const b = BRAND[domain];
  const q = sel => document.querySelector(sel);
  if (q('.brand-icon')) q('.brand-icon').textContent = b.icon;
  if (q('.brand-title')) q('.brand-title').textContent = b.title;
  if (q('.brand-sub')) q('.brand-sub').textContent = b.sub;
  document.querySelectorAll('.domain-switch [data-domain]').forEach(btn => {
    const on = btn.dataset.domain === domain;
    btn.classList.toggle('active', on);
    btn.setAttribute('aria-pressed', String(on));
  });
  if (currentId) { try { localStorage.setItem(LAST_KEY(domain), currentId); } catch (e) {} }
  updateProgress(done, domain);
}
document.querySelectorAll('.domain-switch [data-domain]').forEach(btn => {
  btn.addEventListener('click', () => {
    const target = btn.dataset.domain;
    if (target === domainOf(currentId)) return;
    let dest = DOMAIN_HOME[target];
    try {
      const last = localStorage.getItem(LAST_KEY(target));
      if (last && domainOf(last) === target && (PAGES[last] || ALL_MODULES.some(m => m.id === last))) dest = last;
    } catch (e) {}
    location.hash = dest;
  });
});

window.addEventListener('hashchange', () => navigate(getHash()));

const brandEl = document.querySelector('.brand');
const goHome = () => { location.hash = DOMAIN_HOME[domainOf(currentId)]; };
brandEl?.addEventListener('click', goHome);
brandEl?.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); goHome(); } });

document.getElementById('nav-list').addEventListener('click', e => {
  const item = e.target.closest('.nav-item[data-id]');
  if (item) { e.preventDefault(); location.hash = item.dataset.id; }
});

// ── Sidebar toggle ─────────────────────────────────────────────────────────
document.getElementById('sidebar-toggle').addEventListener('click', () => {
  document.getElementById('sidebar').classList.toggle('collapsed');
});

// ── Theme toggle ───────────────────────────────────────────────────────────
const themeToggle = document.getElementById('theme-toggle');
const root = document.documentElement;
const savedTheme = localStorage.getItem('o9scs-theme') || 'dark';
root.setAttribute('data-theme', savedTheme);
themeToggle.addEventListener('click', () => {
  const next = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
  root.setAttribute('data-theme', next);
  localStorage.setItem('o9scs-theme', next);
});

// ── Cloud sync (optional; inert until configured) ────────────────────────────
initCloudSyncUI();
initCloudSync();

// ── Tooltip ────────────────────────────────────────────────────────────────
export const tooltip = {
  el: document.getElementById('tooltip'),
  show(text, x, y) {
    this.el.textContent = text;
    this.el.classList.remove('hidden');
    const tw = this.el.offsetWidth, th = this.el.offsetHeight;
    this.el.style.left = Math.min(x + 12, window.innerWidth - tw - 8) + 'px';
    this.el.style.top  = Math.min(y + 12, window.innerHeight - th - 8) + 'px';
  },
  hide() { this.el.classList.add('hidden'); }
};

// ── Mobile navigation drawer ───────────────────────────────────────────────
(() => {
  const mq = window.matchMedia('(max-width: 1024px)');
  const closeNav = () => document.body.classList.remove('nav-open');
  document.getElementById('nav-open')?.addEventListener('click', () => document.body.classList.add('nav-open'));
  document.getElementById('nav-backdrop')?.addEventListener('click', closeNav);
  document.getElementById('sidebar-toggle')?.addEventListener('click', () => { if (mq.matches) closeNav(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeNav(); });
  document.getElementById('nav-list')?.addEventListener('click', e => { if (mq.matches && e.target.closest('.nav-item')) closeNav(); });
  mq.addEventListener('change', ev => { if (!ev.matches) closeNav(); });
})();

// ── Swipe between modules (touch) ───────────────────────────────────────────
(() => {
  const canvas = document.getElementById('module-canvas');
  if (!canvas) return;
  let x0 = null, y0 = null;
  canvas.addEventListener('touchstart', e => {
    if (e.touches.length !== 1) { x0 = null; return; }
    x0 = e.touches[0].clientX; y0 = e.touches[0].clientY;
  }, { passive: true });
  canvas.addEventListener('touchend', e => {
    if (x0 === null) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - x0, dy = t.clientY - y0;
    x0 = null;
    if (Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    const el = document.elementFromPoint(t.clientX, t.clientY);
    if (el && el.closest('table, .compare-table, pre, .code-block, .quiz-opts, .canvas-wrap, [data-no-swipe]')) return;
    const list = modulesFor(domainOf(currentId));
    const idx = list.findIndex(m => m.id === currentId);
    if (idx === -1) return;
    if (dx < 0 && idx < list.length - 1) window.location.hash = list[idx + 1].id;
    else if (dx > 0 && idx > 0) window.location.hash = list[idx - 1].id;
  }, { passive: true });
})();

// ── Boot ───────────────────────────────────────────────────────────────────
renderNav(null, done);
updateProgress(done);
navigate(getHash());
initCommandPalette();
initKeyboard();
setTimeout(() => maybeRunTour(), 1000);
