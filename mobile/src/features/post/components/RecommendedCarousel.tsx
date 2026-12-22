import React from 'react';
import { ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/theme';
import { RecommendedCourse } from '@/features/post/types';

interface RecommendedCarouselProps {
  courses?: RecommendedCourse[];
  onSelectCourse: (course: RecommendedCourse) => void;
  onPersonalizePress?: () => void;
}

export function RecommendedCarousel({
  courses = [],
  onSelectCourse,
  onPersonalizePress,
}: RecommendedCarouselProps) {
  const { colors, shadows } = useTheme();

  if (courses.length === 0) {
    return null;
  }

  return (
    <View className="py-2 mb-2">
      <View className="flex-row items-center justify-between px-4 mb-2.5">
        <Text
          style={{ color: colors.textPrimary }}
          className="text-base font-bold tracking-tight"
        >
          Recommended For You
        </Text>
        <TouchableOpacity
          activeOpacity={0.7}
          onPress={onPersonalizePress}
          className="flex-row items-center"
        >
          <Text
            style={{ color: colors.textSecondary }}
            className="text-xs font-medium mr-1"
          >
            Personalize
          </Text>
          <Ionicons
            name="chevron-forward"
            size={14}
            color={colors.textSecondary}
          />
        </TouchableOpacity>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: 16, gap: 12 }}
      >
        {courses.map((course) => {
          return (
            <TouchableOpacity
              key={course.id}
              activeOpacity={0.8}
              onPress={() => onSelectCourse(course)}
              style={[
                shadows.card,
                {
                  backgroundColor: colors.surface,
                  width: 170,
                },
              ]}
              className="p-3.5 rounded-2xl justify-between"
            >
              <View className="flex-row items-center justify-between mb-3">
                <View
                  style={{ backgroundColor: colors.surfaceElevated }}
                  className="w-8 h-8 rounded-lg items-center justify-center"
                >
                  <Ionicons
                    name={course.iconName as any}
                    size={18}
                    color={colors.textPrimary}
                  />
                </View>
                <View
                  style={{
                    backgroundColor: colors.surfaceElevated,
                    borderColor: colors.borderSubtle,
                  }}
                  className="px-2 py-0.5 rounded-full border"
                >
                  <Text
                    style={{ color: colors.textSecondary }}
                    className="text-[10px] font-semibold"
                  >
                    {course.levelBadge}
                  </Text>
                </View>
              </View>

              <View>
                <Text
                  numberOfLines={2}
                  style={{ color: colors.textPrimary }}
                  className="text-sm font-bold leading-snug mb-1"
                >
                  {course.title}
                </Text>
                <Text
                  numberOfLines={1}
                  style={{ color: colors.textTertiary }}
                  className="text-[11px] font-medium"
                >
                  {course.category}
                </Text>
              </View>
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </View>
  );
}
