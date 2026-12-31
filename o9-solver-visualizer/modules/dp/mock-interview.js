// mock-interview.js — DP "Mock Interview": timed rounds drawn from the Demand
// Planning interview bank (data/dp-interview-bank.js). Choose the round length,
// a group and a source (all / unseen / weak spots), answer out loud against a
// per-question clock, reveal the model answer, rate yourself. Ratings persist to
// the progress store under category 'dp-mock' (shared with the DP dashboard);
// a short round history is kept in its own localStorage key.
import { DP_ALL_QUESTIONS, DP_GROUPS } from '../../data/dp-interview-bank.js';
import { DP_MODULES } from '../../components/dp-curriculum.js';
import { record, all } from '../../data/progress-store.js';

export const LENGTHS = [5, 8, 12, 20];
export const PACES = [{ s: 90, label: '90 s' }, { s: 120, label: '2 min' }, { s: 180, label: '3 min' }, { s: 0, label: 'No limit' }];
export const MODES = [
  { key: 'all', label: 'Whole bank' },
  { key: 'unseen', label: 'Not yet rated' },
  { key: 'weak', label: 'Weak spots (shaky / missed)' },
];
export const RATINGS = [
  { key: 'got', label: '✅ Got it', color: '#10B981' },
  { key: 'shaky', label: '🤔 Shaky', color: '#F59E0B' },
  { key: 'missed', label: '❌ Missed', color: '#EF4444' },
];
const HISTORY_KEY = 'o9scs-dp-mock-rounds-v1';
const HISTORY_MAX = 12;
const LABEL = Object.fromEntries(DP_MODULES.map(m => [m.id, m.label]));

/** Small seeded PRNG (mulberry32) so rounds are reproducible in tests. */
export function rngFrom(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The questions eligible for a round, before shuffling. */
export function roundPool(questions, { group = 'all', mode = 'all', ratings = {} } = {}) {
  return questions.filter(q => {
    if (group !== 'all' && q.group !== group) return false;
    const r = ratings[q.id] && ratings[q.id].rated;
    if (mode === 'unseen') return !r;
    if (mode === 'weak') return r === 'shaky' || r === 'missed';
    return true;
  });
}

/**
 * Build a round: filter by group / mode, shuffle (Fisher–Yates with `rng`), take
 * `length` (capped at what's available). Pure — no DOM, no storage.
 */
export function buildRound(questions, { length = 8, group = 'all', mode = 'all', ratings = {}, rng = Math.random } = {}) {
  const a = roundPool(questions, { group, mode, ratings }).slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a.slice(0, Math.max(0, Math.min(length, a.length)));
}

/** Tally a finished round: counts per rating, unrated, score (got = 1, shaky = ½). */
export function summarizeRound(set, ratings, times = {}, pace = 0) {
  const tally = Object.fromEntries(RATINGS.map(r => [r.key, 0]));
  let unrated = 0, over = 0;
  for (const q of set) {
    const r = ratings[q.id];
    if (r && r in tally) tally[r]++; else unrated++;
    if (pace && (times[q.id] || 0) > pace * 1000) over++;
  }
  const rated = set.length - unrated;
  const score = rated ? (tally.got + 0.5 * tally.shaky) / rated : 0;
  return { n: set.length, rated, unrated, tally, score, over };
}

/** Lifetime stats from the 'dp-mock' records, by group. */
export function lifetimeStats(records, questions) {
  const byId = Object.fromEntries(questions.map(q => [q.id, q]));
  const groups = {};
  let rated = 0, got = 0, shaky = 0, missed = 0;
  for (const [id, v] of Object.entries(records || {})) {
    if (!v || !v.rated || !byId[id]) continue;
    rated++;
    if (v.rated === 'got') got++; else if (v.rated === 'shaky') shaky++; else if (v.rated === 'missed') missed++;
    const g = byId[id].group;
    const s = groups[g] || (groups[g] = { rated: 0, got: 0 });
    s.rated++; if (v.rated === 'got') s.got++;
  }
  return { rated, got, shaky, missed, total: questions.length, groups };
}

function esc(s) {
  return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}
function fmt(ms) {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
function readHistory() {
  try { const h = JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]'); return Array.isArray(h) ? h : []; } catch (e) { return []; }
}
function pushHistory(entry) {
  try { localStorage.setItem(HISTORY_KEY, JSON.stringify([entry, ...readHistory()].slice(0, HISTORY_MAX))); } catch (e) {}
}

export function mount(container) {
  container.innerHTML = `
    <div class="module-page dpmi">
      <style>
        .dpmi-setup{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:12px;margin:14px 0}
        .dpmi-setup label{display:flex;flex-direction:column;gap:5px;font-size:12px;color:var(--text3);font-weight:600}
        .dpmi-setup select{background:var(--bg2);color:var(--text);border:1px solid var(--border);border-radius:8px;padding:8px 10px;font:inherit;font-size:13px;max-width:100%}
        .dpmi-card{background:var(--bg2);border:1px solid var(--border);border-radius:12px;padding:16px 18px;margin-bottom:14px;overflow-wrap:anywhere}
        .dpmi-q{border-left:3px solid var(--accent)}
        .dpmi-ans{border-left:3px solid var(--green)}
        .dpmi-ans ul,.dpmi-ans ol{padding-left:20px;margin:6px 0}
        .dpmi-meta{font-size:12px;color:var(--text3);margin-bottom:6px}
        .dpmi-bar{display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:12px}
        .dpmi-track{height:6px;background:var(--border);border-radius:4px;overflow:hidden;margin-bottom:16px}
        .dpmi-track>div{height:100%;background:var(--accent);transition:width .3s}
        .dpmi-pace{height:4px;background:var(--border);border-radius:3px;overflow:hidden;margin-top:12px}
        .dpmi-pace>div{height:100%;background:var(--green)}
        .dpmi-pace.over>div{background:var(--red)}
        .dpmi-tip{margin-top:12px;padding:9px 12px;background:var(--accent-lo);border-radius:8px;font-size:13px;color:var(--text)}
        .dpmi-links{margin-top:10px;display:flex;flex-wrap:wrap;gap:6px;font-size:12px;color:var(--text3);align-items:center}
        .dpmi-links a{border:1px solid var(--border);border-radius:999px;padding:2px 9px;color:var(--accent-text);text-decoration:none;font-weight:600}
        .dpmi-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(96px,1fr));gap:10px;margin:12px 0}
        .dpmi-kpi{background:var(--bg2);border:1px solid var(--border);border-radius:10px;padding:12px;text-align:center}
        .dpmi-kpi b{display:block;font-size:26px;line-height:1.2}
        .dpmi-kpi span{font-size:12px;color:var(--text3)}
        .dpmi-row{display:grid;grid-template-columns:minmax(0,1fr) 90px 44px;gap:8px;align-items:center;font-size:12px;color:var(--text2);margin:5px 0}
        .dpmi-meter{height:8px;background:var(--border);border-radius:4px;overflow:hidden}
        .dpmi-meter>div{height:100%;background:var(--green)}
        .dpmi-list{list-style:none;padding:0;margin:0}
        .dpmi-list li{display:flex;gap:10px;align-items:flex-start;padding:8px 0;border-bottom:1px solid var(--border);font-size:13px;color:var(--text2)}
        .dpmi-list li:last-child{border-bottom:none}
        .dpmi-dot{flex:0 0 10px;height:10px;border-radius:50%;margin-top:5px}
        .dpmi-two{display:grid;grid-template-columns:1fr 1fr;gap:14px}
        @media (max-width:980px){.dpmi-two{grid-template-columns:1fr}}
        .dpmi h3{margin:0 0 8px;font-size:15px;color:var(--text)}
      </style>
      <div class="module-hero">
        <div class="module-tag">PRACTICE · DEMAND PLANNING</div>
        <h1 class="module-title">Mock Interview</h1>
        <p class="module-subtitle">Timed rounds drawn from the ${DP_ALL_QUESTIONS.length}-question Demand Planning bank. Pick a length, a topic group and a pace; answer out loud before you reveal the model answer, then rate yourself honestly — your ratings feed the DP dashboard and the "weak spots" rounds.</p>
      </div>
      <div class="scroll-content" id="dpmi-root"></div>
    </div>`;

  const root = container.querySelector('#dpmi-root');
  const opts = { length: 8, group: 'all', mode: 'all', pace: 120 };
  let set = [], idx = 0, revealed = false;
  let ratings = {}, times = {};
  let startTs = 0, qStart = 0, timer = null, alive = true;

  const stopTimer = () => { if (timer) { clearInterval(timer); timer = null; } };
  const bank = () => all('dp-mock');

  function bankQTime() { const id = set[idx] && set[idx].id; return id ? (times[id] || 0) + (Date.now() - qStart) : 0; }
  function tick() {
    if (!alive) return;
    const t = root.querySelector('#dpmi-total'); if (t) t.textContent = fmt(Date.now() - startTs);
    const q = root.querySelector('#dpmi-qt'); const el = bankQTime();
    if (q) q.textContent = fmt(el);
    const bar = root.querySelector('.dpmi-pace');
    if (bar && opts.pace) {
      bar.firstElementChild.style.width = `${Math.min(100, (el / (opts.pace * 1000)) * 100)}%`;
      bar.classList.toggle('over', el > opts.pace * 1000);
    }
  }
  function leaveQuestion() { const id = set[idx] && set[idx].id; if (id && qStart) times[id] = (times[id] || 0) + (Date.now() - qStart); qStart = 0; }

  function poolSize() { return buildRound(DP_ALL_QUESTIONS, { ...opts, length: Infinity, ratings: bank() }).length; }

  function renderStart() {
    stopTimer();
    const st = lifetimeStats(bank(), DP_ALL_QUESTIONS);
    const hist = readHistory();
    const weak = Object.entries(bank())
      .filter(([id, v]) => v && (v.rated === 'missed' || v.rated === 'shaky'))
      .map(([id, v]) => ({ q: DP_ALL_QUESTIONS.find(x => x.id === id), v }))
      .filter(x => x.q).sort((a, b) => (a.v.rated === 'missed' ? 0 : 1) - (b.v.rated === 'missed' ? 0 : 1) || b.v.ts - a.v.ts).slice(0, 8);
    root.innerHTML = `
      <div class="dpmi-card">
        <h3>Set up a round</h3>
        <div class="dpmi-setup">
          <label>Length<select id="dpmi-len">${LENGTHS.map(n => `<option value="${n}" ${n === opts.length ? 'selected' : ''}>${n} questions</option>`).join('')}</select></label>
          <label>Group<select id="dpmi-group"><option value="all">All groups</option>${DP_GROUPS.map(g => `<option value="${esc(g)}" ${g === opts.group ? 'selected' : ''}>${esc(g)}</option>`).join('')}</select></label>
          <label>Draw from<select id="dpmi-mode">${MODES.map(m => `<option value="${m.key}" ${m.key === opts.mode ? 'selected' : ''}>${m.label}</option>`).join('')}</select></label>
          <label>Pace per question<select id="dpmi-pace">${PACES.map(p => `<option value="${p.s}" ${p.s === opts.pace ? 'selected' : ''}>${p.label}</option>`).join('')}</select></label>
        </div>
        <div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap">
          <button class="ctrl-btn" id="dpmi-start" style="font-size:15px;padding:10px 22px">▶ Start round</button>
          <span class="ctrl-label" id="dpmi-pool"></span>
        </div>
      </div>
      <div class="dpmi-two">
        <div class="dpmi-card">
          <h3>Your record</h3>
          <div class="dpmi-grid">
            <div class="dpmi-kpi"><b>${st.rated}<small style="font-size:13px;color:var(--text3)">/${st.total}</small></b><span>questions rated</span></div>
            <div class="dpmi-kpi"><b style="color:#10B981">${st.got}</b><span>got it</span></div>
            <div class="dpmi-kpi"><b style="color:#F59E0B">${st.shaky}</b><span>shaky</span></div>
            <div class="dpmi-kpi"><b style="color:#EF4444">${st.missed}</b><span>missed</span></div>
          </div>
          ${DP_GROUPS.map(g => { const s = st.groups[g] || { rated: 0, got: 0 }; const tot = DP_ALL_QUESTIONS.filter(q => q.group === g).length; return `
            <div class="dpmi-row" title="${s.got} got it of ${s.rated} rated · ${tot} in group"><span>${esc(g)}</span><div class="dpmi-meter"><div style="width:${tot ? (s.got / tot) * 100 : 0}%"></div></div><span>${s.got}/${tot}</span></div>`; }).join('')}
          <p style="font-size:12px;color:var(--text3);margin:8px 0 0">Bars: questions rated “got it” out of the group's total. Your latest rating per question counts.</p>
        </div>
        <div class="dpmi-card">
          <h3>Recent rounds</h3>
          ${hist.length ? `<ul class="dpmi-list">${hist.map(h => `
            <li><span class="dpmi-dot" style="background:${h.score >= 0.75 ? '#10B981' : h.score >= 0.5 ? '#F59E0B' : '#EF4444'}"></span>
              <span style="flex:1">${new Date(h.ts).toLocaleDateString()} · ${h.n} questions · ${esc(h.group === 'all' ? 'All groups' : h.group)}<br><span style="color:var(--text3)">✅ ${h.tally.got} · 🤔 ${h.tally.shaky} · ❌ ${h.tally.missed} · ${fmt(h.ms)}</span></span>
              <strong style="color:var(--text)">${Math.round(h.score * 100)}%</strong></li>`).join('')}</ul>`
            : `<p style="color:var(--text3);font-size:13px">No rounds yet. Finish a round to see it here.</p>`}
          ${weak.length ? `<h3 style="margin-top:14px">Weak spots</h3><ul class="dpmi-list">${weak.map(w => `
            <li><span class="dpmi-dot" style="background:${w.v.rated === 'missed' ? '#EF4444' : '#F59E0B'}"></span><span style="flex:1">${esc(w.q.q)}<br><a href="#${esc(w.q.links[0] || 'dp-interview')}" style="font-size:12px;color:var(--accent-text)">${esc(w.q.label)}</a></span></li>`).join('')}</ul>` : ''}
        </div>
      </div>`;
    const sync = () => {
      opts.length = +root.querySelector('#dpmi-len').value;
      opts.group = root.querySelector('#dpmi-group').value;
      opts.mode = root.querySelector('#dpmi-mode').value;
      opts.pace = +root.querySelector('#dpmi-pace').value;
      const n = poolSize();
      root.querySelector('#dpmi-pool').textContent = n
        ? `${Math.min(n, opts.length)} of ${n} eligible question${n === 1 ? '' : 's'} will be drawn`
        : 'No questions match — rate some questions first or widen the filter';
      root.querySelector('#dpmi-start').disabled = n === 0;
    };
    root.querySelectorAll('select').forEach(s => s.addEventListener('change', sync));
    root.querySelector('#dpmi-start').addEventListener('click', begin);
    sync();
  }

  function begin() {
    set = buildRound(DP_ALL_QUESTIONS, { ...opts, ratings: bank() });
    if (!set.length) return;
    idx = 0; revealed = false; ratings = {}; times = {};
    startTs = Date.now(); qStart = Date.now();
    stopTimer(); timer = setInterval(tick, 500);
    renderQuestion();
  }

  function go(to) {
    leaveQuestion();
    idx = to; revealed = !!ratings[set[idx].id]; qStart = Date.now();
    renderQuestion();
  }

  function renderQuestion() {
    const item = set[idx];
    root.innerHTML = `
      <div class="dpmi-bar">
        <span class="ctrl-label" style="font-weight:700">Question ${idx + 1} / ${set.length}</span>
        <span class="ctrl-label">⏱ total <span id="dpmi-total">${fmt(Date.now() - startTs)}</span></span>
        <span class="ctrl-label">this question <span id="dpmi-qt">${fmt(bankQTime())}</span>${opts.pace ? ` / ${fmt(opts.pace * 1000)}` : ''}</span>
      </div>
      <div class="dpmi-track"><div style="width:${(idx / set.length) * 100}%"></div></div>
      <div class="dpmi-card dpmi-q">
        <div class="dpmi-meta">${esc(item.group)} · ${esc(item.label)}</div>
        <div style="font-size:16px;font-weight:600;line-height:1.55;color:var(--text)">${esc(item.q)}</div>
        ${opts.pace ? `<div class="dpmi-pace"><div style="width:0%"></div></div>` : ''}
      </div>
      <div id="dpmi-answer"></div>
      <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:6px">
        <button class="ctrl-btn" id="dpmi-prev" ${idx === 0 ? 'disabled' : ''}>◀ Prev</button>
        <button class="ctrl-btn" id="dpmi-reveal">💡 Reveal model answer</button>
        <button class="ctrl-btn" id="dpmi-next">${idx === set.length - 1 ? 'Finish ▸' : 'Next ▶'}</button>
        <button class="ctrl-btn" id="dpmi-quit" style="margin-left:auto">✕ End round</button>
      </div>`;
    const host = root.querySelector('#dpmi-answer');
    const drawAnswer = () => {
      const chosen = ratings[item.id];
      host.innerHTML = `
        <div class="dpmi-card dpmi-ans">
          <div style="font-weight:700;color:var(--green);margin-bottom:8px">Model answer</div>
          <div style="line-height:1.65;color:var(--text2)">${item.a}</div>
          <div class="dpmi-tip"><strong>💬 Say it:</strong> ${esc(item.tip)}</div>
          <div class="dpmi-links">Study: ${item.links.map(id => `<a href="#${esc(id)}">${esc(LABEL[id] || id)}</a>`).join('')}</div>
          <div style="margin-top:14px;display:flex;gap:8px;flex-wrap:wrap;align-items:center">
            <span class="ctrl-label">Rate yourself:</span>
            ${RATINGS.map(r => `<button class="ctrl-btn dpmi-rate" data-rate="${r.key}" style="${chosen === r.key ? `background:${r.color};border-color:${r.color};color:#06240f` : ''}">${r.label}</button>`).join('')}
          </div>
        </div>`;
      host.querySelectorAll('.dpmi-rate').forEach(b => b.addEventListener('click', () => {
        ratings[item.id] = b.dataset.rate;
        try { record('dp-mock', item.id, { rated: b.dataset.rate, moduleId: item.moduleId, group: item.group }); } catch (e) {}
        drawAnswer();
      }));
    };
    if (revealed) drawAnswer();
    root.querySelector('#dpmi-reveal').addEventListener('click', () => { revealed = true; drawAnswer(); });
    root.querySelector('#dpmi-prev').addEventListener('click', () => { if (idx > 0) go(idx - 1); });
    root.querySelector('#dpmi-next').addEventListener('click', () => { if (idx === set.length - 1) finish(); else go(idx + 1); });
    root.querySelector('#dpmi-quit').addEventListener('click', finish);
    tick();
  }

  function finish() {
    leaveQuestion();
    stopTimer();
    const ms = Date.now() - startTs;
    const s = summarizeRound(set, ratings, times, opts.pace);
    if (s.rated) pushHistory({ ts: Date.now(), n: s.n, group: opts.group, mode: opts.mode, tally: s.tally, score: s.score, ms });
    root.innerHTML = `
      <div class="dpmi-card" style="text-align:center">
        <h3>Round complete</h3>
        <p style="color:var(--text2);margin:0">${s.n} questions in <strong>${fmt(ms)}</strong>${opts.pace ? ` · ${s.over} over the ${fmt(opts.pace * 1000)} pace` : ''} · score <strong>${Math.round(s.score * 100)}%</strong> <span style="color:var(--text3)">(got it = 1, shaky = ½, of rated)</span></p>
      </div>
      <div class="dpmi-grid">
        ${RATINGS.map(r => `<div class="dpmi-kpi"><b style="color:${r.color}">${s.tally[r.key]}</b><span>${r.label}</span></div>`).join('')}
        ${s.unrated ? `<div class="dpmi-kpi"><b style="color:var(--text3)">${s.unrated}</b><span>unrated</span></div>` : ''}
      </div>
      <div class="dpmi-card">
        <h3>Review this round</h3>
        <ul class="dpmi-list">${set.map(q => { const r = RATINGS.find(x => x.key === ratings[q.id]); return `
          <li><span class="dpmi-dot" style="background:${r ? r.color : 'var(--text3)'}"></span>
            <span style="flex:1">${esc(q.q)}<br><span style="font-size:12px;color:var(--text3)">${r ? esc(r.label) : 'unrated'} · ${fmt(times[q.id] || 0)} · </span>${q.links.slice(0, 3).map(id => `<a href="#${esc(id)}" style="font-size:12px;color:var(--accent-text);margin-right:6px">${esc(LABEL[id] || id)}</a>`).join('')}</span></li>`; }).join('')}</ul>
      </div>
      <div style="display:flex;gap:10px;justify-content:center;margin-top:10px;flex-wrap:wrap">
        <button class="ctrl-btn" id="dpmi-again" style="font-size:15px;padding:10px 22px">↺ Same settings, new draw</button>
        <button class="ctrl-btn" id="dpmi-setup-btn">⚙ Change settings</button>
        <a class="ctrl-btn" href="#dp-interview" style="text-decoration:none;display:inline-flex;align-items:center">📚 Browse the full bank</a>
      </div>`;
    root.querySelector('#dpmi-again').addEventListener('click', () => { if (poolSize()) begin(); else renderStart(); });
    root.querySelector('#dpmi-setup-btn').addEventListener('click', renderStart);
  }

  renderStart();
  return () => { alive = false; stopTimer(); };
}
