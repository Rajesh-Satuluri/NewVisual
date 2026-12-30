#!/usr/bin/env node
/* check-tasks.cjs — browser smoke test for hands-on lab tasks (step.task).

   NODE_PATH=$(npm root -g) node db-scale/tools/check-tasks.cjs <appDir> [--only slug,slug] [--shots dir]

   For every step that carries tasks: loads it, confirms each task card renders,
   and for every SQL task clicks "Show answer" then "Run & check" and expects the
   green "Correct" state (so the reference answer really passes in the real UI).
   Fails on any page error, missing card or SQL task that does not pass.
   Clears localStorage first, so earlier results do not pre-solve anything. */

const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');

const appDir = path.resolve(process.argv[2] || '.');
const arg = k => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : null; };
const only = arg('--only') ? new Set(arg('--only').split(',')) : null;
const shots = arg('--shots');
const types = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.wasm': 'application/wasm', '.svg': 'image/svg+xml' };

function stepsWithTasks() {
  const dir = path.join(appDir, 'src', 'content'), out = [];
  for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.js'))) {
    const slug = f.replace(/\.js$/, '');
    if (only && !only.has(slug)) continue;
    const src = fs.readFileSync(path.join(dir, f), 'utf8');
    if (!/\btask\s*:/.test(src)) continue;
    out.push(slug);
  }
  return out.sort();
}

const srv = http.createServer((q, r) => {
  let p = path.join(appDir, decodeURIComponent(q.url.split('?')[0])); if (p.endsWith('/')) p += 'index.html';
  fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': types[path.extname(p)] || 'application/octet-stream' }); r.end(d); });
}).listen(0, async () => {
  const base = `http://localhost:${srv.address().port}/`;
  const b = await chromium.launch();
  const pg = await b.newPage({ viewport: { width: 1440, height: 900 } });
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto(base); await pg.evaluate(() => localStorage.clear());
  let cards = 0, sqlOk = 0, problems = 0;
  for (const slug of stepsWithTasks()) {
    // ask the page which steps carry tasks
    await pg.goto(`${base}#/${slug}/0`); await pg.waitForTimeout(300);
    const n = await pg.evaluate(async s => {
      const m = await import(`./src/content/${s}.js`);
      const L = Object.values(m).find(v => v && Array.isArray(v.steps));
      return L.steps.map(st => st.task ? (Array.isArray(st.task) ? st.task.map(t => t.kind) : [st.task.kind]) : null);
    }, slug);
    for (let i = 0; i < n.length; i++) {
      if (!n[i]) continue;
      const before = errs.length;
      await pg.goto(`${base}#/${slug}/${i}`);
      try { await pg.waitForSelector('.task', { timeout: 8000 }); } catch { problems++; console.log(`✗ ${slug}/${i}: no task card rendered`); continue; }
      const got = await pg.locator('.task').count();
      if (got !== n[i].length) { problems++; console.log(`✗ ${slug}/${i}: ${got} cards, expected ${n[i].length}`); }
      cards += got;
      for (let k = 0; k < got; k++) {
        const card = pg.locator('.task').nth(k);
        if ((await card.getAttribute('data-kind')) !== 'sql') continue;
        await card.locator('button', { hasText: 'Show answer' }).click();
        await card.locator('button', { hasText: 'Run & check' }).click();
        try { await card.locator('.check__fb.is-ok').waitFor({ timeout: 15000 }); sqlOk++; }
        catch { problems++; console.log(`✗ ${slug}/${i} task ${k}: reference answer did not pass in the UI — ${(await card.locator('.check__fb, .task__err').allInnerTexts()).join(' | ').slice(0, 200)}`); }
      }
      if (shots) { fs.mkdirSync(shots, { recursive: true }); await pg.locator('.tasks').screenshot({ path: path.join(shots, `${slug}-${i}.png`) }); }
      if (errs.length > before) { problems++; console.log(`✗ ${slug}/${i}: page error — ${errs.slice(before).join(' | ').slice(0, 200)}`); }
    }
  }
  console.log(`${cards} task cards · ${sqlOk} SQL answers pass in the UI · ${problems} problems`);
  await b.close(); srv.close(); process.exit(problems ? 1 : 0);
});
