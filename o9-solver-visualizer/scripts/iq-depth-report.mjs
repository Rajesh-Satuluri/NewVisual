#!/usr/bin/env node
// iq-depth-report.mjs — report which interview answers follow IQ-STANDARD.md.
// Structure only, never length. Blocking: exits 1 if any answer or module
// fails a check, so CI (.github/workflows/o9-check.yml) stops the build.
//   node scripts/iq-depth-report.mjs            → summary + modules still to do
//   node scripts/iq-depth-report.mjs --all      → every answer's result
import { pathToFileURL } from 'node:url';
import path from 'node:path';

globalThis.window ??= globalThis;
globalThis.document ??= { addEventListener() {}, querySelector() { return null; }, createElement() { return { style: {} }; } };
globalThis.localStorage ??= { getItem() { return null; }, setItem() {}, removeItem() {} };

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const imp = p => import(pathToFileURL(path.join(root, p)).href);
const { ALL_QUESTIONS } = await imp('data/interview-bank.js');
const { DP_ALL_QUESTIONS } = await imp('data/dp-interview-bank.js');

export const CHECKS = {
  'direct answer first': a => /^\s*<p><strong>[^]+?<\/strong>/.test(a),
  // labelled points, or a table — never padding added just to pass this check
  'structured points (labelled list or table)': a => (a.match(/<li><strong>(?:(?!<\/strong>).){2,90}:<\/strong>/g) || []).length >= 2 || /<table>/.test(a),
  'no verbatim source quotes': a => !/<em>"[^"]{40,}"<\/em>/.test(a),
};
const MODULE_CHECKS = {
  'has a worked example': qs => qs.some(q => /<strong>Example\b/.test(q.a)),
};

const all = process.argv.includes('--all');
let okAll = 0, total = 0, failedModules = 0;
for (const [side, list] of [['Supply', ALL_QUESTIONS], ['Demand', DP_ALL_QUESTIONS]]) {
  const mods = new Map();
  for (const q of list) (mods.get(q.moduleId) ?? mods.set(q.moduleId, []).get(q.moduleId)).push(q);
  let done = 0; const todo = [];
  for (const [mid, qs] of mods) {
    const fails = [];
    qs.forEach((q, i) => {
      const f = Object.entries(CHECKS).filter(([, fn]) => !fn(q.a)).map(([n]) => n);
      total++; if (!f.length) okAll++;
      if (f.length) fails.push(`Q${i + 1}: ${f.join(', ')}`);
      if (all) console.log(`${f.length ? '✗' : '✓'} ${mid} Q${i + 1}${f.length ? ' — ' + f.join(', ') : ''}`);
    });
    for (const [n, fn] of Object.entries(MODULE_CHECKS)) if (!fn(qs)) fails.push(n);
    if (fails.length) failedModules++;
    if (fails.length) todo.push(`${mid} (${fails.length === qs.length + 1 ? 'not started' : fails.join('; ')})`); else done++;
  }
  console.log(`\n${side}: ${done}/${mods.size} modules follow the standard`);
  if (!all && todo.length) console.log('  still to do: ' + todo.slice(0, 12).join(', ') + (todo.length > 12 ? `, … ${todo.length - 12} more` : ''));
}
console.log(`\nAnswers following the standard: ${okAll}/${total}`);
if (okAll !== total || failedModules) {
  console.error(`\n✗ ${total - okAll} answer(s) and ${failedModules} module(s) break IQ-STANDARD.md — run with --all to see which.`);
  process.exit(1);
}
