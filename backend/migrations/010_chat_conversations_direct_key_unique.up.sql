-- ============================================================================
-- TEMARICOM — 010 DIRECT CONVERSATIONS UNIQUE KEY INDEX
-- ============================================================================
-- Enforces uniqueness on conversations.direct_key so that concurrent direct
-- chat creation can safely use ON CONFLICT (direct_key) WHERE direct_key IS NOT NULL.

CREATE UNIQUE INDEX IF NOT EXISTS idx_conversations_direct_key
    ON conversations (direct_key)
    WHERE direct_key IS NOT NULL;

