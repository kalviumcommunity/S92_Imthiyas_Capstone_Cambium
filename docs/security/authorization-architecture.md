# Cambium Research — Canonical Authorization Architecture

> **Stage 1 Deliverable (`docs/security/authorization-architecture.md`)**  
> Defines the additive contextual policy engine uniting role permissions, institutional memberships, workspace memberships, and resource ownership.

---

## 1. Policy Evaluation Pipeline

Every protected API operation evaluates three independent layers in sequence:
1. **Authentication & Lifecycle (`JwtAuthGuard`)**:
   - Validates Bearer / HttpOnly cookie JWT signature (`HS256`) and `type === 'access'`.
   - Verifies Redis JTI blacklist status.
   - Verifies active user state (`users.status === 'ACTIVE'`) and `decoded.tokenVersion === user.tokenVersion` (so suspended users or password-rotated tokens fail immediately with `401`).
2. **Coarse Permission Gate (`@RequirePermission(...)` + `PolicyGuard`)**:
   - Evaluates the canonical `Permission` catalog mapped across `UserRole` and active `institution_memberships` for the requested organization context.
   - Denies unauthorized calls declaratively with `403 Forbidden` before business logic runs.
3. **Contextual Resource & Tenant Boundary (`AuthorizationPolicyService`)**:
   - Enforces organization isolation (`organizationId`), department isolation (`DepartmentHead`), workspace membership (`ProjectMember.status === 'ACCEPTED'`), or strict ownership (`ownerId === caller.id`).

---

## 2. Canonical Permission Catalog (`Permission`)

| Namespace | Permissions |
| :--- | :--- |
| `profile` | `profile.read_self`, `profile.manage_self`, `profile.read_directory` |
| `opportunity` | `opportunity.read`, `opportunity.save`, `opportunity.manage` |
| `workspace` | `workspace.create`, `workspace.read`, `workspace.manage_members`, `workspace.delete` |
| `document` | `document.upload`, `document.read`, `document.delete` |
| `institution` | `institution.read_overview`, `institution.manage_departments`, `institution.manage_members`, `institution.manage_funding`, `institution.approve_expense`, `institution.review_proposal`, `institution.review_compliance` |
| `ai` | `ai.query`, `ai.workspace_rag` |
| `audit` | `audit.read`, `platform.observe`, `platform.ingest` |
