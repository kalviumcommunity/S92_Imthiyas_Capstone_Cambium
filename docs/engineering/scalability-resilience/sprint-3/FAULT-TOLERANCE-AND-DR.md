# Sprint 3 — Fault Tolerance & DR

- **Circuit Breakers**: `CircuitBreakerService` transitions `CLOSED` → `OPEN` → `HALF_OPEN` → `CLOSED` with optional fallbacks and accurate per-breaker cooldown tracking (`SR-CB-01`).
- **Graceful Degradation**: Redis absence falls back to in-memory cache and PostgreSQL durable `background_jobs` worker (`₹0` zero-Redis mode).
- **Recovery Status**: Backup/restore scripts exist (`scripts/backup-db.*`, `scripts/restore-db.*`, `scripts/verify-backup-restore-drill.mjs`); a live populated PG16 + upload-storage restore drill remains `NOT VERIFIED`.
