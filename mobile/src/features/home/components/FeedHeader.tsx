import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/theme';

export type FeedCategory = 'For you' | 'Following';

interface FeedHeaderProps {
  activeCategory?: FeedCategory;
  onCategoryChange?: (category: FeedCategory) => void;
  // Kept for backward compatibility
  sortBy?: string;
  onSortPress?: () => void;
}

export const FeedHeader: React.FC<FeedHeaderProps> = ({
  activeCategory = 'For you',
  onCategoryChange,
  onSortPress,
}) => {
  const { colors, isDark } = useTheme();

  const handleToggle = () => {
    const nextCategory: FeedCategory =
      activeCategory === 'For you' ? 'Following' : 'For you';
    onCategoryChange?.(nextCategory);
    onSortPress?.();
  };

  return (
    <View className="flex-row items-center justify-between px-4 mb-3">
      {/* Title: Posts */}
      <Text
        style={{ color: colors.textPrimary }}
        className="text-[17px] font-bold tracking-tight text-textPrimary-light dark:text-textPrimary"
      >
        Posts
      </Text>

      {/* Dropdown Category: shows 'For you' / 'Following' with chevron-down */}
      <Pressable
        onPress={handleToggle}
        className="flex-row items-center py-1 pl-2 active:opacity-70"
        accessibilityRole="button"
        accessibilityLabel={`Feed category: ${activeCategory}. Tap to switch`}
      >
        <Text
          style={{ color: colors.textSecondary }}
          className="mr-1 text-xs font-semibold text-textSecondary-light dark:text-textSecondary"
        >
          {activeCategory}
        </Text>
        <Ionicons
          name="chevron-down"
          size={14}
          color={colors.textSecondary}
        />
      </Pressable>
    </View>
  );
};

export default React.memo(FeedHeader);

