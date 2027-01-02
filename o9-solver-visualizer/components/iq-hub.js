// iq-hub.js — the Interview Q&A hub, shared by the Supply page (#interview)
// and the Demand Planning page (#dp-interview). Same UI and UX as the Kafka
// tool's Study Hub: stat boxes, one search box, level chips, a module picker,
// a numbered accordion list with level badges, and in-place editing.
//
// Content is never retyped: each page passes rows built from the live IQ
// exports (data/interview-bank.js, data/dp-interview-bank.js). Edits are
// stored through components/iq-overrides.js under the same (moduleId, index)
// key the module's own Interview Q&A tab uses, so an edit made here shows up
// there and the other way round, and cloud sync carries it between devices.
import { loadOverride, saveOverride, applyOverrideTo, syncHint, wireSyncCta } from './iq-overrides.js';
import { renderAnswer } from './module-shell.js';
import { renderMarkdown } from './md.js';
import { cloud } from './cloudsync.js';

export const LEVELS = ['easy', 'medium', 'hard'];
const LEVEL_ORDER = { easy: 0, medium: 1, hard: 2 };
// Each question's level comes from data/iq-levels.js; levelOf maps a module's
// curriculum level and is only the fallback for an unrated question.
export const LEVEL_OF = { Beginner: 'easy', Core: 'medium', Advanced: 'hard' };
export const levelOf = lvl => LEVEL_OF[lvl] || 'medium';

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const plain = s => String(s || '').replace(/<[^>]+>/g, ' ');

/**
 * Pure filter + sort (tested). `scope` is 'all', a module id, or 'group:<name>';
 * `must` keeps only questions tagged "Must learn" (data/iq-must.js).
 * Rows sort by level, then curriculum order, then question order.
 */
export function filterRows(rows, { level = 'all', scope = 'all', text = '', must = false } = {}) {
  const t = String(text || '').trim().toLowerCase();
  const inScope = x => scope === 'all' ||
    (scope.startsWith('group:') ? x.group === scope.slice(6) : x.moduleId === scope);
  return rows
    .filter(x => (level === 'all' || x.level === level) && (!must || x.must) && inScope(x) &&
      (!t || (x.q + ' ' + plain(x.a) + ' ' + (x.tip || '') + ' ' + x.moduleTitle).toLowerCase().includes(t)))
    .sort((a, b) => (LEVEL_ORDER[a.level] - LEVEL_ORDER[b.level]) || (a.order - b.order) || (a.idx - b.idx));
}

/**
 * Mount the hub.
 * cfg = {
 *   tag, title, subtitle,         hero text (subtitle may hold HTML)
 *   rows: [{ moduleId, idx, num, moduleTitle, icon, group, level, must, order, q, a, tip, links? }],
 *   groups: [name],               for the module picker's optgroups
 *   modules: [{ id, label, num }] picker entries (curriculum order)
 *   stats: [{ val, label }],      stat boxes
 *   linkLabel: id => label,       for "Study:" link chips (optional)
 *   extraControls: html           (optional, e.g. a Mock interview link)
 * }
 */
export function mountIQHub(container, cfg) {
  const ALL = cfg.rows;
  const state = { level: 'all', scope: 'all', query: '', must: false };
  const mustCount = ALL.filter(x => x.must).length;
  const byGroup = g => cfg.modules.filter(m => m.group === g);

  container.innerHTML = `
    <div class="module-page iqh">
      <div class="module-hero">
        <div class="module-tag">${cfg.tag}</div>
        <h1 class="module-title">${cfg.title}</h1>
        <p class="module-subtitle">${cfg.subtitle}</p>
      </div>

      <div class="study-stats">
        ${cfg.stats.map(s => `<div class="stat-box"><span class="stat-val">${s.val}</span><span class="stat-label">${s.label}</span></div>`).join('')}
      </div>

      <div class="study-controls">
        <input class="study-search" type="search" placeholder="🔍 Search questions…" aria-label="Search questions" />
        <div class="study-chips" role="group" aria-label="Filter by level">
          ${['all', ...LEVELS].map(d =>
            `<button type="button" class="study-chip ${d === 'all' ? 'active' : ''}" data-val="${d}" aria-pressed="${d === 'all'}">${d === 'all' ? 'All levels' : d[0].toUpperCase() + d.slice(1)}</button>`).join('')}
        </div>
        <button type="button" class="study-chip iqh-must-chip" aria-pressed="false" title="Questions most likely to come up in an interview: core concepts and classic scenarios (a judgement, not measured data)">★ Must learn (${mustCount})</button>
        <select class="study-select" aria-label="Filter by module">
          <option value="all">All modules</option>
          ${cfg.groups.map(g => `
            <optgroup label="${esc(g)}">
              <option value="group:${esc(g)}">All of ${esc(g)}</option>
              ${byGroup(g).map(m => `<option value="${esc(m.id)}">${esc(m.num)} · ${esc(m.label)}</option>`).join('')}
            </optgroup>`).join('')}
        </select>
        ${cfg.extraControls || ''}
      </div>

      <div class="study-results" id="iqh-results"></div>
    </div>`;

  const resultsEl = container.querySelector('#iqh-results');
  const searchEl = container.querySelector('.study-search');

  const viewOf = x => applyOverrideTo(x, x.moduleId, x.idx);
  const rowKey = x => `${x.moduleId}|${x.idx}`;
  const origOf = item => ALL.find(x => rowKey(x) === `${item.dataset.mid}|${item.dataset.idx}`);

  const linksHtml = v => (v.links && v.links.length && cfg.linkLabel)
    ? `<div class="iqh-links">Study: ${v.links.map(id => `<a href="#${esc(id)}">${esc(cfg.linkLabel(id))}</a>`).join('')}</div>`
    : '';
  const answerInner = v => `
    <div class="study-src">${v.srcHref ? `<a href="#${esc(v.srcHref)}">${v.icon} ${esc(v.moduleTitle)}</a>` : `<span>${v.icon} ${esc(v.moduleTitle)}</span>`}</div>
    ${renderAnswer(v)}
    ${v.tip ? `<div class="tip">💡 <strong>Interview tip:</strong> ${v.tip}</div>` : ''}
    ${linksHtml(v)}`;

  function apply() {
    const rows = filterRows(ALL.map(viewOf), { level: state.level, scope: state.scope, text: state.query, must: state.must });
    if (!rows.length) {
      resultsEl.innerHTML = `<div class="study-empty">No questions match your filters.</div>`;
      return;
    }
    resultsEl.innerHTML = `
      <div class="study-count" aria-live="polite">${rows.length} question${rows.length > 1 ? 's' : ''}</div>
      <div class="iq-list">
        ${rows.map(x => `
          <div class="iq-item${x.edited ? ' iqe-edited' : ''}" data-mid="${esc(x.moduleId)}" data-idx="${x.idx}">
            <div class="iq-question" data-own-toggle>
              <span class="q-num">${esc(x.num)}</span>
              <span class="q-text" style="flex:1" role="button" tabindex="0" aria-expanded="false">${x.q}</span>
              ${x.must ? '<span class="must-badge" title="Must learn: likely to be asked">★ Must learn</span>' : ''}
              <span class="diff-badge diff-${x.level}">${x.level}</span>
              <span class="iqe-tools">
                <span class="iqe-badge"${x.edited ? '' : ' hidden'} title="You have edited this question">edited</span>
                <button type="button" class="iqe-edit" aria-label="Edit this question">✎</button>
              </span>
              <span class="q-chevron" aria-hidden="true">▼</span>
            </div>
            <div class="iq-answer-wrap"><div class="iq-answer">${answerInner(x)}</div></div>
          </div>`).join('')}
      </div>`;
    makePreFocusable(resultsEl);
  }
  // Wide code blocks scroll sideways; give them a tab stop so keyboard users can scroll.
  const makePreFocusable = root => root.querySelectorAll('.iq-answer pre').forEach(p => p.setAttribute('tabindex', '0'));

  // One delegated listener set, so re-renders never stack handlers.
  const toggle = qEl => {
    const item = qEl.closest('.iq-item');
    const open = item.classList.toggle('open');
    item.querySelector('.q-text')?.setAttribute('aria-expanded', String(open));
  };
  resultsEl.addEventListener('click', e => {
    const edit = e.target.closest('.iqe-edit');
    if (edit) { e.stopPropagation(); enterEdit(edit.closest('.iq-item')); return; }
    const qEl = e.target.closest('.iq-question');
    if (!qEl || e.target.closest('a') || e.target.closest('.iqe-tools')) return;
    toggle(qEl);
  });
  resultsEl.addEventListener('keydown', e => {
    const qEl = e.target.closest('.iq-question');
    if (!qEl || !e.target.classList.contains('q-text')) return;
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(qEl); }
  });

  // Refresh one row in place after Save/Reset/Cancel — no full re-render, so the
  // open row stays open and the page doesn't jump.
  function refreshRow(item, orig) {
    item.classList.remove('iqe-editing');
    const v = viewOf(orig);
    const ae = item.querySelector('.iq-answer');
    if (ae) ae.innerHTML = answerInner(v);
    const qt = item.querySelector('.iq-question .q-text');
    if (qt) qt.innerHTML = v.q;
    const badge = item.querySelector('.iqe-badge');
    if (badge) badge.hidden = !v.edited;
    item.classList.toggle('iqe-edited', !!v.edited);
    makePreFocusable(item);
  }

  function enterEdit(item) {
    if (!item) return;
    const orig = origOf(item);
    if (!orig) return;
    const mid = orig.moduleId, idx = orig.idx;
    const ov = loadOverride(mid, idx);
    const curQ = (ov && typeof ov.q === 'string') ? ov.q : orig.q;
    const baseA = renderAnswer(orig);
    const curA = (ov && typeof ov.a === 'string') ? ov.a : baseA;
    const ae = item.querySelector('.iq-answer');
    if (!ae) return;
    item.classList.add('open', 'iqe-editing');
    item.querySelector('.q-text')?.setAttribute('aria-expanded', 'true');

    ae.innerHTML = `
      <div class="iqe-editor">
        <label class="iqe-label">Question</label>
        <div class="iqe-field iqe-q" contenteditable="true" role="textbox" aria-label="Edit question">${curQ}</div>
        <label class="iqe-label">
          Answer
          <span class="iqe-md-toggle" title="Tick if you pasted Markdown (**bold**, lists, tables, \`code\`)">
            <input type="checkbox" class="iqe-md" aria-label="Answer is Markdown"> Markdown
          </span>
        </label>
        <div class="iqe-field iqe-a" contenteditable="true" role="textbox" aria-label="Edit answer">${curA}</div>
        <div class="iqe-md-note" hidden>Editing as Markdown — <code>**bold**</code>, <code>- lists</code>, <code>| tables |</code>, <code>\`code\`</code>. It renders on Save.</div>
        <div class="iqe-actions">
          <button type="button" class="iqe-btn iqe-save">Save</button>
          <button type="button" class="iqe-btn iqe-cancel">Cancel</button>
          <button type="button" class="iqe-btn iqe-reset"${ov ? '' : ' hidden'}>Reset to original</button>
        </div>
        <div class="iqe-hint">${orig.tabless ? 'Saved on this question here' + (cloud.enabled && cloud.enabled() ? ' and on all your devices.' : '. Turn on cross-device sync to see it on your other devices.') : syncHint()}</div>
      </div>`;
    const qField = ae.querySelector('.iqe-q');
    const aField = ae.querySelector('.iqe-a');
    const mdToggle = ae.querySelector('.iqe-md');
    const mdNote = ae.querySelector('.iqe-md-note');
    wireSyncCta(ae);
    qField?.focus();

    mdToggle?.addEventListener('change', () => {
      if (mdToggle.checked) { aField.textContent = aField.innerText; aField.classList.add('iqe-a-md'); }
      else aField.classList.remove('iqe-a-md');
      if (mdNote) mdNote.hidden = !mdToggle.checked;
    });
    const done = () => { try { cloud.onLocalChange(); } catch (e) {} refreshRow(item, orig); };
    ae.querySelector('.iqe-save').addEventListener('click', () => {
      const q = (qField.innerHTML || '').trim();
      const a = (mdToggle?.checked ? renderMarkdown(aField.innerText || '') : (aField.innerHTML || '')).trim();
      const next = {};
      if (q && q !== String(orig.q).trim()) next.q = q;
      if (a && a !== baseA.trim()) next.a = a;
      saveOverride(mid, idx, next);
      done();
    });
    ae.querySelector('.iqe-cancel').addEventListener('click', () => refreshRow(item, orig));
    ae.querySelector('.iqe-reset').addEventListener('click', () => { saveOverride(mid, idx, null); done(); });
    ae.addEventListener('keydown', e => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); ae.querySelector('.iqe-save').click(); }
      else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); refreshRow(item, orig); }
    });
  }

  searchEl.addEventListener('input', () => { state.query = searchEl.value; apply(); });
  container.querySelector('.study-chips').addEventListener('click', e => {
    const chip = e.target.closest('.study-chip');
    if (!chip) return;
    state.level = chip.dataset.val;
    container.querySelectorAll('.study-chips .study-chip').forEach(c => {
      c.classList.toggle('active', c === chip);
      c.setAttribute('aria-pressed', String(c === chip));
    });
    apply();
  });
  const mustChip = container.querySelector('.iqh-must-chip');
  mustChip.addEventListener('click', () => {
    state.must = !state.must;
    mustChip.classList.toggle('active', state.must);
    mustChip.setAttribute('aria-pressed', String(state.must));
    apply();
  });
  container.querySelector('.study-select').addEventListener('change', e => { state.scope = e.target.value; apply(); });

  // Re-render when an edit lands from another device or a module tab, but never
  // while an editor is open here.
  let alive = true;
  const onRefresh = () => { if (alive && !resultsEl.querySelector('.iqe-editing')) apply(); };
  window.addEventListener('o9scs:cloud-refresh', onRefresh);

  // Draw the rows just after mount, as the Kafka Study Hub does (it renders once
  // its bank resolves). Anything the router runs over the page right after
  // mount() therefore never sees — or binds handlers to — these rows.
  resultsEl.innerHTML = `<div class="study-empty">Loading interview questions…</div>`;
  setTimeout(() => { if (alive) apply(); }, 0);
  return () => { alive = false; window.removeEventListener('o9scs:cloud-refresh', onRefresh); };
}
