# Cambium Research — Performance & Reliability Engineering Baseline

> **Stage 5 Deliverable (`docs/engineering/performance-and-reliability.md`)**

## 1. Reliability & Resilience Controls
- **Transactional Atomicity**: Workspace creation, member invitation/removal, funding commitments, and proposal snapshots wrap multi-table mutations inside `DataSource.transaction(...)` with transactional outbox events.
- **Bounded Retries & Timeouts**: Client `apiFetch` retries only idempotent `GET` or explicit `Idempotency-Key` mutations with bounded exponential jitter; backend external calls (`Google`, `ORCID`, `Gemini`, `OpenAlex`) enforce timeouts and `CircuitBreakerService` fallbacks.
- **Zero-Redis Graceful Mode**: When Redis is absent, `RateLimiterGuard` and durable Postgres `QueueService` (`background_jobs`) degrade cleanly without crashing API startup.

## 2. Query & Indexing Discipline
- Migrations `005_performance_indexes.sql` and `006_rbac_memberships_and_lifecycles.sql` establish composite and partial indexes across `(type, created_at)`, `(deadline) WHERE deadline IS NOT NULL`, `(department_id, status)`, `(user_id, created_at)`, and `institution_memberships(organization_id, status)`.
