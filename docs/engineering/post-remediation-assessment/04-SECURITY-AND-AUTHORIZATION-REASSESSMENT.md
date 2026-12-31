# 04 — Security and Authorization Reassessment

**Document ID:** `CAMBIUM-SAR-2026-V2`  
**Baseline Commit:** `efa6d11` · **Auditor:** W1 (Security & AuthZ) + W3 (DB/RLS) + W4 (AI) + W5 (Ops)  
**Scope:** Independent source-code verification of authentication, tenant isolation, RBAC/ABAC, DB protections, TLS, XSS, CSRF/CORS, WebSockets, MFA, secrets, audit, billing, AI prompt injection, and storage permissions.

---

## 1. Two-Tenant Threat Matrix

| Attack Scenario | App-Layer Control (at `efa6d11`) | DB / RLS Backstop | Verdict & Evidence |
| :--- | :--- | :--- | :--- |
| **Tenant A reads/mutates Tenant B institutional data** (overview, funding, expenses, milestones, compliance, audit) | Fail-closed `organizationId` scoping via `assertTenantRecordAccess` (`institution-access.util.ts:23-62`), `audit.service.ts:112-129`, `funding.service.ts:227-244`, `execution-compliance.service.ts:212-226`. | **NONE (`RSK-04`)** | **Mostly blocked at app layer.** Gaps: `submitComplianceProtocol` skips `validateInstitutionLinkedFks` (`execution-compliance.service.ts:234-262`); `listRisks` joins mutable `users.organization_id` (`:171-174`); `targetGrantId` unchecked (`projects.service.ts:190,797`). |
| **Vertical privilege escalation via Org Invites** | `INVITE_ROLE_CEILING` + `assertCanInviteRole` (`authorization-policy.service.ts:144-196`, `settings-security.controller.ts:440`); `SuperAdmin` invites blocked; atomic `ACTIVE` membership upsert in `register()` (`auth.service.ts:264-322`). | **NONE (`RSK-04`)** | **Blocked while inviter exists.** Gap: `auth.service.ts:231-236` only re-checks status/org/ceiling inside `if (inviter)`. Also no `department_id` on `organization_invites` (`018:25-35`) and no existing-user invite accept flow. |
| **Unassigned `ExternalReviewer` accesses/reviews proposal or peer review** | `ProposalsService.assertActiveExternalAssignment` (`proposals.service.ts:57-97`); `PeerReviewController.submitEvaluation` locks `FOR UPDATE`, enforces COI & expiry (`peer-review.controller.ts:171-215`). | **Inactive** (mig `023` policies unused until `RSK-04` fixed) | **Blocked at app layer** (live PG16 test of mig `023` pending). |
| **Cross-tenant `PUBLIC` project / reporter PII leak** | `ProjectsService.getProjectDetails` (`projects.service.ts:281-340`) returns raw `User` entities; `CommunityService.listReports` (`community.service.ts:413-431`) omits `sanitizePublicUser`. | **NONE** | **Open P2 PII leak:** Exposes `email`, `city`, `country`, `tokenVersion`, `organizationId`, `departmentId` on default-`PUBLIC` projects to any authenticated user (no `passwordHash` because `select: false`). |
| **Client-side billing/plan/credit manipulation** | `useSubscriptionStore.ts` stores only `currency`/`billingCycle` (`:103-105`); `SubscriptionGuard` queries DB (`subscription.guard.ts:48-55`); `BillingService` enforces `PLAN_ENTITLEMENTS`, blocks `ENTERPRISE` (`403`) & `PAST_DUE` (`409`). | **Inactive** (mig `024` unused until `RSK-04` fixed) | **Blocked (server-authoritative).** Prod checkout returns `503` until real payment provider/webhooks integrate. |
| **Revoked/logged-out WebSocket session acts in `/chat`** | `ChatGateway.isSocketSessionActive` (`chat.gateway.ts:624-652`) checks `exp`, Redis `jti`, `user_sessions.revoked_at`, and `verifyActiveSessionState` across all 7 handlers; fails closed on error. | N/A | **Blocked at app layer** (single-replica only — `sectionLocks`/`roomPresence` are process-local). |
| **AI cross-tenant document leakage / prompt injection** | `DocumentRetrievalService.applyAuthorizationScope()` (`:193-227`) filters `PUBLIC | ownerId | workspace | org | shared` before similarity ranking; `ai-prompt-registry.ts:28-124` escapes tags & wraps `<untrusted_source_data>`. | **NONE (`RSK-04`)** | **Blocked at app layer.** Minor: `DocumentParserService.ingestDocumentChunks` lookup at `:199` omits `ownerId` (write/delete are scoped). |
| **Cron machine key bypass / privilege confusion** | `CronOrAdminGuard` enforces constant-time SHA-256 against `CRON_API_KEY_SHA256`/`CRON_API_KEY`, requires DI `JwtAuthGuard` (no revocation-blind fallback), uniform `401`. `IngestionController` keeps method-level guards so `JwtAuthGuard` doesn't concatenate. | N/A | **Blocked** (blocked operationally on PG migration-only DBs by missing `idx_bg_jobs_idemp`). |
| **SSRF via alert webhook or S3 endpoint** | `AlertNotifierService` checks IPv4/IPv6/mapped-IPv4/DNS, `redirect: 'error'`, no userinfo, no cooldown poison (`alert-notifier.service.ts:15-240`). | N/A | **Mostly blocked.** Gaps: DNS rebinding TOCTOU (`:126` vs `:211`), NAT64 (`64:ff9b::/96`), `S3CompatibleStorageProvider` lacks `redirect: 'error'` & DNS check, `validateSafeExternalUrl` has **`0` prod callers**. |

---

## 2. Status of `RSK-04` (Database-Level RLS Boundary)

> [!CAUTION]
> **`RSK-04` remains the single open P0 security defect.** PostgreSQL Row-Level Security provides **zero runtime protection** for API traffic at commit `efa6d11`.

- `server/src/database/rls-context.interceptor.ts:35` exits unless `ENABLE_RLS_INTERCEPTOR === 'true'`.
- **`getActiveRlsManager()` has `0` callers** across `server/src/` (and `request.rlsManager` written at `:59` is never read).
- **Circular recursion persists in `020_sprint2_rls_and_integrity.sql`:**
  - Lines `177–189`: `projects_member_access` on `group_projects` queries `project_members`.
  - Lines `199–215`: `project_members_scope` on `project_members` queries **both** `group_projects` and `project_members` itself → PostgreSQL `42P17` infinite recursion under any non-`BYPASSRLS` role.
  - Downstream tables (`upload_artifacts:147`, `workspace_comments:224`, `document_chunks:244`, `workspace_documents:270`, `workspace_document_revisions:296`) subquery `project_members` and inherit the recursion.
- **Note for `RSK-04` slice:** `analytics.controller.ts:178-184` queries `backup_runs` via bare `dataSource.query()` without setting `app.current_user_role = 'SuperAdmin'`, which will return `0` rows under a non-owner role once RLS activates.

---

## 3. Complete Remaining P0 / P1 Security Findings

| ID | Pri | Finding | Evidence (`file:line`) | Required Fix |
| :--- | :---: | :--- | :--- | :--- |
| **SEC-01** | **P0** | Inactive & circular recursive RLS (`RSK-04`) | `rls-context.interceptor.ts:35`; `020:177-215` | Non-recursive `SECURITY DEFINER` helpers, non-owner runtime DB role, route queries through `rlsManager`, fix `backup_runs` check context. |
| **SEC-02** | **P1** | `TOTP_ENCRYPTION_KEY` falls back to `getJwtSecret()` & unvalidated in `env.validation.ts` | `settings-security.controller.ts:45`; `env.validation.ts` | Require distinct `TOTP_ENCRYPTION_KEY` (≥ 32 bytes) in prod with key-rotation guide. |
| **SEC-03** | **P1** | Google OAuth2 `userinfo` access-token path skips `aud`/`azp` check | `auth.service.ts:572-591` | Call Google `tokeninfo` or restrict to verified ID tokens matching `GOOGLE_CLIENT_ID`. |
| **SEC-04** | **P1** | `forgotPassword()` account enumeration via `deliveryMode` (`'suppressed'` vs `'email'`) + ignores `res.success === false` | `auth.service.ts:1244,1292-1308` | Return uniform response payload and log delivery failure server-side. |
| **SEC-05** | **P1** | `submitComplianceProtocol` missing `validateInstitutionLinkedFks` | `execution-compliance.service.ts:234-262` | Validate `departmentId` & `projectId` belong to caller org before write. |
| **SEC-06** | **P1** | `targetGrantId` has zero existence/tenant check | `projects.service.ts:190,797` | Verify referenced opportunity exists and is visible to caller. |
| **SEC-07** | **P1** | `assertWorkspaceAccess` ignores `membership.revokedAt` | `authorization-policy.service.ts:407-419` | Reuse `isMembershipActive()` from `active-membership.util.ts:24`. |
| **SEC-08** | **P1** | `register()` wraps inviter re-validation inside `if (inviter)` | `auth.service.ts:227-246` | Fail closed if `invite.inviterId` is set and inviter row is missing/inactive. |
| **SEC-09** | **P1** | `pendingTotpSecrets` is process-local memory `Map` | `settings-security.controller.ts:185` | Store encrypted pending secrets in Redis/DB with TTL. |
| **SEC-10** | **P1** | SAML 2.0 regex XML-DSig & no DB provisioning (`RSK-12`, **gated `503` in prod**) | `saml.controller.ts:62-71`; `saml.service.ts:35,262-379` | Keep gated until `xml-crypto` DOM C14N + Redis replay + DB upsert land. |
| **SEC-11** | **P1** | `inviteUrl` skips `getSafeFrontendUrl()`; no CRLF strip on email headers | `settings-security.controller.ts:455-456`; `email.service.ts:68-74` | Reuse `EmailService.getSafeFrontendUrl()` and strip `\r`/`\n` from `to`/`subject`. |
| **SEC-12** | **P1** | Live Render production still serves `0bb97fb18e62` (pre-Slices 4–8!) | Probe `2026-12-31T06:35Z` (`appliedMigrations: 24`) | Unblock Render deploy so Slices 4–8 TLS, auth, audit, AI & cron fixes actually protect production. |

### Verified Resolved Security Controls
- **Zero `document.write` / `innerHTML`** across `client/` and `server/src/`; `dangerouslySetInnerHTML` limited to 3 static/escaped sites (`global-error.tsx:26`, `layout.tsx:124`, `page.tsx:48` escaping `<` as `\u003c`).
- **Zero `jwt.decode()`** in `server/src/`.
- **Zero `rejectUnauthorized: false` literals** in `server/src/` (non-prod explicit branch only).
- **Zero client bundle secret leaks** (`verify:secrets` `EXIT=0`).
