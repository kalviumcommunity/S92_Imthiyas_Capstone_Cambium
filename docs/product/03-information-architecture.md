# Cambium Research — Consolidated Information Architecture & Role Navigation

> **Stage 1 Deliverable (`docs/product/03-information-architecture.md`)**  
> Reorganizes Cambium navigation around user tasks and enforces permission-aware visibility across `GlobalSidebar` and Next.js protected routes.

---

## 1. Functional Area Grouping

| Group | Canonical Routes | Required Permission / Role Scope | Legacy Redirects / Consolidation |
| :--- | :--- | :--- | :--- |
| **1. Core Research** | `/dashboard`, `/discover`, `/opportunities`, `/publications`, `/graph`, `/agent-reader` | Any authenticated active user (`opportunity.read`, `ai.query`) | `/reader` -> `/agent-reader`, `/bookmarks` -> `/opportunities?view=saved`, `/auth` -> `/sign-in` |
| **2. Collaboration & Workspaces** | `/workspace`, `/workspace/upload`, `/community`, `/messages`, `/lab` | Active member / collaborator (`workspace.read`, `document.upload`) | Explicit role badge & invitation inbox on `/workspace` |
| **3. Identity & Portfolio** | `/profile`, `/portfolio`, `/intelligence`, `/os`, `/notifications`, `/settings`, `/help`, `/changelog`, `/billing` | Self-owned account (`profile.manage`) | Consolidated privacy + password controls under `/settings` |
| **4. Institutional Governance** | `/grants`, `/peer-review`, `/compliance`, `/data-management` | Role-gated (`PI`, `DepartmentHead`, `FinanceOfficer`, `R&DDirector`, `ComplianceOfficer`, `UniversityLeadership`, `SuperAdmin`, `ExternalReviewer` for `/peer-review`) | Hidden from sidebar & blocked to `/403` for unauthorized roles |
| **5. Platform Operations** | `/audit`, `/observability` | `SuperAdmin`, `ComplianceOfficer` (`audit.read`, `platform.observe`) | Hidden from non-admin users in sidebar + guarded on route entry -> `/403` |

---

## 2. Navigation Integrity Rules
1. **No Exposed Unauthorized Nav Items**: `GlobalSidebar` filters navigation groups through a shared client permission matrix matching the backend `AuthorizationPolicyService` catalog.
2. **Direct-URL Protection (`AuthGuard`)**: Entering `/audit`, `/observability`, `/compliance`, or `/grants` directly in the browser checks the signed-in user's role against route permission requirements and cleanly routes unauthorized callers to `/403` without rendering privileged layout shells.
3. **Zero Broken Legacy Bookmarks**: `/auth`, `/reader`, and `/bookmarks` remain clean client/server redirects rather than 404 removals.
