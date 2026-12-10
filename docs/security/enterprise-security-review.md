# Cambium Research — Enterprise Security Review (OWASP ASVS / API Top 10)

> **Stage 2 Deliverable (`docs/security/enterprise-security-review.md`)**

| Severity | Finding | Remediation Status |
| :--- | :--- | :--- |
| **Critical** | `InstitutionController`, `FundingController`, `ProposalsController`, and `ExecutionComplianceController` relied on inline manual service checks without declarative controller-level `@RequirePermission` / `@Roles` enforcement. | **Planned & Enforced in Stage 4**: Apply `@UseGuards(JwtAuthGuard, PolicyGuard)` + `@RequirePermission(...)` cleanly across all endpoints. |
| **High** | `JwtAuthGuard` validated JWT crypto + Redis JTI blacklist, leaving stale 15-minute access tokens valid after user suspension, account deactivation, or password rotation. | **Planned & Enforced in Stage 4**: Add `users.status` + `users.token_version` verification in `JwtAuthGuard` and increment `tokenVersion` on `changePassword` & suspension. |
| **High** | `ProjectMember` lacked explicit `SUSPENDED` / `REVOKED` / `EXPIRED` checks in member management & exit flows. | **Planned & Enforced in Stage 4**: Expand state validation and prevent sole-owner workspace abandonment without ownership transfer (`409`). |
| **Medium** | `GlobalSidebar` and `AuthGuard` exposed admin routes (`/audit`, `/observability`, `/compliance`) to all signed-in roles in UI navigation. | **Planned & Enforced in Stage 4**: Filter `GlobalSidebar` by client permission matrix and enforce route role gating in `AuthGuard` redirecting unauthorized users to `/403`. |
| **Medium** | AI retrieval & prompt hygiene (`AssistantService`) verified workspace membership for `workspaceId` context but needed explicit delimiter hardening around retrieved chunk text and strict member-status checks. | **Verified & Hardened in Stage 4**: Wrap retrieved document context cleanly as untrusted quoted data and enforce `ACCEPTED` membership. |
