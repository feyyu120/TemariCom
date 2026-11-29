-- ============================================================================
-- TEMARICOM — 011 AUTH MODULE CLEANUP (UP)
-- ============================================================================
-- Aligns the auth database schema with the Google OIDC-only auth module after
-- removing unused password/two-step verification and cross-device login
-- approval code.
--
-- Drops:
--   - user_security table and trigger_user_security_updated_at
--   - login_requests table and its indexes
--   - users.password_hash column
-- ============================================================================

-- 1. Remove unused two-step verification trigger and table
DROP TRIGGER IF EXISTS trigger_user_security_updated_at ON user_security;
DROP TABLE IF EXISTS user_security;

-- 2. Remove unused cross-device login request indexes and table
DROP INDEX IF EXISTS idx_login_requests_status;
DROP INDEX IF EXISTS idx_login_requests_user_id;
DROP TABLE IF EXISTS login_requests;

-- 3. Remove unused password_hash column from users
ALTER TABLE users
    DROP COLUMN IF EXISTS password_hash;
