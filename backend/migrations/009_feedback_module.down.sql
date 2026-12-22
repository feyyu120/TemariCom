-- ============================================================================
-- TEMARICOM — 009 FEEDBACK MODULE (DOWN)
-- ============================================================================

DROP INDEX IF EXISTS idx_app_feedback_user_id;
DROP INDEX IF EXISTS idx_app_feedback_created_at;
DROP TABLE IF EXISTS app_feedback CASCADE;
