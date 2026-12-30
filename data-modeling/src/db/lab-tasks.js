/* lab-tasks.js — hands-on exercises a step can carry (step.task: one task or
   an array). The learner does the work and the card checks it:

   sort   put each item in the right bucket (attributes → tables, FDs →
          partial / transitive, columns → fact / dimension …)
          { kind:'sort', title, prompt, buckets:[name…], items:[{ text, bucket:index, why }] }
   order  put steps in the right order (a safe migration, a pipeline …)
          { kind:'order', title, prompt, items:[{ text, why? }] }   ← authored in the correct order
   pick   choose every option that applies (several may be right)
          { kind:'pick', title, prompt, options:[{ text, ok:bool, why }] }
   sql    write a query; it runs in the browser (SQLite via sql.js) and its
          result is compared with the reference answer's
          { kind:'sql', title, prompt, setup:'CREATE…; INSERT…', tables?:[name…],
            starter?, solution, ordered?:bool, hints?:[html…], explain?:html }

   Results persist in the same store as lesson checks, under
   '<lesson>#task<step>.<i>'. */

import { h } from '../engine/h.js';
import { icon } from '../engine/icons.js';
import { loadChecks } from './learn-cards.js';
import { runSql, sameResult, diffHint } from '../engine/sql.js';

const CK = 'dm:checks';
function save(key, rec) { try { const all = loadChecks(); all[key] = rec; localStorage.setItem(CK, JSON.stringify(all)); } catch {} }
export const taskKey = (L, step, i) => `${L.id}#task${step}.${i}`;

/* a fixed shuffle (same every visit) that never leaves the list already solved */
function shuffled(n, seed) {
  const idx = [...Array(n).keys()];
  let s = seed || 7;
  const rnd = () => (s = (s * 9301 + 49297) % 233280) / 233280;
  for (let k = 0; k < 6; k++) {
    for (let i = n - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [idx[i], idx[j]] = [idx[j], idx[i]]; }
    if (n < 2 || idx.some((v, i) => v !== i)) break;
  }
  return idx;
}
const seedOf = str => [...str].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 100003, 11);

function feedback(ok, headline, body) {
  return h('div', [
    h('div.check__fb-head', [h('span.check__fb-ic', { html: icon(ok ? 'check' : 'alert') }), h('b', headline)]),
    body ? h('div.check__fb-t', { html: body }) : null,
  ]);
}

function shell(kind, t, prev, kids) {
  const label = { sort: 'Sort it', order: 'Put it in order', pick: 'Choose all that apply', sql: 'Write the SQL' }[kind];
  return h('section.check.task', { 'aria-label': label, 'data-kind': kind }, [
    h('div.check__head', [h('span.check__ic', { html: icon(kind === 'sql' ? 'database' : 'target') }),
      h('span.check__kicker', `Try it · ${label}`), t.title ? h('b.task__title', t.title) : null,
      prev && prev.ok ? h('span.check__done', [h('span', { html: icon('check') }), 'done']) : null]),
    t.prompt ? h('p.task__prompt', { html: t.prompt }) : null,
    ...kids,
  ]);
}

/* ── sort ── */
function renderSort(t, key, prev, onResult) {
  const picks = t.items.map(() => -1);
  const fb = h('div.check__fb', { 'aria-live': 'polite' });
  const rows = shuffled(t.items.length, seedOf(key)).map(i => {
    const it = t.items[i];
    const btns = t.buckets.map((b, k) => h('button.calc__seg-btn', { type: 'button', 'aria-pressed': 'false', onClick: () => choose(k) }, b));
    const why = h('div.task__why');
    const row = h('div.task__row', [h('div.task__item', { html: it.text }), h('div.calc__seg', btns), why]);
    function choose(k) {
      picks[i] = k;
      btns.forEach((b, j) => { b.classList.toggle('is-on', j === k); b.setAttribute('aria-pressed', String(j === k)); });
      row.classList.remove('is-right', 'is-wrong'); why.innerHTML = '';
    }
    return { row, i, why, choose };
  });
  function check(quiet) {
    if (picks.some(p => p < 0)) { fb.className = 'check__fb is-no'; fb.replaceChildren(feedback(false, 'Place every item first.')); return; }
    let right = 0;
    rows.forEach(r => {
      const ok = picks[r.i] === t.items[r.i].bucket;
      if (ok) right++;
      r.row.classList.toggle('is-right', ok); r.row.classList.toggle('is-wrong', !ok);
      r.why.innerHTML = ok ? '' : (t.items[r.i].why || `It belongs in <b>${t.buckets[t.items[r.i].bucket]}</b>.`);
    });
    const ok = right === t.items.length;
    fb.className = 'check__fb ' + (ok ? 'is-ok' : 'is-no');
    fb.replaceChildren(feedback(ok, ok ? `All ${right} placed correctly.` : `${right} of ${t.items.length} right — the red rows say why.`, ok ? t.explain : ''));
    if (!quiet) { save(key, { ok }); onResult && onResult(ok); }
  }
  const card = shell('sort', t, prev, [
    h('div.task__list', rows.map(r => r.row)),
    h('div.task__bar', [h('button.task__go', { type: 'button', onClick: () => check() }, 'Check')]),
    fb,
  ]);
  if (prev && prev.ok) { rows.forEach(r => r.choose(t.items[r.i].bucket)); check(true); }
  return card;
}

/* ── order ── */
function renderOrder(t, key, prev, onResult) {
  let order = shuffled(t.items.length, seedOf(key));
  const list = h('ol.task__list.task__list--order');
  const fb = h('div.check__fb', { 'aria-live': 'polite' });
  function draw(marks) {
    list.replaceChildren(...order.map((i, pos) => h('li.task__row' + (marks ? (marks[pos] ? '.is-right' : '.is-wrong') : ''), [
      h('span.task__num', String(pos + 1)),
      h('div.task__item', { html: t.items[i].text }),
      h('span.task__moves', [
        h('button.task__mv', { type: 'button', 'aria-label': 'Move up', disabled: pos === 0, onClick: () => move(pos, -1) }, '↑'),
        h('button.task__mv', { type: 'button', 'aria-label': 'Move down', disabled: pos === order.length - 1, onClick: () => move(pos, 1) }, '↓'),
      ]),
      marks && !marks[pos] && t.items[i].why ? h('div.task__why', { html: t.items[i].why }) : null,
    ])));
  }
  function move(pos, d) { const o = order.slice(); [o[pos], o[pos + d]] = [o[pos + d], o[pos]]; order = o; fb.className = 'check__fb'; fb.replaceChildren(); draw(); }
  function check(quiet) {
    const marks = order.map((i, pos) => i === pos);
    const right = marks.filter(Boolean).length, ok = right === order.length;
    draw(marks);
    fb.className = 'check__fb ' + (ok ? 'is-ok' : 'is-no');
    fb.replaceChildren(feedback(ok, ok ? 'Right order.' : `${right} of ${order.length} in the right place.`, ok ? t.explain : ''));
    if (!quiet) { save(key, { ok }); onResult && onResult(ok); }
  }
  draw();
  const card = shell('order', t, prev, [list, h('div.task__bar', [h('button.task__go', { type: 'button', onClick: () => check() }, 'Check')]), fb]);
  if (prev && prev.ok) { order = t.items.map((_, i) => i); check(true); }
  return card;
}

/* ── pick (multi-select) ── */
function renderPick(t, key, prev, onResult) {
  const on = t.options.map(() => false);
  const fb = h('div.check__fb', { 'aria-live': 'polite' });
  const btns = t.options.map((o, k) => {
    const b = h('button.check__opt', { type: 'button', 'aria-pressed': 'false', onClick: () => toggle(k) }, [
      h('span.check__key.task__box', ''), h('span.check__opt-t', { html: o.text })]);
    return b;
  });
  function toggle(k, v = !on[k]) {
    on[k] = v; btns[k].classList.toggle('is-picked', v); btns[k].setAttribute('aria-pressed', String(v));
    btns.forEach(b => b.classList.remove('is-right', 'is-wrong')); fb.className = 'check__fb'; fb.replaceChildren();
  }
  function check(quiet) {
    const wrong = [];
    t.options.forEach((o, k) => {
      const ok = on[k] === !!o.ok;
      btns[k].classList.toggle('is-right', ok && on[k]); btns[k].classList.toggle('is-wrong', !ok);
      if (!ok) wrong.push(o);
    });
    const ok = !wrong.length;
    fb.className = 'check__fb ' + (ok ? 'is-ok' : 'is-no');
    fb.replaceChildren(feedback(ok, ok ? 'Exactly right.' : `${wrong.length} choice${wrong.length === 1 ? '' : 's'} to fix.`,
      ok ? t.explain : wrong.map(o => `<p>${o.ok ? '<b>Missed:</b> ' : '<b>Not this one:</b> '}${o.text} — ${o.why || ''}</p>`).join('')));
    if (!quiet) { save(key, { ok }); onResult && onResult(ok); }
  }
  const card = shell('pick', t, prev, [h('div.check__opts', btns), h('div.task__bar', [h('button.task__go', { type: 'button', onClick: () => check() }, 'Check')]), fb]);
  if (prev && prev.ok) { t.options.forEach((o, k) => toggle(k, !!o.ok)); check(true); }
  return card;
}

/* ── sql ── */
function table(res, max = 30) {
  if (!res.cols.length) return h('div.task__empty', 'No rows.');
  const more = res.rows.length > max ? h('div.task__more', `… ${res.rows.length - max} more rows`) : null;
  return h('div.task__res', [h('table.task__table', [
    h('thead', [h('tr', res.cols.map(c => h('th', c)))]),
    h('tbody', res.rows.slice(0, max).map(r => h('tr', r.map(v => h('td', v == null ? 'NULL' : typeof v === 'number' && !Number.isInteger(v) ? String(Math.round(v * 1e4) / 1e4) : String(v)))))),
  ]), more]);
}

function renderSqlTask(t, key, prev, onResult) {
  const ed = h('textarea.task__sql', { spellcheck: 'false', rows: Math.min(12, Math.max(5, (t.starter || '').split('\n').length + 2)), 'aria-label': 'SQL query' });
  ed.value = (prev && prev.sql) || t.starter || '';
  const out = h('div.task__out');
  const fb = h('div.check__fb', { 'aria-live': 'polite' });
  let hintN = 0;
  const hintBox = h('div.task__hints');
  const schema = h('div.task__schema');
  ed.addEventListener('keydown', e => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); run(); }
    if (e.key === 'Tab') { e.preventDefault(); const s = ed.selectionStart; ed.setRangeText('  ', s, ed.selectionEnd, 'end'); }
    e.stopPropagation();               // keep lesson arrow-key shortcuts out of the editor
  });
  async function preview() {
    const names = t.tables || [];
    if (!names.length) return;
    try {
      const parts = [];
      for (const n of names) {
        const r = await runSql(t.setup, `SELECT * FROM ${n}`);
        parts.push(h('details.task__tbl', [h('summary', [h('code', n), h('span', ` ${r.rows.length} row${r.rows.length === 1 ? '' : 's'}`)]), table(r, 12)]));
      }
      schema.replaceChildren(h('div.task__schema-h', 'Tables (click to peek):'), ...parts);
    } catch (e) { schema.replaceChildren(h('div.task__err', e.message)); }
  }
  async function run(checkIt) {
    out.replaceChildren(h('div.task__empty', 'Running…'));
    let got;
    try { got = await runSql(t.setup, ed.value); }
    catch (e) { out.replaceChildren(h('div.task__err', e.message)); if (checkIt) { fb.className = 'check__fb is-no'; fb.replaceChildren(feedback(false, 'The query has an error.', 'Fix it and run again.')); } return; }
    out.replaceChildren(table(got));
    if (!checkIt) return;
    const want = await runSql(t.setup, t.solution);
    const ok = sameResult(got, want, t.ordered);
    fb.className = 'check__fb ' + (ok ? 'is-ok' : 'is-no');
    fb.replaceChildren(feedback(ok, ok ? 'Correct — your result matches the answer.' : 'Not yet.', ok ? (t.explain || '') : diffHint(got, want, t.ordered)));
    save(key, { ok: ok || !!(prev && prev.ok), sql: ed.value });
    if (ok) onResult && onResult(ok);
  }
  function hint() {
    const hs = t.hints || [];
    if (hintN < hs.length) { hintBox.appendChild(h('div.task__hint', { html: `<b>Hint ${hintN + 1}.</b> ${hs[hintN]}` })); hintN++; }
    if (hintN >= hs.length) hintBtn.disabled = true;
  }
  function reveal() {
    ed.value = t.solution.trim();
    hintBox.appendChild(h('div.task__hint', { html: '<b>Answer shown.</b> Run it, then try changing it to see what breaks.' }));
  }
  const hintBtn = h('button.task__ghost', { type: 'button', onClick: hint, disabled: !(t.hints && t.hints.length) }, 'Hint');
  const card = shell('sql', t, prev, [
    schema,
    ed,
    h('div.task__bar', [
      h('button.task__go', { type: 'button', onClick: () => run(true) }, 'Run & check'),
      h('button.task__ghost', { type: 'button', onClick: () => run(false) }, 'Run'),
      hintBtn,
      h('button.task__ghost', { type: 'button', onClick: reveal }, 'Show answer'),
      h('span.task__kbd', 'Ctrl/⌘ + Enter runs'),
    ]),
    hintBox, out, fb,
  ]);
  preview();
  return card;
}

const KINDS = { sort: renderSort, order: renderOrder, pick: renderPick, sql: renderSqlTask };

export function renderTasks(L, step, task, onResult) {
  const list = Array.isArray(task) ? task : [task];
  const all = loadChecks();
  return h('div.tasks', list.map((t, i) => {
    const key = taskKey(L, step, i), fn = KINDS[t.kind];
    return fn ? fn(t, key, all[key], onResult) : h('div.task__err', `Unknown task kind: ${t.kind}`);
  }));
}
