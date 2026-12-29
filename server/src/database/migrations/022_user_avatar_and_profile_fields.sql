-- ==============================================================================
-- Migration 022: User Avatar & Extended Profile Fields
-- Additive, idempotent, zero-cost PostgreSQL 16 schema extension.
--
-- Rollback:
--   ALTER TABLE IF EXISTS public.users
--     DROP COLUMN IF EXISTS avatar_url,
--     DROP COLUMN IF EXISTS headline,
--     DROP COLUMN IF EXISTS bio,
--     DROP COLUMN IF EXISTS city,
--     DROP COLUMN IF EXISTS country,
--     DROP COLUMN IF EXISTS position,
--     DROP COLUMN IF EXISTS academic_level,
--     DROP COLUMN IF EXISTS research_lab,
--     DROP COLUMN IF EXISTS start_year,
--     DROP COLUMN IF EXISTS graduation,
--     DROP COLUMN IF EXISTS research_description,
--     DROP COLUMN IF EXISTS research_goals,
--     DROP COLUMN IF EXISTS skills,
--     DROP COLUMN IF EXISTS links;
-- ==============================================================================

ALTER TABLE IF EXISTS public.users
  ADD COLUMN IF NOT EXISTS avatar_url TEXT NULL,
  ADD COLUMN IF NOT EXISTS headline VARCHAR(255) NULL,
  ADD COLUMN IF NOT EXISTS bio TEXT NULL,
  ADD COLUMN IF NOT EXISTS city VARCHAR(120) NULL,
  ADD COLUMN IF NOT EXISTS country VARCHAR(120) NULL,
  ADD COLUMN IF NOT EXISTS position VARCHAR(120) NULL,
  ADD COLUMN IF NOT EXISTS academic_level VARCHAR(120) NULL,
  ADD COLUMN IF NOT EXISTS research_lab VARCHAR(255) NULL,
  ADD COLUMN IF NOT EXISTS start_year VARCHAR(16) NULL,
  ADD COLUMN IF NOT EXISTS graduation VARCHAR(32) NULL,
  ADD COLUMN IF NOT EXISTS research_description TEXT NULL,
  ADD COLUMN IF NOT EXISTS research_goals JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS skills JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS links JSONB NOT NULL DEFAULT '{}'::jsonb;
