-- ==============================================================================
-- CAMBIUM ENTERPRISE RESEARCH OPERATING SYSTEM
-- MIGRATION 008: SCHEMA PARITY, BILLING TABLES & UNIFIED RLS GUCS
-- Document ID: CAMBIUM-SQL-PARITY-008
-- ==============================================================================

-- 1. Align research_interests.created_at (entity had camelCase "createdAt" without name mapping)
DO $$ BEGIN
    IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'research_interests' AND column_name = 'createdAt'
    ) AND NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'research_interests' AND column_name = 'created_at'
    ) THEN
        ALTER TABLE public.research_interests RENAME COLUMN "createdAt" TO created_at;
    END IF;
END $$;

ALTER TABLE IF EXISTS public.research_interests
    ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

-- 2. Align project_members.credit_role (entity previously omitted name: 'credit_role')
DO $$ BEGIN
    IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'project_members' AND column_name = 'creditRole'
    ) AND NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'project_members' AND column_name = 'credit_role'
    ) THEN
        ALTER TABLE public.project_members RENAME COLUMN "creditRole" TO credit_role;
    END IF;
END $$;

ALTER TABLE IF EXISTS public.project_members
    ADD COLUMN IF NOT EXISTS credit_role VARCHAR(50) NOT NULL DEFAULT 'Co-Author';

-- 3. Align post_reactions.type (PostReaction entity uses column "type"; schema.sql used "reaction_type")
DO $$ BEGIN
    IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'post_reactions' AND column_name = 'reaction_type'
    ) AND NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'post_reactions' AND column_name = 'type'
    ) THEN
        ALTER TABLE public.post_reactions RENAME COLUMN reaction_type TO type;
    END IF;
END $$;

ALTER TABLE IF EXISTS public.post_reactions
    ALTER COLUMN type SET DEFAULT 'like';

-- 4. Ensure canonical post_comments table matches Comment entity and migrate any legacy comments rows
CREATE TABLE IF NOT EXISTS public.post_comments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    post_id UUID NOT NULL REFERENCES public.academic_posts(id) ON DELETE CASCADE,
    author_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    parent_id UUID NULL REFERENCES public.post_comments(id) ON DELETE CASCADE,
    content TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_post_comments_post_id ON public.post_comments(post_id);
CREATE INDEX IF NOT EXISTS idx_post_comments_author_id ON public.post_comments(author_id);

DO $$ BEGIN
    IF EXISTS (
        SELECT 1 FROM information_schema.tables
        WHERE table_schema = 'public' AND table_name = 'comments'
    ) AND NOT EXISTS (SELECT 1 FROM public.post_comments LIMIT 1) THEN
        INSERT INTO public.post_comments (id, post_id, author_id, parent_id, content, created_at)
        SELECT id, post_id, author_id, parent_comment_id, content, created_at
        FROM public.comments
        ON CONFLICT (id) DO NOTHING;
    END IF;
END $$;

ALTER TABLE IF EXISTS public.post_comments ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
    CREATE POLICY post_comments_read_or_author ON public.post_comments
        USING (
            public.cambium_actor_uuid() IS NOT NULL
            AND (
                author_id = public.cambium_actor_uuid()
                OR EXISTS (SELECT 1 FROM public.academic_posts ap WHERE ap.id = post_id)
            )
        )
        WITH CHECK (author_id = public.cambium_actor_uuid());
EXCEPTION
    WHEN duplicate_object THEN NULL;
END $$;

-- 5. Codify Billing tables (subscriptions & invoices) in migrations instead of runtime startup DDL
CREATE TABLE IF NOT EXISTS public.subscriptions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL UNIQUE REFERENCES public.users(id) ON DELETE CASCADE,
    tier VARCHAR(50) NOT NULL DEFAULT 'free',
    cycle VARCHAR(20) NOT NULL DEFAULT 'monthly',
    status VARCHAR(50) NOT NULL DEFAULT 'active',
    stripe_customer_id VARCHAR(255) NULL,
    stripe_subscription_id VARCHAR(255) NULL,
    expires_at TIMESTAMPTZ NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.invoices (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    invoice_number VARCHAR(100) NOT NULL UNIQUE,
    amount NUMERIC(10, 2) NOT NULL DEFAULT 0,
    currency VARCHAR(10) NOT NULL DEFAULT 'USD',
    status VARCHAR(50) NOT NULL DEFAULT 'Paid',
    plan_name VARCHAR(100) NOT NULL,
    payment_method VARCHAR(100) NOT NULL DEFAULT 'Card (Sandbox)',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_invoices_user_created ON public.invoices(user_id, created_at DESC);

ALTER TABLE IF EXISTS public.subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.invoices ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
    CREATE POLICY subscriptions_owner_isolation ON public.subscriptions
        USING (user_id = public.cambium_actor_uuid())
        WITH CHECK (user_id = public.cambium_actor_uuid());
EXCEPTION
    WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    CREATE POLICY invoices_owner_isolation ON public.invoices
        USING (user_id = public.cambium_actor_uuid())
        WITH CHECK (user_id = public.cambium_actor_uuid());
EXCEPTION
    WHEN duplicate_object THEN NULL;
END $$;

-- 6. Widen audit_logs.action column to match AuditLog entity length (VARCHAR 50)
ALTER TABLE IF EXISTS public.audit_logs
    ALTER COLUMN action TYPE VARCHAR(50);

-- 7. Enable RLS on auth_verification_otps (server-scoped via actor match when GUC active)
ALTER TABLE IF EXISTS public.auth_verification_otps ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
    CREATE POLICY auth_otps_self_or_service ON public.auth_verification_otps
        USING (user_id IS NULL OR user_id = public.cambium_actor_uuid())
        WITH CHECK (user_id IS NULL OR user_id = public.cambium_actor_uuid());
EXCEPTION
    WHEN duplicate_object THEN NULL;
END $$;

-- 8. Unify institution_memberships RLS policy to honor app.current_user_id (001-004 standard) or app.user_id (006)
DO $$ BEGIN
    DROP POLICY IF EXISTS institution_memberships_self_or_admin ON public.institution_memberships;
    CREATE POLICY institution_memberships_self_or_admin ON public.institution_memberships
        USING (
            COALESCE(
                NULLIF(current_setting('app.current_user_id', true), ''),
                NULLIF(current_setting('app.user_id', true), '')
            ) = user_id::text
            OR current_setting('app.user_role', true) = 'SuperAdmin'
        );
EXCEPTION
    WHEN duplicate_object THEN NULL;
END $$;

-- 9. Durable upload_artifacts table and RLS isolation
CREATE TABLE IF NOT EXISTS public.upload_artifacts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    original_name VARCHAR(255) NOT NULL,
    sanitized_name VARCHAR(255) NOT NULL,
    stored_file_name VARCHAR(300) NOT NULL,
    mime_type VARCHAR(150) NOT NULL,
    size_bytes INTEGER NOT NULL,
    sha256_hash VARCHAR(64) NOT NULL,
    uploader_id VARCHAR(120) NOT NULL,
    data_classification VARCHAR(30) NOT NULL DEFAULT 'CONFIDENTIAL',
    workspace_id UUID NULL REFERENCES public.group_projects(id) ON DELETE SET NULL,
    ai_processing_allowed BOOLEAN NOT NULL DEFAULT FALSE,
    file_path TEXT NOT NULL,
    uploaded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_upload_artifacts_uploader ON public.upload_artifacts(uploader_id, uploaded_at DESC);
CREATE INDEX IF NOT EXISTS idx_upload_artifacts_workspace ON public.upload_artifacts(workspace_id) WHERE workspace_id IS NOT NULL;

ALTER TABLE IF EXISTS public.upload_artifacts ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
    CREATE POLICY upload_artifacts_owner_or_workspace_read ON public.upload_artifacts
        USING (
            uploader_id = COALESCE(
                NULLIF(current_setting('app.current_user_id', true), ''),
                NULLIF(current_setting('app.user_id', true), '')
            )
            OR current_setting('app.user_role', true) = 'SuperAdmin'
            OR (
                workspace_id IS NOT NULL
                AND EXISTS (
                    SELECT 1 FROM public.project_members pm
                    WHERE pm.project_id = upload_artifacts.workspace_id
                      AND pm.user_id::text = COALESCE(
                          NULLIF(current_setting('app.current_user_id', true), ''),
                          NULLIF(current_setting('app.user_id', true), '')
                      )
                )
            )
        );
EXCEPTION
    WHEN duplicate_object THEN NULL;
END $$;
