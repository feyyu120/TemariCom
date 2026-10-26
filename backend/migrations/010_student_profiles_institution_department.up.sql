-- ============================================================
-- TEMARICOM — Add Institution and Department Names to Student Profiles
-- Version: 010
-- ============================================================

ALTER TABLE student_profiles 
    ADD COLUMN IF NOT EXISTS institution_name VARCHAR(200),
    ADD COLUMN IF NOT EXISTS department_name VARCHAR(200);

CREATE OR REPLACE VIEW student_profile AS
    SELECT * FROM student_profiles;

