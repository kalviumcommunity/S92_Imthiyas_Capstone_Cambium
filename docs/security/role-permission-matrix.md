# Cambium Research — Role-to-Permission Matrix

> **Stage 1 Deliverable (`docs/security/role-permission-matrix.md`)**  
> Canonical permissions evaluated by `AuthorizationPolicyService`. Legends: `A` = Allowed, `O` = Owner / Self-only, `W` = Active Workspace Member (`ACCEPTED`), `D` = Same Department, `I` = Same Institution, `—` = Denied (`403`).

| Action / Capability | `SuperAdmin` | `UniversityLeadership` | `R&DDirector` | `FinanceOfficer` | `DepartmentHead` | `ComplianceOfficer` | `PI` | `Researcher` | `Fellow` | `ExternalReviewer` |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| Manage own profile & password | `O` | `O` | `O` | `O` | `O` | `O` | `O` | `O` | `O` | `O` |
| View/Save opportunities | `A` | `A` | `A` | `A` | `A` | `A` | `A` | `A` | `A` | `A` |
| Create/Publish opportunities | `A` | `A` | `A` | `—` | `A` | `—` | `A` | `—` | `—` | `—` |
| Create/Manage workspace | `A` | `A` | `A` | `—` | `D` | `—` | `O/W` | `O/W` | `W` | `W` |
| Upload/Read/Download document | `A*` | `O/W` | `O/W` | `—` | `O/W` | `O/W` | `O/W` | `O/W` | `O/W` | `W` |
| Institution KPI & Departments (`read`) | `A` | `I` | `I` | `I` | `D` | `I` | `—` | `—` | `—` | `—` |
| Create Department / Manage Inst. Members | `A` | `I` | `I` | `—` | `—` | `—` | `—` | `—` | `—` | `—` |
| Sanction Funding / Approve Expense | `A` | `I` | `I` | `I` | `—` | `—` | `—` | `—` | `—` | `—` |
| Submit Proposal / Expense Request | `A` | `I` | `I` | `—` | `D` | `—` | `I` | `—` | `—` | `—` |
| Review Proposal Decision | `A` | `I` | `I` | `—` | `D` | `—` | `—` | `—` | `—` | `A` |
| Review IRB/Compliance Protocol | `A` | `—` | `—` | `—` | `—` | `I` | `—` | `—` | `—` | `—` |
| Read Security Audit Logs (`/audit`) | `A` | `I` | `—` | `—` | `—` | `A` | `—` | `—` | `—` | `—` |
| Platform Telemetry & Ingestion | `A` | `—` | `—` | `—` | `—` | `—` | `—` | `—` | `—` | `—` |

*\*`SuperAdmin` access to sensitive private artifacts emits a mandatory audit event and does not override workspace visibility checks unless explicitly investigating.*
