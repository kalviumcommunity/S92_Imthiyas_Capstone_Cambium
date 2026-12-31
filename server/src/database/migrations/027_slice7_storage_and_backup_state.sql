-- ==============================================================================
-- CAMBIUM ENTERPRISE RESEARCH OPERATING SYSTEM
-- MIGRATION 027: ARTIFACT STORAGE LIFECYCLE & BACKUP METADATA LEDGER
-- Remediation 007 (RSK-16, RSK-19): Additive, non-destructive storage tracking
-- and backup-run metadata ledger (zero backup payloads stored in DB).
-- ==============================================================================

-- 1. Storage lifecycle columns on upload_artifacts
ALTER TABLE IF EXISTS public.upload_artifacts
  ADD COLUMN IF NOT EXISTS storage_backend VARCHAR(32) NOT NULL DEFAULT 'local',
  ADD COLUMN IF NOT EXISTS storage_key VARCHAR(400),
  ADD COLUMN IF NOT EXISTS storage_state VARCHAR(24) NOT NULL DEFAULT 'COMMITTED',
  ADD COLUMN IF NOT EXISTS verified_at TIMESTAMPTZ;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'upload_artifacts'
  ) THEN
    UPDATE public.upload_artifacts
    SET storage_key = stored_file_name
    WHERE storage_key IS NULL AND stored_file_name IS NOT NULL;

    CREATE INDEX IF NOT EXISTS idx_upload_artifacts_storage_state
      ON public.upload_artifacts (storage_backend, storage_state);

    IF NOT EXISTS (
      SELECT 1 FROM pg_constraint WHERE conname = 'chk_upload_artifacts_storage_state'
    ) THEN
      ALTER TABLE public.upload_artifacts
        ADD CONSTRAINT chk_upload_artifacts_storage_state
        CHECK (storage_state IN ('STAGED', 'COMMITTED', 'PENDING_DELETE', 'DELETED', 'MISSING'));
    END IF;
  END IF;
END $$;

-- 2. Operational backup metadata ledger (metadata only — never archive bytes or secrets)
CREATE TABLE IF NOT EXISTS public.backup_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  backup_id VARCHAR(120) NOT NULL UNIQUE,
  lifecycle_state VARCHAR(40) NOT NULL,
  mode VARCHAR(40) NOT NULL,
  includes_schema BOOLEAN NOT NULL DEFAULT false,
  restore_verified BOOLEAN NOT NULL DEFAULT false,
  archive_location VARCHAR(500),
  sha256 VARCHAR(64),
  compressed_bytes BIGINT,
  table_count INT,
  total_rows BIGINT,
  schema_version VARCHAR(120),
  error_summary TEXT,
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ,
  verified_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_backup_runs_state_started
  ON public.backup_runs (lifecycle_state, started_at DESC);

ALTER TABLE IF EXISTS public.backup_runs ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON public.backup_runs FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON public.backup_runs FROM authenticated;
  END IF;
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'backup_runs'
  ) THEN
    DROP POLICY IF EXISTS backup_runs_superadmin_only ON public.backup_runs;
    CREATE POLICY backup_runs_superadmin_only ON public.backup_runs
      FOR ALL
      USING (current_setting('app.current_user_role', true) = 'SuperAdmin')
      WITH CHECK (current_setting('app.current_user_role', true) = 'SuperAdmin');
  END IF;
END $$;
