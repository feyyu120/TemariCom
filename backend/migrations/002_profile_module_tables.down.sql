-- ============================================================================
-- TEMARICOM - PROFILE MODULE DATABASE MIGRATION (DOWN)
-- ============================================================================

-- Drop view
DROP VIEW IF EXISTS student_profile CASCADE;

-- Drop trigger
DROP TRIGGER IF EXISTS trigger_student_profiles_updated_at ON student_profiles;

-- Drop indexes
DROP INDEX IF EXISTS idx_student_profiles_created_at;
DROP INDEX IF EXISTS idx_student_profiles_study_level;
DROP INDEX IF EXISTS idx_student_profiles_institution_department;
DROP INDEX IF EXISTS idx_student_profiles_institution_id;

-- Drop student_profiles table
DROP TABLE IF EXISTS student_profiles CASCADE;

-- Remove added columns from users table
DROP INDEX IF EXISTS idx_users_full_name;

ALTER TABLE users
    DROP COLUMN IF EXISTS is_verified,
    DROP COLUMN IF EXISTS bio,
    DROP COLUMN IF EXISTS avatar_url,
    DROP COLUMN IF EXISTS full_name;
