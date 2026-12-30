// dp/master-map.js — the whole Demand Planning curriculum on one page.
// Reads DP_MODULES / DP_GROUP_ORDER / DP_PAGES live (single source of truth):
// 8 groups of module cards in learning order, each coloured by YOUR progress
// (mastered = quiz passed, 'o9scs-done'; attempted = quiz taken but not passed;
// ready = every prerequisite mastered; not yet = a prerequisite is still open).
// Prerequisites come from each module's `prereq` text, resolved to module ids
// (or to a whole group, when the curriculum names a group). Hovering a card
// highlights what it builds on and what it unlocks.
import { DP_MODULES, DP_GROUP_ORDER, DP_PAGES, DP_PLAYGROUND, DP_REFERENCE, DP_PRACTICE, DP_REVIEW } from '../../components/dp-curriculum.js';
import { all } from '../../data/progress-store.js';

export const GROUP_BLURB = {
  'DP Foundations': 'What demand planning is, the process, and the vocabulary.',
  'Framing the Forecast': 'Horizon, grain, drivers, data exploration and cleansing — before any model.',
  'Statistical Models': 'From naïve baselines through exponential smoothing to ARIMA and causal models.',
  'Accuracy & Best Fit': 'Measuring error, backtesting, choosing a model, lag accuracy and FVA.',
  'Hierarchy & Consensus': 'Forecasting across levels, splitting by mix, and agreeing one number.',
  'ML Forecasting': 'ML basics, then the o9 ML engine in depth: drivers, strategies, slicing, SHAP.',
  'o9 DP Platform': 'The o9 DP capability map — named in the Product Guide, taught at map level.',
  'Demand–Supply Integration': 'DSI, market intelligence, rolling forecasts, time fences and the bridge to Supply.',
};

export const PAGE_SECTIONS = [
  { name: 'Playground', items: DP_PLAYGROUND },
  { name: 'Reference', items: DP_REFERENCE },
  { name: 'Practice', items: DP_PRACTICE },
  { name: 'Review', items: DP_REVIEW },
];

const BY_LABEL = new Map(DP_MODULES.map(m => [m.label.toLowerCase(), m.id]));
const BY_ID = new Map(DP_MODULES.map(m => [m.id, m]));

// Resolve a module's free-text prereq into references:
//   { type:'module', id } · { type:'group', group } · { type:'start' } · { type:'text', text }
// Several prerequisites are separated by ';'.
export function resolvePrereq(m) {
  const raw = String(m?.prereq || '').trim();
  if (!raw || /^nothing/i.test(raw)) return [{ type: 'start' }];
  return raw.split(';').map(s => s.trim()).filter(Boolean).map(part => {
    const id = BY_LABEL.get(part.toLowerCase());
    if (id) return { type: 'module', id };
    if (DP_GROUP_ORDER.includes(part)) return { type: 'group', group: part };
    return { type: 'text', text: part };
  });
}

// Every prerequisite edge expanded to module ids: a group prereq means every
// module of that group. Returns { from (prereq id), to (module id), via }.
export function prereqEdges(mods = DP_MODULES) {
  const edges = [];
  for (const m of mods) {
    for (const r of resolvePrereq(m)) {
      if (r.type === 'module') edges.push({ from: r.id, to: m.id, via: 'module' });
      if (r.type === 'group') mods.filter(x => x.group === r.group).forEach(x => edges.push({ from: x.id, to: m.id, via: r.group }));
    }
  }
  return edges;
}

// Direct (module-level) prerequisite ids and the modules each one unlocks.
export function prereqIds(id) { return prereqEdges().filter(e => e.to === id).map(e => e.from); }
export function unlocks(id) { return [...new Set(prereqEdges().filter(e => e.from === id).map(e => e.to))]; }

// Progress status of one module, given the set of mastered ids and quiz records.
export function moduleStatus(id, done, quiz = {}) {
  if (done.has(id)) return 'mastered';
  if (quiz[id]) return 'attempted';
  return prereqIds(id).every(p => done.has(p)) ? 'ready' : 'locked';
}

// The page model: groups in curriculum order, each module with its status.
export function mapModel(done = new Set(), quiz = {}) {
  const groups = DP_GROUP_ORDER.map((g, i) => {
    const mods = DP_MODULES.filter(m => m.group === g).map(m => ({
      ...m, status: moduleStatus(m.id, done, quiz), refs: resolvePrereq(m), unlocks: unlocks(m.id),
    }));
    return { g, n: i + 1, mods, got: mods.filter(m => m.status === 'mastered').length };
  });
  const count = s => groups.reduce((a, g) => a + g.mods.filter(m => m.status === s).length, 0);
  return { groups, total: DP_MODULES.length, mastered: count('mastered'), attempted: count('attempted'), ready: count('ready'), locked: count('locked') };
}

export const STATUS = {
  mastered:  { label: 'Mastered',     color: '#10B981', hint: 'quiz passed' },
  attempted: { label: 'Attempted',    color: '#F59E0B', hint: 'quiz taken, not passed yet' },
  ready:     { label: 'Ready',        color: 'var(--accent-text)', hint: 'every prerequisite mastered' },
  locked:    { label: 'Not yet',      color: 'var(--text2)', hint: 'a prerequisite is still open' },
};

function readDone() {
  try { const raw = JSON.parse(localStorage.getItem('o9scs-done') || '[]'); return new Set(Array.isArray(raw) ? raw.filter(x => BY_ID.has(x)) : []); }
  catch (e) { return new Set(); }
}
function readQuiz() {
  try { return Object.fromEntries(Object.entries(all('quiz')).filter(([k]) => BY_ID.has(k))); } catch (e) { return {}; }
}

const depthChip = d => d === 'deep' ? 'o9 deep' : d === 'map' ? 'map level' : 'theory';

function refHtml(r) {
  if (r.type === 'start') return 'Nothing — start here';
  if (r.type === 'module') return `<a href="#${r.id}" class="dpmm-ref" data-ref="${r.id}">${BY_ID.get(r.id).label}</a>`;
  if (r.type === 'group') return `the <strong>${r.group}</strong> group`;
  return r.text;
}

function card(m) {
  const s = STATUS[m.status];
  return `
    <div class="dpmm-card" data-id="${m.id}" data-status="${m.status}" style="--sc:${s.color}" data-search="${(m.label + ' ' + m.desc + ' ' + m.topics.join(' ')).toLowerCase().replace(/"/g, '')}">
      <a class="dpmm-main" href="#${m.id}">
        <div class="dpmm-head"><span class="dpmm-icon">${m.icon}</span><span class="dpmm-label">${m.label}</span><span class="dpmm-st" title="${s.hint}">${s.label}</span></div>
        <div class="dpmm-desc">${m.desc}</div>
      </a>
      <div class="dpmm-meta"><span class="dp-chip">${m.level}</span><span class="dp-chip dp-depth-${m.depth}">${depthChip(m.depth)}</span><span class="dp-chip">${m.src.join(' · ')}</span></div>
      <div class="dpmm-prereq">Builds on: ${m.refs.map(refHtml).join(' + ')}${m.unlocks.length ? ` <span class="dpmm-unl">· unlocks ${m.unlocks.length}</span>` : ''}</div>
    </div>`;
}

export function mount(container) {
  container.innerHTML = `
    <div class="module-page dpmm">
      <div class="module-hero">
        <div class="module-tag">REFERENCE · DEMAND PLANNING</div>
        <h1 class="module-title">Master Map</h1>
        <p class="module-subtitle">The whole Demand Planning curriculum at a glance — all ${DP_MODULES.length} modules across ${DP_GROUP_ORDER.length} groups in learning order, plus the ${DP_PAGES.length} pages around them. Colour shows your progress; hover a card to light up what it builds on and what it unlocks.</p>
      </div>
      <div class="scroll-content" id="dpmm-body"></div>
    </div>
    <style>
      .dpmm .dpmm-sum { display:grid; grid-template-columns:repeat(4,1fr); gap:10px; margin-bottom:14px; }
      .dpmm .dpmm-sb { background:var(--bg2); border:1px solid var(--border); border-left:3px solid var(--sc); border-radius:10px; padding:10px 12px; cursor:pointer; text-align:left; color:var(--text); font:inherit; }
      .dpmm .dpmm-sb.on { background:color-mix(in srgb,var(--sc) 12%,var(--bg2)); border-color:var(--sc); }
      .dpmm .dpmm-sb b { font-size:22px; display:block; }
      .dpmm .dpmm-sb span { font-size:11px; color:var(--text3); }
      .dpmm .dpmm-strip { display:flex; height:12px; border-radius:6px; overflow:hidden; background:var(--bg3); margin:2px 0 16px; }
      .dpmm .dpmm-strip a { display:block; height:100%; border-right:1px solid var(--bg); }
      .dpmm .dpmm-tools { display:flex; gap:10px; flex-wrap:wrap; align-items:center; margin-bottom:16px; }
      .dpmm .dpmm-tools input { max-width:360px; flex:1; min-width:180px; margin:0; }
      .dpmm .dpmm-group { margin-bottom:24px; }
      .dpmm .dpmm-num { display:inline-flex; align-items:center; justify-content:center; width:22px; height:22px; border-radius:50%; background:var(--accent); color:#fff; font-size:12px; font-weight:700; margin-right:4px; vertical-align:middle; }
      .dpmm .dpmm-gc { font-size:12px; color:var(--text2); font-weight:600; background:rgba(127,127,127,.12); border-radius:10px; padding:1px 9px; margin-left:6px; vertical-align:middle; }
      .dpmm .dpmm-gbar { height:5px; border-radius:3px; background:var(--bg3); overflow:hidden; max-width:320px; margin-top:6px; }
      .dpmm .dpmm-gbar span { display:block; height:100%; background:#10B981; }
      .dpmm .dpmm-grid { display:grid; grid-template-columns:repeat(auto-fill,minmax(250px,1fr)); gap:12px; margin-top:12px; }
      .dpmm .dpmm-card { background:var(--bg2); border:1px solid var(--border); border-left:4px solid var(--sc); border-radius:12px; padding:12px 14px; transition:transform .12s, box-shadow .12s, opacity .12s, border-color .12s; }
      .dpmm .dpmm-card:hover { transform:translateY(-2px); box-shadow:0 6px 20px rgba(0,0,0,.18); }
      .dpmm .dpmm-card.dim { opacity:.35; }
      .dpmm .dpmm-card.is-pre { box-shadow:0 0 0 2px #F59E0B; }
      .dpmm .dpmm-card.is-unl { box-shadow:0 0 0 2px #38BDF8; }
      .dpmm .dpmm-card.is-me { box-shadow:0 0 0 2px var(--accent); }
      .dpmm .dpmm-main { text-decoration:none; display:block; }
      .dpmm .dpmm-head { display:flex; align-items:center; gap:8px; }
      .dpmm .dpmm-icon { font-size:17px; }
      .dpmm .dpmm-label { font-weight:650; color:var(--text); font-size:14px; flex:1; }
      .dpmm .dpmm-st { font-size:9.5px; font-weight:700; text-transform:uppercase; letter-spacing:.03em; color:var(--sc); background:color-mix(in srgb,var(--sc) 14%,transparent); padding:2px 7px; border-radius:20px; white-space:nowrap; }
      .dpmm .dpmm-desc { font-size:12.5px; color:var(--text2); line-height:1.45; margin-top:7px; }
      .dpmm .dpmm-meta { display:flex; flex-wrap:wrap; gap:4px; margin-top:8px; }
      .dpmm .dpmm-prereq { font-size:11.5px; color:var(--text3); margin-top:8px; padding-top:7px; border-top:1px dashed var(--border); line-height:1.5; }
      .dpmm .dpmm-ref { color:var(--accent-text); text-decoration:none; }
      .dpmm .dpmm-unl { color:#38BDF8; }
      .dpmm .dpmm-hl { font-size:12px; color:var(--text3); margin:-6px 0 14px; display:flex; gap:14px; flex-wrap:wrap; }
      .dpmm .dpmm-hl i { display:inline-block; width:10px; height:10px; border-radius:3px; margin-right:5px; vertical-align:-1px; }
      .dpmm .dpmm-aux { font-size:13px; font-weight:700; letter-spacing:.02em; text-transform:uppercase; color:var(--text2); margin:14px 0 2px; }
      .dpmm .dpmm-page { --sc:#64748B; text-decoration:none; display:block; }
      .dpmm .dpmm-empty { color:var(--text2); font-size:13px; padding:10px 2px; }
      @media (max-width:760px) { .dpmm .dpmm-sum { grid-template-columns:repeat(2,1fr); } }
    </style>`;

  const body = container.querySelector('#dpmm-body');
  let statusFilter = 'all', q = '';

  function render() {
    const M = mapModel(readDone(), readQuiz());
    body.innerHTML = `
      <div class="dpmm-sum">
        ${Object.entries(STATUS).map(([k, s]) => `<button class="dpmm-sb ${statusFilter === k ? 'on' : ''}" data-st="${k}" style="--sc:${s.color}" aria-pressed="${statusFilter === k}"><b>${M[k]}</b><span>${s.label} — ${s.hint}</span></button>`).join('')}
      </div>
      <div class="dpmm-strip" title="Every module in learning order, coloured by status">
        ${M.groups.flatMap(g => g.mods).map(m => `<a href="#${m.id}" style="flex:1;background:${STATUS[m.status].color}" title="${m.label} — ${STATUS[m.status].label}" aria-label="${m.label}: ${STATUS[m.status].label}"></a>`).join('')}
      </div>
      <div class="dpmm-tools">
        <input class="nav-filter" id="dpmm-filter" type="text" placeholder="Filter modules or topics…" aria-label="Filter modules" value="${q.replace(/"/g, '&quot;')}" />
        ${statusFilter !== 'all' ? `<button class="ctrl-btn" id="dpmm-clear">Show all statuses</button>` : ''}
        <a class="ctrl-btn" href="#dp-dashboard">📊 DP Dashboard</a>
      </div>
      <div class="dpmm-hl"><span><i style="background:#F59E0B"></i>builds on (prerequisite)</span><span><i style="background:#38BDF8"></i>unlocks</span><span>${M.mastered} of ${M.total} mastered · a module counts when its quiz is passed</span></div>
      <div id="dpmm-list">
        ${M.groups.map(g => `
          <div class="dpmm-group" data-group="${g.g}">
            <div class="section-header">
              <div class="section-title"><span class="dpmm-num">${g.n}</span> ${g.g} <span class="dpmm-gc">${g.got}/${g.mods.length}</span></div>
              <div class="section-desc">${GROUP_BLURB[g.g] || ''}</div>
              <div class="dpmm-gbar"><span style="width:${(g.got / g.mods.length) * 100}%"></span></div>
            </div>
            <div class="dpmm-grid">${g.mods.map(card).join('')}</div>
          </div>`).join('')}
        <div class="dpmm-empty" id="dpmm-none" hidden>No module matches this filter.</div>
      </div>

      <div class="section-header" style="margin-top:26px">
        <div class="section-title">Beyond the curriculum · ${DP_PAGES.length} pages</div>
        <div class="section-desc">Labs, reference, practice and review surfaces that sit alongside the ${M.total} modules.</div>
      </div>
      ${PAGE_SECTIONS.map(sec => `
        <div class="dpmm-aux">${sec.name}</div>
        <div class="dpmm-grid">
          ${sec.items.map(p => `<a class="dpmm-card dpmm-page" href="#${p.id}"><div class="dpmm-head"><span class="dpmm-icon">${p.icon}</span><span class="dpmm-label">${p.label}</span></div><div class="dpmm-desc">${p.desc}</div></a>`).join('')}
        </div>`).join('')}`;

    applyFilter();
    body.querySelectorAll('[data-st]').forEach(b => b.addEventListener('click', () => { statusFilter = statusFilter === b.dataset.st ? 'all' : b.dataset.st; render(); }));
    body.querySelector('#dpmm-clear')?.addEventListener('click', () => { statusFilter = 'all'; render(); });
    const inp = body.querySelector('#dpmm-filter');
    inp.addEventListener('input', () => { q = inp.value.trim().toLowerCase(); applyFilter(); });
    body.querySelectorAll('#dpmm-list .dpmm-card').forEach(c => {
      c.addEventListener('mouseenter', () => highlight(c.dataset.id));
      c.addEventListener('mouseleave', () => highlight(null));
      c.addEventListener('focusin', () => highlight(c.dataset.id));
      c.addEventListener('focusout', () => highlight(null));
    });
  }

  function applyFilter() {
    let anyAll = false;
    body.querySelectorAll('#dpmm-list .dpmm-group').forEach(g => {
      let any = false;
      g.querySelectorAll('.dpmm-card').forEach(c => {
        const ok = (!q || c.dataset.search.includes(q)) && (statusFilter === 'all' || c.dataset.status === statusFilter);
        c.hidden = !ok; if (ok) any = true;
      });
      g.hidden = !any; if (any) anyAll = true;
    });
    const none = body.querySelector('#dpmm-none'); if (none) none.hidden = anyAll;
  }

  function highlight(id) {
    const pre = id ? new Set(prereqIds(id)) : null, unl = id ? new Set(unlocks(id)) : null;
    body.querySelectorAll('#dpmm-list .dpmm-card').forEach(c => {
      const k = c.dataset.id;
      c.classList.toggle('is-me', k === id);
      c.classList.toggle('is-pre', !!pre && pre.has(k));
      c.classList.toggle('is-unl', !!unl && unl.has(k));
      c.classList.toggle('dim', !!id && k !== id && !pre.has(k) && !unl.has(k));
    });
  }

  render();
  const onChange = () => render();
  window.addEventListener('o9scs:progress', onChange);
  return () => window.removeEventListener('o9scs:progress', onChange);
}
