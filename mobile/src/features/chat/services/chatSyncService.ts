import { queryClient } from '@/services/query';
import { chatLocalDb } from '../database/chatLocalDb';
import { chatApiService, chatQueryKeys, MessagesPage } from './chatApiService';
import { chatWebSocketService } from './chatWebSocketService';
import { ChatMessage, Conversation } from '../types';

/**
 * Active user ID for scoping all SQLite chat operations.
 * Set by ChatUnreadContext when the authenticated user changes.
 */
let currentUserId: string = '';

export const chatSyncService = {
  /**
   * Set the current authenticated user ID.
   * Must be called whenever the active account changes (login, switch account, logout).
   */
  setCurrentUserId(userId: string): void {
    currentUserId = userId;
  },

  getCurrentUserId(): string {
    return currentUserId;
  },

  /**
   * Clear all TanStack Query chat caches.
   * Called on account switch or sign-out so the incoming account starts fresh.
   */
  clearChatCache(): void {
    queryClient.removeQueries({ queryKey: ['chat'] });
  },

  /**
   * 1. Read conversations from SQLite and display immediately
   * 2. Synchronize with server in background
   * 3. Update SQLite and TanStack Query
   */
  async syncConversations(): Promise<Conversation[]> {
    if (!currentUserId) return [];

    // 1. Read SQLite first — only this account's conversations
    try {
      const local = await chatLocalDb.getConversations(currentUserId);
      if (local.length > 0) {
        queryClient.setQueryData<Conversation[]>(chatQueryKeys.conversations(), local);
      }
    } catch (e) {
      if (__DEV__) console.warn('[chatSyncService] Failed to read local conversations:', e);
    }

    // 2. Fetch fresh conversations from backend
    try {
      const remote = await chatApiService.getConversations();
      if (Array.isArray(remote)) {
        // 3. Write to SQLite scoped by this account (resilient)
        if (remote.length > 0) {
          try {
            await chatLocalDb.saveConversations(remote, currentUserId);
          } catch (dbErr) {
            if (__DEV__) console.warn('[chatSyncService] Failed to cache conversations to SQLite:', dbErr);
          }
        }
        // 4. Update TanStack Query
        queryClient.setQueryData<Conversation[]>(chatQueryKeys.conversations(), remote);
        return remote;
      }
    } catch (e) {
      if (__DEV__) console.warn('[chatSyncService] Remote conversations sync error (offline?):', e);
    }

    // Return current local cache if remote fails
    try {
      return await chatLocalDb.getConversations(currentUserId);
    } catch {
      return [];
    }
  },

  /**
   * 1. Read messages for a conversation from SQLite and populate cache immediately
   * 2. Synchronize latest messages with server (gap sync) — skipped for brand-new empty conversations
   * 3. Save new messages to SQLite
   * 4. Update TanStack Query
   *
   * @param conversationLastMessageAt  Pass conversation.last_message_at so we can skip the server
   *   fetch when it is null/undefined (brand-new chat with no history yet).
   * @param forceRefresh  Force fetching latest state from server even if local timestamp matches.
   */
  /**
   * Pre-load recent messages into TanStack Query & SQLite on app launch.
   * Loads from SQLite first (0ms latency, 0 network requests).
   * Only calls server if SQLite is missing messages or behind last_message_at.
   */
  async preloadRecentMessages(conversations: Conversation[], limit = 50): Promise<void> {
    if (!currentUserId || !Array.isArray(conversations) || conversations.length === 0) return;

    // Filter conversations that have valid IDs (skip pending ones)
    const activeConvs = conversations
      .filter((c) => Boolean(c.id && !c.id.startsWith('pending-')))
      .slice(0, 10);

    await Promise.allSettled(
      activeConvs.map((conv) =>
        this.syncConversationMessages(conv.id, limit, conv.last_message_at, false)
      )
    );
  },

  async syncConversationMessages(
    conversationId: string,
    limit = 50,
    conversationLastMessageAt?: string | null,
    forceRefresh = false
  ): Promise<MessagesPage> {
    const queryKey = chatQueryKeys.messages(conversationId, limit);

    // 0. TanStack Query in-memory check (instant return without SQLite or network)
    const existingCache = queryClient.getQueryData<MessagesPage>(queryKey);
    if (!forceRefresh && existingCache && Array.isArray(existingCache.messages) && existingCache.messages.length > 0) {
      if (!conversationLastMessageAt) {
        return existingCache;
      }
      const newestCacheTime = new Date(existingCache.messages[0].created_at).getTime();
      const serverLastTime = new Date(conversationLastMessageAt).getTime();
      if (newestCacheTime >= serverLastTime - 1000) {
        return existingCache;
      }
    }

    // 1. Read local SQLite messages immediately for 0ms initial render
    let localMessages: ChatMessage[] = [];
    try {
      localMessages = await chatLocalDb.getMessages(conversationId, limit);
      if (localMessages.length > 0) {
        queryClient.setQueryData<MessagesPage>(queryKey, (old) => {
          return {
            messages: localMessages,
            has_more: old?.has_more ?? true,
            next_cursor: localMessages[localMessages.length - 1]?.created_at,
          };
        });
      }
    } catch (e) {
      if (__DEV__) console.warn('[chatSyncService] Error reading local messages:', e);
    }

    // 2. Skip server fetch entirely for brand-new conversations that have never had a message.
    //    A conversation with no last_message_at has no history on the server — no point fetching.
    if (!conversationLastMessageAt && localMessages.length === 0) {
      if (__DEV__)
        console.log('[chatSyncService] New empty conversation — skipping server fetch for', conversationId);
      const emptyPage: MessagesPage = { messages: [], has_more: false, next_cursor: undefined };
      queryClient.setQueryData<MessagesPage>(queryKey, emptyPage);
      return emptyPage;
    }

    // 3. Cache Hit Check:
    // If not forcing refresh, and SQLite already has messages and our newest local message is
    // at least as new as the conversation's last_message_at, we already have the latest messages.
    if (!forceRefresh && localMessages.length > 0) {
      if (!conversationLastMessageAt) {
        return {
          messages: localMessages,
          has_more: localMessages.length >= limit,
          next_cursor: localMessages[localMessages.length - 1]?.created_at,
        };
      }

      const newestLocalTime = new Date(localMessages[0].created_at).getTime();
      const serverLastTime = new Date(conversationLastMessageAt).getTime();

      // SQLite is already up-to-date with the latest server state (with 1s clock tolerance)
      if (newestLocalTime >= serverLastTime - 1000) {
        if (__DEV__) {
          console.log('[chatSyncService] SQLite cache is up-to-date for', conversationId, '— skipping server fetch');
        }
        return {
          messages: localMessages,
          has_more: localMessages.length >= limit,
          next_cursor: localMessages[localMessages.length - 1]?.created_at,
        };
      }
    }

    // 4. Fetch latest messages from server (handles offline edits, deletes, and gap sync)
    try {
      const remotePage = await chatApiService.getMessages(conversationId, limit);
      if (remotePage && Array.isArray(remotePage.messages) && remotePage.messages.length > 0) {
        // 5. Persist new & updated messages to SQLite (non-blocking / resilient)
        try {
          await chatLocalDb.saveMessages(remotePage.messages, 'synced');
        } catch (dbErr) {
          if (__DEV__) console.warn('[chatSyncService] Failed to cache messages to SQLite:', dbErr);
        }

        // 6. Merge remote messages with existing local messages without duplicates
        const mergedMap = new Map<string, ChatMessage>();
        // Remote messages first (authoritative server state)
        for (const m of remotePage.messages) {
          mergedMap.set(m.id, m);
        }

        const oldestRemoteTime = remotePage.messages[remotePage.messages.length - 1]?.created_at;
        const oldestRemoteEpoch = oldestRemoteTime ? new Date(oldestRemoteTime).getTime() : 0;

        // Retain pending messages or older messages outside the fetched window
        for (const m of localMessages) {
          if (m.id.startsWith('temp-')) {
            const alreadyInRemote = remotePage.messages.some(
              (rm) => rm.content === m.content && rm.sender_id === m.sender_id
            );
            if (alreadyInRemote) {
              chatLocalDb.deleteMessage(m.id).catch(() => {});
              continue;
            }
            mergedMap.set(m.id, m);
            continue;
          }

          if (mergedMap.has(m.id)) {
            continue;
          }

          const localEpoch = new Date(m.created_at).getTime();
          if (oldestRemoteEpoch > 0 && localEpoch < oldestRemoteEpoch) {
            mergedMap.set(m.id, m);
          } else if (forceRefresh) {
            // It fell within the server window but was omitted from the server response
            // That means it was deleted or hidden while the user was offline!
            chatLocalDb.deleteMessage(m.id).catch(() => {});
          } else {
            mergedMap.set(m.id, m);
          }
        }

        const mergedList = Array.from(mergedMap.values()).sort(
          (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
        );

        const updatedPage: MessagesPage = {
          messages: mergedList,
          has_more: remotePage.has_more,
          next_cursor: remotePage.next_cursor || mergedList[mergedList.length - 1]?.created_at,
        };

        // 7. Update TanStack Query
        queryClient.setQueryData<MessagesPage>(queryKey, updatedPage);
        return updatedPage;
      }
    } catch (e) {
      if (__DEV__) console.warn('[chatSyncService] Remote message sync failed (offline?):', e);
    }

    return {
      messages: localMessages,
      has_more: localMessages.length >= limit,
      next_cursor: localMessages[localMessages.length - 1]?.created_at,
    };
  },

  /**
   * Smart cursor pagination: checks SQLite before querying PostgreSQL
   */
  async loadOlderMessages(
    conversationId: string,
    beforeTimestamp: string,
    limit = 50
  ): Promise<ChatMessage[]> {
    // 1. Check if SQLite already has messages before this timestamp
    try {
      const localOlder = await chatLocalDb.getMessages(conversationId, limit, beforeTimestamp);
      if (localOlder.length > 0) {
        return localOlder;
      }
    } catch (e) {
      if (__DEV__) console.warn('[chatSyncService] SQLite older messages lookup error:', e);
    }

    // 2. Fetch from server since SQLite doesn't have older messages
    try {
      const remotePage = await chatApiService.getMessages(conversationId, limit, beforeTimestamp);
      if (remotePage && remotePage.messages.length > 0) {
        await chatLocalDb.saveMessages(remotePage.messages, 'synced');
        return remotePage.messages;
      }
    } catch (e) {
      if (__DEV__) console.warn('[chatSyncService] Server older messages fetch failed:', e);
    }

    return [];
  },

  /**
   * Process and persist incoming real-time WebSocket message
   */
  async handleIncomingWSMessage(message: ChatMessage, isCurrentlyOpenChat: boolean): Promise<void> {
    if (!message || !message.conversation_id) return;

    // 1. Persist to SQLite
    try {
      await chatLocalDb.saveMessages([message], 'synced');
      await chatLocalDb.updateConversationSnippet(
        message.conversation_id,
        message.content || (message.media_key ? '📷 Photo' : ''),
        message.created_at,
        isCurrentlyOpenChat ? 0 : 1,
        currentUserId
      );
    } catch (e) {
      if (__DEV__) console.warn('[chatSyncService] Failed to save WS message to SQLite:', e);
    }

    // 2. Update TanStack Query messages cache
    const messagesQueryKey = chatQueryKeys.messages(message.conversation_id, 50);
    queryClient.setQueryData<MessagesPage>(messagesQueryKey, (old) => {
      if (!old) return { messages: [message], has_more: false };
      if (old.messages.some((m) => m.id === message.id)) return old;

      const tempIndex = old.messages.findIndex(
        (m) =>
          m.id.startsWith('temp-') &&
          (m.content === message.content || m.sender_id === message.sender_id)
      );
      if (tempIndex !== -1) {
        const updated = [...old.messages];
        updated[tempIndex] = message;
        return { ...old, messages: updated };
      }

      return {
        ...old,
        messages: [message, ...old.messages],
      };
    });

    // 3. Update TanStack Query conversations cache
    queryClient.setQueryData<Conversation[]>(chatQueryKeys.conversations(), (prev) => {
      const list = Array.isArray(prev) ? prev : [];
      const index = list.findIndex((c) => c.id === message.conversation_id);
      if (index === -1) {
        queryClient.invalidateQueries({ queryKey: chatQueryKeys.conversations() });
        return list;
      }

      const target = list[index];
      const updated: Conversation = {
        ...target,
        last_message_preview: message.content || (message.media_key ? '📷 Photo' : ''),
        last_message_at: message.created_at,
        unread_count: isCurrentlyOpenChat ? 0 : (target.unread_count || 0) + 1,
      };

      const rest = list.filter((_, i) => i !== index);
      return [updated, ...rest];
    });
  },

  /**
   * Process and persist outgoing optimistic message
   */
  async handleOutgoingOptimisticMessage(message: ChatMessage): Promise<void> {
    // 1. Persist pending message to SQLite
    try {
      await chatLocalDb.saveMessages([message], 'pending');
      await chatLocalDb.updateConversationSnippet(
        message.conversation_id,
        message.content || '📷 Photo',
        message.created_at,
        0,
        currentUserId
      );
    } catch (e) {
      if (__DEV__) console.warn('[chatSyncService] Failed to save optimistic message to SQLite:', e);
    }

    // 2. Update TanStack Query messages cache
    const messagesQueryKey = chatQueryKeys.messages(message.conversation_id, 50);
    queryClient.setQueryData<MessagesPage>(messagesQueryKey, (old) => {
      if (!old) return { messages: [message], has_more: false };
      const filtered = old.messages.filter((m) => m.id !== message.id);
      return {
        ...old,
        messages: [message, ...filtered],
      };
    });

    // 3. Update TanStack Query conversations preview
    queryClient.setQueryData<Conversation[]>(chatQueryKeys.conversations(), (prev) => {
      const list = Array.isArray(prev) ? prev : [];
      const index = list.findIndex((c) => c.id === message.conversation_id);
      if (index === -1) return list;

      const target = list[index];
      const updated: Conversation = {
        ...target,
        last_message_preview: message.content || '📷 Photo',
        last_message_at: message.created_at,
      };

      const rest = list.filter((_, i) => i !== index);
      return [updated, ...rest];
    });
  },

  /**
   * Mark conversation as read in SQLite and update TanStack Query cache
   */
  async markConversationRead(conversationId: string): Promise<void> {
    // 1. Immediately update TanStack Query cache for 0ms UI reaction
    queryClient.setQueryData<Conversation[]>(chatQueryKeys.conversations(), (prev) => {
      const list = Array.isArray(prev) ? prev : [];
      return list.map((c) => (c.id === conversationId ? { ...c, unread_count: 0 } : c));
    });

    // 2. Persist read status to local SQLite
    try {
      await chatLocalDb.markConversationRead(conversationId, currentUserId);
    } catch (e) {
      if (__DEV__) console.warn('[chatSyncService] Failed to mark read in SQLite:', e);
    }
  },
};
