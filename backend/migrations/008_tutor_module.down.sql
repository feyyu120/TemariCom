-- ============================================================
-- TeMARICOM — Tutor Module Down Migration
-- Version: 008
-- ============================================================

DROP TRIGGER IF EXISTS trigger_tutor_rating_update ON tutor_reviews;
DROP FUNCTION IF EXISTS update_tutor_rating_stats();

DROP TABLE IF EXISTS tutor_requests;
DROP TABLE IF EXISTS tutor_reviews;
DROP TABLE IF EXISTS tutors;

