# Sprint 1 — 02: Trust Boundary & Data Flow Map

**Programme:** P2 Programme 005 — Security Architecture, Threat Modelling & Application Security Assurance  
**Baseline:** `aae8397` + local P2-005 hardening

---

## 1. End-to-End Trust Boundary Diagram

```mermaid
flowchart LR
  B["TB1: Untrusted Browser<br/>Next.js 16.4.6 + client/proxy.ts"] -->|HTTPS, HttpOnly Cookies / Bearer JWT| E["TB2: Edge / API Perimeter<br/>CORS, CSRF Origin, RateLimit, ValidationPipe"]
  E --> IAM["TB3: Identity & Session<br/>JwtAuthGuard, PolicyGuard, 2FA, Lockout"]
  IAM --> APP["TB4: Domain Services<br/>Tenant/Org/Resource AuthZ + PII Projection"]
  APP -->|TLS, pool_mode=transaction| DB[("TB5: PostgreSQL 16 + pgvector<br/>App-scoped; RLS 029 opt-in")]
  APP -->|TLS / bounded memory fallback| RD[("TB6: Redis / BullMQ<br/>JTI blacklist, rate limits, TOTP replay")]
  APP -->|assertSafeStorageKey + redirect:error| ST["TB7: Artifact Storage<br/>LocalDisk or S3-compatible"]
  APP -->|Untrusted chunks + PII redaction + Tools=4| AI["TB8: Gemini / RAG Pipeline<br/>Prompt delimiters + Citation verifier"]
  APP -->|ssrf-validator + Retry + Timeout| EXT["TB9: External APIs & Webhooks<br/>arXiv, CrossRef, OpenAlex, Resend, Alerts"]
  OAUTH["TB10: External IdPs<br/>Google, ORCID, GitHub, SAML (Gated 503)"] --> IAM
  CI["TB11: GitHub Actions CI<br/>SHA-pinned, Gitleaks, npm audit, SBOM"] -.->|Build/verify only| E
```

---

## 2. Trust Boundary Catalog

| Boundary | Components Crossed | Enforced Controls | Known Residual Gap |
| :--- | :--- | :--- | :--- |
| **TB1 → TB2** | Browser ↔ Nginx / Render / NestJS | CSP (`client/next.config.ts`), HSTS (`server/src/main.ts`), `CORS_ORIGIN`, cookie-CSRF `Origin`/`Referer` check, `2mb` JSON limit, `50MB` upload cap, global `ValidationPipe` + all `33` `@UsePipes` with `forbidNonWhitelisted: true`. | Prod CSP retains `'unsafe-inline'` in `script-src`/`style-src`; no cryptographic CSRF token; non-`HttpOnly` `cambium_token` cookie for Edge `proxy.ts`. |
| **TB2 → TB3** | Request ↔ `JwtAuthGuard` / `AuthController` / `SettingsSecurityController` | `HS256` pinned, `type === 'access'`, Redis `jti` blacklist, `user_sessions.revoked_at`, `tokenVersion` + live DB hydration, `503` on DB error, tight `@RateLimit` on auth & 2FA endpoints, TOTP step-replay protection. | GitHub/ORCID lack `state`/PKCE & `redirectUri` origin allowlist; `TOTP_ENCRYPTION_KEY` is a prod warning fallback to `JWT_SECRET`. |
| **TB3 → TB4** | Authenticated user ↔ Domain services | `resolveEffectiveRoles()`, `PolicyGuard` (no query-string `organizationId`), `assertTenantRecordAccess()`, `INVITE_ROLE_CEILING`, `assertWorkspaceAccess()` (`isMembershipActive`), shared `sanitizePublicUser()` projections (`P2-02`). | Email verification flow (`OtpPurpose.EMAIL_VERIFY`) not wired yet. |
| **TB4 → TB5** | Domain services ↔ PostgreSQL 16 | Parameterized SQL / TypeORM, TLS `rejectUnauthorized: true`, mig `025` append-only audit triggers, mig `026` embedding quarantine, mig `029` non-recursive RLS helpers. | Runtime RLS inactive (`RSK-04`: `0` callers of `getActiveRlsManager()`, owner/superuser DB role). |
| **TB4 → TB6** | Domain services ↔ Redis / BullMQ | `RedisService` reconnect & `destroyed` safety, atomic `setIfNotExists` for refresh rotation, reset JWT `jti`, and TOTP replay. | Single-replica fallback maps weaken multi-instance lockout/replay if Redis is down. |
| **TB4 → TB7** | `UploadService` ↔ LocalDisk / S3 | Extension + MIME + magic-byte checks, `sanitizeFilename`, `assertSafeStorageKey`, `realpathSync` containment, `nosniff` + `attachment`, S3 `redirect: 'error'` + prod private-endpoint block. | No automated `PENDING_DELETE` sweeper yet; Render local disk is ephemeral unless S3 backend configured. |
| **TB4 → TB8** | `AssistantService` / `GeminiEmbeddingService` ↔ Gemini API | `AiToolRegistry` (4 tools, budget 4), `escapeSourceDelimiter` (chunks + query + autocomplete), `redactPiiForExternalLlm` (chat, autocomplete, embeddings), `CitationVerifierService`, `sanitizeLlmMarkdownOutput`, fail-closed `AI_DAILY_COST_CAP_USD`, consent & `RESTRICTED` gates. | Gemini `systemInstruction` concatenated in single `role: 'user'` message; `HybridSearchService` queries opportunities globally (safe only while public). |
| **TB4 → TB9** | Services ↔ Scholarly APIs / Webhooks / Email / Cloudflare | Unified `ssrf-validator.ts` (RFC1918, loopback, metadata, NAT64, IPv4-mapped IPv6, DNS lookup), `AlertNotifierService` `redirect: 'error'`, `EmailService` CR/LF stripping + escaping + prod fail, `CloudflarePurgeService` prod fail-closed. | DNS rebinding TOCTOU mitigated only partially without IP-pinned HTTP dispatcher. |
| **TB10 → TB3** | External IdPs ↔ `AuthService` / `SamlController` | Google `tokeninfo` `aud`/`azp` + strict `email_verified === true`; ORCID code exchange + ID match; GitHub verified email + `clearLoginLockouts`; SAML prod gate (`401`/`503`). | SAML regex XML-DSig & in-memory replay block enabling `SAML_VERIFIED_XML_CRYPTO` (`RSK-12`). |
| **TB11 → Runtime** | GitHub Actions ↔ Repos/Images | `permissions: contents: read`, 40-char SHA-pinned actions, SHA-256-verified Gitleaks `8.21.2`, `npm audit --omit=dev`, `nginx/Dockerfile` CI build, advisory CycloneDX SBOM, `.github/dependabot.yml`. | `release-verify.yml` decoupled from `ci.yml`; no Trivy image scan yet; `@types/*`/`typescript` still in `server` `dependencies` (safe to move now that `render.yaml` uses `--include=dev`). |
