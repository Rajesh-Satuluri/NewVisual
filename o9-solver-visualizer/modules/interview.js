// interview.js — Supply "Interview Q&A": every interview question across the
// Supply curriculum in one searchable, editable list. Same UI and UX as the
// Kafka tool's Study Hub (components/iq-hub.js). All content is imported live
// from data/interview-bank.js (each module's own IQ export) — nothing retyped.
import { MODULES } from '../components/nav.js';
import { INTERVIEW, GROUPS, QUESTION_COUNT } from '../data/interview-bank.js';
import { QUIZ_BANK } from '../data/quiz-bank.js';
import { mountIQHub, levelOf } from '../components/iq-hub.js';
import { ratedLevel } from '../data/iq-levels.js';
import { isMust } from '../data/iq-must.js';

const pad = n => String(n).padStart(2, '0');

/** Hub rows for the Supply bank (exported for tests). */
export function supplyRows() {
  const order = Object.fromEntries(MODULES.map((m, i) => [m.id, i]));
  const byId = Object.fromEntries(MODULES.map(m => [m.id, m]));
  return INTERVIEW.flatMap(e => e.questions.map((qq, idx) => {
    const m = byId[e.moduleId];
    return {
      moduleId: e.moduleId, idx, srcHref: e.moduleId,
      num: `M${pad(order[e.moduleId] + 1)}`,
      moduleTitle: e.label, icon: m.icon || '📘', group: e.group,
      level: ratedLevel(e.moduleId, idx) || levelOf(m.level), must: isMust(e.moduleId, idx), order: order[e.moduleId],
      q: qq.q, a: qq.a, md: qq.md, tip: qq.tip,
    };
  }));
}

export function mount(container) {
  const rows = supplyRows();
  const modules = INTERVIEW.map(e => ({ id: e.moduleId, label: e.label, group: e.group, num: rows.find(r => r.moduleId === e.moduleId).num }));
  const quizCount = Object.values(QUIZ_BANK).reduce((n, a) => n + a.length, 0);
  return mountIQHub(container, {
    tag: '★ · Practice · Supply Chain Solver',
    title: 'Interview Q&amp;A',
    subtitle: `Every Supply interview question in the course in one place — filter by level, module or keyword. Pulled straight from all ${INTERVIEW.length} modules; each question has its own easy / medium / hard rating, and ★ Must learn marks the ones most likely to come up. Press ✎ to rewrite any question or answer in your own words.`,
    rows, groups: GROUPS, modules,
    stats: [
      { val: QUESTION_COUNT, label: 'Interview Q&amp;As' },
      { val: `${INTERVIEW.length}/${MODULES.filter(m => m.group).length}`, label: 'Modules covered' },
      { val: quizCount, label: 'Quiz questions' },
    ],
    extraControls: `<a class="study-chip" href="#mock-interview" style="text-decoration:none">🎤 Mock interview</a>`,
  });
}
