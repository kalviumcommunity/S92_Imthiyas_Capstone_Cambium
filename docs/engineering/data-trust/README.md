# Cambium Research — Data Lifecycle, Provenance & Trust Index

> **Branch:** `engineering/cambium-data-trust` (branched from `main` `cce215f`)  
> **Standards Aligned:** W3C PROV-DM (relational, PG16 — `₹0` extra infra), DOI/Crossref, ORCID, OpenAlex, `docs/content/content-quality-standard.md` 4-tier epistemic model.

## Delivered in This Build
- **Migration `021`** ([021_data_trust_provenance_and_verification.sql](../../../server/src/database/migrations/021_data_trust_provenance_and_verification.sql)) — additive, reversible `provenance_verification_records` table with RLS & `CHECK` constraints.
- **Canonical Enums** ([epistemic-tier.ts](../../../server/src/common/trust/epistemic-tier.ts)) — `EpistemicTier`, `VerificationScope`, `VerificationOutcome`.
- **Scoped Citation Honesty** (`citation-verifier.service.ts`) — adds `epistemicTier: 'SOURCE_LINKED'`, `verificationScope: 'SOURCE_ALLOWLIST_MATCH'`, and `claimSupportChecked: false` (backward-compatible).
- **BibTeX Integrity Fix** (`client/lib/citation.ts`) — `generateBibtex()` now invokes `escapeLatex()` on `title`, `venue`, and `authors`.
- **Regression Suite** (`tests/unit/28-data-trust-provenance.spec.ts`).

## Documents
- [Sprint 1 — Research Data Inventory](sprint-1/complete-research-data-inventory.md)
- [Sprint 2 — Canonical Research Data Model](sprint-2/canonical-research-data-model.md)
- [Sprint 3 — Provenance & Trust Gap Register](sprint-3/provenance-and-trust-gap-register.md)
- [Sprint 4 — Verification Framework Spec](sprint-4/verification-framework-specification.md)
- [Decision Register](DATA-TRUST-DECISION-REGISTER.md)
