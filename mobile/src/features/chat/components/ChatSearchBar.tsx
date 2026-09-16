import React from 'react';
import { ActivityIndicator, TextInput, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/theme';

interface ChatSearchBarProps {
  value: string;
  onChangeText: (text: string) => void;
  onClear: () => void;
  isLoading?: boolean;
  placeholder?: string;
}

export const ChatSearchBar: React.FC<ChatSearchBarProps> = ({
  value,
  onChangeText,
  onClear,
  isLoading = false,
  placeholder = 'Search conversations',
}) => {
  const { isDark } = useTheme();

  return (
    <View className="px-5 py-2">
      <View className="flex-row items-center bg-gray-100 dark:bg-[#1A1C20] rounded-full px-4 h-11 border border-transparent focus:border-red-500/40">
        <Ionicons
          name="search"
          size={18}
          color={isDark ? '#8A8F9B' : '#6B7280'}
          style={{ marginRight: 8 }}
        />

        <TextInput
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={isDark ? '#6B7280' : '#9CA3AF'}
          autoCapitalize="none"
          autoCorrect={false}
          className="flex-1 text-sm text-textPrimary-light dark:text-textPrimary py-0"
        />

        {isLoading ? (
          <ActivityIndicator size="small" color={isDark ? '#9CA3AF' : '#6B7280'} />
        ) : value.length > 0 ? (
          <TouchableOpacity onPress={onClear} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
            <Ionicons
              name="close-circle"
              size={18}
              color={isDark ? '#8A8F9B' : '#6B7280'}
            />
          </TouchableOpacity>
        ) : null}
      </View>
    </View>
  );
};

