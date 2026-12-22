# Cambium Production Operations, Rollback & Recovery Runbook

## Live Endpoints
- **Frontend (Vercel):** `https://cambium-research.vercel.app`
- **Backend API (Render):** `https://cambium-api-ufj3.onrender.com`
- **Health Probe:** `GET https://cambium-api-ufj3.onrender.com/health`

## Deploy & Verification Checklist
1. Push verified commit to `main` (`origin` and `personal`).
2. Confirm Render `cambium-api` Start Command is `npm run schema:apply && npm run start:prod` (runs idempotent migrations under `pg_advisory_lock` before NestJS boots).
3. Verify `/health` reports the new `gitSha` and `"database": "connected"` (`"redis": "degraded"` is expected on ₹0 free-tier in-memory fallback).
4. Run strict smoke harness:
   ```bash
   node scripts/smoke-test.mjs --strict --require-api --target=https://cambium-research.vercel.app --api=https://cambium-api-ufj3.onrender.com
   ```

## Rollback Procedure
- **Frontend (Vercel):** Promote the previous healthy deployment in Vercel Deployments (`Instant Rollback`).
- **Backend (Render):** Use Render Deploys → `Rollback` on the last healthy commit.
- **Database:** Migrations `001`–`015` are additive and idempotent (`CREATE ... IF NOT EXISTS`, nullable columns / `CHECK` constraints). Application rollback does not require dropping columns or tables.

## Disaster Recovery (Backup & Restore)
1. Create compressed, SHA-256-sealed snapshot:
   ```bash
   DATABASE_URL="<postgres-url>" node scripts/backup-db.mjs
   ```
2. Restore into an **empty** PostgreSQL 16 + `pgvector` database:
   ```bash
   DATABASE_URL="<target-url>" npm --prefix server run schema:apply
   DATABASE_URL="<target-url>" npm --prefix server run migrate:up
   DATABASE_URL="<target-url>" node scripts/restore-db.mjs --archive=<filename>.sql.gz
   ```
- **Recovery Expectations (₹0 Tier):** Manual snapshot cadence; RTO ~15–30 minutes (schema apply + migrate + data restore); RPO equals age of the latest verified `backups/*.sql.gz` archive.

## Key Environment Variables
- **Render (`cambium-api`):** `DATABASE_URL`, `DB_SSL`, `DB_SYNCHRONIZE=false`, `JWT_SECRET`, `JWT_REFRESH_SECRET`, `AUDIT_HMAC_SECRET`, `CORS_ORIGIN`, `COOKIE_SAME_SITE=none`, optional `GEMINI_API_KEY`, `RESEND_API_KEY`, `REDIS_URL`, `DB_SSL_CA`, `AI_DAILY_COST_CAP_USD`.
- **Vercel (`cambium-research`):** `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_GOOGLE_CLIENT_ID`.
