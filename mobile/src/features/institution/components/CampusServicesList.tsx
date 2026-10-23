import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useTheme } from '@/theme';
import { CAMPUS_SERVICES } from '../data/mockInstitutions';
import { CampusServiceItem } from '../types';

interface CampusServicesListProps {
  onServicePress?: (service: CampusServiceItem) => void;
  onSeeAllPress?: () => void;
}

export const CampusServicesList: React.FC<CampusServicesListProps> = ({
  onServicePress,
  onSeeAllPress,
}) => {
  const { colors, isDark } = useTheme();

  const handlePress = (item: CampusServiceItem) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    onServicePress?.(item);
  };

  return (
    <View className="px-4 py-3">
      {/* Section Header */}
      <View className="flex-row items-center justify-between mb-3">
        <Text
          style={{ color: colors.textPrimary }}
          className="text-lg font-extrabold tracking-tight"
        >
          Campus Services
        </Text>
        <Pressable
          onPress={onSeeAllPress}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          className="flex-row items-center active:opacity-70"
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

      {/* Services List */}
      <View
        style={{
          backgroundColor: isDark ? '#141720' : '#FFFFFF',
          borderColor: isDark ? '#232838' : '#E2E8F0',
        }}
        className="rounded-3xl border overflow-hidden p-2 shadow-sm"
      >
        {CAMPUS_SERVICES.map((item, index) => (
          <Pressable
            key={item.id}
            onPress={() => handlePress(item)}
            style={{
              borderBottomColor: isDark ? '#1F2430' : '#F1F5F9',
              borderBottomWidth: index < CAMPUS_SERVICES.length - 1 ? 1 : 0,
            }}
            className="flex-row items-center justify-between p-3 active:opacity-75"
          >
            {/* Left Icon in Colored Container */}
            <View className="flex-row items-center flex-1 pr-3">
              <View
                style={{
                  backgroundColor: item.iconBgColor || (isDark ? '#232838' : '#F1F5F9'),
                }}
                className="w-11 h-11 rounded-2xl items-center justify-center mr-3.5"
              >
                <Ionicons
                  name={item.iconName as any}
                  size={20}
                  color={item.iconColor || colors.active}
                />
              </View>

              {/* Title & Subtitle */}
              <View className="flex-1">
                <Text
                  style={{ color: colors.textPrimary }}
                  className="text-sm font-bold mb-0.5"
                  numberOfLines={1}
                >
                  {item.title}
                </Text>
                <Text
                  style={{ color: colors.textSecondary }}
                  className="text-xs"
                  numberOfLines={1}
                >
                  {item.subtitle}
                </Text>
              </View>
            </View>

            {/* Chevron Right */}
            <Ionicons
              name="chevron-forward"
              size={18}
              color={colors.textSecondary}
            />
          </Pressable>
        ))}
      </View>
    </View>
  );
};

