# Sprint 3 — AI Evaluation Framework

- **Layer 1 (Deterministic):** `ai-evaluation.harness.spec.ts`, `citation-verifier.service.ts`, `document-retrieval.spec.ts`, `29-ai-intelligence-guards.spec.ts`.
- **Layer 2 (Reference-based):** `golden-dataset.json` (`acl_isolation`, `abstention`, `grounded_synthesis`, `prompt_injection_defense`, `citation_verification`, `deliverables_extraction`).
- **Layer 3–4 (Model-assisted / Human):** Proposed future evaluations — **zero fabricated benchmark scores** reported.
- **Canonical Dataset:** `server/src/modules/ai/evaluation/golden-dataset.json` (`analytics/ai-eval-dataset.ts` is CI smoke helper only).
