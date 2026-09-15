-- ============================================================================
-- TEMARICOM - CHAT MODULE ROLLBACK MIGRATION
-- ============================================================================

DROP TABLE IF EXISTS message_receipts CASCADE;
DROP TABLE IF EXISTS messages CASCADE;
DROP TABLE IF EXISTS conversation_participants CASCADE;
DROP TABLE IF EXISTS conversations CASCADE;

