import React from 'react';
import { ScrollView, View } from 'react-native';
import {
  Skeleton,
  SkeletonCard,
  SkeletonCircle,
  SkeletonText,
} from '@/components/common/Skeleton';

export const HomeFeedSkeleton: React.FC = () => {
  return (
    <ScrollView
      showsVerticalScrollIndicator={false}
      contentContainerStyle={{ paddingBottom: 28 }}
      className="flex-1"
    >
      <View className="pt-2">
        {/* ================= 1. QUICK ACCESS SKELETON ================= */}
        <View className="mb-6">
          <View className="px-4 mb-3">
            <SkeletonText width={120} height={18} />
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ paddingHorizontal: 16, gap: 14 }}
          >
            {[...Array(6)].map((_, i) => (
              <View key={`story-skel-${i}`} className="items-center w-[66px]">
                <SkeletonCircle size={60} />
                <SkeletonText width={48} height={10} className="mt-2" />
              </View>
            ))}
          </ScrollView>
        </View>

        {/* ================= 2. OPPORTUNITIES CAROUSEL SKELETON ================= */}
        <View className="mb-6">
          <View className="flex-row items-center justify-between px-4 mb-3">
            <SkeletonText width={175} height={18} />
            <SkeletonText width={50} height={12} />
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ paddingHorizontal: 16, gap: 12 }}
          >
            {[...Array(3)].map((_, i) => (
              <View
                key={`opp-skel-${i}`}
                className="w-[230px] min-h-[250px] p-4 justify-between rounded-2xl bg-surface-light dark:bg-surface border border-border-light dark:border-border"
              >
                <View>
                  <View className="flex-row items-center justify-between">
                    <Skeleton width={80} height={20} borderRadius={6} />
                    <SkeletonCircle size={28} />
                  </View>

                  <SkeletonText width="85%" height={15} className="mt-3.5" />
                  <SkeletonText width="60%" height={13} className="mt-1.5" />

                  <SkeletonText width="95%" height={11} className="mt-3" />
                  <SkeletonText width="88%" height={11} className="mt-1.5" />
                  <SkeletonText width="70%" height={11} className="mt-1.5" />
                </View>

                <Skeleton width="100%" height={32} borderRadius={12} className="mt-4" />
              </View>
            ))}
          </ScrollView>
        </View>

        {/* ================= 3. FEED HEADER SKELETON ================= */}
        <View className="flex-row items-center justify-between px-4 mb-3">
          <SkeletonText width={110} height={18} />
          <SkeletonText width={80} height={14} />
        </View>

        {/* ================= 4. POST CARD 1 (CODE SNIPPET SKELETON) ================= */}
        <SkeletonCard className="mx-4 mb-3">
          {/* Author Header */}
          <View className="flex-row items-center justify-between mb-3">
            <View className="flex-row items-center flex-1">
              <SkeletonCircle size={40} className="mr-3" />
              <View className="flex-1">
                <SkeletonText width={130} height={14} />
                <SkeletonText width={160} height={11} className="mt-1.5" />
                <SkeletonText width={50} height={10} className="mt-1" />
              </View>
            </View>
            <Skeleton width={20} height={10} borderRadius={4} />
          </View>

          {/* Text lines */}
          <SkeletonText width="96%" height={14} className="mt-1" />
          <SkeletonText width="85%" height={14} className="mt-2" />
          <SkeletonText width="55%" height={14} className="mt-2" />

          {/* Code block box */}
          <Skeleton width="100%" height={105} borderRadius={12} className="my-3" />

          {/* Actions footer */}
          <View className="flex-row items-center justify-between pt-2 mt-1 border-t border-border-light/60 dark:border-border/60">
            <View className="flex-row items-center space-x-4">
              <Skeleton width={42} height={14} borderRadius={6} className="mr-3" />
              <Skeleton width={42} height={14} borderRadius={6} className="mr-3" />
              <Skeleton width={42} height={14} borderRadius={6} className="mr-3" />
              <Skeleton width={42} height={14} borderRadius={6} />
            </View>
            <Skeleton width={18} height={18} borderRadius={4} />
          </View>
        </SkeletonCard>

        {/* ================= 5. POST CARD 2 (IMAGE GALLERY SKELETON) ================= */}
        <SkeletonCard className="mx-4 mb-3">
          {/* Author Header */}
          <View className="flex-row items-center justify-between mb-3">
            <View className="flex-row items-center flex-1">
              <SkeletonCircle size={40} className="mr-3" />
              <View className="flex-1">
                <SkeletonText width={120} height={14} />
                <SkeletonText width={140} height={11} className="mt-1.5" />
                <SkeletonText width={45} height={10} className="mt-1" />
              </View>
            </View>
            <Skeleton width={20} height={10} borderRadius={4} />
          </View>

          {/* Text lines */}
          <SkeletonText width="90%" height={14} className="mt-1" />
          <SkeletonText width="75%" height={14} className="mt-2" />

          {/* 3 Images Gallery Grid */}
          <View className="flex-row gap-2 my-3">
            <Skeleton className="flex-1 h-[105px]" borderRadius={10} />
            <Skeleton className="flex-1 h-[105px]" borderRadius={10} />
            <Skeleton className="flex-1 h-[105px]" borderRadius={10} />
          </View>

          {/* Actions footer */}
          <View className="flex-row items-center justify-between pt-2 mt-1 border-t border-border-light/60 dark:border-border/60">
            <View className="flex-row items-center space-x-4">
              <Skeleton width={42} height={14} borderRadius={6} className="mr-3" />
              <Skeleton width={42} height={14} borderRadius={6} className="mr-3" />
              <Skeleton width={42} height={14} borderRadius={6} className="mr-3" />
              <Skeleton width={42} height={14} borderRadius={6} />
            </View>
            <Skeleton width={18} height={18} borderRadius={4} />
          </View>
        </SkeletonCard>
      </View>
    </ScrollView>
  );
};

export default React.memo(HomeFeedSkeleton);

