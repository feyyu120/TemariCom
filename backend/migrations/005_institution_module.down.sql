-- ============================================================================
-- TEMARICOM - INSTITUTION & DEPARTMENT MODULE DATABASE MIGRATION (DOWN)
-- ============================================================================

DROP TRIGGER IF EXISTS trigger_departments_updated_at ON departments;
DROP TRIGGER IF EXISTS trigger_institutions_updated_at ON institutions;

DROP TABLE IF EXISTS departments CASCADE;
DROP TABLE IF EXISTS institutions CASCADE;

