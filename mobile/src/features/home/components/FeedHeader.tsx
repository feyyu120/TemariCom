import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/theme';

interface FeedHeaderProps {
  sortBy?: string;
  onSortPress?: () => void;
}

export const FeedHeader: React.FC<FeedHeaderProps> = ({
  sortBy = 'Most relevant',
  onSortPress,
}) => {
  const { colors, isDark } = useTheme();

  return (
    <View className="flex-row items-center justify-between px-4 mb-3">
      <Text className="text-base font-bold tracking-tight text-textPrimary-light dark:text-textPrimary">
        Student Feed
      </Text>

      <Pressable
        onPress={onSortPress}
        className="flex-row items-center py-1 pl-2 active:opacity-70"
        accessibilityRole="button"
        accessibilityLabel={`Sort feed by: ${sortBy}`}
      >
        <Text className="mr-1 text-xs font-semibold text-textSecondary-light dark:text-textSecondary">
          {sortBy}
        </Text>
        <Ionicons
          name="chevron-down"
          size={14}
          color={isDark ? colors.textSecondary : colors.textSecondary}
        />
      </Pressable>
    </View>
  );
};

export default React.memo(FeedHeader);

