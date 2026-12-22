-- ============================================================================
-- TEMARICOM — 009 FEEDBACK MODULE
-- ============================================================================
-- Stores user-submitted product feedback from the mobile app.
-- ============================================================================

CREATE TABLE IF NOT EXISTS app_feedback (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    text VARCHAR(2000) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT check_app_feedback_text_not_empty
        CHECK (CHAR_LENGTH(BTRIM(text)) > 0 AND CHAR_LENGTH(text) <= 2000)
);

-- Fast newest-first listing for future admin/product triage
CREATE INDEX IF NOT EXISTS idx_app_feedback_created_at
    ON app_feedback (created_at DESC, id DESC);

-- Lookup feedback submitted by a specific user
CREATE INDEX IF NOT EXISTS idx_app_feedback_user_id
    ON app_feedback (user_id)
    WHERE user_id IS NOT NULL;
