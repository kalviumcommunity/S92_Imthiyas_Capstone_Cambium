# Sprint 3 — Provenance & Trust Gap Register

| ID | Gap | Resolution Status |
| :--- | :--- | :--- |
| **`DT-CIT-01`** | `client/lib/citation.ts` `generateBibtex()` skipped `escapeLatex()` on `title`, `venue`, and `authors`. | **FIXED & VERIFIED** (`28-data-trust-provenance.spec.ts`) |
| **`DT-VER-01`** | `citation-verifier.service.ts` returned flat `verified: true` without stating verification scope or lack of semantic claim entailment. | **FIXED & VERIFIED** (additive `epistemicTier: 'SOURCE_LINKED'`, `verificationScope: 'SOURCE_ALLOWLIST_MATCH'`, `claimSupportChecked: false`) |
| **`DT-MIG-01`** | `research_opportunities.last_verified_at` (`009`) was a flat timestamp lacking scope, method, outcome, and actor. | **SCHEMA READY** (`021_data_trust_provenance_and_verification.sql` + `epistemic-tier.ts`); live PG16 apply runs on Render/CI. |
| **`DT-GAP-04`** | Semantic claim-to-passage entailment checking (beyond `[src:id]`/`DOI` allowlist match). | **DEFERRED** → `cambium_ai_intelligence_plan.md` Sprint 3. |
| **`DT-GAP-05`** | Durable upload artifact storage off Render ephemeral local disk. | **DEFERRED** (startup warning active via `80d9be7`). |
