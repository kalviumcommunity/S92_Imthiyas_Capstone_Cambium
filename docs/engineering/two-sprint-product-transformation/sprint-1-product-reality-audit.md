# Sprint 1 — Product Reality Audit

> **Programme:** Cambium Research — Two-Sprint Multi-Agent Product Engineering Programme
> **Branch:** `engineering/two-sprint-product-transformation` · **Baseline Commit:** `f245237` (`origin/main`)
> **Mode:** **READ-ONLY AUDIT** — Zero edits to `client/`, `server/`, `tests/`, `scripts/`, or `.github/`.
> **Audit Date:** 2026-12-25 · **Cost Constraint:** `₹0` additional recurring expenditure.
> **Independent Sign-Off:** `@verifier` (Swarm board `#15`) — **COMPLETE**

---

## 1. Executive Summary

Sprint 1 audited Cambium Research across product UX, identity/RBAC/RLS security, backend persistence and collaboration, database migrations `001`–`019`, CI/CD pipelines, backup/restore scripts, and test coverage. Four specialist auditors (`@product-ux-browser`, `@identity-authz-sec`, `@backend-db-collab`, `@reliability-qa`) produced source-verified and safe live findings, which `@verifier` independently challenged, deduplicated, and signed off.

**Headline verdict: `NO-GO` for production feature expansion until Sprint 2 Waves 1–4 close the verified stop-ship gaps.** While public pages load cleanly on Vercel (`200 OK`, zero console errors, zero horizontal overflow), core unit/doc checks pass (`25/25` Jest suites / `153/153` tests; `41/41` docs valid), and foundational auth/tenant modules are structurally sound, independent verification confirmed **2 P0 defects** and **14 P1 defects** (`CAN-01` through `CAN-16`) spanning runtime RLS enforcement, revoked-member data exposure, auth lifecycle gaps, broken real-time DMs, unused sharing enforcement, misleading mocked UI workflows, Redis/BullMQ misconfiguration, silent backup/restore failures, and a persistent GitHub Actions Playwright E2E failure.

---

## 2. Canonical Finding Counts (Post-Verification)

| Severity | Count | Canonical IDs | Primary Risk Theme |
| :--- | :---: | :--- | :--- |
| **P0** | **2** | `CAN-01`, `CAN-03` | Inert runtime RLS (`withRlsContext` never called in prod) + revoked/non-`ACCEPTED`/expired members retain access to workspace uploads, AI RAG chunks, and REST `project:` chat |
| **P1** | **14** | `CAN-02`, `CAN-04`–`CAN-16` | Broken sharing (`owner_id` crash + zero enforcement), invitation self-reinstatement, blocked WS DMs + silent message loss, missing peer-review assignment/COI checks, auth lifecycle flaws, `'RDDirector'` RLS mismatch, non-atomic doc versioning, CI E2E failure + coverage gaps, rate-limiter ordering, BullMQ connection sharing, `render.yaml` Redis misconfig, broken backup/restore scripts, live `/institution` `404`, mocked core UI screens |
| **P2** | **14** | `S1-SEC-07,09,10`, `S1-BE-08..14`, `S1-QA-06,10`, `S1-UX-02,08..14` | Workspace/chat parity, creator PII projection, missing-user fail-open, notification bypass, localStorage desks, Docker build args, `/contact` form labels & landmark, public CTA gating |
| **P3** | **6** | `S1-SEC-12`, `S1-UX-15..19` | Non-prod billing claim trust, `/about` landmark, `/` search label & 4 `alt` attributes, `/notifications` debug button, inconsistent index count copy, recovery flow notes |

*One auditor claim inside `S1-QA-04` (that migration `010` lacks `UNIQUE (document_id, version)`) was **REJECTED** by `@verifier`: `015_integrity_and_reliability_constraints.sql:19-20` creates `uq_workspace_doc_revisions_doc_ver`.*

---

## 3. Verified Strengths

- **Public Vercel deployment (`https://cambium-research.vercel.app`)**: `/`, `/about`, `/pricing`, `/contact`, `/sign-in`, `/sign-up`, `/forgot-password`, `/verify-otp`, `/reset-password`, `/careers`, `/privacy`, `/terms`, `/status`, `/institution-sso`, `/disclaimer`, `/maintenance`, and `/welcome` all return `HTTP 200` with zero console errors, zero page errors, zero failed subrequests, and zero horizontal overflow on desktop (`1440×900`) and mobile (`390×844`).
- **Route protection**: All 28 checked protected routes return `HTTP 307` redirecting unauthenticated visitors to `/sign-in?redirect=...&notice=auth_required`.
- **Landing assets**: All checked images/SVGs (`/landing/dandelion-puffball.png`, `/Profile.png`, `/landing/monarch-butterfly.png`, `/backgrounds/cambium-river-delta.webp`, `/public_logo/cambium-logo-{light,dark}.svg`) return `HTTP 200`.
- **Well-guarded backend modules**: `users`, `notifications`, `institution`, `funding`, `proposals`, `compliance`, `audit`, `telemetry`, `ingestion`, `outbox`, `perf`, `community` (after `013`), `connections`, `bookmarks`, and `privacy` apply explicit guards and ownership/tenant checks.
- **Automated baseline**: `ws1-security-trust.spec.ts` (`6/6` `PASS`), root Jest (`25/25` suites, `153/153` tests `PASS`), and `node scripts/docs/verify-docs.mjs` (`41/41` files, `0` errors `PASS`).
- **5 of 6 GitHub Actions CI jobs pass on `f245237`**: Root Jest, Backend API, PG16 Migration Gate, Frontend UI, and Production Dependency/Secret/Env Audit.

---

## 4. What Is Actually Broken vs Mocked vs Unverified

### Broken in Real Code (`FAIL`)
1. **Runtime RLS isolation (`CAN-01`, `CAN-08`)**: `withRlsContext` (`rls-context.util.ts:15-29`) has zero runtime callers outside `ws1-security-trust.spec.ts`; GUC names drift (`app.user_id`/`app.user_role` vs `app.current_user_id`/`app.current_user_role`); 8 tables use `NO FORCE ROW LEVEL SECURITY`; migrations `017`, `018`, `019` check `'RDDirector'` instead of `'R&DDirector'`.
2. **Access boundaries on collaborative resources (`CAN-03`, `CAN-04`, `CAN-06`)**: `UploadService`, `AssistantService`, and `ChatController` (`project:` rooms) omit `status = 'ACCEPTED'` and/or `expiresAt`/`revokedAt`; `ProjectsService.respondToInvitation` lacks a `status === 'INVITED'` guard; `PeerReviewController.submitEvaluation` lacks assignment and COI (`author_id`) checks.
3. **Sharing, real-time DMs, and concurrent docs (`CAN-02`, `CAN-05`, `CAN-09`)**: `SharingService.createShare` queries nonexistent `upload_artifacts.owner_id` (real column `uploader_id`) and `canAccessResource()` is unused outside `sharing/`/`search.service.ts`; `ChatGateway` rejects all `dm:` rooms and swallows DB errors while returning `success: true`; `updateWorkspaceDocument` does non-atomic read-check-save and hits a `500` unique constraint error instead of `409`.
4. **Auth lifecycle defects (`CAN-07`)**: `POST /api/auth/invites` lacks RBAC guard and calls nonexistent `emailService.sendEmail()` (real method: `sendMail`); `register()` ignores invite role; `totp_secret` is plaintext with fail-open DB catch and no lockout; `JwtAuthGuard` ignores `user_sessions.revoked_at` (`sid`); `resetPassword()` omits `revokeAllDbSessions()`; non-atomic refresh/OTP checks; non-prod ORCID bypass and SAML unsigned/regex XML-DSig handling.
5. **Infrastructure, Redis, BullMQ, CI, and backups (`CAN-10`–`CAN-14`)**: `NetworkRateLimiterGuard` runs before `JwtAuthGuard` (`req.user` is always `undefined`); BullMQ shares 1 `ioredis` connection across 4 queues and blocking workers with `retryStrategy: () => null`; `render.yaml` nests Redis under `databases:` with `allkeys-lru` and leaves `http://localhost:3000` in prod `CORS_ORIGIN`; backup/restore scripts have JSONB array/`DO $$`/transaction bugs and `.sh` scripts exit `0` on mock/skip; CI E2E fails on `f245237` (9m41s).
6. **Public broken route (`CAN-15`)**: `/institution` returns `HTTP 404` on live Vercel; linked from `LandingMegaNav.tsx:424` and `page.tsx:3141,3231,3961`.

### Mocked or Disconnected (`MOCKED` / `NOT IMPLEMENTED` in UI)
- **`/contact`**: Writes only to `localStorage["cambium_inquiries_log"]` after `setTimeout(700)` while showing a success message (`CAN-16`).
- **`/messages`**: Prepends fake `INITIAL_SCHOLARS` (sandbox ORCID) and `INITIAL_MESSAGES` addressed to `"Imthiyas"`, hardcodes `senderName: "Imthiyas"`, and joins rejected `"direct_messages"` WS room (`CAN-05`, `CAN-16`).
- **`/workspace`**: 45s fake auto-save `setInterval` and fake Postgres replica sync toast; `CollaborativeProjectsDesk` and `ProposalDraftsDesk` silently fall back to `localStorage`; `workspace_documents` (`expectedVersion`) has zero UI callers (`CAN-09`, `CAN-16`).
- **`/settings`**: Defaults ORCID to sandbox `0000-0002-1825-0097`, merges hardcoded `members`, renders hardcoded `pubs`/`auditEvents`, and keeps 3 `"Preview only"` buttons (`CAN-16`).
- **`/peer-review`**: Hardcodes `CAMBIUM-MS-9204`, static scores, `CO_AUTHORS`, and static COPE metrics; `GET/POST /assignments` has zero UI callers (`CAN-06`).
- **Additional `localStorage`-only / mocked views**: `/workspace/upload` (`SEED_ARTIFACTS`), `/lab`, `/dashboard` (static feed + dead Comments/Repost buttons), `/community`, `/portfolio` (hardcoded `"Imthiyas, Ph.D."`), `/grants`, `/data-management`, `/profile`, `/welcome`, `/reader`, and `command-palette.tsx` (never calls `/api/v1/search`).

### Honestly Unverified (`NOT VERIFIED`)
- Exact failing spec line in GitHub Actions `Playwright E2E & Accessibility Suite` (run `51627706096`, artifact `playwright-report` `17785489675`) and `release-verify.yml` (`51627703573`) — raw logs/artifacts require GitHub login.
- Authenticated browser runtime checks on protected routes (`/dashboard`–`/portfolio`) — read-only unauthenticated live checks only; no credentials used.
- Full `npm --prefix server run test` and local Playwright suite — port `3000` is occupied by an unrelated local project and was left untouched.
- Live PostgreSQL catalog parity against migrations `001`–`019` — no `.env` inspected, no production DB accessed.
- Real-human usability testing, NVDA/VoiceOver screen-reader walkthrough, and authenticated dark-mode contrast checks.

---

## 5. Sprint 1 Deliverable Index

- [user-journey-matrix.md](file:///d:/01_PROJECTS/ACTIVE/S92_Imthiyas_Capstone_Cambium/docs/engineering/two-sprint-product-transformation/user-journey-matrix.md)
- [rbac-permission-matrix.md](file:///d:/01_PROJECTS/ACTIVE/S92_Imthiyas_Capstone_Cambium/docs/engineering/two-sprint-product-transformation/rbac-permission-matrix.md)
- [defect-register.md](file:///d:/01_PROJECTS/ACTIVE/S92_Imthiyas_Capstone_Cambium/docs/engineering/two-sprint-product-transformation/defect-register.md)
- [architecture-and-data-flow.md](file:///d:/01_PROJECTS/ACTIVE/S92_Imthiyas_Capstone_Cambium/docs/engineering/two-sprint-product-transformation/architecture-and-data-flow.md)
- [test-evidence.md](file:///d:/01_PROJECTS/ACTIVE/S92_Imthiyas_Capstone_Cambium/docs/engineering/two-sprint-product-transformation/test-evidence.md)
- [sprint-2-remediation-plan.md](file:///d:/01_PROJECTS/ACTIVE/S92_Imthiyas_Capstone_Cambium/docs/engineering/two-sprint-product-transformation/sprint-2-remediation-plan.md)

---

## 6. Sprint 1 Exit Gate & Go/No-Go

| Gate Criterion | Result |
| :--- | :--- |
| Zero edits to application code (`client/`, `server/`, `tests/`, `scripts/`, `.github/`) | `PASS` (`git status --short` clean prior to report generation) |
| All 4 audit domains reported + independent `@verifier` sign-off complete | `PASS` (Swarm board `#11`–`#15`) |
| Contradicted/overstated claims rejected or adjusted explicitly | `PASS` (`S1-QA-04` uniqueness claim rejected; severities calibrated) |
| Ready to begin Sprint 2 Waves 1–4 upon explicit user approval | `GO FOR SPRINT 2` (awaiting user sign-off; do NOT auto-start) |
