# Sprint 1 — RBAC, Roles & RLS Isolation Matrix

> **Baseline:** `engineering/two-sprint-product-transformation` @ `f245237`
> **Evidence Type:** Source code & SQL migration inspection (`001`–`019`) + existing unit suite `ws1-security-trust.spec.ts` (`6/6 PASS`). Live multi-role DB execution against production was NOT performed (read-only rule).

---

## 1. Canonical Implemented Roles

### Global `UserRole` Enum (`server/src/modules/users/entities/user.entity.ts:17-28`)
1. `SuperAdmin`
2. `UniversityLeadership`
3. `R&DDirector` *(note the ampersand `&` — required by `RolesGuard` exact string match)*
4. `FinanceOfficer`
5. `DepartmentHead`
6. `PI`
7. `Researcher`
8. `Fellow`
9. `ComplianceOfficer`
10. `ExternalReviewer`

### Workspace-Level Enums (`project-member.entity.ts:14-30`)
- **`CRediTRole`:** `Lead PI` | `Co-PI` | `Co-Author` | `Data Analyst / Statistician` | `Internal Peer Reviewer` | `Methodology Contributor`
- **`ProjectMemberStatus`:** `INVITED` | `ACCEPTED` | `DECLINED` | `SUSPENDED` | `REVOKED` | `EXPIRED`

### Unimplemented Role Concepts (`NOT IMPLEMENTED`)
- Dedicated `PlatformModerator` (currently folded into `ComplianceOfficer` / admin roles)
- Dedicated `LabAdmin` / `BillingAdmin`
- Separate `Editor` vs `Referee` enum for peer-review assignments
- Global `Guest` / `ReadOnlyViewer` role
- Multi-department membership join table (`users.department_id` is a single column)

---

## 2. Module-by-Module Authorization Matrix

| Module / Endpoint Group | Guards Applied | Allowed Roles / Object Scope | Negative Boundary / Gap | Status |
| :--- | :--- | :--- | :--- | :--- |
| **Users** (`users.controller.ts`) | `JwtAuthGuard`, `RolesGuard` | `GET /`: `SuperAdmin`, `ComplianceOfficer`; `POST`: `SuperAdmin`; `:id`: self or `SuperAdmin` | Clean | `PASS` |
| **Opportunities** (`opportunities.controller.ts`) | `POST/bulk`: `RolesGuard`; `PUT/DEL`: `JwtAuthGuard` + owner | Create: `SuperAdmin`..`PI`/`ComplianceOfficer`; Update/Del: owner, `SuperAdmin`, `R&DDirector` | Public `GET` returns joined `creator` entity (email, `orcidId`, `organizationId`, `departmentId`, `status`, `tokenVersion`) (`S1-SEC-09`) | `PARTIAL` |
| **Workspaces & Docs** (`projects.controller.ts`) | `JwtAuthGuard` + service checks | Owner / `ACCEPTED` member | `respondToInvitation` allows `DECLINED`/`SUSPENDED`/`REVOKED`/`EXPIRED` self-rejoin (`CAN-04`); any `ACCEPTED` member can invite `LEAD_PI` (`S1-SEC-07`); `updateWorkspaceDocument` non-atomic (`CAN-09`); `removeMember` omits `resource_shares` revocation | `FAIL` |
| **Uploads** (`upload.controller.ts`) | `JwtAuthGuard` + `UploadService` | Owner / `SuperAdmin` / workspace collaborator | `isWorkspaceCollaborator` & `listArtifactsAsync` (`upload.service.ts:108-123,386-393`) omit `status === 'ACCEPTED'` and `revokedAt`, and ignore `resource_shares` (`CAN-03`, `CAN-02`) | `FAIL` |
| **Sharing** (`sharing.controller.ts`) | `JwtAuthGuard` + `SharingService` | Owner creates/revokes; recipient reads | Crashes on `upload_artifact` (`owner_id` vs `uploader_id`); skips ownership check for `research_opportunity`; `canAccessResource()` has **0** external callers; `WORKSPACE` scope ignored (`CAN-02`) | `FAIL` |
| **Chat REST** (`chat.controller.ts`) | `JwtAuthGuard` | `dm:` participants; `project:` members | `project:` `assertRoomAccess` (`:89-96`) checks row existence only (omits `status = 'ACCEPTED'` and `expiresAt`) (`CAN-03`); arbitrary attachment strings allowed (`S1-BE-09`) | `FAIL` |
| **Chat WS** (`chat.gateway.ts`) | WS JWT auth | `user:`, UUID/`workspace:`/`project:`/`draft:`, 4 public channels | `room.includes(':') => false` blocks ALL `dm:`/`scholar:`/`inbox:` rooms; `"direct_messages"` rejected; omits `revokedAt`; non-members can send/lock in `PUBLIC` rooms; swallows DB errors (`CAN-05`) | `FAIL` |
| **Peer Review** (`peer-review.controller.ts`) | `JwtAuthGuard` (+`RolesGuard` on `POST /assignments`) | Assigned reviewer (intended) | `POST /evaluations` omits active assignment & COI (`author_id !== user.id`) checks; `assignReviewer` omits `author_id` & UUID check (`CAN-06`); `credit-matrix` keyed on `owner_id` (`S1-BE-07`) | `FAIL` |
| **Notifications** (`notifications.controller.ts`) | `JwtAuthGuard` + ownership check | Caller-scoped GET/POST/PUT/DEL | Clean controller guards (`ProjectsService` bypasses service layer — `S1-BE-08`) | `PASS` |
| **Search** (`search.service.ts`) | `JwtAuthGuard` | ACL-scoped SQL | Omits `pm.revoked_at` and `WORKSPACE`/`INSTITUTION` `resource_shares`; silently catches SQL errors (`S1-BE-12`) | `PARTIAL` |
| **AI / RAG** (`assistant.service.ts` + `document-retrieval.service.ts`) | `JwtAuthGuard`, `SubscriptionGuard` | Caller + workspace chunks | `resolveCallerWorkspaceIds()` (`assistant.service.ts:331-341`) returns all `project_members` rows (ignores `status`, `expiresAt`, `revokedAt`) and ignores `resource_shares` (`CAN-03`, `CAN-02`) | `FAIL` |
| **Org Invites** (`settings-security.controller.ts`) | `JwtAuthGuard` | **Intended:** Org admin / leadership | **No `@Roles` / `@RequirePermission` guard** on `POST /api/auth/invites` — any authenticated user can invite; DTO `@IsIn` allows non-enum role strings (`CAN-07`, `CAN-08`) | `FAIL` |
| **Institution / Funding / Proposals / Compliance** | `JwtAuthGuard`, `PolicyGuard` + `assertTenantRecordAccess` | Tenant / dept / owner isolation | Clean (`createAccount` allows `PI`/`DepartmentHead`) | `PASS` |
| **Audit / Telemetry / Ingestion / Outbox / Perf** | `JwtAuthGuard`, `RolesGuard` | Admin / leadership / compliance roles | Clean | `PASS` |
| **Community** (`community.controller.ts`) | `JwtAuthGuard` (+`RolesGuard` on reports) | Author / moderator (`013` fixed role strings) | Clean | `PASS` |
| **Connections / Bookmarks / Privacy / Contributions** | `JwtAuthGuard` | Ownership checks | Clean (`contributions` applies `PUBLIC` filter for non-owners) | `PASS` |
| **Billing** (`billing.service.ts`, `subscription.guard.ts`) | `JwtAuthGuard` | Prod fails closed (`503`) | Non-prod allows self-upgrade to `pro`; `SubscriptionGuard` trusts JWT `subscriptionTier` claim over DB if present (`S1-SEC-12`) | `PARTIAL` |
| **Session Verification** (`authorization-policy.service.ts:183`) | Guard helper | Active user check | `if (!user) return;` fails open for deleted users / non-persisted SAML tokens; trusts JWT `role`/`orgId`/`deptId` without DB refresh (`S1-SEC-10`) | `FAIL` |
| **Global Rate Limiter** (`app.module.ts:88-94`) | Global `APP_GUARD` | Intended: per-user + IP | Runs before `JwtAuthGuard`, so `req.user` is always `undefined` (shared NAT/CI IP bucket) (`CAN-11`) | `FAIL` |

---

## 3. Role-String & RLS Policy Audit (`001`–`019` + TypeScript)

| File:Line | Issue Found | Canonical Expected Value | Status |
| :--- | :--- | :--- | :--- |
| `server/src/database/rls-context.util.ts:15-29` | `withRlsContext` (`set_config`) has **0 runtime callers** (only `ws1-security-trust.spec.ts:14,175,187`). RLS is inert on normal NestJS requests. | Request-scoped RLS interceptor / app DB role without `BYPASSRLS` | `FAIL` (`CAN-01`) |
| `server/src/database/migrations/017_peer_reviews_and_credit.sql:45,56` | Policy checks `'RDDirector'` | `'R&DDirector'` | `FAIL` (`CAN-08`) |
| `server/src/database/migrations/018_settings_totp_sessions_invites.sql:60` | Policy checks `'RDDirector'` | `'R&DDirector'` | `FAIL` (`CAN-08`) |
| `server/src/database/migrations/019_collaboration_sharing_and_reviews.sql:91` | Policy checks `'RDDirector'` | `'R&DDirector'` | `FAIL` (`CAN-08`) |
| `server/src/database/migrations/011_community_moderation_and_trust.sql:43-46` | Legacy `'SUPER_ADMIN'`, `'COMPLIANCE_OFFICER'`, `'RD_DIRECTOR'`, `'UNIVERSITY_LEADERSHIP'` | Canonical enum strings *(superseded by `013_release_closure_rls_fix.sql:22-25`)* | `PASS` (fixed in `013`) |
| `server/src/database/migrations/006_rbac_memberships_and_lifecycles.sql:63-64` | Uses GUCs `app.user_id` / `app.user_role` | `app.current_user_id` / `app.current_user_role` | `FAIL` (`CAN-01`) |
| `server/src/database/migrations/008_schema_parity_and_rls_fix.sql:163-167,198-202` | Uses GUC `app.user_role` | `app.current_user_role` | `FAIL` (`CAN-01`) |
| `server/src/database/migrations/013_release_closure_rls_fix.sql:31-38` | Relaxes 8 tables to `NO FORCE ROW LEVEL SECURITY` | Documented justification or restore `FORCE` under non-owner app role | `FAIL` (`CAN-01`) |
| `server/src/database/migrations/016_*.sql` | `idempotency_keys`, `rate_limit_buckets` have no RLS enabled | Server-internal table policy / explicit non-client access boundary | `PARTIAL` (`S1-BE-15`) |
| `server/src/database/migrations/001`, `003`, `008` | RLS policies on `group_projects`, `project_members`, `workspace_comments`, `document_chunks`, `upload_artifacts` omit `status = 'ACCEPTED'` and/or `expires_at > NOW()` | Active membership predicate *(note: `015:45,71` already enforces `expires_at` on `workspace_documents`/`workspace_document_revisions`)* | `FAIL` (`CAN-01`, `S1-BE-15`) |
| `server/src/modules/auth/settings-security.controller.ts:108-113` | `CreateOrgInviteDto.role` `@IsIn` accepts `'Postdoctoral Fellow'`, `'Senior Scientist'`, `'Principal Investigator'`, `'Lab Administrator'` | `Object.values(UserRole)` | `FAIL` (`CAN-08`) |
| `client/lib/rbac.ts:18-20` | Maps aliases (`rddirector`, `rd_director`) on client | Server `roles.guard.ts:32` requires exact `UserRole` match (potential silent divergence) | `PARTIAL` |

---

## 4. Multi-Role Test Readiness Gap

`tests/e2e/helpers/auth-session.ts` currently provisions only a single `Researcher` account (`e2e.scholar@cambium.research`). Automated multi-role verification (`SuperAdmin`, `R&DDirector`, `PI`, `Researcher A`, `Researcher B`, `ExternalReviewer`) against isolated local PostgreSQL 16 is **`NOT IMPLEMENTED`** and scheduled for Sprint 2 Wave 4 (`CAN-10`).
