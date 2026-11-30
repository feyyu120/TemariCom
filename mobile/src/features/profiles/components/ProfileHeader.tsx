import React, { memo, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { VerificationBadge } from '@/components/common/VerificationBadge';
import { useTheme } from '@/theme';
import { UserProfileSummary, SocialCounts } from '../types';
import { resolveAvatarUrl } from '../utils/avatarUrl';

interface ProfileHeaderProps {
  user: UserProfileSummary;
  socialCounts: SocialCounts;
  onAvatarPress?: () => void;
  onCameraPress?: () => void;
  onEditPress?: () => void;
  onConnectionsPress?: () => void;
  isUploadingAvatar?: boolean;
}

export const ProfileHeader = memo(function ProfileHeader({
  user,
  socialCounts,
  onAvatarPress,
  onCameraPress,
  onEditPress,
  onConnectionsPress,
  isUploadingAvatar = false,
}: ProfileHeaderProps) {
  const { colors } = useTheme();
  const [isBioExpanded, setIsBioExpanded] = useState(false);
  const [imageError, setImageError] = useState(false);

  const rawAvatar = user.avatar_url || user.avatar_key;
  const resolvedAvatar = resolveAvatarUrl(rawAvatar);

  useEffect(() => {
    setImageError(false);
  }, [resolvedAvatar]);

  // Format large connection counts (e.g. 1200 -> 1.2K)
  const formatCount = (count: number) => {
    if (!count) return '0';
    if (count >= 1000000) {
      return (count / 1000000).toFixed(1).replace(/\.0$/, '') + 'M';
    }
    if (count >= 1000) {
      return (count / 1000).toFixed(1).replace(/\.0$/, '') + 'K';
    }
    return count.toString();
  };

  const hasName = Boolean(user.full_name && user.full_name.trim().length > 0);
  const displayName = hasName
    ? user.full_name!
    : user.username
    ? `@${user.username}`
    : user.email
    ? user.email.split('@')[0]
    : 'Add Your Name';

  const hasBio = Boolean(user.bio && user.bio.trim().length > 0);
  const bioText = user.bio || '';
  const connectionsCount = Number(socialCounts.connections_count ?? 0);
  const pendingCount = Number(socialCounts.pending_requests_count ?? 0);

  return (
    <View className="items-center px-4 pt-2 pb-4">
      {/* Centered Circular Avatar with Camera Badge */}
      <View className="items-center justify-center mb-3">
        <View className="relative">
          <Pressable
            onPress={onAvatarPress}
            style={{
              backgroundColor: colors.surfaceElevated,
              borderColor: colors.border,
              borderWidth: 2,
            }}
            className="w-24 h-24 rounded-full overflow-hidden items-center justify-center active:opacity-85 shadow-sm"
          >
            {resolvedAvatar && !imageError ? (
              <Image
                source={{ uri: resolvedAvatar }}
                style={{ width: '100%', height: '100%', borderRadius: 48 }}
                contentFit="cover"
                transition={150}
                cachePolicy="memory-disk"
                onError={() => setImageError(true)}
              />
            ) : (
              /* Clean user icon if no avatar image */
              <View className="w-full h-full items-center justify-center">
                <Ionicons
                  name="person"
                  size={44}
                  color={colors.iconSecondary}
                />
              </View>
            )}

            {/* Overlay Loading Spinner when uploading */}
            {isUploadingAvatar && (
              <View
                style={{ backgroundColor: 'rgba(0, 0, 0, 0.45)' }}
                className="absolute inset-0 items-center justify-center z-10"
              >
                <ActivityIndicator size="small" color="#FFFFFF" />
              </View>
            )}
          </Pressable>

          {/* Camera Badge Overlay */}
          <Pressable
            onPress={onCameraPress || onAvatarPress}
            disabled={isUploadingAvatar}
            style={{
              position: 'absolute',
              bottom: 0,
              right: 0,
              backgroundColor: colors.surface,
              borderColor: colors.border,
              borderWidth: 1.5,
            }}
            className="w-8 h-8 rounded-full items-center justify-center shadow-md active:opacity-75"
            accessibilityRole="button"
            accessibilityLabel="Update profile photo"
          >
            {isUploadingAvatar ? (
              <ActivityIndicator size="small" color={colors.active} />
            ) : (
              <Ionicons
                name="camera-outline"
                size={16}
                color={colors.iconPrimary}
              />
            )}
          </Pressable>
        </View>
      </View>

      {/* User Full Name & Verification */}
      <Pressable
        onPress={onEditPress}
        className="flex-row items-center justify-center mt-1 active:opacity-75"
      >
        <Text
          style={{
            color: hasName ? colors.textPrimary : colors.textSecondary,
            textDecorationLine: hasName ? 'none' : 'underline',
          }}
          className="text-xl font-bold mr-1.5"
        >
          {displayName}
        </Text>
        {user.is_verified ? (
          <VerificationBadge size={18} />
        ) : !hasName ? (
          <Ionicons
            name="create-outline"
            size={16}
            color={colors.iconSecondary}
          />
        ) : null}
      </Pressable>

      {/* Mutual Connection Count */}
      <Pressable
        onPress={onConnectionsPress}
        style={{
          backgroundColor: colors.surface,
          borderColor: colors.border,
        }}
        className="flex-row items-center px-3.5 py-1.5 rounded-full border mt-2.5 active:opacity-75"
        accessibilityRole="button"
        accessibilityLabel={`${formatCount(connectionsCount)} ${connectionsCount === 1 ? 'Connection' : 'Connections'}`}
      >
        <Ionicons
          name="people-outline"
          size={15}
          color={colors.iconPrimary}
          style={{ marginRight: 6 }}
        />
        <Text
          style={{ color: colors.textPrimary }}
          className="text-xs font-extrabold mr-1"
        >
          {formatCount(connectionsCount)}
        </Text>
        <Text
          style={{ color: colors.textSecondary }}
          className="text-xs font-medium"
        >
          {connectionsCount === 1 ? 'Connection' : 'Connections'}
        </Text>
        {pendingCount > 0 && (
          <View
            style={{ backgroundColor: colors.unread }}
            className="ml-2 px-1.5 py-0.5 rounded-full"
          >
            <Text className="text-[10px] font-bold text-white">
              {pendingCount > 99 ? '99+' : pendingCount}
            </Text>
          </View>
        )}
      </Pressable>

      {/* Bio */}
      <View className="mt-2 px-6 items-center">
        {hasBio ? (
          <Text
            numberOfLines={isBioExpanded ? undefined : 2}
            style={{ color: colors.textSecondary }}
            className="text-[13px] leading-relaxed text-center"
          >
            {bioText}{' '}
            {bioText.length > 70 && (
              <Text
                onPress={() => setIsBioExpanded((prev) => !prev)}
                style={{ color: colors.textPrimary }}
                className="font-bold underline"
              >
                {isBioExpanded ? 'See less' : 'See more'}
              </Text>
            )}
          </Text>
        ) : (
          <Pressable onPress={onEditPress} className="active:opacity-75 py-1">
            <Text
              style={{ color: colors.textTertiary }}
              className="text-xs italic"
            >
              + Tap to add a bio...
            </Text>
          </Pressable>
        )}
      </View>
    </View>
  );
});

export default ProfileHeader;
