-- ==============================================================================
-- Migration 023: P0 Security Slice 2 — Resource-Level Authorization Schema
-- Additive, idempotent migration (RSK-06 & RSK-14). Zero destructive changes.
--
-- Adds / hardens:
--   1. public.proposal_reviewer_assignments (explicit external/internal review assignments)
--      with split SELECT vs DML RLS policies using public.cambium_actor_org_uuid() and 'R&DDirector'
--   2. public.proposal_reviews unique stage index (proposal_id, reviewer_id, stage)
--   3. public.peer_review_assignments.organization_id & expires_at + tenant-scoped RLS
--   4. public.peer_review_credit_matrices.organization_id + tenant-scoped RLS
--   5. public.research_opportunities.organization_id
--
-- Rollback:
--   DROP INDEX IF EXISTS public.uq_proposal_reviews_stage;
--   DROP TABLE IF EXISTS public.proposal_reviewer_assignments;
--   ALTER TABLE IF EXISTS public.peer_review_assignments
--     DROP COLUMN IF EXISTS organization_id,
--     DROP COLUMN IF EXISTS expires_at;
--   ALTER TABLE IF EXISTS public.peer_review_credit_matrices
--     DROP COLUMN IF EXISTS organization_id;
--   ALTER TABLE IF EXISTS public.research_opportunities
--     DROP COLUMN IF EXISTS organization_id;
-- ==============================================================================

-- 1. Explicit proposal reviewer assignments (closes unassigned ExternalReviewer BOLA)
CREATE TABLE IF NOT EXISTS public.proposal_reviewer_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  proposal_id UUID NOT NULL REFERENCES public.proposals(id) ON DELETE CASCADE,
  reviewer_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  organization_id UUID NULL,
  assigned_by UUID NULL REFERENCES public.users(id) ON DELETE SET NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'ASSIGNED' CHECK (
    status IN ('ASSIGNED', 'SUBMITTED', 'REVOKED')
  ),
  expires_at TIMESTAMPTZ NULL,
  revoked_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_proposal_reviewer_active_assignment
  ON public.proposal_reviewer_assignments (proposal_id, reviewer_id)
  WHERE status <> 'REVOKED';

CREATE INDEX IF NOT EXISTS idx_proposal_reviewer_assignments_reviewer
  ON public.proposal_reviewer_assignments (reviewer_id, status);

CREATE INDEX IF NOT EXISTS idx_proposal_reviewer_assignments_org
  ON public.proposal_reviewer_assignments (organization_id);

ALTER TABLE public.proposal_reviewer_assignments ENABLE ROW LEVEL SECURITY;

-- Split SELECT vs write policies so bare reviewer_id cannot clear revoked_at/expires_at or reset status
DROP POLICY IF EXISTS proposal_reviewer_assignments_access ON public.proposal_reviewer_assignments;
DROP POLICY IF EXISTS proposal_reviewer_assignments_select ON public.proposal_reviewer_assignments;
DROP POLICY IF EXISTS proposal_reviewer_assignments_manage ON public.proposal_reviewer_assignments;

CREATE POLICY proposal_reviewer_assignments_select ON public.proposal_reviewer_assignments
  FOR SELECT
  USING (
    reviewer_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
    OR assigned_by = NULLIF(current_setting('app.current_user_id', true), '')::uuid
    OR current_setting('app.current_user_role', true) = 'SuperAdmin'
    OR (
      organization_id IS NOT NULL
      AND organization_id = public.cambium_actor_org_uuid()
      AND current_setting('app.current_user_role', true) IN (
        'R&DDirector', 'UniversityLeadership', 'DepartmentHead', 'ComplianceOfficer'
      )
    )
  );

CREATE POLICY proposal_reviewer_assignments_manage ON public.proposal_reviewer_assignments
  FOR ALL
  USING (
    assigned_by = NULLIF(current_setting('app.current_user_id', true), '')::uuid
    OR current_setting('app.current_user_role', true) = 'SuperAdmin'
    OR (
      organization_id IS NOT NULL
      AND organization_id = public.cambium_actor_org_uuid()
      AND current_setting('app.current_user_role', true) IN (
        'R&DDirector', 'UniversityLeadership', 'DepartmentHead', 'ComplianceOfficer'
      )
    )
  )
  WITH CHECK (
    assigned_by = NULLIF(current_setting('app.current_user_id', true), '')::uuid
    OR current_setting('app.current_user_role', true) = 'SuperAdmin'
    OR (
      organization_id IS NOT NULL
      AND organization_id = public.cambium_actor_org_uuid()
      AND current_setting('app.current_user_role', true) IN (
        'R&DDirector', 'UniversityLeadership', 'DepartmentHead', 'ComplianceOfficer'
      )
    )
  );

-- 2. Unique constraint preventing concurrent duplicate stage reviews per reviewer
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'proposal_reviews'
  ) THEN
    CREATE UNIQUE INDEX IF NOT EXISTS uq_proposal_reviews_stage
      ON public.proposal_reviews (proposal_id, reviewer_id, stage);
  END IF;
END $$;

-- 3. Peer review assignments: tenant snapshot, expiration, and org-scoped split RLS policies
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'peer_review_assignments'
  ) THEN
    ALTER TABLE public.peer_review_assignments
      ADD COLUMN IF NOT EXISTS organization_id UUID NULL,
      ADD COLUMN IF NOT EXISTS expires_at TIMESTAMPTZ NULL;

    -- Best-effort backfill from assigned_by user's current org (leaves NULL when unknown -> fail closed)
    UPDATE public.peer_review_assignments pra
    SET organization_id = u.organization_id
    FROM public.users u
    WHERE pra.organization_id IS NULL
      AND pra.assigned_by = u.id
      AND u.organization_id IS NOT NULL;

    CREATE INDEX IF NOT EXISTS idx_peer_review_assignments_org
      ON public.peer_review_assignments (organization_id);

    DROP POLICY IF EXISTS peer_review_assignments_access ON public.peer_review_assignments;
    DROP POLICY IF EXISTS peer_review_assignments_select ON public.peer_review_assignments;
    DROP POLICY IF EXISTS peer_review_assignments_manage ON public.peer_review_assignments;

    CREATE POLICY peer_review_assignments_select ON public.peer_review_assignments
      FOR SELECT
      USING (
        reviewer_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
        OR assigned_by = NULLIF(current_setting('app.current_user_id', true), '')::uuid
        OR current_setting('app.current_user_role', true) = 'SuperAdmin'
        OR (
          organization_id IS NOT NULL
          AND organization_id = public.cambium_actor_org_uuid()
          AND current_setting('app.current_user_role', true) IN (
            'R&DDirector', 'UniversityLeadership', 'DepartmentHead'
          )
        )
      );

    CREATE POLICY peer_review_assignments_manage ON public.peer_review_assignments
      FOR ALL
      USING (
        assigned_by = NULLIF(current_setting('app.current_user_id', true), '')::uuid
        OR current_setting('app.current_user_role', true) = 'SuperAdmin'
        OR (
          organization_id IS NOT NULL
          AND organization_id = public.cambium_actor_org_uuid()
          AND current_setting('app.current_user_role', true) IN (
            'R&DDirector', 'UniversityLeadership', 'DepartmentHead'
          )
        )
      )
      WITH CHECK (
        assigned_by = NULLIF(current_setting('app.current_user_id', true), '')::uuid
        OR current_setting('app.current_user_role', true) = 'SuperAdmin'
        OR (
          organization_id IS NOT NULL
          AND organization_id = public.cambium_actor_org_uuid()
          AND current_setting('app.current_user_role', true) IN (
            'R&DDirector', 'UniversityLeadership', 'DepartmentHead'
          )
        )
      );
  END IF;
END $$;

-- 4. Peer review CRediT matrices: tenant snapshot + org-scoped RLS
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'peer_review_credit_matrices'
  ) THEN
    ALTER TABLE public.peer_review_credit_matrices
      ADD COLUMN IF NOT EXISTS organization_id UUID NULL;

    UPDATE public.peer_review_credit_matrices m
    SET organization_id = u.organization_id
    FROM public.users u
    WHERE m.organization_id IS NULL
      AND m.owner_id = u.id
      AND u.organization_id IS NOT NULL;

    CREATE INDEX IF NOT EXISTS idx_peer_review_credit_matrices_org
      ON public.peer_review_credit_matrices (organization_id);

    DROP POLICY IF EXISTS peer_review_credit_matrices_owner_or_admin ON public.peer_review_credit_matrices;
    DROP POLICY IF EXISTS peer_review_credit_matrices_select ON public.peer_review_credit_matrices;
    DROP POLICY IF EXISTS peer_review_credit_matrices_manage ON public.peer_review_credit_matrices;

    CREATE POLICY peer_review_credit_matrices_select ON public.peer_review_credit_matrices
      FOR SELECT
      USING (
        owner_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
        OR current_setting('app.current_user_role', true) = 'SuperAdmin'
        OR (
          organization_id IS NOT NULL
          AND organization_id = public.cambium_actor_org_uuid()
          AND current_setting('app.current_user_role', true) IN (
            'R&DDirector', 'UniversityLeadership', 'ComplianceOfficer'
          )
        )
      );

    CREATE POLICY peer_review_credit_matrices_manage ON public.peer_review_credit_matrices
      FOR ALL
      USING (
        owner_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
        OR current_setting('app.current_user_role', true) = 'SuperAdmin'
      )
      WITH CHECK (
        owner_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
        OR current_setting('app.current_user_role', true) = 'SuperAdmin'
      );
  END IF;
END $$;

-- 5. Research opportunities: tenant ownership snapshot for R&DDirector scoping
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'research_opportunities'
  ) THEN
    ALTER TABLE public.research_opportunities
      ADD COLUMN IF NOT EXISTS organization_id UUID NULL;

    UPDATE public.research_opportunities ro
    SET organization_id = u.organization_id
    FROM public.users u
    WHERE ro.organization_id IS NULL
      AND ro.created_by_id = u.id
      AND u.organization_id IS NOT NULL;

    CREATE INDEX IF NOT EXISTS idx_research_opportunities_org
      ON public.research_opportunities (organization_id);
  END IF;
END $$;
