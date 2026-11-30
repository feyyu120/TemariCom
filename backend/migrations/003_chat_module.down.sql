-- ============================================================================
-- TEMARICOM — 003 CHAT MODULE (DOWN)
-- ============================================================================

DROP TABLE IF EXISTS message_deletions CASCADE;
DROP TABLE IF EXISTS message_receipts CASCADE;
DROP TABLE IF EXISTS messages CASCADE;
DROP TABLE IF EXISTS conversation_participants CASCADE;
DROP INDEX IF EXISTS idx_conversations_direct_key;
DROP TABLE IF EXISTS conversations CASCADE;

