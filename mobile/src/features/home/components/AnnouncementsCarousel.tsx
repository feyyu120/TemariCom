import React, { useCallback, useRef, useState } from 'react';
import {
  Dimensions,
  Image,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Pressable,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { VerificationBadge } from '@/components/common/VerificationBadge';
import { useTheme } from '@/theme';
import { Announcement } from '../types';

interface AnnouncementsCarouselProps {
  announcements: Announcement[];
  onAnnouncementPress?: (ann: Announcement) => void;
  onSeeAllPress?: () => void;
}

export const AnnouncementsCarousel: React.FC<AnnouncementsCarouselProps> = ({
  announcements,
  onAnnouncementPress,
  onSeeAllPress,
}) => {
  const { colors, isDark, shadows } = useTheme();
  const scrollRef = useRef<any>(null);
  const [currentIndex, setCurrentIndex] = useState(0);

  const windowWidth = Dimensions.get('window').width;
  const CARD_WIDTH = windowWidth - 32;
  const GAP = 12;

  const handleNext = useCallback(() => {
    if (!announcements || announcements.length <= 1) return;
    const nextIndex = (currentIndex + 1) % announcements.length;
    scrollRef.current?.scrollTo({
      x: nextIndex * (CARD_WIDTH + GAP),
      animated: true,
    });
    setCurrentIndex(nextIndex);
  }, [currentIndex, announcements, CARD_WIDTH]);

  const handleScrollEnd = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      const offset = e.nativeEvent.contentOffset.x;
      const index = Math.round(offset / (CARD_WIDTH + GAP));
      setCurrentIndex(Math.max(0, Math.min(index, announcements.length - 1)));
    },
    [CARD_WIDTH, announcements.length]
  );

  if (!announcements || announcements.length === 0) {
    return null;
  }

  return (
    <View className="mb-2">
      {/* Section Header: Announcements & See all > */}
      <View className="flex-row items-center justify-between px-4 mb-1">
        <Text
          style={{ color: colors.textPrimary }}
          className="text-base font-bold tracking-tight text-textPrimary-light dark:text-textPrimary"
        >
          Announcements
        </Text>
        <Pressable
          onPress={onSeeAllPress}
          className="flex-row items-center py-1 pl-2 active:opacity-70"
          accessibilityRole="button"
          accessibilityLabel="See all announcements"
        >
          <Text
            style={{ color: colors.textSecondary }}
            className="mr-0.5 text-xs font-semibold text-textSecondary-light dark:text-textSecondary"
          >
            See all
          </Text>
          <Ionicons
            name="chevron-forward"
            size={14}
            color={colors.textSecondary}
          />
        </Pressable>
      </View>

      {/* Carousel Container with Overlapping Next Chevron */}
      <View className="relative">
        {/* Horizontal Announcements ScrollView */}
        <ScrollView
          ref={scrollRef}
          horizontal
          showsHorizontalScrollIndicator={false}
          snapToInterval={CARD_WIDTH + GAP}
          decelerationRate="fast"
          onMomentumScrollEnd={handleScrollEnd}
          contentContainerStyle={{ paddingHorizontal: 16, paddingVertical: 8, gap: GAP }}
        >
          {announcements.map((ann) => (
            <View
              key={ann.id}
              style={[
                shadows.card,
                {
                  width: CARD_WIDTH,
                  backgroundColor: colors.surface,
                },
              ]}
              className="min-h-[175px] p-4 justify-between rounded-2xl bg-surface-light dark:bg-surface"
            >
              <View>
                {/* Card Top: OFFICIAL Badge + Date */}
                <View className="flex-row items-center justify-between mb-3">
                  <View
                    style={{
                      backgroundColor: isDark ? '#26282E' : '#E5E7EB',
                      borderColor: isDark ? '#374151' : '#D1D5DB',
                    }}
                    className="px-2 py-0.5 rounded-md border"
                  >
                    <Text
                      style={{ color: isDark ? '#E5E7EB' : '#1F2937' }}
                      className="text-[10px] font-bold tracking-wider uppercase"
                    >
                      {ann.badgeLabel || 'OFFICIAL'}
                    </Text>
                  </View>

                  {ann.date && (
                    <Text
                      style={{ color: colors.textSecondary }}
                      className="text-xs font-medium text-textSecondary-light dark:text-textSecondary"
                    >
                      {ann.date}
                    </Text>
                  )}
                </View>

                {/* Institution / Org Row: Circular Logo + Org Name + Verified Check near name */}
                <View className="flex-row items-center mb-2.5">
                  {ann.orgLogoUrl ? (
                    <Image
                      source={
                        typeof ann.orgLogoUrl === 'string'
                          ? { uri: ann.orgLogoUrl }
                          : ann.orgLogoUrl
                      }
                      className="w-8 h-8 rounded-full mr-2.5"
                      resizeMode="cover"
                    />
                  ) : (
                    <View
                      style={{ backgroundColor: ann.orgLogoBg || (isDark ? '#1F2430' : '#E2E8F0') }}
                      className="w-8 h-8 rounded-full items-center justify-center mr-2.5 shadow-sm"
                    >
                      <Ionicons
                        name="person"
                        size={15}
                        color={isDark ? '#9CA3AF' : '#64748B'}
                      />
                    </View>
                  )}

                  <View className="flex-row items-center flex-1 min-w-0">
                    <Text
                      numberOfLines={1}
                      style={{ color: colors.textPrimary }}
                      className="text-[16px] font-bold text-textPrimary-light dark:text-textPrimary shrink"
                    >
                      {ann.organization}
                    </Text>

                    {ann.isOfficial && (
                      <VerificationBadge size={16} className="ml-1 shrink-0" />
                    )}
                  </View>
                </View>

                {/* Title (16px font-bold, distinct color separated from name) */}
                <Text
                  numberOfLines={2}
                  style={{ color: isDark ? '#60A5FA' : '#0284C7' }}
                  className="text-[16px] font-bold tracking-tight leading-snug mb-1.5"
                >
                  {ann.title}
                </Text>

                {/* Bio / Description with ellipsis '...' sign (textSecondary color) */}
                <Text
                  numberOfLines={2}
                  style={{ color: colors.textSecondary }}
                  className="text-[14px] leading-relaxed"
                >
                  {ann.subtitle || ann.description || `${ann.title} for verified university students and campus faculty...`}
                </Text>
              </View>

              {/* Action Button: View Details */}
              <Pressable
                onPress={() => onAnnouncementPress?.(ann)}
                accessibilityRole="button"
                accessibilityLabel={`${ann.actionText || 'View Details'} for ${ann.title}`}
                style={[
                  shadows.card,
                  {
                    backgroundColor: colors.active,
                  },
                ]}
                className="w-full py-2.5 mt-4 rounded-xl items-center justify-center active:opacity-75"
              >
                <Text
                  style={{ color: colors.activeText }}
                  className="text-xs font-semibold"
                >
                  {ann.actionText || 'View Details'}
                </Text>
              </Pressable>
            </View>
          ))}
        </ScrollView>

        {/* Overlapping Floating Next '>' Button */}
        {announcements.length > 1 && (
          <Pressable
            onPress={handleNext}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            style={{
              position: 'absolute',
              right: 22,
              top: '50%',
              transform: [{ translateY: -16 }],
              backgroundColor: isDark ? 'rgba(23, 26, 32, 0.94)' : 'rgba(255, 255, 255, 0.94)',
              borderColor: colors.border,
              shadowColor: '#000',
              shadowOffset: { width: 0, height: 2 },
              shadowOpacity: 0.25,
              shadowRadius: 4,
              elevation: 5,
            }}
            className="w-8 h-8 rounded-full items-center justify-center border z-20 active:opacity-75"
            accessibilityRole="button"
            accessibilityLabel="Next announcement"
          >
            <Ionicons
              name="chevron-forward"
              size={18}
              color={colors.textPrimary}
            />
          </Pressable>
        )}
      </View>
    </View>
  );
};

export default React.memo(AnnouncementsCarousel);

