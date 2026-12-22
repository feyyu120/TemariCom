import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/features/auth';
import { useInAppToast } from '@/context';
import { chatApiService, chatQueryKeys } from '../services/chatApiService';
import { chatLocalDb } from '../database/chatLocalDb';
import { chatSyncService } from '../services/chatSyncService';
import { chatWebSocketService } from '../services/chatWebSocketService';
import { ChatMessage, Conversation, WSReadPayload } from '../types';

interface ChatUnreadContextValue {
  unreadCount: number;
  conversations: Conversation[];
  activeConversationId: string | null;
  setActiveConversationId: (conversationId: string | null) => void;
  markConversationRead: (conversationId: string) => void;
  updateConversationPreview: (conversationId: string, preview: string, timestamp: string) => void;
  refreshConversations: () => Promise<any>;
}

const ChatUnreadContext = createContext<ChatUnreadContextValue | null>(null);

export function ChatUnreadProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();
  const { isAuthenticated, isLoading: isAuthLoading, user } = useAuth();
  const { showChatToast } = useInAppToast();
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const activeConversationIdRef = useRef<string | null>(null);
  const conversationsRef = useRef<Conversation[]>([]);

  const handleSetActiveConversationId = useCallback((id: string | null) => {
    activeConversationIdRef.current = id;
    setActiveConversationId(id);
  }, []);

  // ── Account switch / logout effect ──────────────────────────────────────────
  // Whenever the active user changes (login, switchAccount, signOut), we must:
  // 1. Tell chatSyncService the new userId so all SQLite reads/writes are scoped correctly
  // 2. Clear the TanStack Query chat cache so the old account's conversations don't show
  // 3. Disconnect WebSocket (it reconnects below once isAuthenticated is true again)
  const prevUserIdRef = useRef<string | null>(null);

  useEffect(() => {
    const newUserId = user?.id ?? '';

    if (prevUserIdRef.current !== newUserId) {
      // Only clear if AuthContext hasn't already switched chatSyncService to newUserId
      if (prevUserIdRef.current !== null && chatSyncService.getCurrentUserId() !== newUserId) {
        chatSyncService.clearChatCache();
        chatWebSocketService.disconnect();
        if (__DEV__)
          console.log('[ChatUnreadContext] Account changed → chat cache cleared:', prevUserIdRef.current, '→', newUserId);
      }

      if (chatSyncService.getCurrentUserId() !== newUserId) {
        chatSyncService.setCurrentUserId(newUserId);
      }
      prevUserIdRef.current = newUserId;
    }
  }, [user?.id]);

  // Unified conversations query:
  // 1. Reads SQLite first for 0ms instant display (scoped to this user)
  // 2. Automatically requests /api/v1/chat/conversations on app launch when authenticated
  // 3. Persists remote conversations to SQLite and updates TanStack Query & unread badge
  const { data: conversations = [] } = useQuery({
    queryKey: chatQueryKeys.conversations(),
    queryFn: () => chatSyncService.syncConversations(),
    enabled: isAuthenticated && !isAuthLoading && Boolean(user?.id),
    staleTime: 5 * 60 * 1000,
    gcTime: 10 * 60 * 1000,
    refetchOnMount: false,
  });

  useEffect(() => {
    conversationsRef.current = conversations;

    if (isAuthenticated && user?.id && Array.isArray(conversations) && conversations.length > 0) {
      // Pre-warm messages into TanStack Query & SQLite on app open (0ms UI latency)
      chatSyncService.preloadRecentMessages(conversations);
    }
  }, [conversations, isAuthenticated, user?.id]);

  useEffect(() => {
    if (!isAuthenticated || !user?.id) {
      chatWebSocketService.disconnect();
      return;
    }

    chatWebSocketService.connect();

    // 1. Listen for new incoming messages across the app
    const unsubscribeMsg = chatWebSocketService.on('chat:new_message', (message: ChatMessage) => {
      if (!message?.conversation_id) return;

      const isCurrentlyOpenChat = activeConversationIdRef.current === message.conversation_id;

      if (isCurrentlyOpenChat) {
        chatWebSocketService.sendReadReceipt(message.conversation_id);
        chatApiService.markAsRead(message.conversation_id).catch(() => {});
      } else {
        // Show in-app toast popup when user is anywhere else in the app
        const conv = conversationsRef.current.find((c) => c.id === message.conversation_id);
        const title =
          message.sender?.full_name ||
          message.sender?.username ||
          conv?.title ||
          conv?.peer?.full_name ||
          conv?.peer?.username ||
          'New Message';
        const avatarUrl =
          message.sender?.avatar_url || conv?.avatar_url || conv?.peer?.avatar_url;
        const preview =
          message.content || (message.media_key ? '📷 Photo' : 'Sent an attachment');

        showChatToast({
          conversationId: message.conversation_id,
          senderName: title,
          message: preview,
          avatarUrl,
        });
      }

      // Persist to SQLite and update TanStack Query cache via chatSyncService
      chatSyncService.handleIncomingWSMessage(message, isCurrentlyOpenChat);
    });

    // 2. Listen for read receipts across the app
    const unsubscribeRead = chatWebSocketService.on('chat:read', (payload: WSReadPayload) => {
      if (!payload?.conversation_id) return;

      chatLocalDb.markConversationRead(payload.conversation_id).catch(() => {});
      queryClient.setQueryData<Conversation[]>(chatQueryKeys.conversations(), (prev) => {
        const list = Array.isArray(prev) ? prev : [];
        return list.map((c) =>
          c.id === payload.conversation_id ? { ...c, unread_count: 0 } : c
        );
      });
    });

    let prevAppState = AppState.currentState;
    const appStateSub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'background' && prevAppState !== 'background') {
        chatWebSocketService.disconnect();
      } else if (prevAppState !== 'active' && nextState === 'active') {
        chatWebSocketService.connect();
        void chatSyncService.syncConversations();
      }
      prevAppState = nextState;
    });

    return () => {
      unsubscribeMsg();
      unsubscribeRead();
      appStateSub.remove();
    };
  }, [isAuthenticated, user?.id]);

  const markConversationRead = useCallback(
    (conversationId: string) => {
      chatSyncService.markConversationRead(conversationId);
      chatApiService.markAsRead(conversationId).catch(() => {});
      chatWebSocketService.sendReadReceipt(conversationId);
    },
    []
  );

  const updateConversationPreview = useCallback(
    (conversationId: string, preview: string, timestamp: string) => {
      chatLocalDb.updateConversationSnippet(conversationId, preview, timestamp, 0).catch(() => {});
      queryClient.setQueryData<Conversation[]>(chatQueryKeys.conversations(), (prev) => {
        const list = Array.isArray(prev) ? prev : [];
        const index = list.findIndex((c) => c.id === conversationId);
        if (index === -1) return list;

        const target = list[index];
        const updated: Conversation = {
          ...target,
          last_message_preview: preview,
          last_message_at: timestamp,
        };

        const rest = list.filter((_, i) => i !== index);
        return [updated, ...rest];
      });
    },
    [queryClient]
  );

  const unreadCount = useMemo(() => {
    if (!Array.isArray(conversations)) return 0;
    return conversations.reduce(
      (total, conversation) => total + (conversation.unread_count || 0),
      0
    );
  }, [conversations]);

  const refreshConversations = useCallback(() => {
    return chatSyncService.syncConversations();
  }, []);

  const value = useMemo(
    () => ({
      unreadCount,
      conversations,
      activeConversationId,
      setActiveConversationId: handleSetActiveConversationId,
      markConversationRead,
      updateConversationPreview,
      refreshConversations,
    }),
    [
      unreadCount,
      conversations,
      activeConversationId,
      handleSetActiveConversationId,
      markConversationRead,
      updateConversationPreview,
      refreshConversations,
    ]
  );

  return <ChatUnreadContext.Provider value={value}>{children}</ChatUnreadContext.Provider>;
}

export function useChatUnread(): ChatUnreadContextValue {
  const context = useContext(ChatUnreadContext);
  if (!context) {
    throw new Error('useChatUnread must be used within ChatUnreadProvider');
  }
  return context;
}
