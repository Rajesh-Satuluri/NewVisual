/* schema-versioning-scene.js — "Schema Versioning & Registry" on the evolution
   canvas (engine/time2d.js). A central registry holds versioned schemas with IDs;
   producers and consumers resolve against it, messages carry a schema-id, and the
   registry enforces a compatibility policy on every new version.

   Views: 'problem', 'registry', 'id', 'enforce', 'evolution', 'recap'.
   Unknown view → recap. */

import { box, track, connector, chip, tag, band, caption, assemble, VW, VH } from '../engine/time2d.js';

export function renderSchemaVersioningScene(snap, opts = {}) {
  const view = snap.view || 'recap';
  let body = '';

  /* ── problem: everyone holds a drifting copy ───────────────────────────── */
  if (view === 'problem') {
    body += chip(VW / 2, 104, 'no shared source of truth', { icon: 'alert', iconVar: '--red', w: 280, delay: 0.2 });
    const prod = box(90, 170, {
      title: 'producer', sub: 'its own copy', icon: 'app', tone: 'violet', w: 230, badge: 'v3', badgeTone: 'violet', delay: 0.4,
      rows: [{ k: 'id', v: 'int' }, { k: 'full_name', v: 'text', state: 'add' }],
    });
    const c1 = box(720, 150, {
      title: 'consumer A', sub: 'its own copy', icon: 'server', tone: 'rose', w: 230, badge: 'v1', badgeTone: 'rose', delay: 0.7,
      rows: [{ k: 'id', v: 'int' }, { k: 'name', v: 'text' }],
    });
    const c2 = box(720, 330, {
      title: 'consumer B', sub: 'its own copy', icon: 'server', tone: 'amber', w: 230, badge: 'v2', badgeTone: 'amber', delay: 0.9,
      rows: [{ k: 'id', v: 'int' }, { k: 'name', v: 'text' }],
    });
    body += prod.svg + c1.svg + c2.svg;
    body += connector({ x: prod.right, y: prod.cy }, { x: c1.left, y: c1.cy }, { label: 'mismatch', tone: 'rose', dashed: true, delay: 1.3 }).svg;
    body += connector({ x: prod.right, y: prod.cy }, { x: c2.left, y: c2.cy }, { label: 'mismatch', tone: 'amber', dashed: true, delay: 1.5 }).svg;
    body += caption(VW / 2, 540, 'Each service bakes in its own copy of the schema. The producer moves to v3 while consumers still parse v1 and v2 — the shapes drift and the sides misread each other.', { delay: 1.8 });
    return assemble({ slug: 'schema-versioning', aria: 'Producer and consumers each holding a drifting copy of the schema', body, note: snap.note });
  }

  /* ── registry: central versioned store ─────────────────────────────────── */
  if (view === 'registry') {
    const reg = box(386, 160, {
      title: 'schema registry', sub: 'single source of truth', icon: 'book', tone: 'accent', w: 268, delay: 0.5,
      rows: [
        { k: 'users', v: 'v1', state: 'keep' },
        { k: 'users', v: 'v2', state: 'keep' },
        { k: 'users', v: 'v3', state: 'add' },
      ],
    });
    body += reg.svg;
    const prod = box(70, 200, {
      title: 'producer', sub: 'registers schema', icon: 'app', tone: 'violet', w: 210, delay: 0.9,
      rows: [{ k: 'gets', v: 'id = v3' }],
    });
    const cons = box(760, 200, {
      title: 'consumer', sub: 'fetches by id', icon: 'server', tone: 'green', w: 210, delay: 1.1,
      rows: [{ k: 'reads', v: 'v3' }],
    });
    body += prod.svg + cons.svg;
    body += connector({ x: prod.right, y: prod.cy }, { x: reg.left, y: reg.cy }, { label: 'register', tone: 'violet', hot: true, delay: 1.4 }).svg;
    body += connector({ x: cons.left, y: cons.cy, side: 'left' }, { x: reg.right, y: reg.cy }, { label: 'fetch', tone: 'green', hot: true, delay: 1.6 }).svg;
    body += caption(VW / 2, 540, 'The registry stores every version as a frozen definition with an ID. Producers register and get an ID back; consumers fetch by ID — the schema lives in one place everyone agrees on.', { delay: 1.9 });
    return assemble({ slug: 'schema-versioning', aria: 'A central schema registry holding versioned schemas', body, note: snap.note });
  }

  /* ── id: a message carries a schema-id into the registry ───────────────── */
  if (view === 'id') {
    const msg = box(90, 220, {
      title: 'message', sub: 'on the wire', icon: 'file', tone: 'violet', w: 250, delay: 0.4,
      rows: [{ k: 'schema-id', v: 'v2', state: 'rename' }, { k: 'payload', v: '…bytes' }],
    });
    const reg = box(640, 150, {
      title: 'schema registry', sub: 'resolve the id', icon: 'book', tone: 'accent', w: 300, delay: 0.8,
      rows: [
        { k: 'users', v: 'v1' },
        { k: 'users', v: 'v2  ◂ resolved', state: 'add' },
        { k: 'users', v: 'v3' },
      ],
    });
    body += msg.svg + reg.svg;
    body += connector({ x: msg.right, y: msg.rowCy(0) }, { x: reg.left, y: reg.rowCy(1) }, { label: 'schema-id → version', tone: 'accent', hot: true, delay: 1.3 }).svg;
    body += chip(VW / 2, 420, 'tiny id on the wire, full schema fetched once', { icon: 'key', iconVar: '--accent', w: 360, delay: 1.7 });
    body += caption(VW / 2, 540, 'Each record prepends the ID of the exact version that wrote it. The consumer resolves the ID against the registry and parses with precisely that schema — even for records written long ago.', { delay: 2.0 });
    return assemble({ slug: 'schema-versioning', aria: 'A message carrying a schema-id resolved against the registry', body, note: snap.note });
  }

  /* ── enforce: registry rejects a breaking v4 ───────────────────────────── */
  if (view === 'enforce') {
    body += chip(VW / 2, 104, 'policy: FULL compatibility', { icon: 'sliders', iconVar: '--accent', w: 280, delay: 0.2 });
    const submit = box(90, 200, {
      title: 'proposed v4', sub: 'breaking change', icon: 'file', tone: 'rose', w: 250, badge: 'v4?', badgeTone: 'rose', delay: 0.4,
      rows: [{ k: 'id', v: 'int' }, { k: 'name', v: 'DROP req', state: 'drop' }, { k: 'uid', v: 'int', state: 'add' }],
    });
    const reg = box(640, 200, {
      title: 'schema registry', sub: 'compatibility gate', icon: 'book', tone: 'accent', w: 300, delay: 0.8,
      rows: [{ k: 'users', v: 'v3 · current' }, { k: 'v4', v: 'REJECTED', state: 'drop' }],
    });
    body += submit.svg + reg.svg;
    body += connector({ x: submit.right, y: submit.cy }, { x: reg.left, y: reg.cy }, { label: 'check', tone: 'rose', delay: 1.3 }).svg;
    body += chip(790, 360, 'drops required field → fail', { icon: 'alert', iconVar: '--red', w: 280, delay: 1.7 });
    body += caption(VW / 2, 540, 'Under FULL, a v4 that drops a field old readers need is checked against the latest version and rejected at registration — the deploy fails early, before one bad message is ever written.', { delay: 2.0 });
    return assemble({ slug: 'schema-versioning', aria: 'The registry rejecting a breaking version against its policy', body, note: snap.note });
  }

  /* ── evolution: the compatible version chain ───────────────────────────── */
  if (view === 'evolution') {
    body += chip(VW / 2, 120, 'a verified lineage of compatible steps', { icon: 'layers', iconVar: '--accent', w: 360, delay: 0.3 });
    const t = track(130, 250, 780, {
      delay: 0.6,
      steps: [
        { label: 'v1', sub: 'base', state: 'done' },
        { label: 'v2', sub: '+optional', state: 'done' },
        { label: 'v3', sub: '+optional', state: 'done' },
      ],
    });
    body += t.svg;
    body += chip(t.stepCx(0), 360, 'checked ✓', { icon: 'check', iconVar: '--green', w: 150, delay: 1.3 });
    body += chip(t.stepCx(1), 360, 'checked ✓', { icon: 'check', iconVar: '--green', w: 150, delay: 1.5 });
    body += chip(t.stepCx(2), 360, 'checked ✓', { icon: 'check', iconVar: '--green', w: 150, delay: 1.7 });
    body += caption(VW / 2, 500, 'Every accepted version passed the policy against its predecessor, so the history is a chain of compatible steps. With a _TRANSITIVE mode, records from any version stay readable by the newest — "careful" becomes "provably compatible."', { delay: 2.0 });
    return assemble({ slug: 'schema-versioning', aria: 'The compatible evolution chain v1 to v2 to v3', body, note: snap.note });
  }

  /* ── recap ─────────────────────────────────────────────────────────────── */
  body += band(70, 150, 420, 120, 'Identity', { sub: 'frozen versions · stable IDs', delay: 0.3 });
  body += band(550, 150, 420, 120, 'Enforcement', { sub: 'compatibility policy · auto-gate', delay: 0.5 });
  const reg = box(386, 300, {
    title: 'schema registry', sub: 'governed contract', icon: 'book', tone: 'accent', w: 268, delay: 0.9,
    rows: [{ k: 'users', v: 'v1' }, { k: 'users', v: 'v2' }, { k: 'users', v: 'v3' }],
  });
  body += reg.svg;
  body += chip(185, 350, 'resolve by id', { icon: 'key', iconVar: '--violet', w: 190, delay: 1.3 });
  body += chip(855, 350, 'reject breaking', { icon: 'check', iconVar: '--green', w: 200, delay: 1.5 });
  body += connector({ x: 280, y: 350, side: 'left' }, { x: reg.left, y: reg.rowCy(0) }, { tone: 'violet', delay: 1.6 }).svg;
  body += connector({ x: 760, y: 350, side: 'left' }, { x: reg.right, y: reg.rowCy(2) }, { tone: 'green', hot: true, delay: 1.7 }).svg;
  body += caption(VW / 2, 540, 'Identity by ID so every side agrees; safety by policy so no incompatible version gets in. The schema becomes a governed, versioned contract instead of a copy each service guesses at.', { delay: 2.0 });
  return assemble({ slug: 'schema-versioning', aria: 'Recap — identity and enforcement in a schema registry', body, note: snap.note });
}
