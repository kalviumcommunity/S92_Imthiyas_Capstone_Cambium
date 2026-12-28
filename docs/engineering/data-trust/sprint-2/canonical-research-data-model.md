# Sprint 2 — Canonical Research Data Model & Lifecycle

- **Hierarchy:** `Organization > Workspace (group_projects) > Project/Document (workspace_documents) > Revision (workspace_document_revisions)`.
- **Change Classification (never conflate):**
  1. **New content version** (`workspace_document_revisions`, increments `version` atomically via `UPDATE ... WHERE version`).
  2. **Metadata correction** (updates metadata + records actor/timestamp; does NOT claim external re-verification).
  3. **External source snapshot** (re-ingested OpenAlex/Crossref/Grants.gov payload retaining original `canonical_identifier` & retrieval time).
  4. **Derived AI representation** (`AI_GENERATED` — never inherits source `VERIFIED` status).
- **Retention & Deletion:** Legal/GDPR retention timelines remain flagged **`[REQUIRES LEGAL REVIEW]`**; soft archival (`is_archived`) preferred over destructive deletes on shared scholarly records.
