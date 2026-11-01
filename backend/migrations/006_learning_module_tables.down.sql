-- ============================================================================
-- TEMARICOM - LEARNING MODULE DATABASE MIGRATION (DOWN)
-- ============================================================================

DROP TABLE IF EXISTS learning_likes CASCADE;
DROP TABLE IF EXISTS learning_bookmarks CASCADE;
DROP TABLE IF EXISTS learning_materials CASCADE;
DROP FUNCTION IF EXISTS immutable_array_to_string(text[], text);

