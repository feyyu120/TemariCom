import React from 'react';
import { View } from 'react-native';
import { useTheme } from '@/theme';

export function TutorCardSkeleton() {
  const { colors, isDark } = useTheme();
  const shimmerBg = isDark ? 'rgba(255, 255, 255, 0.06)' : 'rgba(0, 0, 0, 0.05)';

  return (
    <View
      style={{
        backgroundColor: colors.surface,
        borderColor: colors.border,
      }}
      className="mx-4 mb-4 p-4 rounded-2xl border"
    >
      {/* Top Header Row */}
      <View className="flex-row items-center">
        {/* Avatar skeleton */}
        <View
          style={{ backgroundColor: shimmerBg }}
          className="w-14 h-14 rounded-full mr-3.5"
        />

        <View className="flex-1">
          <View
            style={{ backgroundColor: shimmerBg }}
            className="w-32 h-4 rounded-md mb-2"
          />
          <View
            style={{ backgroundColor: shimmerBg }}
            className="w-48 h-3 rounded-md"
          />
        </View>
      </View>

      {/* Bio skeleton lines */}
      <View className="mt-3">
        <View
          style={{ backgroundColor: shimmerBg }}
          className="w-full h-3 rounded-md mb-1.5"
        />
        <View
          style={{ backgroundColor: shimmerBg }}
          className="w-3/4 h-3 rounded-md"
        />
      </View>

      {/* Badges skeleton row */}
      <View className="flex-row items-center mt-3 gap-2">
        <View
          style={{ backgroundColor: shimmerBg }}
          className="w-24 h-6 rounded-full"
        />
        <View
          style={{ backgroundColor: shimmerBg }}
          className="w-16 h-6 rounded-full"
        />
        <View
          style={{ backgroundColor: shimmerBg }}
          className="w-28 h-6 rounded-full"
        />
      </View>

      {/* Divider */}
      <View
        style={{ backgroundColor: colors.borderSubtle }}
        className="h-px w-full my-3.5"
      />

      {/* Bottom Row */}
      <View className="flex-row items-center justify-between">
        <View
          style={{ backgroundColor: shimmerBg }}
          className="w-24 h-4 rounded-md"
        />
        <View className="flex-row gap-2">
          <View
            style={{ backgroundColor: shimmerBg }}
            className="w-24 h-8 rounded-xl"
          />
          <View
            style={{ backgroundColor: shimmerBg }}
            className="w-16 h-8 rounded-xl"
          />
        </View>
      </View>
    </View>
  );
}

