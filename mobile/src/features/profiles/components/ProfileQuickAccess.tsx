import React, { memo } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/theme';

interface ProfileQuickAccessProps {
  onPressTutors?: () => void;
}

export const ProfileQuickAccess = memo(function ProfileQuickAccess({
  onPressTutors,
}: ProfileQuickAccessProps) {
  const { colors } = useTheme();

  return (
    <View className="px-4 mt-3 mb-2">
      <Text
        style={{ color: colors.textPrimary }}
        className="text-sm font-bold mb-2 px-1"
      >
        Quick Access
      </Text>

      <Pressable
        onPress={onPressTutors}
        style={{
          borderColor: colors.border,
          borderWidth: 1,
          backgroundColor: colors.surface,
        }}
        className="flex-row items-center justify-between py-3.5 px-4 rounded-2xl active:opacity-75"
        accessibilityRole="button"
        accessibilityLabel="My Tutors & Bookings"
      >
        <View className="flex-row items-center">
          <Ionicons
            name="person-outline"
            size={20}
            color={colors.iconPrimary}
            style={{ marginRight: 12 }}
          />
          <Text
            style={{ color: colors.textPrimary }}
            className="text-sm font-semibold"
          >
            My Tutors & Bookings
          </Text>
        </View>

        <View className="flex-row items-center">
          <Text
            style={{ color: colors.textSecondary }}
            className="text-xs font-medium mr-1"
          >
            See all
          </Text>
          <Ionicons
            name="chevron-forward"
            size={16}
            color={colors.iconSecondary}
          />
        </View>
      </Pressable>
    </View>
  );
});

export default ProfileQuickAccess;
