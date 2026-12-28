# Cambium Research — AI Research Intelligence & Evaluation Index

> **Branch:** `engineering/cambium-ai-intelligence` (branched from `main` `3cdcaad`)  
> **Git / Deploy State:** **Not committed, not merged, not pushed, not deployed** (awaiting owner approval).  
> **Cost:** `₹0` extra infrastructure (PostgreSQL 16 + pgvector + existing Gemini free-tier + deterministic fallback).

## Key Engineering Fix Delivered (`AI-RET-01`)
- **`DocumentRetrievalService`** now captures `{ model, isMockFallback }` from `GeminiEmbeddingService`, filters `chunk.embeddingModel = :embeddingModel` when querying with live embeddings (preventing cross-space cosine comparison between Gemini and deterministic fallback vectors), and returns `embeddingModelUsed` + `usedFallbackEmbedding`.
- Added unit test #5 in `server/src/modules/ai/document-retrieval.spec.ts` and Jest regression Suite 29 (`tests/unit/29-ai-intelligence-guards.spec.ts`).

## Sprint Records
- [Sprint 1 — AI Capability Inventory](sprint-1/AI-CAPABILITY-INVENTORY.md)
- [Sprint 2 — RAG & Permission-Aware Architecture](sprint-2/RAG-ARCHITECTURE.md)
- [Sprint 3 — Evaluation & Citation Framework](sprint-3/AI-EVALUATION-FRAMEWORK.md)
- [Sprint 4 — Security, Governance & Readiness](sprint-4/AI-PRODUCTION-READINESS-FRAMEWORK.md)
