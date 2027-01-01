# 05 — Data and Storage Security

**Document ID:** `CAMBIUM-SEC-ASSURANCE-05`

## 1. Database Transport, Secrets & Integrity

- **TLS Verification:** `database.config.ts:113-118` and `scripts/lib/db-tls.mjs` default to `rejectUnauthorized: true` in production.
- **Secrets Lifecycle:** No hardcoded production secrets in tracked source; Gitleaks `8.21.2` (SHA-256 verified) runs on full git history in `ci.yml:249-255`.
- **Audit Ledger (`RSK-11`, mig `025`):** Canonical `v2` SHA-256 chain (`audit-hash.util.ts`), full `chain_seq` keyset verification in `AuditService.verifyLedgerIntegrity()`, `UPDATE`/`DELETE`/`TRUNCATE` append-only triggers, `AUDIT_HMAC_SECRET` signed proof export. *(Pending live deploy to Render; `AuditInterceptor` async `tap` drop risk & `REPEATABLE READ` snapshot remain documented follow-ups.)*
- **Backups (`RSK-16`, Slice 7):** Streaming `pg_dump -Fc` + `pg_export_snapshot()` scripts verified statically; **no live PG16 restore drill executed yet on this Windows host** (requires Linux/CI PG16). `public.backup_runs` has `0` automated writers currently.

## 2. File & Artifact Storage Security

- **Controls verified (`upload.controller.ts`, `upload.service.ts`, `artifact-storage.provider.ts`, `s3-compatible-storage.provider.ts`):**
  - `50MB` cap (reject `0` bytes), extension & MIME allowlists, magic-byte sniffing (`%PDF-`, `PK\x03\x04`, `JSON.parse`, rejects `MZ`, `\x7fELF`, `#!`, leading `<script`).
  - `sanitizeFilename`, `assertSafeStorageKey`, `LocalDiskStorageProvider` `realpathSync` symlink/path-traversal containment.
  - `downloadArtifact` emits `X-Content-Type-Options: nosniff`, `Cache-Control: private, no-store`, and `Content-Disposition: attachment`.
  - `S3CompatibleStorageProvider` enforces `https:` in prod, blocks private/metadata/NAT64 endpoints in prod, forbids embedded creds, and sets **`redirect: 'error'`** on all 5 `fetch()` calls.
  - **Fixed in P2-005:** `listArtifactsAsync`, `listArtifacts`, and `getArtifactMetadata` now filter/reject `PENDING_DELETE`, `DELETED`, and `MISSING` rows.
- **Remaining gaps:**
  - No automated **`PENDING_DELETE` sweeper** cron/worker if deletion is interrupted mid-flight.
  - Render local disk is ephemeral (`UPLOAD_STORAGE_PERSISTENT="false"` in `render.yaml:31`) until S3-compatible credentials (R2/Supabase Storage) are enabled in prod.
  - Cross-check extension-to-MIME pairing in `validateFile()` and forward governance metadata (`workspaceId`, `dataClassification`, `aiProcessingAllowed`) in `uploadBatch()`.
