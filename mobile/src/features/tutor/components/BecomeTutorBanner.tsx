import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/theme';

interface BecomeTutorBannerProps {
  onPress: () => void;
  isAlreadyTutor?: boolean;
}

export function BecomeTutorBanner({ onPress, isAlreadyTutor }: BecomeTutorBannerProps) {
  const { colors, isDark, shadows } = useTheme();

  return (
    <TouchableOpacity
      activeOpacity={0.85}
      onPress={onPress}
      style={[
        shadows.card,
        {
          backgroundColor: colors.surface,
        },
      ]}
      className="mx-4 mb-5 p-4 rounded-2xl flex-row items-center justify-between"
    >
      <View className="flex-row items-center flex-1 pr-3">
        {/* Icon Circle */}
        <View
          style={{
            backgroundColor: isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(0, 0, 0, 0.06)',
            borderColor: colors.border,
          }}
          className="w-13 h-13 rounded-full items-center justify-center border mr-3.5"
        >
          <Ionicons
            name="school-outline"
            size={22}
            color={colors.textPrimary}
          />
        </View>

        {/* Text */}
        <View className="flex-1">
          <Text
            style={{ color: colors.textPrimary }}
            className="text-base font-bold"
          >
            {isAlreadyTutor ? 'Your Tutor Profile' : 'Become a Tutor'}
          </Text>
          <Text
            style={{ color: colors.textSecondary }}
            className="text-xs mt-0.5"
          >
            {isAlreadyTutor ? 'Manage your rates & availability' : 'Apply to be a Tutor'}
          </Text>
        </View>
      </View>

      {/* Right Arrow */}
      <Ionicons
        name="chevron-forward"
        size={20}
        color={colors.textTertiary}
      />
    </TouchableOpacity>
  );
}

