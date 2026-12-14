-- ==============================================================================
-- CAMBIUM ENTERPRISE RESEARCH OPERATING SYSTEM
-- MIGRATION 007: AUTHENTICATION OTP VERIFICATION & PASSWORD RECOVERY
-- Document ID: CAMBIUM-SQL-AUTH-OTP-007
-- ==============================================================================

CREATE TABLE IF NOT EXISTS auth_verification_otps (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NULL REFERENCES users(id) ON DELETE CASCADE,
    email VARCHAR(255) NOT NULL,
    otp_hash VARCHAR(64) NOT NULL,
    purpose VARCHAR(32) NOT NULL DEFAULT 'PASSWORD_RESET',
    attempts INTEGER NOT NULL DEFAULT 0,
    expires_at TIMESTAMPTZ NOT NULL,
    used_at TIMESTAMPTZ NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_auth_otps_purpose CHECK (purpose IN ('PASSWORD_RESET', 'EMAIL_VERIFY'))
);

CREATE INDEX IF NOT EXISTS idx_auth_otps_email_purpose
    ON auth_verification_otps (LOWER(email), purpose, created_at DESC);
