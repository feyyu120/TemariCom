import React, { useEffect, useState } from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/theme';
import { resolveAvatarUrl } from '@/features/profiles/utils/avatarUrl';
import { Conversation } from '../types';
import { formatChatTimestamp, getInitials } from '../utils/chatUtils';

interface ConversationItemProps {
  conversation: Conversation;
  isTyping?: boolean;
  typingUser?: string;
  onPress: (conversation: Conversation) => void;
}

export const ConversationItem: React.FC<ConversationItemProps> = ({
  conversation,
  isTyping = false,
  typingUser,
  onPress,
}) => {
  const { isDark } = useTheme();
  const [imageError, setImageError] = useState(false);

  const title = conversation.peer?.full_name || conversation.title || conversation.peer?.username || 'Chat';
  const rawAvatar = conversation.peer?.avatar_url || (conversation.peer as any)?.avatar_key || conversation.avatar_url || (conversation as any)?.avatar_key;
  const avatarUrl = resolveAvatarUrl(rawAvatar);
  const isOnline = conversation.peer?.is_online;
  const timestamp = formatChatTimestamp(conversation.last_message_at);

  useEffect(() => {
    setImageError(false);
  }, [avatarUrl]);

  return (
    <TouchableOpacity
      onPress={() => onPress(conversation)}
      activeOpacity={0.7}
      className="flex-row items-center px-5 py-3.5 active:bg-gray-50 dark:active:bg-[#16181C]"
    >
      {/* Avatar with Online Indicator */}
      <View className="relative mr-3.5">
        <View className="w-[54px] h-[54px] rounded-full overflow-hidden bg-gray-200 dark:bg-[#1E2026] items-center justify-center border border-gray-100 dark:border-gray-800">
          {avatarUrl && !imageError ? (
            <Image
              source={{ uri: avatarUrl }}
              style={{ width: '100%', height: '100%', borderRadius: 27 }}
              contentFit="cover"
              transition={150}
              cachePolicy="memory-disk"
              onError={() => setImageError(true)}
            />
          ) : conversation.type === 'group' ? (
            <Ionicons
              name="people"
              size={24}
              color={isDark ? '#9CA3AF' : '#6B7280'}
            />
          ) : (
            <Ionicons
              name="person"
              size={24}
              color={isDark ? '#9CA3AF' : '#6B7280'}
            />
          )}
        </View>

        {isOnline ? (
          <View className="absolute bottom-0 right-0 w-3.5 h-3.5 rounded-full bg-emerald-500 border-2 border-background-light dark:border-background" />
        ) : null}
      </View>

      {/* Middle Content */}
      <View className="flex-1 justify-center mr-2">
        <View className="flex-row items-center mb-1">
          <Text
            numberOfLines={1}
            className="text-base font-bold text-textPrimary-light dark:text-textPrimary flex-shrink"
          >
            {title}
          </Text>

          {conversation.is_muted ? (
            <Ionicons
              name="volume-mute"
              size={14}
              color={isDark ? '#6B7280' : '#9CA3AF'}
              style={{ marginLeft: 6 }}
            />
          ) : null}
        </View>

        {isTyping ? (
          <Text
            numberOfLines={1}
            className="text-sm font-medium text-emerald-500 dark:text-emerald-400 italic"
          >
            {typingUser ? `${typingUser} is typing...` : 'Typing...'}
          </Text>
        ) : (
          <Text
            numberOfLines={1}
            className={`text-sm ${
              conversation.unread_count > 0
                ? 'font-medium text-textPrimary-light dark:text-textPrimary'
                : 'text-textSecondary-light dark:text-textSecondary'
            }`}
          >
            {conversation.last_message_preview || 'No messages yet'}
          </Text>
        )}
      </View>

      {/* Right Column: Timestamp & Unread Badge */}
      <View className="items-end justify-center min-w-[50px]">
        <Text
          className={`text-xs mb-1.5 ${
            conversation.unread_count > 0
              ? 'font-semibold text-red-500 dark:text-red-400'
              : 'text-textSecondary-light dark:text-textSecondary'
          }`}
        >
          {timestamp}
        </Text>

        {conversation.unread_count > 0 ? (
          <View className="bg-red-500 rounded-full min-w-[20px] h-[20px] px-1.5 items-center justify-center">
            <Text className="text-activeText text-xs font-bold">
              {conversation.unread_count > 99 ? '99+' : conversation.unread_count}
            </Text>
          </View>
        ) : null}
      </View>
    </TouchableOpacity>
  );
};
