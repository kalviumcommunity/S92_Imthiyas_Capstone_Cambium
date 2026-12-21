-- ==============================================================================
-- Migration 015: Integrity & Distributed Reliability Constraints
-- Additive, idempotent migration:
--   1. Enforce UNIQUE (document_id, version) on workspace_document_revisions.
--   2. Enforce expires_at validity in workspace_documents & revisions RLS policies.
--   3. Enforce partial UNIQUE (post_id, reporter_id) WHERE status = 'OPEN' and
--      CHECK constraints on community_reports.reason / status.
--   4. Add next_attempt_at and locked_at columns on outbox_events for backoff
--      and stuck-claim recovery.
-- ==============================================================================

-- 1. Unique revision numbering per document
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'workspace_document_revisions'
  ) THEN
    CREATE UNIQUE INDEX IF NOT EXISTS uq_workspace_doc_revisions_doc_ver
      ON public.workspace_document_revisions (document_id, version);
  END IF;
END $$;

-- 2. Enforce member expiration in migration 010 RLS policies
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'workspace_documents'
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
                  AND (pm.expires_at IS NULL OR pm.expires_at > NOW())
              )
            )
        )
      );
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'workspace_document_revisions'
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
                  AND (pm.expires_at IS NULL OR pm.expires_at > NOW())
              )
            )
        )
      );
  END IF;
END $$;

-- 3. Community reports race-safe unique open report & domain CHECKs
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'community_reports'
  ) THEN
    CREATE UNIQUE INDEX IF NOT EXISTS uq_community_reports_open_reporter
      ON public.community_reports (post_id, reporter_id)
      WHERE status = 'OPEN';

    BEGIN
      ALTER TABLE public.community_reports
        ADD CONSTRAINT chk_community_reports_reason
        CHECK (reason IN ('MISINFORMATION', 'PLAGIARISM', 'HARASSMENT', 'SPAM', 'FABRICATED_CITATION', 'OTHER'));
    EXCEPTION
      WHEN duplicate_object THEN NULL;
    END;

    BEGIN
      ALTER TABLE public.community_reports
        ADD CONSTRAINT chk_community_reports_status
        CHECK (status IN ('OPEN', 'QUARANTINED', 'DISMISSED', 'APPEALED', 'RESTORED'));
    EXCEPTION
      WHEN duplicate_object THEN NULL;
    END;
  END IF;
END $$;

-- 4. Outbox exponential backoff & stuck-claim recovery columns
ALTER TABLE IF EXISTS public.outbox_events
  ADD COLUMN IF NOT EXISTS next_attempt_at TIMESTAMPTZ NULL,
  ADD COLUMN IF NOT EXISTS locked_at TIMESTAMPTZ NULL;

CREATE INDEX IF NOT EXISTS idx_outbox_pending_next_attempt
  ON public.outbox_events (status, next_attempt_at, created_at)
  WHERE status IN ('PENDING', 'PROCESSING');
