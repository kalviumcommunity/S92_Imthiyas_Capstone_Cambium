<div align="center">

<a href="https://cambium-research.vercel.app">
  <img src="docs/assets/cambium-brand-header.png" width="320" alt="Cambium Research" />
</a>

# Cambium Research

**Research opportunity discovery, collaborative workspaces, and scholarly intelligence.**

[Live App](https://cambium-research.vercel.app) · [API Health](https://cambium-api-ufj3.onrender.com/health) · [Documentation](docs/README.md) · [Architecture](docs/architecture.md) · [API Spec](docs/api/openapi.json) · [Security](SECURITY.md)

</div>

---

## Overview

Cambium Research is a full-stack monorepo combining a **Next.js 16** web application (`client/`), a **NestJS 12** REST/SSE/WebSocket API (`server/`), and **PostgreSQL 16 + pgvector** storage. It helps researchers discover grants and papers, manage collaborative workspaces and citations, and use grounded AI research assistance with transparent verification tiers.

---

## What Is Implemented vs Preview / Pending

| Area | Status | Notes |
| :--- | :--- | :--- |
| **Auth & Sessions** | Implemented | Email/password, OTP password reset, Google Sign-In, ORCID, and opt-in dev SAML 2.0 SSO. |
| **Discovery & Bookmarks** | Implemented | OpenAlex, Europe PMC, Crossref, and grant ingestion; saved searches and bookmarks. |
| **Workspaces & Collaboration** | Implemented | Shared projects, versioned documents, comments, resource sharing, and notifications. |
| **Peer Review & Contributions** | Implemented | Backend peer-review workflows and CRediT attribution ledger. |
| **AI Assistance & RAG** | Implemented | Gemini integration with embedding-model segregation, deterministic fallback, and citation allowlist verification (`SOURCE_LINKED`). |
| **Observability & Analytics** | Implemented | Consent-gated product analytics, PII-scrubbing sanitizer, AI cost/latency telemetry, and alert thresholds. |
| **Hash-Chained Audit Ledger** | Implemented | SHA-256 hash-chained audit events with RBAC guards. |
| **Paid Billing Checkout** | Preview (fails closed) | Production returns `503` until verified Stripe Checkout webhooks are configured. |
| **Support Ticketing** | Preview (local drafts) | `/help` and `/contact` prepare local drafts; no live SLA ticketing backend yet. |
| **Upload Durability** | Partial | Uses local disk (`uploads/artifacts`) unless persistent object storage is attached. |
| **Redis** | Optional | Uses resilient in-memory fallback and PostgreSQL durable `background_jobs` when `REDIS_URL` is absent. |

> **Swagger UI note:** OpenAPI JSON is generated offline at [docs/api/openapi.json](docs/api/openapi.json) (`363` paths). Interactive `/api/docs` is disabled in production unless `ENABLE_SWAGGER=true`.

---

## Architecture & Stack

```mermaid
flowchart LR
    U[Browser / Researcher] --> C[Next.js 16.4.6 + React 19<br/>Vercel]
    C -->|REST / SSE / WebSocket| S[NestJS 12.0.1 Modular Monolith<br/>Render]
    S --> DB[(PostgreSQL 16 + pgvector)]
    S -.->|Optional| R[(Redis)]
    S --> E[OpenAlex · Crossref · Europe PMC · Gemini]
```

| Layer | Technology |
| :--- | :--- |
| Frontend | Next.js `16.4.6` (App Router), React `19`, TypeScript, Tailwind CSS, Zustand, TanStack Query |
| Backend | NestJS `12.0.1`, TypeORM, `class-validator`, Socket.IO, BullMQ (with PG durable fallback) |
| Database | PostgreSQL `16` + `pgvector` (`001`–`021` migrations) |
| Design System | W3C DTCG tokens in [tokens/cambium.tokens.json](tokens/cambium.tokens.json) |
| API Contract | OpenAPI `3.0.0` at [docs/api/openapi.json](docs/api/openapi.json) + Bruno collection in [bruno/](bruno/) |

---

## Repository Structure

```text
├── client/        # Next.js 16 App Router frontend
├── server/        # NestJS 12 API (28 domain modules, migrations, seeds, OpenAPI export)
├── tokens/        # W3C DTCG design tokens
├── tests/         # 33 Jest unit suites + 13 Playwright E2E specs
├── scripts/       # Operational, verification, backup/restore, and docs integrity scripts
├── bruno/         # Declarative API request collection
├── nginx/         # Optional container reverse proxy configuration
├── docs/          # Curated documentation hierarchy (see docs/README.md)
└── backups/       # Local backup placeholder (.gitkeep only)
```

---

## Quickstart (Local Development)

### Prerequisites
- Node.js `>=20 <25`, npm `>=10`
- PostgreSQL `16` with `pgvector` extension (local or Docker)

### Setup & Run
```bash
# 1. Copy environment templates and fill local values
cp .env.example .env
cp server/.env.example server/.env
cp client/.env.example client/.env.local

# 2. Install dependencies
npm install
npm --prefix server install
npm --prefix client install

# 3. Apply database schema & migrations (requires PostgreSQL)
npm --prefix server run schema:apply

# 4. Start API and frontend together from the repo root
npm run dev
```

- Frontend runs on `http://localhost:3000` (uses `client/.next-dev`, separate from production build output).
- API runs on `http://localhost:5000` (Swagger UI available locally at `http://localhost:5000/api/docs`).

---

## Verification Commands

```bash
# Builds & TypeScript checks
npm --prefix server run build
npm --prefix client run build

# Automated tests
npm run test:jest            # 33 root Jest unit & contract suites
npm --prefix server test     # Backend Vitest suites
npm run test:e2e             # Playwright E2E tests

# Contracts & hygiene
npm --prefix server run openapi:export
node scripts/docs/verify-docs.mjs
node scripts/verify-client-bundle-secrets.mjs
```

---

## Documentation Navigation

- **Index**: [docs/README.md](docs/README.md)
- **Product & Requirements**: [docs/templates/PRD.md](docs/templates/PRD.md)
- **Architecture & ADRs**: [docs/architecture.md](docs/architecture.md) · [docs/architecture/adr/README.md](docs/architecture/adr/README.md)
- **API & Database**: [docs/api-guide.md](docs/api-guide.md) · [docs/api/openapi.json](docs/api/openapi.json) · [docs/database.md](docs/database.md)
- **Design & Content Standards**: [docs/templates/DESIGN_SYSTEM.md](docs/templates/DESIGN_SYSTEM.md) · [docs/content/content-quality-standard.md](docs/content/content-quality-standard.md)
- **Security & Privacy**: [SECURITY.md](SECURITY.md) · [docs/security.md](docs/security.md) · [docs/security/threat-model.md](docs/security/threat-model.md)
- **Operations & Recovery**: [docs/operations/deployment-runbook.md](docs/operations/deployment-runbook.md) · [docs/DISASTER_RECOVERY_PLAYBOOK.md](docs/DISASTER_RECOVERY_PLAYBOOK.md)
- **Contributing & Agent Rules**: [CONTRIBUTING.md](CONTRIBUTING.md) · [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) · [AGENTS.md](AGENTS.md)

---

## License & Status

- Maintained by Shaik Mohamed Imthiyas T (`S92_Imthiyas_Capstone_Cambium`).
- Note: Deployment on Render free tier includes cold-start latency after inactivity. Formal privacy/legal counsel review for commercial deployments remains pending.
