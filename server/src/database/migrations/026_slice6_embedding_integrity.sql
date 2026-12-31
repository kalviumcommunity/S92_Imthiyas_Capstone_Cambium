-- ==============================================================================
-- CAMBIUM ENTERPRISE RESEARCH OPERATING SYSTEM
-- MIGRATION 026: EMBEDDING-SPACE ISOLATION & NON-DESTRUCTIVE QUARANTINE
-- Remediation 006 (RSK-15): Separate verified model vectors from fallback/untagged
-- historical vectors without deleting any rows or destroying existing records.
-- ==============================================================================

-- 1. Non-destructive status classification on document_chunks
ALTER TABLE IF EXISTS public.document_chunks
  ADD COLUMN IF NOT EXISTS embedding_space_status VARCHAR(32) NOT NULL DEFAULT 'legacy_unverified';

-- 2. Non-destructive status classification on research_opportunities
ALTER TABLE IF EXISTS public.research_opportunities
  ADD COLUMN IF NOT EXISTS embedding_space_status VARCHAR(32) NOT NULL DEFAULT 'legacy_unverified';

-- 3. Classify existing document_chunks rows non-destructively (idempotent).
--    Pre-026 rows that inherited the schema default 'gemini-embedding-001' remain
--    'legacy_unverified' rather than being falsely promoted to 'active_verified_model',
--    because older fallback runs could have persisted SHA-256 vectors under that default.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'document_chunks'
  ) THEN
    UPDATE public.document_chunks
    SET embedding_space_status = CASE
      WHEN embedding IS NULL THEN 'missing'
      WHEN embedding_model IS NULL
        OR btrim(embedding_model) = ''
        OR lower(embedding_model) LIKE '%fallback%'
        OR lower(embedding_model) LIKE 'sha256%'
        OR lower(embedding_model) = 'unavailable'
        OR lower(embedding_model) = 'none'
        THEN 'quarantined_nonsemantic'
      ELSE 'legacy_unverified'
    END
    WHERE embedding_space_status = 'legacy_unverified';

    CREATE INDEX IF NOT EXISTS idx_doc_chunks_emb_space
      ON public.document_chunks (embedding_model, embedding_version, embedding_space_status);
  END IF;
END $$;

-- 4. Classify existing research_opportunities rows non-destructively (idempotent).
--    Pre-026 non-null rows stay 'legacy_unverified' until re-embedded under verified live ingestion.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'research_opportunities'
  ) THEN
    UPDATE public.research_opportunities
    SET embedding_space_status = CASE
      WHEN embedding IS NULL THEN 'missing'
      WHEN embedding_model IS NULL
        OR btrim(embedding_model) = ''
        OR lower(embedding_model) LIKE '%fallback%'
        OR lower(embedding_model) LIKE 'sha256%'
        OR lower(embedding_model) = 'unavailable'
        OR lower(embedding_model) = 'none'
        THEN 'quarantined_nonsemantic'
      ELSE 'legacy_unverified'
    END
    WHERE embedding_space_status = 'legacy_unverified';

    CREATE INDEX IF NOT EXISTS idx_opps_emb_space
      ON public.research_opportunities (embedding_model, embedding_space_status);
  END IF;
END $$;
