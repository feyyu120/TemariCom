-- ============================================================
-- TeMARICOM — Post Module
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
-- 1. POSTS
-- ============================================================

CREATE TABLE IF NOT EXISTS posts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    -- Owner
    user_id UUID NOT NULL
        REFERENCES users(id) ON DELETE CASCADE,

    -- Post information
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

    category VARCHAR(50) NOT NULL DEFAULT 'other'
        CHECK (
            category IN (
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

    -- External link posts use external_url instead of media_key.
    external_url TEXT,

    CONSTRAINT posts_source_check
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
-- 2. POST BOOKMARKS
-- One user can bookmark each post only once.
-- ============================================================

CREATE TABLE IF NOT EXISTS post_bookmarks (
    user_id UUID NOT NULL
        REFERENCES users(id) ON DELETE CASCADE,

    post_id UUID NOT NULL
        REFERENCES posts(id) ON DELETE CASCADE,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    PRIMARY KEY (user_id, post_id)
);


-- ============================================================
-- 3. POST LIKES
-- One user can like each post only once.
-- ============================================================

CREATE TABLE IF NOT EXISTS post_likes (
    user_id UUID NOT NULL
        REFERENCES users(id) ON DELETE CASCADE,

    post_id UUID NOT NULL
        REFERENCES posts(id) ON DELETE CASCADE,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    PRIMARY KEY (user_id, post_id)
);


-- ============================================================
-- 3b. POST COMMENTS & LIKES
-- ============================================================

CREATE TABLE IF NOT EXISTS post_comments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    post_id UUID NOT NULL
        REFERENCES posts(id) ON DELETE CASCADE,
    user_id UUID NOT NULL
        REFERENCES users(id) ON DELETE CASCADE,
    parent_id UUID
        REFERENCES post_comments(id) ON DELETE CASCADE,
    content TEXT NOT NULL
        CHECK (length(trim(content)) > 0),
    likes_count BIGINT NOT NULL DEFAULT 0
        CHECK (likes_count >= 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS post_comment_likes (
    user_id UUID NOT NULL
        REFERENCES users(id) ON DELETE CASCADE,
    comment_id UUID NOT NULL
        REFERENCES post_comments(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (user_id, comment_id)
);


-- ============================================================
-- 4. INDEXES — SEARCH
-- ============================================================

CREATE INDEX IF NOT EXISTS idx_posts_search
    ON posts USING GIN (search_vector);

CREATE INDEX IF NOT EXISTS idx_posts_title_trgm
    ON posts USING GIN (title gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_posts_subject_trgm
    ON posts USING GIN (subject gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_posts_tags
    ON posts USING GIN (tags);


-- ============================================================
-- 5. INDEXES — FILTERING AND FEEDS
-- ============================================================

CREATE INDEX IF NOT EXISTS idx_posts_user
    ON posts (user_id);

CREATE INDEX IF NOT EXISTS idx_posts_category
    ON posts (category);

CREATE INDEX IF NOT EXISTS idx_posts_post_type
    ON posts (post_type);

CREATE INDEX IF NOT EXISTS idx_posts_study_level
    ON posts (study_level)
    WHERE study_level IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_posts_institution
    ON posts (institution_id)
    WHERE institution_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_posts_department
    ON posts (department_id)
    WHERE department_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_posts_public_feed
    ON posts (created_at DESC, id DESC)
    WHERE status = 'published' AND is_public = TRUE;

CREATE INDEX IF NOT EXISTS idx_posts_popular
    ON posts (
        like_count DESC,
        bookmark_count DESC,
        created_at DESC
    );


-- ============================================================
-- 6. INDEXES — USER BOOKMARKS AND LIKES
-- ============================================================

-- The composite primary keys already index user_id first.
-- These additional indexes support reverse lookups by post.

CREATE INDEX IF NOT EXISTS idx_post_bookmarks_post
    ON post_bookmarks (post_id);

CREATE INDEX IF NOT EXISTS idx_post_likes_post
    ON post_likes (post_id);

-- Supports a user's bookmarks ordered newest first.
CREATE INDEX IF NOT EXISTS idx_post_bookmarks_user_created
    ON post_bookmarks (user_id, created_at DESC);


-- ============================================================
-- 7. INDEXES AND TRIGGERS — COMMENTS & COMMENT LIKES
-- ============================================================

CREATE INDEX IF NOT EXISTS idx_post_comments_post
    ON post_comments (post_id, created_at ASC);

CREATE INDEX IF NOT EXISTS idx_post_comments_user
    ON post_comments (user_id);

CREATE INDEX IF NOT EXISTS idx_post_comments_parent
    ON post_comments (parent_id)
    WHERE parent_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_post_comment_likes_comment
    ON post_comment_likes (comment_id);

CREATE OR REPLACE FUNCTION update_post_comment_count()
RETURNS TRIGGER AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        UPDATE posts
        SET comment_count = comment_count + 1
        WHERE id = NEW.post_id;
        RETURN NEW;
    ELSIF TG_OP = 'DELETE' THEN
        UPDATE posts
        SET comment_count = GREATEST(0, comment_count - 1)
        WHERE id = OLD.post_id;
        RETURN OLD;
    END IF;
    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_post_comment_count ON post_comments;
CREATE TRIGGER trigger_post_comment_count
    AFTER INSERT OR DELETE ON post_comments
    FOR EACH ROW
    EXECUTE FUNCTION update_post_comment_count();

CREATE OR REPLACE FUNCTION update_post_comment_likes_count()
RETURNS TRIGGER AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        UPDATE post_comments
        SET likes_count = likes_count + 1
        WHERE id = NEW.comment_id;
        RETURN NEW;
    ELSIF TG_OP = 'DELETE' THEN
        UPDATE post_comments
        SET likes_count = GREATEST(0, likes_count - 1)
        WHERE id = OLD.comment_id;
        RETURN OLD;
    END IF;
    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_post_comment_likes_count ON post_comment_likes;
CREATE TRIGGER trigger_post_comment_likes_count
    AFTER INSERT OR DELETE ON post_comment_likes
    FOR EACH ROW
    EXECUTE FUNCTION update_post_comment_likes_count();
