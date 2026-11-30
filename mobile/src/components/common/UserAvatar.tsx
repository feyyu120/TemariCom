import React, { useState } from 'react';
import { View } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/theme';
import { resolveAvatarUrl } from '@/features/profiles/utils/avatarUrl';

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
 * Uses expo-image for fast, reliable web and mobile rendering without ImageLoader depth loops.
 */
export const UserAvatar: React.FC<UserAvatarProps> = ({
  url,
  size = 40,
  iconSize,
  backgroundColor,
  iconColor,
  className = '',
}) => {
  const { isDark } = useTheme();
  const [failedUrl, setFailedUrl] = useState<string | null>(null);

  const calculatedIconSize = iconSize || Math.round(size * 0.52);
  const defaultBg = backgroundColor || (isDark ? '#1F2430' : '#E5E8EF');
  const defaultIconColor = iconColor || (isDark ? '#9CA3AF' : '#6B7280');

  const resolvedUrl = resolveAvatarUrl(url);
  const imageError = Boolean(resolvedUrl && failedUrl === resolvedUrl);
  const hasValidImage = Boolean(resolvedUrl && !imageError);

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
          source={{ uri: resolvedUrl! }}
          style={{ width: size, height: size, borderRadius: size / 2 }}
          contentFit="cover"
          transition={100}
          onError={() => setFailedUrl(resolvedUrl ?? null)}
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
