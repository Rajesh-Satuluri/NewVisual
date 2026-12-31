// interview.js — DP "Interview Q&A": a browsable, filterable bank of every
// Demand Planning interview question. All content is imported live from
// data/dp-interview-bank.js (each DP module's own IQ export + the cross-module
// set) — this page retypes nothing.
import { DP_INTERVIEW, DP_GROUPS, DP_QUESTION_COUNT, DP_ALL_QUESTIONS } from '../../data/dp-interview-bank.js';
import { DP_MODULES } from '../../components/dp-curriculum.js';

const LABEL = Object.fromEntries(DP_MODULES.map(m => [m.id, m.label]));

function esc(s) {
  return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}

/** Pure filter used by the page (and tested): group / module / free text. */
export function filterQuestions(questions, { group = 'all', moduleId = 'all', text = '' } = {}) {
  const t = String(text || '').trim().toLowerCase();
  return questions.filter(x =>
    (group === 'all' || x.group === group) &&
    (moduleId === 'all' || x.moduleId === moduleId) &&
    (!t || (x.q + ' ' + x.label + ' ' + x.tip + ' ' + x.a.replace(/<[^>]+>/g, ' ')).toLowerCase().includes(t)));
}

export function mount(container) {
  const groupCount = g => DP_ALL_QUESTIONS.filter(x => x.group === g).length;

  container.innerHTML = `
    <div class="module-page dpiv">
      <style>
        .dpiv-bar{display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-bottom:18px}
        .dpiv-bar select,.dpiv-bar input{background:var(--bg2);color:var(--text);border:1px solid var(--border);border-radius:8px;padding:7px 10px;font:inherit;font-size:13px;max-width:100%}
        .dpiv-bar input{flex:1 1 220px;min-width:0}
        .dpiv-q{width:100%;text-align:left;background:var(--bg2);border:1px solid var(--border);border-left:3px solid var(--accent);border-radius:10px;padding:13px 15px;cursor:pointer;color:var(--text);font:inherit;font-weight:600;line-height:1.5}
        .dpiv-q[aria-expanded="true"]{border-radius:10px 10px 0 0}
        .dpiv-q.cross{border-left-color:var(--green)}
        .dpiv-mod{display:block;font-size:11px;font-weight:600;color:var(--text3);margin-bottom:4px}
        .dpiv-a{border:1px solid var(--border);border-top:none;border-radius:0 0 10px 10px;padding:14px 16px;color:var(--text2);line-height:1.65;overflow-wrap:anywhere}
        .dpiv-a ul,.dpiv-a ol{padding-left:20px;margin:6px 0}
        .dpiv-tip{margin-top:12px;padding:9px 12px;background:var(--accent-lo);border-radius:8px;font-size:13px;color:var(--text)}
        .dpiv-links{margin-top:10px;display:flex;flex-wrap:wrap;gap:6px;align-items:center;font-size:12px;color:var(--text3)}
        .dpiv-links a{border:1px solid var(--border);border-radius:999px;padding:2px 9px;color:var(--accent-text);text-decoration:none;font-weight:600}
        .dpiv-links a:hover{background:var(--accent-lo)}
        .dpiv-stats{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:16px}
        .dpiv-chip{border:1px solid var(--border);background:var(--bg2);color:var(--text2);border-radius:999px;padding:4px 11px;font-size:12px;cursor:pointer;font:inherit;font-size:12px}
        .dpiv-chip.on{border-color:var(--accent);color:var(--text);background:var(--accent-lo)}
      </style>
      <div class="module-hero">
        <div class="module-tag">PRACTICE · DEMAND PLANNING</div>
        <h1 class="module-title">Interview Q&amp;A</h1>
        <p class="module-subtitle">Every Demand Planning interview question in the course — ${DP_QUESTION_COUNT} in all, drawn straight from each module's own bank plus a set of cross-module questions interviewers love. Filter by group, module or text, reveal the model answer, and say the one-line tip out loud.</p>
      </div>
      <div class="scroll-content">
        <div class="dpiv-stats" id="dpiv-chips">
          <button class="dpiv-chip on" data-group="all">All · ${DP_QUESTION_COUNT}</button>
          ${DP_GROUPS.map(g => `<button class="dpiv-chip" data-group="${esc(g)}">${esc(g)} · ${groupCount(g)}</button>`).join('')}
        </div>
        <div class="dpiv-bar">
          <select id="dpiv-group" aria-label="Group">
            <option value="all">All groups</option>
            ${DP_GROUPS.map(g => `<option value="${esc(g)}">${esc(g)}</option>`).join('')}
          </select>
          <select id="dpiv-module" aria-label="Module"></select>
          <input id="dpiv-filter" type="text" placeholder="Search questions and answers…" aria-label="Search questions" />
          <button class="ctrl-btn" id="dpiv-expand">Reveal all</button>
          <button class="ctrl-btn" id="dpiv-collapse">Hide all</button>
          <span class="ctrl-label" id="dpiv-count">${DP_QUESTION_COUNT} questions</span>
          <a class="ctrl-btn" href="#dp-mock-interview" style="text-decoration:none">🎤 Mock interview</a>
        </div>
        <div id="dpiv-list">
          ${DP_GROUPS.map(g => `
            <div class="dpiv-group" data-group="${esc(g)}">
              <div class="section-header"><div class="section-title">${esc(g)} <span style="color:var(--text2);font-weight:500">· <span class="dpiv-gc">${groupCount(g)}</span></span></div></div>
              ${DP_ALL_QUESTIONS.filter(x => x.group === g).map(x => `
                <div class="dpiv-item" data-id="${esc(x.id)}" style="margin:0 0 10px">
                  <button class="dpiv-q${x.moduleId === 'dp-cross' ? ' cross' : ''}" aria-expanded="false">
                    <span class="dpiv-mod">${esc(x.label)}</span>${esc(x.q)}
                  </button>
                  <div class="dpiv-a" hidden>
                    <div>${x.a}</div>
                    <div class="dpiv-tip"><strong>💬 Say it:</strong> ${esc(x.tip)}</div>
                    <div class="dpiv-links">${x.moduleId === 'dp-cross' ? 'Study:' : 'Module:'} ${x.links.map(id => `<a href="#${esc(id)}">${esc(LABEL[id] || id)}</a>`).join('')}</div>
                  </div>
                </div>`).join('')}
            </div>`).join('')}
        </div>
        <div id="dpiv-empty" hidden style="text-align:center;color:var(--text2);padding:40px">No questions match these filters.</div>
      </div>
    </div>`;

  const $ = s => container.querySelector(s);
  const list = $('#dpiv-list');
  const groupSel = $('#dpiv-group'), modSel = $('#dpiv-module'), filter = $('#dpiv-filter');

  function fillModules() {
    const g = groupSel.value;
    const entries = DP_INTERVIEW.filter(e => g === 'all' || e.group === g);
    const keep = modSel.value;
    modSel.innerHTML = `<option value="all">All modules</option>` +
      entries.map(e => `<option value="${esc(e.moduleId)}">${esc(e.label)} (${e.questions.length})</option>`).join('');
    modSel.value = entries.some(e => e.moduleId === keep) ? keep : 'all';
  }

  function apply() {
    const shownIds = new Set(filterQuestions(DP_ALL_QUESTIONS, { group: groupSel.value, moduleId: modSel.value, text: filter.value }).map(x => x.id));
    container.querySelectorAll('.dpiv-group').forEach(group => {
      let n = 0;
      group.querySelectorAll('.dpiv-item').forEach(item => {
        const ok = shownIds.has(item.dataset.id);
        item.hidden = !ok;
        if (ok) n++;
      });
      group.hidden = n === 0;
      group.querySelector('.dpiv-gc').textContent = n;
    });
    const filtered = groupSel.value !== 'all' || modSel.value !== 'all' || filter.value.trim();
    $('#dpiv-count').textContent = filtered ? `${shownIds.size} of ${DP_QUESTION_COUNT}` : `${DP_QUESTION_COUNT} questions`;
    $('#dpiv-empty').hidden = shownIds.size !== 0;
    container.querySelectorAll('.dpiv-chip').forEach(c => c.classList.toggle('on', c.dataset.group === groupSel.value));
  }

  list.addEventListener('click', e => {
    const btn = e.target.closest('.dpiv-q');
    if (!btn) return;
    const ans = btn.nextElementSibling;
    const open = !ans.hidden;
    ans.hidden = open;
    btn.setAttribute('aria-expanded', String(!open));
  });
  const setAll = open => list.querySelectorAll('.dpiv-item').forEach(item => {
    if (item.hidden) return;
    item.querySelector('.dpiv-a').hidden = !open;
    item.querySelector('.dpiv-q').setAttribute('aria-expanded', String(open));
  });
  $('#dpiv-expand').addEventListener('click', () => setAll(true));
  $('#dpiv-collapse').addEventListener('click', () => setAll(false));
  groupSel.addEventListener('change', () => { fillModules(); apply(); });
  modSel.addEventListener('change', apply);
  filter.addEventListener('input', apply);
  $('#dpiv-chips').addEventListener('click', e => {
    const c = e.target.closest('.dpiv-chip');
    if (!c) return;
    groupSel.value = c.dataset.group;
    fillModules(); apply();
  });

  fillModules();
  apply();
  return null;
}
