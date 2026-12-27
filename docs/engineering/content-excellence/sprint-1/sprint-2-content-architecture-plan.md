# Sprint 1 — Transition Plan to Sprint 2 Content Architecture

> **Gate 1 Status:** `PASSED` (`@content-s1-verifier` `#69`) · **Next Phase:** Sprint 2 (Docs-only Content Design System & Replacement Copy)

## Sprint 2 Swarm Assignment (Disjoint Doc Ownership)

1. **`voice-style-owner`**
   - `docs/engineering/content-excellence/sprint-2/cambium-product-voice-and-tone.md`
   - `docs/engineering/content-excellence/sprint-2/content-style-guide.md`
   - `docs/engineering/content-excellence/sprint-2/anti-slop-editorial-framework.md`
   - `docs/engineering/content-excellence/sprint-2/content-information-architecture.md`
2. **`terminology-patterns-owner`**
   - `docs/engineering/content-excellence/sprint-2/cambium-product-glossary.md`
   - `docs/engineering/content-excellence/sprint-2/product-terminology-architecture.md`
   - `docs/engineering/content-excellence/sprint-2/microcopy-pattern-library.md`
3. **`metadata-claims-owner`**
   - `docs/engineering/content-excellence/sprint-2/metadata-standards.md`
   - `docs/engineering/content-excellence/sprint-2/content-claim-evidence-register.md`
   - `docs/engineering/content-excellence/sprint-2/page-by-page-replacement-copy.md`
   - `docs/engineering/content-excellence/sprint-2/content-implementation-plan.md`
4. **`content-s2-verifier`** (Independent Gate 2)
   - Validates every replacement row against `CNT-CAN-01..26`, enforces `0` Integrity/Accuracy scores of `1` or `2`, confirms single-URL indexing & legal-review guards, and signs off Gate 2 before Sprint 3 edits any application code.

## Non-Negotiable Sprint 2 Constraints
- **Preserve:** homepage headline `"Your research world, connected."`, single-URL Google indexing policy (`sitemap.ts` = `/` only + `noindex` on non-`/` routes), legal policies flagged `[REQUIRES LEGAL REVIEW]`.
- **US English** + **sentence case** for UI chrome (Title Case reserved for proper product/module names).
- **4-tier epistemic labels** replacing overused `"Verified"`: `Verified` (cryptographic/OAuth check actually run), `Source-linked` (external registry/DOI link present), `Human-reviewed` / `Self-reported`, `AI-generated` / `Unverified`.
