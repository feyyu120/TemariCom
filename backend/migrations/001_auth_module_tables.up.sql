-- Enable pgcrypto / uuid-ossp extension for UUID generation
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ============================================================================
-- 1. USERS TABLE
-- ============================================================================
CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email VARCHAR(255) UNIQUE,
    phone VARCHAR(20) UNIQUE,
    username VARCHAR(50) UNIQUE,
    password_hash TEXT NOT NULL,
    account_status VARCHAR(30) NOT NULL DEFAULT 'pending',
    last_login_at TIMESTAMPTZ,
    last_login_ip INET,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    -- Constraints
    CONSTRAINT check_at_least_one_identifier CHECK (
        email IS NOT NULL OR phone IS NOT NULL OR username IS NOT NULL
    ),
    CONSTRAINT check_valid_email CHECK (
        email IS NULL OR email ~* '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$'
    ),
    CONSTRAINT check_valid_phone CHECK (
        phone IS NULL OR phone ~ '^\+?[0-9\s\-()]{7,20}$'
    ),
    CONSTRAINT check_valid_username CHECK (
        username IS NULL OR username ~ '^[a-zA-Z0-9_-]{3,50}$'
    ),
    CONSTRAINT check_valid_account_status CHECK (
        account_status IN ('pending', 'active', 'suspended', 'banned', 'deactivated')
    )
);

-- Indexing for fast authentication lookups
CREATE INDEX idx_users_email ON users (LOWER(email)) WHERE email IS NOT NULL;
CREATE INDEX idx_users_username ON users (LOWER(username)) WHERE username IS NOT NULL;
CREATE INDEX idx_users_created_at ON users (created_at DESC);
CREATE INDEX idx_users_account_status ON users (account_status) 
WHERE account_status != 'active';

-- Automatic updated_at trigger for users
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_users_updated_at
    BEFORE UPDATE ON users
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();


-- ============================================================================
-- 2. ROLES TABLE
-- ============================================================================
CREATE TABLE roles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(50) UNIQUE NOT NULL,
    description TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    -- Constraints
    CONSTRAINT check_role_name_valid CHECK (
        LENGTH(TRIM(name)) >= 2 AND name ~ '^[a-zA-Z0-9_-]+$'
    )
);


-- ============================================================================
-- 3. USER_ROLES TABLE (Many-to-Many junction)
-- ============================================================================
CREATE TABLE user_roles (
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role_id UUID NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
    assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    assigned_by UUID REFERENCES users(id) ON DELETE SET NULL,

    PRIMARY KEY (user_id, role_id)
);

-- ============================================================================
-- 4. REFRESH_TOKENS TABLE
-- ============================================================================
CREATE TABLE refresh_tokens (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash TEXT NOT NULL UNIQUE,
    expires_at TIMESTAMPTZ NOT NULL,
    revoked_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_ip INET,
    user_agent TEXT,

    -- Constraints
    CONSTRAINT check_refresh_token_dates CHECK (
        expires_at > created_at AND
        (revoked_at IS NULL OR revoked_at >= created_at)
    )
);


-- ============================================================================
-- 5. PASSWORD_RESET_TOKENS TABLE
-- ============================================================================
CREATE TABLE password_reset_tokens (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash TEXT NOT NULL UNIQUE,
    expires_at TIMESTAMPTZ NOT NULL,
    used_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    requested_ip INET,

    -- Constraints
    CONSTRAINT check_password_reset_token_dates CHECK (
        expires_at > created_at AND
        (used_at IS NULL OR used_at >= created_at)
    )
);


-- ============================================================================
-- 6. LOGIN_ATTEMPTS TABLE (Security & Rate Limiting)
-- ============================================================================
CREATE TABLE login_attempts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    identifier VARCHAR(255) NOT NULL,
    ip_address INET,
    user_agent TEXT,
    success BOOLEAN NOT NULL DEFAULT FALSE,
    failure_reason VARCHAR(100),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    -- Constraints
    CONSTRAINT check_identifier_not_empty CHECK (LENGTH(TRIM(identifier)) > 0)
);

CREATE INDEX idx_login_attempts_ip_created_at ON login_attempts(ip_address, created_at DESC);