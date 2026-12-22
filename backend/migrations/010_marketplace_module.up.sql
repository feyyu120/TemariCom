-- ============================================================================
-- TEMARICOM — 010 MARKETPLACE MODULE (UP)
-- ============================================================================
-- Student marketplace listings with required product photo, title, location,
-- price, and contact phone number.
-- ============================================================================

CREATE TABLE IF NOT EXISTS marketplace_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    user_id UUID NOT NULL
        REFERENCES users(id)
        ON DELETE CASCADE,

    title VARCHAR(150) NOT NULL,
    price NUMERIC(12, 2) NOT NULL,
    currency VARCHAR(10) NOT NULL DEFAULT 'ETB',
    location VARCHAR(255) NOT NULL,
    phone VARCHAR(30) NOT NULL,
    image_key VARCHAR(500) NOT NULL,

    status VARCHAR(20) NOT NULL DEFAULT 'active',

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT check_marketplace_title_not_empty
        CHECK (CHAR_LENGTH(BTRIM(title)) >= 2),

    CONSTRAINT check_marketplace_location_not_empty
        CHECK (CHAR_LENGTH(BTRIM(location)) >= 2),

    CONSTRAINT check_marketplace_phone_valid
        CHECK (BTRIM(phone) ~ '^\+?[0-9\s\-()]{7,20}$'),

    CONSTRAINT check_marketplace_price_non_negative
        CHECK (price >= 0),

    CONSTRAINT check_marketplace_image_key_not_empty
        CHECK (CHAR_LENGTH(BTRIM(image_key)) > 0),

    CONSTRAINT check_marketplace_status_valid
        CHECK (status IN ('active', 'sold', 'closed'))
);

-- Feed listing ordered newest first per status
CREATE INDEX IF NOT EXISTS idx_marketplace_items_feed
    ON marketplace_items (status, created_at DESC, id DESC);

-- User's own listings
CREATE INDEX IF NOT EXISTS idx_marketplace_items_user_id
    ON marketplace_items (user_id, created_at DESC, id DESC);

-- Automatic updated_at trigger (reuses update_updated_at_column from 001_auth_module)
DROP TRIGGER IF EXISTS trigger_marketplace_items_updated_at ON marketplace_items;
CREATE TRIGGER trigger_marketplace_items_updated_at
    BEFORE UPDATE ON marketplace_items
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();
