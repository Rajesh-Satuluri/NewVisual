/* schema-compatibility-scene.js — "Backward / Forward Compatibility" on the
   evolution canvas (engine/time2d.js). A producer box and a consumer box at
   different versions, connected, and the rules that keep a schema change safe when
   writer and reader upgrade at different times.

   Views: 'setup', 'backward', 'forward', 'rules', 'matrix', 'recap'.
   Unknown view → recap. */

import { box, connector, chip, tag, band, caption, assemble, VW, VH } from '../engine/time2d.js';

export function renderSchemaCompatibilityScene(snap, opts = {}) {
  const view = snap.view || 'recap';
  let body = '';

  /* ── setup: producer and consumer drift in version ─────────────────────── */
  if (view === 'setup') {
    const prod = box(110, 210, {
      title: 'producer', sub: 'writes records', icon: 'app', tone: 'violet', w: 250, badge: 'v2', badgeTone: 'violet', delay: 0.3,
      rows: [{ k: 'id', v: 'int' }, { k: 'name', v: 'text' }, { k: 'full_name', v: 'text', state: 'add' }],
    });
    const cons = box(680, 210, {
      title: 'consumer', sub: 'reads records', icon: 'server', tone: 'accent', w: 250, badge: 'v1', delay: 0.6,
      rows: [{ k: 'id', v: 'int' }, { k: 'name', v: 'text' }],
    });
    body += prod.svg + cons.svg;
    body += connector({ x: prod.right, y: prod.cy }, { x: cons.left, y: cons.cy }, { label: 'same data stream', tone: 'slate', delay: 1.1 }).svg;
    body += caption(VW / 2, 540, 'The writer serializes under the schema it knows; the reader parses under the schema it knows — and they are rarely the same version. Compatibility is what lets them keep exchanging data.', { delay: 1.5 });
    return assemble({ slug: 'schema-compatibility', aria: 'A producer at v2 and consumer at v1 exchanging data', body, note: snap.note });
  }

  /* ── backward: new reader reads old data ───────────────────────────────── */
  if (view === 'backward') {
    body += chip(VW / 2, 106, 'backward: new reader reads OLD data', { icon: 'check', iconVar: '--green', w: 340, delay: 0.2 });
    const oldData = box(110, 200, {
      title: 'v1 record', sub: 'written by old producer', icon: 'file', tone: 'slate', w: 250, delay: 0.4,
      rows: [{ k: 'id', v: '42' }, { k: 'name', v: '"Ada"' }],
    });
    const newReader = box(680, 200, {
      title: 'v2 reader', sub: 'added optional field', icon: 'server', tone: 'green', w: 250, badge: 'v2', badgeTone: 'green', delay: 0.7,
      rows: [{ k: 'id', v: '42' }, { k: 'name', v: '"Ada"' }, { k: 'full_name', v: '= default', state: 'add' }],
    });
    body += oldData.svg + newReader.svg;
    body += connector({ x: oldData.right, y: oldData.cy }, { x: newReader.left, y: newReader.cy }, { label: 'parses ✓', tone: 'green', hot: true, delay: 1.2 }).svg;
    body += caption(VW / 2, 540, 'A v2 reader parses a v1 record because the field it added is optional — the missing value falls back to a default. Add-optional is the move that keeps a new reader able to read old data.', { delay: 1.6 });
    return assemble({ slug: 'schema-compatibility', aria: 'Backward compatibility: a new reader reads old data', body, note: snap.note });
  }

  /* ── forward: old reader reads new data ────────────────────────────────── */
  if (view === 'forward') {
    body += chip(VW / 2, 106, 'forward: old reader reads NEW data', { icon: 'check', iconVar: '--green', w: 330, delay: 0.2 });
    const newData = box(110, 190, {
      title: 'v2 record', sub: 'written by new producer', icon: 'file', tone: 'violet', w: 250, badge: 'v2', badgeTone: 'violet', delay: 0.4,
      rows: [{ k: 'id', v: '42' }, { k: 'name', v: '"Ada"' }, { k: 'full_name', v: '"Ada Lovelace"', state: 'add' }],
    });
    const oldReader = box(680, 200, {
      title: 'v1 reader', sub: 'ignores unknown field', icon: 'server', tone: 'accent', w: 250, badge: 'v1', delay: 0.7,
      rows: [{ k: 'id', v: '42' }, { k: 'name', v: '"Ada"' }],
    });
    body += newData.svg + oldReader.svg;
    body += connector({ x: newData.right, y: newData.cy }, { x: oldReader.left, y: oldReader.cy }, { label: 'skips full_name ✓', tone: 'accent', hot: true, delay: 1.2 }).svg;
    body += chip(805, 360, 'unknown field → ignored', { icon: 'check', iconVar: '--green', w: 250, delay: 1.5 });
    body += caption(VW / 2, 540, 'A v1 reader parses a v2 record by skipping the field it does not recognize and reading the rest. Ignoring unknown fields is what lets an old reader keep up with newer data.', { delay: 1.7 });
    return assemble({ slug: 'schema-compatibility', aria: 'Forward compatibility: an old reader reads new data', body, note: snap.note });
  }

  /* ── rules: safe vs breaking changes ───────────────────────────────────── */
  if (view === 'rules') {
    body += band(80, 150, 400, 320, 'Safe', { sub: 'stays compatible both directions', delay: 0.3 });
    body += band(560, 150, 400, 320, 'Breaking', { sub: 'breaks at least one direction', delay: 0.5 });
    body += chip(280, 230, 'add optional field', { icon: 'check', iconVar: '--green', w: 240, delay: 0.9 });
    body += chip(280, 290, 'add field with default', { icon: 'check', iconVar: '--green', w: 260, delay: 1.0 });
    body += chip(280, 350, 'add enum value carefully', { icon: 'check', iconVar: '--green', w: 280, delay: 1.1 });
    body += chip(280, 410, 'widen a type that still fits', { icon: 'check', iconVar: '--green', w: 290, delay: 1.2 });
    body += chip(760, 230, 'drop a field old readers need', { icon: 'alert', iconVar: '--red', w: 320, delay: 1.0 });
    body += chip(760, 290, 'rename (JSON, Avro w/o alias)', { icon: 'alert', iconVar: '--red', w: 320, delay: 1.1 });
    body += chip(760, 350, 'change a field type', { icon: 'alert', iconVar: '--red', w: 240, delay: 1.2 });
    body += chip(760, 410, 'make a field newly required', { icon: 'alert', iconVar: '--red', w: 290, delay: 1.3 });
    body += caption(VW / 2, 520, 'Safe changes only add optional, defaulted shape; breaking changes remove or reshape something one side still expects. Renames are format-specific: safe by tag in Protobuf or with an Avro alias, a drop plus an add in plain JSON.', { delay: 1.7 });
    return assemble({ slug: 'schema-compatibility', aria: 'Safe versus breaking schema changes', body, note: snap.note });
  }

  /* ── matrix: writer-version × reader-version grid ──────────────────────── */
  if (view === 'matrix') {
    body += chip(VW / 2, 106, 'writer version × reader version', { icon: 'grid', iconVar: '--accent', w: 320, delay: 0.2 });
    // axis labels
    body += tag(360, 170, 'reader v1', { tone: 'slate', w: 110, delay: 0.4 });
    body += tag(540, 170, 'reader v2', { tone: 'slate', w: 110, delay: 0.5 });
    body += tag(240, 250, 'writer v1', { tone: 'slate', w: 110, delay: 0.6 });
    body += tag(240, 370, 'writer v2', { tone: 'slate', w: 110, delay: 0.7 });
    // cells
    const cell = (cx, cy, tone, mark, label, iconVar, d) => {
      let s = box(cx - 70, cy - 36, { tone, w: 140, h: 72, delay: d, rows: [] }).svg;
      s += chip(cx, cy, label, { icon: mark, iconVar, w: 118, delay: d + 0.3 });
      return s;
    };
    body += cell(360, 250, 'green', 'check', 'parses', '--green', 0.9);   // w1 r1 diagonal
    body += cell(540, 250, 'green', 'check', 'forward', '--green', 1.0);  // w2-data? actually writer v1 → reader v2 = backward; keep green
    body += cell(360, 370, 'green', 'check', 'forward', '--green', 1.1);  // writer v2 → reader v1 = forward
    body += cell(540, 370, 'green', 'check', 'parses', '--green', 1.2);   // diagonal
    body += caption(VW / 2, 500, 'Every cell asks: can this reader parse that writer? A fully compatible change makes all four green — so v1 and v2 coexist in any rollout order.', { delay: 1.6 });
    return assemble({ slug: 'schema-compatibility', aria: 'A writer by reader compatibility matrix', body, note: snap.note });
  }

  /* ── recap ─────────────────────────────────────────────────────────────── */
  body += band(70, 150, 420, 150, 'Backward', { sub: 'new reader reads old data', delay: 0.3 });
  body += band(550, 150, 420, 150, 'Forward', { sub: 'old reader reads new data', delay: 0.5 });
  body += chip(280, 225, 'add optional + default', { icon: 'check', iconVar: '--green', w: 250, delay: 0.9 });
  body += chip(760, 225, 'ignore unknown fields', { icon: 'check', iconVar: '--green', w: 250, delay: 1.1 });
  const prod = box(140, 340, {
    title: 'producer', sub: 'any version', icon: 'app', tone: 'violet', w: 220, delay: 1.3,
    rows: [{ k: 'writes', v: 'v1 or v2' }],
  });
  const cons = box(680, 340, {
    title: 'consumer', sub: 'any version', icon: 'server', tone: 'accent', w: 220, delay: 1.5,
    rows: [{ k: 'reads', v: 'v1 or v2' }],
  });
  body += prod.svg + cons.svg;
  body += connector({ x: prod.right, y: prod.cy }, { x: cons.left, y: cons.cy }, { label: 'full compat ✓', tone: 'green', hot: true, delay: 1.8 }).svg;
  body += caption(VW / 2, 540, 'Full compatibility — both directions — means version order never matters: keep changes additive and optional and producer and consumer evolve independently.', { delay: 2.1 });
  return assemble({ slug: 'schema-compatibility', aria: 'Recap — backward and forward compatibility', body, note: snap.note });
}
