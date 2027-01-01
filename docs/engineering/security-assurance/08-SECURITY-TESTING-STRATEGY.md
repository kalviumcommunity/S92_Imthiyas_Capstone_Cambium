# 08 — Security Testing Strategy

**Document ID:** `CAMBIUM-SEC-ASSURANCE-08`  
**Honesty Note:** Passing automated unit/regression tests reduces known regressions but does **not** constitute an independent penetration test or formal security certification.

## 1. Security Test Layers

| Layer | Suite / Script | Key Negative Paths Covered |
| :--- | :--- | :--- |
| **Boundary & IAM (P0 Slice 1)** | `server/src/modules/auth/slice1-security-boundary.spec.ts` | Invite role ceiling, null-org rejection, cross-org role isolation, `PolicyGuard` query-param rejection. |
| **Resource AuthZ / BOLA (P0 Slice 2)** | `server/src/modules/auth/slice2-resource-authz.spec.ts` | Unassigned/revoked/expired reviewers, COI enforcement, cross-tenant opportunity/workspace denial. |
| **Billing Authority (Slice 3)** | `server/src/modules/billing/slice3-billing-integrity.spec.ts` | Server-authoritative entitlements, prod `503` checkout gate, atomic credit consumption. |
| **AppSec & Sessions (Slice 4)** | `server/src/modules/auth/slice4-appsec-hardening.spec.ts` | Signed logout, atomic reset, 2FA step-up, WS revocation, email escaping, TLS defaults. |
| **Audit Integrity (Slice 5)** | `server/src/modules/audit/slice5-audit-integrity.spec.ts` | Canonical `v2` payload recomputation, full `chain_seq` walk, operational DB failure honesty. |
| **AI Retrieval Integrity (Slice 6)** | `server/src/modules/ai/slice6-ai-integrity.spec.ts` | Embedding quarantine, fallback exclusion, cost-cap fail-closed behavior. |
| **Backup & Storage (Slice 7)** | `server/src/modules/upload/slice7-storage-durability.spec.ts` | Safe storage keys, upload rollback, S3 adapter safety, GDPR post-commit unlink. |
| **Ops & Cron RBAC (Slice 8)** | `server/src/common/telemetry/slice8-observability-jobs.spec.ts` | `CronOrAdminGuard`, `IngestionController` metadata check, timeout-to-`DEAD`, SSRF alert block. |
| **BL-05 / BL-09 & RSK-04** | `programme0-bl05-bl09.spec.ts`, `rsk04-non-recursive-rls.spec.ts` | Revoked workspace access, `aud`/`azp`, uniform forgot-password, CR/LF strip, fail-closed `pgAcquire`, `029` static RLS recursion check. |
| **P2-005 Option A** | `server/src/security/p2-prog005-option-a.spec.ts` | `sanitizePublicUser` PII stripping, NAT64/IPv6/trailing-dot SSRF, S3 `redirect: 'error'`, 2FA `@RateLimit` + TOTP replay, `JwtAuthGuard` `503`, SAML prod `401`/`503`. |
| **P2-005 Assurance Suite** | `server/src/security/p2-prog005-assurance.spec.ts` | Prompt-injection delimiter escaping (chunks + query + autocomplete), citation stripping, tool allowlist & budget 4, LLM HTML/image-beacon sanitization, embedding PII redaction, fail-closed missing authZ DI, auth/assistant `@RateLimit`, `PENDING_DELETE` filtering, Cloudflare prod fail-closed, Google `email_verified === true`. |
| **CI Gates** | `.github/workflows/ci.yml` | Gitleaks `8.21.2` SHA-256 history scan, `npm audit --omit=dev`, `verify-client-bundle-secrets.mjs`, `verify-env.mjs`, `verify-docs.mjs`, Docker builds (server/client/nginx), advisory CycloneDX SBOM. |

## 2. Missing Verification Requiring Linux/CI

1. **Live PG16 2-tenant RLS denial test** against migrations `001`–`029` using a non-superuser runtime DB role (`RSK-04`).
2. **Live PG16 backup/restore drill** (`scripts/verify-backup-restore-drill.mjs`).
3. **Resolving the `11` skipped Playwright E2E specs** requiring seeded roles & `E2E_SEED_PASSWORD` (`P2-002`).
4. **Container CVE scanning** (Trivy/Grype) on built images.
