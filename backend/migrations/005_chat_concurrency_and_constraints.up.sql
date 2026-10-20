-- ============================================================================
-- 005 CHAT CONCURRENCY AND CONSTRAINTS
-- ============================================================================

-- 1. Add direct_key column to conversations to enforce 1-on-1 uniqueness at DB level
ALTER TABLE conversations
    ADD COLUMN IF NOT EXISTS direct_key VARCHAR(75);

-- Populate existing direct conversations
UPDATE conversations c
SET direct_key = sub.dkey
FROM (
    SELECT conversation_id, 
           LEAST(MIN(user_id)::text, MAX(user_id)::text) || ':' || GREATEST(MIN(user_id)::text, MAX(user_id)::text) AS dkey
    FROM conversation_participants
    GROUP BY conversation_id
    HAVING COUNT(*) = 2
) sub
WHERE c.id = sub.conversation_id AND c.type = 'direct' AND c.direct_key IS NULL;

-- Unique partial index preventing duplicate direct chats between any two users
CREATE UNIQUE INDEX IF NOT EXISTS idx_conversations_direct_key
    ON conversations(direct_key)
    WHERE direct_key IS NOT NULL;

-- 2. Performance index for deterministic tie-broken cursor pagination (created_at DESC, id DESC)
CREATE INDEX IF NOT EXISTS idx_messages_conv_created_id
    ON messages(conversation_id, created_at DESC, id DESC)
    WHERE deleted_at IS NULL;

-- 3. Fast lookup index to verify reply references within same conversation
CREATE INDEX IF NOT EXISTS idx_messages_id_conversation
    ON messages(id, conversation_id)
    WHERE deleted_at IS NULL;

