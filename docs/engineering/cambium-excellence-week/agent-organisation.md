# Agent Organisation & Ownership Controls

## 1. Leadership & Review Model
- **Programme Lead (1):** Controls scope, cross-workstream contracts, shared config (`main.ts`, `app.module.ts`, `schema.sql`), branch integration, and release decision.
- **Independent Reviewer & Adversarial Tester (logical gate):** Never authors the fix it reviews; checks reproduction evidence, negative tests, and diff scope before any task moves from `IMPLEMENTED` to `VERIFIED`.

## 2. Specialist Role Matrix (8 Logical Roles mapped from the 14 Discipline Perspectives)

| Role | Covers | Primary WS | Allowed Write Boundaries | Prohibited Modifications | Verification Duty |
|---|---|---|---|---|---|
| Programme Lead | Architecture, integration, release | All | `docs/engineering/cambium-excellence-week/*`, merge integration | Unreviewed force-push / prod deploy | Final diff, CI, closure report |
| Security Engineer | Security Architect + AppSec + Identity/Authz | WS1 | `modules/{auth,privacy,community,connections,chat}/`, `common/security/`, `main.ts` (CSRF only), `migrations/015_*` (co-reviewed) | `client/`, AI prompts, CI | Negative IDOR/token/CSRF/tx tests |
| Backend / Data Engineer | Backend Architect + DB + Distributed Systems | WS2 | `scripts/run-migrations.js`, `common/{outbox,queues,interceptors,services}/`, `modules/{opportunities,users,network}/`, `migrations/015_*.sql` | `auth/`, `client/`, `ingestion/` crawler logic | Concurrency, advisory lock, 23505, backoff tests |
| Frontend / Product Engineer | Product Analyst + Frontend + UX/A11y | WS3 | `client/app/**`, `client/components/**`, `client/lib/**` | `server/`, `migrations/`, `.github/` | Lint, build, Playwright E2E, keyboard/dialog checks |
| AI / Data Engineer | AI Architect + RAG + Research Data + AI Red-Team | WS4 | `modules/{ai,assistant,ingestion,reader}/`, `modules/opportunities/hybrid-search.service.ts` | `auth/`, `privacy/`, `client/` | Groundedness, ACL, fallback, schema-validation tests |
| QA / SRE / DX Engineer | QA Automation + SRE/DevOps + Perf + DX | WS5 | `.github/workflows/`, `scripts/`, `tests/e2e/`, `tests/unit/`, `docker-compose.yml`, `render.yaml`, `README.md`, `AGENTS.md` | Application feature logic unless fixing test hook | CI parity, smoke strictness, backup/restore, docs sync |
| Adversarial Tester | Cross-cutting red-team | WS1, WS4 | New `*.spec.ts` files only (`server/src/security/`, `tests/e2e/`) | Editing production code | Exploit reproduction tests |
| Independent Reviewer | Code review & release gate | All | Read-only review comments / PR checklist | Editing implementation under review | Evidence audit & sign-off |

## 3. File Conflict Lock Table (Single Writer Rule)
The following shared files may have **only one active writer at a time**, sequenced strictly by dependency order:
- `server/src/modules/auth/auth.service.ts` → **WS1** (Day 2)
- `server/src/modules/opportunities/opportunities.service.ts` → **WS2** (Day 3), then **WS4** only if needed (Day 5)
- `server/src/modules/ingestion/ingestion.service.ts` → **WS2** (N+1 tag fix, Day 3), then **WS4** (fallback/retry/staleness, Day 5)
- `server/src/common/queues/queue.service.ts` & `redis.service.ts` → **WS1** TLS CA option first, then **WS2** reaper/23505
- `server/src/database/migrations/` → **WS2** owns `015_*.sql` (incorporating WS1 `010`/`011` constraint requests)
- `docs/api/openapi.json` → regenerated once per backend batch via `npm --prefix server run openapi:export`

## 4. Reporting Contract (Per Task)
Every agent report must include: `Task ID`, `Status`, `Files Changed`, `Root Cause`, `Tests Executed (exact counts)`, `Remaining Risk`, and `Rollback Note`.
