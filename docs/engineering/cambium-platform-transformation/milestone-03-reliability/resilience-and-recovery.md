# Milestone 03 — Resilience, Backup & Recovery Verification

## Verified Non-Destructive Backup & Integrity Drill
Script: `scripts/verify-backup-restore-drill.mjs` (zero destructive operations on primary database).

**Verified Local Execution (PG16, `19` migrations applied):**
- **Status:** `ok: true`
- **Duration:** `106 ms`
- **Tables Verified:** `14/14` core tables (`0` missing, `0` row-count mismatches)
- **SHA-256 Digest Verified:** `564166483e4095d9b49b85748e9cf6922e75c947c109af63709326bfe42ba38c`
- **Sample Live Counts:** `users: 11`, `research_opportunities: 1010`, `user_sessions: 9`, `idempotency_keys: 3`, `rate_limit_buckets: 1`, `bookmarks: 1`, `notifications: 1`

## Rollback & Recovery Playbook
1. **Application Rollback:** Redeploy the prior green commit from Render / Vercel dashboard (all migrations `001`–`019` are strictly additive and backwards-compatible with prior application code).
2. **Database Backup/Restore:** Use `scripts/backup-db.mjs` paired with `scripts/restore-db.mjs` (always apply schema/migrations before restoring data dump). Verify row-count parity with `node scripts/verify-backup-restore-drill.mjs`.
3. **Graceful Degradation (₹0):** When Redis is absent, `IdempotencyInterceptor` falls back to `public.idempotency_keys`, `NetworkRateLimiterGuard` falls back to `public.rate_limit_buckets`, and `QueueService` runs the PostgreSQL `background_jobs` worker.
