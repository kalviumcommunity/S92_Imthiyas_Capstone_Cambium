# Sprint 1 — AI Capability Inventory

| Capability | Files | Status |
| :--- | :--- | :--- |
| Model & Prompt Registries | `ai-model-registry.ts`, `ai-prompt-registry.ts` | **Implemented** |
| Gemini Provider & Embeddings | `gemini-provider.service.ts`, `gemini-embedding.service.ts` | **Implemented** (`isMockFallback` surfaced) |
| Hybrid ACL Retrieval | `document-retrieval.service.ts` | **Implemented & Hardened** (`SharingService` + `embeddingModel` segregation) |
| Assistant, Tool Registry & Citation Verifier | `assistant.service.ts`, `ai-tool-registry.ts`, `citation-verifier.service.ts` | **Implemented** (sanitized tool errors + `SOURCE_LINKED` / `claimSupportChecked: false`) |
| Evaluation Harness | `evaluation/golden-dataset.json`, `evaluation/ai-evaluation.harness.spec.ts` | **Implemented** (18+ cases across ACL, abstention, contradiction, prompt-injection, citation scrubbing) |
| PDF Extraction & OCR | `upload/ocr/pdf-ocr.service.ts`, `pdf-ocr.worker.ts` | **Implemented** (safe error messages) |
| Semantic Claim Entailment | — | **Deferred** (beyond deterministic `[src:id]`/`DOI` allowlist match) |
