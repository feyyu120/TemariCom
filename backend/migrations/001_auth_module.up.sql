-- ============================================================================
-- TEMARICOM — 001 AUTH MODULE
-- ============================================================================
-- Everything needed for identity, authentication, and account security.
-- Profile-identity columns (full_name, avatar_key, bio, is_verified) live
-- directly on the users table so every module (chat, social, marketplace)
-- can JOIN a single source of truth without cross-module dependencies.
-- ============================================================================

-- UUID generation
CREATE EXTENSION IF NOT EXISTS "pgcrypto";


-- ============================================================================
-- 1. USERS
-- ============================================================================

CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    -- Authentication identifiers
    google_id   VARCHAR(255) UNIQUE,
    email       VARCHAR(255) UNIQUE,
    phone       VARCHAR(20)  UNIQUE,
    username    VARCHAR(50)  UNIQUE,

    -- Profile identity (shared across all modules: chat, social, marketplace)
    full_name   VARCHAR(100),
    avatar_key  VARCHAR(500),          -- Cloudflare R2 object key, resolved to CDN URL at runtime
    bio         VARCHAR(255),
    is_verified BOOLEAN NOT NULL DEFAULT FALSE,

    -- Account lifecycle
    account_status VARCHAR(30) NOT NULL DEFAULT 'pending',

    last_login_at TIMESTAMPTZ,
    last_login_ip INET,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    -- Constraints
    CONSTRAINT check_identifier_present
        CHECK (google_id IS NOT NULL OR email IS NOT NULL OR phone IS NOT NULL),

    CONSTRAINT check_valid_email
        CHECK (
            email IS NULL OR
            email ~* '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$'
        ),

    CONSTRAINT check_valid_phone
        CHECK (
            phone IS NULL OR
            phone ~ '^\+?[0-9\s\-()]{7,20}$'
        ),

    CONSTRAINT check_valid_username
        CHECK (
            username ~ '^[a-zA-Z0-9_-]{3,50}$'
        ),

    CONSTRAINT check_valid_account_status
        CHECK (
            account_status IN (
                'pending',
                'active',
                'suspended',
                'banned',
                'deactivated'
            )
        )
);

CREATE INDEX idx_users_created_at
    ON users(created_at DESC);

CREATE INDEX idx_users_full_name
    ON users(full_name)
    WHERE full_name IS NOT NULL;

CREATE INDEX idx_users_google_id
    ON users(google_id)
    WHERE google_id IS NOT NULL;


-- ============================================================================
-- 2. ROLES
-- ============================================================================

CREATE TABLE roles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    name VARCHAR(50) NOT NULL UNIQUE,

    description TEXT NOT NULL DEFAULT '',

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT check_role_name_valid
        CHECK (
            name IN (
                'student',
                'tutor',
                'organization',
                'admin',
                'superadmin'
            )
        )
);


-- ============================================================================
-- 3. USER_ROLES
-- ============================================================================

CREATE TABLE user_roles (
    user_id UUID NOT NULL
        REFERENCES users(id)
        ON DELETE CASCADE,

    role_id UUID NOT NULL
        REFERENCES roles(id)
        ON DELETE CASCADE,

    assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    assigned_by UUID
        REFERENCES users(id)
        ON DELETE SET NULL,

    PRIMARY KEY (user_id, role_id)
);

CREATE INDEX idx_user_roles_role_id
    ON user_roles(role_id);


-- ============================================================================
-- 4. SESSIONS
-- ============================================================================

CREATE TABLE sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    user_id UUID NOT NULL
        REFERENCES users(id)
        ON DELETE CASCADE,

    token_hash TEXT NOT NULL UNIQUE,

    device_name VARCHAR(100),
    device_type VARCHAR(30),
    ip_address  INET,
    user_agent  TEXT,

    last_used_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    revoked_at TIMESTAMPTZ
);

CREATE INDEX idx_sessions_user_id
    ON sessions(user_id);

CREATE INDEX idx_sessions_user_id_active
    ON sessions(user_id)
    WHERE revoked_at IS NULL;


-- ============================================================================
-- 5. LOGIN_ATTEMPTS
-- ============================================================================

CREATE TABLE login_attempts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    user_id UUID
        REFERENCES users(id)
        ON DELETE SET NULL,

    identifier VARCHAR(255) NOT NULL,

    ip_address INET,
    user_agent TEXT,

    success        BOOLEAN NOT NULL DEFAULT FALSE,
    failure_reason VARCHAR(100),

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT check_identifier_not_empty
        CHECK (LENGTH(TRIM(identifier)) > 0)
);

CREATE INDEX idx_login_attempts_user_id
    ON login_attempts(user_id);

CREATE INDEX idx_login_attempts_identifier_created_at
    ON login_attempts(identifier, created_at DESC);


-- ============================================================================
-- 6. AUTOMATIC updated_at TRIGGER
-- ============================================================================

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
-- 7. SEED DEFAULT ROLES
-- ============================================================================

INSERT INTO roles (name, description)
VALUES
    ('student',      'Regular TemariCom student'),
    ('tutor',        'Verified tutor'),
    ('organization', 'Organization account'),
    ('admin',        'Administrator'),
    ('superadmin',   'Super administrator')
ON CONFLICT (name) DO NOTHING;

