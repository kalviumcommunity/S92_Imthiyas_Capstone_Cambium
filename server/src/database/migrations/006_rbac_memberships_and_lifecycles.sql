-- ==============================================================================
-- CAMBIUM ENTERPRISE RESEARCH OPERATING SYSTEM
-- MIGRATION 006: RBAC MULTI-INSTITUTION MEMBERSHIPS & ACCOUNT/MEMBER LIFECYCLES
-- Document ID: CAMBIUM-SQL-RBAC-006
-- ==============================================================================

-- 1. Account Status & Token Version for Immediate Session Revocation
ALTER TABLE users
    ADD COLUMN IF NOT EXISTS status VARCHAR(32) NOT NULL DEFAULT 'ACTIVE';

ALTER TABLE users
    ADD COLUMN IF NOT EXISTS token_version INTEGER NOT NULL DEFAULT 1;

DO $$ BEGIN
    ALTER TABLE users
        ADD CONSTRAINT chk_users_status
        CHECK (status IN ('ACTIVE', 'SUSPENDED', 'DEACTIVATED'));
EXCEPTION
    WHEN duplicate_object THEN NULL;
END $$;

-- 2. Opportunity Bookmark Pipeline Tracking Stage
ALTER TABLE bookmarks
    ADD COLUMN IF NOT EXISTS pipeline_stage VARCHAR(32) NOT NULL DEFAULT 'SAVED';

DO $$ BEGIN
    ALTER TABLE bookmarks
        ADD CONSTRAINT chk_bookmarks_pipeline_stage
        CHECK (pipeline_stage IN ('SAVED', 'REVIEWING', 'INTERESTED', 'PREPARING', 'SUBMITTED', 'CLOSED', 'ARCHIVED'));
EXCEPTION
    WHEN duplicate_object THEN NULL;
END $$;

-- 3. Explicit Workspace Membership Lifecycle Support
ALTER TABLE project_members
    ADD COLUMN IF NOT EXISTS expires_at TIMESTAMPTZ NULL;

ALTER TABLE project_members
    ADD COLUMN IF NOT EXISTS revoked_at TIMESTAMPTZ NULL;

-- 4. Multi-Context Institutional Memberships Table
CREATE TABLE IF NOT EXISTS institution_memberships (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    department_id UUID NULL,
    role VARCHAR(50) NOT NULL DEFAULT 'Researcher',
    status VARCHAR(32) NOT NULL DEFAULT 'ACTIVE',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_institution_memberships_user_org UNIQUE (user_id, organization_id),
    CONSTRAINT chk_institution_memberships_status CHECK (status IN ('INVITED', 'ACTIVE', 'SUSPENDED', 'REVOKED'))
);

CREATE INDEX IF NOT EXISTS idx_inst_memberships_user ON institution_memberships(user_id);
CREATE INDEX IF NOT EXISTS idx_inst_memberships_org ON institution_memberships(organization_id, status);

ALTER TABLE institution_memberships ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
    CREATE POLICY institution_memberships_self_or_admin ON institution_memberships
        USING (
            current_setting('app.user_id', true) = user_id::text
            OR current_setting('app.user_role', true) = 'SuperAdmin'
        );
EXCEPTION
    WHEN duplicate_object THEN NULL;
END $$;
