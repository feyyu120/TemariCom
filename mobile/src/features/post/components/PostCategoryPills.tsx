import React from 'react';
import { ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { useTheme } from '@/theme';
import { CATEGORY_PILLS } from '@/features/post/constants/postConstants';
import { CategoryPillFilter } from '@/features/post/types';

interface PostCategoryPillsProps {
  selectedCategory: CategoryPillFilter;
  onSelectCategory: (category: CategoryPillFilter) => void;
}

export function PostCategoryPills({
  selectedCategory,
  onSelectCategory,
}: PostCategoryPillsProps) {
  const { colors } = useTheme();

  return (
    <View className="py-2">
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}
      >
        {CATEGORY_PILLS.map((pill) => {
          const isSelected = selectedCategory === pill;
          const bg = isSelected ? colors.active : colors.surface;
          const textColor = isSelected ? colors.activeText : colors.textSecondary;
          const borderColor = isSelected ? colors.active : colors.border;

          return (
            <TouchableOpacity
              key={pill}
              activeOpacity={0.7}
              onPress={() => onSelectCategory(pill)}
              style={{
                backgroundColor: bg,
                borderColor: borderColor,
              }}
              className="px-4 py-2 rounded-full border items-center justify-center shadow-xs"
            >
              <Text
                style={{ color: textColor }}
                className={`text-xs ${isSelected ? 'font-bold' : 'font-medium'}`}
              >
                {pill}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </View>
  );
}

