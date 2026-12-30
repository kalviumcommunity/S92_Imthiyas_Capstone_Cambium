<div align="center">

<a href="https://cambium-research.vercel.app">
  <img src="docs/assets/cambium-brand-header.png" width="320" alt="Cambium Research" />
</a>

# Cambium Research

**Research opportunity discovery, collaborative workspaces, and source-grounded scholarly intelligence.**

<p>
  <a href="https://github.com/kalviumcommunity/S92_Imthiyas_Capstone_Cambium/actions/workflows/ci.yml">
    <img src="https://github.com/kalviumcommunity/S92_Imthiyas_Capstone_Cambium/actions/workflows/ci.yml/badge.svg?branch=main" alt="CI Status" />
  </a>
  <img src="https://img.shields.io/badge/node-%3E%3D20_%3C25-3E6248?style=flat-square" alt="Node.js >=20 <25" />
  <img src="https://img.shields.io/badge/OpenAPI-3.0.0_(363_paths)-293E30?style=flat-square" alt="OpenAPI 3.0.0" />
  <img src="https://img.shields.io/badge/license-ISC-62685E?style=flat-square" alt="ISC License" />
</p>

[Live App](https://cambium-research.vercel.app) ·
[API Health](https://cambium-api-ufj3.onrender.com/health) ·
[Product Showcase](#product-showcase) ·
[Architecture](#architecture--system-design) ·
[Quick Start](#quick-start) ·
[Documentation](#documentation-navigation)

</div>

<p align="center">
  <img src="docs/assets/readme/cambium-hero.png" alt="Cambium Research landing page showing the editorial hero, live OpenAlex and grant search, and navigation" width="100%" />
</p>

---

## Overview

Academic research is fragmented across grant portals, preprint servers, reference managers, citation trackers, and isolated lab drives. **Cambium Research** brings these workflows into one full-stack web platform: discovering literature and funding opportunities, verifying scholarly identity, coordinating collaborative workspaces, and running source-grounded AI reading assistance inside explicit server-side permission boundaries.

This repository is a monorepo combining a **Next.js 16** App Router client (`client/`), a **NestJS 12** modular monolith API (`server/`), and **PostgreSQL 16 + pgvector** storage.

| Research Challenge | How Cambium Handles It | Primary Modules |
| :--- | :--- | :--- |
| **Scattered literature & funding calls** | Aggregates OpenAlex, Crossref, and Europe PMC works alongside ingested grant opportunities, bookmarks, saved searches, and `.ics` calendar export. | `opportunities`, `ingestion`, `bookmarks`, `search` |
| **Disconnected team collaboration** | Shared project workspaces with versioned documents, revision history, comments, resource sharing, real-time Socket.IO events, and role-scoped visibility. | `projects`, `sharing`, `chat`, `events`, `connections` |
| **Weak attribution & accountability** | Backend peer-review workflows, CRediT contribution ledger, per-user blank-slate data isolation, and a SHA-256 hash-chained audit log. | `peer-review`, `contributions`, `institution`, `audit` |
| **Ungrounded AI summaries** | Gemini integration paired with embedding-model segregation, deterministic offline fallbacks, and citation allowlist verification. | `assistant`, `ai`, `reader` |

---

## Product Showcase

Screenshots captured directly from [`cambium-research.vercel.app`](https://cambium-research.vercel.app) (`1440×900`, light theme, zero personal account data). Authenticated workspace views are omitted here because they require a signed-in account and display a clean blank slate for new users.

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/assets/readme/cambium-knowledge-network.png" alt="Illustrative relational knowledge network with category filters for scholars, papers, grants, topics, and labs" />
      <p><sub><b>Knowledge Network Preview</b> — Interactive category-filtered graph illustrating how scholars, papers, grants, labs, and topics connect (labeled illustrative preview).</sub></p>
    </td>
    <td width="50%" valign="top">
      <img src="docs/assets/readme/cambium-auth.png" alt="Sign-in screen with Google Sign-In, ORCID iD, institutional SAML SSO, and email authentication" />
      <p><sub><b>Authentication Entry Point</b> — Google OAuth, ORCID iD, opt-in university SAML 2.0 SSO, email sign-in, and password recovery with lockout protection.</sub></p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/assets/readme/cambium-plans.png" alt="Plans and pricing page with Scholar Free, Scholar Pro, Lab Team, and Enterprise tiers" />
      <p><sub><b>Plans &amp; Pricing (<code>/pricing</code>)</b> — Transparent USD/INR and monthly/annual toggle across tiers. Paid checkout fails closed (<code>503</code>) until live Stripe webhooks are attached.</sub></p>
    </td>
    <td width="50%" valign="top">
      <img src="docs/assets/readme/cambium-about.png" alt="About page presenting Cambium Research mission and product philosophy" />
      <p><sub><b>About &amp; Principles (<code>/about</code>)</b> — Public editorial overview explaining the fragmentation problem and Cambium's design approach.</sub></p>
    </td>
  </tr>
</table>

<p align="center">
  <img src="docs/assets/readme/cambium-ecosystem.png" alt="Seven-ring botanical cross-section diagram mapping 16 research entities across Cambium" width="82%" />
  <br />
  <sub><b>Botanical Ecosystem Map</b> — Interactive seven-ring diagram linking 16 core research entities (Notes, Hypotheses, Datasets, Protocols, Projects, Preprints, Peer Reviews, Funding, and more) directly to platform routes.</sub>
</p>

---

## Core Capabilities & Implementation Truth

Every capability is classified honestly against current source code on `main`. Nothing planned or preview-only is presented as complete production infrastructure.

| Capability | Status | Implementation Notes |
| :--- | :--- | :--- |
| **Auth, Sessions & Security** | Implemented | Email/password (`bcryptjs`), dual JWT HttpOnly cookies with refresh rotation & logout blacklisting, OTP password reset, Google OAuth, ORCID sign-in, TOTP 2FA enrollment, device session registry, and opt-in dev SAML 2.0 SSO. |
| **Discovery & Opportunities** | Implemented | OpenAlex, Crossref, and Europe PMC lookup; grant ingestion & archiving workflow (`archive-expired-grants.yml`); saved searches, bookmarks, and live RFC 5545 `.ics` calendar export. |
| **Workspaces & Collaboration** | Implemented | Group projects (`version` optimistic concurrency), member roles, versioned workspace documents & revisions, comments, resource sharing, community feed with moderation reports, direct messaging, and Socket.IO realtime events. |
| **Peer Review & Contributions** | Implemented | Backend peer-review assignment/decision workflows and CRediT attribution tracking tied to authenticated users. |
| **Per-User Isolation & Blank Slate** | Implemented | `ProtectedShell` remounts per user ID, client storage keys are user-scoped, and new accounts start with empty states (no prefilled demo personas, photos, grants, or fake streaks). |
| **AI Assistance & RAG** | Implemented | Gemini (`gemini-2.0-flash` + `gemini-embedding-001` 768-dim) with `embedding_model` segregation in `document_chunks` and `research_opportunities`, deterministic offline fallbacks, and citation allowlist verification. |
| **Audit, Privacy & Observability** | Implemented | SHA-256 hash-chained audit logs, consent-gated analytics with PII scrubbing, client error telemetry, and alert threshold evaluation. |
| **Redis Caching & Queues** | Optional | Uses L1 in-memory cache and durable PostgreSQL `background_jobs` (`SKIP LOCKED`) when `REDIS_URL` is absent. |
| **Artifact Upload Durability** | Partial | Stores uploads on local disk (`uploads/artifacts`) unless persistent object storage is attached. |
| **Paid Billing Checkout** | Preview (fails closed) | Production returns `503` until live Stripe keys and webhook handlers are configured. |
| **Support Ticketing** | Preview (local drafts) | `/help` and `/contact` prepare local drafts; no live SLA ticketing backend is wired yet. |

> **Swagger UI note:** Full OpenAPI `3.0.0` contract (`363` paths) is exported offline to [`docs/api/openapi.json`](docs/api/openapi.json). Interactive `/api/docs` is enabled locally and disabled in production unless `ENABLE_SWAGGER=true`.

---

## Architecture & System Design

### 1. High-Level System Architecture

```mermaid
flowchart LR
    U[Researcher Browser] -->|HTTPS| FE["Next.js 16.4.6 Client<br/>(Vercel · App Router)"]
    FE -->|"REST / SSE / Socket.IO"| API["NestJS 12.0.1 API<br/>(Render · Modular Monolith)"]

    API --> DB[("PostgreSQL 16<br/>pgvector 768-dim HNSW + GIN FTS")]
    API -.->|Optional| REDIS[("Redis<br/>Cache · BullMQ · Socket Adapter")]
    API --> EXT1["Scholarly APIs<br/>(OpenAlex · Crossref · Europe PMC)"]
    API -.->|Optional| EXT2["External Services<br/>(Gemini · Resend · Google OAuth)"]
```

### 2. Backend Request Pipeline & Module Boundaries

Every HTTP request entering [`server/src/app.module.ts`](server/src/app.module.ts) passes through an ordered global guard/interceptor/filter pipeline before hitting one of `32` controllers across `28` module directories in `server/src/modules/`:

```mermaid
flowchart TD
    REQ[Incoming HTTP Request] --> RL[NetworkRateLimiterGuard]
    RL --> TEL[TelemetryInterceptor]
    TEL --> IDEM[IdempotencyInterceptor]
    IDEM --> RLS[RlsContextInterceptor]
    RLS --> AUD[AuditInterceptor]
    AUD --> ETAG[EtagInterceptor]
    ETAG --> DEG[GracefulDegradationInterceptor]
    DEG --> TO[RequestTimeoutInterceptor]
    TO --> CTRL["Controller (class-validator DTO + Auth/Policy Guards)"]

    CTRL --> DOM1["Identity & Governance<br/>auth · users · institution · privacy · audit"]
    CTRL --> DOM2["Discovery & Intelligence<br/>opportunities · ingestion · search · bookmarks · ai · assistant · reader"]
    CTRL --> DOM3["Collaboration & Output<br/>projects · sharing · community · connections · chat · peer-review · contributions · upload"]
    CTRL --> DOM4["Platform & Operations<br/>notifications · email · events · billing · analytics · network · performance · relationships"]

    DOM1 & DOM2 & DOM3 & DOM4 --> PG[("PostgreSQL 16 via TypeORM")]
    CTRL -.->|Uncaught Errors| ERR[AllExceptionsFilter]
```

### 3. Core Domain Model (Selected Entities)

Representative subset of the **`51` registered TypeORM entities** (`48` module entities + `3` shared database entities: `OutboxEvent`, `AuditLog`, `BackgroundJob`) defined in [`server/src/config/database.config.ts`](server/src/config/database.config.ts):

```mermaid
erDiagram
    USERS ||--o{ INSTITUTION_MEMBERSHIPS : "joins"
    ORGANIZATIONS ||--o{ INSTITUTION_MEMBERSHIPS : "grants"
    ORGANIZATIONS ||--o{ DEPARTMENTS : "contains"
    USERS ||--o{ RESEARCH_OPPORTUNITIES : "creates"
    USERS ||--o{ BOOKMARKS : "saves"
    RESEARCH_OPPORTUNITIES ||--o{ BOOKMARKS : "referenced_by"
    RESEARCH_OPPORTUNITIES }o--o{ TAGS : "tagged_with"
    USERS ||--o{ GROUP_PROJECTS : "owns"
    GROUP_PROJECTS ||--o{ PROJECT_MEMBERS : "includes"
    GROUP_PROJECTS ||--o{ WORKSPACE_COMMENTS : "hosts"
    USERS ||--o{ WORKSPACE_DOCUMENTS : "authors"
    WORKSPACE_DOCUMENTS ||--o{ WORKSPACE_DOCUMENT_REVISIONS : "versions"
    USERS ||--o{ DOCUMENT_CHUNKS : "owns"
    USERS ||--o{ RESEARCH_CONTRIBUTIONS : "records"
    USERS ||--o{ AUDIT_LOGS : "triggers"
```

### 4. Authentication & Authorization Flow

Route protection on the frontend (`ProtectedShell`, `proxy.ts`) is strictly for UX; all authorization is enforced server-side.

```mermaid
sequenceDiagram
    participant B as Browser
    participant FE as Next.js Client
    participant API as NestJS Auth & Guards
    participant DB as PostgreSQL 16

    B->>FE: Sign in (Email / Google / ORCID / dev SAML)
    FE->>API: POST /api/v1/auth/*
    API->>DB: Verify credentials / tokenVersion & clear lockouts
    API-->>FE: Set HttpOnly access + refresh cookies
    FE->>API: Protected request (cookie + credentials)
    API->>API: JwtAuthGuard -> RolesGuard / PolicyGuard
    API->>DB: RlsContextInterceptor sets scoped DB context
    DB-->>API: Tenant- and user-scoped rows
    API-->>FE: 200 JSON (or 401 -> refresh rotation / 403)
    Note over FE,API: Logout blacklists cookie token & tears down Zustand/Query/Socket state
```

### 5. End-to-End Researcher Workflow

```mermaid
flowchart LR
    A["Discover<br/>(OpenAlex · Grants)"] --> B["Evaluate & Save<br/>(Bookmarks · Saved Searches)"]
    B --> C["Track Deadlines<br/>(Live Calendar · .ics Export)"]
    C --> D["Collaborate<br/>(Projects · Docs · Revisions)"]
    D --> E["Review & Attribute<br/>(Peer Review · CRediT Ledger)"]
    E --> F["Synthesize<br/>(Grounded AI Citations)"]
```

### 6. Deployment & CI Topology

```mermaid
flowchart TB
    GH["GitHub (main)"] --> CI["GitHub Actions · ci.yml (7 Jobs)<br/>Server + OpenAPI · PG16 Migrations · Client Build<br/>Jest · Gitleaks/Audit · Playwright E2E · Docker"]
    GH -->|Auto-deploy| VERCEL["Vercel (Verified Live)<br/>Next.js 16 Frontend"]
    GH -->|Auto-deploy| RENDER["Render Free Tier (Verified Live)<br/>NestJS 12 API · Cold starts expected"]
    RENDER --> PG[("PostgreSQL 16 + pgvector<br/>(Verified Connected)")]
    RENDER -.->|Optional / Currently degraded fallback| RED[("Managed Redis<br/>(Not attached on free tier)")]
    CRON["GitHub Action<br/>archive-expired-grants.yml"] -.->|Scheduled| RENDER
```

---

## Engineering Deep Dive

### Technology Stack

Exact versions verified from [`package.json`](package.json), [`client/package.json`](client/package.json), and [`server/package.json`](server/package.json):

| Layer | Technology & Version | Responsibility |
| :--- | :--- | :--- |
| **Frontend Framework** | Next.js `16.4.6` (App Router), React `19.0.0`, TypeScript `5.7.3` | `50` `page.tsx` routes (`59` static build entries), SSR/static generation, route middleware (`proxy.ts`). |
| **UI, Styling & Motion** | Tailwind CSS `3.4.17`, Radix UI, Lucide React, Framer Motion `13.2.0`, GSAP `3.15.1` | W3C DTCG Living Materials tokens ([`tokens/cambium.tokens.json`](tokens/cambium.tokens.json)), light/dark themes, reduced-motion support. |
| **Client State & Data** | TanStack Query `5.67.2`, Zustand `5.0.3`, React Hook Form `7.54.2`, Zod `4.6.7`, Socket.IO Client `4.8.4` | Server cache, user-scoped UI stores, form validation, namespaced WebSockets. |
| **Backend API** | NestJS `12.0.1`, Express `5.2.1`, TypeScript `7.0.2`, `class-validator` `0.15.1`, Socket.IO `4.8.4` | Modular monolith REST/SSE/WebSocket API across `28` module dirs and `32` controllers. |
| **Database & Search** | PostgreSQL `16`, TypeORM `1.1.1`, `pg` `8.23.0`, `pgvector` `0.3.0` | `51` registered entities, `22` SQL migrations (`001`–`022`), 768-dim HNSW vector & GIN FTS indexing. |
| **Cache & Jobs** | `ioredis` `5.11.1`, BullMQ `6.3.15`, `@socket.io/redis-adapter` `8.3.0` | Optional Redis tier with automatic L1 in-memory cache and PostgreSQL `background_jobs` fallback. |
| **Auth & Security** | `jsonwebtoken` `9.0.3`, `bcryptjs` `3.0.3`, `google-auth-library` `11.1.0`, `cookie-parser` `1.4.7` | Dual-token HttpOnly JWT auth, Google OAuth, ORCID sign-in, OTP/TOTP, RBAC & policy guards. |
| **API Contract** | `@nestjs/swagger` `12.2.0`, Bruno collection ([`bruno/`](bruno/)) | Offline OpenAPI `3.0.0` export (`363` paths) with CI drift detection. |
| **Testing & QA** | Jest `30.5.2`, Vitest `5.0.0`, Playwright `1.64.1`, `@axe-core/playwright` `4.14.0` | `36` root Jest suites (`197` tests), `79` Vitest spec files, `13` E2E/WCAG specs. |

### Key Architectural Decisions

- **Modular monolith over premature microservices:** Domain boundaries live cleanly inside `server/src/modules/` with one deployable unit and transactional PostgreSQL integrity. See [`docs/architecture/adr/README.md`](docs/architecture/adr/README.md).
- **Graceful zero-cost degradation:** When `REDIS_URL`, `GEMINI_API_KEY`, or `RESEND_API_KEY` are absent, Cambium falls back cleanly to in-memory caches, PostgreSQL `background_jobs`, deterministic offline RAG retrieval, and simulated email logs instead of crashing.
- **Embedding-model segregation:** Both `document_chunks` and `research_opportunities` store `embedding_model` alongside vector columns so Gemini embeddings and deterministic fallback vectors never collide during similarity search.
- **Fail-closed security & billing boundaries:** Unconfigured paid Stripe checkout returns `503` in production; `JWT_SECRET` / `AUDIT_HMAC_SECRET` are strictly server-only; `verify-client-bundle-secrets.mjs` scans client bundles in CI.
- **Per-user isolation on shared browsers:** `ProtectedShell` remounts per user ID, logout clears caches/sockets/user-scoped storage and blacklists cookie tokens server-side, and new users start from honest empty states.

### API & AI Architecture

- **API:** Versioned under `/api/v1` with global DTO validation, correlation IDs (`X-Request-Id`), idempotency interception, ETag support, and bounded request timeouts. Contract stored at [`docs/api/openapi.json`](docs/api/openapi.json).
- **AI & Retrieval:** Uses Google Gemini (`gemini-2.0-flash` for synthesis, `gemini-embedding-001` 768-dim for embeddings) when `GEMINI_API_KEY` is configured, with visibility-scoped retrieval (`PRIVATE` / `WORKSPACE` / `ORGANIZATION` / `PUBLIC`), citation allowlist checks, and telemetry persisted in `ai_request_telemetry`. No claim of zero hallucinations or benchmark accuracy percentages is made; AI output is framed for human review.

---

## Quick Start

### Prerequisites

- **Node.js** `>=20.0.0 <25.0.0`
- **npm** `>=10.0.0`
- **PostgreSQL 16** with the `pgvector` extension (local or Docker)
- *Optional:* Redis `7+`, Google Gemini API key, Resend API key, Google OAuth Client ID

### Local Setup

```bash
# 1. Clone the repository
git clone https://github.com/kalviumcommunity/S92_Imthiyas_Capstone_Cambium.git
cd S92_Imthiyas_Capstone_Cambium

# 2. Copy environment templates and adjust local values
cp .env.example .env
cp server/.env.example server/.env
cp client/.env.example client/.env.local

# 3. Install dependencies across root, server, and client
npm install
npm --prefix server install
npm --prefix client install

# 4. Apply base schema and versioned migrations (001–022)
npm --prefix server run schema:apply
npm --prefix server run migrate:up

# 5. (Optional) Seed local development fixtures
npm --prefix server run seed

# 6. Start backend (:5000) and frontend (:3000) together
npm run dev
```

- **Frontend:** `http://localhost:3000`
- **Backend API:** `http://localhost:5000/health`
- **Local Swagger UI:** `http://localhost:5000/api/docs`

### Environment Variables

Templates live at [`.env.example`](.env.example), [`server/.env.example`](server/.env.example), and [`client/.env.example`](client/.env.example). Never commit real credentials.

| Variable | Scope | Status | Purpose |
| :--- | :--- | :--- | :--- |
| `DATABASE_URL` | Server | Required | PostgreSQL 16 + `pgvector` connection URI (or `POSTGRES_*` fields). |
| `JWT_SECRET` / `JWT_REFRESH_SECRET` | Server | Required | Signing keys for dual-token HttpOnly access/refresh JWTs (use `>=32`-char unique secrets in prod). |
| `CORS_ORIGIN` | Server | Required | Allowed frontend origins (e.g., `http://localhost:3000`). |
| `PORT` / `NODE_ENV` | Server | Optional | API port (`5000`) and runtime mode (`development` / `production`). |
| `DB_SSL` / `DB_POOL_MAX` | Server | Optional | TLS mode (`false` locally) and pool ceiling (`20`). |
| `REDIS_URL` | Server | Optional | Enables Redis cache, BullMQ queues, and Socket.IO adapter; falls back automatically when unset. |
| `GEMINI_API_KEY` | Server | Optional | Enables live Gemini synthesis and embeddings; offline deterministic fallback when unset. |
| `RESEND_API_KEY` | Server | Optional | Enables transactional email delivery; logs simulated outbox messages when unset. |
| `GOOGLE_CLIENT_ID` | Server | Optional | Enables backend Google OAuth ID-token verification. |
| `SAML_ENTRY_POINT` / `SAML_ISSUER` / `SAML_CERT` | Server | Optional | Configures opt-in institutional SAML 2.0 SSO. |
| `OTEL_EXPORTER_OTLP_ENDPOINT` | Server | Optional | Exports OpenTelemetry traces when configured. |
| `NEXT_PUBLIC_API_URL` | Client | Required | Public backend REST v1 base URL (`http://localhost:5000/api/v1`). |
| `NEXT_PUBLIC_WS_URL` | Client | Required | Public WebSocket gateway URL (`http://localhost:5000`). |
| `NEXT_PUBLIC_SITE_URL` | Client | Optional | Canonical URL base for SEO metadata, `sitemap.xml`, and `robots.txt`. |
| `NEXT_PUBLIC_GOOGLE_CLIENT_ID` | Client | Optional | Public Google OAuth client ID for browser sign-in. |

---

## Project Structure

```text
├── client/                  # Next.js 16 App Router frontend (50 page.tsx routes)
│   ├── app/                 # Public, (auth), and (protected) routes + proxy.ts
│   ├── components/          # Shared UI, landing, workspace, portfolio, and motion components
│   └── lib/                 # Zustand stores, HTTP client, TanStack Query, hooks, i18n
├── server/                  # NestJS 12 modular monolith API
│   ├── src/modules/         # 28 domain modules (32 controllers, 48 module entities)
│   ├── src/common/          # Filters, interceptors, Redis, queues, resilience, telemetry
│   └── src/database/        # Shared entities (3), RLS context, migrations (001–022), seeds
├── tokens/                  # W3C DTCG Living Materials tokens (cambium.tokens.json)
├── tests/                   # 36 Jest unit/contract suites + 13 Playwright E2E specs
├── scripts/                 # Env, secret hygiene, backup/restore, smoke & docs validators
├── bruno/                   # Declarative API request collection
├── nginx/                   # Optional reverse proxy configuration
├── docs/                    # Curated docs hierarchy + OpenAPI spec + README assets
└── .github/workflows/       # ci.yml (7 gates), release-verify.yml, archive-expired-grants.yml
```

---

## Testing & Verification

| Check | Command | Coverage |
| :--- | :--- | :--- |
| **Root unit & contract tests** | `npm run test:jest` | `36` Jest suites (`197` tests): tokens, motion, SEO, content policy, RBAC, isolation, AI/analytics/resilience guards. |
| **Backend unit tests** | `npm --prefix server test` | `79` Vitest spec files across NestJS services, controllers, and security guards. |
| **End-to-end & accessibility** | `npm run test:e2e` | `13` Playwright specs including `@axe-core/playwright` WCAG checks. |
| **Type checks & production builds** | `npm --prefix server run build && npm --prefix client run build` | TypeScript compilation and Next.js static generation (`59` entries). |
| **Linting** | `npm --prefix client run lint && npm --prefix server run lint` | ESLint (`client`) and `tsc --noEmit` (`server`). |
| **OpenAPI contract sync** | `npm --prefix server run openapi:export` | Regenerates `docs/api/openapi.json` (`363` paths) verified for drift in CI. |
| **Docs & secret hygiene** | `node scripts/docs/verify-docs.mjs && node scripts/verify-client-bundle-secrets.mjs` | Broken link checks, balanced Mermaid fences, env template parity, and client bundle secret scan. |

---

## Contributing

Contributions are welcome through standard GitHub pull requests. Please review [`CONTRIBUTING.md`](CONTRIBUTING.md), [`CODE_OF_CONDUCT.md`](CODE_OF_CONDUCT.md), and [`AGENTS.md`](AGENTS.md) before opening a PR.

- Keep frontend changes aligned with [`tokens/cambium.tokens.json`](tokens/cambium.tokens.json) and [`docs/content/content-quality-standard.md`](docs/content/content-quality-standard.md).
- Validate controller inputs with `class-validator` DTOs and preserve server-side guards.
- Run the relevant unit tests, build checks, and `node scripts/docs/verify-docs.mjs` prior to requesting review.

---

## Documentation Navigation

| Category | Authoritative Documents |
| :--- | :--- |
| **Start Here** | [`docs/README.md`](docs/README.md) · [`docs/product/overview.md`](docs/product/overview.md) · [`docs/templates/PRD.md`](docs/templates/PRD.md) |
| **Architecture & ADRs** | [`docs/architecture.md`](docs/architecture.md) · [`docs/architecture/adr/README.md`](docs/architecture/adr/README.md) · [`docs/overview/system-overview-and-context.md`](docs/overview/system-overview-and-context.md) |
| **API & Database** | [`docs/api-guide.md`](docs/api-guide.md) · [`docs/api/openapi.json`](docs/api/openapi.json) · [`docs/database.md`](docs/database.md) |
| **Design & Content** | [`docs/templates/DESIGN_SYSTEM.md`](docs/templates/DESIGN_SYSTEM.md) · [`docs/content/content-quality-standard.md`](docs/content/content-quality-standard.md) |
| **Security & Isolation** | [`SECURITY.md`](SECURITY.md) · [`docs/security.md`](docs/security.md) · [`docs/security/threat-model.md`](docs/security/threat-model.md) · [`docs/security/tenant-isolation-model.md`](docs/security/tenant-isolation-model.md) |
| **Operations & Recovery** | [`docs/operations/deployment-runbook.md`](docs/operations/deployment-runbook.md) · [`docs/DISASTER_RECOVERY_PLAYBOOK.md`](docs/DISASTER_RECOVERY_PLAYBOOK.md) · [`docs/testing/test-strategy.md`](docs/testing/test-strategy.md) |
| **Governance** | [`CONTRIBUTING.md`](CONTRIBUTING.md) · [`CODE_OF_CONDUCT.md`](CODE_OF_CONDUCT.md) · [`AGENTS.md`](AGENTS.md) |

---

## License & Status Notes

- **License:** `ISC` (declared in [`package.json`](package.json)).
- **Maintainer:** Shaik Mohamed Imthiyas T (`S92_Imthiyas_Capstone_Cambium`).
- **Operational notes:** The hosted API runs on Render's free tier and may exhibit cold-start latency after inactivity. Formal privacy and legal counsel review for commercial deployments remains pending.
