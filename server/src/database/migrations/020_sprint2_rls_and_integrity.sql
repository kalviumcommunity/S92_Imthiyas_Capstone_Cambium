-- ==============================================================================
-- CAMBIUM ENTERPRISE RESEARCH OPERATING SYSTEM
-- MIGRATION 020: Sprint 2 RLS Policy Fixes, GUC Unification & Integrity Closure
-- Additive, idempotent migration addressing CAN-01, CAN-06, CAN-08, S1-BE-15:
--   1. Fix 'RDDirector' -> 'R&DDirector' literal across migrations 017-019.
--   2. Unify GUCs in 006/008 policies to app.current_user_id / app.current_user_role.
--   3. Enforce status='ACCEPTED', revoked_at IS NULL, and unexpired expires_at on
--      group_projects, project_members, workspace_comments, document_chunks,
--      upload_artifacts, workspace_documents, and workspace_document_revisions.
--   4. Widen users.totp_secret to TEXT for AES-256-GCM ciphertext storage.
--   5. Add editorial decision columns & status support on peer_review_assignments.
--   6. Add missing indexes/checks (resource_shares scope check,
--      peer_review_assignments(reviewer_id, status), unique org invite token_hash).
--   7. Lock down idempotency_keys & rate_limit_buckets against PostgREST anon/auth.
-- ==============================================================================

-- 1. Widen users.totp_secret to TEXT for encrypted AES-256-GCM payload storage
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'users' AND column_name = 'totp_secret'
  ) THEN
    ALTER TABLE public.users ALTER COLUMN totp_secret TYPE TEXT;
  END IF;
END $$;

-- 2. Fix 'RDDirector' -> 'R&DDirector' on peer_review_evaluations (017)
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'peer_review_evaluations'
  ) THEN
    DROP POLICY IF EXISTS peer_review_evaluations_owner_or_admin ON public.peer_review_evaluations;
    CREATE POLICY peer_review_evaluations_owner_or_admin ON public.peer_review_evaluations
      USING (
        reviewer_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
        OR current_setting('app.current_user_role', true) IN (
          'SuperAdmin', 'R&DDirector', 'UniversityLeadership', 'ComplianceOfficer'
        )
      );
  END IF;
END $$;

-- 3. Fix 'RDDirector' -> 'R&DDirector' on peer_review_credit_matrices (017)
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'peer_review_credit_matrices'
  ) THEN
    DROP POLICY IF EXISTS peer_review_credit_matrices_owner_or_admin ON public.peer_review_credit_matrices;
    CREATE POLICY peer_review_credit_matrices_owner_or_admin ON public.peer_review_credit_matrices
      USING (
        owner_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
        OR current_setting('app.current_user_role', true) IN (
          'SuperAdmin', 'R&DDirector', 'UniversityLeadership', 'ComplianceOfficer'
        )
      );
  END IF;
END $$;

-- 4. Fix 'RDDirector' -> 'R&DDirector' on organization_invites (018)
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'organization_invites'
  ) THEN
    DROP POLICY IF EXISTS organization_invites_inviter_isolation ON public.organization_invites;
    CREATE POLICY organization_invites_inviter_isolation ON public.organization_invites
      USING (
        inviter_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
        OR current_setting('app.current_user_role', true) IN (
          'SuperAdmin', 'R&DDirector', 'UniversityLeadership', 'DepartmentHead'
        )
      );
  END IF;
END $$;

-- 5. Peer review assignments: add editorial decision columns, status CHECK, and fix 'R&DDirector' (019)
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'peer_review_assignments'
  ) THEN
    ALTER TABLE public.peer_review_assignments
      ADD COLUMN IF NOT EXISTS decision VARCHAR(24) NULL,
      ADD COLUMN IF NOT EXISTS decision_notes TEXT NULL,
      ADD COLUMN IF NOT EXISTS decided_by UUID NULL REFERENCES public.users(id) ON DELETE SET NULL,
      ADD COLUMN IF NOT EXISTS decided_at TIMESTAMPTZ NULL;

    -- Refresh status CHECK to support 'DECIDED' editorial workflow state
    BEGIN
      ALTER TABLE public.peer_review_assignments
        DROP CONSTRAINT IF EXISTS peer_review_assignments_status_check;
      ALTER TABLE public.peer_review_assignments
        ADD CONSTRAINT peer_review_assignments_status_check
        CHECK (status IN ('ASSIGNED', 'SUBMITTED', 'DECIDED', 'REVOKED'));
    EXCEPTION
      WHEN duplicate_object THEN NULL;
    END;

    DROP POLICY IF EXISTS peer_review_assignments_access ON public.peer_review_assignments;
    CREATE POLICY peer_review_assignments_access ON public.peer_review_assignments
      USING (
        reviewer_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
        OR assigned_by = NULLIF(current_setting('app.current_user_id', true), '')::uuid
        OR current_setting('app.current_user_role', true) IN (
          'SuperAdmin', 'R&DDirector', 'UniversityLeadership', 'DepartmentHead', 'PI'
        )
      );

    CREATE INDEX IF NOT EXISTS idx_peer_review_assignments_reviewer_status
      ON public.peer_review_assignments (reviewer_id, status);
  END IF;
END $$;

-- 6. Unify GUCs on institution_memberships (006/008) to app.current_user_id / app.current_user_role
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'institution_memberships'
  ) THEN
    DROP POLICY IF EXISTS institution_memberships_self_or_admin ON public.institution_memberships;
    CREATE POLICY institution_memberships_self_or_admin ON public.institution_memberships
      USING (
        NULLIF(current_setting('app.current_user_id', true), '') = user_id::text
        OR current_setting('app.current_user_role', true) = 'SuperAdmin'
      );
  END IF;
END $$;

-- 7. Update upload_artifacts (008): unify GUCs & enforce ACCEPTED + non-revoked + unexpired
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'upload_artifacts'
  ) THEN
    DROP POLICY IF EXISTS upload_artifacts_owner_or_workspace_read ON public.upload_artifacts;
    CREATE POLICY upload_artifacts_owner_or_workspace_read ON public.upload_artifacts
      USING (
        uploader_id = NULLIF(current_setting('app.current_user_id', true), '')
        OR current_setting('app.current_user_role', true) = 'SuperAdmin'
        OR (
          workspace_id IS NOT NULL
          AND EXISTS (
            SELECT 1 FROM public.project_members pm
            WHERE pm.project_id = upload_artifacts.workspace_id
              AND pm.user_id::text = NULLIF(current_setting('app.current_user_id', true), '')
              AND pm.status = 'ACCEPTED'
              AND pm.revoked_at IS NULL
              AND (pm.expires_at IS NULL OR pm.expires_at > NOW())
          )
        )
      );
  END IF;
END $$;

-- 8. Update stale membership RLS policies on group_projects, project_members, workspace_comments (001)
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_proc WHERE proname = 'cambium_actor_uuid'
  ) THEN
    IF EXISTS (
      SELECT 1 FROM information_schema.tables
      WHERE table_schema = 'public' AND table_name = 'group_projects'
    ) AND EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'project_members' AND column_name = 'revoked_at'
    ) THEN
      DROP POLICY IF EXISTS projects_member_access ON public.group_projects;
      CREATE POLICY projects_member_access ON public.group_projects
        FOR ALL USING (
          owner_id = public.cambium_actor_uuid()
          OR EXISTS (
            SELECT 1 FROM public.project_members pm
            WHERE pm.project_id = group_projects.id
              AND pm.user_id = public.cambium_actor_uuid()
              AND pm.status = 'ACCEPTED'
              AND pm.revoked_at IS NULL
              AND (pm.expires_at IS NULL OR pm.expires_at > NOW())
          )
        );
    END IF;

    IF EXISTS (
      SELECT 1 FROM information_schema.tables
      WHERE table_schema = 'public' AND table_name = 'project_members'
    ) AND EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'project_members' AND column_name = 'revoked_at'
    ) THEN
      DROP POLICY IF EXISTS project_members_scope ON public.project_members;
      CREATE POLICY project_members_scope ON public.project_members
        FOR SELECT USING (
          user_id = public.cambium_actor_uuid()
          OR EXISTS (
            SELECT 1 FROM public.group_projects gp
            WHERE gp.id = project_members.project_id
              AND gp.owner_id = public.cambium_actor_uuid()
          )
          OR EXISTS (
            SELECT 1 FROM public.project_members active_pm
            WHERE active_pm.project_id = project_members.project_id
              AND active_pm.user_id = public.cambium_actor_uuid()
              AND active_pm.status = 'ACCEPTED'
              AND active_pm.revoked_at IS NULL
              AND (active_pm.expires_at IS NULL OR active_pm.expires_at > NOW())
          )
        );
    END IF;

    IF EXISTS (
      SELECT 1 FROM information_schema.tables
      WHERE table_schema = 'public' AND table_name = 'workspace_comments'
    ) AND EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'project_members' AND column_name = 'revoked_at'
    ) THEN
      DROP POLICY IF EXISTS workspace_comments_member ON public.workspace_comments;
      CREATE POLICY workspace_comments_member ON public.workspace_comments
        FOR ALL USING (
          author_id = public.cambium_actor_uuid()
          OR EXISTS (
            SELECT 1 FROM public.project_members pm
            WHERE pm.project_id = workspace_comments.project_id
              AND pm.user_id = public.cambium_actor_uuid()
              AND pm.status = 'ACCEPTED'
              AND pm.revoked_at IS NULL
              AND (pm.expires_at IS NULL OR pm.expires_at > NOW())
          )
        );
    END IF;

    IF EXISTS (
      SELECT 1 FROM information_schema.tables
      WHERE table_schema = 'public' AND table_name = 'document_chunks'
    ) AND EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'project_members' AND column_name = 'revoked_at'
    ) THEN
      DROP POLICY IF EXISTS document_chunks_acl_select ON public.document_chunks;
      CREATE POLICY document_chunks_acl_select ON public.document_chunks
        FOR SELECT USING (
          visibility = 'PUBLIC'
          OR owner_id = public.cambium_actor_uuid()
          OR (
            workspace_id IS NOT NULL AND EXISTS (
              SELECT 1 FROM public.project_members pm
              WHERE pm.project_id = document_chunks.workspace_id
                AND pm.user_id = public.cambium_actor_uuid()
                AND pm.status = 'ACCEPTED'
                AND pm.revoked_at IS NULL
                AND (pm.expires_at IS NULL OR pm.expires_at > NOW())
            )
          )
          OR (
            visibility = 'ORGANIZATION'
            AND organization_id IS NOT NULL
            AND organization_id = public.cambium_actor_org_uuid()
          )
        );
    END IF;

    IF EXISTS (
      SELECT 1 FROM information_schema.tables
      WHERE table_schema = 'public' AND table_name = 'workspace_documents'
    ) AND EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'project_members' AND column_name = 'revoked_at'
    ) THEN
      DROP POLICY IF EXISTS workspace_documents_member_isolation ON public.workspace_documents;
      CREATE POLICY workspace_documents_member_isolation ON public.workspace_documents
        USING (
          EXISTS (
            SELECT 1 FROM public.group_projects gp
            WHERE gp.id = workspace_documents.project_id
              AND (
                gp.owner_id = public.cambium_actor_uuid()
                OR gp.visibility = 'PUBLIC'
                OR EXISTS (
                  SELECT 1 FROM public.project_members pm
                  WHERE pm.project_id = gp.id
                    AND pm.user_id = public.cambium_actor_uuid()
                    AND pm.status = 'ACCEPTED'
                    AND pm.revoked_at IS NULL
                    AND (pm.expires_at IS NULL OR pm.expires_at > NOW())
                )
              )
          )
        );
    END IF;

    IF EXISTS (
      SELECT 1 FROM information_schema.tables
      WHERE table_schema = 'public' AND table_name = 'workspace_document_revisions'
    ) AND EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'project_members' AND column_name = 'revoked_at'
    ) THEN
      DROP POLICY IF EXISTS workspace_doc_revisions_member_isolation ON public.workspace_document_revisions;
      CREATE POLICY workspace_doc_revisions_member_isolation ON public.workspace_document_revisions
        USING (
          EXISTS (
            SELECT 1 FROM public.group_projects gp
            WHERE gp.id = workspace_document_revisions.project_id
              AND (
                gp.owner_id = public.cambium_actor_uuid()
                OR EXISTS (
                  SELECT 1 FROM public.project_members pm
                  WHERE pm.project_id = gp.id
                    AND pm.user_id = public.cambium_actor_uuid()
                    AND pm.status = 'ACCEPTED'
                    AND pm.revoked_at IS NULL
                    AND (pm.expires_at IS NULL OR pm.expires_at > NOW())
                )
              )
          )
        );
    END IF;
  END IF;
END $$;

-- 9. Missing integrity checks & indexes (S1-BE-15)
DO $$
BEGIN
  -- Ensure resource_shares scope matches required target column when no violating rows exist
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'resource_shares'
  ) THEN
    IF NOT EXISTS (
      SELECT 1 FROM pg_constraint WHERE conname = 'chk_resource_shares_scope_target'
    ) AND NOT EXISTS (
      SELECT 1 FROM public.resource_shares
      WHERE NOT (
        scope = 'PRIVATE'
        OR (scope = 'USER' AND recipient_user_id IS NOT NULL)
        OR (scope = 'WORKSPACE' AND workspace_id IS NOT NULL)
        OR (scope = 'INSTITUTION' AND organization_id IS NOT NULL)
        OR (scope = 'LINK' AND token_hash IS NOT NULL)
      )
    ) THEN
      ALTER TABLE public.resource_shares
        ADD CONSTRAINT chk_resource_shares_scope_target CHECK (
          scope = 'PRIVATE'
          OR (scope = 'USER' AND recipient_user_id IS NOT NULL)
          OR (scope = 'WORKSPACE' AND workspace_id IS NOT NULL)
          OR (scope = 'INSTITUTION' AND organization_id IS NOT NULL)
          OR (scope = 'LINK' AND token_hash IS NOT NULL)
        );
    END IF;
  END IF;

  -- Unique index on organization_invites.token_hash if no duplicates exist
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'organization_invites'
  ) THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.organization_invites
      GROUP BY token_hash
      HAVING COUNT(*) > 1
    ) THEN
      CREATE UNIQUE INDEX IF NOT EXISTS uq_organization_invites_token_hash
        ON public.organization_invites (token_hash);
    END IF;
  END IF;
END $$;

-- 10. Lock down migration 016 backend-only tables against PostgREST anon/auth roles
ALTER TABLE IF EXISTS public.idempotency_keys ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.idempotency_keys NO FORCE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.rate_limit_buckets ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.rate_limit_buckets NO FORCE ROW LEVEL SECURITY;
