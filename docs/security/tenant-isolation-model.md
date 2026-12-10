# Cambium Research — Multi-Tenant & Workspace Isolation Model

> **Stage 1 Deliverable (`docs/security/tenant-isolation-model.md`)**  
> Defines institutional, departmental, workspace, and database-layer RLS isolation guarantees.

---

## 1. Tenant Boundaries
- **Organization Boundary (`organization_id`)**: Users affiliated with Institution A cannot view or mutate departments, funding accounts, expense requests, proposals, or compliance protocols belonging to Institution B.
- **Department Boundary (`department_id`)**: `DepartmentHead` callers are strictly confined to records matching both `organizationId` and `departmentId`.
- **Multi-Context Affiliation (`institution_memberships`)**: A user record maintains primary legacy `role` + `organizationId` while holding explicit `institution_memberships` rows (`role`, `department_id`, `status: INVITED | ACTIVE | SUSPENDED | REVOKED`) so one researcher can hold distinct roles across collaborating institutions safely.
- **Workspace Boundary (`project_members`)**: Access to collaborative workspace data (`GroupProject`, `ProjectActivityLog`, `WorkspaceComment`, workspace uploads, and `DocumentChunk` RAG vectors) requires `project.ownerId === caller.id` OR an `ACCEPTED` row in `project_members`.

## 2. Database & PostgreSQL RLS Parity
- Existing migrations `001`–`004` configure Row Level Security across core tables.
- Migration `006_rbac_memberships_and_lifecycles.sql` adds:
  - `users.status` (`ACTIVE | SUSPENDED | DEACTIVATED`) & `users.token_version` (`INT DEFAULT 1`)
  - `institution_memberships` table with foreign keys, unique `(user_id, organization_id)`, and status check constraints
  - `bookmarks.pipeline_stage` (`SAVED | REVIEWING | INTERESTED | PREPARING | SUBMITTED | CLOSED | ARCHIVED`)
  - Explicit `project_members.status` lifecycle check (`INVITED | ACCEPTED | DECLINED | SUSPENDED | REVOKED | EXPIRED`).
