/* learn-cards.js — the "explain it better" cards a lesson step can carry,
   beside its animated scene:

   calc   "See it in numbers": live sliders → computed figures and a bar
          comparison, so the learner can push a parameter and watch the
          consequence (fanout → tree height, hit rate → average latency…).
   myth   "Common misconception": the wrong mental model, struck out, next to
          the right one and why.
   check  "Check yourself": one question at the end of a lesson with real
          feedback for every option. Results persist (localStorage).

   All three are plain data on the step / lesson (see content/*.js). */

import { h } from '../engine/h.js';
import { icon } from '../engine/icons.js';

/* ── number formatting helpers lessons can reuse ─────────────────────────── */
export const fmt = {
  int: n => Math.round(n).toLocaleString('en-US'),
  dec: (n, d = 1) => Number(n).toLocaleString('en-US', { maximumFractionDigits: d, minimumFractionDigits: 0 }),
  pct: (n, d = 1) => `${Number(n * 100).toLocaleString('en-US', { maximumFractionDigits: d })}%`,
  /* a duration given in milliseconds, in the most readable unit */
  time: ms => {
    if (!isFinite(ms)) return '∞';
    if (ms < 0.001) return `${fmt.dec(ms * 1e6, 0)} ns`;
    if (ms < 1) return `${fmt.dec(ms * 1000, ms < 0.01 ? 1 : 0)} µs`;
    if (ms < 1000) return `${fmt.dec(ms, ms < 10 ? 2 : ms < 100 ? 1 : 0)} ms`;
    if (ms < 60000) return `${fmt.dec(ms / 1000, 1)} s`;
    if (ms < 3600000) return `${fmt.dec(ms / 60000, 1)} min`;
    if (ms < 86400000) return `${fmt.dec(ms / 3600000, 1)} h`;
    return `${fmt.dec(ms / 86400000, 1)} days`;
  },
  /* a byte count, binary units */
  bytes: b => {
    const u = ['B', 'KB', 'MB', 'GB', 'TB', 'PB']; let i = 0;
    while (Math.abs(b) >= 1024 && i < u.length - 1) { b /= 1024; i++; }
    return `${fmt.dec(b, b < 10 && i ? 1 : 0)} ${u[i]}`;
  },
  /* large counts: 1.2 M, 3.4 B */
  big: n => {
    const a = Math.abs(n);
    if (a >= 1e12) return `${fmt.dec(n / 1e12, 1)} T`;
    if (a >= 1e9) return `${fmt.dec(n / 1e9, 1)} B`;
    if (a >= 1e6) return `${fmt.dec(n / 1e6, 1)} M`;
    if (a >= 1e4) return `${fmt.dec(n / 1e3, 0)} K`;
    return fmt.int(n);
  },
};

/* ── calc ─────────────────────────────────────────────────────────────────
   calc: {
     title, intro?,
     inputs: [{ id, label, min, max, step?, value, unit?, log?, fmt? , options? }],
       // log: slider moves in log10 space (for 1 → 1,000,000 ranges)
       // options: [{ label, value }] renders a segmented choice instead of a slider
     outputs: [{ label, value: v => number|string, fmt?: n => string, tone?: v => 'good'|'bad'|'warn'|null, hint? }],
     bars?: { title?, log?, unit?, items: v => [{ label, value, tone?, note? }], fmt? },
     note?: v => string (html)        // one live sentence interpreting the numbers
   }                                                                          */
export function renderCalc(spec) {
  const vals = {};
  spec.inputs.forEach(i => { vals[i.id] = i.value; });
  const fmtIn = (i, v) => {
    if (i.options) { const o = i.options.find(x => x.value === v); return o ? o.label : String(v); }
    return (i.fmt ? i.fmt(v) : (Number.isInteger(v) ? fmt.int(v) : fmt.dec(v, 2))) + (i.unit ? ` ${i.unit}` : '');
  };
  const toSlider = (i, v) => i.log ? Math.log10(v) : v;
  const fromSlider = (i, s) => {
    if (!i.log) return +s;
    const v = Math.pow(10, +s);
    const st = i.step || 1;
    return Math.max(i.min, Math.min(i.max, Math.round(v / st) * st));
  };

  const outEls = [], inEls = {};
  const barsHost = spec.bars ? h('div.calc__bars') : null;
  const noteEl = spec.note ? h('p.calc__note') : null;

  function update() {
    for (const i of spec.inputs) if (inEls[i.id]) inEls[i.id].textContent = fmtIn(i, vals[i.id]);
    spec.outputs.forEach((o, k) => {
      let v; try { v = o.value(vals); } catch { v = NaN; }
      const t = typeof v === 'string' ? v : (o.fmt ? o.fmt(v) : (isFinite(v) ? fmt.dec(v, 2) : '—'));
      const el = outEls[k];
      if (el.val.textContent !== t) {
        el.val.textContent = t;
        el.box.classList.remove('is-tick'); void el.box.offsetWidth; el.box.classList.add('is-tick');
      }
      const tone = o.tone ? o.tone(vals, v) : null;
      el.box.className = 'calc__out' + (tone ? ' is-' + tone : '') + (el.box.classList.contains('is-tick') ? ' is-tick' : '');
    });
    if (barsHost) {
      const items = spec.bars.items(vals);
      const max = Math.max(...items.map(x => x.value), 1e-12);
      const lo = spec.bars.log ? Math.min(...items.map(x => x.value).filter(x => x > 0)) : 0;
      const pos = v => spec.bars.log
        ? (v <= 0 ? 0 : Math.max(0.02, (Math.log10(v) - Math.log10(lo) + 0.3) / (Math.log10(max) - Math.log10(lo) + 0.3)))
        : Math.max(0.01, v / max);
      barsHost.innerHTML = '';
      if (spec.bars.title) barsHost.appendChild(h('div.calc__bars-title', spec.bars.title));
      items.forEach(it => {
        const f = spec.bars.fmt ? spec.bars.fmt(it.value) : fmt.dec(it.value, 2);
        barsHost.appendChild(h('div.calc__bar' + (it.tone ? '.is-' + it.tone : ''), [
          h('span.calc__bar-lbl', it.label),
          h('span.calc__bar-track', [h('span.calc__bar-fill', { style: { width: (pos(it.value) * 100).toFixed(1) + '%' } })]),
          h('span.calc__bar-val', f + (it.note ? ` · ${it.note}` : '')),
        ]));
      });
      if (spec.bars.log) barsHost.appendChild(h('div.calc__bars-foot', 'log scale: each step right is ×10'));
    }
    if (noteEl) { try { noteEl.innerHTML = spec.note(vals); } catch { noteEl.textContent = ''; } }
  }

  const inputs = spec.inputs.map(i => {
    const valEl = h('span.calc__in-val');
    inEls[i.id] = valEl;
    let control;
    if (i.options) {
      control = h('div.calc__seg', { role: 'radiogroup', 'aria-label': i.label }, i.options.map(o =>
        h('button.calc__seg-btn' + (o.value === vals[i.id] ? '.is-on' : ''), {
          role: 'radio', 'aria-checked': String(o.value === vals[i.id]),
          onClick: e => {
            vals[i.id] = o.value;
            [...e.currentTarget.parentNode.children].forEach(b => { b.classList.toggle('is-on', b === e.currentTarget); b.setAttribute('aria-checked', String(b === e.currentTarget)); });
            update();
          } }, o.label)));
    } else {
      control = h('input.calc__range', {
        type: 'range', 'aria-label': i.label,
        min: String(toSlider(i, i.min)), max: String(toSlider(i, i.max)),
        step: i.log ? 'any' : String(i.step || 1), value: String(toSlider(i, i.value)),
        onInput: e => { vals[i.id] = fromSlider(i, e.target.value); update(); },
      });
    }
    return h('label.calc__in', [h('span.calc__in-head', [h('span.calc__in-lbl', i.label), valEl]), control]);
  });

  const outputs = spec.outputs.map(o => {
    const val = h('span.calc__out-val'), box = h('div.calc__out', [h('span.calc__out-lbl', o.label), val, o.hint ? h('span.calc__out-hint', o.hint) : null]);
    outEls.push({ val, box });
    return box;
  });

  const card = h('section.calc', { 'aria-label': spec.title || 'See it in numbers' }, [
    h('div.calc__head', [h('span.calc__ic', { html: icon('sliders') }), h('span.calc__kicker', 'See it in numbers'), h('span.calc__title', spec.title || '')]),
    spec.intro ? h('p.calc__intro', { html: spec.intro }) : null,
    h('div.calc__grid', [h('div.calc__ins', inputs), h('div.calc__outs', outputs)]),
    barsHost, noteEl,
  ]);
  update();
  return card;
}

/* ── myth ─────────────────────────────────────────────────────────────────
   myth: { wrong, right, why? }  (html strings)                                */
export function renderMyth(m) {
  return h('div.myth', [
    h('div.myth__row.myth__row--wrong', [
      h('span.myth__badge', 'Myth'),
      h('span.myth__text', { html: m.wrong }),
    ]),
    h('div.myth__row.myth__row--right', [
      h('span.myth__badge', 'Reality'),
      h('span.myth__text', { html: m.right }),
    ]),
    m.why ? h('div.myth__why', { html: m.why }) : null,
  ]);
}

/* ── check ────────────────────────────────────────────────────────────────
   lesson.check: { q, options: [{ text, why }], answer: index }
   Results persist under localStorage 'dm:checks' → { slug: { ok, pick } }. */
const CK = 'dm:checks';
export function loadChecks() { try { return JSON.parse(localStorage.getItem(CK) || '{}') || {}; } catch { return {}; } }
function saveCheck(slug, rec) { try { const all = loadChecks(); all[slug] = rec; localStorage.setItem(CK, JSON.stringify(all)); } catch {} }

export function renderCheck(L, onResult, c = L.check, key = L.id, kicker = 'Check yourself') {
  const prev = loadChecks()[key];
  const fb = h('div.check__fb', { 'aria-live': 'polite' });
  const opts = c.options.map((o, k) => h('button.check__opt', { onClick: () => pick(k) }, [
    h('span.check__key', String.fromCharCode(65 + k)),
    h('span.check__opt-t', { html: o.text }),
  ]));
  function pick(k, quiet) {
    const ok = k === c.answer;
    opts.forEach((b, j) => {
      b.classList.toggle('is-picked', j === k);
      b.classList.remove('is-right');   // a wrong pick doesn't reveal the answer: try again
      b.classList.toggle('is-wrong', !ok && j === k);
    });
    if (ok) opts[k].classList.add('is-right');
    fb.className = 'check__fb ' + (ok ? 'is-ok' : 'is-no');
    fb.innerHTML = '';
    fb.appendChild(h('div.check__fb-head', [h('span.check__fb-ic', { html: icon(ok ? 'check' : 'alert') }), h('b', ok ? 'Correct.' : 'Not quite.')]));
    fb.appendChild(h('div.check__fb-t', { html: c.options[k].why || '' }));
    if (!ok) fb.appendChild(h('button.check__retry', { onClick: () => { opts.forEach(b => b.classList.remove('is-picked', 'is-right', 'is-wrong')); fb.className = 'check__fb'; fb.innerHTML = ''; } }, 'Try again'));
    if (!quiet) { saveCheck(key, { ok, pick: k }); onResult && onResult(ok); }
  }
  const card = h('section.check', { 'aria-label': 'Check yourself' }, [
    h('div.check__head', [h('span.check__ic', { html: icon('target') }), h('span.check__kicker', kicker),
      prev && prev.ok ? h('span.check__done', [h('span', { html: icon('check') }), 'passed']) : null]),
    h('p.check__q', { html: c.q }),
    h('div.check__opts', opts),
    fb,
  ]);
  if (prev && prev.ok && prev.pick === c.answer) pick(c.answer, true);
  return card;
}

/* ── quiz ─────────────────────────────────────────────────────────────────
   step.quiz: [{ q, options: [{ text, why }], answer }] — several scored
   questions on one step (the course quiz, interview drills). Each question
   persists under '<lesson>#<step>.<i>' in the same store as lesson checks,
   and a running score heads the set. */
export function quizKey(L, step, i) { return `${L.id}#${step}.${i}`; }
export function renderQuiz(L, step, list, onResult) {
  const score = h('span.quiz__score');
  const update = () => {
    const all = loadChecks();
    const right = list.filter((_, i) => all[quizKey(L, step, i)] && all[quizKey(L, step, i)].ok).length;
    score.textContent = `${right} / ${list.length} correct`;
  };
  const cards = list.map((c, i) => renderCheck(L, ok => { update(); onResult && onResult(ok); }, c, quizKey(L, step, i), `Question ${i + 1} of ${list.length}`));
  update();
  return h('section.quiz', { 'aria-label': 'Quiz' }, [
    h('div.quiz__head', [h('span.check__ic', { html: icon('target') }), h('b', 'Practice set'), score]),
    ...cards,
  ]);
}
