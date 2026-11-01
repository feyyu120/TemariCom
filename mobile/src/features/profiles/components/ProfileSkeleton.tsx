import React from 'react';
import { ScrollView, View } from 'react-native';
import {
  Skeleton,
  SkeletonCard,
  SkeletonCircle,
  SkeletonText,
} from '@/components/common/Skeleton';

const ProfileSkeleton: React.FC = () => {
  return (
    <ScrollView
      showsVerticalScrollIndicator={false}
      contentContainerStyle={{ paddingBottom: 50 }}
      className="flex-1"
    >
      {/* ProfileHeader: follower count, centered avatar, following count */}
      <View className="items-center px-4 pt-2 pb-4">
        <View className="w-full flex-row items-center justify-between px-6 mb-3">
          <View className="items-center min-w-[70px]">
            <SkeletonText width={38} height={24} />
            <SkeletonText width={58} height={12} className="mt-1.5" />
          </View>
          <SkeletonCircle size={96} />
          <View className="items-center min-w-[70px]">
            <SkeletonText width={38} height={24} />
            <SkeletonText width={58} height={12} className="mt-1.5" />
          </View>
        </View>
        <SkeletonText width={150} height={22} className="mt-1" />
        <SkeletonText width="72%" height={13} className="mt-3" />
        <SkeletonText width="55%" height={13} className="mt-1.5" />
      </View>

      {/* AcademicInfoCards: four equal cards */}
      <View className="flex-row items-center justify-between px-4 my-2">
        {[...Array(4)].map((_, index) => (
          <SkeletonCard
            key={`profile-academic-${index}`}
            className="flex-1 items-center justify-center py-3.5 px-1 mx-1 rounded-2xl"
          >
            <Skeleton width={20} height={20} borderRadius={10} />
            <SkeletonText width="78%" height={11} className="mt-2" />
            <SkeletonText width="58%" height={10} className="mt-1" />
          </SkeletonCard>
        ))}
      </View>

      {/* ProfileQuickAccess */}
      <View className="px-4 mt-3 mb-2">
        <SkeletonText width={92} height={14} className="mb-2 px-1" />
        <SkeletonCard className="flex-row items-center justify-between py-3.5 px-4 rounded-2xl">
          <View className="flex-row items-center">
            <Skeleton width={20} height={20} borderRadius={10} />
            <SkeletonText width={145} height={14} className="ml-3" />
          </View>
          <SkeletonText width={42} height={12} />
        </SkeletonCard>
      </View>

      {/* ProfileTabs */}
      <View className="flex-row items-center justify-around mt-4 pb-3 border-b border-border-light/60 dark:border-border/60">
        {[...Array(2)].map((_, index) => (
          <View key={`profile-tab-${index}`} className="flex-1 items-center">
            <SkeletonText width={62} height={14} />
          </View>
        ))}
      </View>

      {/* Empty posts state */}
      <View className="py-14 items-center justify-center px-8">
        <SkeletonCircle size={56} />
        <SkeletonText width={90} height={14} className="mt-3" />
        <SkeletonText width="78%" height={12} className="mt-2" />
        <SkeletonText width="62%" height={12} className="mt-1.5" />
      </View>
    </ScrollView>
  );
};

export default React.memo(ProfileSkeleton);
