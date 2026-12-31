-- ==============================================================================
-- Migration 029: RSK-04 — Non-Recursive RLS Helpers & Policy Rewrite
-- Additive, idempotent migration. Zero destructive data changes.
--
-- Fixes circular / self-referential RLS recursion introduced in migration 020:
--   - `projects_member_access` on `group_projects` queried `project_members`
--   - `project_members_scope` on `project_members` queried BOTH `group_projects`
--     and `project_members` itself -> PostgreSQL 42P17 infinite recursion under
--     any non-BYPASSRLS runtime role.
--   - Downstream policies (`upload_artifacts`, `workspace_comments`,
--     `document_chunks`, `workspace_documents`, `workspace_document_revisions`)
--     subqueried `project_members`/`group_projects` directly.
--
-- Security Design of `SECURITY DEFINER` helpers:
--   - Each helper pins `SET search_path = public, pg_temp` (prevents hijacking).
--   - Each helper accepts ONLY `p_project_id uuid` (NEVER a caller-supplied
--     `p_user_id`), reading caller identity strictly from
--     `public.cambium_actor_uuid()` / `current_setting('app.current_user_role', true)`.
--   - `EXECUTE` is revoked from `PUBLIC` and `anon`, and granted only to
--     `authenticated` (when present) and the migration/table owner role.
--
-- IMPORTANT: Do NOT set `ENABLE_RLS_INTERCEPTOR=true` globally in production
-- until repositories consume `getActiveRlsManager()` / `request.rlsManager` and
-- the API connects via a non-superuser, non-BYPASSRLS role verified on PG16.
--
-- Rollback: Manually drop helper functions only after restoring prior policies.
-- ==============================================================================

-- 1. Non-recursive SECURITY DEFINER helpers (owned by migration runner / table owner)
CREATE OR REPLACE FUNCTION public.cambium_is_project_owner(p_project_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.group_projects gp
    WHERE gp.id = p_project_id
      AND gp.owner_id = public.cambium_actor_uuid()
  );
$$;

CREATE OR REPLACE FUNCTION public.cambium_is_active_project_member(p_project_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.project_members pm
    WHERE pm.project_id = p_project_id
      AND pm.user_id = public.cambium_actor_uuid()
      AND pm.status = 'ACCEPTED'
      AND pm.revoked_at IS NULL
      AND (pm.expires_at IS NULL OR pm.expires_at > NOW())
  );
$$;

CREATE OR REPLACE FUNCTION public.cambium_can_read_project(p_project_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT
    current_setting('app.current_user_role', true) = 'SuperAdmin'
    OR EXISTS (
      SELECT 1
      FROM public.group_projects gp
      WHERE gp.id = p_project_id
        AND (
          gp.owner_id = public.cambium_actor_uuid()
          OR gp.visibility = 'PUBLIC'
        )
    )
    OR public.cambium_is_active_project_member(p_project_id);
$$;

-- Restrict helper execution strictly (fail closed for PUBLIC / anon)
REVOKE ALL ON FUNCTION public.cambium_is_project_owner(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.cambium_is_active_project_member(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.cambium_can_read_project(uuid) FROM PUBLIC;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON FUNCTION public.cambium_is_project_owner(uuid) FROM anon;
    REVOKE ALL ON FUNCTION public.cambium_is_active_project_member(uuid) FROM anon;
    REVOKE ALL ON FUNCTION public.cambium_can_read_project(uuid) FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    GRANT EXECUTE ON FUNCTION public.cambium_is_project_owner(uuid) TO authenticated;
    GRANT EXECUTE ON FUNCTION public.cambium_is_active_project_member(uuid) TO authenticated;
    GRANT EXECUTE ON FUNCTION public.cambium_can_read_project(uuid) TO authenticated;
  END IF;
END $$;

-- 2. Rewrite group_projects policy (breaks group_projects -> project_members recursion)
-- NOTE: Keep ENABLE ROW LEVEL SECURITY active for all non-owner runtime roles,
-- while relaxing FORCE ROW LEVEL SECURITY so the locked-down SECURITY DEFINER
-- helpers above bypass RLS cleanly even when the table owner lacks BYPASSRLS
-- (e.g., managed PG16 owners on Render/Supabase), eliminating 42P17 recursion.
DO $$
BEGIN
  IF to_regclass('public.group_projects') IS NOT NULL
     AND EXISTS (SELECT 1 FROM pg_proc WHERE proname = 'cambium_actor_uuid') THEN
    ALTER TABLE public.group_projects ENABLE ROW LEVEL SECURITY;
    ALTER TABLE public.group_projects NO FORCE ROW LEVEL SECURITY;
    DROP POLICY IF EXISTS projects_member_access ON public.group_projects;
    CREATE POLICY projects_member_access ON public.group_projects
      FOR ALL
      USING (
        owner_id = public.cambium_actor_uuid()
        OR current_setting('app.current_user_role', true) = 'SuperAdmin'
        OR public.cambium_is_active_project_member(id)
      )
      WITH CHECK (
        owner_id = public.cambium_actor_uuid()
        OR current_setting('app.current_user_role', true) = 'SuperAdmin'
        OR public.cambium_is_active_project_member(id)
      );
  END IF;
END $$;

-- 3. Rewrite project_members policy (breaks self-recursion + project_members -> group_projects recursion)
DO $$
BEGIN
  IF to_regclass('public.project_members') IS NOT NULL
     AND EXISTS (SELECT 1 FROM pg_proc WHERE proname = 'cambium_actor_uuid') THEN
    ALTER TABLE public.project_members ENABLE ROW LEVEL SECURITY;
    ALTER TABLE public.project_members NO FORCE ROW LEVEL SECURITY;
    DROP POLICY IF EXISTS project_members_scope ON public.project_members;
    CREATE POLICY project_members_scope ON public.project_members
      FOR SELECT
      USING (
        user_id = public.cambium_actor_uuid()
        OR current_setting('app.current_user_role', true) = 'SuperAdmin'
        OR public.cambium_is_project_owner(project_id)
        OR public.cambium_is_active_project_member(project_id)
      );
  END IF;
END $$;

-- 4. Rewrite downstream policies to use non-recursive helpers
DO $$
BEGIN
  IF to_regclass('public.upload_artifacts') IS NOT NULL THEN
    DROP POLICY IF EXISTS upload_artifacts_owner_or_workspace_read ON public.upload_artifacts;
    CREATE POLICY upload_artifacts_owner_or_workspace_read ON public.upload_artifacts
      USING (
        uploader_id = NULLIF(current_setting('app.current_user_id', true), '')
        OR current_setting('app.current_user_role', true) = 'SuperAdmin'
        OR (
          workspace_id IS NOT NULL
          AND public.cambium_is_active_project_member(workspace_id)
        )
      );
  END IF;

  IF to_regclass('public.workspace_comments') IS NOT NULL
     AND EXISTS (SELECT 1 FROM pg_proc WHERE proname = 'cambium_actor_uuid') THEN
    DROP POLICY IF EXISTS workspace_comments_member ON public.workspace_comments;
    CREATE POLICY workspace_comments_member ON public.workspace_comments
      FOR ALL
      USING (
        author_id = public.cambium_actor_uuid()
        OR current_setting('app.current_user_role', true) = 'SuperAdmin'
        OR public.cambium_is_active_project_member(project_id)
      );
  END IF;

  IF to_regclass('public.document_chunks') IS NOT NULL
     AND EXISTS (SELECT 1 FROM pg_proc WHERE proname = 'cambium_actor_uuid') THEN
    DROP POLICY IF EXISTS document_chunks_acl_select ON public.document_chunks;
    CREATE POLICY document_chunks_acl_select ON public.document_chunks
      FOR SELECT
      USING (
        visibility = 'PUBLIC'
        OR owner_id = public.cambium_actor_uuid()
        OR current_setting('app.current_user_role', true) = 'SuperAdmin'
        OR (
          workspace_id IS NOT NULL
          AND public.cambium_is_active_project_member(workspace_id)
        )
        OR (
          visibility = 'ORGANIZATION'
          AND organization_id IS NOT NULL
          AND organization_id = public.cambium_actor_org_uuid()
        )
      );
  END IF;

  IF to_regclass('public.workspace_documents') IS NOT NULL THEN
    DROP POLICY IF EXISTS workspace_documents_member_isolation ON public.workspace_documents;
    CREATE POLICY workspace_documents_member_isolation ON public.workspace_documents
      USING (public.cambium_can_read_project(project_id));
  END IF;

  IF to_regclass('public.workspace_document_revisions') IS NOT NULL THEN
    DROP POLICY IF EXISTS workspace_doc_revisions_member_isolation ON public.workspace_document_revisions;
    CREATE POLICY workspace_doc_revisions_member_isolation ON public.workspace_document_revisions
      USING (
        current_setting('app.current_user_role', true) = 'SuperAdmin'
        OR public.cambium_is_project_owner(project_id)
        OR public.cambium_is_active_project_member(project_id)
      );
  END IF;
END $$;
