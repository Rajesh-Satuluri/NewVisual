export function createModuleShell({ tag, title, subtitle, tabs }) {
  return `
    <div class="module-page">
      <div class="module-hero">
        <div class="module-tag">${tag}</div>
        <h1 class="module-title">${title}</h1>
        <p class="module-subtitle">${subtitle}</p>
      </div>
      <div class="module-tabs" role="tablist" aria-label="Module sections">
        ${tabs.map((t, i) => `
          <button class="tab-btn ${i === 0 ? 'active' : ''}" data-tab="${t.id}" role="tab"
            id="tabbtn-${t.id}" aria-controls="tab-${t.id}" aria-selected="${i === 0 ? 'true' : 'false'}"
            tabindex="${i === 0 ? '0' : '-1'}">${t.label}</button>
        `).join('')}
      </div>
      ${tabs.map((t, i) => `
        <div class="tab-content ${i === 0 ? 'active' : ''}" id="tab-${t.id}" role="tabpanel"
          aria-labelledby="tabbtn-${t.id}" tabindex="0" ${i === 0 ? '' : 'hidden'}>
          ${t.content || ''}
        </div>
      `).join('')}
    </div>
  `;
}

export function initTabs(container) {
  const groups = new Map();
  // Group tab buttons by their tablist so multiple tab sets on a page are independent.
  container.querySelectorAll('.module-tabs[role="tablist"]').forEach(list => {
    groups.set(list, [...list.querySelectorAll('.tab-btn')]);
  });
  // Fallback for any legacy markup without an explicit tablist.
  if (groups.size === 0) {
    const btns = [...container.querySelectorAll('.tab-btn')];
    if (btns.length) groups.set(container, btns);
  }

  const activate = (btns, btn, focus) => {
    btns.forEach(b => {
      const on = b === btn;
      b.classList.toggle('active', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
      b.tabIndex = on ? 0 : -1;
      const panel = container.querySelector(`#tab-${b.dataset.tab}`);
      if (panel) { panel.classList.toggle('active', on); panel.hidden = !on; }
    });
    if (focus) btn.focus();
  };

  groups.forEach(btns => {
    btns.forEach((btn, i) => {
      btn.addEventListener('click', () => activate(btns, btn));
      btn.addEventListener('keydown', e => {
        let next = null;
        if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = btns[(i + 1) % btns.length];
        else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = btns[(i - 1 + btns.length) % btns.length];
        else if (e.key === 'Home') next = btns[0];
        else if (e.key === 'End') next = btns[btns.length - 1];
        if (next) { e.preventDefault(); activate(btns, next, true); }
      });
    });
  });
}

import { renderMarkdown } from './md.js';

// An answer is HTML by default. Opt into Markdown rendering with `md: true`
// on the question object (used for answers authored or pasted as Markdown).
export function renderAnswer(q) {
  return q && q.md ? renderMarkdown(q.a) : (q ? q.a : '');
}

export function createIQSection(questions) {
  return `
    <div class="section-header">
      <div class="section-title">Interview Questions</div>
      <div class="section-desc">Model answers with a one-line tip to say out loud. Press ✎ to edit any question or answer in your own words.</div>
    </div>
    <div class="iq-list">
      ${questions.map((q, i) => `
        <div class="iq-item">
          <div class="iq-question">
            <span class="q-num">Q${String(i+1).padStart(2,'0')}</span>
            <span style="flex:1" role="button" tabindex="0" aria-expanded="false" aria-controls="iqa-${i}">${q.q}</span>
            <span class="q-chevron" aria-hidden="true">▼</span>
          </div>
          <div class="iq-answer-wrap">
            <div class="iq-answer" id="iqa-${i}">
              ${renderAnswer(q)}
              ${q.tip ? `<div class="tip">💡 <strong>Interview tip:</strong> ${q.tip}</div>` : ''}
            </div>
          </div>
        </div>
      `).join('')}
    </div>
  `;
}

export function initIQ(container) {
  // Multi-open accordion: each question toggles independently and opening one
  // never collapses another. The old single-open behaviour collapsed the open
  // item above the one just clicked, which yanked the clicked header upward (the
  // answer looked like it "opened upward") — worst at the top of the list, where
  // there is no scroll room to absorb the shift. Toggling in place means the
  // answer always expands straight down. Matches the Study Hub's behaviour.
  const toggle = q => {
    const item = q.closest('.iq-item');
    const nowOpen = item.classList.toggle('open');
    item.querySelector('[role="button"]')?.setAttribute('aria-expanded', nowOpen ? 'true' : 'false');
  };
  container.querySelectorAll('.iq-answer pre').forEach(p => p.setAttribute('tabindex', '0'));
  // Skip rows that manage their own toggle (the Interview Q&A hub) and rows
  // already bound — a second handler would open and instantly re-close them.
  container.querySelectorAll('.iq-question:not([data-own-toggle]):not([data-iq-bound])').forEach(q => {
    q.dataset.iqBound = '1';
    q.addEventListener('click', e => { if (!e.target.closest('.iqe-tools')) toggle(q); });
    q.addEventListener('keydown', e => {
      if (e.target.getAttribute('role') !== 'button') return;
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(q); }
    });
  });
}
