import React from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/theme';
import { Opportunity } from '../types';

interface OpportunitiesCarouselProps {
  opportunities: Opportunity[];
  onOpportunityPress?: (opp: Opportunity) => void;
  onSeeAllPress?: () => void;
}

export const OpportunitiesCarousel: React.FC<OpportunitiesCarouselProps> = ({
  opportunities,
  onOpportunityPress,
  onSeeAllPress,
}) => {
  const { colors, isDark } = useTheme();

  return (
    <View className="mb-6">
      {/* Section Header */}
      <View className="flex-row items-center justify-between px-4 mb-3">
        <Text className="text-base font-bold tracking-tight text-textPrimary-light dark:text-textPrimary">
          Official & Opportunities
        </Text>
        <Pressable
          onPress={onSeeAllPress}
          className="flex-row items-center py-1 pl-2 active:opacity-70"
          accessibilityRole="button"
          accessibilityLabel="See all official notices and opportunities"
        >
          <Text className="mr-0.5 text-xs font-semibold text-textSecondary-light dark:text-textSecondary">
            See all
          </Text>
          <Ionicons
            name="chevron-forward"
            size={14}
            color={isDark ? colors.textSecondary : colors.textSecondary}
          />
        </Pressable>
      </View>

      {/* Cards Carousel */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: 16, gap: 12 }}
      >
        {opportunities.map((opp) => {
          const isSponsored = opp.type === 'sponsored';
          const isScholarship = opp.type === 'scholarship';
          const isInternship = opp.type === 'internship';

          return (
            <View
              key={opp.id}
              className="w-[230px] min-h-[250px] p-4 justify-between rounded-2xl bg-surface-light dark:bg-surface border border-border-light dark:border-border"
            >
              {/* Card Top: Badge + Org Logo Emblem */}
              <View>
                <View className="flex-row items-center justify-between">
                  {/* Badge */}
                  {isScholarship ? (
                    <View className="flex-row items-center px-2 py-0.5 rounded-md bg-emerald-500/10 border border-emerald-500/30">
                      <Ionicons name="school" size={11} color="#10B981" />
                      <Text className="ml-1 text-[10px] font-bold tracking-wider text-emerald-500 uppercase">
                        {opp.badgeLabel}
                      </Text>
                    </View>
                  ) : isInternship ? (
                    <View className="flex-row items-center px-2 py-0.5 rounded-md bg-amber-500/10 border border-amber-500/30">
                      <Ionicons name="briefcase" size={11} color="#F59E0B" />
                      <Text className="ml-1 text-[10px] font-bold tracking-wider text-amber-500 uppercase">
                        {opp.badgeLabel}
                      </Text>
                    </View>
                  ) : isSponsored ? (
                    <View className="flex-row items-center px-2 py-0.5 rounded-md bg-indigo-500/10 border border-indigo-500/30">
                      <Ionicons name="sparkles" size={11} color="#818CF8" />
                      <Text className="ml-1 text-[10px] font-bold tracking-wider text-indigo-400 uppercase">
                        {opp.badgeLabel}
                      </Text>
                    </View>
                  ) : (
                    <View className="px-2 py-0.5 rounded-md bg-surface-elevated-light dark:bg-[#1A1E27] border border-border-light dark:border-[#2D3342]">
                      <Text className="text-[10px] font-bold tracking-wider text-textPrimary-light dark:text-textPrimary uppercase">
                        {opp.badgeLabel}
                      </Text>
                    </View>
                  )}

                  {/* Circular Org Emblem */}
                  <View
                    style={{ backgroundColor: opp.orgLogoBg || '#1D3557' }}
                    className="w-7 h-7 rounded-full items-center justify-center shadow-sm"
                  >
                    <Text className="text-[10px] font-bold text-white">
                      {opp.orgInitials || opp.organization.slice(0, 2).toUpperCase()}
                    </Text>
                  </View>
                </View>

                {/* Content Info */}
                <Text
                  numberOfLines={2}
                  className="mt-3 text-sm font-bold tracking-tight text-textPrimary-light dark:text-textPrimary"
                >
                  {opp.title}
                </Text>

                {opp.subtitle && (
                  <Text
                    numberOfLines={1}
                    className="mt-1 text-xs font-semibold text-textSecondary-light dark:text-textSecondary"
                  >
                    {opp.subtitle}
                  </Text>
                )}

                <Text
                  numberOfLines={3}
                  className="mt-1.5 text-[11px] leading-relaxed text-textSecondary-light dark:text-textSecondary"
                >
                  {opp.description}
                </Text>

                {opp.deadline && (
                  <Text className="mt-2 text-[11px] font-semibold text-amber-500 dark:text-amber-400">
                    {opp.deadline}
                  </Text>
                )}

                {opp.footerText && (
                  <Text className="mt-2 text-[10px] text-textTertiary-light dark:text-textTertiary">
                    {opp.footerText}
                  </Text>
                )}
              </View>

              {/* Action Button */}
              <Pressable
                onPress={() => onOpportunityPress?.(opp)}
                accessibilityRole="button"
                accessibilityLabel={`${opp.actionText} for ${opp.title}`}
                className={`w-full py-2 mt-4 rounded-xl items-center justify-center active:opacity-75 ${
                  opp.actionVariant === 'primary'
                    ? 'bg-[#1C263A] border border-blue-500/40'
                    : 'bg-surface-elevated-light dark:bg-surface-elevated border border-border-light dark:border-border'
                }`}
              >
                <Text
                  className={`text-xs font-semibold ${
                    opp.actionVariant === 'primary'
                      ? 'text-blue-400'
                      : 'text-textPrimary-light dark:text-textPrimary'
                  }`}
                >
                  {opp.actionText}
                </Text>
              </Pressable>
            </View>
          );
        })}
      </ScrollView>
    </View>
  );
};

export default React.memo(OpportunitiesCarousel);

