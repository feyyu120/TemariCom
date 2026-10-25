import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/theme';
import { TutoringType } from '../types';

interface TutorFilterBarProps {
  selectedDelivery: TutoringType | 'all';
  onSelectDelivery: (delivery: TutoringType | 'all') => void;
  onOpenFilterModal: () => void;
  activeFilterCount?: number;
}

export function TutorFilterBar({
  selectedDelivery,
  onSelectDelivery,
  onOpenFilterModal,
  activeFilterCount = 0,
}: TutorFilterBarProps) {
  const { colors, isDark } = useTheme();

  const isOnlineSelected = selectedDelivery === 'online';
  const isInPersonSelected = selectedDelivery === 'in_person';

  const handleToggleOnline = () => {
    if (isOnlineSelected) {
      onSelectDelivery('all');
    } else {
      onSelectDelivery('online');
    }
  };

  const handleToggleInPerson = () => {
    if (isInPersonSelected) {
      onSelectDelivery('all');
    } else {
      onSelectDelivery('in_person');
    }
  };

  return (
    <View className="px-4 mb-4 flex-row items-center justify-between">
      {/* Left Filters: Online & In Person */}
      <View className="flex-row items-center gap-2">
        {/* Online Pill */}
        <TouchableOpacity
          activeOpacity={0.8}
          onPress={handleToggleOnline}
          style={{
            backgroundColor: isOnlineSelected
              ? colors.active
              : isDark
              ? 'rgba(255, 255, 255, 0.05)'
              : 'rgba(0, 0, 0, 0.04)',
            borderColor: isOnlineSelected ? colors.active : colors.border,
          }}
          className="flex-row items-center px-4 py-2 rounded-full border"
        >
          <Ionicons
            name="globe-outline"
            size={14}
            color={isOnlineSelected ? colors.activeText : colors.textSecondary}
            style={{ marginRight: 6 }}
          />
          <Text
            style={{
              color: isOnlineSelected ? colors.activeText : colors.textPrimary,
            }}
            className="text-xs font-semibold"
          >
            Online
          </Text>
        </TouchableOpacity>

        {/* In Person Pill */}
        <TouchableOpacity
          activeOpacity={0.8}
          onPress={handleToggleInPerson}
          style={{
            backgroundColor: isInPersonSelected
              ? colors.active
              : isDark
              ? 'rgba(255, 255, 255, 0.05)'
              : 'rgba(0, 0, 0, 0.04)',
            borderColor: isInPersonSelected ? colors.active : colors.border,
          }}
          className="flex-row items-center px-4 py-2 rounded-full border"
        >
          <Ionicons
            name="location-outline"
            size={14}
            color={isInPersonSelected ? colors.activeText : colors.textSecondary}
            style={{ marginRight: 6 }}
          />
          <Text
            style={{
              color: isInPersonSelected ? colors.activeText : colors.textPrimary,
            }}
            className="text-xs font-semibold"
          >
            In Person
          </Text>
        </TouchableOpacity>
      </View>

      {/* Right Filter Button */}
      <TouchableOpacity
        activeOpacity={0.8}
        onPress={onOpenFilterModal}
        style={{
          backgroundColor: activeFilterCount > 0
            ? isDark ? 'rgba(255, 255, 255, 0.12)' : 'rgba(0, 0, 0, 0.08)'
            : isDark
            ? 'rgba(255, 255, 255, 0.05)'
            : 'rgba(0, 0, 0, 0.04)',
          borderColor: colors.border,
        }}
        className="flex-row items-center px-3.5 py-2 rounded-full border"
      >
        <Ionicons
          name="options-outline"
          size={14}
          color={colors.textSecondary}
          style={{ marginRight: 5 }}
        />
        <Text
          style={{ color: colors.textPrimary }}
          className="text-xs font-semibold"
        >
          Filter
        </Text>
        {activeFilterCount > 0 && (
          <View
            style={{ backgroundColor: colors.active }}
            className="w-4 h-4 rounded-full items-center justify-center ml-1.5"
          >
            <Text
              style={{ color: colors.activeText }}
              className="text-[9px] font-bold"
            >
              {activeFilterCount}
            </Text>
          </View>
        )}
      </TouchableOpacity>
    </View>
  );
}

