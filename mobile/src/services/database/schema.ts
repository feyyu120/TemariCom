/**
 * SQLite Schema definitions for TemariCom Mobile
 * Designed to support chat, posts, profiles, and future offline-first modules.
 */

export const CREATE_CONVERSATIONS_TABLE = `
  CREATE TABLE IF NOT EXISTS conversations (
    id TEXT NOT NULL,
    owner_user_id TEXT NOT NULL DEFAULT '',
    type TEXT NOT NULL,
    title TEXT,
    avatar_key TEXT,
    avatar_url TEXT,
    last_message_id TEXT,
    last_message_preview TEXT,
    last_message_at TEXT,
    unread_count INTEGER DEFAULT 0,
    is_muted INTEGER DEFAULT 0,
    is_pinned INTEGER DEFAULT 0,
    peer_data TEXT,
    updated_at TEXT,
    PRIMARY KEY (owner_user_id, id)
  );
`;

export const CREATE_MESSAGES_TABLE = `
  CREATE TABLE IF NOT EXISTS messages (
    id TEXT PRIMARY KEY NOT NULL,
    conversation_id TEXT NOT NULL,
    sender_id TEXT NOT NULL,
    sender_data TEXT,
    content TEXT,
    message_type TEXT NOT NULL DEFAULT 'text',
    media_key TEXT,
    media_url TEXT,
    media_mime_type TEXT,
    media_size_bytes INTEGER,
    reply_to_id TEXT,
    reply_to_content TEXT,
    reply_to_sender_name TEXT,
    forwarded_from_message_id TEXT,
    forwarded_from_content TEXT,
    forwarded_from_name TEXT,
    created_at TEXT NOT NULL,
    edited_at TEXT,
    deleted_at TEXT,
    is_delivered INTEGER DEFAULT 0,
    is_read INTEGER DEFAULT 0,
    sync_status TEXT NOT NULL DEFAULT 'synced'
  );
`;

export const CREATE_CHAT_INDEXES = `
  CREATE INDEX IF NOT EXISTS idx_messages_conversation_created
  ON messages(conversation_id, created_at DESC);

  CREATE INDEX IF NOT EXISTS idx_messages_sync_status
  ON messages(sync_status);

  CREATE INDEX IF NOT EXISTS idx_conversations_last_message
  ON conversations(last_message_at DESC);

  CREATE INDEX IF NOT EXISTS idx_conversations_owner
  ON conversations(owner_user_id);
`;

export const CREATE_CHAT_TABLES = `
  ${CREATE_CONVERSATIONS_TABLE}
  ${CREATE_MESSAGES_TABLE}
  ${CREATE_CHAT_INDEXES}
`;
