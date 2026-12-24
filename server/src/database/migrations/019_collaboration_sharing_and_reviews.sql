-- ==============================================================================
-- Migration 019: Milestone 02 Collaboration (Resource Sharing & Peer Assignments)
-- Additive, idempotent migration with RLS enabled on all new tables.
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.resource_shares (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  resource_type VARCHAR(40) NOT NULL CHECK (
    resource_type IN ('workspace_document', 'upload_artifact', 'project', 'research_opportunity')
  ),
  resource_id VARCHAR(255) NOT NULL,
  owner_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  scope VARCHAR(24) NOT NULL CHECK (
    scope IN ('PRIVATE', 'USER', 'WORKSPACE', 'INSTITUTION', 'LINK')
  ),
  recipient_user_id UUID NULL REFERENCES public.users(id) ON DELETE CASCADE,
  workspace_id UUID NULL,
  organization_id UUID NULL,
  permission VARCHAR(16) NOT NULL DEFAULT 'READ' CHECK (
    permission IN ('READ', 'COMMENT', 'EDIT')
  ),
  token_hash VARCHAR(64) NULL,
  expires_at TIMESTAMPTZ NULL,
  revoked_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_resource_shares_owner
  ON public.resource_shares (owner_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_resource_shares_recipient_active
  ON public.resource_shares (recipient_user_id, resource_type, resource_id)
  WHERE revoked_at IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_resource_shares_token_hash
  ON public.resource_shares (token_hash)
  WHERE token_hash IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.peer_review_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  manuscript_ref VARCHAR(120) NOT NULL,
  title VARCHAR(500) NOT NULL,
  abstract TEXT NOT NULL DEFAULT '',
  author_id UUID NULL REFERENCES public.users(id) ON DELETE SET NULL,
  reviewer_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  assigned_by UUID NULL REFERENCES public.users(id) ON DELETE SET NULL,
  blind_alias VARCHAR(80) NOT NULL DEFAULT 'Anonymous Reviewer',
  status VARCHAR(20) NOT NULL DEFAULT 'ASSIGNED' CHECK (
    status IN ('ASSIGNED', 'SUBMITTED', 'REVOKED')
  ),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_peer_review_active_assignment
  ON public.peer_review_assignments (manuscript_ref, reviewer_id)
  WHERE status <> 'REVOKED';

CREATE INDEX IF NOT EXISTS idx_chat_messages_room_created
  ON public.chat_messages (room_id, created_at DESC)
  WHERE deleted_at IS NULL;

ALTER TABLE public.resource_shares ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.peer_review_assignments ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'resource_shares' AND policyname = 'resource_shares_owner_or_recipient'
  ) THEN
    CREATE POLICY resource_shares_owner_or_recipient ON public.resource_shares
      USING (
        owner_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
        OR (
          revoked_at IS NULL
          AND (expires_at IS NULL OR expires_at > NOW())
          AND recipient_user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
        )
        OR current_setting('app.current_user_role', true) = 'SuperAdmin'
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'peer_review_assignments' AND policyname = 'peer_review_assignments_access'
  ) THEN
    CREATE POLICY peer_review_assignments_access ON public.peer_review_assignments
      USING (
        reviewer_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
        OR current_setting('app.current_user_role', true) IN ('SuperAdmin', 'RDDirector', 'UniversityLeadership')
      );
  END IF;
END $$;
