-- ============================================================================
-- TEMARICOM — 010 MARKETPLACE MODULE (DOWN)
-- ============================================================================

DROP TRIGGER IF EXISTS trigger_marketplace_items_updated_at ON marketplace_items;
DROP INDEX IF EXISTS idx_marketplace_items_user_id;
DROP INDEX IF EXISTS idx_marketplace_items_feed;
DROP TABLE IF EXISTS marketplace_items CASCADE;
