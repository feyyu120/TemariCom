-- ============================================================================
-- TEMARICOM — 002 PROFILE MODULE
-- ============================================================================
-- Academic identity for students. 1-to-1 with users.
-- study_level is nullable from the start to support partial profile creation.
-- ============================================================================


-- ============================================================================
-- 1. STUDENT_PROFILES TABLE
-- ============================================================================

CREATE TABLE student_profiles (
    user_id UUID PRIMARY KEY
        REFERENCES users(id)
        ON DELETE CASCADE,

    study_level   VARCHAR(50),           -- Nullable: allows partial profile creation
    academic_year INT,

    institution_id UUID,
    department_id  UUID,

    institution_name VARCHAR(200),
    department_name  VARCHAR(200),
    portfolio_url    VARCHAR(500),

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    -- Academic degree level constraint (nullable)
    CONSTRAINT check_valid_study_level
        CHECK (
            study_level IS NULL OR
            study_level IN (
                'elementary',
                'high_school',
                'undergraduate',
                'postgraduate',
                'masters',
                'phd',
                'diploma',
                'other'
            )
        ),

    -- Academic year: 1..12 or NULL
    CONSTRAINT check_valid_academic_year
        CHECK (
            academic_year IS NULL OR
            (academic_year >= 1 AND academic_year <= 12)
        ),

    -- Portfolio URL: must be http/https or NULL
    CONSTRAINT check_valid_portfolio_url
        CHECK (
            portfolio_url IS NULL OR
            portfolio_url ~ '^https?://[^[:space:]]+$'
        )
);


-- ============================================================================
-- 2. PERFORMANCE INDEXES
-- ============================================================================

-- Campus Feed / Institution queries — skips NULLs
CREATE INDEX idx_student_profiles_institution_id
    ON student_profiles(institution_id)
    WHERE institution_id IS NOT NULL;

-- Department-scoped queries within an institution
CREATE INDEX idx_student_profiles_institution_department
    ON student_profiles(institution_id, department_id)
    WHERE institution_id IS NOT NULL AND department_id IS NOT NULL;

-- Filtering by academic degree level
CREATE INDEX idx_student_profiles_study_level
    ON student_profiles(study_level)
    WHERE study_level IS NOT NULL;

-- Ordering by registration date
CREATE INDEX idx_student_profiles_created_at
    ON student_profiles(created_at DESC);


-- ============================================================================
-- 3. AUTOMATIC updated_at TRIGGER
-- ============================================================================
-- Reuses update_updated_at_column() from 001_auth_module.

CREATE TRIGGER trigger_student_profiles_updated_at
    BEFORE UPDATE ON student_profiles
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();


-- ============================================================================
-- 4. CONVENIENCE VIEW
-- ============================================================================

CREATE OR REPLACE VIEW student_profile AS
    SELECT * FROM student_profiles;

