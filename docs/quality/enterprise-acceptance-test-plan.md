# Cambium Research — Enterprise Acceptance Test Plan

> **Stage 5 Deliverable (`docs/quality/enterprise-acceptance-test-plan.md`)**

| Dimension | Verification Mechanism | Spec / Suite |
| :--- | :--- | :--- |
| **1. Functional Completeness** | Core discovery, workspace creation, password rotation, settings | `tests/e2e/01`–`04`, `10`, `server/src/modules/auth/auth.service.spec.ts` |
| **2. Canonical RBAC & PolicyGuard** | Cross-role `PolicyGuard`, inactive account `401`, stale `tokenVersion`, multi-org membership | `server/src/modules/auth/authorization-policy.spec.ts` |
| **3. Tenant & Workspace Isolation** | Cross-tenant/department blocking, expired/revoked `ProjectMember` denial | `cross-tenant-isolation.spec.ts`, `day5-security-isolation.spec.ts` |
| **4. Route & Nav Gating** | Hidden admin nav links + `/403` direct-route enforcement | `tests/unit/19-rbac-route-isolation.spec.ts`, `tests/e2e/12-rbac-navigation-and-403.spec.ts` |
| **5. WCAG 2.2 AA & Responsive** | Axe-Core audits across routes + `320×568` through `1920×1080` overflow checks | `tests/e2e/05-accessibility-audit.spec.ts`, `08-responsive-viewports.spec.ts` |
| **6. Docs & Bundle Hygiene** | All internal markdown links, Mermaid diagrams, and client secret scans | `scripts/docs/verify-docs.mjs`, `scripts/verify-client-bundle-secrets.mjs` |
