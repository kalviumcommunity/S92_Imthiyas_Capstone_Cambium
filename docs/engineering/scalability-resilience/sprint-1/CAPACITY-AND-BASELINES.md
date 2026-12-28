# Sprint 1 — Capacity & Baselines

- **Actual Stack**: Next.js 16.4.6 (Vercel), NestJS 12.0.1 modular monolith (Render free tier, ~50s cold start spin-down), PostgreSQL 16 + pgvector (`001`–`021` migrations), optional Redis (`IN_MEMORY_FALLBACK` when absent).
- **Cost Constraint**: `₹0` extra infrastructure. No fabricated RPS, p95/p99 baselines, uptime %, RPO, or RTO claims.
- **Known Bottlenecks**: Ephemeral Render local disk (`uploads/artifacts`), large frontend pages requiring continued code-splitting, and unverified populated-DB restore drill against remote PG16.
