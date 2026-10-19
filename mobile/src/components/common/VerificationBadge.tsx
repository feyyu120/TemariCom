import React from 'react';
import { View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useTheme } from '@/theme';

export interface VerificationBadgeProps {
  size?: number;
  color?: string;
  className?: string;
}

/**
 * VerificationBadge renders the official checkmark icon matching the TemariCom design.
 * Uses MaterialCommunityIcons check-decagram matching Lucide's BadgeCheck in web.
 */
export const VerificationBadge: React.FC<VerificationBadgeProps> = ({
  size = 15,
  color,
  className = '',
}) => {
  const { colors } = useTheme();
  const iconColor = color || colors.verification;

  return (
    <View className={`items-center justify-center ${className}`}>
      <MaterialCommunityIcons
        name="check-decagram"
        size={size}
        color={iconColor}
      />
    </View>
  );
};

export default VerificationBadge;

