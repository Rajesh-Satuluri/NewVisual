// dp-review.js — the Demand Planning spaced-repetition deck.
//
// Cards are derived (never duplicated) from the DP quiz bank (question ->
// correct answer + explanation) and the DP glossary (term -> definition).
// Every card id carries a 'dp' prefix ('dpq:' quiz, 'dpg:' glossary) so it can
// never collide with a Supply card ('q:' / 'g:') even if both decks were ever
// merged into one store. States live under their own key 'o9scs-dp-srs-v1';
// the Supply key 'o9scs-srs-v1' is never read or written here.
//
// The scheduler (SM-2 variant) is generic and comes from data/review.js.
import { DP_QUIZ_BANK } from './dp-banks.js';
import { DP_TERMS } from '../modules/dp/glossary.js';
import { DP_MODULES, DP_GROUP_ORDER } from '../components/dp-curriculum.js';
import { schedule, partitionDeck, buildSession, nextDueLabel } from './review.js';

export { schedule, partitionDeck, buildSession, nextDueLabel };

export const DP_SRS_KEY = 'o9scs-dp-srs-v1';
export const DP_CARD_PREFIX = { quiz: 'dpq:', glossary: 'dpg:' };

const MOD = new Map(DP_MODULES.map(m => [m.id, m]));
export const labelOf = id => MOD.get(id)?.label || id;
export const groupOf = id => MOD.get(id)?.group || null;

const slug = s => String(s).toLowerCase().replace(/<[^>]*>/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'term';

// Build the deck. Both sources are parameters so tests can pass an empty or a
// synthetic glossary; by default the live banks are used. Works with 0 terms.
export function buildDpDeck(bank = DP_QUIZ_BANK, terms = DP_TERMS) {
  const cards = [];
  for (const [mid, qs] of Object.entries(bank || {})) {
    (qs || []).forEach((q, i) => {
      cards.push({
        id: `${DP_CARD_PREFIX.quiz}${mid}:${i}`,
        kind: 'quiz',
        tag: labelOf(mid),
        group: groupOf(mid),
        moduleId: mid,
        front: q.q,
        back: `<strong>${q.options[q.answer]}</strong><div class="rv-why">${q.explanation || ''}</div>`,
      });
    });
  }
  const used = new Map();
  (Array.isArray(terms) ? terms : []).forEach(t => {
    if (!t || !t.t) return;
    const base = `${DP_CARD_PREFIX.glossary}${slug(t.t)}`;
    const n = (used.get(base) || 0) + 1;
    used.set(base, n);
    cards.push({
      id: n === 1 ? base : `${base}~${n}`,     // a duplicate term still gets its own card
      kind: 'glossary',
      tag: t.c || 'Glossary',
      group: groupOf(t.m),
      moduleId: t.m || null,
      front: t.t,
      back: t.d || '',
    });
  });
  return cards;
}

// Filter by curriculum group ('all' or a DP_GROUP_ORDER name) and card kind.
export function filterDeck(deck, { group = 'all', kind = 'all' } = {}) {
  return deck.filter(c => (group === 'all' || c.group === group) && (kind === 'all' || c.kind === kind));
}

// Counts for the stats strip and the dashboard.
export function deckStatus(deck, states = {}, now = Date.now()) {
  const { due, fresh, later, learned } = partitionDeck(deck, states, now);
  let lapses = 0;
  for (const c of deck) lapses += states[c.id]?.lapses || 0;
  return { deck: deck.length, due: due.length, fresh: fresh.length, later: later.length, learned, lapses, nextDue: nextDueLabel(deck, states, now) };
}

// Per-group deck status (in curriculum order) — used for the group filter chips.
export function statusByGroup(deck, states = {}, now = Date.now()) {
  return DP_GROUP_ORDER.map(g => ({ group: g, ...deckStatus(deck.filter(c => c.group === g), states, now) }));
}

// Modules whose cards you keep forgetting: lapses summed per module.
export function lapsesByModule(deck, states = {}) {
  const out = {};
  for (const c of deck) {
    const l = states[c.id]?.lapses || 0;
    if (l && c.moduleId) out[c.moduleId] = (out[c.moduleId] || 0) + l;
  }
  return out;
}

// Only the DP key; the storage is injectable for tests.
export function readDpSrs(storage = globalThis.localStorage) {
  try {
    const raw = JSON.parse(storage?.getItem(DP_SRS_KEY) || '{}');
    return raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  } catch (e) { return {}; }
}
export function writeDpSrs(states, storage = globalThis.localStorage) {
  try { storage?.setItem(DP_SRS_KEY, JSON.stringify(states)); } catch (e) {}
  try { window.dispatchEvent(new CustomEvent('o9scs:progress')); } catch (e) {}
}
