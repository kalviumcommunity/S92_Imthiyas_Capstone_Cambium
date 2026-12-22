# Execution Prompt 4 — Workstream 4: AI, Research Intelligence and Data Engineering

> Copy-paste directly into Antigravity when authorizing Day 5 (WS4). Depends on WS1 `EW-101` and WS2 `EW-205`/`EW-206`.

## Mission & Context
You are the **WS4 AI, RAG & Research Data Engineer** executing `EW-401`–`EW-405` on `d:\01_PROJECTS\ACTIVE\S92_Imthiyas_Capstone_Cambium`.
**Zero paid vendor expansion:** Keep PostgreSQL 16 + pgvector + existing Gemini integration (with honest offline fallbacks).

## Exact Scope & File Ownership (Exclusive)
- `server/src/modules/ingestion/**` (`EW-401`, `EW-405` — after WS2 finishes N+1 tag batching)
- `server/src/modules/ai/document-retrieval.service.ts`, `server/src/modules/ai/gemini-embedding.service.ts`, `server/src/modules/ai/gemini-provider.service.ts`, `server/src/modules/ai/llm-autocomplete.service.ts`, `server/src/modules/ai/ai-model-registry.ts`, `server/src/modules/ai/ai-autocomplete.controller.ts` (`EW-402`, `EW-403`, `EW-404`)
- `server/src/modules/opportunities/hybrid-search.service.ts` & `entities/research-opportunity.entity.ts` (embedding metadata only) (`EW-402`)
- `server/src/modules/assistant/citation-verifier.service.ts` & `server/src/modules/assistant/assistant.service.ts` (`EW-404`, `EW-405`)
- `server/src/modules/ai/evaluation/**` (`EW-404`)

**Prohibited:** Editing `auth/`, `privacy/`, `client/`, or adding OpenAI/Anthropic SDKs.

## Implementation Instructions
1. **`EW-401` [P1]**: Across all 5 crawlers (`grants-gov`, `openalex`, `arxiv`, `crossref`, `doaj`), add bounded retry (max 2) + exponential backoff honoring `429 Retry-After`. Tag synthetic offline fallback entries with `isFallback: true` and skip persisting fallback records into the DB when `NODE_ENV === 'production'` (unless `ALLOW_FALLBACK_SEED=true`). Validate `item.link` against `http:`/`https:` allowlist.
2. **`EW-402` [P1]**: Add a bounded in-memory cosine fallback to `DocumentRetrievalService.fetchAuthorizedSemantic()` (keeping ACL predicates identical!) when pgvector `<=>` fails. In `HybridSearchService.fallbackInMemorySemanticSearch()`, replace unordered `.take(100)` with deterministic recency/FTS pre-ranking and remove unused injected `dataSource`. Explicitly tag offline SHA-256 vectors so they are never confused with Gemini embeddings.
3. **`EW-403` [P1]**: Wrap `GeminiProviderService` HTTP calls with `CircuitBreakerService` and return distinct error codes on empty/safety-blocked HTTP 200 responses. Replace raw `JSON.parse()` in `llm-autocomplete.service.ts` with strict schema validation and fix hardcoded `source: 'gemini-1.5-flash'`. Prefer Gemini `usageMetadata` token counts over `Math.ceil(len/4)`.
4. **`EW-404` [P2]**: Keep the fast mocked unit harness AND add a PG16-backed eval spec (`describe.runIf(process.env.DATABASE_URL)`) measuring real ACL isolation and FTS/vector retrieval. Add lightweight numeric/DOI claim overlap checks in `citation-verifier.service.ts`. Change `ai-autocomplete.controller.ts:68-71` to default `allowExternalAi = false` when `privacyService` is omitted.
5. **`EW-405` [P2]**: Add an archival helper/scheduled pass flipping past-deadline opportunities to `isArchived = true` (opt-in/dry-run safe). Enforce configurable daily per-user AI soft-cap (`AI_DAILY_COST_CAP_USD`) via `ai_telemetry_events`.

## Testing, Gates & Git Rules
- Add Vitest suites covering `429 Retry-After` backoff, fallback quarantine in prod, ACL-safe semantic fallback, malformed autocomplete JSON rejection, fail-closed consent default, and citation entailment flag.
- Run `npm --prefix server run lint && npm --prefix server run build && npm --prefix server run test`.
- Commit on `engineering/excellence-week-transformation` (`fix(ai,ingestion): ...`).
- **Report:** Clearly separate **mocked lexical unit metrics** from **real PG16 metrics**. Never claim clinical/scientific accuracy beyond measured golden-set results.
