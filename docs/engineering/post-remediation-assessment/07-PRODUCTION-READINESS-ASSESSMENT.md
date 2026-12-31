# 07 — Production Readiness Assessment

**Document ID:** `CAMBIUM-PRA-PROD-2026-V2`  
**Overall Verdict:** **NOT YET READY FOR MULTI-INSTITUTION PRODUCTION** (suitable only for controlled single-replica pilot **after** resolving Programme 0: CI green, Render deploy catch-up to HEAD, mig `028`, AI cost-cap fix, and `RSK-04` RLS activation).

**Status Vocabulary:** `Locally verified` · `CI verified` · `Staging verified` · `Production configured` · `Production operationally verified` · `Not implemented` · `Blocked`

---

## 1. Production-Readiness Matrix

| Area | Current State | Evidence | Gap | Required Action |
| :--- | :--- | :--- | :--- | :--- |
| **Deployment Safety & Version Currency** | **Lagging / Stale Prod** | Live Render `/health/readiness` (`2026-12-31T06:35Z`) serves **`gitSha: "0bb97fb18e62"`** (`appliedMigrations: 24`); Vercel serves `HTTP 200` (`541,940` B). | **Slices 4–8 (migs `025`–`027`) are NOT running in production!** Full `server` Vitest is currently RED (`5` failing specs). | Fix 5 Vitest specs, verify Render `AUDIT_HMAC_SECRET` & build logs, deploy HEAD (`BL-02`). |
| **Environment Parity** | **Partial** | `render.yaml` declares `migrate:up`, `SKIP_STARTUP_MIGRATIONS=true`, `DB_SSL=true`, `AUDIT_HMAC_SECRET`. | `render.yaml` omits `CRON_API_KEY_SHA256`, `ALERT_WEBHOOK_URL`, `FRONTEND_URL`, `AI_DAILY_COST_CAP_USD`; `docker-compose.yml` sets `NODE_ENV=production` + `DB_SSL=false` (conflicts with `db-tls.mjs`). | Reconcile `render.yaml`, `docker-compose.yml`, and `server/Dockerfile` (`CMD start-prod.js`). |
| **Database Migration Safety** | **CI verified (`001`–`027` in `ci.yml`)** | Advisory-locked `run-migrations.js`, 2-pass idempotency in `ci.yml`. | `idx_bg_jobs_idemp` missing from migs (`RSK-25`); silent checksum re-apply unless `--strict`; no down-migration runner; prod still at `24` migs. | Add mig `028` (`BL-03`), default `STRICT_MIGRATION_CHECKSUMS=true` in prod, deploy. |
| **Secret Management** | **Locally & CI verified** | `verify:secrets` (`0` leaks), Gitleaks v8.21.2 SHA-256 verified, `env.validation.ts` fail-fast checks. | `TOTP_ENCRYPTION_KEY` falls back to `JWT_SECRET` (unvalidated); GitHub Actions `CAMBIUM_API_URL`/`CAMBIUM_CRON_KEY` & Render `CRON_API_KEY_SHA256` unverified. | Enforce distinct `TOTP_ENCRYPTION_KEY`; configure & verify cron secrets. |
| **Health & Readiness** | **Production operationally verified (old SHA)** | `/health/liveness`, `/health`, `/health/readiness` return `200`; `schemaParity: "ok"`. | `render.yaml:16` points `healthCheckPath` at `/health` (misses migration parity); `circuit-breakers` is unauthenticated public; `redis` is `"degraded"` in live prod. | Point `healthCheckPath` to `/health/readiness`; attach `REDIS_URL`. |
| **Monitoring & Alerting** | **Locally verified only** | Proactive `.unref()` alert loop, SSRF-guarded `AlertNotifierService`, `SuperAdmin` dashboards. | **Zero external uptime/Sentry/OTel/log drain**; telemetry resets on restart; `ALERT_WEBHOOK_URL` unset; cooldowns per-replica. | Wire free-tier uptime monitor + webhook/Sentry sink (`BL-08`). |
| **Incident Response** | **Documented** | `docs/operations/observability-and-incident-runbooks.md` (`RB-OBS-01..07`) & `backup-and-recovery-runbook.md`. | Unexercised in live incident/tabletop drill; no automated alert routing on GitHub Actions cron failures. | Test end-to-end alert delivery & document on-call/owner rotation. |
| **Backup & Restoration** | **Locally verified (scripts only)** | `db-tls.mjs`, `pg_dump -Fc` + `pg_export_snapshot()`, constant-time SHA-256, `samePgTarget` drill script. | **Zero live PG16 restore drills executed** (not in CI, `pg_dump` missing locally); **`backup_runs` has `0` writers**; `.sh` vs `.mjs` format mismatch. | Add CI PG16 restore drill + populate `backup_runs` (`BL-06`). |
| **Recovery Objectives (RPO/RTO)** | **Unmeasured / Blocked** | Targets documented in runbook (`<=24h` backup, `<=72h` crit). | **No measured RPO or RTO.** Render disk ephemeral (`local`, `persistent=false`). | Execute live restore drill & attach R2/Supabase S3 before claiming RPO/RTO. |
| **Security Response & Isolation** | **Partial (P0 open)** | Zero `document.write`/`jwt.decode`/`rejectUnauthorized: false` in `server/src/`; `CronOrAdminGuard`; `receipt.ts`. | **`RSK-04` RLS inactive + recursive**; `notifications` crash; PII leaks on `PUBLIC` projects; Google `userinfo` `aud`/`azp`; SAML gated `503`; live prod lags at `0bb97fb`. | Close `RSK-04` (`BL-01`), `BL-05`, `P2-01..04`, deploy HEAD. |
| **Data Retention & Erasure** | **Locally verified (partial)** | GDPR post-commit object unlink (`privacy.service.ts:453-496`), `upload.service.ts` rollback. | Zero TTL purge for `idempotency_keys`/`rate_limit_buckets`; no `PENDING_DELETE` retry sweeper; `listArtifacts*` omits `storageState`. | Add sweeper + TTL purge (`P2-08`, `P2-11`). |
| **Capacity & Performance** | **Unmeasured** | `DB_POOL_MAX=20`, `statement_timeout=15s`, keyset digest pagination. | PG write/req without Redis; no load test executed; unbounded memory maps; `542 KB` landing HTML. | Attach Redis + cap maps + run basic load baseline post-Prog 0. |
| **Failure Handling** | **Locally verified (partial)** | `QueueService` `AbortSignal`→`DEAD`, `RedisService` reconnect, honest Resend prod errors. | `idempotency.interceptor.ts` fail-open `pgAcquire`; `QueueService` no runtime Redis reconnect/PG fallback; crawlers bypass `CircuitBreakerService`. | Fix `pgAcquire` (`BL-09`) + `QueueService` + crawler breakers. |
| **Operational Ownership** | **Single-owner / Unformalized** | Clear `AGENTS.md` + runbooks + lead architect metadata. | No automated rollback gate or on-call escalation matrix; `release-verify.yml` runs decoupled from `ci.yml`. | Gate `release-verify.yml` on CI; document backup/secret owner cadence. |
| **Release Rollback Capability** | **Manual only** | Immutable git history + Render manual rollback; `schema_migrations` additive design. | **Zero down-migration runner**; destructive mistakes require manual SQL/restore; untested backup restore. | Verify restore drill first; keep migrations strictly expand/contract additive. |

---

## 2. Live Runtime Observation (`2026-12-31T06:35:55Z`)
- `GET https://cambium-api-ufj3.onrender.com/health/liveness` → `HTTP 200` (`uptimeSeconds: 179`).
- `GET https://cambium-api-ufj3.onrender.com/health` → `HTTP 200`, `gitSha: "0bb97fb18e62"`, `database: "connected"`, `redis: "degraded"`, `circuitBreakers: {}`.
- `GET https://cambium-api-ufj3.onrender.com/health/readiness` → `HTTP 200`, `gitSha: "0bb97fb18e62"`, `schemaParity: "ok"`, **`appliedMigrations: 24`**.
- `GET https://cambium-research.vercel.app/` → `HTTP 200`, HTML length `541,940` bytes.
