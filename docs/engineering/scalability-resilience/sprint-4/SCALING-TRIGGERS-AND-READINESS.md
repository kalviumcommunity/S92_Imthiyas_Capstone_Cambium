# Sprint 4 — Scaling Triggers & Readiness

Stay on the NestJS modular monolith + PostgreSQL 16 until measured telemetry crosses explicit triggers:
- **Attach Managed Redis**: When multi-replica horizontal scaling or persistent rate-limit/cache sharing is required.
- **Move Uploads to Object Storage**: Before enabling production user-critical document retention on Render free tier (ephemeral disk).
- **Load Testing Target**: Run strictly against local/Docker PG16 and `PORT=3100`, never against live free-tier Render/Vercel endpoints.
