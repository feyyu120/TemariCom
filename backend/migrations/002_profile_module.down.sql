-- ============================================================================
-- TEMARICOM — 002 PROFILE MODULE (DOWN)
-- ============================================================================

DROP TRIGGER IF EXISTS trigger_connections_updated_at ON connections;
DROP INDEX IF EXISTS idx_connections_accepted_recipient;
DROP INDEX IF EXISTS idx_connections_accepted_requester;
DROP INDEX IF EXISTS idx_connections_requester_status;
DROP INDEX IF EXISTS idx_connections_recipient_status;
DROP INDEX IF EXISTS idx_connections_pair_unique;
DROP TABLE IF EXISTS connections CASCADE;

DROP VIEW IF EXISTS student_profile CASCADE;

DROP TRIGGER IF EXISTS trigger_student_profiles_updated_at ON student_profiles;

DROP INDEX IF EXISTS idx_student_profiles_created_at;
DROP INDEX IF EXISTS idx_student_profiles_study_level;
DROP INDEX IF EXISTS idx_student_profiles_institution_department;
DROP INDEX IF EXISTS idx_student_profiles_institution_id;

DROP TABLE IF EXISTS student_profiles CASCADE;

