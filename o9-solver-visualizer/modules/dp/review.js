// dp/review.js — Demand Planning Review Center (Review section).
// Spaced-repetition flashcards built from the DP quiz bank and the DP glossary
// (data/dp-review.js). Per-card states persist ONLY under 'o9scs-dp-srs-v1';
// the Supply deck and its key are untouched. The scheduler is the shared SM-2
// variant from data/review.js, so grades behave exactly as on the Supply side.
import { DP_GROUP_ORDER } from '../../components/dp-curriculum.js';
import {
  buildDpDeck, filterDeck, deckStatus, statusByGroup, schedule, buildSession,
  readDpSrs, writeDpSrs,
} from '../../data/dp-review.js';

const GRADES = [
  { g: 'again', label: 'Again', key: '1', cls: 'rv-again' },
  { g: 'hard',  label: 'Hard',  key: '2', cls: 'rv-hard' },
  { g: 'good',  label: 'Good',  key: '3', cls: 'rv-good' },
  { g: 'easy',  label: 'Easy',  key: '4', cls: 'rv-easy' },
];
const NEW_LIMITS = [5, 10, 15, 25];

// Pure: what the next interval would be if you pressed `grade` now.
export function intervalLabel(state, grade, now = Date.now()) {
  const ms = schedule(state, grade, now).due - now;
  const mins = Math.round(ms / 60000);
  if (mins < 60) return `${Math.max(1, mins)} min`;
  const days = Math.round(ms / 86400000);
  if (days < 31) return `${days} d`;
  return `${Math.round(days / 30)} mo`;
}

// Pure: the summary of a finished session — tallies per grade.
export function sessionSummary(graded) {
  const t = { again: 0, hard: 0, good: 0, easy: 0 };
  graded.forEach(g => { if (g in t) t[g] += 1; });
  const n = graded.length;
  return { ...t, n, recall: n ? Math.round(((t.good + t.easy + t.hard) / n) * 100) : 0 };
}

const esc = s => String(s).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));

export function mount(container) {
  container.innerHTML = `
    <div class="module-page dprv">
      <div class="module-hero">
        <div class="module-tag">REVIEW · DEMAND PLANNING</div>
        <h1 class="module-title">Review Center</h1>
        <p class="module-subtitle">Spaced-repetition flashcards drawn from every Demand Planning module quiz and the DP glossary. Grade each card honestly — the scheduler decides when you see it next. Demand cards are scheduled separately from Supply cards.</p>
      </div>
      <div class="scroll-content" id="dprv-body"></div>
    </div>
    <style>
      .dprv .dprv-filters { display:flex; flex-wrap:wrap; gap:10px 18px; align-items:center; margin:4px 0 14px; }
      .dprv .dprv-fl { font-size:11px; font-weight:700; text-transform:uppercase; letter-spacing:.04em; color:var(--text3); margin-right:6px; }
      .dprv .dprv-chips { display:flex; flex-wrap:wrap; gap:6px; align-items:center; }
      .dprv .dprv-chips .ctrl-btn { font-size:12px; padding:5px 10px; }
      .dprv .dprv-chips .ctrl-btn small { color:inherit; opacity:1; margin-left:4px; }
      .dprv .dprv-chips .ctrl-btn:disabled { opacity:.45; cursor:not-allowed; }
      .dprv .dprv-groups { display:grid; grid-template-columns:repeat(auto-fill,minmax(220px,1fr)); gap:8px; margin:6px 0 16px; }
      .dprv .dprv-g { text-align:left; background:var(--bg2); border:1px solid var(--border); border-radius:10px; padding:9px 11px; cursor:pointer; color:var(--text); font:inherit; }
      .dprv .dprv-g:hover, .dprv .dprv-g.on { border-color:var(--accent); }
      .dprv .dprv-g.on { background:color-mix(in srgb,var(--accent) 9%,var(--bg2)); }
      .dprv .dprv-g-name { font-size:12.5px; font-weight:650; }
      .dprv .dprv-g-meta { font-size:11px; color:var(--text3); margin-top:3px; }
      .dprv .dprv-g-bar { height:5px; border-radius:3px; background:var(--bg3); overflow:hidden; margin-top:6px; display:flex; }
      .dprv .dprv-g-bar span { display:block; height:100%; }
      .dprv .dprv-note { font-size:12.5px; color:var(--text3); line-height:1.55; margin-top:12px; }
      .dprv .dprv-kbdhelp { font-size:11.5px; color:var(--text3); text-align:center; margin-top:10px; }
      .dprv .dprv-sum { display:grid; grid-template-columns:repeat(4,1fr); gap:8px; max-width:520px; margin:16px auto 6px; }
      .dprv .dprv-sum div { background:var(--bg2); border:1px solid var(--border); border-radius:10px; padding:10px; }
      .dprv .dprv-sum b { display:block; font-size:22px; color:var(--text); }
      .dprv .dprv-sum span { font-size:11px; color:var(--text3); }
      .dprv .rv-back strong { color:var(--text); }
      .dprv .dprv-how { margin-top:20px; }
      @media (max-width:760px) { .dprv .dprv-sum { grid-template-columns:repeat(2,1fr); } }
    </style>`;

  const body = container.querySelector('#dprv-body');
  let deck = buildDpDeck();
  const filter = { group: 'all', kind: 'all', newLimit: 15 };
  let session = [], idx = 0, revealed = false, graded = [], mode = 'home';

  // ── Home: stats, filters and the start button ─────────────────────────────
  function drawHome() {
    mode = 'home';
    deck = buildDpDeck();
    const states = readDpSrs();
    const sub = filterDeck(deck, filter);
    const st = deckStatus(sub, states);
    const all = deckStatus(deck, states);
    const nGloss = deck.filter(c => c.kind === 'glossary').length;
    const nQuiz = deck.length - nGloss;
    const upcoming = buildSession(sub, states, { newLimit: filter.newLimit, max: 40 });
    const groups = statusByGroup(filterDeck(deck, { kind: filter.kind }), states);

    body.innerHTML = `
      <div class="rv-stats">
        <div class="rv-stat rv-stat-due"><div class="rv-stat-val">${st.due}</div><div class="rv-stat-label">Due now</div></div>
        <div class="rv-stat"><div class="rv-stat-val">${st.fresh}</div><div class="rv-stat-label">New (never seen)</div></div>
        <div class="rv-stat"><div class="rv-stat-val">${st.learned}</div><div class="rv-stat-label">Learned</div></div>
        <div class="rv-stat"><div class="rv-stat-val">${st.later}</div><div class="rv-stat-label">Scheduled later${st.nextDue ? ` · next ${st.nextDue}` : ''}</div></div>
      </div>

      <div class="dprv-filters">
        <div class="dprv-chips" role="group" aria-label="Card type">
          <span class="dprv-fl">Cards</span>
          <button class="ctrl-btn ${filter.kind === 'all' ? 'active' : ''}" data-kind="all">All<small>${deck.length}</small></button>
          <button class="ctrl-btn ${filter.kind === 'quiz' ? 'active' : ''}" data-kind="quiz">Quiz<small>${nQuiz}</small></button>
          <button class="ctrl-btn ${filter.kind === 'glossary' ? 'active' : ''}" data-kind="glossary" ${nGloss ? '' : 'disabled title="The DP glossary has no terms yet"'}>Glossary<small>${nGloss}</small></button>
        </div>
        <div class="dprv-chips" role="group" aria-label="New cards per session">
          <span class="dprv-fl">New / session</span>
          ${NEW_LIMITS.map(n => `<button class="ctrl-btn ${filter.newLimit === n ? 'active' : ''}" data-new="${n}">${n}</button>`).join('')}
        </div>
      </div>

      <div class="dprv-fl" style="margin-top:4px">Topic — click a group to focus the session ${filter.group !== 'all' ? `· <a href="#" id="dprv-allg" style="color:var(--accent-text);text-transform:none;letter-spacing:0">show all groups</a>` : ''}</div>
      <div class="dprv-groups">
        ${groups.map(g => {
          const w = v => g.deck ? (v / g.deck) * 100 : 0;
          return `<button class="dprv-g ${filter.group === g.group ? 'on' : ''}" data-group="${esc(g.group)}" aria-pressed="${filter.group === g.group}">
            <div class="dprv-g-name">${g.group}</div>
            <div class="dprv-g-meta">${g.deck} cards · ${g.due} due · ${g.learned} learned · ${g.fresh} new</div>
            <div class="dprv-g-bar" title="green: scheduled ahead · amber: due · empty: not yet seen"><span style="width:${w(g.later)}%;background:var(--green,#10B981)"></span><span style="width:${w(g.due)}%;background:#F59E0B"></span></div>
          </button>`;
        }).join('')}
      </div>

      <button class="ctrl-btn active rv-start" id="dprv-start" ${upcoming.length ? '' : 'disabled'}>
        ${upcoming.length ? `▶ Start session · ${upcoming.length} card${upcoming.length === 1 ? '' : 's'} (${Math.min(st.due, upcoming.length)} due + ${Math.max(0, upcoming.length - st.due)} new)` : 'Nothing due in this selection'}
      </button>
      <div class="rv-note">${upcoming.length ? `Scope: ${filter.group === 'all' ? 'all groups' : `<strong>${filter.group}</strong>`} · ${filter.kind === 'all' ? 'quiz + glossary cards' : filter.kind + ' cards'}. Due cards come first (oldest first), then up to ${filter.newLimit} new ones; at most 40 per session.`
        : `You've cleared this selection${st.nextDue ? ` — the next card is due in about <strong>${st.nextDue}</strong>` : ''}. Widen the filter or come back later.`}</div>
      ${nGloss ? '' : `<div class="dprv-note">Glossary cards appear here automatically once the <a href="#dp-glossary" style="color:var(--accent-text)">DP Glossary</a> has terms — for now the deck is the ${nQuiz} module-quiz questions.</div>`}

      <div class="section-header dprv-how">
        <div class="section-title">How the scheduling works</div>
        <div class="section-desc">Across the whole Demand deck: <strong>${all.deck}</strong> cards, <strong>${all.learned}</strong> learned, <strong>${all.due}</strong> due, <strong>${all.lapses}</strong> lapses so far.</div>
      </div>
      <div class="info-grid">
        <div class="info-card" style="border-left:3px solid #EF4444"><div class="info-card-title">Again</div><div class="info-card-body">You didn't recall it. The card comes back in about a minute, its ease drops and it counts as a lapse.</div></div>
        <div class="info-card" style="border-left:3px solid #F59E0B"><div class="info-card-title">Hard</div><div class="info-card-body">Recalled with effort. The interval grows only slightly (×1.2) and ease drops a little.</div></div>
        <div class="info-card" style="border-left:3px solid #10B981"><div class="info-card-title">Good</div><div class="info-card-body">Recalled correctly. 1 day, then 3 days, then the interval multiplies by the card's ease (starts at 2.5).</div></div>
        <div class="info-card" style="border-left:3px solid #3B82F6"><div class="info-card-title">Easy</div><div class="info-card-body">Instant recall. First interval 4 days, then a bigger jump; ease rises.</div></div>
      </div>
      <div class="dash-actions">
        <a class="ctrl-btn" href="#dp-dashboard">📊 DP Dashboard</a>
        <a class="ctrl-btn" href="#dp-master-map">🗺️ DP Master Map</a>
        <a class="ctrl-btn" href="#dp-mock-interview">🎤 Mock Interview</a>
      </div>`;

    body.querySelectorAll('[data-kind]').forEach(b => b.addEventListener('click', () => { filter.kind = b.dataset.kind; drawHome(); }));
    body.querySelectorAll('[data-new]').forEach(b => b.addEventListener('click', () => { filter.newLimit = +b.dataset.new; drawHome(); }));
    body.querySelectorAll('[data-group]').forEach(b => b.addEventListener('click', () => {
      filter.group = filter.group === b.dataset.group ? 'all' : b.dataset.group; drawHome();
    }));
    body.querySelector('#dprv-allg')?.addEventListener('click', e => { e.preventDefault(); filter.group = 'all'; drawHome(); });
    body.querySelector('#dprv-start')?.addEventListener('click', startSession);
  }

  function startSession() {
    deck = buildDpDeck();
    session = buildSession(filterDeck(deck, filter), readDpSrs(), { newLimit: filter.newLimit, max: 40 });
    idx = 0; revealed = false; graded = [];
    if (!session.length) { drawHome(); return; }
    drawCard();
  }

  function gradeCurrent(grade) {
    const card = session[idx];
    if (!card) return;
    const states = readDpSrs();
    states[card.id] = schedule(states[card.id], grade);
    writeDpSrs(states);
    graded.push(grade);
    // "Again" re-queues the card at the end of this session so it's seen once more.
    if (grade === 'again' && session.filter(c => c.id === card.id).length < 3) session.push(card);
    idx += 1; revealed = false;
    if (idx >= session.length) drawDone(); else drawCard();
  }

  function drawCard() {
    mode = 'card';
    const card = session[idx];
    const states = readDpSrs();
    const st = states[card.id];
    const pctDone = Math.round((idx / session.length) * 100);
    body.innerHTML = `
      <div class="rv-progress"><div class="rv-progress-bar" style="width:${pctDone}%"></div></div>
      <div class="rv-meta">
        <span class="rv-kind rv-kind-${card.kind}">${card.kind}</span>
        <span class="rv-tag">${esc(card.tag)}${card.group ? ` · ${card.group}` : ''}${st ? ` · seen ${st.reps + st.lapses}×` : ' · new'}</span>
        <span class="rv-remain">${idx + 1} / ${session.length}</span>
      </div>
      <div class="rv-card" id="dprv-card" tabindex="0" role="button" aria-label="${revealed ? 'Answer shown' : 'Reveal answer'}">
        <div class="rv-front">${card.front}</div>
        ${revealed ? `<div class="rv-divider"></div><div class="rv-back">${card.back}</div>
          ${card.moduleId ? `<a class="rv-open" href="#${card.moduleId}">Open the module →</a>` : ''}` : ''}
      </div>
      <div class="rv-controls">
        ${revealed
          ? `<div class="rv-grades">${GRADES.map(gr => `<button class="rv-grade ${gr.cls}" data-grade="${gr.g}">${gr.label}<small>${intervalLabel(st, gr.g)} · key ${gr.key}</small></button>`).join('')}</div>`
          : `<button class="ctrl-btn rv-show" id="dprv-reveal">Show answer <span class="rv-kbd">Space</span></button>`}
        <div class="dprv-kbdhelp"><a href="#" id="dprv-end" style="color:var(--text3)">End session early</a></div>
      </div>`;
    body.querySelector('#dprv-reveal')?.addEventListener('click', reveal);
    body.querySelector('#dprv-card')?.addEventListener('click', e => { if (!revealed && !e.target.closest('a')) reveal(); });
    body.querySelectorAll('[data-grade]').forEach(b => b.addEventListener('click', () => gradeCurrent(b.dataset.grade)));
    body.querySelector('#dprv-end')?.addEventListener('click', e => { e.preventDefault(); graded.length ? drawDone() : drawHome(); });
  }
  function reveal() { revealed = true; drawCard(); }

  function drawDone() {
    mode = 'done';
    const s = sessionSummary(graded);
    const st = deckStatus(deck, readDpSrs());
    body.innerHTML = `
      <div class="rv-done">
        <div class="rv-done-icon">🎉</div>
        <div class="section-title">Session complete</div>
        <div class="section-desc">You graded <strong>${s.n}</strong> card(s) — recalled ${s.recall}%. ${st.due ? `${st.due} card(s) still due.` : st.nextDue ? `Next card due in about <strong>${st.nextDue}</strong>.` : ''}</div>
        <div class="dprv-sum">
          <div><b style="color:#EF4444">${s.again}</b><span>Again</span></div>
          <div><b style="color:#F59E0B">${s.hard}</b><span>Hard</span></div>
          <div><b style="color:#10B981">${s.good}</b><span>Good</span></div>
          <div><b style="color:#3B82F6">${s.easy}</b><span>Easy</span></div>
        </div>
        <div class="dash-actions" style="justify-content:center">
          <button class="ctrl-btn" id="dprv-home">↺ Back to the deck</button>
          <a class="ctrl-btn" href="#dp-dashboard">📊 DP Dashboard</a>
        </div>
      </div>`;
    body.querySelector('#dprv-home')?.addEventListener('click', drawHome);
  }

  const onKey = e => {
    if (mode !== 'card' || e.target.closest?.('input, textarea, select')) return;
    if (!revealed && (e.key === ' ' || e.key === 'Enter')) { e.preventDefault(); reveal(); return; }
    const gr = revealed && GRADES.find(g => g.key === e.key);
    if (gr) { e.preventDefault(); gradeCurrent(gr.g); }
  };
  window.addEventListener('keydown', onKey);

  drawHome();
  return () => { window.removeEventListener('keydown', onKey); };
}
