# Backup, Recovery & Storage Durability Runbook

**Document ID:** `OPS-DR-CAMBIUM-2026-R007`  
**Status:** Implemented locally (app/script layer + migration `027`); **live PG16 `pg_dump`/`pg_restore` drill and durable object-storage attachment pending external environment setup.**

---

## 1. Architecture Summary

| Layer | Current Implementation | Durability Status |
| :--- | :--- | :--- |
| **PostgreSQL 16** | Managed PostgreSQL (Render / Supabase / Docker `cambium_pgdata`) | Provider-managed persistence; verify scheduled snapshots in provider dashboard. |
| **Database Backups** | `scripts/backup-db.mjs` & `scripts/backup-db.sh` (prefers `pg_dump --format=custom --compress=6` with `pg_restore --list` TOC check; batched streaming data-only fallback when `pg_dump` unavailable, marked `COMPLETED_UNVERIFIED_DATA_ONLY`). | Atomic `.tmp` → rename; SHA-256 manifest; retention `BACKUP_RETENTION_DAYS=7` with floor `BACKUP_MIN_KEEP=2`. |
| **Database Restoration** | `scripts/restore-db.mjs` & `scripts/restore-db.sh` (mandatory manifest/checksum constant-time verification, streaming `.sql.gz` decompression, `pg_restore --single-transaction --exit-on-error`, `--verify-only`, `--confirm-target=<db>` for non-local/prod, post-restore row-count check). | Verified by unit tests; **live PG16 end-to-end drill pending Linux/CI `postgresql-client`**. |
| **Uploaded Artifacts** | `ArtifactStorageProvider` abstraction (`LocalDiskStorageProvider` atomic `.tmp`+rename default; zero-SDK `S3CompatibleStorageProvider` for Cloudflare R2 / Supabase Storage S3 / MinIO). `docker-compose.yml` mounts `cambium_uploads:/app/uploads`. | **Local/ephemeral on Render** until `ARTIFACT_STORAGE_BACKEND=s3` credentials or persistent disk are configured (`UPLOAD_STORAGE_PERSISTENT=false`). |
| **GDPR Erasure** | `PrivacyService.executeAccountErasure()` collects refs inside/before tx, commits DB deletion FIRST, and deletes stored objects strictly post-commit. | Prevents permanent file destruction on rolled-back DB transactions. |
| **TLS Verification** | Shared `scripts/lib/db-tls.mjs` defaults `rejectUnauthorized: true` and hard-enforces `true` when `NODE_ENV=production`. | Zero `rejectUnauthorized: false` left in `scripts/*-db.mjs`. |

---

## 2. Backup Lifecycle States

`INITIATED` → `RUNNING` → `COMPLETED` → `VERIFIED` → `RETAINED`  
Non-happy states: `COMPLETED_UNVERIFIED_DATA_ONLY` (fallback without `pg_dump` — no DDL/RLS/triggers), `FAILED`, `INTERRUPTED`, `CORRUPTED`, `EXPIRED`, `RESTORE_REJECTED`.

---

## 3. RPO / RTO Targets vs Measured Evidence

| Failure Scenario | Proposed Target | Current Evidence Status | Next Required Action |
| :--- | :---: | :---: | :--- |
| App instance loss (DB) | RPO ≤ 24h / RTO ≤ 15m | **Unverified** | Enable daily Render/Supabase backups + run `verify-backup-restore-drill.mjs --mode=full-restore`. |
| App instance loss (Uploads) | RPO = 0 / RTO ≤ 5m | **Not achieved on Render starter** | Configure free-tier Cloudflare R2 or Supabase Storage S3 env vars (`ARTIFACT_STORAGE_BACKEND=s3`). |
| DB corruption / bad migration | RPO ≤ 24h / RTO ≤ 1h | **Unverified** (`pg_dump`/`psql` absent on Windows dev host) | Run CI/Linux drill with isolated `RESTORE_TEST_DATABASE_URL`. |
| Accidental deletion | RPO ≤ 24h / RTO ≤ 1h | **Unverified** | Verify provider PITR or off-host daily `pg_dump -Fc` to S3/R2. |

---

## 4. Reproducible Commands

```bash
# 1. Create a backup (requires postgresql-client for full custom-format dump)
DATABASE_URL="postgresql://..." S3_BUCKET="s3://your-bucket" node scripts/backup-db.mjs

# 2. Verify archive integrity without modifying any database
node scripts/restore-db.mjs --archive=cambium_backup_<ts>.dump --verify-only

# 3. Full isolated restore drill (NEVER pass production DATABASE_URL as RESTORE_TEST_DATABASE_URL)
DATABASE_URL="postgresql://..." \
RESTORE_TEST_DATABASE_URL="postgresql://.../cambium_restore_test" \
node scripts/verify-backup-restore-drill.mjs --mode=full-restore

# 4. Read-only inventory & latest archive checksum check
DATABASE_URL="postgresql://..." node scripts/verify-backup-restore-drill.mjs --mode=snapshot-check

# 5. Schema, table, and embedding-space verification
DATABASE_URL="postgresql://..." node scripts/verify-db.mjs
```

---

## 5. Free-Tier Durable Object Storage Setup (Optional, Operator Action)

No paid storage service has been provisioned. To enable durable uploads on Render/cloud hosts:
1. Create a private bucket on **Cloudflare R2** (10 GB free) or **Supabase Storage (S3 protocol)** with encryption at rest enabled.
2. Set environment variables on `cambium-api`:
   - `ARTIFACT_STORAGE_BACKEND=s3`
   - `ARTIFACT_S3_ENDPOINT=https://<account>.r2.cloudflarestorage.com`
   - `ARTIFACT_S3_BUCKET=<private-bucket>`
   - `ARTIFACT_S3_REGION=auto`
   - `ARTIFACT_S3_ACCESS_KEY_ID=<secret>`
   - `ARTIFACT_S3_SECRET_ACCESS_KEY=<secret>`
3. Verify via `GET /api/v1/upload/storage-status` (as `SuperAdmin`): confirms `{ backend: "s3_compatible", durable: true }`.
4. Before cutting over existing local files, copy them preserving `stored_file_name` keys and run `reconcileStorage({ verifyHashes: true })` to verify 0 missing objects and 0 hash mismatches. Do **not** delete local files until verified.
