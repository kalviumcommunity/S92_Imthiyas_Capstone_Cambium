# Cambium Research — Product and System Reconnaissance

> **Stage 1 Deliverable (`docs/product/00-product-and-system-reconnaissance.md`)**  
> **Ground Truth**: Directly inspected `client/app/` (`49` routes), `server/src/` (`30` controllers, `43` entities), and `server/src/database/` (`schema.sql` + `001`–`005` SQL migrations).

---

## 1. Architecture Ground Truth Summary

- **Frontend (`client/`)**: Next.js `16.4.6` App Router, React `19`, Zustand (`useAuthStore`), TanStack Query, Motion for React (`framer-motion` `{ m, AnimatePresence }` via `MotionProvider`), Living Materials tokens (`tokens/cambium.tokens.json`).
  - Routes: `16` public/system/error views, `4` `(auth)` routes, `26` `(protected)` application routes, and `3` legacy/standalone overlap routes (`/auth`, `/reader`, `/bookmarks`).
  - Critical UX Gap: [`GlobalSidebar.tsx`](../../client/components/GlobalSidebar.tsx) renders all `21` links uniformly to every authenticated user, and [`AuthGuard.tsx`](../../client/components/auth/AuthGuard.tsx) enforces client JWT presence/expiry only without role/permission checks or inactive-account rejection.
- **Backend (`server/`)**: NestJS `12`, TypeORM + PostgreSQL `16` + `pgvector`, Redis optional fallback (`QueueService` Postgres `background_jobs`), `JwtAuthGuard` + `RolesGuard` across `10` flat `UserRole` enum values.
  - Critical Security/Domain Gaps:
    1. `User` entity (`server/src/modules/users/entities/user.entity.ts`) has single `role` and single `organizationId`, lacking `status` (`ACTIVE | SUSPENDED | DEACTIVATED`), `tokenVersion` revocation, and multi-institution membership (`institution_memberships`).
    2. `InstitutionController`, `FundingController`, `ProposalsController`, and `ExecutionComplianceController` apply `@UseGuards(JwtAuthGuard)` without declarative `@Roles` / `@RequirePermission` guards (relying on inconsistent manual service checks).
    3. `ProjectMember` (`server/src/modules/projects/entities/project-member.entity.ts`) supports `INVITED | ACCEPTED | DECLINED` but lacks `SUSPENDED | REVOKED | EXPIRED` revocation tracking.

---

## 2. Application Route Classification Matrix

| Area | Route(s) | Status | Finding & Action |
| :--- | :--- | :--- | :--- |
| Public Narrative | `/`, `/about`, `/pricing`, `/careers`, `/contact`, `/privacy`, `/terms`, `/disclaimer`, `/status` | `VERIFIED` | Live content pages and error routes (`/403`, `/404`, `/429`, `/error-500`, `/maintenance`) |
| Auth & Identity | `/(auth)/sign-in`, `/sign-up`, `/forgot-password`, `/reset-password`, `/institution-sso`, `/welcome` | `VERIFIED` / `PARTIAL` | Modernized `(auth)` split UX; `forgot-password` pilot-scoped; SAML mock gated by env |
| Legacy Overlap | `/auth`, `/reader`, `/bookmarks` | `DUPLICATE` | Consolidate: redirect `/auth` -> `/sign-in`, `/bookmarks` -> `/opportunities?tab=saved`, `/reader` -> `/agent-reader` |
| Research Core | `/dashboard`, `/discover`, `/opportunities`, `/publications`, `/graph`, `/agent-reader` | `VERIFIED` | Functional workspaces with OpenAlex/Crossref & ACL-scoped RAG retrieval |
| Collaboration | `/workspace`, `/workspace/upload`, `/community`, `/messages`, `/notifications`, `/lab` | `PARTIAL` | `/workspace` & upload real; tighten `ProjectMember` revocation & private download ACLs |
| Identity & Portfolio | `/profile`, `/portfolio`, `/os`, `/intelligence`, `/settings`, `/help`, `/changelog` | `PARTIAL` | Scope public profile visibility tiers; role-hint settings & portfolio actions |
| Governance & Ops | `/grants`, `/peer-review`, `/compliance`, `/data-management`, `/audit`, `/observability`, `/billing` | `PARTIAL` | Require explicit role/permission guards (`AuthGuard` + Backend `@RequirePermission`) |

---

## 3. Contradictions & Risks Targeted in This Transformation

1. **Navigation vs Authorization Mismatch**: Showing `/audit`, `/observability`, and `/compliance` to `Researcher` / `Fellow` users creates broken expectations (`403` from backend audit endpoint) and leaks admin surface structure.
2. **Stale JWT Persistence**: Without `token_version` or `user.status` verification in `JwtAuthGuard`, suspended accounts or users who rotate credentials retain valid 15m tokens.
3. **Ad-Hoc vs Canonical Policy Evaluation**: Replace scattered `if (user.role === ...)` checks with one canonical `AuthorizationPolicyService` + `@RequirePermission(...)` guard evaluating role + permission + institution/workspace membership + ownership.
