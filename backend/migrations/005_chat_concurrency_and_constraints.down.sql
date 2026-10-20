DROP INDEX IF EXISTS idx_messages_id_conversation;
DROP INDEX IF EXISTS idx_messages_conv_created_id;
DROP INDEX IF EXISTS idx_conversations_direct_key;

ALTER TABLE conversations
    DROP COLUMN IF EXISTS direct_key;

