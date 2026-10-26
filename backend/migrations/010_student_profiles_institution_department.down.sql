-- ============================================================
-- TEMARICOM — Add Institution and Department Names to Student Profiles (DOWN)
-- Version: 010
-- ============================================================

ALTER TABLE student_profiles 
    DROP COLUMN IF EXISTS institution_name,
    DROP COLUMN IF EXISTS department_name;

CREATE OR REPLACE VIEW student_profile AS
    SELECT * FROM student_profiles;

