import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { router } from 'expo-router';
import {
  InAppNotificationToast,
  InAppToastOptions,
  InAppToastType,
} from '@/components/common/InAppNotificationToast';

export interface ShowChatToastParams {
  conversationId: string;
  senderName: string;
  message: string;
  avatarUrl?: string;
  onPress?: () => void;
}

export interface ShowLikeToastParams {
  actorName: string;
  postTitle?: string;
  avatarUrl?: string;
  onPress?: () => void;
}

export interface ShowCommentToastParams {
  actorName: string;
  commentText: string;
  avatarUrl?: string;
  onPress?: () => void;
}

export interface ShowSystemToastParams {
  title: string;
  message: string;
  type?: InAppToastType;
  avatarUrl?: string;
  onPress?: () => void;
}

export interface InAppToastContextValue {
  showToast: (options: InAppToastOptions) => void;
  hideToast: () => void;
  showChatToast: (params: ShowChatToastParams) => void;
  showLikeToast: (params: ShowLikeToastParams) => void;
  showCommentToast: (params: ShowCommentToastParams) => void;
  showSystemToast: (params: ShowSystemToastParams) => void;
}

const InAppToastContext = createContext<InAppToastContextValue | undefined>(undefined);

export const InAppToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [currentToast, setCurrentToast] = useState<InAppToastOptions | null>(null);

  const hideToast = useCallback(() => {
    setCurrentToast(null);
  }, []);

  const showToast = useCallback((options: InAppToastOptions) => {
    setCurrentToast({
      ...options,
      id: options.id || String(Date.now()),
    });
  }, []);

  const showChatToast = useCallback(
    ({ conversationId, senderName, message, avatarUrl, onPress }: ShowChatToastParams) => {
      showToast({
        id: `chat-${conversationId}-${Date.now()}`,
        type: 'chat',
        title: senderName,
        message,
        avatarUrl,
        actionData: { conversationId },
        onPress: () => {
          if (onPress) {
            onPress();
          } else {
            router.push({
              pathname: '/(tabs)/chat',
              params: { openId: conversationId },
            });
          }
        },
      });
    },
    [showToast]
  );

  const showLikeToast = useCallback(
    ({ actorName, postTitle, avatarUrl, onPress }: ShowLikeToastParams) => {
      showToast({
        id: `like-${Date.now()}`,
        type: 'like',
        title: actorName,
        message: postTitle ? `Liked your post: "${postTitle}"` : 'Liked your post',
        avatarUrl,
        onPress,
      });
    },
    [showToast]
  );

  const showCommentToast = useCallback(
    ({ actorName, commentText, avatarUrl, onPress }: ShowCommentToastParams) => {
      showToast({
        id: `comment-${Date.now()}`,
        type: 'comment',
        title: actorName,
        message: commentText ? `Commented: "${commentText}"` : 'Commented on your post',
        avatarUrl,
        onPress,
      });
    },
    [showToast]
  );

  const showSystemToast = useCallback(
    ({ title, message, type = 'info', avatarUrl, onPress }: ShowSystemToastParams) => {
      showToast({
        id: `sys-${Date.now()}`,
        type,
        title,
        message,
        avatarUrl,
        onPress,
      });
    },
    [showToast]
  );

  const value = useMemo(
    () => ({
      showToast,
      hideToast,
      showChatToast,
      showLikeToast,
      showCommentToast,
      showSystemToast,
    }),
    [showToast, hideToast, showChatToast, showLikeToast, showCommentToast, showSystemToast]
  );

  return (
    <InAppToastContext.Provider value={value}>
      {children}
      <InAppNotificationToast toast={currentToast} onDismiss={hideToast} />
    </InAppToastContext.Provider>
  );
};

export function useInAppToast(): InAppToastContextValue {
  const context = useContext(InAppToastContext);
  if (!context) {
    throw new Error('useInAppToast must be used within InAppToastProvider');
  }
  return context;
}

