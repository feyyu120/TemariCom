import { useCallback, useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/features/auth';
import { chatApiService, chatQueryKeys } from '../services/chatApiService';
import { chatSyncService } from '../services/chatSyncService';
import { chatWebSocketService } from '../services/chatWebSocketService';
import { ChatMessage, Conversation, WSTypingPayload } from '../types';

export function useConversations() {
  const queryClient = useQueryClient();
  const { isAuthenticated, isLoading: isAuthLoading, user } = useAuth();
  const [typingUsers, setTypingUsers] = useState<Record<string, string>>({}); // convID -> typing username

  const {
    data: conversations = [],
    isLoading,
    isRefetching,
    error: queryError,
  } = useQuery({
    queryKey: chatQueryKeys.conversations(),
    queryFn: () => chatSyncService.syncConversations(),
    enabled: isAuthenticated && !isAuthLoading && Boolean(user?.id),
    staleTime: 5 * 60 * 1000,
    gcTime: 10 * 60 * 1000,
    refetchOnMount: false,
  });

  // Real-time WebSocket lifecycle (typing indicators)
  useEffect(() => {
    if (!isAuthenticated) return;

    // Listen for typing events
    const unsubscribeTyping = chatWebSocketService.on('chat:typing', (payload: WSTypingPayload) => {
      if (!payload || !payload.conversation_id) return;

      setTypingUsers((prev) => {
        if (payload.is_typing) {
          return { ...prev, [payload.conversation_id]: payload.username };
        } else {
          const next = { ...prev };
          delete next[payload.conversation_id];
          return next;
        }
      });
    });

    return () => {
      unsubscribeTyping();
    };
  }, [isAuthenticated]);

  const refresh = useCallback(() => {
    return chatSyncService.syncConversations();
  }, []);

  const markConversationReadLocally = useCallback(
    (conversationId: string) => {
      chatSyncService.markConversationRead(conversationId);
    },
    []
  );

  const updateConversationPreview = useCallback(
    (conversationId: string, preview: string, timestamp: string) => {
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

  const totalUnreadCount = useMemo(() => {
    if (!Array.isArray(conversations)) return 0;
    return conversations.reduce((acc, c) => acc + (c.unread_count || 0), 0);
  }, [conversations]);

  return {
    conversations,
    isLoading: isLoading && conversations.length === 0,
    isRefreshing: isRefetching,
    error: (queryError as any)?.message || null,
    refresh,
    markConversationReadLocally,
    updateConversationPreview,
    typingUsers,
    totalUnreadCount,
  };
}
