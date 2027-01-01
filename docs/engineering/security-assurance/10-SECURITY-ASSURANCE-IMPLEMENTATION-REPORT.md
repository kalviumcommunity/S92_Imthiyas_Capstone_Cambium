# 10 — Security Assurance Implementation Report

**Document ID:** `CAMBIUM-SEC-ASSURANCE-10`  
**Programme:** P2 Programme 005 (Option A + Full Sprints 1–4)

## 1. Completed Code & Infrastructure Improvements

| ID | Change Applied | Primary Files |
| :--- | :--- | :--- |
| **`P2-02`** | Shared `sanitizePublicUser()` applied across `ProjectsService` (`getUserProjects`, `getProjectDetails`, `getProjectComments`) and `CommunityService.listReports`. | `user-projection.util.ts`, `projects.service.ts`, `community.service.ts` |
| **`P2-03`** | Restored `forbidNonWhitelisted: true` across all **`33` `@UsePipes`** overrides (`REMAINING_MISSING=0`). Verified `saml.controller.ts:47` and `chat.controller.ts:146,205` intentionally validate slug / `dm:` / `project:` IDs. | `9` NestJS controllers |
| **`P2-04`** | Unified `ssrf-validator.ts` (NAT64, dotted/hex IPv4-mapped IPv6, `192.0.0.0/24`, `198.18.0.0/15`, trailing-dot/brackets, injectable DNS `lookup`) wired into `AlertNotifierService`, `S3CompatibleStorageProvider` (`redirect: 'error'` on all 5 `fetch()` calls + prod private block), and `crawler-http.util.ts`. | `ssrf-validator.ts`, `alert-notifier.service.ts`, `s3-compatible-storage.provider.ts`, `crawler-http.util.ts` |
| **`P2-16`** | Added `@RateLimit` (`10/60` setup, `5/60` verify/disable), TOTP step-replay guard (`RedisService` + bounded fallback), Redis-backed `pendingTotpSecrets`, and preserved `ServiceUnavailableException` (`503`) in `JwtAuthGuard`. | `settings-security.controller.ts`, `jwt-auth.guard.ts` |
| **AI Prompt & Output** | Escaped `params.query` in `buildGroundedRagPrompt()`, added passive-data rule in `buildAutocompletePrompt()`, extracted shared `redactPiiForExternalLlm()` + `sanitizeLlmMarkdownOutput()` (strips `<script>`, `<iframe>`, `javascript:` links, external image beacons), applied PII redaction to `GeminiEmbeddingService`, failed closed (`503`) when `workspaceId`/`artifactId` lacks authZ services, added `@RateLimit(20, 60)` on `/assistant/{chat,stream}`. | `pii-redactor.util.ts`, `ai-prompt-registry.ts`, `gemini-embedding.service.ts`, `assistant.service.ts`, `assistant.controller.ts` |
| **Uploads & Auth & Edge** | Filtered `PENDING_DELETE`/`DELETED`/`MISSING` in `UploadService.listArtifacts*` & `getArtifactMetadata`; added tight `@RateLimit` on `/auth/{register,login,forgot-password,verify-otp,reset-password}`; tightened Google `userinfo` to `email_verified === true`; called `clearLoginLockouts()` in `githubLogin()`; made `CloudflarePurgeService` fail closed (`false`) in prod when unconfigured. | `upload.service.ts`, `auth.controller.ts`, `auth.service.ts`, `cloudflare-purge.service.ts` |
| **Supply Chain & CI** | Added `npm ci --include=dev` in `render.yaml:14,76`; added `.github/dependabot.yml` and `nginx/.dockerignore`; quoted `"${ARGS[@]}"` array in `release-verify.yml`; added `nginx/Dockerfile` build + advisory CycloneDX SBOM export in `ci.yml`. | `render.yaml`, `.github/dependabot.yml`, `nginx/.dockerignore`, `.github/workflows/ci.yml`, `.github/workflows/release-verify.yml` |

## 2. Deliberately Preserved / Deferred Items

- **`server/package.json` (`@types/*`, `typescript`):** Kept unchanged in this turn so `server/package-lock.json` stays 100% consistent with `npm ci`. Safe to move in an atomic follow-up PR now that `render.yaml` uses `--include=dev`.
- **`RSK-12` (SAML 2.0):** Kept failing closed (`401`/`503`) in production (regression-tested).
- **`TOTP_ENCRYPTION_KEY`:** Kept as a startup warning until Render env var is verified populated.
- **No push/deploy executed** for the new P2-005 changes (waiting for explicit user approval).
- **Pre-existing unstaged files untouched:** `opportunities/page.tsx`, `use-current-time.ts`, `36-live-calendar-and-dates.spec.ts`.

## 3. Next Recommended Programme

**P2 Programme 006 — Performance Engineering, Caching Strategy & Application Responsiveness** *(after deploying `025`–`029` + P2-005 to Render and scheduling live PG16 `RSK-04` verification).*
