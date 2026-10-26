import React from 'react';
import { TextInput, TouchableOpacity, View } from 'react-native';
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
  placeholder = 'Search chats',
}) => {
  const { colors, isDark } = useTheme();

  return (
    <View className="px-5 py-2">
      <View
        style={{
          backgroundColor: colors.surface,
          borderColor: colors.border,
        }}
        className="flex-row items-center rounded-full px-4 h-11 border"
      >
        <Ionicons
          name="search"
          size={18}
          color={colors.iconSecondary}
          style={{ marginRight: 8 }}
        />

        <TextInput
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={colors.textTertiary}
          autoCapitalize="none"
          autoCorrect={false}
          style={{ color: colors.textPrimary }}
          className="flex-1 text-sm py-0"
        />

        {value.length > 0 ? (
          <TouchableOpacity onPress={onClear} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
            <Ionicons
              name="close-circle"
              size={18}
              color={colors.iconSecondary}
            />
          </TouchableOpacity>
        ) : null}
      </View>
    </View>
  );
};

export default React.memo(ChatSearchBar);
