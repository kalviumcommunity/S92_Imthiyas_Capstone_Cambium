-- Migration 028: Restore background_jobs partial unique index for idempotency_key
-- Fixes RSK-25: `idx_bg_jobs_idemp` existed only in `schema.sql` (line 411) and was
-- missing from migrations 001..027, causing PG 42P10 on `ON CONFLICT (idempotency_key)
-- WHERE idempotency_key IS NOT NULL` in `IngestionController.archiveExpired()`.
--
-- Rollback (manual): DROP INDEX IF EXISTS public.idx_bg_jobs_idemp;

DO $$
BEGIN
  IF to_regclass('public.background_jobs') IS NOT NULL THEN
    -- Deduplicate any legacy duplicate non-null idempotency keys before enforcing uniqueness.
    DELETE FROM public.background_jobs a
    USING public.background_jobs b
    WHERE a.idempotency_key IS NOT NULL
      AND a.idempotency_key = b.idempotency_key
      AND (
        COALESCE(a.completed_at, a.updated_at, a.created_at) < COALESCE(b.completed_at, b.updated_at, b.created_at)
        OR (
          COALESCE(a.completed_at, a.updated_at, a.created_at) = COALESCE(b.completed_at, b.updated_at, b.created_at)
          AND a.id::text < b.id::text
        )
      );

    CREATE UNIQUE INDEX IF NOT EXISTS idx_bg_jobs_idemp
      ON public.background_jobs (idempotency_key)
      WHERE idempotency_key IS NOT NULL;
  END IF;
END
$$;
