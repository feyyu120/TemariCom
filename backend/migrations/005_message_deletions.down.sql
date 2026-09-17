-- Reverse migration for 005_message_deletions
DROP INDEX IF EXISTS idx_message_deletions_user;
DROP TABLE IF EXISTS message_deletions;
