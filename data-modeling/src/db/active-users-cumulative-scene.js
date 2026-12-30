/* active-users-cumulative-scene.js — STUB, to be replaced. */
import { chip, caption, assemble, VW } from '../engine/schema2d.js';
export function renderActiveUsersCumulativeScene(snap) {
  let body = chip(VW / 2, 260, "DAU / MAU & Cumulative Tables", { w: 320 });
  body += caption(VW / 2, 420, 'Coming soon.', {});
  return assemble({ slug: 'active-users-cumulative', aria: "DAU / MAU & Cumulative Tables", body, note: snap.note });
}
