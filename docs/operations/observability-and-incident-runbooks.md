# Observability, Scheduled Jobs & Incident Runbooks

**Document ID:** `OPS-OBS-CAMBIUM-2026-R008`  
**Status:** Implemented locally with periodic proactive background evaluation (`ALERT_EVAL_INTERVAL_MS`, default 5m, `.unref()`'d). External free-tier webhook (`ALERT_WEBHOOK_URL`), `REDIS_URL`, and GitHub Actions secrets (`CAMBIUM_API_URL`, `CAMBIUM_CRON_KEY` + Render `CRON_API_KEY_SHA256`) require operator configuration.

---

## 1. Health & Telemetry Contract

| Endpoint | Auth | Purpose | Notes |
| :--- | :--- | :--- | :--- |
| `GET /health/liveness` | Public | Process alive check | Strictly local; never fails on DB/Redis blips. |
| `GET /health` | Public | Readiness + dependency status | Fails `503` if PostgreSQL down; reports safe `redisReason` (`connected`/`unconfigured`/`connection_failed`/`tls_error`/`disconnected`) and `storage: { backend, durable }`. |
| `GET /health/readiness` | Public | Readiness + schema parity | Same as `/health` plus migration parity check in `production`. |
| `GET /api/v1/telemetry/*` | `SuperAdmin` | Metrics, Prometheus, traces | In-memory process-local counters/spans (reset on restart). |
| `GET /api/v1/analytics/dashboards/engineering` | `SuperAdmin` | Ops dashboard + alerts | Evaluates DB, queue lag, Redis, backup age, cron age, storage durability. |
| `GET /api/v1/analytics/dashboards/ai` | `SuperAdmin` | AI runtime & offline evals | Cost/latency/fallback telemetry. |
| `GET /api/v1/analytics/dashboards/institution` | Org-scoped roles | Tenant aggregates | Scoped to caller `organizationId` (`k>=3` anonymity threshold). |

---

## 2. Scheduled-Job Inventory & Machine Auth

| Job | Trigger | Idempotency | Failure Detection |
| :--- | :--- | :--- | :--- |
| `archive-expired` | GitHub Actions Monday `03:00 UTC` → `POST /api/v1/ingestion/archive-expired` | Safe SQL update (`deadline < NOW()`) + UTC-day heartbeat upsert | Writes `COMPLETED` / `FAILED` heartbeat row to `background_jobs` (warns on heartbeat write failure); `CRON_JOB_MISSED` fires when never run or `> 8d`. |
| `weekly-deadline-digest` | `DeadlineDigestWorker` Monday `08:00 UTC` | `weekly-digest:YYYY-Www` ISO-week key | Keyset-paginated (`ORDER BY id ASC`), excludes archived opportunities, warns on 10k safety cap, per-recipient fault isolation, no `scholar@cambium.edu` fallback; timed-out jobs marked `DEAD` to avoid zombie duplicates (`JOB_EXECUTION_TIMEOUT_MS=120000`). |
| `daily-backup` | Host cron `scripts/cron/cambium-backup.sh` | `flock -n` overlap lock | `BACKUP_ALERT_WEBHOOK_URL` + `BACKUP_STALE_OR_MISSING` alert (`>36h` warn / `>72h` crit). |
| `outbox-relay` | 4s interval (`FOR UPDATE SKIP LOCKED`) | Row locking | Exponential backoff; `FAILED` dead-letter after 5 retries. |

### Zero-Downtime `CRON_API_KEY` Rotation
1. Generate a 32+ byte secret (`openssl rand -hex 32`) and compute its SHA-256 hex digest.
2. Add the new SHA-256 hash to Render `CRON_API_KEY_SHA256` (comma-separated alongside the old hash).
3. Update GitHub Actions secret `CAMBIUM_CRON_KEY` with the new plaintext key.
4. Ensure `CAMBIUM_API_URL` (`https://...`) is configured in GitHub Actions secrets, trigger `workflow_dispatch` on `archive-expired-grants.yml`, and confirm HTTP `200` in logs (workflow now fails if either secret is missing).
5. Remove the old hash from `CRON_API_KEY_SHA256`.

---

## 3. SLI / SLO Framework (Honest Baseline)

| SLI | Proposed Target | Current Measured Evidence |
| :--- | :---: | :--- |
| API Availability | `99.5%` / 30d | **Unmeasured** (no persistent external uptime history configured yet). |
| API p95 Latency | `<= 750ms` warn / `<= 2000ms` crit | Process-local only (`TelemetryService` resets on restart). |
| PostgreSQL Readiness | `100%` during serving | Checked on `/health` & `/health/readiness`. |
| Weekly Archive Cron | Every 7d (`<= 8d` alert) | Pending `CAMBIUM_CRON_KEY` + `CRON_API_KEY_SHA256` setup. |
| Daily Verified Backup | `<= 24h` (`<= 36h` warn / `<= 72h` crit) | Pending Linux/CI `pg_dump` + live restore drill. |

---

## 4. Concise Incident Runbooks

- **`RB-OBS-01` — API Outage / High 5xx:** Check Render deploy logs & `/health/liveness`. Verify last commit SHA (`gitSha` on `/health`). Roll back recent deploy if regression started immediately after rollout.
- **`RB-OBS-02` — Elevated p95 Latency / DB Failure:** Check `GET /api/v1/analytics/dashboards/engineering` (`activeConnections`, `waitingLocksCount`, `slowQueriesCount`). Verify PostgreSQL status in Render/Supabase console. Terminate stuck queries only with SuperAdmin approval.
- **`RB-OBS-03` — Redis Degraded:** Inspect `redisReason` on `/health`:
  - `unconfigured`: attach `REDIS_URL` in Render (required before multi-replica scaling).
  - `tls_error`: verify `REDIS_TLS_CA` / `rediss://` certificate trust.
  - `connection_failed` / `disconnected`: check Redis instance health; `RedisService` retries automatically with exponential backoff up to 60s.
- **`RB-OBS-04` — Background Job / Cron Failure:** Inspect `background_jobs` rows with `status = 'DEAD'` and `last_error`. For missed `archive-expired`, check GitHub Actions run history and verify `CAMBIUM_CRON_KEY` matches `CRON_API_KEY_SHA256`.
- **`RB-OBS-05` — Backup Failure / Stale Backup:** Follow [`backup-and-recovery-runbook.md`](./backup-and-recovery-runbook.md). Inspect `backup_runs.error_summary` / `.meta.json` `error` field; verify `pg_dump` availability, disk space, and S3/R2 upload credentials.
- **`RB-OBS-06` — Upload Storage Failure / Non-Durable:** Call `GET /api/v1/upload/storage-status` (`SuperAdmin`). If `durable: false` on Render, configure `ARTIFACT_STORAGE_BACKEND=s3` with free-tier R2/Supabase S3 env vars. Run `reconcileStorage()` after recovery.
- **`RB-OBS-07` — AI Provider / External Circuit Breaker Outage:** Inspect `GET /api/v1/analytics/dashboards/ai` and `/api/v1/health/circuit-breakers`. Verify `GEMINI_API_KEY` validity, quota, `AI_DAILY_COST_CAP_USD`, and any upstream circuit breaker in `OPEN` state. System degrades automatically to lexical FTS + deterministic synthesis while warning users honestly.
