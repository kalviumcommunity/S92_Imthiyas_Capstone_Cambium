-- ==============================================================================
-- Migration 018: Settings Security (TOTP 2FA, Per-Device Sessions, Org Invites)
-- Additive, idempotent migration backing /settings Security & Organization tabs.
-- ==============================================================================

ALTER TABLE IF EXISTS public.users
  ADD COLUMN IF NOT EXISTS totp_secret VARCHAR(128) NULL,
  ADD COLUMN IF NOT EXISTS totp_enabled BOOLEAN NOT NULL DEFAULT FALSE;

CREATE TABLE IF NOT EXISTS public.user_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  device_label VARCHAR(200) NOT NULL DEFAULT 'Unknown Device',
  ip_prefix VARCHAR(64) NULL,
  user_agent VARCHAR(500) NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  revoked_at TIMESTAMPTZ NULL
);

CREATE INDEX IF NOT EXISTS idx_user_sessions_user_active
  ON public.user_sessions (user_id, last_seen_at DESC)
  WHERE revoked_at IS NULL;

CREATE TABLE IF NOT EXISTS public.organization_invites (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NULL,
  inviter_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  email VARCHAR(255) NOT NULL,
  role VARCHAR(80) NOT NULL DEFAULT 'Researcher',
  token_hash VARCHAR(128) NOT NULL,
  status VARCHAR(24) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'ACCEPTED', 'REVOKED', 'EXPIRED')),
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_org_invites_inviter_created
  ON public.organization_invites (inviter_id, created_at DESC);

ALTER TABLE public.user_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.organization_invites ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'user_sessions' AND policyname = 'user_sessions_owner_isolation'
  ) THEN
    CREATE POLICY user_sessions_owner_isolation ON public.user_sessions
      USING (user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'organization_invites' AND policyname = 'organization_invites_inviter_isolation'
  ) THEN
    CREATE POLICY organization_invites_inviter_isolation ON public.organization_invites
      USING (
        inviter_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
        OR current_setting('app.current_user_role', true) IN ('SuperAdmin', 'RDDirector', 'UniversityLeadership')
      );
  END IF;
END $$;
