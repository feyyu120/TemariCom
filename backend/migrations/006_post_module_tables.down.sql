-- ============================================================================
-- TEMARICOM - POST MODULE DATABASE MIGRATION (DOWN)
-- ============================================================================

DROP TRIGGER IF EXISTS trigger_post_comment_likes_count ON post_comment_likes;
DROP FUNCTION IF EXISTS update_post_comment_likes_count();

DROP TRIGGER IF EXISTS trigger_post_comment_count ON post_comments;
DROP FUNCTION IF EXISTS update_post_comment_count();

DROP TABLE IF EXISTS post_comment_likes CASCADE;
DROP TABLE IF EXISTS post_comments CASCADE;
DROP TABLE IF EXISTS post_likes CASCADE;
DROP TABLE IF EXISTS post_bookmarks CASCADE;
DROP TABLE IF EXISTS posts CASCADE;
DROP FUNCTION IF EXISTS immutable_array_to_string(text[], text);
