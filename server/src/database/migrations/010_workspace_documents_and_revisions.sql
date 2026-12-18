-- ==============================================================================
-- Migration 010: Collaborative Workspace Documents & Immutable Revisions
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.workspace_documents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id UUID NOT NULL REFERENCES public.group_projects(id) ON DELETE CASCADE,
    title VARCHAR(255) NOT NULL,
    doc_type VARCHAR(40) NOT NULL DEFAULT 'MANUSCRIPT',
    content TEXT NOT NULL DEFAULT '',
    version INTEGER NOT NULL DEFAULT 1,
    last_edited_by UUID NULL REFERENCES public.users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_workspace_docs_project_updated
    ON public.workspace_documents(project_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS public.workspace_document_revisions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    document_id UUID NOT NULL REFERENCES public.workspace_documents(id) ON DELETE CASCADE,
    project_id UUID NOT NULL REFERENCES public.group_projects(id) ON DELETE CASCADE,
    version INTEGER NOT NULL,
    title VARCHAR(255) NOT NULL,
    content TEXT NOT NULL DEFAULT '',
    edited_by UUID NULL REFERENCES public.users(id) ON DELETE SET NULL,
    change_summary VARCHAR(300) NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_workspace_doc_revisions_doc_ver
    ON public.workspace_document_revisions(document_id, version DESC);

ALTER TABLE IF EXISTS public.workspace_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.workspace_document_revisions ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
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
                      )
                  )
            )
        );
EXCEPTION
    WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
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
                      )
                  )
            )
        );
EXCEPTION
    WHEN duplicate_object THEN NULL;
END $$;
