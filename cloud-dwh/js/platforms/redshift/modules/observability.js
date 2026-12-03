/* Observability & Diagnosis (Redshift) — renders the content model in
   data/observability.js via the shared InterviewModule renderer. */
(function () {
  'use strict';
  const C = (window.CDWH = window.CDWH || {});
  C.P.redshift.Modules = C.P.redshift.Modules || {};
  C.P.redshift.Modules.observability = C.InterviewModule.build(() => C.P.redshift.observability);
})();
