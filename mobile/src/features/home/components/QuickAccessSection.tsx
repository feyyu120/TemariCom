import React from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/theme';
import { QuickAccessStory } from '../types';

interface QuickAccessSectionProps {
  stories: QuickAccessStory[];
  onStoryPress?: (story: QuickAccessStory) => void;
  onCreatePress?: () => void;
}

export const QuickAccessSection: React.FC<QuickAccessSectionProps> = ({
  stories,
  onStoryPress,
  onCreatePress,
}) => {
  const { colors, isDark } = useTheme();

  return (
    <View className="mb-6">
      <Text className="px-4 mb-3 text-base font-bold tracking-tight text-textPrimary-light dark:text-textPrimary">
        Quick Access
      </Text>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: 16, gap: 14 }}
      >
        {stories.map((story) => {
          if (story.isCreate) {
            return (
              <Pressable
                key={story.id}
                onPress={onCreatePress}
                className="items-center w-[66px] active:opacity-75"
                accessibilityRole="button"
                accessibilityLabel="Create post or announcement"
              >
                <View
                  className="w-[62px] h-[62px] rounded-full items-center justify-center border border-dashed border-[#555E6D] bg-surface-elevated-light dark:bg-surface-elevated"
                >
                  <Ionicons
                    name="add"
                    size={28}
                    color={isDark ? colors.textPrimary : colors.textPrimary}
                  />
                </View>
                <Text
                  numberOfLines={1}
                  className="mt-1.5 text-[11px] font-medium text-textSecondary-light dark:text-textSecondary text-center"
                >
                  {story.title}
                </Text>
              </Pressable>
            );
          }

          // Ring border color
          const ringColor = story.gradientColors ? story.gradientColors[0] : '#FF007A';

          return (
            <Pressable
              key={story.id}
              onPress={() => onStoryPress?.(story)}
              className="items-center w-[66px] active:opacity-75"
              accessibilityRole="button"
              accessibilityLabel={story.title}
            >
              {/* Outer Ring */}
              <View
                style={{ borderColor: ringColor, borderWidth: 2 }}
                className="w-[62px] h-[62px] rounded-full p-[2px] items-center justify-center"
              >
                {/* Inner Icon Container */}
                <View className="w-full h-full rounded-full items-center justify-center bg-background-light dark:bg-background">
                  <Ionicons
                    name={story.icon as any}
                    size={24}
                    color={isDark ? '#F2F3F5' : '#17191D'}
                  />
                </View>
              </View>

              <Text
                numberOfLines={1}
                className="mt-1.5 text-[11px] font-medium text-textSecondary-light dark:text-textSecondary text-center"
              >
                {story.title}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
};

export default React.memo(QuickAccessSection);

