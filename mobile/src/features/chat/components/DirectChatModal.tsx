import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  SafeAreaView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/theme';
import { ChatMessagesSkeleton } from '@/components';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { chatApiService, chatQueryKeys, MessagesPage } from '../services/chatApiService';
import { chatLocalDb } from '../database/chatLocalDb';
import { chatSyncService } from '../services/chatSyncService';
import { chatWebSocketService } from '../services/chatWebSocketService';
import { ChatMessage, Conversation } from '../types';
import { formatChatTimestamp, formatMessageTime, getInitials } from '../utils/chatUtils';

interface DirectChatModalProps {
  isVisible: boolean;
  conversation: Conversation | null;
  onClose: () => void;
  onMessageSent?: (conversationId: string, preview: string, timestamp: string) => void;
  onConversationRead?: (conversationId: string) => void;
}

export const DirectChatModal: React.FC<DirectChatModalProps> = ({
  isVisible,
  conversation,
  onClose,
  onMessageSent,
  onConversationRead,
}) => {
  const { isDark } = useTheme();
  const queryClient = useQueryClient();
  const [inputText, setInputText] = useState<string>('');
  const [isSending, setIsSending] = useState<boolean>(false);
  const [isLoadingOlder, setIsLoadingOlder] = useState<boolean>(false);
  const [isPeerTyping, setIsPeerTyping] = useState<boolean>(false);
  const flatListRef = useRef<FlatList>(null);
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingOptimisticIdRef = useRef<string | null>(null);
  const readSentRef = useRef<string | null>(null);
  const conversationId = conversation?.id;

  const messagesQueryKey = conversationId
    ? chatQueryKeys.messages(conversationId, 50)
    : (['chat', 'messages', 'disabled'] as const);

  const messagesQuery = useQuery({
    queryKey: messagesQueryKey,
    // Pass last_message_at: if null/undefined → brand-new chat → service skips server fetch entirely
    queryFn: () =>
      chatSyncService.syncConversationMessages(conversationId!, 50, conversation?.last_message_at),
    enabled: isVisible && Boolean(conversationId),
    staleTime: 5 * 60 * 1000,
    gcTime: 10 * 60 * 1000,
    // Prevent TanStack from auto-refetching on focus/remount — sync service handles freshness
    refetchOnWindowFocus: false,
    refetchOnMount: false,
  });

  const messages: ChatMessage[] = useMemo(() => {
    return messagesQuery.data?.messages || [];
  }, [messagesQuery.data?.messages]);

  const title = conversation?.peer?.full_name || conversation?.title || conversation?.peer?.username || 'Chat';
  const avatarUrl = conversation?.peer?.avatar_url || conversation?.avatar_url;
  const isOnline = conversation?.peer?.is_online;

  // Mark the conversation read only ONCE and ONLY if there are unread messages
  useEffect(() => {
    if (isVisible && conversationId) {
      const unread = conversation?.unread_count ?? 0;
      if (unread > 0 && readSentRef.current !== conversationId) {
        readSentRef.current = conversationId;
        onConversationRead?.(conversationId);
      }
    } else if (!isVisible) {
      readSentRef.current = null;
      setInputText('');
    }
  }, [isVisible, conversationId, conversation?.unread_count, onConversationRead]);

  // Real-time WebSocket subscriptions for this conversation
  useEffect(() => {
    if (!isVisible || !conversationId) return;

    // 1. New message
    const unsubNewMsg = chatWebSocketService.on('chat:new_message', (msg: ChatMessage) => {
      if (msg?.conversation_id === conversationId) {
        queryClient.setQueryData<MessagesPage>(messagesQueryKey, (old) => {
          if (!old) return { messages: [msg], has_more: false };
          if (old.messages.some((m) => m.id === msg.id)) return old;
          return {
            ...old,
            messages: [msg, ...old.messages],
          };
        });
        chatWebSocketService.sendReadReceipt(conversationId);
      }
    });

    // 2. Typing indicator
    const unsubTyping = chatWebSocketService.on('chat:typing', (payload: any) => {
      if (payload?.conversation_id === conversationId) {
        setIsPeerTyping(Boolean(payload.is_typing));
      }
    });

    // 3. WS error rollback
    const unsubError = chatWebSocketService.on('chat:error', () => {
      const pendingId = pendingOptimisticIdRef.current;
      if (!pendingId) return;
      queryClient.setQueryData<MessagesPage>(messagesQueryKey, (old) => {
        if (!old) return { messages: [], has_more: false };
        return {
          ...old,
          messages: old.messages.filter((m) => m.id !== pendingId),
        };
      });
      pendingOptimisticIdRef.current = null;
      setIsSending(false);
    });

    return () => {
      unsubNewMsg();
      unsubTyping();
      unsubError();
    };
  }, [isVisible, conversationId, messagesQueryKey, queryClient]);

  const handleTextChange = (text: string) => {
    setInputText(text);
    if (!conversation?.id) return;

    chatWebSocketService.sendTyping(conversation.id, text.trim().length > 0);

    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
    }
    typingTimeoutRef.current = setTimeout(() => {
      chatWebSocketService.sendTyping(conversation.id, false);
    }, 2000);
  };

  const handleSendMessage = async () => {
    const trimmed = inputText.trim();
    if (!trimmed || !conversation?.id || isSending) return;

    setIsSending(true);
    setInputText('');

    chatWebSocketService.sendTyping(conversation.id, false);

    // Optimistic message
    const optimisticMsg: ChatMessage = {
      id: `temp-${Date.now()}`,
      conversation_id: conversation.id,
      sender_id: 'me',
      content: trimmed,
      message_type: 'text',
      created_at: new Date().toISOString(),
      is_delivered: false,
      is_read: false,
    };

    // Persist pending to SQLite & update TanStack Query
    await chatSyncService.handleOutgoingOptimisticMessage(optimisticMsg);
    pendingOptimisticIdRef.current = optimisticMsg.id;
    onMessageSent?.(conversation.id, trimmed, optimisticMsg.created_at);

    try {
      // 1. Attempt WebSocket send
      const sentWS = chatWebSocketService.send('chat:send_message', conversation.id, {
        content: trimmed,
        message_type: 'text',
      });

      // 2. Fallback to REST if socket is not open
      if (!sentWS) {
        const serverMsg = await chatApiService.sendMessage(conversation.id, trimmed);
        try {
          await chatLocalDb.replaceOptimisticMessage(optimisticMsg.id, serverMsg);
        } catch (dbErr) {
          if (__DEV__) console.warn('[DirectChatModal] Local message cache update error:', dbErr);
        }
        queryClient.setQueryData<MessagesPage>(messagesQueryKey, (old) => {
          if (!old) return { messages: [serverMsg], has_more: false };
          return {
            ...old,
            messages: old.messages.map((m) =>
              m.id === optimisticMsg.id ? serverMsg : m
            ),
          };
        });
        pendingOptimisticIdRef.current = null;
      }
    } catch (err) {
      console.warn('[DirectChatModal] Failed to send message:', err);
      queryClient.setQueryData<MessagesPage>(messagesQueryKey, (old) => {
        if (!old) return { messages: [], has_more: false };
        return {
          ...old,
          messages: old.messages.filter((m) => m.id !== optimisticMsg.id),
        };
      });
      pendingOptimisticIdRef.current = null;
    } finally {
      setIsSending(false);
    }
  };

  /**
   * Smart cursor pagination: query SQLite first; only hit PostgreSQL if SQLite ran out.
   * Guarded by has_more so an empty or fully-loaded chat never fires extra requests.
   */
  const handleLoadOlder = useCallback(async () => {
    // Exit early if: already loading, no conversation, no messages yet, or server said no more
    if (isLoadingOlder || !conversationId || messages.length === 0) return;
    if (messagesQuery.data?.has_more === false) return; // nothing older to fetch
    const oldest = messages[messages.length - 1];
    if (!oldest?.created_at) return;

    setIsLoadingOlder(true);
    try {
      const older = await chatSyncService.loadOlderMessages(conversationId, oldest.created_at, 30);
      queryClient.setQueryData<MessagesPage>(messagesQueryKey, (old) => {
        if (!old) return { messages: older, has_more: older.length >= 30 };
        const existingIds = new Set(old.messages.map((m) => m.id));
        const newOlder = older.filter((m) => !existingIds.has(m.id));
        return {
          ...old,
          messages: [...old.messages, ...newOlder],
          // If server/SQLite returned fewer than 30 items, we've hit the beginning
          has_more: older.length >= 30,
        };
      });
    } finally {
      setIsLoadingOlder(false);
    }
  }, [isLoadingOlder, conversationId, messages, messagesQuery.data?.has_more, messagesQueryKey, queryClient]);

  if (!conversation) return null;

  return (
    <Modal
      visible={isVisible}
      onRequestClose={onClose}
      animationType="slide"
    >
      <SafeAreaView className="flex-1 bg-background-light dark:bg-background">
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          className="flex-1"
        >
          {/* Header */}
          <View className="flex-row items-center justify-between px-4 py-3 border-b border-gray-100 dark:border-[#1E2026] bg-background-light dark:bg-background">
            <View className="flex-row items-center flex-1">
              <TouchableOpacity
                onPress={onClose}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                className="w-9 h-9 rounded-full items-center justify-center mr-2 active:bg-gray-100 dark:active:bg-gray-800"
              >
                <Ionicons
                  name="chevron-back"
                  size={24}
                  color={isDark ? '#F2F3F5' : '#17191D'}
                />
              </TouchableOpacity>

              {/* Avatar */}
              <View className="relative mr-3">
                <View className="w-10 h-10 rounded-full overflow-hidden bg-gray-200 dark:bg-gray-800 items-center justify-center">
                  {avatarUrl ? (
                    <Image source={{ uri: avatarUrl }} className="w-full h-full" resizeMode="cover" />
                  ) : (
                    <Text className="text-sm font-bold text-gray-700 dark:text-gray-200">
                      {getInitials(title)}
                    </Text>
                  )}
                </View>
                {isOnline ? (
                  <View className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-emerald-500 border-2 border-background-light dark:border-background" />
                ) : null}
              </View>

              {/* Title & Status */}
              <View className="flex-1">
                <Text
                  numberOfLines={1}
                  className="text-base font-bold text-textPrimary-light dark:text-textPrimary"
                >
                  {title}
                </Text>
                <Text className="text-xs text-textSecondary-light dark:text-textSecondary">
                  {isPeerTyping ? (
                    <Text className="text-emerald-500 font-medium">Typing...</Text>
                  ) : isOnline ? (
                    'Active now'
                  ) : (
                    'Offline'
                  )}
                </Text>
              </View>
            </View>

            <TouchableOpacity className="w-9 h-9 rounded-full items-center justify-center active:bg-gray-100 dark:active:bg-gray-800">
              <Ionicons name="call-outline" size={20} color={isDark ? '#E5E7EB' : '#1F2937'} />
            </TouchableOpacity>
          </View>

          {/* Message List */}
          {messagesQuery.isPending && messages.length === 0 ? (
            <ChatMessagesSkeleton />
          ) : (
            <FlatList
              ref={flatListRef}
              data={messages}
              inverted
              keyExtractor={(item) => item.id}
              contentContainerStyle={{ paddingHorizontal: 16, paddingVertical: 12 }}
              onEndReached={messagesQuery.data?.has_more ? handleLoadOlder : undefined}
              onEndReachedThreshold={0.3}
              ListFooterComponent={
                isLoadingOlder ? (
                  <ActivityIndicator size="small" color="#8A8F9B" style={{ marginVertical: 8 }} />
                ) : null
              }
              renderItem={({ item }) => {
                const isMine = item.sender_id === 'me' || (conversation.peer && item.sender_id !== conversation.peer.id);

                return (
                  <View
                    className={`my-1.5 max-w-[80%] rounded-2xl px-4 py-2.5 ${
                      isMine
                        ? 'self-end bg-primary rounded-br-xs'
                        : 'self-start bg-gray-100 dark:bg-[#1E2026] rounded-bl-xs'
                    }`}
                  >
                    <Text
                      className={`text-sm ${
                        isMine ? 'text-white' : 'text-textPrimary-light dark:text-textPrimary'
                      }`}
                    >
                      {item.content}
                    </Text>

                    <Text
                      className={`text-[10px] mt-1 ${
                        isMine ? 'text-white/70 self-end' : 'text-textSecondary-light dark:text-textSecondary'
                      }`}
                    >
                      {formatMessageTime(item.created_at)}
                    </Text>
                  </View>
                );
              }}
              ListEmptyComponent={
                <View className="flex-1 items-center justify-center py-16">
                  <Ionicons name="chatbubbles-outline" size={48} color={isDark ? '#4B5563' : '#9CA3AF'} />
                  <Text className="text-sm font-medium text-textPrimary-light dark:text-textPrimary mt-3">
                    Say hello to {title}!
                  </Text>
                  <Text className="text-xs text-textSecondary-light dark:text-textSecondary mt-1 text-center px-8">
                    Send a message to start this real-time conversation.
                  </Text>
                </View>
              }
            />
          )}

          {/* Bottom Input Bar */}
          <View className="flex-row items-center px-4 py-2.5 border-t border-gray-100 dark:border-[#1E2026] bg-background-light dark:bg-background">
            <TouchableOpacity className="w-9 h-9 rounded-full items-center justify-center bg-gray-100 dark:bg-[#1A1C20] mr-2">
              <Ionicons name="camera-outline" size={20} color={isDark ? '#E5E7EB' : '#374151'} />
            </TouchableOpacity>

            <View className="flex-1 flex-row items-center bg-gray-100 dark:bg-[#1A1C20] rounded-full px-4 py-2 mr-2">
              <TextInput
                value={inputText}
                onChangeText={handleTextChange}
                placeholder="Type a message..."
                placeholderTextColor={isDark ? '#6B7280' : '#9CA3AF'}
                multiline
                className="flex-1 text-sm text-textPrimary-light dark:text-textPrimary max-h-24 py-0"
              />
            </View>

            <TouchableOpacity
              onPress={handleSendMessage}
              disabled={!inputText.trim() || isSending}
              className={`w-10 h-10 rounded-full items-center justify-center ${
                inputText.trim() ? 'bg-primary' : 'bg-gray-200 dark:bg-gray-800'
              }`}
            >
              {isSending ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Ionicons
                  name="send"
                  size={18}
                  color={inputText.trim() ? '#FFFFFF' : isDark ? '#4B5563' : '#9CA3AF'}
                />
              )}
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
};
