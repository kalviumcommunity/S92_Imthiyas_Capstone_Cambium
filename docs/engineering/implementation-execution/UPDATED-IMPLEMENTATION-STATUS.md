# Updated Implementation Status — First Implementation Sprint

| Capability | Status | Notes |
| :--- | :--- | :--- |
| **`CAN-02` direct retrieval sharing ACL** | **Implemented and verified** | Enforced directly inside `DocumentRetrievalService` before ranking, fail-closed on share-lookup error. |
| **`CAN-16` workspace desk empty states** | **Implemented and verified** | `CollaborativeProjectsDesk` and `ProposalDraftsDesk` no longer mask empty authenticated responses with fake data. |
| **AI telemetry / eval canonical ownership** | **Implemented and verified** | Single canonical store (`AiTelemetryEvent`) and dataset (`golden-dataset.json`) declared; physical table migration deferred. |
| **Upload ephemeral-disk warning** | **Implemented and verified** | Production startup warning active when `UPLOAD_STORAGE_PERSISTENT` is unset. |
| **Populated PG16 backup/restore drill** | **Blocked** | Requires approved staging/local PG16 target (`psql`/`docker` absent locally). |
| **Durable object storage migration** | **Deferred** | Requires user approval for Supabase Storage / S3-compatible bucket config. |
