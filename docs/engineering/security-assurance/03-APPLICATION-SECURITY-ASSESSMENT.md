# 03 — Application Security Assessment

**Document ID:** `CAMBIUM-SEC-ASSURANCE-03`  
**Reference Frameworks:** OWASP Top 10 (2021) & OWASP ASVS *(used strictly as reference checklists — **no formal compliance or certification claimed**).*

| Control Area | Implementation Evidence | Verification Status | Remaining Gap / Note |
| :--- | :--- | :--- | :--- |
| **Injection (SQL / Command)** | TypeORM / parameterized queries (`$1`, `:id`). | Verified (static) | Maintain zero raw concatenation policy (`AGENTS.md` §4.2). |
| **XSS & Output Encoding** | React escaping; DOM-only receipt (`client/lib/billing/receipt.ts`); `sanitizeLlmMarkdownOutput()`. | Verified | Prod CSP retains `'unsafe-inline'` in `script-src`/`style-src` (`client/next.config.ts:100-108`). |
| **CSRF & CORS** | `server/src/main.ts:76-135` enforces `Origin`/`Referer` on cookie-only mutations + `CORS_ORIGIN` allowlist. | Verified (app) | No cryptographic CSRF token; `CORS_ORIGIN` fallback includes localhost if unset in prod. |
| **SSRF** | Unified `ssrf-validator.ts` (RFC1918, loopback, metadata, NAT64, IPv4-mapped IPv6, trailing-dot, DNS `lookup`); `redirect: 'error'` on `AlertNotifierService` & all 5 `S3` calls; `crawler-http.util.ts` pre-fetch check. | Verified (`p2-prog005-option-a.spec.ts`) | DNS rebinding TOCTOU remains partially open without an IP-pinned HTTP agent. |
| **Open Redirects** | `client/proxy.ts` uses `sanitizeInternalRedirect`; `saml.service.ts` checks `startsWith('/') && !startsWith('//')`. | Verified | None critical. |
| **Path Traversal** | `sanitizeFilename`, `assertSafeStorageKey`, `LocalDiskStorageProvider` `realpathSync` containment. | Verified | None critical. |
| **Request Validation** | Global `ValidationPipe` + all **`33` `@UsePipes`** enforce `whitelist`, `transform`, `forbidNonWhitelisted: true`. | Verified (`REMAINING_MISSING=0`) | `saml.controller.ts:47` & `chat.controller.ts:146,205` intentionally validate slug/`dm:`/`project:` formats instead of `ParseUUIDPipe`. |
| **Rate Limiting & Abuse** | Global `NetworkRateLimiterGuard` (`120/min`) + tight `@RateLimit` on `/auth/{register,login,forgot-password,verify-otp,reset-password}`, `/auth/2fa/{setup,verify,disable}`, `/assistant/{chat,stream}`. | Verified (metadata + unit) | Falls back to bounded in-memory maps if Redis is unavailable. |
| **Security Headers & CSP** | `X-Frame-Options: DENY`, `nosniff`, `COOP`, `Referrer-Policy`, `Permissions-Policy`, prod `HSTS` (`server/src/main.ts:58-69`), prod CSP omitting `'unsafe-eval'` (`client/next.config.ts:100-177`). | Verified | Add HSTS at Next.js/edge layer if not already injected by Vercel. |
| **PII Minimization** | Shared `sanitizePublicUser()` in `ProjectsService` (`getUserProjects`, `getProjectDetails`, `getProjectComments`) and `CommunityService.listReports`; `redactPiiForExternalLlm()` in chat, autocomplete, embeddings. | Verified | Audit any remaining secondary endpoints over time. |
