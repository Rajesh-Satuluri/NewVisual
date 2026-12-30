#!/usr/bin/env node
/* validate-checks.mjs — structural check of every lesson's end-of-lesson
   question (`check`), plus the Phase-3 step types (`calc`, `myth`).

     node db-scale/tools/validate-checks.mjs [appDir] [--only slug,slug] [--require]

   appDir defaults to db-scale/ (pass data-modeling to check that course).

   --require  fail when a lesson has no `check` at all.
   Prints the distribution of correct-answer positions so answers don't all
   land on the same letter. */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const appArg = args.find((a, i) => !a.startsWith('--') && args[i - 1] !== '--only');
const dir = path.join(appArg ? path.resolve(appArg) : path.join(here, '..'), 'src', 'content');
const oi = args.indexOf('--only');
const only = oi >= 0 ? new Set(args[oi + 1].split(',')) : null;
const require = args.includes('--require');

// learn-cards.js imports h.js, which is DOM-free at import time; give it a stub
// document just in case a helper touches it.
globalThis.document = globalThis.document || { createElement: () => ({}), createElementNS: () => ({}), createTextNode: () => ({}) };

const problems = [];
const pos = [0, 0, 0, 0, 0, 0];
let n = 0;
const strip = s => String(s || '').replace(/<[^>]+>/g, '').trim();

for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.js') && f !== 'catalog.js')) {
  let mod;
  try { mod = await import(pathToFileURL(path.join(dir, f)).href); }
  catch (e) { problems.push(`${f}: cannot import — ${e.message}`); continue; }
  for (const L of Object.values(mod)) {
    if (!L || typeof L !== 'object' || !L.id || !Array.isArray(L.steps)) continue;
    if (only && !only.has(L.id)) continue;
    const qs = [];
    if (L.check) qs.push([L.check, 'check']);
    L.steps.forEach((st, i) => (st.quiz || []).forEach((q, k) => qs.push([q, `quiz ${i}.${k}`])));
    if (!L.check && require) problems.push(`${L.id}: no check`);
    for (const [c, label] of qs) {
      n++;
      const P = m => problems.push(`${L.id}: ${label} ${m}`);
      if (!strip(c.q) || strip(c.q).length < 25) P('question missing or too short');
      if (!Array.isArray(c.options) || c.options.length < 3 || c.options.length > 5) P('needs 3–5 options');
      else {
        c.options.forEach((o, k) => {
          if (!o || !strip(o.text)) P(`option ${k} has no text`);
          if (!o || !strip(o.why) || strip(o.why).length < 30) P(`option ${k} needs a real "why" (≥ 30 chars)`);
        });
        const texts = c.options.map(o => strip(o.text).toLowerCase());
        if (new Set(texts).size !== texts.length) P('duplicate options');
        const lens = texts.map(t => t.length), mx = Math.max(...lens);
        if (lens[c.answer] === mx && mx > 1.8 * Math.min(...lens.filter((_, k) => k !== c.answer))) P('correct option is conspicuously the longest');
      }
      if (!Number.isInteger(c.answer) || c.answer < 0 || c.answer >= (c.options || []).length) P('answer index out of range');
      else pos[c.answer]++;
      if (c.options && c.options[c.answer] && /^(not quite|wrong|no\b)/i.test(strip(c.options[c.answer].why))) P('the correct option’s "why" reads like a wrong answer');
    }
    L.steps.forEach((st, i) => {
      if (st.calc) {
        const k = st.calc;
        if (!Array.isArray(k.inputs) || !k.inputs.length) problems.push(`${L.id}/${i}: calc has no inputs`);
        if (!Array.isArray(k.outputs) || !k.outputs.length) problems.push(`${L.id}/${i}: calc has no outputs`);
        else {
          const v = {}; (k.inputs || []).forEach(x => { v[x.id] = x.value; });
          k.outputs.forEach((o, j) => {
            try { const r = o.value(v); if (typeof r === 'number' && !isFinite(r)) problems.push(`${L.id}/${i}: calc output ${j} is not finite at defaults`); }
            catch (e) { problems.push(`${L.id}/${i}: calc output ${j} throws: ${e.message}`); }
          });
          if (k.bars) try { k.bars.items(v); } catch (e) { problems.push(`${L.id}/${i}: calc bars throw: ${e.message}`); }
          if (k.note) try { k.note(v); } catch (e) { problems.push(`${L.id}/${i}: calc note throws: ${e.message}`); }
          // sweep each slider across its range: outputs must stay finite
          (k.inputs || []).filter(x => !x.options).forEach(x => {
            for (const t of [x.min, x.max]) {
              const w = { ...v, [x.id]: t };
              k.outputs.forEach((o, j) => { try { const r = o.value(w); if (typeof r === 'number' && !isFinite(r)) problems.push(`${L.id}/${i}: calc output ${j} not finite when ${x.id}=${t}`); } catch (e) { problems.push(`${L.id}/${i}: calc output ${j} throws when ${x.id}=${t}`); } });
            }
          });
        }
      }
      if (st.myth && (!strip(st.myth.wrong) || !strip(st.myth.right))) problems.push(`${L.id}/${i}: myth needs wrong + right`);
      if (!st.metrics && (st.chapter === 'numbers' || st.chapter === 'myth') && L.steps.some(x => x.metrics)) problems.push(`${L.id}/${i}: step has no metrics (copy the neighbouring step's)`);
    });
  }
}
problems.forEach(p => console.log('✗ ' + p));
console.log(`\n${n} checks · answer positions A–E: ${pos.slice(0, 5).join(' / ')} · ${problems.length} problems`);
process.exit(problems.length ? 1 : 0);
