-- ==============================================================================
-- Migration 017: Blind Peer Review & CRediT Matrix Persistence
-- Additive, idempotent migration backing /peer-review with real PostgreSQL storage.
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.peer_review_evaluations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  manuscript_ref VARCHAR(120) NOT NULL,
  reviewer_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  verdict VARCHAR(20) NOT NULL CHECK (verdict IN ('accept', 'minor', 'major', 'reject')),
  originality_score NUMERIC(3,1) NOT NULL DEFAULT 8.0 CHECK (originality_score >= 0 AND originality_score <= 10),
  rigor_score NUMERIC(3,1) NOT NULL DEFAULT 8.0 CHECK (rigor_score >= 0 AND rigor_score <= 10),
  reproducibility_score NUMERIC(3,1) NOT NULL DEFAULT 8.0 CHECK (reproducibility_score >= 0 AND reproducibility_score <= 10),
  thoroughness_score NUMERIC(3,1) NOT NULL DEFAULT 8.0 CHECK (thoroughness_score >= 0 AND thoroughness_score <= 10),
  comments TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (manuscript_ref, reviewer_id)
);

CREATE INDEX IF NOT EXISTS idx_peer_review_evaluations_manuscript
  ON public.peer_review_evaluations (manuscript_ref);

CREATE TABLE IF NOT EXISTS public.peer_review_credit_matrices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  manuscript_ref VARCHAR(120) NOT NULL,
  owner_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  matrix_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (manuscript_ref, owner_id)
);

ALTER TABLE public.peer_review_evaluations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.peer_review_credit_matrices ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'peer_review_evaluations' AND policyname = 'peer_review_evaluations_owner_or_admin'
  ) THEN
    CREATE POLICY peer_review_evaluations_owner_or_admin ON public.peer_review_evaluations
      USING (
        reviewer_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
        OR current_setting('app.current_user_role', true) IN ('SuperAdmin', 'RDDirector', 'UniversityLeadership', 'ComplianceOfficer')
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'peer_review_credit_matrices' AND policyname = 'peer_review_credit_matrices_owner_or_admin'
  ) THEN
    CREATE POLICY peer_review_credit_matrices_owner_or_admin ON public.peer_review_credit_matrices
      USING (
        owner_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
        OR current_setting('app.current_user_role', true) IN ('SuperAdmin', 'RDDirector', 'UniversityLeadership', 'ComplianceOfficer')
      );
  END IF;
END $$;
