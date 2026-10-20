import React from 'react';
import { Dimensions, ScrollView, View } from 'react-native';
import {
  Skeleton,
  SkeletonCircle,
  SkeletonText,
} from '@/components/common/Skeleton';

export const HomeFeedSkeleton: React.FC = () => {
  const windowWidth = Dimensions.get('window').width;
  const CARD_WIDTH = Math.min(windowWidth - 32, 420);
  const GAP = 12;

  return (
    <ScrollView
      showsVerticalScrollIndicator={false}
      contentContainerStyle={{ paddingBottom: 28 }}
      className="flex-1"
    >
      <View className="pt-2">
        {/* ================= 1. ANNOUNCEMENTS CAROUSEL SKELETON ================= */}
        <View className="mb-4">
          {/* Header Row: Announcements & See all > */}
          <View className="flex-row items-center justify-between px-4 mb-3">
            <SkeletonText width={130} height={17} />
            <SkeletonText width={55} height={13} />
          </View>

          {/* Horizontal Announcements Cards */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ paddingHorizontal: 16, gap: GAP }}
          >
            {[...Array(2)].map((_, i) => (
              <View
                key={`ann-skel-${i}`}
                style={{ width: CARD_WIDTH }}
                className="min-h-[175px] p-4 justify-between rounded-2xl border bg-surface-light dark:bg-surface border-border-light dark:border-border"
              >
                <View>
                  {/* Top Badge + Date */}
                  <View className="flex-row items-center justify-between mb-3">
                    <Skeleton width={68} height={18} borderRadius={6} />
                    <Skeleton width={52} height={12} borderRadius={4} />
                  </View>

                  {/* Institution / Author Row */}
                  <View className="flex-row items-center mb-2.5">
                    <SkeletonCircle size={22} className="mr-2" />
                    <SkeletonText width={120} height={13} />
                    <SkeletonCircle size={14} className="ml-1.5" />
                  </View>

                  {/* Announcement Title */}
                  <SkeletonText width="88%" height={15} className="mt-1" />

                  {/* Announcement Excerpt */}
                  <SkeletonText width="96%" height={12} className="mt-2" />
                  <SkeletonText width="72%" height={12} className="mt-1.5" />
                </View>

                {/* Footer Read More / Action */}
                <View className="flex-row items-center justify-between pt-2.5 mt-2 border-t border-border-light/50 dark:border-border/50">
                  <SkeletonText width={75} height={11} />
                  <SkeletonCircle size={16} />
                </View>
              </View>
            ))}
          </ScrollView>
        </View>

        {/* ================= 2. FEED HEADER SKELETON ================= */}
        <View className="flex-row items-center justify-between px-4 mb-3">
          <SkeletonText width={60} height={18} />
          <SkeletonText width={75} height={16} />
        </View>

        {/* ================= 3. POST CARD 1 (CODE SNIPPET SKELETON) ================= */}
        <View className="p-4 mx-4 mb-3 rounded-2xl border bg-surface-light dark:bg-surface border-border-light dark:border-border">
          {/* Author Header */}
          <View className="flex-row items-center justify-between mb-3">
            <View className="flex-row items-center flex-1">
              <SkeletonCircle size={40} className="mr-3" />
              <View className="flex-1">
                <View className="flex-row items-center">
                  <SkeletonText width={125} height={15} />
                  <SkeletonCircle size={14} className="ml-1" />
                </View>
                <SkeletonText width={140} height={11} className="mt-1.5" />
              </View>
            </View>
            <Skeleton width={20} height={12} borderRadius={4} />
          </View>

          {/* Post Content Lines */}
          <SkeletonText width="96%" height={14} className="mt-1" />
          <SkeletonText width="85%" height={14} className="mt-2" />
          <SkeletonText width="55%" height={14} className="mt-2" />

          {/* Code block box */}
          <Skeleton width="100%" height={95} borderRadius={12} className="my-3" />

          {/* Actions Footer */}
          <View className="flex-row items-center justify-between pt-2.5 mt-1 border-t border-border-light/60 dark:border-border/60">
            <View className="flex-row items-center">
              <Skeleton width={42} height={14} borderRadius={6} className="mr-4" />
              <Skeleton width={42} height={14} borderRadius={6} className="mr-4" />
              <Skeleton width={42} height={14} borderRadius={6} className="mr-4" />
              <Skeleton width={42} height={14} borderRadius={6} />
            </View>
            <Skeleton width={18} height={18} borderRadius={4} />
          </View>
        </View>

        {/* ================= 4. POST CARD 2 (IMAGE GALLERY SKELETON) ================= */}
        <View className="p-4 mx-4 mb-3 rounded-2xl border bg-surface-light dark:bg-surface border-border-light dark:border-border">
          {/* Author Header */}
          <View className="flex-row items-center justify-between mb-3">
            <View className="flex-row items-center flex-1">
              <SkeletonCircle size={40} className="mr-3" />
              <View className="flex-1">
                <SkeletonText width={135} height={15} />
                <SkeletonText width={130} height={11} className="mt-1.5" />
              </View>
            </View>
            <Skeleton width={20} height={12} borderRadius={4} />
          </View>

          {/* Post Content Lines */}
          <SkeletonText width="92%" height={14} className="mt-1" />
          <SkeletonText width="74%" height={14} className="mt-2" />

          {/* 3 Images Gallery Grid */}
          <View className="flex-row gap-2 my-3">
            <Skeleton className="flex-1 h-[105px]" borderRadius={10} />
            <Skeleton className="flex-1 h-[105px]" borderRadius={10} />
            <Skeleton className="flex-1 h-[105px]" borderRadius={10} />
          </View>

          {/* Actions Footer */}
          <View className="flex-row items-center justify-between pt-2.5 mt-1 border-t border-border-light/60 dark:border-border/60">
            <View className="flex-row items-center">
              <Skeleton width={42} height={14} borderRadius={6} className="mr-4" />
              <Skeleton width={42} height={14} borderRadius={6} className="mr-4" />
              <Skeleton width={42} height={14} borderRadius={6} className="mr-4" />
              <Skeleton width={42} height={14} borderRadius={6} />
            </View>
            <Skeleton width={18} height={18} borderRadius={4} />
          </View>
        </View>

        {/* ================= 5. POST CARD 3 (TEXT DISCUSSION SKELETON) ================= */}
        <View className="p-4 mx-4 mb-3 rounded-2xl border bg-surface-light dark:bg-surface border-border-light dark:border-border">
          {/* Author Header */}
          <View className="flex-row items-center justify-between mb-3">
            <View className="flex-row items-center flex-1">
              <SkeletonCircle size={40} className="mr-3" />
              <View className="flex-1">
                <View className="flex-row items-center">
                  <SkeletonText width={115} height={15} />
                  <SkeletonCircle size={14} className="ml-1" />
                </View>
                <SkeletonText width={120} height={11} className="mt-1.5" />
              </View>
            </View>
            <Skeleton width={20} height={12} borderRadius={4} />
          </View>

          {/* Post Content Lines */}
          <SkeletonText width="98%" height={14} className="mt-1" />
          <SkeletonText width="90%" height={14} className="mt-2" />
          <SkeletonText width="80%" height={14} className="mt-2" />
          <SkeletonText width="48%" height={14} className="mt-2" />

          {/* Actions Footer */}
          <View className="flex-row items-center justify-between pt-2.5 mt-3 border-t border-border-light/60 dark:border-border/60">
            <View className="flex-row items-center">
              <Skeleton width={42} height={14} borderRadius={6} className="mr-4" />
              <Skeleton width={42} height={14} borderRadius={6} className="mr-4" />
              <Skeleton width={42} height={14} borderRadius={6} className="mr-4" />
              <Skeleton width={42} height={14} borderRadius={6} />
            </View>
            <Skeleton width={18} height={18} borderRadius={4} />
          </View>
        </View>
      </View>
    </ScrollView>
  );
};

export default React.memo(HomeFeedSkeleton);
