/* Project Stories (STAR) (Redshift) — renders the content model in
   data/project-stories.js via the shared InterviewModule renderer. */
(function () {
  'use strict';
  const C = (window.CDWH = window.CDWH || {});
  C.P.redshift.Modules = C.P.redshift.Modules || {};
  C.P.redshift.Modules.projectStories = C.InterviewModule.build(() => C.P.redshift.projectStories);
})();
