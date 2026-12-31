#!/usr/bin/env node
/* scene-inventory.cjs — list what a lesson's scenes draw, step by step, in the
   names beats can target (engine/beats.js `resolve`): cube labels (with subs),
   pills, captions/region titles, data-keys, particle rails. Also shows the
   beats each step currently plays (authored or automatic) and whether every
   beat target resolves.

   Usage: NODE_PATH=$(npm root -g) node db-scale/tools/scene-inventory.cjs <lesson-slug> [appDir]
*/
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const slug = process.argv[2];
const appDir = path.resolve(process.argv[3] || path.join(__dirname, '..'));
if (!slug) { console.error('usage: scene-inventory.cjs <lesson-slug> [appDir]'); process.exit(2); }
const MIME = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.wasm': 'application/wasm' };
const srv = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  const f = path.join(appDir, p);
  fs.readFile(f, (e, d) => { if (e) { s.writeHead(404); s.end(); return; } s.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' }); s.end(d); });
});
(async () => {
  await new Promise(r => srv.listen(0, r));
  const port = srv.address().port;
  const b = await chromium.launch({ args: ['--no-sandbox'] });
  const pg = await b.newPage({ viewport: { width: 1440, height: 900 } });
  const errs = []; pg.on('pageerror', e => errs.push(String(e)));
  await pg.emulateMedia({ reducedMotion: 'reduce' });
  await pg.goto(`http://localhost:${port}/#/${slug}/0`, { waitUntil: 'networkidle' });
  await pg.waitForTimeout(200);
  const n = await pg.evaluate(() => document.querySelectorAll('.srnode').length);
  for (let i = 0; i < n; i++) {
    await pg.evaluate(([s, i]) => { location.hash = '#/' + s + '/' + i; }, [slug, i]);
    await pg.waitForTimeout(250);
    const r = await pg.evaluate(async () => {
      const svg = document.querySelector('.scene-box svg'); if (!svg) return null;
      const B = await import('./src/engine/beats.js'); const { resolve } = B;
      const T = s => (s || '').replace(/\s+/g, ' ').trim();
      const cubes = [...svg.querySelectorAll('.solids g.iso-cube')].map((g, k) => {
        const l = g.querySelector(':scope > text.iso-label'), sub = g.querySelector(':scope > text.iso-sub, :scope > text.iso-label > tspan');
        const lab = l ? T(l.childNodes[0] ? l.childNodes[0].textContent : l.textContent) : '';
        return `cube:${k}${lab ? ` "${lab}"` : ''}${sub ? ` (sub "${T(sub.textContent).replace(/^·\s*/, '')}")` : ''}${g.dataset.key ? ` #${g.dataset.key}` : ''}${g.classList.contains('is-ghost') ? ' ghost' : ''}`;
      });
      const pills = [...svg.querySelectorAll('g.iso-pill')].map(p => `"${T(p.textContent)}"`);
      const caps = [...svg.querySelectorAll('text.sst-cap, text.iso-region__t, text.level-label, text.band-label')].map(t => `"${T(t.textContent)}"`).filter(x => x !== '""');
      const rails = [...svg.querySelectorAll('path.rail')].map(p => p.id);
      const H = window.__dbsBeats || { beats: [] };
      const beats = H.beats.map((bt, k) => {
        const specs = [].concat(bt.show || []).filter(x => typeof x === 'string');
        const flat = v => [].concat(v).filter(x => typeof x === 'string');
        (bt.fx || []).forEach(f => {
          if (f.fly) specs.push(...flat(f.fly.slice(0, 2)));
          if (f.draw) specs.push(...flat(f.draw.slice(0, 2)));
          if (f.tag) specs.push(...flat(f.tag[0]));
    if (f.relabel) specs.push(...flat(f.relabel[0]));
    if (f.tint) specs.push(...flat(f.tint[0]));
          ['sweep', 'pulse', 'lock', 'unlock', 'cross', 'crash', 'split', 'grow', 'fill', 'ghost'].forEach(k => { if (f[k]) specs.push(...flat(f[k])); });
        });
        const bad = [...new Set(specs)].filter(s => !resolve(svg, s).length);
        return `  ${k + 1}. ${bt.say}${bad.length ? `   ⚠ unresolved: ${bad.map(x => JSON.stringify(x)).join(', ')}` : ''}`;
      });
      // Data Modeling (2D engines): list stage things by name, plus card rows
      let things = null;
      if (B.things) {
        const TS = 'text.sc-ename, text.ns-title, text.tm-title, text.gr-node__name, text[class$="chip__t"], text.ns-chipt, text.tm-chipt, text.ns-pillt, text.tm-pillt, text[class$="band__t"], text.ns-bandt, text.tm-bandt, text.tm-spant, text.gr-elabel, text.gr-prop__t, text.gr-term__t, text.ns-binlabel, text.ns-kv-kt, text.tm-stept, text.tm-logt';
        things = B.things(svg).map((el, k) => {
          const t = el.tagName === 'text' ? el : el.querySelector(TS);
          const rows = [...el.querySelectorAll('g.sc-row text.sc-rowname, g.ns-item text.ns-itemt, g.ns-item text.ns-key')].map(r => T(r.textContent).replace(/:$/, ''));
          return `item:${k} ${(el.getAttribute('class') || el.tagName).split(' ')[0]} "${t ? T(t.textContent) : T(el.textContent).slice(0, 30)}"${el.dataset.key ? ' #' + el.dataset.key : ''}${rows.length ? ' rows[' + rows.join(', ') + ']' : ''}`;
        });
      }
      return { things, cubes, pills, caps, rails, beats, authored: !!(H.beats.length && H.beats === H.beats) };
    });
    const st = await pg.evaluate(() => { const t = document.querySelector('.rail__title'); return t ? t.textContent : ''; });
    console.log(`\n── step ${i}: ${st}`);
    if (!r) { console.log('  (no scene)'); continue; }
    if (r.things) console.log('  things:\n    ' + (r.things.join('\n    ') || '—'));
    else console.log('  cubes:  ' + (r.cubes.join(' · ') || '—'));
    if (!r.things) { console.log('  pills:  ' + (r.pills.join(' · ') || '—'));
    console.log('  texts:  ' + (r.caps.join(' · ') || '—')); }
    console.log('  rails:  ' + (r.rails.join(', ') || '—'));
    console.log('  beats:\n' + (r.beats.join('\n') || '  —'));
  }
  if (errs.length) console.log('\nERRORS:', errs);
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
