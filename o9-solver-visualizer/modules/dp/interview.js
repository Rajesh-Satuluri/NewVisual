// interview.js — DP "Interview Q&A": every Demand Planning interview question
// in one searchable, editable list. Same UI and UX as the Kafka tool's Study
// Hub (components/iq-hub.js). All content is imported live from
// data/dp-interview-bank.js (each DP module's own IQ export + the
// cross-module set) — this page retypes nothing.
import { DP_INTERVIEW, DP_GROUPS, DP_QUESTION_COUNT, DP_ALL_QUESTIONS } from '../../data/dp-interview-bank.js';
import { DP_MODULES } from '../../components/dp-curriculum.js';
import { DP_QUIZ_BANK } from '../../data/dp-banks.js';
import { CROSS_ID } from '../../data/dp/iq-cross.js';
import { mountIQHub, levelOf } from '../../components/iq-hub.js';
import { ratedLevel } from '../../data/iq-levels.js';
import { isMust } from '../../data/iq-must.js';

const LABEL = Object.fromEntries(DP_MODULES.map(m => [m.id, m.label]));
const pad = n => String(n).padStart(2, '0');

/** Pure filter (tested): group / module / free text. */
export function filterQuestions(questions, { group = 'all', moduleId = 'all', text = '' } = {}) {
  const t = String(text || '').trim().toLowerCase();
  return questions.filter(x =>
    (group === 'all' || x.group === group) &&
    (moduleId === 'all' || x.moduleId === moduleId) &&
    (!t || (x.q + ' ' + x.label + ' ' + x.tip + ' ' + x.a.replace(/<[^>]+>/g, ' ')).toLowerCase().includes(t)));
}

/** Hub rows for the DP bank (exported for tests). Levels come from data/iq-levels.js. */
export function dpRows() {
  const order = Object.fromEntries(DP_MODULES.map((m, i) => [m.id, i]));
  const byId = Object.fromEntries(DP_MODULES.map(m => [m.id, m]));
  return DP_INTERVIEW.flatMap(e => e.questions.map((qq, idx) => {
    const cross = e.moduleId === CROSS_ID;
    const m = byId[e.moduleId];
    return {
      moduleId: e.moduleId, idx, srcHref: cross ? null : e.moduleId, tabless: cross,
      num: cross ? `X${pad(idx + 1)}` : `D${pad(order[e.moduleId] + 1)}`,
      moduleTitle: e.label, icon: cross ? '🔗' : (m.icon || '📘'), group: e.group,
      level: ratedLevel(e.moduleId, idx) || (cross ? 'hard' : levelOf(m.level)), must: isMust(e.moduleId, idx), order: cross ? DP_MODULES.length : order[e.moduleId],
      q: qq.q, a: qq.a, md: qq.md, tip: qq.tip,
      links: cross ? (qq.links || []) : [],
    };
  }));
}

export function mount(container) {
  const rows = dpRows();
  const modules = DP_INTERVIEW.map(e => ({ id: e.moduleId, label: e.label, group: e.group, num: rows.find(r => r.moduleId === e.moduleId).num.replace(/^X\d+$/, 'X') }));
  const quizCount = Object.values(DP_QUIZ_BANK).reduce((n, a) => n + a.length, 0);
  const covered = DP_INTERVIEW.filter(e => e.moduleId !== CROSS_ID).length;
  return mountIQHub(container, {
    tag: '★ · Practice · Demand Planning',
    title: 'Interview Q&amp;A',
    subtitle: `Every Demand Planning interview question in the course in one place — filter by level, module or keyword. Pulled straight from all ${covered} modules, plus cross-module questions interviewers love; each question has its own easy / medium / hard rating, and ★ Must learn marks the ones most likely to come up. Press ✎ to rewrite any question or answer in your own words.`,
    rows, groups: DP_GROUPS, modules,
    stats: [
      { val: DP_QUESTION_COUNT, label: 'Interview Q&amp;As' },
      { val: `${covered}/${DP_MODULES.length}`, label: 'Modules covered' },
      { val: quizCount, label: 'Quiz questions' },
    ],
    linkLabel: id => LABEL[id] || id,
    extraControls: `<a class="study-chip" href="#dp-mock-interview" style="text-decoration:none">🎤 Mock interview</a>`,
  });
}

// Kept for callers that list the flat bank.
export { DP_ALL_QUESTIONS };
