/* sql-practice-joins-scene.js — STUB, to be replaced. */
import { chip, caption, assemble, VW } from '../engine/schema2d.js';
export function renderSqlPracticeJoinsScene(snap) {
  let body = chip(VW / 2, 260, "SQL Practice: Joins & Aggregates", { w: 420 });
  body += caption(VW / 2, 420, 'Coming soon.', {});
  return assemble({ slug: 'sql-practice-joins', aria: "SQL Practice: Joins & Aggregates", body, note: snap.note });
}
