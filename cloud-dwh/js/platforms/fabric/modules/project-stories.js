/* Project Stories (STAR) (Fabric) — renders the content model in
   data/project-stories.js via the shared InterviewModule renderer. */
(function () {
  'use strict';
  const C = (window.CDWH = window.CDWH || {});
  C.P = C.P || {}; C.P.fabric = C.P.fabric || {};
  C.P.fabric.Modules = C.P.fabric.Modules || {};
  C.P.fabric.Modules.projectStories = C.InterviewModule.build(() => C.P.fabric.projectStories);
})();
