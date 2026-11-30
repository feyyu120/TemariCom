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
  const { colors, shadows } = useTheme();

  return (
    <View className="px-4 mb-3">
      <View
        style={[
          shadows.card,
          {
            backgroundColor: colors.surface,
          },
        ]}
        className="flex-row items-center rounded-full px-4 h-11"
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
          onSubmitEditing={onSubmit}
          placeholder={placeholder}
          placeholderTextColor={colors.textTertiary}
          returnKeyType="search"
          autoCorrect={false}
          autoCapitalize="none"
          style={{
            color: colors.textPrimary,
          }}
          className="flex-1 text-sm py-0"
        />

        {value.length > 0 && (
          <TouchableOpacity
            onPress={onClear}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <Ionicons
              name="close-circle"
              size={18}
              color={colors.iconSecondary}
            />
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}

