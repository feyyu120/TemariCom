-- Migration: Ensure student_profiles.study_level is nullable to support partial profile updates and avatar uploads
ALTER TABLE student_profiles 
    ALTER COLUMN study_level DROP NOT NULL;

