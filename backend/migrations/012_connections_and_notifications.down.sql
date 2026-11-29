-- 012_connections_and_notifications.down.sql

DROP TABLE IF EXISTS notifications;
DROP TRIGGER IF EXISTS trigger_connections_updated_at ON connections;
DROP TABLE IF EXISTS connections;
