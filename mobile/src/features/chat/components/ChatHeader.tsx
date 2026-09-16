import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/theme';

interface ChatHeaderProps {
  onMenuPress?: () => void;
  unreadCount?: number;
}

export const ChatHeader: React.FC<ChatHeaderProps> = ({ onMenuPress, unreadCount }) => {
  const { isDark } = useTheme();

  return (
    <View className="flex-row items-center justify-between px-5 pt-3 pb-2">
      <Text className="text-3xl font-extrabold tracking-tight text-textPrimary-light dark:text-textPrimary">
        Chat
      </Text>

      <TouchableOpacity
        onPress={onMenuPress}
        hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
        activeOpacity={0.7}
        className="w-10 h-10 rounded-full items-center justify-center active:bg-gray-100 dark:active:bg-[#1F2228]"
      >
        <Ionicons
          name="ellipsis-vertical"
          size={22}
          color={isDark ? '#F2F3F5' : '#17191D'}
        />
      </TouchableOpacity>
    </View>
  );
};

