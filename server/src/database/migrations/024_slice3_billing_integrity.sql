-- ==============================================================================
-- Migration 024: Security Remediation 003 — Billing Integrity & Credit Ledger
-- Additive, idempotent migration (RSK-05). Zero destructive changes.
--
-- Adds:
--   1. Credit balance/allowance/period/cancellation columns + non-negative CHECKs
--      on public.subscriptions
--   2. public.credit_transactions ledger table with partial unique idempotency index
--      and split FOR SELECT / FOR INSERT RLS policies using public.cambium_actor_uuid()
--   3. public.invoices.subscription_id nullable FK
--
-- Rollback:
--   DROP TABLE IF EXISTS public.credit_transactions;
--   ALTER TABLE IF EXISTS public.invoices DROP COLUMN IF EXISTS subscription_id;
--   ALTER TABLE IF EXISTS public.subscriptions
--     DROP CONSTRAINT IF EXISTS subscriptions_credits_non_negative_check,
--     DROP COLUMN IF EXISTS credits_allowance,
--     DROP COLUMN IF EXISTS credits_used,
--     DROP COLUMN IF EXISTS credits_bonus,
--     DROP COLUMN IF EXISTS currency,
--     DROP COLUMN IF EXISTS period_start,
--     DROP COLUMN IF EXISTS canceled_at,
--     DROP COLUMN IF EXISTS cancel_at_period_end;
-- ==============================================================================

-- 1. Subscriptions: server-authoritative credits, period, and cancellation metadata
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'subscriptions'
  ) THEN
    ALTER TABLE public.subscriptions
      ADD COLUMN IF NOT EXISTS credits_allowance INTEGER NOT NULL DEFAULT 1000,
      ADD COLUMN IF NOT EXISTS credits_used INTEGER NOT NULL DEFAULT 0,
      ADD COLUMN IF NOT EXISTS credits_bonus INTEGER NOT NULL DEFAULT 0,
      ADD COLUMN IF NOT EXISTS currency VARCHAR(10) NOT NULL DEFAULT 'USD',
      ADD COLUMN IF NOT EXISTS period_start TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      ADD COLUMN IF NOT EXISTS canceled_at TIMESTAMPTZ NULL,
      ADD COLUMN IF NOT EXISTS cancel_at_period_end BOOLEAN NOT NULL DEFAULT false;

    -- Backfill credits_allowance for existing non-free rows that still hold the default 1000
    UPDATE public.subscriptions
    SET credits_allowance = CASE tier
      WHEN 'pro' THEN 10000
      WHEN 'team' THEN 50000
      WHEN 'enterprise' THEN 500000
      ELSE 1000
    END
    WHERE credits_allowance = 1000 AND tier IN ('pro', 'team', 'enterprise');

    IF NOT EXISTS (
      SELECT 1 FROM pg_constraint
      WHERE conname = 'subscriptions_credits_non_negative_check'
        AND conrelid = 'public.subscriptions'::regclass
    ) THEN
      ALTER TABLE public.subscriptions
        ADD CONSTRAINT subscriptions_credits_non_negative_check
        CHECK (credits_allowance >= 0 AND credits_used >= 0 AND credits_bonus >= 0);
    END IF;
  END IF;
END $$;

-- 2. Invoices: optional subscription foreign key
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'invoices'
  ) THEN
    ALTER TABLE public.invoices
      ADD COLUMN IF NOT EXISTS subscription_id UUID NULL REFERENCES public.subscriptions(id) ON DELETE SET NULL;
  END IF;
END $$;

-- 3. Credit transactions: lightweight idempotent audit ledger for balance changes
CREATE TABLE IF NOT EXISTS public.credit_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  subscription_id UUID NULL REFERENCES public.subscriptions(id) ON DELETE SET NULL,
  delta INTEGER NOT NULL CHECK (delta <> 0),
  reason VARCHAR(64) NOT NULL CHECK (
    reason IN ('PLAN_ALLOCATION', 'AI_CONSUMPTION', 'ADMIN_ADJUSTMENT', 'REFUND', 'EXPIRY_RESET')
  ),
  idempotency_key VARCHAR(128) NULL,
  actor_id UUID NULL REFERENCES public.users(id) ON DELETE SET NULL,
  note VARCHAR(255) NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_credit_transactions_user_idempotency
  ON public.credit_transactions (user_id, idempotency_key)
  WHERE idempotency_key IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_credit_transactions_user_created
  ON public.credit_transactions (user_id, created_at DESC);

ALTER TABLE public.credit_transactions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS credit_transactions_select ON public.credit_transactions;
DROP POLICY IF EXISTS credit_transactions_manage ON public.credit_transactions;

CREATE POLICY credit_transactions_select ON public.credit_transactions
  FOR SELECT
  USING (
    user_id = public.cambium_actor_uuid()
    OR current_setting('app.current_user_role', true) = 'SuperAdmin'
  );

CREATE POLICY credit_transactions_manage ON public.credit_transactions
  FOR INSERT
  WITH CHECK (current_setting('app.current_user_role', true) = 'SuperAdmin');
