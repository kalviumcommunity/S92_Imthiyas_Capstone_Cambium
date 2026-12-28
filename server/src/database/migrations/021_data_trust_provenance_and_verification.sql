-- ==============================================================================
-- Migration 021: Scoped Provenance & Verification Records (W3C PROV-DM aligned)
-- Additive, idempotent, zero-cost PostgreSQL 16 schema extension.
-- Rollback: DROP TABLE IF EXISTS public.provenance_verification_records;
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.provenance_verification_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  entity_type VARCHAR(60) NOT NULL,
  entity_id VARCHAR(255) NOT NULL,
  assertion_scope VARCHAR(48) NOT NULL CHECK (
    assertion_scope IN (
      'IDENTIFIER_VALIDITY',
      'SOURCE_EXISTENCE',
      'SOURCE_ALLOWLIST_MATCH',
      'METADATA_CONSISTENCY',
      'DOCUMENT_CHECKSUM',
      'AUTHOR_IDENTITY',
      'HUMAN_REVIEW',
      'AI_GENERATED_OUTPUT'
    )
  ),
  epistemic_tier VARCHAR(24) NOT NULL CHECK (
    epistemic_tier IN (
      'VERIFIED',
      'SOURCE_LINKED',
      'HUMAN_REVIEWED',
      'SELF_REPORTED',
      'AI_GENERATED',
      'UNVERIFIED'
    )
  ),
  outcome VARCHAR(24) NOT NULL CHECK (
    outcome IN (
      'VERIFIED',
      'PARTIALLY_VERIFIED',
      'UNVERIFIED',
      'UNABLE_TO_VERIFY',
      'CONFLICTING',
      'OUTDATED',
      'SOURCE_UNAVAILABLE'
    )
  ),
  method VARCHAR(80) NOT NULL,
  source_name VARCHAR(120) NULL,
  source_identifier VARCHAR(255) NULL,
  evidence_url VARCHAR(1000) NULL,
  actor_id UUID NULL REFERENCES public.users(id) ON DELETE SET NULL,
  notes TEXT NULL,
  checked_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_prov_verif_entity
  ON public.provenance_verification_records(entity_type, entity_id, checked_at DESC);

CREATE INDEX IF NOT EXISTS idx_prov_verif_scope_outcome
  ON public.provenance_verification_records(assertion_scope, outcome);

ALTER TABLE public.provenance_verification_records ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'provenance_verification_records'
      AND policyname = 'prov_verif_select_authenticated'
  ) THEN
    CREATE POLICY prov_verif_select_authenticated
      ON public.provenance_verification_records
      FOR SELECT
      USING (
        current_setting('app.current_user_role', true) IN ('SuperAdmin', 'UniversityLeadership', 'R&DDirector', 'ComplianceOfficer')
        OR actor_id::text = current_setting('app.current_user_id', true)
      );
  END IF;
END $$;
