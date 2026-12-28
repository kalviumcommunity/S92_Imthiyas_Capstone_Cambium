# Sprint 1 — Complete Research Data Inventory

> **Verified Counts:** `48` module entities + `3` database entities (`audit_log`, `background_job`, `outbox_event`) · `21` SQL migrations (`001`–`021`).

| Domain | Tables / Entities | Primary Source of Truth | Record Class |
| :--- | :--- | :--- | :--- |
| **Identity** | `users`, `research_interests`, `organizations`, `institution_memberships`, `departments`, `auth_verification_otps` | Cambium PG16 (+ ORCID/Google OAuth external IDs) | Native / External-linked |
| **Discovery** | `research_opportunities`, `tags`, `bookmarks`, `saved_searches` | External APIs (OpenAlex/Europe PMC/Crossref/Grants.gov) or Creator | Imported / Native |
| **Workspaces** | `group_projects`, `project_members`, `project_activity_logs`, `workspace_comments`, `workspace_documents`, `workspace_document_revisions` | Cambium PG16 (atomic `version` lock) | Native / User-submitted |
| **Materials** | `upload_artifacts`, `document_chunks` | Local ephemeral disk (`uploads/artifacts` — warning active!) + PG16 metadata/pgvector | User-submitted / Derived |
| **Governance & Privacy** | `proposals`, `proposal_revisions`, `proposal_reviews`, `compliance_protocols`, `funding_accounts`, `budget_line_items`, `expense_requests`, `consent_records`, `privacy_requests`, `user_privacy_preferences`, `audit_log` | Cambium PG16 | Native (`[REQUIRES LEGAL REVIEW]` for retention/GDPR) |
| **AI & Telemetry** | `ai_conversations`, `ai_messages`, `ai_request_telemetry` (legacy), `ai_telemetry_events` (canonical), `analytics_events`, `client_error_events` | Cambium PG16 | AI-generated / Operational |
| **Provenance (`021`)** | `provenance_verification_records` | Cambium PG16 (RLS enabled) | Scoped verification events |
