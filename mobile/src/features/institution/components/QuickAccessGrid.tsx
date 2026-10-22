import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { useTheme } from '@/theme';
import { QUICK_ACCESS_ITEMS } from '../data/mockInstitutions';
import { QuickAccessAction } from '../types';

interface QuickAccessGridProps {
  onActionPress?: (action: QuickAccessAction) => void;
}

export const QuickAccessGrid: React.FC<QuickAccessGridProps> = ({ onActionPress }) => {
  const { colors, isDark } = useTheme();

  const handlePress = (item: QuickAccessAction) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    if (item.id === 'lost_item') {
      router.push('/(tabs)/lostfound' as any);
      return;
    }
    onActionPress?.(item);
  };

  return (
    <View className="px-4 py-2">
      {/* Section Header */}
      <View className="flex-row items-center justify-between mb-3">
        <Text
          style={{ color: colors.textPrimary }}
          className="text-lg font-extrabold tracking-tight"
        >
          Quick Access
        </Text>
        <Pressable
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          className="flex-row items-center"
        >
          <Text style={{ color: colors.textSecondary }} className="text-xs font-semibold">
            See all
          </Text>
          <Ionicons
            name="chevron-forward"
            size={14}
            color={colors.textSecondary}
            style={{ marginLeft: 2 }}
          />
        </Pressable>
      </View>

      {/* 4 Quick Access Cards Grid */}
      <View className="flex-row justify-between gap-2.5">
        {QUICK_ACCESS_ITEMS.map((item) => (
          <Pressable
            key={item.id}
            onPress={() => handlePress(item)}
            style={{
              backgroundColor: isDark ? '#141720' : '#FFFFFF',
              borderColor: isDark ? '#232836' : '#E2E8F0',
            }}
            className="flex-1 py-4 px-2 rounded-2xl border items-center justify-center active:opacity-75 shadow-sm"
          >
            {/* Icon Container */}
            <View className="mb-2.5 items-center justify-center">
              <Ionicons
                name={item.iconName as any}
                size={26}
                color={isDark ? '#E2E8F0' : '#1E293B'}
              />
            </View>

            {/* Title */}
            <Text
              style={{ color: colors.textPrimary }}
              className="text-xs font-bold text-center mb-1"
              numberOfLines={1}
            >
              {item.title}
            </Text>

            {/* Subtitle */}
            <Text
              style={{ color: colors.textSecondary }}
              className="text-[10px] text-center leading-3 max-w-[70px]"
              numberOfLines={2}
            >
              {item.subtitle}
            </Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
};

