// dp/dashboard.js — Demand Planning Readiness Dashboard (Review section).
// Aggregates REAL learner progress, Demand side only:
//   module mastery        localStorage 'o9scs-done' (ids found in DP_MODULES)
//   quiz results          progress-store 'quiz' (ids 'dp-…')
//   mock interview        progress-store 'dp-mock'    ({ rated: got|shaky|missed, moduleId })
//   Explain This Forecast progress-store 'dp-explain' ({ correct, right, total })
//   spaced repetition     localStorage 'o9scs-dp-srs-v1' over the DP deck
// Every number on the page is derived from those stores by the pure functions
// below (computeDp, dpReadiness, weakSpots, nextBest), which the tests drive
// with a fake store. Nothing is invented.
import { DP_MODULES, DP_GROUP_ORDER } from '../../components/dp-curriculum.js';
import { all } from '../../data/progress-store.js';
import { buildDpDeck, deckStatus, lapsesByModule, readDpSrs } from '../../data/dp-review.js';
import { prereqIds } from './master-map.js';
import { clear, canvasPoint, DPV } from '../../components/dp-viz.js';

const DONE_KEY = 'o9scs-done';
const MOD = new Map(DP_MODULES.map(m => [m.id, m]));
const isDp = id => MOD.has(id);
const ratio = r => (r && r.total ? Math.max(0, Math.min(1, (Number.isFinite(r.best) ? r.best : r.score || 0) / r.total)) : 0);

// Readiness weights (sum 100) and the volume at which each practice part earns
// full credit — so a perfect 2-of-2 doesn't count as full marks.
export const DP_READINESS_WEIGHTS = { mastery: 35, explain: 20, mock: 20, review: 15, quiz: 10 };
export const DP_FULL_CREDIT = { explain: 10, mock: 16, quiz: 12 };
export const MOCK_CREDIT = { got: 1, shaky: 0.5, missed: 0 };

// ── Pure computation ────────────────────────────────────────────────────────
// src: { done: id[]|Set, quiz: {id:{score,total,best,passed}}, mock: {...},
//        explain: {...}, srs: {cardId: state}, deck?: cards, now? }
export function computeDp(src = {}) {
  const now = src.now ?? Date.now();
  const done = new Set([...(src.done || [])].filter(isDp));
  const quizAll = Object.entries(src.quiz || {}).filter(([k, v]) => isDp(k) && v);
  const total = DP_MODULES.length;

  const groups = DP_GROUP_ORDER.map(g => {
    const mods = DP_MODULES.filter(m => m.group === g);
    const got = mods.filter(m => done.has(m.id)).length;
    const attempted = mods.filter(m => !done.has(m.id) && (src.quiz || {})[m.id]).length;
    return { g, got, attempted, total: mods.length };
  });

  const quiz = {
    attempted: quizAll.length,
    passed: quizAll.filter(([, v]) => v.passed).length,
    avg: quizAll.length ? quizAll.reduce((a, [, v]) => a + ratio(v), 0) / quizAll.length : 0,
  };

  const mockRated = Object.values(src.mock || {}).filter(v => v && v.rated in MOCK_CREDIT);
  const mock = {
    answered: mockRated.length,
    got: mockRated.filter(v => v.rated === 'got').length,
    shaky: mockRated.filter(v => v.rated === 'shaky').length,
    missed: mockRated.filter(v => v.rated === 'missed').length,
  };
  mock.credit = mockRated.reduce((a, v) => a + MOCK_CREDIT[v.rated], 0);

  // An explained scenario scores 1 when fully right, else its share of rows right.
  const exp = Object.values(src.explain || {}).filter(Boolean);
  const explain = {
    attempted: exp.length,
    correct: exp.filter(v => v.correct).length,
    credit: exp.reduce((a, v) => a + (v.correct ? 1 : (v.total ? Math.max(0, Math.min(1, (v.right || 0) / v.total)) : 0)), 0),
  };

  const deck = src.deck || buildDpDeck();
  const srsStates = src.srs || {};
  const srs = deckStatus(deck, srsStates, now);

  return {
    total, mastered: done.size, done, groups, quiz, mock, explain, srs,
    quizById: Object.fromEntries(quizAll),
    mockByModule: mockRated.reduce((o, v) => { if (v.moduleId && isDp(v.moduleId)) (o[v.moduleId] = o[v.moduleId] || []).push(v.rated); return o; }, {}),
    lapses: lapsesByModule(deck, srsStates),
  };
}

// One transparent number out of 100. Each part = weight × a fraction in [0,1].
export function dpReadiness(d) {
  const W = DP_READINESS_WEIGHTS, F = DP_FULL_CREDIT;
  const vol = (n, full) => Math.min(1, n / full);
  const parts = [
    { key: 'mastery', label: 'Curriculum mastery', weight: W.mastery,
      frac: d.total ? d.mastered / d.total : 0,
      how: `${d.mastered} of ${d.total} DP module quizzes passed` },
    { key: 'explain', label: 'Explain This Forecast', weight: W.explain,
      frac: d.explain.attempted ? (d.explain.credit / d.explain.attempted) * vol(d.explain.attempted, F.explain) : 0,
      how: `${d.explain.correct} of ${d.explain.attempted} scenarios fully explained (partial credit per row; full credit from ${F.explain} scenarios)` },
    { key: 'mock', label: 'Mock interview', weight: W.mock,
      frac: d.mock.answered ? (d.mock.credit / d.mock.answered) * vol(d.mock.answered, F.mock) : 0,
      how: `${d.mock.got} got it · ${d.mock.shaky} shaky (half credit) · ${d.mock.missed} missed of ${d.mock.answered} (full credit from ${F.mock})` },
    { key: 'review', label: 'Spaced repetition', weight: W.review,
      frac: d.srs.deck ? d.srs.learned / d.srs.deck : 0,
      how: `${d.srs.learned} of ${d.srs.deck} DP flashcards learned` },
    { key: 'quiz', label: 'Quiz accuracy', weight: W.quiz,
      frac: d.quiz.attempted ? d.quiz.avg * vol(d.quiz.attempted, F.quiz) : 0,
      how: `average best score ${Math.round(d.quiz.avg * 100)}% over ${d.quiz.attempted} DP quizzes taken (full credit from ${F.quiz})` },
  ];
  parts.forEach(p => { p.frac = Math.max(0, Math.min(1, p.frac)); p.points = Math.round(p.weight * p.frac * 10) / 10; });
  const score = Math.max(0, Math.min(100, Math.round(parts.reduce((a, p) => a + p.weight * p.frac, 0))));
  const band = score >= 85 ? 'Interview-ready' : score >= 60 ? 'Strong — keep practising' : score >= 30 ? 'Building' : 'Getting started';
  return { score, band, parts };
}

// Weak spots: modules with evidence of trouble, worst first.
//   failed quiz (1 − best ratio) · mock answers rated missed (1) / shaky (0.5) · review lapses (0.25 each)
export function weakSpots(d, { group = null, limit = 6 } = {}) {
  const rows = [];
  for (const m of DP_MODULES) {
    if (group && m.group !== group) continue;
    const why = []; let s = 0;
    const qz = d.quizById[m.id];
    if (qz && !qz.passed && !d.done.has(m.id)) { s += 1 - ratio(qz); why.push(`quiz best ${Math.round(ratio(qz) * 100)}%`); }
    const mk = d.mockByModule[m.id] || [];
    const miss = mk.filter(r => r === 'missed').length, shaky = mk.filter(r => r === 'shaky').length;
    if (miss || shaky) { s += miss + shaky * 0.5; why.push([miss && `${miss} mock missed`, shaky && `${shaky} shaky`].filter(Boolean).join(', ')); }
    const lp = d.lapses[m.id] || 0;
    if (lp) { s += lp * 0.25; why.push(`${lp} review lapse${lp > 1 ? 's' : ''}`); }
    if (s > 0) rows.push({ id: m.id, label: m.label, group: m.group, score: Math.round(s * 100) / 100, why: why.join(' · ') });
  }
  return rows.sort((a, b) => b.score - a.score || DP_MODULES.findIndex(m => m.id === a.id) - DP_MODULES.findIndex(m => m.id === b.id)).slice(0, limit);
}

// Next-best modules: not mastered, every prerequisite mastered, in learning order;
// modules already attempted come first (finish what you started).
export function nextBest(d, { group = null, limit = 5 } = {}) {
  const order = new Map(DP_MODULES.map((m, i) => [m.id, i]));
  return DP_MODULES
    .filter(m => !d.done.has(m.id) && (!group || m.group === group) && prereqIds(m.id).every(p => d.done.has(p)))
    .map(m => ({ id: m.id, label: m.label, group: m.group, attempted: !!d.quizById[m.id] }))
    .sort((a, b) => (b.attempted - a.attempted) || order.get(a.id) - order.get(b.id))
    .slice(0, limit);
}

// ── Browser reads ───────────────────────────────────────────────────────────
function readDone() {
  try { const raw = JSON.parse(localStorage.getItem(DONE_KEY) || '[]'); return Array.isArray(raw) ? raw : []; } catch (e) { return []; }
}
function readAll() {
  return { done: readDone(), quiz: all('quiz'), mock: all('dp-mock'), explain: all('dp-explain'), srs: readDpSrs() };
}

// ── Canvas: mastery by group ────────────────────────────────────────────────
const CH = { padR: 56, top: 34, row: 34, barH: 16 };
const padL = W => (W < 600 ? 168 : 210);
export function chartHeight() { return CH.top + DP_GROUP_ORDER.length * CH.row + 14; }

function drawChart(ctx, d, hover, sel) {
  clear(ctx);
  const W = ctx.canvas.width, x0 = padL(W), x1 = W - CH.padR;
  ctx.font = '600 12px system-ui'; ctx.fillStyle = DPV.text; ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
  ctx.fillText(W < 600 ? 'Mastered (green) · attempted, not passed (amber)' : 'Mastery by group — modules mastered (green) and quizzes attempted but not passed (amber)', 14, 16);
  ctx.font = '10px system-ui'; ctx.fillStyle = DPV.muted; ctx.textAlign = 'center';
  [0, 0.25, 0.5, 0.75, 1].forEach(t => {
    const x = x0 + t * (x1 - x0);
    ctx.strokeStyle = DPV.grid; ctx.beginPath(); ctx.moveTo(x, CH.top - 4); ctx.lineTo(x, CH.top + DP_GROUP_ORDER.length * CH.row - 8); ctx.stroke();
    ctx.fillText(`${t * 100}%`, x, CH.top + DP_GROUP_ORDER.length * CH.row + 2);
  });
  d.groups.forEach((g, i) => {
    const y = CH.top + i * CH.row, cy = y + CH.barH / 2;
    if (i === hover || g.g === sel) { ctx.fillStyle = g.g === sel ? 'rgba(99,102,241,.22)' : 'rgba(255,255,255,.05)'; ctx.fillRect(6, y - 8, W - 12, CH.row - 2); }
    ctx.textAlign = 'right'; ctx.font = W < 600 ? '11px system-ui' : '12px system-ui'; ctx.fillStyle = DPV.text;
    ctx.fillText(g.g, x0 - 12, cy);
    ctx.fillStyle = DPV.grid; ctx.fillRect(x0, y, x1 - x0, CH.barH);
    const wGot = (g.got / g.total) * (x1 - x0), wAtt = (g.attempted / g.total) * (x1 - x0);
    ctx.fillStyle = DPV.good; ctx.fillRect(x0, y, wGot, CH.barH);
    ctx.fillStyle = DPV.warn; ctx.fillRect(x0 + wGot, y, wAtt, CH.barH);
    ctx.textAlign = 'left'; ctx.fillStyle = g.got === g.total ? DPV.good : DPV.muted; ctx.font = '600 11px system-ui';
    ctx.fillText(`${g.got}/${g.total}`, x1 + 10, cy);
  });
}

export function mount(container) {
  container.innerHTML = `
    <div class="module-page dpdb">
      <div class="module-hero">
        <div class="module-tag">REVIEW · DEMAND PLANNING</div>
        <h1 class="module-title">Dashboard</h1>
        <p class="module-subtitle">Your Demand Planning readiness at a glance — one readiness score, mastery by group, quiz stats, mock-interview and Explain This Forecast results, review-deck status, and what to study next. All of it comes from your own progress on the Demand side; Supply progress is not counted.</p>
      </div>
      <div class="scroll-content" id="dpdb-body"></div>
    </div>
    <style>
      .dpdb .dpdb-top { display:grid; grid-template-columns:200px 1fr; gap:22px; align-items:center; }
      .dpdb .dpdb-score { text-align:center; }
      .dpdb .dpdb-score b { font-size:48px; font-weight:800; color:var(--text); line-height:1; }
      .dpdb .dpdb-row { display:grid; grid-template-columns:170px 1fr 46px; gap:10px; align-items:center; margin-top:6px; }
      .dpdb .dpdb-row-name { font-size:12.5px; color:var(--text); }
      .dpdb .dpdb-row-name span { color:var(--text3); }
      .dpdb .dpdb-row-pts { font-size:12px; color:var(--text2); text-align:right; font-variant-numeric:tabular-nums; }
      .dpdb .dpdb-how { font-size:11px; color:var(--text3); margin:2px 0 6px; }
      .dpdb .dpdb-grid2 { display:grid; grid-template-columns:1fr 1fr; gap:14px; }
      .dpdb .dpdb-list { display:flex; flex-direction:column; gap:6px; }
      .dpdb .dpdb-item { display:flex; justify-content:space-between; gap:10px; align-items:center; text-decoration:none; font-size:12.5px; color:var(--text2); background:var(--bg); border:1px solid var(--border); border-radius:8px; padding:8px 10px; }
      .dpdb .dpdb-item:hover { border-color:var(--accent); color:var(--text); }
      .dpdb .dpdb-item small { font-size:10.5px; color:var(--text3); text-align:right; }
      .dpdb .dpdb-empty { font-size:12.5px; color:var(--text3); line-height:1.5; }
      .dpdb .dpdb-empty a { color:var(--accent-text); }
      .dpdb .dpdb-sel { font-size:12px; color:var(--text2); margin:6px 0 0; min-height:18px; }
      .dpdb .dpdb-sel a, .dpdb .info-card-body a { color:var(--accent-text); }
      .dpdb table.dpdb-w { width:100%; border-collapse:collapse; font-size:12.5px; }
      .dpdb table.dpdb-w th, .dpdb table.dpdb-w td { text-align:left; padding:6px 8px; border-bottom:1px solid var(--border); color:var(--text2); vertical-align:top; }
      .dpdb table.dpdb-w th { color:var(--text3); font-weight:600; font-size:11px; text-transform:uppercase; letter-spacing:.03em; }
      .dpdb table.dpdb-w td:first-child { color:var(--text); white-space:nowrap; }
      .dpdb .dpdb-tw { overflow-x:auto; }
      @media (max-width:980px) { .dpdb .dpdb-top, .dpdb .dpdb-grid2 { grid-template-columns:1fr; } }
      @media (max-width:520px) { .dpdb .dpdb-row { grid-template-columns:110px 1fr 40px; } .dpdb table.dpdb-w td:first-child { white-space:normal; } .dpdb table.dpdb-w th, .dpdb table.dpdb-w td { padding:6px 4px; } }
    </style>`;

  const body = container.querySelector('#dpdb-body');
  let sel = null, hover = -1, d = null;

  const bar = (frac, color) => `<div class="dash-bar"><div class="dash-bar-fill" style="width:${Math.max(0, Math.min(100, frac * 100))}%;background:${color}"></div></div>`;
  const kpi = (label, value, sub) => `<div class="info-card dash-kpi"><div class="dash-kpi-value">${value}</div><div class="info-card-title">${label}</div>${sub ? `<div class="info-card-body">${sub}</div>` : ''}</div>`;

  function lists() {
    const ws = weakSpots(d, { group: sel }), nb = nextBest(d, { group: sel });
    const scope = sel ? ` in <strong>${sel}</strong>` : '';
    body.querySelector('#dpdb-weak').innerHTML = ws.length
      ? ws.map(w => `<a class="dpdb-item" href="#${w.id}"><span>${MOD.get(w.id).icon} ${w.label}</span><small>${w.why}</small></a>`).join('')
      : `<div class="dpdb-empty">No weak spots${scope} yet. They appear when a quiz isn't passed, a mock answer is rated missed or shaky, or a review card lapses.</div>`;
    body.querySelector('#dpdb-next').innerHTML = nb.length
      ? nb.map(n => `<a class="dpdb-item" href="#${n.id}"><span>${MOD.get(n.id).icon} ${n.label}</span><small>${n.attempted ? 'quiz started — finish it' : n.group}</small></a>`).join('')
      : `<div class="dpdb-empty">${sel && d.groups.find(g => g.g === sel)?.got === d.groups.find(g => g.g === sel)?.total ? `Every module${scope} is mastered.` : `Nothing ready${scope} — master its prerequisites first (see the <a href="#dp-master-map">Master Map</a>).`}</div>`;
    const g = sel && d.groups.find(x => x.g === sel);
    body.querySelector('#dpdb-sel').innerHTML = g
      ? `Showing <strong>${sel}</strong>: ${g.got}/${g.total} mastered, ${g.attempted} attempted. <a href="#" id="dpdb-unsel">Show all groups</a>`
      : 'Click a group bar to focus the weak-spot and next-module lists on it.';
    body.querySelector('#dpdb-unsel')?.addEventListener('click', e => { e.preventDefault(); sel = null; redrawChart(); lists(); });
  }

  function redrawChart() {
    const cv = body.querySelector('#dpdb-chart');
    if (!cv) return;
    // Narrow screens get a narrower drawing surface so the labels stay legible.
    const want = (cv.parentElement?.clientWidth || 820) < 600 ? 460 : 820;
    if (cv.width !== want) cv.width = want;
    drawChart(cv.getContext('2d'), d, hover, sel);
  }

  function render() {
    d = computeDp(readAll());
    const r = dpReadiness(d);
    const W = DP_READINESS_WEIGHTS;
    body.innerHTML = `
      <div class="section-header"><div class="section-title">DP readiness score</div>
        <div class="section-desc">One number for how ready you are on Demand Planning, built from the five weighted parts below. Practice parts only earn full credit once you have done enough of them.</div></div>
      <div class="info-card dpdb-top">
        <div class="dpdb-score"><b>${r.score}</b><span class="dash-kpi-of">/100</span><div class="info-card-title" style="justify-content:center;margin-top:6px">${r.band}</div></div>
        <div>${r.parts.map(p => `
          <div class="dpdb-row" title="${p.how}"><div class="dpdb-row-name">${p.label} <span>(${p.weight})</span></div>${bar(p.frac, 'var(--accent)')}<div class="dpdb-row-pts">${p.points}</div></div>
          <div class="dpdb-how">${p.how}</div>`).join('')}</div>
      </div>

      <div class="section-header" style="margin-top:22px"><div class="section-title">Mastery by group</div>
        <div class="section-desc">A module counts as mastered once its quiz is passed. ${d.mastered} of ${d.total} complete (${Math.round((d.mastered / d.total) * 100)}%).</div></div>
      <div class="canvas-wrap">
        <canvas id="dpdb-chart" width="820" height="${chartHeight()}" style="width:100%;max-width:820px;cursor:pointer" aria-label="Horizontal bars: share of modules mastered and attempted in each of the ${DP_GROUP_ORDER.length} Demand Planning groups"></canvas>
        <div class="dpdb-sel" id="dpdb-sel"></div>
      </div>

      <div class="info-grid" style="margin-top:12px">
        ${kpi('Modules mastered', `${d.mastered}<span class="dash-kpi-of">/${d.total}</span>`, `${Math.round((d.mastered / d.total) * 100)}% of the DP curriculum`)}
        ${kpi('Quizzes', `${d.quiz.passed}<span class="dash-kpi-of">/${d.quiz.attempted}</span>`, d.quiz.attempted ? `passed / taken · average best ${Math.round(d.quiz.avg * 100)}%` : 'no DP quiz taken yet')}
        ${kpi('Mock interview', `${d.mock.got}<span class="dash-kpi-of">/${d.mock.answered}</span>`, d.mock.answered ? `got it / rated · ${d.mock.shaky} shaky, ${d.mock.missed} missed` : '<a href="#dp-mock-interview">start a mock interview</a>')}
        ${kpi('Explain This Forecast', `${d.explain.correct}<span class="dash-kpi-of">/${d.explain.attempted}</span>`, d.explain.attempted ? 'fully explained / attempted' : '<a href="#dp-explain-forecast">try a scenario</a>')}
        ${kpi('Cards due', d.srs.due, d.srs.nextDue ? `next due in ${d.srs.nextDue}` : (d.srs.learned ? 'all caught up' : 'deck not started'))}
        ${kpi('Cards learned', d.srs.learned, `of ${d.srs.deck} in the DP deck`)}
      </div>

      <div class="dpdb-grid2" style="margin-top:22px">
        <div class="info-card"><div class="info-card-title">⚠️ Weak spots</div><div class="dpdb-list" id="dpdb-weak" style="margin-top:8px"></div></div>
        <div class="info-card"><div class="info-card-title">➡️ Next-best modules</div><div class="dpdb-list" id="dpdb-next" style="margin-top:8px"></div></div>
      </div>

      <div class="section-header" style="margin-top:22px"><div class="section-title">Review deck</div>
        <div class="section-desc">Flashcards built from every DP module quiz and the DP glossary, scheduled separately from Supply. Drill them in the <a href="#dp-review" style="color:var(--accent-text)">DP Review Center</a>.</div></div>
      <div class="info-grid">
        <div class="info-card" style="border-left:3px solid #F59E0B"><div class="info-card-title">Due now</div><div class="info-card-body"><strong>${d.srs.due}</strong> card(s) ready to review${d.srs.nextDue ? ` · next in ${d.srs.nextDue}` : ''}.</div></div>
        <div class="info-card" style="border-left:3px solid #38BDF8"><div class="info-card-title">New</div><div class="info-card-body"><strong>${d.srs.fresh}</strong> of ${d.srs.deck} card(s) not yet seen.</div></div>
        <div class="info-card" style="border-left:3px solid #10B981"><div class="info-card-title">Scheduled later</div><div class="info-card-body"><strong>${d.srs.later}</strong> card(s) learned and scheduled ahead · ${d.srs.lapses} lapse(s) so far.</div></div>
      </div>

      <div class="section-header" style="margin-top:22px"><div class="section-title">How the readiness score is weighted</div>
        <div class="section-desc">Score = Σ weight × fraction, rounded. Each fraction is between 0 and 1; practice fractions are accuracy × a volume factor min(1, attempts ÷ full-credit volume).</div></div>
      <div class="dpdb-tw"><table class="dpdb-w">
        <thead><tr><th>Part</th><th>Weight</th><th>Fraction</th><th>Why this weight</th></tr></thead>
        <tbody>
          <tr><td>Curriculum mastery</td><td>${W.mastery}</td><td>modules mastered ÷ ${d.total}</td><td>Breadth across all eight groups is the foundation an interviewer probes.</td></tr>
          <tr><td>Explain This Forecast</td><td>${W.explain}</td><td>Σ(1 if fully right, else rows right ÷ rows) ÷ attempts × min(1, attempts ÷ ${DP_FULL_CREDIT.explain})</td><td>Diagnosing why a forecast missed is the core applied skill of a demand planner.</td></tr>
          <tr><td>Mock interview</td><td>${W.mock}</td><td>(got 1 · shaky ½ · missed 0) ÷ answers × min(1, answers ÷ ${DP_FULL_CREDIT.mock})</td><td>Saying it out loud under time pressure is what the interview actually tests.</td></tr>
          <tr><td>Spaced repetition</td><td>${W.review}</td><td>cards learned ÷ ${d.srs.deck} cards</td><td>Retention: terms and rules you can recall weeks later, not just today.</td></tr>
          <tr><td>Quiz accuracy</td><td>${W.quiz}</td><td>average best quiz score × min(1, quizzes ÷ ${DP_FULL_CREDIT.quiz})</td><td>Small, because passing quizzes is already counted in mastery; this rewards scoring well, not just passing.</td></tr>
        </tbody></table></div>
      <div class="dpdb-how" style="margin-top:8px">Bands: 85+ interview-ready · 60+ strong · 30+ building · below 30 getting started.</div>

      <div class="dash-actions">
        <a class="ctrl-btn" href="#dp-review">🔁 Review due cards</a>
        <a class="ctrl-btn" href="#dp-master-map">🗺️ DP Master Map</a>
        <a class="ctrl-btn" href="#dp-mock-interview">🎤 Mock Interview</a>
        <a class="ctrl-btn" href="#dp-explain-forecast">🔎 Explain This Forecast</a>
      </div>`;

    const cv = body.querySelector('#dpdb-chart');
    const rowAt = e => { const p = canvasPoint(cv, e); const i = Math.floor((p.y - CH.top + 8) / CH.row); return i >= 0 && i < DP_GROUP_ORDER.length ? i : -1; };
    cv.addEventListener('mousemove', e => { const i = rowAt(e); if (i !== hover) { hover = i; redrawChart(); } });
    cv.addEventListener('mouseleave', () => { hover = -1; redrawChart(); });
    cv.addEventListener('click', e => { const i = rowAt(e); if (i < 0) return; const g = DP_GROUP_ORDER[i]; sel = sel === g ? null : g; redrawChart(); lists(); });
    redrawChart();
    lists();
  }

  render();
  const onChange = () => render();
  window.addEventListener('o9scs:progress', onChange);
  window.addEventListener('o9scs:quiz-graded', onChange);
  const onResize = () => redrawChart();
  window.addEventListener('resize', onResize);
  return () => {
    window.removeEventListener('resize', onResize);
    window.removeEventListener('o9scs:progress', onChange);
    window.removeEventListener('o9scs:quiz-graded', onChange);
  };
}
