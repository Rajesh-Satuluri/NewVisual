/* sql-practice-windows-scene.js — STUB, to be replaced. */
import { chip, caption, assemble, VW } from '../engine/schema2d.js';
export function renderSqlPracticeWindowsScene(snap) {
  let body = chip(VW / 2, 260, "SQL Practice: Window Functions", { w: 420 });
  body += caption(VW / 2, 420, 'Coming soon.', {});
  return assemble({ slug: 'sql-practice-windows', aria: "SQL Practice: Window Functions", body, note: snap.note });
}
