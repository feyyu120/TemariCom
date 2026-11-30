-- ============================================================================
-- TEMARICOM — 008 NOTIFICATION MODULE (DOWN)
-- ============================================================================

DROP INDEX IF EXISTS idx_notifications_user_type_ref;
DROP INDEX IF EXISTS idx_notifications_user_unread;
DROP INDEX IF EXISTS idx_notifications_user_created;
DROP TABLE IF EXISTS notifications CASCADE;
