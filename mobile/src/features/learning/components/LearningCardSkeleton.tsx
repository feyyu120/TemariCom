import React from 'react';
import { View } from 'react-native';
import { Skeleton, SkeletonCircle, SkeletonText } from '@/components/common';
import { useTheme } from '@/theme';

export function LearningCardSkeleton() {
  const { colors } = useTheme();

  return (
    <View
      style={{
        backgroundColor: colors.surface,
        borderColor: colors.border,
      }}
      className="mx-4 mb-4 rounded-2xl border overflow-hidden shadow-xs"
    >
      {/* Media Banner Skeleton */}
      <Skeleton width="100%" height={176} borderRadius={0} />

      {/* Body Content Skeleton */}
      <View className="p-3.5">
        {/* Tags */}
        <View className="flex-row gap-2 mb-2">
          <Skeleton width={60} height={16} borderRadius={6} />
          <Skeleton width={80} height={16} borderRadius={6} />
        </View>

        {/* Title */}
        <SkeletonText width="85%" height={18} className="mb-2" />

        {/* Description snippet */}
        <SkeletonText width="65%" height={12} className="mb-3" />

        {/* Author row */}
        <View
          style={{ borderColor: colors.borderSubtle }}
          className="flex-row items-center justify-between mb-3 pt-2 border-t border-dashed"
        >
          <View className="flex-row items-center">
            <SkeletonCircle size={28} className="mr-2" />
            <View>
              <SkeletonText width={100} height={12} className="mb-1" />
              <SkeletonText width={70} height={10} />
            </View>
          </View>
          <Skeleton width={45} height={14} borderRadius={4} />
        </View>

        {/* Footer Actions */}
        <View
          style={{ borderColor: colors.borderSubtle }}
          className="flex-row items-center justify-between pt-2 border-t"
        >
          <View className="flex-row items-center gap-3">
            <Skeleton width={36} height={18} borderRadius={6} />
            <Skeleton width={36} height={18} borderRadius={6} />
          </View>
          <Skeleton width={75} height={28} borderRadius={8} />
        </View>
      </View>
    </View>
  );
}

