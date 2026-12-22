import { Image } from 'expo-image';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  // expo-image used
  Keyboard,
  Modal,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import { useTheme } from '@/theme';
import { useAuth } from '@/features/auth';
import { useInAppToast } from '@/context/InAppToastContext';
import { ChatMessagesSkeleton } from '@/components/common/AppSkeletons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { chatApiService, chatQueryKeys, MessagesPage } from '../services/chatApiService';
import { chatLocalDb } from '../database/chatLocalDb';
import { chatSyncService } from '../services/chatSyncService';
import { chatWebSocketService } from '../services/chatWebSocketService';
import { ChatMessage, Conversation } from '../types';
import { formatMessageTime } from '../utils/chatUtils';
import { resolveAvatarUrl } from '@/features/profiles/utils/avatarUrl';
import { MessageActionModal } from './MessageActionModal';

interface DirectChatModalProps {
  isVisible: boolean;
  conversation: Conversation | null;
  onClose: () => void;
  onMessageSent?: (conversationId: string, preview: string, timestamp: string) => void;
  onConversationRead?: (conversationId: string) => void;
  onForwardMessage?: (message: ChatMessage) => void;
  initialForwardMessage?: ChatMessage | null;
  onClearInitialForward?: () => void;
}

const DirectChatModalContent: React.FC<DirectChatModalProps> = ({
  isVisible,
  conversation,
  onClose,
  onMessageSent,
  onConversationRead,
  onForwardMessage,
  initialForwardMessage,
  onClearInitialForward,
}) => {
  const { isDark, colors } = useTheme();
  const { user: currentUser } = useAuth();
  const { showSystemToast } = useInAppToast();
  const queryClient = useQueryClient();
  const insets = useSafeAreaInsets();

  const [inputText, setInputText] = useState<string>('');
  const [isSending, setIsSending] = useState<boolean>(false);
  const [isLoadingOlder, setIsLoadingOlder] = useState<boolean>(false);
  const [isPeerTyping, setIsPeerTyping] = useState<boolean>(false);

  // Message Actions & Navigation State
  const [selectedActionMessage, setSelectedActionMessage] = useState<ChatMessage | null>(null);
  const [replyingTo, setReplyingTo] = useState<ChatMessage | null>(null);
  const [editingMessage, setEditingMessage] = useState<ChatMessage | null>(null);
  const [clearedForwardId, setClearedForwardId] = useState<string | null>(null);
  const [resolvedConvMap, setResolvedConvMap] = useState<Record<string, string>>({});
  const [highlightedMessageId, setHighlightedMessageId] = useState<string | null>(null);
  const [isKeyboardVisible, setIsKeyboardVisible] = useState(false);

  const forwardedMessage =
    isVisible && initialForwardMessage && initialForwardMessage.id !== clearedForwardId
      ? initialForwardMessage
      : null;

  useEffect(() => {
    const showSub = Keyboard.addListener(
      Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow',
      () => setIsKeyboardVisible(true)
    );
    const hideSub = Keyboard.addListener(
      Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide',
      () => setIsKeyboardVisible(false)
    );
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  const flatListRef = useRef<FlatList>(null);
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const rawConversationId = conversation?.id;
  const conversationId =
    (rawConversationId && resolvedConvMap[rawConversationId]) || rawConversationId;
  const isPendingConversation = Boolean(conversationId && conversationId.startsWith('pending-'));

  const isMyMessage = useCallback(
    (msg: ChatMessage | null | undefined): boolean => {
      if (!msg) return false;
      if (msg.sender_id === 'me') return true;
      if (currentUser?.id && msg.sender_id === currentUser.id) return true;
      return false;
    },
    [currentUser]
  );

  const messagesQueryKey = useMemo(
    () =>
      conversationId && !isPendingConversation
        ? chatQueryKeys.messages(conversationId, 50)
        : (['chat', 'messages', 'disabled'] as const),
    [conversationId, isPendingConversation]
  );

  const messagesQuery = useQuery({
    queryKey: messagesQueryKey,
    queryFn: () =>
      chatSyncService.syncConversationMessages(conversationId!, 50, conversation?.last_message_at, false),
    enabled: isVisible && Boolean(conversationId) && !isPendingConversation,
    staleTime: 5 * 60 * 1000,
    gcTime: 10 * 60 * 1000,
    refetchOnWindowFocus: false,
    refetchOnMount: false,
    refetchOnReconnect: false,
  });

  const messages: ChatMessage[] = useMemo(() => {
    const raw = messagesQuery.data?.messages || [];
    const seen = new Set<string>();
    const unique: ChatMessage[] = [];
    for (const m of raw) {
      if (m && m.id && !seen.has(m.id)) {
        seen.add(m.id);
        unique.push(m);
      }
    }
    return unique;
  }, [messagesQuery.data?.messages]);

  const title =
    conversation?.peer?.full_name ||
    conversation?.title ||
    conversation?.peer?.username ||
    'Chat';
  const rawAvatar = conversation?.peer?.avatar_url || (conversation?.peer as any)?.avatar_key || conversation?.avatar_url || conversation?.avatar_key;
  const avatarUrl = resolveAvatarUrl(rawAvatar);
  const isOnline = conversation?.peer?.is_online;

  // Cleanup typing timeout on component unmount
  useEffect(() => {
    return () => {
      if (typingTimeoutRef.current) {
        clearTimeout(typingTimeoutRef.current);
      }
    };
  }, []);

  // Mark conversation as read once if unread and reset refs on close
  const readSentRef = useRef<string | null>(null);

  const handleCloseModal = useCallback(() => {
    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
      typingTimeoutRef.current = null;
    }
    readSentRef.current = null;
    setInputText('');
    setSelectedActionMessage(null);
    setReplyingTo(null);
    setEditingMessage(null);
    setClearedForwardId(null);
    setHighlightedMessageId(null);
    onClose();
  }, [onClose]);

  useEffect(() => {
    if (isVisible && conversationId && !isPendingConversation) {
      const unread = conversation?.unread_count ?? 0;
      if (unread > 0 && readSentRef.current !== conversationId) {
        readSentRef.current = conversationId;
        onConversationRead?.(conversationId);
      }
    } else if (!isVisible) {
      if (typingTimeoutRef.current) {
        clearTimeout(typingTimeoutRef.current);
        typingTimeoutRef.current = null;
      }
      readSentRef.current = null;
    }
  }, [isVisible, conversationId, isPendingConversation, conversation?.unread_count, onConversationRead]);

  // Real-time WebSocket subscriptions
  useEffect(() => {
    if (!isVisible || !conversationId || isPendingConversation) return;

    // 1. New message
    const unsubNewMsg = chatWebSocketService.on('chat:new_message', (msg: ChatMessage) => {
      if (msg?.conversation_id === conversationId) {
        queryClient.setQueryData<MessagesPage>(messagesQueryKey, (old) => {
          if (!old) return { messages: [msg], has_more: false };
          if (old.messages.some((m) => m.id === msg.id)) return old;

          const isMine = isMyMessage(msg);

          if (isMine) {
            const tempIndex = old.messages.findIndex(
              (m) => m.id.startsWith('temp-') && m.content === msg.content
            );
            if (tempIndex !== -1) {
              const updated = [...old.messages];
              updated[tempIndex] = msg;
              return { ...old, messages: updated };
            }
          }

          return {
            ...old,
            messages: [msg, ...old.messages],
          };
        });

        const isFromPeer = conversation?.peer && msg.sender_id === conversation.peer.id;
        if (isFromPeer) {
          chatWebSocketService.sendReadReceipt(conversationId);
        }
      }
    });

    // 2. Typing indicator
    const unsubTyping = chatWebSocketService.on('chat:typing', (payload: any) => {
      if (payload?.conversation_id === conversationId) {
        setIsPeerTyping(Boolean(payload.is_typing));
      }
    });

    // 3. Read receipts
    const unsubRead = chatWebSocketService.on('chat:read', (payload: any) => {
      if (payload?.conversation_id === conversationId) {
        queryClient.setQueryData<MessagesPage>(messagesQueryKey, (old) => {
          if (!old) return old;
          return {
            ...old,
            messages: old.messages.map((m) => {
              const msgIsMine = isMyMessage(m);
              if (msgIsMine && !m.id.startsWith('temp-')) {
                return { ...m, is_read: true, is_delivered: true };
              }
              return m;
            }),
          };
        });
      }
    });

    // 4. Delivery receipts
    const unsubDelivered = chatWebSocketService.on('chat:message_delivered', (payload: any) => {
      if (payload?.conversation_id === conversationId && payload?.message_id) {
        queryClient.setQueryData<MessagesPage>(messagesQueryKey, (old) => {
          if (!old) return old;
          return {
            ...old,
            messages: old.messages.map((m) =>
              m.id === payload.message_id ? { ...m, is_delivered: true } : m
            ),
          };
        });
      }
    });

    // 5. Message Edited
    const unsubEdited = chatWebSocketService.on('chat:message_edited', (editedMsg: ChatMessage) => {
      if (editedMsg?.conversation_id === conversationId) {
        queryClient.setQueryData<MessagesPage>(messagesQueryKey, (old) => {
          if (!old) return old;
          return {
            ...old,
            messages: old.messages.map((m) =>
              m.id === editedMsg.id
                ? {
                    ...m,
                    content: editedMsg.content,
                    edited_at: editedMsg.edited_at,
                  }
                : m
            ),
          };
        });
        chatLocalDb.updateMessageContent(editedMsg.id, editedMsg.content, editedMsg.edited_at).catch(() => {});
      }
    });

    // 6. Message Deleted
    const unsubDeleted = chatWebSocketService.on('chat:message_deleted', (payload: any) => {
      if (payload?.conversation_id === conversationId && payload?.message_id) {
        queryClient.setQueryData<MessagesPage>(messagesQueryKey, (old) => {
          if (!old) return old;
          return {
            ...old,
            messages: old.messages.filter((m) => m.id !== payload.message_id),
          };
        });
        chatLocalDb.deleteMessage(payload.message_id).catch(() => {});
      }
    });

    return () => {
      unsubNewMsg();
      unsubTyping();
      unsubRead();
      unsubDelivered();
      unsubEdited();
      unsubDeleted();
    };
  }, [isVisible, conversationId, messagesQueryKey, queryClient, currentUser?.id, conversation?.peer]);

  const handleTextChange = (text: string) => {
    setInputText(text);
    if (!conversation?.id || conversation.id.startsWith('pending-')) return;

    chatWebSocketService.sendTyping(conversation.id, text.trim().length > 0);

    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
    }
    typingTimeoutRef.current = setTimeout(() => {
      chatWebSocketService.sendTyping(conversation.id, false);
    }, 2000);
  };

  // --- Long Press / Click Message Actions Handlers ---
  const handleReply = (msg: ChatMessage) => {
    setEditingMessage(null);
    setReplyingTo(msg);
  };

  const handleCopy = async (msg: ChatMessage) => {
    try {
      await Clipboard.setStringAsync(msg.content);
      showSystemToast({
        title: 'Copied',
        message: 'Message copied to clipboard',
        type: 'info',
      });
    } catch (err) {
      if (__DEV__) console.warn('[DirectChatModal] Failed to copy text:', err);
    }
  };

  const handleForward = (msg: ChatMessage) => {
    handleCloseModal();
    setTimeout(() => {
      onForwardMessage?.(msg);
    }, 150);
  };

  const handleEdit = (msg: ChatMessage) => {
    setReplyingTo(null);
    setEditingMessage(msg);
    setInputText(msg.content);
  };

  const handleDelete = (msg: ChatMessage) => {
    if (!conversationId) return;

    const isMine = isMyMessage(msg);

    /**
     * Optimistically removes the message from the UI and SQLite, then calls the API.
     * For scope="me": no WS event is broadcast — only caller sees it removed.
     * For scope="everyone": backend broadcasts chat:message_deleted to peers.
     */
    const performDelete = async (scope: 'me' | 'everyone') => {
      // Optimistic removal from UI
      queryClient.setQueryData<MessagesPage>(messagesQueryKey, (old) => {
        if (!old) return old;
        return { ...old, messages: old.messages.filter((m) => m.id !== msg.id) };
      });

      // Always remove from local SQLite immediately
      try {
        await chatLocalDb.deleteMessage(msg.id);
      } catch (e) {
        if (__DEV__) console.warn('[DirectChatModal] Local delete error:', e);
      }

      // Hit the API
      try {
        await chatApiService.deleteMessage(conversationId, msg.id, scope);
        showSystemToast({
          title: 'Deleted',
          message: scope === 'everyone' ? 'Message deleted for everyone' : 'Message removed',
          type: 'info',
        });
      } catch (err) {
        if (__DEV__) console.warn('[DirectChatModal] Failed to delete message on server:', err);
      }
    };

    if (isMine) {
      // Sender gets both options
      Alert.alert(
        'Delete Message',
        'Who do you want to delete this message for?',
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Delete for Me',
            style: 'default',
            onPress: () => performDelete('me'),
          },
          {
            text: 'Delete for Everyone',
            style: 'destructive',
            onPress: () => performDelete('everyone'),
          },
        ]
      );
    } else {
      // Recipient can only hide it for themselves
      Alert.alert(
        'Delete Message',
        'This will hide the message only for you.',
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Delete for Me',
            style: 'destructive',
            onPress: () => performDelete('me'),
          },
        ]
      );
    }
  };

  // Jump / Scroll to Replied Message
  const handleJumpToMessage = useCallback(
    async (targetMsgId?: string) => {
      if (!targetMsgId || !conversationId) return;

      // 1. Check if already loaded in current messages list
      const existingIndex = messages.findIndex((m) => m.id === targetMsgId);
      if (existingIndex !== -1) {
        flatListRef.current?.scrollToIndex({
          index: existingIndex,
          animated: true,
          viewPosition: 0.5,
        });
        setHighlightedMessageId(targetMsgId);
        setTimeout(() => setHighlightedMessageId(null), 1600);
        return;
      }

      // 2. If message is older in past history, progressively load older messages
      let currentList = messages;
      let attempts = 0;
      let found = false;

      while (!found && attempts < 5) {
        attempts++;
        const oldest = currentList[currentList.length - 1];
        if (!oldest?.created_at) break;

        const older = await chatSyncService.loadOlderMessages(conversationId, oldest.created_at, 40);
        if (!older || older.length === 0) break;

        const existingIds = new Set(currentList.map((m) => m.id));
        const newOlder = older.filter((m) => !existingIds.has(m.id));
        if (newOlder.length === 0) break;

        currentList = [...currentList, ...newOlder];

        queryClient.setQueryData<MessagesPage>(messagesQueryKey, (old) => {
          if (!old) return { messages: currentList, has_more: older.length >= 40 };
          return {
            ...old,
            messages: currentList,
            has_more: older.length >= 40,
          };
        });

        const newIndex = currentList.findIndex((m) => m.id === targetMsgId);
        if (newIndex !== -1) {
          found = true;
          setTimeout(() => {
            flatListRef.current?.scrollToIndex({
              index: newIndex,
              animated: true,
              viewPosition: 0.5,
            });
            setHighlightedMessageId(targetMsgId);
            setTimeout(() => setHighlightedMessageId(null), 1600);
          }, 250);
          break;
        }
      }

      if (!found) {
        showSystemToast({
          title: 'Message not found',
          message: 'Original message may be older or deleted',
          type: 'info',
        });
      }
    },
    [conversationId, messages, messagesQueryKey, queryClient, showSystemToast]
  );

  // Save an in-place message edit
  const handleSaveEdit = async () => {
    if (isSending) return;
    const trimmed = inputText.trim();
    if (!trimmed || !editingMessage || !conversationId) return;

    if (trimmed === editingMessage.content) {
      setEditingMessage(null);
      setInputText('');
      return;
    }

    setIsSending(true);
    const msgId = editingMessage.id;
    const nowIso = new Date().toISOString();

    queryClient.setQueryData<MessagesPage>(messagesQueryKey, (old) => {
      if (!old) return old;
      return {
        ...old,
        messages: old.messages.map((m) =>
          m.id === msgId ? { ...m, content: trimmed, edited_at: nowIso } : m
        ),
      };
    });

    setEditingMessage(null);
    setInputText('');

    try {
      await chatLocalDb.updateMessageContent(msgId, trimmed, nowIso);
      await chatApiService.editMessage(conversationId, msgId, trimmed);
      showSystemToast({
        title: 'Edited',
        message: 'Message updated successfully',
        type: 'info',
      });
    } catch (err) {
      if (__DEV__) console.warn('[DirectChatModal] Failed to edit message:', err);
    } finally {
      setIsSending(false);
    }
  };

  // Send message (handles normal, reply, and forward with optional caption)
  const handleSendMessage = async () => {
    if (isSending) return;

    if (editingMessage) {
      await handleSaveEdit();
      return;
    }

    const isForward = Boolean(forwardedMessage);
    const forwardOrigContent = forwardedMessage?.content || '';
    const forwardSenderName = forwardedMessage
      ? forwardedMessage.sender?.full_name || forwardedMessage.sender?.username || 'User'
      : undefined;

    // User-typed caption (if forwarding) or typed text
    const userTypedText = inputText.trim();
    // If forwarding: content is caption if typed, else the original forwarded text
    const messageContent = isForward
      ? userTypedText || forwardOrigContent
      : userTypedText;

    if (!messageContent || !conversation?.id) return;

    let targetConvId = conversationId;
    if (targetConvId?.startsWith('pending-')) {
      const peerId = conversation.peer?.id;
      if (!peerId) return;

      setIsSending(true);
      try {
        const createdConv = await chatApiService.createDirectConversation(peerId);
        if (createdConv?.id) {
          targetConvId = createdConv.id;
          const pendingKey = targetConvId ? rawConversationId : undefined;
          if (pendingKey) {
            setResolvedConvMap((prev) => ({ ...prev, [pendingKey]: createdConv.id }));
          }
        }
      } catch (err: any) {
        setIsSending(false);
        Alert.alert('Chat Error', err?.message || 'Could not initiate conversation with student.');
        return;
      }
    }

    if (!targetConvId) return;

    setIsSending(true);
    setInputText('');

    const currentReply = replyingTo;
    const currentForward = forwardedMessage;

    // Reset interaction banners
    setReplyingTo(null);
    setClearedForwardId(currentForward?.id ?? null);
    onClearInitialForward?.();

    chatWebSocketService.sendTyping(targetConvId, false);

    const tempId = `temp-${Date.now()}`;
    const optimisticMsg: ChatMessage = {
      id: tempId,
      conversation_id: targetConvId,
      sender_id: currentUser?.id || 'me',
      content: messageContent,
      message_type: 'text',
      created_at: new Date().toISOString(),
      is_delivered: false,
      is_read: false,
      reply_to_id: currentReply?.id,
      reply_to_content: currentReply?.content,
      reply_to_sender_name: currentReply
        ? currentReply.sender?.full_name ||
          currentReply.sender?.username ||
          (currentReply.sender_id === (currentUser?.id || 'me') ? 'You' : title)
        : undefined,
      forwarded_from_message_id: currentForward?.id,
      forwarded_from_content: isForward ? forwardOrigContent : undefined,
      forwarded_from_name: isForward ? forwardSenderName : undefined,
    };

    // 1. Persist to SQLite & update TanStack Query as pending
    try {
      await chatSyncService.handleOutgoingOptimisticMessage(optimisticMsg);
      onMessageSent?.(targetConvId, messageContent, optimisticMsg.created_at);
    } catch (optErr) {
      if (__DEV__) console.warn('[DirectChatModal] Failed to save optimistic message:', optErr);
    }

    try {
      // 2. Send to server via REST API
      const serverMsg = await chatApiService.sendMessage(
        targetConvId,
        messageContent,
        'text',
        {
          reply_to_id: currentReply?.id,
          reply_to_content: currentReply?.content,
          reply_to_sender_name: optimisticMsg.reply_to_sender_name,
          forwarded_from_message_id: currentForward?.id,
          forwarded_from_content: isForward ? forwardOrigContent : undefined,
          forwarded_from_name: isForward ? forwardSenderName : undefined,
        }
      );

      if (serverMsg && serverMsg.id) {
        // Ensure client-side metadata is attached if server omitted it
        if (currentReply) {
          serverMsg.reply_to_content = serverMsg.reply_to_content || optimisticMsg.reply_to_content;
          serverMsg.reply_to_sender_name = serverMsg.reply_to_sender_name || optimisticMsg.reply_to_sender_name;
        }
        if (isForward) {
          serverMsg.forwarded_from_content = serverMsg.forwarded_from_content || forwardOrigContent;
          serverMsg.forwarded_from_name = serverMsg.forwarded_from_name || forwardSenderName;
        }

        // 3. Guaranteed in-place replacement
        queryClient.setQueryData<MessagesPage>(messagesQueryKey, (old) => {
          if (!old) return { messages: [serverMsg], has_more: false };

          let replaced = false;
          const newMessages: ChatMessage[] = [];

          for (const m of old.messages) {
            const isTarget =
              m.id === tempId || (m.id.startsWith('temp-') && m.content === serverMsg.content);
            if (isTarget) {
              if (!replaced) {
                newMessages.push(serverMsg);
                replaced = true;
              }
            } else if (m.id !== serverMsg.id) {
              newMessages.push(m);
            }
          }

          if (!replaced) {
            newMessages.unshift(serverMsg);
          }

          return { ...old, messages: newMessages };
        });

        // 4. Update SQLite cache
        try {
          await chatLocalDb.replaceOptimisticMessage(tempId, serverMsg);
        } catch (dbErr) {
          if (__DEV__) console.warn('[DirectChatModal] Local cache update error:', dbErr);
        }

        onMessageSent?.(conversation.id, messageContent, serverMsg.created_at);
      }
    } catch (err) {
      if (__DEV__) console.warn('[DirectChatModal] Failed to send message:', err);
    } finally {
      setIsSending(false);
    }
  };

  /**
   * Smart cursor pagination: query SQLite first; only hit PostgreSQL if SQLite ran out.
   */
  const handleLoadOlder = useCallback(async () => {
    if (isLoadingOlder || !conversationId || messages.length === 0) return;
    if (messagesQuery.data?.has_more === false) return;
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
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={handleCloseModal}
      animationType="slide"
    >
      <SafeAreaView edges={['top', 'left', 'right']} className="flex-1 bg-background-light dark:bg-background">
        <KeyboardAvoidingView
          behavior="padding"
          className="flex-1"
        >
          {/* Header */}
          <View className="flex-row items-center justify-between px-4 py-3 border-b border-gray-100 dark:border-[#1E2026] bg-background-light dark:bg-background">
            <View className="flex-row items-center flex-1">
              <TouchableOpacity
                onPress={handleCloseModal}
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
                    <Image
                      source={{ uri: avatarUrl }}
                      style={{ width: '100%', height: '100%', borderRadius: 20 }}
                      contentFit="cover"
                      transition={150}
                      cachePolicy="memory-disk"
                    />
                  ) : (
                    <Ionicons
                      name="person"
                      size={20}
                      color={isDark ? '#9CA3AF' : '#6B7280'}
                    />
                  )}
                </View>
                {isOnline ? (
                  <View className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-emerald-500 border-2 border-background-light dark:border-background" />
                ) : undefined}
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

            {/* Header Right: Call & 3-dot Menu */}
            <View className="flex-row items-center">
              <TouchableOpacity
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                className="w-9 h-9 rounded-full items-center justify-center active:bg-gray-100 dark:active:bg-gray-800 mr-1"
              >
                <Ionicons name="call-outline" size={20} color={isDark ? '#E5E7EB' : '#1F2937'} />
              </TouchableOpacity>

              <TouchableOpacity
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                className="w-9 h-9 rounded-full items-center justify-center active:bg-gray-100 dark:active:bg-gray-800"
              >
                <Ionicons name="ellipsis-vertical" size={20} color={isDark ? '#E5E7EB' : '#1F2937'} />
              </TouchableOpacity>
            </View>
          </View>

          {/* Message List */}
          {messagesQuery.isPending && messages.length === 0 ? (
            <ChatMessagesSkeleton />
          ) : (
            <FlatList
              ref={flatListRef}
              data={messages}
              inverted
              keyboardDismissMode="on-drag"
              keyboardShouldPersistTaps="handled"
              keyExtractor={(item, index) => item.id || `msg-${index}`}
              contentContainerStyle={{ paddingHorizontal: 16, paddingVertical: 12 }}
              onEndReached={messagesQuery.data?.has_more ? handleLoadOlder : undefined}
              onEndReachedThreshold={0.3}
              onScrollToIndexFailed={(info) => {
                flatListRef.current?.scrollToOffset({
                  offset: info.averageItemLength * info.index,
                  animated: true,
                });
                setTimeout(() => {
                  flatListRef.current?.scrollToIndex({
                    index: info.index,
                    animated: true,
                    viewPosition: 0.5,
                  });
                }, 120);
              }}
              ListFooterComponent={
                isLoadingOlder ? (
                  <ActivityIndicator size="small" color="#8A8F9B" style={{ marginVertical: 8 }} />
                ) : undefined
              }
              renderItem={({ item }) => {
                const isMine = isMyMessage(item);
                const isPending = item.id.startsWith('temp-');
                const isHighlighted = highlightedMessageId === item.id;

                const hasForwardHeader = Boolean(
                  item.forwarded_from_name || item.forwarded_from_message_id
                );
                const hasSeparateForwardCard = Boolean(
                  item.forwarded_from_content &&
                    item.content &&
                    item.content.trim() !== item.forwarded_from_content.trim()
                );
                const hasReplyCard = Boolean(item.reply_to_content || item.reply_to_id);

                return (
                  <TouchableOpacity
                    activeOpacity={0.88}
                    // Both simple click and long press open the Telegram-style Action Modal
                    onPress={() => setSelectedActionMessage(item)}
                    onLongPress={() => setSelectedActionMessage(item)}
                    style={[
                      styles.bubble,
                      isMine
                        ? {
                            alignSelf: 'flex-end',
                            backgroundColor: colors.active,
                            borderBottomRightRadius: 4,
                          }
                        : {
                            alignSelf: 'flex-start',
                            backgroundColor: colors.background,
                            borderWidth: 1,
                            borderColor: colors.border,
                            borderBottomLeftRadius: 4,
                          },
                      isHighlighted && {
                        borderWidth: 2,
                        borderColor: '#38BDF8',
                        shadowColor: '#38BDF8',
                        shadowOpacity: 0.6,
                        shadowRadius: 8,
                        elevation: 6,
                      },
                    ]}
                  >
                    {/* Forwarded Header */}
                    {hasForwardHeader && (
                      <View style={styles.forwardedHeader}>
                        <Ionicons
                          name="arrow-redo"
                          size={12}
                          color={isMine && isDark ? 'rgba(242, 243, 245, 0.75)' : colors.textSecondary}
                        />
                        <Text
                          style={[
                            styles.forwardedText,
                            {
                              color:
                                isMine && isDark
                                  ? 'rgba(242, 243, 245, 0.75)'
                                  : colors.textSecondary,
                            },
                          ]}
                        >
                          Forwarded from {item.forwarded_from_name || 'User'}
                        </Text>
                      </View>
                    )}

                    {/* Forwarded Original Content Card (when user attached a caption) */}
                    {hasSeparateForwardCard && (
                      <View
                        style={[
                          styles.forwardQuoteBox,
                          {
                            backgroundColor: isMine
                              ? isDark
                                ? 'rgba(0, 0, 0, 0.22)'
                                : 'rgba(0, 0, 0, 0.06)'
                              : isDark
                              ? '#171A20'
                              : '#EEF0F4',
                            borderLeftColor: isMine ? '#A78BFA' : colors.active,
                          },
                        ]}
                      >
                        <Text
                          numberOfLines={4}
                          style={[
                            styles.forwardQuoteContent,
                            {
                              color:
                                isMine && isDark
                                  ? 'rgba(242, 243, 245, 0.85)'
                                  : colors.textSecondary,
                            },
                          ]}
                        >
                          {item.forwarded_from_content}
                        </Text>
                      </View>
                    )}

                    {/* Quoted Reply Block - Clicking jumps directly to that replied message! */}
                    {hasReplyCard && (
                      <TouchableOpacity
                        activeOpacity={0.7}
                        onPress={(e) => {
                          e.stopPropagation?.();
                          if (item.reply_to_id) {
                            handleJumpToMessage(item.reply_to_id);
                          }
                        }}
                        style={[
                          styles.replyQuoteBox,
                          {
                            backgroundColor: isMine
                              ? isDark
                                ? 'rgba(0, 0, 0, 0.22)'
                                : 'rgba(0, 0, 0, 0.06)'
                              : isDark
                              ? '#171A20'
                              : '#EEF0F4',
                            borderLeftColor: isMine ? '#38BDF8' : colors.active,
                          },
                        ]}
                      >
                        <View style={styles.replyQuoteHeaderRow}>
                          <Text
                            numberOfLines={1}
                            style={[
                              styles.replyQuoteSender,
                              { color: isMine ? (isDark ? '#38BDF8' : '#0284C7') : colors.textPrimary },
                            ]}
                          >
                            {item.reply_to_sender_name || 'Replied Message'}
                          </Text>
                          <Ionicons
                            name="arrow-up-circle-outline"
                            size={14}
                            color={isMine ? (isDark ? '#38BDF8' : '#0284C7') : colors.textPrimary}
                          />
                        </View>
                        <Text
                          numberOfLines={2}
                          style={[
                            styles.replyQuoteContent,
                            {
                              color:
                                isMine && isDark
                                  ? 'rgba(242, 243, 245, 0.85)'
                                  : colors.textSecondary,
                            },
                          ]}
                        >
                          {item.reply_to_content || 'Message'}
                        </Text>
                      </TouchableOpacity>
                    )}

                    {/* Message Body (or Caption) */}
                    <Text
                      style={[
                        styles.messageText,
                        { color: isMine ? colors.activeText : colors.textPrimary },
                      ]}
                    >
                      {item.content}
                    </Text>

                    {/* Meta Row: Time, Edited Tag, Marker */}
                    <View
                      style={[
                        styles.metaRow,
                        isMine ? { justifyContent: 'flex-end' } : { justifyContent: 'flex-start' },
                      ]}
                    >
                      {item.edited_at && (
                        <Text
                          style={[
                            styles.editedTag,
                            {
                              color:
                                isMine && isDark
                                  ? 'rgba(242, 243, 245, 0.6)'
                                  : isMine
                                  ? colors.textSecondary
                                  : colors.textTertiary,
                            },
                          ]}
                        >
                          edited
                        </Text>
                      )}

                      <Text
                        style={[
                          styles.timeText,
                          {
                            color:
                              isMine && isDark
                                ? 'rgba(242, 243, 245, 0.65)'
                                : isMine
                                ? colors.textSecondary
                                : colors.textTertiary,
                          },
                        ]}
                      >
                        {formatMessageTime(item.created_at)}
                      </Text>

                      {isMine && (
                        <View style={styles.markerContainer}>
                          {isPending ? (
                            <Ionicons
                              name="time-outline"
                              size={11}
                              color={isDark ? 'rgba(242, 243, 245, 0.65)' : colors.textSecondary}
                            />
                          ) : item.is_read ? (
                            <Ionicons
                              name="checkmark-done"
                              size={14}
                              color={isDark ? '#38BDF8' : '#0284C7'}
                            />
                          ) : (
                            <Ionicons
                              name="checkmark"
                              size={13}
                              color={isDark ? 'rgba(242, 243, 245, 0.75)' : colors.textSecondary}
                            />
                          )}
                        </View>
                      )}
                    </View>
                  </TouchableOpacity>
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

          {/* Action Preview Banner: Edit / Reply / Forward */}
          {editingMessage ? (
            <View
              style={[
                styles.actionBanner,
                {
                  backgroundColor: isDark ? '#171A20' : '#F1F3F6',
                  borderTopColor: colors.border,
                  borderLeftColor: colors.active,
                },
              ]}
            >
              <Ionicons name="pencil" size={18} color={colors.active} style={{ marginRight: 8 }} />
              <View style={{ flex: 1 }}>
                <Text style={[styles.actionBannerTitle, { color: colors.active }]}>
                  Edit Message
                </Text>
                <Text numberOfLines={1} style={[styles.actionBannerText, { color: colors.textSecondary }]}>
                  {editingMessage.content}
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => {
                  setEditingMessage(null);
                  setInputText('');
                }}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                style={styles.actionBannerClose}
              >
                <Ionicons name="close" size={18} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>
          ) : replyingTo ? (
            <View
              style={[
                styles.actionBanner,
                {
                  backgroundColor: isDark ? '#171A20' : '#F1F3F6',
                  borderTopColor: colors.border,
                  borderLeftColor: colors.active,
                },
              ]}
            >
              <Ionicons name="arrow-undo" size={18} color={colors.active} style={{ marginRight: 8 }} />
              <View style={{ flex: 1 }}>
                <Text style={[styles.actionBannerTitle, { color: colors.active }]}>
                  Replying to{' '}
                  {replyingTo.sender?.full_name ||
                    replyingTo.sender?.username ||
                    (replyingTo.sender_id === (currentUser?.id || 'me') ? 'Yourself' : title)}
                </Text>
                <Text numberOfLines={1} style={[styles.actionBannerText, { color: colors.textSecondary }]}>
                  {replyingTo.content}
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => setReplyingTo(null)}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                style={styles.actionBannerClose}
              >
                <Ionicons name="close" size={18} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>
          ) : forwardedMessage ? (
            <View
              style={[
                styles.actionBanner,
                {
                  backgroundColor: isDark ? '#171A20' : '#F1F3F6',
                  borderTopColor: colors.border,
                  borderLeftColor: colors.active,
                },
              ]}
            >
              <Ionicons name="arrow-redo" size={18} color={colors.active} style={{ marginRight: 8 }} />
              <View style={{ flex: 1 }}>
                <Text style={[styles.actionBannerTitle, { color: colors.active }]}>
                  Forwarded from{' '}
                  {forwardedMessage.sender?.full_name || forwardedMessage.sender?.username || 'User'}
                </Text>
                <Text numberOfLines={1} style={[styles.actionBannerText, { color: colors.textSecondary }]}>
                  {forwardedMessage.content}
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => {
                  setClearedForwardId(forwardedMessage?.id ?? null);
                  onClearInitialForward?.();
                }}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                style={styles.actionBannerClose}
              >
                <Ionicons name="close" size={18} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>
          ) : null}

          {/* WhatsApp-Style Bottom Input Bar */}
          <View
            style={[
              styles.inputBarContainer,
              { paddingBottom: isKeyboardVisible ? 6 : Math.max(insets.bottom, 8) },
              {
                backgroundColor: colors.background,
                borderTopColor: colors.border,
              },
            ]}
          >
            {/* Left Pill Container */}
            <View
              style={[
                styles.inputPill,
                {
                  backgroundColor: colors.surfaceElevated,
                  borderColor: colors.border,
                },
              ]}
            >
              {/* Emoji Icon */}
              <TouchableOpacity
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                style={styles.pillIconBtn}
              >
                <Ionicons
                  name="happy-outline"
                  size={23}
                  color={colors.textSecondary}
                />
              </TouchableOpacity>

              {/* Text Input */}
              <TextInput
                value={inputText}
                onChangeText={handleTextChange}
                placeholder={
                  editingMessage
                    ? 'Edit message...'
                    : forwardedMessage
                    ? 'Add a caption (or send directly)...'
                    : 'Message'
                }
                placeholderTextColor={colors.textTertiary}
                multiline
                style={[
                  styles.textInputField,
                  { color: colors.textPrimary },
                ]}
              />

              {/* Upload / Attachment Icon */}
              <TouchableOpacity
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                style={styles.pillIconBtn}
              >
                <Ionicons
                  name="attach-outline"
                  size={23}
                  color={colors.textSecondary}
                />
              </TouchableOpacity>
            </View>

            {/* Right Action Circle Button - Never spins */}
            <TouchableOpacity
              onPress={
                editingMessage
                  ? handleSaveEdit
                  : inputText.trim() || forwardedMessage
                  ? handleSendMessage
                  : undefined
              }
              activeOpacity={0.82}
              style={[
                styles.circleActionBtn,
                { backgroundColor: colors.active },
              ]}
            >
              {editingMessage ? (
                <Ionicons
                  name="checkmark"
                  size={24}
                  color={colors.activeText}
                />
              ) : inputText.trim() || forwardedMessage ? (
                <Ionicons
                  name="send"
                  size={18}
                  color={colors.activeText}
                  style={{ marginLeft: 2 }}
                />
              ) : (
                <Ionicons
                  name="mic"
                  size={22}
                  color={colors.activeText}
                />
              )}
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>

      {/* Telegram-style Message Action Modal Popup */}
      <MessageActionModal
        isVisible={Boolean(selectedActionMessage)}
        message={selectedActionMessage}
        isMine={isMyMessage(selectedActionMessage)}
        onClose={() => setSelectedActionMessage(null)}
        onReply={handleReply}
        onCopy={handleCopy}
        onForward={handleForward}
        onEdit={handleEdit}
        onDelete={handleDelete}
      />
    </Modal>
  );
};

export const DirectChatModal: React.FC<DirectChatModalProps> = (props) => {
  if (!props.isVisible || !props.conversation) return null;
  return <DirectChatModalContent {...props} />;
};

const styles = StyleSheet.create({
  bubble: {
    marginVertical: 4,
    maxWidth: '82%',
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingTop: 9,
    paddingBottom: 7,
  },
  forwardedHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginBottom: 4,
  },
  forwardedText: {
    fontSize: 11,
    fontStyle: 'italic',
    fontWeight: '500',
  },
  forwardQuoteBox: {
    borderLeftWidth: 3,
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 5,
    marginBottom: 6,
  },
  forwardQuoteContent: {
    fontSize: 12,
    fontStyle: 'italic',
  },
  replyQuoteBox: {
    borderLeftWidth: 3,
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 4,
    marginBottom: 6,
  },
  replyQuoteHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 2,
  },
  replyQuoteSender: {
    fontSize: 12,
    fontWeight: '700',
    flex: 1,
    marginRight: 6,
  },
  replyQuoteContent: {
    fontSize: 12,
  },
  messageText: {
    fontSize: 15,
    lineHeight: 20,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 4,
  },
  editedTag: {
    fontSize: 10,
    fontStyle: 'italic',
    marginRight: 4,
  },
  timeText: {
    fontSize: 10,
    fontWeight: '400',
  },
  markerContainer: {
    marginLeft: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    borderTopWidth: 1,
    borderLeftWidth: 4,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  actionBannerTitle: {
    fontSize: 12,
    fontWeight: '700',
  },
  actionBannerText: {
    fontSize: 12,
    marginTop: 1,
  },
  actionBannerClose: {
    padding: 4,
    marginLeft: 8,
  },
  inputBarContainer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingHorizontal: 8,
    paddingVertical: 7,
    borderTopWidth: 1,
  },
  inputPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 25,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: Platform.OS === 'ios' ? 6 : 2,
    minHeight: 46,
    maxHeight: 120,
  },
  pillIconBtn: {
    padding: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textInputField: {
    flex: 1,
    fontSize: 15,
    paddingHorizontal: 8,
    paddingVertical: Platform.OS === 'ios' ? 5 : 3,
    maxHeight: 100,
  },
  circleActionBtn: {
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 6,
  },
});
