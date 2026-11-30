-- ============================================================================
-- TEMARICOM - LEARNING MODULE DATABASE MIGRATION (DOWN)
-- ============================================================================

DROP TRIGGER IF EXISTS trigger_learning_comment_likes_count ON learning_comment_likes;
DROP FUNCTION IF EXISTS update_learning_comment_likes_count();

DROP TRIGGER IF EXISTS trigger_learning_material_comment_count ON learning_comments;
DROP FUNCTION IF EXISTS update_learning_material_comment_count();

DROP TABLE IF EXISTS learning_comment_likes CASCADE;
DROP TABLE IF EXISTS learning_comments CASCADE;
DROP TABLE IF EXISTS learning_likes CASCADE;
DROP TABLE IF EXISTS learning_bookmarks CASCADE;
DROP TABLE IF EXISTS learning_materials CASCADE;
DROP FUNCTION IF EXISTS immutable_array_to_string(text[], text);

