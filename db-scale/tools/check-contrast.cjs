#!/usr/bin/env node
/* check-contrast.cjs — WCAG contrast of every label drawn in the scenes, in
   the light and dark themes, measured from real pixels: each scene is
   screenshotted with its text hidden, so the background under a label is
   whatever is actually painted there (scene gradient, a cube face, a pill).

   Flags text below 4.5:1 (or 3:1 for large/bold-large text). Ghosted shapes
   (deliberately faded "not there yet" placeholders) are reported separately.

   Usage: NODE_PATH=$(npm root -g) node db-scale/tools/check-contrast.cjs [appDir] [--theme dark|light|both] [--only a,b] [--every N]
*/
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const args = process.argv.slice(2);
const flag = f => { const i = args.indexOf(f); return i >= 0 ? args[i + 1] : null; };
const positional = args.filter((a, i) => !a.startsWith('--') && !['--theme', '--only', '--every'].includes(args[i - 1]));
const appDir = path.resolve(positional[0] || path.join(__dirname, '..'));
const themes = (flag('--theme') || 'both') === 'both' ? ['light', 'dark'] : [flag('--theme')];
const only = flag('--only') ? new Set(flag('--only').split(',')) : null;
const every = +(flag('--every') || 1);
const storeKey = 'dbs:theme';   // both apps share the theme key

const MIME = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.svg': 'image/svg+xml', '.wasm': 'application/wasm' };
const srv = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  const f = path.join(appDir, p);
  fs.readFile(f, (e, d) => { if (e) { s.writeHead(404); s.end(); return; } s.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' }); s.end(d); });
});

(async () => {
  await new Promise(r => srv.listen(0, r));
  const port = srv.address().port;
  const browser = await browserLaunch();
  const summary = [];
  for (const theme of themes) {
    const pg = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
    await pg.emulateMedia({ reducedMotion: 'reduce' });
    await pg.addInitScript(([k, t]) => { try { localStorage.clear(); localStorage.setItem(k, JSON.stringify(t)); } catch {} }, [storeKey, theme]);
    await pg.goto(`http://localhost:${port}/`, { waitUntil: 'networkidle' });
    const slugs = await pg.evaluate(async () => (await import('./src/content/catalog.js')).CATALOG.flatMap(s => s.items.map(i => i.slug)));
    const bad = {}; let texts = 0, fails = 0, ghosts = 0;
    for (const slug of slugs) {
      if (only && !only.has(slug)) continue;
      await pg.evaluate(s => { location.hash = '#/' + s + '/0'; }, slug);
      await pg.waitForTimeout(100);
      const n = await pg.evaluate(() => document.querySelectorAll('.srnode').length);
      for (let i = 0; i < n; i += every) {
        await pg.evaluate(([s, i]) => { location.hash = '#/' + s + '/' + i; }, [slug, i]);
        await pg.waitForTimeout(160);
        const box = await pg.evaluate(() => {
          const svg = document.querySelector('.scene-box svg'); if (!svg) return null;
          // measure the drawing as authored: no beat focus/dimming, no transitions
          if (window.__dbsBeats && window.__dbsBeats.player) window.__dbsBeats.player.destroy();
          if (!document.getElementById('cc-still')) { const st = document.createElement('style'); st.id = 'cc-still';
            st.textContent = '*, *::before, *::after { transition: none !important; }'; document.head.appendChild(st); }
          document.querySelectorAll('.scene .fx-layer').forEach(n => n.remove());
          svg.classList.remove('beat-dim');
          svg.querySelectorAll('.is-beat-focus').forEach(n => n.classList.remove('is-beat-focus'));
          const r = svg.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height };
        });
        if (!box) continue;
        // background shot: every label hidden
        await pg.addStyleTag({ content: '.scene text { visibility: hidden !important; } .scene .iso-ic { visibility: hidden !important; }' }).then(h => h.evaluate(n => n.setAttribute('data-cc', '1')));
        const shot = await pg.screenshot({ clip: box, type: 'png' });
        await pg.evaluate(() => document.querySelectorAll('style[data-cc]').forEach(n => n.remove()));
        const res = await pg.evaluate(async ({ b64, box }) => {
          const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode();
          const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
          const ctx = c.getContext('2d'); ctx.drawImage(img, 0, 0);
          const px = ctx.getImageData(0, 0, c.width, c.height).data;
          const lum = ([r, g, b]) => { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
          const ratio = (a, b) => { const A = lum(a), B = lum(b); return (Math.max(A, B) + 0.05) / (Math.min(A, B) + 0.05); };
          const parse = s => { const m = s.match(/rgba?\(([^)]+)\)/); if (!m) return null; const p = m[1].split(',').map(x => parseFloat(x)); return { rgb: p.slice(0, 3), a: p.length > 3 ? p[3] : 1 }; };
          const out = []; const svg = document.querySelector('.scene-box svg');
          const scale0 = () => svg.getBoundingClientRect().width / (svg.viewBox.baseVal.width || 1);
          for (const t of svg.querySelectorAll('text')) {
            if (t.closest('defs')) continue;
            const r = t.getBoundingClientRect(); if (r.width < 2 || r.height < 2) continue;
            const cs = getComputedStyle(t);
            if (cs.visibility === 'hidden' || cs.display === 'none') continue;   // not drawn: nothing to read
            let alpha = 1; for (let n = t; n && n !== svg; n = n.parentNode) { const o = parseFloat(getComputedStyle(n).opacity); if (!isNaN(o)) alpha *= o; }
            const fill = parse(cs.fill); if (!fill) continue;
            // background: the most common colour in the text's box (labels sit on one surface)
            const x0 = Math.max(0, Math.floor(r.x - box.x)), y0 = Math.max(0, Math.floor(r.y - box.y));
            const x1 = Math.min(c.width - 1, Math.ceil(r.right - box.x)), y1 = Math.min(c.height - 1, Math.ceil(r.bottom - box.y));
            const hist = new Map(); let tot = 0, R = 0, G = 0, B = 0;
            for (let y = y0; y <= y1; y += 1) for (let x = x0; x <= x1; x += 1) {
              const k = (y * c.width + x) * 4; const q = [px[k], px[k + 1], px[k + 2]];
              const key = q.map(v => v >> 3).join(','); hist.set(key, (hist.get(key) || 0) + 1);
              R += q[0]; G += q[1]; B += q[2]; tot++;
            }
            if (!tot) continue;
            let top = [...hist.entries()].sort((a, b) => b[1] - a[1])[0][0].split(',').map(v => (+v << 3) + 4);
            // a text halo (paint-order: stroke) is the glyphs' real backdrop
            const halo = parse(cs.stroke), sw = parseFloat(cs.strokeWidth) * scale0();
            if (halo && halo.a > 0.9 && sw >= 2 && /stroke/.test(cs.paintOrder || '')) top = halo.rgb;
            const a = fill.a * alpha;
            const fg = fill.rgb.map((v, j) => v * a + top[j] * (1 - a));   // blend over the backdrop
            const scale = svg.getBoundingClientRect().width / (svg.viewBox.baseVal.width || svg.getBoundingClientRect().width);
            const fs = parseFloat(cs.fontSize) * scale;   // rendered px
            const bold = parseInt(cs.fontWeight) >= 600;
            const large = fs >= 24 || (bold && fs >= 18.66);
            const cr = ratio(fg, top);
            const ghost = !!t.closest('.is-ghost');
            out.push({ s: t.textContent.trim().slice(0, 28), cls: t.getAttribute('class') || '', cr: +cr.toFixed(2), need: large ? 3 : 4.5, ghost });
          }
          return out;
        }, { b64: shot.toString('base64'), box });
        for (const r of res) {
          texts++;
          if (r.cr >= r.need) continue;
          if (r.ghost) { ghosts++; continue; }
          fails++;
          const k = `${r.cls.split(' ')[0] || 'text'}`;
          (bad[k] = bad[k] || []).push(`${slug}/${i} "${r.s}" ${r.cr}:1`);
        }
      }
    }
    console.log(`\n[${theme}] ${texts} labels · ${fails} below WCAG AA · ${ghosts} on ghosted shapes (allowed)`);
    for (const [k, list] of Object.entries(bad).sort((a, b) => b[1].length - a[1].length)) {
      console.log(`  ${k}: ${list.length}`); list.slice(0, 6).forEach(x => console.log('     ' + x));
    }
    summary.push(fails);
    await pg.close();
  }
  await browser.close(); srv.close();
  process.exit(summary.some(f => f) ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });

function browserLaunch() { return chromium.launch({ args: ['--no-sandbox'] }); }
