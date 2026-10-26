-- ============================================================
-- TEMARICOM — Learning Comments & Shares Migration (DOWN)
-- Version: 009
-- ============================================================

DROP TRIGGER IF EXISTS trigger_learning_comment_likes_count ON learning_comment_likes;
DROP FUNCTION IF EXISTS update_learning_comment_likes_count();

DROP TRIGGER IF EXISTS trigger_learning_material_comment_count ON learning_comments;
DROP FUNCTION IF EXISTS update_learning_material_comment_count();

DROP TABLE IF EXISTS learning_comment_likes CASCADE;
DROP TABLE IF EXISTS learning_comments CASCADE;

ALTER TABLE learning_materials
    DROP COLUMN IF EXISTS share_count,
    DROP COLUMN IF EXISTS comment_count;

