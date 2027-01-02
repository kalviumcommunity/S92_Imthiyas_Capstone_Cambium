# 04 — Database Performance and Query Optimization

**Document ID:** `CAMBIUM-PERF-04`  
**Important:** Zero `EXPLAIN (ANALYZE, BUFFERS)` timings were fabricated — live PG16 is unavailable on this Windows host.

## Current Pool & Timeout Config (`server/src/config/database.config.ts:166-179`)
- `DB_POOL_MAX=20`, `idleTimeoutMillis=30000`, `connectionTimeoutMillis=5000`, `statement_timeout=15000ms`.
- Missing: `lock_timeout`, `idle_in_transaction_session_timeout`, and TypeORM `maxQueryExecutionTime` slow-query logging in production.

## Confirmed Static Index Candidates *(Pending Live PG16 `EXPLAIN ANALYZE`)*
1. **`research_opportunities`:** Align FTS expression in `HybridSearchService.fetchLexicalCandidates` with `idx_opps_fts`; evaluate `(is_archived, created_at DESC)` and `pg_trgm` for `ILIKE '%...%'`.
2. **`document_chunks`:** Align `DocumentRetrievalService.fetchAuthorizedLexical` with `idx_doc_chunks_fts`; add leading `owner_id` index (currently `idx_doc_chunks_acl` leads with `visibility`).
3. **`notifications`:** Partial `(user_id, created_at DESC) WHERE is_read = false`.
4. **`audit_logs`:** `(user_id, created_at DESC)` for self-reads and `(organization_id, action, created_at DESC)`.
5. **`academic_posts`:** GIN index on `tags` (`TEXT[]`) + partial `(type, created_at DESC) WHERE moderation_status <> 'HIDDEN'`.
6. **`project_members`:** Partial `(project_id, user_id) WHERE status = 'ACCEPTED' AND revoked_at IS NULL`.
7. **`background_jobs`:** Partial `(started_at) WHERE status = 'RUNNING'` for stale-job reclaim.
8. **TTL cleanup (existing indexes unused):** Schedule purge jobs for expired `idempotency_keys` and `rate_limit_buckets`.
