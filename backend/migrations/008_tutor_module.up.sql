-- ============================================================
-- TeMARICOM — Tutor Module Migration
-- Version: 008
-- PostgreSQL schema for Tutors, Reviews, and Tutoring Requests
-- ============================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- Ensure immutable wrapper around array_to_string is defined
CREATE OR REPLACE FUNCTION immutable_array_to_string(text[], text)
RETURNS text
LANGUAGE sql
IMMUTABLE
PARALLEL SAFE
AS $$
    SELECT array_to_string($1, $2);
$$;

-- ============================================================
-- 1. TUTORS TABLE
-- Represents registered tutors and their tutoring profiles.
-- ============================================================

CREATE TABLE IF NOT EXISTS tutors (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    -- Associated user account (One tutor profile per user)
    user_id UUID NOT NULL UNIQUE
        REFERENCES users(id) ON DELETE CASCADE,

    -- Professional headline and details
    headline VARCHAR(255) NOT NULL,

    bio TEXT NOT NULL,

    -- Tutoring Delivery Type: in_person, online, or hybrid
    tutoring_type VARCHAR(20) NOT NULL DEFAULT 'hybrid'
        CHECK (tutoring_type IN ('in_person', 'online', 'hybrid')),

    -- Subjects taught (e.g. Mathematics, Programming, Physics)
    subjects TEXT[] NOT NULL DEFAULT '{}',

    -- Locations covered (e.g. Addis Ababa, 4 Kilo, Online)
    locations TEXT[] NOT NULL DEFAULT '{}',

    -- Optional Campus / Academic links
    institution_id BIGINT
        REFERENCES institutions(id) ON DELETE SET NULL,

    department_id BIGINT
        REFERENCES departments(id) ON DELETE SET NULL,

    -- Pricing structure
    pricing_type VARCHAR(20) NOT NULL DEFAULT 'hourly'
        CHECK (pricing_type IN ('hourly', 'per_session', 'negotiable', 'free')),

    hourly_rate NUMERIC(10,2)
        CHECK (hourly_rate IS NULL OR hourly_rate >= 0),

    currency VARCHAR(10) NOT NULL DEFAULT 'ETB',

    experience_years INTEGER NOT NULL DEFAULT 0
        CHECK (experience_years >= 0),

    availability TEXT,

    -- Contact preferences
    phone VARCHAR(50),

    telegram_username VARCHAR(100),

    -- Status & verification
    is_active BOOLEAN NOT NULL DEFAULT TRUE,

    is_verified BOOLEAN NOT NULL DEFAULT FALSE,

    -- Aggregated metrics (kept in sync via triggers)
    rating_average NUMERIC(3,2) NOT NULL DEFAULT 0.00
        CHECK (rating_average >= 0.00 AND rating_average <= 5.00),

    review_count INTEGER NOT NULL DEFAULT 0
        CHECK (review_count >= 0),

    student_count INTEGER NOT NULL DEFAULT 0
        CHECK (student_count >= 0),

    -- Full-text search vector with weighted relevance:
    -- A: Headline
    -- B: Subjects
    -- C: Locations
    -- D: Bio
    search_vector TSVECTOR GENERATED ALWAYS AS (
        setweight(
            to_tsvector('english', coalesce(headline, '')),
            'A'
        )
        ||
        setweight(
            to_tsvector('english', immutable_array_to_string(subjects, ' ')),
            'B'
        )
        ||
        setweight(
            to_tsvector('english', immutable_array_to_string(locations, ' ')),
            'C'
        )
        ||
        setweight(
            to_tsvector('english', coalesce(bio, '')),
            'D'
        )
    ) STORED,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes for optimized search and filtering
CREATE INDEX IF NOT EXISTS idx_tutors_search_vector ON tutors USING GIN (search_vector);
CREATE INDEX IF NOT EXISTS idx_tutors_subjects ON tutors USING GIN (subjects);
CREATE INDEX IF NOT EXISTS idx_tutors_locations ON tutors USING GIN (locations);
CREATE INDEX IF NOT EXISTS idx_tutors_tutoring_type ON tutors (tutoring_type);
CREATE INDEX IF NOT EXISTS idx_tutors_is_active ON tutors (is_active);
CREATE INDEX IF NOT EXISTS idx_tutors_hourly_rate ON tutors (hourly_rate);
CREATE INDEX IF NOT EXISTS idx_tutors_rating_average ON tutors (rating_average DESC);
CREATE INDEX IF NOT EXISTS idx_tutors_institution_id ON tutors (institution_id);
CREATE INDEX IF NOT EXISTS idx_tutors_created_at ON tutors (created_at DESC);


-- ============================================================
-- 2. TUTOR REVIEWS TABLE
-- One review per student per tutor.
-- ============================================================

CREATE TABLE IF NOT EXISTS tutor_reviews (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    tutor_id UUID NOT NULL
        REFERENCES tutors(id) ON DELETE CASCADE,

    student_id UUID NOT NULL
        REFERENCES users(id) ON DELETE CASCADE,

    rating INTEGER NOT NULL
        CHECK (rating >= 1 AND rating <= 5),

    comment TEXT,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT tutor_reviews_unique_student UNIQUE (tutor_id, student_id)
);

CREATE INDEX IF NOT EXISTS idx_tutor_reviews_tutor ON tutor_reviews (tutor_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_tutor_reviews_student ON tutor_reviews (student_id);


-- ============================================================
-- 3. TUTOR REQUESTS / BOOKING INQUIRIES
-- ============================================================

CREATE TABLE IF NOT EXISTS tutor_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    tutor_id UUID NOT NULL
        REFERENCES tutors(id) ON DELETE CASCADE,

    student_id UUID NOT NULL
        REFERENCES users(id) ON DELETE CASCADE,

    subject VARCHAR(150) NOT NULL,

    message TEXT NOT NULL,

    tutoring_type VARCHAR(20) NOT NULL DEFAULT 'hybrid'
        CHECK (tutoring_type IN ('in_person', 'online', 'hybrid')),

    preferred_schedule TEXT,

    status VARCHAR(20) NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending', 'accepted', 'declined', 'completed', 'cancelled')),

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_tutor_requests_tutor ON tutor_requests (tutor_id, status);
CREATE INDEX IF NOT EXISTS idx_tutor_requests_student ON tutor_requests (student_id, created_at DESC);


-- ============================================================
-- 4. AUTOMATED TRIGGER: RECALCULATE TUTOR RATINGS
-- ============================================================

CREATE OR REPLACE FUNCTION update_tutor_rating_stats()
RETURNS TRIGGER AS $$
DECLARE
    target_tutor_id UUID;
    avg_rating NUMERIC(3,2);
    total_reviews INTEGER;
BEGIN
    IF TG_OP = 'DELETE' THEN
        target_tutor_id := OLD.tutor_id;
    ELSE
        target_tutor_id := NEW.tutor_id;
    END IF;

    SELECT
        coalesce(round(avg(rating)::numeric, 2), 0.00),
        count(*)::integer
    INTO
        avg_rating,
        total_reviews
    FROM tutor_reviews
    WHERE tutor_id = target_tutor_id;

    UPDATE tutors
    SET
        rating_average = avg_rating,
        review_count = total_reviews,
        updated_at = NOW()
    WHERE id = target_tutor_id;

    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_tutor_rating_update ON tutor_reviews;

CREATE TRIGGER trigger_tutor_rating_update
AFTER INSERT OR UPDATE OR DELETE ON tutor_reviews
FOR EACH ROW
EXECUTE FUNCTION update_tutor_rating_stats();

