-- ==============================================================================
-- Migration 013: Release Closure RLS Alignment
-- Additive, idempotent migration (does not rewrite historical migrations):
--   1. Aligns community_reports_reporter_or_mod policy with canonical UserRole
--      enum values stored in users.role (PascalCase).
--   2. Relaxes FORCE ROW LEVEL SECURITY to ENABLE ROW LEVEL SECURITY on the 8
--      backend-only tables without user policies so non-superuser app owners
--      are not denied all rows while PostgREST anon/authenticated remain locked.
-- ==============================================================================

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'community_reports'
  ) THEN
    DROP POLICY IF EXISTS community_reports_reporter_or_mod ON public.community_reports;
    CREATE POLICY community_reports_reporter_or_mod ON public.community_reports
      USING (
        reporter_id::text = current_setting('app.current_user_id', true)
        OR current_setting('app.current_user_role', true) IN (
          'SuperAdmin',
          'ComplianceOfficer',
          'R&DDirector',
          'UniversityLeadership'
        )
      );
  END IF;
END $$;

ALTER TABLE IF EXISTS public.outbox_events NO FORCE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.audit_logs NO FORCE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.background_jobs NO FORCE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.proposal_revisions NO FORCE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.proposal_reviews NO FORCE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.budget_line_items NO FORCE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.expense_requests NO FORCE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.client_error_events NO FORCE ROW LEVEL SECURITY;
