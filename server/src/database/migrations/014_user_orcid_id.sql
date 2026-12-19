-- Migration 014: Add optional verified ORCID iD column on users
ALTER TABLE IF EXISTS public.users
  ADD COLUMN IF NOT EXISTS orcid_id VARCHAR(32) NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_users_orcid_id_unique
  ON public.users (orcid_id)
  WHERE orcid_id IS NOT NULL;
