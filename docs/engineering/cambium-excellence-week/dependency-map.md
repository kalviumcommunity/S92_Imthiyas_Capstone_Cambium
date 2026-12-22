# Cross-Workstream Dependency Map

```mermaid
flowchart LR
  WS1A["WS1: EW-101 Privacy SQL & EW-102 Auth refresh"] --> WS1B["WS1: EW-103 Community PII & EW-107 RLS helper"]
  WS1A --> WS4A["WS4: EW-402 RAG/Hybrid & EW-404 PG Eval"]
  WS2A["WS2: EW-201 Advisory Lock"] --> WS2B["WS2: EW-202 Migration 015"]
  WS2B --> WS2C["WS2: EW-203 Outbox/Queue Reapers"]
  WS2D["WS2: EW-206 Hybrid DTO & Category Fix"] --> WS4A
  WS2E["WS2: EW-205 N+1 Tags"] --> WS4B["WS4: EW-401 Crawler Retry/Fallback"]
  WS1B --> WS3A["WS3: EW-304 Report & Saved-Search UI"]
  WS2D --> WS3B["WS3: EW-306 Live Projects/Milestones UI"]
  WS2A --> WS5A["WS5: EW-501 CI PG16 Gate & Dockerfile"]
  WS3C["WS3: EW-301..303 Bookmarks/Compliance/Graph"] --> WS5B["WS5: EW-503 Strict E2E & OpenAPI Drift"]
  WS4A --> WS5B
```

| Source WS | Dependent WS | Required Deliverable | Owner | Completion Condition | Risk If Delayed |
|---|---|---|---|---|---|
| WS1 (`EW-101`) | WS4 (`EW-402`/`EW-404`) | Correct `ai_conversations` / `research_contributions` schema alignment | Security Eng | Privacy erasure runs clean on PG16 without `25P02` | AI telemetry/eval breaks on real PG |
| WS1 (`EW-103`) | WS3 (`EW-304`) | Sanitized `community` author projection (no PII leak) | Security Eng | `getFeed` omits `email`/`tokenVersion`/`status` | Frontend exposes user emails publicly |
| WS2 (`EW-201`) | WS2 (`EW-202`), WS5 (`EW-501`) | `pg_advisory_lock` in `run-migrations.js` | DB Eng | Concurrent startups serialize safely | CI / Render multi-replica race |
| WS2 (`EW-206`) | WS4 (`EW-402`), WS3 | `FilterHybridDto` + `filters.category` SQL fix | Backend Arch | Invalid query params return `400`; category filters DB | Retrieval metrics polluted by broken filters |
| WS2 (`EW-205`) | WS4 (`EW-401`) | Batched tag resolution in `ingestion.service.ts` | Backend Arch | Zero per-tag `findOne` loops | Merge conflicts on `ingestion.service.ts` |
| WS3 (`EW-301`–`303`) | WS5 (`EW-503`) | Real bookmarks/compliance/graph/agent-reader behavior | Frontend Eng | Errors surfaced, server state synced | E2E assertions fail or need bypasses |
| All backend changes | WS5 (`EW-503`, `EW-505`) | Regenerated `docs/api/openapi.json` | Programme Lead | `openapi:export` diff clean | Contract drift in CI & docs |

**Critical Path:** `EW-201 → EW-202 → EW-203 → EW-501 → EW-503 → Final Release Review` (parallelized alongside `EW-101..104 → EW-402..404`).
