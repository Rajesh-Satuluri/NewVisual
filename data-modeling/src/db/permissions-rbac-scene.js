/* permissions-rbac-scene.js — "Permissions & RBAC" on the flat schema canvas
   (engine/schema2d.js). The hero is the RBAC core: users → user_roles → roles
   ← role_permissions → permissions, drawn as a U so both associative tables sit
   in the middle column. The same three people run through every view:
   ada (editor), ben (viewer), cara (admin); doc:42 lives in folder:7.

   Views: 'question', 'direct', 'core', 'check', 'scoped', 'rebac', 'models',
   'explosion', 'recap'. Unknown → recap. */

import { tableCard, connector, chip, band, caption, assemble, VW } from '../engine/schema2d.js';

const SLUG = 'permissions-rbac';

/* ── the five-table RBAC core, schema or sample rows ─────────────────────── */
function core(opts = {}) {
  const rows = !!opts.rows;
  const scoped = !!opts.scoped;
  const users = tableCard(40, 50, { name: 'users', icon: 'app', tone: 'green', w: 220, delay: 0,
    cols: rows
      ? [{ name: 'ada', type: 'u1' }, { name: 'ben', type: 'u2' }, { name: 'cara', type: 'u3' }]
      : [{ name: 'id', type: 'bigint', key: true }, { name: 'name', type: 'text' }] });
  const ur = tableCard(400, 50, { name: 'user_roles', icon: 'merge', tone: 'accent', w: 250, delay: 0.15,
    cols: rows
      ? [{ name: 'ada → editor', type: '' }, { name: 'ben → viewer', type: '' }, { name: 'cara → admin', type: '' }]
      : [{ name: 'user_id', type: 'bigint', fk: true }, { name: 'role_id', type: 'int', fk: true },
        ...(scoped ? [{ name: 'scope_type', type: 'text', hot: true }, { name: 'scope_id', type: 'bigint', hot: true }] : [])] });
  const roles = tableCard(790, rows ? 196 : 200, { name: 'roles', icon: 'folder', tone: 'violet', w: 210, delay: 0.3,
    cols: rows
      ? [{ name: 'viewer', type: 'r1' }, { name: 'editor', type: 'r2' }, { name: 'admin', type: 'r3' }]
      : [{ name: 'id', type: 'int', key: true }, { name: 'name', type: 'text' }] });
  const rpY = rows ? 330 : 360;
  const rp = tableCard(400, rpY, { name: 'role_permissions', icon: 'merge', tone: 'accent', w: 250, delay: 0.45,
    cols: rows
      ? [{ name: 'viewer → doc:read', type: '' }, { name: 'editor → doc:read', type: '' }, { name: 'editor → doc:write', type: '' },
        { name: 'admin → doc:read', type: '' }, { name: 'admin → doc:write', type: '' }, { name: 'admin → doc:share', type: '' }]
      : [{ name: 'role_id', type: 'int', fk: true }, { name: 'perm_id', type: 'int', fk: true }] });
  const perms = tableCard(40, rpY, { name: 'permissions', icon: 'key', tone: 'amber', w: 220, delay: 0.6,
    cols: rows
      ? [{ name: 'doc:read', type: 'p1' }, { name: 'doc:write', type: 'p2' }, { name: 'doc:share', type: 'p3' }]
      : [{ name: 'id', type: 'int', key: true }, { name: 'name', type: 'text' }] });
  let body = users.svg + ur.svg + roles.svg + rp.svg + perms.svg;
  const r0 = rows ? 0 : 0;
  body += connector({ x: users.right, y: users.rowCy(r0), side: 'right' }, { x: ur.left, y: ur.rowCy(0), side: 'left' }, { from: 'one', to: 'many', delay: 0.8 }).svg;
  body += connector({ x: ur.right, y: ur.rowCy(rows ? 0 : 1), side: 'right' }, { x: roles.left, y: roles.rowCy(rows ? 1 : 0), side: 'left' }, { from: 'many', to: 'one', delay: 0.9 }).svg;
  body += connector({ x: rp.right, y: rp.rowCy(rows ? 2 : 0), side: 'right' }, { x: roles.left, y: roles.rowCy(rows ? 1 : 0), side: 'left' }, { from: 'many', to: 'one', delay: 1.0 }).svg;
  body += connector({ x: rp.left, y: rp.rowCy(rows ? 2 : 1), side: 'left' }, { x: perms.right, y: perms.rowCy(rows ? 1 : 0), side: 'right' }, { from: 'many', to: 'one', delay: 1.1 }).svg;
  return { body, users, ur, roles, rp, perms };
}

export function renderPermissionsRbacScene(snap) {
  const view = snap.view || 'recap';
  let body = '';

  /* ── question: subject · action · object, and the boolean-column start ─── */
  if (view === 'question') {
    const q = [
      { x: 170, t: 'subject: ada', ic: 'app', v: '--green' },
      { x: 400, t: 'action: write', ic: 'bolt', v: '--amber' },
      { x: 630, t: 'object: doc:42', ic: 'file', v: '--violet' },
    ];
    q.forEach((c, i) => { body += chip(c.x, 90, c.t, { icon: c.ic, iconVar: c.v, w: 180, delay: 0.1 + i * 0.15 }); });
    body += chip(880, 90, 'allow / deny?', { icon: 'lock', iconVar: '--accent', w: 170, delay: 0.6 });
    body += connector({ x: 720, y: 90, side: 'right' }, { x: 795, y: 90, side: 'left' }, { delay: 0.7 }).svg;
    const users = tableCard(380, 190, { name: 'users', icon: 'app', tone: 'green', w: 280, delay: 0.4,
      cols: [
        { name: 'id', type: 'bigint', key: true },
        { name: 'name', type: 'text' },
        { name: 'is_admin', type: 'boolean', hot: true },
        { name: 'can_edit', type: 'boolean', hot: true },
        { name: 'can_share', type: 'boolean', hot: true },
      ] });
    body += users.svg;
    body += chip(users.right + 150, users.rowCy(3), 'one column per permission', { icon: 'alert', iconVar: '--amber', w: 240, delay: 1.0 });
    body += chip(users.left - 140, users.rowCy(3), 'no notion of “which doc”', { icon: 'alert', iconVar: '--red', w: 220, delay: 1.1 });
    body += caption(VW / 2, 520, 'Every request asks one question: may this subject do this action on this object? Boolean flags answer it for nobody in particular.', { delay: 1.3 });
    return assemble({ slug: SLUG, aria: 'The authorization question and a users table of boolean flags', body, note: snap.note });
  }

  /* ── direct: one row per user × permission ─────────────────────────────── */
  if (view === 'direct') {
    const users = tableCard(60, 120, { name: 'users', icon: 'app', tone: 'green', w: 220, delay: 0,
      cols: [{ name: 'ada', type: 'u1' }, { name: 'ben', type: 'u2' }, { name: 'cara', type: 'u3' }] });
    const up = tableCard(480, 70, { name: 'user_permissions', icon: 'key', tone: 'amber', w: 300, delay: 0.2,
      cols: [
        { name: 'ada · doc:read', type: '' }, { name: 'ada · doc:write', type: '' },
        { name: 'ben · doc:read', type: '' },
        { name: 'cara · doc:read', type: '' }, { name: 'cara · doc:write', type: '' }, { name: 'cara · doc:share', type: '' },
      ] });
    body += users.svg + up.svg;
    body += connector({ x: users.right, y: users.rowCy(0), side: 'right' }, { x: up.left, y: up.rowCy(0), side: 'left' }, { from: 'one', to: 'many', delay: 0.7 }).svg;
    body += chip(up.cx, up.bottom + 36, '6 rows for 3 people', { icon: 'listOrdered', iconVar: '--amber', w: 200, delay: 1.0 });
    body += chip(170, 380, 'rule: editors may share', { icon: 'bolt', iconVar: '--violet', w: 220, delay: 1.2 });
    body += caption(VW / 2, 540, 'Grants copied person by person: every rule change, new hire and departure edits many rows, and nothing says why ada can write.', { delay: 1.4 });
    return assemble({ slug: SLUG, aria: 'Direct per-user permission grants', body, note: snap.note });
  }

  /* ── core: the five-table RBAC schema ──────────────────────────────────── */
  if (view === 'core') {
    const r = core();
    body = r.body;
    body += chip(r.ur.cx, r.ur.bottom + 30, 'users M:N roles', { icon: 'merge', iconVar: '--accent', w: 170, delay: 1.3 });
    body += chip(r.rp.cx, r.rp.top - 30, 'roles M:N permissions', { icon: 'merge', iconVar: '--accent', w: 210, delay: 1.4 });
    body += caption(VW / 2, 560, 'Two associative tables: user_roles links people to roles, role_permissions links roles to permissions.', { delay: 1.6 });
    return assemble({ slug: SLUG, aria: 'The RBAC core: users, roles, permissions and two associative tables', body, note: snap.note });
  }

  /* ── check: sample rows, the path ada → editor → doc:write ─────────────── */
  if (view === 'check') {
    const r = core({ rows: true });
    body = r.body;
    body += chip(870, 400, 'EXISTS → allow', { icon: 'check', iconVar: '--green', w: 170, delay: 1.3 });
    body += chip(870, 450, 'no row → deny', { icon: 'lock', iconVar: '--red', w: 170, delay: 1.4 });
    return assemble({ slug: SLUG, aria: 'The permission check walking from a user to a permission', body, note: snap.note });
  }

  /* ── scoped: roles granted within a workspace; role hierarchy ──────────── */
  if (view === 'scoped') {
    const ur = tableCard(40, 50, { name: 'user_roles', icon: 'merge', tone: 'accent', w: 300, delay: 0,
      cols: [
        { name: 'user_id', type: 'bigint', fk: true },
        { name: 'role_id', type: 'int', fk: true },
        { name: 'scope_type', type: 'text', hot: true },
        { name: 'scope_id', type: 'bigint', hot: true },
      ] });
    const rowsC = tableCard(40, 290, { name: 'scoped grants', icon: 'listOrdered', tone: 'slate', w: 300, delay: 0.3,
      cols: [
        { name: 'ada · editor', type: 'workspace 7' },
        { name: 'ada · viewer', type: 'workspace 9' },
        { name: 'ben · viewer', type: 'workspace 7' },
        { name: 'cara · admin', type: 'workspace 7' },
      ] });
    const roles = tableCard(640, 50, { name: 'roles', icon: 'folder', tone: 'violet', w: 330, delay: 0.5,
      cols: [
        { name: 'viewer', type: 'parent: none' },
        { name: 'editor', type: 'parent: viewer' },
        { name: 'admin', type: 'parent: editor' },
      ] });
    body += ur.svg + rowsC.svg + roles.svg;
    body += connector({ x: roles.right, y: roles.rowCy(2), side: 'right' }, { x: roles.right, y: roles.rowCy(1), side: 'right' }, { bow: 46, delay: 1.0 }).svg;
    body += connector({ x: roles.right, y: roles.rowCy(1), side: 'right' }, { x: roles.right, y: roles.rowCy(0), side: 'right' }, { bow: 46, delay: 1.1 }).svg;
    body += chip(roles.cx, roles.bottom + 40, 'admin ⊃ editor ⊃ viewer', { icon: 'layers', iconVar: '--violet', w: 240, delay: 1.2 });
    body += chip(roles.cx, roles.bottom + 90, 'WITH RECURSIVE walks the parents', { icon: 'search', iconVar: '--accent', w: 300, delay: 1.3 });
    body += chip(roles.cx, roles.bottom + 140, 'or flatten into role_permissions', { icon: 'merge', iconVar: '--green', w: 300, delay: 1.4 });
    body += caption(VW / 2, 545, 'A grant is (user, role, scope): ada edits workspace 7 but only views workspace 9. Parents let admin inherit every editor permission.', { delay: 1.6 });
    return assemble({ slug: SLUG, aria: 'Roles scoped to a workspace, and a role hierarchy', body, note: snap.note });
  }

  /* ── rebac: Zanzibar-style relation tuples and the graph they form ─────── */
  if (view === 'rebac') {
    const tuples = tableCard(30, 50, { name: 'relation_tuples', icon: 'listOrdered', tone: 'accent', w: 380, delay: 0,
      cols: [
        { name: 'doc:42#owner@ada', type: '' },
        { name: 'doc:42#parent@folder:7', type: '' },
        { name: 'folder:7#viewer@ben', type: '' },
        { name: 'doc:42#editor@group:eng#member', type: '' },
        { name: 'group:eng#member@cara', type: '' },
      ] });
    const rules = tableCard(30, 330, { name: 'doc relations', icon: 'file', tone: 'violet', w: 380, delay: 0.3,
      cols: [
        { name: 'owner', type: 'direct' },
        { name: 'editor', type: 'direct ∪ owner' },
        { name: 'viewer', type: 'editor ∪ parent→viewer' },
      ] });
    body += tuples.svg + rules.svg;
    const W = 110;
    const P = {
      doc: { x: 540, y: 300, t: 'doc:42', ic: 'file', v: '--violet' },
      ada: { x: 760, y: 170, t: 'ada', ic: 'app', v: '--green' },
      grp: { x: 760, y: 300, t: 'group:eng', ic: 'grid', v: '--accent' },
      fld: { x: 760, y: 430, t: 'folder:7', ic: 'folder', v: '--amber' },
      cara: { x: 975, y: 300, t: 'cara', ic: 'app', v: '--green' },
      ben: { x: 975, y: 430, t: 'ben', ic: 'app', v: '--green' },
    };
    const link = (a, b, label, d) => connector({ x: P[a].x + W / 2, y: P[a].y, side: 'right' }, { x: P[b].x - W / 2, y: P[b].y, side: 'left' }, { label, delay: d }).svg;
    body += link('doc', 'ada', 'owner', 0.8);
    body += link('doc', 'grp', 'editor', 0.9);
    body += link('doc', 'fld', 'parent', 1.0);
    body += link('grp', 'cara', 'member', 1.1);
    body += link('fld', 'ben', 'viewer', 1.2);
    Object.values(P).forEach((p, i) => { body += chip(p.x, p.y, p.t, { icon: p.ic, iconVar: p.v, w: W, delay: 0.5 + i * 0.06 }); });
    body += chip(760, 80, 'check(doc:42, viewer, ben)', { icon: 'search', iconVar: '--accent', w: 250, delay: 1.4 });
    body += caption(VW / 2, 560, 'Google Docs sharing as tuples object#relation@subject: a check is a graph walk, and folder sharing reaches doc:42 with no copied rows.', { delay: 1.6 });
    return assemble({ slug: SLUG, aria: 'Relationship-based access control with Zanzibar-style tuples', body, note: snap.note });
  }

  /* ── models: ACL vs RBAC vs ABAC vs ReBAC ───────────────────────────────── */
  if (view === 'models') {
    const cols = [
      { t: 'ACL', s: 'list on each resource', c: ['doc:42 → ada: write', 'explicit, easy to read', 'rows: users × docs', 'fits: file shares'] },
      { t: 'RBAC', s: 'user → role → perm', c: ['ada → editor', 'few roles, easy audit', 'role explosion', 'fits: SaaS admin'] },
      { t: 'ABAC', s: 'policy on attributes', c: ['user.dept = doc.dept', 'context: time, IP', 'hard to list who can', 'fits: compliance'] },
      { t: 'ReBAC', s: 'tuples + graph walk', c: ['folder:7#viewer@ben', 'sharing and nesting', 'needs a service', 'fits: Docs, Drive'] },
    ];
    const W = 232, G = 20, X0 = (VW - (W * 4 + G * 3)) / 2;
    cols.forEach((c, i) => {
      const x = X0 + i * (W + G);
      body += band(x, 50, W, 400, c.t, { sub: c.s, delay: i * 0.12 });
      c.c.forEach((t, j) => {
        const tone = j === 2 ? '--red' : j === 3 ? '--green' : '--accent';
        const ic = j === 2 ? 'alert' : j === 3 ? 'target' : j === 0 ? 'key' : 'check';
        body += chip(x + W / 2, 140 + j * 74, t, { icon: ic, iconVar: tone, w: 204, delay: 0.4 + i * 0.12 + j * 0.06 });
      });
    });
    body += caption(VW / 2, 510, 'Most products combine them: RBAC for org-wide roles, ReBAC or ACLs for sharing a single object, ABAC rules as extra conditions.', { delay: 1.6 });
    return assemble({ slug: SLUG, aria: 'Four access-control models side by side', body, note: snap.note });
  }

  /* ── explosion: direct grants vs RBAC row counts, and caching ──────────── */
  if (view === 'explosion') {
    body += band(30, 40, 470, 420, 'direct grants', { sub: 'one row per user × scope × permission', delay: 0 });
    body += band(540, 40, 470, 420, 'RBAC', { sub: 'one row per membership, one per role grant', delay: 0.1 });
    const up = tableCard(115, 120, { name: 'user_permissions', icon: 'key', tone: 'amber', w: 300, delay: 0.2,
      cols: [{ name: 'user_id', type: 'bigint', fk: true }, { name: 'scope_id', type: 'bigint', fk: true }, { name: 'perm_id', type: 'int', fk: true }] });
    const ur = tableCard(570, 120, { name: 'user_roles', icon: 'merge', tone: 'accent', w: 200, delay: 0.3,
      cols: [{ name: 'user_id', type: 'bigint', fk: true }, { name: 'role_id', type: 'int', fk: true }, { name: 'scope_id', type: 'bigint', fk: true }] });
    const rp = tableCard(790, 120, { name: 'role_permissions', icon: 'merge', tone: 'accent', w: 200, delay: 0.4,
      cols: [{ name: 'role_id', type: 'int', fk: true }, { name: 'perm_id', type: 'int', fk: true }] });
    body += up.svg + ur.svg + rp.svg;
    body += chip(up.cx, 310, '10,000 × 3 × 12 = 360,000 rows', { icon: 'alert', iconVar: '--red', w: 300, delay: 0.8 });
    body += chip(ur.cx, 310, '30,000 rows', { icon: 'listOrdered', iconVar: '--accent', w: 170, delay: 0.9 });
    body += chip(rp.cx, 310, '4 × 12 = 48 rows', { icon: 'listOrdered', iconVar: '--accent', w: 170, delay: 1.0 });
    body += chip(up.cx, 380, 'editors gain a perm: ~7,500 inserts', { icon: 'bolt', iconVar: '--red', w: 320, delay: 1.1 });
    body += chip(775, 380, 'editors gain a perm: 1 insert', { icon: 'check', iconVar: '--green', w: 280, delay: 1.2 });
    body += chip(VW / 2, 510, 'cache (user, scope) → permission set', { icon: 'bolt', iconVar: '--violet', w: 340, delay: 1.4 });
    body += caption(VW / 2, 560, 'Roles factor the grants: the cost is a join per check, which a short-lived per-user cache removes.', { delay: 1.6 });
    return assemble({ slug: SLUG, aria: 'Row counts of direct grants compared with RBAC', body, note: snap.note });
  }

  /* ── recap ──────────────────────────────────────────────────────────────── */
  const r = core({ scoped: true });
  body = r.body;
  body += chip(870, 470, 'scope · hierarchy · cache', { icon: 'layers', iconVar: '--violet', w: 240, delay: 1.3 });
  body += chip(870, 520, 'sharing → ReBAC tuples', { icon: 'merge', iconVar: '--accent', w: 240, delay: 1.4 });
  return assemble({ slug: SLUG, aria: 'Recap of the RBAC model', body, note: snap.note });
}
