/* experiment-data-model-scene.js — STUB, to be replaced. */
import { chip, caption, assemble, VW } from '../engine/schema2d.js';
export function renderExperimentDataModelScene(snap) {
  let body = chip(VW / 2, 260, "A/B Experiment Data", { w: 320 });
  body += caption(VW / 2, 420, 'Coming soon.', {});
  return assemble({ slug: 'experiment-data-model', aria: "A/B Experiment Data", body, note: snap.note });
}
