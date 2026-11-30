
-- ============================================================
-- TeMARICOM — Learning Module
-- PostgreSQL migration
-- ============================================================

-- Required extensions for UUID generation and fuzzy text search.
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- Immutable wrapper around array_to_string for text arrays so it can be used in STORED generated columns.
CREATE OR REPLACE FUNCTION immutable_array_to_string(text[], text)
RETURNS text
LANGUAGE sql
IMMUTABLE
PARALLEL SAFE
AS $$
    SELECT array_to_string($1, $2);
$$;


-- ============================================================
-- 1. LEARNING MATERIALS
-- ============================================================

CREATE TABLE IF NOT EXISTS learning_materials (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    -- Owner
    user_id UUID NOT NULL
        REFERENCES users(id) ON DELETE CASCADE,

    -- Material information
    post_type VARCHAR(20) NOT NULL DEFAULT 'pdf'
        CHECK (
            post_type IN (
                'pdf',
                'document',
                'photo',
                'video',
                'audio',
                'link',
                'other'
            )
        ),

    title VARCHAR(250) NOT NULL
        CHECK (length(trim(title)) > 0),

    description TEXT,

    subject VARCHAR(120),

    material_category VARCHAR(50) NOT NULL DEFAULT 'other'
        CHECK (
            material_category IN (
                'lecture_note',
                'past_exam',
                'textbook',
                'assignment',
                'summary',
                'reference',
                'lab_manual',
                'video_lecture',
                'other'
            )
        ),

    study_level VARCHAR(30)
        CHECK (
            study_level IS NULL
            OR study_level IN (
                'freshman',
                'sophomore',
                'junior',
                'senior',
                'remedial',
                'postgraduate',
                'highschool',
                'other'
            )
        ),

    -- Optional academic associations
    institution_id BIGINT
        REFERENCES institutions(id) ON DELETE SET NULL,

    department_id BIGINT
        REFERENCES departments(id) ON DELETE SET NULL,

    -- Media storage: store object keys, not full storage URLs.
    media_key TEXT,

    media_name VARCHAR(255),

    media_type VARCHAR(100),

    media_size BIGINT
        CHECK (media_size IS NULL OR media_size >= 0),

    thumbnail_key TEXT,

    page_count INTEGER
        CHECK (page_count IS NULL OR page_count >= 0),

    duration_seconds INTEGER
        CHECK (duration_seconds IS NULL OR duration_seconds >= 0),

    -- External link materials use external_url instead of media_key.
    external_url TEXT,

    CONSTRAINT learning_materials_source_check
        CHECK (
            -- Resource is optional (e.g. note or summary without file)
            (media_key IS NULL AND external_url IS NULL)
            OR
            -- External link resource
            (
                post_type = 'link'
                AND external_url IS NOT NULL
                AND length(trim(external_url)) > 0
                AND media_key IS NULL
            )
            OR
            -- Cloudflare R2 media storage resource
            (
                media_key IS NOT NULL
                AND length(trim(media_key)) > 0
                AND external_url IS NULL
            )
        ),

    -- Visibility and moderation
    is_public BOOLEAN NOT NULL DEFAULT TRUE,

    is_verified BOOLEAN NOT NULL DEFAULT FALSE,

    status VARCHAR(20) NOT NULL DEFAULT 'pending'
        CHECK (
            status IN (
                'draft',
                'pending',
                'published',
                'rejected',
                'removed'
            )
        ),

    -- Denormalised counts; maintain atomically in backend transactions.
    like_count BIGINT NOT NULL DEFAULT 0
        CHECK (like_count >= 0),

    bookmark_count BIGINT NOT NULL DEFAULT 0
        CHECK (bookmark_count >= 0),

    share_count BIGINT NOT NULL DEFAULT 0
        CHECK (share_count >= 0),

    comment_count BIGINT NOT NULL DEFAULT 0
        CHECK (comment_count >= 0),

    -- Search and discovery
    tags TEXT[] NOT NULL DEFAULT '{}',

    search_vector TSVECTOR GENERATED ALWAYS AS (
        setweight(
            to_tsvector('english', coalesce(title, '')),
            'A'
        )
        ||
        setweight(
            to_tsvector('english', coalesce(subject, '')),
            'B'
        )
        ||
        setweight(
            to_tsvector('english', coalesce(description, '')),
            'C'
        )
        ||
        setweight(
            to_tsvector('english', immutable_array_to_string(tags, ' ')),
            'D'
        )
    ) STORED,

    -- Timestamps
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);


-- ============================================================
-- 2. LEARNING BOOKMARKS
-- One user can bookmark each material only once.
-- ============================================================

CREATE TABLE IF NOT EXISTS learning_bookmarks (
    user_id UUID NOT NULL
        REFERENCES users(id) ON DELETE CASCADE,

    material_id UUID NOT NULL
        REFERENCES learning_materials(id) ON DELETE CASCADE,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    PRIMARY KEY (user_id, material_id)
);


-- ============================================================
-- 3. LEARNING LIKES
-- One user can like each material only once.
-- ============================================================

CREATE TABLE IF NOT EXISTS learning_likes (
    user_id UUID NOT NULL
        REFERENCES users(id) ON DELETE CASCADE,

    material_id UUID NOT NULL
        REFERENCES learning_materials(id) ON DELETE CASCADE,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    PRIMARY KEY (user_id, material_id)
);


-- ============================================================
-- 3b. LEARNING COMMENTS & LIKES
-- ============================================================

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

CREATE TABLE IF NOT EXISTS learning_comment_likes (
    user_id UUID NOT NULL
        REFERENCES users(id) ON DELETE CASCADE,
    comment_id UUID NOT NULL
        REFERENCES learning_comments(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (user_id, comment_id)
);


-- ============================================================
-- 4. INDEXES — SEARCH
-- ============================================================

CREATE INDEX IF NOT EXISTS idx_learning_materials_search
    ON learning_materials USING GIN (search_vector);

CREATE INDEX IF NOT EXISTS idx_learning_materials_title_trgm
    ON learning_materials USING GIN (title gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_learning_materials_subject_trgm
    ON learning_materials USING GIN (subject gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_learning_materials_tags
    ON learning_materials USING GIN (tags);


-- ============================================================
-- 5. INDEXES — FILTERING AND FEEDS
-- ============================================================

CREATE INDEX IF NOT EXISTS idx_learning_materials_user
    ON learning_materials (user_id);

CREATE INDEX IF NOT EXISTS idx_learning_materials_category
    ON learning_materials (material_category);

CREATE INDEX IF NOT EXISTS idx_learning_materials_post_type
    ON learning_materials (post_type);

CREATE INDEX IF NOT EXISTS idx_learning_materials_study_level
    ON learning_materials (study_level)
    WHERE study_level IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_learning_materials_institution
    ON learning_materials (institution_id)
    WHERE institution_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_learning_materials_department
    ON learning_materials (department_id)
    WHERE department_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_learning_materials_public_feed
    ON learning_materials (created_at DESC, id DESC)
    WHERE status = 'published' AND is_public = TRUE;

CREATE INDEX IF NOT EXISTS idx_learning_materials_popular
    ON learning_materials (
        like_count DESC,
        bookmark_count DESC,
        created_at DESC
    );


-- ============================================================
-- 6. INDEXES — USER BOOKMARKS AND LIKES
-- ============================================================

-- The composite primary keys already index user_id first.
-- These additional indexes support reverse lookups by material.

CREATE INDEX IF NOT EXISTS idx_learning_bookmarks_material
    ON learning_bookmarks (material_id);

CREATE INDEX IF NOT EXISTS idx_learning_likes_material
    ON learning_likes (material_id);

-- Supports a user's bookmarks ordered newest first.
CREATE INDEX IF NOT EXISTS idx_learning_bookmarks_user_created
    ON learning_bookmarks (user_id, created_at DESC);


-- ============================================================
-- 7. INDEXES AND TRIGGERS — COMMENTS & COMMENT LIKES
-- ============================================================

CREATE INDEX IF NOT EXISTS idx_learning_comments_material
    ON learning_comments (material_id, created_at ASC);

CREATE INDEX IF NOT EXISTS idx_learning_comments_user
    ON learning_comments (user_id);

CREATE INDEX IF NOT EXISTS idx_learning_comments_parent
    ON learning_comments (parent_id)
    WHERE parent_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_learning_comment_likes_comment
    ON learning_comment_likes (comment_id);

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
