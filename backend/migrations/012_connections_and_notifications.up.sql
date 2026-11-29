-- 012_connections_and_notifications.up.sql
-- Adds mutual LinkedIn-style connections and real-time notifications tables
-- while keeping user_follows intact until mobile migrates and legacy follows are retired.

CREATE TABLE IF NOT EXISTS connections (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    requester_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    recipient_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    accepted_at TIMESTAMPTZ,
    CHECK (requester_id <> recipient_id)
);

-- Enforce a single symmetric connection/request row per unordered user pair (A, B).
-- Prevents duplicate requests and simultaneous A->B + B->A rows under concurrency.
CREATE UNIQUE INDEX IF NOT EXISTS idx_connections_pair_unique
    ON connections (LEAST(requester_id, recipient_id), GREATEST(requester_id, recipient_id));

CREATE INDEX IF NOT EXISTS idx_connections_recipient_status
    ON connections (recipient_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_connections_requester_status
    ON connections (requester_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_connections_accepted_requester
    ON connections (requester_id)
    WHERE status = 'accepted';

CREATE INDEX IF NOT EXISTS idx_connections_accepted_recipient
    ON connections (recipient_id)
    WHERE status = 'accepted';

DROP TRIGGER IF EXISTS trigger_connections_updated_at ON connections;
CREATE TRIGGER trigger_connections_updated_at
    BEFORE UPDATE ON connections
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

CREATE TABLE IF NOT EXISTS notifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    actor_id UUID REFERENCES users(id) ON DELETE SET NULL,
    type VARCHAR(50) NOT NULL CHECK (type IN ('connection_request', 'connection_accepted', 'system')),
    reference_id UUID,
    title VARCHAR(150) NOT NULL,
    body VARCHAR(500) NOT NULL DEFAULT '',
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    is_read BOOLEAN NOT NULL DEFAULT FALSE,
    read_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Cursor pagination per user
CREATE INDEX IF NOT EXISTS idx_notifications_user_created
    ON notifications (user_id, created_at DESC, id DESC);

-- Fast unread badge count per user
CREATE INDEX IF NOT EXISTS idx_notifications_user_unread
    ON notifications (user_id)
    WHERE is_read = FALSE;

-- Fast transactional cleanup/read-marking when requests are canceled, declined, or accepted
CREATE INDEX IF NOT EXISTS idx_notifications_user_type_ref
    ON notifications (user_id, type, reference_id)
    WHERE reference_id IS NOT NULL;
