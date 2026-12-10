# Cambium Research — Adversarial Access Control & Isolation Test Plan

> **Stage 1 Deliverable (`docs/security/access-control-test-plan.md`)**

| Case ID | Scenario | Expected HTTP / UI Result |
| :--- | :--- | :--- |
| **ACL-01** | `Researcher` / `Fellow` requests `/api/v1/institution/overview`, `/api/v1/funding/accounts`, or `/api/v1/audit/logs` | `403 Forbidden`; UI direct route visit renders `/403` without privileged data |
| **ACL-02** | `User A` creates workspace; `User B` (non-member or `INVITED` / `REVOKED` / `SUSPENDED`) reads workspace, posts comment, or queries AI with `workspaceId` | `403 Forbidden` across `ProjectsController` & `AssistantService` |
| **ACL-03** | `DepartmentHead` (Dept A) attempts to read/mutate `FundingAccount` or `Proposal` from Dept B | `403 Forbidden` (Cross-department isolation) |
| **ACL-04** | User from Organization A queries record belonging to Organization B | `403 Forbidden` (Cross-tenant isolation) |
| **ACL-05** | `User A` requests `/api/v1/upload/:artifactId` owned by `User B` | `403 Forbidden` (Document IDOR blocked) |
| **ACL-06** | Authenticated user rotates password or admin suspends/deactivates user (`tokenVersion` bumped); stale access JWT replayed | `401 Unauthorized` (Immediate session revocation) |
| **ACL-07** | Admin attempts to revoke/demote last active institution admin or escalate own role to `SuperAdmin` | `409 Conflict` / `403 Forbidden` |
| **ACL-08** | Sole workspace owner attempts to leave workspace without transferring ownership | `409 Conflict` requiring ownership transfer |
