import { getDatabase } from '@/services/database';
import { ChatMessage, Conversation, PeerUser } from '../types';

interface ConversationRow {
  id: string;
  owner_user_id: string;
  type: string;
  title: string | null;
  avatar_key: string | null;
  avatar_url: string | null;
  last_message_id: string | null;
  last_message_preview: string | null;
  last_message_at: string | null;
  unread_count: number;
  is_muted: number;
  is_pinned: number;
  peer_data: string | null;
  updated_at: string | null;
}

interface MessageRow {
  id: string;
  conversation_id: string;
  sender_id: string;
  sender_data: string | null;
  content: string | null;
  message_type: string;
  media_key: string | null;
  media_url: string | null;
  media_mime_type: string | null;
  media_size_bytes: number | null;
  reply_to_id: string | null;
  reply_to_content: string | null;
  reply_to_sender_name: string | null;
  forwarded_from_message_id: string | null;
  forwarded_from_content: string | null;
  forwarded_from_name: string | null;
  created_at: string;
  edited_at: string | null;
  deleted_at: string | null;
  is_delivered: number;
  is_read: number;
  sync_status: string;
}

function rowToConversation(row: ConversationRow): Conversation {
  let peer: PeerUser | undefined;
  if (row.peer_data) {
    try {
      peer = JSON.parse(row.peer_data);
    } catch {
      // fallback
    }
  }

  return {
    id: row.id,
    type: (row.type as 'direct' | 'group' | 'channel') || 'direct',
    title: row.title || (peer?.full_name || peer?.username || 'Chat'),
    avatar_key: row.avatar_key || undefined,
    avatar_url: row.avatar_url || (peer?.avatar_url || ''),
    last_message_preview: row.last_message_preview || '',
    last_message_at: row.last_message_at || undefined,
    unread_count: Number(row.unread_count) || 0,
    is_muted: Boolean(row.is_muted),
    is_pinned: Boolean(row.is_pinned),
    peer,
  };
}

function rowToMessage(row: MessageRow): ChatMessage {
  let sender: PeerUser | undefined;
  if (row.sender_data) {
    try {
      sender = JSON.parse(row.sender_data);
    } catch {
      // fallback
    }
  }

  return {
    id: row.id,
    conversation_id: row.conversation_id,
    sender_id: row.sender_id,
    sender,
    content: row.content || '',
    message_type: (row.message_type as any) || 'text',
    media_key: row.media_key || undefined,
    media_url: row.media_url || undefined,
    media_mime_type: row.media_mime_type || undefined,
    media_size_bytes: row.media_size_bytes ? Number(row.media_size_bytes) : undefined,
    reply_to_id: row.reply_to_id || undefined,
    reply_to_content: row.reply_to_content || undefined,
    reply_to_sender_name: row.reply_to_sender_name || undefined,
    forwarded_from_message_id: row.forwarded_from_message_id || undefined,
    forwarded_from_content: row.forwarded_from_content || undefined,
    forwarded_from_name: row.forwarded_from_name || undefined,
    is_delivered: Boolean(row.is_delivered),
    is_read: Boolean(row.is_read),
    created_at: row.created_at,
    edited_at: row.edited_at || undefined,
  };
}

export const chatLocalDb = {
  /**
   * Save a list of conversations to SQLite (bulk upsert) scoped to the owning user account.
   */
  async saveConversations(conversations: Conversation[], ownerUserId: string): Promise<void> {
    if (!conversations || conversations.length === 0 || !ownerUserId) return;

    const db = await getDatabase();
    for (const c of conversations) {
      await db.runAsync(
        `INSERT INTO conversations (
          id, owner_user_id, type, title, avatar_key, avatar_url, last_message_id,
          last_message_preview, last_message_at, unread_count, is_muted,
          is_pinned, peer_data, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(owner_user_id, id) DO UPDATE SET
          type = excluded.type,
          title = COALESCE(excluded.title, conversations.title),
          avatar_key = COALESCE(excluded.avatar_key, conversations.avatar_key),
          avatar_url = COALESCE(excluded.avatar_url, conversations.avatar_url),
          last_message_preview = COALESCE(excluded.last_message_preview, conversations.last_message_preview),
          last_message_at = COALESCE(excluded.last_message_at, conversations.last_message_at),
          unread_count = excluded.unread_count,
          is_muted = excluded.is_muted,
          is_pinned = excluded.is_pinned,
          peer_data = COALESCE(excluded.peer_data, conversations.peer_data),
          updated_at = excluded.updated_at;`,
        c.id,
        ownerUserId,
        c.type || 'direct',
        c.title || null,
        c.avatar_key || null,
        c.avatar_url || null,
        null,
        c.last_message_preview || '',
        c.last_message_at || null,
        c.unread_count || 0,
        c.is_muted ? 1 : 0,
        c.is_pinned ? 1 : 0,
        c.peer ? JSON.stringify(c.peer) : null,
        new Date().toISOString()
      );
    }
  },

  /**
   * Get all conversations from SQLite for a specific user account, ordered by most recent message.
   */
  async getConversations(ownerUserId: string): Promise<Conversation[]> {
    if (!ownerUserId) return [];
    const db = await getDatabase();
    const rows = await db.getAllAsync<ConversationRow>(
      `SELECT * FROM conversations
       WHERE owner_user_id = ?
       ORDER BY COALESCE(last_message_at, updated_at, '') DESC;`,
      ownerUserId
    );
    return rows.map(rowToConversation);
  },

  /**
   * Save a single or list of messages to SQLite (bulk upsert).
   * Sequential direct runAsync eliminates transaction collision and NullPointerExceptions.
   */
  async saveMessages(messages: ChatMessage[], syncStatus: 'synced' | 'pending' | 'failed' = 'synced'): Promise<void> {
    if (!messages || messages.length === 0) return;

    const db = await getDatabase();
    for (const m of messages) {
      await db.runAsync(
        `INSERT INTO messages (
          id, conversation_id, sender_id, sender_data, content,
          message_type, media_key, media_url, media_mime_type, media_size_bytes,
          reply_to_id, reply_to_content, reply_to_sender_name,
          forwarded_from_message_id, forwarded_from_content, forwarded_from_name,
          created_at, edited_at, deleted_at, is_delivered, is_read, sync_status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          content = excluded.content,
          message_type = excluded.message_type,
          media_key = COALESCE(excluded.media_key, messages.media_key),
          media_url = COALESCE(excluded.media_url, messages.media_url),
          media_mime_type = COALESCE(excluded.media_mime_type, messages.media_mime_type),
          media_size_bytes = COALESCE(excluded.media_size_bytes, messages.media_size_bytes),
          reply_to_content = COALESCE(excluded.reply_to_content, messages.reply_to_content),
          reply_to_sender_name = COALESCE(excluded.reply_to_sender_name, messages.reply_to_sender_name),
          forwarded_from_content = COALESCE(excluded.forwarded_from_content, messages.forwarded_from_content),
          forwarded_from_name = COALESCE(excluded.forwarded_from_name, messages.forwarded_from_name),
          edited_at = excluded.edited_at,
          is_delivered = excluded.is_delivered,
          is_read = excluded.is_read,
          sync_status = excluded.sync_status;`,
        m.id,
        m.conversation_id,
        m.sender_id,
        m.sender ? JSON.stringify(m.sender) : null,
        m.content || '',
        m.message_type || 'text',
        m.media_key || null,
        m.media_url || null,
        m.media_mime_type || null,
        m.media_size_bytes || null,
        m.reply_to_id || null,
        m.reply_to_content || null,
        m.reply_to_sender_name || null,
        m.forwarded_from_message_id || null,
        m.forwarded_from_content || null,
        m.forwarded_from_name || null,
        m.created_at,
        m.edited_at || null,
        null,
        m.is_delivered ? 1 : 0,
        m.is_read ? 1 : 0,
        syncStatus
      );
    }
  },

  /**
   * Get messages for a conversation ordered by created_at DESC with cursor pagination.
   */
  async getMessages(conversationId: string, limit = 50, before?: string): Promise<ChatMessage[]> {
    const db = await getDatabase();
    let query = `SELECT * FROM messages WHERE conversation_id = ?`;
    const params: (string | number)[] = [conversationId];

    if (before) {
      query += ` AND created_at < ?`;
      params.push(before);
    }

    query += ` ORDER BY created_at DESC LIMIT ?;`;
    params.push(limit);

    const rows = await db.getAllAsync<MessageRow>(query, ...params);
    return rows.map(rowToMessage);
  },

  /**
   * Returns the oldest message timestamp or ID stored locally for a conversation.
   */
  async getOldestMessage(conversationId: string): Promise<ChatMessage | null> {
    const db = await getDatabase();
    const row = await db.getFirstAsync<MessageRow>(
      `SELECT * FROM messages
       WHERE conversation_id = ?
       ORDER BY created_at ASC
       LIMIT 1;`,
      conversationId
    );
    return row ? rowToMessage(row) : null;
  },

  /**
   * Returns the newest message stored locally for a conversation.
   */
  async getNewestMessage(conversationId: string): Promise<ChatMessage | null> {
    const db = await getDatabase();
    const row = await db.getFirstAsync<MessageRow>(
      `SELECT * FROM messages
       WHERE conversation_id = ?
       ORDER BY created_at DESC
       LIMIT 1;`,
      conversationId
    );
    return row ? rowToMessage(row) : null;
  },

  /**
   * Updates preview and timestamp of a conversation in SQLite.
   */
  async updateConversationSnippet(
    conversationId: string,
    preview: string,
    timestamp: string,
    unreadIncrement = 0,
    ownerUserId?: string
  ): Promise<void> {
    const db = await getDatabase();
    let query = `UPDATE conversations
       SET last_message_preview = ?,
           last_message_at = ?,
           unread_count = CASE WHEN ? > 0 THEN unread_count + ? ELSE unread_count END,
           updated_at = ?
       WHERE id = ?`;
    const params: (string | number)[] = [
      preview,
      timestamp,
      unreadIncrement,
      unreadIncrement,
      new Date().toISOString(),
      conversationId,
    ];
    if (ownerUserId) {
      query += ` AND owner_user_id = ?`;
      params.push(ownerUserId);
    }
    query += `;`;
    await db.runAsync(query, ...params);
  },

  /**
   * Mark all unread messages for a conversation as read in SQLite.
   */
  async markConversationRead(conversationId: string, ownerUserId?: string): Promise<void> {
    const db = await getDatabase();
    let query = `UPDATE conversations SET unread_count = 0, updated_at = ? WHERE id = ?`;
    const params: string[] = [new Date().toISOString(), conversationId];
    if (ownerUserId) {
      query += ` AND owner_user_id = ?`;
      params.push(ownerUserId);
    }
    query += `;`;
    await db.runAsync(query, ...params);

    await db.runAsync(
      `UPDATE messages
       SET is_read = 1
       WHERE conversation_id = ? AND is_read = 0;`,
      conversationId
    );
  },

  /**
   * Replace a temporary/optimistic message ID with real server ID upon send confirmation.
   */
  async replaceOptimisticMessage(tempId: string, confirmedMsg: ChatMessage): Promise<void> {
    const db = await getDatabase();
    await db.runAsync(`DELETE FROM messages WHERE id = ?;`, tempId);
    await chatLocalDb.saveMessages([confirmedMsg], 'synced');
  },

  /**
   * Update message content and edited_at timestamp in SQLite.
   */
  async updateMessageContent(id: string, content: string, editedAt?: string): Promise<void> {
    const db = await getDatabase();
    await db.runAsync(
      `UPDATE messages SET content = ?, edited_at = ? WHERE id = ?;`,
      content,
      editedAt || new Date().toISOString(),
      id
    );
  },

  /**
   * Delete a specific message by ID from SQLite.
   */
  async deleteMessage(id: string): Promise<void> {
    const db = await getDatabase();
    await db.runAsync(`DELETE FROM messages WHERE id = ?;`, id);
  },

  /**
   * Delete all orphaned temporary messages for a conversation.
   */
  async cleanOrphanedTempMessages(conversationId: string): Promise<void> {
    const db = await getDatabase();
    await db.runAsync(`DELETE FROM messages WHERE conversation_id = ? AND id LIKE 'temp-%';`, conversationId);
  },

  /**
   * Delete all conversations (and their cascaded messages) for a specific user account.
   * Called on account switch or sign-out so the new account starts with a clean local state.
   */
  async clearConversationsForUser(ownerUserId: string): Promise<void> {
    if (!ownerUserId) return;
    const db = await getDatabase();
    await db.runAsync(
      `DELETE FROM conversations WHERE owner_user_id = ?;`,
      ownerUserId
    );
  },
};
