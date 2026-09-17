-- ============================================================================
-- TEMARICOM - MESSAGE DELETIONS TABLE
-- Tracks per-user "delete for me" soft deletes without modifying the messages
-- table itself. When a user deletes "for me only", a row is inserted here.
-- The GetMessages query excludes rows where the requesting user has a deletion record.
-- "Delete for everyone" continues to use messages.deleted_at (hard soft-delete).
-- ============================================================================

CREATE TABLE IF NOT EXISTS message_deletions (
    message_id UUID NOT NULL
        REFERENCES messages(id) ON DELETE CASCADE,

    user_id UUID NOT NULL
        REFERENCES users(id) ON DELETE CASCADE,

    deleted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    PRIMARY KEY (message_id, user_id)
);

-- Index for efficient lookup during GetMessages filtering
CREATE INDEX IF NOT EXISTS idx_message_deletions_user
    ON message_deletions(user_id, message_id);
