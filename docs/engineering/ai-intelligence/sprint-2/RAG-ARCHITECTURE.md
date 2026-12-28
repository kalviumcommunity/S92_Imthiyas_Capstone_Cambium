# Sprint 2 — RAG & Permission-Aware Architecture

1. Authenticate caller (`JwtAuthGuard`).
2. Resolve active `memberWorkspaceIds` + active `resource_shares` (`SharingService`, failing closed on error).
3. Generate query embedding via `GeminiEmbeddingService`; keep `model` and `isMockFallback`.
4. Filter `document_chunks` by ACL `WHERE` **and** `embeddingModel` (when live embedding) **before** pgvector cosine distance or `tsvector` ranking.
5. Merge via RRF (`K = 60`), deduplicate by `contentHash`.
6. Wrap untrusted excerpts in `<untrusted_source_data>` tags; run `CitationVerifierService` (`epistemicTier: 'SOURCE_LINKED'`, `claimSupportChecked: false`).
7. Return honest `embeddingModelUsed` / `usedFallbackEmbedding` metadata.
