import React from 'react';
import { ScrollView, View } from 'react-native';
import {
  Skeleton,
  SkeletonCard,
  SkeletonCircle,
  SkeletonText,
} from './Skeleton';

/**
 * Chat List Skeleton (for Chat tab / Direct Messages / Group Channels)
 */
export const ChatListSkeleton: React.FC = () => {
  return (
    <ScrollView
      showsVerticalScrollIndicator={false}
      contentContainerStyle={{ paddingVertical: 12 }}
      className="flex-1"
    >
      {[...Array(7)].map((_, i) => (
        <View
          key={`chat-skel-${i}`}
          className="flex-row items-center px-4 py-3 border-b border-border-light/40 dark:border-border/40"
        >
          {/* Avatar circle */}
          <SkeletonCircle size={52} className="mr-3.5" />

          {/* Chat details */}
          <View className="flex-1 justify-center">
            <View className="flex-row items-center justify-between mb-1.5">
              <SkeletonText width={130} height={15} />
              <SkeletonText width={45} height={11} />
            </View>
            <View className="flex-row items-center justify-between">
              <SkeletonText width="82%" height={12} />
              {i % 2 === 0 && (
                <Skeleton width={18} height={18} borderRadius={9} />
              )}
            </View>
          </View>
        </View>
      ))}
    </ScrollView>
  );
};

export const ChatMessagesSkeleton: React.FC = () => {
  return (
    <View className="flex-1 px-4 py-4 justify-end">
      {[...Array(6)].map((_, index) => {
        const isMine = index % 2 === 0;
        return (
          <View
            key={`message-skel-${index}`}
            className={`mb-4 ${isMine ? 'items-end' : 'items-start'}`}
          >
            <Skeleton
              width={isMine ? `${55 + index * 3}%` : `${45 + index * 4}%`}
              height={42 + (index % 2) * 12}
              borderRadius={18}
            />
            <SkeletonText width={42} height={9} className="mt-1" />
          </View>
        );
      })}
    </View>
  );
};

/**
 * Campus Screen Skeleton (Clubs, Announcements, Campus Delivery)
 */
export const CampusSkeleton: React.FC = () => {
  return (
    <ScrollView
      showsVerticalScrollIndicator={false}
      contentContainerStyle={{ padding: 16, paddingBottom: 32 }}
      className="flex-1"
    >
      {/* Featured Banner Skeleton */}
      <Skeleton width="100%" height={150} borderRadius={16} className="mb-5" />

      {/* Categories Horizontal Pills */}
      <View className="flex-row gap-2 mb-6">
        {[...Array(4)].map((_, i) => (
          <Skeleton key={`cat-skel-${i}`} width={80} height={34} borderRadius={17} />
        ))}
      </View>

      {/* Section Title */}
      <View className="flex-row justify-between items-center mb-3">
        <SkeletonText width={140} height={18} />
        <SkeletonText width={50} height={12} />
      </View>

      {/* Grid of Campus Cards */}
      <View className="gap-3">
        {[...Array(3)].map((_, i) => (
          <SkeletonCard key={`camp-card-${i}`}>
            <View className="flex-row items-center mb-3">
              <SkeletonCircle size={36} className="mr-3" />
              <View className="flex-1">
                <SkeletonText width="60%" height={14} />
                <SkeletonText width="40%" height={11} className="mt-1" />
              </View>
            </View>
            <SkeletonText width="95%" height={12} />
            <SkeletonText width="80%" height={12} className="mt-1.5" />
            <Skeleton width="100%" height={32} borderRadius={10} className="mt-3.5" />
          </SkeletonCard>
        ))}
      </View>
    </ScrollView>
  );
};

/**
 * Learn Screen Skeleton (Courses, Resources, Tutor Booking)
 */
export const LearnSkeleton: React.FC = () => {
  return (
    <ScrollView
      showsVerticalScrollIndicator={false}
      contentContainerStyle={{ padding: 16, paddingBottom: 32 }}
      className="flex-1"
    >
      {/* Search bar skeleton */}
      <Skeleton width="100%" height={44} borderRadius={12} className="mb-4" />

      {/* Tabs */}
      <View className="flex-row gap-3 mb-5">
        <Skeleton width={100} height={32} borderRadius={8} />
        <Skeleton width={100} height={32} borderRadius={8} />
        <Skeleton width={100} height={32} borderRadius={8} />
      </View>

      {/* Section Header */}
      <SkeletonText width={150} height={18} className="mb-3" />

      {/* Course Cards */}
      <View className="gap-3.5">
        {[...Array(3)].map((_, i) => (
          <SkeletonCard key={`learn-card-${i}`}>
            <View className="flex-row justify-between items-start mb-2.5">
              <View className="flex-1 mr-2">
                <Skeleton width={60} height={18} borderRadius={6} className="mb-2" />
                <SkeletonText width="85%" height={16} />
                <SkeletonText width="60%" height={12} className="mt-1" />
              </View>
              <Skeleton width={40} height={40} borderRadius={10} />
            </View>
            <SkeletonText width="92%" height={11} className="mt-2" />
            <View className="flex-row items-center justify-between mt-4 pt-2 border-t border-border-light/60 dark:border-border/60">
              <SkeletonText width={90} height={12} />
              <Skeleton width={85} height={28} borderRadius={8} />
            </View>
          </SkeletonCard>
        ))}
      </View>
    </ScrollView>
  );
};

/**
 * Lost & Found List Skeleton
 */
export const LostFoundListSkeleton: React.FC = () => {
  return (
    <ScrollView
      showsVerticalScrollIndicator={false}
      contentContainerStyle={{ padding: 16 }}
      className="flex-1"
    >
      {[...Array(6)].map((_, i) => (
        <SkeletonCard key={`lostfound-skel-${i}`} className="p-3.5 mb-3 flex-row items-start">
          {/* Item thumbnail placeholder */}
          <Skeleton width={80} height={80} borderRadius={12} className="mr-3.5" />

          {/* Item content placeholder */}
          <View className="flex-1 justify-between self-stretch py-0.5">
            <View>
              <View className="flex-row items-center gap-1.5 mb-2">
                <Skeleton width={50} height={16} borderRadius={10} />
                <Skeleton width={60} height={12} borderRadius={4} />
              </View>
              <SkeletonText width="85%" height={15} />
              <SkeletonText width="65%" height={12} className="mt-2" />
            </View>

            <View className="flex-row items-center justify-between mt-3">
              <Skeleton width={70} height={10} borderRadius={4} />
              <Skeleton width={60} height={10} borderRadius={4} />
            </View>
          </View>
        </SkeletonCard>
      ))}
    </ScrollView>
  );
};

