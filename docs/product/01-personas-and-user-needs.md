# Cambium Research — Personas and User Needs

> **Stage 1 Deliverable (`docs/product/01-personas-and-user-needs.md`)**  
> Maps product user types directly onto Cambium's verified backend `UserRole` and workspace `CRediTRole` model (`users` + `institution_memberships` + `project_members`).

---

## 1. Persona-to-System Role Mapping

| Persona | Mapped System Context (`UserRole` / Workspace Role) | Core Scope |
| :--- | :--- | :--- |
| **1. External Visitor** | Unauthenticated (`Anonymous`) | Public landing, institutional overview, pricing, registration & login |
| **2. Independent Researcher** | `Researcher` (Personal tenant) | Discovery, saved opportunities, personal workspace, public scholar profile |
| **3. Research Scholar / Student** | `Fellow` (Optional institutional affiliation) | Discovery, joined workspaces (`CO_AUTHOR` / `CONTRIBUTOR`), deliverables |
| **4. Faculty Member / PI** | `PI` (`LEAD_PI` / `CO_PI` in workspaces) | Workspace creation, collaborator invitations, proposals, grants & budget requests |
| **5. Research Collaborator** | Any role with `ProjectMember` membership (`CO_PI`, `CO_AUTHOR`, `DATA_ANALYST`, `PEER_REVIEWER`, `CONTRIBUTOR`) | Scoped workspace artifacts, discussions, citations — zero access outside invited workspaces |
| **6. Institutional Administrator** | `DepartmentHead`, `R&DDirector`, `FinanceOfficer`, `ComplianceOfficer`, `UniversityLeadership` | Department/org membership, budget sanctioning, IRB/protocol compliance, institutional overview |
| **7. Platform Administrator** | `SuperAdmin` | Platform telemetry (`/observability`), system ingestion, explicit support — **no** silent browsing of private drafts without audit log |

---

## 2. Persona Boundaries, Allowed Actions & Failure Scenarios

### 1. External Visitor
- **Goals**: Understand Cambium capabilities, sign up or sign in safely.
- **Security Boundary**: Zero access to `(protected)/*`, user lists, private files, or workspace APIs.
- **Failure Recovery**: Unauthenticated access to protected routes redirects to `/sign-in?redirect=<target>&notice=auth_required`.

### 2–3. Independent Researcher & Scholar / Fellow (`Researcher`, `Fellow`)
- **Goals**: Search grants/CFPs/papers, track opportunities (`Saved -> Reviewing -> Preparing`), manage personal workspaces, collaborate where invited.
- **Security Boundary**: Denied access to `/audit`, `/observability`, `/compliance` officer queues, and other tenants' workspaces/artifacts.
- **Failure Recovery**: Denied direct URL navigation renders clean `/403` with navigation back to `/dashboard`.

### 4. Faculty / Principal Investigator (`PI`)
- **Goals**: Create research workspaces, invite/manage collaborators (`INVITED -> ACTIVE -> SUSPENDED -> REVOKED`), submit grant proposals and purchase requests.
- **Security Boundary**: Cannot approve their own institutional expenses (`FinanceOfficer`/`R&DDirector` required) or compliance protocols (`ComplianceOfficer` required).

### 5. Research Collaborator (`ProjectMember`)
- **Goals**: Accept/decline invitations explicitly; access permitted documents and AI copilot context for joined workspaces.
- **Security Boundary**: Knowledge of a workspace UUID never grants read access (`403` if status is `INVITED`, `DECLINED`, `SUSPENDED`, or `REVOKED`).

### 6. Institutional Administrator (`DepartmentHead`, `R&DDirector`, `FinanceOfficer`, `ComplianceOfficer`, `UniversityLeadership`)
- **Goals**: Manage institution memberships (`institution_memberships`), department budgets, proposal reviews, compliance reviews, and institutional KPI snapshots.
- **Security Boundary**: Strictly scoped to their own `organizationId` (and `departmentId` for `DepartmentHead`); cannot self-escalate to `SuperAdmin` or revoke the last active institutional admin.

### 7. Platform Administrator (`SuperAdmin`)
- **Goals**: Monitor platform health (`/observability`, `OutboxController`, `PerformanceController`, `IngestionController`) and investigate security events (`/audit`).
- **Security Boundary**: Administrative actions emit immutable SHA-256 chain entries in `audit_logs` without exposing plaintext credentials or raw PII.
