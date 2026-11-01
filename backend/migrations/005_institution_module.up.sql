-- ============================================================================
-- TEMARICOM - INSTITUTION & DEPARTMENT MODULE DATABASE MIGRATION (UP)
-- ============================================================================

-- 1. INSTITUTIONS TABLE
CREATE TABLE IF NOT EXISTS institutions (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name VARCHAR(200) NOT NULL,
    slug VARCHAR(220) NOT NULL UNIQUE,

    city VARCHAR(120) NOT NULL,
    region VARCHAR(120),
    country_code CHAR(2) NOT NULL DEFAULT 'ET',

    institution_type VARCHAR(30) NOT NULL DEFAULT 'university'
        CHECK (institution_type IN (
            'school', 'college', 'university', 'other'
        )),

    logo_url TEXT,
    description TEXT,
    website_url TEXT,

    latitude DOUBLE PRECISION,
    longitude DOUBLE PRECISION,
    google_place_id TEXT UNIQUE,

    is_featured BOOLEAN NOT NULL DEFAULT FALSE,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT check_institution_name_not_empty
        CHECK (LENGTH(TRIM(name)) > 0),

    CONSTRAINT check_institution_slug_not_empty
        CHECK (LENGTH(TRIM(slug)) > 0),

    CONSTRAINT check_institution_coordinates
        CHECK (
            (latitude IS NULL AND longitude IS NULL)
            OR
            (
                latitude BETWEEN -90 AND 90
                AND longitude BETWEEN -180 AND 180
            )
        )
);

-- 2. DEPARTMENTS TABLE
CREATE TABLE IF NOT EXISTS departments (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    institution_id BIGINT NOT NULL
        REFERENCES institutions(id) ON DELETE CASCADE,

    name VARCHAR(200) NOT NULL,
    code VARCHAR(50),
    description TEXT,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT check_department_name_not_empty
        CHECK (LENGTH(TRIM(name)) > 0),

    UNIQUE (institution_id, name),
    UNIQUE (institution_id, code)
);

-- 3. PERFORMANCE INDEXES
CREATE INDEX IF NOT EXISTS idx_institutions_city
    ON institutions(city);

CREATE INDEX IF NOT EXISTS idx_institutions_active_featured
    ON institutions(is_featured)
    WHERE is_active = TRUE AND is_featured = TRUE;

CREATE INDEX IF NOT EXISTS idx_institutions_type
    ON institutions(institution_type)
    WHERE is_active = TRUE;

CREATE INDEX IF NOT EXISTS idx_institutions_lower_name
    ON institutions(LOWER(name));

CREATE INDEX IF NOT EXISTS idx_departments_institution
    ON departments(institution_id);

CREATE INDEX IF NOT EXISTS idx_departments_institution_active
    ON departments(institution_id, is_active);

-- 4. UPDATED_AT TRIGGERS
DROP TRIGGER IF EXISTS trigger_institutions_updated_at ON institutions;
CREATE TRIGGER trigger_institutions_updated_at
    BEFORE UPDATE ON institutions
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS trigger_departments_updated_at ON departments;
CREATE TRIGGER trigger_departments_updated_at
    BEFORE UPDATE ON departments
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

