-- ==============================================================================
-- Migration 009: Research Data Provenance, Canonical Deduplication & Saved Searches
-- ==============================================================================

ALTER TABLE IF EXISTS public.research_opportunities
    ADD COLUMN IF NOT EXISTS canonical_identifier VARCHAR(255) NULL,
    ADD COLUMN IF NOT EXISTS is_archived BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS last_verified_at TIMESTAMPTZ NULL;

CREATE INDEX IF NOT EXISTS idx_research_opps_canonical_id
    ON public.research_opportunities(canonical_identifier)
    WHERE canonical_identifier IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_research_opps_active_verified
    ON public.research_opportunities(is_archived, last_verified_at DESC);

CREATE TABLE IF NOT EXISTS public.saved_searches (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    name VARCHAR(160) NOT NULL,
    query VARCHAR(500) NOT NULL,
    filters JSONB NOT NULL DEFAULT '{}'::jsonb,
    alert_frequency VARCHAR(20) NOT NULL DEFAULT 'NONE',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_saved_searches_user_created
    ON public.saved_searches(user_id, created_at DESC);

ALTER TABLE IF EXISTS public.saved_searches ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
    CREATE POLICY saved_searches_owner_isolation ON public.saved_searches
        USING (user_id = public.cambium_actor_uuid())
        WITH CHECK (user_id = public.cambium_actor_uuid());
EXCEPTION
    WHEN duplicate_object THEN NULL;
END $$;
