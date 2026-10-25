import React from 'react';
import { TextInput, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/theme';

interface TutorSearchBarProps {
  value: string;
  onChangeText: (text: string) => void;
  onSubmit?: () => void;
  onClear?: () => void;
  placeholder?: string;
}

export function TutorSearchBar({
  value,
  onChangeText,
  onSubmit,
  onClear,
  placeholder = 'Search by subject, skill or tutor...',
}: TutorSearchBarProps) {
  const { colors, isDark } = useTheme();

  return (
    <View className="px-4 mb-3">
      <View
        style={{
          backgroundColor: isDark ? 'rgba(255, 255, 255, 0.05)' : 'rgba(0, 0, 0, 0.04)',
          borderColor: colors.border,
        }}
        className="flex-row items-center h-12 px-3.5 rounded-2xl border"
      >
        <Ionicons
          name="search-outline"
          size={18}
          color={colors.textTertiary}
          style={{ marginRight: 8 }}
        />

        <TextInput
          value={value}
          onChangeText={onChangeText}
          onSubmitEditing={onSubmit}
          placeholder={placeholder}
          placeholderTextColor={colors.textTertiary}
          returnKeyType="search"
          autoCorrect={false}
          autoCapitalize="none"
          style={{
            color: colors.textPrimary,
          }}
          className="flex-1 text-sm h-full"
        />

        {value.length > 0 && (
          <TouchableOpacity
            onPress={onClear}
            activeOpacity={0.7}
            className="w-8 h-8 items-center justify-center -mr-1"
          >
            <Ionicons
              name="close-circle"
              size={18}
              color={colors.textTertiary}
            />
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}

