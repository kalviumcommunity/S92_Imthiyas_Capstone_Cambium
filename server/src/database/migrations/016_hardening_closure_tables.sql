-- ==============================================================================
-- Migration 016: Hardening Closure Tables & Embedding Model Provenance
-- Additive, idempotent migration closing EW-204, EW-205, and EW-402:
--   1. idempotency_keys: Durable PG fallback for IdempotencyInterceptor when Redis is absent.
--   2. rate_limit_buckets: Shared PG fallback for NetworkRateLimiterGuard across restarts/replicas.
--   3. research_opportunities.embedding_model: Prevent colliding live Gemini vs fallback vectors.
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.idempotency_keys (
  key VARCHAR(512) PRIMARY KEY,
  state VARCHAR(20) NOT NULL CHECK (state IN ('PROCESSING', 'COMPLETED')),
  status_code INT NULL,
  response_body JSONB NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_idempotency_keys_expires_at
  ON public.idempotency_keys (expires_at);

CREATE TABLE IF NOT EXISTS public.rate_limit_buckets (
  client_key VARCHAR(255) PRIMARY KEY,
  window_start TIMESTAMPTZ NOT NULL,
  request_count INT NOT NULL DEFAULT 1,
  expires_at TIMESTAMPTZ NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_rate_limit_buckets_expires_at
  ON public.rate_limit_buckets (expires_at);

ALTER TABLE IF EXISTS public.research_opportunities
  ADD COLUMN IF NOT EXISTS embedding_model VARCHAR(120) NULL;

CREATE INDEX IF NOT EXISTS idx_research_opportunities_embedding_model
  ON public.research_opportunities (embedding_model)
  WHERE embedding IS NOT NULL;
