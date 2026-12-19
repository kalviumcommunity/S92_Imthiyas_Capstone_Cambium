-- Wave 5: Community Moderation, Corrections & Trust Signals
-- Additive, idempotent migration: adds moderation_status to academic_posts
-- and creates community_reports with Row-Level Security.

ALTER TABLE IF EXISTS public.academic_posts
  ADD COLUMN IF NOT EXISTS moderation_status VARCHAR(30) NOT NULL DEFAULT 'ACTIVE';

CREATE INDEX IF NOT EXISTS idx_academic_posts_moderation_status
  ON academic_posts (moderation_status);

CREATE TABLE IF NOT EXISTS community_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id UUID NOT NULL REFERENCES academic_posts(id) ON DELETE CASCADE,
  reporter_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  reason VARCHAR(50) NOT NULL,
  details TEXT,
  status VARCHAR(30) NOT NULL DEFAULT 'OPEN',
  resolution_note TEXT,
  resolved_by_id UUID REFERENCES users(id) ON DELETE SET NULL,
  resolved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_community_reports_post_id
  ON community_reports (post_id);

CREATE INDEX IF NOT EXISTS idx_community_reports_status
  ON community_reports (status);

ALTER TABLE community_reports ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE tablename = 'community_reports' AND policyname = 'community_reports_reporter_or_mod'
  ) THEN
    CREATE POLICY community_reports_reporter_or_mod ON community_reports
      USING (
        reporter_id::text = current_setting('app.current_user_id', true)
        OR current_setting('app.current_user_role', true) IN (
          'SUPER_ADMIN',
          'COMPLIANCE_OFFICER',
          'RD_DIRECTOR',
          'UNIVERSITY_LEADERSHIP'
        )
      );
  END IF;
END $$;
