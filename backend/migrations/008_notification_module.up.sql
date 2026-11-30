-- ============================================================================
-- TEMARICOM — 008 NOTIFICATION MODULE
-- ============================================================================
-- Real-time persisted notifications for connection requests, acceptances,
-- and system events.
-- ============================================================================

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
