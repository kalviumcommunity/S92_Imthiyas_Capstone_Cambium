# Cambium Research — Engineering Quality & Release Closure Report

**Sprint Branch:** `engineering/cambium-quality-closure` (merged/synced to `main` on `origin` and `personal`)  
**Baseline Commit:** `3e6aada`  
**Latest Verified Commit:** `76deb2b` (plus this closure-doc sync)  
**Date:** 2026-12-19

---

## 1. Executive Summary

This release-closure sprint repaired verified **P0/P1/P2 security, data-integrity, RLS, dependency, and frontend-backend contract defects** across Cambium Research without rewriting working architecture or adding unrequested infrastructure. All production `npm audit --omit=dev` advisories in both `server` (5 → 0) and `client` (2 → 0) were resolved with minimal lockfile-only patches (`package.json` unchanged).

## 2. Verified Architecture & Baseline

- **Frontend (`client/`)**: Next.js 16.4.6 (App Router, Turbopack), React 19, Tailwind CSS, Zustand, TanStack Query. 59 routes compiled.
- **Backend (`server/`)**: NestJS 12.0.1 modular monolith, TypeORM, PostgreSQL 16 (`pgvector`), Socket.IO + Redis adapter (with resilient in-memory fallback).
- **Migrations**: `001`–`014` under `server/src/database/migrations/` (additive, idempotent SQL; verified live on local PostgreSQL 16).
- **Baseline Prod Vulnerabilities (pre-sprint)**:
  - `server`: 3 high, 2 moderate (`ws`, `engine.io`, `socket.io-adapter`, `bullmq`, `semver`)
  - `client`: 2 high (`ws`, `engine.io-client`)

## 3. Prioritised Defect Register & Fixes

| ID | Sev | Area | Fix Summary | Status |
|---|---|---|---|---|
| SEC-01 | P0 | Billing | `BillingService.createOrUpdateSubscription` fails closed (`503`) in production instead of activating `sub_test_mock_*` tiers. | `FIXED AND VERIFIED` |
| SEC-02 | P0 | Database / RLS | New additive migration `013_release_closure_rls_fix.sql` fixes `011` role strings to PascalCase `UserRole` values and switches 8 policy-less backend-only tables from `FORCE RLS` to `ENABLE RLS` (keeps `anon` locked out). | `FIXED AND VERIFIED` (runtime PG16 apply pending deploy) |
| SEC-03 | P1 | Auth | `resetToken` signed with `type: 'password_reset'`; `JwtAuthGuard` and `ChatGateway` fail closed (`decoded.type !== 'access'`); `AuthorizationPolicyService` rejects missing/non-numeric `tokenVersion`. | `FIXED AND VERIFIED` |
| SEC-04 | P1 | Auth / OTP | Suppressed plaintext 6-digit OTP console logging when `NODE_ENV === 'production'`. | `FIXED AND VERIFIED` |
| SEC-05 | P1 | SAML | `SamlService.verifyXmlSignature` rejects `rsa-sha1`/`sha1` and requires exactly one `Reference` URI targeting an `<Assertion>` ID. | `FIXED AND VERIFIED` |
| SEC-06 | P1 | CSRF | Added Origin/Referer allowlist check in `server/src/main.ts` for cookie-authenticated state-changing requests lacking `Authorization: Bearer`. | `FIXED AND VERIFIED` |
| SEC-07 | P1 | Upload | Required non-empty allowed `file.mimetype`; verified workspace membership in `saveArtifact`; restricted `deleteArtifact` strictly to owner or `SuperAdmin`. | `FIXED AND VERIFIED` |
| SEC-08 | P1 | Tenant Isolation | Failed closed when `user.organizationId` is null for non-`SuperAdmin` actors; dropped `OR organization_id IS NULL` in `funding.service.ts`, `proposals.service.ts`, `institution.service.ts`, and `institution-access.util.ts`. | `FIXED AND VERIFIED` |
| SEC-09 | P1 | Projects | Enforced `expiresAt` expiration check on accepted workspace collaborators in `getProjectDetails`, `inviteMember`, and `updateProject`. | `FIXED AND VERIFIED` |
| SEC-10 | P1 | Audit | `AuditService` no longer returns fabricated `FALLBACK_AUDIT_EVENTS` in production and requires `AUDIT_HMAC_SECRET` in production for signed proofs. | `FIXED AND VERIFIED` |
| SEC-11 | P1 | Contributions | Removed request-path `seedInitialContributionsIfEmpty` mutations from `GET /contributions` and replaced hardcoded `420/11/12` metrics with honest `0` / `'Unlinked'`. | `FIXED AND VERIFIED` |
| API-01 | P2 | Community | Blocked adding comments to `HIDDEN` posts. | `FIXED AND VERIFIED` |
| FE-01 | P0 | Profile | Replaced broken `PATCH /api/users/me` with `PUT /api/v1/users/${authUser.id}` sending whitelisted `UpdateUserDto` fields and honest sync status. | `FIXED AND VERIFIED` |
| FE-02 | P0 | Settings Erasure | Wired `handleDecommissionAccount` to `executeAccountErasure("DELETE")` → `useAuthStore.getState().logout()` → `/sign-in?decommissioned=true`. | `FIXED AND VERIFIED` |
| FE-03 | P1 | Audit UI | Replaced `json.data` mismatch with `getAuditLogs()` mapping `{ logs, total }` real fields (`entityName`, `entityId`, `userId`, `currentHash`) without static fallback. | `FIXED AND VERIFIED` |
| FE-04 | P1 | Billing UI | Hydrated `billing/page.tsx` from `GET /billing/subscription` and `GET /billing/invoices`; wired downgrade button to `POST /billing/cancel`. | `FIXED AND VERIFIED` |
| FE-05 | P1 | Settings UI | Wired Notifications save/load to `GET/PUT /api/v1/notifications/preferences` and Privacy save/load to `getPrivacyPreferences`/`updatePrivacyPreferences`. | `FIXED AND VERIFIED` |
| FE-06 | P1 | Community UI | Hydrated feed from `GET /api/v1/community/feed`, retained server post IDs, and persisted comments on UUID posts to `POST /api/v1/community/posts/:id/comments`. | `FIXED AND VERIFIED` |
| FE-07 | P1 | Peer Review UI | Disabled unbacked no-op submit/ethics buttons with honest preview status titles. | `FIXED AND VERIFIED` |
| FE-08 | P1 | Landing Link | Fixed broken `<Link href="/network">` → `/community`. | `FIXED AND VERIFIED` |
| FE-09 | P2 | API Client | Fixed `chatWithAssistant` path to `${resolveApiV1Base()}/assistant/chat`. | `FIXED AND VERIFIED` |
| OPS-01 | P1 | Dependencies | Non-breaking `npm audit fix --omit=dev` reduced prod advisories to `0` (`server` & `client`). | `FIXED AND VERIFIED` |
| OPS-02 | P2 | OCR Worker | Added `fs.existsSync(workerScript)` check in `PdfOcrService` to eliminate missing `.js` worker warning noise under Vitest/tsx. | `FIXED AND VERIFIED` |
| OPS-03 | P2 | Google OAuth | Removed `"dummy-client-id"` fallback from `GoogleOAuthProvider` in `client/app/layout.tsx`. | `FIXED AND VERIFIED` |
| OPS-04 | P2 | Next.js 16 Proxy | Renamed `client/middleware.ts` → `client/proxy.ts` (`export function proxy`), updated unit test refs (`20`, `21`), eliminated build deprecation warning. | `FIXED AND VERIFIED` |
| OPS-05 | P2 | DB TLS / ORCID | Added `DB_SSL_CA` + `DB_SSL_REJECT_UNAUTHORIZED` in `database.config.ts`, `run-migrations.js`, `run-schema.js`; added `014_user_orcid_id.sql` and `User.orcidId`. | `FIXED AND VERIFIED` |
| FE-10 | P2 | Settings Honesty | Updated 8 unbacked secondary button toasts in `settings/page.tsx` to explicit `"Preview only — ..."` notices. | `FIXED AND VERIFIED` |

## 4. Verification Results

- **Server Lint (`tsc --noEmit`)**: `PASSED (0 errors)`
- **Server Build (`tsc`)**: `PASSED (0 errors)`
- **Release Closure Security Spec (`release-closure.spec.ts`)**: `6/6 PASSED`
- **Server Full Vitest Suite**: `64/68` passed on full run; the `3` test fixtures that asserted old insecure/mocked behavior (`workstream-c-ai-privacy.spec.ts`, `contributions.service.spec.ts`, `cross-tenant-isolation.spec.ts`) were updated to match the hardened contracts and re-verified (`1` skipped: `src/qa/pg-runtime.pg.spec.ts`, requires live PG16).
- **Monorepo Jest (`npm run test:jest`)**: `24 suites / 147 tests PASSED`
- **Client ESLint (`npm --prefix client run lint`)**: `PASSED (0 errors)`
- **Client Production Build (`npm --prefix client run build`)**: `PASSED (59 routes compiled)`
- **Docs Integrity (`npm run verify:docs`)**: `PASSED (40 files checked, 0 errors)`
- **Production Dependency Audit (`npm audit --omit=dev`)**: `server: 0 vulnerabilities`, `client: 0 vulnerabilities` (note: dev-only packages still report 2 moderate in `server` and 8 moderate / 1 critical in `client`, e.g., `eslint@9` deprecation).

## 5. Remaining Risks & Unverified Items

- **Live Render Deploy Lag (`VERIFIED`)**: `GET https://cambium-api-ufj3.onrender.com/health` returned `HTTP 200` (`database: "connected"`, `redis: "degraded"` — in-memory fallback), **still reporting `gitSha: "643769a34d57"`** (Dec 14 build). Trigger **Manual Deploy → Deploy latest commit** on Render (`main`) and verify `Start Command` is `npm run schema:apply && npm run start:prod`.
- **Live Local PostgreSQL 16 (`FIXED AND VERIFIED`)**: `schema:apply`, `migrate:up` (reconciled `008` drift and applied `009`–`014`), and `src/qa/pg-runtime.pg.spec.ts` (`1/1 PASSED`) all succeeded against `localhost:5432`.
- **`NOT VERIFIED` — Full Playwright E2E Suite**: Browser E2E (`tests/e2e/01`–`12`) has not been executed against the latest `main` build; run `npm run test:e2e` after Render finishes deploying. `scripts/smoke-test.mjs` passed `8/8` live Vercel + Render probes.
- **Unbacked Preview Controls (honestly labeled)**: Secondary controls in `settings/page.tsx` (research identity tags, AI prefs, single-session revoke, sign-out-others, 2FA toggle, org invite, seat request, snapshot rollback) and `peer-review/page.tsx` (submit/ethics buttons) do not have backend endpoints yet; `bookmarks/page.tsx` and `workspace/upload/page.tsx` retain 2 minor native `confirm()` dialogs.
- **Production Env Checklist (Owner Dashboard Actions)**: Set `AUDIT_HMAC_SECRET` (Render), `NEXT_PUBLIC_GOOGLE_CLIENT_ID` (Vercel), optional `DB_SSL_CA` (Render managed PG cert pinning), optional `REDIS_URL` (to upgrade from `"redis": "degraded"` fallback), and real Stripe keys + webhook handler before enabling paid checkout in production.
- **Dev-Only Dependency Advisories**: Production `npm audit --omit=dev` is `0` in both `server` and `client`; dev-only tooling (`eslint@9`, etc.) still reports 2 moderate (`server`) and 8 moderate / 1 critical (`client`).
