#!/usr/bin/env node
/* check-scenes.cjs — the scene quality gate.

   Renders every step of every lesson headlessly and fails (exit 1) on:
     overlap   two labels whose boxes intersect
     clip      a label that falls outside the visible scene
     cover     a pill badge sitting on a cube's body
     spill     a cube's own label wider/taller than the cube it names
     legend    a legend entry for a particle kind that is not moving
     error     any console error or uncaught exception
     still     a step with no motion at all (no particles and no beats)
   With --beats, every AUTHORED beat is also played and checked for
     target    a beat target that names nothing in the scene
     tagclip   an effect tag drawn outside the visible scene
     tagover   an effect tag sitting on top of a label

   Usage (from the repo root; Playwright must be resolvable):
     NODE_PATH=$(npm root -g) node db-scale/tools/check-scenes.cjs [appDir] [--only slug,slug] [--json out.json] [--viewport 1440x900] [--beats]
*/
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');

const args = process.argv.slice(2);
const flagVal = f => { const i = args.indexOf(f); return i >= 0 ? args[i + 1] : null; };
const positional = args.filter((a, i) => !a.startsWith('--') && !['--only', '--json', '--viewport'].includes(args[i - 1]));
const appDir = path.resolve(positional[0] || path.join(__dirname, '..'));
const only = flagVal('--only') ? new Set(flagVal('--only').split(',')) : null;
const jsonOut = flagVal('--json');
const [VPW, VPH] = (flagVal('--viewport') || '1440x900').split('x').map(Number);
const checkBeats = args.includes('--beats');

const MIME = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.svg': 'image/svg+xml', '.json': 'application/json', '.wasm': 'application/wasm' };
const srv = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  const f = path.join(appDir, p);
  fs.readFile(f, (e, d) => { if (e) { s.writeHead(404); s.end(); return; } s.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' }); s.end(d); });
});

/* runs in the page: inspects the mounted scene */
function inspect() {
  const svg = document.querySelector('.scene-box svg');
  if (!svg) return { none: true };
  const R = el => el.getBoundingClientRect();
  const visible = el => { const r = R(el); return r.width > 2 && r.height > 2; };
  const inter = (A, B, pad = 2) => {
    const ix = Math.min(A.right, B.right) - Math.max(A.left, B.left);
    const iy = Math.min(A.bottom, B.bottom) - Math.max(A.top, B.top);
    return ix > pad && iy > pad ? ix * iy : 0;
  };
  const issues = [];
  // labels = pill groups (as a whole) + free texts not inside a pill
  const labels = [];
  svg.querySelectorAll('g.iso-pill').forEach(g => { if (visible(g)) labels.push({ el: g, s: g.textContent.trim().slice(0, 34), r: R(g.querySelector('rect') || g) }); });
  svg.querySelectorAll('text').forEach(t => {
    if (t.closest('g.iso-pill') || t.closest('defs') || !visible(t)) return;
    if (getComputedStyle(t).opacity === '0' || getComputedStyle(t).visibility === 'hidden') return;
    labels.push({ el: t, s: t.textContent.trim().slice(0, 34), r: R(t) });
  });
  for (let a = 0; a < labels.length; a++) for (let b = a + 1; b < labels.length; b++) {
    if (labels[a].el.contains(labels[b].el) || labels[b].el.contains(labels[a].el)) continue;
    if (inter(labels[a].r, labels[b].r, 3)) issues.push(['overlap', `"${labels[a].s}" × "${labels[b].s}"`]);
  }
  const sb = R(svg);
  labels.forEach(l => {
    const r = l.r;
    if (r.left < sb.left - 1 || r.right > sb.right + 1 || r.top < sb.top - 1 || r.bottom > sb.bottom + 1) issues.push(['clip', `"${l.s}"`]);
  });
  // pills covering cube bodies
  const cubes = [...svg.querySelectorAll('.solids g.iso-cube')].map(g => {
    const o = g.querySelector(':scope > path.iso-outline'); if (!o) return null;
    const r = R(o);
    return { g, r, body: { left: r.left + r.width * .14, right: r.right - r.width * .14, top: r.top + r.height * .16, bottom: r.bottom - r.height * .08 } };
  }).filter(Boolean);
  svg.querySelectorAll('g.iso-pill').forEach(p => {
    const rr = R(p.querySelector('rect') || p); const area = rr.width * rr.height;
    const sx = svg.getBoundingClientRect().width / (svg.viewBox.baseVal.width || 1);
    if (rr.width / sx < 60) return;   // key chips label the node they sit on
    for (const c of cubes) if (area && inter(rr, c.body, 0) > area * 0.12) { issues.push(['cover', `"${p.textContent.trim().slice(0, 30)}"`]); break; }
  });
  // cube labels spilling past their cube's hexagon silhouette (2:1 iso: the
  // side vertices sit a quarter-width below the top / above the bottom)
  cubes.forEach(c => {
    const { left, right, top, bottom, width } = c.r, cx = (left + right) / 2, rx = width / 2, ry = width / 4;
    const inside = (x, y) => {
      const dx = Math.abs(x - cx); if (dx > rx + 1) return false;
      const k = ry * (1 - dx / rx);
      return y >= top + ry - k - 1 && y <= bottom - ry + k + 1;
    };
    c.g.querySelectorAll(':scope > text.iso-label:not(.iso-cap-below), :scope > text.iso-sub').forEach(t => {
      const r = R(t); if (r.width < 2) return;
      // glyph box, not the line box: trim the font's internal leading
      const y0 = r.top + r.height * 0.18, y1 = r.bottom - r.height * 0.12;
      if (![[r.left, y0], [r.right, y0], [r.left, y1], [r.right, y1]].every(([x, y]) => inside(x, y)))
        issues.push(['spill', `"${t.textContent.trim().slice(0, 30)}"`]);
    });
  });
  // pill text running past its own pill
  svg.querySelectorAll('g.iso-pill').forEach(p => {
    const rr = R(p.querySelector('rect') || p), tr = R(p.querySelector('text') || p);
    if (tr.right > rr.right + 1 || tr.left < rr.left - 1) issues.push(['pilltext', `"${p.textContent.trim().slice(0, 30)}"`]);
  });
  // two labelled cubes drawn into each other
  const named = cubes.filter(c => c.g.querySelector(':scope > text.iso-label'));
  for (let a = 0; a < named.length; a++) for (let b = a + 1; b < named.length; b++) {
    const A = named[a].r, B = named[b].r, ov = inter(A, B, 0);
    if (Math.abs((A.left + A.right) / 2 - (B.left + B.right) / 2) < 2) continue;   // a deliberate stacked tower/bar
    if (ov > Math.min(A.width * A.height, B.width * B.height) * 0.12)
      issues.push(['collide', `"${named[a].g.querySelector('text.iso-label').textContent}" × "${named[b].g.querySelector('text.iso-label').textContent}"`]);
  }
  // legend truthfulness
  const moving = new Set([...document.querySelectorAll('circle.flow')].map(c => [...c.classList].find(k => k.startsWith('flow--'))).filter(Boolean).map(k => k.slice(6)));
  document.querySelectorAll('.legend .legend__swatch').forEach(sw => {
    const k = [...sw.classList].find(x => x.startsWith('flow--')); if (k && !moving.has(k.slice(6))) issues.push(['legend', k.slice(6)]);
  });
  const anim = svg.querySelectorAll('circle.flow').length;
  const beats = document.querySelectorAll('.beatbar__dot').length;
  return { issues, flows: anim, beats };
}

/* runs in the page: checks the beat currently shown */
async function inspectBeat(k) {
  const { resolve } = await import('./src/engine/beats.js');
  const svg = document.querySelector('.scene-box svg'); const H = window.__dbsBeats;
  const b = H.beats[k]; const out = [];
  const flat = v => [].concat(v).filter(x => typeof x === 'string');
  const specs = flat(b.show || []);
  (b.fx || []).forEach(f => {
    if (f.fly) specs.push(...flat(f.fly.slice(0, 2)));
    if (f.draw) specs.push(...flat(f.draw.slice(0, 2)));
    if (f.tag) specs.push(...flat(f.tag[0]));
    if (f.relabel) specs.push(...flat(f.relabel[0]));
    if (f.tint) specs.push(...flat(f.tint[0]));
    ['sweep', 'pulse', 'lock', 'unlock', 'cross', 'crash', 'split', 'grow', 'fill', 'ghost'].forEach(n => { if (f[n]) specs.push(...flat(f[n])); });
  });
  [...new Set(specs)].forEach(sp => { if (!resolve(svg, sp).length) out.push(['target', JSON.stringify(sp)]); });
  const sb = svg.getBoundingClientRect();
  const labels = [...svg.querySelectorAll('text')].filter(t => !t.closest('.fx-layer') && !t.closest('defs')).map(t => t.getBoundingClientRect()).filter(r => r.width > 2);
  svg.querySelectorAll('.fx-layer .fx-tag rect').forEach(r => {
    const R = r.getBoundingClientRect(), txt = r.parentNode.textContent;
    if (R.left < sb.left - 1 || R.right > sb.right + 1 || R.top < sb.top - 1 || R.bottom > sb.bottom + 1) out.push(['tagclip', `"${txt}"`]);
    for (const L of labels) {
      const ix = Math.min(R.right, L.right) - Math.max(R.left, L.left), iy = Math.min(R.bottom, L.bottom) - Math.max(R.top, L.top);
      if (ix > 4 && iy > 4) { out.push(['tagover', `"${txt}"`]); break; }
    }
  });
  return out;
}

(async () => {
  await new Promise(r => srv.listen(0, r));
  const port = srv.address().port;
  const browser = await chromium.launch({ args: ['--no-sandbox'] });
  const pg = await browser.newPage({ viewport: { width: VPW, height: VPH } });
  const errs = [];
  pg.on('pageerror', e => errs.push(String(e)));
  pg.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await pg.addInitScript(() => { try { localStorage.clear(); } catch {} });
  await pg.goto(`http://localhost:${port}/`, { waitUntil: 'networkidle' });
  const items = await pg.evaluate(async () => {
    const m = await import('./src/content/catalog.js');
    return m.CATALOG.flatMap(s => s.items.map(i => i.slug));
  });
  const report = []; let fails = 0, steps = 0, still = 0;
  // the app must boot cleanly before anything else means something
  if (errs.length) { report.push({ slug: '(boot)', step: 0, issues: errs.map(e => ['error', e.slice(0, 160)]) }); fails++; }
  for (const slug of items) {
    if (only && !only.has(slug)) continue;
    await pg.evaluate(s => { location.hash = '#/' + s + '/0'; }, slug);
    await pg.waitForTimeout(120);
    const n = await pg.evaluate(() => document.querySelectorAll('.srnode').length);
    if (!n) { fails++; steps++; report.push({ slug, step: 0, issues: [['norender', 'lesson did not render (no step rail): check the console / module syntax']] }); continue; }
    for (let i = 0; i < n; i++) {
      const e0 = errs.length;
      await pg.evaluate(([s, i]) => { location.hash = '#/' + s + '/' + i; }, [slug, i]);
      await pg.waitForTimeout(140);
      // jump every finite animation/transition to its end state so we measure
      // the settled layout the learner actually sees (infinite loops left be)
      await pg.evaluate(() => document.getAnimations().forEach(a => {
        try { const t = a.effect && a.effect.getComputedTiming(); if (t && isFinite(t.endTime)) a.finish(); } catch {}
      }));
      const r = await pg.evaluate(inspect);
      steps++;
      const issues = r.issues || [];
      errs.slice(e0).forEach(e => issues.push(['error', e.slice(0, 120)]));
      if (!r.none && !r.flows && !r.beats) { still++; issues.push(['still', 'no motion: no particles and no beats']); }
      if (checkBeats) {
        const n = await pg.evaluate(() => (window.__dbsBeats && window.__dbsBeats.authored) ? window.__dbsBeats.beats.length : 0);
        for (let k = 0; k < n; k++) {
          await pg.evaluate(k => { const H = window.__dbsBeats; H.player.setSpeed(8); H.player.goto(k); }, k);
          await pg.waitForTimeout(420);
          await pg.evaluate(() => document.getAnimations().forEach(a => { try { const t = a.effect && a.effect.getComputedTiming(); if (t && isFinite(t.endTime)) a.finish(); } catch {} }));
          const bi = await pg.evaluate(inspectBeat, k);
          bi.forEach(x => issues.push([x[0], `beat ${k + 1}: ${x[1]}`]));
        }
      }
      if (issues.length) { fails++; report.push({ slug, step: i, issues }); }
    }
  }
  await browser.close(); srv.close();
  for (const r of report) console.log(`✗ ${r.slug}/${r.step}: ` + r.issues.map(([k, v]) => `${k} ${v}`).join(' ; '));
  console.log(`\n${steps} steps checked · ${fails} with issues · ${still} still (no motion)`);
  if (jsonOut) fs.writeFileSync(jsonOut, JSON.stringify(report, null, 1));
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
