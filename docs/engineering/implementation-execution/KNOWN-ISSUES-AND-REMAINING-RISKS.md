# Known Issues & Remaining Risks

1. **Ephemeral disk uploads (`uploads/artifacts`):** Render free tier resets local disk on redeploys — startup warning is now logged, but uploaded files remain non-durable until moved to persistent/object storage.
2. **Backup/restore drill (`verify-backup-restore-drill.mjs`):** Not yet run against a populated staging/local PG16 database (`psql`/`docker` absent locally).
3. **Legacy `ai_request_telemetry` table:** Still written by `AssistantService`; consolidate writes/reads into `AiTelemetryEvent` in a future migration once dashboards are verified.
4. **Remaining `"Dr. Elena Rodriguez"` fixtures (`DEF-10`):** Still present in non-workspace showcase/seed/DTO files (`discover`, `intelligence`, `os`, `portfolio`, `publications`, `PaymentCheckoutModal`, `useOptimisticQueries`, `scholarly-api`, `server/.../seed.ts`, `saml.*`).
5. **Legal review (`DEF-01`–`DEF-03`):** `DisclaimerContent.tsx:18,188` and GDPR Article 17/20 labels remain pending owner/legal sign-off.
