import React, { useState } from 'react';
import { View, Image, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/theme';

export interface UserAvatarProps {
  url?: string | null;
  size?: number;
  iconSize?: number;
  backgroundColor?: string;
  iconColor?: string;
  className?: string;
}

/**
 * UserAvatar displays the user's profile image or a clean user icon fallback.
 * Uses Ionicons "person" instead of characters/initials.
 */
export const UserAvatar: React.FC<UserAvatarProps> = ({
  url,
  size = 40,
  iconSize,
  backgroundColor,
  iconColor,
  className = '',
}) => {
  const { colors, isDark } = useTheme();
  const [imageError, setImageError] = useState(false);

  const calculatedIconSize = iconSize || Math.round(size * 0.52);
  const defaultBg = backgroundColor || (isDark ? '#1F2430' : '#E5E8EF');
  const defaultIconColor = iconColor || (isDark ? '#9CA3AF' : '#6B7280');

  const hasValidImage = Boolean(url && url.trim().length > 0 && !imageError);

  return (
    <View
      style={[
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: defaultBg,
        },
      ]}
      className={`items-center justify-center overflow-hidden ${className}`}
    >
      {hasValidImage ? (
        <Image
          source={{ uri: url! }}
          style={{ width: size, height: size, borderRadius: size / 2 }}
          resizeMode="cover"
          onError={() => setImageError(true)}
        />
      ) : (
        <Ionicons
          name="person"
          size={calculatedIconSize}
          color={defaultIconColor}
        />
      )}
    </View>
  );
};

export default UserAvatar;

