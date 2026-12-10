# Cambium Research — Enterprise Product Transformation Report

> **Stage 6 Consolidated Sign-Off (`docs/engineering/cambium-enterprise-product-transformation-report.md`)**

| Dimension | Final Status | Verified Evidence |
| :--- | :---: | :--- |
| **Product Reconnaissance & IA (`00`–`05`)** | `PASS` | `49` Next.js routes, `30` NestJS controllers, and `43`+ entities inventoried; legacy `/auth` consolidated to `/sign-in`; role-scoped `GlobalSidebar` active |
| **Multi-Context Identity & Session Revocation** | `PASS` | `users.status` (`ACTIVE \| SUSPENDED \| DEACTIVATED`), `users.token_version` enforced in `JwtAuthGuard`, incremented on password change |
| **Canonical RBAC & Institution Memberships** | `PASS` | `006_rbac_memberships_and_lifecycles.sql`, `InstitutionMembership` entity, `AuthorizationPolicyService`, `@RequirePermission`, `PolicyGuard` enforced across `Institution`, `Funding`, `Proposals`, `ExecutionCompliance` |
| **Workspace & Collaborator Lifecycles** | `PASS` | `ProjectMemberStatus` (`INVITED \| ACCEPTED \| DECLINED \| SUSPENDED \| REVOKED \| EXPIRED`), expiration & sole-owner transfer guards |
| **Frontend Permission & Direct-URL Guard** | `PASS` | `client/lib/rbac.ts`, `GlobalSidebar` nav filtering, and `AuthGuard` `/403` enforcement verified by Jest & Playwright |
| **Security & Adversarial Regression Gates** | `PASS` | `PolicyGuard`, tenant isolation, stale `tokenVersion`, and UI `/403` routes verified in `authorization-policy.spec.ts`, `19-rbac-route-isolation.spec.ts`, and `12-rbac-navigation-and-403.spec.ts` |
| **Automated SMTP Password Reset Email** | `PARTIAL` | Intentional coordinator-assisted pilot workflow on `/forgot-password` + live authenticated `POST /api/v1/auth/change-password` in `/settings`; outbound SMTP provider deferred |
| **Production Institutional SAML Federation** | `PARTIAL` | SP metadata + ACS endpoints implemented; sandbox mock login strictly gated behind `NEXT_PUBLIC_ENABLE_MOCK_SAML` until tenant `SAML_IDP_CERT` is configured |
