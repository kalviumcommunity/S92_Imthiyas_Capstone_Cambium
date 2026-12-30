-- ==============================================================================
-- Migration 025: Remediation 005 — Audit Ledger Integrity & Append-Only Protection
-- Additive, idempotent migration (RSK-11 & RSK-02 immutable org snapshot).
-- Never mutates historical payload, current_hash, previous_hash, or created_at.
--
-- Adds:
--   1. public.audit_logs.chain_seq (BIGINT GENERATED ALWAYS AS IDENTITY, monotonic ordering)
--   2. public.audit_logs.hash_version (SMALLINT, default 1 for legacy rows; new writes use 2)
--   3. public.audit_logs.organization_id (UUID NULL snapshot, one-time pre-trigger backfill
--      strictly for legacy rows hash_version IS NULL OR < 2)
--   4. Deterministic chain_seq index & org index
--   5. BEFORE UPDATE OR DELETE row trigger AND BEFORE TRUNCATE statement trigger
--
-- Rollback:
--   DROP TRIGGER IF EXISTS trg_audit_logs_no_truncate ON public.audit_logs;
--   DROP TRIGGER IF EXISTS trg_audit_logs_append_only ON public.audit_logs;
--   DROP FUNCTION IF EXISTS public.prevent_audit_log_mutation();
--   DROP INDEX IF EXISTS public.idx_audit_logs_chain_seq;
--   DROP INDEX IF EXISTS public.idx_audit_logs_org_created;
--   ALTER TABLE IF EXISTS public.audit_logs
--     DROP COLUMN IF EXISTS chain_seq,
--     DROP COLUMN IF EXISTS hash_version,
--     DROP COLUMN IF EXISTS organization_id;
-- ==============================================================================

DO $$
DECLARE
  v_trigger_exists BOOLEAN;
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'audit_logs'
  ) THEN
    -- 1. Monotonic sequence preventing same-ms UUIDv4 forks and TIMESTAMPTZ microsecond truncation
    IF NOT EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'audit_logs' AND column_name = 'chain_seq'
    ) THEN
      ALTER TABLE public.audit_logs
        ADD COLUMN chain_seq BIGINT GENERATED ALWAYS AS IDENTITY;
    END IF;

    -- 2. Schema version tracking for honest historical verification compatibility
    ALTER TABLE public.audit_logs
      ADD COLUMN IF NOT EXISTS hash_version SMALLINT NULL DEFAULT 1;

    -- 3. Immutable tenant snapshot column (RSK-02 org-transfer shift fix for new rows)
    ALTER TABLE public.audit_logs
      ADD COLUMN IF NOT EXISTS organization_id UUID NULL;

    -- Check whether append-only trigger already exists so re-runs are strictly idempotent
    SELECT EXISTS (
      SELECT 1 FROM pg_trigger
      WHERE tgname = 'trg_audit_logs_append_only'
        AND tgrelid = 'public.audit_logs'::regclass
    ) INTO v_trigger_exists;

    -- Only backfill BEFORE the trigger is installed, strictly on legacy rows (< 2) so v2 hashes are never broken
    IF NOT v_trigger_exists AND EXISTS (
      SELECT 1 FROM information_schema.tables
      WHERE table_schema = 'public' AND table_name = 'users'
    ) THEN
      UPDATE public.audit_logs a
      SET organization_id = u.organization_id
      FROM public.users u
      WHERE a.organization_id IS NULL
        AND (a.hash_version IS NULL OR a.hash_version < 2)
        AND a.user_id = u.id
        AND u.organization_id IS NOT NULL;
    END IF;

    -- 4. Deterministic monotonic ordering & tenant-scoped query indexes
    CREATE UNIQUE INDEX IF NOT EXISTS idx_audit_logs_chain_seq
      ON public.audit_logs (chain_seq ASC);

    CREATE INDEX IF NOT EXISTS idx_audit_logs_org_created
      ON public.audit_logs (organization_id, created_at DESC);
  END IF;
END $$;

-- 5. Append-only tamper-resistance trigger (blocks UPDATE, DELETE, and TRUNCATE)
-- Note: A DB superuser/table owner can still drop these triggers; this is defense-in-depth,
-- not cryptographic immutability or non-repudiation.
CREATE OR REPLACE FUNCTION public.prevent_audit_log_mutation()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  RAISE EXCEPTION 'audit_logs is append-only: % operations are prohibited.', TG_OP;
END;
$$;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'audit_logs'
  ) THEN
    DROP TRIGGER IF EXISTS trg_audit_logs_append_only ON public.audit_logs;
    CREATE TRIGGER trg_audit_logs_append_only
      BEFORE UPDATE OR DELETE ON public.audit_logs
      FOR EACH ROW
      EXECUTE FUNCTION public.prevent_audit_log_mutation();

    DROP TRIGGER IF EXISTS trg_audit_logs_no_truncate ON public.audit_logs;
    CREATE TRIGGER trg_audit_logs_no_truncate
      BEFORE TRUNCATE ON public.audit_logs
      FOR EACH STATEMENT
      EXECUTE FUNCTION public.prevent_audit_log_mutation();
  END IF;
END $$;
