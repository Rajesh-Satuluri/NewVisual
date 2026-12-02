/* Observability & Diagnosis (Fabric) — renders the content model in
   data/observability.js via the shared InterviewModule renderer. */
(function () {
  'use strict';
  const C = (window.CDWH = window.CDWH || {});
  C.P = C.P || {}; C.P.fabric = C.P.fabric || {};
  C.P.fabric.Modules = C.P.fabric.Modules || {};
  C.P.fabric.Modules.observability = C.InterviewModule.build(() => C.P.fabric.observability);
})();
