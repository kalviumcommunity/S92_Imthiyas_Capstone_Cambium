# Next Sprint Recommendation

After committing/merging `engineering/first-implementation-sprint` (when approved):

1. **Durable Upload Storage (P0 Durability):** Configure Supabase Storage / free-tier S3-compatible adapter behind `UploadService` and set `UPLOAD_STORAGE_PERSISTENT=true`.
2. **Backup/Restore Drill + `CAN-01` RLS Check (P1 Reliability):** Execute `verify-backup-restore-drill.mjs` against a disposable staging/Docker PG16 instance populated with migrations `001`–`020`.
3. **Telemetry Consolidation & Workflow Sweep (P1/P2):** Route `AssistantService` writes to `AiTelemetryEvent` and finish the remaining `DEF-10` sample-persona cleanup across `discover`/`os`/`portfolio`/`publications`.
