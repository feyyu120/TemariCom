-- ============================================================
-- TEMARICOM — Learning Comments & Shares Migration (UP)
-- Version: 009
-- ============================================================

-- 1. Add share_count and comment_count to learning_materials
ALTER TABLE learning_materials
    ADD COLUMN IF NOT EXISTS share_count BIGINT NOT NULL DEFAULT 0 CHECK (share_count >= 0),
    ADD COLUMN IF NOT EXISTS comment_count BIGINT NOT NULL DEFAULT 0 CHECK (comment_count >= 0);

-- 2. LEARNING COMMENTS TABLE
CREATE TABLE IF NOT EXISTS learning_comments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    material_id UUID NOT NULL
        REFERENCES learning_materials(id) ON DELETE CASCADE,
    user_id UUID NOT NULL
        REFERENCES users(id) ON DELETE CASCADE,
    parent_id UUID
        REFERENCES learning_comments(id) ON DELETE CASCADE,
    content TEXT NOT NULL
        CHECK (length(trim(content)) > 0),
    likes_count BIGINT NOT NULL DEFAULT 0
        CHECK (likes_count >= 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. LEARNING COMMENT LIKES TABLE
CREATE TABLE IF NOT EXISTS learning_comment_likes (
    user_id UUID NOT NULL
        REFERENCES users(id) ON DELETE CASCADE,
    comment_id UUID NOT NULL
        REFERENCES learning_comments(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (user_id, comment_id)
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_learning_comments_material 
    ON learning_comments (material_id, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_learning_comments_user 
    ON learning_comments (user_id);
CREATE INDEX IF NOT EXISTS idx_learning_comments_parent 
    ON learning_comments (parent_id) WHERE parent_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_learning_comment_likes_comment 
    ON learning_comment_likes (comment_id);

-- Triggers for atomic count updates
CREATE OR REPLACE FUNCTION update_learning_material_comment_count()
RETURNS TRIGGER AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        UPDATE learning_materials
        SET comment_count = comment_count + 1
        WHERE id = NEW.material_id;
        RETURN NEW;
    ELSIF TG_OP = 'DELETE' THEN
        UPDATE learning_materials
        SET comment_count = GREATEST(0, comment_count - 1)
        WHERE id = OLD.material_id;
        RETURN OLD;
    END IF;
    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_learning_material_comment_count ON learning_comments;
CREATE TRIGGER trigger_learning_material_comment_count
    AFTER INSERT OR DELETE ON learning_comments
    FOR EACH ROW
    EXECUTE FUNCTION update_learning_material_comment_count();

CREATE OR REPLACE FUNCTION update_learning_comment_likes_count()
RETURNS TRIGGER AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        UPDATE learning_comments
        SET likes_count = likes_count + 1
        WHERE id = NEW.comment_id;
        RETURN NEW;
    ELSIF TG_OP = 'DELETE' THEN
        UPDATE learning_comments
        SET likes_count = GREATEST(0, likes_count - 1)
        WHERE id = OLD.comment_id;
        RETURN OLD;
    END IF;
    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_learning_comment_likes_count ON learning_comment_likes;
CREATE TRIGGER trigger_learning_comment_likes_count
    AFTER INSERT OR DELETE ON learning_comment_likes
    FOR EACH ROW
    EXECUTE FUNCTION update_learning_comment_likes_count();

