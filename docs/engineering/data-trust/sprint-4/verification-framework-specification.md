# Sprint 4 — Verification Framework Specification

Aligned with `docs/content/content-quality-standard.md` and `server/src/common/trust/epistemic-tier.ts`:

| Tier | Enum | When Permitted | What It Does NOT Prove |
| :--- | :--- | :--- | :--- |
| **Tier 1** | `VERIFIED` | Actual cryptographic/OAuth/SHA-256 check ran | Broad factual truth or regulatory certification |
| **Tier 2** | `SOURCE_LINKED` / `HUMAN_REVIEWED` | External DOI/allowlist match or logged human review | Independent entailment or peer-review acceptance |
| **Tier 3** | `SELF_REPORTED` | User-submitted record or attestation | External registry verification |
| **Tier 4** | `AI_GENERATED` / `UNVERIFIED` | Model output or unchecked record | Factual correctness |

**Standards referenced:** W3C PROV-DM (relational mapping in `provenance_verification_records`), Crossref/DOI, ORCID, OpenAlex. No graph DB, no invented numeric trust scores.
