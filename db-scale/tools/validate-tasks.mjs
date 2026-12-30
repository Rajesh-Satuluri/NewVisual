#!/usr/bin/env node
/* validate-tasks.mjs — checks every hands-on lab task (step.task) in a course.

   node db-scale/tools/validate-tasks.mjs <appDir> [--only slug,slug]

   sort   ≥2 buckets, ≥3 items, every item's bucket exists, every item has a why
   order  ≥3 items
   pick   ≥3 options, at least one right and one wrong, every option has a why
   sql    setup runs; the solution runs and returns rows; listed tables exist;
          the starter (if any) does NOT already produce the answer; ≥1 hint
   SQL runs on the vendored sql.js (<appDir>/vendor), the same engine the
   browser uses. Exit code 1 if anything is wrong. */

import fs from 'fs';
import path from 'path';
import { pathToFileURL } from 'url';
import { createRequire } from 'module';

const appDir = path.resolve(process.argv[2] || '.');
const onlyArg = process.argv.indexOf('--only');
const only = onlyArg > 0 ? new Set(process.argv[onlyArg + 1].split(',')) : null;

const require = createRequire(import.meta.url);
const initSqlJs = require(path.join(appDir, 'vendor', 'sql-wasm.js'));
const SQL = await initSqlJs({ locateFile: f => path.join(appDir, 'vendor', f) });

function run(setup, q) {
  const db = new SQL.Database();
  try { if (setup) db.exec(setup); const r = db.exec(q); const last = r[r.length - 1]; return last ? { cols: last.columns, rows: last.values } : { cols: [], rows: [] }; }
  finally { db.close(); }
}
const norm = r => r.map(v => typeof v === 'number' ? String(Math.round(v * 1e4) / 1e4) : v == null ? '∅' : String(v)).join('\u0001');
function same(a, b, ordered) {
  if (a.cols.length !== b.cols.length || a.rows.length !== b.rows.length) return false;
  const A = a.rows.map(norm), B = b.rows.map(norm); if (!ordered) { A.sort(); B.sort(); }
  return A.every((x, i) => x === B[i]);
}

const dir = path.join(appDir, 'src', 'content');
let tasks = 0, problems = 0; const kinds = {};
const bad = (where, msg) => { problems++; console.log(`✗ ${where}: ${msg}`); };

for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.js')).sort()) {
  const slug = f.replace(/\.js$/, '');
  if (only && !only.has(slug)) continue;
  const src = fs.readFileSync(path.join(dir, f), 'utf8');
  if (!/\btask\s*:/.test(src)) continue;
  const mod = await import(pathToFileURL(path.join(dir, f)).href);
  const L = Object.values(mod).find(v => v && Array.isArray(v.steps));
  if (!L) continue;
  L.steps.forEach((st, si) => {
    if (!st.task) return;
    (Array.isArray(st.task) ? st.task : [st.task]).forEach((t, ti) => {
      tasks++; kinds[t.kind] = (kinds[t.kind] || 0) + 1;
      const w = `${slug} step ${si} task ${ti} (${t.kind})`;
      if (!t.prompt) bad(w, 'no prompt');
      if (t.kind === 'sort') {
        if (!(t.buckets && t.buckets.length >= 2)) bad(w, 'needs ≥2 buckets');
        if (!(t.items && t.items.length >= 3)) bad(w, 'needs ≥3 items');
        (t.items || []).forEach((it, i) => {
          if (!(it.bucket >= 0 && it.bucket < (t.buckets || []).length)) bad(w, `item ${i} bucket out of range`);
          if (!it.why) bad(w, `item ${i} has no why`);
        });
      } else if (t.kind === 'order') {
        if (!(t.items && t.items.length >= 3)) bad(w, 'needs ≥3 items');
      } else if (t.kind === 'pick') {
        const o = t.options || [];
        if (o.length < 3) bad(w, 'needs ≥3 options');
        if (!o.some(x => x.ok) || !o.some(x => !x.ok)) bad(w, 'needs at least one right and one wrong option');
        o.forEach((x, i) => { if (!x.why) bad(w, `option ${i} has no why`); });
      } else if (t.kind === 'sql') {
        let want;
        try { run(t.setup, 'SELECT 1'); } catch (e) { bad(w, 'setup fails: ' + e.message); return; }
        try { want = run(t.setup, t.solution); } catch (e) { bad(w, 'solution fails: ' + e.message); return; }
        if (!want.rows.length) bad(w, 'solution returns no rows');
        for (const n of t.tables || []) { try { run(t.setup, `SELECT * FROM ${n}`); } catch (e) { bad(w, `table ${n}: ${e.message}`); } }
        if (t.starter) { try { if (same(run(t.setup, t.starter), want, t.ordered)) bad(w, 'starter already gives the answer'); } catch {} }
        if (!(t.hints && t.hints.length)) bad(w, 'no hints');
      } else bad(w, 'unknown kind');
    });
  });
}
console.log(`${tasks} tasks · ${Object.entries(kinds).map(([k, n]) => `${k} ${n}`).join(' / ') || 'none'} · ${problems} problems`);
process.exit(problems ? 1 : 0);
