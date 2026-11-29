-- ============================================================================
-- TEMARICOM — 011 AUTH MODULE CLEANUP (DOWN)
-- ============================================================================
-- Restores users.password_hash, login_requests, and user_security dropped by
-- 011_auth_module_cleanup.up.sql.
-- ============================================================================

-- 1. Restore users.password_hash column
ALTER TABLE users
    ADD COLUMN IF NOT EXISTS password_hash TEXT;

-- 2. Restore login_requests table and indexes
CREATE TABLE IF NOT EXISTS login_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    user_id UUID NOT NULL
        REFERENCES users(id)
        ON DELETE CASCADE,

    requesting_device_name VARCHAR(100),
    requesting_device_type VARCHAR(30),
    requesting_ip          INET,
    requesting_user_agent  TEXT,

    status VARCHAR(20) NOT NULL DEFAULT 'pending',

    expires_at  TIMESTAMPTZ NOT NULL,
    approved_at TIMESTAMPTZ,
    rejected_at TIMESTAMPTZ,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT check_login_request_status
        CHECK (status IN ('pending', 'approved', 'rejected', 'expired'))
);

CREATE INDEX IF NOT EXISTS idx_login_requests_user_id
    ON login_requests(user_id);

CREATE INDEX IF NOT EXISTS idx_login_requests_status
    ON login_requests(status);

-- 3. Restore user_security table and trigger
CREATE TABLE IF NOT EXISTS user_security (
    user_id UUID PRIMARY KEY
        REFERENCES users(id)
        ON DELETE CASCADE,

    two_step_enabled BOOLEAN NOT NULL DEFAULT FALSE,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DROP TRIGGER IF EXISTS trigger_user_security_updated_at ON user_security;
CREATE TRIGGER trigger_user_security_updated_at
    BEFORE UPDATE ON user_security
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();
