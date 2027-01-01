# 01 — Security Architecture and Boundaries

**Document ID:** `CAMBIUM-SEC-ASSURANCE-01`  
**Programme:** P2 Programme 005  
**Supersedes active architecture baseline of:** `docs/security/14-security-architecture.md` *(historical snapshot retained)*

## 1. Architectural Posture Summary

Cambium implements a **modular monolith** (`NestJS 12.0.1` + `Next.js 16.4.6` + `PostgreSQL 16 / pgvector` + `Redis 7 / BullMQ`) with defense-in-depth structured across 11 trust boundaries (`TB1`–`TB11`). See [`sprint-1/01-SECURITY-ARCHITECTURE-OVERVIEW.md`](./sprint-1/01-SECURITY-ARCHITECTURE-OVERVIEW.md) and [`sprint-1/02-TRUST-BOUNDARY-AND-DATA-FLOW-MAP.md`](./sprint-1/02-TRUST-BOUNDARY-AND-DATA-FLOW-MAP.md) for the full asset catalog and boundary diagram.

## 2. Core Principles Mapped to Implementation

| Principle | Concrete Implementation Evidence |
| :--- | :--- |
| **Deny by default** | `JwtAuthGuard`, `RolesGuard`, `PolicyGuard`, `CronOrAdminGuard`, `assertTenantRecordAccess()` fail-closed (`!orgId → deny`). |
| **Server-side authority** | `client/proxy.ts` is UX routing only; `BillingService` is server-authoritative (`RSK-05`); `ValidationPipe` enforces `forbidNonWhitelisted: true` globally and on all `33` `@UsePipes` overrides. |
| **Least privilege** | `INVITE_ROLE_CEILING`, `SuperAdmin` excluded from invites, `resolveEffectiveRoles()` per-org scoping, CI `permissions: contents: read`. |
| **Untrusted input & AI output** | `AiPromptRegistry` escapes `</?untrusted_source_data>` across chunks, query, and autocomplete; `CitationVerifierService` strips unverified citations; `sanitizeLlmMarkdownOutput()` strips dangerous HTML/URIs/image beacons. |
| **Verified TLS & secrets** | `rejectUnauthorized: true` default in `database.config.ts` and `scripts/lib/db-tls.mjs`; `getJwtSecret()` fails closed in prod; `env.validation.ts` checks secret lengths and placeholder patterns. |
| **Containment & recovery** | `RSK-12` SAML gated `401`/`503`; `BillingService` gated `503`; `CloudflarePurgeService` fails closed `false` in prod; `AssistantService` fails closed `503` if authZ services absent. |

## 3. Known Architectural Gap: Production Deploy Lag & DB-Layer RLS

1. **Live Render backend lag (`BL-02`):** Production API (`https://cambium-api-ufj3.onrender.com`) remains on `0bb97fb18e62` (`appliedMigrations: 24`), lagging behind local migrations `025`–`029` and Slices 4–8 + `BL-05`/`BL-09` + P2-005 hardening.
2. **Inactive runtime RLS (`RSK-04`):** Migration `029_rsk04_non_recursive_rls.sql` resolves `42P17` circular recursion, but `getActiveRlsManager()` has `0` repository callers and `ENABLE_RLS_INTERCEPTOR` defaults to `false`. Enabling RLS requires migrating repositories to `getActiveRlsManager()`, provisioning a non-superuser runtime DB role, and passing live PG16 2-tenant denial tests.
