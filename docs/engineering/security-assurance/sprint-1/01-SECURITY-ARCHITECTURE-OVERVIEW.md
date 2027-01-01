# Sprint 1 — 01: Security Architecture Overview

**Programme:** P2 Programme 005 — Security Architecture, Threat Modelling & Application Security Assurance  
**Baseline Commit:** `aae8397` (`origin/main`) + local P2-005 Option A & Sprint 2–3 hardening (uncommitted)  
**Live Backend Note:** Render production backend remains at `0bb97fb18e62` (`appliedMigrations: 24`); local code includes migrations `001`–`029` and Slices 4–8 + `BL-05`/`BL-09` + P2-005 hardening.  
**Notice:** This document avoids publishing secrets, credentials, or actionable exploit payloads.

---

## 1. Protected Assets Inventory

| Asset Domain | Primary Tables / Stores / Keys | Sensitivity |
| :--- | :--- | :--- |
| **Identity, Credentials & Sessions** | `users`, `auth_verification_otps`, `user_sessions`, `organization_invites`, `JWT_SECRET`, `JWT_REFRESH_SECRET`, `TOTP_ENCRYPTION_KEY`, Redis JTI blacklist & pending TOTP keys | Critical |
| **Institutional Governance** | `organizations`, `departments`, `institution_memberships`, `proposals`, `proposal_revisions`, `proposal_reviews`, `proposal_reviewer_assignments`, `funding_accounts`, `budget_line_items`, `expense_requests`, `project_milestones`, `project_risks`, `compliance_protocols` | High |
| **Collaborative IP, Uploads & AI/RAG** | `group_projects`, `project_members`, `workspace_documents`, `workspace_document_revisions`, `workspace_comments`, `upload_artifacts` (local or S3/R2), `document_chunks` (pgvector), `ai_conversations`, `ai_messages`, `ai_request_telemetry`, `ai_telemetry_events`, `chat_messages` | High |
| **Billing, Audit & Privacy** | `subscriptions`, `invoices`, `credit_transactions`, `audit_logs` (canonical `v2` SHA-256 chain + append-only triggers + `AUDIT_HMAC_SECRET`), `user_privacy_preferences`, `consent_records`, `privacy_requests`, `outbox_events`, `background_jobs`, `backup_runs` | Critical |

---

## 2. Runtime Entry Points

| Layer | Implementation | Key Perimeter Controls |
| :--- | :--- | :--- |
| **Nginx Edge Gateway** | `nginx/nginx.conf`, `nginx/conf.d/cambium.conf`, `nginx/Dockerfile` | TLS 1.2/1.3, `client_max_body_size 50M`, rate zones (`api_general` 30r/s, `auth_limit` 5r/s), unbuffered SSE, WS upgrade. Used by `docker-compose.yml`; Render deploys services directly without `nginx/`. |
| **Next.js 16.4.6 Client** | `client/proxy.ts`, `client/next.config.ts` | `proxy.ts` inspects `cambium_token` shape/expiry across 32 `PROTECTED_PREFIXES` (UX only, non-cryptographic) + `sanitizeInternalRedirect`. Prod CSP omits `'unsafe-eval'`, sets `frame-ancestors 'none'`, `object-src 'none'`, `X-Frame-Options: DENY`, `nosniff`, `COOP`, `Permissions-Policy`. |
| **NestJS 12.0.1 API** | `server/src/main.ts`, `server/src/app.module.ts` | `trust proxy = 1`, `x-powered-by` disabled, `2mb` body cap, HSTS in prod, cookie-CSRF `Origin`/`Referer` enforcement, `CORS_ORIGIN` allowlist, global `ValidationPipe({ whitelist, transform, forbidNonWhitelisted })`, `AllExceptionsFilter`, global `NetworkRateLimiterGuard` (`APP_GUARD`), 7 `APP_INTERCEPTOR`s. |
| **Realtime & Cron** | `chat.gateway.ts`, `events.controller.ts`, `ingestion.controller.ts` | WS `/chat` (`RedisIoAdapter`, `maxHttpBufferSize: 1e6`, JTI + session check), SSE `/api/v1/events/stream` (`JwtAuthGuard`, caller-scoped), `POST /api/v1/ingestion/archive-expired` (`CronOrAdminGuard`, constant-time SHA-256 key). |

---

## 3. Core Architectural Invariants

1. **Deny by default on the server:** Frontend route guards (`client/proxy.ts`, `<AuthGuard>`) are UX routing only; every protected API enforces `JwtAuthGuard`, role/policy guards, and resource ownership checks.
2. **Fail-closed security posture:** `JwtAuthGuard` propagates `503` on DB outage; `IdempotencyInterceptor.pgAcquire` returns `503`; `BillingService` returns `503` in prod without payment integration; `SamlController` returns `401`/`503` in prod; `AssistantService` fails closed (`503`) if workspace/artifact authZ services are absent when context IDs are provided; `CloudflarePurgeService` returns `false` in prod when unconfigured.
3. **Database TLS & RLS separation:** TLS verifies certificates by default (`rejectUnauthorized: true`). Circular RLS recursion is fixed in migration `029_rsk04_non_recursive_rls.sql`, **but runtime RLS remains intentionally inactive** (`ENABLE_RLS_INTERCEPTOR` defaults to `false`) until repositories adopt `getActiveRlsManager()` and a non-superuser runtime DB role is verified on live PG16.

---

## 4. Legacy Documentation Reconciliation (`docs/security/`)

Earlier assessments in `docs/security/` (`00`–`15`, `threat-model.md`, `tenant-isolation-model.md`) contain verified historical context but have drifted from the current codebase:
- Refer to **NestJS 10** and **`client/middleware.ts`** instead of **NestJS 12.0.1** and **`client/proxy.ts`**.
- Cite **5 roles** instead of the **10 `UserRole` values** in `user.entity.ts`.
- Describe **SAML 2.0 SSO** as active (now gated `401`/`503` in production — `RSK-12`).
- Describe **Supabase PostgreSQL RLS (`001`)** as active parity across all tables (ignoring `020` recursion, `029` `NO FORCE` fix, and inactive `ENABLE_RLS_INTERCEPTOR`).

See `docs/engineering/security-assurance/` (`01`–`12`) for the current evidence-based baseline.
